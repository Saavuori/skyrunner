import { warmList } from "./warm.js";
import * as THREE from "three";
import { attribute, cameraPosition, cameraWorldMatrix, dot, exp, float, fract, length, max, mix, normalize, positionWorld, smoothstep, texture, varying, vec2, vec3, vec4 } from "three/tsl";
import { uniform } from "./uniforms.js";
import { scene } from "./graphics.js";
import { asLight, lightU, skyUniforms } from "./sky.js";
import { uCraftSun } from "./landlight.js";
import { noiseTex } from "./sea.js";

// ---------- soft puffs off the ground and the water ----------
// What a wheel throws up as it meets the ground, and a float as it meets the water (plane/touch.js says where, src/data/touch.js
// what of). One draw for all of it, as life/seaspray.js: each puff is thrown once and the vertex shader works out its whole way
// (thrown, held back by the air, sinking, carried by the wind). It is soft: torn by noise, thin at its rim, and gone where it
// meets the ground or comes up to the eye, so no card shows its edge. The oldest are used again.
const T = uniform(0), W = 20;
let S = null;
function make(cap) {
    const g = new THREE.InstancedBufferGeometry(), buf = new THREE.InstancedInterleavedBuffer(new Float32Array(cap * W), W);
    g.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    ["dA", "dB", "dC", "dD", "dE"].forEach((k, i) => g.setAttribute(k, new THREE.InterleavedBufferAttribute(buf, 4, i * 4))); g.instanceCount = 0;
    // dA: from where, and when; dB: how fast, and for how long; dC: its size, how much it grows, the air's hold (1/s), its fall
    // (m/s²); dD: its colour, how thick; dE: the wind (x, z), the ground's height there, its own number
    const A = attribute("dA", "vec4"), B = attribute("dB", "vec4"), C = attribute("dC", "vec4"), D = attribute("dD", "vec4"), E = attribute("dE", "vec4"), p = attribute("position", "vec3");
    const t = T.sub(A.w), life = B.w.max(0.001), u = t.div(life).clamp(0, 1), live = B.w.greaterThan(0).and(t.greaterThanEqual(0)).and(t.lessThan(life));
    const k = C.z.max(0.05), e = exp(k.mul(t.max(0)).negate()).oneMinus().div(k), slip = t.sub(e);
    const size = live.select(C.x.add(C.y.mul(u.sqrt())), float(0)), at0 = A.xyz.add(B.xyz.mul(e)).add(vec3(E.x, 0, E.y).mul(slip)).sub(vec3(0, C.w.div(k), 0).mul(slip));
    // (it rolls out over the ground, never into it)
    const at = vec3(at0.x, max(at0.y, E.z.add(size.mul(0.3))), at0.z);
    const R = cameraWorldMatrix.mul(vec4(1, 0, 0, 0)).xyz, U = cameraWorldMatrix.mul(vec4(0, 1, 0, 0)).xyz;
    const m = asLight(new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, toneMapped: false }));
    m.positionNode = at.add(R.mul(p.x.mul(size))).add(U.mul(p.y.mul(size)));
    const f = varying(p.xy), age = varying(u), own = varying(vec2(fract(E.w.mul(7.31)), fract(E.w.mul(3.77)))), wide = varying(size), low = varying(E.z), tint = varying(D.xyz);
    const thick = varying(D.w.mul(smoothstep(0, 0.05, u)).mul(u.oneMinus()).mul(u.mul(0.6).oneMinus()));
    const d = dot(f, f).oneMinus().clamp(0, 1).toVar(), n = texture(noiseTex, f.mul(0.17).add(own)).r.mul(0.6).add(texture(noiseTex, f.mul(0.41).add(own.yx).add(age.mul(0.05))).g.mul(0.4)).toVar();
    // torn more and more as it thins; soft at the rim, at the ground, and before the eye
    const torn = age.mul(0.16).add(0.3), body = smoothstep(0, 1, d).mul(smoothstep(torn, torn.add(0.42), n.add(d.mul(0.2))));
    const ground = smoothstep(-0.02, 1, positionWorld.y.sub(low).div(wide.mul(0.55).max(0.12))), eye = smoothstep(0.6, 3.5, length(cameraPosition.sub(positionWorld)));
    // lit as a ball of dust: its sunward side in the sun, the rest by the sky
    const face = normalize(R.mul(f.x).add(U.mul(f.y)).add(R.cross(U).mul(d.sqrt().add(0.2)))), sunny = dot(face, skyUniforms.uSun).mul(0.35).add(0.65).clamp(0, 1).mul(uCraftSun);
    m.colorNode = tint.mul(n.mul(0.35).add(0.82)).mul(mix(lightU.uShade, lightU.uFlat, sunny));
    m.opacityNode = thick.mul(1.9).min(0.95).mul(body).mul(ground).mul(eye).mul(mix(float(1), float(0.55), skyUniforms.uNight));
    const me = new THREE.Mesh(g, m); me.frustumCulled = false; me.renderOrder = 3; me.castShadow = me.receiveShadow = false; me.visible = false; me.name = "dust"; me.userData.air = true; scene.add(me); warmList.add(() => [me]);
    return { me, buf, cap, next: 0, until: 0, warm: 3 };
}
// once a frame, before any are thrown; cap: the most in the air at once
export function dustFrame(dt, cap) {
    if (S && S.cap !== cap) { scene.remove(S.me); S.me.geometry.dispose(); S.me.material.dispose(); S = null; }
    if (!S) S = make(cap);
    T.value += dt; if (T.value > 3000 && S.until <= T.value) { T.value = 0; dropDust(); }
    // (there, though nothing shows, for its first few seconds, so that its shader is ready before the first landing)
    S.warm = Math.max(0, S.warm - dt); S.me.visible = S.until > T.value || S.warm > 0; S.me.geometry.instanceCount = S.me.visible ? S.cap : 0;
}
// throw n puffs of kind K (src/data/touch.js KINDS) from (x, y, z), over ground at height `ground`: v the way they go, out how far
// apart they fly, wind (x, z), thick how much of the kind's own thickness
export function dust(n, K, x, y, z, { v = [0, 0, 0], out = 1, wind = [0, 0], ground = y, thick = 1, size = 1 } = {}) {
    if (!S || n <= 0) return;
    const r = () => Math.random() - 0.5, B = S.buf.array, from = S.next;
    // (kept small numbers: counted from a place near the first of them)
    if (S.until <= T.value) S.me.position.set(Math.round(x), 0, Math.round(z));
    const X = x - S.me.position.x, Z = z - S.me.position.z; n = Math.min(n, S.cap);
    for (let i = 0; i < n; i++) {
        const o = S.next * W, a = Math.random() * 6.283, on = 0.1 + 2 * Math.random(), s = out * Math.sqrt(Math.random()), L = K.life * (0.65 + 0.7 * Math.random()), q = size * (0.7 + 0.6 * Math.random());
        S.next = (S.next + 1) % S.cap;
        B[o] = X + r() * 0.35; B[o + 1] = y + Math.random() * 0.12; B[o + 2] = Z + r() * 0.35; B[o + 3] = T.value;
        B[o + 4] = v[0] * on + Math.cos(a) * s; B[o + 5] = v[1] + K.up * (0.3 + 1.1 * Math.random()); B[o + 6] = v[2] * on + Math.sin(a) * s; B[o + 7] = L;
        B[o + 8] = K.size[0] * q; B[o + 9] = K.size[1] * q; B[o + 10] = 2.2; B[o + 11] = K.fall * 2.2;
        const c = 0.9 + 0.2 * Math.random(); for (let j = 0; j < 3; j++) B[o + 12 + j] = K.colour[j] * c; B[o + 15] = K.thick * thick;
        B[o + 16] = wind[0]; B[o + 17] = wind[1]; B[o + 18] = ground; B[o + 19] = Math.random();
        S.until = Math.max(S.until, T.value + L);
    }
    // (only the new ones are sent)
    const one = Math.min(n, S.cap - from); S.buf.addUpdateRange(from * W, one * W); if (n > one) S.buf.addUpdateRange(0, (n - one) * W);
    S.buf.needsUpdate = true;
}
// a new flat frame (main.js reanchor): what hangs in the air goes with it. mp maps a point, turn turns a direction
const _p = new THREE.Vector3(), _v = new THREE.Vector3();
export function shiftDust(mp, turn) {
    if (!S || S.until <= T.value) return;
    const B = S.buf.array, was = S.me.position.clone(); mp(S.me.position); S.me.position.set(Math.round(S.me.position.x), 0, Math.round(S.me.position.z));
    for (let i = 0; i < S.cap; i++) {
        const o = i * W; if (!B[o + 7]) continue;
        mp(_p.set(B[o] + was.x, 0, B[o + 2] + was.z)); B[o] = _p.x - S.me.position.x; B[o + 2] = _p.z - S.me.position.z;
        _v.set(B[o + 4], B[o + 5], B[o + 6]).applyQuaternion(turn); B[o + 4] = _v.x; B[o + 6] = _v.z;
        _v.set(B[o + 16], 0, B[o + 17]).applyQuaternion(turn); B[o + 16] = _v.x; B[o + 17] = _v.z;
    }
    S.buf.clearUpdateRanges(); S.buf.addUpdateRange(0, S.cap * W); S.buf.needsUpdate = true;
}
export function dropDust() { if (S) { S.buf.array.fill(0); S.buf.clearUpdateRanges(); S.buf.addUpdateRange(0, S.cap * W); S.buf.needsUpdate = true; S.until = 0; S.me.visible = false; } }
// for the tests: how many hang in the air
export function dustNow() { let n = 0; if (S) for (let i = 0; i < S.cap; i++) { const o = i * W; if (S.buf.array[o + 7] > 0 && T.value - S.buf.array[o + 3] < S.buf.array[o + 7]) n++; } return n; }
