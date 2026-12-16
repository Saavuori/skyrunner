// ---------- content: the ground cover (grass, wildflowers, ferns) drawn round the camera ----------
// Plain data, no logic: world/cover.js decides where each clump stands (a hash of the height lattice's cell, so the
// same clump stands in the same spot whichever frame the game is in, every visit, in every browser) and
// world/groundcover.js draws them. Ground cover is only drawn near the camera; it never changes the ground's heights,
// IDs or physics, and nothing else reads it. docs/ARCHITECTURE.md ("Ground cover").
export const VERSION = 1;

// The kinds of clump. Each is either drawn as blades made in code (`blades`: how many of the shared clump's eight
// blades show is not data, all of them do; the kind sets their height (m, a range), the clump's width (m, a range),
// how far they lean out (× height), the colour at the foot and at the tip (sRGB, each a range picked per clump), and
// optionally flower heads (`head`: their colours, one picked per clump, and their size in m)) or, when `model` names a
// model in assets/env/vegetation/ (env.<model> in assets/manifest.json), as that model (its LOD0), scaled by `height`
// over the model's own height and tinted by `tint`; the blades stand in until the model has loaded, or if it fails.
//   height [lo, hi]   the clump's height (m)
//   width [lo, hi]    the clump's spread (m)
//   lean              how far the blades bend out at the tip, × height
//   foot, tip         colour ranges [a, b] (sRGB) at the foot of a blade and its tip
//   head              optional: { colours: [...], size: [lo, hi] m } flower or seed heads on three of the blades
//   model, tint       optional: a Blender model drawn instead of the blades, and its colour multiplier (sRGB)
export const KINDS = {
    grass: { height: [0.32, 0.6], width: [0.8, 1.3], lean: 0.32, foot: ["#3f5622", "#4a5f27"], tip: ["#8d9e46", "#a6ad58"] },
    grass_lush: { height: [0.4, 0.8], width: [0.8, 1.35], lean: 0.36, foot: ["#3a5520", "#436026"], tip: ["#7a9a3c", "#93ad48"] },
    grass_tall: { height: [0.7, 1.15], width: [0.6, 1.0], lean: 0.3, foot: ["#3c5021", "#475a26"], tip: ["#a49e5e", "#bdb175"], head: { colours: ["#c6b585", "#b8a77a"], size: [0.05, 0.08] } },
    grass_dry: { height: [0.3, 0.6], width: [0.7, 1.2], lean: 0.38, foot: ["#5e5630", "#6a5e34"], tip: ["#c2ad70", "#d3bf84"] },
    grass_tundra: { height: [0.15, 0.32], width: [0.6, 1.0], lean: 0.4, foot: ["#4a4a2c", "#55522f"], tip: ["#9c9460", "#ab9f6e"] },
    sedge: { height: [0.45, 0.85], width: [0.5, 0.8], lean: 0.22, foot: ["#2f4420", "#3a4f25"], tip: ["#7a8e4a", "#8d9a52"] },
    flower_yellow: { height: [0.3, 0.55], width: [0.4, 0.7], lean: 0.25, foot: ["#33481c", "#3d5320"], tip: ["#6f8a38", "#839a40"], head: { colours: ["#f2cd2f", "#e8b923", "#f5dc52"], size: [0.06, 0.09] } },
    flower_white: { height: [0.3, 0.6], width: [0.4, 0.7], lean: 0.25, foot: ["#33481c", "#3d5320"], tip: ["#6f8a38", "#839a40"], head: { colours: ["#f4f2ea", "#ecebe0", "#f7f1d8"], size: [0.06, 0.1] } },
    flower_purple: { height: [0.35, 0.65], width: [0.4, 0.7], lean: 0.22, foot: ["#33481c", "#3d5320"], tip: ["#6f8a38", "#839a40"], head: { colours: ["#8b5cc4", "#7a4fb3", "#a072d0"], size: [0.05, 0.08] } },
    flower_red: { height: [0.3, 0.55], width: [0.4, 0.7], lean: 0.25, foot: ["#33481c", "#3d5320"], tip: ["#6f8a38", "#839a40"], head: { colours: ["#d9472b", "#e0602c", "#c93a2f"], size: [0.06, 0.09] } },
    flower_pink: { height: [0.3, 0.6], width: [0.4, 0.7], lean: 0.25, foot: ["#2d4519", "#36501d"], tip: ["#6b8c34", "#86a03e"], head: { colours: ["#e88ab4", "#f0a3c4", "#d973a2"], size: [0.06, 0.09] } },
    flower_blue: { height: [0.3, 0.5], width: [0.4, 0.65], lean: 0.25, foot: ["#33481c", "#3d5320"], tip: ["#6f8a38", "#839a40"], head: { colours: ["#5f86de", "#4f70c9", "#7a9be6"], size: [0.05, 0.08] } },
    fern: { model: "fern_clump", tint: "#ffffff", height: [0.6, 1.1], width: [0.9, 1.5], lean: 0.55, foot: ["#24391a", "#2b421c"], tip: ["#4f7a2c", "#5f8a34"] },
    grass_clump: { model: "grass_clump", tint: "#f4f6e8", height: [0.45, 0.8], width: [0.6, 1], lean: 0.3, foot: ["#33481c", "#3d5320"], tip: ["#7d8f3e", "#98a24c"] },
};

