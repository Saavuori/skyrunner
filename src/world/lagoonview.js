// A lagoon's life, drawn (where it is: world/lagoon.js; its numbers: data/lagoon.js). Instanced and moved wholly in the
// shader: each fish and each large animal swims a path of its own from the time alone, and minds a low aircraft. One mesh
// a kind and a square of the sea, shown only near the eye. Drawn only: nothing of it is flown into.
import * as THREE from "three";
import { attribute, cameraViewMatrix, cos, float, floor, fract, length, max, mix, normalize, positionWorld, sin, smoothstep, varying, vec3, vec4 } from "three/tsl";
import { uniform } from "../render/uniforms.js";
import { LAGOON, MEETINGS, SHOALS } from "../data/lagoon.js";
import { SHAPES } from "../life/reefshapes.js";
import { underWater } from "../render/clearwater.js";
import { lagoon } from "./lagoon.js";
import { rng } from "./dmath.js";
import { coralAt, grassAt } from "./reefmask.js";
import { noiseTex } from "../render/sea.js";
import { lagoonShows } from "./lagoonshows.js";
import { scene } from "../render/graphics.js";
import { st } from "../flight/physics.js";
import { tierOf } from "../render/tier.js";

// the time, and the aircraft: where (in the frame the game is in) and how much it is minded (0 high or far, 1 low over them)
const U = { t: uniform(0), x: uniform(0), z: uniform(0), mind: uniform(0) };
const lin = h => new THREE.Color(h).convertSRGBToLinear();

const under = m => { m.afterLight = lit => underWater(lit, positionWorld, { caustics: false }); return m; };
const lit = () => under(new THREE.MeshStandardNodeMaterial({ roughness: 0.6, metalness: 0, side: THREE.DoubleSide }));
const viewDir = v => normalize(cameraViewMatrix.mul(vec4(v, 0)).xyz);
// turned about the upright so that +z looks along (sin h, cos h)
const turned = (v, h) => vec3(v.x.mul(cos(h)).add(v.z.mul(sin(h))), v.y, v.z.mul(cos(h)).sub(v.x.mul(sin(h))));
// what goes away from the aircraft: how far (0..1), and which way
function shy(at) {
    const dx = at.x.sub(U.x), dz = at.z.sub(U.z), d = max(length(vec3(dx, 0, dz)), 0.5);
    return { k: smoothstep(LAGOON.mind.radius * 1.6, 4, d).mul(U.mind), dx: dx.div(d), dz: dz.div(d) };
}

// a fish a metre long, lying flat to be seen from above: a pointed body and a forked tail
function fishShape() {
    const p = [0, 0, 0.5, -0.17, 0, 0.05, 0.17, 0, 0.05, -0.17, 0, 0.05, 0, 0, -0.28, 0.17, 0, 0.05, 0, 0, -0.24, -0.16, 0, -0.5, 0, 0, -0.4, 0, 0, -0.24, 0, 0, -0.4, 0.16, 0, -0.5];
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); return g;
}
function instanced(src, n, attrs) {
    const g = new THREE.InstancedBufferGeometry();
    // (a copy of the shape for each square: three frees every buffer of a geometry that is let go, shared or not)
    for (const k in src.attributes) g.setAttribute(k, src.attributes[k].clone()); if (src.index) g.setIndex(src.index.clone());
    for (const [name, size, data] of attrs) g.setAttribute(name, new THREE.InstancedBufferAttribute(data, size));
    g.instanceCount = n; return g;
}

