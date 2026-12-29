import * as THREE from "three";
import { attribute, cameraPosition, cameraWorldMatrix, cos, dot, float, length, max, min, mix, positionWorld, sin, smoothstep, texture, varying, vec2, vec3, vec4 } from "three/tsl";
import { V3 } from "../util.js";
import { camera, scene } from "./graphics.js";
import { CL } from "./cloudfield.js";
import { noiseTex } from "./sea.js";
import { asLight } from "./sky.js";
import { paintedLight } from "./tone.js";

// ---------- fire, smoke, dust, thrown earth and water, for a crash ----------
// All of it is one draw with one material, whatever is in it, and the material is made ready while the aircraft still stands at the start
// (warmPuffs): the first crash asks the graphics card for nothing new. A sprite and a material for each puff, as it was, is a shader
// for three.js to write for each. The puffs are moved here (a few hundred, 0.1 to 0.2 ms), so that they can follow the pieces, stop at the ground and
// be sorted from back to front.
//   SOFT a round puff of smoke, dust or flame; STREAK a drop, a clod or a spark, drawn out along its way; FLAKE a bit of metal, turning over
export const SOFT = 0, STREAK = 1, FLAKE = 2, DROP = 1.25;   // (DROP: a STREAK drawn out only a little, as water is seen)
const W = 20;
let P = null;
export const puffsInfo = () => P ? { live: P.n, ready: P.ready, shown: P.me.visible, most: P.cap } : null;

