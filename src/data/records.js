// ---------- content: the records ----------
// Plain data, no logic: src/records.js has the rules. A record counts all by itself in free flying, anywhere, in any
// aircraft: it is one thing done, in its own unit. Bump VERSION when a number changes; a record's own `v` when what it
// counts changes, so that old results no longer compare.
//   unit    "m" or "s"; low: a smaller figure is better; craft: kept by aircraft, with the best of all on top
//   least   the figure it takes to go on the board (for `low`: the most)
export const VERSION = 1;

export const RECORDS = [
    // the longest way flown without the wheels rising more than `under` m over land or water, at more than `speed` m/s
    { id: "low", v: 1, name: "Low flyer", short: "Low", tag: "Stay under 10 m.", unit: "m", low: false, craft: false, least: 200, under: 10, speed: 18 },
    // from the first touch to standing still, upright, on land
    { id: "landing", v: 1, name: "Shortest landing", short: "Landing", tag: "From touch to standstill.", unit: "m", low: true, craft: true, least: 600, still: 1, bounce: 2 },
    // from where the wheels start rolling to where they leave the ground
    { id: "takeoff", v: 1, name: "Shortest take-off", short: "Take-off", tag: "From first roll to airborne.", unit: "m", low: true, craft: true, least: 600, gone: 1.5 },
    // the longest way with the wheels in the water, flying away or stopping upright afterwards
    { id: "ski", v: 1, name: "Water skier", short: "Skiing", tag: "Wheels on the water.", unit: "m", low: false, craft: false, least: 30, gap: 0.6, speed: 8 },
];
// the line that counts along is shown from this share of `least` on, or of the best there is
export const SHOW = 0.5;
export const record = id => RECORDS.find(r => r.id === id) || null;
