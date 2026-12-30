import * as THREE from "three";
import { SEA_LIFE } from "../data/creatures.js";
import { scene } from "../render/graphics.js";
import { seaRing } from "../render/sea.js";
import { surfaceIn } from "../world/height.js";
import { genRw, groundAt, land } from "../world/jobs.js";
import { atHome, frame, frameNo, mapPoint } from "../world/origin.js";
import { OPEN, SEAS, seaAt } from "../world/seastate.js";
import { SC } from "../world/scenery.js";
import { localSea } from "../world/waves.js";
import { creaturesFrame, dropCreatures, makeCreatures } from "./creatures.js";
import { makePods } from "./pods.js";
import { homesNear, inLane } from "./seahomes.js";
import { dropSpray, puff, sprayCost, sprayFrame } from "./seaspray.js";
import { seaHeard } from "./seavoices.js";
import { wetU } from "./wetskin.js";
import { tier as tierNow, tierOf } from "../render/tier.js";

// ---------- the dolphins and the whales in the world ----------
// One view (src/life/creatures.js) for all the open sea, its middle moved along with the camera so that places near it stay exact.
// It gives the behaviour (src/life/pods.js) the bottom, the waves, the strips' water and who lives near (src/life/seahomes.js), and turns what
// the animals do into breath, splashes, rings and sound. No pictures or models are fetched until some live near, a kind at a time.
const MOVE = 1500, seaTier = () => tierOf(SEA_LIFE.tiers, "sealife");
export const SEALIFE = { on: true, V: null, cost: { drawn: 0, draws: 0, triangles: 0 }, get W() { return this.V ? this.V.creatures.W : null; } };
let tier = null, T = 0;
// ----- the bottom: the ground, and below the −25 m where groundAt stops, the generated sea floor, every 64 m -----
const deep = new Map(); let deepNo = -1;
function bottom(x, z) {
    const g = groundAt(x, z); if (g > -24.5) return g;
    if (deepNo !== frameNo || deep.size > 4000) { deep.clear(); deepNo = frameNo; }
    const i = Math.floor(x / 64), j = Math.floor(z / 64), k = i + ":" + j; let h = deep.get(k);
    if (h === undefined) deep.set(k, h = Math.min(-25, surfaceIn(frame, (i + 0.5) * 64, (j + 0.5) * 64)));
    return h;
}
// ----- the waves: open water, or what the shore makes of it, looked up every 16 m and again every few seconds -----
const near = new Map(), _o = {}; let nearT = 0;
function wave(x, z) {
    let L = OPEN; if (groundAt(x, z) > -20) { const k = Math.floor(x / 16) + ":" + Math.floor(z / 16); L = near.get(k); if (!L) near.set(k, L = localSea(SEAS, groundAt, x, z, {})); }
    return seaAt(SEAS, L, x, z, T, _o).h;
}
// the water's height at (x, z) of the frame the game is in (for what else swims: src/life/iceview.js)
export const seaHeight = (x, z) => wave(x, z);
// something stirs at (x, z) of the frame: a pod on patrol near by goes to look (the orcas and the penguins)
export function lureSea(x, z) { const V = SEALIFE.V, W = SEALIFE.W; if (V && W) W.lure(x - V.isle.X, z - V.isle.Z); }
// ----- the boats at anchor within reach of the animals near (they are the home islands') -----
const boats = (x, z) => !atHome() ? [] : SC.boats.filter(b => Math.hypot(b.x - x, b.z - z) < 5000).map(b => { const [half, wide] = SEA_LIFE.boats[b.item.model] || [14, 2]; return { x: b.x, z: b.z, hd: b.yaw, half, wide }; });
const lane = (x, z) => { for (const is of land) if (is.rw && inLane(is.rw, x, z)) return true; for (const q of genRw) { const rw = q.rw || q; if (rw.dx !== undefined && inLane(rw, x, z)) return true; } return false; };
function open() {
    const group = new THREE.Group(); group.name = "sea life"; group.userData.stream = true; scene.add(group);
    const isle = { key: "sea", X: 0, Z: 0, D: { herds: [1], R: 1e7, seed: 1 } }, V = { isle, group, U: null, dead: false, near: 0 };
    const C = { ground: (x, z) => bottom(x + isle.X, z + isle.Z), wave: (x, z) => wave(x + isle.X, z + isle.Z), lane: (x, z) => lane(x + isle.X, z + isle.Z), boats: (x, z) => boats(x + isle.X, z + isle.Z).map(b => ({ ...b, x: b.x - isle.X, z: b.z - isle.Z })), homes: (x, z) => homesNear(frame, x + isle.X, z + isle.Z, 5600).map(h => ({ ...h, x: h.x - isle.X, z: h.z - isle.Z })) };
    V.make = art => makePods(art, C, { max: seaTier() });
    V.wants = id => { const W = V.creatures.W; return W && W.groups.some(g => g.species === id || g.k.ways.mate === id); };
    V.heard = (v, W, eye, events, dt) => { seaHeard(v, W, eye, events); wet(W, isle, eye, events, dt); };
    V.creatures = makeCreatures(V); return V;
}
function close() { const V = SEALIFE.V; if (!V) return; V.dead = true; dropCreatures(V); V.group.traverse(o => { if (o.geometry) o.geometry.dispose(); }); scene.remove(V.group); SEALIFE.V = null; dropSpray(); JETS.length = 0; }

