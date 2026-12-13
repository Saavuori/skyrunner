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
// show the originals again and drop the merged meshes (disposing their geometry unless keep)
export function unbake(root, keep = false) {
    const b = BAKES.get(root);
    if (b) {
        BAKES.delete(root);
        root.remove(b.batch);
        if (!keep) b.batch.children.forEach(m => m.geometry.dispose());
        for (const o of b.hidden) o.visible = true;
        return;
    }
    // a copy made with clone(): its batch shares the original's geometry, and its hidden parts are its own
    const copy = root.children.find(c => c.userData.batch);
    if (copy) {
        root.remove(copy);
        root.traverse(o => { if (o.isMesh && !o.visible && o.userData.bakedOff) o.visible = true; });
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
