// ---------- the birds of colour and habit ----------
// Told apart from the air by size, colour, wing beat and the way they fly together. KINDS: how each beats its wings (hz; amp,
// rad; glide: [beats, of so many] then it holds them still) and what it cries ([voice, hz, secs]). BIRDS: each island's flocks,
// as entries of its `life` list (src/data/epic.js), with these ways of moving besides:
//   v, line: skeins of `of` [fewest, most] round a ring; gap m between them
//   plunge: wheel over the water and dive into it one after another
//   column: a slowly turning tower of them in warm air, y [foot, top] above the ground
//   murmur: one cloud that changes its shape (ring: its radius)
//   escort: glides beside the aircraft over the open sea
export const VERSION = 1;

export const KINDS = {
    macaw: { hz: 2.8, amp: 0.7, call: ["bark", 820, 0.45] },
    pelican: { hz: 2.0, amp: 0.65, glide: [4, 9] },
    ibis: { hz: 3.4, amp: 0.75, call: ["grunt", 380, 0.4] },
    frigate: { hz: 0.5, amp: 0.05 },
    tern: { hz: 3.6, amp: 0.85, call: ["bark", 1900, 0.3] },
    stork: { hz: 1.7, amp: 0.45, glide: [3, 12] },
    vulture: { hz: 0.3, amp: 0.03 },
    puffin: { hz: 9, amp: 0.9 },
    crane: { hz: 1.9, amp: 0.6, call: ["horn", 640, 0.8] },
    albatross: { hz: 0.3, amp: 0.05 },
    starling: { hz: 7.5, amp: 0.9 },
    egret: { hz: 2.4, amp: 0.7 },
};

// (short forms: most of an entry is the same for its kind)
const skein = (model, move, n, at, r, y, ring, more) => ({ model, move, n, at, r, y, ring, of: [5, 24], gap: 3.2, speed: 12, size: 1.4, ...more });
const wheel = (model, n, at, r, y, ring, more) => ({ model, move: "circle", abs: true, n, at, r, y, ring, speed: 10, stir: 260, size: 1.45, ...more });
const roost = (model, n, at, r, ring, more) => ({ model, move: "flush", n, at, r, roost: [4, 12], y: [20, 75], ring, speed: 10, wake: 420, size: 1.45, ...more });
const dive = (model, n, at, r, ring, more) => ({ model, move: "plunge", n, at, r, y: [12, 34], ring, speed: 9, size: 1.45, ...more });
const tower = (model, n, at, r, y, ring, more) => ({ model, move: "column", n, at, r, y, ring, speed: 9, size: 1.45, ...more });
const escort = { model: "albatross", move: "escort", n: 1, at: [0, 0], r: 1, size: 1.4 };
const starlings = (ring, up) => ({ model: "starling", move: "murmur", n: 1000, at: [60, 120], r: 1, y: [up, up], ring: [ring, ring], size: 1.5, hours: [17, 20.2] });
// (white birds standing about the river horses' pools)
const pool = at => roost("egret", 14, at, 26, [15, 50], { roost: "water", wake: 260, size: 1.4 });

// (a flock just off the end of each strip, beside the way out: it goes up as one takes off)
const greet = (model, at) => roost(model, 130, at, 45, [25, 90], { roost: [1, 7], y: [12, 50], wake: 430, size: 1.5 });

