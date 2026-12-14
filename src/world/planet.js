// ---------- the planet: world identity, cube-sphere tiles and the flat local frames ----------
// docs/ARCHITECTURE.md ("World foundation") explains the frames and the ID scheme. In short:
//   - the planet is a sphere of radius WORLD.radius, seen as a cube whose six faces are each split into a quadtree of
//     tiles; a tile is (face, level, x, y), and its ID is that packed into one whole number (or written "f/l/x/y")
//   - tiles give places their identity and the global map; nothing flies or is drawn on the sphere (MASTER_PLAN_WORLD
//     decision 1): flight and rendering use a flat local frame, metres east (x) and south (z) of an anchor point,
//     with y up, and the frame maps to the sphere and back
// Pure (dmath and data only) and deterministic: the same tile, the same numbers, in every engine.
import { WORLD, LEVELS, HOME } from "../data/world.js";
import { PI, datan, datan2, dcos, dsin, hypot, stream as dstream } from "./dmath.js";

// ---------- world identity ----------
const hex8 = n => (n >>> 0).toString(16).padStart(8, "0");
export const WORLD_SEED = WORLD.seed >>> 0, GENERATOR_VERSION = WORLD.generatorVersion, DEFINITION_VERSION = WORLD.definitionVersion;
// a local world's ID: its seed (the online world's will come from the server)
export const WORLD_ID = `local-${hex8(WORLD_SEED)}`;
export const RADIUS = WORLD.radius;
export { LEVELS };
// a named random stream of this world for a tile (its packed ID or "f/l/x/y") or any other stable ID
export const worldStream = (tileId, name) => dstream(WORLD_SEED, GENERATOR_VERSION, tileId, name);

