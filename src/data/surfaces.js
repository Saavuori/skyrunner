// ---------- content: the scanned surfaces, and where they are used ----------
// Plain data, no logic. render/surfaces.js draws the surfaces; world/scanground.js is the island chain's ground made with
// them. The pictures are assets/env/surfaces/ ("env.surf.<name>_…" in assets/manifest.json), made by
// art/scripts/surfaces/ from Poly Haven's scans (CC0; assets/CREDITS.md lists them).
export const VERSION = 3;
// which look the game has without ?surfaces=old or ?surfaces=new: the painted textures, or the scans
export const DEFAULT_LOOK = "new";

// m: the metres one picture covers; avg: its average colour (linear light); rough, ao: its average roughness and
// occlusion; height: how far its highest points stand over its lowest (m); heightMean: the average height, 0 to 1.
// (written by art/scripts/surfaces/process.py between the two marks: run it again rather than change them here)
export const SURFACES = {
    // <surfaces>
    sand_dry: { m: 1.8, avg: [0.4679, 0.4047, 0.2922], rough: 0.976, ao: 0.932, height: 0.0084, heightMean: 0.422 },
    sand_wet: { m: 2.0, avg: [0.2232, 0.1862, 0.1294], rough: 0.942, ao: 0.904, height: 0.0019, heightMean: 0.511 },
    sand_coarse: { m: 3.0, avg: [0.3128, 0.2659, 0.1851], rough: 0.923, ao: 0.624, height: 0.0533, heightMean: 0.463 },
    sand_black: { m: 3.9, avg: [0.0477, 0.0444, 0.0426], rough: 0.806, ao: 0.744, height: 0.0546, heightMean: 0.476 },
    coral_rubble: { m: 2.0, avg: [0.4712, 0.4134, 0.3345], rough: 0.867, ao: 0.806, height: 0.0328, heightMean: 0.457 },
    jungle_floor: { m: 2.3, avg: [0.1034, 0.0708, 0.0326], rough: 0.786, ao: 0.687, height: 0.0515, heightMean: 0.526 },
    leaf_litter: { m: 1.3, avg: [0.1361, 0.0939, 0.0543], rough: 0.712, ao: 0.677, height: 0.0165, heightMean: 0.457 },
    forest_soil: { m: 3.2, avg: [0.1125, 0.0805, 0.0486], rough: 0.9, ao: 0.863, height: 0.0678, heightMean: 0.341 },
    moss_rock: { m: 3.0, avg: [0.1365, 0.1319, 0.0923], rough: 0.805, ao: 0.85, height: 0.0839, heightMean: 0.545 },
    cliff_rock: { m: 2.7, avg: [0.1834, 0.1631, 0.1297], rough: 0.818, ao: 0.915, height: 0.0617, heightMean: 0.578 },
    basalt: { m: 2.0, avg: [0.0611, 0.0539, 0.0475], rough: 0.824, ao: 0.906, height: 0.0499, heightMean: 0.54 },
    granite: { m: 1.8, avg: [0.2865, 0.2561, 0.2202], rough: 0.633, ao: 0.929, height: 0.0285, heightMean: 0.516 },
    scree: { m: 1.8, avg: [0.1945, 0.1783, 0.1545], rough: 0.811, ao: 0.787, height: 0.0334, heightMean: 0.5 },
    pebbles: { m: 2.2, avg: [0.2133, 0.1863, 0.1583], rough: 0.808, ao: 0.749, height: 0.0481, heightMean: 0.397 },
    grass_green: { m: 2.0, avg: [0.073, 0.0866, 0.0356], rough: 0.685, ao: 0.74, height: 0.0131, heightMean: 0.433 },
    grass_dry: { m: 2.0, avg: [0.2561, 0.2063, 0.1114], rough: 0.808, ao: 0.801, height: 0.0121, heightMean: 0.441 },
    meadow: { m: 2.5, avg: [0.0886, 0.0955, 0.0393], rough: 0.937, ao: 0.798, height: 0.0105, heightMean: 0.427 },
    soil_brown: { m: 1.3, avg: [0.1567, 0.1079, 0.0624], rough: 0.527, ao: 0.586, height: 0.0348, heightMean: 0.515 },
    soil_red: { m: 2.0, avg: [0.1953, 0.0895, 0.0619], rough: 0.737, ao: 0.626, height: 0.0137, heightMean: 0.368 },
    bark_palm: { m: 1.9, avg: [0.2379, 0.1933, 0.1547], rough: 0.93, ao: 0.879, height: 0.0133, heightMean: 0.389 },
    bark_smooth: { m: 1.8, avg: [0.1776, 0.1455, 0.1132], rough: 0.682, ao: 0.784, height: 0.0097, heightMean: 0.592 },
    bark_rough: { m: 1.0, avg: [0.1274, 0.1013, 0.0758], rough: 0.761, ao: 0.747, height: 0.0274, heightMean: 0.446 },
    bark_pine: { m: 2.0, avg: [0.1563, 0.1129, 0.0835], rough: 0.707, ao: 0.858, height: 0.014, heightMean: 0.548 },
    asphalt: { m: 4.0, avg: [0.0974, 0.0947, 0.0912], rough: 0.932, ao: 0.966, height: 0.0157, heightMean: 0.475 },
    concrete: { m: 3.0, avg: [0.2949, 0.2906, 0.2694], rough: 0.541, ao: 0.957, height: 0.002, heightMean: 0.535 },
    crag: { m: 8.1, avg: [0.1954, 0.1664, 0.1311], rough: 0.873, ao: 0.789, height: 0.2131, heightMean: 0.545, big: true },
    bluff: { m: 20, avg: [0.1845, 0.1684, 0.1433], rough: 0.881, ao: 0.973, height: 0.2769, heightMean: 0.599, big: true },
    ledge: { m: 5.7, avg: [0.199, 0.1658, 0.1258], rough: 0.872, ao: 0.811, height: 0.2434, heightMean: 0.615, big: true },
    hillside: { m: 50, avg: [0.1301, 0.1093, 0.0582], rough: 0.817, ao: 0.783, height: 3.0985, heightMean: 0.539, big: true },
    stony_turf: { m: 15, avg: [0.1031, 0.0981, 0.0408], rough: 0.809, ao: 0.535, height: 0.2633, heightMean: 0.52, big: true },
    worn_soil: { m: 20, avg: [0.2189, 0.1369, 0.0764], rough: 0.868, ao: 0.495, height: 0.1564, heightMean: 0.561, big: true },
    tarmac: { m: 30, avg: [0.0768, 0.0745, 0.0746], rough: 0.775, ao: 0.753, height: 0.399, heightMean: 0.627, big: true },
    // </surfaces>
};

