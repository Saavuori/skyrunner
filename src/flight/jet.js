import { clamp } from "../util.js";
import { SP, profile } from "../progress.js";
import { st } from "./physics.js";
import { groundAt } from "../world/jobs.js";

// ---------- a jet: its turbine, its stick and its brakes ----------
// For an aircraft with `jet` in src/data/aircraft.js (through spec() as SP.jet); flight/physics.js and flight/systems.js
// ask here where a jet differs from a propeller aircraft. Everything steps with the physics (240 Hz), no state but st's.

// the turbine: st.rpm is the share of full thrust it makes. It winds up slowly from idle and faster the faster it already
// turns, by at most up[0] + up[1] × rpm a second, eases in over the last part, and winds down at `down` a second
// In the air with the flaps at landing it idles faster (J.appr.rpm, approach idle), so that full power is there in half the
// time; on the wheels it drops to ground idle. What that pushes more, the air brakes take up: they stand out while the
// throttle is back (st.appr, 0 to 1) and fold as it opens, before the turbine has answered
export function turbineTick(dt) {
    const J = SP.jet, T = J.spool, A = J.appr, lit = st.fuel > 0 && !st.engineOut, land = lit && st.flapPos > 1.5;
    const rt = lit ? Math.max(st.thr, land && st.wheels === 0 ? A.rpm : 0) : 0, d = rt - st.rpm, out = (land ? clamp(1 - st.thr / A.rpm, 0, 1) : 0) - st.appr;
    st.appr += clamp(out, -dt / A.time, dt / A.time);
    // (pumps feed it: it runs on in any attitude)
    st.feed += (1 - st.feed) * Math.min(1, dt / 0.4);
    st.rpm += d > 0 ? Math.min(d * T.ease, T.up[0] + T.up[1] * st.rpm) * dt : Math.max(d * T.ease, -T.down) * dt;
    // the gas behind the turbine, on the scale the other engines' heads use: it warms and cools fast and never overheats
    const H = st.fuel > 0 && !st.engineOut ? J.heat[0] + J.heat[1] * st.rpm : 30;
    st.cht += (H - st.cht) * Math.min(1, dt / 3);
    st.hot = 1;
}
// the push along the nose (N) at power pw and forward airspeed u: nearly the same at any speed, and a little at idle
export function jetForce(pw, u) {
    const J = SP.jet, lit = st.fuel > 0 && !st.engineOut;
    return SP.thrust * (lit ? J.idle + (1 - J.idle) * pw : 0) * Math.max(0, 1 - J.lapse * Math.max(u, 0));
}
// how much of the ailerons' and the rudder's throw is left at airspeed V: less above J.firm, so the jet rolls as briskly at
// 280 knots as at 120 and the rudder never swings it hard sideways
export const firmA = V => Math.min(1, SP.jet.firm / Math.max(V, 1));
// The stick asks for a load factor (g), not for an angle of attack: hands off, the jet goes on along the line it flies at
// any speed, with nothing to trim; full back is J.g[1], full forward J.g[0], however fast. Slow, the wing's angle is held
// back instead: hands off to J.angle[0], full back to J.angle[1], just short of the stall, so the nose sinks by itself.
//   E: the stick and trim; M: the mass (kg); lift: the newtons of lift a lift coefficient of 1 makes now; add: the lift
//   coefficient the flaps add; f, up: the nose's and the cabin roof's directions (world)
// Returns the angle of attack to hold (rad).
export function jetAngle(E, M, lift, add, f, up) {
    const J = SP.jet, W = M * 9.81; let a = E > 0 ? J.angle[0] + (J.angle[1] - J.angle[0]) * E : J.angle[0];
    // st.law: 0 on the wheels, where the stick sets the angle as in the other aircraft, to 1 a moment after leaving the ground
    const ground = J.angle[2] + (E > 0 ? J.angle[1] - J.angle[2] : 0.12) * E;
    if (st.law <= 0) return ground;
    // hands off: what holds the line; where the game helps with turns, also what holds the height in one of up to J.turn's bank
    const level = Math.sqrt(Math.max(0, 1 - f.y * f.y)), help = profile().turnCoord > 0 && up.y > 0.3 ? Math.max(up.y / Math.max(level, 0.1), J.turn) : 1;
    // and near the ground at full power with nobody pushing, what ends a sink: power alone saves a low approach, in every
    // style at approach speeds (a trimmed aeroplane lifts its nose with power too), with the game's help also faster
    const save = (profile().turnCoord > 0 || st.ias < J.firm) && st.thr > 0.8 && st.vel.y < 0 && E > -0.1 && heightOver() < J.warn.high ? Math.min(J.save[0], -st.vel.y * J.save[1]) : 0;
    if (save > 0) a = Math.max(a, J.angle[0] + (J.angle[1] - J.angle[0]) * J.save[2]);
    const n0 = level / Math.min(1, help) + save, n = E > 0 ? n0 + (Math.max(J.g[1], n0) - n0) * E : n0 + (n0 - J.g[0]) * E;
    // Slow, a held angle would trade speed for height and back, over and over. So the slower it is (the fewer g the wing can
    // still make, from calm[1] down to calm[2]), the more a climb lowers the angle the stick can reach, and it settles instead
    const can = (0.25 + 5 * J.angle[1] + add) * lift / W, slow = clamp((J.calm[1] - can) / (J.calm[1] - J.calm[2]), 0, 1);
    const top = a - J.calm[0] * slow * Math.max(0, E) * Math.max(0, st.vel.y / Math.max(st.ias, 20));
    const air = clamp((n * W / Math.max(lift, 1) - add - 0.25) / 5, -0.13, Math.max(top, 0));
    return ground + (air - ground) * st.law;
}
const heightOver = () => st.pos.y - Math.max(0, groundAt(st.pos.x, st.pos.z)) - SP.body.ride;
// Low and slow with the engine down: a turbine needs seconds to answer, so st.warn comes on before the speed is too low to
// save, from where the speed will be in W.lead s at the rate it is falling. W.slow: the speed that is too low, as a share of
// the stall's for the flaps set. A steady glide with the engine down can also sink too fast to stop in the height left:
// W.sink[1] m for each m/s of sink over W.sink[0]. Under W.high m over the ground, and not in the
// flare (under W.low[0] m for the speed, W.low[1] for the sink); off again once the throttle or the engine is up, or the
// speed back and the sink gone. Stepped with the physics. The HUD shows it and sounds it (ui/hud.js).
export function warnStep(dt, V, wheels, stall) {
    const W = SP.jet.warn, s = Math.min(1, dt / W.over);
    st.fall += ((V - st.was) / dt - st.fall) * s; st.was = V; st.sinks += (-st.vel.y - st.sinks) * s;
    if (wheels > 0 || st.airT < 2 || st.rpm > W.rpm || st.thr > W.rpm) { st.warn = false; return; }
    const k = st.warn ? 1.04 : 1, slow = V + Math.min(0, st.fall) * W.lead < W.slow * k * stall && st.vel.y < 0.5, room = (st.sinks - W.sink[0]) * W.sink[1] * k * k;
    const h = slow || room > W.low[1] ? heightOver() : 0;
    st.warn = h < W.high && ((slow && h > W.low[0]) || (h < room && h > W.low[1]));
}
// st.law's step: over to the air's rule in J.ease s, back on the wheels in a fifth of it
export function lawStep(dt, wheels) { st.law = clamp((st.law || 0) + (wheels > 0 ? -5 : 1) * dt / SP.jet.ease, 0, 1); }
// The wheels see to themselves: away above W.up m/s, out again below W.down or near the ground, always out on it. Only
// what is drawn, and on a propeller aircraft their drag (st.gear, 1 down to 0 up): the flight model's wheels are always there, so nobody can land without them.
export function wheelsStep(dt) {
    const W = SP.body.wheels, V = st.ias;
    if (st.wheels > 0 || V < W.down || heightOver() < W.low) st.gearTo = 1; else if (V > W.up) st.gearTo = 0;
    st.gear = clamp(st.gear + clamp(st.gearTo - st.gear, -dt / W.time, dt / W.time), 0, 1);
}
