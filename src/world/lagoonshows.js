// Stillwater's life that shows: what breaks the surface and what stands on the white sandbanks. The meetings at the
// surface are plug-ins of the director (life/encounters.js): when one is due it is set down beside the way the aircraft is
// going. The flocks on the banks are fixed to their sand and go up as one comes. Everything moves in the shader from the
// time alone; drawn only, nothing of it is flown into.
import * as THREE from "three";
import { attribute, cameraViewMatrix, cos, float, fract, length, max, mix, normalize, sin, smoothstep, step, abs, varying, vec3, vec4 } from "three/tsl";
import { uniform } from "../render/uniforms.js";
import { makeEncounters, plugMeeting } from "../life/encounters.js";
import { SHAPES } from "../life/reefshapes.js";
import { camera, scene } from "../render/graphics.js";
import { st } from "../flight/physics.js";
import { active } from "../run.js";
import { dcos, dsin, hypot, rng } from "./dmath.js";
import { combine, flat, makePool, makePools } from "./pool.js";

const TAU = 6.283185307179586;
const T = uniform(0), PX = uniform(0), PZ = uniform(0), MIND = uniform(0);
const viewDir = v => normalize(cameraViewMatrix.mul(vec4(v, 0)).xyz);
// turned about the upright so that +z looks along (sin h, cos h)
const turned = (v, h) => vec3(v.x.mul(cos(h)).add(v.z.mul(sin(h))), v.y, v.z.mul(cos(h)).sub(v.x.mul(sin(h))));