// ----- the shoals -----
function fishMaterial() {
    // aHome: the shoal's middle and how far it spreads; aOwn: this fish's place in it (angle, share of the way out),
    // phase, size; aHow: how fast the shoal turns, flash, ball, along
    const H = attribute("aHome", "vec4"), O = attribute("aOwn", "vec4"), W = attribute("aHow", "vec4"), C = attribute("aCol", "vec3"), p = attribute("position", "vec3");
    const t = U.t, seed = fract(H.x.mul(0.137).add(H.z.mul(0.093))).mul(6.283);
    // where the fish is at time q. The body streams like smoke: each fish comes along the shoal's wandering way a little
    // behind the foremost (u: 0 to 1 along the body), and weaves about that way; a ball is round, breathes and now and
    // then bursts open. All mind the aircraft. The heading is from where the fish is a moment later: never tail first
    const u = fract(O.z.mul(0.159155)), ball = W.z, w1 = float(2.1).div(H.w.mul(1.6)), w2 = w1.mul(0.71);
    const place = q => {
        const p = q.sub(u.mul(H.w).mul(ball.oneMinus()).mul(2.3));
        const centre = vec3(H.x.add(sin(p.mul(w1).add(seed)).mul(H.w).mul(1.6)), H.y, H.z.add(sin(p.mul(w2).add(seed.mul(1.7))).mul(H.w).mul(1.6)));
        const open = mix(float(1), float(0.6).add(smoothstep(0.82, 1, sin(q.mul(0.23).add(seed))).mul(1.8)), ball);
        const a = O.x.add(q.mul(W.x).mul(float(1.25).sub(O.y.mul(0.5))));
        const width = H.w.mul(mix(float(0.34).mul(float(1.2).sub(u.sub(0.4).abs().mul(1.6))), float(0.9), ball));
        const out = O.y.mul(width).mul(open).mul(sin(q.mul(0.7).add(O.z)).mul(0.14).add(1));
        const at = centre.add(vec3(cos(a).mul(out), sin(q.mul(1.3).add(O.z.mul(3))).mul(0.18), sin(a).mul(out)));
        const s = shy(at), flee = s.k.mul(O.y.mul(0.6).add(0.7));
        return at.add(vec3(s.dx.mul(flee).mul(15), flee.mul(-0.4), s.dz.mul(flee).mul(15)));
    };
    const at = place(t), on = place(t.add(0.08)), hx = on.x.sub(at.x), hz = on.z.sub(at.z);
    const h = hx.atan(hz), wag = sin(t.mul(9).add(O.z.mul(7))).mul(smoothstep(0.1, -0.5, p.z)).mul(0.11);
    const m = lit();
    m.positionNode = turned(vec3(p.x.add(wag), p.y, p.z).mul(O.w), h).add(vec3(at.x, at.y.min(-0.25), at.z));
    m.normalNode = viewDir(vec3(0, 1, 0));
    // (silver turns its side up all together, in waves that cross the shoal)
    const flash = smoothstep(0.75, 1, sin(t.mul(1.7).sub(at.x.add(at.z).mul(0.22)))).mul(W.y);
    m.colorNode = vec4(mix(varying(C), vec3(1.0, 1.02, 1.05), varying(flash)), float(1));
    m.emissiveNode = varying(C).mul(0.04).add(vec3(0.5, 0.55, 0.6).mul(varying(flash)).mul(0.35));
    return m;
}

// ----- a shoal's body -----
// what one sees of a shoal from the air is its body: soft dark rounds lying along the same wandering way as its fish,
// so that together they stream, stretch and turn like smoke. aHome, aHow as the fish; aSlot: how far along the body
function bodyMaterial() {
    const H = attribute("aHome", "vec4"), W = attribute("aHow", "vec4"), u = attribute("aSlot", "float"), p = attribute("position", "vec3");
    const t = U.t, seed = fract(H.x.mul(0.137).add(H.z.mul(0.093))).mul(6.283), ball = W.z, w1 = float(2.1).div(H.w.mul(1.6)), w2 = w1.mul(0.71);
    const q = t.sub(u.mul(H.w).mul(ball.oneMinus()).mul(2.3));
    const c = vec3(H.x.add(sin(q.mul(w1).add(seed)).mul(H.w).mul(1.6)), H.y.sub(0.15), H.z.add(sin(q.mul(w2).add(seed.mul(1.7))).mul(H.w).mul(1.6)));
    const s = shy(c), at = c.add(vec3(s.dx.mul(s.k).mul(15), s.k.mul(-0.4), s.dz.mul(s.k).mul(15)));
    const open = mix(float(1), float(0.6).add(smoothstep(0.82, 1, sin(t.mul(0.23).add(seed))).mul(1.8)), ball);
    const wide = H.w.mul(mix(float(0.36).mul(float(1.2).sub(u.sub(0.4).abs().mul(1.4))), float(0.9), ball)).mul(open);
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
    m.positionNode = p.mul(wide.mul(1.7)).add(vec3(at.x, at.y.min(-0.35), at.z));
    // (thinner where it has burst open, and where the aircraft goes over)
    m.colorNode = vec4(0.008, 0.035, 0.055, varying(length(vec3(p.x, 0, p.z)).oneMinus().clamp(0, 1).mul(1.6).min(1).div(open).mul(s.k.mul(0.6).oneMinus())).mul(0.5));
    return under(m);
}

