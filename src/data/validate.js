// ---------- content checks ----------
// Every content module under src/data/ is plain data; this checks it all before a game (or a test) relies on it:
// ids, numbers in range, chances that add up, words for every level, references between tables. It runs in the
// browser and in Node (no DOM, no three.js): tests/flight.test.js runs it over all the content.
//   validateContent() → a list of problems, empty when all is well
import * as aircraft from "./aircraft.js";
import * as upgrades from "./upgrades.js";
import * as missions from "./missions.js";
import * as islands from "./islands.js";
import * as weather from "./weather.js";
import * as profiles from "./profiles.js";
import * as scenery from "./scenery.js";
import * as world from "./world.js";
import * as geo from "./geo.js";
import * as services from "./services.js";
import * as discovery from "./discovery.js";
import * as contracts from "./contracts.js";
import * as terrain from "./terrain.js";

export const CONTENT = { aircraft, upgrades, missions, islands, weather, profiles, scenery, world, geo, services, discovery, contracts, terrain };
// each module's content version, for saves and bug reports
export const VERSIONS = Object.fromEntries(Object.entries(CONTENT).map(([k, m]) => [k, m.VERSION]));
// the terrain colours an island type may replace (world/terrain.js)
const TERRAIN_COLOURS = ["sand", "wet", "foam", "shallow", "deep", "abyss", "grass", "grass2", "dry", "mown", "forest", "rock", "rock2"];
// the most shower cells a forecast can have: world/weather.js has four rain shafts and two dark clouds for each
const MAX_CELLS = 4;

