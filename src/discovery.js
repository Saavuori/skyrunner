// ---------- discovery: what the player has found ----------
// The rules of the exploration map (docs/MASTER_PLAN_ADDENDUM.md, section 22): every place (island, practice island,
// islet) is Unknown, Sighted, Charted or Visited, by its stable ID (world/ids.js), and only ever moves up. Unknown
// places may carry a lead: a rumour of an island somewhere in an area, heard on landing at a strip.
//   Sighted   its coast came within sighting range in flight (height, visibility, night and its size decide the range)
//   Charted   a survey pass: flown near it, low, for a few seconds; its name, coastline, runway and approach are known
//   Visited   landed on its strip and stopped (save.visited keeps the strips, in order, as before)
// The numbers are in src/data/discovery.js. Pure functions over a save (or anything with places, leads and visited):
// no DOM, no three.js, so save.js migrates with them and the tests run them on plain objects. They are the only code
// that changes save.places and save.leads; the map and the HUD read them through level(), isLead() and aim().
// Only piloted flight calls survey() (tick.js, in the fixed physics steps): fast travel will reveal nothing.
// Geometry uses the deterministic maths (world/dmath.js), so a lead's area is the same in every browser.
import { CHART, LEADS, SIGHT, STATES } from "./data/discovery.js";
import { LEGACY_EASY, genPlaceId, genStripId, islandId, parseGen, parseHome, reachOf, stripId } from "./world/ids.js";
import { byId, island } from "./world/islands.js";
import { epicById, epicIsle, epicPlaces } from "./world/epic.js";
import { complete } from "./finds.js";
import { TAU, clamp, datan2, dcos, dsin, hashStr, hypot, rng } from "./world/dmath.js";

export const UNKNOWN = 0, SIGHTED = 1, CHARTED = 2, VISITED = 3;
export { STATES };

// the place an ID names, as the place's own ID: a strip's ID gives its island's; null for an ID that is no place
// (both asked many times a frame, by the HUD, the map and the sighting checks: the answers are kept, the IDs being few)
const PLACE_OF = new Map(), STRIP_OF = new Map();
const kept = (M, id, f) => { let v = M.get(id); if (v === undefined) { if (M.size > 4096) M.clear(); v = f(id); M.set(id, v); } return v; };
export const placeId = id => kept(PLACE_OF, id, id => {
    const p = parseHome(id);
    if (!p) { const e = epicById(id); if (e) return e.id; const g = parseGen(id); return g ? genPlaceId(g.face, g.x, g.y) : null; }
    return p.kind === "islet" ? id : islandId(p.n);
});
// the strip of a place (null for an islet)
export const stripOf = id => kept(STRIP_OF, id, id => {
    const p = parseHome(id);
    if (!p) { const e = epicById(id); if (e) return e.rw.id; const g = parseGen(id); return g ? genStripId(g.face, g.x, g.y) : null; }
    return p.kind === "islet" ? null : stripId(p.n);
});
// the island or islet itself (null if this world has no such place)
export const placeOf = id => { const p = placeId(id); return p ? byId(p) : null; };

// the discovery state of a place (or of a strip's island): a visited strip counts whatever places says
export function level(s, id) {
    const p = placeId(id);
    if (!p) return UNKNOWN;
    let lv = s.places && Number.isInteger(s.places[p]) ? s.places[p] : UNKNOWN;
    if (lv < VISITED && Array.isArray(s.visited)) { const st = stripOf(p); if (st && s.visited.includes(st)) lv = VISITED; }
    return lv;
}
// whether an unknown place has a lead
export const isLead = (s, id) => { const p = placeId(id); return !!p && level(s, p) === UNKNOWN && Array.isArray(s.leads) && s.leads.some(l => l.id === p); };
export const leadOf = (s, id) => { const p = placeId(id); return isLead(s, p) ? s.leads.find(l => l.id === p) : null; };

