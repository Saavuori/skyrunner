// ---------- challenges: flying one ----------
// Puts the aircraft at a challenge's start, feeds its rules (src/challenges.js) once every physics step (tick.js), takes the
// result to the board (src/board.js) and puts everything back afterwards. It plays on a copy of the save (progress.js
// practice()), so nothing a challenge does reaches the player's progress, however it is left.
import { V3, Q } from "./util.js";
import { MASS, SP, practice, save, spec, profile, store } from "./progress.js";
import { BUILD } from "./version.js";
import { CHALLENGES, challenge } from "./data/challenges.js";
import { makeRun, resolve } from "./challenges.js";
import { makeBoard } from "./board.js";
import { epicIsle } from "./world/epic.js";
import { groundAt } from "./world/jobs.js";
import { seaHeight } from "./world/seastate.js";
import { atHome, frame, setFrame } from "./world/origin.js";
import { homeFrame } from "./world/planet.js";
import { setWeather, wx } from "./world/weather.js";
import { applySky, clock, setClock } from "./world/daytime.js";
import { refreshLand } from "./world/airfield.js";
import { appr, setAppr } from "./world/beacons.js";
import { islandOf } from "./world/islands.js";
import { EL } from "./world/epicland.js";
import { dressPlane } from "./plane/upgrades.js";
import { meetStart } from "./meet.js";
import { holdTrack, resumeTrack } from "./tracks.js";
import { WHEELS, mis, setWind, st, wind, wheelAt } from "./flight/physics.js";
import { hullReset } from "./flight/hull.js";
import { systemsReset } from "./flight/systems.js";
import { ctl } from "./ui/input.js";
import { autoReset } from "./ui/auto.js";
import { camF } from "./render/cameras.js";
import { snapPose } from "./tick.js";
import { flight, freshAircraft, jolt, meas, setState, show, spawnOn, state } from "./game.js";
import { showCard, showLine } from "./ui/challenges.js";
import { buildCourse, dropCourse } from "./render/course.js";
import { tier } from "./render/tier.js";
import { chime } from "./audio.js";

export const board = makeBoard(store);
// id: the challenge being flown or just flown (null: none); G, R: its course and rules run; waiting: its island is still
// being made; over: it has a result
export const run = { pilot: null, seen: false, id: null, G: null, R: null, t: 0, waiting: false, over: false, result: null, added: null, back: null };
export const active = () => !!run.id;
export const courseIsle = id => epicIsle(challenge(id).isle);
// The islands made ready from afar while the list is read, so that the flight starts sooner (world/epicland.js holds those of
// EL.want): all the challenges', or on Low (a phone's memory) only that of the one looked at. No ids: none held
export function prepare(...ids) {
    EL.want.clear();
    for (const id of tier() === "low" ? ids.slice(0, 1) : ids) EL.want.add(challenge(id).isle);
}

const copy = v => v && v.isVector3 ? v.clone() : v && v.isQuaternion ? v.clone() : v;
// everything a challenge moves, to put back
function snapshot(panel) {
    const from = state === "menu" ? "menu" : "pause";
    const back = { from, panel, clock };
    if (from === "menu") return back;
    back.st = Object.fromEntries(Object.entries(st).map(([k, v]) => [k, copy(v)]));
    back.meas = Object.fromEntries(Object.entries(meas).map(([k, v]) => [k, copy(v)]));
    back.flight = { ...flight }; back.mis = mis.t; back.wind = { ...wind }; back.appr = { ...appr }; back.frame = frame; back.camF = camF.clone();
    back.wx = { kind: wx.kind, seed: wx.seed, cells: wx.cells.map(c => ({ ...c })) };
    back.track = holdTrack();
    return back;
}
function putBack(b) {
    if (!atHome()) setFrame(homeFrame);
    spec(); dressPlane();
    setClock(b.clock);
    if (b.from === "menu") {
        refreshLand(); spawnOn(islandOf(save.at)); dressPlane();
        setState("menu"); show("pMenu"); applySky(true);
        return;
    }
    if (b.frame !== homeFrame) setFrame(b.frame);
    for (const [k, v] of Object.entries(b.st)) { if (v && (v.isVector3 || v.isQuaternion)) st[k].copy(v); else st[k] = v; }
    for (const [k, v] of Object.entries(b.meas)) meas[k] = v;
    Object.assign(flight, b.flight); mis.t = b.mis; setWind(b.wind); setAppr(b.appr); camF.copy(b.camF);
    setWeather(b.wx.kind, b.wx.seed, st.pos); wx.cells.forEach((c, i) => Object.assign(c, b.wx.cells[i] || {}));
    refreshLand(); meetStart(islandOf(save.at));
    resumeTrack(b.track);
    applySky(true); snapPose();
    setState("paused"); show(b.panel);
}

