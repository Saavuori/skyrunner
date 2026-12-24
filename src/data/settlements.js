// ---------- content: the generated world's settlements and their airfields ----------
// Plain data, no logic: world/sites.js places a settlement (and its airstrip) in some of the planet's terrain tiles
// from these rules, world/fields.js builds what stands there, and the hub, the map and the deliveries treat its strip
// like any other (docs/ARCHITECTURE.md, "Settlements and airfields"). Placement is deterministic: the same world puts
// the same settlements in the same places in every browser, so changing a number here moves or removes them (and the
// discoveries saved against them): bump VERSION, and the world's generatorVersion if it ships.
export const VERSION = 1;

// The cells: one terrain tile (level 9, about 8 km) holds at most one settlement. Its candidate spots are a jittered
// spots × spots grid kept margin (a share of the tile) from its edges, so a settlement's flattened ground never
// crosses into the next tile; each is judged on the raw ground (before any strip is levelled).
//   probe: the distance (m) of the slope samples round a spot; coast: the ring (m) searched for the sea
export const CELLS = { level: 9, spots: 3, margin: 0.2, probe: 60, coast: [700, 1500], seed: 0x5e771e };

// How good a spot is to live at (0 ... about 2): flat, low, near water, in a kind climate, where the region is settled.
//   flat: the slope (rise over run) from which a spot counts as flat (full marks) and beyond which it is out
//   high: heights (m) from which a spot loses marks, and beyond which it is out; low: under this height it is out
//     (the shore's edge, where the sea's tides and the waves come)
//   water: what fresh water adds (a river through the region: its coarse cell's flow at least river; a lake), and the
//     coast (the sea within the ring above)
//   family: how much each biome family favours settling (src/data/biomes.js FAMILIES)
//   density: a regional noise (wavelength km, octaves) that makes some regions busy and some empty; its share of the
//     score (0: none)
//   min: the least score a settlement needs
export const SUIT = {
    flat: [0.025, 0.09], high: [700, 2200], low: 4,
    water: { river: 0.35, lake: 0.3, coast: 0.45, riverFlow: 9000 },
    family: { tropical: 1, temperate: 1.1, boreal: 0.7, arid: 0.55 },
    density: { wavelength: 140, octaves: 3, share: 0.55, seed: 0xde5 },
    min: 0.3,
};

// The tiers, from the smallest. A settlement is the best spot of its tile when no neighbour within spacing (km) scores
// higher; the busiest of them are towns (the best within one tile round), and the busiest towns hubs (the best within
// two tiles round; a port when it is on the coast). The rest are what their place makes them: fishing communities on the
// coast, outposts in the hard country (high, cold or dry), villages by fresh water or on the best ground (minScore),
// homesteads elsewhere.
//   name: what the game calls the tier; houses: how many houses (a range); strip: its runway (len a range in m, hw half
//   its width in m); surfaces: the strip's surface by biome family; facilities: what the strip offers on the ground
//   (src/data/services.js FACILITIES); buildings: the airfield's models (src/data/scenery.js AIRFIELD's models), extras:
//   what else stands in the settlement (src/data/scenery.js village models); minScore: the score a town or hub needs
//   (a village: the score that makes one without fresh water)
export const SPACING = 4.5;
export const TIERS = {
    homestead: { name: "Homestead", houses: [1, 3], strip: { len: [420, 520], hw: 9 }, surfaces: { tropical: "grass", temperate: "grass", boreal: "dirt", arid: "dirt" },
        facilities: ["fuel"], buildings: ["fuel_tank", "windsock"], extras: ["drums_cluster"] },
    outpost: { name: "Outpost", houses: [2, 4], strip: { len: [450, 560], hw: 10 }, surfaces: { tropical: "dirt", temperate: "gravel", boreal: "gravel", arid: "dirt" },
        facilities: ["fuel", "cargo"], buildings: ["fuel_tank", "windsock", "hangar"], extras: ["drums_cluster"] },
    village: { name: "Village", houses: [5, 9], strip: { len: [480, 600], hw: 10 }, surfaces: { tropical: "grass", temperate: "grass", boreal: "gravel", arid: "dirt" },
        facilities: ["fuel", "cargo"], buildings: ["fuel_tank", "windsock"], extras: ["shop", "chapel"], minScore: 0.66 },
    fishing: { name: "Fishing community", houses: [4, 8], strip: { len: [460, 580], hw: 10 }, surfaces: { tropical: "grass", temperate: "gravel", boreal: "gravel", arid: "dirt" },
        facilities: ["fuel", "cargo"], buildings: ["fuel_tank", "windsock"], extras: ["net_rack", "drums_cluster"] },
    town: { name: "Town", houses: [10, 16], strip: { len: [650, 780], hw: 12 }, surfaces: { tropical: "paved", temperate: "paved", boreal: "gravel", arid: "gravel" },
        facilities: ["fuel", "cargo", "workshop"], buildings: ["fuel_tank", "windsock", "hangar", "terminal"], extras: ["shop", "chapel"], minScore: 0.5 },
    hub: { name: "Regional hub", houses: [14, 22], strip: { len: [800, 900], hw: 14 }, surfaces: { tropical: "paved", temperate: "paved", boreal: "paved", arid: "paved" },
        facilities: ["fuel", "cargo", "workshop", "hangar"], buildings: ["fuel_tank", "windsock", "hangar", "terminal", "control_tower"], extras: ["shop", "chapel"], minScore: 0.68 },
    port: { name: "Port", houses: [14, 22], strip: { len: [800, 900], hw: 14 }, surfaces: { tropical: "paved", temperate: "paved", boreal: "paved", arid: "paved" },
        facilities: ["fuel", "cargo", "workshop", "hangar"], buildings: ["fuel_tank", "windsock", "hangar", "terminal", "control_tower"], extras: ["shop", "chapel", "lighthouse"], minScore: 0.68 },
};
// the tiers whose strips have edge lights and a PAPI (the rest are bush strips, unlit unless their owner adds lights:
// src/data/bases.js FIXES)
export const LIT = ["town", "hub", "port"];
// the tier names in order, smallest first (the map draws bigger dots for later ones)
export const ORDER = ["homestead", "outpost", "fishing", "village", "town", "hub", "port"];
// what makes the hard country: a spot higher than this (m), or a family weight of boreal or arid at least this
export const HARD = { high: 900, family: 0.6 };

