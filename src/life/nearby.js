import * as THREE from "three";
import { NEARBY } from "../data/creatures.js";
import { scene } from "../render/graphics.js";
import { island } from "../world/islands.js";
import { atHome } from "../world/origin.js";
import { drawnH } from "../world/vegetation.js";
import { creaturesFrame, dropCreatures, makeCreatures } from "./creatures.js";
import { tier as tierNow } from "../render/tier.js";

// ---------- the big lizards of the islands in reach ----------
// The authored islands bring their animals with their view (src/world/epicland.js). An island before those has none, so
// this gives the same drawing (src/life/creatures.js) what it needs of one: its ground, the sea round it, and who lives there
// (src/data/creatures.js NEARBY). Nothing is made or fetched before one is near (TIERS.wake).
const isles = NEARBY.map(q => {
    const is = island(q.island), ground = (x, z) => drawnH(is, x, z);
    return { key: "isle " + q.island, X: is.x, Z: is.z, D: { ...q, R: is.R }, C: { ground, water: (x, z) => ground(x, z) < 0 ? 0 : null } };
});
export const views = new Map();
let tier = null;
function drop(V) { V.dead = true; dropCreatures(V); V.group.traverse(o => { if (o.geometry) o.geometry.dispose(); }); scene.remove(V.group); views.delete(V.isle.key); }
// once a frame (main.js): cam, the camera's place in the home frame; dt: seconds since the last frame
export function nearbyFrame(cam, dt) {
    if (/[?&](noenv|noepic)\b/.test(location.search)) return;
    if (tier !== tierNow() || !atHome()) { for (const V of [...views.values()]) drop(V); tier = tierNow(); if (!atHome()) return; }
    for (const isle of isles) {
        const d = Math.hypot(cam.x - isle.X, cam.z - isle.Z) - isle.D.R; let V = views.get(isle.key);
        if (!V && d < 2500) { const group = new THREE.Group(); group.name = isle.key + " animals"; scene.add(group); V = { isle, group, U: null, dead: false, near: d }; V.creatures = makeCreatures(V); views.set(isle.key, V); }
        else if (V && d > 6000) { drop(V); continue; }
        if (!V) continue;
        V.near = d;
        creaturesFrame(V, cam, dt);
    }
}
