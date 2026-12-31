// ---------- the hills' real shape, drawn: buttresses, gullies, ledges and broken rock on steep ground ----------
// docs/ARCHITECTURE.md ("Relief"). The islands' height field (world/islands.js landH, a vertex each 8.5 m) is as smooth as a
// cloth over a chair: right for the wheels and from afar, but no rock face. Here the squares of it that are steep are cut `cut` times
// finer and their points pushed out and in along the ground's own direction: buttresses and gullies tens of metres wide,
// beds of rock standing out as ledges, and blocks that have cracked away from each other. Level ground is left exactly as it was
// (its squares, and their edges, are the coarse ones), and so is everything near a strip: nothing the wheels can meet
// changes, and the physics, the placement and the heights never read any of this. Pure numbers, no three.js:
// world/reliefworker.js runs it in a Web Worker. Deterministic (dmath), though only the picture depends on it.
import { gnoise, gnoise3, hash3, hypot, smooth } from "./dmath.js";

const F1 = { v: 0, d: 0, e: 0 };
// the cell of a jittered lattice (cells `s` metres wide, flatter than wide by `flat`) that (x, y, z) is in: d, the plane of
// its own it lies on (a facet: how far out here), v its own number (0 to 1), e how far the next cell is (0 on the crack)
function facet(x, y, z, s, flat, seed) {
    const X = x / s, Y = y / (s * flat), Z = z / s, xi = Math.floor(X), yi = Math.floor(Y), zi = Math.floor(Z);
    let a = 1e9, b = 1e9, bh = 0, bx = 0, by = 0, bz = 0;
    for (let k = -1; k <= 1; k++) for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
        const h = hash3(xi + i, yi + j, zi + k, seed), dx = xi + i + 0.1 + 0.8 * (h & 1023) / 1023 - X, dy = yi + j + 0.1 + 0.8 * (h >>> 10 & 1023) / 1023 - Y, dz = zi + k + 0.1 + 0.8 * (h >>> 20 & 1023) / 1023 - Z, d = dx * dx + dy * dy + dz * dz;
        if (d < a) { b = a; a = d; bh = h; bx = dx; by = dy; bz = dz; } else if (d < b) b = d;
    }
    const q = Math.imul(bh ^ bh >>> 15, 0x2c1b3c6d) >>> 0, n = k => ((q >>> k & 255) / 255 - 0.5) * 2;
    F1.v = (q >>> 24) / 255; F1.d = bx * n(0) + by * n(8) + bz * n(16); F1.e = Math.sqrt(b) - Math.sqrt(a);
}
// how far out the rock stands at a point (m), and how deep in a crack or under a ledge it is (0 to 1)
const D = { out: 0, dent: 0 };
function rock(x, y, z, S, seed) {
    // buttresses and gullies: they run down the hill, so they change slowly with the height; the gullies cut sharp
    const g = gnoise3(x / S.butt, y / (S.butt * 3), z / S.butt, seed), g2 = gnoise3(x / (S.butt * 0.42) + 7, y / (S.butt * 1.1), z / (S.butt * 0.42), seed + 1);
    let o = S.high * ((1 - Math.abs(g) * 2.6) * 0.55 + g2 * 0.55);
    // beds: each stands out by its own hardness, its top edge weathered back; they dip and wander
    const q = (y + S.dip[0] * x + S.dip[1] * z + 5 * gnoise(x / 60, z / 60, seed + 2) + 1.3 * gnoise(x / 13, z / 13, seed + 3)) / S.bed, qi = Math.floor(q), f = q - qi, hard = (hash3(qi, 3, 5, seed) & 255) / 255, next = (hash3(qi + 1, 3, 5, seed) & 255) / 255;
    const bed = hard + (next - hard) * smooth(0.86, 1, f), keep = smooth(-0.35, 0.25, gnoise3(x / 45, y / 45, z / 45, seed + 4));
    o += S.ledge * (bed - 0.5) * keep;
    // blocks: big ones, and smaller ones in them
    facet(x, y, z, S.block, 0.62, seed + 5);
    const crack = 1 - smooth(0, 0.13, F1.e); o += S.out * ((F1.v - 0.5) * 1.1 + F1.d * 0.9 - crack * 0.45);
    let dent = crack * 0.7 + (1 - F1.v) * 0.2;
    facet(x + 31, y, z - 17, S.block * 0.4, 0.7, seed + 6);
    const c2 = 1 - smooth(0, 0.16, F1.e); o += S.out * 0.4 * ((F1.v - 0.5) + F1.d * 0.9 - c2 * 0.4);
    D.out = o; D.dent = Math.min(1, dent + c2 * 0.35 + smooth(0.15, 0, f) * keep * 0.4 * smooth(0, 0.3, hard - next + 0.3));
}

