// ---------- changes to three.js (r188) for speed ----------
// What three.js does more of than this game needs, changed here and not in vendor/, so that a new version of it can be put in
// without carrying edits over. Each says what it replaces and what it relies on; the picture is the same with and without
// (ENGINE turns them off, for the tests). Look at each again when vendor/ is updated. docs/SPEED_AND_QUALITY.md has the measurements.
import * as THREE from "three";

export const ENGINE = { hidden: true, layerMips: false, rows: true, sent: 0 };   // (sent: bytes of tables in rows, so far)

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

// A picture that is a table (where each tree of a batch stands, its colour, which are drawn) is sent whole when one row of it changes: a few trees
// come within reach, and twenty tables of up to 0.8 MB go to the graphics card in one frame, 6 ms of it. A table whose writer marks the rows it
// changes (markRow) has only those sent. One never marked, or not on the card yet, goes whole as before. After renderer.init().
const GAP = 4;   // (rows between two marked ones that are sent along with them: a call costs as much as some rows)
export function markRow(t, from, to = from) {
    let r = t.rows; const h = t.image.height;
    if (!r || r.length !== h) r = t.rows = new Uint8Array(h);
    for (let i = Math.max(0, from); i <= to && i < h; i++) r[i] = 1;
}
export function rowsOnly(renderer) {
    const U = renderer.backend.textureUtils, B = renderer.backend, own = U && U.updateTexture;
    if (!own) return;
    U.updateTexture = function (t, options) {
        const r = t.rows, gpu = r && B.get(t).texture;
        if (!r || !gpu || !t.onCard || t.onCard !== gpu || !ENGINE.rows || t.flipY) { const q = own.call(this, t, options); if (r) { r.fill(0); t.onCard = B.get(t).texture; } return q; }
        const { width, height, data } = t.image, line = data.length / height, bytes = line * data.BYTES_PER_ELEMENT; let any = false;
        for (let a = 0; a < height; a++) {
            if (!r[a]) continue;
            let b = a; for (let i = a + 1; i < height && i <= b + GAP; i++) if (r[i]) b = i;
            B.device.queue.writeTexture({ texture: gpu, origin: [0, a, 0] }, data, { offset: a * bytes, bytesPerRow: bytes }, [width, b - a + 1, 1]);
            ENGINE.sent += (b - a + 1) * bytes; any = true; a = b;
        }
        if (!any) { own.call(this, t, options); }
        r.fill(0);
    };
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