// Raise a place to state lv: false (and nothing changes) if it is already there or beyond, if lv isn't a state, if the
// place doesn't exist, or if lv is Visited and the place has no strip. Its lead goes once it is sighted.
export function raise(s, id, lv) {
    const p = placeId(id), pl = p && byId(p);
    if (!pl || !Number.isInteger(lv) || lv < SIGHTED || lv > VISITED) return false;
    if (lv === VISITED && !pl.rw) return false;
    if (level(s, p) >= lv) return false;
    s.places[p] = lv;
    if (Array.isArray(s.leads)) s.leads = s.leads.filter(l => l.id !== p);
    if (lv === VISITED && !s.visited.includes(pl.rw.id)) s.visited.push(pl.rw.id);
    return true;
}
// add a lead to an unknown place with a strip, heard at strip `from`: false if it is known or already a lead
export function addLead(s, id, from) {
    const p = placeId(id), pl = p && byId(p);
    if (!pl || !pl.rw || level(s, p) !== UNKNOWN || isLead(s, p)) return false;
    s.leads.push({ id: p, from: typeof from === "string" ? from : null });
    return true;
}
// the places a strip's locals talk about, most likely first: the next island along the chain, the island beside a
// practice strip, the practice islands beside this island and the next
export function rumours(strip) {
    if (parseGen(strip)) return GEN.rumours ? GEN.rumours(strip) : [];
    const p = parseHome(strip);
    if (!p || p.kind !== "strip") return [];
    const m = p.n >= LEGACY_EASY ? p.n - LEGACY_EASY : p.n;
    return [islandId(m + 1), islandId(m), islandId(LEGACY_EASY + m), islandId(LEGACY_EASY + m + 1)];
}
// Landing on a strip and stopping: it is visited, and the locals give leads to up to LEADS.perVisit unknown places.
// Returns { first: whether this is the first visit, leads: the places that became leads }
export function visit(s, strip) {
    const first = raise(s, strip, VISITED), leads = [];
    for (const id of rumours(strip)) {
        if (leads.length >= LEADS.perVisit) break;
        if (addLead(s, id, strip)) leads.push(placeId(id));
    }
    // word of the authored islands: once you have landed anywhere beyond Home Key, whatever else is talked about
    epicRumour(s, strip);
    return { first, leads };
}

// (one island at a time, in the list's order: the next is talked of once the last one told of has been seen)
function epicRumour(s, from) {
    let told = false;
    if (s.visited.length > 1) for (const p of epicPlaces()) { if (p.sub || !clued(s, p) || (p.word && !done(s, p.word)) || level(s, p.id) > UNKNOWN) continue; if (!p.word && !p.clue) { if (told) continue; told = true; } if (!isLead(s, p.id)) addLead(s, p.id, from); }
}
const done = (s, key) => !!epicIsle(key) && complete(s, epicIsle(key));
// An island on no chart (src/data/epic.js clue) is never talked of, nor marked when it is flown past, until every hidden
// thing on the island that holds its clue is found. Anyone who comes on it by themselves and lands has found it all the same.
export const clued = (s, pl) => !pl.clue || level(s, pl.id) > UNKNOWN || isLead(s, pl.id) || done(s, pl.clue);
// (word: the island that points to one that is there for all to see, but that nobody talks of before)
// the last hidden thing of an island found: the leads its clue gives, at once
export function followClue(s, key) { const out = []; for (const p of epicPlaces()) if ((p.clue === key || p.word === key) && !p.sub && addLead(s, p.id, null)) out.push(p.id); return out; }

