// ---------- content: the biomes of the generated world (world step 5a-4) ----------
// Plain data, no logic: world/biome.js turns the climate (world/climate.js: temperature, rain and aridity, carried by
// the wind so the lee of a range is dry; the distance to the coast) and the ground (height, slope) into blended biome
// weights; world/tilegen.js colours the streamed ground and scatters its plants and rocks by them; world/stream.js
// and world/biomeflora.js draw them; the developer map (?geo) shows them. docs/ARCHITECTURE.md ("Biomes") explains
// the model. Everything here decides how the generated world looks and where its plants stand (never its heights,
// IDs or physics): a change here changes the stored values in tests/fixtures/determinism.json, so bump VERSION.
export const VERSION = 3;

// The four families, in the order their weights are kept (world/biome.js), and their names for players and the map
export const FAMILIES = ["tropical", "temperate", "boreal", "arid"];
export const NAMES = { tropical: "tropical", temperate: "temperate", boreal: "boreal", arid: "arid" };

// The climate the families are read from. The coarse climate grid (32 km cells) is looked up at a point pushed about
// by a domain warp (`warp`: amplitude and wavelength km, octaves), and its temperature (°C) and aridity (rain over
// evaporation, as a ratio) are nudged by a slow noise (`jitter`), so that no boundary follows a contour of the grid
// or a parallel of latitude. Temperature then takes the point's own height (CLIMATE.lapse, src/data/geo.js), so
// mountains carry the colder families up their slopes.
//   tropical  warmer than `above` °C, blended over ± `span`
//   boreal    colder than `below` °C, blended over ± `span`
//   arid      drier than `below` (aridity), blended over ± `span`; cold dry ground counts as boreal (tundra steppe)
//   coast     within `km` of the sea the air is moister: aridity × (1 + `wet` × nearness)
export const CLIMATE = {
    warp: { amp: 70, wavelength: 520, octaves: 3 },
    jitter: { temperature: 1.6, aridity: 0.22, wavelength: 140, octaves: 3 },
    tropical: { above: 20, span: 2.2 },
    boreal: { below: 3, span: 2.4 },
    arid: { below: 0.3, span: 0.1 },
    coast: { km: 60, wet: 0.25 },
};

// What grows and lies on the ground, on top of the families:
//   treeline   colder than this (°C) no trees grow (tundra and alpine meadow), blended over ± span
//   snow       colder than this the ground is snow (and steep ground still shows rock through it), over ± span
//   rock       slopes (dh/dm) from `from` to `full` are bare rock; above the treeline rock shows from `alpine` less
//   beach      below `top` m above the sea, flatter than `slope`, the shore is sand (shingle where it is boreal)
//   cover      the share of the ground under forest, by family, rising with aridity from a[0] to a[1]: [low, high]
//   patches    the forest's mosaic: a noise of this wavelength (m) and octaves, its edge blended over `edge`
//   variation  the colours wander with a slower noise (wavelength m), by ± `amount` of their brightness
export const GROUND = {
    treeline: { below: -2, span: 2 },
    snow: { below: -6, span: 2 },
    rock: { from: 0.5, full: 0.9, alpine: 0.25 },
    beach: { top: 3.2, slope: 0.12 },
    cover: {
        tropical: { a: [0.35, 1.1], cover: [0.12, 0.92] },
        temperate: { a: [0.45, 1.05], cover: [0.08, 0.7] },
        boreal: { a: [0.3, 0.8], cover: [0.15, 0.85] },
        arid: { a: [0.1, 0.3], cover: [0, 0.04] },
    },
    patches: { wavelength: 1800, octaves: 4, edge: 0.14 },
    variation: { wavelength: 700, octaves: 3, amount: 0.16 },
};

// The ground's colours seen from the air (sRGB), blended by the weights: each family's open ground (`open`, and
// `dry` as it gets drier) and its forest canopy, then tundra, rock, snow and beaches over them. The near ground adds
// the detail textures (LAYERS) on top of these, which average to 1, so near and far agree. Matched to the mean albedo
// of the ground textures (× their occlusion) as the islands draw them, so the generated land is as bright as theirs.
export const PALETTE = {
    tropical: { open: "#46541f", dry: "#7a7444", forest: "#263f1e" },
    temperate: { open: "#4f622c", dry: "#807a4c", forest: "#31492a" },
    boreal: { open: "#575d36", dry: "#6d6a52", forest: "#22332a" },
    arid: { open: "#a68660", dry: "#bc8e5e", forest: "#5c5a36" },
    tundra: "#6e6a50", rock: "#7f776d", aridRock: "#8e5f44", snow: "#cbd2db", beach: "#c9bb9a", shingle: "#7d776c",
};

