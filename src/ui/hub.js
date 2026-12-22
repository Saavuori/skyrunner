import { $ } from "../util.js";
import { AC, MASS, SP, UPS, fits, devMode, persist, price, reach, save } from "../progress.js";
import { TYPE_NAMES, islandOf } from "../world/islands.js";
import { CRATE, SURF, approachKt, rangeEst, rotateKt } from "../world/jobs.js";
import { landingSense, rwyNum, stripText, takeoffSense } from "../world/beacons.js";
import { WEATHER, planFlight, visKm } from "../world/weather.js";
import { clock, clockText, isNight } from "../world/daytime.js";
import { LOOKS, dressPlane } from "../plane/upgrades.js";
import { boughtT, focus, foldWings, folding, hintT, orbit, preview, setBoughtT, setCrates, setFocus, setPreview, sparkle } from "./hangar.js";
import { windOn, st } from "../flight/physics.js";
import { windText } from "../tick.js";
import { REC, startReplay } from "../replay.js";
import { chime } from "../audio.js";
import { refreshLand } from "../world/airfield.js";
import { FACILITIES, SERVICES } from "../data/services.js";
import { aircraftNumbers, buyUpgrade, chooseAircraft, clearDest, facilitiesAt, maxLoad, readiness, runCheck, service, setDest, setLoad, suggestLoad, upgradeCost } from "../ops.js";
import { destinations, difficulty, kmBetween, payFor, pays } from "../world/delivery.js";
import { arrival, departHub, ferry, parkFromHub, rebuildBase, reposition, restUntilMorning, show, state, target } from "../game.js";
import { assess, buy as buyBase, buyFix, canMove, fixOffer, ledger, owns, sell as sellBase, setHome } from "../bases.js";
import { BONUS, MAX_FIXES } from "../data/bases.js";
import { FD, aimHere, live, onGateway, wantGateway } from "../world/fields.js";
import { fromHome } from "../world/origin.js";
import { HOME_STRIP } from "../world/ids.js";
import { CHARTED, SIGHTED, VISITED, aim, bearing, compass, leadArea, level, placeId, tally } from "../discovery.js";
import { CHART } from "../data/discovery.js";
import { REGION } from "../data/settlements.js";
import { drawPreview, openAtlas } from "./atlas.js";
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
    missions: '<path d="M12 21s-6.5-6-6.5-11a6.5 6.5 0 0113 0c0 5-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.3"/>',
    cargo: '<path d="M3 8l9-5 9 5v8l-9 5-9-5zM3 8l9 5 9-5M12 13v8"/>',
    fleet: '<path d="M2.5 13.5l8-2.2 3.6-7.3h1.9l-1 7.5 6.5 1.2v2.1l-6.5 1 .9 4.7h-1.8l-3.8-4.9-7.8-.6z"/>',
    up: '<path d="M12 20V5M6 11l6-6 6 6"/><path d="M5 20h14"/>',
    map: '<path d="M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3zM9 3v15M15 6v15"/>',
    services: '<path d="M4.5 21V5.5a2 2 0 012-2h5a2 2 0 012 2V21M3 21h12M13.5 9h2l3 3v6a1.5 1.5 0 01-3 0v-3h-2.5M7.5 8h4"/>',
    log: '<path d="M5 4h9a4 4 0 014 4v12H9a4 4 0 01-4-4zM9 9h5M9 13h5"/>',
    more: '<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>',
};
export const AREAS = [
    { id: "missions", label: "Fly to", title: "Fly to", main: true },
    { id: "cargo", label: "Cargo", title: "Cargo", main: true, need: "loading" },
    { id: "fleet", label: "Fleet", title: "Hangar and fleet", main: true },
    { id: "up", label: "Upgrades", title: "Upgrades", main: true, need: "upgrades" },
    { id: "map", label: "Map", title: "Map and discoveries" },
    { id: "services", label: "Services", title: "Services" },
    { id: "log", label: "Flight log", title: "Flight log" },
];
const icon = id => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[id]}</svg>`;
const pct = (a, b) => Math.round(a / b * 100) + "%";

// the hub's own state: the area on show, the Fly to list's order (pick.sort: "near" or "pay"), a purchase waiting for
// its confirming tap, the phone's More menu
export let htab = "log", pick = { sort: "near" };
let arm = null, more = false, here = null, footOpen = false;
// the airstrip card's own: its breakdown open or not, the strip a reposition is being looked at for, and a moment
// after a purchase, a sale or a move when taps are ignored (a double tap must not buy twice or hit what came next)
let ledgerOpen = false, movePick = null, calmUntil = 0;
const CHEV = '<svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 10l5 5 5-5"/></svg>';
export function setHtab(v) { htab = v; arm = null; more = false; }
export function resetPick() { arm = null; footOpen = false; movePick = null; }
// the reposition preview to `id`, in the Services area (the map's place card opens it)
export function pickMove(id) { movePick = id; arm = null; htab = "services"; more = false; }

// the strip the plane is on, the load aboard, and where the leg goes
function leg(is) {
    const job = save.job, crates = job ? job.crates : 0;
    return { job, crates, t: target() };
}
// a button that spends coins: the first tap arms it, the second buys (free things need one tap)
// (cls: the button's own classes; sure: what the armed button says, "Confirm · 120 coins" by default)
const confirmBtn = (key, attr, label, cost, disabled, cls = "", sure = `Confirm · ${cost} coins`) => arm === key && cost > 0
    ? `<button class="confirm ${cls}" ${attr}>${sure}</button>`
    : `<button ${cls ? `class="${cls}" ` : ""}${attr} ${disabled ? "disabled" : ""}>${label}</button>`;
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
// where things are as the hub at place is tells them: in the home frame at home; at a generated place, in the frame
// the game is in (which, unlike the home frame, holds places far from home true): o its strip, strip(pl) and mid(pl)
// another place's, lead(id) a lead's area
function spots(is) {
    const g = !!is.gen;
    return {
        o: g ? live(is).rw : is.rw,
        strip: pl => g ? live(pl).rw : pl.rw,
        mid: pl => g ? live(pl) : pl,
        lead: id => { const pl = byId(placeId(id)), L = leadArea(id); return !g ? L : pl && pl.gen ? Object.assign(aimHere(pl, { lead: true }), { r: L.r, gen: true }) : Object.assign(fromHome(L.x, L.z), { r: L.r }); },
    };
}
// what the last flight found: places sighted and charted on the way, and the leads the locals gave on landing
function foundBlock() {
    const name = id => { const pl = byId(id), lv = level(save, id); return lv >= CHARTED ? pl.name : pl.rw ? "an uncharted island" : "an islet"; };
    const lines = arrival.found.map(id => `${level(save, id) >= CHARTED ? "Charted" : "Sighted"} <b>${name(id)}</b>.`);
    const S = spots(here), o = S.o;
    for (const id of arrival.leads) { const L = S.lead(id), d = Math.hypot(L.x - o.x, L.z - o.z); lines.push(`The locals talk of ${byId(placeId(id))?.gen ? "a settlement" : "an island"} about <b>${Math.max(1, Math.round(d / 1000))} km ${compass(bearing(o.x, o.z, L.x, L.z))}</b>: a new lead on the map.`); }
    return lines.length ? `<div class="found">${lines.map(l => `<div>${l}</div>`).join("")}<div><button class="alt" data-atlas="1">See them on the map</button></div></div>` : "";
}
// the route atlas: the last flights, newest first; each opens on the map
function flightList() {
    return pilotedList() + moveList();
}
// the repositions, apart from the flights: moves on paper
function moveList() {
    const M = (save.moves || []).slice(-4).reverse(), nm = id => (byId(id) || {}).name || "?";
    return M.length ? `<h4>Repositions</h4><div class="facts moves">${M.map(m => `<div><span>${nm(m.from)} → ${nm(m.to)}</span><b>${m.km} km · ${m.cost} coins</b></div>`).join("")}</div>` : "";
}
function pilotedList() {
    const T = save.tracks.slice(-8).reverse();
    if (!T.length) return `<h4>Recent flights</h4><p class="note">Your flights are drawn on the map once you have flown one.</p>`;
    const nm = id => { if (!id) return "nowhere"; const pl = byId(id); return !pl ? "?" : level(save, id) >= CHARTED ? pl.name : "an uncharted strip"; };
    return `<h4>Recent flights</h4><div class="jobs places">${T.map(t => `<button class="job" data-track="${t.no}"><b>${nm(t.from)} → ${t.out === "landed" ? nm(t.to) : t.out === "crashed" ? "crashed" : "turned back"}</b><span>${t.km} km · ${Math.max(1, Math.round(t.s / 60))} min · ${(AC[t.ac] || {}).name || ""}${t.wx ? " · " + (WEATHER[t.wx] || { name: t.wx }).name : ""}</span>${t.found && t.found.length ? `<i>${t.found.length} found</i>` : ""}</button>`).join("")}</div>`;
}
// ---------- Fly to: the destinations ----------
// Every strip charted or visited, with how far, how hard to land on (1 to 5 dots) and what the load pays there; then
// the places not charted yet, to explore for no pay. A strip beyond the aircraft's range is dimmed (and goes after the
// rest when sorted by pay). The rules are world/delivery.js's; picking one is ops.js setDest.
const dots = D => `<span class="dots" role="img" aria-label="Landing ${D.level} of 5: ${D.name.toLowerCase()}">${[1, 2, 3, 4, 5].map(k => `<i class="${k <= D.level ? "f" : ""}"></i>`).join("")}</span>`;
function flyArea(is) {
    const { paid, explore } = destinations(save, is), job = save.job, n = job ? job.crates : suggestLoad(is);
    const range = rangeEst() / 1000, rows = paid.map(d => ({ d, pay: payFor(is, d.is, n).total, far: d.km > range }));
    if (pick.sort === "pay") rows.sort((a, b) => a.far - b.far || b.pay - a.pay || a.d.km - b.d.km);
    const row = (id, name, km, diff, pay, sel, far) => `<button class="drow${sel ? " sel" : ""}${far ? " far" : ""}" data-go="${id}" aria-pressed="${sel}"${far ? ` aria-description="beyond your range"` : ""}><b>${name}</b><span class="km">${km}</span>${diff}<i class="${/^\d+$/.test(pay) ? "" : "np"}">${pay}</i></button>`;
    const list = rows.map(({ d, pay, far }) => row(d.id, d.is.name, `${d.km.toFixed(1)} km`, dots(d.diff), n ? `${pay}` : "—", save.dest === d.id, far)).join("");
    const exp = explore.map(d => row(d.id, d.name, d.lead ? `~${Math.max(1, Math.round(d.km))} km` : `${d.km.toFixed(1)} km`, `<span class="dots unk" role="img" aria-label="Landing unknown">?</span>`, "no pay", save.dest === d.id)).join("");
    const head = `<div class="flyhead"><span>${!service(is, "loading").ok ? "No cargo loads here" : `Pay for ${n * CRATE} kg${job ? " aboard" : ""}`}</span><button class="alt small" data-sort="1" aria-label="Sort: ${pick.sort === "pay" ? "best pay first" : "nearest first"}">${pick.sort === "pay" ? "Best pay first" : "Nearest first"}</button></div>`;
    return `${rows.length ? head + `<div class="dlist">${list}</div>` : `<p class="note">No charted airstrips yet. Fly to the next ${is.gen ? "settlement" : "island"} and land: every strip you chart or visit becomes a destination.</p>`}
        ${exp ? `<h4>To explore</h4><div class="dlist">${exp}</div>` : ""}${ferryRow(is)}
        <p class="note">Further, harder to land on and more cargo: more pay.${rows.some(r => r.far) ? ` Dimmed: beyond your range of about ${range.toFixed(0)} km.` : ""}</p>`;
}
// The ferry: from Home Key to the mainland's gateway (world/fields.js), and back. A passage on the mail plane, not a
// flight: the aircraft rides along, nothing is sighted or charted on the way, and it pays nothing.
function ferryRow(is) {
    const gw = FD.gateway;
    if (is.rw.id === HOME_STRIP) {
        if (!gw) { wantGateway(); return ""; }
        return `<h4>The mainland</h4><div class="dlist"><button class="drow" data-ferry="${gw.rw.id}"><b>Ferry to ${gw.name}</b><span class="km">${Math.round(FD.gatewayKm)} km</span><i class="np">free</i></button></div>
            <p class="note">The mail plane carries you and your aircraft to ${gw.name}, ${gw.tierName.toLowerCase()} on the mainland's coast. Its settlements' strips are short hops apart: chart them and fly cargo between them.</p>`;
    }
    if (is.gen) return `<h4>Home</h4><div class="dlist"><button class="drow" data-ferry="${HOME_STRIP}"><b>Ferry to Home Key</b><span class="km">${gw && gw.id === is.id ? `${Math.round(FD.gatewayKm)} km` : "via the gateway"}</span><i class="np">free</i></button></div>`;
    return "";
}
onGateway(() => { if (here && htab === "missions" && $("pHangar").classList.contains("on")) hub(here); });
// ---------- Cargo: the load for the destination ----------
// One control, the load in crates of 50 kg, and what it does: the pay, the weight, the take-off run against this
// runway and the range against the distance. It warns; only the departure checks (the footer) stop a take-off.
function cargoArea(is) {
    const off = offNote(is, "loading"), t = save.dest && byId(save.dest);
    if (off) return off;
    if (!t || !pays(save, save.dest, is)) return `<p class="note">${t ? "Cargo goes only to strips you have charted: this one isn't yet." : "Pick where to fly first: cargo goes to a charted airstrip."}</p><div class="row"><button class="main" data-tab="missions">Fly to…</button></div>`;
    const n = save.job ? save.job.crates : 0, max = maxLoad(), kg = n * CRATE, q = payFor(is, t, n), D = difficulty(t);
    const R = readiness(is, t, n), ts = takeoffSense(is.rw, t, t.wind), est = runCheck(R, (is.rw.slope || 0) * ts);
    const tightRun = est > R.len * 0.75, tightRange = R.range < R.d * 1.15;
    return `<div class="loadctl" role="group" aria-label="Load">
            <button class="step" data-load="${n - 1}" aria-label="One crate less" ${n <= 0 ? "disabled" : ""}>−</button>
            <div class="loadval"><b>${kg} kg</b><span>${n} of ${max} ${max === 1 ? "crate" : "crates"}</span></div>
            <button class="step" data-load="${n + 1}" aria-label="One crate more" ${n >= max ? "disabled" : ""}>+</button></div>
        <div class="facts" aria-live="polite">
            <div><span>Pays at ${t.name}</span><b>${n ? `${q.total} coins` : "nothing: no load"}</b></div>
            <div><span>Weight</span><b>${MASS + kg} kg${kg ? ` (+${pct(kg, MASS)})` : ""}</b></div>
            <div class="${tightRun ? "tight" : ""}"><span>Take-off run</span><b>about ${est} m of ${R.len} m</b></div>
            <div class="${tightRange ? "tight" : ""}"><span>Range</span><b>${(R.range / 1000).toFixed(1)} km for ${(R.d / 1000).toFixed(1)} km</b></div></div>
        <p class="note">${q.km.toFixed(1)} km to ${t.name}, landing ${D.level} of 5 (${D.name.toLowerCase()}, ×${D.mult})${D.why.length ? `: ${D.why.join(", ")}` : ""}. ${kg ? `Rotate at about ${rotateKt(MASS + kg)} kt, approach at about ${approachKt(MASS + kg)} kt.` : `Empty, the flight pays nothing.`}</p>`;
}
function fleetArea(is) {
    const a = AC[save.plane], cur = aircraftNumbers(save.plane), off = offNote(is, "aircraft");
    const gear = arrival.at === is.rw.id && arrival.lines.some(l => /Gear repairs/.test(l[0])) ? "repaired after the heavy landing" : "sound";
    const facts = `<div class="facts"><div><span>Empty mass</span><b>${cur.mass} kg</b></div><div><span>Tank</span><b>${Math.round(cur.cap)} L</b></div><div><span>Hold</span><b>${Math.round(cur.crates)} crates</b></div>
        <div><span>Lifts</span><b>${cur.lift} crates</b></div><div><span>Range</span><b>${(cur.range / 1000).toFixed(1)} km</b></div><div><span>Gear</span><b>${gear}</b></div></div>`;
    const cmp = (n, k, unit, f = v => Math.round(v)) => { const d = f(n[k]) - f(cur[k]); return d ? ` <em class="${d > 0 ? "plus" : "minus"}">${d > 0 ? "+" : "−"}${Math.abs(+d.toFixed(1))}${unit}</em>` : ""; };
    const planes = Object.entries(AC).map(([id, p]) => {
        const own = save.owned.includes(id), flying = save.plane === id, cost = price(p.cost), n = aircraftNumbers(id), canBuy = own || service(is, "aircraft").ok;
        const vs = flying ? "" : `<p class="vs">Against yours: lifts ${n.lift}${cmp(n, "lift", "")} · range ${(n.range / 1000).toFixed(1)} km${cmp(n, "range", " km", v => Math.round(v / 100) / 10)} · tank ${Math.round(n.cap)} L${cmp(n, "cap", " L")}</p>`;
        return `<div class="up${flying ? " sel" : ""}"><h3>${p.name}<small>${flying ? "flying" : own ? "in the hangar" : cost ? cost + " coins" : "free"}</small></h3><p>${p.desc}</p>${vs}
            ${confirmBtn("ac:" + id, `data-ac="${id}"`, flying ? "Flying" : own ? "Fly this one" : save.coins < cost ? `Needs ${cost} coins` : `Buy · ${cost || "free"}`, own ? 0 : cost, flying || !canBuy || (!own && save.coins < cost))}</div>`;
    }).join("");
    return `${devMode() ? `<p class="note dev">Developer mode is on: upgrades and aircraft cost nothing. Switch it off under Settings, Flying.</p>` : ""}
        <div class="up sel current"><h3>${a.name}<small>flying</small></h3>${facts}${a.hull ? `<button class="alt small" data-fold="1">${folding() ? "Spread the wings" : "Fold the wings"}</button>` : ""}</div>${off}
        <h4>Your fleet and aircraft for sale</h4><div class="ups">${planes}</div><p class="note">Upgrades fit every aircraft (floats, only the ones that need them). Switching aircraft keeps the load aboard: lighten it under Cargo if the new one lifts less.</p>`;
}
function upArea(is) {
    const off = offNote(is, "upgrades"), ok = !off;
    return `${devMode() ? `<p class="note dev">Developer mode is on: upgrades and aircraft cost nothing. Switch it off under Settings, Flying.</p>` : ""}${off}<p class="note">Tap an upgrade to see it on the plane before you buy it. Drag the picture to look around.</p><div class="ups">${UPS.map(u => {
        const lv = save.up[u.id], max = u.cost.length, cost = price(u.cost[lv]);
        if (!fits(u.id)) return `<div class="up"><h3>${u.name}<small>not needed</small></h3><p>The ${AC[save.plane].name} is a boat already: it lands on the water as it is.${lv ? " Yours stay in the hangar for your other aircraft." : ""}</p></div>`;
        return `<div class="up${focus === u.id ? " sel" : ""}" data-focus="${u.id}"><h3>${u.name}<small>level ${lv} of ${max}</small></h3><div class="pips">${u.cost.map((_, i) => `<i class="${i < lv ? "f" : ""}"></i>`).join("")}</div><p>${u.desc}</p>
            <p class="look">${lv < max ? `Next look: ${LOOKS[u.id][lv]}` : `Fully upgraded: ${LOOKS[u.id][max - 1].replace(/^A /, "a ")}`}</p>
            ${confirmBtn("up:" + u.id, `data-up="${u.id}"`, lv >= max ? "Maxed" : save.coins < cost ? `Needs ${cost} coins` : `Upgrade · ${cost || "free"}`, lv >= max ? 0 : cost, !ok || lv >= max || save.coins < cost)}</div>`;
    }).join("")}</div>`;
}
// the map area: a small copy of the map (tap it, or the button, for the full-screen map), what has been found, the
// leads to follow and the places charted
function mapArea(is) {
    const n = tally(save), places = [], S = spots(is), o = S.o;
    const dist = (x, z) => Math.hypot(x - o.x, z - o.z), lab = (x, z) => `${(dist(x, z) / 1000).toFixed(1)} km ${compass(bearing(o.x, o.z, x, z))}`;
    // (the places on this side of the ocean, and at a generated place within the map's region)
    const far = pl => !!pl && (!!pl.gen !== !!is.gen || (is.gen && kmBetween(is, pl) > REGION.km));
    for (const l of save.leads) { if (level(save, l.id) !== 0 || far(byId(placeId(l.id)))) continue; const L = S.lead(l.id); places.push({ id: l.id, d: dist(L.x, L.z), html: `<b>Rumoured ${byId(placeId(l.id))?.gen ? "settlement" : "island"}</b><span>about ${Math.max(1, Math.round(dist(L.x, L.z) / 1000))} km ${compass(bearing(o.x, o.z, L.x, L.z))}</span><i>lead</i>` }); }
    for (const [id, lv] of Object.entries(save.places)) {
        const pl = byId(id);
        if (!pl || pl.id === is.id || !pl.rw || far(pl)) continue;
        const m = S.mid(pl), r = S.strip(pl);
        if (lv === SIGHTED) places.push({ id, d: dist(m.x, m.z), html: `<b>Uncharted ${pl.gen ? "settlement" : pl.easy ? "islet" : "island"}</b><span>${lab(m.x, m.z)}</span><i>sighted: chart it</i>` });
        else places.push({ id, d: dist(r.x, r.z) - (lv === VISITED ? 0 : 1e6), html: `<b>${pl.name}</b><span>${lab(r.x, r.z)}</span><i>${lv === VISITED ? "visited" : "charted"}</i>` });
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
    return `${baseCard(is)}<div class="chips">${Object.entries(FACILITIES).map(([k, f]) => `<span class="${has.includes(k) ? "" : "no"}">${f.name}</span>`).join("")}</div>
        ${row("refuel", `Tank full: ${Math.round(SP.cap)} L, free at every stop.`)}
        ${row("repair", repaired ? `The gear was repaired after the heavy landing: ${-repaired[1]} coins.` : owns(save, is.rw.id) ? "The aircraft needs no repairs. Free at your own strip." : "The aircraft needs no repairs.")}
        ${row("rest", night ? `It is ${clockText(clock)}${isNight() ? ", night" : ": the light is going"}.` : `It is ${clockText(clock)}, daylight.`, night ? `<button class="alt" data-wait="1">Wait for morning</button>` : "")}
        ${row("loading", "Crates for the strip you fly to: see Cargo.")}
        ${row("upgrades", "Engine, propeller, tank, wing and more: see Upgrades.")}${row("aircraft", "Aircraft for sale: see Fleet.")}`;
}

// ---------- the airstrip: buy it, or run it (src/bases.js) ----------
// One card at the top of Services. A strip you don't own: its price and one line of what it would bring, and Buy (tap
// again to confirm), or why it can't be bought. One you own: what all your strips bring a delivery (a line that opens
// to the breakdown), its upgrades, the reposition to your other strips, home base and Sell. A reposition opens a
// preview here first (distance, cost, game time, the conditions on arrival) with Reposition to confirm.
const sgn = v => `${v < 0 ? "−" : "+"}${Math.abs(v)}`;
function baseCard(is) {
    const a = assess(save, is), y = a.yield;
    if (movePick) return moveCard(is);
    if (!a.owned && !a.sale) return `<div class="base"><div class="bhead"><b>Not for sale</b></div><p class="note">${a.why}</p></div>`;
    if (!a.owned) return `<div class="base"><div class="bhead"><b>For sale</b><span>${a.price} coins</span></div>
        <p class="est">Brings about <b>${sgn(y.net)}</b> a delivery · <b>+${Math.round(BONUS.share * 100)}%</b> on its deliveries · free repairs</p>
        <div class="row">${confirmBtn("base:buy", `data-base="buy"`, a.ok ? `Buy · ${a.price} coins` : a.why, a.price, !a.ok, "main")}</div></div>`;
    const L = ledger(save), offer = fixOffer(save, is), built = offer.filter(f => f.has).length;
    const others = Object.keys(save.bases).filter(id => id !== is.rw.id).map(id => ({ id, c: canMove(save, is, id, state === "hangar") })).filter(o => o.c.q);
    others.sort((p, q) => p.c.q.km - q.c.q.km);
    const fixes = offer.map(f => `<div class="fix"><span><b>${f.name}</b><i>${f.desc}</i></span>${f.has ? `<em>built</em>` : confirmBtn("fix:" + f.id, `data-fix="${f.id}"`, f.ok ? `Build · ${f.cost}` : f.why, f.cost, !f.ok, "small", `Confirm · ${f.cost}`)}</div>`).join("");
    const moves = others.map(o => `<button class="drow mrow" data-move="${o.id}"><b>${byId(o.id).name}</b><span class="km">${o.c.q.km < 10 ? o.c.q.km.toFixed(1) : Math.round(o.c.q.km)} km</span><i>${o.c.q.cost}</i></button>`).join("");
    return `<div class="base own"><div class="bhead"><b>Your airstrip</b><span>${a.home ? "home base" : `${sgn(y.net)} a delivery`}</span></div>
        <button class="dline" data-ledger="1" aria-expanded="${ledgerOpen}"><span>Your strips: <b>${sgn(L.net)}</b> a delivery</span>${CHEV}</button>
        ${ledgerOpen ? `<div class="facts ledger">${L.rows.map(r => `<div><span>${r.name}</span><b>${sgn(r.income)} ${sgn(-r.upkeep)} = ${sgn(r.net)}</b></div>`).join("")}<div><span>Bonus</span><b>+${Math.round(BONUS.share * 100)}% on deliveries to or from them</b></div></div>` : ""}
        ${offer.length ? `<h4>Upgrades <small>${built} of ${MAX_FIXES}</small></h4><div class="fixes">${fixes}</div>` : ""}
        ${moves ? `<h4>Reposition</h4><div class="dlist">${moves}</div>` : `<p class="note">Buy another strip to reposition between them.</p>`}
        <div class="row">${a.home ? "" : `<button class="alt small" data-base="home">Make home base</button>`}${a.ok ? confirmBtn("base:sell", `data-base="sell"`, `Sell · ${a.sell} coins`, a.sell, false, "alt small", `Sell for ${a.sell} coins?`) : ""}</div></div>`;
}
// the preview of a reposition from `is` to the strip picked: what it costs and what it brings, then Reposition
function moveCard(is) {
    const t = byId(movePick), c = canMove(save, is, movePick, state === "hangar"), q = c.q;
    if (!t || !q) { movePick = null; return baseCard(is); }
    const arrive = (clock + q.h) % 24, mins = Math.round(q.h * 60), w = t.wind0 || t.wind;
    const rows = [["From", is.name], ["Distance", `${q.km < 10 ? q.km.toFixed(1) : Math.round(q.km)} km`], ["Cost", `${q.cost} coins · ${AC[save.plane].name}`], ["Takes", `${mins >= 60 ? `${Math.floor(mins / 60)} h ${mins % 60} min` : `${mins} min`} · arrive ${clockText(arrive)}`], ["On arrival", `${isNight(arrive) ? "night: lit strips only" : "daylight"} · wind ${w ? windText(w) : "calm"}`]];
    return `<div class="base move"><div class="bhead"><b>Reposition to ${t.name}</b></div>
        <div class="facts">${rows.map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`).join("")}</div>
        <p class="note">${c.ok ? "A ferry pilot flies it there: no pay, no landing and no discoveries, and nothing aboard." : `<span class="off">${c.why}</span>`}</p>
        <div class="row"><button class="main" data-moveok="${movePick}" ${c.ok ? "" : "disabled"}>Reposition · ${q.cost} coins</button><button class="alt" data-movex="1">Cancel</button></div></div>`;
}

