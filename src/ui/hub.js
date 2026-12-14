import { $ } from "../util.js";
import { AC, MASS, SP, UPS, devMode, price, reach, save } from "../progress.js";
import { TYPE_NAMES, islandOf } from "../world/islands.js";
import { CRATE, MISSION, SURF, approachKt, liftCrates, rotateKt } from "../world/jobs.js";
import { landingSense, rwyNum, stripText, takeoffSense } from "../world/beacons.js";
import { WEATHER, planFlight, visKm } from "../world/weather.js";
import { clock, clockText, isNight } from "../world/daytime.js";
import { LOOKS, dressPlane } from "../plane/upgrades.js";
import { boughtT, focus, hintT, orbit, preview, setBoughtT, setCrates, setFocus, setPreview, sparkle } from "./hangar.js";
import { windOn, st } from "../flight/physics.js";
import { windText } from "../tick.js";
import { REC, startReplay } from "../replay.js";
import { chime } from "../audio.js";
import { refreshLand } from "../world/airfield.js";
import { FACILITIES, SERVICES } from "../data/services.js";
import { acceptContract, aircraftNumbers, buyUpgrade, cancelContract, cancelJob, chooseAircraft, clearDest, facilitiesAt, focusContract, readiness, runCheck, service, setDest, upgradeCost } from "../ops.js";
import { BOARD, CATS, GROUPS, ORGS, QUALS, TIERS, board, legList, objText, pilotOf, stepText } from "../world/contracts.js";
import { arrival, departHub, parkFromHub, restUntilMorning, show, target } from "../game.js";
import { CHARTED, SIGHTED, VISITED, aim, bearing, compass, leadArea, level, tally } from "../discovery.js";
import { CHART } from "../data/discovery.js";
import { drawPreview, openAtlas } from "./atlas.js";
import { unchartedInRange } from "../world/jobs.js";
import { byId } from "../world/islands.js";

// ---------- the ground operations hub ----------
// What you see on any airstrip once the plane has stopped (docs/MASTER_PLAN_ADDENDUM.md, section 21): the plane under
// work lights in the hangar scene (ui/hangar.js), and beside it one panel with a navigation rail (a bottom bar on a
// phone held upright) over the areas below, and the departure summary with Take off and Back to the aircraft.
// The rules (what the strip offers, what may be bought or loaded, what stops a departure) are in ops.js; this module
// renders them and passes the taps on.

