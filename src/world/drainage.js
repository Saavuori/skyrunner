// ---------- drainage: basins, rivers and lakes ----------
// MASTER_PLAN_WORLD decision 3, in two passes (docs/ARCHITECTURE.md, "Geography, climate and drainage"):
//
// basins(): the whole planet once, on the coarse grid (tiles of level DRAINAGE.coarse, about 32 km; world/grid.js).
//   A priority flood from every cell that reaches the sea fills each hollow to the height where it spills (ties in the
//   order cells were reached, so the result is fixed), each cell drains to its steepest lower neighbour on that filled
//   surface (across a flat, back the way the flood came), so every path runs downhill or level to the sea and none
//   loops. The water from upstream adds up in reverse flood order: its area (counted in fine cells) and its flow
//   (runoff from world/climate.js, in DRAINAGE.runoffUnit mm a year, times fine cells). Filled hollows big and deep
//   enough are lakes, at the height they spill at.
//
// macroDrainage(tile): one macro-region (a level 2 tile, 1,024 km) on the fine grid (level DRAINAGE.fine, about 4 km,
//   256 × 256 cells). Each coarse cell's 8 × 8 fine cells are routed on their own: the water leaves the coarse cell
//   only where the basins say, at its crossing, the lowest point of the shared edge with the cell downstream, and comes
//   in from each cell upstream at theirs. Within the cell a small flood from the crossing routes every fine cell to it
//   (or, in a cell at the coast, to the sea). Everything a coarse cell's routing needs (its own fine heights, the
//   crossings of its edges, the basins' flows) is the same whichever region asks, so a river crossing from one
//   macro-region into the next always agrees on both sides, with no halo and no order between regions. The fine flow
//   at a crossing is exactly the coarse flow there (whole numbers throughout), and the water's level never rises
//   downstream (each coarse cell's fine levels are held between its own filled height and the one downstream).
//
// Pure and deterministic, plain typed arrays and no DOM: both run as they are in a Web Worker. Results are kept in
// memory by tile ID and generator version.
import { CLIMATE, DRAINAGE } from "../data/geo.js";
import { GENERATOR_VERSION, encodeTile, neighbours, tileToUnit } from "./planet.js";
import { DIRS, queue } from "./grid.js";
import { hash3, mix32, u01 } from "./dmath.js";
import { geoGrid, sample } from "./geo.js";
import { climateGrid, evaporation } from "./climate.js";

const CL = DRAINAGE.coarse, FL = DRAINAGE.fine, R = 1 << (FL - CL), RR = R * R, MACRO = 2;
const SQ2 = Math.SQRT2, JITTER = 0.005;

