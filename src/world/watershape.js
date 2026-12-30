import { lakeOut } from "./epic.js";
// ---------- the shapes of an authored island's lakes and rivers ----------
// Pure (no three.js): made in the island's worker (world/epicgen.js), drawn by render/inland.js. isle: { X, Z, D, C }.
// position, aWater (depth, broken by a fall, what it is, speed) and aFlow of each point; idx: the triangles
const gauss = (x, w) => Math.exp(-x * x / (w * w));
const shape = (pos, wat, flow, idx) => ({ pos: Float32Array.from(pos), wat: Float32Array.from(wat), flow: Float32Array.from(flow), idx: Uint32Array.from(idx) });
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
        if (v === undefined) { const x = x0 + i * STEP, z = z0 + j * STEP, s = lakeOut(l, x, z, 60); at.set(k, v = pos.length / 3); pos.push(x, l.level, z); wat.push(s > 12 ? -0.05 : l.level - C.ground(x, z), 0, 0, 0); flow.push(x + X, z + Z); }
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
    const lip = D.falls.find(f => Math.hypot(P[(n - 1) * 5] - f.lip[0], P[(n - 1) * 5 + 1] - f.lip[2]) < 120), rows = [];
    // (a river of lava, or a warm stream, that rises in a lake of its own kind begins at the lake's shore: two sheets over one another
    // would show as a patch)
    const inLake = q => C.lakes.some(l => { if (!(r.lava && l.lava) && !(r.hot && l.hot)) return false; const dx = q[0] - l.x, dz = q[1] - l.z, b = Math.round((Math.atan2(dx, -dz) / (2 * Math.PI) + 1) * 720) % 720; return Math.hypot(dx, dz) < l.T[b] - 4; });
    for (const [i, t] of steps) rows.push([at(i, t, 0), at(i, t, 1), at(i, t, 2), at(i, t, 3), at(i, t, 4)]);
    while (rows.length > 2 && inLake(rows[1])) rows.shift();
    if (lip) { const e = rows[rows.length - 1], L = Math.hypot(lip.lip[0] - e[0], lip.lip[2] - e[1]); for (let k = 1; k <= 6; k++) { const t = k / 6; rows.push([e[0] + (lip.lip[0] - e[0]) * t, e[1] + (lip.lip[2] - e[1]) * t, e[2] + (lip.lip[1] - e[2]) * t, e[3] + (lip.width / 2 - e[3]) * t, e[4] + L * t, true]); } }
    rows.forEach((q, k) => {
        const a = rows[Math.max(0, k - 1)], b = rows[Math.min(rows.length - 1, k + 1)], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1, nx = -dz / l, nz = dx / l, fall = (a[2] - b[2]) / l;
        const speed = Math.min(9, 1.1 + Math.sqrt(Math.max(0, fall)) * 26) * (q[2] < 1.5 ? 0.5 : 1);
        let near = 0; for (const f of D.falls) { near = Math.max(near, gauss(Math.hypot(q[0] - f.foot[0], q[1] - f.foot[2]), f.width * 1.6) * (q[2] < f.lip[1] - 20 ? 1 : 0)); if (lip === f) near = Math.max(near, 0.65 * gauss(Math.hypot(q[0] - f.lip[0], q[1] - f.lip[2]), 90)); }
        for (let i = 0; i <= across; i++) {
            const s = (i / across * 2 - 1), w = q[3] * 1.05, x = q[0] + nx * s * w, z = q[1] + nz * s * w;
            pos.push(x, q[2] + 0.02, z); wat.push(q[5] ? 1.4 * (1 - s ** 6) : (q[2] - C.ground(x, z)) * Math.min(1, Math.max(0, (q[2] - 0.25) / 0.9)), r.lava ? Math.min(0.8, Math.max(0, fall - 0.3) * 1.6) : Math.min(r.hot ? 0.4 : 1, near + Math.max(0, fall - 0.004) * 11), r.lava ? s * 1.05 : r.hot ? 3 + Math.abs(s) : 0, speed); flow.push(s * w, q[4]);
        }
    });
    for (let k = 0; k + 1 < rows.length; k++) for (let i = 0; i < across; i++) { const p = k * (across + 1) + i, q = p + 1, s = p + across + 1, t = s + 1; idx.push(p, q, s, q, t, s); }
    // drawn whichever way the winding falls
    return shape(pos, wat, flow, idx);
}
