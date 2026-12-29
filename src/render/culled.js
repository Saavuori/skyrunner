import * as THREE from "three";
import { VIEW } from "./shadowkeep.js";
import { markRow } from "./engine.js";
import { LEAF, LEVELS, SHADE_LEVEL, levelAt } from "./leaves.js";

// ---------- of a batch, only what each view can see ----------
// The plants drawn as models (world/flora.js, world/biomeflora.js) stand all round the camera, and three.js would draw every
// one of them in every pass: those behind you, and in each of the sun's four shadow maps those that lie outside it. That was
// two thirds of all the triangles of a frame. Here a pool's plants are kept by patches of ground, PATCH metres square, and every
// camera (the view, each shadow map) has its own list of those in the patches it sees. A list is filled again only when a patch
// comes into that view or leaves it, or a plant comes or goes: not every frame, and nothing is looked at tree by tree.
// (The picture is the same: a patch is a box round all of its plants, MARGIN wider for the wind.)
const PATCH = 64, MARGIN = 3;
const _m = new THREE.Matrix4(), _f = new THREE.Frustum(), _s = new THREE.Sphere();
export const CULL = { on: true };   // (off: everything in every pass, for the tests to compare)

// the patches one pool's batches share
export class Patches {
    constructor() { this.at = new Map(); this.key = []; this.box = []; this.count = []; this.free = []; this.ver = 0; this.views = new WeakMap(); }
    put(x, y, z, r) {
        const k = (Math.floor(x / PATCH) + 100000) * 200000 + Math.floor(z / PATCH) + 100000;
        let c = this.at.get(k);
        if (c === undefined) {
            c = this.free.length ? this.free.pop() : this.box.length;
            this.at.set(k, c); this.key[c] = k; this.count[c] = 0; this.box[c] = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
        }
        const b = this.box[c]; r += MARGIN; this.count[c]++;
        if (x - r < b[0] || y - r < b[1] || z - r < b[2] || x + r > b[3] || y + r > b[4] || z + r > b[5]) {
            b[0] = Math.min(b[0], x - r); b[1] = Math.min(b[1], y - r); b[2] = Math.min(b[2], z - r);
            b[3] = Math.max(b[3], x + r); b[4] = Math.max(b[4], y + r); b[5] = Math.max(b[5], z + r); this.ver++;
        }
        return c;
    }
    take(c) { if (--this.count[c] === 0) { this.at.delete(this.key[c]); this.free.push(c); } }
    // which patches a camera sees, as { seen, n }: n goes up when that changes. M: where the batch itself stands
    look(camera, M) {
        let v = this.views.get(camera);
        if (!v) this.views.set(camera, v = { m: new THREE.Matrix4().set(...Array(16).fill(NaN)), ver: -1, n: 0, on: true, seen: [] });
        _m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(M);
        if (v.ver === this.ver && v.on === CULL.on && v.m.equals(_m)) return v;
        v.m.copy(_m); v.ver = this.ver; v.on = CULL.on;
        const P = _f.setFromProjectionMatrix(_m, camera.coordinateSystem, camera.reversedDepth).planes;
        let changed = false;
        for (let c = 0; c < this.box.length; c++) {
            const b = this.box[c]; let see = this.count[c] > 0;
            if (CULL.on) for (let i = 0; see && i < 6; i++) {
                const p = P[i], n = p.normal;
                // (the box's corner furthest along the plane's normal)
                see = n.x * (n.x > 0 ? b[3] : b[0]) + n.y * (n.y > 0 ? b[4] : b[1]) + n.z * (n.z > 0 ? b[5] : b[2]) + p.constant >= 0;
            }
            if (v.seen[c] !== see) { v.seen[c] = see; changed = true; }
        }
        if (changed) v.n++;
        return v;
    }
}

