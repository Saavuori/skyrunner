import * as THREE from "three";
import { attribute, cameraPosition, cameraViewMatrix, float, length, max, mix, normalize, sin, smoothstep, uniform, varying, vec3, vec4 } from "three/tsl";
import { UP } from "../render/graphics.js";
import { srgbOut } from "../render/sky.js";
import { rng } from "../util.js";
import { addProp, dropProps, propsKitArrived } from "./props.js";
import { wantKit } from "./envkit.js";
import { lightAt, tallHaze } from "./epicland.js";
import { packColour, packReady, wantPack } from "./wildlife.js";

// ---------- what the hidden things look like ----------
// An island's `props` (src/data/epic.js): Blender models from assets/env (world/props.js draws them with the rest) and the
// pack's small ones (world/wildlife.js wantPack), all of those merged into one mesh. And its `glow`: plants whose lamps
// come on after dark. Finding them is src/finds.js.
const _q = new THREE.Quaternion(), _e = new THREE.Euler(), _m = new THREE.Matrix4(), RAD = Math.PI / 180;
export function makeFinds(V) {
    const I = V.isle, F = { owners: [], glow: null, camp: null };
    for (const p of I.D.props) {
        if (p.pack) continue;
        const [x, z] = p.at, y = (p.sea ? 0 : I.C.ground(x, z)) + (p.y || 0), t = p.tilt || [0, 0];
        _m.compose(new THREE.Vector3(I.X + x, y, I.Z + z), _q.setFromEuler(_e.set(t[0] * RAD, Math.PI - p.hdg * RAD, t[1] * RAD, "YXZ")), new THREE.Vector3().setScalar(p.s || 1));
        // (each its own owner, so only those near are looked through)
        const owner = { x: I.X + x, z: I.Z + z, R: 60 };
        addProp(owner, p.model, _m); F.owners.push(owner);
        wantKit(p.model).then(k => k && propsKitArrived());
    }
    wantPack().then(P => { if (P && !V.dead) F.ready = true; });
    if (I.D.glow && I.D.glow.length) F.glow = glowMesh(V);
    return F;
}
// the pack's props of the island, one mesh
function campMesh(V) {
    const I = V.isle, P = packReady(), pos = [], nrm = [], uvs = [], col = [], idx = [], v = new THREE.Vector3(), n = new THREE.Vector3(), nm = new THREE.Matrix3();
    for (const p of I.D.props) {
        const g = p.pack && P.models[p.pack]; if (!g) continue;
        const [x, z] = p.at, A = g.attributes, base = pos.length / 3;
        _m.compose(new THREE.Vector3(x, I.C.ground(x, z) + (p.y || 0), z), _q.setFromAxisAngle(UP, Math.PI - p.hdg * RAD), new THREE.Vector3().setScalar(p.s || 1)); nm.getNormalMatrix(_m);
        for (let i = 0; i < A.position.count; i++) { v.fromBufferAttribute(A.position, i).applyMatrix4(_m); n.fromBufferAttribute(A.normal, i).applyMatrix3(nm); pos.push(v.x, v.y, v.z); nrm.push(n.x, n.y, n.z); uvs.push(A.uv.getX(i), A.uv.getY(i)); col.push(A.aCol.getX(i), A.aCol.getY(i), A.aCol.getZ(i)); }
        for (let i = 0; i < g.index.count; i++) idx.push(g.index.getX(i) + base);
    }
    if (!idx.length) return null;
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nrm, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2)); g.setAttribute("aCol", new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeBoundingSphere();
    const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.85, metalness: 0, side: THREE.DoubleSide, alphaTest: 0.4 }), c = packColour();
    m.colorNode = c;
    const me = new THREE.Mesh(g, m); me.position.set(I.X, 0, I.Z); me.castShadow = me.receiveShadow = true; me.name = "epic camp"; V.group.add(me);
    return me;
}