// ----- shapes: rounds and pointed cones, coloured; aFlex.x: how much a corner beats with the wings -----
function join(parts) {
    const g = new THREE.BufferGeometry();
    for (const [name, size] of [["position", 3], ["normal", 3], ["aCol", 3], ["aFlex", 3]]) {
        const data = new Float32Array(parts.reduce((n, q) => n + q.attributes[name].count, 0) * size);
        let at = 0; for (const q of parts) { data.set(q.attributes[name].array, at); at += q.attributes[name].array.length; }
        g.setAttribute(name, new THREE.BufferAttribute(data, size));
    }
    return g;
}
function part(g, colour, flap = 0) {
    const q = g.index ? g.toNonIndexed() : g; q.deleteAttribute("uv");
    const n = q.attributes.position.count, col = new Float32Array(n * 3), f = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { col.set(colour, i * 3); f[i * 3] = flap * Math.abs(q.attributes.position.getX(i)); }
    q.setAttribute("aCol", new THREE.BufferAttribute(col, 3)); q.setAttribute("aFlex", new THREE.BufferAttribute(f, 3));
    return q;
}
const ball = (rx, ry, rz, x, y, z, c, flap, seg = 7) => { const g = new THREE.SphereGeometry(1, seg, seg > 5 ? 5 : 3); g.scale(rx, ry, rz); g.translate(x, y, z); return part(g, c, flap); };
const spike = (r, h, x, y, z, c, lean = 0, roll = 0) => { const g = new THREE.ConeGeometry(r, h, 4); g.translate(0, h / 2, 0); g.rotateX(lean); g.rotateZ(roll); g.translate(x, y, z); return part(g, c); };
const WHITE = [0.85, 0.86, 0.84], BACK = [0.018, 0.032, 0.06], FLANK = [0.34, 0.42, 0.5], PINK = [0.95, 0.22, 0.3], SCARLET = [0.85, 0.03, 0.02], INK = [0.012, 0.012, 0.016], GREY = [0.07, 0.1, 0.15], DARK = [0.02, 0.03, 0.045];
// a standing wader, feet at 0, about 1.5 m tall at size 1: legs, body, a neck curving up, head and bill
// (a flock is thousands: a dozen triangles a bird, three from afar. White where the flock's tint colours it)
const W1 = [1, 1, 1];
const t3 = (a, b, c, colour = W1, beat) => [a, b, c, colour, beat];
const wings = (w, y, long, beat = 1) => [-1, 1].map(s => t3([0, y, 0.12], [s * w, y, -0.06], [0, y, -long], W1, [0, beat * w, 0]));
// a standing wader, feet at 0, about 1.5 m tall at size 1: body, legs, neck, head and bill
const wader = () => flat([
    ...[-1, 1].flatMap(s => [t3([0, 1.02, 0], [s * 0.2, 0.85, 0], [0, 0.85, 0.42]), t3([0, 1.02, 0], [0, 0.85, -0.45], [s * 0.2, 0.85, 0])]),
    ...[-1, 1].map(s => t3([s * 0.11, 0.85, 0], [s * 0.06, 0, 0.02], [s * 0.06, 0.85, 0])),
    t3([-0.06, 0.92, 0.3], [0, 1.55, 0.62], [0.06, 0.92, 0.3]), t3([0, 0.92, 0.24], [0, 1.55, 0.62], [0, 0.92, 0.38]),
    t3([-0.09, 1.55, 0.6], [0, 1.66, 0.62], [0.09, 1.55, 0.6]), t3([0, 1.62, 0.66], [0, 1.45, 0.92], [0, 1.53, 0.64], INK),
    ...wings(1, 0.93, 0.25),
]);
const waderFar = () => flat([t3([-0.28, 0.85, -0.3], [0, 0.95, 0.45], [0.28, 0.85, -0.3]), t3([-0.09, 0.9, 0.25], [0, 1.65, 0.6], [0.09, 0.9, 0.25])]);
const tern = () => flat([...[-1, 1].flatMap(s => [t3([0, 0.34, 0], [s * 0.11, 0.22, 0], [0, 0.22, 0.3]), t3([0, 0.34, 0], [0, 0.22, -0.3], [s * 0.11, 0.22, 0])]), t3([-0.07, 0.3, 0.2], [0, 0.4, 0.34], [0.07, 0.3, 0.2], INK), ...wings(1.05, 0.27, 0.15)]);
const speck = () => flat([t3([-0.25, 0.2, -0.3], [0, 0.32, 0.4], [0.25, 0.2, -0.3])]);
// seals, turtles hauled out and crabs: three shapes as one
const mound = (rx, h, rz) => [-1, 1].flatMap(s => [t3([0, h, 0], [s * rx, 0.04, 0], [0, 0.04, rz]), t3([0, h, 0], [0, 0.04, -rz], [s * rx, 0.04, 0])]);
const lying = () => combine([
    flat([...mound(0.32, 0.5, 0.85), t3([-0.14, 0.3, 0.75], [0, 0.66, 0.9], [0.14, 0.3, 0.75]), t3([-0.3, 0.08, -1.1], [0, 0.1, -0.75], [0.3, 0.08, -1.1])]),
    flat([...mound(0.55, 0.55, 0.7), t3([-0.12, 0.2, 0.65], [0, 0.3, 1.0], [0.12, 0.2, 0.65]), ...[-1, 1].map(s => t3([s * 0.4, 0.06, 0.45], [s * 1.0, 0.04, 0.2], [s * 0.45, 0.06, 0.15]))]),
    flat([t3([-0.18, 0.06, 0], [0, 0.12, 0.12], [0.18, 0.06, 0]), t3([-0.18, 0.06, 0], [0.18, 0.06, 0], [0, 0.08, -0.12])]),
], ["position", "normal", "aCol", "aFlex"]);
const reefShape = kind => () => { const g = SHAPES[kind](true); return g.index ? g.toNonIndexed() : g; };
const MAKE = {
    wader, waderFar, tern, speck, ground: lying,
    // (dark back, light flank, white belly, the beak, the hooked fin and the flukes: about 3 long at size 1)
    dolphin: () => join([
        ball(0.3, 0.27, 1.05, 0, 0.07, 0, BACK), ball(0.36, 0.2, 0.88, 0, -0.07, 0.05, FLANK), ball(0.26, 0.15, 0.72, 0, -0.17, 0.14, WHITE),
        ball(0.09, 0.075, 0.34, 0, -0.02, 1.2, BACK), spike(0.17, 0.52, 0, 0.26, -0.1, BACK, -0.75), ball(0.13, 0.11, 0.55, 0, 0.02, -1.05, BACK),
        ball(0.55, 0.035, 0.17, 0, 0.02, -1.55, BACK), ball(0.72, 0.035, 0.12, 0, -0.1, 0.3, BACK),
    ]),
    fin: () => join([spike(0.28, 1.1, 0, -0.1, 0, DARK, -0.45)]),
    drop: () => { const g = new THREE.TetrahedronGeometry(0.6); return part(g, WHITE); },
    fish: () => join([ball(0.12, 0.1, 0.5, 0, 0, 0, [0.5, 0.62, 0.75]), spike(0.14, 0.3, 0, 0, -0.45, [0.3, 0.42, 0.6], -1.57)]),
    seabird: () => join([ball(0.16, 0.14, 0.42, 0, 0, 0, WHITE), ball(0.85, 0.03, 0.17, -0.8, 0, -0.02, WHITE, 1), ball(0.85, 0.03, 0.17, 0.8, 0, -0.02, WHITE, 1), spike(0.06, 0.28, 0, 0, 0.36, [0.9, 0.6, 0.05], 1.57)]),
    manta: reefShape("manta"), whaleshark: reefShape("whaleshark"),
    disc: () => new THREE.CircleGeometry(1, 14).rotateX(-Math.PI / 2),
};
const made = {};
const shape = kind => made[kind] || (made[kind] = MAKE[kind]());
function instanced(kind, attrs, n) {
    const src = shape(kind), g = new THREE.InstancedBufferGeometry();
    for (const k in src.attributes) g.setAttribute(k, src.attributes[k].clone()); if (src.index) g.setIndex(src.index.clone());
    for (const [name, size, data] of attrs) g.setAttribute(name, new THREE.InstancedBufferAttribute(data, size));
    g.instanceCount = n; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5); return g;
}

