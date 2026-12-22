// ---------- your airstrips: buying, owning, upgrading, selling, and repositioning between them ----------
// docs/MASTER_PLAN_ADDENDUM.md sections 25 and 26 (Releases 5 and 6), built in a simplified form: a strip you have
// landed at can be bought for a price from its size, kind and facilities; every strip you own earns a little and
// costs a little each delivery you complete anywhere, gives a bonus on deliveries that start or end there, repairs
// the gear free and takes up to two upgrades; you can sell it back, pick one as home base, and reposition the
// aircraft between your strips for coins and game time. The numbers are in src/data/bases.js.
// Pure functions over a save (anything with coins, bases, home, moves, visited, places, job, at): no DOM, no
// three.js, so save.js cleans saves with them and the tests run them on plain objects. Each action checks all its
// conditions before it changes anything, and changes the save in one go: a stale or repeated tap does nothing.
//
// In the save: bases, the strips owned by their strip IDs, each with the list of its upgrades' IDs
// ({ "home.strip.00": [], "gen.3.211.340.strip": ["hangar", "lights"] }); home, the home base's strip ID; moves, the
// repositions made, newest last: { from, to, km, cost, h (hours it took), hr (the hour it left), ac }.
import { BONUS, FIXES, INCOME, KINDS, MAX_FIXES, PRICE, REPOSITION, UPKEEP } from "./data/bases.js";
import { STRIPS } from "./data/services.js";
import { LIT } from "./data/settlements.js";
import { AIRCRAFT, START } from "./data/aircraft.js";
import { HOME_STRIP, ID_RE } from "./world/ids.js";
import { byId } from "./world/islands.js";
import { kmBetween } from "./world/delivery.js";
import { VISITED, level } from "./discovery.js";

export const FIX = Object.fromEntries(FIXES.map(f => [f.id, f]));
// a new game's ownership: Home Key, yours from the start, and home
export const newBases = () => ({ bases: { [HOME_STRIP]: [] }, home: HOME_STRIP, moves: [] });

// ---------- what a strip is ----------
// the kind of a strip (a key of KINDS): its settlement's tier, an island's own strip, or a practice strip
export const kindOf = is => is.gen ? is.tier : is.easy ? "practice" : "island";
// the facilities a strip has of its own (src/data/services.js; a generated settlement's from its tier)
export const ownFacilities = is => is.gen ? is.facilities || [] : STRIPS[is.unmarked ? "wild" : is.easy ? "easy" : "main"] || [];
// whether a strip has edge lights of its own: every island's; a generated one's from a town up
export const litOf = is => is.gen ? LIT.includes(is.tier) : !is.unmarked;
// whether the save owns strip `id`, and its upgrades
export const owns = (s, id) => !!(s && s.bases && Array.isArray(s.bases[id]));
export const fixesOf = (s, id) => owns(s, id) ? s.bases[id] : [];
// the facilities strip `is` has with the upgrades the save has built there
export function facilities(s, is) {
    const out = ownFacilities(is).slice();
    for (const f of fixesOf(s, is.rw.id)) { const F = FIX[f]; if (F && F.adds && !out.includes(F.adds)) out.push(F.adds); }
    return out;
}
// whether the strip is lit at night, with the upgrades
export const lit = (s, is) => litOf(is) || fixesOf(s, is.rw.id).includes("lights");

// ---------- prices and what a strip brings ----------
const roundTo = (v, r) => Math.round(v / r) * r;
// what strip `is` costs to buy (null if it isn't for sale)
export function priceOf(is) {
    const K = KINDS[kindOf(is)];
    if (!K || K.sale === false || is.unmarked) return null;
    const fac = ownFacilities(is).reduce((a, f) => a + (PRICE.facility[f] || 0), 0);
    return roundTo((PRICE.base + PRICE.perM * is.rw.len + fac) * K.price, PRICE.round);
}
// how busy strip `is` is: its kind's demand, less for an island further along the chain
export function demandOf(is) {
    const K = KINDS[kindOf(is)] || {};
    return (K.demand || 0) * (K.far && !is.gen && Number.isFinite(is.n) ? Math.max(K.floor || 0, 1 - K.far * is.n) : 1);
}
// What strip `is` brings a delivery with upgrades `ups`: { income, upkeep, net }
export function yieldOf(is, ups = []) {
    const K = KINDS[kindOf(is)] || {}, F = ups.map(id => FIX[id]).filter(Boolean);
    const nFac = new Set([...ownFacilities(is), ...F.map(f => f.adds).filter(Boolean)]).size;
    const income = Math.round(INCOME.base * demandOf(is)) + F.reduce((a, f) => a + (f.income || 0), 0);
    const upkeep = UPKEEP.base + UPKEEP.perFacility * nFac + F.reduce((a, f) => a + (f.upkeep || 0), 0);
    return { income, upkeep, net: income - upkeep };
}
// what selling strip `is` gives back, with its upgrades `ups`
export function sellPrice(is, ups = []) {
    const p = priceOf(is);
    return p === null ? 0 : roundTo(PRICE.sell * (p + ups.reduce((a, id) => a + (FIX[id] ? FIX[id].cost : 0), 0)), PRICE.round);
}

