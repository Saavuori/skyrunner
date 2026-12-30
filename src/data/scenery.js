// ---------- content: the scenery made in Blender (assets/env/), and where it goes ----------
// Plain data, no logic. world/ground.js splats the ground textures by these rules, world/scatter.js places the plants,
// rocks, airfield buildings, villages, boats and landmarks, world/flora.js and world/props.js draw them. Every file
// is in assets/manifest.json as "env.<name>" (models), "env.tex.<set>_<map>" (ground textures), "env.imp.<plant>"
// (tree impostors), and "env.impostors"; each loads when an island first needs it, and until it
// has (or if it fails) the procedural scenery stays.
// Placement is seeded per island from its own hashed seeds, so nothing here moves an island, a strip or a wind;
// changing a number here changes where the scenery stands, so bump VERSION.
// Version 5: the islands' undergrowth (UNDERGROWTH).
// Version 6: the trees that differ in outline and size (art/scripts/env_trees.py), and the stands they grow in (STANDS).
export const VERSION = 6;

// Every model in assets/env/, by folder: each is "env.<name>" in assets/manifest.json (the tests check both ways)
export const MODELS = {
    // the islands' plants, then the flora set (ground cover, bushes, saplings, deadwood, stones: art/scripts/env_flora.py),
    // the ground cover's (src/data/groundcover.js KINDS) and the streamed ground's undergrowth (src/data/biomes.js KINDS, UNDER)
    vegetation: ["palm_a", "palm_b", "palm_c", "palm_d", "tree_rainforest", "tree_broadleaf", "tree_flowering", "shrub_round", "shrub_flowering", "mangrove",
        "grass_meadow", "grass_tall", "grass_dry", "reeds_cattail", "flower_lupin", "flower_daisy", "flower_poppy", "flower_buttercup", "flower_fireweed",
        "flower_heather", "clover_patch", "fern_moss", "bush_berry", "bush_rose", "bush_juniper", "sapling_birch", "sapling_spruce", "log_fallen", "stump",
        "stones_scatter"],
    // trees that differ in outline and size (art/scripts/env_trees.py): the tropical ones, then the colder and drier lands'
    trees: ["tree_giant", "tree_umbrella", "tree_pole", "tree_spreading", "tree_forked", "tree_leaning", "tree_fig", "tree_vines", "tree_stilt", "tree_fern", "tree_tiered", "tree_young_a", "tree_young_b", "tree_dead",
        "tree_oak_old", "tree_oak_tall", "tree_spruce_tall", "tree_spruce_broken", "tree_pine_flat", "tree_pine_mast", "tree_birch_clump", "tree_birch_weeping", "tree_acacia_low", "tree_acacia_tall"],
    rocks: ["boulder_granite_a", "boulder_granite_b", "boulder_basalt", "outcrop_basalt", "outcrop_granite", "cliff_chunk_a", "cliff_chunk_b", "cliff_chunk_c"],
    airfield: ["hangar", "terminal", "control_tower", "fuel_tank", "windsock", "papi", "runway_edge_light"],
    village: ["house_stilt", "house_tin_cottage", "house_tin_cottage_b", "house_concrete_a", "house_concrete_b", "chapel", "shop", "jetty", "lighthouse", "canoe_outrigger", "net_rack", "drums_cluster", "house_log_cabin", "house_adobe"],
    boats: ["fishing_boat", "sailing_yacht", "ferry", "cargo_coaster"],
    landmarks: ["shipwreck", "aircraft_wreck", "bunker", "waterfall", "stone_ruin"],
    // the generated world's plants and rocks by biome (src/data/biomes.js KINDS; drawn by world/biomeflora.js)
    biome: ["tree_oak", "tree_pine", "tree_spruce", "tree_birch", "shrub_hedge", "tree_acacia", "cactus_saguaro", "shrub_dry", "rock_sandstone"],
};

