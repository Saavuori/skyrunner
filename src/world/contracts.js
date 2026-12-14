import { dcos, dsin, hashStr, hypot, rng, u01 } from "./dmath.js";
import { AC, SP, save } from "../progress.js";
import { CRATE, liftCrates, rangeEst } from "./jobs.js";
import { EASY, island, islandOf } from "./islands.js";
import { reachOf } from "./ids.js";
import { CHARTED, SIGHTED, UNKNOWN, VISITED, aim, bearing, compass, isLead, level, placeOf, raise, rumours } from "../discovery.js";
import { CHART } from "../data/discovery.js";
import { JOBS, MISSIONS } from "../data/missions.js";
import { SURFACES } from "../data/islands.js";
import { BOARD, CATS, GROUPS, LEGS, NEEDS, OBJECTIVES, ORGS, QUALS, REWARD, TEMPLATES, TIERS, XP_PROFILE } from "../data/contracts.js";
import { clock, isNight } from "./daytime.js";
import { forecast } from "./weather.js";
import { WEATHER } from "../data/weather.js";
export { BOARD, CATS, GROUPS, LEGS, OBJECTIVES, ORGS, QUALS, TEMPLATES, TIERS };

// ---------- Mission Control: contracts, tiers and the pilot's record ----------
// The rules behind the contract board (docs/MASTER_PLAN_ADDENDUM.md section 23). The templates are content
// (src/data/contracts.js); this module decides, for a save and the strip the plane stands on:
//   eligibility(): whether a template may be taken (its tier open, its own prerequisites met), with every requirement
//                  listed, met or not. The one place that says so: the board, the hub and accept() all ask it.
//   board():       the contracts on offer here, built from the templates, the places known around the strip, its local
//                  needs, the time of day and the aircraft; each says whether the aircraft can fly it and, if not, what
//                  is missing. Deterministic: the same save on the same strip always gets the same board.
//   accept(), cancel(), focus(): the contracts held (save.contracts, the first one in hand), and their loads (save.job)
//   explore(), arrive(): progress in flight (low passes, sightings, charting) and on landing (legs delivered, judged and
//                  paid, contracts completed or run out), the pilot's record (save.pilot) kept on the way.
// No DOM here: the hub and the HUD render what these return. Anything seeded uses world/dmath.js.

const TIER_LIST = Object.keys(TIERS).map(Number).sort((a, b) => a - b);
const TPL = Object.fromEntries(TEMPLATES.map(t => [t.id, t]));
export const template = id => TPL[id] || null;
const plural = (n, one, many = one + "s") => `${n} ${n === 1 ? one : many}`;

// the pilot's record (save version 7), filled in if a hand-edited save lacks parts of it
export function pilotOf(s) {
    const p = s.pilot && typeof s.pilot === "object" ? s.pilot : (s.pilot = {});
    for (const [k, v] of [["xp", 0], ["missions", 0], ["failed", 0], ["seq", 0]]) if (!Number.isFinite(p[k])) p[k] = v;
    if (!Array.isArray(p.landings)) p.landings = [];
    if (!Array.isArray(p.quals)) p.quals = [];
    if (!p.rep || typeof p.rep !== "object") p.rep = {};
    return p;
}
const goodLandings = (p, of) => p.landings.slice(-of).filter(g => g === "b" || g === "g").length;

// ---------- the aircraft and the moment: what the board checks a contract against ----------
// lift and hold (crates), range (m on a full tank), sink (the gear's rated touchdown, m/s), rough (rolling drag on
// rough strips against the Sky Runner's), dark (night falling within the next hour or so), profile
export function fleet() {
    const A = AC[save.plane] || {};
    return { lift: liftCrates(), hold: Math.floor(SP.crates), range: rangeEst(), sink: SP.sink, rough: A.rough ?? 1, plane: save.plane, dark: isNight(clock + 0.5) && isNight(clock + 1.25), profile: save.profile };
}

