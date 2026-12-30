// ---------- making an authored island's pieces: ground tiles, the relief map, plants, solid rock ----------
// Pure (no three.js, no DOM): world/epicworker.js runs these in Web Workers for world/epicland.js, which draws what
// they return (and runs them itself, a little at a time, where there are no workers). All positions are from the
// island's middle. docs/ARCHITECTURE.md ("The Sleeping Isles").
import { needleMesh } from "./needles.js";
import { fallShape, lakeShape, riverShape } from "./watershape.js";
import { buildCaveFloor, buildCaveRock } from "./cavegen.js";
import { TAU, clamp, gnoise, hash2, hypot, smooth, u01 } from "./dmath.js";
import { ROCK_ROOM, clearOfLanes, clearOfStrips, epicIsle, greenAt, iceFace, lakeOut, onStrip, pathAt, smoothPath, ringAt, ringPos, solidDist, woodsAt, inVista } from "./epic.js";
import { BLOOM, PLANTS, STANDS } from "../data/scenery.js";
import { KINDS } from "../data/biomes.js";
import { inSight, sightTree, sightsNear } from "./sights.js";

const PLANT_NAMES = Object.keys(PLANTS), KI = n => PLANT_NAMES.indexOf(n), UI = n => KINDS.findIndex(k => k.model === n);

// ---------- a tile of ground ----------
// x0, z0, size: its square; n: cells along an edge. Heights on its grid and one row round it (for the normals), and
// what lies on it: aMix (canopy 0..1, how near fresh water 0..1, mown ground 0..1, 1 less how trodden bare 0..1). Skirts hang from its edges.
export function buildTile(key, x0, z0, size, n) {
    const { D, C } = epicIsle(key), s = size / n, m = n + 3, H = new Float32Array(m * m), ice = D.ice && D.relief.find(o => o.op === "glacier");
    // (a glacier's cliff is drawn by render/icecliff.js: the drawn ground ends a little way behind it, so none of its coarse steps
    // show through)
    const drawn = (x, z) => { if (ice) { const face = iceFace(ice.front, D.seed, x); if (z > face - 15 && z <= face + 4) { const h = C.ground(x, z), sea = C.ground(x, face + 9); return sea < 0 ? Math.min(h, sea) : h; } } return C.ground(x, z); };
    let hi = -1e9;
    for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) { const h = drawn(x0 + (i - 1) * s, z0 + (j - 1) * s); H[j * m + i] = h; if (h > hi) hi = h; }
    if (hi < -25) return { empty: true };
    const e = n + 1, V = e * e + 4 * e, pos = new Float32Array(V * 3), nrm = new Float32Array(V * 3), mix = new Uint8Array(V * 4);
    let lo = 1e9;
    for (let j = 0; j < e; j++) for (let i = 0; i < e; i++) {
        const k = j * e + i, q = (j + 1) * m + i + 1, h = H[q], x = x0 + i * s, z = z0 + j * s;
        let nx = (H[q - 1] - H[q + 1]) / (2 * s), nz = (H[q - m] - H[q + m]) / (2 * s); const l = 1 / Math.sqrt(nx * nx + nz * nz + 1);
        pos[k * 3] = i * s; pos[k * 3 + 1] = h; pos[k * 3 + 2] = j * s; nrm[k * 3] = nx * l; nrm[k * 3 + 1] = l; nrm[k * 3 + 2] = nz * l;
        if (h < lo) lo = h;
        const w = wetness(C, x, z, h);
        mix[k * 4] = 255 * woodsAt(C, x, z, h, l) * (1 - w); mix[k * 4 + 1] = 255 * w; mix[k * 4 + 2] = 255 * worn(C, x, z); mix[k * 4 + 3] = 255 * (1 - trodden(C, x, z));
    }
    // the cells a cave goes through are left out of the finer tiles, and the skirts under them (world/cave.js: its own rock is there)
    const gone = C.cave && s <= 18 ? new Uint8Array(n * n) : null;
    if (gone) for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const q = (j + 1) * m + i + 1; gone[j * n + i] = C.cave.pierced(x0 + i * s, z0 + j * s, s, H[q], H[q + 1], H[q + m], H[q + m + 1]) ? 1 : 0; }
    // the skirts: each edge's vertices again, lower
    const drop = 3 + s * 1.2, idx = [];
    let v = e * e, lo2 = lo - drop;
    const edges = [i => i, i => i * e + n, i => n * e + (n - i), i => (n - i) * e];
    const cells = [i => i, i => i * n + n - 1, i => (n - 1) * n + (n - 1 - i), i => (n - 1 - i) * n];
    for (let g = 0; g < 4; g++) {
        const f = edges[g];
        // (down to the lowest of the edge near by as well: a tile half as fine beside this one runs straight from one of its
        // corners to the next, and across a sheer cliff that is far below, or above, this edge: the sea showed through)
        for (let i = 0; i < e; i++) { const k = f(i); let low = pos[k * 3 + 1]; for (let q = Math.max(0, i - 2); q <= Math.min(n, i + 2); q++) low = Math.min(low, pos[f(q) * 3 + 1]); const down = drop + pos[k * 3 + 1] - low; lo2 = Math.min(lo2, pos[k * 3 + 1] - down); for (let c = 0; c < 3; c++) { pos[(v + i) * 3 + c] = pos[k * 3 + c] - (c === 1 ? down : 0); nrm[(v + i) * 3 + c] = nrm[k * 3 + c]; } for (let c = 0; c < 4; c++) mix[(v + i) * 4 + c] = mix[k * 4 + c]; }
        for (let i = 0; i < n; i++) { const a = f(i), b = f(i + 1), c = v + i, d = v + i + 1; if (gone && gone[cells[g](i)]) idx.push(a, a, a, a, a, a); else idx.push(a, b, c, b, d, c); }
        v += e;
    }
    const below = k => pos[k * 3 + 1] < -24.9;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
        const a = j * e + i, b = a + 1, c = a + e, d = c + 1;
        if ((below(a) && below(b) && below(c) && below(d)) || (gone && gone[j * n + i])) continue;
        // the shorter diagonal, so ridges and gullies aren't sawn through
        if (Math.abs(pos[a * 3 + 1] - pos[d * 3 + 1]) < Math.abs(pos[b * 3 + 1] - pos[c * 3 + 1])) idx.push(a, c, d, a, d, b); else idx.push(a, c, b, b, c, d);
    }
    return { pos, nrm, mix, idx: V > 65535 ? Uint32Array.from(idx) : Uint16Array.from(idx), lo: lo2, hi };
}
// how near fresh water the ground is: 1 under it, fading out 14 m from it (and a little above it)
function wetness(C, x, z, h) {
    let w = 0;
    for (const l of C.lakes) { const d = lakeOut(l, x, z, 40), rim = C.D.woods.rims ? 34 : 14; if (d < rim) w = Math.max(w, smooth(rim, 1, d) * smooth(l.level + 4, l.level + 0.6, h)); }
    // (by lava: how much of its light the ground may catch, up the valley's walls)
    for (const r of C.rivers) if (r.lava) { const B = r.P.box; if (x < B[0] - 270 || x > B[2] + 270 || z < B[1] - 270 || z > B[3] + 270) continue; const q = C.riverAt(r, x, z), s = q.d - q.w; w = Math.max(w, smooth(260, 0, s) * smooth(260, 0, s) * smooth(q.level + 240, q.level + 60, h)); }
    for (const r of C.rivers) { const B = r.P.box; if (r.lava || x < B[0] - 90 || x > B[2] + 90 || z < B[1] - 90 || z > B[3] + 90) continue; const q = C.riverAt(r, x, z); w = Math.max(w, smooth(q.w + 13, q.w + 2, q.d) * smooth(q.level + 6, q.level + 1, h)); }
    // (a strip nobody made is a bank of the river's own gravel)
    for (const p of C.strips) if (p.unmarked) { const px = x - p.x, pz = z - p.z, a = Math.abs(px * p.dx + pz * p.dz) - p.len / 2, c = Math.abs(px * p.dz - pz * p.dx) + 7 * gnoise(x / 31, z / 31, 79); w = Math.max(w, smooth(46, 8, a) * smooth(p.hw + 24, p.hw + 6, c)); }
    return w;
}
// ground worn bare or mown: the strips' surroundings and the glades people use
function worn(C, x, z) {
    let w = 0;
    for (const p of C.strips) { if (p.unmarked) continue; const px = x - p.x, pz = z - p.z, a = Math.abs(px * p.dx + pz * p.dz) - p.len / 2, c = px * p.dz - pz * p.dx; w = Math.max(w, smooth(50, 10, a) * smooth(p.hw + 40, p.hw + 8, c > 0 ? c - 60 : -c)); }
    // (where the herds graze: short pale grass, its edge all in tongues and bays)
    for (const g of C.D.grazed || []) { const d = hypot(x - g[0], z - g[1]); if (d < g[2] * 1.9) w = Math.max(w, smooth(g[2] * 1.15, g[2] * 0.35, d + g[2] * (0.5 * gnoise(x / 47, z / 47, 91) + 0.3 * gnoise(x / 15, z / 15, 92)))); }
    return w;
}

