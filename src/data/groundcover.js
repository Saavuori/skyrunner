// ---------- content: the ground cover (grass, wildflowers, ferns, reeds) drawn round the camera ----------
// Plain data, no logic: world/cover.js decides where each clump stands (a hash of the height lattice's cell, so the
// same clump stands in the same spot whichever frame the game is in, every visit, in every browser) and
// world/groundcover.js draws them. Ground cover is only drawn near the camera; it never changes the ground's heights,
// IDs or physics, and nothing else reads it. docs/ARCHITECTURE.md ("Ground cover").
// Version 2: the Blender clumps (assets/env/vegetation/: grass_meadow, grass_tall, grass_dry, reeds_cattail, the
// flowers, clover_patch, fern_moss) as kinds, species in drifts, reeds by the shore, denser near the camera.
// Version 3: the heads' shapes (HEADS); the boreal sets tidied (ferns only under the trees, `forestFrom`); the
// bushes' and saplings' sway (SWAY.plants).
export const VERSION = 3;

// The kinds of clump. Each is drawn as blades made in code (the shared clump of ten tapered blades: their height (m,
// a range), the clump's width (m, a range), how far they lean out (× height), the colour at the foot and at the tip
// (sRGB, each a range picked per clump), and optionally flower heads (`head`: their colours, one picked per clump, and
// their size in m)), or, when `model` names a model in assets/env/vegetation/ (env.<model> in assets/manifest.json)
// and the tier draws that model, as the model: scaled to `height` (m) over the model's own height, `width` then a
// multiplier on its spread, and tinted by a colour picked per clump between the two of `tint` (sRGB multipliers). The
// blades stand in until the model has loaded, if it fails, and where the tier doesn't draw it.
//   height [lo, hi]   the clump's height (m)
//   width [lo, hi]    the blades' spread (m), or for a model a multiplier on its own spread
//   lean              how far the blades bend out at the tip, × height
//   foot, tip         colour ranges [a, b] (sRGB) at the foot of a blade and its tip
//   head              optional: { colours: [...], size: [lo, hi] m, shape } flower or seed heads on three of the
//                     blades, cut out of their quads to a shape of HEADS (so a flower drawn as blades, as on
//                     Balanced, reads as a flower and not a coloured square)
//   model, tint       optional: the Blender model, and [a, b] its colour multipliers (sRGB)
//   ground            optional, models: how much the clump takes the colour of the ground under it (0 none, 1 all),
//                     so the meadow round the camera and the ground beyond it are one colour from a distance
// the heads' shapes (world/groundcover.js headShape): a round head, a daisy's rays round a yellow eye, a cup of five
// petals round a dark eye, a spike of florets (lupins, fireweed, heather), a seed head (grasses, the cattails)
export const HEADS = ["round", "rays", "cup", "spike", "seed"];
const STEM = { foot: ["#33481c", "#3d5320"], tip: ["#6f8a38", "#839a40"] };
export const KINDS = {
    grass: { model: "grass_meadow", tint: ["#f2f6e6", "#ffffff"], ground: 0.6, height: [0.5, 0.8], width: [1.15, 1.6], lean: 0.32, foot: ["#3f5622", "#4a5f27"], tip: ["#8d9e46", "#a6ad58"] },
    grass_lush: { model: "grass_meadow", tint: ["#dcebc8", "#eef6dc"], ground: 0.65, height: [0.6, 0.95], width: [1.15, 1.6], lean: 0.36, foot: ["#3a5520", "#436026"], tip: ["#7a9a3c", "#93ad48"] },
    grass_tall: { model: "grass_tall", tint: ["#eee8d2", "#fff8e6"], ground: 0.5, height: [0.85, 1.25], width: [0.9, 1.25], lean: 0.3, foot: ["#3c5021", "#475a26"], tip: ["#a49e5e", "#bdb175"], head: { colours: ["#c6b585", "#b8a77a"], size: [0.05, 0.08], shape: "seed" } },
    grass_dry: { model: "grass_dry", tint: ["#f4ead4", "#ffffff"], ground: 0.35, height: [0.55, 0.9], width: [0.9, 1.3], lean: 0.38, foot: ["#5e5630", "#6a5e34"], tip: ["#c2ad70", "#d3bf84"] },
    grass_tundra: { height: [0.15, 0.32], width: [0.6, 1.0], lean: 0.4, foot: ["#4a4a2c", "#55522f"], tip: ["#9c9460", "#ab9f6e"] },
    sedge: { height: [0.45, 0.85], width: [0.5, 0.8], lean: 0.22, foot: ["#2f4420", "#3a4f25"], tip: ["#7a8e4a", "#8d9a52"] },
    reeds: { model: "reeds_cattail", tint: ["#e8eedc", "#ffffff"], ground: 0, height: [1.4, 2.0], width: [0.85, 1.2], lean: 0.12, foot: ["#2f4420", "#3a4f25"], tip: ["#7a8e4a", "#8d9a52"], head: { colours: ["#5a3a22", "#4a2f1c"], size: [0.04, 0.06], shape: "seed" } },
    fern: { model: "fern_moss", tint: ["#e6f0d8", "#ffffff"], ground: 0.45, height: [0.3, 0.5], width: [0.75, 1.05], lean: 0.55, foot: ["#24391a", "#2b421c"], tip: ["#4f7a2c", "#5f8a34"] },
    clover: { model: "clover_patch", tint: ["#eef4e4", "#ffffff"], ground: 0.5, height: [0.2, 0.3], width: [1.0, 1.5], lean: 0.5, foot: ["#2f4a1c", "#36521f"], tip: ["#5f8a34", "#6f9a3c"], head: { colours: ["#f2efe4", "#d99aa8"], size: [0.04, 0.06], shape: "round" } },
    heather: { model: "flower_heather", tint: ["#b4a8b0", "#cfc4ca"], ground: 0.3, height: [0.25, 0.42], width: [1.0, 1.6], lean: 0.4, foot: ["#3a3a22", "#45422a"], tip: ["#6a5a5a", "#7a6070"], head: { colours: ["#b06fa8", "#9a5a98", "#c07ab4"], size: [0.04, 0.06], shape: "spike" } },
    lupin: { model: "flower_lupin", tint: ["#e8e8ee", "#ffffff"], ground: 0, height: [0.95, 1.45], width: [0.9, 1.2], lean: 0.2, ...STEM, head: { colours: ["#6f6ad0", "#8a5cc4", "#d78ab8"], size: [0.06, 0.09], shape: "spike" } },
    daisy: { model: "flower_daisy", tint: ["#f0f0e8", "#ffffff"], ground: 0, height: [0.48, 0.72], width: [0.9, 1.3], lean: 0.25, ...STEM, head: { colours: ["#f4f2ea", "#ecebe0"], size: [0.06, 0.1], shape: "rays" } },
    poppy: { model: "flower_poppy", tint: ["#f0e8e4", "#ffffff"], ground: 0, height: [0.48, 0.72], width: [0.9, 1.3], lean: 0.25, ...STEM, head: { colours: ["#d9472b", "#c93a2f"], size: [0.06, 0.09], shape: "cup" } },
    buttercup: { model: "flower_buttercup", tint: ["#f0f0e4", "#ffffff"], ground: 0, height: [0.45, 0.7], width: [0.9, 1.3], lean: 0.25, ...STEM, head: { colours: ["#f2cd2f", "#e8b923"], size: [0.05, 0.08], shape: "cup" } },
    fireweed: { model: "flower_fireweed", tint: ["#ece4ea", "#ffffff"], ground: 0, height: [0.85, 1.25], width: [0.9, 1.2], lean: 0.2, ...STEM, head: { colours: ["#d9649e", "#e07ab0"], size: [0.06, 0.09], shape: "spike" } },
    flower_white: { height: [0.15, 0.35], width: [0.4, 0.7], lean: 0.25, ...STEM, head: { colours: ["#f4f2ea", "#ecebe0", "#f7f1d8"], size: [0.04, 0.07], shape: "rays" } },
    flower_purple: { height: [0.15, 0.35], width: [0.4, 0.7], lean: 0.22, ...STEM, head: { colours: ["#8b5cc4", "#7a4fb3", "#a072d0"], size: [0.04, 0.06], shape: "cup" } },
    flower_pink: { height: [0.15, 0.35], width: [0.4, 0.7], lean: 0.25, foot: ["#2d4519", "#36501d"], tip: ["#6b8c34", "#86a03e"], head: { colours: ["#e88ab4", "#f0a3c4", "#d973a2"], size: [0.04, 0.07], shape: "cup" } },
};

