// Is there open ground here, for animals to be seen on? (For whoever sets a group down: the encounters.) Judged by the very
// plants the island grows there (world/epicgen.js buildWoods: woods, thickets, lone trees, palms, elders), not by the woods'
// map alone. Pure and deterministic. The plants of a 256 m square are made once (some 10 to 80 ms: not in a frame that
// matters) and kept.
import { buildWoods } from "../world/epicgen.js";
import { epicIsle } from "../world/epic.js";
import { PLANTS } from "../data/scenery.js";

const CELL = 256, NAMES = Object.keys(PLANTS), kept = new Map();
// the plants of one square that are tall enough to hide an animal, each with how far its crown reaches
function cell(key, i, j) {
    const id = `${key} ${i} ${j}`; let L = kept.get(id);
    if (L) return L;
    const P = buildWoods(key, i * CELL, j * CELL, CELL, false); L = [];
    for (let k = 0; k < P.n; k++) {
        const name = NAMES[P.kind[k]], tall = PLANTS[name].top * P.s[k]; if (tall < 1.5) continue;
        L.push([P.x[k], P.z[k], tall * (name.startsWith("palm") ? 0.2 : 0.32), tall]);
    }
    kept.set(id, L); if (kept.size > 200) kept.delete(kept.keys().next().value);
    return L;
}
// how much of the circle r m round (x, z), island coordinates, is open: dry, not steep, no crown over it (0 to 1)
// (min: how tall a plant must be to count; a bush of an animal's own size hides it too: 1.5)
export function openGround(key, x, z, r = 40, min = 3.5) {
    const { C } = epicIsle(key), near = [];
    for (let j = Math.floor((z - r - 12) / CELL); j <= Math.floor((z + r + 12) / CELL); j++)
        for (let i = Math.floor((x - r - 12) / CELL); i <= Math.floor((x + r + 12) / CELL); i++)
            for (const t of cell(key, i, j)) if (t[3] >= min && Math.abs(t[0] - x) < r + t[2] && Math.abs(t[1] - z) < r + t[2]) near.push(t);
    let all = 0, open = 0;
    const step = Math.max(4, r / 6);
    for (let dz = -r; dz <= r; dz += step) for (let dx = -r; dx <= r; dx += step) {
        if (dx * dx + dz * dz > r * r) continue;
        const px = x + dx, pz = z + dz, h = C.ground(px, pz); all++;
        if (C.water(px, pz) !== null || h < 1) continue;
        if (Math.hypot(C.ground(px + 3, pz) - h, C.ground(px, pz + 3) - h) > 1.8) continue;
        if (near.some(t => (t[0] - px) ** 2 + (t[1] - pz) ** 2 < t[2] * t[2])) continue;
        open++;
    }
    return open / all;
}