// What each graphics setting draws: size, the pictures' size; data: the normal, roughness and occlusion maps (else
// their averages, shaped by the height); far: beyond this many metres a surface is its average colour; relief: how many times
// finer steep ground is cut, and given its rock's shape and the big scans (0: neither)
export const TIERS = {
    high: { size: 1024, data: true, far: 1500, relief: 5 },
    balanced: { size: 512, data: false, far: 900, relief: 0 },
};

// The island chain's ground, by the island's type (src/data/islands.js TYPES): what shows in each of the ground's slots
// (src/data/scenery.js SLOTS). Two names: the first gives way to the second in patches (grass, forest), or where the rock
// is gentle and damp (rock). The tropical ones are the base set, which every type and the generated land share; what the
// others name besides is loaded only when such an island is in sight.
export const ISLE_LAYERS = {
    tropical: { sand: ["sand_dry"], wet: ["sand_wet"], grass: ["grass_green", "meadow"], forest: ["jungle_floor", "meadow"], rock: ["cliff_rock", "moss_rock"], dirt: ["soil_brown"] },
    volcanic: { sand: ["sand_black"], wet: ["sand_black"], grass: ["grass_green", "meadow"], forest: ["jungle_floor", "meadow"], rock: ["basalt"], dirt: ["soil_brown"] },
    rocky: { sand: ["sand_dry"], wet: ["sand_wet"], grass: ["meadow", "grass_dry"], forest: ["jungle_floor", "meadow"], rock: ["granite", "moss_rock"], dirt: ["scree"] },
    atoll: { sand: ["sand_dry"], wet: ["coral_rubble"], grass: ["grass_green", "meadow"], forest: ["jungle_floor", "meadow"], rock: ["coral_rubble"], dirt: ["soil_brown"] },
};
// The hills' real shape (world/relief.js), by the island's type. from, full: how steep (the normal's up) it begins and is whole;
// butt: the buttresses' width, high: how far they and the gullies stand out and in (m); bed: how thick the beds of rock are,
// ledge: how far the hard ones stand out, dip: their slant; block: the size of the blocks it breaks into, out: how far apart they stand
export const RELIEF = {
    tropical: { from: 0.93, full: 0.72, butt: 46, high: 8.5, bed: 9, ledge: 3.6, dip: [0.14, -0.08], block: 6.5, out: 2.2 },
    volcanic: { from: 0.93, full: 0.74, butt: 30, high: 5.5, bed: 5, ledge: 1.8, dip: [0.02, 0.03], block: 3.6, out: 1.3 },
    rocky: { from: 0.94, full: 0.74, butt: 40, high: 7, bed: 11, ledge: 4, dip: [0.05, 0.06], block: 7.5, out: 2.1 },
    atoll: { from: 0.93, full: 0.72, butt: 30, high: 2, bed: 3, ledge: 0.8, dip: [0, 0], block: 3, out: 0.7 },
};
// The relief held to what is hit, which is the smooth ground, the same on every island (world/relief.js). Outwards the rock
// stands at most `out` m, softly. On steep ground the whole shape is also moved into the hill by `back` of its `high`: none
// of it at steep[0] (the normal's up: 40°), all of it from steep[1] (60°)
export const HELD = { out: 1.5, back: 0.25, steep: [0.766, 0.5] };
// What the ground of an island is drawn with where the tier has the relief: the big scans, and their colours. rock: the faces'
// colour (linear, a multiplier on the scans' own), dark: its weathered, stained parts; turf: the grass, on wet and dry ground
export const REAL = {
    scans: ["crag", "bluff", "ledge", "hillside", "stony_turf", "worn_soil"],
    rock: { tropical: [1.06, 1.06, 1.03], volcanic: [0.42, 0.41, 0.41], rocky: [1.45, 1.42, 1.36], atoll: [1.9, 1.85, 1.75] },
    dark: [0.5, 0.51, 0.52], rust: [1.28, 0.98, 0.72], lichen: [0.33, 0.34, 0.27], moss: [0.085, 0.1, 0.038],
    turf: [[0.5, 0.74, 0.4], [0.95, 0.88, 0.62]],
};
// what a type's slot is multiplied by (linear): the granite scan is of a clean, pale block, a sea cliff is weathered
export const ISLE_TINTS = { rocky: { rock: [0.56, 0.56, 0.57] } };
// The rocks that make cliffs: over them lies the same scan at fourteen times its size
export const CLIFFS = ["cliff_rock", "basalt", "granite"];
// The generated land (world/stream.js): the scan each of the biomes' detail layers (src/data/biomes.js LAYERS, in that
// order) is drawn with, and the colour (sRGB) that layer has in the land's own colours (PALETTE there). The land keeps its colours: a
// scan is laid over them as shares of its average, and `colour` says which way each layer pulls where several meet.
// near: the scan's own colour comes through close by (under trees the land's colour is the crowns', seen from above).
// snow has no scan: its old picture stays.
export const LAND_LAYERS = [
    { scan: "grass_green", colour: "#46541f" }, { scan: "meadow", colour: "#4f622c" },
    { scan: "jungle_floor", colour: "#2b4322", near: true }, { scan: "forest_soil", colour: "#474c34" },
    { scan: "grass_dry", colour: "#7d7348" }, { scan: "sand_dry", colour: "#b9a47c" },
    { scan: "cliff_rock", colour: "#7f776d" }, { scan: null, colour: "#cbd2db" },
];
// pull: how strongly the layers' colours part where they meet; near: how much of a scan's own colour comes through, within
// how many metres (from, to); big, wide: the larger copy laid over the rock and (High) over the rest, times their size;
// wideFrom: the metres over which the wide one comes in; fine: where a scan at its own size has melted into its average (High, Balanced)
export const LAND_LOOK = { pull: 0.7, near: 0.45, from: 15, to: 90, big: 14, wide: 9, wideFrom: [25, 70], fine: [450, 600] };
// The authored islands drawn with the scans (src/data/epic.js stone), by their stone: each slot's surface; tint: what the scans' own
// colours, as shares of their average, are laid over (the island's own colours); far: the rock's second, larger copy
export const STONES = {
    lime: { rock: "cliff_rock", grass: "meadow", floor: "jungle_floor", sand: "sand_dry", colours: { light: "#b3ab99", dark: "#77705f", rust: "#94714a", stain: "#2b2a24", tide: "#1d1f19" }, big: 13 },
};
// The authored islands whose ground is drawn from the land map (world/land.js, world/epicground.js; src/data/epic.js look):
//   rocks    their two rocks: the scan, and the colours its darks and lights are laid over
//   scree, earth, floor   the same for loose stones, bare earth and the forest's floor
//   grass    the scan; lush, dry: turf on a hill's wet and on its dry side; fern: what hangs on the wet steep ground
//   canopy   the forest from above: its darker and its lighter crowns
// size: how many metres a scan covers near by (each next size, for further off, is STEP times as large; from D0 m off on)
export const LANDS = {
    basin: {
        rocks: [{ scan: "cliff_rock", color: "#74767a" }, { scan: "basalt", color: "#5d5e60" }],
        scree: { scan: "scree", color: "#6f6f6e" }, earth: { scan: "soil_brown", color: "#5c4a36" }, floor: { scan: "jungle_floor", color: "#4a3c22" },
        grass: { scan: "grass_green", lush: "#48602b", dry: "#767043" }, fern: "#34501f", canopy: ["#2f4c1d", "#4c6d2b"],
    },
};
// The streamed land on High and Ultra (world/stream.js realLand): what a country has between the grain at your feet and the horizon.
// scans: the big ones; colours (linear): straw, bare earth, a dry stream's bed, bushes on green and on dry land, desert pavement,
// snow and what shows between it; bush: their spacing (m) and how far they are drawn; trees: what a crown's colour is
// multiplied by, by its number (dark, plain, young), and the kinds that are paler than they should be
export const PLAIN = {
    scans: ["stony_turf", "worn_soil", "hillside"],
    straw: [0.165, 0.14, 0.08], earth: [0.125, 0.09, 0.06], bed: [0.3, 0.26, 0.2], bush: [0.032, 0.05, 0.018], dryBush: [0.088, 0.076, 0.045], pavement: [0.15, 0.108, 0.078], snow: [0.35, 0.385, 0.44], fell: [0.1, 0.09, 0.066],
    crown: 8.5, bushes: { size: 2.6 }, canopy: [100, 420], grey: { green: 0.22, sand: 0.36 },
    trees: [[0.5, 0.6, 0.52], [0.74, 0.77, 0.62], [0.98, 0.84, 0.5]], pale: { tree_birch: 0.62, tree_birch_clump: 0.62, tree_birch_weeping: 0.62, sapling_birch: 0.65 },
};
// The same islands on High and Ultra: scans, the big ones they are drawn with; sizes, the faces' at each distance: k times the
// scan's own size up to `to` metres off, its bump `bump` times; rock (linear): the two stones; stain, rust: multipliers; bare: how steep (the normal's up, from .. to) a slope loses its turf; turf: the
// open slopes' (their scans are laid over the look's own greens)
export const MOUNTAIN = {
    scans: ["crag", "ledge", "bluff", "hillside", "stony_turf"],
    sizes: [{ k: 1, to: 170, bump: 1.2 }, { k: 4.3, to: 900, bump: 1.7 }, { k: 17, to: 2600, bump: 2.1 }, { k: 52, to: 1e9, bump: 2.6 }],
    rock: [[0.068, 0.067, 0.064], [0.045, 0.046, 0.047]], stain: [0.36, 0.38, 0.41], rust: [1.28, 1.0, 0.76], bare: [0.68, 0.42], lichen: [0.2, 0.205, 0.16], moss: [0.043, 0.06, 0.019], fern: [0.043, 0.07, 0.02], turf: 0.92,
    look: { grass: { scan: "grass_green", lush: "#435728", dry: "#59593a" }, fern: "#314a1f", canopy: ["#22381a", "#41592a"] },   // (over the look's own)
};
export const LAND_LOD = { d0: 8, step: 4, levels: 4, size: { rock: 4.5, scree: 4.6, grass: 2.6, earth: 2.4, floor: 3 } };
export const STRIP_LAYERS = { paved: "asphalt", apron: "concrete" };
// On Balanced one small picture a slot has to show both the ground at one's feet and the hill beyond, so each is drawn
// this many times its real size (the rock the most: its cracks become the cliff's)
export const BALANCED_SCALE = { rock: 7, sand: 2, wet: 2, other: 2.6 };
// the trees' own bark pictures (their materials' names) and the scan that takes their place
export const BARKS = { "veg.Bark": "bark_rough", "veg.PalmBark": "bark_palm" };
// The trees' trunks where the tier has the relief (render/bark.js). kinds: scan, the bark's colour (linear), size (× the scan's own),
// lean (how far its grain is sheared upright), red (how much of the scan's own colour shows), top (its colour high up), how much moss and lichen it carries; asis: keeps its painted picture. of: the models' materials, and which
// kind each of their pictures' four columns is (or the one). shape: a trunk's lumps, its roots (how far out, × its radius; how
// high, × the same), folds; step: metres between rings; sides: corners for a limb thicker than so many metres
export const TRUNKS = {
    kinds: [
        { scan: "bark_smooth", colour: [0.185, 0.16, 0.125], moss: 1, lichen: 0.75 }, { scan: "bark_rough", lean: 0.62, colour: [0.115, 0.088, 0.062], moss: 0.95, lichen: 0.4 },
        { scan: "bark_pine", colour: [0.082, 0.06, 0.043], red: 0.3, size: 0.6, moss: 1.1, lichen: 0.25 }, { scan: "bark_smooth", colour: [0.27, 0.25, 0.22], moss: 0.35, lichen: 0.5 },
        { scan: "bark_smooth", colour: [0.56, 0.54, 0.48], moss: 0.5, lichen: 0.35 }, { scan: "bark_pine", colour: [0.15, 0.108, 0.08], top: [0.36, 0.175, 0.085], moss: 0.35, lichen: 0.3 },
        { scan: "bark_pine", colour: [0.135, 0.112, 0.092], red: 0.15, size: 0.5, moss: 0.7, lichen: 0.8 }, { scan: "bark_smooth", colour: [0.1, 0.2, 0.06], moss: 0, lichen: 0, asis: true },
        { scan: "bark_rough", lean: 0.62, colour: [0.14, 0.115, 0.086], moss: 0.95, lichen: 0.8 }, { scan: "bark_palm", colour: [0.225, 0.19, 0.15], moss: 0.3, lichen: 0.6 },
    ],
    of: { "trees.Bark": [0, 1, 2, 3], "veg.BarkB": [4, 5, 6, 7], "veg.Bark": [8], "veg.PalmBark": [9] }, birch: 4,
    pine: [3.5, 9], shade: 0.75, cracks: 0.45, stains: 0.45, black: [0.03, 0.028, 0.026], lichen: [[0.27, 0.29, 0.23], [0.36, 0.36, 0.31]], foot: 1.5, damp: [0.5, 0.47, 0.42],
    moss: [0.3, 5.5], green: [[0.028, 0.038, 0.013], [0.07, 0.085, 0.026]], bump: 1.25,
    shape: { lumps: 0.055, roots: 0.62, rise: 1.15, folds: 0.09, step: [0.4, 2.2, 2.4], sides: [[0.45, 22], [0.25, 16], [0.12, 10], [0, 7]] },
};