// The detail textures the near ground is drawn with: eight tileable sets in assets/env/textures, packed into two
// pictures (art/scripts/env_ground_detail.py) as each set's brightness about its mean (so they multiply the colours
// above without changing them from afar). `repeat`: lattice cells (about 15.6 m) one repeat covers is 1 / repeat.
export const LAYERS = ["tropical_grass", "meadow_grass", "forest_floor", "needle_moss", "dry_earth", "desert_sand", "granite_rock", "snow"];
export const DETAIL = { repeat: 4, far: 7, strength: 0.9 };

// ---------- plants and rocks ----------
// Every kind the streamed ground can carry, by index (the tiles store the index): the model (assets/env/<folder>/
// <model>.glb, "env.<model>" in assets/manifest.json), what it is ("tree", "shrub", "cactus", "rock"), its size range
// (a scale on the model), how much of a rock is buried, and the shape and colour drawn while the models load or if
// they fail ("cone", "round", "column", "rock"). imp / impFlat (optional): the impostors' colour gains, as in
// src/data/scenery.js PLANTS (the islands' own plants use theirs). The kinds after the rocks ("under") are the
// undergrowth (UNDER below): bushes, saplings, fallen logs, stumps and stones, drawn as models near the camera and
// not at all beyond the tier's `under` distance (no impostors: they are a few pixels there).
export const KINDS = [
    { model: "tree_rainforest", kind: "tree", scale: [0.6, 1.1], small: true, fallback: "round", colour: "#2f4a24" },
    { model: "tree_broadleaf", kind: "tree", scale: [0.6, 1.2], small: true, fallback: "round", colour: "#3c5a2a" },
    { model: "palm_c", kind: "tree", scale: [0.8, 1.1], fallback: "round", colour: "#4d6a2e" },
    { model: "shrub_round", kind: "shrub", scale: [0.8, 1.3], fallback: "round", colour: "#4a6230" },
    { model: "tree_oak", kind: "tree", scale: [0.6, 1.25], small: true, fallback: "round", colour: "#3d5a2a", imp: [0.67, 0.73, 0.79], impFlat: [0.34, 0.48, 0.43] },
    { model: "tree_pine", kind: "tree", scale: [0.6, 1.2], small: true, fallback: "cone", colour: "#2c4228", imp: [0.62, 0.66, 0.68], impFlat: [0.42, 0.5, 0.52] },
    { model: "shrub_hedge", kind: "shrub", scale: [0.8, 1.3], fallback: "round", colour: "#465f2e", imp: [0.45, 0.57, 0.5], impFlat: [0.25, 0.41, 0.36] },
    { model: "tree_spruce", kind: "tree", scale: [0.5, 1.25], small: true, fallback: "cone", colour: "#243a2a", imp: [0.64, 0.82, 0.7], impFlat: [0.19, 0.36, 0.34] },
    { model: "tree_birch", kind: "tree", scale: [0.6, 1.2], small: true, fallback: "round", colour: "#6d8a3c", imp: [0.5, 0.61, 0.39], impFlat: [0.28, 0.43, 0.25] },
    { model: "tree_acacia", kind: "tree", scale: [0.6, 1.2], small: true, fallback: "round", colour: "#6b7a3a", imp: [0.53, 0.59, 0.51], impFlat: [0.49, 0.56, 0.51] },
    { model: "cactus_saguaro", kind: "cactus", scale: [0.7, 1.2], fallback: "column", colour: "#5c7a46", imp: [0.81, 0.87, 0.75], impFlat: [0.04, 0.13, 0.09] },
    { model: "shrub_dry", kind: "shrub", scale: [0.7, 1.3], fallback: "round", colour: "#8a8456", imp: [0.66, 0.71, 0.53], impFlat: [0.47, 0.54, 0.39] },
    { model: "boulder_granite_b", kind: "rock", scale: [0.6, 1.6], sink: 0.2, fallback: "rock", colour: "#8a857c" },
    { model: "rock_sandstone", kind: "rock", scale: [0.6, 1.5], sink: 0.15, fallback: "rock", colour: "#a8744e" },
    { model: "boulder_granite_a", kind: "rock", scale: [0.6, 1.4], sink: 0.2, fallback: "rock", colour: "#7f7a72" },
    // the undergrowth (assets/env/vegetation/, art/scripts/env_flora.py)
    { model: "bush_berry", kind: "under", scale: [0.65, 1.1], fallback: "round", colour: "#3f5226" },
    { model: "bush_rose", kind: "under", scale: [0.6, 1.05], fallback: "round", colour: "#56603a" },
    { model: "bush_juniper", kind: "under", scale: [0.6, 1.1], fallback: "cone", colour: "#3d5446" },
    { model: "sapling_birch", kind: "under", scale: [0.55, 1.1], fallback: "round", colour: "#5f7f34" },
    { model: "sapling_spruce", kind: "under", scale: [0.55, 1.2], fallback: "cone", colour: "#2c3e28" },
    { model: "log_fallen", kind: "under", scale: [0.8, 1.2], sink: 0.08, fallback: "rock", colour: "#5a4d3a" },
    { model: "stump", kind: "under", scale: [0.8, 1.3], sink: 0.05, fallback: "rock", colour: "#54493a" },
    { model: "stones_scatter", kind: "under", scale: [0.8, 1.6], sink: 0.1, fallback: "rock", colour: "#77736a" },
    // the trees that differ in outline and size (assets/env/trees/). small: more of them small than large; top: the height (m,
    // at scale 1) of one tall enough to matter to an approach (settlements.js STRIP.approachTall)
    { model: "tree_umbrella", kind: "tree", scale: [0.6, 1.1], small: true, top: 27.1, fallback: "round", colour: "#35562a" },
    { model: "tree_pole", kind: "tree", scale: [0.6, 1.2], small: true, top: 25, fallback: "round", colour: "#3f5f35" },
    { model: "tree_vines", kind: "tree", scale: [0.6, 1.02], small: true, top: 30, fallback: "round", colour: "#33522a" },
    { model: "tree_forked", kind: "tree", scale: [0.65, 1.2], small: true, top: 20.9, fallback: "round", colour: "#4a6a2c" },
    { model: "tree_tiered", kind: "tree", scale: [0.6, 1.2], small: true, top: 21.6, fallback: "round", colour: "#2f4c26" },
    { model: "tree_spreading", kind: "tree", scale: [0.65, 1.1], small: true, fallback: "round", colour: "#3c5a2a" },
    { model: "tree_leaning", kind: "tree", scale: [0.7, 1.15], small: true, fallback: "round", colour: "#456a34" },
    { model: "tree_fig", kind: "tree", scale: [0.6, 1.15], small: true, top: 21.8, fallback: "round", colour: "#2c4a26" },
    { model: "tree_giant", kind: "tree", scale: [0.75, 0.95], small: true, top: 44.8, fallback: "round", colour: "#365a2c" },
    { model: "tree_young_a", kind: "tree", scale: [0.6, 1.3], small: true, fallback: "round", colour: "#4d7034" },
    { model: "tree_young_b", kind: "tree", scale: [0.6, 1.3], small: true, fallback: "round", colour: "#4d7034" },
    { model: "tree_fern", kind: "tree", scale: [0.6, 1.2], small: true, fallback: "round", colour: "#4a7030" },
    { model: "tree_dead", kind: "tree", scale: [0.6, 1.05], small: true, fallback: "column", colour: "#8a8378" },
    { model: "tree_oak_old", kind: "tree", scale: [0.7, 1.2], small: true, fallback: "round", colour: "#3d5a2a", imp: [0.83, 0.86, 0.75], impFlat: [0.35, 0.49, 0.34] },
    { model: "tree_oak_tall", kind: "tree", scale: [0.6, 1.1], small: true, top: 25.8, fallback: "round", colour: "#466030", imp: [0.75, 0.78, 0.73], impFlat: [0.25, 0.37, 0.26] },
    { model: "tree_spruce_tall", kind: "tree", scale: [0.6, 1.04], small: true, top: 32.2, fallback: "cone", colour: "#243a2a", imp: [0.87, 0.83, 0.81], impFlat: [0.17, 0.27, 0.3] },
    { model: "tree_spruce_broken", kind: "tree", scale: [0.7, 1.2], small: true, fallback: "cone", colour: "#2a3f2c", imp: [0.6, 0.64, 0.73], impFlat: [0.16, 0.26, 0.31] },
    { model: "tree_pine_flat", kind: "tree", scale: [0.7, 1.2], small: true, fallback: "round", colour: "#2f4a2c", imp: [0.82, 0.85, 0.81], impFlat: [0.26, 0.42, 0.37] },
    { model: "tree_pine_mast", kind: "tree", scale: [0.6, 1.08], small: true, top: 29.8, fallback: "round", colour: "#2f4a2c", imp: [0.73, 0.78, 0.75], impFlat: [0.19, 0.33, 0.28] },
    { model: "tree_birch_clump", kind: "tree", scale: [0.7, 1.2], small: true, fallback: "round", colour: "#6d8a3c", imp: [0.59, 0.67, 0.55], impFlat: [0.31, 0.43, 0.29] },
    { model: "tree_birch_weeping", kind: "tree", scale: [0.6, 1.1], small: true, fallback: "round", colour: "#6d8a3c", imp: [0.81, 0.86, 0.67], impFlat: [0.37, 0.49, 0.34] },
    { model: "tree_acacia_low", kind: "tree", scale: [0.7, 1.3], small: true, fallback: "round", colour: "#6b7a3a", imp: [0.56, 0.64, 0.6], impFlat: [0.32, 0.43, 0.37] },
    { model: "tree_acacia_tall", kind: "tree", scale: [0.65, 1.15], small: true, fallback: "round", colour: "#6b7a3a", imp: [0.93, 0.96, 0.94], impFlat: [0.37, 0.48, 0.37] },
];

