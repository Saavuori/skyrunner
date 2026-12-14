import { AC, MASS, SP, UPS, persist, price, save, spec } from "./progress.js";
import { CRATE, SURF, liftCrates, rangeEst, runEstimate } from "./world/jobs.js";
import { FACILITIES, SERVICES, STRIPS } from "./data/services.js";
import { UNKNOWN, isLead, level } from "./discovery.js";
import { byId } from "./world/islands.js";
import { accept, cancel, focus, legTarget } from "./world/contracts.js";

// ---------- ground operations: what the strip offers and what the hub may do ----------
// The rules behind the ground operations hub (src/ui/hub.js). The hub renders what these return and asks these
// functions to change the save; it never edits coins, upgrades, aircraft or the job itself. Each action checks its
// own conditions again, so a stale button can't buy twice or load more than the plane lifts.

// the facilities of a strip, from its kind (src/data/services.js)
export const facilitiesAt = is => STRIPS[is.easy ? "easy" : "main"] || [];
// whether a service is offered here, and if not, why: { ok, why }
export function service(is, id) {
    const S = SERVICES[id], need = S && S.needs;
    if (!S) return { ok: false, why: "unknown service" };
    if (need && !facilitiesAt(is).includes(need)) return { ok: false, why: `${S.name} unavailable: ${FACILITIES[need].lack}.` };
    return { ok: true, why: "" };
}

// ---------- purchases and the fleet ----------
// what the next level of an upgrade costs (null when it is maxed)
export const upgradeCost = id => { const u = UPS.find(x => x.id === id), lv = save.up[id]; return u && lv < u.cost.length ? price(u.cost[lv]) : null; };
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

// ---------- contracts and the load ----------
// The rules are world/contracts.js's; these add the strip's own conditions (the mission board needs the cargo shed)
// and save the result.
// take contract `key` from the board here: { ok, why }. Its load goes aboard and its destination onto the map.
export function acceptContract(is, key) {
    const sv = service(is, "jobs");
    if (!sv.ok) return { ok: false, why: sv.why };
    const r = accept(save, is, key);
    if (r.ok) { const t = legTarget(save); if (t && t !== is.rw.id) setDest(is, t); persist(); }
    return r;
}
// give contract `id` up (its organisation's reputation suffers, as the hub says before the confirming tap)
export function cancelContract(id) { if (!cancel(save, id)) return false; persist(); return true; }
// put contract `id` in hand next, here
export function focusContract(is, id) { if (!focus(save, id, is.rw.id)) return false; persist(); return true; }
// unload a load that belongs to no contract and give the delivery up (one aboard a contract goes with the contract)
export function cancelJob() { if (!save.job) return false; if (save.job.cid) return cancelContract(save.job.cid); save.job = null; persist(); return true; }

// ---------- the next destination (picked on the map, src/ui/atlas.js) ----------
// Fly to strip `id` next (when no job is aboard, which goes first): any strip the player knows of, even one known
// only by a lead, so a rumour can be followed; not the strip the plane is on, nor a place with no strip
export function setDest(is, id) {
    const pl = byId(id);
    if (!pl || !pl.rw || pl.rw.id === is.rw.id) return false;
    if (level(save, id) === UNKNOWN && !isLead(save, id)) return false;
    save.dest = pl.rw.id; persist();
    return true;
}
// back to the next island along the chain
export function clearDest() { if (!save.dest) return false; save.dest = null; persist(); return true; }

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
