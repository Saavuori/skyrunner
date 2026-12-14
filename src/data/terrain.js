// ---------- content: the streamed terrain beyond the archipelago (world step 5a-3) ----------
// Plain data, no logic: world/height.js (the height of the generated world), world/tilegen.js (a tile's mesh),
// world/stream.js (which tiles are drawn, built and kept) and world/origin.js (the flat frames the game runs in) read
// it. docs/ARCHITECTURE.md ("Streamed terrain") explains how they fit together.
export const VERSION = 1;

// The height of the generated world: world/geo.js's elevation plus detail. Detail is a fractal noise of `octaves`
// octaves from `wavelength` metres down, as tall as `base` + `perMetre` × |elevation| metres, at most `max`.
// The home sea: the authored islands are drawn as they are (world/terrain.js), so the generated world stays under
// them: no higher than `cap` within `clearKm` of the authored chain, rising `rise` metres per km beyond, and no higher
// than `cap` over the ground an authored island's mesh covers (its square of `footprint` × its radius), rising `edge`
// metres per metre beyond. `islands` authored islands (the chain's first) are checked.
export const HEIGHT = {
    detail: { wavelength: 2400, octaves: 5, base: 2, perMetre: 0.06, max: 160 },
    home: { cap: -26, clearKm: 200, rise: 50, islands: 90, footprint: 1.4, edge: 1 },
};

// Tiles: the cube-sphere tiles of world/planet.js, from level `root` (about 64 km) down. Every tile's vertices lie on
// one lattice, level `lattice`: a tile at level L with 2^k cells has its vertices at lattice points (L + k = lattice),
// so neighbours at any two levels share the heights where they meet, and the physics (world/height.js) reads the same
// lattice the finest tiles draw. Below `sea` metres the floor under the sea hides the ground, so a tile that never
// rises above it is not drawn, and one more than `deep(level)` metres below it is not split either.
// `skirt`: metres each tile's edge hangs down (× its cell size) to hide the seams between levels.
export const TILES = {
    root: 6, lattice: 18, sea: -24.5,
    deepMargin: [140, 120, 90, 60, 40, 25, 15, 10, 8],   // by level from root: how much deeper than `sea` a tile must be to stay whole
    skirt: { base: 4, perCell: 0.35 },
};

// The colours of the generated ground (sRGB), by height, slope, temperature and dryness (indicative only: the real
// biome art is world step 5a-4). Temperature is the latitude's mean at sea level, `lapse` °C colder per km up.
export const COLOURS = {
    seabed: "#3a5a5c", shallows: "#b9a77d", sand: "#d4c290", grass: "#5f7d36", forest: "#2f4d24", dry: "#a08a58",
    rock: "#6c655c", snow: "#eef1f4", tundra: "#7d7a5c",
    beach: 3, snowBelow: -6, tundraBelow: 2, steep: 0.65, rocky: 0.45, arid: 0.6, lapse: 6.5,
};

// Props on generated land: one batched draw per kind per tile, on tiles of level `level` and finer, drawn within the
// tier's propsFar metres. A tile tries `tries` spots per km² (× the tier's density); a spot keeps a prop if the
// ground is above `above` m, flatter than `slope`, and a random draw passes the kind's chance at that temperature and
// dryness.
export const PROPS = {
    level: 12, tries: 260, above: 3, slope: 0.55,
    kinds: {
        tree: { colour: "#2d4a22", trunk: "#4b3a28", size: [6, 14], warm: 4, wet: 0.5 },
        rock: { colour: "#7a736a", size: [1.5, 5], warm: -40, wet: 0 },
    },
};

// What each graphics tier may spend on the streamed terrain:
//   cells      a tile's cells along an edge (2^k); the finest level is lattice − log2(cells)
//   split      a tile splits when the camera is closer than split × its size
//   view       the farthest a tile is drawn (m), and the camera's far plane at most
//   maxTiles   tiles drawn at once; builds: tiles given to the GPU a frame; cache: tiles kept, drawn or not
//   workers    Web Workers making tiles; mainMs: a frame's time for making tiles without workers
//   props      density of the props (0: none); propsFar: how far they are drawn (m)
export const TIERS = {
    high: { cells: 32, split: 1.8, view: 120000, maxTiles: 300, builds: 4, cache: 480, workers: 3, mainMs: 6, props: 1, propsFar: 5000 },
    balanced: { cells: 32, split: 1.1, view: 60000, maxTiles: 160, builds: 1, cache: 260, workers: 2, mainMs: 4, props: 0.5, propsFar: 2000 },
};

// Prediction: tiles are also chosen for where the aircraft will be `lead` seconds ahead (more when higher: + `perKm`
// s per km up, at most `maxLead`), and fetched in this order (docs/MASTER_PLAN_WORLD.md 5.2): round the aircraft and
// its landing area, ahead, the horizon and coasts, airfields, behind.
export const PREDICT = { lead: 12, perKm: 6, maxLead: 40, near: 3000, ahead: 0.5 };
export const PRIORITY = ["near", "ahead", "horizon", "airfield", "behind"];

// The flat frames (world/origin.js): the game runs in the home frame (Home Key at 0, 0) while within `homeKm` of it
// or within `authoredKm` of an authored island; beyond, in a frame anchored at the aircraft that moves on whenever
// the aircraft is `shiftKm` from its anchor, so the numbers stay small.
export const ORIGIN = { homeKm: 500, authoredKm: 150, shiftKm: 4 };

// The planet's curve, drawn: the ground and sea drop d²/2R below the flat frame at d metres from the camera, from
// `start` metres out (nearer, the world is drawn flat, exactly as the physics sees it). Haze thins with height: its
// density is divided by 1 + (height − `hazeFrom`) / `hazeScale` (but never so thin that the end of the tier's view
// shows: main.js keeps it thick enough to hide everything by then).
export const CURVE = { start: 1500, hazeFrom: 300, hazeScale: 700 };
