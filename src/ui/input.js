import { $, clamp, smooth } from "../util.js";
import { FREE, SP, profile, save } from "../progress.js";
import { flyNow } from "./freefly.js";
import { groundAt } from "../world/jobs.js";
import { _f, st } from "../flight/physics.js";
import { cycleGear } from "../flight/hull.js";
import { openFlightMap, pauseGame, play, resumeGame, state } from "../game.js";
import { cycleCam, directorNext, lookPad } from "../render/cameras.js";
import { shape, shape2 } from "./curves.js";
import { pad, pollPad } from "./gamepad.js";
import { padHooks, padNav } from "./padnav.js";
import { tilt } from "./tilt.js";
import { applyLayout, edit } from "./layout.js";
import { auto, autoStep } from "./auto.js";
import { atlasOn } from "./atlas.js";

// ---------- input ----------
// Keyboard, the touch controls, a gamepad (ui/gamepad.js) and tilt (ui/tilt.js), mixed into one set of control
// inputs `ctl` for the physics. The stick, gamepad and tilt go through the curve in the settings (ui/curves.js:
// dead zone, softer centre, sensitivity); the control profile (src/data/profiles.js) decides what the game adds on
// top: coordinated rudder, a turn coordinator, de-crabbing before touchdown, automatic trim. The flaps and the air brakes
// work themselves in every profile (ui/auto.js); the wheel brakes are the player's: Space, #bBrake or the gamepad's button.
export const keys = {}, ctl = { e: 0, a: 0, r: 0 }, stick = { x: 0, y: 0, id: null };
// where the pilot's hands put the controls this frame; the surfaces (ctl) follow in the physics steps (controlStep)
const aim = { e: 0, a: 0, r: 0, trim: 0 };
// a place to type in: its keys are its own
const typing = t => !!(t && t.closest && t.closest("input:not([type=range],[type=checkbox],[type=radio],[type=button],[type=file]),textarea,[contenteditable]"));
addEventListener("keydown", e => {
    if (e.code === "Space" && typing(e.target)) return;
    if (e.repeat) { keys[e.code] = true; if (e.code === "Space") e.preventDefault(); return; }
    keys[e.code] = true;
    // (but not from a name being typed: ui/challenges.js)
    if ((e.code.startsWith("Arrow") || e.code === "Space") && !(e.target.matches && e.target.matches("input[type=text],input:not([type])"))) e.preventDefault();
    if (state === "fly") {
        if (e.code === "KeyG") cycleGear();
        if (e.code === "KeyC" || e.code === "KeyV") cycleCam(e.shiftKey ? -1 : 1);
        if (e.code === "KeyP" || e.code === "Escape") pauseGame();
        if (e.code === "KeyM") openFlightMap();
    // (in free flying Enter flies from the chooser too, but not when it is meant for a button or a list there)
    } else if (FREE && e.code === "Enter" && e.target.closest && e.target.closest("button,select,summary,input")) return;
    else if (FREE && e.code === "Enter" && $("pFly").classList.contains("on") && !atlasOn()) flyNow();
    else if (!FREE && state === "menu" && e.code === "Enter" && $("pMenu").classList.contains("on")) play();   // not while loading (free flying: ui/title.js)
});
// (a button that has the focus is pressed as Space comes up: not in flight, where Space is the brake)
addEventListener("keyup", e => { keys[e.code] = false; if (e.code === "Space" && state === "fly") e.preventDefault(); });
addEventListener("blur", () => { for (const k in keys) keys[k] = false; brakeOff(); });
// closing or reloading the page in the middle of a flight asks first (the browser's own question)
addEventListener("beforeunload", e => { if (state !== "fly" || st.parked) return; for (const k in keys) keys[k] = false; e.preventDefault(); e.returnValue = true; });
// a computer with a mouse: the touch controls hide (style.css body.mouse) until the screen is touched
if (matchMedia("(pointer: fine)").matches) {
    document.body.classList.add("mouse");
    addEventListener("pointerdown", function touched(e) { if (e.pointerType !== "touch") return; document.body.classList.remove("mouse"); removeEventListener("pointerdown", touched, true); restRing(); applyLayout(); }, true);
}
// steering: a floating stick anywhere in the steering zone; the touch point becomes the centre
const padEl = $("pad"), ring = $("ring"), knob = $("knob"), STICK_R = 52;
let stickO = { x: 0, y: 0 };
export function restRing() {
    const b = padEl.getBoundingClientRect(), right = save.hand !== "left";
    const x = right ? b.width - Math.min(110, b.width * 0.45) : Math.min(110, b.width * 0.45), y = b.height - 96;
    ring.style.transform = `translate(${x}px,${y}px)`;
}
function moveStick(e) {
    let x = (e.clientX - stickO.x) / STICK_R, y = (e.clientY - stickO.y) / STICK_R;
    const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
    stick.x = x; stick.y = y;
    knob.style.transform = `translate(${x * STICK_R}px,${y * STICK_R}px)`;
}
padEl.addEventListener("pointerdown", e => {
    if (stick.id !== null) return;
    stick.id = e.pointerId; padEl.setPointerCapture(e.pointerId);
    const b = padEl.getBoundingClientRect();
    stickO = { x: e.clientX, y: e.clientY };
    ring.style.transform = `translate(${e.clientX - b.left}px,${e.clientY - b.top}px)`;
    ring.classList.add("live");
    moveStick(e); e.preventDefault();
});
padEl.addEventListener("pointermove", e => { if (e.pointerId === stick.id) moveStick(e); });
const releaseStick = e => { if (e.pointerId !== stick.id) return; stick.id = null; stick.x = stick.y = 0; knob.style.transform = ""; ring.classList.remove("live"); restRing(); };
padEl.addEventListener("pointerup", releaseStick); padEl.addEventListener("pointercancel", releaseStick);
// throttle: drag up or down from wherever you touch it, so the thumb never has to find the fill edge
const thrEl = $("thr");
let thrId = null, thrY0 = 0, thr0 = 0;
// (its percentage shows while the thumb is on it)
thrEl.addEventListener("pointerdown", e => { thrId = e.pointerId; thrEl.setPointerCapture(e.pointerId); thrY0 = e.clientY; thr0 = st.thr; thrEl.classList.add("live"); e.preventDefault(); });
thrEl.addEventListener("pointermove", e => { if (e.pointerId === thrId) st.thr = clamp(thr0 + (thrY0 - e.clientY) / (thrEl.getBoundingClientRect().height * 0.85), 0, 1); });
const relThr = () => { thrId = null; thrEl.classList.remove("live"); };
thrEl.addEventListener("pointerup", relThr); thrEl.addEventListener("pointercancel", relThr);
$("bGear").addEventListener("click", () => cycleGear());
// the wheel brakes on a touch screen: on for as long as the thumb is on the button
const brakeEl = $("bBrake");
let brakeId = null;
function brakeOff() { brakeId = null; brakeEl.classList.remove("act"); }
brakeEl.addEventListener("pointerdown", e => { brakeId = e.pointerId; brakeEl.classList.add("act"); try { brakeEl.setPointerCapture(e.pointerId); } catch (err) {} e.preventDefault(); });
for (const t of ["pointerup", "pointercancel", "lostpointercapture"]) brakeEl.addEventListener(t, e => { if (e.pointerId === brakeId) brakeOff(); });
brakeEl.addEventListener("contextmenu", e => e.preventDefault());
// trim: hold a button (or [ and ] on a keyboard) to wind the trim; with assists off it is how you take the load off the stick
const trimIn = { up: 0, dn: 0 };
for (const [id, k] of [["bTrimUp", "up"], ["bTrimDn", "dn"]]) {
    const b = $(id), off = () => { trimIn[k] = 0; b.classList.remove("act"); };
    b.addEventListener("pointerdown", e => { trimIn[k] = 1; b.classList.add("act"); b.setPointerCapture(e.pointerId); e.preventDefault(); });
    b.addEventListener("pointerup", off); b.addEventListener("pointercancel", off);
}
// yaw bar (the rudder): slide left or right from wherever you touch it; it springs back to centre
const rudEl = $("rud"), rudKnob = $("rudknob");
let rudId = null, rudX0 = 0, rudIn = 0;
rudEl.addEventListener("pointerdown", e => { rudId = e.pointerId; rudEl.setPointerCapture(e.pointerId); rudX0 = e.clientX; rudIn = 0; e.preventDefault(); });
rudEl.addEventListener("pointermove", e => { if (e.pointerId !== rudId) return; rudIn = clamp((e.clientX - rudX0) / 60, -1, 1); rudKnob.style.transform = `translateX(${rudIn * (rudEl.clientWidth / 2 - 24)}px)`; });
const relRud = e => { if (e.pointerId !== rudId) return; rudId = null; rudIn = 0; rudKnob.style.transform = ""; };
rudEl.addEventListener("pointerup", relRud); rudEl.addEventListener("pointercancel", relRud);
$("pause").addEventListener("click", () => pauseGame());
$("bCam").addEventListener("click", () => { if (state === "fly" || state === "paused") cycleCam(1); });
// (A also presses the marked button in a menu, ui/padnav.js: held on from there into the flight it is not the brake)
let padA = false;
// once a frame in every state: the gamepad's buttons (pause and resume work in the menu and paused too)
export function pollInput() {
    const P = pollPad(), dz = v => Math.abs(v) < 0.18 ? 0 : v;
    padA = P.brake && (padA || state !== "fly");
    lookPad(P.connected && state === "fly" ? dz(P.lookX) : 0, P.connected && state === "fly" ? dz(P.lookY) : 0);
    for (const a of P.pressed) {
        if (a === "pause") { if (state === "fly") pauseGame(); else if (state === "paused") resumeGame(); else if (state === "menu" && $("pMenu").classList.contains("on")) { if (padHooks.start) padHooks.start(); else play(); } }
        else if (state === "fly") {
            if (a === "gear") cycleGear();
            else if (a === "camera") cycleCam(1);
            else if (a === "cameraBack") cycleCam(-1);
        } else if (state === "replay" && a === "camera") directorNext();
    }
    padNav();   // the menus and the map, while one is up
}
// the control surfaces follow the pilot's hands with a short lag (about 0.14 s), and the trim winds. Stepped with the
// physics (tick.js), so both are the same at any frame rate and the surfaces move smoothly between frames. So do the
// flaps and the air brakes, which work themselves, and the brakes.
export function controlStep(h) {
    autoStep(h);
    const s = Math.min(1, h * 7);
    ctl.e += (aim.e - ctl.e) * s; ctl.a += (aim.a - ctl.a) * s; ctl.r += (aim.r - ctl.r) * s;
    // trim sets the angle of attack, and so the speed, the plane flies at hands-off. Arcade trims for you: a pitch
    // input held for a while becomes the new hands-off attitude, and the trim winds back to neutral on the ground.
    // In Pilot and Simulation the trim stays where you leave it, and you wind it yourself.
    const P = profile(), afloat = SP.hull && st.afloat;
    // (a jet's stick asks for a load factor, hands off is straight on: there is nothing to trim)
    if (SP.jet) st.trim = 0;
    else if (aim.trim) st.trim = clamp(st.trim + aim.trim * h * 0.25, -0.5, 0.3);
    // (only within about 60° of upright: it trims for the attitude you fly, not for flying on your back or a wingtip)
    else if (P.autoTrim && SP.spin && st.alpha > 0.2) st.trim *= Math.max(0, 1 - 2 * h);   // (stalled, an aerobatic aircraft's goes back to neutral, or it would stay in its spin with the stick let go)
    else if (P.autoTrim && st.vel.length() > 20 && !afloat && 1 - 2 * (st.q.x * st.q.x + st.q.z * st.q.z) > 0.5) st.trim = clamp(st.trim + ctl.e * h * 0.35, -0.5, 0.3);
    else if (P.autoTrim && (st.wheels > 0 || afloat)) st.trim *= Math.max(0, 1 - h);
}
export function readControls(dt) {
    const k = keys, inv = save.invert ? -1 : 1, P = profile(), I = save.input, editing = edit.on;
    const ke = (k.ArrowDown || k.KeyS ? 1 : 0) - (k.ArrowUp || k.KeyW ? 1 : 0);
    const ka = (k.ArrowRight || k.KeyD ? 1 : 0) - (k.ArrowLeft || k.KeyA ? 1 : 0);
    // the touch stick, the gamepad's left stick and the tilt, each through the curve (the keys stay all or nothing)
    const C = { dead: I.dead, expo: I.expo, sens: I.sens };
    const [sx, sy] = editing ? [0, 0] : shape2(stick.x, stick.y, C);
    const [gx, gy] = pad.connected ? shape2(pad.x, pad.y, Object.assign({}, C, { dead: I.padDead })) : [0, 0];
    const tk = I.tiltSens || 1, tx = tilt.on ? shape(clamp(tilt.x * tk, -1, 1), Object.assign({}, C, { dead: Math.max(0.04, I.dead) })) : 0, ty = tilt.on ? shape(clamp(tilt.y * tk, -1, 1), Object.assign({}, C, { dead: Math.max(0.04, I.dead) })) : 0;
    const te = clamp(ke + sy + gy + ty, -1, 1) * inv, ta = clamp(ka + sx + gx + tx, -1, 1);
    // Arcade coordinates the rudder with the stick (and steers the nosewheel with it on the ground)
    const own = clamp((k.KeyE ? 1 : 0) - (k.KeyQ ? 1 : 0) + (editing ? 0 : rudIn) + pad.rudder, -1, 1);   // the pilot's own feet
    let tr = own + ta * (st.wheels > 0 || (SP.hull && st.afloat) ? P.groundSteer : P.coordRudder);
    const agl = st.pos.y - 1.55 - Math.max(0, groundAt(st.pos.x, st.pos.z));
    // and flies balanced turns by itself: rudder against any sideslip, fading out low down, where de-crabbing takes over
    // (it gives way as far as the pilot uses the rudder: it would hold the nose against the yaw bar. An aerobatic
    // aircraft's pilot who holds the rudder over means it: a spin, a sideslip)
    const over = SP.spin && Math.abs(tr) > 0.6;
    if (P.turnCoord && !over && st.wheels === 0 && st.airT > 1 && st.ias > 15) tr += (1 - Math.abs(own)) * clamp(P.turnCoord * (st.beta || 0), -0.8, 0.8) * smooth(8, 15, agl);
    // and kicks out the crab: in the last few metres before touchdown the rudder turns the nose onto the
    // way the plane is actually moving over the ground, so the wheels meet the runway rolling straight
    if (P.decrab && st.wheels === 0 && st.airT > 1 && st.vel.y < 0.5) {
        const gs = Math.hypot(st.vel.x, st.vel.z);
        if (agl < 8 && gs > 10) {
            _f.set(0, 0, -1).applyQuaternion(st.q);
            const fl = Math.hypot(_f.x, _f.z) || 1, right = (_f.x * st.vel.z - _f.z * st.vel.x) / (fl * gs);
            tr += clamp(right * 16, -1, 1) * smooth(8, 3, agl);
        }
    }
    aim.e = te; aim.a = ta; aim.r = clamp(tr, -1, 1);
    auto.pedal = state === "fly" && !editing && !!(k.Space || brakeId !== null || pad.brake && !padA);
    // (no Ctrl: with W, S or D it is the browser's own shortcut, and Ctrl+W closes the page; a page cannot stop that)
    if (k.KeyR || k.ShiftLeft || k.ShiftRight || k.PageUp || k.Equal) st.thr = Math.min(1, st.thr + dt * 0.6);
    if (k.KeyF || k.PageDown || k.Minus) st.thr = Math.max(0, st.thr - dt * 0.6);
    // the gamepad's triggers: throttle up and down, faster the harder they are pressed
    if (pad.thrUp > 0.05) st.thr = Math.min(1, st.thr + dt * 0.8 * pad.thrUp);
    if (pad.thrDown > 0.05) st.thr = Math.max(0, st.thr - dt * 0.8 * pad.thrDown);
    aim.trim = clamp((trimIn.up || k.BracketRight ? 1 : 0) - (trimIn.dn || k.BracketLeft ? 1 : 0) + pad.trim, -1, 1);
}
