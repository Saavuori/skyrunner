// A lagoon's life, drawn (where it is: world/lagoon.js; its numbers: data/lagoon.js). Instanced and moved wholly in the
// shader: each fish and each large animal swims a path of its own from the time alone, and minds a low aircraft. One mesh
// a kind and a square of the sea, shown only near the eye. Drawn only: nothing of it is flown into.
import * as THREE from "three";
import { attribute, cameraViewMatrix, cos, float, floor, fract, length, max, mix, normalize, positionWorld, sin, smoothstep, step, abs, varying, vec3, vec4 } from "three/tsl";
import { uniform } from "../render/uniforms.js";
import { LAGOON, MEETINGS, SHOALS } from "../data/lagoon.js";
import { underWater } from "../render/clearwater.js";
import { lagoon } from "./lagoon.js";
import { rng } from "./dmath.js";
import { coralAt, grassAt } from "./reefmask.js";
import { noiseTex } from "../render/sea.js";
import { lagoonShows } from "./lagoonshows.js";
import { combine, flat as bare, makePool, makePools } from "./pool.js";
import { camera, scene } from "../render/graphics.js";
import { st } from "../flight/physics.js";
import { tierOf } from "../render/tier.js";

// the time, and the aircraft: where (in the frame the game is in) and how much it is minded (0 high or far, 1 low over them)
const U = { t: uniform(0), x: uniform(0), z: uniform(0), mind: uniform(0), hx: uniform(0), hz: uniform(1) };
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

// ----- the shoals -----
function fishMaterial() {
    // aHome: the shoal's middle and half its length; aOwn: this fish's place in it (angle, share of the way out), phase,
    // size; aHow: how fast it mills, a ring (round sharks), a ball
    const H = attribute("aHome", "vec4"), O = attribute("aOwn", "vec4"), W = attribute("aHow", "vec4"), C = attribute("aCol", "vec3"), p = attribute("position", "vec3");
    const t = U.t, seed = fract(H.x.mul(0.137).add(H.z.mul(0.093))).mul(6.283);
    // where the fish is at time q. A shoal travels long: each fish comes along its wandering way a little behind the
    // foremost (u: 0 to 1 along it), and the width swells and pinches as it goes. An aircraft going low over parts it
    // to both sides. The heading is from where the fish is a moment later: never tail first
    const u = fract(O.z.mul(0.159155)), ring = W.y, ball = W.z, still = max(ring, ball), w1 = float(2.2).div(H.w.mul(1.6)), w2 = w1.mul(0.71);
    const place = q => {
        const p = q.sub(u.mul(H.w).mul(0.9).mul(still.oneMinus()));
        const centre = vec3(H.x.add(sin(p.mul(w1).add(seed)).mul(H.w).mul(1.6).mul(ring.oneMinus())), H.y, H.z.add(sin(p.mul(w2).add(seed.mul(1.7))).mul(H.w).mul(1.6).mul(ring.oneMinus())));
        const a = O.x.add(q.mul(W.x).mul(float(1.25).sub(O.y.mul(0.5))));
        const swell = sin(u.mul(7).add(q.mul(0.5)).add(seed)).mul(0.6).add(1).mul(float(1.15).sub(u.sub(0.35).abs().mul(1.4)));
        const open = float(0.7).add(smoothstep(0.82, 1, sin(q.mul(0.23).add(seed))).mul(1.6));
        const width = H.w.mul(mix(float(0.3).mul(swell), float(0.85).mul(open), ball));
        const out = mix(O.y.mul(width), H.w.mul(O.y.mul(0.35).add(0.7)), ring).mul(sin(q.mul(0.7).add(O.z)).mul(0.1).add(1));
        const at = centre.add(vec3(cos(a).mul(out), sin(q.mul(1.3).add(O.z.mul(3))).mul(0.18), sin(a).mul(out)));
        const dx = at.x.sub(U.x), dz = at.z.sub(U.z), side = dx.mul(U.hz).sub(dz.mul(U.hx)), along = dx.mul(U.hx).add(dz.mul(U.hz));
        const part = smoothstep(18, 0, side.abs()).mul(smoothstep(70, 10, along.abs())).mul(U.mind).mul(side.sign()).mul(17);
        return at.add(vec3(U.hz.mul(part), 0, U.hx.mul(part).negate()));
    };
    const at = place(t), on = place(t.add(0.08)), hx = on.x.sub(at.x), hz = on.z.sub(at.z);
    const h = hx.atan(hz), wag = sin(t.mul(9).add(O.z.mul(7))).mul(smoothstep(0.1, -0.5, p.z)).mul(0.11);
    const m = lit();
    m.positionNode = turned(vec3(p.x.add(wag), p.y, p.z).mul(O.w), h).add(vec3(at.x, at.y.min(-0.25), at.z));
    m.normalNode = viewDir(vec3(0, 1, 0));
    // (a glint: each fish turns its side to the sun for a moment, in waves that cross the shoal)
    const flash = smoothstep(0.86, 1, sin(t.mul(2.4).add(O.z.mul(11)).sub(at.x.add(at.z).mul(0.12))));
    m.colorNode = vec4(mix(varying(C), vec3(1.0, 1.02, 1.05), varying(flash)), float(1));
    m.emissiveNode = varying(C).mul(0.05).add(vec3(0.75, 0.8, 0.85).mul(varying(flash)));
    return m;
}