// ---------- the departure summary ----------
function footer(is0) {
    // at a generated place, both ends as they are in the frame the game is in (the home frame can't hold far places)
    const { t: t0, crates } = leg(is0), g = !!is0.gen, is = g ? live(is0) : is0, t = g ? live(t0) : t0;
    const a0 = aim(save, t0), a = g ? Object.assign({}, a0, aimHere(t0, a0)) : a0, R = readiness(is, t, crates, a), ts = takeoffSense(is.rw, t, t.wind), grade = (is.rw.slope || 0) * ts;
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
    const body = { log: logArea, missions: flyArea, cargo: cargoArea, fleet: fleetArea, up: upArea, map: mapArea, services: servicesArea }[area.id](is);
    const can = service(is, "upgrades").ok ? UPS.filter(u => { const c = upgradeCost(u.id); return c !== null && save.coins >= c; }).length : 0;
    const badge = { cargo: kg ? `${kg} kg` : "", up: can ? String(can) : "", log: arrival.at === is.rw.id && arrival.lines.length ? "new" : "" };
    const navBtn = a => { const off = a.need && !service(is, a.need).ok; return `<button data-tab="${a.id}" class="${htab === a.id ? "sel" : ""}${a.main ? "" : " sec"}${off ? " off" : ""}"${off ? ` title="${service(is, a.need).why}"` : ""}>${icon(a.id)}<span>${a.label}</span>${badge[a.id] ? `<i>${badge[a.id]}</i>` : ""}</button>`; };
    const card = $("hangarCard"), old = $("hbody"), keep = old && old.dataset.tab === htab ? old.scrollTop : 0;
    card.innerHTML = `<nav id="hnav" class="${more ? "more" : ""}" aria-label="Ground operations">${AREAS.filter(a => a.main).map(navBtn).join("")}<button data-more="1" class="morebtn${!area.main ? " sel" : ""}">${icon("more")}<span>More</span></button><div class="secrow">${AREAS.filter(a => !a.main).map(navBtn).join("")}</div></nav>
        <div id="hmain"><h3 id="harea">${area.title}</h3><div id="hbody" data-tab="${htab}">${body}</div><div id="hfoot">${footer(is)}</div></div>`;
    $("hbody").scrollTop = keep;
    $("hName").textContent = is.name;
    $("hCoins").textContent = `${save.coins} coins`;
    const has = facilitiesAt(is).map(f => FACILITIES[f].name);
    $("hSub").textContent = `${owns(save, is.rw.id) ? (save.home === is.rw.id ? "Your home base · " : "Your strip · ") : ""}${is.gen ? is.tierName + " · " : ""}${Math.round(is.rw.len)} m ${(SURF[is.rw.surf] || SURF.paved).name}${is.easy ? " · practice strip" : ""} · ${has.length ? has.join(", ") : "no facilities"}`;
    setCrates(crates);
    lookChip();
    show("pHangar");
    if (htab === "map") mapPreview(is);
}
// the map, full screen, from the hub: a destination can be picked on it (Fly here), as on the Fly to list
function mapOpts(is) {
    return { mode: "hub", here: is, target,
        onDest: id => setDest(is, id), onClearDest: () => clearDest(),
        // a strip you own: reposition there (the preview opens in the hub once the map closes)
        onMove: id => { pickMove(id); },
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
    // (just after a purchase, a sale or a move, a second tap of a double tap is ignored)
    if (b && performance.now() < calmUntil) return;
    if (b && b.id === "bTakeoff") return departHub(is);
    if (b && b.id === "bPark") return parkFromHub(is);
    if (ds.wait) return restUntilMorning(is);
    if (ds.replay) return startReplay("hangar");
    if (ds.fold) { foldWings(!folding()); setFocus(null); return hub(is); }
    if (ds.more) { more = !more; return hub(is); }
    if (ds.foot) { footOpen = !footOpen; return hub(is); }
    if (ds.tab) { setHtab(ds.tab); setFocus(null); setPreview(false); setBoughtT(0); orbit.seek = true; return hub(is); }
    if (ds.atlas) return openHubMap(is);
    if (ds.atlasSel) return openHubMap(is, { sel: ds.atlasSel });
    if (ds.track) return openHubMap(is, { track: +ds.track });
    if (ds.sort) { pick.sort = pick.sort === "pay" ? "near" : "pay"; return hub(is); }
    if (ds.ferry) return ferry(ds.ferry);
    // the airstrip card
    if (ds.ledger) { ledgerOpen = !ledgerOpen; return hub(is); }
    if (ds.move) { movePick = ds.move; arm = null; return hub(is); }
    if (ds.movex) { movePick = null; return hub(is); }
    if (ds.moveok) { const to = ds.moveok; movePick = null; calmUntil = performance.now() + 400; if (reposition(is, to)) chime([523, 659, 784]); else hub(is); return; }
    if (ds.base === "home") { if (setHome(save, is.rw.id)) persist(); return hub(is); }
    if (ds.base === "buy" || ds.base === "sell") {
        const a = assess(save, is), cost = ds.base === "buy" ? a.price : a.sell, key = "base:" + ds.base;
        if (arm !== key) { if (a.ok) arm = key; return hub(is); }
        arm = null; calmUntil = performance.now() + 400;
        if (ds.base === "buy" ? buyBase(save, is) : sellBase(save, is)) { persist(); rebuildBase(is.rw.id); refreshLand(); chime(ds.base === "buy" ? [523, 659, 784, 1047] : [784, 523]); }
        return hub(is);
    }
    if (ds.fix) {
        const f = fixOffer(save, is).find(x => x.id === ds.fix);
        if (!f || !f.ok) return hub(is);
        if (arm !== "fix:" + f.id) { arm = "fix:" + f.id; return hub(is); }
        arm = null; calmUntil = performance.now() + 400;
        if (buyFix(save, is, f.id)) { persist(); rebuildBase(is.rw.id); chime([659, 880, 1175]); }
        return hub(is);
    }
    if (ds.go) { if (save.dest === ds.go) clearDest(); else if (setDest(is, ds.go)) chime([523, 784]); arm = null; return hub(is); }
    if (ds.load !== undefined) { setLoad(is, +ds.load); arm = null; return hub(is); }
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
addEventListener("resize", () => { if (here && htab === "map" && $("pHangar").classList.contains("on")) mapPreview(here); });