// What grows where: a set is the kinds' weights and how dense the clumps are (`density` 1 keeps every spot on the
// tier's spacing). `flowers` is a weight shared out among the set's flower kinds (`bloom`) where the flower patches
// are (value noise `patch` m across), so the meadow has drifts of colour rather than an even sprinkle. Every kind,
// grass or flower, also comes in its own drifts: its weight at a spot is scaled by its own noise of `patch` m
// (`drift`: 0 even, 1 a kind is almost only found in its drifts), so lupins stand with lupins and the tall grass in
// swathes. `shore`: the share of the spots within RULES.shore m over the sea that are reeds instead.
// The home islands pick a set by the ground's slot (data/scenery.js SLOTS: grass, forest, dirt; nothing grows on
// sand, wet sand or rock) and island type; the streamed world by the biome family at the spot, open ground or forest.
export const SETS = {
    meadow: { density: 0.95, kinds: { grass: 5, grass_lush: 1.5, grass_tall: 1.6, clover: 0.6 }, flowers: 0.32, bloom: { daisy: 2.2, buttercup: 2.2, lupin: 1.2, poppy: 0.9, fireweed: 0.3 }, patch: 9, drift: 0.95, shore: 0.6 },
    tropical_open: { density: 0.9, kinds: { grass_lush: 4, grass: 2, grass_tall: 1.1 }, flowers: 0.12, bloom: { poppy: 1.2, buttercup: 1.5, flower_pink: 1.2, daisy: 0.8 }, patch: 7, drift: 0.7, shore: 0.12 },
    forest_floor: { density: 0.7, kinds: { fern: 3.2, clover: 1.4, grass_lush: 1.2, sedge: 0.6 }, flowers: 0.15, bloom: { flower_white: 1.5, flower_purple: 0.5 }, patch: 7, drift: 0.8, shore: 0.3 },
    boreal_open: { density: 0.85, kinds: { grass: 3, heather: 0.9, sedge: 1, grass_dry: 0.8, grass_tall: 0.8 }, flowers: 0.25, bloom: { fireweed: 0.8, flower_white: 1, daisy: 0.6, buttercup: 0.5 }, patch: 11, drift: 0.9, shore: 0.7 },
    boreal_forest: { density: 0.6, kinds: { fern: 1.6, heather: 1.2, sedge: 1, grass: 0.8 }, flowers: 0.06, bloom: { flower_white: 1 }, patch: 7, drift: 0.85, shore: 0.4 },
    dry: { density: 0.65, kinds: { grass_dry: 5, grass: 0.6, grass_tall: 0.4 }, flowers: 0.15, bloom: { buttercup: 1, daisy: 0.5, poppy: 0.4 }, patch: 10, drift: 0.6, shore: 0.2 },
    arid: { density: 0.22, kinds: { grass_dry: 1 }, flowers: 0.05, bloom: { buttercup: 1 }, patch: 12, drift: 0.4, shore: 0 },
    tundra: { density: 0.6, kinds: { grass_tundra: 3, heather: 1.6, sedge: 1 }, flowers: 0.3, bloom: { flower_white: 1.5, flower_purple: 1, flower_pink: 0.6 }, patch: 6, drift: 0.7, shore: 0.3 },
};

