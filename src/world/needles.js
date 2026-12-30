import { dcos, dpow, dsin, gnoise, hypot } from "./dmath.js";

// ---------- standing rocks: ranks of limestone blades ----------
// An island's `rocks` (src/data/isles/hacklestone-rocks.js: [kind, x, z, y, turn, size, tilt]) in the browser game. Each kind is a few fins
// that taper upwards, and the same fins are drawn (needleMesh) and flown into (needleDist), so the gap you see is the gap there is.
// A fin: [x, z, half its length, half its depth, its height, how flat its top is (0 a point, 1 a table)], in the rock's own axes. The sizes are
// the headset game's models' (art/scripts/epic/needles.mjs HALF, HIGH, DEEP), which the lanes between them were laid out for.
const RAD = Math.PI / 180;
const FINS = {
    wall_long: [[-13, 0.6, 8, 6.4, 43], [-3, -0.4, 9.5, 7.4, 61], [8.5, 0.5, 8.5, 6.8, 52], [16.5, 0, 5.4, 5, 31]],
    wall_low: [[-7.5, 0, 6, 5, 19], [0.5, 0.4, 7, 5.4, 26], [8.5, -0.3, 5.4, 4.6, 16]],
    twin: [[-6.4, 0.6, 6.4, 8.6, 50], [6.6, -0.8, 6, 8, 43]],
    spire: [[0, 0, 7.6, 8, 79], [5.4, 2.4, 4.6, 5, 37], [-4.6, -3, 4.8, 5.2, 26]],
    // (a needle's eye: two blades that lean together; the seventh number: how far a fin's top stands aside of its foot)
    eye: [[-18, 0, 7.5, 6.5, 80, 0, 16], [18, 0, 7.5, 6.5, 80, 0, -16], [-24, 1, 5, 5, 30], [23, -1, 5, 5, 24]],
    // (the comb-maker's: a level place 34 m up the wall)
    camp: [[0, 1, 12, 8.5, 34, 1]],
};
const SUNK = 9;
// no blade stands true: each leans its own way, more the higher up (a number for x and one for z; the comb-maker's, the eyes and the
// bridge's pair stand as they were made)
const leanOf = (kind, x, z) => kind === "camp" || kind === "eye" || (Math.abs(x - 121) < 30 && z > 80 && z < 190) ? [0, 0] : [0.15 * gnoise(x * 0.019, z * 0.023, 771), 0.15 * gnoise(x * 0.023, z * 0.019, 772)];
// A "fallen" one is an arch of rock left between two blades: thin and high at its crown, its haunches swelling down and out into the
// blade at either end. At q m along it from its middle (50 at the blades): how far its own middle line stands over the straight one,
// and half its depth and half its width there
// (o.up: how deep its upper half is: rain has left it in teeth and notches; k: which rock, so that no two are alike)
const archAt = (q, o, k) => {
    const a = Math.min(1, Math.abs(q) / 50), end = Math.max(0, (Math.abs(q) - 50) / 8), shut = Math.max(0, 1 - end * end), leg = Math.max(0, a - 0.6) / 0.4;
    o.lift = 10 * (1 - a * a) - 5 - 15 * leg * leg; o.hv = (6.4 + 10 * a * a * a) * shut; o.hz = (7 + 5.5 * a * a * a) * shut;
    o.up = o.hv * (1 + Math.max(0, gnoise(q / 7.5 + k, k * 1.7, 4177)) * 1.5 + 0.25 * gnoise(q / 19 + k, 0.3, 4178));
    return o;
};
const AT = {};
// how thick a fin still is at the share t of its height
const taper = (t, flat) => t <= 0 ? 1 + 0.12 * Math.min(1, -t * 4) : flat ? (t < 1 ? 1 - 0.12 * t : 0) : Math.max(0, 1 - 0.9 * dpow(Math.min(1, t), 1.75));
export function needlesOf(D) {
    if (!D.rocks) return null;
    const list = [], G = new Map();
    for (const [kind, x, z, y, turn, size, tilt] of D.rocks) {
        const fallen = kind === "fallen"; if (!fallen && !FINS[kind]) continue;
        const r = { kind, x, z, y: kind === "camp" ? y - 34 : y, s: size, c: dcos(turn * RAD), n: dsin(turn * RAD), tc: dcos((tilt || 0) * RAD), tn: dsin((tilt || 0) * RAD), fallen }; [r.lx, r.lz] = fallen ? [0, 0] : leanOf(kind, x, z); r.reach = (fallen ? 62 : 33) * size; r.top = fallen ? y + 40 * size : r.y + Math.max(...FINS[kind].map(f => f[4])) * size; list.push(r);
        for (let j = Math.floor((z - r.reach) / 96); j <= Math.floor((z + r.reach) / 96); j++) for (let i = Math.floor((x - r.reach) / 96); i <= Math.floor((x + r.reach) / 96); i++) { const k = i * 4096 + j; if (!G.has(k)) G.set(k, []); G.get(k).push(r); }
    }
    return { list, near: (x, z) => G.get(Math.floor(x / 96) * 4096 + Math.floor(z / 96)) };
}
// how far (x, y, z), from the island's middle, is from the nearest of them (m; negative inside; never more than 30)
export function needleDist(N, x, y, z) {
    const L = N.near(x, z); let best = 30; if (!L) return best;
    for (const r of L) {
        if (y > r.top + 30) continue;
        const dx = x - r.x, dz = z - r.z; let X = (dx * r.c - dz * r.n) / r.s, Z = (dx * r.n + dz * r.c) / r.s, Y = (y - r.y) / r.s;
        if (r.fallen) {
            const q = X * r.tc + Y * r.tn, over = Math.max(0, Math.abs(q) - 55), A = archAt(Math.max(-55, Math.min(55, q)), AT, r.x * 0.01), p = Y * r.tc - X * r.tn - A.lift, hv = p > 0 ? A.up : A.hv;
            let d = (hypot(p / hv, Z / A.hz) - 1) * Math.min(hv, A.hz); if (over) d = hypot(over, Math.max(0, d));
            best = Math.min(best, d * r.s); continue;
        }
        const up = Math.max(0, Y); X -= r.lx * up * up / 70; Z -= r.lz * up * up / 70;
        for (const f of FINS[r.kind]) {
            const t = Y / f[4], fx = f[0] + (f[6] || 0) * Math.max(0, Math.min(1, t)); let d;
            if (t > 1) { d = hypot(Math.max(0, Math.abs(X - fx) - (f[5] ? f[2] : 0.8)), Math.max(0, Math.abs(Z - f[1]) - (f[5] ? f[3] : 0.8))); d = hypot(d, Y - f[4]); }
            else { const w = Math.max(0.08, taper(t, f[5])), a = f[2] * w, b = f[3] * w; d = (hypot((X - fx) / a, (Z - f[1]) / b) - 1) * Math.min(a, b); if (d > 0) d = Math.max(d, 0.01); }
            best = Math.min(best, d * r.s);
        }
    }
    return best;
}
// some of the rocks as one mesh: positions and normals from the island's middle. fine: rings up and corners round each fin
export function needleMesh(list, seed, fine) {
    const round = fine ? 16 : 7, pos = [], idx = [], P = [0, 0, 0];
    const push = (r, X, Y, Z) => {
        if (r.fallen) { const q = X * r.tc - Y * r.tn, p = X * r.tn + Y * r.tc; X = q; Y = p; }
        if (!r.fallen) { const up = Math.max(0, Y); X += r.lx * up * up / 70; Z += r.lz * up * up / 70; }
        P[0] = r.x + (X * r.c + Z * r.n) * r.s; P[1] = r.y + Y * r.s; P[2] = r.z + (Z * r.c - X * r.n) * r.s; pos.push(P[0], P[1], P[2]);
    };
    // rain has cut it: deep flutes down its sides, ledges across them, and no two alike
    const cut = (r, k, a, t) => { const o = r.x * 0.013 + r.z * 0.017 + k * 3.3, f = Math.abs(gnoise(a * 2.6 + o, t * 0.5 + o, seed + 41)), g = gnoise(a * 1.1 + o, t * 2.4 - o, seed + 42), l = gnoise(o, t * 9 + o, seed + 43); return 1 + (0.34 * f - 0.17) + 0.13 * g + 0.07 * l; };
    const ring = (r, k, at, up = fine ? 17 : 6) => { const b = pos.length / 3; for (let j = 0; j <= up; j++) for (let i = 0; i < round; i++) at(j / up, i / round * 6.2832); const n = pos.length / 3; at(2, 0); for (let j = 0; j < up; j++) for (let i = 0; i < round; i++) { const q = (i + 1) % round, p = b + j * round; idx.push(p + i, p + round + i, p + q, p + q, p + round + i, p + round + q); } for (let i = 0; i < round; i++) idx.push(b + up * round + i, n, b + up * round + (i + 1) % round); };
    for (const r of list) {
        if (r.fallen) { ring(r, 9, (v, a) => { if (v === 2) return push(r, 58, -20, 0); const q = -58 + 116 * v, A = archAt(q, AT, r.x * 0.01), w = cut(r, 9, a, v * 3) * cut(r, 4, a * 0.6, v * 7), c = -dcos(a); push(r, q, A.lift + c * (c > 0 ? A.up : A.hv) * w, dsin(a) * A.hz * w); }, fine ? 44 : 14); continue; }
        FINS[r.kind].forEach((f, k) => ring(r, k, (v, a) => {
            if (v === 2) return push(r, f[0] + (f[6] || 0), f[4], f[1]);
            const t = (v * (f[4] * (f[5] ? 1 : 0.985) + SUNK) - SUNK) / f[4], w = Math.max(f[5] ? 0.86 : 0.05, taper(f[5] ? Math.min(t, 0.99) : t, f[5])) * cut(r, k, a, t); push(r, f[0] + (f[6] || 0) * Math.max(0, Math.min(1, t)) + dcos(a) * f[2] * w, t * f[4], f[1] + dsin(a) * f[3] * w);
        }));
    }
    // (each corner's normal from the faces round it)
    const n = new Float32Array(pos.length);
    for (let i = 0; i < idx.length; i += 3) { const a = idx[i] * 3, b = idx[i + 1] * 3, c = idx[i + 2] * 3, ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2], X = uy * vz - uz * vy, Y = uz * vx - ux * vz, Z = ux * vy - uy * vx; for (const q of [a, b, c]) { n[q] += X; n[q + 1] += Y; n[q + 2] += Z; } }
    for (let i = 0; i < n.length; i += 3) { const l = hypot(hypot(n[i], n[i + 1]), n[i + 2]) || 1; n[i] /= l; n[i + 1] /= l; n[i + 2] /= l; }
    return { pos: Float32Array.from(pos), nrm: n, idx: Uint32Array.from(idx) };
}
