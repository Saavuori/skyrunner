// ---------- the scoreboard ----------
// The results, on this device: a small plain record each, in the store under a key of their own (so no game's save is
// touched, and all three slots share one board), behind read() and add(), so that another source (one online, say) can be
// put beside it. A table is one challenge's points or one record's figures (src/data/challenges.js, records.js). No DOM.
//
// An entry: { t: table, v: the version of its rules, score, measure: the thing in words (challenges), parts, help: the
// control profile, name, date: "YYYY-MM-DD", game: BUILD, ac: aircraft }
import { CHALLENGES } from "./data/challenges.js";
import { RECORDS } from "./data/records.js";
import { RIVALS } from "./data/rivals.js";

export const BOARD_KEY = "skyrunner-v2-board", BOARD_VERSION = 1, TOP = 10, NAME_MAX = 12;
// the tables there are now
export const TABLES = [
    ...CHALLENGES.map(c => ({ id: c.id, v: c.v, name: c.name, tag: c.tag, unit: "pt", low: false, craft: false, challenge: true })),
    ...RECORDS.map(r => ({ id: r.id, v: r.v, name: r.name, tag: r.tag, unit: r.unit, low: r.low, craft: r.craft, challenge: false })),
];
export const table = id => TABLES.find(t => t.id === id) || null;

// a name as the board keeps it: one line, no control characters, at most NAME_MAX characters
export const cleanName = s => [...String(s ?? "").replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2060-\u206f]/g, " ").replace(/\s+/g, " ").trim()].slice(0, NAME_MAX).join("").trim();

