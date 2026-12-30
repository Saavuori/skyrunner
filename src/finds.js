// ---------- finds: the hidden things of the authored islands ----------
// The rules, apart from how they look (world/epicfinds.js) and how the map shows them (ui/atlas.js). Each island lists its
// hidden things (src/data/epic.js finds); a save keeps the ones found, by their IDs (epic.<island>.find.<key>), in the
// order they were found. A thing is found by flying through it (or through a row of gates, one after another), by coming near and low enough (some
// only at certain hours), by seeing the animal, or by landing there; it
// pays its coins once, and all of an island's finds pay a bonus once more. The atlas gives hints for the ones not found
// yet, HINTS at first and one more for each find, in the island's own order.
// Pure functions over a save (anything with finds and coins): no DOM, no three.js. tick.js calls look() in the fixed
// physics steps, like the survey (src/discovery.js), so the same flight finds the same things at any frame rate.
import { epicIsles } from "./world/epic.js";
import { dcos, dsin, hypot } from "./world/dmath.js";

export const HINTS = 2;
const RAD = 3.141592653589793 / 180;
export const findId = (isle, f) => `epic.${isle.key}.find.${f.id}`;
export const isFindId = id => typeof id === "string" && /^epic\.[a-z][a-z0-9]*\.find\.[a-z0-9]+$/.test(id);
export const has = (s, isle, f) => Array.isArray(s.finds) && s.finds.includes(findId(isle, f));
export const foundOf = (s, isle) => isle.D.finds.filter(f => has(s, isle, f));
export const complete = (s, isle) => isle.D.finds.length > 0 && isle.D.finds.every(f => has(s, isle, f));
// the finds the atlas may hint at now: the first few not found, in the island's order
export function hints(s, isle) {
    const left = isle.D.finds.filter(f => !has(s, isle, f));
    return left.slice(0, HINTS + Math.min(2, Math.floor(foundOf(s, isle).length / 3)));
}
// a row of gates flown one after another, either way, within so many seconds: how far along it a flight is. runs: what
// the caller keeps of this for one flight (a plain object), t: its clock (s)
function through(isle, f, p, q, runs, t) {
    const n = f.gates.length, k = findId(isle, f), r = runs[k] || (runs[k] = { next: -1, way: 0, t0: 0 });
    if (r.way && t - r.t0 > f.within) r.way = 0;
    for (let i = 0; i < n; i++) {
        if (!passes(isle, Object.assign({ how: "gate" }, f.gates[i]), p, q)) continue;
        // (the wrong gate at either end starts the row afresh from there)
        if (r.way && i === r.next) r.next += r.way;
        else if (i === 0 || i === n - 1) { r.way = i ? -1 : 1; r.next = i + r.way; r.t0 = t; }
        else r.way = 0;
        if (r.way && (r.next < 0 || r.next >= n)) { r.way = 0; return true; }
    }
    return false;
}
// where the flight from p to q crossed the plane of a gate at (x, z), square to its heading hdg: how far off its middle (side)
// and how high (y), and how far along from p to q (t); null if it did not. The challenges' gates use it too (src/challenges.js)
export function crossed(x, z, hdg, p, q) {
    const nx = dsin(hdg * RAD), nz = -dcos(hdg * RAD), a = (p.x - x) * nx + (p.z - z) * nz, b = (q.x - x) * nx + (q.z - z) * nz;
    if (a === b || a > 0 === b > 0) return null;
    const t = a / (a - b), cx = p.x + (q.x - p.x) * t - x, cz = p.z + (q.z - p.z) * t - z;
    return { t, side: cx * -nz + cz * nx, y: p.y + (q.y - p.y) * t, forward: b > a };
}
// whether the flight from p to q (home frame, y over the sea) went through a gate, or passed near enough to a thing.
// clock: the hour of the day; runs, t: see through()
export function passes(isle, f, p, q, { night = false, seen = null, clock = 12, runs = null, t = 0 } = {}) {
    const x = isle.X + f.at[0], z = isle.Z + f.at[1];
    if (f.how === "run") return !!runs && through(isle, f, p, q, runs, t);
    if (f.how === "gate") { const c = crossed(x, z, f.hdg, p, q); return !!c && c.side >= -f.w && c.side <= f.w && c.y >= f.y[0] && c.y <= f.y[1]; }
    // seen by the pilot: the animals of that species near enough lately (src/life/creatures.js says which)
    if (f.how === "see") return !!seen && seen.has(f.species);
    if (f.how !== "near" || (f.night && !night) || (f.hours && (clock < f.hours[0] || clock > f.hours[1]))) return false;
    if (hypot(q.x - x, q.z - z) > f.r) return false;
    if (f.below !== undefined && q.y > f.below) return false;
    if (f.agl !== undefined && q.y - Math.max(0, isle.C.ground(f.at[0], f.at[1])) > f.agl) return false;
    return true;
}
// record a find: false if it is already there. Pays its coins, and the island's bonus with the last one: { f, isle, coins, all }
export function record(s, isle, f) {
    if (has(s, isle, f)) return null;
    if (!Array.isArray(s.finds)) s.finds = [];
    s.finds.push(findId(isle, f));
    // (the bonus for all of an island's finds is paid once, also when more are added to it later)
    const all = complete(s, isle), pays = all && !(Array.isArray(s.paid) && s.paid.includes(isle.key)), coins = f.coins + (pays ? isle.D.complete.coins : 0);
    if (pays) (Array.isArray(s.paid) ? s.paid : (s.paid = [])).push(isle.key);
    s.coins += coins;
    return { f, isle, coins, all };
}
// one look round from the aircraft, flown from p to q since the last: what it found
export function look(s, p, q, cond) {
    const out = [];
    for (const isle of epicIsles) {
        if (Math.abs(q.x - isle.X) > isle.D.R + 800 || Math.abs(q.z - isle.Z) > isle.D.R + 800) continue;
        for (const f of isle.D.finds) if (!has(s, isle, f) && passes(isle, f, p, q, cond)) out.push(record(s, isle, f));
    }
    return out;
}
// landing at a strip (its ID): the find that is that place
export function landed(s, strip) {
    for (const isle of epicIsles) for (const pl of isle.places) if (pl.rw.id === strip) for (const f of isle.D.finds) if (f.how === "land" && pl.id === `epic.${isle.key}.${f.place}` && !has(s, isle, f)) return record(s, isle, f);
    return null;
}
