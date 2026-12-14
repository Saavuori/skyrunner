// The world's deterministic maths at known inputs: maths functions, hashes, noise, random streams, tile IDs and the
// home archipelago's islands, strips and heights. tests/flight.test.js runs probe() in Node and in the browser and
// compares both, number for number, with the stored values in tests/fixtures/determinism.json; any difference
// means the world would not be the same everywhere (or that a change moved it: then regenerate the file with
// tests/fixtures/make-determinism.mjs, and say so in the ROADMAP). An ES module with relative imports, so the same
// file loads in Node and from the test server.
import * as D from "../src/world/dmath.js";
import * as P from "../src/world/planet.js";
import * as I from "../src/world/islands.js";
import * as ids from "../src/world/ids.js";

export function probe() {
    const out = {};
    // the maths functions, over small, large and awkward arguments
    const args = [0, 1e-9, 0.1, 0.5, 0.7853981633974483, 1, 1.5707963267948966, 2, 3.141592653589793, 4.5, 10, -7.25, 100.125, 1234.5678, -98765.4321, 3e5 + 0.3, 2.5e7 + 0.77];
    out.sin = args.map(D.dsin); out.cos = args.map(D.dcos); out.tan = args.slice(0, 6).map(D.dtan);
    const at = [0, 0.3, -0.41, 0.4142135623730951, 0.9, 1, 1.7, -3, 12.5, 1e6];
    out.atan = at.map(D.datan);
    out.atan2 = [[1, 1], [1, -1], [-1, -1], [-1, 1], [0, -2], [3, 0], [-0.5, 2], [250, -1300]].map(([y, x]) => D.datan2(y, x));
    out.exp = [0, 1e-8, 0.5, 1, -1, 2.302585092994046, 10, -20.5, 300, -700].map(D.dexp);
    out.log = [1, 1e-300, 1e-8, 0.5, 2, Math.E, 10, 1234.5, 1e300, 5e-324].map(D.dlog);
    out.pow = [[0.3, 1.4], [0.02, 1.4], [0.9, 1.4], [2, 0.5], [10, -2.5], [1.5, 30], [-2, 3], [0.75, 1.5]].map(([x, y]) => D.dpow(x, y));
    // hashes
    out.mix32 = [0, 1, 0xdeadbeef, 0xffffffff].map(D.mix32);
    out.hash2 = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [-5, 17, 99], [123456, -654321, 20261214], [2147483647, -2147483648, 1]].map(([x, y, s]) => D.hash2(x, y, s));
    out.hash3 = [[0, 0, 0, 0], [7, -3, 11, 5]].map(([x, y, z, s]) => D.hash3(x, y, z, s));
    out.hashStr = ["", "a", "vegetation", "home.strip.07", "ünïcødé ✈"].map(s => D.hashStr(s));
    out.hashNum = [0, 1, 4294967296, 2 ** 52 + 12345].map(n => D.hashNum(n));
    out.rng = (() => { const r = D.rng(7001); return Array.from({ length: 6 }, r); })();
    // noise, at coordinates near and far from the origin
    const pts = [[0, 0], [0.5, 0.25], [3.7, -1.2], [-12.34, 56.78], [1000.1, -2000.2], [123456.7, 76543.21]];
    out.vnoise = pts.map(([x, y]) => D.vnoise(x, y, 42));
    out.gnoise = pts.map(([x, y]) => D.gnoise(x, y, 42));
    out.fbm = pts.map(([x, y]) => D.fbm(D.gnoise, x, y, { octaves: 5, seed: 7 }));
    out.warp = pts.map(([x, y]) => D.warp(x, y, { amp: 30, scale: 200, seed: 3 }));
    out.legacyNoise = pts.map(([x, y]) => D.legacyNoise(x, y));
    out.legacyFbm = pts.map(([x, y]) => D.legacyFbm(x, y));
    // named streams: the first numbers of a few, and that their names keep them apart
    const st = (tile, name) => { const r = P.worldStream(tile, name); return Array.from({ length: 5 }, () => r.u32()); };
    const home = P.encodeTile(P.HOME_TILE);
    out.streams = { terrain: st(home, "terrain"), vegetation: st(home, "vegetation"), keyed: st(P.tileKey(P.HOME_TILE), "terrain"), other: st(P.encodeTile({ face: 3, level: 12, x: 4095, y: 0 }), "airfields"), raw: Array.from({ length: 3 }, D.stream(1, 1, "x", "y")) };
    // the world and its tiles
    out.world = { id: P.WORLD_ID, seed: P.WORLD_SEED, generatorVersion: P.GENERATOR_VERSION, definitionVersion: P.DEFINITION_VERSION, radius: P.RADIUS, levels: P.LEVELS };
    const tiles = [P.HOME_TILE, { face: 0, level: 0, x: 0, y: 0 }, { face: 2, level: 1, x: 1, y: 0 }, { face: 5, level: 3, x: 7, y: 7 }, { face: 3, level: 12, x: 4095, y: 0 }, { face: 4, level: 22, x: 4194303, y: 123 }];
    out.tiles = tiles.map(t => ({ key: P.tileKey(t), id: P.encodeTile(t), back: P.tileKey(P.decodeTile(P.encodeTile(t))), nb: P.neighbours(t).map(P.tileKey), centre: P.tileToUnit(t), corner: P.tileToUnit(t, 0, 1) }));
    const F = P.homeFrame;
    out.frame = { anchor: F.anchor, east: F.east, north: F.north, latLon: P.latLon(F.anchor),
        points: [[0, 0], [2600, -1800], [-15000, 42000], [60000, 60000]].map(([x, z]) => { const u = F.toUnit(x, z), b = F.fromUnit(u); return { u, back: [b.x, b.z], tile: P.tileKey(F.tileAt(x, z, P.LEVELS.terrain)), detail: P.tileKey(F.tileAt(x, z, P.LEVELS.detail)) }; }),
        homeTile: (c => [c.x, c.z])(F.tileCentre(P.HOME_TILE)) };
    // the home archipelago: every island's ID, tile and strip, and heights over it and along its strip
    const isl = [];
    for (let k = 0; k < 12; k++) isl.push(I.island(k));
    for (let m = 0; m < 6; m++) isl.push(I.island(I.EASY + m));
    out.islands = isl.map(is => {
        const rw = is.rw, h = [];
        for (let i = 0; i < 24; i++) { const a = i * 2.399963229728653, d = (i + 0.5) / 24 * is.R * 1.3; h.push(I.landH(is, is.x + D.dcos(a) * d, is.z + D.dsin(a) * d)); }
        const strip = [-0.5, -0.25, 0, 0.25, 0.5].map(f => { const x = rw.x + rw.dx * rw.len * f, z = rw.z + rw.dz * rw.len * f; return [I.landH(is, x, z), I.rwElevAt(rw, x, z)]; });
        return { id: is.id, n: is.n, name: is.name, tile: is.tile, x: is.x, z: is.z, R: is.R, type: is.type || null, islets: is.islets.map(t => [t.id, t.tile, t.x, t.z, t.R]),
            rw: { id: rw.id, x: rw.x, z: rw.z, dx: rw.dx, dz: rw.dz, len: rw.len, hw: rw.hw, elev: rw.elev, slope: rw.slope, surf: rw.surf }, h, strip, wind: [is.wind0.from, is.wind0.spd] };
    });
    // the ground over the first islands, as groundAt (world/jobs.js) takes it: the highest of every island's land
    const land = isl.slice(0, 4).flatMap(is => [is, ...is.islets]).concat(isl.slice(12, 15));
    const g = (x, z) => land.reduce((h, is) => Math.max(h, I.landH(is, x, z)), -25);
    out.ground = [];
    for (let i = 0; i < 40; i++) out.ground.push(g(-3000 + (i % 8) * 900 + i * 7.3, -9000 + Math.floor(i / 8) * 2300 - i * 3.1));
    // IDs
    out.ids = { strip: [0, 7, 100, 103].map(ids.stripId), island: [0, 7, 100, 103].map(ids.islandId), parse: ["home.strip.07", "home.strip.easy.03", "home.islet.04.1", "home.strip.7", "home.strip.100", "away.strip.01"].map(ids.parseHome),
        reach: ids.reachOf(["home.strip.00", "home.strip.easy.09", "home.strip.04", "nonsense"]), byId: ["home.island.03", "home.strip.easy.02", "home.islet.03.0"].map(id => { const is = I.byId(id); return is ? is.id : null; }) };
    return out;
}
