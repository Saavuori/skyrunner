// Where on an island can a group be set down to be seen (for the director, src/life/encounters.js): "open", grass with no
// crown or thicket about; "water", a shallow reach with open banks for those that wallow. Judged by the very plants that
// grow there (openground.js). Pure and deterministic; slow (the plants of a square are made once): a worker's work
// (openworker.js), or the tests'.
import { epicIsle, woodsAt } from "../world/epic.js";
import { openGround } from "./openground.js";
import { ENCOUNTERS } from "../data/encounters.js";

const TAU = Math.PI * 2;
// clear of every strip and its two ends' ways in, and of the places to be found
function free(D, x, z) {
    for (const f of D.finds || []) if (f.at && Math.hypot(x - f.at[0], z - f.at[1]) < 220) return false;
    return (D.places || []).every(p => { if (p.hdg === undefined) return Math.hypot(x - p.x, z - p.z) > 200; const s = Math.sin(p.hdg * Math.PI / 180), c = -Math.cos(p.hdg * Math.PI / 180), dx = x - p.x, dz = z - p.z; return Math.abs(dx * s + dz * c) > (p.len || 300) / 2 + 260 || Math.abs(dx * c - dz * s) > 90; });
}
export function placeAt(key, x, z, type) {
    const I = epicIsle(key), { C, D } = I;
    if (Math.abs(x) > D.R || Math.abs(z) > D.R || !free(D, x, z)) return false;
    const h = C.ground(x, z), w = C.water(x, z);
    if (type === "water") {
        if (w === null || w - h < 0.4 || w - h > 2.4) return false;
        let wet = 0; for (let k = 0; k < 8; k++) { const a = k / 8 * TAU, v = C.water(x + Math.cos(a) * 14, z + Math.sin(a) * 14); if (v !== null && v - C.ground(x + Math.cos(a) * 14, z + Math.sin(a) * 14) > 0.3) wet++; }
        return wet >= 3;
    }
    // (a ford: shallow water, nothing grows in it)
    if (type === "ford") return w !== null && w - h > 0.05 && w - h < 0.55;
    if (w !== null || h < 0.6) return false;
    // (a crest or a ledge: level to stand on, the ground falling well away to one side and another, no wood on it)
    if (type === "ledge") {
        if (h < 10 || Math.hypot(C.ground(x + 6, z) - h, C.ground(x, z + 6) - h) > 3.5 || woodsAt(C, x, z, h, 1) > 0.25) return false;
        let low = 0; for (let k = 0; k < 8; k++) { const a = k / 8 * TAU; if (C.ground(x + Math.cos(a) * 60, z + Math.sin(a) * 60) < h - 9) low++; }
        return low >= 1 && openGround(key, x, z, 12, 1.5) >= 0.55;
    }
    // (a beach: low dry ground with the water a few steps off)
    if (type === "shore") {
        if (h > 5) return false;
        let wet = false; for (let k = 0; k < 8 && !wet; k++) { const a = k / 8 * TAU, px = x + Math.cos(a) * 30, pz = z + Math.sin(a) * 30; wet = C.water(px, pz) !== null || C.ground(px, pz) < 0; }
        return wet && Math.hypot(C.ground(x + 6, z) - h, C.ground(x, z + 6) - h) < 2.5 && openGround(key, x, z, 14, 1.5) >= 0.7;
    }
    // (narrow: room for a file of them, a few metres wide, in a clearing or along a bank or a beach)
    if (type === "narrow") return woodsAt(C, x, z, h, 1) < 0.2 && Math.hypot(C.ground(x + 5, z) - h, C.ground(x, z + 5) - h) < 3 && openGround(key, x, z, 9, 1.5) >= 0.85;
    // (the cheap look first: woods, and ground too broken to stand on)
    let wood = 0;
    for (let k = -1; k < 6; k++) {
        const a = k / 6 * TAU, r = k < 0 ? 0 : ENCOUNTERS.room * 0.7, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r, y = C.ground(px, pz);
        // (a bank or a shore beside it is fine: a place in itself)
        if (C.water(px, pz) !== null) continue;
        if (Math.abs(y - h) > 14) return false;
        wood += woodsAt(C, px, pz, y, 1);
    }
    if (wood / 7 > 0.4) return false;
    // (no tree about, and no bush of an animal's size among them)
    return openGround(key, x, z, ENCOUNTERS.room) >= ENCOUNTERS.open && openGround(key, x, z, 24, 1.5) >= 0.7;
}
// every place of an island, nearest to (x, z) first: a list to be worked through a few at a time
export function placeQueue(key, x = 0, z = 0) {
    const { D } = epicIsle(key), g = ENCOUNTERS.grid, out = [];
    for (let i = Math.ceil(-D.R / g); i * g < D.R; i++) for (let j = Math.ceil(-D.R / g); j * g < D.R; j++) out.push([i * g, j * g]);
    const d = p => (p[0] - x) ** 2 + (p[1] - z) ** 2;
    return out.sort((a, b) => d(a) - d(b));
}