// ---------- cube faces ----------
// each face: its normal n, and the directions r (tile x grows) and u (tile y grows) across it; r × u = n.
// On the four faces round the equator r points east and u north.
const FACES = [
    { n: [1, 0, 0], r: [0, 0, -1], u: [0, 1, 0] },
    { n: [-1, 0, 0], r: [0, 0, 1], u: [0, 1, 0] },
    { n: [0, 1, 0], r: [1, 0, 0], u: [0, 0, -1] },
    { n: [0, -1, 0], r: [1, 0, 0], u: [0, 0, 1] },
    { n: [0, 0, 1], r: [1, 0, 0], u: [0, 1, 0] },
    { n: [0, 0, -1], r: [-1, 0, 0], u: [0, 1, 0] },
];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const norm = v => { const l = Math.sqrt(dot(v, v)); return [v[0] / l, v[1] / l, v[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
// the face a direction points through: its largest component (ties, on the cube's edges, go to x, then y, then z)
function faceOf(p) {
    const ax = Math.abs(p[0]), ay = Math.abs(p[1]), az = Math.abs(p[2]);
    if (ax >= ay && ax >= az) return p[0] >= 0 ? 0 : 1;
    if (ay >= az) return p[1] >= 0 ? 2 : 3;
    return p[2] >= 0 ? 4 : 5;
}
// tile grids are even in angle, not on the cube: a grid coordinate s in [-1, 1] sits at tan(s·π/4) on the face.
// Odd and exact at 0 and ±1, so tiles on either side of a face edge meet at exactly the same points.
function warp(s) { const a = s < 0 ? -s : s, w = a === 1 ? 1 : a === 0 ? 0 : dsin(a * PI / 4) / dcos(a * PI / 4); return s < 0 ? -w : w; }
function unwarp(w) { const a = w < 0 ? -w : w, s = a === 1 ? 1 : a === 0 ? 0 : datan(a) * 4 / PI; return w < 0 ? -s : s; }

// ---------- tile IDs ----------
// a tile: { face 0-5, level 0-LEVELS.max, x, y } with x, y in 0 .. 2^level − 1. Packed into one whole number below
// 2^53: ((face·32 + level)·2^22 + y)·2^22 + x
const B = 4194304;   // 2^22
export const MAX_LEVEL = LEVELS.max;
export function validTile(t) {
    if (!t || !Number.isInteger(t.face) || !Number.isInteger(t.level) || !Number.isInteger(t.x) || !Number.isInteger(t.y)) return false;
    const n = (1 << t.level);
    return t.face >= 0 && t.face < 6 && t.level >= 0 && t.level <= MAX_LEVEL && t.x >= 0 && t.x < n && t.y >= 0 && t.y < n;
}
export function encodeTile(t) {
    if (!validTile(t)) throw new Error(`not a tile: ${JSON.stringify(t)}`);
    return ((t.face * 32 + t.level) * B + t.y) * B + t.x;
}
export function decodeTile(id) {
    if (!Number.isInteger(id) || id < 0) throw new Error(`not a tile ID: ${id}`);
    const x = id % B, rest = Math.floor(id / B), y = rest % B, fl = Math.floor(rest / B), t = { face: Math.floor(fl / 32), level: fl % 32, x, y };
    if (!validTile(t)) throw new Error(`not a tile ID: ${id}`);
    return t;
}
export const tileKey = t => `${t.face}/${t.level}/${t.x}/${t.y}`;
export function parseTileKey(s) {
    const m = /^(\d)\/(\d{1,2})\/(\d+)\/(\d+)$/.exec(s), t = m && { face: +m[1], level: +m[2], x: +m[3], y: +m[4] };
    return t && validTile(t) ? t : null;
}
export const parentTile = t => t.level ? { face: t.face, level: t.level - 1, x: Math.floor(t.x / 2), y: Math.floor(t.y / 2) } : null;
export const childTiles = t => [0, 1, 2, 3].map(i => ({ face: t.face, level: t.level + 1, x: t.x * 2 + (i & 1), y: t.y * 2 + (i >> 1) }));

// The four tiles sharing an edge with t, at its level: [+x, +y, −x, −y] (east, north, west, south on the equator's
// faces). Across a face edge, the cell is folded over the cube's edge in whole numbers (centres at odd multiples of
// 1/n on a cube of half-size n), so it is exact.
export function neighbours(t) {
    const n = (1 << t.level), F = FACES[t.face], S = 2 * t.x + 1 - n, T = 2 * t.y + 1 - n;
    return [[2, 0], [0, 2], [-2, 0], [0, -2]].map(([ds, dt]) => {
        const s = S + ds, tt = T + dt;
        if (s > -n && s < n && tt > -n && tt < n) return { face: t.face, level: t.level, x: (s + n - 1) / 2, y: (tt + n - 1) / 2 };
        // the point beyond the edge, on the face's plane, then folded down onto the next face
        const p = [0, 1, 2].map(i => n * F.n[i] + s * F.r[i] + tt * F.u[i]);
        const over = ds ? F.r : F.u, ax = over.findIndex(v => v !== 0), nx = F.n.findIndex(v => v !== 0);
        const beyond = Math.abs(p[ax]) - n;
        p[ax] = Math.sign(p[ax]) * n;
        p[nx] -= Math.sign(p[nx]) * beyond;
        const f = faceOf(p), G = FACES[f], a = dot(p, G.r), b = dot(p, G.u);
        return { face: f, level: t.level, x: (a + n - 1) / 2, y: (b + n - 1) / 2 };
    });
}

// ---------- tiles and the sphere ----------
// a point of a tile, (fx, fy) in [0, 1] across it, as a unit vector; fx = fy = 0.5 is its centre
export function tileToUnit(t, fx = 0.5, fy = 0.5) {
    const n = (1 << t.level), F = FACES[t.face];
    const a = warp(2 * (t.x + fx) / n - 1), b = warp(2 * (t.y + fy) / n - 1);
    return norm([0, 1, 2].map(i => F.n[i] + a * F.r[i] + b * F.u[i]));
}
// the tile at a level holding a direction (any length), and where in it: { tile, fx, fy }
export function unitToTile(p, level) {
    const f = faceOf(p), F = FACES[f], d = dot(p, F.n), n = 1 << level;
    const s = (unwarp(dot(p, F.r) / d) + 1) / 2 * n, t = (unwarp(dot(p, F.u) / d) + 1) / 2 * n;
    const x = Math.min(n - 1, Math.max(0, Math.floor(s))), y = Math.min(n - 1, Math.max(0, Math.floor(t)));
    return { tile: { face: f, level, x, y }, fx: s - x, fy: t - y };
}

// ---------- flat local frames ----------
// A flat frame touching the sphere at an anchor: x metres east, z metres south (north is −z, as on the game's
// compass), y up. Points map to the sphere through the tangent plane (a gnomonic projection): within 100 km of the
// anchor a distance is off by less than 0.15%, far below what a pilot could see, and every point maps back exactly
// enough to find its tile. The floating origin (5a-3) moves the anchor; physics and drawing never see the sphere.
export function localFrame(anchor, R = RADIUS) {
    const p = norm(anchor), Y = [0, 1, 0];
    let e = cross(Y, p);
    if (dot(e, e) < 1e-24) e = [0, 0, -1];   // at a pole, east is chosen
    const east = norm(e), north = cross(p, east);
    const toUnit = (x, z) => norm([0, 1, 2].map(i => p[i] + x / R * east[i] - z / R * north[i]));
    const fromUnit = q => { const d = dot(q, p); return { x: R * dot(q, east) / d, z: -R * dot(q, north) / d }; };
    return {
        anchor: p, east, north, R, toUnit, fromUnit,
        tileAt: (x, z, level) => unitToTile(toUnit(x, z), level).tile,
        // a tile's centre (or any point of it) in this frame's metres
        tileCentre: (t, fx = 0.5, fy = 0.5) => fromUnit(tileToUnit(t, fx, fy)),
    };
}
// the authored home region's frame: the game's x, z today, with Home Key's centre at its anchor tile's centre
export const HOME_TILE = HOME.tile;
export const homeFrame = localFrame(tileToUnit(HOME.tile));
// latitude and longitude of a unit vector, in degrees (for the map and the docs; y is the polar axis, longitude 0 at
// +x, east towards −z)
export const latLon = q => ({ lat: datan2(q[1], hypot(q[0], q[2])) * 180 / PI, lon: datan2(-q[2], q[0]) * 180 / PI });
