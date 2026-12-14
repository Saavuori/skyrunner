// ---------- content: the planet's macro-geography, climate and drainage ----------
// Plain data, no logic: world/geo.js (plates, continents, mountains, island arcs, hotspots, the home sea),
// world/climate.js (temperature, wind, rain) and world/drainage.js (basins, rivers, lakes) generate the planet from it.
// Every number here shapes generatorVersion 1 of the world (src/data/world.js): once a world has been played, change
// them only with a new generatorVersion (docs/MASTER_PLAN_WORLD.md 2.3). Lengths are kilometres unless named
// otherwise, heights metres. tests/flight.test.js holds the result to stored values (tests/fixtures/determinism.json).
export const VERSION = 1;

export const GEO = {
    // the generated world's turn about the polar axis (degrees) against the tiles: chosen so the home archipelago
    // falls in open tropical sea (world/geo.js)
    turn: 44,
    // the crust's large plates: seeds spread over the sphere at least minSep apart (degrees of arc), a share of them
    // continental. Each plate turns about its own pole at a rate in [rate[0], rate[1]] (arbitrary units: only the
    // relative motion at a boundary matters). A plate's crust leans continental (bias > 0) or oceanic (bias < 0),
    // and tilts across the plate by `tilt`, so one side of a plate can be land and the other sea (a passive margin)
    plates: { count: 15, minSep: 26, continental: 0.4, bias: { land: [0.08, 0.3], sea: [-0.36, -0.16] }, tilt: 0.22, rate: [0.4, 1.3],
        // the crust's lean blends between plates over this many km of their boundary
        blend: 650 },
    // the coastline: the crust field, a fractal sum of noise (wavelength km, octaves, gain, amplitude) on top of the
    // plates' lean, pushed about by two domain warps (amplitude and wavelength km, octaves) so coasts wander
    warp: [{ amp: 1000, wavelength: 2600, octaves: 2 }, { amp: 120, wavelength: 420, octaves: 2 }],
    // the plates' edges wander further than the coasts: one more warp, for finding the plates only
    plateWarp: { amp: 1700, wavelength: 3000, octaves: 2 },
    crust: { wavelength: 2300, octaves: 9, gain: 0.63, amp: 0.55, offset: -0.13 },
    // land: lowlands rise inland from the coast (height, over this much crust), plateaus in the interiors where a
    // slow field is high (height, wavelength), hills everywhere on land (height, wavelength, octaves)
    land: { low: 380, lowSpan: 0.06, plateau: 1300, plateauWavelength: 1500, plateauOn: [0.12, 0.42], hills: 900, hillWavelength: 300, hillOctaves: 6,
        // eroded relief: ridges and valleys, growing with height (metres at `reliefFull` m up), wavelength
        relief: 1500, reliefFull: 2600, reliefWavelength: 150 },
    // the sea floor: the shelf from the coast down to its edge (depths, over this much crust), the slope to the abyss
    // over `slope` more, abyssal hills
    sea: { shelf: [8, 150], shelfSpan: 0.04, abyss: 4400, slopeSpan: 0.14, hills: 300, hillWavelength: 180 },
    // plate boundaries. Convergent: a mountain range on the overriding plate (height, half-width and how far in from
    // the boundary), wider and higher where two continents collide; on the sea floor the same uplift makes a ridge of
    // volcanoes (an island arc), and a trench on the sinking plate. Divergent: a mid-ocean ridge, or a rift valley on
    // land. Ranges fade out over `ends` km of arc near the triple junctions where three plates meet
    converge: { range: 4300, width: 150, inset: 120, collide: { height: 1.35, width: 1.7 }, ridgedWavelength: 520, ridgedOctaves: 6, arc: 3200, volcano: 4800, volcanoWavelength: 70, trench: 2000, trenchWidth: 120, trenchOffset: 90 },
    diverge: { ridge: 2000, ridgeWidth: 220, rift: 520, riftWidth: 40, shoulder: 350 },
    ends: 260,
    // old mountain belts inside the continents: the sutures between ancient terranes (a second, finer set of cells),
    // some of them raised (height, half-width)
    terranes: { count: 48, height: 1800, width: 110, share: 0.45 },
    // hotspots: isolated oceanic volcanoes that leave a chain behind them as their plate moves (count, islands in a
    // chain and their spacing, the first one's height above the sea floor and radius; each next one lower)
    hotspots: { count: 14, chain: 7, spacing: 95, height: 5600, radius: 34, decay: 0.8 },
};

// The home archipelago (world/islands.js) is authored: the generated world keeps out of its way. No generated land comes
// within `clear` km of the chain of its first `islands` main islands. The chain is the middle of a volcanic arc that
// carries on along its direction for `arc` km beyond its first and last islands: a submarine ridge whose crest is
// `bank` m deep at the chain and `crest` m deeper far along the arc, falling `depth` m more within `slope` km of it
// and meeting the generated sea floor by `blend` km, with volcanoes (up to `volcano` m) along the generated part.
// world/geo.js; 5a-3's streamed terrain blends the authored islands onto this bank.
export const HOME_SEA = { islands: 26, arc: [900, 800], bank: 30, crest: 900, depth: 1400, slope: 85, clear: 200, blend: 300, volcano: 5200 };

