// ---------- the ground cover's placement: which clumps of grass, flowers and ferns stand where ----------
// docs/ARCHITECTURE.md ("Ground cover"). The ground near the camera is cut into the height lattice's cells (about
// 15.6 m, world/height.js), the same cells on every visit and in every frame of the floating origin. A cell holds a
// grid of spots, `n` along each edge (the tier's spacing); each spot is jittered and kept or not by a hash of its
// place on the lattice (dmath), so the same clump stands in the same spot whatever frame the game is in. What a spot
// carries comes from the ground there: on the home islands their splat slots (world/ground.js splatWeights: grass,
// forest floor or dirt; nothing on sand, wet sand or rock), elsewhere the biome (world/biome.js: the family, forest or
// open, the tundra; nothing on rock, snow or beaches); nothing on or beside a strip, on its apron, under the sea or on
// steep ground. The sets and kinds are data (src/data/groundcover.js). No three.js: world/groundcover.js draws them.
import { dpow, hash3, hypot, u01, vnoise, smooth } from "./dmath.js";
import { latticeUnit, latticeHeight, LATTICE } from "./height.js";
import { unitToTile } from "./planet.js";
import { biomeAt } from "./biome.js";
import { landH, rwLocal } from "./islands.js";
import { land, genRw } from "./jobs.js";
import { atHome, frame } from "./origin.js";
import { splatWeights } from "./splat.js";
import { inSight, sightsNear } from "./sights.js";
import { FAMILIES, PALETTE } from "../data/biomes.js";
import { APRON, FIELD } from "../data/homekey.js";
import { BIOME_SETS, HEADS, ISLAND_SETS, KINDS, RULES, SETS } from "../data/groundcover.js";

// the kinds by index (instances store the index), and each set's kinds and flowers as tables of weights
export const KIND_NAMES = Object.keys(KINDS);
const KI = Object.fromEntries(KIND_NAMES.map((k, i) => [k, i]));
const TABLES = Object.fromEntries(Object.entries(SETS).map(([name, s]) => {
    const kinds = Object.entries(s.kinds).map(([k, w]) => [KI[k], w]), flowers = Object.entries(s.bloom || {}).map(([k, w]) => [KI[k], w]);
    return [name, { density: s.density, kinds, flowers, flowerShare: s.flowers || 0, patch: s.patch || 8, drift: s.drift || 0, shore: s.shore || 0 }];
}));
const REEDS = KI.reeds;
// a kind from a table, each weight scaled by that kind's own drift noise at the spot (lx, ly on the lattice, m), so
// each kind stands in drifts of its own: lupins with lupins, the tall grass in swathes
const _wt = new Float64Array(32);
function pickDrift(list, T, lx, ly, seed, r) {
    let tot = 0;
    for (let i = 0; i < list.length; i++) {
        const [k, w] = list[i];
        // squared, so a kind is mostly in its own drifts and rare between them
        const s = T.drift > 0 ? smooth(0.42, 0.78, vnoise(lx / T.patch + k * 17.3, ly / T.patch - k * 9.1, seed + 101 * k)) : 0;
        const d = T.drift > 0 ? (1 - T.drift) + T.drift * 3.2 * s * s : 1;
        _wt[i] = w * d; tot += _wt[i];
    }
    if (tot <= 0) return list[Math.floor(r * list.length) % list.length][0];
    let a = r * tot;
    for (let i = 0; i < list.length; i++) { a -= _wt[i]; if (a < 0) return list[i][0]; }
    return list[list.length - 1][0];
}

