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
    straw: [0.165, 0.14, 0.08], earth: [0.125, 0.09, 0.06], bed: [0.3, 0.26, 0.2], bush: [0.032, 0.05, 0.018], dryBush: [0.088, 0.076, 0.045], pavement: [0.15, 0.108, 0.078], snow: [0.43, 0.465, 0.52], fell: [0.1, 0.09, 0.066],
    crown: 8.5, bushes: { size: 2.6 }, canopy: [100, 420], grey: { green: 0.22, sand: 0.36 },
    trees: [[0.5, 0.6, 0.52], [0.74, 0.77, 0.62], [0.98, 0.84, 0.5]], pale: { tree_birch: 0.62, tree_birch_clump: 0.62, tree_birch_weeping: 0.62, sapling_birch: 0.65 },
};
// The same islands on High and Ultra: scans, the big ones they are drawn with; sizes, the faces' at each distance: k times the
// scan's own size up to `to` metres off, its bump `bump` times; rock (linear): the two stones; stain, rust: multipliers; turf: the
// open slopes' (their scans are laid over the look's own greens)
export const MOUNTAIN = {
    scans: ["crag", "ledge", "bluff", "hillside", "stony_turf"],
    sizes: [{ k: 1, to: 170, bump: 1.2 }, { k: 4.3, to: 900, bump: 1.7 }, { k: 17, to: 2600, bump: 2.1 }, { k: 52, to: 1e9, bump: 2.6 }],
    rock: [[0.108, 0.098, 0.084], [0.068, 0.064, 0.06]], stain: [0.34, 0.35, 0.36], rust: [1.45, 1.0, 0.66], lichen: [0.2, 0.205, 0.16], moss: [0.043, 0.06, 0.019], fern: [0.043, 0.07, 0.02], turf: 0.92,
    look: { grass: { scan: "grass_green", lush: "#435728", dry: "#59593a" }, fern: "#314a1f", canopy: ["#22381a", "#41592a"] },   // (over the look's own)
};
export const LAND_LOD = { d0: 8, step: 4, levels: 4, size: { rock: 4.5, scree: 4.6, grass: 2.6, earth: 2.4, floor: 3 } };
export const STRIP_LAYERS = { paved: "asphalt", apron: "concrete" };
// On Balanced one small picture a slot has to show both the ground at one's feet and the hill beyond, so each is drawn
// this many times its real size (the rock the most: its cracks become the cliff's)
export const BALANCED_SCALE = { rock: 7, sand: 2, wet: 2, other: 2.6 };
// the trees' own bark pictures (their materials' names) and the scan that takes their place
export const BARKS = { "veg.Bark": "bark_rough", "veg.PalmBark": "bark_palm" };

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

