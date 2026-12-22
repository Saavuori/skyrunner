// ---------- light on the land: hills' shadows and shade, worked out per piece of ground ----------
// docs/ARCHITECTURE.md ("Light on the land"). Pure numbers, no three.js: the same code can run in a worker or be ported
// (the VR build). It reads heights and changes none: nothing here may reach the physics or the placement.
//
// For each point of a height grid, how high the ground stands above the horizon in eight directions, as the sine of the
// angle in a byte (0: open to the horizon, 255: a wall overhead). From those eight numbers a shader gets both
//   the hills' shadow      the horizon towards the sun is the mix of the two directions beside it, with weights that are
//                          the same for the whole scene (sunWeights); the sun is hidden while its own sine is less
//   the open sky's share   1 − the mean of the squares: exactly how much of an evenly bright sky a level surface sees
// so the shadow follows the sun all day with nothing worked out again, and creases and valley floors are darker.
import { PI, datan2, hypot } from "./dmath.js";
export const DIRS = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
// h: n × n heights (row by row: x along the row, z down), step metres apart. Returns { a, b }: four bytes a point each,
// directions 0–3 and 4–7 of DIRS (x east, z south). Beyond the grid is open sea.
// Each direction is a set of straight lines through the grid. Along one, the points that can be somebody's horizon are
// the upper hull of those passed, kept on a stack, so the whole grid costs a few steps a point however wide it is.
export function horizons(h, n, step) {
    const a = new Uint8Array(n * n * 4), b = new Uint8Array(n * n * 4), stack = new Int32Array(n), dist = new Float64Array(n);
    DIRS.forEach(([dx, dz], d) => {
        const out = d < 4 ? a : b, c = d & 3, len = step * (dx && dz ? Math.SQRT2 : 1);
        // the lines start on the edge the direction points to, and are walked away from it
        const line = (x, z) => {
            let top = 0;
            for (let i = 0; x >= 0 && x < n && z >= 0 && z < n; i++, x -= dx, z -= dz) {
                const k = z * n + x, y = Math.max(0, h[k]), s = i * len;
                // the last on the stack is the horizon unless the one before stands higher seen from here
                while (top > 1) {
                    const p = stack[top - 1], q = stack[top - 2];
                    if ((Math.max(0, h[q]) - y) * (s - dist[top - 1]) >= (Math.max(0, h[p]) - y) * (s - dist[top - 2])) top--; else break;
                }
                if (top) { const up = Math.max(0, h[stack[top - 1]]) - y, far = s - dist[top - 1]; if (up > 0) out[k * 4 + c] = Math.round(255 * up / hypot(up, far)); }
                // a point lower than the horizon it sees may still be the horizon of one further on: it always goes on
                stack[top] = k; dist[top++] = s;
            }
        };
        const x0 = dx > 0 ? n - 1 : 0, z0 = dz > 0 ? n - 1 : 0;
        if (dx) for (let z = 0; z < n; z++) line(x0, z);
        if (dz) for (let x = 0; x < n; x++) if (!(dx && x === x0)) line(x, z0);
    });
    return { a, b };
}
// the weights of the eight directions for a sun at (x, z): two are above 0, and they add up to 1
export function sunWeights(x, z, out = new Float32Array(8)) {
    out.fill(0);
    const t = ((datan2(z, x) / (PI / 4)) % 8 + 8) % 8, i = Math.floor(t) % 8, f = t - Math.floor(t);
    out[i] = 1 - f; out[(i + 1) % 8] += f;
    return out;
}
// how much of the ground round each point lies under trees (0 to 255): plants [{ x, z, r }] in the grid's own metres
// (0, 0 its first point), each crown a soft disc r wide
export function canopy(plants, n, step) {
    const c = new Float32Array(n * n), out = new Uint8Array(n * n);
    for (const p of plants) {
        const R = p.r + step * 0.7, x0 = Math.max(0, Math.ceil((p.x - R) / step)), x1 = Math.min(n - 1, Math.floor((p.x + R) / step)), z0 = Math.max(0, Math.ceil((p.z - R) / step)), z1 = Math.min(n - 1, Math.floor((p.z + R) / step));
        for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
            const k = 1 - Math.min(1, hypot(x * step - p.x, z * step - p.z) / R);
            if (k > 0) c[z * n + x] = 1 - (1 - c[z * n + x]) * (1 - 0.85 * Math.min(1, k * 2));
        }
    }
    for (let i = 0; i < out.length; i++) out[i] = Math.round(c[i] * 255);
    return out;
}
