// ---------- a cave under an authored island ----------
// A height is one value a place, so a hall under an unbroken table needs a ground of its own: an island with a `cave` (src/data/epic.js)
// is two grounds one over the other, `C` (the island as seen from the air) and `C.under` (the cave's floor, with its own rivers, strips and
// woods), and between them the rock with the hollow in it. The hollow is a field: hollow(x, y, z) is how far a point is from the cave's
// walls, negative inside. It has no floor: the walls go on down through it. The VR build makes the walls' mesh from the same field, and
// its collision from that mesh. Pure and deterministic, as world/epic.js.
//   hall     path [x, z, ceiling, half width]: walls upright for the lowest 0.42 of the height, an arch over them
//   wells    shafts up to the sky round (x, z): half axes `long` (towards the bearing `turn`) and `wide` at the rim, `bell` wider at
//            the foot, from `foot` m up (below it the shape stays)
//   stones   hanging from the ceiling: [x, z, how long, radius at the root]
//   floor    path [x, z, height, -]: the floor's middle; heaps: [x, z, height, radius] of fallen roof
import { PI, dcos, dpow, dsin, gnoise, hypot, smooth } from "./dmath.js";
import { pathMean, smoothPath } from "./epic.js";

const RAD = PI / 180, K_WELL = 22, K_STONE = 7;
const smin = (a, b, k) => { const h = Math.max(k - (a < b ? b - a : a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };

export function makeCave(D) {
    const Q = D.cave, S = D.seed + 1301, hall = smoothPath(Q.hall), pt = {};
    const wells = Q.wells.map(w => ({ ...w, ux: dsin(w.turn * RAD), uz: -dcos(w.turn * RAD), far: Math.max(w.long, w.wide) * (1 + w.bell) + 60 }));
    let x0 = hall.box[0], z0 = hall.box[1], x1 = hall.box[2], z1 = hall.box[3], most = 0;
    for (const p of Q.hall) most = Math.max(most, p[3]);
    x0 -= most + 40; z0 -= most + 40; x1 += most + 40; z1 += most + 40;
    for (const w of wells) { x0 = Math.min(x0, w.x - w.far); x1 = Math.max(x1, w.x + w.far); z0 = Math.min(z0, w.z - w.far); z1 = Math.max(z1, w.z + w.far); }
    const stones = Q.stones.map(s => { pathMean(hall, s[0], s[1], pt); const top = pt.level * dpow(Math.max(0, 1 - dpow(Math.min(1, pt.d / pt.w), 2.4)), 1 / 2.4) * 0.58 + pt.level * 0.42; return { x: s[0], z: s[1], top: top + 14, len: s[2] + 14, r: s[3] }; });
    const C = { box: [x0, z0, x1, z1], wells, stones, hall, inBox: (x, z, m = 0) => x > x0 - m && x < x1 + m && z > z0 - m && z < z1 + m };
    // the hall's arch and the wells, smooth, without the rock's roughness
    function shape(x, y, z) {
        pathMean(hall, x, z, pt);
        const y0 = pt.level * 0.42, up = pt.level - y0, q = pt.d / pt.w, m = Math.min(pt.w, up), L = pt.w + (m - pt.w) * smooth(y0, pt.level, y);
        const e = y <= y0 ? q : dpow(dpow(q, 2.4) + dpow((y - y0) / up, 2.4), 1 / 2.4);
        let d = (e - 1) * L;
        for (const w of wells) {
            const dx = x - w.x, dz = z - w.z; if (dx * dx + dz * dz > w.far * w.far * 4) continue;
            const k = 1 + w.bell * smooth(w.rim, w.foot, y) + 0.07 * smooth(w.rim - 26, w.rim + 12, y), a = (dx * w.ux + dz * w.uz) / (w.long * k), b = (dx * w.uz - dz * w.ux) / (w.wide * k);
            d = smin(d, (hypot(a, b) - 1) * Math.min(w.long, w.wide) * k, K_WELL);
        }
        return d;
    }
    // the rock's own unevenness: great bays, level beds that each stand out to a ledge at their top, small stuff
    const beds = (x, y, z) => { const t = y / 21 + 1.2 * gnoise(x / 190, z / 190, S + 5), f = t - Math.floor(t); return (6.5 + 5 * gnoise(x / 47, z / 47, S + 6)) * (smooth(0, 0.82, f) - smooth(0.84, 1, f) - 0.45); };
    const rough = (x, y, z) => 7.5 * gnoise(x / 58 + y / 97, z / 58 - y / 83, S) + 4.2 * gnoise((x - z) / 170, y / 13.5, S + 1) + 3.2 * gnoise((x + y) / 21, (z - y) / 21, S + 2) + beds(x, y, z);
    C.hollow = (x, y, z) => {
        let d = shape(x, y, z); if (d > 60 || d < -60) return d;
        d += rough(x, y, z);
        for (const s of stones) {
            const dx = x - s.x, dz = z - s.z; if (dx * dx + dz * dz > 6400 || y < s.top - s.len - 40) continue;
            const t = Math.min(1, Math.max(0, (s.top - y) / s.len)), r = s.r * (1 - 0.86 * dpow(t, 0.8)), ey = Math.max(0, s.top - s.len - y), e = hypot(hypot(dx, dz), ey) - r - 1.6 * gnoise(x / 9 + y / 14, z / 9, S + 3);
            d = -smin(-d, e, K_STONE);
        }
        return d;
    };
    // how far (x, z) is from the cave's walls at its foot
    C.plan = (x, z) => C.hollow(x, 14, z);
    // whether the cave comes out into the open at (x, z), where the island's own ground is h m up: that ground is not there
    C.open = (x, z, h) => C.inBox(x, z) && C.hollow(x, h - 4, z) < 5;
    // whether the hollow goes through a cell of drawn ground: (x, z) its corner, s its side, a b c d the heights at x z, x+s z, x z+s and
    // x+s z+s. Such a cell is left out where the cave's own rock is drawn, which has its rim (epicgen.js buildTile)
    C.pierced = (x, z, s, a, b, c, d) => {
        if (!C.inBox(x, z) && !C.inBox(x + s, z + s)) return false;
        const way = (x0, y0, z0, x1, y1, z1) => { const n = Math.max(1, Math.ceil(Math.abs(y1 - y0) / 9)); for (let i = 0; i <= n; i++) { const t = i / n; if (C.hollow(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, z0 + (z1 - z0) * t) < 1.5) return true; } return false; };
        const e = x + s, f = z + s; return way(x, a, z, e, b, z) || way(x, c, f, e, d, f) || way(x, a, z, x, c, f) || way(e, b, z, e, d, f) || way(x, a, z, e, d, f) || way(e, b, z, x, c, f);
    };
    return C;
}

// The floor (the first of the cave's own relief): the path's height, rubble rising to the walls, the heaps under the wells; beyond the
// walls it drops away
export function caveFloor(o, isl) {
    const C = isl.hollows, P = smoothPath(o.path), pt = {}, S = isl.seed + 1327;
    return (h, c) => {
        if (!C.inBox(c.x, c.z)) return h;
        const d = C.plan(c.x, c.z); if (d > 30) return h;
        pathMean(P, c.x, c.z, pt);
        let v = pt.level + 1.1 * gnoise(c.x / 34, c.z / 34, S) + 0.5 * gnoise(c.x / 11, c.z / 11, S + 1);
        const near = smooth(-34, 4, d); v += near * near * (11 + 9 * gnoise(c.x / 41, c.z / 41, S + 2)) * smooth(-6, 2, pt.level);
        for (const p of o.heaps) { const q = hypot(c.x - p[0], c.z - p[1]) / p[3]; if (q < 1.3) v += p[2] * smooth(1, 0, q + 0.22 * gnoise(c.x / 46, c.z / 46, S + 3)); }
        return v - Math.max(0, d - 5) * 4;
    };
}
