// ---------- content checks ----------
// Every content module under src/data/ is plain data; this checks it all before a game (or a test) relies on it:
// ids, numbers in range, chances that add up, words for every level, references between tables. It runs in the
// browser and in Node (no DOM, no three.js): tests/flight.test.js runs it over all the content.
//   validateContent() → a list of problems, empty when all is well
import * as aircraft from "./aircraft.js";
import * as isleview from "./isleview.js";
import * as upgrades from "./upgrades.js";
import * as sea from "./sea.js";
import * as shallows from "./shallows.js";
import * as reef from "./reef.js";
import * as hull from "./hull.js";
import * as missions from "./missions.js";
import * as islands from "./islands.js";
import * as lift from "./lift.js";
import * as weather from "./weather.js";
import * as profiles from "./profiles.js";
import * as scenery from "./scenery.js";
import * as world from "./world.js";
import * as geo from "./geo.js";
import * as services from "./services.js";
import * as discovery from "./discovery.js";
import * as pay from "./pay.js";
import * as terrain from "./terrain.js";
import * as biomes from "./biomes.js";
import * as settlements from "./settlements.js";
import * as bases from "./bases.js";
import * as groundcover from "./groundcover.js";
import * as epic from "./epic.js";
import * as surfaces from "./surfaces.js";
import * as creatures from "./creatures.js";
import * as icelife from "./icelife.js";
import * as birds from "./birds.js";
import * as solids from "./solids.js";
import * as mode from "./mode.js";
import * as sights from "./sights.js";
import * as reeflife from "./reeflife.js";
import * as flyfish from "./flyfish.js";
import * as sightshapes from "./sightshapes.js";
import * as wear from "./wear.js";
import * as graphics from "./graphics.js";
import * as light from "./light.js";
import * as crash from "./crash.js";
import * as touch from "./touch.js";
import * as challenges from "./challenges.js";
import * as records from "./records.js";
import * as rivals from "./rivals.js";
import * as net from "./net.js";
import { VERSION as emberhorn } from "./isles/emberhorn.js";
import { VERSION as hacklestone } from "./isles/hacklestone.js";
import { VERSION as hacklestoneRocks } from "./isles/hacklestone-rocks.js";
import { VERSION as highshade } from "./isles/highshade.js";
import { VERSION as lanternwell } from "./isles/lanternwell.js";
import { VERSION as palesand } from "./isles/palesand.js";
import { VERSION as skyglass } from "./isles/skyglass.js";
import { VERSION as stillwater } from "./isles/stillwater.js";
import { VERSION as winterhark } from "./isles/winterhark.js";