// The sun through the leaves makes the plants' models brighter than their far pictures were matched to: what each picture's
// gain (src/data/scenery.js PLANTS imp and impFlat) is multiplied by to match again (measured with __sky.plantMatch(): the
// model's colour over the picture's). impFlat, Balanced's: the middle of five hours from 7 to 17.3, for the light its cards have in
// world/flora.js impostorMaterial(); change that and these are to be measured again
// (none over 2.3 in all, and blue no more than green, or the bark turns mauve)
export const IMPOSTOR_GAIN = {
    imp: { palm_a: [1.72, 1.53, 1.6], palm_b: [1.62, 1.6, 1.57], palm_c: [1.6, 1.46, 1.56], palm_d: [1.95, 1.68, 1.94], tree_rainforest: [1.83, 1.37, 1.1], tree_broadleaf: [1.22, 1.22, 1.05], tree_flowering: [1.94, 1.69, 0.8], shrub_round: [1.6, 1.46, 0.99], shrub_flowering: [1.93, 1.81, 0.48], mangrove: [1.19, 1.19, 1.02], tree_giant: [1.07, 1.08, 1.05], tree_umbrella: [1.19, 1.22, 1.01], tree_pole: [1.06, 1.1, 1.07], tree_spreading: [1.13, 1.17, 1.01], tree_forked: [1.24, 1.27, 0.92], tree_leaning: [1.63, 1.58, 0.98], tree_fig: [1.08, 1.18, 0.98], tree_vines: [1.15, 1.14, 1.22], tree_stilt: [1.42, 1.41, 1.03], tree_fern: [1.27, 1.3, 0.89], tree_tiered: [1.25, 1.32, 0.92], tree_young_a: [1.18, 1.16, 0.88], tree_young_b: [1.09, 1.09, 1.02], tree_dead: [0.81, 0.89, 0.98], tree_oak: [1.39, 1.3, 0.99], shrub_hedge: [1.7, 1.56, 0.87], tree_spruce: [1.31, 1.27, 1.12], tree_birch: [1.8, 1.51, 1.1], tree_acacia: [1.51, 1.39, 1.04], cactus_saguaro: [1.38, 1.24, 1.07], shrub_dry: [1.45, 1.35, 1.07], tree_oak_old: [1.13, 1.14, 0.95], tree_oak_tall: [1.27, 1.25, 0.91], tree_spruce_broken: [1.12, 1.2, 1], tree_pine_flat: [1.27, 1.2, 1.03], tree_pine_mast: [1.33, 1.23, 1.03], tree_birch_clump: [1.34, 1.28, 0.93], tree_birch_weeping: [1.14, 1.13, 0.97], tree_acacia_low: [1.63, 1.47, 0.93], tree_acacia_tall: [1.16, 1.15, 1.02] },
    impFlat: { palm_a: [4.24, 2.51, 4.29], palm_b: [3.6, 2.54, 3.63], palm_c: [4.5, 2.63, 4.47], palm_d: [9.27, 3.75, 8.84], tree_rainforest: [15.2, 4.1, 12.3], tree_broadleaf: [3.9, 2.37, 2.58], tree_flowering: [3.08, 3.43, 5.86], shrub_round: [5.65, 3.05, 3.63], shrub_flowering: [3.42, 3.85, 8.31], mangrove: [5.05, 2.95, 4.22], tree_giant: [7.99, 3.99, 5.88], tree_umbrella: [5.85, 3.38, 6.16], tree_pole: [5.92, 2.98, 4.24], tree_spreading: [5.89, 3.1, 5.39], tree_forked: [5.8, 3.1, 5.46], tree_leaning: [8.68, 3.59, 5.84], tree_fig: [10.3, 4.74, 6.23], tree_vines: [11, 4.12, 7.21], tree_stilt: [7.25, 4.19, 6.75], tree_fern: [4.63, 2.58, 3.48], tree_tiered: [10.9, 4.08, 7.3], tree_young_a: [5.3, 2.83, 5.01], tree_young_b: [3.96, 2.24, 3.74], tree_dead: [5.14, 3.95, 3.03], tree_oak: [5.42, 2.91, 3.97], tree_pine: [1.75, 1.46, 1.86], shrub_hedge: [8.88, 3.73, 4.85], tree_spruce: [16.4, 5.46, 6.22], tree_birch: [4.75, 2.69, 5.22], tree_acacia: [2.61, 2.17, 2.38], cactus_saguaro: [28.6, 9.21, 15.7], shrub_dry: [3.26, 2.68, 4.01], tree_oak_old: [4.82, 2.81, 5.17], tree_oak_tall: [6.84, 3.49, 6.77], tree_spruce_tall: [22.4, 7.41, 7.07], tree_spruce_broken: [25.2, 7.77, 6.76], tree_pine_flat: [6.13, 3.05, 3.96], tree_pine_mast: [9.08, 4.05, 5.65], tree_birch_clump: [4.53, 2.81, 4.8], tree_birch_weeping: [3.69, 2.45, 4.21], tree_acacia_low: [4.94, 3.18, 4.39], tree_acacia_tall: [3.96, 2.69, 4.26] },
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
