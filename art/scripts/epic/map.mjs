// Draws an authored island (src/data/epic.js, or a draft in art/scripts/epic/drafts.mjs) as a shaded relief map with
// its water, strips and hidden things, and as seen from the sea on a bearing.
//   node art/scripts/epic/map.mjs <key> <out.png> [--px=700] [--view=253 --km=9 --eye=300]
import { compile } from "../../../src/world/epic.js";
import { ISLES } from "../../../src/data/epic.js";
import { writePng } from "./png.mjs";
const [key, out, ...rest] = process.argv.slice(2), opt = (k, d) => { const a = rest.find(r => r.startsWith(`--${k}=`)); return a ? +a.slice(k.length + 3) : d; };
let list = ISLES;
try { list = list.concat((await import("./drafts.mjs")).DRAFTS); } catch {}
const D = list.find(i => i.key === key), C = compile(D), N = opt("px", 700), S = D.R * 2.06 / N;
const t0 = Date.now(), H = new Float32Array(N * N);
for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) H[j * N + i] = C.ground((i - N / 2 + 0.5) * S, (j - N / 2 + 0.5) * S);
let top = -1e9, land = 0, steep = 0; for (const h of H) { if (h > top) top = h; if (h > 0) land++; }
console.log(`${key}: ${(Date.now() - t0) / 1000}s for ${N * N} heights (${((Date.now() - t0) * 1000 / N / N).toFixed(2)} us each), top ${top.toFixed(0)} m, land ${(land * S * S / 1e6).toFixed(1)} km2`);
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * Math.max(0, Math.min(1, t)));
const col = (h, ny, wet) => {
    if (wet) return [46, 120, 150];
    if (h < 0) return mix([90, 190, 195], [20, 70, 110], -h / 14);
    if (h < 3) return [226, 212, 168];
    let c = mix([74, 122, 58], [44, 92, 50], h / 300); c = mix(c, [104, 128, 86], (h - 650) / 400);
    return mix(c, [118, 108, 98], (0.74 - ny) / 0.16);
};
const view = opt("view", NaN);
if (!Number.isFinite(view)) {
    const px = new Uint8Array(N * N * 3);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        const g = (a, b) => H[Math.min(N - 1, Math.max(0, b)) * N + Math.min(N - 1, Math.max(0, a))], dx = (g(i + 1, j) - g(i - 1, j)) / (2 * S), dz = (g(i, j + 1) - g(i, j - 1)) / (2 * S), l = Math.hypot(dx, dz, 1), h = H[j * N + i];
        const X = (i - N / 2 + 0.5) * S, Z = (j - N / 2 + 0.5) * S, w = C.water(X, Z), wet = w !== null && w > h;
        const sh = wet || h < 0 ? 1 : 0.45 + 0.85 * Math.max(0, (dx * 0.55 + dz * 0.45 + 0.62) / l), c = col(h, 1 / l, wet);
        for (let k = 0; k < 3; k++) px[(j * N + i) * 3 + k] = Math.min(255, c[k] * sh);
    }
    const dot = (x, z, r, c) => { const a = Math.round(x / S + N / 2), b = Math.round(z / S + N / 2); for (let v = -r; v <= r; v++) for (let u = -r; u <= r; u++) if (u * u + v * v <= r * r) { const X = a + u, Y = b + v; if (X >= 0 && Y >= 0 && X < N && Y < N) for (let k = 0; k < 3; k++) px[(Y * N + X) * 3 + k] = c[k]; } };
    for (const p of C.strips) for (let a = -p.len / 2; a <= p.len / 2; a += S / 2) dot(p.x + p.dx * a, p.z + p.dz * a, 1, [255, 255, 255]);
    for (const f of D.finds) if (f.at) dot(f.at[0], f.at[f.at.length - 1], 4, [255, 201, 53]);
    for (const f of D.falls) dot(f.lip[0], f.lip[2], 3, [255, 255, 255]);
    writePng(out, N, N, px);
} else {
    // the skyline from the sea, lit from the left: the view of an eye `eye` m up, `km` from the middle, on bearing `view`
    const W = 1200, HH = 420, px = new Uint8Array(W * HH * 3), b = view * Math.PI / 180, km = opt("km", 9) * 1000, eye = opt("eye", 300), ex = Math.sin(b) * km, ez = -Math.cos(b) * km, fov = opt("fov", 62) * Math.PI / 180;
    const fx = -Math.sin(b), fz = Math.cos(b), rx = -fz, rz = fx, foc = W / 2 / Math.tan(fov / 2), hor = HH * 0.72;
    for (let i = 0; i < W * HH; i++) { const y = Math.floor(i / W), c = mix([92, 142, 196], [200, 215, 225], y / hor); for (let k = 0; k < 3; k++) px[i * 3 + k] = y > hor ? [38, 88, 116][k] : c[k]; }
    const at = (x, z) => { const u = x / S + N / 2 - 0.5, v = z / S + N / 2 - 0.5, i = u | 0, j = v | 0; if (i < 0 || j < 0 || i >= N - 1 || j >= N - 1) return -26; const a = u - i, c = v - j; return (H[j * N + i] * (1 - a) + H[j * N + i + 1] * a) * (1 - c) + (H[(j + 1) * N + i] * (1 - a) + H[(j + 1) * N + i + 1] * a) * c; };
    for (let i = 0; i < W; i++) {
        const s = (i - W / 2) / foc, dx = fx + rx * s, dz = fz + rz * s; let low = HH;
        for (let d = 200; d < km + D.R; d += Math.max(3, d * 0.0012)) {
            const x = ex + dx * d, z = ez + dz * d; let h = at(x, z);
            if (h < 0) { const y = Math.round(hor + eye / d * foc); if (y < low) { const c = mix([38, 88, 116], [186, 205, 220], 1 - Math.exp(-((d / 16000) ** 2))); for (let Y = Math.max(0, y); Y < low; Y++) for (let k = 0; k < 3; k++) px[(Y * W + i) * 3 + k] = c[k]; low = y; } continue; }
            const w = C.water(x, z), wet = w !== null && w > h; if (wet) h = w;
            const y = Math.round(hor - (h - eye) / d * foc);
            if (y >= low) continue;
            const e = 12, gx = (at(x + e, z) - at(x - e, z)) / (2 * e), gz = (at(x, z + e) - at(x, z - e)) / (2 * e), l = Math.hypot(gx, gz, 1), sh = wet ? 1 : 0.4 + 0.9 * Math.max(0, (gx * (-rx * 0.7 + fx * -0.2) * -1 + gz * (-rz * 0.7 - fz * 0.2) * -1 + 0.55) / l);
            const f = 1 - Math.exp(-((d / 16000) ** 2)), c = mix(col(h, 1 / l, wet).map(v => v * sh), [186, 205, 220], f);
            for (let Y = Math.max(0, y); Y < low; Y++) for (let k = 0; k < 3; k++) px[(Y * W + i) * 3 + k] = Math.min(255, c[k]);
            low = Math.max(0, y);
        }
    }
    writePng(out, W, HH, px);
}
