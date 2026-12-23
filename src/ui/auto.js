import { clamp, smooth } from "../util.js";
import { MASS } from "../progress.js";
import { groundAt, stallV } from "../world/jobs.js";
import { st } from "../flight/physics.js";

// ---------- the flaps and the brakes, worked for the player ----------
// What a pilot's left hand would do, so that nobody has to be told about it: the flight model (flight/physics.js) only
// sees the flaps' setting, the brake and the air brakes, as before. Stepped with the physics (input.js controlStep), so
// a flight is the same at any frame rate. It goes by speed as a share of the stall speed at the weight carried, so it
// suits every aircraft, light or loaded.
//   Flaps (st.flaps, 0 to 2 notches): one notch for the take-off, in again as the speed builds; both on the way down to
//   land; in when fast. The setting itself moves slowly (RATE), so the lift never jumps.
//   Brakes: with the throttle closed and the wheels on the ground, until power is added. A touch in a bounce is not yet a
//   landing (SETTLE), and a hop after one doesn't let go (HOLD): the brakes come on once and stay on.
// The flight tests set the flaps and the brakes themselves: auto.on = false leaves both alone.
export const auto = { on: true };
const RATE = 0.3, SETTLE = 0.3, HOLD = 0.6;
const CLOSED = 0.03, OPEN = 0.05;               // the throttle: closed under the first, opened over the second
const LOW = 250, GLIDE = 60;                    // how high up the landing flaps may come out (m): with an engine, without one
const LOOK = 24;                                // the height over the ground is looked up every so many steps
let look = 0, agl = 0, ground = 0, landing = false;
// the aircraft put somewhere: parked with its take-off flaps out and held by its brakes, or flying
export function autoReset(air = false) {
    look = 0; landing = false; ground = air ? 0 : HOLD;
    st.flaps = st.flapPos = auto.on && !air ? 1 : 0;
    st.brake = auto.on && !air; st.spoil = 0;
}
export function autoStep(h) {
    if (!auto.on) return;
    // (an engine that has stopped pushes nothing, wherever the throttle stands)
    const dead = st.fuel <= 0 || st.engineOut, thr = dead ? 0 : st.thr;
    // how long the wheels have been on the ground, running back twice as fast while they are off it
    ground = clamp(ground + (st.wheels > 0 ? h : -2 * h), 0, 2 * HOLD);
    if (st.brake) { if (thr > OPEN || ground <= 0) st.brake = false; }
    // (once all three wheels are down; a nose held up long after the touchdown doesn't wait for ever)
    else if (thr <= CLOSED && st.wheels > 0 && (st.wheels >= 3 ? ground >= SETTLE : ground >= HOLD * 1.5)) { st.brake = true; ground = 2 * HOLD; }
    // the air brakes put the weight on the wheels while they roll, and fold away once stopped
    st.spoil = st.brake && st.vel.lengthSq() > 9 ? 1 : 0;

    if (--look <= 0) { look = LOOK; agl = st.pos.y - Math.max(0, groundAt(st.pos.x, st.pos.z)); }
    let want = 1;
    if (ground > 0 || st.afloat) landing = false;
    else {
        const r = st.ias / stallV(MASS + st.cargo, 0);
        if (landing) landing = thr < 0.7 && agl < LOW * 1.3 && r < 2.1;
        else landing = thr < 0.5 && agl < (dead ? GLIDE : LOW) && st.vel.y < -0.7 && r < 1.9;
        want = Math.max(smooth(1.55, 1.25, r), landing ? 2 * smooth(1.9, 1.45, r) : 0);
    }
    st.flaps += clamp(want - st.flaps, -RATE * h, RATE * h);
}
