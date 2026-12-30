// Where a lagoon's life is (numbers: data/lagoon.js). Pure: no three.js. The same place gives the same lagoon.
//   L: { X, Z, R (how far from (X, Z) it reaches), ground(x, z): the bed, coral(x, z, depth): how much coral there (0..1),
//        grass(x, z, depth): how much sea grass, seed, only: [x, z, r] to keep to a circle }
// Everything is told from (X, Z). Made a little at a time: make(L).more() until it says true.
import { GATHERING, GROUPS, LAGOON, SHOALS } from "../data/lagoon.js";
import { dcos, dsin, hypot, rng } from "./dmath.js";

const TAU = 6.283185307179586;
const lerp = (p, u) => p[0] + (p[1] - p[0]) * u;
const pick = (table, u) => { let t = u * Object.values(table).reduce((s, q) => s + q.share, 0); for (const [k, q] of Object.entries(table)) if ((t -= q.share) <= 0) return k; return Object.keys(table)[0]; };

export function make(L, { low = false } = {}) {
    const out = { shoals: [], groups: [], bed: [], jumpers: [] }, r = rng(L.seed);
    const [ox, oz, or] = L.only || [0, 0, L.R];
    const spot = () => { const a = r() * TAU, d = Math.sqrt(r()) * or; return [ox + dcos(a) * d, oz + dsin(a) * d]; };
    const small = !!L.only, shoals = small ? Math.ceil((low ? 14 : 34)) : low ? LAGOON.shoalsLow : LAGOON.shoals;
    function* populate() {
        // shoals: over the coral by preference, else over any shallow sand
        let tries = 0;
        while (out.shoals.length < shoals && tries < shoals * 90) {
            tries++;
            if (tries % 25 === 0) yield;
            const [x, z] = spot(), bed = L.ground(x, z), d = -bed;
            if (d < 1.2 || d > 12) continue;
            if (tries < shoals * 45 && L.coral(x, z, d) < 0.3) continue;
            if (out.shoals.some(s => hypot(s.x - x, s.z - z) < (small ? 9 : 26))) continue;
            const kind = pick(SHOALS, r()), K = SHOALS[kind];
            const n = Math.max(1, Math.round(lerp(K.n, r()) * (low ? LAGOON.fishLow : 1) * (small ? 0.6 : 1)));
            const size = lerp(K.size, r()), rad = lerp(K.r, r()) * (small ? 0.7 : 1);
            const y = Math.max(bed + 0.45, -0.5 - r() * Math.max(0.2, d - 1));
            out.shoals.push({ kind, x, z, y: Math.min(y, -0.35), bed, r: rad, n, size, colour: K.colours[(r() * K.colours.length) | 0], spin: K.spin * (r() < 0.5 ? -1 : 1), a: r() * TAU });
            // the bright things on the bed there, and the fish that jump above
            if (!low) for (const [what, count] of Object.entries(LAGOON.bed)) for (let i = 0; i < count; i++) {
                const a = r() * TAU, q = r() * rad * 1.4, bx = x + dcos(a) * q, bz = z + dsin(a) * q, h = L.ground(bx, bz);
                if (h < -0.8 && h > -9) out.bed.push({ what, x: bx, y: h, z: bz, s: 0.7 + r() * 0.8, turn: r() * TAU, k: (r() * 6) | 0 });
            }
            for (let i = 0; i < LAGOON.jumpers; i++) out.jumpers.push({ x: x + (r() - 0.5) * rad * 2, z: z + (r() - 0.5) * rad * 2, ph: r(), period: 3 + r() * 6, hd: r() * TAU });
        }
        // the large ones, a jittered grid over the whole of it: kinds about, sizes never the same twice running
        const every = small ? 55 : LAGOON.every * (low ? 1 / Math.sqrt(LAGOON.largeLow) : 1), span = Math.ceil(or / every);
        let last = 0, lastKind = "", k = 0;
        for (let j = -span; j <= span; j++) for (let i = -span; i <= span; i++) {
            if (++k % 20 === 0) yield;
            const x = ox + (i + (r() - 0.5) * 0.8) * every, z = oz + (j + (r() - 0.5) * 0.8) * every;
            if (hypot(x - ox, z - oz) > or) continue;
            const d = -L.ground(x, z);
            if (d < 1.4 || d > 22) continue;
            let kind = pick(GROUPS, r());
            if (kind === lastKind) kind = pick(GROUPS, r());
            if (d < GROUPS[kind].deep) kind = r() < 0.5 ? "turtle" : "ray";
            const G = GROUPS[kind];
            let n = Math.round(lerp(G.n, r()) * (small ? 0.5 : 1)) || 1;
            if (n === last) n = n > 1 ? n - 1 : n + 1;
            last = n; lastKind = kind;
            out.groups.push({ kind, x, z, bed: -d, n, size: lerp(G.size, r()), path: lerp(G.path, r()) * (small ? 0.5 : 1), speed: G.speed * (0.8 + r() * 0.4) * (r() < 0.5 ? -1 : 1), a: r() * TAU });
        }
        // and the turtles' gatherings over the grass
        let got = 0;
        for (let t = 0; t < 1500 && got < (small ? 0 : GATHERING.places); t++) {
            if (t % 25 === 0) yield;
            const [x, z] = spot(), d = -L.ground(x, z);
            if (d < 1.6 || d > 7 || L.grass(x, z, d) < 0.4) continue;
            out.groups.push({ kind: "turtle", x, z, bed: -d, n: low ? 8 : GATHERING.n, size: 2.3, path: 34, speed: 0.4, a: r() * TAU, together: true }); got++;
        }
    }
    const work = populate();
    out.more = () => work.next().done;
    return out;
}