// The houses, by biome family: model (src/data/scenery.js MODELS.village) → weight. house_log_cabin and house_adobe
// were made for this step (assets/env/village, art/scripts/env_village_b.py).
export const HOUSES = {
    tropical: { house_tin_cottage: 2, house_tin_cottage_b: 2, house_stilt: 1, house_concrete_a: 1 },
    temperate: { house_concrete_a: 2, house_concrete_b: 2, house_tin_cottage_b: 1, house_log_cabin: 0.6 },
    boreal: { house_log_cabin: 4, house_tin_cottage_b: 1 },
    arid: { house_adobe: 4, house_concrete_a: 1 },
};
// Where the houses go: a cluster beside the strip, on the apron's side, from (along, across) the strip's middle
// (m, across from the strip's edge), houses spacing m apart (a range), on ground no steeper than maxSlope
export const LAYOUT = { across: [140, 260], along: [-160, 160], spacing: [16, 26], maxSlope: 0.3, ring: 70 };

// The strip: tried along headings every `step` degrees (0 to 180), at the tier's length; on each, the raw ground is
// sampled at `samples` points along it and two lines either side (width m apart). The best is the one that needs the
// least levelling, with a little favour for heading into the prevailing wind (wind: metres of levelling one m/s of
// crosswind is worth). A strip needs no more than maxCut m of levelling (else the next best spot of the tile is tried);
// its slope is the ground's along it, kept within maxSlope (none at paved strips), and it stands at least minElev m up.
//   pad: the levelled ground round it: ends m beyond each end, side m beyond the edge away from the buildings,
//   apron m beyond the edge on their side; blend: the metres over which the levelled ground meets the land
//   clear: the plants are kept this far (m) from the levelled ground, and approach × the strip's half width either side
//   of the extended centre line for `approach` m beyond each end (`approachTall` for one over `tall` m high)
export const STRIP = { step: 15, samples: 9, width: 40, wind: 2.5, maxCut: 22, maxSlope: 0.02, minElev: 2.5,
    pad: { ends: 60, side: 30, apron: 110 }, blend: 140, clear: 12, approach: 600, approachTall: 1100, tall: 26, approachW: 3 };
// The strip's prevailing wind: the climate's wind there (src/data/geo.js CLIMATE) times share, within [min, max] m/s
export const WIND = { share: 0.55, min: 1.5, max: 6.5 };

// The settlements' names: a first part and an ending by biome family, picked by the tile's hash
export const NAMES = {
    tropical: { a: ["Mango", "Palma", "Coral", "Sun", "Kalo", "Tama", "Lani", "Rio", "Bay", "Monsoon", "Ibis", "Cocoa"], b: [" Creek", " Flats", "vale", " Landing", " Bend", "ton", " Crossing", " Springs"] },
    temperate: { a: ["Ash", "Elm", "Wil", "Brook", "Hay", "Stan", "Mill", "Red", "Oak", "Fair", "Lark", "Thorn"], b: ["ford", "ley", "field", "bury", " Green", "wick", "stead", " Cross"] },
    boreal: { a: ["Pine", "Spruce", "Moose", "Cold", "Fir", "Birch", "Bear", "Lynx", "Frost", "Grey", "Loon", "Elk"], b: [" Lake", " Rapids", " Portage", " River", "wood", " Camp", " Point", " Hollow"] },
    arid: { a: ["Dust", "Sand", "Red Rock", "Mesa", "Sage", "Dry", "Salt", "Ochre", "Coyote", "Copper", "Sun", "Ridge"], b: [" Wells", " Flat", " Springs", " Butte", " Wash", " Junction", " Tank", " Draw"] },
};

// The gateway: the generated strip the hub offers a ferry flight to from Home Key, and back. Searched outwards from
// Home Key along bearings every `step` degrees, from km0 to km1 km, a tile wide: the nearest port, hub or town found.
export const GATEWAY = { step: 15, km0: 150, km1: 1400, every: 6 };
// The region a generated place's map, place list and "Fly to" list cover: the places within km of it
export const REGION = { km: 120 };
// How far (m) a settlement's strip detail (paint, numbers, markers, edge lights, PAPI) is drawn, by graphics tier: on a
// phone's screen it is lost well before the islands' 5 km, and the settlements are many. smallByDay: by day, how near
// the details too small to see further are drawn (the edge-light bulbs and their glow, the worn patches): a draw each
export const DETAIL = { high: 7000, balanced: 2500, smallByDay: { high: 2500, balanced: 800 } };
