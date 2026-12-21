// ---------- content: the Sleeping Isles, the authored islands ----------
// Plain data, no logic. docs/EPIC_ISLANDS.md is the design; world/epic.js turns this into heights, water and solid
// rock, world/epicland.js draws it, src/finds.js finds its secrets. Bump VERSION when a number moves the ground, the
// water, a strip or a secret (tests/fixtures/determinism.json holds heights of each island).
//
// Coordinates. Every point of an island is in metres from its middle (`at`, in the home frame): x east, z south, y up
// from the sea. Bearings are degrees, 0 north, 90 east. A `ring` is a list of [bearing, value, ...] round a middle,
// smoothly joined up; a `path` a list of points, straight between them.
//
// An island:
//   at, R        its middle in the home frame, and a radius (m) that holds all its land
//   seed         of its own noise
//   relief       the ground, built up in order (world/epic.js OPS says what each does):
//     coast      ring [bearing, shore radius, cliff height]: the shelf under the sea, the beach, the coastal lowland
//     crown      ring [bearing, radius, height] round (x, z): a caldera's rim, down to the shore outside and to
//                `floor` inside, `inner` m wide
//     horn       a sharp peak h m high, standing r m out from its middle, with `ribs` ridges; it meets the ground it stands
//                on at `foot` of its height (0.3 unless given)
//     flutes     gullies running down from (x, z), about n round the circle, `amp` m deep
//     rough      crests and hollows `scale` m apart, `amp` m high, more of them the higher the ground
//     bands      level beds of hard rock, a cliff every `step` m of height, `k` of the way to true steps
//     hollow     a hanging valley or bowl: the ground cut down to `floor` within r m of (x, z), walls rising `wall`
//                m a metre beyond
//     stack      a rock pillar h m high and r m across
//     pillars    a field of such pillars, one at most every `cell` m within r of (x, z), sizes between the pairs given
//     table      ring [bearing, radius, height]: a plateau with a sheer edge, `wall` m a metre, over a scree slope
//     ridge      path [x, z, height, half width]: a crest along it
//     cut        path [x, z, floor, half width]: a canyon or a sea channel, walls rising `wall` m a metre
//     plate      the ground brought to `h` within r m, eased out over `ease` m
//   rivers       path [x, z, water level, half width]: the bed `depth` deep, the banks rising `wall` m a metre
//   falls        a sheet of water from `lip` [x, y, z] to the pool at `foot`, `width` m wide
//   lakes        a water level inside a ring [bearing, radius] round (x, z), `depth` m deep in the middle
//   places       the strips: `main` is the island's own (its place on the map and the one deliveries go to); others
//                are places of their own. oneWay: 1 or -1: only ever landed on along (1) or against (-1) its heading,
//                because of the ground at the far end, and taken off from the other way
//   solids       rock that no height field can hold (arches, roofs, overhangs): chains of balls [x, y, z, r] (m); the
//                mesh and the collision are both made from these
//   woods        what grows: see world/epicflora.js
//   finds        the hidden things: see src/finds.js
//   life         the animals: see world/wildlife.js
export const VERSION = 1;

// how near the aircraft must be (m) before an island is built, and how far off it is let go
export const BUILD = { near: 34000, drop: 42000 };

