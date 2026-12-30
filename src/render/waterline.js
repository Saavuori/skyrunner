import * as THREE from "three";
import { Fn, If, abs, cameraPosition, clamp, dot, float, int, length, materialColor, materialRoughness, max, min, mix, positionWorld, sin, step, texture, vec2, vec3, vec4 } from "three/tsl";
import { uniform, uniformArray } from "./uniforms.js";
import { WATERLINE as D } from "../data/hull.js";
import { whenAsset } from "../assets.js";

// ---------- where a floating hull meets the water ----------
// A thin broken line of foam and a darker patch in the water round the hull, and a wet edge up its sides, so that it
// is seen to lie in the water and not on it. The foam and the patch are drawn by the water itself (the sea's material
// and the lakes' call hullWater), so they ride its waves and cost no draw. How far a point is from the hull is read
// from a small picture made from the model (signed, from its outline at three depths: red the usual one, green deeper in the water, blue higher out of it).
// uAt: the hull's x and z, and the way its right side points (x, z); uLevel: the water's height there and how it slopes
// to the right and aft; uK: how much of it there is, how much wider the foam is (m), how far its gaps
// have closed; uUp: the hull's own up, and where its origin lies along it
const OFF = -1e4;
const uAt = uniform(new THREE.Vector4(0, 0, 1, 0)), uLevel = uniform(new THREE.Vector3(OFF, 0, 0)), uK = uniform(new THREE.Vector3()), uUp = uniform(new THREE.Vector4(0, 1, 0, 0)), uDark = uniform(D.patch.k), uT = uniform(0);
const blank = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); blank.needsUpdate = true;
const map = texture(blank);
let ready = false;
whenAsset(D.map.id).then(t => {
    if (!t) return;
    t.flipY = false; t.generateMipmaps = false; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
    map.value = t; ready = true;
}).catch(() => {});
// a smoothstep that takes its edges either way round, and edges that are nodes
const ss = (a, b, x) => { const t = clamp(float(x).sub(a).div(float(b).sub(a)), 0, 1); return t.mul(t).mul(t.mul(-2).add(3)); };
// a place in the world in the hull's own frame: x to its right, y aft
const localOf = p => { const d = p.sub(uAt.xy), r = uAt.zw; return vec2(d.x.mul(r.x).add(d.y.mul(r.y)), d.y.mul(r.x).sub(d.x.mul(r.y))); };
// at a point of the water's surface: how much foam, and how much darker. noise: a tiling noise texture, dist: from the eye
export const hullWater = (noise, dist) => Fn(() => {
    const out = vec2(0).toVar(), L = localOf(positionWorld.xz).toVar();
    If(uK.x.greaterThan(0.001).and(abs(L.x).lessThan(D.map.size[0] / 2)).and(abs(L.y).lessThan(D.map.size[1] / 2)), () => {
        const q = map.sample(L.div(vec2(D.map.size[0], D.map.size[1])).add(0.5)).level(0);
        // how high the water stands on the hull right here, as it rocks: between the two outlines, and under them nothing
        const y = dot(positionWorld, uUp.xyz).sub(uUp.w), at = (a, b) => clamp(y.sub(a).div(b - a), 0, 1), [low, mid, high] = D.map.y, d = mix(mix(q.b, q.r, at(low, mid)), q.g, at(mid, high)).sub(128 / 255).mul(D.map.far * 255 / 127), wets = ss(D.under[1], D.under[0], y);
        // its width and its gaps wander along the hull and slowly change; from afar both even out, before they shimmer
        const n = texture(noise, L.div(3.1).add(vec2(uT.mul(0.006), uT.mul(-0.004)))).level(0), near = ss(60, 15, dist), px = dist.mul(0.0011);
        const w = mix(float(D.foam.w), mix(float(D.foam.min), float(D.foam.max), ss(0.3, 0.7, n.g)), near).add(uK.y.mul(mix(float(0.25), float(1.5), ss(0.35, 0.65, n.g))));
        const gaps = mix(uK.z.add(D.foam.even), ss(float(D.foam.gaps[0]).sub(uK.z), float(D.foam.gaps[1]).sub(uK.z), n.r), near), edge = max(px, 0.012);
        const line = ss(w.add(edge), max(w.sub(edge), 0), d).mul(ss(-0.1, -0.04, d)).mul(min(w.div(px), 1)).mul(gaps);
        // under way its outer side thins into lace
        const out01 = clamp(d.div(w), 0, 1), fine = texture(noise, L.div(1.1).add(uT.mul(0.01))).level(0).r;
        const lace = ss(0.15, 0.6, fine.mul(0.7).add(0.75).sub(out01)).mul(out01.mul(-0.7).add(1)), way = clamp(uK.z.div(D.foam.close), 0, 1);
        const by = clamp(d.max(0).div(D.patch.r).oneMinus(), 0, 1);
        out.assign(vec2(line.mul(mix(float(1), lace, way)).mul(D.foam.k), by.mul(by).mul(uDark)).mul(uK.x).mul(wets));
    });
    return out;
})();
// ---------- where a wheeled aeroplane stands in the water ----------
// Round each wheel or leg that is in it (and along the belly, floating): a thin broken line of foam where water and tyre
// meet, darker water round that, slow ripples while it stands, and a clearer, tinted patch so that the sunk part is seen
// through the water's colour. All drawn by the water itself (the sea's material and the lakes'), like the
// hull's line above; set each frame by plane/touch.js.
export const SPOTS = 5;
// One array for all of it (a fragment shader has only so many buffers): a spot's x, z and the way it is long (cos, sin);
// then each spot's half length and width (m), how much of it there is and how fast it moves; then how far it reaches under;
// then the circle looked at (x, z, radius)
const at = (n, make) => Array.from({ length: n }, make), V4 = () => new THREE.Vector4();
const spot = at(SPOTS, V4), size = at(SPOTS, () => new THREE.Vector4(0.1, 0.1, 0, 0)), sunk = at(SPOTS, V4), round = V4();
// The aeroplanes' shadows (below) are in the same array, a fragment shader having only so many buffers: each stroke's from and
// to (x, z); then its half width, softness and strength; then the circle round our own, and how many others there are
export const OWN_STROKES = 3, OTHERS = 3;
const N = OWN_STROKES + 2 * OTHERS;
const line = at(N, V4), look = at(N, V4), near = V4();
const uAll = uniformArray([...spot, ...size, ...sunk, round, ...line, ...look, near]), uTime = uniform(0);
const SIZE = SPOTS, SUNK = 2 * SPOTS, ROUND = 3 * SPOTS, LINE = ROUND + 1, LOOK = LINE + N, NEAR = LOOK + N;
// i: which; len, wid: half sizes (m); k: how much (0: none); v: its speed over the water (m/s); h: how far it reaches under (m)
export function wadeSpot(i, x, z, fx, fz, len, wid, k, v, h = 0) { spot[i].set(x, z, fx, fz); size[i].set(len, wid, k, v); sunk[i].x = h; }
// round: what is looked at at all, a circle (x, z, its radius; 0: nothing)
export function wadeRound(x, z, r, t) { round.set(x, z, r, 0); uTime.value = t % 1000; }
export const wadeNow = () => ({ spots: size.filter(s => s.z > 0).length, round: round.z, shadow: craftNow().own, at: spot.map((s, i) => [s.x, s.y, size[i].x, size[i].y, size[i].z]) });
// at a point of the water's surface: (foam, dark, the clear patch), each 0 to 1
export const wadeWater = noise => Fn(() => {
    const out = vec3(0).toVar(), uRound = uAll.element(int(ROUND));
    If(uRound.z.greaterThan(0.01).and(length(positionWorld.xz.sub(uRound.xy)).lessThan(uRound.z)), () => {
        const p = positionWorld.xz, grain = texture(noise, p.div(0.9).add(uTime.mul(0.05))).level(0).r, fine = texture(noise, p.div(0.31).sub(uTime.mul(0.09))).level(0).g;
        let foam = float(0), dark = float(0), clear = float(0);
        for (let i = 0; i < SPOTS; i++) {
            const A = uAll.element(int(i)), B = uAll.element(int(SIZE + i)), d = p.sub(A.xy), a = d.x.mul(A.z).add(d.y.mul(A.w)), b = d.y.mul(A.z).sub(d.x.mul(A.w));
            // (how far outside its outline, in metres, near enough)
            const e = length(vec2(a.div(B.x), b.div(B.y))).sub(1).mul(B.y.add(B.x).mul(0.5)), k = B.z, fast = clamp(B.w.div(6), 0, 1);
            const line = ss(fast.mul(0.12).add(0.08), 0.0, abs(e.sub(0.03))).mul(ss(0.25, 0.62, grain.mul(0.55).add(fine.mul(0.45)).add(fast.mul(0.1))));
            const ripple = max(sin(e.mul(19).sub(uTime.mul(5.5)).add(grain.mul(3))), 0).pow(6).mul(ss(1.3, 0.15, e)).mul(ss(0.05, 0.18, e)).mul(fast.oneMinus().mul(0.45));
            foam = max(foam, max(line, ripple).mul(k));
            dark = max(dark, ss(0.5, 0.06, e).mul(ss(-0.05, 0.08, e)).mul(k));
            // (the sunk part is seen where the eye's ray, going on under the surface, meets it: not where it stands)
            const H = uAll.element(int(SUNK + i)).x, on = p.sub(cameraPosition.xz).div(max(cameraPosition.y.sub(positionWorld.y), 0.3));
            for (const t of [0.2, 0.5, 0.85]) {
                const q = d.add(on.mul(H.mul(t))), qa = q.x.mul(A.z).add(q.y.mul(A.w)), qb = q.y.mul(A.z).sub(q.x.mul(A.w));
                clear = max(clear, ss(0.07, -0.02, length(vec2(qa.div(B.x), qb.div(B.y))).sub(1).mul(B.y.add(B.x).mul(0.5))).mul(k));
            }
        }
        out.assign(vec3(foam, dark, clear));
    });
    return out;
})();
// ---------- an aeroplane's shadow on the water ----------
// The open water takes no shadow from the sun's shadow map, and without one there is no telling how high one is over it. So it
// draws it itself: a few strokes laid down along the sun's rays, sharp where the wheels touch, softer and paler the higher the
// aeroplane, gone at about 150 m. Our own has three (fuselage, wing, tailplane), the nearest other players two each
// (fuselage and wing). Set each frame by plane/touch.js.
export function craftStroke(i, ax, az, bx, bz, r, soft, k) { line[i].set(ax, az, bx, bz); look[i].set(r, soft, k, 0); }
// round our own: a circle (x, z, radius; 0: none); others: how many of the other aircraft are set
export function craftRound(x, z, r, others) { near.set(x, z, r, others); }
export const craftNow = () => ({ own: near.z > 0 ? look[0].z : 0, others: near.w });
// at a point of the water's surface, how much of the sun an aeroplane takes from it (0 to 1)
export const craftShadow = () => Fn(() => {
    const out = float(0).toVar(), p = positionWorld.xz, o = uAll.element(int(NEAR));
    const stroke = i => {
        const S = uAll.element(int(LINE + i)), L = uAll.element(int(LOOK + i)), ab = S.zw.sub(S.xy), pa = p.sub(S.xy), t = clamp(dot(pa, ab).div(max(dot(ab, ab), 1e-4)), 0, 1);
        out.assign(max(out, ss(L.x.add(L.y), L.x.sub(L.y), length(pa.sub(ab.mul(t)))).mul(L.z)));
    };
    If(o.z.greaterThan(0.01).and(length(p.sub(o.xy)).lessThan(o.z)), () => { for (let i = 0; i < OWN_STROKES; i++) stroke(i); });
    If(o.w.greaterThan(0.5), () => { for (let i = OWN_STROKES; i < N; i++) stroke(i); });
    return out;
})();
// the hull's own material: wet, darker and a little shinier, to a hand's breadth above the water beside it
export function wetHull(m, noise) {
    const L = localOf(positionWorld.xz), up = positionWorld.y.sub(uLevel.x.add(uLevel.y.mul(L.x)).add(uLevel.z.mul(L.y)));
    const n = texture(noise, vec2(L.y.div(4.1).add(uT.mul(0.003)), L.x.div(4.1))).level(0).g, top = mix(float(D.wet.min), float(D.wet.max), ss(0.3, 0.7, n));
    const wet = ss(top.add(D.wet.soft / 2), top.sub(D.wet.soft / 2), up).mul(step(OFF / 2, uLevel.x));
    m.colorNode = materialColor.mul(mix(float(1), float(D.wet.color), wet)); m.roughnessNode = materialRoughness.mul(mix(float(1), float(D.wet.rough), wet));
    return m;
}
// each frame while it floats: h(x, z) the water's height, right and up the way its right side and its top point, v its speed over the
// water, spray the hull's spray numbers (between spray.v the bow wave takes over); contact: the picture's contact
// shading already darkens the water beside it
export function lineFrame(pos, right, up, h, v, spray, t, contact) {
    const l = Math.hypot(right.x, right.z) || 1, rx = right.x / l, rz = right.z / l, a = Math.max(0, Math.min(1, (v - spray.v[0]) / (spray.v[1] - spray.v[0])));
    const y = h(pos.x, pos.z), at = (r, b) => h(pos.x + rx * r - rz * b, pos.z + rz * r + rx * b);
    uAt.value.set(pos.x, pos.z, rx, rz); uT.value = t % 1000;
    uLevel.value.set(y, (at(1, 0) - at(-1, 0)) / 2, (at(0, 2) - at(0, -2)) / 4);
    uK.value.set(ready ? 1 - a * a * (3 - 2 * a) : 0, Math.min(D.foam.most, D.foam.speed * v), D.foam.close * Math.min(1, v / 5));
    uUp.value.set(up.x, up.y, up.z, up.x * pos.x + up.y * pos.y + up.z * pos.z);
    uDark.value = contact ? D.patch.contact : D.patch.k;
}
export function noLine() { uK.value.x = 0; uLevel.value.x = OFF; }
// what is drawn now, for the tests
export const lineNow = () => ({ ready, k: uK.value.x, wide: uK.value.y, level: uLevel.value.x });
