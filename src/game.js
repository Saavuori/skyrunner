import { $, clamp } from "./util.js";
import { AC, DEF, MASS, SP, UPS, persist, save, saveNote, saves, setSave, spec } from "./progress.js";
import { SLOTS } from "./save.js";
import { TYPE_NAMES, island, rwElevAt, rwLocal } from "./world/islands.js";
import { CRATE, MISSION, SURF, approachKt, jobsAt, land, liftCrates, mmss, rangeEst, rotateKt, runEstimate } from "./world/jobs.js";
import { UP, WANT_WEBGL, usingWebGPU } from "./render/graphics.js";
import { statsOn } from "./ui/stats.js";
import { refreshLand } from "./world/airfield.js";
import { appr, landingSense, rwyNum, setAppr, stripText, takeoffSense } from "./world/beacons.js";
import { WEATHER, planFlight, setWeather, visKm } from "./world/weather.js";
import { clock, clockText, isNight, setClock } from "./world/daytime.js";
import { plane } from "./plane/model.js";
import { LOOKS, dressPlane } from "./plane/upgrades.js";
import { boughtT, enterHangar, focus, hintT, leaveHangar, orbit, preview, setBoughtT, setCrates, setFocus, setPreview, sparkle } from "./ui/hangar.js";
import { crashFx } from "./render/effects.js";
import { ac, chime, noiseBurst, startAudio } from "./audio.js";
import { _dq, _f, _r, mis, setHotWarned, setWind, sideLimit, sinkLimit, st, wind, windOn } from "./flight/physics.js";
import { cycleFlaps, restRing, setBrakeOn } from "./ui/input.js";
import { setBrakeHinted, setRunT, snapPose, windText } from "./tick.js";
import { REC, recReset, startReplay } from "./replay.js";
import { applyGfx } from "./render/quality.js";
import { camF } from "./main.js";
import { MISSIONS, REWARDS } from "./data/missions.js";

