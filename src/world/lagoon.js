// Where a lagoon's life is (numbers: data/lagoon.js). Pure: no three.js. The same place gives the same lagoon.
//   L: { X, Z, R (how far from (X, Z) it reaches), ground(x, z): the bed, coral(x, z, depth): how much coral there (0..1),
//        grass(x, z, depth): how much sea grass, seed, only: [x, z, r] to keep to a circle }
// Everything is told from (X, Z). It is made square by square as the eye comes: each square from its own seed, so that
// the same square is the same however one came to it. small(i, j) and wide(i, j) are generators (nothing waits on them)
// and hand back what is in the square.
import { GATHERING, GROUPS, LAGOON, SHOALS } from "../data/lagoon.js";
import { dcos, dsin, hypot, rng } from "./dmath.js";

const TAU = 6.283185307179586;
const lerp = (p, u) => p[0] + (p[1] - p[0]) * u;
const pick = (table, u) => { let t = u * Object.values(table).reduce((s, q) => s + q.share, 0); for (const [k, q] of Object.entries(table)) if ((t -= q.share) <= 0) return k; return Object.keys(table)[0]; };
const seedOf = (seed, i, j, k) => (seed + Math.imul(i, 73856093) + Math.imul(j, 19349663) + Math.imul(k, 83492791)) >>> 0;

export function lagoon(L, { low = false } = {}) {
    const [ox, oz, or] = L.only || [0, 0, L.R], small = !!L.only, thin = low ? LAGOON.lowStep : 1;
    // the points of a jittered grid `step` m apart that fall in the square of side `size` and in the lagoon
    function* grid(r, i, j, size, step, each) {
        const n = Math.max(1, Math.round(size / step)), d = size / n;
        let k = 0;
        for (let b = 0; b < n; b++) for (let a = 0; a < n; a++) {
            const x = i * size + (a + 0.1 + r() * 0.8) * d, z = j * size + (b + 0.1 + r() * 0.8) * d;
            if (hypot(x - ox, z - oz) > or) continue;
            if (++k % 8 === 0) yield;
            each(x, z);
        }
    }
    return {
        // whether a square of side `size` reaches into the lagoon
        holds: (i, j, size) => hypot(Math.max(i * size - ox, ox - (i + 1) * size, 0), Math.max(j * size - oz, oz - (j + 1) * size, 0)) < or,
        // shoals, the bed's bright things and the jumping fish: over the coral, and thinly over shallow sand
        *small(i, j) {
            const r = rng(seedOf(L.seed, i, j, 1)), out = { shoals: [], bed: [], jumpers: [] };
            yield* grid(r, i, j, LAGOON.cell, (small ? LAGOON.spacingSmall : LAGOON.spacing) * thin, (x, z) => {
                const bed = L.ground(x, z), d = -bed, u = r();
                if (d < 0.9 || d > 12) return;
                // (the small bright ones over the coral; the large ones over pale sand beside it, where they show)
                const kind = pick(SHOALS, r()), K = SHOALS[kind], grown = L.coral(x, z, d) > 0.3;
                if (K.coral ? !grown && u > 0.15 : grown && u > 0.2) return;
                const n = Math.max(1, Math.round(lerp(K.n, r()) * (low ? LAGOON.fishLow : 1) * (small ? 0.6 : 1)));
                const size = lerp(K.size, r()), rad = lerp(K.r, r()) * (small ? 0.55 : 1);
                const y = Math.min(-0.35, Math.max(bed + 0.45, -0.5 - r() * Math.max(0.2, d - 1) * 0.6));
                out.shoals.push({ kind, x, z, y, bed, r: rad, n, size, colour: K.colours[(r() * K.colours.length) | 0], spin: K.spin * (r() < 0.5 ? -1 : 1), a: r() * TAU });
                if (!low) for (const [what, count] of Object.entries(LAGOON.bed)) for (let c = 0; c < count; c++) {
                    const a = r() * TAU, q = r() * rad * 1.4, bx = x + dcos(a) * q, bz = z + dsin(a) * q, h = L.ground(bx, bz);
                    if (h < -0.8 && h > -9) out.bed.push({ what, x: bx, y: h, z: bz, s: 0.7 + r() * 0.8, turn: r() * TAU, k: (r() * 6) | 0 });
                }
                for (let c = 0; c < LAGOON.jumpers; c++) out.jumpers.push({ x: x + (r() - 0.5) * rad * 2, z: z + (r() - 0.5) * rad * 2, ph: r(), period: 3 + r() * 6, hd: r() * TAU });
            });
            return out;
        },
        // the large ones: kinds turning about, a group's size never the same twice running, and here and there the
        // turtles' gathering over the sea grass
        *wide(i, j) {
            const r = rng(seedOf(L.seed, i, j, 2)), out = { groups: [] };
            let last = 0, lastKind = "", gathered = small;
            yield* grid(r, i, j, LAGOON.wide, (small ? LAGOON.everySmall : LAGOON.every) * thin, (x, z) => {
                const d = -L.ground(x, z);
                if (d < 1.4 || d > 22) return;
                if (!gathered && d >= 1.6 && d <= 7 && L.grass(x, z, d) > 0.4 && r() < 0.2) {
                    out.groups.push({ kind: "turtle", x, z, bed: -d, n: low ? 8 : GATHERING.n, size: 2.3, path: 34, speed: 0.4, a: r() * TAU, together: true });
                    gathered = true; return;
                }
                let kind = pick(GROUPS, r());
                if (kind === lastKind) kind = pick(GROUPS, r());
                if (d < GROUPS[kind].deep) kind = r() < 0.5 ? "turtle" : "ray";
                const G = GROUPS[kind];
                let n = Math.round(lerp(G.n, r()) * (small ? 0.5 : 1)) || 1;
                if (n === last) n = n > 1 ? n - 1 : n + 1;
                last = n; lastKind = kind;
                out.groups.push({ kind, x, z, bed: -d, n, size: lerp(G.size, r()), path: lerp(G.path, r()) * (small ? 0.5 : 1), speed: G.speed * (0.8 + r() * 0.4) * (r() < 0.5 ? -1 : 1), a: r() * TAU });
            });
            return out;
        },
    };
}