// ---------- breath, splashes, rings ----------
const JETS = [], HOLE = { dolphin: 0.87, orca: 4.6, orcacow: 4.1, humpback: 3.3, bluewhale: 5.8 }, _p = {};
// a place on the animal: `on` metres ahead of its middle, on its line
// (a body that stands up out of the water reaches less far along it)
function spot(a, W, on, out) {
    const q = W.pose(a), half = a.k.length_m * a.size * 0.5, u = on * a.size / half, rise = u > 0 ? q.nose - q.mid : q.tail - q.mid, far = on * a.size * Math.sqrt(Math.max(0.05, 1 - rise * rise / (half * half)));
    out.y = a.y + q.mid + rise * Math.abs(u); out.x = a.x + Math.sin(a.hd) * far; out.z = a.z + Math.cos(a.hd) * far; return out;
}
// where along it (m from its middle, as spot takes it) its line meets the water
function waterline(a, W) { const q = W.pose(a), up = a.sea - a.y - q.mid, on = up > 0 === q.nose > q.mid, rise = (on ? q.nose : q.tail) - q.mid; return Math.abs(rise) < 0.01 ? 0 : Math.min(0.95, Math.max(0, up / rise)) * a.k.length_m * 0.5 * (on ? 1 : -1); }
function wet(W, isle, eye, events, dt) {
    const X = isle.X, Z = isle.Z, some = seaTier().spray / SEA_LIFE.tiers.high.spray, wind = [-Math.sin(SEAS.from) * SEAS.U * 0.5, Math.cos(SEAS.from) * SEAS.U * 0.5], num = n => Math.max(1, Math.round(n * (0.4 + 0.6 * some)));
    // a dolphin just under the surface now and then leaves a small swirl on it
    for (const a of W.agents) if (!a.gone && !a.k.whale && a.v > 1.5 && a.sea - a.y - W.pose(a).mid < 1.1 && Math.random() < dt / 5.4 && Math.hypot(a.x - eye.x, a.z - eye.z) < 700) seaRing(a.x + X, a.z + Z, 0.3, 0.5, 0.3, 0.5);
    for (const e of events) {
        const a = e.a, w = a.k.whale, s = a.size, d = Math.hypot(a.x - eye.x, a.z - eye.z), L = a.k.length_m * s; if (d > (w ? 3500 : 700)) continue;
        const fx = Math.sin(a.hd), fz = Math.cos(a.hd);
        if (e.kind === "blow") { const [h, secs] = a.k.ways.plume; JETS.push({ a, t: 0, T: w ? 0.75 : 0.16, h: h * (0.35 + 0.65 * s), secs, n: num(w ? (a.id === "bluewhale" ? 60 : 44) : 7), out: 0 }); if (w && d < 900) seaRing(a.x + X + fx * HOLE[a.id] * s, a.z + Z + fz * HOLE[a.id] * s, 0.35, 1.6); }
        else if (e.kind === "in" || e.kind === "out") { spot(a, W, (e.kind === "in" ? 0.42 : 0.3) * a.k.length_m, _p); // (a dolphin leaves the water with a small splash and goes back into it with a larger one)
            const big = e.kind === "in", n = w ? 60 : big ? 22 : 5; puff(num(n), _p.x + X, a.sea + 0.1, _p.z + Z, { v: [fx * a.v * 0.25, w ? 8 : big ? 3.6 : 2, fz * a.v * 0.25], out: w ? 3 : big ? 1.6 : 0.8, wide: w ? 1.8 : big ? 0.3 : 0.14, size: w ? 0.6 : big ? 0.13 : 0.08, grow: w ? 1.4 : big ? 0.3 : 0.15, life: w ? 1.6 : big ? 0.9 : 0.55, hold: 0.4, thick: 0.6, wind, sea: a.sea }); if (d < 700) seaRing(_p.x + X, _p.z + Z, w ? 1.1 : big ? 1 : 0.6, w ? 3 : big ? 1.4 : 0.6, w ? 3 : big ? 1.1 : 0.45, w ? 0.16 : 0.3); if (w && e.kind === "out") JETS.push({ a, t: 0, T: 2.6, leap: true, n: num(120), out: 0 }); }
        else if (e.kind === "land" || e.kind === "slap") {
            for (let i = JETS.length - 1; i >= 0; i--) if (JETS[i].leap && JETS[i].a === a) JETS.splice(i, 1);
            const big = w && e.kind === "land", n = big ? 150 : w ? 46 : 26, side = e.kind === "slap" ? 3 : 0, k = big ? 1 : w ? 0.6 : 0.24;
            // one crown: highest just behind its middle, lower to both ends, leaning outwards, breaking into drops; a mist hangs after it
            const r = Math.random, all = num(n), mist = big ? all * 0.17 | 0 : w ? all * 0.12 | 0 : 0, drops = all >> 2, sheets = all - mist - drops, off = L * 0.09 + side, back = side ? 0.25 : 1, z = 0.4 + 0.6 * k;
            // (on: metres ahead of its middle; o: which side; up, ahead, out: m/s)
            const fling = (on, o, up, ahead, out, q) => puff(1, a.x + X + fx * on + fz * o * off, a.sea + (q.y || 0.05), a.z + Z + fz * on - fx * o * off, { ...q, v: [fx * ahead + fz * o * out, up, fz * ahead - fx * o * out], wind, sea: a.sea });
            for (let i = 0; i < sheets; i++) { const u = 2 * (i + r()) / sheets - 1, tall = Math.max(0.18, 1 - 0.85 * (u + 0.18) ** 2) * (0.55 + 0.75 * r()), up = 13.5 * k * tall, g = 0.7 + 0.8 * r(); fling(u * L * 0.36 * back, i & 1 ? 1 : -1, up, u * up * 0.45, up * Math.tan((20 + 20 * r()) * Math.PI / 180), { out: 0.7 * k, wide: 0.9 * k, size: 0.75 * k * g, grow: 1.3 * k * g, life: (0.55 + 1.5 * tall) * z, hold: 0.35, thick: 0.6 }); }
            for (let i = 0; i < drops; i++) { const u = 2 * r() - 1, e2 = (u + 0.18) ** 2, up = 15 * k * Math.max(0.25, 1 - 0.8 * e2) * (0.6 + 0.5 * r()); fling(u * L * 0.38 * back, i & 1 ? 1 : -1, up, u * up * 0.6, up * 0.55, { out: 1.8 * k, wide: 0.8 * k, size: 0.28 * k + 0.05, grow: 0.35 * k, life: (2 - 0.8 * Math.min(1, e2)) * z, hold: 0.25, thick: 0.75 }); }
            for (let i = 0; i < mist; i++) { const u = 2 * r() - 1; fling(u * L * 0.3 * back, i & 1 ? 0.8 : -0.8, 7.5 * k * (1 - 0.7 * u * u) * (0.6 + 0.6 * r()), u * 2 * k, 2.7 * k, { y: 1.2 * k, out: k, wide: k, size: 0.9 * k, grow: 2.6 * k, life: 2.7 * z, hold: 1.4, fall: 0.9, thick: 0.3 }); }
            if (d < 1800) { seaRing(a.x + X, a.z + Z, big ? 1.2 : 0.9, big ? 2.6 : 1.2, big ? 6 : w ? 2.5 : 1, big ? 0.12 : 0.25); if (big) seaRing(a.x + X + fx * 5, a.z + Z + fz * 5, 1.2, 1.6, 4, 0.1); }
        } else if (e.kind === "flukes") JETS.push({ a, t: 0, T: 2.6, drip: true, n: num(70), out: 0 });
        else if (e.kind === "slip" && d < 700) seaRing(a.x + X, a.z + Z, w ? 0.6 : 0.2, w ? 2.2 : 1.1);
    }
    for (let i = JETS.length - 1; i >= 0; i--) {
        const j = JETS[i], a = j.a; j.t += dt; if (a.gone || j.out >= j.n) { JETS.splice(i, 1); continue; }
        const want = Math.ceil(j.n * Math.min(1, j.t / j.T)), n = want - j.out; if (n <= 0) continue; j.out = want;
        if (j.drip) { const r = a.k.length_m * 0.13 * a.size * (Math.random() * 2 - 1); spot(a, W, -a.k.length_m * 0.47, _p); if (_p.y > a.sea) puff(n, _p.x + X + Math.cos(a.hd) * r, _p.y, _p.z + Z - Math.sin(a.hd) * r, { v: [0, 0.2, 0], out: 0.3, wide: 0.5, size: 0.2, grow: 0.25, life: 1.1, hold: 0.3, thick: 0.5, wind, sea: a.sea }); continue; }
        if (j.leap) {
            // a whale standing out of the water: a white collar where it breaks the surface, sheets of water running off it
            const on = waterline(a, W), body = a.k.length_m * 0.12 * a.size, c = spot(a, W, on, {});
            for (let i = 0; i < n; i++) {
                const turn = Math.random() * 6.283, x = Math.cos(turn), z = Math.sin(turn);
                if ((want - i) % 3) puff(1, c.x + X + x * body, a.sea + 0.05, c.z + Z + z * body, { v: [x * 2.8, 4.4, z * 2.8], out: 0.7, wide: 0.4, size: 0.75, grow: 1.1, life: 1, hold: 0.4, thick: 0.65, wind, sea: a.sea });
                else { spot(a, W, on + (a.k.length_m * 0.42 - on) * Math.random(), _p); if (_p.y > a.sea) puff(1, _p.x + X + x * body * 0.75, _p.y, _p.z + Z + z * body * 0.75, { v: [x * 0.7, 0.1, z * 0.7], out: 0.2, wide: 0.3, size: 0.45, grow: 0.5, life: 1, hold: 0.3, thick: 0.5, wind, sea: a.sea }); }
            }
            continue;
        }
        // the breath stands as high as `h`: the air stops it within a few tenths of a second, and it hangs and drifts
        // (an orca's is a quick burst of fine mist, thin, and gone in two or three seconds on the wind)
        if (a.k.ways.fine) {
            spot(a, W, HOLE[a.id], _p); const v = j.h * 2.3 * (1 - 0.7 * Math.min(1, j.t / j.T));
            puff(n, _p.x + X, Math.max(_p.y + a.k.height_m * 0.42 * a.size, a.sea + 0.05), _p.z + Z, { v: [wind[0] * 0.8, v, wind[1] * 0.8], out: v * 0.12, wide: 0.02 * j.h, size: 0.025 * j.h + 0.05, grow: 0.14 * j.h, life: j.secs, hold: 2.1, fall: 1.1, thick: 0.19, wind, sea: a.sea });
            continue;
        }
        spot(a, W, HOLE[a.id], _p); const w = a.k.whale, hold = w ? 2.1 : 4, y = Math.max(_p.y + a.k.height_m * 0.42 * a.size, a.sea + 0.05), tall = a.id === "bluewhale", go = Math.min(1, j.t / j.T), g = 1 - 0.85 * (tall ? go : Math.pow(go, 1.7)), v = j.h * hold * 1.15 * g, up = g * g;
        // (narrow at the blowhole, wide and ragged above; a blue whale's stands as a column; the wind takes it)
        puff(n, _p.x + X, y, _p.z + Z, { v: [Math.sin(a.hd) * a.v * 0.5, v, Math.cos(a.hd) * a.v * 0.5], out: v * (tall ? 0.02 + 0.07 * up : 0.03 + 0.2 * up), wide: 0.03 * j.h, size: 0.05 * j.h + 0.05, grow: (0.13 + (tall ? 0.05 : 0.21) * up) * j.h, life: tall ? 5 : w ? 3 : j.secs, hold, fall: w ? 0.9 : 1.2, thick: w ? 0.4 : 0.3, wind, sea: a.sea });
    }
}