// The grass and forest floor (linear, multipliers): in the hollows, and on the dry backs. The scans are of a lawn in a
// northern summer; seen from the air a tropical island's grass is deeper and greener
export const GRASS_TONES = [[0.44, 0.7, 0.42], [0.66, 0.79, 0.52]];
export const GRASS_BALANCED = [0.62, 0.78, 0.5];   // (its one picture a slot, without occlusion from the scan's own, comes out paler)
export const SOIL_TONE = [0.8, 0.68, 0.55];   // bare soil between the grass: browner than the scan, which is of a dry, dusty one
// The runway: tint, darker than the scan; contrast, its stones against its average; grain, how strongly the same scan at
// `fine` of its size shows over it, within `near` metres
export const ASPHALT = { tint: [0.6, 0.6, 0.62], contrast: 2, grain: 4.2, fine: 0.22, near: 90 };

// The same strip where the tier has the relief (world/realstrip.js), its colours (linear): new, old, the tarmac just laid and
// bleached by the sun; tar, poured over its cracks; paint, clean, and worn, how much of it has gone (0 to 0.5); rubber; dust from
// its sides; weed. patches: the share of the places (one in 6.5 by 23 m) cut out and filled again
export const PAVED = { new: [0.052, 0.052, 0.055], old: [0.158, 0.153, 0.144], tar: [0.014, 0.014, 0.015], paint: [0.47, 0.46, 0.42], worn: 0.17, rubber: [0.022, 0.022, 0.024], dust: [0.21, 0.17, 0.115], weed: [0.07, 0.1, 0.03], patches: 0.2 };

