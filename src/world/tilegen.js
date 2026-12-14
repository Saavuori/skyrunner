// ---------- one streamed terrain tile ----------
// docs/ARCHITECTURE.md ("Streamed terrain"). Makes the arrays of one cube-sphere tile's mesh: N × N cells on the
// height lattice (world/height.js), with a skirt hanging from its edges, the slope at each vertex, a colour from the
// height, slope and latitude, and the props standing on it. Pure and deterministic (dmath only, no three.js, no DOM):
// world/tileworker.js runs it in Web Workers and world/stream.js runs it itself when there are none. Each vertex is
// kept as its direction from the tile's centre (p − c, on the unit sphere) and its height, so a tile does not depend
// on the flat frame it is drawn in: world/stream.js projects it into the current frame on the GPU.
//   buildTile(tile, N, { props }) → { c, tx, ty, size, minH, maxH, empty, ms, pos, h, grad, col, props }
//     pos    Float32Array (V × 3): p − c of each vertex; h: Float32Array (V): height (m)
//     grad   Float32Array (V × 2): the slope (dh/dm) along tx and ty, the tile's directions of growing x and y
//     col    Uint8Array (V × 4): sRGB colour
//     props  { n, at: Float32Array (n × 3, p − c), y: Float32Array (heights), s: scales, yaw, kind: Uint8Array }
//   V = (N + 1)² grid vertices, then 4 × (N + 1) skirt vertices (edges y = 0, x = N, y = N, x = 0)
import { COLOURS, PROPS, TILES } from "../data/terrain.js";
import { RADIUS, tileToUnit } from "./planet.js";
import { LATTICE, heightXYZ } from "./height.js";
import { clamp, hash3, smooth } from "./dmath.js";
import { evaporation, latOf, zonalRain, zonalTemperature } from "./climate.js";

// the triangles of an N-cell tile, the same for every tile of that size (two to a cell, split from (0, 0) to (1, 1),
// as world/height.js's surfaceAt splits them), and its skirt
export function tileIndex(N) {
    const W = N + 1, G = W * W, idx = [];
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = j * W + i, b = a + 1, c = a + W + 1, d = a + W; idx.push(a, b, c, a, c, d); }
    const edge = (e, k) => e === 0 ? k : e === 1 ? k * W + N : e === 2 ? N * W + k : k * W;
    for (let e = 0; e < 4; e++) for (let k = 0; k < N; k++) {
        const g0 = edge(e, k), g1 = edge(e, k + 1), s0 = G + e * W + k, s1 = s0 + 1;
        idx.push(g0, s0, g1, g1, s0, s1);
    }
    return idx;
}
export const tileVertices = N => (N + 1) * (N + 1) + 4 * (N + 1);

// sRGB 0..255 of a #rrggbb
const rgb = s => [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16));
const C = Object.fromEntries(Object.entries(COLOURS).filter(([, v]) => typeof v === "string").map(([k, v]) => [k, rgb(v)]));
const mixc = (o, a, b, t) => { o[0] = a[0] + (b[0] - a[0]) * t; o[1] = a[1] + (b[1] - a[1]) * t; o[2] = a[2] + (b[2] - a[2]) * t; return o; };
const T1 = [0, 0, 0], T2 = [0, 0, 0];
// the ground's colour at height h, slope s (dh/dm), temperature T (°C) and dryness `wet` (rain over evaporation)
export function groundColour(h, s, T, wet, out) {
    const K = COLOURS;
    if (h < 0) return mixc(out, C.shallows, C.seabed, smooth(0, 18, -h));
    // open ground: dry to green to forest with the rain and warmth; cold to tundra to snow
    mixc(T1, C.dry, C.grass, smooth(K.arid * 0.6, K.arid * 1.4, wet));
    mixc(T1, T1, C.forest, smooth(1.1, 2.2, wet) * smooth(4, 16, T) * 0.8);
    mixc(T1, T1, C.tundra, smooth(K.tundraBelow + 4, K.tundraBelow, T));
    mixc(T1, T1, C.rock, smooth(K.rocky, K.steep, s));
    mixc(T1, T1, C.snow, smooth(K.snowBelow + 3, K.snowBelow - 2, T) * (1 - smooth(K.steep, K.steep * 1.6, s) * 0.6));
    return mixc(out, C.sand, T1, smooth(K.beach * 0.5, K.beach * 1.5, h));
}
// a prop's chance at a spot: trees where it is warm and wet enough, rocks on steeper or colder ground
function propChance(kind, h, s, T, wet) {
    if (kind === 0) return smooth(PROPS.kinds.tree.warm, PROPS.kinds.tree.warm + 10, T) * smooth(PROPS.kinds.tree.wet, PROPS.kinds.tree.wet + 1, wet) * (1 - smooth(0.25, 0.5, s)) * smooth(PROPS.above, PROPS.above + 6, h);
    return 0.08 + 0.5 * smooth(0.2, 0.5, s) + 0.3 * smooth(4, -4, T);
}
const u01 = (a, b, c, d) => hash3(a, b, c, d) / 4294967296, sq = v => v * v;

