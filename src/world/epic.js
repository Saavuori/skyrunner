// ---------- the authored islands: heights, water, solid rock ----------
// docs/ARCHITECTURE.md ("The Sleeping Isles"). src/data/epic.js holds each island as a list of things to build the
// ground from; this turns them into numbers: the ground's height anywhere (groundH), the water's level (waterAt), the
// rock no height field can hold (solidDist), and the places on it (strips) in the shape the rest of the game uses for
// an island. Pure and deterministic (dmath only, no three.js), and small enough to port: the VR build's C# core
// re-implements this file against tests/fixtures/determinism.json.
import { bergSolids } from "./bergs.js";
import { needleDist, needlesOf } from "./needles.js";
import { PI, TAU, clamp, datan2, dcos, dpow, dsin, gnoise, hash2, hypot, smooth, u01 } from "./dmath.js";
import { ISLES } from "../data/epic.js";
import { epicPlaceId, epicStripId } from "./ids.js";
import { makeLand } from "./land.js";
import { caveFloor, makeCave } from "./cave.js";

const RAD = PI / 180, abs = v => v < 0 ? -v : v;
// ---------- rings: a value round the compass ----------
// [bearing, value, ...] joined by monotone-ish cubics (Catmull-Rom on the bearings), tabulated every half degree; read
// back with a straight line between two entries
const RN = 720;
export function ringTable(ring, col = 1) {
    const n = ring.length, out = new Float64Array(RN + 1);
    for (let i = 0; i <= RN; i++) {
        const b = i / RN * 360;
        let k = 0;
        while (k < n && ring[k][0] <= b) k++;
        const at = j => { const m = ((j % n) + n) % n, turn = Math.floor(j / n) * 360; return [ring[m][0] + turn, ring[m][col]]; };
        const p0 = at(k - 2), p1 = at(k - 1), p2 = at(k), p3 = at(k + 1), w = p2[0] - p1[0], t = (b - p1[0]) / w;
        const m1 = (p2[1] - p0[1]) / (p2[0] - p0[0]) * w, m2 = (p3[1] - p1[1]) / (p3[0] - p1[0]) * w, t2 = t * t, t3 = t2 * t;
        out[i] = (2 * t3 - 3 * t2 + 1) * p1[1] + (t3 - 2 * t2 + t) * m1 + (3 * t2 - 2 * t3) * p2[1] + (t3 - t2) * m2;
    }
    return out;
}
// the bearing of (dx, dz) as a place in a ring's table, and the table read there
export const ringPos = (dx, dz) => { const a = datan2(dx, -dz) / TAU; return (a < 0 ? a + 1 : a) * RN; };
export function ringAt(T, p) { const i = p | 0; return i >= RN ? T[RN] : T[i] + (T[i + 1] - T[i]) * (p - i); }

// a horn that has weathered: arms of its own lengths that bend as they run down (arms: [bearing, how far that side reaches]),
// gullies between them (gully: how deep, fine: the small ones), a few broad ledges (ledge: [how far apart in height, how much])
// and a summit broken into several tops (tops: [x, z from the middle, height, radius])
function crag(o, isl) {
    const g = o.crag, S = isl.seed + 911 + (o.x | 0), A = ringTable(g.arms, 1), foot = o.h * (o.foot ?? 0.3), far = o.r * Math.max(1, ...A);
    // (the shapes below step out early where they cannot stand over the ground there already: noise is never over 1, so each has a height it
    // stays under. The result is the same to the last bit, and a tile takes a quarter less time)
    const most = 0.6525 * (g.gully + g.fine) + g.ledge[0] * Math.max(g.ledge[1], g.ledge[2]);
    let crown = 0; for (const p of g.tops) crown = Math.max(crown, hypot(p[0], p[1]) + p[3] / 0.6);   // (as far as a top reaches)
    return (h, c) => {
        const dx = c.wx - o.x, dz = c.wz - o.z, d0 = hypot(dx, dz) || 1;
        if (d0 > far) return h;
        // the arms bend: the bearing they are read at turns with the way down
        const w = 0.5 * gnoise(c.x / 520, c.z / 520, S) * smooth(0.12, 0.6, d0 / o.r), ux = (dx - dz * w) / d0, uz = (dz + dx * w) / d0;
        const d = d0 / (1 + (ringAt(A, ringPos(ux, uz)) - 1) * smooth(0, 0.7 * o.r, d0));
        if (d >= o.r) return h;
        const t = 1 - d / o.r;
        // (its foot runs out into the ground: ending at that height it would stand on a wall)
        let v = foot * smooth(0, 0.14, t) + (g.cap - foot) * dpow(t, g.pow);
        if (d0 >= crown && h >= v + most) return h;
        // (deep here and shallow there, near together here and far apart there: rows of like gullies look combed)
        const env = smooth(0.1, 0.42, t) * smooth(1, 0.72, t), part = smooth(0.08, 0.25, t);
        if (env > 0) {
            const run = d0 / 700, un = 0.35 + 1.1 * smooth(-0.35, 0.4, gnoise(c.x / 390, c.z / 390, S + 6)), wp = 0.55 * gnoise(c.x / 270, c.z / 270, S + 7);
            const a = abs(gnoise(ux * 1.9 + run + wp, uz * 1.9 - run + wp, S + 1)) * 1.9, b = abs(gnoise(ux * 4.6 - run * 1.6 + wp * 1.7, uz * 4.6 + run * 1.6 - wp, S + 2)) * 1.9;
            v += env * un * (g.gully * (0.45 - Math.min(1, a)) + g.fine * (0.45 - Math.min(1, b)));
        }
        // ledges: a broad step and a rise, round only a part of the mountain; in a few places the rise is a real face
        if (part > 0) {
            const q = v / g.ledge[0] + gnoise(c.x / 700, c.z / 700, S + 3) * 1.1, f = q - Math.floor(q);
            const bare = smooth(0.12, 0.34, gnoise(c.x / 430, c.z / 430, S + 4)), soft = bare === 1 ? 0 : smooth(-0.4, 0.1, gnoise(c.x / 520, c.z / 520, S + 8));
            v += part * g.ledge[0] * (bare * g.ledge[1] * (smooth(0.36, 0.78, f) - f) + (1 - bare) * soft * g.ledge[2] * (smooth(0.2, 1, f) - f));
        }
        if (d0 < crown) {
            const n = 1 + 0.35 * gnoise(c.x / 48, c.z / 48, S + 5), base = v;
            for (const p of g.tops) { const e = hypot(dx - p[0], dz - p[1]) / p[3] * n; if (e < 1 && p[2] > base) v = Math.max(v, base + (p[2] - base) * dpow(1 - e, 1.15)); }
        }
        const k = v - h;
        return k > 0 ? h + k * smooth(0, 60, k) : h;
    };
}