// The grass and flowers on the scanned ground, multiplied by this (linear): the models' own greens are brighter and
// bluer than leaves are beside a calibrated ground
export const COVER_TINT = [0.7, 0.62, 0.42];
// A tree's own colour (linear, a multiplier) by its number from 0 to 1: from a dark old crown, through the plain one, to a
// young or sunburnt yellower one
export const TREE_TINTS = [[0.7, 0.78, 0.76], [0.98, 0.98, 0.92], [1.3, 1.1, 0.7]];
// how much of the sun on a leaf's far side comes through it, spread (over the bright glow against the sun)
export const LEAF_THROUGH = 0.32;
// How much a crown's leaves widen as the others go with distance (render/leaves.js): the area of each goes up with the share left
// to this power, down (0.3 to 1.23). Measured so that the crown covers as much of the sky as all its leaves do there: node tests/steady.js --leaves
export const LEAF_WIDE = {
    other: 0.67,
    tree_rainforest: 0.69, tree_broadleaf: 1.14, tree_flowering: 1.02, shrub_round: 0.72, shrub_flowering: 1.08, mangrove: 0.99, tree_giant: 0.57,
    tree_umbrella: 0.6, tree_pole: 0.63, tree_spreading: 0.72, tree_forked: 0.69, tree_leaning: 0.75, tree_fig: 0.69, tree_vines: 1.11,
    tree_stilt: 0.99, tree_tiered: 0.72, tree_young_a: 0.54, tree_young_b: 0.3, tree_oak: 0.93, shrub_hedge: 0.54, tree_spruce: 0.93,
    tree_birch: 0.96, tree_acacia: 0.6, shrub_dry: 0.72, tree_oak_old: 0.96, tree_oak_tall: 0.93, tree_spruce_tall: 0.63, tree_spruce_broken: 0.75,
    tree_pine_flat: 0.57, tree_pine_mast: 0.72, tree_birch_clump: 0.72, tree_birch_weeping: 0.93, tree_acacia_low: 0.75, tree_acacia_tall: 0.6,
};