// ---------- tiers and eligibility ----------
// the requirements of one tier's own gate: [{ text, ok }]
export function tierReqs(s, t) {
    const p = pilotOf(s), N = (TIERS[t] || {}).needs || {}, out = [], reach = reachOf(s.visited || []);
    if (N.missions) out.push({ text: `${plural(N.missions, "contract")} completed (you have ${p.missions})`, ok: p.missions >= N.missions });
    if (N.xp) out.push({ text: `${N.xp} XP (you have ${p.xp})`, ok: p.xp >= N.xp });
    for (const q of N.quals || []) out.push({ text: `Qualification: ${QUALS[q].name}`, ok: p.quals.includes(q), qual: q });
    if (N.landings) { const g = goodLandings(p, N.landings.of); out.push({ text: `${N.landings.good} good landings in your last ${N.landings.of} (you have ${g})`, ok: g >= N.landings.good }); }
    if (N.reach) out.push({ text: `${N.reach + 1} islands reached (you have ${reach + 1})`, ok: reach >= N.reach });
    return out;
}
// whether tier t is open: its gate and every lower tier's
export const tierOpen = (s, t) => TIER_LIST.filter(k => k <= t).every(k => tierReqs(s, k).every(r => r.ok));
export const maxTier = s => TIER_LIST.reduce((m, t) => tierOpen(s, t) ? t : m, 1);
// the tiers for the board's header: each with its name, whether it is open and its gate
export const tiers = s => TIER_LIST.map(t => ({ t, name: TIERS[t].name, open: tierOpen(s, t), reqs: tierReqs(s, t) }));
// Whether a template may be taken: { open, reqs: every requirement with ok, missing: the texts of those not met }.
// The tier's gates first (every closed tier up to the template's), then the template's own prerequisites.
export function eligibility(s, tpl) {
    const p = pilotOf(s), N = tpl.needs || {}, reqs = [];
    for (const t of TIER_LIST) if (t > 1 && t <= tpl.tier && !tierOpen(s, t)) for (const r of tierReqs(s, t)) reqs.push(Object.assign({ tier: t }, r));
    for (const q of N.quals || []) if (!reqs.some(r => r.qual === q)) reqs.push({ text: `Qualification: ${QUALS[q].name}`, ok: p.quals.includes(q), qual: q });
    for (const [o, n] of Object.entries(N.rep || {})) reqs.push({ text: `Reputation ${n} with ${ORGS[o]} (you have ${p.rep[o] || 0})`, ok: (p.rep[o] || 0) >= n });
    if (N.missions) reqs.push({ text: `${plural(N.missions, "contract")} completed (you have ${p.missions})`, ok: p.missions >= N.missions });
    const missing = reqs.filter(r => !r.ok).map(r => r.text);
    return { open: !missing.length, reqs, missing };
}

// ---------- the places a contract can go ----------
// a strip's local needs on a given day (a hash of the strip and the day: the deliveries made so far)
export const needsAt = (id, day) => Object.keys(NEEDS).filter(k => u01(hashStr(`${id}|${k}`, Math.imul(day + 1, 7919) + 13)) < NEEDS[k].chance);
// the usual crosswind on a strip, in knots: its prevailing wind across the runway
export function crossKt(is) {
    const w = is.wind0, rw = is.rw;
    return Math.abs(-dsin(w.from) * rw.dz - dcos(w.from) * rw.dx) * w.spd * 1.944;
}
// what is called by what name: a charted place by its name, others by what is known of them
export function nameOf(s, id) {
    const is = islandOf(id), lv = level(s, id);
    if (lv >= CHARTED) return is.name;
    if (lv === SIGHTED) return is.easy ? "the uncharted islet" : "the uncharted island";
    return is.easy ? "the rumoured islet" : "the rumoured island";
}
// where a place is reckoned to be: its strip if charted, its middle if sighted, its lead's area if rumoured
const posOf = (s, id) => { const a = aim(s, islandOf(id)); return { x: a.x, z: a.z }; };
// the strips around: the islands along the chain up to two beyond the farthest reached, and their practice strips
function strips(s, here) {
    const out = [], max = reachOf(s.visited || []) + 2;
    for (let k = 0; k <= max; k++) for (const n of [k, EASY + k]) {
        const is = island(n);
        if (!is.rw || is.rw.id === here.rw.id) continue;
        out.push({ id: is.rw.id, is, lv: level(s, is.rw.id), lead: isLead(s, is.rw.id) });
    }
    return out;
}
// whether a strip suits a slot's filters (src/data/contracts.js, STATES and the filters before it)
function suits(c, f, day) {
    const { is, lv } = c, rw = is.rw;
    const st = f.state || "known";
    if (st === "known" && lv < CHARTED) return false;
    if (st === "visited" && lv !== VISITED) return false;
    if (st === "new" && lv !== CHARTED) return false;
    if (st === "lead" && !(lv === UNKNOWN && c.lead)) return false;
    if (st === "sighted" && lv !== SIGHTED) return false;
    if (st === "unsurveyed" && !(lv === SIGHTED || (lv === UNKNOWN && c.lead))) return false;
    if (f.surf && !f.surf.includes(rw.surf)) return false;
    if (f.short && rw.len > f.short) return false;
    if (f.type && !f.type.includes(is.type)) return false;
    if (f.high && rw.elev < f.high) return false;
    if (f.easy !== undefined && !!is.easy !== f.easy) return false;
    if (f.xwind && crossKt(is) < f.xwind) return false;
    if (f.need && !needsAt(c.id, day).includes(f.need)) return false;
    return true;
}
// a load's mission kind, and the job (save.job) a load leg puts aboard
const kindOf = L => LEGS[L.do].kind || "cargo";
export function loadOf(c, L) {
    const job = { to: L.to, crates: L.crates, rate: Math.max(1, Math.round(L.pay / L.crates)), pay: L.pay, goods: L.goods, kind: kindOf(L), cid: c.id };
    if (L.limit) job.limit = L.limit;
    if (job.kind === "glide") job.bonus = Math.round(L.pay * 0.5);
    return job;
}

