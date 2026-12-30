// ---------- what an authored island's ground is made of ----------
// One answer for everything that asks: the shader (the land map), the forest (world/epic.js woodsAt), the stones and
// tufts (world/epicgen.js), and whoever stands there. For each node of a lattice LN x LN over the island (2R across,
// about 10 m apart) four numbers, kept as bytes, and between the nodes a straight line:
//   rock    bare rock: 0 none, over a half it shows (the field runs smoothly through its border, so a shader can draw
//           the border as sharp as it likes and always in the same place)
//   loose   under a half earth (worn gullies, thin turf), over a half scree (loose stones below a face)
//   dry     0 the wet side of a hill and its hollows, 1 the dry, windy side and the crests
//   stone   which of the island's two rocks: they lie in beds, and change from hill to hill
// Where rock shows is decided as on a real hill: by steepness, but at another steepness on every hill (some are craggy,
// some smooth), in hard and soft beds one over another, sooner on a crest than in a hollow, where soil gathers.
// Everything is read off the lattice's own heights, so the answer never depends on who asks or how finely they draw.
// Pure and deterministic (dmath only): the VR build's C# core has the same (Packages/com.skyrunner.core Land.cs).
import { clamp, gnoise, hypot, smooth } from "./dmath.js";
import { LAND } from "../data/epic.js";

export const LN = 1024, BLOCK = 32;
const BN = LN / BLOCK;