// ----- a shoal's body -----
// one thin dark ribbon under the fish, along the same way: a third to two fifths dark, its edge sharp. aHome and aHow as
// the fish; the ribbon's x runs along it (-0.5 to 0.5), its z across
function bodyMaterial() {
    const H = attribute("aHome", "vec4"), W = attribute("aHow", "vec4"), p = attribute("position", "vec3");
    const t = U.t, seed = fract(H.x.mul(0.137).add(H.z.mul(0.093))).mul(6.283), ring = W.y, ball = W.z, still = max(ring, ball), w1 = float(2.2).div(H.w.mul(1.6)), w2 = w1.mul(0.71);
    const u = p.x.add(0.5), v = p.z.mul(2);
    const centre = q => vec3(H.x.add(sin(q.mul(w1).add(seed)).mul(H.w).mul(1.6)), H.y.sub(0.2), H.z.add(sin(q.mul(w2).add(seed.mul(1.7))).mul(H.w).mul(1.6)));
    const q = t.sub(u.mul(H.w).mul(0.9)), c = centre(q), on = centre(q.add(0.1)), dx = on.x.sub(c.x), dz = on.z.sub(c.z), l = max(length(vec3(dx, 0, dz)), 0.0001);
    const swell = sin(u.mul(7).add(q.mul(0.5)).add(seed)).mul(0.6).add(1).mul(float(1.15).sub(u.sub(0.35).abs().mul(1.4))).max(0.08);
    const half = H.w.mul(0.17).mul(swell).mul(smoothstep(0, 0.12, u)).mul(smoothstep(1, 0.8, u));
    const long = c.add(vec3(dz.div(l).negate().mul(half).mul(v), 0, dx.div(l).mul(half).mul(v)));
    // (round sharks a band, a ball a round)
    const turn = u.mul(6.2832), rr = mix(H.w.mul(0.55).mul(v.add(1).mul(0.5)), H.w.mul(v.mul(0.14).add(0.9)), ring);
    const round = vec3(H.x.add(cos(turn).mul(rr)), H.y.sub(0.2), H.z.add(sin(turn).mul(rr)));
    const at = mix(long, round, still);
    const ax = at.x.sub(U.x), az = at.z.sub(U.z), side = ax.mul(U.hz).sub(az.mul(U.hx)), along = ax.mul(U.hx).add(az.mul(U.hz));
    const gone = smoothstep(14, 5, side.abs()).mul(smoothstep(70, 10, along.abs())).mul(U.mind);
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true });
    m.positionNode = vec3(at.x, at.y.min(-0.4), at.z);
    m.colorNode = vec4(0.006, 0.03, 0.05, varying(smoothstep(1, 0.8, v.abs()).mul(gone.oneMinus())).mul(0.37));
    return under(m);
}

// (far off: one triangle)
const farFish = () => bare([[[0, 0, 0.5], [-0.2, 0, -0.45], [0.2, 0, -0.45], [1, 1, 1]]]);

