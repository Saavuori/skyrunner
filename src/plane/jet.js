import * as THREE from "three";
import { lin, phys, std } from "../render/graphics.js";
import { PM, hinge, mesh, panelTex, plane } from "./model.js";
import { mirrors } from "../render/sky.js";
import { AC } from "../progress.js";
import { bake } from "../render/batch.js";
import { foldTurn } from "./boat.js";

// ---------- the jet, made here: the fallback until its authored model has loaded, or if it can't ----------
// A plain likeness of assets/aircraft/jet.glb: a round body with a bubble canopy, the intake on its back, a low wing with
// raked tips, the high tailplane and wheels that fold. plane/aircraft.js shows it for an aircraft with a `jet` of its own.
export const jetBody = new THREE.Group();
jetBody.visible = false; plane.add(jetBody);
export const isJet = id => !!(AC[id] && AC[id].jet);
export const J = { cream: phys("#efe9da"), navy: phys("#17324d"), coral: phys("#ec6a3a"), dark: std("#15181b", 0.8), seat: std("#7a5a40", 0.8), glass: new THREE.MeshPhysicalMaterial({ color: lin("#26343a"), transparent: true, opacity: 0.28, roughness: 0.05, side: THREE.DoubleSide, depthWrite: false }) };
mirrors(Object.values(J));
// rings of points joined into a skin
export function skin(rows, m, parent = jetBody) {
    const pos = [], idx = [], n = rows[0].length;
    for (const r of rows) for (const p of r) pos.push(...p);
    for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < n - 1; j++) { const a = i * n + j, b = a + 1; idx.push(a, a + n, b, b, a + n, b + n); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
    const f = g.toNonIndexed(); f.computeVertexNormals(); return mesh(f, m, parent);
}
// the body's stations: z, half width, bottom, the sill (the widest there), top without the canopy
const S = [[-3.78, 0.03, -0.31, -0.25, -0.21], [-3.5, 0.2, -0.47, -0.2, -0.05], [-2.9, 0.38, -0.57, -0.07, 0.09], [-2.2, 0.57, -0.61, 0.1, 0.16], [-1.4, 0.68, -0.625, 0.18, 0.2], [-0.6, 0.71, -0.62, 0.21, 0.23], [0.2, 0.66, -0.59, 0.24, 0.72], [1, 0.54, -0.52, 0.26, 0.6], [2, 0.37, -0.37, 0.28, 0.54], [3, 0.24, -0.18, 0.27, 0.42], [3.72, 0.19, -0.07, 0.24, 0.32]];
export const arc = (z, w, y0, y1, a0, a1, n = 9) => Array.from({ length: n }, (_, i) => { const a = a0 + (a1 - a0) * i / (n - 1); return [w * Math.cos(a), y0 + (y1 - y0) * Math.abs(Math.sin(a)), z]; });
skin(S.map(([z, w, b, s]) => arc(z, w, s, b, Math.PI, 0, 17)), J.cream);
skin(S.map(([z, w, , s, t]) => arc(z, w, s, t, 0, Math.PI, 13)), J.cream);
skin([[-2.45, 0.02, 0.2, 0.21], [-2.1, 0.55, 0.13, 0.5], [-1.7, 0.62, 0.17, 0.79], [-1.1, 0.67, 0.2, 1], [-0.6, 0.68, 0.21, 1], [-0.1, 0.66, 0.23, 0.9], [0.4, 0.45, 0.3, 0.68]].map(([z, w, s, t]) => arc(z, w, s, t, 0, Math.PI, 15)), J.glass);
skin([[0.35, 0.29, 0.66, 0.98], [0.8, 0.31, 0.6, 1.03], [1.4, 0.26, 0.52, 0.95], [2.1, 0.15, 0.5, 0.8], [2.9, 0.05, 0.4, 0.69]].map(([z, w, s, t]) => arc(z, w, s, t, 0, Math.PI, 11)), J.navy);
{ const m = mesh(new THREE.CircleGeometry(1, 20).scale(0.27, 0.14, 1).rotateY(Math.PI), J.dark, jetBody); m.position.set(0, 0.83, 0.37); }
{ const n = mesh(new THREE.CylinderGeometry(0.17, 0.2, 0.26, 18).rotateX(-Math.PI / 2), J.dark, jetBody); n.position.set(0, 0.125, 3.82); }
export const slab = (parent, w, h, d, m, x = 0, y = 0, z = 0) => { const o = mesh(new THREE.BoxGeometry(w, h, d), m, parent); o.position.set(x, y, z); return o; };
// a flat panel with a little thickness from its outline [x, z] and heights y(x)
export function sheet(pts, y, th, m, parent = jetBody) { const mid = pts.reduce((a, p) => [a[0] + p[0] / pts.length, a[1] + p[1] / pts.length], [0, 0]), pos = []; for (const s of [1, -1]) pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length], tri = [[mid[0], y(mid[0]) + s * th, mid[1]], [p[0], y(p[0]) + s * th * 0.2, p[1]], [q[0], y(q[0]) + s * th * 0.2, q[1]]]; const up = (tri[1][2] - tri[0][2]) * (tri[2][0] - tri[0][0]) - (tri[1][0] - tri[0][0]) * (tri[2][2] - tri[0][2]) > 0; if (up !== s > 0) tri.reverse(); for (const v of tri) pos.push(...v); }); const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); return mesh(g, m, parent); }
export const JET = { gear: [] };
const wy = x => { x = Math.abs(x); return -0.42 + 0.045 * x + 0.032 * Math.max(0, x - 2.6) ** 2 + (x > 4.22 ? 0.2 * ((x - 4.22) / 0.58) ** 2 : 0); };
for (const sd of [1, -1]) {
    const k = p => p.map(([x, z]) => [sd * x, z]);
    sheet(k([[0.3, -0.5], [1.6, -0.24], [2.9, -0.02], [2.9, 0.88], [1.6, 0.88], [0.3, 0.88]]), wy, 0.08, J.navy); sheet(k([[2.9, -0.02], [4.22, 0.19], [4.22, 0.88], [2.9, 0.88]]), wy, 0.06, J.navy); sheet(k([[4.22, 0.19], [4.55, 0.45], [4.8, 0.95], [4.78, 1.25], [4.5, 1.2], [4.22, 1.1]]), wy, 0.03, J.coral);
    const at = x => [sd * x, wy(x), 0.89], flap = hinge(jetBody, ...at(1.81)), ail = hinge(jetBody, ...at(3.47)), sp = hinge(jetBody, sd * 1.75, wy(1.75) + 0.08, 0.47);
    slab(flap, 1.8, 0.05, 0.36, J.navy, 0, 0, 0.18); slab(ail, 1.38, 0.04, 0.26, J.navy, 0, 0, 0.13); slab(sp, 1.2, 0.012, 0.25, J.navy, 0, 0, 0.125);
    const e = sd < 0 ? "L" : "R"; JET["flap" + e] = flap; JET["ail" + e] = ail; JET["sp" + e] = sp;
    const seat = slab(jetBody, 0.42, 0.7, 0.1, J.seat, sd * 0.3, 0.13, -0.77); seat.rotation.x = 0.24; slab(jetBody, 0.42, 0.1, 0.5, J.seat, sd * 0.3, -0.25, -1.13);
}
slab(jetBody, 1.1, 0.02, 2.1, J.dark, 0, -0.5, -1.3); slab(jetBody, 1.0, 0.3, 0.3, J.dark, 0, 0.1, -1.95);
{ const face = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.264), new THREE.MeshBasicMaterial({ map: panelTex, toneMapped: false })); face.position.set(0, 0.13, -1.78); face.rotation.x = -0.3; jetBody.add(face); }
{
    const sh = new THREE.Shape(); sh.moveTo(1.9, 0.45); sh.lineTo(3.48, 0.35); sh.lineTo(3.48, 1.7); sh.lineTo(3.02, 1.7); sh.quadraticCurveTo(2.75, 0.8, 1.9, 0.6);
    const g = new THREE.ExtrudeGeometry(sh, { depth: 0.09, bevelEnabled: false }); g.rotateY(-Math.PI / 2); g.translate(0.045, 0, 0); mesh(g, J.navy, jetBody);
    JET.rud = hinge(jetBody, 0, 1, 3.5); slab(JET.rud, 0.06, 1.2, 0.42, J.navy, 0, 0, 0.21);
    for (const sd of [1, -1]) sheet([[0, 2.98], [sd * 1.4, 3.4], [sd * 1.62, 3.68], [sd * 1.62, 3.74], [0, 3.74]], () => 1.7, 0.035, J.coral);
    JET.elev = hinge(jetBody, 0, 1.7, 3.74); slab(JET.elev, 3.2, 0.04, 0.38, J.coral, 0, 0, 0.19);
}
{
    const from = [[1.1, -0.335, 0.12], [-1.1, -0.335, 0.12], [0, -0.4, -2.58]], foldOf = [[0, 0, -1.545], [0, 0, 1.545], [1.8, 0, 0]];
    AC.jet.jet.at.slice(0, 3).forEach((p, i) => {
        const r = i < 2 ? 0.2 : 0.165, g = hinge(jetBody, ...from[i]), d = new THREE.Vector3(p[0] - from[i][0], p[1] + r - from[i][1], p[2] - from[i][2]);
        const leg = mesh(new THREE.CylinderGeometry(0.024, 0.032, d.length(), 8), PM.metal, g); leg.position.copy(d).multiplyScalar(0.5); leg.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize());
        for (const [geo, m] of [[new THREE.TorusGeometry(r - 0.058, 0.058, 10, 20).rotateY(Math.PI / 2), PM.tyre], [new THREE.CylinderGeometry(0.09, 0.09, 0.09, 12).rotateZ(Math.PI / 2), J.cream]]) mesh(geo, m, g).position.copy(d);
        g.userData.fold = foldOf[i]; g.userData.y0 = from[i][1]; JET.gear.push(g);
    });
}
for (const o of [JET.flapL, JET.flapR, JET.ailL, JET.ailR, JET.spL, JET.spR, JET.elev, JET.rud, ...JET.gear]) o.userData.moves = true;
// one kind of geometry throughout, so that the fixed parts merge
jetBody.traverse(o => {
    if (!o.isMesh || o.userData.live) return;
    if (o.geometry.index) o.geometry = o.geometry.toNonIndexed();
    if (!o.geometry.attributes.uv) o.geometry.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array(o.geometry.attributes.position.count * 2), 2));
});
const _q = new THREE.Quaternion();
// this frame's pose (plane/aircraft.js poseAircraft: the same numbers as the authored model's)
export function poseJet(p) {
    JET.flapL.rotation.x = JET.flapR.rotation.x = p.flap; JET.ailL.rotation.x = p.ailL; JET.ailR.rotation.x = p.ailR; JET.spL.rotation.x = JET.spR.rotation.x = p.spoil; JET.elev.rotation.x = p.elev; JET.rud.rotation.y = p.rud;
    const up = 1 - (p.gear ?? 1), e = up * up * (3 - 2 * up);
    JET.gear.forEach((g, i) => { g.quaternion.copy(foldTurn(_q, g.userData.fold, e)); g.position.y = g.userData.y0 + (up > 0 ? 0 : p.comp[i] || 0); });
}
// its fixed parts merged, once (it wears no upgrade parts)
let baked = false; const movers = [];
export function bakeJet() { if (baked) return; baked = true; bake(jetBody); jetBody.traverse(o => { if (o.userData.moves) movers.push(o); }); movers.forEach(o => bake(o)); }
