import { lakeOut } from "./epic.js";
import { rng } from "./dmath.js";
// ---------- the shapes of an authored island's lakes and rivers ----------
// Pure (no three.js): made in the island's worker (world/epicgen.js), drawn by render/inland.js. isle: { X, Z, D, C }.
// position, aWater (depth, broken by a fall, what it is, speed) and aFlow of each point; idx: the triangles
const gauss = (x, w) => Math.exp(-x * x / (w * w));
const shape = (pos, wat, flow, idx, mouth = null, tau = null) => ({ tau: tau ? Float32Array.from(tau) : new Float32Array(pos.length / 3), pos: Float32Array.from(pos), wat: Float32Array.from(wat), flow: Float32Array.from(flow), idx: Uint32Array.from(idx), mouth: mouth ? Float32Array.from(mouth) : new Float32Array(pos.length / 3) });
export function lakeShape(isle, l) {
    if (l.P) return windingShape(isle, l);
    const C = isle.C;
    const A = l.tar ? 96 : l.hot ? 28 : 112, R = l.hot ? 8 : 26, pos = [], wat = [], flow = [], idx = [], X = isle.X, Z = isle.Z;
    const falls = isle.D.falls;
    for (let r = 0; r <= R; r++) for (let a = 0; a < A; a++) {
        const b = a / A * 720, T = l.T[Math.round(b)] * 1.012, k = r / R, q = 1 - (1 - k) ** 1.7, th = b / 720 * Math.PI * 2, x = l.x + Math.sin(th) * T * q, z = l.z - Math.cos(th) * T * q;
        let br = 0; for (const f of falls) if (Math.abs(f.foot[1] - l.level) < 6) br = Math.max(br, gauss(Math.hypot(x - f.foot[0], z - f.foot[2]), f.width));
        pos.push(x, l.level, z); wat.push(r === R ? -0.05 : l.level - C.ground(x, z), br, l.tar ? -1 - q : l.lava ? q : l.hot ? 1 + q : 0, 0); flow.push(x + X, z + Z);
    }
    for (let r = 0; r < R; r++) for (let a = 0; a < A; a++) { const n = (a + 1) % A, p = r * A + a, q = r * A + n, s = p + A, t = q + A; idx.push(p, q, s, q, t, s); }
    return shape(pos, wat, flow, idx);
}
// a winding water: the squares of STEP m that lie over it or at its edge
function windingShape(isle, l) {
    const C = isle.C, STEP = 13, B = l.P.box, m = l.rmax * 1.5 + 30, x0 = B[0] - m, z0 = B[1] - m, nx = Math.ceil((B[2] + m - x0) / STEP), nz = Math.ceil((B[3] + m - z0) / STEP);
    const pos = [], wat = [], flow = [], idx = [], at = new Map(), X = isle.X, Z = isle.Z, inside = new Int8Array((nx + 1) * (nz + 1));
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) inside[j * (nx + 1) + i] = lakeOut(l, x0 + i * STEP, z0 + j * STEP, 60) < 16 ? 1 : 0;
    const vert = (i, j) => {
        const k = j * (nx + 1) + i; let v = at.get(k);
        if (v === undefined) { const x = x0 + i * STEP, z = z0 + j * STEP, s = lakeOut(l, x, z, 60), d = l.level - C.ground(x, z); at.set(k, v = pos.length / 3); pos.push(x, l.level + 0.04, z); wat.push(s > 1 ? Math.min(d, -0.05) : d, 0, 0, 0); flow.push(x + X, z + Z); }
        return v;
    };
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
        const k = j * (nx + 1) + i; if (!(inside[k] || inside[k + 1] || inside[k + nx + 1] || inside[k + nx + 2])) continue;
        const p = vert(i, j), q = vert(i + 1, j), s = vert(i, j + 1), t = vert(i + 1, j + 1); idx.push(p, s, q, q, s, t);
    }
    return shape(pos, wat, flow, idx);
}
export function riverShape(isle, r) {
    const C = isle.C;
    const P = r.P.a, n = r.P.n, pos = [], wat = [], flow = [], idx = [], across = Math.max(...Array.from({ length: n }, (_, i) => P[i * 5 + 3])) > 30 ? 36 : 10, D = isle.D, steps = [];
    for (let i = 0; i + 1 < n; i++) { const o = i * 5, L = P[o + 9] - P[o + 4], k = Math.max(1, Math.ceil(L / 14)); for (let j = 0; j < k; j++) steps.push([i, j / k]); }
    steps.push([n - 2, 1]);
    const at = (i, t, c) => P[i * 5 + c] + (P[i * 5 + 5 + c] - P[i * 5 + c]) * t;
    // the river goes on over the rock lip to where the water leaves it
    // (where it runs through a winding pool, the pool is the water: drawn twice it showed as a darker block)
    const pooled = (x, z) => C.lakes.some(l => l.P && lakeOut(l, x, z, 40) < -5);
    const lip = D.falls.find(f => Math.hypot(P[(n - 1) * 5] - f.lip[0], P[(n - 1) * 5 + 1] - f.lip[2]) < 120), rows = [];
    // (a river of lava, or a warm stream, that rises in a lake of its own kind begins at the lake's shore: two sheets over one another
    // would show as a patch)
    const inLake = q => C.lakes.some(l => { if (!(r.lava && l.lava) && !(r.hot && l.hot)) return false; const dx = q[0] - l.x, dz = q[1] - l.z, b = Math.round((Math.atan2(dx, -dz) / (2 * Math.PI) + 1) * 720) % 720; return Math.hypot(dx, dz) < l.T[b] - 4; });
    for (const [i, t] of steps) rows.push([at(i, t, 0), at(i, t, 1), at(i, t, 2), at(i, t, 3), at(i, t, 4)]);
    while (rows.length > 2 && inLake(rows[1])) rows.shift();
    if (lip) { const e = rows[rows.length - 1], L = Math.hypot(lip.lip[0] - e[0], lip.lip[2] - e[1]); for (let k = 1; k <= 6; k++) { const t = k / 6; rows.push([e[0] + (lip.lip[0] - e[0]) * t, e[1] + (lip.lip[2] - e[1]) * t, e[2] + (lip.lip[1] - e[2]) * t, e[3] + (lip.width / 2 - e[3]) * t, e[4] + L * t, true]); } }
    // where it meets the sea it widens and its colour goes out into the sea's (how far gone, 0 to 1: `mouth`)
    const sea = (C.mouths || []).find(m => m.r === r.id), mouth = [];
    // (how long the water has been on its way down to each row, s: what floats on it is told by this, so that every row
    // moves at its own speed and no two ever drift apart)
    const tau = [];
    let way = 0, was = null;
    rows.forEach((q, k) => {
        const past = sea ? q[4] - sea.at : -1e9, gone = Math.min(1, Math.max(0, (past + 45) / 115)), open = Math.min(1, Math.max(0, (past + 80) / 120));
        const a = rows[Math.max(0, k - 1)], b = rows[Math.min(rows.length - 1, k + 1)], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1, nx = -dz / l, nz = dx / l, fall = (a[2] - b[2]) / l;
        const speed = Math.min(9, 1.1 + Math.sqrt(Math.max(0, fall)) * 26) * (q[2] < 1.5 ? 0.5 : 1);
        let near = 0; for (const f of D.falls) { near = Math.max(near, gauss(Math.hypot(q[0] - f.foot[0], q[1] - f.foot[2]), f.width * 1.6) * (q[2] < f.lip[1] - 20 ? 1 : 0)); if (lip === f) near = Math.max(near, 0.65 * gauss(Math.hypot(q[0] - f.lip[0], q[1] - f.lip[2]), 90)); }
        if (was) way += (q[4] - was[0]) * 2 / (speed + was[1]);
        was = [q[4], speed];
        for (let i = 0; i <= across; i++) {
            tau.push(way);
            const s = (i / across * 2 - 1), w = q[3] * 1.05 * (1 + 1.3 * open * open), x = q[0] + nx * s * w, z = q[1] + nz * s * w;
            mouth.push(Math.min(1, gone + open * Math.min(1, Math.max(0, (Math.abs(s) - 0.3) / 0.7)) * 0.9));
            pos.push(x, q[2] + 0.02, z); wat.push(pooled(x, z) ? -0.05 : q[5] ? 1.4 * (1 - s ** 6) : (q[2] - C.ground(x, z)) * Math.min(1, Math.max(0, (q[2] - 0.25) / 0.9)), r.lava ? Math.min(0.8, Math.max(0, fall - 0.3) * 1.6) : Math.min(r.hot ? 0.4 : 1, near + Math.max(0, fall - 0.004) * 11), r.lava ? s * 1.05 : r.hot ? 3 + Math.abs(s) : 0, speed); flow.push(s * w, q[4]);
        }
    });
    // (nothing is drawn of it where it lies wholly inside a winding pool: its banks' foam showed as a straight white line across the water)
    const under = []; for (let v = 0; v < pos.length; v += 3) under.push(pooled(pos[v], pos[v + 2]));
    for (let k = 0; k + 1 < rows.length; k++) for (let i = 0; i < across; i++) { const p = k * (across + 1) + i, q = p + 1, s = p + across + 1, t = s + 1; if (!(under[p] && under[q] && under[s])) idx.push(p, q, s); if (!(under[q] && under[t] && under[s])) idx.push(q, t, s); }
    // drawn whichever way the winding falls
    return shape(pos, wat, flow, idx, mouth, tau);
}
// ---------- a fall ----------
// The water leaves the lip, falls, and where the rock comes up under it runs down the face or strikes a ledge and jumps out
// again (a tall one is thrown off two steps of its own, rock or no rock). Its shape is one mesh in four layers, drawn in
// this order: the wet dark rock round it, the foam on the water at its foot, a thin veil, and strands that each find their
// own way down, narrow at the lip and wide at the foot. sheets: how rich (the tier's). Also `spots`: where it strikes and
// where it ends, for the mist there.
// aFall (side -1..1, seconds the water has been falling, the layer: 0 veil, 1 strand, 2 rock, 3 foam, half a strand's
// width: the card turned to the eye in the shader), aDir (the way it goes, and how far down, 0..1), aSeed
export function fallShape(isle, f, sheets, mist = 1) {
    const C = isle.C, [lx, ly, lz] = f.lip, foot = f.foot[1], H = ly - foot, dx = f.foot[0] - lx, dz = f.foot[2] - lz, L = Math.hypot(dx, dz) || 1, ox = dx / L, oz = dz / L, ax = -oz, az = ox, W = f.width, r = rng(Math.round(lx * 7 + lz * 13 + W));
    const ground = (s, u) => C.ground(lx + ox * s + ax * u, lz + oz * s + az * u);
    // the way down, s m out from the lip and y m high
    const way = [], hits = [], dt = 0.04;
    let s = -Math.min(14, W * 0.6), y = ly + 0.4, vs = f.sheer ? 3 : 8, vy = 0, t = 0, ledge = H > 150 && !f.sheer ? [ly - H * 0.32, ly - H * 0.66] : [], last = -1e9;
    for (let k = 0; k < 2500; k++) {
        way.push({ s, y, t });
        if (y <= foot + 0.4) break;
        t += dt; s += vs * dt;
        if (s < 0) continue;
        vy = Math.max(-34, vy - 9.81 * dt); y += vy * dt;
        const g = ground(s, 0) + 1.2, strike = () => { if (last - y > 14 || last < -1e8) { hits.push([lx + ox * s, y, lz + oz * s]); last = y; } };
        if (ledge.length && y < ledge[0]) { ledge.shift(); strike(); vy = 3.5; vs += 4 + r() * 3; }
        if (y < g) {
            if (vy < -10 && g > foot + 10) { strike(); vy = -vy * 0.14; vs = 6 + r() * 4; y = g; }
            else { y = g; vy = Math.max(-34, Math.min(0, (ground(s + vs * dt, 0) + 1.2 - g) / dt)); }
        }
    }
    const end = way[way.length - 1]; end.y = Math.max(foot + 0.3, end.y);
    // rows evenly along it
    let len = 0; const along = [0];
    for (let i = 1; i < way.length; i++) along.push(len += Math.hypot(way[i].s - way[i - 1].s, way[i].y - way[i - 1].y));
    const N = 96, rows = [];
    for (let i = 0, j = 0; i <= N; i++) {
        const d = len * i / N; while (j < way.length - 2 && along[j + 1] < d) j++;
        const a = way[j], b = way[j + 1] || a, q = Math.min(1, Math.max(0, (d - along[j]) / ((along[j + 1] - along[j]) || 1))), Y = a.y + (b.y - a.y) * q, S = a.s + (b.s - a.s) * q;
        const frac = Math.min(1, Math.max(0, (ly - Y) / H));
        rows.push({ s: S, y: Y, t: a.t + (b.t - a.t) * q, frac, wide: 0.6 + 0.4 * frac + 0.2 * frac * frac, g: null });
    }
    // the rock under each row, five places across
    const SPAN = 1.5 * W + 6, at = [-1, -0.5, 0, 0.5, 1];
    for (const q of rows) q.g = at.map(k => q.s < 0 ? -1e9 : ground(q.s, k * SPAN) + 1);
    const over = (q, u) => { const p = Math.min(3.999, Math.max(0, (u / SPAN + 1) * 2)), i = p | 0; return q.g[i] + (q.g[i + 1] - q.g[i]) * (p - i); };
    const pos = [], fall = [], dir = [], seed = [], idx = [];
    const vert = (p, a, d, sd) => { pos.push(p[0], p[1], p[2]); fall.push(...a); dir.push(...d); seed.push(sd); };
    const grid = (nr, nc) => { const v = pos.length / 3 - (nr + 1) * (nc + 1); for (let i = 0; i < nr; i++) for (let c = 0; c < nc; c++) { const p = v + i * (nc + 1) + c; idx.push(p, p + 1, p + nc + 1, p + 1, p + nc + 2, p + nc + 1); } };
    const world = (s, u, y) => [lx + ox * s + ax * u, y, lz + oz * s + az * u];
    // the wet rock
    const wet = rows.filter(q => q.s >= 0);
    if (wet.length > 2) {
        const nr = Math.min(48, wet.length - 1);
        for (let i = 0; i <= nr; i++) {
            const q = wet[Math.round(i / nr * (wet.length - 1))];
            for (let c = 0; c <= 8; c++) { const k = c / 4 - 1, u = k * (W * 0.9 * q.wide + 7); vert(world(q.s + 0.8, u, ground(q.s + 0.8, u) + 0.9), [k, 0, 2, 0], [0, -1, 0, i / nr], 0); }
        }
        grid(nr, 8);
    }
    // the foam where it comes down
    {
        // (into the sea it is surf, wide: it fills the cove a fall has cut)
        const sea = foot < 1, cove = sea ? isle.D.relief.find(o => o.op === "hollow" && o.floor < 0 && Math.hypot(o.x - f.foot[0], o.z - f.foot[2]) < o.r * 1.6) : null;
        let ex = lx + ox * end.s, ez = lz + oz * end.s, R = sea ? 80 : W * 1.3 + 9;
        if (cove) { R = Math.max(R, cove.r * 1.25 + Math.hypot(cove.x - ex, cove.z - ez) * 0.4); ex += (cove.x - ex) * 0.6; ez += (cove.z - ez) * 0.6; }
        const level = (C.water(ex, ez) ?? foot) + (sea ? 1.0 : 0.35);
        for (let i = 0; i <= 6; i++) for (let a = 0; a <= 32; a++) { const th = a / 32 * Math.PI * 2, c = Math.cos(th), n = Math.sin(th), k = i / 6; vert([ex + c * R * k, level, ez + n * R * k], [k, 0, 3, 0], [c, 0, n, 1], 0); }
        grid(6, 32);
    }
    // the way of a layer's row i: the direction it goes there
    const heading = (i) => { const a = rows[Math.max(0, i - 1)], b = rows[Math.min(N, i + 1)], l = Math.hypot(b.s - a.s, b.y - a.y) || 1; return [ox * (b.s - a.s) / l, (b.y - a.y) / l, oz * (b.s - a.s) / l]; };
    // the veil behind the strands
    for (let i = 0; i <= N; i++) {
        const q = rows[i], d = heading(i);
        for (let c = 0; c <= 6; c++) { const k = c / 3 - 1, u = k * W / 2 * q.wide * 1.15; vert(world(q.s - 0.6, u, Math.max(q.y - 0.4, over(q, u))), [k, q.t, 0, 0], [...d, q.frac], 0.37); }
    }
    grid(N, 6);
    // the strands
    const n = Math.max(4, Math.min(20, Math.round((5 + W / 5) * sheets / 3)));
    for (let k = 0; k < n; k++) {
        const u0 = ((k + 0.15 + 0.7 * r()) / n * 2 - 1) * W * 0.5, out = (r() - 0.35) * (2 + W * 0.14), ph = r() * 6.283, wave = (0.03 + 0.07 * r()) * W, sd = r(), thick = W * (0.42 / n + 0.028) * (0.6 + 0.9 * r()), from = r() < 0.4 ? 0.08 + 0.4 * r() : 0, till = r() < 0.3 ? 0.55 + 0.4 * r() : 2, rows0 = [];
        for (let i = 0; i <= N; i++) {
            const q = rows[i], u = u0 * q.wide * (1 + 0.3 * q.frac * Math.sin(ph * 3)) + (Math.sin(q.frac * 11 + ph) + 0.35 * Math.sin(q.frac * 29 + ph * 5)) * wave * 0.75 * Math.min(1, q.frac * 2.5), open = Math.min(1, Math.max(0, (q.frac - from) * 8 + (from ? 0 : 1))) * Math.min(1, Math.max(0, (till - q.frac) * 7));
            rows0.push({ p: world(q.s + out * q.frac, u, Math.max(q.y + 0.2, over(q, u) + 0.4)), hw: Math.max(0.7, thick * (0.8 + 0.9 * q.frac)) * open, t: q.t, frac: q.frac });
        }
        for (let i = 0; i <= N; i++) {
            const a = rows0[Math.max(0, i - 1)].p, b = rows0[Math.min(N, i + 1)].p, l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) || 1, q = rows0[i];
            for (const side of [-1, 1]) vert(q.p, [side, q.t, 1, Math.max(0.01, q.hw)], [(b[0] - a[0]) / l, (b[1] - a[1]) / l, (b[2] - a[2]) / l, q.frac], sd);
        }
        grid(N, 1);
    }
    // the mist: many thin layers, only where water strikes (the ledges, the foot, and the low drift off the foot into the
    // woods). Each card is moved out along the fall's way, lifted or made smaller until no rock stands in its middle part,
    // so that it has no edge where it meets a wall. [x, y, z, size, strength, how wide against high]
    const cards = [], thin = W > 30 ? 0.68 : 1;
    const card = (x, y, z, size, str, wide) => {
        if (f.sheer) return void cards.push([x, y, z, size, str, wide]);   // (in a shaft no wind carries it off: it hangs where the water is)
        for (let k = 0; k < 9; k++) {
            const R = size * wide * 0.27; let top = C.ground(x, z) - y + size * 0.16;
            for (let a = 0; a < 6; a++) top = Math.max(top, C.ground(x + Math.cos(a * 1.047) * R, z + Math.sin(a * 1.047) * R) - y + size * 0.05);
            if (top <= 0) break;
            x += ox * size * 0.09; z += oz * size * 0.09; y += Math.min(top, size * 0.12); if (k > 2) { size *= 0.85; wide = Math.max(1, wide * 0.92); }
        }
        cards.push([x, y, z, size, str, wide]);
    };
    {
        const fx = lx + ox * end.s, fz = lz + oz * end.s, top = Math.min(95, H * 0.3);
        for (let i = 0, n = Math.round((W > 30 ? 40 : 26) * mist); i < n; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * (W * 0.9 + 6), up = r() ** 1.8 * top; const c = [fx + Math.cos(a) * d, foot + 6 + up, fz + Math.sin(a) * d, W * (1 + r() * 1.2) + 18 + up * 0.45, 0.23 * thin * (1 - up / (top * 1.2)), 1.5];
            // (in a shaft it stays where the water strikes, and small)
            if (f.sheer) cards.push([fx + Math.cos(a) * d * 0.5, foot + 4 + up * 0.5, fz + Math.sin(a) * d * 0.5, 12 + c[3] * 0.2, c[4] * 1.4, 1.5]); else card(...c); }
        for (let i = 0, n = f.sheer ? 0 : Math.round(10 * mist); i < n; i++) { const d = W * (0.8 + 2.4 * r()) + 15, q = (r() - 0.5) * (W * 2 + 40); card(fx + ox * d + ax * q, foot + 8 + r() * 14, fz + oz * d + az * q, W * 1.5 + 40, 0.14 * thin, 2.6); }
        // (down a sheer shaft it comes apart in the air: thin smoke of it hangs beside the lower half)
        if (f.sheer) for (const k of [0.45, 0.62, 0.78, 0.9]) { const q = rows[Math.round(k * N)]; for (let i = 0, n = Math.round(3 * mist); i < n; i++) card(lx + ox * q.s + ax * (r() - 0.5) * W, q.y + (r() - 0.5) * 14, lz + oz * q.s + az * (r() - 0.5) * W, W * (0.9 + k) + r() * 8, 0.3 * k, 0.9); }
        for (const [hx, hy, hz] of hits) for (let i = 0, n = Math.round(7 * mist); i < n; i++) card(hx + ox * r() * 5 + ax * (r() - 0.5) * W * 0.7, hy - 1 + r() * r() * 9, hz + oz * r() * 5 + az * (r() - 0.5) * W * 0.7, W * 0.7 + 12 + r() * 12, 0.15 * thin * Math.min(1, 0.4 + W / 34), 2.4);
    }
    const spots = { cards };
    return { pos: Float32Array.from(pos), fall: Float32Array.from(fall), dir: Float32Array.from(dir), seed: Float32Array.from(seed), idx: Uint32Array.from(idx), spots };
}
