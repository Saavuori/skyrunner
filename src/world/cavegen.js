import { epicIsle } from "./epic.js";
import { dcos, dsin, gnoise, hypot } from "./dmath.js";

// ---------- a cave's rock and floor as meshes ----------
// world/cave.js says where the hollow is; this makes what is seen of it (in a worker: world/epicgen.js runJob). The rock's skin comes from the
// field itself, in blocks of BLOCK m, with the ground's own surface taken in round each opening, where the drawn tiles leave a hole. The floor is
// a height field like any ground. Every corner says how much daylight reaches it (0 to 1).
const CELL = 5, BLOCK = 80, RAD = Math.PI / 180;
// how much daylight there is at a point of the cave: from under each opening, and in through the gate at its end
export function caveLight(D, x, y, z) {
    let l = 0;
    for (const w of D.cave.wells) { const s = dsin(w.turn * RAD), c = -dcos(w.turn * RAD), dx = x - w.x, dz = z - w.z, a = (dx * s + dz * c) / w.long, b = (dx * c - dz * s) / w.wide, far = Math.max(0, hypot(a, b) - 0.85) * Math.min(w.long, w.wide), k = Math.min(1, w.wide / 95) * (0.62 + 0.38 * Math.min(1, Math.max(0, (y - 20) / 220))); l += k / (1 + (far / 62) * (far / 62)); }
    const H = D.cave.hall, e = H[H.length - 1], q = Math.max(0, e[0] - 40 - x); l += 1 / (1 + (q / 150) * (q / 150));
    return Math.min(1, 0.03 + l);
}
export function caveBlocks(isle) { const B = isle.C.cave.box, out = []; for (let z = B[1]; z < B[3]; z += BLOCK * 2) for (let x = B[0]; x < B[2]; x += BLOCK * 2) out.push([x, z]); return out; }
export function buildCaveRock(key, X0, Z0) {
    const { C, D } = epicIsle(key), V = C.cave, F = C.under, S = D.seed + 1390, lo = -26, hi = 470, pos = [], nrm = [], lit = [], idx = [];
    // rock: where the hollow isn't, under the ground's own surface. Negative in the rock
    const roof = new Map(), over = (x, z) => { const k = Math.round(x * 2) * 65536 + Math.round(z * 2); let h = roof.get(k); if (h === undefined) roof.set(k, h = C.over(x, z)); return h; };
    const f = (x, y, z) => Math.max(-V.hollow(x, y, z), y - over(x, z) + 0.25);
    const N = BLOCK / CELL, m = N + 3, W = new Float32Array(m * m * m), id = (a, b, c) => (c * m + b) * m + a, at = new Int32Array(m * m * m);
    for (let bz = 0; bz < 2; bz++) for (let bx = 0; bx < 2; bx++) for (let y0 = lo; y0 < hi; y0 += BLOCK) {
        const x0 = X0 + bx * BLOCK, z0 = Z0 + bz * BLOCK, mx = x0 + BLOCK / 2, mz = z0 + BLOCK / 2;
        // (far from the walls, or all of it in the open air: nothing here)
        if (Math.abs(V.hollow(mx, y0 + BLOCK / 2, mz)) > BLOCK * 0.87 + 22) continue;
        for (let c = 0; c < m; c++) for (let b = 0; b < m; b++) for (let a = 0; a < m; a++) W[id(a, b, c)] = f(x0 + (a - 1) * CELL, y0 + (b - 1) * CELL, z0 + (c - 1) * CELL);
        at.fill(-1);
        for (let c = 0; c + 1 < m; c++) for (let b = 0; b + 1 < m; b++) for (let a = 0; a + 1 < m; a++) {
            let sx = 0, sy = 0, sz = 0, k = 0;
            for (let e = 0; e < 12; e++) {
                const ax = e >> 2, p = e & 1, q = (e >> 1) & 1, o = ax === 0 ? [0, p, q] : ax === 1 ? [p, 0, q] : [p, q, 0], i0 = id(a + o[0], b + o[1], c + o[2]), i1 = i0 + (ax === 0 ? 1 : ax === 1 ? m : m * m), v0 = W[i0], v1 = W[i1];
                if (v0 < 0 === v1 < 0) continue;
                const t = v0 / (v0 - v1); sx += o[0] + (ax === 0 ? t : 0); sy += o[1] + (ax === 1 ? t : 0); sz += o[2] + (ax === 2 ? t : 0); k++;
            }
            if (!k) continue;
            const x = x0 + (a - 1 + sx / k) * CELL, y = y0 + (b - 1 + sy / k) * CELL, z = z0 + (c - 1 + sz / k) * CELL;
            // (the ground's surface only as a rim, as wide as the tiles' holes may be; and nothing far under the floor)
            const h = V.hollow(x, y, z); if (h > 26 || y < F.ground(x, z) - 9) continue;
            const e = 1.2; let gx = f(x + e, y, z) - f(x - e, y, z), gy = f(x, y + e, z) - f(x, y - e, z), gz = f(x, y, z + e) - f(x, y, z - e); const l = Math.sqrt(gx * gx + gy * gy + gz * gz) || 1;
            at[id(a, b, c)] = pos.length / 3; pos.push(x, y, z); nrm.push(gx / l, gy / l, gz / l); lit.push(y > over(x, z) - 12 ? 1 : caveLight(D, x, y, z) * (0.85 + 0.3 * gnoise(x / 19, z / 19 + y / 23, S)));
        }
        const quad = (p, q, r, t, flip) => { if (p < 0 || q < 0 || r < 0 || t < 0) return; if (flip) idx.push(p, r, q, q, r, t); else idx.push(p, q, r, q, t, r); };
        for (let c = 1; c <= N; c++) for (let b = 1; b <= N; b++) for (let a = 1; a <= N; a++) {
            const v = W[id(a, b, c)] < 0;
            if (v !== W[id(a + 1, b, c)] < 0) quad(at[id(a, b - 1, c - 1)], at[id(a, b, c - 1)], at[id(a, b - 1, c)], at[id(a, b, c)], !v);
            if (v !== W[id(a, b + 1, c)] < 0) quad(at[id(a - 1, b, c - 1)], at[id(a, b, c - 1)], at[id(a - 1, b, c)], at[id(a, b, c)], v);
            if (v !== W[id(a, b, c + 1)] < 0) quad(at[id(a - 1, b - 1, c)], at[id(a, b - 1, c)], at[id(a - 1, b, c)], at[id(a, b, c)], !v);
        }
    }
    return { pos: Float32Array.from(pos), nrm: Float32Array.from(nrm), lit: Float32Array.from(lit), idx: Uint32Array.from(idx) };
}
// the floor on a square: green where daylight comes down, gravel and mud elsewhere (lit: daylight, and how wet)
export function buildCaveFloor(key, X0, Z0) {
    const { C, D } = epicIsle(key), V = C.cave, F = C.under, size = BLOCK * 2, n = 48, s = size / n, e = n + 1, H = new Float32Array((n + 3) * (n + 3)), pos = [], nrm = [], lit = [], idx = [], P = new Float32Array(e * e);
    for (let j = 0; j < n + 3; j++) for (let i = 0; i < n + 3; i++) H[j * (n + 3) + i] = F.ground(X0 + (i - 1) * s, Z0 + (j - 1) * s);
    for (let j = 0; j < e; j++) for (let i = 0; i < e; i++) {
        const q = (j + 1) * (n + 3) + i + 1, x = X0 + i * s, z = Z0 + j * s, h = H[q], nx = (H[q - 1] - H[q + 1]) / (2 * s), nz = (H[q - n - 3] - H[q + n + 3]) / (2 * s), l = 1 / Math.sqrt(nx * nx + nz * nz + 1), w = F.water(x, z);
        P[j * e + i] = V.inBox(x, z) ? V.hollow(x, Math.max(h, -20) + 6, z) : 99; pos.push(x, h, z); nrm.push(nx * l, l, nz * l); lit.push(caveLight(D, x, h, z), w !== null || h < 0.4 ? 1 : 0);
    }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * e + i, b = a + 1, c = a + e, d = c + 1; if (Math.min(P[a], P[b], P[c], P[d]) > 12) continue; idx.push(a, c, b, b, c, d); }
    return idx.length ? { pos: Float32Array.from(pos), nrm: Float32Array.from(nrm), lit: Float32Array.from(lit), idx: Uint32Array.from(idx) } : null;
}