// ----- how they move. S: a stage, { x, z, h, t0, v, end, race, turn }: where it is set down, which way it heads, when, how
// fast it runs (those that race the aircraft: at its own pace for `race` seconds, then they turn off (turn: to which side)
// and fall behind), and after how long its water gives out
const OWN = 12;
const stage = () => ({ x: uniform(0), z: uniform(0), h: uniform(0), t0: uniform(0), v: uniform(0), end: uniform(1e6), race: uniform(10), turn: uniform(0), grow: uniform(1) });
// how far a stage has run at `age` seconds: never backwards, so that nothing goes tail first
const run = (S, age) => S.v.mul(age.min(S.race)).add(S.v.min(OWN).mul(age.sub(S.race).max(0)));
// a place (across, along) of the stage as it stood at `age`
const local = (S, at, age = T.sub(S.t0)) => turned(vec3(at.x, 0, at.y), S.h).add(vec3(S.x, 0, S.z)).add(turned(vec3(S.turn.mul(age.sub(S.race).max(0)).mul(8), 0, run(S, age)), S.h));
const there = S => smoothstep(0, 0.4, S.end.sub(T.sub(S.t0)));
// which way they head at `age`: off to the side as they turn away
const heading = (S, age) => S.h.add(S.turn.mul(smoothstep(S.race, S.race.add(1.2), age)).mul(0.6));
// the last leap before they turn off is a high one
const higher = (S, age) => smoothstep(S.race.sub(2.2), S.race.sub(1.8), age).mul(smoothstep(S.race.add(0.8), S.race.add(0.4), age)).mul(0.6).add(1);

const lit = (colour, pos, normal) => { const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.55, metalness: 0, side: THREE.DoubleSide }); m.positionNode = pos; m.normalNode = varying(viewDir(normal)); m.colorNode = vec4(colour, float(1)); m.emissiveNode = colour.mul(0.06); return m; };
const COL = () => varying(attribute("aCol", "vec3"));