// ---------- the planet's basins ----------
let BAS = null;
export function basins() {
    if (BAS) return BAS;
    const G = geoGrid(), Cg = climateGrid(), g = G.grid, { N, nb, len } = g, h = G.h;
    const level = new Float64Array(N), down = new Int32Array(N).fill(-1), parent = new Int32Array(N).fill(-1), order = new Int32Array(N);
    const seen = new Uint8Array(N), Q = queue(N);
    for (let i = 0; i < N; i++) if (G.outlet[i]) { level[i] = 0; seen[i] = 1; Q.push(0, i); }
    let k = 0;
    while (Q.size) {
        const i = Q.pop();
        order[k++] = i;
        for (let d = 0; d < 8; d++) {
            const j = nb[i * 8 + d];
            if (j < 0 || seen[j]) continue;
            seen[j] = 1; parent[j] = i; level[j] = h[j] > level[i] ? h[j] : level[i];
            Q.push(level[j], j);
        }
    }
    // each cell to its steepest lower neighbour on the filled surface, or back along the flood over a flat
    for (let i = 0; i < N; i++) {
        if (G.outlet[i]) continue;
        let best = -1, bs = 0;
        for (let d = 0; d < 8; d++) {
            const j = nb[i * 8 + d];
            if (j < 0 || !(level[j] < level[i])) continue;
            const s = (level[i] - level[j]) / len[i * 8 + d];
            if (s > bs) { bs = s; best = j; }
        }
        down[i] = best >= 0 ? best : parent[i];
    }
    // lakes: filled hollows, joined where the same water level touches; the first of a lake's cells the flood reached
    // is its head, where all of its water gathers before it spills
    const pos = new Int32Array(N);
    for (let k = 0; k < N; k++) pos[order[k]] = k;
    const lake = new Int32Array(N).fill(-1), lakes = [];
    for (let i = 0; i < N; i++) {
        if (lake[i] !== -1 || G.outlet[i] || !(level[i] > h[i])) continue;
        const id = lakes.length, cells = [i], L = level[i];
        let head = i;
        lake[i] = id;
        for (let c = 0; c < cells.length; c++) {
            const a = cells[c];
            if (pos[a] < pos[head]) head = a;
            for (let d = 0; d < 8; d++) { const j = nb[a * 8 + d]; if (j >= 0 && lake[j] === -1 && !G.outlet[j] && level[j] === L && L > h[j]) { lake[j] = id; cells.push(j); } }
        }
        // lowest first (ties by index), and what each cell's open water loses a year beyond the rain on it
        cells.sort((a, b) => h[a] - h[b] || a - b);
        const loss = cells.map(c => { const T = Cg.tSea[c] - CLIMATE.lapse * (L > 0 ? L : 0) / 1000, e = evaporation(T) - Cg.rain[c]; return RR * (e > 0 ? Math.round(e / DRAINAGE.runoffUnit) : 0); });
        lakes.push({ id, head, cells, loss, level: L, spill: L, depth: 0, terminal: false, real: false });
    }
    const headOf = new Int32Array(N).fill(-1);
    for (const l of lakes) headOf[l.head] = l.id;
    // the water from upstream, in reverse flood order (every cell after all of its upstream cells). At a lake's head
    // the water there fills the lake as far as it can against evaporation: if it fills it, the rest spills on; if not,
    // the lake is smaller, at the level where what comes in evaporates, and nothing flows on (a terminal lake)
    const runoff = new Int32Array(N), area = new Float64Array(N), flow = new Float64Array(N), pass = new Float64Array(N), terminal = new Uint8Array(N);
    for (let i = 0; i < N; i++) runoff[i] = G.sea[i] ? 0 : Math.round(Cg.runoff[i] / DRAINAGE.runoffUnit);
    for (let k = N - 1; k >= 0; k--) {
        const i = order[k];
        area[i] += RR; flow[i] += RR * runoff[i];
        let out = flow[i];
        if (headOf[i] >= 0) {
            const l = lakes[headOf[i]];
            let n = 0, need = 0;
            while (n < l.cells.length && need + l.loss[n] <= out) need += l.loss[n++];
            if (n === l.cells.length) out -= need;
            else { l.terminal = true; terminal[i] = 1; out = 0; l.level = h[l.cells[n]]; }
            l.cells.length = n;
            l.depth = n ? l.level - h[l.cells[0]] : 0;
            l.real = n >= DRAINAGE.lake && n <= DRAINAGE.lakeMax && l.depth >= DRAINAGE.lakeDepth;
        }
        pass[i] = out;
        const j = down[i];
        if (j >= 0) { area[j] += area[i]; flow[j] += out; }
    }
    lake.fill(-1);
    for (const l of lakes) { if (l.real) for (const c of l.cells) lake[c] = l.id; delete l.loss; }
    BAS = { grid: g, level, down, order, runoff, area, flow, pass, terminal, lake, lakes };
    return BAS;
}

// ---------- fine cells ----------
// a fine cell's height: the same function at the same point, whichever region asks
const S0 = {};
export const fineHeight = (face, x, y) => { const u = tileToUnit({ face, level: FL, x, y }); return sample(u[0], u[1], u[2], S0).h; };
export const fineId = (face, x, y) => encodeTile({ face, level: FL, x, y });

