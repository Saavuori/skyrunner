import * as THREE from "three";
import { attribute, cameraPosition, clamp, cos, dot, exp, float, length, min, mix, normalize, sin, smoothstep, step, texture, varying, vec2, vec3 } from "three/tsl";
import { uniform } from "./uniforms.js";
import { scene } from "./graphics.js";
import { asLight, cloudShade, hazeColor, hazeOf, lightU } from "./sky.js";
import { ALL_WAVES, SHORE, noiseTex, seaU, surfOf, waveNodes } from "./sea.js";
import { craftShadow } from "./waterline.js";
import { isleSunAt, sunAt } from "./hillsun.js";
import { SEA } from "../data/sea.js";
import { WAKE } from "../data/touch.js";
import { warmList } from "./warm.js";

// ---------- the foam behind a pair of floats ----------
// A narrow ribbon laid over the water where the floats have been: a row of it a metre, written once and then left to the
// shader, which widens it, breaks it up as it gets old, and lifts it on the same waves as the sea's own surface
// (render/sea.js waveNodes: its rows are places in the water at rest, as the sea's vertices are, so it rides with them).
// The sea's shader knows nothing of it, so it costs where it lies and nothing else: it is in the scene only while any of
// it is left.
const T = uniform(0), AT = uniform(new THREE.Vector3()), N = 64, M = 8, W = 12, GAP = -10;
// (the sea's rings are CELL of their distance apart: a wave shorter than their spacing does not move them, nor this)
const CELL = 2 * Math.PI / 224;
let S = null;
// (its shader made under the cover, not at the first take-off: render/warm.js)
warmList.add(() => S ? [S.me] : []);
const sstep = (a, b, x) => { const t = clamp(float(x).sub(a).div(float(b).sub(a)), 0, 1); return t.mul(t).mul(t.mul(-2).add(3)); };
function make() {
    const g = new THREE.BufferGeometry(), buf = new THREE.InterleavedBuffer(new Float32Array(N * M * W), W), idx = [];
    g.setAttribute("position", new THREE.Float32BufferAttribute(new Float32Array(N * M * 3), 3));
    ["wA", "wB", "wC"].forEach((k, i) => g.setAttribute(k, new THREE.InterleavedBufferAttribute(buf, 4, i * 4)));
    for (let r = 0; r < N; r++) for (let c = 0; c < M - 1; c++) { const a = r * M + c, b = ((r + 1) % N) * M + c; idx.push(a, b, a + 1, a + 1, b, b + 1); }
    g.setIndex(idx);
    // wA: the row's middle (x, z from the mesh), the water's level there, whether it has waves; wB: the way across it (x, z),
    // where across (-1 to 1); wC: when it was laid, how strong, how fast it goes
    const A = attribute("wA", "vec4"), B = attribute("wB", "vec4"), C = attribute("wC", "vec4");
    const age = T.sub(C.x).max(0), strong = C.y.lessThan(0).select(float(GAP), C.y.add(2.2).mul(exp(age.mul(C.z).mul(-0.05))).sub(2.2)), half = age.mul(WAKE.spread).add(WAKE.half);
    const lat = B.z.mul(0.9).mul(half), off = B.xy.mul(lat), x = A.x.add(off.x), z = A.y.add(off.y);
    const rest = vec2(x, z).add(AT.xz).sub(seaU.uOrigin), eye = cameraPosition.sub(AT);
    // the shore's say: the depth, and what it leaves of the wind's waves and the swell (render/sea.js localOf)
    const su = rest.add(seaU.uOrigin).sub(seaU.uShoreAt).div(seaU.uShoreSize).add(0.5), on = smoothstep(20, 400, min(min(su.x, su.x.oneMinus()), min(su.y, su.y.oneMinus())).mul(seaU.uShoreSize));
    const map = texture(SHORE.map.texture, su).level(0), H = SEA.shore, depth = float(8).sub(map.r.mul(12));
    const sh = sstep(seaU.uDb, H.feel, depth).oneMinus().mul(H.gain).add(1).mul(clamp(depth.div(seaU.uDb), 0, 1));
    const kw = mix(float(1), mix(float(H.lee.min), float(1), map.g).mul(sh), on), ks = mix(float(1), mix(float(H.lee.swellMin), float(1), map.b).mul(sh), on);
    const cell = length(vec2(x, z).sub(eye.xz)).max(3).mul(CELL);
    const wv = waveNodes(rest, ALL_WAVES, len => sstep(cell.mul(2.5), cell.mul(5), len), kw, ks, true);
    const sf = surfOf(rest.add(seaU.uOrigin), depth, map.g.max(map.b));
    const h = wv.h.add(sf.h.mul(on).mul(sstep(cell.mul(1.5), cell.mul(4), 8))).mul(A.w), d = wv.d.mul(A.w);
    const at = vec3(x.add(d.x), A.z.add(h).add(0.05), z.add(d.y));
    const m = asLight(new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, toneMapped: false, fog: false, side: THREE.DoubleSide }));
    // (a hair towards the eye, against flicker with the water it lies on)
    m.positionNode = mix(at, eye, 0.003);
    const p = varying(rest), it = varying(strong).clamp(0, 1.2), u = varying(B.z).abs().mul(0.9), deep = varying(mix(float(1), smoothstep(0.1, 0.5, depth), on.mul(A.w)));
    // (how far out from the middle, and how far back the floats have gone on since)
    const out_ = varying(lat), back = varying(age.mul(C.w));
    const world = varying(at.add(AT)), V = normalize(cameraPosition.sub(world)), dist = length(cameraPosition.sub(world));
    // two tracks, one behind each float, widening and running together; torn foam of two sizes turned against each other,
    // its edge soft over a range, a grain of a hand's breadth close to the eye, more holes than foam as it gets old
    const joined = smoothstep(WAKE.merge[0], WAKE.merge[1], back), centre = joined.oneMinus().mul(WAKE.track), wide = back.mul(0.07).add(0.55).add(joined.mul(0.5));
    const track = sstep(wide, wide.mul(0.2), out_.abs().sub(centre).abs()).mul(sstep(1, 0.75, u.div(0.9)));
    const fine = texture(noiseTex, vec2(p.x.mul(0.8).sub(p.y.mul(0.6)), p.x.mul(0.6).add(p.y.mul(0.8))).div(3.7)).level(1);
    const lace = texture(noiseTex, p.div(17.3)).level(1).r.mul(0.45).add(fine.r.mul(0.35)).add(fine.g.mul(0.2));
    const level = clamp(dist.div(12).log2(), 0, 5), crumb = texture(noiseTex, vec2(p.x.mul(0.6).add(p.y.mul(0.8)), p.y.mul(0.6).sub(p.x.mul(0.8))).div(0.83)).level(level).r.sub(0.5);
    const grain = texture(noiseTex, vec2(p.x.mul(0.6).add(p.y.mul(0.8)), p.y.mul(0.6).sub(p.x.mul(0.8))).div(2.3).add(0.31)).level(level.sub(1).max(0)).g.sub(0.5), patch = texture(noiseTex, p.div(41).add(0.37)).level(1).r.sub(0.5);
    const ragged = lace.add(grain.mul(0.55)).add(crumb.mul(0.5)).add(patch.mul(0.22)), edge = float(0.66).sub(it.mul(0.26)).add(track.oneMinus().mul(0.22));
    const foam = it.mul(1.8).min(1).mul(track.min(1)).mul(sstep(edge.sub(0.12), edge.add(0.16), ragged));
    // (never paint: it is bright in grains, its brightest about eight tenths of white)
    const speck = crumb.mul(1.1).add(grain.mul(0.6)).add(0.82).clamp(0.55, 1);
    const shade = cloudShade(world).oneMinus().mul(sunAt(world)).mul(isleSunAt(world)), light = mix(lightU.uShade, lightU.uFlat, shade);
    const col = light.mul(vec3(0.7, 0.73, 0.74)).mul(0.62).mul(speck).mul(craftShadow().mul(0.65).oneMinus());
    m.colorNode = mix(col, hazeColor(V.negate()), hazeOf(dist));
    m.opacityNode = clamp(foam.mul(deep).mul(0.95), 0, 1);
    const me = new THREE.Mesh(g, m); me.frustumCulled = false; me.renderOrder = -0.45; me.name = "wake strip"; me.userData.stream = true; me.userData.loose = true;
    // (in the scene for its first few frames, its rows showing nothing, so that its shader is asked for before the first
    // take-off; after that only while some of it is left)
    for (let o = 9; o < N * M * W; o += W) buf.array[o] = GAP;
    return { me, buf, head: 0, at: null, last: -1e9, warm: 10 };
}
function row(r, x, z, px, pz, level, waves, born, strong, fade, speed) {
    const B = S.buf.array;
    for (let c = 0; c < M; c++) {
        const o = (r * M + c) * W;
        B[o] = x - S.me.position.x; B[o + 1] = z - S.me.position.z; B[o + 2] = level; B[o + 3] = waves;
        B[o + 4] = px; B[o + 5] = pz; B[o + 6] = c / (M - 1) * 2 - 1; B[o + 7] = 0;
        B[o + 8] = born; B[o + 9] = strong; B[o + 10] = fade; B[o + 11] = speed;
    }
    S.buf.addUpdateRange(r * M * W, M * W); S.buf.needsUpdate = true;
}
// once a frame; a row more than this old is nothing
export function wakeFrame(dt) {
    if (!S) S = make();
    T.value += dt;
    S.warm = Math.max(0, S.warm - 1);
    const live = T.value - S.last < 5 || S.warm > 0;
    if (live && !S.me.parent) scene.add(S.me); else if (!live && S.me.parent) scene.remove(S.me);
    if (!live && T.value > 3000) dropWake();
}
// the floats are here (x, z), on water at `level` (waves: 1 on the moving sea), leaving foam this strong that goes this
// many times as fast as other wakes' does. Every frame they do: the newest row goes with them, a new one is begun each metre
export function wakeAt(x, z, level, waves, strong, fade, speed) {
    if (!S) return;
    if (T.value - S.last >= 5) { S.buf.array.fill(0); for (let o = 9; o < S.buf.array.length; o += W) S.buf.array[o] = GAP; S.buf.addUpdateRange(0, N * M * W); S.me.position.set(Math.round(x), 0, Math.round(z)); AT.value.copy(S.me.position); S.at = null; }
    let from = S.at, dx = from ? x - from.x : 0, dz = from ? z - from.z : 0, len = Math.hypot(dx, dz);
    // (off the water and on again further on: no ribbon joins the two)
    if (from && len > 8) { S.head = (S.head + 1) % N; row(S.head, from.x, from.z, from.px, from.pz, level, waves, T.value, GAP, fade, speed); from = null; }
    if (!from) { S.head = (S.head + 1) % N; row(S.head, x, z, 0, 0, level, waves, T.value, GAP, fade, speed); S.head = (S.head + 1) % N; S.at = { x, z, px: 0, pz: 0 }; }
    else if (len > 0.05) {
        const px = -dz / len, pz = dx / len;
        row(S.head, x, z, px, pz, level, waves, T.value, strong, fade, speed);
        if (len >= 1) { S.at = { x, z, px, pz }; S.head = (S.head + 1) % N; }
    }
    // (the row after the newest shows nothing: it parts the newest from the oldest)
    row((S.head + 1) % N, x, z, 0, 0, level, waves, T.value, GAP, fade, speed);
    S.last = T.value;
}
// a new flat frame (main.js reanchor)
export function shiftWake(mp, turn) {
    if (!S || !S.me.parent) return;
    const B = S.buf.array, was = S.me.position.clone(), p = new THREE.Vector3();
    mp(S.me.position); S.me.position.set(Math.round(S.me.position.x), 0, Math.round(S.me.position.z)); AT.value.copy(S.me.position);
    for (let o = 0; o < B.length; o += W) {
        mp(p.set(B[o] + was.x, 0, B[o + 1] + was.z)); B[o] = p.x - S.me.position.x; B[o + 1] = p.z - S.me.position.z;
        p.set(B[o + 4], 0, B[o + 5]).applyQuaternion(turn); B[o + 4] = p.x; B[o + 5] = p.z;
    }
    if (S.at) { mp(p.set(S.at.x, 0, S.at.z)); S.at.x = p.x; S.at.z = p.z; p.set(S.at.px, 0, S.at.pz).applyQuaternion(turn); S.at.px = p.x; S.at.pz = p.z; }
    S.buf.clearUpdateRanges(); S.buf.addUpdateRange(0, N * M * W); S.buf.needsUpdate = true;
}
export function dropWake() { T.value = 0; if (S) { S.last = -1e9; S.at = null; if (S.me.parent) scene.remove(S.me); } }
