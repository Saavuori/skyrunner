// ---------- biomes: what the generated ground is like, from its climate ----------
// docs/ARCHITECTURE.md ("Biomes"). Four families (tropical, temperate, boreal, arid) with blended weights, read from
// the climate (world/climate.js: the coarse grid's temperature, rain and the distance to the coast, carried by the
// wind so the lee of a range is dry), then the ground's own height and slope: the treeline and tundra, rock on steep
// and high ground, snow, beaches; the forest's mosaic on top. Pure and deterministic (dmath only), so the tiles a
// worker makes and the map agree everywhere. The numbers are in src/data/biomes.js.
//   slowClimate(x, y, z, out)          the part that changes over tens of km: { tSea (°C at sea level), rain (mm a
//                                       year), coastKm }, looked up through a domain warp and nudged by slow noise
//   biomeAt(x, y, z, h, s, out, slow)  the biome at a unit vector, h its height (m), s its slope (dh/dm); slow (from
//                                       slowClimate, or interpolated between its samples) saves looking it up again:
//     w        Float64Array(4): the families' weights (FAMILIES order), summing to 1
//     T, A     temperature (°C) and aridity (rain over potential evaporation) there
//     forest   0..1, under the forest's canopy (cover × the mosaic), tundra 0..1 (too cold for trees)
//     rock, snow, beach   0..1; sea: 1 under the sea
//     colour   [r, g, b] sRGB 0..255, the ground seen from the air; layers: Float64Array(8), the detail textures'
//              weights (LAYERS order), summing to 1
import { CLIMATE as BC, FAMILIES, GROUND, LAYERS, PALETTE } from "../data/biomes.js";
import { CLIMATE } from "../data/geo.js";
import { COLOURS } from "../data/terrain.js";
import { RADIUS } from "./planet.js";
import { clamp, fbm3, smooth } from "./dmath.js";
import { climateGrid, evaporation, familyWeights } from "./climate.js";
import { geoGrid } from "./geo.js";

const KM = RADIUS / 1000;
const W = BC.warp, KW = KM / W.wavelength, AW = W.amp / KM, J = BC.jitter, KJ = KM / J.wavelength;
const OW = [0, 1, 2].map(i => ({ octaves: W.octaves, seed: 0xb10e0 + i * 977 })), OJ = [0, 1].map(i => ({ octaves: J.octaves, seed: 0xb1e70 + i * 131 }));
const P = GROUND.patches, KP = RADIUS / P.wavelength, OP = { octaves: P.octaves, seed: 0xf0e57 };
const V = GROUND.variation, KV = RADIUS / V.wavelength, OV = { octaves: V.octaves, seed: 0x7a21a };
const I4 = new Int32Array(4), W4 = new Float64Array(4);
let G = null, CG = null;

// the slow climate at a unit vector, looked up at a warped point and jittered
export function slowClimate(x, y, z, out = {}) {
    if (!G) { G = geoGrid(); CG = climateGrid(); }
    const qx = x + AW * fbm3(x * KW, y * KW, z * KW, OW[0]), qy = y + AW * fbm3(x * KW, y * KW, z * KW, OW[1]), qz = z + AW * fbm3(x * KW, y * KW, z * KW, OW[2]);
    const l = Math.sqrt(qx * qx + qy * qy + qz * qz);
    G.grid.weights(qx / l, qy / l, qz / l, I4, W4);
    const at = F => F[I4[0]] * W4[0] + F[I4[1]] * W4[1] + F[I4[2]] * W4[2] + F[I4[3]] * W4[3];
    // fbm3 spreads about ±0.17 (one standard deviation): scaled so the jitter reaches its amplitude now and then
    out.tSea = at(CG.tSea) + J.temperature * 2.5 * fbm3(x * KJ, y * KJ, z * KJ, OJ[0]);
    out.rain = at(CG.rain) * (1 + J.aridity * 2.5 * fbm3(x * KJ, y * KJ, z * KJ, OJ[1]));
    out.coastKm = at(G.coastKm);
    return out;
}

// sRGB colours of the palette
const rgb = s => [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16));
const PAL = Object.fromEntries(FAMILIES.map(f => [f, { open: rgb(PALETTE[f].open), dry: rgb(PALETTE[f].dry), forest: rgb(PALETTE[f].forest) }]));
const TUNDRA = rgb(PALETTE.tundra), ROCK = rgb(PALETTE.rock), AROCK = rgb(PALETTE.aridRock), SNOW = rgb(PALETTE.snow), BEACH = rgb(PALETTE.beach), SHINGLE = rgb(PALETTE.shingle);
const SEABED = rgb(COLOURS.seabed), SHALLOWS = rgb(COLOURS.shallows);
const L = Object.fromEntries(LAYERS.map((k, i) => [k, i]));
const LT = L.tropical_grass, LM = L.meadow_grass, LF = L.forest_floor, LN = L.needle_moss, LD = L.dry_earth, LS = L.desert_sand, LR = L.granite_rock, LW = L.snow;
const mixc = (o, a, b, t) => { o[0] = a[0] + (b[0] - a[0]) * t; o[1] = a[1] + (b[1] - a[1]) * t; o[2] = a[2] + (b[2] - a[2]) * t; return o; };
const C1 = [0, 0, 0], C2 = [0, 0, 0];

