import { AC, MASS, SP, UPS, fits, persist, price, save, spec } from "./progress.js";
import { CRATE, SURF, liftCrates, rangeEst, runEstimate } from "./world/jobs.js";
import { FACILITIES, SERVICES } from "./data/services.js";
import { facilities } from "./bases.js";
import { UNKNOWN, isLead, level } from "./discovery.js";
import { byId } from "./world/islands.js";
import { payFor, pays } from "./world/delivery.js";
import { SUGGEST } from "./data/pay.js";

// ---------- ground operations: what the strip offers and what the hub may do ----------
// The rules behind the ground operations hub (src/ui/hub.js). The hub renders what these return and asks these
// functions to change the save; it never edits coins, upgrades, aircraft or the job itself. Each action checks its
// own conditions again, so a stale button can't buy twice or load more than the plane lifts.

// the facilities of a strip, from its kind (src/data/services.js), with any its owner has added (src/bases.js)
// (a generated settlement's: its tier's, src/data/settlements.js)
export const facilitiesAt = is => facilities(save, is);
// whether a service is offered here, and if not, why: { ok, why }
export function service(is, id) {
    const S = SERVICES[id], need = S && S.needs;
    if (!S) return { ok: false, why: "unknown service" };
    if (need && !facilitiesAt(is).includes(need)) return { ok: false, why: `${S.name} unavailable: ${FACILITIES[need].lack}.` };
    return { ok: true, why: "" };
}

// ---------- purchases and the fleet ----------
// what the next level of an upgrade costs (null when it is maxed)
export const upgradeCost = id => { const u = UPS.find(x => x.id === id), lv = save.up[id]; return u && fits(id) && lv < u.cost.length ? price(u.cost[lv]) : null; };
// buy the next level of an upgrade: false (and nothing changes) if it is maxed, unaffordable or not sold here
export function buyUpgrade(is, id) {
    const cost = upgradeCost(id);
    if (cost === null || save.coins < cost || !service(is, "upgrades").ok) return false;
    save.coins -= cost; save.up[id]++;
    spec(); persist();
    return true;
}
// fly one of your aircraft, buying it first if you don't own it yet
export function chooseAircraft(is, id) {
    const a = AC[id];
    if (!a || save.plane === id) return false;
    if (!save.owned.includes(id)) {
        const cost = price(a.cost);
        if (save.coins < cost || !service(is, "aircraft").ok) return false;
        save.coins -= cost; save.owned.push(id);
    }
    save.plane = id; spec(); persist();
    return true;
}
// what an aircraft would be with the upgrades you have, against the one you fly: for the fleet's comparison
export function aircraftNumbers(id) {
    const keep = save.plane;
    save.plane = id; spec();
    const n = { mass: MASS, cap: SP.cap, crates: SP.crates, lift: liftCrates(), range: rangeEst() };
    save.plane = keep; spec();
    return n;
}

