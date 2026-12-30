import { PAINT } from "../data/light.js";
import * as THREE from "three";
import { abs, dot, float, frontFacing, mix, normalView, positionViewDirection, pow, select } from "three/tsl";
import { glowTex, lin } from "../render/graphics.js";
import { discMat, panelTex } from "./model.js";
import { inCraftLight } from "../render/landlight.js";
import { noiseTex } from "../render/sea.js";
import { mirrors, skyUniforms } from "../render/sky.js";
import { worn } from "../render/wear.js";
import { wetHull } from "../render/waterline.js";
import { foldTurn } from "./boat.js";
import { isJet } from "./jet.js";
import { hasCockpit } from "./cockpit.js";
import { frameOf } from "./frame.js";
import { AC } from "../progress.js";

// ---------- the authored aircraft: a glTF model made in Blender (assets/aircraft/, its README is the contract) ----------
// rigFrom(gltf) gets a loaded model ready to fly once (materials, shadows, the instrument panel, the glass, light
// glows, propeller discs) and finds its parts by name: control surfaces, propellers and their blade sets, gear legs
// and wheels, light anchors, and the up_<upgrade>_<level>_<part> upgrade parts. dressRig() shows the parts for a set of
// upgrade levels; poseRig() moves them each frame. cloneRig() makes another copy that shares the geometry and the
// materials (the sister ship on the apron, the replay's plane far away). The procedural model in plane/model.js is
// the fallback whenever a model hasn't loaded or failed.
const UP = /^up_([a-z]+)_(\d+)_(.+)$/;
export const SURFACES = { flapL: "FlapL", flapR: "FlapR", ailL: "AileronL", ailR: "AileronR", spL: "SpoilerL", spR: "SpoilerR", elev: "Elevator", rud: "Rudder" };
// the pilot's eye in the models' cabin (the same in all three, from art/scripts/sr_cockpit.py): the left front seat,
// head against the headrest. Not the cabin's centre line, where the eye sat on the compass, 0.4 m away.
export const EYE = { eye: [-0.28, 0.56, -1.1], at: [-0.28, 0.06, -11.1] };
export const LIGHTS = ["NavL", "NavR", "StrobeL", "StrobeR", "Beacon", "TailLight", "LandingLight", "TaxiLight"];
// the gear in the physics' order (flight/physics.js WHEELS): right main, left main, nose
export const GEAR = [["GearR", "WheelR", "LegR", "R"], ["GearL", "WheelL", "LegL", "L"], ["GearN", "WheelN", "LegN", "N"]];
// the height of the tyres' bottoms in the model, where the physics puts the wheels' contact at rest
const TYRE_BOTTOM = -1.55;

