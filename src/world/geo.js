// ---------- the planet's macro-geography: plates, continents, mountains, island arcs, the sea floor ----------
// docs/ARCHITECTURE.md ("Geography, climate and drainage") explains the model. In short: the crust is split into
// plates (cells round seeds on the sphere, their edges wandering by a domain warp); each plate leans continental or
// oceanic, and a fractal field on top of that lean draws the coastlines. Where two plates meet, their relative motion
// raises mountain ranges on the overriding plate (higher and wider where continents collide), volcanic island arcs and
// trenches at sea, mid-ocean ridges and rift valleys where they part. Old sutures between terranes leave worn ranges
// inside the continents, hotspots leave chains of oceanic islands, and the authored home archipelago sits on a shallow
// bank of its own that no generated land comes near.
// elevationAt(p) gives the height in metres (negative under the sea) at a unit vector p, at kilometre scale; sample()
// also gives the crust, the plates and the boundary there. Pure and deterministic: dmath only, so every engine gets
// the same bits (the tests compare stored values). The tunable numbers are in src/data/geo.js.
import { DRAINAGE, GEO, HOME_SEA } from "../data/geo.js";
import { GENERATOR_VERSION, RADIUS, WORLD_SEED, homeFrame, tileToUnit, worldStream } from "./planet.js";
import { TAU, clamp, datan2, dcos, dexp, dsin, fbm3, gnoise3, hash2, hash3, hashStr, mix32, ridged3, smooth, u01 } from "./dmath.js";
import { island } from "./islands.js";
import { grid, queue } from "./grid.js";

const RKM = RADIUS / 1000;                 // the planet's radius in km: an angle of 1 is this many km
const ANG = km => km / RKM;                // km along the surface to radians
const SEED = mix32((WORLD_SEED ^ Math.imul(GENERATOR_VERSION, 0x9e3779b1)) >>> 0);
const seedOf = name => hashStr(name, SEED);
const sq = x => x * x;

// ---------- seeds on the sphere ----------
// n points spread at random over the sphere, no two closer than minSep radians (fewer if they won't fit)
function spread(r, n, minSep) {
    const out = [], c = dcos(minSep);
    for (let tries = 0; out.length < n && tries < 20000; tries++) {
        const z = 2 * r() - 1, t = TAU * r(), s = Math.sqrt(1 - z * z), p = [s * dcos(t), z, s * dsin(t)];
        if (out.every(q => p[0] * q[0] + p[1] * q[1] + p[2] * q[2] < c)) out.push(p);
    }
    return out;
}
const unit = r => { const z = 2 * r() - 1, t = TAU * r(), s = Math.sqrt(1 - z * z); return [s * dcos(t), z, s * dsin(t)]; };
// the distance between every two seeds (chords), for the distance to the bisector between them
function chords(S) {
    const n = S.length, L = new Float64Array(n * n);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) L[i * n + j] = Math.sqrt(sq(S[i][0] - S[j][0]) + sq(S[i][1] - S[j][1]) + sq(S[i][2] - S[j][2])) || 1;
    return L;
}

// ---------- the plates ----------
export const PLATES = (() => {
    const P = GEO.plates, r = worldStream("planet", "plates");
    const seeds = spread(r, P.count, P.minSep * Math.PI / 180), n = seeds.length;
    // which plates lean continental: a shuffled share of them
    const order = seeds.map((_, i) => i);
    for (let i = n - 1; i > 0; i--) { const j = r.int(i + 1), t = order[i]; order[i] = order[j]; order[j] = t; }
    const land = new Set(order.slice(0, Math.round(n * P.continental)));
    const plates = seeds.map((s, i) => {
        const b = land.has(i) ? P.bias.land : P.bias.sea;
        return { i, s, continental: land.has(i), bias: r.range(b[0], b[1]), tilt: unit(r), pole: unit(r), rate: r.range(P.rate[0], P.rate[1]) };
    });
    return { list: plates, n, L: chords(seeds) };
})();
const NP = PLATES.n, PS = new Float64Array(NP * 3), PB = new Float64Array(NP), PT = new Float64Array(NP * 3), PV = new Float64Array(NP * 3);
PLATES.list.forEach((p, i) => { for (let k = 0; k < 3; k++) { PS[i * 3 + k] = p.s[k]; PT[i * 3 + k] = p.tilt[k] * GEO.plates.tilt; PV[i * 3 + k] = p.pole[k] * p.rate; } PB[i] = p.bias; });
const PL = PLATES.L, DOT = new Float64Array(NP);