// ----- the large ones -----
// aPath: the path's middle and radius; aOwn: angle on it, speed (rad/s, signed), depth, size; aOff: place in its group
// (across, along), phase, kind's manner (1: turtles dive, 0: glide off)
function largeMaterial(shadow = false) {
    const K = attribute("aKind", "vec3"), P = attribute("aPath", "vec4"), O = attribute("aOwn", "vec4"), F = attribute("aOff", "vec4"), p0 = attribute("position", "vec3");
    const flex = shadow ? vec3(0) : attribute("aFlex", "vec3"), n0 = shadow ? vec3(0, 1, 0) : attribute("normal", "vec3");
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
        const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true });
        const q = turned(vec3(p0.x.mul(K.y), 0, p0.z.mul(K.z)).mul(O.w), h);
        m.positionNode = vec3(q.x.add(x).add(2.5), O.z.add(0.2), q.z.add(z).add(1.6));
        m.colorNode = vec4(0.01, 0.05, 0.08, 0.42);
        return under(m);
    }
    const m = lit();
    // (only the corners of its own shape)
    m.positionNode = turned(p.mul(O.w).mul(step(abs(attribute("aShape", "float").sub(K.x)), 0.5)), h).add(vec3(x, y, z));
    m.normalNode = varying(viewDir(turned(normalize(n0), h)));
    m.colorNode = vec4(varying(attribute("aCol", "vec3")), float(1));
    return m;
}
// the large ones in some ten triangles each: from a passenger's height they are a shape, a colour and a beat
// (kinds "long 2" reach from z = -1 to 1, the turtle half that; wings and flippers beat at their tips)
const tri = (a, b, c, colour, beat) => [a, b, c, colour, beat];
// a diamond body with a raised middle: nose, the widest at (w, z), tail
const body = (nose, w, z, tail, high, colour, beat = 0) => [-1, 1].flatMap(s => [
    tri([0, high, z], [0, 0, nose], [s * w, 0, z], colour, [0, 0, beat]), tri([0, high, z], [s * w, 0, z], [0, 0, tail], colour, [0, beat, 0])]);
const fork = (from, to, w, colour) => [-1, 1].map(s => tri([0, 0, from], [s * w, 0, to], [0, 0, to * 0.85], colour));
const fins = (w, z, out, colour, beat = 0) => [-1, 1].map(s => tri([s * w * 0.6, 0, z + 0.12], [s * out, 0, z - 0.14], [s * w * 0.6, 0, z - 0.06], colour, [0, beat, 0]));
const DARK = [0.012, 0.018, 0.028], PALE = [0.34, 0.37, 0.39], SHARK = [0.075, 0.09, 0.1], SKIN = [0.19, 0.15, 0.11];
const LOW = {
    manta: () => [...body(0.45, 1, -0.05, -0.42, 0.12, DARK, 0.36), ...[-1, 1].map(s => tri([s * 0.1, 0.13, 0.15], [s * 0.45, 0.07, 0.05], [s * 0.12, 0.13, -0.02], PALE)), tri([-0.02, 0, -0.4], [0.02, 0, -0.4], [0, 0, -1.1], DARK)],
    ray: () => [...body(0.45, 1, -0.12, -0.28, 0.12, [0.05, 0.045, 0.075], 0.5), tri([-0.02, 0, -0.27], [0.02, 0, -0.27], [0, 0, -1.8], DARK), ...[-1, 1].map(s => tri([s * 0.2, 0.1, 0.05], [s * 0.34, 0.08, -0.02], [s * 0.22, 0.1, -0.1], PALE))],
    turtle: () => [...body(0.32, 0.26, 0, -0.34, 0.12, [0.07, 0.1, 0.035]), tri([-0.07, 0.03, 0.28], [0, 0.03, 0.52], [0.07, 0.03, 0.28], [0.17, 0.15, 0.08]), ...[-1, 1].map(s => tri([s * 0.15, 0.02, 0.22], [s * 0.6, 0, 0.02], [s * 0.2, 0.02, 0.06], [0.1, 0.11, 0.05], [0, 0.3, 0]))],
    shark: () => [...body(1, 0.17, 0.2, -0.65, 0.14, SHARK), ...fork(-0.6, -1.05, 0.22, SHARK), ...fins(0.17, 0.2, 0.55, SHARK)],
    hammerhead: () => [...body(0.9, 0.15, 0.2, -0.65, 0.14, SHARK), ...fork(-0.6, -1.05, 0.22, SHARK), ...fins(0.15, 0.2, 0.45, SHARK), tri([-0.34, 0.02, 0.9], [0.34, 0.02, 0.9], [0, 0.02, 0.76], SHARK)],
    whaleshark: () => [...body(1, 0.22, 0.45, -0.65, 0.12, [0.05, 0.08, 0.13]), ...fork(-0.6, -1.05, 0.26, [0.05, 0.08, 0.13]), ...fins(0.22, 0.3, 0.55, [0.05, 0.08, 0.13]),
        ...[0.55, 0.2, -0.15, -0.4].map((z, i) => tri([(i & 1 ? 0.07 : -0.07), 0.14, z], [(i & 1 ? 0.12 : -0.02), 0.14, z - 0.04], [(i & 1 ? 0.06 : -0.08), 0.14, z - 0.08], PALE))],
    dugong: () => [...body(1.05, 0.36, 0.1, -0.95, 0.22, SKIN), ...fork(-0.9, -1.25, 0.34, SKIN), ...fins(0.34, 0.45, 0.6, SKIN)],
};

