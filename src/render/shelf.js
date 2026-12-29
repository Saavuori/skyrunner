import * as THREE from "three";
import { float, select, texture, vec2, vec4, int } from "three/tsl";
import { uniformArray } from "./uniforms.js";
import { land } from "../world/jobs.js";
import { atHome } from "../world/origin.js";
import { measureRings, shelfProfile } from "../world/shelf.js";
import { SHELF } from "../data/shallows.js";

// ---------- the wading shelf, for the sea's shader ----------
// The rule the wheels stand by (world/shelf.js), laid out as a picture: for each of the nearest rings a tile of its depth
// and width on a grid of a few metres, worked out here from the same polygon with the same profile, a little each frame.
// render/sea.js draws the pale sand by the depth read from it, so what looks wadable is.
const SIDE = SHELF.tile, ACROSS = 4, SLOTS = ACROSS * ACROSS, SIZE = SIDE * ACROSS, FAR = 30;
const data = new Uint16Array(SIZE * SIZE * 4);
const table = new THREE.DataTexture(data, SIZE, SIZE, THREE.RGBAFormat, THREE.HalfFloatType);
table.magFilter = table.minFilter = THREE.LinearFilter; table.generateMipmaps = false; table.needsUpdate = true;
// (the tile's corner x, z; a texel's size (m); whether it holds a ring)
const slots = Array.from({ length: SLOTS }, () => new THREE.Vector4(1e8, 1e8, 1, 0));
const uSlots = uniformArray(slots);
// each slot's ring and how far its picture is drawn
const held = Array.from({ length: SLOTS }, () => ({ g: null, at: 0, D: null, W: null, x0: 0, z0: 0, cell: 1 }));
// begins a ring's tile: every texel far
function begin(h, g) {
    h.g = g; h.at = 0;
    const half = g.max + SHELF.drawn; h.cell = 2 * half / SIDE; h.x0 = g.cx - half; h.z0 = g.cz - half;
    h.D = new Float32Array(SIDE * SIDE).fill(FAR); h.W = new Float32Array(SIDE * SIDE);
}
// lays stretch k of its shore on the tile
function stretch(h, k) {
    const g = h.g, j = (k + 1) % SHELF.bearings;
    if (!(g.W[k] > 0) || !(g.W[j] > 0)) return;
    const ax = g.X[k], az = g.Z[k], ex = g.X[j] - ax, ez = g.Z[j] - az, l = ex * ex + ez * ez, R = SHELF.drawn;
    const i0 = Math.max(0, Math.floor((Math.min(ax, ax + ex) - R - h.x0) / h.cell)), i1 = Math.min(SIDE - 1, Math.ceil((Math.max(ax, ax + ex) + R - h.x0) / h.cell));
    const j0 = Math.max(0, Math.floor((Math.min(az, az + ez) - R - h.z0) / h.cell)), j1 = Math.min(SIDE - 1, Math.ceil((Math.max(az, az + ez) + R - h.z0) / h.cell));
    for (let v = j0; v <= j1; v++) for (let u = i0; u <= i1; u++) {
        const px = h.x0 + (u + 0.5) * h.cell - ax, pz = h.z0 + (v + 0.5) * h.cell - az;
        let t = l > 0 ? (px * ex + pz * ez) / l : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
        const qx = px - ex * t, qz = pz - ez * t, d = Math.sqrt(qx * qx + qz * qz), o = v * SIDE + u, w = g.W[k] + (g.W[j] - g.W[k]) * t;
        const depth = shelfProfile(d, w);
        if (depth < h.D[o]) { h.D[o] = depth; h.W[o] = w; }
    }
}
function upload(k, h) {
    const half = THREE.DataUtils.toHalfFloat, ox = (k % ACROSS) * SIDE, oy = Math.floor(k / ACROSS) * SIDE;
    for (let v = 0; v < SIDE; v++) for (let u = 0; u < SIDE; u++) { const o = ((oy + v) * SIZE + ox + u) * 4; data[o] = half(h.D[v * SIDE + u]); data[o + 1] = half(h.W[v * SIDE + u]); }
    table.needsUpdate = true;
    slots[k].set(h.x0, h.z0, h.cell, 1);
}
// once a frame: measure a few more bearings of the islands round, and draw a little more of the nearest rings' tiles.
// all: the whole of it now (the tests' pictures)
export function shelfFrame(x, z, all = false) {
    const rings = atHome() ? measureRings(land, x, z, all ? Infinity : 12).slice(0, SLOTS) : [];
    for (let k = 0; k < SLOTS; k++) if (held[k].g && !rings.includes(held[k].g)) { held[k].g = null; slots[k].set(1e8, 1e8, 1, 0); }
    let most = all ? Infinity : SHELF.perFrame;
    for (const g of rings) {
        let k = held.findIndex(h => h.g === g);
        if (k < 0) { k = held.findIndex(h => !h.g); if (k < 0) continue; if (most <= 0) continue; begin(held[k], g); most -= 8; }
        const h = held[k];
        if (h.at >= SHELF.bearings) continue;
        for (; h.at < SHELF.bearings && most > 0; h.at++, most--) stretch(h, h.at);
        if (h.at >= SHELF.bearings) upload(k, h);
    }
}
// The shelf at q (world x, z): depth, its water there (m; 1000: none), wide: the shelf's width there (m), and near: 1 where
// a ring's tile lies over q (its rule holds), 0 where the true depth is all there is
export function shelfAt(q) {
    // (the first two tiles over q: rings seldom share water)
    let a = float(-1), b = float(-1);
    for (let k = 0; k < SLOTS; k++) {
        const s = uSlots.element(int(k)), u = q.sub(s.xy).div(s.z), on = s.w.greaterThan(0.5).and(u.x.greaterThan(0.5)).and(u.y.greaterThan(0.5)).and(u.x.lessThan(SIDE - 0.5)).and(u.y.lessThan(SIDE - 0.5));
        b = select(on.and(a.greaterThanEqual(0)), float(k), b); a = select(on.and(a.lessThan(0)), float(k), a);
    }
    a = a.toVar(); b = b.toVar();
    const read = n => {
        const s = uSlots.element(int(n.max(0))), u = q.sub(s.xy).div(s.z).clamp(0.5, SIDE - 0.5), tile = vec2(n.max(0).mod(ACROSS), n.max(0).div(ACROSS).floor());
        const T = texture(table, u.add(tile.mul(SIDE)).div(SIZE)).level(0);
        return select(n.greaterThanEqual(0), vec4(T.r, T.g, 0, 1), vec4(1000, 0, 0, 0)).toVar();
    };
    const A = read(a), B = read(b), better = B.x.lessThan(A.x);
    return { depth: select(better, B.x, A.x), wide: select(better, B.y, A.y), near: select(a.greaterThanEqual(0), float(1), float(0)) };
}