// The home islands: the set for each splat slot that carries cover, by island type (`default` for the rest).
export const ISLAND_SETS = {
    default: { grass: "tropical_open", forest: "forest_floor", dirt: "dry" },
    rocky: { grass: "meadow", forest: "forest_floor", dirt: "dry" },
    volcanic: { grass: "tropical_open", forest: "forest_floor", dirt: "dry" },
};
// The streamed world: the set by family, open ground and under forest; above the treeline, `tundra`. A spot takes the
// forest's set with a chance rising from 0 to 1 as the forest's share at the cell goes from forestFrom[0] to [1]
// (default [0.25, 0.85]): the boreal forest's ferns and moss only well inside its edge, the open heath up to the trees.
export const BIOME_SETS = {
    tropical: { open: "tropical_open", forest: "forest_floor" },
    temperate: { open: "meadow", forest: "forest_floor" },
    boreal: { open: "boreal_open", forest: "boreal_forest", forestFrom: [0.62, 0.95] },
    arid: { open: "arid", forest: "dry" },
    tundra: "tundra",
};

// Where nothing grows: within `strip` m of a strip's paved or mown edge (and on it), within `stripEnd` m past its
// ends, on the apron and buildings beside it (`apron`: across from the edge [from, to] m, along [from, to] m of its
// middle, on the hangar's side), below `above` m over the sea, on slopes steeper than `slope` (dh/dm), and where the
// ground is mostly rock, snow, beach or sand (`bare`: the share above which the spot stays bare). `shore` [lo, hi]:
// the reeds stand where the ground is under lo m over the sea, thinning out to none at hi m.
export const RULES = { strip: 4, stripEnd: 12, apron: { across: [0, 80], along: [-50, 75] }, above: 1.2, slope: 0.85, bare: 0.45, shore: [2.2, 4.5] };

