import * as THREE from "three";
import { atan, attribute, cameraPosition, cos, cross, float, fract, length, max, mix, normalize, positionLocal, sin, smoothstep, texture, uv, varying, vec2, vec3, vec4 } from "three/tsl";
import { uniform } from "../render/uniforms.js";
import { wantAsset } from "../assets.js";
import { lin } from "../render/graphics.js";
import { placeLife } from "./lifeplace.js";
import { dropReefView, makeReefView, reefFrame } from "../life/reefview.js";
import { lightAt, tallHaze } from "./epicland.js";
import { st } from "../flight/physics.js";
import { clock } from "./daytime.js";
import { isMade, made3 } from "./islemodels.js";
import { BIRDS, KINDS } from "../data/birds.js";
import { call, live } from "../life/voices.js";
import { FLUSH, makeFlock, stepFlock } from "../life/flocks.js";
import { tierOf } from "../render/tier.js";

// ---------- the authored islands' animals ----------
// An island's `life` list (src/data/epic.js) says which animals live where and how they move. Each entry is one instanced
// draw of a model from the pack (assets/epic/props.glb, made from art/export/quest/props by art/scripts/epic/pack.py); the
// vertex shader moves them (round their rings, across the water, wings beating, necks down to graze), so hundreds of
// birds cost the processor nothing. Those with `stir` scatter up and outwards as the aircraft comes near and settle again.
// Those that "flush" roost in the trees or stand in the shallows and go up together as the aircraft comes (src/life/flocks.js).
// The great animals are apart from these: src/life/.

// ---------- the pack: every small model by name, each one geometry with its moving parts marked ----------
// aPart: the part's hinge (x, y, z, in the model) and what it is: 0 body, 1 a left wing, 2 a right wing, 3 a neck, 4 a tail
let pack = null, wanting = null;
export const packReady = () => pack;
export function wantPack() {
    return wanting || (wanting = Promise.all([wantAsset("epic.props"), wantAsset("epic.props.color")]).then(([g, color]) => {
        if (!g || !color) return null;
        color.flipY = false; color.wrapS = color.wrapT = THREE.RepeatWrapping; color.anisotropy = 4; color.needsUpdate = true;
        const models = {}, KIND = { wing_L: 1, wing_R: 2, neck: 3, tail: 4 };
        for (const root of g.scene.children) {
            const pos = [], nrm = [], uvs = [], col = [], part = [], idx = [], m = new THREE.Matrix4(), v = new THREE.Vector3(), n = new THREE.Vector3();
            root.updateMatrixWorld(true); const inv = root.matrixWorld.clone().invert();
            root.traverse(o => {
                if (!o.isMesh) return;
                m.multiplyMatrices(inv, o.matrixWorld);
                const A = o.geometry.attributes, base = pos.length / 3, name = (o.name || "").replace(/^.*__/, "").replace(/_\d+$/, ""), kind = KIND[name] || KIND[(o.parent.name || "").replace(/^.*__/, "")] || 0, h = new THREE.Vector3().setFromMatrixPosition(m);
                for (let i = 0; i < A.position.count; i++) {
                    v.fromBufferAttribute(A.position, i).applyMatrix4(m); n.fromBufferAttribute(A.normal, i).transformDirection(m);
                    pos.push(v.x, v.y, v.z); nrm.push(n.x, n.y, n.z); uvs.push(A.uv.getX(i), A.uv.getY(i));
                    col.push(A.color ? A.color.getX(i) : 1, A.color ? A.color.getY(i) : 1, A.color ? A.color.getZ(i) : 1); part.push(h.x, h.y, h.z, kind);
                }
                for (let i = 0; i < o.geometry.index.count; i++) idx.push(o.geometry.index.getX(i) + base);
            });
            const q = new THREE.BufferGeometry();
            q.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); q.setAttribute("normal", new THREE.Float32BufferAttribute(nrm, 3)); q.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
            q.setAttribute("aCol", new THREE.Float32BufferAttribute(col, 3)); q.setAttribute("aPart", new THREE.Float32BufferAttribute(part, 4)); q.setIndex(idx); q.computeBoundingSphere();
            models[root.name] = q;
        }
        return pack = { models, color };
    }));
}
// the pack's picture times the vertex colour (and a tint)
export const packColour = tint => texture(pack.color, uv()).mul(vec4(attribute("aCol", "vec3").mul(tint || vec3(1)), 1));

