import { clamp } from "../util.js";
import { FREE, SP, save } from "../progress.js";
import { frameOf } from "../plane/frame.js";
import { panelTex, pctx } from "../plane/model.js";
import { CHT, st } from "../flight/physics.js";
import { gearWrong } from "../flight/hull.js";

// ---------- the instrument panel (cockpit view) ----------
function gauge(cx, cy, r, title) {
    const g = pctx;
    g.fillStyle = "#0d0e10"; g.beginPath(); g.arc(cx, cy, r, 0, 6.2832); g.fill();
    g.strokeStyle = "#55595f"; g.lineWidth = 6; g.stroke();
    g.fillStyle = "#c9cdd2"; g.font = "bold 15px Arial"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(title, cx, cy + r * 0.55);
}
function needle(cx, cy, len, a, w = 5) { const g = pctx; g.strokeStyle = "#f2f2f2"; g.lineWidth = w; g.lineCap = "round"; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.sin(a) * len, cy - Math.cos(a) * len); g.stroke(); }
function ticks(cx, cy, r, from, to, n, labels) {
    const g = pctx; g.strokeStyle = "#e6e6e6"; g.fillStyle = "#e6e6e6"; g.font = "bold 17px Arial"; g.textAlign = "center"; g.textBaseline = "middle";
    for (let i = 0; i <= n; i++) { const a = from + (to - from) * i / n; g.lineWidth = i % 2 ? 2 : 3; g.beginPath(); g.moveTo(cx + Math.sin(a) * r * 0.82, cy - Math.cos(a) * r * 0.82); g.lineTo(cx + Math.sin(a) * r * 0.95, cy - Math.cos(a) * r * 0.95); g.stroke(); if (labels && i % 2 === 0) g.fillText(labels(i), cx + Math.sin(a) * r * 0.66, cy - Math.cos(a) * r * 0.66); }
}
// The flying boat's panel, laid out like a car's: one big dial in the middle, the angle of attack, with a little wing
// that tilts against the air. Green is flying, yellow is slow, red is where the wing gives up; the marks on it are
// where to hold it for the climb and on the approach. Airspeed and attitude stand on its left, height and power on
// its right, and under them the wheels, flaps, trim, fuel and engine heat.
export const AOA = { slow: 9.5, stall: 12.5, hold: 7.5, max: 18 };
function drawBoat(kt, alt, fpm, pitch, roll) {
    const g = pctx, TAU = 6.2832, face = "#101416", fly = st.airT > 0.3 && st.ias > 8, a = fly ? st.alpha * 57.3 : 0;
    const bg = g.createLinearGradient(0, 0, 0, 300); bg.addColorStop(0, "#30373a"); bg.addColorStop(1, "#1c2123"); g.fillStyle = bg; g.fillRect(0, 0, 1024, 300);
    const dial = (x, y, r) => { g.fillStyle = face; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); g.strokeStyle = "#5c676b"; g.lineWidth = 4; g.stroke(); };
    const arc = (x, y, r, a0, a1, c, w) => { g.strokeStyle = c; g.lineWidth = w; g.lineCap = "butt"; g.beginPath(); g.arc(x, y, r, a0 - Math.PI / 2, a1 - Math.PI / 2); g.stroke(); };
    const text = (t, x, y, px, c = "#e9ecec", al = "center") => { g.fillStyle = c; g.font = `bold ${px}px Arial`; g.textAlign = al; g.textBaseline = "middle"; g.fillText(t, x, y); };
    // the angle of attack: the scale runs up the left side, from the bottom (0) to past the top
    const cx = 512, cy = 150, R = 140, A = d => -2.35 + clamp(d, -4, AOA.max) / AOA.max * 3.0;
    dial(cx, cy, R);
    arc(cx, cy, R - 17, A(0), A(AOA.slow), "#27b45a", 22); arc(cx, cy, R - 17, A(AOA.slow), A(AOA.stall), "#efc22c", 22); arc(cx, cy, R - 17, A(AOA.stall), A(AOA.max), "#e23a2d", 22);
    for (let d = 0; d <= 18; d += 3) { const t = A(d); g.strokeStyle = "#0b0e0f"; g.lineWidth = 3; g.beginPath(); g.moveTo(cx + Math.sin(t) * (R - 28), cy - Math.cos(t) * (R - 28)); g.lineTo(cx + Math.sin(t) * (R - 6), cy - Math.cos(t) * (R - 6)); g.stroke(); }
    // where to hold it: a white wedge at the approach's angle
    { const t = A(AOA.hold); g.save(); g.translate(cx + Math.sin(t) * (R - 32), cy - Math.cos(t) * (R - 32)); g.rotate(t); g.fillStyle = "#fff"; g.beginPath(); g.moveTo(0, -8); g.lineTo(-9, 9); g.lineTo(9, 9); g.fill(); g.restore(); }
    const col = !fly ? "#77838a" : a > AOA.stall ? "#ff5747" : a > AOA.slow ? "#ffd23c" : "#f4f6f6";
    // the little wing, tilted to the air (the air comes from the left), and its pointer on the scale
    g.save(); g.translate(cx + 14, cy + 2); g.rotate(clamp(a, -6, AOA.max) / 57.3 * 1.9);
    g.fillStyle = col; g.beginPath(); g.moveTo(-70, 0); g.quadraticCurveTo(-58, -22, -14, -20); g.quadraticCurveTo(36, -14, 74, 4); g.quadraticCurveTo(20, 6, -40, 8); g.quadraticCurveTo(-66, 9, -70, 0); g.fill(); g.restore();
    if (fly) { const t = A(a); g.strokeStyle = col; g.lineWidth = 7; g.lineCap = "round"; g.beginPath(); g.moveTo(cx + Math.sin(t) * 78, cy - Math.cos(t) * 78); g.lineTo(cx + Math.sin(t) * (R - 8), cy - Math.cos(t) * (R - 8)); g.stroke(); }
    text("ANGLE OF ATTACK", cx + 6, cy + 52, 14, "#a9b4b8"); text(fly ? (a > AOA.stall ? "LOWER THE NOSE" : a > AOA.slow ? "SLOW" : Math.round(a) + "°") : st.afloat ? "ON THE WATER" : "ON THE GROUND", cx + 6, cy + 80, fly && a <= AOA.slow ? 28 : 17, col);
    // airspeed, and the attitude beside it
    const r = 80, ry = 94, asA = k => -2.5 + clamp(k, 0, 120) / 120 * 5;
    dial(92, ry, r); arc(92, ry, r - 6, asA(38), asA(75), "#e9ecec", 5); arc(92, ry, r - 12, asA(43), asA(100), "#27b45a", 6); arc(92, ry, r - 12, asA(100), asA(120), "#efc22c", 6);
    for (let k = 0; k <= 120; k += 20) { const t = asA(k); text(k, 92 + Math.sin(t) * 50, ry - Math.cos(t) * 50, 15, "#c9d0d3"); }
    needle(92, ry, 62, asA(kt), 5); text(Math.round(kt), 92, ry + 38, 24); text("KNOTS", 92, ry + 58, 11, "#a9b4b8");
    g.save(); g.beginPath(); g.arc(268, ry, r, 0, TAU); g.clip(); g.translate(268, ry); g.rotate(-roll); g.translate(0, pitch * 150);
    g.fillStyle = "#4b9fd0"; g.fillRect(-260, -300, 520, 300); g.fillStyle = "#1d6f78"; g.fillRect(-260, 0, 520, 300); g.strokeStyle = "#fff"; g.lineWidth = 3; g.beginPath(); g.moveTo(-260, 0); g.lineTo(260, 0); g.stroke();
    g.lineWidth = 2; for (const p of [-20, -10, 10, 20]) { const y = -p / 57.3 * 150; g.beginPath(); g.moveTo(-20, y); g.lineTo(20, y); g.stroke(); } g.restore();
    g.strokeStyle = "#ff7a4d"; g.lineWidth = 5; g.lineCap = "round"; g.beginPath(); g.moveTo(218, ry); g.lineTo(252, ry); g.lineTo(268, ry + 10); g.lineTo(284, ry); g.lineTo(318, ry); g.stroke(); g.strokeStyle = "#5c676b"; g.lineWidth = 4; g.beginPath(); g.arc(268, ry, r, 0, TAU); g.stroke();
    // height, with the climb in figures; power
    dial(756, ry, r); for (let k = 0; k < 10; k++) { const t = k / 10 * TAU; text(k, 756 + Math.sin(t) * 62, ry - Math.cos(t) * 62, 15, "#c9d0d3"); }
    needle(756, ry, 34, alt / 10000 * TAU, 7); needle(756, ry, 56, (alt % 1000) / 1000 * TAU, 4); text(Math.round(alt / 10) * 10 + " FT", 756, ry + 36, 15);
    const rA = q => -2.4 + clamp(q, 0, 6) / 6 * 4.8, rpm = st.fuel > 0 ? 1.6 + st.rpm * 3.9 : 0;
    dial(932, ry, r); arc(932, ry, r - 8, rA(1.4), rA(5.2), "#27b45a", 7); arc(932, ry, r - 8, rA(5.2), rA(5.8), "#efc22c", 7);
    for (let k = 0; k <= 6; k++) text(k, 932 + Math.sin(rA(k)) * 52, ry - Math.cos(rA(k)) * 52, 15, "#c9d0d3");
    needle(932, ry, 60, rA(rpm), 5); text("RPM x1000", 932, ry + 52, 11, "#a9b4b8");
    // the row below: bars, and the wheels as three lights and a word
    const box = (x, w) => { g.fillStyle = face; g.fillRect(x, 190, w, 100); };
    const bar = (x, y, w, title, v, c, marks = []) => { text(title, x, y - 11, 12, "#a9b4b8", "left"); g.fillStyle = "#363f43"; g.fillRect(x, y, w, 11); g.fillStyle = c; g.fillRect(x, y, w * clamp(v, 0, 1), 11); g.fillStyle = "#fff"; for (const m of marks) g.fillRect(x + m * w - 1, y - 2, 2, 15); };
    box(14, 158); bar(24, 218, 138, st.flapPos < 0.05 ? "FLAPS UP" : st.flapPos < 1.5 ? "FLAPS 10°" : "FLAPS 30°", st.flapPos / 2, "#58c7cc", [0.5]);
    bar(24, 262, 138, "TRIM", (st.trim + 0.5) / 0.8, "#58c7cc", [0.625]);
    box(184, 176);
    const up = st.gear < 0.02, down = st.gear > 0.98, H = SP.hull, wrong = H && gearWrong(H), gc = wrong ? "#ff5747" : up ? "#5aa9ff" : down ? "#3fd273" : "#efc22c";
    text(up ? "WHEELS UP" : down ? "WHEELS DOWN" : "WHEELS MOVING", 272, 208, 16, gc); text(wrong ? "CHECK WHEELS" : up ? "FOR WATER" : down ? "FOR LAND" : "", 272, 228, 12, gc);
    for (const [x, y] of [[272, 246], [244, 266], [300, 266]]) { g.fillStyle = down ? "#3fd273" : up ? "#24425e" : "#efc22c"; g.beginPath(); g.arc(x, y, 8, 0, TAU); g.fill(); }
    if (st.wrud > 0.5) text("WATER RUDDER", 272, 283, 11, "#58c7cc");
    const low = st.fuel < SP.cap * 0.2; box(664, 176); bar(674, 218, 156, "FUEL " + st.fuel.toFixed(1) + " L", st.fuel / SP.cap, low ? "#ff5747" : "#3fd273", [0.2]);
    text((fpm >= 0 ? "▲ " : "▼ ") + Math.round(Math.abs(fpm) / 10) * 10, 752, 252, 20, fpm < -900 ? "#ffd23c" : "#e9ecec"); text("FEET A MINUTE", 752, 273, 11, "#a9b4b8");
    box(852, 158); const hot = st.cht > CHT.red; bar(862, 218, 138, "ENGINE " + Math.round(st.cht) + "°C", (st.cht - 50) / 230, hot ? "#ff5747" : "#3fd273", [0.85]);
    [[st.cargo > 0, "CARGO", "#ffc935"], [st.brake, "BRAKE", "#ff7a4d"]].slice(FREE ? 1 : 0).forEach(([on, lab, c], i) => { g.fillStyle = on ? c : "#2c3438"; g.fillRect(862 + i * 71, 248, 66, 26); text(lab, 895 + i * 71, 262, 13, on ? "#101416" : "#59656a"); });
    panelTex.needsUpdate = true;
}
// The jet's panel: three screens. Speed and height as large figures either side of a wide horizon, with a tape's green
// band where the flaps may be out; on the right the engine in per cent, its heat and the minutes of fuel left at this rate;
// under them the flaps, the air brakes, the wheels and the load in g. Low and slow, the horizon carries the warning.
let gNow = 1, burnNow = 0, vWas = null, gT = 0;
function drawJet(kt, alt, fpm, pitch, roll) {
    const g = pctx, TAU = 6.2832, J = SP.jet, dim = "#8fa0ab", ink = "#eef3f5", blink = performance.now() % 700 < 420;
    g.fillStyle = "#15191d"; g.fillRect(0, 0, 1024, 300);
    const text = (t, x, y, px, c = ink, al = "center") => { g.fillStyle = c; g.font = `bold ${px}px Arial`; g.textAlign = al; g.textBaseline = "middle"; g.fillText(t, x, y); };
    const screen = (x, y, w, h) => { g.fillStyle = "#05080a"; g.beginPath(); g.roundRect(x, y, w, h, 10); g.fill(); g.strokeStyle = "#39434a"; g.lineWidth = 2; g.stroke(); };
    // the load, smoothed, from how the speed changes; the fuel's rate
    const now = performance.now() / 1000, dt = now - gT, v = st.vel;
    if (vWas && dt > 0.01 && dt < 0.5) { const up = { x: 2 * (st.q.x * st.q.y - st.q.w * st.q.z), y: 1 - 2 * (st.q.x * st.q.x + st.q.z * st.q.z), z: 2 * (st.q.y * st.q.z + st.q.w * st.q.x) }, n = ((v.x - vWas.x) * up.x + (v.y - vWas.y + 9.81 * dt) * up.y + (v.z - vWas.z) * up.z) / dt / 9.81; gNow += (clamp(n, -3, 8) - gNow) * Math.min(1, dt * 6); burnNow += (st.rpm - burnNow) * Math.min(1, dt); }
    if (!vWas || dt > 0.01) { vWas = { x: v.x, y: v.y, z: v.z }; gT = now; }
    // the horizon
    screen(262, 12, 500, 206); g.save(); g.beginPath(); g.roundRect(264, 14, 496, 202, 9); g.clip(); g.translate(512, 112); g.rotate(-roll); g.translate(0, pitch * 210);
    g.fillStyle = "#2f7fb8"; g.fillRect(-420, -600, 840, 600); g.fillStyle = "#5c4a35"; g.fillRect(-420, 0, 840, 600); g.strokeStyle = "#fff"; g.lineWidth = 3; g.beginPath(); g.moveTo(-420, 0); g.lineTo(420, 0); g.stroke();
    g.lineWidth = 2; for (let p = -60; p <= 60; p += 10) if (p) { const y = -p / 57.3 * 210, w = p % 20 ? 24 : 46; g.beginPath(); g.moveTo(-w, y); g.lineTo(w, y); g.stroke(); if (!(p % 20)) text(Math.abs(p), w + 18, y, 15); } g.restore();
    g.strokeStyle = "#ff9a5c"; g.lineWidth = 6; g.lineCap = "round"; g.beginPath(); g.moveTo(432, 112); g.lineTo(482, 112); g.lineTo(497, 124); g.moveTo(592, 112); g.lineTo(542, 112); g.lineTo(527, 124); g.stroke(); g.fillStyle = "#ff9a5c"; g.beginPath(); g.arc(512, 112, 4, 0, TAU); g.fill();
    if (st.warn && blink) { g.fillStyle = "#d42a1c"; g.fillRect(300, 160, 424, 46); text("LOW AND SLOW: FULL POWER", 512, 184, 27, "#fff"); }
    // speed, with a bar that is green where the flaps may be out and amber near the slowest
    screen(12, 12, 238, 206); text("SPEED", 131, 32, 17, dim); const slow = kt < 58 && st.airT > 1; text(Math.round(kt), 131, 92, 84, slow || st.warn ? "#ff6a50" : ink); text("knots", 131, 144, 18, dim);
    const bx = k => 30 + clamp(k, 0, 320) / 320 * 202; g.fillStyle = "#2a3238"; g.fillRect(30, 168, 202, 12); g.fillStyle = "#efb02c"; g.fillRect(bx(50), 168, bx(62) - bx(50), 12); g.fillStyle = "#2fb45e"; g.fillRect(bx(62), 168, bx(J.flap.kt) - bx(62), 12); g.fillStyle = "#4c93c9"; g.fillRect(bx(J.flap.kt), 168, bx(300) - bx(J.flap.kt), 12);
    g.fillStyle = "#fff"; g.beginPath(); g.moveTo(bx(kt), 166); g.lineTo(bx(kt) - 8, 154); g.lineTo(bx(kt) + 8, 154); g.fill(); for (const k of [0, 100, 200, 300]) text(k, bx(k), 197, 14, dim);
    // height and the climb
    screen(774, 12, 238, 98); text("HEIGHT ft", 786, 30, 15, dim, "left"); text(Math.round(alt / 10) * 10, 998, 66, 48, ink, "right"); text((fpm >= 0 ? "\u25b2 " : "\u25bc ") + Math.round(Math.abs(fpm) / 100) * 100 + " ft/min", 998, 98, 15, fpm < -1500 ? "#ffd23c" : dim, "right");
    // the engine: a ring from idle to full, the throttle as a mark ahead of it, so that one sees it is on its way
    screen(774, 120, 238, 98); const per = r => J.idle + (1 - J.idle) * r, on = st.fuel > 0 && !st.engineOut, A = r => 2.4 + r * 4.6, hot = st.cht > CHT.red;
    g.lineWidth = 11; g.lineCap = "butt"; g.strokeStyle = "#2a3238"; g.beginPath(); g.arc(826, 170, 37, A(0), A(1)); g.stroke(); g.strokeStyle = hot ? "#ff5747" : "#2fb45e"; g.beginPath(); g.arc(826, 170, 37, A(0), A(on ? Math.max(0.02, per(st.rpm)) : 0.001)); g.stroke(); { const a = A(per(clamp(st.thr, 0, 1))); g.strokeStyle = "#ff9a5c"; g.lineWidth = 4; g.beginPath(); g.moveTo(826 + Math.cos(a) * 28, 170 + Math.sin(a) * 28); g.lineTo(826 + Math.cos(a) * 46, 170 + Math.sin(a) * 46); g.stroke(); }
    text(on ? Math.round(100 * per(st.rpm)) : 0, 826, 170, 27); text("ENGINE %", 998, 138, 15, dim, "right"); text(Math.round(st.cht) + "\u00b0", 998, 160, 21, hot ? "#ff6a50" : ink, "right");
    const lit = st.fuel / SP.cap, mins = st.fuel / Math.max(0.01, SP.burn * (0.12 + 0.88 * burnNow)); text("FUEL " + Math.round(100 * lit) + "%", 998, 183, 16, lit < 0.2 ? "#ff6a50" : ink, "right"); text(state0(mins), 998, 204, 14, dim, "right");
    // the row below
    const cell = (x, w, t, val, c = ink) => { screen(x, 228, w, 60); text(t, x + w / 2, 243, 13, dim); text(val, x + w / 2, 268, 23, c); }, fl = st.flapPos;
    cell(12, 150, "FLAPS", fl < 0.05 ? "UP" : fl < 1.5 ? "10\u00b0" : "30\u00b0", fl < 0.05 ? ink : "#6fd6db"); cell(172, 196, "AIR BRAKES", st.spoilPos > 0.05 ? "OUT" : st.appr > 0.05 ? "AUTO" : "IN", st.spoilPos > 0.05 ? "#ff9a5c" : st.appr > 0.05 ? "#6fd6db" : ink);
    const down = st.gear > 0.98, up = st.gear < 0.02; cell(378, 180, "WHEELS", down ? "DOWN" : up ? "UP" : "MOVING", down ? "#4fdb86" : up ? "#8cc4ee" : "#efc22c"); cell(568, 150, "LOAD g", gNow.toFixed(1), gNow > 3.5 ? "#ffd23c" : ink);
    cell(728, 284, "", ""); [[st.brake, "BRAKE", "#ff7a4d"], [hot, "HOT", "#ff5747"], [st.fuel < SP.cap * 0.2, "FUEL", "#ffc935"]].forEach(([o, l, c], i) => { g.fillStyle = o ? c : "#20272c"; g.beginPath(); g.roundRect(738 + i * 90, 240, 84, 36, 6); g.fill(); text(l, 780 + i * 90, 259, 17, o ? "#101416" : "#4d5a62"); });
    panelTex.needsUpdate = true;
}
const state0 = m => m > 99 ? "99+ min" : Math.round(m) + " min left";
let gNeedle = 1;
const SPEEDS = { to: 160, arcs: [[40, 85], [48, 125], [125, 150]] };
export function drawPanel(kt, alt, fpm, pitch, roll) {
    const { panel: kind, speeds: K = SPEEDS, climb: VS = 2000, engines = 1 } = frameOf(save.plane);
    if (kind === "jet" || kind === "aoa") return (kind === "jet" ? drawJet : drawBoat)(kt, alt, fpm, pitch, roll);
    const g = pctx, R = 96, xs = engines > 1 ? [108, 304, 500, 696, 906] : [125, 318, 512, 706, 899], cy = 100;
    const bg = g.createLinearGradient(0, 0, 0, 300); bg.addColorStop(0, "#2c2f33"); bg.addColorStop(1, "#1d1f22"); g.fillStyle = bg; g.fillRect(0, 0, 1024, 300);
    // airspeed
    gauge(xs[0], cy, R, "KNOTS");
    const asA = k => -2.6 + clamp(k, 0, K.to) / K.to * 5.2;
    for (const [i, c] of ["#e8e8e8", "#2fbf4a", "#e8c22a"].entries()) { const [a, b] = K.arcs[i]; g.strokeStyle = c; g.lineWidth = 7; g.beginPath(); g.arc(xs[0], cy, R * 0.93, asA(a) - Math.PI / 2, asA(b) - Math.PI / 2); g.stroke(); }
    ticks(xs[0], cy, R, -2.6, 2.6, K.to > 160 ? 12 : 16, i => i * (K.to > 160 ? 25 : 10));
    needle(xs[0], cy, R * 0.8, asA(kt));
    // attitude
    g.save(); g.beginPath(); g.arc(xs[1], cy, R * 0.92, 0, 6.2832); g.clip();
    g.translate(xs[1], cy); g.rotate(-roll); g.translate(0, pitch * 180);
    g.fillStyle = "#3d86c6"; g.fillRect(-300, -300, 600, 300); g.fillStyle = "#7a5230"; g.fillRect(-300, 0, 600, 300);
    g.strokeStyle = "#fff"; g.lineWidth = 3; g.beginPath(); g.moveTo(-300, 0); g.lineTo(300, 0); g.stroke();
    g.lineWidth = 2; for (const p of [-20, -10, 10, 20]) { const y = -p / 57.3 * 180; g.beginPath(); g.moveTo(-26, y); g.lineTo(26, y); g.stroke(); }
    g.restore();
    g.strokeStyle = "#f2b01e"; g.lineWidth = 6; g.beginPath(); g.moveTo(xs[1] - 60, cy); g.lineTo(xs[1] - 18, cy); g.lineTo(xs[1] - 8, cy + 10); g.moveTo(xs[1] + 60, cy); g.lineTo(xs[1] + 18, cy); g.lineTo(xs[1] + 8, cy + 10); g.stroke();
    g.strokeStyle = "#55595f"; g.lineWidth = 6; g.beginPath(); g.arc(xs[1], cy, R, 0, 6.2832); g.stroke();
    // altimeter
    gauge(xs[2], cy, R, "ALT FT");
    ticks(xs[2], cy, R, 0, 6.2832 * 0.9, 18, i => i / 2);
    needle(xs[2], cy, R * 0.55, alt / 10000 * 6.2832, 8);
    needle(xs[2], cy, R * 0.82, (alt % 1000) / 1000 * 6.2832, 4);
    // vertical speed
    if (kind === "aero") {
        // on an aerobatic aircraft, the load on the wings in g instead: 1 to the left, green as far as it may be pulled and pushed
        const L = SP.load || [-3, 5], gA = v => -Math.PI / 2 + (clamp(v, -5, 7) - 1) / 6 * 2.6; gNeedle += (st.gz - gNeedle) * 0.25;
        gauge(xs[3], cy, R, "LOAD g"); g.strokeStyle = "#2fbf4a"; g.lineWidth = 7; g.beginPath(); g.arc(xs[3], cy, R * 0.93, gA(L[0]) - Math.PI / 2, gA(L[1]) - Math.PI / 2); g.stroke();
        ticks(xs[3], cy, R, gA(-5), gA(7), 12, i => i - 5); needle(xs[3], cy, R * 0.8, gA(gNeedle));
    } else {
        gauge(xs[3], cy, R, "VERT FT/MIN");
        const vsA = v => -Math.PI / 2 + clamp(v, -VS, VS) / VS * 2.7;
        ticks(xs[3], cy, R, -Math.PI / 2 - 2.7, -Math.PI / 2 + 2.7, 8, i => Math.abs(i - 4) * VS / 400);
        needle(xs[3], cy, R * 0.8, vsA(fpm));
    }
    // engine
    const rpmNow = st.fuel > 0 ? (600 + st.rpm * 2100) * (1 - st.furl) : 0;
    if (engines > 1) {
        // four engines: a small dial each, as they sit on the wing
        const sA = r => -2.4 + clamp(r, 0, 3000) / 3000 * 4.8;
        for (let i = 0; i < 4; i++) {
            const x = xs[4] + (i % 2 ? 53 : -53), y = i < 2 ? 47 : 143, q = 45;
            gauge(x, y, q, ""); g.strokeStyle = "#2fbf4a"; g.lineWidth = 5; g.beginPath(); g.arc(x, y, q * 0.9, sA(2100) - Math.PI / 2, sA(2700) - Math.PI / 2); g.stroke();
            ticks(x, y, q, -2.4, 2.4, 6, () => ""); g.fillStyle = "#f2f2f2"; g.font = "bold 17px Arial"; g.textAlign = "center"; g.fillText(i + 1, x, y + 27); needle(x, y, q * 0.75, sA(rpmNow));
        }
    } else {
    gauge(xs[4], cy, R, "RPM x100");
    const rA = r => -2.4 + clamp(r, 0, 3000) / 3000 * 4.8;
    g.strokeStyle = "#2fbf4a"; g.lineWidth = 7; g.beginPath(); g.arc(xs[4], cy, R * 0.93, rA(2100) - Math.PI / 2, rA(2700) - Math.PI / 2); g.stroke();
    ticks(xs[4], cy, R, -2.4, 2.4, 12, i => i * 2.5 | 0);
    needle(xs[4], cy, R * 0.8, rA(rpmNow));
    }
    g.fillStyle = st.fuel < SP.cap * 0.2 ? "#ff5a4a" : "#f2f2f2"; g.font = "bold 17px Arial"; g.textAlign = "center"; g.fillText("FUEL " + st.fuel.toFixed(engines > 1 ? 0 : 1) + " L", xs[4], engines > 1 ? 194 : cy + R * 0.8);
    // the lower row: angle of attack, flap position, trim and cylinder-head temperature, then the warning lamps
    const bar = (x, w, title, bands, v, labs) => {
        const y = 226, h = 14;
        g.fillStyle = "#0d0e10"; g.fillRect(x - 6, 200, w + 12, 66);
        g.fillStyle = "#c9cdd2"; g.font = "bold 14px Arial"; g.textAlign = "left"; g.textBaseline = "middle"; g.fillText(title, x, 211);
        for (const [a, b, col] of bands) { g.fillStyle = col; g.fillRect(x + a * w, y, (b - a) * w, h); }
        g.fillStyle = "#c9cdd2"; g.font = "bold 13px Arial"; g.textAlign = "center";
        for (const [f, t] of labs) { g.fillRect(x + f * w - 1, y + h, 2, 5); g.fillText(t, x + f * w, y + h + 13); }
        const px = x + clamp(v, 0, 1) * w;
        g.fillStyle = "#fff"; g.beginPath(); g.moveTo(px, y + h - 2); g.lineTo(px - 7, y - 9); g.lineTo(px + 7, y - 9); g.fill();
        g.strokeStyle = "#000"; g.lineWidth = 1.5; g.stroke();
    };
    const fly = st.airT > 0.3 && st.ias > 8, aoaD = fly ? st.alpha * 57.3 : 0;
    bar(24, 170, "AOA " + (fly ? Math.round(aoaD) + "°" : "—"), [[0, 0.6, "#2fbf4a"], [0.6, 0.73, "#e8c22a"], [0.73, 1, "#e0352b"]], aoaD / 17.2, [[0, "0"], [0.58, "10"], [0.9, "STALL"]]);
    bar(224, 170, "FLAPS", [[0, 1, "#3a3d42"]], st.flapPos / 2, [[0, "UP"], [0.5, "10°"], [1, "30°"]]);
    bar(424, 170, "TRIM", [[0, 1, "#3a3d42"], [0.585, 0.665, "#2fbf4a"]], (st.trim + 0.5) / 0.8, [[0, "DN"], [0.625, "T/O"], [1, "UP"]]);
    const chtV = st.cht, hotC = chtV > CHT.red ? "#ff5a4a" : "#c9cdd2";
    bar(624, 170, "CHT " + Math.round(chtV) + "°C", [[0, 0.3, "#3a3d42"], [0.3, 0.79, "#2fbf4a"], [0.79, 0.86, "#e8c22a"], [0.86, 1, "#e0352b"]], (chtV - 50) / 230, [[0, "50"], [0.3, "120"], [0.86, "245"]]);
    if (chtV > CHT.red) { g.fillStyle = hotC; g.font = "bold 14px Arial"; g.textAlign = "right"; g.fillText("HOT", 794, 211); }
    g.textAlign = "center";
    [[st.cargo > 0, "CARGO", "#ffc935"], [st.brake, "BRAKE", "#ff5a4a"], [st.alpha > 0.22 && fly, "STALL", "#ff5a4a"]].slice(FREE ? 1 : 0).forEach(([on, lab, col], i) => {
        const y = 202 + i * 22; g.fillStyle = on ? col : "#3a3d42"; g.fillRect(830, y, 170, 19); g.fillStyle = "#111"; g.font = "bold 14px Arial"; g.fillText(lab, 915, y + 10);
    });
    panelTex.needsUpdate = true;
}