// ---------- buying and selling ----------
// The hub's card for strip `is`: { owned, home, sale, why (if it can't be bought or sold), price, yield (what it
// brings now, or would), sell (what selling gives back), ok (whether the action it offers can be done now) }
export function assess(s, is) {
    const id = is.rw.id, own = owns(s, id), K = KINDS[kindOf(is)] || { sale: false, why: "Not for sale." }, price = priceOf(is);
    const out = { id, owned: own, home: s.home === id, sale: K.sale !== false, price, kind: kindOf(is), yield: yieldOf(is, fixesOf(s, id)), why: "", ok: false };
    if (own) {
        out.sell = sellPrice(is, fixesOf(s, id));
        out.why = id === HOME_STRIP ? "Home Key is where you started: it stays yours." : "";
        out.ok = id !== HOME_STRIP;
        return out;
    }
    if (!out.sale) out.why = K.why;
    else if (level(s, id) < VISITED) out.why = "Land here first.";
    else if (s.coins < price) out.why = `Needs ${price} coins.`;
    else out.ok = true;
    return out;
}
// buy strip `is`: false (and nothing changes) if it is owned already, not for sale, not visited or unaffordable
export function buy(s, is) {
    const a = assess(s, is);
    if (a.owned || !a.ok || !Number.isFinite(a.price) || s.coins < a.price) return false;
    s.coins -= a.price;
    s.bases[a.id] = [];
    return true;
}
// sell strip `is`: false if it isn't yours, or is Home Key. Its upgrades go with it; a home base sold leaves Home Key
// as home
export function sell(s, is) {
    const a = assess(s, is);
    if (!a.owned || !a.ok) return false;
    s.coins += a.sell;
    delete s.bases[a.id];
    if (s.home === a.id) s.home = HOME_STRIP;
    return true;
}
// make an owned strip the home base (it moves nothing)
export function setHome(s, id) {
    if (!owns(s, id) || s.home === id) return false;
    s.home = id;
    return true;
}

// ---------- upgrades ----------
// the upgrades that make sense at strip `is` (a facility it lacks, lights where there are none, the depot anywhere),
// each { id, name, desc, cost, has, ok, why }
export function fixOffer(s, is) {
    const id = is.rw.id, have = fixesOf(s, id), own = owns(s, id), fac = ownFacilities(is);
    return FIXES.filter(F => have.includes(F.id) || (F.adds ? !fac.includes(F.adds) : F.lights ? !litOf(is) : true)).map(F => {
        const has = have.includes(F.id), why = has ? "" : !own ? "Buy the strip first." : have.length >= MAX_FIXES ? `${MAX_FIXES} upgrades at most.` : s.coins < F.cost ? `Needs ${F.cost} coins.` : "";
        return { id: F.id, name: F.name, desc: F.desc, cost: F.cost, has, ok: !has && !why, why };
    });
}
// build upgrade `fix` at owned strip `is`: false if it is built already, not offered there, at the limit or unaffordable
export function buyFix(s, is, fix) {
    const o = fixOffer(s, is).find(f => f.id === fix);
    if (!o || !o.ok || s.coins < o.cost) return false;
    s.coins -= o.cost;
    s.bases[is.rw.id] = [...fixesOf(s, is.rw.id), fix];
    return true;
}

