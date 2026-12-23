// ---------- the generated world's settlements and airstrips ----------
// docs/ARCHITECTURE.md ("Settlements and airfields"). Where people live on the generated land, and the strip each
// settlement flies from, worked out tile by tile (terrain tiles, level 9, about 8 km) from the rules in
// src/data/settlements.js. Pure and deterministic (dmath only, no three.js, no DOM): the tile workers (world/
// tilegen.js) level the ground under a strip with it, the main thread (world/fields.js, the physics through world/
// height.js) reads the same records, so the ground the wheels touch, the tile drawn and the strip drawn agree.
//
// Three layers, each kept once worked out:
//   spots(cell)  the cell's candidate spots on the raw ground (before any strip is levelled), each scored for living
//                at: flat, low, near fresh water or the coast, in a kind climate, where the region is busy
//   site(cell)   the cell's settlement, or null: its best spot if no neighbour within SPACING scores higher, its tier
//                from how it ranks round about, its strip (heading, length, surface, levelled height and slope, the
//                prevailing wind), its name and its houses
//   padAt(site, p, raw)   the ground at unit vector p with the strip's ground levelled: the strip's plane within its
//                pad, blending into the raw ground over STRIP.blend
// A site's record is plain data (numbers, strings, arrays), the same in a worker as on the main thread, so it can be
// passed between them (put()). Everything about the strip is in its own flat frame (planet.js localFrame at its
// centre): x east, z south; the strip runs along (dx, dz), the apron and the houses on its +across side.
import { CELLS, GATEWAY, HARD, HOUSES, LAYOUT, NAMES, SPACING, STRIP, SUIT, TIERS, WIND } from "../data/settlements.js";
import { FAMILIES } from "../data/biomes.js";
import { RADIUS, localFrame, tileToUnit, unitToTile } from "./planet.js";
import { GEN_LEVEL, genPlaceId, genStripId } from "./ids.js";
import { rawHeightXYZ } from "./height.js";
import { biomeAt, slowClimate } from "./biome.js";
import { basins } from "./drainage.js";
import { clamp, datan2, dcos, dsin, fbm3, hash3, hypot, mix32, smooth, u01 } from "./dmath.js";
import { latOf, windAt } from "./climate.js";

const L = GEN_LEVEL, NL = 1 << L, KD = RADIUS / (SUIT.density.wavelength * 1000), DOPT = { octaves: SUIT.density.octaves, seed: SUIT.density.seed };
export const cellKey = (face, x, y) => (face * NL + y) * NL + x;
// the cell (level-9 tile) holding unit vector p
export function cellOf(p) { const t = unitToTile(p, L).tile; return t; }
const hashOf = (face, x, y, k = 0) => hash3(x, y, face * 16 + k, CELLS.seed);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
// the distance (m) between two unit vectors along the ground (the chord, near enough at these scales)
const metres = (a, b) => RADIUS * hypot(hypot(a[0] - b[0], a[1] - b[1]), a[2] - b[2]);