// where the glacier's cliff stands across the fjord at x: in bays and buttresses, never a ruled line (the ground, what one hits, and
// render/icecliff.js, which draws it, all from here)
export const iceFace = (front, seed, x) => front + 16 * gnoise(x / 140, 0.37, seed + 1461) + 7 * gnoise(x / 43, 3.71, seed + 1462);
// how much of the cliff's top has broken away at x (m): here and there a great ragged notch, so that its edge is no ruled line
export function iceNotch(seed, x) {
    const i = Math.floor(x / 118), h = u01(hash2(i, 3, seed + 1463));
    if (h < 0.4) return 0;
    const mid = (i + 0.3 + 0.4 * u01(hash2(i, 5, seed + 1463))) * 118, half = 12 + 22 * u01(hash2(i, 7, seed + 1463)), q = Math.abs(x + 5 * gnoise(x / 17, 0.71, seed + 1464) - mid) / half;
    return q >= 1 ? 0 : (13 + 19 * u01(hash2(i, 9, seed + 1463))) * Math.min(1, (1 - q) * 2.2);
}
// how high a glacier's ice stands at (x, z), far under the ground where it has none
function iceTop(o, isl) {
    const P = smoothPath(o.path), pt = {}, S = isl.seed + 1459; let W = 0; for (const p of o.path) W = Math.max(W, p[3]); const m = W * 1.5;
    return (x, z) => {
        const B = P.box, back = iceFace(o.front, isl.seed, x) - z; if (back < 0 || x < B[0] - m || x > B[2] + m || z < B[1] - m) return -1e3;
        pathMean(P, x, z, pt); const q = pt.d / pt.w; if (q > 1.5) return -1e3;
        // (crevasses across the way it goes, bent by its sides holding it back; most of them where it falls steeply, and towards the front)
        const n = gnoise(x / 310, z / 310, S), t = (pt.t + 0.25 * pt.d * q) / 62 + 1.7 * n, a = abs(gnoise(t, pt.d / 260 + 3.7, S + 1)), k = smooth(60, 260, back);
        const y = pt.level + o.bulge * (1 - q * q) + k * (5 * n - o.deep * smooth(0.13, 0.02, a) * smooth(-0.25, 0.25, gnoise(x / 420, z / 420, S + 2)) * smooth(1, 0.8, q));
        // (and the whole of its edge rises and falls by a third of its height, in stretches long enough to be seen from kilometres off)
        const broken = (back < 55 ? iceNotch(isl.seed, x) * smooth(55, 8, back) : 0) + (back < 150 ? 23 * Math.min(1, Math.max(0, 0.45 + 2.8 * gnoise(x / 165, 0.53, isl.seed + 1465) + 0.9 * gnoise(x / 61, 1.91, isl.seed + 1466))) * smooth(150, 25, back) : 0);
        return (q > 1 ? y - (pt.d - pt.w) * 0.7 : y) - broken;
    };
}
// ---------- the ground's building blocks ----------
// make(op, island) → f(h, c): the height so far to the height with this one, at the point c = { x, z: the point;
// wx, wz: the point pushed about a little, so that no ridge or shore runs true }
export const OPS = {
    coast(o, isl) {
        const S = isl.seed + 71, R = ringTable(o.ring, 1), C = ringTable(o.ring, 2);
        return (h, c) => {
            const p = ringPos(c.wx, c.wz), s = ringAt(R, p) - hypot(c.wx, c.wz);
            c.shore = s;
            // the shelf: shallow for 200 m, then down to the deep
            if (s <= 0) return s > -200 ? s * 0.032 : Math.max(-26, -6.4 + (s + 200) * 0.2);
            const cl = ringAt(C, p) * (0.45 + 0.85 * smooth(-0.45, 0.5, gnoise(c.x / 340, c.z / 340, S))), beach = s < 70 ? s * 0.045 : 3.15 + (o.cap - 3.15) * smooth(70, 900, s);
            return beach + (cl > 0 ? cl * smooth(4, 34 + cl * 0.35, s) : 0);
        };
    },
    crown(o, isl) {
        const R = ringTable(o.ring, 1), H = ringTable(o.ring, 2), coast = isl.relief.find(q => q.op === "coast"), CR = ringTable(coast.ring, 1);
        return (h, c) => {
            const dx = c.wx - o.x, dz = c.wz - o.z, d = hypot(dx, dz), p = ringPos(dx, dz), r = ringAt(R, p), u = d - r, low = Math.max(h, 0), top = ringAt(H, p) - 20 + low;
            if (u < 0) {
                // (the crest rounded off over some 30 m on both sides)
                const t0 = clamp(-u / o.inner, 0, 1), t = t0 * t0 / (t0 + 0.04) * 1.04;
                c.inside = t0;
                // the inner walls: sheer at the top, scree at the foot, and the crater's floor
                return o.floor + (top - o.floor) * (0.75 * dpow(1 - t, 1.75) + 0.25 * (1 - t) * (1 - t) * (1 - t) * (1 - t));
            }
            // outside: to the shore along this bearing, steep under the rim and easing to the coast
            const w = Math.max(700, u + c.shore), t0 = clamp(u / w, 0, 1), t = t0 * t0 / (t0 + 0.012) * 1.012, q = 1 - t, q2 = q * q;
            c.outside = t0;
            const f = 0.5 * q2 * q2 + 0.5 * q * dpow(q, 0.45);
            return c.shore < 0 ? h : low + (top - low) * f * smooth(0, 160, c.shore);
        };
    },
    horn(o, isl) {
        if (o.crag) return crag(o, isl);
        return (h, c) => {
            const dx = c.wx - o.x, dz = c.wz - o.z, d0 = hypot(dx, dz);
            if (d0 > o.r * 1.45) return h;
            // ribs: nearer the middle along them, so they stand out as ridges running down from the top
            const a = datan2(dx, -dz) - o.turn * RAD, rib = abs(dsin(a * o.ribs / 2)), d = d0 * (1 + 0.42 * (rib - 0.35) * smooth(0, 0.35 * o.r, d0));
            if (d >= o.r) return h;
            const t = 1 - d / o.r, foot = o.h * (o.foot ?? 0.3), v = (isl.whole ? foot * smooth(0, 0.14, t) : foot) + (o.h - foot) * dpow(t, o.pow);
            const k = v - h;
            // eased into the ground it stands on
            return k > 0 ? h + k * smooth(0, 60, k) : h;
        };
    },
    flutes(o, isl) {
        const K = o.n / TAU, s1 = isl.seed + 11, s2 = isl.seed + 23, s3 = isl.seed + 37;
        return (h, c) => {
            const dx = c.wx - o.x, dz = c.wz - o.z, d = hypot(dx, dz) || 1;
            // the gullies wander as they run down
            const wob = gnoise(c.x / 900, c.z / 900, s3) * 0.16, ux = dx / d, uz = dz / d, vx = ux - uz * wob, vz = uz + ux * wob, run = d / (c.inside !== undefined ? 620 : 1900);
            const out = c.outside, ins = c.inside, env = out !== undefined ? 4 * smooth(0, 0.3, out) * (1 - out) * (1 - out) * 0.72 : ins !== undefined ? 0.5 * smooth(0, 0.3, ins) * smooth(1, 0.55, ins) : 0;
            if (env <= 0) return h;
            const a = abs(gnoise(vx * K + run, vz * K - run, s1)) * 1.9, b = abs(gnoise(vx * K * 2.7 - run, vz * K * 2.7 + run, s2)) * 1.9;
            // sharp crests between rounded gullies
            const g = 0.5 - Math.min(1, a), g2 = 0.5 - Math.min(1, b);
            const k = smooth(0, 220, c.shore);
            return h + env * k * (o.amp * g + o.fine * g2);
        };
    },
    rough(o, isl) {
        const S = isl.seed + 101 + (o.scale | 0);
        return (h, c) => {
            const n = gnoise(c.x / o.scale, c.z / o.scale, S), m = gnoise(c.x / o.scale * 2.1 + 5.3, c.z / o.scale * 2.1, S + 1), high = smooth(25, 420, h);
            const low = (n * 0.1 + m * 0.05) * o.amp * smooth(2, 25, h);
            if (high <= 0) return h + low;
            const ridge = 1 - abs(n) * 2.2, e = high * (c.inside !== undefined ? 0.25 + 0.75 * smooth(1, 0.6, c.inside) : 1);
            const v = o.amp * (e * (ridge * 0.6 - 0.2) + (0.12 + 0.5 * e) * m * (0.5 + 0.5 * ridge));
            return h + (isl.whole ? low + (v - low) * smooth(25, 35, h) : v);
        };
    },
    rolls(o, isl) {
        const S = isl.seed + 151;
        return (h, c) => { const n = gnoise(c.x / o.scale, c.z / o.scale, S), m = gnoise(c.x / o.scale * 2.3 + 1.7, c.z / o.scale * 2.3, S + 1); return h + o.amp * (0.5 + n + 0.35 * m) * smooth(3, 40, h) * (c.inside !== undefined ? (isl.whole ? smooth(0, 0.08, c.inside) : 1) : 0); };
    },
    bands(o, isl) {
        const S = isl.seed + 211;
        return (h, c) => {
            if (h < o.above) return h;
            // the beds dip and wave a little; each has a sheer face and a ledge
            const q = h / o.step + gnoise(c.x / 1100, c.z / 1100, S) * 0.9 + gnoise(c.x / 240, c.z / 240, S + 2) * 0.35, f = q - Math.floor(q), g = smooth(0.34, 0.66, f);
            const k = o.k * smooth(o.above, o.above + 90, h) * smooth(-0.25, 0.4, gnoise(c.x / 420, c.z / 420, S + 1)) * (c.inside !== undefined ? smooth(1, 0.7, c.inside) : 1);
            return h + (g - f) * o.step * k;
        };
    },
    // a face too smooth, broken: gullies some `size` m apart and ledges, within r of (x, z)
    crack(o, isl) {
        const S = isl.seed + 971;
        return (h, c) => {
            const d = hypot(c.x - o.x, c.z - o.z); if (d > o.r || h < o.above) return h;
            const k = smooth(o.r, o.r * 0.6, d) * smooth(o.above, o.above + 60, h), a = abs(gnoise(c.wx / o.size, c.wz / o.size, S)) * 1.9;
            const v = h + o.gully * (0.4 - Math.min(1, a)), q = v / o.ledge[0] + gnoise(c.x / 260, c.z / 260, S + 1) * 1.2, f = q - Math.floor(q);
            return h + k * (v - h + (smooth(0.36, 0.72, f) - f) * o.ledge[0] * o.ledge[1]);
        };
    },
    // a tilted block: a long back running down towards the bearing `back` (slope: [how far down it, height] pairs) and a broken
    // face on the other side (face: how steep); wide: half the crest's width
    tilt(o, isl) {
        const S = isl.seed + 1009, bx = dsin(o.back * RAD), bz = -dcos(o.back * RAD), P = o.slope, far = P[P.length - 1][0];
        return (h, c) => {
            const dx = c.wx - o.x, dz = c.wz - o.z, s0 = dx * bx + dz * bz, q = abs(dx * bz - dz * bx);
            if (s0 - 60 > far || s0 + 60 < -900 || q > 1100) return h;
            let top = P[0][1]; for (let i = 1; i < P.length && P[i][0] <= s0 - 60; i++) top = P[i][1];
            if (s0 + 60 < 0) top *= Math.max(0, 1 + (s0 + 60) * 0.62 / (P[0][1] / o.face));
            if (h >= top + 23 - Math.max(0, q - o.wide - 0.1 * Math.max(0, s0 + 60) - 70) * o.side) return h;
            const s = s0 + 60 * gnoise(c.x / 240, c.z / 240, S);
            if (s > far || s < -900 || q > 1100) return h;
            let v;
            if (s >= 0) { let i = 0; while (i < P.length - 2 && P[i + 1][0] <= s) i++; v = P[i][1] + (P[i + 1][1] - P[i][1]) * smooth(0, 1, (s - P[i][0]) / (P[i + 1][0] - P[i][0])) * 0.35 + (P[i + 1][1] - P[i][1]) * 0.65 * (s - P[i][0]) / (P[i + 1][0] - P[i][0]); }
            else {
                // the face: buttresses and steps, sheer above and easing into its own fallen stones
                const u = -s / (P[0][1] / o.face), n = abs(gnoise(c.x / 120, c.z / 120, S + 1)) * 1.9;
                v = P[0][1] * dpow(Math.max(0, 1 - u * 0.62), 1.9) + 55 * (0.4 - Math.min(1, n)) * smooth(0, 0.25, u) * smooth(1.5, 0.8, u);
            }
            v -= Math.max(0, q - o.wide - 0.1 * Math.max(0, s) + 70 * gnoise(c.x / 310, c.z / 310, S + 2)) * o.side;
            const k = v - h;
            return k > 0 ? h + k * smooth(0, 60, k) : h;
        };
    },
    // a rounded, massive hill with shoulders (humps: [x, z from the middle, height, radius]) under a crown of rock (crown: [height, radius])
    dome(o, isl) {
        const S = isl.seed + 1031;
        return (h, c) => {
            const dx = c.wx - o.x, dz = c.wz - o.z, d = hypot(dx, dz); if (d > o.r * 1.4) return h;
            const u = d / o.r * (1 + 0.28 * gnoise(c.x / 560, c.z / 560, S));
            let v = u < 1 ? o.h * (1 - dpow(u, 1.2)) : -1e3;
            for (const p of o.humps) { const e = hypot(dx - p[0], dz - p[1]) / p[3]; if (e < 1) v = Math.max(v, p[2] * (1 - dpow(e, 1.7) * 0.75) * smooth(1, 0.55, e)); }
            v += 60 * gnoise(c.x / 330, c.z / 330, S + 1) * smooth(0, 200, v);
            if (d < o.crown[1] * 2.3) {
                const e = d / o.crown[1] * (1 + 0.55 * gnoise(c.x / 80, c.z / 80, S + 2)); v += (o.crown[0] - o.h) * smooth(1, 0.62, e) * (0.8 + 0.5 * gnoise(c.x / 60, c.z / 60, S + 3));
            }
            const k = v - h;
            return k > 0 ? h + k * smooth(0, 60, k) : h;
        };
    },
    // a sharp crest along a path ([x, z, height, half width]), high and low by turns, so that it has saddles; spurs run down from it
    crest(o, isl) {
        const P = smoothPath(o.path, 1), pt = {}, S = isl.seed + 1061;
        return (h, c) => {
            const B = P.box; if (c.x < B[0] - 1000 || c.x > B[2] + 1000 || c.z < B[1] - 1000 || c.z > B[3] + 1000) return h;
            pathMean(P, c.wx, c.wz, pt);
            const wide = 1 - pt.d / (pt.w * 1.8); if (wide <= 0 || h >= 52 + pt.level * wide) return h;
            const spur = gnoise(pt.t / 210 + 0.5 * gnoise(c.x / 260, c.z / 260, S), 0.4, S + 1), t = 1 - pt.d / (pt.w * (1 + 0.8 * spur)); if (t <= 0) return h;
            const n = abs(gnoise(pt.t / 150 + 0.9 * gnoise(c.x / 210, c.z / 210, S + 3), pt.d / 900, S + 4)) * 1.9;   // (ravines between the spurs)
            const v = 60 * (0.42 - Math.min(1, n)) * smooth(0.02, 0.3, t) * smooth(1, 0.78, t) + pt.level * (0.45 * t + 0.55 * dpow(t, 2)) + 26 * gnoise(pt.t / 55, 0.7, S + 2) * smooth(0.75, 1, t), k = v - h;
            return k > 0 ? h + k * smooth(0, 60, k) : h;
        };
    },
    // a broken edge: along the line through (x, z), its open side towards `out`, half as long as `half`, the rock has come away in
    // blocks (`block` m across) and lies `drop` m lower, rising again to the old ground over `ease` m
    edge(o, isl) {
        const S = isl.seed + 1097, nx = dsin(o.out * RAD), nz = -dcos(o.out * RAD);
        return (h, c) => {
            const dx = c.x + 0.4 * c.jx - o.x, dz = c.z + 0.4 * c.jz - o.z, s0 = dx * nx + dz * nz, q = dz * nx - dx * nz;
            if (s0 < -60 || s0 > o.ease + 60 || abs(q) > o.half) return h;
            // (one block's number beside the next one's, over the last eighth of its width: a steep joint and not a cut)
            const of = (p, n) => { const i = Math.floor(p), a = u01(hash2(i, n, S)); return a + (u01(hash2(i + 1, n, S)) - a) * smooth(0.875, 1, p - i); }, s = s0 - 34 * (of(q / o.block, 0) - 0.5) - 13 * (of(q / o.block * 2.7, 1) - 0.5);
            // (a first step half way, on some of the blocks)
            const first = 0.3 + 0.5 * of(q / o.block, 2), k = first * smooth(0, 9, s) + (1 - first) * smooth(16, 27, s);
            return h - o.drop * k * smooth(o.ease, o.ease * 0.25, s) * smooth(o.half, o.half * 0.65, abs(q));
        };
    },
    // a ledge along a path ([x, z, height, half width]): cut into the hill above it, built up a little below (even: no ragged edge, so the ground along it is smooth)
    bench(o) {
        const P = smoothPath(o.path), pt = {}, m = o.ease + 80;
        return (h, c) => {
            const B = P.box; if (c.x < B[0] - m || c.x > B[2] + m || c.z < B[1] - m || c.z > B[3] + m) return h;
            pathMean(P, c.x + (o.even ? 0 : c.jx), c.z + (o.even ? 0 : c.jz), pt); const k = smooth(pt.w + o.ease, pt.w, pt.d);
            return k > 0 ? h + (pt.level - h) * k : h;
        };
    },
    // a stratovolcano round (x, z): a rim (ring: [bearing, its radius, its height]; a low stretch is a breach) with a crater `inner` m wide
    // down to `floor` inside it, and outside flanks that steepen all the way up from the shore
    cone(o, isl) {
        const R = ringTable(o.ring, 1), H = ringTable(o.ring, 2);
        return (h, c) => {
            const dx = c.wx - o.x, dz = c.wz - o.z, d = hypot(dx, dz), p = ringPos(dx, dz), u = d - ringAt(R, p), top = ringAt(H, p);
            if (u < 0) {
                const t0 = clamp(-u / o.inner, 0, 1), q = 1 - t0 * t0 / (t0 + 0.05) * 1.05;
                c.inside = t0;
                return o.floor + (top - o.floor) * (0.55 * q * q + 0.45 * q);
            }
            if (c.shore < 0) return h;
            const t0 = clamp(u / Math.max(700, u + c.shore), 0, 1), q = 1 - t0 * t0 / (t0 + 0.012) * 1.012, low = Math.max(h, 0);
            c.outside = t0;
            return low + (top - low) * (0.35 * q * q * q + 0.4 * q * q * q * q + 0.25 * dpow(q, 1.5)) * smooth(0, 160, c.shore);
        };
    },
    // a cinder cone: a level rim `top` m up round a bowl `mouth` m across its middle and `deep` m deep, flanks falling `slope` m a metre
    cinder(o, isl) {
        const S = isl.seed + 1123;
        return (h, c) => {
            const d = hypot(c.x + 0.6 * c.jx - o.x, c.z + 0.6 * c.jz - o.z); if (d > o.mouth + o.top / o.slope) return h;
            const top = o.top + 26 * gnoise(c.x / 130, c.z / 130, S), v = top - Math.max(0, d - o.mouth) * o.slope, k = v - h;
            if (d >= o.mouth) return k > 0 ? h + k * smooth(0, 40, k) : h;
            const q = d / o.mouth, bowl = top - o.deep * (1 - q * q);
            return bowl + (Math.max(h, bowl) - bowl) * smooth(0.7, 1, q);
        };
    },
    // an old tongue of lava along a path ([x, z, how thick, half width]): it lies on the ground, blocky, with banks; a thickness under nought is a crack
    flow(o, isl) {
        const P = smoothPath(o.path), pt = {}, S = isl.seed + 1151;
        return (h, c) => {
            const B = P.box, m = 260; if (c.x < B[0] - m || c.x > B[2] + m || c.z < B[1] - m || c.z > B[3] + m) return h;
            pathMean(P, c.x + 1.4 * c.jx, c.z + 1.4 * c.jz, pt); const q = pt.d / pt.w; if (q >= 1) return h;
            return h + pt.level * smooth(1, 0.72, q) * (pt.level < 0 ? 1 : 0.8 + 0.3 * smooth(0.4, 0.75, q) + 0.7 * gnoise(c.x / 38, c.z / 38, S));
        };
    },
    hollow(o) {
        return (h, c) => {
            const d = hypot(c.x + c.jx - o.x, c.z + c.jz - o.z) - o.r;
            if (d > 900) return h;
            const lim = d <= 0 ? o.floor : o.floor + d * o.wall * (o.wall > 3 ? 1 : smooth(0, 60, d));
            return h > lim ? (o.wall > 3 ? lim : lim + (h - lim) * smooth(200, 700, d)) : h;
        };
    },
    stack(o, isl) {
        const S = isl.seed + 307;
        return (h, c) => {
            const d = hypot(c.x - o.x, c.z - o.z);
            if (d > o.r * 2.4) return h;
            const n = gnoise(c.x / 26, c.z / 26, S), q = d / o.r + n * 0.16;
            const body = o.h * smooth(1.04, 0.72, q) + (n * 7 - 3) * smooth(0.9, 0.5, q), skirt = -10 + 11 * smooth(2.3, 1.1, q);
            return Math.max(h, body > 1 ? body : skirt);
        };
    },
    fin(o, isl) {
        const P = smoothPath(o.path), pt = {}, S = isl.seed + 331, m = 200;
        return (h, c) => {
            const B = P.box;
            if (c.x < B[0] - m || c.x > B[2] + m || c.z < B[1] - m || c.z > B[3] + m) return h;
            pathAt(P, c.x, c.z, pt);
            const n = gnoise(c.x / 30, c.z / 30, S), q = pt.d / pt.w + n * 0.13;
            return Math.max(h, pt.level * smooth(1.04, 0.66, q) + n * 9 * smooth(0.9, 0.5, q) - 6 + 6 * smooth(1.5, 1, q) - 20 * smooth(1.5, 2.4, q));
        };
    },
    pillars(o, isl) {
        const S = isl.seed + 401, lerp = (p, u) => p[0] + (p[1] - p[0]) * u;
        return (h, c) => {
            if (hypot(c.x - o.x, c.z - o.z) > o.r + o.cell) return h;
            const I = Math.floor(c.x / o.cell), J = Math.floor(c.z / o.cell);
            for (let j = J - 1; j <= J + 1; j++) for (let i = I - 1; i <= I + 1; i++) {
                if (u01(hash2(i, j, S)) > o.chance) continue;
                const px = (i + 0.2 + 0.6 * u01(hash2(i, j, S + 1))) * o.cell, pz = (j + 0.2 + 0.6 * u01(hash2(i, j, S + 2))) * o.cell;
                if (hypot(px - o.x, pz - o.z) > o.r || (o.clear || []).some(k => hypot(px - k[0], pz - k[1]) < k[2])) continue;
                const u = u01(hash2(i, j, S + 3)), R = lerp(o.w, u01(hash2(i, j, S + 4))), d = hypot(c.x - px, c.z - pz);
                if (d > R * 1.6) continue;
                const q = d / R + gnoise(c.x / 34, c.z / 34, S + 5) * 0.2;
                h = Math.max(h, lerp(o.h, u * u) * dpow(smooth(1.02, 0.55, q), 0.6) - 4);
            }
            return h;
        };
    },
    table(o) {
        const R = ringTable(o.ring, 1), H = ringTable(o.ring, 2);
        return (h, c) => {
            const dx = c.wx - o.x, dz = c.wz - o.z, d = hypot(dx, dz), p = ringPos(dx, dz), s = ringAt(R, p) - d, top = ringAt(H, p);
            if (s < -900) return h;
            // sheer for the upper two thirds, scree below
            const v = s >= 0 ? top + Math.min(s, 600) * 0.03 : Math.max(top + s * o.wall, top * 0.36 * dpow(1 + s / 900, 1.8));
            return v > h ? h + (v - h) * smooth(0, 80, c.shore) : h;
        };
    },
    ridge(o) {
        const P = smoothPath(o.path), pt = {};
        return (h, c) => {
            pathAt(P, c.wx, c.wz, pt);
            const t = 1 - pt.d / pt.w;
            if (t <= 0) return h;
            const v = pt.level * (0.35 * t + 0.65 * dpow(t, o.pow || 1.8));
            return v > h ? h + (v - h) * smooth(0, 60, v - h) : h;
        };
    },
    cut(o) {
        const P = smoothPath(o.path), pt = {}, m = o.near || 420;   // (near: how far from the path it still cuts; less where many lie side by side)
        return (h, c) => {
            const B = P.box;
            if (c.x < B[0] - m || c.x > B[2] + m || c.z < B[1] - m || c.z > B[3] + m) return h;
            pathAt(P, c.x, c.z, pt);
            const s = Math.max(0, pt.d - pt.w), b = o.bank ? Math.min(s, o.bank[0]) : 0, lim = pt.level + b * (o.bank ? o.bank[1] : 0) + (s - b) * o.wall;   // (bank: [how wide, how steep], a slope before the wall)
            return h > lim ? lim + (h - lim) * smooth(m * 13 / 21, m * 20 / 21, pt.d) : h;
        };
    },
    cavefloor: (o, isl) => caveFloor(o, isl),   // (world/cave.js)
    // a ring of reef and sandbanks round a lagoon, with one deep round hole in it. ring: [bearing, the reef's outer edge, how high its
    // banks stand]: `bank` [how far in from the edge they lie, half their width]; hole [x, z, r]; deep: the lagoon's depth; lane
    // [x, z, bearing, length, half width]: water kept clear of coral, to land on. shore is counted from the reef's outer edge
    // a gorge through beds of hard and soft rock: path [x, z, floor, half width], its walls rising `wall` m a metre over all, in steps of `step` m,
    // here wider and there narrower
    gorge(o, isl) {
        const P = smoothPath(o.path), pt = {}, m = 420, S = isl.seed + 1453;
        return (h, c) => {
            const B = P.box;
            if (c.x < B[0] - m || c.x > B[2] + m || c.z < B[1] - m || c.z > B[3] + m) return h;
            pathMean(P, c.x, c.z, pt);
            const s = pt.d - pt.w * (1 + 0.45 * gnoise(c.x / 260, c.z / 260, S)) + 34 * gnoise(c.x / 105, c.z / 105, S + 1) + c.jx, r = Math.max(0, s) * o.wall / o.step, q = r + 0.8 * gnoise(c.x / 340, c.z / 340, S + 2) * smooth(0, 1, r), f = q - Math.floor(q);
            const lim = pt.level + o.step * (q + 0.85 * (smooth(0.36, 0.7, f) - f) * smooth(0, 0.6, r));
            return h > lim ? lim + (h - lim) * smooth(260, 400, pt.d) : h;
        };
    },
    // dry valleys that eat into a table from its edge, some `size` m apart: down to `floor`, w m wide at the bottom, their walls rising `wall` m a
    // metre; at `far` m from the shore they have come up to the top
    wadis(o, isl) {
        const S = isl.seed + 1481;
        return (h, c) => {
            if (h <= o.floor || c.shore > o.far) return h;
            const a = abs(gnoise(c.wx / o.size, c.wz / o.size, S) + 0.25 * gnoise(c.wx / o.size * 2.6, c.wz / o.size * 2.6, S + 1)) * o.size * 0.6, lim = o.floor + (h - o.floor) * smooth(o.near, o.far, c.shore) + Math.max(0, a - o.w) * o.wall;
            return h > lim ? lim : h;
        };
    },
    atoll(o, isl) {
        const R = ringTable(o.ring, 1), B = ringTable(o.ring, 2), S = isl.seed + 1303, [hx, hz, hr] = o.hole, [at, half] = o.bank, [lx, lz, lb, ll, lw] = o.lane, dx = dsin(lb * RAD), dz = -dcos(lb * RAD);
        return (h, c) => {
            const p = ringPos(c.wx, c.wz), s = ringAt(R, p) - hypot(c.wx, c.wz);
            c.shore = s;
            if (s <= 0) return s > -170 ? s * 0.045 - 1.4 : Math.max(-26, (s + 170) * 0.16 - 9.05);
            const n = gnoise(c.x / 210, c.z / 210, S), m = gnoise(c.x / 62, c.z / 62, S + 1);
            // the reef's flat just under the water, then the lagoon's floor with heads of coral on it
            let y = -1.4 + 0.55 * smooth(0, 60, s) + 0.35 * m - (o.deep - 1.6) * smooth(at + half * 0.7, at + half * 2.6, s + 160 * n);
            const ax = c.x - lx, az = c.z - lz, a = abs(ax * dx + az * dz) - ll / 2, b = abs(ax * dz - az * dx) - lw, free = smooth(0, 90, Math.max(a, b));
            // (heads of coral, small and great, thick in some parts and few in others, and tongues of sand running in from the banks)
            const few = 0.2 + 0.3 * smooth(-0.3, 0.35, gnoise(c.x / 900, c.z / 900, S + 4)), dd = hypot(c.wx, c.wz) + 1, max2 = (p1, p2, p3) => Math.max(p1, p2, p3);
            y += (o.deep - 1.3) * max2(smooth(few, few + 0.13, gnoise(c.x / 235, c.z / 235, S + 2) + 0.35 * m), 0.85 * smooth(few + 0.02, few + 0.2, gnoise(c.x / 58, c.z / 58, S + 5) + 0.3 * n), smooth(0.05, 0.3, gnoise(8 * c.wx / dd, 8 * c.wz / dd, S + 6) + 0.35 * n - (s - at) / 1500)) * smooth(at + half, at + half * 2, s) * free * 0.8;
            // the banks
            const u = abs(s - at - 110 * n) / half, top = ringAt(B, p) + 0.5 * n;
            if (u < 1.5) y += (top - y) * smooth(1.5, 0.35, u);
            // the hole: a pale lip all round, and a wall straight down
            const d = hypot(c.x + 0.3 * c.jx - hx, c.z + 0.3 * c.jz - hz) - hr;
            if (d < 170) y += (-1 + 0.3 * m - y) * smooth(170, 40, d);
            return d < 0 ? y + (-26 - y) * smooth(0, -13, d) : y;
        };
    },
    // steep green isles standing in shallow water: at: [x, z, radius, height] each
    isles(o, isl) {
        const S = isl.seed + 1327;
        return (h, c) => {
            for (let i = 0; i < o.at.length; i++) {
                const [x, z, r, top] = o.at[i], d = hypot(c.x + c.jx - x, c.z + c.jz - z); if (d > r * 2) continue;
                const q = d / r + 0.2 * gnoise(c.x / 95, c.z / 95, S + i), k = smooth(1, 0.72, q);
                h = Math.max(h, k > 0 ? 0.8 + top * k * (0.62 + 0.26 * smooth(0.9, 0.2, q) + 0.5 * gnoise(c.x / 58, c.z / 58, S + 40 + i)) : 0.8 - 6.5 * smooth(1, 1.7, q));
            }
            return h;
        };
    },
    // a dead flat plain inside a ring of low hills: ring: [bearing, how far out the plain reaches, how high the hills are there], level (m);
    // knolls: [x, z, r, height], rocks standing up out of it
    flat(o, isl) {
        const S = isl.seed + 1409, R = ringTable(o.ring, 1), H = ringTable(o.ring, 2);
        return (h, c) => {
            const p = ringPos(c.wx, c.wz), d = hypot(c.wx, c.wz), r = ringAt(R, p) + 60 * gnoise(c.x / 240, c.z / 240, S);
            let y = o.level;
            if (d > r) {
                // the hills: round backs with gullies down them, falling to the shore
                const s = (d - r) / (d - r + Math.max(c.shore, 0) + 1), n = gnoise(c.x / 520, c.z / 520, S + 1), g = abs(gnoise(c.x / 420, c.z / 420, S + 2) + 0.22 * gnoise(c.x / 120, c.z / 120, S + 4)), k = smooth(0, 0.5, s) * smooth(1, 0.62, s);
                y = h + (o.level - h) * smooth(0.6, 0, s) + ringAt(H, p) * k * (0.62 + 0.75 * n) * (0.7 + 0.45 * smooth(0, 0.42, g)) + 2.5 * k * gnoise(c.x / 31, c.z / 31, S + 3);
            }
            for (let i = 0; i < o.knolls.length; i++) {
                const q = o.knolls[i], e = hypot(c.x + 0.8 * c.jx - q[0], c.z + 0.8 * c.jz - q[1]) / q[2]; if (e > 1.2) continue;
                const top = q[3] * smooth(1, 0.35, e + 0.16 * gnoise(c.x / 38, c.z / 38, S + 9 + i)) * (0.8 + 0.5 * gnoise(c.x / 24, c.z / 24, S + 20 + i));
                y = Math.max(y, o.level + top);
            }
            return y;
        };
    },
    // sand dunes in long crescents across the wind: from (the wind's bearing), len (from crest to crest), high (the tallest), in (how far in from
    // the shore they start), clear: [x, z, r] with none
    dunes(o, isl) {
        const S = isl.seed + 1361, a0 = o.from * RAD, ux = -dsin(a0), uz = dcos(a0);
        return (h, c) => {
            let k = smooth(o.in, o.in + 420, c.shore); if (k <= 0) return h;
            for (const p of o.clear) k *= smooth(p[2], p[2] + 260, hypot(c.x - p[0], c.z - p[1]));
            if (k <= 0) return h;
            const u = c.x * ux + c.z * uz, v = c.x * uz - c.z * ux;
            // where a dune is low it walks faster: its ends run ahead of its middle
            const a = smooth(-0.6, 0.6, gnoise((v + 0.35 * u) / 900, (u - 0.35 * v) / 1300, S) + 0.12 * gnoise((v - 0.5 * u) / 330, (u + 0.5 * v) / 500, S + 1));
            // (broad country of great dunes far apart and of small ones close together, and lesser dunes that ride on the low ground)
            const b = smooth(-0.45, 0.45, gnoise(v / 1500, u / 1700, S + 5)), f = u / o.len - 0.95 * a + 0.7 * gnoise(v / 2100, u / 1900, S + 2), t = f - Math.floor(f);
            const f2 = u / 185 + 1.6 * gnoise(v / 240, u / 420, S + 6), t2 = f2 - Math.floor(f2), less = 5.5 * (1 - b) * smooth(-0.3, 0.35, gnoise(v / 520, u / 610, S + 7)) * (t2 < 0.8 ? t2 / 0.8 : (1 - t2) / 0.2);
            const y = t < 0.8 ? smooth(0.04, 0.95, t / 0.8) * 0.75 + 0.25 * t / 0.8 : 1 - smooth(-0.12, 1, (t - 0.8) / 0.2), e = 1 - smooth(-0.12, 1, 0);
            const fine = 0.35 * gnoise(c.x / 26, c.z / 26, S + 3) + 7 * smooth(-0.05, 0.42, gnoise(c.x / 260, c.z / 260, S + 4));   // (and low saddles that part the hollows)
            return h + k * (o.high * (0.3 + 0.7 * a) * (0.35 + 0.65 * b) * (t < 0.8 ? y * e : y) + fine + less);
        };
    },
    // a sand sea's great dunes (erg), each made of sharp crests: stars: [x, z, height, reach, turn, arms]; barchans: [x, z, height, half span],
    // crescents whose horns run ahead downwind; walls: [x, z, x, z, height], long crests across the wind; from: the wind's bearing; clear:
    // [x, z, r] with none. A crest has a long hollow side to windward and a slip face, as steep as sand lies, to leeward; none reaches into a lagoon
    erg(o, isl) {
        const S = isl.seed + 1663, R = ergRidges(o, isl), C = 500, grid = new Map(), pt = {};
        // (the ridges by squares, so that a point asks only those that can reach it)
        for (const q of R) { const B = q.P.box, m = q.wide + 90; for (let j = Math.floor((B[1] - m) / C); j <= Math.floor((B[3] + m) / C); j++) for (let i = Math.floor((B[0] - m) / C); i <= Math.floor((B[2] + m) / C); i++) { const k = i * 4096 + j; if (!grid.has(k)) grid.set(k, []); grid.get(k).push(q); } }
        const lagoons = lakesOf(isl);
        return (h, c) => {
            if (c.shore < -40) return h;
            const list = grid.get(Math.floor(c.x / C) * 4096 + Math.floor(c.z / C)); if (!list) return h;
            let top = 0, low = 0;
            for (const q of list) {
                const B = q.P.box, m = q.wide + 90; if (c.x < B[0] - m || c.x > B[2] + m || c.z < B[1] - m || c.z > B[3] + m) continue;
                crestAt(q.P, c.x + 0.5 * c.jx, c.z + 0.5 * c.jz, pt); if (pt.H <= 0) continue;
                // (the crest wanders; the wandering is nothing at its ends)
                const d = pt.sd + (26 * gnoise(pt.t / 240, 3.3, S + q.i) + 9 * gnoise(pt.t / 77, 7.1, S + q.i)) * smooth(0, 160, pt.t) * smooth(q.P.len, q.P.len - 160, pt.t);
                const e = hypot(pt.off, d), lee = d * q.side > 0, w = pt.H / (lee ? 0.6 : 0.3), u = e / w; if (u >= 1) continue;
                const v = pt.H * (lee ? (1 - u) * (1 - 0.18 * u * (1 - u) * 4) : dpow(1 - u, 1.7));
                if (v > top) { low = top; top = v; } else if (v > low) low = v;
            }
            if (top <= 0) return h;
            let y = top + 0.12 * low;
            y *= smooth(-30, 90, c.shore);
            for (const p of o.clear) y = Math.min(y, Math.max(0, hypot(c.x - p[0], c.z - p[1]) - p[2]) * 0.55);
            for (const l of lagoons) { const s = lakeOut(l, c.x, c.z, 420); if (s < 420) y = Math.min(y, Math.max(0, s - 14) * 0.5); }
            // (ripples of the second order on the windward backs)
            y += smooth(4, 40, y) * (2.2 * gnoise(c.x / 61, c.z / 61, S + 41) + 0.7 * gnoise(c.x / 23, c.z / 23, S + 42));
            const base = Math.min(h, 9), k = base + y - h;
            return k > 0 ? h + k * smooth(0, 12, k) : h;
        };
    },
    // a spit of sand running out into the sea: path [x, z, height, half width]
    spit(o, isl) {
        const P = smoothPath(o.path, 3), pt = {}, S = isl.seed + 1669;
        return (h, c) => {
            const B = P.box; if (c.x < B[0] - 400 || c.x > B[2] + 400 || c.z < B[1] - 400 || c.z > B[3] + 400) return h;
            pathAt(P, c.x + c.jx, c.z + c.jz, pt);
            const w = pt.w * (1 + 0.35 * gnoise(pt.t / 170, 1.5, S)), q = pt.d / w, v = q < 1 ? 0.25 + pt.level * (1 - q * q) : 0.25 - (pt.d - w) * 0.045;
            if (v <= h) return h;
            c.shore = Math.max(c.shore, w - pt.d);
            return v;
        };
    },
    // a trough the ice has cut, wide and round at the foot: path [x, z, floor, half width]; a floor under the sea shelves up to a beach over `shelf` m.
    // Its walls rise `wall` m a metre at last, over `foot` m of easing, and `out` m beyond the floor the ground is as it was
    trough(o) {
        const P = smoothPath(o.path); let W = 0; for (const p of o.path) W = Math.max(W, p[3]); const pt = {}, m = W + o.out + 160;
        return (h, c) => {
            const B = P.box; if (c.x < B[0] - m || c.x > B[2] + m || c.z < B[1] - m || c.z > B[3] + m) return h;
            pathMean(P, c.x + 0.7 * (c.wx - c.x), c.z + 0.7 * (c.wz - c.z), pt); const s = pt.d - pt.w; if (s >= o.out) return h;
            const lim = s <= 0 ? (pt.level < 0 ? pt.level * smooth(0, o.shelf, -s) : pt.level) : Math.max(pt.level, 0) + Math.min(s, 30) * 0.05 + o.wall * s * s / (s + o.foot);
            return h > lim ? lim + (h - lim) * smooth(o.out * 0.5, o.out, s) : h;
        };
    },
    // gullies down the walls of a trough (path: the same as its), `deep` m, on the ground between `from` and `to` m and within `out` m of its floor, one every `scale` m
    // or so on either side; at the foot of each a fan of what has come down it, `fan` m high, out into the water. clear: [x, z, r] where there are none
    gully(o, isl) {
        const S = isl.seed + 1613, clear = o.clear || [], P = smoothPath(o.path), pt = {}; let W = 0; for (const p of o.path) W = Math.max(W, p[3]); const m = W + o.out;
        return (h, c) => {
            const B = P.box; if (h < -40 || h > o.to + 150 || c.shore < 0 || c.x < B[0] - m || c.x > B[2] + m || c.z < B[1] - m || c.z > B[3] + m) return h;
            pathMean(P, c.x, c.z, pt); const s = pt.d - pt.w; if (s > o.out) return h;
            let k = smooth(0, 80, c.shore) * smooth(o.out, o.out * 0.6, s); for (const q of clear) k *= smooth(q[2], q[2] + 160, hypot(c.x - q[0], c.z - q[1])); if (k <= 0) return h;
            const n = gnoise(c.x / 130, c.z / 130, S + 1), a = abs(gnoise((pt.t + 26 * n) / o.scale, c.x / 1700, S)), d = smooth(0.15, 0, a);
            return h - o.deep * d * k * smooth(o.from, o.from + 70, h) * smooth(o.to + 150, o.to, h) + o.fan * k * smooth(0.3, 0.02, a) * smooth(75, 8, h) * smooth(-40, -5, h);
        };
    },
    // a glacier: ice along a path [x, z, its height, half width], `bulge` m higher along its middle, right out to the wall, with its crevasses `deep` m deep. It ends in a straight
    // wall at z = `front` (its face is a row of models: `ice`), level there, and lies on the ground: what stands higher stands out of it
    glacier(o, isl) {
        const top = iceTop(o, isl);
        return (h, c) => Math.max(h, top(c.x, c.z));
    },
    // sand (or snow) drifted against something: a long low heap at [x, z], 'long' m by 'wide', its long axis along (ax, az), h m high
    drift(o) {
        const l = hypot(o.ax, o.az), ax = o.ax / l, az = o.az / l;
        return (h, c) => {
            const dx = c.x - o.x, dz = c.z - o.z, a = (dx * ax + dz * az) / o.long, b = (dz * ax - dx * az) / o.wide, q = a * a + b * b;
            return q >= 1 ? h : h + o.h * (1 - q) * (1 - q);
        };
    },
    plate(o) {
        return (h, c) => {
            const d = hypot(c.x - o.x, c.z - o.z);
            return d >= o.r + o.ease ? h : o.h + (h - o.h) * smooth(o.r, o.r + o.ease, d);
        };
    },
};

