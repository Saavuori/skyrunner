// ---------- where each of a `life` entry's animals is ----------
// Pure (no three.js): world/wildlife.js draws them, tests/names.test.js counts them.
// isle: its C, X, Z; L: the entry; each animal: [x, y, z, heading, reach, phase, speed, size] in the frame of the island's X, Z
import { dcos, dsin, rng } from "./dmath.js";
import { woodsAt } from "./epic.js";
import { landKind } from "./land.js";
const LA = {};
// where each of an entry's animals is: on the ground it asks for, in the air, or on the water
export function placeLife(isle, L, seed) {
    const C = isle.C, r = rng(seed), out = [], W = L.where;
    // (things that never move: one so far from the one before, or strewn about)
    if (L.move === "still" && (L.line || L.n === 1)) { for (let i = 0; i < L.n; i++) { const x = L.at[0] + (L.line ? L.line[0] * i : 0), z = L.at[1] + (L.line ? L.line[1] * i : 0); out.push([x + isle.X, C.ground(x, z) - 0.05, z + isle.Z, L.line ? r() * 0.5 : 0, 1, 0, 1, L.size || 1]); } return out; }
    for (let tries = 0; out.length < L.n && tries < L.n * 260; tries++) {
        const a = r() * 6.2832, d = Math.sqrt(r()) * L.r, x = L.at[0] + dcos(a) * d, z = L.at[1] + dsin(a) * d, ph = r() * 6.2832, size = (L.size || 1) * (0.85 + r() * 0.3), wl = C.water(x, z);
        let y = Math.max(0, C.ground(x, z)), hd = r() * 6.2832, reach = 1;
        if (L.move === "flush") {
            reach = L.ring[0] + r() * (L.ring[1] - L.ring[0]);
            // (in the trees, or wading: where there is a tree's height to sit at, or water shallow enough to stand in)
            if (L.roost === "water") { if (wl === null || wl - C.ground(x, z) > 0.9) continue; y = wl - 0.15; }
            else { if (wl !== null) continue; y += L.roost[0] + r() * (L.roost[1] - L.roost[0]); }
        }
        else if (L.move === "circle" || L.move === "stream") { reach = L.ring[0] + r() * (L.ring[1] - L.ring[0]); y = (L.abs ? 0 : y) + L.y[0] + r() * (L.y[1] - L.y[0]); }
        else if (L.move === "leap" || (L.move === "swim" && L.sea)) { const h = C.ground(x, z); if (h > (L.sea || -5) || (L.move === "swim" && h < (L.floor || -7))) continue; y = L.move === "leap" ? 0 : -0.35; reach = L.ring[0] + r() * (L.ring[1] - L.ring[0]); }
        // out in the shallows, in water one can see down into
        else if (L.move === "swim" && W === "sea") { const h = C.ground(x, z); if (h > -1.2 || wl !== null) continue; y = -0.45; reach = 6 + r() * 22; }
        else if (L.move === "still") { if (wl !== null || y < 0.5) continue; }
        else if (L.move === "swim") { if (wl === null || wl - C.ground(x, z) < 1) continue; y = wl; reach = 3 + r() * 9; }
        else if (L.move === "flutter") { if (wl !== null) continue; y += L.y[0] + r() * (L.y[1] - L.y[0]); reach = 1 + r() * 4; }
        else {
            const gx = (C.ground(x + 2, z) - C.ground(x - 2, z)) / 4, gz = (C.ground(x, z + 2) - C.ground(x, z - 2)) / 4, up = 1 / Math.sqrt(1 + gx * gx + gz * gz), h = C.ground(x, z);
            if (W === "shore") { if (wl === null || wl - h > 0.32 || wl - h < 0.02) continue; }
            else if (W === "beach") { if (h < 0.15 || h > 1.9) continue; }
            else if (wl !== null || h < 2 || up < 0.93 || woodsAt(C, x, z, h, up) > 0.35 || (C.D.look && landKind(C.land.at(x, z, LA)) !== "grass")) continue;
            reach = 1.5;
        }
        out.push([x + isle.X, y, z + isle.Z, hd, reach, ph, (L.speed || 1) * (0.85 + r() * 0.3), size]);
    }
    return out;
}
