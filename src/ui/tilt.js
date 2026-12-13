import { clamp } from "../util.js";
import { save } from "../progress.js";

// ---------- tilt steering ----------
// Optional: steer by tilting the phone. Turning it like a steering wheel banks the plane; tipping its top edge away
// from you pushes the nose down and towards you pulls it up. Calibrate stores how you like to hold it as the centre.
// iPhones ask the player's permission first (DeviceOrientationEvent.requestPermission, from a tap).
//   tilt.x, tilt.y: the stick the tilt makes, -1..1 each (x + banks right, y + pulls back), before the curve
export const tilt = { on: false, x: 0, y: 0, roll: 0, pitch: 0, seen: false, note: "" };
const RANGE = { roll: 0.5, pitch: 0.4 };   // radians of tilt for full deflection (about 29° and 23°)
// the phone's up direction in the screen's own frame (x right, y up, z out of the screen), from the browser's
// orientation angles and the screen's rotation; then the bank (turned like a wheel) and the tip (top edge away)
export function tiltAngles(beta, gamma, screenAngle = 0) {
    const b = beta * Math.PI / 180, g = gamma * Math.PI / 180, a = screenAngle * Math.PI / 180;
    const ux = -Math.sin(g) * Math.cos(b), uy = Math.sin(b), uz = Math.cos(g) * Math.cos(b);
    const sx = ux * Math.cos(a) - uy * Math.sin(a), sy = ux * Math.sin(a) + uy * Math.cos(a);
    return { roll: Math.atan2(-sx, Math.hypot(sy, uz)), pitch: Math.atan2(uz, sy) };
}
function onOrient(e) {
    if (e.beta == null || e.gamma == null) return;
    const ang = screen.orientation && typeof screen.orientation.angle === "number" ? screen.orientation.angle : (window.orientation || 0);
    const t = tiltAngles(e.beta, e.gamma, ang);
    tilt.roll = t.roll; tilt.pitch = t.pitch; tilt.seen = true;
    const cal = (save.input && save.input.tiltCal) || { roll: 0, pitch: 0.6 };
    tilt.x = clamp((t.roll - cal.roll) / RANGE.roll, -1, 1);
    tilt.y = clamp(-(t.pitch - cal.pitch) / RANGE.pitch, -1, 1);
}
// start or stop listening; resolves to "" when on, or why it couldn't be
export async function enableTilt(want) {
    if (!want) { tilt.on = false; tilt.x = tilt.y = 0; removeEventListener("deviceorientation", onOrient); return ""; }
    if (typeof DeviceOrientationEvent === "undefined") return "This device has no tilt sensor the browser can read.";
    if (typeof DeviceOrientationEvent.requestPermission === "function") {
        try { if (await DeviceOrientationEvent.requestPermission() !== "granted") return "Motion access was refused. Allow it in Settings › Safari › Motion & Orientation Access."; }
        catch (e) { return "Motion access needs a tap: try the button again."; }
    }
    tilt.on = true;
    addEventListener("deviceorientation", onOrient);
    return "";
}
// the way the phone is held now becomes the centre
export function calibrateTilt() { return tilt.seen ? { roll: tilt.roll, pitch: tilt.pitch } : null; }
