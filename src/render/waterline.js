import * as THREE from "three";
import { Fn, If, abs, clamp, dot, float, materialColor, materialRoughness, max, min, mix, positionWorld, step, texture, uniform, vec2 } from "three/tsl";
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
// the hull's own material: wet, darker and a little shinier, to a hand's breadth above the water beside it
export function wetHull(m, noise) {
    const L = localOf(positionWorld.xz), up = positionWorld.y.sub(uLevel.x.add(uLevel.y.mul(L.x)).add(uLevel.z.mul(L.y)));
    const n = texture(noise, vec2(L.y.div(4.1).add(uT.mul(0.003)), L.x.div(4.1))).level(0).g, top = mix(float(D.wet.min), float(D.wet.max), ss(0.3, 0.7, n));
    const wet = ss(top.add(D.wet.soft / 2), top.sub(D.wet.soft / 2), up).mul(step(OFF / 2, uLevel.x));
    m.colorNode = materialColor.mul(mix(float(1), float(D.wet.color), wet)); m.roughnessNode = materialRoughness.mul(mix(float(1), float(D.wet.rough), wet));
    // (a loaded material's nodes are not in the key three.js finds its shader by: without its own it was given another
    // aircraft's, and stayed dry)
    m.customProgramCacheKey = () => "wetHull"; m.needsUpdate = true;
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
