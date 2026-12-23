import { LIFT } from "../data/lift.js";
import { clamp, hypot, smooth } from "../world/dmath.js";

// ---------- rising air: along slopes that face the wind, and under the cumulus ----------
// Pure functions of the place, the wind and the clouds, in the project's own maths, so the browser and the headset's C#
// (Rising.cs) give the same air. ground(x, z): the ground's height (m, below 0 under the sea).

// the air's upward speed (m/s) at (x, y, z) from the slopes, in a wind blowing (wx, wz) m/s
export function slopeLift(ground, x, y, z, wx, wz) {
    const S = LIFT.slope, w = hypot(wx, wz), dx = w > 0.01 ? wx / w : S.towards[0], dz = w > 0.01 ? wz / w : S.towards[1];
    const h = d => Math.max(0, ground(x + dx * d, z + dz * d)), a = h(-S.reach), b = h(S.reach), c = h(S.ahead + S.reach);
    const s = clamp(0.5 * ((b - a) / (2 * S.reach) + (c - h(S.ahead - S.reach)) / (2 * S.reach)), -S.steep, S.steep);
    const q = Math.max(0, y - h(0)) / S.high, up = Math.max(w, S.breeze) * s / (1 + q * q);
    return up > 0 ? Math.min(up, S.max) : Math.max(up * S.lee, -S.max * S.lee);
}
// and from one cumulus, its middle at (cx, cz), half as wide as `half` m each way, its base at `base` m
export function cloudLift(cx, cz, half, base, x, y, z, agl) {
    const C = LIFT.cloud, r = Math.max(C.least, half * C.wide), ex = x - cx, ez = z - cz, e = (ex * ex + ez * ez) / (r * r);
    if (e >= 1) return 0;
    return C.up * (1 - e) * (1 - e) * (1 + e) * smooth(C.low, C.full, agl) * (1 - smooth(base - C.under, base, y));
}
