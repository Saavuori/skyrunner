import { PI, TAU, datan2, dcos, dsin, hash2, hypot, legacyNoise as noise, rng, smooth, u01 } from "./dmath.js";
import { ISLAND as HOME_ISLAND } from "../data/homekey.js";
import { homeKeep } from "./homeplan.js";
import { rwLocal, rwBlend } from "./islands.js";
import { BOATS, FLORA, FLORA_TYPES, FORMS, HOUSES, LANDMARKS, LANDMARK_RULES, PLANTS, ROCKS, ROCK_TYPES, STANDS, UNDERGROWTH, VILLAGES, VILLAGE_RULES } from "../data/scenery.js";
import { KINDS as BIOME_KINDS } from "../data/biomes.js";

// ---------- where the scenery stands: plants, rocks, villages, boats and landmarks, by rule ----------
// Pure placement, no three.js: an island's height grid (the one its terrain mesh was built from) in, lists of things
// with positions out. Everything is seeded from the island's own hashed seed (sceneSeed), so it is the same on every
// visit and for everyone, and adds no draw to the seeds the rest of the world uses. The rules and numbers are content,
// in src/data/scenery.js; tests/flight.test.js checks the results against them.
export const sceneSeed = is => is.n !== undefined ? Math.imul(is.n + 13, 0x2c1b3c6d) ^ 0x297a2d39 : Math.imul(Math.floor(is.seed * 1e6) + 5, 0x7feb352d) ^ 0x1b873593;
export const PLANT_NAMES = Object.keys(PLANTS);
export const ROCK_NAMES = [...new Set(ROCKS.flatMap(r => Object.keys(r.rocks)).concat(Object.values(ROCK_TYPES).flatMap(t => t.swap ? Object.values(t.swap) : [])))];
// the island type the rules use: islets have none of their own, easy islands are tropical
export const typeOf = is => is.type || "tropical";
const DEG = PI / 180;