// D: the island's data (its `land` changes some of LAND's numbers); ground(x, z): its height, from its middle
export function makeLand(D, ground, burnt) {
    const L = { ...LAND, ...(D.land || {}) }, s = 2 * D.R / LN, S = D.seed + 901, heights = new Array(BN * BN), nodes = new Array(BN * BN), soft = Object.values(D.haunts || {}).map(p => [p.at[0], p.at[1], p.r]);
    // the lattice's heights, a block at a time, when first asked for
    function height(i, j) {
        i = i < 0 ? 0 : i >= LN ? LN - 1 : i; j = j < 0 ? 0 : j >= LN ? LN - 1 : j;
        const b = (j / BLOCK | 0) * BN + (i / BLOCK | 0);
        let H = heights[b];
        if (!H) {
            H = new Float32Array(BLOCK * BLOCK); const i0 = (i / BLOCK | 0) * BLOCK, j0 = (j / BLOCK | 0) * BLOCK;
            for (let q = 0; q < BLOCK; q++) for (let p = 0; p < BLOCK; p++) H[q * BLOCK + p] = ground((i0 + p + 0.5) * s - D.R, (j0 + q + 0.5) * s - D.R);
            heights[b] = H;
        }
        return H[(j % BLOCK) * BLOCK + i % BLOCK];
    }
    // a node's four numbers (0 to 255), into o at k
    function work(i, j, o, k) {
        const h = height(i, j), x = (i + 0.5) * s - D.R, z = (j + 0.5) * s - D.R;
        // (under the sea no ice and nothing burnt: a half there bled up the coast's cliffs from the land map, one texel broad)
        if (h < 0.5) { o[k] = 0; o[k + 1] = o[k + 2] = 128; o[k + 3] = D.ice || D.fire ? 0 : 128; return; }
        const gx = (height(i + 1, j) - height(i - 1, j)) / (2 * s), gz = (height(i, j + 1) - height(i, j - 1)) / (2 * s), g = hypot(gx, gz);
        // hollow or crest: the ground some 35 m off all round, against the ground here
        const w = (height(i + 3, j) + height(i - 3, j) + height(i, j + 3) + height(i, j - 3) - 4 * h) / (12 * s), hollow = smooth(0.04, 0.3, w), crest = smooth(-0.04, -0.3, w);
        // up the slope, some hundred metres: is there a face above, and how near? And the gullies: patches smeared along
        // the way, so that they run down the hill as water, soil and falling stones do
        let face = 0, chute = 0;
        if (g > 0.2) {
            let a = i, b = j, u = gx / g, v = gz / g;
            for (let n = 1; n <= L.reach; n++) {
                chute += gnoise((a + 0.5) * s / L.chute, (b + 0.5) * s / L.chute, S + 7);
                a += u; b += v; const p = Math.floor(a + 0.5), r = Math.floor(b + 0.5), ux = height(p + 1, r) - height(p - 1, r), uz = height(p, r + 1) - height(p, r - 1), l = hypot(ux, uz);
                if (l > 1e-6) { u = 0.5 * u + 0.5 * ux / l; v = 0.5 * v + 0.5 * uz / l; }
                face = Math.max(face, smooth(L.face, L.face + 0.5, l / (2 * s)) * (1 - (n - 1) / L.reach));
            }
            chute = clamp(chute / L.reach * 3, -1, 1) * smooth(0.2, 0.7, g);
        }
        // the hill's own nature, the beds, and patches
        const crag = smooth(-0.3, 0.3, gnoise(x / L.hill, z / L.hill, S) + 0.45 * gnoise(x / L.hill * 2.7, z / L.hill * 2.7, S + 1));
        const q = (h + 0.31 * x - 0.22 * z) / L.bed + 2.4 * gnoise(x / 420, z / 420, S + 2) + 0.7 * gnoise(x / 130, z / 130, S + 3), bed = smooth(-0.3, 0.3, gnoise(q, 0.37, S + 4)), patch = gnoise(x / 130, z / 130, S + 5) + 0.35 * gnoise(x / 47, z / 47, S + 6);
        // the steepness (a tangent) at which turf gives way
        let deep = 0; if (L.green) for (const p of L.green) deep = Math.max(deep, p[3] * smooth(1, 0.7, hypot(x - p[0], z - p[1]) / p[2]));
        const give = L.turf + deep + L.craggy * (1 - 2 * crag) - L.crest * crest + L.hollow * hollow + L.beds * (1 - 2 * bed) + L.gully * chute - L.patch * patch;
        let rock = Math.max(0.5 + (g - give) / L.soft, smooth(L.sheer, L.sheer + 1, g));
        // knolls: rock breaking through a craggy hill's turf
        rock = Math.max(rock, smooth(0.16, 0.34, g) * (0.5 + 1.6 * (smooth(0.35, 0.8, crag) * smooth(0.22, 0.5, g) * (0.35 + 0.65 * bed) * (gnoise(x / 68, z / 68, S + 8) + 0.4 * gnoise(x / 31, z / 31, S + 18)) - L.knolls) - 0.8 * hollow));
        // (where the herds come to drink, graze and lie, the ground stays soft)
        let keep = 1; for (const p of soft) { const d = hypot(x - p[0], z - p[1]) / p[2]; if (d < 1.3) keep = Math.min(keep, Math.max(smooth(0.95, 1.3, d), smooth(1.1, 1.6, g))); }
        rock = clamp(rock, 0, 1) * smooth(1.5, 5, h) * keep;
        const fan = gnoise(x / 96, z / 96, S + 9) + 0.35 * gnoise(x / 41, z / 41, S + 10), wide = hypot(height(i + 3, j) - height(i - 3, j), height(i, j + 3) - height(i, j - 3)) / (6 * s), lie = smooth(0.1, 0.26, wide) * smooth(1.12, 0.82, wide);
        const scree = clamp(L.scree * face * lie * (0.62 + 0.8 * fan + 0.7 * chute + 0.4 * hollow), 0, 1) * keep;
        rock *= 1 - smooth(0.3, 0.6, scree) * smooth(1.3, 1.0, wide);
        // which side is dry: the one that faces the sun (L.sun: the way to it at noon, x east, z south), and the crests
        const side = g > 1e-6 ? -(gx * L.sun[0] + gz * L.sun[1]) / g * smooth(0.08, 0.5, g) : 0;
        const dry = clamp(0.5 + 0.3 * side + 0.45 * gnoise(x / 820, z / 820, S + 11) + 0.25 * gnoise(x / 210, z / 210, S + 12) + 0.22 * crest - 0.35 * hollow + 0.25 * smooth(350, 900, h), 0, 1);
        // earth: where water has cut a gully in turf, and where a dry slope's turf is worn through
        const wear = gnoise(x / 63, z / 63, S + 13) + 0.4 * gnoise(x / 29, z / 29, S + 14);
        const earth = clamp(smooth(0.12, 0.3, g) * smooth(1.2, 0.8, g) * (Math.max(hollow, 0.8 * smooth(0.45, 0.8, chute)) * (0.8 + 1.1 * wear) + 0.7 * smooth(0.62, 0.95, dry) * smooth(0.12, 0.42, wear)), 0, 1) * (1 - scree) * smooth(0.6, 0.4, rock);
        // which stone: in beds a good deal thicker than the ledges, and by the hill
        const stone = D.fire || D.ice ? burnt(x, z, h) : smooth(-0.22, 0.22, 0.6 * gnoise((h + 0.42 * x - 0.27 * z) / 340 + 1.4 * gnoise(x / 700, z / 700, S + 15), 0.61, S + 16) + 1.1 * gnoise(x / 1500, z / 1500, S + 17));
        o[k] = 255 * rock + 0.5; o[k + 1] = 128 + 127 * (scree - earth); o[k + 2] = 255 * dry + 0.5; o[k + 3] = 255 * stone + 0.5;
    }
    let whole = null;
    function block(b) {
        let o = nodes[b];
        if (!o) { o = new Uint8Array(BLOCK * BLOCK * 4); const i0 = b % BN * BLOCK, j0 = (b / BN | 0) * BLOCK; if (whole) for (let q = 0; q < BLOCK; q++) { const k = ((j0 + q) * LN + i0) * 4; o.set(whole.subarray(k, k + BLOCK * 4), q * BLOCK * 4); } else for (let q = 0; q < BLOCK; q++) for (let p = 0; p < BLOCK; p++) work(i0 + p, j0 + q, o, (q * BLOCK + p) * 4); nodes[b] = o; }
        return o;
    }
    // the lattice's own numbers for rows j0..j1, as the shader's picture has them (bytes, 4 a node)
    function rows(j0, j1) {
        const out = new Uint8Array((j1 - j0) * LN * 4);
        for (let j = j0; j < j1; j++) for (let c = 0; c < BN; c++) { const o = block((j / BLOCK | 0) * BN + c), k = (j % BLOCK) * BLOCK * 4; out.set(o.subarray(k, k + BLOCK * 4), ((j - j0) * LN + c * BLOCK) * 4); }
        return out;
    }
    const node = (i, j, c) => block((j / BLOCK | 0) * BN + (i / BLOCK | 0))[((j % BLOCK) * BLOCK + i % BLOCK) * 4 + c];
    // what the ground is made of at (x, z) from the island's middle → out { rock, dry, stone, scree, earth }, each 0 to 1
    function at(x, z, out) {
        const a = clamp((x + D.R) / s - 0.5, 0, LN - 1.001), b = clamp((z + D.R) / s - 0.5, 0, LN - 1.001), i = Math.floor(a), j = Math.floor(b), f = a - i, g = b - j;
        const v = c => (node(i, j, c) * (1 - f) + node(i + 1, j, c) * f) * (1 - g) + (node(i, j + 1, c) * (1 - f) + node(i + 1, j + 1, c) * f) * g;
        const loose = v(1) - 128;
        out.rock = v(0) / 255; out.dry = v(2) / 255; out.stone = v(3) / 255; out.scree = loose > 0 ? loose / 127 : 0; out.earth = loose < 0 ? -loose / 127 : 0;
        return out;
    }
    // the whole lattice worked out elsewhere (rows(0, LN), from a worker): nothing is worked out here then, and a block is
    // cut out of it when first asked for (cutting all of them at once was 15 ms of one frame)
    function take(all) { whole = all; nodes.fill(undefined); }
    return { at, rows, take, step: s, height, open: L.open };
}
// one word for it, for whoever stands there; wood: how thick the forest is there (world/epic.js woodsAt)
export const landKind = (o, wood = 0) => o.rock > 0.5 ? "rock" : o.scree > 0.5 ? "scree" : o.earth > 0.5 ? "earth" : wood > 0.4 ? "wood" : "grass";