// a new game: Home Key visited, and the locals' leads from its strip
export function newDiscovery(home) {
    const s = { places: {}, leads: [], visited: [] };
    visit(s, home);
    return { places: s.places, leads: s.leads };
}
// What an older save (before save version 6, which kept only the strips landed on) knew: every strip landed on is
// visited, every main island up to the farthest reached is charted (the game showed them all), the practice islands
// beside them and the islets between them were flown past (sighted), and a job's destination is charted, so the job
// aboard still flies. The leads come from the strip the plane stands on, as if it had just landed.
export function fromVisited(s) {
    const reach = reachOf(s.visited);
    s.places = {};
    s.leads = [];
    for (let k = 0; k <= reach; k++) {
        raise(s, islandId(k), CHARTED);
        raise(s, islandId(LEGACY_EASY + k), SIGHTED);
        for (const t of island(k).islets) raise(s, t.id, SIGHTED);
    }
    if (s.job && typeof s.job === "object" && typeof s.job.to === "string") raise(s, s.job.to, CHARTED);
    for (const id of s.visited) raise(s, id, VISITED);
    if (typeof s.at === "string") visit(s, s.at);
    return s;
}
// Keep a save's discovery consistent (save.js normalize()): every strip in visited is visited, leads of places since
// found or not in this world are dropped, and the next island along the chain (the default destination) is at least
// a lead, so the game always knows where to point.
export function settle(s) {
    for (const id of s.visited) if (placeId(id) && byId(placeId(id))) { const p = placeId(id); if ((s.places[p] | 0) < VISITED) s.places[p] = VISITED; }
    s.leads = s.leads.filter(l => l && byId(l.id) && level(s, l.id) === UNKNOWN);
    const next = islandId(reachOf(s.visited) + 1);
    if (level(s, next) === UNKNOWN) addLead(s, next, typeof s.at === "string" ? s.at : null);
    // a save from before the authored islands hears of them too
    epicRumour(s, typeof s.at === "string" ? s.at : null);
    return s;
}

// The generated world's places (world/fields.js) join in through hooks, so this module stays pure: rumours(strip),
// the settlements a generated strip's locals talk about; near(), the generated places worth checking in flight now
export const GEN = { rumours: null, near: null };
export function setGenDiscovery(rumoursFn, nearFn) { GEN.rumours = rumoursFn; GEN.near = nearFn; }

// ---------- in flight ----------
// the places worth checking: the main islands up to SIGHT.ahead beyond the farthest reached, the practice island
// beside each and the islets between them (built once per reach)
let cand = { top: -1, list: [] };
export function candidates(s) {
    const top = reachOf(s.visited) + SIGHT.ahead;
    if (cand.top !== top) {
        const list = [];
        for (let k = 0; k <= top; k++) { const is = island(k); list.push(is, island(LEGACY_EASY + k), ...is.islets); }
        // the authored islands, wherever along the chain you have got to; a hidden strip is only ever found by landing
        // there (src/finds.js)
        list.push(...epicPlaces().filter(p => !p.hidden));
        cand = { top, list };
    }
    return cand.list;
}
// how far from its coast a place of radius R can be sighted from height alt (m above the sea), with the weather's
// visibility visKm (km) and at night or not
export function sightRange(R, alt, { visKm = 0, night = false } = {}) {
    let r = SIGHT.base + SIGHT.perM * clamp(alt, 0, SIGHT.maxAlt);
    if (visKm > 0) r = Math.min(r, visKm * 1000 * SIGHT.visShare);
    if (night) r *= SIGHT.nightShare;
    return r * clamp(R / SIGHT.sizeRef, SIGHT.sizeMin, SIGHT.sizeMax);
}
// An authored island stands so high that it is seen from much further off: SIGHT.perTop m more for each metre of its top,
// as far as the weather lets you see at all. A second strip on one is seen from close by, and from above it
function epicSeen(pl, d, alt, { visKm = 0, night = false } = {}) {
    if (pl.sub) return d < SIGHT.sub && alt > pl.rw.elev - 10;
    let r = SIGHT.base + SIGHT.perM * clamp(alt, 0, SIGHT.maxAlt) + SIGHT.perTop * pl.top;
    if (visKm > 0) r = Math.min(r, visKm * 1000);
    return d <= (night ? r * SIGHT.nightShare : r);
}
// the distance from a point to a place's coast (its rim; 0 over it)
export const coastDist = (pl, x, z) => Math.max(0, hypot(pl.x - x, pl.z - z) - pl.R);
// a survey in progress: how long each place has been within charting reach (reset on leaving it)
export const newSurvey = () => ({});
// One look round from the aircraft at p (x, y: height above the sea, z) in conditions cond, dt seconds after the last
// (tick.js calls it every CADENCE s of flight, in the physics steps). Raises what it finds and returns the changes,
// [{ id, lv }], for the HUD to announce.
export function survey(s, live, p, cond = {}, dt = 0) {
    const out = [], gen = GEN.near ? GEN.near() : [];
    // (heights for a place up on an island are from its own ground)
    for (const pl of gen.length ? candidates(s).concat(gen) : candidates(s)) {
        const d = coastDist(pl, p.x, p.z), lv = level(s, pl.id);
        if (lv >= CHARTED || (pl.clue && !clued(s, pl))) { delete live[pl.id]; continue; }
        if (lv < SIGHTED && (pl.epic ? epicSeen(pl, d, p.y, cond) : d <= sightRange(pl.R, p.y, cond)) && raise(s, pl.id, SIGHTED)) out.push({ id: pl.id, lv: SIGHTED });
        if (d <= CHART.near && p.y <= CHART.maxAlt + (pl.sub ? pl.rw.elev : 0)) {
            live[pl.id] = (live[pl.id] || 0) + dt;
            if (live[pl.id] >= CHART.hold - 1e-9 && raise(s, pl.id, CHARTED)) { out.push({ id: pl.id, lv: CHARTED }); delete live[pl.id]; }
        } else delete live[pl.id];
    }
    return out;
}