export const ISLES = [
    {
        key: "veilcrown", name: "Veilcrown", n: 900, type: "volcanic",
        blurb: "a drowned crater ringed by thousand-metre walls, a jungle lake inside and one way in",
        at: [17500, -5500], R: 5200, seed: 4107,
        relief: [
            { op: "coast", cap: 26, ring: [[0, 3750, 190], [14, 4300, 260], [26, 4420, 240], [38, 4060, 400], [48, 3980, 300], [60, 4350, 60], [74, 4780, 90], [88, 4650, 170], [104, 3950, 120], [118, 4500, 40], [130, 4820, 130], [141, 4250, 60], [154, 3700, 20], [166, 4150, 60], [180, 4420, 110], [193, 3650, 10], [206, 3880, 30], [220, 4650, 90], [232, 4500, 30], [246, 3950, 0], [262, 3860, 0], [276, 4120, 40], [288, 4700, 130], [299, 4900, 150], [311, 4250, 60], [324, 3850, 30], [340, 4350, 220]] },
            { op: "crown", x: 500, z: -200, floor: 306, inner: 720,
                ring: [[0, 2150, 900], [22, 2250, 1130], [42, 2200, 860], [66, 2150, 1040], [92, 2200, 900], [115, 2300, 1030], [138, 2200, 720], [160, 2150, 640], [182, 2200, 830], [205, 2250, 960], [224, 2250, 860], [238, 2200, 700], [253, 2200, 520], [268, 2200, 760], [282, 2250, 880], [303, 2200, 960], [326, 2250, 760], [345, 2200, 660]] },
            { op: "flutes", x: 500, z: -200, n: 38, amp: 250, fine: 80 },
            { op: "rough", scale: 520, amp: 95 },
            // the Fang, at the back of the crown, and its lesser teeth
            { op: "horn", x: 2620, z: -900, h: 1430, r: 980, ribs: 3, turn: 20, pow: 1.5 },
            { op: "horn", x: 1420, z: -2230, h: 1190, r: 720, ribs: 4, turn: 65, pow: 1.4 },
            { op: "horn", x: -1230, z: -1440, h: 1010, r: 640, ribs: 3, turn: 80, pow: 1.35 },
            { op: "horn", x: -1560, z: -260, h: 905, r: 430, ribs: 3, turn: 10, pow: 1.25 },
            { op: "horn", x: -1180, z: 1130, h: 850, r: 430, ribs: 4, turn: 30, pow: 1.25 },
            { op: "horn", x: 2560, z: 760, h: 1040, r: 640, ribs: 3, turn: 100, pow: 1.4 },
            // knolls and teeth of rock standing in the crater's jungle
            { op: "horn", x: 640, z: 1190, h: 520, r: 330, ribs: 3, turn: 40, pow: 1.1 },
            { op: "horn", x: 1010, z: -1180, h: 560, r: 340, ribs: 4, turn: 10, pow: 1.15 },
            { op: "horn", x: -620, z: -990, h: 470, r: 260, ribs: 3, turn: 70, pow: 1.05 },
            { op: "horn", x: 1620, z: 420, h: 480, r: 270, ribs: 3, turn: 25, pow: 1.1 },
            { op: "bands", step: 84, k: 0.42, above: 80 },
            { op: "rough", scale: 130, amp: 16 },
            // Blindwater's hanging valley, open to the sea only high on the north-east side
            { op: "hollow", x: 2350, z: -2780, r: 330, floor: 452, wall: 1.1 },
            { op: "hollow", x: 2490, z: -2945, r: 80, floor: 456, wall: 1.5 },
            // the cleft in the sea cliff that the Thread falls down
            { op: "hollow", x: 2631, z: -3113, r: 95, floor: -9, wall: 7 },
            // the Amphitheatre under the Veil
            { op: "hollow", x: -2010, z: 575, r: 285, floor: 60, wall: 7 },
            // the Whale's Throat: a channel right through the south-eastern head, roofed over (solids)
            { op: "cut", path: [[3330, 3390, -7, 34], [3420, 3170, -7, 33], [3560, 2980, -7, 33], [3780, 2820, -7, 36]], wall: 7 },
            // the shelf the hot springs run down
            { op: "plate", x: 900, z: 2560, r: 150, h: 176, ease: 130 },
            // the Widow's Ledge
            { op: "plate", x: 3560, z: 260, r: 60, h: 470, ease: 160 },
            { op: "stack", x: -3420, z: -3180, r: 62, h: 118 }, { op: "stack", x: -3560, z: -3010, r: 34, h: 74 }, { op: "stack", x: -900, z: -4480, r: 48, h: 96 },
            { op: "stack", x: -3700, z: 2860, r: 95, h: 46 },
        ],
        rivers: [
            { id: "cleft", name: "the Cleft", depth: 3, wall: 2.6, bank: 26, path: [[-560, 130, 290, 46], [-900, 230, 289.6, 40], [-1220, 340, 289, 34], [-1480, 398, 288, 30], [-1716, 478, 286, 26]] },
            { id: "run", name: "Veil Run", depth: 2.2, wall: 1.9, bank: 60, path: [[-1796, 506, 61, 46], [-1880, 535, 61, 62], [-1990, 590, 60.4, 40], [-2110, 680, 59, 22], [-2290, 800, 50, 17], [-2520, 840, 40, 17], [-2760, 720, 30, 18], [-2990, 690, 19, 19], [-3230, 850, 10, 21], [-3480, 930, 4, 25], [-3760, 960, 1.2, 34], [-4060, 1010, 0.2, 60]] },
            { id: "blind", name: "Blindwater's spill", depth: 1.6, wall: 1.2, bank: 14, path: [[2440, -2890, 459.8, 10], [2490, -2950, 459, 8], [2528, -2990, 457.8, 7]] },
        ],
        falls: [
            { id: "veil", name: "the Veil", lip: [-1772, 284, 497], foot: [-1812, 60, 511], width: 58, throwOut: 26 },
            { id: "thread", name: "the Thread", lip: [2530, 457.6, -2993], foot: [2574, 0, -3045], width: 14, throwOut: 30 },
        ],
        lakes: [
            { id: "mere", name: "the Mere", x: 190, z: -80, level: 290, depth: 46, ring: [[0, 760], [25, 1020], [48, 930], [72, 780], [95, 760], [118, 900], [142, 860], [165, 640], [186, 700], [204, 960], [222, 1010], [243, 880], [262, 800], [284, 690], [306, 760], [326, 720], [344, 660]] },
            { id: "blindwater", name: "Blindwater", x: 2350, z: -2780, level: 460, depth: 18, ring: [[0, 215], [45, 250], [90, 190], [140, 235], [200, 260], [250, 200], [300, 240]] },
            { id: "kettle1", name: "the Kettles", x: 862, z: 2470, level: 181, depth: 2.4, hot: true, ring: [[0, 21], [70, 27], [140, 20], [220, 26], [300, 22]] },
            { id: "kettle2", name: "the Kettles", x: 902, z: 2528, level: 177, depth: 2, hot: true, ring: [[0, 17], [80, 24], [160, 18], [240, 22], [310, 17]] },
            { id: "kettle3", name: "the Kettles", x: 960, z: 2580, level: 173, depth: 2, hot: true, ring: [[0, 25], [60, 19], [150, 26], [220, 18], [300, 24]] },
        ],
        isletsInLake: [{ x: 60, z: -330, r: 105, h: 306 }],
        places: [
            { key: "landfall", main: true, name: "Veilcrown", x: -3560, z: 330, hdg: 174, len: 560, surf: "grass", slope: 0, elev: 7 },
            { key: "mere", name: "Mere Strip", x: 1475, z: -498, hdg: 73, len: 430, surf: "grass", slope: 0.022, elev: 309, oneWay: 1, R: 420 },
            { key: "ledge", name: "Widow's Ledge", x: 3560, z: 260, hdg: 128, len: 285, surf: "gravel", slope: -0.05, elev: 474, oneWay: -1, hidden: true, R: 260 },
        ],
        wind: { from: 250, spd: 3.2 },
        solids: [], woods: {}, finds: [], life: [],
    },
];
