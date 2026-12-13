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
//   skyrunner-v2-slotN.bad    the raw text of a slot that couldn't be read, kept so nothing is ever thrown away
//   skyrunner-islands-v1      the save before slots (version 1). Moved into slot 1 once, then left alone, so an
//                             older copy of the game (an old service-worker cache) still finds it
import { AIRCRAFT, START } from "./data/aircraft.js";
import { UPGRADES } from "./data/upgrades.js";

export const VERSION = 2, SLOTS = 3;
export const V1_KEY = "skyrunner-islands-v1", PREFS_KEY = "skyrunner-v2";
export const slotKey = n => `skyrunner-v2-slot${n}`;
// a new game; invert, assist, hand (and gfx, renderer and stats, which the game adds when it first needs them) are settings
export const DEF = { coins: 0, up: Object.fromEntries(UPGRADES.map(u => [u.id, 0])), at: 0, max: 0, invert: false, assist: true, hand: "right", job: null, trips: 0, best: { to: 0, ld: 0 }, clock: 9, seen: [], plane: START, owned: [START] };
export const SETTINGS = ["invert", "assist", "hand", "gfx", "renderer", "stats"];
export const fresh = () => JSON.parse(JSON.stringify(DEF));

// Migrations: MIGRATE[v] turns a version-v record into version v + 1. A record without a version is version 1.
const MIGRATE = {
    // 1 → 2: the same fields; it gains a version and the time it was saved (unknown for an old one)
    1: s => Object.assign(s, { version: 2, savedAt: s.savedAt || null }),
};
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
    if (!Array.isArray(s.seen)) s.seen = [];
    return s;
}
// what is wrong with a save, beyond what normalize() fills in: an empty list for a good one
export function problems(s) {
    const out = [], fin = v => typeof v === "number" && Number.isFinite(v), whole = v => Number.isInteger(v) && v >= 0;
    if (!fin(s.coins)) out.push("coins");
    if (!whole(s.at)) out.push("at");
    if (!whole(s.max)) out.push("max");
    if (!whole(s.trips)) out.push("trips");
    if (!fin(s.clock)) out.push("clock");
    for (const u of UPGRADES) if (!Number.isInteger(s.up[u.id]) || s.up[u.id] < 0 || s.up[u.id] > u.cost.length) out.push("up." + u.id);
    if (!fin(s.best.to) || !fin(s.best.ld)) out.push("best");
    if (s.job !== null && (typeof s.job !== "object" || !whole(s.job.to) || !whole(s.job.crates))) out.push("job");
    if (!s.owned.every(p => typeof p === "string")) out.push("owned");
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

export function saveStore(store) {
    const get = k => { try { return store.getItem(k); } catch (e) { return null; } };
    const set = (k, v) => { try { store.setItem(k, v); return true; } catch (e) { return false; } };
    let prefs = null;
    try { prefs = JSON.parse(get(PREFS_KEY)); } catch (e) {}
    if (!prefs || typeof prefs !== "object") {
        // the first start with slots: move a version-1 save, if there is one, into slot 1, and its settings out of it
        prefs = { version: VERSION, slot: 0 };
        const v1 = get(V1_KEY), old = parse(v1);
        if (old) { Object.assign(prefs, settings(old)); set(slotKey(0), JSON.stringify(game(old))); }
        else if (v1 != null) set(slotKey(0) + ".bad", v1);
        set(PREFS_KEY, JSON.stringify(prefs));
    }
    if (!(prefs.slot >= 0 && prefs.slot < SLOTS)) prefs.slot = 0;
    const api = {
        get slot() { return prefs.slot; },
        // a slot's game with the settings, ready to play; note says what happened if it had to be rescued
        load(n = prefs.slot) {
            const text = get(slotKey(n)), s = parse(text);
            let note = "";
            if (s) return { save: Object.assign(s, settings(prefs)), note };
            const bak = parse(get(slotKey(n) + ".bak"));
            if (text != null) {
                // damaged: keep the raw text aside, then fall back to the backup, or to a new game if there is none
                set(slotKey(n) + ".bad", text);
                note = bak ? `Slot ${n + 1}'s save was damaged, so its backup${bak.savedAt ? " from " + new Date(bak.savedAt).toLocaleString() : ""} is back.` : `Slot ${n + 1}'s save was damaged and had no backup: it starts over (the damaged copy is kept).`;
            }
            const out = bak || fresh();
            // write the rescue back at once, so the warning comes up once and not at every start
            if (text != null) set(slotKey(n), JSON.stringify(game(out)));
            return { save: Object.assign(out, settings(prefs)), note };
        },
        // write the live save into its slot; the copy it replaces becomes the backup, if it was good
        persist(s, n = prefs.slot) {
            if (s.newer) return false;   // from a newer game: writing it back would lose what this one doesn't know
            Object.assign(prefs, settings(s), { slot: n });
            set(PREFS_KEY, JSON.stringify(prefs));
            const was = get(slotKey(n));
            if (parse(was)) set(slotKey(n) + ".bak", was);
            return set(slotKey(n), JSON.stringify(game(s)));
        },
        // play another slot from now on (load() it to get its game)
        use(n) { prefs.slot = n; set(PREFS_KEY, JSON.stringify(prefs)); },
        // for the slot picker: null for an empty slot
        summary(n) {
            const s = parse(get(slotKey(n))) || parse(get(slotKey(n) + ".bak"));
            return s && { islands: s.max + 1, coins: s.coins, plane: (AIRCRAFT[s.plane] || AIRCRAFT[START]).name, savedAt: s.savedAt, trips: s.trips };
        },
        // a slot as a file to keep or move to another device
        exportText(s) { return JSON.stringify({ game: "skyrunner", kind: "save", version: VERSION, exported: new Date().toISOString(), save: game(s) }, null, 1); },
        // a file's text as a game (without the settings, which stay this device's own); throws with a reason
        importText(text) {
            let o;
            try { o = JSON.parse(text); } catch (e) { throw new Error("That file isn't a Sky Runner save."); }
            const raw = o && o.game === "skyrunner" ? o.save : o;
            if (!raw || typeof raw !== "object" || !("coins" in raw) || !("max" in raw)) throw new Error("That file isn't a Sky Runner save.");
            const s = normalize(migrate(JSON.parse(JSON.stringify(raw))));
            if (s.newer) throw new Error("That save is from a newer version of the game: update this one first.");
            const bad = problems(s);
            if (bad.length) throw new Error(`That save is damaged (${bad.join(", ")}).`);
            for (const k of SETTINGS) delete s[k];
            return Object.assign(s, settings(prefs));
        },
    };
    return api;
}
