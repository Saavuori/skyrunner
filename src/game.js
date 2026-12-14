import { $ } from "./util.js";
import { DEF, MASS, SP, devMode, persist, profile, reach, save, saveNote, saves, setSave, spec } from "./progress.js";
import { SETTINGS, SLOTS } from "./save.js";
import { island, islandOf, rwElevAt, rwLocal } from "./world/islands.js";
import { CRATE, jobsAt, land, mmss, rotateKt } from "./world/jobs.js";
import { UP, WANT_WEBGL, usingWebGPU } from "./render/graphics.js";
import { statsOn } from "./ui/stats.js";
import { refreshLand } from "./world/airfield.js";
import { appr, landingSense, rwyNum, setAppr, takeoffSense } from "./world/beacons.js";
import { planFlight, setWeather } from "./world/weather.js";
import { clock, setClock } from "./world/daytime.js";
import { plane } from "./plane/model.js";
import { dressPlane } from "./plane/upgrades.js";
import { enterHangar, leaveHangar } from "./ui/hangar.js";
import { hub, pick, resetPick, setHtab } from "./ui/hub.js";
import { acceptJob } from "./ops.js";
import { crashFx } from "./render/effects.js";
import { ac, chime, noiseBurst, startAudio } from "./audio.js";
import { _dq, _f, _r, mis, setHotWarned, setWind, sideLimit, sinkLimit, st, wind, windOn } from "./flight/physics.js";
import { cycleFlaps, restRing, setBrakeOn } from "./ui/input.js";
import { setBrakeHinted, setRunT, snapPose } from "./tick.js";
import { recReset, startReplay } from "./replay.js";
import { applyGfx } from "./render/quality.js";
import { camF, setCam } from "./render/cameras.js";
import { systemsReset } from "./flight/systems.js";
import { buzzGear } from "./ui/haptics.js";
import { openSettings } from "./ui/settings.js";
import { applyLayout } from "./ui/layout.js";
import { MISSIONS, REWARDS } from "./data/missions.js";

