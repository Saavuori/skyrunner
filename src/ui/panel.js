import { clamp } from "../util.js";
import { SP } from "../progress.js";
import { panelTex, pctx } from "../plane/model.js";
import { CHT, st } from "../flight/physics.js";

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
export function drawPanel(kt, alt, fpm, pitch, roll) {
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
    [[st.cargo > 0, "CARGO", "#ffc935"], [st.brake, "BRAKE", "#ff5a4a"], [st.alpha > 0.22 && fly, "STALL", "#ff5a4a"]].forEach(([on, lab, col], i) => {
        const y = 202 + i * 22; g.fillStyle = on ? col : "#3a3d42"; g.fillRect(830, y, 170, 19); g.fillStyle = "#111"; g.font = "bold 14px Arial"; g.fillText(lab, 915, y + 10);
    });
    panelTex.needsUpdate = true;
}