// The sun through the leaves makes the plants' models brighter than their far pictures were matched to: what each picture's
// gain (src/data/scenery.js PLANTS imp and impFlat) is multiplied by to match again (measured with __sky.plantMatch(): the
// model's colour over the picture's). impFlat, Low's: the middle of 7, 10 and 17.3 h, for the light its cards have in
// world/flora.js impostorMaterial(); change that and these are to be measured again
// (imp: 9 h, leaning to 13 and 16 h; Low's blue is kept a tenth short, or the bark turns mauve)
// (low: over imp on Low, whose pictures are small: a bare tree's thin branches come out brighter)
export const IMPOSTOR_GAIN = {
    low: { tree_dead: [0.86, 0.86, 0.86] },
    imp: { palm_a: [1.48, 1.3, 1.54], palm_b: [1.43, 1.34, 1.51], palm_c: [1.43, 1.27, 1.47], palm_d: [1.59, 1.35, 1.69], tree_rainforest: [1.95, 1.3, 2.09], tree_broadleaf: [1.3, 1.17, 1.23], tree_flowering: [1.25, 1.43, 1.31], shrub_round: [2.28, 1.72, 1.93], shrub_flowering: [1.35, 1.67, 0.704], mangrove: [1.42, 1.34, 1.22], tree_giant: [1.14, 1.1, 1.1], tree_umbrella: [1.43, 1.33, 1.62], tree_pole: [1.2, 1.16, 1.15], tree_spreading: [1.36, 1.19, 1.21], tree_forked: [1.37, 1.23, 1.17], tree_leaning: [2.14, 1.71, 1.89], tree_fig: [1.71, 1.51, 1.7], tree_vines: [1.27, 1.25, 1.33], tree_stilt: [1.64, 1.48, 1.46], tree_fern: [1.42, 1.29, 1.05], tree_tiered: [1.74, 1.47, 1.57], tree_young_a: [1.47, 1.32, 1.61], tree_young_b: [0.897, 0.927, 0.914], tree_dead: [1.21, 1.37, 1.43], tree_oak: [1.48, 1.28, 1.35], shrub_hedge: [3.08, 2, 1.99], tree_spruce: [3, 2.09, 2.4], tree_birch: [1.32, 1.02, 1.08], tree_acacia: [1.13, 1.18, 0.781], cactus_saguaro: [1.35, 1.28, 1.25], shrub_dry: [1.23, 1.3, 1.21], tree_oak_old: [1.07, 1.03, 0.978], tree_oak_tall: [1.45, 1.34, 1.58], tree_spruce_broken: [2.22, 1.87, 1.67], tree_pine_flat: [0.994, 1.07, 0.943], tree_pine_mast: [1.42, 1.28, 1.04], tree_birch_clump: [1.6, 1.42, 1.32], tree_birch_weeping: [1.47, 1.34, 1.58], tree_acacia_low: [1.61, 1.41, 1.36], tree_acacia_tall: [1.16, 1.04, 1.03], tree_pine: [1.15, 1.2, 1.2], tree_spruce_tall: [1.48, 1.42, 1.45] },
    impFlat: { palm_a: [4.53, 2.83, 6.52], palm_b: [4.2, 2.94, 5.7], palm_c: [5.04, 3.06, 6.89], palm_d: [9.5, 4.14, 11.2], tree_rainforest: [16.3, 4.5, 19.2], tree_broadleaf: [4.42, 2.68, 6], tree_flowering: [2.76, 3.79, 11], shrub_round: [7.74, 3.93, 8.33], shrub_flowering: [2.8, 3.95, 16.7], mangrove: [7.05, 3.84, 7.91], tree_giant: [9.23, 4.7, 8.21], tree_umbrella: [7.66, 4.39, 11.3], tree_pole: [7.1, 3.62, 5.94], tree_spreading: [6.02, 2.96, 8.56], tree_forked: [6.4, 3.39, 6.67], tree_leaning: [10.3, 4.57, 11.4], tree_fig: [13.7, 5.95, 10.5], tree_vines: [9.98, 4, 12.1], tree_stilt: [8.19, 4.73, 10.9], tree_fern: [5.2, 2.88, 6.61], tree_tiered: [9.94, 3.83, 8.92], tree_young_a: [5.6, 3.05, 9.77], tree_young_b: [3.65, 2.22, 6.74], tree_dead: [4.29, 3.52, 2.81], tree_oak: [5.8, 3.23, 7.65], tree_pine: [2.42, 2.08, 2.96], shrub_hedge: [12, 4.64, 11.3], tree_spruce: [23.3, 6.79, 8.03], tree_birch: [4.26, 2.26, 5.34], tree_acacia: [2.63, 2.43, 2.39], cactus_saguaro: [18.1, 6.55, 11], shrub_dry: [2.93, 2.72, 4.11], tree_oak_old: [4.41, 2.66, 6.64], tree_oak_tall: [7.36, 3.87, 11.6], tree_spruce_tall: [14.8, 6.21, 6.02], tree_spruce_broken: [17.6, 6.78, 6], tree_pine_flat: [5.81, 3.46, 4.84], tree_pine_mast: [9.63, 5.15, 7.44], tree_birch_clump: [4.74, 3, 5.24], tree_birch_weeping: [3.95, 2.6, 5.19], tree_acacia_low: [4.77, 3.2, 5.66], tree_acacia_tall: [3.7, 2.47, 4.57] },
};

