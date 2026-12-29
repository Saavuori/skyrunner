import * as THREE from "three";

// ---------- what stands still is only drawn ----------
// Before each draw three.js works out every value the object's shader reads, looks at each of its pictures, and compares it all with what was
// sent last: for every object in every pass, always, when its material has nodes of its own (all of the game's) or the picture has
// motion vectors (Medium up). For most of the scene nothing has changed since the last frame. Here an object that hasn't moved, and whose
// material, pictures and shape are as they were, goes straight to its draw; the first of each shader in each pass still
// brings up to date what they share (the camera, the sun, the wind, the shadow maps: render/uniforms.js).
// It needs each object's own values to come from the object alone: a value that also follows the camera, or the time, must be a shared one
// (that is why render/precise.js replaces renderer.highPrecision). One made with three.js's own onObjectUpdate from anything but the
// object's place would freeze: the tests run STILL.check, which does all the work as before and says what would have been missed.
export const STILL = { on: true, check: false, full: 0, shared: 0, none: 0, anew: 0, missed: new Map() };
const NONE = 0, SHARED = 1, FULL = 2;   // three.js's RenderObjectRefreshType
const WAIT = 3;                         // frames unchanged before it counts as still (the last frame's place has caught up by then)

// a number for each buffer: a new one put in an old one's place has the same version (0), and was never sent: the frame it was in was lost
let named = 0; const names = new WeakMap(), nameOf = b => { let n = names.get(b); if (n === undefined) names.set(b, n = ++named); return n; };
const kinds = new WeakMap(), kept = new WeakMap(), seen = new WeakMap();
// what of a shader is an object's own: the plain numbers (the materials' own), or false where that is more than is known here
function kindOf(state, ro) {
    let k = kinds.get(state);
    if (k !== undefined) return k;
    k = [];
    for (const g of ro.getBindings()) for (const b of g.bindings) {
        if (!b.groupNode || b.groupNode.shared) continue;
        if (b.isNodeUniformBuffer || b.isStorageBuffer) { k = false; break; }
        if (b.isNodeUniformsGroup) for (const u of b.uniforms) if (u.nodeUniform.node.getUpdateType() === "none") k.push(u.nodeUniform.node);
    }
    kinds.set(state, k);
    return k;
}
const num = v => typeof v === "number" ? v : v === null || typeof v !== "object" ? 0 : v.isColor ? v.r + v.g * 3.1 + v.b * 7.3 : (v.x || 0) + (v.y || 0) * 3.1 + (v.z || 0) * 7.3 + (v.w || 0) * 11.7;
const PROPS = ["opacity", "alphaTest", "roughness", "metalness", "emissiveIntensity", "envMapIntensity", "aoMapIntensity", "bumpScale", "color", "emissive", "normalScale"];
// everything but the object's place, as one number
function sum(ro, own, backend) {
    const o = ro.object, m = ro.material, g = ro.geometry; let s = m.version * 1.37 + g.id + (ro.scene.environmentIntensity || 0) * 0.77;   // (render/sky.js materialEnvIntensity)
    for (const k of PROPS) { const v = m[k]; if (v !== undefined) s = s * 1.013 + num(v); }
    for (const n of own) s = s * 1.013 + num(n.value);
    for (const k in g.attributes) { const a = g.attributes[k], b = a.isInterleavedBufferAttribute ? a.data : a; s = s * 1.013 + b.version + nameOf(b) * 0.61; }
    if (g.index) s = s * 1.013 + g.index.version + g.index.count * 0.01 + nameOf(g.index) * 0.61;
    if (o.instanceMatrix) s = s * 1.013 + o.instanceMatrix.version + nameOf(o.instanceMatrix) * 0.61;
    if (o.instanceColor) s = s * 1.013 + o.instanceColor.version + nameOf(o.instanceColor) * 0.61;
    for (const g of ro.getBindings()) for (const b of g.bindings) if (b.isSampledTexture) {
        const t = b.textureNode ? b.textureNode.value : b.texture, d = t && backend.has(t) && backend.get(t).texture;   // (the card's own picture: one made anew at another size keeps its version)
        s = s * 1.013 + (t ? t.id + t.version * 0.37 : 0) + (d ? nameOf(d) * 0.61 : 0);
    }
    return s;
}
const plain = THREE.Object3D.prototype.onBeforeRender;