// ---------- game flow ----------
export let state = "menu";
export const panels = ["pLoad", "pMenu", "pHangar", "pCrash", "pPause"];
export function show(id) { panels.forEach(p => $(p).classList.toggle("on", p === id)); $("hud").classList.toggle("on", !id); if (!id) restRing(); }
export const target = () => save.job ? island(save.job.to) : island(save.max + 1);
// take-off and landing distances: where the wheels start rolling, leave the ground, touch down and stop
export const meas = { kind: "takeoff", from: null, lift: null, strip: null, td: null, past: null };
export const flight = { to: 0, toLen: 0 };
export function runwayUnder() { return land.find(is => { if (!is.rw) return false; const [a, c] = rwLocal(is.rw, st.pos.x, st.pos.z); return Math.abs(a) < is.rw.len / 2 + 6 && Math.abs(c) < is.rw.hw + 5; }); }
export function pastThreshold(is) { const rw = is.rw, [a] = rwLocal(rw, st.pos.x, st.pos.z), dir = st.vel.x * rw.dx + st.vel.z * rw.dz >= 0 ? 1 : -1; return dir * a + rw.len / 2; }
const pct = (a, b) => Math.round(a / b * 100) + "%";
// a touchdown is as good as the worse of its sink rate and its sideways drift
export const DRIFT_OK = 1;
export const touchWord = (sk, dr = 0) => sk > sinkLimit() || dr > sideLimit() ? "Heavy landing" : dr >= DRIFT_OK ? "Sideways touchdown" : sk < 0.9 ? "Butter!" : sk < 1.6 ? "Nice touchdown" : "Firm touchdown";
const firmTouch = (sk, dr) => sk >= 1.6 || dr >= DRIFT_OK, gentleTouch = (sk, dr) => sk < 0.9 && dr < DRIFT_OK;
export const jolt = { a: 0, t: 0 };
export let meterT = 0;
export function tookOff() {
    const d = Math.round(Math.hypot(meas.lift.x - meas.from.x, meas.lift.z - meas.from.z)), len = meas.strip ? Math.round(meas.strip.rw.len) : 0;
    meas.kind = "air"; flight.to = d; flight.toLen = len;
    const best = save.best.to, isBest = !best || d < best;
    if (isBest) { save.best.to = d; persist(); }
    flash(!len ? "Airborne" : d <= len * 0.4 ? "Short-field take-off" : d <= len * 0.7 ? "Good take-off" : "Long take-off",
        `${d} m run${len ? `, ${pct(d, len)} of the ${len} m runway` : ""}${st.cargo ? ` with ${st.cargo} kg of cargo` : ""}. ${isBest ? "New best!" : `Best: ${best} m.`}`, 4);
}
export function spawnOn(is) {
    const rw = is.rw, t = target(), fc = planFlight(t);
    setWind(t.wind);
    setWeather(fc.kind, fc.seed, rw, t.rw);
    // take off downhill on a sloped strip in light wind, otherwise into the wind when there is any,
    // otherwise towards the next island
    const s = takeoffSense(rw, t, wind);
    const fx = rw.dx * s, fz = rw.dz * s;
    st.pos.set(rw.x - fx * (rw.len / 2 - 25), 0, rw.z - fz * (rw.len / 2 - 25));
    st.pos.y = rwElevAt(rw, st.pos.x, st.pos.z) + 1.45;
    // sit level on the slope
    st.q.setFromAxisAngle(UP, Math.atan2(-fx, -fz)).multiply(_dq.setFromAxisAngle(_r.set(1, 0, 0), Math.atan((rw.slope || 0) * s)));
    st.vel.set(0, 0, 0); st.w.set(0, 0, 0); st.trim = 0; st.cht = Math.min(Math.max(st.cht, 80), 150); st.hot = 1; setHotWarned(false);
    st.thr = 0; st.rpm = 0; st.flaps = 2; cycleFlaps(); st.flapPos = 0; setBrakeOn(false); setBrakeHinted(false); setRunT(0);
    st.spoil = 0; st.spoilPos = 0;
    st.fuel = SP.cap; st.airT = 0; st.tdT = 0; st.impact = 0; st.drift = 0; st.lastDrift = 0; st.lastHeavy = false; st.parked = true; st.wheels = 3; jolt.a = 0; meterT = 0;
    st.cargo = save.job ? save.job.crates * CRATE : 0;
    recReset();
    mis.t = 0; mis.comfort = 100; mis.cool = 0; st.engineOut = false; mis.cut = false; mis.primed = false;
    setAppr({ n: t.n, s: landingSense(t, rw.x, rw.z) });
    Object.assign(meas, { kind: "takeoff", from: null, lift: null, strip: null, td: null, past: null }); flight.to = 0; flight.toLen = 0;
    camF.copy(_f.set(0, 0, -1).applyQuaternion(st.q));
    plane.visible = true;
    snapPose();
}
export function play() {
    startAudio();
    refreshLand();
    spawnOn(island(save.at));
    dressPlane();
    state = "fly"; show(null);
    if (save.max === 0) flash("Take off", `Tap Brake, push the throttle to full and let the engine spool up, then tap Brake again. Pull back gently at about ${rotateKt(MASS)} knots.`, 8);
    else if (save.job) flash(island(save.at).name, `Deliver ${st.cargo} kg of ${save.job.goods} to ${target().name}, ${(dist2(target()) / 1000).toFixed(1)} km away, runway ${rwyNum(target(), appr.s)}. Follow the gold beams.`, 5);
    else flash(island(save.at).name, `Next stop: ${target().name}, ${(dist2(target()) / 1000).toFixed(1)} km away, runway ${rwyNum(target(), appr.s)}. Follow the gold beams.`, 5);
}
export const dist2 = is => Math.hypot(is.rw.x - st.pos.x, is.rw.z - st.pos.z);
export function crash(why, txt) {
    if (state !== "fly") return;
    state = "crashed";
    plane.visible = false;
    crashFx(st.pos, why.startsWith("Ditched"));
    noiseBurst(0.9, 0.6, 400);
    $("crashWhy").textContent = why;
    $("crashTxt").textContent = txt + ` You'll restart at ${island(save.at).name} with a full tank.`;
    setTimeout(() => { if (state === "crashed") show("pCrash"); }, 1400);
}
export let pick = { job: -1, crates: 2 }, arrival = { lines: [], ld: null, to: 0, toLen: 0 };
export function arrive(is) {
    const first = !is.easy && is.n > save.max, lines = [];
    const R = REWARDS;
    if (is.easy && !save.seen.includes(is.n)) { save.seen.push(is.n); lines.push(["New airstrip", R.newStrip]); }
    const ld = meas.kind === "landing" && meas.strip === is ? { past: Math.max(0, Math.round(meas.past)), roll: Math.round(Math.hypot(st.pos.x - meas.td.x, st.pos.z - meas.td.z)), len: Math.round(is.rw.len), sink: st.lastSink } : null;
    if (ld) ld.used = ld.past + ld.roll;
    if (first) {
        lines.push(["New island", R.newIsland.base + R.newIsland.perIsland * is.n]);
        if (gentleTouch(st.lastSink, st.lastDrift)) lines.push(["Butter-smooth landing", R.butter]);
        else if (!firmTouch(st.lastSink, st.lastDrift)) lines.push(["Smooth landing", R.smooth]);
        save.max = is.n;
    }
    const job = save.job;
    if (job && job.to === is.n) {
        const base = job.crates * job.rate;
        lines.push([job.kind === "passengers" ? `Flew ${job.crates} passengers` : `Delivered ${job.crates * CRATE} kg of ${job.goods}`, base]);
        if (job.kind === "passengers") { const C = MISSIONS.passengers.comfort, c = Math.round(mis.comfort - (st.lastHeavy ? C.heavy : firmTouch(st.lastSink, st.lastDrift) ? C.firm : 0)); lines.push([`Passenger comfort ${Math.max(0, c)}%`, c >= C.bonusAt ? Math.round(base * C.bonus) : -Math.round(base * (1 - Math.max(0, c) / 100))]); }
        if (job.kind === "medical") lines.push(mis.t <= job.limit ? [`Medicine in time: ${mmss(mis.t)} of ${mmss(job.limit)}`, Math.round(base * MISSIONS.medical.onTime)] : [`Late by ${mmss(mis.t - job.limit)}: the clinic had to wait`, -Math.round(base * MISSIONS.medical.late)]);
        if (job.kind === "glide") lines.push(mis.cut ? ["Check flight passed: dead-stick landing", job.bonus] : ["The examiner never got to cut the engine", 0]);
        if (st.lastHeavy) lines.push(["Heavy landing: half the crates broke", -Math.round(base * R.heavy)]);
        else if (firmTouch(st.lastSink, st.lastDrift)) lines.push([st.lastDrift >= DRIFT_OK && st.lastSink < 1.6 ? "Sideways touchdown: some crates broke" : "Firm touchdown: some crates broke", -Math.round(base * R.firm)]);
        else if (gentleTouch(st.lastSink, st.lastDrift)) lines.push(["Gentle touchdown", Math.round(base * R.gentle)]);
        if (ld && st.lastDrift < 0.5 && Math.abs(windOn(is.rw, landingSense(is, st.pos.x, st.pos.z)).cross) > R.crosswindFrom) lines.push(["Clean crosswind landing", Math.round(base * R.crosswind)]);
        if (ld && ld.used <= ld.len * 0.5) lines.push(["Short-field landing", Math.round(base * R.shortField)]);
        save.job = null; save.trips++;
    }
    if (ld && st.lastHeavy) lines.push(["Gear repairs after the heavy landing", -R.repairs]);
    lines.forEach(l => save.coins += l[1]);
    save.coins = Math.max(0, save.coins);
    if (ld && (!save.best.ld || ld.roll < save.best.ld)) { ld.best = true; save.best.ld = ld.roll; }
    chime(lines.length ? [523, 659, 784, 1047] : [523, 784]);
    save.at = is.n;
    setClock(clock + (0.75));   // unloading, refuelling and a coffee
    save.clock = setClock(clock % 24);
    persist();
    refreshLand();
    st.fuel = SP.cap;
    state = "hangar";
    arrival = { lines, ld, to: flight.to, toLen: flight.toLen };
    pick = { job: -1, crates: Math.max(1, Math.ceil(liftCrates() / 2)) };
    htab = "report";
    enterHangar();
    hangar(is);
}
export let htab = "report";
export function hangar(is) {
    const { lines, ld } = arrival, jobs = jobsAt(is), job = save.job, sel = job ? null : jobs[pick.job];
    const kg = job ? job.crates * CRATE : sel ? pick.crates * CRATE : 0, m = MASS + kg;
    const t = job ? island(job.to) : sel ? island(sel.to) : island(save.max + 1);
    const d = Math.hypot(t.rw.x - is.rw.x, t.rw.z - is.rw.z), range = rangeEst();
    const brg = (Math.atan2(t.rw.x - is.rw.x, -(t.rw.z - is.rw.z)) * 180 / Math.PI + 360) % 360;
    const ts = takeoffSense(is.rw, target(), target().wind), est = Math.round(runEstimate(m, (SURF[is.rw.surf] || SURF.paved).roll, (is.rw.slope || 0) * ts) / 10) * 10, len = Math.round(is.rw.len), maxCrates = liftCrates();
    let body;
    if (htab === "report") {
        const rep = [];
        if (arrival.to) rep.push(`Take-off run <b>${arrival.to} m</b>${arrival.toLen ? `, ${pct(arrival.to, arrival.toLen)} of that runway` : ""}.`);
        if (ld) rep.push(`${ld.used <= ld.len * 0.5 ? "Short-field landing" : ld.used <= ld.len * 0.8 ? "Good landing" : "Long landing"}: touched down <b>${ld.past} m</b> past the threshold at ${ld.sink.toFixed(1)} m/s and stopped after <b>${ld.roll} m</b>${ld.best ? ` <span class="best">new best</span>` : save.best.ld ? ` (best ${save.best.ld} m)` : ""}, using ${pct(ld.used, ld.len)} of the ${ld.len} m runway.`);
        body = `${lines.length ? `<div class="reward">${lines.map(l => `<div>${l[0]} <span class="${l[1] < 0 ? "neg" : ""}">${l[1] < 0 ? "−" : "+"}${Math.abs(l[1])}</span></div>`).join("")}</div>` : `<p class="note">Refuelled. You've been here before, so no reward this time.</p>`}
            ${rep.length ? `<div class="flight">${rep.map(x => `<div>${x}</div>`).join("")}</div>` : ""}
            ${ld && REC.len > 40 ? `<p><button class="alt" data-replay="1">Watch the landing</button></p>` : ""}
            <p class="note">Your bests: take-off run ${save.best.to ? save.best.to + " m" : "none yet"}, landing roll ${save.best.ld ? save.best.ld + " m" : "none yet"}. Pick a cargo job under Cargo, spend coins under Upgrades.</p>`;
    } else if (htab === "cargo") {
        const cargo = job
            ? `<p>Aboard: <b>${kg} kg of ${job.goods}</b> for <b>${t.name}</b>, paying ${job.crates * job.rate} coins on delivery. <button class="alt" data-unload="1">Unload</button></p>`
            : jobs.length ? `<div class="jobs"><button class="job${pick.job < 0 ? " sel" : ""}" data-job="-1"><b>No cargo</b><span>Fly empty</span></button>${jobs.map((j, i) => `<button class="job${pick.job === i ? " sel" : ""}" data-job="${i}"><b>${island(j.to).name}</b><span>${(j.d / 1000).toFixed(1)} km · ${MISSION[j.kind || "cargo"](j)}${island(j.to).easy ? " · easy strip" : ""}</span><span>${j.rate} coins a ${j.kind === "passengers" ? "seat" : "crate"}</span></button>`).join("")}</div>
                ${sel ? `<div class="load"><button data-load="-1" aria-label="One crate less" ${pick.crates <= 1 ? "disabled" : ""}>−</button><span><b>${pick.crates}</b> of ${maxCrates} crates · ${kg} kg</span><button data-load="1" aria-label="One crate more" ${pick.crates >= maxCrates ? "disabled" : ""}>+</button><span class="pay">pays ${pick.crates * sel.rate}</span></div>${maxCrates < SP.crates ? `<p class="note">The hold takes ${SP.crates} crates, but your engine can lift ${maxCrates}. Upgrade the engine to carry more.</p>` : ""}` : ""}`
            : `<p class="note">No airstrip is in range for cargo yet.</p>`;
        const weight = kg
            ? `Loaded: ${m} kg, ${pct(kg, MASS)} over empty. Rotate at about ${rotateKt(m)} kt and approach at about ${approachKt(m)} kt (empty: ${rotateKt(MASS)} and ${approachKt(MASS)}). Take-off run about ${est} m on this ${len} m ${is.rw.surf && is.rw.surf !== "paved" ? SURF[is.rw.surf].name : "runway"}${is.rw.slope && Math.abs(is.rw.slope * ts) >= 0.005 ? ` (${is.rw.slope * ts > 0 ? "uphill" : "downhill"} ${Math.round(Math.abs(is.rw.slope) * 100)}%)` : ""}${est > len * 0.75 ? `: <span style="color:var(--gold)">tight. Use the brake run-up and 10° of flaps, or carry less</span>` : ""}. Heavier means slower climbs, sluggish controls and a softer touchdown needed.`
            : `Every crate pays, but makes the plane heavier: longer take-off runs, faster stalls, slower climbs and harder landings. Empty, the take-off run is about ${est} m.`;
        body = `${cargo}<p class="note">${weight}</p>`;
    } else {
        const planes = `<div class="ups">${Object.entries(AC).map(([id, a]) => { const own = save.owned.includes(id), flying = save.plane === id;
            return `<div class="up${flying ? " sel" : ""}"><h3>${a.name}<small>${flying ? "flying" : own ? "in the hangar" : a.cost + " coins"}</small></h3><p>${a.desc}</p>
                <button data-ac="${id}" ${flying || (!own && save.coins < a.cost) ? "disabled" : ""}>${flying ? "Flying" : own ? "Fly this one" : save.coins < a.cost ? `Needs ${a.cost} coins` : `Buy · ${a.cost}`}</button></div>`; }).join("")}</div>`;
        body = `${planes}<p class="note">Tap an upgrade to see it on the plane before you buy it. Drag the picture to look around. Upgrades fit every aircraft.</p><div class="ups">${UPS.map(u => {
            const lv = save.up[u.id], max = u.cost.length, cost = u.cost[lv];
            return `<div class="up${focus === u.id ? " sel" : ""}" data-focus="${u.id}"><h3>${u.name}<small>level ${lv} of ${max}</small></h3><div class="pips">${u.cost.map((_, i) => `<i class="${i < lv ? "f" : ""}"></i>`).join("")}</div><p>${u.desc}</p>
                <p class="look">${lv < max ? `Next look: ${LOOKS[u.id][lv]}` : `Fully upgraded: ${LOOKS[u.id][max - 1].replace(/^A /, "a ")}`}</p>
                <button data-up="${u.id}" ${lv >= max || save.coins < cost ? "disabled" : ""}>${lv >= max ? "Maxed" : save.coins < cost ? `Needs ${cost} coins` : `Upgrade · ${cost}`}</button></div>`;
        }).join("")}</div>`;
    }
    const can = UPS.filter(u => save.up[u.id] < u.cost.length && save.coins >= u.cost[save.up[u.id]]).length;
    const tab = (id, label) => `<button data-tab="${id}" class="${htab === id ? "sel" : ""}">${label}</button>`;
    const card = $("hangarCard"), old = $("hbody"), keep = old && old.dataset.tab === htab ? old.scrollTop : 0;
    const fc = planFlight(t), ls = landingSense(t, is.rw.x, is.rw.z), W = WEATHER[fc.kind];
    card.innerHTML = `<div class="tabs">${tab("report", "Report")}${tab("cargo", job ? `Cargo <i>${kg} kg</i>` : "Cargo")}${tab("up", `Upgrades${can ? ` <i>${can}</i>` : ""}`)}</div>
        <div id="hbody" data-tab="${htab}">${body}</div>
        <div id="hfoot"><div class="route">Tank full. Next: <b>${t.name}</b>${TYPE_NAMES[t.type] ? ` (${TYPE_NAMES[t.type]})` : ""}${job || sel ? " with the cargo" : ""}, ${(d / 1000).toFixed(1)} km on ${String(Math.round(brg)).padStart(3, "0")}°, land on runway <b>${rwyNum(t, ls)}</b>${stripText(t.rw, ls, true) ? ` (${stripText(t.rw, ls, true)})` : ""}, wind ${windText(t.wind)}${(() => { const xk = Math.round(Math.abs(windOn(t.rw, ls, t.wind).cross) * 1.944); return t.wind.spd > 2.5 && xk >= 4 ? ` (${xk} kt across the runway)` : ""; })()}. Weather ${W.name === "fair" ? "fair" : `<b>${W.name}</b>`}, visibility ${Math.round(visKm(W.vis))} km${W.nCells ? ", cloud base " + Math.round(W.base * 3.28 / 100) * 100 + " ft: expect sinking air and gusts under the showers" : ""}. Range about ${(range / 1000).toFixed(1)} km${range < d * 1.15 ? ` <span style="color:var(--gold)">(tight: upgrade the tank or propeller)</span>` : ""}. Departing at ${clockText(clock)}${isNight() ? ": <b>night</b>. The runways are lit and the gold beams still show the way; your landing light comes on by itself" : isNight(clock + 1.2) ? ": the light will be going soon" : ""}.</div>
        <div class="row go"><button class="main" id="bTakeoff">Take off</button>${isNight() || isNight(clock + 1.2) ? `<button class="alt" id="bWait">Wait for morning</button>` : ""}<span class="coins">${save.coins} coins</span></div></div>`;
    $("hbody").scrollTop = keep;
    $("hName").textContent = is.name;
    $("hSub").textContent = `Islands reached: ${save.max + 1}${save.trips ? ` · Deliveries: ${save.trips}` : ""}`;
    setCrates(job ? job.crates : sel ? pick.crates : 0);
    lookChip();
    show("pHangar");
    if ($("bWait")) $("bWait").onclick = () => { save.clock = setClock(6.2); persist(); hangar(is); };
    $("bTakeoff").onclick = () => {
        if (sel && pick.crates > 0) { save.job = { to: sel.to, crates: pick.crates, rate: sel.rate, goods: sel.goods, kind: sel.kind || "cargo", limit: sel.limit, bonus: sel.bonus }; persist(); }
        leaveHangar();
        spawnOn(is); state = "fly"; show(null);
        const tt = target();
        flash("Cleared for take-off", `${save.job ? `${st.cargo} kg of ${save.job.goods} for ${tt.name}` : `Heading for ${tt.name}`}: land on runway ${rwyNum(tt, appr.s)}. Follow the gold beams.`, 4);
    };
}
// the plane shows the upgrade being looked at: its next level as a preview, or the level just bought
export function lookChip() {
    const u = focus && UPS.find(x => x.id === focus), lv = u ? save.up[u.id] : 0, max = u ? u.cost.length : 0, el = $("hPrev");
    dressPlane(u && preview && lv < max ? Object.assign({}, save.up, { [u.id]: lv + 1 }) : save.up);
    el.className = "";
    if (u && preview && lv < max) el.innerHTML = `<b>Preview</b> · ${u.name} level ${lv + 1}: ${LOOKS[u.id][lv]}. ${save.coins >= u.cost[lv] ? `Upgrade for ${u.cost[lv]} coins to keep it.` : `Needs ${u.cost[lv]} coins.`}`;
    else if (u && preview) el.innerHTML = `<b>${u.name}</b> is fully upgraded.`;
    else if (u && boughtT > 0) el.innerHTML = `<b>New</b> · ${u.name} level ${lv}: ${LOOKS[u.id][lv - 1]}.`;
    else if (hintT > 0) { el.innerHTML = "Drag to look around the plane."; el.className = "hint"; }
    else el.innerHTML = "";
    el.style.display = el.innerHTML ? "block" : "none";
}
$("hangarCard").addEventListener("click", e => {
    const b = e.target.closest("button"), ds = b ? b.dataset : {}, here = island(save.at);
    if (ds.replay) return startReplay("hangar");
    if (ds.tab) { htab = ds.tab; setFocus(null); setPreview(false); setBoughtT(0); orbit.seek = true; return hangar(here); }
    if (ds.job !== undefined) { pick.job = +ds.job; return hangar(here); }
    if (ds.load) { pick.crates = clamp(pick.crates + +ds.load, 1, liftCrates()); return hangar(here); }
    if (ds.unload) { save.job = null; persist(); return hangar(here); }
    if (ds.ac) {
        const a = AC[ds.ac], own = save.owned.includes(ds.ac);
        if (!own) { if (save.coins < a.cost) return; save.coins -= a.cost; save.owned.push(ds.ac); chime([523, 659, 784, 1047]); }
        save.plane = ds.ac; spec(); dressPlane(); st.fuel = SP.cap; pick.crates = clamp(pick.crates, 1, Math.max(1, liftCrates())); persist(); refreshLand();
        return hangar(here);
    }
    const id = ds.up;
    if (id) {
        const u = UPS.find(x => x.id === id), lv = save.up[id], cost = u.cost[lv];
        if (lv >= u.cost.length || save.coins < cost) return;
        save.coins -= cost; save.up[id]++;
        spec(); st.fuel = SP.cap; persist();
        chime([659, 880, 1175]);
        setFocus(id); setPreview(false); setBoughtT(4); orbit.seek = true;
        refreshLand();
        hangar(here);
        sparkle(id);
        return;
    }
    const c = e.target.closest("[data-focus]");
    if (c) {
        if (focus === c.dataset.focus) { setFocus(null); setPreview(false); } else { setFocus(c.dataset.focus); setPreview(true); }
        setBoughtT(0); orbit.seek = true;
        hangar(here);
    }
});
export let msgT = 0;
export function flash(title, text, secs = 3) { $("msg").innerHTML = `<b></b><span></span>`; $("msg").firstChild.textContent = title; $("msg").lastChild.textContent = text || ""; $("msg").style.opacity = 1; msgT = secs; }
export function pauseGame() { if (state !== "fly") return; state = "paused"; show("pPause"); }
$("bResume").onclick = () => { state = "fly"; show(null); };
$("bReplayCrash").onclick = () => startReplay("crash");
$("bRespawn").onclick = () => { spawnOn(island(save.at)); state = "fly"; show(null); };
$("bRetry").onclick = () => { spawnOn(island(save.at)); state = "fly"; show(null); flash(island(save.at).name, "Full tank. Have another go.", 3); };
$("bPlay").onclick = play;
$("bFull").onclick = () => {
    const el = document.documentElement, req = el.requestFullscreen || el.webkitRequestFullscreen;
    if (!req) { $("bFull").textContent = "Not available here"; return; }
    Promise.resolve(req.call(el)).then(() => screen.orientation && screen.orientation.lock && screen.orientation.lock("landscape").catch(() => {})).catch(() => { $("bFull").textContent = "Not available here"; });
};
// installed as an app it already runs full screen
if (matchMedia("(display-mode: fullscreen)").matches) $("bFull").style.display = "none";
// the service worker makes the game installable and playable offline; it is absent in a sandboxed preview
try { if ("serviceWorker" in navigator && window.isSecureContext) navigator.serviceWorker.register("sw.js").catch(() => {}); } catch (e) {}
function syncToggles() {
    for (const id of ["bInv1", "bInv2"]) $(id).textContent = "Invert pitch: " + (save.invert ? "on" : "off");
    for (const id of ["bAss1", "bAss2"]) $(id).textContent = "Assists: " + (save.assist ? "on" : "off");
    for (const id of ["bHand1", "bHand2"]) $(id).textContent = "Stick: " + (save.hand === "left" ? "left" : "right");
    for (const id of ["bGfx1", "bGfx2"]) $(id).textContent = "Graphics: " + (save.gfx === "high" ? "High" : "Balanced");
    for (const id of ["bStat1", "bStat2"]) $(id).textContent = "Frame stats: " + (statsOn() ? "on" : "off");
    // the renderer is picked at start-up, so switching reloads the game; without WebGPU there is nothing to switch to
    $("bRen").textContent = "Renderer: " + (usingWebGPU ? "WebGPU" : WANT_WEBGL ? "WebGL" : "WebGL (no WebGPU here)");
    $("bRen").disabled = !usingWebGPU && !WANT_WEBGL;
    document.body.classList.toggle("swap", save.hand === "left");
    document.body.classList.toggle("manual", !save.assist);
    restRing();
    $("progress").textContent = save.max ? `${save.max + 1} islands reached · ${save.coins} coins` : "";
    $("bPlay").textContent = save.max ? "Continue" : "Fly";
}
for (const id of ["bInv1", "bInv2"]) $(id).onclick = () => { save.invert = !save.invert; persist(); syncToggles(); };
for (const id of ["bHand1", "bHand2"]) $(id).onclick = () => { save.hand = save.hand === "left" ? "right" : "left"; persist(); syncToggles(); };
for (const id of ["bAss1", "bAss2"]) $(id).onclick = () => { save.assist = !save.assist; persist(); syncToggles(); };
for (const id of ["bGfx1", "bGfx2"]) $(id).onclick = () => { save.gfx = save.gfx === "high" ? "balanced" : "high"; persist(); applyGfx(); if (land.length) refreshLand(true); syncToggles(); };
for (const id of ["bStat1", "bStat2"]) $(id).onclick = () => { save.stats = !statsOn(); persist(); syncToggles(); };
$("bRen").onclick = () => { save.renderer = usingWebGPU ? "webgl" : "webgpu"; persist(); location.replace(location.pathname); };
let resetArm = false;
$("bReset").onclick = () => {
    if (!resetArm) { resetArm = true; $("bReset").textContent = "Tap again to erase everything"; return; }
    const keep = { invert: save.invert, assist: save.assist, hand: save.hand, gfx: save.gfx, renderer: save.renderer, stats: save.stats };
    setSave(Object.assign(JSON.parse(JSON.stringify(DEF)), keep)); setClock(save.clock); persist(); spec(); dressPlane();
    resetArm = false; $("bReset").textContent = "Reset progress";
    refreshLand(); spawnOn(island(0)); state = "fly"; show(null);
};
syncToggles();

// ---------- save slots, export and import ----------
// The menu's three slots: picking one loads its game (and its island) behind the menu; Export saves the slot in use
// as a file, Import loads a file into it (asking first if the slot has a game in it).
const slotText = n => { const s = saves.summary(n); return `${n + 1} · ${s ? `${s.islands} island${s.islands > 1 ? "s" : ""} · ${s.coins} coins` : "new game"}`; };
let importing = null;
function syncSlots(note = saveNote) {
    for (let n = 0; n < SLOTS; n++) { $("bSlot" + n).textContent = slotText(n); $("bSlot" + n).classList.toggle("sel", n === saves.slot); }
    importing = null; $("bImport").textContent = "Import";
    $("saveNote").textContent = note;
}
// a different game from now on: the same steps as starting the page, then back to the menu's view of it
function loadGame(s, note) {
    setSave(s, note); setClock(save.clock); spec(); dressPlane(); syncToggles();
    if (land.length) { refreshLand(); spawnOn(island(save.at)); }
    syncSlots(note);
}
for (let n = 0; n < SLOTS; n++) $("bSlot" + n).onclick = () => {
    if (n === saves.slot) return syncSlots("");
    persist(); saves.use(n);
    const { save: s, note } = saves.load(n);
    loadGame(s, note);
};
$("bExport").onclick = () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([saves.exportText(save)], { type: "application/json" }));
    a.download = `sky-runner-slot${saves.slot + 1}-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    syncSlots(`Slot ${saves.slot + 1} saved as ${a.download}.`);
};
// the slot's old game stays behind as its backup until the next save, so one mistaken import can still be undone by hand
const doImport = s => { saves.persist(s); loadGame(saves.load().save, `Imported into slot ${saves.slot + 1}.`); };
$("bImport").onclick = () => {
    if (importing) return doImport(importing);
    $("fImport").value = ""; $("fImport").click();
};
$("fImport").onchange = async () => {
    const f = $("fImport").files[0];
    if (!f) return;
    let s;
    try { s = saves.importText(await f.text()); } catch (e) { return syncSlots(e.message); }
    const cur = saves.summary(saves.slot);
    if (!cur) return doImport(s);
    syncSlots(`The file has ${s.max + 1} islands and ${s.coins} coins; slot ${saves.slot + 1} has ${cur.islands} and ${cur.coins}. Tap Import again to replace it.`);
    importing = s; $("bImport").textContent = `Replace slot ${saves.slot + 1}`;
};
syncSlots();
// back to the menu, to change slots: the flight is given up (Continue starts again from the last airstrip, as Back
// to last airstrip does), and the engine falls silent until then
$("bMenu").onclick = () => { persist(); if (ac) ac.suspend(); state = "menu"; show("pMenu"); syncToggles(); syncSlots(""); };

// other modules can read these, but only this one can assign them: they go through these setters
export function setMeterT(v) { meterT = v; }
export function setState(v) { state = v; }
export function setMsgT(v) { msgT = v; }