// What each graphics setting draws (distances in metres):
//   lod0: plants nearer than this are the full model (and cast shadows); mesh: the decimated model out to this, the
//   impostor beyond; far: no impostors beyond this; density: share of the plants placed (Balanced draws fewer);
//   whole: plants with no LOD1 (the palms) are the full model out to this, the impostor beyond;
//   shadows: whether the near plants cast shadows; impostorNormals: the impostors lit by their normal pictures (else
//   by one normal leaning up: Balanced doesn't fetch them);
//   rocks and props: full model within lod0, the decimated one to far, nothing beyond; props.atlas: the size of the
//   texture-array atlas the props' baked maps share (world/props.js), or none: a batch per model with its own maps;
//   props.animate: how near a prop's moving part (a windsock's sock) is moved each frame;
//   houses: the same for the generated settlements' houses (world/fields.js), many to a place, so nearer;
//   ground: texture size in the splat arrays, normal maps, the second (7.3× larger) scale that breaks up the repeat
export const TIERS = {
    high: { lod0: 95, mesh: 330, whole: 200, far: 8000, density: 1, shadows: true, impostorNormals: true, rocks: { lod0: 150, far: 2200 }, props: { lod0: 230, far: 6500, animate: 1500 }, houses: { lod0: 200, far: 4000 }, ground: { size: 1024, normals: true, twoScale: true } },
    balanced: { lod0: 40, mesh: 150, whole: 110, far: 5000, density: 0.55, shadows: false, impostorNormals: false, rocks: { lod0: 90, far: 1300 }, props: { lod0: 160, far: 4500, atlas: 512, animate: 700 }, houses: { lod0: 120, far: 1600 }, ground: { size: 512, normals: false, twoScale: false } },
};

// ---------- ground ----------
// The tileable sets in assets/env/textures and the metres one repeat covers (assets/env/README.md)
export const GROUND_SETS = { beach_sand: 4, wet_sand: 4, tropical_grass: 3, forest_floor: 4, mossy_rock: 4, granite_rock: 6, volcanic_rock: 4, gravel: 2, packed_dirt: 4, coral_rubble: 3, asphalt: 4, concrete_apron: 5,
    // the generated world's biomes (src/data/biomes.js LAYERS: their detail textures are made from these)
    meadow_grass: 3, needle_moss: 4, dry_earth: 4, desert_sand: 4, snow: 4 };
// The ground shader blends six slots; each island type says which set fills each slot, and may tint it (sRGB, a
// multiplier: dark for black volcanic sand). sand: beaches; wet: the waterline and the shallows; grass: open land;
// forest: under the trees and in the wet hollows; rock: steep slopes and high ground; dirt: paths, the strip's
// surroundings and dry patches.
export const SLOTS = ["sand", "wet", "grass", "forest", "rock", "dirt"];
export const GROUND = {
    tropical: { sand: "beach_sand", wet: "wet_sand", grass: "tropical_grass", forest: "forest_floor", rock: "mossy_rock", dirt: "packed_dirt" },
    volcanic: { sand: "volcanic_rock", wet: "wet_sand", grass: "tropical_grass", forest: "forest_floor", rock: "volcanic_rock", dirt: "packed_dirt", tint: { sand: "#8c8884", wet: "#6f6b66" } },
    rocky: { sand: "beach_sand", wet: "wet_sand", grass: "tropical_grass", forest: "forest_floor", rock: "granite_rock", dirt: "gravel", tint: { grass: "#e6dcc0", rock: "#b4afa6" } },
    atoll: { sand: "beach_sand", wet: "coral_rubble", grass: "tropical_grass", forest: "forest_floor", rock: "coral_rubble", dirt: "packed_dirt", tint: { sand: "#fff6e6" } },
};
// how steep (degrees) turns to rock; how high (m) bare rock takes over the summits (cones: the volcanoes); where the
// beach and the wet sand end; and from what height the hills are wooded whatever the moisture
export const GROUND_RULES = { rockFrom: 36, rockFull: 50, rockHigh: [110, 190], coneHigh: [18, 45], beachTop: 2.4, wetTop: 0.5, woodedFrom: [18, 70] };
// the strips' own surfaces when the sets are in: the set, and how many metres one repeat covers
export const STRIP_SETS = { paved: "asphalt", apron: "concrete_apron", gravel: "gravel", dirt: "packed_dirt", grass: "meadow_grass" };
// How the unpaved strips look (world/airfield.js): the surface's picture (STRIP_SETS) is scaled to average out to
// white and coloured per vertex. tone (sRGB): the surface's own colour; on the generated land the colour of the ground
// round the strip is mixed in (ground: 0 none, 1 all), made lighter (light) and greener (green: mown grass reads
// brighter and fresher than the field round it); blue scales the blue alone (a strip, lit as a plain surface, reads a
// little bluer than the terrain's shading of the same colour). stripes: the mowing stripes' contrast (±, blended
// across each stripe) and width (m). The home islands' grass strips use tone alone; their gravel and dirt are left as
// they were.
export const STRIP_LOOK = {
    grass: { tone: "#3a4a1f", ground: 1, light: 1.1, green: 1.04, blue: 0.7, stripes: 0.08, stripeW: 6 },
    gravel: { tone: "#8f897e", ground: 0.5, light: 1.0, green: 1, blue: 0.9, stripes: 0, stripeW: 6 },
    dirt: { tone: "#8c6e52", ground: 0.7, light: 1.0, green: 1, blue: 0.9, stripes: 0, stripeW: 6 },
};