// the areas: main ones stay in the phone's bottom bar, the others go under More there. need: the service the area's
// actions depend on (src/data/services.js)
const ICON = {
    missions: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 3h6v3H9zM8.5 11h7M8.5 15h5"/>',
    cargo: '<path d="M3 8l9-5 9 5v8l-9 5-9-5zM3 8l9 5 9-5M12 13v8"/>',
    fleet: '<path d="M2.5 13.5l8-2.2 3.6-7.3h1.9l-1 7.5 6.5 1.2v2.1l-6.5 1 .9 4.7h-1.8l-3.8-4.9-7.8-.6z"/>',
    up: '<path d="M12 20V5M6 11l6-6 6 6"/><path d="M5 20h14"/>',
    map: '<path d="M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3zM9 3v15M15 6v15"/>',
    services: '<path d="M4.5 21V5.5a2 2 0 012-2h5a2 2 0 012 2V21M3 21h12M13.5 9h2l3 3v6a1.5 1.5 0 01-3 0v-3h-2.5M7.5 8h4"/>',
    log: '<path d="M5 4h9a4 4 0 014 4v12H9a4 4 0 01-4-4zM9 9h5M9 13h5"/>',
    more: '<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>',
};
export const AREAS = [
    { id: "missions", label: "Missions", title: "Mission control", main: true, need: "jobs" },
    { id: "cargo", label: "Cargo", title: "Cargo and loading", main: true, need: "loading" },
    { id: "fleet", label: "Fleet", title: "Hangar and fleet", main: true },
    { id: "up", label: "Upgrades", title: "Upgrades", main: true, need: "upgrades" },
    { id: "map", label: "Map", title: "Map and discoveries" },
    { id: "services", label: "Services", title: "Services" },
    { id: "log", label: "Flight log", title: "Flight log" },
];
const icon = id => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[id]}</svg>`;
const pct = (a, b) => Math.round(a / b * 100) + "%";
const plural = (n, one, many = one + "s") => `${n} ${n === 1 ? one : many}`;
const CRUISE = 46;   // m/s: what rangeEst() assumes, for flight-time estimates

// the hub's own state: the area on show, Mission Control's filters (pick: the group on show, the full board or the
// recommended few, the sort, a tier, a destination picked on the map, and the last refusal), a purchase or a
// cancellation waiting for its confirming tap, the phone's More menu
export let htab = "log", pick = { grp: "now", all: false, sort: "rec", tier: 0, dest: null, why: "" };
let arm = null, more = false, here = null, footOpen = false;
const CHEV = '<svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 10l5 5 5-5"/></svg>';
export function setHtab(v) { htab = v; arm = null; more = false; }
export function resetPick() { arm = null; pick.dest = null; pick.why = ""; footOpen = false; }

// the strip the plane is on, the load aboard, and where the leg goes
function leg(is) {
    const job = save.job, crates = job ? job.crates : 0;
    return { job, crates, t: target() };
}
// Mission Control's board here (world/contracts.js), or null where the strip has no mission board
const boardAt = is => service(is, "jobs").ok ? board(save, is) : null;
// a button that spends coins: the first tap arms it, the second buys (free things need one tap)
const confirmBtn = (key, attr, label, cost, disabled) => arm === key && cost > 0
    ? `<button class="confirm" ${attr}>Confirm · ${cost} coins</button>`
    : `<button ${attr} ${disabled ? "disabled" : ""}>${label}</button>`;
const offNote = (is, id) => { const s = service(is, id); return s.ok ? "" : `<p class="note off">${s.why}</p>`; };

// ---------- the areas ----------
function logArea(is) {
    const { lines, ld } = arrival, rep = [];
    if (arrival.to) rep.push(`Take-off run <b>${arrival.to} m</b>${arrival.toLen ? `, ${pct(arrival.to, arrival.toLen)} of that runway` : ""}.`);
    if (ld) rep.push(`${ld.used <= ld.len * 0.5 ? "Short-field landing" : ld.used <= ld.len * 0.8 ? "Good landing" : "Long landing"}: touched down <b>${ld.past} m</b> past the threshold at ${ld.sink.toFixed(1)} m/s and stopped after <b>${ld.roll} m</b>${ld.best ? ` <span class="best">new best</span>` : save.best.ld ? ` (best ${save.best.ld} m)` : ""}, using ${pct(ld.used, ld.len)} of the ${ld.len} m runway.`);
    const fresh = arrival.at === is.rw.id;
    const sum = lines.reduce((a, l) => a + l[1], 0), money = v => `${v < 0 ? "−" : "+"}${Math.abs(v)}`;
    return `${fresh && lines.length ? `<div class="reward">${lines.map(l => `<div>${l[0]} <span class="${l[1] < 0 ? "neg" : ""}">${money(l[1])}</span></div>`).join("")}${lines.length > 1 ? `<div class="total">Total <span class="${sum < 0 ? "neg" : ""}">${money(sum)} coins</span></div>` : ""}</div>` : fresh ? `<p class="note">Refuelled. You've been here before, so no reward this time.</p>` : `<p class="note">No new flight since you landed here.</p>`}
        ${fresh && arrival.notes && arrival.notes.length ? `<div class="flight notes">${arrival.notes.map(x => `<div>${x}</div>`).join("")}</div>` : ""}
        ${fresh && rep.length ? `<div class="flight">${rep.map(x => `<div>${x}</div>`).join("")}</div>` : ""}
        ${fresh && ld && REC.len > 40 ? `<p><button class="alt" data-replay="1">Watch the landing</button></p>` : ""}
        ${fresh ? foundBlock() : ""}
        <div class="facts"><div><span>Islands reached</span><b>${reach() + 1}</b></div><div><span>Airstrips visited</span><b>${save.visited.length}</b></div><div><span>Deliveries</span><b>${save.trips}</b></div>
        <div><span>Best take-off run</span><b>${save.best.to ? save.best.to + " m" : "none yet"}</b></div><div><span>Best landing roll</span><b>${save.best.ld ? save.best.ld + " m" : "none yet"}</b></div></div>
        ${flightList()}`;
}
// what the last flight found: places sighted and charted on the way, and the leads the locals gave on landing
function foundBlock() {
    const name = id => { const pl = byId(id), lv = level(save, id); return lv >= CHARTED ? pl.name : pl.rw ? "an uncharted island" : "an islet"; };
    const lines = arrival.found.map(id => `${level(save, id) >= CHARTED ? "Charted" : "Sighted"} <b>${name(id)}</b>.`);
    for (const id of arrival.leads) { const L = leadArea(id), d = Math.hypot(L.x - here.rw.x, L.z - here.rw.z); lines.push(`The locals talk of an island about <b>${Math.max(1, Math.round(d / 1000))} km ${compass(bearing(here.rw.x, here.rw.z, L.x, L.z))}</b>: a new lead on the map.`); }
    return lines.length ? `<div class="found">${lines.map(l => `<div>${l}</div>`).join("")}<div><button class="alt" data-atlas="1">See them on the map</button></div></div>` : "";
}
// the route atlas: the last flights, newest first; each opens on the map
function flightList() {
    const T = save.tracks.slice(-8).reverse();
    if (!T.length) return `<h4>Recent flights</h4><p class="note">Your flights are drawn on the map once you have flown one.</p>`;
    const nm = id => { if (!id) return "nowhere"; const pl = byId(id); return !pl ? "?" : level(save, id) >= CHARTED ? pl.name : "an uncharted strip"; };
    return `<h4>Recent flights</h4><div class="jobs places">${T.map(t => `<button class="job" data-track="${t.no}"><b>${nm(t.from)} → ${t.out === "landed" ? nm(t.to) : t.out === "crashed" ? "crashed" : "turned back"}</b><span>${t.km} km · ${Math.max(1, Math.round(t.s / 60))} min · ${(AC[t.ac] || {}).name || ""}${t.wx ? " · " + (WEATHER[t.wx] || { name: t.wx }).name : ""}</span>${t.found && t.found.length ? `<i>${t.found.length} found</i>` : ""}</button>`).join("")}</div>`;
}
// ---------- Mission Control (docs/MASTER_PLAN_ADDENDUM.md, section 23) ----------
// The board's words and buttons; what is on it, whether it may be taken and what taking it does are world/contracts.js's.
const loadWords = L => L.do === "pax" ? (L.goods === "passengers" || L.goods === "tourists" ? plural(L.crates, "passenger") : L.goods) : `${plural(L.crates, "crate")} · ${L.crates * CRATE} kg`;
const tierTag = (t, lock) => `<span class="tier t${t}">${lock ? "Locked · " : ""}T${t} ${TIERS[t].name}</span>`;
const reqList = reqs => reqs.length ? `<ul class="reqs">${reqs.map(r => `<li class="${r.ok ? "ok" : "no"}">${r.text}</li>`).join("")}</ul>` : "";
// the pilot: tiers open and locked, experience, landings, qualifications
function pilotBlock(B) {
    const p = pilotOf(save), g = p.landings.slice(-5), good = g.filter(x => x === "b" || x === "g").length;
    return `<div class="pilot"><div class="tiers">${B.tiers.map(t => `<span class="tier t${t.t}${t.open ? "" : " lock"}">T${t.t} ${t.name}</span>`).join("")}</div>
        <div class="facts small"><div><span>Experience</span><b>${p.xp} XP</b></div><div><span>Contracts done</span><b>${p.missions}</b></div><div><span>Last landings</span><b>${g.length ? `${good} of ${g.length} good` : "none yet"}</b></div></div>
        <div class="chips quals">${Object.entries(QUALS).map(([k, q]) => `<span class="${p.quals.includes(k) ? "" : "dim"}">${q.name}</span>`).join("")}</div></div>`;
}
// the contracts held, the one in hand first: where each stands and what to do next
function heldBlock(is) {
    const C = save.contracts;
    if (!C.length) return "";
    return `<h4>Your contracts</h4>${C.map((c, i) => {
        const blocked = i > 0 && save.job && save.job.cid && save.job.cid !== c.id;
        return `<div class="cc held${i === 0 ? " now" : ""}"><div class="cch"><b>${c.name}</b>${tierTag(c.tier)}</div>
            <div class="ccsub">${i === 0 ? "In hand" : "Waiting its turn"} · leg ${Math.min(c.leg + 1, c.legs.length)} of ${c.legs.length} · ${c.flights} of ${plural(c.due, "flight")} used · ${ORGS[c.org] || ""}</div>
            <p class="next">Next: <b>${stepText(save, c)}</b>.</p>
            <ol class="legs">${legList(save, c).map(l => `<li class="${l.state}${l.ok === false ? " miss" : ""}">${l.text}</li>`).join("")}</ol>
            <div class="row">${i > 0 ? `<button class="alt small" data-cfocus="${c.id}" ${blocked ? "disabled" : ""}>${blocked ? "After the load aboard" : "Fly this one next"}</button>` : ""}
            ${arm === "cancel:" + c.id ? `<button class="confirm small" data-cancel="${c.id}">Confirm: give it up</button>` : `<button class="alt small" data-cancel="${c.id}">Give up</button>`}</div>
            ${arm === "cancel:" + c.id ? `<p class="note warn">Giving it up costs ${BOARD.cancelRep} reputation with ${ORGS[c.org] || "them"}${save.job && save.job.cid === c.id ? ", and its load comes off" : ""}. Legs already done stay paid.</p>` : ""}</div>`;
    }).join("")}`;
}
// one offer's card: what, where, how far and long, what it pays and asks, its risks, and what is missing
function offerCard(o, full) {
    const objs = [...new Set(o.legs.flatMap(L => L.obj.map(x => objText(x, L))))], pax = o.legs.find(L => L.do === "pax"), load = o.legs.find(L => L.crates);
    const firstPlace = o.legs[0].to;
    return `<div class="cc${o.ok ? "" : " unfit"}${o.rec ? " rec" : ""}" data-key="${o.key}"><div class="cch"><b>${o.name}</b>${tierTag(o.tier)}</div>
        <div class="ccsub">${CATS[o.cat].name} · ${ORGS[o.org]}${o.rec ? " · <em>recommended</em>" : ""}</div>
        <p class="ccd">${o.desc}</p><div class="ccr">${o.route}</div>
        <div class="ccf"><span>${o.km.toFixed(1)} km</span><span>about ${o.mins} min</span><span>${plural(o.legs.length, "leg")}</span>${load ? `<span>${pax && !o.legs.some(L => L.crates && L.do !== "pax") ? loadWords(pax) : loadWords(load)}</span>` : ""}<span>due within ${plural(o.due, "flight")}</span></div>
        <div class="ccp"><b>${o.pay + o.bonus} coins</b> <small>${o.pay} + ${o.bonus} on completion</small> · ${o.xp} XP${o.grants ? ` · earns <b>${QUALS[o.grants].name}</b>` : ""}</div>
        ${objs.length ? `<div class="cco">Objectives: ${objs.join("; ")}</div>` : ""}
        ${o.risks.length ? `<div class="risks">${o.risks.map(r => `<span>${r}</span>`).join("")}</div>` : ""}
        ${o.reqs.length ? reqList(o.reqs) : ""}
        ${o.missing.length ? `<div class="miss"><b>Your aircraft can't fly it yet:</b> ${o.missing.join(" ")}</div>` : ""}
        <div class="row"><button class="main small" data-accept="${o.key}" ${!o.ok || full ? "disabled" : ""}>${!o.ok ? "Not with this aircraft" : full ? `You hold ${BOARD.active} already` : "Accept"}</button><button class="alt small" data-atlas-sel="${firstPlace}">On the map</button></div></div>`;
}
// a locked template's card: what it is, and every prerequisite, met or not
const lockedCard = o => `<div class="cc lock"><div class="cch"><b>${o.name}</b>${tierTag(o.tier, true)}</div>
    <div class="ccsub">${CATS[o.cat].name} · ${ORGS[o.org]}${o.grants ? ` · earns ${QUALS[o.grants].name}` : ""}</div><p class="ccd">${o.desc}</p>
    <div class="cco">To unlock:</div>${reqList(o.reqs)}</div>`;
const SORTS = { rec: ["Recommended", (a, b) => b.score - a.score], reward: ["Reward", (a, b) => (b.pay + b.bonus) - (a.pay + a.bonus)], distance: ["Distance", (a, b) => a.km - b.km], deadline: ["Deadline", (a, b) => a.due - b.due], tier: ["Tier", (a, b) => a.tier - b.tier || b.score - a.score] };
function missionsArea(is) {
    const { job } = leg(is), off = offNote(is, "jobs"), B = boardAt(is);
    if (job && !job.cid) {
        // a load that belongs to no contract (an old save's, or a test's): deliver it or give it up
        const t = islandOf(job.to);
        return `${off}<div class="contract"><h3>Aboard: ${job.kind === "passengers" ? plural(job.crates, "passenger") : `${job.crates * CRATE} kg of ${job.goods}`}</h3>
            <p>For <b>${t.name}</b>, ${(Math.hypot(t.rw.x - is.rw.x, t.rw.z - is.rw.z) / 1000).toFixed(1)} km away. ${MISSION[job.kind || "cargo"](job)}. Pays <b>${Number.isFinite(job.pay) ? job.pay : job.crates * job.rate} coins</b> on delivery.</p>
            ${arm === "cancel" ? `<button class="confirm" data-unload="1">Confirm: unload and give it up</button>` : `<button class="alt" data-unload="1">Unload and give it up</button>`}</div>`;
    }
    if (!B) return `${off}${heldBlock(is)}`;
    const unc = unchartedInRange(is), uncNote = unc ? `<p class="note">${unc === 1 ? "One more airstrip" : `${unc} more airstrips`} in range ${unc === 1 ? "isn't" : "aren't"} on your chart: no delivery goes where you haven't charted. Charting contracts send you to look.</p>` : "";
    const full = save.contracts.length >= BOARD.active;
    const fits = o => (!pick.tier || o.tier === pick.tier) && (!pick.dest || o.legs.some(L => L.to === pick.dest));
    const offers = B.offers.filter(fits).sort(SORTS[pick.sort][1]), locked = B.locked.filter(o => !pick.tier || o.tier === pick.tier);
    const counts = { now: B.offers.filter(o => o.ok).length, locked: B.locked.length };
    for (const g of Object.keys(GROUPS)) counts[g] = B.offers.filter(o => o.group === g).length;
    const grp = pick.grp;
    let list;
    if (grp === "locked") list = locked.length ? locked.map(lockedCard).join("") : `<p class="note">Nothing is locked: every tier is open to you.</p>`;
    else {
        const shown = grp === "now" ? (pick.all || pick.dest ? offers : offers.filter(o => o.rec)) : offers.filter(o => o.group === grp);
        const more = grp !== "now" ? B.locked.filter(o => o.group === grp).length : 0;
        list = (shown.length ? shown.map(o => offerCard(o, full)).join("") : `<p class="note">${grp === "now" ? "Nothing on the board here fits." : "No contract of this kind on the board here today."}${B.offers.length && grp === "now" ? "" : " Other strips, other days and new places bring other work."}</p>`)
            + (grp === "now" && !pick.dest && offers.length > shown.length ? `<p><button class="alt small" data-all="1">Show the full board: ${plural(offers.length, "contract")}</button></p>` : grp === "now" && pick.all && !pick.dest ? `<p><button class="alt small" data-all="0">Only the recommended</button></p>` : "")
            + (more ? `<p class="note">${plural(more, "more contract")} of this kind ${more === 1 ? "is" : "are"} locked: see Locked.</p>` : "");
    }
    const chip = (id, label) => `<button class="${grp === id ? "sel" : ""}" data-grp="${id}">${label}<i>${counts[id]}</i></button>`;
    return `${off}${pilotBlock(B)}${heldBlock(is)}
        ${pick.why ? `<p class="note off">${pick.why}</p>` : ""}
        <h4>The board here</h4>
        <div class="mfilt">${chip("now", "Available now")}${Object.entries(GROUPS).map(([g, n]) => chip(g, n)).join("")}${chip("locked", "Locked")}</div>
        <div class="msort"><label>Sort <select data-sort="1">${Object.entries(SORTS).map(([k, [n]]) => `<option value="${k}" ${pick.sort === k ? "selected" : ""}>${n}</option>`).join("")}</select></label>
            <label>Tier <select data-tierf="1"><option value="0">All</option>${Object.keys(TIERS).map(t => `<option value="${t}" ${pick.tier === +t ? "selected" : ""}>T${t} ${TIERS[t].name}</option>`).join("")}</select></label>
            ${pick.dest ? `<button class="alt small" data-dest-clear="1">Only to ${islandOf(pick.dest).name}: show all</button>` : ""}</div>
        <div class="cards">${list}</div>${uncNote}
        <p class="note">Contracts are judged the same in every control profile; Pilot and Simulation earn a little more experience. Deadlines count the flights you make while a contract is in hand.</p>`;
}
function cargoArea(is) {
    const { job, crates } = leg(is), kg = crates * CRATE, m = MASS + kg, off = offNote(is, "loading");
    const manifest = job ? `<p>Aboard: <b>${job.kind === "passengers" ? plural(job.crates, "passenger") : `${kg} kg of ${job.goods}`}</b> for <b>${islandOf(job.to).name}</b>.${job.cid ? " It belongs to the contract in hand: see Missions." : " Unload it under Missions."}</p>`
        : `<p class="note">Nothing loaded. A contract's load goes aboard when you accept it, where it waits. <button class="alt" data-tab="missions">Mission control</button></p>`;
    const bar = (n, of, label) => `<div class="bar"><span>${label}</span><i><b style="width:${of ? Math.min(100, n / of * 100) : 0}%"></b></i><span>${n} of ${of}</span></div>`;
    return `${off}${manifest}
        ${bar(crates, SP.crates, "Hold")}${bar(crates, liftCrates(), "Engine lifts")}
        <p class="note">${kg ? `Loaded: ${m} kg, ${pct(kg, MASS)} over empty. Rotate at about ${rotateKt(m)} kt and approach at about ${approachKt(m)} kt (empty: ${rotateKt(MASS)} and ${approachKt(MASS)}). Heavier means slower climbs, sluggish controls and a softer touchdown needed.`
            : `Every crate pays, but makes the plane heavier: longer take-off runs, faster stalls, slower climbs and harder landings. Empty, rotate at about ${rotateKt(MASS)} kt.`}</p>`;
}
function fleetArea(is) {
    const a = AC[save.plane], cur = aircraftNumbers(save.plane), off = offNote(is, "aircraft");
    const gear = arrival.at === is.rw.id && arrival.lines.some(l => /Gear repairs/.test(l[0])) ? "repaired after the heavy landing" : "sound";
    const facts = `<div class="facts"><div><span>Empty mass</span><b>${cur.mass} kg</b></div><div><span>Tank</span><b>${Math.round(cur.cap)} L</b></div><div><span>Hold</span><b>${Math.round(cur.crates)} crates</b></div>
        <div><span>Lifts</span><b>${cur.lift} crates</b></div><div><span>Range</span><b>${(cur.range / 1000).toFixed(1)} km</b></div><div><span>Gear</span><b>${gear}</b></div></div>`;
    const cmp = (n, k, unit, f = v => Math.round(v)) => { const d = f(n[k]) - f(cur[k]); return d ? ` <em class="${d > 0 ? "plus" : "minus"}">${d > 0 ? "+" : "−"}${Math.abs(d)}${unit}</em>` : ""; };
    const planes = Object.entries(AC).map(([id, p]) => {
        const own = save.owned.includes(id), flying = save.plane === id, cost = price(p.cost), n = aircraftNumbers(id), canBuy = own || service(is, "aircraft").ok;
        const vs = flying ? "" : `<p class="vs">Against yours: lifts ${n.lift}${cmp(n, "lift", "")} · range ${(n.range / 1000).toFixed(1)} km${cmp(n, "range", " km", v => Math.round(v / 100) / 10)} · tank ${Math.round(n.cap)} L${cmp(n, "cap", " L")}</p>`;
        return `<div class="up${flying ? " sel" : ""}"><h3>${p.name}<small>${flying ? "flying" : own ? "in the hangar" : cost ? cost + " coins" : "free"}</small></h3><p>${p.desc}</p>${vs}
            ${confirmBtn("ac:" + id, `data-ac="${id}"`, flying ? "Flying" : own ? "Fly this one" : save.coins < cost ? `Needs ${cost} coins` : `Buy · ${cost || "free"}`, own ? 0 : cost, flying || !canBuy || (!own && save.coins < cost))}</div>`;
    }).join("");
    return `${devMode() ? `<p class="note dev">Developer mode is on: upgrades and aircraft cost nothing. Switch it off under Settings, Flying.</p>` : ""}
        <div class="up sel current"><h3>${a.name}<small>flying</small></h3>${facts}</div>${off}
        <h4>Your fleet and aircraft for sale</h4><div class="ups">${planes}</div><p class="note">Upgrades fit every aircraft. Switching aircraft keeps the job aboard if the new one can lift it.</p>`;
}
function upArea(is) {
    const off = offNote(is, "upgrades"), ok = !off;
    return `${devMode() ? `<p class="note dev">Developer mode is on: upgrades and aircraft cost nothing. Switch it off under Settings, Flying.</p>` : ""}${off}<p class="note">Tap an upgrade to see it on the plane before you buy it. Drag the picture to look around.</p><div class="ups">${UPS.map(u => {
        const lv = save.up[u.id], max = u.cost.length, cost = price(u.cost[lv]);
        return `<div class="up${focus === u.id ? " sel" : ""}" data-focus="${u.id}"><h3>${u.name}<small>level ${lv} of ${max}</small></h3><div class="pips">${u.cost.map((_, i) => `<i class="${i < lv ? "f" : ""}"></i>`).join("")}</div><p>${u.desc}</p>
            <p class="look">${lv < max ? `Next look: ${LOOKS[u.id][lv]}` : `Fully upgraded: ${LOOKS[u.id][max - 1].replace(/^A /, "a ")}`}</p>
            ${confirmBtn("up:" + u.id, `data-up="${u.id}"`, lv >= max ? "Maxed" : save.coins < cost ? `Needs ${cost} coins` : `Upgrade · ${cost || "free"}`, lv >= max ? 0 : cost, !ok || lv >= max || save.coins < cost)}</div>`;
    }).join("")}</div>`;
}
// the map area: a small copy of the map (tap it, or the button, for the full-screen map), what has been found, the
// leads to follow and the places charted
function mapArea(is) {
    const n = tally(save), places = [], o = is.rw;
    const dist = (x, z) => Math.hypot(x - o.x, z - o.z), lab = (x, z) => `${(dist(x, z) / 1000).toFixed(1)} km ${compass(bearing(o.x, o.z, x, z))}`;
    for (const l of save.leads) { if (level(save, l.id) !== 0) continue; const L = leadArea(l.id); places.push({ id: l.id, d: dist(L.x, L.z), html: `<b>Rumoured island</b><span>about ${Math.max(1, Math.round(dist(L.x, L.z) / 1000))} km ${compass(bearing(o.x, o.z, L.x, L.z))}</span><i>lead</i>` }); }
    for (const [id, lv] of Object.entries(save.places)) {
        const pl = byId(id);
        if (!pl || pl.id === is.id) continue;
        if (lv === SIGHTED) { if (pl.rw) places.push({ id, d: dist(pl.x, pl.z), html: `<b>Uncharted ${pl.easy ? "islet" : "island"}</b><span>${lab(pl.x, pl.z)}</span><i>sighted: chart it</i>` }); }
        else if (pl.rw) places.push({ id, d: dist(pl.rw.x, pl.rw.z) - (lv === VISITED ? 0 : 1e6), html: `<b>${pl.name}</b><span>${lab(pl.rw.x, pl.rw.z)}</span><i>${lv === VISITED ? "visited" : "charted"}</i>` });
    }
    places.sort((a, b) => a.d - b.d);
    return `<canvas id="hmapc" role="button" tabindex="0" aria-label="The map: tap to open it full screen"></canvas>
        <div class="row"><button class="main" data-atlas="1">Open the map</button></div>
        <div class="chips tally"><span><b>${n.visited}</b>visited</span><span><b>${n.charted}</b>charted</span><span><b>${n.sighted}</b>sighted</span><span><b>${n.leads}</b>${n.leads === 1 ? "lead" : "leads"}</span></div>
        <p class="note">Islands you see from the air are <b>sighted</b>. Fly within ${(CHART.near / 1000).toFixed(1)} km of one, below ${Math.round(CHART.maxAlt * 3.28 / 100) * 100} ft, for a few seconds to <b>chart</b> it: its name, runway and approach. Land on it to <b>visit</b>: the locals then tell of islands further on.</p>
        ${places.length ? `<h4>Places</h4><div class="jobs places">${places.map(p => `<button class="job" data-atlas-sel="${p.id}">${p.html}</button>`).join("")}</div>` : ""}`;
}
function servicesArea(is) {
    const has = facilitiesAt(is), repaired = arrival.at === is.rw.id && arrival.lines.find(l => /Gear repairs/.test(l[0]));
    const row = (id, status, extra = "") => { const s = service(is, id); return `<div class="svc${s.ok ? "" : " off"}"><b>${SERVICES[id].name}</b><span>${s.ok ? status : s.why}</span>${s.ok ? extra : ""}</div>`; };
    const night = isNight() || isNight(clock + 1.2);
    return `<div class="chips">${Object.entries(FACILITIES).map(([k, f]) => `<span class="${has.includes(k) ? "" : "no"}">${f.name}</span>`).join("")}</div>
        ${row("refuel", `Tank full: ${Math.round(SP.cap)} L, free at every stop.`)}
        ${row("repair", repaired ? `The gear was repaired after the heavy landing: ${-repaired[1]} coins.` : "The aircraft needs no repairs.")}
        ${row("rest", night ? `It is ${clockText(clock)}${isNight() ? ", night" : ": the light is going"}.` : `It is ${clockText(clock)}, daylight.`, night ? `<button class="alt" data-wait="1">Wait for morning</button>` : "")}
        ${row("jobs", "Jobs to nearby airstrips: see Missions.")}${row("loading", "Crates and passengers: see Cargo.")}
        ${row("upgrades", "Engine, propeller, tank, wing and more: see Upgrades.")}${row("aircraft", "Aircraft for sale: see Fleet.")}`;
}

