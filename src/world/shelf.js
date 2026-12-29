import { TAU, datan2, dcos, dsin, hypot, legacyNoise as noise, smooth } from "./dmath.js";
import { landH } from "./islands.js";
import { homeFrame } from "./planet.js";
import { atHome } from "./origin.js";
import { SHELF } from "../data/shallows.js";

// ---------- the wading shelf off the home beaches ----------
// The home islands' own heights fall to the sea floor within a few metres of the shore, while the lagoon is drawn pale for
// a hundred. This is the depth that picture stands for: nothing of the world's heights changes (groundAt is as it was), but
// the wheels and the airframe stand on this shelf, a wreck sinks to it, and render/sea.js draws its pale sand from the same
// tables. It is measured along bearings round each island: where the outermost shore is, whether a beach is there (not under
// a cliff, not in cold seas), and how wide the shelf is off it. The depth grows evenly from the shore to SHELF.end at the
// shelf's outer edge, deeper than any aeroplane stands in, and only then falls away. Deterministic (dmath, landH), and a
// bearing's numbers are the same whenever it is first looked at.
const N = SHELF.bearings;
const rings = new Map();   // an island (by id, and "id:pool" for an atoll's lagoon) → its ring
function make(id, is, cx, cz, out, reach) {
    const p = homeFrame.toUnit(cx, cz), lat = Math.abs(p[1]);
    return { id, is, cx, cz, out, reach, warm: 1 - smooth(SHELF.warm[0], SHELF.warm[1], lat), shore: new Float32Array(N), beach: new Float32Array(N), R: new Float32Array(N), W: new Float32Array(N), seen: new Uint8Array(N), done: new Uint8Array(N), left: N, max: 0 };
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
    g.seen[i] = 1;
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
// the numbers of bearing i: the shore's distance from the middle, and the shelf's width off it (smoothed along the coast)
function bearing(g, i) {
    if (g.done[i]) return;
    let w = 0, sum = 0;
    for (let k = -3; k <= 3; k++) { const j = (i + k + N) % N; measure(g, j); const q = 4 - Math.abs(k); w += g.beach[j] * q; sum += q; }
    const a = i / N * TAU, r = g.shore[i], x = g.cx + dcos(a) * r, z = g.cz + dsin(a) * r;
    const v = smooth(0.2, 0.8, noise(x / SHELF.vary + 3.1, z / SHELF.vary - 1.7));
    g.R[i] = r; g.W[i] = r > 0 ? w / sum * (SHELF.wide[0] + (SHELF.wide[1] - SHELF.wide[0]) * v) : 0;
    if (r > g.max) g.max = r;
    g.done[i] = 1; g.left--;
}
// the depth the shelf gives at (x, z) of the home frame from one ring (Infinity: none)
function depthOf(g, x, z) {
    const dx = x - g.cx, dz = z - g.cz, r = hypot(dx, dz);
    if (r > g.reach + SHELF.wide[1]) return Infinity;
    let a = datan2(dz, dx) / TAU; if (a < 0) a += 1;
    const f = a * N, i = Math.floor(f) % N, j = (i + 1) % N, k = f - Math.floor(f);
    bearing(g, i); bearing(g, j);
    const R = g.R[i] + (g.R[j] - g.R[i]) * k, W = g.W[i] + (g.W[j] - g.W[i]) * k;
    if (!(W > 0.5) || !(R > 0)) return Infinity;
    const s = (r - R) * g.out;
    if (s <= 0) return s > -60 ? SHELF.inside : Infinity;
    return SHELF.inside + (s <= W ? (SHELF.end - SHELF.inside) * s / W : SHELF.end - SHELF.inside + (s - W) * SHELF.drop);
}
// islands: the home islands near (world/jobs.js `land`). The shelf's depth at (x, z) (m), or Infinity
export function shelfDepth(islands, x, z) {
    let best = Infinity;
    if (!atHome()) return best;
    for (const is of islands) {
        if (is.gen || is.epic || !is.R) continue;
        const dx = x - is.x, dz = z - is.z, far = is.R * 1.4 + SHELF.wide[1] + 20;
        if (dx > far || dx < -far || dz > far || dz < -far) continue;
        for (const g of ringsOf(is)) { const d = depthOf(g, x, z); if (d < best) best = d; }
    }
    return best;
}
// the bottom under the sea at (x, z), where groundAt says g: the shelf's, where that stands higher
export function shelfBottom(islands, x, z, g) {
    if (g >= 0) return g;
    const d = shelfDepth(islands, x, z);
    return -d > g ? -d : g;
}
// for the picture (render/sea.js): measures up to `most` bearings of the rings not yet whole, nearest to (x, z) first; returns
// the rings that are whole
export function measureRings(islands, x, z, most) {
    const all = [];
    for (const is of islands) if (!is.gen && !is.epic && is.R) all.push(...ringsOf(is));
    all.sort((a, b) => hypot(a.cx - x, a.cz - z) - hypot(b.cx - x, b.cz - z));
    for (const g of all) for (let i = 0; i < N && g.left && most > 0; i++) if (!g.done[i]) { bearing(g, i); most--; }
    return all.filter(g => !g.left);
}