// ---------- the terranes: old sutures inside the continents ----------
const TER = (() => {
    const T = GEO.terranes, r = worldStream("planet", "terranes");
    const seeds = spread(r, T.count, 0.12), n = seeds.length, S = new Float64Array(n * 3);
    seeds.forEach((s, i) => { S[i * 3] = s[0]; S[i * 3 + 1] = s[1]; S[i * 3 + 2] = s[2]; });
    return { n, S, L: chords(seeds), seed: seedOf("sutures") };
})();
const TDOT = new Float64Array(TER.n);

// ---------- the hotspots: chains of oceanic volcanoes, each a little older and lower along the plate's motion ----------
export const HOTSPOTS = (() => {
    const H = GEO.hotspots, r = worldStream("planet", "hotspots"), out = [];
    for (let k = 0; k < H.count; k++) {
        const p = unit(r);
        // the plate under the hotspot moves the chain off in the direction of its motion there
        let best = 0, bd = -2;
        for (let i = 0; i < NP; i++) { const d = p[0] * PS[i * 3] + p[1] * PS[i * 3 + 1] + p[2] * PS[i * 3 + 2]; if (d > bd) { bd = d; best = i; } }
        const w = [PV[best * 3], PV[best * 3 + 1], PV[best * 3 + 2]];
        let v = [w[1] * p[2] - w[2] * p[1], w[2] * p[0] - w[0] * p[2], w[0] * p[1] - w[1] * p[0]];
        let l = Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]);
        if (l < 1e-9) { v = unit(r); const d = v[0] * p[0] + v[1] * p[1] + v[2] * p[2]; v = [v[0] - d * p[0], v[1] - d * p[1], v[2] - d * p[2]]; l = Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]); }
        v = [v[0] / l, v[1] / l, v[2] / l];
        const chain = [];
        for (let j = 0; j < H.chain; j++) {
            // along the great circle from p in direction v, with a little sideways wander
            const a = ANG(H.spacing * j * r.range(0.85, 1.15)), c = dcos(a), s = dsin(a), side = ANG(r.range(-12, 12));
            const q = [p[0] * c + v[0] * s, p[1] * c + v[1] * s, p[2] * c + v[2] * s];
            const t = [v[0] * c - p[0] * s, v[1] * c - p[1] * s, v[2] * c - p[2] * s], b = [q[1] * t[2] - q[2] * t[1], q[2] * t[0] - q[0] * t[2], q[0] * t[1] - q[1] * t[0]];
            const m = [q[0] + b[0] * side, q[1] + b[1] * side, q[2] + b[2] * side], ml = Math.sqrt(m[0] * m[0] + m[1] * m[1] + m[2] * m[2]);
            let hgt = H.height, dec = 1;
            for (let i = 0; i < j; i++) dec *= H.decay;
            hgt *= dec * r.range(0.75, 1.1);
            const R = ANG(H.radius * r.range(0.7, 1.25) * (1 - 0.25 * j / H.chain));
            chain.push({ x: m[0] / ml, y: m[1] / ml, z: m[2] / ml, h: hgt, r: R, cut: dcos(R * 3) });
        }
        out.push({ at: p, chain });
    }
    return out;
})();
const VOLC = HOTSPOTS.flatMap(h => h.chain);