// (and the trails the herds have worn)
const trails = new Map();
function trailsOf(C) {
    let L = trails.get(C.D.key);
    if (!L) trails.set(C.D.key, L = (C.D.trails || []).map(t => { const P = smoothPath(t.map(p => typeof p === "string" ? C.D.haunts[p].at : p).map(p => [p[0], p[1], 0, 0])); return { P, B: P.box }; }));
    return L;
}
const tp = {};
function trail(C, x, z) { let w = 0; for (const { P, B } of trailsOf(C)) { if (x < B[0] - 14 || x > B[2] + 14 || z < B[1] - 14 || z > B[3] + 14) continue; const d = pathAt(P, x, z, tp).d + 3 * gnoise(x / 19, z / 19, 78); w = Math.max(w, 0.75 * smooth(8, 2.5, d)); } return w; }
// round the great herds' meadows (a haunt that says plain) no bush is in flower: at a distance a tawny animal is taken for one
const meadow = (C, x, z) => Object.values(C.D.haunts || {}).some(q => q.plain && hypot(x - q.at[0], z - q.at[1]) < q.r + 60);
export const trodden = (C, x, z) => { let w = trail(C, x, z); for (const g of C.D.grazed || []) { const d = hypot(x - g[0], z - g[1]); if (d < g[2]) w = Math.max(w, 0.7 * smooth(0.2, 0.55, gnoise(x / 11, z / 11, 93) + 0.5 * gnoise(x / 4, z / 4, 94)) * smooth(1, 0.35, d / g[2])); } for (const b of C.D.bare || []) w = Math.max(w, smooth(b[2], b[2] * 0.55, hypot(x - b[0], z - b[1]) + 4 * gnoise(x / 5, z / 5, 77))); return w; };

