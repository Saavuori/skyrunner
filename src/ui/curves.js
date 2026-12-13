// ---------- input curves ----------
// Pure functions (no DOM): how a stick's raw travel becomes a control input. The settings screen draws the curve
// with the same function the controls use, and the tests check it directly.
//   dead: the part of the travel around the centre that does nothing (0..0.5); the rest is stretched to fill 0..1,
//         so the input still reaches 1 at full travel and starts from 0 just outside the dead zone
//   expo: how much softer the middle is than the ends: the input is travel^(1 + expo), so 0 is linear and the
//         default 0.6 is the curve the touch stick has always had
//   sens: sensitivity, a gain after the curve (clamped back to ±1), so 1.5 reaches full deflection at 3/4 travel
export const CURVE = { dead: { min: 0, max: 0.5 }, expo: { min: 0, max: 1.5 }, sens: { min: 0.4, max: 2 } };
export function shape(v, { dead = 0, expo = 0.6, sens = 1 } = {}) {
    const a = Math.abs(v);
    if (!(a > dead)) return 0;
    const t = Math.min(1, (a - dead) / (1 - dead));
    return Math.sign(v) * Math.min(1, t ** (1 + expo) * sens);
}
// a two-axis stick's dead zone is round: a slight diagonal drift doesn't leak into either axis
export function shape2(x, y, o) {
    const l = Math.hypot(x, y), dead = o.dead || 0;
    if (!(l > dead)) return [0, 0];
    const r = (Math.min(1, l) - dead) / (1 - dead), lin = Object.assign({}, o, { dead: 0 });
    return [shape(x / l * r, lin), shape(y / l * r, lin)];
}
