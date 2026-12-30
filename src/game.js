import { offChart } from "./mode.js";
import { arm, press, starting } from "./ui/loading.js";
import { setRoof } from "./world/epic.js";
import { $ } from "./util.js";
import { askNewer, showVersion } from "./version.js";
import { DEF, FREE, MASS, SP, devMode, novice, persist, profile, reach, save, saveNote, saves, setSave, spec } from "./progress.js";
import { SETTINGS, SLOTS } from "./save.js";
import { reachOf } from "./world/ids.js";
import { atHome, setFrame, toHome } from "./world/origin.js";
import { homeFrame, localFrame } from "./world/planet.js";
import { aimHere, fieldsAt, live, nearPlaces, rebuildField } from "./world/fields.js";
import { island, islandOf, rwElevAt, rwLocal } from "./world/islands.js";
import { CRATE, land, rotateKt } from "./world/jobs.js";
import { UP } from "./render/graphics.js";
import { statsOn } from "./ui/stats.js";
import { refreshLand } from "./world/airfield.js";
import { homeOf, landNear, safeHeight } from "./devmode.js";
import { appr, landingSense, rwyNum, setAppr, takeoffSense } from "./world/beacons.js";
import { planFlight, setWeather, wx } from "./world/weather.js";
import { clock, setClock } from "./world/daytime.js";
import { plane } from "./plane/model.js";
import { meetStart, meeting } from "./meet.js";
import { dressPlane } from "./plane/upgrades.js";
import { enterHangar, leaveHangar } from "./ui/hangar.js";
import { hub, resetPick, setHtab } from "./ui/hub.js";
import { openAtlas } from "./ui/atlas.js";
import { openFly, syncPicker } from "./ui/freefly.js";
import { endCrash, startCrash } from "./plane/wreck.js";
import { TIMES } from "./data/crash.js";
import { ac, chime, noiseBurst, startAudio } from "./audio.js";
import { hullReset } from "./flight/hull.js";
import { _dq, _f, _r, mis, setHotWarned, setWind, sideLimit, sinkLimit, st, wind, windOn, rideHeight } from "./flight/physics.js";
import { restRing } from "./ui/input.js";
import { autoReset } from "./ui/auto.js";
import { exploreReset, snapPose } from "./tick.js";
import { recReset, startReplay } from "./replay.js";
import { active, board, challengeCrash, run } from "./run.js";
import { carryOver, recordsReset } from "./recording.js";
import { unitOf } from "./net/peers.js";
import { showCard } from "./ui/challenges.js";
import { applyGfx } from "./render/quality.js";
import { camF, setCam } from "./render/cameras.js";
import { systemsReset } from "./flight/systems.js";
import { buzzGear } from "./ui/haptics.js";
import { openSettings } from "./ui/settings.js";
import { applyLayout } from "./ui/layout.js";
import { REWARDS } from "./data/missions.js";
import { LANDING } from "./data/pay.js";
import { BONUS } from "./data/bases.js";
const BONUS_SHARE = BONUS.share;
import { destinations, difficulty, payFor } from "./world/delivery.js";
import { quote } from "./ops.js";
import { SIGHTED, aim, bearing, compass, visit } from "./discovery.js";
import { landed } from "./finds.js";
import { bonus, ledger, move as moveBase, owns } from "./bases.js";
import { dropTrack, endTrack, live as liveTrack, startTrack, trackPoint } from "./tracks.js";

