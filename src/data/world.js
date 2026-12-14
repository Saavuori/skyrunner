// ---------- content: the world's identity, the planet and its tile levels ----------
// Plain data, no logic: world/planet.js builds the cube-sphere tiles and the flat local frames from it.
// seed, generatorVersion and definitionVersion identify the generated world (docs/MASTER_PLAN_WORLD.md 2.3): never
// change what an existing version generates; bump generatorVersion for new algorithms and keep the old ones working.
// Saves store the world's ID and generator version (src/save.js), so a later world can tell its saves apart.
export const VERSION = 1;

export const WORLD = {
    // the local (offline) world every game plays in, until there are more
    seed: 20261214,
    generatorVersion: 1,
    definitionVersion: 1,
    // metres. A cube face spans a quarter of a great circle: 2π·R/4 = 4,096 km, so a tile at level L is about
    // 4,096 km / 2^L across (a little less towards the face corners)
    radius: 2607594.587617613,
};

// The tile levels the generator works at (docs/MASTER_PLAN_WORLD.md 2.2): level L splits each face into 2^L × 2^L
// tiles. max is the finest level a tile ID can hold.
export const LEVELS = {
    face: 0,        // 4,096 km: the planet's six faces
    macro: 2,       // 1,024 km: macro-regions (mountain systems, climate zones, ocean basins)
    region: 5,      // 128 km: regions (biomes, island groups, settlements)
    terrain: 9,     // 8 km: terrain tiles (the heightfield, coastlines, local rivers)
    detail: 12,     // 1 km: detail tiles (airfields, settlements, points of interest)
    max: 22,        // about 1 m
};

// The authored starting region: today's archipelago, with Home Key's centre (x = 0, z = 0 of the flat frame) at the
// centre of this terrain tile, about 14° north and 10° west, in the tropics
export const HOME = { id: "home", tile: { face: 0, level: 9, x: 200, y: 336 } };
