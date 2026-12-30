// ---------- content: the challenges ----------
// Plain data, no logic: src/challenges.js has the rules, src/run.js flies them, src/render/course.js draws them. Everything
// is fixed, so that results can be compared: aircraft, start, weather and its seed, wind, the hour. A fourth challenge of
// one of these kinds needs only an entry here. Bump VERSION when a number changes; bump a challenge's own `v` when its
// course or scoring changes so that old results no longer compare (the board keeps them apart).
//
// Every place is given in its island's own frame (metres from the island's middle, x east, z south), and heights over the
// sea, so a course moves with its island.
//   isle     the authored island (data/epic.js key)
//   brief    the one thing that matters, said before the first try
//   ac       the aircraft (data/aircraft.js), as built
//   wx       { kind (data/weather.js), seed }; wind: { from (degrees), spd (m/s) }; clock: the hour
//   limit    the run ends after this many seconds
//   start    speed (m/s), throttle and flaps (notches) the run begins with, flying, trimmed to hold that speed
export const VERSION = 2;

export const MEDALS = { bronze: 400, silver: 700, gold: 900 };
export const MAX = 1000;

export const CHALLENGES = [
    {
        id: "spot", v: 1, kind: "spot", name: "Spot landing", brief: "Touch down on the striped line, softly.", tag: "Land on the painted line, softly.", place: "Stillwater's sandbank",
        isle: "stillwater", ac: "runner", wx: { kind: "calm", seed: 11 }, wind: { from: 40, spd: 1.5 }, clock: 10, limit: 90,
        // strip: the island's place; sense: which way it is landed (1 along its heading, -1 against); line: metres past the threshold
        strip: "bank", sense: 1, line: 90,
        // the start: back m short of the line, up m above the strip, speed (m/s), throttle
        // (short: some 13 seconds to the line)
        start: { back: 420, up: 30, speed: 31, throttle: 0.2, flaps: 1 },
        // points: by how far from the line ([metres, points], straight between them: the first metres count), by the sink rate, and by how straight
        // (sideways drift m/s, nose off its track in degrees, metres off the middle of the strip), each full and zero
        // nobody gets a medal without coming near the spot: `needs` the line's points for each, and below `near` of them the
        // rest of the points count only in that share
        score: { line: [[3, 500], [22, 250], [100, 50], [150, 0]], soft: [300, 0.5, 3], straight: [200, [0.3, 2.5], [2, 15], [1.5, 10]], near: 150, needs: { bronze: 100, silver: 250, gold: 400 } },
        // off the runway, touching down or rolling: the points by this
        off: 0.5,
    },
    {
        id: "gates", v: 1, kind: "gates", name: "Gate run", brief: "Follow the canyon, fly through the gold gates.", tag: "Down the canyon to the sea, against the clock.", place: "The stone blades",
        isle: "hacklestone", ac: "runner", wx: { kind: "calm", seed: 23 }, wind: { from: 250, spd: 2 }, clock: 17.2, limit: 75,
        start: { at: [-800, -536], y: 168, hdg: 90, speed: 40, throttle: 0.35 },
        // the gates, in order: middle, heading flown through, half width, and the opening's bottom and top
        gates: [
            { at: [-520, -535], hdg: 90, w: 14, y: [143, 167] },
            { at: [-340, -548], hdg: 92, w: 14, y: [133, 157] },
            { at: [-150, -515], hdg: 90, w: 14, y: [123, 147] },
            { at: [40, -520], hdg: 88, w: 14, y: [103, 127] },
            { at: [230, -530], hdg: 90, w: 13, y: [82, 106] },
            { at: [420, -485], hdg: 94, w: 13, y: [60, 84] },
            { at: [610, -498], hdg: 92, w: 13, y: [42, 66] },
            { at: [800, -548], hdg: 100, w: 13, y: [28, 52] },
            { at: [1000, -556], hdg: 92, w: 12, y: [12, 36] },
            { at: [1180, -562], hdg: 90, w: 16, y: [5, 30] },
        ],
        // seconds for full points and for none; seconds a missed gate costs; points a passed gate is worth if the run ends early
        time: [41, 68], miss: 4, each: 40,
    },
    {
        id: "skim", v: 2, kind: "skim", name: "Sea skimmer", brief: "Keep your wheels on the water. Hold her deep for the star.", tag: "Ski the reef on your wheels: long and steady.", place: "Stillwater's reef",
        isle: "stillwater", ac: "runner", wx: { kind: "calm", seed: 37 }, wind: { from: 300, spd: 1.2 }, clock: 12, limit: 80,
        // the line to follow: smoothed through these points; wide: how far off it still counts (m); under: how low the
        // wheels must be to count at all (m above the water)
        line: [[-2650, -1420], [-2500, -1760], [-2220, -1970], [-2010, -2220]], wide: 25, under: 8,
        start: { back: 200, y: 18, speed: 34, throttle: 0.55 },
        // points per metre along the line with the wheels on the water: base, × a multiplier that grows from 1 to `mult` over
        // `grow` metres skied without leaving it (off it for longer than `gap` s it starts again); flown low without touching,
        // only `low` of the base
        rate: { base: 0.24, mult: 3, grow: 350, gap: 0.6, low: 0.25 },
        // the bold: the tyres at least `from` m deep for `for` m without a break earns a star and `bonus` points
        deep: { from: 0.075, for: 80, bonus: 100 },
        // the narrows: pairs of buoys `at` m along the line, `w` m to each side of it. Between them with the wheels below `under`
        // doubles what is scored for the next `for` m
        narrows: { at: [300, 580, 860], w: 8, under: 3, for: 160 },
    },
];
export const challenge = id => CHALLENGES.find(c => c.id === id) || null;