// ----- the large ones -----
// aPath: the path's middle and radius; aOwn: angle on it, speed (rad/s, signed), depth, size; aOff: place in its group
// (across, along), phase, kind's manner (1: turtles dive, 0: glide off)
function largeMaterial(shadow = false) {
    const P = attribute("aPath", "vec4"), O = attribute("aOwn", "vec4"), F = attribute("aOff", "vec4"), p0 = attribute("position", "vec3"), n0 = attribute("normal", "vec3"), flex = attribute("aFlex", "vec3");
    // (F.x: further out or in than the path, F.y: ahead or behind along it: each on a round of its own, so that it swims
    // the way it heads)
    const t = U.t, dir = O.y.sign(), R = max(P.w.add(F.x), 3), a = O.x.add(t.mul(O.y)).add(F.y.div(R).mul(dir));
    const ca = cos(a), sa = sin(a), hx = sa.negate().mul(dir), hz = ca.mul(dir);
    let x = P.x.add(ca.mul(R)), z = P.z.add(sa.mul(R));
    const s = shy(vec3(x, 0, z));
    // (turtles go down under an aircraft, the others glide off before it)
    const y = P.y.add(sin(t.mul(0.31).add(F.z)).mul(0.25)).sub(s.k.mul(F.w).mul(2.5)).min(-0.25);
    x = x.add(s.dx.mul(s.k).mul(F.w.oneMinus()).mul(22)); z = z.add(s.dz.mul(s.k).mul(F.w.oneMinus()).mul(22));
    const h = mix(hx, s.dx, s.k.mul(F.w.oneMinus())).atan(mix(hz, s.dz, s.k.mul(F.w.oneMinus())));
    const beat = sin(t.mul(2.2).add(F.z.mul(5)).add(s.k.mul(t).mul(3)).sub(flex.z)).mul(1.1);
    const p = p0.add(vec3(flex.y.mul(beat), flex.x.mul(beat), 0));
    if (shadow) {
        // (their shadow on the sand, a little to one side: it doubles what one sees of them)
        const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide });
        const q = turned(p.mul(O.w), h);
        m.positionNode = vec3(q.x.add(x).add(2.5), O.z.add(0.2), q.z.add(z).add(1.6));
        m.colorNode = vec4(0.01, 0.05, 0.08, 0.42);
        return under(m);
    }
    const m = lit();
    m.positionNode = turned(p.mul(O.w), h).add(vec3(x, y, z));
    m.normalNode = varying(viewDir(turned(normalize(n0), h)));
    m.colorNode = vec4(varying(attribute("aCol", "vec3")), float(1));
    return m;
}
// a dugong, as long as 2 at size 1: a grey-brown barrel, a blunt head, two small flippers and a fluke
function dugongShape() {
    const parts = [], add = (rx, ry, rz, x, y, z, c, flap = 0) => {
        const g = new THREE.SphereGeometry(1, 9, 6); g.deleteAttribute("uv"); g.scale(rx, ry, rz); g.translate(x, y, z);
        const n = g.attributes.position.count, col = new Float32Array(n * 3), f = new Float32Array(n * 3);
        for (let i = 0; i < n; i++) { col.set(c, i * 3); f[i * 3] = flap; }
        g.setAttribute("aCol", new THREE.BufferAttribute(col, 3)); g.setAttribute("aFlex", new THREE.BufferAttribute(f, 3)); parts.push(g.index ? g.toNonIndexed() : g);
    };
    const skin = [0.19, 0.15, 0.11], dark = [0.13, 0.1, 0.08];
    add(0.34, 0.27, 0.8, 0, 0, 0, skin); add(0.2, 0.18, 0.28, 0, -0.04, 0.82, skin); add(0.15, 0.09, 0.12, 0, -0.11, 1.05, dark); add(0.12, 0.08, 0.35, 0, 0, -0.82, skin);
    for (const s of [-1, 1]) { add(0.22, 0.04, 0.1, s * 0.38, -0.12, 0.34, dark); add(0.26, 0.035, 0.13, s * 0.2, 0, -1.14, dark, 0.09); }
    const g = new THREE.BufferGeometry();
    for (const name of ["position", "normal", "aCol", "aFlex"]) {
        const size = 3, total = parts.reduce((n, q) => n + q.attributes[name].count, 0), data = new Float32Array(total * size);
        let at = 0; for (const q of parts) { data.set(q.attributes[name].array, at); at += q.attributes[name].array.length; }
        g.setAttribute(name, new THREE.BufferAttribute(data, size));
    }
    return g;
}