// ----- the bed's bright things, the sand they puff up and the fish that jump -----
function swayMaterial(sway) {
    const m = lit(), p = attribute("position", "vec3"), A = attribute("aAt", "vec4");
    const w = sin(U.t.mul(1.4).add(A.x.mul(0.7)).add(A.z.mul(0.9)).add(p.y.mul(2))).mul(p.y.max(0)).mul(sway);
    const K = attribute("aKind", "vec2"), own = step(abs(attribute("aShape", "float").sub(K.x)), 0.5);
    m.positionNode = turned(p.add(vec3(w.mul(K.y), 0, w.mul(K.y).mul(0.6))).mul(A.w).mul(own), attribute("aTurn", "float")).add(A.xyz);
    m.colorNode = vec4(varying(attribute("aTint", "vec3")), float(1));
    return m;
}
// (a handful of triangles each: they are a spot of colour)
const WHITE = [1, 1, 1];
const anemoneShape = () => bare([0, 1, 2, 3, 4, 5, 6].map(i => { const a = i * 2.4, c = Math.cos(a), s = Math.sin(a); return tri([-s * 0.09, 0, c * 0.09], [c * 0.34, 0.45 + (i % 3) * 0.1, s * 0.34], [s * 0.09, 0, -c * 0.09], WHITE); }));
const starShape = () => bare([0, 1, 2, 3, 4].map(i => { const a = i / 5 * 6.283, tip = [Math.sin(a) * 0.55, 0.05, Math.cos(a) * 0.55]; return tri([Math.sin(a + 0.63) * 0.18, 0.12, Math.cos(a + 0.63) * 0.18], tip, [Math.sin(a - 0.63) * 0.18, 0.12, Math.cos(a - 0.63) * 0.18], WHITE); }));
const clamShape = () => bare([-1, 1].flatMap(s => [0, 1, 2].map(i => tri([0, 0, 0], [-0.6 + i * 0.4, 0.3 + (i === 1 ? 0.08 : 0), s * 0.3], [-0.2 + i * 0.4, 0.3 + (i === 0 ? 0.08 : 0), s * 0.3], WHITE))));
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
function sandMaterial() {
    const A = attribute("aAt", "vec4"), p = attribute("position", "vec3");
    const pulse = fract(U.t.mul(0.11).add(A.x.mul(0.017)));
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
    m.positionNode = p.mul(A.w.mul(pulse.mul(1.2).add(0.5))).add(A.xyz);
    const foam = varying(step(0, A.y));
    m.colorNode = vec4(mix(vec3(0.78, 0.72, 0.55), vec3(0.95, 0.98, 1), foam), varying(length(vec3(p.x, 0, p.z)).oneMinus().clamp(0, 1).mul(pulse.oneMinus())).mul(0.7));
    return under(m);
}

