// ---------- content: cargo, missions and what landings pay ----------
// Plain data, no logic: world/jobs.js builds the job list from it and game.js pays out by it.
export const VERSION = 1;

export const CRATE = 50;   // kg in a crate (a passenger counts as one)
// goods for plain cargo: [what, pay factor]
export const GOODS = [["mail", 1], ["fresh fish", 1.25], ["spare parts", 1.1], ["medicine", 1.4], ["coconuts", 0.9], ["tools", 1.05], ["ice cream", 1.3], ["timber", 0.95]];
// a job pays per crate: (base + perKm × the distance in km) × the goods' factor, rounded, × the mission's rate.
// The jobs on offer go to the nearest `count` airstrips that a full tank reaches with `range` of it to spare.
export const PAY = { base: 8, perKm: 10 };
export const JOBS = { count: 3, range: 0.8 };
// Mission kinds. label: what the job list says ({goods}, {limit} and {bonus} filled in); from: offered once this
// many islands are reached (progress.js reach()); upTo: a job's roll below this makes it this kind (checked in OFFER's order,
// so the chances are the gaps between them); rate: pay per seat or crate against plain cargo.
export const MISSIONS = {
    cargo: { label: "{goods}" },
    // passengers lose comfort (per second) in steep banks, hard pulls and pushes and at the stall horn, and on a firm
    // or heavy touchdown; at bonusAt % or more they pay a bonus, below it they pay that much less
    passengers: { label: "passengers: a smooth ride pays", from: 1, upTo: 0.2, goods: "passengers", rate: 1.35,
        comfort: { bank: 40, bankLoss: 4, gLow: 0.3, gHigh: 1.8, gLoss: 10, stallAlpha: 0.22, stallLoss: 15, nag: 6, firm: 10, heavy: 30, bonusAt: 95, bonus: 0.2 } },
    // medicine against the clock: limit = distance / per + add seconds; on time pays onTime more, late costs `late`
    medical: { label: "medicine: {limit} limit", from: 2, upTo: 0.33, goods: "medicine", rate: 1.2, limit: { per: 38, add: 75 }, onTime: 0.5, late: 0.4 },
    // a check flight: the examiner cuts the engine `after` s into the flight, once the strip is within `within` m and
    // an easy glide (glide × height) but still `closest` m off; a dead-stick landing pays the bonus
    glide: { label: "check flight: engine cut, +{bonus}", from: 3, upTo: 0.42, goods: "an examiner", rate: 1, bonus: 150, cut: { within: 2600, glide: 7, closest: 700, after: 5 } },
};
export const OFFER = ["passengers", "medical", "glide"];
// what a landing pays on top: coins, or shares of the job's pay
export const REWARDS = {
    newIsland: { base: 120, perIsland: 80 }, butter: 60, smooth: 25, newStrip: 60,
    gentle: 0.1, firm: 0.25, heavy: 0.5, crosswind: 0.1, crosswindFrom: 3, shortField: 0.15, repairs: 30,
};
