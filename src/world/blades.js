// ---------- grass made of blades: the clumps of High and Ultra, instead of cards with a picture of grass ----------
// docs/ARCHITECTURE.md ("Ground cover"). A clump is some tens of single blades, each a curved strip that narrows to its
// tip, bent over by its own weight, no two alike: young green ones, old ones gone to straw, and in tall grass the stalks
// that carry the seed. Two versions: near the camera all of the blades, beyond it fewer and wider. world/groundcover.js
// draws them. No three.js: arrays only. The numbers are in data/groundcover.js BLADES.
import { BLADES } from "../data/groundcover.js";

// name: a key of BLADES, far: the version for a distance. Returns { root: x, z (−1 to 1 across the clump), a phase, half
// the blade's width (m); off: the point's place from its root (of the clump's height); side: across the blade, how wide
// there (0 to 1); normal; color; sway; index; mean: the average colour, by area }
export function clumpOf(name, far) {
    const K = BLADES[name], out = { root: [], off: [], side: [], normal: [], color: [], sway: [], index: [], mean: [0, 0, 0] };
    let seed = 1 + Object.keys(BLADES).indexOf(name) * 7919 + (far ? 104729 : 0), area = 0;
    const r = () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; };
    r(); r();
    const T = far ? [0, 0.5, 1] : [0, 0.3, 0.6, 0.84, 1], n = far ? K.far : K.near, mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
    // a strip along a curve: from the upright by a0, bending over by a1 more, towards `dir`
    const strip = (x, z, len, half, dir, face, a0, a1, foot, tip, shape, ts) => {
        const base = out.off.length / 3, ph = r() * 6.283, cd = Math.cos(dir), sd = Math.sin(dir), sx = Math.cos(face), sz = Math.sin(face), pts = [[0, 0]], N = 12;
        for (let i = 0; i < N; i++) { const a = a0 + a1 * ((i + 0.5) / N) ** 1.4, p = pts[i]; pts.push([p[0] + Math.sin(a) * len / N, p[1] + Math.cos(a) * len / N]); }
        ts.forEach((t, j) => {
            const f = t * N, i = Math.min(N - 1, Math.floor(f)), p = [0, 1].map(k => pts[i][k] + (pts[i + 1][k] - pts[i][k]) * (f - i)), a = a0 + a1 * t ** 1.4;
            const w = shape(t), c = mix(foot, tip, t ** 0.8), tan = [Math.sin(a) * cd, Math.cos(a), Math.sin(a) * sd];
            // the blade's face: square to its length and its width, turned to the sky
            let nx = -sz * tan[1], ny = sz * tan[0] - sx * tan[2], nz = sx * tan[1];
            const l = Math.hypot(nx, ny, nz) || 1, k = ny < 0 ? -1 / l : 1 / l; nx *= k; ny *= k; nz *= k;
            for (const s of j === ts.length - 1 && w === 0 ? [0] : [-1, 1]) {
                out.root.push(x, z, ph, half); out.off.push(p[0] * cd, p[1], p[0] * sd); out.side.push(sx * s * w, sz * s * w);
                out.normal.push(nx + s * sx * 0.45, ny, nz + s * sz * 0.45); out.color.push(...c); out.sway.push(Math.min(1, p[1] ** 1.6));
            }
            for (let q = 0; q < 3; q++) out.mean[q] += c[q] * w * len * half;
            area += w * len * half;
        });
        for (let j = 0; j < ts.length - 1; j++) { const o = base + j * 2; if (j === ts.length - 2 && shape(1) === 0) out.index.push(o, o + 1, o + 2); else out.index.push(o, o + 1, o + 3, o, o + 3, o + 2); }
    };
    const thick = K.width * (far ? K.wider : 1);
    for (let i = 0; i < n; i++) {
        // in tufts: most blades grow from one of a few places
        const tuft = i % K.tufts, ta = tuft * 2.4 + 0.7, tr = Math.sqrt((tuft + 0.5) / K.tufts) * 0.85, near = Math.sqrt(r()) * K.tight, na = r() * 6.283;
        const x = Math.cos(ta) * tr + Math.cos(na) * near, z = Math.sin(ta) * tr + Math.sin(na) * near, old = r() < K.old, len = K.length[0] + (K.length[1] - K.length[0]) * r() ** 1.3;
        const g = mix(K.green[0], K.green[1], r()), tip = old ? mix(K.straw[0], K.straw[1], r()) : mix(g.map(v => v * 1.35), K.straw[0], r() * r() * 0.7), foot = mix(K.foot, tip, 0.18 + r() * 0.15);
        const dir = na + (r() - 0.5) * 1.6;
        strip(x, z, len, thick * (0.6 + r() * 0.7), dir, dir + 1.57 + (r() - 0.5) * 1.5, 0.05 + r() * 0.25, (old ? 1.5 : 1) * (0.25 + r() * K.bend), foot, tip, t => t === 1 ? 0 : (0.75 + 0.5 * t) * (1 - t ** 3), T);
    }
    // the stalks with seed: a thin stem, and at its top a loose spike of grains
    for (let i = 0; i < (far ? Math.ceil(K.stalks / 3) : K.stalks); i++) {
        const a = r() * 6.283, d = Math.sqrt(r()) * 0.8, dir = r() * 6.283, c = mix(K.straw[0], K.straw[1], r()), len = 0.95 + r() * 0.3, x = Math.cos(a) * d, z = Math.sin(a) * d, a0 = 0.03 + r() * 0.08, a1 = 0.2 + r() * 0.35;
        strip(x, z, len, thick * 0.32, dir, r() * 3.14, a0, a1, mix(K.green[0], c, 0.4), c, () => 1, far ? [0, 1] : [0, 0.5, 1]);
        for (const f of far ? [0.7] : [0, 1.05, 2.1]) strip(x, z, len, thick * (far ? 1.3 : 1.15), dir, dir + f, a0, a1, c.map(v => v * 0.8), c, t => t >= 1 || t < 0.78 ? 0 : far ? 1 : t < 0.8 ? 0.35 : t < 0.9 ? 1 : 0.6, far ? [0.78, 0.88, 1] : [0.78, 0.84, 0.92, 1]);
    }
    out.mean = out.mean.map(v => v / area);
    return out;
}
