import { fireAir, isLava } from "./world/fire.js";
import { Q, V3, clamp, noise } from "./util.js";
import { FREE, MASS, SP, novice, persist, profile, save } from "./progress.js";
import { ENGINES, systemsTick } from "./flight/systems.js";
import { buzzGear, buzzLeaves, buzzTouchdown } from "./ui/haptics.js";
import { TYPE_NAMES, byId, rwLocal } from "./world/islands.js";
import { SURF, approachKt, land } from "./world/jobs.js";
import { appr, landingSense, rwyNum, slopeRules, stripText } from "./world/beacons.js";
import { visKm, wx } from "./world/weather.js";
import { airAt, risingAt, applySky, clock, isNight, setClock } from "./world/daytime.js";
import { CHARTED, SIGHTED, bearing, compass, followClue, level, newSurvey, survey } from "./discovery.js";
import { trackFound, trackPoint } from "./tracks.js";
import { atHome, toHome } from "./world/origin.js";
import { live } from "./world/fields.js";
import { CADENCE, CHART } from "./data/discovery.js";
import { chime, noiseBurst } from "./audio.js";
import { look } from "./finds.js";
import { EL } from "./world/epicland.js";
import { seenOn } from "./life/creatures.js";
import { REEFVIEW } from "./life/reefview.js";
import { epicAt, epicSolid, epicWater, setRoof } from "./world/epic.js";
import { sightHit } from "./world/sights.js";
import { SL } from "./world/sightland.js";
import { syncSea } from "./world/seastate.js";
import { WATER } from "./data/shallows.js";
import { WETS } from "./flight/ditch.js";
import { engineHeat, heard, missionTick, physics, sideLimit, sinkLimit, st, wind, windOn, windV } from "./flight/physics.js";
import { controlStep, ctl, readControls } from "./ui/input.js";
import { setCue } from "./ui/hud.js";
import { auto } from "./ui/auto.js";
import { PAD_MAP, PAD_NAMES, pad } from "./ui/gamepad.js";
import { DRIFT_OK, arrive, crash, dist2, flash, jolt, meas, msgT, pastThreshold, runwayUnder, setMeterT, state, target, tookOff, touchWord } from "./game.js";
import { seaLifeAt } from "./life/opensea.js";
import { active, challengeStep, run } from "./run.js";
import { recordStep, recorder } from "./recording.js";
import { NEAR, craftPoints, hitter, solidName, solidsNear } from "./solids.js";

