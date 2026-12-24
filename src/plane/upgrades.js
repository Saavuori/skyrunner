import * as THREE from "three";
import { AC, UPS, fits, save, spanOf } from "../progress.js";
import { lin, phys, std } from "../render/graphics.js";
import { bake, bakeSkinned, unbake } from "../render/batch.js";
import { FLOATS } from "../data/sea.js";
import { FUS, PM, plane, disc, flapSlabs, gearParts, hinge, loft, mesh, paintWing, proc, prop, setProp, spinner, tankGeo, tipTanks, twinParts, wing, wingChord, wingLE, wingTop } from "./model.js";
import { bakeBoat, isBoat } from "./boat.js";
import { bakeJet, isJet } from "./jet.js";
import { hasLikeness } from "./likeness.js";
import { AIR, useModel, wantModels, whenModel } from "./aircraft.js";
import { dressRig } from "./rig.js";

// ---------- what the upgrades look like: every level of every upgrade changes the plane ----------
const PX = {
    chrome: std("#eef1f4", { metalness: 1, roughness: 0.13 }), soot: std("#4a433c", { metalness: 0.6, roughness: 0.55 }),
    dark: std("#1d1f22", { roughness: 0.6 }), redSpin: phys("#b5261d", { metalness: 0.25 }),
};
const LOOK = {};
{
    // engine: exhaust stacks below each side of the cowl, a chin air scoop, cooling louvres, a gold nose band
    const stackGeo = new THREE.CylinderGeometry(0.042, 0.05, 1, 10); stackGeo.translate(0, -0.5, 0);
    LOOK.stacks = [];
    for (const s of [-1, 1]) for (const z of [-2.98, -2.72]) { const m = mesh(stackGeo, PX.soot); m.position.set(s * 0.49, -0.36, z); m.rotation.set(-0.55, 0, s * 0.5); LOOK.stacks.push(m); }
    LOOK.scoop = hinge(proc, 0, -0.6, -2.95);
    const sg = new THREE.CylinderGeometry(0.17, 0.21, 0.8, 18, 1, true); sg.rotateX(Math.PI / 2); sg.scale(1, 0.55, 1);
    mesh(sg, PM.solid, LOOK.scoop);
    const mouth = new THREE.CircleGeometry(0.17, 18); mouth.rotateY(Math.PI); mouth.scale(1, 0.55, 1); mouth.translate(0, 0, -0.38);
    mesh(mouth, PX.dark, LOOK.scoop, false);
    LOOK.louvres = new THREE.Group(); proc.add(LOOK.louvres);
    const lg = new THREE.BoxGeometry(0.03, 0.03, 0.36);
    for (const s of [-1, 1]) for (let k = 0; k < 4; k++) mesh(lg, PX.dark, LOOK.louvres, false).position.set(s * (0.556 - k * 0.004), -0.1 + k * 0.075, -2.62);
    LOOK.band = mesh(loft(FUS, { z0: -3.72, z1: -3.32, steps: 6, grow: 0.007 }), PM.gold);
    // fuel: drop tanks on pylons under each wing (the tip tanks are above)
    LOOK.drops = [-1, 1].map(s => { const g = hinge(wing, s * 3.05, 0.42, -0.45); mesh(tankGeo(0.2, 2.0), PM.solid, g); mesh(new THREE.BoxGeometry(0.05, 0.2, 0.7), PM.solid, g).position.y = 0.25; return g; });
    // wings: vortex generators along the upper leading edge, and chordwise fences
    const vgs = [];
    for (const s of [-1, 1]) for (let X = 1.0; X < 4.35; X += 0.26) vgs.push([s * X, (vgs.length % 2 ? 1 : -1) * 0.3]);
    LOOK.vgs = new THREE.InstancedMesh(new THREE.BoxGeometry(0.008, 0.045, 0.08), PM.metal, vgs.length);
    const dm = new THREE.Object3D();
    vgs.forEach(([X, a], i) => { dm.position.set(X, wingTop(X, 0.1) + 0.018, wingLE(X) + wingChord(X) * 0.1); dm.rotation.set(0, a, 0); dm.updateMatrix(); LOOK.vgs.setMatrixAt(i, dm.matrix); });
    LOOK.vgs.castShadow = true; wing.add(LOOK.vgs);
    LOOK.fences = [-1, 1].map(s => {
        const X = s * 2.95, sh = new THREE.Shape(), us = [0.01, 0.05, 0.12, 0.22, 0.35, 0.5, 0.65];
        us.forEach((u, i) => { const z = wingLE(X) + u * wingChord(X), y = wingTop(X, u) - 0.01; i ? sh.lineTo(z, y) : sh.moveTo(z, y); });
        us.slice().reverse().forEach(u => sh.lineTo(wingLE(X) + u * wingChord(X), wingTop(X, u) + 0.07 * Math.min(1, u * 8)));
        const geo = new THREE.ExtrudeGeometry(sh, { depth: 0.014, bevelEnabled: false }); geo.rotateY(-Math.PI / 2); geo.translate(X + 0.007, 0, 0);
        return mesh(geo, PM.solid, wing);
    });
    // cargo: a pod under the belly and cargo doors on both sides of the rear cabin
    const POD = [[-1.5, 0.04, 0.03, 0.08], [-1.3, 0.24, 0.12, 0.02], [-0.9, 0.34, 0.16, -0.02], [0.5, 0.34, 0.16, -0.01], [1.1, 0.26, 0.13, 0.04], [1.5, 0.04, 0.03, 0.2]];
    LOOK.pod = mesh(loft(POD, { seg: 28, steps: 24 }), PM.red);
    LOOK.pod.position.y = -0.68;
    LOOK.podBand = mesh(loft(POD, { z0: -0.75, z1: -0.45, seg: 28, steps: 3, grow: 0.008 }), PM.gold, LOOK.pod);
    LOOK.doors = [[-0.42, 0.3], [Math.PI - 0.3, Math.PI + 0.42]].map(([a, b]) => mesh(loft(FUS, { z0: 0.66, z1: 1.32, t0: a, t1: b, seg: 8, steps: 6, grow: 0.01 }), PM.red, proc, false));
}
// what each level adds, for the hangar
// (the words are content, in src/data/upgrades.js)
export const LOOKS = Object.fromEntries(UPS.map(u => [u.id, u.looks]));
// The Floats upgrade: two amphibious floats under the fuselage on struts, a wheel under each float's step and one in
// each bow (data/sea.js FLOATS places them, as the flight model does). Made here for every aircraft, the authored
// models too: a part of the plane's group beside the model, shown when the upgrade is fitted.
export const floatGear = new THREE.Group();
{
    const FL = FLOATS, hull = std("#dfe3e6", { metalness: 0.55, roughness: 0.38 }), keel = std("#8f1d17", { roughness: 0.6 }), z0 = FL.along[0] - 0.5, z1 = FL.along[FL.along.length - 1] + 0.5, len = z1 - z0, zc = (z0 + z1) / 2;
    const r = 0.36, hg = new THREE.CapsuleGeometry(r, len - 2 * r, 8, 16); hg.rotateX(Math.PI / 2); hg.scale(0.92, FL.depth / (2 * r), 1);
    // the bottom's red anti-fouling: the same hull, a little larger, its upper half cut away
    const kg = hg.clone(); kg.scale(1.02, 1.02, 1.005);
    { const pp = kg.attributes.position; for (let i = 0; i < pp.count; i++) if (pp.getY(i) > -0.05) pp.setY(i, -0.05); kg.computeVertexNormals(); }
    const strut = new THREE.CylinderGeometry(0.035, 0.035, 1, 8), tyre = new THREE.CylinderGeometry(0.19, 0.19, 0.12, 14); tyre.rotateZ(Math.PI / 2);
    const cy = FL.y + FL.depth / 2;
    const between = (a, b) => { const m = new THREE.Mesh(strut, PM.metal), d = b.clone().sub(a); m.position.copy(a).addScaledVector(d, 0.5); m.scale.y = d.length(); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); m.castShadow = true; floatGear.add(m); };
    for (const sd of [-1, 1]) {
        const f = new THREE.Mesh(hg, hull); f.position.set(sd * FL.x, cy, zc); f.castShadow = true; floatGear.add(f);
        const k = new THREE.Mesh(kg, keel); k.position.copy(f.position); floatGear.add(k);
        for (const z of [-1.5, 0.6]) { between(new THREE.Vector3(sd * FL.x, FL.y + FL.depth - 0.05, z), new THREE.Vector3(sd * 0.48, -0.62, z)); between(new THREE.Vector3(sd * FL.x, FL.y + FL.depth - 0.05, z), new THREE.Vector3(sd * FL.x * 0.3, -0.55, z + 0.5)); }
        for (const z of [0.1, -2.4]) { const w = new THREE.Mesh(tyre, PX.dark); w.position.set(sd * FL.x, -1.55 - FL.drop + 0.19, z); floatGear.add(w); }
    }
    // the spreader bars between the floats
    for (const z of [-1.5, 0.6]) between(new THREE.Vector3(-FL.x, FL.y + FL.depth - 0.1, z), new THREE.Vector3(FL.x, FL.y + FL.depth - 0.1, z));
    floatGear.visible = false;
    plane.add(floatGear);
}
export let dressed = save.up;
// the parts that move against the airframe (marked in plane/model.js)
let _movers = null;
const movers = () => _movers || (_movers = (() => { const a = []; proc.traverse(o => { if (o.userData.moves) a.push(o); }); return a; })());
const planeId = () => AC[save.plane] ? save.plane : "runner";
// dress the plane for upgrade levels lv: the authored model of the aircraft flown, once it has loaded (it is fetched
// now if it hasn't been), or the procedural one until then
export function dressPlane(lv = save.up) {
    dressed = lv;
    // back to the separate parts first: dressing switches them on and off (bake() at the end merges again)
    if (AIR.rig) unbake(AIR.rig.root);
    const R = useModel(planeId());
    floatGear.visible = (lv.floats || 0) >= 1 && fits("floats", planeId());
    if (!R) { wantModels(planeId()); if (isBoat(planeId())) bakeBoat(); else if (isJet(planeId())) bakeJet(); else if (!hasLikeness(planeId())) dressProc(lv); return; }
    for (const w of R.wells) w.scale.setScalar(1);
    dressRig(R, lv);
    // on floats the wheels are in them: the legs and wheels of the land gear come off
    if (floatGear.visible) { for (const u of R.ups) if (u.upg === "gear") u.node.visible = false; for (const g of R.gear) { if (g.leg) g.leg.visible = false; g.wheel.visible = false; } }
    // every part as dressed (the upgrade parts), moving or not, merged into a mesh per material (render/batch.js:
    // the moving parts are moved on the GPU)
    bakeSkinned(R.root);
}
// when an aircraft's model arrives and it is the one being flown, it takes over from the procedural one
for (const id of Object.keys(AC)) whenModel(id).then(g => { if (g && planeId() === id && !AIR.rig) dressPlane(dressed); });
// the procedural model, dressed for lv (also for the parked sister ship when its aircraft's model hasn't loaded)
export function dressProc(lv) {
    unbake(proc); movers().forEach(o => unbake(o));
    const A = AC[save.plane] || AC.runner;
    PM.red.color.copy(lin(A.paint));
    prop.visible = disc.visible = !A.pf || A.pf > 0.5; twinParts.forEach(g => g.visible = A.pf < 0.5);
    const span = spanOf(lv);
    wing.scale.x = span;
    const e = lv.engine;
    LOOK.stacks.forEach(m => { m.visible = e >= 1; m.material = e >= 4 ? PX.chrome : PX.soot; m.scale.y = e >= 4 ? 0.42 : 0.26; });
    LOOK.scoop.visible = e >= 2; LOOK.louvres.visible = e >= 3; LOOK.band.visible = e >= 5;
    spinner.material = e >= 5 ? PM.gold : e >= 4 ? PX.chrome : e >= 2 ? PX.redSpin : PM.spinner;
    setProp(lv.eff); spinner.scale.z = lv.eff >= 5 ? 1.55 : 1;
    const t = lv.tank;
    tipTanks.forEach(m => { m.visible = t >= 1; const k = t >= 2 ? 1 : 0.68; m.scale.set(k / span, k, k); m.material = t >= 3 ? PM.gold : PM.red; });
    LOOK.drops.forEach(g => { g.visible = t >= 4; g.scale.x = 1 / span; g.children.forEach(m => m.material = t >= 5 ? PM.gold : PM.solid); });
    paintWing(lv.wing);
    LOOK.vgs.visible = lv.wing >= 2; LOOK.fences.forEach(m => m.visible = lv.wing >= 3);
    flapSlabs.forEach(m => m.scale.set(lv.wing >= 3 ? 1.12 : 1, 1, lv.wing >= 3 ? 1.3 : 1));
    const g = lv.gear, k = (g >= 1 ? 1.15 : 1) * A.tyre;
    gearParts.forEach(w => {
        // bigger tyres keep their bottom where the physics puts the contact point
        w.tyre.scale.setScalar(k); w.hub.scale.setScalar(k); w.tyre.position.y = w.hub.position.y = -0.95 + 0.3 * k;
        w.hub.material = g >= 2 ? PM.gold : PM.metal;
        w.leg.scale.set(g >= 2 ? 1.5 : 1, 1, g >= 2 ? 1.5 : 1); w.leg.material = g >= 4 ? PX.chrome : PM.metal;
        w.spat.visible = g >= 3 && !(lv.floats >= 1); w.leg.visible = w.tyre.visible = w.hub.visible = !(lv.floats >= 1); w.spat.material = g >= 4 ? PX.chrome : PM.red; w.spat.position.y = -0.95 + 0.3 * k + 0.07; w.spat.scale.setScalar(k);
    });
    const h = lv.hold;
    LOOK.pod.visible = h >= 1; LOOK.pod.scale.set(1, h >= 2 ? 1 : 0.8, [1, 0.72, 1, 1, 1.15][h]); LOOK.podBand.visible = h >= 4;
    LOOK.doors.forEach(m => m.visible = h >= 3);
    // the airframe's fixed parts, as dressed, merged into a few meshes: a third of the draw calls it had
    bake(proc);
    // each moving part (a gear leg with its wheel, the propeller, a control surface) is merged within itself too
    movers().forEach(o => bake(o));
}
