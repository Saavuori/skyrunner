import * as THREE from "three";
import { attribute, cameraPosition, cameraViewMatrix, cameraWorldMatrix, dot, exp, float, length, max, mix, normalize, positionWorld, smoothstep, texture, varying, vec2, vec3, vec4 } from "three/tsl";
import { uniform } from "./uniforms.js";
import { scene } from "./graphics.js";
import { asLight, lightU, skyUniforms } from "./sky.js";
import { noiseTex } from "./sea.js";

// ---------- the water off skiing tyres ----------
// Drops and torn sheets thrown up by a wheel on the water (plane/touch.js says where and how, src/data/touch.js SPRAY how much).
// All of it is one instanced draw: each piece is thrown once and the vertex shader works out its whole way (thrown, held back by
// the air, falling), so nothing is moved on the processor. A drop is drawn out along its way and lit through from the sun's
// side; a sheet is torn by noise and thins as it goes. Gone at the water it fell from. The oldest are used again.
const T = uniform(0), CARRY = uniform(new THREE.Vector3()), W = 16;
let S = null;
function make(cap) {
    const g = new THREE.InstancedBufferGeometry(), buf = new THREE.InstancedInterleavedBuffer(new Float32Array(cap * W), W);
    g.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    ["sA", "sB", "sC", "sD"].forEach((k, i) => g.setAttribute(k, new THREE.InterleavedBufferAttribute(buf, 4, i * 4))); g.instanceCount = 0;
    // sA: from where, and when; sB: how fast, and for how long; sC: its half width, how much it grows, the air's hold (1/s), a sheet (1)
    // or a drop (0); sD: the water's height there, how thick, its own number, how much the air bears it up (m/s² off its fall: mist)
    const A = attribute("sA", "vec4"), B = attribute("sB", "vec4"), C = attribute("sC", "vec4"), D = attribute("sD", "vec4"), p = attribute("position", "vec3");
    const t = T.sub(A.w), life = B.w.max(0.001), u = t.div(life).clamp(0, 1), live = B.w.greaterThan(0).and(t.greaterThanEqual(0)).and(t.lessThan(life));
    const k = C.z.max(0.05), held = exp(k.mul(t.max(0)).negate()), e = held.oneMinus().div(k), slip = t.sub(e), fall = float(9.8).sub(D.w);
    const size = live.select(C.x.add(C.y.mul(u)), float(0)), at = A.xyz.add(B.xyz.mul(e)).sub(vec3(0, fall.div(k), 0).mul(slip));
    const vel = B.xyz.mul(held).sub(vec3(0, fall.div(k), 0).mul(held.oneMinus()));
    // drawn out along its way as an eye going with the aeroplane sees it
    const go = cameraViewMatrix.mul(vec4(vel.sub(CARRY), 0)).xy, sp = length(go).max(0.001), way = go.div(sp);
    const long = sp.mul(mix(float(0.012), float(0.028), C.w)).min(mix(float(0.16), float(0.75), C.w));
    const R = cameraWorldMatrix.mul(vec4(1, 0, 0, 0)).xyz, U = cameraWorldMatrix.mul(vec4(0, 1, 0, 0)).xyz;
    const along = p.x.mul(size.add(live.select(long, float(0)))), across = p.y.mul(size);
    const m = asLight(new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, toneMapped: false }));
    m.positionNode = at.add(R.mul(way.x.mul(along).sub(way.y.mul(across)))).add(U.mul(way.y.mul(along).add(way.x.mul(across))));
    const f = varying(p.xy), age = varying(u), kind = varying(C.w), own = varying(vec2(D.z.mul(7.31).fract(), D.z.mul(3.77).fract())), sheet = varying(D.y), level = varying(D.x);
    const r2 = dot(f, f).oneMinus().clamp(0, 1), n = texture(noiseTex, f.mul(0.31).add(own).add(vec2(0, age.mul(0.12)))).r.mul(0.6).add(texture(noiseTex, f.mul(0.83).add(own.yx)).g.mul(0.4));
    const drop = smoothstep(0, 0.75, r2).mul(own.x.mul(0.45).add(0.5)), torn = smoothstep(age.mul(0.25).add(0.4), age.mul(0.25).add(0.66), n.add(r2.mul(0.22))).mul(smoothstep(0, 0.7, r2));
    const eye = smoothstep(1, 6, length(cameraPosition.sub(positionWorld))), over = smoothstep(-0.02, 0.06, positionWorld.y.sub(level));
    // white water: by the sky all round, and by the sun most where it is looked at through (the drops light up against it)
    const to = normalize(positionWorld.sub(cameraPosition)), through = dot(to, skyUniforms.uSun).max(0).pow(5);
    // a little rainbow where the sun is behind the eye: some 40 to 43 degrees off the point opposite the sun, violet inside, red out
    const off = dot(to, skyUniforms.uSun).negate().clamp(-1, 1).acos().mul(57.3), hue = off.sub(39).div(4.6);
    const bow = smoothstep(0, 0.18, hue).mul(smoothstep(1, 0.82, hue)).mul(smoothstep(0.03, 0.12, skyUniforms.uSun.y)).mul(skyUniforms.uNight.oneMinus());
    const tone = hump => smoothstep(0.42, 0, hue.sub(hump).abs()), spectrum = vec3(tone(float(0.82)).add(tone(float(0.04)).mul(0.45)), tone(float(0.5)), tone(float(0.16)));
    const haze = varying(D.w.greaterThan(1).select(float(1), float(0)));
    const white = mix(lightU.uShade.mul(1.6), lightU.uFlat, float(0.6).add(through.mul(0.4)).add(own.x.mul(0.2)).add(haze.mul(0.4))).mul(vec3(0.36, 0.4, 0.43)).mul(float(1).add(through.mul(drop).mul(1.2)));
    m.colorNode = white.mul(bow.mul(0.22).oneMinus()).add(spectrum.mul(bow).mul(lightU.uFlat).mul(0.2));
    m.opacityNode = sheet.mul(mix(drop, torn, kind)).mul(smoothstep(0, 0.04, age)).mul(age.mul(age).oneMinus()).mul(eye).mul(over).mul(mix(float(1), float(0.55), skyUniforms.uNight)).clamp(0, 1);
    const me = new THREE.Mesh(g, m); me.frustumCulled = false; me.renderOrder = 3; me.castShadow = me.receiveShadow = false; me.visible = false; me.name = "spray"; me.userData.air = true; scene.add(me);
    return { me, buf, cap, next: 0, until: 0, warm: 3, from: -1, n: 0 };
}
// once a frame, before any are thrown; cap: the most in the air at once
export function sprayFrame(dt, cap, carry) {
    if (S && S.cap !== cap) { scene.remove(S.me); S.me.geometry.dispose(); S.me.material.dispose(); S = null; }
    if (!S) S = make(cap);
    CARRY.value.copy(carry);
    T.value += dt; if (T.value > 3000 && S.until <= T.value) { T.value = 0; dropSpray(); }
    // (there, though nothing shows, for its first few seconds, so that its shader is ready before the first touch)
    S.warm = Math.max(0, S.warm - dt); S.me.visible = S.until > T.value || S.warm > 0; S.me.geometry.instanceCount = S.me.visible ? S.cap : 0;
}
// one piece from (x, y, z) going (vx, vy, vz); half: its half width, grow: how much it gains, hold: the air's, thick: how much it
// hides, sheet: a torn sheet rather than a drop, level: the water's height, ago: thrown this long ago (s)
export function sprayOne(x, y, z, vx, vy, vz, half, grow, life, hold, thick, sheet, level, ago = 0, bear = 0) {
    if (!S) return;
    if (S.until <= T.value) S.me.position.set(Math.round(x), 0, Math.round(z));
    const B = S.buf.array, o = S.next * W;
    if (S.from < 0) S.from = S.next;
    S.next = (S.next + 1) % S.cap; S.n++;
    B[o] = x - S.me.position.x; B[o + 1] = y; B[o + 2] = z - S.me.position.z; B[o + 3] = T.value - ago;
    B[o + 4] = vx; B[o + 5] = vy; B[o + 6] = vz; B[o + 7] = life;
    B[o + 8] = half; B[o + 9] = grow; B[o + 10] = hold; B[o + 11] = sheet ? 1 : 0;
    B[o + 12] = level; B[o + 13] = thick; B[o + 14] = Math.random(); B[o + 15] = bear;
    S.until = Math.max(S.until, T.value + life);
}
// (only the new ones are sent)
export function spraySend() {
    if (!S || S.from < 0) return;
    if (S.n >= S.cap) S.buf.addUpdateRange(0, S.cap * W);
    else { const one = Math.min(S.n, S.cap - S.from); S.buf.addUpdateRange(S.from * W, one * W); if (S.n > one) S.buf.addUpdateRange(0, (S.n - one) * W); }
    S.buf.needsUpdate = true; S.from = -1; S.n = 0;
}
// a new flat frame (main.js reanchor): what hangs in the air goes with it
const _p = new THREE.Vector3(), _v = new THREE.Vector3();
export function shiftSpray(mp, turn) {
    if (!S || S.until <= T.value) return;
    const B = S.buf.array, was = S.me.position.clone(); mp(S.me.position); S.me.position.set(Math.round(S.me.position.x), 0, Math.round(S.me.position.z));
    for (let i = 0; i < S.cap; i++) {
        const o = i * W; if (!B[o + 7]) continue;
        mp(_p.set(B[o] + was.x, 0, B[o + 2] + was.z)); B[o] = _p.x - S.me.position.x; B[o + 2] = _p.z - S.me.position.z;
        _v.set(B[o + 4], B[o + 5], B[o + 6]).applyQuaternion(turn); B[o + 4] = _v.x; B[o + 6] = _v.z;
    }
    S.buf.clearUpdateRanges(); S.buf.addUpdateRange(0, S.cap * W); S.buf.needsUpdate = true;
}
export function dropSpray() { if (S) { S.buf.array.fill(0); S.buf.clearUpdateRanges(); S.buf.addUpdateRange(0, S.cap * W); S.buf.needsUpdate = true; S.until = 0; S.me.visible = false; } }
// for the tests: how many are in the air
export function sprayNow() { let n = 0; if (S) for (let i = 0; i < S.cap; i++) { const o = i * W; if (S.buf.array[o + 7] > 0 && T.value - S.buf.array[o + 3] < S.buf.array[o + 7]) n++; } return n; }
