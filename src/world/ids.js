// ---------- stable IDs for places ----------
// Saves, missions and (later) ownership and discovery refer to places by these strings, never by list positions or
// names. Pure: no imports, so save.js can check and migrate them without loading the world.
//
// An ID is dot-separated lower-case words and numbers: <region>.<kind>.<number>[.<more>]. The home archipelago (the
// authored starting region, world/islands.js) has:
//   home.island.07         main island 7 of the chain (Home Key is home.island.00)
//   home.easy.07           the easy island beside main island 7
//   home.islet.07.1        the second islet on the way to main island 7 (islets have no strip)
//   home.strip.07          main island 7's airstrip
//   home.strip.easy.07     the easy island's airstrip
// Numbers are written with at least two digits; each place has exactly one ID.
// Before save version 5, the game numbered the islands in its own way: main island n was n, and the easy island
// beside main island m was LEGACY_EASY + m. legacyStrip() turns those numbers into IDs for the save migration.
export const LEGACY_EASY = 100;
export const ID_RE = /^[a-z][a-z0-9]*(\.[a-z0-9]+)+$/;
const pad = n => String(n).padStart(2, "0");
export const islandId = n => n >= LEGACY_EASY ? `home.easy.${pad(n - LEGACY_EASY)}` : `home.island.${pad(n)}`;
export const stripId = n => n >= LEGACY_EASY ? `home.strip.easy.${pad(n - LEGACY_EASY)}` : `home.strip.${pad(n)}`;
export const isletId = (n, j) => `home.islet.${pad(n)}.${j}`;
export const HOME_STRIP = stripId(0);
// an old save's island number as its strip's ID (null for anything that isn't a whole number)
export const legacyStrip = n => Number.isInteger(n) && n >= 0 ? stripId(n) : null;
const num = s => /^\d{2,}$/.test(s) && pad(+s) === s ? +s : null;
// what a home-region ID names: { kind: "island" | "strip" | "islet", n } with the island's number (LEGACY_EASY + m
// for an easy island), and j for an islet; null for anything else
export function parseHome(id) {
    if (typeof id !== "string") return null;
    const p = id.split(".");
    if (p[0] !== "home") return null;
    if (p.length === 3 && (p[1] === "island" || p[1] === "strip")) { const n = num(p[2]); return n === null || n >= LEGACY_EASY ? null : { kind: p[1], n }; }
    if (p.length === 3 && p[1] === "easy") { const m = num(p[2]); return m === null ? null : { kind: "island", n: LEGACY_EASY + m }; }
    if (p.length === 4 && p[1] === "strip" && p[2] === "easy") { const m = num(p[3]); return m === null ? null : { kind: "strip", n: LEGACY_EASY + m }; }
    if (p.length === 4 && p[1] === "islet" && /^[01]$/.test(p[3])) { const n = num(p[2]); return n === null || n >= LEGACY_EASY ? null : { kind: "islet", n, j: +p[3] }; }
    return null;
}
// how far along the chain a list of visited strips reaches: the highest main island among them (Home Key, 0, at least)
export function reachOf(visited) {
    let k = 0;
    if (Array.isArray(visited)) for (const id of visited) { const p = parseHome(id); if (p && p.kind === "strip" && p.n < LEGACY_EASY && p.n > k) k = p.n; }
    return k;
}

// The generated world's settlements (world/sites.js, step 5a-5): one at most in a terrain tile (level 9), named by
// that tile, so the ID never moves while the world's generator version stays the same:
//   gen.3.211.340          the settlement in tile (face 3, x 211, y 340)
//   gen.3.211.340.strip    its airstrip
export const GEN_LEVEL = 9;
export const genPlaceId = (face, x, y) => `gen.${face}.${x}.${y}`;
export const genStripId = (face, x, y) => `gen.${face}.${x}.${y}.strip`;
// what a generated ID names: { kind: "place" | "strip", face, x, y }; null for anything else
export function parseGen(id) {
    if (typeof id !== "string") return null;
    const p = id.split(".");
    if (p[0] !== "gen" || (p.length !== 4 && !(p.length === 5 && p[4] === "strip"))) return null;
    const n = 1 << GEN_LEVEL, v = p.slice(1, 4).map(s => /^(0|[1-9]\d*)$/.test(s) ? +s : -1);
    if (v[0] < 0 || v[0] > 5 || v[1] < 0 || v[1] >= n || v[2] < 0 || v[2] >= n) return null;
    return { kind: p.length === 5 ? "strip" : "place", face: v[0], x: v[1], y: v[2] };
}

// The authored islands (src/data/epic.js), by their keys, which never change:
//   epic.veilcrown             the island
//   epic.veilcrown.mere        another place on it (a strip of its own)
//   epic.veilcrown.strip.mere  a strip on it (the island's own strip too, by its key)
export const epicPlaceId = (isle, place = null) => place ? `epic.${isle}.${place}` : `epic.${isle}`;
export const epicStripId = (isle, place) => `epic.${isle}.strip.${place}`;
export const isEpic = id => typeof id === "string" && /^epic\.[a-z][a-z0-9]*(\.[a-z0-9]+){0,2}$/.test(id);