// ---------- the relief map ----------
// Rows j0..j1 of an N × N picture of the whole island (2R across): height, the normal's x and z, canopy. The far ground's
// shading, the lakes' reflections, the mountains' shadows and the mist read it.
export function buildRelief(key, N, j0, j1) {
    const { D, C } = epicIsle(key), s = 2 * D.R / N, H = new Float32Array((j1 - j0 + 2) * (N + 2)), out = new Float32Array((j1 - j0) * N * 4), m = N + 2;
    for (let j = 0; j < j1 - j0 + 2; j++) for (let i = 0; i < m; i++) H[j * m + i] = C.ground((i - 0.5) * s - D.R, (j + j0 - 0.5) * s - D.R);
    for (let j = 0; j < j1 - j0; j++) for (let i = 0; i < N; i++) {
        const q = (j + 1) * m + i + 1, nx = (H[q - 1] - H[q + 1]) / (2 * s), nz = (H[q - m] - H[q + m]) / (2 * s), l = 1 / Math.sqrt(nx * nx + nz * nz + 1), o = (j * N + i) * 4;
        out[o] = H[q]; out[o + 1] = nx * l; out[o + 2] = nz * l; out[o + 3] = woodsAt(C, (i + 0.5) * s - D.R, (j + j0 + 0.5) * s - D.R, H[q], l);
    }
    return { out };
}
// the same as the graphics card takes it (16-bit floats, rounded as three.js's toHalfFloat does), and the heights by themselves
const HF = new Float32Array(1), HI = new Uint32Array(HF.buffer);
function toHalf(v) {
    HF[0] = Math.min(65504, Math.max(-65504, v)); const x = HI[0], s = x >>> 16 & 0x8000, e = (x >>> 23 & 255) - 127, m = x & 0x7fffff;
    return e < -24 ? s : e < -14 ? s | (0x400 >> -e - 14) + (m >> -e - 1) : s | (e + 15 << 10) + (m >> 13);
}
export function reliefPicture(key, N, j0, j1) {
    const { out } = buildRelief(key, N, j0, j1), half = new Uint16Array(out.length), H = new Float32Array(out.length / 4);
    for (let i = 0; i < out.length; i++) half[i] = toHalf(out[i]);
    for (let i = 0; i < H.length; i++) H[i] = out[i * 4];
    return { half, H };
}
// Light on the island from the sun at (sx, sy, sz): for each cell of an M × M picture, how much of the sun the mountains let
// through (0..255; soft at the edge) and how open the sky is above it. H: the relief map's heights (N × N)
export function buildLight(H, N, size, M, sx, sy, sz, sky) {
    const out = new Uint8Array(M * M * (sky ? 2 : 1)), cell = size / N, k = N / M, len = Math.sqrt(sx * sx + sz * sz) || 1e-6, ux = sx / len, uz = sz / len, rise = sy / len;
    const at = (x, z) => { const i = x < 0 ? 0 : x > N - 1.001 ? N - 1.001 : x, j = z < 0 ? 0 : z > N - 1.001 ? N - 1.001 : z, a = i | 0, b = j | 0, f = i - a, g = j - b, q = b * N + a; return (H[q] * (1 - f) + H[q + 1] * f) * (1 - g) + (H[q + N] * (1 - f) + H[q + N + 1] * f) * g; };
    for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) {
        const x = (i + 0.5) * k - 0.5, z = (j + 0.5) * k - 0.5, h = Math.max(0, at(x, z)) + 6;
        let lit = 1;
        if (sy > -0.05) for (let t = 2.2; ; t *= 1.09) {
            const d = t * cell, y = h + d * rise;
            if (y > 1600 || d > 9000) break;
            // the sun is half a degree wide, and the ridge's own trees blur it: softer the further the ridge is
            const over = at(x + ux * t, z + uz * t) - y, w = 4 + d * 0.022;
            if (over > -w) { lit = Math.min(lit, 0.5 - over / w * 0.5); if (lit <= 0) { lit = 0; break; } }
        }
        out[j * M + i] = 255 * lit;
        if (sky) {
            let open = 0;
            for (let a = 0; a < 8; a++) { const dx = [1, 0.707, 0, -0.707, -1, -0.707, 0, 0.707][a], dz = [0, 0.707, 1, 0.707, 0, -0.707, -1, -0.707][a]; let top = 0; for (let t = 1.5; t < 90; t *= 1.6) top = Math.max(top, (at(x + dx * t, z + dz * t) - h) / (t * cell)); open += 1 - top / Math.sqrt(1 + top * top); }
            out[M * M + j * M + i] = 255 * open / 8;
        }
    }
    return out;
}

// ---------- plants ----------
// Everything that grows on the square (x0, z0, size): the trees (kind: src/data/scenery.js PLANTS, in order) as flat arrays,
// thinnest first to go last (sorted by keep), and the undergrowth (src/data/biomes.js KINDS). One candidate every STEP m.
// the stands (src/data/scenery.js STANDS) with the plants as numbers: shares added up, ending at 1
const upTo = o => Object.entries(o).map(([k, v]) => [KI(k), v]);
const summed = o => { const t = Object.values(o).reduce((a, b) => a + b, 0); let s = 0; return Object.entries(o).map(([k, v]) => [KI(k), (s += v) / t]); };
const SS = { list: STANDS.list.map(q => ({ wide: summed(q.wide), beside: summed(q.beside), h: q.h })), under: upTo(STANDS.under), edge: upTo(STANDS.edge), lone: upTo(STANDS.lone), size: PLANT_NAMES.map(p => STANDS.size[p] || [1, 1]), giant: KI(STANDS.giants.plant), broad: KI(STANDS.broad.plant) };
const pickOf = (L, u) => { for (const q of L) if (u < q[1]) return q[0]; return L[L.length - 1][0]; };
// which stand the point (x, z), h m up, is in: that of the nearest of the middles, one to a square of STANDS.cell m; one
// that does not grow so high (or low) gives way to the next in the list. As [its number, its shade of green 0..1]
export function standAt(S, x, z, h) {
    const c = STANDS.cell, I = Math.floor(x / c), J = Math.floor(z / c); let best = 1e18, u = 0, t0 = 0;
    for (let j = J - 1; j <= J + 1; j++) for (let i = I - 1; i <= I + 1; i++) {
        const dx = (i + u01(hash2(i, j, S + 60))) * c - x, dz = (j + u01(hash2(i, j, S + 61))) * c - z, q = dx * dx + dz * dz;
        if (q < best) { best = q; u = u01(hash2(i, j, S + 62)); t0 = u01(hash2(i, j, S + 66)); }
    }
    const n = SS.list.length; let k = Math.min(n - 1, Math.floor(u * n));
    for (let t = 0; t < n && (h < SS.list[k].h[0] || h > SS.list[k].h[1]); t++) k = (k + 1) % n;
    return [k, STANDS.shades[0] + t0 * (STANDS.shades[1] - STANDS.shades[0])];
}
// whether the square (I, J) of the scatter holds the giant of its giants' square
function giantAt(S, I, J, giants) {
    const G = STANDS.giants, c = G.cell, i = Math.floor((I + 0.5) * STEP / c), j = Math.floor((J + 0.5) * STEP / c);
    if (u01(hash2(i, j, S + 63)) >= giants * G.chance) return false;
    return Math.floor((i + 0.25 + 0.5 * u01(hash2(i, j, S + 64))) * c / STEP) === I && Math.floor((j + 0.25 + 0.5 * u01(hash2(i, j, S + 65))) * c / STEP) === J;
}
// round a lagoon and in an oasis (woods.rims, woods.oases): 0 nothing here, 1 a bush, 2 a palm
function greenRim(C, W, x, z, a, b, r) {
    let d = 1e9; for (const l of C.lakes) d = Math.min(d, lakeOut(l, x, z, 60));
    if (d < 3 || onStrip(C, x, z)) return 0;
    for (const g of W.oases || []) if (hypot(x - g[0], z - g[1]) < g[2] * (0.75 + 0.5 * gnoise(x / 90, z / 90, 941))) return r < 0.62 ? 2 : r < 0.86 ? 1 : 0;
    // (in clumps: here a thicket with its palms, there bare sand to the water)
    const thick = smooth(0.02, 0.3, gnoise(x / 130, z / 130, C.D.seed + 947));
    if (d > 48 || thick <= 0) return 0;
    return r < W.rims.palm * thick * 3 ? 2 : d < 24 && r < W.rims.palm * 3 + W.rims.shrub * thick ? 1 : 0;
}
const STEP = 10.4, UNDER_STEP = 6.6, PLAIN_STEP = 7, HILL_STEP = 8.2, ROCK_STEP = 8.8, UMBRELLA = 14, LA = {};
// Open meadows are left clean, so that an animal is not taken for one more bush: what grows there stands together, in clumps with
// 150 to 300 m of grass between and in hedges along the water; green bushes only (the flowering, rust ones keep to the woods and crags)
const clumpAt = (S, x, z) => smooth(0.3, 0.46, gnoise(x / 170, z / 170, S + 110) + 0.3 * gnoise(x / 41, z / 41, S + 111));
const wet = (C, x, z) => C.water(x + 14, z) !== null || C.water(x - 14, z) !== null || C.water(x, z + 14) !== null || C.water(x, z - 14) !== null;
// lone trees come three to five together: a group to a square of GROVE m, where chance has it
const GROVE = 260;
const grouped = (S, x, z) => { const i = Math.floor(x / GROVE), j = Math.floor(z / GROVE); return u01(hash2(i, j, S + 112)) < 0.45 && hypot(x - (i + 0.2 + 0.6 * u01(hash2(i, j, S + 113))) * GROVE, z - (j + 0.2 + 0.6 * u01(hash2(i, j, S + 114))) * GROVE) < 15; };