// leaping, again and again. aA: place (across, along), delay, period (s); aB: how far a leap goes (along), how high, size,
// how it lies to the stage's way (rad). air: how long one is out; bank: the most it leans over (rad); steep: the most its
// nose points up or down; bend: how the back arches; grow: drawn larger where it is set down far off (S.grow)
function leapMaterial(S, air, { bank = 0, steep = 1.3, bend = 0, grow = false } = {}) {
    const A = attribute("aA", "vec4"), B = attribute("aB", "vec4"), p0 = attribute("position", "vec3"), n = attribute("normal", "vec3");
    const age = T.sub(S.t0), s = fract(age.sub(A.z).div(A.w)).mul(A.w), u = s.div(air).min(1), up = smoothstep(air, air - 0.05, s);
    const high = B.y.mul(higher(S, age));
    const pitch = high.mul(4).mul(u.mul(-2).add(1)).atan(B.x.max(1)).clamp(-steep, steep).negate(), spin = sin(u.mul(3.1416)).mul(bank);
    const rz = v => vec3(v.x.mul(cos(spin)).sub(v.y.mul(sin(spin))), v.x.mul(sin(spin)).add(v.y.mul(cos(spin))), v.z);
    const rx = v => vec3(v.x, v.y.mul(cos(pitch)).sub(v.z.mul(sin(pitch))), v.y.mul(sin(pitch)).add(v.z.mul(cos(pitch))));
    const h = heading(S, age).add(B.w), turn = v => turned(rx(rz(v)), h);
    const p = vec3(p0.x, p0.y.sub(p0.z.mul(p0.z).mul(bend)).add(bend * 0.4), p0.z);
    const middle = local(S, A.xy).add(turned(vec3(0, 0, u.sub(0.5).mul(B.x)), h)).add(vec3(0, u.mul(u.oneMinus()).mul(4).mul(high).sub(0.2).sub(up.oneMinus().mul(6)), 0));
    const size = grow ? B.z.mul(S.grow) : B.z;
    return lit(COL(), turn(p.mul(size).mul(up).mul(there(S))).add(middle), turn(n));
}
// the spray where they leave and where they strike. aA: as the leaper's; aB: velocity (across, up, along), size; aC: when
// in the period, where along the leap (-0.5 leaving, 0.5 striking), how far the leap goes, its heading
function splashMaterial(S) {
    const A = attribute("aA", "vec4"), B = attribute("aB", "vec4"), C = attribute("aC", "vec4"), p = attribute("position", "vec3");
    const s = fract(T.sub(S.t0).sub(A.z).sub(C.x).div(A.w)).mul(A.w), on = smoothstep(1.3, 1.2, s).mul(there(S)), h = S.h.add(C.w);
    const at = local(S, A.xy, T.sub(S.t0).sub(s)).add(turned(vec3(0, 0, C.y.mul(C.z)), h));
    const pos = p.mul(B.w.mul(s.mul(-0.55).add(1)).mul(on)).add(at).add(vec3(B.x.mul(s), B.y.mul(s).sub(s.mul(s).mul(4.9)).max(0.05), B.z.mul(s)));
    const m = new THREE.MeshBasicNodeMaterial(); m.positionNode = pos; m.colorNode = vec4(0.97, 0.99, 1, 1); return m;
}
// rings of foam that spread and fade. aA: place, delay, period; aB: size, when, where along, how far
function foamMaterial(S) {
    const A = attribute("aA", "vec4"), B = attribute("aB", "vec4"), p = attribute("position", "vec3");
    const s = fract(T.sub(S.t0).sub(A.z).sub(B.y).div(A.w)).mul(A.w), k = s.div(1.8).min(1);
    const at = local(S, A.xy, T.sub(S.t0).sub(s)).add(turned(vec3(0, 0, B.z.mul(B.w)), S.h));
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, forceSinglePass: true });
    m.positionNode = p.mul(B.x.mul(k.mul(1.3).add(0.35))).add(at).add(vec3(0, 0.12, 0));
    // (a ring: clear in its middle)
    const d = varying(length(vec3(p.x, 0, p.z)));
    m.colorNode = vec4(0.96, 0.99, 1, smoothstep(1, 0.55, d).mul(smoothstep(0, 0.7, d).mul(0.6).add(0.4)).mul(k.oneMinus()).mul(0.7).mul(there(S)));
    return m;
}
// the wake a swimmer leaves: flecks where it was a moment ago, strewn unevenly, spreading and dying away behind. aA: the
// swimmer's place; aB: how long ago (s), size, how far to one side, strength
function wakeMaterial(S) {
    const A = attribute("aA", "vec4"), B = attribute("aB", "vec4"), p = attribute("position", "vec3");
    const at = local(S, A.xy, T.sub(S.t0).sub(B.x).max(0)).add(turned(vec3(B.z.mul(B.x.mul(3).add(0.3)), 0, 0), S.h));
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, forceSinglePass: true });
    m.positionNode = p.mul(B.y.mul(B.x.mul(1.8).add(0.7))).add(at).add(vec3(0, 0.1, 0));
    m.colorNode = vec4(0.95, 0.99, 1, varying(length(vec3(p.x, 0, p.z)).oneMinus().clamp(0, 1)).mul(varying(B.w.mul(B.x.mul(-1.2).add(1).max(0)))).mul(there(S)));
    return m;
}
// going round. aA: angle, speed (rad/s), radius, height; aB: size, how deep it dips (birds that plunge), how often (s), phase
function roundMaterial(S) {
    const A = attribute("aA", "vec4"), B = attribute("aB", "vec4"), p = attribute("position", "vec3"), n = attribute("normal", "vec3"), F = attribute("aFlex", "vec3");
    const a = A.x.add(T.mul(A.y)), dir = A.y.sign(), c = cos(a), s = sin(a);
    const u = fract(T.div(B.z).add(B.w)), dive = smoothstep(0.62, 0.8, u).sub(smoothstep(0.84, 1.0, u));
    const h = s.negate().mul(dir).atan(c.mul(dir));
    const beat = sin(T.mul(9).add(B.w.mul(20))).mul(F.x).mul(0.55).mul(dive.oneMinus());
    const tip = dive.mul(1.2), q = p.add(vec3(0, beat, 0));
    const tipped = vec3(q.x.mul(dive.mul(-0.7).add(1)), q.y.mul(cos(tip)).sub(q.z.mul(sin(tip))), q.y.mul(sin(tip)).add(q.z.mul(cos(tip))));
    const at = vec3(S.x.add(c.mul(A.z)), A.w.sub(dive.mul(B.y)), S.z.add(s.mul(A.z)));
    return lit(COL(), turned(tipped.mul(B.x), h).add(at), turned(n, h));
}
// terns that plunge one after another: round at 15 m over a spot of their own, down with wings drawn in, and up again.
// aA: the spot (across, along), delay, period; aB: size, height, phase, how wide they circle
const PLUNGE = 0.72, HIT = 0.84;
function plungeMaterial(S) {
    const A = attribute("aA", "vec4"), B = attribute("aB", "vec4"), p = attribute("position", "vec3"), n = attribute("normal", "vec3"), F = attribute("aFlex", "vec3");
    const u = fract(T.sub(S.t0).sub(A.z).div(A.w)), down = smoothstep(PLUNGE, HIT, u).sub(smoothstep(HIT + 0.03, 1, u)), dive = smoothstep(PLUNGE - 0.03, PLUNGE + 0.02, u).sub(smoothstep(HIT, HIT + 0.02, u));
    const a = B.z.add(T.mul(0.7)), round = B.w.mul(down.oneMinus());
    const at = local(S, A.xy).add(vec3(cos(a).mul(round), B.y.mul(down.mul(down).oneMinus()), sin(a).mul(round)));
    const beat = sin(T.mul(10).add(B.z)).mul(F.x).mul(0.6).mul(dive.oneMinus());
    const tip = dive.mul(1.35), q = p.add(vec3(0, beat, 0));
    const tipped = vec3(q.x.mul(dive.mul(-0.75).add(1)), q.y.mul(cos(tip)).sub(q.z.mul(sin(tip))), q.y.mul(sin(tip)).add(q.z.mul(cos(tip))));
    const h = a.negate();
    const m = lit(COL(), turned(tipped.mul(B.x), h).add(at), turned(n, h));
    m.emissiveNode = vec3(0.55, 0.57, 0.6);
    return m;
}
// standing on the sand (or shuffling about it), and up and away when an aircraft comes low over. aA: place (x, y, z) and
// heading; aB: size, how high it goes (0: stays), phase, how far it shuffles about (m)
function bankMaterial(many) {
    const A = attribute("aA", "vec4"), B = attribute("aB", "vec4"), p = attribute("position", "vec3"), n = attribute("normal", "vec3"), F = attribute("aFlex", "vec3");
    const dx = A.x.sub(PX), dz = A.z.sub(PZ), d = max(length(vec3(dx, 0, dz)), 0.5);
    const k = smoothstep(170, 60, d.add(sin(B.z).mul(25))).mul(MIND).mul(B.y.sign());
    const wheel = T.mul(0.7).add(B.z), shuffle = vec3(sin(T.mul(0.31).add(B.z)), 0, cos(T.mul(0.23).add(B.z.mul(1.7)))).mul(B.w);
    const at = A.xyz.add(shuffle).add(vec3(dx.div(d).mul(18).add(cos(wheel).mul(7)), B.y.add(sin(wheel.mul(1.3)).mul(2)), dz.div(d).mul(18).add(sin(wheel).mul(7))).mul(k));
    const beat = sin(T.mul(11).add(B.z.mul(3))).mul(F.x).mul(0.7).mul(k);
    // (wings folded to the body while it stands)
    let q = vec3(p.x.mul(F.x.sign().abs().mul(k.oneMinus()).mul(0.75).oneMinus()), p.y.add(beat), p.z);
    // (those on the sand are several shapes in one: only the corners of its own)
    const G = attribute("aTint", "vec4");
    if (many) q = q.mul(step(abs(F.y.sub(G.w)), 0.5));
    const h = mix(A.w, dx.atan(dz), k);
    return lit(COL().mul(varying(G.xyz)), turned(q.mul(B.x), h).add(at), turned(n, h));
}

