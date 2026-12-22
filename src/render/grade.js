// ---------- the camera's grade: a small table of colours ----------
// docs/ARCHITECTURE.md ("Colour"). What a camera does to the picture after the tone curve: highlights that roll off
// softly, greens as leaves are and not as a screen's green is, lights a little warm and shades a little cool. It is one
// function of the colour alone, so it is worked out once into a 32³ table (src/data/surfaces.js GRADE) that the post
// chain (render/post.js) reads with a single lookup, and that the VR build can load as a picture: gradeStrip() is the
// 1024 × 32 strip Unity calls a LUT (art/export/quest/surfaces/grade_lut_32.png). Display colours (sRGB) in and out.
// No three.js, no DOM: the tests run it in Node.
import { GRADE } from "../data/surfaces.js";
const mix = (a, b, t) => a + (b - a) * t, sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export function gradeColor(r, g, b, G = GRADE) {
    let c = [r, g, b];
    const lum = c => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
    // greens: how much greener than its other channels, taken down and turned towards yellow, its lightness kept
    const l0 = lum(c), green = Math.max(0, c[1] - Math.max(c[0], c[2])), k = sm(0, 0.35, green);
    if (k > 0) {
        c = c.map(v => mix(v, l0, G.greens * k));
        c[0] += (c[1] - c[0]) * G.greenHue * k;
        const s = l0 / Math.max(lum(c), 1e-6); c = c.map(v => v * s);
    }
    const blue = Math.max(0, c[2] - Math.max(c[0], c[1])); if (blue > 0) { const l = lum(c); c = c.map(v => mix(v, l, G.blues * sm(0, 0.4, blue))); }
    const l1 = lum(c); c = c.map(v => Math.max(0, l1 + (v - l1) * G.sat));
    // the curve: an S about the middle, a lifted toe and a soft shoulder
    c = c.map(v => {
        const s = 0.46 + (v - 0.46) * (1 + G.contrast), w = sm(0, 0.25, v) * sm(1, 0.7, v);
        v = mix(v, s, w);
        v = G.toe * (1 - v) ** 6 + v;
        if (v > G.shoulder) { const u = (v - G.shoulder) / (1 - G.shoulder); v = G.shoulder + (G.top - G.shoulder) * (u * (1 + 0.35 * (1 - u))); }
        return v;
    });
    // warm lights, cool shades: most in the quarter tones, none at black and white (which stay neutral)
    const l = lum(c), hi = sm(0.35, 0.75, l) * sm(1, 0.85, l), lo = sm(0.02, 0.15, l) * sm(0.5, 0.25, l);
    return c.map((v, i) => Math.min(1, Math.max(0, v * mix(1, G.warm[i], hi) * mix(1, G.cool[i], lo))));
}
// the table: size³ × RGBA bytes, red fastest, then green, then blue
export function gradeTable(G = GRADE) {
    const N = G.size, out = new Uint8Array(N * N * N * 4), n = N - 1;
    for (let b = 0, k = 0; b < N; b++) for (let g = 0; g < N; g++) for (let r = 0; r < N; r++, k += 4) { const c = gradeColor(r / n, g / n, b / n, G); for (let i = 0; i < 3; i++) out[k + i] = Math.round(c[i] * 255); out[k + 3] = 255; }
    return out;
}
// the same as a strip N² wide and N high: blue from slice to slice, red across each, green up from the bottom row (as
// Unity reads it)
export function gradeStrip(G = GRADE) {
    const N = G.size, t = gradeTable(G), out = new Uint8Array(N * N * N * 4);
    for (let b = 0; b < N; b++) for (let g = 0; g < N; g++) for (let r = 0; r < N; r++) { const s = ((b * N + g) * N + r) * 4, d = ((N - 1 - g) * N * N + b * N + r) * 4; out.set(t.subarray(s, s + 4), d); }
    return out;
}
