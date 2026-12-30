// ---------- content: what makes Home Key a home ----------
// Plain data, read by world/homekey.js: the harbour on the west shore one comes home over, the bay to the north-east one
// takes off towards, the life on and between them. Metres from the island's middle (x east, z south; Home Key's middle is
// the world's). Nothing here moves the ground, a strip or a place to come upon. Everything stays under the approaches
// (tests/homekey.test.js).
export const VERSION = 1;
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
// the fishing boat that works the bay with the gulls behind it, and the catamaran: round a circle [x, z, r] at speed m/s
export const TRAWLER = { at: [455, -330], r: 62, speed: 3.2, gulls: 46, gullsLow: 18 };
export const CATAMARAN = { at: [360, -470], r: 48, speed: 2.4 };
// washing: [x, z, heading in radians]; kites: [x, z, height m, size m]
export const WASHING = [[-352, 30, 0.4], [-372, 68, 1.7], [-338, 92, 0.2], [-362, 158, 1.4], [-336, 190, 0.6], [128, -340, 0.5], [156, -366, 1.9], [104, -362, 0.9]];
export const KITES = [[38, -172, 36, 8], [66, -196, 52, 6.5], [22, -214, 44, 5.5], [-372, 118, 30, 5], [-352, 140, 42, 4]];
// the games field and the goats' paddock beside the strip's north-east end, the market's stalls
export const FIELD = { at: [50, -182], long: 56, wide: 34, hdg: 0.74 };
export const PADDOCK = { at: [102, -283], r: 17, goats: 9, goatsLow: 5 };
export const STALLS = [[72, -228, 0.7], [84, -238, 0.7], [62, -242, -0.85], [74, -253, -0.85]];
// flower gardens: [x, z, long, wide, heading]
export const GARDENS = [[-343, 62, 14, 8, 0.1], [-358, 117, 10, 7, 1.6], [-332, 160, 12, 8, 0.4], [130, -262, 14, 9, 0.8], [185, -337, 11, 7, 0.2], [100, -235, 12, 7, 0.75], [42, -258, 9, 6, 0.75]];
// trodden paths, each a line of [x, z]
export const PATHS = [
    [[28, -40], [40, -110], [68, -205], [96, -255], [140, -318], [190, -352], [240, -355]],
    [[96, -255], [128, -372], [160, -415]], [[68, -205], [52, -285], [34, -345]],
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
    lawn: { along: [-322, -110], across: [13, 50] },        // mown grass on both sides
    terminal: [-258, 33], flag: [-270, 19], crates: [[-280, 20], [-277, 23], [-250, -20]], truck: [-262, -23], mechanic: [-286, 18],
    parked: [[-281, 25, 2.2], [-232, 25, 1.1]], shed: [-236, -30],
    beds: [[-290, 17], [-222, 17], [-190, 17], [-160, 17], [-292, -18], [-238, -18], [-205, -18], [-175, -18]],
    palms: { along: [-285, -110], step: 27, across: [46, -34] },
    // the birds that go up as the engine does: from here
    birds: [-258, -30], flock: 60, flockLow: 24,
};
// ---------- the north bay ----------
// The row of bungalows over the water (at these x, `out` m off the shore), joined by walkways; the bar's pier; boats of
// many colours, catamarans drawn up on the sand, swimmers, leaping dolphins under the climb-out
export const ROW = { x: [100, 116, 132, 148, 164, 180, 196, 212, 228, 243], out: 17, size: 1.5 };
export const BAR = { x: 188, long: 46 };
export const BOATS = { at: [190, -500], spread: [110, 40], n: 14, nLow: 8 };
export const BEACHED = [[124, 1.9], [158, -1.2]];
export const SWIMMERS = { x: [112, 236], n: 16, nLow: 8 };
export const LEAPERS = { at: [372, -386], n: 7, every: 4.5 };