// ---------- once a frame (main.js) ----------
// cam: the camera's place in the frame the game is in; t: the sea's time
export function openSeaFrame(cam, dt, t) {
    if (!SEALIFE.on || /[?&](noenv|nosealife)\b/.test(location.search)) { close(); return; }
    if (tier !== tierNow()) { close(); tier = tierNow(); }
    if (!SEALIFE.V) SEALIFE.V = open();
    const V = SEALIFE.V, I = V.isle; T = t; wetU.t.value = t % 1000; if ((nearT -= dt) <= 0) { nearT = 3; near.clear(); }
    if (Math.abs(cam.x - I.X) > MOVE || Math.abs(cam.z - I.Z) > MOVE) { const x = Math.round(cam.x / 100) * 100, z = Math.round(cam.z / 100) * 100, dx = I.X - x, dz = I.Z - z; I.X = x; I.Z = z; if (SEALIFE.W) SEALIFE.W.move((a, b) => ({ x: a + dx, z: b + dz })); }
    // nothing of the sea is looked for from far up
    V.near = cam.y < 3000 ? 0 : 1e6;
    sprayFrame(dt, seaTier().spray);
    creaturesFrame(V, cam, dt);
    const c = V.creatures.cost, s = sprayCost(); if (c) SEALIFE.cost = { drawn: c.drawn, draws: c.draws + s.draws, triangles: c.triangles + s.triangles };
}
// a new flat frame (main.js reanchor): from A to F, turned by `turn`
export function shiftSeaLife(A, F, turn) {
    near.clear(); dropSpray(); JETS.length = 0;
    const V = SEALIFE.V; if (!V) return; const I = V.isle, X = I.X, Z = I.Z, m = mapPoint(A, F, X, Z); I.X = Math.round(m.x); I.Z = Math.round(m.z);
    if (SEALIFE.W) SEALIFE.W.move((x, z) => { const p = mapPoint(A, F, x + X, z + Z); return { x: p.x - I.X, z: p.z - I.Z }; }, turn);
}
// the sea's bottom and its surface at (x, z), for what else lives in it (flyfishview.js)
export { bottom as seaBottom, wave as seaWave };
// the animal met at (x, y, z) of the frame, within r metres (tick.js)
export function seaLifeAt(x, y, z, r) { const V = SEALIFE.V, W = SEALIFE.W; const a = V && W && W.groups.length ? W.hit(x - V.isle.X, y, z - V.isle.Z, r) : null; return a ? { a, k: a.k, wx: a.x + V.isle.X, wz: a.z + V.isle.Z } : null; }