function material() {
    // A: the place, the size (half its width); B: its turn, a number of its own, its age (0 to 1), its heat (0 to 1); C: its colour (sRGB),
    // how thick it is; D: where it is going (m/s), its kind; E: the ground's height under it
    const A = attribute("pA", "vec4"), B = attribute("pB", "vec4"), C = attribute("pC", "vec4"), D = attribute("pD", "vec4"), E = attribute("pE", "vec4"), p = attribute("position", "vec3");
    const R = cameraWorldMatrix.mul(vec4(1, 0, 0, 0)).xyz, U = cameraWorldMatrix.mul(vec4(0, 1, 0, 0)).xyz;
    const streak = D.w.greaterThan(0.5).and(D.w.lessThan(1.5)), flake = D.w.greaterThan(1.5);
    const go = vec2(dot(D.xyz, R), dot(D.xyz, U)).toVar(), sp = length(go).toVar(), way = streak.and(sp.greaterThan(0.05)).select(go.div(max(sp, 0.05)), flake.select(vec2(cos(B.x), sin(B.x)), vec2(1, 0))).toVar();
    // (a flake seen from its edge is a line)
    const long = D.w.greaterThan(1.1).select(min(sp.mul(0.014).div(max(A.w, 0.02)), 2.8), min(sp.mul(0.045).div(max(A.w, 0.02)), 9));
    const along = p.x.mul(streak.select(long.add(1), float(1))), across = p.y.mul(flake.select(cos(B.x.mul(2.7).add(B.y.mul(9))).abs().mul(0.9).add(0.1), float(1)));
    const m = asLight(new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, toneMapped: false }));
    m.positionNode = A.xyz.add(R.mul(way.x.mul(along).sub(way.y.mul(across)).mul(A.w))).add(U.mul(way.y.mul(along).add(way.x.mul(across)).mul(A.w)));
    const f = varying(p.xy), own = varying(B), col = varying(C), kind = varying(vec2(streak.select(float(1), float(0)), flake.select(float(1), float(0)))), sizeOf = varying(A.w), ground = varying(E.x);
    const r = length(f), soft = r.oneMinus().clamp(0, 1), seed = vec2(own.y.mul(7.31), own.y.mul(3.77)), c = cos(own.x), s = sin(own.x);
    const q = vec2(f.x.mul(c).sub(f.y.mul(s)), f.x.mul(s).add(f.y.mul(c)));
    // what billows: a big noise and a finer one, the finer moving through it as it ages; the puff is eaten away from its edge
    const big = t => texture(noiseTex, t.mul(0.17).add(seed)).r, fine = texture(noiseTex, q.mul(0.41).add(seed.yx).add(vec2(0, own.z.mul(0.12)))).r, n = big(q).mul(0.62).add(fine.mul(0.38)).toVar();
    const body = soft.mul(1.55).add(n.sub(0.5).mul(2.3)).sub(own.z.mul(0.42)).sub(0.2).toVar(), thick = smoothstep(0, 0.6, body);
    // its light: from the sun's side, by its roundness and by whether it is thicker towards the sun
    const sun = vec2(varying(dot(CL.uL, R)), varying(dot(CL.uL, U))), qs = vec2(sun.x.mul(c).sub(sun.y.mul(s)), sun.x.mul(s).add(sun.y.mul(c)));
    const lit = dot(f, sun).mul(0.45).add(n.sub(big(q.add(qs.mul(0.3)))).mul(3.6)).add(0.45).clamp(0, 1), day = CL.uAmbC.mul(0.5).add(CL.uSunC.mul(lit.mul(0.95)));
    // the flame in it: brightest where it is thickest, going out from the edges, yellow to orange to a dull red
    const hot = own.w.mul(n.mul(1.7).add(0.1)).mul(soft.mul(0.75).add(0.55)).clamp(0, 1.2).toVar();
    const flame = mix(mix(vec3(0.5, 0.03, 0.003), vec3(1, 0.2, 0.018), smoothstep(0.12, 0.5, hot)), vec3(1, 0.5, 0.12), smoothstep(0.6, 1.1, hot)).mul(hot.mul(hot)).mul(5.2);
    const hard = max(kind.x, kind.y), spark = vec3(1, 0.45, 0.12).mul(own.w.mul(own.w)).mul(14);
    m.colorNode = mix(paintedLight(col.rgb.mul(day)).add(flame), paintedLight(col.rgb.mul(CL.uAmbC.mul(0.6).add(CL.uSunC.mul(0.6)))).add(spark), hard);
    const drop = smoothstep(1, 0.35, r), bit = smoothstep(1, 0.9, max(f.x.abs(), f.y.abs().add(f.x.mul(own.y.sub(0.5)))));
    // (a puff doesn't end in a line where it goes into the ground, nor fills the view when the camera is in it)
    const low = smoothstep(0, max(sizeOf.mul(0.45), 0.05), positionWorld.y.sub(ground)), near = smoothstep(1, 7, length(positionWorld.sub(cameraPosition)));
    // (a bead of water close to the eye thins out too: a few would stand in the picture as white blobs)
    const bead = varying(D.w.greaterThan(1.1).and(D.w.lessThan(1.5)).select(float(1), float(0)));
    m.opacityNode = col.w.mul(mix(thick.mul(low.mul(0.85).add(0.15)).mul(near), mix(drop, bit, kind.y).mul(mix(float(1), smoothstep(3, 10, length(positionWorld.sub(cameraPosition))), bead)), hard)).clamp(0, 1);
    // The clouds are laid over the picture afterwards, as far as the depth says nothing stands before them: so the thick of the smoke is drawn
    // again into the depth alone, or the clouds behind it would show in front
    const d = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: true, colorWrite: false, fog: false, toneMapped: false });
    d.positionNode = m.positionNode; d.colorNode = vec4(0, 0, 0, 1); d.maskNode = m.opacityNode.greaterThan(0.2);
    return [m, d];
}
function make(cap) {
    const g = new THREE.InstancedBufferGeometry(), buf = new THREE.InstancedInterleavedBuffer(new Float32Array(cap * W), W);
    g.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    ["pA", "pB", "pC", "pD", "pE"].forEach((k, i) => g.setAttribute(k, new THREE.InterleavedBufferAttribute(buf, 4, i * 4))); g.instanceCount = 1;
    const [m, d] = material(), me = new THREE.Mesh(g, m), deep = new THREE.Mesh(g, d); me.add(deep); deep.renderOrder = 6.5; deep.name = "crash puffs' depth"; deep.frustumCulled = false;
    me.frustumCulled = false; me.renderOrder = 6; me.name = "crash puffs"; me.userData.everywhere = true; scene.add(me);
    const Q = { me, deep, buf, cap, n: 0, ready: false, at: new V3(), list: [], key: new Float32Array(cap), order: [] };
    // (asked for beside the game, and drawn only from when there is something to draw: render/engine.js)
    for (const o of [me, deep]) o.onReady = () => { delete o.onReady; if (me.onReady || deep.onReady) return; Q.ready = true; if (!Q.n) me.visible = false; };
    return Q;
}
// make the draw, and have its shader put together, before it is needed
export function warmPuffs(cap) {
    if (P && P.cap === cap) return;
    if (P) { scene.remove(P.me); P.me.geometry.dispose(); P.me.material.dispose(); P.deep.material.dispose(); }
    P = make(cap);
}
const R = (a, b) => a + (b - a) * Math.random();
// throw n puffs from `at`. Two numbers are least and most. v: the way they go (m/s), out: how differently, up: as much more upwards; size and grow
// (m, half the width: at first, and how much it gains), life (s), hold (the air's, 1/s), fall (m/s², less than 0 it rises), heat (0 to 1) and cool (s until it is out);
// ground(x, z): where it stops, or none; wind: how much of it it takes
export function throwPuffs(n, at, { kind = SOFT, v = null, out = 1, up = [0, 1], wide = 0.5, size = [1, 1], grow = [1, 2], life = [1, 2], hold = 1, fall = 0, heat = 0, cool = 1, color = [0.5, 0.5, 0.5], tint = 0.06, alpha = 0.6, ground = null, wind = 1 } = {}) {
    if (!P) return;
    for (let i = 0; i < n; i++) {
        // (no room: the oldest goes)
        if (P.list.length >= P.cap) { let o = 0, k = 0; P.list.forEach((q, j) => { const a = q.age / q.life; if (a > k) { k = a; o = j; } }); P.list.splice(o, 1); }
        const a = Math.random() * 6.283, r = Math.sqrt(Math.random()), t = 1 + R(-tint, tint), x = at.x + Math.cos(a) * r * wide, z = at.z + Math.sin(a) * r * wide, b = Math.random() * 6.283, o = out * Math.sqrt(Math.random());
        P.list.push({ kind, x, y: at.y + R(-0.3, 0.3) * wide, z, vx: (v ? v.x : 0) + Math.cos(b) * o, vy: (v ? v.y : 0) + R(up[0], up[1]), vz: (v ? v.z : 0) + Math.sin(b) * o, size: R(size[0], size[1]), grow: R(grow[0], grow[1]), age: 0, life: R(life[0], life[1]), hold, fall, heat, cool: cool * R(0.7, 1.3),
            r: color[0] * t, g: color[1] * t, b: color[2] * t, alpha, turn: Math.random() * 6.283, spin: kind === FLAKE ? R(-9, 9) : R(-0.5, 0.5), seed: Math.random(), floor: ground ? ground(x, z) : -1e4, wind, still: false });
    }
}
// each frame: w the wind (m/s: x, z)
export function puffsFrame(dt, w) {
    if (!P) return;
    const L = P.list, me = P.me;
    for (let i = L.length - 1; i >= 0; i--) {
        const q = L[i]; q.age += dt;
        if (q.age >= q.life) { L[i] = L[L.length - 1]; L.pop(); continue; }
        if (q.still) continue;
        const k = Math.exp(-q.hold * dt), wx = w.x * q.wind, wz = w.z * q.wind;
        q.vx = wx + (q.vx - wx) * k; q.vz = wz + (q.vz - wz) * k; q.vy = q.vy * k - q.fall * dt;
        q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; q.turn += q.spin * dt;
        // on the ground: smoke and dust roll out over it, a clod or a bit of metal lies
        const low = q.floor + (q.kind === SOFT ? 0.35 * (q.size + q.grow * Math.sqrt(q.age / q.life)) : 0.03);
        if (q.y < low) { q.y = low; if (q.kind === SOFT) q.vy = Math.abs(q.vy) * 0.1; else { q.still = true; q.vx = q.vy = q.vz = 0; } }
    }
    P.n = L.length;
    if (!P.ready) { me.visible = true; return; }
    if (!P.n) { me.visible = false; return; }
    // from back to front, told from a place near by so that the numbers are small
    const c = camera.position, O = P.order, K = P.key, B = P.buf.array; O.length = P.n;
    me.position.set(Math.round(c.x), Math.round(c.y), Math.round(c.z));
    for (let i = 0; i < P.n; i++) { const q = L[i]; O[i] = i; K[i] = (q.x - c.x) ** 2 + (q.y - c.y) ** 2 + (q.z - c.z) ** 2; }
    O.sort((a, b) => K[b] - K[a]);
    for (let i = 0; i < P.n; i++) {
        const q = L[O[i]], o = i * W, u = q.age / q.life, soft = q.kind === SOFT, h = q.heat ? Math.max(0, 1 - q.age / q.cool) * q.heat : 0;
        B[o] = q.x - me.position.x; B[o + 1] = q.y - me.position.y; B[o + 2] = q.z - me.position.z; B[o + 3] = q.size + q.grow * Math.sqrt(u);
        B[o + 4] = q.turn; B[o + 5] = q.seed; B[o + 6] = u; B[o + 7] = h;
        B[o + 8] = q.r; B[o + 9] = q.g; B[o + 10] = q.b; B[o + 11] = q.alpha * (soft ? Math.min(1, q.age * 9) * Math.pow(1 - u, 0.8) : Math.min(1, (1 - u) * 4));
        B[o + 12] = q.vx; B[o + 13] = q.vy; B[o + 14] = q.vz; B[o + 15] = q.kind; B[o + 16] = q.floor;
    }
    me.geometry.instanceCount = P.n; me.visible = true;
    P.buf.clearUpdateRanges(); P.buf.addUpdateRange(0, P.n * W); P.buf.needsUpdate = true;
}
export function hidePuffs() { if (P && P.ready) P.me.visible = false; }
export function dropPuffs() { if (P) { P.list.length = P.n = 0; if (P.ready) P.me.visible = false; } }
// a new flat frame (main.js reanchor)
const _v = new V3();
export function shiftPuffs(mp, turn) { if (P) for (const q of P.list) { mp(_v.set(q.x, q.y, q.z)); q.x = _v.x; q.z = _v.z; _v.set(q.vx, q.vy, q.vz).applyQuaternion(turn); q.vx = _v.x; q.vz = _v.z; } }
