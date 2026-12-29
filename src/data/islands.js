// ---------- content: island names and types, airstrip surfaces ----------
// Plain data, no logic: world/islands.js builds the chain from it, terrain.js and vegetation.js dress each type.
// The chain itself (where each island lies, its size and strip) comes from seeded random numbers, so a change here
// moves no island; changing a type's chance or numbers changes those islands' shape, though, so bump VERSION.
export const VERSION = 3;

export const NAMES = ["Home Key", "Gull Rock", "Palmera", "Coral Cay", "Windward", "Saltmarsh", "Pelican Isle", "Driftwood", "Lantern Key", "Tern Island", "Cobalt Cay", "Far Reach", "Whale Back", "Sunset Atoll", "Last Light"];
export const EASY_NAMES = ["Turtle Key", "Sandpiper", "Mango Cay", "Heron Isle", "Lagoon Key", "Starfish Cay", "Palm Spit", "Pebble Key", "Kite Island", "Shell Key", "Breeze Cay", "Dolphin Key", "Oyster Cay", "Driftnet Key", "Little Light"];

// The stepping stones: the practice islands that stand on the ways between the big ones (src/data/epic.js), each on a longer
// way and never in front of an island's best side. By the practice island's number (EASY_NAMES' index), where its middle is
// (m, east and south of Home Key). One not named here lies beside its main island, as the chain's practice islands do. Its
// size, hills, wind and strip are the ones it always had; its ID and name stay, so saves know it.
export const STEPPING = {
    4: [3000, -12000],      // Lagoon Key: Home Key to Emberhorn
    5: [21500, -17800],     // Starfish Cay: Veilcrown to Winterhark
    6: [-8000, 6000],       // Palm Spit: Home Key to Lanternwell
    7: [-4000, 13500],      // Pebble Key: Palesand to Lanternwell
    8: [-11000, 19500],     // Kite Island: Lanternwell to Stillwater
    9: [8000, 30000],       // Shell Key: Stillwater to Skyglass, by the reef
    10: [19000, 13000],     // Breeze Cay: the Stone Choir to Palesand
    11: [-18500, 23500],    // Dolphin Key: Hacklestone to Stillwater
    12: [30300, -19900],    // Oyster Cay: The Blank to Winterhark
    13: [24500, 19500],     // Driftnet Key: the Stone Choir to Skyglass
};

// Island types, from island TYPES_FROM (0-based) on; the first ones are all tropical. A roll below upTo picks the
// type (in this order). name: what the island screen calls it. hill: how much of the island's hills it keeps.
// palette: terrain colours (sRGB) that replace the tropical ones; palms, bushes: how much vegetation, against tropical.
//   volcanic: a cone of radius cone.R × the island's, cone.h + up to cone.hRand m high, cone.clear m clear of the strip
//   rocky: a mesa plateau.h + up to plateau.hRand m high with the strip on top, at most maxLen × the island's radius long
//   atoll: a lagoon of radius lagoon.R × the island's, lagoon.clear m from the strip, which sits elev m above the sea
export const TYPES_FROM = 4;
export const TYPES = {
    tropical: { name: "", upTo: 0.34 },
    volcanic: { name: "volcanic", upTo: 0.58, hill: 0.5, cone: { R: 0.38, h: 140, hRand: 90, clear: 70 },
        palette: { sand: "#4a4541", rock: "#4d4642", rock2: "#3a3532" } },
    rocky: { name: "rocky", upTo: 0.8, hill: 0.25, plateau: { h: 35, hRand: 45 }, maxLen: 1.15, palms: 0, bushes: 0.7,
        palette: { sand: "#a39c8e", grass: "#6c7a45", grass2: "#56653a", rock: "#8a857c", rock2: "#6a655d" } },
    atoll: { name: "coral atoll", upTo: 1, hill: 0, lagoon: { R: 0.36, clear: 55 }, elev: 2.2, palms: 1.4, bushes: 0.25,
        palette: { sand: "#efe6cb" } },
};

// How each surface rolls, brakes and shakes: rolling friction, share of the wheel brakes' grip, bump height (m).
// "rough" is everything off the strips: tufty grass and sand.
export const SURFACES = {
    paved: { name: "paved runway", roll: 0.02, brake: 1, bump: 0 },
    grass: { name: "grass strip", roll: 0.065, brake: 0.55, bump: 0.035 },
    gravel: { name: "gravel strip", roll: 0.045, brake: 0.7, bump: 0.025 },
    // the generated world's bush strips (src/data/settlements.js)
    dirt: { name: "dirt strip", roll: 0.055, brake: 0.62, bump: 0.03 },
    rough: { name: "rough ground", roll: 0.1, brake: 0.45, bump: 0.06 },
};
// Off the strips on an authored island, by what the land map says lies there (world/land.js landKind); the rest is "rough".
export const GROUNDS = {
    rock: { name: "bare rock", roll: 0.035, brake: 0.8, bump: 0.075 },
    scree: { name: "loose stones", roll: 0.16, brake: 0.4, bump: 0.09 },
};
// Which strips are unpaved and sloped: the first pavedUntil islands are paved; after that a strip is unpaved with a
// chance of unpaved.base + unpaved.per × its number (at most unpaved.max), grass for grassShare of those and gravel
// for the rest. From slopeFrom on, a strip slopes with a chance of slopeChance, by slope.min + up to slope.rand.
export const STRIPS = { pavedUntil: 3, unpaved: { base: 0.35, per: 0.03, max: 0.7 }, grassShare: 0.55, slopeFrom: 4, slopeChance: 0.45, slope: { min: 0.01, rand: 0.015 } };