// ---------- building an offer from a template ----------
// The board's contract from template tpl at strip `here`, or null if no place around fits it. Every number comes from
// the stream r (seeded by the strip, the template and the save's progress), the places known and the aircraft.
function instantiate(s, tpl, here, ctx, r, day, avoid) {
    // (avoid: the places other offers already send you to fly past; only an air leg's first place keeps clear of them)
    const pool = strips(s, here), reach = ctx.range * JOBS.range, pick = {}, used = new Set([here.rw.id]);
    const first = LEGS[tpl.legs[0].do].land ? null : tpl.legs[0].to;
    for (const [slot, f] of Object.entries(tpl.dest)) {
        if (slot === first) for (const id of avoid) used.add(id);
        const anchor = f.near ? pick[f.near] : here, ax = anchor.rw.x, az = anchor.rw.z;
        const fits = pool.filter(c => !used.has(c.id) && suits(c, f, day)).map(c => ({ c, d: hypot(c.is.rw.x - ax, c.is.rw.z - az), dh: hypot(c.is.rw.x - here.rw.x, c.is.rw.z - here.rw.z) }))
            .filter(o => o.d <= reach && o.dh <= reach).sort((a, b) => f.far ? b.d - a.d : a.d - b.d);
        if (!fits.length) return null;
        const o = fits[Math.floor(r() * Math.min(3, fits.length))];
        if (slot === first) for (const id of avoid) used.delete(id);
        pick[slot] = o.c.is; used.add(o.c.id);
    }
    const name = slot => slot === "home" ? here.name : nameOf(s, pick[slot].rw.id);
    const idOf = slot => slot === "home" ? here.rw.id : pick[slot].rw.id;
    const legs = [], tierPay = TIERS[tpl.tier].pay * tpl.pay;
    let from = here.rw.id, px = here.rw.x, pz = here.rw.z, km = 0, most = 0, landings = 0;
    for (const T of tpl.legs) {
        const to = idOf(T.to), D = LEGS[T.do], is = islandOf(to), p = D.land ? (level(s, to) >= CHARTED ? is.rw : posOf(s, to)) : posOf(s, to);
        const k = hypot(p.x - px, p.z - pz) / 1000;
        const L = { do: T.do, from, to, km: Math.round(k * 10) / 10, obj: (T.obj || []).slice() };
        if (D.load) {
            const [lo, hi] = T.crates, n = lo + Math.floor(r() * (hi - lo + 1));
            L.crates = Math.max(lo, Math.min(n, ctx.lift, ctx.hold));
            L.goods = T.goods;
            L.kind = kindOf(L);
            most = Math.max(most, L.crates);
        }
        if (T.time) L.limit = Math.round(k * 1000 / T.time.per + T.time.add);
        if (T.fuel) L.fuel = T.fuel;
        L.pay = Math.round((REWARD.base + REWARD.perKm * k) * (1 + REWARD.perCrate * ((L.crates || 1) - 1)) * tierPay);
        legs.push(L);
        km += k; px = p.x; pz = p.z;
        if (D.land) { from = to; landings++; }
    }
    const pay = legs.reduce((a, L) => a + L.pay, 0), bonus = Math.round(pay * tpl.bonus);
    const slotNames = Object.fromEntries(Object.keys(tpl.dest).map(k => [k, name(k)]));
    const need = tpl.dest.A && tpl.dest.A.need;
    const desc = tpl.desc.replace(/\{(\w+)\}/g, (_, k) => k === "need" ? NEEDS[need].text : slotNames[k] || k);
    const key = `${tpl.id}:${legs.map(L => L.to + (L.crates ? "x" + L.crates : "")).join(",")}`;
    const o = { key, tpl: tpl.id, name: tpl.name, cat: tpl.cat, group: CATS[tpl.cat].group, tier: tpl.tier, org: tpl.org, desc, home: here.rw.id, legs,
        km: Math.round(km * 10) / 10, mins: Math.round(km * 1000 / BOARD.cruise / 60 + (landings || 1) * BOARD.perLanding), landings,
        pay, bonus, xp: tpl.xp, rep: tpl.rep, due: Math.max(1, landings) + tpl.slack, most, grants: tpl.grants || null, need: need || null };
    o.route = [here.name, ...legs.map(L => nameOf(s, L.to))].filter((n, i, a) => i === 0 || n !== a[i - 1]).join(" → ");
    o.risks = risks(s, o, ctx);
    return o;
}
// what an offer asks of the aircraft it would fly with: the texts of what is missing (empty: it can fly it)
function missingFor(o, tpl, ctx) {
    const out = [], N = tpl.needs || {}, lo = Math.max(0, ...tpl.legs.filter(L => LEGS[L.do].load).map(L => L.crates[0]));
    if (lo > ctx.lift) out.push(`Lift for ${plural(lo, "crate")} (${lo * CRATE} kg): yours lifts ${ctx.lift}. Upgrade the engine, or fly a stronger aircraft.`);
    if (lo > ctx.hold) out.push(`A hold for ${plural(lo, "crate")}: yours takes ${ctx.hold}. Upgrade the cargo hold.`);
    if (N.sink && ctx.sink < N.sink) out.push(`Landing gear rated for ${N.sink} m/s: yours takes ${ctx.sink.toFixed(1)}. Upgrade the landing gear.`);
    if (N.rough && ctx.rough > N.rough) out.push("Fat tyres for rough strips: fly the Bush Runner.");
    const far = Math.max(0, ...o.legs.map(L => L.km));
    if (far * 1000 * 1.15 > ctx.range) out.push(`Range for a ${far.toFixed(1)} km leg: yours is ${(ctx.range / 1000).toFixed(1)} km. Upgrade the tank or propeller.`);
    return out;
}
// the known risks of an offer: the strips it lands on, the wind, the clock, the weather on the first leg, the load
function risks(s, o, ctx) {
    const out = [], seen = new Set();
    for (const L of o.legs) {
        if (!LEGS[L.do].land || seen.has(L.to) || L.to === o.home) continue;
        seen.add(L.to);
        const is = islandOf(L.to), rw = is.rw, nm = nameOf(s, L.to);
        if (level(s, L.to) < CHARTED) { out.push(`${nm}: not charted, its runway unknown`); continue; }
        if (rw.surf !== "paved") out.push(`${nm}: ${(SURFACES[rw.surf] || SURFACES.paved).name}`);
        if (rw.len < 480) out.push(`${nm}: short strip, ${Math.round(rw.len)} m`);
        if (Math.abs(rw.slope || 0) >= 0.01) out.push(`${nm}: sloping strip`);
        if (is.type === "rocky") out.push(`${nm}: strip on a cliff top`);
        if (is.type === "volcanic") out.push(`${nm}: a volcano beside the strip`);
        const xk = Math.round(crossKt(is));
        if (xk >= 6) out.push(`${nm}: crosswind, often ${xk} kt`);
    }
    const lim = o.legs.find(L => L.limit);
    if (lim) out.push(`Time limit ${Math.floor(lim.limit / 60)}:${String(lim.limit % 60).padStart(2, "0")}`);
    if (o.legs.some(L => L.obj.includes("night"))) out.push("Landing after dark");
    const first = o.legs[0], t = islandOf(first.to), W = WEATHER[forecast(t).kind];
    if (W && W.name !== "fair") out.push(`Weather on the way: ${W.name}`);
    if (o.most >= 4) out.push(`Heavy load: ${o.most * CRATE} kg`);
    if (Math.max(...o.legs.map(L => L.km)) * 1000 > ctx.range * 0.6) out.push("A long leg: watch the fuel");
    return out;
}