// ---------- the sand sea's crests ----------
// an erg's stars, crescents and walls as crest lines: { P: a path of [x, z, height], side: which side its slip face is on, wide, i }
export function ergRidges(o, isl) {
    const S = isl.seed + 1667, a0 = o.from * RAD, ux = -dsin(a0), uz = dcos(a0), vx = -uz, vz = ux, out = [];
    const add = (pts, side) => {
        const P = smoothPath(pts.map(p => [p[0], p[1], p[2], 0]), 3); let H = 0; for (const p of pts) H = Math.max(H, p[2]);
        out.push({ P, side, wide: H / 0.3, H, i: out.length * 7 });
    };
    let n = 0;
    for (const [x, z, h, r, turn, arms] of o.stars || []) {
        for (let a = 0; a < arms; a++) {
            const i = n++, b = (turn + a * 360 / arms + 34 * (u01(hash2(i, 1, S)) - 0.5)) * RAD, len = r * (0.75 + 0.5 * u01(hash2(i, 2, S))), bend = (u01(hash2(i, 3, S)) - 0.5) * 0.55 * len, dx = dsin(b), dz = -dcos(b);
            add([[x, z, h], [x + dx * len * 0.33 + dz * bend * 0.7, z + dz * len * 0.33 - dx * bend * 0.7, h * 0.66], [x + dx * len * 0.66 + dz * bend, z + dz * len * 0.66 - dx * bend, h * 0.36], [x + dx * len, z + dz * len, 0]], a & 1 ? 1 : -1);
        }
    }
    // (a crescent: its middle high, its horns low and run ahead downwind; the slip face inside it)
    for (const [x, z, h, w] of o.barchans || []) {
        const pts = [];
        for (let k = -4; k <= 4; k++) { const t = k / 4, at = t * w, on = w * 0.75 * t * t; pts.push([x + vx * at + ux * on, z + vz * at + uz * on, h * (1 - t * t * t * t * 0.96 - 0.04 * t * t)]); }
        const mx = pts[3], my = pts[4], side = (my[0] - mx[0]) * uz - (my[1] - mx[1]) * ux > 0 ? 1 : -1;
        add(pts, side);
    }
    for (const [x0, z0, x1, z1, h] of o.walls || []) {
        const dx = x1 - x0, dz = z1 - z0, pts = [];
        for (let k = 0; k <= 6; k++) { const t = k / 6, w = (u01(hash2(n++, 5, S)) - 0.5) * 150; pts.push([x0 + dx * t + ux * w, z0 + dz * t + uz * w, h * (k === 0 || k === 6 ? 0 : 0.7 + 0.45 * u01(hash2(n++, 6, S)))]); }
        add(pts, dx * uz - dz * ux > 0 ? 1 : -1);
    }
    return out;
}
// the nearest of a crest to (x, z): out = { sd: how far to the side, signed; off: how far beyond an end; H: its height there; t: metres along }
function crestAt(P, x, z, out) {
    let best = 1e18, bi = 0, bt = 0;
    const a = P.a;
    for (let i = 0; i + 1 < P.n; i++) {
        const o = i * 5, ax = a[o], az = a[o + 1], dx = a[o + 5] - ax, dz = a[o + 6] - az, L2 = dx * dx + dz * dz || 1;
        const t = clamp(((x - ax) * dx + (z - az) * dz) / L2, 0, 1), ex = x - ax - dx * t, ez = z - az - dz * t, d2 = ex * ex + ez * ez;
        if (d2 < best) { best = d2; bi = i; bt = t; }
    }
    const o = bi * 5, ax = a[o], az = a[o + 1], dx = a[o + 5] - ax, dz = a[o + 6] - az, L = Math.sqrt(dx * dx + dz * dz) || 1, d = Math.sqrt(best);
    out.H = a[o + 2] + (a[o + 7] - a[o + 2]) * bt; out.t = a[o + 4] + (a[o + 9] - a[o + 4]) * bt;
    out.sd = ((x - ax) * dz - (z - az) * dx) / L;
    out.sd = out.sd < 0 ? -d : d; out.off = 0;
    return out;
}
// ---------- lagoons along a line ----------
// a lake may be a ring round a middle, or (path: [x, z, half width]) a winding water, both as wide as it says there; lakes of one level join
export function lakesOf(D) {
    return D.lakes.map(l => {
        if (l.path) { const P = smoothPath(l.path.map(p => [p[0], p[1], l.level, p[2]]), 3); let rmax = 0; for (const p of l.path) rmax = Math.max(rmax, p[2]); return { ...l, P, rmax }; }
        const T = ringTable(l.ring); let rmax = 0, rmin = 1e9; for (const v of T) { if (v > rmax) rmax = v; if (v < rmin) rmin = v; } return { ...l, T, rmax, rmin };
    });
}
const lp = {};
// how far (x, z) is outside a lake's shore (under 0: in it); `far` and more: not asked
export function lakeOut(l, x, z, far = 120) {
    if (l.P) {
        const B = l.P.box, m = l.rmax * 1.45 + far; if (x < B[0] - m || x > B[2] + m || z < B[1] - m || z > B[3] + m) return far + 1;
        pathAt(l.P, x, z, lp);
        return lp.d - lp.w * (1 + 0.3 * gnoise(x / 170, z / 170, 931) + 0.12 * gnoise(x / 47, z / 47, 932));
    }
    const dx = x - l.x, dz = z - l.z; if (abs(dx) > l.rmax + far || abs(dz) > l.rmax + far) return far + 1;
    return hypot(dx, dz) - ringAt(l.T, ringPos(dx, dz));
}