// What grows where: a set is the kinds' weights and how dense the clumps are (clumps per m² at most, on the tier's
// own spacing: `density` 1 keeps every spot). `flowers` is a weight shared out among the set's flower kinds (`bloom`)
// in patches a few metres across (`patch` m), so the meadow has drifts of colour rather than an even sprinkle.
// The home islands pick a set by the ground's slot (data/scenery.js SLOTS: grass, forest, dirt; nothing grows on
// sand, wet sand or rock) and island type; the streamed world by the biome family at the spot, open ground or forest.
export const SETS = {
    meadow: { density: 0.85, kinds: { grass: 4, grass_lush: 2, grass_tall: 1, sedge: 0.5 }, flowers: 0.35, bloom: { flower_yellow: 2, flower_white: 2, flower_purple: 1, flower_red: 0.6, flower_blue: 0.5 }, patch: 9 },
    tropical_open: { density: 0.85, kinds: { grass_lush: 4, grass: 2, grass_tall: 1.2, grass_clump: 1 }, flowers: 0.22, bloom: { flower_red: 1.5, flower_yellow: 1.5, flower_pink: 1.2, flower_white: 0.8 }, patch: 7 },
    forest_floor: { density: 0.45, kinds: { fern: 3, grass_lush: 1.2, sedge: 1 }, flowers: 0.12, bloom: { flower_white: 1, flower_purple: 0.5 }, patch: 6 },
    boreal_open: { density: 0.6, kinds: { grass: 2, sedge: 2, grass_tundra: 1, grass_dry: 0.6 }, flowers: 0.35, bloom: { flower_white: 2, flower_purple: 1.5, flower_pink: 0.6, flower_blue: 0.6 }, patch: 8 },
    boreal_forest: { density: 0.4, kinds: { fern: 2, sedge: 1.5, grass_tundra: 1 }, flowers: 0.05, bloom: { flower_white: 1 }, patch: 6 },
    dry: { density: 0.45, kinds: { grass_dry: 4, grass: 0.8 }, flowers: 0.12, bloom: { flower_yellow: 1, flower_white: 0.5 }, patch: 10 },
    arid: { density: 0.12, kinds: { grass_dry: 1 }, flowers: 0.05, bloom: { flower_yellow: 1 }, patch: 12 },
    tundra: { density: 0.45, kinds: { grass_tundra: 3, sedge: 1 }, flowers: 0.3, bloom: { flower_white: 1.5, flower_purple: 1, flower_pink: 0.6 }, patch: 6 },
};

// The home islands: the set for each splat slot that carries cover, by island type (`default` for the rest).
export const ISLAND_SETS = {
    default: { grass: "tropical_open", forest: "forest_floor", dirt: "dry" },
    rocky: { grass: "meadow", forest: "forest_floor", dirt: "dry" },
    volcanic: { grass: "tropical_open", forest: "forest_floor", dirt: "dry" },
};
// The streamed world: the set by family, open ground and under forest; above the treeline, `tundra`.
export const BIOME_SETS = {
    tropical: { open: "tropical_open", forest: "forest_floor" },
    temperate: { open: "meadow", forest: "forest_floor" },
    boreal: { open: "boreal_open", forest: "boreal_forest" },
    arid: { open: "arid", forest: "dry" },
    tundra: "tundra",
};

// Where nothing grows: within `strip` m of a strip's paved or mown edge (and on it), within `stripEnd` m past its
// ends, on the apron and buildings beside it (`apron`: across from the edge [from, to] m, along [from, to] m of its
// middle, on the hangar's side), below `above` m over the sea, on slopes steeper than `slope` (dh/dm), and where the
// ground is mostly rock, snow, beach or sand (`bare`: the share above which the spot stays bare).
export const RULES = { strip: 4, stripEnd: 12, apron: { across: [0, 80], along: [-50, 75] }, above: 1.2, slope: 0.85, bare: 0.45 };

// What each graphics setting draws: clumps within `radius` m of the camera (fading out over the last `fade` share of
// it, thinning first), one spot every `spacing` m on the lattice cell's grid (so 15.6 / spacing spots along a cell),
// none when the camera is more than `ceiling` m above the ground; `max`: the most clumps drawn at once; `shadows`:
// whether clumps receive shadows; `models`: whether model kinds are drawn as their models (else as blades).
export const TIERS = {
    high: { radius: 95, fade: 0.55, spacing: 1.1, ceiling: 140, max: 26000, shadows: true, models: true },
    balanced: { radius: 42, fade: 0.5, spacing: 1.6, ceiling: 70, max: 7000, shadows: false, models: false },
};

// The wind's sway: the blades' tips move up to `amount` × their height at `strength` m/s of wind, with a breath of
// `calm` even in still air; gusts roll across the meadow `gust` m apart.
export const SWAY = { amount: 0.18, strength: 8, calm: 0.25, gust: 14 };