// Light out of the sun (world/daytime.js): ground, how much of the sunlight on level ground comes back up off it onto
// whatever faces it, and tint, that light's colour against the sun's; least, the sine of the sun's height it is worked out
// with when the sun is lower (it then lights the slopes that face it); dusk, how much stronger the sky's light on the shade
// is made as the sun sinks (the eye opens up), and lessBlue, how much of the blue sky's own light on it is taken off for that (the eye takes the
// evening's light for white); goldSun, how much stronger the low sun's own
export const SHADE = { ground: 0.4, tint: [1.0, 0.92, 0.55], least: 0.45, dusk: 8.5, lessBlue: 0.4, goldSun: 0.35 };

// The camera's grade, as a table of colours (render/grade.js): display colours in, display colours out.
//   shoulder: where the highlights begin to roll off (0 to 1, display), and top: what white becomes
//   toe: how much the darkest tones are lifted (film and sensors never reach black in daylight haze)
//   contrast: an S-curve about the middle grey
//   sat: the colours' strength; greens: how much of a strong green's own strength is taken off, and greenHue: how far
//   it is turned towards yellow (leaves reflect far more yellow and red than a screen's green)
//   warm, cool: what the lights and the shades are multiplied by
export const GRADE = { size: 32, shoulder: 0.72, top: 0.985, toe: 0.022, contrast: 0.1, sat: 0.97, greens: 0.3, greenHue: 0.16, blues: 0.08, warm: [1.022, 1.0, 0.962], cool: [0.996, 1.0, 1.006] };