// glass: tinted and mostly clear head-on, a mirror of the sky at a glancing angle (Fresnel), and barely there from
// inside, so the cockpit view looks out through it; both sides in one draw (they don't overlap much). Alpha blending dims a reflection with the alpha, so the alpha
// rises with the reflection.
function glassMaterial(src) {
    const m = new THREE.MeshPhysicalNodeMaterial({ color: src.color.clone(), roughness: 0.035, metalness: 0, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true });
    m.envMapIntensity = 1.3; m.name = src.name;
    const base = Math.min(0.9, src.opacity), fr = pow(float(1).sub(abs(dot(normalView, positionViewDirection))), 4);
    m.opacityNode = select(frontFacing, mix(float(base * 0.85), float(0.96), fr), float(Math.min(base, 0.3) * 0.5));
    return m;
}
const LAMPS = ["navL", "navR", "strobes", "tail", "beacon"];
function glow(color, size, parent, live = true) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: lin(color).multiplyScalar(0.4), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
    s.scale.set(size, size, 1); s.userData.size = size; s.userData.live = live; s.castShadow = false; parent.add(s); return s;
}
// once per loaded model: what every copy of it shares
function prepare(gltf) {
    if (gltf.userData.rigged) return;
    gltf.userData.rigged = true;
    const glass = new Map(), blades = new Map(), json = gltf.parser && gltf.parser.json, as = gltf.parser && gltf.parser.associations;
    gltf.scene.traverse(o => {
        // the name the node has in the file: the loader makes repeated names unique ("Blades" in the twin's right
        // propeller becomes "Blades_1", which is the left one's level-1 set), so parts are found by this one
        const a = as && as.get(o);
        if (a && a.nodes !== undefined && json.nodes[a.nodes] && json.nodes[a.nodes].name) o.userData.src = json.nodes[a.nodes].name;
        if (o.userData.default_hidden) o.visible = false;
        if (!o.isMesh) return;
        const mat = o.material, name = mat.name || "";
        if (/Glass$/.test(name)) {
            if (!glass.has(mat)) glass.set(mat, mirrors([inCraftLight(glassMaterial(mat))])[0]);
            o.material = glass.get(mat); o.castShadow = false; o.receiveShadow = false; o.renderOrder = 2;
            return;
        }
        // the exporter made every material double-sided; the meshes are closed and their normals face out
        mat.side = THREE.FrontSide; inCraftLight(mat); mirrors([mat]);
        if (mat.clearcoat > PAINT.coat) { mat.clearcoat = PAINT.coat; mat.clearcoatRoughness = PAINT.rough; mat.envMapIntensity = PAINT.mirror; }
        // a flying boat's outside is wet to just above the water it lies in
        if (/^tide(_lod1)?\.(Paint|Trim|Parts)$/.test(name) && !mat.colorNode) wetHull(mat, noiseTex);
        if (/\.(Paint|Trim|Parts|Upgrades|Floats)$/.test(name)) worn(mat);
        o.castShadow = !/Interior|PanelScreen/.test(name); o.receiveShadow = true;
        if (/PanelScreen$/.test(name)) {
            // the game's instrument canvas on the panel face; the glTF's v runs down the image, the canvas's up
            const g = o.geometry = o.geometry.clone(), uv = g.attributes.uv;
            for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i));
            o.material = new THREE.MeshBasicMaterial({ map: panelTex, toneMapped: false });
        }
    });
    // the blades fade into the blur disc as the propeller spins up: their own material, so the gear's doesn't fade too
    gltf.scene.traverse(o => {
        if (!o.isMesh || !/^Blades/.test(o.name)) return;
        if (!blades.has(o.material)) { const b = o.material.clone(); b.transparent = true; blades.set(o.material, b); }
        o.material = blades.get(o.material);
    });
    gltf.userData.bladeMats = [...blades.values()];
}
// the rig of a model's scene (the loaded one or a copy of it)
function rigOf(root, gltf, lod, id) {
    const n = {};
    root.updateMatrixWorld(true);
    root.traverse(o => { const k = o.userData.src || o.name; if (k && !(k in n)) n[k] = o; });
    const TYRE = frameOf(id).tyre ?? TYRE_BOTTOM;
    const R = { id, root, lod, n, gltf, bladeMats: gltf.userData.bladeMats, surf: {}, props: [], gear: [], ups: [], lights: {}, missing: [] };
    for (const [k, name] of Object.entries(SURFACES)) { R.surf[k] = n[name]; if (!n[name]) R.missing.push(name); else n[name].userData.moves = true; }
    // propellers (a jet has none): one in the nose, or two on the twin turning opposite ways (its right one is mirrored), four on the freighter
    const props = isJet(id) ? [] : n.Prop ? [[n.Prop, 1, n.Spinner, ""]] : [[n.PropL, 1, n.SpinnerL, "L"], [n.PropR, -1, n.SpinnerR, "R"], ...n.PropL2 ? [[n.PropL2, 1, n.SpinnerL2, "L2"], [n.PropR2, -1, n.SpinnerR2, "R2"]] : []];
    for (const [node, dir, spinner, side] of props) {
        if (!node) { R.missing.push("Prop" + side); continue; }
        const named = k => node.children.find(c => (c.userData.src || c.name) === k);
        const sets = [named("Blades") || named("Blades" + side), ...[1, 2, 3, 4, 5].map(i => named("Blades_" + i))];
        // (one that takes no propeller upgrades has only the blades it was made with)
        const one = AC[id] && (AC[id].without || []).includes("eff");
        if (one ? !sets[0] : sets.some(s => !s)) R.missing.push(`Prop${side} blade sets`);
        node.userData.moves = true;
        // the disc is as big as the blades reach
        const box = new THREE.Box3().setFromObject(sets[0] || node, true), fold = [sets[0], named("Blades2")].filter(o => o && o.userData.fold), r = Math.max(box.max.x - box.min.x, box.max.y - box.min.y) / (fold.length ? 1 : 2) + (fold.length ? Math.abs(sets[0].position.x) : 0) || 0.9;
        let disc = root.children.find(c => c.userData.disc === side);
        if (!disc) { disc = new THREE.Mesh(new THREE.CircleGeometry(r, 40), discMat); disc.position.copy(node.position); disc.position.z -= 0.02; disc.userData = { live: true, disc: side }; disc.castShadow = false; root.add(disc); }
        for (const o of fold) o.userData.moves = true;
        R.props.push({ node, dir, sets, spinner, side, disc, r, fold });
    }
    for (const [g, w, l, side] of GEAR) {
        const node = n[g], wheel = n[w];
        if (!node || !wheel) { R.missing.push(node ? w : g); continue; }
        node.userData.moves = true; wheel.userData.moves = true;
        // the tyre's radius: from its axle down to where the tyres touch
        R.gear.push({ node, wheel, leg: n[l], side, y0: node.position.y, wy0: wheel.position.y, r: node.position.y + wheel.position.y - (side === "N" ? frameOf(id).nose ?? TYRE : TYRE), spin: 0 });
        if (node.userData.fold) wheel.rotation.order = "ZYX";   // folded flat, it still turns about its own axle
    }
    // a flying boat's own moving parts: the openings its wheels fold into (shut by shrinking away), the rudder in the
    // water, and wings that fold in the hangar
    R.wells = ["WellR", "WellL", "WellN"].map(k => n[k]).filter(Boolean);
    R.wrud = n.WaterRudder && n.WaterRudder.userData.fold ? n.WaterRudder : null;
    R.wings = [n.WingR, n.WingL].filter(o => o && o.userData.fold);
    // the cockpit's controls, where they are nodes of their own: they move as the pilot's hands and feet would move them
    R.sticks = [n.StickL, n.StickR].filter(Boolean); R.pedals = ["PedalLL", "PedalRL", "PedalLR", "PedalRR"].filter(k => n[k]).map(k => { n[k].userData.foot = k.endsWith("L") ? 1 : -1; return n[k]; });
    R.lever = n.Throttle || null; R.wlever = n.WheelLever || null; R.flever = n.FlapLever || null; R.blever = n.BrakeLever || null;
    for (const o of [...R.wells, ...R.wings, ...R.sticks, ...R.pedals, ...[R.wrud, R.lever, R.wlever, R.flever, R.blever].filter(Boolean)]) o.userData.moves = true;
    if (R.wrud) R.wrud.rotation.order = "YXZ";
    for (const name of LIGHTS) { R.lights[name] = n[name]; if (!n[name]) R.missing.push(name); }
    if (!n.Body) R.missing.push("Body");
    if (lod === 0) for (const name of ["Cockpit", "PanelFace", "Glass"]) if (!n[name]) R.missing.push(name);
    R.cockpit = n.Cockpit || null; R.panel = n.PanelFace || null;
    // (the plain interior and the panes stay their own meshes where a detailed cockpit takes their place: plane/cockpit.js)
    if (lod === 0 && hasCockpit(id)) for (const o of [n.Cockpit, n.Glass]) if (o) o.traverse(c => { c.userData.noBake = true; });
    // light glows on the anchors: red and green navigation lights, white strobes and tail light, the red beacon, the
    // landing and taxi lights (on at night); the anchors' own positions are kept to move with the wing tips
    const L = R.lights, has = (a, kind) => a && a.children.find(c => c.userData.glow === kind);
    const add = (a, kind, col, size) => { if (!a) return null; const s = has(a, kind) || glow(col, size, a); s.userData.glow = kind; return s; };
    R.glow = {
        navL: add(L.NavL, "nav", "#ff2a20", 0.7), navR: add(L.NavR, "nav", "#2aff5a", 0.7),
        strobes: [add(L.StrobeL, "strobe", "#ffffff", 1.8), add(L.StrobeR, "strobe", "#ffffff", 1.8)].filter(Boolean),
        beacon: add(L.Beacon, "beacon", "#ff3020", 0.9), tail: add(L.TailLight, "tail", "#ffffff", 0.45),
        land: add(L.LandingLight, "land", "#fff4e0", 1.6), taxi: add(L.TaxiLight, "taxi", "#fff4e0", 1.1),
    };
    R.home = {};
    for (const k of ["NavL", "NavR", "StrobeL", "StrobeR"]) if (L[k]) R.home[k] = L[k].position.clone();
    // the upgrade parts
    root.traverse(o => { const m = UP.exec(o.userData.src || o.name); if (m) R.ups.push({ node: o, upg: m[1], lvl: +m[2], part: m[3], x0: o.position.x }); });
    if (n.Floats) n.Floats.visible = false;   // seaplanes come later
    return R;
}
export function rigFrom(gltf, lod = 0, id = "") {
    prepare(gltf);
    return rigOf(gltf.scene, gltf, lod, id);
}
// another copy of a rig's model: same geometry and materials, its own nodes
export function cloneRig(R) {
    return rigCopy(R, R.root.clone(true));
}
// the rig of a copy of R's root made some other way (render/batch.js cloneBaked, of one that is baked)
export const rigCopy = (R, root) => rigOf(root, R.gltf, R.lod, R.id);