// ---------- paths: the nearest point of a river's line ----------
// how far (x, z) is from the path, and the water's level and half width there; out = { d, level, w, t: metres along }
export function pathAt(P, x, z, out) {
    let best = 1e18;
    for (let i = 0; i + 1 < P.n; i++) {
        const o = i * 5, ax = P.a[o], az = P.a[o + 1], dx = P.a[o + 5] - ax, dz = P.a[o + 6] - az, L2 = dx * dx + dz * dz;
        const t = clamp(((x - ax) * dx + (z - az) * dz) / L2, 0, 1), ex = ax + dx * t - x, ez = az + dz * t - z, d2 = ex * ex + ez * ez;
        if (d2 < best) { best = d2; out.level = P.a[o + 2] + (P.a[o + 7] - P.a[o + 2]) * t; out.w = P.a[o + 3] + (P.a[o + 8] - P.a[o + 3]) * t; out.t = P.a[o + 4] + (P.a[o + 9] - P.a[o + 4]) * t; }
    }
    out.d = Math.sqrt(best);
    return out;
}
// the same, but the level, width and way along are a mean over the path's stretches, the near ones counting most: on the inner side of a
// bend they change little by little, where the nearest point leaps from one stretch to another (a crest's flank would be cut there)
export function pathMean(P, x, z, out) {
    let best = 1e18, W = 0, l = 0, w = 0, m = 0;
    for (let i = 0; i + 1 < P.n; i++) {
        const o = i * 5, ax = P.a[o], az = P.a[o + 1], dx = P.a[o + 5] - ax, dz = P.a[o + 6] - az, L2 = dx * dx + dz * dz;
        const t = clamp(((x - ax) * dx + (z - az) * dz) / L2, 0, 1), ex = ax + dx * t - x, ez = az + dz * t - z, d2 = ex * ex + ez * ez, u = 1 / (d2 + 100), v = u * u, k = v * v;
        if (d2 < best) best = d2;
        W += k; l += k * (P.a[o + 2] + (P.a[o + 7] - P.a[o + 2]) * t); w += k * (P.a[o + 3] + (P.a[o + 8] - P.a[o + 3]) * t); m += k * (P.a[o + 4] + (P.a[o + 9] - P.a[o + 4]) * t);
    }
    out.d = Math.sqrt(best); out.level = l / W; out.w = w / W; out.t = m / W;
    return out;
}
// a path as numbers: x, z, level, half width, metres along; rounded off twice (Chaikin), so a river bends
export function smoothPath(path, rounds = 2) {
    let P = path;
    for (let r = 0; r < rounds; r++) {
        const Q = [P[0]];
        for (let i = 0; i + 1 < P.length; i++) { const a = P[i], b = P[i + 1]; Q.push(a.map((v, k) => v * 0.75 + b[k] * 0.25), a.map((v, k) => v * 0.25 + b[k] * 0.75)); }
        Q.push(P[P.length - 1]);
        P = Q;
    }
    const a = new Float64Array(P.length * 5);
    let t = 0;
    P.forEach((p, i) => { if (i) t += hypot(p[0] - P[i - 1][0], p[1] - P[i - 1][1]); a.set([p[0], p[1], p[2], p[3], t], i * 5); });
    let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
    for (const p of P) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); z0 = Math.min(z0, p[1]); z1 = Math.max(z1, p[1]); }
    return { n: P.length, a, len: t, box: [x0, z0, x1, z1] };
}