// ---------- layer A: a cell's candidate spots ----------
const A = new Map(), BIO = {}, SLOW = {};
let BAS = null;
function water(p) {
    if (!BAS) BAS = basins();
    const g = BAS.grid, i = g.cellAt(p[0], p[1], p[2]);
    return { river: BAS.flow[i] >= SUIT.water.riverFlow, lake: BAS.lake[i] >= 0 };
}
export function spots(face, x, y) {
    const key = cellKey(face, x, y);
    let s = A.get(key);
    if (s) return s;
    if (A.size > 60000) A.clear();
    const n = CELLS.spots, m = CELLS.margin, list = [], T = { face, level: L, x, y };
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
        const hs = hashOf(face, x, y, j * n + i + 1), jx = u01(hs), jy = u01(mix32(hs ^ 0x9e3779b9));
        const fx = m + (i + 0.15 + 0.7 * jx) / n * (1 - 2 * m), fy = m + (j + 0.15 + 0.7 * jy) / n * (1 - 2 * m);
        const p = tileToUnit(T, fx, fy), h = rawHeightXYZ(p[0], p[1], p[2]);
        if (h < SUIT.low || h > SUIT.high[1]) continue;
        const F = localFrame(p), e = CELLS.probe, hAt = (ax, az) => { const q = F.toUnit(ax, az); return rawHeightXYZ(q[0], q[1], q[2]); };
        const slope = Math.max(Math.abs(hAt(e, 0) - hAt(-e, 0)), Math.abs(hAt(0, e) - hAt(0, -e))) / (2 * e);
        if (slope > SUIT.flat[1]) continue;
        // the sea within the ring: a few points round it
        let coast = false;
        for (const r of CELLS.coast) { for (let k = 0; k < 6 && !coast; k++) { const a = k * 1.0471975511965976 + (r === CELLS.coast[0] ? 0 : 0.5235987755982988); if (hAt(dsin(a) * r, dcos(a) * r) < 0) coast = true; } if (coast) break; }
        const w = water(p), b = biomeAt(p[0], p[1], p[2], h, slope, BIO, slowClimate(p[0], p[1], p[2], SLOW));
        let fam = 0;
        for (let f = 0; f < 4; f++) fam += b.w[f] * SUIT.family[FAMILIES[f]];
        const flat = slope <= SUIT.flat[0] ? 1 : 1 - (slope - SUIT.flat[0]) / (SUIT.flat[1] - SUIT.flat[0]);
        const high = 1 - smooth(SUIT.high[0], SUIT.high[1], h);
        const D = SUIT.density, dens = 1 - D.share + D.share * clamp(0.5 + 2.5 * fbm3(p[0] * KD, p[1] * KD, p[2] * KD, DOPT), 0, 1);
        const wet = (w.river ? SUIT.water.river : 0) + (w.lake ? SUIT.water.lake : 0) + (coast ? SUIT.water.coast : 0);
        const score = flat * high * (0.7 + wet) * fam * dens * (1 - 0.5 * b.snow) * (1 - 0.6 * b.tundra);
        if (score < SUIT.min) continue;
        list.push({ fx, fy, u: p, h, slope, coast, river: w.river, lake: w.lake, w: Array.from(b.w), tundra: b.tundra, score });
    }
    // the best first (ties by place in the cell, so the order is fixed)
    list.sort((a, b) => b.score - a.score || a.fy - b.fy || a.fx - b.fx);
    s = { key, list, top: list.length ? list[0].score : 0 };
    A.set(key, s);
    return s;
}
// the cells round one, out to r cells, on the same face (a cell on a face's edge has fewer neighbours)
function around(face, x, y, r, fn) {
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        if (!dx && !dy) continue;
        const X = x + dx, Y = y + dy;
        if (X < 0 || Y < 0 || X >= NL || Y >= NL) continue;
        if (fn(X, Y) === false) return false;
    }
    return true;
}
// a spot beats another: the higher score, or on a tie the lower cell key (so two equal neighbours never both stay)
const beats = (sa, ka, sb, kb) => sa > sb || (sa === sb && ka < kb);

// ---------- layer B: a cell's settlement ----------
const B = new Map();
// the settlement in cell (face, x, y), or null; worked out if it isn't known yet (on the main thread the tile workers
// usually have: put())
export function site(face, x, y) {
    const key = cellKey(face, x, y);
    let s = B.get(key);
    if (s !== undefined) return s;
    s = makeSite(face, x, y);
    if (B.size > 20000) B.clear();
    B.set(key, s);
    return s;
}
// the settlement if known, else undefined (nothing is worked out)
export const known = (face, x, y) => B.get(cellKey(face, x, y));
export const knownKey = k => B.get(k);
// records worked out elsewhere (a worker): [[key, site or null], ...]
export function put(list) { for (const [k, s] of list) B.set(k, s); }
export const siteAt = p => { const t = cellOf(p); return site(t.face, t.x, t.y); };
export const siteOfId = (face, x, y) => site(face, x, y);