// show the parts for upgrade levels lv ({ engine, tank, eff, wing, gear, hold }): of the parts of one kind that replace
// each other (a tip tank, a leg, a spinner), only the highest level at or below the one fitted
export function dressRig(R, lv) {
    const best = new Map();
    for (const u of R.ups) {
        u.node.visible = false;
        if (u.lvl > (lv[u.upg] || 0)) continue;
        const k = u.upg + "|" + u.part, b = best.get(k);
        if (!b || b.lvl < u.lvl) best.set(k, u);
    }
    const shown = [...best.values()];
    shown.forEach(u => u.node.visible = true);
    const on = (upg, part) => shown.find(u => u.upg === upg && u.part === part);
    // the long polished spinner (propeller level 5) goes over the engine's coloured ones; any of them replaces the plain one
    for (const p of R.props) {
        const sp = "spinner" + p.side, eff = on("eff", sp);
        if (eff) shown.filter(u => u.upg === "engine" && u.part === sp).forEach(u => u.node.visible = false);
        if (p.spinner) p.spinner.visible = !shown.some(u => u.part === sp && u.node.visible);
        // the blade set for the propeller level
        const k = p.sets[1] ? Math.min(lv.eff || 0, p.sets.length - 1) : 0;
        p.sets.forEach((s, i) => { if (s) s.visible = i === k; });
    }
    // gear: sturdier or chrome legs replace the plain ones; bigger tyres (level 1 and up) keep their bottoms where they were
    const big = (lv.gear || 0) >= 1;
    for (const g of R.gear) {
        if (g.leg) g.leg.visible = !shown.some(u => u.upg === "gear" && u.part === "leg" + g.side);
        g.wheel.scale.setScalar(big ? 1.15 : 1);
        g.wheel.position.y = g.wy0 - (big ? g.r * 0.15 : 0);
    }
    // longer wings: the navigation lights and strobes move out to the new tips, and the tip tanks with them
    for (const s of ["L", "R"]) {
        const tip = on("wing", "tip" + s), nav = R.lights["Nav" + s], str = R.lights["Strobe" + s], home = R.home["Nav" + s];
        if (!nav || !home) continue;
        const a = tip && tip.node.userData.nav_anchor;
        if (a) nav.position.set(a[0], a[1], a[2]); else nav.position.copy(home);
        if (str && R.home["Strobe" + s]) str.position.copy(R.home["Strobe" + s]).add(nav.position).sub(home);
        const dx = nav.position.x - home.x;
        R.ups.forEach(u => { if (u.upg === "tank" && u.part === "tiptank" + s) u.node.position.x = u.x0 + dx; });
    }
    R.lv = lv;
}