// ----- the meetings at the surface -----
function buildShow(kind, L) {
    const S = stage(), group = new THREE.Group(), r = rng(L.seed + kind.length * 131);
    const add = (shapeKind, material, n, sizes, fill) => {
        const data = sizes.map(([name, size]) => [name, size, new Float32Array(n * size)]);
        for (let i = 0; i < n; i++) fill(i).forEach((v, k) => data[k][2].set(v, i * data[k][1]));
        const me = new THREE.Mesh(instanced(shapeKind, data, n), material); me.frustumCulled = false; group.add(me);
    };
    const AB = [["aA", 4], ["aB", 4]];
    // leapers with their spray and foam. each: { x, y, delay, period, far, high, size, way }
    function leapers(shapeKind, list, air, how, drops, spread, rings = 1) {
        add(shapeKind, leapMaterial(S, air, how), list.length, AB, i => { const q = list[i]; return [[q.x, q.y, q.delay, q.period], [q.far, q.high, q.size, q.way]]; });
        add("drop", splashMaterial(S), list.length * drops * 2, [...AB, ["aC", 4]], i => {
            const q = list[Math.floor(i / (drops * 2))], strike = i % (drops * 2) >= drops, a = r() * TAU, v = spread * (0.35 + r() * 0.3);
            return [[q.x, q.y, q.delay, q.period], [Math.cos(a) * v, (strike ? 3.2 : 2) + r() * spread * (strike ? 1.3 : 0.8), Math.sin(a) * v, (strike ? 0.35 : 0.2) + r() * 0.4], [strike ? air : 0, strike ? 0.5 : -0.5, q.far, q.way]];
        });
        if (rings >= 0) add("disc", foamMaterial(S), list.length * (1 + rings), AB, i => {
            const q = list[Math.floor(i / (1 + rings))], k = i % (1 + rings);
            return [[q.x, q.y, q.delay, q.period], [spread * (k ? 1.3 + k * 0.5 : 1), k ? air + (k - 1) * 0.3 : 0, k ? 0.5 : -0.5, q.far]];
        });
    }
    const list = (n, f) => Array.from({ length: n }, (_, i) => f(i));
    const round = (shapeKind, n, f) => add(shapeKind, roundMaterial(S), n, AB, f);
    // (mantas: three in quick turn, back up and both wings spread, a great splash and rings)
    if (kind === "mantas") leapers("manta", list(3, i => ({ x: (i - 1) * 9, y: i * 7 - 7, delay: 2 + i * 0.4, period: 9, far: 8, high: 3.6 + r(), size: 3.3 + r() * 0.3, way: 0 })), 1.7, { bank: 0.4, steep: 0.5 }, 60, 6, 2);
    // (dolphins: four, one behind another, so that one or two are always in the air)
    if (kind === "dolphins") {
        const pod = list(5, i => ({ x: (i & 1 ? 1 : -1) * (1.5 + i * 0.6), y: 9 - i * 4.5, delay: i * 0.36, period: 1.8, far: 5, high: 3 + r() * 0.3, size: 0.76 + r() * 0.06, way: 0 }));
        leapers("dolphin", pod, 1.2, { bend: 0.16, grow: true }, 14, 2, -1);
        add("disc", wakeMaterial(S), pod.length * 20, AB, i => { const q = pod[(i / 20) | 0], k = i % 20; return [[q.x, q.y, 0, 1], [k * 0.036 + r() * 0.04, 0.3 + r() * 0.5, (r() - 0.5) * 1.3, 0.2 + r() * 0.4]]; });
    }
    if (kind === "burst") leapers("fish", list(120, i => ({ x: (r() - 0.5) * 9, y: i * 0.9 - 54, delay: i * 0.018 + r() * 0.25, period: 3.4, far: 5 + r() * 4, high: 1.2 + r() * 1.8, size: 1.2 + r() * 0.3, way: (r() - 0.5) * 0.5 })), 0.9, {}, 3, 1.6);
    if (kind === "boil") {
        leapers("fish", list(70, () => { const a = r() * TAU, d = Math.sqrt(r()) * 13; return { x: Math.cos(a) * d, y: Math.sin(a) * d, delay: r() * 2.2, period: 1.6 + r() * 1.4, far: 2 + r() * 2, high: 0.8 + r() * 1.4, size: 1 + r() * 0.4, way: r() * TAU }; }), 0.75, {}, 7, 2.6);
        round("fin", 8, i => [[i / 8 * TAU, 0.42, 17 + r() * 8, 0.05], [1.3 + r() * 0.2, 0, 10, 0]]);
        round("seabird", 12, i => [[r() * TAU, (0.35 + r() * 0.3) * (i & 1 ? 1 : -1), 6 + r() * 16, 14 + r() * 8], [1.1 + r() * 0.3, 0, 10, r()]]);
        // (five plunging in turn, beside the spray, each with its own small splash)
        const spots = list(5, i => { const a = i * 1.35; return { x: Math.cos(a) * (21 + i), y: Math.sin(a) * (21 + i), delay: i * 0.9, period: 4.5 }; });
        add("seabird", plungeMaterial(S), 5, AB, i => { const q = spots[i]; return [[q.x, q.y, q.delay, q.period], [1.6, 15, i * 1.9, 5]]; });
        add("drop", splashMaterial(S), 5 * 14, [...AB, ["aC", 4]], i => { const q = spots[(i / 14) | 0], a = r() * TAU, v = r() * 1.6; return [[q.x, q.y, q.delay, q.period], [Math.cos(a) * v, 3 + r() * 3, Math.sin(a) * v, 0.3 + r() * 0.4], [HIT * q.period, 0, 0, 0]]; });
    }
    if (kind === "whale") {
        round("whaleshark", 1, () => [[0, 0.06, 18, -0.55], [6, 0, 10, 0]]);
        round("fin", 1, () => [[-0.42, 0.06, 18, 0.1], [1.5, 0, 10, 0]]);
        round("seabird", 9, () => [[r() * TAU, 0.3 + r() * 0.2, 12 + r() * 14, 8 + r() * 8], [1.1, 7, 5 + r() * 4, r()]]);
    }
    group.visible = false;
    return { kind, S, group };
}
// (the order they take turns in; deep: the water each wants; side: how far beside the way, in heights of the aircraft, so
// that one looks at it from some 2.2 to 2.8 times that height; race: they go with the aircraft,
// 40 to 60 m ahead and 30 to 45 m to the side, and cross slowly in front of it once; mantas: placed so that they are 80 to
// 100 m ahead when they leap)
const SHOWS = [
    { kind: "mantas", deep: 1.8, side: [1.0, 1.4] }, { kind: "boil", deep: 2, side: [1.1, 1.6] }, { kind: "dolphins", deep: 1.2, side: [0, 0], race: true },
    { kind: "burst", deep: 1.5, side: [0.9, 1.3] }, { kind: "whale", deep: 3.6, side: [1.0, 1.4] },
];