// migrations of the board's own record: BOARD_MIGRATE[v] turns version v into v + 1
export const BOARD_MIGRATE = {};
const empty = () => ({ version: BOARD_VERSION, name: "", told: [], quiet: false, entries: [] });
const good = e => e && typeof e === "object" && typeof e.t === "string" && Number.isInteger(e.v) && Number.isFinite(e.score) && e.score >= 0;
// an entry with only what it may hold
function clean(e) {
    const o = { t: e.t, v: e.v, score: e.score, name: cleanName(e.name), date: /^\d{4}-\d\d-\d\d$/.test(e.date) ? e.date : "", game: Number.isInteger(e.game) ? e.game : 0, ac: typeof e.ac === "string" ? e.ac.slice(0, 16) : "", help: typeof e.help === "string" ? e.help.slice(0, 16) : "" };
    if (typeof e.measure === "string") o.measure = e.measure.slice(0, 40);
    if (["bronze", "silver", "gold", ""].includes(e.medal)) o.medal = e.medal;
    return o;
}
const rivals = id => (RIVALS[id] || []).map(([name, score, measure]) => ({ t: id, v: table(id).v, name, score, measure, cpu: true, date: "", ac: id === "inverted" || id === "loop" ? "loop" : "runner", help: "" }));
const order = T => (a, b) => (T && T.low ? a.score - b.score : b.score - a.score) || (a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
// The ten best of a table (kept by aircraft: of each aircraft), and each name's best, whatever its place, for the totals.
// Tables and versions this game doesn't know are kept as they are.
function trim(entries) {
    const groups = new Map();
    for (const e of entries) { const T = table(e.t), k = `${e.t}.${e.v}.${T && T.craft ? e.ac : ""}`; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(e); }
    const out = [];
    for (const [, list] of groups) {
        list.sort(order(table(list[0].t)));
        const names = new Set();
        list.forEach((e, i) => { const first = !names.has(e.name); names.add(e.name); if (i < TOP || first) out.push(e); });
    }
    return out;
}
export function parseBoard(text) {
    try {
        let o = JSON.parse(text);
        if (!o || typeof o !== "object" || !Array.isArray(o.entries)) return null;
        let v = Number.isInteger(o.version) ? o.version : 1;
        // (from a newer game: read what this one knows, and don't write over it)
        const newer = v > BOARD_VERSION;
        while (v < BOARD_VERSION) { o = BOARD_MIGRATE[v](o); v = o.version; }
        return { version: BOARD_VERSION, name: cleanName(o.name), told: Array.isArray(o.told) ? o.told.filter(t => typeof t === "string").slice(0, 40) : [], quiet: o.quiet === true, entries: o.entries.filter(good).map(clean), newer };
    } catch (e) { return null; }
}

// store: localStorage, or anything with getItem and setItem
export function makeBoard(store) {
    const load = () => { let t = null; try { t = store.getItem(BOARD_KEY); } catch (e) {} return (t != null && parseBoard(t)) || empty(); };
    const save = b => { if (b.newer) return; try { const t = store.getItem(BOARD_KEY); if (t != null && !parseBoard(t)) store.setItem(BOARD_KEY + ".bad", t); store.setItem(BOARD_KEY, JSON.stringify({ version: b.version, name: b.name, told: b.told, quiet: b.quiet, entries: b.entries })); } catch (e) {} };
    // (for reading only: parsed anew only when what is stored has changed. The line that counts along asks five times a second, in flight)
    let raw, kept = null;
    const look = () => { let t = null; try { t = store.getItem(BOARD_KEY); } catch (e) {} if (t !== raw || !kept) { raw = t; kept = load(); } return kept; };
    const now = (b, id) => b.entries.filter(e => e.t === id && e.v === table(id).v);
    const api = {
        get name() { return look().name; },
        // whether a result is still waiting for a name
        get unnamed() { return look().entries.some(e => !e.name); },
        // the line that counts along while a record is being flown: switched off in Settings
        get quiet() { return look().quiet; },
        setQuiet(q) { const b = load(); b.quiet = !!q; save(b); },
        // whether this is the first time challenge id is tried here (and from now on it is not)
        first(id) { const b = load(); if (b.told.includes(id)) return false; b.told.push(id); save(b); return true; },
        // the ten best of table id, the computer pilots (cpu: true) among them (kept by aircraft: of aircraft ac, or of all)
        read(id, ac = null) { return [...now(look(), id).filter(e => !ac || e.ac === ac), ...rivals(id)].sort(order(table(id))).slice(0, TOP); },
        // the best a person has flown (of aircraft ac, for a table kept by aircraft), or null
        best(id, ac = null) { const T = table(id); return now(look(), id).filter(e => !T.craft || !ac || e.ac === ac).sort(order(T))[0] || null; },
        // the one to beat next: the nearest above score (a person's best, null: none yet), or null at the top
        next(id, score) {
            const T = table(id), above = e => score === null || (T.low ? e.score < score : e.score > score);
            return [...rivals(id), ...now(look(), id)].filter(above).sort(order(T)).pop() || null;
        },
        // a result: { entry (as kept), rank: its place among the ten (0: not among them), record: it is the best now }
        add(rec) {
            const b = load(), T = table(rec.t), e = clean({ v: T.v, name: b.name, ...rec });
            if (!good(e)) return null;
            b.entries.push(e);
            const mine = now(b, e.t).filter(o => !T.craft || o.ac === e.ac).sort(order(T)), list = [...mine, ...rivals(e.t).filter(o => !T.craft || o.ac === e.ac)].sort(order(T)), at = list.indexOf(e);
            b.entries = trim(b.entries);
            save(b);
            // record: the best a person has flown; rank: its place among all that are shown (0: not among the ten)
            return { entry: e, rank: at < TOP ? at + 1 : 0, record: mine[0] === e && mine.length > 1 };
        },
        // the name from now on; results not yet named take it
        setName(name) {
            const b = load(), n = cleanName(name);
            b.name = n;
            for (const e of b.entries) if (!e.name) e.name = n;
            save(b);
            return n;
        },
        // the challenges' totals: for each name the sum of its best of each, the best first
        totals() {
            const by = new Map();
            for (const T of TABLES) if (T.challenge) for (const e of now(load(), T.id)) {
                if (!by.has(e.name)) by.set(e.name, {});
                const o = by.get(e.name); o[T.id] = Math.max(o[T.id] || 0, e.score);
            }
            return [...by].map(([name, o]) => ({ name, each: o, total: Object.values(o).reduce((a, x) => a + x, 0) })).sort((a, b) => b.total - a.total).slice(0, TOP);
        },
        // for an exported save
        dump() { const b = load(); return { version: b.version, name: b.name, entries: b.entries }; },
        // the board of an imported file, added to this one: nothing is thrown away, and the same result is not there twice
        merge(o) {
            const other = o && parseBoard(JSON.stringify(o));
            if (!other) return;
            const b = load(), key = e => [e.t, e.v, e.score, e.name, e.date, e.ac, e.game].join("|"), have = new Set(b.entries.map(key));
            for (const e of other.entries) if (!have.has(key(e))) { have.add(key(e)); b.entries.push(e); }
            if (!b.name) b.name = other.name;
            b.entries = trim(b.entries);
            save(b);
        },
    };
    return api;
}
