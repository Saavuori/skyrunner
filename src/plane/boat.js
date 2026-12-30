import * as THREE from "three";
import { AC } from "../progress.js";
import { lin, phys, std } from "../render/graphics.js";
import { HULLS } from "../data/hull.js";
import { PM, discMat, hinge, mesh, panelTex, plane } from "./model.js";
import { mirrors } from "../render/sky.js";
import { frameOf } from "./frame.js";
import { bake } from "../render/batch.js";

// ---------- the flying boat, made here: the fallback until its authored model has loaded, or if it can't ----------
// A plain likeness of assets/aircraft/tide.glb: the hull with its step and chines, sponsons, a glass canopy, the high
// wing, the engine's pod with the propeller behind it, the cross-shaped tail, wheels that fold and a water rudder.
// plane/aircraft.js shows it instead of the landplanes' procedural model for an aircraft with a hull.
export const boat = new THREE.Group();
boat.visible = false; plane.add(boat);
const B = { teal: phys("#0e8a8f"), cream: phys("#efece2"), coral: phys("#ec5a38"), glass: new THREE.MeshPhysicalMaterial({ color: lin("#26343a"), transparent: true, opacity: 0.3, roughness: 0.05, side: THREE.DoubleSide, depthWrite: false }), dark: std("#2a3134", { roughness: 0.8 }), seat: std("#a5835f", { roughness: 0.7 }) };
mirrors(Object.values(B));
// a value along the hull from [z, v] pairs
const at = (T, z) => { let i = 0; while (i < T.length - 2 && z > T[i + 1][0]) i++; const [a, va] = T[i], [b, vb] = T[i + 1], t = Math.min(1, Math.max(0, (z - a) / (b - a))), s = t * t * (3 - 2 * t); return va + (vb - va) * (T.length > 2 ? 0.5 * t + 0.5 * s : t); };
const KEEL = [[-3.18, -0.27], [-2.75, -0.6], [-1.7, -0.87], [-0.9, -0.94], [0.14, -0.95]], KEEL2 = [[0.14, -0.85], [1.5, -0.68], [2.62, -0.46], [3.95, 0.06]];
const CHINE = [[-3.18, -0.215], [-2, -0.475], [0.14, -0.6], [1.5, -0.49], [2.62, -0.33], [3.95, 0.1]], HALF = [[-3.18, 0.04], [-2.8, 0.31], [-1.8, 0.585], [-1.1, 0.635], [0.14, 0.62], [1.5, 0.33], [2.62, 0.155], [3.95, 0.04]];
const SHEER = [[-3.18, -0.16], [-1.95, 0.02], [-0.9, -0.03], [0.2, 0.08], [2.6, 0.04], [3.95, 0.16]], TOP = [[-3.18, -0.1], [-2.35, 0.07], [-1.75, 0.5], [-1, 0.845], [-0.3, 0.84], [0.55, 0.56], [1.5, 0.215], [3.95, 0.27]];
function strip(rows, m, parent = boat, closed = false) {
    const pos = [], idx = [], n = rows[0].length;
    for (const r of rows) for (const p of r) pos.push(...p);
    for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < n - (closed ? 0 : 1); j++) { const a = i * n + j, b = i * n + (j + 1) % n; idx.push(a, a + n, b, b, a + n, b + n); }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
    const f = g.toNonIndexed(); f.computeVertexNormals();
    return mesh(f, m, parent);
}
// both sides of the hull between two rows of its section, for the stations zz
const half = (z, keel) => { const w = at(HALF, z), c = at(CHINE, z), s = at(SHEER, z), t = at(TOP, z), a = []; a.push([0, at(keel, z), z], [w, c, z], [w * 0.97, s, z]); for (let k = 1; k <= 8; k++) { const q = k / 8 * Math.PI / 2; a.push([w * 0.97 * Math.cos(q) ** 0.88, s + (t - s) * Math.sin(q) ** 0.88, z]); } a[a.length - 1][0] = 0; return a; };
const both = (zz, keel, i0, i1, m) => { for (const sd of [1, -1]) strip(zz.map(z => { const r = half(z, keel).slice(i0, i1 + 1).map(([x, y, w]) => [sd * x, y, w]); return sd > 0 ? r : r.reverse(); }), m); };
{
    const F = [-3.18, -3, -2.75, -2.4, -2, -1.6, -1.2, -0.8, -0.3, 0.14], A = [0.14, 0.5, 1, 1.5, 2, 2.62, 3.2, 3.95], C = [-2, -1.6, -1.2, -0.8, -0.3];
    both(F, KEEL, 0, 1, B.cream); both(A, KEEL2, 0, 1, B.cream); both(F, KEEL, 1, 2, B.cream); both(A, KEEL2, 1, 2, B.teal);
    both(F.slice(0, 5), KEEL, 2, 10, B.teal); both([-0.3, 0.14, ...A.slice(1)], KEEL2, 2, 10, B.teal); both(C, KEEL, 2, 10, B.glass);
    for (const sd of [1, -1]) {
        const sp = mesh(new THREE.BoxGeometry(1.0, 0.22, 1.7), B.cream, boat); sp.position.set(sd * 1.02, -0.62, 0.1);
        const tip = mesh(new THREE.CylinderGeometry(0.11, 0.11, 1.6, 10).rotateX(Math.PI / 2), B.coral, boat); tip.position.set(sd * 1.52, -0.62, 0.12);
        const seat = mesh(new THREE.BoxGeometry(0.4, 0.62, 0.1), B.seat, boat); seat.position.set(sd * 0.28, 0.02, -0.585); seat.rotation.x = 0.22;
        const cush = mesh(new THREE.BoxGeometry(0.4, 0.12, 0.5), B.seat, boat); cush.position.set(sd * 0.27, -0.36, -0.95);
    }
    const back = mesh(new THREE.PlaneGeometry(1.1, 1.1), B.dark, boat); back.position.set(0, 0.1, -0.31);
    const floor = mesh(new THREE.PlaneGeometry(1.1, 1.8).rotateX(-Math.PI / 2), B.dark, boat); floor.position.set(0, -0.5, -1.15);
    const dash = mesh(new THREE.BoxGeometry(1.02, 0.34, 0.3), B.dark, boat); dash.position.set(0, 0.07, -1.88);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.264), new THREE.MeshBasicMaterial({ map: panelTex, toneMapped: false })); face.position.set(0, 0.085, -1.7); face.rotation.x = -0.3; boat.add(face);
}
const slab = (parent, w, h, d, m, x = 0, y = 0, z = 0) => { const o = mesh(new THREE.BoxGeometry(w, h, d), m, parent); o.position.set(x, y, z); return o; };
// a wing or a fin: a flat lens in section, along x
const foil = (w, c, th) => { const s = new THREE.Shape(); s.moveTo(0, 0); s.quadraticCurveTo(-c * 0.12, th * 0.6, -c * 0.32, th * 0.62); s.quadraticCurveTo(-c * 0.7, th * 0.5, -c, 0); s.quadraticCurveTo(-c * 0.5, -th * 0.4, 0, 0); const g = new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false }); g.rotateY(Math.PI / 2); return g; };
export const BOAT = { gear: [], wings: [] };
slab(boat, 1.94, 0.15, 1.25, B.teal, 0, 0.83, 0.2);
for (const sd of [-1, 1]) {
    // the outer wing, folding back along the tail about its root's back corner (as the authored model's WingL and WingR)
    const w = hinge(boat, sd * 0.97, 0.8, 0.8), k = 2 * Math.PI / 3 / Math.sqrt(3); w.userData.fold = [-k, -sd * k, -sd * k]; BOAT.wings.push(w);
    const p = mesh(foil(3.66, 0.9, 0.17), B.cream, w); p.position.set(sd > 0 ? 0 : -3.66, 0.05, -1.2);
    const tip = mesh(foil(0.56, 1.2, 0.15), B.coral, w); tip.position.set(sd > 0 ? 3.66 : -4.22, 0.09, -1.18); tip.rotation.z = sd * 0.35;
    const flap = hinge(w, sd * 0.95, 0.04, -0.28), ail = hinge(w, sd * 2.78, 0.06, -0.26), sp = hinge(w, sd * 1.0, 0.13, -0.65);
    slab(flap, 1.8, 0.05, 0.4, B.cream, 0, 0, 0.19); slab(ail, 1.72, 0.045, 0.36, B.cream, 0, 0, 0.17); slab(sp, 1.1, 0.012, 0.24, B.cream, 0, 0, 0.12);
    BOAT[sd < 0 ? "flapL" : "flapR"] = flap; BOAT[sd < 0 ? "ailL" : "ailR"] = ail; BOAT[sd < 0 ? "spL" : "spR"] = sp;
}
{
    const pts = [[0.01, -0.62], [0.16, -0.52], [0.27, 0], [0.28, 0.45], [0.2, 1.15], [0.165, 1.36]].map(([r, y]) => new THREE.Vector2(r, y));
    const pod = mesh(new THREE.LatheGeometry(pts, 20).rotateX(Math.PI / 2), B.teal, boat); pod.position.y = 1.03;
    BOAT.prop = hinge(boat, 0, 1.02, 1.46); BOAT.disc = new THREE.Mesh(new THREE.CircleGeometry(0.85, 40), discMat); BOAT.disc.position.copy(BOAT.prop.position); BOAT.disc.userData.live = true; boat.add(BOAT.disc);
    for (let i = 0; i < 3; i++) { const b = mesh(new THREE.BoxGeometry(0.1, 0.8, 0.02).translate(0, 0.43, 0).rotateY(0.5), PM.bladeSolid, BOAT.prop); b.geometry.setAttribute("color", new THREE.Float32BufferAttribute(new Array(b.geometry.attributes.position.count * 3).fill(0.02), 3)); b.rotation.z = i * 2.094; }
    const sp = mesh(new THREE.ConeGeometry(0.16, 0.36, 18).rotateX(Math.PI / 2), B.cream, boat); sp.position.set(0, 1.02, 1.57);
}
{
    const sh = new THREE.Shape(); sh.moveTo(2.4, 0.15); sh.lineTo(3.58, 0.15); sh.lineTo(3.58, 1.74); sh.lineTo(3.26, 1.74); sh.quadraticCurveTo(3.0, 0.5, 2.4, 0.15);
    const g = new THREE.ExtrudeGeometry(sh, { depth: 0.08, bevelEnabled: false }); g.rotateY(-Math.PI / 2); g.translate(0.04, 0, 0); mesh(g, B.teal, boat);
    BOAT.rud = hinge(boat, 0, 0.9, 3.6); slab(BOAT.rud, 0.05, 1.44, 0.46, B.teal, 0, 0.12, 0.24);
    slab(boat, 3.0, 0.07, 0.6, B.cream, 0, 1.02, 3.32); BOAT.elev = hinge(boat, 0, 1.02, 3.62); slab(BOAT.elev, 3.0, 0.045, 0.32, B.cream, 0, 0, 0.16);
    BOAT.wr = hinge(boat, 0, -0.33, 2.8); slab(BOAT.wr, 0.02, 0.36, 0.17, PM.metal, 0, -0.17, 0.12);
}
{
    const tyre = new THREE.TorusGeometry(0.125, 0.055, 10, 20).rotateY(Math.PI / 2), hub = new THREE.CylinderGeometry(0.08, 0.08, 0.09, 12).rotateZ(Math.PI / 2);
    const foldOf = [[0, 0, 1.03], [0, 0, -1.03], [1.31, 0, 0]], from = [[0.68, -0.56, 0.34], [-0.68, -0.56, 0.34], [0, -0.45, -1.72]];
    HULLS.tide.gear.at.slice(0, 3).forEach((p, i) => {
        const g = hinge(boat, ...from[i]), d = new THREE.Vector3(p[0] - from[i][0], p[1] + 0.18 - from[i][1], p[2] - from[i][2]);
        const leg = mesh(new THREE.CylinderGeometry(0.022, 0.03, d.length(), 8), PM.metal, g); leg.position.copy(d).multiplyScalar(0.5); leg.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize());
        for (const [geo, m] of [[tyre, PM.tyre], [hub, B.cream]]) mesh(geo, m, g).position.copy(d);
        g.userData.fold = foldOf[i]; g.userData.y0 = from[i][1]; BOAT.gear.push(g);
    });
}
for (const o of [BOAT.flapL, BOAT.flapR, BOAT.ailL, BOAT.ailR, BOAT.spL, BOAT.spR, BOAT.elev, BOAT.rud, BOAT.wr, BOAT.prop, ...BOAT.gear, ...BOAT.wings]) o.userData.moves = true;
// one kind of geometry throughout, so that the fixed parts merge
boat.traverse(o => {
    if (!o.isMesh || o.userData.live) return;
    if (o.geometry.index) o.geometry = o.geometry.toNonIndexed();
    if (!o.geometry.attributes.uv) o.geometry.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array(o.geometry.attributes.position.count * 2), 2));
});
const _q = new THREE.Quaternion(), _a = new THREE.Vector3();
// turned by f (0 to 1) of a fold: [x, y, z], a turn about that axis by its length in radians
export function foldTurn(out, fold, f) { _a.set(fold[0], fold[1], fold[2]); const a = _a.length(); return a > 0 ? out.setFromAxisAngle(_a.divideScalar(a), a * f) : out.identity(); }
// this frame's pose (plane/aircraft.js poseAircraft: the same numbers as the authored model's)
export function poseBoat(p, dt) {
    const S = BOAT;
    S.flapL.rotation.x = S.flapR.rotation.x = p.flap; S.ailL.rotation.x = p.ailL; S.ailR.rotation.x = p.ailR; S.spL.rotation.x = S.spR.rotation.x = p.spoil;
    S.elev.rotation.x = p.elev; S.rud.rotation.y = p.rud;
    const up = 1 - (p.gear ?? 1), e = up * up * (3 - 2 * up);
    S.gear.forEach((g, i) => { g.quaternion.copy(foldTurn(_q, g.userData.fold, e)); g.position.y = g.userData.y0 + (up > 0 ? 0 : p.comp[i] || 0); });
    S.wr.rotation.set(-1.75 * (1 - (p.wrud || 0)), (p.wrud || 0) * p.rud * 1.2, 0, "YXZ");
    S.wings.forEach(w => w.quaternion.copy(foldTurn(_q, w.userData.fold, p.fold || 0)));
    S.prop.rotation.z += p.spin * dt;
}
// its fixed parts merged, once (it wears no upgrade parts)
let baked = false; const movers = [];
export function bakeBoat() { if (baked) return; baked = true; bake(boat); boat.traverse(o => { if (o.userData.moves) movers.push(o); }); movers.forEach(o => bake(o)); }

export const isBoat = id => !!(AC[id] && AC[id].hull && frameOf(id).tyre);
