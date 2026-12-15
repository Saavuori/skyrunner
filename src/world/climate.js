// ---------- climate: temperature, wind, rain, aridity, and the biome families ----------
// docs/ARCHITECTURE.md ("Geography, climate and drainage"). Annual means, no seasons yet:
//   - temperature: a zonal mean by latitude at sea level, colder in high-latitude continental interiors, and
//     6.5 °C colder per km of height (the lapse rate)
//   - wind: the prevailing bands by latitude (trades, westerlies, polar easterlies), from src/data/geo.js
//   - rain: a zonal mean by latitude (the wet equator, the dry subtropics, the wet westerlies) times the moisture the
//     wind brings, carried across the coarse grid: the sea fills the air, land rains it out slowly and rising ground
//     fast (much of the rain on land comes back to the air in the wet tropics, little under the subtropical highs),
//     so windward slopes are wet and the lee of a range dry (the rain shadow); a little mixing spreads the sea's air
//     inland whatever the wind, and the rising air where the trade winds meet (the ITCZ) always rains
//   - aridity: rain over potential evaporation (which grows with temperature); runoff: what is left after
//     evaporation (a Budyko curve), for the rivers (world/drainage.js)
// Worked out once on the coarse grid (world/grid.js) and read anywhere between cell centres; temperature then takes
// the local height. Pure and deterministic (dmath only).
import { CLIMATE } from "../data/geo.js";
import { CLIMATE as BC, FAMILIES, GROUND } from "../data/biomes.js";
import { RADIUS } from "./planet.js";
import { PI, clamp, datan2, dexp, dpow, hypot, smooth } from "./dmath.js";
import { geoGrid } from "./geo.js";

const RKM = RADIUS / 1000, DEG = 180 / PI;
// a table of [latitude, value...] rows, read at |lat| with straight lines between rows
function table(T, lat, col = 1) {
    const a = lat < 0 ? -lat : lat;
    for (let i = 1; i < T.length; i++) if (a <= T[i][0]) { const t = (a - T[i - 1][0]) / (T[i][0] - T[i - 1][0]); return T[i - 1][col] + (T[i][col] - T[i - 1][col]) * t; }
    return T[T.length - 1][col];
}
// latitude (degrees) of a unit vector (y is the polar axis)
export const latOf = (x, y, z) => datan2(y, hypot(x, z)) * DEG;
// the zonal means at a latitude
export const zonalTemperature = lat => table(CLIMATE.temperature, lat);
export const zonalRain = lat => table(CLIMATE.rain, lat);
// the prevailing wind at a latitude: m/s towards the east and towards the north (the poleward part flips sign in the
// south)
export function windAt(lat) { const e = table(CLIMATE.wind, lat, 1), p = table(CLIMATE.wind, lat, 2); return [e, lat < 0 ? -p : p]; }
// potential evaporation (mm a year) at a temperature
export const evaporation = T => { const E = CLIMATE.evaporation; return Math.max(E.min, E.base + E.perDegree * (T > 0 ? T : 0)); };
// runoff (mm a year) from rain and potential evaporation: Fu's form of the Budyko curve (w = 2.6)
export function runoffOf(P, PET) {
    if (P <= 0) return 0;
    const phi = PET / P, e = 1 + phi - dpow(1 + dpow(phi, 2.6), 1 / 2.6);
    return clamp(P * (1 - e), 0, P);
}

