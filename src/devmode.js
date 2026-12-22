// ---------- developer mode's map and travel ----------
// With developer mode on (progress.js devMode) the map (ui/atlas.js) shows every place, found or not, and the aircraft
// can be put down anywhere (game.js teleportStrip and teleportAir). This module says which places there are, how high
// the ground is anywhere on the planet, and which home islands to build where the aircraft is: in play they are built
// only as far as the player has got along the chain (world/airfield.js refreshLand). It changes nothing in the save.
import { reach } from "./progress.js";
import { NAMES } from "./data/islands.js";
import { EASY, island, landH } from "./world/islands.js";
import { epicAt, epicH, epicIsles, epicPlaces } from "./world/epic.js";
import { surfaceAt } from "./world/height.js";
import { homeFrame } from "./world/planet.js";
import { extraLand, refreshLand } from "./world/airfield.js";
import { land } from "./world/jobs.js";

// the home chain has no end: as far as the named islands, or a few past the farthest reached
export const chainEnd = () => Math.max(NAMES.length - 1, reach() + 5);
// every place of the home archipelago: the islands, their practice strips and islets, and the authored islands with
// their hidden strips
export function homePlaces() {
    const out = [];
    for (let k = 0; k <= chainEnd(); k++) { const is = island(k); out.push(is, island(EASY + k), ...is.islets); }
    return out.concat(epicPlaces());
}
// the planet's unit vector under (x, z) of the home frame
export const unitOf = (x, z) => homeFrame.toUnit(x, z);
// where unit vector u is in the home frame, or null if the game would not use the home frame there
export function homeOf(u) {
    const a = homeFrame.anchor;
    if (u[0] * a[0] + u[1] * a[1] + u[2] * a[2] < 0.5) return null;
    const h = homeFrame.fromUnit(u);
    return Math.hypot(h.x, h.z) < 450e3 ? h : null;
}
// the ground's height at unit vector u, whether or not it is built (under water: below 0)
export function groundOver(u) {
    const h = homeOf(u);
    let g = surfaceAt(u);
    if (h) {
        for (const p of homePlaces()) if (!p.epic && Math.hypot(p.x - h.x, p.z - h.z) < p.R * 1.6) g = Math.max(g, landH(p, h.x, h.z));
        const e = epicAt(h.x, h.z);
        if (e) g = Math.max(g, epicH(e.main, h.x, h.z));
    }
    return g;
}
// a height to appear at over u: CLEAR over the highest ground and rock within 1.5 km, and never under LOW
const CLEAR = 200, LOW = 300, AROUND = [500, 1000, 1500], STEP = 60;
export function safeHeight(F, x, z) {
    let top = groundOver(F.toUnit(x, z));
    for (const r of AROUND) for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; top = Math.max(top, groundOver(F.toUnit(x + Math.sin(a) * r, z + Math.cos(a) * r))); }
    // the authored islands: their pillars and ridges are narrower than the gaps between those points, so every STEP metres
    // (and their arches and standing stones are higher than the ground under them)
    if (F === homeFrame) for (const e of epicIsles) if (Math.hypot(e.X - x, e.Z - z) < e.D.R + 1500) for (let i = -1500; i <= 1500; i += STEP) for (let j = -1500; j <= 1500; j += STEP) if (i * i + j * j <= 1500 * 1500) top = Math.max(top, epicH(e.main, x + i, z + j));
    if (F === homeFrame) for (const e of epicIsles) for (const { box: B } of e.solids) if (x > e.X + B[0] - 1500 && x < e.X + B[3] + 1500 && z > e.Z + B[2] - 1500 && z < e.Z + B[5] + 1500) top = Math.max(top, B[4]);
    return Math.max(LOW, top + CLEAR);
}

// The home islands within BUILD of (x, z) of the home frame, built whatever the player has reached, and let go beyond
// DROP. all: every one now (after a teleport); otherwise one at a time, the nearest first, as the aircraft goes.
const BUILD = 12000, DROP = 17000;
export function landNear(p, all = false) {
    let change = false;
    const off = is => Math.hypot(is.x - p.x, is.z - p.z) - is.R;
    for (const is of extraLand) if (!p || off(is) > DROP) { extraLand.delete(is); change = true; }
    if (p) {
        const near = homePlaces().filter(is => !extraLand.has(is) && (is.epic ? all && !is.sub : is.rw && !land.includes(is)) && off(is) < BUILD).sort((a, b) => off(a) - off(b));
        for (const is of all ? near : near.slice(0, 1)) { extraLand.add(is); change = true; }
    }
    if (change || all) refreshLand();
}
let wait = 0;
export function landFrame(p, dt) { if ((wait -= dt) > 0) return; wait = 0.7; landNear(p); }
