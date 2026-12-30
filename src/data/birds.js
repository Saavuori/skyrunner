// ---------- the birds of colour and habit ----------
// Told apart from the air by size, colour, wing beat and the way they fly together. KINDS: how each beats its wings (hz; amp,
// rad; glide: [beats, of so many] then it holds them still) and what it cries ([voice, hz, secs]). BIRDS: each island's flocks,
// as entries of its `life` list (src/data/epic.js), with these ways of moving besides:
//   v, line: skeins of `of` [fewest, most] round a ring; gap m between them
//   plunge: wheel over the water and dive into it one after another
//   column: a slowly turning tower of them in warm air, y [foot, top] above the ground
//   murmur: one cloud that changes its shape (ring: its radius)
//   escort: glides beside the aircraft over the open sea
//   pace: a skein that comes up beside it after take-off from the strip at `at`, and leaves it
//   spots: a circle's birds shared among these places [x, y, z]
export const VERSION = 1;

export const KINDS = {
    macaw: { span: 1.15, hz: 2.8, amp: 0.7, call: ["bark", 820, 0.45] },
    pelican: { span: 2.6, hz: 2.0, amp: 0.65, glide: [4, 9] },
    ibis: { span: 1.1, hz: 3.4, amp: 0.75, call: ["grunt", 380, 0.4] },
    frigate: { span: 2.3, hz: 0.5, amp: 0.05 },
    tern: { span: 1.0, hz: 3.6, amp: 0.85, call: ["bark", 1900, 0.3] },
    stork: { span: 2.1, hz: 1.7, amp: 0.45, glide: [3, 12] },
    vulture: { span: 2.7, hz: 0.3, amp: 0.03 },
    puffin: { span: 0.66, hz: 9, amp: 0.9 },
    crane: { span: 2.3, hz: 1.9, amp: 0.6, call: ["horn", 640, 0.8] },
    albatross: { span: 3.4, hz: 0.3, amp: 0.05 },
    starling: { span: 0.42, hz: 7.5, amp: 0.9 },
    egret: { span: 1.3, hz: 2.4, amp: 0.7 },
};

// (short forms: most of an entry is the same for its kind)
const skein = (model, move, n, at, r, y, ring, more) => ({ model, move, n, at, r, y, ring, of: [5, 24], gap: 3.2, speed: 12, size: 1.4, ...more });
const wheel = (model, n, at, r, y, ring, more) => ({ model, move: "circle", abs: true, n, at, r, y, ring, speed: 10, stir: 260, size: 1.45, ...more });
const roost = (model, n, at, r, ring, more) => ({ model, move: "flush", n, at, r, roost: [4, 12], y: [20, 75], ring, speed: 10, wake: 420, size: 1.45, ...more });
const dive = (model, n, at, r, ring, more) => ({ model, move: "plunge", n, at, r, y: [12, 34], ring, speed: 9, size: 1.45, ...more });
const tower = (model, n, at, r, y, ring, more) => ({ model, move: "column", n, at, r, y, ring, speed: 9, size: 1.45, ...more });
const escort = { model: "albatross", move: "escort", n: 1, at: [0, 0], r: 1, size: 1.4 };
const starlings = (ring, up) => ({ model: "starling", move: "murmur", n: 1000, at: along("home", 800, 30), r: 1, y: [up, up], ring: [ring, ring], size: 3, hours: [17, 20.2] });
// (white birds standing about the river horses' pools)
const pool = at => roost("egret", 14, at, 26, [15, 50], { roost: "water", wake: 260, size: 1.4 });

