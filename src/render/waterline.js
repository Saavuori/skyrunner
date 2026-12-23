import * as THREE from "three";
import { Fn, If, abs, clamp, float, materialColor, materialRoughness, max, min, mix, positionWorld, step, texture, uniform, vec2 } from "three/tsl";
import { WATERLINE as D } from "../data/hull.js";
import { whenAsset } from "../assets.js";

// ---------- where a floating hull meets the water ----------
// A thin broken line of foam and a darker patch in the water round the hull, and a wet edge up its sides, so that it
// is seen to lie in the water and not on it. The foam and the patch are drawn by the water itself (the sea's material
// and the lakes' call hullWater), so they ride its waves and cost no draw. How far a point is from the hull is read
// from a small picture made from the model (its outline at two depths: red the deeper, green the shallower).
// uAt: the hull's x and z, and the way its right side points (x, z); uLevel: the water's height there and how it slopes
// to the right and aft; uK: how much of it there is, how much wider the foam is (m), how deep it lies between the outlines
const OFF = -1e4;
const uAt = uniform(new THREE.Vector4(0, 0, 1, 0)), uLevel = uniform(new THREE.Vector3(OFF, 0, 0)), uK = uniform(new THREE.Vector3()), uDark = uniform(D.patch.k), uT = uniform(0);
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
        const q = map.sample(L.div(vec2(D.map.size[0], D.map.size[1])).add(0.5)).level(0), d = mix(q.r, q.g, uK.z).mul(D.map.far);
        // its width and its gaps wander along the hull and slowly change; from afar both even out, before they shimmer
        const n = texture(noise, L.div(3.1).add(vec2(uT.mul(0.006), uT.mul(-0.004)))).level(0), near = ss(60, 15, dist), px = dist.mul(0.0011);
        const w = mix(float(D.foam.w), mix(float(D.foam.min), float(D.foam.max), ss(0.3, 0.7, n.g)), near).add(uK.y);
        const gaps = mix(float(0.5), ss(0.42, 0.58, n.r), near), edge = max(px, 0.012);
        const line = ss(w.add(edge), max(w.sub(edge), 0), d).mul(min(w.div(px), 1)).mul(gaps);
        const by = clamp(d.div(D.patch.r).oneMinus(), 0, 1);
        out.assign(vec2(line.mul(D.foam.k), by.mul(by).mul(uDark)).mul(uK.x));
    });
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
// each frame while it floats: h(x, z) the water's height, right the way its right side points, v its speed over the
// water, spray the hull's spray numbers (between spray.v the bow wave takes over); contact: the picture's contact
// shading already darkens the water beside it
export function lineFrame(pos, right, h, v, spray, t, contact) {
    const l = Math.hypot(right.x, right.z) || 1, rx = right.x / l, rz = right.z / l, a = Math.max(0, Math.min(1, (v - spray.v[0]) / (spray.v[1] - spray.v[0])));
    const y = h(pos.x, pos.z), at = (r, b) => h(pos.x + rx * r - rz * b, pos.z + rz * r + rx * b);
    uAt.value.set(pos.x, pos.z, rx, rz); uT.value = t % 1000;
    uLevel.value.set(y, (at(1, 0) - at(-1, 0)) / 2, (at(0, 2) - at(0, -2)) / 4);
    uK.value.set(ready ? 1 - a * a * (3 - 2 * a) : 0, Math.min(D.foam.most, D.foam.speed * v), Math.max(0, Math.min(1, (y - pos.y - D.map.y[0]) / (D.map.y[1] - D.map.y[0]))));
    uDark.value = contact ? D.patch.contact : D.patch.k;
}
export function noLine() { uK.value.x = 0; uLevel.value.x = OFF; }
// what is drawn now, for the tests
export const lineNow = () => ({ ready, k: uK.value.x, wide: uK.value.y, deep: uK.value.z, level: uLevel.value.x });
