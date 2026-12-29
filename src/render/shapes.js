import * as THREE from "three";
import { bool, float, vec4 } from "three/tsl";
import { uniform } from "./uniforms.js";

// ---------- leaves: their shapes first, then the light on what shows ----------
// A leaf's pixel is lit by a long shader (four shadow maps, the sky's light, the haze), and in WebGPU one that is cut away runs it to the
// end all the same, as do leaves that others then cover. So a batch of leaves is drawn twice: its shape alone, which writes the depth and
// no colour, by a shader of a few lines; then its light, only where the depth is exactly the one written. The picture is the same.
// docs/SPEED_AND_QUALITY.md
export const SHAPES = { on: true, list: [] };   // (off: as one, for the tests to compare)
export const shapesOn = () => SHAPES.on;
const FIELDS = ["_indirectTexture", "_mergedDrawStarts", "_mergedDrawCounts", "_mergedDrawInstanceCounts", "_mergedDrawCount", "_multiDrawCount", "_multiDrawBytesPerElement", "_visibilityChanged", "_matricesTexture", "_colorsTexture", "_previousMatricesTexture"];
// (a value of the shapes' own: three.js gives shaders that read the same shared values one buffer, and a shadow map drawn in the middle of
// the view would leave its own camera in it)
const uOwn = uniform(1);

// bm: a BatchedMesh of cut-out leaves (render/culled.js), its material finished and its parent set
export function shaped(bm) {
    const a = bm.material;
    if (!(a.alphaTest > 0) || a.transparent) return;
    const shape = new THREE.MeshBasicNodeMaterial({ side: a.side, alphaTest: a.alphaTest, colorWrite: false, fog: false, toneMapped: false });
    // (?? null: some are three.js's plain materials, without these fields, and it takes undefined for a node.
    // No picture of its own: its alpha would count twice, with the opacity's)
    Object.assign(shape, { name: a.name + " shape", positionNode: a.positionNode ?? null, opacityNode: a.opacityNode ?? null, maskNode: a.maskNode ?? null, colorNode: vec4(0, 0, 0, uOwn) });
    // The light: never cut (the depth says where), but its shadow is as it was: the picture's alpha, tested. (three.js's shadows don't read opacityNode)
    const light = a.clone();
    for (const k of Object.keys(a)) if (/Node$/.test(k)) light[k] = a[k];
    Object.assign(light, { name: a.name, opacityNode: float(1), maskNode: null, maskShadowNode: a.maskShadowNode || bool(true), depthFunc: THREE.EqualDepth, depthWrite: false, userData: a.userData });
    // the same batch once more: all it has, by reference
    const o = Object.assign(Object.create(Object.getPrototypeOf(bm)), bm);
    Object.defineProperty(o, "id", { value: new THREE.Object3D().id });
    Object.assign(o, { uuid: THREE.MathUtils.generateUUID(), name: bm.name + " shape", material: shape, renderOrder: -6, castShadow: false, children: [], parent: null, userData: {} });
    // (the view's list, chosen by the batch itself)
    o.onBeforeRender = function (...args) { bm.onBeforeRender(...args); for (const k of FIELDS) this[k] = bm[k]; };
    o._updateDrawParameters = () => {};
    Object.defineProperty(o, "visible", { get: () => bm.visible && bm.material === light, set() {} });
    o.partner = bm; bm.partner = o;   // (render/engine.js inBackground)
    SHAPES.list.push({ bm, o, whole: a, light }); bm.parent.add(o);
}
// a pool's batches, by the names of their materials: the wood waits for the leaves of its set when their shaders are being put together (render/engine.js)
export function together(meshes) { for (const m of meshes) { const n = m.material.name || "", k = /^(trees|veg|flora)\.(Bark|BarkB|PalmBark|Coconut|Wood)$/.exec(n); if (k) m.after = meshes.find(q => q.partner && (q.material.name || "").startsWith(k[1] + ".") && (k[2] === "PalmBark" || k[2] === "Coconut" ? /Frond$/ : /Leaf|Shrub/).test(q.material.name)) || null; } }
// each frame, before it is drawn
export function shapesFrame() { const on = shapesOn(); for (const q of SHAPES.list) { q.bm.material = on ? q.light : q.whole; q.bm.renderOrder = on ? 0.5 : 0; } }
