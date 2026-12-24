import * as THREE from "three";
import { V3 } from "../util.js";
import { getAsset, wantAsset, whenAsset } from "../assets.js";
import { PM, ailL, ailR, beacon, cockpit, elev, flapL, flapR, gearPiv, landLight, plane, proc, prop, rudder, spL, spR, strobes, twinProps } from "./model.js";
import { boat, isBoat, poseBoat } from "./boat.js";
import { isJet, jetBody, poseJet } from "./jet.js";
import { hasLikeness, likeness, poseLikeness, showLikeness } from "./likeness.js";
import { cloneRig, dressRig, poseRig, rigFrom } from "./rig.js";
import { bake, cloneBaked, unbake } from "../render/batch.js";

// ---------- the aircraft on screen: the authored model when it has loaded, the procedural one until then ----------
// assets/manifest.json lists each aircraft's model (aircraft.<id>) and its light far copy (aircraft.<id>.lod1).
// The plane group (plane/model.js) holds whichever is drawn; plane/upgrades.js dresses it, and the render loop and the
// hangar move its parts through poseAircraft(), the same for both.
export const modelId = (id, lod = 0) => `aircraft.${id}${lod ? ".lod1" : ""}`;
const RIGS = {}, LODS = {};
// the authored model of aircraft id, ready to fly, or null while it hasn't loaded (or if it failed)
export function rigFor(id) {
    if (RIGS[id]) return RIGS[id];
    const g = getAsset(modelId(id));
    return g ? (RIGS[id] = rigFrom(g, 0, id)) : null;
}
// the far copy's rig (one per aircraft: copy it with cloneRig before placing it)
export function lodFor(id) {
    if (LODS[id]) return LODS[id];
    const g = getAsset(modelId(id, 1));
    return g ? (LODS[id] = rigFrom(g, 1, id)) : null;
}
// fetch an aircraft's models now (the one just picked, the one the game starts with), and a floating hull's waterline
export const wantModels = id => Promise.all([wantAsset(modelId(id)), wantAsset(modelId(id, 1)), wantAsset(`${modelId(id)}.waterline`)]);
export const whenModel = (id, lod = 0) => whenAsset(modelId(id, lod));

// which model is on the plane now: the rig, or null for the procedural one
export const AIR = { rig: null, cockpitView: false };
// put aircraft id's model on the plane, or the procedural one if it has none yet; returns the rig or null
export function useModel(id) {
    const R = rigFor(id);
    if (AIR.rig && AIR.rig !== R) plane.remove(AIR.rig.root);
    AIR.rig = R;
    const own = !R && hasLikeness(id); showLikeness(own ? id : null);
    proc.visible = !R && !own && !isBoat(id) && !isJet(id); boat.visible = !R && isBoat(id); jetBody.visible = !R && isJet(id);
    if (R) {
        if (R.root.parent !== plane) plane.add(R.root);
        // the landing light shines from the model's lamp, along it
        const L = R.lights.LandingLight;
        if (L) { landLight.position.copy(L.position); landLight.target.position.copy(L.position).add(new V3(0, 0, -80).applyQuaternion(L.quaternion)).add(new V3(0, -6, 0)); }
    } else { landLight.position.set(-1.6, 0.6, -1.2); landLight.target.position.set(-1.6, -14, -80); }
    return R;
}
// the root that holds the model drawn now (what upgrades.js bakes)
export const modelRoot = () => AIR.rig ? AIR.rig.root : boat.visible ? boat : jetBody.visible ? jetBody : likeness.visible ? likeness : proc;
export function dressModel(lv) { if (AIR.rig) dressRig(AIR.rig, lv); }

// the parts at rest: what the hangar shows
export const REST = { flap: 0, ailL: 0, ailR: 0, elev: 0, rud: 0, spoil: 0, comp: [0.1, 0.1, 0.1], roll: 0, spin: 0, blur: 0, strobe: false, beacon: false, lamps: 0, gear: 1, wrud: 0, fold: 0, furl: 0 };
// move the plane's parts for this frame (see poseRig in plane/rig.js for p)
export function poseAircraft(p, dt) {
    if (AIR.rig) { poseRig(AIR.rig, p, dt); return; }
    if (boat.visible) { poseBoat(p, dt); return; }
    if (jetBody.visible) { poseJet(p); return; }
    if (likeness.visible) { poseLikeness(p, dt); return; }
    flapL.rotation.x = flapR.rotation.x = p.flap;
    ailL.rotation.x = p.ailL; ailR.rotation.x = p.ailR;
    elev.rotation.x = p.elev; rudder.rotation.y = p.rud;
    spL.rotation.x = spR.rotation.x = p.spoil;
    gearPiv.forEach((g, i) => g.position.y = -0.6 + (p.comp[i] || 0));
    prop.rotation.z += p.spin * dt; twinProps[0].rotation.z += p.spin * dt; twinProps[1].rotation.z -= p.spin * dt;
    PM.blade.opacity = 1 - p.blur * 0.88;
    strobes.forEach(s => s.visible = p.strobe);
    beacon.visible = p.beacon;
}
// the cockpit's inside: the procedural one only in the cockpit view; the model's always (its glass is clear)
export function showCockpit(on) {
    AIR.cockpitView = on;
    cockpit.visible = on && !AIR.rig && !boat.visible && !jetBody.visible && !likeness.visible;
    if (AIR.rig && AIR.rig.cockpit) AIR.rig.cockpit.visible = true;
    // from the seat a turning propeller is all but invisible: its blur disc (drawn for the views from outside) would
    // hang in the windscreen as a ring
    if (AIR.rig) for (const p of AIR.rig.props) p.disc.visible = !on;
}

// a copy of the plane as it is dressed now, for the replay: the full model close up, and the far copy beyond `far`
// metres when there is one (switch with ghostLod)
export function ghostOf(far = 140) {
    const g = new THREE.Group(), near = cloneBaked(modelRoot());
    near.visible = true; g.add(near);
    const L = AIR.rig && lodFor(AIR.rig.id);
    let lod = null;
    if (L) { lod = cloneRig(L); dressRig(lod, {}); lod.root.visible = false; g.add(lod.root); }
    g.traverse(o => { if (o.userData.live) o.visible = false; });
    g.userData.ghost = { near, lod: lod && lod.root, far };
    bake(near);
    return g;
}
export function ghostLod(g, camPos) {
    const G = g.userData.ghost; if (!G || !G.lod) return;
    const far = g.position.distanceTo(camPos) > G.far;
    G.near.visible = !far; G.lod.visible = far;
}
export function dropGhost(g) { if (g && g.userData.ghost) unbake(g.userData.ghost.near); }
// a parked copy of aircraft id, stock and still (the sister ship on the apron): the far model if it has loaded, else null
export function parkedCopy(id) {
    const L = lodFor(id);
    if (!L) return null;
    const c = cloneRig(L);
    dressRig(c, {});
    c.root.traverse(o => { if (o.userData.live) o.visible = false; });
    return c.root;
}