// ---------- plants ----------
// Each plant: its kind and its height (m, at scale 1: what an approach must clear). The models are
// assets/env/vegetation/<name>.glb, the impostors assets/env/impostors/<name>_impostor.webp.
// top: the plant's height (m) at scale 1, as assets/env/README.md gives it, and never under the model's own top
//   (palm_c: 18 m in the README, 18.3 m measured); the approaches keep clear of it.
// lod1: false for plants whose decimated model is not drawn: the full model to the tier's `whole` distance, the
//   impostor beyond. The palms: their new LOD1s (step 4c) keep the fronds' area, but drawn 150–330 m off the thin
//   fronds still break up into a few pixels and the palms look bare (tests/shots.js 28-forest-low).
// imp: the impostor's colour gain (linear R, G, B). The impostor pictures are the plants' plain albedo (no occlusion),
//   brighter than the model lit in the game, whose leaves shade each other; these bring each one to its model's mean
//   colour at the switch distance on High (measured with __sky.plantMatch(); the tests hold them to it).
// impFlat: the same where the impostors aren't lit by their normal pictures (Balanced), but by a crown half round and leaning up,
//   which lights them more evenly (measured the same way on Balanced).
// flower: now and then one stands in flower (BLOOM: what share of them; `share` above is 0 to 1). Not the whole crown: some
//   `cover` of its leaves are blossom, in clumps and more of them on top, the rest stay green between them. The colours are
//   the blossom's, as what a leaf's brightness is multiplied by (soft ones: the light and the shade of the leaves stay in
//   them). farCover: the same on a far picture, where small clumps and the green between them would blur into brown;
//   farDim: how bright its leaves are then, to keep the far tree as bright as the near one (the tests measure it).
//   Red is over 3 in each, which is how a flower's colour is told from a leaf's tint.
export const PLANTS = {
    palm_a: { kind: "palm", lod1: false, top: 13, imp: [0.63, 0.65, 0.58], impFlat: [0.37, 0.53, 0.31] }, palm_b: { kind: "palm", lod1: false, top: 16, imp: [0.69, 0.63, 0.62], impFlat: [0.4, 0.5, 0.35] },
    palm_c: { kind: "palm", lod1: false, top: 18.5, imp: [0.7, 0.7, 0.71], impFlat: [0.34, 0.51, 0.3] }, palm_d: { kind: "palm", lod1: false, top: 21, imp: [0.6, 0.62, 0.57], impFlat: [0.15, 0.33, 0.14] },
    tree_rainforest: { kind: "tree", top: 25, imp: [0.55, 0.77, 0.43], impFlat: [0.1, 0.3, 0.1] }, tree_broadleaf: { kind: "tree", top: 14, imp: [0.71, 0.77, 0.87], impFlat: [0.45, 0.61, 0.56] },
    tree_flowering: { kind: "tree", top: 13.5, imp: [0.58, 0.52, 0.36], impFlat: [0.47, 0.41, 0.24] },
    shrub_round: { kind: "shrub", top: 2.9, imp: [0.58, 0.68, 0.54], impFlat: [0.34, 0.5, 0.42] }, shrub_flowering: { kind: "shrub", top: 2.7, imp: [0.51, 0.43, 0.2], impFlat: [0.47, 0.41, 0.19] },
    mangrove: { kind: "mangrove", top: 7, imp: [1.15, 1.02, 1.09], impFlat: [0.37, 0.53, 0.37] },
    // (added at the end: a plant's number is its place in this list)
    tree_giant: { kind: "tree", top: 44.8, imp: [1, 1, 1], impFlat: [0.15, 0.28, 0.19] },
    tree_umbrella: { kind: "tree", top: 27.3, flower: "pink", imp: [0.76, 0.83, 0.72], impFlat: [0.18, 0.31, 0.17] },
    tree_pole: { kind: "tree", top: 25.3, imp: [1.08, 0.93, 0.9], impFlat: [0.23, 0.37, 0.26] },
    tree_spreading: { kind: "tree", top: 12.9, imp: [0.83, 0.93, 0.87], impFlat: [0.26, 0.47, 0.27] },
    tree_forked: { kind: "tree", top: 21.1, flower: "yellow", imp: [0.71, 0.76, 0.6], impFlat: [0.22, 0.37, 0.21] },
    tree_leaning: { kind: "tree", top: 16.6, flower: "white", imp: [0.45, 0.56, 0.55], impFlat: [0.12, 0.26, 0.16] },
    tree_fig: { kind: "tree", top: 22, imp: [0.81, 0.78, 0.81], impFlat: [0.13, 0.25, 0.19] },
    tree_vines: { kind: "tree", top: 30.1, imp: [1.21, 1.13, 1.36], impFlat: [0.17, 0.35, 0.2] },
    tree_stilt: { kind: "tree", top: 12.5, imp: [0.7, 0.74, 0.75], impFlat: [0.18, 0.29, 0.18] },
    tree_fern: { kind: "tree", top: 6.7, imp: [0.82, 0.85, 0.66], impFlat: [0.36, 0.54, 0.4] },
    tree_tiered: { kind: "tree", top: 21.6, imp: [0.61, 0.74, 0.59], impFlat: [0.15, 0.34, 0.19] },
    tree_young_a: { kind: "tree", top: 10.6, imp: [0.83, 0.89, 0.63], impFlat: [0.29, 0.46, 0.26] },
    tree_young_b: { kind: "tree", top: 5.9, imp: [1.09, 1.06, 0.97], impFlat: [0.47, 0.65, 0.39] },
    tree_dead: { kind: "tree", top: 19.5, imp: [1.69, 1.48, 1.34], impFlat: [0.24, 0.3, 0.34] },
};
export const BLOOM = { share: 0.01, cover: 0.55, farCover: 0.75, farDim: 0.72, colours: { yellow: [5.2, 3.3, 0.5], white: [4.4, 4.2, 3.6], pink: [5.0, 1.8, 2.7] } };
// The stands of the authored islands' forests (world/epicgen.js): a forest is not one even mix, but stands of a few kinds
// each, some `cell` m wide, that share a kind or two with their neighbours and run into them over `blend` m. The scatter's
// squares are taken four by four, and in each four one grows a wide crown of the canopy (wide), so that crowns touch
// everywhere with few trees; one a narrower tree (beside); the third one of those too, by the chance `third`; the rest is
// what fills in below (under). A stand: those kinds and their shares, and the heights above the sea (m) it grows at.
// size: each kind's smallest and largest scale (wide ones evenly between, the others mostly nearer the smallest). Shares that
// end at the number given: under; edge, where the wood is thinner than `thin` (its border and its clearings: young trees,
// ferns, dead trunks). hue: how much of a tree's shade of green is its stand's, not its own.
// giants: one to a square of `cell` m at the most, so never two close together; `chance` times the island's own share
// (src/data/epic.js woods.giants) of those squares has one.
export const STANDS = {
    cell: 240, blend: 70, thin: 0.6, third: 0.5, hue: 0.75, shades: [0.08, 0.7],
    broad: { plant: "tree_spreading", chance: 0.067, scale: [2, 2.4] }, spare: { within: 8, top: 22 },
    giants: { cell: 125, chance: 6, plant: "tree_giant", scale: [0.9, 1.07] },
    list: [
        { id: "umbrellas", wide: { tree_umbrella: 4, tree_rainforest: 1 }, beside: { tree_broadleaf: 4, tree_forked: 2, tree_pole: 1 }, h: [0, 420] },
        { id: "figs", wide: { tree_fig: 3, tree_rainforest: 1 }, beside: { tree_forked: 3, tree_broadleaf: 3, tree_leaning: 1 }, h: [0, 300] },
        { id: "vines", wide: { tree_rainforest: 4, tree_umbrella: 1 }, beside: { tree_vines: 3, tree_pole: 2, tree_broadleaf: 2 }, h: [0, 500] },
        { id: "storeys", wide: { tree_rainforest: 2, tree_umbrella: 2 }, beside: { tree_tiered: 4, tree_broadleaf: 2 }, h: [60, 2000] },
        { id: "low and wide", wide: { tree_spreading: 3, tree_fig: 1 }, beside: { tree_broadleaf: 3, tree_stilt: 3, tree_leaning: 2 }, h: [0, 140] },
        { id: "old forest", wide: { tree_rainforest: 3, tree_fig: 2 }, beside: { tree_forked: 2, tree_vines: 2, tree_broadleaf: 2 }, h: [0, 2000] },
    ],
    under: { tree_young_a: 0.3, tree_young_b: 0.5, tree_fern: 0.68, tree_dead: 0.685, tree_flowering: 0.7, shrub_round: 0.985, shrub_flowering: 1 },
    edge: { tree_flowering: 0.012, tree_young_a: 0.25, tree_young_b: 0.45, tree_fern: 0.62, tree_dead: 0.65, tree_leaning: 0.72, shrub_round: 0.98, shrub_flowering: 1 },
    size: { tree_rainforest: [1.2, 1.55], tree_umbrella: [1.08, 1.4], tree_fig: [1.3, 1.7], tree_spreading: [1.45, 1.95],
        tree_broadleaf: [0.95, 1.8], tree_pole: [0.8, 1.25], tree_forked: [0.9, 1.5], tree_leaning: [0.85, 1.4], tree_vines: [0.75, 1.15], tree_stilt: [0.85, 1.5], tree_tiered: [0.85, 1.45],
        tree_flowering: [0.8, 1.4], tree_fern: [0.6, 1.25], tree_young_a: [0.7, 1.7], tree_young_b: [0.7, 1.7], tree_dead: [0.55, 1.15], shrub_round: [1.3, 3], shrub_flowering: [1.3, 2.6] },
    // on the open plains, a tree by itself: shares that end at the number given (then a palm)
    lone: { tree_broadleaf: 0.3, tree_spreading: 0.58, tree_umbrella: 0.76, tree_forked: 0.88 },
};
// Where plants grow. Each rule scatters its plants (weights) at `per1000` per 1000 m² where all its conditions hold:
//   h: height above the sea (m); shore: distance inland from the waterline (m); slope: steepest ground (degrees), and
//   slopeMin the gentlest; wet: the moisture field (0 dry … 1 wet; the forests follow it); clump: how much the density
//   follows a patchy noise (0 even … 1 in clumps); scale: size range; lean: degrees to lean towards the sea.
// Nothing grows on the strips, in an approach (a tree's top stays under a 2° slope up from the strip), or on a
// building, house or landmark.
export const FLORA = [
    { id: "beach palms", plants: { palm_a: 1, palm_b: 1, palm_c: 1, palm_d: 0.5 }, per1000: 7, h: [1.1, 14], shore: [6, 48], slope: 24, clump: 0.35, scale: [0.85, 1.15], lean: 5 },
    { id: "inland palms", plants: { palm_b: 1, palm_c: 1 }, per1000: 1.2, h: [3, 40], shore: [48, 400], slope: 26, clump: 0.6, scale: [0.85, 1.1], lean: 0 },
    { id: "rainforest", plants: { tree_rainforest: 2, tree_broadleaf: 1 }, per1000: 9, h: [7, 160], shore: [70, 1e5], slope: 36, wet: [0.55, 1], clump: 0.5, scale: [0.8, 1.15] },
    { id: "woods", plants: { tree_broadleaf: 3, tree_flowering: 0.6 }, per1000: 6, h: [4, 120], shore: [35, 1e5], slope: 32, wet: [0.3, 0.75], clump: 0.7, scale: [0.85, 1.15] },
    { id: "hill forest", plants: { tree_rainforest: 1, tree_broadleaf: 2, tree_flowering: 0.3 }, per1000: 6, h: [20, 200], shore: [60, 1e5], slope: 36, wet: [0, 0.55], clump: 0.55, scale: [0.8, 1.1] },
    { id: "forest edge", plants: { shrub_round: 2, shrub_flowering: 1 }, per1000: 8, h: [3, 120], shore: [20, 1e5], slope: 34, wet: [0.2, 0.6], clump: 0.75, scale: [0.85, 1.25] },
    { id: "scrub", plants: { shrub_round: 1, shrub_flowering: 0.4 }, per1000: 5, h: [8, 220], shore: [25, 1e5], slopeMin: 16, slope: 42, clump: 0.6, scale: [0.7, 1.1] },
    { id: "mangroves", plants: { mangrove: 1 }, per1000: 14, h: [-0.5, 0.35], shore: [-30, 4], slope: 10, clump: 0.95, scale: [0.8, 1.15] },
];
// The forms a rule's tree may take instead: each spot keeps its place, and which form stands there is its own number's choice
// by the weights of the stand it is in (patches some `cell` m across, one entry of the list each). size: smallest and
// largest, more of them small; a form too tall for an approach there gives way to the rule's own tree.
export const FORMS = { cell: 170,
    tree_rainforest: [{ tree_rainforest: 3, tree_vines: 1.4, tree_forked: 1.4, tree_young_b: 0.8, tree_dead: 0.1 }, { tree_umbrella: 2, tree_rainforest: 1.5, tree_pole: 1.6, tree_young_a: 1, tree_giant: 0.06 }],
    tree_broadleaf: [{ tree_broadleaf: 3, tree_spreading: 1, tree_leaning: 1.4, tree_young_a: 0.9, tree_fern: 0.5 }, { tree_broadleaf: 2.4, tree_forked: 1.2, tree_fig: 0.6, tree_young_b: 1 }],
};
// how much of each rule an island type keeps (missing: all of it); islets keep `islet` of everything
export const FLORA_TYPES = {
    volcanic: { "beach palms": 0.6, "inland palms": 0.3, rainforest: 1.2, "hill forest": 0.7, woods: 0.6, scrub: 1.4, mangroves: 0.4 },
    rocky: { "beach palms": 0.25, "inland palms": 0, rainforest: 0.15, "hill forest": 0.3, woods: 0.7, "forest edge": 1, scrub: 1.6, mangroves: 0 },
    atoll: { "beach palms": 2.2, "inland palms": 3, rainforest: 0, "hill forest": 0, woods: 0.15, "forest edge": 0.5, scrub: 0.3, mangroves: 1.6 },
    islet: 0.8,
};

