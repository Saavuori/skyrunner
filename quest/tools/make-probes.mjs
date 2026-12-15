// Writes quest/Tests/Fixtures/cross-probes.json: the web build's world at many generated inputs, for the C# core's
// cross-check (quest/Tests/Core.Tests/CrossProbeTests.cs) beyond the fixed points of tests/fixtures/determinism.json.
//   node quest/tools/make-probes.mjs            write it
//   node quest/tools/make-probes.mjs --check    compare with the stored file (exit 1 if they differ)
// The inputs are drawn from a fixed seed and stored with the values, so the C# test reads the same inputs:
//   points  unit vectors over the whole planet and near home: the height, the drawn surface, the geography, the
//           climate and the biome (on flat ground and on a slope)
//   sites   level-9 cells on land and around them: the settlement (or null), its strip, the levelled ground by it
//   tiles   terrain tiles under some of those settlements and elsewhere: their arrays' digests, props included
import fs from "fs";
import * as D from "../../src/world/dmath.js";
import * as P from "../../src/world/planet.js";
import * as G from "../../src/world/geo.js";
import * as C from "../../src/world/climate.js";
import * as H from "../../src/world/height.js";
import * as B5 from "../../src/world/biome.js";
import * as S from "../../src/world/sites.js";
import * as T from "../../src/world/tilegen.js";

const file = new URL("../Tests/Fixtures/cross-probes.json", import.meta.url);
function digest(a) {
    const f = a instanceof Float64Array ? a : a instanceof Float32Array ? Float64Array.from(a) : null;
    const u = f ? new Uint32Array(f.buffer, f.byteOffset, f.length * 2) : Uint32Array.from(a, v => v >>> 0);
    let h = 0x811c9dc5 ^ u.length;
    for (let i = 0; i < u.length; i++) h = D.mix32((h ^ u[i]) >>> 0) ^ i;
    return (h >>> 0).toString(16);
}

const r = D.rng(20261215);
const points = [];
for (let i = 0; i < 240; i++) { const z = 2 * r() - 1, t = D.TAU * r(), s = Math.sqrt(1 - z * z); points.push([s * D.dcos(t), z, s * D.dsin(t)]); }
for (let i = 0; i < 120; i++) { const a = D.TAU * r(), d = 700000 * Math.sqrt(r()); const u = P.homeFrame.toUnit(D.dsin(a) * d, D.dcos(a) * d); points.push([u[0], u[1], u[2]]); }

const point = p => {
    const g = G.sample(p[0], p[1], p[2], {}), h = H.heightAt(p), c = C.climateAt(p[0], p[1], p[2], h);
    const bio = s => { const b = B5.biomeAt(p[0], p[1], p[2], h, s); return [Array.from(b.w), b.T, b.A, b.forest, b.tundra, b.rock, b.snow, b.beach, b.sea || 0, b.cover || 0, Array.from(b.colour), Array.from(b.layers), B5.familyAt(b)]; };
    return { h, surface: H.surfaceAt(p), geo: [g.h, g.crust, g.landW, g.plate, g.other, g.edge, g.conv, g.uplift, g.home], climate: [c.temperature, c.rain, c.moist, c.evaporation, c.aridity, c.lat, c.coastKm, c.biome], flat: bio(0), slope: bio(0.35) };
};

