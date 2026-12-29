// ---------- saved games ----------
// Three save slots, each a versioned record that migrations bring up to date, with a backup of the last good copy
// beside it, plus the settings (shared by all slots: they belong to the device and the player, not to a game).
// No DOM and no three.js here: the store is anything with localStorage's getItem/setItem/removeItem, so the tests
// can run this on a plain object. progress.js holds the game's live save and calls this to read and write it.
//
// In the store (localStorage in the game):
//   skyrunner-v2              the settings, and which slot is in use
//   skyrunner-v2-slot0..2     each slot's game: version, savedAt and the fields of DEF that aren't settings
//   skyrunner-v2-slotN.bak    the slot as it was before the last write, if it was good then
//   skyrunner-v2-free0..2     free flying's own record beside each slot (src/free.js), in the same format, with its
//                             own .bak and .bad
//   skyrunner-v2-slotN.bad    the raw text of a slot that couldn't be read, kept so nothing is ever thrown away
//   skyrunner-islands-v1      the save before slots (version 1). Moved into slot 1 once, then left alone, so an
//                             older copy of the game (an old service-worker cache) still finds it
import { AIRCRAFT, START } from "./data/aircraft.js";
import { UPGRADES } from "./data/upgrades.js";
import { DEFAULT_PROFILE, PROFILES } from "./data/profiles.js";
import { HOME_STRIP, ID_RE, LEGACY_EASY, legacyStrip, reachOf } from "./world/ids.js";
import { GENERATOR_VERSION, WORLD_ID } from "./world/planet.js";
import { VERSION as SETTLEMENTS } from "./data/settlements.js";
import { fromVisited, newDiscovery, settle } from "./discovery.js";
import { cleanTracks } from "./tracks.js";
import { isFindId } from "./finds.js";
import { byId, islandOf } from "./world/islands.js";
import { payFor } from "./world/delivery.js";
import { cleanBases, newBases } from "./bases.js";

