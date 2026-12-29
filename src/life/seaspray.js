import * as THREE from "three";
import { attribute, cameraWorldMatrix, dot, exp, float, fract, luminance, min, mix, smoothstep, texture, varying, vec2, vec3, vec4 } from "three/tsl";
import { uniform } from "../render/uniforms.js";
import { scene } from "../render/graphics.js";
import { lightU, skyUniforms } from "../render/sky.js";
import { noiseTex } from "../render/sea.js";

// ---------- water in the air: breath and splashes ----------
// One draw for all of it. Each puff is thrown once and its whole way is worked out by the vertex shader (thrown, held back by the
// air, falling, carried by the wind), so a leap of thirty tonnes costs the processor what a drop does. The oldest are used again.
let S = null; const T = uniform(0), W = 16;
function make(cap) {
    const g = new THREE.InstancedBufferGeometry(), buf = new THREE.InstancedInterleavedBuffer(new Float32Array(cap * W), W);
    g.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2)); g.setIndex([0, 1, 2, 0, 2, 3]);
    ["sA", "sB", "sC", "sD"].forEach((k, i) => g.setAttribute(k, new THREE.InterleavedBufferAttribute(buf, 4, i * 4))); g.instanceCount = 0;
    // sA: from where, and when; sB: how fast, and for how long; sC: its size, how much it grows, the air's hold (1/s), its fall (m/s²);
    // sD: how thick, the wind (x, z), the height of the water
    const A = attribute("sA", "vec4"), B = attribute("sB", "vec4"), C = attribute("sC", "vec4"), D = attribute("sD", "vec4"), p = attribute("position", "vec3");
    const t = T.sub(A.w), life = B.w.max(0.001), u = t.div(life).clamp(0, 1), live = B.w.greaterThan(0).and(t.greaterThanEqual(0)).and(t.lessThan(life)), k = C.z.max(0.05), e = exp(k.mul(t.max(0)).negate()).oneMinus().div(k), slip = t.sub(e);
    const at = A.xyz.add(B.xyz.mul(e)).add(vec3(D.y, 0, D.z).mul(slip)).sub(vec3(0, C.w.div(k), 0).mul(slip)).toVar();
    const R = cameraWorldMatrix.mul(vec4(1, 0, 0, 0)).xyz, U = cameraWorldMatrix.mul(vec4(0, 1, 0, 0)).xyz, size = live.select(C.x.add(C.y.mul(u.sqrt())), float(0));
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, toneMapped: false });
    // thrown water is drawn out along its way across the view; a breath is not
    const water = C.w.greaterThan(5), slow = exp(k.mul(t.max(0)).negate()), vel = B.xyz.mul(slow).add(vec3(D.y, C.w.div(k).negate(), D.z).mul(slow.oneMinus())), q = vec2(dot(vel, R), dot(vel, U)).toVar(), sp = q.length().toVar();
    const go = water.and(sp.greaterThan(0.05)).select(q.div(sp.max(0.05)), vec2(1, 0)).toVar(), along = p.x.mul(water.select(min(sp.mul(0.16), 1.4).add(1), float(1)));
    m.positionNode = at.add(R.mul(go.x.mul(along).sub(go.y.mul(p.y)).mul(size))).add(U.mul(go.y.mul(along).add(go.x.mul(p.y)).mul(size)));
    // the water torn into sheets and drops, more and more as it goes; the breath a ragged mist
    const f = varying(p.xy), age = varying(u), wet = varying(water.select(float(1), float(0))), own = varying(vec2(fract(C.x.mul(37.7).add(A.x.mul(1.3))), fract(B.w.mul(29.3).add(A.z.mul(1.7)))));
    const thick = varying(D.x.mul(u.oneMinus()).mul(smoothstep(0, 0.08, u)).mul(smoothstep(-0.5, 0.15, at.y.sub(D.w)))), d = dot(f, f).oneMinus().clamp(0, 1).toVar();
    const n1 = texture(noiseTex, f.mul(vec2(0.13, 0.3)).add(own)).r.mul(0.55).add(texture(noiseTex, f.mul(vec2(0.5, 0.9)).add(own.yx)).r.mul(0.45)).toVar(), th = d.mul(-0.28).add(0.6).add(age.mul(0.17));
    const n2 = texture(noiseTex, f.mul(0.2).add(own)).r.mul(0.65).add(texture(noiseTex, f.mul(0.1).add(own.yx)).g.mul(0.35)).add(d.mul(0.12)), tb = age.mul(0.14).add(0.34);
    const sheet = min(thick.mul(1.7), 0.92).mul(smoothstep(th, th.add(0.2), n1)).add(thick.mul(0.07).mul(d).mul(d).mul(d)), mist = thick.mul(0.95).mul(smoothstep(0, 0.55, d)).mul(smoothstep(tb, tb.add(0.4), n2));
    // (as bright as the day that falls on it: white spray on a sea at dusk stood out like a lamp)
    m.colorNode = vec3(0.91, 0.95, 0.98).mul(mix(float(0.96), n1.mul(0.5).add(0.7), wet)).min(1).mul(mix(float(1), float(0.14), skyUniforms.uNight)).mul(luminance(lightU.uFlat).div(2.4).clamp(0.16, 1));
    m.opacityNode = mix(mist, sheet, wet).mul(smoothstep(0, 0.02, d));
    const me = new THREE.Mesh(g, m); me.frustumCulled = false; me.renderOrder = 2; me.visible = false; me.name = "sea spray"; me.userData.stream = true; scene.add(me);
    return { me, buf, cap, next: 0, until: 0 };
}
export const sprayCost = () => S && S.me.visible ? { draws: 1, triangles: S.cap * 2 } : { draws: 0, triangles: 0 };
export function sprayFrame(dt, cap) {
    if (S && S.cap !== cap) { scene.remove(S.me); S.me.geometry.dispose(); S.me.material.dispose(); S = null; }
    if (!S) S = make(cap);
    T.value += dt; if (T.value > 3000) { T.value = 0; dropSpray(); }
    S.me.visible = S.until > T.value; S.me.geometry.instanceCount = S.me.visible ? S.cap : 0;
}
// throw n puffs from (x, y, z): v the way they go, out how far apart, then size, growth, life, the air's hold, fall, thickness, wind, the water's height
export function puff(n, x, y, z, { v = [0, 1, 0], out = 1, wide = 0.2, size = 0.3, grow = 1, life = 1.5, hold = 1, fall = 9.8, thick = 0.4, wind = [0, 0], sea = -1e3 } = {}) {
    if (!S) return;
    const r = () => Math.random() - 0.5, B = S.buf.array;
    // (kept small numbers: counted from a place near the first of them)
    if (S.until <= T.value) S.me.position.set(Math.round(x), 0, Math.round(z));
    const X = x - S.me.position.x, Z = z - S.me.position.z;
    for (let i = 0; i < n; i++) {
        const o = S.next * W; S.next = (S.next + 1) % S.cap; const k = 0.55 + 0.9 * Math.random(), L = life * (0.7 + 0.6 * Math.random());
        B[o] = X + r() * wide * 2; B[o + 1] = y + r() * wide; B[o + 2] = Z + r() * wide * 2; B[o + 3] = T.value; B[o + 4] = v[0] * k + r() * out * 2; B[o + 5] = v[1] * k; B[o + 6] = v[2] * k + r() * out * 2; B[o + 7] = L;
        B[o + 8] = size * (0.7 + 0.6 * Math.random()); B[o + 9] = grow; B[o + 10] = hold; B[o + 11] = fall; B[o + 12] = thick; B[o + 13] = wind[0]; B[o + 14] = wind[1]; B[o + 15] = sea; S.until = Math.max(S.until, T.value + L);
    }
    S.buf.needsUpdate = true;
}
// a new flat frame, or the view closed: what hangs in the air is let go
export function dropSpray() { if (S) { S.buf.array.fill(0); S.buf.needsUpdate = true; S.until = 0; S.me.visible = false; } }