function makeSite(face, x, y) {
    const S = spots(face, x, y);
    if (!S.list.length) return null;
    const best = S.list[0];
    // a neighbour's best spot within SPACING that beats this one takes the place
    const lose = !around(face, x, y, 1, (X, Y) => { const o = spots(face, X, Y); if (!o.list.length) return; const b = o.list[0]; if (beats(b.score, o.key, best.score, S.key) && metres(b.u, best.u) < SPACING * 1000) return false; });
    if (lose) return null;
    // the tier: the best round about is a town, the best of a wider round a hub (a port on the coast)
    let tier;
    const top = r => around(face, x, y, r, (X, Y) => { const o = spots(face, X, Y); if (o.list.length && beats(o.top, o.key, best.score, S.key)) return false; });
    const fam = best.w.indexOf(Math.max(...best.w)), family = FAMILIES[fam];
    if (best.score >= TIERS.hub.minScore && top(2)) tier = best.coast ? "port" : "hub";
    else if (best.score >= TIERS.town.minScore && top(1)) tier = "town";
    else if (best.coast) tier = "fishing";
    else if (best.h > HARD.high || best.w[2] >= HARD.family || best.w[3] >= HARD.family || best.tundra > 0.5) tier = "outpost";
    else if (best.river || best.lake || best.score >= TIERS.village.minScore) tier = "village";
    else tier = "homestead";
    // the strip: at the best spot that has room for one
    const T = TIERS[tier], hs = hashOf(face, x, y, 99);
    const len = Math.round(T.strip.len[0] + (T.strip.len[1] - T.strip.len[0]) * u01(hs));
    const surf = T.surfaces[family] || "grass";
    for (const sp of S.list.slice(0, 3)) {
        const rw = fitStrip(face, x, y, sp, len, T.strip.hw, surf);
        if (!rw) continue;
        const r = u01(mix32(hs ^ 0x51ed270b)), r2 = u01(mix32(hs ^ 0x2545f491));
        const N = NAMES[family], name = N.a[Math.floor(r * N.a.length)] + N.b[Math.floor(r2 * N.b.length)];
        const houses = T.houses[0] + Math.floor(u01(mix32(hs + 0x6a09e667)) * (T.houses[1] - T.houses[0] + 1));
        return {
            key: S.key, face, x, y, id: genPlaceId(face, x, y), strip: genStripId(face, x, y), name, tier, family, w: sp.w,
            score: Math.round(sp.score * 1000) / 1000, coast: sp.coast, river: sp.river, lake: sp.lake, u: rw.u, rw: rw.rw,
            houses, seed: hs, R: Math.round(len / 2 + 250),
        };
    }
    return null;
}