// ---------- what the player may be shown ----------
// a lead's area: a circle of LEADS.r round a point up to LEADS.offset × LEADS.r from the place, fixed by its ID
export function leadArea(id) {
    const p = placeId(id), pl = p && byId(p);
    if (!pl) return null;
    const o = leadOffset(p);
    return { x: pl.x + o.dx, z: pl.z + o.dz, r: o.r };
}
// where a lead's area is from its place (metres, any flat frame): what a place far from home is placed by
export function leadOffset(id) {
    // (as wide as the island itself for a big one)
    const pl = epicById(id), R = pl ? Math.max(LEADS.r, pl.R) : LEADS.r, r = rng(hashStr(placeId(id), 0x1ead)), a = r() * TAU, d = r() * LEADS.offset * R;
    return { dx: dsin(a) * d, dz: dcos(a) * d, r: R };
}
// the compass bearing (degrees, 0 north, clockwise) from one point to another; north is -z
export const bearing = (x0, z0, x1, z1) => ((datan2(x1 - x0, -(z1 - z0)) * 180 / Math.PI) % 360 + 360) % 360;
export const compass = deg => ["N", "NE", "E", "SE", "S", "SW", "W", "NW"][Math.round(deg / 45) % 8];
// Where to point for a place with a strip (a destination), and what to call it, by what is known of it:
//   charted or visited: its name and its runway, exactly
//   sighted: "Uncharted island", the island's middle (you can see it, not its runway's details)
//   unknown: "Rumoured island", the middle of its lead's area, r m either way
export function aim(s, is) {
    const lv = level(s, is.id), easy = !!is.easy, gen = !!is.gen;
    if (lv >= CHARTED) return { lv, known: true, name: is.name, x: is.rw.x, z: is.rw.z, r: 0 };
    if (lv === SIGHTED) return { lv, known: false, name: gen ? "Uncharted settlement" : easy ? "Uncharted islet" : "Uncharted island", x: is.x, z: is.z, r: is.R };
    const L = leadArea(is.id);
    return { lv, known: false, lead: true, name: gen ? "Rumoured settlement" : easy ? "Rumoured islet" : "Rumoured island", x: L.x, z: L.z, r: L.r };
}
// how many places are in each state, and the leads
export function tally(s) {
    const n = { sighted: 0, charted: 0, visited: 0, leads: 0 };
    for (const v of Object.values(s.places || {})) if (v >= SIGHTED && v <= VISITED) n[STATES[v]]++;
    n.leads = (s.leads || []).filter(l => level(s, l.id) === UNKNOWN).length;
    return n;
}