// ---------- the departure summary ----------
function footer(is) {
    const { t, crates } = leg(is), a = aim(save, t), R = readiness(is, t, crates, a), ts = takeoffSense(is.rw, t, t.wind), grade = (is.rw.slope || 0) * ts;
    const est = runCheck(R, grade), ls = landingSense(t, is.rw.x, is.rw.z), fc = planFlight(t), W = WEATHER[fc.kind];
    const brg = (Math.atan2(t.rw.x - is.rw.x, -(t.rw.z - is.rw.z)) * 180 / Math.PI + 360) % 360, xk = Math.round(Math.abs(windOn(t.rw, ls, t.wind).cross) * 1.944);
    const night = isNight(), dusk = !night && isNight(clock + 1.2);
    const dir = compass(bearing(is.rw.x, is.rw.z, a.x, a.z));
    // one line: where to, how far, on what runway; a tap for the aircraft, the take-off run, the weather and the notes.
    // What stops the take-off is always there.
    const head = a.known ? `Next: <b>${t.name}</b> · ${(R.d / 1000).toFixed(1)} km · RWY ${rwyNum(t, ls)}`
        : a.lead ? `Next: <b>${a.name}</b> · about ${Math.max(1, Math.round(R.d / 1000))} km ${dir}` : `Next: <b>${a.name}</b> · ${(R.d / 1000).toFixed(1)} km ${dir}`;
    const lines = [
        a.known ? `<b>${t.name}</b>${TYPE_NAMES[t.type] ? ` (${TYPE_NAMES[t.type]})` : ""}, ${(R.d / 1000).toFixed(1)} km on ${String(Math.round(brg)).padStart(3, "0")}°, runway <b>${rwyNum(t, ls)}</b>${stripText(t.rw, ls, true) ? ` (${stripText(t.rw, ls, true)})` : ""}.`
            : a.lead ? `A lead, not on your chart. Fly into its area to sight it, then low over it to chart its strip.`
            : `Sighted, not charted. Fly low over it to chart its runway before landing.`,
        `${AC[save.plane].name} · fuel full, range ${(R.range / 1000).toFixed(1)} km · ${R.kg ? `${R.kg} kg aboard` : "empty"} · take-off run about ${est} m of ${R.len} m${grade >= 0.005 ? " uphill" : grade <= -0.005 ? " downhill" : ""}.`,
        `Wind ${windText(t.wind)}${a.known && t.wind.spd > 2.5 && xk >= 4 ? ` (${xk} kt across)` : ""} · ${W.name === "fair" ? "fair" : `<b>${W.name}</b>`}, ${Math.round(visKm(W.vis))} km${W.nCells ? `, cloud base ${Math.round(W.base * 3.28 / 100) * 100} ft` : ""} · departing ${clockText(clock)}${night ? ", <b>night</b>: the runways are lit" : dusk ? ": the light is going" : ""}.`,
    ];
    const blocks = R.blocks.map(b => `<div class="block">${b.text} ${b.fix}</div>`).join(""), warns = R.warns.map(w => `<div class="warn">${w.text} ${w.fix}</div>`).join("");
    return `<button class="dline" data-foot="1" aria-expanded="${footOpen}"><span>${head}</span>${R.warns.length && !footOpen ? `<i class="wdot" aria-label="${R.warns.length} to read">${R.warns.length}</i>` : ""}${CHEV}</button>
        <div class="ready">${footOpen ? lines.map(l => `<div>${l}</div>`).join("") + warns : ""}${blocks}</div>
        <div class="row go"><button class="main" id="bTakeoff" ${R.blocks.length ? "disabled" : ""}>Take off</button><button class="alt" id="bPark">Back to the aircraft</button>${night || dusk ? `<button class="alt" id="bWait" data-wait="1">Wait for morning</button>` : ""}</div>`;
}