export function startChallenge(id, panel = "pPause") {
    const C = challenge(id);
    if (!C) return;
    if (!run.back) run.back = snapshot(panel);
    practice(true);
    // (the aircraft as built, whatever has been bought)
    save.plane = C.ac; save.up = Object.fromEntries(Object.keys(save.up).map(k => [k, 0])); save.job = null; save.dest = null;
    spec();
    const isle = courseIsle(id), G = resolve(C, isle);
    prepare(id, ...CHALLENGES.map(c => c.id).filter(c => c !== id));
    save.at = isle.main.rw.id;
    if (!atHome()) setFrame(homeFrame);
    setClock(C.clock);
    holdTrack();
    place(G);
    Object.assign(run, { id, G, R: makeRun(G), brief: board.first(id), seen: run.id === id && run.seen, t: 0, over: false, result: null, added: null, cheered: false, p: st.pos });
    dressPlane(); refreshLand(); meetStart(isle.main);
    buildCourse(G);
    setState("fly"); show(null);
    document.body.classList.add("chal");
    document.body.classList.toggle("nosink", C.kind !== "spot");
    showLine(run);
}
// the aircraft flying at the course's start, trimmed to hold its speed, the clock of the flight at zero
function place(G) {
    const S = G.start, C = G.C;
    st.cargo = 0; st.cht = 80;
    freshAircraft();
    autoReset(true); systemsReset(); hullReset();
    // the angle of attack the speed asks for, and the trim that holds it hands-off (flight/physics.js)
    st.flaps = st.flapPos = S.flaps || 0;
    const need = (MASS * 9.81 / (0.6125 * S.speed * S.speed * SP.S) - 0.25 - st.flapPos * SP.flap) / 5, rest = 0.07, a = Math.max(-0.05, Math.min(0.24, need));
    st.pos.set(S.x, S.y, S.z);
    st.q.setFromAxisAngle(new V3(0, 1, 0), Math.atan2(-S.dir.x, -S.dir.z)).multiply(new Q().setFromAxisAngle(new V3(1, 0, 0), a - Math.atan(S.down)));
    const k = Math.cos(Math.atan(S.down)) * S.speed;
    st.vel.set(S.dir.x * k, -S.down * k, S.dir.z * k); st.w.set(0, 0, 0);
    st.trim = Math.max(-0.3, Math.min(0.3, (a - rest) / (a > rest ? SP.pull : 0.25)));
    st.thr = S.throttle; st.rpm = S.throttle; st.ias = st.was = S.speed; st.law = 1; st.airT = 10; st.wheels = 0; st.parked = false; st.t = 0; st.shut = 0; st.fuel = SP.cap;
    ctl.e = ctl.a = ctl.r = 0; jolt.a = 0; mis.t = 0;
    setWind({ from: C.wind.from * Math.PI / 180, spd: C.wind.spd });
    setWeather(C.wx.kind, C.wx.seed, st.pos);
    applySky(true);
    Object.assign(meas, { kind: "air", from: null, lift: null, strip: null, td: null, past: null });
    camF.set(S.dir.x, 0, S.dir.z);
    snapPose();
}

// the lowest wheel's height over the sea, Infinity over land (the sea's height under the aircraft stands for all three
// wheels, and is not looked for high up: it is worked out in every step)
const _w = new V3();
function overWater() {
    if (st.pos.y > 25 || groundAt(st.pos.x, st.pos.z) >= 0) return Infinity;
    let y = Infinity;
    for (let i = 0; i < 3; i++) y = Math.min(y, _w.copy(wheelAt(i) || WHEELS[i].p).applyQuaternion(st.q).y + st.pos.y);
    return y - seaHeight(groundAt, st.pos.x, st.pos.z, st.t);
}
const sample = { t: 0, dt: 0, p: null, prev: new V3(), vel: null, fwd: new V3(), wheels: 0, impact: 0, drift: 0, h: Infinity, wade: 0 };
// one physics step of the run, flown from (x, y, z)
export function challengeStep(dt, x, y, z) {
    if (!run.id || run.over) return;
    run.t += dt;
    sample.p = st.pos; sample.vel = st.vel; sample.t = run.t; sample.dt = dt; sample.prev.set(x, y, z); sample.fwd.set(0, 0, -1).applyQuaternion(st.q);
    sample.wade = st.wade; sample.wheels = st.wheels; sample.impact = st.impact; sample.drift = st.drift;
    sample.h = run.G.C.kind === "skim" ? overWater() : Infinity;
    const gate = run.R.next, pairs = run.R.through ? run.R.through.length : 0, r = run.R.step(sample);
    // (a short, quiet word at each gate: higher through it, lower past it)
    if (run.R.next > gate) chime(run.R.got[gate] ? [988] : [262]);
    if (run.R.through && run.R.through.length > pairs) chime(run.R.through[pairs] ? [784, 1175] : [262]);
    if (r) finish(r);
}
// the aircraft crashed: the run is over; true: there is one (game.js then shows its card, not the crash's)
export function challengeCrash(why) {
    if (!run.id) return false;
    if (!run.over) finish(run.R.crash(why), true);
    return true;
}
const today = () => { const d = new Date(), p = n => String(n).padStart(2, "0"); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; };
function finish(r, crashed = false) {
    run.over = true; run.result = r;
    run.added = r.points > 0 ? board.add({ t: run.id, score: r.points, measure: r.measure, medal: r.medal, help: save.profile, date: today(), game: BUILD, ac: save.plane }) : null;
    if (!crashed) { setState("paused"); showCard(); }
}
export const nextChallenge = id => CHALLENGES[(CHALLENGES.findIndex(c => c.id === id) + 1) % CHALLENGES.length].id;
// done with challenges: everything as it was
export function leaveChallenge() {
    const b = run.back;
    if (!run.id || !b) return;
    Object.assign(run, { id: null, G: null, R: null, over: false, result: null, added: null, back: null });
    document.body.classList.remove("chal", "nosink");
    showLine(null);
    dropCourse(); prepare();
    practice(false);
    putBack(b);
}
export const helpName = () => profile().name;