export const VERSION = 15, SLOTS = 3;
export const V1_KEY = "skyrunner-islands-v1", PREFS_KEY = "skyrunner-v2";
export const slotKey = n => `skyrunner-v2-slot${n}`, freeKey = n => `skyrunner-v2-free${n}`;
// The input settings: the curve (ui/curves.js), tilt steering, vibration and the touch layout (ui/layout.js)
export const INPUT = { sens: 1, expo: 0.6, dead: 0, padDead: 0.12, tilt: false, tiltCal: null, tiltSens: 1, haptics: true, layout: {} };
// The graphics effects (render/post.js): each null to follow the Graphics setting's tier, or the player's own choice
// (aa: "traa", "smaa", "fxaa" or "off"; ao, bloom, lens and clouds true or false; shadows, trees and grass a tier)
export const FX = { aa: null, ao: null, bloom: null, lens: null, clouds: null, shadows: null, trees: null, grass: null };
// a new game; invert, profile, hand, input, camera, fx (and gfx, gfxAuto, fps, beams, stats, dev and braked, which the game adds
// when it first needs them: missing means the default) are settings. `assist` (versions 1 and 2) is now the control profile:
// see withAssist()
// Places are stable IDs (world/ids.js): at is the strip the plane stands on, visited every strip landed on (in the
// order of the first landing), job.to the strip the cargo is for. worldId and generatorVersion say which world they
// are in (world/planet.js).
// Discovery (src/discovery.js, version 6): places, each place's state by its ID (1 sighted, 2 charted, 3 visited;
// missing: unknown); leads, the rumoured places [{ id, from: the strip it was heard at }]; tracks, the piloted flights
// (src/tracks.js); dest, the strip picked to fly to next (null: the next island along the chain).
// Deliveries (src/world/delivery.js, version 8): job, the load aboard, { to: its destination (always dest too), from:
// the strip its pay was quoted from, crates, pay }; trips, the deliveries made.
// Finds (src/finds.js, version 12): the hidden things found on the authored islands, by their IDs, in order.
// Airstrips (src/bases.js, version 10): bases, the strips owned by their strip IDs, each with its upgrades' IDs (Home
// Key from the start); home, the home base's strip ID; moves, the repositions made (fast travel between owned strips).
export const DEF = { coins: 0, up: Object.fromEntries(UPGRADES.map(u => [u.id, 0])), at: HOME_STRIP, visited: [HOME_STRIP], ...newDiscovery(HOME_STRIP), tracks: [], finds: [], paid: [], met: [], dest: null, worldId: WORLD_ID, generatorVersion: GENERATOR_VERSION, settlements: SETTLEMENTS, invert: false, profile: DEFAULT_PROFILE, hand: "right", input: INPUT, camera: { motion: 1 }, job: null, trips: 0, ...newBases(), best: { to: 0, ld: 0 }, clock: 9, plane: START, owned: [START] };
export const SETTINGS = ["invert", "profile", "hand", "input", "camera", "gfx", "gfxAuto", "fps", "beams", "stats", "fx", "dev", "braked"];
export const fresh = () => JSON.parse(JSON.stringify(DEF));
// the assists switch of versions 1 and 2, as the control profiles it became: on is Arcade, off is Pilot
const profileOf = assist => assist === false ? "pilot" : "arcade";
// save.assist still reads and switches the assists, through the profile: true while the profile is Arcade; setting
// it false picks Pilot (or keeps Simulation), true picks Arcade. Not stored: the profile is.
export function withAssist(s) {
    if (!s || typeof s !== "object") return s;
    Object.defineProperty(s, "assist", { configurable: true, enumerable: false, get() { return s.profile === "arcade"; }, set(v) { s.profile = v ? "arcade" : s.profile === "arcade" || !PROFILES[s.profile] ? "pilot" : s.profile; } });
    return s;
}
// version 13's Graphics settings: gfx is "auto" or a tier (src/data/graphics.js). Balanced is now Low; High is now Auto,
// which starts from High (gfxAuto.tier) until its test has run. The WebGL renderer is gone, and its setting with it.
function newGraphics(p) {
    if (p.gfx === "balanced") p.gfx = "low";
    else if (p.gfx === "high") { p.gfx = "auto"; p.gfxAuto = { tier: "high" }; }
    delete p.renderer;
    return p;
}
// the settings stored beside the slots (versions before 3 had assist instead of profile; before 4, no fx; before 13,
// other graphics settings)
export function migratePrefs(p) {
    if (!(p.version >= 3)) {
        if ("assist" in p) { if (!p.profile) p.profile = profileOf(p.assist); delete p.assist; }
        p.version = 3;
    }
    if (p.version === 3) { p.fx = Object.assign({}, FX, p.fx && typeof p.fx === "object" ? p.fx : {}); p.version = 4; }
    if (p.version < 13) { newGraphics(p); p.fx = Object.assign({}, FX, p.fx); p.version = 13; }
    return p;
}
// settings filled in from the defaults (a newer field missing from an older device's settings)
function fillSettings(s) {
    s.input = Object.assign(JSON.parse(JSON.stringify(INPUT)), s.input && typeof s.input === "object" ? s.input : {});
    if (!s.input.layout || typeof s.input.layout !== "object") s.input.layout = {};
    s.camera = Object.assign({ motion: 1 }, s.camera && typeof s.camera === "object" ? s.camera : {});
    s.fx = Object.assign({}, FX, s.fx && typeof s.fx === "object" ? s.fx : {});
    if (!PROFILES[s.profile]) s.profile = DEFAULT_PROFILE;
    return withAssist(s);
}

