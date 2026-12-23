import { hash2, u01, dsin, dcos, hypot, TAU, hashStr } from "./dmath.js";
import { island, landH } from "./islands.js";
import { epicIsle } from "./epic.js";
import { PLACES, SHORE } from "../data/sights.js";
import { SHAPES } from "../data/sightshapes.js";

// ---------- where the things to come upon stand ----------
// src/data/sights.js says what is where; this works out each piece's height and turn, what is solid, what can be stood on, and
// which plants make way. No three.js and no DOM here: the tests use it in Node, and the headset's game has the same in C#
// (held to tests/fixtures/sights.json). Everything is in metres from the middle of the island a place belongs to, so it moves
// with its island whatever frame the world is told in.
const DEG = Math.PI / 180;

// an island as these places see it: ground and water over the sea at a point from its middle, and its middle in the home frame
const isles = new Map();
export function sightIsle(key) {
    let I = isles.get(key);
    if (I) return I;
    if (typeof key === "string") { const e = epicIsle(key); if (!e) return null; I = { key, X: e.X, Z: e.Z, epic: e, ground: (x, z) => e.C.ground(x, z), water: (x, z) => e.C.water(x, z) }; }
    else { const is = island(key); I = { key, X: is.x, Z: is.z, is, ground: (x, z) => landH(is, is.x + x, is.z + z), water: (x, z) => landH(is, is.x + x, is.z + z) < 0 ? 0 : null }; }
    isles.set(key, I);
    return I;
}
// a piece where it stands: x, y, z of its foot, and its turn as (c, s): a point (px, py, pz) of the model is at
// (x + px c + pz s, y + py, z - px s + pz c)
function stand(I, p) {
    const [x, z] = p.at, y = p.y !== undefined ? p.y : p.wy !== undefined ? (I.water(x, z) ?? I.ground(x, z)) + p.wy : I.ground(x, z) + (p.dy || 0), h = p.hdg * DEG;
    return { model: p.model, x, y, z, hdg: p.hdg, c: -dcos(h), s: dsin(h), shape: SHAPES[p.model] };
}
const made = new Map();
export function sightPlace(P) {
    let q = made.get(P.id);
    if (!q) { const I = sightIsle(P.island); made.set(P.id, q = { P, I, X: I.X + P.at[0], Z: I.Z + P.at[1], pieces: P.pieces.map(p => stand(I, p)) }); }
    return q;
}
export const sightPlaces = () => PLACES.map(sightPlace);
// (?nosights leaves the places out, for a picture of the island before them)
export const SIGHTS_OFF = typeof location !== "undefined" && /[?&]nosights\b/.test(location.search || "");
export const placesOf = key => SIGHTS_OFF ? [] : PLACES.filter(P => P.island === key).map(sightPlace);
export const shoreOf = key => SHORE.filter(L => L.island === key);

// a point (from the island's middle) in a piece's own frame
const into = (q, x, z) => { const dx = x - q.x, dz = z - q.z; return [dx * q.c - dz * q.s, dx * q.s + dz * q.c]; };
// is the point within `m` of something solid in the place?
export function placeSolid(T, x, y, z, m = 0) {
    for (const q of T.pieces) {
        if (Math.abs(x - q.x) > q.shape.r + m || Math.abs(z - q.z) > q.shape.r + m || y - q.y > q.shape.top + m) continue;
        const [a, b] = into(q, x, z), h = y - q.y;
        for (const s of q.shape.solids) if (a > s[0] - m && a < s[3] + m && h > s[1] - m && h < s[4] + m && b > s[2] - m && b < s[5] + m) return q;
        // (a floor is as solid as a wall to what comes flying)
        for (const f of q.shape.floors) if (a > f[0] - m && a < f[2] + m && b > f[1] - m && b < f[3] + m) { const k = floorAt(f, a, b); if (h > k - 0.2 - m && h < k + m) return q; }
    }
    return null;
}
const floorAt = (f, a, b) => { const k = f[6] ? (b - f[1]) / (f[3] - f[1]) : (a - f[0]) / (f[2] - f[0]); return f[4] + (f[5] - f[4]) * Math.min(1, Math.max(0, k)); };
// the highest floor of the place at a point that is no higher than `top`, or null (a floor carries a foot EDGE m past its end:
// nobody falls between two lengths of a boardwalk)
const EDGE = 0.08;
export function placeFloor(T, x, z, top = Infinity) {
    let best = null;
    for (const q of T.pieces) {
        if (Math.abs(x - q.x) > q.shape.r + EDGE || Math.abs(z - q.z) > q.shape.r + EDGE) continue;
        const [a, b] = into(q, x, z);
        for (const f of q.shape.floors) if (a >= f[0] - EDGE && a <= f[2] + EDGE && b >= f[1] - EDGE && b <= f[3] + EDGE) { const y = q.y + floorAt(f, a, b); if (y <= top && (best === null || y > best)) best = y; }
    }
    return best;
}
// what an aircraft's point has met, in the home frame: the place, or null
export function sightHit(x, y, z, m = 0) {
    for (const T of sightPlaces()) if (Math.abs(x - T.X) < T.P.r + 8 && Math.abs(z - T.Z) < T.P.r + 8 && placeSolid(T, x - T.I.X, y, z - T.I.Z, m)) return T;
    return null;
}

