// ---------- the trees and the great animals near the aircraft, as it meets them ----------
// What is solid is what is drawn: the plants are read from the lists the pictures are made from (world/flora.js the islands',
// world/biomeflora.js the generated land's), the animals from where and in what pose they are drawn (life/creatures.js).
// So a tree the graphics setting leaves out is not hit, nor an animal before its model has come. The hit itself is
// src/flight/hit.js, stepped by src/tick.js; the shapes and the numbers are in src/data/solids.js.
import { V3 } from "./util.js";
import { save, SP } from "./progress.js";
import { RULES } from "./data/solids.js";
import { craftShape, makeHitter, plantShape } from "./flight/hit.js";
import { st } from "./flight/physics.js";
import { floraNear } from "./world/flora.js";
import { biomeFloraNear } from "./world/biomeflora.js";
import { atHome } from "./world/origin.js";
import { EL } from "./world/epicland.js";
import { views } from "./life/nearby.js";
import { creaturesNear } from "./life/creatures.js";
import { homeSolidList } from "./world/homekey.js";

// (the lists keep their records from frame to frame: nothing is made anew in flight)
export const NEAR = { plants: [], np: 0, parts: [], na: 0, on: true };
let craft = craftShape("runner"), craftKey = "";
export const hitter = makeHitter(craft, NEAR);

const FAR = 45;   // no plant reaches further from its foot (m)
let px = 0, py = 0, pz = 0, far = 0;
function plant(model, x, y, z, s, yaw, lx, lz) {
    const k = plantShape(model); if (!k) return;
    const r = far + (k.reach + 0.1 * k.top) * s; if ((x - px) ** 2 + (z - pz) ** 2 > r * r || py - far > y + k.top * s || py + far < y) return;
    const P = NEAR.plants[NEAR.np] || (NEAR.plants[NEAR.np] = {}); NEAR.np++;
    P.x = x; P.y = y; P.z = z; P.s = s; P.c = Math.cos(yaw); P.sn = Math.sin(yaw); P.kx = -lz; P.kz = lx; P.k = k;
}
function part(who, ax, ay, az, bx, by, bz, r) {
    const P = NEAR.parts[NEAR.na] || (NEAR.parts[NEAR.na] = {}); NEAR.na++;
    P.ax = ax; P.ay = ay; P.az = az; P.bx = bx; P.by = by; P.bz = bz; P.r = r; P.who = who;
}
// before a frame's steps: everything the aircraft can reach in the `secs` they take
export function solidsNear(secs) {
    NEAR.np = NEAR.na = 0; hitter.clear(); if (!NEAR.on) return;
    const key = save.plane + SP.span; if (key !== craftKey) { craftKey = key; hitter.craft(craft = craftShape(save.plane, SP.span)); }
    px = st.pos.x; py = st.pos.y; pz = st.pos.z; far = craft.reach + 2 + (st.vel.length() + 5) * secs;
    if (!atHome()) { biomeFloraNear(px, pz, far + FAR, plant); return; }
    floraNear(px, pz, far + FAR, plant); biomeFloraNear(px, pz, far + FAR, plant);
    for (const V of EL.views.values()) creaturesNear(V, px, py, pz, far + RULES.animals, part);
    for (const V of views.values()) creaturesNear(V, px, py, pz, far + RULES.animals, part);
    // (and the walruses of a beach, which are drawn by the view's colony)
    for (const V of views.values()) if (V.iceLife) creaturesNear(V.iceLife, px, py, pz, far + RULES.animals, part);
    // (Home Key's buildings, flagpole and parked aircraft)
    for (const q of homeSolidList()) if ((q.ax - px) ** 2 + (q.az - pz) ** 2 < (far + 20) ** 2) part(q.who, q.ax, q.ay, q.az, q.bx, q.by, q.bz, q.r);
}
// points all along the aircraft flown, at most a metre apart, in its own axes: for what is met point by point (the sea's animals, src/tick.js)
let points = null, pointsOf = null;
export function craftPoints() {
    if (pointsOf !== craft) { pointsOf = craft; points = craft.parts.flatMap(p => { const n = Math.ceil(Math.hypot(p[3] - p[0], p[4] - p[1], p[5] - p[2])); return Array.from({ length: n + 1 }, (_, i) => new V3(...[0, 1, 2].map(k => p[k] + (p[k + 3] - p[k]) * (n ? i / n : 0)))); }); }
    return points;
}
// what was hit, in a sentence: "a tree", "a palm", "a longneck"
export function solidName(w) {
    if (w.said) return w.said;
    if (w.k3) { const [n, how] = w.k3.c.name.toLowerCase().replace("komodo", "Komodo").split(", "); return `a ${how ? how + " " : ""}${n}`; }
    return /^palm/.test(w.k.name) ? "a palm" : /^cactus/.test(w.k.name) ? "a cactus" : "a tree";
}