// The crossing from coarse cell u into its neighbour d: the fine cell on u's side and the one on d's, at the lowest
// point of their shared edge (the lower of the two heights' maximum; ties to the first along the edge), or the corner
// cells for a diagonal step. h(face, x, y) gives fine heights. { u: [face, x, y], d: [face, x, y] }
export function crossing(u, d, h = fineHeight) {
    const g = basins().grid, { n, nb } = g;
    let k = 0;
    while (k < 8 && nb[u * 8 + k] !== d) k++;
    if (k === 8) throw new Error(`cells ${u} and ${d} are not neighbours`);
    const f = Math.floor(u / (n * n)), cx = u % n, cy = Math.floor(u / n) % n, x0 = cx * R, y0 = cy * R, m = R << (CL);
    if (k >= 4) {
        const [dx, dy] = DIRS[k], ux = x0 + (dx > 0 ? R - 1 : 0), uy = y0 + (dy > 0 ? R - 1 : 0);
        return { u: [f, ux, uy], d: [f, ux + dx, uy + dy] };
    }
    let best = null, bs = Infinity;
    for (let i = 0; i < R; i++) {
        const ux = k === 0 ? x0 + R - 1 : k === 2 ? x0 : x0 + i, uy = k === 1 ? y0 + R - 1 : k === 3 ? y0 : y0 + i;
        const X = ux + DIRS[k][0], Y = uy + DIRS[k][1];
        let dc;
        if (X >= 0 && Y >= 0 && X < m && Y < m) dc = [f, X, Y];
        else { const t = neighbours({ face: f, level: FL, x: ux, y: uy })[k]; dc = [t.face, t.x, t.y]; }
        // near the edge's ends a little higher, so a river on a gentle slope does not run along the cells' edges
        const a = h(f, ux, uy), b = h(dc[0], dc[1], dc[2]), t = (i - (R - 1) / 2) / ((R - 1) / 2), s = (a > b ? a : b) + DRAINAGE.edge * t * t;
        if (s < bs) { bs = s; best = { u: [f, ux, uy], d: dc }; }
    }
    return best;
}

// the 8 × 8 block's own neighbours (all within one face) and their lengths
const LN = new Int32Array(RR * 8).fill(-1), LL = new Float64Array(RR * 8);
for (let y = 0; y < R; y++) for (let x = 0; x < R; x++) for (let d = 0; d < 8; d++) {
    const X = x + DIRS[d][0], Y = y + DIRS[d][1];
    if (X >= 0 && Y >= 0 && X < R && Y < R) { LN[(y * R + x) * 8 + d] = Y * R + X; LL[(y * R + x) * 8 + d] = d < 4 ? 1 : SQ2; }
}

