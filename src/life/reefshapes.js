import * as THREE from "three";

// ---------- the reef's animals, shaped ----------
// Our own models, made here: each one geometry, heading along +z, with a colour a corner (aCol) and how each corner moves (aFlex:
// how far up and down, how far side to side, and how far behind the rest), which reefview.js's vertex shader works. Their sizes are
// those of src/data/reeflife.js KINDS at size 1.
class Shape {
    constructor() { this.pos = []; this.col = []; this.flex = []; this.idx = []; }
    v(p, c, f = [0, 0, 0]) { this.pos.push(...p); this.col.push(...c); this.flex.push(...f); return this.pos.length / 3 - 1; }
    tri(a, b, c) { this.idx.push(a, b, c); }
    quad(a, b, c, d) { this.idx.push(a, b, c, a, c, d); }
    // a grid of (nu+1) x (nv+1) corners from at(u, v) → { p, c, f }, u and v in 0..1; flip: the other side out
    grid(nu, nv, at, flip = false) {
        const base = this.pos.length / 3;
        for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { const q = at(i / nu, j / nv); this.v(q.p, q.c, q.f); }
        for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = base + i * (nv + 1) + j, b = a + nv + 1; flip ? this.quad(a, a + 1, b + 1, b) : this.quad(a, b, b + 1, a + 1); }
    }
    // an egg: middle, half sizes, colour by (x, y, z) on the unit ball
    ball(c, r, colour, n = 10, m = 8, f = () => [0, 0, 0]) {
        this.grid(n, m, (u, v) => { const a = u * Math.PI * 2, b = (v - 0.5) * Math.PI, x = Math.cos(a) * Math.cos(b), y = Math.sin(b), z = Math.sin(a) * Math.cos(b), p = [c[0] + x * r[0], c[1] + y * r[1], c[2] + z * r[2]]; return { p, c: colour(x, y, z), f: f(p) }; });
    }
    // a flat fin: points round it, fanned from the first
    fin(P, colour, f = () => [0, 0, 0]) { const ids = P.map((p, i) => this.v(p, typeof colour === "function" ? colour(i) : colour, f(p))); for (let i = 1; i < ids.length - 1; i++) this.tri(ids[0], ids[i], ids[i + 1]); }
    done() {
        const g = new THREE.BufferGeometry();
        g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute("aCol", new THREE.Float32BufferAttribute(this.col, 3)); g.setAttribute("aFlex", new THREE.Float32BufferAttribute(this.flex, 3));
        g.setIndex(this.idx); g.computeVertexNormals();
        return g;
    }
}

// a ray's body: the wings from tip to tip (u) and front to back (v). le, te: where the front and back edges are at s = how far
// out (0 middle, 1 tip); thick: at the middle; top(s, v), belly: colours; flap: how far the tips beat
// curl: the higher, the flatter the wing and the more it is the tip that bends
function wings(S, { le, te, thick, top, belly, flap, curl = 1.5, spots = 0, spot, rough = false }) {
    const at = (up, u, v) => {
        const x = u * 2 - 1, s = Math.abs(x), z = le(s) + (te(s) - le(s)) * v, t = (thick * Math.pow(1 - s, 1.8) + 0.008) * Math.pow(Math.max(0, Math.sin(Math.PI * Math.min(0.999, v * 0.92 + 0.02))), 0.7);
        return { p: [x, up ? t : -t * 0.6, z], c: up ? top(s, v, x, z) : belly, f: [flap * Math.pow(s, curl), 0, s * 1.7 + v * 0.7] };
    };
    if (rough) { S.grid(10, 3, (u, v) => at(true, u, v)); return; }
    S.grid(24, 10, (u, v) => at(true, u, v));
    S.grid(24, 10, (u, v) => at(false, u, v), true);
    for (let i = 0; i < spots; i++) {
        // (small pale rounds lying on its back, scattered by a fixed rule)
        const s = 0.04 + ((i * 0.754878) % 1) * 0.72, x = (i & 1 ? -1 : 1) * s, v = 0.14 + ((i * 0.569840 + 0.13) % 1) * 0.68, q = at(true, (x + 1) / 2, v), r = 0.026 + (i % 3) * 0.008, c = q.p;
        S.fin([0, 1, 2, 3, 4, 5].map(k => [c[0] + Math.cos(k * 1.047) * r, c[1] + 0.012, c[2] - Math.sin(k * 1.047) * r]), spot, () => q.f);
    }
}
const tail = (S, from, to, r, c) => { S.fin([[-r, 0, from], [r, 0, from], [0.004, 0, to], [-0.004, 0, to]], c); S.fin([[0, r, from], [0, -r, from], [0, -0.004, to], [0, 0.004, to]], c); };