export const BIRDS = {
    home: [
        skein("pelican", "line", 60, [120, -520], 160, [5, 9], [130, 260], { of: [6, 14], gap: 4.5 }),
        dive("tern", 90, [212, -510], 128, [15, 55], { wet: true }),
        roost("ibis", 260, [330, 180], 110, [30, 110], { roost: [3, 9] }),
        skein("ibis", "v", 140, [260, -100], 240, [30, 70], [200, 380], { of: [12, 40], hours: [16.8, 19.8] }),
        wheel("frigate", 14, [420, -260], 220, [70, 150], [60, 140], { speed: 6 }),
        wheel("tern", 46, [455, -330], 70, [6, 26], [12, 45], {}),
        skein("pelican", "v", 36, [-380, -300], 250, [30, 60], [220, 420], { of: [5, 12], gap: 5 }),
        starlings(55, 120), starlings(40, 126), starlings(70, 114),
        { model: "heron", move: "stand", where: "beach", n: 3, at: [212, -430], r: 130, size: 1.5 },
        escort,
    ],
    veilcrown: [
        greet("macaw", [-3606, 715]),
        skein("macaw", "v", 70, [-3500, 930], 160, [20, 60], [90, 190], { of: [2, 2], gap: 2.2, speed: 13 }),
        roost("macaw", 120, [-3590, 1050], 110, [30, 110], { roost: [8, 16], size: 1.5 }),
        wheel("macaw", 60, [-2400, 700], 160, [60, 150], [40, 110], { speed: 12 }),
        roost("ibis", 200, [-3600, 560], 110, [30, 100], {}),
        escort,
    ],
    blank: [
        greet("crane", [3002, -13]),
        skein("crane", "v", 120, [2990, -120], 260, [70, 150], [260, 480], { of: [9, 31], gap: 4, speed: 14 }),
        tower("vulture", 26, [2900, 120], 60, [40, 240], [35, 80], {}),
        tower("vulture", 18, [1800, 900], 60, [60, 280], [35, 80], {}),
        skein("crane", "v", 60, [0, 0], 1500, [220, 380], [600, 900], { of: [9, 24], gap: 4, speed: 14 }),
        escort,
    ],
    choir: [
        greet("pelican", [1498, -2386]),
        wheel("frigate", 60, [1560, -2470], 220, [50, 160], [50, 130], { speed: 6 }),
        dive("tern", 180, [1450, -2660], 150, [20, 60], { wet: true }),
        skein("pelican", "line", 48, [1500, -2450], 200, [6, 10], [180, 340], { of: [5, 12], gap: 4.5 }),
        escort,
    ],
    emberhorn: [
        greet("macaw", [-2169, 3073]),
        wheel("frigate", 45, [-1950, 3150], 200, [50, 150], [50, 130], { speed: 6 }),
        skein("pelican", "line", 56, [-2050, 3080], 220, [6, 10], [180, 340], { of: [5, 14], gap: 4.5 }),
        dive("tern", 120, [520, 4400], 200, [20, 60], { wet: true }),
        roost("macaw", 90, [-2150, 2850], 100, [30, 100], {}),
        escort,
    ],
    lanternwell: [
        greet("macaw", [-1126, -2054]),
        skein("macaw", "v", 60, [-1080, -2170], 200, [30, 90], [110, 220], { of: [2, 2], gap: 2.2, speed: 13 }),
        roost("macaw", 110, [-1120, -2300], 100, [30, 110], { roost: [10, 20] }),
        roost("ibis", 160, [-760, -620], 90, [30, 100], { roost: [8, 16] }),
        wheel("frigate", 24, [-1200, -2050], 180, [420, 500], [60, 130], { speed: 6 }),
        escort,
    ],
    stillwater: [
        greet("ibis", [2507, 1607]),
        dive("tern", 220, [1990, 1600], 180, [20, 70], { wet: true }),
        dive("tern", 160, [2150, -900], 180, [20, 70], { wet: true }),
        skein("pelican", "line", 80, [2450, 1450], 240, [5, 9], [160, 320], { of: [6, 16], gap: 4.5 }),
        roost("ibis", 320, [2500, 1530], 160, [30, 120], { roost: [3, 9] }),
        wheel("frigate", 16, [2500, 1400], 250, [70, 160], [60, 140], { speed: 6 }),
        { model: "heron", move: "stand", where: "beach", n: 8, at: [2150, 1800], r: 420, size: 1.5 },
        escort,
    ],
    palesand: [
        greet("stork", [-3591, 808]),
        tower("stork", 140, [-3400, 1150], 70, [30, 210], [30, 85], {}),
        skein("stork", "v", 60, [-3500, 900], 250, [50, 120], [220, 400], { of: [7, 19], gap: 4 }),
        tower("vulture", 24, [-2900, 1500], 70, [60, 260], [35, 80], {}),
        escort,
    ],
    skyglass: [
        greet("crane", [2036, 1187]),
        skein("crane", "v", 180, [2150, 850], 300, [30, 110], [220, 480], { of: [9, 31], gap: 4, speed: 14 }),
        skein("crane", "line", 80, [900, 1500], 400, [60, 160], [300, 500], { of: [8, 20], gap: 4, speed: 13 }),
        roost("crane", 150, [2300, 700], 120, [40, 140], { roost: [0.1, 0.6], size: 1.4 }),
        skein("pelican", "v", 40, [1900, 900], 250, [25, 60], [160, 320], { of: [5, 12], gap: 5 }),
        escort,
    ],
    hacklestone: [
        greet("macaw", [1781, 607]),
        tower("vulture", 30, [1760, 480], 60, [70, 330], [35, 90], {}),
        tower("vulture", 22, [440, -80], 40, [180, 420], [60, 110], {}),
        tower("stork", 90, [1800, 500], 60, [30, 190], [30, 80], {}),
        roost("macaw", 130, [1780, 560], 90, [30, 100], { roost: [8, 16] }),
        skein("crane", "v", 70, [1500, 300], 400, [180, 320], [280, 500], { of: [9, 23], gap: 4, speed: 14 }),
        escort,
    ],
    winterhark: [
        greet("puffin", [-67, 1302]),
        skein("puffin", "line", 260, [-180, 1150], 220, [3, 12], [70, 220], { of: [4, 30], gap: 1.6, speed: 17, size: 1.5 }),
        dive("tern", 120, [-200, 800], 160, [20, 60], { wet: true }),
        { model: "puffin", move: "flush", n: 320, at: [-30, 1150], r: 90, roost: [1, 5], y: [6, 40], ring: [30, 120], speed: 15, wake: 380, size: 1.5 },
        skein("crane", "v", 60, [-150, 700], 300, [90, 180], [260, 450], { of: [9, 21], gap: 4, speed: 14 }),
        escort,
    ],
    highshade: [
        greet("ibis", [-2589, 3032]),
        tower("stork", 120, [-2350, 3150], 70, [40, 220], [30, 90], {}),
        tower("vulture", 36, [-2150, 2850], 80, [80, 320], [40, 100], {}),
        skein("stork", "v", 70, [-2300, 3100], 300, [40, 110], [220, 420], { of: [7, 21], gap: 4 }),
        roost("ibis", 220, [-2450, 3250], 110, [30, 110], {}),
        pool([360, 410]), pool([670, 400]), pool([1720, 2100]),
        escort,
    ],
};