// ---------- the strip ----------
// The strip at spot sp: along the heading that needs the least levelling (and the least crosswind), its ground the
// raw ground's best fit along it; null if every heading needs more than STRIP.maxCut, runs into the sea, has high
// ground in its approaches, or would reach out of the cell
function fitStrip(face, x, y, sp, len, hw, surf) {
    const F = localFrame(sp.u), P = STRIP, n = P.samples, pad = P.pad;
    const hAt = (ax, az) => { const q = F.toUnit(ax, az); return rawHeightXYZ(q[0], q[1], q[2]); };
    // the prevailing wind there: the climate's (blowing towards east, north), as the game's wind (from, spd)
    const wv = windAt(latOf(sp.u[0], sp.u[1], sp.u[2])), wl = hypot(wv[0], wv[1]) || 1;
    const spd = clamp(wl * WIND.share, WIND.min, WIND.max), from = datan2(-wv[0], -wv[1]);
    const wx = -dsin(from) * spd, wz = dcos(from) * spd;
    const lines = [-(hw + 20), 0, hw + 40, hw + 90], paved = surf === "paved";
    let best = null;
    for (let deg = 0; deg < 180; deg += P.step) {
        const a = deg * Math.PI / 180, dx = dsin(a), dz = dcos(a);
        // the raw ground along the strip and the lines beside it
        let sa = 0, sh = 0, saa = 0, sah = 0, k = 0, sea = false;
        const pts = [];
        for (const c of lines) for (let i = 0; i < n; i++) {
            const al = (i / (n - 1) - 0.5) * (len + 2 * pad.ends), X = al * dx + c * dz, Z = al * dz - c * dx, h = hAt(X, Z);
            if (h < 0.5) sea = true;
            pts.push(al, h); sa += al; sh += h; saa += al * al; sah += al * h; k++;
        }
        if (sea) continue;
        let slope = (k * sah - sa * sh) / (k * saa - sa * sa);
        slope = paved ? 0 : clamp(slope, -P.maxSlope, P.maxSlope);
        let elev = (sh - slope * sa) / k;
        let cut = 0;
        for (let i = 0; i < pts.length; i += 2) cut = Math.max(cut, Math.abs(pts[i + 1] - (elev + slope * pts[i])));
        if (cut > P.maxCut) continue;
        elev = Math.max(elev, P.minElev);
        // the approaches: no ground above a 6% climb from either end, out to STRIP.approach
        let blocked = false;
        for (const e of [-1, 1]) for (let d = 100; d <= P.approach && !blocked; d += 125) {
            const al = e * (len / 2 + d), end = elev + slope * e * len / 2;
            if (hAt(al * dx, al * dz) > end + 0.06 * d + 8) blocked = true;
        }
        if (blocked) continue;
        const cross = Math.abs(wx * dz - wz * dx), cost = cut + cross * P.wind;
        if (!best || cost < best.cost - 1e-9) best = { cost, cut, dx, dz, slope, elev };
    }
    if (!best) return null;
    // the levelled ground must stay in the cell (with room to blend)
    const { dx, dz } = best, A0 = len / 2 + pad.ends + P.blend, C0 = hw + pad.side + P.blend, C1 = hw + pad.apron + P.blend;
    for (const [al, c] of [[-A0, -C0], [A0, -C0], [-A0, C1], [A0, C1]]) {
        const t = unitToTile(F.toUnit(al * dx + c * dz, al * dz - c * dx), L).tile;
        if (t.face !== face || t.x !== x || t.y !== y) return null;
    }
    // the strip's numbers, rounded so a record reads the same wherever it is printed
    const r3 = v => Math.round(v * 1000) / 1000;
    return { u: sp.u, rw: { len, hw, surf, elev: r3(best.elev), slope: Math.abs(best.slope) < 0.004 ? 0 : Math.round(best.slope * 1000) / 1000, dx: best.dx, dz: best.dz, cut: r3(best.cut), wind: { from, spd: r3(spd) } } };
}