// ---------- the home sea: the authored archipelago's bank ----------
// the chain of main islands as a line in the home frame (km east and south of Home Key), and that line carried on at
// both ends along its own direction: the rest of the volcanic arc the home islands belong to
const HOME_LINE = (() => { const pts = []; for (let k = 0; k < HOME_SEA.islands; k++) { const is = island(k); pts.push(is.x / 1000, is.z / 1000); } return pts; })();
const ARC_LINE = (() => {
    const L = HOME_LINE, n = L.length, r = worldStream("home", "arc"), step = 50;
    // from an end of the chain onwards: the heading turns as the chain's last stretch turned, and wanders a little
    const carry = (i0, i1, i2, km) => {
        const h1 = datan2(L[i1] - L[i0], L[i1 + 1] - L[i0 + 1]), h2 = datan2(L[i2] - L[i1], L[i2 + 1] - L[i1 + 1]);
        let turn = h2 - h1; while (turn > Math.PI) turn -= TAU; while (turn < -Math.PI) turn += TAU;
        const d = Math.sqrt((L[i2] - L[i1]) * (L[i2] - L[i1]) + (L[i2 + 1] - L[i1 + 1]) * (L[i2 + 1] - L[i1 + 1])) || 1;
        let hd = h2, x = L[i2], z = L[i2 + 1], w = 0;
        const per = clamp(turn / d, -0.0006, 0.0006) * step, pts = [];
        for (let s = 0; s < km; s += step) { w = w * 0.6 + r.range(-0.05, 0.05); hd += per + w; x += dsin(hd) * step; z += dcos(hd) * step; pts.push(x, z); }
        return pts;
    };
    const head = carry(12, 6, 0, HOME_SEA.arc[0]), tail = carry(n - 14, n - 8, n - 2, HOME_SEA.arc[1]), out = [];
    for (let i = head.length - 2; i >= 0; i -= 2) out.push(head[i], head[i + 1]);
    out.push(...L, ...tail);
    return out;
})();
const HOME_P = homeFrame.anchor, HOME_REACH = dcos(0.5);
function lineDistance(L, X, Z) {
    let best = Infinity;
    for (let i = 0; i + 3 < L.length; i += 2) {
        const ax = L[i], az = L[i + 1], dx = L[i + 2] - ax, dz = L[i + 3] - az;
        const t = clamp(((X - ax) * dx + (Z - az) * dz) / (dx * dx + dz * dz), 0, 1), ex = X - ax - dx * t, ez = Z - az - dz * t, e = ex * ex + ez * ez;
        if (e < best) best = e;
    }
    return Math.sqrt(best);
}
// distances in km from a unit vector to the authored chain and to its whole arc (Infinity far from home)
const HD = { chain: Infinity, arc: Infinity };
function homeDistances(x, y, z) {
    HD.chain = HD.arc = Infinity;
    if (x * HOME_P[0] + y * HOME_P[1] + z * HOME_P[2] < HOME_REACH) return HD;
    const f = homeFrame.fromUnit([x, y, z]), X = f.x / 1000, Z = f.z / 1000;
    HD.chain = lineDistance(HOME_LINE, X, Z); HD.arc = lineDistance(ARC_LINE, X, Z);
    return HD;
}
export const homeDistance = (x, y, z) => homeDistances(x, y, z).chain;

// ---------- the fields ----------
const W0 = GEO.warp[0], W1 = GEO.warp[1], CR = GEO.crust, LA = GEO.land, SE = GEO.sea, CV = GEO.converge, DV = GEO.diverge, TE = GEO.terranes;
const PW = GEO.plateWarp;
const K = {
    pw: RKM / PW.wavelength, pa: ANG(PW.amp),
    w0: RKM / W0.wavelength, w1: RKM / W1.wavelength, a0: ANG(W0.amp), a1: ANG(W1.amp),
    crust: RKM / CR.wavelength, plateau: RKM / LA.plateauWavelength, hills: RKM / LA.hillWavelength, seaHills: RKM / SE.hillWavelength,
    ridged: RKM / CV.ridgedWavelength, relief: RKM / LA.reliefWavelength, volc: RKM / CV.volcanoWavelength,
};
const OPT = {
    w0: [0, 1, 2].map(i => ({ octaves: W0.octaves, seed: seedOf("warp0." + i) })), w1: [0, 1, 2].map(i => ({ octaves: W1.octaves, seed: seedOf("warp1." + i) })),
    pw: [0, 1, 2].map(i => ({ octaves: PW.octaves, seed: seedOf("plateWarp." + i) })),
    crust: { octaves: CR.octaves, gain: CR.gain, seed: seedOf("crust") }, plateau: { octaves: 3, seed: seedOf("plateau") },
    hills: { octaves: LA.hillOctaves, gain: 0.5, seed: seedOf("hills") }, relief: { octaves: 4, gain: 0.55, seed: seedOf("relief") }, ridged: { octaves: CV.ridgedOctaves, gain: 0.52, seed: seedOf("ridges") },
};
const SVOLC = seedOf("volcanoes");
let TURN_C = dcos(GEO.turn * Math.PI / 180), TURN_S = dsin(GEO.turn * Math.PI / 180);
// for choosing the turn (tests/tools only): the world turned by deg degrees
export function setTurn(deg) { TURN_C = dcos(deg * Math.PI / 180); TURN_S = dsin(deg * Math.PI / 180); }
// lengths as angles
const A = {
    blend: 2 * ANG(GEO.plates.blend), ends: ANG(GEO.ends),
    width: ANG(CV.width), inset: ANG(CV.inset), trenchW: ANG(CV.trenchWidth), trenchOff: ANG(CV.trenchOffset),
    ridgeW: ANG(DV.ridgeWidth), riftW: ANG(DV.riftWidth), terW: ANG(TE.width), terEnds: ANG(GEO.ends * 0.6),
};

