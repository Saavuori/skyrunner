// ---------- the records: the rules ----------
// What counts by itself in free flying (src/data/records.js), fed once every fixed physics step, so the same flight gives
// the same figures at any frame rate. Pure: no DOM, no three.js (src/recording.js feeds it and takes what it finds to the
// board). Distances are summed from the speed, so a change of frame under the aircraft moves nothing.
//
// A step: { thr, up: the roof's share of straight up (1 upright, -1 on its back), side: how far a wing is down (the right wing's
// direction, up), nose: the nose's (1 straight up), sink: the hardest sink onto the wheels lately (m/s), vy,
// dt, v: ground speed (m/s), wheels: how many are down on something, wet: a wheel in the water, height: the lowest
// wheel over the land or the still water (m), runway: over one, upright: the aircraft the right way up, y: its height,
// floating: it floats }
//
// a ceiling that comes down as the way gets longer (`under`: [from m, ceiling m]), the one before still holding for `grace` s
// after a step: how one flight is held to it
function ceiling(R) {
    let step = 0, left = 0;
    return {
        // the ceiling now, `way` m into the flight
        now(way, dt) {
            const U = R.under;
            while (step + 1 < U.length && way >= U[step + 1][0]) { step++; left = R.grace; }
            const top = left > 0 ? U[step - 1][1] : U[step][1];
            left = Math.max(0, left - dt);
            return top;
        },
        get next() { return R.under[step][1]; },
        reset() { step = 0; left = 0; },
    };
}
// update() returns the results finished in this step: [{ id, score }]; live() what is being counted: [{ id, value }]
import { RECORDS, record } from "./data/records.js";