// ---------- the height grid ----------
// from the terrain mesh's vertices (world/vegetation.js buildLand): heights, the up component of the normals, and the
// distance to the waterline (+ inland, - out to sea) by a two-pass chamfer transform
export function makeGrid(is, size, seg, pos, nrm) {
    const n = seg + 1, step = size / seg, x0 = is.x - size / 2, z0 = is.z - size / 2;
    const h = new Float32Array(n * n), ny = new Float32Array(n * n);
    for (let i = 0; i < pos.count; i++) {
        const ix = Math.round((pos.getX(i) + size / 2) / step), iz = Math.round((pos.getZ(i) + size / 2) / step), k = iz * n + ix;
        h[k] = pos.getY(i); ny[k] = nrm.getY(i);
    }
    const dist = sea => {
        const d = new Float32Array(n * n), D = 1e9, s2 = step * Math.SQRT2;
        for (let k = 0; k < n * n; k++) d[k] = (h[k] < 0) === sea ? 0 : D;
        for (let z = 0; z < n; z++) for (let x = 0; x < n; x++) { const k = z * n + x; let v = d[k]; if (x) v = Math.min(v, d[k - 1] + step); if (z) { v = Math.min(v, d[k - n] + step); if (x) v = Math.min(v, d[k - n - 1] + s2); if (x < n - 1) v = Math.min(v, d[k - n + 1] + s2); } d[k] = v; }
        for (let z = n - 1; z >= 0; z--) for (let x = n - 1; x >= 0; x--) { const k = z * n + x; let v = d[k]; if (x < n - 1) v = Math.min(v, d[k + 1] + step); if (z < n - 1) { v = Math.min(v, d[k + n] + step); if (x < n - 1) v = Math.min(v, d[k + n + 1] + s2); if (x) v = Math.min(v, d[k + n - 1] + s2); } d[k] = v; }
        return d;
    };
    const toSea = dist(true), toLand = dist(false), shore = new Float32Array(n * n);
    for (let k = 0; k < n * n; k++) shore[k] = h[k] >= 0 ? toSea[k] : -toLand[k];
    return { n, step, x0, z0, size, h, ny, shore };
}
// bilinear samples of a grid field at a world point (the edge value outside)
export function sample(G, f, x, z) {
    const fx = Math.min(G.n - 1.001, Math.max(0, (x - G.x0) / G.step)), fz = Math.min(G.n - 1.001, Math.max(0, (z - G.z0) / G.step));
    const ix = fx | 0, iz = fz | 0, tx = fx - ix, tz = fz - iz, k = iz * G.n + ix, a = f[k], b = f[k + 1], c = f[k + G.n], d = f[k + G.n + 1];
    return a + (b - a) * tx + (c - a) * tz + (a - b - c + d) * tx * tz;
}
// the moisture field the forests follow (the procedural ground's forest colour and the splat's forest floor use it too)
export const wetAt = (x, z) => noise(x / 140 - 5, z / 140 + 2);
// would something this tall here stick up into an approach (a 2° slope up from the strip, in a corridor that widens
// with distance)? For the island's own strip and its neighbours' approaches that cross it.
export function inApproach(is, x, z, top) {
    for (const rw of [is.rw, ...(is.cut || [])]) {
        if (!rw) continue;
        const [a, c] = rwLocal(rw, x, z), d = Math.abs(a) - rw.len / 2;
        if (d < -20 || d > 2400) continue;
        const w = rw.hw + 70 + Math.max(0, d) * 0.16;
        if (Math.abs(c) < w && top > rw.elev + Math.max(0, d) * 0.035 - 3) return true;
    }
    return false;
}
// how far a point is from a strip's paved rectangle (0 on it)
export function stripDist(rw, x, z) { const [a, c] = rwLocal(rw, x, z); return hypot(Math.max(0, Math.abs(a) - rw.len / 2), Math.max(0, Math.abs(c) - rw.hw)); }
const pick = (r, weights) => { const e = Object.entries(weights); let t = r() * e.reduce((s, [, w]) => s + w, 0); for (const [k, w] of e) if ((t -= w) <= 0) return k; return e[e.length - 1][0]; };
const free = (spots, x, z, r) => spots.every(s => (s.x - x) * (s.x - x) + (s.z - z) * (s.z - z) > (s.r + r) * (s.r + r));