export function buildTile(t, N, { props = 0 } = {}) {
    const t0 = performance.now(), R = RADIUS;
    const k = 31 - Math.clz32(N), step = 1 << (LATTICE - t.level - k), X0 = t.x * N * step, Y0 = t.y * N * step;
    const c = tileToUnit(t), W = N + 1, B = N + 3, G = W * W, V = G + 4 * W;
    // heights and directions on the grid with a border of one cell (for the slopes at the edges)
    const P = new Float64Array(B * B * 3), H = new Float64Array(B * B);
    for (let j = -1; j <= N + 1; j++) for (let i = -1; i <= N + 1; i++) {
        const p = tileToUnit({ face: t.face, level: LATTICE, x: X0 + i * step, y: Y0 + j * step }, 0, 0), o = (j + 1) * B + i + 1;
        P[o * 3] = p[0]; P[o * 3 + 1] = p[1]; P[o * 3 + 2] = p[2];
        H[o] = heightXYZ(p[0], p[1], p[2]);
    }
    // the tile's directions of growing x and y at its centre, square to each other and to c
    const at = (i, j, a) => P[((j + 1) * B + i + 1) * 3 + a];
    const tx = [0, 1, 2].map(a => at(N, N >> 1, a) - at(0, N >> 1, a)), dot = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
    const unit = v => { const l = Math.sqrt(dot(v, v)); v[0] /= l; v[1] /= l; v[2] /= l; return v; };
    { const d = dot(tx, c); for (let a = 0; a < 3; a++) tx[a] -= d * c[a]; unit(tx); }
    const ty = unit([c[1] * tx[2] - c[2] * tx[1], c[2] * tx[0] - c[0] * tx[2], c[0] * tx[1] - c[1] * tx[0]]);
    let minH = Infinity, maxH = -Infinity;
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) { const v = H[(j + 1) * B + i + 1]; if (v < minH) minH = v; if (v > maxH) maxH = v; }
    const size = R * Math.sqrt(sq(at(N, 0, 0) - at(0, N, 0)) + sq(at(N, 0, 1) - at(0, N, 1)) + sq(at(N, 0, 2) - at(0, N, 2))) / Math.SQRT2;
    const out = { c, tx, ty, size, minH, maxH, empty: maxH < TILES.sea, ms: 0 };
    if (out.empty) { out.ms = performance.now() - t0; return out; }

    const pos = new Float32Array(V * 3), h = new Float32Array(V), grad = new Float32Array(V * 2), col = new Uint8Array(V * 4), rgbT = [0, 0, 0];
    const lat0 = latOf(c[0], c[1], c[2]), cell = size / N;
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
        const o = (j + 1) * B + i + 1, v = j * W + i;
        for (let a = 0; a < 3; a++) pos[v * 3 + a] = P[o * 3 + a] - c[a];
        h[v] = H[o];
        // central differences along the lattice, in metres between the points either side
        const dl = (o1, o2) => R * Math.sqrt(sq(P[o1 * 3] - P[o2 * 3]) + sq(P[o1 * 3 + 1] - P[o2 * 3 + 1]) + sq(P[o1 * 3 + 2] - P[o2 * 3 + 2]));
        const gx = (H[o + 1] - H[o - 1]) / dl(o + 1, o - 1), gy = (H[o + B] - H[o - B]) / dl(o + B, o - B);
        grad[v * 2] = gx; grad[v * 2 + 1] = gy;
        const lat = i === 0 && j === 0 ? lat0 : latOf(P[o * 3], P[o * 3 + 1], P[o * 3 + 2]);
        const T = zonalTemperature(lat) - COLOURS.lapse * (H[o] > 0 ? H[o] : 0) / 1000, wet = zonalRain(lat) / evaporation(T);
        groundColour(H[o], Math.sqrt(gx * gx + gy * gy), T, wet, rgbT);
        col[v * 4] = rgbT[0]; col[v * 4 + 1] = rgbT[1]; col[v * 4 + 2] = rgbT[2]; col[v * 4 + 3] = 255;
    }
    // the skirt: each edge vertex again, hanging down
    const drop = TILES.skirt.base + TILES.skirt.perCell * cell;
    const edge = (e, q) => e === 0 ? q : e === 1 ? q * W + N : e === 2 ? N * W + q : q * W;
    for (let e = 0; e < 4; e++) for (let q = 0; q <= N; q++) {
        const g = edge(e, q), s = G + e * W + q;
        pos[s * 3] = pos[g * 3]; pos[s * 3 + 1] = pos[g * 3 + 1]; pos[s * 3 + 2] = pos[g * 3 + 2];
        h[s] = h[g] - drop; grad[s * 2] = grad[g * 2]; grad[s * 2 + 1] = grad[g * 2 + 1];
        for (let a = 0; a < 4; a++) col[s * 4 + a] = col[g * 4 + a];
    }
    Object.assign(out, { pos, h, grad, col, props: null });

    // props, on the finer tiles: spots from the tile's own hash, standing on the drawn surface
    if (props > 0 && t.level >= PROPS.level) {
        const n = Math.round(PROPS.tries * props * size * size / 1e6), A = [], Y = [], Sc = [], Yaw = [], Kd = [], seed = (t.face * 64 + t.level) >>> 0;
        for (let m = 0; m < n; m++) {
            const fx = u01(t.x, t.y, m * 4, seed), fy = u01(t.x, t.y, m * 4 + 1, seed), r = u01(t.x, t.y, m * 4 + 2, seed), r2 = u01(t.x, t.y, m * 4 + 3, seed);
            const gi = clamp(Math.floor(fx * N), 0, N - 1), gj = clamp(Math.floor(fy * N), 0, N - 1), ax = fx * N - gi, ay = fy * N - gj;
            const v00 = gj * W + gi, h00 = h[v00], h10 = h[v00 + 1], h11 = h[v00 + W + 1], h01 = h[v00 + W];
            const y = ax >= ay ? h00 + (h10 - h00) * ax + (h11 - h10) * ay : h00 + (h11 - h01) * ax + (h01 - h00) * ay;
            if (y < PROPS.above) continue;
            const gx = grad[v00 * 2], gy = grad[v00 * 2 + 1], s = Math.sqrt(gx * gx + gy * gy);
            if (s > PROPS.slope) continue;
            // the spot's direction: between the cell's corners, as the surface is drawn
            const o = (gj + 1) * B + gi + 1, p = [0, 1, 2].map(a => P[o * 3 + a] + (P[(o + 1) * 3 + a] - P[o * 3 + a]) * ax + (P[(o + B) * 3 + a] - P[o * 3 + a]) * ay);
            const lat = latOf(p[0], p[1], p[2]), T = zonalTemperature(lat) - COLOURS.lapse * y / 1000, wet = zonalRain(lat) / evaporation(T);
            const kind = r < 0.85 ? 0 : 1, K = kind ? PROPS.kinds.rock : PROPS.kinds.tree;
            if (r2 > propChance(kind, y, s, T, wet)) continue;
            const sc = K.size[0] + (K.size[1] - K.size[0]) * u01(t.x, t.y, m * 4 + 3, seed ^ 0x51);
            A.push(p[0] - c[0], p[1] - c[1], p[2] - c[2]); Y.push(y); Sc.push(sc); Yaw.push(r2 * 6.2831853); Kd.push(kind);
        }
        out.props = { n: Y.length, at: Float32Array.from(A), y: Float32Array.from(Y), s: Float32Array.from(Sc), yaw: Float32Array.from(Yaw), kind: Uint8Array.from(Kd) };
    }
    out.ms = performance.now() - t0;
    return out;
}
// the arrays a tile's result hands over (to transfer from a worker without copying)
export const tileBuffers = r => r.empty ? [] : [r.pos.buffer, r.h.buffer, r.grad.buffer, r.col.buffer, ...(r.props ? [r.props.at.buffer, r.props.y.buffer, r.props.s.buffer, r.props.yaw.buffer, r.props.kind.buffer] : [])];
