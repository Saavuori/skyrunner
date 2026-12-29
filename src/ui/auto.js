import { V3, clamp, smooth } from "../util.js";
import { MASS, SP } from "../progress.js";
import { genRw, groundAt, land, stallV } from "../world/jobs.js";
import { st } from "../flight/physics.js";

// ---------- the flaps and the air brakes, worked for the player; the wheel brakes ----------
// What a pilot's left hand would do, so that nobody has to be told about it: the flight model (flight/physics.js) only
// sees the flaps' setting, the brake and the air brakes, as before. Stepped with the physics (input.js controlStep), so
// a flight is the same at any frame rate. It goes by speed as a share of the stall speed at the weight carried, so it
// suits every aircraft, light or loaded.
//   Flaps (st.flaps, 0 to 2 notches): one notch for the take-off, in again as the speed builds; both on the way down to
//   land; in when fast. The setting itself moves slowly (RATE), so the lift never jumps.
//   Wheel brakes (st.brake): the player's own, on while the brake is held (auto.pedal, from input.js: Space, the touch
//   button or the gamepad's) and the wheels are down, whatever the throttle. The one thing done for the player is the
//   parking brake: with the throttle closed, an aircraft that has all but stopped (PARK) is held, until power is added.
//   One that the slope would not let stop, or that the player has just braked, is held from a walking pace (WALK). The air
//   brakes come out while the wheel brakes are on and the aircraft rolls, and stay in on the ground otherwise.
//   A motor glider with its engine off (aircraft.js sail) is on the way down only in line with a runway (or a few metres up):
//   else it is sailing, along a hillside perhaps, and stays clean. Its long wings hardly come down, so the air brakes stand out,
//   as much as it is too high or too fast for the runway; open the throttle and they fold.
//   Every other aircraft in the air with the throttle closed: the air brakes stand out, so that it slows as soon as it is asked
//   to, and fold as it comes near its landing speed, close over the ground, in a hard pull or on its back, and with power.
// The flight tests set the flaps and the brakes themselves: auto.on = false leaves both alone.
// (auto.foot: a brake held by something other than the player's hand, taken with the pedal: a computer pilot's, in the steps)
export const auto = { on: true, pedal: false, foot: false };
const RATE = 0.3, HOLD = 0.6, PARK = 0.3, WALK = 1;
const CLOSED = 0.03, OPEN = 0.05;               // the throttle: closed under the first, opened over the second
const LOW = 250, GLIDE = 60;                    // how high up the landing flaps may come out (m): with an engine, without one
const LOOK = 24;                                // the height over the ground is looked up every so many steps
const NEAR = 1600, SIDE = 220, LINE = 0.85;      // in line with a runway: how far before it, how far beside it (m), and the cosine of the angle to it
const FAR = 0.06, STEEP = 0.11;                 // how steep the way down to it is (height by distance): the flaps come out and the air brakes start to, are all out
const IN = 110;                                 // how far past the near end the way down leads (m)
const KEEP = 0.055, FAST = 1.45;                // on a flatter way than this the flaps go in again; faster than this (by the stall speed) it is slowed down
const SLOWED = [1.2, 1.4], CLEAR = [8, 25], PULL = [0.15, 0.2], LEAST = 0.15;   // the air brakes in the air: all in and all out by speed (by the stall speed) and by height (m); in again by the wing's angle (rad); the throttle they start to come out at
// how steep the way down to the runway ahead is, for a glider in line with one; 0 when there is none
function wayDown() {
    const { pos, vel } = st, v = Math.hypot(vel.x, vel.z) || 1; let best = 0;
    const one = rw => {
        const x = pos.x - rw.x, z = pos.z - rw.z, s = vel.x * rw.dx + vel.z * rw.dz < 0 ? -1 : 1, on = (x * rw.dx + z * rw.dz) * s, to = -rw.len / 2 - on;   // (to its near end)
        if (Math.abs(x * rw.dz - z * rw.dx) > SIDE || to > NEAR || on > rw.len / 2 - 60 || (vel.x * rw.dx + vel.z * rw.dz) * s < LINE * v) return;
        const h = pos.y - rw.elev; if (h > 0 && h < LOW) best = Math.max(best, h / Math.max(to + IN, 20));   // (to a point a little way in, so that it never comes down short)
    };
    for (const is of land) if (is.rw) one(is.rw);
    for (const rw of genRw) one(rw);
    return best;
}
let look = 0, agl = 0, ground = 0, landing = false, steep = 0, park = false;
const _n = new V3();
// whether the ground under the nose and tail is steeper than the wheels' rolling friction
function sloping() {
    _n.set(0, 0, -1).applyQuaternion(st.q);
    const l = Math.hypot(_n.x, _n.z) || 1, x = _n.x / l * 3, z = _n.z / l * 3, p = st.pos;
    return Math.abs(groundAt(p.x + x, p.z + z) - groundAt(p.x - x, p.z - z)) / 6 > (st.surf ? st.surf.roll : 0.02);
}
// the aircraft put somewhere: parked with its take-off flaps out and held by its parking brake, or flying
export function autoReset(air = false) {
    look = 0; landing = false; steep = 0; ground = air ? 0 : HOLD;
    auto.foot = false;
    st.flaps = st.flapPos = auto.on && !air ? 1 : 0;
    park = st.brake = auto.on && !air; st.spoil = 0;
}
export function autoStep(h) {
    if (!auto.on) return;
    // (an engine that has stopped pushes nothing, wherever the throttle stands)
    const dead = st.fuel <= 0 || st.engineOut, thr = dead ? 0 : st.thr;
    // how long the wheels have been on the ground, running back twice as fast while they are off it
    ground = clamp(ground + (st.wheels > 0 ? h : -2 * h), 0, 2 * HOLD);
    const v = st.vel.length();
    if (thr > OPEN || ground <= 0) park = false;
    else if (!park && thr <= CLOSED && st.wheels > 0 && v < WALK) park = v < PARK || st.brake || sloping();
    st.brake = park || (auto.pedal || auto.foot) && ground > 0;
    // the air brakes put the weight on the wheels while they roll, and fold away once stopped
    st.spoil = st.brake && v > 3 ? 1 : 0;

    if (--look <= 0) { look = LOOK; agl = st.pos.y - Math.max(0, groundAt(st.pos.x, st.pos.z)); steep = SP.sail ? wayDown() : 0; }
    let want = 1;
    const sailing = SP.sail && thr <= CLOSED;
    if (ground > 0 || st.afloat) landing = false;
    else {
        const r = st.ias / stallV(MASS + st.cargo, 0);
        if (sailing) landing = (agl < 15 || steep > (landing ? KEEP : FAR) || steep > 0.035 && r > FAST) && r < 2.3;
        else if (landing) landing = thr < 0.7 && agl < LOW * 1.3 && r < 2.1;
        else landing = thr < 0.5 && agl < (dead ? GLIDE : LOW) && st.vel.y < -0.7 && r < 1.9;
        if (sailing && landing) st.spoil = Math.max(smooth(FAR, STEEP, steep), steep > 0 ? smooth(FAST - 0.05, FAST + 0.25, r) : 0);
        // (not with a dead engine, when every metre of the glide counts)
        else if (!SP.sail && !dead) st.spoil = smooth(LEAST, CLOSED, thr) * smooth(...SLOWED, r) * smooth(...CLEAR, agl) * smooth(PULL[1], PULL[0], Math.abs(st.alpha));
        want = Math.max(sailing ? 0 : smooth(1.55, 1.25, r), landing ? 2 * smooth(1.9, 1.45, r) : 0);
    }
    st.flaps += clamp(want - st.flaps, -RATE * h, RATE * h);
}