// ---------- one macro-region on the fine grid ----------
//   elev     fine heights (m)
//   down     where each fine cell drains: the region index of the cell downstream; -1 the sea (or, rarely, a sink at
//            the coast); -2 a cell beyond the region (exits lists those)
//   area     fine cells draining through each (itself included); flow the water through it, in runoff units × cells
//   level    the water's level for routing: never rises downstream
//   lake     the water level of a lake at or beside a fine cell's coarse cell, else NaN: the cell is under the lake
//            where it is lower
//   exits    [{ from: region index, to: fine tile ID, area, flow }] where water leaves the region
//   entries  [{ from: fine tile ID, to: region index, area, flow }] where it comes in
const CACHE = new Map(), CACHE_MAX = 48;
export const drainageKey = tile => `${GENERATOR_VERSION}:${encodeTile(tile)}`;
export function macroDrainage(tile) {
    if (tile.level !== MACRO) throw new Error("macroDrainage takes a level 2 tile (a macro-region)");
    const key = drainageKey(tile);
    if (CACHE.has(key)) { const v = CACHE.get(key); CACHE.delete(key); CACHE.set(key, v); return v; }
    const t0 = performance.now();
    const B = basins(), g = B.grid, G = geoGrid(), { n, nb } = g, face = tile.face;
    const S = 1 << (FL - MACRO), CS = 1 << (CL - MACRO), fx0 = tile.x * S, fy0 = tile.y * S, cx0 = tile.x * CS, cy0 = tile.y * CS, NN = S * S;
    const elev = new Float64Array(NN), down = new Int32Array(NN).fill(-1), area = new Float64Array(NN), flow = new Float64Array(NN), level = new Float64Array(NN), lake = new Float64Array(NN).fill(NaN);
    const s = {};
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const u = tileToUnit({ face, level: FL, x: fx0 + i, y: fy0 + j }); elev[j * S + i] = sample(u[0], u[1], u[2], s).h; }
    // heights inside the region from elev, outside computed (and kept)
    const outside = new Map();
    const hAt = (f, x, y) => {
        if (f === face && x >= fx0 && y >= fy0 && x < fx0 + S && y < fy0 + S) return elev[(y - fy0) * S + (x - fx0)];
        const k = (f * 4194304 + y) * 4194304 + x;
        let v = outside.get(k);
        if (v === undefined) { v = fineHeight(f, x, y); outside.set(k, v); }
        return v;
    };
    const inRegion = (f, x, y) => f === face && x >= fx0 && y >= fy0 && x < fx0 + S && y < fy0 + S ? (y - fy0) * S + (x - fx0) : -1;
    const crossings = new Map(), cross = (u, d) => { const k = u * 8 * n * n + d; let c = crossings.get(k); if (!c) { c = crossing(u, d, hAt); crossings.set(k, c); } return c; };
    const exits = [], entries = [];
    const eb = new Float64Array(RR), lv = new Float64Array(RR), par = new Int32Array(RR), ord = new Int32Array(RR), dn = new Int32Array(RR), seen = new Uint8Array(RR);
    const jit = new Float64Array(RR), inA = new Float64Array(RR), inQ = new Float64Array(RR), a = new Float64Array(RR), q = new Float64Array(RR), FQ = queue(RR);
    for (let cy = 0; cy < CS; cy++) for (let cx = 0; cx < CS; cx++) {
        const ci = g.idx(face, cx0 + cx, cy0 + cy), bx = cx * R, by = cy * R;   // the block's origin in the region
        for (let y = 0; y < R; y++) for (let x = 0; x < R; x++) eb[y * R + x] = elev[(by + y) * S + bx + x];
        inA.fill(0); inQ.fill(0); seen.fill(0); dn.fill(-1); par.fill(-1);
        // across a flat the flood spreads in an order shuffled by each fine cell's own hash (a few mm), so channels
        // wander rather than run straight
        for (let y = 0; y < R; y++) for (let x = 0; x < R; x++) jit[y * R + x] = JITTER * u01(hash3(face, fx0 + bx + x, fy0 + by + y));
        // water from upstream coarse cells, at their crossings into this one
        for (let d = 0; d < 8; d++) {
            const u = nb[ci * 8 + d];
            if (u < 0 || B.down[u] !== ci) continue;
            const c = cross(u, ci), li = (c.d[2] - fy0 - by) * R + (c.d[1] - fx0 - bx);
            inA[li] += B.area[u]; inQ[li] += B.pass[u];
            entries.push({ from: fineId(c.u[0], c.u[1], c.u[2]), to: (by * S + bx) + (li / R | 0) * S + li % R, area: B.area[u], flow: B.pass[u], up: u, cell: ci });
        }
        // the flood's seeds: the crossing out of the cell; or, at the coast, the cell's fine sea (its lowest cell if none)
        let exit = -1, exitTo = null;
        if (!G.outlet[ci]) {
            const c = cross(ci, B.down[ci]);
            exit = (c.u[2] - fy0 - by) * R + (c.u[1] - fx0 - bx); exitTo = c.d;
            lv[exit] = eb[exit]; seen[exit] = 1; FQ.push(lv[exit], exit);
        } else {
            let low = 0, any = false;
            for (let x = 0; x < RR; x++) { if (eb[x] < 0) { lv[x] = eb[x]; seen[x] = 1; FQ.push(lv[x], x); any = true; } if (eb[x] < eb[low]) low = x; }
            if (!any) { lv[low] = eb[low]; seen[low] = 1; FQ.push(lv[low], low); }
        }
        let k = 0;
        while (FQ.size) {
            const x = FQ.pop();
            ord[k++] = x;
            for (let d = 0; d < 8; d++) { const y = LN[x * 8 + d]; if (y < 0 || seen[y]) continue; seen[y] = 1; par[y] = x; lv[y] = eb[y] > lv[x] ? eb[y] : lv[x]; FQ.push(lv[y] + jit[y], y); }
        }
        for (let x = 0; x < RR; x++) {
            if (par[x] < 0) continue;   // a seed
            // the steepest way down, each way's slope scaled by the cell's own hash (Fairfield and Leymarie's
            // random eight directions), so even slopes do not give straight channels
            let best = -1, bs = 0;
            const hx = hash3(face, fx0 + bx + x % R, fy0 + by + (x / R | 0), 0x5eed);
            for (let d = 0; d < 8; d++) { const y = LN[x * 8 + d]; if (y < 0 || !(lv[y] < lv[x])) continue; const sl = (lv[x] - lv[y]) / LL[x * 8 + d] * (1 - DRAINAGE.wander + 2 * DRAINAGE.wander * u01(mix32((hx + d) >>> 0))); if (sl > bs) { bs = sl; best = y; } }
            dn[x] = best >= 0 ? best : par[x];
        }
        // the water through each fine cell
        const r = B.runoff[ci];
        for (let x = 0; x < RR; x++) { a[x] = 1 + inA[x]; q[x] = r + inQ[x]; }
        for (let k = RR - 1; k >= 0; k--) { const x = ord[k], y = dn[x]; if (y >= 0) { a[y] += a[x]; q[y] += q[x]; } }
        // the water's level, held between this cell's filled height and the next one's
        const hi = G.outlet[ci] ? 0 : B.level[ci], lo = G.outlet[ci] ? 0 : B.level[B.down[ci]];
        for (let x = 0; x < RR; x++) {
            const ri = (by + (x / R | 0)) * S + bx + x % R;
            area[ri] = a[x]; flow[ri] = q[x]; level[ri] = lv[x] < lo ? lo : lv[x] > hi ? hi : lv[x];
            down[ri] = dn[x] >= 0 ? (by + (dn[x] / R | 0)) * S + bx + dn[x] % R : -1;
        }
        if (exit >= 0) {
            const ri = (by + (exit / R | 0)) * S + bx + exit % R, to = inRegion(exitTo[0], exitTo[1], exitTo[2]);
            down[ri] = to >= 0 ? to : -2;
            exits.push({ from: ri, to: fineId(exitTo[0], exitTo[1], exitTo[2]), area: a[exit], flow: B.pass[ci], cell: ci, next: B.down[ci], inside: to >= 0 });
        }
    }
    // lakes: the water level of a lake in each fine cell's coarse cell or one beside it (under it where lower)
    for (let cy = 0; cy < CS; cy++) for (let cx = 0; cx < CS; cx++) {
        const ci = g.idx(face, cx0 + cx, cy0 + cy);
        let L = -Infinity;
        for (let d = -1; d < 8; d++) { const c = d < 0 ? ci : nb[ci * 8 + d]; if (c >= 0 && B.lake[c] >= 0 && B.lakes[B.lake[c]].level > L) L = B.lakes[B.lake[c]].level; }
        if (L === -Infinity) continue;
        for (let y = 0; y < R; y++) for (let x = 0; x < R; x++) { const ri = (cy * R + y) * S + cx * R + x; lake[ri] = L; }
    }
    // what crosses the region's edge: exits to cells outside, entries from coarse cells outside
    const own = u => Math.floor(u / (n * n)) === face && u % n >= cx0 && Math.floor(u / n) % n >= cy0 && u % n < cx0 + CS && Math.floor(u / n) % n < cy0 + CS;
    const res = { tile: { ...tile }, key, size: S, x0: fx0, y0: fy0, elev, down, area, flow, level, lake, exits: exits.filter(e => !e.inside), entries: entries.filter(e => !own(e.up)), ms: performance.now() - t0 };
    CACHE.set(key, res);
    if (CACHE.size > CACHE_MAX) CACHE.delete(CACHE.keys().next().value);
    return res;
}
// the macro-region (level 2 tile) holding a fine or coarse cell, or a direction
export const macroOf = t => ({ face: t.face, level: MACRO, x: t.x >> (t.level - MACRO), y: t.y >> (t.level - MACRO) });
export const FINE_LEVEL = FL, COARSE_LEVEL = CL, BLOCK = R;
