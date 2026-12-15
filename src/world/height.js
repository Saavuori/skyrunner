// ---------- the streamed terrain's height ----------
// docs/ARCHITECTURE.md ("Streamed terrain"). The height of the generated world anywhere on the planet: world/geo.js's
// elevation (plates, mountains, the sea floor: km-scale) plus a fractal detail down to about 150 m, held down under
// the authored home sea so the archipelago (world/terrain.js) is drawn as it always was. Pure and deterministic
// (dmath only, no three.js): the tiles (world/tilegen.js, in a worker or not) and the physics (world/jobs.js
// groundAt) both read it, and both read it on the same lattice of points (TILES.lattice in src/data/terrain.js), with
// the same two triangles to a cell, so the ground the wheels touch is the ground that is drawn.
import { HEIGHT, TILES } from "../data/terrain.js";
import { RADIUS, homeFrame, tileToUnit, unitToTile } from "./planet.js";
import { sample } from "./geo.js";
import { fbm3 } from "./dmath.js";
import { EASY, island } from "./islands.js";
import { padAt, site } from "./sites.js";

const D = HEIGHT.detail, HM = HEIGHT.home, KD = RADIUS / D.wavelength, DOPT = { octaves: D.octaves, seed: 0x5a3 };
// within about 1,600 km of Home Key (the cosine of that angle, near enough): where the authored islands can be
const HP = homeFrame.anchor, TH = 1600e3 / RADIUS, NEAR_HOME = 1 - 0.5 * TH * TH;

// the squares the authored islands' meshes cover, in the home frame: x, z, half-size; and their bounding box
let FOOT = null, BOX = null;
function footprints() {
    if (FOOT) return FOOT;
    const f = [], add = (x, z, R) => f.push(x, z, R * HM.footprint);
    for (let k = 0; k < HM.islands; k++) {
        const is = island(k); add(is.x, is.z, is.R);
        for (const t of is.islets) add(t.x, t.z, t.R);
        const e = island(EASY + k); add(e.x, e.z, e.R);
    }
    BOX = [Infinity, Infinity, -Infinity, -Infinity];
    for (let i = 0; i < f.length; i += 3) { BOX[0] = Math.min(BOX[0], f[i] - f[i + 2]); BOX[1] = Math.min(BOX[1], f[i + 1] - f[i + 2]); BOX[2] = Math.max(BOX[2], f[i] + f[i + 2]); BOX[3] = Math.max(BOX[3], f[i + 1] + f[i + 2]); }
    return (FOOT = Float64Array.from(f));
}
// how far (m) outside the nearest authored island's square a home-frame point is (negative inside), or Infinity
function footprintGap(x, z) {
    const F = footprints(), M = 400 / HM.edge + 1000;
    if (x < BOX[0] - M || z < BOX[1] - M || x > BOX[2] + M || z > BOX[3] + M) return Infinity;
    let best = Infinity;
    for (let i = 0; i < F.length; i += 3) {
        const dx = x - F[i], dz = z - F[i + 1], s = Math.max(dx < 0 ? -dx : dx, dz < 0 ? -dz : dz) - F[i + 2];
        if (s < best) best = s;
    }
    return best;
}

const S = {};
// the generated ground's own height (m, negative under the sea) at the unit vector (x, y, z), before any strip is
// levelled on it (world/sites.js judges its spots and fits its strips on this)
export function rawHeightXYZ(x, y, z) {
    const g = sample(x, y, z, S);
    let h = g.h;
    const a = h < 0 ? -h : h, amp = Math.min(D.max, D.base + D.perMetre * a);
    h += amp * fbm3(x * KD, y * KD, z * KD, DOPT);
    // the home sea: under the cap near the authored chain and over the authored islands' squares
    const home = g.home;
    if (home < HM.clearKm + 2000 / HM.rise) {
        const cap = HM.cap + (home > HM.clearKm ? (home - HM.clearKm) * HM.rise : 0);
        if (h > cap) h = cap;
    }
    if (x * HP[0] + y * HP[1] + z * HP[2] > NEAR_HOME) {
        const f = homeFrame.fromUnit([x, y, z]), s = footprintGap(f.x, f.z);
        if (s < 2000 / HM.edge) { const cap = HM.cap + (s > 0 ? s * HM.edge : 0); if (h > cap) h = cap; }
    }
    return h;
}
// The ground's height at (x, y, z) with the strip of settlement site s (world/sites.js: the site of the terrain tile
// holding the point; null for none) levelled into it. The tiles of level 9 and finer and the physics read this; the
// coarser tiles, seen from far off, draw the raw ground.
export function heightXYZ(x, y, z, s = null) {
    const h = rawHeightXYZ(x, y, z);
    return s ? padAt(s, [x, y, z], h) : h;
}
// the raw height at a unit vector (the developer's tools and the tests' searches: no settlement is worked out)
export const heightAt = p => rawHeightXYZ(p[0], p[1], p[2]);
// the height the ground is drawn and flown at: with its settlement's strip levelled
export function groundHeight(p) {
    const t = unitToTile(p, CELL).tile, s = site(t.face, t.x, t.y);
    return heightXYZ(p[0], p[1], p[2], s);
}

// ---------- the lattice ----------
export const LATTICE = TILES.lattice;
const LN = 1 << LATTICE, CELL = 9, CSHIFT = LATTICE - CELL, CMAX = (1 << CELL) - 1;
// the unit vector of lattice point (X, Y) on a face (X, Y in 0 .. 2^LATTICE, the far edge included)
export const latticeUnit = (face, X, Y) => tileToUnit({ face, level: LATTICE, x: X, y: Y }, 0, 0);
// heights at lattice points, kept for the physics (a few points round the wheels, again and again); forget() empties
// it (a settlement's record arrived from a worker after the ground round it was read without it)
const HC = new Map();
export const forgetHeights = () => HC.clear();
export function latticeHeight(face, X, Y) {
    const k = (face * LN + Y) * (LN + 1) + X;
    let h = HC.get(k);
    if (h === undefined) {
        if (HC.size > 16384) HC.clear();
        // the point's terrain tile (level 9) and its settlement, if any: a point on the tile's far edge is on the next
        // tile's edge too, and no strip's levelled ground reaches a tile's edge, so either says the same
        const p = latticeUnit(face, X, Y), s = site(face, Math.min(X >> CSHIFT, CMAX), Math.min(Y >> CSHIFT, CMAX));
        h = heightXYZ(p[0], p[1], p[2], s);
        HC.set(k, h);
    }
    return h;
}
// the drawn height at a unit vector: the lattice cell it falls in, split into two triangles along the diagonal from
// (0, 0) to (1, 1), as world/tilegen.js splits its cells
export function surfaceAt(p) {
    const { tile: t, fx, fy } = unitToTile(p, LATTICE);
    const h00 = latticeHeight(t.face, t.x, t.y), h11 = latticeHeight(t.face, t.x + 1, t.y + 1);
    if (fx >= fy) { const h10 = latticeHeight(t.face, t.x + 1, t.y); return h00 + (h10 - h00) * fx + (h11 - h10) * fy; }
    const h01 = latticeHeight(t.face, t.x, t.y + 1);
    return h00 + (h11 - h01) * fx + (h01 - h00) * fy;
}
// the drawn height at (x, z) of a flat frame (world/planet.js localFrame)
export const surfaceIn = (frame, x, z) => surfaceAt(frame.toUnit(x, z));
