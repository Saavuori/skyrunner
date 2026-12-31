// ---------- changes to three.js (r188) for speed ----------
// What three.js does more of than this game needs, changed here and not in vendor/, so that a new version of it can be put in
// without carrying edits over. Each says what it replaces and what it relies on; the picture is the same with and without
// (ENGINE turns them off, for the tests). Look at each again when vendor/ is updated. docs/SPEED_AND_QUALITY.md has the measurements.
import * as THREE from "three";

export const ENGINE = { hidden: true, layerMips: false, rows: true, sent: 0, squares: true, copies: [0, 0] };   // (sent: bytes of tables in rows, so far; copies: drawn and left out by drawSquares)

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

// ---------- shaders put together in the background ----------
// The driver takes 0.2 to 1.4 s to turn one of the game's big shaders into what the card runs, and three.js asks for it in a way that holds up all else
// that goes to the card: the start, and every first look at an island, stood still for as long. Here a thing not drawn before asks for it to be done
// beside the game, and is drawn once it is there. What has been drawn never goes away for it: with a new material that isn't ready it waits as three.js does
// (so give it one that is: built).
// Under the cover before a flight (PIPES.covered, ui/loading.js) nothing of the view is on screen, so what has been drawn may wait for a new shader too: the
// driver's own thread is then never held, and the cover's bar goes on moving.
//   PIPES.pending   how many are on their way
//   PIPES.sync      big shaders made the holding-up way since the cover lifted ({ name, k (thousand characters), at (s after
//                   the cover), viewed (the mesh had been on screen) }): there should be none; each holds the picture for
//                   up to a second
//   PIPES.gone      meshes that had been on screen and were left out because a shader was not there (name: frames)
//   PIPES.waits     first looks after the cover that waited for a big shader, left out meanwhile ({ name, d (m from the eye
//                   to the mesh's edge), ms })
export const PIPES = { on: true, ms: 12, pending: 0, late: 0, made: 0, put: 0, covered: false, lifted: false, since: 0, sync: [], gone: {}, waits: [] };   // (put: how often something new was put off to the next frame)
const BIG = 100000;   // characters of a fragment shader from which the driver holds everything up for hundreds of ms
// Drawn on screen and drawn into a shadow map are kept apart. A rock outside the view but inside the sun's box was drawn
// into the shadow map, with its small depth shader, and counted as drawn: at its first look in the view nothing waited, and
// its shader of 300,000 characters was made the holding-up way (31 Dec: the freeze of a second at take-off)
// For a shadow map the old rule holds, drawn anywhere: a map of the still things is drawn once and kept (render/shadowkeep.js),
// and a mesh left out of it would be without its shadow until the next one
let world = null; const inView = new WeakSet(), inShadow = new WeakSet(), drawnFor = (o, cam) => inView.has(o) || cam.isOrthographicCamera && inShadow.has(o), top = o => { while (o.parent) o = o.parent; return o; };
// (on screen: the view's own pass and what is drawn again with it. A mirror, a cube of the surroundings or a map drawn once,
// though through the same kind of camera, has not shown anything)
const waiting = new WeakMap(), at = new THREE.Vector3();
const eyeTo = (o, cam) => { const b = o.geometry.boundingSphere; return b ? Math.max(0, at.copy(b.center).applyMatrix4(o.matrixWorld).distanceTo(cam.position) - b.radius * o.matrixWorld.getMaxScaleOnAxis()) : -1; };
// whether a mesh has been on screen yet: until then its shader may still be on its way
export const seenOnce = o => !PIPES.on || inView.has(o);
export function inBackground(renderer, scene) {
    const B = renderer.backend, make = B.createRenderPipeline, own = B.draw; world = scene;
    // (only in the view on screen and its shadow maps, which are drawn again: a map or a picture drawn once must have everything in it)
    const again = ro => { const t = ro.context.renderTarget; return !t || t.isSceneOut === true || (t.depthTexture && /^Shadow/.test(t.depthTexture.name)); };
    const mayWait = ro => PIPES.on && ro.object.isMesh && (PIPES.covered || !drawnFor(ro.object, ro.camera)) && again(ro) && top(ro.object) === scene;
    // Three.js's own part, writing the shader, is 5 to 100 ms of script for each new material, and at the start dozens came in one frame, two seconds of it. So
    // once a frame has spent PIPES.ms on them, what else is new waits for the next one
    const direct = renderer._renderObjectDirect, met = [new WeakSet(), new WeakSet()]; let at = -1, spent = 0;
    renderer._renderObjectDirect = function (o, m, sc, cam) {
        const know = met[cam.isOrthographicCamera ? 1 : 0], t = this.getRenderTarget();
        if (!PIPES.on || !o.isMesh || drawnFor(o, cam) || !o.material || know.has(o.material) || !again({ context: { renderTarget: t } }) || top(o) !== scene) return direct.apply(this, arguments);
        const f = this._nodes.nodeFrame.frameId; if (f !== at) { at = f; spent = 0; }
        if (spent > PIPES.ms) { PIPES.put++; if (!cam.isOrthographicCamera) o.viewReady = false; return; }
        const t0 = performance.now(); direct.apply(this, arguments); spent += performance.now() - t0; know.add(o.material);
    };
    const holding = (self, ro) => {
        const size = ro.pipeline.fragmentProgram ? ro.pipeline.fragmentProgram.code.length : 0;
        if (PIPES.lifted && size > BIG && PIPES.sync.length < 100) PIPES.sync.push({ name: ro.object.name || ro.object.type, k: Math.round(size / 1000), at: +((performance.now() - PIPES.since) / 1000).toFixed(1), viewed: inView.has(ro.object) });
        make.call(self, ro, null);
    };
    B.createRenderPipeline = function (ro, promises) {
        if (promises) return make.call(this, ro, promises);
        if (!mayWait(ro)) return holding(this, ro);
        const L = []; make.call(this, ro, L); PIPES.pending++; PIPES.made++; Promise.all(L).finally(() => { PIPES.pending--; });
    };
    B.draw = function (ro, info) {
        const o = ro.object, p = this.get(ro.pipeline), view = !ro.camera.isOrthographicCamera;
        if (p.error) o.viewReady = true;
        if (!p.pipeline && !p.error) {
            if (mayWait(ro)) {
                if (view && PIPES.lifted && inView.has(o)) { const k = o.name || o.type; PIPES.gone[k] = (PIPES.gone[k] || 0) + 1; }
                if (view && again(ro) && PIPES.lifted && !inView.has(o) && !waiting.has(o) && ro.pipeline.fragmentProgram && ro.pipeline.fragmentProgram.code.length > BIG) waiting.set(o, { t: performance.now(), d: Math.round(eyeTo(o, ro.camera)) });
                PIPES.late++; if (view) o.viewReady = false; return;
            }
            holding(this, ro);
        }
        if (o.onReady) { o.onReady(view); return; }   // (view: or for a shadow map)
        // (a crown's shape and its light, render/shapes.js: both or neither)
        if (view && o.partner) { o.viewReady = true; if (o.partner.visible && !o.partner.viewReady) return; }
        // (a tree's wood not before its leaves)
        if (view && o.after && !inView.has(o) && o.after.visible && !o.after.viewReady) return;
        if (!view) inShadow.add(o);
        else if (again(ro)) {
            const w = waiting.get(o); if (w) { waiting.delete(o); if (PIPES.waits.length < 200) PIPES.waits.push({ name: o.name || o.type, d: w.d, ms: Math.round(performance.now() - w.t) }); }
            inView.add(o);
        }
        return own.call(this, ro, info);
    };
}
// Resolves when `material` is ready to be drawn on `like`, a mesh that is being drawn (or after `ms`): a stand-in with it is asked for and never seen
export function built(material, like, ms = 6000) {
    if (!PIPES.on || !like || !like.parent) return Promise.resolve();
    return new Promise(ok => {
        const o = new THREE.Mesh(like.geometry, material); o.position.copy(like.position); o.quaternion.copy(like.quaternion); o.scale.copy(like.scale);
        o.name = like.name + " stand-in"; o.frustumCulled = false; o.receiveShadow = like.receiveShadow; o.layers.mask = like.layers.mask; o.renderOrder = like.renderOrder;
        let left = false; const done = () => { if (left) return; left = true; setTimeout(() => { o.removeFromParent(); ok(); }, 0); };
        o.onReady = done; like.parent.add(o); setTimeout(done, ms);
    });
}

