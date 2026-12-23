// ---------- one streamed terrain tile ----------
// docs/ARCHITECTURE.md ("Streamed terrain"). Makes the arrays of one cube-sphere tile's mesh: N × N cells on the
// height lattice (world/height.js), with a skirt hanging from its edges, the slope at each vertex, its biome (world/
// biome.js: the colour seen from the air and the weights of the near ground's detail textures), and the plants and
// rocks standing on it. Pure and deterministic (dmath only, no three.js, no DOM):
// world/tileworker.js runs it in Web Workers and world/stream.js runs it itself when there are none. Each vertex is
// kept as its direction from the tile's centre (p − c, on the unit sphere) and its height, so a tile does not depend
// on the flat frame it is drawn in: world/stream.js projects it into the current frame on the GPU.
//   buildTile(tile, N, { props }) → { c, tx, ty, size, minH, maxH, empty, ms, site, org, pos, h, grad, col, lay0, lay1, props }
//     site   [key, record or null]: the settlement of the terrain tile it is in (world/sites.js), level 9 and finer
//     org    the tile's first lattice point (X, Y) modulo 256, for the detail textures' coordinates
//     pos    Float32Array (V × 3): p − c of each vertex; h: Float32Array (V): height (m)
//     grad   Float32Array (V × 2): the slope (dh/dm) along tx and ty, the tile's directions of growing x and y
//     col    Uint8Array (V × 4): sRGB colour; lay0, lay1: Uint8Array (V × 4 each): the detail layers' weights (src/data/
//            biomes.js LAYERS, the first four and the last four), summing to 255
//     props  { n, at: Float32Array (n × 3, p − c), y: Float32Array (heights), s: scales, yaw, kind: Uint8Array (index
//            into src/data/biomes.js KINDS), tint: Uint8Array }
//     under  the undergrowth (src/data/biomes.js UNDER: bushes, saplings, logs, stumps, stones), the same layout as
//            props; kept apart from them (world/stream.js adds them to the props it draws), so the plants' own
//            numbers (tests/fixtures/determinism.json, and the Quest build's port of them) are unchanged
//   V = (N + 1)² grid vertices, then 4 × (N + 1) skirt vertices (edges y = 0, x = N, y = N, x = 0)
import { TILES } from "../data/terrain.js";
import { FAMILIES, KINDS, PLANTS, UNDER } from "../data/biomes.js";
import { STRIP } from "../data/settlements.js";
import { RADIUS, tileToUnit } from "./planet.js";
import { LATTICE, heightXYZ } from "./height.js";
import { clamp, hash3, mix32, smooth, vnoise } from "./dmath.js";
import { biomeAt, slowClimate } from "./biome.js";
import { cellKey, clearAt, site as siteOf } from "./sites.js";

// the triangles of an N-cell tile, the same for every tile of that size (two to a cell, split from (0, 0) to (1, 1),
// as world/height.js's surfaceAt splits them), and its skirt
export function tileIndex(N) {
    const W = N + 1, G = W * W, idx = [];
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = j * W + i, b = a + 1, c = a + W + 1, d = a + W; idx.push(a, b, c, a, c, d); }
    const edge = (e, k) => e === 0 ? k : e === 1 ? k * W + N : e === 2 ? N * W + k : k * W;
    for (let e = 0; e < 4; e++) for (let k = 0; k < N; k++) {
        const g0 = edge(e, k), g1 = edge(e, k + 1), s0 = G + e * W + k, s1 = s0 + 1;
        idx.push(g0, s0, g1, g1, s0, s1);
    }
    return idx;
}
export const tileVertices = N => (N + 1) * (N + 1) + 4 * (N + 1);