// cells: the 3 × 3 blocks round the first land points (sites compete with their neighbours, so whole blocks)
const cells = [], seen = new Set();
for (const p of points) {
    if (cells.length >= 270) break;
    if (H.heightAt(p) < 20) continue;
    const t = S.cellOf(p);
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const x = t.x + dx, y = t.y + dy, k = `${t.face}/${x}/${y}`;
        if (x < 0 || y < 0 || x >= 512 || y >= 512 || seen.has(k)) continue;
        seen.add(k); cells.push([t.face, x, y]);
    }
}
// towns and hubs are rare (a few in a thousand cells): the blocks round one of each, found by a scan of face 5
for (const [face, cx, cy] of [[5, 52, 112], [5, 43, 117]]) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    const k = `${face}/${cx + dx}/${cy + dy}`;
    if (!seen.has(k)) { seen.add(k); cells.push([face, cx + dx, cy + dy]); }
}
const site = ([face, x, y]) => {
    const s = S.site(face, x, y);
    if (!s) return null;
    const rw = s.rw, v = S.village(s), F = S.frameOf(s), around = [];
    // the ground by the strip: on it, at its ends, beside it, in its approach, among the houses and beyond
    for (const [a, c] of [[0, 0], [rw.len * 0.4, 3], [-rw.len / 2 - 30, -8], [rw.len / 2 + 300, 10], [20, rw.hw + 40], [v.a, v.c], [rw.len, 400], [-900, -250]]) {
        const u = F.toUnit(a * rw.dx + c * rw.dz, a * rw.dz - c * rw.dx), raw = H.heightAt(u);
        around.push([S.padAt(s, u, raw), S.clearAt(s, u), H.groundHeight(u), H.surfaceAt(u)]);
    }
    return { key: s.key, id: s.id, strip: s.strip, name: s.name, tier: s.tier, family: s.family, w: s.w, score: s.score, coast: s.coast, river: s.river, lake: s.lake, u: s.u,
        rw: [rw.len, rw.hw, rw.surf, rw.elev, rw.slope, rw.dx, rw.dz, rw.cut, rw.wind.from, rw.wind.spd], houses: s.houses, seed: s.seed, R: s.R, village: [v.a, v.c, v.r], around };
};
const sites = cells.map(site);

// tiles: the level-11 and level-13 tiles under the first settlements (levelled ground, props kept clear), and a few
// coarser ones over the planet
const tiles = [];
for (const s of sites.filter(Boolean).filter((s, i) => i < 3 || s.tier === "hub")) for (const [level, N] of [[11, 16], [13, 16]]) { const t = P.unitToTile(s.u, level).tile; tiles.push([t.face, level, t.x, t.y, N]); }
for (const p of points.slice(0, 4)) { const t = P.unitToTile(p, 8).tile; tiles.push([t.face, 8, t.x, t.y, 32]); }
const tile = ([face, level, x, y, N]) => {
    const t = { face, level, x, y }, o = T.buildTile(t, N, { props: 1 });
    return { minH: o.minH, maxH: o.maxH, size: o.size, empty: o.empty, c: o.c, tx: o.tx, ty: o.ty, site: o.site ? [o.site[0], o.site[1] ? o.site[1].id : null] : null, org: o.org || null,
        pos: o.pos ? digest(o.pos) : null, h: o.h ? digest(o.h) : null, grad: o.grad ? digest(o.grad) : null, col: o.col ? digest(o.col) : null, lay: o.lay0 ? [digest(o.lay0), digest(o.lay1)] : null,
        props: o.props ? [o.props.n, digest(o.props.at), digest(o.props.y), digest(o.props.s), digest(o.props.yaw), digest(o.props.kind), digest(o.props.tint)] : null };
};

const out = { inputs: { points, cells, tiles }, points: points.map(point), sites, tiles: tiles.map(tile) };
const text = JSON.stringify(out, null, 1) + "\n";
const found = sites.filter(Boolean).length;
if (process.argv.includes("--check")) {
    const old = fs.existsSync(file) ? fs.readFileSync(file, "utf8").replace(/\r\n/g, "\n") : "";
    if (old !== text) { console.error("quest/Tests/Fixtures/cross-probes.json differs from what the web build makes now: run node quest/tools/make-probes.mjs"); process.exit(1); }
    console.log(`cross-probes.json matches the web build (${points.length} points, ${cells.length} cells with ${found} settlements, ${tiles.length} tiles)`);
} else {
    fs.mkdirSync(new URL(".", file), { recursive: true });
    fs.writeFileSync(file, text);
    console.log(`wrote quest/Tests/Fixtures/cross-probes.json: ${points.length} points, ${cells.length} cells with ${found} settlements, ${tiles.length} tiles`);
}
