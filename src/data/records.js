// ---------- content: the records ----------
// Plain data, no logic: src/records.js has the rules. A record counts all by itself in free flying, anywhere, in any
// aircraft: it is one thing done, in its own unit. Bump VERSION when a number changes; a record's own `v` when what it
// counts changes, so that old results no longer compare.
//   unit    "m" or "s"; low: a smaller figure is better; craft: kept by aircraft, with the best of all on top
//   least   the figure it takes to go on the board (for `low`: the most)
export const VERSION = 1;

export const RECORDS = [
    // the longest way flown with the wheels under a ceiling over land or water, at more than `speed` m/s. The ceiling comes
    // down as the flight goes on, so that it ends by skill and not by patience: `under` is [from how many metres, the ceiling
    // (m)], and for `grace` s after a step down the one before still holds
    { id: "low", v: 1, name: "Low flyer", short: "Low", tag: "Stay under 10 m. The ceiling comes down as you go.", unit: "m", low: false, craft: false, least: 200, under: [[0, 10], [1000, 7], [3000, 5], [6000, 3]], grace: 2, speed: 18 },
    // from the first touch to standing still, upright, on land
    { id: "landing", v: 1, name: "Shortest landing", short: "Landing", tag: "From touch to standstill.", unit: "m", low: true, craft: true, least: 600, still: 1, bounce: 2 },
    // from where the wheels start rolling to where they leave the ground
    { id: "takeoff", v: 1, name: "Shortest take-off", short: "Take-off", tag: "From first roll to airborne.", unit: "m", low: true, craft: true, least: 600, gone: 1.5 },
    // the longest way with the wheels in the water, flying away or stopping upright afterwards
    { id: "ski", v: 1, name: "Water skier", short: "Skiing", tag: "Wheels on the water.", unit: "m", low: false, craft: false, least: 30, gap: 0.6, speed: 8 },
    // the longest way flown with the engine off or idle, from under `under` m over the ground, never climbing more than `gain`
    // over where it began (the height to spend is the same for everybody), and ending in a landing that stops the right way up
    { id: "glide", v: 1, name: "Silent glider", short: "Gliding", tag: "Engine off, from under 300 m, to a safe landing.", unit: "m", low: false, craft: true, least: 500, under: 300, gain: 30, idle: 0.05, still: 1 },
    // the longest way on your back, low over land or water: the ceiling comes down as the low flyer's does
    { id: "inverted", v: 1, name: "Upside down", short: "Upside down", tag: "On your back, under 100 m. The ceiling comes down as you go.", unit: "m", low: false, craft: true, least: 100, under: [[0, 100], [1000, 60], [3000, 30]], grace: 2 },
    // a whole loop, wings level, and how low its lowest point was
    { id: "loop", v: 1, name: "Lowest loop", short: "Loop", tag: "A whole loop. Lower is better.", unit: "m", low: true, craft: true, least: 100, longest: 25 },
    // the gentlest touch that ends standing the right way up, after `air` s in the air
    { id: "soft", v: 1, name: "Softest landing", short: "Touch", tag: "Touch down softly and stop.", unit: "cm/s", low: true, craft: true, least: 100, air: 10, still: 1 },
];
// the line that counts along is shown from this share of `least` on, or of the best there is
export const SHOW = 0.5;
export const record = id => RECORDS.find(r => r.id === id) || null;