// ---------- the levelled ground ----------
// a site's flat frame (made once, not part of the record)
const FR = new WeakMap();
export function frameOf(s) { let F = FR.get(s); if (!F) { F = localFrame(s.u); FR.set(s, F); } return F; }
// where unit vector p is on the strip: along it from its middle, and across it (+ towards the apron)
export function onStrip(s, p) {
    const q = frameOf(s).fromUnit(p), rw = s.rw;
    return [q.x * rw.dx + q.z * rw.dz, q.x * rw.dz - q.z * rw.dx];
}
// the ground at p with the strip's levelled: the strip's plane on its pad, blending into raw over STRIP.blend
export function padAt(s, p, raw) {
    const rw = s.rw, P = STRIP.pad, [a, c] = onStrip(s, p);
    const A0 = rw.len / 2 + P.ends, ca = c < -(rw.hw + P.side) ? -(rw.hw + P.side) - c : c > rw.hw + P.apron ? c - (rw.hw + P.apron) : 0;
    const aa = a < -A0 ? -A0 - a : a > A0 ? a - A0 : 0;
    if (aa >= STRIP.blend || ca >= STRIP.blend) return raw;
    const d = aa && ca ? hypot(aa, ca) : aa + ca;
    if (d >= STRIP.blend) return raw;
    const plane = rw.elev + rw.slope * clamp(a, -rw.len / 2 - P.ends, rw.len / 2 + P.ends);
    if (d <= 0) return plane;
    return plane + (raw - plane) * smooth(0, STRIP.blend, d);
}
// whether a plant may grow at p: not on the levelled ground and its edge, nor in the approaches, nor among the houses
// (reach: how far out the approaches are kept clear, m)
export function clearAt(s, p, reach = STRIP.approach) {
    const rw = s.rw, P = STRIP, [a, c] = onStrip(s, p);
    const A0 = rw.len / 2 + P.pad.ends + P.clear;
    if (Math.abs(a) < A0 && c > -(rw.hw + P.pad.side + P.clear) && c < rw.hw + P.pad.apron + P.clear) return false;
    if (Math.abs(a) < rw.len / 2 + reach && Math.abs(c) < rw.hw * P.approachW) return false;
    const v = village(s);
    if (hypot(a - v.a, c - v.c) < v.r) return false;
    return true;
}
// the houses' middle and reach, in the strip's (along, across)
export function village(s) {
    const r = u01(mix32(s.seed ^ 0x3c6ef372)), q = u01(mix32(s.seed ^ 0x7f4a7c15));
    const c = s.rw.hw + LAYOUT.across[0] + (LAYOUT.across[1] - LAYOUT.across[0]) * r, a = LAYOUT.along[0] + (LAYOUT.along[1] - LAYOUT.along[0]) * q;
    return { a, c, r: LAYOUT.ring + Math.sqrt(s.houses) * 22 };
}
// the house models a site draws, in order (by the hash), and the extras its tier adds
export function houseModels(s) {
    const mix = HOUSES[s.family] || HOUSES.temperate, e = Object.entries(mix), tot = e.reduce((t, [, v]) => t + v, 0), out = [];
    for (let i = 0; i < s.houses; i++) {
        let r = u01(mix32(s.seed + Math.imul(i + 1, 0x27d4eb2d))) * tot;
        let m = e[e.length - 1][0];
        for (const [k, v] of e) { if (r < v) { m = k; break; } r -= v; }
        out.push(m);
    }
    return { houses: out, extras: TIERS[s.tier].extras || [], buildings: TIERS[s.tier].buildings || [] };
}

// ---------- many cells ----------
// the cells within km of unit vector p (on its face and the faces beside, as their tiles reach)
export function cellsNear(p, km) {
    const F = localFrame(p), step = 4000, r = km * 1000, seen = new Set(), out = [];
    for (let z = -r; z <= r; z += step) for (let x = -r; x <= r; x += step) {
        if (x * x + z * z > (r + step) * (r + step)) continue;
        const t = unitToTile(F.toUnit(x, z), L).tile, k = cellKey(t.face, t.x, t.y);
        if (seen.has(k)) continue;
        seen.add(k); out.push(t);
    }
    return out;
}
// every settlement within km of p, nearest first
export function sitesNear(p, km) {
    const out = [];
    for (const t of cellsNear(p, km)) { const s = site(t.face, t.x, t.y); if (s && metres(s.u, p) <= km * 1000) out.push(s); }
    out.sort((a, b) => metres(a.u, p) - metres(b.u, p) || a.key - b.key);
    return out;
}
// The gateway: the nearest town, hub or port to unit vector `home` on the bearings GATEWAY searches (a tile wide
// either side of each), or else the nearest settlement found. { site, km } or null.
export function gateway(home, north, east) {
    const G = GATEWAY, R = RADIUS / 1000;
    let best = null, any = null;
    for (let km = G.km0; km <= G.km1; km += G.every) {
        for (let deg = 0; deg < 360; deg += G.step) {
            const t = km / R, b = deg * Math.PI / 180, c = dcos(t), sn = dsin(t), sb = dsin(b), cb = dcos(b);
            const p = [0, 1, 2].map(i => home[i] * c + (sb * east[i] + cb * north[i]) * sn), T = cellOf(p);
            const s = site(T.face, T.x, T.y);
            if (!s) continue;
            const d = metres(s.u, home) / 1000;
            if (!any || d < any.km) any = { site: s, km: d };
            if (["town", "hub", "port"].includes(s.tier) && (!best || d < best.km)) best = { site: s, km: d };
        }
        if (best && km > best.km + 30) break;
    }
    return best || any;
}
export const kmBetweenUnits = (a, b) => metres(a, b) / 1000;
