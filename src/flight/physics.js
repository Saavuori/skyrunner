import { Q, UP, V3, clamp, noise, smooth } from "../util.js";
import { MASS, NEG_STALL, SP, profile } from "../progress.js";
import { SURF, bumpAt, groundAt, land, stallV, surfaceAt } from "../world/jobs.js";
import { shelfBottom } from "../world/shelf.js";
import { WETS, dryWheels, dugIn, partOf, pointBed, pointWater, wheelWater } from "./ditch.js";
import { WATER } from "../data/shallows.js";
import { cdAirframe, propForce } from "./aero.js";
import { FLOATS, TIP } from "../data/sea.js";
import { SEAS, nearSea, seaAt } from "../world/seastate.js";
import { epicAt, epicWater } from "../world/epic.js";
import { atHome } from "../world/origin.js";
import { gearStep, hullForces } from "./hull.js";
import { firmA, jetAngle, jetForce, lawStep, warnStep, wheelsStep } from "./jet.js";

// ---------- flight model ----------
// Rigid body: forces from lift, drag, side force, thrust, gravity and spring-damper wheels. The airframe's drag and the
// propeller (which drags when the throttle is closed) are in flight/aero.js.
// Control moments scale with dynamic pressure (plus prop wash on the tail), so the
// controls go soft when slow and the wing stalls past ~15° angle of attack.
// What the flight has to tell the game. The model knows no page: the game gives these two (src/tick.js), and they are called
// on the spot, in the middle of a step. A crash ends the step: whoever calls it returns at once.
export const heard = { crash() {}, flash() {} };
export function crash(why, txt) { heard.crash(why, txt); }
export function flash(title, text, secs) { heard.flash(title, text, secs); }
const INERTIA = new V3(1300, 2300, 1000);
// a heavy aeroplane's legs (aircraft.js body.legs): how much stiffer its springs, and how much harder it is to turn, than the Island Runner
const LEGS = { k: 1, turn: 1 };
// the touchdown sink rate the gear is rated for: less when it carries more
export const sinkLimit = () => SP.sink * Math.sqrt(MASS / (MASS + st.cargo));
// how fast the main wheels may slide sideways as they touch down: a crabbed or drifting touchdown loads the
// gear sideways, and past twice this it folds. About a 4° crab at approach speed; stronger gear takes more.
export const sideLimit = () => 0.75 * SP.side * sinkLimit();
// the wind across and along a runway landing in direction s: + from the right, + headwind
export function windOn(rw, s, w = wind) {
    const wx = -Math.sin(w.from) * w.spd, wz = Math.cos(w.from) * w.spd, fx = rw.dx * s, fz = rw.dz * s;
    return { cross: wx * fz - wz * fx, head: -(wx * fx + wz * fz) };
}
// The sea is not a flat sheet: its surface is the waves' (world/waves.js), at the flight's own time, with what the
// depth and the lee of the land do to them round the aircraft. Looked at only for a point low enough to meet a wave.
const _sea = {};
function waterAt(x, z) { return seaAt(SEAS, nearSea(groundAt, st.pos.x, st.pos.z), x, z, st.t, _sea).h; }
// the level of the lake or river the aircraft is over on an authored island (world/epic.js), or null: flat water that
// floats can use as they do a calm sea
export function freshLevel(x, z) { const e = atHome() ? epicAt(x, z) : null; return e ? epicWater(e, x, z) : null; }
// the bottom under (x, z): the ground, and off the home beaches the wading shelf (world/shelf.js)
export const bedAt = (x, z) => shelfBottom(land, x, z, groundAt(x, z));
// The water over a wheeled aeroplane's point at (x, y, z), its bottom `bed` m up (and the ground itself gh0): the sea's waves
// (calmer the shallower the shelf), a lake or river, or null
function levelOver(x, y, z, bed, gh0) {
    if (gh0 < 0) {
        if (y >= SEAS.top) return null;
        const h = waterAt(x, z);
        return bed > gh0 ? h * smooth(0, 1.2, -bed) : h;
    }
    const f = freshLevel(x, z);
    return f !== null && f > bed ? f : null;
}
// the nosewheel rides on the water too, unless it leads the
// mains (which are done first) well down, as in a dive: then it digs in
const noseSki = h => WATER.ski.nose * (1 - smooth(WATER.ski.lead[0], WATER.ski.lead[1], h - Math.max(WETS[0].h, WETS[1].h)));
// a wheeled aeroplane's points in the water: its own hard points (their parts), and the wings a third of the way out
const WET_POINTS = new Map();
function wetPoints(hard) {
    let P = WET_POINTS.get(hard);
    if (!P) {
        P = hard.map(([why, p, txt]) => ({ why, p, txt, part: partOf(why), solid: true }));
        for (const [why, p] of hard) if (why === "Wingtip strike") P.push({ why, p: new V3(p.x * 0.35, p.y, p.z), part: "root", solid: false });
        // (it floats about a point a little behind its weight, the engine's: so it rides nose down)
        for (const q of P) q.at = q.part === "belly" ? q.p.clone().setZ(q.p.z + 1) : q.p;
        WET_POINTS.set(hard, P);
    }
    return P;
}
// the points of the airframe now flown (for its shadow on the water: plane/touch.js)
export const airHard = () => SP.body ? hullHard(SP.body) : HARD;
// which of the floats' points were in the water last step (the Floats upgrade: data/sea.js FLOATS)
const WET = [];
export const WHEELS = [{ p: new V3(1.2, -1.55, 0.1), main: true, comp: 0.1 }, { p: new V3(-1.2, -1.55, 0.1), main: true, comp: 0.1 }, { p: new V3(0, -1.55, -2.4), nose: true, comp: 0.04 }, { p: new V3(0, -0.55, 4.3), skid: true }];
const HARD = [["Belly strike", new V3(0, -0.68, -0.6), "The fuselage hit the ground. Touch down on the main wheels with the nose a little up."], ["Tail strike", new V3(0, -0.5, 2.2), "The tail hit the ground: too much nose-up. Rotate gently on take-off and don't over-flare."], ["Prop strike", new V3(0, -1.05, -4.08)], ["Wingtip strike", new V3(5.1, 0.72, -0.5)], ["Wingtip strike", new V3(-5.1, 0.72, -0.5)], ["Flipped over", new V3(0, 1.65, 3.95)], ["Flipped over", new V3(0, 0.75, -1.4)], ["Nosed in", new V3(0, -0.6, -3.6)]];
// a flying boat's own (data/hull.js), as HARD
const HULL_HARD = new Map();
function hullHard(H) { if (!HULL_HARD.has(H)) HULL_HARD.set(H, H.hard.map(([why, x, y, z]) => [why, new V3(x, y, z), (HARD.find(h => h[0] === why) || [])[2]])); return HULL_HARD.get(H); }
export const st = { pos: new V3(), vel: new V3(), q: new Q(), w: new V3(), thr: 0, rpm: 0, furl: 0, shut: 0, feed: 1, gz: 1, flaps: 0, flapPos: 0, cargo: 0, spoil: 0, spoilPos: 0, appr: 0, ias: 0, brake: false, ash: 0, fuel: 30, ash: 0, alpha: 0, trim: 0, cht: 80, hot: 1, turb: 0, wheels: 0, afloat: 0, slap: 0, tip: 0, tipT: 0, tipClear: 9, tipDeep: 0, airT: 0, tdT: 0, impact: 0, parked: true, t: 0, lastSink: 9, drift: 0, lastDrift: 0, gear: 1, gearTo: 1, gearMode: 0, wrud: 0, keel: 0, wade: 0, dug: false, flood: 0, floatT: 0, wetT: 0, inWater: false, law: 0, warn: false, was: 0, fall: 0, sinks: 0 };
export const windV = new V3(), _va = new V3();
export let wind = { from: 0, spd: 0 };
// how high the aircraft's origin stands over the ground at rest on its wheels (on floats they stand out below the keels)
export const rideHeight = (floats = SP.floats) => SP.hull ? SP.hull.ride : SP.body ? SP.body.ride : 1.45 + (floats > 0 ? FLOATS.drop : 0);
// where wheel i meets the ground with its leg at full reach (a flying boat's and a jet's are their own: data/hull.js, data/aircraft.js), in the aircraft's frame
const _wheel = new V3();
export function wheelAt(i) { const H = SP.hull, wh = WHEELS[i]; if (!H) return SP.body ? _wheel.set(...SP.body.at[i]) : wh.p; const g = H.gear.at[i]; return g ? _wheel.set(g[0], g[1] + (1 - st.gear) * H.gear.fold, g[2]) : null; }
// the flight in progress: the time since take-off
export const mis = { t: 0 };
export const _n = new V3(), _f = new V3(), _r = new V3(), _u = new V3(), _vb = new V3(), _qi = new Q(), _F = new V3(), _T = new V3(), _a = new V3(), _b = new V3(), _ww = new V3(), _rp = new V3(), _wp = new V3(), _pv = new V3(), _d = new V3(), _lat = new V3(), _Fc = new V3(), _tq = new V3(), _dq = new Q(), _up = new V3();
// The wing is cambered: it lifts at zero angle of attack and stalls at CL 1.6 the right way up, but upside down
// (a negative angle) it gives at most -0.6 before it stalls at about -10° (NEG_STALL): flying inverted takes some 60%
// more speed. An aerobatic aeroplane's wing holds on further that way (aircraft.js air.neg).
export { NEG_STALL };
// lift coefficient at angle of attack a; brk: how fast lift falls away past the stall (the control profile's stallBreak)
function CLof(a, brk = 3.5) {
    if (a > 0.27) return Math.max(1.6 - (a - 0.27) * brk, 0.9 * Math.sin(2 * a));
    if (a < SP.neg) return Math.min(0.25 + 5 * SP.neg + (SP.neg - a) * 3.5, 0.9 * Math.sin(2 * a));
    return 0.25 + 5 * a;
}
// cylinder-head temperature (°C): power heats the engine, air through the cowling cools it. Full power at climb speed
// sits in the green; full power held slow (a long run-up, a nose-high crawl) creeps past the red line at 245°, where
// the engine starts to detonate and lose power. Lower the nose for airspeed or ease the throttle and it cools.
export const CHT = { green: 120, red: 245 };
export const chtTarget = (rpm, V) => 70 + 170 * rpm ** 1.3 * (1.25 - 0.45 * Math.min(1, V / 50));
export let hotWarned = false;
// the flight's clock: from the moment the wheels leave the ground
export function missionTick(dt) {
    if (st.wheels === 0 || mis.t > 0) mis.t += dt;
}
export function engineHeat(dt) {
    const T = st.fuel > 0 ? chtTarget(st.rpm, st.ias) : 30;
    st.cht += (T - st.cht) * Math.min(1, dt / (T > st.cht ? 30 : 20));
    st.hot = 1 - 0.3 * smooth(250, 285, st.cht);
    if (st.cht > 238 && !hotWarned) { hotWarned = true; flash("Engine hot", "The cylinder heads are near the red line. Lower the nose for more airspeed or ease the throttle, or it loses power.", 5); }
    else if (st.cht < 215) hotWarned = false;
}
// how far the elevator holds the wing past its trim, for an aeroplane with a load limit (aircraft.js air.load, g): slow, all
// of its travel, enough to stall the wing; the faster it flies, the less, so the stick hard back is the same steady pull
// at any speed and a small movement a small one. lift: the newtons a lift coefficient of 1 makes now; add: the flaps' share.
// The tail's damping holds the nose back in a pull; `lag` is the angle that takes, given back so that the load is reached
function reach(E, M, lift, add, V, sq, rest) {
    const n = E > 0 ? SP.load[1] : SP.load[0], lag = (4.5 * sq + 0.6) * (n - 1) * 9.81 / Math.max(V, 15) / (12 * Math.max(sq * sq, 0.05));
    const a = (n * M * 9.81 / Math.max(lift, 1) - add - 0.25) / 5 - rest + lag;
    return E > 0 ? clamp(a, 0.03, SP.pull) : clamp(-a, 0.03, SP.push);
}
// where the wing rides with the stick let go: 0.07 rad past the airflow, the angle that carries the Island Runner in its cruise. A
// much faster aeroplane would be thrown up by it at speed, so one with air.level trims itself: never more than about 1 g
// holds (a little more the faster, so that it still slows in the climb), and it flies on where it points
const REST = 0.07;
const restAngle = (M, lift, add) => SP.level ? Math.min(REST, (SP.level * M * 9.81 / Math.max(lift, 1) - add - 0.25) / 5) : REST;
// a tip s metres under water, on the side of x: false when that is too deep, too slow or too long
function brush(s, x, dt) {
    const v = Math.hypot(st.vel.x, st.vel.z); if (s > TIP.deep || v < TIP.v || st.tipT > TIP.hold) return false;
    st.tip = Math.sign(x) * s; st.tipT += dt; st.tipClear = 0; st.tipDeep = Math.max(st.tipDeep, s);
    const k = s / TIP.deep * v; _rp.copy(_wp).sub(st.pos); _Fc.set(-TIP.drag * k * st.vel.x, TIP.lift * k * v, -TIP.drag * k * st.vel.z); _F.add(_Fc); _Fc.x *= TIP.tug; _Fc.z *= TIP.tug; _T.add(_tq.crossVectors(_rp, _Fc));
    return true;
}
const DITCH = "Too deep to stand in: the wheels never found the bottom. Look for the pale sand off a beach, and arrive slowly, nose high.";
// A wheeled aeroplane's airframe in water and on the ground: false if that was the end of the flight
function airframe(dt, M, sinkMax) {
    const { vel } = st, hard = SP.body ? hullHard(SP.body) : HARD, V = vel.length();
    let belly = 0, anyBed = false, any = st.wade > 0;
    for (const pt of wetPoints(hard)) {
        const { why, p, part } = pt;
        _wp.copy(p); _wp.x *= SP.span; _wp.applyQuaternion(st.q).add(st.pos);
        const gh0 = groundAt(_wp.x, _wp.z), bed = shelfBottom(land, _wp.x, _wp.z, gh0), level = levelOver(_wp.x, _wp.y, _wp.z, bed, gh0);
        const wet = level !== null && level > bed + 0.01;
        if (wet) {
            // where it floats from
            _rp.copy(pt.at); _rp.x *= SP.span; _rp.applyQuaternion(st.q);
            const s = level - (st.pos.y + _rp.y), under = level - _wp.y;
            if (under > 0) {
                any = true;
                // (a tip that only brushes the water at flying speed throws spray and flies on: data/sea.js TIP)
                if (part === "wing") {
                    if (brush(under, p.x, dt)) continue;
                    if (under > WATER.tip.deep && V > WATER.tip.v) { crash("Caught a wing tip", "A wing tip dug into the water and swung the aircraft round and over. Touch down with the wings level, and keep them so with the stick until you have stopped."); return false; }
                }
                if (part === "belly" || part === "nose") {
                    if (-vel.y > sinkMax * 1.4 && !st.floatT) { crash("Hard landing", `You met the water at ${(-vel.y).toFixed(1)} m/s. Water is as hard as a runway when you fall on it: flare, and settle on.`); return false; }
                }
                if (part === "nose" && under > WATER.drown && !st.engineOut) { st.engineOut = true; flash("Water in the propeller", "The engine has stopped. Nothing to do now but keep the nose up and the wings level.", 5); }
                if (part === "belly") belly = Math.max(belly, under);
                _rp.copy(_wp).sub(st.pos);
                if (st.dug && part === "nose" && V > WATER.over.v) dugIn(st, _ww, _rp, M, _F, _T);
            }
            if (s > 0) { _rp.copy(pt.at); _rp.x *= SP.span; _rp.applyQuaternion(st.q); pointWater(part, st, _ww, _rp, s, M, _F, _T); }
        }
        if (!pt.solid || _wp.y >= bed) continue;
        _rp.copy(_wp).sub(st.pos);
        if (wet) {
            anyBed = true;
            if (part === "top") { crashOver(); return false; }
            if (part === "wing" && V > WATER.tip.v) { crash("Caught a wing tip", "A wing tip dug into the sand under the water. Keep the wings level until you have stopped."); return false; }
            if (part === "nose" && !st.dug && V > WATER.over.v && st.gear >= 0.5 && level - bed < WATER.dig) st.dug = true;
            pointBed(st, _ww, _rp, bed - _wp.y, M, st.dug && part === "nose" && V > WATER.over.v, _F, _T);
            continue;
        }
        crash(why, pt.txt || "Keep the wings level and the nose up on the ground."); return false;
    }
    // gone over: the nose far down, or on its back, while in the water
    _up.set(0, 1, 0).applyQuaternion(st.q);
    // in the water, for the game's own sake (tick.js: neither flying nor down on the ground): for half a second after the last drop
    st.wetT = any ? 0.5 : Math.max(0, st.wetT - dt); st.inWater = st.wetT > 0;
    // (out of the water and off the ground again, a leg that folded has nothing left to dig into)
    if (!st.inWater && !st.wheels) st.dug = false;
    // gone over: on its back in the water, however slowly; or the nose far down while still moving; or a leg folded and the
    // nose in, once it stands on it or stops
    if (any && (_up.y < 0 || (_f.y < -WATER.over.sin || _up.y < 0.3) && V > WATER.over.v || st.dug && (_f.y < -WATER.over.dug || V < 1.5))) { crashOver(); return false; }
    // afloat: nothing under the wheels, the hull in the water. It floats a while, fills and goes; only while it is in the
    // water, and out of it the water drains again
    const afloatNow = belly > (st.flood > 0 ? 0.05 : 0.33) && V < 6;
    if (!afloatNow && st.floatT > 0 && belly <= 0) { st.floatT = Math.max(0, st.floatT - 2 * dt); st.flood = clamp((st.floatT - WATER.flood.hold) / WATER.flood.sink, 0, 1); }
    if (afloatNow) {
        if (!st.floatT) flash("Ditched", "Too deep to stand in. It floats for a moment, and then it goes.", 6);
        st.floatT += dt;
        st.flood = clamp((st.floatT - WATER.flood.hold) / WATER.flood.sink, 0, 1);
        // (under to the cabin roof: the flight is over)
        _wp.set(0, 0.55, -1).applyQuaternion(st.q).add(st.pos);
        const lv = levelOver(_wp.x, _wp.y, _wp.z, bedAt(_wp.x, _wp.z), groundAt(_wp.x, _wp.z));
        if (lv !== null && _wp.y < lv || st.floatT > WATER.flood.hold + WATER.flood.sink) { crash("Ditched in the water", DITCH); return false; }
    }
    return true;
}
// gone over: and where the water is too deep to have stood in at all, that is a ditching
function crashOver() {
    const { x, z } = st.pos, g = groundAt(x, z), level = levelOver(x, st.pos.y - 3, z, shelfBottom(land, x, z, g), g);
    if (level !== null && level - shelfBottom(land, x, z, g) > WATER.dig) crash(g < 0 ? "Ditched in the sea" : "Ditched in the water", DITCH);
    else crash("Nosed over", OVER);
}
const OVER = "The wheels dug in and the aircraft went over. In water, touch down as slowly as it will fly, nose high and with some power, on the mains: and only where it is shallow.";
export function physics(dt, c) {
    const { pos, vel, q, w } = st;
    st.tip = 0; st.tipClear += dt; if (st.tipClear > 1) st.tipT = st.tipDeep = 0;
    st.wade = 0; dryWheels();
    // cargo adds mass (longer runs, faster stalls, slower climbs) and inertia (slower to respond),
    // and the gear takes a softer touchdown when it carries more
    const M = MASS + st.cargo, kI = MASS / (MASS + 0.5 * st.cargo) / SP.inertia, sinkMax = sinkLimit();
    _f.set(0, 0, -1).applyQuaternion(q); _r.set(1, 0, 0).applyQuaternion(q);
    _qi.copy(q).invert();
    _va.copy(vel).sub(windV);   // the wing feels the air, not the ground
    _vb.copy(_va).applyQuaternion(_qi);
    const V = _va.length(), u = -_vb.z;
    const alpha = V > 2 ? Math.atan2(-_vb.y, u) : 0, beta = V > 2 ? Math.asin(clamp(_vb.x / V, -1, 1)) : 0;
    st.alpha = alpha; st.beta = beta; st.ias = V;
    // only the air flowing across the wing, along its chord, makes it lift; air flowing along the span (in a sideslip)
    // doesn't. c2: that share of the dynamic pressure, cos² of the sideslip. A plane skidding sideways loses its lift.
    const c2 = V > 2 ? (_vb.y * _vb.y + _vb.z * _vb.z) / (V * V) : 1, sb = V > 2 ? _vb.x / V : 0;
    // the control profile: Arcade tames the engine's swing, the wing drop and the stall's bite (src/data/profiles.js)
    const P = profile(), brk = P.stallBreak * SP.brk, H = SP.hull, J = SP.jet, span = SP.span * SP.wide, G = !J && SP.body && SP.body.wheels, legs = SP.body && SP.body.legs || LEGS;
    // (a jet's wheels too, in the fixed steps: in water it matters whether they are down)
    if (H) gearStep(dt, H); else if (SP.body && SP.body.wheels) wheelsStep(dt);
    const qd = 0.6125 * V * V, qn = qd / 1531, sq = Math.sqrt(qn);
    const stalled = alpha > 0.27 || alpha < SP.neg;
    // the spin of an aeroplane made for it (aircraft.js air.spin), 0 to 1: the wing held stalled and the rudder hard over. It
    // lasts only while the stick is held back and the rudder over: let go of either, and the wing flies again
    const spin = SP.spin && V > 10 && alpha > 0.2 ? smooth(0.2, 0.28, alpha) * smooth(0.6, 0.95, Math.abs(c.r)) * smooth(0.5, 0.85, c.e + st.trim) : 0;
    // ground effect: within about a wingspan of the surface induced drag falls away and lift rises a little
    const fresh = SP.floats > 0 || H ? freshLevel(pos.x, pos.z) : null;
    const hg = Math.max(0.3, pos.y + 0.7 - Math.max(fresh === null ? 0 : fresh, groundAt(pos.x, pos.z))), gr = (16 * hg / (10.2 * span)) ** 2, ge = gr / (1 + gr);
    // (a jet's air brakes stand out of the airflow over the wing: they take little lift in the air, and most of it on the wheels)
    const spoil = J ? 1 - (J.brake.lift + (J.brake.dump - J.brake.lift) * (1 - st.law)) * st.spoilPos : 1 - 0.3 * st.spoilPos, near = 1 + 0.12 * (1 - ge);
    const cl = (CLof(alpha, brk) + st.flapPos * SP.flap) * spoil * near;
    // the drag of making lift (and of a stalled wing) comes from the air across the wing too, like the lift itself
    const cd = cdAirframe(cl * c2, ge) + (H ? H.gear.cd * st.gear : G ? G.cd * st.gear : 0) + st.flapPos * (J ? J.flap.cd : 0.022) + (J ? J.brake.cd : 0.06) * st.spoilPos + (J ? J.appr.cd * st.appr : 0) + (stalled ? 0.9 * c2 * Math.sin(Math.abs(alpha)) ** 2 : 0) + 0.5 * spin;
    _F.set(0, -9.81 * M, 0);
    if (V > 0.5) {
        _a.copy(_va).divideScalar(V);
        _b.crossVectors(_r, _a);
        if (_b.lengthSq() > 1e-6) _F.addScaledVector(_b.normalize(), qd * c2 * SP.S * cl);
        _F.addScaledVector(_a, -qd * SP.S * cd);
        // side force: the fin and fuselage push back against a sideslip, and a fully sideways flow meets their whole
        // side like a flat plate
        _F.addScaledVector(_r, -qd * SP.bulk * (3 * sb * Math.sqrt(c2) + SP.fuse * sb * Math.abs(sb)));
    }
    const pw = st.rpm;
    _F.addScaledVector(_f, J ? jetForce(pw, u) : propForce(pw, u, qd, st.hot) + (SP.sail ? st.furl * (1 - pw) * (1 - pw) * SP.prop * qd : 0));      // (folded away, a glider's propeller drags nothing)

    // control and stability moments as angular accelerations (body axes: x pitch, y yaw (+ = nose left), z roll (+ = left))
    // The fin and rudder sit in the propeller's slipstream, which adds to the dynamic pressure on them as much as the
    // propeller pushes: most at full power standing still, fading as the thrust does with speed. qe: the rudder's
    // dynamic pressure. The slipstream blows along the nose, so it doesn't share the sideslip: the fin's pull back into
    // the airflow grows only with the square root of it (qy). Full rudder holds about 15° of sideslip, a little more
    // slow at full power.
    const qe = J ? qn : qn + 0.35 * pw * st.hot * Math.max(0, 1 - Math.max(u, 0) / SP.propV), qy = Math.sqrt(qn * qe);
    const E = clamp(c.e + st.trim, -1, 1), wash = J ? 0 : pw * 0.3 * Math.max(0, 1 - V / 30);
    // P-factor and engine torque: at high power and low speed the nose swings left and the plane rolls left
    const pf = pw * Math.max(0, 1 - V / 45) * SP.pf * P.pFactor;
    // weight and balance: the crates ride in the hold behind the centre of gravity, so a loaded plane
    // wants to pitch up (more so the more the wing lifts) and is less steady in pitch
    const cg = Math.min(1.5, st.cargo / 400);
    // each wing half meets the air at its own angle: the wing going down at a steeper one, the wing going up
    // at a shallower one. Below the stall that only damps the roll (the w.z term in aZ); past it the dropping
    // wing loses lift and keeps dropping, and its extra drag swings the nose after it: a wing drop. Real wings
    // never stall quite evenly, so a slow wander in the two angles decides which wing goes first.
    const dA = V > 10 ? clamp(w.z * 2.2 * span / V, -0.3, 0.3) : 0, wander = (noise(st.t * 0.6, 4.2) - 0.5) * 0.03;
    const aL = alpha + dA + wander, aR = alpha - dA - wander, wd = P.wingDrop * SP.drop;
    const asym = CLof(aL, brk) - CLof(aR, brk) - 5 * (aL - aR), sdrag = a => 0.9 * Math.sin(a) ** 2 * smooth(0.25, 0.32, Math.abs(a));
    // rough air rocks the wings and bobs the nose
    const tb = J ? st.turb * Math.min(qn, 1) : st.turb * qn, tX = tb ? tb * (noise(st.t * 1.3, 73) - 0.5) * 1.2 : 0, tZ = tb ? tb * (noise(st.t * 1.7, 61) - 0.5) * 2.5 : 0;
    // the elevator pushes the nose down less far than it pulls it up (its travel is about 28° up and 21° down): holding
    // a wing upside down at a negative angle of attack takes most of the forward stick. An aircraft that only settles in
    // the stall (`settle`) has a short pull, most of it in the first half of the stick
    // (a jet's stick asks for g, flight/jet.js; the tail damps the nose against the path it flies, so a steady pull keeps its g)
    const fA = J ? firmA(V) : 1, fR = fA * fA, roll = (SP.roll === 1 ? 1 : 1 + (SP.roll - 1) * (0.25 + 0.75 * smooth(24, 40, V))) * (1 - SP.soft + SP.soft * Math.abs(c.a));   // (strong ailerons are milder slow, so a clumsy turn does not roll right over)
    const rest = J ? REST : restAngle(M, qd * c2 * SP.S * spoil * near, st.flapPos * SP.flap);
    if (J) _up.set(0, 1, 0).applyQuaternion(q);
    const aX = J ? tX + 12 * qn * (jetAngle(E, M, qd * c2 * SP.S * spoil * near, st.flapPos * SP.flap, _f, _up) - alpha) - (4.5 * sq + 0.6) * (w.x - (V > 15 ? st.law * (qd * c2 * SP.S * cl / M - 9.81 * _up.y) / V : 0)) - SP.settle * qn * Math.max(0, alpha - 0.24) : tX + 12 * qn * (rest + (SP.load ? reach(E, M, qd * c2 * SP.S * spoil * near, st.flapPos * SP.flap, V, sq, rest) : E > 0 ? SP.settle ? SP.pull * (1.75 - 0.75 * E) : SP.pull : 0.25) * E - alpha) + 0.6 * qn * cl * cg + 4.5 * wash * E - (4.5 * sq + 0.6) * w.x - (SP.settle ? SP.settle * qn * Math.max(0, alpha - 0.2) : 0);
    const aY = -6 * qy * beta - SP.rudder * qe * c.r * fR + 0.7 * qn * c.a * fA + 0.5 * pf - (3 * sq + 0.5) * w.y + 4 * qn * (sdrag(aL) - sdrag(aR)) * wd;
    const aZ = tZ - 5 * qn * c.a * fA * roll + 1.5 * qn * beta + 0.25 * pf - (4 * sq + 0.5) * w.z - 9 * qn * asym * wd;

    // the spin (spinning, above): the stalled inner wing drags the aeroplane round its own flight path, nose held up in it
    let sX = 0, sY = 0, sZ = 0;
    if (spin) {
        const W = c.r > 0 ? -SP.spin : SP.spin;
        st.spun = 1;
        sX = 3 * spin * (20 * (0.45 - alpha) - 2 * w.x); sY = 3 * spin * (W * -_vb.y / V - w.y); sZ = 3 * spin * (W * u / V - w.z);
    } else if (st.spun > 0) {
        // out of it, with the stick let go, the tail brings the nose up out of the dive at up to 3.5 g, until it is level
        st.spun = c.e < -0.2 || _f.y > -0.05 ? 0 : Math.max(0, st.spun - dt / 8);
        if (st.spun > 0 && c.e < 0.2 && V > 28 && _r.y * _r.y < 0.8) sX = 12 * qn * clamp((3.5 * M * 9.81 / Math.max(qd * c2 * SP.S, 1) - 0.25) / 5, 0, 0.2);
    }

    _T.set(0, 0, 0);
    _ww.copy(w).applyQuaternion(q);
    let wheels = 0, sink = 0, afloat = 0;
    const floats = SP.floats > 0, top = SEAS.top;
    // the stick held well forward: the nose is pushed into the water, and the water may have it (data/shallows.js ski.push)
    const push = smooth(WATER.ski.push[0], WATER.ski.push[1], -c.e);
    // and it carries only near level, and at speed for this aircraft's own clean stall (data/shallows.js ski.level, ski.stall)
    // (nor just after a wing has been well in: the water has that side of her)
    const upright = st.tipDeep > WATER.ski.tip ? 0 : smooth(WATER.ski.level[0], WATER.ski.level[1], _up.set(0, 1, 0).applyQuaternion(q).y), ride = (1 - push) * upright, vs = stallV(M, 0);
    for (let wi = 0; wi < WHEELS.length; wi++) {
        const wh = WHEELS[wi];
        // (a flying boat has the wheels and the tail bumper its hull data gives, and they carry it only when they are down)
        if (H && (!H.gear.at[wi] || st.gear < 0.7)) { wh.comp = 0; wh.on = wh.first = false; continue; }
        _rp.copy(H || SP.body ? wheelAt(wi) : wh.p);
        // with floats fitted the wheels stand out below their keels
        if (floats) _rp.y -= FLOATS.drop;
        _rp.applyQuaternion(q);
        _wp.copy(_rp).add(pos);
        const gh0 = groundAt(_wp.x, _wp.z), wheeled = !H && !floats;
        let surf = gh0 >= 0 ? surfaceAt(_wp.x, _wp.z) : SURF.paved, gh = gh0 >= 0 ? gh0 + bumpAt(surf, _wp.x, _wp.z) * SP.rough : gh0, level = null;
        if (wheeled) {
            // the bottom (off a beach, the shelf), and the water over it
            const bed = shelfBottom(land, _wp.x, _wp.z, gh0);
            if (gh0 < 0) gh = bed + (bed > -0.15 ? bumpAt(SURF.rough, _wp.x, _wp.z) * SP.rough * (1 + bed / 0.15) : 0);
            level = levelOver(_wp.x, _wp.y, _wp.z, bed, gh0);
            if (level !== null && level > gh) surf = WATER.sand; else if (gh0 < 0) surf = SURF.rough;
        }
        // (a flying boat's wheels roll on the bottom: it drives down a beach into the water, and out again)
        const pen = (H || wheeled ? gh : Math.max(gh, gh0 < 0 && _wp.y < top ? waterAt(_wp.x, _wp.z) : 0)) - _wp.y;
        wh.comp = Math.max(0, pen);
        if (wheeled && level !== null && !wh.skid && st.gear >= 0.5) {
            const h = level - Math.max(_wp.y, gh);
            if (h > 0.004) {
                const leg = Math.max(0.2, (H || SP.body ? hullHard(H || SP.body) : HARD)[0][1].y - (SP.body ? SP.body.at[wi][1] : wh.p.y));
                const drag = wheelWater(wi, st, _ww, _rp, _wp, h, level, SP.tyre, wh.nose ? SP.ski * noseSki(h) : SP.ski, leg, wh.nose ? WATER.noseDrag : 1, level - gh > WATER.dig && upright > 0, ride, vs, M, _F, _T);
                st.wade = Math.max(st.wade, h);
                wh.drag = drag;
            } else wh.drag = 0;
        } else wh.drag = 0;
        if (pen <= 0) { wh.on = wh.first = false; continue; }
        // (the wheels are up: the belly takes the water)
        if (wheeled && st.gear < 0.5 && level !== null && level > gh) { wh.comp = 0; wh.on = wh.first = false; continue; }
        // (on floats the wheels may trail in the water: the floats carry the aircraft there)
        if (gh < 0 && floats) { wh.comp = 0; wh.on = wh.first = false; continue; }
        // the ground's slope around the wheel: it pushes back square to the surface, so on a sloped strip some of
        // the weight runs downhill, and the wheels roll and brake along the slope
        const at = wheeled ? bedAt : groundAt;
        _n.set((at(_wp.x - 1, _wp.z) - at(_wp.x + 1, _wp.z)) / 2, 1, (at(_wp.x, _wp.z - 1) - at(_wp.x, _wp.z + 1)) / 2).normalize();
        _pv.crossVectors(_ww, _rp).add(vel);
        const vn = _pv.dot(_n);
        // the sink rate as each wheel meets the ground; past the gear's rating it bottoms out, far past it the gear breaks
        if (!wh.on) { wh.on = true; wh.first = true; st.impact = Math.max(st.impact, -vn); }
        // (only where there is a bottom within its reach to dig into: over deep water the drag alone does its work)
        const shallow = level !== null && level - gh < WATER.dig;
        // (a nosewheel slammed down into water folds: the aeroplane goes over by that, not "lands hard")
        if (-vn > sinkMax * 1.4 && wh.nose && shallow) { st.dug = true; continue; }
        if (-vn > sinkMax * 1.4 && st.dug) continue;
        if (-vn > sinkMax * 1.4) return crash("Hard landing", `You hit the ground at ${(-vn).toFixed(1)} m/s and the gear broke. It is rated for ${sinkMax.toFixed(1)} m/s${st.cargo ? " with this load" : ""}. Flare: ease back just above the runway so you settle on.`);
        if (!wh.skid) { wheels++; sink = Math.max(sink, -vn); }
        // sprung legs with about 30 cm of travel, then a stiff stop when the gear bottoms out
        let N = Math.max(0, legs.k * (38000 * pen + (pen > 0.3 ? 500000 * (pen - 0.3) : 0) - 4200 * vn));
        // the nosewheel's leg folds back when the water and the bottom push on it with more than it can take
        if (wh.nose && wheeled && st.dug) continue;
        if (wh.nose && wh.drag > 0 && shallow && Math.hypot(wh.drag, legs.k * Math.max(0, 38000 * pen - WATER.impact * 4200 * vn)) > WATER.fold * M * 9.81) { st.dug = true; continue; }
        _d.copy(_f); _d.y = 0;
        if (_d.lengthSq() < 1e-6) _d.set(0, 0, -1);
        _d.normalize();
        if (wh.nose) _d.applyAxisAngle(UP, -c.r * 0.55 / (1 + V / 8));   // nosewheel steers with the rudder pedals
        _d.addScaledVector(_n, -_d.dot(_n)).normalize();
        _lat.crossVectors(_d, _n);
        const vl = _pv.dot(_d), vt = _pv.dot(_lat);
        // sideways slide as each main wheel meets the ground (again, after a bounce)
        // (the plane's own slide across its nose, so a wing rocking as it lands doesn't count)
        if (wh.main && wh.first && !(wheeled && level !== null && level > gh) && (st.airT > 1.5 || st.tdT > 0)) {
            wh.first = false;
            const slide = Math.abs(vel.dot(_lat));
            st.drift = Math.max(st.drift, slide);
            if (slide > sideLimit() * 2) return crash("Gear collapsed", `You touched down sliding sideways at ${slide.toFixed(1)} m/s and the gear folded. In a crosswind, crab into the wind on the approach, then straighten the nose with the rudder just before the wheels touch, and lower the upwind wing to stop the drift.`);
        }
        const braking = wh.main && st.brake;
        const mu = wh.skid ? 0.4 : braking ? SP.brake * surf.brake : surf === SURF.paved || surf === WATER.sand ? surf.roll : surf.roll * SP.rough;
        if (!wh.skid) st.surf = surf;
        // a stiff hold when braking so a full-power run-up doesn't creep
        _Fc.copy(_n).multiplyScalar(N).addScaledVector(_d, -clamp(vl * legs.k * (braking ? 40000 : 3000), -mu * N, mu * N)).addScaledVector(_lat, -clamp(vt * legs.k * 5000, -0.85 * N, 0.85 * N));
        _F.add(_Fc);
        _T.add(_tq.crossVectors(_rp, _Fc));
    }
    // The floats: each rides the waves on four points a side. A point under the surface is pushed up square to it
    // (buoyancy, by how deep it is; the water resists its sinking further), planes at speed (lift that grows with the
    // square of the speed along the float, so the floats climb onto their steps and the drag falls away), drags
    // along the float and resists being pushed sideways. All against the water's own motion in the wave. A wave's
    // face met at speed slaps the bows up; too hard a meeting breaks the floats, and bows buried at speed nose it over.
    if (floats && hg < 8) {
        const FL = FLOATS, n = FL.along.length * 2, Fmax = FL.reserve * FL.mass * 9.81 / n, L = nearSea(groundAt, pos.x, pos.z);
        _d.copy(_f); _d.y = 0;
        if (_d.lengthSq() < 1e-6) _d.set(0, 0, -1);
        _d.normalize(); _lat.crossVectors(_d, UP);
        for (let i = 0; i < n; i++) {
            _rp.set(i & 1 ? FL.x : -FL.x, FL.y + FL.rise[i >> 1], FL.along[i >> 1]).applyQuaternion(q);
            _wp.copy(_rp).add(pos);
            const gh = groundAt(_wp.x, _wp.z);
            _pv.crossVectors(_ww, _rp).add(vel);
            const lake = fresh !== null && gh < fresh;
            if (gh >= 0 && !lake) {
                // a keel on the ground (a gear bottomed out, a beach): a skid
                WET[i] = false;
                const pen = gh - _wp.y;
                if (pen <= 0) continue;
                const N = Math.max(0, 90000 * pen - 6000 * _pv.y), vh = Math.hypot(_pv.x, _pv.z) || 1, mu = Math.min(0.5 * N, 4000 * vh) / vh;
                _Fc.set(-_pv.x * mu, N, -_pv.z * mu);
            } else {
                if (_wp.y >= (lake ? fresh : top)) { WET[i] = false; continue; }
                if (lake) { _sea.h = fresh; _sea.sx = _sea.sz = _sea.vx = _sea.vy = _sea.vz = 0; }
                else seaAt(SEAS, L, _wp.x, _wp.z, st.t, _sea);
                const s = Math.max(_sea.h, gh) - _wp.y;
                if (s <= 0) { WET[i] = false; continue; }
                afloat++;
                const frac = Math.min(1, s / FL.depth), wet = Math.min(1, s / FL.skim);
                _n.set(-_sea.sx, 1, -_sea.sz).normalize();
                _pv.x -= _sea.vx; _pv.y -= _sea.vy; _pv.z -= _sea.vz;
                const vn = _pv.dot(_n), vf = _pv.dot(_d);
                // the sink rate as each point meets the water: its own, and a share of what the wave's face adds at speed
                if (!WET[i]) {
                    WET[i] = true;
                    const hit = -_pv.y + FL.face * Math.max(0, _pv.y - vn);
                    st.impact = Math.max(st.impact, hit);
                    st.slap = Math.max(st.slap, hit);
                    if (hit > FL.slam * sinkMax) return crash("Floats broken", `A float met the water at ${hit.toFixed(1)} m/s and broke up. They take ${(FL.slam * sinkMax).toFixed(1)} m/s${st.cargo ? " with this load" : ""}. Alight slowly, nose a little up, and across a rough sea's wind waves rather than into their faces.`);
                }
                if (i < 2 && s > FL.depth + FL.dig && Math.abs(vf) > FL.digV) return crash("Nosed over", "The floats' bows dug into the water at speed and the aircraft went over. Keep the nose a little up on the water, and ease the stick back as a wave comes.");
                _Fc.copy(_n).multiplyScalar(Math.max(0, Fmax * frac - FL.damp * Math.max(frac, 0.5 * wet) * vn));
                // planing, on the forebody (step: each station's share): the lift of a plate skimming at vf, more as it
                // sinks into the water and less as it rises off it
                _Fc.y += Math.min(FL.lift * FL.step[i >> 1] * wet * Math.abs(vf) * Math.max(0, Math.abs(vf) - FL.heave * _pv.y), FL.plane * Fmax);
                _Fc.addScaledVector(_d, -Math.sign(vf) * (FL.drag[0] * frac + FL.drag[1] * wet) * vf * vf - FL.drag[2] * frac * vf);
                _Fc.addScaledVector(_lat, -FL.side * _pv.dot(_lat) * (frac + 0.2 * wet));
            }
            _F.add(_Fc);
            _T.add(_tq.crossVectors(_rp, _Fc));
        }
    }
    // wheels in the water: the stick held back, with the airflow and the propeller's blast over the tail, takes weight off the nose
    if (st.wade > 0) _T.addScaledVector(_r, WATER.hold * M * Math.max(0, E) * Math.min(1, 2 * qn + 0.7 * pw));
    st.keel = 0;
    if (H) { afloat = hg < 8 ? hullForces(H, c, _F, _T, fresh, sinkMax) : 0; if (afloat === undefined) return; }
    st.afloat = afloat;
    if (!H && !floats) { if (airframe(dt, M, sinkMax) === false) return; }
    else for (const [why, p, txt] of H || SP.body ? hullHard(H || SP.body) : HARD) {
        _wp.copy(p); _wp.x *= SP.span;
        _wp.applyQuaternion(q).add(pos);
        const gh = groundAt(_wp.x, _wp.z);
        if (_wp.y >= Math.max(gh, gh < 0 && _wp.y < top ? waterAt(_wp.x, _wp.z) : 0)) continue;
        if (gh < 0) {
            // a wing tip that only brushes the water at flying speed throws spray and flies on (data/sea.js TIP)
            if (!H && why === "Wingtip strike" && !afloat && brush(waterAt(_wp.x, _wp.z) - _wp.y, p.x, dt)) continue;
            // (the hull is made for it: only over on its back, fin or canopy under, is it lost; hull.js has the wing tips)
            if (H) { if (why === "Flipped over") return crash("Capsized", "The aircraft rolled over in the water. Keep the wings level, and turn gently at speed."); continue; }
            // on floats the airframe may take spray; a wingtip or the cabin top in the water is a capsize
            if (floats) {
                if (/Wingtip|Flipped/.test(why)) return crash("Capsized", "A wing went into the water and the aircraft rolled over. On the water keep the wings level with the ailerons, and turn only slowly; a rough sea's waves on the beam will roll you.");
                if (why === "Nosed in") return crash("Nosed over", "The nose went under. Keep it a little up on the water.");
                continue;
            }
        }
        // (a flying boat nosing onto a shore at a walking pace leans on its wing tip or tail and comes to no harm)
        if (H && why !== "Flipped over" && vel.length() < H.lean) { _rp.copy(_wp).sub(pos); _Fc.set(-600 * vel.x, 15000 * (gh - _wp.y) + 2 * M, -600 * vel.z); _F.add(_Fc); _T.add(_tq.crossVectors(_rp, _Fc)); continue; }
        return crash(why, txt || "Keep the wings level and the nose up on the ground.");
    }
    st.wheels = wheels;
    if (J) { lawStep(dt, wheels); warnStep(dt, V, wheels, Math.sqrt(M * 9.81 / (0.6125 * SP.S * (1.6 + SP.flap * st.flapPos)))); }
    // the load along the cabin floor, in g (everything but gravity, along the plane's up axis): 1 in level flight,
    // negative pushing over or upside down. The engine's fuel feed reads it (flight/systems.js).
    _up.set(0, 1, 0).applyQuaternion(q);
    st.gz = (_F.dot(_up) / M + 9.81 * _up.y) / 9.81;

    vel.addScaledVector(_F, dt / M);
    pos.addScaledVector(vel, dt);
    _T.applyQuaternion(_qi);
    w.x += (aX + sX + _T.x / INERTIA.x / legs.turn) * kI * dt;
    w.y += (aY + sY + _T.y / INERTIA.y / legs.turn) * kI * dt;
    w.z += (aZ + sZ + _T.z / INERTIA.z / legs.turn) * kI * dt;
    const wl = w.length();
    if (wl > 1e-6) { _dq.setFromAxisAngle(_a.copy(w).divideScalar(wl), wl * dt); q.multiply(_dq).normalize(); }
    if (pos.y > 3000) { pos.y = 3000; vel.y = Math.min(vel.y, 0); }
}

// other modules can read these, but only this one can assign them: they go through these setters
export function setWind(v) { wind = v; }
export function setHotWarned(v) { hotWarned = v; }
