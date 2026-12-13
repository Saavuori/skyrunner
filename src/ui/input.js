import { $, clamp, smooth } from "../util.js";
import { save } from "../progress.js";
import { groundAt } from "../world/jobs.js";
import { camera } from "../render/graphics.js";
import { _f, st } from "../flight/physics.js";
import { pauseGame, play, state } from "../game.js";

// ---------- input ----------
export const keys = {}, ctl = { e: 0, a: 0, r: 0 }, stick = { x: 0, y: 0, id: null };
export let brakeOn = false;
addEventListener("keydown", e => {
    if (e.repeat) { keys[e.code] = true; return; }
    keys[e.code] = true;
    if (e.code.startsWith("Arrow") || e.code === "Space") e.preventDefault();
    if (state === "fly") {
        if (e.code === "KeyF") cycleFlaps();
        if (e.code === "KeyB" || e.code === "KeyX") brakeOn = !brakeOn;
        if (e.code === "KeyC" || e.code === "KeyV") toggleView();
        if (e.code === "KeyP" || e.code === "Escape") pauseGame();
    } else if (state === "menu" && e.code === "Enter" && $("pMenu").classList.contains("on")) play();   // not while loading
});
addEventListener("keyup", e => { keys[e.code] = false; });
addEventListener("blur", () => { for (const k in keys) keys[k] = false; });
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
thrEl.addEventListener("pointerdown", e => { thrId = e.pointerId; thrEl.setPointerCapture(e.pointerId); thrY0 = e.clientY; thr0 = st.thr; e.preventDefault(); });
thrEl.addEventListener("pointermove", e => { if (e.pointerId === thrId) st.thr = clamp(thr0 + (thrY0 - e.clientY) / (thrEl.clientHeight * 0.85), 0, 1); });
thrEl.addEventListener("pointerup", () => thrId = null); thrEl.addEventListener("pointercancel", () => thrId = null);
const bBrake = $("bBrake");
bBrake.addEventListener("click", () => { brakeOn = !brakeOn; });
$("bFlap").addEventListener("click", () => cycleFlaps());
// trim: hold a button (or [ and ] on a keyboard) to wind the trim; with assists off it is how you take the load off the stick
const trimIn = { up: 0, dn: 0 };
for (const [id, k] of [["bTrimUp", "up"], ["bTrimDn", "dn"]]) {
    const b = $(id), off = () => { trimIn[k] = 0; b.classList.remove("act"); };
    b.addEventListener("pointerdown", e => { trimIn[k] = 1; b.classList.add("act"); b.setPointerCapture(e.pointerId); e.preventDefault(); });
    b.addEventListener("pointerup", off); b.addEventListener("pointercancel", off);
}
// rudder bar: slide left or right from wherever you touch it; it springs back to centre
const rudEl = $("rud"), rudKnob = $("rudknob");
let rudId = null, rudX0 = 0, rudIn = 0;
rudEl.addEventListener("pointerdown", e => { rudId = e.pointerId; rudEl.setPointerCapture(e.pointerId); rudX0 = e.clientX; rudIn = 0; e.preventDefault(); });
rudEl.addEventListener("pointermove", e => { if (e.pointerId !== rudId) return; rudIn = clamp((e.clientX - rudX0) / 60, -1, 1); rudKnob.style.transform = `translateX(${rudIn * (rudEl.clientWidth / 2 - 24)}px)`; });
const relRud = e => { if (e.pointerId !== rudId) return; rudId = null; rudIn = 0; rudKnob.style.transform = ""; };
rudEl.addEventListener("pointerup", relRud); rudEl.addEventListener("pointercancel", relRud);
$("pause").addEventListener("click", () => pauseGame());
export function cycleFlaps() { st.flaps = (st.flaps + 1) % 3; $("bFlap").textContent = "Flaps " + ["0", "10°", "30°"][st.flaps]; $("bFlap").classList.toggle("act", st.flaps > 0); }
export let view = 0;
function toggleView() { view = 1 - view; camera.near = view ? 0.15 : 1; camera.updateProjectionMatrix(); }
export function readControls(dt) {
    const k = keys, inv = save.invert ? -1 : 1;
    const ke = (k.ArrowDown || k.KeyS ? 1 : 0) - (k.ArrowUp || k.KeyW ? 1 : 0);
    const ka = (k.ArrowRight || k.KeyD ? 1 : 0) - (k.ArrowLeft || k.KeyA ? 1 : 0);
    const curve = v => Math.sign(v) * Math.abs(v) ** 1.6;
    const te = clamp(ke + curve(stick.y), -1, 1) * inv, ta = clamp(ka + curve(stick.x), -1, 1);
    // assists coordinate the rudder with the stick (and steer the nosewheel with it on the ground)
    let tr = (k.KeyE ? 1 : 0) - (k.KeyQ ? 1 : 0) + rudIn + (save.assist ? ta * (st.wheels > 0 ? 0.8 : 0.35) : 0);
    // assists kick out the crab: in the last few metres before touchdown the rudder turns the nose onto the
    // way the plane is actually moving over the ground, so the wheels meet the runway rolling straight
    if (save.assist && st.wheels === 0 && st.airT > 1 && st.vel.y < 0.5) {
        const agl = st.pos.y - 1.55 - Math.max(0, groundAt(st.pos.x, st.pos.z)), gs = Math.hypot(st.vel.x, st.vel.z);
        if (agl < 8 && gs > 10) {
            _f.set(0, 0, -1).applyQuaternion(st.q);
            const fl = Math.hypot(_f.x, _f.z) || 1, right = (_f.x * st.vel.z - _f.z * st.vel.x) / (fl * gs);
            tr += clamp(right * 8, -0.8, 0.8) * smooth(8, 3, agl);
        }
    }
    tr = clamp(tr, -1, 1);
    const s = Math.min(1, dt * 7);
    ctl.e += (te - ctl.e) * s; ctl.a += (ta - ctl.a) * s; ctl.r += (tr - ctl.r) * s;
    if (k.ShiftLeft || k.ShiftRight || k.PageUp || k.Equal) st.thr = Math.min(1, st.thr + dt * 0.6);
    if (k.ControlLeft || k.ControlRight || k.PageDown || k.Minus) st.thr = Math.max(0, st.thr - dt * 0.6);
    st.brake = brakeOn || !!k.Space;
    st.spoil = st.brake ? 1 : 0;
    // trim sets the angle of attack, and so the speed, the plane flies at hands-off. Assists trim for you: a pitch
    // input held for a while becomes the new hands-off attitude, and the trim winds back to neutral on the ground.
    // Without assists the trim stays where you leave it, and you wind it yourself.
    const V = st.vel.length(), tm = (trimIn.up || k.BracketRight ? 1 : 0) - (trimIn.dn || k.BracketLeft ? 1 : 0);
    if (tm) st.trim = clamp(st.trim + tm * dt * 0.25, -0.5, 0.3);
    else if (save.assist && V > 20) st.trim = clamp(st.trim + ctl.e * dt * 0.35, -0.5, 0.3);
    else if (save.assist && st.wheels > 0) st.trim *= Math.max(0, 1 - dt);
    bBrake.classList.toggle("act", st.brake);
    const air = st.wheels === 0 && st.airT > 1;
    if (air !== bBrake.classList.contains("air")) { bBrake.classList.toggle("air", air); bBrake.textContent = air ? "Air brake" : "Brake"; }
}

// other modules can read these, but only this one can assign them: they go through these setters
export function setBrakeOn(v) { brakeOn = v; }
