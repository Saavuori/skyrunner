import * as THREE from "three";
import { SHAPES } from "../data/birdshapes.js";

// ---------- the shapes of the birds of src/data/birds.js ----------
// Made here from a few faces each, in metres at true size (the flocks draw them a little larger). Nose along +z; the wings
// hinge at the shoulders (aPart 1 and 2) for world/wildlife.js to beat. Colours strong: from the air a bird is a few pixels.
const SCARLET = [0.9, 0.035, 0.02], BLUE = [0.02, 0.12, 0.75], GOLD = [0.95, 0.6, 0.02], WHITE = [0.85, 0.86, 0.85], INK = [0.012, 0.012, 0.016], ORANGE = [0.95, 0.32, 0.02], BROWN = [0.16, 0.095, 0.05], GREY = [0.27, 0.29, 0.33], SLATE = [0.2, 0.23, 0.3];
export function birdShapes(Shape) {
    // o: span, wing (chord), body [long, thick], c: body, belly, head, inner and outer wing and tip; head (size), neck (reach
    // ahead), beak [long, thick, colour], tail [long, wide, colour, forked], legs (colour), extra(s)
    const bird = o => () => {
        const s = new Shape(), half = o.span / 2, [L, T] = o.body, w = o.wing;
        s.put(new THREE.SphereGeometry(1, 7, 5), o.c, s.at(0, 0, 0, T, T, L / 2));
        if (o.belly) s.put(new THREE.SphereGeometry(1, 6, 4), o.belly, s.at(0, -T * 0.25, L * 0.04, T * 0.9, T * 0.82, L * 0.42));
        const hz = L / 2 + (o.neck || 0), hy = o.neck ? T * 0.5 : T * 0.35, hr = o.head;
        if (o.neck) s.tube([[0, T * 0.2, L * 0.35, T * 0.4], [0, hy * 0.7, L / 2 + o.neck * 0.5, T * 0.26], [0, hy, hz, T * 0.24]], o.neckC || o.c, 4);
        s.put(new THREE.SphereGeometry(1, 6, 4), o.headC || o.c, s.at(0, hy, hz, hr, hr, hr * 1.2));
        const [bl, bt, bc] = o.beak;
        s.tube([[0, hy, hz + hr * 0.8, bt], [0, hy - bl * 0.08, hz + hr + bl * 0.6, bt * 0.6], [0, hy - bl * (o.hook || 0.15), hz + hr + bl, bt * 0.15]], bc, 4);
        const flat = (pts, c) => {
            const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pts.flat(), 3));
            const idx = []; for (let k = 1; k < pts.length - 1; k++) idx.push(0, k, k + 1);
            g.setIndex(idx);
            // (a flat wing seen from its own height is a line: its leading edge is set up a little, and it rises to the tip)
            if (s.hinge[3]) { const q = g.getAttribute("position"); for (let k = 0; k < q.count; k++) q.setY(k, q.getY(k) + Math.max(0, Math.abs(q.getX(k)) - T * 0.6) * 0.2 + q.getZ(k) * 0.34); }
            g.setAttribute("normal", new THREE.Float32BufferAttribute(pts.flatMap(() => [0, 1, 0]), 3)); s.put(g, c);
        };
        const [tl, tw, tc, fork] = o.tail, z0 = -L * 0.42;
        if (fork) for (const x of [-1, 1]) flat([[0, 0, z0 + 0.05], [x * tw, 0, z0 - tl], [x * tw * 0.3, 0, z0 - tl * 0.35]], tc);
        else flat([[-tw * 0.3, 0, z0], [tw * 0.3, 0, z0], [tw * 0.5, 0, z0 - tl], [-tw * 0.5, 0, z0 - tl]], tc);
        for (const x of [-1, 1]) {
            s.hinge = [x * T * 0.6, 0, 0, x > 0 ? 1 : 2];
            const a = x * T * 0.6, m = x * half * 0.52, e = x * half;
            flat([[a, 0.01, w * 0.55], [m, 0.02, w * 0.45], [m, 0.02, -w * 0.45], [a, 0.01, -w * 0.6]], o.inner);
            flat([[m, 0.02, w * 0.45], [x * half * 0.8, 0.02, w * 0.12], [x * half * 0.8, 0.02, -w * 0.4], [m, 0.02, -w * 0.45]], o.outer);
            flat([[x * half * 0.8, 0.02, w * 0.12], [e, 0.02, -w * (o.sweep || 0.35)], [x * half * 0.8, 0.02, -w * 0.4]], o.tip || o.outer);
            s.hinge = [0, 0, 0, 0];
        }
        if (o.legs) for (const x of [-1, 1]) s.tube([[x * T * 0.35, -T * 0.5, -L * 0.2, 0.012], [x * T * 0.3, -T * 0.55, -L / 2 - o.legLong, 0.009]], o.legs, 3);
        if (o.extra) o.extra(s);
        return s.done();
    };
    return {
        macaw: bird({ span: 1.15, wing: 0.24, body: [0.46, 0.11], head: 0.085, beak: [0.09, 0.045, INK], hook: 0.7, c: SCARLET, inner: SCARLET, outer: GOLD, tip: BLUE, tail: [0.55, 0.1, SCARLET], extra: s => s.tube([[0, 0, -0.55, 0.02], [0, 0, -0.95, 0.006]], BLUE, 3) }),
        pelican: bird({ span: 2.6, wing: 0.42, body: [0.95, 0.22], head: 0.11, neck: 0.12, headC: [0.95, 0.85, 0.45], neckC: WHITE, beak: [0.55, 0.075, GOLD], c: BROWN, belly: [0.1, 0.06, 0.035], inner: GREY, outer: [0.12, 0.1, 0.09], tip: INK, tail: [0.22, 0.24, GREY] }),
        ibis: bird({ span: 1.1, wing: 0.24, body: [0.45, 0.1], head: 0.055, neck: 0.3, beak: [0.22, 0.02, [0.55, 0.05, 0.03]], hook: 0.45, c: SCARLET, inner: SCARLET, outer: SCARLET, tip: INK, tail: [0.14, 0.14, SCARLET], legs: SCARLET, legLong: 0.28 }),
        frigate: bird({ span: 2.3, wing: 0.24, body: [0.8, 0.11], head: 0.07, beak: [0.18, 0.022, GREY], hook: 0.5, c: INK, inner: INK, outer: INK, sweep: 1.4, tail: [0.65, 0.22, INK, true], extra: s => s.ball(0, -0.09, 0.34, 0.085, 0.085, 0.11, SCARLET) }),
        tern: bird({ span: 1.0, wing: 0.15, body: [0.36, 0.075], head: 0.055, headC: INK, beak: [0.1, 0.018, SCARLET], c: WHITE, inner: WHITE, outer: WHITE, tip: GREY, sweep: 0.9, tail: [0.24, 0.09, WHITE, true] }),
        stork: bird({ span: 2.1, wing: 0.44, body: [0.75, 0.17], head: 0.07, neck: 0.42, beak: [0.25, 0.03, SCARLET], c: WHITE, inner: WHITE, outer: INK, tail: [0.2, 0.2, WHITE], legs: SCARLET, legLong: 0.55 }),
        vulture: bird({ span: 2.7, wing: 0.6, body: [0.85, 0.2], head: 0.07, neck: 0.14, headC: [0.55, 0.3, 0.22], beak: [0.11, 0.04, GREY], hook: 0.8, c: BROWN, inner: [0.3, 0.19, 0.09], outer: INK, sweep: 0.1, tail: [0.22, 0.32, INK], extra: s => s.ball(0, 0.08, 0.38, 0.13, 0.1, 0.09, [0.75, 0.68, 0.5]) }),
        puffin: bird({ span: 0.66, wing: 0.11, body: [0.3, 0.095], head: 0.075, headC: WHITE, beak: [0.09, 0.055, ORANGE], c: INK, belly: WHITE, inner: INK, outer: INK, tail: [0.07, 0.1, INK], legs: ORANGE, legLong: 0.06, extra: s => s.ball(0, 0.085, 0.16, 0.06, 0.035, 0.07, INK) }),
        crane: bird({ span: 2.3, wing: 0.42, body: [0.8, 0.17], head: 0.065, neck: 0.6, neckC: SLATE, headC: SCARLET, beak: [0.14, 0.022, GREY], c: GREY, inner: GREY, outer: SLATE, tip: INK, tail: [0.24, 0.2, SLATE], legs: INK, legLong: 0.6 }),
        albatross: bird({ span: 3.4, wing: 0.27, body: [1.05, 0.17], head: 0.11, neck: 0.08, beak: [0.2, 0.045, [0.95, 0.65, 0.35]], hook: 0.4, c: WHITE, inner: [0.1, 0.1, 0.11], outer: INK, sweep: 0.8, tail: [0.22, 0.22, GREY] }),
        starling: bird({ span: 0.42, wing: 0.1, body: [0.2, 0.05], head: 0.035, beak: [0.05, 0.012, GOLD], c: INK, inner: INK, outer: INK, sweep: 0.8, tail: [0.07, 0.07, INK] }),
        hornbill: bird({ span: 1.6, wing: 0.32, body: [0.7, 0.14], head: 0.09, neck: 0.1, beak: [0.34, 0.06, GOLD], hook: 0.4, c: INK, belly: WHITE, inner: INK, outer: WHITE, tip: INK, tail: [0.44, 0.17, WHITE] }),
        beeeater: bird({ span: 0.48, wing: 0.085, body: [0.22, 0.042], head: 0.03, headC: [0.55, 0.13, 0.02], beak: [0.09, 0.008, INK], c: [0.02, 0.5, 0.12], belly: GOLD, inner: [0.02, 0.5, 0.12], outer: [0.01, 0.36, 0.4], tip: INK, tail: [0.16, 0.045, [0.01, 0.36, 0.4]] }),
        hoopoe: bird({ span: 0.48, wing: 0.1, body: [0.22, 0.043], head: 0.032, beak: [0.1, 0.007, INK], c: [0.8, 0.36, 0.08], inner: INK, outer: WHITE, tip: INK, tail: [0.1, 0.05, INK] }),
        falcon: bird({ span: 1.1, wing: 0.22, body: [0.45, 0.088], head: 0.055, headC: INK, beak: [0.05, 0.022, GOLD], hook: 0.6, c: SLATE, belly: [0.6, 0.54, 0.44], inner: SLATE, outer: SLATE, tip: INK, sweep: 1.0, tail: [0.18, 0.09, SLATE] }),
        swift: bird({ span: 0.46, wing: 0.07, body: [0.17, 0.033], head: 0.026, beak: [0.015, 0.006, INK], c: INK, inner: INK, outer: INK, sweep: 1.3, tail: [0.07, 0.035, INK, true] }),
        skua: bird({ span: 1.4, wing: 0.24, body: [0.6, 0.12], head: 0.072, beak: [0.09, 0.03, INK], c: BROWN, inner: BROWN, outer: BROWN, tip: WHITE, tail: [0.18, 0.13, INK] }),
        swan: bird({ span: 2.24, wing: 0.46, body: [0.82, 0.2], head: 0.065, neck: 0.62, beak: [0.13, 0.04, ORANGE], c: WHITE, inner: WHITE, outer: WHITE, tail: [0.2, 0.2, WHITE] }),
        owl: bird({ span: 1.1, wing: 0.25, body: [0.45, 0.11], head: 0.12, beak: [0.03, 0.02, GREY], c: [0.42, 0.24, 0.085], belly: [0.75, 0.64, 0.42], inner: [0.42, 0.24, 0.085], outer: [0.17, 0.095, 0.035], sweep: 0.2, tail: [0.13, 0.13, BROWN] }),
        nightjar: bird({ span: 0.6, wing: 0.1, body: [0.25, 0.048], head: 0.042, beak: [0.02, 0.016, INK], c: [0.2, 0.155, 0.1], inner: [0.2, 0.155, 0.1], outer: BROWN, tip: WHITE, tail: [0.14, 0.055, BROWN] }),
        egret: bird({ span: 1.3, wing: 0.3, body: [0.45, 0.1], head: 0.055, neck: 0.3, beak: [0.16, 0.02, GOLD], c: WHITE, inner: WHITE, outer: WHITE, tail: [0.14, 0.14, WHITE], legs: INK, legLong: 0.4 }),
    };
}

