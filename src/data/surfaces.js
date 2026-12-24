// ---------- content: the scanned surfaces, and where they are used ----------
// Plain data, no logic. render/surfaces.js draws the surfaces; world/scanground.js is the test area's ground made with
// them. The pictures are assets/env/surfaces/ ("env.surf.<name>_…" in assets/manifest.json), made by
// art/scripts/surfaces/ from Poly Haven's scans (CC0; assets/CREDITS.md lists them).
export const VERSION = 2;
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
    // </surfaces>
};

// What each graphics setting draws: size, the pictures' size; data: the normal, roughness and occlusion maps (else
// their averages, shaped by the height); far: beyond this many metres a surface is its average colour
export const TIERS = {
    high: { size: 1024, data: true, far: 1500 },
    balanced: { size: 512, data: false, far: 900 },
};

// The islands whose ground is drawn with the scans: Home Key's beach, forest edge and airfield, to compare
export const AREA = ["home.island.00"];
// What shows in each of the ground's slots (src/data/scenery.js SLOTS). Two names: the first gives way to the second in
// patches (grass, forest), or where the rock is gentle and damp (rock).
export const AREA_LAYERS = { sand: ["sand_dry"], wet: ["sand_wet"], grass: ["grass_green", "meadow"], forest: ["jungle_floor", "meadow"], rock: ["cliff_rock", "moss_rock"], dirt: ["soil_brown"] };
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
export const IMPOSTOR_GAIN = {
    imp: { palm_a: [1.72, 1.53, 1.6], palm_b: [1.62, 1.6, 1.57], palm_c: [1.6, 1.46, 1.56], palm_d: [1.95, 1.68, 1.94], tree_rainforest: [1.83, 1.37, 1.1], tree_broadleaf: [1.22, 1.22, 1.05], tree_flowering: [1.94, 1.69, 0.8], shrub_round: [1.6, 1.46, 0.99], shrub_flowering: [1.93, 1.81, 0.48], mangrove: [1.19, 1.19, 1.02], tree_giant: [1.07, 1.08, 1.05], tree_umbrella: [1.19, 1.22, 1.01], tree_pole: [1.06, 1.1, 1.07], tree_spreading: [1.13, 1.17, 1.01], tree_forked: [1.24, 1.27, 0.92], tree_leaning: [1.63, 1.58, 0.98], tree_fig: [1.08, 1.18, 0.98], tree_vines: [1.15, 1.14, 1.22], tree_stilt: [1.42, 1.41, 1.03], tree_fern: [1.27, 1.3, 0.89], tree_tiered: [1.25, 1.32, 0.92], tree_young_a: [1.18, 1.16, 0.88], tree_young_b: [1.09, 1.09, 1.02], tree_dead: [0.81, 0.89, 0.98], tree_oak: [1.39, 1.3, 0.99], shrub_hedge: [1.7, 1.56, 0.87], tree_spruce: [1.31, 1.27, 1.12], tree_birch: [1.8, 1.51, 1.1], tree_acacia: [1.51, 1.39, 1.04], cactus_saguaro: [1.38, 1.24, 1.07], shrub_dry: [1.45, 1.35, 1.07], tree_oak_old: [1.13, 1.14, 0.95], tree_oak_tall: [1.27, 1.25, 0.91], tree_spruce_broken: [1.12, 1.2, 1], tree_pine_flat: [1.27, 1.2, 1.03], tree_pine_mast: [1.33, 1.23, 1.03], tree_birch_clump: [1.34, 1.28, 0.93], tree_birch_weeping: [1.14, 1.13, 0.97], tree_acacia_low: [1.63, 1.47, 0.93], tree_acacia_tall: [1.16, 1.15, 1.02] },
    impFlat: { palm_a: [4.14, 2.48, 5.48], palm_b: [3.58, 2.51, 4.75], palm_c: [4.46, 2.61, 5.88], palm_d: [9.33, 3.75, 10.9], tree_rainforest: [14.1, 4.02, 10], tree_broadleaf: [3.5, 2.24, 3.64], tree_flowering: [2.98, 3.22, 3.71], shrub_round: [5.09, 2.93, 3.79], shrub_flowering: [3.28, 3.58, 2.23], mangrove: [4.82, 2.84, 4.93], tree_giant: [7.93, 4.01, 6.43], tree_umbrella: [5.74, 3.4, 5.86], tree_pole: [5.8, 2.97, 4.53], tree_spreading: [5.46, 2.97, 6.49], tree_forked: [5.46, 3.03, 4.63], tree_leaning: [7.3, 3.23, 5.37], tree_fig: [9.59, 4.6, 6.28], tree_vines: [10.5, 4.04, 12.3], tree_stilt: [7.07, 4.15, 7.2], tree_fern: [4.31, 2.48, 3.7], tree_tiered: [9.43, 3.93, 6.26], tree_young_a: [4.94, 2.77, 4.71], tree_young_b: [3.7, 2.15, 5.04], tree_dead: [5.25, 4.02, 3.12], tree_oak: [5.03, 2.81, 4.76], tree_pine: [1.74, 1.44, 2.16], shrub_hedge: [7.52, 3.53, 4.21], tree_spruce: [13.4, 5.07, 5.36], tree_birch: [4.56, 2.63, 3.96], tree_acacia: [2.52, 2.09, 2.03], cactus_saguaro: [29.8, 9.41, 16.8], shrub_dry: [3.13, 2.55, 3.35], tree_oak_old: [4.51, 2.69, 5.17], tree_oak_tall: [6.61, 3.43, 6.55], tree_spruce_tall: [19.2, 6.94, 6.67], tree_spruce_broken: [19, 7.09, 6.24], tree_pine_flat: [6.04, 3.01, 3.87], tree_pine_mast: [8.88, 3.99, 5.08], tree_birch_clump: [4.35, 2.74, 3.87], tree_birch_weeping: [3.61, 2.41, 3.76], tree_acacia_low: [4.64, 3.07, 3.78], tree_acacia_tall: [3.9, 2.66, 4.47] },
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
