import * as THREE from "three";
import { attribute, cameraPosition, cameraViewMatrix, cameraWorldMatrix, cos, dot, float, exp, fract, floor, length, luminance, max, min, mix, normalize, positionWorld, sin, smoothstep, texture, varying, vec2, vec3, vec4 } from "three/tsl";
import { uniform } from "./uniforms.js";
import { scene } from "./graphics.js";
import { asLight, lightU, skyUniforms } from "./sky.js";
import { wantAsset } from "../assets.js";
import { warmList } from "./warm.js";

// ---------- the body of a splash ----------
// Pieces of thrown water, each a picture of a sheet tearing into threads and drops (assets/splash/, made from noise by art/scripts/spray_atlas.py): four
// throws (rows) through four stages (columns), flying to the right; red and green: the surface's lean, blue: how thick,
// alpha: how much it covers. Each piece is thrown once, goes through its stages while it flies and is drawn out along its
// way, lit as the wake's foam is. One instanced draw; the oldest are used again. The fine drops and the mist round it are
// render/spray.js's.
const T = uniform(0), CARRY = uniform(new THREE.Vector3()), W = 16;
let S = null, atlas = null;
// (its shader made under the cover, not at the first splash: render/warm.js)
warmList.add(() => S ? [S.me] : []);
// until the picture comes (or if it never does): the same layout worked out here, small
function stand() {
    const N = 64, D = new Uint8Array(N * N * 16 * 4), hash = (x, y) => { const h = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return h - Math.floor(h); };
    const noise = (x, y) => { const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g); return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v; };
    for (let row = 0; row < 4; row++) for (let col = 0; col < 4; col++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const X = (x + 0.5) / N * 2 - 1, Y = (y + 0.5) / N * 2 - 1, r = Math.hypot(X * 0.95, Y * (1.25 + col * 0.2));
        const n = noise(X * 3 + row * 7, Y * 9 + col * 3) * 0.6 + noise(X * 8 + col, Y * 20 + row) * 0.4;
        const a = Math.max(0, Math.min(1, (n - 0.22 - col * 0.11 - r * r * 0.45) * 5)) * Math.max(0, Math.min(1, (0.9 - r) * 5));
        const k = ((row * N + y) * N * 4 + col * N + x) * 4;
        D[k] = 128 + X * 80; D[k + 1] = 128 - Y * 80; D[k + 2] = 255 * a * (1 - col * 0.25); D[k + 3] = 255 * a;
    }
    const t = new THREE.DataTexture(D, N * 4, N * 4);
    t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
    return t;
}
function make(cap) {
    const g = new THREE.InstancedBufferGeometry(), buf = new THREE.InstancedInterleavedBuffer(new Float32Array(cap * W), W);
    g.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    ["sA", "sB", "sC", "sD"].forEach((k, i) => g.setAttribute(k, new THREE.InterleavedBufferAttribute(buf, 4, i * 4))); g.instanceCount = 0;
    // sA: from where, and when; sB: how fast, and for how long; sC: its half height, how much it grows, how many times as long
    // as high, which row; sD: the water's height, how thick, mirrored (-1) or not, turned (rad)
    const A = attribute("sA", "vec4"), B = attribute("sB", "vec4"), C = attribute("sC", "vec4"), D = attribute("sD", "vec4"), p = attribute("position", "vec3");
    const t = T.sub(A.w), life = B.w.max(0.001), u = t.div(life).clamp(0, 1), live = B.w.greaterThan(0).and(t.greaterThanEqual(0)).and(t.lessThan(life));
    // (held back by the air, and falling: as a drop of render/spray.js, but heavy water)
    const k = float(0.9), held = exp(k.mul(t.max(0)).negate()), e = held.oneMinus().div(k), slip = t.sub(e);
    const at = A.xyz.add(B.xyz.mul(e)).sub(vec3(0, float(9.8).div(k), 0).mul(slip));
    const vel = B.xyz.mul(held).sub(vec3(0, float(9.8).div(k), 0).mul(held.oneMinus()));
    // its way across the view, as an eye going with the aeroplane sees it, turned a little
    const go = cameraViewMatrix.mul(vec4(vel.sub(CARRY), 0)).xy, w0 = go.div(length(go).max(0.001)), c = cos(D.w), s = sin(D.w), way = vec2(w0.x.mul(c).sub(w0.y.mul(s)), w0.x.mul(s).add(w0.y.mul(c)));
    // (its underside kept downwards, whichever way it goes; mirrored by chance)
    const flip = w0.x.lessThan(0).select(float(-1), float(1)).mul(D.z);
    // (no longer than the way it goes across the view in a fiftieth of a second, and never more than half again as long as
    // high: seen end on it is as short as it is wide, and not a blade)
    const size = live.select(C.x.add(C.y.mul(u)), float(0)), stretch = length(go).mul(0.02).div(size.max(0.01).mul(2)).add(1).min(C.z).min(1.5);
    const along = p.x.mul(size).mul(stretch), across = p.y.mul(size).mul(flip);
    const R = cameraWorldMatrix.mul(vec4(1, 0, 0, 0)).xyz, U = cameraWorldMatrix.mul(vec4(0, 1, 0, 0)).xyz;
    const X = R.mul(way.x).add(U.mul(way.y)), Y = U.mul(way.x).sub(R.mul(way.y));
    const m = asLight(new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }));
    m.positionNode = at.add(X.mul(along)).add(Y.mul(across));
    const f = varying(p.xy), age = varying(u), row = varying(C.w), thick = varying(D.y), level = varying(D.x), turn = varying(vec4(way, flip, 0));
    // (the two stages either side of where it is in its life, one going over into the other)
    const stage = age.mul(1.6).add(0.7).min(2.2), s0 = floor(stage), in_ = f.mul(0.5).add(0.5), cell = col => vec2(col.add(in_.x), row.add(float(1).sub(in_.y))).div(4);
    const base = texture(atlas);
    const px = mix(base.sample(cell(s0)), base.sample(cell(min(s0.add(1), 3))), fract(stage));
    // lit by the day's own light, as the wake's foam is (render/sea.js): by its lean, and brighter through where thin with the sun behind
    const R2 = cameraWorldMatrix.mul(vec4(1, 0, 0, 0)).xyz, U2 = cameraWorldMatrix.mul(vec4(0, 1, 0, 0)).xyz, eye = normalize(cameraPosition.sub(positionWorld));
    const nx = px.r.mul(2).sub(1), ny = px.g.mul(2).sub(1).mul(turn.z), nz = max(float(1).sub(nx.mul(nx)).sub(ny.mul(ny)), 0.05).sqrt();
    const n = normalize(R2.mul(turn.x.mul(nx).sub(turn.y.mul(ny))).add(U2.mul(turn.y.mul(nx).add(turn.x.mul(ny)))).add(eye.mul(nz)));
    const sunny = dot(n, skyUniforms.uSun).mul(0.55).add(0.55).clamp(0, 1), through = dot(eye.negate(), skyUniforms.uSun).max(0).pow(5).mul(float(1).sub(px.b.mul(0.7)));
    // (thrown water is near white from wherever it is looked at; warm when the sun is low. Its shape is its cover, the lean
    // and the thickness only shade it gently)
    const white = mix(vec3(luminance(lightU.uFlat)), lightU.uFlat, 0.55).mul(0.42).mul(smoothstep(0.55, 0.12, skyUniforms.uSun.y).mul(0.7).add(1));
    m.colorNode = white.mul(mix(float(1.08), float(0.9), px.b)).mul(mix(float(0.94), float(1.08), sunny)).mul(through.mul(0.5).add(1))
        .mul(mix(vec3(1), vec3(0.9, 0.93, 0.98), smoothstep(0.55, 0.9, px.b)));
    const over = smoothstep(-0.05, 0.12, positionWorld.y.sub(level)), near = smoothstep(1, 5, length(cameraPosition.sub(positionWorld)));
    m.opacityNode = px.a.mul(thick).mul(smoothstep(0, 0.08, age)).mul(smoothstep(1, 0.45, age)).mul(over).mul(near).clamp(0, 1);
    const me = new THREE.Mesh(g, m); me.frustumCulled = false; me.renderOrder = 3; me.castShadow = me.receiveShadow = false; me.visible = false; me.name = "splash"; me.userData.air = true; me.userData.loose = true; me.visible = true;
    // (in the scene for its first few frames, though nothing shows, so that its shader is asked for before the first
    // splash; after that only while a piece lives)
    return { me, buf, cap, base, next: 0, until: 0, warm: 10, from: -1, n: 0 };
}
// in the scene, or out of it: a mesh there that draws nothing still costs
function present(live) { if (live && !S.me.parent) scene.add(S.me); else if (!live && S.me.parent) scene.remove(S.me); S.me.visible = live; S.me.geometry.instanceCount = live ? S.cap : 0; }
// once a frame, before any are thrown; cap: the most in the air at once
export function splashFrame(dt, cap, carry) {
    if (!atlas) {
        atlas = stand();
        wantAsset("splash.atlas").then(t => { if (!t) return; t.flipY = false; atlas = t; if (S) S.base.value = t; });
    }
    if (S && S.cap !== cap) { present(false); S.me.geometry.dispose(); S.me.material.dispose(); S = null; }
    if (!S) S = make(cap);
    CARRY.value.copy(carry);
    T.value += dt; if (T.value > 3000 && S.until <= T.value) { T.value = 0; dropSplash(); }
    S.warm = Math.max(0, S.warm - 1); present(S.until > T.value || S.warm > 0);
}
// one piece from (x, y, z) going (vx, vy, vz); half: its half height, grow: how much it gains, long: how many times as long,
// life (s), thick: how much it hides, level: the water's height, ago: thrown this long ago (s)
export function splashOne(x, y, z, vx, vy, vz, half, grow, long, life, thick, level, ago = 0) {
    if (!S) return;
    if (S.until <= T.value) S.me.position.set(Math.round(x), 0, Math.round(z));
    const B = S.buf.array, o = S.next * W;
    if (S.from < 0) S.from = S.next;
    S.next = (S.next + 1) % S.cap; S.n++;
    B[o] = x - S.me.position.x; B[o + 1] = y; B[o + 2] = z - S.me.position.z; B[o + 3] = T.value - ago;
    B[o + 4] = vx; B[o + 5] = vy; B[o + 6] = vz; B[o + 7] = life;
    B[o + 8] = half; B[o + 9] = grow; B[o + 10] = long; B[o + 11] = Math.floor(Math.random() * 4);
    B[o + 12] = level; B[o + 13] = thick; B[o + 14] = Math.random() < 0.3 ? -1 : 1; B[o + 15] = (Math.random() - 0.5) * 0.5;
    S.until = Math.max(S.until, T.value + life);
}
export function splashSend() {
    if (!S || S.from < 0) return;
    if (S.n >= S.cap) S.buf.addUpdateRange(0, S.cap * W);
    else { const one = Math.min(S.n, S.cap - S.from); S.buf.addUpdateRange(S.from * W, one * W); if (S.n > one) S.buf.addUpdateRange(0, (S.n - one) * W); }
    S.buf.needsUpdate = true; S.from = -1; S.n = 0;
}
// a new flat frame (main.js reanchor): what hangs in the air goes with it
const _p = new THREE.Vector3(), _v = new THREE.Vector3();
export function shiftSplash(mp, turn) {
    if (!S || S.until <= T.value) return;
    const B = S.buf.array, was = S.me.position.clone(); mp(S.me.position); S.me.position.set(Math.round(S.me.position.x), 0, Math.round(S.me.position.z));
    for (let i = 0; i < S.cap; i++) {
        const o = i * W; if (!B[o + 7]) continue;
        mp(_p.set(B[o] + was.x, 0, B[o + 2] + was.z)); B[o] = _p.x - S.me.position.x; B[o + 2] = _p.z - S.me.position.z;
        _v.set(B[o + 4], B[o + 5], B[o + 6]).applyQuaternion(turn); B[o + 4] = _v.x; B[o + 6] = _v.z;
    }
    S.buf.clearUpdateRanges(); S.buf.addUpdateRange(0, S.cap * W); S.buf.needsUpdate = true;
}
export function dropSplash() { if (S) { S.buf.array.fill(0); S.buf.clearUpdateRanges(); S.buf.addUpdateRange(0, S.cap * W); S.buf.needsUpdate = true; S.until = 0; present(false); } }
