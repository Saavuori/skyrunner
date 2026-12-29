import { dcos, legacyNoise as noise, smooth } from "./dmath.js";
import { rwBlend } from "./islands.js";
import { woodsAt } from "./epic.js";
import { GROUND_RULES } from "../data/scenery.js";
import { VIEW } from "../data/isleview.js";

// ---------- what the ground of an island is made of at a place ----------
// How much of each of the six slots (src/data/scenery.js SLOTS) the ground shows there, from its height, slope and moisture.
// The ground's mesh (world/ground.js), the plants and the grass go by it. No three.js: the grass is worked out in a Web Worker
// (world/coverworker.js).

// the weights at one vertex: out[0..5] in SLOTS order (not normalised: the shader does that)
const COS = [GROUND_RULES.rockFrom, GROUND_RULES.rockFull].map(d => dcos(d * Math.PI / 180));
export function splatWeights(is, h, ny, x, z, out) {
    if (is.epic) return epicSplat(is, h, ny, x, z, out);
    const R = GROUND_RULES, n2 = noise(x / 23, z / 23 + 7), sandTop = R.beachTop + (noise(x / 40, z / 40) - 0.5) * 2;
    const wetness = noise(x / 140 - 5, z / 140 + 2);
    let rock = smooth(COS[0], COS[1], ny);
    const hi = is.cone ? R.coneHigh : R.rockHigh;
    rock = Math.max(rock, smooth(hi[0], hi[1], h) * (is.cone ? 0.97 : 0.85));
    const beach = 1 - smooth(sandTop, sandTop + 1.4, h);
    const wet = smooth(-2.5, -0.4, h) * (1 - smooth(R.wetTop - 0.2, R.wetTop + 0.5, h));
    const under = 1 - smooth(-2.6, -1.6, h);
    const near = is.rw ? 1 - rwBlend(is.rw, x, z) : 0;
    const forest = Math.max(smooth(0.5, 0.74, wetness) * smooth(5, 16, h), smooth(R.woodedFrom[0], R.woodedFrom[1], h) * 0.85) * (1 - beach);
    const dirt = Math.max(near * smooth(0.35, 0.75, noise(x / 19 + 3, z / 19)) * 0.55, smooth(0.66, 0.86, n2) * 0.45 * (1 - forest)) * (1 - beach);
    const land = 1 - beach;
    out[0] = Math.max(0, beach - wet) * (1 - rock * 0.7) + under;
    out[1] = wet * (1 - under);
    out[2] = land * (1 - rock) * (1 - forest) * (1 - dirt) + 0.001;
    out[3] = land * (1 - rock) * forest;
    out[4] = rock * land + rock * beach * 0.4;
    out[5] = land * (1 - rock) * dirt * (1 - forest * 0.6);
    return out;
}

// an authored island's: its own forest (world/epic.js woodsAt), rock and loose stones where the land map has them
// (world/land.js), sand by the sea
const LA = {};
function epicSplat(is, h, ny, x, z, out) {
    const E = is.epic, lx = x - E.X, lz = z - E.Z, wood = woodsAt(E.C, lx, lz, h, ny), l = E.D.look ? E.C.land.at(lx, lz, LA) : null, rock = !l ? smooth(0.72, 0.5, ny) : Math.max(smooth(0.42, 0.58, l.rock), smooth(0.45, 0.95, l.scree), smooth(0.5, 0.36, ny)), wl = E.C.water(lx, lz), beach = Math.max(1 - smooth(2, 3.6, h), wl !== null && h < wl + 0.15 ? 1 : 0);
    let bare = 0; for (const b of E.D.bare || []) if ((lx - b[0]) * (lx - b[0]) + (lz - b[1]) * (lz - b[1]) < b[2] * b[2]) bare = 1;
    if (bare) { out.fill(0); out[4] = 1; return out; }
    out[0] = beach; out[1] = 0; out[2] = (1 - beach) * (1 - rock) * (1 - wood) + 0.001; out[3] = (1 - beach) * (1 - rock) * wood; out[4] = rock * (1 - beach); out[5] = 0;
    // (an island of sand, salt, ash or ice carries none, or only low down: src/data/isleview.js)
    const tufts = (VIEW[E.D.key] || {}).tufts;
    if (tufts !== undefined && (!tufts || h > tufts.to || h < 6 || E.C.burnt(lx, lz) > 0.2)) { out[4] += out[2] + out[3]; out[2] = out[3] = 0; return out; }
    // (thin, worn turf carries the dry ground's tufts)
    if (!l) return out;
    const thin = Math.max(smooth(0.3, 0.7, l.earth), smooth(0.68, 0.9, l.dry)); out[5] = out[2] * thin; out[2] *= 1 - thin;
    return out;
}