export const CONTENT = { birds, crash, lift, aircraft, upgrades, missions, islands, weather, profiles, scenery, world, geo, services, discovery, pay, terrain, biomes, settlements, bases, groundcover, epic, creatures, solids, sea, surfaces, hull, sights, sightshapes, mode, graphics, wear, touch, shallows, reef, challenges, records, rivals, icelife, reeflife, flyfish, net };
// each module's content version, for saves and bug reports
export const VERSIONS = Object.fromEntries(Object.entries(CONTENT).map(([k, m]) => [k, m.VERSION]));
// the authored islands' own files (epic.js takes their default export, so their versions are asked for here)
const ISLE_VERSIONS = { "emberhorn": emberhorn, "hacklestone": hacklestone, "hacklestone-rocks": hacklestoneRocks, "highshade": highshade, "lanternwell": lanternwell, "palesand": palesand, "skyglass": skyglass, "stillwater": stillwater, "winterhark": winterhark };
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
    for (const [k, v] of Object.entries(ISLE_VERSIONS)) int(`isles/${k}.VERSION`, v, 1);

    // flying together: the address empty or a secure one, and name lists the server's limits fit
    if (C.net) {
        const N = C.net;
        if (N.SERVER !== "" && !/^wss:\/\/[^\s/?#]+[^\s?#]*$/.test(N.SERVER)) bad("net.SERVER", "empty, or a wss:// address");
        num("net.DELAY", N.DELAY, 0.15, 0.4); num("net.SEND_HZ", N.SEND_HZ, 2, 10); num("net.IDLE_HZ", N.IDLE_HZ, 0.3, 2);
        for (const t of ["low", "medium", "high", "ultra"]) int(`net.MODELS.${t}`, N.MODELS[t], 0, 12);
        for (const [k, v] of Object.entries(N.FAR)) num(`net.FAR.${k}`, v, 1);
        if (N.ADJECTIVES.length !== 64 || N.NOUNS.length !== 64) bad("net", "the server expects 64 of each word");
        unique("net.ADJECTIVES", N.ADJECTIVES); unique("net.NOUNS", N.NOUNS);
    }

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
        int(`${w}.cost`, a.cost, 0); num(`${w}.mass`, a.mass, 300, 8000);
        if (a.ski !== undefined) num(`${w}.ski`, a.ski, 0, 2);
        for (const k of ["S", "drag", "thrust", ...(a.jet ? [] : ["prop"]), "burn", "cap", "side", "rough", "inertia", "tyre"]) num(`${w}.${k}`, a[k], 0.05, 8);
        num(`${w}.flap`, a.flap, 0, 1); num(`${w}.pf`, a.pf, 0, 2); num(`${w}.sink`, a.sink, 0, 5); int(`${w}.crates`, a.crates, 1 - BASE.crates, 20);
        // a flying boat, and how it stalls and sounds
        if (a.hull !== undefined && C.hull && !C.hull.HULLS[a.hull]) bad(`${w}.hull`, `no hull called ${a.hull} in data/hull.js`);
        for (const u of a.without || []) if (!C.upgrades.UPGRADES.some(x => x.id === u)) bad(`${w}.without`, `${u} is not an upgrade`);
        if (a.hull && !(a.without || []).includes("floats")) bad(`${w}.without`, "a flying boat has no use for floats");
        for (const [k, lo, hi] of [["drop", 0, 2], ["stall", 0, 2], ["pull", 0.1, 0.5], ["settle", 0, 100]]) if (a[k] !== undefined) num(`${w}.${k}`, a[k], lo, hi);
        // an airframe of its own shape, and a wing and tail of its own
        if (a.body) {
            const B = a.body, n = (k, v, lo, hi) => num(`${w}.body.${k}`, v, lo, hi);
            if (a.jet || a.hull) bad(`${w}.body`, "a jet and a flying boat have their shape in jet.at and data/hull.js");
            for (const u of ["floats", "gear", "wing"]) if (!(a.without || []).includes(u)) bad(`${w}.without`, `the ${u} upgrade is made for the Island Runner's shape`);
            n("ride", B.ride, 0.3, 4);
            if (!Array.isArray(B.at) || B.at.length !== 4) bad(`${w}.body.at`, "needs the four contact points: right, left, nose, tail");
            else { B.at.forEach((p, i) => { if (p.length !== 3) bad(`${w}.body.at[${i}]`, "needs x, y, z"); p.forEach((v, j) => n(`at[${i}][${j}]`, v, -15, 15)); }); if (!(B.at[0][0] > 0 && B.at[1][0] === -B.at[0][0])) bad(`${w}.body.at`, "the right wheel comes first, the left one mirrors it"); if (!(B.ride < -B.at[0][1])) bad(`${w}.body.ride`, "at rest the springs give a little: it stands lower than its legs are long"); }
            if (B.legs) { n("legs.k", B.legs.k, 0.3, 12); n("legs.turn", B.legs.turn, 0.3, 80); }
            if (!(B.hard || []).length) bad(`${w}.body.hard`, "needs the points that must not touch the ground");
            if (B.wheels) { const G = B.wheels; n("wheels.up", G.up, 20, 120); n("wheels.down", G.down, 20, G.up); n("wheels.low", G.low, 0, 30); n("wheels.time", G.time, 0.3, 10); n("wheels.cd", G.cd, 0, 0.1); }
            for (const [k, p] of (B.hard || []).entries()) { str(`${w}.body.hard[${k}][0]`, p[0]); for (let j = 1; j < 4; j++) n(`hard[${k}][${j}]`, p[j], -20, 20); }
        }
        if (a.air) {
            const W = a.air, n = (k, lo, hi) => { if (W[k] !== undefined) num(`${w}.air.${k}`, W[k], lo, hi); };
            if (a.jet) bad(`${w}.air`, "a jet's stick and wing are in `jet`");
            for (const k of Object.keys(W)) if (!["k", "span", "propV", "roll", "soft", "load", "push", "neg", "feed", "spin", "level", "bulk"].includes(k)) bad(`${w}.air.${k}`, "is not a number the flight model knows");
            n("k", 0.2, 3); n("span", 0.3, 4); n("propV", 0.5, 3); n("roll", 0.3, 5); n("soft", 0, 0.8); n("push", 0.1, 0.6); n("neg", -0.27, -0.1); n("spin", 1, 6); n("level", 1, 1.5); n("bulk", 0.3, 8);
            if (W.load) { num(`${w}.air.load[0]`, W.load[0], -6, -1); num(`${w}.air.load[1]`, W.load[1], 2, 9); }
        }
        // a jet: its turbine, what the stick asks for, its brakes, wheels and low-and-slow warning (flight/jet.js)
        if (a.jet) {
            const J = a.jet, W = J.warn, n = (k, v, lo, hi) => num(`${w}.jet.${k}`, v, lo, hi);
            if (a.prop !== 0 || a.pf !== 0) bad(`${w}.prop`, "a jet has no propeller: prop and pf are 0");
            if (a.hull) bad(`${w}.hull`, "a jet has no hull");
            n("idle", J.idle, 0, 0.2); n("lapse", J.lapse, 0, 0.005); n("appr.rpm", J.appr.rpm, 0, 0.5); n("appr.cd", J.appr.cd, 0, 0.4); n("appr.time", J.appr.time, 0.1, 5); n("spool.up[0]", J.spool.up[0], 0.02, 1); n("spool.up[1]", J.spool.up[1], 0, 3); n("spool.ease", J.spool.ease, 0.5, 20); n("spool.down", J.spool.down, 0.05, 3);
            n("heat[0]", J.heat[0], 30, 200); n("heat[1]", J.heat[1], 0, 225 - J.heat[0]);   // (never the engine-hot warning's 230)
            n("g[0]", J.g[0], -3, 0); n("g[1]", J.g[1], 2, 6); n("angle[0]", J.angle[0], 0.05, 0.2); n("angle[1]", J.angle[1], J.angle[0], 0.265); n("angle[2]", J.angle[2], 0, 0.12);
            n("turn", J.turn, 0.5, 1); n("ease", J.ease, 0.1, 5); n("calm[0]", J.calm[0], 0, 3); n("calm[1]", J.calm[1], J.calm[2] + 0.1, 10); n("calm[2]", J.calm[2], 1, 8); n("firm", J.firm, 20, 300);
            J.save.forEach((v, i) => n(`save[${i}]`, v, 0, 1)); n("brake.cd", J.brake.cd, 0, 0.5); n("brake.lift", J.brake.lift, 0, 1); n("brake.dump", J.brake.dump, 0, 1); n("flap.cd", J.flap.cd, 0, 0.2); n("flap.kt", J.flap.kt, 60, 300);
            n("warn.slow", W.slow, 1.05, 1.39); n("warn.sink[0]", W.sink[0], 1, 10); n("warn.sink[1]", W.sink[1], 0, 40); n("warn.lead", W.lead, 0, 5); n("warn.over", W.over, 0.05, 5); n("warn.low[1]", W.low[1], 0, 20); n("warn.low[0]", W.low[0], W.low[1], 40); n("warn.high", W.high, 30, 500); n("warn.rpm", W.rpm, 0.1, 1);
            for (const s of Object.keys(C.islands.SURFACES)) if (s !== "rough") n(`strip.stop.${s}`, J.strip.stop[s], 50, 1000);
            n("wheels.up", J.wheels.up, 20, 120); n("wheels.down", J.wheels.down, 20, J.wheels.up); n("wheels.low", J.wheels.low, 0, 30); n("wheels.time", J.wheels.time, 0.3, 10);
            n("strip.short", J.strip.short, 1, 5); n("strip.good", J.strip.good, J.strip.short, 8); n("ride", J.ride, 0.3, 3);
            if (!Array.isArray(J.at) || J.at.length !== 4) bad(`${w}.jet.at`, "needs the four contact points: right, left, nose, tail"); else J.at.forEach((p, i) => { if (p.length !== 3) bad(`${w}.jet.at[${i}]`, "needs x, y, z"); p.forEach((v, j) => n(`at[${i}][${j}]`, v, -10, 10)); });
            for (const [k, p] of (J.hard || []).entries()) { str(`${w}.jet.hard[${k}][0]`, p[0]); for (let j = 1; j < 4; j++) n(`hard[${k}][${j}]`, p[j], -10, 10); }
        }
        if (a.sail) { num(`${w}.sail.off`, a.sail.off, 0.5, 10); num(`${w}.sail.fold`, a.sail.fold, 0.5, 10); }
        if (a.sound) { num(`${w}.sound.pitch`, a.sound.pitch, 0.4, 3); num(`${w}.sound.bark`, a.sound.bark, 1, 8); num(`${w}.sound.gain`, a.sound.gain, 0.2, 2); }
    }

    // the rising air (flight/lift.js)
    if (C.lift) {
        const { slope: S, cloud: K } = C.lift.LIFT, n = (k, v, lo, hi) => num(`lift.LIFT.${k}`, v, lo, hi);
        n("slope.reach", S.reach, 10, 300); n("slope.ahead", S.ahead, 0, 400); n("slope.steep", S.steep, 0.1, 2); n("slope.high", S.high, 30, 800); n("slope.max", S.max, 1, 8); n("slope.lee", S.lee, 0, 1); n("slope.breeze", S.breeze, 0, 12);
        n("slope.towards", Math.hypot(...S.towards), 0.99, 1.01); n("cloud.up", K.up, 1, 8); n("cloud.wide", K.wide, 0.3, 3); n("cloud.least", K.least, 50, 800); n("cloud.low", K.low, 0, 200); n("cloud.full", K.full, K.low + 10, 600); n("cloud.under", K.under, 10, 400);
    }

    // the sea's waves and the floats (world/waves.js, flight/physics.js)
    if (C.sea) {
        const { SEA, FLOATS, TIP } = C.sea, kinds = Object.keys(C.weather.WEATHER);
        num("sea.SEA.g", SEA.g, 1, 30); int("sea.SEA.seed", SEA.seed, 0);
        const W = SEA.wind, SW = SEA.swell;
        num("sea.wind.hs[0]", W.hs[0], 0, 0.01); num("sea.wind.hs[1]", W.hs[1], 0, 0.1); num("sea.wind.tp", W.tp, 0.05, 1); num("sea.wind.breath", W.breath, 0.1, 5); num("sea.wind.gust", W.gust, 0, 2);
        for (const k of kinds) {
            num(`sea.wind.fetch.${k}`, W.fetch[k], 500, 500000);
            const b = SW.by[k];
            if (!b) { bad(`sea.swell.by.${k}`, "every weather needs its swell"); continue; }
            num(`sea.swell.by.${k}.h`, b.h, 0, 3); num(`sea.swell.by.${k}.len`, b.len, 20, 400); num(`sea.swell.by.${k}.off`, b.off, -7, 7); num(`sea.swell.by.${k}.fan`, b.fan, 0, 4);
        }
        for (const [name, set, n] of [["wind", W.waves, 8], ["swell", SW.waves, 4]]) {
            if (!Array.isArray(set) || set.length !== n) { bad(`sea.${name}.waves`, `needs ${n} waves (the shader and the VR port are built for them)`); continue; }
            set.forEach((w, i) => { const at = `sea.${name}.waves[${i}]`; num(`${at}.len`, w.len, 0.1, 4); num(`${at}.off`, w.off, -1.6, 1.6); num(`${at}.amp`, w.amp, 0.01, 2); num(`${at}.chop`, w.chop, 0, 2); if (i && w.len >= set[i - 1].len) bad(`${at}.len`, "the waves go from the longest to the shortest"); });
        }
        num("sea.steep", SEA.steep, 0.1, 0.95);
        const H = SEA.shore, B = SEA.surf;
        num("sea.shore.feel", H.feel, 1, 8); num("sea.shore.gain", H.gain, 0, 1); num("sea.shore.brk", H.brk, 0.5, 3); num("sea.shore.brkMin", H.brkMin, 0.05, 2);
        if (H.feel > 8) bad("sea.shore.feel", "the shore map knows depths only to 8 m");
        H.lee.taps.forEach((r, i) => { num(`sea.shore.lee.taps[${i}]`, r, 10, H.lee.reach); if (i && r <= H.lee.taps[i - 1]) bad("sea.shore.lee.taps", "must rise"); });
        if (H.lee.taps.length !== 5) bad("sea.shore.lee.taps", "five (the shore map's shader reads five)");
        num("sea.shore.lee.min", H.lee.min, 0, 1); num("sea.shore.lee.swellMin", H.lee.swellMin, 0, 1); num("sea.shore.lee.h[0]", H.lee.h[0], -8, 4); num("sea.shore.lee.h[1]", H.lee.h[1], H.lee.h[0] + 0.1, 4);
        num("sea.surf.k", B.k, 0.05, 3); num("sea.surf.rate", B.rate, 0.01, 2); num("sea.surf.max", B.max, 0, 2); num("sea.surf.base", B.base, 0, B.max); num("sea.surf.hs", B.hs, 0, 3); num("sea.surf.lee", B.lee, 0, 1);
        num("sea.surf.peak", B.peak, 0.2, 6); num("sea.surf.out", B.out, B.peak + 0.1, 8); num("sea.surf.up", B.up, 0, 2); num("sea.surf.in", B.in, 0, B.peak);
        if (!Array.isArray(B.wob) || B.wob.length !== 5) bad("sea.surf.wob", "needs an amplitude and four wavenumbers"); else B.wob.forEach((v, i) => num(`sea.surf.wob[${i}]`, v, -1, 1));
        num("sea.foam.wind[0]", SEA.foam.wind[0], 0, 30); num("sea.foam.wind[1]", SEA.foam.wind[1], SEA.foam.wind[0] + 0.1, 40); num("sea.foam.streak", SEA.foam.streak, 0, SEA.foam.wind[1]);
        // the floats: under the wheels' reach on the ground, enough buoyancy to carry the heaviest aircraft loaded, and
        // they must sit above their wheels
        num("sea.TIP.deep", TIP.deep, 0, 2); num("sea.TIP.v", TIP.v, 5, 60); num("sea.TIP.hold", TIP.hold, 0, 5); num("sea.TIP.drag", TIP.drag, 0, 50); num("sea.TIP.tug", TIP.tug, 0, 1); num("sea.TIP.lift", TIP.lift, 0, 50);
        num("sea.FLOATS.x", FLOATS.x, 0.5, 4); num("sea.FLOATS.y", FLOATS.y, -4, -0.5); num("sea.FLOATS.depth", FLOATS.depth, 0.2, 2); num("sea.FLOATS.drop", FLOATS.drop, 0, 2);
        if (!Array.isArray(FLOATS.along) || FLOATS.along.length < 2) bad("sea.FLOATS.along", "needs at least a bow and a stern point"); else FLOATS.along.forEach((z, i) => { num(`sea.FLOATS.along[${i}]`, z, -8, 8); if (i && z <= FLOATS.along[i - 1]) bad("sea.FLOATS.along", "from the bow (−z) back"); });
        if (!(-1.55 - FLOATS.drop < FLOATS.y - 0.1)) bad("sea.FLOATS.drop", "the wheels must stand at least 0.1 m below the keels");
        num("sea.FLOATS.mass", FLOATS.mass, 200, 20000); num("sea.FLOATS.reserve", FLOATS.reserve, 1.2, 4);
        const heaviest = Math.max(...Object.values(C.aircraft.AIRCRAFT).filter(a => !(a.without || []).includes("floats")).map(a => a.mass + 50 * (C.aircraft.BASE.crates + a.crates + 4)));
        if (FLOATS.reserve * FLOATS.mass < 1.25 * heaviest) bad("sea.FLOATS.reserve", `the floats displace ${Math.round(FLOATS.reserve * FLOATS.mass)} kg: under 125% of the heaviest aircraft that can wear them, loaded (${heaviest} kg)`);
        for (const k of ["rise", "step"]) if (!Array.isArray(FLOATS[k]) || FLOATS[k].length !== FLOATS.along.length) bad(`sea.FLOATS.${k}`, "one for each station along the float"); else FLOATS[k].forEach((v, i) => num(`sea.FLOATS.${k}[${i}]`, v, 0, 3));
        num("sea.FLOATS.skim", FLOATS.skim, 0.02, FLOATS.depth); num("sea.FLOATS.heave", FLOATS.heave, 0, 50); num("sea.FLOATS.face", FLOATS.face, 0, 1);
        for (const k of ["damp", "lift", "side", "slam", "dig", "digV"]) num(`sea.FLOATS.${k}`, FLOATS[k], 0, 100000);
        num("sea.FLOATS.drag[0]", FLOATS.drag[0], 0, 1000); num("sea.FLOATS.drag[1]", FLOATS.drag[1], 0, 1000); num("sea.FLOATS.drag[2]", FLOATS.drag[2], 0, 5000); num("sea.FLOATS.plane", FLOATS.plane, 0, 1);
        num("sea.FLOATS.spray[0]", FLOATS.spray[0], 0, 50); num("sea.FLOATS.spray[1]", FLOATS.spray[1], FLOATS.spray[0] + 0.1, 80);
    }

    // the flying boats' hulls (flight/hull.js)
    if (C.hull && C.hull.WATERLINE) {
        const L = C.hull.WATERLINE, F = L.foam;
        for (const [k, v] of Object.entries({ ...F, gaps: 0, ...L.patch, ...L.wet })) num(`hull.waterline.${k}`, v, 0, 1);
        if (!(F.min <= F.w && F.w <= F.max)) bad("hull.waterline.foam", "its usual width lies between its least and its most");
        if (!(L.map.y[0] < L.map.y[1] && L.map.y[1] < L.map.y[2])) bad("hull.waterline.map.y", "from the lowest cut to the highest");
        if (!(L.patch.r <= L.map.far)) bad("hull.waterline.patch.r", "the picture does not reach that far from the hull");
    }
    if (C.hull) for (const [id, H] of Object.entries(C.hull.HULLS)) {
        const w = `hull.${id}`, G = H.gear, users = Object.values(AIRCRAFT).filter(a => a.hull === id);
        num(`${w}.ride`, H.ride, 0.3, 4); num(`${w}.float`, H.float, 0, 3);
        if (!Array.isArray(G.at) || G.at.length < 3 || G.at.length > 4) bad(`${w}.gear.at`, "three wheels: right main, left main, nose; and perhaps a tail bumper");
        else {
            G.at.forEach((p, i) => p.forEach((v, k) => num(`${w}.gear.at[${i}][${k}]`, v, -6, 6)));
            if (!(G.at[0][0] > 0 && G.at[1][0] === -G.at[0][0] && G.at[2][2] < 0 && G.at[0][2] > 0)) bad(`${w}.gear.at`, "the mains left and right behind the centre of gravity, the nose wheel ahead of it");
            const keel = Math.min(...H.points.map(p => p.y));
            if (!(G.at.slice(0, 3).every(p => p[1] < keel - 0.1) && G.at.every(p => p[1] + G.fold > keel))) bad(`${w}.gear`, "down, the wheels stand at least 0.1 m below the keel; folded, above it");
            if (!(H.ride < -G.at[0][1] && H.ride > -G.at[0][1] - 0.32)) bad(`${w}.ride`, "the legs must be a little compressed at rest");
        }
        num(`${w}.gear.fold`, G.fold, 0.1, 2); num(`${w}.gear.time`, G.time, 0.2, 10); num(`${w}.gear.cd`, G.cd, 0, 0.1);
        for (const k of ["below", "look", "reach", "shoal", "slow"]) num(`${w}.auto.${k}`, H.auto[k], 0.1, 1000);
        if (G.time * 3 > H.auto.look) bad(`${w}.auto.look`, "the wheels need three times their travel to be sure of being down");
        if (!H.points.some(p => p.bow) || !H.points.some(p => p.aft) || !H.points.some(p => p.sponson) || !H.points.some(p => p.tip)) bad(`${w}.points`, "needs a bow, an afterbody, sponsons and wing tips");
        H.points.forEach((p, i) => { const at = `${w}.points[${i}]`; num(`${at}.x`, p.x, 0.02, 12); num(`${at}.y`, p.y, -3, 3); num(`${at}.z`, p.z, -8, 8); num(`${at}.depth`, p.depth, 0.1, 2); num(`${at}.buoy`, p.buoy, 0, 50000); num(`${at}.plate`, p.plate, 0, 3); num(`${at}.tilt`, p.tilt, 0, 1); });
        // it must float every aircraft that uses it, loaded, with something to spare
        const lift = 2 * H.points.filter(p => !p.tip).reduce((s, p) => s + p.buoy, 0) / 9.81;
        for (const a of users) if (lift < 1.6 * (a.mass + 50 * (BASE.crates + a.crates + 4))) bad(`${w}.points`, `the hull displaces ${Math.round(lift)} kg: too little to carry ${a.name} loaded`);
        for (const k of ["v", "from", "hold", "pitch"]) num(`${w}.rise.${k}`, H.rise[k], 0.01, 1000000); num(`${w}.rise.share`, H.rise.share, 0, 1); if (H.bowMost < H.most) bad(`${w}.bowMost`, "the bow holds the nose up: at least as much as the other plates");
        for (const k of ["skim", "rho", "most", "bowMost", "damp", "hump", "humpV", "skin", "slow", "side", "slam", "dig", "digV", "tipDeep", "lean"]) num(`${w}.${k}`, H[k], 0, 100000);
        num(`${w}.face`, H.face, 0, 1); num(`${w}.slide`, H.slide, 0, 1); num(`${w}.vent[2]`, H.vent[2], 0, 1);
        for (const [k, r] of [["vent", H.vent], ["rudder.slow", H.rudder.slow], ["spray.v", H.spray.v]]) if (!(r[0] >= 0 && r[1] > r[0])) bad(`${w}.${k}`, "from a lower speed to a higher one");
        num(`${w}.rudder.push`, H.rudder.push, 0, 1000); num(`${w}.rudder.least`, H.rudder.least, 0, 10);
        if (!H.hard.length) bad(`${w}.hard`, "what must not hit anything"); H.hard.forEach((h, i) => { str(`${w}.hard[${i}]`, h[0]); for (let k = 1; k < 4; k++) num(`${w}.hard[${i}][${k}]`, h[k], -10, 10); });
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

    // missions: the crate and the landing rewards
    const M = C.missions;
    int("missions.CRATE", M.CRATE, 1, 500);
    const R = M.REWARDS;
    num("missions.REWARDS.newIsland.base", R.newIsland.base, 0); num("missions.REWARDS.newIsland.perIsland", R.newIsland.perIsland, 0);
    for (const k of ["butter", "smooth", "newStrip", "epicIsland", "epicStrip", "repairs"]) num(`missions.REWARDS.${k}`, R[k], 0, 1000);

    // pay: the formula's rates; difficulty points that are never negative; five levels whose multipliers start at 1 and
    // rise, so a harder strip never pays less; the landing's shares; a surface for every surface a strip can have
    const PY = C.pay, PA = PY.PAY;
    num("pay.PAY.base", PA.base, 0, 1000); num("pay.PAY.perKm", PA.perKm, 0, 1000); num("pay.PAY.perKgKm", PA.perKgKm, 1e-6, 10);
    const DF = PY.DIFFICULTY;
    num("pay.DIFFICULTY.long", DF.long, 100, 3000); num("pay.DIFFICULTY.perShort", DF.perShort, 0, 5);
    for (const k of ["slope", "high", "plateau", "cone"]) num(`pay.DIFFICULTY.${k}`, DF[k], 0, 5);
    num("pay.DIFFICULTY.highFrom", DF.highFrom, 0, 2000); num("pay.DIFFICULTY.highMax", DF.highMax, 0, 5);
    num("pay.DIFFICULTY.cross.from", DF.cross && DF.cross.from, 0, 40); num("pay.DIFFICULTY.cross.per", DF.cross && DF.cross.per, 0.5, 40);
    for (const k of Object.keys(C.islands.SURFACES)) if (k !== "rough") num(`pay.DIFFICULTY.surface.${k}`, (DF.surface || {})[k], 0, 5);
    const pl = Object.keys(PY.LEVELS).map(Number);
    if (pl.join() !== "1,2,3,4,5") bad("pay.LEVELS", "must be the five levels 1 to 5");
    pl.forEach((l, i) => {
        const L = PY.LEVELS[l], w = `pay.LEVELS.${l}`;
        str(`${w}.name`, L.name); num(`${w}.mult`, L.mult, 1, 10);
        if (i === 0 && L.mult !== 1) bad(`${w}.mult`, "the easiest level pays ×1");
        if (i && L.mult <= PY.LEVELS[pl[i - 1]].mult) bad(`${w}.mult`, "must be more than the level below's");
    });
    for (const k of ["gentle", "firm", "heavy", "crosswind", "shortField"]) num(`pay.LANDING.${k}`, PY.LANDING[k], 0, 1);
    num("pay.LANDING.crosswindFrom", PY.LANDING.crosswindFrom, 0, 30);
    num("pay.SUGGEST.run", PY.SUGGEST.run, 0.2, 1);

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
    for (const [k, s] of Object.entries({ ...I.GROUNDS, ...I.SURFACES })) { const w = `islands.SURFACES.${k}`; str(`${w}.name`, s.name); num(`${w}.roll`, s.roll, 0.001, 0.5); num(`${w}.brake`, s.brake, 0.05, 1); num(`${w}.bump`, s.bump, 0, 0.2); }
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
        const { GEO, HOME_SEA, CLIMATE, DRAINAGE } = C.geo;
        const finite = (w, o) => { if (typeof o === "number") num(w, o); else if (Array.isArray(o)) o.forEach((v, i) => finite(`${w}[${i}]`, v)); else if (o && typeof o === "object") for (const [k, v] of Object.entries(o)) finite(`${w}.${k}`, v); else if (typeof o !== "string") bad(w, `${JSON.stringify(o)} is not a number`); };
        for (const [k, o] of Object.entries({ GEO, HOME_SEA, CLIMATE, DRAINAGE })) finite(`geo.${k}`, o);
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
        // the drainage grids: the coarse one over the whole planet, the fine one per macro-region (level 2)
        int("geo.DRAINAGE.coarse", DRAINAGE.coarse, 3, 9); int("geo.DRAINAGE.fine", DRAINAGE.fine, DRAINAGE.coarse + 1, 12);
        if (DRAINAGE.fine - DRAINAGE.coarse > 5) bad("geo.DRAINAGE.fine", "at most 5 levels below the coarse grid");
        int("geo.DRAINAGE.runoffUnit", DRAINAGE.runoffUnit, 1, 1000); int("geo.DRAINAGE.lake", DRAINAGE.lake, 1); int("geo.DRAINAGE.lakeMax", DRAINAGE.lakeMax, DRAINAGE.lake);
        for (const k of ["river", "riverPlanet", "lakeDepth", "edge"]) num(`geo.DRAINAGE.${k}`, DRAINAGE[k], 0);
        num("geo.DRAINAGE.wander", DRAINAGE.wander, 0, 0.9);
    }

    // the streamed terrain (data/terrain.js): its lattice, the home sea's cap under the floor, each tier's budgets
    {
        const { HEIGHT, TILES, COLOURS, TIERS: T, PREDICT, PRIORITY, ORIGIN, CURVE } = C.terrain, D = HEIGHT.detail, Hm = HEIGHT.home;
        num("terrain.HEIGHT.detail.wavelength", D.wavelength, 50); int("terrain.HEIGHT.detail.octaves", D.octaves, 1, 8);
        num("terrain.HEIGHT.detail.base", D.base, 0, 50); num("terrain.HEIGHT.detail.perMetre", D.perMetre, 0, 1); num("terrain.HEIGHT.detail.max", D.max, 0, 1000);
        // the generated ground must stay under the floor drawn under the sea, or it would show through the islands' sea
        num("terrain.HEIGHT.home.cap", Hm.cap, -200, TILES.sea - 0.5); num("terrain.HEIGHT.home.clearKm", Hm.clearKm, 1); num("terrain.HEIGHT.home.rise", Hm.rise, 0.1);
        int("terrain.HEIGHT.home.islands", Hm.islands, 1, 200); num("terrain.HEIGHT.home.footprint", Hm.footprint, 1.35, 5); num("terrain.HEIGHT.home.edge", Hm.edge, 0.01);
        int("terrain.TILES.root", TILES.root, 0, 10); int("terrain.TILES.lattice", TILES.lattice, TILES.root + 4, C.world.LEVELS.max); num("terrain.TILES.sea", TILES.sea, -100, 0);
        (Array.isArray(TILES.deepMargin) ? TILES.deepMargin : [NaN]).forEach((v, i) => num(`terrain.TILES.deepMargin[${i}]`, v, 0, 1000));
        num("terrain.TILES.skirt.base", TILES.skirt.base, 0, 100); num("terrain.TILES.skirt.perCell", TILES.skirt.perCell, 0, 5);
        for (const k of ["seabed", "shallows"]) hex(`terrain.COLOURS.${k}`, COLOURS[k]);
        for (const tier of Object.keys(C.scenery.TIERS)) {
            const t = T[tier], w = `terrain.TIERS.${tier}`;
            if (!t) { bad(w, "every graphics tier needs its terrain budgets"); continue; }
            int(`${w}.cells`, t.cells, 4, 64); if (t.cells & (t.cells - 1)) bad(`${w}.cells`, "must be a power of two (the tiles' vertices sit on one lattice)");
            if (TILES.lattice - Math.log2(t.cells) <= TILES.root) bad(`${w}.cells`, "the finest level must be below the root");
            num(`${w}.split`, t.split, 1, 8); num(`${w}.view`, t.view, 30000, 400000); int(`${w}.maxTiles`, t.maxTiles, 16, 4000); int(`${w}.builds`, t.builds, 1, 64);
            int(`${w}.cache`, t.cache, t.maxTiles, 20000); int(`${w}.workers`, t.workers, 0, 8); num(`${w}.mainMs`, t.mainMs, 0.5, 30); num(`${w}.props`, t.props, 0, 4); num(`${w}.propsFar`, t.propsFar, 0, 20000); if (typeof t.shadows !== "boolean") bad(`${w}.shadows`, "is not true or false");
        }
        for (const k of ["lead", "perKm", "maxLead", "near"]) num(`terrain.PREDICT.${k}`, PREDICT[k], 0, 100000);
        num("terrain.PREDICT.ahead", PREDICT.ahead, -1, 1);
        if (JSON.stringify(PRIORITY) !== JSON.stringify(["near", "ahead", "horizon", "airfield", "behind"])) bad("terrain.PRIORITY", "the order world/stream.js fetches in (docs/MASTER_PLAN_WORLD.md 5.2)");
        num("terrain.ORIGIN.homeKm", ORIGIN.homeKm, 50, 3000); num("terrain.ORIGIN.authoredKm", ORIGIN.authoredKm, 0, ORIGIN.homeKm);
        // the floating origin moves every 2 to 5 km (docs/MASTER_PLAN_WORLD.md)
        num("terrain.ORIGIN.shiftKm", ORIGIN.shiftKm, 2, 5);
        num("terrain.CURVE.start", CURVE.start, 0, 20000); num("terrain.CURVE.hazeFrom", CURVE.hazeFrom, 0, 10000); num("terrain.CURVE.hazeScale", CURVE.hazeScale, 100, 100000);
    }

    // the biomes (data/biomes.js): four families, thresholds in order, colours, the detail layers and the plants' kinds,
    // every model one of the scenery's, chances in [0, 1], budgets for every graphics tier
    {
        const { FAMILIES, NAMES, CLIMATE: BC, GROUND: BG, PALETTE, LAYERS, DETAIL, KINDS, PLANTS: BP, UNDER: BU, TIERS: BT, WEATHER: BW } = C.biomes;
        if (JSON.stringify(FAMILIES) !== JSON.stringify(["tropical", "temperate", "boreal", "arid"])) bad("biomes.FAMILIES", "the four families, in the order world/biome.js keeps their weights");
        for (const f of FAMILIES) { str(`biomes.NAMES.${f}`, NAMES[f]); }
        const pos = (w, v, hi = Infinity) => num(w, v, 0, hi);
        pos("biomes.CLIMATE.warp.amp", BC.warp.amp, 1000); pos("biomes.CLIMATE.warp.wavelength", BC.warp.wavelength, 20000); int("biomes.CLIMATE.warp.octaves", BC.warp.octaves, 1, 8);
        pos("biomes.CLIMATE.jitter.temperature", BC.jitter.temperature, 10); pos("biomes.CLIMATE.jitter.aridity", BC.jitter.aridity, 0.6); pos("biomes.CLIMATE.jitter.wavelength", BC.jitter.wavelength, 20000); int("biomes.CLIMATE.jitter.octaves", BC.jitter.octaves, 1, 8);
        for (const k of ["tropical", "boreal", "arid", "coast"]) for (const [q, v] of Object.entries(BC[k])) num(`biomes.CLIMATE.${k}.${q}`, v, -50, 1000);
        for (const k of ["tropical", "boreal", "arid"]) if (!(BC[k].span > 0)) bad(`biomes.CLIMATE.${k}.span`, "must be above 0: the families blend across it");
        if (!(BC.boreal.below + BC.boreal.span < BC.tropical.above - BC.tropical.span)) bad("biomes.CLIMATE", "the boreal blend must end below where the tropical one starts (temperate lies between)");
        if (!(BG.snow.below < BG.treeline.below && BG.treeline.below < BC.boreal.below)) bad("biomes.GROUND", "snow, the treeline and the boreal line must rise");
        if (!(BG.rock.from < BG.rock.full)) bad("biomes.GROUND.rock", "from must be below full");
        for (const f of FAMILIES) {
            const c = BG.cover[f], w = `biomes.GROUND.cover.${f}`;
            if (!c) { bad(w, "every family needs its forest cover"); continue; }
            num(`${w}.cover[0]`, c.cover[0], 0, 1); num(`${w}.cover[1]`, c.cover[1], 0, 1); num(`${w}.a[0]`, c.a[0], 0, 10); num(`${w}.a[1]`, c.a[1], c.a[0], 10);
            for (const k of ["open", "dry", "forest"]) hex(`biomes.PALETTE.${f}.${k}`, PALETTE[f] && PALETTE[f][k]);
        }
        for (const k of ["tundra", "rock", "aridRock", "snow", "beach", "shingle"]) hex(`biomes.PALETTE.${k}`, PALETTE[k]);
        pos("biomes.GROUND.patches.wavelength", BG.patches.wavelength, 1e5); pos("biomes.GROUND.patches.edge", BG.patches.edge, 0.5); pos("biomes.GROUND.variation.amount", BG.variation.amount, 0.5);
        if (LAYERS.length !== 8) bad("biomes.LAYERS", "eight layers: two pictures of four");
        for (const l of LAYERS) if (!(l in C.scenery.GROUND_SETS)) bad(`biomes.LAYERS.${l}`, "not one of the ground sets (data/scenery.js GROUND_SETS)");
        num("biomes.DETAIL.repeat", DETAIL.repeat, 1, 16); if (!Number.isInteger(DETAIL.repeat)) bad("biomes.DETAIL.repeat", "whole repeats a lattice cell, so the tiles' textures meet"); num("biomes.DETAIL.far", DETAIL.far, 1, 32); num("biomes.DETAIL.strength", DETAIL.strength, 0, 2);
        const models = new Set(Object.values(C.scenery.MODELS).flat()), names = KINDS.map(k => k.model);
        unique("biomes.KINDS", names);
        if (KINDS.length > 255) bad("biomes.KINDS", "at most 255 kinds: the tiles keep a byte");
        KINDS.forEach((k, i) => {
            const w = `biomes.KINDS[${i}]`;
            if (!models.has(k.model)) bad(`${w}.model`, `${k.model} is not one of the scenery's models (data/scenery.js MODELS)`);
            if (!["tree", "shrub", "cactus", "rock", "under"].includes(k.kind)) bad(`${w}.kind`, "tree, shrub, cactus, rock or under");
            if (!["cone", "round", "column", "rock"].includes(k.fallback)) bad(`${w}.fallback`, "cone, round, column or rock");
            if (!/^#[0-9a-f]{6}$/i.test(k.colour || "")) bad(`${w}.colour`, "a #rrggbb colour");
            if (!(Array.isArray(k.scale) && k.scale[0] > 0 && k.scale[1] >= k.scale[0])) bad(`${w}.scale`, "[smallest, largest] above 0");
            if (k.sink !== undefined) num(`${w}.sink`, k.sink, 0, 0.8);
            if (k.top !== undefined) num(`${w}.top`, k.top, 1, 100);
            for (const g of ["imp", "impFlat"]) if (k[g] !== undefined && !(Array.isArray(k[g]) && k[g].length === 3 && k[g].every(v => v > 0 && v < 3))) bad(`${w}.${g}`, "three colour gains above 0");
        });
        int("biomes.PLANTS.level", BP.level, C.terrain.TILES.root, C.terrain.TILES.lattice); num("biomes.PLANTS.above", BP.above, -30, 100); num("biomes.PLANTS.slope", BP.slope, 0, 5);
        num("biomes.PLANTS.stand.cell", BP.stand.cell, 2, 200); num("biomes.PLANTS.stand.blend", BP.stand.blend, 0, 100);
        BP.share.forEach((v, i) => { num(`biomes.PLANTS.share[${i}]`, v, 0, 1); if (i && !(v <= BP.share[i - 1])) bad("biomes.PLANTS.share", "must fall level by level (a coarse tile keeps a subset)"); });
        if (BP.share[0] !== 1) bad("biomes.PLANTS.share", "the finest tiles keep every spot (share[0] = 1)");
        const T = C.terrain.TIERS, finest = t => C.terrain.TILES.lattice - Math.log2(T[t].cells);
        for (const t of Object.keys(T)) if (finest(t) - BP.share.length + 1 > BP.level) bad("biomes.PLANTS.share", `needs a share for every level from ${BP.level} to ${finest(t)} (the ${t} tier's finest)`);
        const kindsIn = (w, o) => { if (!o) return; for (const [m, v] of Object.entries(o)) { if (!names.includes(m)) bad(`${w}.${m}`, "not one of KINDS"); num(`${w}.${m}`, v, 0, 100); } };
        for (const f of [...FAMILIES, "tundra"]) {
            const r = BP[f], w = `biomes.PLANTS.${f}`;
            if (!r) { bad(w, "every family (and the tundra) needs its plants"); continue; }
            for (const k of ["forest", "open", "rocks"]) if (r[k] !== undefined) num(`${w}.${k}`, r[k], 0, 1);
            for (const k of ["plants", "openPlants", "coastPlants", "rockKinds"]) { kindsIn(`${w}.${k}`, r[k]); if (r[k]) for (const m of Object.keys(r[k])) { const K = KINDS.find(q => q.model === m); if (K && K.kind === "under") bad(`${w}.${k}.${m}`, "undergrowth belongs in UNDER"); } }
            if (r.stands) { if (!r.stands.length) bad(`${w}.stands`, "at least one"); r.stands.forEach((q, i) => { kindsIn(`${w}.stands[${i}]`, q); if (!Object.values(q).some(v => v > 0)) bad(`${w}.stands[${i}]`, "needs a plant with a weight"); }); }
            if (r.forest && !r.stands && !r.plants) bad(w, "a forest needs its plants or stands");
            for (const k of ["rockKinds"]) if (r[k]) for (const m of Object.keys(r[k])) { const K = KINDS.find(q => q.model === m); if (K && K.kind !== "rock") bad(`${w}.${k}.${m}`, "is not a rock"); }
        }
        // the undergrowth: its spots and clumping, each family's chances, and tables of undergrowth kinds only
        if (!BU) bad("biomes.UNDER", "missing");
        else {
            int("biomes.UNDER.spots", BU.spots, 0, 8); num("biomes.UNDER.clump", BU.clump, 5, 2000);
            for (const f of [...FAMILIES, "tundra"]) {
                const r = BU[f], w = `biomes.UNDER.${f}`;
                if (!r) { bad(w, "every family (and the tundra) needs its undergrowth"); continue; }
                for (const k of ["forest", "open", "edge"]) if (r[k] !== undefined) num(`${w}.${k}`, r[k], 0, 1);
                for (const k of ["plants", "edgePlants", "openPlants"]) {
                    kindsIn(`${w}.${k}`, r[k]);
                    if (r[k]) for (const m of Object.keys(r[k])) { const K = KINDS.find(q => q.model === m); if (K && K.kind !== "under") bad(`${w}.${k}.${m}`, "is not undergrowth (kind under)"); }
                }
            }
        }
        for (const tier of Object.keys(C.scenery.TIERS)) {
            const t = BT[tier], w = `biomes.TIERS.${tier}`;
            if (!t) { bad(w, "every graphics tier needs its plant distances"); continue; }
            num(`${w}.lod0`, t.lod0, 0, 1000); num(`${w}.mesh`, t.mesh, t.lod0, 5000); num(`${w}.rocks`, t.rocks, 0, 10000); num(`${w}.under`, t.under, t.lod0, 2000);
            for (const k of ["shadows", "detailFar"]) if (typeof t[k] !== "boolean") bad(`${w}.${k}`, "true or false");
        }
        for (const f of FAMILIES) { const v = BW[f]; if (!v) { bad(`biomes.WEATHER.${f}`, "every family needs its weather leanings"); continue; } for (const k of ["showers", "haze", "gust"]) num(`biomes.WEATHER.${f}.${k}`, v[k], 0, 5); }
    }

    // weather
    const { WEATHER, FORECAST } = C.weather;
    if (!WEATHER.calm) bad("weather.WEATHER", "calm must be there: the flight tests fly in it");
    for (const [k, W] of Object.entries(WEATHER)) {
        const w = `weather.WEATHER.${k}`;
        str(`${w}.name`, W.name); num(`${w}.vis`, W.vis, 1e-6, 0.002); num(`${w}.base`, W.base, 150, 2000); num(`${w}.spread`, W.spread, 0, 1000);
        num(`${w}.grey`, W.grey, 0, 1); num(`${w}.sun`, W.sun, 0.05, 1); num(`${w}.gust`, W.gust, 0, 3); int(`${w}.nCells`, W.nCells, 0, MAX_CELLS); num(`${w}.therm`, W.therm, 0, 3);
        num(`${w}.turb`, W.turb, 0.2, 8); num(`${w}.cover`, W.cover, 0.3, 2); num(`${w}.tops`, W.tops, 0.3, 3); num(`${w}.cirrus`, W.cirrus, 0, 1); num(`${w}.tall`, W.tall, 0, 1); num(`${w}.towers`, W.towers, 0, 10); num(`${w}.deck`, W.deck, 0, 1); num(`${w}.deckH`, W.deckH, W.base + 100, 6000);
    }
    const CU = C.weather.CUMULUS;
    if (!CU) bad("weather.CUMULUS", "the cumulus need it"); else { num("weather.CUMULUS.overGround", CU.overGround, 100, 2000); num("weather.CUMULUS.ease", CU.ease, 0.01, 5); }
    // the atmosphere (render/atmosphere.js)
    const AT = C.weather.ATMOSPHERE;
    if (!AT) bad("weather.ATMOSPHERE", "the sky needs it");
    else {
        num("weather.ATMOSPHERE.Rg", AT.Rg, 1e5, 1e8); num("weather.ATMOSPHERE.Rt", AT.Rt, AT.Rg + 20000, AT.Rg + 400000);
        for (const k of ["rayleigh", "ozone"]) { if (!Array.isArray(AT[k]) || AT[k].length !== 3) bad(`weather.ATMOSPHERE.${k}`, "three numbers, red, green, blue"); else AT[k].forEach((v, i) => num(`weather.ATMOSPHERE.${k}[${i}]`, v, 0, 100)); }
        if (Array.isArray(AT.rayleigh) && !(AT.rayleigh[0] < AT.rayleigh[1] && AT.rayleigh[1] < AT.rayleigh[2])) bad("weather.ATMOSPHERE.rayleigh", "the air scatters blue most, then green, then red");
        num("weather.ATMOSPHERE.rayleighH", AT.rayleighH, 1000, 20000); num("weather.ATMOSPHERE.mie", AT.mie, 0, 100); num("weather.ATMOSPHERE.mieAbs", AT.mieAbs, 0, 100);
        num("weather.ATMOSPHERE.mieH", AT.mieH, 100, 10000); num("weather.ATMOSPHERE.mieG", AT.mieG, 0, 0.99); num("weather.ATMOSPHERE.ozoneC", AT.ozoneC, 0, 60000); num("weather.ATMOSPHERE.ozoneW", AT.ozoneW, 1000, 60000);
        num("weather.ATMOSPHERE.ms", AT.ms, 0, 4); num("weather.ATMOSPHERE.ground", AT.ground, 0, 1); num("weather.ATMOSPHERE.key", AT.key, 0.05, 0.9); num("weather.ATMOSPHERE.maxExposure", AT.maxExposure, 1, 1000);
        num("weather.ATMOSPHERE.twilight", AT.twilight, 0, 10); num("weather.ATMOSPHERE.saturation", AT.saturation, 0.5, 2);
        for (const k of ["zenith", "horizon"]) if (!/^#[0-9a-f]{6}$/i.test(AT.night && AT.night[k] || "")) bad(`weather.ATMOSPHERE.night.${k}`, "a colour, #rrggbb");
    }
    int("weather.FORECAST.gentleBelow", FORECAST.gentleBelow, 0);
    int("weather.FORECAST.calmBelow", FORECAST.calmBelow, 0);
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
    // the islands' undergrowth: its spacing and clearances, each island type's chances, tables of undergrowth kinds
    // (src/data/biomes.js KINDS of kind "under") only
    {
        const U = SC.UNDERGROWTH, w = "scenery.UNDERGROWTH", under = new Set(C.biomes.KINDS.filter(k => k.kind === "under").map(k => k.model));
        if (!U) bad(w, "missing");
        else {
            num(`${w}.spacing`, U.spacing, 2, 50); num(`${w}.clump`, U.clump, 5, 1000); num(`${w}.above`, U.above, 0, 50); num(`${w}.shore`, U.shore, 0, 200);
            num(`${w}.slope`, U.slope, 1, 89); num(`${w}.bare`, U.bare, 0, 1); num(`${w}.strip`, U.strip, 0, 200); num(`${w}.stripEnd`, U.stripEnd, 0, 500);
            range(`${w}.apron.across`, U.apron.across, -50, 300); range(`${w}.apron.along`, U.apron.along, -300, 300);
            if (!U.default) bad(`${w}.default`, "missing");
            for (const [t, R] of Object.entries(U)) {
                if (typeof R !== "object" || !("forest" in R)) continue;
                for (const k of ["forest", "edge", "open", "dirt"]) num(`${w}.${t}.${k}`, R[k], 0, 0.5);
                for (const k of ["plants", "edgePlants", "openPlants", "dirtPlants"]) { weights(`${w}.${t}.${k}`, R[k], "vegetation"); for (const m of Object.keys(R[k] || {})) if (!under.has(m)) bad(`${w}.${t}.${k}.${m}`, "is not undergrowth (biomes.KINDS of kind under)"); }
            }
        }
    }
    for (const t of ["high", "balanced"]) {
        const T = SC.TIERS[t], w = `scenery.TIERS.${t}`;
        if (!T) { bad(w, "missing"); continue; }
        num(`${w}.lod0`, T.lod0, 1); num(`${w}.mesh`, T.mesh, T.lod0); num(`${w}.whole`, T.whole, T.lod0, T.mesh); num(`${w}.far`, T.far, T.mesh); num(`${w}.density`, T.density, 0.05, 1);
        for (const k of ["rocks", "props", "houses"]) { num(`${w}.${k}.lod0`, T[k].lod0, 1); num(`${w}.${k}.far`, T[k].far, T[k].lod0); }
        if (typeof T.shadows !== "boolean") bad(`${w}.shadows`, "must be true or false");
        if (typeof T.impostorNormals !== "boolean") bad(`${w}.impostorNormals`, "must be true or false");
        if (![256, 512, 1024, 2048].includes(T.ground.size)) bad(`${w}.ground.size`, "must be 256, 512, 1024 or 2048");
        num(`${w}.props.animate`, T.props.animate, 50, T.props.far);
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
    for (const k of ["grass", "gravel", "dirt"]) {
        const L = SC.STRIP_LOOK[k], w = `scenery.STRIP_LOOK.${k}`;
        if (!L) { bad(w, "missing"); continue; }
        if (!/^#[0-9a-f]{6}$/i.test(L.tone)) bad(`${w}.tone`, "must be a colour like #6f8846");
        num(`${w}.ground`, L.ground, 0, 1); num(`${w}.light`, L.light, 0.7, 1.5); num(`${w}.green`, L.green, 0.8, 1.3); num(`${w}.blue`, L.blue, 0.6, 1.3);
        num(`${w}.stripes`, L.stripes, 0, 0.2); num(`${w}.stripeW`, L.stripeW, 2, 20);
        if (!SC.STRIP_SETS[k]) bad(`scenery.STRIP_SETS.${k}`, "missing");
    }
    for (const [p, P] of Object.entries(SC.PLANTS)) { model(`scenery.PLANTS.${p}`, p, SC.MODELS.trees.includes(p) ? "trees" : "vegetation"); num(`scenery.PLANTS.${p}.top`, P.top, 0.5, 60); if (P.lod1 !== undefined && typeof P.lod1 !== "boolean") bad(`scenery.PLANTS.${p}.lod1`, "must be true or false"); if (!Array.isArray(P.imp) || P.imp.length !== 3) bad(`scenery.PLANTS.${p}.imp`, "must be three gains (R, G, B)"); else P.imp.forEach((g, i) => num(`scenery.PLANTS.${p}.imp[${i}]`, g, 0.2, 5)); if (P.impFlat !== undefined) { if (!Array.isArray(P.impFlat) || P.impFlat.length !== 3) bad(`scenery.PLANTS.${p}.impFlat`, "must be three gains (R, G, B)"); else P.impFlat.forEach((g, i) => num(`scenery.PLANTS.${p}.impFlat[${i}]`, g, 0.1, 5)); } }
    num("scenery.BLOOM.share", SC.BLOOM.share, 0, 0.5); num("scenery.BLOOM.cover", SC.BLOOM.cover, 0, 1); num("scenery.BLOOM.farCover", SC.BLOOM.farCover, 0, 1); num("scenery.BLOOM.farDim", SC.BLOOM.farDim, 0.3, 1.5); for (const [k, c] of Object.entries(SC.BLOOM.colours)) c.forEach((v, i) => num(`scenery.BLOOM.colours.${k}[${i}]`, v, i ? 0 : 3.01, 60));
    for (const [p, P] of Object.entries(SC.PLANTS)) if (P.flower && !SC.BLOOM.colours[P.flower]) bad(`scenery.PLANTS.${p}.flower`, "is no colour of BLOOM");
    {
        const T = SC.STANDS, P = p => p in SC.PLANTS, ends = (w, o, last) => { let v = 0; for (const [k, x] of Object.entries(o)) { if (!P(k)) bad(`${w}.${k}`, "is no plant"); if (!(x > v)) bad(`${w}.${k}`, "must end further on than the one before it"); v = x; } if (last ? v !== last : v > 1) bad(w, `must end at ${last || "1 at the most"}`); };
        num("scenery.STANDS.cell", T.cell, 50, 2000); num("scenery.STANDS.blend", T.blend, 0, T.cell); num("scenery.STANDS.thin", T.thin, 0, 1); num("scenery.STANDS.third", T.third, 0, 1); num("scenery.STANDS.hue", T.hue, 0, 1); if (!(T.shades[0] >= 0 && T.shades[1] > T.shades[0] && T.shades[1] <= 1)) bad("scenery.STANDS.shades", "needs two shades, 0 to 1");
        if (!P(T.broad.plant)) bad("scenery.STANDS.broad.plant", "is no plant"); num("scenery.STANDS.broad.chance", T.broad.chance, 0, 1); num("scenery.STANDS.spare.within", T.spare.within, 0, 20); num("scenery.STANDS.spare.top", T.spare.top, 0, 60); if (!(T.broad.scale[0] > 0.1 && T.broad.scale[1] >= T.broad.scale[0] && T.broad.scale[1] < 5)) bad("scenery.STANDS.broad.scale", "needs the least and the most");
        num("scenery.STANDS.giants.cell", T.giants.cell, 40, 1000); num("scenery.STANDS.giants.chance", T.giants.chance, 0, 20); if (!P(T.giants.plant)) bad("scenery.STANDS.giants.plant", "is no plant");
        ends("scenery.STANDS.under", T.under, 1); ends("scenery.STANDS.edge", T.edge, 1); ends("scenery.STANDS.lone", T.lone);
        unique("scenery.STANDS.list", T.list.map(q => q.id));
        for (const q of T.list) { for (const w of ["wide", "beside"]) for (const [k, x] of Object.entries(q[w])) { if (!P(k)) bad(`scenery.STANDS.list.${q.id}.${k}`, "is no plant"); num(`scenery.STANDS.list.${q.id}.${k}`, x, 0.01, 100); } if (!(q.h[1] > q.h[0])) bad(`scenery.STANDS.list.${q.id}.h`, "must be a range"); }
        if (!T.list.some(q => q.h[0] <= 0 && q.h[1] >= 1200)) bad("scenery.STANDS.list", "one stand must grow at every height");
        for (const k of [...new Set([...Object.keys(T.under), ...Object.keys(T.edge), ...T.list.flatMap(q => [...Object.keys(q.wide), ...Object.keys(q.beside)])])]) { const q = T.size[k]; if (!q || !(q[0] > 0.1 && q[1] >= q[0] && q[1] < 5)) bad(`scenery.STANDS.size.${k}`, "must be a range of scales"); }
    }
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
    num("scenery.FORMS.cell", SC.FORMS.cell, 10, 5000);
    for (const [k, L] of Object.entries(SC.FORMS)) if (k !== "cell") {
        if (!SC.PLANTS[k]) bad(`scenery.FORMS.${k}`, "not one of PLANTS");
        L.forEach((T, i) => { for (const [m, v] of Object.entries(T)) { if (!SC.PLANTS[m]) bad(`scenery.FORMS.${k}[${i}].${m}`, "not one of PLANTS"); num(`scenery.FORMS.${k}[${i}].${m}`, v, 0, 100); } });
    }
    rules("FLORA", SC.FLORA, SC.FLORA_TYPES, "vegetation");
    rules("ROCKS", SC.ROCKS, SC.ROCK_TYPES, "rocks");
    for (const [i, A] of SC.AIRFIELD.entries()) {
        const w = `scenery.AIRFIELD[${i}]`;
        model(`${w}.model`, A.model, "airfield"); num(`${w}.across`, A.across, 5, 300); num(`${w}.yaw`, A.yaw ?? 0, -360, 360);
        if (A.fromEnd === undefined) num(`${w}.along`, A.along, -500, 500); else num(`${w}.fromEnd`, A.fromEnd, 0, 500);
    }
    for (const [k, v] of Object.entries(SC.AIRFIELD_LIGHTS)) model(`scenery.AIRFIELD_LIGHTS.${k}`, v, "airfield");
    for (const k of Object.keys(SC.HOUSES)) model(`scenery.HOUSES.${k}`, k, "village");
    for (const [m, at] of Object.entries(C.islands.STEPPING)) if (!(+m >= 0 && +m < C.islands.EASY_NAMES.length) || !(Array.isArray(at) && at.length === 2 && at.every(v => Number.isFinite(v) && Math.abs(v) < 100000))) bad(`islands.STEPPING.${m}`, "a practice island's number and its middle [east, south] in metres");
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
    for (const k of ["refuel", "repair", "upgrades", "aircraft", "loading", "rest"]) if (!SV.SERVICES[k]) bad(`services.SERVICES.${k}`, "missing: the hub needs it");
    for (const [k, v] of Object.entries(SV.SERVICES)) {
        str(`services.SERVICES.${k}.name`, v.name);
        if (v.needs !== null && !fac.includes(v.needs)) bad(`services.SERVICES.${k}.needs`, `${v.needs} is not a facility`);
    }

    // settlements (data/settlements.js): every tier with houses, a strip the starting aircraft can use, surfaces the
    // game knows for every family, facilities the hub knows and models that exist; the house mixes name models
    if (C.settlements) {
        const ST = C.settlements, fams = C.biomes.FAMILIES, surf = Object.keys(C.islands.SURFACES).filter(k => k !== "rough");
        const vill = C.scenery.MODELS.village, air = C.scenery.MODELS.airfield;
        int("settlements.CELLS.level", ST.CELLS.level, 9, 9); int("settlements.CELLS.spots", ST.CELLS.spots, 1, 6); num("settlements.CELLS.margin", ST.CELLS.margin, 0.1, 0.4);
        num("settlements.SUIT.min", ST.SUIT.min, 0, 2); num("settlements.SPACING", ST.SPACING, 1, 8);
        for (const f of fams) { num(`settlements.SUIT.family.${f}`, ST.SUIT.family[f], 0, 2); if (!ST.HOUSES[f]) bad(`settlements.HOUSES.${f}`, "missing"); if (!ST.NAMES[f] || !ST.NAMES[f].a.length || !ST.NAMES[f].b.length) bad(`settlements.NAMES.${f}`, "needs first parts and endings"); }
        if (JSON.stringify([...ST.ORDER].sort()) !== JSON.stringify(Object.keys(ST.TIERS).sort())) bad("settlements.ORDER", "must list every tier once");
        for (const [k, T] of Object.entries(ST.TIERS)) {
            const w = `settlements.TIERS.${k}`;
            str(`${w}.name`, T.name); int(`${w}.houses[0]`, T.houses[0], 0, 40); int(`${w}.houses[1]`, T.houses[1], T.houses[0], 40);
            // the shortest strip of a tier is still long enough for the starting aircraft, light, on its worst surface
            num(`${w}.strip.len[0]`, T.strip.len[0], 380, 1500); num(`${w}.strip.len[1]`, T.strip.len[1], T.strip.len[0], 1500); num(`${w}.strip.hw`, T.strip.hw, 6, 25);
            for (const f of fams) if (!surf.includes(T.surfaces[f])) bad(`${w}.surfaces.${f}`, `${T.surfaces[f]} is not a strip surface`);
            T.facilities.forEach(f => { if (!fac.includes(f)) bad(`${w}.facilities`, `${f} is not a facility`); });
            if (!T.facilities.includes("fuel")) bad(`${w}.facilities`, "every strip has fuel: a hop out must be a hop back");
            T.buildings.forEach(m => { if (!air.includes(m)) bad(`${w}.buildings`, `${m} is not an airfield model`); });
            (T.extras || []).forEach(m => { if (!vill.includes(m)) bad(`${w}.extras`, `${m} is not a village model`); });
            if (T.minScore !== undefined) num(`${w}.minScore`, T.minScore, ST.SUIT.min, 3);
        }
        for (const [f, mix] of Object.entries(ST.HOUSES)) for (const [m, v] of Object.entries(mix)) { if (!vill.includes(m)) bad(`settlements.HOUSES.${f}.${m}`, "is not a village model"); num(`settlements.HOUSES.${f}.${m}`, v, 0, 10); }
        const SP = ST.STRIP;
        num("settlements.STRIP.maxCut", SP.maxCut, 1, 60); num("settlements.STRIP.maxSlope", SP.maxSlope, 0, 0.03); num("settlements.STRIP.blend", SP.blend, 20, 400);
        // the levelled ground and its blend stay inside the cell's margin, so no strip reaches a neighbouring cell
        const reach = Math.max(...Object.values(ST.TIERS).map(T => T.strip.len[1] / 2)) + SP.pad.ends + SP.blend, cell = 4096000 / 512;
        if (reach > ST.CELLS.margin * cell * 1.4) bad("settlements.CELLS.margin", `a strip's levelled ground reaches ${Math.round(reach)} m from its middle: keep the spots further from the cell's edge`);
        num("settlements.WIND.min", ST.WIND.min, 0, 10); num("settlements.WIND.max", ST.WIND.max, ST.WIND.min, 15);
        num("settlements.REGION.km", ST.REGION.km, 20, 400);
        for (const t of ["high", "balanced"]) { num(`settlements.DETAIL.${t}`, ST.DETAIL[t], 500, 10000); num(`settlements.DETAIL.smallByDay.${t}`, ST.DETAIL.smallByDay[t], 100, ST.DETAIL[t]); }
    }

    // bases: a business kind for every settlement tier, an island's strip and a practice strip, each either for sale
    // (a price and a demand) or not (with why); prices and incomes in range; upgrades with ids, one price and one
    // effect each (a facility that exists, a building the airfield has, lights, or income); repositioning's rates
    const BS = C.bases;
    if (BS) {
        const kinds = [...Object.keys(C.settlements.TIERS), "island", "practice"];
        for (const k of kinds) if (!BS.KINDS[k]) bad(`bases.KINDS.${k}`, "missing: every kind of strip needs one");
        for (const [k, K] of Object.entries(BS.KINDS)) {
            const w = `bases.KINDS.${k}`;
            if (!kinds.includes(k)) bad(w, "is not a settlement tier, island or practice");
            if (K.sale === false) str(`${w}.why`, K.why);
            else { num(`${w}.price`, K.price, 0.1, 10); num(`${w}.demand`, K.demand, 0, 10); if (K.far !== undefined) { num(`${w}.far`, K.far, 0, 0.5); num(`${w}.floor`, K.floor, 0, 1); } }
        }
        if (BS.KINDS.island && BS.KINDS.island.sale === false) bad("bases.KINDS.island", "Home Key is an island's strip: owned from the start, so islands must be ownable");
        num("bases.PRICE.base", BS.PRICE.base, 0, 100000); num("bases.PRICE.perM", BS.PRICE.perM, 0, 100); int("bases.PRICE.round", BS.PRICE.round, 1, 1000); num("bases.PRICE.sell", BS.PRICE.sell, 0, 1);
        for (const f of fac) num(`bases.PRICE.facility.${f}`, (BS.PRICE.facility || {})[f], 0, 100000);
        num("bases.INCOME.base", BS.INCOME.base, 0, 1000); num("bases.UPKEEP.base", BS.UPKEEP.base, 0, 1000); num("bases.UPKEEP.perFacility", BS.UPKEEP.perFacility, 0, 1000);
        num("bases.BONUS.share", BS.BONUS.share, 0, 1); int("bases.MAX_FIXES", BS.MAX_FIXES, 1, BS.FIXES.length);
        // ownership is a trade-off: the quietest kind for sale costs more than it earns, the busiest earns more
        const nets = Object.values(BS.KINDS).filter(K => K.sale !== false).map(K => Math.round(BS.INCOME.base * K.demand) - BS.UPKEEP.base - BS.UPKEEP.perFacility);
        if (!(Math.min(...nets) < 0 && Math.max(...nets) > 0)) bad("bases.KINDS", "some strips for sale must lose money a delivery (with one facility) and some make it: ownership is a trade-off");
        unique("bases.FIXES ids", BS.FIXES.map(f => f.id));
        const models = C.scenery.AIRFIELD.map(A => A.model);
        for (const F of BS.FIXES) {
            const w = `bases.FIXES.${F.id}`;
            if (!/^[a-z][a-z0-9]*$/.test(F.id)) bad(w, "ids are lower-case letters and digits (saves store them)");
            str(`${w}.name`, F.name); str(`${w}.desc`, F.desc); int(`${w}.cost`, F.cost, 1, 100000); int(`${w}.upkeep`, F.upkeep, 0, 1000);
            if (F.adds !== undefined && !fac.includes(F.adds)) bad(`${w}.adds`, `${F.adds} is not a facility`);
            if (F.model !== undefined && !models.includes(F.model)) bad(`${w}.model`, `${F.model} is not one of the airfield's buildings`);
            if (F.income !== undefined) int(`${w}.income`, F.income, 1, 1000);
            if ([F.adds, F.lights, F.income].filter(v => v !== undefined && v !== false).length !== 1) bad(w, "an upgrade has one effect: adds a facility, lights, or income");
        }
        const R = BS.REPOSITION;
        num("bases.REPOSITION.base", R.base, 0, 10000); num("bases.REPOSITION.perKm", R.perKm, 0, 100); int("bases.REPOSITION.round", R.round, 1, 100);
        num("bases.REPOSITION.hours", R.hours, 0, 12); num("bases.REPOSITION.kmh", R.kmh, 50, 1000); int("bases.REPOSITION.log", R.log, 1, 200);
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

    // the ground cover (data/groundcover.js): kinds with sane sizes and colours, sets that name real kinds, the
    // islands' and biomes' sets real sets, the tiers' radius, spacing and caps within what a phone can draw
    if (C.groundcover) {
        const { KINDS: GK, SETS: GS, ISLAND_SETS: GI, BIOME_SETS: GB, RULES: GR, TIERS: GT, SWAY: GW, HEADS: GH } = C.groundcover;
        const models = new Set(C.scenery.MODELS.vegetation);
        const range = (w, r, lo, hi) => { if (!Array.isArray(r) || r.length !== 2) return bad(w, "must be [lo, hi]"); num(`${w}[0]`, r[0], lo, hi); num(`${w}[1]`, r[1], r[0], hi); };
        for (const [k, K] of Object.entries(GK)) {
            const w = `groundcover.KINDS.${k}`;
            range(`${w}.height`, K.height, 0.05, 3); range(`${w}.width`, K.width, 0.05, 3); num(`${w}.lean`, K.lean, 0, 1);
            for (const c of ["foot", "tip"]) { if (!Array.isArray(K[c]) || K[c].length !== 2) bad(`${w}.${c}`, "must be two colours"); else K[c].forEach((v, i) => hex(`${w}.${c}[${i}]`, v)); }
            if (K.head) { if (!K.head.colours || !K.head.colours.length) bad(`${w}.head.colours`, "needs a colour"); else K.head.colours.forEach((v, i) => hex(`${w}.head.colours[${i}]`, v)); range(`${w}.head.size`, K.head.size, 0.01, 0.4); if (!(GH || []).includes(K.head.shape)) bad(`${w}.head.shape`, `one of ${(GH || []).join(", ")}`); }
            if (K.model !== undefined) {
                if (!models.has(K.model)) bad(`${w}.model`, `${K.model} is not one of the scenery's models (data/scenery.js MODELS)`);
                if (!Array.isArray(K.tint) || K.tint.length !== 2) bad(`${w}.tint`, "a model needs two tints [a, b]"); else K.tint.forEach((v, i) => hex(`${w}.tint[${i}]`, v));
                num(`${w}.ground`, K.ground || 0, 0, 1);
            } else if (K.tint !== undefined || K.ground !== undefined) bad(w, "tint and ground are for models");
        }
        const kindsOf = (w, t) => { for (const [k, v] of Object.entries(t || {})) { if (!GK[k]) bad(`${w}.${k}`, "is not a kind"); num(`${w}.${k}`, v, 0, 100); } };
        for (const [s, S] of Object.entries(GS)) {
            const w = `groundcover.SETS.${s}`;
            num(`${w}.density`, S.density, 0, 1); kindsOf(`${w}.kinds`, S.kinds); kindsOf(`${w}.bloom`, S.bloom);
            if (!Object.keys(S.kinds || {}).length) bad(`${w}.kinds`, "needs a kind");
            num(`${w}.flowers`, S.flowers || 0, 0, 5); num(`${w}.patch`, S.patch, 1, 200); num(`${w}.drift`, S.drift || 0, 0, 1); num(`${w}.shore`, S.shore || 0, 0, 1);
            for (const k of Object.keys(S.bloom || {})) if (GK[k] && !GK[k].head) bad(`${w}.bloom.${k}`, "a flower kind needs heads");
        }
        for (const [t, m] of Object.entries(GI)) for (const slot of ["grass", "forest", "dirt"]) if (!GS[m[slot]]) bad(`groundcover.ISLAND_SETS.${t}.${slot}`, `${m[slot]} is not a set`);
        for (const f of C.biomes.FAMILIES) for (const k of ["open", "forest"]) if (!GB[f] || !GS[GB[f][k]]) bad(`groundcover.BIOME_SETS.${f}.${k}`, "is not a set");
        for (const f of C.biomes.FAMILIES) if (GB[f] && GB[f].forestFrom !== undefined) range(`groundcover.BIOME_SETS.${f}.forestFrom`, GB[f].forestFrom, 0, 1);
        if (!GS[GB.tundra]) bad("groundcover.BIOME_SETS.tundra", "is not a set");
        num("groundcover.RULES.strip", GR.strip, 0, 50); num("groundcover.RULES.stripEnd", GR.stripEnd, 0, 200); num("groundcover.RULES.above", GR.above, 0, 10);
        num("groundcover.RULES.slope", GR.slope, 0.05, 3); num("groundcover.RULES.bare", GR.bare, 0, 1); range("groundcover.RULES.shore", GR.shore, 0, 30);
        if (!GK.reeds || !GK.reeds.model) bad("groundcover.KINDS.reeds", "the shore's reeds: a kind with a model");
        range("groundcover.RULES.apron.across", GR.apron.across, -50, 300); range("groundcover.RULES.apron.along", GR.apron.along, -300, 300);
        for (const t of ["high", "balanced"]) {
            const T = GT[t], w = `groundcover.TIERS.${t}`;
            if (!T) { bad(w, "missing"); continue; }
            num(`${w}.radius`, T.radius, 10, 250); num(`${w}.fade`, T.fade, 0.05, 1); num(`${w}.spacing`, T.spacing, 0.5, 8); num(`${w}.ceiling`, T.ceiling, 10, 500); int(`${w}.max`, T.max, 100, 60000);
            num(`${w}.near`, T.near, 0, T.radius * (1 - T.fade)); num(`${w}.share`, T.share, 0.05, 1); num(`${w}.lod0`, T.lod0, 0, T.radius);
            if (!(T.models === true || T.models === false || (Array.isArray(T.models) && T.models.every(m => Object.values(GK).some(K => K.model === m))))) bad(`${w}.models`, "true, false or a list of the kinds' models");
        }
        if (GT.balanced && GT.high && (GT.balanced.max > GT.high.max || GT.balanced.radius > GT.high.radius)) bad("groundcover.TIERS.balanced", "must draw no more than High");
        for (const k of ["amount", "strength", "calm", "gust", "plants"]) num(`groundcover.SWAY.${k}`, GW[k], 0, 100);
    }

    // the scanned surfaces (render/surfaces.js) and where they are used
    {
        const { SURFACES: SF, TIERS: ST, ISLE_LAYERS, ISLE_TINTS, CLIFFS, LAND_LAYERS, LAND_LOOK, STRIP_LAYERS, BARKS, TRUNKS, GRADE, COVER_TINT, TREE_TINTS, GRASS_TONES, GRASS_BALANCED, SOIL_TONE, ASPHALT, SHADE } = C.surfaces;
        for (const [n, s] of Object.entries(SF)) {
            const w = `surfaces.SURFACES.${n}`;
            num(`${w}.m`, s.m, 0.3, 60); num(`${w}.rough`, s.rough, 0, 1); num(`${w}.ao`, s.ao, 0.2, 1); num(`${w}.height`, s.height, 0, (s.big ? 6 : 1)); num(`${w}.heightMean`, s.heightMean, 0, 1);
            // no ground on Earth is darker than charcoal or brighter than fresh snow
            if (!Array.isArray(s.avg) || s.avg.length !== 3) bad(`${w}.avg`, "needs red, green and blue"); else s.avg.forEach((v, i) => num(`${w}.avg[${i}]`, v, 0.02, 0.9));
        }
        const known = (w, n) => { if (!SF[n]) bad(w, `${n} is not a surface`); };
        for (const type of Object.keys(C.islands.TYPES)) for (const slot of C.scenery.SLOTS) { const l = (ISLE_LAYERS[type] || {})[slot], at = `surfaces.ISLE_LAYERS.${type}.${slot}`; if (!Array.isArray(l) || !l.length || l.length > 2) bad(at, "one or two surfaces"); else l.forEach(n => known(at, n)); }
        for (const [type, t] of Object.entries(ISLE_TINTS)) for (const [slot, c] of Object.entries(t)) { const at = `surfaces.ISLE_TINTS.${type}.${slot}`; if (!(ISLE_LAYERS[type] || {})[slot] || !Array.isArray(c) || c.length !== 3) bad(at, "three multipliers for a slot of that type"); else c.forEach(v => num(at, v, 0, 2)); }
        CLIFFS.forEach((n, i) => known(`surfaces.CLIFFS[${i}]`, n));
        if (LAND_LAYERS.length !== C.biomes.LAYERS.length) bad("surfaces.LAND_LAYERS", "one for each of biomes.LAYERS");
        LAND_LAYERS.forEach((l, i) => { if (l.scan !== null) known(`surfaces.LAND_LAYERS[${i}].scan`, l.scan); if (!/^#[0-9a-f]{6}$/.test(l.colour)) bad(`surfaces.LAND_LAYERS[${i}].colour`, "a colour, #rrggbb"); });
        for (const k of ["pull", "near"]) num(`surfaces.LAND_LOOK.${k}`, LAND_LOOK[k], 0, 1);
        if (!(LAND_LOOK.from >= 0 && LAND_LOOK.to > LAND_LOOK.from)) bad("surfaces.LAND_LOOK", "from, then to, in metres");
        for (const k of ["wideFrom", "fine"]) (LAND_LOOK[k] || []).length === 2 ? LAND_LOOK[k].forEach(v => num(`surfaces.LAND_LOOK.${k}`, v, 1, 5000)) : bad(`surfaces.LAND_LOOK.${k}`, "two distances in metres");
        for (const k of ["big", "wide"]) num(`surfaces.LAND_LOOK.${k}`, LAND_LOOK[k], 1, 100);
        for (const [k, n] of Object.entries(STRIP_LAYERS)) known(`surfaces.STRIP_LAYERS.${k}`, n);
        for (const [k, n] of Object.entries(BARKS)) known(`surfaces.BARKS.${k}`, n);
        TRUNKS.kinds.forEach((k, i) => { const w = `surfaces.TRUNKS.kinds[${i}]`; known(w, k.scan); for (const c of ["colour", "top"]) if (k[c] || c === "colour") k[c].length === 3 ? k[c].forEach(v => num(`${w}.${c}`, v, 0.005, 0.8)) : bad(`${w}.${c}`, "red, green, blue"); num(`${w}.moss`, k.moss, 0, 2); num(`${w}.lichen`, k.lichen, 0, 1); num(`${w}.size`, k.size ?? 1, 0.1, 4); });
        for (const [k, l] of Object.entries(TRUNKS.of)) if (![1, 4].includes(l.length) || l.some(i => !TRUNKS.kinds[i])) bad(`surfaces.TRUNKS.of.${k}`, "one kind, or one for each of its picture's four columns");
        if (TRUNKS.shape.sides[TRUNKS.shape.sides.length - 1][0] !== 0 || TRUNKS.shape.sides.some(([r, n], i, a) => n < 4 || n > 40 || (i && r >= a[i - 1][0]))) bad("surfaces.TRUNKS.shape.sides", "from the thickest limb down to 0, 4 to 40 corners");
        for (const t of ["high", "balanced"]) { int(`surfaces.TIERS.${t}.size`, ST[t].size, 128, 2048); num(`surfaces.TIERS.${t}.far`, ST[t].far, 50, 10000); }
        if (ST.balanced.size > 512 || ST.balanced.data) bad("surfaces.TIERS.balanced", "a phone fetches the 512² colour and height only");
        int("surfaces.GRADE.size", GRADE.size, 8, 64); num("surfaces.GRADE.shoulder", GRADE.shoulder, 0.4, 0.95); num("surfaces.GRADE.top", GRADE.top, 0.9, 1); num("surfaces.GRADE.toe", GRADE.toe, 0, 0.1);
        for (const k of ["contrast", "greens", "greenHue", "blues"]) num(`surfaces.GRADE.${k}`, GRADE[k], 0, 1);
        num("surfaces.ASPHALT.contrast", ASPHALT.contrast, 0, 5); num("surfaces.ASPHALT.grain", ASPHALT.grain, 0, 8); num("surfaces.ASPHALT.fine", ASPHALT.fine, 0.05, 1); num("surfaces.ASPHALT.near", ASPHALT.near, 5, 500);
        for (const [k, hi] of [["ground", 1], ["least", 1], ["dusk", 20], ["lessBlue", 1], ["goldSun", 2]]) num(`surfaces.SHADE.${k}`, SHADE[k], 0, hi);
        num("surfaces.GRADE.sat", GRADE.sat, 0, 2);
        // the real look (High and Ultra): the hills' shape, and the big scans with their colours on the islands, the mainland,
        // the mountain islands and the strips
        {
            const { RELIEF, HELD, REAL, PLAIN, MOUNTAIN, PAVED } = C.surfaces, rgb = (at, c, top = 2.5) => { if (!Array.isArray(c) || c.length !== 3 || !c.every(v => typeof v === "number" && v >= 0 && v <= top)) bad(at, "a linear colour, three numbers"); };
            const big = (at, l) => (Array.isArray(l) && l.length ? l : [null]).forEach((n, i) => { if (!SF[n] || !SF[n].big) bad(`${at}.scans[${i}]`, `${n} is not a big scan`); });
            for (const t of ["high", "balanced"]) num(`surfaces.TIERS.${t}.relief`, ST[t].relief, 0, 20);
            num("surfaces.HELD.out", HELD.out, 0.2, 5); num("surfaces.HELD.back", HELD.back, 0, 1); num("surfaces.HELD.steep[1]", HELD.steep[1], 0, 1); num("surfaces.HELD.steep[0]", HELD.steep[0], HELD.steep[1], 1);
            for (const type of Object.keys(C.islands.TYPES)) {
                const R = RELIEF[type], at = `surfaces.RELIEF.${type}`; rgb(`surfaces.REAL.rock.${type}`, REAL.rock[type]);
                if (!R) { bad(at, "missing"); continue; }
                num(`${at}.full`, R.full, 0, 1); num(`${at}.from`, R.from, R.full, 1); for (const k of ["butt", "high", "bed", "ledge", "block", "out"]) num(`${at}.${k}`, R[k], 0.1, 200);
            }
            big("surfaces.REAL", REAL.scans); big("surfaces.PLAIN", PLAIN.scans); big("surfaces.MOUNTAIN", MOUNTAIN.scans);
            for (const k of ["dark", "rust", "lichen", "moss"]) rgb(`surfaces.REAL.${k}`, REAL[k]); REAL.turf.forEach((c, i) => rgb(`surfaces.REAL.turf[${i}]`, c));
            for (const k of ["straw", "earth", "bed", "bush", "dryBush", "pavement", "snow", "fell"]) rgb(`surfaces.PLAIN.${k}`, PLAIN[k], 1); PLAIN.trees.forEach((c, i) => rgb(`surfaces.PLAIN.trees[${i}]`, c));
            num("surfaces.PLAIN.crown", PLAIN.crown, 1, 50); num("surfaces.PLAIN.bushes.size", PLAIN.bushes.size, 0.5, 20); if (!(PLAIN.canopy[1] > PLAIN.canopy[0])) bad("surfaces.PLAIN.canopy", "from, then to, in metres");
            for (const [k, v] of Object.entries(PLAIN.pale)) num(`surfaces.PLAIN.pale.${k}`, v, 0.1, 1);
            MOUNTAIN.rock.forEach((c, i) => rgb(`surfaces.MOUNTAIN.rock[${i}]`, c)); for (const k of ["stain", "rust", "lichen", "moss", "fern"]) rgb(`surfaces.MOUNTAIN.${k}`, MOUNTAIN[k]);
            if (!(MOUNTAIN.bare.length === 2 && MOUNTAIN.bare[0] > MOUNTAIN.bare[1] && MOUNTAIN.bare[1] > 0 && MOUNTAIN.bare[0] < 1)) bad("surfaces.MOUNTAIN.bare", "from, then steeper: the normal's up, 1 to 0");
            MOUNTAIN.sizes.forEach((s, i, l) => { if (i && !(s.k > l[i - 1].k && s.to > l[i - 1].to)) bad(`surfaces.MOUNTAIN.sizes[${i}]`, "each larger, and further, than the last"); });
            for (const k of ["new", "old", "tar", "paint", "rubber", "dust", "weed"]) rgb(`surfaces.PAVED.${k}`, PAVED[k], 1); num("surfaces.PAVED.worn", PAVED.worn, 0, 0.5); num("surfaces.PAVED.patches", PAVED.patches, 0, 1);
        }
        // the wear on what is built and flown
        {
            const W = C.wear.WEAR; for (const [k, c] of Object.entries(W.colours)) if (c.length !== 3 || !c.every(v => v >= 0 && v <= 1)) bad(`wear.colours.${k}`, "a linear colour, three numbers");
            for (const [k, v] of Object.entries(W.craft)) num(`wear.craft.${k}`, v, 0, 1);
            for (const [k, kind] of Object.entries(W.kinds)) if (!W.built[kind]) bad(`wear.kinds.${k}`, `${kind} is not a kind of surface`);
        }
        // the sea's small waves
        C.sea.SEA.small.tiles.forEach((t, i) => { const at = `sea.small.tiles[${i}]`; int(`${at}.per`, t.per, 1, 4096); int(`${at}.n`, t.n, 1, 128); num(`${at}.fan`, t.fan, 0.1, 3.2); num(`${at}.share`, t.share, 0, 1); if (!(t.len[1] > t.len[0] && t.len[0] > 0)) bad(`${at}.len`, "from, then to, in metres"); });
        // the blades of grass
        for (const [k, b] of Object.entries(C.groundcover.BLADES)) { const at = `groundcover.BLADES.${k}`; if (!C.groundcover.KINDS[k] && !Object.values(C.groundcover.KINDS).some(q => [q.model, ...(q.models || [])].includes(k))) bad(at, "is not a kind of ground cover, or a model of one"); int(`${at}.near`, b.near, 1, 400); int(`${at}.far`, b.far, 1, b.near); num(`${at}.width`, b.width, 0.0005, 0.05); num(`${at}.tight`, b.tight, 0, 2); num(`${at}.old`, b.old, 0, 1); }
        for (const t of ["high", "balanced"]) if (typeof C.groundcover.TIERS[t].blades !== "boolean") bad(`groundcover.TIERS.${t}.blades`, "must be true or false");
        for (const [w, l] of [["GRADE.warm", GRADE.warm], ["GRADE.cool", GRADE.cool], ["COVER_TINT", COVER_TINT], ["GRASS_BALANCED", GRASS_BALANCED], ["SOIL_TONE", SOIL_TONE], ["ASPHALT.tint", ASPHALT.tint], ["SHADE.tint", SHADE.tint], ...GRASS_TONES.map((l, i) => [`GRASS_TONES[${i}]`, l]), ...TREE_TINTS.map((l, i) => [`TREE_TINTS[${i}]`, l])]) l.forEach((v, i) => num(`surfaces.${w}[${i}]`, v, 0.2, 2));
    }
    // the authored islands
    {
        const { ISLES, TIERS: ET, BUILD } = C.epic, OPS = ["coast", "crown", "horn", "flutes", "rough", "rolls", "bands", "hollow", "stack", "pillars", "fin", "table", "ridge", "cut", "plate", "drift", "crack", "tilt", "dome", "crest", "edge", "bench", "cone", "cinder", "flow", "atoll", "isles", "dunes", "erg", "spit", "flat", "trough", "glacier", "gully", "gorge", "wadis"];
        num("epic.BUILD.near", BUILD.near, 5000, 60000); num("epic.BUILD.drop", BUILD.drop, BUILD.near + 1000, 90000); num("epic.BUILD.always", BUILD.always, 3000, BUILD.near); num("epic.BUILD.haze", BUILD.haze, 0.00003, 0.0003); num("epic.BUILD.least", BUILD.least, 0.001, 0.2); num("epic.BUILD.ahead", BUILD.ahead, 1, 11); num("epic.BUILD.lean", BUILD.lean, 0, 20000);
        unique("epic.ISLES", ISLES.map(i => i.key)); unique("epic.ISLES.n", ISLES.map(i => i.n));
        for (const [k, L] of Object.entries(C.surfaces.LANDS)) for (const s of [...L.rocks, L.scree, L.earth, L.floor, L.grass]) if (!C.surfaces.SURFACES[s.scan]) bad(`surfaces.LANDS.${k}`, `${s.scan} is not a surface`);
        for (const I of ISLES) {
            const w = `epic.${I.key}`, pt = (k, a, n = 2) => { if (!Array.isArray(a) || a.length < n) return bad(k, `needs ${n} numbers`); a.forEach((v, i) => num(`${k}[${i}]`, v, i < 2 || a.length > 3 ? -I.R : -1e4, 1e4)); };
            // (the open plains' thickets, src/world/epicgen.js)
            if (I.tunnel) { num(`${w}.tunnel[0]`, I.tunnel[0], 5, 200); num(`${w}.tunnel[1]`, I.tunnel[1], 5, 200); if (!I.relief.some(o => o.op === "cut")) bad(`${w}.tunnel`, "no canyon to keep open"); }
            if (I.woods && I.woods.stand !== undefined && I.woods.stand !== "umbrella") bad(`${w}.woods.stand`, "is no kind of wood");
            for (const [k, g] of ((I.woods || {}).plains || []).entries()) { pt(`${w}.woods.plains[${k}]`, g, 3); num(`${w}.woods.plains[${k}].r`, g[2], 20, 2000); }
            const ring = (k, r, cols, lo, hi) => { if (!Array.isArray(r) || r.length < 3) return bad(k, "a ring needs three points or more"); r.forEach((p, i) => { num(`${k}[${i}].bearing`, p[0], i ? r[i - 1][0] + 1 : 0, 359); for (let c = 1; c <= cols; c++) num(`${k}[${i}][${c}]`, p[c], c === 1 ? lo : -50, c === 1 ? hi : 2500); }); };
            const path = (k, P, n) => { if (!Array.isArray(P) || P.length < 2) return bad(k, "a path needs two points or more"); P.forEach((p, i) => { if (p.length !== n) bad(`${k}[${i}]`, `needs ${n} numbers`); p.forEach((v, c) => num(`${k}[${i}][${c}]`, v, c < 2 ? -I.R : -60, c < 2 ? I.R : 3000)); }); };
            if (!/^[a-z][a-z0-9]*$/.test(I.key)) bad(w, "keys are lower-case letters and digits (saves store them)");
            str(`${w}.name`, I.name); str(`${w}.blurb`, I.blurb); int(`${w}.n`, I.n, 900, 1099); int(`${w}.seed`, I.seed, 1, 1e6); num(`${w}.R`, I.R, 1000, 9000); num(`${w}.top`, I.top, 50, 2000); num(`${w}.at[0]`, I.at[0], -9e4, 9e4); num(`${w}.at[1]`, I.at[1], -9e4, 9e4);
            if (!C.islands.TYPES[I.type]) bad(`${w}.type`, `${I.type} is not an island type`);
            // the shapes with parts of their own: every number they need is there, heights and lengths within reason
            const NEEDS = { drift: ["x", "z", "long", "wide", "h"], crack: ["x", "z", "r", "gully", "size", "above"], tilt: ["x", "z", "back", "face", "wide", "side"], dome: ["x", "z", "h", "r"], edge: ["x", "z", "out", "half", "block", "drop", "ease"], bench: ["ease"], cone: ["x", "z", "floor", "inner"], cinder: ["x", "z", "top", "mouth", "deep", "slope"], flow: [], atoll: ["deep"], dunes: ["from", "len", "high", "in"], erg: ["from"], flat: ["level"], trough: ["wall", "foot", "out", "shelf"], glacier: ["bulge", "deep"], gully: ["out", "scale", "deep", "from", "to", "fan"] };
            I.relief.forEach((o, i) => {
                const k = `${w}.relief[${i}]`, list = (n, a, least, most) => { if (!Array.isArray(a) || !a.length) return bad(`${k}.${n}`, "missing"); a.forEach((p, j) => { if (!Array.isArray(p) || p.length !== least) bad(`${k}.${n}[${j}]`, `needs ${least} numbers`); else p.forEach((v, q) => num(`${k}.${n}[${j}][${q}]`, v, -I.R, most)); }); };
                for (const n of NEEDS[o.op] || []) num(`${k}.${n}`, o[n], n === "x" || n === "z" ? -I.R : 0, I.R);
                if (o.op === "flat") list("knolls", o.knolls, 4, I.R); if (o.op === "dunes") list("clear", o.clear, 3, I.R); if (o.op === "erg") { list("clear", o.clear, 3, I.R); list("stars", o.stars, 6, I.R); list("barchans", o.barchans, 4, I.R); list("walls", o.walls, 5, I.R); } if (o.op === "spit" && !o.path) bad(`${k}.path`, "missing"); if (o.op === "atoll") { list("bank", [o.bank], 2, I.R); list("hole", [o.hole], 3, I.R); list("lane", [o.lane], 5, I.R); } if (o.op === "isles") list("at", o.at, 4, I.R);
                if (o.op === "crack") list("ledge", [o.ledge], 2, 1000);
                if (o.op === "tilt") { list("slope", o.slope, 2, I.R); if (o.slope) o.slope.forEach((p, j) => { if (j && p[0] <= o.slope[j - 1][0]) bad(`${k}.slope[${j}]`, "is not further down than the one before"); }); }
                if (o.op === "dome") { list("humps", o.humps, 4, I.R); list("crown", [o.crown], 2, I.R); }
                if (o.crag) { const g = o.crag; for (const n of ["cap", "pow", "gully", "fine"]) num(`${k}.crag.${n}`, g[n], n === "pow" ? 1 : 0, 3000); list("crag.ledge", [g.ledge], 3, 1000); list("crag.arms", g.arms, 2, 360); list("crag.tops", g.tops, 4, 3000); if (g.cap > o.h) bad(`${k}.crag.cap`, "stands over the summit"); }
            });
            if (I.relief[0].op !== "coast" && I.relief[0].op !== "atoll") bad(`${w}.relief`, "starts with the coast");
            I.relief.forEach((o, i) => { const k = `${w}.relief[${i}]`; if (!OPS.includes(o.op)) bad(k, `${o.op} is not a building block`); if (o.ring) ring(`${k}.ring`, o.ring, 2, 50, I.R); if (o.path) path(`${k}.path`, o.path, 4); if (o.x !== undefined) pt(k, [o.x, o.z]); });
            for (const r of I.rivers) { path(`${w}.rivers.${r.id}`, r.path, 4); r.path.forEach((p, i) => { if (i && p[2] > r.path[i - 1][2]) bad(`${w}.rivers.${r.id}[${i}]`, "water runs downhill"); }); num(`${w}.rivers.${r.id}.depth`, r.depth, 0.3, 20); }
            for (const l of I.lakes) { if (l.path) { if (l.path.length < 2) bad(`${w}.lakes.${l.id}.path`, "needs two points or more"); l.path.forEach((p, i) => { if (p.length !== 3) bad(`${w}.lakes.${l.id}.path[${i}]`, "needs 3 numbers"); pt(`${w}.lakes.${l.id}.path[${i}]`, p.slice(0, 2)); num(`${w}.lakes.${l.id}.path[${i}]'s half width`, p[2], 5, 500); }); } else ring(`${w}.lakes.${l.id}.ring`, l.ring, 1, 5, I.R); num(`${w}.lakes.${l.id}.level`, l.level, 0.5, 2000); num(`${w}.lakes.${l.id}.depth`, l.depth, 0.5, 200); }
            for (const f of I.falls) { pt(`${w}.falls.${f.id}.lip`, [f.lip[0], f.lip[2]]); pt(`${w}.falls.${f.id}.foot`, [f.foot[0], f.foot[2]]); if (f.lip[1] - f.foot[1] < 10) bad(`${w}.falls.${f.id}`, "falls at least 10 m"); num(`${w}.falls.${f.id}.width`, f.width, 1, 300); }
            unique(`${w}.places`, I.places.map(p => p.key));
            if (I.places.filter(p => p.main).length !== 1) bad(`${w}.places`, "one of them is the island's own");
            for (const p of I.places) { const k = `${w}.places.${p.key}`; str(`${k}.name`, p.name); pt(k, [p.x, p.z]); num(`${k}.hdg`, p.hdg, 0, 360); num(`${k}.len`, p.len, 200, 1500); num(`${k}.slope`, p.slope || 0, -0.12, 0.12); num(`${k}.elev`, p.elev, 1, 2000); if (!C.islands.SURFACES[p.surf]) bad(`${k}.surf`, `${p.surf} is not a surface`); if (p.oneWay && Math.abs(p.oneWay) !== 1) bad(`${k}.oneWay`, "1 or -1"); if (p.oneWay && (p.slope || 0) * p.oneWay < 0) bad(`${k}.slope`, "a one-way strip runs uphill the way it is landed on"); }
            unique(`${w}.solids`, I.solids.map(s => s.id)); for (const s of I.solids) { if (!["chain", "chains", "vault", "ledge", "stones", "islet"].some(t => s[t])) bad(`${w}.solids.${s.id}`, "a chain, a vault, a ledge, stones or an islet"); num(`${w}.solids.${s.id}.cell`, s.cell, 0.4, 10); if (s.islet) { pt(`${w}.solids.${s.id}.at`, s.islet.at); num(`${w}.solids.${s.id}.r`, s.islet.r, 5, 80); num(`${w}.solids.${s.id}.turn`, s.islet.turn, 0, 360); int(`${w}.solids.${s.id}.kind`, s.islet.kind, 0, 9); } }
            unique(`${w}.finds`, I.finds.map(f => f.id));
            for (const f of I.finds) {
                const k = `${w}.finds.${f.id}`; if (!/^[a-z0-9]+$/.test(f.id)) bad(k, "ids are lower-case letters and digits (saves store them)");
                str(`${k}.name`, f.name); str(`${k}.hint`, f.hint); str(`${k}.text`, f.text); pt(k, f.at); int(`${k}.coins`, f.coins, 0, 1000);
                if (f.how === "gate") { num(`${k}.hdg`, f.hdg, 0, 360); num(`${k}.w`, f.w, 8, 300); num(`${k}.y[1]`, f.y[1], f.y[0] + 15, 2500); }
                else if (f.how === "near") { num(`${k}.r`, f.r, 25, 3000); if (f.agl === undefined && f.below === undefined) bad(k, "needs a height: agl or below"); }
                else if (f.how === "land") { if (![...I.places, ...(I.cave ? I.cave.under.places : [])].some(p => p.key === f.place && p.hidden)) bad(`${k}.place`, `${f.place} is not a hidden strip here`); }
                else if (f.how === "see") { if (!(I.herds && I.herds.some(h => h.species === f.species)) && !(C.reeflife.REEFS[I.key] && C.reeflife.REEFS[I.key][f.species])) bad(`${k}.species`, `no ${f.species} lives here`); }
                else if (f.how === "run") { num(`${k}.within`, f.within, 5, 600); if (!Array.isArray(f.gates) || f.gates.length < 2) bad(`${k}.gates`, "a row of two gates or more"); else f.gates.forEach((g, i) => { pt(`${k}.gates[${i}]`, g.at); num(`${k}.gates[${i}].hdg`, g.hdg, 0, 360); num(`${k}.gates[${i}].w`, g.w, 8, 300); num(`${k}.gates[${i}].y[1]`, g.y[1], g.y[0] + 15, 2500); }); }
                else bad(`${k}.how`, "gate, run, near, land or see");
                if (f.hours) { num(`${k}.hours[0]`, f.hours[0], 0, 24); num(`${k}.hours[1]`, f.hours[1], f.hours[0] + 0.5, 24); }
            }
            if (I.finds.length) { int(`${w}.complete.coins`, I.complete.coins, 0, 5000); str(`${w}.complete.text`, I.complete.text); }
            for (const [i, L] of [...I.life, ...C.birds.BIRDS[I.key] || []].entries()) { const k = `${w}.life[${i}]`; if ((L.move === "v" || L.move === "line") && !(L.of && L.of[0] >= 1 && L.of[1] >= L.of[0] && L.gap > 0 && L.ring && L.y)) bad(k, "a skein needs of, gap, ring and heights"); if ((L.move === "plunge" || L.move === "column" || L.move === "murmur") && !(L.ring && L.y)) bad(k, "needs a ring and heights"); if (!L.model) bad(k, "needs a model"); int(`${k}.n`, L.n, 1, 1000); if (L.spots) for (const [j, q] of L.spots.entries()) pt(`${k}.spots[${j}]`, [q[0], q[2]]); if (L.nLow !== undefined) int(`${k}.nLow`, L.nLow, 1, L.n); if (L.over !== undefined) { pt(k, [L.over[0], L.over[2]]); num(`${k}.over[1]`, L.over[1], 5, 900); } if (L.peel !== undefined) num(`${k}.peel`, L.peel, 0.5, 20); pt(k, L.at); num(`${k}.r`, L.r, 1, I.R); if (!["circle", "swim", "stand", "crawl", "flutter", "leap", "stream", "still", "flush", "v", "line", "plunge", "column", "murmur", "escort", "pace", "form", "meet"].includes(L.move)) bad(`${k}.move`, `${L.move} is not a way of moving`); if ((L.move === "circle" || L.move === "stream") && !(L.ring && L.y)) bad(k, "birds need a ring and heights"); if (L.move === "flush" && !(L.ring && L.y && L.wake > 0 && (L.roost === "water" || (L.roost && L.roost.length === 2)))) bad(k, "a flock that flushes needs a ring, heights, where it roosts and how near wakes it"); if (L.move === "stream" && !(Array.isArray(L.to) && L.to.length === 3)) bad(k, "needs to: where the flock goes, [x, y, z]"); }
            if (I.word && !ISLES.some(o => o.key === I.word && o !== I && o.finds.length)) bad(`${w}.word`, `${I.word} has nothing to find`);
            if (I.look && !C.surfaces.LANDS[I.look]) bad(`${w}.look`, `${I.look} is not a land`);
            if (I.held !== undefined && typeof I.held !== "boolean") bad(`${w}.held`, "true or false");
            // an island on fire: its vent, the air over its lava, its plume and the ash in it
            for (const q of [...I.rivers, ...I.lakes]) if (q.lava && !I.fire) bad(`${w}.${q.id}`, "lava needs the island's fire");
            if (I.fire) {
                const F = I.fire, k = `${w}.fire`; pt(`${k}.vent.at`, F.vent.at); num(`${k}.vent.r`, F.vent.r, 20, 500); num(`${k}.vent.up`, F.vent.up, 1, 40); num(`${k}.vent.rise`, F.vent.rise, 50, 1000);
                num(`${k}.lava.up`, F.lava.up, 0, 8); num(`${k}.lava.lake`, F.lava.lake, 0, 10); num(`${k}.lava.out`, F.lava.out, 20, 500); num(`${k}.lava.top`, F.lava.top, 50, 1500);
                pt(`${k}.plume.from`, [F.plume.from[0], F.plume.from[2]]); num(`${k}.plume.from[1]`, F.plume.from[1], 0, 2500); num(`${k}.plume.rise`, F.plume.rise, 300, 6000); num(`${k}.plume.lean`, F.plume.lean, 0, 4); num(`${k}.plume.r[0]`, F.plume.r[0], 20, 800); num(`${k}.plume.r[1]`, F.plume.r[1], F.plume.r[0], 3000);
                num(`${k}.ash.cost`, F.ash.cost, 0, 0.6); num(`${k}.ash.in`, F.ash.in, 1, 60); num(`${k}.ash.out`, F.ash.out, 1, 60);
            }
            // the ice in its water: the glacier's front, the bergs, the floes, the lanes kept clear of them, and how it calves
            if (I.ice) {
                const Q = I.ice, k = `${w}.ice`, KINDS = ["arch", "table", "spire", "rolled"]; if (!I.relief.some(o => o.op === "glacier")) bad(k, "needs a glacier");
                pt(`${k}.front.at`, Q.front.at); num(`${k}.front.step`, Q.front.step, 40, 200); if (!/^[abc]{1,40}$/.test(Q.front.kinds)) bad(`${k}.front.kinds`, "a, b or c for each piece"); num(`${k}.front.mid`, Q.front.mid, 1, 2.5); num(`${k}.front.towers`, Q.front.towers, 0, 200);
                pt(`${k}.calm`, Q.calm.slice(0, 2)); num(`${k}.calm's r`, Q.calm[2], 500, I.R);
                Q.bergs.forEach((b, i) => { if (!KINDS.includes(b[0])) bad(`${k}.bergs[${i}]`, `${b[0]} is not a berg`); pt(`${k}.bergs[${i}]`, b.slice(1, 3)); num(`${k}.bergs[${i}]'s turn`, b[3], 0, 360); num(`${k}.bergs[${i}]'s scale`, b[4], 0.3, 1.8); });
                Q.floes.forEach((f, i) => { pt(`${k}.floes[${i}].at`, f.at); num(`${k}.floes[${i}].r`, f.r, 20, I.R); int(`${k}.floes[${i}].n`, f.n, 1, f.brash ? 900 : 400); }); Q.lanes.forEach((l, i) => { if (l.length !== 5) bad(`${k}.lanes[${i}]`, "needs 5 numbers"); pt(`${k}.lanes[${i}]`, l.slice(0, 2)); });
                pt(`${k}.hut`, Q.hut.slice(0, 2)); num(`${k}.hut's turn`, Q.hut[2], 0, 360); num(`${k}.calve.every[0]`, Q.calve.every[0], 10, 3600); num(`${k}.calve.every[1]`, Q.calve.every[1], Q.calve.every[0], 7200); num(`${k}.calve.clear`, Q.calve.clear, 200, 3000);
            }
            // a cave under it (world/cave.js): the hall, the shafts, what hangs in it, and its floor
            if (I.cave) {
                const Q = I.cave, U = Q.under, k = `${w}.cave`; path(`${k}.hall`, Q.hall, 4); Q.hall.forEach((p, i) => { num(`${k}.hall[${i}][2]`, p[2], 20, 1000); num(`${k}.hall[${i}][3]`, p[3], 20, 400); });
                if (!Array.isArray(Q.gate) || Q.gate.length !== 4) bad(`${k}.gate`, "needs 4 numbers"); else { pt(`${k}.gate`, Q.gate.slice(0, 2)); num(`${k}.gate's half width`, Q.gate[2], 20, 400); num(`${k}.gate's top`, Q.gate[3], 10, 1000); }
                if (!Q.wells.length) bad(`${k}.wells`, "a cave needs a way to the sky"); unique(`${k}.wells`, Q.wells.map(q => q.id));
                for (const q of Q.wells) { const m = `${k}.wells.${q.id}`; pt(m, [q.x, q.z]); num(`${m}.turn`, q.turn, 0, 360); num(`${m}.long`, q.long, 20, 600); num(`${m}.wide`, q.wide, 20, 600); num(`${m}.bell`, q.bell, 0, 2); num(`${m}.foot`, q.foot, 0, 2000); num(`${m}.rim`, q.rim, q.foot + 10, 2500); }
                Q.stones.forEach((q, i) => { pt(`${k}.stones[${i}]`, q.slice(0, 2)); num(`${k}.stones[${i}]'s length`, q[2], 5, 200); num(`${k}.stones[${i}]'s radius`, q[3], 2, 60); });
                if (!U || !U.relief || U.relief[0].op !== "cavefloor") bad(`${k}.under.relief`, "starts with cavefloor");
                else { path(`${k}.under.path`, U.relief[0].path, 4); U.relief[0].heaps.forEach((q, i) => { pt(`${k}.under.heaps[${i}]`, q.slice(0, 2)); num(`${k}.under.heaps[${i}]'s height`, q[2], 1, 200); num(`${k}.under.heaps[${i}]'s radius`, q[3], 10, 500); }); }
                for (const r of U.rivers) { path(`${k}.under.rivers.${r.id}`, r.path, 4); r.path.forEach((p, i) => { if (i && p[2] > r.path[i - 1][2]) bad(`${k}.under.rivers.${r.id}[${i}]`, "water runs downhill"); }); }
                unique(`${w}.places and its cave's`, [...I.places, ...U.places].map(p => p.key)); for (const p of U.places) { const m = `${k}.under.places.${p.key}`; str(`${m}.name`, p.name); pt(m, [p.x, p.z]); num(`${m}.hdg`, p.hdg, 0, 360); num(`${m}.len`, p.len, 200, 1500); num(`${m}.elev`, p.elev, 1, 2000); if (p.main) bad(m, "the island's own strip is in the open"); if (!C.islands.SURFACES[p.surf]) bad(`${m}.surf`, `${p.surf} is not a surface`); }
            }
            if (I.whole !== undefined && typeof I.whole !== "boolean") bad(`${w}.whole`, "true or false");
            for (const [k, v] of Object.entries({ ...C.epic.LAND, ...I.land })) if (k === "green") v.forEach((p, i) => { pt(`${w}.land.green[${i}]`, p, 4); num(`${w}.land.green[${i}]'s r`, p[2], 1, I.R); num(`${w}.land.green[${i}]'s amount`, p[3], 0, 2); }); else if (k !== "sun") num(`${w}.land.${k}`, v, 0, 5000); else if (!Array.isArray(v) || v.length !== 2) bad(`${w}.land.sun`, "is not [x, z]");
            if (I.stone && !C.surfaces.STONES[I.stone]) bad(`${w}.stone`, `${I.stone} is not a stone`); num(`${w}.detail`, I.detail || 1, 0.5, 3);
            for (const [i, q] of (I.tones || []).entries()) { const k = `${w}.tones[${i}]`; pt(k, [q.at[0], q.at[2]]); num(`${k}.hz`, q.hz, 30, 800); q.with.forEach((h, j) => num(`${k}.with[${j}]`, h, q.hz, 1600)); num(`${k}.hear`, q.hear, 50, 6000); num(`${k}.loud`, q.loud, 0, 1); }
            if (I.clue && !ISLES.some(o => o.key === I.clue && o !== I && o.finds.length)) bad(`${w}.clue`, `${I.clue} has nothing to find`);
            for (const [i, b] of (I.bare || []).entries()) { pt(`${w}.bare[${i}]`, b); num(`${w}.bare[${i}].r`, b[2], 2, 300); }
            // the great animals: their haunts, the trails between them, and the herds
            const haunts = I.haunts || {}, K = C.creatures;
            for (const [id, h] of Object.entries(haunts)) { pt(`${w}.haunts.${id}`, h.at); num(`${w}.haunts.${id}.r`, h.r, 20, 2000); if (!["graze", "drink", "rest", "swim", "wallow"].includes(h.do)) bad(`${w}.haunts.${id}.do`, `${h.do} is not something they do`); }
            for (const [i, t] of (I.trails || []).entries()) { if (typeof t[0] !== "string" || typeof t[t.length - 1] !== "string") bad(`${w}.trails[${i}]`, "runs from a haunt to a haunt"); t.forEach((p, j) => { if (typeof p === "string") { if (!haunts[p]) bad(`${w}.trails[${i}][${j}]`, `${p} is not a haunt`); } else pt(`${w}.trails[${i}][${j}]`, p); }); }
            for (const [i, h] of (I.herds || []).entries()) {
                const k = `${w}.herds[${i}]`, S = K.SPECIES[h.species]; if (!S) { bad(k, `${h.species} is not a species`); continue; } if (h.surf && !((S.sea || S.wade) && haunts[h.surf])) bad(`${k}.surf`, "is for one that goes into the water, and is a haunt"); if (h.least !== undefined) int(`${k}.least`, h.least, 1, h.n);
                int(`${k}.n`, h.n, 1, 80); int(`${k}.young`, h.young || 0, 0, 30);
                if (h.haunts) { if (!h.haunts.length) bad(k, "needs a haunt"); for (const q of h.haunts) if (!haunts[q]) bad(k, `${q} is not a haunt`); } else { pt(`${k}.at`, h.at); if (h.rings) h.rings.forEach((q, j) => { pt(`${k}.rings[${j}]`, q); num(`${k}.rings[${j}].r`, q[3], 60, 1500); }); else num(`${k}.r`, h.r, 50, 3000); }
            }
            for (const [i, q] of (I.relics || []).entries()) if (!["seep", "bones", "nests", "prints", "amber", "bridge", "stair", "garden", "shrine", "junk"].includes(q.what)) bad(`${w}.relics[${i}]`, `${q.what} is not made`); else if (q.what === "bridge") { pt(`${w}.relics[${i}].from`, q.from, 3); pt(`${w}.relics[${i}].to`, q.to, 3); num(`${w}.relics[${i}].sag`, q.sag, 0, 40); num(`${w}.relics[${i}].wide`, q.wide, 0.5, 6); } else if (q.what === "stair") { q.path.forEach((p, j) => pt(`${w}.relics[${i}].path[${j}]`, p, 3)); num(`${w}.relics[${i}].wide`, q.wide, 0.5, 8); }
            for (const [i, p] of I.props.entries()) { const k = `${w}.props[${i}]`; pt(k, p.at); if (!p.pack && !Object.values(C.scenery.MODELS).some(m => m.includes(p.model))) bad(k, `${p.model} is not a model`); }
        }
        for (const t of ["high", "balanced"]) { const T = ET[t], w = `epic.TIERS.${t}`; if (!T) { bad(w, "missing"); continue; } num(`${w}.far`, T.far, 1000, 30000); int(`${w}.cells`, T.cells, 8, 64); num(`${w}.split`, T.split, 0.3, 5); int(`${w}.relief`, T.relief, 128, 2048); int(`${w}.light`, T.light, 64, 1024); int(`${w}.workers`, T.workers, 1, 6); num(`${w}.trees.imp`, T.trees.imp, 200, 20000); num(`${w}.trees.mesh`, T.trees.mesh, 20, T.trees.imp); num(`${w}.trees.density`, T.trees.density, 0, 1); int(`${w}.mirror`, T.mirror, 0, 40); }
    }

    // the lizards of the islands in reach, and what the big lizards lie on wherever they are
    for (const [i, q] of C.creatures.NEARBY.entries()) {
        const w = `creatures.NEARBY[${i}]`, K = C.creatures; int(`${w}.island`, q.island, 0, 60); int(`${w}.seed`, q.seed, 1, 1e6);
        for (const [id, h] of Object.entries(q.haunts)) { num(`${w}.haunts.${id}.x`, h.at[0], -2000, 2000); num(`${w}.haunts.${id}.z`, h.at[1], -2000, 2000); num(`${w}.haunts.${id}.r`, h.r, 5, 200); }
        for (const [j, h] of q.herds.entries()) { const k = `${w}.herds[${j}]`, S = K.SPECIES[h.species]; if (!S || !S.lizard) bad(`${k}.species`, `${h.species} is not one of the big lizards`); int(`${k}.n`, h.n, 1, 12); if (!h.stay) bad(`${k}.stay`, "they have nowhere else to go"); for (const a of h.haunts) if (!q.haunts[a]) bad(k, `${a} is not a haunt`); }
    }
    for (const [w, L] of [...C.creatures.NEARBY.map((q, i) => [`creatures.NEARBY[${i}]`, q.perches]), ...C.epic.ISLES.map(I => [`epic.${I.key}`, I.perches])]) for (const [i, p] of (L || []).entries()) { const k = `${w}.perches[${i}]`; if (!["searock", "driftlog"].includes(p.id)) bad(`${k}.id`, `${p.id} is nothing to lie on`); num(`${k}.at[0]`, p.at[0], -6000, 6000); num(`${k}.at[1]`, p.at[1], -6000, 6000); num(`${k}.hd`, p.hd, -7, 7); }

    // how the great animals behave and what is drawn of them
    {
        const K = C.creatures, HOW = ["slip", "hold", "calm", "stand", "bolt", "hunker", "none", "curious", "dive"];
        for (const [id, S] of Object.entries(K.SPECIES)) { const w = `creatures.${id}`; if (!HOW.includes(S.nerve)) bad(`${w}.nerve`, `${S.nerve} is not a nerve`); for (const k of ["rest", "still"]) { num(`${w}.${k}[0]`, S[k][0], 1, 1000); num(`${w}.${k}[1]`, S[k][1], S[k][0], 1000); } num(`${w}.tilt`, S.tilt, 0, 1); num(`${w}.see`, S.see, 50, 2000); int(`${w}.feet`, S.feet, 0, 4); num(`${w}.neck[0]`, S.neck[0], 0, 1.6); num(`${w}.neck[1]`, S.neck[1], 0, 4); str(`${w}.voice.kind`, S.voice.kind); num(`${w}.voice.hz`, S.voice.hz, 20, 4000); num(`${w}.voice.secs`, S.voice.secs, 0.1, 10);
            if (!!S.lizard !== ["slip", "hold"].includes(S.nerve)) bad(`${w}.lizard`, "goes with the nerves slip and hold"); if (S.lizard) { num(`${w}.lizard.low`, S.lizard.low, 0, 3); num(`${w}.lizard.span`, S.lizard.span, 0.2, 4); num(`${w}.sizes[0]`, S.sizes[0], 0.4, 2); num(`${w}.sizes[1]`, S.sizes[1], S.sizes[0], 2); num(`${w}.elder`, S.elder, S.sizes[1], 2.2); S.coats.forEach((c, i) => c.forEach((v, j) => num(`${w}.coats[${i}][${j}]`, v, 0.5, 1.5))); } }
        { const L = K.LIZARD, w = "creatures.LIZARD"; for (const [k, v] of Object.entries(L.craft)) num(`${w}.craft.${k}`, v, 1, 8); num(`${w}.steep`, L.steep, 0.1, 1); num(`${w}.room`, L.room, 0.2, 1); num(`${w}.reach`, L.reach, 5, 60); num(`${w}.deep`, L.deep, 0.1, 1); num(`${w}.afloat`, L.afloat, 0.02, L.deep); num(`${w}.under`, L.under, 0.5, 5); num(`${w}.fold`, L.fold, 0, 0.02); int(`${w}.budget.triangles`, L.budget.triangles, 10000, 80000); for (const k of ["swim", "hide", "hiss"]) { num(`${w}.${k}[0]`, L[k][0], 1, 200); num(`${w}.${k}[1]`, L[k][1], L[k][0], 200); } num(`${w}.rush.at`, L.rush.at, 0.2, 1); num(`${w}.rush.most`, L.rush.most, 0.5, 4); num(`${w}.rush.short`, L.rush.short, 1.9, 6); num(`${w}.rush.craft`, L.rush.craft, 3, 12); num(`${w}.rush.again[0]`, L.rush.again[0], 60, 200); num(`${w}.rush.hiss`, L.rush.hiss, 2.5, 6); num(`${w}.rush.closer`, L.rush.closer, 0.2, 3); num(`${w}.rush.out`, L.rush.out, 15, 60); num(`${w}.rush.back`, L.rush.back, 1, 3); num(`${w}.rush.leash`, L.rush.leash, 5, 45); num(`${w}.rush.again[1]`, L.rush.again[1], L.rush.again[0], 200); }
        for (const k of ["walkOf", "runOf"]) { num(`creatures.HERD.${k}[0]`, K.HERD[k][0], 0.7, 1); num(`creatures.HERD.${k}[1]`, K.HERD[k][1], 1, 1.3); }
        num("creatures.HERD.room", K.HERD.room, 0.1, 0.5);
        num("creatures.ESCORT.wake", K.ESCORT.wake, 100, 3000); num("creatures.ESCORT.most", K.ESCORT.most, 20, K.ESCORT.leave);
        for (const t of ["high", "balanced"]) { const T = K.TIERS[t], w = `creatures.TIERS.${t}`; if (!T) { bad(w, "missing"); continue; } num(`${w}.share`, T.share, 0.1, 1); int(`${w}.skinned`, T.skinned, 0, 4); num(`${w}.lod`, T.lod, 0.2, 2); num(`${w}.far`, T.far, 300, 5000); num(`${w}.wake`, T.wake, 500, 20000); num(`${w}.pictures`, T.pictures, 0.25, 1); }
        if (K.TIERS.balanced && K.TIERS.high && (K.TIERS.balanced.share > K.TIERS.high.share || K.TIERS.balanced.skinned > K.TIERS.high.skinned)) bad("creatures.TIERS.balanced", "must draw no more than High");
        // what is solid (solids.js): every plant with a trunk has its shape, as high as the plant; the animals' and the aircraft's are there and whole
        {
            const Q = C.solids, bare = new Set(["shrub", "rock", "under"]), n = 13;
            for (const [k, lo, hi] of [["crash", 1, 10], ["scrape", 0, 1], ["drag", 0, 5], ["shake", 0, 5], ["ease", 0.1, 5], ["animals", 5, 60]]) num(`solids.RULES.${k}`, Q.RULES[k], lo, hi);
            const kinds = [...Object.entries(C.scenery.PLANTS).map(([p, P]) => [p, P.kind, P.top]), ...C.biomes.KINDS.map(q => [q.model, q.kind, q.top])];
            for (const [p, kind, top] of kinds) { if (bare.has(kind)) continue; const P = Q.PLANTS[p]; if (!P) { bad(`solids.PLANTS.${p}`, "missing"); continue; } if (top && Math.abs(P.top / top - 1) > 0.06) bad(`solids.PLANTS.${p}.top`, `${P.top} m, the plant is ${top} m`); }
            for (const [p, P] of Object.entries(Q.PLANTS)) { if (!kinds.some(q => q[0] === p)) bad(`solids.PLANTS.${p}`, "is no plant"); num(`solids.PLANTS.${p}.top`, P.top, 1, 60); for (const k of ["x", "z", "trunk", "cx", "cz", "core", "leaf"]) { if (!Array.isArray(P[k]) || P[k].length !== n) { bad(`solids.PLANTS.${p}.${k}`, `needs ${n} numbers`); continue; } P[k].forEach((v, i) => num(`solids.PLANTS.${p}.${k}[${i}]`, v, /x|z/.test(k) ? -12 : 0, 16)); } }
            for (const [id, L] of Object.entries(Q.ANIMALS)) { if (!K.SPECIES[id] && !Object.values(C.icelife.COLONIES).some(q => q.groups.some(g => g.animal === id))) bad(`solids.ANIMALS.${id}`, "is no species"); for (const [i, p] of L.entries()) { p.forEach((v, j) => num(`solids.ANIMALS.${id}[${i}][${j}]`, v, -30, 50)); num(`solids.ANIMALS.${id}[${i}] radius`, p[7], 0.02, 1.6); } }
            for (const id of Object.keys(C.aircraft.AIRCRAFT)) if (!Q.CRAFT[id]) bad(`solids.CRAFT.${id}`, "missing"); else for (const [i, p] of Q.CRAFT[id].entries()) { if (p.length !== 7) bad(`solids.CRAFT.${id}[${i}]`, "needs 7 numbers"); num(`solids.CRAFT.${id}[${i}] radius`, p[6], 0.05, 2); }
        }
        // the penguins of the ice
        for (const [key, q] of Object.entries(C.icelife.COLONIES)) {
            const w = `icelife.COLONIES.${key}`; if (!C.epic.ISLES.some(I => I.key === key)) bad(w, "is not an island");
            int(`${w}.seed`, q.seed, 1, 1e6); for (const [k, v] of Object.entries(q.scale)) num(`${w}.scale.${k}`, v, 0.5, 4);
            num(`${w}.keep.off`, q.keep.off, 15, 100); num(`${w}.files`, q.files, 0, 0.5); num(`${w}.slide`, q.slide, 0, q.files); num(`${w}.see`, q.see, 50, 2000);
            for (const [i, g] of q.groups.entries()) { const p = `${w}.groups[${i}]`; str(`${p}.id`, g.id); num(`${p}.x`, g.x, -6000, 6000); num(`${p}.z`, g.z, -6000, 6000); num(`${p}.rx`, g.rx, 8, 200); num(`${p}.rz`, g.rz, 8, 200); int(`${p}.n`, g.n, 8, 800); int(`${p}.low`, g.low, 5, g.n); int(`${p}.chicks`, g.chicks, 0, g.n / 2); int(`${p}.creches`, g.creches, g.chicks ? 1 : 0, 10); if (g.floe !== undefined) num(`${p}.floe`, g.floe, 0.3, 3); }
            for (const [i, l] of q.porpoise.entries()) { const p = `${w}.porpoise[${i}]`; int(`${p}.n`, l.n, 1, 60); int(`${p}.low`, l.low, 1, l.n); for (const e of ["a", "b"]) for (const j of [0, 1]) num(`${p}.${e}[${j}]`, l[e][j], -6000, 6000); }
            num(`${w}.scare.near`, q.scare.near, 30, 600); num(`${w}.scare.high`, q.scare.high, 20, 300); num(`${w}.scare.speed`, q.scare.speed, 2, 40); num(`${w}.scare.wave`, q.scare.wave, 10, 300); num(`${w}.scare.calm`, q.scare.calm, 5, 200);
        }
        // the dolphins and the whales
        const S = K.SEA_LIFE, w = "creatures.SEA_LIFE", span = (p, r, lo, hi) => { num(`${p}[0]`, r[0], lo, hi); num(`${p}[1]`, r[1], r[0], hi); }, ids = new Set();
        int(`${w}.level`, S.level, 8, 12); num(`${w}.sight`, S.sight, 3, 40); num(`${w}.lane.beyond`, S.lane.beyond, 300, 5000); num(`${w}.lane.side`, S.lane.side, 50, 1000); for (const [k, v] of Object.entries(S.clear)) num(`${w}.clear.${k}`, v, 1, 300); num(`${w}.owed.secs`, S.owed.secs, 30, 240); span(`${w}.owed.near`, S.owed.near, 200, 3000); num(`${w}.owed.dolphin.secs`, S.owed.dolphin.secs, 20, 240); span(`${w}.owed.dolphin.near`, S.owed.dolphin.near, 200, 3000); num(`${w}.owed.dolphin.from`, S.owed.dolphin.from, 600, 3000); num(`${w}.owed.dolphin.low`, S.owed.dolphin.low, 50, 1000);
        for (const id of ["dolphin", "humpback", "bluewhale"]) {
            const k = S.kinds[id], p = `${w}.kinds.${id}`; if (!k) { bad(p, "missing"); continue; }
            num(`${p}.chance`, k.chance, 0, 1); num(`${p}.calf`, k.calf, 0, 1); int(`${p}.n[0]`, k.n[0], 1, 30); int(`${p}.n[1]`, k.n[1], k.n[0], 30); span(`${p}.deep`, k.deep, 4, 11000); span(`${p}.shore`, k.shore, 100, 1e9); num(`${p}.roam`, k.roam, 100, 5000); num(`${p}.reach`, k.reach, 0.2, 8); num(`${p}.wake`, k.wake, 1000, 5600); num(`${p}.see`, k.see, 30, 2000); span(`${p}.call.every`, k.call.every, 1, 120); num(`${p}.plume[0]`, k.plume[0], 0.5, 14); num(`${p}.plume[1]`, k.plume[1], 0.3, 10); num(`${p}.body[0]`, k.body[0], 0.2, 0.5); num(`${p}.body[1]`, k.body[1], 0.03, 0.2);
            // (never where it could strand: the bottom it keeps over lies above the water it is placed in)
            num(`${p}.floor`, k.floor, 1.5, k.deep[0]);
            if (id === "dolphin") { span(`${p}.breath`, k.breath, 5, 300); span(`${p}.leap.every`, k.leap.every, 10, 600); num(`${p}.visit.low`, k.visit.low, 5, 200); num(`${p}.visit.near`, k.visit.near, 100, k.wake); num(`${p}.visit.boat`, k.visit.boat, 50, k.visit.near); } else { span(`${p}.under`, k.under, 30, 1200); span(`${p}.gap`, k.gap, 2, 60); span(`${p}.breaths`, k.breaths, 1, 12); num(`${p}.depth`, k.depth, S.sight, 60); }
        }
        for (const m of [...Object.keys(SC.BOATS.moored), ...Object.keys(SC.BOATS.offshore)]) { const b = S.boats[m]; if (!b) bad(`${w}.boats.${m}`, "missing"); else { num(`${w}.boats.${m}[0]`, b[0], 1, 200); num(`${w}.boats.${m}[1]`, b[1], 0, 30); } }
        for (const [i, q] of S.always.entries()) { const p = `${w}.always[${i}]`; if (!S.kinds[q.species]) { bad(`${p}.species`, `${q.species} is not one`); continue; } if (ids.has(q.id)) bad(`${p}.id`, "given twice"); ids.add(q.id); str(`${p}.id`, q.id); int(`${p}.n`, q.n, S.kinds[q.species].n[0], S.kinds[q.species].n[1]); num(`${p}.at[0]`, q.at[0], -1e5, 1e5); num(`${p}.at[1]`, q.at[1], -1e5, 1e5); }
        for (const t of ["high", "balanced"]) { for (const id of Object.keys(S.kinds)) int(`${w}.tiers.${t}.${id}`, S.tiers[t][id], 1, 40); int(`${w}.tiers.${t}.spray`, S.tiers[t].spray, 50, 2000); int(`${w}.budget.${t}.draws`, S.budget[t].draws, 1, 20); int(`${w}.budget.${t}.triangles`, S.budget[t].triangles, 5000, 100000); }
    }

    // the places to come upon and the shores' small life
    {
        const G = C.sights, H = C.sightshapes.SHAPES, isle = (w, k) => { if (typeof k === "string" ? !C.epic.ISLES.some(I => I.key === k) : !Number.isInteger(k) || k < 0) bad(w, `${k} is not an island`); };
        for (const [k, s] of Object.entries(H)) {
            const w = `sightshapes.${k}`; if (!Array.isArray(s.tris) || !s.tris.length) bad(w, "has no levels of detail"); num(`${w}.r`, s.r, 0.005, 40); num(`${w}.top`, s.top, 0.005, 30);
            s.solids.forEach((b, i) => { if (b.length !== 6 || b.some(v => !Number.isFinite(v)) || b[0] >= b[3] || b[1] >= b[4] || b[2] >= b[5]) bad(`${w}.solids[${i}]`, "is not a box"); });
            s.floors.forEach((b, i) => { if (b.length !== 7 || b.some(v => !Number.isFinite(v)) || b[0] >= b[2] || b[1] >= b[3] || (b[6] !== 0 && b[6] !== 1)) bad(`${w}.floors[${i}]`, "is not a floor"); });
        }
        unique("sights.PLACES", G.PLACES.map(P => P.id)); unique("sights.SHORE", G.SHORE.map(L => L.id));
        const pt = (w, p) => { if (!Array.isArray(p) || p.length !== 2) return bad(w, "is not a point"); num(w, p[0], -7000, 7000); num(w, p[1], -7000, 7000); };
        for (const P of G.PLACES) {
            const w = `sights.${P.id}`; isle(w, P.island); str(`${w}.name`, P.name); str(`${w}.story`, P.story); pt(`${w}.at`, P.at); num(`${w}.r`, P.r, 3, 60);
            if (!P.pieces.length) bad(w, "has no pieces");
            const most = [0, 0, 0];
            P.pieces.forEach((p, i) => { const k = `${w}.pieces[${i}]`, s = H[p.model]; pt(k, p.at); num(`${k}.hdg`, p.hdg, 0, 360); if (!s) return bad(k, `${p.model} is not a model`); if (Math.hypot(p.at[0] - P.at[0], p.at[1] - P.at[1]) + Math.min(s.r, 12) > P.r + 4) bad(k, "stands outside its place"); most.forEach((_, l) => { most[l] += s.tris[Math.min(l, s.tris.length - 1)]; }); });
            most.forEach((n, l) => { if (n > G.BUDGET.place[l]) bad(w, `${n} triangles at level ${l}: at most ${G.BUDGET.place[l]}`); });
            if (P.path) { num(`${w}.path.w`, P.path.w, 0.4, 3); if (P.path.line.length < 2) bad(`${w}.path`, "needs two points"); P.path.line.forEach((p, i) => pt(`${w}.path.line[${i}]`, p)); }
            if (P.grow) { num(`${w}.grow.from`, P.grow[2], 1, 40); num(`${w}.grow.to`, P.grow[3], P.grow[2], 60); int(`${w}.grow.n`, P.grow[4], 0, 40); }
            if (P.tree && (!C.scenery.PLANTS[P.tree.model] || !P.pieces[P.tree.piece])) bad(`${w}.tree`, "is not one of the island's trees through one of the pieces");
        }
        for (const L of G.SHORE) {
            const w = `sights.${L.id}`; isle(w, L.island); pt(`${w}.at`, L.at); num(`${w}.r`, L.r, 2, 80); int(`${w}.n`, L.n, 1, 40);
            if (!G.LIFE[L.kind] || !G.DRAW.life[L.kind]) bad(w, `${L.kind} is not an animal`);
            if (L.model && !H[L.model]) bad(w, `${L.model} is not a model`);
            for (const k of ["where", "deep"]) if (L[k] && !(L[k][0] < L[k][1])) bad(`${w}.${k}`, "must rise");
        }
        if (!(G.DRAW.lod[0] < G.DRAW.lod[1] && G.DRAW.lod[1] < G.DRAW.far.balanced && G.DRAW.far.balanced <= G.DRAW.far.high)) bad("sights.DRAW", "distances must rise");
    }

    // a reef's animals (src/life/reef.js): the kinds' numbers, and each island's groups, rows and arcs
    {
        const G = C.reeflife;
        for (const [k, K] of Object.entries(G.KINDS)) { const w = `reeflife.${k}`; str(`${w}.name`, K.name); num(`${w}.long`, K.long, 0.5, 3); num(`${w}.speed`, K.speed, 0.05, 30); num(`${w}.turn`, K.turn, 0.05, 6); num(`${w}.need`, K.need, 0, 10); num(`${w}.see`, K.see, 50, 2000); num(`${w}.far`, K.far, K.see, 6000); if (!(K.size[0] > 0 && K.size[1] >= K.size[0])) bad(`${w}.size`, "must rise from above 0"); }
        for (const [key, R] of Object.entries(G.REEFS)) {
            // ("home": the little reef off Home Key, data/homekey.js)
            const I = key === "home" ? { R: 600 } : C.epic.ISLES.find(e => e.key === key), w = `reeflife.${key}`; if (!I) { bad(w, "is not an island"); continue; }
            const at = (q, v) => { if (!(Array.isArray(v) && v.length === 2 && Math.hypot(v[0], v[1]) < I.R)) bad(q, "must be a place on the island, [x, z]"); };
            const counts = (q, n) => { if (!(Array.isArray(n) && n.length === 2 && n.every(Number.isInteger) && n[0] >= 1 && n[1] >= 0 && n[1] <= n[0] && n[0] <= 400)) bad(`${q}.n`, "two whole numbers, the lower tier's no more"); };
            for (const kind of ["manta", "ray", "turtle", "fish", "whaleshark", "hauled", "hammerhead"]) (R[kind] || []).forEach((g, i) => { const q = `${w}.${kind}[${i}]`; at(q, g.at); num(`${q}.r`, g.r, 10, 600); counts(q, g.n); });
            (R.shark || []).forEach((g, i) => { const q = `${w}.shark[${i}]`; counts(q, g.n); num(`${q}.r`, g.r, 1500, I.R); if (!(g.to > g.from)) bad(q, "an arc from one bearing to a greater"); });
            (R.booby || []).forEach((g, i) => { const q = `${w}.booby[${i}]`; counts(q, g.n); if (!(g.manta !== undefined ? R.manta[g.manta] : g.hammer !== undefined ? (R.hammerhead || [])[g.hammer] : R.fish[g.shoal])) bad(q, "flies over a school, a train or a shoal of the island's"); });
            const T = R.tracks; if (T) { at(`${w}.tracks`, T.at); num(`${w}.tracks.r`, T.r, 10, 300); int(`${w}.tracks.n`, T.n, 1, 20); }
            if (R.lead || key !== "home") { str(`${w}.lead.name`, R.lead && R.lead.name); str(`${w}.lead.say`, R.lead && R.lead.say); num(`${w}.lead.near`, R.lead && R.lead.near, 50, 600); }
        }
    }

    // the flying fish (src/life/flyfish.js): when they come, and how they fly
    {
        const F = C.flyfish.FLYFISH, two = (k, lo, hi) => { const v = F[k]; if (!(Array.isArray(v) && v.length === 2 && v[0] >= lo && v[1] >= v[0] && v[1] <= hi)) bad(`flyfish.${k}`, `two numbers from ${lo} to ${hi}, the smaller first`); };
        num("flyfish.low", F.low, 2, 60); num("flyfish.fast", F.fast, 5, 100); num("flyfish.deep", F.deep, 1, 200); num("flyfish.first", F.first, 0, 30); str("flyfish.name", F.name);
        two("every", 0.5, 120); two("n", 1, 100); two("lead", 0.2, 8); two("side", 3, 200); two("speed", 5, 60); two("height", 0.2, 10); two("air", 0.5, 30); two("size", 0.1, 3);
        int("flyfish.most.high", F.most.high, 1, 500); int("flyfish.most.balanced", F.most.balanced, 1, F.most.high);
    }

    // how a crash looks: shares between 0 and 1, seconds and metres in their order, a number of puffs for both tables
    {
        const K = C.crash, two = (w, a, lo, hi) => { if (!Array.isArray(a) || a.length !== 2 || !(a[0] < a[1])) return bad(w, "two numbers, the smaller first"); a.forEach((v, i) => num(`${w}.${i}`, v, lo, hi)); };
        two("crash.HARD.speed", K.HARD.speed, 1, 200); two("crash.HARD.sink", K.HARD.sink, 1, 60); num("crash.HARD.breaks", K.HARD.breaks, 0.01, 0.99);
        num("crash.OVER.time", K.OVER.time, 0.3, 5); num("crash.OVER.ease", K.OVER.ease, 1, 4); num("crash.OVER.lies", K.OVER.lies, 0.3, 3); K.OVER.nose.forEach((v, i) => num(`crash.OVER.nose[${i}]`, v, -6, 6));
        for (const k of ["nose", "tail", "wing"]) num(`crash.CUTS.${k}`, K.CUTS[k], 0.05, 0.6); num("crash.CUTS.ragged", K.CUTS.ragged, 0, 1);
        for (const [k, hi] of Object.entries({ keep: 1, skids: 1, scatter: 1, grip: 2, plough: 5, bounce: 0.9, still: 3 })) num(`crash.PIECES.${k}`, K.PIECES[k], 0, hi);
        for (const [k, hi] of Object.entries({ hold: 10, sinks: 5, floats: 300 })) num(`crash.WET.${k}`, K.WET[k], 0, hi);
        for (const [k, hi] of Object.entries({ ball: 3, burns: 600, card: 10 })) num(`crash.TIMES.${k}`, K.TIMES[k], 0.1, hi);
        for (const t of ["high", "balanced"]) { const p = K.PUFFS[t]; if (!p) { bad(`crash.PUFFS.${t}`, "missing"); continue; } int(`crash.PUFFS.${t}.most`, p.most, 40, 2000); num(`crash.PUFFS.${t}.share`, p.share, 0.1, 2); }
        two("crash.VIEW.far", K.VIEW.far, 8, 100); two("crash.VIEW.high", K.VIEW.high, 1, 60);
    }
    // the graphics tiers: each complete, none lighter than the one below it, and what a tier changes is in the table it changes
    {
        const G = C.graphics, D = G.DRAW, tables = { scenery: C.scenery.TIERS, biomes: C.biomes.TIERS, groundcover: C.groundcover.TIERS, creatures: C.creatures.TIERS, epic: C.epic.TIERS, surfaces: C.surfaces.TIERS, terrain: C.terrain.TIERS, sights: C.sights.DRAW.far };
        let below = null;
        for (const t of G.TIERS) {
            const w = `graphics.DRAW.${t}`, d = D[t]; str(`graphics.NAMES.${t}`, G.NAMES[t]); num(`graphics.AUTO.cost.${t}`, G.AUTO.cost[t], 0.05, 10); num(`graphics.AUTO.work.${t}`, G.AUTO.work[t], 0.05, 10);
            if (!["high", "balanced"].includes(G.BASE[t])) bad(`graphics.BASE.${t}`, "must be high or balanced");
            if (!d || !G.OVER[t]) { bad(w, "missing"); continue; }
            num(`${w}.pixels`, d.pixels, 1, 3); num(`${w}.shadowFar`, d.shadowFar, 500, 8000); int(`${w}.walk`, d.walk, 8, 80); int(`${w}.march`, d.march, 40, 600); int(`${w}.giSlices`, d.giSlices, 1, 4); num(`${w}.scale`, d.scale, 0.5, 1); num(`${w}.cloudDiv`, d.cloudDiv, 1, 4); num(`${w}.rain`, d.rain, 0.1, 1);
            if (![1024, 2048, 4096].includes(d.shadow)) bad(`${w}.shadow`, "must be 1024, 2048 or 4096");
            if (!["traa", "smaa", "fxaa", "off"].includes(d.aa)) bad(`${w}.aa`, "is not a kind of smoothing");
            for (const k of ["cascades", "waves", "puffs", "sister", "air", "ao", "bloom", "lens", "clouds", "gi"]) if (typeof d[k] !== "boolean") bad(`${w}.${k}`, "must be true or false");
            if (below && (d.shadow < D[below].shadow || G.AUTO.cost[t] <= G.AUTO.cost[below])) bad(w, `must not be lighter than ${below}`);
            for (const [k, v] of Object.entries(G.OVER[t])) {
                const base = tables[k] && tables[k][G.BASE[t]], o = `graphics.OVER.${t}.${k}`;
                if (base === undefined) { bad(o, "is not a table of tiers"); continue; }
                if (typeof v === "object") for (const q in v) { if (typeof v[q] !== typeof base[q]) bad(`${o}.${q}`, "is not in the table"); } else num(o, v, base, 4 * base);
            }
            below = t;
        }
        // the haze of real air: nothing it does may leave the land's far edge in sight (2.15 lengths of the haze, src/main.js)
        num("graphics.AIR.near", G.AIR.near, 0, 2); num("graphics.AIR.far", G.AIR.far, 0.1, 2); G.AIR.tint.forEach((v, i) => num(`graphics.AIR.tint[${i}]`, v, 0.5, 2));
        if (G.AIR.near * 2.15 + G.AIR.far * 2.15 ** 2 < 3.5) bad("graphics.AIR", "must hide the land's edge");
        // the sea on the desktop tiers
        const Q = G.SEALOOK, L = Q.lagoon, lw = "graphics.SEALOOK";
        Q.tiles.forEach((t, i) => { const at = `${lw}.tiles[${i}]`; int(`${at}.per`, t.per, 1, 4096); int(`${at}.n`, t.n, 1, 128); num(`${at}.fan`, t.fan, 0.1, 3.2); num(`${at}.share`, t.share, 0, 1); if (!(t.len[1] > t.len[0] && t.len[0] > 0)) bad(`${at}.len`, "from, then to, in metres"); });
        if (Q.tiles.length !== 3 || Math.abs(Q.tiles.reduce((s, t) => s + t.share, 0) - 1) > 1e-6) bad(`${lw}.tiles`, "must be three, their shares together 1");
        Q.deep.forEach((v, i) => num(`${lw}.deep[${i}]`, v, 0, 2)); Q.sky.forEach((v, i) => num(`${lw}.sky[${i}]`, v, 0, 1)); num(`${lw}.swell[0]`, Q.swell[0], 0, 1);
        if (!(Q.swell[2] > Q.swell[1])) bad(`${lw}.swell`, "must fade over a distance");
        if (![512, 1024, 2048].includes(L.map)) bad(`${lw}.lagoon.map`, "must be 512, 1024 or 2048 (the jump flood halves it)");
        num(`${lw}.lagoon.size`, L.size, 8000, 60000); num(`${lw}.lagoon.move`, L.move, 500, L.size / 4); num(`${lw}.lagoon.land`, L.land, 0, 2); num(`${lw}.lagoon.shelf`, L.shelf, 0, 1); num(`${lw}.lagoon.bare`, L.bare, -1, 1);
        if (!(L.width[1] > L.width[0] && L.width[0] > 2 * L.size / L.map)) bad(`${lw}.lagoon.width`, "from, then to, and more than two texels");
        if (!(L.warm[1] > L.warm[0] && L.warm[1] <= 1)) bad(`${lw}.lagoon.warm`, "from, then to, the sine of a latitude");
        if (!G.FPS.includes(G.FPS_DEFAULT)) bad("graphics.FPS_DEFAULT", "must be one of FPS");
        if (!(G.ADAPT.free < G.ADAPT.full)) bad("graphics.ADAPT", "free must be under full, or the resolution would swing");
        num("graphics.AUTO.share", G.AUTO.share, 0.1, 1); num("graphics.AUTO.cpu", G.AUTO.cpu, 0.1, 1); num("graphics.AUTO.pixels", G.AUTO.pixels, 0, 1);
    }

    // daylight and the eye
    {
        const L = light.DAYLIGHT, E = light.EYE;
        num("light.DAYLIGHT.noon", L.noon, 0.5, 10); num("light.DAYLIGHT.sky", L.sky, 0.01, 1); num("light.DAYLIGHT.adapt", L.adapt, 0, 1); num("light.DAYLIGHT.most", L.most, 1, 50);
        for (const k of ["neutral", "cloudShade", "fill", "haze", "evening"]) num(`light.DAYLIGHT.${k}`, L[k], 0, 1);
        num("light.DAYLIGHT.saturation", L.saturation, 0.5, 2); num("light.DAYLIGHT.overcast", L.overcast, 0.2, 4); L.bounce.forEach((v, i) => num(`light.DAYLIGHT.bounce.${i}`, v, 0, 1));
        for (const k of ["coat", "rough", "mirror"]) num(`light.PAINT.${k}`, light.PAINT[k], 0, 1);
        num("light.EYE.key", E.key, 0.05, 1); num("light.EYE.share", E.share, 0, 1); num("light.EYE.least", E.least, 0.2, 1); num("light.EYE.most", E.most, 1, 5); num("light.EYE.up", E.up, 0.01, 20); num("light.EYE.down", E.down, 0.01, 20);
    }
    // what the wheels and the floats throw up (plane/touch.js)
    {
        const { KINDS, THROW, LINES, WADE, FLOAT_SPRAY: F, WAKE: K } = C.touch, K0 = ["paved", "grass", "gravel", "dirt", "earth", "sand", "blacksand", "rock", "scree", "dry", "salt", "ash", "snow", "wet", "water", "film"];
        for (const k of K0) if (!KINDS[k]) bad(`touch.KINDS.${k}`, "missing");
        for (const [k, K] of Object.entries(KINDS)) {
            const w = `touch.KINDS.${k}`; if (!K0.includes(k)) bad(w, "is not one plane/touch.js knows");
            K.colour.forEach((v, i) => num(`${w}.colour[${i}]`, v, 0, 1)); num(`${w}.thick`, K.thick, 0, 1); num(`${w}.burst`, K.burst, 0, 60); num(`${w}.roll`, K.roll, 0, 60);
            num(`${w}.up`, K.up, 0, 10); num(`${w}.fall`, K.fall, 0, 10); K.size.forEach((v, i) => num(`${w}.size[${i}]`, v, 0.05, 6)); num(`${w}.life`, K.life, 0.2, 8);
        }
        num("touch.THROW.v[0]", THROW.v[0], 0, 50); num("touch.THROW.v[1]", THROW.v[1], THROW.v[0] + 0.1, 100); num("touch.THROW.most", THROW.most, 1, 10); num("touch.THROW.off", THROW.off, 0.05, 5); num("touch.THROW.dry", THROW.dry, 0.05, 10);
        for (const k of ["nose", "sink", "carry", "rain"]) num(`touch.THROW.${k}`, THROW[k], 0, 1); num("touch.THROW.beach", THROW.beach, 0, 20);
        num("touch.LINES.wide[0]", LINES.wide[0], 0.1, 3); num("touch.LINES.wide[1]", LINES.wide[1], 0, 2); num("touch.LINES.hull", LINES.hull, 0.1, 3); num("touch.LINES.fade", LINES.fade, 0.01, 2); for (const k of ["track", "half", "spread"]) num(`touch.WAKE.${k}`, K[k], 0.05, 10); num("touch.WAKE.merge[0]", K.merge[0], 0, 100); num("touch.WAKE.merge[1]", K.merge[1], K.merge[0] + 0.1, 200); for (const i of [0, 1]) { num(`touch.WAKE.fade[${i}]`, K.fade[i], 0.1, 20); num(`touch.WAKE.strong[${i}]`, K.strong[i], 0, 1); } num("touch.FLOAT_SPRAY.drops", F.drops, 0, 200); num("touch.FLOAT_SPRAY.pieces", F.pieces, 1, 8); num("touch.FLOAT_SPRAY.thick", F.thick, 0, 1); num("touch.FLOAT_SPRAY.mist", F.mist, 0, 1); for (const i of [0, 1]) num(`touch.FLOAT_SPRAY.drop[${i}]`, F.drop[i], 0.002, 0.05); for (const t of ["high", "balanced"]) num(`touch.FLOAT_SPRAY.cap.${t}`, F.cap[t], 8, 2000); for (const k of ["low", "sheet", "flat"]) { const q = F[k], w = `touch.FLOAT_SPRAY.${k}`; num(`${w}.v[0]`, q.v[0], 0, 60); num(`${w}.v[1]`, q.v[1], q.v[0] + 0.1, 80); num(`${w}.keep`, q.keep, 0, 1); num(`${w}.half`, q.half, 0.02, 3); num(`${w}.long`, q.long, 0.5, 10); num(`${w}.life`, q.life, 0.05, 3); num(`${w}.throws`, q.throws, 0, 100); } num("touch.LINES.v[1]", LINES.v[1], LINES.v[0] + 0.1, 50);
        num("touch.WADE.v[0]", WADE.v[0], 0, 20); num("touch.WADE.v[1]", WADE.v[1], WADE.v[0] + 0.1, 60); num("touch.WADE.ring", WADE.ring, 0.05, 2); num("touch.WADE.wake", WADE.wake, 0.2, 6); num("touch.WADE.sound", WADE.sound, 0.05, 1);
        const P = C.touch.SPRAY;
        num("touch.SPRAY.drops", P.drops, 0, 3000); num("touch.SPRAY.sheets", P.sheets, 0, 600); num("touch.SPRAY.kiss", P.kiss, 0, 1); num("touch.SPRAY.hold", P.hold, 0.05, 5); num("touch.SPRAY.wall", P.wall, 0.3, 1.5);
        for (const [k, v] of [["fan.out", P.fan.out], ["fan.up", P.fan.up], ["fan.keep", P.fan.keep], ["tail.up", P.tail.up], ["tail.keep", P.tail.keep], ["drop", P.drop], ["sheet", P.sheet], ["life", P.life], ["foam.churn", P.foam.churn], ["hiss.gain", P.hiss.gain], ["hiss.freq", P.hiss.freq]]) v.forEach((x, n) => num(`touch.SPRAY.${k}[${n}]`, x, 0, 8000));
        num("touch.SPRAY.foam.wide", P.foam.wide, 0.02, 2); num("touch.SPRAY.foam.strength", P.foam.strength, 0, 1);
        num("touch.SPRAY.hiss.roar", P.hiss.roar, 0, 1); const H3 = P.plume; num("touch.SPRAY.plume.rate", H3.rate, 0, 4000); [...H3.angle, ...H3.speed, ...H3.size, ...H3.life].forEach((x, n) => num(`touch.SPRAY.plume[${n}]`, x, 0, 200)); num("touch.SPRAY.plume.wide", H3.wide, 0.1, 4); num("touch.SPRAY.plume.thick", H3.thick, 0, 1); for (const [k, v] of Object.entries(P.wake)) num(`touch.SPRAY.wake.${k}`, v, 0.02, 30);
        num("touch.SPRAY.mist.rate", P.mist.rate, 0, 200); [...P.mist.size, ...P.mist.life].forEach((x, n) => num(`touch.SPRAY.mist[${n}]`, x, 0.05, 6)); num("touch.SPRAY.mist.thick", P.mist.thick, 0, 1); num("touch.SPRAY.mist.bear", P.mist.bear, 0, 9.8); num("touch.SPRAY.glass.rate", P.glass.rate, 0, 200); int("touch.SPRAY.glass.most", P.glass.most, 0); num("touch.SPRAY.foam.grow", P.foam.grow, 0, 1); num("touch.SPRAY.foam.fade", P.foam.fade, 0.01, 2);
        for (const t of ["high", "balanced"]) { int(`touch.TIERS.${t}.cap`, C.touch.TIERS[t].cap, 20, 2000); num(`touch.TIERS.${t}.share`, C.touch.TIERS[t].share, 0.05, 1); int(`touch.TIERS.${t}.spray`, C.touch.TIERS[t].spray, 100); }
    }
    // shallow water: the wading shelf off the home beaches and what water does to a wheeled aeroplane (world/shelf.js, flight/ditch.js)
    // clear water, the floor under it, the rocks in it
    if (C.reef) {
        const { CLEAR, FLOOR, HEADS, ROCK } = C.reef, light = (k, a) => { if (!Array.isArray(a) || a.length !== 3) return bad(k, "red, green, blue"); a.forEach((v, i) => num(`${k}[${i}]`, v, 0, 1)); };
        for (const k of ["absorb", "scatter"]) light(`reef.CLEAR.${k}`, CLEAR[k]);
        num("reef.CLEAR.build", CLEAR.build, 0.001, 1); num("reef.CLEAR.caustics.k", CLEAR.caustics.k, 0, 2); num("reef.CLEAR.caustics.size", CLEAR.caustics.size, 0.3, 20); num("reef.CLEAR.caustics.to", CLEAR.caustics.to, 1.5, 30); num("reef.CLEAR.wobble", CLEAR.wobble, 0, 1);
        for (const k of ["sand", "wet", "patch", "rubble", "grass"]) light(`reef.FLOOR.${k}`, FLOOR[k]);
        FLOOR.coral.forEach((c, i) => light(`reef.FLOOR.coral[${i}]`, c)); if (FLOOR.coral.length !== 6) bad("reef.FLOOR.coral", "six colours");
        for (const [k, G] of [["heads", FLOOR.heads], ["grassAt", FLOOR.grassAt]]) { num(`reef.FLOOR.${k}.from`, G.from, 0, 1); num(`reef.FLOOR.${k}.to`, G.to, G.from + 0.01, 1); G.band.forEach((v, i) => num(`reef.FLOOR.${k}.band[${i}]`, v, i ? G.band[i - 1] : 0.2, 12)); }
        for (const [t, v] of Object.entries(HEADS.far)) num(`reef.HEADS.far.${t}`, v, 0, 600);
        num("reef.HEADS.every", HEADS.every, 1.5, 12); num("reef.HEADS.tall", HEADS.tall, 0.2, 1); num("reef.HEADS.under", HEADS.under, 0.1, 1); num("reef.HEADS.cell", HEADS.cell, 16, 128);
        num("reef.ROCK.calm", ROCK.calm, 2, 40); num("reef.ROCK.least", ROCK.least, 0, 1); num("reef.ROCK.reach", ROCK.reach, ROCK.calm, 60);
        for (const I of (C.epic && C.epic.ISLES) || []) if (I.water) light(`epic.${I.key}.water`, I.water); for (const I of (C.epic && C.epic.ISLES) || []) if (I.seabed) for (const k of ["sand", "wet", "patch"]) light(`epic.${I.key}.seabed.${k}`, I.seabed[k]);
        for (const I of (C.epic && C.epic.ISLES) || []) if (I.reef) {
            const w = `epic.${I.key}.reef`;
            (I.reef.bare || []).forEach((b, i) => { num(`${w}.bare[${i}].x`, b[0], -I.R, I.R); num(`${w}.bare[${i}].z`, b[1], -I.R, I.R); num(`${w}.bare[${i}].r`, b[2], 10, 600); if (b[3] !== undefined) num(`${w}.bare[${i}].k`, b[3], 0, 1); });
            if (I.reef.hole) num(`${w}.hole.r`, I.reef.hole[2], 20, 600);
        }
    }
    if (C.shallows) {
        const { SHELF: S, WATER: W } = C.shallows, n = (k, v, lo, hi) => num(`shallows.${k}`, v, lo, hi), warm = C.graphics.SEALOOK.lagoon.warm;
        int("shallows.SHELF.bearings", S.bearings, 64); n("SHELF.end", S.end, 1.5, 6); n("SHELF.wide[0]", S.wide[0], 10, 300); n("SHELF.wide[1]", S.wide[1], S.wide[0], 400); n("SHELF.vary", S.vary, 20, 5000);
        n("SHELF.beach.to", S.beach.to, 0.5, 6); n("SHELF.beach.from[0]", S.beach.from[0], 0, 30); n("SHELF.beach.from[1]", S.beach.from[1], S.beach.from[0] + 0.5, 40); n("SHELF.drop", S.drop, 0.02, 2); n("SHELF.far", S.far, (26 - S.end) / S.drop + S.wide[1] - 50, 2000); n("SHELF.least", S.least, 4, 20); n("SHELF.drawn", S.drawn, S.wide[1], 300); int("shallows.SHELF.tile", S.tile, 64); int("shallows.SHELF.perFrame", S.perFrame, 1);
        n("SHELF.pale[0]", S.pale[0], 0.1, 1.5); n("SHELF.pale[1]", S.pale[1], S.pale[0] + 0.1, S.end);
        if (S.warm[0] !== warm[0] || S.warm[1] !== warm[1]) bad("shallows.SHELF.warm", "must be the lagoons' own (graphics.js SEALOOK.lagoon.warm)");
        n("WATER.rho", W.rho, 990, 1040); n("WATER.sand.roll", W.sand.roll, 0.01, 0.5); n("WATER.sand.brake", W.sand.brake, 0.05, 1);
        n("WATER.tyre.r", W.tyre.r, 0.1, 0.6); n("WATER.tyre.b", W.tyre.b, 0.05, 0.5); n("WATER.tyre.cd", W.tyre.cd, 0.05, 2); n("WATER.tyre.lift", W.tyre.lift, 0, 1); n("WATER.leg.b", W.leg.b, 0.02, 0.4); n("WATER.leg.cd", W.leg.cd, 0.1, 2);
        const K = W.ski;
        n("WATER.ski.stall[0]", K.stall[0], 0.5, 1.5); n("WATER.ski.stall[1]", K.stall[1], K.stall[0] + 0.05, 2); n("WATER.ski.level[0]", K.level[0], 0.3, 0.98); n("WATER.ski.level[1]", K.level[1], K.level[0] + 0.01, 1); n("WATER.ski.tip", K.tip, 0.05, 0.6); n("WATER.ski.lift", K.lift, 5, 300); n("WATER.ski.curve", K.curve, 0.02, 2); n("WATER.ski.deepest", K.deepest, 0.1, 1); n("WATER.ski.most", K.most, 25, 80); n("WATER.ski.damp", K.damp, 0, 1000); n("WATER.ski.bite", K.bite, 0.005, 0.2);
        n("WATER.ski.drag", K.drag, 0.02, 1); n("WATER.ski.deep", K.deep, 0, 2); n("WATER.ski.worst", K.worst, 0, 20); n("WATER.ski.warn", K.warn, 0.02, 0.5); n("WATER.ski.nose", K.nose, 0, 1); n("WATER.ski.lead[0]", K.lead[0], 0.02, 1); n("WATER.ski.lead[1]", K.lead[1], K.lead[0] + 0.01, 1.5);
        n("WATER.ski.push[0]", K.push[0], 0, 1); n("WATER.ski.push[1]", K.push[1], K.push[0] + 0.01, 1); n("WATER.ski.pitch", K.pitch, 0, 1); n("WATER.ski.open", K.open, 0, 1); n("WATER.ski.shake", K.shake, 0, 0.012);
        n("WATER.fold", W.fold, 0.3, 5); n("WATER.impact", W.impact, 0, 1); n("WATER.noseDrag", W.noseDrag, 1, 3); n("WATER.dig", W.dig, 0.2, 3); n("WATER.deep", W.deep, 0.2, 2);
        let float = 0; for (const [k, B] of Object.entries(W.body)) { n(`WATER.body.${k}.float`, B.float, 0.02, 1.5); n(`WATER.body.${k}.area`, B.area, 0.01, 2); float += B.float * (k === "wing" || k === "root" ? 2 : 1); }
        if (float < 1.3) bad("shallows.WATER.body", "together they must hold up more than the aeroplane weighs, or it never floats");
        n("WATER.plane", W.plane, 0, 500); n("WATER.damp", W.damp, 0, 10); n("WATER.flood.hold", W.flood.hold, 1, 60); n("WATER.flood.sink", W.flood.sink, 2, 120); n("WATER.drown", W.drown, 0, 0.5);
        n("WATER.tip.deep", W.tip.deep, 0.02, 1); n("WATER.tip.v", W.tip.v, 1, 40); n("WATER.over.sin", W.over.sin, 0.3, 0.95); n("WATER.over.dug", W.over.dug, 0.2, W.over.sin); n("WATER.over.v", W.over.v, 0.5, 10); n("WATER.hold", W.hold, 0, 20); n("WATER.standing", W.standing, 0.005, 0.5);
    }
    // which game this is, and a line for each aircraft in free flying's chooser
    if (typeof C.mode.MODE.free !== "boolean") bad("mode.MODE.free", "must be true or false");
    {
        const F = isleview.FAR, n = (k, v, lo, hi) => num(`isleview.FAR.${k}`, v, lo, hi);
        n("haze", F.haze, 0.1, 1); n("from", F.from, 0, 20000); n("to", F.to, F.from + 1000, 30000); n("foot", F.foot, 1, 1000); n("low", F.low, F.haze, 1);
        n("clear[0]", F.clear[0], 0.00002, 0.001); n("clear[1]", F.clear[1], F.clear[0] + 0.000001, 0.001); n("fade[0]", F.fade[0], 0.3, 1); n("fade[1]", F.fade[1], F.fade[0] + 0.01, 1); n("white", F.white, 0.3, 2);
        n("thin[0]", F.thin[0], 0, 0.8); n("thin[1]", F.thin[1], F.thin[0], 0.8); n("peak", F.peak, 50, 2000); n("pale", F.pale, 0, 0.8); F.warm.forEach((v, i) => n(`warm[${i}]`, v, 0.5, 1.2)); F.band.forEach((v, i) => n(`band[${i}]`, v, i ? F.band[i - 1] + 500 : 0, 25200));
    }
    num("isleview.BANK.near[0]", isleview.BANK.near[0], 0, 20000); num("isleview.BANK.near[1]", isleview.BANK.near[1], isleview.BANK.near[0] + 500, 30000);
    for (const [k, v] of Object.entries(isleview.VIEW)) if (v.bank) { const b = v.bank, n = (f, lo, hi) => num(`isleview.${k}.bank.${f}`, b[f], lo, hi); n("n", 1, 200); n("r", 100, 9000); n("y", 100, 3000); n("h", 0, 1000); n("size", 100, 4000); n("wide", 0.5, 5); n("strength", 0.05, 1); n("base", 50, b.y); }
    for (const [k, v] of Object.entries(isleview.VIEW)) {
        const w = `isleview.${k}`; if (!C.epic.ISLES.some(e => e.key === k)) bad(w, "is not an island");
        if (v.ground && !["dune", "salt", "ash", "ice", "dry", "karst"].includes(v.ground.kind)) bad(`${w}.ground.kind`, "is not one world/isleskin.js knows");
        for (const [f, n] of [["vents", 3], ["springs", 4]]) for (const [i, q] of ((v.ground && v.ground[f]) || []).entries()) if (!(q.length === n && q.every(Number.isFinite))) bad(`${w}.ground.${f}[${i}]`, `must be ${n} numbers`);
        if (v.strip && !(v.strip.length === 3 && v.strip.every(c => c >= 0 && c <= 255))) bad(`${w}.strip`, "must be three numbers from 0 to 255");
        if (v.runway) {
            for (const c of ["base", "patch", "stone", "rut"]) if (!/^#[0-9a-f]{6}$/i.test(v.runway[c])) bad(`${w}.runway.${c}`, "must be a colour");
            num(`${w}.runway.stones`, v.runway.stones, 0, 1);
        }
        if (v.near !== undefined) num(`${w}.near`, v.near, 5000, C.epic.BUILD.near);
        for (const [i, p] of (v.props || []).entries()) { str(`${w}.props[${i}].model`, p.model); if (!(p.at && p.at.length === 2 && p.at.every(Number.isFinite))) bad(`${w}.props[${i}].at`, "must be [x, z]"); }
    }
    // every island brings its own sign and line for the maps and the start list
    for (const e of C.epic.ISLES) {
        if (e.held) continue;
        const w = `isleview.${e.key}.mark`, M = (isleview.VIEW[e.key] || {}).mark;
        if (!M) { bad(w, "is missing: the maps and the start list show every island by it"); continue; }
        str(`${w}.say`, M.say);
        str(`${w}.hood`, M.hood);
        if (!(M.sign && M.sign.length && M.sign.every(([c, d, line]) => /^#[0-9a-f]{6}$/.test(c) && /^M[-0-9a-zA-Z. ]+$/.test(d) && (line === undefined || line > 0)))) bad(`${w}.sign`, "must be shapes of [colour, SVG path, line width]");
    }
    for (const k of ["main", "easy"]) if (!(C.mode.OFF_CHART[k] || []).every(n => Number.isInteger(n) && n > 0 && n < 100)) bad(`mode.OFF_CHART.${k}`, "must be island numbers, and never Home Key");
    for (const k of Object.keys(C.mode.OPEN_ISLES)) { str(`mode.OPEN_ISLES.${k}`, C.mode.OPEN_ISLES[k]); if (!C.epic.ISLES.some(e => e.key === k && !e.held)) bad(`mode.OPEN_ISLES.${k}`, "is not an island of this game"); }
    for (const [k, M] of Object.entries(C.mode.MEET)) {
        const w = `mode.MEET.${k}`, D = C.epic.ISLES.find(e => e.key === k); str(`${w}.name`, M.name);
        if (!C.mode.OPEN_ISLES[k] || !D) bad(w, "is not an island free flying starts from");
        else if (!M.species.length || M.species.some(s => !(D.herds || []).some(h => h.species === s))) bad(`${w}.species`, "has an animal that isn't on the island");
        if (![M.x, M.z].every(Number.isFinite) || !(M.near > 0)) bad(w, "needs a place and a distance");
        const o = M.hosts; if (o) { str(`${w}.hosts.say`, o.say); if (!C.creatures.SPECIES[o.herd.species] || !(o.herd.n > 0) || o.haunt.at.length !== 2 || !(o.haunt.r >= 20)) bad(`${w}.hosts`, "needs a kind, a number and a place"); }
    }
    for (const id of Object.keys(AIRCRAFT)) str(`mode.FLY_WORDS.${id}`, C.mode.FLY_WORDS[id]);
    for (const id of Object.keys(AIRCRAFT)) str(`mode.FLY_GOOD.${id}`, C.mode.FLY_GOOD[id]);
    for (const k of ["home", ...Object.keys(C.mode.OPEN_ISLES)]) str(`mode.PLACE_WORDS.${k}`, C.mode.PLACE_WORDS[k]);
    for (const id of Object.keys(C.mode.FLY_WORDS)) if (!AIRCRAFT[id]) bad(`mode.FLY_WORDS.${id}`, "is not an aircraft");

    // the challenges (src/challenges.js), the records and the computer pilots on their tables (src/board.js)
    if (C.challenges) {
        const { CHALLENGES: list, MEDALS: M, MAX } = C.challenges, islesBy = new Map(C.epic.ISLES.map(e => [e.key, e]));
        if (!(0 < M.bronze && M.bronze < M.silver && M.silver < M.gold && M.gold <= MAX)) bad("challenges.MEDALS", "must rise, up to MAX");
        unique("challenges", list.map(c => c.id));
        for (const c of list) {
            const w = `challenges.${c.id}`, I = islesBy.get(c.isle);
            str(`${w}.name`, c.name); str(`${w}.tag`, c.tag); str(`${w}.brief`, c.brief); str(`${w}.place`, c.place); int(`${w}.v`, c.v, 1);
            if (!I) { bad(`${w}.isle`, "is not an island"); continue; }
            if (!AIRCRAFT[c.ac]) bad(`${w}.ac`, "is not an aircraft");
            if (!C.weather.WEATHER[c.wx.kind]) bad(`${w}.wx`, "is not a weather"); int(`${w}.wx.seed`, c.wx.seed, 1);
            num(`${w}.wind.from`, c.wind.from, 0, 360); num(`${w}.wind.spd`, c.wind.spd, 0, 15); num(`${w}.clock`, c.clock, 0, 24); num(`${w}.limit`, c.limit, 20, 180);
            num(`${w}.start.speed`, c.start.speed, 20, 80); num(`${w}.start.throttle`, c.start.throttle, 0, 1);
            // (every place in the island's own frame, on or close by it: a course moves with its island)
            const near = (k, p) => { if (!(Array.isArray(p) && p.length === 2 && p.every(Number.isFinite) && Math.hypot(...p) <= I.R * 1.2)) bad(k, "is not a place on the island, in its own frame"); };
            if (c.kind === "spot") {
                const rw = I.places.find(p => p.key === c.strip);
                if (!rw) bad(`${w}.strip`, "is not a strip of the island");
                else num(`${w}.line`, c.line, 20, rw.len * 0.6);
                if (c.sense !== 1 && c.sense !== -1) bad(`${w}.sense`, "must be 1 or -1");
                num(`${w}.start.back`, c.start.back, 200, 3000); num(`${w}.start.up`, c.start.up, 15, 400);
                const S = c.score; if (S.line[0][1] + S.soft[0] + S.straight[0] !== MAX) bad(`${w}.score`, "the parts must add up to MAX");
                if (!(S.soft[1] < S.soft[2]) || S.line.some((p, i) => i && !(p[0] > S.line[i - 1][0] && p[1] < S.line[i - 1][1])) || S.line[S.line.length - 1][1] !== 0) bad(`${w}.score`, "full must be under zero, and the line's points fall to nothing");
                for (const k of ["bronze", "silver", "gold"]) num(`${w}.score.needs.${k}`, S.needs[k], 0, S.line[0][1]);
                num(`${w}.off`, c.off, 0, 1);
            } else if (c.kind === "gates") {
                near(`${w}.start.at`, c.start.at); num(`${w}.start.y`, c.start.y, 5, 2000);
                if (!Array.isArray(c.gates) || c.gates.length < 2) bad(`${w}.gates`, "a row of two gates or more");
                else c.gates.forEach((g, i) => { near(`${w}.gates[${i}]`, g.at); num(`${w}.gates[${i}].hdg`, g.hdg, 0, 360); num(`${w}.gates[${i}].w`, g.w, 8, 100); num(`${w}.gates[${i}].y[1]`, g.y[1], g.y[0] + 12, 2500); });
                if (!(c.time[0] < c.time[1])) bad(`${w}.time`, "full points must take less than none"); num(`${w}.miss`, c.miss, 0, 30); num(`${w}.each`, c.each, 0, MAX / c.gates.length);
            } else if (c.kind === "skim") {
                if (!Array.isArray(c.line) || c.line.length < 2) bad(`${w}.line`, "a line of two points or more"); else c.line.forEach((p, i) => near(`${w}.line[${i}]`, p));
                num(`${w}.wide`, c.wide, 5, 200); num(`${w}.under`, c.under, 2, 50); num(`${w}.start.back`, c.start.back, 50, 1000); num(`${w}.start.y`, c.start.y, 3, 100);
                const N = c.narrows; if (!Array.isArray(N.at) || N.at.some((s, i) => !(s > (i ? N.at[i - 1] : 0)))) bad(`${w}.narrows.at`, "distances along the line, rising"); num(`${w}.narrows.w`, N.w, 6, c.wide); num(`${w}.narrows.under`, N.under, 1.5, c.under); num(`${w}.narrows.for`, N.for, 20, 1000);
                num(`${w}.rate.base`, c.rate.base, 0.001, 1); num(`${w}.rate.low`, c.rate.low, 0, 1); num(`${w}.rate.mult`, c.rate.mult, 1, 10); num(`${w}.rate.grow`, c.rate.grow, 10, 5000); num(`${w}.rate.gap`, c.rate.gap, 0, 5); num(`${w}.deep.from`, c.deep.from, 0.01, 0.4); num(`${w}.deep.for`, c.deep.for, 5, 1000); num(`${w}.deep.bonus`, c.deep.bonus, 0, MAX);
            } else bad(`${w}.kind`, "is not a kind of challenge");
        }
        const R = C.records.RECORDS; unique("records", [...list, ...R].map(c => c.id));
        for (const r of R) { str(`records.${r.id}.name`, r.name); int(`records.${r.id}.v`, r.v, 1); num(`records.${r.id}.least`, r.least, 1, 1e6);
            if (Array.isArray(r.under) && r.under.some((q, i) => !(q[1] > 0 && (i ? q[0] > r.under[i - 1][0] && q[1] < r.under[i - 1][1] : q[0] === 0)))) bad(`records.${r.id}.under`, "from 0 m, each ceiling lower and further on"); if (!["m", "s", "cm/s"].includes(r.unit)) bad(`records.${r.id}.unit`, "must be m, s or cm/s"); }
        for (const [t, L] of Object.entries(C.rivals.RIVALS)) {
            const c = list.find(q => q.id === t);
            if (!c && !R.some(q => q.id === t)) bad(`rivals.${t}`, "is not a table");
            unique(`rivals.${t}`, L.map(q => q[0]));
            L.forEach(([name, score, measure], i) => { str(`rivals.${t}[${i}].name`, name); if ([...name].length > 12) bad(`rivals.${t}[${i}].name`, "is longer than a name may be"); num(`rivals.${t}[${i}].score`, score, 0, c ? MAX : 1e6); if (c) str(`rivals.${t}[${i}].measure`, measure); });
        }
    }

    return errs;
}
