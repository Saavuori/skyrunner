import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

// ---------- static batching ----------
// Each mesh costs a draw call (two if it casts a shadow), and on a phone's CPU a draw call costs far more than its
// triangles (docs/PERFORMANCE.md). bake(root) merges every visible mesh under root that never moves relative to it
// into one mesh per material (and shadow setting), hides the originals, and adds the merged meshes under root.
// unbake(root) undoes it. A part that moves or is switched on and off at run time is left alone: anything under a node
// with userData.moves or userData.live, instanced meshes, sprites and points. A node with userData.bakeRoot is a
// batch of its own (baked separately) and is skipped too.
// To change what is visible under root (dressing the plane): unbake first, change it, then bake again (bake on its
// own would first unbake, which shows every hidden original again and undoes the change).
const BAKES = new WeakMap();
const _m = new THREE.Matrix4(), _inv = new THREE.Matrix4();
export function bake(root) {
    unbake(root);
    root.updateMatrixWorld(true);
    _inv.copy(root.matrixWorld).invert();
    const groups = new Map();
    const walk = (o, top) => {
        if (!top && (!o.visible || o.userData.moves || o.userData.live || o.userData.bakeRoot)) return;
        if (o.isMesh && !o.isInstancedMesh && !o.isSkinnedMesh && o.geometry && o.material && !Array.isArray(o.material) && !o.morphTargetInfluences && !o.userData.noBake) {
            const g = o.geometry, key = [o.material.uuid, o.castShadow, o.receiveShadow, o.renderOrder, Object.keys(g.attributes).sort().join(","), !!g.index].join("|");
            if (!groups.has(key)) groups.set(key, []);
            groups.get(key).push(o);
        }
        for (const c of o.children) walk(c, false);
    };
    walk(root, true);
    const batch = new THREE.Group(), hidden = [];
    batch.userData.batch = true;
    for (const list of groups.values()) {
        if (list.length < 2) continue;
        const geos = list.map(o => {
            const g = o.geometry.clone();
            for (const k of Object.keys(g.morphAttributes)) delete g.morphAttributes[k];
            g.clearGroups();
            g.applyMatrix4(_m.multiplyMatrices(_inv, o.matrixWorld));
            return g;
        });
        const merged = mergeGeometries(geos);
        geos.forEach(g => g.dispose());
        if (!merged) continue;
        const o0 = list[0], m = new THREE.Mesh(merged, o0.material);
        m.castShadow = o0.castShadow; m.receiveShadow = o0.receiveShadow; m.renderOrder = o0.renderOrder;
        m.userData.baked = true;
        batch.add(m);
        for (const o of list) { o.visible = false; hidden.push(o); }
    }
    root.add(batch);
    BAKES.set(root, { batch, hidden });
    return batch;
}
// The moving parts too: bakeSkinned(root) merges every visible mesh under root, moving or not, into one mesh per
// material and shadow setting, and moves each vertex with the part it came from on the GPU. Each merged mesh is a
// SkinnedMesh whose "bones" are the moving nodes themselves (anything with userData.moves: a control surface, a
// propeller, a gear leg, a wheel) plus root for the fixed parts, each vertex fully on the nearest one above it. So
// the code that moves the parts (plane/rig.js poseRig) is unchanged, and an authored aircraft is a draw per material
// (about ten) instead of one per part and material (about thirty). Only things switched on and off at run time
// (userData.live: light glows, the propeller discs), sprites and instanced meshes are left alone.
// The originals are hidden by layer, not by visible, so what hangs under them (a light's glow on a moving tip) is
// still drawn. unbake(root) undoes it, as for bake().
const SKIN_OFF = 0;
export function bakeSkinned(root) {
    unbake(root);
    root.updateMatrixWorld(true);
    _inv.copy(root.matrixWorld).invert();
    const groups = new Map(), bones = [root], boneOf = new Map([[root, 0]]);
    const walk = (o, top, bone) => {
        if (!top && (!o.visible || o.userData.live || o.userData.bakeRoot)) return;
        if (!top && o.userData.moves) { if (!boneOf.has(o)) { boneOf.set(o, bones.length); bones.push(o); } bone = boneOf.get(o); }
        if (o.isMesh && !o.isInstancedMesh && !o.isSkinnedMesh && o.geometry && o.material && !Array.isArray(o.material) && !o.morphTargetInfluences && !o.userData.noBake && o.layers.mask) {
            const g = o.geometry, key = [o.material.uuid, o.castShadow, o.receiveShadow, o.renderOrder, Object.keys(g.attributes).filter(k => k !== "skinIndex" && k !== "skinWeight").sort().join(","), !!g.index].join("|");
            if (!groups.has(key)) groups.set(key, []);
            groups.get(key).push([o, bone]);
        }
        for (const c of o.children) walk(c, false, bone);
    };
    walk(root, true, 0);
    const batch = new THREE.Group(), hidden = [];
    batch.userData.batch = true;
    const boneInverses = bones.map(b => new THREE.Matrix4().copy(b.matrixWorld).invert());
    const skeleton = new THREE.Skeleton(bones, boneInverses);
    for (const list of groups.values()) {
        const geos = list.map(([o, bone]) => {
            const g = o.geometry.clone();
            for (const k of Object.keys(g.morphAttributes)) delete g.morphAttributes[k];
            for (const k of Object.keys(g.attributes)) if (!["position", "normal", "uv", "color", "tangent"].includes(k)) g.deleteAttribute(k);
            g.clearGroups();
            g.applyMatrix4(_m.multiplyMatrices(_inv, o.matrixWorld));
            const n = g.attributes.position.count, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
            for (let i = 0; i < n; i++) { si[i * 4] = bone; sw[i * 4] = 1; }
            g.setAttribute("skinIndex", new THREE.BufferAttribute(si, 4));
            g.setAttribute("skinWeight", new THREE.BufferAttribute(sw, 4));
            return g;
        });
        const merged = geos.length > 1 ? mergeGeometries(geos) : geos[0];
        if (geos.length > 1) geos.forEach(g => g.dispose());
        if (!merged) continue;
        const o0 = list[0][0], m = new THREE.SkinnedMesh(merged, o0.material);
        m.castShadow = o0.castShadow; m.receiveShadow = o0.receiveShadow; m.renderOrder = o0.renderOrder;
        // the plane is always near the camera; its bounds would have to follow the parts
        m.frustumCulled = false;
        m.userData.baked = true;
        batch.add(m);
        for (const [o] of list) { o.userData.layers = o.layers.mask; o.layers.mask = SKIN_OFF; hidden.push(o); }
    }
    root.add(batch);
    batch.updateMatrixWorld(true);
    // bound with root's frame as the bind pose: a fixed vertex goes through root's own matrix, a moving one through
    // its part's matrix relative to where it was now
    for (const m of batch.children) m.bind(skeleton, root.matrixWorld);
    BAKES.set(root, { batch, hidden, skinned: true });
    return batch;
}
// show the originals again and drop the merged meshes (disposing their geometry unless keep)
export function unbake(root, keep = false) {
    const b = BAKES.get(root);
    if (b) {
        BAKES.delete(root);
        root.remove(b.batch);
        if (!keep) b.batch.children.forEach(m => m.geometry.dispose());
        if (b.skinned) for (const o of b.hidden) { o.layers.mask = o.userData.layers ?? 1; delete o.userData.layers; }
        else for (const o of b.hidden) o.visible = true;
        return;
    }
    // a copy made with clone(): its batch shares the original's geometry, and its hidden parts are its own
    const copy = root.children.find(c => c.userData.batch);
    if (copy) {
        root.remove(copy);
        root.traverse(o => {
            if (!o.isMesh || !o.userData.bakedOff) return;
            if (o.userData.layers !== undefined) { o.layers.mask = o.userData.layers; delete o.userData.layers; } else o.visible = true;
        });
    }
}
// a clone of a baked root with a batch of its own (the original's can be dropped and rebuilt without touching it)
export function cloneBaked(root) {
    const b = BAKES.get(root);
    if (b) for (const o of b.hidden) o.userData.bakedOff = true;
    const c = root.clone(true);
    if (b) for (const o of b.hidden) delete o.userData.bakedOff;
    unbake(c, true);
    c.traverse(o => delete o.userData.bakedOff);
    return c;
}