export const SHAPES = {
    // half span 1: a manta two metres each side at size 2. Near black above with the two pale shoulder marks, white under
    manta(rough) {
        const S = new Shape(), dark = [0.012, 0.018, 0.028], white = [0.72, 0.75, 0.76];
        wings(S, {
            le: s => 0.46 - 0.2 * s - 0.3 * s * s * s, te: s => -0.42 + 0.3 * Math.pow(s, 0.8) + 0.04 * Math.sin(s * Math.PI), thick: 0.13, flap: 0.36, curl: 2.4, belly: white, rough,
            top: (s, v) => s > 0.1 && s < 0.52 && v > 0.08 && v < 0.34 - (s - 0.1) * 0.35 ? [0.34, 0.37, 0.39] : [dark[0] * (1 + s), dark[1] * (1 + s), dark[2] * (1 + s)],
        });
        // the two horns by the mouth, and the whip of a tail
        for (const x of [-1, 1]) S.grid(3, 2, (u, v) => ({ p: [x * (0.15 - 0.05 * u + (v - 0.5) * 0.07 * (1 - u * 0.5)), 0.015 - u * 0.04, 0.43 + u * 0.19], c: dark, f: [0, 0, 0] }), x > 0);
        tail(S, -0.4, -1.15, 0.022, dark);
        return S.done();
    },
    // half span 1: a spotted eagle ray, pointed wings, a blunt head standing out before them, a very long tail
    ray(rough) {
        const S = new Shape(), back = [0.03, 0.028, 0.05], pale = [0.7, 0.73, 0.76];
        wings(S, { le: s => 0.3 - 0.36 * Math.pow(s, 1.25), te: s => -0.3 + 0.16 * s - 0.06 * Math.sin(s * Math.PI), thick: 0.14, flap: 0.5, belly: pale, top: () => back, spots: rough ? 0 : 54, spot: [0.62, 0.66, 0.7], rough });
        S.ball([0, 0.03, 0.34], [0.13, 0.085, 0.16], (x, y) => y < -0.3 ? pale : back);
        tail(S, -0.27, -1.9, 0.02, back);
        return S.done();
    },
    // a green turtle a metre from beak to tail
    turtle() {
        const S = new Shape(), plate = [[0.17, 0.1, 0.035], [0.11, 0.075, 0.03], [0.24, 0.15, 0.05], [0.14, 0.095, 0.04]], skin = [0.09, 0.11, 0.055], edge = [0.36, 0.29, 0.13], under = [0.55, 0.47, 0.24];
        S.grid(24, 8, (u, v) => {
            const a = u * Math.PI * 2, d = v, w = 1 - 0.12 * Math.max(0, -Math.sin(a)) * d, x = Math.cos(a) * d * 0.36 * w, z = Math.sin(a) * d * 0.46 - 0.02;
            return { p: [x, 0.17 * (1 - d * d) + 0.012, z], c: v > 0.9 ? edge : plate[(Math.floor(u * 12 + (v > 0.5 ? 0.5 : 0)) + (v > 0.5 ? 2 : 0)) % 4], f: [0, 0, 0] };
        }, true);
        S.grid(16, 3, (u, v) => { const a = u * Math.PI * 2; return { p: [Math.cos(a) * v * 0.33, -0.05 * (1 - v * v), Math.sin(a) * v * 0.42 - 0.02], c: under, f: [0, 0, 0] }; });
        S.ball([0, 0.035, 0.55], [0.095, 0.075, 0.13], (x, y, z) => y < -0.2 ? under : x * x > 0.6 && z > 0.2 ? [0.02, 0.02, 0.015] : skin, 10, 6);
        for (const s of [-1, 1]) {
            // the long front flippers that row it, the short hind ones that steer
            const f = p => [0.34 * Math.pow(Math.max(0, Math.abs(p[0]) - 0.2) / 0.6, 1), 0, Math.abs(p[0]) * 1.2];
            S.fin([[s * 0.24, 0.01, 0.34], [s * 0.52, 0.02, 0.36], [s * 0.8, 0, 0.17], [s * 0.9, -0.01, -0.04], [s * 0.62, 0, 0.08], [s * 0.25, 0.01, 0.16]], i => i === 3 ? edge : skin, f);
            S.fin([[s * 0.2, 0, -0.32], [s * 0.42, 0, -0.44], [s * 0.44, 0, -0.6], [s * 0.27, 0, -0.58], [s * 0.1, 0, -0.42]], skin);
        }
        return S.done();
    },
    // half length 1: a reef shark, grey-brown over pale, the fins tipped black
    shark() {
        const S = new Shape(), back = [0.035, 0.03, 0.026], belly = [0.6, 0.6, 0.56], black = [0.008, 0.008, 0.01];
        const sway = p => [0, 0.2 * Math.pow(Math.max(0, 0.55 - p[2]) / 1.55, 1.7), -p[2] * 2.2];
        S.grid(12, 18, (u, v) => {
            const a = u * Math.PI * 2, z = 1 - v * 1.85, r = 0.17 * Math.pow(Math.sin(Math.PI * Math.pow(Math.min(0.985, (1 - z) / 1.93 + 0.012), 0.72)), 0.85) + 0.006, x = Math.cos(a) * r, y = Math.sin(a) * r * 0.9, p = [x, y, z];
            return { p, c: y < -0.03 ? belly : back, f: sway(p) };
        });
        S.fin([[0, 0.13, 0.22], [0, 0.44, -0.08], [0, 0.38, -0.12], [0, 0.11, -0.14]], i => i === 1 || i === 2 ? black : back, sway);
        for (const s of [-1, 1]) S.fin([[s * 0.13, -0.07, 0.38], [s * 0.54, -0.13, 0.02], [s * 0.5, -0.13, -0.04], [s * 0.14, -0.08, 0.12]], i => i === 1 || i === 2 ? black : back, sway);
        S.fin([[0, 0.02, -0.8], [0, 0.45, -1.26], [0, 0.34, -1.24], [0, 0, -0.98], [0, -0.19, -1.1], [0, -0.03, -0.8]], i => i === 1 || i === 4 ? black : back, sway);
        return S.done();
    },
    // half length 1: the great spotted one: a broad flat head, pale spots in rows
    whaleshark() {
        const S = new Shape(), back = [0.03, 0.048, 0.072], belly = [0.55, 0.6, 0.62], dot = [0.5, 0.58, 0.64];
        const sway = p => [0, 0.14 * Math.pow(Math.max(0, 0.45 - p[2]) / 1.45, 1.7), -p[2] * 1.8];
        const body = (a, z) => { const t = (1 - z) / 1.92, r = 0.2 * Math.pow(Math.sin(Math.PI * Math.pow(Math.min(0.985, t * 0.93 + 0.07), 0.8)), 0.8) + 0.008, flat = 1 + 0.55 * Math.max(0, z - 0.45); return [Math.cos(a) * r * flat, Math.sin(a) * r * 0.85 / flat, z]; };
        S.grid(16, 22, (u, v) => { const p = body(u * Math.PI * 2, 1 - v * 1.85); return { p, c: p[1] < -0.04 ? belly : back, f: sway(p) }; });
        for (let i = 0; i < 90; i++) { const a = 0.25 + ((i * 0.618034) % 1) * (Math.PI - 0.5), z = 0.85 - (i / 90) * 1.55, c = body(a, z), r = 0.014 + (i % 3) * 0.005; S.fin([0, 1, 2, 3, 4].map(k => [c[0] + Math.cos(k * 1.257) * r, c[1] + 0.008, z - Math.sin(k * 1.257) * r]), dot, sway); }
        S.fin([[0, 0.16, 0], [0, 0.46, -0.3], [0, 0.4, -0.36], [0, 0.13, -0.34]], back, sway);
        for (const s of [-1, 1]) S.fin([[s * 0.17, -0.08, 0.42], [s * 0.62, -0.14, -0.04], [s * 0.54, -0.14, -0.1], [s * 0.18, -0.09, 0.1]], back, sway);
        S.fin([[0, 0.02, -0.8], [0, 0.46, -1.22], [0, 0.34, -1.22], [0, 0, -0.98], [0, -0.22, -1.12], [0, -0.03, -0.8]], back, sway);
        return S.done();
    },
    // half length 1: a great hammerhead: the head a broad plank with an eye at each end, a tall sickle of a back fin
    hammerhead(rough) {
        const S = new Shape(), back = [0.028, 0.034, 0.04], belly = [0.55, 0.57, 0.56];
        const sway = p => [0, 0.2 * Math.pow(Math.max(0, 0.5 - p[2]) / 1.5, 1.7), -p[2] * 2.2];
        S.grid(rough ? 6 : 12, rough ? 7 : 16, (u, v) => {
            const a = u * Math.PI * 2, z = 0.82 - v * 1.67, r = 0.15 * Math.pow(Math.sin(Math.PI * Math.pow(Math.min(0.985, (0.82 - z) / 1.75 + 0.06), 0.72)), 0.8) + 0.006, p = [Math.cos(a) * r, Math.sin(a) * r * 0.95, z];
            return { p, c: p[1] < -0.03 ? belly : back, f: sway(p) };
        });
        // the head: seen from above a long bar with a gently bowed front edge, thin, its ends a little swept back
        S.grid(rough ? 4 : 12, 2, (u, v) => {
            const x = u * 2 - 1, s = Math.abs(x), front = 1.02 - 0.09 * s * s, rear = 0.82 - 0.03 * s - 0.08 * (1 - s) * (1 - s), z = front + (rear - front) * v;
            return { p: [x * 0.46, 0.025 * (1 - Math.abs(v - 0.5) * 2) + 0.004, z], c: s > 0.86 && v < 0.6 ? [0.005, 0.005, 0.006] : back, f: [0, 0, 0] };
        });
        S.fin([[0, 0.12, 0.36], [0, 0.56, 0.02], [0, 0.52, -0.04], [0, 0.11, 0.02]], back, sway);
        for (const s of [-1, 1]) S.fin([[s * 0.12, -0.07, 0.42], [s * 0.5, -0.13, 0.1], [s * 0.46, -0.13, 0.04], [s * 0.13, -0.08, 0.2]], back, sway);
        S.fin([[0, 0.02, -0.8], [0, 0.55, -1.3], [0, 0.42, -1.3], [0, 0, -0.98], [0, -0.2, -1.1], [0, -0.03, -0.8]], back, sway);
        return S.done();
    },
    // a fish a metre long (they are drawn a third of that and more): eight faces
    fish() {
        const S = new Shape(), back = [0.008, 0.02, 0.045], side = [0.22, 0.3, 0.36], sway = p => [0, p[2] < -0.1 ? 0.14 * (-p[2]) * 2 : 0, -p[2] * 3];
        const P = [[0, 0, 0.5], [0, 0.14, 0.05], [0.07, 0, 0.05], [0, -0.11, 0.05], [-0.07, 0, 0.05], [0, 0, -0.34]].map((p, i) => S.v(p, i === 1 ? back : i === 3 ? side : i === 0 || i === 5 ? back : side, sway(p)));
        for (let k = 0; k < 4; k++) { const a = P[1 + k], b = P[1 + (k + 1) % 4]; S.tri(P[0], a, b); S.tri(P[5], b, a); }
        S.fin([[0, 0, -0.3], [0, 0.14, -0.5], [0, -0.14, -0.5]], back, sway);
        return S.done();
    },
    // span 2 at size 1: a white seabird with black wing tips and a long pale bill
    booby() {
        const S = new Shape(), white = [0.85, 0.85, 0.82], black = [0.02, 0.018, 0.018];
        S.ball([0, 0, -0.02], [0.09, 0.085, 0.3], () => white, 8, 6);
        S.ball([0, 0.035, 0.29], [0.06, 0.06, 0.085], () => white, 6, 5);
        S.fin([[0.022, 0.035, 0.35], [-0.022, 0.035, 0.35], [0, 0.02, 0.52]], [0.55, 0.45, 0.2]);
        S.fin([[0.04, 0, -0.27], [0, 0.01, -0.55], [-0.04, 0, -0.27]], white);
        for (const s of [-1, 1]) {
            const f = p => [Math.abs(p[0]) * 0.34, 0, Math.abs(p[0]) * 0.8];
            S.fin([[s * 0.07, 0.02, 0.13], [s * 0.45, 0.04, 0.14], [s * 0.45, 0.035, -0.08], [s * 0.07, 0.02, -0.1]], white, f);
            S.fin([[s * 0.45, 0.04, 0.14], [s * 0.72, 0.03, 0.08], [s * 0.72, 0.03, -0.07], [s * 0.45, 0.035, -0.08]], white, f);
            S.fin([[s * 0.72, 0.03, 0.08], [s * 1.0, 0.02, -0.08], [s * 0.72, 0.03, -0.07]], black, f);
        }
        return S.done();
    },
};