// volcanic cones: the nearest of points jittered one to a cell of the 3D lattice (cells `volcanoWavelength` across),
// a cone round each, some taller than others. In [0, 1]; called only on island arcs
function cones(px, py, pz) {
    const xi = Math.floor(px), yi = Math.floor(py), zi = Math.floor(pz);
    let best = 0;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) {
        const h = hash3(xi + i, yi + j, zi + k, SVOLC), h2 = mix32(h ^ 0x5f356495);
        const cx = xi + i + 0.15 + 0.7 * u01(h), cy = yi + j + 0.15 + 0.7 * u01(h2), cz = zi + k + 0.15 + 0.7 * u01(mix32(h2 ^ 0x2c1b3c6d));
        const d2 = (px - cx) * (px - cx) + (py - cy) * (py - cy) + (pz - cz) * (pz - cz), r = 0.22 + 0.2 * u01(mix32(h ^ 0x68e31da4));
        if (d2 < r * r) { const t = 1 - Math.sqrt(d2) / r, v = t * t * (0.45 + 0.55 * u01(mix32(h ^ 0x1b873593))); if (v > best) best = v; }
    }
    return best;
}

// the ridges' field at the point being sampled, worked out only if a feature needs it (and then once)
let RM = -1, RX = 0, RY = 0, RZ = 0;
function ridges() { if (RM < 0) { const k = K.ridged; RM = ridged3(RX * k, RY * k, RZ * k, OPT.ridged); } return RM; }