export function buildWoods(key, x0, z0, size, under) {
    const { D, C } = epicIsle(key), W = D.woods, n = Math.ceil(size / 11), s = size / n, m = n + 1, H = new Float32Array(m * m), S = D.seed + 701;
    let top = -1e9;
    for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) { const h = C.ground(x0 + i * s, z0 + j * s); H[j * m + i] = h; if (h > top) top = h; }
    if (top < 1.4) return { n: 0 };
    const at = (x, z) => { const a = clamp((x - x0) / s, 0, n - 0.001), b = clamp((z - z0) / s, 0, n - 0.001), i = a | 0, j = b | 0, f = a - i, g = b - j, q = j * m + i; return (H[q] * (1 - f) + H[q + 1] * f) * (1 - g) + (H[q + m] * (1 - f) + H[q + m + 1] * f) * g; };
    const ny = (x, z) => { const gx = (at(x + 5, z) - at(x - 5, z)) / 10, gz = (at(x, z + 5) - at(x, z - 5)) / 10; return 1 / Math.sqrt(1 + gx * gx + gz * gz); };
    // the places to come upon (world/sights.js) keep their ground clear
    const seen = sightsNear(key, x0, z0, size), held = (x, z, m) => (seen.length > 0 && inSight(key, x, z, m, seen) !== null) || (C.rockAt !== null && C.rockAt(x, z, m));
    const list = [], palm = ["palm_a", "palm_b", "palm_c", "palm_d"].map(KI), RF = KI("tree_rainforest"), SR = KI("shrub_round"), SF = KI("shrub_flowering"), UM = KI("tree_umbrella");
    if (!D.ice) for (let J = Math.floor(z0 / STEP); J * STEP < z0 + size; J++) for (let I = Math.floor(x0 / STEP); I * STEP < x0 + size; I++) {
        const x = (I + u01(hash2(I, J, S))) * STEP, z = (J + u01(hash2(I, J, S + 1))) * STEP;
        if (x < x0 || x >= x0 + size || z < z0 || z >= z0 + size) continue;
        const h = at(x, z), up = ny(x, z), d = woodsAt(C, x, z, h, up), r = u01(hash2(I, J, S + 2)), a = u01(hash2(I, J, S + 3)), b = u01(hash2(I, J, S + 4)), yaw = u01(hash2(I, J, S + 5)) * TAU, keep = u01(hash2(I, J, S + 6)); let tint = u01(hash2(I, J, S + 7));
        let kind = -1, sc = 1;
        // a level above fresh water only
        const wl = C.water(x, z);
        if (wl !== null && h < wl + 0.2) continue;
        const shore = h < 24 ? C.shoreOf(x, z) : 1e9;
        if (shore < W.palms && shore > 7 && h > 1.3 && h < 22 && up > 0.86 && !onStrip(C, x, z) && (!W.green || greenAt(C, x, z) > 0.4) && r < 0.5 * smooth(W.palms, W.palms * 0.3, shore) + 0.1) { kind = palm[a * 4 | 0]; sc = 0.85 + b * 0.5; }
        else if (W.rims && h < 90 && greenRim(C, W, x, z, a, b, r)) { kind = greenRim(C, W, x, z, a, b, r) > 1 ? palm[a * 4 | 0] : SR; sc = kind === SR ? 0.7 + b * 1.1 : 0.8 + b * 0.55; }
        else if (r < d) {
            let giants = W.giants;
            for (const g of W.groves) if (hypot(x - g[0], z - g[1]) < g[2]) giants = g[3];
            // its stand (each tree looks a little beside itself, so one stand runs into the next), and most of its shade of
            // green from that: a forest is green in patches, not tree by tree. (The few in flower keep their number.)
            const st = standAt(S, x + (u01(hash2(I, J, S + 11)) - 0.5) * STANDS.blend, z + (u01(hash2(I, J, S + 12)) - 0.5) * STANDS.blend, h), B = 1 - BLOOM.share;
            if (tint <= B) tint = (tint * (1 - STANDS.hue) + st[1] * STANDS.hue) * B;
            // on the steep, and at the forest's edge, bushes; else the canopy, with giants standing out of it
            if (up < 0.76 || h > W.line[0] + 60 * b) { kind = a < 0.86 ? SR : SF; sc = 1.1 + b * 1.5; }
            else if (up > 0.84 && h < 700 && d > STANDS.thin && giantAt(S, I, J, giants)) { const q = STANDS.giants.scale; kind = SS.giant; sc = q[0] + b * (q[1] - q[0]); }
            else {
                const thin = d < STANDS.thin, v = u01(hash2(I, J, S + 10)), Q = SS.list[st[0]];
                // which of its four squares it is: 0 a wide crown of the canopy, 1 a tree beside it, 2 and 3 what fills in
                const four = ((I & 1) + 2 * (J & 1)) ^ Math.floor(u01(hash2(I >> 1, J >> 1, S + 13)) * 4), beside = four === 1 || (four === 2 && a < STANDS.third);
                // palms standing through the canopy (stars: how many): stars among the domes from above
                if (!thin && four === 1 && a < 2 * (W.stars || 0)) { kind = palm[b * 4 | 0]; sc = 1.15 + b * 0.55; }
                else {
                    kind = pickOf(thin ? SS.edge : four === 0 ? Q.wide : beside ? Q.beside : SS.under, v);
                    const q = SS.size[kind]; sc = q[0] + (four === 0 && !thin ? b : b * b) * (q[1] - q[0]);
                    if (!thin && four === 0) { if (u01(hash2(I, J, S + 14)) < STANDS.broad.chance) { const w = STANDS.broad.scale; kind = SS.broad; sc = w[0] + b * (w[1] - w[0]); } }
                    // what would stand close by the trunk of its block's wide crown, wholly under it, is left out: nobody sees it
                    else if (!thin && PLANTS[PLANT_NAMES[kind]].top * sc < STANDS.spare.top) {
                        const o = four ^ ((I & 1) + 2 * (J & 1)), i = (I & ~1) + (o & 1), j = (J & ~1) + (o >> 1);
                        if (u01(hash2(i, j, S + 2)) < d && hypot((i + u01(hash2(i, j, S))) * STEP - x, (j + u01(hash2(i, j, S + 1))) * STEP - z) < STANDS.spare.within) continue;
                    }
                }
            }
        } else if (h > 3 && shore > 20 && up > 0.5 && !onStrip(C, x, z) && (!W.green || greenAt(C, x, z) > 0.4) && r < d + 0.1 * smooth(0.5, 0.66, up) * (up < 0.9 ? 1 : 2.2 * Math.max(clumpAt(S, x, z), wet(C, x, z) ? 1 : 0))) { kind = up > 0.8 || a < (W.bloom || 0.8) ? SR : SF; sc = 0.8 + b * 1.1; }
        // (on an island of standing rocks a tree that would grow into one, or reach into a canyon's open air, is a bush there, or nothing)
        if (kind >= 0) {
            const high = PLANTS[PLANT_NAMES[kind]].top * sc;
            if ((C.rockAt !== null && C.rockAt(x, z, Math.min(ROCK_ROOM, 0.5 * high))) || !clearOfLanes(C, x, z, h, high)) { kind = SR; sc = 1.1 + b * 1.5; if (!clearOfLanes(C, x, z, h, PLANTS[PLANT_NAMES[kind]].top * sc)) continue; }
        }
        if (kind < 0 || held(x, z, 1.6) || (C.D.trails && (C.D.trails.length || C.D.fire) && trodden(C, x, z) > 0.25)) continue;
        if (!clearOfStrips(C, x, z, h + PLANTS[PLANT_NAMES[kind]].top * sc)) continue;
        if (PLANTS[PLANT_NAMES[kind]].top * sc > 4 && inVista(C.D, x, z)) continue;
        // on a slope the trunk's downhill side must reach the ground
        list.push([kind, x, h - (1 - up) * 2.2 * sc, z, sc, yaw, keep, tint, (u01(hash2(I, J, S + 8)) - 0.5) * 0.09, (u01(hash2(I, J, S + 9)) - 0.5) * 0.09]);
    }
    // the open plains: thickets a tree or two high here and there, and lone trees between them, but none where the herds
    // stand (their own streams of chance, after all the rest: no tree that was there before has moved)
    for (const g of W.plains || []) {
        if (x0 > g[0] + g[2] || x0 + size < g[0] - g[2] || z0 > g[1] + g[2] || z0 + size < g[1] - g[2]) continue;
        for (let J = Math.floor(z0 / PLAIN_STEP); J * PLAIN_STEP < z0 + size; J++) for (let I = Math.floor(x0 / PLAIN_STEP); I * PLAIN_STEP < x0 + size; I++) {
            const x = (I + u01(hash2(I, J, S + 40))) * PLAIN_STEP, z = (J + u01(hash2(I, J, S + 41))) * PLAIN_STEP;
            if (x < x0 || x >= x0 + size || z < z0 || z >= z0 + size || hypot(x - g[0], z - g[1]) > g[2]) continue;
            if (W.plains.some(q => q !== g && W.plains.indexOf(q) < W.plains.indexOf(g) && hypot(x - q[0], z - q[1]) <= q[2])) continue;
            const thick = smooth(0.1, 0.34, gnoise(x / 74, z / 74, S + 42) + 0.4 * gnoise(x / 21, z / 21, S + 43)) * clumpAt(S, x, z), r = u01(hash2(I, J, S + 44)), lone = grouped(S, x, z) && r > 0.72;
            if (!lone && r > 0.72 * thick) continue;
            const h = at(x, z), up = ny(x, z), wl = C.water(x, z);
            if (h < 2.5 || up < 0.8 || (wl !== null && Math.min(h, C.ground(x, z)) < wl + 0.2) || woodsAt(C, x, z, h, up) > 0.05 || onStrip(C, x, z) || (D.trails && trodden(C, x, z) > 0.05)) continue;
            const a = u01(hash2(I, J, S + 45)), b = u01(hash2(I, J, S + 46)), herd = Object.values(D.haunts || {}).some(q => hypot(x - q.at[0], z - q.at[1]) < q.r);
            if ((herd && (lone || a > 0.3)) || held(x, z, 1.6)) continue;
            if (lone && inVista(C.D, x, z)) continue;   // (no lone tree between the way and a herd)
            const kind = lone ? (a < SS.lone[SS.lone.length - 1][1] ? pickOf(SS.lone, a) : palm[b * 4 | 0]) : SR, sc = lone ? 0.9 + b * 0.7 : herd ? 0.35 + b * 0.3 : (0.45 + b * 0.85) * (0.7 + 0.5 * thick);
            if (!clearOfStrips(C, x, z, h + PLANTS[PLANT_NAMES[kind]].top * sc)) continue;
            list.push([kind, x, h - (1 - up) * 2.2 * sc, z, sc, u01(hash2(I, J, S + 47)) * TAU, lone ? 0.02 : u01(hash2(I, J, S + 48)), u01(hash2(I, J, S + 49)), 0, 0]);
        }
    }
    // the open hills: bushes standing together in the damp places and at the foot of the rock, few on the dry ribs
    if (D.look) for (let J = Math.floor(z0 / HILL_STEP); J * HILL_STEP < z0 + size; J++) for (let I = Math.floor(x0 / HILL_STEP); I * HILL_STEP < x0 + size; I++) {
        const x = (I + u01(hash2(I, J, S + 60))) * HILL_STEP, z = (J + u01(hash2(I, J, S + 61))) * HILL_STEP, r = u01(hash2(I, J, S + 62));
        if (r > 0.5 || x < x0 || x >= x0 + size || z < z0 || z >= z0 + size) continue;
        const up = ny(x, z); if (up > 0.975 || up < 0.6) continue;
        const h = at(x, z), l = C.land.at(x, z, LA); if (D.ice || h < 6 || l.rock > 0.42 || (D.fire && (l.stone > 0.3 || h > 560))) continue;
        const thick = smooth(0.02, 0.42, gnoise(x / 62, z / 62, S + 63) + 0.4 * gnoise(x / 24, z / 24, S + 64) + 0.9 * (0.5 - l.dry) + 0.35 * smooth(0.05, 0.3, l.rock) - 0.3 * l.scree);
        if (r > 0.5 * thick * (up > 0.9 ? clumpAt(S, x, z) : 1) || woodsAt(C, x, z, h, up) > 0.3 || onStrip(C, x, z) || (D.trails && trodden(C, x, z) > 0.05) || C.water(x, z) !== null || held(x, z, 1.6)) continue;
        const a = u01(hash2(I, J, S + 65)), b = u01(hash2(I, J, S + 66)), kind = a < 0.94 || up > 0.85 ? SR : SF, sc = (0.4 + b * b * 1.2) * (0.7 + 0.4 * thick);
        if (!clearOfStrips(C, x, z, h + PLANTS[PLANT_NAMES[kind]].top * sc) || !clearOfLanes(C, x, z, h, PLANTS[PLANT_NAMES[kind]].top * sc)) continue;
        list.push([kind, x, h - (1 - up) * 2.2 * sc, z, sc, u01(hash2(I, J, S + 67)) * TAU, u01(hash2(I, J, S + 68)), u01(hash2(I, J, S + 69)), 0, 0]);
    }
    // a dry table of umbrella trees, each at a polite distance from the next (W.stand; the headset game has trees of its own for it); in the
    // gorges and under the walls low bushes instead
    if (W.stand === "umbrella") for (let J = Math.floor(z0 / UMBRELLA); J * UMBRELLA < z0 + size; J++) for (let I = Math.floor(x0 / UMBRELLA); I * UMBRELLA < x0 + size; I++) {
        const x = (I + 1.3 * u01(hash2(I, J, S + 80)) - 0.15) * UMBRELLA, z = (J + 1.3 * u01(hash2(I, J, S + 81)) - 0.15) * UMBRELLA; if (x < x0 || x >= x0 + size || z < z0 || z >= z0 + size) continue;
        const h = at(x, z), up = ny(x, z), a = u01(hash2(I, J, S + 82)), b = u01(hash2(I, J, S + 83)), c = u01(hash2(I, J, S + 88));
        if (h < 5 || up < 0.7 || C.water(x, z) !== null || onStrip(C, x, z) || held(x, z, 3)) continue;
        if ((W.clear || []).some(q => hypot(x - q[0], z - q[1]) < q[2])) continue;
        // On the table: groves, thick and each of one kind, and open grass between with a tree by itself here and there. In the Cut: a ribbon
        // of dark green and palms along the water, hanging gardens on the ledges, little else
        let kind = -1, sc = 1, near = 1e9;
        if (h < 150) for (const q of C.rivers) { const B = q.P.box; if (x < B[0] - 120 || x > B[2] + 120 || z < B[1] - 120 || z > B[3] + 120) continue; const p = C.riverAt(q, x, z); near = Math.min(near, p.d - p.w); }
        const grove = smooth(0.17, 0.34, gnoise(x / 470, z / 470, S + 84) + 0.35 * gnoise(x / 130, z / 130, S + 85)), sort = gnoise(x / 820, z / 820, S + 89);
        if (near < 75) { if (up > 0.82 && a < 0.62 * smooth(75, 10, near) && near > 5) { kind = b < 0.45 ? palm[c * 4 | 0] : b < 0.7 ? RF : SR; sc = kind === RF ? 0.7 + c * 0.6 : 0.8 + c * 0.7; } }
        else if (h < 232) { if (up > 0.86 && a < 0.16 + 0.55 * smooth(0, 0.3, gnoise(x / 110, z / 110, S + 90))) { kind = b < 0.72 ? SR : b < 0.93 ? palm[c * 4 | 0] : RF; sc = kind === RF ? 0.55 + c * 0.4 : 0.7 + c * 0.9; } }
        else if (up > 0.9) {
            if (a < grove * 0.9) { kind = sort > 0.14 ? (b < 0.8 ? RF : SR) : sort < -0.14 ? (b < 0.6 ? SF : SR) : UM; sc = kind === UM ? 0.75 + 0.6 * c * c : kind === SF ? 1.6 + c * 1.6 : kind === SR ? 0.8 + c : 0.7 + c * 0.5; }
            else if (grouped(S, x, z) && a > 0.55) { kind = UM; sc = 1 + 0.8 * c; }
            else if (a > 0.94 && clumpAt(S, x, z) > 0.5) { kind = SR; sc = 0.5 + c * 0.6; }
        }
        if (kind < 0 || !clearOfStrips(C, x, z, h + PLANTS[PLANT_NAMES[kind]].top * sc)) continue;
        list.push([kind, x, h - (1 - up) * 2, z, sc, u01(hash2(I, J, S + 85)) * TAU, u01(hash2(I, J, S + 86)), u01(hash2(I, J, S + 87)), 0, 0]);
    }
    // the elders: trees by themselves, never thinned out
    for (const e of W.elders || []) if (e[0] >= x0 && e[0] < x0 + size && e[1] >= z0 && e[1] < z0 + size) list.push([W.stand === "umbrella" ? UM : RF, e[0], at(e[0], e[1]) - 1, e[1], e[2], 1, 0, 0.5, 0, 0]);
    // a tree through a roof
    for (const P of seen) { const t = sightTree(P); if (t && t.x >= x0 && t.x < x0 + size && t.z >= z0 && t.z < z0 + size) list.push([KI(t.model), t.x, C.ground(t.x, t.z) - 0.2, t.z, t.s, 1, 0, 0.5, 0, 0]); }
    list.sort((p, q) => p[6] - q[6]);
    const N = list.length, col = (k, T) => T.from(list, p => p[k]);
    const out = { n: N, kind: col(0, Uint8Array), x: col(1, Float32Array), y: col(2, Float32Array), z: col(3, Float32Array), s: col(4, Float32Array), yaw: col(5, Float32Array), keep: col(6, Float32Array), tint: col(7, Float32Array), lx: col(8, Float32Array), lz: col(9, Float32Array) };
    if (under) {
        const U = [], pick = [["bush_berry", 0.42], ["log_fallen", 0.62], ["stump", 0.72], ["bush_rose", 0.84], ["stones_scatter", 1]].map(([k, v]) => [UI(k), v, KINDS[UI(k)].scale]);
        if (!D.ice) for (let J = Math.floor(z0 / UNDER_STEP); J * UNDER_STEP < z0 + size; J++) for (let I = Math.floor(x0 / UNDER_STEP); I * UNDER_STEP < x0 + size; I++) {
            const x = (I + u01(hash2(I, J, S + 20))) * UNDER_STEP, z = (J + u01(hash2(I, J, S + 21))) * UNDER_STEP;
            if (x < x0 || x >= x0 + size || z < z0 || z >= z0 + size) continue;
            const h = at(x, z), up = ny(x, z);
            if (up < 0.8 || h < 2.5) continue;
            const wl = C.water(x, z); if ((wl !== null && h < wl + 0.2) || held(x, z, 0.7)) continue;
            const d = woodsAt(C, x, z, h, up);
            if (u01(hash2(I, J, S + 22)) > 0.05 * (d > 0 ? 1 : 0) + 0.34 * d) continue;
            const a = u01(hash2(I, J, S + 23)), k = pick.find(p => a < p[1]), sc = k[2][0] + u01(hash2(I, J, S + 24)) * (k[2][1] - k[2][0]);
            U.push([k[0], x, h, z, sc * 1.25, u01(hash2(I, J, S + 25)) * TAU, Math.floor(u01(hash2(I, J, S + 26)) * 256)]);
        }
        // fallen rock: thick on the scree, thinning out over the grass below it, now and then one alone on a hill
        if (D.look) for (let J = Math.floor(z0 / ROCK_STEP); J * ROCK_STEP < z0 + size; J++) for (let I = Math.floor(x0 / ROCK_STEP); I * ROCK_STEP < x0 + size; I++) {
            const x = (I + u01(hash2(I, J, S + 70))) * ROCK_STEP, z = (J + u01(hash2(I, J, S + 71))) * ROCK_STEP, r = u01(hash2(I, J, S + 72));
            if (r > 0.6 || x < x0 || x >= x0 + size || z < z0 || z >= z0 + size) continue;
            const h = at(x, z), up = ny(x, z); if (h < 2 || up < 0.62 || held(x, z, 1.6)) continue;
            const l = C.land.at(x, z, LA), here = l.scree, bare = l.rock, stone = l.stone; if (bare > 0.7 || (D.ice && stone > 0.02)) continue;
            // (up the slope: what may have rolled down to here)
            const gx = (at(x + 5, z) - at(x - 5, z)) / 10, gz = (at(x, z + 5) - at(x, z - 5)) / 10, g = hypot(gx, gz); let above = 0;
            if (g > 0.03) for (let q = 1; q < 4; q++) { const o = C.land.at(x + gx / g * 22 * q, z + gz / g * 22 * q, LA); above = Math.max(above, o.scree * (1 - 0.25 * q)); }
            if (r > 0.42 * smooth(0.25, 0.7, here) + 0.2 * smooth(0.2, 0.6, above) + 0.012 * smooth(0.985, 0.95, up)) continue;
            if (onStrip(C, x, z) || (D.trails && trodden(C, x, z) > 0.05) || C.water(x, z) !== null || Object.values(D.haunts || {}).some(q => hypot(x - q.at[0], z - q.at[1]) < q.r)) continue;
            const a = u01(hash2(I, J, S + 73)), b = u01(hash2(I, J, S + 74)), big = b * b * b, sc = 0.35 + 0.5 * a + 2.1 * big;
            U.push([UI(b < 0.3 ? "stones_scatter" : stone > 0.5 ? "boulder_granite_a" : "boulder_granite_b"), x, h - (b < 0.3 ? 0.16 : 0.5) * sc - (1 - up) * 1.1 * sc, z, sc, u01(hash2(I, J, S + 75)) * TAU, Math.floor(u01(hash2(I, J, S + 76)) * 256)]);
            // a big one has broken: two pieces of it beside it
            if (b >= 0.3 && sc > 0.8) for (let p = 0; p < 2; p++) {
                const u = k => u01(hash2(I, J, S + k)), an = u(77 + 3 * p), far = (1.8 + 1.4 * u(78 + 3 * p)) * sc, ps = (0.16 + 0.2 * u(79 + 3 * p)) * sc, tx = (an < 0.5 ? 4 * an - 1 : 3 - 4 * an) * far, tz = (u(83 + p) < 0.5 ? -1 : 1) * (1 - Math.abs(tx) / far) * far, px = x + tx, pz = z + tz;
                if (px < x0 || px >= x0 + size || pz < z0 || pz >= z0 + size || onStrip(C, px, pz) || held(px, pz, 0.7)) continue;
                U.push([UI("boulder_granite_a"), px, at(px, pz) - 0.35 * ps, pz, ps, u(85 + p) * TAU, Math.floor(u(76) * 256)]);
            }
        }
        // (the island's own, placed by hand: a fallen giant in a glade, a bush on a ledge; data logs)
        for (const [model, x, z, sc, yaw] of D.logs || []) if (x >= x0 && x < x0 + size && z >= z0 && z < z0 + size) U.push([UI(model), x, C.ground(x, z) - 0.1, z, sc, yaw, 128]);
        const c = (k, T) => T.from(U, p => p[k]);
        out.under = { kind: c(0, Uint8Array), x: c(1, Float32Array), y: c(2, Float32Array), z: c(3, Float32Array), s: c(4, Float32Array), yaw: c(5, Float32Array), tint: c(6, Uint8Array) };
    }
    return out;
}

