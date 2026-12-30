import * as THREE from "three";
import { attribute, cameraPosition, clamp, dot, float, length, max, mix, normalLocal, normalize, positionLocal, positionWorld, sin, smoothstep, texture, uv, varying, vec2, vec3, vec4 } from "three/tsl";
import { noiseTex } from "./sea.js";
import { lightAt, tallHaze } from "../world/epicland.js";
import { rng } from "../util.js";
import { makeCliff } from "./icecliff.js";

// ---------- a frozen water: floes, the broken front of a glacier, and the light over it at night ----------
// The bergs are solids (world/bergs.js), drawn as the island's rock is, in ice (world/isleskin.js). This is what is too small or too thin
// for that: the floes and the brash between them, the towers behind the glacier's edge, and the aurora.
function slab(sides, r) {
    // (a flat piece with a broken edge, its top a little smaller than its waterline)
    const pos = [0, 1, 0], idx = [], k = Array.from({ length: sides }, () => 0.72 + r() * 0.5);
    for (const [y, s] of [[1, 0.93], [0.25, 1], [-1.6, 0.86]]) for (let i = 0; i < sides; i++) { const a = i / sides * 6.2832; pos.push(Math.cos(a) * k[i] * s, y, Math.sin(a) * k[i] * s); }
    for (let i = 0; i < sides; i++) { const n = (i + 1) % sides; idx.push(0, 1 + n, 1 + i); for (const o of [0, sides]) idx.push(1 + o + i, 1 + o + n, 1 + o + sides + i, 1 + o + n, 1 + o + sides + n, 1 + o + sides + i); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); const f = g.toNonIndexed(); f.computeVertexNormals(); return f;
}
// a tooth of broken ice: a ragged foot, shoulders, and a point off its middle
function tooth(sides, r) {
    const pos = [], idx = [], ring = [[-0.25, 1], [0.3, 0.7], [0.66, 0.42]];
    for (const [y, s] of ring) for (let i = 0; i < sides; i++) { const a = (i + 0.5 * r()) / sides * 6.2832, k = s * (0.65 + r() * 0.7); pos.push(Math.cos(a) * k, y + (r() - 0.5) * 0.22, Math.sin(a) * k); }
    pos.push((r() - 0.5) * 0.7, 1, (r() - 0.5) * 0.7);
    for (let j = 0; j + 1 < ring.length; j++) for (let i = 0; i < sides; i++) { const a = j * sides + i, b = j * sides + (i + 1) % sides; idx.push(a, a + sides, b, b, a + sides, b + sides); }
    for (let i = 0; i < sides; i++) idx.push((ring.length - 1) * sides + i, ring.length * sides, (ring.length - 1) * sides + (i + 1) % sides);
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); const f = g.toNonIndexed(); f.computeVertexNormals(); return f;
}
function iceMaterial(V) {
    const m = new THREE.MeshStandardNodeMaterial({ metalness: 0, roughness: 0.55 }), W = positionWorld, n = (k, ch = "r") => texture(noiseTex, W.xz.div(k))[ch], up = varying(normalLocal.y);
    const l = varying(lightAt(V.U, attribute("aAt", "vec3").xz.add(V.U.at)));
    const top = mix(vec3(0.8, 0.86, 0.92), vec3(0.62, 0.72, 0.8), n(7, "g")), side = mix(vec3(0.16, 0.46, 0.62), vec3(0.5, 0.74, 0.86), n(3.1)), wet = smoothstep(0.35, -0.5, W.y);
    const c = mix(side, top, smoothstep(0.35, 0.8, up));
    m.colorNode = vec4(mix(c, vec3(0.05, 0.3, 0.38), wet.mul(0.7)).mul(l), 1); m.emissiveNode = side.mul(l).mul(0.05).mul(V.U.night.oneMinus()); m.hazeNode = tallHaze;
    return m;
}
function strewn(V, m, name, list, geo, far) {
    const g = new THREE.InstancedBufferGeometry(), n = list.length; for (const k of ["position", "normal"]) g.setAttribute(k, geo.attributes[k]);
    g.setAttribute("aAt", new THREE.InstancedBufferAttribute(Float32Array.from(list.flatMap(q => q.slice(0, 3))), 3)); g.setAttribute("aIs", new THREE.InstancedBufferAttribute(Float32Array.from(list.flatMap(q => q.slice(3, 7))), 4)); g.instanceCount = n;
    const me = new THREE.Mesh(g, m); me.position.set(V.isle.X, 0, V.isle.Z); me.frustumCulled = false; me.receiveShadow = true; me.name = name; me.userData.far = far; V.group.add(me); return me;
}
// aIs: turned, wide, high, long
function placed(m, far) {
    const A = attribute("aAt", "vec3"), I = attribute("aIs", "vec4"), c = I.x.cos(), s = I.x.sin(), p = positionLocal.mul(vec3(I.y, I.z, I.w)), n = normalLocal.div(vec3(I.y, I.z, I.w)), turn = v => vec3(v.x.mul(c).add(v.z.mul(s)), v.y, v.z.mul(c).sub(v.x.mul(s)));
    const show = smoothstep(far, far * 0.8, length(cameraPosition.xz.sub(A.xz).sub(m.userData.at)));
    m.positionNode = A.add(turn(p).mul(show)); m.normalNode = varying(normalize(turn(n))).transformDirection(cameraViewMatrix); return m;
}
import { cameraViewMatrix } from "three/tsl";
export function makeIce(V) {
    const D = V.isle.D, I = D.ice, C = V.isle.C, r = rng(D.seed + 31), T = V.T.trees.imp > 4500 ? 1 : 0.6, meshes = [], mats = [];
    const lane = (x, z, m) => I.lanes.some(([a, b, brg, L, w]) => { const t = brg * Math.PI / 180, dx = x - a, dz = z - b, along = dx * Math.sin(t) - dz * Math.cos(t), over = dx * Math.cos(t) + dz * Math.sin(t); return Math.abs(along) < L / 2 && Math.abs(over) < w + m; });
    const floes = [], brash = [];
    for (const F of I.floes) for (let i = 0, n = Math.round(F.n * T); i < n; i++) {
        const a = r() * 6.2832, d = Math.sqrt(r()) * F.r, x = F.at[0] + Math.cos(a) * d, z = F.at[1] + Math.sin(a) * d, s = F.brash ? 0.5 + r() ** 2 * 2.4 : 3 + r() ** 2.4 * 17; if (C.ground(x, z) > -2.5 || (!F.brash && lane(x, z, s))) continue;
        (F.brash ? brash : floes).push([x, 0, z, r() * 6.2832, s, F.brash ? 0.25 + r() * 0.35 : 0.5 + r() * 0.75, s * (0.7 + r() * 0.6)]);
    }
    const mat = far => { const m = iceMaterial(V); m.userData.at = vec2(V.isle.X, V.isle.Z); mats.push(m); return placed(m, far); };
    meshes.push(strewn(V, mat(5200), "floes", floes, slab(9, r), 5200), strewn(V, mat(1300), "brash", brash, slab(6, r), 1300));
    // towers of broken ice along the glacier's edge, taller in the middle, and more of them behind it
    const front = [], [fx, fz] = I.front.at, long = I.front.step * (I.front.kinds.length - 1);
    for (let i = 0, n = Math.round(I.front.towers * T * 1.6); i < n; i++) {
        const u = r(), x = fx - 30 + u * (long + 60), z = fz - 75 - r() ** 1.8 * 210, h = C.ground(x, z); if (h < 6 || C.frozen(x, z, h) < 0.6) continue; const s = 3.5 + r() * 7, tall = (5 + r() * 11) * (0.6 + 0.8 * Math.sin(u * Math.PI));
        front.push([x, h - 4, z, r() * 6.2832, s, tall, s * (0.6 + r() * 0.7)]);
    }
    meshes.push(strewn(V, mat(9000), "seracs", front, tooth(6, r), 9000));
    for (const me of makeCliff(V, mat, strewn, slab)) { meshes.push(me); mats.push(me.material); }
    // the light at night: curtains high over the ice
    if (V.T.triplanar !== false) {
        const N = 90, pos = [], uvs = [], idx = []; for (let k = 0, b = 0; k < 3; k++) { for (let i = 0; i <= N; i++) { const t = i / N, x = (t - 0.5) * 21000, z = -7600 - k * 1500 + Math.sin(t * 7 + k * 2) * 1500 + Math.sin(t * 17 + k) * 420; for (const v of [0, 1]) { pos.push(x, 2300 + k * 260 + v * (2600 + k * 300), z - v * 500); uvs.push(t, v); } if (i) idx.push(b - 2, b, b - 1, b - 1, b, b + 1); b += 2; } }
        const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2)); g.setIndex(idx);
        const t = V.U.time, q = uv(), ray = texture(noiseTex, vec2(q.x.mul(9).add(t.mul(0.0011)), 0.3)).r.mul(0.55).add(texture(noiseTex, vec2(q.x.mul(31).sub(t.mul(0.0024)), 0.7)).g.mul(0.45)), slow = texture(noiseTex, vec2(q.x.mul(1.3).sub(t.mul(0.0007)), 0.1)).g;
        const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false, toneMapped: false }), a = smoothstep(0.3, 0.75, ray).mul(smoothstep(0.34, 0.62, slow)).mul(smoothstep(0, 0.06, q.y)).mul(smoothstep(1, 0.12, q.y)).mul(smoothstep(0, 0.12, q.x)).mul(smoothstep(1, 0.88, q.x));
        m.colorNode = mix(vec3(0.12, 0.95, 0.42), vec3(0.42, 0.2, 0.75), smoothstep(0.25, 0.9, q.y)).mul(a).mul(V.U.night).mul(0.34); m.opacityNode = clamp(a.mul(V.U.night), 0, 1);
        const me = new THREE.Mesh(g, m); me.position.set(V.isle.X, 0, V.isle.Z); me.frustumCulled = false; me.renderOrder = -1; me.name = "aurora"; me.userData.night = true; V.group.add(me); meshes.push(me); mats.push(m);
    }
    return { meshes, mats };
}
export function iceFrame(V) { for (const m of V.ice.meshes) m.visible = m.userData.night ? V.U.night.value > 0.02 && V.near < 16000 : V.near < m.userData.far; }
export function dropIce(I) { for (const m of I.mats) m.dispose(); }