// move the parts for this frame. p: { flap, ailL, ailR, elev, rud, spoil (radians), comp: [r, l, n] (how far each
// leg is pushed up, m), roll (ground speed along the nose, m/s), spin (propeller, rad/s), blur (0..1), strobe, beacon,
// lamps (landing and taxi light glow, 0..1) }; a flying boat's gear (1 down, 0 folded), wrud (the water rudder, 1 down) and
// fold (the wings, 1 folded)
const _fq = new THREE.Quaternion();
// a motor glider's propeller, folding (furl 0 turning .. 1 away): stopped with its blades level, then the blades laid back
export const furled = f => { const e = Math.max(0, Math.min(1, (f - 0.3) / 0.7)); return e * e * (3 - 2 * e); };
export const furlTo = (a, f) => a + (Math.round(a / Math.PI) * Math.PI - a) * Math.min(1, f / 0.3);
export function poseRig(R, p, dt) {
    const S = R.surf;
    if (S.flapL) S.flapL.rotation.x = p.flap; if (S.flapR) S.flapR.rotation.x = p.flap;
    if (S.ailL) S.ailL.rotation.x = p.ailL; if (S.ailR) S.ailR.rotation.x = p.ailR;
    if (S.spL) S.spL.rotation.x = p.spoil; if (S.spR) S.spR.rotation.x = p.spoil;
    if (S.elev) S.elev.rotation.x = p.elev;
    if (S.rud) S.rud.rotation.y = p.rud;
    R.gear.forEach((g, i) => {
        const F = g.node.userData.fold, up = F ? 1 - (p.gear ?? 1) : 0, c = up > 0 ? 0 : p.comp[i] || 0;
        g.node.position.y = g.y0 + c;
        if (F) {
            const e = up * up * (3 - 2 * up);
            g.node.quaternion.copy(foldTurn(_fq, F, e));
            g.wheel.rotation.z = (g.wheel.userData.fold ? g.wheel.userData.fold[2] : 0) * e;
        }
        // wheels roll with the ground under them and keep turning, slowing, once off it
        const r = g.r * (g.wheel.scale.x || 1);
        if (c > 0.002) g.spin = p.roll / r; else g.spin *= Math.exp(-dt * 0.6);
        g.wheel.rotation.x -= g.spin * dt;
    });
    for (const w of R.wells) w.scale.setScalar((p.gear ?? 1) > 0.03 ? 1 : 1e-3);
    if (R.wrud) { const d = p.wrud || 0; R.wrud.rotation.x = R.wrud.userData.fold[0] * (1 - d); R.wrud.rotation.y = p.rud * 1.2 * d; }
    for (const w of R.wings) w.quaternion.copy(foldTurn(_fq, w.userData.fold, p.fold || 0));
    for (const s of R.sticks) s.rotation.set(-0.5 * p.elev, 0, -0.45 * (p.ailL - p.ailR) / 2);
    for (const s of R.pedals) s.rotation.x = s.userData.foot * 0.35 * p.rud;
    if (R.lever) R.lever.rotation.x = 0.35 - 0.8 * (p.thr || 0);
    if (R.flever) R.flever.rotation.x = 0.35 - 0.7 * (1 - Math.min(1, Math.abs(p.flap) / 0.6)); if (R.blever) R.blever.rotation.x = -0.35 + 0.7 * (p.brk || 0);
    if (R.wlever) R.wlever.rotation.x = 0.7 * (1 - (p.gear ?? 1));
    for (const q of R.props) { q.node.rotation.z = p.furl > 0 ? furlTo(q.node.rotation.z, p.furl) : q.node.rotation.z + q.dir * p.spin * dt; for (const o of q.fold) o.quaternion.copy(foldTurn(_fq, o.userData.fold, furled(p.furl || 0))); }
    const op = 1 - p.blur * 0.88;
    for (const m of R.bladeMats) m.opacity = op;
    const G = R.glow;
    // (by day the sun outshines them: a lamp is a small spark, and only in the dark does the air round it glow)
    const dark = 0.16 + 0.84 * skyUniforms.uNight.value, wide = 0.45 + 0.55 * skyUniforms.uNight.value;
    for (const k of LAMPS) for (const s of [G[k]].flat()) if (s) { s.material.opacity = dark; s.scale.setScalar(s.userData.size * wide); }
    G.strobes.forEach(s => s.visible = p.strobe);
    if (G.beacon) G.beacon.visible = p.beacon;
    for (const s of [G.land, G.taxi]) if (s) { s.visible = p.lamps > 0.01; s.material.opacity = p.lamps; }
}