const GONE = 1.5;   // how long off the ground (s) before it has left it, and longer than any bounce
export function makeRecorder(only = RECORDS.map(r => r.id)) {
    const R = Object.fromEntries(only.map(id => [id, record(id)]));
    const lowTop = R.low && ceiling(R.low), backTop = R.inverted && ceiling(R.inverted);
    let sinking = 0, back0 = 1e9, low = 0, glide = null, back = 0, loop = null, soft = null, roll = null, land = null, ski = null, air = 0, down = 0, last = null;
    const api = {
        // (the tests fly by hand in the steps through this: tests/record-pilots.js)
        pilot: null,
        reset() { low = 0; glide = loop = soft = null; sinking = 0; back0 = 1e9; back = 0; if (lowTop) lowTop.reset(); if (backTop) backTop.reset(); roll = land = ski = null; air = 0; down = 0; last = null; },
        update(s) {
            const out = [], done = (id, score) => { const r = R[id]; if (r && (r.low ? score <= r.least && score > 0 : score >= r.least)) out.push({ id, score: Math.round(score) }); };
            const d = s.v * s.dt, wasAir = air;
            const touching = s.wheels > 0 || s.wet || s.floating;
            air = touching ? 0 : air + s.dt;
            down = s.wheels > 0 && !s.wet ? down + s.dt : 0;
            // ---- low flying
            if (R.low) {
                const top = lowTop.now(low, s.dt), there = !touching && s.height < top && s.v > R.low.speed && s.upright;
                // (held over a runway: not counted, but not the end of it either)
                if (there) { if (!s.runway) low += d; }
                else { done("low", low); low = 0; lowTop.reset(); }
            }
            // ---- the take-off run: from where the wheels start to roll to where they leave the ground for good
            if (roll) {
                if (s.wet || !s.upright) roll = null;
                else if (air === 0) { if (s.v < 0.5) roll = { run: 0, lift: null }; else { roll.run += d; roll.lift = null; } }
                else {
                    if (!roll.lift) roll.lift = { run: roll.run, y: s.y };
                    // (off a cliff's edge it has not taken off: it must have climbed)
                    if (air >= GONE) { if (s.y > roll.lift.y) done("takeoff", roll.lift.run); roll = null; }
                }
            }
            if (!roll && s.wheels >= 2 && !s.wet && s.v < 0.5 && s.upright) roll = { run: 0, lift: null };
            // ---- the landing: from the first touch to standing still
            if (land) {
                land.run += d;
                if (s.wet || !s.upright || air >= (R.landing ? R.landing.bounce : GONE)) land = null;
                else if (s.v < (R.landing ? R.landing.still : 1) && s.wheels >= 2) { done("landing", land.run); land = null; }
            } else if (R.landing && wasAir >= GONE && s.wheels > 0 && !s.wet && s.upright) land = { run: 0 };
            // ---- water skiing: the wheels in the water, then flying away or stopping the right way up
            if (R.ski) {
                if (s.wet && !s.floating && s.v > R.ski.speed) { ski = ski || { run: 0, out: 0 }; ski.run += d; ski.out = 0; }
                else if (ski) {
                    ski.out += s.dt;
                    if (!s.upright || s.floating) ski = null;
                    // (away: off the water and on the way; or rolled to a stop, on the sand or in the shallows)
                    else if (ski.out > R.ski.gap && (air >= GONE || s.v < 1)) { done("ski", ski.run); ski = null; }
                }
            }
            // ---- gliding: engine off or idle, from low down, to a landing that stops
            if (R.glide) {
                const G = R.glide, quiet = s.thr <= G.idle;
                if (!glide) { if (quiet && !touching && air > GONE && s.height < G.under && s.upright) glide = { run: 0, top: s.y + G.gain, down: false }; }
                else if (!quiet || s.wet || !s.upright || (!glide.down && (s.y > glide.top || s.height >= G.under))) glide = null;
                else {
                    if (s.wheels > 0) glide.down = true;
                    if (!glide.down) glide.run += d;
                    else if (s.v < G.still && s.wheels >= 2) { done("glide", glide.run); glide = null; }
                    else if (air >= 2) glide = null;
                }
            }
            // ---- on its back, low down
            if (R.inverted) {
                if (!touching && s.up < -0.7 && s.height < backTop.now(back, s.dt)) back += d;
                else { if (back > 0 && !touching) done("inverted", back); back = 0; backTop.reset(); }
            }
            // ---- a loop: nose up, over on its back, nose down, upright again, wings level all the way
            if (R.loop) {
                if (!loop) { if (!touching && s.up > 0.3 && s.nose > 0.5 && Math.abs(s.side) < 0.4) loop = { at: 1, t: 0, least: Math.min(s.height, back0) }; }
                else {
                    loop.t += s.dt; loop.least = Math.min(loop.least, s.height);
                    if (touching || Math.abs(s.side) > 0.6 || loop.t > R.loop.longest) loop = null;
                    else if (loop.at === 1 && s.up < -0.6) loop.at = 2;
                    else if (loop.at === 2 && s.nose < -0.5) loop.at = 3;
                    else if (loop.at === 3 && s.up > 0.7 && s.vy >= 0) { done("loop", Math.max(1, loop.least)); loop = null; }
                    else if (loop.at === 1 && s.nose < 0) loop = null;
                }
                // (the pull into a loop starts before the nose is high: the lowest of the last few seconds counts with it)
                back0 = Math.min(s.height, back0 + 15 * s.dt);
            }
            // ---- the softest landing: how fast she was sinking as the wheels met the ground, the hardest of her touches (a nose
            // wheel coming down after the others is not one), once she stands
            if (R.soft) {
                const met = wasAir > 0.05 && s.wheels > 0, sink = Math.max(0, -sinking);
                if (soft) {
                    if (met) soft.sink = Math.max(soft.sink, sink);
                    if (s.wet || !s.upright || air >= 2) soft = null;
                    else if (s.v < R.soft.still && s.wheels >= 2) { done("soft", Math.max(1, soft.sink * 100)); soft = null; }
                } else if (wasAir >= R.soft.air && s.wheels > 0 && !s.wet && s.upright) soft = { sink };
            }
            sinking = s.vy || 0;
            return out;
        },
        live() {
            const out = [];
            if (low > 0) out.push({ id: "low", value: low, under: lowTop.next });
            if (roll && roll.run > 0) out.push({ id: "takeoff", value: roll.run });
            if (land) out.push({ id: "landing", value: land.run });
            if (ski) out.push({ id: "ski", value: ski.run });
            if (glide && glide.run > 0) out.push({ id: "glide", value: glide.run });
            if (back > 0) out.push({ id: "inverted", value: back, under: backTop.next });
            return out;
        },
    };
    return api;
}