// Climate (world/climate.js). Zonal means by latitude (degrees, both hemispheres alike): sea-level temperature (°C),
// rain (mm a year) and the prevailing wind (m/s towards the east and towards the pole: trades, westerlies, polar
// easterlies). Temperature falls `lapse` °C per km of height. Moisture is carried on the wind: the sea fills it, land
// rains it out slowly, rising ground wrings it out and rains more on the windward slope.
export const CLIMATE = {
    temperature: [[0, 27], [10, 26.5], [20, 24.5], [30, 19.5], [40, 12.5], [50, 5], [60, -2], [70, -10], [80, -17], [90, -22]],
    rain: [[0, 2500], [5, 2300], [10, 1900], [15, 1350], [20, 950], [25, 720], [30, 700], [35, 760], [40, 860], [45, 980], [50, 980], [55, 880], [60, 720], [70, 420], [80, 250], [90, 160]],
    wind: [[0, -5, 0], [8, -6.5, -2.5], [16, -7, -3], [24, -3, -1], [30, 0.5, 0.5], [38, 7, 2], [46, 9, 2], [54, 6, 1], [62, 0, 0], [70, -4, -1.5], [80, -3, -1], [90, 0, 0]],
    lapse: 6.5,
    // continental interiors at high latitudes are colder (°C at `far` km from the sea, scaled by latitude)
    interior: { cold: 7, far: 1400 },
    // the moisture's journey on the wind (world/climate.js): `sweeps` steps of one coarse cell (about 32 km) each; per
    // 100 km the sea fills `sea` of what the air lacks and land rains out `land`; every km of rise rains out `lift`
    // (as a rate: e^-lift); a windward slope rains `windward` × its rise in km more; `start` is the moisture before the
    // first sweep; `mix` how much each sweep blends a cell's moisture with its neighbours' (the sea's air reaches inland
    // whatever the wind), up to `mixEquator` at the equator, where the trade winds meet; `recycle` [|latitude|, share]:
    // how much of the rain on land comes back to the air; `itcz` [|latitude|, moisture]: the least moisture where the
    // trade winds meet and the air rises, whatever came on the wind
    march: { sweeps: 64, sea: 0.3, land: 0.03, lift: 0.75, windward: 0.9, start: 0.75, mix: 0.25, mixEquator: 0.7,
        itcz: [[0, 0.55], [5, 0.48], [10, 0.3], [16, 0.08], [20, 0]],
        recycle: [[0, 0.82], [8, 0.78], [15, 0.62], [22, 0.35], [30, 0.38], [40, 0.5], [50, 0.6], [60, 0.55], [70, 0.4], [90, 0.3]] },
    // potential evaporation: mm a year at `base` plus `perDegree` for every °C above zero
    evaporation: { base: 260, perDegree: 58, min: 120 },
};

// The indicative biome families for the developer map (world/climate.js): the first that matches wins. 5a-4 builds the
// real biomes; these only show where they would fall. `cold` is the mean temperature below which it is boreal or
// polar, `ice` below which it is an ice cap, `tropical` above which it is tropical, `arid` the aridity index
// (rain / evaporation) below which it is a desert or steppe.
export const BIOMES = { ice: -9, cold: 2, tropical: 20, arid: 0.22, families: ["ocean", "ice", "cold", "arid", "tropical", "temperate"] };

// Drainage (world/drainage.js): the planet's basins on a coarse grid of cube-sphere tiles (level `coarse`), refined per
// macro-region (level 2 tiles) on a finer grid (level `fine`, `fine - coarse` levels below). Water from each fine cell
// counts its area and its runoff (rain less evaporation, in units of `runoffUnit` mm a year). A river is drawn where
// the water from upstream is at least `river` (fine cells × runoff units); its width grows with the square root.
// A hollow fills as far as the water reaching it outlasts evaporation from its surface: full, it spills on (less what
// evaporated); not full, it is a terminal lake and nothing flows on. Lakes of `lake` coarse cells or more, `lakeDepth`
// m deep somewhere and at most `lakeMax` cells, are kept; others are only routed through (a filled basin wider than
// that stands for a plain whose sill the river has cut, a terminal one for a salt flat). Water crosses from one coarse
// cell to the next at the lowest point of their shared edge, counting the edge's ends up to `edge` m higher. Within a coarse cell each fine
// cell drains down its steepest way, every way's slope scaled by 1 ± `wander` (from the cell's hash).
export const DRAINAGE = { coarse: 7, fine: 10, runoffUnit: 10, river: 9000, riverPlanet: 30000, lake: 8, lakeMax: 40, lakeDepth: 60, edge: 60, wander: 0.4 };
