// ---------- birds that rise: a flock roosting in the trees (or standing in the shallows) that goes up as an aircraft comes ----------
// The behaviour only, with no drawing and no DOM: world/wildlife.js draws what this says, the tests run it in Node.
// A flock is at roost until the aircraft is within `wake` m of it (straight line); then all go up, each a moment after the
// one before, and circle above the place for as long as the aircraft stays and `stay` s more; then they come down again.
// An aircraft that comes back on the way down sends them up again. Pure: the same calls give the same flock.
export const FLUSH = { spread: 2.5, rise: 2.2, settle: 6, rest: 4 };

export const makeFlock = () => ({ state: "roost", up: 0, down: 0, rest: 0 });

// dist: how far the aircraft is from the middle of the flock (m), or Infinity with none
export function stepFlock(F, spec, dist, dt) {
    const near = dist < spec.wake, stay = spec.stay ?? 18;
    if (F.state === "roost") {
        F.rest = Math.max(0, F.rest - dt);
        if (near && !F.rest) { F.state = "up"; F.up = 0; F.away = 0; }
    } else if (F.state === "up") {
        F.up += dt; F.away = near ? 0 : F.away + dt;
        if (F.away > stay) { F.state = "down"; F.down = 0; }
    } else {
        F.up += dt; F.down += dt;
        // (those not yet down turn back up; the whole flock takes off afresh from where it is in the air)
        if (near && F.down < FLUSH.settle * 0.5) { F.state = "up"; F.away = 0; F.down = 0; }
        else if (F.down > FLUSH.settle + FLUSH.spread) { F.state = "roost"; F.up = 0; F.down = 0; F.rest = FLUSH.rest; }
    }
    return F;
}
// how far bird number i (its own delay d, 0 to 1) is from its roost, 0 to 1: the same sums as the shader's
const ease = x => { x = x < 0 ? 0 : x > 1 ? 1 : x; return x * x * (3 - 2 * x); };
export const aloft = (F, d) => F.state === "roost" ? 0 : ease((F.up - d * FLUSH.spread) / FLUSH.rise) * (F.state === "down" ? 1 - ease((F.down - d * FLUSH.spread) / FLUSH.settle) : 1);