// What the planet is like at unit vector (x, y, z): out (reused if given) gets
//   h        height in metres, negative under the sea
//   crust    the crust field (> 0 continental), landW how continental the crust is (0..1)
//   plate    the plate it is on, other the nearest other plate, edge the distance to their boundary (km)
//   conv     how fast they close (> 0) or part (< 0), in plate-speed units; uplift the mountain or arc uplift there (m)
//   home     the distance to the home archipelago's chain (km; Infinity far away)
export function sample(x0, y0, z0, out = {}) {
    // the generated world is turned about the polar axis (GEO.turn) against the planet's tiles and the home region
    const x = x0 * TURN_C - z0 * TURN_S, y = y0, z = x0 * TURN_S + z0 * TURN_C;
    // the domain warp: plate edges and coasts wander
    let qx = x, qy = y, qz = z;
    {
        const k0 = K.w0, k1 = K.w1;
        qx += K.a0 * fbm3(x * k0, y * k0, z * k0, OPT.w0[0]) + K.a1 * fbm3(x * k1, y * k1, z * k1, OPT.w1[0]);
        qy += K.a0 * fbm3(x * k0 + 17.1, y * k0, z * k0, OPT.w0[1]) + K.a1 * fbm3(x * k1 + 17.1, y * k1, z * k1, OPT.w1[1]);
        qz += K.a0 * fbm3(x * k0, y * k0 - 9.3, z * k0, OPT.w0[2]) + K.a1 * fbm3(x * k1, y * k1 - 9.3, z * k1, OPT.w1[2]);
        const l = Math.sqrt(qx * qx + qy * qy + qz * qz); qx /= l; qy /= l; qz /= l;
    }
    // the plates are found at a point warped further still, so their edges curve
    let gx = x, gy = y, gz = z;
    {
        const k = K.pw;
        gx += K.pa * fbm3(x * k + 3.3, y * k, z * k, OPT.pw[0]); gy += K.pa * fbm3(x * k, y * k + 5.1, z * k, OPT.pw[1]); gz += K.pa * fbm3(x * k, y * k, z * k - 7.7, OPT.pw[2]);
        const l = Math.sqrt(gx * gx + gy * gy + gz * gz); gx /= l; gy /= l; gz /= l;
    }
    // the three nearest plates (largest dot products)
    let i1 = 0, i2 = 0, i3 = 0, d1 = -3, d2 = -3, d3 = -3;
    for (let i = 0; i < NP; i++) {
        const d = gx * PS[i * 3] + gy * PS[i * 3 + 1] + gz * PS[i * 3 + 2];
        DOT[i] = d;
        if (d > d1) { d3 = d2; i3 = i2; d2 = d1; i2 = i1; d1 = d; i1 = i; } else if (d > d2) { d3 = d2; i3 = i2; d2 = d; i2 = i; } else if (d > d3) { d3 = d; i3 = i; }
    }
    // the crust's lean: each plate's, blended across its boundaries by chord distance (smooth everywhere)
    const c1 = Math.sqrt(Math.max(0, 2 - 2 * d1));
    let bs = 0, ws = 0;
    for (let i = 0; i < NP; i++) {
        const d = DOT[i], c = Math.sqrt(Math.max(0, 2 - 2 * d)), t = 1 - (c - c1) / A.blend;
        if (t <= 0) continue;
        const w = t * t, B = PB[i] + gx * PT[i * 3] + gy * PT[i * 3 + 1] + gz * PT[i * 3 + 2];
        bs += w * B; ws += w;
    }
    const lean = bs / ws;
    const B1 = PB[i1] + gx * PT[i1 * 3] + gy * PT[i1 * 3 + 1] + gz * PT[i1 * 3 + 2], B2 = PB[i2] + gx * PT[i2 * 3] + gy * PT[i2 * 3 + 1] + gz * PT[i2 * 3 + 2];
    // the boundary between the nearest two: distance to their bisector, fading out where a third plate comes near
    // (a third plate's nearness: the least distance from q to the bisector of any other plate with either of the two,
    // a minimum over a fixed set, so the fade never jumps)
    let third = Infinity;
    for (let i = 0; i < NP; i++) {
        if (i === i1 || i === i2) continue;
        const t1 = (d1 - DOT[i]) / PL[i1 * NP + i], t2 = (d2 - DOT[i]) / PL[i2 * NP + i], t = t1 < t2 ? t1 : t2;
        if (t < third) third = t;
    }
    const edge = (d1 - d2) / PL[i1 * NP + i2], ends = smooth(0, A.ends, third);
    // their relative motion across it: v = ω × q for each plate; n points from plate 1 towards plate 2
    let nx = PS[i2 * 3] - PS[i1 * 3], ny = PS[i2 * 3 + 1] - PS[i1 * 3 + 1], nz = PS[i2 * 3 + 2] - PS[i1 * 3 + 2];
    { const d = nx * gx + ny * gy + nz * gz; nx -= d * gx; ny -= d * gy; nz -= d * gz; const l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1; nx /= l; ny /= l; nz /= l; }
    const wx = PV[i2 * 3] - PV[i1 * 3], wy = PV[i2 * 3 + 1] - PV[i1 * 3 + 1], wz = PV[i2 * 3 + 2] - PV[i1 * 3 + 2];
    const ux = wy * gz - wz * gy, uy = wz * gx - wx * gz, uz = wx * gy - wy * gx;
    const conv = -(ux * nx + uy * ny + uz * nz);

    // the crust: the lean plus a fractal field; > 0 is continental. Its broad octaves (crustLow) shape the heights
    // inland and the depths offshore; all of them draw the coastline (the warp stretches the fine ones, which would
    // streak a whole plain but only roughens a coast)
    let cs = 0, ct = 0, cl = 0;
    {
        const k = K.crust, o = OPT.crust;
        let a = 1, f = 1;
        for (let i = 0; i < CR.octaves; i++) {
            cs += gnoise3(qx * k * f, qy * k * f, qz * k * f, (o.seed + Math.imul(i, 0x632be5ab)) >>> 0) * a; ct += a;
            if (i === 2) cl = cs;
            a *= CR.gain; f *= 2.03;
        }
    }
    const crust = lean + CR.amp * cs / ct + CR.offset, crustLow = lean + CR.amp * cl / ct + CR.offset;
    const landW = smooth(-0.03, 0.05, crust);
    // the base height: lowlands and plateaus on land, the shelf, the slope and the abyss at sea
    let h;
    if (crust >= 0) {
        h = LA.low * smooth(0, LA.lowSpan, crust) * (0.5 + 0.5 * smooth(0, LA.lowSpan * 2.5, crustLow));
        const kp = K.plateau, pf = fbm3(x * kp, y * kp, z * kp, OPT.plateau);
        h += LA.plateau * smooth(LA.plateauOn[0], LA.plateauOn[1], pf) * smooth(0, LA.lowSpan * 1.6, crustLow) * smooth(0, LA.lowSpan * 0.5, crust);
    } else {
        const d = -crust, dl = crustLow < 0 ? -crustLow : 0, coast = smooth(0, SE.shelfSpan * 0.6, d);
        h = -SE.shelf[1] * smooth(0, SE.shelfSpan, d) - (SE.abyss - SE.shelf[1]) * smooth(SE.shelfSpan * 0.5, SE.shelfSpan + SE.slopeSpan, dl) * coast;
    }

    // plate boundaries
    let uplift = 0;
    RM = -1; RX = x; RY = y; RZ = z;
    if (conv > 0.02 && ends > 0) {
        const kC = smooth(0.02, 0.7, conv) * ends;
        // which plate overrides: the more continental one (blended where they are alike, so the range never jumps)
        const o = smooth(-0.06, 0.06, B1 - B2), col = smooth(-0.04, 0.08, B1 < B2 ? B1 : B2), sub = B1 < B2 ? B1 : B2;
        const wd = A.width * (1 + (CV.collide.width - 1) * col), ins = A.inset * (1 + 0.5 * col);
        // the range peaks `ins` into the overriding plate: edge is the distance on plate 1's side, -edge on plate 2's
        const pr = o * dexp(-sq((edge - ins) / wd)) + (1 - o) * dexp(-sq((-edge - ins) / wd));
        if (pr > 0.003) {
            const rg = ridges(), hgt = CV.range * (1 + (CV.collide.height - 1) * col);
            const v = cones(x * K.volc, y * K.volc, z * K.volc);
            const land = kC * pr * (0.12 + 0.88 * smooth(0.15, 0.85, rg)) * hgt, sea = kC * (pr * CV.arc * (0.55 + 0.45 * rg) + smooth(0.25, 0.8, pr) * CV.volcano * v);
            uplift = landW * land + (1 - landW) * sea;
            h += uplift;
        }
        // the trench, on the sinking plate's side, where it is oceanic
        const tr = o * dexp(-sq((edge + A.trenchOff) / A.trenchW)) + (1 - o) * dexp(-sq((-edge + A.trenchOff) / A.trenchW));
        if (tr > 0.003) h -= kC * tr * CV.trench * (1 - smooth(-0.12, 0.04, sub)) * (1 - landW);
    } else if (conv < -0.02 && ends > 0) {
        const kD = smooth(0.02, 0.7, -conv) * ends;
        if (edge < A.ridgeW * 3) h += (1 - landW) * kD * DV.ridge * dexp(-sq(edge / A.ridgeW)) * (0.55 + 0.45 * ridges());
        // the rift's floor and its raised shoulders, smooth across the axis (functions of edge²)
        if (edge < A.riftW * 6) { const e2 = sq(edge / A.riftW); h += landW * kD * (DV.shoulder * e2 * dexp(-e2 / 2.4) - DV.rift * dexp(-e2)); }
    }

    // old mountain belts along some of the terranes' sutures, on land
    if (landW > 0) {
        const S = TER.S, n = TER.n;
        let j1 = 0, j2 = 0, j3 = 0, e1 = -3, e2 = -3, e3 = -3;
        for (let i = 0; i < n; i++) {
            const d = qx * S[i * 3] + qy * S[i * 3 + 1] + qz * S[i * 3 + 2];
            TDOT[i] = d;
            if (d > e1) { e3 = e2; j3 = j2; e2 = e1; j2 = j1; e1 = d; j1 = i; } else if (d > e2) { e3 = e2; j3 = j2; e2 = d; j2 = i; } else if (d > e3) { e3 = d; j3 = i; }
        }
        const te = (e1 - e2) / TER.L[j1 * n + j2];
        if (te < A.terW * 3) {
            const a = u01(hash2(j1 < j2 ? j1 : j2, j1 < j2 ? j2 : j1, TER.seed)), on = a < TE.share ? 1 - a / TE.share : 0;
            let third = Infinity;
            if (on > 0) for (let i = 0; i < n; i++) {
                if (i === j1 || i === j2) continue;
                const u1 = (e1 - TDOT[i]) / TER.L[j1 * n + i], u2 = (e2 - TDOT[i]) / TER.L[j2 * n + i], u = u1 < u2 ? u1 : u2;
                if (u < third) third = u;
            }
            if (on > 0) h += landW * smooth(0, 0.5, on) * smooth(0, A.terEnds, third) * TE.height * dexp(-sq(te / A.terW)) * (0.3 + 0.7 * ridges());
        }
    }

    // hotspot volcanoes
    for (let i = 0; i < VOLC.length; i++) {
        const v = VOLC[i], d = qx * v.x + qy * v.y + qz * v.z;
        if (d <= v.cut) continue;
        const c2 = Math.max(0, 2 - 2 * d) / (v.r * v.r);
        h += v.h * dexp(-c2) * (1 - 0.6 * landW);
    }

    // hills and the sea floor's roughness, rougher in the highlands. Detail is sampled at the unwarped point: the
    // warp would stretch it into streaks
    const f = fbm3(x * K.hills, y * K.hills, z * K.hills, OPT.hills);
    {
        h += landW * LA.hills * f * (0.3 + 0.7 * smooth(0, 2600, h)) + (1 - landW) * SE.hills * f;
        // eroded relief in the uplands: sharp ridges, smooth valleys between
        const up = smooth(150, LA.reliefFull, h) * landW;
        if (up > 0) { const kr = K.relief; h += up * LA.relief * (ridged3(x * kr, y * kr, z * kr, OPT.relief) - 0.42); }
    }
    // inland ground stays above the sea (hollows become lakes in the drainage, not sea); bays at the coast may dip
    // (the floor is far below the sea at the coast itself, so it never binds there and the coast stays continuous)
    if (crust > 0) { const floor = -1000 + 1025 * smooth(0, 0.06, crust); if (h < floor) h = floor; }

    // the home sea: no generated land near the authored chain, which stands on a bank of its own, a platform rising
    // from the generated sea floor (the higher of the two wins, so the floor round it keeps its shape)
    const hd = homeDistances(x0, y0, z0), home = hd.chain, arc = hd.arc;
    if (arc < HOME_SEA.blend) {
        const H = HOME_SEA;
        if (home < H.clear) { const cap = -60 + 9000 * sq(smooth(H.clear * 0.55, H.clear, home)); if (h > cap) h = cap; }
        // the arc's crest: shallow along the authored chain, deeper along the rest of the arc, its width and depth
        // wandering with the sea floor's roughness
        const crest = -H.bank - H.crest * smooth(0, 450, home) * (1 + 0.5 * f), aw = arc * (1 - 0.3 * f * smooth(20, 120, home));
        const bank = crest - H.depth * smooth(0, H.slope, aw) - 5000 * smooth(H.slope, H.blend, aw) + SE.hills * 0.6 * f * smooth(10, 60, home);
        // a smooth maximum, so the bank's foot has no crease
        const k = 500, d = h - bank, g = k - (d < 0 ? -d : d);
        h = (h > bank ? h : bank) + (g > 0 ? g * g / (4 * k) : 0);
        // volcanoes along the arc beyond the authored chain
        const on = smooth(H.clear, H.clear + 160, home) * (1 - smooth(15, 60, arc));
        if (on > 0) h += on * H.volcano * cones(x * K.volc, y * K.volc, z * K.volc);
    }

    h = clamp(h, -10500, 8200);
    out.h = h; out.crust = crust; out.landW = landW; out.plate = i1; out.other = i2; out.edge = edge * RKM; out.conv = conv; out.uplift = uplift; out.home = home;
    return out;
}
const TMP = {};
// the height in metres at a unit vector (negative under the sea)
export const elevationAt = p => sample(p[0], p[1], p[2], TMP).h;
export const elevationXYZ = (x, y, z) => sample(x, y, z, TMP).h;