const segD = (x, z, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], k = Math.min(1, Math.max(0, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1))); return hypot(x - a[0] - dx * k, z - a[1] - dz * k); };
export const pathD = (P, x, z) => { let d = 1e9; const L = P.path ? P.path.line : []; for (let i = 1; i < L.length; i++) d = Math.min(d, segD(x, z, L[i - 1], L[i])); return d; };
// does something growing at a point (from the island's middle), reaching `m` m round itself, stand in the way of a place?
export function inSight(key, x, z, m = 0, list = PLACES) {
    for (const P of list) {
        if (P.island !== key || Math.abs(x - P.at[0]) > P.r + 20 || Math.abs(z - P.at[1]) > P.r + 20) continue;
        for (const p of P.pieces) if (hypot(x - p.at[0], z - p.at[1]) < SHAPES[p.model].r * 0.86 + m) return P;
        if (pathD(P, x, z) < P.path?.w * 0.5 + 0.35 + m * 0.6) return P;
        for (const c of P.clear || []) if (hypot(x - c[0], z - c[1]) < c[2] + m) return P;
    }
    return null;
}
// the places that reach into a square of an island (from its middle), and the trees that stand in them: [x, z, size, model]
export const sightsNear = (key, x0, z0, size, m = 20) => SIGHTS_OFF ? [] : PLACES.filter(P => P.island === key && P.at[0] > x0 - P.r - m && P.at[0] < x0 + size + P.r + m && P.at[1] > z0 - P.r - m && P.at[1] < z0 + size + P.r + m);
export function sightTree(P) { if (!P.tree) return null; const q = sightPlace(P).pieces[P.tree.piece], [a, b] = P.tree.at; return { x: q.x + a * q.c + b * q.s, z: q.z - a * q.s + b * q.c, s: P.tree.s, model: P.tree.model }; }
// the bushes and saplings round a place, each { x, z, y, model, s, yaw, tint 0..1 }
const GROW = ["bush_berry", "bush_juniper", "sapling_birch", "bush_rose", "bush_juniper", "sapling_birch"];
export function growth(P) {
    if (!P.grow) return [];
    const [gx, gz, from, to, n] = P.grow, I = sightIsle(P.island), out = [], S = hashStr(P.id);
    for (let i = 0; out.length < n && i < n * 8; i++) {
        const a = u01(hash2(i, 1, S)) * TAU, d = from + (to - from) * u01(hash2(i, 2, S)), x = gx + dcos(a) * d, z = gz + dsin(a) * d, y = I.ground(x, z);
        if (y < 0.9 || inSight(P.island, x, z, 0.35) || out.some(o => hypot(o.x - x, o.z - z) < 1)) continue;
        out.push({ x, y, z, model: GROW[Math.floor(u01(hash2(i, 3, S)) * GROW.length)], s: 0.6 + 0.45 * u01(hash2(i, 4, S)), yaw: u01(hash2(i, 5, S)) * TAU, tint: u01(hash2(i, 6, S)) });
    }
    return out;
}
// where each animal of an entry of SHORE lives, from the island's middle: [x, ground, z, 0..1, 0..1]
export function homes(L) {
    const I = sightIsle(L.island), S = hashStr(L.id), out = [], gap = L.kind === "crab" ? 1.5 : L.kind === "turtle" ? 4 : 0.5;
    for (let i = 0; out.length < L.n && i < L.n * 60; i++) {
        const a = u01(hash2(i, 11, S)) * TAU, d = Math.sqrt(u01(hash2(i, 12, S))) * L.r, x = L.at[0] + dcos(a) * d, z = L.at[1] + dsin(a) * d, y = I.ground(x, z);
        if (L.where && (y < L.where[0] || y > L.where[1])) continue;
        if (L.deep && (-y < L.deep[0] || -y > L.deep[1])) continue;
        if (!L.where && !L.deep && y < 0.8) continue;
        if (L.where && inSight(L.island, x, z, L.kind === "crab" ? 0.3 : 0.8)) continue;
        if (out.some(o => hypot(o[0] - x, o[2] - z) < gap)) continue;
        out.push([x, y, z, u01(hash2(i, 13, S)), u01(hash2(i, 14, S))]);
    }
    return out;
}
