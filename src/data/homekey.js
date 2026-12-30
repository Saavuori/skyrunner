// ---------- content: what makes Home Key a home ----------
// Plain data, read by world/homekey.js: the harbour on the west shore one comes home over, the bay to the north-east one
// takes off towards, the life on and between them. Metres from the island's middle (x east, z south; Home Key's middle is
// the world's). Nothing here moves the ground, a strip or a place to come upon. Everything stays under the approaches
// (tests/homekey.test.js).
export const VERSION = 2;
export const ISLAND = 0;

// models: [model, x, z, dx, dz]: where, and which way its front looks. water: stands at the sea's level, not on the ground
export const HOUSES = [
    // the harbour, west
    ["house_stilt", -438, 55, -1, 0], ["house_stilt", -442, 96, -1, 0], ["house_stilt", -423, 188, -1, 0],
    // a chapel on the knoll north of the strip, and a few cottages round the north-east
    ["chapel", 31, -352, 1, 1], ["house_tin_cottage", 140, -330, 1, -1], ["house_tin_cottage_b", 165, -352, 1, 0], ["house_concrete_a", 118, -372, 0, -1], ["shop", 82, -205, 1, 0],
];
export const PIERS = [["jetty", 268, -318, 1, 0], ["jetty", -437, 76, -1, 0], ["jetty", -421, 165, -1, 0]];
export const SHORE_THINGS = [
    ["canoe_outrigger", 256, -362, 1, 0.3], ["canoe_outrigger", 286, -306, 1, -0.2], ["canoe_outrigger", -395, 45, -1, 0.3], ["canoe_outrigger", -418, 150, -1, -0.2],
    ["net_rack", -430, 92, -1, 0], ["net_rack", -420, 138, -1, 0], ["net_rack", 250, -345, 1, 0], ["drums_cluster", -424, 118, 1, 0], ["drums_cluster", 262, -326, 0, 1],
    ["lighthouse", -420, 300, -1, 0],
];
// moored boats: [model, x, z, dx, dz]
export const MOORED = [
    ["fishing_boat", 252, -448, 1, -0.3], ["fishing_boat", 205, -472, 0, -1], ["fishing_boat", 150, -455, 0.4, -1], ["sailing_yacht", 262, -482, 0.6, -1],
    ["fishing_boat", 228, -462, 0.3, -1], ["sailing_yacht", 130, -488, -0.5, -1], ["fishing_boat", 70, -515, 0.2, -1],
    ["fishing_boat", -468, 96, -1, 0.1], ["fishing_boat", -458, 146, -1, -0.2], ["sailing_yacht", -498, 62, -0.4, 1],
];
// the fishing boat that works the bay with the gulls behind it, and a yacht under way: round a circle [x, z, r] at speed m/s
export const TRAWLER = { at: [455, -330], r: 62, speed: 3.2, gulls: 46, gullsLow: 18 };
export const SLOOP = { at: [360, -470], r: 48, speed: 2.4 };
// washing: [x, z, heading in radians]; kites: [x, z, height m, size m]
export const WASHING = [[-352, 30, 0.4], [-372, 68, 1.7], [-338, 92, 0.2], [-362, 158, 1.4], [-336, 190, 0.6], [128, -340, 0.5], [156, -366, 1.9], [104, -362, 0.9]];
export const KITES = [[38, -172, 36, 8], [66, -196, 52, 6.5], [22, -214, 44, 5.5], [-372, 118, 30, 5], [-352, 140, 42, 4]];
// the games field beside the strip's north-east end
export const FIELD = { at: [50, -182], long: 56, wide: 34, hdg: 0.74 };
// flowering shrubs in borders: [x, z, long, wide, heading]
export const GARDENS = [[-343, 62, 14, 8, 0.1], [-358, 117, 10, 7, 1.6], [-332, 160, 12, 8, 0.4], [130, -262, 14, 9, 0.8], [185, -337, 11, 7, 0.2], [100, -235, 12, 7, 0.75], [42, -258, 9, 6, 0.75]];
// where the land shows bare patches before the pitch, grass grown back over them: [x, z, wide, long]
export const REGROWN = [[34, -132, 46, 52], [16, -160, 30, 40]];
// trodden paths, each a line of [x, z]
export const PATHS = [
    [[28, -40], [40, -110], [84, -150], [99, -200], [96, -255], [140, -318], [190, -352], [240, -355]],
    [[96, -255], [128, -372], [160, -415]], [[96, -255], [58, -292], [34, -345]],
    [[-95, -12], [-200, 40], [-300, 90], [-372, 108], [-418, 120]], [[-372, 108], [-380, 200], [-414, 292]],
];
// trees in groves: { at, r, n, trees: [names], scale: [least, most] }
const PALMS = ["palm_a", "palm_b", "palm_c", "palm_d"], BLOOMS = ["tree_flowering", "shrub_flowering", "tree_flowering"], WOOD = ["tree_broadleaf", "tree_rainforest", "tree_broadleaf", "tree_flowering"];
export const GROVES = [
    // palms along both waterfronts
    { at: [285, -285], r: 14, n: 9, trees: PALMS }, { at: [256, -310], r: 14, n: 8, trees: PALMS }, { at: [228, -372], r: 18, n: 12, trees: PALMS }, { at: [205, -405], r: 16, n: 10, trees: PALMS },
    { at: [140, -398], r: 16, n: 10, trees: PALMS }, { at: [105, -402], r: 18, n: 9, trees: PALMS }, { at: [-400, 62], r: 16, n: 9, trees: PALMS }, { at: [-398, 130], r: 16, n: 8, trees: PALMS }, { at: [-390, 210], r: 20, n: 12, trees: PALMS },
    // blossom by the market, the field and the gardens
    { at: [105, -205], r: 22, n: 14, trees: BLOOMS }, { at: [132, -272], r: 16, n: 9, trees: BLOOMS }, { at: [170, -300], r: 18, n: 10, trees: BLOOMS }, { at: [-320, 45], r: 20, n: 10, trees: BLOOMS }, { at: [-320, 185], r: 22, n: 12, trees: BLOOMS },
    // woods up the bare hills in view of the climb-out
    { at: [250, -50], r: 46, n: 90, trees: WOOD, hill: true }, { at: [330, -45], r: 55, n: 110, trees: WOOD, hill: true }, { at: [385, 0], r: 45, n: 70, trees: WOOD, hill: true },
    { at: [-70, -365], r: 48, n: 90, trees: WOOD, hill: true }, { at: [-92, -305], r: 40, n: 60, trees: WOOD, hill: true }, { at: [-20, -385], r: 35, n: 45, trees: WOOD, hill: true },
    { at: [-170, -145], r: 80, n: 140, trees: WOOD, hill: true }, { at: [-280, -108], r: 55, n: 80, trees: WOOD, hill: true },
    { at: [160, 320], r: 70, n: 120, trees: WOOD, hill: true }, { at: [305, 70], r: 55, n: 90, trees: WOOD, hill: true }, { at: [80, 370], r: 40, n: 50, trees: WOOD, hill: true },
];

