// Lays out Hacklestone: writes src/data/isles/hacklestone-rocks.js (its canyons, the paths of its steps and stream, and where every blade stands).
//   node art/scripts/epic/needles.mjs
// Twelve ranks of blades run west to east over a stone table, with a lane between each two: eleven cuts, some deep, two of them open to the
// sea. u runs along the ranks (east), v across them (south). Sizes are the models' (the headset game's art/needle).
import { writeFileSync } from "node:fs";
import { gnoise, hash2, u01 } from "../../../src/world/dmath.js";
const RAD = Math.PI / 180, SEED = 7019, T = 175, sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, mix = (a, b, t) => a + (b - a) * t;
const rnd = (i, j, k) => u01(hash2(i * 131 + k, j, SEED)), R1 = v => Math.round(v * 10) / 10;
// ---------- lanes ----------
// how far apart the two ranks stand, what it is, half its floor's width, its walls' steepness
const LANES = [[80, "small", 13, 2.6], [124, "stream", 17, 2.8], [84, "small", 14, 2.6], [200, "west", 34, 3.4], [78, "small", 13, 2.6], [172, "avenue", 44, 2.6], [76, "small", 13, 2.6], [118, "pool", 18, 2.8], [108, "thread", 24, 2.6], [190, "east", 34, 3.4], [80, "small", 13, 2.6]];
const RANK = [-660]; for (const l of LANES) RANK.push(RANK.at(-1) + l[0]);
const U0 = 120, B = 6, POOL_U = 330, END = 1230;                 // the rope bridge's place, the rank it hangs from, the pool
// straight in the middle, where the strip is; winding on both sides of it
const bend = u => sm(210, 420, Math.abs(u)) * (40 * Math.sin(u / 245 + 0.4) + 15 * Math.sin(u / 96 + 1));
const lean = (r, u) => r === B + 1 ? -(LANES[B][0] - 44.9) * Math.exp(-(((u - U0) / 95) ** 2)) : 0;
// some lanes wind hard, both their ranks together; straight where a find's gates, the strip or the bridge need them
const away = (u, at, w) => 1 - Math.exp(-(((u - at) / w) ** 2));
const wind = (r, u) => r <= 1 ? 52 * Math.sin(u / 150 + 0.6) * away(u, -300, 130) * away(u, 250, 130) * away(u, 700, 130)
    : r === 4 || r === 5 ? 55 * Math.sin(u / 175 + 2.2) * sm(260, 440, Math.abs(u)) * away(u, -1000, 170)
    : (r === 9 || r === 10) && u > 840 ? 30 * Math.sin((u - 1060) / 130) * sm(1060, 1160, u)
    : r >= 10 ? 62 * Math.sin(u / 140 + 1.1) * (1 - sm(700, 840, u)) : 0;