// a locked template's description: only its sentences that name no place (there is no place picked for it yet)
function lockedDesc(tpl) {
    const plain = tpl.desc.split(/(?<=\.)\s+/).filter(x => !/\{\w+\}/.test(x)).join(" ");
    return plain || `${CATS[tpl.cat].name}.`;
}

// ---------- the board ----------
const seedOf = (s, here) => hashStr(`${here.rw.id}|${s.trips | 0}|${pilotOf(s).missions}`, 0xb0a2d);
// the board at strip `here`: { offers: the contracts on offer (each with ok, missing, reqs, rec), locked: the templates
// not yet open (with their requirements), recommended: the keys of the few picked out, tiers, top: the highest open
// tier }. ctx: the aircraft and the moment (fleet()), which the tests may replace.
export function board(s, here, ctx = fleet()) {
    const p = pilotOf(s), seed = seedOf(s, here), day = s.trips | 0, top = maxTier(s), held = new Set((s.contracts || []).map(c => c.tpl));
    const offers = [], locked = [], places = new Set();
    // the templates in an order of the day's, so a different one has the first claim on a place to survey each day
    const order = TEMPLATES.map(t => [u01(hashStr(t.id, seed ^ 0x5bd1e995)), t]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
    for (const tpl of order) {
        if (tpl.grants && p.quals.includes(tpl.grants)) continue;   // a qualification already held isn't offered again
        const el = eligibility(s, tpl);
        if (!el.open) { locked.push({ key: "locked:" + tpl.id, tpl: tpl.id, name: tpl.name, cat: tpl.cat, group: CATS[tpl.cat].group, tier: tpl.tier, org: tpl.org, desc: lockedDesc(tpl), reqs: el.reqs, missing: el.missing, grants: tpl.grants || null, locked: true }); continue; }
        if (held.has(tpl.id) || (tpl.night && !ctx.dark)) continue;
        // no two surveys or searches start at the same place: each flies past somewhere the others don't
        const o = instantiate(s, tpl, here, ctx, rng(hashStr(tpl.id, seed)), day, places);
        if (!o) continue;
        if (!LEGS[o.legs[0].do].land) places.add(o.legs[0].to);
        o.reqs = el.reqs; o.missing = missingFor(o, tpl, ctx); o.ok = !o.missing.length;
        o.score = (o.tier === top ? 3 : o.tier === top - 1 ? 2 : 1) + (o.grants ? 2.5 : 0) + (o.need ? 0.5 : 0) + u01(hashStr(o.key, seed)) * 0.9;
        offers.push(o);
    }
    offers.sort((a, b) => b.score - a.score);
    const shown = offers.slice(0, BOARD.max), rec = [], cats = new Set();
    for (const pass of [0, 1]) for (const o of shown) {
        if (rec.length >= BOARD.recommended || !o.ok || rec.includes(o.key) || (!pass && cats.has(o.group))) continue;
        rec.push(o.key); cats.add(o.group);
    }
    for (const o of shown) o.rec = rec.includes(o.key);
    locked.sort((a, b) => a.tier - b.tier || TEMPLATES.indexOf(template(a.tpl)) - TEMPLATES.indexOf(template(b.tpl)));
    return { offers: shown, locked, recommended: rec, tiers: tiers(s), top };
}

// ---------- the contracts held ----------
// the contract in hand is the first of save.contracts; its leg in progress is legs[leg]
export const current = s => (s.contracts && s.contracts[0]) || null;
const legOf = c => c && c.legs[c.leg] || null;
// where the leg in hand goes next: a load leg's start until its load is aboard, then its end; anything else its place
export function legTarget(s, c = current(s)) {
    const L = legOf(c);
    if (!L) return null;
    if (LEGS[L.do].load) return s.job && s.job.cid === c.id ? L.to : L.from;
    return L.to;
}
// the map's destination follows the contract in hand (the player can still pick another on the map)
function syncDest(s, here) {
    const t = legTarget(s);
    if (current(s)) s.dest = t && t !== here ? t : s.dest === here ? null : s.dest;
}
// whether a leg flown without landing is done: the place found or charted already (a low pass needs the flight)
const doneAlready = (s, L) => (L.do === "sight" && level(s, L.to) >= SIGHTED) || (L.do === "chart" && level(s, L.to) >= CHARTED);
function skipDone(s, c) { while (legOf(c) && doneAlready(s, legOf(c))) { const L = legOf(c); L.done = true; L.ok = true; c.leg++; } }
// start the contract in hand where the plane stands (`here`, a strip ID): its load goes aboard if this is where it waits
export function begin(s, here) {
    const c = current(s);
    if (!c) return;
    skipDone(s, c);
    const L = legOf(c);
    if (L && LEGS[L.do].load && !s.job && L.from === here) s.job = loadOf(c, L);
    syncDest(s, here);
}
// Take offer `key` from the board at strip `here`: { ok, why, c }. Checked again here, whatever the board showed: the
// template must be open, the aircraft able, and fewer than BOARD.active contracts held. The new contract is in hand
// (its load aboard, its destination on the map) unless another's load is aboard, when it waits its turn.
export function accept(s, here, key, ctx = fleet()) {
    const tpl = template(String(key).split(":")[0]);
    if (!tpl) return { ok: false, why: "That contract is no longer on the board." };
    const el = eligibility(s, tpl);
    if (!el.open) return { ok: false, why: `Locked: ${el.missing.join("; ")}` };
    const o = board(s, here, ctx).offers.find(x => x.key === key);
    if (!o) return { ok: false, why: "That contract is no longer on the board." };
    if (!o.ok) return { ok: false, why: `Your aircraft can't fly it: ${o.missing.join(" ")}` };
    s.contracts = s.contracts || [];
    if (s.contracts.length >= BOARD.active) return { ok: false, why: `You already hold ${BOARD.active} contracts: finish or give one up first.` };
    const p = pilotOf(s), c = { id: "c" + (++p.seq), tpl: o.tpl, name: o.name, cat: o.cat, tier: o.tier, org: o.org, home: o.home,
        legs: o.legs.map(L => Object.assign({}, L, { done: false, ok: null, paid: false })), leg: 0, flights: 0, due: o.due, bonus: o.bonus, xp: o.xp, rep: o.rep, grants: o.grants, effect: template(o.tpl).effect || null };
    if (s.job) s.contracts.push(c); else s.contracts.unshift(c);
    begin(s, here.rw.id);
    return { ok: true, why: "", c };
}
// put contract `id` in hand (when no other contract's load is aboard)
export function focus(s, id, here) {
    const i = (s.contracts || []).findIndex(c => c.id === id);
    if (i < 0 || (s.job && s.job.cid && s.job.cid !== id)) return false;
    if (i > 0) s.contracts.unshift(s.contracts.splice(i, 1)[0]);
    begin(s, here);
    return true;
}
// give contract `id` up: its load comes off, what it has paid is kept, and its organisation thinks less of you
export function cancel(s, id) {
    const i = (s.contracts || []).findIndex(c => c.id === id);
    if (i < 0) return false;
    const c = s.contracts.splice(i, 1)[0], p = pilotOf(s);
    if (s.job && s.job.cid === id) s.job = null;
    p.rep[c.org] = (p.rep[c.org] || 0) - BOARD.cancelRep;
    if (i === 0 && s.dest === legTargetOf(s, c)) s.dest = null;
    return true;
}
const legTargetOf = (s, c) => { const L = legOf(c); return L ? L.to : null; };

// ---------- progress ----------
// in flight, every few physics steps (tick.js): a low pass at pos, or a place found or charted, completes the leg in
// hand. Returns what to say, [] when nothing happened.
export function explore(s, pos) {
    const c = current(s), out = [];
    if (!c) return out;
    for (;;) {
        const L = legOf(c);
        if (!L || LEGS[L.do].land) break;
        let done = doneAlready(s, L);
        if (L.do === "pass") { const pl = placeOf(L.to); done = pl && hypot(pl.x - pos.x, pl.z - pos.z) - pl.R < CHART.near && pos.y < CHART.maxAlt; }
        if (!done) break;
        L.done = true; L.ok = true; c.leg++;
        out.push(L.do === "pass" ? `Low pass over ${nameOf(s, L.to)} done.` : L.do === "sight" ? `Found: ${nameOf(s, L.to)}.` : `Charted: ${nameOf(s, L.to)}.`);
    }
    if (out.length) { const t = legTarget(s); if (t) s.dest = t; out.push(legOf(c) ? `Next: ${stepText(s, c)}.` : "Land at any strip to report."); }
    return out;
}
// whether an objective was met on the landing `info` that ended leg L (game.js arrive() fills info in)
export function judge(o, L, info) {
    switch (o) {
        case "gentle": return !info.firm && !info.heavy;
        case "soft": return !info.heavy;
        case "short": return !!info.ld && info.ld.used <= info.ld.len * 0.5;
        case "straight": return info.drift < 0.5;
        case "night": return !!info.night;
        case "fuel": return info.fuel >= (L.fuel || 0);
        case "time": return !!L.limit && info.time <= L.limit;
        case "comfort": return info.comfort >= MISSIONS.passengers.comfort.bonusAt;
        case "deadstick": return !!info.cut;
    }
    return false;
}
export const objText = (o, L = {}) => OBJECTIVES[o].text.replace("{fuel}", Math.round((L.fuel || 0) * 100));
// a landing's grade for the pilot's record: b butter, g good, f firm, h heavy
export const grade = info => info.heavy ? "h" : info.firm ? "f" : info.gentle ? "b" : "g";
// Landing at strip `here` (a strip ID), after game.js has paid the load delivered by its own rules. info: { job: the
// job that was aboard (or null), landed: a measured landing on the strip, firm, heavy, gentle, drift, ld: { used, len },
// night, fuel (share of the tank left), time (s since take-off), comfort, cut, profile }. Records the landing, then
// moves the contract in hand on: the leg judged and its extras paid, legs done in the air paid, and the contract
// completed (bonus, experience, reputation, a qualification, its world effect) or run out of time. Returns
// { lines: [[text, coins]], notes: [text] } for the arrival report.
export function arrive(s, here, info) {
    const p = pilotOf(s), lines = [], notes = [];
    if (info.landed) { p.landings.push(grade(info)); if (p.landings.length > BOARD.landings) p.landings.splice(0, p.landings.length - BOARD.landings); }
    const c = current(s);
    if (!c) return { lines, notes };
    c.flights++;
    const judgeLeg = L => {
        L.ok = true;
        for (const o of L.obj) {
            if (judge(o, L, info)) { const b = Math.round(L.pay * OBJECTIVES[o].bonus); if (b) lines.push([objText(o, L), b]); }
            else { L.ok = false; notes.push(`Objective missed: ${objText(o, L).toLowerCase()}.`); }
        }
        L.done = L.paid = true; c.leg++;
    };
    const L = legOf(c);
    if (L && LEGS[L.do].load && info.job && info.job.cid === c.id && info.job.to === here) judgeLeg(L);
    else if (L && L.do === "fly" && L.to === here) { lines.push([`${c.name}: reached ${nameOf(s, here)}`, L.pay]); judgeLeg(L); }
    for (const D of c.legs) if (D.done && !D.paid) { D.paid = true; lines.push([`${c.name}: ${D.do === "pass" ? "low pass over" : D.do === "sight" ? "found" : "charted"} ${nameOf(s, D.to)}`, D.pay]); }
    skipDone(s, c);
    if (c.leg >= c.legs.length) {
        const full = c.legs.every(D => D.ok !== false), xp = Math.round(c.xp * (full ? 1 : 0.5) * (XP_PROFILE[info.profile] || 1)), rep = full ? c.rep : Math.ceil(c.rep / 2);
        lines.push([full ? `${c.name} complete: bonus` : `${c.name} complete, partly: half the bonus`, full ? c.bonus : Math.round(c.bonus / 2)]);
        p.xp += xp; p.missions++; p.rep[c.org] = (p.rep[c.org] || 0) + rep;
        notes.push(`+${xp} XP${XP_PROFILE[info.profile] > 1 ? ` (${Math.round((XP_PROFILE[info.profile] - 1) * 100)}% more for flying without assists)` : ""}, +${rep} reputation with ${ORGS[c.org]}.`);
        if (c.grants && full && !p.quals.includes(c.grants)) { p.quals.push(c.grants); notes.push(`Qualification earned: ${QUALS[c.grants].name}.`); }
        else if (c.grants && !full) notes.push(`Not every objective was met, so no qualification this time: the board will offer ${c.name} again.`);
        if (c.effect === "leads") {
            const id = rumours(here).find(r => level(s, r) === UNKNOWN);
            if (id && raise(s, id, SIGHTED)) { const pl = placeOf(id), o = islandOf(here).rw; notes.push(`The locals mark an island on your chart: ${Math.max(1, Math.round(hypot(pl.x - o.x, pl.z - o.z) / 1000))} km ${compass(bearing(o.x, o.z, pl.x, pl.z))}, sighted.`); }
        }
        for (const id of Object.keys(p.rep)) if (!ORGS[id]) delete p.rep[id];
        s.contracts.shift();
        if (s.dest && !legTarget(s)) s.dest = null;
    } else if (c.flights >= c.due) {
        s.contracts.shift();
        if (s.job && s.job.cid === c.id) s.job = null;
        p.failed++; p.rep[c.org] = (p.rep[c.org] || 0) - BOARD.expireRep;
        notes.push(`${c.name} ran out of time: ${plural(c.due, "flight")} used. Legs done stay paid; −${BOARD.expireRep} reputation with ${ORGS[c.org]}.`);
        if (s.dest && s.dest === legTargetOf(s, c)) s.dest = null;
    }
    begin(s, here);
    return { lines, notes };
}

// ---------- words ----------
// the next thing to do for contract c, as a phrase: "deliver 100 kg of mail to Gull Rock"
export function stepText(s, c = current(s)) {
    const L = legOf(c);
    if (!L) return "land at any strip to report";
    const to = nameOf(s, L.to), what = L.do === "pax" ? (L.goods === "passengers" ? plural(L.crates, "passenger") : L.goods) : `${L.crates * CRATE} kg of ${L.goods}`;
    if (LEGS[L.do].load) {
        if (!(s.job && s.job.cid === c.id)) return L.from === s.at ? `load ${what} here for ${to}` : `fly to ${nameOf(s, L.from)} to collect ${what}`;
        return L.do === "pax" ? `fly ${what} to ${to}` : L.do === "glide" ? `fly the examiner to ${to}: expect an engine cut` : `${L.do === "medical" ? "rush" : "deliver"} ${what} to ${to}`;
    }
    if (L.do === "fly") return `fly to ${to} and land`;
    if (L.do === "pass") return `fly low past ${to}`;
    if (L.do === "sight") { const a = aim(s, islandOf(L.to)), o = islandOf(L.from).rw; return `find ${to}, about ${Math.max(1, Math.round(hypot(a.x - o.x, a.z - o.z) / 1000))} km ${compass(bearing(o.x, o.z, a.x, a.z))} of ${nameOf(s, L.from)}`; }
    return `chart ${to}: fly low along its coast`;
}
// the HUD's line for the contract in hand: "Mail run 1/2 · deliver 100 kg of mail to Gull Rock · land gently"
export function hudLine(s) {
    const c = current(s);
    if (!c) return "";
    const L = legOf(c), obj = L && L.obj.length ? " · " + L.obj.map(o => objText(o, L).replace(/:.*/, "").toLowerCase()).join(", ") : "";
    return `${c.name} ${Math.min(c.leg + 1, c.legs.length)}/${c.legs.length} · ${stepText(s, c)}${obj}`;
}
// a contract's legs in words, for the hub: [{ text, state: "done" | "now" | "later" }]
export function legList(s, c) {
    return c.legs.map((L, i) => {
        const to = nameOf(s, L.to), what = L.crates ? (L.do === "pax" ? (L.goods === "passengers" ? plural(L.crates, "passenger") : L.goods) : `${L.crates * CRATE} kg of ${L.goods}`) : "";
        const text = { deliver: `Deliver ${what} to ${to}`, pax: `Fly ${what} to ${to}`, medical: `Rush ${what} to ${to}`, glide: `Fly the examiner to ${to}`, fly: `Fly to ${to}`, pass: `Low pass over ${to}`, sight: `Find ${to}`, chart: `Chart ${to}` }[L.do];
        return { text: text + (L.obj.length ? ` (${L.obj.map(o => objText(o, L).replace(/:.*/, "").toLowerCase()).join(", ")})` : ""), state: L.done ? "done" : i === c.leg ? "now" : "later", ok: L.ok };
    });
}