// q: { n, step, h (n × n heights), ny (their normals' up), free (0 to 1 a point: 0 where nothing may change), shape
// (src/data/surfaces.js RELIEF), held (HELD), cut, seed, x0, z0 }. Returns the whole ground's mesh in the grid's own frame (0, 0 its
// first point): pos, nrm, idx, and for each vertex where on the grid it came from (at: x and z in squares), how far it is
// rock-shaped (mask) and how deep in a crack (dent), and for lift(): the fine lattice's own list
export function reliefMesh({ n, step, h, ny, free, shape: S, held: K, cut, seed, x0, z0 }) {
    const m = new Float32Array(n * n), sq = n - 1, fine = sq * cut + 1, s = step / cut;
    for (let k = 0; k < n * n; k++) m[k] = smooth(S.from, S.full, ny[k]) * free[k] * smooth(-6, -2, h[k]);
    const is = new Uint8Array(sq * sq); let cells = 0;
    for (let z = 0; z < sq; z++) for (let x = 0; x < sq; x++) { const k = z * n + x; if (m[k] > 0.004 || m[k + 1] > 0.004 || m[k + n] > 0.004 || m[k + n + 1] > 0.004) { is[z * sq + x] = 1; cells++; } }
    // the vertices: one for each lattice point a square uses
    const slot = new Int32Array(fine * fine).fill(-1), list = [], use = (u, v) => { const k = v * fine + u; if (slot[k] < 0) { slot[k] = list.length; list.push(k); } return slot[k]; };
    const idx = new Uint32Array(cells * cut * cut * 6 + (sq * sq - cells) * 6); let w = 0;
    for (let z = 0; z < sq; z++) for (let x = 0; x < sq; x++) {
        const c = is[z * sq + x] ? 1 : cut, r = is[z * sq + x] ? cut : 1;
        // (the squares are cut from (1, 0) to (0, 1), as the coarse ground's are: three's plane)
        for (let j = 0; j < r; j++) for (let i = 0; i < r; i++) { const u = x * cut + i * c, v = z * cut + j * c, a = use(u, v), b = use(u, v + c), d = use(u + c, v), e = use(u + c, v + c); idx[w++] = a; idx[w++] = b; idx[w++] = d; idx[w++] = b; idx[w++] = e; idx[w++] = d; }
    }
    const N = list.length, pos = new Float32Array(N * 3), nrm = new Float32Array(N * 3), at = new Float32Array(N * 2), mask = new Float32Array(N), dent = new Float32Array(N), lift = new Float32Array(N);
    const H = (i, j) => h[(j < 0 ? 0 : j > sq ? sq : j) * n + (i < 0 ? 0 : i > sq ? sq : i)];
    const W = [0, 0, 0, 0], G = [0, 0, 0, 0], V = [0, 0, 0, 0], Q = [0, 0, 0, 0], cubic = (t, a, b) => { const t2 = t * t, t3 = t2 * t; a[0] = (-t3 + 2 * t2 - t) / 2; a[1] = (3 * t3 - 5 * t2 + 2) / 2; a[2] = (-3 * t3 + 4 * t2 + t) / 2; a[3] = (t3 - t2) / 2; b[0] = (-3 * t2 + 4 * t - 1) / 2; b[1] = (9 * t2 - 10 * t) / 2; b[2] = (-9 * t2 + 8 * t + 1) / 2; b[3] = (3 * t2 - 2 * t) / 2; };
    for (let p = 0; p < N; p++) {
        const u = list[p] % fine, v = (list[p] - u) / fine, fx = u / cut, fz = v / cut, i = Math.min(sq - 1, Math.floor(fx)), j = Math.min(sq - 1, Math.floor(fz)), a = fx - i, b = fz - j, k = j * n + i;
        const mm = (m[k] * (1 - a) + m[k + 1] * a) * (1 - b) + (m[k + n] * (1 - a) + m[k + n + 1] * a) * b;
        let y = a + b <= 1 ? h[k] + (h[k + 1] - h[k]) * a + (h[k + n] - h[k]) * b : h[k + n + 1] + (h[k + n] - h[k + n + 1]) * (1 - a) + (h[k + 1] - h[k + n + 1]) * (1 - b);
        let X = fx * step, Z = fz * step;
        at[p * 2] = fx; at[p * 2 + 1] = fz; mask[p] = mm;
        if (mm > 0.002) {
            cubic(a, W, G); cubic(b, V, Q);
            let c = 0, gx = 0, gz = 0; for (let r = 0; r < 4; r++) for (let t = 0; t < 4; t++) { const e = H(i + t - 1, j + r - 1); c += e * W[t] * V[r]; gx += e * G[t] * V[r]; gz += e * W[t] * Q[r]; }
            gx /= step; gz /= step;
            const y0 = y; y += (c - y) * smooth(0, 0.35, mm);
            rock(x0 + X, y, z0 + Z, S, seed);
            // held to what is hit (the smooth ground): the rock's shape moved back where it is steep, and never far out of it
            // (data/surfaces.js HELD)
            const l = Math.sqrt(1 + gx * gx + gz * gz), v = D.out - K.back * S.high * smooth(K.steep[0], K.steep[1], 1 / l);
            const o = (v > 0 ? v / (1 + v / K.out) : v) * mm; dent[p] = D.dent * smooth(0.05, 0.5, mm);
            X -= gx / l * o; Z -= gz / l * o; y += o / l; lift[p] = y - y0 + (gx * gx + gz * gz) / l * o;
        }
        pos[p * 3] = X; pos[p * 3 + 1] = y; pos[p * 3 + 2] = Z;
    }
    for (let t = 0; t < idx.length; t += 3) {
        const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3, ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
        const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
        for (const k of [a, b, c]) { nrm[k] += x; nrm[k + 1] += y; nrm[k + 2] += z; }
    }
    for (let p = 0; p < N * 3; p += 3) { const l = hypot(hypot(nrm[p], nrm[p + 1]), nrm[p + 2]) || 1; nrm[p] /= l; nrm[p + 1] /= l; nrm[p + 2] /= l; }
    return { pos, nrm, idx, at, mask, dent, lift, slot, fine, s };
}
// a coarse grid's values (c of them a point) at the mesh's vertices, as bytes or floats like `from`
export function atVertices(at, n, from, c, out = new from.constructor(at.length / 2 * c)) {
    const round = !(from instanceof Float32Array);
    for (let p = 0, N = at.length / 2; p < N; p++) {
        const fx = at[p * 2], fz = at[p * 2 + 1], i = Math.min(n - 2, Math.floor(fx)), j = Math.min(n - 2, Math.floor(fz)), a = fx - i, b = fz - j, k = (j * n + i) * c, d = n * c;
        for (let e = 0; e < c; e++) { const v = (from[k + e] * (1 - a) + from[k + c + e] * a) * (1 - b) + (from[k + d + e] * (1 - a) + from[k + d + c + e] * a) * b; out[p * c + e] = round ? v + 0.5 : v; }
    }
    return out;
}
// the mesh, and at its vertices what q.layers has on the coarse grid ({ name: [values, how many a point] }), as r.layers
export function reliefWith(q) { const r = reliefMesh(q); r.layers = {}; for (const k in q.layers || {}) r.layers[k] = atVertices(r.at, q.n, q.layers[k][0], q.layers[k][1]); return r; }
// how much higher the drawn ground stands than the smooth one at (x, z) of the grid's own frame
export function liftAt(R, x, z) {
    const u = Math.round(x / R.s), v = Math.round(z / R.s), k = u >= 0 && v >= 0 && u < R.fine && v < R.fine ? R.slot[v * R.fine + u] : -1;
    return k < 0 ? 0 : R.lift[k];
}