const vOf = (r, u) => RANK[r] + bend(u) + sm(240, 500, Math.abs(u)) * 9 * gnoise(u / 210, r * 3.1, SEED) + lean(r, u) + wind(r, u);
const mid = (i, u) => (vOf(i, u) + vOf(i + 1, u)) / 2;
// the floor's height along lane i
function level(i, u) {
    const k = LANES[i][1], out = sm(820, END, Math.abs(u)), n = gnoise(u / 170, i * 7.3, SEED + 1);
    if (k === "avenue") return mix(141, 74, out);
    if (k === "stream") return mix(128, 1, sm(-620, 1150, u)) - (u < -620 ? 40 * out : 0);
    if (k === "west" || k === "east") { const s = k === "west" ? -u : u; return mix(118 + 10 * n, -15, sm(-120, 430, s)) - (s < 0 ? 60 * out : 0); }
    if (k === "pool") return mix(112 + (Math.abs(u - POOL_U) < 120 ? 0 : 14 * n * sm(120, 260, Math.abs(u - POOL_U))), 40, out);
    if (i === B) return mix(mix(140 + 9 * n, 157, Math.exp(-(((u - U0) / 100) ** 2))), 62, out);
    return mix(140 + 16 * n, 58, out);
}
// (the lanes a find sends one down, MARKED, are 60 m wide or more from 20 m over the floor up, rock to rock: half at the floor, half to the second row)
const MARKED = ["stream", "west", "avenue", "thread", "east"], CLEAR = 38;
const wide = (i, u) => { const k = LANES[i][1], w = Math.max(MARKED.includes(k) ? 24.5 : 0, LANES[i][2] * (1 + 0.22 * gnoise(u / 120, i * 5.7, SEED + 2))); return k === "pool" ? w + 9 * Math.exp(-(((u - POOL_U) / 70) ** 2)) : i === B ? w - 6 * Math.exp(-(((u - U0) / 95) ** 2)) : k === "avenue" ? 44 : w; };
const CUTS = LANES.map((l, i) => { const p = []; for (let u = -END - 220; u <= (l[1] === "east" ? 2300 : END + 220); u += 70) p.push([u, mid(i, u), level(i, u), wide(i, u)].map(R1)); return { op: "cut", near: 190, wall: l[3], path: p }; });
// ---------- places to come upon ----------
// a round court hidden in the middle of lane 4, a garden sunk deep at its west end with a pool in it, and a slot from lane 2 down to the sea
const COURT = [442, -130, 252, 100], TOOTH = [440, -80], GARDEN = [-620, R1(mid(4, -620)), 95, 52];
const SLOT = [[-620, mid(2, -620), level(2, -620), 22], [-850, mid(2, -850), 96, 20], [-1050, mid(2, -1050) - 26, 44, 19], [-1230, mid(2, -1230) + 22, 8, 21], [-1420, mid(2, -1420) - 8, -8, 30], [-1650, mid(2, -1650), -14, 40]].map(p => p.map(R1));
// two gorges right across the ranks: the comb's great gaps, seen from north and south
const CROSS = [[-700, 84, 44, 9], [790, 80, 40, -9]]; for (const [u, f, w, sway] of CROSS) { const p = []; for (let v = -980; v <= 900; v += 94) p.push([u + sway * Math.sin(v / 210), v, mix(f, 30, sm(460, 760, Math.abs(v + 20))), w * (1 + 0.2 * gnoise(v / 130, u, SEED + 9))].map(R1)); CUTS.push({ op: "cut", near: 190, wall: 2.8, path: p }); }
CUTS.push({ op: "cut", near: 190, wall: 4.6, path: SLOT });
for (const [x, z, r, floor] of [COURT, GARDEN]) CUTS.push({ op: "hollow", x, z, r, floor, wall: 3.6 });
// the way out of the court by its south-east, down into the great gorge; and room to turn at either end of the stretch along it
const OUT = [[545, -150, 104, 60], [610, -10, 96, 82], [680, 110, 88, 80], [755, 240, 82, 70]].map(p => p);
CUTS.push({ op: "cut", near: 190, wall: 3, path: OUT }, { op: "hollow", x: 885, z: 392, r: 165, floor: 40, wall: 3.4 }, { op: "hollow", x: 795, z: 140, r: 95, floor: 80, wall: 3.4 });
// a slant cut across four lanes in the west, and three stretches where two lanes run into one: from above it is no ploughed field
const SLANT = [[-1420, 40, 30, 20], [-1160, 150, 92, 19], [-960, 330, 104, 22], [-800, 520, 108, 19], [-700, 640, 100, 19]];
CUTS.push({ op: "cut", near: 190, wall: 2.8, path: SLANT });
const MERGED = [[10, -960, -380], [3, -260, 210], [8, -580, -420], [2, 880, 1180]];
for (const [r, a, b] of MERGED) { const p = []; for (let u = a; u <= b + 1; u += (b - a) / 6) p.push([u, vOf(r, u), Math.min(level(r - 1, u), level(r, u)) + 2, 30 + 14 * Math.sin(Math.PI * (u - a) / (b - a))].map(R1)); CUTS.push({ op: "cut", near: 190, wall: 2.6, path: p }); }
// the gate run's line (src/data/challenges.js): kept free of blades
const RUN = [[-540, mid(4, -540)], [-370, mid(4, -370)], [-230, mid(4, -230)], [-100, mid(4, -100)], [20, mid(4, 20)], [110, mid(4, 110)], [170, -133], [262, -150], [330, -188], [415, -208], [508, -186], [577, -130], [634, -42], [697, 68], [754, 168], [795, 262], [818, 345], [878, 405], [965, mid(9, 965)], [1070, mid(9, 1070)], [1160, mid(9, 1160)], [1250, mid(9, 1250)], [1420, mid(9, 1420)], [1640, mid(9, 1640)]].map(p => p.map(R1));
// (a stream that wanders over its floor, now wide and now narrow: no straight bank)
const STREAM = []; for (let u = -560; u <= 1130; u += 26) STREAM.push([u, mid(1, u) + 7 * Math.sin(u / 47) + 4 * gnoise(u / 31, 5.3, SEED + 11), Math.max(0.35, level(1, u) + 0.4), (u > 900 ? 6 : 4) * (1 + 0.45 * gnoise(u / 38, 9.1, SEED + 12))].map(R1));
for (let i = 1; i < STREAM.length; i++) STREAM[i][2] = Math.min(STREAM[i][2], STREAM[i - 1][2]);
// the way up: from the end of the avenue through a break in the rank, along the rank's back to the ledge the rope starts from
const vB = vOf(B, U0), STEPS = [[U0 + 262, vB - 58, 142, 4], [U0 + 226, vB - 34, 152, 3], [U0 + 184, vB - 8, 172, 3], [U0 + 150, vB + 2, 184, 3], [U0 + 100, vB + 8, 201, 3], [U0 + 66, vB + 9.5, 209, 4], [U0 + 45, vB + 10, 209, 4]].map(p => p.map(R1));
const PLATE = { op: "plate", x: U0 + 10, z: R1(vB + 22), h: T, r: 62, ease: 90 }, POOL = [POOL_U, R1(mid(7, POOL_U)), R1(level(7, POOL_U))];
// ---------- blades ----------
const HALF = { wall_long: 21, wall_low: 13.5, twin: 12.5, spire: 9.5, eye: 24 }, HIGH = { wall_long: 61, wall_low: 26, twin: 50, spire: 79, eye: 80 }, FOOT = { wall_long: [22, 7], wall_low: [14, 4], twin: [14, 9], spire: [8, 8], eye: [23, 6] };
const DEEP = { wall_long: 12, twin: 13.5, spire: 13 };
const rocks = [], put = (kind, x, z, turn, s = 1, y = null, tilt = 0) => rocks.push({ kind, x, z, turn: ((turn % 360) + 360) % 360, s, y, tilt });
const file = new URL("../../../src/data/isles/hacklestone-rocks.js", import.meta.url), J = v => JSON.stringify(v);
let STAIR = [[0, 0, 0], [1, 0, 1]];
const write = list => writeFileSync(file, `// Made by art/scripts/epic/needles.mjs: do not edit. Hacklestone's canyons and its blades, from the island's middle.
// ROCKS: [kind, x, z, y, turn (degrees, anticlockwise from above), size, tilt (degrees, its east end up, before the turn)].
export const CUTS = [\n${CUTS.map(c => "    " + J(c)).join(",\n")},\n];
export const GARDEN = ${J(GARDEN)}, COURT = ${J(COURT)}, PLATE = ${J(PLATE)}, STREAM = ${J(STREAM)}, STEPS = ${J(STEPS)}, STAIR = ${J(STAIR)}, POOL = ${J(POOL)}, AVENUE = ${R1(mid(5, 0))};
export const ROCKS = [\n${list.map(r => "    " + J([r.kind, R1(r.x), R1(r.z), R1(r.y ?? 0), R1(r.turn), Math.round(r.s * 1000) / 1000, ...(r.tilt ? [R1(r.tilt)] : [])]) + ",\n").join("")}];\n`);
write([]);
const D = (await import("../../../src/data/isles/hacklestone.js")).default, { compile } = await import("../../../src/world/epic.js"), C = compile(D), G = (x, z) => C.ground(x, z);
// how tall they stand: crowns [x, z, radius] of up to 122 m, seen from the sea as the comb's long teeth, and between them half as much and less, with gaps
const CROWNS = [[-940, 80, 150], [-760, -400, 190], [-520, 400, 190], [-130, -590, 160], [-60, 610, 130], [430, -300, 190], [560, 520, 170], [960, 90, 170], [-250, 130, 110]];
const crown = (u, v) => CROWNS.reduce((m, c) => Math.max(m, 1 - sm(0.35, 1, Math.hypot(u - c[0], v - c[1]) / c[2])), 0);
const size = (u, v, a, kind) => Math.min({ wall_long: 2, wall_low: 1.8, twin: 1.6, spire: 1.54 }[kind], (0.48 + 0.24 * Math.max(0, 1 + 1.6 * gnoise(u / 150, v / 170, SEED + 5)) + 0.16 * a) * (1 + 1.25 * crown(u, v)));
const slope = (r, u) => Math.atan2(vOf(r, u + 8) - vOf(r, u - 8), 16) / RAD;
RANK.forEach((_, r) => {
    let u = -END, j = 0;
    while (u < END) {
        const a = rnd(r, j, 0), b = rnd(r, j, 1), c = rnd(r, j, 2), v0 = vOf(r, u), gap = rnd(r, j, 5); j++;
        if (G(u, v0) < 118) { u += 12; continue; }              // (past the table's edge)
        if (gap < (crown(u, v0) > 0.2 ? 0.04 : 0.2) && Math.abs(u - U0) > 160) { u += 26 + 34 * b; continue; }   // a break
        const kind = a < 0.46 ? "wall_long" : a < 0.63 ? "wall_low" : a < 0.8 ? "twin" : "spire", s = size(u, v0, b, kind), h = HALF[kind] * s, m = u + h;
        if ((r === B || r === B + 1) && m + h > U0 - (r === B ? 25 : 10) && u < U0 + (r === B ? 25 : 14)) { const left = U0 - (r === B ? 25 : 10) - u; if (left > 16) put("wall_low", u + left / 2, vOf(r, u + left / 2), -slope(r, u), left / 27); u = U0 + (r === B ? 25 : 14); continue; }
        if (r === B && m + h > U0 + 20 && u < U0 + 232) { u = U0 + 232; continue; }  // the steps' own ground
        put(kind, m, vOf(r, m) + (c - 0.5) * 5, -slope(r, m) + (rnd(r, j, 3) < 0.5 ? 180 : 0) + (rnd(r, j, 4) - 0.5) * 10, s); u += h * 2 - 2.5 * s;
    }
});
// low blades along the steps, on the outer side
for (const [k, du, dv, t, s] of [["wall_low", 78, 20, 6, 0.9], ["wall_low", 118, 18, 8, 0.8], ["spire", 150, 17, 40, 0.62], ["wall_low", 176, -21, 20, 0.7], ["spire", 205, 6, 120, 0.7], ["spire", 236, -14, 300, 0.8]]) put(k, U0 + du, vB + dv, t, s);
// in the deep lanes a second row stands on the floor or in the water, against the walls
LANES.forEach((l, i) => {
    for (const side of [-1, 1]) for (let u = -END, j = 0; u < END; j++) {
        const w = wide(i, u) + 4, v = mid(i, u) + side * w, top = G(u, mid(i, u) + side * (l[0] / 2)), low = level(i, u), deep = top - low, k = 500 + i * 2 + (side > 0 ? 1 : 0), a = rnd(k, j, 0), s = Math.max(0.9, Math.min(1.7, deep / 66 * (0.8 + 0.3 * rnd(k, j, 1)))), kind = a < 0.66 ? "wall_long" : a < 0.86 ? "spire" : "twin", h = HALF[kind] * s;
        if (l[0] < 110 || deep < 66 || top < 110 || rnd(k, j, 2) < 0.14 || l[1] === "pool" && Math.abs(u - POOL_U) < 90) { u += 40; continue; }
        const uu = u + h, t = Math.atan2(mid(i, uu + 8) - mid(i, uu - 8), 16) / RAD; put(kind, uu, mid(i, uu) + side * Math.max(wide(i, uu) + 5 * s, MARKED.includes(l[1]) ? CLEAR + DEEP[kind] * s : 0), -t + (side < 0 ? 0 : 180), s); u += h * 2 + 4;
    }
});
// cliffs of blades over the shore, north, south and west: from the sea in, a tier at the water and one half way up
const tiers = (px, pz, dx, dz, k, j) => {
    let shore = -1, half = -1, top = 0; for (let d = 0; d < 900; d += 4) { const h = G(px + dx * d, pz + dz * d); if (shore < 0 && h > 1.5) shore = d; if (half < 0 && h > 72) half = d; if (shore >= 0) top = Math.max(top, h); if (shore >= 0 && d > shore + 190) break; }
    if (shore < 0 || top < 125 || half < 0 || half - shore > 150) return;
    const face = Math.atan2(-dz, dx) / RAD - 90, a = rnd(k, j, 0), s = 1.25 + 0.5 * rnd(k, j, 1);
    put(a < 0.7 ? "wall_long" : a < 0.88 ? "spire" : "twin", px + dx * (shore + 9), pz + dz * (shore + 9), face + 180 + (rnd(k, j, 2) - 0.5) * 16, s);
    if (half - shore > 14) { const b = rnd(k, j, 3); put(b < 0.6 ? "wall_long" : b < 0.85 ? "spire" : "twin", px + dx * (half + 5) - dz * 14, pz + dz * (half + 5) + dx * 14, face + 180 + (rnd(k, j, 4) - 0.5) * 14, 1.05 + 0.4 * rnd(k, j, 5)); }
};
for (let u = -1120, j = 0; u < 1120; u += 52, j++) { tiers(u, -1250, 0, 1, 700, j); if (u < 620) tiers(u, 1250, 0, -1, 701, j); }
for (let v = -620, j = 0; v < 640; v += 52, j++) tiers(-1750, v, 1, 0, 702, j);
// stacks in the sea before them
for (let i = 0; i < 70; i++) { const a = (150 + 260 * rnd(900, i, 0)) * RAD, d = 980 + 760 * rnd(900, i, 1), x = Math.sin(a) * d * 1.2, z = -Math.cos(a) * d * 0.95, h = G(x, z); if (h > -1 || h < -30 || LANES.some((l, q) => (l[1] === "west" || l[1] === "east") && Math.abs(z - mid(q, x)) < 150)) continue; put(rnd(900, i, 2) < 0.65 ? "spire" : "wall_low", x, z, 360 * rnd(900, i, 3), 0.7 + 0.8 * rnd(900, i, 4)); }
// the pool's lane, shut at both ends; the way in is the crack through the twin
for (const [s, k] of [[-1, 0], [1, 1]]) { const u = POOL_U + s * 62, v = mid(7, u); put(k ? "wall_long" : "twin", u, v, 90, k ? 1.05 : 1.15); put("wall_long", u + s * 2, v - 34, 90 + 8 * s, 1); put("wall_long", u + s * 2, v + 34, 90 - 8 * s, 1); if (k) put("wall_low", u + 10, v, 84, 1.2); }
// the bridge's pair, exactly as they were made to stand (art/needle/README.md)
put("wall_long", U0, vB, 0, 1, T); put("spire", U0 + 1.7, vB + 44.9, 180, 1, T); put("rope_bridge", U0 + 2.2, vB + 20.5, 90, 1, T + 34); put("camp", U0 + 8.9, vB + 7, 0, 1, T + 34); put("rope_bridge", U0 + 24.4, vB + 8.2, -7, 1, T + 34);
// the places kept open: nothing stands in the court, the garden or the slot
const slotNear = (x, z) => SLOT.some((p, i) => { if (!i) return false; const a = SLOT[i - 1], dx = p[0] - a[0], dz = p[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz))); return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t) < p[3] + 22; });
const open = (x, z, r) => slotNear(x, z) || Math.hypot(x - 885, z - 392) < 165 + r || Math.hypot(x - 795, z - 140) < 95 + r || [COURT, GARDEN].some(c => Math.hypot(x - c[0], z - c[1]) < c[2] + r);
const clearAt = (x, z, r) => { for (let k = rocks.length - 1; k >= 0; k--) { const o = rocks[k]; if (o.y === null && Math.hypot(o.x - x, o.z - z) < r) rocks.splice(k, 1); } };
for (let k = rocks.length - 1; k >= 0; k--) { const o = rocks[k]; if (HIGH[o.kind] && o.y === null && open(o.x, o.z, (HALF[o.kind] || 10) * o.s * 0.8)) rocks.splice(k, 1); }
const along = (P, x, z) => P.reduce((m, p, i) => { if (!i) return m; const a = P[i - 1], dx = p[0] - a[0], dz = p[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz))); return Math.min(m, Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t)); }, 1e9);
for (let k = rocks.length - 1; k >= 0; k--) { const o = rocks[k]; if (HIGH[o.kind] && o.y === null && (along(SLANT, o.x, o.z) < 26 + HALF[o.kind] * o.s * 0.5 || MERGED.some(([r, a, b]) => o.x > a && o.x < b && Math.abs(o.z - vOf(r, o.x)) < 24))) rocks.splice(k, 1); }
// a ring of tall slender blades round the court and the garden, open where the ways in and out are
for (const [x, z, r] of [COURT, GARDEN]) for (let k = 0, n = Math.round(r / 5.4); k < n; k++) { const a = k / n * 360, px = x + Math.cos(a * RAD) * (r + 16), pz = z + Math.sin(a * RAD) * (r + 16); if (along(RUN, px, pz) < 42 || (r > 150 && a > 8 && a < 100) || (r > 150 && px < x && Math.abs(pz - mid(5, px)) < 75) || (r < 150 && Math.abs(Math.cos(a * RAD)) > 0.86)) continue; put("spire", px, pz, 360 * rnd(960, k, 0), 0.85 + 0.55 * rnd(960, k, 1)); }
for (let k = rocks.length - 1; k >= 0; k--) { const o = rocks[k]; if (HIGH[o.kind] && o.y === null && along(RUN, o.x, o.z) < 20 + HALF[o.kind] * o.s * 0.7) rocks.splice(k, 1); }
// needles' eyes across the wide lanes: two blades that lean together over one's head
for (const [i, u, s] of [[9, -380, 1.25], [5, -600, 1.3], [4, 170, 1.5]]) { const z = mid(i, u); clearAt(u, z, 30 * s); put("eye", u, z, 90 - slope(i, u), s); }
// and the one tooth the comb is known by, three times the others' height
put("spire", TOOTH[0], TOOTH[1], 40, 3.3);

