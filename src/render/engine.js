// ---------- changes to three.js (r188) for speed ----------
// What three.js does more of than this game needs, changed here and not in vendor/, so that a new version of it can be put in
// without carrying edits over. Each says what it replaces and what it relies on; the picture is the same with and without
// (ENGINE turns them off, for the tests). Look at each again when vendor/ is updated. docs/SPEED_AND_QUALITY.md has the measurements.
import * as THREE from "three";

export const ENGINE = { hidden: true, layerMips: false };

// WebGPUTextureUtils.updateTexture sends only the first level of an array of pictures, though the texture has room for the
// levels it was given (texture.mipmaps, the first among them): here the others go too. After renderer.init().
export function layerMips(renderer) {
    const U = renderer.backend.textureUtils, own = U && U.updateTexture;
    if (!own || !U._copyBufferToTexture) return;
    U.updateTexture = function (t, options) {
        const r = own.call(this, t, options), L = t.mipmaps;
        if (t.isDataArrayTexture && L && L.length > 1) {
            const g = this.backend.get(t); if (g.textureDescriptorGPU) for (let l = 1; l < L.length; l++) for (let i = 0; i < t.image.depth; i++) this._copyBufferToTexture(L[l], g.texture, g.textureDescriptorGPU, i, false, i, l);
        }
        return r;
    };
    ENGINE.layerMips = true;
}

// Object3D.updateMatrixWorld works out every object's matrices each frame, the hidden ones' too, and most of what the game keeps in
// the scene is hidden (strips, houses and wrecks far off, the other views' parts). A hidden object, and all under it, is left
// until it shows. `late`: something above it moved meanwhile. Only on the renderer's own walk down the scene, once a frame: a call
// from the game (a model being put together, some of it hidden) does all of it, as getWorldPosition and updateWorldMatrix do.
let walking = false;
export function skipHidden(scene) {
    const own = THREE.Object3D.prototype.updateMatrixWorld;
    scene.updateMatrixWorld = function (force) { walking = force !== true; try { own.call(this, force); } finally { walking = false; } };
    THREE.Object3D.prototype.updateMatrixWorld = function (force) {
        if (walking && ENGINE.hidden && this.visible === false) { if (force || this.matrixWorldNeedsUpdate) this.late = true; return; }
        if (this.late === true) { this.late = false; force = true; }
        own.call(this, force);
    };
}

// ---------- the same depth from two shaders ----------
// Leaves are drawn in two passes (render/shapes.js), and both must work out the very same depth: @invariant, which three.js r188 doesn't write
export function sameDepth(renderer) {
    const d = renderer.backend.device, own = d && d.createShaderModule;
    if (!own) return;
    d.createShaderModule = function (q) { return own.call(this, { ...q, code: q.code.replace("@builtin( position ) builtinClipSpace", "@invariant @builtin( position ) builtinClipSpace") }); };
}