// ---------- undergrowth ----------
// The home islands' bushes, saplings, fallen logs, stumps and stones: the streamed ground's undergrowth (src/data/
// biomes.js KINDS of kind "under", drawn the same way, by world/biomeflora.js: models near the camera, nothing beyond
// the tier's `under` distance there). One candidate every `spacing` m on a jittered grid (world/scatter.js
// scatterUnder), dressed by the ground under it (world/ground.js splatWeights): f, the forest floor's share, and g, the
// grass's, d, the dirt's. A candidate keeps something with the chance `forest` × f, `edge` × 4 f (1 − f) (the woods'
// edges), `open` × g and `dirt` × d, × a noise `clump` m across (0.15 in its gaps to 1.85 in its thickets), the kind
// from the table of whichever won (`plants`, `edgePlants`, `openPlants`, `dirtPlants`), by island type (`default`
// for the rest). Nothing where sand, wet sand or rock pass `bare`, below `above` m, within `shore` m of the waterline,
// on slopes over `slope` degrees, within `strip` m of a strip or `stripEnd` m past its ends, on its apron (`apron`, as
// the ground cover's: across [from, to] m from its edge on the hangar's side, along [from, to] m of its middle), in an
// approach, or on a house, building or landmark.
export const UNDERGROWTH = {
    spacing: 7, clump: 40, above: 2, shore: 14, slope: 32, bare: 0.3, strip: 16, stripEnd: 40, apron: { across: [0, 95], along: [-65, 90] },
    default: { forest: 0.32, edge: 0.4, open: 0.025, dirt: 0.05,
        plants: { bush_berry: 2, log_fallen: 1.4, stump: 1, stones_scatter: 0.5 }, edgePlants: { bush_berry: 2, bush_rose: 1.5, stump: 0.4, log_fallen: 0.4 },
        openPlants: { bush_rose: 1, stones_scatter: 1 }, dirtPlants: { stones_scatter: 2, log_fallen: 0.4 } },
    rocky: { forest: 0.3, edge: 0.45, open: 0.04, dirt: 0.06,
        plants: { bush_berry: 1.5, sapling_birch: 1, log_fallen: 1.4, stump: 1, stones_scatter: 0.8, bush_juniper: 0.6 }, edgePlants: { bush_rose: 2, bush_berry: 1.5, sapling_birch: 1.5, bush_juniper: 1 },
        openPlants: { bush_juniper: 1, stones_scatter: 1.6, bush_rose: 0.8 }, dirtPlants: { stones_scatter: 2 } },
    volcanic: { forest: 0.3, edge: 0.35, open: 0.025, dirt: 0.06,
        plants: { bush_berry: 1.6, log_fallen: 1.6, stump: 1, stones_scatter: 0.8 }, edgePlants: { bush_berry: 2, bush_rose: 1, stump: 0.5 },
        openPlants: { stones_scatter: 1.5, bush_rose: 0.6 }, dirtPlants: { stones_scatter: 2 } },
    atoll: { forest: 0.2, edge: 0.25, open: 0.015, dirt: 0.03,
        plants: { bush_berry: 1, log_fallen: 1, stump: 0.6 }, edgePlants: { bush_berry: 1.5, bush_rose: 1 }, openPlants: { bush_rose: 1 }, dirtPlants: { stones_scatter: 1 } },
};