// Where they stand. The ground is cut into the height lattice's cells (about 15.6 m): each cell has one spot, its
// place and its draw from a hash of the cell, so a spot is the same spot whichever tile draws it. A spot keeps a plant
// with the chance `forest` under the forest's canopy, `open` on open ground (× the family's weight there, × the
// tier's density), and the kind by the weights in `plants` and `openPlants`; rocks with the chance `rocks` (more on
// steep ground: × (1 + `steep` × slope)), the kinds in `rockKinds`. A tile of level L keeps a spot only if its draw is
// also under share[lattice − cells − L]: the finest tiles all of them, coarser ones a share, always a subset of what
// their children keep, so trees never jump when a tile splits; tiles coarser than `level` have none.
// Under the canopy a family with `stands` grows in stands: patches some `stand.cell` lattice cells across, each with a few
// kinds of its own (by the weights in its entry of `stands`), running into the next one over `stand.blend` cells.
// Nothing stands below `above` m, on slopes over `slope`, on snow or beaches.
export const PLANTS = {
    level: 11, above: 2, slope: 0.6, share: [1, 0.35, 0.12], stand: { cell: 15, blend: 5 },
    tropical: { forest: 0.5, open: 0.05, stands: [
            { tree_umbrella: 2, tree_broadleaf: 2.5, tree_pole: 2, tree_vines: 1, tree_young_a: 1.6, shrub_round: 0.6, tree_giant: 0.05 },
            { tree_rainforest: 3, tree_vines: 2, tree_forked: 2, tree_tiered: 0.6, tree_young_b: 1.5, tree_fern: 0.8, tree_dead: 0.12, tree_giant: 0.05 },
            { tree_broadleaf: 3, tree_spreading: 1.2, tree_leaning: 2, tree_fig: 0.8, tree_young_a: 1.2, shrub_round: 0.8, tree_fern: 0.5 },
        ], openPlants: { tree_acacia: 0.8, shrub_round: 1, tree_broadleaf: 0.3, tree_spreading: 0.3, tree_young_b: 0.4, palm_c: 0.5 },
        coastPlants: { palm_c: 1 }, rocks: 0.006, steep: 3, rockKinds: { boulder_granite_a: 1 } },
    temperate: { forest: 0.45, open: 0.045, stands: [
            { tree_oak: 3, tree_oak_old: 0.6, tree_oak_tall: 0.8, tree_young_b: 0.6, shrub_hedge: 0.7 },
            { tree_oak_tall: 3, tree_oak: 1.2, tree_birch_clump: 0.6, shrub_hedge: 0.6 },
            { tree_pine: 1.6, tree_pine_mast: 1.6, tree_pine_flat: 0.6, tree_oak: 0.5, shrub_hedge: 0.4 },
        ], openPlants: { shrub_hedge: 2, tree_oak: 0.5, tree_oak_old: 0.4, tree_pine_flat: 0.2 },
        rocks: 0.006, steep: 3, rockKinds: { boulder_granite_a: 1, boulder_granite_b: 1 } },
    boreal: { forest: 0.5, open: 0.05, stands: [
            { tree_spruce: 4, tree_spruce_tall: 1.4, tree_spruce_broken: 0.3, tree_birch: 0.5 },
            { tree_birch: 2, tree_birch_clump: 1.1, tree_birch_weeping: 1, tree_spruce: 1.2 },
            { tree_pine: 1.6, tree_pine_mast: 2, tree_pine_flat: 0.4, tree_spruce: 1.2, tree_birch: 0.4 },
        ], openPlants: { tree_birch: 0.6, tree_birch_clump: 0.4, tree_birch_weeping: 0.2, tree_spruce: 0.6, shrub_hedge: 0.3 },
        rocks: 0.012, steep: 3, rockKinds: { boulder_granite_b: 2, boulder_granite_a: 1 } },
    arid: { forest: 0.12, open: 0.06, plants: { tree_acacia: 1, tree_acacia_low: 1.2, tree_acacia_tall: 0.6 }, openPlants: { shrub_dry: 3, cactus_saguaro: 1.2, tree_acacia: 0.15, tree_acacia_low: 0.25 },
        rocks: 0.012, steep: 4, rockKinds: { rock_sandstone: 2, boulder_granite_a: 0.4 } },
    // tundra and alpine meadow: low shrubs and boulders only
    tundra: { open: 0.02, openPlants: { shrub_hedge: 1 }, rocks: 0.015, rockKinds: { boulder_granite_b: 1, boulder_granite_a: 1 } },
};

