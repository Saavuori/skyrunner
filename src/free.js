// ---------- free flying's own progress ----------
// Free flying (src/mode.js) keeps where you stand and what you have found in a record of its own beside each save slot
// (save.js freeKey), in the same format as a saved game, so the same checks, backups and migrations look after it. The
// slot itself, with the full game's coins, upgrades, aircraft and deliveries, is only read, once, to start the record
// from the places that game had already found; free flying never writes to it.
// No DOM and no three.js: the tests run this on plain objects.
import { AIRCRAFT, START } from "./data/aircraft.js";
import { UPGRADES } from "./data/upgrades.js";
import { OPEN_ISLES } from "./data/mode.js";
import { EASY_NAMES, NAMES } from "./data/islands.js";
import { LEGACY_EASY, epicPlaceId, islandId } from "./world/ids.js";
import { newBases } from "./bases.js";
import { CHARTED, raise } from "./discovery.js";
import { VERSION, fresh, parse } from "./save.js";

// what a new record takes over from the full game in the slot
const TAKEN = ["at", "visited", "places", "leads", "finds", "tracks", "best", "clock", "plane", "trips"];

// a record as free flying plays it: every aircraft there, as built, with an empty hold; nothing earned, owned or under
// way; and every ordinary island and practice strip charted, with the islands of OPEN_ISLES. The other hidden islands are
// left to be found.
// (trips counts the landings here: the weather changes with it, as it does with the full game's deliveries)
export function asFree(s) {
    Object.assign(s, newBases(), { mode: "free", coins: 0, up: Object.fromEntries(UPGRADES.map(u => [u.id, 0])), owned: Object.keys(AIRCRAFT), job: null });
    if (!AIRCRAFT[s.plane]) s.plane = START;
    if (s.newer) return s;
    NAMES.forEach((_, k) => raise(s, islandId(k), CHARTED));
    EASY_NAMES.forEach((_, k) => raise(s, islandId(LEGACY_EASY + k), CHARTED));
    for (const k in OPEN_ISLES) raise(s, epicPlaceId(k), CHARTED);
    return s;
}
// the first record for a slot: rec is the full game in it, or null for an empty one
export function newFree(rec = null) {
    const s = fresh();
    if (rec) for (const k of TAKEN) if (rec[k] !== undefined) s[k] = JSON.parse(JSON.stringify(rec[k]));
    s.owned = Object.keys(AIRCRAFT);
    return asFree(parse(JSON.stringify(Object.assign({ version: VERSION }, s))) || fresh());
}
