import * as THREE from "three";
import { atan, float, length, select, texture, vec2, int } from "three/tsl";
import { uniformArray } from "./uniforms.js";
import { land } from "../world/jobs.js";
import { atHome } from "../world/origin.js";
import { measureRings } from "../world/shelf.js";
import { SHELF } from "../data/shallows.js";

// ---------- the wading shelf, for the sea's shader ----------
// The same tables the wheels stand on (world/shelf.js), as a picture: a row a ring (the shore's distance from the island's
// middle and the shelf's width, along each bearing), and for each of the nearest rings its middle, its farthest shore and
// which way is out to sea. render/sea.js draws the pale sand by the depth read from here, so what looks wadable is.
const N = SHELF.bearings, SLOTS = 16;
const data = new Uint16Array(N * SLOTS * 4);
const table = new THREE.DataTexture(data, N, SLOTS, THREE.RGBAFormat, THREE.HalfFloatType);
table.wrapS = THREE.RepeatWrapping; table.magFilter = table.minFilter = THREE.LinearFilter; table.generateMipmaps = false; table.needsUpdate = true;
// (middle x, z; the farthest shore from it; (row + 1), negative for a lagoon inside an island)
const slots = Array.from({ length: SLOTS }, () => new THREE.Vector4(1e8, 1e8, 0, 1));
const uSlots = uniformArray(slots);
let held = "";
// once a frame: measure a few more bearings of the islands round, and hand the shader the nearest whole rings
export function shelfFrame(x, z, most = 12) {
    const rings = atHome() ? measureRings(land, x, z, most).slice(0, SLOTS) : [];
    const key = rings.map(g => g.id).sort().join();
    if (key === held) return;
    held = key;
    const half = THREE.DataUtils.toHalfFloat;
    for (let k = 0; k < SLOTS; k++) {
        const g = rings[k];
        if (!g) { slots[k].set(1e8, 1e8, 0, 1); continue; }
        for (let i = 0; i < N; i++) { data[(k * N + i) * 4] = half(g.R[i]); data[(k * N + i) * 4 + 1] = half(g.W[i]); }
        slots[k].set(g.cx, g.cz, g.max, g.out * (k + 1));
    }
    table.needsUpdate = true;
}
// The shelf at q (world x, z): depth, its water there (m; 1000: none), and near: 1 where the shelf's rule is the one that
// holds (round a home island), 0 where the true depth is
export function shelfAt(q) {
    let score = float(1e6), cx = float(0), cz = float(0), tag = float(1);
    for (let k = 0; k < SLOTS; k++) {
        const s = uSlots.element(int(k)), r = length(q.sub(s.xy)), past = r.sub(s.z);
        // (a lagoon inside an island is the one, within its own farthest shore)
        const mine = select(s.w.greaterThan(0), past, select(past.lessThan(0), float(-1e5), float(1e6))), better = mine.lessThan(score);
        cx = select(better, s.x, cx); cz = select(better, s.y, cz); tag = select(better, s.w, tag); score = select(better, mine, score);
    }
    cx = cx.toVar(); cz = cz.toVar(); tag = tag.toVar(); score = score.toVar();
    const d = q.sub(vec2(cx, cz)), u = atan(d.y, d.x).div(Math.PI * 2).add(0.5 / N), v = tag.abs().sub(0.5).div(SLOTS);
    const T = texture(table, vec2(u, v)).level(0).toVar(), R = T.r, W = T.g;
    const s = length(d).sub(R).mul(tag.sign()).toVar(), E = float(SHELF.end - SHELF.inside);
    const off = s.lessThanEqual(W).select(E.mul(s.div(W.max(0.01))), E.add(s.sub(W).mul(SHELF.drop)));
    const depth = s.lessThanEqual(0).select(select(s.greaterThan(-60), float(SHELF.inside), float(1000)), off.add(SHELF.inside));
    const near = score.lessThan(400).select(float(1), float(0));
    return { depth: W.greaterThan(0.5).and(R.greaterThan(0)).and(near.greaterThan(0.5)).select(depth, float(1000)), near };
}