// ---------- the near shapes ----------
// Made by art/scripts/birds_near.py: a whole bird with its wings' wrists. aTip: the wrist's x for a corner beyond it (0 short
// of it). Normals are averaged; bill and the rear edge of the wing have their own corners and stay hard.
export function nearShape(name) {
    const S = SHAPES[name]; if (!S) return null;
    const n = S.w.length, pos = new Float32Array(n * 3), col = new Float32Array(n * 3), part = new Float32Array(n * 4), tip = new Float32Array(n);
    for (let k = 0; k < n; k++) {
        const w = +S.w[k], x = S.p[k * 3] / 1000, side = x < 0 ? -1 : 1;
        for (let j = 0; j < 3; j++) { pos[k * 3 + j] = S.p[k * 3 + j] / 1000; col[k * 3 + j] = S.c[k * 3 + j] / 255; }
        if (w % 4) { part.set([side * S.wrist[0], 0.03, 0, side > 0 ? 1 : 2], k * 4); if (w >= 4) tip[k] = side * S.wrist[1]; }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("aCol", new THREE.BufferAttribute(col, 3)); g.setAttribute("aPart", new THREE.BufferAttribute(part, 4)); g.setAttribute("aTip", new THREE.BufferAttribute(tip, 1));
    g.setIndex(S.i); g.computeVertexNormals(); g.computeBoundingSphere();
    // (no uv: with where, which way and whereabouts in the flock that would be a ninth buffer, and WebGPU draws from eight)
    return g;
}