// the share of a family's ground under forest at aridity A
const coverOf = (f, A) => { const c = GROUND.cover[f]; return c.cover[0] + (c.cover[1] - c.cover[0]) * smooth(c.a[0], c.a[1], A); };

const SLOW = {};
export function biomeAt(x, y, z, h, s, out = {}, slow = null) {
    const S = slow || slowClimate(x, y, z, SLOW);
    const w = out.w || (out.w = new Float64Array(4)), lay = out.layers || (out.layers = new Float64Array(8)), col = out.colour || (out.colour = [0, 0, 0]);
    const T = S.tSea - CLIMATE.lapse * (h > 0 ? h : 0) / 1000;
    const A = S.rain / evaporation(T) * (1 + BC.coast.wet * smooth(BC.coast.km, 0, S.coastKm));
    out.T = T; out.A = A;
    familyWeights(T, A, w);
    lay.fill(0);
    if (h < 0) {
        out.sea = 1; out.forest = 0; out.tundra = 0; out.rock = 0; out.snow = 0; out.beach = 0;
        mixc(col, SHALLOWS, SEABED, smooth(0, 18, -h));
        lay[LS] = 1;
        return out;
    }
    out.sea = 0;
    const Gd = GROUND;
    const tundra = smooth(Gd.treeline.below + Gd.treeline.span, Gd.treeline.below - Gd.treeline.span, T);
    const snow = smooth(Gd.snow.below + Gd.snow.span, Gd.snow.below - Gd.snow.span, T) * (1 - 0.65 * smooth(0.7, 1.2, s));
    const rock = smooth(Gd.rock.from - Gd.rock.alpine * tundra, Gd.rock.full - Gd.rock.alpine * tundra, s);
    const beach = (1 - smooth(Gd.beach.top * 0.5, Gd.beach.top, h)) * (1 - smooth(Gd.beach.slope, Gd.beach.slope * 2, s));
    // the forest's mosaic: canopy where the patch noise is over the line the cover sets
    let cover = 0;
    for (let f = 0; f < 4; f++) if (w[f] > 0) cover += w[f] * coverOf(FAMILIES[f], A);
    cover *= (1 - tundra) * (1 - smooth(0.45, 0.8, s)) * (1 - beach);
    const q = clamp(0.5 + 2.2 * fbm3(x * KP, y * KP, z * KP, OP), 0, 1), e = Gd.patches.edge;
    const forest = cover > 0 ? smooth(1 - cover - e, 1 - cover + e, q) * smooth(0, 0.08, cover) : 0;
    out.forest = forest; out.tundra = tundra; out.rock = rock; out.snow = snow; out.beach = beach; out.cover = cover;

    // colours and detail layers, family by family
    col[0] = col[1] = col[2] = 0;
    const dryT = 1 - smooth(0.3, 0.75, A), sandy = 1 - smooth(0.06, 0.16, A);
    for (let f = 0; f < 4; f++) {
        const wf = w[f];
        if (wf <= 0) continue;
        const p = PAL[FAMILIES[f]], d = f === 3 ? sandy : dryT;
        mixc(C1, p.open, p.dry, d); mixc(C1, C1, p.forest, forest);
        col[0] += C1[0] * wf; col[1] += C1[1] * wf; col[2] += C1[2] * wf;
        const fo = forest * wf, op = (1 - forest) * wf;
        if (f === 0) { lay[LF] += fo; lay[LT] += op * (1 - d * 0.6); lay[LD] += op * d * 0.6; }
        else if (f === 1) { lay[LF] += fo; lay[LM] += op * (1 - d * 0.5); lay[LD] += op * d * 0.5; }
        else if (f === 2) { lay[LN] += wf; }
        else { lay[LS] += wf * d + fo * 0; lay[LD] += wf * (1 - d); }
    }
    const over = (c, t, k) => { if (t <= 0) return; mixc(col, col, c, t); for (let i = 0; i < 8; i++) lay[i] *= 1 - t; lay[k] += t; };
    over(TUNDRA, tundra * (1 - w[3]) * 0.85, LN);
    over(w[3] > 0.5 ? mixc(C2, ROCK, AROCK, smooth(0.5, 0.9, w[3])) : ROCK, rock, LR);
    over(SNOW, snow, LW);
    over(mixc(C2, BEACH, SHINGLE, smooth(0.3, 0.8, w[2])), beach, w[2] > 0.5 ? LR : LS);
    // the colours wander a little, so no field is one flat colour
    const v = 1 + V.amount * 2.5 * fbm3(x * KV, y * KV, z * KV, OV) * (1 - snow);
    col[0] = clamp(col[0] * v, 0, 255); col[1] = clamp(col[1] * v, 0, 255); col[2] = clamp(col[2] * v, 0, 255);
    return out;
}

// the dominant family at a point (for the map and the tests): its index into FAMILIES, or -1 under the sea
export function familyAt(b) { if (b.sea) return -1; let k = 0; for (let f = 1; f < 4; f++) if (b.w[f] > b.w[k]) k = f; return k; }