// ---------- game flow ----------
export let state = "menu";
export const panels = ["pLoad", "pMenu", "pHangar", "pCrash", "pPause", "pSettings", "pFly", "pChal", "pTogether"];
// (in flight, body.learn labels the touch controls until the second island is reached)
export function show(id) { panels.forEach(p => $(p).classList.toggle("on", p === id)); $("hud").classList.toggle("on", !id); if (!id) { restRing(); document.body.classList.toggle("learn", novice(1)); } }
// where the next leg goes: the job aboard, else the strip picked on the map, else the next island along the chain
// (in free flying: the nearest strip not landed on yet)
// (at a generated settlement with nothing picked: the nearest other one known, else the strip itself)
export const target = () => save.job ? islandOf(save.job.to) : save.dest ? islandOf(save.dest) : nextStop();
// (at a generated settlement: the nearest place to explore, else the nearest charted strip, else the nearest known)
// (worked out again only when what is known changes, and at most twice a second: the HUD asks every frame)
const NS = { at: null, key: "", t: -1e9, is: null };
function nextStop() {
    const at = islandOf(save.at);
    if (!at.gen && !FREE) return island(reach() + 1);
    let sum = 0;
    for (const k in save.places) sum += save.places[k];
    const now = performance.now(), key = `${Object.keys(save.places).length}.${sum}.${save.leads.length}.${save.visited.length}`;
    if (NS.at === at && NS.key === key && now - NS.t < 500) return NS.is;
    const d = destinations(save, at), e = FREE ? d.paid.find(p => !save.visited.includes(p.id) && !offChart(p.is.id)) || d.explore[0] || d.paid[0] : d.explore[0] || d.paid[0];
    Object.assign(NS, { at, key, t: now, is: e ? e.is : nearPlaces().find(p => p !== at) || at });
    return NS.is;
}
// the next leg in words, from (x, z), saying only what is known of the place (src/discovery.js aim()): a charted strip
// by name, distance and runway; an uncharted or rumoured one by its rough distance and direction, and what to do
export function legText(t, x, z, s = appr.s) {
    // (x, z) of the frame now; the places are in the home frame
    // (a generated place is worked out in the frame now: the home frame can't hold places far from home)
    let a = aim(save, t);
    if (t.gen) a = Object.assign({}, a, aimHere(t, a));
    else { const h = toHome(x, z) || { x, z }; x = h.x; z = h.z; }
    const d = Math.hypot(a.x - x, a.z - z) / 1000, dir = compass(bearing(x, z, a.x, a.z)), what = t.gen ? "settlement" : "island";
    if (a.known) return { known: true, name: t.name, text: `${t.name}, ${d.toFixed(1)} km away, runway ${rwyNum(live(t), s)}` };
    if (a.lv === SIGHTED) return { known: false, name: a.name, text: `an uncharted ${what} ${d.toFixed(1)} km ${dir}. Fly low over it to chart its strip, then land` };
    return { known: false, name: a.name, text: `a rumoured ${what} about ${Math.max(1, Math.round(d))} km ${dir}. Fly into the area on the map to sight it` };
}
// take-off and landing distances: where the wheels start rolling, leave the ground, touch down and stop
export const meas = { kind: "takeoff", from: null, lift: null, strip: null, td: null, past: null };
export const flight = { to: 0, toLen: 0 };
// (the islands' strips are in the home frame: far from home, in another frame, there are none under the aircraft; the
// generated world's near ones (world/fields.js) are in every frame). The place itself, not its live copy.
const under = is => { if (!is.rw) return false; const rw = live(is).rw, [a, c] = rwLocal(rw, st.pos.x, st.pos.z); return Math.abs(a) < rw.len / 2 + 6 && Math.abs(c) < rw.hw + 5; };
export function runwayUnder() { return (atHome() && land.find(under)) || nearPlaces().find(under) || null; }
export function pastThreshold(is) { const rw = live(is).rw, [a] = rwLocal(rw, st.pos.x, st.pos.z), dir = st.vel.x * rw.dx + st.vel.z * rw.dz >= 0 ? 1 : -1; return dir * a + rw.len / 2; }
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
    // the islands' strips are in the home frame: back into it from wherever the aircraft was (world/origin.js); a
    // generated settlement's strip in a frame of its own
    if (is.gen) setFrame(localFrame(is.u));
    else if (!atHome()) setFrame(homeFrame);
    // (free flying starts anywhere: the islands round it are built now)
    if (FREE) landNear(is.gen ? null : is, true);
    const rw = live(is).rw, t = live(target());
    // take off downhill on a sloped strip in light wind, otherwise into the wind when there is any,
    // otherwise towards the next island
    const s = takeoffSense(rw, t, t.wind);
    const fx = rw.dx * s, fz = rw.dz * s;
    st.pos.set(rw.x - fx * (rw.len / 2 - 25), 0, rw.z - fz * (rw.len / 2 - 25));
    st.pos.y = rwElevAt(rw, st.pos.x, st.pos.z) + rideHeight();
    setRoof(st.pos.x, st.pos.y, st.pos.z);   // (a strip in a cave stands on its floor)
    // sit level on the slope
    st.q.setFromAxisAngle(UP, Math.atan2(-fx, -fz)).multiply(_dq.setFromAxisAngle(_r.set(1, 0, 0), Math.atan((rw.slope || 0) * s)));
    st.vel.set(0, 0, 0); st.w.set(0, 0, 0);
    // the generated places round it known and built now, before the first frame: the wheels stand on its strip
    if (is.gen) fieldsAt(st.pos);
    prepareLeg(is);
    if (is.epic) arm();   // (a big island is waited for however one comes there; elsewhere a flight the player starts)
}
// everything but the plane's place for a leg from strip `is`: the wind and weather on the way to the target, a full
// tank, the load aboard, the controls, mission and measurement state, and the approach beacons
export function prepareLeg(is) {
    const rw = live(is).rw, t = live(target()), fc = planFlight(t);
    meetStart(is);
    setWind(t.wind);
    setWeather(fc.kind, fc.seed, rw, t.rw);
    freshAircraft();
    // the load aboard: its pay quoted from this strip (src/ops.js)
    if (save.job) quote(is);
    st.cargo = save.job ? save.job.crates * CRATE : 0;
    recReset();
    mis.t = 0;
    setAppr({ n: t.n, s: landingSense(t, rw.x, rw.z) });
    Object.assign(meas, { kind: "takeoff", from: null, lift: null, strip: null, td: null, past: null }); flight.to = 0; flight.toLen = 0;
    newLeg(rw.id);
}
// the aircraft standing, its tank full, its engine idling and every control at rest
export function freshAircraft() {
    st.vel.set(0, 0, 0); st.w.set(0, 0, 0); st.trim = 0; st.cht = Math.min(Math.max(st.cht, 80), 150); st.hot = 1; setHotWarned(false);
    st.thr = 0; st.rpm = 0; autoReset(); st.spoilPos = 0; st.feed = 1; st.gz = 1;
    st.fuel = SP.cap; st.ash = 0; st.airT = 0; st.tdT = 0; st.impact = 0; st.drift = 0; st.lastDrift = 0; st.lastHeavy = false; st.parked = true; st.wheels = 3; jolt.a = 0; meterT = 0;
    st.dug = st.inWater = false; st.wade = st.flood = st.floatT = st.wetT = 0; st.engineOut = false; st.spun = st.furl = st.shut = 0; st.law = 0; st.appr = 0; st.warn = false; st.was = st.fall = st.sinks = 0;
}
// a new flight from strip id: the view and the systems with the aircraft where it is now, and the flight log
function newLeg(id) {
    camF.copy(_f.set(0, 0, -1).applyQuaternion(st.q));
    systemsReset(); hullReset();
    plane.visible = true; endCrash();
    snapPose();
    // the flight log: a flight that flew and didn't land or crash was given up; this leg starts a new one
    if (endTrack(save, "abandoned")) persist();
    recordsReset(); carryOver();
    startTrack(id, { ac: save.plane, wx: wx.kind, hr: clock, job: save.job ? "cargo" : null });
    exploreReset();
}
export function play() {
    startAudio();
    refreshLand();
    spawnOn(islandOf(save.at));
    dressPlane();
    state = "fly"; show(null); arm();
    const L = legText(target(), st.pos.x, st.pos.z);
    if (novice(1)) flash("Take off", `Push the throttle all the way up. Pull back gently at about ${rotateKt(MASS)} knots.`, 8);
    else if (save.job) flash(islandOf(save.at).name, `Deliver ${st.cargo} kg of cargo to ${L.text}.${L.known && save.beams !== false ? " Follow the gold beams." : ""}`, 5);
    else if (FREE && meeting()) flash(islandOf(save.at).name, `${meeting().say} ${meeting().more}`, 8);
    else if (FREE) flash(islandOf(save.at).name, `Go where you like. The arrow points to ${L.text}.`, 5);
    else flash(islandOf(save.at).name, `Next stop: ${L.text}.${L.known && save.beams !== false ? " Follow the gold beams." : ""}`, 5);
}
export const dist2 = is => { const rw = live(is).rw; return Math.hypot(rw.x - st.pos.x, rw.z - st.pos.z); };
export function crash(why, txt) {
    if (state !== "fly") return;
    state = "crashed";
    plane.visible = false; $("hud").classList.remove("on");
    startCrash(st, why);
    // (a challenge's own card, with what the run was worth: src/run.js)
    if (challengeCrash(why)) { setTimeout(() => { if (state === "crashed") showCard(); }, TIMES.card * 1000); return; }
    trackPoint(st.pos.x, st.pos.y, st.pos.z, st.t, st.wheels === 0, true);
    if (endTrack(save, "crashed")) persist();
    if (/gear|Hard landing/i.test(why)) buzzGear();
    $("crashWhy").textContent = why;
    $("crashTxt").textContent = txt + ` You'll restart at ${islandOf(save.at).name} with a full tank.`;
    setTimeout(() => { if (state === "crashed") show("pCrash"); }, TIMES.card * 1000);
}
export let arrival = { lines: [], notes: [], ld: null, to: 0, toLen: 0, at: null, found: [], leads: [] };
export function arrive(is) {
    if (FREE) return arriveFree(is);
    // first: a main island beyond the farthest one reached; an easy island's strip pays the first time only
    const id = is.rw.id, known = save.visited.includes(id), first = !is.easy && !is.gen && !is.epic && is.n > reach(), lines = [];
    const R = REWARDS;
    // discovery (src/discovery.js): the strip is visited, and its locals give leads to unknown places nearby; the
    // flight goes into the log with what it found
    const found = liveTrack ? liveTrack.found.slice() : [], disc = visit(save, id);
    // a hidden strip is a find in itself (src/finds.js)
    const find = landed(save, id);
    trackPoint(st.pos.x, st.pos.y, st.pos.z, st.t, false, true);
    endTrack(save, "landed", id);
    if (save.dest === id) save.dest = null;
    if (find) { lines.push([`Found: ${find.f.name}`, find.f.coins]); if (find.all) lines.push([`Every secret of ${find.isle.main.name}`, find.isle.D.complete.coins]); save.coins -= find.coins; }
    if (is.epic && !known && !is.hidden) lines.push([is.sub ? `First landing at ${is.name}` : `First landing on ${is.name}`, is.sub ? R.epicStrip : R.epicIsland]);
    if ((is.easy || is.gen) && !known) lines.push(["New airstrip", R.newStrip]);
    const ld = meas.kind === "landing" && meas.strip === is ? { past: Math.max(0, Math.round(meas.past)), roll: Math.round(Math.hypot(st.pos.x - meas.td.x, st.pos.z - meas.td.z)), len: Math.round(is.rw.len), sink: st.lastSink } : null;
    if (ld) ld.used = ld.past + ld.roll;
    if (first) {
        lines.push(["New island", R.newIsland.base + R.newIsland.perIsland * is.n]);
        if (gentleTouch(st.lastSink, st.lastDrift)) lines.push(["Butter-smooth landing", R.butter]);
        else if (!firmTouch(st.lastSink, st.lastDrift)) lines.push(["Smooth landing", R.smooth]);
    }
    // the load, if this is where it goes (src/data/pay.js): the pay quoted at the take-off, its parts on the receipt,
    // and the landing's bonus or deduction on top
    const job = save.job, P = LANDING;
    if (job && job.to === id) {
        const from = islandOf(job.from || save.at), q = payFor(from, is, job.crates), pay = Number.isFinite(job.pay) ? job.pay : q.total, D = difficulty(is);
        // the breakdown: the trip (its base and distance) and the load, then what the strip's difficulty adds (taking
        // the rounding, so the lines add up to the pay)
        const dist = Math.round(q.base + q.dist), load = Math.round(q.load);
        lines.push([`Delivery to ${is.name}, ${q.km.toFixed(1)} km`, dist]);
        lines.push([`Load: ${q.kg} kg`, load]);
        lines.push([`Difficulty ${D.level} of 5, ${D.name.toLowerCase()}: ×${D.mult}`, pay - dist - load]);
        if (st.lastHeavy) lines.push(["Heavy landing: half the crates broke", -Math.round(pay * P.heavy)]);
        else if (firmTouch(st.lastSink, st.lastDrift)) lines.push([st.lastDrift >= DRIFT_OK && st.lastSink < 1.6 ? "Sideways touchdown: some crates broke" : "Firm touchdown: some crates broke", -Math.round(pay * P.firm)]);
        else if (gentleTouch(st.lastSink, st.lastDrift)) lines.push(["Gentle touchdown", Math.round(pay * P.gentle)]);
        if (ld && st.lastDrift < 0.5 && Math.abs(windOn(live(is).rw, landingSense(live(is), st.pos.x, st.pos.z)).cross) > P.crosswindFrom) lines.push(["Clean crosswind landing", Math.round(pay * P.crosswind)]);
        if (ld && ld.used <= ld.len * 0.5) lines.push(["Short-field landing", Math.round(pay * P.shortField)]);
        // your airstrips (src/bases.js): the bonus if this delivery starts or ends at one, and what they all bring and
        // cost a delivery, netted into one line
        const b = bonus(save, job.from || save.at, id, pay);
        if (b) lines.push([`Your strip at ${owns(save, id) ? is.name : from.name}: +${Math.round(BONUS_SHARE * 100)}%`, b]);
        const L = ledger(save);
        if (L.rows.length) lines.push([`Your strips (${L.rows.length})`, L.net]);
        save.job = null; save.trips++;
    }
    // the gear mended free at a strip of your own
    const notes = [];
    if (find) notes.push(find.f.text, ...(find.all ? [find.isle.D.complete.text] : []));
    if (ld && st.lastHeavy && owns(save, id)) notes.push("Your mechanic mended the gear after the heavy landing: free at your own strip.");
    else if (ld && st.lastHeavy) lines.push(["Gear repairs after the heavy landing", -R.repairs]);
    lines.forEach(l => save.coins += l[1]);
    save.coins = Math.max(0, save.coins);
    if (ld && (!save.best.ld || ld.roll < save.best.ld)) { ld.best = true; save.best.ld = ld.roll; }
    chime(lines.length ? [523, 659, 784, 1047] : [523, 784]);
    save.at = id;
    setClock(clock + (0.75));   // unloading, refuelling and a coffee
    save.clock = setClock(clock % 24);
    persist();
    refreshLand();
    arrival = { lines, notes, ld, to: flight.to, toLen: flight.toLen, at: id, found, leads: disc.leads };
    openHub(is, "log");
}
// free flying: the landing goes into the log with what it found, the strip becomes the one to start from, and the card
// (ui/freefly.js) opens over the view. Nothing is paid, no time passes, and the tank is full again.
function arriveFree(is) {
    const id = is.rw.id, known = save.visited.includes(id), found = liveTrack ? liveTrack.found.slice() : [], heard = new Set(save.leads.map(l => l.id));
    visit(save, id);
    const find = landed(save, id), leads = save.leads.map(l => l.id).filter(l => !heard.has(l));
    trackPoint(st.pos.x, st.pos.y, st.pos.z, st.t, false, true);
    endTrack(save, "landed", id);
    if (save.dest === id) save.dest = null;
    const ld = meas.kind === "landing" && meas.strip === is ? { past: Math.max(0, Math.round(meas.past)), roll: Math.round(Math.hypot(st.pos.x - meas.td.x, st.pos.z - meas.td.z)), len: Math.round(is.rw.len), sink: st.lastSink, word: touchWord(st.lastSink, st.lastDrift).replace(/([a-z])$/, "$1.") } : null;
    if (ld) { ld.used = ld.past + ld.roll; if (!save.best.ld || ld.roll < save.best.ld) { ld.best = !!save.best.ld; save.best.ld = ld.roll; } }
    const notes = find ? [`Found: ${find.f.name}. ${find.f.text}`, ...(find.all ? [find.isle.D.complete.text] : [])] : [];
    chime(find || !known ? [523, 659, 784, 1047] : [523, 784]);
    save.at = id; save.trips++; save.clock = clock;
    persist();
    refreshLand();
    st.fuel = SP.cap;
    arrival = { lines: [], notes, ld, to: flight.to, toLen: flight.toLen, at: id, found, leads, first: !known };
    state = "paused";
    openFly("landed");
}
// from that card back into the aircraft where it stopped, held by its brakes
export function taxiOn() {
    const is = islandOf(save.at);
    if (runwayUnder() !== is) spawnOn(is); else prepareLeg(is);
    state = "fly"; show(null);
    flash(`Parked at ${is.name}`, "Add a little power to taxi; close the throttle and brake to stop.", 4);
}
// ---------- the ground operations hub (ui/hub.js) ----------
// Open the hub on the strip the plane stands on: after a landing (arrive, which pays first), or again from the pause
// menu while parked. Either way the tank is filled; nothing is paid twice.
export function openHub(is, tab) {
    if (FREE) { save.at = is.rw.id; persist(); state = "paused"; return openFly("landed"); }
    save.at = is.rw.id; persist();
    st.fuel = SP.cap;
    state = "hangar";
    resetPick(); setHtab(tab);
    enterHangar();
    hub(is);
}
// The ferry (ui/hub.js): from Home Key to the mainland's gateway strip and back, with the aircraft. Fast travel: it
// sights and charts nothing on the way, and the load aboard stays aboard; the strip it lands on counts as visited.
export function ferry(to) {
    const is = islandOf(to);
    if (!is || is.rw.id !== to) return;
    endTrack(save, "abandoned");
    visit(save, to);
    if (save.dest === to) save.dest = null;
    save.at = to;
    save.clock = setClock((clock + 3) % 24);
    persist();
    refreshLand();
    flash(`Ferried to ${is.name}`, is.gen ? `The mail plane set you down at ${is.name}. Pick a destination nearby: the settlements' strips are short hops apart.` : "Back home in the archipelago.", 5);
    openHub(is, "missions");
}
// whether the plane is parked on a strip, so the hub may open: on its wheels, stopped, engine near idle (the wheels
// settle on and off their springs at rest, so one off the ground for a step still counts)
export const parkedOn = () => st.wheels >= 2 && st.airT === 0 && st.vel.length() < 1 && st.thr < 0.35 ? runwayUnder() || null : null;
export function departHub(is) {
    leaveHangar();
    // (the destination picked in the hub may be an island not built yet)
    refreshLand();
    spawnOn(is); state = "fly"; show(null); arm();
    const tt = target();
    const L = legText(tt, st.pos.x, st.pos.z);
    flash("Cleared for take-off", L.known ? `${save.job ? `${st.cargo} kg of cargo for ${tt.name}` : `Heading for ${tt.name}`}: land on runway ${rwyNum(tt, appr.s)}.${save.beams !== false ? " Follow the gold beams." : ""}` : `${save.job ? `${st.cargo} kg aboard. ` : ""}Heading for ${L.text}.`, 4);
}
// back to the plane where it stopped, held by its brakes, without taking off; the hub opens again from the pause menu
export function parkFromHub(is) {
    leaveHangar();
    // (after a ferry or a reposition the aircraft is put on the strip it was moved to, in that strip's frame)
    if (runwayUnder() !== is) spawnOn(is); else prepareLeg(is);
    state = "fly"; show(null);
    flash(`Parked at ${is.name}`, `It stays put until you add power${save.job ? `, ${st.cargo} kg aboard for ${legText(target(), st.pos.x, st.pos.z).name}` : ""}. Taxi to the runway and take off when ready, or pause for ground operations.`, 5);
}
// Reposition (fast travel, src/bases.js): from strip `is`, where the aircraft is parked with the hub open, to another
// strip you own. It costs coins and game time, and is a move on paper: no landing, no discovery, nothing delivered,
// no flight in the log (the repositions are logged apart) and no income. Like the ferry, the hub opens at the other
// strip; the aircraft is put there (in its frame) when it leaves the hub. Returns the move's record, or null.
export function reposition(is, to) {
    const rec = moveBase(save, is, to, state === "hangar", clock);
    if (!rec) return null;
    endTrack(save, "abandoned");
    save.clock = setClock((clock + rec.h) % 24);
    persist();
    refreshLand();
    const t = islandOf(to);
    flash(`Repositioned to ${t.name}`, `${rec.km.toFixed(rec.km < 10 ? 1 : 0)} km on paper for ${rec.cost} coins. The aircraft is waiting on the apron.`, 5);
    openHub(t, "services");
    return rec;
}
// an owned strip's upgrades changed: its buildings and lights built again (a generated one; an island's has them all)
export function rebuildBase(id) { rebuildField(id); }
export function restUntilMorning(is) { save.clock = setClock(6.2); persist(); hub(is); }
// ---------- teleport: developer mode ----------
// Out of the hub or the pause menu and straight to somewhere else, from the map (ui/atlas.js) or the world map
// (ui/geomap.js). Nothing is found, paid or visited by it, and the last airstrip stays the one to go back to; what the
// flight then passes and lands on counts as on any flight.
// onto strip `is`, parked
export function teleportStrip(is) {
    if (!devMode() || !is || !is.rw) return false;
    recordsReset();
    if (state === "hangar") leaveHangar();
    landNear(is.gen ? null : is, true);
    spawnOn(is);
    state = "fly"; show(null);
    flash(`Teleported to ${is.name}`, "Parked. Add power to roll.", 4);
    return true;
}
// into the air over unit vector u of the planet, flying level the way the aircraft was pointing
export function teleportAir(u) {
    if (!devMode() || !u || !u.every(Number.isFinite)) return false;
    if (state === "hangar") leaveHangar();
    _f.set(0, 0, -1).applyQuaternion(st.q);
    const y = startInAir(u, Math.atan2(_f.x, -_f.z));
    flash("Teleported", `${Math.round(y * 3.28 / 100) * 100} ft up, flying level.`, 4);
    return true;
}
// flying level over unit vector u on heading hd (radians, east of north), at height alt or at a safe one; returns it
function startInAir(u, hd, alt = null) {
    const h = homeOf(u), F = h ? homeFrame : localFrame(u), x = h ? h.x : 0, z = h ? h.z : 0, v = 50;
    const y = alt ?? safeHeight(F, x, z);
    if (F !== homeFrame || !atHome()) setFrame(F);
    st.pos.set(x, y, z);
    landNear(h, true);
    if (!h) fieldsAt(st.pos);
    freshAircraft();
    st.q.setFromAxisAngle(UP, -hd); st.vel.set(Math.sin(hd) * v, 0, -Math.cos(hd) * v);
    st.thr = st.rpm = 0.7; st.ias = st.was = v; st.law = 1; st.airT = 10; st.wheels = 0; st.parked = false; autoReset(true);
    st.cargo = save.job ? save.job.crates * CRATE : 0;
    // the same weather, its clouds and showers round the aircraft
    setWeather(wx.kind, 1 + Math.floor(Math.random() * 1e6));
    recReset(); mis.t = 0;
    const t = live(target());
    setAppr({ n: t.n, s: landingSense(t, x, z) });
    Object.assign(meas, { kind: "air", from: null, lift: null, strip: null, td: null, past: null }); flight.to = 0; flight.toLen = 0;
    newLeg(save.at);
    state = "fly"; show(null);
    return y;
}
// Flying together (net/ui.js): into the air a little behind another player and to the side, going the same way.
// there: their last place as it came (lat, lon, alt, q). Not from a challenge; the records start afresh.
export function startBeside(there, name) {
    if (active()) return false;
    recordsReset();
    if (state === "hangar") leaveHangar();
    const q = there.q, hd = Math.atan2(-2 * (q[0] * q[2] + q[3] * q[1]), 1 - 2 * (q[0] * q[0] + q[1] * q[1]));
    const u = unitOf(there.lat, there.lon), L = localFrame(u), p = L.toUnit(-45 * Math.sin(hd) + 35 * Math.cos(hd), 45 * Math.cos(hd) + 35 * Math.sin(hd));
    // (well clear of the ground under them, should they be standing on it or low over it)
    const h = homeOf(p), F = h ? homeFrame : localFrame(p);
    startInAir(p, hd, Math.max(there.alt + 3, safeHeight(F, h ? h.x : 0, h ? h.z : 0)));
    flash(`Beside ${name}`, "Flying level. They are just ahead.", 4);
    return true;
}
export let msgT = 0;
export function flash(title, text, secs = 3) { $("msg").innerHTML = `<b></b><span></span>`; $("msg").firstChild.textContent = title; $("msg").lastChild.textContent = text || ""; $("msg").style.opacity = 1; msgT = secs; }
// the pause menu offers the ground operations hub while the plane is parked on a strip
export function pauseGame() { if (state !== "fly") return; state = "paused"; if (active()) return showCard("paused"); askNewer(); $("bHub").style.display = !FREE && parkedOn() ? "" : "none"; show("pPause"); }
export function resumeGame() { if (state !== "paused" || run.over) return; if ($("pFly").classList.contains("on") && $("flyBack").hidden) return taxiOn(); state = "fly"; show(null); }
$("bResume").onclick = resumeGame;
// the map in flight (the pause menu's Map, or M): read only, with the flight so far; closing it leaves the game paused
export function openFlightMap() {
    if (active()) return;
    if (state === "fly") pauseGame();
    if (state !== "paused") return;
    // (free flying: the map can also say where to be guided, or start somewhere else)
    openAtlas(FREE ? { mode: "flight", target, wind, onDest: guideTo, onClearDest: () => guideTo(null), onStart: id => starting({ is: islandOf(id) }, () => { save.at = id; if (islandOf(id).gen) visit(save, id); persist(); play(); }) } : { mode: "flight", target, wind });
}
// free flying, in the air: strip `id` is the one to be guided to from now on (null: the nearest not landed on yet). The
// wind stays the one the flight is in, and the approach beacons turn to it.
function guideTo(id) {
    save.dest = id; NS.at = null;
    persist(); refreshLand();
    const t = live(target());
    t.wind = { from: wind.from, spd: wind.spd };
    setAppr({ n: t.n, s: landingSense(t, st.pos.x, st.pos.z) });
}
$("bMap").onclick = openFlightMap;
$("bHub").onclick = () => { const on = parkedOn(); if (on && state === "paused") openHub(on, "missions"); };
$("bReplayCrash").onclick = () => startReplay("crash");
const here = () => ({ is: islandOf(save.at) });
press($("bRespawn"), () => { spawnOn(islandOf(save.at)); state = "fly"; show(null); arm(); }, here);
press($("bRetry"), () => { spawnOn(islandOf(save.at)); state = "fly"; show(null); arm(); flash(islandOf(save.at).name, "Full tank. Have another go.", 3); });
press($("bPlay"), play, here);
$("bFull").onclick = () => {
    const el = document.documentElement, req = el.requestFullscreen || el.webkitRequestFullscreen;
    if (!req) { $("bFull").textContent = "Not available here"; return; }
    Promise.resolve(req.call(el)).then(() => screen.orientation && screen.orientation.lock && screen.orientation.lock("landscape").catch(() => {})).catch(() => { $("bFull").textContent = "Not available here"; });
};
// installed as an app it already runs full screen
if (matchMedia("(display-mode: fullscreen)").matches) $("bFull").style.display = "none";
// the service worker makes the game installable and playable offline; it is absent in a sandboxed preview
showVersion();
try { if ("serviceWorker" in navigator && window.isSecureContext) navigator.serviceWorker.register("sw.js").catch(() => {}); } catch (e) {}
// the settings themselves are on the settings screen (ui/settings.js); this keeps the rest of the page in step
export function syncToggles() {
    for (const id of ["bSet1", "bSet2"]) $(id).textContent = `Settings · ${profile().name}`;
    document.body.classList.toggle("swap", save.hand === "left");
    document.body.classList.toggle("manual", !profile().autoTrim);
    applyLayout();
    restRing();
    if (FREE) { $("progress").textContent = devMode() ? "Developer mode: the whole map" : ""; $("bPlay").textContent = "Fly"; return syncPicker(); }
    $("progress").textContent = [reach() ? `${reach() + 1} islands reached · ${save.coins} coins` : "", devMode() ? "developer mode: upgrades free, whole map" : ""].filter(Boolean).join(" · ");
    $("bPlay").textContent = reach() ? "Continue" : "Fly";
}
$("bSet1").onclick = () => openSettings("pMenu");
$("bSet2").onclick = () => openSettings("pPause");
const RESET = FREE ? "Start afresh" : "Reset progress";
$("bReset").textContent = RESET;
let resetArm = false;
$("bReset").onclick = () => {
    if (!resetArm) { resetArm = true; $("bReset").textContent = FREE ? "Tap again to forget every place you found" : "Tap again to erase everything"; return; }
    const keep = Object.fromEntries(SETTINGS.filter(k => save[k] !== undefined).map(k => [k, save[k]]));
    dropTrack();
    setSave(Object.assign(JSON.parse(JSON.stringify(DEF)), keep)); setClock(save.clock); persist(); spec(); dressPlane();
    resetArm = false; $("bReset").textContent = RESET;
    refreshLand(); spawnOn(island(0)); state = "fly"; show(null);
};
syncToggles();