// Migrations: MIGRATE[v] turns a version-v record into version v + 1. A record without a version is version 1.
export const MIGRATE = {
    // 1 → 2: the same fields; it gains a version and the time it was saved (unknown for an old one)
    1: s => Object.assign(s, { version: 2, savedAt: s.savedAt || null }),
    // 2 → 3: the assists switch becomes the control profile (only a version-1 save still has it inside the slot;
    // later ones keep it with the settings, which migratePrefs() moves on)
    2: s => { if ("assist" in s) { if (!s.profile) s.profile = profileOf(s.assist); delete s.assist; } s.version = 3; return s; },
    // 3 → 4: the graphics effects became settings (kept with the settings, which migratePrefs() gives them); a slot's
    // game is unchanged
    3: s => { s.version = 4; return s; },
    // 4 → 5: island numbers become stable IDs (world/ids.js), so the world can grow without moving anyone. at (the
    // island the plane stood on) becomes its strip's ID; max (the farthest main island reached: every one up to it
    // counted as reached) and seen (the easy islands landed on) become visited, the strips landed on; the job's
    // destination becomes its strip's ID. The save also records its world. Anything that isn't a whole number is
    // left as it was, for problems() to find.
    4: s => {
        const whole = v => Number.isInteger(v) && v >= 0, visited = [], add = id => { if (id && !visited.includes(id)) visited.push(id); };
        if (whole(s.max)) { for (let k = 0; k <= Math.min(s.max, LEGACY_EASY - 1); k++) add(legacyStrip(k)); delete s.max; }
        if (Array.isArray(s.seen)) s.seen.forEach(n => add(legacyStrip(n)));
        if ("seen" in s) delete s.seen;
        const at = legacyStrip(s.at);
        if (at) { s.at = at; add(at); }
        s.visited = visited;
        if (s.job && typeof s.job === "object" && legacyStrip(s.job.to)) s.job.to = legacyStrip(s.job.to);
        s.worldId = WORLD_ID; s.generatorVersion = GENERATOR_VERSION;
        s.version = 5;
        return s;
    },
    // 5 → 6: discovery (src/discovery.js). Nothing is lost: every strip landed on is visited and its island with it;
    // every main island up to the farthest reached becomes charted, the practice islands and islets among them
    // sighted, a job's destination charted; leads come from the strip the plane stands on. The flight log starts
    // empty, and no destination is picked. A visited list that isn't a list is left for problems() to find.
    5: s => {
        if (Array.isArray(s.visited)) fromVisited(s); else { s.places = {}; s.leads = []; }
        s.tracks = []; s.dest = null;
        s.version = 6;
        return s;
    },
    // 6 → 7: Mission Control (since replaced: 7 → 8). The pilot's record starts with the deliveries already made counted
    // as Beginner contracts (MIGRATED_XP experience each), so nobody loses ground; qualifications are earned from here
    // on. A job aboard becomes a one-leg contract in hand, paying what it paid, with three flights to deliver it.
    6: s => {
        const trips = Number.isInteger(s.trips) && s.trips > 0 ? s.trips : 0;
        s.pilot = Object.assign(newPilot(), { missions: trips, xp: trips * MIGRATED_XP });
        s.contracts = [];
        const j = s.job;
        if (j && typeof j === "object" && typeof j.to === "string" && Number.isInteger(j.crates) && j.crates > 0) {
            const kind = MISSION_KINDS[j.kind] ? j.kind : "cargo", pay = j.crates * (Number.isFinite(j.rate) ? j.rate : 0), at = typeof s.at === "string" ? s.at : null;
            const L = { do: LEG_OF[kind], from: at, to: j.to, km: 0, obj: [], crates: j.crates, goods: typeof j.goods === "string" ? j.goods : "cargo", kind, pay, done: false, ok: null, paid: false };
            if (Number.isFinite(j.limit)) L.limit = j.limit;
            s.pilot.seq = 1;
            s.contracts.push({ id: "c1", tpl: "legacy", name: MISSION_KINDS[kind], cat: kind === "passengers" ? "pax" : kind === "medical" ? "medical" : kind === "glide" ? "tech" : "cargo", tier: 1, org: kind === "medical" ? "clinic" : kind === "passengers" ? "tours" : kind === "glide" ? "school" : "post",
                home: at, legs: [L], leg: 0, flights: 0, due: 3, bonus: 0, xp: 20, rep: 1, grants: null, effect: null });
            j.cid = "c1";
        }
        s.version = 7;
        return s;
    },
    // 7 → 8: the contract board gives way to deliveries (src/world/delivery.js): a destination and a load. The contract
    // in hand becomes the plain delivery: its next step's destination, with its load if the load is aboard or waits
    // here, and the pay worked out again by the new rules from the strip the plane stands on. A load aboard without a
    // contract stays aboard the same way. The contracts and the pilot's record go; coins, the deliveries made (trips),
    // aircraft, upgrades and discovery stay as they are.
    7: s => {
        const at = typeof s.at === "string" ? s.at : null, j = s.job && typeof s.job === "object" ? s.job : null;
        const c = Array.isArray(s.contracts) ? s.contracts[0] : null, L = c && Array.isArray(c.legs) && Number.isInteger(c.leg) ? c.legs[c.leg] : null;
        let to = null, crates = 0;
        if (j && typeof j.to === "string" && Number.isInteger(j.crates) && j.crates > 0) { to = j.to; crates = j.crates; }
        else if (L && typeof L.to === "string") {
            // a load leg's load not aboard yet: loaded here if it waits here, else the strip where it waits is next
            const load = Number.isInteger(L.crates) && L.crates > 0 && typeof L.from === "string";
            if (load && L.from !== at) to = L.from;
            else { to = L.to; if (load) crates = L.crates; }
        }
        if (to === at) { to = null; crates = 0; }
        const from = at && byId(at), dest = to && byId(to);
        s.job = crates && from && from.rw && dest && dest.rw ? { to, from: at, crates, pay: payFor(islandOf(at), dest, crates).total } : null;
        s.dest = to || (typeof s.dest === "string" && s.dest !== at ? s.dest : null);
        delete s.contracts; delete s.pilot;
        s.version = 8;
        return s;
    },
    // 8 → 9: the generated world's settlements (step 5a-5) have IDs a save may hold (gen.F.X.Y, from world/ids.js);
    // the save says which version of their placement (src/data/settlements.js) made them, so a later change to it can
    // carry them over. A version-8 save holds none yet.
    8: s => Object.assign(s, { settlements: SETTLEMENTS, version: 9 }),
    // 9 → 10: airstrip ownership and repositioning (src/bases.js). Home Key comes owned and is the home base; no other
    // strip is owned yet, and no reposition has been made. Nothing else changes.
    9: s => Object.assign(s, newBases(), { version: 10 }),
    // 10 → 11: the Floats upgrade (data/upgrades.js): not fitted. Nothing else changes.
    10: s => { s.up = Object.assign({}, s.up, { floats: (s.up && s.up.floats) || 0 }); s.version = 11; return s; },
    // 11 → 12: the authored islands' hidden things (src/finds.js): none found yet. (Word of the islands themselves comes
    // as a lead when the save is read: src/discovery.js settle.) Nothing else changes.
    11: s => Object.assign(s, { finds: [], version: 12 }),
    // 12 → 13: the Graphics settings change (migratePrefs() gives them); a slot's game is unchanged, but for the renderer
    // that a version-1 save still carries
    12: s => { delete s.renderer; s.version = 13; return s; },
    // 13 → 14: the big islands were gathered into four neighbourhoods and ten practice islands moved on to the ways between
    // them. Places, strips and finds are by ID and stay; a flight's path is drawn by position, and one flown before would
    // run through an island as if it had been flown there, or end in open sea. Such a track stays in the log with its path
    // put by (`was`), and only the point it started from on the map.
    13: s => {
        if (Array.isArray(s.tracks)) for (const t of s.tracks) if (movedUnder(t)) { t.was = t.pts; t.pts = t.pts.slice(0, 4); }
        s.version = 14;
        return s;
    },
    // 14 → 15: Stillwater has two more hidden things. paid: the islands whose bonus for all of them has been paid (it is
    // not paid twice): Stillwater's, to a game that had the six there were. met: the reefs' animals the HUD need not lead to again
    14: s => Object.assign(s, { paid: ["eye", "closed", "needle", "wreck", "low", "tracks"].every(k => Array.isArray(s.finds) && s.finds.includes(`epic.stillwater.find.${k}`)) ? ["stillwater"] : [], met: [], version: 15 }),
};
// (where the islands that moved in version 14 then came to stand, [east, south, radius] in metres: kept as they were, whatever moves later)
const MOVED_14 = [[35500, -9000, 6500], [29000, 9000, 4400], [9000, -23500, 5400], [25500, -30000, 5600], [8000, 17000, 5600], [20000, 29000, 5200], [-4000, 29000, 4200], [-18000, 8500, 4500], [-34000, 500, 5200], [-33000, 17500, 2700]];
const MOVED_14_IDS = /^(epic\.(blank|choir|emberhorn|winterhark|palesand|skyglass|stillwater|lanternwell|highshade|hacklestone)\b|home\.strip\.easy\.(0[4-9]|1[0-3])$)/;
function movedUnder(t) {
    if (!t || !Array.isArray(t.pts) || t.pts.length <= 4) return false;
    if (MOVED_14_IDS.test(t.from || "") || MOVED_14_IDS.test(t.to || "")) return true;
    // (a path's points are [x, z] in tens of metres, height, time)
    for (let i = 0; i + 1 < t.pts.length; i += 4) for (const [x, z, r] of MOVED_14) if ((t.pts[i] * 10 - x) ** 2 + (t.pts[i + 1] * 10 - z) ** 2 < r * r) return true;
    return false;
}
// (version 7's pilot's record, and what a job aboard before it was called as a contract and which leg it flew as)
const newPilot = () => ({ xp: 0, missions: 0, failed: 0, landings: [], quals: [], rep: {}, seq: 0 });
const MISSION_KINDS = { cargo: "Cargo delivery", passengers: "Passenger flight", medical: "Medicine run", glide: "Check flight" };
const LEG_OF = { cargo: "deliver", passengers: "pax", medical: "medical", glide: "glide" };
export const MIGRATED_XP = 20;
export function migrate(s) {
    if (!s || typeof s !== "object" || Array.isArray(s)) throw new Error("not a saved game");
    let v = Number.isInteger(s.version) ? s.version : 1;
    // a save from a newer game: read what this one knows of it, and don't write it back over the newer one
    if (v > VERSION) return Object.assign(s, { newer: v });
    while (v < VERSION) { s = MIGRATE[v](s); v = s.version; }
    return s;
}
// fill in whatever an older or hand-edited save lacks; fields this version doesn't know are kept as they are
export function normalize(s) {
    const d = fresh();
    s = Object.assign(d, s, { up: Object.assign(d.up, s.up), best: Object.assign(d.best, s.best) });
    if (!Array.isArray(s.owned) || !s.owned.length) s.owned = [START];
    if (!s.owned.includes(START)) s.owned.unshift(START);
    if (!AIRCRAFT[s.plane] || !s.owned.includes(s.plane)) s.plane = START;
    if (!Array.isArray(s.visited)) s.visited = [];
    // (free flying can start at a strip never landed on)
    if (typeof s.at === "string" && !s.visited.includes(s.at) && s.mode !== "free") s.visited.push(s.at);
    if (!s.places || typeof s.places !== "object" || Array.isArray(s.places)) s.places = {};
    if (!Array.isArray(s.leads)) s.leads = [];
    s.tracks = cleanTracks(s.tracks);
    if (!s.newer) s.finds = Array.isArray(s.finds) ? [...new Set(s.finds.filter(isFindId))] : [];
    if (!s.newer) for (const k of ["paid", "met"]) s[k] = Array.isArray(s[k]) ? [...new Set(s[k].filter(v => typeof v === "string"))] : [];
    if (s.dest === undefined) s.dest = null;
    // the load aboard goes where the plane is headed
    if (!s.newer && s.job && typeof s.job === "object" && typeof s.job.to === "string") s.dest = s.job.to;
    // discovery kept consistent with the strips landed on (a newer game's save is only read: its places stay as they are)
    if (!s.newer && s.visited.every(v => typeof v === "string") && validPlaces(s)) settle(s);
    // the strips owned, their upgrades, the home base and the repositions, as this version keeps them
    if (!s.newer) cleanBases(s);
    return fillSettings(s);
}
// the discovery fields are well formed: each place's state a whole number from 1 to 3 under an ID, each lead an ID
const validPlaces = s => Object.entries(s.places).every(([k, v]) => ID_RE.test(k) && Number.isInteger(v) && v >= 1 && v <= 3)
    && s.leads.every(l => l && typeof l === "object" && typeof l.id === "string" && ID_RE.test(l.id) && (l.from === null || typeof l.from === "string"));