// ---------- classification ----------
// the sea floor's zones by depth: "land", "shelf" (to its edge), "slope", "abyss", "trench"
export function zoneOf(h) { return h >= 0 ? "land" : h > -GEO.sea.shelf[1] * 1.4 ? "shelf" : h > -3000 ? "slope" : h > -6500 ? "abyss" : "trench"; }

// ---------- the coarse grid ----------
// The planet's heights on the coarse grid (tiles of level DRAINAGE.coarse, about 32 km: world/grid.js), computed once
// and kept: what the climate and the drainage basins are worked out on.
//   h        the height at each cell's centre
//   sea      1 where that is under the sea
//   outlet   1 where the cell reaches the sea anywhere: its centre or a corner under it (drainage ends there)
//   coastKm  the distance from the centre to the coast (to the nearest cell of the other kind), km
let GG = null;
export function geoGrid() {
    if (GG) return GG;
    const g = grid(DRAINAGE.coarse), { N, n, nb, len, centres: C } = g, S = {};
    const h = new Float64Array(N), sea = new Uint8Array(N), outlet = new Uint8Array(N);
    for (let i = 0; i < N; i++) { h[i] = sample(C[i * 3], C[i * 3 + 1], C[i * 3 + 2], S).h; sea[i] = h[i] < 0 ? 1 : 0; }
    // the corners, where a land cell needs them (shared between the cells round them)
    const m = n + 1, corner = new Float64Array(6 * m * m).fill(NaN);
    const at = (f, cx, cy) => {
        const k = (f * m + cy) * m + cx;
        if (corner[k] !== corner[k]) { const x = cx < n ? cx : n - 1, y = cy < n ? cy : n - 1, u = tileToUnit({ face: f, level: g.level, x, y }, cx - x, cy - y); corner[k] = sample(u[0], u[1], u[2], S).h; }
        return corner[k];
    };
    for (let i = 0; i < N; i++) {
        if (sea[i]) { outlet[i] = 1; continue; }
        const f = Math.floor(i / (n * n)), y = Math.floor(i / n) % n, x = i % n;
        outlet[i] = at(f, x, y) < 0 || at(f, x + 1, y) < 0 || at(f, x, y + 1) < 0 || at(f, x + 1, y + 1) < 0 ? 1 : 0;
    }
    // the distance to the coast: outwards from the cells beside a cell of the other kind, along the grid's links
    const dist = new Float64Array(N).fill(Infinity), Q = queue(N);
    for (let i = 0; i < N; i++) for (let d = 0; d < 8; d++) { const j = nb[i * 8 + d]; if (j >= 0 && sea[j] !== sea[i] && len[i * 8 + d] / 2 < dist[i]) dist[i] = len[i * 8 + d] / 2; }
    for (let i = 0; i < N; i++) if (dist[i] < Infinity) Q.push(dist[i], i);
    while (Q.size) {
        const i = Q.pop(), di = Q.top;
        if (di > dist[i]) continue;
        for (let d = 0; d < 8; d++) { const j = nb[i * 8 + d]; if (j < 0) continue; const v = di + len[i * 8 + d]; if (v < dist[j]) { dist[j] = v; Q.push(v, j); } }
    }
    const coastKm = new Float64Array(N);
    for (let i = 0; i < N; i++) coastKm[i] = dist[i] * RKM;
    GG = { grid: g, h, sea, outlet, coastKm };
    return GG;
}