// ---------- save slots, export and import ----------
// The menu's three slots: picking one loads its game (and its island) behind the menu; Export saves the slot in use
// as a file, Import loads a file into it (asking first if the slot has a game in it).
const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
// (free flying says what each slot has found)
const freeWords = s => `${plural(s.visited || s.islands, "place")} visited${s.finds ? `, ${plural(s.finds, "secret")}` : ""}`;
const slotText = n => { const s = saves.summary(n); if (FREE) return `${n + 1} · ${s ? freeWords(s) : "new"}`; return `${n + 1} · ${s ? `${s.islands} island${s.islands > 1 ? "s" : ""} · ${s.coins} coins` : "new game"}`; };
let importing = null;
function syncSlots(note = saveNote) {
    for (let n = 0; n < SLOTS; n++) { $("bSlot" + n).textContent = slotText(n); $("bSlot" + n).classList.toggle("sel", n === saves.slot); }
    importing = null; $("bImport").textContent = "Import";
    $("saveNote").textContent = note;
}
// a different game from now on: the same steps as starting the page, then back to the menu's view of it
function loadGame(s, note) {
    dropTrack();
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
    a.href = URL.createObjectURL(new Blob([exportAll()], { type: "application/json" }));
    a.download = `farwing-slot${saves.slot + 1}-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    syncSlots(`Slot ${saves.slot + 1} saved as ${a.download}.`);
};
// (the scoreboard goes with the file, and a file's is added to this device's: src/board.js)
const exportAll = () => JSON.stringify({ ...JSON.parse(saves.exportText(save)), board: board.dump() }, null, 1);
// the slot's old game stays behind as its backup until the next save, so one mistaken import can still be undone by hand
let importBoard = null;
const doImport = s => { board.merge(importBoard); saves.adopt(s); loadGame(saves.load().save, `Imported into slot ${saves.slot + 1}.`); };
$("bImport").onclick = () => {
    if (importing) return doImport(importing);
    $("fImport").value = ""; $("fImport").click();
};
$("fImport").onchange = async () => {
    const f = $("fImport").files[0];
    if (!f) return;
    let s;
    try { const text = await f.text(); s = saves.importText(text); importBoard = JSON.parse(text).board || null; } catch (e) { return syncSlots(e.message); }
    const cur = saves.summary(saves.slot);
    if (!cur) return doImport(s);
    if (FREE) syncSlots(`The file has ${freeWords({ visited: s.visited.length, finds: s.finds.length })}; slot ${saves.slot + 1} has ${freeWords(cur)}. Tap Import again to replace it.`);
    else syncSlots(`The file has ${reachOf(s.visited) + 1} islands and ${s.coins} coins; slot ${saves.slot + 1} has ${cur.islands} and ${cur.coins}. Tap Import again to replace it.`);
    importing = s; $("bImport").textContent = `Replace slot ${saves.slot + 1}`;
};
syncSlots();
// back to the menu, to change slots: the flight is given up (Continue starts again from the last airstrip, as Back
// to last airstrip does), and the engine falls silent until then
$("bMenu").onclick = () => { endTrack(save, "abandoned"); persist(); if (ac) ac.suspend(); state = "menu"; show("pMenu"); syncToggles(); syncSlots(""); };

// other modules can read these, but only this one can assign them: they go through these setters
export function setMeterT(v) { meterT = v; }
export function setState(v) { state = v; }
export function setMsgT(v) { msgT = v; }