// ---------- villages, boats and landmarks ----------
// returns { props: [{ model, x, y, z, yaw, r }], boats: [{ model, x, z, yaw, ph }], keep: [{ x, z, r }] }; keep:
// the places plants and rocks stay out of
export function placeSettlements(is, G) {
    const r = rng(sceneSeed(is) ^ 0x51ed27), out = { props: [], boats: [], keep: [], villages: [] };
    if (!is.rw && !is.easy) return out;   // islets: nothing but plants and rocks
    const type = typeOf(is), V = is.easy ? VILLAGES.easy : VILLAGES[type] || VILLAGES.tropical, VR = VILLAGE_RULES;
    const H = (x, z) => sample(G, G.h, x, z), S = (x, z) => sample(G, G.shore, x, z), NY = (x, z) => sample(G, G.ny, x, z);
    // seaward: down the shore-distance field
    const seaward = (x, z) => { const e = G.step; let gx = S(x - e, z) - S(x + e, z), gz = S(x, z - e) - S(x, z + e); const l = hypot(gx, gz) || 1; return [gx / l, gz / l]; };
    const yawTo = (dx, dz) => datan2(dx, dz);
    const stripFar = (x, z, m) => !is.rw || stripDist(is.rw, x, z) > m;
    const place = (model, x, z, yaw, rad, dy = 0) => { const y = H(x, z); out.props.push({ model, x, y: y + dy, z, yaw, r: rad }); out.keep.push({ x, z, r: rad + 3 }); };
    // coastal spots: a gentle, low bit of land just behind the beach
    const coast = [];
    for (let k = 0; k < G.h.length; k += 3) {
        const s = G.shore[k], h = G.h[k];
        if (s > 8 && s < 22 && h > 1 && h < 6 && G.ny[k] > 0.95) coast.push(k);
    }
    const nV = V.count[0] + Math.floor(r() * (V.count[1] - V.count[0] + 1));
    for (let v = 0; v < nV && coast.length; v++) {
        let A = null;
        for (let t = 0; t < 40 && !A; t++) {
            const k = coast[Math.floor(r() * coast.length)], x = G.x0 + (k % G.n) * G.step, z = G.z0 + Math.floor(k / G.n) * G.step;
            if (stripFar(x, z, VR.minFromStrip) && !inApproach(is, x, z, 12) && out.villages.every(o => hypot(o.x - x, o.z - z) > 400)) A = [x, z];
        }
        if (!A) break;
        const [ax, az] = A, [sx, sz] = seaward(ax, az), lx = -sz, lz = sx, vil = { x: ax, z: az, n: 0 };
        out.villages.push(vil);
        const want = V.houses[0] + Math.floor(r() * (V.houses[1] - V.houses[0] + 1));
        // the chapel and the shop first, a little inland, then the houses along the shore
        const big = [];
        if (r() < VR.chapel) big.push(["chapel", 10]);
        if (r() < VR.shop) big.push(["shop", 7]);
        for (const [model, rad] of big) for (let t = 0; t < 30; t++) {
            const along = (r() - 0.5) * 80, inl = 35 + r() * 45, x = ax + lx * along - sx * inl, z = az + lz * along - sz * inl;
            if (H(x, z) > 1.5 && NY(x, z) > 0.94 && free(out.keep, x, z, rad) && stripFar(x, z, VR.minFromStrip - 40) && !inApproach(is, x, z, 14)) { const [qx, qz] = seaward(x, z); place(model, x, z, yawTo(qx, qz) + (r() - 0.5) * 0.3, rad); break; }
        }
        for (let t = 0; t < want * 12 && vil.n < want; t++) {
            const along = (r() - 0.5) * (60 + want * 16), inl = VR.inland[0] + r() * (VR.inland[1] - VR.inland[0]) * (0.4 + 0.6 * r());
            const x = ax + lx * along - sx * inl, z = az + lz * along - sz * inl, h = H(x, z), sh = S(x, z);
            if (h < 1.3 || h > 30 || sh < 10 || sh > 150 || NY(x, z) < 0.93 || !stripFar(x, z, VR.minFromStrip - 60) || inApproach(is, x, z, 10)) continue;
            const sp = VR.spacing[0] + r() * (VR.spacing[1] - VR.spacing[0]);
            if (!free(out.keep, x, z, sp / 2)) continue;
            const model = pick(r, V.mix), [qx, qz] = seaward(x, z);
            place(model, x, z, yawTo(qx, qz) + (r() - 0.5) * 0.5, sp / 2, HOUSES[model] === "stilt" ? -0.2 : -0.1);
            vil.n++;
        }
        // the jetty: from the waterline straight out to sea, its shore end at the village's beach
        let jx = ax, jz = az;
        for (let t = 0; t < 40 && H(jx, jz) > 0.15; t++) { jx += sx * 2; jz += sz * 2; }
        if (H(jx, jz) <= 0.15 && H(jx + sx * 30, jz + sz * 30) < -0.8) {
            out.props.push({ model: "jetty", x: jx, y: 0, z: jz, yaw: yawTo(sx, sz), r: 8 });
            out.keep.push({ x: jx, z: jz, r: 10 });
            // the boats moored off its end, canoes on the beach, the net rack and drums near its foot
            const nb = BOATS.mooredCount[0] + Math.floor(r() * (BOATS.mooredCount[1] - BOATS.mooredCount[0] + 1));
            for (let b = 0; b < nb; b++) {
                const side = b % 2 ? 1 : -1, d = 26 + r() * 18, x = jx + sx * d + lx * side * (9 + r() * 6), z = jz + sz * d + lz * side * (9 + r() * 6);
                if (H(x, z) < -1.2) out.boats.push({ model: pick(r, BOATS.moored), x, z, yaw: yawTo(sx, sz) + (r() - 0.5) * 0.8, ph: r() * 6.28 });
            }
            const nc = VR.canoes[0] + Math.floor(r() * (VR.canoes[1] - VR.canoes[0] + 1));
            for (let c = 0; c < nc; c++) for (let t = 0; t < 12; t++) {
                const x = jx - sx * (3 + r() * 6) + lx * (6 + r() * 20) * (r() < 0.5 ? -1 : 1), z = jz - sz * (3 + r() * 6) + lz * (6 + r() * 20) * (r() < 0.5 ? -1 : 1), h = H(x, z);
                if (h > 0.25 && h < 1.6 && free(out.keep, x, z, 3)) { out.props.push({ model: "canoe_outrigger", x, y: h, z, yaw: yawTo(sx, sz) + (r() - 0.5) * 1.2, r: 3 }); break; }
            }
            for (const [model, rad] of [["net_rack", 3], ["drums_cluster", 2]]) for (let t = 0; t < 12; t++) {
                const x = jx - sx * (8 + r() * 10) + lx * (r() - 0.5) * 24, z = jz - sz * (8 + r() * 10) + lz * (r() - 0.5) * 24;
                if (H(x, z) > 0.8 && free(out.keep, x, z, rad)) { place(model, x, z, yawTo(sx, sz) + r() * 6.28, rad); break; }
            }
        }
    }
    // a lighthouse on a headland: high ground close to the sea, facing out
    if (r() < VR.lighthouse) for (let t = 0; t < 400; t++) {
        const k = Math.floor(r() * G.h.length), h = G.h[k], s = G.shore[k];
        if (h < 6 || s < 12 || s > 50 || G.ny[k] < 0.9) continue;
        const x = G.x0 + (k % G.n) * G.step, z = G.z0 + Math.floor(k / G.n) * G.step;
        if (!stripFar(x, z, 450) || inApproach(is, x, z, h + 20) || !free(out.keep, x, z, 10)) continue;
        const [qx, qz] = seaward(x, z); place("lighthouse", x, z, yawTo(qx, qz), 8, -0.1); break;
    }
    // boats out at sea around the island, at anchor
    const nO = BOATS.offshoreCount[0] + Math.floor(r() * (BOATS.offshoreCount[1] - BOATS.offshoreCount[0] + 1));
    for (let b = 0; b < nO; b++) for (let t = 0; t < 20; t++) {
        const a = r() * TAU, d = is.R * 1.05 + BOATS.offshoreDist[0] + r() * (BOATS.offshoreDist[1] - BOATS.offshoreDist[0]);
        const x = is.x + dcos(a) * d, z = is.z + dsin(a) * d;
        if (H(x, z) < -6 && !inApproach(is, x, z, 25)) { out.boats.push({ model: pick(r, BOATS.offshore), x, z, yaw: r() * 6.28, ph: r() * 6.28 }); break; }
    }
    // landmarks: each by its chance for this island type, at most LANDMARK_RULES.most, none on the first islands
    if (!is.easy && is.n >= LANDMARK_RULES.from) {
        let n = 0;
        for (const [model, L] of Object.entries(LANDMARKS)) {
            if (n >= LANDMARK_RULES.most || r() >= (L.chance[type] || 0)) continue;
            const spot = landmarkSpot(is, G, L.where, r, out.keep, seaward);
            if (!spot) continue;
            out.props.push(Object.assign({ model, landmark: true }, spot));
            out.keep.push({ x: spot.x, z: spot.z, r: spot.r + 6 });
            n++;
        }
    }
    // Home Key has places of its own besides (world/homeplan.js): the scattered plants and rocks keep out of them
    if (!is.rw || is.easy || is.epic || is.gen || is.n !== HOME_ISLAND) return out;
    out.keep.push(...homeKeep(is));
    return out;
}
function landmarkSpot(is, G, where, r, keep, seaward) {
    const H = (x, z) => sample(G, G.h, x, z);
    for (let t = 0; t < 800; t++) {
        const k = Math.floor(r() * G.h.length), h = G.h[k], s = G.shore[k], ny = G.ny[k];
        const x = G.x0 + (k % G.n) * G.step + (r() - 0.5) * G.step, z = G.z0 + Math.floor(k / G.n) * G.step + (r() - 0.5) * G.step;
        if (is.rw && rwBlend(is.rw, x, z) < 0.999) continue;
        const [sx, sz] = seaward(x, z), yaw = datan2(sx, sz);
        if (where === "reef" && h < -1.6 && h > -4 && s < -25 && s > -160 && free(keep, x, z, 30) && !inApproach(is, x, z, 12)) return { x, y: 0, z, yaw: r() * 6.28, r: 22 };
        if (where === "forest" && h > 10 && ny > 0.92 && s > 80 && wetAt(x, z) > 0.55 && free(keep, x, z, 20) && !inApproach(is, x, z, h + 8)) return { x, y: H(x, z) - 0.3, z, yaw: r() * 6.28, r: 14 };
        if (where === "headland" && h > 8 && s > 12 && s < 60 && ny > 0.9 && free(keep, x, z, 10) && !inApproach(is, x, z, h + 6)) return { x, y: H(x, z) - 0.2, z, yaw, r: 8 };
        if (where === "hill" && h > 25 && ny > 0.9 && free(keep, x, z, 16) && !inApproach(is, x, z, h + 10)) return { x, y: H(x, z) - 0.3, z, yaw: r() * 6.28, r: 14 };
        if (where === "cliff" && h > -0.5 && h < 1.5 && s < 8 && free(keep, x, z, 30)) {
            // the rock face backs onto ground that rises steeply behind it; the pool sits on the waterline
            const bx = x - sx * 26, bz = z - sz * 26;
            if (H(bx, bz) > 14 && !inApproach(is, x, z, 25)) return { x: x - sx * 4, y: 0, z: z - sz * 4, yaw, r: 26 };
        }
    }
    return null;
}