// ---------- the destination and the load ----------
// save.dest is the strip picked to fly to next (null: the next island along the chain). save.job is the load aboard
// for it: { to, from, crates, pay }, only to a destination that pays (charted or visited: world/delivery.js), with at
// least one crate. Its pay is quoted from the strip it leaves (from), here in the hub and again at the take-off.
// the most crates the aircraft can take: what the hold takes and the engine lifts
export const maxLoad = () => liftCrates();
// what the load aboard pays from strip `is` to its destination: job.from and job.pay set
export function quote(is) {
    const j = save.job, to = j && byId(j.to);
    if (!j) return null;
    j.from = is.rw.id; j.pay = to && to.rw ? payFor(is, to, j.crates).total : 0;
    return j;
}
// The load the hub suggests from strip `is`: the most crates the aircraft lifts whose take-off run, on the level, stays
// within SUGGEST.run of the runway (src/data/pay.js); at least one if it lifts any
export function suggestLoad(is) {
    const roll = (SURF[is.rw.surf] || SURF.paved).roll, max = maxLoad();
    for (let n = max; n > 1; n--) if (runEstimate(MASS + n * CRATE, roll, 0) <= is.rw.len * SUGGEST.run) return n;
    return Math.min(1, max);
}
// Fly to strip `id` next: any strip the player knows of, even one known only by a lead, so a rumour can be followed;
// not the strip the plane is on, nor a place with no strip. A destination that pays takes the load aboard with it
// (or the suggested load, if there is none, where the strip loads cargo); one that doesn't (not charted yet: flown to explore) takes none.
export function setDest(is, id) {
    const pl = byId(id);
    if (!pl || !pl.rw || pl.rw.id === is.rw.id) return false;
    if (level(save, id) === UNKNOWN && !isLead(save, id)) return false;
    save.dest = pl.rw.id;
    if (!pays(save, pl.rw.id, is) || !service(is, "loading").ok) save.job = null;
    else {
        const n = save.job ? Math.min(save.job.crates, maxLoad()) : suggestLoad(is);
        save.job = n > 0 ? { to: pl.rw.id, crates: n } : null;
        quote(is);
    }
    persist();
    return true;
}
// back to the next island along the chain: the load comes off with the destination
export function clearDest() { if (!save.dest && !save.job) return false; save.dest = null; save.job = null; persist(); return true; }
// Load `crates` for the destination picked (0 unloads): false if there is no destination that pays, or the strip
// can't load cargo. At most what the aircraft lifts.
export function setLoad(is, crates) {
    const to = save.dest;
    if (!to || !pays(save, to, is) || !service(is, "loading").ok) return false;
    const n = Math.max(0, Math.min(maxLoad(), Math.floor(+crates || 0)));
    save.job = n > 0 ? { to, crates: n } : null;
    quote(is); persist();
    return true;
}
// unload, keeping the destination
export function cancelJob() { if (!save.job) return false; save.job = null; persist(); return true; }

// ---------- departure readiness ----------
// The checks before a take-off from strip `is` with `crates` aboard to strip `t`: the numbers the hub's summary shows,
// warnings, and blocks: anything that stops the take-off, each with what to do about it. A block is only raised when
// carrying less would clear it, so the plane is never stuck on a strip. to: the point the leg is reckoned to (by
// default the target's runway; for a place not yet charted, where the player believes it is: discovery.js aim()).
export function readiness(is, t, crates, to = t.rw) {
    const kg = crates * CRATE, m = MASS + kg, roll = (SURF[is.rw.surf] || SURF.paved).roll, len = Math.round(is.rw.len);
    const d = Math.hypot(to.x - is.rw.x, to.z - is.rw.z), range = rangeEst(), lift = liftCrates();
    const run = slope => Math.round(runEstimate(m, roll, slope) / 10) * 10, empty = slope => Math.round(runEstimate(MASS, roll, slope) / 10) * 10;
    const R = { kg, mass: m, d, range, lift, len, blocks: [], warns: [] };
    R.run = run; R.empty = empty;
    if (crates > lift) R.blocks.push({ id: "overload", text: `Overloaded: ${crates} ${crates === 1 ? "crate" : "crates"} aboard, but this aircraft lifts ${lift}.`, fix: lift ? "Unload, or fly an aircraft that lifts more." : "Unload, or upgrade the engine." });
    if (range < d * 1.15) R.warns.push({ id: "range", text: `Range about ${(range / 1000).toFixed(1)} km for a ${(d / 1000).toFixed(1)} km leg: tight.`, fix: "Upgrade the tank or propeller." });
    return R;
}
// the run for this load against the strip, once the take-off direction is known (grade: the slope along it)
export function runCheck(R, grade) {
    const est = R.run(grade), empty = R.empty(grade);
    if (R.kg && est > R.len && empty <= R.len) R.blocks.push({ id: "runway", text: `Take-off run about ${est} m with this load: longer than the ${R.len} m runway.`, fix: "Carry fewer crates." });
    else if (est > R.len * 0.75) R.warns.push({ id: "run", text: `Take-off run about ${est} m of the ${R.len} m runway: tight.`, fix: "Use the brake run-up and 10° of flaps, or carry less." });
    return est;
}