// what stands in the sea as well as on land
const AT_SEA = { erg: 1, spit: 1, stack: 1, pillars: 1, fin: 1, cut: 1, trough: 1, gorge: 1 };

// the ground under a cave's roof as an island's data: what `cave.under` gives, the rest from the island over it
const underOf = (D, cave) => ({ isletsInLake: [], bare: [], trails: [], haunts: {}, ...D.cave.under, key: D.key, at: D.at, seed: D.seed + 41, whole: true, hollows: cave });
// ---------- blades ----------
// the island's standing rocks (`rocks`: [kind, x, z, y, turn, size, tilt]; `feet`: a kind's half length and half depth), found by squares of 64 m:
// whether (x, z) is within m metres of the foot of one. A fallen one (tilt) has none: it lies over a lane
export const ROCK_ROOM = 18;   // (the most metres it can be asked for)
export function rockFinder(D) {
    const G = new Map(), R = (D.rocks || []).filter(r => !r[6] && D.feet[r[0]]).map(r => ({ x: r[1], z: r[2], c: dcos(r[4] * RAD), s: dsin(r[4] * RAD), a: D.feet[r[0]][0] * r[5], b: D.feet[r[0]][1] * r[5] }));
    for (const r of R) { const e = r.a + r.b + ROCK_ROOM; for (let j = Math.floor((r.z - e) / 64); j <= Math.floor((r.z + e) / 64); j++) for (let i = Math.floor((r.x - e) / 64); i <= Math.floor((r.x + e) / 64); i++) { const k = i * 4096 + j; if (!G.has(k)) G.set(k, []); G.get(k).push(r); } }
    return R.length ? (x, z, m) => { const l = G.get(Math.floor(x / 64) * 4096 + Math.floor(z / 64)); if (l) for (const r of l) { const X = x - r.x, Z = z - r.z; if (abs(X * r.c - Z * r.s) < r.a + m && abs(X * r.s + Z * r.c) < r.b + m) return true; } return false; } : null;
}
// ---------- an island, ready to ask ----------
// compile(data) → { data, ground(x, z), lakes, rivers, ... }, x and z from the island's middle
export function compile(D) {
    const ops = D.relief.map(o => OPS[o.op](o, D)), c = { x: 0, z: 0, wx: 0, wz: 0, shore: 0 }, pt = {};
    const rivers = D.rivers.map(r => ({ ...r, P: smoothPath(r.path) }));
    const lakes = lakesOf(D);
    const islets = D.isletsInLake || [];
    // a cave (world/cave.js): the hollow, and its floor as a ground of its own (under), in the same metres from the same middle
    const cave = D.cave ? makeCave(D) : null, under = cave ? compile(underOf(D, cave)) : null;
    const strips = D.places.map(p => ({ ...p, dx: dsin(p.hdg * RAD), dz: -dcos(p.hdg * RAD), hw: 12 }));
    const S0 = D.seed;
    // the ground before water and strips
    function relief(x, z) {
        c.x = x; c.z = z; c.inside = c.outside = undefined;
        // (the finest push, 45 m apart, breaks the cliffs into buttresses and cracks: small, the walls of a canyon take it)
        c.jx = 11 * gnoise(x / 47, z / 47, S0 + 6) + 5 * gnoise(x / 19, z / 19, S0 + 7);
        c.jz = 11 * gnoise(x / 47 + 9.1, z / 47, S0 + 8) + 5 * gnoise(x / 19, z / 19 + 4.7, S0 + 9);
        c.wx = x + 95 * gnoise(x / 760, z / 760, S0) + 26 * gnoise(x / 190, z / 190, S0 + 1) + c.jx;
        c.wz = z + 95 * gnoise(x / 760 + 7.7, z / 760, S0 + 2) + 26 * gnoise(x / 190, z / 190 + 3.1, S0 + 3) + c.jz;
        let h = -26;
        for (let i = 0; i < ops.length; i++) { if (i && c.shore < -5 && !AT_SEA[D.relief[i].op]) continue; h = ops[i](h, c); }
        return h;
    }
    // ---------- where a river meets the sea ----------
    // (one rule for every island) its banks and bed are not built up out of the sea (they ran on as two walls with a
    // straight tongue of river between), and a bar of sand lies across one side of the mouth
    const mouths = [];
    for (const r of rivers) {
        if (r.lava) continue;   // (its mouth is the fire's: render/fire.js)
        const P = r.P.a, n = r.P.n;
        for (let i = 1; i < n; i++) {
            const x = P[i * 5], z = P[i * 5 + 1];
            if (P[i * 5 + 2] > 1.5 || relief(x, z) > -0.8) continue;
            const dx = x - P[i * 5 - 5], dz = z - P[i * 5 - 4], l = hypot(dx, dz) || 1, fx = dx / l, fz = dz / l, side = hash2(D.seed, mouths.length, 977) & 1 ? 1 : -1, w = P[i * 5 + 3];
            mouths.push({ r: r.id, at: P[i * 5 + 4], x, z, bx: x + fx * 14 - fz * side * w * 0.85, bz: z + fz * 14 + fx * side * w * 0.85, ux: -fz, uz: fx, long: w * 1.15, wide: 11 + w * 0.12 });
            break;
        }
    }
    // the ground, and (a cave) where the cave comes out into the open its floor; over: the ground as if it did not
    const ground = cave ? (x, z) => { const h = over(x, z); return cave.open(x, z, h) ? under.ground(x, z) : h; } : over;
    function over(x, z) {
        if (x > D.R || x < -D.R || z > D.R || z < -D.R) return -26;
        let h = relief(x, z), inLake = false, shoreK = 1;
        // the lakes: a bowl under the level, a shore that stands just clear of it
        // (the winding waters first: the nearest of them, so that two of a level join with no bar between them)
        let near = 1e9, at = null;
        for (const l of lakes) { if (!l.P) continue; const s = lakeOut(l, x, z, 60); if (s < near) { near = s; at = l; } }
        if (near < 0) { inLake = true; h = at.level - 0.4 - (at.depth - 0.4) * smooth(0, 90, -near); }
        else if (near < 46) { const shore = at.level + 0.25 + near * 0.045, k = smooth(0, 46, near); h = shore + (h - shore) * k; shoreK = Math.min(shoreK, smooth(0, 12, near)); }
        for (const l of lakes) {
            if (l.P) continue;
            const dx = x - l.x, dz = z - l.z;
            if (abs(dx) > l.rmax + 120 || abs(dz) > l.rmax + 120) continue;
            const r = ringAt(l.T, ringPos(dx, dz)), d = hypot(dx, dz), s = d - r, e = l.hot ? 9 : 46;
            if (s < 0) {
                inLake = true;
                // (soft: one round deep in the middle however the shore bends; the others deepen by how far in from the shore it is)
                let bed = l.level - 0.4 - (l.depth - 0.4) * (l.soft ? smooth(0, 0.6, 1 - d / r) / (1 + (d / l.rmin) * (d / l.rmin) * 0.5) : smooth(0, 1, Math.min(1, -s / (l.hot ? 9 : 330))));
                for (const i of islets) { const q = hypot(x - i.x, z - i.z) / i.r; if (q < 2.2) bed = Math.max(bed, i.h - (i.h - l.level + 6) * smooth(0.3, 1.15, q + gnoise(x / 40, z / 40, S0 + 5) * 0.2) - 30 * smooth(1.15, 2.2, q)); }
                h = bed;
            } else if (s < e) {
                const shore = l.level + 0.25 + s * (l.hot ? 0.12 : 0.045), k = smooth(0, e, s);
                h = shore + (h - shore) * k; shoreK = Math.min(shoreK, smooth(0, 12, s));
            }
        }
        let inRiver = false;
        for (const r of rivers) {
            const B = r.P.box, m = 420;
            if (x < B[0] - m || x > B[2] + m || z < B[1] - m || z > B[3] + m) continue;
            pathAt(r.P, x, z, pt);
            const w = pt.w, d = pt.d;
            if (d > 400) continue;
            const seaK = pt.level < 1.5 ? smooth(-3, -0.6, h) : 1;
            if (d < w) { inRiver = true; const q = d / w, bed = pt.level - r.depth * (1 - q * q * q); if (bed < h || h > pt.level - 0.3) h = Math.min(h, bed); else if (D.whole && !inLake && h < bed) h += (bed - h) * smooth(pt.level - 29, pt.level - 25, h) * shoreK * seaK; continue; }
            // (a river leaving a lake has no banks in it)
            if (inLake || (inRiver && r.flat)) continue;   // (nor a flat river across another of its arms)
            // the banks: just above the water, a flat strip, then the walls
            const s = d - w, foot = pt.level + 0.3 + Math.min(s, 6) * 0.2, s2 = s + 13 * gnoise(x / 60, z / 60, S0 + 12) + 6 * gnoise(x / 23, z / 23, S0 + 13);
            const lim = foot + Math.max(0, s - 6) * 0.08 + Math.max(0, s2 - r.bank) * r.wall;
            if (h > lim) h = lim + (h - lim) * smooth(230, 400, d);
            // (lava builds itself a levee of clinker along both banks)
            // (whole: the built-up bank ends little by little, where the land falls away under the river and where it meets a lake)
            // (flat: a river that lies in its own flats and has no banks built up)
            else if (r.flat) continue;
            else if (D.whole) { if (h < foot && s < 40) h += (foot - h) * smooth(40, 10, s) * smooth(pt.level - 29, pt.level - 25, h) * shoreK * seaK; }
            else if (h < foot && s < 40 && h > pt.level - 25) h += (foot + (h - foot) * smooth(10, 40, s) - h) * seaK;
            // (the ground is filled towards it by as much as it is near: all of it or nothing left a step with sheer sides)
            if (r.lava && s < 24) { const top = pt.level + 0.3 + 1.2 + 1.3 * gnoise(x / 13, z / 13, S0 + 16); if (h < top) h += (top - h) * smooth(0, 4.5, s) * smooth(24, 5, s) * smooth(pt.level - 12, pt.level - 2, h); }
        }
        // the bars at the rivers' mouths
        for (const m of mouths) {
            const px = x - m.bx, pz = z - m.bz;
            if (abs(px) > 90 || abs(pz) > 90) continue;
            const a = (px * m.ux + pz * m.uz) / m.long, b = (px * m.uz - pz * m.ux) / m.wide, q = a * a + b * b + 0.35 * gnoise(x / 9, z / 9, S0 + 14);
            if (q < 2.4) h = Math.max(h, 1 - q * q * 1.1 - (q > 1 ? (q - 1) * 2 : 0));
        }
        // the strips: level ground, held clear of what flies over either end
        for (const p of strips) {
            const px = x - p.x, pz = z - p.z, a = px * p.dx + pz * p.dz, cc = px * p.dz - pz * p.dx, half = p.len / 2;
            if (abs(a) > half + 2300 || abs(cc) > 700) continue;
            const da = abs(a) - half;
            // the way in (and out): under a gentle slope up from the end, in a widening corridor. A one-way strip has
            // only the one, at its low end
            const end = a < 0 ? -1 : 1;
            // (an unmarked strip is only ground that happens to be level)
            if (!p.unmarked && da > 0 && da < (p.main ? 2200 : 900) && !(p.oneWay && end === p.oneWay)) {
                const w = p.hw + 42 + da * 0.14, k = smooth(w + 70 + da * 0.25, w, abs(cc)) * smooth(p.main ? 2200 : 900, p.main ? 1300 : 500, da), cap = p.elev + end * p.slope * half + da * 0.03 - 3;
                if (h > cap && k > 0) h -= k * (h - cap);
            }
            const e = p.elev + p.slope * clamp(a, -half - 40, half + 40), side = cc > 0 && !p.unmarked ? cc - p.hw - 78 : abs(cc) - p.hw - 18;
            const b = smooth(0, p.unmarked ? 34 : 60, hypot(Math.max(0, da - 24), Math.max(0, side)));
            if (b < 1) h = e + (h - e) * b;
        }
        return h;
    }
    // on an island on fire, how much of the ground at (x, z) is young black lava: its tongues, and the banks of what still runs
    const tongues = D.fire ? D.relief.filter(o => o.op === "flow" && o.path[0][2] > 0).map(o => smoothPath(o.path)) : [];
    function burnt(x, z) {
        let b = 0;
        for (const P of tongues) { const B = P.box, m = 460; if (x < B[0] - m || x > B[2] + m || z < B[1] - m || z > B[3] + m) continue; pathMean(P, x, z, pt); b = Math.max(b, smooth(1.12, 0.86, pt.d / pt.w + 0.34 * gnoise(x / 74, z / 74, S0 + 14) + 0.12 * gnoise(x / 21, z / 21, S0 + 15))); }
        for (const r of rivers) { const B = r.P.box, m = 300; if (!r.lava || x < B[0] - m || x > B[2] + m || z < B[1] - m || z > B[3] + m) continue; pathAt(r.P, x, z, pt); b = Math.max(b, smooth(170, 110, pt.d - pt.w + 70 * gnoise(x / 74, z / 74, S0 + 14))); }
        return b;
    }
    // on an island with a glacier, how much of the ground at (x, z), h m up, is its ice
    const ices = D.ice ? D.relief.filter(o => o.op === "glacier").map(o => iceTop(o, D)) : [];
    ices.front = D.ice ? D.relief.find(o => o.op === "glacier").front : 0;
    function frozen(x, z, h) {
        let b = 0, over = 0; for (const f of ices) { const y = f(x, z) - h; b = Math.max(b, smooth(-5, -0.5, y)); over = Math.max(over, y); }
        // (not by a sheer fall into the sea, far from the glacier's own face: the land map is one number a texel, and half ice
        // there and none in the sea below is drawn as stripes down the whole cliff. Only by the sea: the melt holes' walls
        // and floors are ice however deep they go)
        if (b > 0 && z < ices.front - 200) {
            const low = r => Math.min(ground(x - r, z), ground(x + r, z), ground(x, z - r), ground(x, z + r)), by = low(24);
            if (by < 0.5 && h - by > 45) return 0;
            if (over > 30 && low(48) < 0.5) b *= smooth(60, 30, over);
        }
        return b;
    }
    // the water's level over (x, z), or null where there is none (the sea isn't counted): out.kind "lake" or "river"
    function water(x, z) {
        for (const l of lakes) { if (l.P) { if (lakeOut(l, x, z, 1) < 0) return l.level; continue; } const dx = x - l.x, dz = z - l.z; if (abs(dx) < l.rmax + 1 && abs(dz) < l.rmax + 1 && hypot(dx, dz) < ringAt(l.T, ringPos(dx, dz))) return l.level; }
        for (const r of rivers) { const B = r.P.box, m = 70; if (x < B[0] - m || x > B[2] + m || z < B[1] - m || z > B[3] + m) continue; pathAt(r.P, x, z, pt); if (pt.d < pt.w && pt.level > 0.3) return pt.level; }
        return null;
    }
    return { D, cave, under, over, rockAt: rockFinder(D), ground, burnt, frozen, land: makeLand(D, ground, D.ice ? frozen : burnt), relief, water, rivers, lakes, mouths, strips, shoreOf: (x, z) => { relief(x, z); return c.shore; }, riverAt: (r, x, z) => pathAt(r.P, x, z, pt) };
}