// ---------- rocks ----------
// The same kind of rules for the rocks (assets/env/rocks/<name>.glb). sink: share of the height buried.
export const ROCKS = [
    { id: "boulders", rocks: { boulder_granite_a: 1, boulder_granite_b: 1 }, per1000: 0.35, h: [2, 200], shore: [10, 1e5], slopeMin: 10, slope: 40, clump: 0.6, scale: [0.6, 1.5], sink: [0.1, 0.3] },
    { id: "beach boulders", rocks: { boulder_granite_a: 1, boulder_basalt: 1 }, per1000: 0.5, h: [-1.2, 2.5], shore: [-25, 15], slope: 30, clump: 0.85, scale: [0.6, 1.4], sink: [0.15, 0.35] },
    { id: "outcrops", rocks: { outcrop_granite: 1 }, per1000: 0.16, h: [15, 300], shore: [40, 1e5], slopeMin: 24, slope: 50, clump: 0.5, scale: [0.8, 1.6], sink: [0.2, 0.35] },
    { id: "cliffs", rocks: { cliff_chunk_a: 1, cliff_chunk_b: 1, cliff_chunk_c: 1 }, per1000: 0.22, h: [4, 400], shore: [0, 1e5], slopeMin: 36, slope: 80, clump: 0.4, scale: [0.8, 1.6], sink: [0.25, 0.4] },
];
export const ROCK_TYPES = {
    volcanic: { boulders: 0.6, "beach boulders": 1.4, outcrops: 0.4, cliffs: 1, swap: { boulder_granite_a: "boulder_basalt", boulder_granite_b: "boulder_basalt", outcrop_granite: "outcrop_basalt" } },
    rocky: { boulders: 1.5, "beach boulders": 1.2, outcrops: 1.6, cliffs: 1.6 },
    atoll: { boulders: 0, "beach boulders": 0.6, outcrops: 0, cliffs: 0, swap: { boulder_granite_a: "boulder_granite_b" } },
    islet: 1,
};

