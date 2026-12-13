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

export const CONTENT = { aircraft, upgrades, missions, islands, weather, profiles };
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
    int("aircraft.BASE.crates", BASE.crates, 1);
    if (!AIRCRAFT[START]) bad("aircraft.START", `${START} is not an aircraft`);
    else if (AIRCRAFT[START].cost !== 0) bad("aircraft.START", "the starting aircraft must cost nothing");
    for (const [id, a] of Object.entries(AIRCRAFT)) {
        const w = `aircraft.${id}`;
        if (!/^[a-z][a-z0-9]*$/.test(id)) bad(w, "ids are lower-case letters and digits (saves store them)");
        str(`${w}.name`, a.name); str(`${w}.desc`, a.desc); hex(`${w}.paint`, a.paint);
        int(`${w}.cost`, a.cost, 0); num(`${w}.mass`, a.mass, 300, 5000);
        for (const k of ["S", "drag", "thrust", "burn", "cap", "side", "rough", "inertia", "tyre"]) num(`${w}.${k}`, a[k], 0.05, 5);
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
    if (!M.GOODS.length) bad("missions.GOODS", "needs goods");
    unique("missions.GOODS", M.GOODS.map(g => g[0]));
    M.GOODS.forEach(([g, f], i) => { str(`missions.GOODS[${i}]`, g); num(`missions.GOODS[${i}] factor`, f, 0.1, 10); });
    num("missions.PAY.base", M.PAY.base, 0); num("missions.PAY.perKm", M.PAY.perKm, 0);
    int("missions.JOBS.count", M.JOBS.count, 1, 10); num("missions.JOBS.range", M.JOBS.range, 0.1, 1);
    if (!M.MISSIONS.cargo) bad("missions.MISSIONS", "plain cargo must be there: it is what a job is when no mission comes up");
    for (const [k, m] of Object.entries(M.MISSIONS)) {
        const w = `missions.MISSIONS.${k}`;
        str(`${w}.label`, m.label);
        for (const [, f] of (m.label || "").matchAll(/\{(\w+)\}/g)) {
            if (!["goods", "limit", "bonus"].includes(f)) bad(`${w}.label`, `{${f}} is not something a job has`);
            if (f !== "goods" && !m[f]) bad(`${w}.label`, `says {${f}} but the mission has no ${f}`);
        }
        if (k === "cargo") continue;
        str(`${w}.goods`, m.goods); num(`${w}.rate`, m.rate, 0.1, 10); int(`${w}.from`, m.from, 0); num(`${w}.upTo`, m.upTo, 0, 1);
        if (!M.OFFER.includes(k)) bad(w, "is never offered: add it to OFFER");
        if (m.limit) { num(`${w}.limit.per`, m.limit.per, 1); num(`${w}.limit.add`, m.limit.add, 0); num(`${w}.onTime`, m.onTime, 0, 5); num(`${w}.late`, m.late, 0, 1); }
        if (m.bonus !== undefined) int(`${w}.bonus`, m.bonus, 0);
        if (m.comfort) for (const [c, v] of Object.entries(m.comfort)) num(`${w}.comfort.${c}`, v, 0, 100);
        if (m.cut) for (const [c, v] of Object.entries(m.cut)) num(`${w}.cut.${c}`, v, 0, 10000);
    }
    M.OFFER.forEach((k, i) => { if (!M.MISSIONS[k] || k === "cargo") bad(`missions.OFFER[${i}]`, `${k} is not a mission kind`); });
    M.OFFER.forEach((k, i) => { if (i && M.MISSIONS[k] && M.MISSIONS[M.OFFER[i - 1]] && M.MISSIONS[k].upTo <= M.MISSIONS[M.OFFER[i - 1]].upTo) bad("missions.OFFER", `${k} comes after ${M.OFFER[i - 1]}, so its upTo must be higher or it never comes up`); });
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
    return errs;
}