// ---------- solid rock: chains of balls ----------
// a solid's data as its parts, each { chain: [[x, y, z, r], ...] }:
//   chain   as it is
//   vault   the roof of a passage through rock: arches side by side. at: its middle [x, z]; hdg: the way through; long, span,
//           rise: how far through, how wide and how high the opening; thick: the arch's; top: how high the rock over it goes
//   stones  a ring of standing stones: at: its middle [x, z, ground]; r; n of them, h [low, high] tall; the two either side
//           of `door` (a bearing) carry a lintel
//   islet   a mushroom of rock the sea has undercut: at [x, z], r, turn, kind
//   ledge   a tongue of rock standing out from a cliff: from [x, y, z] to [x, y, z] (its upper face), `wide` across at its root, `thick`
export function partsOf(s) {
    if (s.chain) return [{ chain: s.chain }];
    if (s.chains) return s.chains.map(chain => ({ chain }));
    const out = [];
    if (s.vault) {
        const v = s.vault, dx = dsin(v.hdg * RAD), dz = -dcos(v.hdg * RAD), cx = -dz, cz = dx, r = v.thick / 2, n = Math.max(2, Math.round(v.long / (r * 1.1))), a = v.span / 2 + r;
        for (let i = 0; i <= n; i++) {
            const o = (i / n - 0.5) * (v.long - 2 * r), X = v.at[0] + dx * o, Z = v.at[1] + dz * o, P = (s, y, k) => [X + cx * s, y, Z + cz * s, r * k];
            out.push({ chain: [P(-a, -8, 1.15), P(-a, v.rise * 0.45, 1.05), P(-a * 0.72, v.rise * 0.8 + r * 0.7, 1), P(0, v.rise + r, 1), P(a * 0.72, v.rise * 0.8 + r * 0.7, 1), P(a, v.rise * 0.45, 1.05), P(a, -8, 1.15)] });
            for (let y = v.rise + r * 2.2; y < v.top; y += r * 1.3) out.push({ chain: [P(-a * 1.1, y, 1), P(0, y + r * 0.5, 1), P(a * 1.1, y, 1)] });
        }
    }
    // a mushroom of rock the sea has eaten into at the waterline: at [x, z], r across the half of it, turned by `turn`, one of the few
    // shapes there are (kind). Those of a kind are the same shape, turned and sized: one mesh does for them all
    if (s.islet) {
        const q = s.islet, U = i => u01(hash2(q.kind, i, 1907)), cs = dcos(q.turn * RAD), sn = dsin(q.turn * RAD), long = 1 + 0.4 * U(90), rim = [], mid = [];
        const P = (u, y, v, w) => [q.at[0] + (u * long * cs - v * sn) * q.r, y * q.r, q.at[1] + (u * long * sn + v * cs) * q.r, w * q.r];
        for (let i = 0; i <= 9; i++) { const j = i % 9, a = (j + 0.5 * (U(j) - 0.5)) * TAU / 9, e = 0.68 + 0.13 * U(20 + j); rim.push(P(dcos(a) * e, 0.47 + 0.12 * U(60 + j), dsin(a) * e, 0.18 + 0.07 * U(40 + j))); }
        for (let i = 0; i <= 5; i++) { const j = i % 5, a = (j + 0.6 * U(100 + j)) * TAU / 5; mid.push(P(dcos(a) * 0.36, 0.58 + 0.26 * U(110 + j), dsin(a) * 0.36, 0.34 + 0.08 * U(120 + j))); }
        out.push({ chain: rim }, { chain: mid }, { chain: [P(1 - long, -0.36, 0, 0.5), P(1 - long, 0.36, 0, 0.42), P(long - 1, 0.36, 0, 0.42), P(long - 1, -0.36, 0, 0.5)] });
        for (let i = 0; i < 3; i++) { const a = (i + U(130 + i)) * TAU / 3, e = 0.1 + 0.34 * U(133 + i), top = 0.7 + 0.85 * U(136 + i) * U(150); out.push({ chain: [P(dcos(a) * e, 0.62, dsin(a) * e, 0.3), P(dcos(a) * e * 0.8, top, dsin(a) * e * 0.8, 0.14 + 0.18 * U(139 + i))] }); }
    }
    if (s.stones) {
        const q = s.stones, [X, Z, Y] = q.at, up = (b, r, h, w) => { const x = X + dsin(b * RAD) * r, z = Z - dcos(b * RAD) * r; return [[x, Y - 1.5, z, w * 1.1], [x, Y + h * 0.55, z, w], [x + dsin(b * 7) * 0.3, Y + h - w * 0.6, z + dcos(b * 5) * 0.3, w * 0.72]]; };
        const step = 360 / q.n, tall = q.h[1];
        for (let i = 0; i < q.n; i++) { const b = q.door + step * (i + 0.5), first = i === 0 || i === q.n - 1; if (q.gone && q.gone.includes(i)) continue; out.push({ chain: up(b, q.r, first ? tall : q.h[0] + (tall - q.h[0]) * u01(hash2(i, q.n, 91)) * 0.8, q.w) }); }
        const a = up(q.door - step / 2, q.r, tall, q.w)[2], b = up(q.door + step / 2, q.r, tall, q.w)[2], ex = (b[0] - a[0]) * 0.12, ez = (b[2] - a[2]) * 0.12;
        out.push({ chain: [[a[0] - ex, Y + tall + q.w * 0.35, a[2] - ez, q.w * 0.75], [b[0] + ex, Y + tall + q.w * 0.35, b[2] + ez, q.w * 0.75]] });
        // the altar in the middle
        out.push({ chain: [[X - 1.4, Y + 0.5, Z, 0.8], [X + 1.4, Y + 0.5, Z + 0.3, 0.8]] });
    }
    if (s.ledge) {
        const l = s.ledge, [ax, ay, az] = l.from, [bx, by, bz] = l.to, L = hypot(bx - ax, bz - az), cx = -(bz - az) / L, cz = (bx - ax) / L, r = l.thick / 2, n = Math.round(l.wide / (r * 1.2));
        for (let i = 0; i <= n; i++) { const o = (i / n - 0.5) * l.wide, q = 2 * i / n - 1, k = 1 - 0.8 * q * q; out.push({ chain: [[ax + cx * o, ay - r * 1.5, az + cz * o, r * 1.5], [ax + (bx - ax) * k * 0.55 + cx * o, ay + (by - ay) * k * 0.55 - r, az + (bz - az) * k * 0.55 + cz * o, r], [ax + (bx - ax) * k + cx * o, ay + (by - ay) * k - r * 0.36, az + (bz - az) * k + cz * o, r * 0.36]] }); }
    }
    return out;
}
// how far (x, y, z) is from the nearest solid's surface (negative inside it): balls [x, y, z, r] joined by round cones
export function solidDist(solids, x, y, z) {
    let best = 1e9;
    for (const s of solids) {
        const P = s.chain;
        for (let i = 0; i < P.length; i++) {
            const a = P[i], b = P[Math.min(i + 1, P.length - 1)], dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], L2 = dx * dx + dy * dy + dz * dz;
            const t = L2 > 0 ? clamp(((x - a[0]) * dx + (y - a[1]) * dy + (z - a[2]) * dz) / L2, 0, 1) : 0;
            const ex = a[0] + dx * t - x, ey = a[1] + dy * t - y, ez = a[2] + dz * t - z, d = Math.sqrt(ex * ex + ey * ey + ez * ez) - (a[3] + (b[3] - a[3]) * t);
            if (d < best) best = d;
        }
    }
    return best;
}

