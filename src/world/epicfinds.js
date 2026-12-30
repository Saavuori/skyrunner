import * as THREE from "three";
import { attribute, cameraPosition, cameraViewMatrix, dot, float, length, max, mix, modelViewMatrix, normalize, positionWorld, sin, smoothstep, varying, vec3, vec4 } from "three/tsl";
import { uniform } from "../render/uniforms.js";
import { UP } from "../render/graphics.js";
import { srgbOut } from "../render/sky.js";
import { rng } from "../util.js";
import { VIEW } from "../data/isleview.js";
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
    const I = V.isle, F = { owners: [], glow: null, camp: null, relics: relicMesh(V), amber: amberMesh(V) };
    for (const p of [...I.D.props, ...((VIEW[I.key] || {}).props || [])]) {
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

// ---------- what a script makes: nests, prints, amber, a rope bridge, steps in the rock ----------
// nests: a ring of mud with eggs in it; prints: three toes and a heel pressed into the ground, one after another along a
// path, the water standing in them dark. One mesh, its colours in its corners
function relicMesh(V) {
    const I = V.isle, C = I.C, pos = [], nrm = [], col = [], idx = [], ink = [], v = new THREE.Vector3(), n = new THREE.Vector3(), L = [...(I.D.relics || []), ...((VIEW[I.key] || {}).relics || [])];
    const put = (g, m, c, k = 0) => { const A = g.attributes, b = pos.length / 3, nm = new THREE.Matrix3().getNormalMatrix(m); for (let i = 0; i < A.position.count; i++) { v.fromBufferAttribute(A.position, i).applyMatrix4(m); n.fromBufferAttribute(A.normal, i).applyMatrix3(nm).normalize(); pos.push(v.x, v.y, v.z); nrm.push(n.x, n.y, n.z); col.push(...c); ink.push(k); } for (let i = 0; i < g.index.count; i++) idx.push(g.index.getX(i) + b); };
    const egg = new THREE.SphereGeometry(1, 7, 5), bowl = new THREE.TorusGeometry(1, 0.34, 6, 14).rotateX(Math.PI / 2), floor = new THREE.CircleGeometry(1, 16).rotateX(-Math.PI / 2), box = new THREE.BoxGeometry(1, 1, 1);
    // the lie of the land at a place
    const lie = (x, z, h) => { const N = new THREE.Vector3(C.ground(x - 1.5, z) - C.ground(x + 1.5, z), 3, C.ground(x, z - 1.5) - C.ground(x, z + 1.5)).normalize(); return new THREE.Quaternion().setFromUnitVectors(UP, N).multiply(new THREE.Quaternion().setFromAxisAngle(UP, h)); };
    for (const R of L) {
        const r = rng(I.D.seed + 1700 + L.indexOf(R));
        // the bones of what walked into the tar: a great back and its ribs, a skull, a leg
        if (R.what === "bones") {
            const rib = new THREE.TorusGeometry(1, 0.1, 5, 14, Math.PI * 0.8), [x0, z0] = R.at, y0 = R.y, q0 = new THREE.Quaternion().setFromAxisAngle(UP, -R.hdg * RAD);
            const at = (px, py, pz, e, sx, sy, sz) => new THREE.Matrix4().compose(new THREE.Vector3(px, py, pz).applyQuaternion(q0).add(new THREE.Vector3(x0, y0, z0)), q0.clone().multiply(new THREE.Quaternion().setFromEuler(e)), new THREE.Vector3(sx, sy, sz));
            const bone = () => { const k = 0.6 + r() * 0.6, stain = r() < 0.3 ? 0.45 : 1; return [0.36 * k * stain, 0.29 * k * stain, 0.17 * k * stain]; }, E = (a, b, c) => new THREE.Euler(a, b, c);
            for (let i = 0; i < 9; i++) {
                const k = Math.sin((i + 1) / 10 * Math.PI), s = R.size * (0.45 + 0.55 * k), z = (i - 4) * R.size * 0.42;
                put(egg, at(0, s * 0.62, z, E(0, 0, 0), s * 0.13, s * 0.16, s * 0.17), bone());
                for (const side of [-1, 1]) if (r() < 0.86) put(rib, at(side * s * 0.42, s * (0.18 - r() * 0.22), z, E(0, side > 0 ? 0 : Math.PI, -0.25 + r() * 0.3), s * 0.62, s * 0.62, s * 0.9), bone());
            }
            // the skull, its snout in the black, and two long bones by it
            const z = -R.size * 2.6, s = R.size;
            put(egg, at(0.2 * s, 0.22 * s, z, E(0.25, 0.3, 0.1), s * 0.34, s * 0.27, s * 0.46), bone()); put(box, at(0.34 * s, 0.1 * s, z - s * 0.55, E(0.3, 0.3, 0.1), s * 0.26, s * 0.13, s * 0.7), bone());
            for (const side of [-1, 1]) put(egg, at(0.2 * s + side * 0.19 * s, 0.34 * s, z - 0.3 * s, E(0, 0.3, 0), s * 0.08, s * 0.08, s * 0.1), [0.06, 0.045, 0.03]);
            for (const [px, pz, a, b] of [[1.2, -0.6, 1.2, 0.5], [-1.1, 1.4, -0.4, -0.9]]) { put(box, at(px * s, 0.08 * s, pz * s, E(0.12, a, b * 0.15), s * 0.11, s * 0.11, s * 1.1), bone()); for (const e of [-1, 1]) put(egg, at(px * s + Math.sin(a) * e * s * 0.55, 0.08 * s, pz * s + Math.cos(a) * e * s * 0.55, E(0, 0, 0), s * 0.14, s * 0.11, s * 0.14), bone()); }
        }
        // round a tar pool the ground is no one colour: ragged splashes of black near it, patches of old tar gone brown that run into one
        // another in tongues, stones, tufts of dead grass
        if (R.what === "seep") {
            // (flat shapes with torn edges, a few of them, turned and stretched every way)
            const torn = Array.from({ length: 5 }, () => { const g = new THREE.CircleGeometry(1, 17).rotateX(-Math.PI / 2), p = g.attributes.position; for (let v = 1; v < p.count - 1; v++) { const k = 0.35 + r() * r() * 1.5; p.setXYZ(v, p.getX(v) * k, 0, p.getZ(v) * k); } p.setXYZ(p.count - 1, p.getX(1), 0, p.getZ(1)); return g; });
            for (let i = 0; i < R.n; i++) {
                // (they lie in tongues that run out from the pool, not evenly round it)
                const tongue = (i % 7) * 0.897 + L.indexOf(R), a = tongue + (r() - 0.5) * (r() < 0.6 ? 0.55 : 6.2832), k = r(), d = R.r * (0.98 + k * k * (0.7 + 0.8 * r())), x = R.at[0] + Math.cos(a) * d, z = R.at[1] + Math.sin(a) * d, kind = r(), y = C.ground(x, z), q = lie(x, z, 0).multiply(new THREE.Quaternion().setFromAxisAngle(UP, r() * 6.2832));
                const flat = (sx, sy, sz, dy = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y + dy, z), q, new THREE.Vector3(sx, sy, sz)), t = 0.7 + r() * 0.6, shape = torn[i % 5];
                if (kind < 0.42 - k * 0.3) put(shape, flat(0.3 + r() * r() * 2.6, 1, 0.2 + r() * r() * 1.4, 0.06 + r() * 0.03), [0.012 * t, 0.01 * t, 0.008 * t]);
                else if (kind < 0.68) put(shape, flat(0.5 + r() * 2.6, 1, 0.25 + r() * 1.1, 0.03 + r() * 0.02), [0.05 * t, 0.036 * t, 0.019 * t]);
                else if (kind < 0.8) { const s = 0.1 + r() * r() * 0.6; put(egg, flat(s, s * 0.6, s * (0.7 + r() * 0.6), s * 0.2), [0.14 * t, 0.12 * t, 0.085 * t]); }
                else for (let j = 0; j < 5; j++) put(box, new THREE.Matrix4().compose(new THREE.Vector3(x + (r() - 0.5) * 0.8, y + 0.22, z + (r() - 0.5) * 0.8), new THREE.Quaternion().setFromEuler(new THREE.Euler((r() - 0.5) * 1.1, r() * 3, (r() - 0.5) * 1.1)), new THREE.Vector3(0.05, 0.4 + r() * 0.4, 0.05)), [0.24 * t, 0.18 * t, 0.07 * t]);
            }
        }
        if (R.what === "nests") for (let i = 0, k = 0; i < R.n && k < 600; k++) {
            const a = i * 2.4 + r() * 0.5, d = Math.sqrt((i + 0.6) / R.n) * R.r, x = R.at[0] + Math.cos(a) * d, z = R.at[1] + Math.sin(a) * d, s = 1.7 + r() * 0.5, y = C.ground(x, z), q = lie(x, z, r() * 6); i++;
            const at = (dx, dy, dz, sx, sy, sz, h = 0) => new THREE.Matrix4().compose(new THREE.Vector3(dx, dy, dz).applyQuaternion(q).add(new THREE.Vector3(x, y, z)), q.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(h, h * 2, 0))), new THREE.Vector3(sx, sy, sz));
            put(bowl, at(0, 0.12, 0, s, s * 0.9, s), [0.2, 0.135, 0.08]); put(floor, at(0, 0.2, 0, s, 1, s), [0.13, 0.1, 0.05]);
            const m = 7 + (r() * 6 | 0); for (let e = 0; e < m; e++) { const b = e * 2.4, o = Math.sqrt((e + 0.4) / m) * s * 0.62, t = r() * 0.12; put(egg, at(Math.cos(b) * o, 0.42, Math.sin(b) * o, 0.24, 0.3, 0.24, 0.6 + r()), [0.72 + t, 0.68 + t, 0.54 + t]); }
        }
        // a box from a to b, `w` wide and `t` thick, turned level across
        const beam = (a, b, w, t, c, over = 0) => { const d = new THREE.Vector3().subVectors(b, a), L = d.length(), h = Math.atan2(d.x, d.z), e = Math.asin(d.y / L); put(box, new THREE.Matrix4().compose(new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5), new THREE.Quaternion().setFromEuler(new THREE.Euler(-e, h, 0, "YXZ")), new THREE.Vector3(w, t, L + over)), c); };
        if (R.what === "bridge") {
            const A = new THREE.Vector3(...R.from), B = new THREE.Vector3(...R.to), L = A.distanceTo(B), n = Math.round(L / 1.1), dx = (B.x - A.x) / L, dz = (B.z - A.z) / L, rope = [0.23, 0.17, 0.09];
            const at = (k, side, up) => new THREE.Vector3().lerpVectors(A, B, k).add(new THREE.Vector3(-dz * side * R.wide / 2, up - 4 * R.sag * k * (1 - k), dx * side * R.wide / 2));
            for (let i = 0; i < n; i++) { if (r() < 0.05) continue; const k = (i + 0.5) / n, t = 0.75 + r() * 0.5; beam(at(k, -1, 0), at(k, 1, 0), 0.8, 0.09, [0.3 * t, 0.22 * t, 0.13 * t]); }
            const m = Math.round(L / 6);
            for (let i = 0; i < m; i++) for (const s of [-1, 1]) { beam(at(i / m, s, 0), at((i + 1) / m, s, 0), 0.12, 0.12, rope, 0.1); beam(at(i / m, s, 1.2), at((i + 1) / m, s, 1.2), 0.1, 0.1, rope, 0.1); beam(at((i + 0.5) / m, s, 0), at((i + 0.502) / m, s, 1.2), 0.07, 0.07, rope); }
            for (const k of [0, 1]) for (const s of [-1, 1]) beam(at(k, s, -2), at(k + (k ? 0.001 : -0.001), s, 2.4), 0.32, 0.32, [0.16, 0.11, 0.07]);
        }
        // a frame set down at a place: x across, z along its heading (forward is -z), y up from `y0`
        const set = (x, z, y0, hdg) => { const q = new THREE.Quaternion().setFromAxisAngle(UP, -hdg * RAD), o = new THREE.Vector3(x, y0, z); return (px, py, pz) => new THREE.Vector3(px, py, pz).applyQuaternion(q).add(o); };
        const ball = (p, a, b, c, h, col) => put(egg, new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromAxisAngle(UP, h), new THREE.Vector3(a, b, c)), col);
        if (R.what === "garden") for (let i = 0; i < R.rows; i++) {
            const f = set(R.at[0], R.at[1], 0, R.hdg), x = (i - (R.rows - 1) / 2) * R.apart, on = p => { p.y = C.ground(p.x, p.z); return p; }, n = Math.round(R.long / 2), green = [[0.1, 0.24, 0.05], [0.2, 0.33, 0.07], [0.13, 0.3, 0.14]][i % 3];
            for (let j = 0; j < n; j++) {
                const a = on(f(x, 0, (j / n - 0.5) * R.long)), b = on(f(x, 0, ((j + 1) / n - 0.5) * R.long)); beam(a, b, 1.5, 0.5, [0.16, 0.1, 0.06], 0.1);
                for (let k = 0; k < 3; k++) { const p = a.clone().lerp(b, (k + r()) / 3), s = 0.3 + r() * 0.28; p.y += 0.4; ball(p, s, s * (i % 3 === 1 ? 1.9 : 0.9), s, 0, green.map(v => v * (0.75 + r() * 0.5))); }
            }
        }
        if (R.what === "shrine") {
            const y0 = C.ground(R.at[0], R.at[1]), f = set(R.at[0], R.at[1], y0, R.hdg), rock = [0.42, 0.4, 0.35], red = [0.36, 0.06, 0.04], slab = (x0, y, x1, w, t, z, c) => beam(f(x0, y, z), f(x1, y, z), w, t, c);
            // three steps, two posts and a stone roof over a lamp; a long case across its foot
            for (let i = 0; i < 3; i++) slab(-3 + i * 0.5, 0.2 + i * 0.4, 3 - i * 0.5, 5 - i, 0.42, 0, rock);
            for (const s of [-1, 1]) { beam(f(s * 1.5, 1, 0.3), f(s * 1.5 + 0.01, 4, 0.3), 0.36, 0.36, red); beam(f(s * 0.02, 4.9, 0.3), f(s * 2.4, 4.1, 0.3), 2.8, 0.24, red); }
            slab(-0.7, 1.9, 0.7, 1.1, 1.2, 0.5, rock); ball(f(0, 2.9, 0.4), 0.3, 0.42, 0.3, 0, [2.6, 1.7, 0.7]); slab(-1.1, 1.5, 1.1, 0.5, 0.36, -0.9, [0.2, 0.11, 0.05]); slab(-0.12, 1.55, 0.12, 0.54, 0.2, -0.9, [0.75, 0.55, 0.15]);
            for (let i = 0; i < 26; i++) { const a = r() * 3.1416, d = 3.4 + r() * 2.6, s = 0.16 + r() * 0.2, p = f(Math.cos(a) * d, 0, 1 - Math.sin(a) * d * 0.7); p.y = Math.max(y0 - 0.3, C.ground(p.x, p.z)) + s * 0.9; ball(p, s, s, s, 0, [[0.05, 0.42, 0.36], [0.08, 0.3, 0.55], [0.35, 0.5, 0.2]][i % 3]); }
        }
        if (R.what === "junk") {
            // her keel, and the ribs of one side still standing, the other fallen flat; the mast beside her
            const [x, z] = R.at, f = set(x, z, 0, R.hdg), on = (px, up, pz) => { const p = f(px, 0, pz); p.y = Math.min(-0.45, C.ground(p.x, p.z) + up); return p; }, H = R.wide / 2, wood = () => { const t = 0.7 + r() * 0.5; return [0.13 * t, 0.1 * t, 0.065 * t]; }, n = 17;
            for (let i = 0; i < 9; i++) beam(on(0, 0.3, (i / 9 - 0.5) * R.long), on(0, 0.3, ((i + 1) / 9 - 0.5) * R.long), 0.7, 0.6, wood(), 0.2);
            for (let i = 0; i < n; i++) {
                const k = i / (n - 1) * 2 - 1, w = H * Math.sqrt(1 - k * k * 0.86), pz = k * R.long * 0.48;
                for (const s of [-1, 1]) { if (r() < 0.1) continue; const lean = s < 0 ? 0.35 : 1, a = on(0, 0.4, pz), b = on(s * w * 0.62, 0.55 * lean + 0.15, pz), c = on(s * w, 1.9 * lean * (0.6 + r() * 0.4), pz + r() * 0.4); beam(a, b, 0.42, 0.34, wood(), 0.15); beam(b, c, 0.38, 0.3, wood(), 0.1); }
            }
            // planks along her side, and what was in the hold
            for (let i = 0; i < 12; i++) { const s = r() < 0.7 ? 1 : -1, q = (r() - 0.5) * R.long * 0.6; beam(on(s * H * (0.5 + r() * 0.4), 0.7 + r() * 0.5, q), on(s * H * (0.5 + r() * 0.4), 0.7 + r() * 0.5, q + 3 + r() * 4), 0.5, 0.12, wood()); }
            beam(on(H + 3, 0.35, -R.long * 0.42), on(H + 5.5, 0.35, R.long * 0.36), 0.6, 0.6, wood()); beam(on(H + 1.5, 0.5, -3), on(H + 7.5, 0.4, -1), 0.3, 0.3, wood());
            for (let i = 0; i < 22; i++) { const s = 0.3 + r() * 0.3, p = on((r() - 0.5) * 5, 0, (r() - 0.5) * R.long * 0.7); p.y += s * 0.6; ball(p, s, s * 1.2, s, 0, i % 3 ? [0.3, 0.27, 0.2] : [0.14, 0.3, 0.42]); }
        }
        if (R.what === "stair") for (let i = 0; i + 1 < R.path.length; i++) {
            const a = new THREE.Vector3(...R.path[i]), b = new THREE.Vector3(...R.path[i + 1]), n = Math.max(2, Math.round(Math.abs(b.y - a.y) / 0.45)), h = Math.atan2(b.x - a.x, b.z - a.z), run = Math.hypot(b.x - a.x, b.z - a.z) / n;
            for (let j = 0; j < n; j++) { const p = new THREE.Vector3().lerpVectors(a, b, (j + 0.5) / n), t = 0.85 + r() * 0.3; put(box, new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromAxisAngle(UP, h), new THREE.Vector3(R.wide, 0.9, run * 1.15)), [0.33 * t, 0.3 * t, 0.245 * t]); }
        }
        if (R.what === "prints") {
            let side = 1, left = 0;
            for (let i = 0; i + 1 < R.path.length; i++) {
                const [ax, az] = R.path[i], [bx, bz] = R.path[i + 1], len = Math.hypot(bx - ax, bz - az), h = Math.atan2(bx - ax, bz - az), fx = (bx - ax) / len, fz = (bz - az) / len;
                for (let d = left; d < len; d += R.stride) {
                    side = -side; const x = ax + fx * d + fz * side * 2.6, z = az + fz * d - fx * side * 2.6, q = lie(x, z, h), k = R.long / 4.6;
                    const at = (dx, dz, sx, sz, t = 0) => new THREE.Matrix4().compose(new THREE.Vector3(dx * k, 0.1, dz * k).applyQuaternion(q).add(new THREE.Vector3(x, C.ground(x, z), z)), q.clone().multiply(new THREE.Quaternion().setFromAxisAngle(UP, t)), new THREE.Vector3(sx * k, 1, sz * k)), c = [0.035, 0.03, 0.022], e = [0.16, 0.115, 0.07];
                    for (const [w, y, tone] of [[1.28, 0, e], [1, 0.02, c]]) for (const [dx, dz, sx, sz, t] of [[0, -0.9, 1.05, 1.25, 0], [0, 1.25, 0.5, 1.2, 0], [-1.05, 0.75, 0.46, 1.15, -0.42], [1.05, 0.75, 0.46, 1.15, 0.42]]) { const m = at(dx, dz, sx * w, sz * (1 + (w - 1) * 0.7), t); m.elements[13] += y; put(floor, m, tone, w === 1 ? 1 : 0.5); }
                }
                left = (left + R.stride * Math.ceil((len - left) / R.stride)) - len;
            }
        }
    }
    if (!idx.length) return null;
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nrm, 3)); g.setAttribute("aCol", new THREE.Float32BufferAttribute(col, 3)); g.setAttribute("aInk", new THREE.Float32BufferAttribute(ink, 1)); g.setIndex(idx); g.computeBoundingSphere();
    const m = new THREE.MeshStandardNodeMaterial({ metalness: 0 }); m.colorNode = vec4(attribute("aCol", "vec3").mul(varying(lightAt(V.U, attribute("position", "vec3").xz.add(V.U.at)))), 1); m.roughnessNode = mix(float(0.9), float(0.18), varying(attribute("aInk", "float"))); m.hazeNode = tallHaze;
    // (what lies on the ground a little nearer the eye, so a coarser tile doesn't swallow it)
    m.setupPositionView = () => modelViewMatrix.mul(vec4(attribute("position", "vec3"), 1)).xyz.mul(mix(float(1), float(0.996), attribute("aInk", "float").sign()));
    const me = new THREE.Mesh(g, m); me.position.set(I.X, 0, I.Z); me.receiveShadow = true; me.name = "epic relics"; V.group.add(me);
    return me;
}
// amber: lumps of it in the steep rock round a place, lit through by a low sun
function amberMesh(V) {
    const R = (V.isle.D.relics || []).find(q => q.what === "amber"); if (!R) return null;
    const I = V.isle, C = I.C, r = rng(I.D.seed + 1800), list = [], q = new THREE.Quaternion(), N = new THREE.Vector3(), g = new THREE.IcosahedronGeometry(1, 1), P = g.attributes.position;
    // (a little out of round)
    for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), k = 1 + 0.16 * Math.sin(x * 5 + y * 3) * Math.cos(z * 4 - y * 2); P.setXYZ(i, x * k, y * k, z * k); } g.computeVertexNormals();
    for (let t = 0; t < R.n * 40 && list.length < R.n; t++) { const a = r() * 6.283, d = Math.sqrt(r()) * R.r, x = R.at[0] + Math.cos(a) * d, z = R.at[1] + Math.sin(a) * d, gx = (C.ground(x + 3, z) - C.ground(x - 3, z)) / 6, gz = (C.ground(x, z + 3) - C.ground(x, z - 3)) / 6; if (gx * gx + gz * gz < 1.2) continue; N.set(-gx, 1, -gz).normalize(); const s = 0.8 + r() ** 3 * 5; list.push(new THREE.Matrix4().compose(new THREE.Vector3(x, C.ground(x, z), z).addScaledVector(N, s * 0.1), q.setFromUnitVectors(UP, N).clone(), new THREE.Vector3(s, s * 0.55, s * (1 + r())))); }
    const m = new THREE.MeshStandardNodeMaterial({ metalness: 0, roughness: 0.16, color: 0xb4590f }), see = normalize(cameraPosition.sub(positionWorld)), low = smoothstep(0.5, 0.08, V.U.sun.y), l = lightAt(V.U, positionWorld.xz);
    // light comes in at the back and out at the edges, most of all when the sun is low
    m.emissiveNode = vec3(1, 0.36, 0.045).mul(max(dot(see, V.U.sun.negate()), 0).mul(0.6).add(0.18)).mul(low.mul(1.5).add(0.25)).mul(l).mul(V.U.night.oneMinus()); m.hazeNode = tallHaze;
    const me = new THREE.InstancedMesh(g, m, list.length); list.forEach((x, i) => me.setMatrixAt(i, x)); me.position.set(I.X, 0, I.Z); me.computeBoundingSphere(); me.name = "epic amber"; V.group.add(me);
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
    for (const g of I.D.glow) for (let i = 0, k = 0; i < g.n && k < g.n * 8; k++) { const a = r() * 6.2832, d = Math.sqrt(r()) * g.r, x = g.x + Math.cos(a) * d, z = g.z + Math.sin(a) * d; const W = I.C.water(x, z); if ((g.water ? W === null || W - I.C.ground(x, z) < 1 : W !== null) || (g.sea && I.C.ground(x, z) > -2)) continue; const up = g.trees ? (g.up ? g.up[0] + r() * (g.up[1] - g.up[0]) : 15 + r() * 24) : 0; (g.trees || g.sea || g.water ? high : list).push([I.X + x, g.sea ? 0.35 : g.water ? W - 0.3 : I.C.ground(x, z) + up, I.Z + z, r() * 6.2832, g.trees ? 0.2 : 0.7 + r() * 1.5, g.sea ? 0.8 + r() * 0.2 : r()]); i++; }
    const nLow = list.length; list.push(...high);
    const n = list.length, A = new Float32Array(n * 4), B = new Float32Array(n * 2); list.forEach((q, i) => { A.set(q.slice(0, 4), i * 4); B.set(q.slice(4), i * 2); });
    const pI = attribute("aI", "vec4"), pS = attribute("aS", "vec2");
    // how brightly each burns: slowly up and down, brighter in a ring that follows the aircraft over
    const inSea = float(1).sub(pI.y.step(0.5)), wave = length(uGlow.at.sub(pI.xyz)), lit = uGlow.on.mul(sin(uGlow.t.mul(0.7).add(pS.y.mul(40))).mul(0.25).add(0.6).add(smoothstep(150, 20, wave).mul(1.5)).mul(mix(float(1), smoothstep(260, 40, wave).mul(3.6).add(1.1), inSea)));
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
        const wide = inSea.mul(8).add(7); m.positionNode = mix(pI.xyz.add(vec3(p.x.mul(wide), 0.6, p.z.mul(wide))), pI.xyz.add(vec3(0, pS.x.mul(1.6), 0)).add(rt.mul(p.x.mul(inSea.oneMinus().mul(4.6)))).add(vec3(0, p.y.mul(inSea.oneMinus().mul(4.6)), 0)), up);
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
    if (F.relics) F.relics.visible = V.near < -1200;
    if (F.amber) F.amber.visible = V.near < 1500;
    if (F.glow) {
        const night = V.cavern ? 1 : V.U.night.value; if (F.glow.visible || night > 0) uGlow.on.value = night; uGlow.t.value = t % 3600; uGlow.at.value.copy(cam);
        F.glow.visible = Math.hypot(cam.x - F.glow.userData.x, cam.z - F.glow.userData.z) < (night > 0.01 ? 4200 : 500);
    }
}