const uT = uniform(0);
// where the aircraft is: the birds of src/data/birds.js part before it
const uPlane = uniform(new THREE.Vector3(0, -1e5, 0));
// aI: where (x, y, z) and heading; aJ: ring or reach (m), phase, speed (m/s), size
function lifeMaterial(V, L, U, lod) {
    const I = attribute("aI", "vec4"), Jn = attribute("aJ", "vec4"), P = attribute("aPart", "vec4"), p0 = attribute("position", "vec3"), n0 = attribute("normal", "vec3");
    const ph = Jn.y, size = Jn.w, ring = Jn.x, is = v => float(1).sub(P.w.sub(v).abs().min(1)), wing = is(1).sub(is(2)), t = uT;
    // the moving parts, about their hinges
    let p = p0, n = n0;
    const turnZ = (v, a) => vec3(v.x.mul(cos(a)).sub(v.y.mul(sin(a))), v.x.mul(sin(a)).add(v.y.mul(cos(a))), v.z), turnX = (v, a) => vec3(v.x, v.y.mul(cos(a)).sub(v.z.mul(sin(a))), v.y.mul(sin(a)).add(v.z.mul(cos(a))));
    const beat = L.move === "flutter" ? 21 : L.model === "bat" ? 13 : L.model === "songbird" ? 17 : L.model === "eagle_soaring" ? 1.1 : L.model === "turtle_swimming" ? 1.5 : 6.5, amp = L.move === "flutter" ? 1.1 : L.model === "bat" ? 0.85 : L.model === "eagle_soaring" ? 0.1 : 0.55;
    // (gulls glide between a few beats)
    const beats = L.model === "gull_flying" ? smoothstep(-0.2, 0.5, sin(t.mul(0.7).add(ph.mul(2)))) : float(1);
    // a flushed flock: how far this one is from its roost (life/flocks.js aloft, the same sums); at roost the wings are folded down
    // (peel: how long a flock is in coming off its roost: a great one streams away)
    const flush = L.move === "flush", own = L.ribbon ? fract(ph.mul(1.618)) : fract(ph.mul(7.31)), peel = L.peel || FLUSH.spread, out = flush ? smoothstep(0, 1, U.up.sub(own.mul(peel)).div(FLUSH.rise)).mul(smoothstep(0, 1, U.down.sub(own.mul(FLUSH.spread)).div(FLUSH.settle)).oneMinus()) : null;
    const K = KINDS[L.model];
    let flap = sin(t.mul(K ? K.hz * 6.2832 : beat).add(ph.mul(9))).mul(K ? K.amp : amp).mul(beats).add(0.12);
    // (a flock beats nearly as one; a few beats and then the wings held: the pelican's and the stork's way)
    if (K) {
        const step = L.move === "form" || L.move === "meet" ? attribute("aK", "vec3").z : ph.mul(9);
        flap = sin(t.mul(K.hz * 6.2832).add(step)).mul(K.amp).add(0.12);
        if (K.glide) flap = flap.mul(fract(t.mul(K.hz / K.glide[1]).add(step.mul(0.02))).lessThan(K.glide[0] / K.glide[1]).select(float(1), float(0))).add(0.04);
    }
    // (a diver: how far down its stoop it is, its wings laid back)
    const du = fract(t.div(11).add(fract(ph.mul(1.7)))), down = L.move === "plunge" ? smoothstep(0.8, 0.87, du).mul(smoothstep(0.89, 0.99, du).oneMinus()) : float(0);
    if (L.move === "plunge") flap = mix(flap, float(-1.1), down);
    if (flush) flap = mix(float(-1.35), flap, smoothstep(0, 0.2, out));
    flap = flap.mul(wing);
    // (the full shape bends at the wrist: the hand follows the arm a moment late, and is held a little arched in a glide)
    const hinged = (lod === "near" || lod === "close") && K;
    // (a flamingo: its wings, built spread, lie back along its sides at rest; off the ground the neck stretches ahead and the legs trail)
    const pink = L.model === "flamingo", open = flush ? smoothstep(0, 0.12, out) : float(0);
    if (pink) {
        const q = p0.sub(P.xyz), far = q.x.abs(), folded = vec3(q.x.mul(0.1).add(q.x.sign().mul(0.035)), q.y.sub(far.mul(0.12)).add(q.z.mul(0.25)), q.z.mul(0.55).sub(far.mul(0.55)));
        const wings = is(1).add(is(2)), spread = turnZ(q, flap);
        p = P.xyz.add(mix(q, mix(folded, spread, open), wings));
        n = mix(n0, mix(vec3(P.x.sign(), 0, 0), turnZ(n0, flap), open), wings);
        const reach = open.mul(1.35), trail = open.mul(1.45);
        p = mix(p, P.xyz.add(turnX(p.sub(P.xyz), reach)), is(3)); n = mix(n, turnX(n, reach), is(3));
        p = mix(p, P.xyz.add(turnX(p.sub(P.xyz), trail)), is(4));
    } else {
        if (hinged) {
            const step = L.move === "form" || L.move === "meet" ? attribute("aK", "vec3").z : ph.mul(9), tip = attribute("aTip", "float"), hand = tip.abs().sign();
            const bend = sin(t.mul(K.hz * 6.2832).add(step).sub(1.1)).mul(K.amp * 0.75).sub(0.08).mul(wing).mul(hand), W = vec3(tip, 0.03, 0);
            p = mix(p, W.add(turnZ(p.sub(W), bend)), hand); n = turnZ(n, bend);
        }
        p = P.xyz.add(turnZ(p.sub(P.xyz), flap)); n = turnZ(n, flap);
    }
    // (flamingos feed head down, many at a time)
    const crop = is(3).mul(sin(t.mul(0.9).add(ph)).mul(0.1).sub(pink ? smoothstep(0.1, 0.5, sin(t.mul(0.21).add(ph.mul(3)))).mul(2.2).mul(open.oneMinus()).negate() : smoothstep(0.86, 0.97, sin(t.mul(0.13).add(ph.mul(3)))).mul(1.0)));
    p = P.xyz.add(turnX(p.sub(P.xyz), crop)); n = turnX(n, crop);
    // where the animal is, which way it goes and how it leans
    let at = I.xyz, hd = I.w, bank = float(0);
    if (L.move === "circle") {
        const k = U.stir, r = ring.mul(k.mul(1.6).add(1)), a = ph.add(t.mul(Jn.z).div(ring)), wob = sin(t.mul(0.31).add(ph.mul(5)));
        at = at.add(vec3(cos(a).mul(r), wob.mul(4).add(k.mul(26).mul(sin(ph.mul(17)).mul(0.5).add(1))), sin(a).mul(r))); hd = a.negate(); bank = float(-0.3);
    } else if (flush && L.ribbon) {
        // up one after another into one long winding band that sweeps round over the place
        const k = fract(ph.mul(1.618)), a = t.mul(L.speed / L.ring[1]).add(k.mul(3.4)), wide = float(L.ring[1]).add(sin(a.mul(3)).mul(L.ring[0] * 0.5)).add(fract(ph.mul(5.3)).sub(0.5).mul(14)), lift = sin(a.mul(2).add(t.mul(0.4))).mul(0.5).add(0.5).mul(L.y[1] - L.y[0]).add(L.y[0]).add(fract(ph.mul(3.17)).mul(5));
        const band = vec3(U.mid.x.add(cos(a).mul(wide)), U.mid.y.add(lift), U.mid.z.add(sin(a).mul(wide)));
        at = mix(I.xyz, band, out).add(vec3(0, sin(out.mul(3.14159)).mul(7), 0)); hd = out.greaterThan(0.1).select(a.negate(), I.w); bank = out.mul(-0.3);
    } else if (flush) {
        // up from its own roost, out into a turning flock over the place, and down again: nose along its way once it is off
        const a = ph.add(t.mul(Jn.z).div(ring)), round_ = vec3(U.mid.x.add(cos(a).mul(ring)), U.mid.y.add(fract(ph.mul(3.17)).mul(L.y[1] - L.y[0]).add(L.y[0])).add(sin(t.mul(0.7).add(ph.mul(5))).mul(3)), U.mid.z.add(sin(a).mul(ring)));
        at = mix(I.xyz, round_, out).add(vec3(0, sin(out.mul(3.14159)).mul(9), 0)); hd = out.greaterThan(0.12).select(a.negate(), I.w); bank = out.mul(-0.3);
    } else if (L.move === "stream") {
        // out of a hole in the ground, round and round and up, and away to `to` in one long turning ribbon
        const k = fract(ph.div(6.2832).add(t.mul(L.speed / 5200))), up = smoothstep(0, 0.34, k), gone = smoothstep(0.26, 1, k), a = k.mul(46).add(ph.mul(0.6)), wide = ring.mul(up.mul(0.8).add(0.5)).mul(gone.mul(1.6).add(1)), T = vec3(L.to[0] - L.at[0], L.to[1] - L.y[1], L.to[2] - L.at[1]);
        at = vec3(I.x, L.y[0], I.z).add(vec3(cos(a).mul(wide), up.mul(L.y[1] - L.y[0]).add(sin(ph.mul(9)).mul(14)), sin(a).mul(wide))).add(T.mul(gone)).add(vec3(0, sin(gone.mul(9)).mul(26), 0));
        // (loose: each strays that far from the thread of them, so that thousands read as smoke and not as a rope)
        if (L.loose) at = at.add(vec3(sin(ph.mul(23).add(t.mul(0.9))), sin(ph.mul(31).add(t.mul(1.3))).mul(0.7), cos(ph.mul(29).add(t.mul(0.7)))).mul(fract(ph.mul(3.7)).add(0.2).mul(L.loose).mul(gone.add(0.5))));
        hd = a.negate(); bank = float(-0.4);
    } else if (L.move === "form") {
        const K3 = attribute("aK", "vec3"), a = ph.add(t.mul(Jn.z).div(ring)).sub(I.w.div(ring)), r = ring.add(K3.x);
        at = I.xyz.add(vec3(cos(a).mul(r), K3.y.add(sin(t.mul(1.1).add(ph).sub(I.w.mul(0.09))).mul(L.model === "pelican" ? 0.25 : 0.8)), sin(a).mul(r))); hd = a.negate(); bank = float(-0.2);
    } else if (L.move === "murmur") {
        const q = vec3(fract(ph.mul(13.1)).sub(0.5), fract(ph.mul(7.7)).sub(0.5), fract(ph.mul(3.3)).sub(0.5)), u = normalize(q).mul(fract(ph.mul(29.3)).pow(0.4));
        const x = u.x.mul(ring).mul(sin(t.mul(0.41).add(u.z.mul(2.5))).mul(0.95).add(1.1)), y = u.y.mul(ring).mul(0.4).mul(sin(t.mul(0.33).add(u.x.mul(3))).mul(0.7).add(1)), z = u.z.mul(ring).mul(cos(t.mul(0.29).add(u.y.mul(3))).mul(0.65).add(0.75));
        const swirl = sin(t.mul(0.21)).mul(u.y.mul(2.2).add(x.div(ring).mul(0.6))), ct = cos(swirl), sw = sin(swirl);
        const drift = vec3(sin(t.mul(0.13)).mul(130), sin(t.mul(0.23)).mul(26), sin(t.mul(0.17).add(1)).mul(100));
        at = I.xyz.add(drift).add(vec3(x.mul(ct).sub(z.mul(sw)), y.add(x.mul(sin(t.mul(0.27)).mul(0.3))), x.mul(sw).add(z.mul(ct)))); hd = atan(cos(t.mul(0.13)).mul(17), cos(t.mul(0.17).add(1)).mul(17));
    } else if (L.move === "meet") {
        const K3 = attribute("aK", "vec3"), fx = sin(U.head), fz = cos(U.head);
        at = U.mid.add(vec3(fz.negate().mul(K3.x).sub(fx.mul(I.w)), K3.y.add(sin(t.mul(1.3).sub(I.w.mul(0.2))).mul(0.4)), fx.mul(K3.x).sub(fz.mul(I.w)))); hd = U.head;
    } else if (L.move === "escort") {
        at = U.mid.add(vec3(0, sin(t.mul(0.45)).mul(2.2), 0)); hd = U.head; bank = sin(t.mul(0.3)).mul(0.35);
    } else if (L.move === "leap") {
        // a school round its ring together, each out of the water and in again: up over a third of the way, nose along the arc
        const a = ph.mul(0.1).add(t.mul(L.speed / L.ring[1])), k = sin(t.mul(1.15).add(ph.mul(11))); at = at.add(vec3(cos(a).mul(ring), k.mul(2.1).sub(1), sin(a).mul(ring))); hd = a.negate();
        p = turnX(p, cos(t.mul(1.15).add(ph.mul(11))).mul(0.75)); n = turnX(n, cos(t.mul(1.15).add(ph.mul(11))).mul(0.75));
    } else if (L.move === "swim") { const a = ph.add(t.mul(Jn.z).div(ring)); at = at.add(vec3(cos(a).mul(ring), sin(t.mul(1.3).add(ph)).mul(0.02), sin(a).mul(ring))); hd = a.negate(); }
    else if (L.move === "flutter") { at = at.add(vec3(sin(t.mul(0.5).add(ph)).mul(ring).add(sin(t.mul(2.3).add(ph.mul(4))).mul(0.4)), sin(t.mul(1.7).add(ph.mul(3))).mul(0.5), cos(t.mul(0.43).add(ph.mul(2))).mul(ring))); hd = t.mul(0.5).add(ph.mul(3)); }
    else if (L.move === "crawl") { const a = sin(t.mul(0.4).add(ph)); at = at.add(vec3(cos(I.w).mul(a), 0, sin(I.w).negate().mul(a)).mul(ring)); }
    // (no bird lets the aircraft fly into it)
    if (K) { const d = at.sub(uPlane), gap = length(d).max(0.1); at = at.add(d.div(gap).mul(float(L.move === "meet" ? 20 : 34).sub(gap).max(0))); }
    // a bird is drawn little larger than life near by, and grows with distance only as far as it needs to be told
    const grown = K ? length(cameraPosition.sub(at)).div(K.span * 90).clamp(L.move === "meet" ? 1.6 : 1.4, 3.2).mul(size.div(L.size || 1)).mul(U.show || float(1)) : size;
    const lean = turnZ(p.mul(grown), bank), c = cos(hd), s = sin(hd), turn = v => vec3(v.x.mul(c).add(v.z.mul(s)), v.y, v.z.mul(c).sub(v.x.mul(s)));
    const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.85, metalness: 0, side: L.move === "flutter" || K ? THREE.DoubleSide : THREE.FrontSide });
    // gone beyond `far`, shrinking as they go
    const show = smoothstep(U.far, U.far.mul(0.85), length(cameraPosition.sub(at)));
    // (a flock's birds are of the full shape where they are some 45 pixels or more, of the few faces beyond)
    const change = K ? K.span * 37 : 0, mine = lod === "close" ? float(change).sub(length(cameraPosition.sub(at))).sign().max(0) : lod === "far" ? length(cameraPosition.sub(at)).sub(change).sign().max(0) : float(1);
    m.positionNode = at.add(turn(lean).mul(show).mul(mine));
    let col = isMade(L.model) ? attribute("aCol", "vec3") : packColour(L.tint ? (h => vec3(h.r, h.g, h.b).mul(1.6))(lin(L.tint)) : null);
    // (a flamingo's crimson is under its folded wing: it shows as the wing opens, so that a flock flares as it goes up)
    if (pink) { const red = varying(float(1).sub(open).mul(is(1).add(is(2))).mul(attribute("aCol", "vec3").g.lessThan(0.06).select(float(1), float(0))).mul(attribute("aCol", "vec3").r.greaterThan(0.4).select(float(1), float(0)))); col = mix(col, vec3(0.92, 0.4, 0.37), red); }
    m.colorNode = vec4(col.rgb.mul(V.U ? varying(lightAt(V.U, at.xz)) : float(1)), 1);
    // (their colours hold in shade: from the air the red must be red)
    if (K) m.emissiveNode = col.rgb.mul(0.16);
    if (L.model === "ray") m.side = THREE.DoubleSide;
    if (pink || L.model === "bat") m.side = THREE.DoubleSide;
    if (L.move === "flutter") { m.alphaTest = 0.5; m.opacityNode = col.a; }
    m.normalNode = varying(cameraViewDir(turn(turnZ(n, bank))));
    m.hazeNode = tallHaze;
    return m;
}
import { cameraViewMatrix } from "three/tsl";
const cameraViewDir = v => normalize(cameraViewMatrix.mul(vec4(v, 0)).xyz);