// ---------- the strip's edges, seen from where one starts ----------
// In the strip's own frame: [a, c]: metres along it from its middle (the threshold one starts at is -325), and across to
// the left of take-off (+). Nothing stands within 16 m of its middle line.
export const APRON = {
    lawn: { along: [-322, -110], across: [13, 58] },        // mown grass on both sides
    // (whatever can be flown into stands 42 m or more from the middle line, its nearest part: a swerve never meets it)
    terminal: [-222, 55], flag: [-232, 45], shed: [-212, -52], drums: [[-258, 46], [-206, 45], [-226, -45]],
    parked: [[-252, 51, 2.2], [-186, 51, 1.1]],
    // borders of flowering shrubs: [a, c, long]
    borders: [[-222, 44, 14], [-214, -42, 9], [-292, 18, 7], [-205, 18, 9], [-160, 18, 9], [-292, -18, 9], [-200, -19, 9]],
    palms: { along: [-285, -110], step: 27, across: [66, -66] },
    // the birds that go up as the engine does: from here
    birds: [-258, -30], flock: 60, flockLow: 24,
};
// what one can fly into there, each as capsules in its own model's frame: [ax, ay, az, bx, by, bz, radius]; turn: which way
// it faces (from the strip's heading); size: the model's
export const BUILDINGS = {
    terminal: { model: "shop", turn: -Math.PI / 2, size: 1.25, said: "the terminal", caps: [[-4, 2.4, -1.5, 2.7, 2.4, -1.5, 2.6], [-4, 2.4, 1.35, 2.7, 2.4, 1.35, 2.6], [-4, 2.4, 4.2, 2.7, 2.4, 4.2, 2.6]] },
    shed: { model: "house_tin_cottage_b", turn: Math.PI / 2, size: 1, said: "the shed", caps: [[-2.6, 2.1, -0.8, 1.3, 2.1, -0.8, 2.2], [-2.6, 2.1, 2.1, 1.3, 2.1, 2.1, 2.2]] },
};
export const POLE = { high: 9, r: 0.13 };
// ---------- the north bay ----------
// The row of bungalows over the water (at these x, `out` m off the shore) joined by jetties; the bar's pier; boats lying
// off them and canoes drawn up on the sand
export const ROW = { x: [100, 116, 132, 148, 164, 180, 196, 212, 228, 243], out: 17, size: 1.5 };
export const BAR = { x: 188, long: 46, size: 1.7 };
export const FLEET = { at: [190, -500], spread: [110, 40], n: 12, nLow: 6, models: ["canoe_outrigger", "fishing_boat", "canoe_outrigger", "sailing_yacht"] };
export const BEACHED = [[124, 1.9], [158, -1.2], [206, 0.6]];
// ---------- the little reef ----------
// A shelf under clear water off the north bay, round [x, z]: r m of it, depth m down, falling away at its edge. Drawn only
// (the real bed lies far below, as before). The animals on it: data/reeflife.js REEFS.home. far: how near the eye must be
// before it is drawn, and on the lowest tier (which has no coral heads, and nothing of it in sight from the strip)
export const REEF = { at: [186, -505], r: 118, depth: 3.2, heads: 420, far: 1100, farLow: 420 };
