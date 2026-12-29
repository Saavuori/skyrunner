import * as THREE from "three";

// ---------- shadow maps of what stands still, kept ----------
// Nearly all that casts a shadow stands still: trees, rocks, houses, hills. Only the aircraft, animals and, close by, bushes in the wind
// move. So a cascade's still things are drawn into a map of their own, which is kept for as long as it covers the view (cascadeFrame,
// render/sky.js, says when it is due); every frame it is copied into the map the materials read, and the few that move are drawn on top.
// The picture is the same as with all of it drawn every frame, at a tenth of the work. docs/SPEED_AND_QUALITY.md
//   movers    what moves and casts: an object (with all below it) → the last cascade in which it counts as moving
export const KEEP = { on: true, still: 0, copies: 0 };   // (off: all of it drawn every frame, for the tests to compare; still, copies: how many so far)
export const movers = new Map();

const top = new THREE.Scene(), _v = new THREE.Vector3();
top.matrixWorldAutoUpdate = false; top.name = "what moves";
const shown = (o, scene) => { for (let q = o; q; q = q.parent) { if (!q.visible) return false; if (q === scene) return true; } return false; };

// three.js r188's ShadowNode, for cascade i: renderShadow is called with the renderer set up for its map (render target, override material)
export function keeps(node, i) {
    const own = node.renderShadow; let still = null, on = true;
    node.renderShadow = function (frame) {
        const { shadow, shadowMap: map, light } = this, { renderer: R, scene } = frame, B = R.backend, w = shadow.mapSize.width, h = shadow.mapSize.height;
        if (!KEEP.on) { shadow.due = true; on = false; }
        if (shadow.due || shadow.needsUpdate) shadow.updateMatrices(light);
        if (!KEEP.on) { shadow.due = false; const m = shadow.updateMatrices; shadow.updateMatrices = () => {}; own.call(this, frame); shadow.updateMatrices = m; return; }
        const roots = []; for (const [o, last] of movers) if (last >= i && shown(o, scene)) roots.push(o);
        if (map.width !== w || map.height !== h) map.setSize(w, h, map.depth);
        if (shadow.due || shadow.needsUpdate || !on || !still || still.width !== w || still.height !== h) {
            if (!still || still.width !== w || still.height !== h) {
                if (still) still.dispose();
// (made as three.js makes the map itself, so that the one can be copied into the other)
                still = this.setupRenderTarget(shadow, { renderer: R, createRenderTarget: (x, y, o) => new THREE.RenderTarget(x, y, o) }).shadowMap; still.depthTexture.name = "Shadow / still " + i;
            }
            const skip = new Set(), draw = R.getRenderObjectFunction(); for (const o of roots) o.traverse(q => skip.add(q));
            R.setRenderObjectFunction((o, ...a) => { if (!skip.has(o)) draw(o, ...a); });
            R.setRenderTarget(still); R.render(scene, shadow.camera);
            R.setRenderObjectFunction(draw); R.setRenderTarget(map);
            shadow.due = false; on = true; KEEP.still++;
        }
        // (the copy needs the map's own texture to be there: its first drawing makes it)
        if (!B.get(map.depthTexture).texture) { R.render(top, shadow.camera); }
        B.copyTextureToTexture(still.depthTexture, map.depthTexture); KEEP.copies++;
        if (!roots.length) return;
        const clear = R.autoClear; top.children = roots; top.overrideMaterial = scene.overrideMaterial; R.autoClear = false;
        R.render(top, shadow.camera);
        R.autoClear = clear; top.children = []; top.overrideMaterial = null;
    };
    const gone = node.dispose; node.dispose = function () { if (still) { still.dispose(); still = null; } return gone.apply(this, arguments); };
}

// A shadow map is drawn in the middle of the view: when the first object that reads it is about to be. If that is a batch, it has its list
// for the view by then, and the shadow map puts its own in its place: other trees, with a third of their leaves (so the crowns lost
// their leaves and got them back as the view changed what came first). So after each shadow map the batch takes its list again
export const VIEW = { last: null };   // the last batch about to be drawn in the view, and with what (render/culled.js)
export function listsBack(node) {
    const own = node.updateShadow;
    node.updateShadow = function () { const v = VIEW.last; own.apply(this, arguments); VIEW.last = v; if (v) v[0].onBeforeRender(v[1], v[2], v[3]); };
    return node;
}
