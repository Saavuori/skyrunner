import * as THREE from "three";
import { birdShapes, nearShape } from "./birdmodels.js";
import { SHAPES } from "../data/birdshapes.js";

// ---------- small things of the authored islands, made here ----------
// What an island's `life` (src/data/epic.js) names and the pack of Blender models (world/wildlife.js) does not have: a flamingo, a ray,
// a cactus, a fence post, heaps of salt. Each is one geometry with its colours in its corners and its moving parts marked as the pack's are
// (aPart: the hinge, and 0 body, 1 a left wing, 2 a right wing, 3 a neck). Metres, standing on y = 0, facing +z.
class Shape {
    constructor() { this.pos = []; this.nrm = []; this.col = []; this.part = []; this.idx = []; this.hinge = [0, 0, 0, 0]; }
    put(g, colour, m = new THREE.Matrix4(), shade = null) {
        const A = g.attributes, b = this.pos.length / 3, v = new THREE.Vector3(), nm = new THREE.Matrix3().getNormalMatrix(m), n = new THREE.Vector3();
        for (let i = 0; i < A.position.count; i++) {
            v.fromBufferAttribute(A.position, i); const k = shade ? shade(v) : 1; v.applyMatrix4(m); n.fromBufferAttribute(A.normal, i).applyMatrix3(nm).normalize();
            this.pos.push(v.x, v.y, v.z); this.nrm.push(n.x, n.y, n.z); this.col.push(colour[0] * k, colour[1] * k, colour[2] * k); this.part.push(...this.hinge);
        }
        const I = g.index; for (let i = 0; i < (I ? I.count : A.position.count); i++) this.idx.push((I ? I.getX(i) : i) + b);
        return this;
    }
    at(x, y, z, sx = 1, sy = sx, sz = sx, rx = 0, ry = 0, rz = 0) { return new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz)); }
    ball(x, y, z, sx, sy, sz, c, r = [0, 0, 0]) { return this.put(new THREE.SphereGeometry(1, 10, 7), c, this.at(x, y, z, sx, sy, sz, ...r)); }
    box(x, y, z, sx, sy, sz, c, r = [0, 0, 0]) { return this.put(new THREE.BoxGeometry(1, 1, 1), c, this.at(x, y, z, sx, sy, sz, ...r)); }
    // a tube along points [x, y, z, radius]
    tube(P, c, sides = 6, shade = null) {
        const pos = [], idx = [], g = new THREE.BufferGeometry();
        P.forEach((p, i) => {
            const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], t = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(), s = Math.abs(t.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0), u = new THREE.Vector3().crossVectors(s, t).normalize(), w = new THREE.Vector3().crossVectors(t, u);
            for (let k = 0; k < sides; k++) { const q = k / sides * Math.PI * 2, r = p[3] * (shade ? shade(q) : 1); pos.push(p[0] + (u.x * Math.cos(q) + w.x * Math.sin(q)) * r, p[1] + (u.y * Math.cos(q) + w.y * Math.sin(q)) * r, p[2] + (u.z * Math.cos(q) + w.z * Math.sin(q)) * r); }
            if (i) for (let k = 0; k < sides; k++) { const n = (k + 1) % sides, o = (i - 1) * sides, e = i * sides; idx.push(o + k, e + k, o + n, o + n, e + k, e + n); }
        });
        // (closed at its end)
        const e = P[P.length - 1], m = pos.length / 3; pos.push(e[0], e[1], e[2]); for (let k = 0; k < sides; k++) idx.push((P.length - 1) * sides + k, m, (P.length - 1) * sides + (k + 1) % sides);
        g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
        return this.put(g, c);
    }
    done() {
        const g = new THREE.BufferGeometry(), n = this.pos.length / 3;
        g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(this.nrm, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array(n * 2), 2));
        g.setAttribute("aCol", new THREE.Float32BufferAttribute(this.col, 3)); g.setAttribute("aPart", new THREE.Float32BufferAttribute(this.part, 4)); g.setIndex(this.idx); g.computeBoundingSphere();
        return g;
    }
}
const PINK = [0.78, 0.27, 0.25], PALE = [0.86, 0.46, 0.42], BLACK = [0.02, 0.018, 0.018], SALT = [0.62, 0.61, 0.58];
const MAKE = {
    // a white seabird with black wing tips, made for thousands of them: a few faces (the wings hinge at the shoulders, for
    // wildlife.js to beat and fold them)
    seabird() {
        const s = new Shape(), white = [0.86, 0.87, 0.86], black = [0.015, 0.015, 0.018], tri = (P, c) => {
            const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P.flat(), 3)); g.setIndex([0, 1, 2, 2, 1, 0]); g.computeVertexNormals();
            for (let i = 0, N = g.attributes.normal; i < N.count; i++) N.setXYZ(i, 0, 1, 0);
            s.put(g, c);
        };
        tri([[0, 0.02, 0.34], [-0.09, 0, 0], [0.09, 0, 0]], white); tri([[-0.09, 0, 0], [0, 0.01, -0.36], [0.09, 0, 0]], white);
        for (const side of [-1, 1]) {
            s.hinge = [side * 0.07, 0, 0, side < 0 ? 1 : 2];
            tri([[side * 0.07, 0.01, 0.12], [side * 0.56, 0.02, 0.04], [side * 0.07, 0.01, -0.08]], white);
            tri([[side * 0.56, 0.02, 0.04], [side * 0.62, 0.02, -0.06], [side * 0.07, 0.01, -0.08]], white);
            tri([[side * 0.56, 0.02, 0.04], [side * 1.02, 0.01, -0.1], [side * 0.6, 0.02, -0.06]], black);
            s.hinge = [0, 0, 0, 0];
        }
        return s.done();
    },
    // (aPart 4: the legs, which trail behind in flight; the wings are built spread, and world/wildlife.js folds them at rest)
    flamingo() {
        const s = new Shape(), rose = [0.93, 0.44, 0.40], neck = [0.9, 0.38, 0.33], legs = [0.72, 0.2, 0.2], crimson = [0.72, 0.025, 0.05];
        s.put(new THREE.SphereGeometry(1, 8, 6), rose, s.at(0, 0.92, -0.02, 0.16, 0.17, 0.3)).put(new THREE.SphereGeometry(1, 6, 4), PALE, s.at(0, 0.89, -0.29, 0.08, 0.06, 0.15, 0.5));
        s.hinge = [0, 0.86, 0, 4];
        s.tube([[0.045, 0, 0.03, 0.016], [0.04, 0.43, -0.02, 0.022], [0.035, 0.86, 0.02, 0.02]], legs, 4);
        // (one drawn up)
        s.tube([[-0.05, 0.84, 0.02, 0.02], [-0.05, 0.62, 0.17, 0.02], [-0.04, 0.68, -0.07, 0.014]], legs, 4);
        s.hinge = [0, 0.98, 0.2, 3];
        s.tube([[0, 0.96, 0.18, 0.062], [0, 1.1, 0.34, 0.048], [0, 1.28, 0.34, 0.04], [0, 1.43, 0.23, 0.037], [0, 1.56, 0.23, 0.038], [0, 1.62, 0.31, 0.042]], neck, 5);
        s.put(new THREE.SphereGeometry(1, 6, 4), neck, s.at(0, 1.62, 0.34, 0.058, 0.058, 0.08)).put(new THREE.SphereGeometry(1, 5, 4), BLACK, s.at(0, 1.56, 0.44, 0.028, 0.032, 0.07, 0.8));
        for (const x of [-1, 1]) {
            s.hinge = [x * 0.12, 1.0, 0, x > 0 ? 1 : 2];
            // the wing: red in front, black flight feathers along the back and the tip; both faces
            const fan = (P, c) => { const g = new THREE.BufferGeometry(), v = P.flatMap(([a, b]) => [x * a, 1.0, b]), n = P.length, idx = []; g.setAttribute("position", new THREE.Float32BufferAttribute([...v, ...v], 3)); for (let k = 1; k < n - 1; k++) { idx.push(0, k, k + 1, n, n + k + 1, n + k); } g.setIndex(idx); g.setAttribute("normal", new THREE.Float32BufferAttribute(new Float32Array(n * 6).map((_, k) => k % 3 === 1 ? 1 : 0), 3)); s.put(g, c); };
            fan([[0.1, 0.16], [0.5, 0.2], [0.72, 0.08], [0.55, -0.06], [0.1, -0.1]], crimson);
            fan([[0.1, -0.1], [0.55, -0.06], [0.72, 0.08], [0.98, -0.04], [0.6, -0.24], [0.14, -0.24]], BLACK);
        }
        s.hinge = [0, 0, 0, 0];
        return s.done();
    },
    // a fruit bat: a small body and two scalloped wings (drawn far larger than life: thousands of them must read as smoke)
    bat() {
        const s = new Shape(), ink = [0.022, 0.016, 0.022];
        s.put(new THREE.SphereGeometry(1, 5, 3), ink, s.at(0, 0, 0, 0.055, 0.05, 0.13));
        for (const x of [-1, 1]) {
            s.hinge = [x * 0.04, 0, 0, x > 0 ? 1 : 2];
            const P = [[0.04, 0.07], [0.22, 0.13], [0.46, 0.05], [0.33, -0.02], [0.3, -0.12], [0.17, -0.06], [0.04, -0.1]], g = new THREE.BufferGeometry(), v = P.flatMap(([a, b]) => [x * a, 0, b]), idx = [];
            for (let k = 1; k < P.length - 1; k++) idx.push(0, k, k + 1);
            g.setAttribute("position", new THREE.Float32BufferAttribute(v, 3)); g.setIndex(idx); g.setAttribute("normal", new THREE.Float32BufferAttribute(P.flatMap(() => [0, 1, 0]), 3)); s.put(g, ink);
            s.hinge = [0, 0, 0, 0];
        }
        return s.done();
    },
    ray() {
        const s = new Shape(), dark = [0.05, 0.055, 0.065], wing = side => {
            const g = new THREE.BufferGeometry(), x = side; s.hinge = [x * 0.12, 0, 0, side < 0 ? 1 : 2];
            g.setAttribute("position", new THREE.Float32BufferAttribute([x * 0.1, 0.05, 0.55, x * 0.1, 0.07, -0.45, x * 1.05, 0, -0.05, x * 0.55, 0.03, 0.42, x * 0.5, 0.03, -0.35], 3)); g.setIndex(side > 0 ? [0, 1, 3, 1, 4, 3, 3, 4, 2, 3, 1, 0, 3, 4, 1, 2, 4, 3] : [0, 3, 1, 1, 3, 4, 3, 2, 4, 0, 1, 3, 1, 4, 3, 3, 4, 2]); g.computeVertexNormals();
            for (let i = 0, N = g.attributes.normal; i < N.count; i++) N.setXYZ(i, 0, 1, 0); s.put(g, dark);
        };
        s.ball(0, 0.02, 0.02, 0.24, 0.09, 0.6, dark); wing(-1); wing(1); s.hinge = [0, 0, 0, 0];
        return s.tube([[0, 0.02, -0.5, 0.03], [0.02, 0.02, -1.1, 0.014], [0, 0.02, -1.7, 0.005]], dark, 4).done();
    },
    cactus() {
        const s = new Shape(), green = [0.1, 0.17, 0.075], ribs = q => 1 + 0.1 * Math.cos(q * 6);
        s.tube([[0, -0.3, 0, 0.26], [0, 1.2, 0, 0.31], [0.02, 3, 0, 0.3], [0, 4.4, 0.02, 0.26], [0, 4.85, 0.02, 0.15]], green, 12, ribs);
        s.tube([[0, 1.9, 0, 0.15], [0.55, 1.95, 0.05, 0.18], [0.82, 2.3, 0.06, 0.19], [0.86, 3.4, 0.06, 0.18], [0.86, 3.8, 0.06, 0.1]], green, 12, ribs);
        return s.tube([[0, 1.4, 0, 0.14], [-0.5, 1.5, -0.12, 0.17], [-0.72, 1.85, -0.16, 0.18], [-0.74, 2.7, -0.16, 0.17], [-0.74, 3, -0.16, 0.09]], green, 12, ribs).done();
    },
    // a clump of reeds: blades leaning out, some with their brown heads
    reed() {
        const s = new Shape(), green = [0.13, 0.2, 0.055], dry = [0.32, 0.27, 0.11];
        for (let i = 0; i < 17; i++) { const a = i * 2.4, d = 0.1 + 0.55 * ((i * 7) % 17) / 17, h = 1.1 + 1.1 * ((i * 5) % 11) / 11, x = Math.cos(a) * d, z = Math.sin(a) * d, lx = x * 0.55, lz = z * 0.55; s.tube([[x, -0.3, z, 0.035], [x + lx * 0.4, h * 0.6, z + lz * 0.4, 0.028], [x + lx, h, z + lz, 0.004]], i % 4 ? green : dry, 3); if (i % 5 === 0) s.ball(x + lx * 0.85, h * 0.9, z + lz * 0.85, 0.045, 0.16, 0.045, [0.12, 0.07, 0.035]); }
        return s.done();
    },
    // a tuft of dry grass
    tuft() {
        const s = new Shape();
        for (let i = 0; i < 9; i++) { const a = i * 2.4, h = 0.35 + 0.4 * ((i * 5) % 9) / 9, x = Math.cos(a) * 0.12, z = Math.sin(a) * 0.12; s.tube([[x, -0.1, z, 0.03], [x * 2.6, h * 0.7, z * 2.6, 0.018], [x * 4.6, h, z * 4.6, 0.003]], i % 3 ? [0.34, 0.27, 0.1] : [0.2, 0.22, 0.07], 3); }
        return s.done();
    },
    // a fern on new rock: fronds arching out from one foot, and now and then a sapling's stem with its crown
    fern() {
        const s = new Shape(), deep = [0.09, 0.2, 0.028], bright = [0.22, 0.4, 0.06];
        for (let i = 0; i < 7; i++) { const a = i * 2.4, x = Math.cos(a), z = Math.sin(a), h = 0.55 + 0.3 * ((i * 3) % 7) / 7; s.tube([[0, -0.1, 0, 0.05], [x * 0.35, h, z * 0.35, 0.16], [x * 0.85, h * 0.75, z * 0.85, 0.01]], i % 2 ? deep : bright, 3); }
        return s.done();
    },
    // a grey trunk the sea has thrown up
    driftwood() { const s = new Shape(), w = [0.25, 0.22, 0.19]; return s.tube([[-2.4, 0.1, 0, 0.24], [0, 0.28, 0.15, 0.2], [2.2, 0.12, -0.1, 0.09]], w, 5).tube([[0.3, 0.3, 0.14, 0.11], [1.1, 0.85, 0.7, 0.04]], w, 4).done(); },
    // a great stone lying on its side, half sunk
    fallstone() {
        const s = new Shape(), pale = [0.5, 0.42, 0.29], dim = [0.34, 0.28, 0.2];
        return s.box(0, 0.8, 0, 6.2, 1.7, 2.1, pale, [0.05, 0.02, 0.07]).box(2.6, 0.7, 0.5, 2.1, 1.3, 1.9, dim, [0.1, 0.5, -0.12]).box(-2.9, 0.6, -0.3, 1.6, 1.2, 1.5, dim, [-0.2, -0.3, 0.2]).done();
    },
    post() { const s = new Shape(), w = [0.2, 0.175, 0.145]; return s.box(0, 0.62, 0, 0.11, 1.5, 0.1, w, [0.03, 0.2, 0.05]).box(0, 1.02, 0.06, 0.13, 0.025, 0.02, [0.1, 0.08, 0.07]).done(); },
    salt_ring() {
        const s = new Shape(); for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2, k = i % 3 ? 1 : 1.45; s.put(new THREE.ConeGeometry(3.4, 2.6, 14, 3), SALT, s.at(Math.sin(a) * 115, 1.1 * k, -Math.cos(a) * 115, k)); }
        return s.done();
    },
    salt_room() {
        const s = new Shape(), dim = [0.5, 0.5, 0.49], room = (x, z, w, d) => { for (const [a, b, c, e] of [[x, z - d / 2, w, 0.4], [x - w / 2, z, 0.4, d], [x + w / 2, z + d * 0.2, 0.4, d * 0.6]]) for (let k = 0; k < 3; k++) s.box(a, 0.25 + k * 0.5, b, c + (k & 1) * 0.12, 0.49, e + (k & 1) * 0.12, k & 1 ? dim : SALT); };
        room(0, 0, 9, 7); s.box(-2.6, 0.4, -1.2, 1.7, 0.8, 3, SALT).box(-2.6, 0.9, -2.4, 1.5, 0.22, 0.6, dim).box(1.4, 0.45, 0, 1.3, 0.9, 1.9, SALT).box(1.4, 0.95, 0, 0.42, 0.05, 0.56, [0.3, 0.2, 0.12]).box(2.9, 0.3, 0, 0.8, 0.6, 0.8, SALT).box(3.25, 0.8, 0, 0.16, 0.9, 0.8, dim);
        // where the blocks were cut
        for (let i = 0; i < 26; i++) s.box(9 + (i % 7) * 1.7, 0.03, -5 + Math.floor(i / 7) * 1.9, 1.3, 0.1, 1.4, [0.16, 0.2, 0.22]); for (let i = 0; i < 5; i++) s.box(8 + i * 1.5, 0.3 + (i % 2) * 0.5, 4.6, 1.2, 0.5, 0.8, SALT, [0, i * 0.35, 0]);
        return s.done();
    },
};
Object.assign(MAKE, birdShapes(Shape));
for (const name in SHAPES) MAKE["near:" + name] = () => nearShape(name);
const made = new Map();
// the model of that name, or null
export function made3(name) { if (!MAKE[name]) return null; if (!made.has(name)) made.set(name, MAKE[name]()); return made.get(name); }
export const isMade = name => name in MAKE;
