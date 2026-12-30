import { $, clamp } from "../util.js";
import { AC, SP, save } from "../progress.js";
import { groundAt } from "../world/jobs.js";
import { appr, rwyNum } from "../world/beacons.js";
import { ac, chime, eng, eng2, engGain, horn, hornGain, jetSound, windF, windGain } from "../audio.js";
import { _f, _r, _u, sinkLimit, st, wind, windOn } from "../flight/physics.js";
import { gearWrong } from "../flight/hull.js";
import { frameOf } from "../plane/frame.js";
import { insideView } from "../render/cameras.js";
import { buzzStall } from "./haptics.js";
import { meterT, setMeterT, state, target, touchWord } from "../game.js";
import { drawMap } from "./map.js";
import { CHARTED, aim } from "../discovery.js";
import { EL } from "../world/epicland.js";
import { meetAt, meetIsle } from "../meet.js";
import { REEFVIEW } from "../life/reefview.js";
import { aimHere, live } from "../world/fields.js";

// ---------- HUD ----------
// A few numbers over the view (speed, height, where to and how far, the fuel as a line under them); the rest only when
// it matters (a warning, the approach cue, the stall) or on a tap: the numbers open the attitude, climb, fuel, range and
// engine.
const LOW = "Low and slow: full power";
let warnT = 0;
const H = {}; ["ias", "alt", "altk", "vs", "horizon", "arrow", "tdist", "tname", "fuelL", "range", "stall", "thr", "thrfill", "thrlab", "fuelbar", "rpmlab", "sinkm", "sinkbar", "sinkmark", "sinklab", "amaplab", "aoa", "aoamark", "trimmark", "warn", "cue", "strip", "bGear", "gearlab", "bBrake"].forEach(id => H[id] = $(id));
let hudT = 0;
// the instruments' second row: open by default on a big screen, closed on a phone
const compact = () => matchMedia("(max-height: 500px), (max-width: 500px), (pointer: coarse)").matches;
export function setHudMore(on) { document.body.classList.toggle("hudmore", on); H.strip.setAttribute("aria-expanded", String(on)); H.strip.setAttribute("aria-label", on ? "Instruments: tap for fewer" : "Instruments: tap for more"); }
let moreChosen = false;
setHudMore(!compact());
addEventListener("resize", () => { if (!moreChosen) setHudMore(!compact()); });
H.strip.addEventListener("click", () => { moreChosen = true; setHudMore(!document.body.classList.contains("hudmore")); });
// (in flight Space is the brake, wherever the focus is)
H.strip.addEventListener("keydown", e => { if (e.code === "Enter" || e.code === "Space" && state !== "fly") { e.preventDefault(); e.stopPropagation(); H.strip.click(); } });
// the approach cue (tick.js): a line of short cues, shown on final until the wheels are down or the target is left behind
let cueFor = null;
export function setCue(html, t) { H.cue.innerHTML = html; H.cue.classList.toggle("show", !!html); cueFor = html ? t : null; }
export function hud(dt) {
    _f.set(0, 0, -1).applyQuaternion(st.q); _r.set(1, 0, 0).applyQuaternion(st.q); _u.set(0, 1, 0).applyQuaternion(st.q);
    const V = st.vel.length(), agl = st.pos.y - 1.53 - Math.max(0, groundAt(st.pos.x, st.pos.z));
    H.thrfill.style.height = st.thr * 100 + "%";
    H.thrlab.textContent = Math.round(st.thr * 100) + "%";
    // the brake button (touch screens): there on the wheels and just above the ground on the way down
    const brk = !(SP.floats > 0) && !st.afloat && (st.wheels > 0 || agl < 8 && st.vel.y < 0.3 && st.gear > 0.5) || H.bBrake.classList.contains("act");
    if (brk !== H.bBrake.classList.contains("on")) H.bBrake.classList.toggle("on", brk);
    // (the empty throttle says so while the brakes hold)
    if (st.brake !== H.thr.classList.contains("brk")) H.thr.classList.toggle("brk", st.brake);
    const pitch = Math.asin(clamp(_f.y, -1, 1)), roll = Math.atan2(-_r.y, _u.y);
    H.horizon.style.transform = `rotate(${-roll}rad) translateY(${pitch * 40}px)`;
    const stalling = st.airT > 0.5 && st.ias > 8 && st.alpha > 0.22;
    H.stall.style.display = stalling ? "block" : "none";
    if (stalling) buzzStall();
    if (hornGain) {
        horn.frequency.setTargetAtTime(stalling ? 640 : 430, ac.currentTime, 0.01);
        hornGain.gain.setTargetAtTime(stalling ? 0.04 : 0, ac.currentTime, 0.02);
    }
    H.rpmlab.textContent = st.engineOut ? "engine out" : st.fuel > 0 ? (st.feed < 0.5 ? "fuel starved" : st.cht > 230 ? Math.round(st.cht) + "°C hot" : SP.jet ? `engine ${Math.round(100 * (SP.jet.idle + (1 - SP.jet.idle) * st.rpm))}%` : st.furl > 0.02 ? st.furl < 1 ? "propeller " + (st.shut > 0 ? "folding" : "opening") : "sailing" : Math.round(600 + st.rpm * 2100) + " rpm") : "engine off";
    H.rpmlab.classList.toggle("hot", st.fuel > 0 && st.cht > 230);
    // the angle of attack: a small bar beside the speed, there only when the wing is getting near the stall
    const aoa = st.airT > 0.3 && st.ias > 8 ? clamp(st.alpha / 0.3, 0, 1) : 0;
    H.aoamark.style.bottom = aoa * 100 + "%";
    H.aoa.classList.toggle("on", aoa > 0.5);
    H.trimmark.style.left = (st.trim + 0.5) / 0.8 * 100 + "%";
    if (engGain) {
        const run = st.fuel > 0 && st.furl < 0.02 && state === "fly";
        jetSound(SP.jet && run && !st.engineOut ? st.rpm : -1, V, insideView());
        engGain.gain.setTargetAtTime(run && !SP.jet ? (0.03 + 0.05 * st.rpm) * ((AC[save.plane].sound || 0).gain || 1) : 0, ac.currentTime, 0.15);
        // (its own voice for an aircraft that has one: aircraft.js sound)
        const vo = AC[save.plane].sound, ef = (40 + st.rpm * 80 + V * 0.4) * (vo ? vo.pitch : 1), bark = vo ? vo.bark : 3;
        eng.frequency.setTargetAtTime(ef, ac.currentTime, 0.15); eng2.frequency.setTargetAtTime(ef * bark, ac.currentTime, 0.15);
        const wv = state === "fly" ? V : 0;
        // (in an open cockpit the wind is all round the head: louder there than outside, and lower)
        const open = insideView() && frameOf(save.plane).open;
        windGain.gain.setTargetAtTime(open ? Math.min(0.16, (wv / 60) ** 1.6 * 0.12) : Math.min(0.09, (wv / 70) ** 2 * 0.07) * (insideView() ? 0.6 : 1), ac.currentTime, 0.3);
        windF.frequency.setTargetAtTime((open ? 220 : 300) + wv * (open ? 14 : 18), ac.currentTime, 0.3);
    }
    // sink-rate meter: live in the last few metres above the ground, then the measured touchdown for a few seconds
    const lim = sinkLimit(), scale = lim * 1.6;
    let mv = -1;
    if (meterT > 0) {
        setMeterT(meterT - (dt)); mv = st.tdT > 0 ? st.impact : st.lastSink;
        const dr = st.tdT > 0 ? st.drift : st.lastDrift;
        H.sinklab.textContent = (st.tdT > 0 ? `Touchdown ${mv.toFixed(1)} m/s` : `${touchWord(mv, dr).replace("!", "")} · ${mv.toFixed(1)} m/s`) + (dr >= 0.5 ? ` · drift ${dr.toFixed(1)}` : "");
    } else if (st.airT > 1 && agl < 15 && st.vel.y < 0.3) {
        mv = Math.max(0, -st.vel.y);
        // sideways speed over the ground, across the nose: what the wheels would slide at if they touched now
        _r.set(1, 0, 0).applyQuaternion(st.q); _r.y = 0;
        const dr = _r.lengthSq() > 1e-6 ? Math.abs(st.vel.x * _r.x + st.vel.z * _r.z) / _r.length() : 0;
        H.sinklab.textContent = `Sink ${mv.toFixed(1)} m/s · rated ${lim.toFixed(1)}` + (dr >= 0.5 ? ` · drift ${dr.toFixed(1)}` : "");
    }
    H.sinkm.classList.toggle("on", mv >= 0);
    if (mv >= 0) {
        H.sinkmark.style.left = Math.min(100, mv / scale * 100) + "%";
        H.sinkbar.style.cssText = `--g:${1.6 / scale * 100}%;--y:${lim / scale * 100}%;--o:${1.4 * lim / scale * 100}%`;
    }
    // the target as far as it is known (src/discovery.js): a rumoured island is an area, not a runway
    const t = target(), a = aim(save, t), lt = live(t);
    drawMap(t, appr.s, a);
    // a jet low and slow with its engine down (flight/jet.js warnStep): said at once, and two notes over and over until it is answered
    if (st.warn && state === "fly") {
        if (H.warn.textContent !== LOW) { H.warn.textContent = LOW; H.warn.classList.add("show"); }
        warnT -= dt; if (warnT <= 0) { warnT = 0.7; chime([988, 740]); }
    } else warnT = 0;
    hudT -= dt; if (hudT > 0) return; hudT = 0.1;
    { const xw = windOn(lt.rw, appr.s).cross, xk = Math.round(Math.abs(xw) * 1.944), w = wind.spd > 2.5 ? `wind ${Math.round(wind.spd * 1.944)} kt` : "calm";
      H.amaplab.textContent = a.lv < CHARTED ? `${a.lead ? "rumoured" : "not charted"} · ${w}` : `RWY ${rwyNum(lt, appr.s)} · ${w}${wind.spd > 2.5 && xk >= 3 ? `\ncrosswind ${xk} kt ${xw > 0 ? "R" : "L"}` : ""}`; }
    H.ias.textContent = Math.round(st.ias * 1.944);
    if (agl < 300) { H.alt.textContent = Math.max(0, Math.round(agl * 3.28)); H.altk.textContent = "ft AGL"; }
    else { H.alt.textContent = Math.round(st.pos.y * 3.28); H.altk.textContent = "ft"; }
    // a flying boat's wheels: shown on the ground, on the water, low down, and whenever they are flown by hand
    const G = SP.hull && (agl < 120 || st.gearMode || (st.gear > 0 && st.gear < 1));
    if (H.bGear.hidden !== !G) H.bGear.hidden = !G;
    if (G) {
        const up = st.gearTo < 0.5, by = st.gearMode ? "by hand" : up ? (st.wheels || st.afloat || st.vel.y < 0.5 ? "for water" : "auto") : "for land";
        const txt = `Wheels ${up ? "up" : "down"} · ${by}`;
        if (H.gearlab.textContent !== txt) { H.gearlab.textContent = txt; H.bGear.dataset.g = up ? "up" : "dn"; H.bGear.setAttribute("aria-label", txt + ". Press to change."); }
        H.bGear.classList.toggle("move", Math.abs(st.gear - st.gearTo) > 0.02); H.bGear.classList.toggle("wrong", gearWrong(SP.hull));
    }
    const vsr = Math.round(st.vel.y * 196.85 / 50) * 50; H.vs.textContent = vsr ? (vsr > 0 ? "+" : "−") + Math.abs(vsr) : "0";
    // where the place is, in the frame the aircraft is in (the place is known in the home frame)
    const ap = aimHere(t, a), dx = ap.x - st.pos.x, dz = ap.z - st.pos.z, nm = a.known ? t.name : a.name;
    // (on the dinosaur island the arrow leads to the nearest herd first: src/meet.js)
    const mk = meetIsle(), M = mk && meetAt(st.pos, EL.views.get(mk)?.creatures, REEFVIEW.R), ax = M ? M.x - st.pos.x : dx, az = M ? M.z - st.pos.z : dz;
    const fl = Math.hypot(_f.x, _f.z) || 1, fx = _f.x / fl, fz = _f.z / fl;
    H.arrow.style.transform = `rotate(${Math.atan2(ax * -fz + az * fx, ax * fx + az * fz)}rad)`;
    H.tdist.textContent = M ? (M.d / 1000).toFixed(1) + " km" : a.lead ? `~${Math.max(1, Math.round(Math.hypot(dx, dz) / 1000))} km` : (Math.hypot(dx, dz) / 1000).toFixed(1) + " km";
    H.tname.textContent = M ? M.name : st.cargo ? `${nm} · ${st.cargo} kg` : nm;
    // near the destination the approach map shows on a phone too; the cue goes once the wheels are down or the place behind
    const near = a.known && Math.hypot(dx, dz) < 6000;
    if (near !== document.body.classList.contains("near")) document.body.classList.toggle("near", near);
    if (cueFor && (cueFor !== t || st.wheels > 0 || Math.hypot(dx, dz) > 3500)) setCue("");
    H.fuelL.textContent = Math.round(st.fuel) + " L";
    H.fuelbar.firstChild.style.width = (st.fuel / SP.cap * 100) + "%";
    const low = st.fuel < SP.cap * 0.2;
    H.fuelbar.classList.toggle("low", low);
    const burn = SP.burn * (0.12 + 0.88 * st.rpm);
    const range = st.airT > 1 && V > 15 && st.rpm > 0.05 ? st.fuel / burn * V : st.fuel / (SP.burn * 0.7) * 50;
    H.range.textContent = (range / 1000).toFixed(1) + " km";
    // a warning only while it matters: the engine stopped (in the air: there is nothing to glide on the water), starved or hot, the fuel low
    const w = st.warn ? LOW : st.engineOut && !st.wheels && !st.afloat && !st.inWater ? "Engine out: glide" : st.fuel <= 0 ? "Out of fuel: glide" : st.feed < 0.5 && st.thr > 0.2 ? "Fuel starved: ease the push" : st.cht > 230 ? `Engine hot ${Math.round(st.cht)}°C` : low ? `Fuel low · ${(range / 1000).toFixed(1)} km left` : "";
    if (H.warn.textContent !== w) { H.warn.textContent = w; H.warn.classList.toggle("show", !!w); }
}
