import { $, clamp } from "../util.js";
import { FREE, devMode, persist, save } from "../progress.js";
import { PROFILES } from "../data/profiles.js";
import { WANT_WEBGL, usingWebGPU } from "../render/graphics.js";
import { applyGfx } from "../render/quality.js";
import { AA_KINDS, applyPost, fxNow } from "../render/post.js";
import { statsOn } from "./stats.js";
import { land } from "../world/jobs.js";
import { refreshLand } from "../world/airfield.js";
import { CURVE, shape } from "./curves.js";
import { applyLayout, resetLayout, startEdit } from "./layout.js";
import { calibrateTilt, enableTilt, tilt } from "./tilt.js";
import { PAD_MAP, pad, pollPad } from "./gamepad.js";
import { hapticsOn } from "./haptics.js";
import { show, syncToggles } from "../game.js";

// ---------- the settings screen ----------
// One screen, opened from the menu and the pause card, in tabs: Flying (the control profile, camera motion),
// Controls (sensitivity, curve, dead zones, invert, stick side), Touch (the layout editor, tilt steering,
// vibration), Gamepad (what is connected and what each control does) and Graphics. The Flying tab also holds
// developer mode (free upgrades and aircraft). Everything here is a setting of the device, shared by the save slots,
// and is saved as soon as it changes.
let from = "pMenu", tab = "flying", note = "";
export function openSettings(back = "pMenu") { from = back; note = ""; show("pSettings"); render(); }
function close() { show(from); syncToggles(); }
const onOff = v => v ? "on" : "off";
const btn = (id, label, cls = "alt", attrs = "") => `<button class="${cls}" id="${id}" ${attrs}>${label}</button>`;
const slider = (id, label, v, min, max, step, fmt) => `<label class="slide"><span>${label} <b id="${id}V">${fmt(v)}</b></span><input type="range" id="${id}" min="${min}" max="${max}" step="${step}" value="${v}"></label>`;
const FMT = { sens: v => `${Math.round(v * 100)}%`, expo: v => v < 0.05 ? "linear" : v.toFixed(1), dead: v => `${Math.round(v * 100)}%`, tiltSens: v => `${Math.round(v * 100)}%` };
const motionName = m => m >= 1 ? "full" : m > 0 ? "reduced" : "off";
const PAD_WORDS = { camera: "Next camera", rudderL: "Rudder left", rudderR: "Rudder right", thrDown: "Throttle down (closed on the ground: it brakes)", thrUp: "Throttle up", cameraBack: "Previous camera", pause: "Pause", trimDown: "Trim nose down", trimUp: "Trim nose up", gear: "Wheels (the Tide Runner)" };
const PAD_NAMES = ["A", "B", "X", "Y", "LB", "RB", "LT", "RT", "View", "Start", "Left stick", "Right stick", "D-pad up", "D-pad down", "D-pad left", "D-pad right"];
function render() {
    const I = save.input, tabs = [["flying", "Flying"], ["controls", "Controls"], ["touch", "Touch"], ["pad", "Gamepad"], ["gfx", "Graphics"]];
    let body = "";
    if (tab === "flying") {
        body = `<p class="note">How much the game helps you fly. Change it any time${FREE ? "" : "; your progress doesn't depend on it"}.</p><div class="profiles">${Object.entries(PROFILES).map(([id, p]) => `<button class="prof${save.profile === id ? " sel" : ""}" data-profile="${id}"><b>${p.name}</b><i>${p.short}</i><span>${p.desc}</span></button>`).join("")}</div>
            <div class="row">${btn("sMotion", `Camera motion: ${motionName(save.camera.motion)}`)}${btn("sInv", `Invert pitch: ${onOff(save.invert)}`)}</div>
            <p class="note">Camera motion: how much the views sway under g, shake in rough air and jolt on touchdown.</p>
            <h3 class="sec">Developer</h3><div class="row">${btn("sDev", `Developer mode: ${onOff(devMode())}`)}</div>
            <p class="note">${FREE ? "" : "Upgrades and aircraft cost nothing, to try them out; your coins stay as they are. "}The map shows every place, found or not, and you can teleport anywhere on it. Adding <b>?dev</b> to the address turns it on too.</p>`;
    } else if (tab === "controls") {
        body = `<div class="curvebox"><canvas id="sCurve" width="240" height="240" aria-label="The stick's response curve"></canvas><div class="sliders">
            ${slider("sSens", "Sensitivity", I.sens, CURVE.sens.min, CURVE.sens.max, 0.05, FMT.sens)}
            ${slider("sExpo", "Curve (soft centre)", I.expo, CURVE.expo.min, CURVE.expo.max, 0.1, FMT.expo)}
            ${slider("sDead", "Stick dead zone", I.dead, CURVE.dead.min, 0.3, 0.01, FMT.dead)}
            ${slider("sPadDead", "Gamepad dead zone", I.padDead, CURVE.dead.min, 0.4, 0.01, FMT.dead)}</div></div>
            <p class="note">The curve shows how far the controls move (up) for how far you push the stick (across). A softer centre makes small corrections easier; more sensitivity reaches full deflection sooner.</p>
            <div class="row">${btn("sInv2", `Invert pitch: ${onOff(save.invert)}`)}${btn("sHand", `Stick: ${save.hand === "left" ? "left" : "right"} hand`)}${btn("sCurveReset", "Reset to default", "alt small")}</div>`;
    } else if (tab === "touch") {
        body = `<p class="note">Move and resize the throttle and the stick's zone, and the trim buttons and rudder bar that Pilot and Simulation add. Each way of holding the device (landscape, portrait) and each stick side keeps its own layout.</p>
            <div class="row">${btn("sLayout", "Edit touch layout")}${btn("sLayoutReset", "Reset layout", "alt small")}</div>
            <h3 class="sec">Tilt steering</h3><p class="note">Bank by turning the device like a steering wheel; tip its top edge away to push the nose down. Works with the stick too.</p>
            <div class="row">${btn("sTilt", `Tilt steering: ${onOff(I.tilt)}`)}${I.tilt ? btn("sCal", "Calibrate: hold it as you like, tap") : ""}</div>
            ${I.tilt ? slider("sTiltSens", "Tilt sensitivity", I.tiltSens, 0.5, 2, 0.05, FMT.tiltSens) : ""}
            <h3 class="sec">Vibration</h3><div class="row">${btn("sHap", `Vibration: ${onOff(I.haptics)}`)}</div>
            <p class="note">${typeof navigator.vibrate === "function" ? "A buzz as the wheels touch down, while the stall warning sounds, and when the gear is damaged." : "This browser can't vibrate (iPhones can't)."}</p>`;
    } else if (tab === "pad") {
        pollPad();
        const map = [...Object.entries(PAD_MAP.buttons).map(([k, b]) => [PAD_NAMES[b] || "Button " + b, PAD_WORDS[k]]), ["Left stick", "Pitch and roll"], ["Right stick", "Look around"]];
        body = `<p>${pad.connected ? `Connected: <b>${pad.id.replace(/</g, "&lt;")}</b>` : "No gamepad found. Connect one (Bluetooth or a cable) and press any button."}</p>
            <div class="padmap">${map.map(([b, w]) => `<div><b>${b}</b><span>${w}</span></div>`).join("")}</div>
            <p class="note">The gamepad uses the same curve and sensitivity as the stick, with its own dead zone (Controls).</p>`;
    } else {
        body = `<div class="row">${btn("sGfx", `Graphics: ${save.gfx === "high" ? "High" : "Balanced"}`)}${btn("sStat", `Frame stats: ${onOff(statsOn())}`)}${btn("sRen", `Renderer: ${usingWebGPU ? "WebGPU" : WANT_WEBGL ? "WebGL" : "WebGL (no WebGPU here)"}`, "alt", !usingWebGPU && !WANT_WEBGL ? "disabled" : "")}</div>
            <p class="note">High draws more trees, sharper shadows and more clouds. Balanced suits phones. Switching the renderer restarts the game.</p>
            <div class="row">${fxBtn("aa", "Smoothing")}${fxBtn("ao", "Contact shadows")}${fxBtn("bloom", "Glow")}${fxBtn("lens", "Lens")}${fxBtn("clouds", "3D clouds")}</div>
            <p class="note">Each effect follows the Graphics setting until you change it (tap through to "auto" to follow it again). Smoothing: TAA is the sharpest in motion, SMAA and FXAA are cheaper. Contact shadows darken creases and the ground under the plane (slow on the WebGL renderer, so off there unless you switch them on), Glow makes lights and the sun bloom, Lens adds a vignette and the sun's glare. 3D clouds draws the cumulus as volumes, lit through (WebGPU only: on the WebGL renderer the clouds stay as they are on Balanced).</p>`;
    }
    $("setCard").innerHTML = `<div class="tabs" role="tablist">${tabs.map(([id, l]) => `<button data-stab="${id}" role="tab" class="${tab === id ? "sel" : ""}">${l}</button>`).join("")}</div>
        <div id="sbody">${body}${note ? `<p class="note warn">${note}</p>` : ""}</div>
        <div id="sfoot"><button class="main" id="sBack">Done</button></div>`;
    if (tab === "controls") drawCurve();
}
// a graphics effect's button: its value now, and "(auto)" while it follows the Graphics setting
const AA_NAMES = { traa: "TAA", smaa: "SMAA", fxaa: "FXAA", off: "off" };
function fxBtn(k, label) {
    const v = fxNow()[k], word = k === "aa" ? AA_NAMES[v] : v ? "on" : "off";
    return `<button id="sFx_${k}" class="alt">${label}: ${word}${save.fx[k] == null ? " (auto)" : ""}</button>`;
}
// auto → each value in turn → auto
const cycle = (vals, v) => v == null ? vals[0] : vals.indexOf(v) === vals.length - 1 ? null : vals[vals.indexOf(v) + 1];
function drawCurve() {
    const c = $("sCurve"); if (!c) return;
    const g = c.getContext("2d"), S = c.width, I = save.input, m = 16, w = S - 2 * m;
    g.clearRect(0, 0, S, S);
    g.strokeStyle = "rgba(255,255,255,.18)"; g.lineWidth = 1;
    for (let i = 0; i <= 4; i++) { const p = m + w * i / 4; g.beginPath(); g.moveTo(p, m); g.lineTo(p, S - m); g.moveTo(m, p); g.lineTo(S - m, p); g.stroke(); }
    g.strokeStyle = "rgba(255,255,255,.35)"; g.setLineDash([4, 4]); g.beginPath(); g.moveTo(m, S - m); g.lineTo(S - m, m); g.stroke(); g.setLineDash([]);
    const plot = (dead, col) => { g.strokeStyle = col; g.lineWidth = 3; g.beginPath(); for (let i = 0; i <= 60; i++) { const x = i / 60, y = shape(x, { dead, expo: I.expo, sens: I.sens }); const px = m + x * w, py = S - m - y * w; i ? g.lineTo(px, py) : g.moveTo(px, py); } g.stroke(); };
    plot(I.padDead, "rgba(120,200,255,.8)");
    plot(I.dead, "#ffc935");
    g.font = "600 12px Barlow, sans-serif"; g.fillStyle = "#ffc935"; g.fillText("stick", m + 4, m + 12); g.fillStyle = "rgba(120,200,255,.9)"; g.fillText("gamepad", m + 4, m + 26);
}
const set = (fn, rerender = true) => { fn(); persist(); syncToggles(); if (rerender) render(); };
$("setCard").addEventListener("click", async e => {
    const b = e.target.closest("button"); if (!b) return;
    const ds = b.dataset, I = save.input;
    if (ds.stab) { tab = ds.stab; note = ""; return render(); }
    if (ds.profile) return set(() => { save.profile = ds.profile; });
    switch (b.id) {
        case "sBack": return close();
        case "sMotion": return set(() => { const m = save.camera.motion; save.camera.motion = m >= 1 ? 0.5 : m > 0 ? 0 : 1; });
        case "sInv": case "sInv2": return set(() => { save.invert = !save.invert; });
        case "sHand": return set(() => { save.hand = save.hand === "left" ? "right" : "left"; applyLayout(); });
        case "sCurveReset": return set(() => Object.assign(I, { sens: 1, expo: 0.6, dead: 0, padDead: 0.12 }));
        case "sLayout": show(null); return startEdit(() => { show("pSettings"); render(); });
        case "sLayoutReset": return set(() => resetLayout());
        case "sTilt": {
            const want = !I.tilt, why = await enableTilt(want);
            note = why;
            return set(() => { I.tilt = want && !why; });
        }
        case "sCal": { const c = calibrateTilt(); note = c ? "Calibrated: the way you hold it now is level flight." : "No tilt readings yet: move the device a little and try again."; return set(() => { if (c) I.tiltCal = c; }); }
        case "sHap": return set(() => { I.haptics = !I.haptics; if (I.haptics && hapticsOn()) navigator.vibrate(30); });
        case "sGfx": return set(() => { save.gfx = save.gfx === "high" ? "balanced" : "high"; applyGfx(); if (land.length) refreshLand(true); });
        case "sStat": return set(() => { save.stats = !statsOn(); });
        case "sDev": return set(() => { save.dev = !devMode(); });
        case "sFx_aa": return set(() => { save.fx.aa = cycle(AA_KINDS, save.fx.aa); applyPost(); });
        case "sFx_ao": case "sFx_bloom": case "sFx_lens": case "sFx_clouds": { const k = b.id.slice(4); return set(() => { save.fx[k] = cycle([true, false], save.fx[k]); applyPost(); }); }
        case "sRen": save.renderer = usingWebGPU ? "webgl" : "webgpu"; persist(); return location.replace(location.pathname);
    }
});
const SLIDERS = { sSens: "sens", sExpo: "expo", sDead: "dead", sPadDead: "padDead", sTiltSens: "tiltSens" };
$("setCard").addEventListener("input", e => {
    const k = SLIDERS[e.target.id]; if (!k) return;
    save.input[k] = clamp(+e.target.value, +e.target.min, +e.target.max);
    const v = $(e.target.id + "V"); if (v) v.textContent = (FMT[k] || FMT.dead)(save.input[k]);
    drawCurve();
});
$("setCard").addEventListener("change", e => { if (SLIDERS[e.target.id]) persist(); });
// tilt steering stays on from one visit to the next (on iPhones the permission is asked again by the browser)
if (save.input.tilt) enableTilt(true).then(why => { note = why; });
// a gamepad connecting while the Gamepad tab is open shows up at once
addEventListener("gamepadconnected", () => { if (tab === "pad" && $("pSettings").classList.contains("on")) render(); });
addEventListener("gamepaddisconnected", () => { if (tab === "pad" && $("pSettings").classList.contains("on")) render(); });
export const settingsTab = t => { tab = t; render(); };