// ---------- what owning brings, a delivery at a time ----------
// Every strip owned, each { id, name, income, upkeep, net }, and the totals: what one delivery brings. (A strip this
// world doesn't know, from a newer game, brings nothing.)
export function ledger(s) {
    const rows = [];
    for (const [id, ups] of Object.entries(s.bases || {})) {
        const is = byId(id);
        if (!is || !is.rw || is.rw.id !== id) continue;
        rows.push(Object.assign({ id, name: is.name }, yieldOf(is, ups)));
    }
    const sum = k => rows.reduce((a, r) => a + r[k], 0);
    return { rows, income: sum("income"), upkeep: sum("upkeep"), net: sum("net") };
}
// the bonus on a delivery of `pay` from strip `from` to strip `to` (IDs): BONUS.share of it if you own either end
export const bonus = (s, from, to, pay) => owns(s, from) || owns(s, to) ? Math.round(Math.max(0, pay) * BONUS.share) : 0;

// ---------- repositioning ----------
// What repositioning from strip `from` to strip `to` (islands) costs in aircraft `ac`: { km, cost, h (hours) }
export function moveQuote(from, to, ac = START) {
    const km = kmBetween(from, to), A = AIRCRAFT[ac] || AIRCRAFT[START];
    return { km, cost: roundTo((REPOSITION.base + REPOSITION.perKm * km) * A.burn, REPOSITION.round), h: REPOSITION.hours + km / REPOSITION.kmh };
}
// Whether the save may reposition from strip `here` to strip `toId` now: { ok, why, q (the quote) }. parked: the
// aircraft stands still on `here` (the hub is open on it). Only between two strips you own, with nothing aboard.
export function canMove(s, here, toId, parked, ac = s.plane) {
    const to = byId(toId), out = { ok: false, why: "", q: null };
    if (!to || !to.rw || to.rw.id !== toId) { out.why = "There is no such airstrip."; return out; }
    if (!owns(s, toId)) { out.why = "You can only reposition to a strip you own."; return out; }
    out.q = moveQuote(here, to, ac);
    if (!parked) out.why = "Land and stop first.";
    else if (!owns(s, here.rw.id)) out.why = "Reposition from a strip you own.";
    else if (here.rw.id === toId) out.why = "You are here.";
    else if (s.job) out.why = "Unload first: repositioning carries no cargo.";
    else if (s.coins < out.q.cost) out.why = `Needs ${out.q.cost} coins.`;
    else out.ok = true;
    return out;
}
// Reposition: the coins paid, the move logged, the aircraft at the new strip. The game's clock is the caller's to
// move on (by q.h). Returns the move's record, or null if it isn't allowed (nothing changes). It visits nothing,
// charts nothing and pays nothing: the strips are yours, so you have landed at both.
export function move(s, here, toId, parked, hr = 0, ac = s.plane) {
    const c = canMove(s, here, toId, parked, ac);
    if (!c.ok) return null;
    const rec = { from: here.rw.id, to: toId, km: Math.round(c.q.km * 10) / 10, cost: c.q.cost, h: Math.round(c.q.h * 100) / 100, hr: Math.round(hr * 10) / 10, ac: AIRCRAFT[ac] ? ac : START };
    s.coins -= c.q.cost;
    s.moves = [...(Array.isArray(s.moves) ? s.moves : []), rec].slice(-REPOSITION.log);
    s.at = toId;
    if (s.dest === toId) s.dest = null;
    return rec;
}

// ---------- saves ----------
// A save's ownership as this version keeps it: strips by valid IDs, each with known upgrades (each once, at most
// MAX_FIXES); Home Key always owned; home one of them (else Home Key); moves well formed, the last REPOSITION.log
export function cleanBases(s) {
    const b = {}, src = s.bases && typeof s.bases === "object" && !Array.isArray(s.bases) ? s.bases : {};
    for (const [id, ups] of Object.entries(src)) {
        if (!ID_RE.test(id)) continue;
        b[id] = [...new Set(Array.isArray(ups) ? ups.filter(u => FIX[u]) : [])].slice(0, MAX_FIXES);
    }
    if (!b[HOME_STRIP]) b[HOME_STRIP] = [];
    s.bases = b;
    if (typeof s.home !== "string" || !b[s.home]) s.home = HOME_STRIP;
    const ok = m => m && typeof m === "object" && typeof m.from === "string" && ID_RE.test(m.from) && typeof m.to === "string" && ID_RE.test(m.to) && [m.km, m.cost, m.h].every(v => typeof v === "number" && Number.isFinite(v));
    s.moves = (Array.isArray(s.moves) ? s.moves.filter(ok) : []).slice(-REPOSITION.log);
    return s;
}