// sRGB "#rrggbb" to linear [r, g, b]
const lin = c => [1, 3, 5].map(i => { const v = parseInt(c.slice(i, i + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : dpow((v + 0.055) / 1.055, 2.4); });
const KL = KIND_NAMES.map(k => {
    const K = KINDS[k];
    return { foot: K.foot.map(lin), tip: K.tip.map(lin), head: K.head ? K.head.colours.map(lin) : null, hs: K.head ? K.head.size : [0, 0], h: K.height, w: K.width, lean: K.lean,
        tint: K.tint ? K.tint.map(lin) : [[1, 1, 1], [1, 1, 1]], ground: K.model ? K.ground || 0 : 0, flower: Object.values(SETS).some(S => S.bloom && k in S.bloom),
        shape: K.head ? Math.max(0, HEADS.indexOf(K.head.shape || "round")) : 0 };
});
const DRY = lin("#c2ad70");
// the ground colour the models' own colours are made for (the temperate meadow's, data/biomes.js PALETTE): a clump
// takes the colour of the ground under it as that colour over this one, by its kind's `ground`
export const GROUND_REF = lin(PALETTE.temperate.open);
const mixInto = (o, i, a, b, t) => { o[i] = a[0] + (b[0] - a[0]) * t; o[i + 1] = a[1] + (b[1] - a[1]) * t; o[i + 2] = a[2] + (b[2] - a[2]) * t; };
const srgbLin = v => { v /= 255; return v <= 0.04045 ? v / 12.92 : dpow((v + 0.055) / 1.055, 2.4); };

// the floats each clump carries (world/groundcover.js reads them as seven vec4s):
//   x, y, z, yaw | height, width, lean, head size | foot r, g, b, rank | tip r, g, b, phase | head r, g, b, kind |
//   ground r, g, b, how much of it | tint r, g, b, head shape
// (foot, tip, head and its shape (data/groundcover.js HEADS) are the blades'; ground and tint the models')
export const STRIDE = 28;

// the strips that might reach a cell: the home islands' and the generated places' near the camera
function stripsNear(x, z, r) {
    const out = [];
    const add = rw => { if (rw && Math.abs(rw.x - x) < rw.len / 2 + r + 150 && Math.abs(rw.z - z) < rw.len / 2 + r + 150) out.push(rw); };
    // (the home islands' strips are in the home frame: only when the game is in it)
    if (atHome()) for (const is of land) if (!is.gen) add(is.rw);
    for (const rw of genRw) add(rw);
    return out;
}
// no cover on a strip, beside it, past its ends or on its apron and buildings (on the hangar's side, +across)
export function offStrip(rws, x, z) {
    const R = RULES, A = R.apron;
    for (const rw of rws) {
        const [a, c] = rwLocal(rw, x, z), half = rw.len / 2;
        if (Math.abs(a) < half + R.stripEnd && Math.abs(c) < rw.hw + R.strip) return false;
        // (mown where one starts at home: data/homekey.js APRON.lawn)
        // (and its edge wanders, so that the tall grass does not stop on a ruled line)
        const ragged = (vnoise(x / 17, z / 17) - 0.5) * 16 + (vnoise(x / 5 + 9, z / 5) - 0.5) * 5;
        if (rw.id === "home.strip.00" && a > APRON.lawn.along[0] - 15 + ragged && a < APRON.lawn.along[1] + ragged && Math.abs(c) < APRON.lawn.across[1] + ragged) return false;
        // (nor on the games field)
        if (rw.id === "home.strip.00" && hypot(x - FIELD.at[0], z - FIELD.at[1]) < FIELD.long * 0.6 + ragged) return false;
        const e = c - rw.hw;
        if (e > A.across[0] && e < A.across[1] && a > A.along[0] && a < A.along[1]) return false;
    }
    return true;
}

// the island whose ground is highest at (x, z), and that height (-25: none)
function islandAt(x, z) {
    let best = null, h = -25;
    for (const is of land) { if (is.gen || is.sub) continue; const v = landH(is, x, z); if (v > h) { h = v; best = is; } }
    return { is: best, h };
}

// The clumps of one lattice cell (face, X, Y) at n spots a side: a Float32Array of STRIDE floats a clump, in the
// frame the game is in now. lim: only the spots whose rank is under it (a cell far from the camera, where the tier
// draws only some of them, makes only those: the same spots a nearer making of it keeps, so nothing moves).
const _w = new Float64Array(6), _b = {};
export function cellCover(face, X, Y, n, lim = 1) {
    const L = 1 << LATTICE;
    if (X < 0 || Y < 0 || X >= L || Y >= L) return new Float32Array(0);
    const c00 = frame.fromUnit(latticeUnit(face, X, Y)), c10 = frame.fromUnit(latticeUnit(face, X + 1, Y)), c01 = frame.fromUnit(latticeUnit(face, X, Y + 1)), c11 = frame.fromUnit(latticeUnit(face, X + 1, Y + 1));
    const cx = (c00.x + c10.x + c01.x + c11.x) / 4, cz = (c00.z + c10.z + c01.z + c11.z) / 4;
    const size = hypot(c10.x - c00.x, c10.z - c00.z) || 15.6;
    const rws = stripsNear(cx, cz, size);
    // the ground: the home islands (in the home frame) over the streamed ground (its lattice heights)
    const home = atHome();
    let isl = null, cellSet = null, cellMul = 1, cellOpen = null, cellForest = 0, slope = 0;
    const gcol = [GROUND_REF[0], GROUND_REF[1], GROUND_REF[2]];
    let hs = null;   // the streamed ground's heights at the corners (dear to work out, and not read on an island)
    const isC = home ? islandAt(cx, cz) : { is: null, h: -25 };
    const onIsland = !!isC.is && isC.h > -2;
    if (onIsland) {
        isl = isC.is;
        const e = [c00, c10, c01, c11].map(c => landH(isl, c.x, c.z));
        slope = Math.max(Math.abs(e[1] - e[0]), Math.abs(e[2] - e[0]), Math.abs(e[3] - e[1]), Math.abs(e[3] - e[2])) / size;
    } else {
        // the streamed ground, by the biome at the cell's middle
        hs = [latticeHeight(face, X, Y), latticeHeight(face, X + 1, Y), latticeHeight(face, X, Y + 1), latticeHeight(face, X + 1, Y + 1)];
        slope = Math.max(Math.abs(hs[1] - hs[0]), Math.abs(hs[2] - hs[0]), Math.abs(hs[3] - hs[1]), Math.abs(hs[3] - hs[2])) / size;
        const hc = (hs[0] + hs[1] + hs[2] + hs[3]) / 4;
        if (hc < RULES.above) return new Float32Array(0);
        const u = latticeUnit(face, X, Y), v = latticeUnit(face, X + 1, Y + 1), m = [u[0] + v[0], u[1] + v[1], u[2] + v[2]], ml = Math.sqrt(m[0] * m[0] + m[1] * m[1] + m[2] * m[2]);
        const b = biomeAt(m[0] / ml, m[1] / ml, m[2] / ml, hc, slope, _b);
        if (b.sea) return new Float32Array(0);
        const bare = Math.max(b.rock, b.snow, b.beach);
        if (bare > RULES.bare) return new Float32Array(0);
        cellMul = 1 - bare;
        cellForest = b.forest;
        // the families' sets by weight (each spot draws one), and the tundra over them
        cellOpen = [];
        for (let f = 0; f < 4; f++) if (b.w[f] > 0.02) cellOpen.push([f, b.w[f]]);
        cellSet = b.tundra;
        gcol[0] = srgbLin(b.colour[0]); gcol[1] = srgbLin(b.colour[1]); gcol[2] = srgbLin(b.colour[2]);
    }
    if (slope > RULES.slope) return new Float32Array(0);
    // none through the floor of an old house or on the path to it (world/sights.js)
    const seen = onIsland ? sightsNear(isl.n, cx - isl.x - size, cz - isl.z - size, size * 2, 2) : [];
    const out = [];
    const seed = 0x6c0e7 + face;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
        const gx = X * n + i, gy = Y * n + j, h0 = hash3(gx, gy, face, 0x51ed);
        // the spot's rank first: a far cell skips the spots it won't draw before any other work
        const rank = u01(mixHash(h0, 5));
        if (rank > lim) continue;
        const h1 = hash3(gx, gy, face, 0xa11ce), h2 = hash3(gx, gy, face, 0x7e57), h3 = hash3(gx, gy, face, 0xc0ffee);
        const u = (i + u01(h0)) / n, v = (j + u01(h1)) / n;
        // the place in the frame (the cell is flat to well under a centimetre), and on the lattice for the patches
        const x = c00.x + (c10.x - c00.x) * u + (c01.x - c00.x) * v + (c11.x - c10.x - c01.x + c00.x) * u * v;
        const z = c00.z + (c10.z - c00.z) * u + (c01.z - c00.z) * v + (c11.z - c10.z - c01.z + c00.z) * u * v;
        const r0 = u01(h2), r1 = u01(h3), r2 = u01(mixHash(h2, 1)), r3 = u01(mixHash(h3, 2)), r4 = u01(mixHash(h0, 3)), r5 = u01(mixHash(h1, 4));
        if (!offStrip(rws, x, z) || (seen.length && inSight(seen[0].island, x - isl.x, z - isl.z, 0.15, seen))) continue;
        let h, set, mul = cellMul;
        if (onIsland) {
            h = landH(isl, x, z);
            if (h < RULES.above) continue;
            splatWeights(isl, h, 1 / Math.sqrt(1 + slope * slope), x, z, _w);
            const tot = _w[0] + _w[1] + _w[2] + _w[3] + _w[4] + _w[5];
            const bare = (_w[0] + _w[1] + _w[4]) / tot;
            if (bare > RULES.bare) continue;
            mul = 1 - bare;
            const S = ISLAND_SETS[isl.type] || ISLAND_SETS.default, g = _w[2], f = _w[3], d = _w[5], a = r4 * (g + f + d);
            set = a < g ? S.grass : a < g + f ? S.forest : S.dirt;
        } else {
            // the same triangles as the drawn ground (world/height.js surfaceAt): the diagonal from (0, 0) to (1, 1)
            h = u >= v ? hs[0] + (hs[1] - hs[0]) * u + (hs[3] - hs[1]) * v : hs[0] + (hs[3] - hs[2]) * u + (hs[2] - hs[0]) * v;
            if (h < RULES.above) continue;
            if (r4 < cellSet) set = BIOME_SETS.tundra;
            else {
                let a = r5 * cellOpen.reduce((s, [, w]) => s + w, 0), f = cellOpen[cellOpen.length - 1][0];
                for (const [k, w] of cellOpen) { a -= w; if (a < 0) { f = k; break; } }
                const B = BIOME_SETS[FAMILIES[f]];
                const ff = B.forestFrom || [0.25, 0.85];
                set = r4 < cellSet + (1 - cellSet) * smooth(ff[0], ff[1], cellForest) ? B.forest : B.open;
            }
        }
        const T = TABLES[set];
        if (!T || r0 >= T.density * mul) continue;
        // the kind: reeds by the shore; else the set's grasses, or one of its flowers where the flower patches are,
        // each kind in its own drifts
        const lx = (X + u) * size, ly = (Y + v) * size;
        let kind;
        const wet = T.shore * (1 - smooth(RULES.shore[0], RULES.shore[1], h));
        if (wet > 0 && u01(mixHash(h3, 6)) < wet) kind = REEDS;
        else {
            const pn = vnoise(lx / T.patch, ly / T.patch, seed), fl = T.flowerShare * smooth(0.45, 0.8, pn) * 2.2;
            kind = T.flowers.length && r1 * (1 + fl) > 1 ? pickDrift(T.flowers, T, lx, ly, seed + 0x3f1, r2) : pickDrift(T.kinds, T, lx, ly, seed + 0x9d, r2);
        }
        const K = KL[kind];
        // flowers drop out first as the cover thins with distance (their rank raised), so the far meadow is mostly
        // grass, the colour of the ground beyond it
        const rk = K.flower ? Math.sqrt(rank) : rank;
        if (rk > lim) continue;
        // a slower patchiness: drier and greener stretches, so the meadow isn't one even colour
        const dry = smooth(0.35, 0.85, vnoise(lx / 37, ly / 37, seed + 7)) * 0.45;
        const o = out.length;
        for (let q = 0; q < STRIDE; q++) out.push(0);
        out[o] = x; out[o + 1] = h - 0.04; out[o + 2] = z; out[o + 3] = r3 * 6.283185307179586;
        out[o + 4] = K.h[0] + (K.h[1] - K.h[0]) * r5 * (1 - dry * 0.4); out[o + 5] = K.w[0] + (K.w[1] - K.w[0]) * r1; out[o + 6] = K.lean * (0.7 + 0.6 * r2); out[o + 7] = K.head ? K.hs[0] + (K.hs[1] - K.hs[0]) * r3 : 0;
        mixInto(out, o + 8, K.foot[0], K.foot[1], r3);
        out[o + 11] = rk;
        mixInto(out, o + 12, K.tip[0], K.tip[1], r4);
        if (!K.head) mixInto(out, o + 12, [out[o + 12], out[o + 13], out[o + 14]], DRY, dry);
        out[o + 15] = r0 * 6.283185307179586;
        if (K.head) { const c = K.head[Math.floor(r2 * K.head.length) % K.head.length]; out[o + 16] = c[0]; out[o + 17] = c[1]; out[o + 18] = c[2]; }
        out[o + 19] = kind;
        out[o + 20] = gcol[0]; out[o + 21] = gcol[1]; out[o + 22] = gcol[2]; out[o + 23] = K.ground;
        mixInto(out, o + 24, K.tint[0], K.tint[1], r4);
        out[o + 27] = K.shape;
        if (K.ground > 0) mixInto(out, o + 24, [out[o + 24], out[o + 25], out[o + 26]], [out[o + 24] * 1.2, out[o + 25] * 1.06, out[o + 26] * 0.75], dry);
    }
    return Float32Array.from(out);
}
const mixHash = (h, k) => hash3(h | 0, k, 0x9e37, 0x2b);

// the lattice cell under (x, z) of the frame now
export function cellAt(x, z) { const { tile } = unitToTile(frame.toUnit(x, z), LATTICE); return tile; }
// the frame's centre of a cell, and its size (m)
export function cellCentre(face, X, Y) {
    const a = frame.fromUnit(latticeUnit(face, X, Y)), b = frame.fromUnit(latticeUnit(face, X + 1, Y + 1));
    return { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, size: hypot(b.x - a.x, b.z - a.z) / Math.SQRT2 };
}
