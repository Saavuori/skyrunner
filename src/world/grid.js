// ---------- a grid over the whole planet: the cube-sphere tiles of one level as cells ----------
// The planet-wide passes (world/geo.js's coarse heights and coasts, world/climate.js, world/drainage.js's basins) work
// on the tiles of one level (world/planet.js) as the cells of a grid: cell i is tile (face, level, x, y) with
// i = (face·n + y)·n + x, n = 2^level. Each cell has up to eight neighbours: the four sharing an edge (across the cube's
// edges too, as planet.neighbours finds them) and the four diagonal ones within its face (none across a face edge, so
// every link goes both ways). sample() reads a field of the grid at any point, bilinear between cell centres and
// continuous across the cube's edges. Plain typed arrays, no DOM: ready for a Web Worker. Pure and deterministic.
import { neighbours, tileToUnit, unitToTile } from "./planet.js";

// the eight directions, as (dx, dy) within a face: E, N, W, S (the order planet.neighbours uses), then NE, NW, SW, SE
export const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, 1], [-1, -1], [1, -1]];
const cache = new Map(), WI = new Int32Array(4), WW = new Float64Array(4);

export function grid(level) {
    if (cache.has(level)) return cache.get(level);
    const n = 1 << level, N = 6 * n * n, idx = (f, x, y) => (f * n + y) * n + x;
    // neighbours: nb[i·8 + d] (−1 for none); the length of each link (radians between the centres)
    const nb = new Int32Array(N * 8).fill(-1), len = new Float64Array(N * 8), C = new Float64Array(N * 3);
    for (let f = 0; f < 6; f++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        const i = idx(f, x, y), u = tileToUnit({ face: f, level, x, y });
        C[i * 3] = u[0]; C[i * 3 + 1] = u[1]; C[i * 3 + 2] = u[2];
    }
    for (let f = 0; f < 6; f++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        const i = idx(f, x, y), edge = x === 0 || y === 0 || x === n - 1 || y === n - 1;
        const orth = edge ? neighbours({ face: f, level, x, y }) : null;
        for (let d = 0; d < 8; d++) {
            const X = x + DIRS[d][0], Y = y + DIRS[d][1];
            let j = -1;
            if (X >= 0 && Y >= 0 && X < n && Y < n) j = idx(f, X, Y);
            else if (d < 4) { const t = orth[d]; j = idx(t.face, t.x, t.y); }
            nb[i * 8 + d] = j;
            if (j >= 0) { const dx = C[i * 3] - C[j * 3], dy = C[i * 3 + 1] - C[j * 3 + 1], dz = C[i * 3 + 2] - C[j * 3 + 2]; len[i * 8 + d] = Math.sqrt(dx * dx + dy * dy + dz * dz); }
        }
    }
    const g = {
        level, n, N, nb, len, centres: C, idx,
        tile: i => ({ face: Math.floor(i / (n * n)), level, x: i % n, y: Math.floor(i / n) % n }),
        // the cell holding a direction
        cellAt(x, y, z) { const t = unitToTile([x, y, z], level); return idx(t.tile.face, t.tile.x, t.tile.y); },
        // a field (one number per cell) at a direction: bilinear between the four nearest centres. Across a cube edge
        // the cells on the far side stand in; at a cube corner, where a diagonal cell is missing, the two beside it do
        sample(F, x, y, z) {
            this.weights(x, y, z, WI, WW);
            return F[WI[0]] * WW[0] + F[WI[1]] * WW[1] + F[WI[2]] * WW[2] + F[WI[3]] * WW[3];
        },
        // the four cells and weights sample() blends at a direction, into I (4 indices) and Wt (4 weights)
        weights(x, y, z, I, Wt) {
            const t = unitToTile([x, y, z], level), T = t.tile, c = idx(T.face, T.x, T.y), sx = t.fx - 0.5, sy = t.fy - 0.5;
            const dx = sx >= 0 ? 0 : 2, dy = sy >= 0 ? 1 : 3, tx = sx >= 0 ? sx : -sx, ty = sy >= 0 ? sy : -sy;
            const cx = nb[c * 8 + dx], cy = nb[c * 8 + dy], face = T.face, per = n * n;
            let cxy = -1;
            if (Math.floor(cx / per) === face) cxy = nb[cx * 8 + dy];
            else if (Math.floor(cy / per) === face) cxy = nb[cy * 8 + dx];
            I[0] = c; I[1] = cx; I[2] = cy; Wt[0] = (1 - tx) * (1 - ty); Wt[1] = tx * (1 - ty); Wt[2] = (1 - tx) * ty;
            // at a cube corner the missing diagonal cell's share goes half to each cell beside it
            if (cxy >= 0) { I[3] = cxy; Wt[3] = tx * ty; } else { I[3] = c; Wt[3] = 0; Wt[1] += tx * ty / 2; Wt[2] += tx * ty / 2; }
        },
    };
    cache.set(level, g);
    return g;
}

// ---------- a priority queue of cells: the lowest key first, ties in the order they were put in ----------
// (the order of equal keys is part of what the passes compute, so it is fixed, never left to chance)
export function queue(cap) {
    let key = new Float64Array(cap), seq = new Float64Array(cap), val = new Int32Array(cap), size = 0, count = 0;
    const less = (a, b) => key[a] < key[b] || (key[a] === key[b] && seq[a] < seq[b]);
    const swap = (a, b) => { let t = key[a]; key[a] = key[b]; key[b] = t; t = seq[a]; seq[a] = seq[b]; seq[b] = t; const v = val[a]; val[a] = val[b]; val[b] = v; };
    return {
        get size() { return size; },
        push(k, v) {
            if (size === key.length) { const grow = a => { const b = new a.constructor(a.length * 2); b.set(a); return b; }; key = grow(key); seq = grow(seq); val = grow(val); }
            let i = size++; key[i] = k; seq[i] = count++; val[i] = v;
            while (i > 0) { const p = (i - 1) >> 1; if (!less(i, p)) break; swap(i, p); i = p; }
        },
        // the lowest: its value; its key is in .top afterwards
        pop() {
            const v = val[0]; this.top = key[0];
            size--;
            if (size > 0) {
                key[0] = key[size]; seq[0] = seq[size]; val[0] = val[size];
                let i = 0;
                for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < size && less(l, m)) m = l; if (r < size && less(r, m)) m = r; if (m === i) break; swap(i, m); i = m; }
            }
            return v;
        },
        top: 0,
    };
}
