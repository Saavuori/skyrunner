import { TAU, datan2, dcos, dsin, hypot, legacyNoise as noise, smooth } from "./dmath.js";
import { landH } from "./islands.js";
import { homeFrame } from "./planet.js";
import { atHome } from "./origin.js";
import { SHELF } from "../data/shallows.js";

// ---------- the wading shelf off the home beaches ----------
// The home islands' own heights fall to the sea floor within a few metres of the shore, while the lagoon is drawn pale for
// a hundred. This is the depth that picture stands for: nothing of the world's heights changes (groundAt is as it was), but
// the wheels and the airframe stand on this shelf, a wreck sinks to it, and render/sea.js draws its pale sand from the same
// rule. Round each island the outermost shore is measured along bearings: a polygon, with at each corner whether a beach
// is there (not under a cliff, not in cold seas) and how wide the shelf is off it. The depth at a point off the shore is
// the least any stretch of that polygon gives at its distance: evenly from the shore to SHELF.end at the shelf's width,
// deeper than any aeroplane stands in, and only then falling away. Because it goes by true distance to the shore, the bed
// has no wall anywhere and follows the coast's own shape. Deterministic (dmath, landH), and a bearing's numbers are the
// same whenever it is first looked at.
const N = SHELF.bearings;
const rings = new Map();   // an island (by id, and "id:pool" for an atoll's lagoon) → its ring
function make(id, is, cx, cz, out, reach) {
    const p = homeFrame.toUnit(cx, cz), lat = Math.abs(p[1]);
    return { id, is, cx, cz, out, reach, warm: 1 - smooth(SHELF.warm[0], SHELF.warm[1], lat), shore: new Float32Array(N), beach: new Float32Array(N), seen: new Uint8Array(N), W: new Float32Array(N), X: new Float64Array(N), Z: new Float64Array(N), left: N, next: 0, whole: false, max: 0 };
}
// an island's rings (an atoll has two: its coast, and the shore of the lagoon inside it)
export function ringsOf(is) {
    let r = rings.get(is.id);
    if (!r) {
        r = [make(is.id, is, is.x, is.z, 1, is.R * 1.4)];
        if (is.lagoon) r.push(make(is.id + ":pool", is, is.lagoon.x, is.lagoon.z, -1, is.lagoon.R * 1.4));
        rings.set(is.id, r);
    }
    return r;
}
// the shore along bearing i: going out from the island's middle, the last dry point (for a lagoon inside, the first dry one)
function measure(g, i) {
    if (g.seen[i]) return;
    g.seen[i] = 1; g.left--;
    const a = i / N * TAU, ux = dcos(a), uz = dsin(a), h = r => landH(g.is, g.cx + ux * r, g.cz + uz * r);
    let r = -1, wet = g.out > 0 ? g.reach : 0;
    if (g.out > 0) { for (let s = g.reach - 6; s > 0; s -= 6) { if (h(s) >= 0) { r = s; break; } wet = s; } }
    else { for (let s = 3; s < g.reach; s += 4) { if (h(s) >= 0) { r = s; break; } wet = s; } }
    if (r < 0) { g.shore[i] = 0; g.beach[i] = 0; return; }
    let lo = r, hi = wet;   // lo dry, hi wet
    for (let k = 0; k < 10; k++) { const m = (lo + hi) / 2; if (h(m) >= 0) lo = m; else hi = m; }
    g.shore[i] = lo;
    // how far inland until the ground stands as high as a beach does
    let d = 0; const B = SHELF.beach;
    while (d < B.from[1] && h(lo - g.out * d) < B.to) d += 0.5;
    g.beach[i] = smooth(B.from[0], B.from[1], d) * g.warm;
}
// the whole ring, up to `most` more bearings of it: then its corners and their widths (the beach's, smoothed along the
// coast and wandering with a slow noise; at least SHELF.least). Returns what is left of `most`
function build(g, most = Infinity) {
    while (g.left && most > 0) { if (!g.seen[g.next]) { measure(g, g.next); most--; } g.next++; }
    if (g.left || g.whole) return most;
    for (let i = 0; i < N; i++) {
        let w = 0, sum = 0;
        for (let k = -3; k <= 3; k++) { const q = 4 - Math.abs(k); w += g.beach[(i + k + N) % N] * q; sum += q; }
        const a = i / N * TAU, r = g.shore[i], x = g.cx + dcos(a) * r, z = g.cz + dsin(a) * r;
        const v = smooth(0.2, 0.8, noise(x / SHELF.vary + 3.1, z / SHELF.vary - 1.7));
        g.X[i] = x; g.Z[i] = z; g.W[i] = r > 0 ? Math.max(SHELF.least, w / sum * (SHELF.wide[0] + (SHELF.wide[1] - SHELF.wide[0]) * v)) : 0;
        if (r > g.max) g.max = r;
    }
    g.whole = true;
    return most;
}
// the depth d metres off a stretch of shore whose shelf is w wide
export const shelfProfile = (d, w) => SHELF.inside + (d <= w ? (SHELF.end - SHELF.inside) * d / w : SHELF.end - SHELF.inside + (d - w) * SHELF.drop);
// the depth one ring gives at (x, z) of the home frame (Infinity: out of its reach), and in `wide` the width of the stretch
// of shore that gave it
export let wide = 0;
function depthOf(g, x, z) {
    const far = g.max + SHELF.far;
    if (x > g.cx + far || x < g.cx - far || z > g.cz + far || z < g.cz - far) return Infinity;
    let best = Infinity, w = 0;
    for (let i = 0; i < N; i++) {
        const j = i + 1 < N ? i + 1 : 0;
        if (!(g.W[i] > 0) || !(g.W[j] > 0)) continue;
        const ax = g.X[i], az = g.Z[i], ex = g.X[j] - ax, ez = g.Z[j] - az, px = x - ax, pz = z - az, l = ex * ex + ez * ez;
        let t = l > 0 ? (px * ex + pz * ez) / l : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
        const qx = px - ex * t, qz = pz - ez * t, d = Math.sqrt(qx * qx + qz * qz), width = g.W[i] + (g.W[j] - g.W[i]) * t;
        // (the same to either side of the shore: on the land's side the ground stands above it anyway, and in an inlet it
        // is the shore's own shallows)
        const v = shelfProfile(d, width);
        if (v < best) { best = v; w = width; }
    }
    wide = w;
    return best;
}
// islands: the home islands near (world/jobs.js `land`). The shelf's depth at (x, z) (m), or Infinity
export function shelfDepth(islands, x, z) {
    let best = Infinity;
    if (!atHome()) return best;
    for (const is of islands) {
        if (is.gen || is.epic || !is.R) continue;
        const dx = x - is.x, dz = z - is.z, far = is.R * 1.4 + SHELF.far;
        if (dx > far || dx < -far || dz > far || dz < -far) continue;
        for (const g of ringsOf(is)) { if (!g.whole) build(g); const d = depthOf(g, x, z); if (d < best) best = d; }
    }
    return best;
}
// the bottom under the sea at (x, z), where groundAt says g: the shelf's, where that stands higher
export function shelfBottom(islands, x, z, g) {
    if (g >= 0) return g;
    const d = shelfDepth(islands, x, z);
    return -d > g ? -d : g;
}
// for the picture (render/shelf.js): measures up to `most` more bearings of the rings not yet whole, nearest to (x, z)
// first; returns the whole ones, nearest first
export function measureRings(islands, x, z, most) {
    const all = [];
    for (const is of islands) if (!is.gen && !is.epic && is.R) all.push(...ringsOf(is));
    all.sort((a, b) => hypot(a.cx - x, a.cz - z) - hypot(b.cx - x, b.cz - z));
    for (const g of all) if (!g.whole && most > 0) most = build(g, most);
    return all.filter(g => g.whole);
}
