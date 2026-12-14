import { $, clamp } from "../util.js";
import { AC, MASS, SP, UPS, devMode, price, reach, save } from "../progress.js";
import { TYPE_NAMES, islandOf } from "../world/islands.js";
import { CRATE, MISSION, SURF, approachKt, jobsAt, liftCrates, rotateKt } from "../world/jobs.js";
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
import { aircraftNumbers, buyUpgrade, cancelJob, chooseAircraft, facilitiesAt, readiness, runCheck, service, upgradeCost } from "../ops.js";
import { arrival, departHub, parkFromHub, restUntilMorning, show, target } from "../game.js";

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
    { id: "map", label: "Map", title: "Destinations" },
    { id: "services", label: "Services", title: "Services" },
    { id: "log", label: "Flight log", title: "Flight log" },
];
const icon = id => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[id]}</svg>`;
const pct = (a, b) => Math.round(a / b * 100) + "%";
const plural = (n, one, many = one + "s") => `${n} ${n === 1 ? one : many}`;
const CRUISE = 46;   // m/s: what rangeEst() assumes, for flight-time estimates

// the hub's own state: the area on show, the job and load picked (loaded on departure), a purchase waiting for its
// confirming tap, the phone's More menu, and the strip picked on the map
export let htab = "log", pick = { job: -1, crates: 2 };
let arm = null, more = false, mapSel = null, here = null;
export function setHtab(v) { htab = v; arm = null; more = false; }
export function resetPick() { pick = { job: -1, crates: Math.max(1, Math.ceil(liftCrates() / 2)) }; arm = null; mapSel = null; }

// the strip the plane is on, the job aboard or picked, and where the leg goes
function leg(is) {
    const jobs = service(is, "jobs").ok ? jobsAt(is) : [], job = save.job, sel = job ? null : jobs[pick.job] || null;
    const crates = job ? job.crates : sel ? pick.crates : 0, t = job ? islandOf(job.to) : sel ? islandOf(sel.to) : target();
    return { jobs, job, sel, crates, t };
}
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
    return `${fresh && lines.length ? `<div class="reward">${lines.map(l => `<div>${l[0]} <span class="${l[1] < 0 ? "neg" : ""}">${l[1] < 0 ? "−" : "+"}${Math.abs(l[1])}</span></div>`).join("")}</div>` : fresh ? `<p class="note">Refuelled. You've been here before, so no reward this time.</p>` : `<p class="note">No new flight since you landed here.</p>`}
        ${fresh && rep.length ? `<div class="flight">${rep.map(x => `<div>${x}</div>`).join("")}</div>` : ""}
        ${fresh && ld && REC.len > 40 ? `<p><button class="alt" data-replay="1">Watch the landing</button></p>` : ""}
        <div class="facts"><div><span>Islands reached</span><b>${reach() + 1}</b></div><div><span>Airstrips visited</span><b>${save.visited.length}</b></div><div><span>Deliveries</span><b>${save.trips}</b></div>
        <div><span>Best take-off run</span><b>${save.best.to ? save.best.to + " m" : "none yet"}</b></div><div><span>Best landing roll</span><b>${save.best.ld ? save.best.ld + " m" : "none yet"}</b></div></div>`;
}
function loadControls(sel) {
    const maxCrates = liftCrates(), kg = pick.crates * CRATE;
    return `<div class="load"><button data-load="-1" aria-label="One crate less" ${pick.crates <= 1 ? "disabled" : ""}>−</button><span><b>${pick.crates}</b> of ${maxCrates} ${sel.kind === "passengers" ? "seats" : "crates"} · ${kg} kg</span><button data-load="1" aria-label="One crate more" ${pick.crates >= maxCrates ? "disabled" : ""}>+</button><span class="pay">pays ${pick.crates * sel.rate}</span></div>
        ${maxCrates < SP.crates ? `<p class="note">The hold takes ${SP.crates} crates, but your engine can lift ${maxCrates}. Upgrade the engine to carry more.</p>` : ""}`;
}
function missionsArea(is) {
    const { jobs, job, sel } = leg(is), off = offNote(is, "jobs");
    if (job) {
        const t = islandOf(job.to);
        return `${off}<div class="contract"><h3>Aboard: ${job.kind === "passengers" ? plural(job.crates, "passenger") : `${job.crates * CRATE} kg of ${job.goods}`}</h3>
            <p>For <b>${t.name}</b>, ${(Math.hypot(t.rw.x - is.rw.x, t.rw.z - is.rw.z) / 1000).toFixed(1)} km away. ${MISSION[job.kind || "cargo"](job)}. Pays <b>${job.crates * job.rate} coins</b> on delivery.</p>
            ${arm === "cancel" ? `<button class="confirm" data-unload="1">Confirm: unload and give it up</button>` : `<button class="alt" data-unload="1">Unload and give it up</button>`}</div>
            <p class="note">Deliver it to take another job. Giving it up costs nothing; the board here may offer it again.</p>`;
    }
    if (!jobs.length) return `${off}<p class="note">${off ? "" : "No airstrip is in range for cargo yet. Upgrade the tank or propeller to reach further."}</p><p class="note">With no job, the gold beams lead on to <b>${target().name}</b>.</p>`;
    return `${off}<div class="jobs"><button class="job${pick.job < 0 ? " sel" : ""}" data-job="-1"><b>No cargo</b><span>Fly empty to ${target().name}</span></button>${jobs.map((j, i) => {
        const t = islandOf(j.to);
        return `<button class="job${pick.job === i ? " sel" : ""}" data-job="${i}"><b>${t.name}</b><span>${(j.d / 1000).toFixed(1)} km · ${MISSION[j.kind || "cargo"](j)}${t.easy ? " · easy strip" : ""}</span><span>${j.rate} coins a ${j.kind === "passengers" ? "seat" : "crate"}${save.visited.includes(j.to) ? "" : " · new airstrip"}</span></button>`;
    }).join("")}</div>
        ${sel ? loadControls(sel) + `<p class="note">The job is loaded when you leave: Take off, or go back to the aircraft. See Cargo for what the load does to the plane.</p>` : `<p class="note">Pick a job and how much to load. Gentle and short landings pay extra; a firm one breaks crates.</p>`}`;
}
function cargoArea(is) {
    const { job, sel, crates } = leg(is), kg = crates * CRATE, m = MASS + kg, off = offNote(is, "loading");
    const manifest = job ? `<p>Aboard: <b>${kg} kg of ${job.goods}</b> for <b>${islandOf(job.to).name}</b>. Unload it under Missions.</p>`
        : sel ? `<p>To load: <b>${sel.kind === "passengers" ? plural(pick.crates, "passenger") : `${kg} kg of ${sel.goods}`}</b> for <b>${islandOf(sel.to).name}</b>.</p>${loadControls(sel)}`
        : `<p class="note">Nothing loaded. <button class="alt" data-tab="missions">Pick a job</button></p>`;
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
// the strips the map knows: every one visited, the next island, and where the jobs here go
function known(is) {
    const out = new Map(), add = (id, k) => { const s = islandOf(id); if (s && s.rw && !out.has(s.rw.id)) out.set(s.rw.id, { is: s, k }); };
    add(is.rw.id, "here");
    add(target().rw.id, save.visited.includes(target().rw.id) ? "visited" : "next");
    if (save.job) add(save.job.to, "job");
    for (const j of leg(is).jobs) add(j.to, save.visited.includes(j.to) ? "visited" : "job");
    for (const id of save.visited) add(id, "visited");
    return [...out.values()];
}
function destPanel(is, d) {
    const t = d.is, dist = Math.hypot(t.rw.x - is.rw.x, t.rw.z - is.rw.z), brg = (Math.atan2(t.rw.x - is.rw.x, -(t.rw.z - is.rw.z)) * 180 / Math.PI + 360) % 360;
    const ls = landingSense(t, is.rw.x, is.rw.z), jobs = leg(is).jobs.map((j, i) => [j, i]).filter(([j]) => j.to === t.rw.id);
    const kind = t.easy ? "easy practice strip" : TYPE_NAMES[t.type] ? `${TYPE_NAMES[t.type]} island` : "island";
    const state = d.k === "here" ? "You are here" : save.visited.includes(t.rw.id) ? "Visited" : "Not visited yet: what you know is from the chart";
    return `<div class="dest"><h3>${t.name}<small>${kind}</small></h3><p class="note">${state}.</p>
        ${d.k === "here" ? "" : `<div class="facts"><div><span>Distance</span><b>${(dist / 1000).toFixed(1)} km on ${String(Math.round(brg)).padStart(3, "0")}°</b></div><div><span>Flight time</span><b>about ${Math.max(1, Math.round(dist / CRUISE / 60))} min</b></div>`}
        ${d.k === "here" ? `<div class="facts">` : ""}<div><span>Runway</span><b>${Math.round(t.rw.len)} m ${(SURF[t.rw.surf] || SURF.paved).name}</b></div><div><span>Landing on</span><b>runway ${rwyNum(t, ls)}${stripText(t.rw, ls, true) ? `, ${stripText(t.rw, ls, true)}` : ""}</b></div><div><span>Wind</span><b>${windText(t.wind)}</b></div></div>
        ${jobs.length ? `<p>${plural(jobs.length, "job")} there from here: ${jobs.map(([j, i]) => `<button class="alt" data-tab="missions" data-job="${i}">${MISSION[j.kind || "cargo"](j)}</button>`).join(" ")}</p>` : ""}</div>`;
}
function mapArea(is) {
    const pts = known(is), d = pts.find(p => p.is.rw.id === mapSel) || pts.find(p => p.k === "next") || pts[0];
    mapSel = d.is.rw.id;
    return `<canvas id="hmapc" aria-label="Map of the known airstrips"></canvas>
        <div class="legend"><span class="k-here">here</span><span class="k-visited">visited</span><span class="k-next">next island</span><span class="k-job">job</span></div>
        ${destPanel(is, d)}
        <div class="jobs dests">${pts.map(p => `<button class="job${p.is.rw.id === mapSel ? " sel" : ""}" data-dest="${p.is.rw.id}"><b>${p.is.name}</b><span>${p.k === "here" ? "here" : `${(Math.hypot(p.is.rw.x - is.rw.x, p.is.rw.z - is.rw.z) / 1000).toFixed(1)} km · ${p.k === "next" ? "next island" : p.k === "job" ? "job destination" : "visited"}`}</span></button>`).join("")}</div>`;
}
const MAPCOL = { here: "#4dff70", visited: "#ffffff", next: "#ffc935", job: "#7fe0ff" };
function drawMapArea(is) {
    const c = $("hmapc");
    if (!c) return;
    const W = c.clientWidth || 300, H = Math.round(Math.min(280, Math.max(170, W * 0.62))), dpr = Math.min(2, devicePixelRatio || 1);
    c.style.height = H + "px"; c.width = Math.round(W * dpr); c.height = Math.round(H * dpr);
    const g = c.getContext("2d"), pts = known(is), pad = 34;
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const p of pts) { x0 = Math.min(x0, p.is.x - p.is.R); x1 = Math.max(x1, p.is.x + p.is.R); z0 = Math.min(z0, p.is.z - p.is.R); z1 = Math.max(z1, p.is.z + p.is.R); }
    const k = Math.min((W - 2 * pad) / Math.max(1, x1 - x0), (H - 2 * pad) / Math.max(1, z1 - z0)), ox = (W - (x1 - x0) * k) / 2 - x0 * k, oz = (H - (z1 - z0) * k) / 2 - z0 * k;
    // north up: north is -z in the game's frame
    const P = (x, z) => [ox + x * k, oz + z * k];
    c._pick = (px, py) => { let best = null, bd = 26; for (const p of pts) { const [sx, sy] = P(p.is.rw.x, p.is.rw.z), dd = Math.hypot(sx - px, sy - py); if (dd < bd) { bd = dd; best = p.is.rw.id; } } return best; };
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = "#123a57"; g.fillRect(0, 0, W, H);
    const sel = pts.find(p => p.is.rw.id === mapSel);
    if (sel && sel.k !== "here") { const [ax, ay] = P(is.rw.x, is.rw.z), [bx, by] = P(sel.is.rw.x, sel.is.rw.z); g.setLineDash([7, 6]); g.strokeStyle = "#ffc935"; g.lineWidth = 2; g.beginPath(); g.moveTo(ax, ay); g.lineTo(bx, by); g.stroke(); g.setLineDash([]); }
    for (const p of pts) {
        const s = p.is, [sx, sy] = P(s.x, s.z);
        g.fillStyle = s.easy ? "#c9b98a" : "#5f8a4a"; g.beginPath(); g.arc(sx, sy, Math.max(4, s.R * k), 0, Math.PI * 2); g.fill();
        const rw = s.rw, h = Math.max(rw.len * k, 10) / 2, [rx, ry] = P(rw.x, rw.z);
        g.strokeStyle = MAPCOL[p.k]; g.lineWidth = p.is.rw.id === mapSel ? 5 : 3; g.lineCap = "round";
        g.beginPath(); g.moveTo(rx - rw.dx * h, ry - rw.dz * h); g.lineTo(rx + rw.dx * h, ry + rw.dz * h); g.stroke();
        if (p.k !== "visited" || p.is.rw.id === mapSel || pts.length < 9) { g.fillStyle = "rgba(255,255,255,0.9)"; g.font = "600 12px Barlow, Arial, sans-serif"; g.textAlign = "center"; g.fillText(s.name, rx, ry - Math.max(10, s.R * k) - 4); }
    }
    // a north arrow and the scale
    g.fillStyle = "rgba(255,255,255,0.75)"; g.font = "700 12px Barlow, Arial, sans-serif"; g.textAlign = "center"; g.fillText("N", W - 16, 18);
    g.beginPath(); g.moveTo(W - 16, 22); g.lineTo(W - 20, 32); g.lineTo(W - 12, 32); g.fill();
    const km = [1, 2, 5, 10, 20, 50].find(v => v * 1000 * k > 50) || 50;
    g.fillRect(12, H - 14, km * 1000 * k, 2); g.textAlign = "left"; g.fillText(km + " km", 12, H - 18);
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
    const { t, crates } = leg(is), R = readiness(is, t, crates), ts = takeoffSense(is.rw, t, t.wind), grade = (is.rw.slope || 0) * ts;
    const est = runCheck(R, grade), ls = landingSense(t, is.rw.x, is.rw.z), fc = planFlight(t), W = WEATHER[fc.kind];
    const brg = (Math.atan2(t.rw.x - is.rw.x, -(t.rw.z - is.rw.z)) * 180 / Math.PI + 360) % 360, xk = Math.round(Math.abs(windOn(t.rw, ls, t.wind).cross) * 1.944);
    const night = isNight(), dusk = !night && isNight(clock + 1.2);
    const lines = [
        `Next: <b>${t.name}</b>${TYPE_NAMES[t.type] ? ` (${TYPE_NAMES[t.type]})` : ""}, ${(R.d / 1000).toFixed(1)} km on ${String(Math.round(brg)).padStart(3, "0")}°, runway <b>${rwyNum(t, ls)}</b>${stripText(t.rw, ls, true) ? ` (${stripText(t.rw, ls, true)})` : ""}.`,
        `${AC[save.plane].name} · fuel full, range ${(R.range / 1000).toFixed(1)} km · ${R.kg ? `${R.kg} kg aboard` : "empty"} · take-off run about ${est} m of ${R.len} m${grade >= 0.005 ? " uphill" : grade <= -0.005 ? " downhill" : ""}.`,
        `Wind ${windText(t.wind)}${t.wind.spd > 2.5 && xk >= 4 ? ` (${xk} kt across)` : ""} · ${W.name === "fair" ? "fair" : `<b>${W.name}</b>`}, ${Math.round(visKm(W.vis))} km${W.nCells ? `, cloud base ${Math.round(W.base * 3.28 / 100) * 100} ft` : ""} · departing ${clockText(clock)}${night ? ", <b>night</b>: the runways are lit" : dusk ? ": the light is going" : ""}.`,
    ];
    const issues = [...R.blocks.map(b => `<div class="block">${b.text} ${b.fix}</div>`), ...R.warns.map(w => `<div class="warn">${w.text} ${w.fix}</div>`)].join("");
    return `<div class="ready">${lines.map(l => `<div>${l}</div>`).join("")}${issues}</div>
        <div class="row go"><button class="main" id="bTakeoff" ${R.blocks.length ? "disabled" : ""}>Take off</button><button class="alt" id="bPark">Back to the aircraft</button>${night || dusk ? `<button class="alt" id="bWait" data-wait="1">Wait for morning</button>` : ""}<span class="coins">${save.coins} coins</span></div>`;
}

// ---------- the hub itself ----------
export function hub(is) {
    here = is;
    const { job, sel, crates } = leg(is), kg = crates * CRATE;
    const area = AREAS.find(a => a.id === htab) || AREAS[0];
    const body = { log: logArea, missions: missionsArea, cargo: cargoArea, fleet: fleetArea, up: upArea, map: mapArea, services: servicesArea }[area.id](is);
    const can = service(is, "upgrades").ok ? UPS.filter(u => { const c = upgradeCost(u.id); return c !== null && save.coins >= c; }).length : 0;
    const badge = { missions: job ? "1" : "", cargo: kg ? `${kg} kg` : "", up: can ? String(can) : "", log: arrival.at === is.rw.id && arrival.lines.length ? "new" : "" };
    const navBtn = a => { const off = a.need && !service(is, a.need).ok; return `<button data-tab="${a.id}" class="${htab === a.id ? "sel" : ""}${a.main ? "" : " sec"}${off ? " off" : ""}"${off ? ` title="${service(is, a.need).why}"` : ""}>${icon(a.id)}<span>${a.label}</span>${badge[a.id] ? `<i>${badge[a.id]}</i>` : ""}</button>`; };
    const card = $("hangarCard"), old = $("hbody"), keep = old && old.dataset.tab === htab ? old.scrollTop : 0;
    card.innerHTML = `<nav id="hnav" class="${more ? "more" : ""}" aria-label="Ground operations">${AREAS.filter(a => a.main).map(navBtn).join("")}<button data-more="1" class="morebtn${!area.main ? " sel" : ""}">${icon("more")}<span>More</span></button><div class="secrow">${AREAS.filter(a => !a.main).map(navBtn).join("")}</div></nav>
        <div id="hmain"><h3 id="harea">${area.title}</h3><div id="hbody" data-tab="${htab}">${body}</div><div id="hfoot">${footer(is)}</div></div>`;
    $("hbody").scrollTop = keep;
    $("hName").textContent = is.name;
    const has = facilitiesAt(is).map(f => FACILITIES[f].name);
    $("hSub").textContent = `${Math.round(is.rw.len)} m ${(SURF[is.rw.surf] || SURF.paved).name}${is.easy ? " · practice strip" : ""} · ${has.length ? has.join(", ") : "no facilities"}`;
    setCrates(crates);
    lookChip();
    show("pHangar");
    if (htab === "map") drawMapArea(is);
}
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
    if (e.target.id === "hmapc") { const id = e.target._pick && e.target._pick(e.offsetX, e.offsetY); if (id) { mapSel = id; hub(is); } return; }
    const b = e.target.closest("button"), ds = b ? b.dataset : {};
    if (b && b.id === "bTakeoff") return departHub(is);
    if (b && b.id === "bPark") return parkFromHub(is);
    if (ds.wait) return restUntilMorning(is);
    if (ds.replay) return startReplay("hangar");
    if (ds.more) { more = !more; return hub(is); }
    if (ds.tab) { setHtab(ds.tab); if (ds.job !== undefined) pick.job = +ds.job; setFocus(null); setPreview(false); setBoughtT(0); orbit.seek = true; return hub(is); }
    if (ds.dest) { mapSel = ds.dest; return hub(is); }
    if (ds.job !== undefined) { pick.job = +ds.job; arm = null; return hub(is); }
    if (ds.load) { pick.crates = clamp(pick.crates + +ds.load, 1, Math.max(1, liftCrates())); return hub(is); }
    if (ds.unload) { if (arm !== "cancel") { arm = "cancel"; return hub(is); } cancelJob(); arm = null; return hub(is); }
    if (ds.ac) {
        const id = ds.ac, own = save.owned.includes(id), cost = own ? 0 : price(AC[id].cost);
        if (cost > 0 && arm !== "ac:" + id) { if (save.coins >= cost) arm = "ac:" + id; return hub(is); }
        arm = null;
        if (!chooseAircraft(is, id)) return hub(is);
        if (!own) chime([523, 659, 784, 1047]);
        dressPlane(); st.fuel = SP.cap; pick.crates = clamp(pick.crates, 1, Math.max(1, liftCrates())); refreshLand();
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
addEventListener("resize", () => { if (here && htab === "map" && $("pHangar").classList.contains("on")) drawMapArea(here); });