// ---------- airfields ----------
// The buildings at every strip, in the strip's own frame: across metres from the strip's edge (towards the apron),
// along metres from its middle (or fromEnd metres from its first end), yaw degrees (0: the model's front, its doors,
// faces along the strip; -90: towards the runway). The hangar takes the procedural hangar's place on the apron, the
// terminal and the fuel tank theirs; the tower is new. paved: only at paved strips.
export const AIRFIELD = [
    { model: "hangar", across: 39, along: -14, yaw: -90 },
    { model: "terminal", across: 40, along: 46, yaw: -90 },
    { model: "fuel_tank", across: 38, along: 24, yaw: 0 },
    { model: "control_tower", across: 66, along: 16, yaw: -90, paved: true },
    { model: "windsock", across: 14, fromEnd: 40, yaw: 0 },
];
// PAPI boxes (one per light, beside the threshold, as the lights' housings) and the edge-light fittings under the bulbs
export const AIRFIELD_LIGHTS = { papi: "papi", edge: "runway_edge_light" };

// ---------- villages, boats and landmarks ----------
// Villages: count villages per island (a range), each of houses houses (a range) within 150 m of the shore, spacing
// metres apart, facing the sea, around a chapel and a shop, with a jetty, canoes, a net rack and drums.
// minFromStrip: metres from the strip itself (its paved rectangle); the approaches are kept clear as well.
export const HOUSES = { house_stilt: "stilt", house_tin_cottage: "cottage", house_tin_cottage_b: "cottage", house_concrete_a: "block", house_concrete_b: "block", house_log_cabin: "cabin", house_adobe: "adobe" };
export const VILLAGES = {
    tropical: { count: [1, 2], houses: [6, 12], mix: { house_tin_cottage: 2, house_tin_cottage_b: 2, house_concrete_a: 1, house_concrete_b: 0.6, house_stilt: 1 } },
    volcanic: { count: [0, 1], houses: [5, 9], mix: { house_tin_cottage: 1, house_tin_cottage_b: 1, house_concrete_a: 1, house_stilt: 0.5 } },
    rocky: { count: [0, 1], houses: [4, 8], mix: { house_concrete_a: 1, house_concrete_b: 1, house_tin_cottage_b: 1 } },
    atoll: { count: [1, 1], houses: [6, 10], mix: { house_stilt: 3, house_tin_cottage: 1 } },
    easy: { count: [0, 1], houses: [4, 7], mix: { house_tin_cottage: 1, house_stilt: 1, house_concrete_a: 0.5 } },
};
export const VILLAGE_RULES = { spacing: [13, 24], inland: [18, 120], minFromStrip: 200, chapel: 0.8, shop: 0.9, canoes: [1, 3], lighthouse: 0.5 };
// Boats: moored off each village (a fishing boat or two), and out at sea around an island, bobbing at anchor.
export const BOATS = { moored: { fishing_boat: 1 }, mooredCount: [1, 2], offshore: { sailing_yacht: 2, fishing_boat: 1, ferry: 0.5, cargo_coaster: 0.5 }, offshoreCount: [1, 3], offshoreDist: [180, 700], bob: 0.18, roll: 3 };
// Landmarks: at most one or two an island, each with a chance by island type. where: reef (in 2–3 m of water off
// the shore), forest (inland among the trees), headland (high ground near the sea), hill (the high ground),
// cliff (a steep shore, facing the sea).
export const LANDMARKS = {
    shipwreck: { where: "reef", chance: { tropical: 0.25, atoll: 0.6, volcanic: 0.2, rocky: 0.2 } },
    aircraft_wreck: { where: "forest", chance: { tropical: 0.3, volcanic: 0.3, rocky: 0.1, atoll: 0 } },
    bunker: { where: "headland", chance: { tropical: 0.25, volcanic: 0.25, rocky: 0.45, atoll: 0.2 } },
    stone_ruin: { where: "hill", chance: { tropical: 0.25, volcanic: 0.2, rocky: 0.4, atoll: 0 } },
    waterfall: { where: "cliff", chance: { tropical: 0, volcanic: 0.35, rocky: 0.5, atoll: 0 } },
};
export const LANDMARK_RULES = { most: 2, from: 1 };