// ---------- solid rock ----------
// A skin round the solids of one group (surface nets over the distance to them, the chains melted together where they
// meet, roughened by noise): positions, normals, indices. cell: how fine (m).
export function buildSolid(key, i, cell) {
    const { D, solids, made3d } = epicIsle(key), G = solids[i].parts, rough = made3d[i].rough ?? 1, B = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];
    for (const g of G) for (const p of g.chain) for (let c = 0; c < 3; c++) { B[c] = Math.min(B[c], p[c] - p[3] - 5); B[c + 3] = Math.max(B[c + 3], p[c] + p[3] + 5); }
    const S = D.seed + 811 + i * 7, big = Math.max(...G.map(g => g.chain[0][3])), K = made3d[i].melt ?? (big < 4 ? 0.5 : 7 + 0.35 * big * (rough < 1 ? 1 : 0.3)), nx = Math.ceil((B[3] - B[0]) / cell) + 1, nyy = Math.ceil((B[4] - B[1]) / cell) + 1, nz = Math.ceil((B[5] - B[2]) / cell) + 1;
    const f = (x, y, z) => {
        let d = 1e9;
        for (const g of G) { const e = solidDist([g], x, y, z), h = clamp(0.5 + 0.5 * (e - d) / K, 0, 1); d = e + (d - e) * h - K * h * (1 - h); }
        // beds and blocks
        return d + rough * (2.2 * gnoise(x / 11 + y / 23, z / 11 - y / 19, S) + 1.1 * gnoise((x + z) / 30, y / 4.2, S + 1) + 0.8 * gnoise(x / 4.3, (z + y) / 4.3, S + 2) + 0.6);
    };
    const V = new Float32Array(nx * nyy * nz), id = (a, b, c) => (c * nyy + b) * nx + a;
    for (let c = 0; c < nz; c++) for (let b = 0; b < nyy; b++) for (let a = 0; a < nx; a++) V[id(a, b, c)] = f(B[0] + a * cell, B[1] + b * cell, B[2] + c * cell);
    const pos = [], nrm = [], idx = [], at = new Int32Array(nx * nyy * nz).fill(-1);
    for (let c = 0; c + 1 < nz; c++) for (let b = 0; b + 1 < nyy; b++) for (let a = 0; a + 1 < nx; a++) {
        let sx = 0, sy = 0, sz = 0, k = 0;
        for (let e = 0; e < 12; e++) {
            const ax = e >> 2, p = e & 1, q = (e >> 1) & 1, o = ax === 0 ? [0, p, q] : ax === 1 ? [p, 0, q] : [p, q, 0], o2 = o.slice(); o2[ax] = 1;
            const v0 = V[id(a + o[0], b + o[1], c + o[2])], v1 = V[id(a + o2[0], b + o2[1], c + o2[2])];
            if (v0 < 0 === v1 < 0) continue;
            const t = v0 / (v0 - v1); sx += o[0] + (ax === 0 ? t : 0); sy += o[1] + (ax === 1 ? t : 0); sz += o[2] + (ax === 2 ? t : 0); k++;
        }
        if (!k) continue;
        const x = B[0] + (a + sx / k) * cell, y = B[1] + (b + sy / k) * cell, z = B[2] + (c + sz / k) * cell, h = cell * 0.5;
        let gx = f(x + h, y, z) - f(x - h, y, z), gy = f(x, y + h, z) - f(x, y - h, z), gz = f(x, y, z + h) - f(x, y, z - h); const l = Math.sqrt(gx * gx + gy * gy + gz * gz) || 1;
        at[id(a, b, c)] = pos.length / 3; pos.push(x, y, z); nrm.push(gx / l, gy / l, gz / l);
    }
    const quad = (p, q, r, t, flip) => { if (p < 0 || q < 0 || r < 0 || t < 0) return; if (flip) idx.push(p, r, q, q, r, t); else idx.push(p, q, r, q, t, r); };
    for (let c = 1; c + 1 < nz; c++) for (let b = 1; b + 1 < nyy; b++) for (let a = 1; a + 1 < nx; a++) {
        const v = V[id(a, b, c)] < 0;
        if (v !== V[id(a + 1, b, c)] < 0) quad(at[id(a, b - 1, c - 1)], at[id(a, b, c - 1)], at[id(a, b - 1, c)], at[id(a, b, c)], !v);
        if (v !== V[id(a, b + 1, c)] < 0) quad(at[id(a - 1, b, c - 1)], at[id(a, b, c - 1)], at[id(a - 1, b, c)], at[id(a, b, c)], v);
        if (v !== V[id(a, b, c + 1)] < 0) quad(at[id(a - 1, b - 1, c)], at[id(a, b - 1, c)], at[id(a - 1, b, c)], at[id(a, b, c)], !v);
    }
    return { pos: Float32Array.from(pos), nrm: Float32Array.from(nrm), idx: Uint32Array.from(idx) };
}