// ---------- the plants that glow ----------
// a stalk with five drooping lamps: a few dozen triangles
function lampPlant() {
    const pos = [], nrm = [], lamp = [], idx = [], ball = new THREE.IcosahedronGeometry(1, 0).toNonIndexed(), bp = ball.attributes.position, r = rng(5);
    const tube = (a, b, w0, w1) => { const d = new THREE.Vector3().subVectors(b, a).normalize(), s = new THREE.Vector3(d.z + 0.3, 0.1, -d.x + 0.2).cross(d).normalize(), u = new THREE.Vector3().crossVectors(d, s), k = pos.length / 3; for (let i = 0; i < 4; i++) { const c = Math.cos(i * Math.PI / 2), q = Math.sin(i * Math.PI / 2), n = s.clone().multiplyScalar(c).addScaledVector(u, q); for (const [p, w] of [[a, w0], [b, w1]]) { pos.push(p.x + n.x * w, p.y + n.y * w, p.z + n.z * w); nrm.push(n.x, n.y, n.z); lamp.push(0); } } for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; idx.push(k + i * 2, k + j * 2, k + i * 2 + 1, k + j * 2, k + j * 2 + 1, k + i * 2 + 1); } };
    const V = (x, y, z) => new THREE.Vector3(x, y, z); let prev = V(0, -0.1, 0);
    for (const p of [V(0.05, 0.9, 0.02), V(0.16, 1.7, 0.1), V(0.42, 2.25, 0.2)]) { tube(prev, p, 0.05, 0.035); prev = p; }
    for (let i = 0; i < 6; i++) {
        const a = i * 1.05 + r(), h = 1.2 + i * 0.2, out = 0.45 + r() * 0.35, b = V(0.12 + Math.cos(a) * out, h + 0.12, 0.08 + Math.sin(a) * out), e = V(b.x + Math.cos(a) * 0.08, h - 0.2, b.z + Math.sin(a) * 0.08), s = 0.09 + r() * 0.06;
        tube(V(0.1, h, 0.06), b, 0.02, 0.015); tube(b, e, 0.015, 0.01);
        const k = pos.length / 3; for (let j = 0; j < bp.count; j++) { const x = bp.getX(j), y = bp.getY(j), z = bp.getZ(j); pos.push(e.x + x * s, e.y + y * s * 1.5, e.z + z * s); nrm.push(x, y, z); lamp.push(1); idx.push(k + j); }
    }
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nrm, 3)); g.setAttribute("aLamp", new THREE.Float32BufferAttribute(lamp, 1)); g.setIndex(idx);
    return g;
}
const uGlow = { on: uniform(0), at: uniform(new THREE.Vector3()), t: uniform(0) };
function glowMesh(V) {
    const I = V.isle, r = rng(I.D.seed + 1300), list = [], high = [];
    for (const g of I.D.glow) for (let i = 0, k = 0; i < g.n && k < g.n * 8; k++) { const a = r() * 6.2832, d = Math.sqrt(r()) * g.r, x = g.x + Math.cos(a) * d, z = g.z + Math.sin(a) * d; if (I.C.water(x, z) !== null) continue; const up = g.trees ? 15 + r() * 24 : 0; (g.trees ? high : list).push([I.X + x, I.C.ground(x, z) + up, I.Z + z, r() * 6.2832, g.trees ? 0.2 : 0.7 + r() * 1.5, r()]); i++; }
    const nLow = list.length; list.push(...high);
    const n = list.length, A = new Float32Array(n * 4), B = new Float32Array(n * 2); list.forEach((q, i) => { A.set(q.slice(0, 4), i * 4); B.set(q.slice(4), i * 2); });
    const pI = attribute("aI", "vec4"), pS = attribute("aS", "vec2");
    // how brightly each burns: slowly up and down, brighter in a ring that follows the aircraft over
    const wave = length(uGlow.at.sub(pI.xyz)), lit = uGlow.on.mul(sin(uGlow.t.mul(0.7).add(pS.y.mul(40))).mul(0.25).add(0.6).add(smoothstep(150, 20, wave).mul(1.5)));
    const hue = mix(vec3(0.12, 1, 0.72), vec3(0.3, 0.62, 1), smoothstep(0.55, 0.8, pS.y)), out = new THREE.Group();
    {
        const g = lampPlant(); g.setAttribute("aI", new THREE.InstancedBufferAttribute(A, 4)); g.setAttribute("aS", new THREE.InstancedBufferAttribute(B, 2)); g.instanceCount = nLow;
        const c = pI.w.cos(), s = pI.w.sin(), turn = v => vec3(v.x.mul(c).add(v.z.mul(s)), v.y, v.z.mul(c).sub(v.x.mul(s))), lamp = attribute("aLamp", "float");
        const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.7, metalness: 0 });
        m.positionNode = pI.xyz.add(turn(attribute("position", "vec3")).mul(pS.x));
        m.normalNode = varying(normalize(cameraViewMatrix.mul(vec4(turn(attribute("normal", "vec3")), 0)).xyz));
        m.colorNode = vec4(mix(vec3(0.1, 0.17, 0.08), vec3(0.55, 0.72, 0.6), varying(lamp)).mul(varying(lightAt(V.U, pI.xz))), 1);
        m.emissiveNode = varying(hue.mul(lit).mul(lamp).mul(2.4));
        m.hazeNode = tallHaze;
        const me = new THREE.Mesh(g, m); me.frustumCulled = false; out.add(me);
    }
    {
        // the light they throw: a soft round on the ground under each and a halo in the air
        const g = new THREE.InstancedBufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1, -1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setAttribute("aUp", new THREE.Float32BufferAttribute([0, 0, 0, 0, 1, 1, 1, 1], 1)); g.setIndex([0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7]);
        g.setAttribute("aI", new THREE.InstancedBufferAttribute(A, 4)); g.setAttribute("aS", new THREE.InstancedBufferAttribute(B, 2)); g.instanceCount = n;
        const p = attribute("position", "vec3"), up = attribute("aUp", "float"), to = cameraPosition.sub(pI.xyz), rt = normalize(vec3(to.z, 0, to.x.negate())), q = varying(mix(p.xz, p.xy, up));
        const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, side: THREE.DoubleSide, fog: false });
        m.positionNode = mix(pI.xyz.add(vec3(p.x.mul(7), 0.6, p.z.mul(7))), pI.xyz.add(vec3(0, pS.x.mul(1.6), 0)).add(rt.mul(p.x.mul(4.6))).add(vec3(0, p.y.mul(4.6), 0)), up);
        const fall = smoothstep(1, 0, length(q)), k = varying(hue.mul(lit).mul(mix(float(0.3), float(0.5), up)).mul(smoothstep(4200, 1500, length(to))));
        m.colorNode = srgbOut(k.mul(fall).mul(fall)); m.opacityNode = float(1);
        const me = new THREE.Mesh(g, m); me.frustumCulled = false; me.renderOrder = 5; out.add(me);
    }
    out.name = "epic glow"; out.visible = false; V.group.add(out);
    const G = I.D.glow; out.userData.x = I.X + G[0].x; out.userData.z = I.Z + G[0].z;
    return out;
}
export function dropFinds(V) { for (const o of V.finds.owners) dropProps(o); }
export function finderFrame(V, cam, t, dt) {
    const F = V.finds;
    if (F.ready && !F.camp && V.near < 0) { F.camp = campMesh(V) || {}; }
    if (F.camp && F.camp.isMesh) F.camp.visible = F.camp.geometry.boundingSphere.center.distanceTo(new THREE.Vector3(cam.x - V.isle.X, cam.y, cam.z - V.isle.Z)) < 1500;
    if (F.glow) {
        const night = V.U.night.value; uGlow.on.value = night; uGlow.t.value = t % 3600; uGlow.at.value.copy(cam);
        F.glow.visible = Math.hypot(cam.x - F.glow.userData.x, cam.z - F.glow.userData.z) < (night > 0.01 ? 4200 : 500);
    }
}