// ---------- the climate grid ----------
// Moisture is carried by the wind across the coarse grid (semi-Lagrangian advection): each cell takes the moisture
// of the point one cell upwind of it (bilinear between the cells there), then the sea fills it, land rains it out and
// ground rising from that point to the cell wrings it out. `sweeps` rounds of that carry the sea's air about
// sweeps × 32 km inland: a fixed count, the same everywhere. Smooth, with no streaks along single paths.
//   tSea     temperature at sea level (°C), with the interior's chill
//   rain     mm a year
//   moist    the air's moisture, 0..1 (how much of the zonal rain falls)
//   runoff   mm a year
//   windE, windN   the prevailing wind, m/s towards the east and the north
let CG = null;
export function climateGrid() {
    if (CG) return CG;
    const G = geoGrid(), g = G.grid, { N, nb, centres: C } = g, M = CLIMATE.march;
    const tSea = new Float64Array(N), rain = new Float64Array(N), moist = new Float64Array(N), runoff = new Float64Array(N), windE = new Float64Array(N), windN = new Float64Array(N);
    // each cell's departure point one cell upwind: its four cells and weights, the rise from there, the step's length
    const DI = new Int32Array(N * 4), DW = new Float64Array(N * 4), rise = new Float64Array(N), stepKm = new Float64Array(N), I4 = new Int32Array(4), W4 = new Float64Array(4);
    for (let i = 0; i < N; i++) {
        const x = C[i * 3], y = C[i * 3 + 1], z = C[i * 3 + 2], lat = latOf(x, y, z), w = windAt(lat), r = hypot(x, z) || 1e-9;
        windE[i] = w[0]; windN[i] = w[1];
        // east = (z, 0, −x)/r, north = (−x·y, r², −z·y)/r
        const wx = w[0] * z / r - w[1] * x * y / r, wy = w[1] * r, wz = -w[0] * x / r - w[1] * z * y / r, wl = Math.sqrt(wx * wx + wy * wy + wz * wz) || 1;
        const step = g.len[i * 8], ux = x - wx / wl * step, uy = y - wy / wl * step, uz = z - wz / wl * step, ul = Math.sqrt(ux * ux + uy * uy + uz * uz);
        g.weights(ux / ul, uy / ul, uz / ul, I4, W4);
        let hu = 0;
        for (let k = 0; k < 4; k++) { DI[i * 4 + k] = I4[k]; DW[i * 4 + k] = W4[k]; hu += G.h[I4[k]] * W4[k]; }
        rise[i] = G.h[i] > 0 ? G.h[i] - (hu > 0 ? hu : 0) : 0;
        stepKm[i] = step * RKM;
    }
    // the sweeps
    let m = new Float64Array(N).fill(M.start), m2 = new Float64Array(N);
    const fill = new Float64Array(N), dry = new Float64Array(N), mix = new Float64Array(N);
    for (let i = 0; i < N; i++) {
        const s = stepKm[i] / 100;
        fill[i] = G.sea[i] ? 1 - dexp(-M.sea * s) : 0;
        // over land the rain that falls partly comes back (from plants, soil and lakes): much in the wet tropics, little
        // under the subtropical highs
        const lat = latOf(C[i * 3], C[i * 3 + 1], C[i * 3 + 2]), al = lat < 0 ? -lat : lat;
        mix[i] = M.mix + (M.mixEquator - M.mix) * (al < 10 ? 1 - al / 10 : 0);
        dry[i] = G.sea[i] ? 1 : dexp(-M.land * s * (1 - table(M.recycle, lat, 1))) * (rise[i] > 0 ? dexp(-M.lift * rise[i] / 1000) : 1);
    }
    for (let it = 0; it < M.sweeps; it++) {
        for (let i = 0; i < N; i++) {
            const j = i * 4;
            let v = m[DI[j]] * DW[j] + m[DI[j + 1]] * DW[j + 1] + m[DI[j + 2]] * DW[j + 2] + m[DI[j + 3]] * DW[j + 3];
            // a little mixing with the cells round about, so moisture spreads across the wind too
            let a = 0, c = 0;
            for (let d = 0; d < 8; d++) { const k = nb[i * 8 + d]; if (k >= 0) { a += m[k]; c++; } }
            v = v * (1 - mix[i]) + a / c * mix[i];
            v += (1 - v) * fill[i]; v *= dry[i];
            m2[i] = v;
        }
        const t = m; m = m2; m2 = t;
    }
    for (let i = 0; i < N; i++) {
        const lat = latOf(C[i * 3], C[i * 3 + 1], C[i * 3 + 2]);
        const fl = table(M.itcz, lat, 1), mi = m[i] > fl ? m[i] : fl;
        moist[i] = mi;
        // the windward slope rains more
        rain[i] = zonalRain(lat) * mi * (1 + M.windward * clamp(rise[i] / 1000, 0, 2));
        const I = CLIMATE.interior, land = G.sea[i] ? 0 : 1;
        tSea[i] = zonalTemperature(lat) - land * I.cold * clamp(G.coastKm[i] / I.far, 0, 1) * clamp((lat < 0 ? -lat : lat) / 60, 0, 1);
        const T = tSea[i] - CLIMATE.lapse * (G.h[i] > 0 ? G.h[i] : 0) / 1000;
        runoff[i] = land ? runoffOf(rain[i], evaporation(T)) : 0;
    }
    CG = { tSea, rain, moist, runoff, windE, windN };
    return CG;
}

// The climate at a unit vector, h its height there (m: elevationAt(p), the costly part, so the caller passes it):
// { temperature °C, rain mm a year, moist 0..1, evaporation mm a year, aridity (rain / evaporation), wind [east,
// north] m/s, lat, coastKm, biome (its name: biomeOf, below) }
export function climateAt(x, y, z, h, out = {}) {
    const g = geoGrid(), c = climateGrid(), G = g.grid;
    G.weights(x, y, z, I4, W4);
    const at = F => F[I4[0]] * W4[0] + F[I4[1]] * W4[1] + F[I4[2]] * W4[2] + F[I4[3]] * W4[3];
    const lat = latOf(x, y, z), T = at(c.tSea) - CLIMATE.lapse * (h > 0 ? h : 0) / 1000, E = evaporation(T), rain = at(c.rain);
    out.temperature = T; out.rain = rain; out.moist = at(c.moist); out.evaporation = E; out.aridity = rain / E;
    out.wind = windAt(lat); out.lat = lat; out.coastKm = at(g.coastKm);
    out.biome = biomeOf(h, T, out.aridity);
    return out;
}
const I4 = new Int32Array(4), W4 = new Float64Array(4);

// ---------- the biome families (src/data/biomes.js; world/biome.js builds the ground on them) ----------
// The families' weights at temperature T (°C) and aridity A (rain over evaporation): tropical where it is warm, boreal
// where it is cold (cold dry ground too: the tundra steppe), arid where it is dry, temperate between; blended across
// each threshold, summing to 1 (FAMILIES order)
export function familyWeights(T, A, w = new Float64Array(4)) {
    const B = BC;
    const tr = smooth(B.tropical.above - B.tropical.span, B.tropical.above + B.tropical.span, T);
    const cold = smooth(B.boreal.below + B.boreal.span, B.boreal.below - B.boreal.span, T);
    const dry = smooth(B.arid.below + B.arid.span, B.arid.below - B.arid.span, A);
    w[0] = tr * (1 - dry) * (1 - cold); w[1] = (1 - tr) * (1 - dry) * (1 - cold); w[2] = cold; w[3] = dry * (1 - cold);
    return w;
}
// what a point is, by name: "ocean" under the sea, "snow" and "tundra" where it is too cold for more, else the family
// with the most weight
const FW = new Float64Array(4);
export function biomeOf(h, T, aridity) {
    const G = GROUND;
    if (h < 0) return "ocean";
    if (T < G.snow.below) return "snow";
    if (T < G.treeline.below) return "tundra";
    familyWeights(T, aridity, FW);
    let k = 0; for (let f = 1; f < 4; f++) if (FW[f] > FW[k]) k = f;
    return FAMILIES[k];
}