const u01 = h => (h >>> 0) / 4294967296, sq = v => v * v;
// the plants' tables by kind index: for each family (and the tundra) the kinds and their weights under the forest, in
// the open and by the coast, and the rocks
const KI = Object.fromEntries(KINDS.map((k, i) => [k.model, i]));
const table = o => { if (!o) return null; const e = Object.entries(o), t = e.reduce((s, [, v]) => s + v, 0); let c = 0; return e.map(([m, v]) => [KI[m], (c += v) / t]); };
const pick = (T, r) => { for (const [k, b] of T) if (r < b) return k; return T[T.length - 1][0]; };
const RULES = [...FAMILIES, "tundra"].map(f => { const r = PLANTS[f]; return { forest: r.forest || 0, open: r.open || 0, rocks: r.rocks || 0, steep: r.steep || 0, plants: table(r.plants), stands: r.stands ? r.stands.map(table) : null, openPlants: table(r.openPlants), coastPlants: table(r.coastPlants), rockKinds: table(r.rockKinds) }; });
// the most any spot can keep (before the tier's density and the level's share): the cut that skips most spots at once
const MAXP = Math.max(...RULES.map(r => Math.max(r.forest, r.open) + r.rocks * (1 + r.steep * PLANTS.slope)));
// the undergrowth's tables (the same order: the four families, then the tundra), and the most a spot can keep
const URULES = [...FAMILIES, "tundra"].map(f => { const r = UNDER[f] || {}; return { forest: r.forest || 0, open: r.open || 0, edge: r.edge || 0, plants: table(r.plants), edgePlants: table(r.edgePlants), openPlants: table(r.openPlants) }; });
const MAXU = Math.max(...URULES.map(r => Math.max(r.forest, r.open) + r.edge)) * 1.85;
const SEEDU = 0x0b5e4d17;
// which stand the lattice point (X, Y) of a face is in: that of the nearest of the middles, one to a square of
// PLANTS.stand.cell cells, somewhere in it; a number from 0 to 1
const SEEDS = 0x36d1f0a7;
function standAt(X, Y, face) {
    const c = PLANTS.stand.cell, I = Math.floor(X / c), J = Math.floor(Y / c); let best = 1e18, u = 0;
    for (let j = J - 1; j <= J + 1; j++) for (let i = I - 1; i <= I + 1; i++) {
        const a = hash3(i, j, face, SEEDS), b = mix32((a ^ 0x68e31da4) >>> 0), x = (i + u01(a)) * c - X, y = (j + u01(b)) * c - Y, d = x * x + y * y;
        if (d < best) { best = d; u = u01(mix32((b + 0x1b56c4e9) >>> 0)); }
    }
    return u;
}
const SEEDP = 0x5a4b10e5, SLOWN = 8;
// the slow climate on a (SLOWN + 1)² grid over the tile, read between its points: it changes over tens of km
function slowGrid(t) {
    const n = SLOWN + 1, F = new Float64Array(n * n * 3), S = {};
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
        const p = tileToUnit(t, i / SLOWN, j / SLOWN), o = (j * n + i) * 3;
        slowClimate(p[0], p[1], p[2], S);
        F[o] = S.tSea; F[o + 1] = S.rain; F[o + 2] = S.coastKm;
    }
    return F;
}
const SL = {};
function slowAt(F, u, v) {
    const n = SLOWN + 1, x = clamp(u, 0, 1) * SLOWN, y = clamp(v, 0, 1) * SLOWN, i = Math.min(SLOWN - 1, Math.floor(x)), j = Math.min(SLOWN - 1, Math.floor(y)), a = x - i, b = y - j;
    const o = (j * n + i) * 3, r = n * 3, f = k => (F[o + k] * (1 - a) + F[o + 3 + k] * a) * (1 - b) + (F[o + r + k] * (1 - a) + F[o + r + 3 + k] * a) * b;
    SL.tSea = f(0); SL.rain = f(1); SL.coastKm = f(2);
    return SL;
}

