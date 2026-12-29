// ---------- the records: the rules ----------
// What counts by itself in free flying (src/data/records.js), fed once every fixed physics step, so the same flight gives
// the same figures at any frame rate. Pure: no DOM, no three.js (src/recording.js feeds it and takes what it finds to the
// board). Distances are summed from the speed, so a change of frame under the aircraft moves nothing.
//
// A step: { dt, v: ground speed (m/s), wheels: how many are down on something, wet: a wheel in the water, height: the lowest
// wheel over the land or the still water (m), runway: over one, upright: the aircraft the right way up, y: its height,
// floating: it floats }
//
// update() returns the results finished in this step: [{ id, score }]; live() what is being counted: [{ id, value }]
import { RECORDS, record } from "./data/records.js";

const GONE = 1.5;   // how long off the ground (s) before it has left it, and longer than any bounce
export function makeRecorder(only = RECORDS.map(r => r.id)) {
    const R = Object.fromEntries(only.map(id => [id, record(id)]));
    let low = 0, step = 0, dropped = 0, roll = null, land = null, ski = null, air = 0, down = 0, last = null;
    const api = {
        // (the tests fly by hand in the steps through this: tests/record-pilots.js)
        pilot: null,
        reset() { low = 0; step = 0; dropped = 0; roll = land = ski = null; air = 0; down = 0; last = null; },
        update(s) {
            const out = [], done = (id, score) => { const r = R[id]; if (r && (r.low ? score <= r.least && score > 0 : score >= r.least)) out.push({ id, score: Math.round(score) }); };
            const d = s.v * s.dt, wasAir = air;
            const touching = s.wheels > 0 || s.wet || s.floating;
            air = touching ? 0 : air + s.dt;
            down = s.wheels > 0 && !s.wet ? down + s.dt : 0;
            // ---- low flying
            if (R.low) {
                const U = R.low.under;
                while (step + 1 < U.length && low >= U[step + 1][0]) { step++; dropped = R.low.grace; }
                const top = dropped > 0 ? U[step - 1][1] : U[step][1], there = !touching && s.height < top && s.v > R.low.speed && s.upright;
                dropped = Math.max(0, dropped - s.dt);
                // (held over a runway: not counted, but not the end of it either)
                if (there) { if (!s.runway) low += d; }
                else { done("low", low); low = 0; step = 0; dropped = 0; }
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
            return out;
        },
        live() {
            const out = [];
            if (low > 0) out.push({ id: "low", value: low, under: R.low.under[step][1] });
            if (roll && roll.run > 0) out.push({ id: "takeoff", value: roll.run });
            if (land) out.push({ id: "landing", value: land.run });
            if (ski) out.push({ id: "ski", value: ski.run });
            return out;
        },
    };
    return api;
}