// one job by name, for the worker and the main thread alike; state keeps the relief map's heights between jobs
export function runJob(m, state) {
    switch (m.what) {
        case "tile": return buildTile(m.key, m.x0, m.z0, m.size, m.n);
        case "relief": return reliefPicture(m.key, m.N, m.j0, m.j1);
        case "land": return { out: epicIsle(m.key).C.land.rows(m.j0, m.j1) };
        case "woods": return buildWoods(m.key, m.x0, m.z0, m.size, m.under);
        case "solid": return buildSolid(m.key, m.i, m.cell);
        case "caverock": return buildCaveRock(m.key, m.x0, m.z0);
        case "cavefloor": return buildCaveFloor(m.key, m.x0, m.z0) || { idx: new Uint32Array(0) };
        case "needles": { const { D, needles } = epicIsle(m.key); return needleMesh(needles.list.filter(r => r.x >= m.x0 && r.x < m.x0 + m.size && r.z >= m.z0 && r.z < m.z0 + m.size), D.seed, m.fine); }
        case "water": { const I = epicIsle(m.key); return m.kind === "fall" ? fallShape(I, I.D.falls[m.i], m.sheets, m.mist) : m.kind === "lake" ? lakeShape(I, I.C.lakes[m.i]) : riverShape(I, I.C.rivers[m.i]); }
        case "heights": state[m.key] = m.H; return {};
        case "light": return { out: buildLight(state[m.key], m.N, m.size, m.M, m.sun[0], m.sun[1], m.sun[2], m.sky) };
        default: throw new Error("unknown job " + m.what);
    }
}
export function buffersOf(r) { const out = []; for (const v of Object.values(r)) { if (v && v.buffer) out.push(v.buffer); else if (v && typeof v === "object") out.push(...buffersOf(v)); } return out; }