// what is wrong with a save, beyond what normalize() fills in: an empty list for a good one
export function problems(s) {
    const out = [], fin = v => typeof v === "number" && Number.isFinite(v), whole = v => Number.isInteger(v) && v >= 0, id = v => typeof v === "string" && ID_RE.test(v);
    if (!fin(s.coins)) out.push("coins");
    // the places: a newer game may keep them otherwise, and this one only reads such a save (Home Key for a place it
    // doesn't know); a max left over from version 4 is one that wasn't a whole number
    if (!s.newer) {
        if (!id(s.at)) out.push("at");
        if (!s.visited.every(id)) out.push("visited");
        if ("max" in s) out.push("max");
        if (typeof s.worldId !== "string" || !whole(s.generatorVersion) || !whole(s.settlements)) out.push("world");
        if (!validPlaces(s)) out.push("places");
        if (s.dest !== null && !id(s.dest)) out.push("dest");
    }
    if (!whole(s.trips)) out.push("trips");
    if (!fin(s.clock)) out.push("clock");
    for (const u of UPGRADES) if (!Number.isInteger(s.up[u.id]) || s.up[u.id] < 0 || s.up[u.id] > u.cost.length) out.push("up." + u.id);
    if (!fin(s.best.to) || !fin(s.best.ld)) out.push("best");
    if (s.job !== null && (typeof s.job !== "object" || !(s.newer || id(s.job.to)) || !whole(s.job.crates) || ("pay" in s.job && !fin(s.job.pay)))) out.push("job");
    if (!s.owned.every(p => typeof p === "string")) out.push("owned");
    if (!s.newer && (!s.bases || typeof s.bases !== "object" || !Object.keys(s.bases).every(id) || !id(s.home) || !s.bases[s.home] || !Array.isArray(s.moves))) out.push("bases");
    return out;
}
// read a record's text: the save, or null when there is none or it can't be used
export function parse(text) {
    if (text == null) return null;
    try { const s = normalize(migrate(JSON.parse(text))); return problems(s).length ? null : s; } catch (e) { return null; }
}
// the part of the live save that belongs to the slot, and the part that is settings
const game = s => { const g = { version: VERSION, savedAt: new Date().toISOString() }; for (const k in s) if (!SETTINGS.includes(k) && k !== "version" && k !== "savedAt" && k !== "newer") g[k] = s[k]; return g; };
const settings = s => Object.fromEntries(SETTINGS.filter(k => s[k] !== undefined).map(k => [k, s[k]]));

