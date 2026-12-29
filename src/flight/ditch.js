import { V3, clamp, smooth } from "../util.js";
import { WATER } from "../data/shallows.js";

// ---------- a wheeled aeroplane in water ----------
// The wheels stand on the bottom (flight/physics.js) and the water acts on them on top: here. Drag by the wetted area and
// the speed squared, on the tyre, then the leg, then the belly, each where it is, below the centre of gravity, so that the
// nose-over comes out of the mechanics. A tyre at speed planes on it (water skiing). A nosewheel's leg folds back under more
// than it can take and the nose digs in. The airframe's points float it, and it fills and sinks. Everything runs inside the
// fixed steps; all numbers are in src/data/shallows.js. Floats and the flying boat have their own water (physics.js, hull.js).
const G = 9.81;
const _F = new V3(), _v = new V3(), _p = new V3(), _t = new V3(), _x = new V3();
// what each wheel meets this step, for what is seen and heard (plane/touch.js): h the water over the tyre's bottom (m, 0 dry), v its speed over the water, x y z where the water is, skim 0..1 how much it is carried, deep its depth for a tyre of size 1 (with what a hard meeting adds), lift the water's push (N)
export const WETS = [0, 1, 2, 3].map(() => ({ h: 0, v: 0, x: 0, y: 0, z: 0, skim: 0, deep: 0, lift: 0 }));
// come down too hard: the wheels have gone through (m of depth, for a tyre of size 1), until they are out of the water again
const PUNCH = { deep: 0, t: -1 };
// and the airframe: how deep its lowest part is (m), for the splash
export const BODY = { s: 0, v: 0, x: 0, y: 0, z: 0 };
export function dryWheels() { for (const w of WETS) w.h = 0; BODY.s = 0; }

// add force F at rp (from the centre of gravity, world axes)
function push(F, T, rp, f) { F.add(f); T.add(_t.crossVectors(rp, f)); }
// the velocity of the point rp
const pointV = (st, ww, rp) => _v.crossVectors(ww, rp).add(st.vel);

// Wheel i, its bottom at wp (rp from the centre of gravity), its leg `leg` m long below the belly, the water `h` m over its
// bottom (or over the ground it stands on). k: the aircraft's tyre size, share: of the skiing lift its tyres get; returns the
// water's drag (N, for the leg's load).
// Two waters in one, by how much the tyre is carried (c, 0 to 1): carried, it planes (lift by depth and speed squared, damped,
// and drag a share of the lift); grabbed (too slow, or too deep, or come down too hard) the whole drag of a wheel in water.
export function wheelWater(i, st, ww, rp, wp, h, level, k, share, leg, dig, M, F, T) {
    const W = WETS[i], Y = WATER.tyre, S = WATER.ski;
    const r = Y.r * k, deep = Math.min(h, 2 * r);
    _p.copy(rp); _p.y += deep / 2;
    pointV(st, ww, _p);
    const v = Math.hypot(_v.x, _v.z), vy = _v.y;
    // (come down too hard, and the faster it flies the less that takes: through, and so until both are out of the water again,
    // both alike so that it does not roll over one of them)
    if (!(st.t - PUNCH.t >= 0 && st.t - PUNCH.t < 0.05)) PUNCH.deep = 0;
    PUNCH.t = st.t;
    PUNCH.deep = Math.max(PUNCH.deep, S.punch * Math.max(0, -vy - (S.soft[0] + (S.soft[1] - S.soft[0]) * smooth(S.fast[0], S.fast[1], v))));
    const through = h + PUNCH.deep * k, grab = smooth(S.grab[0] * k, S.grab[1] * k, through);
    // (a tyre with a small share of the lift rides only that much on the water, and wades with the rest)
    const c = smooth(S.v[0], S.v[1], v) * (1 - grab) * Math.min(1, share);
    let area = Y.b * k * deep * Y.cd;
    area += WATER.leg.b * k * clamp(h - 2 * r, 0, leg) * WATER.leg.cd;
    const whole = 0.5 * WATER.rho * area * dig * v * v;
    const u = Math.min(v, S.most), carry = S.lift * k * k * u * u * Math.min(h, S.grab[1] * k);
    const lift = Math.max(0, carry - S.damp * k * k * u * vy * Math.min(1, h / (S.bite * k)));
    const drag = c * carry * (S.drag + S.deep * (through / (S.grab[1] * k)) ** 2) + (1 - c) * whole;
    _F.set(-_v.x, 0, -_v.z).multiplyScalar(drag / Math.max(v, 0.1));
    // (a grabbing tyre is held up a little by the water it shoves down)
    _F.y = c * lift + (1 - c) * (Y.lift * whole - WATER.damp * 0.3 * M * vy * Math.min(1, h / r));
    F.add(_F);
    _t.crossVectors(_p, _F);
    // carried, the tyres do not pull the nose down
    _x.set(1, 0, 0).applyQuaternion(st.q);
    T.addScaledVector(_x, -c * (1 - S.pitch) * _t.dot(_x)).add(_t);
    W.h = h; W.v = v; W.x = wp.x; W.y = level; W.z = wp.z; W.skim = c; W.deep = through / k; W.lift = c * lift;
    return drag;
}

// which part of the airframe a point of HARD is
export const partOf = why => why === "Belly strike" ? "belly" : why === "Tail strike" ? "tail" : why === "Wingtip strike" ? "wing" : why === "Flipped over" ? "top" : "nose";
// An airframe point `s` m under the water, rp from the centre of gravity: it is held up, held back and damped
export function pointWater(part, st, ww, rp, s, M, F, T) {
    const B = WATER.body[part], frac = Math.min(1, s / WATER.deep), hold = 1 - st.flood;
    pointV(st, ww, rp);
    const v = _v.length(), q = 0.5 * WATER.rho * B.area * frac * v;
    _F.set(-_v.x * q, -_v.y * q, -_v.z * q);
    _F.y += B.float * M * G * frac * hold - WATER.damp * M * _v.y * frac * (part === "wing" ? 0.3 : 1);
    if (part === "belly" || part === "tail") _F.y += WATER.plane * Math.min(s, 0.25) * (_v.x * _v.x + _v.z * _v.z);
    push(F, T, rp, _F);
    if ((part === "belly" || part === "nose") && s > BODY.s) { BODY.s = s; BODY.v = v; BODY.x = st.pos.x + rp.x; BODY.y = st.pos.y + rp.y + s; BODY.z = st.pos.z + rp.z; }
}
// a point under water that is on the bottom: pen m into it. It slides on it, or (dug) is held by it
export function pointBed(st, ww, rp, pen, M, dug, F, T) {
    pointV(st, ww, rp);
    const k = M / 1000, N = Math.max(0, k * (30000 * pen - 3500 * _v.y)), v = Math.hypot(_v.x, _v.z) || 1;
    const hold = dug ? k * 1100 : Math.min(0.45 * N, k * 3000 * v) / v;
    _F.set(-_v.x * hold, N, -_v.z * hold);
    push(F, T, rp, _F);
}
// the nose dug in: the water and sand hold it, and the aeroplane goes on over it
export function dugIn(st, ww, rp, M, F, T) {
    pointV(st, ww, rp);
    const k = M / 1000 * 1100;
    _F.set(-_v.x * k, -_v.y * k * 0.15, -_v.z * k);
    push(F, T, rp, _F);
}