// the loud ones are heard when near
function cry(g, d, cam, dt) {
    const K = KINDS[g.L.model]; if (!K || !K.call || !g.me.visible || d > g.L.r + 260 || !live()) return;
    if (Math.random() < dt * 0.35) call(K.call[0], K.call[1], K.call[2], g.x - cam.x, 20 - Math.min(60, cam.y), g.z - cam.z, 320, 0.16);
}
// beside the aircraft over the open sea: it comes up from astern, and falls away again over land or high up
function escortFrame(V, g, dt) {
    const I = V.isle, sea = st.pos.y < 160 && !st.parked && I.C.ground(st.pos.x - I.X, st.pos.z - I.Z) < -2;
    g.away = Math.min(1, Math.max(0, g.away + dt * (sea ? -0.09 : 0.14)));
    const v = st.vel, h = Math.hypot(v.x, v.z) || 1, fx = v.x / h, fz = v.z / h, out = 21 + g.away * 240, back = -6 + g.away * 320;
    g.me.visible = g.away < 0.98;
    g.U.mid.value.set(st.pos.x - fz * out - fx * back, Math.max(3, st.pos.y - 3 + g.away * 30), st.pos.z + fx * out - fz * back);
    g.U.head.value = Math.atan2(fx, fz);
}
// ---------- a meeting ----------
// Once a flight, so long after take-off: the flock is laid on the way the aircraft is going then, and keeps to that line
// (turn away and it is left behind). Each how: where it is after `s` seconds, [ahead, to the right, up] of where the
// aircraft would then be.
const MEETS = {
    // up out of the grass at one's side, and along
    rise: { lasts: 9, at: (s, side, low) => [104 - 9 * s, side * 22, low * (1 - ramp(s / 5)) + 3 * ramp(s / 5)] },
    // across the bow, from one side to the other
    cross: { lasts: 10, at: (s, side) => [44 - 0.6 * s, side * (20 * s - 100), 0.4 * s - 3] },
    // up from astern and along low over the water, far under the aircraft
    skim: { lasts: 12, at: (s, side, low) => [110 - 6 * s, side * 24, low + 2 + Math.sin(s * 0.8) * 0.5] },
    // under the aircraft, from one side to the other (across at its own height they were hidden behind it)
    under: { lasts: 10, at: (s, side, low) => [46 - s, side * (8 * s - 40), Math.max(low + 2, -11)] },
    // up from astern, past, and on ahead
    over: { lasts: 11, at: (s, side) => [12 * s - 60, side * 24, 2 + Math.sin(s * 0.7) * 2] },
    // up from astern, and along for a while
    beside: { lasts: 13, at: (s, side) => [Math.min(34, 13 * s - 70), side * 24, 1 + Math.sin(s * 0.8) * 2] },
};
const ramp = x => { x = x < 0 ? 0 : x > 1 ? 1 : x; return x * x * (3 - 2 * x); };
const meetAt = (M, s, side, low) => { const q = M.at(Math.min(s, M.lasts), side, low), on = Math.max(0, s - M.lasts); return [q[0] + on * 6, q[1] + side * on * 22, q[2] + on * 7]; };
function meetFrame(V, g, dt) {
    if (st.parked) { g.flown = 0; g.s = -1; }
    else if (st.wheels === 0) g.flown = (g.flown || 0) + dt;
    const L = g.L, M = MEETS[L.how];
    if (!(g.s >= 0)) {
        g.me.visible = false;
        // (not for one who only comes by, nor a second time)
        if (st.parked || st.wheels !== 0 || g.done === flight || !(g.flown >= L.when) || g.flown > L.when + 2 || Math.hypot(st.pos.x - g.x, st.pos.z - g.z) > 4000 || st.pos.y > 400) return;
        const v = st.vel, h = Math.hypot(v.x, v.z); if (h < 15) return;
        g.s = 0; g.done = flight; g.base = { x: st.pos.x, y: st.pos.y, z: st.pos.z, px: st.pos.x, pz: st.pos.z, fx: v.x / h, fz: v.z / h };
    }
    g.s += dt; if (g.s > M.lasts + 5) { g.s = -1; return; }
    // (it goes on at the aircraft's own pace, however that changes, along the way the aircraft was going)
    const B = g.base, fx = B.fx, fz = B.fz, I = V.isle, went = (st.pos.x - B.px) * fx + (st.pos.z - B.pz) * fz;
    B.px = st.pos.x; B.pz = st.pos.z; B.x += fx * went; B.z += fz * went; B.y += (st.pos.y - B.y) * Math.min(1, dt * 0.8);
    const py = B.y, low = Math.min(0, Math.max(0, I.C.ground(B.x - I.X, B.z - I.Z)) + 1 - py);
    const a = meetAt(M, g.s, L.side, low), b = meetAt(M, g.s + 0.2, L.side, low);
    const where = q => [B.x + fx * q[0] - fz * q[1], B.z + fz * q[0] + fx * q[1]];
    // (it heads the way it goes over the ground: its own offsets' change, and the pace it keeps)
    const pace = Math.max(20, Math.hypot(st.vel.x, st.vel.z)) * 0.2, [x, z] = where(a), y = Math.max(py + a[2], Math.max(0, I.C.ground(x - I.X, z - I.Z)) + 2);
    const [x2, z2] = where([b[0] + pace, b[1], b[2]]);
    g.me.visible = true; g.U.mid.value.set(x, y, z); g.U.head.value = Math.atan2(x2 - x, z2 - z);
    g.U.show.value = ramp(g.s / 0.8) * ramp((M.lasts + 5 - g.s) / 1.5);
}
// Home Key's birds (it is no authored island: world/homekey.js builds and drops these with its own things)
export function homeBirds(group, ground) {
    const V = { isle: { key: "home", X: 0, Z: 0, D: { seed: 5, life: [] }, C: { ground, water: () => null, lakes: [], rivers: [] } }, group, U: null, T: { trees: { imp: 4000 } }, near: 0, dead: false, life: { groups: [], on: true } };
    wantPack().then(P => { if (P && !V.dead) build(V, V.life); });
    return V;
}
export function makeLife(V) {
    const life = { groups: [], on: false };
    V.reef = makeReefView(V);
    wantPack().then(P => { if (P && !V.dead) life.ready = true; });
    return life;
}
function build(V, life) {
    [...V.isle.D.life, ...BIRDS[V.isle.key] || []].forEach((L, i) => {
        // (those that meet the aircraft are always the full shape)
        const full = (L.move === "meet" || L.move === "escort") && made3("near:" + L.model);
        const src = full || made3(L.model) || pack.models[L.model]; if (!src) { console.warn("wildlife: no model", L.model); return; }
        // (the lower tier has fewer of the great flocks: nLow)
        const seed = V.isle.D.seed + 900 + i + (KINDS[L.model] ? flight : 0), list = placeLife(V.isle, L.nLow && tierOf({ high: false, balanced: true }, "life") ? { ...L, n: L.nLow } : L, seed), n = list.length; if (!n) return;
        const g = new THREE.InstancedBufferGeometry(); for (const k in src.attributes) g.setAttribute(k, src.attributes[k]); g.setIndex(src.index);
        // (a bird's entry is laid again for every flight: room for the most it may then be)
        const bird = KINDS[L.model], room = bird ? Math.ceil(L.n * 1.35) + 4 : n, I4 = new Float32Array(room * 4), J4 = new Float32Array(room * 4), K4 = new Float32Array(room * 3);
        list.forEach((q, k) => { I4.set(q.slice(0, 4), k * 4); J4.set(q.slice(4, 8), k * 4); if (q.length > 8) K4.set(q.slice(8), k * 3); });
        g.setAttribute("aI", new THREE.InstancedBufferAttribute(I4, 4)); g.setAttribute("aJ", new THREE.InstancedBufferAttribute(J4, 4)); if (L.move === "form" || L.move === "meet") g.setAttribute("aK", new THREE.InstancedBufferAttribute(K4, 3)); g.instanceCount = n;
        const big = L.move === "flush" || L.move === "circle" || L.move === "stream" || KINDS[L.model] || L.model === "salt_ring" || L.model === "cactus" ? 1 : L.move === "flutter" ? 0.12 : 0.5, far = (V.T.trees.imp > 3000 ? 2600 : 1500) * (L.model === "bat" ? 2 : big), U = { head: uniform(0), stir: uniform(0), far: uniform(far) };
        const mid = L.move === "flush" ? list.reduce((m, q) => [m[0] + q[0] / n, m[1] + q[1] / n, m[2] + q[2] / n], [0, 0, 0]) : null;
        // (over: where the flock wheels once it is up, if not above its roost: [x, y, z] from the island's middle)
        if (mid) { U.up = uniform(0); U.down = uniform(0); U.mid = uniform(L.over ? new THREE.Vector3(V.isle.X + L.over[0], L.over[1], V.isle.Z + L.over[2]) : new THREE.Vector3(...mid)); }
        if (L.move === "escort" || L.move === "meet") U.mid = uniform(new THREE.Vector3(0, -1e5, 0));
        if (L.move === "meet") U.show = uniform(0);
        const twin = L.move === "form" && made3("near:" + L.model);
        const me = new THREE.Mesh(g, lifeMaterial(V, L, U, full ? "near" : twin ? "far" : null)); me.frustumCulled = false; me.visible = false; me.name = "life " + L.model; me.receiveShadow = L.move !== "circle";
        g.userData.shared = false;
        V.group.add(me); let close = null;
        if (twin) {
            // (the same birds again in the full shape, drawn only while a flock of them is near)
            const h = new THREE.InstancedBufferGeometry(); for (const k in twin.attributes) h.setAttribute(k, twin.attributes[k]); h.setIndex(twin.index);
            for (const k of ["aI", "aJ", "aK"]) h.setAttribute(k, g.attributes[k]); h.instanceCount = n;
            close = new THREE.Mesh(h, lifeMaterial(V, L, U, "close")); close.frustumCulled = false; close.visible = false; close.name = "life near " + L.model; V.group.add(close);
        }
        life.groups.push({ L, me, close, i, U, far: far + L.r + (L.ring ? L.ring[1] : 0), away: 1, x: V.isle.X + L.at[0], z: V.isle.Z + L.at[1], n, mid, F: mid && makeFlock() });
    });
}
// (birds are no part of the shared world: every take-off finds them a little otherwise)
let flight = Math.floor(Math.random() * 100000), stood = false;
function again(V, g) {
    const geo = g.me.geometry, I4 = geo.attributes.aI, J4 = geo.attributes.aJ, K4 = geo.attributes.aK, list = placeLife(V.isle, g.L, V.isle.D.seed + 900 + g.i + flight).slice(0, I4.count);
    list.forEach((q, k) => { I4.array.set(q.slice(0, 4), k * 4); J4.array.set(q.slice(4, 8), k * 4); if (K4) K4.array.set(q.slice(8), k * 3); });
    geo.instanceCount = list.length; if (g.close) g.close.geometry.instanceCount = list.length; I4.needsUpdate = J4.needsUpdate = true; if (K4) K4.needsUpdate = true; g.flight = flight;
}
export function dropLife(V) { if (V.reef) dropReefView(V.reef); for (const g of V.life.groups) { g.me.material.dispose(); if (g.close) g.close.material.dispose(); } }
export function lifeFrame(V, cam, t, dt) {
    const life = V.life; uT.value = t % 7200; uPlane.value.copy(st.pos);
    if (V.reef) reefFrame(V, cam, dt);
    if (life.ready && !life.on && V.near < 3000) { life.on = true; build(V, life); }
    if (st.parked && !stood) flight = (flight + 7919) % 100000;
    stood = st.parked;
    for (const g of life.groups) {
        if (KINDS[g.L.model] && g.flight !== flight && st.parked && g.L.move !== "escort" && g.L.move !== "meet" && !g.F) again(V, g);
        // (some are only there at certain hours)
        if (g.L.move === "escort") { escortFrame(V, g, dt); continue; }
        if (g.L.move === "meet") { meetFrame(V, g, dt); continue; }
        const d = Math.hypot(cam.x - g.x, cam.z - g.z), H = g.L.hours;
        cry(g, d, cam, dt); g.me.visible = d < g.far && (!H || (clock > H[0] && clock < H[1]));
        if (g.close) {
            const far = KINDS[g.L.model].span * 37 + 70, I = V.isle;
            g.close.visible = g.me.visible && g.L.flocks.some(f => Math.hypot(cam.x - I.X - f[0], cam.z - I.Z - f[2]) < far + f[5]);
        }
        if (g.F) {
            stepFlock(g.F, g.L, g.me.visible ? Math.hypot(st.pos.x - g.mid[0], st.pos.y - g.mid[1], st.pos.z - g.mid[2]) : 1e9, dt);
            // (a flock turned back on its way down starts its rise where it is)
            g.U.up.value = g.F.state === "roost" ? 0 : g.F.up; g.U.down.value = g.F.state === "down" ? g.F.down : 0;
            continue;
        }
        if (!g.me.visible || !g.L.stir) continue;
        const D = Math.hypot(st.pos.x - g.x, st.pos.z - g.z) - g.L.r * 0.6, want = D < g.L.stir ? 1 - Math.max(0, D) / g.L.stir : 0, u = g.U.stir;
        u.value += (want - u.value) * Math.min(1, dt * (want > u.value ? 0.9 : 0.12));
    }
}