// ---------- plants and rocks ----------
// the form the tree `name` takes at (x, z) (src/data/scenery.js FORMS), by numbers of the spot's own, so the rules' stream
// of chance, and with it every plant's place, is as it was without
function formOf(name, x, z, seed) {
    const L = FORMS[name];
    if (!L) return null;
    const X = Math.floor(x * 8), Z = Math.floor(z * 8), u = k => u01(hash2(X, Z, 0x2f6b + k)), c = FORMS.cell, n = noise(x / c + seed * 1.3, z / c - seed);
    const T = L[Math.min(L.length - 1, Math.floor(smooth(0.3, 0.7, n + (u(0) - 0.5) * 0.12) * L.length))], to = pick(() => u(1), T), S = STANDS.size[to] || STANDS.giants.scale, b = u(2);
    return to === name ? null : { name: to, s: S[0] + b * b * (S[1] - S[0]) };
}
// one jittered grid per rule: a candidate in every cell, kept where the rule's conditions hold, the clumping noise
// allows, and nothing else stands. Returns flat arrays (for thousands of plants): x, y, z, scale, yaw, lean x/z, kind
// (index into names), keep (0..1: Balanced draws those under its density), tint.
export function scatter(is, G, rules, typeRules, names, tops, keep, seedSalt) {
    const r = rng(sceneSeed(is) ^ seedSalt), type = is.rw || is.easy ? typeOf(is) : "islet";
    const T = typeRules[type] ?? typeRules.islet, mulOf = id => typeof T === "number" ? T : T && T[id] !== undefined ? T[id] : 1;
    const swap = T && T.swap || {};
    const L = { x: [], y: [], z: [], s: [], yaw: [], lx: [], lz: [], kind: [], keep: [], tint: [], rule: [] };
    rules.forEach((R, ri) => {
        const per = R.per1000 * mulOf(R.id);
        if (per <= 0) return;
        const cell = Math.sqrt(1000 / per), nx = Math.ceil(G.size / cell), seed = sceneSeed(is) % 997;
        const smin = dcos((R.slope ?? 90) * DEG), smax = dcos((R.slopeMin ?? 0) * DEG);
        const pool = R.plants || R.rocks;
        for (let gz = 0; gz < nx; gz++) for (let gx = 0; gx < nx; gx++) {
            const x = G.x0 + (gx + r()) * cell, z = G.z0 + (gz + r()) * cell, roll = r();
            const h = sample(G, G.h, x, z);
            if (h < R.h[0] || h > R.h[1]) continue;
            const s = sample(G, G.shore, x, z);
            if (R.shore && (s < R.shore[0] || s > R.shore[1])) continue;
            const ny = sample(G, G.ny, x, z);
            if (ny < smin || ny > smax) continue;
            if (R.wet) { const w = wetAt(x, z); if (w < R.wet[0] || w > R.wet[1]) continue; }
            // clumps: a patchy field, so plants gather in groves with clearings between
            const c = smooth(0.3, 0.72, noise(x / 55 + seed, z / 55 - seed * 0.7));
            if (roll > 1 - R.clump * (1 - c)) continue;
            if (is.rw && rwBlend(is.rw, x, z) < 0.999) continue;
            if (!free(keep, x, z, 2)) continue;
            let name = pick(r, pool); name = swap[name] || name;
            const sc = R.scale[0] + r() * (R.scale[1] - R.scale[0]);
            if (inApproach(is, x, z, h + (tops[name] || 10) * sc)) continue;
            // palms lean towards the sea a little
            let lx = 0, lz = 0;
            if (R.lean) { const e = G.step, gx2 = sample(G, G.shore, x - e, z) - sample(G, G.shore, x + e, z), gz2 = sample(G, G.shore, x, z - e) - sample(G, G.shore, x, z + e), l = hypot(gx2, gz2) || 1, a = (0.3 + r() * 0.7) * R.lean * DEG; lx = gz2 / l * a; lz = -gx2 / l * a; }
            const sink = R.sink ? R.sink[0] + r() * (R.sink[1] - R.sink[0]) : 0;
            L.x.push(x); L.y.push(h - sink * (tops[name] || 2) * sc); L.z.push(z); L.s.push(sc); L.yaw.push(r() * TAU); L.lx.push(lx); L.lz.push(lz);
            const F = formOf(name, x, z, seed);
            if (F && !inApproach(is, x, z, h + tops[F.name] * F.s)) { name = F.name; L.s[L.s.length - 1] = F.s; }
            L.kind.push(names.indexOf(name)); L.keep.push(r()); L.tint.push(r()); L.rule.push(ri);
        }
    });
    return L;
}
// rock heights (m) for sinking them: assets/env/README.md's table
export const ROCK_TOPS = { boulder_granite_a: 2, boulder_granite_b: 1.5, boulder_basalt: 1.9, outcrop_basalt: 3.4, outcrop_granite: 2.9, cliff_chunk_a: 7.8, cliff_chunk_b: 10, cliff_chunk_c: 5 };
export const PLANT_TOPS = Object.fromEntries(Object.entries(PLANTS).map(([k, p]) => [k, p.top]));
export const scatterPlants = (is, G, keep) => scatter(is, G, FLORA, FLORA_TYPES, PLANT_NAMES, PLANT_TOPS, keep, 0x3c6ef372);
export const scatterRocks = (is, G, keep) => scatter(is, G, ROCKS, ROCK_TYPES, ROCK_NAMES, ROCK_TOPS, keep, 0x5be0cd19);