// ---------- game flow ----------
export let state = "menu";
export const panels = ["pLoad", "pMenu", "pHangar", "pCrash", "pPause", "pSettings"];
export function show(id) { panels.forEach(p => $(p).classList.toggle("on", p === id)); $("hud").classList.toggle("on", !id); if (!id) restRing(); }
export const target = () => save.job ? islandOf(save.job.to) : island(reach() + 1);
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
    const rw = is.rw, t = target();
    // take off downhill on a sloped strip in light wind, otherwise into the wind when there is any,
    // otherwise towards the next island
    const s = takeoffSense(rw, t, t.wind);
    const fx = rw.dx * s, fz = rw.dz * s;
    st.pos.set(rw.x - fx * (rw.len / 2 - 25), 0, rw.z - fz * (rw.len / 2 - 25));
    st.pos.y = rwElevAt(rw, st.pos.x, st.pos.z) + 1.45;
    // sit level on the slope
    st.q.setFromAxisAngle(UP, Math.atan2(-fx, -fz)).multiply(_dq.setFromAxisAngle(_r.set(1, 0, 0), Math.atan((rw.slope || 0) * s)));
    st.vel.set(0, 0, 0); st.w.set(0, 0, 0);
    prepareLeg(is);
}
// everything but the plane's place for a leg from strip `is`: the wind and weather on the way to the target, a full
// tank, the load aboard, the controls, mission and measurement state, and the approach beacons
export function prepareLeg(is) {
    const rw = is.rw, t = target(), fc = planFlight(t);
    setWind(t.wind);
    setWeather(fc.kind, fc.seed, rw, t.rw);
    st.vel.set(0, 0, 0); st.w.set(0, 0, 0); st.trim = 0; st.cht = Math.min(Math.max(st.cht, 80), 150); st.hot = 1; setHotWarned(false);
    st.thr = 0; st.rpm = 0; st.flaps = 2; cycleFlaps(); st.flapPos = 0; setBrakeOn(false); setBrakeHinted(false); setRunT(0);
    st.spoil = 0; st.spoilPos = 0; st.feed = 1; st.gz = 1;
    st.fuel = SP.cap; st.airT = 0; st.tdT = 0; st.impact = 0; st.drift = 0; st.lastDrift = 0; st.lastHeavy = false; st.parked = true; st.wheels = 3; jolt.a = 0; meterT = 0;
    st.cargo = save.job ? save.job.crates * CRATE : 0;
    recReset();
    mis.t = 0; mis.comfort = 100; mis.cool = 0; st.engineOut = false; mis.cut = false; mis.primed = false;
    setAppr({ n: t.n, s: landingSense(t, rw.x, rw.z) });
    Object.assign(meas, { kind: "takeoff", from: null, lift: null, strip: null, td: null, past: null }); flight.to = 0; flight.toLen = 0;
    camF.copy(_f.set(0, 0, -1).applyQuaternion(st.q));
    systemsReset();
    plane.visible = true;
    snapPose();
}
export function play() {
    startAudio();
    refreshLand();
    spawnOn(islandOf(save.at));
    dressPlane();
    state = "fly"; show(null);
    if (reach() === 0) flash("Take off", `Tap Brake, push the throttle to full and let the engine spool up, then tap Brake again. Pull back gently at about ${rotateKt(MASS)} knots.`, 8);
    else if (save.job) flash(islandOf(save.at).name, `Deliver ${st.cargo} kg of ${save.job.goods} to ${target().name}, ${(dist2(target()) / 1000).toFixed(1)} km away, runway ${rwyNum(target(), appr.s)}. Follow the gold beams.`, 5);
    else flash(islandOf(save.at).name, `Next stop: ${target().name}, ${(dist2(target()) / 1000).toFixed(1)} km away, runway ${rwyNum(target(), appr.s)}. Follow the gold beams.`, 5);
}
export const dist2 = is => Math.hypot(is.rw.x - st.pos.x, is.rw.z - st.pos.z);
export function crash(why, txt) {
    if (state !== "fly") return;
    state = "crashed";
    plane.visible = false;
    crashFx(st.pos, why.startsWith("Ditched"));
    if (/gear|Hard landing/i.test(why)) buzzGear();
    noiseBurst(0.9, 0.6, 400);
    $("crashWhy").textContent = why;
    $("crashTxt").textContent = txt + ` You'll restart at ${islandOf(save.at).name} with a full tank.`;
    setTimeout(() => { if (state === "crashed") show("pCrash"); }, 1400);
}
export let arrival = { lines: [], ld: null, to: 0, toLen: 0, at: null };
export function arrive(is) {
    // first: a main island beyond the farthest one reached; an easy island's strip pays the first time only
    const id = is.rw.id, known = save.visited.includes(id), first = !is.easy && is.n > reach(), lines = [];
    const R = REWARDS;
    if (!known) save.visited.push(id);
    if (is.easy && !known) lines.push(["New airstrip", R.newStrip]);
    const ld = meas.kind === "landing" && meas.strip === is ? { past: Math.max(0, Math.round(meas.past)), roll: Math.round(Math.hypot(st.pos.x - meas.td.x, st.pos.z - meas.td.z)), len: Math.round(is.rw.len), sink: st.lastSink } : null;
    if (ld) ld.used = ld.past + ld.roll;
    if (first) {
        lines.push(["New island", R.newIsland.base + R.newIsland.perIsland * is.n]);
        if (gentleTouch(st.lastSink, st.lastDrift)) lines.push(["Butter-smooth landing", R.butter]);
        else if (!firmTouch(st.lastSink, st.lastDrift)) lines.push(["Smooth landing", R.smooth]);
    }
    const job = save.job;
    if (job && job.to === id) {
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
    save.at = id;
    setClock(clock + (0.75));   // unloading, refuelling and a coffee
    save.clock = setClock(clock % 24);
    persist();
    refreshLand();
    arrival = { lines, ld, to: flight.to, toLen: flight.toLen, at: id };
    openHub(is, "log");
}
// ---------- the ground operations hub (ui/hub.js) ----------
// Open the hub on the strip the plane stands on: after a landing (arrive, which pays first), or again from the pause
// menu while parked. Either way the tank is filled; nothing is paid twice.
export function openHub(is, tab) {
    save.at = is.rw.id; persist();
    st.fuel = SP.cap;
    state = "hangar";
    resetPick(); setHtab(tab);
    enterHangar();
    hub(is);
}
// whether the plane is parked on a strip, so the hub may open: on its wheels, stopped, engine near idle (the wheels
// settle on and off their springs at rest, so one off the ground for a step still counts)
export const parkedOn = () => st.wheels >= 2 && st.airT === 0 && st.vel.length() < 1 && st.thr < 0.35 ? runwayUnder() || null : null;
// the job picked in the hub is loaded as you leave it
function loadPicked(is) {
    const jobs = save.job ? [] : jobsAt(is), sel = jobs[pick.job];
    if (sel && pick.crates > 0) acceptJob(is, sel, pick.crates);
}
export function departHub(is) {
    loadPicked(is);
    leaveHangar();
    spawnOn(is); state = "fly"; show(null);
    const tt = target();
    flash("Cleared for take-off", `${save.job ? `${st.cargo} kg of ${save.job.goods} for ${tt.name}` : `Heading for ${tt.name}`}: land on runway ${rwyNum(tt, appr.s)}. Follow the gold beams.`, 4);
}
// back to the plane where it stopped, brakes on, without taking off; the hub opens again from the pause menu
export function parkFromHub(is) {
    loadPicked(is);
    leaveHangar();
    prepareLeg(is);
    setBrakeOn(true);
    state = "fly"; show(null);
    flash(`Parked at ${is.name}`, `Brakes on${save.job ? `, ${st.cargo} kg aboard for ${target().name}` : ""}. Taxi to the runway and take off when ready, or pause for ground operations.`, 5);
}
export function restUntilMorning(is) { save.clock = setClock(6.2); persist(); hub(is); }
export let msgT = 0;
export function flash(title, text, secs = 3) { $("msg").innerHTML = `<b></b><span></span>`; $("msg").firstChild.textContent = title; $("msg").lastChild.textContent = text || ""; $("msg").style.opacity = 1; msgT = secs; }
// the pause menu offers the ground operations hub while the plane is parked on a strip
export function pauseGame() { if (state !== "fly") return; state = "paused"; $("bHub").style.display = parkedOn() ? "" : "none"; show("pPause"); }
export function resumeGame() { if (state !== "paused") return; state = "fly"; show(null); }
$("bResume").onclick = resumeGame;
$("bHub").onclick = () => { const on = parkedOn(); if (on && state === "paused") openHub(on, "missions"); };
$("bReplayCrash").onclick = () => startReplay("crash");
$("bRespawn").onclick = () => { spawnOn(islandOf(save.at)); state = "fly"; show(null); };
$("bRetry").onclick = () => { spawnOn(islandOf(save.at)); state = "fly"; show(null); flash(islandOf(save.at).name, "Full tank. Have another go.", 3); };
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
// the settings themselves are on the settings screen (ui/settings.js); this keeps the rest of the page in step
export function syncToggles() {
    for (const id of ["bSet1", "bSet2"]) $(id).textContent = `Settings · ${profile().name}`;
    document.body.classList.toggle("swap", save.hand === "left");
    document.body.classList.toggle("manual", !profile().autoTrim);
    applyLayout();
    restRing();
    $("progress").textContent = [reach() ? `${reach() + 1} islands reached · ${save.coins} coins` : "", devMode() ? "developer mode: upgrades free" : ""].filter(Boolean).join(" · ");
    $("bPlay").textContent = reach() ? "Continue" : "Fly";
}
$("bSet1").onclick = () => openSettings("pMenu");
$("bSet2").onclick = () => openSettings("pPause");
let resetArm = false;
$("bReset").onclick = () => {
    if (!resetArm) { resetArm = true; $("bReset").textContent = "Tap again to erase everything"; return; }
    const keep = Object.fromEntries(SETTINGS.filter(k => save[k] !== undefined).map(k => [k, save[k]]));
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
    if (land.length) { refreshLand(); spawnOn(islandOf(save.at)); }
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