// ----- one lagoon: made a little at a time, then shown and moved -----
const shapes = {};
const shapeOf = kind => shapes[kind] || (shapes[kind] = bare(LOW[kind]()));
export function lagoonView(L) {
    const low = !!tierOf({ high: false, balanced: true }, "reef");
    const sea = lagoon(L, { low }), group = new THREE.Group(); group.name = "lagoon life"; group.visible = false;
    group.position.set(L.X, 0, L.Z); scene.add(group);
    // the squares made, by "s|w,i,j" and "m<i>": { x, z, size, parts }
    const cells = new Map(), SIZE = { s: LAGOON.cell, w: LAGOON.wide }, REACH = { s: LAGOON.far.shoals, w: LAGOON.far.large };
    let mats = null, fish = null, speck = null, disc = null, work = null, bedShape = null, largeShape = null, flat = null;
    function ready() {
        if (mats) return;
        mats = { body: bodyMaterial(), fish: fishMaterial(), large: largeMaterial(), shade: largeMaterial(true), jump: jumperMaterial(), disc: sandMaterial(), sway: swayMaterial(0.22) };
        bedShape = combine(BEDS.map(k => BED[k].shape()), ["position", "normal"]);
        largeShape = combine(LARGE.map(k => shapeOf(k)), ["position", "normal", "aCol", "aFlex"]);
        flat = new THREE.BufferGeometry(); flat.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 1, -1, 0, 0, 0, 0, -1, 0, 0, 1, 0, 0, -1, 1, 0, 0], 3));
        fish = fishShape(); speck = farFish();
        fish.setAttribute("normal", new THREE.Float32BufferAttribute(new Float32Array(fish.attributes.position.count * 3).map((_, i) => i % 3 === 1 ? 1 : 0), 3));
        disc = new THREE.CircleGeometry(1, 12).rotateX(-Math.PI / 2);
    }
    // one draw a kind, made when the first of it comes
    const most = LAGOON.most;
    function make(name) {
        if (name === "fish") return makePool(group, speck, mats.fish, [["aHome", 4], ["aOwn", 4], ["aHow", 4], ["aCol", 3]], most.fish);
        if (name === "fishNear") return makePool(group, fish, mats.fish, [["aHome", 4], ["aOwn", 4], ["aHow", 4], ["aCol", 3]], most.near);
        if (name === "body") return makePool(group, new THREE.PlaneGeometry(1, 1, 14, 1).rotateX(-Math.PI / 2), mats.body, [["aHome", 4], ["aHow", 4]], most.body, { order: -1 });
        if (name === "jump") return makePool(group, fish, mats.jump, [["aJump", 4], ["aOwn", 2]], most.jump);
        if (name === "bed") return makePool(group, bedShape, mats.sway, [["aAt", 4], ["aTurn", 1], ["aTint", 3], ["aKind", 2]], most.bed);
        if (name === "large") return makePool(group, largeShape, mats.large, [["aPath", 4], ["aOwn", 4], ["aOff", 4], ["aKind", 3]], most.large);
        if (name === "shade") return makePool(group, flat, mats.shade, [["aPath", 4], ["aOwn", 4], ["aOff", 4], ["aKind", 3]], most.large, { order: -1 });
        return makePool(group, disc, mats.disc, [["aAt", 4]], most.disc, { order: -1 });
    }
    const view = makePools(make), look = new THREE.Vector3();
    let warming = null;
    const part = (cell, pool, far, n, data, near) => cell.parts.push({ pool, far, n, data, near });
    const by = (list, key) => { const out = new Map(); for (const q of list) (out.get(q[key]) || out.set(q[key], []).get(q[key])).push(q); return out; };
    function* small(cell, i, j, given) {
        const what = given || (yield* sea.small(i, j)), r = rng(L.seed + i * 31 + j * 977);
        const n = what.shoals.reduce((s, q) => s + q.n, 0);
        if (n) {
            const home = new Float32Array(n * 4), own = new Float32Array(n * 4), how = new Float32Array(n * 4), col = new Float32Array(n * 3);
            let at = 0;
            for (const q of what.shoals) {
                const K = SHOALS[q.kind], colours = K.colours.map(lin);
                for (let f = 0; f < q.n; f++, at++) {
                    const c = colours[(r() * colours.length) | 0];
                    home.set([q.x, q.y, q.z, q.r], at * 4);
                    own.set([q.a + r() * 6.283, Math.sqrt(r() * 0.93 + 0.07), r() * 6.283, q.size * (0.75 + r() * 0.5)], at * 4);
                    how.set([q.spin, q.ring || 0, K.ball || 0, 0], at * 4);
                    col.set([c.r, c.g, c.b], at * 3);
                }
                yield;
            }
            part(cell, "fish", LAGOON.far.shoals, n, [home, own, how, col], [LAGOON.far.near, "fishNear"]);
            const b = what.shoals.length, bh = new Float32Array(b * 4), bw = new Float32Array(b * 4);
            what.shoals.forEach((q, k) => { bh.set([q.x, q.y, q.z, q.r], k * 4); bw.set([q.spin, q.ring || 0, SHOALS[q.kind].ball || 0, 0], k * 4); });
            part(cell, "body", LAGOON.far.shoals, b, [bh, bw]);
        }
        const j2 = what.jumpers.length;
        if (j2) part(cell, "jump", LAGOON.far.shoals, j2, [new Float32Array(what.jumpers.flatMap(q => [q.x, q.ph, q.z, q.period])), new Float32Array(what.jumpers.flatMap(q => [q.hd, 0.9]))]);
        for (const [kind, list] of by(what.bed, "what")) {
            const B = BED[kind], m = list.length, at = new Float32Array(m * 4), turn = new Float32Array(m), tint = new Float32Array(m * 3);
            list.forEach((q, k) => { at.set([q.x, q.y - 0.05, q.z, q.s * B.size], k * 4); turn[k] = q.turn; const c = lin(B.colours[q.k]); tint.set([c.r, c.g, c.b], k * 3); });
            const which = new Float32Array(m * 2); for (let k = 0; k < m; k++) which.set([BEDS.indexOf(kind), B.sway ? 1 : 0], k * 2);
            part(cell, "bed", LAGOON.far.bed, m, [at, turn, tint, which]);
            yield;
        }
    }
    function* wide(cell, i, j, given) {
        const what = given || (yield* sea.wide(i, j)), r = rng(L.seed + i * 53 + j * 613), sand = [];
        for (const [kind, list] of by(what.groups, "kind")) {
            const n = list.reduce((s, q) => s + q.n, 0), path = new Float32Array(n * 4), own = new Float32Array(n * 4), off = new Float32Array(n * 4);
            let at = 0;
            for (const g of list) {
                const y = Math.max(g.bed + (kind === "dugong" ? 0.8 : 1.0), kind === "hammerhead" ? -4.5 : kind === "dugong" ? -5 : -2.2);
                for (let m = 0; m < g.n; m++, at++) {
                    // across and along the way, by how they keep together
                    const form = g.form || (kind === "manta" ? "line" : "loose"), k = (m + 1) >> 1;
                    let across = 0, along = 0, turn = 0, round = g.path;
                    if (form === "line") { across = (r() - 0.5) * 3; along = -m * (g.size * 2.4 + r() * 4); }
                    else if (form === "wedge") { across = (m & 1 ? 1 : -1) * k * g.size * 1.9 + (r() - 0.5); along = -k * g.size * 1.7 - r() * 1.5; }
                    else if (form === "close") { const q = Math.sqrt(r()) * g.spread, b = r() * 6.283; across = Math.cos(b) * q; along = Math.sin(b) * q; }
                    else if (form === "ring") { turn = m / g.n * 6.283; across = (r() - 0.5) * 6; }
                    else if (m) { across = (r() - 0.5) * (6 + g.n); along = (r() - 0.5) * (6 + g.n); if (g.together) { turn = r() * 6.283; round = g.path * (0.35 + r() * 0.8); } }
                    path.set([g.x, Math.min(y, -0.45) - r() * 0.3, g.z, round], at * 4);
                    own.set([g.a + turn, g.speed / Math.max(8, g.path), g.bed, g.size * (0.85 + r() * 0.3)], at * 4);
                    off.set([across, along, r() * 6.283, kind === "turtle" ? 1 : 0], at * 4);
                    if (kind === "dugong") sand.push([g.x + Math.cos(g.a) * g.path + across, g.bed + 0.25, g.z + Math.sin(g.a) * g.path + along, 4 + r() * 3]);
                }
            }
            const which = new Float32Array(n * 3); for (let k = 0; k < n; k++) which.set([LARGE.indexOf(kind), ...SHADE[kind]], k * 3);
            part(cell, "large", LAGOON.far.large, n, [path, own, off, which]);
            part(cell, "shade", LAGOON.far.large, n, [path, own, off, which]);
            yield;
        }
        if (sand.length) part(cell, "disc", LAGOON.far.shoals, sand.length, [new Float32Array(sand.flat())]);
    }
    // the meetings, set out by name (data/lagoon.js): each a square of its own
    const meetings = (MEETINGS[L.key] || []).map((M, i) => {
        const bed = L.ground(M.at[0], M.at[1]), r = rng(L.seed + 991 + i);
        const shoals = (M.shoals || []).map(q => ({ ...q, x: M.at[0], z: M.at[1], y: Math.min(-0.5, Math.max(bed + 0.6, -1.4)), spin: SHOALS[q.kind].spin, a: r() * 6.283 }));
        const groups = (M.groups || []).map(g => ({ ...g, x: M.at[0], z: M.at[1], bed, a: i * 1.7 }));
        const jumpers = Array.from({ length: M.jumpers || 0 }, () => { const a = r() * 6.283, d = Math.sqrt(r()) * 20; return { x: M.at[0] + Math.cos(a) * d, z: M.at[1] + Math.sin(a) * d, ph: r(), period: 2 + r() * 2.5, hd: r() * 6.283 }; });
        return { x: M.at[0], z: M.at[1], shoals, groups, jumpers };
    });
    function* meeting(cell, i) {
        const M = meetings[i];
        yield* small(cell, i, 7, { shoals: M.shoals, jumpers: M.jumpers, bed: [] });
        yield* wide(cell, i, 7, { groups: M.groups });
        if (M.jumpers.length) part(cell, "disc", LAGOON.far.shoals, M.jumpers.length, [new Float32Array(M.jumpers.flatMap(q => [q.x, 0.06, q.z, 1.5]))]);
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
        group, cells, pools: view.pools,
        // cam: the eye in the frame the game is in
        frame(cam, on = true) {
            const craft = st.pos, t = performance.now() / 1000, ex = cam.x - L.X, ez = cam.z - L.Z;
            group.visible = on;
            if (!on) return;
            ready();
            // (made while the aircraft stands: every kind drawn once, of no size, for a few frames)
            if (warming === null) { warming = st.parked ? 4 : 0; if (warming) view.warm(["fish", "fishNear", "body", "jump", "bed", "large", "shade", "disc"]); }
            if (warming > 0) { if (--warming === 0) view.cool(); return; }
            // (a couple of milliseconds a frame, the nearest square first: nothing waits on it)
            const till = performance.now() + 2;
            do {
                if (!work) {
                    const q = next(ex, ez); if (!q) break;
                    const m = q.k === "m" ? meetings[q.i] : null, S = m ? 300 : SIZE[q.k];
                    const cell = { x: m ? m.x : (q.i + 0.5) * S, z: m ? m.z : (q.j + 0.5) * S, size: S, parts: [] }, key = m ? "m" + q.i : q.k + q.i + "," + q.j;
                    // (its place is taken at once; its parts come when it is whole)
                    cells.set(key, { x: cell.x, z: cell.z, size: S, parts: [] });
                    work = { gen: m ? meeting(cell, q.i) : (q.k === "s" ? small : wide)(cell, q.i, q.j), cell, key };
                }
                if (work.gen.next().done) { cells.set(work.key, work.cell); work = null; }
            } while (performance.now() < till);
            U.t.value = t % 3600;
            U.x.value = craft.x - L.X; U.z.value = craft.z - L.Z;
            const v = Math.hypot(st.vel.x, st.vel.z); if (v > 1) { U.hx.value = st.vel.x / v; U.hz.value = st.vel.z / v; }
            U.mind.value = Math.max(0, Math.min(1, (LAGOON.mind.under - craft.y) / (LAGOON.mind.under * 0.5)));
            for (const [key, c] of cells) if (!(work && key === work.key) && Math.hypot(c.x - ex, c.z - ez) > (REACH[key[0]] || LAGOON.meetingReach) + c.size * 1.5) cells.delete(key);
            camera.getWorldDirection(look);
            const l = Math.hypot(look.x, look.z);
            // (looking straight down: everything round about)
            view.show(cells, ex, ez, l > 0.3 ? look.x / l : 0, l > 0.3 ? look.z / l : 0);
        },
        drop() {
            scene.remove(group); view.drop(); cells.clear();
            if (mats) for (const m of Object.values(mats)) m.dispose();
        },
    };
    return V;
}
const bedShapes = {};
const shapeCache = (what, B) => bedShapes[what] || (bedShapes[what] = B.shape());

// the large kinds (their shapes made one) and how far a kind's shadow reaches across and along, by its size
const LARGE = ["manta", "ray", "turtle", "shark", "hammerhead", "whaleshark", "dugong"], BEDS = ["anemone", "clam", "star"];
const SHADE = { manta: [1, 0.55], ray: [1, 0.5], turtle: [0.45, 0.5], shark: [0.18, 0.9], hammerhead: [0.22, 0.9], whaleshark: [0.2, 1], dugong: [0.35, 1.1] };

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