// The undergrowth between the trees and along the forests' edges: each lattice cell has `spots` more spots, apart
// from the plants' (their own hashes, kept by the same share on coarser tiles, the same rules for height, slope,
// snow, beaches and strips). A spot keeps something with the chance `forest` under the canopy, `open` in the open,
// and `edge` × 4 f (1 − f) where the forest's share f is between (its edge: the share blends over a hundred metres
// or so), each × the family's weight and the tier's density, and × a noise `clump` m across (from 0.15 in its gaps
// to 1.85 in its thickets); the kind from `edgePlants` at the edge, `plants` under the trees, `openPlants` in the
// open. Visual only: nothing reads them but the drawing.
export const UNDER = {
    spots: 2, clump: 45,
    tropical: { forest: 0.1, edge: 0.25, open: 0.01, plants: { log_fallen: 1, stump: 0.6 }, edgePlants: { bush_berry: 1, stump: 0.4 }, openPlants: { stones_scatter: 1 } },
    temperate: { forest: 0.2, edge: 0.55, open: 0.01, plants: { bush_berry: 2, sapling_birch: 0.8, log_fallen: 1.6, stump: 1.2, stones_scatter: 0.5, bush_rose: 0.4 },
        edgePlants: { bush_rose: 2.4, bush_berry: 2, sapling_birch: 1.6, stump: 0.4, log_fallen: 0.4 }, openPlants: { bush_rose: 1, stones_scatter: 1.2 } },
    boreal: { forest: 0.22, edge: 0.55, open: 0.015, plants: { sapling_spruce: 2, bush_juniper: 1, log_fallen: 2, stump: 1.2, stones_scatter: 1 },
        edgePlants: { sapling_birch: 2, sapling_spruce: 1.5, bush_juniper: 1.5, stump: 0.4 }, openPlants: { bush_juniper: 1.2, stones_scatter: 1.5, sapling_birch: 0.4 } },
    arid: { forest: 0.05, edge: 0.1, open: 0.015, plants: { log_fallen: 1 }, edgePlants: { stones_scatter: 1 }, openPlants: { stones_scatter: 2, log_fallen: 0.3 } },
    tundra: { open: 0.04, openPlants: { stones_scatter: 2, bush_juniper: 1 } },
};

// What each graphics setting draws of them (metres): the full model (LOD0, shadows on High) within `lod0`, the
// decimated one (LOD1) to `mesh`, impostors beyond to the terrain tier's propsFar; rocks are models to `rocks`, the
// undergrowth to `under` (and nothing beyond).
// shadows: whether the near models cast them. detailFar: whether the ground's detail textures add a second, larger
// scale.
export const TIERS = {
    high: { lod0: 70, mesh: 260, rocks: 700, under: 230, shadows: true, detailFar: true },
    balanced: { lod0: 30, mesh: 130, rocks: 350, under: 90, shadows: false, detailFar: false },
};

// The weather each family leans to (a hook for later rounds, read by nothing heavy yet): how much likelier showers
// and haze are than the forecast's own table, and how gusty (× the profile's gust).
export const WEATHER = {
    tropical: { showers: 1.4, haze: 1.1, gust: 1 },
    temperate: { showers: 1.1, haze: 1, gust: 1.05 },
    boreal: { showers: 1, haze: 0.8, gust: 1.1 },
    arid: { showers: 0.2, haze: 1.4, gust: 1.25 },
};
