// ---------- where the dolphins and the whales live ----------
// Every tile of the planet's level SEA_LIFE.level may be home to a school of dolphins and to one group of whales: drawn from
// the world's own streams (planet.js worldStream), so they are the same in every game, on every machine and in any frame, with
// IDs that never change ("sea.dolphin.<face>.<x>.<y>"). A home needs the right depth of water, the right way off the land, and
// to be clear of the water by a strip that a flying boat lands on. Pure: no drawing, and it runs in Node.
import { SEA_LIFE } from "../data/creatures.js";
import { epicIsles } from "../world/epic.js";
import { surfaceAt } from "../world/height.js";
import { EASY, island } from "../world/islands.js";
import { TAU, dcos, dsin, hypot } from "../world/dmath.js";
import { encodeTile, homeFrame, localFrame, tileToUnit, unitToTile, worldStream } from "../world/planet.js";

// the islands of the home sea, as circles, and their strips (each made once)
let isles = null;
function homeIsles() {
    if (isles) return isles;
    isles = { land: [], strips: [] };
    for (let k = 0; k < 16; k++) for (const n of [k, EASY + k]) {
        const is = island(n); isles.land.push({ x: is.x, z: is.z, R: is.R }); if (is.rw) isles.strips.push(is.rw);
        for (const t of is.islets || []) isles.land.push({ x: t.x, z: t.z, R: t.R });
    }
    for (const e of epicIsles) { isles.land.push({ x: e.X, z: e.Z, R: e.D.R }); for (const s of e.places) if (s.rw) isles.strips.push(s.rw); }
    return isles;
}
// is (x, z) on the water kept free for landing at strip rw? more: metres added all round
export function inLane(rw, x, z, more = 0) {
    const L = SEA_LIFE.lane, px = x - rw.x, pz = z - rw.z, a = Math.abs(px * rw.dx + pz * rw.dz), c = Math.abs(px * rw.dz - pz * rw.dx);
    return a < rw.len / 2 + L.beyond + more && c < L.side + more;
}
const HOME_REACH = 135000;
// how far (m) the nearest land is from a point of the home sea, by the islands' own sizes
export function offLand(x, z) { let d = 1e9; for (const o of homeIsles().land) d = Math.min(d, hypot(o.x - x, o.z - z) - o.R); return d; }
// is this water fit for a kind? p: the unit vector; h: that place in the home frame
function fit(K, p, h) {
    const floor = surfaceAt(p); if (-floor < K.deep[0] || -floor > K.deep[1]) return false;
    const near = K.shore[0], far = K.shore[1]; let off = 1e9;
    const home = hypot(h.x, h.z) < HOME_REACH;
    if (home) { off = offLand(h.x, h.z); if (off < near) return false; if (homeIsles().strips.some(rw => inLane(rw, h.x, h.z, 260))) return false; }
    // the generated coasts: looked for on rings round it
    const F = localFrame(p), ring = r => { for (let k = 0; k < 8; k++) { const a = k * TAU / 8, q = F.toUnit(dcos(a) * r, dsin(a) * r); if (surfaceAt(q) > -1.5) return true; } return false; };
    if (ring(near * 0.5) || ring(near)) return false;
    return off < far || far >= 1e9 || ring(far * 0.6) || ring(far);
}
const known = new Map();
// the homes in one tile: [{ id, species, p (unit vector), n, calf, seed }]
export function homesIn(tile) {
    const key = `${tile.face}.${tile.x}.${tile.y}`; let L = known.get(key); if (L) return L;
    L = []; const K = SEA_LIFE.kinds, R = worldStream(encodeTile(tile), "sea life");
    // (every number is drawn whether or not it is used: a change to one kind moves no other)
    const draw = () => ({ u: R(), fx: 0.08 + 0.84 * R(), fy: 0.08 + 0.84 * R(), n: R(), calf: R(), seed: Math.floor(R() * 4294967296) }), D = { dolphin: draw(), bluewhale: draw(), humpback: draw() };
    for (const s of ["dolphin", "bluewhale", "humpback"]) {
        const d = D[s], k = K[s]; if (d.u >= k.chance || (s === "humpback" && L.some(q => q.species === "bluewhale"))) continue;
        const p = tileToUnit(tile, d.fx, d.fy); if (!fit(k, p, homeFrame.fromUnit(p))) continue;
        L.push({ id: `sea.${s}.${key}`, species: s, p, n: k.n[0] + Math.floor(d.n * (k.n[1] - k.n[0] + 1)), calf: d.calf < k.calf, seed: d.seed });
    }
    if (known.size > 600) known.clear();
    known.set(key, L); return L;
}
const always = SEA_LIFE.always.map((q, i) => ({ id: q.id, species: q.species, p: homeFrame.toUnit(q.at[0], q.at[1]), n: q.n, calf: q.calf === undefined ? i % 2 === 0 : q.calf, patrol: q.patrol, seed: 7001 + i * 131 }));
// every home within `reach` m of (x, z) of frame F: each with its place there
export function homesNear(F, x, z, reach) {
    const out = [], seen = new Set(), step = 2000, add = h => { const q = F.fromUnit(h.p), d = hypot(q.x - x, q.z - z); if (d < reach) out.push({ ...h, x: q.x, z: q.z, d }); };
    for (let dz = -reach; dz <= reach; dz += step) for (let dx = -reach; dx <= reach; dx += step) {
        const { tile } = unitToTile(F.toUnit(x + dx, z + dz), SEA_LIFE.level), k = tile.face + "." + tile.x + "." + tile.y;
        if (seen.has(k)) continue; seen.add(k); for (const h of homesIn(tile)) if (!always.some(q => q.species === h.species && near3(q.p, h.p) < 2500)) add(h);
    }
    for (const h of always) if (near3(h.p, F.toUnit(x, z)) < 200000) add(h);
    return out.sort((a, b) => a.d - b.d);
}
const near3 = (a, b) => homeFrame.R * Math.sqrt((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2);