// ---------- along the way out ----------
// Each strip as one leaves it: [x, z, its take-off way (x, z), length, height] from the island's middle. Flocks are laid along
// the first three kilometres at the height one climbs to, one every 180 m on either hand, large enough to be told apart.
export const STRIPS = {
    home: [-2, 34, 0.68, -0.74, 650, 4], veilcrown: [-3560, 330, 0.1, 0.99, 560, 7], blank: [2672, 196, 0.71, -0.71, 420, 47], choir: [1150, -2560, 0.97, 0.24, 640, 8],
    emberhorn: [-2398, 2758, 0.75, 0.66, 520, 4], lanternwell: [-1500, -1950, 0.88, -0.47, 520, 352], stillwater: [2198, 1845, 0.64, -0.77, 500, 2], palesand: [-3560, 420, 0.14, 0.99, 640, 6],
    skyglass: [1750, 1450, 0.57, -0.82, 800, 4], hacklestone: [1510, 890, 0.52, -0.86, 560, 22], winterhark: [-160, 1680, 0.02, -1.0, 500, 4], highshade: [-2790, 2700, 0.69, 0.72, 720, 5],
};
// the place d m on from where the roll starts, `side` m to the right of the way
export const along = (key, d, side) => { const [x, z, dx, dz, len] = STRIPS[key], a = d - len / 2 + 25; return [Math.round(x + dx * a - dz * side), Math.round(z + dz * a + dx * side)]; };
// the height of the usual climb there (300 ft over the strip, reached 1 km out)
export const climb = (key, d) => STRIPS[key][5] + 3 + Math.min(91, Math.max(0, d - 200) * 0.11);
// (which two kinds keep the way, by what is behind them: dark ones over sand, salt and snow, bright ones over forest and sea)
export const WAY = {
    home: ["ibis", "egret"], veilcrown: ["macaw", "egret"], blank: ["egret", "crane"], choir: ["egret", "frigate"], emberhorn: ["egret", "macaw"], lanternwell: ["macaw", "egret"],
    stillwater: ["ibis", "pelican"], palesand: ["vulture", "ibis"], skyglass: ["ibis", "crane"], hacklestone: ["macaw", "stork"], winterhark: ["frigate", "crane"], highshade: ["vulture", "ibis"],
};
const way = key => WAY[key].map((model, k) => {
    const spots = [];
    for (let i = k; i < 20; i += 2) { const d = 150 + 180 * i, [x, z] = along(key, d, (i % 4 < 2 ? 1 : -1) * (34 + i * 7 % 18)); spots.push([x, Math.round(climb(key, d)) + i * 5 % 9 - 4, z]); }
    return { model, move: "circle", abs: true, spots, n: spots.length * 16, at: along(key, 1500, 0), r: 1700, y: [-6, 8], ring: [10, 30], speed: 9, size: Math.round(32 / KINDS[model].span) / 10 };
});
// (and a flock in the grass beside the runway, up as the engine comes)
const greet = (key, side) => roost(WAY[key][side > 0 ? 0 : 1], 60, along(key, 330, side), 22, [15, 45], { roost: [0.5, 2], y: [8, 30], wake: 380, size: Math.round(30 / KINDS[WAY[key][side > 0 ? 0 : 1]].span) / 10 });
// (and a small skein that comes up beside the aircraft after take-off and flies along for a while)
const pace = key => ({ model: WAY[key][0], move: "pace", n: 9, at: along(key, 500, 0), r: 1200, size: Math.round(30 / KINDS[WAY[key][0]].span) / 10 });
const out = key => [...way(key), greet(key, 55), greet(key, -60), pace(key)];