// ---------- the undergrowth ----------
// bushes, saplings, fallen logs, stumps and stones (src/data/scenery.js UNDERGROWTH), by the ground under each
// candidate: splat(h, ny, x, z, out) fills the six splat weights there (world/ground.js splatWeights for this island:
// passed in, so this stays pure). Returns flat arrays: x, y, z, scale, yaw, kind (the index into src/data/biomes.js
// KINDS, as the streamed tiles store it), tint (0–255).
const UNDER_INDEX = Object.fromEntries(BIOME_KINDS.map((k, i) => [k.model, i]));
// is (x, z) clear of the island's strip: beside it, past its ends, on its apron (the hangar's side, +across)
export function underClear(is, x, z) {
    const U = UNDERGROWTH, rw = is.rw;
    if (!rw) return true;
    const [a, c] = rwLocal(rw, x, z), half = rw.len / 2, A = U.apron;
    if (Math.abs(a) < half + U.stripEnd && Math.abs(c) < rw.hw + U.strip) return false;
    const e = c - rw.hw;
    return !(e > A.across[0] && e < A.across[1] && a > A.along[0] && a < A.along[1]);
}
export function scatterUnder(is, G, keep, splat) {
    const U = UNDERGROWTH, R = U[typeOf(is)] || U.default, r = rng(sceneSeed(is) ^ 0x6a09e667), seed = sceneSeed(is) % 991;
    const out = { x: [], y: [], z: [], s: [], yaw: [], kind: [], tint: [] }, w = new Float64Array(6);
    const cell = U.spacing, nx = Math.ceil(G.size / cell), smin = dcos(U.slope * DEG), maxChance = Math.max(R.forest + R.edge, R.open, R.dirt) * 1.85;
    for (let gz = 0; gz < nx; gz++) for (let gx = 0; gx < nx; gx++) {
        // every draw taken whatever is kept, so a candidate's fate never shifts the ones after it
        const x = G.x0 + (gx + r()) * cell, z = G.z0 + (gz + r()) * cell, roll = r(), pick1 = r(), pick2 = r(), sz = r(), yaw = r(), tint = r();
        if (roll >= maxChance) continue;
        const h = sample(G, G.h, x, z);
        if (h < U.above) continue;
        if (sample(G, G.shore, x, z) < U.shore) continue;
        const ny = sample(G, G.ny, x, z);
        if (ny < smin) continue;
        splat(h, ny, x, z, w);
        const tot = w[0] + w[1] + w[2] + w[3] + w[4] + w[5];
        if ((w[0] + w[1] + w[4]) / tot > U.bare) continue;
        const f = w[3] / tot, g = w[2] / tot, d = w[5] / tot;
        const ch = [R.forest * f, R.edge * 4 * f * (1 - f), R.open * g, R.dirt * d], all = ch[0] + ch[1] + ch[2] + ch[3];
        const c = smooth(0.3, 0.72, noise(x / U.clump + seed, z / U.clump - seed * 0.7));
        if (roll >= all * (0.15 + 1.7 * c)) continue;
        if (!underClear(is, x, z) || !free(keep, x, z, 1.5)) continue;
        // which table: the forest's, its edge's, the grass's or the dirt's, by their shares here
        let a = pick1 * all, t = 0;
        while (t < 3 && (a -= ch[t]) >= 0) t++;
        const T = [R.plants, R.edgePlants, R.openPlants, R.dirtPlants][t] || R.plants;
        const name = pick(() => pick2, T), K = BIOME_KINDS[UNDER_INDEX[name]];
        const scale = K.scale[0] + sz * (K.scale[1] - K.scale[0]);
        // a sapling stays out of the approaches (up to 4 m tall)
        if (inApproach(is, x, z, h + 4 * scale)) continue;
        out.x.push(x); out.y.push(h); out.z.push(z); out.s.push(scale); out.yaw.push(yaw * TAU); out.kind.push(UNDER_INDEX[name]); out.tint.push(Math.floor(tint * 256));
    }
    return out;
}
