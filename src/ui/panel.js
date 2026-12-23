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
export function drawPanel(kt, alt, fpm, pitch, roll) {
    if (frameOf(save.plane).panel === "aoa") return drawBoat(kt, alt, fpm, pitch, roll);
    const g = pctx, R = 96, xs = [125, 318, 512, 706, 899], cy = 100;
    const bg = g.createLinearGradient(0, 0, 0, 300); bg.addColorStop(0, "#2c2f33"); bg.addColorStop(1, "#1d1f22"); g.fillStyle = bg; g.fillRect(0, 0, 1024, 300);
    // airspeed
    gauge(xs[0], cy, R, "KNOTS");
    const asA = k => -2.6 + clamp(k, 0, 160) / 160 * 5.2;
    for (const [a, b, c] of [[40, 85, "#e8e8e8"], [48, 125, "#2fbf4a"], [125, 150, "#e8c22a"]]) { g.strokeStyle = c; g.lineWidth = 7; g.beginPath(); g.arc(xs[0], cy, R * 0.93, asA(a) - Math.PI / 2, asA(b) - Math.PI / 2); g.stroke(); }
    ticks(xs[0], cy, R, -2.6, 2.6, 16, i => i * 10);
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
    gauge(xs[3], cy, R, "VERT FT/MIN");
    const vsA = v => -Math.PI / 2 + clamp(v, -2000, 2000) / 2000 * 2.7;
    ticks(xs[3], cy, R, -Math.PI / 2 - 2.7, -Math.PI / 2 + 2.7, 8, i => Math.abs(i - 4) * 5);
    needle(xs[3], cy, R * 0.8, vsA(fpm));
    // engine
    gauge(xs[4], cy, R, "RPM x100");
    const rA = r => -2.4 + clamp(r, 0, 3000) / 3000 * 4.8;
    g.strokeStyle = "#2fbf4a"; g.lineWidth = 7; g.beginPath(); g.arc(xs[4], cy, R * 0.93, rA(2100) - Math.PI / 2, rA(2700) - Math.PI / 2); g.stroke();
    ticks(xs[4], cy, R, -2.4, 2.4, 12, i => i * 2.5 | 0);
    needle(xs[4], cy, R * 0.8, rA(st.fuel > 0 ? 600 + st.rpm * 2100 : 0));
    g.fillStyle = st.fuel < SP.cap * 0.2 ? "#ff5a4a" : "#f2f2f2"; g.font = "bold 17px Arial"; g.fillText("FUEL " + st.fuel.toFixed(1) + " L", xs[4], cy + R * 0.8);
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