// ---------- the islands as the rest of the game knows them ----------
// Each strip is a place: the main one carries the island's own name and size, the others stand on it (host). They
// have the fields of a chain island (world/islands.js): id, name, x, z, R, rw, wind, n (900 on: never in the chain).
const made = new Map();
export const epicIsles = [];
function make(D) {
    const C = compile(D), [X, Z] = D.at, made3d = [...D.solids, ...bergSolids(D)], solids = made3d.map(s => ({ id: s.id, parts: partsOf(s) })), wind = { from: D.wind.from * RAD, spd: D.wind.spd };
    // an isle: D its data, C its ground and water, main its own place, places all of them
    // solids: each its parts, and a box round it (x0, y0, z0, x1, y1, z1)
    for (const s of solids) { const B = s.box = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]; for (const p of s.parts) for (const q of p.chain) for (let k = 0; k < 3; k++) { B[k] = Math.min(B[k], q[k] - q[3]); B[k + 3] = Math.max(B[k + 3], q[k] + q[3]); } }
    const isle = { D, C, key: D.key, X, Z, main: null, places: [], solids, made3d, needles: needlesOf(D) };   // (made3d: the data the solids are made from, the icebergs with them)
    if (C.under) isle.under = { D: C.under.D, C: C.under, key: D.key + "_under", X, Z, places: [], solids: [] };   // (a cave's floor: epicIsle knows it by that name)
    // (a cave's strips are places of the island too)
    const all = D.places.map((p, i) => [p, C.strips[i]]); if (C.under) C.under.D.places.forEach((p, i) => all.push([p, C.under.strips[i]]));
    all.forEach(([p, s], i) => {
        const pl = {
            epic: isle, sub: !p.main, hidden: !!p.hidden, n: D.n + i, id: epicPlaceId(D.key, p.main ? null : p.key), name: p.name, type: D.type, islets: [], seed: D.seed + i, hill: 0, top: p.main ? D.top : 0,
            x: X + (p.main ? 0 : p.x), z: Z + (p.main ? 0 : p.z), R: p.main ? D.R * 0.86 : p.R || 300, wind, wind0: wind,
            unmarked: !!p.unmarked, clue: D.clue || null, word: D.word || null,
            rw: { x: X + p.x, z: Z + p.z, dx: s.dx, dz: s.dz, len: p.len, hw: s.hw, elev: p.elev, slope: p.slope || 0, surf: p.surf, oneWay: p.oneWay || 0, id: epicStripId(D.key, p.key) },
        };
        isle.places.push(pl); if (!D.held) { made.set(pl.id, pl); made.set(pl.rw.id, pl); }
        if (p.main) isle.main = pl;
    });
    return isle;
}
for (const D of ISLES) if (!D.held) epicIsles.push(make(D));
// An island with `held` is not in this game yet: its data waits here. Tools that measure one ask for it (epicIsle knows it from then on).
const waiting = [];
export function heldIsles() { if (!waiting.length) waiting.push(...ISLES.filter(i => i.held).map(make)); return waiting; }
export const epicById = id => made.get(id) || null;
// how loud one of an island's `tones` is d metres off (0 to its `loud`)
export const toneAt = (q, d) => { const k = Math.max(0, 1 - d / q.hear); return q.loud * k * k; };
export const epicPlaces = () => epicIsles.flatMap(e => e.places);
export const epicIsle = key => epicIsles.find(e => e.key === key) || waiting.find(e => e.key === key) || [...epicIsles, ...waiting].find(e => e.under && e.under.key === key)?.under || null;
// the island whose ground reaches (x, z) of the home frame (m metres round it too), or null
export function epicAt(x, z, m = 0) { for (const e of epicIsles) if (abs(x - e.X) < e.D.R + m && abs(z - e.Z) < e.D.R + m) return e; return null; }
// the ground's height at (x, z) of the home frame for a place on an authored island
// (under a roof the ground is the cave's floor: whoever asks, for as long as the aircraft is in there: setRoof)
let within = null;
export const roofed = (e, x, y, z) => !!e.C.cave && e.C.cave.inBox(x, z) && y < e.C.over(x, z) - 6 && e.C.cave.hollow(x, y, z) < 4;
// the aircraft at (x, y, z) of the home frame: whether it is in a cave, from now on
export function setRoof(x, y, z) { const e = epicAt(x, z); return within = e && e.C.cave && roofed(e, x - e.X, y, z - e.Z) ? e : null; }
const inCave = (e, x, z) => within === e && e.C.cave.inBox(x, z);
export const epicH = (is, x, z) => { const e = is.epic; x -= e.X; z -= e.Z; return inCave(e, x, z) ? e.C.under.ground(x, z) : e.C.ground(x, z); };
// the fresh water's level there, or null
export const epicWater = (e, x, z) => { x -= e.X; z -= e.Z; return inCave(e, x, z) ? e.C.under.water(x, z) : e.C.water(x, z); };
// how far a point is from the nearest solid rock (m; negative inside it)
export function epicSolid(e, x, y, z) {
    let best = 1e9;
    x -= e.X; z -= e.Z;
    for (const s of e.solids) {
        // (looked at closely only within 30 m of its box)
        const B = s.box, dx = Math.max(B[0] - x, 0, x - B[3]), dy = Math.max(B[1] - y, 0, y - B[4]), dz = Math.max(B[2] - z, 0, z - B[5]), far = Math.max(dx, dy, dz);
        best = Math.min(best, far > 30 ? far : solidDist(s.parts, x, y, z));
    }
    // (a cave's walls: the rock is wherever the hollow is not, under the ground's own surface)
    if (e.C.cave && e.C.cave.inBox(x, z) && y < e.C.over(x, z) - 1) best = Math.min(best, -e.C.cave.hollow(x, y, z));
    if (e.needles) best = Math.min(best, needleDist(e.needles, x, y, z));
    return best;
}