// ----- the bed's bright things, the sand they puff up and the fish that jump -----
function swayMaterial(sway) {
    const m = lit(), p = attribute("position", "vec3"), A = attribute("aAt", "vec4");
    const w = sin(U.t.mul(1.4).add(A.x.mul(0.7)).add(A.z.mul(0.9)).add(p.y.mul(2))).mul(p.y.max(0)).mul(sway);
    m.positionNode = turned(p.add(vec3(w, 0, w.mul(0.6))).mul(A.w), attribute("aTurn", "float")).add(A.xyz);
    m.colorNode = vec4(varying(attribute("aTint", "vec3")), float(1));
    return m;
}
function anemoneShape() {
    const parts = [];
    for (let i = 0; i < 14; i++) {
        const g = new THREE.ConeGeometry(0.07, 0.62, 4, 1, true); g.translate(0, 0.31, 0);
        const ring = i < 9 ? i / 9 * 6.283 : (i - 9) / 5 * 6.283 + 0.6, lean = i < 9 ? 0.75 : 0.3;
        g.rotateX(lean); g.rotateY(ring); g.translate(Math.sin(ring) * lean * 0.25, 0, Math.cos(ring) * lean * 0.25); parts.push(g.index ? g.toNonIndexed() : g);
    }
    return joined(parts);
}
function starShape() {
    const p = [];
    for (let i = 0; i < 5; i++) {
        const a = i / 5 * 6.283, b = a + 0.628, c = a - 0.628, tip = [Math.sin(a) * 0.55, 0.05, Math.cos(a) * 0.55], l = [Math.sin(b) * 0.17, 0.09, Math.cos(b) * 0.17], r = [Math.sin(c) * 0.17, 0.09, Math.cos(c) * 0.17];
        p.push(0, 0.14, 0, ...r, ...tip, 0, 0.14, 0, ...tip, ...l);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.computeVertexNormals(); return g;
}
function clamShape() {
    const parts = [];
    for (const s of [-1, 1]) {
        const g = new THREE.SphereGeometry(0.6, 16, 5, 0, 3.1416, 0, 1.25); const P = g.attributes.position;
        for (let i = 0; i < P.count; i++) { const k = 1 + 0.16 * Math.sin(Math.atan2(P.getZ(i), P.getX(i)) * 11); P.setXYZ(i, P.getX(i) * k, P.getY(i) * 0.55, P.getZ(i) * k * 0.5 * s); }
        g.translate(0, -0.05, s * 0.1); g.rotateX(s * 0.35); parts.push(g.index ? g.toNonIndexed() : g);
    }
    return joined(parts);
}
function joined(parts) {
    const g = new THREE.BufferGeometry(), total = parts.reduce((n, q) => n + q.attributes.position.count, 0), data = new Float32Array(total * 3);
    let at = 0; for (const q of parts) { data.set(q.attributes.position.array, at); at += q.attributes.position.array.length; }
    g.setAttribute("position", new THREE.BufferAttribute(data, 3)); g.computeVertexNormals(); return g;
}
const BED = {
    anemone: { shape: anemoneShape, colours: ["#ff4f8b", "#c65bff", "#ff8a2a", "#35e0c8", "#ffd93b", "#ff5a4a"], sway: 0.22, size: 1.5 },
    clam: { shape: clamShape, colours: ["#2fd3c4", "#3f7bff", "#8a4fe0", "#27c46b", "#e05a9a", "#2aa7d8"], sway: 0, size: 1.3 },
    star: { shape: starShape, colours: ["#ff5a1f", "#e8262f", "#ffb02e", "#3457d8", "#ff5a1f", "#c2367a"], sway: 0, size: 1.4 },
};
function jumperMaterial() {
    const J = attribute("aJump", "vec4"), O = attribute("aOwn", "vec2"), p = attribute("position", "vec3"), t = U.t;
    // (up in an arc for a moment of each period, and gone otherwise)
    const u = fract(t.div(J.w).add(J.y)).mul(J.w).div(0.8), up = smoothstep(1.0, 0.98, u), h = O.x;
    const arc = sin(u.min(1).mul(3.1416));
    const pitch = cos(u.min(1).mul(3.1416)).mul(0.9).negate();
    const tipped = vec3(p.x, p.y.add(p.z.mul(sin(pitch).negate())), p.z.mul(cos(pitch)));
    const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.3, metalness: 0.2, side: THREE.DoubleSide });
    m.positionNode = turned(tipped.mul(O.y).mul(up), h).add(vec3(J.x.add(sin(h).mul(u.mul(1.6))), arc.mul(1.1).sub(0.15).mul(up).sub(up.oneMinus().mul(2)), J.z.add(cos(h).mul(u.mul(1.6)))));
    m.normalNode = viewDir(vec3(0, 1, 0));
    m.colorNode = vec4(0.62, 0.72, 0.8, 1);
    m.emissiveNode = vec3(0.1, 0.12, 0.14);
    return m;
}
function sandMaterial(colour = [0.78, 0.72, 0.55]) {
    const A = attribute("aAt", "vec4"), p = attribute("position", "vec3");
    const pulse = fract(U.t.mul(0.11).add(A.x.mul(0.017)));
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
    m.positionNode = p.mul(A.w.mul(pulse.mul(1.2).add(0.5))).add(A.xyz);
    m.colorNode = vec4(...colour, varying(length(vec3(p.x, 0, p.z)).oneMinus().clamp(0, 1).mul(pulse.oneMinus())).mul(0.7));
    return under(m);
}

