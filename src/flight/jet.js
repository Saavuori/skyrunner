import { clamp } from "../util.js";
import { SP, profile } from "../progress.js";
import { st } from "./physics.js";

// ---------- a jet: its turbine, its stick and its brakes ----------
// For an aircraft with `jet` in src/data/aircraft.js (through spec() as SP.jet); flight/physics.js and flight/systems.js
// ask here where a jet differs from a propeller aircraft. Everything steps with the physics (240 Hz), no state but st's.

// the turbine: st.rpm is the share of full thrust it makes. It winds up slowly from idle and faster the faster it already
// turns, by at most up[0] + up[1] × rpm a second, eases in over the last part, and winds down at `down` a second
export function turbineTick(dt) {
    const J = SP.jet, T = J.spool, rt = st.fuel > 0 && !st.engineOut ? st.thr : 0, d = rt - st.rpm;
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
    const J = SP.jet, W = M * 9.81, a = E > 0 ? J.angle[0] + (J.angle[1] - J.angle[0]) * E : J.angle[0];
    // st.law: 0 on the wheels, where the stick sets the angle as in the other aircraft, to 1 a moment after leaving the ground
    const ground = J.angle[2] + (E > 0 ? J.angle[1] - J.angle[2] : 0.12) * E;
    if (st.law <= 0) return ground;
    // hands off: what holds the line; where the game helps with turns, also what holds the height in one of up to J.turn's bank
    const level = Math.sqrt(Math.max(0, 1 - f.y * f.y)), help = profile().turnCoord > 0 && up.y > 0.3 ? Math.max(up.y / Math.max(level, 0.1), J.turn) : 1;
    const n0 = level / Math.min(1, help), n = E > 0 ? n0 + (Math.max(J.g[1], n0) - n0) * E : n0 + (n0 - J.g[0]) * E;
    // Slow, a held angle would trade speed for height and back, over and over. So the slower it is (the fewer g the wing can
    // still make, from calm[1] down to calm[2]), the more a climb lowers the angle the stick can reach, and it settles instead
    const can = (0.25 + 5 * J.angle[1] + add) * lift / W, slow = clamp((J.calm[1] - can) / (J.calm[1] - J.calm[2]), 0, 1);
    const top = a - J.calm[0] * slow * Math.max(0, E) * Math.max(0, st.vel.y / Math.max(st.ias, 20));
    const air = clamp((n * W / Math.max(lift, 1) - add - 0.25) / 5, -0.13, Math.max(top, 0));
    return ground + (air - ground) * st.law;
}
// st.law's step: over to the air's rule in J.ease s, back on the wheels in a fifth of it
export function lawStep(dt, wheels) { st.law = clamp((st.law || 0) + (wheels > 0 ? -5 : 1) * dt / SP.jet.ease, 0, 1); }
