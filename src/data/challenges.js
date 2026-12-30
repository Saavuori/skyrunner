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
        id: "gates", v: 2, kind: "gates", name: "Gate run", brief: "Through the needle's eye, round the great tooth, down the gorge and out to sea.", tag: "Through the stone and out to sea, against the clock.", place: "The stone blades",
        isle: "hacklestone", ac: "runner", wx: { kind: "calm", seed: 23 }, wind: { from: 250, spd: 2 }, clock: 17.2, limit: 130,
        start: { at: [-540, -198], y: 158, hdg: 101, speed: 36, throttle: 0.35 },
        // the gates, in order: middle, heading flown through, half width, and the opening's bottom and top. Out of the sunken garden along its
        // lane, through the needle's eye into the court, round the great tooth, down into the gorge and out to sea along the southern lane
        gates: [
            { at: [-370, -164], hdg: 101, w: 16, y: [146, 170] },
            { at: [-230, -136], hdg: 97, w: 16, y: [146, 170] },
            { at: [-100, -133], hdg: 91, w: 15, y: [148, 172] },
            { at: [20, -133], hdg: 90, w: 15, y: [146, 170] },
            { at: [110, -133], hdg: 90, w: 14, y: [144, 168] },
            { at: [170, -133], hdg: 76, w: 10, y: [140, 164] },
            { at: [330, -188], hdg: 81, w: 18, y: [134, 158] },
            { at: [508, -186], hdg: 113, w: 18, y: [130, 154] },
            { at: [620, -65], hdg: 144, w: 13, y: [122, 146] },
            { at: [726, 118], hdg: 154, w: 16, y: [104, 128] },
            { at: [818, 340], hdg: 142, w: 18, y: [82, 106] },
            { at: [965, 427], hdg: 109, w: 18, y: [46, 70] },
            { at: [1110, 443], hdg: 102, w: 12, y: [20, 44] },
            { at: [1280, 496], hdg: 95, w: 16, y: [8, 32] },
            { at: [1460, 474], hdg: 85, w: 16, y: [4, 28] },
            { at: [1640, 465], hdg: 87, w: 22, y: [3, 27] },
        ],
        // seconds for full points and for none; seconds a missed gate costs; points a passed gate is worth if the run ends early
        time: [60, 104], miss: 4, each: 25,
    },
    {
        id: "skim", v: 2, kind: "skim", name: "Sea skimmer", brief: "Keep your wheels on the water. Hold her deep for the star.", tag: "Ski the reef on your wheels: long and steady.", place: "Stillwater's reef",
        isle: "stillwater", ac: "runner", wx: { kind: "calm", seed: 37 }, wind: { from: 300, spd: 1.2 }, clock: 12, limit: 80,
        // the line to follow: smoothed through these points; wide: how far off it still counts (m); under: how low the
        // wheels must be to count at all (m above the water)
        line: [[-2650, -1420], [-2437, -1686], [-2223, -1953], [-2010, -2220]], wide: 35, under: 8,
        start: { back: 150, y: 5, speed: 34, throttle: 0.6 },
        // points per metre along the line with the wheels on the water: base, × a multiplier that grows from 1 to `mult` over
        // `grow` metres skied without leaving it (off it for longer than `gap` s it starts again); flown low without touching,
        // only `low` of the base
        rate: { base: 0.42, mult: 2, grow: 300, gap: 0.6, low: 0.5 },
        // the bold: the tyres at least `from` m deep for `for` m without a break earns a star and `bonus` points
        deep: { from: 0.045, for: 40, bonus: 80 },
        // the narrows: pairs of buoys `at` m along the line, `w` m to each side of it. Between them with the wheels below `under`
        // doubles what is scored for the next `for` m
        narrows: { at: [300, 580, 860], w: 8, under: 3, for: 160 },
    },
];
export const challenge = id => CHALLENGES.find(c => c.id === id) || null;
