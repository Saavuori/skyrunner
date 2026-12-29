import { TAU, datan2, dcos, dpow, dsin, hypot, legacyFbm as fbm, legacyNoise as noise, rng, smooth } from "./dmath.js";
import { EASY_NAMES, NAMES, STEPPING, STRIPS, TYPES, TYPES_FROM } from "../data/islands.js";
import { LEGACY_EASY, islandId, isletId, parseGen, parseHome, stripId } from "./ids.js";
import { LEVELS, homeFrame, tileKey } from "./planet.js";
import { epicById, epicH } from "./epic.js";

// ---------- islands: the home archipelago ----------
// The authored starting region of the world (docs/ARCHITECTURE.md, "World foundation"): the chain the game has always
// had, in the flat frame anchored at the home tile (world/planet.js), Home Key's centre at x = 0, z = 0. Everything
// here is deterministic maths (world/dmath.js): the same islands, to the last bit, in every browser.
// Each island has a stable ID (is.id) and so has its strip (is.rw.id): world/ids.js. Saves, jobs and missions use
// those; is.n, the island's number in the chain (LEGACY_EASY + m for easy islands), orders the chain and seeds it.
// The region's random streams are pinned to the seeds the chain has always used, so every island, strip and wind
// stays where it was: chain (place, size, strip, wind), strip (surface, slope), type, and easy (the easy islands).
// Anything new drawn for an island takes a named stream of its own instead: worldStream(is.tile, "name").
export const SEEDS = {
    chain: n => 7001 + n * 7919,
    strip: n => Math.imul(n + 1, 0x9E3779B1) ^ 0x5bd1e995,
    type: n => Math.imul(n + 7, 0x27d4eb2d) ^ 0x165667b1,
    easy: m => 5003 + m * 613,
};
// the terrain tile (world/planet.js) an island's centre is in, as "face/level/x/y": its anchor in the world
const tileOf = (x, z) => tileKey(homeFrame.tileAt(x, z, LEVELS.terrain));
const isl = [];
let chainYaw = 0.5;
export function island(k) {
    if (k >= EASY) return easyIsland(k - EASY);
    while (isl.length <= k) {
        const n = isl.length, r = rng(SEEDS.chain(n));
        const is = { n, id: islandId(n), name: NAMES[n] || "Island " + (n + 1), islets: [], x: 0, z: 0 };
        const p = isl[n - 1];
        if (p) {
            chainYaw += (r() - 0.5) * 1.3;
            const d = 2600 + (n - 1) * 1000 + r() * 400;
            is.x = p.x - dsin(chainYaw) * d; is.z = p.z - dcos(chainYaw) * d;
        }
        is.R = n === 0 ? 560 : 430 + r() * 240;
        is.hill = 50 + r() * 110; is.seed = r() * 100;
        const hd = r() * TAU, len = n === 0 ? 650 : Math.max(340, 600 - n * 22 + r() * 80);
        is.rw = { x: is.x + (r() - 0.5) * is.R * 0.2, z: is.z + (r() - 0.5) * is.R * 0.2, dx: dsin(hd), dz: dcos(hd), len, hw: 12, elev: 3 + r() * 3, id: stripId(n) };
        is.tile = tileOf(is.x, is.z);
        if (p) for (let j = 0; j < 2; j++) {
            const t = 0.35 + r() * 0.3, off = (r() - 0.5) * 1800, R = 110 + r() * 170;
            const ix = p.x + (is.x - p.x) * t + dcos(chainYaw) * off, iz = p.z + (is.z - p.z) * t - dsin(chainYaw) * off;
            const hill = 30 + r() * 90, seed = r() * 100;
            if (hypot(ix - is.x, iz - is.z) > (is.R + R) * 1.4 && hypot(ix - p.x, iz - p.z) > (p.R + R) * 1.4)
                is.islets.push({ id: isletId(n, j), x: ix, z: iz, R, hill, seed, rw: null, cut: [p.rw, is.rw], tile: tileOf(ix, iz) });
        }
        is.wind = is.wind0 = { from: r() * TAU, spd: 1.5 + r() * 3 + Math.min(3, n * 0.3) };
        // the strip's surface and slope come from their own (hashed) seed, so the islands, winds and saves stay as
        // they were. The first hops are paved and level while you learn; further out, more grass and gravel, and
        // from the fifth island some strips slope
        const r2 = rng(SEEDS.strip(n)); r2();
        const S = STRIPS, pv = r2(), unpaved = n < S.pavedUntil ? 0 : Math.min(S.unpaved.max, S.unpaved.base + n * S.unpaved.per);
        is.rw.surf = pv >= unpaved ? "paved" : pv < unpaved * S.grassShare ? "grass" : "gravel";
        const sl = r2(), up = r2() < 0.5 ? -1 : 1, mag = r2();
        is.rw.slope = n >= S.slopeFrom && sl < S.slopeChance ? up * (S.slope.min + mag * S.slope.rand) : 0;
        // a sloped strip sits high enough that its low end is still well above the sea
        is.rw.elev = Math.max(is.rw.elev, 2.5 + Math.abs(is.rw.slope) * is.rw.len / 2);
        islandType(is);
        isl.push(is);
    }
    return isl[k];
}
// island types, from the fifth island on: green tropical islands (as before), volcanic cones, rocky plateaus with
// the strip on top, and flat coral atolls with a lagoon. Each comes from its own hashed seed, so the rest of the
// island (its place, size, strip and wind) stays as it was. The types' chances and sizes are in src/data/islands.js.
export const TYPE_NAMES = Object.fromEntries(Object.entries(TYPES).map(([k, t]) => [k, t.name]));
const KINDS = Object.keys(TYPES);
function islandType(is) {
    const n = is.n, r = rng(SEEDS.type(n)); r();
    const p = r();
    is.type = n < TYPES_FROM ? KINDS[0] : KINDS.find(k => p < TYPES[k].upTo) || KINDS[KINDS.length - 1];
    const T = TYPES[is.type], rw = is.rw, px = rw.dz, pz = -rw.dx;   // across the strip
    if (T.cone) {
        // a cone beside the strip, never over it or its approaches; a crater at the top
        const side = r() < 0.5 ? -1 : 1;
        is.cone = { R: is.R * T.cone.R, h: T.cone.h + r() * T.cone.hRand };
        const off = is.cone.R + rw.hw + T.cone.clear;
        is.cone.x = rw.x + px * side * off; is.cone.z = rw.z + pz * side * off;
    } else if (T.plateau) {
        // a mesa: cliffs all round and a high, flat top with the strip on it
        is.plateau = T.plateau.h + r() * T.plateau.hRand;
        rw.len = Math.min(rw.len, is.R * T.maxLen);
        rw.slope = 0;
        rw.elev = is.plateau + 1;
    } else if (T.lagoon) {
        // low and flat: sand, palms and a shallow lagoon beside the strip
        const side = r() < 0.5 ? -1 : 1, LR = is.R * T.lagoon.R;
        is.lagoon = { R: LR, x: rw.x + px * side * (LR + rw.hw + T.lagoon.clear), z: rw.z + pz * side * (LR + rw.hw + T.lagoon.clear) };
        rw.slope = 0; rw.elev = T.elev;
    }
    if (T.hill !== undefined) is.hill *= T.hill;
}
// easy islands: a small, low companion beside every main island, 1.5 to 2.4 km off the chain, with a long, level,
// paved strip laid along its gentle prevailing wind and fair weather: short hops to practise on, and short, modest
// cargo runs. Ten of them stand instead on the ways between the big islands (src/data/islands.js STEPPING).
// They take ids from EASY up (EASY + the main island's number), so saves and the chain stay as they were.
export const EASY = LEGACY_EASY;
const easyIsl = [];
function easyIsland(m) {
    if (easyIsl[m]) return easyIsl[m];
    const base = island(m), prev = m > 0 ? island(m - 1) : null, next = island(m + 1), r = rng(SEEDS.easy(m));
    // across the chain, on alternate sides, clear of the main islands and their islets
    const along = datan2(next.x - (prev || base).x, next.z - (prev || base).z), side = m % 2 ? 1 : -1;
    const others = [prev, base, next, island(m + 2)].filter(Boolean).flatMap(o => [o, ...o.islets]);
    const R = 250 + r() * 70;
    let x = 0, z = 0;
    for (let t = 0; t < 24; t++) {
        const a = along + side * TAU / 4 + (r() - 0.5) * 1.4 + (t > 11 ? TAU / 2 : 0), d = 1500 + r() * 900;
        x = base.x + dsin(a) * d; z = base.z + dcos(a) * d;
        if (others.every(o => hypot(o.x - x, o.z - z) > (o.R + R) * 1.5)) break;
    }
    // (a stepping stone is moved once its numbers are drawn, so it is the same island, elsewhere)
    const stone = STEPPING[m];
    if (stone) [x, z] = stone;
    const w0 = base.wind0, from = w0.from + (r() - 0.5) * 0.3;
    const is = { n: EASY + m, id: islandId(EASY + m), tile: tileOf(x, z), easy: true, name: EASY_NAMES[m % EASY_NAMES.length] + (m >= EASY_NAMES.length ? " " + (1 + Math.floor(m / EASY_NAMES.length)) : ""), islets: [], x, z, R, hill: 20 + r() * 30, seed: r() * 100 };
    is.wind = is.wind0 = { from, spd: Math.min(3, w0.spd * 0.6) };
    // the strip lies along the wind, so the approach is nearly always straight into it
    is.rw = { x: x + (r() - 0.5) * 30, z: z + (r() - 0.5) * 30, dx: dsin(from), dz: dcos(from), len: 720, hw: 12, elev: 3, surf: "paved", slope: 0, id: stripId(EASY + m) };
    is.cut = stone ? [] : [prev, base, next].filter(Boolean).map(o => o.rw);   // (a stepping stone has no chain round it to stay clear of)
    return easyIsl[m] = is;
}
export function rwLocal(rw, x, z) { const px = x - rw.x, pz = z - rw.z; return [px * rw.dx + pz * rw.dz, px * rw.dz - pz * rw.dx]; }
// the runway's own height at a point: level across it, rising or falling along it with its slope
export function rwElevAt(rw, x, z) { return rw.elev + (rw.slope || 0) * rwLocal(rw, x, z)[0]; }
export function rwBlend(rw, x, z) {
    const [a, c] = rwLocal(rw, x, z);
    return smooth(0, 70, hypot(Math.max(0, Math.abs(a) - rw.len / 2 - 40), Math.max(0, Math.abs(c) - rw.hw - 45)));
}
// a valley along each approach: beyond either end of a strip, in a corridor that widens with distance, the ground
// stays under a 1.7° slope up from the strip, so a 3° approach clears it by a safe margin, hills or not
function approachCut(rw, x, z, h) {
    const [a, c] = rwLocal(rw, x, z), d = Math.abs(a) - rw.len / 2;
    if (d <= 0 || d > 2200) return h;
    const w = rw.hw + 55 + d * 0.16, k = smooth(w + 90, w, Math.abs(c)), cap = rw.elev + d * 0.03 - 4;
    return h > cap ? h - k * (h - cap) : h;
}
export function landH(is, x, z) {
    // a generated settlement (world/fields.js): the streamed ground at (x, z) of the frame the game is in
    if (is.gen) return GEN.ground ? GEN.ground(x, z) : -25;
    // an authored island, or a strip on one (world/epic.js)
    if (is.epic) return epicH(is, x, z);
    const dx = x - is.x, dz = z - is.z, lim = is.R * 1.4;
    if (dx > lim || dx < -lim || dz > lim || dz < -lim) return -25;
    const r = hypot(dx, dz) / is.R + (noise(x / 150 + is.seed, z / 150 - is.seed) - 0.5) * 0.45;
    let h = -25 + (1 - smooth(0.55, 1.02, r)) * 28.5;
    if (is.type === "atoll") h = Math.min(h, 2.6 + (noise(x / 60, z / 60) - 0.5) * 1.2);
    h += dpow(Math.max(0, fbm(x / 240 + is.seed, z / 240 + is.seed * 0.7) - 0.38), 1.4) * is.hill * 3.2 * smooth(0.05, 0.55, 1 - r);
    if (is.plateau) h += (is.plateau + (fbm(x / 70, z / 70) - 0.5) * 10) * smooth(0.86, 0.74, r);
    if (is.cone) {
        const c = is.cone, q = hypot(x - c.x, z - c.z) / c.R + (noise(x / 50, z / 50) - 0.5) * 0.12;
        if (q < 1) h = Math.max(h, h * q + c.h * (1 - q) * Math.sqrt(1 - q) - c.h * 0.35 * smooth(0.22, 0.05, q));
    }
    if (is.lagoon) { const L = is.lagoon, q = hypot(x - L.x, z - L.z) / L.R + (noise(x / 45, z / 45) - 0.5) * 0.15; h = Math.min(h, h + (-2.6 - h) * smooth(1.05, 0.8, q)); }
    if (is.rw) h = approachCut(is.rw, x, z, h);
    // islets and easy islands keep out of their neighbours' approaches too
    if (is.cut) for (const rw of is.cut) h = approachCut(rw, x, z, h);
    if (is.rw) { const e = rwElevAt(is.rw, x, z); h = e + (h - e) * rwBlend(is.rw, x, z); }
    return h;
}
// the island an ID names: an island's or its strip's (world/ids.js); null for one this world doesn't have
export function byId(id) {
    const p = parseHome(id);
    if (!p && epicById(id)) return epicById(id);
    if (!p) { const g = GEN.place && parseGen(id); return g ? GEN.place(g.face, g.x, g.y) : null; }
    const is = island(p.n);
    return p.kind === "islet" ? is.islets.find(t => t.id === id) || null : is;
}
// the island of a strip ID from a save or a job, Home Key for one this world doesn't know
export const islandOf = id => { const is = byId(id); return is && is.rw ? is : island(0); };

// The generated world's settlements (world/fields.js) answer for their IDs here, and give their ground: hooks, so this
// module stays free of the generator (world/height.js reads the islands)
export const GEN = { place: null, ground: null };
export function setGenHooks(place, ground) { GEN.place = place; GEN.ground = ground; }
