import * as THREE from "three";
import { save } from "../progress.js";
import { SUN, scene } from "../render/graphics.js";
import { TIERS } from "../data/scenery.js";
import { conform, kit } from "./envkit.js";

// ---------- props: the Blender buildings, rocks, boats and landmarks, batched ----------
// Everything else the islands are dressed with (world/scenery.js places it) is a prop: one copy of a model (a kit,
// world/envkit.js) at a place. Each material of each model is one BatchedMesh for all its copies in the world, so
// twenty houses of one kind are one draw. A copy is in its batches only while it is within the tier's far distance;
// within lod0 it shows its full model, beyond it the decimated one (LOD1). Which is worked out again whenever the
// camera has moved 8 m, island by island (an island whose nearest edge is far beyond is skipped). A copy that moves
// (a boat) or has a part that moves (the windsock's sock) is updated every frame while it is drawn.
export const PR = { batches: new Map(), owners: new Map(), at: new THREE.Vector3(1e9, 0, 0), tier: "", dirty: true, moving: new Set(), lamps: new Set(), stats: { live: 0, items: 0 } };
// a batch per kit material, made when the kit is first drawn, holding every level's and every part's geometry
function batchesFor(K) {
    if (K.batches) return K.batches;
    const by = new Map();
    const add = (mk, g, tag) => { if (!by.has(mk)) by.set(mk, []); by.get(mk).push([tag, g]); };
    K.lods.forEach((lod, L) => lod && lod.forEach((g, mk) => add(mk, g, "L" + L)));
    for (const [pn, p] of Object.entries(K.parts)) p.geos.forEach((g, mk) => add(mk, g, "P" + pn));
    K.batches = [];
    for (const [mk, list] of by) {
        conform(list.map(([, g]) => g));
        const v = list.reduce((s, [, g]) => s + g.attributes.position.count, 0), ix = list.reduce((s, [, g]) => s + g.index.count, 0);
        const mat = K.mats.get(mk), bm = new THREE.BatchedMesh(16, v, ix, mat);
        bm.sortObjects = false; bm.perObjectFrustumCulled = false; bm.frustumCulled = false;
        // lamps and lenses neither cast nor take shadows
        bm.castShadow = !mat.userData.lamp && !/rock/.test(K.extras.kind || "") || /cliff/.test(K.extras.kind || "");
        bm.receiveShadow = !mat.userData.lamp;
        bm.name = `props ${mk}`; bm.userData.live = 0;
        const geo = {};
        for (const [tag, g] of list) geo[tag] = bm.addGeometry(g);
        if (mat.userData.lamp) PR.lamps.add(mat);
        scene.add(bm);
        K.batches.push({ bm, geo, mk });
        PR.batches.set(`${K.name}|${mk}`, bm);
    }
    return K.batches;
}
// add a copy of model at matrix m (world) for owner (an island); cat: "rock" or "prop" (which tier distances);
// parts: { name: Matrix4 } for the parts that move (world matrices, kept up to date by whoever moves them)
// skip: names of materials not to draw (those something else draws: the PAPI's and the edge lights' lenses)
export function addProp(owner, model, m, cat = "prop", parts = null, skip = null) {
    const p = new THREE.Vector3().setFromMatrixPosition(m);
    const item = { model, m: m.clone(), p, cat, lod: -1, ids: null, parts, owner, skip };
    if (!PR.owners.has(owner)) PR.owners.set(owner, { items: [], x: owner.x, z: owner.z, R: (owner.R || 500) * 1.5, live: 0 });
    PR.owners.get(owner).items.push(item);
    PR.stats.items++;
    PR.dirty = true;
    if (parts) PR.moving.add(item);
    return item;
}
// a copy that moves: its new world matrix
export function moveProp(item, m) {
    item.m.copy(m); item.p.setFromMatrixPosition(m);
    if (item.ids) for (const [bm, id] of item.ids) bm.setMatrixAt(id, item.m);
}
export function dropProps(owner) {
    const O = PR.owners.get(owner);
    if (!O) return;
    for (const it of O.items) { show(it, -1); PR.moving.delete(it); }
    PR.stats.items -= O.items.length;
    PR.owners.delete(owner);
}
const _m = new THREE.Matrix4();
// show copy it at level L (0, 1) or not at all (-1)
function show(it, L) {
    if (it.lod === L) return;
    const K = kit(it.model);
    if (!K) { it.lod = -1; return; }
    const B = batchesFor(K);
    if (L === -1) {
        if (it.ids) for (const [bm, id] of it.ids) { bm.deleteInstance(id); bm.userData.live--; }
        if (it.ids) PR.stats.live--;
        it.ids = null; it.lod = -1;
        return;
    }
    // a model without a LOD1 shows its LOD0 everywhere
    const tag = K.lods[L] ? "L" + L : "L0";
    if (!it.ids) {
        it.ids = [];
        for (const b of B) {
            if (it.skip && it.skip.some(n => b.mk.endsWith("|" + n))) continue;
            for (const t of Object.keys(b.geo)) {
                if (t[0] !== "L" && t[0] !== "P") continue;
                // one instance for the body (its level switched below) and one for each moving part
                if (t[0] === "L" && t !== "L0") continue;
                const bm = b.bm;
                if (bm.userData.live >= bm.maxInstanceCount) bm.setInstanceCount(bm.maxInstanceCount * 2);
                const id = bm.addInstance(b.geo[t]);
                bm.userData.live++;
                bm.setMatrixAt(id, t[0] === "P" && it.parts ? it.parts[t.slice(1)] || it.m : it.m);
                it.ids.push([bm, id, t, b]);
            }
        }
        PR.stats.live++;
    }
    for (const [bm, id, t, b] of it.ids) {
        if (t[0] === "P") { bm.setVisibleAt(id, L === 0 || !K.lods[1]); continue; }
        const g = b.geo[tag];
        if (g === undefined) bm.setVisibleAt(id, false);
        else { bm.setGeometryIdAt(id, g); bm.setVisibleAt(id, true); }
    }
    it.lod = L;
}
// once a frame
export function propsFrame(cam) {
    const tierKey = save.gfx, T = TIERS[tierKey] || TIERS.balanced;
    // the moving ones every frame
    for (const it of PR.moving) if (it.ids && it.parts) for (const [bm, id, t] of it.ids) if (t[0] === "P") bm.setMatrixAt(id, it.parts[t.slice(1)] || it.m);
    // lamps glow at night and dimly by day
    const k = SUN.y > 0.1 ? 0.15 : SUN.y > -0.05 ? 0.15 + (0.1 - SUN.y) / 0.15 * 0.85 : 1;
    for (const m of PR.lamps) m.emissiveIntensity = m.userData.lamp * k;
    if (!PR.dirty && PR.tier === tierKey && PR.at.distanceToSquared(cam) < 64) return;
    PR.dirty = false; PR.at.copy(cam); PR.tier = tierKey;
    for (const O of PR.owners.values()) {
        const far = Math.max(T.props.far, T.rocks.far), dO = Math.hypot(O.x - cam.x, O.z - cam.z) - O.R;
        if (dO > far && !O.live) continue;
        let live = 0;
        for (const it of O.items) {
            const D = it.cat === "rock" ? T.rocks : T.props, d = it.p.distanceTo(cam);
            show(it, d > D.far ? -1 : d < D.lod0 ? 0 : 1);
            if (it.lod >= 0) live++;
        }
        O.live = live;
    }
    for (const bm of PR.batches.values()) bm.visible = bm.userData.live > 0;
}
// a kit just arrived: its copies can be drawn now
export const propsKitArrived = () => { PR.dirty = true; };
export function propsDraws() { let n = 0; for (const bm of PR.batches.values()) if (bm.visible) n++; return n; }