// A material that is being drawn gets a new look: change(copy) makes it on a copy first, and when that is ready the material takes it over (its nodes and
// pictures, and with them the shader that is there). At once where nothing is drawn with it yet
export async function remade(m, change) {
    let like = null; if (PIPES.on && world) world.traverse(o => { if (!like && o.isMesh && o.material === m && inView.has(o)) like = o; });
    if (!like) { change(m); m.needsUpdate = true; return; }
    const p = m.clone(); for (const k of Object.keys(m)) if (/Node$/.test(k)) p[k] = m[k]; change(p); await built(p, like);
    for (const k of Object.keys(p)) if (!/^(_.*|uuid|id|name|version|userData)$/.test(k) && p[k] !== m[k]) m[k] = p[k];
    m.needsUpdate = true;
}

// ---------- of many copies, the squares in view ----------
// An instanced mesh is drawn whole, and the grass is a circle of it round the camera: two thirds are behind you or beside. A mesh whose copies lie
// sorted by squares of ground says so in `squares`: { first, count (whole numbers, by square), land: { n, box (six numbers each: least and most x, y, z, in the
// world), seen, for } }; the meshes of one filling share their land, so a square is looked at once a pass. Of those, only
// the ones the pass's camera sees are drawn, neighbours in the list with one command. (three.js draws the copies from 0 on; the card can start anywhere)
const _sm = new THREE.Matrix4(), _sf = new THREE.Frustum(), SEEN = { m: new THREE.Matrix4(), n: 0 };
const JOIN = 24;   // (so few copies out of view between two in view are drawn along)
export function drawSquares(renderer) {
    const B = renderer.backend, own = B.draw, first = [], count = [];
    B.draw = function (ro, info) {
        const Q = ro.object.squares; if (!Q || !ENGINE.squares) return own.call(this, ro, info);
        const cam = ro.camera; _sm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
        if (!SEEN.n || !SEEN.m.equals(_sm)) { SEEN.m.copy(_sm); SEEN.n++; _sf.setFromProjectionMatrix(_sm, cam.coordinateSystem, cam.reversedDepth); }
        const L = Q.land, S = L.seen; let k = 0, end = -1, all = 0;
        if (L.for !== SEEN.n) {
            L.for = SEEN.n; const P = _sf.planes, X = L.box;
            for (let i = 0; i < L.n; i++) { let see = 1; for (let p = 0; see && p < 6; p++) { const n = P[p].normal; if (n.x * X[i * 6 + (n.x > 0 ? 3 : 0)] + n.y * X[i * 6 + (n.y > 0 ? 4 : 1)] + n.z * X[i * 6 + (n.z > 0 ? 5 : 2)] + P[p].constant < 0) see = 0; } S[i] = see; }
        }
        for (let i = 0; i < L.n; i++) {
            if (!S[i] || !Q.count[i]) continue;
            if (k && Q.first[i] - end <= JOIN) count[k - 1] = Q.first[i] + Q.count[i] - first[k - 1]; else { first[k] = Q.first[i]; count[k++] = Q.count[i]; }
            end = Q.first[i] + Q.count[i];
        }
        for (let i = 0; i < k; i++) all += count[i];
        ENGINE.copies[0] += all; ENGINE.copies[1] += ro.geometry.instanceCount - all;
        if (!k) return;
        const pass = B.get(ro.context).currentPass, draw = pass.drawIndexed;
        pass.drawIndexed = function (n, _, from, base) { for (let i = 0; i < k; i++) draw.call(this, n, count[i], from, base, first[i]); };
        try { own.call(this, ro, info); } finally { delete pass.drawIndexed; }
    };
}

// ---------- the same depth from two shaders ----------
// Leaves are drawn in two passes (render/shapes.js), and both must work out the very same depth: @invariant, which three.js r188 doesn't write
export function sameDepth(renderer) {
    const d = renderer.backend.device, own = d && d.createShaderModule;
    if (!own) return;
    d.createShaderModule = function (q) { return own.call(this, { ...q, code: q.code.replace("@builtin( position ) builtinClipSpace", "@invariant @builtin( position ) builtinClipSpace") }); };
}
