// ---------- content: cargo, missions and what landings pay ----------
// Plain data, no logic: how each kind of load flies (flight/physics.js) and what a landing pays (game.js). The contracts
// that carry the loads are in src/data/contracts.js (Mission Control).
export const VERSION = 2;

export const CRATE = 50;   // kg in a crate (a passenger counts as one)
// Contracts go to airstrips that a full tank reaches with `range` of it to spare.
export const JOBS = { range: 0.8 };
// The kinds of load a contract's leg flies as. label: what the hub says of a load ({goods}, {limit} and {bonus}
// filled in).
export const MISSIONS = {
    cargo: { label: "{goods}" },
    // passengers lose comfort (per second) in steep banks, hard pulls and pushes and at the stall horn, and on a firm
    // or heavy touchdown; at bonusAt % or more they pay a bonus, below it they pay that much less
    passengers: { label: "passengers: a smooth ride pays",
        comfort: { bank: 40, bankLoss: 4, gLow: 0.3, gHigh: 1.8, gLoss: 10, stallAlpha: 0.22, stallLoss: 15, nag: 6, firm: 10, heavy: 30, bonusAt: 95, bonus: 0.2 } },
    // against the clock (the leg sets the limit): on time pays onTime more, late costs `late`
    medical: { label: "against the clock: {limit} limit", onTime: 0.5, late: 0.4 },
    // a check flight: the examiner cuts the engine `after` s into the flight, once the strip is within `within` m and
    // an easy glide (glide × height) but still `closest` m off; a dead-stick landing pays the bonus
    glide: { label: "check flight: engine cut, +{bonus}", cut: { within: 2600, glide: 7, closest: 700, after: 5 } },
};
// what a landing pays on top: coins, or shares of the job's pay
export const REWARDS = {
    newIsland: { base: 120, perIsland: 80 }, butter: 60, smooth: 25, newStrip: 60,
    gentle: 0.1, firm: 0.25, heavy: 0.5, crosswind: 0.1, crosswindFrom: 3, shortField: 0.15, repairs: 30,
};