// ---------- what grows, and what the ground is made of ----------
// How thick the forest stands at (x, z) from the island's middle, on ground h m up whose normal rises ny: 0 none to 1
// closed canopy. The scatter (world/epicgen.js) places trees by it, and the far ground is drawn as canopy by it.
// Where plants grow at all: woods.green [x, z, from, wide] (x, z: the way to the green side, of length 1; from: how many metres that way it
// begins, wide: over how many more), or everywhere.
export function greenAt(C, x, z) {
    const G = C.D.woods.green; return G ? smooth(G[2], G[2] + G[3], x * G[0] + z * G[1] + 350 * gnoise(x / 420, z / 420, C.D.seed + 611)) : 1;
}
// in one of the island's lines of sight (data: vistas), where no tree grows
export function inVista(D, x, z) {
    for (const [ax, az, bx, bz, w] of D.vistas || []) {
        const dx = bx - ax, dz = bz - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1);
        if (hypot(x - ax - dx * t, z - az - dz * t) < w) return true;
    }
    return false;
}
export function woodsAt(C, x, z, h, ny) {
    const W = C.D.woods, S = C.D.seed + 601;
    if (h < 1.4) return 0;
    if (C.cave && C.cave.inBox(x, z) && C.cave.hollow(x, h + 25, z) < 0) return 0;   // (at the foot of a well: the cave's own woods stand there)
    let d = smooth(W.slope[1], W.slope[0], ny) * smooth(W.line[1], W.line[0], h + 60 * gnoise(x / 300, z / 300, S)) * smooth(1.4, 4, h);
    if (W.green) d *= greenAt(C, x, z);
    if (d <= 0) return 0;
    // the rivers' banks are open
    for (const r of C.rivers) { const B = r.P.box; if (x < B[0] - 90 || x > B[2] + 90 || z < B[1] - 90 || z > B[3] + 90) continue; const q = C.riverAt(r, x, z); d *= smooth(q.w + 5, q.w + 24, q.d); }
    // glades (a fourth number: how thick the clumps of trees left standing in one are)
    d *= smooth(-0.46, -0.2, gnoise(x / 210, z / 210, S + 1) + 0.35 * gnoise(x / 70, z / 70, S + 2));
    for (const g of W.glades) { let q = hypot(x - g[0], z - g[1]) / g[2]; if (q > 2) continue; if (C.D.look) q -= 0.75 * smooth(0.6, 1, q) * clamp(0.12 + gnoise(x / 118, z / 118, S + 6) + 0.45 * gnoise(x / 43, z / 43, S + 7), 0, 0.8); if (q < 1.25) d *= Math.max(smooth(0.85, 1.25, q), g[3] ? g[3] * smooth(0.2, 0.34, gnoise(x / 88, z / 88, S + 3)) : 0); }
    // under a cave's roof trees stand only where light comes down: [x, z, r]
    if (W.lit) { let k = 0; for (const g of W.lit) k = Math.max(k, smooth(1.15, 0.75, hypot(x - g[0], z - g[1]) / g[2] + 0.3 * gnoise(x / 37, z / 37, S + 8))); d *= k; }
    if (d <= 0 || onStrip(C, x, z) || inVista(C.D, x, z)) return 0;
    if (!C.D.look) return d;
    // an island drawn from its land map: no tree on a rock face or on loose stones, and some hills are open grass (world/land.js); the flats keep their forest
    const l = C.land.at(x, z, LO), hill = gnoise(x / L_OPEN, z / L_OPEN, S + 4) + 0.4 * gnoise(x / 260, z / 260, S + 5) + 0.5 * (l.dry - 0.5);
    return d * (C.D.fire ? smooth(0.45, 0.12, l.stone) : 1) * smooth(0.42, 0.24, l.rock) * smooth(0.45, 0.2, l.scree) * (1 - C.land.open * smooth(0.985, 0.94, ny) * smooth(-0.12, 0.1, hill));
}
const L_OPEN = 940, LO = {};
// on a strip's cleared ground: the runway, its sides and ends and its apron
export function onStrip(C, x, z) {
    for (const p of C.strips) { const px = x - p.x, pz = z - p.z, a = abs(px * p.dx + pz * p.dz) - p.len / 2, c = px * p.dz - pz * p.dx; if (a < 60 && c > -(p.hw + 34) && c < p.hw + 92) return true; }
    return false;
}
// may something `top` m high stand at (x, z) without reaching into a strip's way in or out?
// the air kept open along the island's canyons (`tunnel`: [half its width, how high over the floor it starts], along the middle of every `cut`):
// whether a plant at (x, z) on ground h, `high` m high, keeps its crown (never wider to a side than 1.2 of its height) out of it
export function clearOfLanes(C, x, z, h, high) {
    const T = C.D.tunnel; if (!T) return true;
    const L = C.lanes || (C.lanes = C.D.relief.filter(o => o.op === "cut").map(o => smoothPath(o.path))), m = T[0] + 1.2 * high, pt = {};
    for (const P of L) {
        const B = P.box; if (x < B[0] - m || x > B[2] + m || z < B[1] - m || z > B[3] + m) continue;
        pathAt(P, x, z, pt); if (pt.d < m && h + high > Math.max(0, Math.min(pt.level, h)) + T[1]) return false;
    }
    return true;
}
export function clearOfStrips(C, x, z, top) {
    for (const p of C.strips) {
        const px = x - p.x, pz = z - p.z, a = px * p.dx + pz * p.dz, c = abs(px * p.dz - pz * p.dx), d = abs(a) - p.len / 2;
        if (!p.unmarked && d > 0 && d < 1500 && c < p.hw + 26 + d * 0.12 && !(p.oneWay && (a < 0 ? -1 : 1) === p.oneWay) && top > p.elev + d * 0.05 - 1) return false;
    }
    return true;
}