// ----- the flocks of the banks: [kind, how many (least, most), spread (m), size, how high they go up, share] -----
const FLOCKS = [
    ["flamingo", 120, 280, 18, 1.5, 16, 0.36], ["ibis", 60, 140, 13, 1.5, 18, 0.24], ["tern", 60, 150, 9, 1.6, 14, 0.2],
    ["hauled", 3, 8, 14, 1.3, 0, 0.07], ["seal", 5, 14, 10, 1.3, 0, 0.07], ["crab", 160, 260, 14, 1.3, 0, 0.06],
];
const CELL = 200;
function bankCell(L, i, j) {
    const r = rng((L.seed + Math.imul(i, 73856093) + Math.imul(j, 19349663)) >>> 0), parts = [], by = {}, taken = [];
    const [sx, sz, sdx, sdz, len] = L.strip;
    // (never on the airstrip)
    const off = (x, z) => { const t = Math.max(-80, Math.min(len + 80, (x - sx) * sdx + (z - sz) * sdz)); return hypot(x - sx - sdx * t, z - sz - sdz * t) > 50; };
    for (let b = 0; b < 6; b++) for (let a = 0; a < 6; a++) {
        const x = (i + (a + r()) / 6) * CELL, z = (j + (b + r()) / 6) * CELL, h = L.ground(x, z);
        if (h < 0.1 || h > 1.9 || !off(x, z) || taken.some(q => hypot(q[0] - x, q[1] - z) < 42)) continue;
        taken.push([x, z]);
        let u = r() * FLOCKS.reduce((s, f) => s + f[6], 0), F = FLOCKS[0]; for (const f of FLOCKS) { u -= f[6]; if (u <= 0) { F = f; break; } }
        const [kind, lo, hi, spread, size, rise] = F, n = Math.round(lo + (hi - lo) * r()), face = r() * TAU, list = by[kind] || (by[kind] = []);
        for (let k = 0, tries = 0; k < n && tries < n * 3; tries++) {
            // (terns sit in rows; the rest in a loose cloud, thickest in the middle)
            const q = r(), w = r() * TAU, d = Math.sqrt(q) * spread, along = (tries % 30 - 15) * 0.8, row = Math.floor(tries / 30) * 1.4;
            const px = kind === "tern" ? x + dcos(face) * along + dsin(face) * row : x + dcos(w) * d, pz = kind === "tern" ? z + dsin(face) * along - dcos(face) * row : z + dsin(w) * d;
            const y = L.ground(px, pz); if (y < 0.02 || y > 2.2) continue;
            list.push([px, y, pz, face + (r() - 0.5) * 1.2], [size * (0.85 + r() * 0.3), rise * (0.7 + r() * 0.6), r() * TAU, kind === "crab" ? 1.6 : kind === "hauled" ? 0.3 : 0.15]); k++;
        }
    }
    // (flamingos and ibises are one shape, tinted; seals, turtles and crabs one draw of three shapes)
    const DRAW = { flamingo: ["wader", PINK, 0], ibis: ["wader", SCARLET, 0], tern: ["tern", WHITE, 0], seal: ["ground", [0.09, 0.07, 0.05], 0], hauled: ["ground", [0.08, 0.1, 0.04], 1], crab: ["ground", [0.8, 0.1, 0.02], 2] };
    const FAR = { wader: "waderFar", tern: "speck", ground: "speck" };
    for (const [kind, list] of Object.entries(by)) {
        const [pool, tint, which] = DRAW[kind], n = list.length / 2, A = new Float32Array(n * 4), B = new Float32Array(n * 4), G = new Float32Array(n * 4);
        for (let k = 0; k < n; k++) { A.set(list[k * 2], k * 4); B.set(list[k * 2 + 1], k * 4); G.set([...tint, which], k * 4); }
        parts.push({ pool: FAR[pool], near: [120, pool], far: 600, n, data: [A, B, G] });
    }
    return parts;
}