// Makes a BatchedMesh draw, for each camera, only its instances in the patches that camera sees, one command for each shape however
// many there are (three.js draws neighbours of one shape with one command, but its own order is the order they came in: a
// command for nearly every tree of a mixed wood). (three.js r188's own fields: _indirectTexture and _mergedDraw*, read for
// every pass after onBeforeRender: look again when vendor/ is updated)
// (parts: for crowns that thin out, render/leaves.js: each shape's index counts at each level; a view then has a command for each shape and level)
export function culled(bm, patches, parts = null) {
    const max = bm.maxInstanceCount, cell = new Int32Array(max).fill(-1), shape = new Uint16Array(max), lists = new WeakMap(), round = [], LV = parts ? LEVELS : 1, pos = parts ? new Float32Array(max * 3) : null, level = parts ? new Uint8Array(max) : null;
    const own = { add: bm.addInstance, set: bm.setMatrixAt, tint: bm.setColorAt, drop: bm.deleteInstance };
    // (the rows of its tables that a plant's place and colour are in: only those are sent, render/engine.js)
    const changed = id => { const m = bm._matricesTexture, c = bm._colorsTexture; markRow(m, Math.floor(id * 4 / m.image.width)); if (c) markRow(c, Math.floor(id / c.image.width)); };
    let ver = 0, top = 0, at = [];
    bm.setColorAt = function (id, c) { const r = own.tint.call(this, id, c); changed(id); return r; };
    bm.addInstance = function (g) { const id = own.add.call(this, g); changed(id); shape[id] = g; cell[id] = -1; if (id >= top) top = id + 1; return id; };
    bm.setMatrixAt = function (id, m) {
        own.set.call(this, id, m); changed(id);
        if (pos) { pos[id * 3] = m.elements[12]; pos[id * 3 + 1] = m.elements[13]; pos[id * 3 + 2] = m.elements[14]; }
        const g = shape[id], s = round[g] || (round[g] = this.getBoundingSphereAt(g, new THREE.Sphere()).clone());
        _s.copy(s).applyMatrix4(m);
        if (cell[id] >= 0) patches.take(cell[id]);
        cell[id] = patches.put(_s.center.x, _s.center.y, _s.center.z, _s.radius); ver++;
        return this;
    };
    bm.deleteInstance = function (id) { own.drop.call(this, id); if (cell[id] >= 0) patches.take(cell[id]); cell[id] = -1; ver++; return this; };
    const fill = (L, seen, shade) => {
        const G = bm._geometryInfo, out = L.tex.image.data, bytes = bm.geometry.index.array.BYTES_PER_ELEMENT;
        if (at.length !== G.length * LV) at = new Array(G.length * LV);
        at.fill(0);
        for (let i = 0; i < top; i++) {
            const c = cell[i]; if (c < 0 || !seen[c]) continue;
            if (parts) { const x = pos[i * 3] - LEAF.eye.x, y = pos[i * 3 + 1] - LEAF.eye.y, z = pos[i * 3 + 2] - LEAF.eye.z, l = CULL.on ? levelAt(x * x + y * y + z * z) : 0; level[i] = CULL.on && shade && l < SHADE_LEVEL ? SHADE_LEVEL : l; }
            at[shape[i] * LV + (parts ? level[i] : 0)]++;
        }
        let n = 0, m = 0;
        for (let g = 0; g < at.length; g++) {
            const k = at[g]; at[g] = n;
            if (!k) continue;
            const s = LV > 1 ? Math.floor(g / LV) : g, p = parts && parts[s];
            L.starts[m] = G[s].start * bytes; L.counts[m] = p ? p[g % LV] : G[s].count; L.inst[m++] = k; n += k;
        }
        for (let i = 0; i < top; i++) { const c = cell[i]; if (c >= 0 && seen[c]) out[at[shape[i] * LV + (parts ? level[i] : 0)]++] = i; }
        L.n = n; L.m = m; L.bytes = bytes; L.tex.needsUpdate = true; markRow(L.tex, 0, Math.floor(Math.max(0, n - 1) / L.tex.image.width));
    };
    bm.onBeforeRender = function (renderer, scene, camera) {
        if (!camera.isOrthographicCamera) VIEW.last = [this, renderer, scene, camera];
        const v = patches.look(camera, this.matrixWorld);
        let L = lists.get(camera);
        if (!L) lists.set(camera, L = { tex: this._createIndirectTexture(), starts: new Int32Array(this._geometryInfo.length * LV), counts: new Int32Array(this._geometryInfo.length * LV), inst: new Int32Array(this._geometryInfo.length * LV), n: 0, m: 0, bytes: 4, ver: -1, seen: -1 });
        if (L.ver !== ver || L.seen !== v.n || (parts && L.eye !== LEAF.ver)) { fill(L, v.seen, !!camera.isOrthographicCamera); L.ver = ver; L.seen = v.n; L.eye = LEAF.ver; }
        this._indirectTexture = L.tex; this._mergedDrawStarts = L.starts; this._mergedDrawCounts = L.counts; this._mergedDrawInstanceCounts = L.inst;
        this._mergedDrawCount = L.m; this._multiDrawCount = L.n; this._multiDrawBytesPerElement = L.bytes; this._visibilityChanged = false;
    };
    // Plants stand still, so where each was a frame ago (for the anti-aliasing) is where it is. three.js keeps a second table for
    // that, sent whole whenever one tree came or went, and wrong for a frame where one took another's place: a flicker
    if (bm._matricesTexture) bm._previousMatricesTexture = bm._matricesTexture;
    // (all done by then)
    bm._updateDrawParameters = () => {};
    return bm;
}