// ---------- per-frame game logic ----------
// what the flight model says from within its steps (flight/physics.js heard), carried out at once
Object.assign(heard, { crash, flash });
export let hinted = -1, offMsgT = 0;
let starveWarned = false, sailTold = false;
// the crosswind on the approach, as a sentence: only when it is strong enough to matter
function crossText(t) {
    const xw = windOn(t.rw, appr.s).cross, xk = Math.round(Math.abs(xw) * 1.944);
    if (wind.spd <= 2.5 || xk < 4) return "";
    return ` Crosswind ${xk} kt from the ${xw > 0 ? "right" : "left"}: point the nose a little ${xw > 0 ? "right" : "left"} of the runway to track straight${profile().decrab ? "; it straightens itself just before touchdown" : ", then straighten it with the rudder just before touchdown"}.`;
}
// the approach, as a line of short cues on the HUD (ui/hud.js): the runway, the wind, the strip, a shower near it, the
// speed. Through the first flights a message adds how to fly it.
function approachCue(t) {
    t = live(t);
    const W = windOn(t.rw, appr.s), xk = Math.round(Math.abs(W.cross) * 1.944), kt = Math.round(wind.spd * 1.944), shower = wx.cells.some(c => Math.hypot(c.x - t.rw.x, c.z - t.rw.z) < c.R + 1500);
    const from = String(Math.round(((wind.from * 180 / Math.PI) % 360 + 360) % 360)).padStart(3, "0");
    const cues = [`<b>RWY ${rwyNum(t, appr.s)}</b>`,
        `<span><svg viewBox="0 0 12 12" aria-hidden="true"><path d="M1 4h7a2 2 0 1 0-2-2M1 8h9a2 2 0 1 1-2 2"/></svg>${wind.spd <= 2.5 ? "calm" : slopeRules(t.rw, wind) || Math.abs(W.cross) > W.head ? `${from}° ${kt} kt` : `into wind ${kt} kt`}</span>`];
    if (wind.spd > 2.5 && xk >= 4) cues.push(`<span class="w">crosswind ${xk} kt ${W.cross > 0 ? "R" : "L"}</span>`);
    const strip = stripText(t.rw, appr.s, true);
    if (strip) cues.push(`<span>${strip}</span>`);
    if (shower) cues.push(`<span class="w">shower near the field</span>`);
    cues.push(`<span>fly ${approachKt(MASS + st.cargo)} kt</span>`);
    setCue(cues.join(" "), t);
    if (novice(2)) final = { n: t.n, text: `Follow the flashing lights. Two red, two white lights: on the glide path.${crossText(t)}` };
}
export const windText = w => `from ${String(Math.round(((w.from * 180 / Math.PI) % 360 + 360) % 360)).padStart(3, "0")}° at ${Math.round(w.spd * 1.944)} kt`;
// The physics runs in fixed steps of STEP whatever the frame rate, so a flight comes out the same on a 60 Hz phone,
// a 144 Hz monitor and a stuttering laptop. The part of a frame too short for a whole step waits for the next frame
// (stepAcc, in steps). The plane is drawn between its last two steps (drawnPose), a constant 4 ms behind, so it moves
// smoothly although the steps don't line up with the frames. (At 30, 60 or 120 fps every frame is a whole number of
// steps, and the steps are exactly what they were when each frame was cut into equal sub-steps.)
export const STEP = 1 / 240;
export let stepAcc = 0;
const prev = { pos: new V3(), q: new Q() }, drawn = { pos: new V3(), q: new Q() };
// after a teleport (a respawn, a test putting the plane somewhere): draw it where it is, not on the way there
export function snapPose() { prev.pos.copy(st.pos); prev.q.copy(st.q); stepAcc = 0; }
// a new flat frame (main.js reanchor): the last step's pose carried over, mp mapping a point, turn the turn about up
export function remapPose(mp, turn) { mp(prev.pos); prev.q.premultiply(turn); }
// Exploring (src/discovery.js) and the flight log (src/tracks.js) look round every CADENCE s of flight: a count of
// physics steps, so the same flight sights, charts and records the same at any frame rate. A survey pass in progress
// and the count start again with every leg.
const EXPLORE_STEPS = Math.round(CADENCE / STEP);
let exploreN = 0, surveying = newSurvey();
export function exploreReset() { exploreN = 0; surveying = newSurvey(); lookFrom = null; runs = {}; chartedTill = -1; final = null; }
// charting the strip you are heading for also starts the approach: the "Charted" message has its CHARTED_SECS (until
// flight time chartedTill), and the approach's (final: for target n) waits until then
const CHARTED_SECS = 5;
let chartedTill = -1, final = null;
// where the aircraft was at the last look for hidden things (src/finds.js)
let lookFrom = null, runs = {};
const seenHere = p => { const e = epicAt(p.x, p.z), seen = e ? seenOn(EL.views.get(e.key)) : null, reef = e && e.key === REEFVIEW.key ? REEFVIEW.met : null; return reef ? new Set([...(seen || []), ...reef]) : seen; };
// the aircraft in the home frame, where the places, the tracks and the map are (world/origin.js); null too far round
const homeP = new V3();
function homePos() { const h = toHome(st.pos.x, st.pos.z); return h && homeP.set(h.x, st.pos.y, h.z); }
function explore() {
    const hp = homePos();
    if (!hp) return;
    trackPoint(hp.x, hp.y, hp.z, st.t, st.wheels === 0 && !st.inWater);
    // the authored islands' hidden things, along the way flown since the last look
    const here = { x: hp.x, y: hp.y, z: hp.z }, hidden = lookFrom ? look(save, lookFrom, here, { night: isNight(), seen: seenHere(here), clock, runs, t: st.t }) : [];
    lookFrom = here;
    for (const h of hidden) if (h.all) followClue(save, h.isle.key);
    if (hidden.length) { persist(); foundMsg(hidden[hidden.length - 1]); }
    const found = survey(save, surveying, hp, { visKm: visKm(wx.vis), night: isNight() }, CADENCE);
    if (!found.length) return;
    persist();
    found.forEach(f => trackFound(f.id));
    // say the most telling find: a place charted, else one sighted
    const f = found.find(e => e.lv === CHARTED) || found[0], pl = byId(f.id), kind = pl.gen ? (pl.tierName || "settlement").toLowerCase() : pl.rw ? (pl.easy ? "small island" : "island") : "islet";
    const dir = compass(bearing(hp.x, hp.z, pl.x, pl.z)), km = (Math.hypot(pl.x - hp.x, pl.z - hp.z) / 1000).toFixed(1);
    // a sighting waits its turn: not over another message, nor on the ground before the take-off
    if (f.lv === SIGHTED) { if (st.airT > 2 && msgT < 1) flash(`${kind[0].toUpperCase() + kind.slice(1)} sighted`, `${km} km ${dir}.${pl.rw ? ` Fly within ${(CHART.near / 1000).toFixed(1)} km of its coast below ${Math.round(CHART.maxAlt * 3.28 / 100) * 100} ft to chart it.` : ""} It is on your map now.`, 4); }
    else if (pl.rw) { const rw = pl.rw, s = landingSense(pl, hp.x, hp.z); flash(`Charted: ${pl.name}`, `${pl.gen ? pl.tierName : TYPE_NAMES[pl.type] ? TYPE_NAMES[pl.type] + " island" : pl.easy ? "Practice strip" : "Island"}, ${Math.round(rw.len)} m ${(SURF[rw.surf] || SURF.paved).name}${rw.slope ? `, ${Math.abs(rw.slope * 100).toFixed(1)}% slope` : ""}, runway ${rwyNum(pl, s)}/${rwyNum(pl, -s)}. On your map now.`, CHARTED_SECS); chartedTill = st.t + CHARTED_SECS; }
    else flash("Islet charted", "No airstrip on it. On your map now.", 3);
}
// a hidden thing found (src/finds.js record): its name, its line and what it paid
export function foundMsg(r) { chime(r.all ? [523, 659, 784, 1047, 1319] : [659, 784, 1047]); const paid = n => FREE ? "" : ` +${n} coins.`; flash(`Found: ${r.f.name}`, `${r.f.text}${paid(r.f.coins)}${r.all ? ` ${r.isle.D.complete.text}${paid(r.isle.D.complete.coins)}` : ""}`, r.all ? 12 : 8); }
// where to draw the plane this frame: between the last two steps in flight (and frozen there while paused),
// exactly where it is otherwise; more than 30 m from one step to the next can only be a teleport
export function drawnPose(live) {
    if (!live || prev.pos.distanceToSquared(st.pos) > 900) { drawn.pos.copy(st.pos); drawn.q.copy(st.q); return drawn; }
    drawn.pos.lerpVectors(prev.pos, st.pos, stepAcc);
    drawn.q.slerpQuaternions(prev.q, st.q, stepAcc);
    return drawn;
}
// One fixed step of the flight. Everything that changes how the plane flies runs here, at exactly STEP whatever the
// frame rate: the control surfaces following the pilot's hands, the engine spooling and heating, the aircraft
// systems, the flaps and spoilers moving, the wind and the weather's air, the fuel burning, and the flight clock
// (st.t, which the gusts and turbulence follow); then the rigid body itself.
function flightStep(h) {
    controlStep(h);
    // (the tests fly a challenge by hand in the steps, so the flight is the same at any frame rate)
    if (run.pilot && active()) run.pilot(run.t, st, ctl);
    else if (recorder.pilot && !active()) recorder.pilot(st.t, st, ctl);
    // the engine model the control profile asks for, then the aircraft systems that profile runs (flight/systems.js)
    const P = profile();
    (ENGINES[P.engine] || ENGINES.simple).tick(h);
    systemsTick(h, P);
    st.flapPos += clamp(st.flaps - st.flapPos, -h * 0.6, h * 0.6);
    st.spoilPos += clamp(st.spoil - st.spoilPos, -h * 1.5, h * 1.5);
    // gusty wind, lighter near the ground, with a little vertical turbulence aloft; on top of it the weather's own air:
    // lift under cumulus, sink and an outflow under showers, and rougher air in both
    const air = airAt(st.pos), rough = 1 + 1.2 * air.rain;
    const gust = 1 + (noise(st.t * 0.35, 11) - 0.5) * 0.7 * (wx.gust / 0.7) * rough, wdir = wind.from + (noise(st.t * 0.2, 27) - 0.5) * 0.35;
    const shear = clamp(0.45 + st.pos.y / 60, 0.45, 1), ws = wind.spd * gust * shear;
    windV.set(-Math.sin(wdir) * ws + air.ox, (noise(st.t * 0.9, 5) - 0.5) * 1.2 * clamp((st.pos.y - 10) / 60, 0, 1) * (1 + air.turb) + (SP.sail ? risingAt(st.pos) : air.up), Math.cos(wdir) * ws + air.oz);
    st.turb = air.turb;
    // over a burning island: warm air off the lava, and smoke that takes the engine's breath (world/fire.js)
    const burning = atHome() ? epicAt(st.pos.x, st.pos.z, 4000) : null, fire = burning && burning.D.fire ? fireAir(burning, st.pos.x - burning.X, st.pos.y, st.pos.z - burning.Z) : null;
    if (fire) windV.y += fire.up;
    if (fire || st.ash > 0) {
        const A = fire && burning.D.fire.ash, to = fire ? fire.ash : 0, was = st.ash; st.ash += clamp(to - st.ash, -h / (A ? A.out : 5), h / (A ? A.in : 7));
        if (was < 0.35 && st.ash >= 0.35) flash("In the smoke", "Ash is choking the engine: it gives less and less. Turn out of it and it breathes again.", 5);
    }
    if (air.cell && air.rain > 0.3 && !air.cell.warned) { air.cell.warned = true; flash("Rain shower", "Sinking air and bumps under the shower, and gusts blowing out of it near the ground. Keep your speed up and add power if you sink.", 5); }
    // (free flying: the tank never empties, so you fly for as long as you like)
    if (FREE) st.fuel = SP.cap;
    else if (st.fuel > 0) { st.fuel -= h * SP.burn * (0.12 * (1 - st.furl) + 0.88 * st.rpm); if (st.fuel <= 0) { st.fuel = 0; flash("Out of fuel", "The engine has stopped. Glide: keep the speed up and find the nearest runway.", 5); } }
    st.t += h;
    if (atHome()) setRoof(st.pos.x, st.pos.y, st.pos.z);
    const wx0 = st.pos.x, wy0 = st.pos.y, wz0 = st.pos.z;
    physics(h, ctl);
    if (state === "fly" && NEAR.np + NEAR.na > 0) intoSolids(h, wx0, wy0, wz0);
    if (state === "fly" && atHome()) { overIsle(); if (state === "fly" && SL.on) intoSights(); }
    // (a challenge scores itself in the steps: src/run.js; nothing of it is discovered or logged)
    if (active()) { if (state === "fly") challengeStep(h, wx0, wy0, wz0); return; }
    if (state === "fly") recordStep(h);
    if (++exploreN >= EXPLORE_STEPS) { exploreN = 0; explore(); }
}
// Over an authored island (world/epic.js): the rock that isn't in the ground's height (arches, roofs, overhangs), met by the
// nose, the wing tips, the tail and the fin; and the lakes and rivers, which are no more a runway than the sea is
const HULL = [[0, 0, -3.2], [-5.4, 0.9, -0.6], [5.4, 0.9, -0.6], [0, 0.4, 4], [0, 1.6, 0]].map(p => new V3(...p)), _h = new V3();
// the old houses, towers and wrecks (world/sights.js): as solid as they look, once they are there to be seen
function intoSights() {
    if (!sightHit(st.pos.x, st.pos.y, st.pos.z, 7)) return;
    for (const p of HULL) { _h.copy(p).applyQuaternion(st.q).add(st.pos); const T = sightHit(_h.x, _h.y, _h.z, 0.15); if (T) return crash("Flew into " + T.P.name[0].toLowerCase() + T.P.name.slice(1), "It had stood there quietly for years."); }
}
function overIsle() {
    const e = epicAt(st.pos.x, st.pos.z);
    if (!e) return;
    if (epicSolid(e, st.pos.x, st.pos.y, st.pos.z) < 8) for (const p of HULL) { _h.copy(p).applyQuaternion(st.q).add(st.pos); if (epicSolid(e, _h.x, _h.y, _h.z) < 0) return crash("Flew into the rock", "The gap was wide enough. The line wasn't."); }
    const w = epicWater(e, st.pos.x, st.pos.z);
    if (w === null || st.pos.y > w + 6 || st.pos.y < w - 6) return;
    // on floats the lake is as good as a calm sea (flight/physics.js freshLevel), so long as the wings stay out of it
    // (a flying boat minds its own wing tips: flight/hull.js)
    if (e.D.fire && isLava(e, st.pos.x - e.X, st.pos.z - e.Z)) { if (st.pos.y < w + 1.6) crash("Into the lava", "The crust looked solid. It is about as thick as a dinner plate."); return; }
    if (SP.hull) return;
    if (SP.floats > 0) { for (const p of HULL.slice(1, 3)) { _h.copy(p).applyQuaternion(st.q).add(st.pos); if (_h.y < w) return crash("Capsized", "A wing went into the water and the aircraft rolled over. On the water keep the wings level with the ailerons, and turn only slowly."); } return; }
    // (on wheels the flight model has the water itself: flight/physics.js, flight/ditch.js)
}
// The trees and the great animals (src/solids.js, flight/hit.js), after a step from (x, y, z): flown into, one ends the flight; met at a walking pace it only stops
// the aircraft; the outer leaves brush past. felt: how deep in leaves this frame was, and what it was stopped by
const felt = { leaves: 0, by: null }; let rustleT = 0, thumpT = 0;
function intoSolids(h, x, y, z) {
    if (!hitter.step(h, x, y, z, st.pos, st.vel, st.q, st.w, st.t)) {
        const what = solidName(hitter.what), how = st.wheels > 0 || st.afloat ? "Ran into " : "Flew into ";
        return crash(how + what, hitter.what.said ? "Keep to the strip, and give what stands beside it room." : hitter.what.k3 ? "It is on its feet and in a very bad temper. The aircraft came off worse: give the animals room, and pass over their backs, not between them." : "Leaves only brush the wings, but a trunk or a thick branch stops an aircraft dead. Stay above the tops, or leave more room beside them.");
    }
    felt.leaves = Math.max(felt.leaves, hitter.leaves); felt.by = hitter.touched || felt.by;
}
function feelSolids(dt) {
    rustleT -= dt; thumpT -= dt;
    if (felt.leaves > 0 && rustleT <= 0) { rustleT = 0.11; noiseBurst(0.2, 0.08 + 0.2 * felt.leaves, 2400); buzzLeaves(); }
    if (felt.by && thumpT <= 0) { noiseBurst(0.25, 0.25, 160); flash(`Stopped by ${solidName(felt.by)}`, "No harm done at this speed. Ease the throttle and turn away from it.", 4); }
    if (felt.by) thumpT = 3;
    felt.leaves = 0; felt.by = null;
}
// A dolphin or a whale (life/opensea.js) is as solid as any animal: flown into, it ends the flight, and the animal swims on;
// met slowly on the water it only pushes the aircraft aside
function metAtSea(dt) {
    if (st.pos.y > 25) return;
    for (const p of craftPoints()) {
        _h.copy(p).applyQuaternion(st.q).add(st.pos); const a = seaLifeAt(_h.x, _h.y, _h.z, 0.3); if (!a) continue;
        const whale = a.k.whale, V = st.vel.length();
        if (V > (whale ? 10 : 16)) return crash(whale ? "Flew into a whale" : "Flew into a dolphin", whale ? "It hardly noticed, and dived. The aircraft is another matter: give a whale at the surface room, above all when it may jump." : "It is unhurt and off with the others. Pass over them a little higher.");
        const l = Math.hypot(st.pos.x - a.wx, st.pos.z - a.wz) || 1, k = (whale ? 2.5 : 0.8) * dt;
        st.vel.x += (st.pos.x - a.wx) / l * k; st.vel.z += (st.pos.z - a.wz) / l * k; return;
    }
}
let waded = false, stuck = 0, skiWarn = 0;
// how to brake, said at a touchdown until the player has done it at a few landings (save.braked, a setting of the device)
const LEARNT = 3;
let braked = false;
function brakeHint() {
    if ((save.braked || 0) >= LEARNT) return "";
    const what = pad.connected ? PAD_NAMES[PAD_MAP.buttons.brake] : document.body.classList.contains("mouse") ? "Space" : "Brake";
    return ` Hold ${what} to brake.`;
}
function countBraking(V) {
    if (st.airT > 1.5) braked = false;
    else if (!braked && st.tdT <= 0 && auto.pedal && st.brake && V > 8 && meas.kind === "landing") { braked = true; if ((save.braked || 0) < LEARNT) { save.braked = (save.braked || 0) + 1; persist(); } }
}
export function gameTick(dt) {
    readControls(dt);
    // whole steps only; the tiny allowance stops 1/30 s × 240 = 7.999… from leaving a step behind
    stepAcc += dt / STEP;
    const n = Math.floor(stepAcc + 1e-6);
    stepAcc = Math.max(0, stepAcc - n);
    // the sea for this wind and weather, before the steps that ride it (world/seastate.js)
    syncSea(wind, wx.kind, wx.gust);
    if (n) solidsNear((n + 1) * STEP);
    for (let i = 0; i < n && state === "fly"; i++) { prev.pos.copy(st.pos); prev.q.copy(st.q); flightStep(STEP); }
    if (state === "fly") { feelSolids(dt); if (!active()) metAtSea(dt); }
    if (state !== "fly") return;
    if (!active()) setClock(clock + (dt * 12 / 3600)); applySky(false);
    // the missions run on the flight's own time: the steps just taken (none in a frame shorter than a step)
    if (n) missionTick(n * STEP);
    // skiing and getting too slow: the water is letting her in, said while there is still time
    skiWarn = Math.max(0, skiWarn - dt);
    if (!skiWarn && st.inWater && !st.wheels && [0, 1].some(i => WETS[i].h > WATER.ski.warn * SP.tyre * 0.5 && WETS[i].skim > 0.05 && WETS[i].skim < 0.9)) { skiWarn = 6; chime([392, 311]); flash("She is settling", "Too slow for the water to carry her: full power, now, and hold the nose a little up.", 2.5); }
    if (st.feed < 0.5 && st.thr > 0.2 && !starveWarned && !st.engineOut && st.fuel > 0) { starveWarned = true; flash("Engine starved", "Under negative g the fuel stops reaching the carburettor and the engine quits. Ease the push or roll upright and it catches again.", 4); }
    else if (st.feed > 0.95) starveWarned = false;
    if (SP.sail && st.furl === 1 && !sailTold && st.airT > 5) { sailTold = true; flash("Engine off", "Now you are sailing: look for rising air along the hills and under the white clouds. Open the throttle and the engine starts again.", 6); }
    const V = st.vel.length();
    // take-off run: from where the wheels start rolling to where they leave the ground for good
    if (st.wheels > 0) {
        if (meas.kind === "takeoff") { if (V > 0.5) { if (!meas.from) { meas.from = st.pos.clone(); meas.strip = runwayUnder(); } } else meas.from = null; }
        meas.lift = null;
    } else if (st.inWater) meas.lift = null;   // (floating, wading or skimming: not flying yet)
    else if (!meas.lift) meas.lift = st.pos.clone();
    if (meas.kind === "takeoff" && meas.from && meas.lift && st.airT > 1.5) tookOff();
    // touchdown: measure the sink rate over the first moments of contact, and where on the runway it happened
    if (st.wheels > 0) {
        if (st.airT > 1.5) {
            const sk = st.impact;
            st.tdT = 0.35;
            noiseBurst(0.25, 0.12 + 0.08 * Math.min(3, sk), 2600);
            if (sk > 1.2) noiseBurst(0.35, Math.min(0.6, 0.14 * sk), 180);   // the gear's thump
            jolt.a = 0.1 * sk ** 1.5; jolt.t = 0; setMeterT(3.8);
            buzzTouchdown(sk);
            const on = runwayUnder();
            Object.assign(meas, { kind: "landing", td: st.pos.clone(), strip: on, past: on ? pastThreshold(on) : null });
            // (what the wheels throw up: plane/touch.js)
        }
        st.airT = 0;
    } else if (st.afloat) {
        // alighting on the water (the Floats upgrade): the splash, and how hard the floats met it
        if (st.airT > 1.5) {
            const sk = st.impact;
            noiseBurst(0.5, 0.1 + 0.07 * Math.min(4, sk), 900);
            jolt.a = 0.05 * sk ** 1.5; jolt.t = 0;
            buzzTouchdown(sk);
            Object.assign(meas, { kind: "water", td: st.pos.clone(), strip: null, past: null });
            flash(sk < 1 ? "On the water, smoothly" : sk < 2.2 ? "On the water" : "A hard arrival", `${sk.toFixed(1)} m/s onto the water. ${SP.hull ? `Throttle idle and it comes off the step and settles by itself; steer with the ${profile().groundSteer ? "stick" : "rudder"}. To leave: full power, and once it skims, ease back at 45 kt.` : "Throttle idle and hold the nose a little up as it settles. To leave: full power, stick back until it climbs onto the step, then ease forward and let it fly off."}`, 5);
        }
        st.airT = 0;
    } else if (st.keel) {
        // a flying boat on its keel on the land, its wheels up: no harm done, and the wheels lift it again
        if (st.airT > 1.5) { st.impact = Math.max(st.impact, 0.5); noiseBurst(0.6, 0.25, 500); jolt.a = 0.12; jolt.t = 0; buzzTouchdown(2); }
        if (st.gearMode === 2 && st.vel.length() < 2 && msgT <= 0) flash("On its keel", "No harm done. Lower the wheels (G, or the wheels button) and they lift it up.", 4);
        st.airT = 0;
    // (wheeled, in the water and off the bottom: neither flying nor down. The time in the air stands still, so that driving
    // into the sea is no take-off and drifting back onto the bottom no landing, while a touch on the water before the wheels
    // find the bottom is still the same landing)
    } else if (!st.inWater) { st.airT += dt; if (st.airT > 1.5) st.impact = st.drift = 0; }
    if (st.tdT > 0) {
        st.tdT -= dt;
        if (st.tdT <= 0) {
            const sk = st.lastSink = st.impact, past = meas.past != null ? `, ${Math.max(0, Math.round(meas.past))} m past the threshold` : "";
            const dr = st.lastDrift = st.drift, side = dr > sideLimit();
            st.lastHeavy = sk > sinkLimit() || side;
            if (st.lastHeavy) buzzGear();
            if (side) flash("Heavy landing", `Touched down sliding sideways at ${dr.toFixed(1)} m/s: ${FREE ? "hard on the gear" : "the gear took a side load and needs repairs"}${st.cargo ? ", and some cargo broke" : ""}. Straighten the nose with the rudder just before touchdown, and hold the upwind wing down.${brakeHint()}`, 5);
            else if (st.lastHeavy) flash("Heavy landing", `${sk.toFixed(1)} m/s: the gear bottomed out${FREE ? "" : " and needs repairs"}${st.cargo ? ", and some cargo broke" : ""}. Flare more: ease back just above the runway.${brakeHint()}`, 4);
            else if (dr >= DRIFT_OK) flash("Sideways touchdown", `${dr.toFixed(1)} m/s of drift, ${sk.toFixed(1)} m/s sink${past}. Kick the nose straight with the rudder just before the wheels touch.${brakeHint()}`, 4);
            else flash(touchWord(sk, dr), `${sk.toFixed(1)} m/s sink${past}.${brakeHint()}`, 3);
        }
    }
    // (the rest is the flight's own: the arrival, the cues, the words about where you are)
    if (active()) return;
    countBraking(V);
    if (V > 4) st.parked = false;
    // dead in the water (drowned engine, or nothing under the wheels) and going nowhere: the way out is said, and said again
    stuck = st.inWater && V < 1 && (st.engineOut || !st.wheels) ? stuck + dt : 0;
    if (stuck > 20) { stuck = 0; flash("Stuck in the water", "Nothing will move it from here. Pause and choose Back to last airstrip.", 10); }
    // come to rest standing in the water: a landing in the water, said once
    if (st.wheels > 0 && V < 1.0 && st.wade > WATER.standing && !st.dug) {
        if (!waded) { waded = true; flash("Standing in the water", st.engineOut ? "Upright, but the engine is drowned. Nice landing all the same: pause and choose Back to last airstrip." : "A landing in the water, and the right way up. Open the throttle gently and taxi out: the shallow side is the way you came.", 6); }
    } else if (V > 3 || st.wheels === 0 && st.airT > 1.5) waded = false;
    // stopping after a landing is an arrival (ground operations open); stopping again while taxiing is not: the hub
    // opens from the pause menu then
    if (!st.parked && st.wheels >= 3 && V < 1.0) {
        st.parked = true;
        const on = runwayUnder();
        if (meas.kind === "landing") {
            if (on) return arrive(on);
            if (!(st.wade > WATER.standing)) flash("Off the runway", FREE ? "Nice spot. Take off when you like." : "You can only refuel when you stop on an airstrip. Taxi or take off again.", 4);
        }
    }
    const t = target(), td = dist2(t);
    if (td < 2200 && hinted !== t.n && st.airT > 3 && level(save, t.id) >= CHARTED) { hinted = t.n; approachCue(t); }
    // (dropped if by then you are down, or heading elsewhere)
    if (final && st.t >= chartedTill) { if (final.n === t.n && st.airT > 0) flash("On final", final.text, 7); final = null; }
}

