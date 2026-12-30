// ---------- where coral grows on an authored island's floor, and where rocks stand in its water ----------
// Plain numbers, the island's own frame (x east, z south from its middle). The shader (render/clearwater.js) paints the
// floor by the same sums from the same noise, so what stands up (world/reefheads.js) stands on what is painted. Which
// islands have coral: those with `reef` in their data (data/isles/*.js).
import { FLOOR, ROCK } from "../data/reef.js";
import { dcos, dsin, hypot } from "./dmath.js";
import { epicIsles, solidDist } from "./epic.js";
import { needleDist } from "./needles.js";
import { atHome } from "./origin.js";
import { setRocks } from "./waves.js";

const ss = (a, b, v) => { let t = (v - a) / (b - a); t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); };
export const band = (d, [a, b, c, e]) => ss(a, b, d) * (1 - ss(c, e, d));

// 1 where nothing may grow: the circles of reef.bare [x, z, r], the lane kept for landing [x, z, bearing, length, half width]
export function bareAt(R, x, z) {
    let k = 0;
    for (const [cx, cz, r, s = 1] of R.bare || []) k = Math.max(k, (1 - ss(r - 10, r + 25, hypot(x - cx, z - cz))) * s);
    if (R.lane) {
        const [lx, lz, b, len, half] = R.lane, a = b * Math.PI / 180, dx = dsin(a), dz = -dcos(a), ax = x - lx, az = z - lz;
        k = Math.max(k, 1 - ss(0, 40, Math.max(Math.abs(ax * dx + az * dz) - len / 2, Math.abs(ax * dz - az * dx) - half)));
    }
    return k;
}
// how much coral (0..1) at (x, z), the water d deep there. noise(u, v, out): the sea's noise (render/sea.js noiseTex)
const N = [0, 0];
export function coralAt(R, noise, x, z, d) {
    const H = FLOOR.heads;
    // (the noise repeats every `size` m: the second layer is turned, and both are pushed about by the third, so no rows show)
    const n3 = noise(x / H.wander + 0.3, z / H.wander + 0.3, N)[0], px = x + (n3 - 0.5) * 70, pz = z - (n3 - 0.5) * 55;
    const n1 = noise(px / H.sizes[0], pz / H.sizes[0], N)[0], n2 = noise((px * 0.8 - pz * 0.6) / H.sizes[1], (px * 0.6 + pz * 0.8) / H.sizes[1], N)[1];
    let v = n1 * 0.65 + n2 * 0.35 + (n3 - 0.5) * 0.35, deep = band(d, H.band);
    // (round the blue hole's lip a garden of its own, down to its edge)
    if (R.hole) { const h = hypot(x - R.hole[0], z - R.hole[1]) - R.hole[2], rim = ss(120, 40, h) * ss(2, 9, h); v += rim * 0.09; deep = Math.max(deep, rim * band(d, [0.5, 0.9, 6, 9])); }
    return ss(H.from, H.to, v) * deep * (1 - bareAt(R, x, z));
}

// how much sea grass (0..1) there: the shader's meadows
export function grassAt(R, noise, x, z, d) {
    const G = FLOOR.grassAt, n3 = noise(x / FLOOR.heads.wander + 0.3, z / FLOOR.heads.wander + 0.3, N)[0], px = x + (n3 - 0.5) * 70, pz = z - (n3 - 0.5) * 55;
    const a = noise(px / G.size + 0.7, pz / G.size + 0.7, N)[1], b = noise((px * 0.8 - pz * 0.6) / 83 + 0.37, (px * 0.6 + pz * 0.8) / 83 + 0.37, N)[0], c = noise(px / 23 + 0.61, pz / 23 + 0.61, N)[0];
    return ss(G.from, G.to, a + (b - 0.5) * 0.3 + (c - 0.5) * 0.12) * band(d, G.band) * (1 - bareAt(R, x, z));
}

// ---------- rocks ----------
// how far (x, z) is from the nearest rock's waterline (m, under 0 inside it), of one island's solids; Infinity past ROCK.reach
export function rockDist(isle, x, z) {
    let best = Infinity;
    const M = ROCK.reach;
    for (const s of wetSolids(isle)) {
        const B = s.box; if (x < B[0] - M || x > B[3] + M || z < B[2] - M || z > B[5] + M) continue;
        const d = solidDist(s.parts, x, 0.3, z); if (d < best) best = d;
    }
    // (the standing rocks say no more than 30 m)
    if (isle.needles) { const d = needleDist(isle.needles, x, 0.3, z); if (d < 29.9 && d < best) best = d; }
    return best > M ? Infinity : best;
}
// the solids that have water at their foot: under their middle, or at any of eight points round them
export function wetSolids(isle) {
    if (isle.wet) return isle.wet;
    const g = isle.C.ground, wet = (x, z, r) => { if (g(x, z) < -0.3) return true; for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; if (g(x + dcos(a) * r, z + dsin(a) * r) < -0.3) return true; } return false; };
    return isle.wet = isle.solids.filter(s => { const B = s.box; return B[1] < 0.5 && B[4] > 0 && wet((B[0] + B[3]) / 2, (B[2] + B[5]) / 2, Math.max(B[3] - B[0], B[5] - B[2]) / 2 + 4); });
}
// the waves lose their height near a rock (world/waves.js, so the floats ride what is drawn): world (x, z), home frame
setRocks((x, z) => {
    if (!atHome()) return Infinity;
    for (const isle of epicIsles) { if (!isle.D.reef) continue; const dx = x - isle.X, dz = z - isle.Z; if (Math.abs(dx) < isle.D.R && Math.abs(dz) < isle.D.R) return rockDist(isle, dx, dz); }
    return Infinity;
});
