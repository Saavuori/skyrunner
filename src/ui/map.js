import { $ } from "../util.js";
import { land } from "../world/jobs.js";
import { _f, st, wind } from "../flight/physics.js";
import { save } from "../progress.js";
import { SIGHTED, level } from "../discovery.js";
import { aimHere, live, nearPlaces } from "../world/fields.js";
import { DOTS } from "../net/peers.js";

// ---------- approach map: heading-up, the next runway drawn the way it lies, the lead-in line on the end to land on ----------
// It shows what the pilot has seen (src/discovery.js): runways of places sighted or better, and for a target known only
// by rumour, the dashed area where it should be (a: discovery.js aim()).
const amap = $("amap"), mx = amap.getContext("2d");
let mapR = 3000;
export function drawMap(t, s, a) {
    // in the frame the aircraft is in: the strip's live copy, and the place as known carried over from the home frame
    const sp = st.pos, ac = a && aimHere(t, a);
    if (a) a = Object.assign({}, a, ac);
    const S = amap.width, c = S / 2, R = c - 5, rw = live(t).rw, seen = !a || a.lv >= SIGHTED, d = seen ? Math.hypot(rw.x - sp.x, rw.z - sp.z) : Math.max(0, Math.hypot(a.x - sp.x, a.z - sp.z) - a.r * 0.5);
    mapR += (([1500, 3000, 6000, 12000, 24000].find(r => r >= d * 1.3) || 24000) - mapR) * 0.1;
    const k = R / mapR, fl = Math.hypot(_f.x, _f.z) || 1, fx = _f.x / fl, fz = _f.z / fl;
    const P = (x, z) => { const dx = x - sp.x, dz = z - sp.z; return [c + (dz * fx - dx * fz) * k, c - (dx * fx + dz * fz) * k]; };
    mx.clearRect(0, 0, S, S);
    mx.save();
    mx.beginPath(); mx.arc(c, c, R, 0, Math.PI * 2); mx.fillStyle = "rgba(11,34,54,0.62)"; mx.fill(); mx.lineWidth = 3; mx.strokeStyle = "rgba(255,255,255,0.55)"; mx.stroke(); mx.clip();
    mx.lineCap = "round";
    // runways shorter than a few pixels are drawn at a readable length, so their direction still shows
    const strip = (r, col, w, minPx) => { const h = Math.max(r.len * k, minPx) / 2 / k, [ax, ay] = P(r.x - r.dx * h, r.z - r.dz * h), [bx, by] = P(r.x + r.dx * h, r.z + r.dz * h); mx.strokeStyle = col; mx.lineWidth = w; mx.beginPath(); mx.moveTo(ax, ay); mx.lineTo(bx, by); mx.stroke(); return h; };
    for (const is of land) if (is.rw && is !== t && level(save, is.id) >= SIGHTED) strip(live(is).rw, "rgba(255,255,255,0.35)", 4, 10);
    for (const is of nearPlaces()) if (is !== t && level(save, is.id) >= SIGHTED) strip(live(is).rw, "rgba(255,255,255,0.35)", 4, 10);
    if (!seen) {
        // the rumoured area: a dashed gold ring with a question mark
        const [ax, ay] = P(a.x, a.z), ar = Math.max(10, a.r * k);
        mx.setLineDash([6, 6]); mx.strokeStyle = "#ffc935"; mx.lineWidth = 3; mx.beginPath(); mx.arc(ax, ay, ar, 0, Math.PI * 2); mx.stroke(); mx.setLineDash([]);
        mx.fillStyle = "rgba(255,201,53,0.14)"; mx.fill();
        mx.fillStyle = "#ffc935"; mx.font = "bold 22px Barlow, Arial, sans-serif"; mx.textAlign = "center"; mx.textBaseline = "middle"; mx.fillText("?", ax, ay); mx.textBaseline = "alphabetic";
        mx.restore();
        return drawSelf(S, c, R, k);
    }
    const Lx = rw.dx * s, Lz = rw.dz * s, h = Math.max(rw.len * k, 24) / 2 / k, lead = Math.max(2500 * k, 40) / k;
    const [tx, ty] = P(rw.x - Lx * h, rw.z - Lz * h), [ox, oy] = P(rw.x - Lx * (h + lead), rw.z - Lz * (h + lead));
    mx.setLineDash([8, 7]); mx.strokeStyle = "#ffc935"; mx.lineWidth = 3.5; mx.beginPath(); mx.moveTo(ox, oy); mx.lineTo(tx, ty); mx.stroke(); mx.setLineDash([]);
    strip(rw, "#ffffff", 9, 24);
    // a gold arrowhead on the lead-in line, pointing the way you land
    const ang = Math.atan2(ty - oy, tx - ox), mxp = (ox + tx) / 2, myp = (oy + ty) / 2;
    mx.fillStyle = "#ffc935"; mx.beginPath(); mx.moveTo(mxp + Math.cos(ang) * 11, myp + Math.sin(ang) * 11); mx.lineTo(mxp + Math.cos(ang + 2.5) * 10, myp + Math.sin(ang + 2.5) * 10); mx.lineTo(mxp + Math.cos(ang - 2.5) * 10, myp + Math.sin(ang - 2.5) * 10); mx.fill();
    mx.fillStyle = "#4dff70"; mx.beginPath(); mx.arc(tx, ty, 4, 0, Math.PI * 2); mx.fill();
    mx.restore();
    drawSelf(S, c, R, k);
}
// the wind on the rim, the aircraft in the middle and the scale
function drawSelf(S, c, R, k) {
    const fl = Math.hypot(_f.x, _f.z) || 1, fx = _f.x / fl, fz = _f.z / fl;
    const P = (x, z) => { const dx = x - st.pos.x, dz = z - st.pos.z; return [c + (dz * fx - dx * fz) * k, c - (dx * fx + dz * fz) * k]; };
    // where the wind comes from, on the rim
    if (wind.spd > 1) {
        const [wx, wy] = P(st.pos.x + Math.sin(wind.from) * mapR, st.pos.z - Math.cos(wind.from) * mapR), wa = Math.atan2(wy - c, wx - c), rx = c + Math.cos(wa) * (R - 2), ry = c + Math.sin(wa) * (R - 2);
        mx.fillStyle = "#7fe0ff"; mx.beginPath(); mx.moveTo(rx - Math.cos(wa) * 16, ry - Math.sin(wa) * 16); mx.lineTo(rx + Math.cos(wa + 1.9) * 9, ry + Math.sin(wa + 1.9) * 9); mx.lineTo(rx + Math.cos(wa - 1.9) * 9, ry + Math.sin(wa - 1.9) * 9); mx.fill();
    }
    // the others, flying together (net/view.js)
    mx.fillStyle = "#6fe7a0"; mx.strokeStyle = "rgba(0,0,0,0.6)"; mx.lineWidth = 2;
    for (const o of DOTS) { const [ox, oy] = P(o.x, o.z); if (Math.hypot(ox - c, oy - c) > R - 5) continue; mx.beginPath(); mx.arc(ox, oy, 5, 0, Math.PI * 2); mx.stroke(); mx.fill(); }
    // you, in the middle, nose up
    mx.fillStyle = "#fff"; mx.strokeStyle = "rgba(0,0,0,0.6)"; mx.lineWidth = 2;
    mx.beginPath(); mx.moveTo(c, c - 11); mx.lineTo(c + 2.5, c - 3); mx.lineTo(c + 11, c); mx.lineTo(c + 2.5, c + 2); mx.lineTo(c + 2, c + 7); mx.lineTo(c + 5, c + 10); mx.lineTo(c - 5, c + 10); mx.lineTo(c - 2, c + 7); mx.lineTo(c - 2.5, c + 2); mx.lineTo(c - 11, c); mx.lineTo(c - 2.5, c - 3); mx.closePath(); mx.stroke(); mx.fill();
    mx.fillStyle = "rgba(255,255,255,0.8)"; mx.font = "bold 17px Barlow, Arial, sans-serif"; mx.textAlign = "center";
    mx.fillText(mapR > 9000 ? Math.round(mapR / 1000) + " km" : (mapR / 1000).toFixed(1).replace(".0", "") + " km", c, S - 16);
}