// ---------- the hub itself ----------
export function hub(is) {
    here = is;
    const { crates } = leg(is), kg = crates * CRATE;
    const area = AREAS.find(a => a.id === htab) || AREAS[0];
    const body = { log: logArea, missions: missionsArea, cargo: cargoArea, fleet: fleetArea, up: upArea, map: mapArea, services: servicesArea }[area.id](is);
    const can = service(is, "upgrades").ok ? UPS.filter(u => { const c = upgradeCost(u.id); return c !== null && save.coins >= c; }).length : 0;
    const badge = { missions: save.contracts.length ? String(save.contracts.length) : "", cargo: kg ? `${kg} kg` : "", up: can ? String(can) : "", log: arrival.at === is.rw.id && arrival.lines.length ? "new" : "" };
    const navBtn = a => { const off = a.need && !service(is, a.need).ok; return `<button data-tab="${a.id}" class="${htab === a.id ? "sel" : ""}${a.main ? "" : " sec"}${off ? " off" : ""}"${off ? ` title="${service(is, a.need).why}"` : ""}>${icon(a.id)}<span>${a.label}</span>${badge[a.id] ? `<i>${badge[a.id]}</i>` : ""}</button>`; };
    const card = $("hangarCard"), old = $("hbody"), keep = old && old.dataset.tab === htab ? old.scrollTop : 0;
    card.innerHTML = `<nav id="hnav" class="${more ? "more" : ""}" aria-label="Ground operations">${AREAS.filter(a => a.main).map(navBtn).join("")}<button data-more="1" class="morebtn${!area.main ? " sel" : ""}">${icon("more")}<span>More</span></button><div class="secrow">${AREAS.filter(a => !a.main).map(navBtn).join("")}</div></nav>
        <div id="hmain"><h3 id="harea">${area.title}</h3><div id="hbody" data-tab="${htab}">${body}</div><div id="hfoot">${footer(is)}</div></div>`;
    $("hbody").scrollTop = keep;
    // the board's filter chips scroll sideways: keep the chosen one in sight
    const chips = card.querySelector(".mfilt"), chosen = chips && chips.querySelector(".sel");
    if (chosen) chips.scrollLeft = Math.max(0, chosen.offsetLeft - chips.offsetLeft - 24);
    $("hName").textContent = is.name;
    $("hCoins").textContent = `${save.coins} coins`;
    const has = facilitiesAt(is).map(f => FACILITIES[f].name);
    $("hSub").textContent = `${Math.round(is.rw.len)} m ${(SURF[is.rw.surf] || SURF.paved).name}${is.easy ? " · practice strip" : ""} · ${has.length ? has.join(", ") : "no facilities"}`;
    setCrates(crates);
    lookChip();
    show("pHangar");
    if (htab === "map") mapPreview(is);
}
// the map, full screen, from the hub: a destination can be picked on it, and a place's jobs found
function mapOpts(is) {
    const B = boardAt(is), jobs = B ? B.offers.filter(o => o.ok).map(o => ({ to: o.legs[0].to, kind: o.legs[0].kind || "cargo", label: o.name })) : [];
    return { mode: "hub", here: is, target, jobs,
        onDest: id => setDest(is, id), onClearDest: () => clearDest(),
        onJobs: id => { setHtab("missions"); Object.assign(pick, { grp: "now", dest: id }); hub(is); },
        onClose: () => { if (here === is) hub(is); } };
}
export function openHubMap(is, extra = {}) { openAtlas(Object.assign(mapOpts(is), extra)); }
function mapPreview(is) { const c = $("hmapc"); if (c) drawPreview(c, mapOpts(is)); }
// the plane shows the upgrade being looked at: its next level as a preview, or the level just bought
export function lookChip() {
    const u = focus && UPS.find(x => x.id === focus), lv = u ? save.up[u.id] : 0, max = u ? u.cost.length : 0, cost = u && lv < max ? price(u.cost[lv]) : 0, el = $("hPrev");
    dressPlane(u && preview && lv < max ? Object.assign({}, save.up, { [u.id]: lv + 1 }) : save.up);
    el.className = "";
    if (u && preview && lv < max) el.innerHTML = `<b>Preview</b> · ${u.name} level ${lv + 1}: ${LOOKS[u.id][lv]}. ${save.coins < cost ? `Needs ${cost} coins.` : cost ? `Upgrade for ${cost} coins to keep it.` : "Upgrade (free in developer mode) to keep it."}`;
    else if (u && preview) el.innerHTML = `<b>${u.name}</b> is fully upgraded.`;
    else if (u && boughtT > 0) el.innerHTML = `<b>New</b> · ${u.name} level ${lv}: ${LOOKS[u.id][lv - 1]}.`;
    else if (hintT > 0) { el.innerHTML = "Drag to look around the plane."; el.className = "hint"; }
    else el.innerHTML = "";
    el.style.display = el.innerHTML ? "block" : "none";
}