// ----- one lagoon: made a little at a time, then shown and moved -----
const shapes = {};
const shapeOf = kind => shapes[kind] || (shapes[kind] = kind === "dugong" ? dugongShape() : SHAPES[kind](true));
export function lagoonView(L) {
    const low = !!tierOf({ high: false, balanced: true }, "reef");
    const sea = lagoon(L, { low }), group = new THREE.Group(); group.name = "lagoon life"; group.visible = false;
    group.position.set(L.X, 0, L.Z); scene.add(group);
    // the squares made, by "s|w,i,j": { meshes: [{ me, far }], x, z, size }
    const cells = new Map(), SIZE = { s: LAGOON.cell, w: LAGOON.wide }, REACH = { s: LAGOON.far.shoals, w: LAGOON.far.large };
    let mats = null, fish = null, work = null, disc = null;
    function put(cell, far, geometry, material) {
        const me = new THREE.Mesh(geometry, material); me.receiveShadow = false;
        // (see-through things under the water go before the water's glass, or it hides them)
        if (material.transparent && material !== mats.foam) me.renderOrder = -1;
        geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(cell.x, -4, cell.z), cell.size * 0.75 + 150);
        group.add(me); cell.meshes.push({ me, far: far + cell.size * 0.6 });
    }
    const by = (list, key) => { const out = new Map(); for (const q of list) (out.get(q[key]) || out.set(q[key], []).get(q[key])).push(q); return out; };
    function ready() {
        if (mats) return;
        mats = { body: bodyMaterial(), fish: fishMaterial(), large: largeMaterial(), shade: largeMaterial(true), jump: jumperMaterial(), sand: sandMaterial(), foam: sandMaterial([0.95, 0.98, 1]), sway: {} };
        fish = fishShape();
        fish.setAttribute("normal", new THREE.Float32BufferAttribute(new Float32Array(fish.attributes.position.count * 3).map((_, i) => i % 3 === 1 ? 1 : 0), 3));
        disc = new THREE.CircleGeometry(1, 12).rotateX(-Math.PI / 2);
    }
    function* small(cell, i, j, given) {
        const what = given || (yield* sea.small(i, j)), r = rng(L.seed + i * 31 + j * 977);
        ready();
        const n = what.shoals.reduce((s, q) => s + q.n, 0);
        if (n) {
            const home = new Float32Array(n * 4), own = new Float32Array(n * 4), how = new Float32Array(n * 4), col = new Float32Array(n * 3);
            let at = 0;
            for (const q of what.shoals) {
                const K = SHOALS[q.kind], c = lin(q.colour);
                for (let f = 0; f < q.n; f++, at++) {
                    home.set([q.x, q.y, q.z, q.r], at * 4);
                    own.set([q.a + r() * 6.283, Math.sqrt(r() * 0.93 + 0.07), r() * 6.283, q.size * (0.8 + r() * 0.4)], at * 4);
                    how.set([q.spin, K.flash || 0, K.ball || 0, K.along || 0], at * 4);
                    const v = 0.85 + r() * 0.3; col.set([c.r * v, c.g * v, c.b * v], at * 3);
                }
                yield;
            }
            const bodies = what.shoals.length, K = 16, bh = new Float32Array(bodies * K * 4), bw = new Float32Array(bodies * K * 4), bu = new Float32Array(bodies * K);
            what.shoals.forEach((q, k) => { const S = SHOALS[q.kind]; for (let e = 0; e < K; e++) { const j = k * K + e; bh.set([q.x, q.y, q.z, q.r], j * 4); bw.set([q.spin, S.flash || 0, S.ball || 0, 0], j * 4); bu[j] = e / (K - 1); } });
            put(cell, LAGOON.far.shoals, instanced(disc, bodies * K, [["aHome", 4, bh], ["aHow", 4, bw], ["aSlot", 1, bu]]), mats.body);
            put(cell, LAGOON.far.shoals, instanced(fish, n, [["aHome", 4, home], ["aOwn", 4, own], ["aHow", 4, how], ["aCol", 3, col]]), mats.fish);
        }
        if (what.jumpers.length) put(cell, LAGOON.far.shoals, instanced(fish, what.jumpers.length, [["aJump", 4, new Float32Array(what.jumpers.flatMap(q => [q.x, q.ph, q.z, q.period]))], ["aOwn", 2, new Float32Array(what.jumpers.flatMap(q => [q.hd, 0.9]))]]), mats.jump);
        for (const [kind, list] of by(what.bed, "what")) {
            const B = BED[kind], m = list.length, at = new Float32Array(m * 4), turn = new Float32Array(m), tint = new Float32Array(m * 3);
            list.forEach((q, k) => { at.set([q.x, q.y - 0.05, q.z, q.s * B.size], k * 4); turn[k] = q.turn; const c = lin(B.colours[q.k]); tint.set([c.r, c.g, c.b], k * 3); });
            put(cell, LAGOON.far.bed, instanced(shapeCache(kind, B), m, [["aAt", 4, at], ["aTurn", 1, turn], ["aTint", 3, tint]]), mats.sway[kind] || (mats.sway[kind] = swayMaterial(B.sway)));
            yield;
        }
    }
    function* wide(cell, i, j, given) {
        const what = given || (yield* sea.wide(i, j)), r = rng(L.seed + i * 53 + j * 613), sand = [];
        ready();
        for (const [kind, list] of by(what.groups, "kind")) {
            const n = list.reduce((s, q) => s + q.n, 0), path = new Float32Array(n * 4), own = new Float32Array(n * 4), off = new Float32Array(n * 4);
            let at = 0;
            for (const g of list) {
                const y = Math.max(g.bed + (kind === "dugong" ? 0.8 : 1.0), kind === "hammerhead" ? -4.5 : kind === "dugong" ? -5 : -2.2);
                for (let m = 0; m < g.n; m++, at++) {
                    // across and along the way, by how they keep together
                    const form = g.form || (kind === "manta" ? "line" : "loose"), k = (m + 1) >> 1;
                    let across = 0, along = 0, turn = 0, wide = g.path;
                    if (form === "line") { across = (r() - 0.5) * 3; along = -m * (g.size * 2.4 + r() * 4); }
                    else if (form === "wedge") { across = (m & 1 ? 1 : -1) * k * g.size * 1.9 + (r() - 0.5); along = -k * g.size * 1.7 - r() * 1.5; }
                    else if (form === "close") { const q = Math.sqrt(r()) * g.spread, b = r() * 6.283; across = Math.cos(b) * q; along = Math.sin(b) * q; }
                    else if (form === "ring") { turn = m / g.n * 6.283; across = (r() - 0.5) * 6; }
                    else if (m) { across = (r() - 0.5) * (6 + g.n); along = (r() - 0.5) * (6 + g.n); if (g.together) { turn = r() * 6.283; wide = g.path * (0.35 + r() * 0.8); } }
                    path.set([g.x, Math.min(y, -0.45) - r() * 0.3, g.z, wide], at * 4);
                    own.set([g.a + turn, g.speed / Math.max(8, g.path), g.bed, g.size * (0.85 + r() * 0.3)], at * 4);
                    off.set([across, along, r() * 6.283, kind === "turtle" ? 1 : 0], at * 4);
                    if (kind === "dugong") sand.push([g.x + Math.cos(g.a) * g.path + across, g.bed + 0.25, g.z + Math.sin(g.a) * g.path + along, 4 + r() * 3]);
                }
            }
            put(cell, LAGOON.far.large, instanced(shapeOf(kind), n, [["aPath", 4, path], ["aOwn", 4, own], ["aOff", 4, off]]), mats.large);
            put(cell, LAGOON.far.large, instanced(shapeOf(kind), n, [["aPath", 4, path], ["aOwn", 4, own], ["aOff", 4, off]]), mats.shade);
            yield;
        }
        if (sand.length) put(cell, LAGOON.far.shoals, instanced(disc, sand.length, [["aAt", 4, new Float32Array(sand.flat())]]), mats.sand);
    }
    // the meetings, set out by name (data/lagoon.js): each a square of its own
    const meetings = (MEETINGS[L.key] || []).map((M, i) => {
        const bed = L.ground(M.at[0], M.at[1]), r = rng(L.seed + 991 + i);
        const shoals = (M.shoals || []).map(q => ({ ...q, x: M.at[0], z: M.at[1], y: Math.min(-0.5, Math.max(bed + 0.6, -1.4)), colour: SHOALS[q.kind].colours[0], spin: SHOALS[q.kind].spin, a: r() * 6.283 }));
        const groups = (M.groups || []).map(g => ({ ...g, x: M.at[0], z: M.at[1], bed, a: i * 1.7 }));
        const jumpers = Array.from({ length: M.jumpers || 0 }, () => { const a = r() * 6.283, d = Math.sqrt(r()) * 20; return { x: M.at[0] + Math.cos(a) * d, z: M.at[1] + Math.sin(a) * d, ph: r(), period: 2 + r() * 2.5, hd: r() * 6.283 }; });
        return { x: M.at[0], z: M.at[1], shoals, groups, jumpers };
    });
    function* meeting(cell, i) {
        const M = meetings[i];
        yield* small(cell, i, 7, { shoals: M.shoals, jumpers: M.jumpers, bed: [] });
        yield* wide(cell, i, 7, { groups: M.groups });
        if (M.jumpers.length) put(cell, LAGOON.far.shoals, instanced(disc, M.jumpers.length, [["aAt", 4, new Float32Array(M.jumpers.flatMap(q => [q.x, 0.06, q.z, 1.5]))]]), mats.foam);
    }
    // the nearest square within reach that is not made yet (ex, ez: the eye, from the lagoon's middle)
    function next(ex, ez) {
        let best = null, bd = Infinity;
        // (the meetings first: they are what one looks for)
        for (let i = 0; i < meetings.length; i++) if (!cells.has("m" + i) && Math.hypot(meetings[i].x - ex, meetings[i].z - ez) < LAGOON.meetingReach) return { k: "m", i, j: 0 };
        for (const k of ["s", "w"]) {
            const S = SIZE[k], R = REACH[k] + 100;
            for (let j = Math.floor((ez - R) / S); j <= Math.floor((ez + R) / S); j++) for (let i = Math.floor((ex - R) / S); i <= Math.floor((ex + R) / S); i++) {
                const d = Math.hypot(Math.max(i * S - ex, ex - (i + 1) * S, 0), Math.max(j * S - ez, ez - (j + 1) * S, 0));
                if (d < R && d < bd && !cells.has(k + i + "," + j) && sea.holds(i, j, S)) { bd = d; best = { k, i, j }; }
            }
        }
        return best;
    }
    const V = {
        group, cells,
        // cam: the eye in the frame the game is in
        frame(cam, on = true) {
            const craft = st.pos, t = performance.now() / 1000, ex = cam.x - L.X, ez = cam.z - L.Z;
            group.visible = on;
            if (!on) return;
            // (a couple of milliseconds a frame, the nearest square first: nothing waits on it)
            const till = performance.now() + 2;
            do {
                if (!work) {
                    const q = next(ex, ez); if (!q) break;
                    const m = q.k === "m" ? meetings[q.i] : null, S = m ? 300 : SIZE[q.k], cell = { x: m ? m.x : (q.i + 0.5) * S, z: m ? m.z : (q.j + 0.5) * S, size: S, meshes: [] };
                    cells.set(m ? "m" + q.i : q.k + q.i + "," + q.j, cell);
                    work = m ? meeting(cell, q.i) : (q.k === "s" ? small : wide)(cell, q.i, q.j);
                }
                if (work.next().done) work = null;
            } while (performance.now() < till);
            U.t.value = t % 3600;
            U.x.value = craft.x - L.X; U.z.value = craft.z - L.Z;
            U.mind.value = Math.max(0, Math.min(1, (LAGOON.mind.under - craft.y) / (LAGOON.mind.under * 0.5)));
            for (const [key, c] of cells) {
                const d = Math.hypot(c.x - ex, c.z - ez), reach = (REACH[key[0]] || LAGOON.meetingReach) + c.size * 1.5;
                if (d > reach && !work) { for (const m of c.meshes) { group.remove(m.me); m.me.geometry.dispose(); } cells.delete(key); continue; }
                for (const m of c.meshes) m.me.visible = d < m.far;
            }
        },
        drop() {
            scene.remove(group);
            for (const c of cells.values()) for (const m of c.meshes) m.me.geometry.dispose();
            cells.clear();
            if (mats) for (const m of [mats.body, mats.fish, mats.large, mats.shade, mats.jump, mats.sand, mats.foam, ...Object.values(mats.sway)]) m.dispose();
        },
    };
    return V;
}
const bedShapes = {};
const shapeCache = (what, B) => bedShapes[what] || (bedShapes[what] = B.shape());