export function buildTile(t, N, { props = 0 } = {}) {
    const t0 = performance.now(), R = RADIUS;
    const k = 31 - Math.clz32(N), step = 1 << (LATTICE - t.level - k), X0 = t.x * N * step, Y0 = t.y * N * step;
    const c = tileToUnit(t), W = N + 1, B = N + 3, G = W * W, V = G + 4 * W;
    // the settlement of the terrain tile (level 9) this one is in: its strip's ground is levelled on the tiles of that
    // level and finer (world/sites.js), as the physics reads it (world/height.js latticeHeight)
    const sh = t.level - 9, site = sh >= 0 ? siteOf(t.face, t.x >> sh, t.y >> sh) : null;
    // heights and directions on the grid with a border of one cell (for the slopes at the edges)
    const P = new Float64Array(B * B * 3), H = new Float64Array(B * B);
    for (let j = -1; j <= N + 1; j++) for (let i = -1; i <= N + 1; i++) {
        const p = tileToUnit({ face: t.face, level: LATTICE, x: X0 + i * step, y: Y0 + j * step }, 0, 0), o = (j + 1) * B + i + 1;
        P[o * 3] = p[0]; P[o * 3 + 1] = p[1]; P[o * 3 + 2] = p[2];
        H[o] = heightXYZ(p[0], p[1], p[2], site);
    }
    // the tile's directions of growing x and y at its centre, square to each other and to c
    const at = (i, j, a) => P[((j + 1) * B + i + 1) * 3 + a];
    const tx = [0, 1, 2].map(a => at(N, N >> 1, a) - at(0, N >> 1, a)), dot = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
    const unit = v => { const l = Math.sqrt(dot(v, v)); v[0] /= l; v[1] /= l; v[2] /= l; return v; };
    { const d = dot(tx, c); for (let a = 0; a < 3; a++) tx[a] -= d * c[a]; unit(tx); }
    const ty = unit([c[1] * tx[2] - c[2] * tx[1], c[2] * tx[0] - c[0] * tx[2], c[0] * tx[1] - c[1] * tx[0]]);
    let minH = Infinity, maxH = -Infinity;
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) { const v = H[(j + 1) * B + i + 1]; if (v < minH) minH = v; if (v > maxH) maxH = v; }
    const size = R * Math.sqrt(sq(at(N, 0, 0) - at(0, N, 0)) + sq(at(N, 0, 1) - at(0, N, 1)) + sq(at(N, 0, 2) - at(0, N, 2))) / Math.SQRT2;
    const out = { c, tx, ty, size, minH, maxH, empty: maxH < TILES.sea, ms: 0, site: sh >= 0 ? [cellKey(t.face, t.x >> sh, t.y >> sh), site] : null };
    if (out.empty) { out.ms = performance.now() - t0; return out; }

    const pos = new Float32Array(V * 3), h = new Float32Array(V), grad = new Float32Array(V * 2), col = new Uint8Array(V * 4), lay0 = new Uint8Array(V * 4), lay1 = new Uint8Array(V * 4);
    const cell = size / N, slow = slowGrid(t), bo = {};
    out.org = [X0 % 256, Y0 % 256];
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
        const o = (j + 1) * B + i + 1, v = j * W + i;
        for (let a = 0; a < 3; a++) pos[v * 3 + a] = P[o * 3 + a] - c[a];
        h[v] = H[o];
        // central differences along the lattice, in metres between the points either side
        const dl = (o1, o2) => R * Math.sqrt(sq(P[o1 * 3] - P[o2 * 3]) + sq(P[o1 * 3 + 1] - P[o2 * 3 + 1]) + sq(P[o1 * 3 + 2] - P[o2 * 3 + 2]));
        const gx = (H[o + 1] - H[o - 1]) / dl(o + 1, o - 1), gy = (H[o + B] - H[o - B]) / dl(o + B, o - B);
        grad[v * 2] = gx; grad[v * 2 + 1] = gy;
        const b = biomeAt(P[o * 3], P[o * 3 + 1], P[o * 3 + 2], H[o], Math.sqrt(gx * gx + gy * gy), bo, slowAt(slow, i / N, j / N)), C = b.colour, Lw = b.layers;
        col[v * 4] = C[0] + 0.5; col[v * 4 + 1] = C[1] + 0.5; col[v * 4 + 2] = C[2] + 0.5; col[v * 4 + 3] = 255;
        // the layers' weights in whole 255ths that add up to 255 exactly (the largest takes what rounding left over)
        let sum = 0, big = 0;
        for (let k = 0; k < 8; k++) { const q = Math.round(Lw[k] * 255); (k < 4 ? lay0 : lay1)[v * 4 + (k & 3)] = q; sum += q; if (Lw[k] > Lw[big]) big = k; }
        (big < 4 ? lay0 : lay1)[v * 4 + (big & 3)] += 255 - sum;
    }
    // the skirt: each edge vertex again, hanging down
    const drop = TILES.skirt.base + TILES.skirt.perCell * cell;
    const edge = (e, q) => e === 0 ? q : e === 1 ? q * W + N : e === 2 ? N * W + q : q * W;
    for (let e = 0; e < 4; e++) for (let q = 0; q <= N; q++) {
        const g = edge(e, q), s = G + e * W + q;
        pos[s * 3] = pos[g * 3]; pos[s * 3 + 1] = pos[g * 3 + 1]; pos[s * 3 + 2] = pos[g * 3 + 2];
        h[s] = h[g] - drop; grad[s * 2] = grad[g * 2]; grad[s * 2 + 1] = grad[g * 2 + 1];
        for (let a = 0; a < 4; a++) col[s * 4 + a] = col[g * 4 + a];
        for (let a = 0; a < 4; a++) { lay0[s * 4 + a] = lay0[g * 4 + a]; lay1[s * 4 + a] = lay1[g * 4 + a]; }
    }
    Object.assign(out, { pos, h, grad, col, lay0, lay1, props: null });

    // plants and rocks, on the finer tiles: one spot in each cell of the height lattice, its place and draws from the
    // cell's hash, kept by the biome there (src/data/biomes.js PLANTS); a coarser tile keeps a share of the spots, the
    // same ones its children keep (the keep draw is below a smaller bound)
    const share = PLANTS.share[LATTICE - k - t.level];
    if (props > 0 && t.level >= PLANTS.level && share > 0) {
        const span = N * step, dens = props * share, cut = MAXP * dens, A = [], Y = [], Sc = [], Yaw = [], Kd = [], Tn = [], seed = (SEEDP ^ Math.imul(t.face + 1, 0x27d4eb2d)) >>> 0;
        for (let Yl = 0; Yl < span; Yl++) for (let Xl = 0; Xl < span; Xl++) {
            const hs = hash3(X0 + Xl, Y0 + Yl, t.face, seed), u = u01(hs);
            if (u >= cut) continue;
            const h2 = mix32((hs ^ 0x68e31da4) >>> 0), h3 = mix32((h2 + 0x1b56c4e9) >>> 0), h4 = mix32((h3 ^ 0x3c6ef372) >>> 0), h5 = mix32((h4 + 0x7f4a7c15) >>> 0);
            const fx = u01(h2), fy = u01(h3);
            // where in the tile's cells: the cell, and where across it
            const cx = (Xl + fx) / step, cy = (Yl + fy) / step, gi = Math.min(N - 1, Math.floor(cx)), gj = Math.min(N - 1, Math.floor(cy)), ax = cx - gi, ay = cy - gj;
            const v00 = gj * W + gi, h00 = h[v00], h10 = h[v00 + 1], h11 = h[v00 + W + 1], h01 = h[v00 + W];
            const y = ax >= ay ? h00 + (h10 - h00) * ax + (h11 - h10) * ay : h00 + (h11 - h01) * ax + (h01 - h00) * ay;
            if (y < PLANTS.above) continue;
            const gx = grad[v00 * 2], gy = grad[v00 * 2 + 1], sl = Math.sqrt(gx * gx + gy * gy);
            if (sl > PLANTS.slope) continue;
            // the spot's direction: on the lattice cell, as the surface is drawn
            const p = tileToUnit({ face: t.face, level: LATTICE, x: X0 + Xl, y: Y0 + Yl }, fx, fy);
            const b = biomeAt(p[0], p[1], p[2], y, sl, bo, slowAt(slow, cx / N, cy / N));
            if (b.snow > 0.5 || b.beach > 0.4) continue;
            // nothing on a strip's levelled ground, in its approaches or among its houses
            if (site && !clearAt(site, p)) continue;
            // the chance of a plant and of a rock here, from every family by its weight (and the tundra over them)
            let pl = 0, rk = 0;
            const tu = b.tundra, w = b.w, fo = b.forest;
            for (let f = 0; f < 4; f++) if (w[f] > 0) { const R = RULES[f]; pl += w[f] * (fo * R.forest + (1 - fo) * R.open); rk += w[f] * R.rocks * (1 + R.steep * sl); }
            const RT = RULES[4];
            pl = pl * (1 - tu) + tu * RT.open; rk = rk * (1 - tu) + tu * RT.rocks * (1 + 3 * sl);
            if (u >= (pl + rk) * dens) continue;
            // which family, then which kind
            const r1 = u01(h4), r2 = u01(h5);
            let kind;
            if (u >= pl * dens) {
                let f = 4;
                if (r1 >= tu) { let acc = 0, x = (r1 - tu) / (1 - tu || 1); f = 3; for (let q = 0; q < 4; q++) { acc += w[q]; if (x < acc) { f = q; break; } } }
                kind = pick(RULES[f].rockKinds || RULES[4].rockKinds, r2);
            } else {
                let f = 4;
                if (r1 >= tu) { let acc = 0, x = (r1 - tu) / (1 - tu || 1); f = 3; for (let q = 0; q < 4; q++) { acc += w[q]; if (x < acc) { f = q; break; } } }
                const R = RULES[f], under = u01(mix32(h5 ^ 0x2545f491)) < fo;
                let T = f === 0 && y < 12 && R.coastPlants ? R.coastPlants : under && R.plants ? R.plants : R.openPlants || R.plants;
                // (each looks a little beside itself for its stand, so that one runs into the next)
                if (under && R.stands && T !== R.coastPlants) { const j1 = mix32((h5 ^ 0x71c9a2e3) >>> 0), j2 = mix32((j1 + 0x4b1d6f35) >>> 0), B = PLANTS.stand.blend; T = R.stands[Math.min(R.stands.length - 1, Math.floor(standAt(X0 + Xl + fx + (u01(j1) - 0.5) * B, Y0 + Yl + fy + (u01(j2) - 0.5) * B, t.face) * R.stands.length))]; }
                kind = pick(T, r2);
            }
            const K = KINDS[kind], h6 = mix32((h5 ^ 0x51ed270b) >>> 0);
            const v6 = u01(h6), sc = K.scale[0] + (K.scale[1] - K.scale[0]) * (K.small ? v6 * v6 : v6);
            if (site && K.top && K.top * sc > STRIP.tall && !clearAt(site, p, STRIP.approachTall)) continue;
            A.push(p[0] - c[0], p[1] - c[1], p[2] - c[2]); Y.push(y); Sc.push(sc); Yaw.push(u01(mix32(h6 + 0x6a09e667)) * 6.2831853); Kd.push(kind); Tn.push(h6 >>> 24);
        }
        out.props = { n: Y.length, at: Float32Array.from(A), y: Float32Array.from(Y), s: Float32Array.from(Sc), yaw: Float32Array.from(Yaw), kind: Uint8Array.from(Kd), tint: Uint8Array.from(Tn) };
        // the undergrowth: `spots` more spots in each cell, by the same rules, more of it along the forest's edges
        const UA = [], UY = [], US = [], UW = [], UK = [], UT = [], useed = (SEEDU ^ Math.imul(t.face + 1, 0x2c1b3c6d)) >>> 0, ucut = MAXU * dens;
        for (let Yl = 0; Yl < span; Yl++) for (let Xl = 0; Xl < span; Xl++) for (let q = 0; q < UNDER.spots; q++) {
            const hs = hash3(X0 + Xl, Y0 + Yl, t.face * 8 + q, useed), u = u01(hs);
            if (u >= ucut) continue;
            const h2 = mix32((hs ^ 0x68e31da4) >>> 0), h3 = mix32((h2 + 0x1b56c4e9) >>> 0), h4 = mix32((h3 ^ 0x3c6ef372) >>> 0), h5 = mix32((h4 + 0x7f4a7c15) >>> 0);
            const fx = u01(h2), fy = u01(h3);
            const cx = (Xl + fx) / step, cy = (Yl + fy) / step, gi = Math.min(N - 1, Math.floor(cx)), gj = Math.min(N - 1, Math.floor(cy)), ax = cx - gi, ay = cy - gj;
            const v00 = gj * W + gi, h00 = h[v00], h10 = h[v00 + 1], h11 = h[v00 + W + 1], h01 = h[v00 + W];
            const y = ax >= ay ? h00 + (h10 - h00) * ax + (h11 - h10) * ay : h00 + (h11 - h01) * ax + (h01 - h00) * ay;
            if (y < PLANTS.above) continue;
            const gx = grad[v00 * 2], gy = grad[v00 * 2 + 1], sl = Math.sqrt(gx * gx + gy * gy);
            if (sl > PLANTS.slope) continue;
            const p = tileToUnit({ face: t.face, level: LATTICE, x: X0 + Xl, y: Y0 + Yl }, fx, fy);
            const b = biomeAt(p[0], p[1], p[2], y, sl, bo, slowAt(slow, cx / N, cy / N));
            if (b.snow > 0.5 || b.beach > 0.4 || b.rock > 0.6) continue;
            if (site && !clearAt(site, p)) continue;
            const tu = b.tundra, w = b.w, fo = b.forest, edge = 4 * fo * (1 - fo);
            let pl = 0;
            for (let f = 0; f < 4; f++) if (w[f] > 0) { const R = URULES[f]; pl += w[f] * (fo * R.forest + (1 - fo) * R.open + edge * R.edge); }
            pl = pl * (1 - tu) + tu * URULES[4].open;
            // in thickets and gaps: a noise about UNDER.clump m across (on the lattice, in cells), so the undergrowth
            // gathers rather than dotting the ground evenly
            const ck = UNDER.clump / 15.6, cl = smooth(0.3, 0.72, vnoise((X0 + Xl + fx) / ck, (Y0 + Yl + fy) / ck, useed ^ 0x55));
            if (u >= pl * dens * (0.15 + 1.7 * cl)) continue;
            // which family, then which table: the edge's, under the trees or in the open
            const r1 = u01(h4), r2 = u01(h5), r3 = u01(mix32(h5 ^ 0x2545f491));
            let f = 4;
            if (r1 >= tu) { let acc = 0, x = (r1 - tu) / (1 - tu || 1); f = 3; for (let k = 0; k < 4; k++) { acc += w[k]; if (x < acc) { f = k; break; } } }
            const R = URULES[f], e = edge * R.edge, a = fo * R.forest, o = (1 - fo) * R.open, z = r3 * (e + a + o);
            const T = (z < e && R.edgePlants) || (z < e + a && R.plants) || R.openPlants || R.plants || R.edgePlants;
            if (!T) continue;
            const kind = pick(T, r2), K = KINDS[kind], h6 = mix32((h5 ^ 0x51ed270b) >>> 0);
            UA.push(p[0] - c[0], p[1] - c[1], p[2] - c[2]); UY.push(y); US.push(K.scale[0] + (K.scale[1] - K.scale[0]) * u01(h6)); UW.push(u01(mix32(h6 + 0x6a09e667)) * 6.2831853); UK.push(kind); UT.push(h6 >>> 24);
        }
        out.under = { n: UY.length, at: Float32Array.from(UA), y: Float32Array.from(UY), s: Float32Array.from(US), yaw: Float32Array.from(UW), kind: Uint8Array.from(UK), tint: Uint8Array.from(UT) };
    }
    out.ms = performance.now() - t0;
    return out;
}
// the arrays a tile's result hands over (to transfer from a worker without copying)
const propBuffers = P => P ? [P.at.buffer, P.y.buffer, P.s.buffer, P.yaw.buffer, P.kind.buffer, P.tint.buffer] : [];
export const tileBuffers = r => r.empty ? [] : [r.pos.buffer, r.h.buffer, r.grad.buffer, r.col.buffer, r.lay0.buffer, r.lay1.buffer, ...propBuffers(r.props), ...propBuffers(r.under)];