$("hangarCard").addEventListener("click", e => {
    const is = here;
    if (!is) return;
    if (e.target.id === "hmapc") return openHubMap(is);
    const b = e.target.closest("button"), ds = b ? b.dataset : {};
    if (b && b.id === "bTakeoff") return departHub(is);
    if (b && b.id === "bPark") return parkFromHub(is);
    if (ds.wait) return restUntilMorning(is);
    if (ds.replay) return startReplay("hangar");
    if (ds.more) { more = !more; return hub(is); }
    if (ds.foot) { footOpen = !footOpen; return hub(is); }
    if (ds.tab) { setHtab(ds.tab); setFocus(null); setPreview(false); setBoughtT(0); orbit.seek = true; return hub(is); }
    if (ds.atlas) return openHubMap(is);
    if (ds.atlasSel) return openHubMap(is, { sel: ds.atlasSel });
    if (ds.track) return openHubMap(is, { track: +ds.track });
    if (ds.grp) { pick.grp = ds.grp; pick.why = ""; arm = null; return hub(is); }
    if (ds.all) { pick.all = ds.all === "1"; return hub(is); }
    if (ds.destClear) { pick.dest = null; return hub(is); }
    if (ds.accept) { const r = acceptContract(is, ds.accept); pick.why = r.ok ? "" : r.why; arm = null; if (r.ok) chime([523, 784]); return hub(is); }
    if (ds.cfocus) { focusContract(is, ds.cfocus); arm = null; return hub(is); }
    if (ds.cancel) { if (arm !== "cancel:" + ds.cancel) { arm = "cancel:" + ds.cancel; return hub(is); } cancelContract(ds.cancel); arm = null; return hub(is); }
    if (ds.unload) { if (arm !== "cancel") { arm = "cancel"; return hub(is); } cancelJob(); arm = null; return hub(is); }
    if (ds.ac) {
        const id = ds.ac, own = save.owned.includes(id), cost = own ? 0 : price(AC[id].cost);
        if (cost > 0 && arm !== "ac:" + id) { if (save.coins >= cost) arm = "ac:" + id; return hub(is); }
        arm = null;
        if (!chooseAircraft(is, id)) return hub(is);
        if (!own) chime([523, 659, 784, 1047]);
        dressPlane(); st.fuel = SP.cap; refreshLand();
        return hub(is);
    }
    if (ds.up) {
        const id = ds.up, cost = upgradeCost(id);
        if (cost > 0 && arm !== "up:" + id) { if (save.coins >= cost) arm = "up:" + id; return hub(is); }
        arm = null;
        if (!buyUpgrade(is, id)) return hub(is);
        st.fuel = SP.cap;
        chime([659, 880, 1175]);
        setFocus(id); setPreview(false); setBoughtT(4); orbit.seek = true;
        refreshLand();
        hub(is);
        sparkle(id);
        return;
    }
    if (b) return;
    const c = e.target.closest("[data-focus]");
    if (c) {
        arm = null;
        if (focus === c.dataset.focus) { setFocus(null); setPreview(false); } else { setFocus(c.dataset.focus); setPreview(true); }
        setBoughtT(0); orbit.seek = true;
        hub(is);
    }
});
// Mission Control's sort and tier filter
$("hangarCard").addEventListener("change", e => {
    const ds = e.target.dataset || {};
    if (!here || !(ds.sort || ds.tierf)) return;
    if (ds.sort) pick.sort = SORTS[e.target.value] ? e.target.value : "rec";
    if (ds.tierf) pick.tier = +e.target.value || 0;
    hub(here);
});
addEventListener("resize", () => { if (here && htab === "map" && $("pHangar").classList.contains("on")) mapPreview(here); });