// ----- an authored island's lagoon (those with `reef` in their data), made when first come near -----
const made = new Map(), shows = new Map();
let shown = null, showing = null;
export function lagoonFrame(isle, cam) {
    let V = isle ? made.get(isle.key) : null;
    if (isle && !V) {
        const R = isle.D.reef, noise = (u, v, out) => noiseTex.userData.at(u, v, out);
        made.set(isle.key, V = lagoonView({ X: isle.X, Z: isle.Z, R: isle.D.R, key: isle.key, seed: isle.D.seed + 77, ground: (x, z) => isle.C.ground(x, z), coral: (x, z, d) => coralAt(R, noise, x, z, d), grass: (x, z, d) => grassAt(R, noise, x, z, d) }));
    }
    if (shown && shown !== V) shown.group.visible = false;
    // (what shows above the water, and on the banks: Stillwater's)
    let W = isle ? shows.get(isle.key) : null;
    if (isle && !W && isle.key === "stillwater") {
        const P = isle.D.places[0], a = P.hdg * Math.PI / 180;
        shows.set(isle.key, W = lagoonShows({ key: isle.key, X: isle.X, Z: isle.Z, seed: isle.D.seed + 5, ground: (x, z) => isle.C.ground(x, z), strip: [P.x, P.z, Math.sin(a), -Math.cos(a), P.len] }));
    }
    if (showing && showing !== W) showing.frame(cam, false);
    showing = W;
    if (W) W.frame(cam);
    shown = V;
    if (V) V.frame(cam);
}