export function validateContent(C = CONTENT) {
    const errs = [], bad = (where, what) => errs.push(`${where}: ${what}`);
    const num = (where, v, lo = -Infinity, hi = Infinity) => { if (typeof v !== "number" || !Number.isFinite(v) || v < lo || v > hi) bad(where, `${JSON.stringify(v)} is not a number in [${lo}, ${hi}]`); };
    const int = (where, v, lo = 0, hi = Infinity) => { num(where, v, lo, hi); if (!Number.isInteger(v)) bad(where, `${v} is not a whole number`); };
    const str = (where, v, empty = false) => { if (typeof v !== "string" || (!empty && !v.trim())) bad(where, `${JSON.stringify(v)} is not ${empty ? "a" : "a non-empty"} string`); };
    const hex = (where, v) => { if (!/^#[0-9a-f]{6}$/i.test(v)) bad(where, `${JSON.stringify(v)} is not an sRGB colour like #b5261d`); };
    const unique = (where, list) => { const seen = new Set(); for (const v of list) { if (seen.has(v)) bad(where, `${v} appears twice`); seen.add(v); } };
    // a chance table: bounds that rise to exactly 1, so every roll in [0, 1) lands somewhere
    const table = (where, bounds) => { bounds.forEach((b, i) => { num(`${where}[${i}]`, b, 0, 1); if (i && b <= bounds[i - 1]) bad(where, "bounds must rise"); }); if (bounds[bounds.length - 1] !== 1) bad(where, "the last bound must be 1"); };
    for (const [k, m] of Object.entries(C)) int(`${k}.VERSION`, m.VERSION, 1);

    // aircraft
    const { AIRCRAFT, BASE, START } = C.aircraft;
    for (const k of ["thrust", "cap", "burn", "S", "sink", "brake"]) num(`aircraft.BASE.${k}`, BASE[k], 1e-6);
    // the drag polar and the propeller: within what a light plane can have, so a typo can't make it a glider or a brick
    num("aircraft.BASE.cd0", BASE.cd0, 0.01, 0.1); num("aircraft.BASE.k", BASE.k, 0.02, 0.15); num("aircraft.BASE.propV", BASE.propV, 40, 200); num("aircraft.BASE.prop", BASE.prop, 0, 2); num("aircraft.BASE.fuse", BASE.fuse, 0, 20); num("aircraft.BASE.rudder", BASE.rudder, 0.5, 5);
    int("aircraft.BASE.crates", BASE.crates, 1);
    if (!AIRCRAFT[START]) bad("aircraft.START", `${START} is not an aircraft`);
    else if (AIRCRAFT[START].cost !== 0) bad("aircraft.START", "the starting aircraft must cost nothing");
    for (const [id, a] of Object.entries(AIRCRAFT)) {
        const w = `aircraft.${id}`;
        if (!/^[a-z][a-z0-9]*$/.test(id)) bad(w, "ids are lower-case letters and digits (saves store them)");
        str(`${w}.name`, a.name); str(`${w}.desc`, a.desc); hex(`${w}.paint`, a.paint);
        int(`${w}.cost`, a.cost, 0); num(`${w}.mass`, a.mass, 300, 5000);
        for (const k of ["S", "drag", "thrust", "prop", "burn", "cap", "side", "rough", "inertia", "tyre"]) num(`${w}.${k}`, a[k], 0.05, 5);
        num(`${w}.flap`, a.flap, 0, 1); num(`${w}.pf`, a.pf, 0, 2); num(`${w}.sink`, a.sink, 0, 5); int(`${w}.crates`, a.crates, 0, 20);
    }

    // upgrades
    const { UPGRADES } = C.upgrades, stats = [...Object.keys(BASE), "span"];
    unique("upgrades ids", UPGRADES.map(u => u.id));
    for (const u of UPGRADES) {
        const w = `upgrades.${u.id}`;
        if (!/^[a-z][a-z0-9]*$/.test(u.id)) bad(w, "ids are lower-case letters and digits (saves store them)");
        str(`${w}.name`, u.name); str(`${w}.desc`, u.desc);
        if (!Array.isArray(u.cost) || !u.cost.length) { bad(`${w}.cost`, "needs a price for each level"); continue; }
        u.cost.forEach((c, i) => { int(`${w}.cost[${i}]`, c, 1); if (i && c <= u.cost[i - 1]) bad(`${w}.cost`, "each level must cost more than the last"); });
        if (!Array.isArray(u.looks) || u.looks.length !== u.cost.length) bad(`${w}.looks`, `needs one look for each of its ${u.cost.length} levels`);
        else u.looks.forEach((l, i) => str(`${w}.looks[${i}]`, l));
        if (!u.scale && !u.add) bad(w, "does nothing: give it a scale or an add");
        for (const [kind, eff] of [["scale", u.scale], ["add", u.add]]) if (eff) for (const [k, v] of Object.entries(eff)) {
            if (!stats.includes(k)) bad(`${w}.${kind}.${k}`, `${k} is not one of ${stats.join(", ")}`);
            num(`${w}.${kind}.${k}`, v, -1, 10);
            // at the top level a scale must still leave something (a burn of zero or less would be free flying)
            if (kind === "scale" && 1 + v * u.cost.length <= 0) bad(`${w}.scale.${k}`, "takes the number to zero or below at the top level");
        }
    }

    // missions
    const M = C.missions;
    int("missions.CRATE", M.CRATE, 1);
    num("missions.JOBS.range", M.JOBS.range, 0.1, 1);
    for (const k of ["cargo", "passengers", "medical", "glide"]) if (!M.MISSIONS[k]) bad(`missions.MISSIONS.${k}`, "missing: contracts' legs fly as it");
    for (const [k, m] of Object.entries(M.MISSIONS)) {
        const w = `missions.MISSIONS.${k}`;
        str(`${w}.label`, m.label);
        for (const [, f] of (m.label || "").matchAll(/\{(\w+)\}/g)) if (!["goods", "limit", "bonus"].includes(f)) bad(`${w}.label`, `{${f}} is not something a load has`);
        if (m.onTime !== undefined) { num(`${w}.onTime`, m.onTime, 0, 5); num(`${w}.late`, m.late, 0, 1); }
        if (m.comfort) for (const [c, v] of Object.entries(m.comfort)) num(`${w}.comfort.${c}`, v, 0, 100);
        if (m.cut) for (const [c, v] of Object.entries(m.cut)) num(`${w}.cut.${c}`, v, 0, 10000);
    }
    const R = M.REWARDS;
    num("missions.REWARDS.newIsland.base", R.newIsland.base, 0); num("missions.REWARDS.newIsland.perIsland", R.newIsland.perIsland, 0);
    for (const k of ["butter", "smooth", "newStrip", "repairs", "crosswindFrom"]) num(`missions.REWARDS.${k}`, R[k], 0, 1000);
    for (const k of ["gentle", "firm", "heavy", "crosswind", "shortField"]) num(`missions.REWARDS.${k}`, R[k], 0, 1);

    // islands
    const I = C.islands;
    for (const k of ["NAMES", "EASY_NAMES"]) { if (!I[k].length) bad(`islands.${k}`, "needs names"); I[k].forEach((n, i) => str(`islands.${k}[${i}]`, n)); unique(`islands.${k}`, I[k]); }
    int("islands.TYPES_FROM", I.TYPES_FROM, 0);
    const kinds = Object.keys(I.TYPES);
    if (!kinds.length) bad("islands.TYPES", "needs at least one type");
    table("islands.TYPES upTo", kinds.map(k => I.TYPES[k].upTo));
    for (const [k, t] of Object.entries(I.TYPES)) {
        const w = `islands.TYPES.${k}`;
        str(`${w}.name`, t.name, k === kinds[0]);
        if (t.hill !== undefined) num(`${w}.hill`, t.hill, 0, 1);
        for (const f of ["palms", "bushes"]) if (t[f] !== undefined) num(`${w}.${f}`, t[f], 0, 3);
        if ([t.cone, t.plateau, t.lagoon].filter(Boolean).length > 1) bad(w, "an island has one landform: a cone, a plateau or a lagoon");
        if (t.cone) { num(`${w}.cone.R`, t.cone.R, 0.05, 0.6); num(`${w}.cone.h`, t.cone.h, 10, 500); num(`${w}.cone.hRand`, t.cone.hRand, 0, 300); num(`${w}.cone.clear`, t.cone.clear, 20, 300); }
        if (t.plateau) { num(`${w}.plateau.h`, t.plateau.h, 5, 200); num(`${w}.plateau.hRand`, t.plateau.hRand, 0, 200); num(`${w}.maxLen`, t.maxLen, 0.5, 2); }
        if (t.lagoon) { num(`${w}.lagoon.R`, t.lagoon.R, 0.05, 0.6); num(`${w}.lagoon.clear`, t.lagoon.clear, 20, 300); num(`${w}.elev`, t.elev, 1, 10); }
        if (t.palette) for (const [c, v] of Object.entries(t.palette)) { if (!TERRAIN_COLOURS.includes(c)) bad(`${w}.palette.${c}`, `not a terrain colour (${TERRAIN_COLOURS.join(", ")})`); hex(`${w}.palette.${c}`, v); }
    }
    for (const k of ["paved", "rough"]) if (!I.SURFACES[k]) bad("islands.SURFACES", `${k} must be there`);
    for (const [k, s] of Object.entries(I.SURFACES)) { const w = `islands.SURFACES.${k}`; str(`${w}.name`, s.name); num(`${w}.roll`, s.roll, 0.001, 0.5); num(`${w}.brake`, s.brake, 0.05, 1); num(`${w}.bump`, s.bump, 0, 0.2); }
    for (const k of ["grass", "gravel"]) if (!I.SURFACES[k]) bad("islands.SURFACES", `${k} must be there: STRIPS deals them out`);
    const S = I.STRIPS;
    int("islands.STRIPS.pavedUntil", S.pavedUntil, 0); int("islands.STRIPS.slopeFrom", S.slopeFrom, 0);
    num("islands.STRIPS.unpaved.base", S.unpaved.base, 0, 1); num("islands.STRIPS.unpaved.per", S.unpaved.per, 0, 1); num("islands.STRIPS.unpaved.max", S.unpaved.max, 0, 1);
    num("islands.STRIPS.grassShare", S.grassShare, 0, 1); num("islands.STRIPS.slopeChance", S.slopeChance, 0, 1);
    num("islands.STRIPS.slope.min", S.slope.min, 0, 0.03); num("islands.STRIPS.slope.rand", S.slope.rand, 0, 0.03);
    // a slope over 3% would be steeper than any strip the take-off and landing tests check
    if (S.slope.min + S.slope.rand > 0.03) bad("islands.STRIPS.slope", "strips may slope by 3% at most");

    // the world: its identity, the planet and the tile levels (world/planet.js packs a tile into 53 bits: at most
    // level 22), and the home region's anchor tile
    const { WORLD, LEVELS, HOME } = C.world;
    int("world.WORLD.seed", WORLD.seed, 0, 4294967295); int("world.WORLD.generatorVersion", WORLD.generatorVersion, 1); int("world.WORLD.definitionVersion", WORLD.definitionVersion, 1);
    num("world.WORLD.radius", WORLD.radius, 1e5, 1e8);
    const lv = ["face", "macro", "region", "terrain", "detail", "max"];
    lv.forEach((k, i) => { int(`world.LEVELS.${k}`, LEVELS[k], 0, 22); if (i && !(LEVELS[k] > LEVELS[lv[i - 1]])) bad(`world.LEVELS.${k}`, `must be finer than ${lv[i - 1]}`); });
    if (LEVELS.face !== 0) bad("world.LEVELS.face", "must be 0: a face is a whole tile");
    if (!/^[a-z][a-z0-9]*$/.test(HOME.id)) bad("world.HOME.id", "region ids are lower-case letters and digits (place IDs start with it)");
    const HT = HOME.tile;
    int("world.HOME.tile.face", HT.face, 0, 5); int("world.HOME.tile.level", HT.level, 0, LEVELS.max);
    int("world.HOME.tile.x", HT.x, 0, 2 ** HT.level - 1); int("world.HOME.tile.y", HT.y, 0, 2 ** HT.level - 1);
    if (HT.level !== LEVELS.terrain) bad("world.HOME.tile.level", "the home region is anchored at a terrain tile");

    // the planet's geography, climate and drainage (data/geo.js): every number finite, ranges in order, latitude tables
    // from the equator up, grid levels the tiles have
    {
        const { GEO, HOME_SEA, CLIMATE, BIOMES, DRAINAGE } = C.geo;
        const finite = (w, o) => { if (typeof o === "number") num(w, o); else if (Array.isArray(o)) o.forEach((v, i) => finite(`${w}[${i}]`, v)); else if (o && typeof o === "object") for (const [k, v] of Object.entries(o)) finite(`${w}.${k}`, v); else if (typeof o !== "string") bad(w, `${JSON.stringify(o)} is not a number`); };
        for (const [k, o] of Object.entries({ GEO, HOME_SEA, CLIMATE, BIOMES, DRAINAGE })) finite(`geo.${k}`, o);
        const range = (w, r, lo = -Infinity, hi = Infinity) => { if (!Array.isArray(r) || r.length !== 2) return bad(w, "must be [low, high]"); num(`${w}[0]`, r[0], lo, hi); num(`${w}[1]`, r[1], lo, hi); if (!(r[0] <= r[1])) bad(w, "low must not be above high"); };
        const P = GEO.plates;
        int("geo.GEO.plates.count", P.count, 3, 64); num("geo.GEO.plates.minSep", P.minSep, 1, 60); num("geo.GEO.plates.continental", P.continental, 0, 1); num("geo.GEO.plates.blend", P.blend, 1);
        range("geo.GEO.plates.bias.land", P.bias.land); range("geo.GEO.plates.bias.sea", P.bias.sea); range("geo.GEO.plates.rate", P.rate, 0);
        num("geo.GEO.turn", GEO.turn, -360, 360);
        GEO.warp.forEach((w, i) => { num(`geo.GEO.warp[${i}].wavelength`, w.wavelength, 1); int(`geo.GEO.warp[${i}].octaves`, w.octaves, 1, 12); });
        int("geo.GEO.crust.octaves", GEO.crust.octaves, 1, 16); num("geo.GEO.crust.gain", GEO.crust.gain, 0, 1);
        range("geo.GEO.land.plateauOn", GEO.land.plateauOn); range("geo.GEO.sea.shelf", GEO.sea.shelf, 0);
        int("geo.GEO.terranes.count", GEO.terranes.count, 0, 256); num("geo.GEO.terranes.share", GEO.terranes.share, 0, 1);
        int("geo.GEO.hotspots.count", GEO.hotspots.count, 0, 64); int("geo.GEO.hotspots.chain", GEO.hotspots.chain, 1, 32); num("geo.GEO.hotspots.decay", GEO.hotspots.decay, 0, 1);
        // the home sea covers islands the chain has (world/islands.js numbers its easy islands from 100)
        int("geo.HOME_SEA.islands", HOME_SEA.islands, 2, 99); range("geo.HOME_SEA.arc", [0, Math.min(...HOME_SEA.arc)], 0);
        num("geo.HOME_SEA.bank", HOME_SEA.bank, 0, 200); num("geo.HOME_SEA.clear", HOME_SEA.clear, 0);
        // [latitude, values...] tables: from 0, rising, to at most 90
        const lat = (w, T, lo = -Infinity, hi = Infinity) => {
            if (!Array.isArray(T) || T.length < 2) return bad(w, "needs at least two rows");
            if (T[0][0] !== 0) bad(w, "must start at the equator (0)");
            T.forEach((row, i) => { num(`${w}[${i}][0]`, row[0], 0, 90); if (i && !(row[0] > T[i - 1][0])) bad(w, "latitudes must rise"); for (let j = 1; j < row.length; j++) num(`${w}[${i}][${j}]`, row[j], lo, hi); });
        };
        lat("geo.CLIMATE.temperature", CLIMATE.temperature, -80, 60); lat("geo.CLIMATE.rain", CLIMATE.rain, 0, 20000); lat("geo.CLIMATE.wind", CLIMATE.wind, -40, 40);
        if (CLIMATE.wind.some(r => r.length !== 3)) bad("geo.CLIMATE.wind", "rows are [latitude, east, poleward]");
        const M = CLIMATE.march;
        int("geo.CLIMATE.march.sweeps", M.sweeps, 1, 1024);
        for (const k of ["mix", "mixEquator", "start"]) num(`geo.CLIMATE.march.${k}`, M[k], 0, 1);
        for (const k of ["sea", "land", "lift", "windward"]) num(`geo.CLIMATE.march.${k}`, M[k], 0);
        lat("geo.CLIMATE.march.recycle", M.recycle, 0, 0.99); lat("geo.CLIMATE.march.itcz", M.itcz, 0, 1);
        num("geo.CLIMATE.lapse", CLIMATE.lapse, 0, 15); num("geo.CLIMATE.evaporation.min", CLIMATE.evaporation.min, 1);
        if (!(BIOMES.ice < BIOMES.cold && BIOMES.cold < BIOMES.tropical)) bad("geo.BIOMES", "ice, cold and tropical must rise");
        num("geo.BIOMES.arid", BIOMES.arid, 0, 5);
        for (const f of ["ocean", "ice", "cold", "arid", "tropical", "temperate"]) if (!BIOMES.families.includes(f)) bad("geo.BIOMES.families", `${f} must be there: world/climate.js names it`);
        // the drainage grids: the coarse one over the whole planet, the fine one per macro-region (level 2)
        int("geo.DRAINAGE.coarse", DRAINAGE.coarse, 3, 9); int("geo.DRAINAGE.fine", DRAINAGE.fine, DRAINAGE.coarse + 1, 12);
        if (DRAINAGE.fine - DRAINAGE.coarse > 5) bad("geo.DRAINAGE.fine", "at most 5 levels below the coarse grid");
        int("geo.DRAINAGE.runoffUnit", DRAINAGE.runoffUnit, 1, 1000); int("geo.DRAINAGE.lake", DRAINAGE.lake, 1); int("geo.DRAINAGE.lakeMax", DRAINAGE.lakeMax, DRAINAGE.lake);
        for (const k of ["river", "riverPlanet", "lakeDepth", "edge"]) num(`geo.DRAINAGE.${k}`, DRAINAGE[k], 0);
        num("geo.DRAINAGE.wander", DRAINAGE.wander, 0, 0.9);
    }

    // the streamed terrain (data/terrain.js): its lattice, the home sea's cap under the floor, each tier's budgets
    {
        const { HEIGHT, TILES, COLOURS, PROPS, TIERS: T, PREDICT, PRIORITY, ORIGIN, CURVE } = C.terrain, D = HEIGHT.detail, Hm = HEIGHT.home;
        num("terrain.HEIGHT.detail.wavelength", D.wavelength, 50); int("terrain.HEIGHT.detail.octaves", D.octaves, 1, 8);
        num("terrain.HEIGHT.detail.base", D.base, 0, 50); num("terrain.HEIGHT.detail.perMetre", D.perMetre, 0, 1); num("terrain.HEIGHT.detail.max", D.max, 0, 1000);
        // the generated ground must stay under the floor drawn under the sea, or it would show through the islands' sea
        num("terrain.HEIGHT.home.cap", Hm.cap, -200, TILES.sea - 0.5); num("terrain.HEIGHT.home.clearKm", Hm.clearKm, 1); num("terrain.HEIGHT.home.rise", Hm.rise, 0.1);
        int("terrain.HEIGHT.home.islands", Hm.islands, 1, 200); num("terrain.HEIGHT.home.footprint", Hm.footprint, 1.35, 5); num("terrain.HEIGHT.home.edge", Hm.edge, 0.01);
        int("terrain.TILES.root", TILES.root, 0, 10); int("terrain.TILES.lattice", TILES.lattice, TILES.root + 4, C.world.LEVELS.max); num("terrain.TILES.sea", TILES.sea, -100, 0);
        (Array.isArray(TILES.deepMargin) ? TILES.deepMargin : [NaN]).forEach((v, i) => num(`terrain.TILES.deepMargin[${i}]`, v, 0, 1000));
        num("terrain.TILES.skirt.base", TILES.skirt.base, 0, 100); num("terrain.TILES.skirt.perCell", TILES.skirt.perCell, 0, 5);
        for (const [k, v] of Object.entries(COLOURS)) if (typeof v === "string") hex(`terrain.COLOURS.${k}`, v); else num(`terrain.COLOURS.${k}`, v, -50, 50);
        int("terrain.PROPS.level", PROPS.level, TILES.root, TILES.lattice); num("terrain.PROPS.tries", PROPS.tries, 0, 5000); num("terrain.PROPS.slope", PROPS.slope, 0, 5);
        for (const k of ["tree", "rock"]) {
            const P = PROPS.kinds[k], w = `terrain.PROPS.kinds.${k}`;
            if (!P) { bad(w, "must be there: world/tilegen.js and world/stream.js draw it"); continue; }
            hex(`${w}.colour`, P.colour); if (P.trunk) hex(`${w}.trunk`, P.trunk);
            if (!Array.isArray(P.size) || !(P.size[0] > 0 && P.size[1] >= P.size[0])) bad(`${w}.size`, "needs [smallest, largest] above 0");
        }
        for (const tier of Object.keys(C.scenery.TIERS)) {
            const t = T[tier], w = `terrain.TIERS.${tier}`;
            if (!t) { bad(w, "every graphics tier needs its terrain budgets"); continue; }
            int(`${w}.cells`, t.cells, 4, 64); if (t.cells & (t.cells - 1)) bad(`${w}.cells`, "must be a power of two (the tiles' vertices sit on one lattice)");
            if (TILES.lattice - Math.log2(t.cells) <= TILES.root) bad(`${w}.cells`, "the finest level must be below the root");
            num(`${w}.split`, t.split, 1, 8); num(`${w}.view`, t.view, 30000, 400000); int(`${w}.maxTiles`, t.maxTiles, 16, 4000); int(`${w}.builds`, t.builds, 1, 64);
            int(`${w}.cache`, t.cache, t.maxTiles, 20000); int(`${w}.workers`, t.workers, 0, 8); num(`${w}.mainMs`, t.mainMs, 0.5, 30); num(`${w}.props`, t.props, 0, 4); num(`${w}.propsFar`, t.propsFar, 0, 20000);
        }
        for (const k of ["lead", "perKm", "maxLead", "near"]) num(`terrain.PREDICT.${k}`, PREDICT[k], 0, 100000);
        num("terrain.PREDICT.ahead", PREDICT.ahead, -1, 1);
        if (JSON.stringify(PRIORITY) !== JSON.stringify(["near", "ahead", "horizon", "airfield", "behind"])) bad("terrain.PRIORITY", "the order world/stream.js fetches in (docs/MASTER_PLAN_WORLD.md 5.2)");
        num("terrain.ORIGIN.homeKm", ORIGIN.homeKm, 50, 3000); num("terrain.ORIGIN.authoredKm", ORIGIN.authoredKm, 0, ORIGIN.homeKm);
        // the floating origin moves every 2 to 5 km (docs/MASTER_PLAN_WORLD.md)
        num("terrain.ORIGIN.shiftKm", ORIGIN.shiftKm, 2, 5);
        num("terrain.CURVE.start", CURVE.start, 0, 20000); num("terrain.CURVE.hazeFrom", CURVE.hazeFrom, 0, 10000); num("terrain.CURVE.hazeScale", CURVE.hazeScale, 100, 100000);
    }

    // weather
    const { WEATHER, FORECAST } = C.weather;
    if (!WEATHER.calm) bad("weather.WEATHER", "calm must be there: the flight tests fly in it");
    for (const [k, W] of Object.entries(WEATHER)) {
        const w = `weather.WEATHER.${k}`;
        str(`${w}.name`, W.name); num(`${w}.vis`, W.vis, 1e-6, 0.002); num(`${w}.base`, W.base, 150, 2000); num(`${w}.spread`, W.spread, 0, 1000);
        num(`${w}.grey`, W.grey, 0, 1); num(`${w}.sun`, W.sun, 0.05, 1); num(`${w}.gust`, W.gust, 0, 3); int(`${w}.nCells`, W.nCells, 0, MAX_CELLS); num(`${w}.therm`, W.therm, 0, 3);
    }
    int("weather.FORECAST.gentleBelow", FORECAST.gentleBelow, 0);
    for (const k of ["gentle", "open"]) {
        const t = FORECAST[k];
        if (!Array.isArray(t) || !t.length) { bad(`weather.FORECAST.${k}`, "needs at least one entry"); continue; }
        table(`weather.FORECAST.${k}`, t.map(e => e[1]));
        t.forEach(([kind], i) => { if (!WEATHER[kind]) bad(`weather.FORECAST.${k}[${i}]`, `${kind} is not a weather profile`); });
    }

    // control profiles
    const PR = C.profiles;
    for (const k of ["arcade", "pilot", "simulation"]) if (!PR.PROFILES[k]) bad("profiles.PROFILES", `${k} must be there: saves and the settings name it`);
    if (!PR.PROFILES[PR.DEFAULT_PROFILE]) bad("profiles.DEFAULT_PROFILE", `${PR.DEFAULT_PROFILE} is not a profile`);
    for (const [id, p] of Object.entries(PR.PROFILES)) {
        const w = `profiles.${id}`;
        str(`${w}.name`, p.name); str(`${w}.short`, p.short); str(`${w}.desc`, p.desc);
        num(`${w}.coordRudder`, p.coordRudder, 0, 1); num(`${w}.groundSteer`, p.groundSteer, 0, 1); num(`${w}.turnCoord`, p.turnCoord, 0, 12);
        num(`${w}.pFactor`, p.pFactor, 0, 1); num(`${w}.wingDrop`, p.wingDrop, 0, 1); num(`${w}.stallBreak`, p.stallBreak, 1, 6);
        for (const f of ["decrab", "autoTrim"]) if (typeof p[f] !== "boolean") bad(`${w}.${f}`, "must be true or false");
        if (!PR.ENGINES.includes(p.engine)) bad(`${w}.engine`, `${p.engine} is not an engine model (${PR.ENGINES.join(", ")})`);
        if (!Array.isArray(p.systems) || !p.systems.every(x => typeof x === "string")) bad(`${w}.systems`, "must be a list of system ids");
    }

    // the island scenery (assets/env/)
    const SC = C.scenery, all = Object.values(SC.MODELS).flat(), model = (w, n, group) => { if (!(group ? SC.MODELS[group] : all).includes(n)) bad(w, `${n} is not a model${group ? " in assets/env/" + group : ""}`); };
    unique("scenery.MODELS", all);
    const range = (w, r, lo, hi) => { if (!Array.isArray(r) || r.length !== 2) return bad(w, "must be [low, high]"); num(`${w}[0]`, r[0], lo, hi); num(`${w}[1]`, r[1], lo, hi); if (r[0] > r[1]) bad(w, "low above high"); };
    const weights = (w, o, group) => { if (!o || !Object.keys(o).length) return bad(w, "needs at least one entry"); for (const [k, v] of Object.entries(o)) { model(`${w}.${k}`, k, group); num(`${w}.${k}`, v, 0); } if (!Object.values(o).some(v => v > 0)) bad(w, "all weights are 0"); };
    for (const t of ["high", "balanced"]) {
        const T = SC.TIERS[t], w = `scenery.TIERS.${t}`;
        if (!T) { bad(w, "missing"); continue; }
        num(`${w}.lod0`, T.lod0, 1); num(`${w}.mesh`, T.mesh, T.lod0); num(`${w}.whole`, T.whole, T.lod0, T.mesh); num(`${w}.far`, T.far, T.mesh); num(`${w}.density`, T.density, 0.05, 1);
        for (const k of ["rocks", "props"]) { num(`${w}.${k}.lod0`, T[k].lod0, 1); num(`${w}.${k}.far`, T[k].far, T[k].lod0); }
        if (typeof T.shadows !== "boolean") bad(`${w}.shadows`, "must be true or false");
        if (typeof T.impostorNormals !== "boolean") bad(`${w}.impostorNormals`, "must be true or false");
        if (![256, 512, 1024, 2048].includes(T.ground.size)) bad(`${w}.ground.size`, "must be 256, 512, 1024 or 2048");
        if (T.props.atlas !== undefined && ![256, 512, 1024].includes(T.props.atlas)) bad(`${w}.props.atlas`, "must be 256, 512 or 1024 (or left out)");
    }
    for (const [k, v] of Object.entries(SC.GROUND_SETS)) num(`scenery.GROUND_SETS.${k}`, v, 0.5, 50);
    const typesIs = Object.keys(C.islands.TYPES);
    for (const t of typesIs) if (!SC.GROUND[t]) bad("scenery.GROUND", `island type ${t} has no ground`);
    for (const [t, G] of Object.entries(SC.GROUND)) {
        for (const slot of SC.SLOTS) if (!SC.GROUND_SETS[G[slot]]) bad(`scenery.GROUND.${t}.${slot}`, `${G[slot]} is not a ground set`);
        for (const [slot, c] of Object.entries(G.tint || {})) { if (!SC.SLOTS.includes(slot)) bad(`scenery.GROUND.${t}.tint`, `${slot} is not a slot`); hex(`scenery.GROUND.${t}.tint.${slot}`, c); }
    }
    const GR = SC.GROUND_RULES;
    num("scenery.GROUND_RULES.rockFrom", GR.rockFrom, 0, 89); num("scenery.GROUND_RULES.rockFull", GR.rockFull, GR.rockFrom, 90);
    range("scenery.GROUND_RULES.rockHigh", GR.rockHigh, 0, 2000); range("scenery.GROUND_RULES.coneHigh", GR.coneHigh, 0, 2000); range("scenery.GROUND_RULES.woodedFrom", GR.woodedFrom, 0, 2000);
    for (const [k, v] of Object.entries(SC.STRIP_SETS)) if (!SC.GROUND_SETS[v]) bad(`scenery.STRIP_SETS.${k}`, `${v} is not a ground set`);
    for (const [p, P] of Object.entries(SC.PLANTS)) { model(`scenery.PLANTS.${p}`, p, "vegetation"); num(`scenery.PLANTS.${p}.top`, P.top, 0.5, 60); if (P.lod1 !== undefined && typeof P.lod1 !== "boolean") bad(`scenery.PLANTS.${p}.lod1`, "must be true or false"); if (!Array.isArray(P.imp) || P.imp.length !== 3) bad(`scenery.PLANTS.${p}.imp`, "must be three gains (R, G, B)"); else P.imp.forEach((g, i) => num(`scenery.PLANTS.${p}.imp[${i}]`, g, 0.2, 5)); if (P.impFlat !== undefined) { if (!Array.isArray(P.impFlat) || P.impFlat.length !== 3) bad(`scenery.PLANTS.${p}.impFlat`, "must be three gains (R, G, B)"); else P.impFlat.forEach((g, i) => num(`scenery.PLANTS.${p}.impFlat[${i}]`, g, 0.1, 5)); } }
    const rules = (name, list, types, group) => {
        unique(`scenery.${name}`, list.map(r => r.id));
        for (const R of list) {
            const w = `scenery.${name}.${R.id}`;
            str(`${w}.id`, R.id); weights(`${w}.${group === "vegetation" ? "plants" : "rocks"}`, R.plants || R.rocks, group);
            num(`${w}.per1000`, R.per1000, 0, 50); range(`${w}.h`, R.h, -50, 2000); range(`${w}.scale`, R.scale, 0.1, 5); num(`${w}.clump`, R.clump, 0, 1);
            if (R.shore) range(`${w}.shore`, R.shore, -1000, 1e5);
            if (R.wet) range(`${w}.wet`, R.wet, 0, 1);
            if (R.sink) range(`${w}.sink`, R.sink, 0, 0.9);
            num(`${w}.slope`, R.slope ?? 90, 0, 90); num(`${w}.slopeMin`, R.slopeMin ?? 0, 0, R.slope ?? 90);
        }
        for (const [t, T] of Object.entries(types)) {
            if (t !== "islet" && !typesIs.includes(t)) bad(`scenery.${name}_TYPES.${t}`, "is not an island type");
            if (typeof T === "number") { num(`scenery.${name}_TYPES.${t}`, T, 0, 5); continue; }
            for (const [k, v] of Object.entries(T)) {
                if (k === "swap") { for (const [a, b] of Object.entries(v)) { model(`scenery.${name}_TYPES.${t}.swap`, a, group); model(`scenery.${name}_TYPES.${t}.swap`, b, group); } continue; }
                if (!list.some(R => R.id === k)) bad(`scenery.${name}_TYPES.${t}`, `${k} is not a rule`);
                num(`scenery.${name}_TYPES.${t}.${k}`, v, 0, 5);
            }
        }
    };
    rules("FLORA", SC.FLORA, SC.FLORA_TYPES, "vegetation");
    rules("ROCKS", SC.ROCKS, SC.ROCK_TYPES, "rocks");
    for (const [i, A] of SC.AIRFIELD.entries()) {
        const w = `scenery.AIRFIELD[${i}]`;
        model(`${w}.model`, A.model, "airfield"); num(`${w}.across`, A.across, 5, 300); num(`${w}.yaw`, A.yaw ?? 0, -360, 360);
        if (A.fromEnd === undefined) num(`${w}.along`, A.along, -500, 500); else num(`${w}.fromEnd`, A.fromEnd, 0, 500);
    }
    for (const [k, v] of Object.entries(SC.AIRFIELD_LIGHTS)) model(`scenery.AIRFIELD_LIGHTS.${k}`, v, "airfield");
    for (const k of Object.keys(SC.HOUSES)) model(`scenery.HOUSES.${k}`, k, "village");
    for (const t of [...typesIs, "easy"]) {
        const V = SC.VILLAGES[t], w = `scenery.VILLAGES.${t}`;
        if (!V) { bad(w, "missing"); continue; }
        range(`${w}.count`, V.count, 0, 5); range(`${w}.houses`, V.houses, 1, 40);
        weights(`${w}.mix`, V.mix, "village");
        for (const k of Object.keys(V.mix)) if (!SC.HOUSES[k]) bad(`${w}.mix`, `${k} is not a house`);
    }
    const VR = SC.VILLAGE_RULES;
    range("scenery.VILLAGE_RULES.spacing", VR.spacing, 4, 100); range("scenery.VILLAGE_RULES.inland", VR.inland, 0, 500); range("scenery.VILLAGE_RULES.canoes", VR.canoes, 0, 10);
    num("scenery.VILLAGE_RULES.minFromStrip", VR.minFromStrip, 60, 2000);
    for (const k of ["chapel", "shop", "lighthouse"]) num(`scenery.VILLAGE_RULES.${k}`, VR[k], 0, 1);
    const B = SC.BOATS;
    weights("scenery.BOATS.moored", B.moored, "boats"); weights("scenery.BOATS.offshore", B.offshore, "boats");
    range("scenery.BOATS.mooredCount", B.mooredCount, 0, 10); range("scenery.BOATS.offshoreCount", B.offshoreCount, 0, 20); range("scenery.BOATS.offshoreDist", B.offshoreDist, 0, 5000);
    num("scenery.BOATS.bob", B.bob, 0, 1); num("scenery.BOATS.roll", B.roll, 0, 15);
    const WHERE = ["reef", "forest", "headland", "hill", "cliff"];
    for (const [k, L] of Object.entries(SC.LANDMARKS)) {
        model(`scenery.LANDMARKS.${k}`, k, "landmarks");
        if (!WHERE.includes(L.where)) bad(`scenery.LANDMARKS.${k}.where`, `${L.where} is not one of ${WHERE.join(", ")}`);
        for (const [t, c] of Object.entries(L.chance)) { if (!typesIs.includes(t)) bad(`scenery.LANDMARKS.${k}.chance`, `${t} is not an island type`); num(`scenery.LANDMARKS.${k}.chance.${t}`, c, 0, 1); }
    }
    int("scenery.LANDMARK_RULES.most", SC.LANDMARK_RULES.most, 0, 5); int("scenery.LANDMARK_RULES.from", SC.LANDMARK_RULES.from, 0);

    // services: every facility named and explained, every strip kind lists known facilities, every service needs one
    // (or none); the hub's areas look these services up by id
    const SV = C.services, fac = Object.keys(SV.FACILITIES);
    for (const [k, f] of Object.entries(SV.FACILITIES)) { str(`services.FACILITIES.${k}.name`, f.name); str(`services.FACILITIES.${k}.lack`, f.lack); }
    for (const k of ["main", "easy"]) {
        const L = SV.STRIPS[k];
        if (!Array.isArray(L)) { bad(`services.STRIPS.${k}`, "missing"); continue; }
        unique(`services.STRIPS.${k}`, L);
        L.forEach((f, i) => { if (!fac.includes(f)) bad(`services.STRIPS.${k}[${i}]`, `${f} is not a facility`); });
    }
    for (const k of ["refuel", "repair", "upgrades", "aircraft", "jobs", "loading", "rest"]) if (!SV.SERVICES[k]) bad(`services.SERVICES.${k}`, "missing: the hub needs it");
    for (const [k, v] of Object.entries(SV.SERVICES)) {
        str(`services.SERVICES.${k}.name`, v.name);
        if (v.needs !== null && !fac.includes(v.needs)) bad(`services.SERVICES.${k}.needs`, `${v.needs} is not a facility`);
    }

    // discovery: the four states in order (saves store their numbers), ranges that make sense together, and a lead's
    // area that the sighting range always reaches from its middle, so following a lead finds the place
    const DC = C.discovery;
    if (JSON.stringify(DC.STATES) !== JSON.stringify(["unknown", "sighted", "charted", "visited"])) bad("discovery.STATES", "must be unknown, sighted, charted, visited, in that order: saves store the numbers");
    num("discovery.CADENCE", DC.CADENCE, 0.05, 5);
    const SI = DC.SIGHT;
    num("discovery.SIGHT.base", SI.base, 500, 30000); num("discovery.SIGHT.perM", SI.perM, 0, 100); num("discovery.SIGHT.maxAlt", SI.maxAlt, 0, 5000);
    num("discovery.SIGHT.visShare", SI.visShare, 0.05, 1); num("discovery.SIGHT.nightShare", SI.nightShare, 0.05, 1); num("discovery.SIGHT.sizeRef", SI.sizeRef, 10, 5000);
    num("discovery.SIGHT.sizeMin", SI.sizeMin, 0.05, 1); num("discovery.SIGHT.sizeMax", SI.sizeMax, 1, 5); int("discovery.SIGHT.ahead", SI.ahead, 1, 20);
    const CH = DC.CHART;
    num("discovery.CHART.near", CH.near, 50, 5000); num("discovery.CHART.maxAlt", CH.maxAlt, 30, 3000); num("discovery.CHART.hold", CH.hold, DC.CADENCE, 60);
    if (CH.near >= SI.base * SI.sizeMin * SI.nightShare) bad("discovery.CHART.near", "charting must start nearer than the shortest sighting range, so a place is sighted before it is charted");
    const LD = DC.LEADS;
    int("discovery.LEADS.perVisit", LD.perVisit, 0, 4); num("discovery.LEADS.r", LD.r, 200, 10000); num("discovery.LEADS.offset", LD.offset, 0, 0.95);
    // the middle of a lead's area is at most offset × r from the island's middle: an island of radius 400 m or more is
    // sighted from there at sea level, at night, in the worst visibility of any weather
    const worstVis = Math.min(...Object.values(C.weather.WEATHER).map(w => 1.73 / w.vis / 1000));
    const reach = Math.min(SI.base, worstVis * 1000 * SI.visShare) * SI.nightShare * Math.max(SI.sizeMin, Math.min(SI.sizeMax, 400 / SI.sizeRef));
    if (LD.offset * LD.r - 400 > reach) bad("discovery.LEADS", `a lead's middle can be ${Math.round(LD.offset * LD.r - 400)} m from an island's coast, beyond the ${Math.round(reach)} m it can be sighted from`);
    const TR = DC.TRACKS;
    num("discovery.TRACKS.step", TR.step, 20, 5000); num("discovery.TRACKS.turn", TR.turn, 1, 180); num("discovery.TRACKS.turnMin", TR.turnMin, 1, TR.step);
    int("discovery.TRACKS.points", TR.points, 8, 2000); int("discovery.TRACKS.max", TR.max, 1, 500); num("discovery.TRACKS.minKm", TR.minKm, 0, 50);
    if (TR.points * TR.max > 20000) bad("discovery.TRACKS", "points × max must stay under 20000, so the save stays small");
    if (!DC.TRACK_KINDS.includes("piloted")) bad("discovery.TRACK_KINDS", "needs piloted");
    for (const k of ["landed", "crashed", "abandoned"]) str(`discovery.OUTCOMES.${k}`, DC.OUTCOMES[k]);
    for (const k of ["reveal", "place", "sighted"]) num(`discovery.FOG.${k}`, DC.FOG[k], 100, 20000);

    // contracts (Mission Control): five tiers whose gates name real qualifications, each qualification earned by a
    // template that grants it, and 40 to 60 templates that each name a known category, tier and organisation, use
    // only the legs, objectives, slots and filters the board knows, and give every slot a leg; a new game, which knows
    // only rumours, must still find Beginner work
    validateContracts(C.contracts, C.profiles, { bad, num, int, str, unique });
    return errs;
}
const SLOT_FILTERS = ["state", "surf", "short", "type", "high", "easy", "xwind", "need", "far", "near"];
function validateContracts(K, P, { bad, num, int, str, unique }) {
    const tiers = Object.keys(K.TIERS).map(Number), ids = K.TEMPLATES.map(t => t.id);
    if (tiers.join() !== "1,2,3,4,5") bad("contracts.TIERS", "must be the five tiers 1 to 5");
    for (const t of tiers) {
        const T = K.TIERS[t], w = `contracts.TIERS.${t}`;
        str(`${w}.name`, T.name); str(`${w}.desc`, T.desc); num(`${w}.pay`, T.pay, 0.5, 10);
        if (t === 1 && Object.keys(T.needs).length) bad(w, "Beginner work is open from a new game: it needs nothing");
        if (t > 1 && !Object.keys(T.needs).length) bad(w, "a higher tier must be locked behind something");
        for (const k of Object.keys(T.needs)) if (!["missions", "xp", "quals", "landings", "reach"].includes(k)) bad(`${w}.needs.${k}`, "is not something a tier can need");
        for (const q of T.needs.quals || []) if (!K.QUALS[q]) bad(`${w}.needs.quals`, `${q} is not a qualification`);
        if (T.needs.landings) { int(`${w}.needs.landings.of`, T.needs.landings.of, 1, 20); int(`${w}.needs.landings.good`, T.needs.landings.good, 1, T.needs.landings.of); }
        // a tier's qualifications must be earnable below it
        for (const q of T.needs.quals || []) { const by = K.QUALS[q] && K.TEMPLATES.find(x => x.id === K.QUALS[q].by); if (by && by.tier >= t) bad(`${w}.needs.quals`, `${q} is earned at tier ${by.tier}: it can't open tier ${t}`); }
    }
    for (const [q, Q] of Object.entries(K.QUALS)) {
        str(`contracts.QUALS.${q}.name`, Q.name);
        const by = K.TEMPLATES.find(t => t.id === Q.by);
        if (!by) bad(`contracts.QUALS.${q}.by`, `${Q.by} is not a template`);
        else if (by.grants !== q) bad(`contracts.QUALS.${q}.by`, `${Q.by} doesn't grant ${q}`);
    }
    for (const [k, v] of Object.entries(K.ORGS)) str(`contracts.ORGS.${k}`, v);
    for (const [k, c] of Object.entries(K.CATS)) { str(`contracts.CATS.${k}.name`, c.name); if (!K.GROUPS[c.group]) bad(`contracts.CATS.${k}.group`, `${c.group} is not a group of the board`); }
    for (const [k, L] of Object.entries(K.LEGS)) if (L.kind && !["cargo", "passengers", "medical", "glide"].includes(L.kind)) bad(`contracts.LEGS.${k}.kind`, `${L.kind} is not a mission kind`);
    for (const [k, o] of Object.entries(K.OBJECTIVES)) { str(`contracts.OBJECTIVES.${k}.text`, o.text); num(`contracts.OBJECTIVES.${k}.bonus`, o.bonus, 0, 1); }
    for (const [k, n] of Object.entries(K.NEEDS)) { num(`contracts.NEEDS.${k}.chance`, n.chance, 0.01, 0.99); str(`contracts.NEEDS.${k}.text`, n.text); }
    for (const k of ["base", "perKm", "perCrate"]) num(`contracts.REWARD.${k}`, K.REWARD[k], 0, 1000);
    for (const p of Object.keys(P.PROFILES)) num(`contracts.XP_PROFILE.${p}`, K.XP_PROFILE[p], 1, 2);
    for (const p of Object.keys(K.XP_PROFILE)) if (!P.PROFILES[p]) bad(`contracts.XP_PROFILE.${p}`, "is not a control profile");
    const B = K.BOARD;
    int("contracts.BOARD.max", B.max, 4, 40); int("contracts.BOARD.recommended", B.recommended, 1, B.max); int("contracts.BOARD.active", B.active, 1, 10);
    for (const k of ["cancelRep", "expireRep"]) int(`contracts.BOARD.${k}`, B[k], 0, 20);
    num("contracts.BOARD.cruise", B.cruise, 10, 200); num("contracts.BOARD.perLanding", B.perLanding, 0, 10); int("contracts.BOARD.landings", B.landings, 5, 100);
    if (K.TEMPLATES.length < 40 || K.TEMPLATES.length > 60) bad("contracts.TEMPLATES", `${K.TEMPLATES.length} templates: the library should hold 40 to 60`);
    unique("contracts.TEMPLATES ids", ids);
    for (const c of Object.keys(K.CATS)) if (!K.TEMPLATES.some(t => t.cat === c)) bad("contracts.TEMPLATES", `no template in category ${c}`);
    for (const t of tiers) if (!K.TEMPLATES.some(x => x.tier === t)) bad("contracts.TEMPLATES", `no template at tier ${t}`);
    if (!K.TEMPLATES.some(t => t.tier === 1 && Object.values(t.dest).every(d => d.state === "lead" || d.state === "unsurveyed"))) bad("contracts.TEMPLATES", "a new game knows only rumours: some Beginner template must go to a lead");
    for (const t of K.TEMPLATES) {
        const w = `contracts.TEMPLATES.${t.id}`, slots = Object.keys(t.dest || {});
        if (!/^[a-z][a-z0-9_]*$/.test(t.id || "")) bad(w, "ids are lower-case letters, digits and _ (saves store them)");
        str(`${w}.name`, t.name); str(`${w}.desc`, t.desc);
        if (!K.CATS[t.cat]) bad(`${w}.cat`, `${t.cat} is not a category`);
        if (!K.TIERS[t.tier]) bad(`${w}.tier`, `${t.tier} is not a tier`);
        if (!K.ORGS[t.org]) bad(`${w}.org`, `${t.org} is not an organisation`);
        num(`${w}.pay`, t.pay, 0.2, 5); int(`${w}.xp`, t.xp, 1, 2000); int(`${w}.rep`, t.rep, 0, 20); num(`${w}.bonus`, t.bonus, 0, 1); int(`${w}.slack`, t.slack, 0, 10);
        if (!slots.length) bad(`${w}.dest`, "needs a destination slot");
        slots.forEach((k, i) => {
            const f = t.dest[k];
            if (!/^[A-Z]$/.test(k)) bad(`${w}.dest.${k}`, "slots are single capital letters");
            for (const key of Object.keys(f)) if (!SLOT_FILTERS.includes(key)) bad(`${w}.dest.${k}.${key}`, `is not a filter (${SLOT_FILTERS.join(", ")})`);
            if (!K.STATES.includes(f.state)) bad(`${w}.dest.${k}.state`, `${f.state} is not one of ${K.STATES.join(", ")}`);
            if (f.need && !K.NEEDS[f.need]) bad(`${w}.dest.${k}.need`, `${f.need} is not a local need`);
            if (f.near && slots.indexOf(f.near) < 0 || f.near && slots.indexOf(f.near) >= i) bad(`${w}.dest.${k}.near`, `${f.near} must be a slot named before it`);
            if (!t.legs.some(L => L.to === k)) bad(`${w}.dest.${k}`, "no leg goes there");
        });
        for (const [, f] of t.desc.matchAll(/\{(\w+)\}/g)) if (f === "need" ? !(t.dest.A && t.dest.A.need) : !slots.includes(f)) bad(`${w}.desc`, `{${f}} is not one of its slots${f === "need" ? " (slot A has no need)" : ""}`);
        if (!Array.isArray(t.legs) || !t.legs.length) { bad(`${w}.legs`, "needs a leg"); continue; }
        t.legs.forEach((L, i) => {
            const lw = `${w}.legs[${i}]`, D = K.LEGS[L.do];
            if (!D) return bad(`${lw}.do`, `${L.do} is not a kind of leg`);
            if (L.to !== "home" && !slots.includes(L.to)) bad(`${lw}.to`, `${L.to} is not home or a slot`);
            if (D.load) {
                str(`${lw}.goods`, L.goods);
                if (!Array.isArray(L.crates) || L.crates.length !== 2) bad(`${lw}.crates`, "needs [least, most]");
                else { int(`${lw}.crates[0]`, L.crates[0], 1, 10); int(`${lw}.crates[1]`, L.crates[1], L.crates[0], 10); }
            } else if (L.goods || L.crates) bad(lw, `a ${L.do} leg carries no load`);
            for (const o of L.obj || []) if (!K.OBJECTIVES[o]) bad(`${lw}.obj`, `${o} is not an objective`);
            const has = o => (L.obj || []).includes(o);
            if (has("time") !== !!L.time) bad(`${lw}.time`, "a time objective and a time limit go together");
            if (L.time) { num(`${lw}.time.per`, L.time.per, 5, 200); num(`${lw}.time.add`, L.time.add, 0, 1000); if (L.do !== "medical") bad(`${lw}.time`, "only a medical leg runs against the clock"); }
            if (has("fuel") !== (L.fuel !== undefined)) bad(`${lw}.fuel`, "a fuel objective and a fuel share go together");
            if (L.fuel !== undefined) num(`${lw}.fuel`, L.fuel, 0.05, 0.95);
            if (has("comfort") && L.do !== "pax") bad(`${lw}.obj`, "only passengers feel comfort");
            if (has("deadstick") && L.do !== "glide") bad(`${lw}.obj`, "only a check flight cuts the engine");
            if ((L.obj || []).length && !D.land) bad(`${lw}.obj`, "objectives are judged on a landing");
        });
        const N = t.needs || {};
        for (const q of N.quals || []) if (!K.QUALS[q]) bad(`${w}.needs.quals`, `${q} is not a qualification`);
        for (const [o, n] of Object.entries(N.rep || {})) { if (!K.ORGS[o]) bad(`${w}.needs.rep`, `${o} is not an organisation`); int(`${w}.needs.rep.${o}`, n, 1, 100); }
        if (N.sink !== undefined) num(`${w}.needs.sink`, N.sink, 1, 10);
        if (N.rough !== undefined) num(`${w}.needs.rough`, N.rough, 0.1, 1);
        if (t.grants && (!K.QUALS[t.grants] || K.QUALS[t.grants].by !== t.id)) bad(`${w}.grants`, `${t.grants} is not a qualification earned by this template`);
        if (t.effect && t.effect !== "leads") bad(`${w}.effect`, `${t.effect} is not a world effect`);
    }
}