// fallen blades across lanes, gates to fly under: the foot by one rank, the head against the next
for (const [i, u, dir] of [[0, -420, 1], [2, 520, -1], [4, -470, 1], [6, 640, 1], [8, -330, -1], [10, -430, 1]]) { const w = LANES[i][0], c = mid(i, u), foot = G(u, c - dir * w / 2), tilt = 24; put("fallen", u, c, -90 * dir + 7 * (rnd(950, i, 0) - 0.5) * 2, Math.max(1, w / 82), foot + 4 + (w / 2) * Math.tan(tilt * RAD), tilt);
    // (what its head leans on)
    const q = dir > 0 ? i + 1 : i, v = vOf(q, u); for (let k = rocks.length - 1; k >= 0; k--) { const o = rocks[k]; if (o.y === null && Math.abs(o.z - v) < 14 && Math.abs(o.x - u) < 24 + HALF[o.kind] * o.s * 0.6) rocks.splice(k, 1); } put("wall_long", u, v, -slope(q, u), 1.5);
}
// and a blade under any end of an arch that would hang in the air (world/needles.js: the arch reaches 52 m along, 14 m under, at either end)
for (const f of rocks.filter(r => r.kind === "fallen")) for (const q of [-52, 52]) {
    const X = q * Math.cos(f.tilt * RAD) * f.s, x = f.x + X * Math.cos(f.turn * RAD), z = f.z - X * Math.sin(f.turn * RAD), y = f.y + (q * Math.sin(f.tilt * RAD) - 14) * f.s, g = G(x, z);
    if (g < y + 2) put("spire", x, z, 360 * rnd(970, rocks.length, 0), Math.max(0.7, Math.min(2.2, (y + 14 - g) / 62)));
}
// the height each stands at: the lowest ground under its foot
let sunk = 0;
for (const r of rocks) {
    const L = FOOT[r.kind]; if (r.y !== null || !L) continue; const c = Math.cos(r.turn * RAD), s = Math.sin(r.turn * RAD); let lo = 1e9, hi = -1e9;
    for (const a of [-1, -0.5, 0, 0.5, 1]) for (const b of [-1, 0, 1]) { const X = a * L[0] * r.s, Z = b * L[1] * r.s, h = G(r.x + X * c + Z * s, r.z - X * s + Z * c); lo = Math.min(lo, h); hi = Math.max(hi, h); }
    r.y = lo + Math.min(4 * r.s, (hi - lo) * 0.5); r.over = r.y + HIGH[r.kind] * r.s - hi; sunk = Math.max(sunk, hi - r.y);
}
// the steps cut in the spur, on the ground as made
STAIR = []; for (let i = 0; i + 1 < STEPS.length; i++) for (let k = 0; k < 5; k++) { const t = k / 5, a = STEPS[i], b = STEPS[i + 1], x = mix(a[0], b[0], t), z = mix(a[1], b[1], t); STAIR.push([x, G(x, z) + 0.15, z].map(R1)); }
const list = rocks.filter(r => r.over === undefined || r.over > 12); write(list);
const n = {}; for (const r of list) n[r.kind] = (n[r.kind] || 0) + 1; console.log(list.length, "pieces", J(n), "dropped", rocks.length - list.length, "highest", R1(Math.max(...list.map(r => r.y + (HIGH[r.kind] || 0) * r.s))), "deepest in the ground", R1(sunk));
