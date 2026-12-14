import { $, clamp } from "../util.js";
import { SP, save } from "../progress.js";
import { groundAt, mmss } from "../world/jobs.js";
import { appr, rwyNum } from "../world/beacons.js";
import { ac, eng, eng2, engGain, horn, hornGain, windF, windGain } from "../audio.js";
import { _f, _r, _u, mis, sinkLimit, st, wind, windOn } from "../flight/physics.js";
import { insideView } from "../render/cameras.js";
import { buzzStall } from "./haptics.js";
import { meterT, setMeterT, state, target, touchWord } from "../game.js";
import { drawMap } from "./map.js";
import { CHARTED, aim } from "../discovery.js";
import { hudLine } from "../world/contracts.js";
import { toHome } from "../world/origin.js";

// ---------- HUD ----------
// A few numbers over the view (speed, height, where to and how far, the fuel as a line under them); the rest only when
// it matters (a warning, the approach cue, the stall) or on a tap: the numbers open the attitude, climb, fuel, range and
// engine, and the contract's chip opens its whole line.
const H = {}; ["ias", "alt", "altk", "vs", "horizon", "arrow", "tdist", "tname", "fuelL", "range", "stall", "thrfill", "thrlab", "fuelbar", "rpmlab", "sinkm", "sinkbar", "sinkmark", "sinklab", "amaplab", "aoa", "aoamark", "trimmark", "hobj", "hobjN", "hobjD", "warn", "cue", "strip"].forEach(id => H[id] = $(id));
let hudT = 0;
// the instruments' second row: open by default on a big screen, closed on a phone
const compact = () => matchMedia("(max-height: 500px), (max-width: 500px), (pointer: coarse)").matches;
export function setHudMore(on) { document.body.classList.toggle("hudmore", on); H.strip.setAttribute("aria-expanded", String(on)); H.strip.setAttribute("aria-label", on ? "Instruments: tap for fewer" : "Instruments: tap for more"); }
let moreChosen = false;
setHudMore(!compact());
addEventListener("resize", () => { if (!moreChosen) setHudMore(!compact()); });
H.strip.addEventListener("click", () => { moreChosen = true; setHudMore(!document.body.classList.contains("hudmore")); });
H.strip.addEventListener("keydown", e => { if (e.code === "Enter" || e.code === "Space") { e.preventDefault(); e.stopPropagation(); H.strip.click(); } });
// the contract's chip: its whole line for a while when it changes, or on a tap
let objT = 0;
const openObj = on => { H.hobj.classList.toggle("open", on); H.hobj.setAttribute("aria-expanded", String(on)); };
H.hobj.addEventListener("click", () => { const on = !H.hobj.classList.contains("open"); openObj(on); objT = on ? 8 : 0; });
// the approach cue (tick.js): a line of short cues, shown on final until the wheels are down or the target is left behind
let cueFor = null;
export function setCue(html, t) { H.cue.innerHTML = html; H.cue.classList.toggle("show", !!html); cueFor = html ? t : null; }
export function hud(dt) {
    _f.set(0, 0, -1).applyQuaternion(st.q); _r.set(1, 0, 0).applyQuaternion(st.q); _u.set(0, 1, 0).applyQuaternion(st.q);
    const V = st.vel.length(), agl = st.pos.y - 1.53 - Math.max(0, groundAt(st.pos.x, st.pos.z));
    H.thrfill.style.height = st.thr * 100 + "%";
    H.thrlab.textContent = Math.round(st.thr * 100) + "%";
    const pitch = Math.asin(clamp(_f.y, -1, 1)), roll = Math.atan2(-_r.y, _u.y);
    H.horizon.style.transform = `rotate(${-roll}rad) translateY(${pitch * 40}px)`;
    const stalling = st.airT > 0.5 && st.ias > 8 && st.alpha > 0.22;
    H.stall.style.display = stalling ? "block" : "none";
    if (stalling) buzzStall();
    if (hornGain) {
        horn.frequency.setTargetAtTime(stalling ? 640 : 430, ac.currentTime, 0.01);
        hornGain.gain.setTargetAtTime(stalling ? 0.04 : 0, ac.currentTime, 0.02);
    }
    H.rpmlab.textContent = st.engineOut ? "engine out" : st.fuel > 0 ? (st.feed < 0.5 ? "fuel starved" : st.cht > 230 ? Math.round(st.cht) + "°C hot" : Math.round(600 + st.rpm * 2100) + " rpm") : "engine off";
    H.rpmlab.classList.toggle("hot", st.fuel > 0 && st.cht > 230);
    // the angle of attack: a small bar beside the speed, there only when the wing is getting near the stall
    const aoa = st.airT > 0.3 && st.ias > 8 ? clamp(st.alpha / 0.3, 0, 1) : 0;
    H.aoamark.style.bottom = aoa * 100 + "%";
    H.aoa.classList.toggle("on", aoa > 0.5);
    H.trimmark.style.left = (st.trim + 0.5) / 0.8 * 100 + "%";
    if (engGain) {
        const run = st.fuel > 0 && state === "fly";
        engGain.gain.setTargetAtTime(run ? 0.03 + 0.05 * st.rpm : 0, ac.currentTime, 0.15);
        const ef = 40 + st.rpm * 80 + V * 0.4;
        eng.frequency.setTargetAtTime(ef, ac.currentTime, 0.15); eng2.frequency.setTargetAtTime(ef * 3, ac.currentTime, 0.15);
        const wv = state === "fly" ? V : 0;
        windGain.gain.setTargetAtTime(Math.min(0.09, (wv / 70) ** 2 * 0.07) * (insideView() ? 0.6 : 1), ac.currentTime, 0.3);
        windF.frequency.setTargetAtTime(300 + wv * 18, ac.currentTime, 0.3);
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
    const t = target(), a = aim(save, t);
    drawMap(t, appr.s, a);
    if (objT > 0) { objT -= dt; if (objT <= 0) openObj(false); }
    hudT -= dt; if (hudT > 0) return; hudT = 0.1;
    { const xw = windOn(t.rw, appr.s).cross, xk = Math.round(Math.abs(xw) * 1.944), w = wind.spd > 2.5 ? `wind ${Math.round(wind.spd * 1.944)} kt` : "calm";
      H.amaplab.textContent = a.lv < CHARTED ? `${a.lead ? "rumoured" : "not charted"} · ${w}` : `RWY ${rwyNum(t, appr.s)} · ${w}${wind.spd > 2.5 && xk >= 3 ? `\ncrosswind ${xk} kt ${xw > 0 ? "R" : "L"}` : ""}`; }
    H.ias.textContent = Math.round(st.ias * 1.944);
    if (agl < 300) { H.alt.textContent = Math.max(0, Math.round(agl * 3.28)); H.altk.textContent = "ft AGL"; }
    else { H.alt.textContent = Math.round(st.pos.y * 3.28); H.altk.textContent = "ft"; }
    const vsr = Math.round(st.vel.y * 196.85 / 50) * 50; H.vs.textContent = vsr ? (vsr > 0 ? "+" : "−") + Math.abs(vsr) : "0";
    const hp = toHome(st.pos.x, st.pos.z) || st.pos, dx = a.x - hp.x, dz = a.z - hp.z, nm = a.known ? t.name : a.name;
    const fl = Math.hypot(_f.x, _f.z) || 1, fx = _f.x / fl, fz = _f.z / fl;
    H.arrow.style.transform = `rotate(${Math.atan2(dx * -fz + dz * fx, dx * fx + dz * fz)}rad)`;
    H.tdist.textContent = a.lead ? `~${Math.max(1, Math.round(Math.hypot(dx, dz) / 1000))} km` : (Math.hypot(dx, dz) / 1000).toFixed(1) + " km";
    const job = save.job;
    H.tname.textContent = job && job.kind === "medical" ? `${nm} · ${mis.t <= job.limit ? mmss(job.limit - mis.t) + " left" : "late"}` : job && job.kind === "passengers" ? `${nm} · comfort ${Math.round(mis.comfort)}%` : st.cargo ? `${nm} · ${st.cargo} kg` : nm;
    // the contract in hand: its name and leg in the chip, then what it asks (world/contracts.js)
    const ob = hudLine(save);
    if (H.hobj.textContent !== ob) {
        const cut = ob.indexOf(" · ");
        H.hobjN.textContent = cut < 0 ? ob : ob.slice(0, cut); H.hobjD.textContent = cut < 0 ? "" : ob.slice(cut);
        H.hobj.classList.toggle("none", !ob); H.hobj.setAttribute("aria-label", ob ? `Contract: ${ob}` : "");
        if (ob) { openObj(true); objT = 7; }
    }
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
    // a warning only while it matters: the engine stopped, starved or hot, the fuel low
    const w = st.engineOut ? "Engine out: glide" : st.fuel <= 0 ? "Out of fuel: glide" : st.feed < 0.5 && st.thr > 0.2 ? "Fuel starved: ease the push" : st.cht > 230 ? `Engine hot ${Math.round(st.cht)}°C` : low ? `Fuel low · ${(range / 1000).toFixed(1)} km left` : "";
    if (H.warn.textContent !== w) { H.warn.textContent = w; H.warn.classList.toggle("show", !!w); }
}