export const BIRDS = {
    home: [
        ...out("home"),
        skein("pelican", "line", 60, [120, -520], 160, [5, 9], [130, 260], { of: [6, 14], gap: 4.5 }),
        dive("tern", 90, [212, -510], 128, [15, 55], { wet: true }),
        roost("ibis", 260, [330, 180], 110, [30, 110], { roost: [3, 9] }),
        skein("ibis", "v", 140, [260, -100], 240, [30, 70], [200, 380], { of: [12, 40], hours: [16.8, 19.8] }),
        wheel("frigate", 14, [420, -260], 220, [70, 150], [60, 140], { speed: 6 }),
        wheel("tern", 46, [455, -330], 70, [6, 26], [12, 45], {}),
        skein("pelican", "v", 36, [-380, -300], 250, [30, 60], [220, 420], { of: [5, 12], gap: 5 }),
        starlings(55, 110), starlings(40, 118), starlings(70, 102),
        { model: "heron", move: "stand", where: "beach", n: 3, at: [212, -430], r: 130, size: 1.5 },
        escort,
    ],
    veilcrown: [
        ...out("veilcrown"),
        skein("macaw", "v", 70, [-3500, 930], 160, [20, 60], [90, 190], { of: [2, 2], gap: 2.2, speed: 13 }),
        roost("macaw", 120, [-3590, 1050], 110, [30, 110], { roost: [8, 16], size: 1.5 }),
        wheel("macaw", 60, [-2400, 700], 160, [60, 150], [40, 110], { speed: 12 }),
        roost("ibis", 200, [-3600, 560], 110, [30, 100], {}),
        escort,
    ],
    blank: [
        ...out("blank"),
        skein("crane", "v", 120, [2990, -120], 260, [70, 150], [260, 480], { of: [9, 31], gap: 4, speed: 14 }),
        tower("vulture", 26, [2900, 120], 60, [40, 240], [35, 80], {}),
        tower("vulture", 18, [1800, 900], 60, [60, 280], [35, 80], {}),
        skein("crane", "v", 60, [0, 0], 1500, [220, 380], [600, 900], { of: [9, 24], gap: 4, speed: 14 }),
        escort,
    ],
    choir: [
        ...out("choir"),
        wheel("frigate", 60, [1560, -2470], 220, [50, 160], [50, 130], { speed: 6 }),
        dive("tern", 180, [1450, -2660], 150, [20, 60], { wet: true }),
        skein("pelican", "line", 48, [1500, -2450], 200, [6, 10], [180, 340], { of: [5, 12], gap: 4.5 }),
        escort,
    ],
    emberhorn: [
        ...out("emberhorn"),
        wheel("frigate", 45, [-1950, 3150], 200, [50, 150], [50, 130], { speed: 6 }),
        skein("pelican", "line", 56, [-2050, 3080], 220, [6, 10], [180, 340], { of: [5, 14], gap: 4.5 }),
        dive("tern", 120, [520, 4400], 200, [20, 60], { wet: true }),
        roost("macaw", 90, [-2150, 2850], 100, [30, 100], {}),
        escort,
    ],
    lanternwell: [
        ...out("lanternwell"),
        skein("macaw", "v", 60, [-1080, -2170], 200, [30, 90], [110, 220], { of: [2, 2], gap: 2.2, speed: 13 }),
        roost("macaw", 110, [-1120, -2300], 100, [30, 110], { roost: [10, 20] }),
        roost("ibis", 160, [-760, -620], 90, [30, 100], { roost: [8, 16] }),
        wheel("frigate", 24, [-1200, -2050], 180, [420, 500], [60, 130], { speed: 6 }),
        escort,
    ],
    stillwater: [
        ...out("stillwater"),
        dive("tern", 220, [1990, 1600], 180, [20, 70], { wet: true }),
        dive("tern", 160, [2150, -900], 180, [20, 70], { wet: true }),
        skein("pelican", "line", 80, [2450, 1450], 240, [5, 9], [160, 320], { of: [6, 16], gap: 4.5 }),
        roost("ibis", 320, [2500, 1530], 160, [30, 120], { roost: [3, 9] }),
        wheel("frigate", 16, [2500, 1400], 250, [70, 160], [60, 140], { speed: 6 }),
        { model: "heron", move: "stand", where: "beach", n: 8, at: [2150, 1800], r: 420, size: 1.5 },
        escort,
    ],
    palesand: [
        ...out("palesand"),
        tower("stork", 140, [-3400, 1150], 70, [30, 210], [30, 85], {}),
        skein("stork", "v", 60, [-3500, 900], 250, [50, 120], [220, 400], { of: [7, 19], gap: 4 }),
        tower("vulture", 24, [-2900, 1500], 70, [60, 260], [35, 80], {}),
        escort,
    ],
    skyglass: [
        ...out("skyglass"),
        skein("crane", "v", 180, [2150, 850], 300, [30, 110], [220, 480], { of: [9, 31], gap: 4, speed: 14 }),
        skein("crane", "line", 80, [900, 1500], 400, [60, 160], [300, 500], { of: [8, 20], gap: 4, speed: 13 }),
        roost("crane", 150, [2300, 700], 120, [40, 140], { roost: [0.1, 0.6], size: 1.4 }),
        skein("pelican", "v", 40, [1900, 900], 250, [25, 60], [160, 320], { of: [5, 12], gap: 5 }),
        escort,
    ],
    hacklestone: [
        ...out("hacklestone"),
        tower("vulture", 30, [1760, 480], 60, [70, 330], [35, 90], {}),
        tower("vulture", 22, [440, -80], 40, [180, 420], [60, 110], {}),
        tower("stork", 90, [1800, 500], 60, [30, 190], [30, 80], {}),
        roost("macaw", 130, [1780, 560], 90, [30, 100], { roost: [8, 16] }),
        skein("crane", "v", 70, [1500, 300], 400, [180, 320], [280, 500], { of: [9, 23], gap: 4, speed: 14 }),
        escort,
    ],
    winterhark: [
        ...out("winterhark"),
        skein("puffin", "line", 260, [-180, 1150], 220, [3, 12], [70, 220], { of: [4, 30], gap: 1.6, speed: 17, size: 1.5 }),
        dive("tern", 120, [-200, 800], 160, [20, 60], { wet: true }),
        { model: "puffin", move: "flush", n: 320, at: [-30, 1150], r: 90, roost: [1, 5], y: [6, 40], ring: [30, 120], speed: 15, wake: 380, size: 1.5 },
        skein("crane", "v", 60, [-150, 700], 300, [90, 180], [260, 450], { of: [9, 21], gap: 4, speed: 14 }),
        escort,
    ],
    highshade: [
        ...out("highshade"),
        tower("stork", 90, along("highshade", 700, 110), 40, [25, 120], [30, 70], { size: 1.8 }),
        tower("vulture", 40, along("highshade", 1200, -120), 50, [40, 140], [35, 80], { size: 1.7 }),
        skein("stork", "v", 70, [-2300, 3100], 300, [40, 110], [220, 420], { of: [7, 21], gap: 4 }),
        roost("ibis", 220, [-2450, 3250], 110, [30, 110], {}),
        pool([360, 410]), pool([670, 400]), pool([1720, 2100]),
        escort,
    ],
};