export function skipStill(renderer) {
    const nodes = renderer._nodes, textures = renderer._textures, bindings = renderer._bindings;
    if (THREE.REVISION !== "188" || !nodes || !nodes.needsRefresh || !textures || !bindings) { console.warn("render/still.js was made for three.js r188: left off"); STILL.on = false; return; }
    const own = nodes.needsRefresh;
    const say = ro => {
        const o = ro.object;
        if (ro.bundle || !o.isMesh || o.isSkinnedMesh || o.isBatchedMesh || o.morphTargetInfluences || ro.material.transparent || o.onBeforeRender !== plain) return FULL;
        const state = ro.getNodeBuilderState(), k = kindOf(state, ro);
        if (!k) return FULL;
        let r = kept.get(ro); if (!r) kept.set(ro, r = { at: new Float64Array(16).fill(NaN), sum: NaN, n: 0, target: null, state: null });
        const e = o.matrixWorld.elements, s = sum(ro, k, renderer.backend), target = renderer.getRenderTarget(), at = r.at;
        let same = r.sum === s && r.target === target && r.state === state;
        for (let i = 12; same && i < 16; i++) same = at[i] === e[i];
        for (let i = 0; same && i < 12; i++) same = at[i] === e[i];
        if (!same) { at.set(e); r.sum = s; r.target = target; r.state = state; r.n = 0; return FULL; }
        return ++r.n < WAIT ? FULL : NONE;
    };
    nodes.needsRefresh = function (ro) {
        if (!STILL.on && !STILL.check) return own.call(this, ro);
        let a = say(ro); const state = ro.getNodeBuilderState(), id = this.getNodeFrameForRender(ro).renderId;
        if (seen.get(state) !== id) { seen.set(state, id); if (a === NONE) a = SHARED; }
        if (a === FULL) STILL.full++; else if (a === SHARED) STILL.shared++; else STILL.none++;
        if (STILL.check) { checking = a === FULL ? null : ro; return FULL; }
        return a;
    };
    // The first of a shader in a pass makes the pictures that shader reads (a step of the effects draws the step before it, at a new size after the window or
    // the setting changed), and that is after it was looked at above: if one of them is another now, all of its own is brought up to date after all. Without this the
    // old picture was drawn, which is gone, and the frame was lost
    const shared = bindings.updateSharedForRender;
    bindings.updateSharedForRender = function (ro) {
        const r = kept.get(ro), k = r && kindOf(ro.getNodeBuilderState(), ro);
        if (k && r.sum !== sum(ro, k, renderer.backend)) { STILL.anew++; r.sum = NaN; return this.updateForRender(ro); }
        return shared.call(this, ro);
    };
    // the check: whatever an object said to be still sends of its own after all
    let checking = null; const update = bindings.updateForRender, send = renderer.backend.updateBinding, picture = textures.updateTexture;
    const miss = what => { const o = checking.object, k = (o.name || (o.parent && o.parent.name) || "?") + " / " + (checking.material.name || checking.material.type) + ": " + what; STILL.missed.set(k, (STILL.missed.get(k) || 0) + 1); };
    bindings.updateForRender = function (ro) { try { return update.call(this, ro); } finally { checking = null; } };
    renderer.backend.updateBinding = function (b) { if (checking && b.groupNode && !b.groupNode.shared) miss(b.name + " " + (b._addedIndices ? [...b._addedIndices].map(i => b.uniforms[i] && b.uniforms[i].nodeUniform.name).join(",") : "")); return send.apply(this, arguments); };
    textures.updateTexture = function (t) { if (checking && (!this.has(t) || this.get(t).version !== t.version) && !t.isRenderTargetTexture) miss("picture " + (t.name || t.id)); return picture.apply(this, arguments); };
}