// The grasses as single blades (world/blades.js) instead of their models, where the tier has `blades`: how many near the
// camera and far from it, how many stalks with seed; half a blade's width (m; `wider` times that far off); its length (of
// the clump's height); how far it bends over (radians); how many tufts the blades grow from and how `tight` those are;
// the share that has gone to straw, and the colours (linear): green and straw between two, and the foot, in the others' shade
export const BLADES = {
    grass_meadow: { near: 96, far: 20, stalks: 1, width: 0.0026, wider: 2.4, length: [0.22, 1], bend: 1.35, tufts: 9, tight: 0.5, old: 0.1, green: [[0.062, 0.105, 0.02], [0.115, 0.155, 0.036]], straw: [[0.2, 0.175, 0.08], [0.29, 0.255, 0.14]], foot: [0.028, 0.036, 0.01] },
    grass_tall: { near: 78, far: 17, stalks: 6, width: 0.0027, wider: 2.4, length: [0.3, 0.9], bend: 1.15, tufts: 5, tight: 0.34, old: 0.17, green: [[0.07, 0.105, 0.024], [0.13, 0.155, 0.045]], straw: [[0.215, 0.185, 0.09], [0.31, 0.27, 0.16]], foot: [0.034, 0.038, 0.012] },
    grass_dry: { near: 72, far: 16, stalks: 3, width: 0.0023, wider: 2.4, length: [0.3, 1], bend: 1.5, tufts: 5, tight: 0.3, old: 0.8, green: [[0.12, 0.13, 0.04], [0.17, 0.165, 0.06]], straw: [[0.24, 0.195, 0.095], [0.34, 0.285, 0.16]], foot: [0.06, 0.05, 0.022] },
};

// What each graphics setting draws: clumps within `radius` m of the camera, one spot every `spacing` m on the lattice
// cell's grid (so 15.6 / spacing spots along a cell); every one of them out to `near` m, then fewer, down to `share`
// of them at (1 − fade) of the radius (each drawn wider, up to `widen` times, so the ground stays covered), and from there fewer still to
// none at the radius (shrinking away, so there is no edge); none when the camera is more than `ceiling` m above the
// ground. `max`: the most clumps drawn at once (where there are more, all of them are thinned alike); `shadows`: whether clumps receive shadows; `models`: which kinds'
// models are drawn (true: all of them; a list of model names: only those, the rest as blades; false: none);
// `lod0`: the models' full version within this many m, the decimated one (LOD1) beyond (0: only LOD1).
export const TIERS = {
    high: { radius: 150, fade: 0.55, near: 26, share: 0.2, widen: 1.4, spacing: 0.55, ceiling: 165, max: 36000, shadows: true, models: true, lod0: 22, blades: true },
    balanced: { radius: 64, fade: 0.55, near: 12, share: 0.25, widen: 1.4, spacing: 1.0, ceiling: 75, max: 7000, shadows: false, models: ["grass_meadow", "grass_dry", "fern_moss"], lod0: 0, blades: false },
};

// The wind's sway: the tips move up to `amount` × their height at `strength` m/s of wind, with a breath of `calm`
// even in still air; gusts roll across the meadow `gust` m apart. A model's sway weight and phase are its second UV
// set (assets/env/README.md, "Wind": x 0 at the root to 1 at the tips, y a phase per card).
// `plants`: how far (m) the flora set's bushes and saplings (world/envkit.js) sway at full weight, as `amount` does
// a clump's height.
export const SWAY = { amount: 0.18, strength: 8, calm: 0.25, gust: 14, plants: 0.7 };