// a store in memory: for the tests, and for browsers that refuse localStorage (some private modes)
export function memoryStore(init = {}) {
    const m = new Map(Object.entries(init));
    return { getItem: k => m.has(k) ? m.get(k) : null, setItem: (k, v) => void m.set(k, String(v)), removeItem: k => void m.delete(k), dump: () => Object.fromEntries(m) };
}

// key: where each slot's game is. Free flying (src/free.js) gives freeKey, and seed(rec): its first record for a slot whose
// full game is rec (null for none). It then never writes the slots themselves, but for a file the player imports.
export function saveStore(store, { key = slotKey, seed = null } = {}) {
    const get = k => { try { return store.getItem(k); } catch (e) { return null; } };
    const set = (k, v) => { try { store.setItem(k, v); return true; } catch (e) { return false; } };
    const read = (n, k = key) => parse(get(k(n))) || parse(get(k(n) + ".bak"));
    let prefs = null;
    try { prefs = JSON.parse(get(PREFS_KEY)); } catch (e) {}
    if (prefs && typeof prefs === "object") { const v = prefs.version; migratePrefs(prefs); if (v !== prefs.version) set(PREFS_KEY, JSON.stringify(prefs)); }
    if (!prefs || typeof prefs !== "object") {
        // the first start with slots: move a version-1 save, if there is one, into slot 1, and its settings out of it
        prefs = { version: VERSION, slot: 0 };
        const v1 = get(V1_KEY), old = parse(v1);
        if (old) { newGraphics(Object.assign(prefs, settings(old))); set(slotKey(0), JSON.stringify(game(old))); }
        else if (v1 != null) set(slotKey(0) + ".bad", v1);
        set(PREFS_KEY, JSON.stringify(prefs));
    }
    if (!(prefs.slot >= 0 && prefs.slot < SLOTS)) prefs.slot = 0;
    const api = {
        get slot() { return prefs.slot; },
        // a slot's game with the settings, ready to play; note says what happened if it had to be rescued
        load(n = prefs.slot) {
            const text = get(key(n)), s = parse(text);
            let note = "";
            if (s) return { save: fillSettings(Object.assign(s, settings(prefs))), note };
            const bak = parse(get(key(n) + ".bak"));
            if (text != null) {
                // damaged: keep the raw text aside, then fall back to the backup, or to a new game if there is none
                set(key(n) + ".bad", text);
                note = bak ? `Slot ${n + 1}'s save was damaged, so its backup${bak.savedAt ? " from " + new Date(bak.savedAt).toLocaleString() : ""} is back.` : `Slot ${n + 1}'s save was damaged and had no backup: it starts over (the damaged copy is kept).`;
            }
            const out = bak || (seed ? seed(read(n, slotKey)) : fresh());
            // write the rescue back at once, so the warning comes up once and not at every start
            if (text != null) set(key(n), JSON.stringify(game(out)));
            return { save: fillSettings(Object.assign(out, settings(prefs))), note };
        },
        // write the live save into its slot; the copy it replaces becomes the backup, if it was good
        persist(s, n = prefs.slot) {
            if (s.newer) return false;   // from a newer game: writing it back would lose what this one doesn't know
            Object.assign(prefs, settings(s), { slot: n });
            set(PREFS_KEY, JSON.stringify(prefs));
            const was = get(key(n));
            if (parse(was)) set(key(n) + ".bak", was);
            return set(key(n), JSON.stringify(game(s)));
        },
        // play another slot from now on (load() it to get its game)
        use(n) { prefs.slot = n; set(PREFS_KEY, JSON.stringify(prefs)); },
        // for the slot picker: null for an empty slot
        summary(n) {
            const s = read(n) || (seed && read(n, slotKey));
            return s && { visited: s.visited.length, finds: (s.finds || []).length, islands: reachOf(s.visited) + 1, coins: s.coins, plane: (AIRCRAFT[s.plane] || AIRCRAFT[START]).name, savedAt: s.savedAt, trips: s.trips };
        },
        // a slot as a file to keep or move to another device
        // (free flying's file holds its record and, as it stands, the full game in the slot)
        exportText(s) {
            const f = { game: "skyrunner", kind: "save", version: VERSION, exported: new Date().toISOString() }, full = seed && read(prefs.slot, slotKey);
            if (!seed) f.save = game(s); else { if (full) f.save = full.newer ? JSON.parse(get(slotKey(prefs.slot))) : game(full); f.free = game(s); }
            return JSON.stringify(f, null, 1);
        },
        // a file's text as a game (without the settings, which stay this device's own); throws with a reason
        importText(text) {
            let o;
            try { o = JSON.parse(text); } catch (e) { throw new Error("That file isn't a Farwing save."); }
            // free flying: its own record if the file has one, else a first record from the file's game; and the file's
            // game goes back into the slot with it (adopt)
            if (seed && o && o.free && typeof o.free === "object") {
                const s = parse(JSON.stringify(o.free));
                if (!s) throw new Error("That save is damaged.");
                if (s.newer) throw new Error("That save is from a newer version of the game: update this one first.");
                for (const k of SETTINGS) delete s[k];
                return Object.defineProperty(fillSettings(Object.assign(s, settings(prefs))), "full", { value: parse(JSON.stringify(o.save || null)) });
            }
            const raw = o && o.game === "skyrunner" ? o.save : o;
            if (!raw || typeof raw !== "object" || !("coins" in raw) || !("max" in raw || "visited" in raw)) throw new Error("That file isn't a Farwing save.");
            const s = normalize(migrate(JSON.parse(JSON.stringify(raw))));
            if (s.newer) throw new Error("That save is from a newer version of the game: update this one first.");
            const bad = problems(s);
            if (bad.length) throw new Error(`That save is damaged (${bad.join(", ")}).`);
            for (const k of SETTINGS) delete s[k];
            return seed ? Object.defineProperty(fillSettings(Object.assign(seed(s), settings(prefs))), "full", { value: s }) : fillSettings(Object.assign(s, settings(prefs)));
        },
        // an imported game into the slot in use
        adopt(s) {
            if (seed && s.full && !s.full.newer) { const k = slotKey(prefs.slot), was = get(k); if (parse(was)) set(k + ".bak", was); set(k, JSON.stringify(game(s.full))); }
            return api.persist(s);
        },
    };
    return api;
}
