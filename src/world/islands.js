import { fbm, noise, rng, smooth } from "../util.js";

// ---------- islands ----------
const NAMES = ["Home Key", "Gull Rock", "Palmera", "Coral Cay", "Windward", "Saltmarsh", "Pelican Isle", "Driftwood", "Lantern Key", "Tern Island", "Cobalt Cay", "Far Reach", "Whale Back", "Sunset Atoll", "Last Light"];
const isl = [];
let chainYaw = 0.5;
export function island(k) {
    if (k >= EASY) return easyIsland(k - EASY);
    while (isl.length <= k) {
        const n = isl.length, r = rng(7001 + n * 7919);
        const is = { n, name: NAMES[n] || "Island " + (n + 1), islets: [], x: 0, z: 0 };
        const p = isl[n - 1];
        if (p) {
            chainYaw += (r() - 0.5) * 1.3;
            const d = 2600 + (n - 1) * 1000 + r() * 400;
            is.x = p.x - Math.sin(chainYaw) * d; is.z = p.z - Math.cos(chainYaw) * d;
        }
        is.R = n === 0 ? 560 : 430 + r() * 240;
        is.hill = 50 + r() * 110; is.seed = r() * 100;
        const hd = r() * Math.PI * 2, len = n === 0 ? 650 : Math.max(340, 600 - n * 22 + r() * 80);
        is.rw = { x: is.x + (r() - 0.5) * is.R * 0.2, z: is.z + (r() - 0.5) * is.R * 0.2, dx: Math.sin(hd), dz: Math.cos(hd), len, hw: 12, elev: 3 + r() * 3 };
        if (p) for (let j = 0; j < 2; j++) {
            const t = 0.35 + r() * 0.3, off = (r() - 0.5) * 1800, R = 110 + r() * 170;
            const ix = p.x + (is.x - p.x) * t + Math.cos(chainYaw) * off, iz = p.z + (is.z - p.z) * t - Math.sin(chainYaw) * off;
            const hill = 30 + r() * 90, seed = r() * 100;
            if (Math.hypot(ix - is.x, iz - is.z) > (is.R + R) * 1.4 && Math.hypot(ix - p.x, iz - p.z) > (p.R + R) * 1.4)
                is.islets.push({ x: ix, z: iz, R, hill, seed, rw: null, cut: [p.rw, is.rw] });
        }
        is.wind = is.wind0 = { from: r() * Math.PI * 2, spd: 1.5 + r() * 3 + Math.min(3, n * 0.3) };
        // the strip's surface and slope come from their own (hashed) seed, so the islands, winds and saves stay as
        // they were. The first hops are paved and level while you learn; further out, more grass and gravel, and
        // from the fifth island some strips slope
        const r2 = rng(Math.imul(n + 1, 0x9E3779B1) ^ 0x5bd1e995); r2();
        const pv = r2(), unpaved = n < 3 ? 0 : Math.min(0.7, 0.35 + n * 0.03);
        is.rw.surf = pv >= unpaved ? "paved" : pv < unpaved * 0.55 ? "grass" : "gravel";
        const sl = r2(), up = r2() < 0.5 ? -1 : 1, mag = r2();
        is.rw.slope = n >= 4 && sl < 0.45 ? up * (0.01 + mag * 0.015) : 0;
        // a sloped strip sits high enough that its low end is still well above the sea
        is.rw.elev = Math.max(is.rw.elev, 2.5 + Math.abs(is.rw.slope) * is.rw.len / 2);
        islandType(is);
        isl.push(is);
    }
    return isl[k];
}
// island types, from the fifth island on: green tropical islands (as before), volcanic cones, rocky plateaus with
// the strip on top, and flat coral atolls with a lagoon. Each comes from its own hashed seed, so the rest of the
// island (its place, size, strip and wind) stays as it was
export const TYPE_NAMES = { tropical: "", volcanic: "volcanic", rocky: "rocky", atoll: "coral atoll" };
function islandType(is) {
    const n = is.n, r = rng(Math.imul(n + 7, 0x27d4eb2d) ^ 0x165667b1); r();
    const p = r();
    is.type = n < 4 ? "tropical" : p < 0.34 ? "tropical" : p < 0.58 ? "volcanic" : p < 0.8 ? "rocky" : "atoll";
    const rw = is.rw, px = rw.dz, pz = -rw.dx;   // across the strip
    if (is.type === "volcanic") {
        // a cone beside the strip, never over it or its approaches; a crater at the top
        const side = r() < 0.5 ? -1 : 1;
        is.cone = { R: is.R * 0.38, h: 140 + r() * 90 };
        const off = is.cone.R + rw.hw + 70;
        is.cone.x = rw.x + px * side * off; is.cone.z = rw.z + pz * side * off;
        is.hill *= 0.5;
    } else if (is.type === "rocky") {
        // a mesa: cliffs all round and a high, flat top with the strip on it
        is.plateau = 35 + r() * 45; is.hill *= 0.25;
        rw.len = Math.min(rw.len, is.R * 1.15);
        rw.slope = 0;
        rw.elev = is.plateau + 1;
    } else if (is.type === "atoll") {
        // low and flat: sand, palms and a shallow lagoon beside the strip
        const side = r() < 0.5 ? -1 : 1, LR = is.R * 0.36;
        is.lagoon = { R: LR, x: rw.x + px * side * (LR + rw.hw + 55), z: rw.z + pz * side * (LR + rw.hw + 55) };
        is.hill = 0; rw.slope = 0; rw.elev = 2.2;
    }
}
// easy islands: a small, low companion beside every main island, 1.5 to 2.4 km off the chain, with a long, level,
// paved strip laid along its gentle prevailing wind and fair weather: short hops to practise on, and short, modest
// cargo runs. They take ids from EASY up (EASY + the main island's number), so saves and the chain stay as they were.
export const EASY = 100;
const EASY_NAMES = ["Turtle Key", "Sandpiper", "Mango Cay", "Heron Isle", "Lagoon Key", "Starfish Cay", "Palm Spit", "Pebble Key", "Kite Island", "Shell Key", "Breeze Cay", "Dolphin Key", "Oyster Cay", "Driftnet Key", "Little Light"];
const easyIsl = [];
function easyIsland(m) {
    if (easyIsl[m]) return easyIsl[m];
    const base = island(m), prev = m > 0 ? island(m - 1) : null, next = island(m + 1), r = rng(5003 + m * 613);
    // across the chain, on alternate sides, clear of the main islands and their islets
    const along = Math.atan2(next.x - (prev || base).x, next.z - (prev || base).z), side = m % 2 ? 1 : -1;
    const others = [prev, base, next, island(m + 2)].filter(Boolean).flatMap(o => [o, ...o.islets]);
    const R = 250 + r() * 70;
    let x = 0, z = 0;
    for (let t = 0; t < 24; t++) {
        const a = along + side * Math.PI / 2 + (r() - 0.5) * 1.4 + (t > 11 ? Math.PI : 0), d = 1500 + r() * 900;
        x = base.x + Math.sin(a) * d; z = base.z + Math.cos(a) * d;
        if (others.every(o => Math.hypot(o.x - x, o.z - z) > (o.R + R) * 1.5)) break;
    }
    const w0 = base.wind0, from = w0.from + (r() - 0.5) * 0.3;
    const is = { n: EASY + m, easy: true, name: EASY_NAMES[m % EASY_NAMES.length] + (m >= EASY_NAMES.length ? " " + (1 + Math.floor(m / EASY_NAMES.length)) : ""), islets: [], x, z, R, hill: 20 + r() * 30, seed: r() * 100 };
    is.wind = is.wind0 = { from, spd: Math.min(3, w0.spd * 0.6) };
    // the strip lies along the wind, so the approach is nearly always straight into it
    is.rw = { x: x + (r() - 0.5) * 30, z: z + (r() - 0.5) * 30, dx: Math.sin(from), dz: Math.cos(from), len: 720, hw: 12, elev: 3, surf: "paved", slope: 0 };
    is.cut = [prev, base, next].filter(Boolean).map(o => o.rw);
    return easyIsl[m] = is;
}
export function rwLocal(rw, x, z) { const px = x - rw.x, pz = z - rw.z; return [px * rw.dx + pz * rw.dz, px * rw.dz - pz * rw.dx]; }
// the runway's own height at a point: level across it, rising or falling along it with its slope
export function rwElevAt(rw, x, z) { return rw.elev + (rw.slope || 0) * rwLocal(rw, x, z)[0]; }
export function rwBlend(rw, x, z) {
    const [a, c] = rwLocal(rw, x, z);
    return smooth(0, 70, Math.hypot(Math.max(0, Math.abs(a) - rw.len / 2 - 40), Math.max(0, Math.abs(c) - rw.hw - 45)));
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
    const dx = x - is.x, dz = z - is.z, lim = is.R * 1.4;
    if (dx > lim || dx < -lim || dz > lim || dz < -lim) return -25;
    const r = Math.hypot(dx, dz) / is.R + (noise(x / 150 + is.seed, z / 150 - is.seed) - 0.5) * 0.45;
    let h = -25 + (1 - smooth(0.55, 1.02, r)) * 28.5;
    if (is.type === "atoll") h = Math.min(h, 2.6 + (noise(x / 60, z / 60) - 0.5) * 1.2);
    h += Math.max(0, fbm(x / 240 + is.seed, z / 240 + is.seed * 0.7) - 0.38) ** 1.4 * is.hill * 3.2 * smooth(0.05, 0.55, 1 - r);
    if (is.plateau) h += (is.plateau + (fbm(x / 70, z / 70) - 0.5) * 10) * smooth(0.86, 0.74, r);
    if (is.cone) {
        const c = is.cone, q = Math.hypot(x - c.x, z - c.z) / c.R + (noise(x / 50, z / 50) - 0.5) * 0.12;
        if (q < 1) h = Math.max(h, h * q + c.h * (1 - q) ** 1.5 - c.h * 0.35 * smooth(0.22, 0.05, q));
    }
    if (is.lagoon) { const L = is.lagoon, q = Math.hypot(x - L.x, z - L.z) / L.R + (noise(x / 45, z / 45) - 0.5) * 0.15; h = Math.min(h, h + (-2.6 - h) * smooth(1.05, 0.8, q)); }
    if (is.rw) h = approachCut(is.rw, x, z, h);
    // islets and easy islands keep out of their neighbours' approaches too
    if (is.cut) for (const rw of is.cut) h = approachCut(rw, x, z, h);
    if (is.rw) { const e = rwElevAt(is.rw, x, z); h = e + (h - e) * rwBlend(is.rw, x, z); }
    return h;
}