// ----- one island's shows -----
let current = null;
plugMeeting({ id: "lagoon", start: (P, key) => !!current && current.key === key && current.start(P) });
// (for the picture jobs and the console)
export const shown = () => current;
export function lagoonShows(L) {
    const group = new THREE.Group(); group.name = "lagoon shows"; group.position.set(L.X, 0, L.Z); scene.add(group);
    const bank = bankMaterial(false), heap = bankMaterial(true), banks = makePools(kind => makePool(group, shape(kind), kind === "ground" ? heap : bank, [["aA", 4], ["aB", 4], ["aTint", 4]], 14000)), cells = new Map(), shows = new Map(), r = rng((Math.random() * 1e9) | 0);
    const director = makeEncounters({ herds: [], pool: () => null, release() {}, run() {}, summon: () => null }, L.key, { ground: L.ground, woods: () => 0, places: [] }, { seed: (Math.random() * 1e9) | 0 });
    let turn = 0, clock = 0, warming = null;
    const look = new THREE.Vector3();
    const V = {
        key: L.key, group, log: [],
        // a meeting set down beside the way; false: no water for any of them there
        start(P, wanted = null) {
            const v = Math.hypot(P.vx, P.vz), dx = P.vx / v, dz = P.vz / v, high = Math.max(30, Math.min(120, P.y));
            const deep = (x, z, d) => -L.ground(x, z) >= d;
            for (let k = 0; k < SHOWS.length; k++) {
                const show = SHOWS[(turn + k) % SHOWS.length];
                if (wanted && show.kind !== wanted) continue;
                // (many places looked at: by a sandbank or a strip the first ones are often dry)
                let best = null;
                // (the lower one flies, the longer the dolphins stay)
                const race = Math.max(7, Math.min(16, 16 - (P.y - 30) * 0.12));
                for (let go = 0; go < 24 && !(best && (!(show.race && P.y < 45) || best.end > race)); go++) {
                    const sign = go & 1 ? -1 : 1, wide = show.side[0] + r() * (show.side[1] - show.side[0]);
                    const mantas = show.kind === "mantas", racing = show.race && P.y < 45;
                    const side = sign * (racing ? 30 + r() * 8 : show.race ? 50 + r() * 40 : mantas ? 28 + r() * 17 : high * wide), ahead = racing ? 40 + r() * 10 : show.race ? 180 + r() * 90 : mantas ? v * 2.8 + 80 + r() * 15 : v * (5 + r() * 4);
                    const x = P.x + dx * ahead - dz * side, z = P.z + dz * ahead + dx * side;
                    if (!racing) {
                        if (deep(x - dx * 20, z - dz * 20, show.deep) && deep(x, z, show.deep) && deep(x + dx * 40, z + dz * 40, show.deep * 0.8)) best = { x, z, v: show.race ? 3 : 0, end: 1e6, h: Math.atan2(dx, dz), race: show.race ? 1e6 : 10, turn: 0 };
                        continue;
                    }
                    // (the runners: at the aircraft's pace and drifting across its way to as far on the other side; how long
                    // the water lasts on that course)
                    const across = -2 * side / race, wx = dx * v - dz * across, wz = dz * v + dx * across;
                    let t = 0; while (t <= race && [-8, 0, 8].every(o => deep(x + wx * t - dz * o, z + wz * t + dx * o, show.deep))) t += 0.5;
                    if (t >= 4 && (!best || t > best.end)) best = { x, z, v: Math.hypot(wx, wz), end: t > race ? 1e6 : t, h: Math.atan2(wx, wz), race, turn: -sign };
                }
                if (!best) continue;
                let Q = shows.get(show.kind); if (!Q) { shows.set(show.kind, Q = buildShow(show.kind, L)); group.add(Q.group); }
                Q.S.x.value = best.x; Q.S.z.value = best.z; Q.S.h.value = best.h; Q.S.t0.value = T.value; Q.S.v.value = best.v; Q.S.end.value = best.end; Q.S.race.value = best.race; Q.S.turn.value = best.turn;
                // (true below 30 m from the eye, twice from 60 m on: by where it is set down)
                const far = Math.hypot(best.x - (P.x - dx * 12), P.y, best.z - (P.z - dz * 12)), wide = Math.max(0, Math.min(1, (far - 30) / 30));
                Q.S.grow.value = 1 + wide * wide * (3 - 2 * wide);
                Q.group.visible = Q.on = true; Q.at = { x: best.x, z: best.z, t: T.value };
                turn = (turn + k + 1) % SHOWS.length; V.log.push({ kind: show.kind, x: best.x, z: best.z, t: T.value, v: best.v, end: best.end, h: best.h, race: best.race, grow: Q.S.grow.value });
                return true;
            }
            return false;
        },
        // dt: the game's step (nought while it is paused: nothing runs on)
        time: () => T.value,
        frame(cam, on = true, dt = 0) {
            group.visible = on; if (!on) { if (current === V) current = null; return; }
            current = V;
            clock = (clock + dt) % 3600; T.value = clock;
            // (made while the aircraft stands: each meeting and each flock drawn once, a long way off the lagoon)
            if (warming === null) {
                warming = st.parked ? 4 : 0;
                if (warming) {
                    banks.warm(["wader", "waderFar", "tern", "speck", "ground"]);
                    for (const show of SHOWS) { const Q = buildShow(show.kind, L); shows.set(show.kind, Q); group.add(Q.group); Q.S.x.value = 1e5; Q.group.visible = true; }
                }
            }
            if (warming > 0) { if (--warming === 0) { banks.cool(); for (const Q of shows.values()) Q.group.visible = false; } return; }
            const x = st.pos.x - L.X, z = st.pos.z - L.Z, y = st.pos.y;
            PX.value = x; PZ.value = z; MIND.value = Math.max(0, Math.min(1, (90 - y) / 45));
            if (director) director.step(dt, { x, y, z, vx: st.vel.x, vy: st.vel.y, vz: st.vel.z, speed: st.vel.length(), parked: st.parked }, active());
            // (a meeting left far behind is put away)
            for (const Q of shows.values()) if (Q.on) {
                const age = T.value - Q.at.t, race = Q.S.race.value, run = Q.S.v.value * Math.min(age, race) + Math.min(Q.S.v.value, OWN) * Math.max(0, age - race), qx = Q.at.x + Math.sin(Q.S.h.value) * run - x, qz = Q.at.z + Math.cos(Q.S.h.value) * run - z, d = Math.hypot(qx, qz), way = Math.hypot(st.vel.x, st.vel.z) || 1;
                const behind = -(qx * st.vel.x + qz * st.vel.z) / way;
                if (age > 14 && d > 450) Q.on = false;
                Q.group.visible = Q.on && !(behind > 140);
            }
            // the banks' flocks: the squares near the eye, one a frame
            const ex = cam.x - L.X, ez = cam.z - L.Z, R = 600;
            camera.getWorldDirection(look);
            const l = Math.hypot(look.x, look.z), fx = l > 0.3 ? look.x / l : 0, fz = l > 0.3 ? look.z / l : 0;
            let one = false;
            for (let j = Math.floor((ez - R) / CELL); j <= Math.floor((ez + R) / CELL) && !one; j++) for (let i = Math.floor((ex - R) / CELL); i <= Math.floor((ex + R) / CELL) && !one; i++) {
                const key = i + "," + j; if (cells.has(key)) continue;
                cells.set(key, { parts: bankCell(L, i, j), x: (i + 0.5) * CELL, z: (j + 0.5) * CELL, size: CELL }); one = true;
            }
            for (const [key, c] of cells) if (Math.hypot(c.x - ex, c.z - ez) > R + 900) cells.delete(key);
            banks.show(cells, ex, ez, fx, fz);
        },
    };
    return V;
}
