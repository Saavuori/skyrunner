// Home Key's plan (data/homekey.js), the part of it that decides where anything stands: what the island's own scattered
// plants and rocks keep out of (world/scatter.js), and what is planted there by hand. Pure: no three.js, so the tests
// hold it to the rules (tests/homekey.test.js).
import { APRON, BUILDINGS, FIELD, GARDENS, GROVES, HOUSES, PATHS, POLE, REEF } from "../data/homekey.js";
import { datan2, dcos, dsin, hypot, legacyNoise as noise, rng, smooth } from "./dmath.js";
import { landH } from "./islands.js";
import { PLANT_NAMES, PLANT_TOPS, inApproach } from "./scatter.js";

const TAU = 6.283185307179586;
// the strip's own frame (data/homekey.js APRON): a along it, c to the left of take-off
export const strip = (is, a, c) => [is.rw.x + is.rw.dx * a + is.rw.dz * c, is.rw.z + is.rw.dz * a - is.rw.dx * c];
// points every `step` m along a line of [x, z]
export function walk(P, step) {
    const out = [];
    for (let i = 0; i + 1 < P.length; i++) {
        const [x0, z0] = P[i], [x1, z1] = P[i + 1], n = Math.max(1, Math.ceil(hypot(x1 - x0, z1 - z0) / step));
        for (let k = i ? 1 : 0; k <= n; k++) out.push([x0 + (x1 - x0) * k / n, z0 + (z1 - z0) * k / n]);
    }
    return out;
}

export const homeKeep = is => [
    ...[APRON.terminal, APRON.shed, ...APRON.parked].map(([a, c]) => { const [x, z] = strip(is, a, c); return { x, z, r: 8 }; }),
    ...Array.from({ length: 16 }, (_, i) => [APRON.lawn.along[0] + (i >> 1) * 28, i % 2 ? 36 : -36]).map(([a, c]) => { const [x, z] = strip(is, a, c); return { x, z, r: 23 }; }),
    ...HOUSES.map(([, x, z]) => ({ x, z, r: 9 })), ...GARDENS.map(([x, z, l, w]) => ({ x, z, r: Math.max(l, w) * 0.65 })),
    { x: FIELD.at[0], z: FIELD.at[1], r: FIELD.long * 0.62 },
    ...PATHS.flatMap(P => walk(P, 5).map(([x, z]) => ({ x, z, r: 2.6 }))),
];

// the plants set out by hand: palms, blossom, the woods on the hills, flowering borders and the palms beside the strip.
// low: the lowest tier, which does without the borders and the strip's palms (each a draw or more of its own)
export function homePlants(is, low) {
    const plants = { x: [], y: [], z: [], s: [], yaw: [], lx: [], lz: [], kind: [], keep: [], tint: [] }, r = rng(0x40e5);
    // flowering shrubs in borders: by the terminal's front, along the strip's edges and in the gardens
    const shrub = (x, z, s) => {
        plants.x.push(x); plants.y.push(landH(is, x, z) - 0.2); plants.z.push(z); plants.s.push(s); plants.yaw.push(r() * TAU); plants.lx.push(0); plants.lz.push(0);
        plants.kind.push(PLANT_NAMES.indexOf("shrub_flowering")); plants.keep.push(r() * 0.3); plants.tint.push(r());
    };
    // (not on Low: the borders' near models are draws of their own)
    if (!low) for (const [a, c, long] of APRON.borders) for (let d = -long / 2; d <= long / 2; d += 0.75) { const [x, z] = strip(is, a + d, c + (r() - 0.5) * 0.8); shrub(x, z, 0.26 + r() * 0.2); }
    if (!low) for (const [gx, gz, l, w, h] of GARDENS) for (let i = 0; i < l * w / 5; i++) {
        const u = (r() - 0.5) * l, v = (r() - 0.5) * w;
        shrub(gx + u * dcos(h) + v * dsin(h), gz - u * dsin(h) + v * dcos(h), 0.3 + r() * 0.3);
    }
    // the groves: palms along the water, blossom inland, woods up the bare hills; none under an approach
    for (const G of GROVES) for (let i = 0, n = 0; i < G.n * 4 && n < G.n; i++) {
        const a = r() * TAU, d = Math.sqrt(r()) * G.r, x = G.at[0] + dcos(a) * d, z = G.at[1] + dsin(a) * d, name = G.trees[Math.floor(r() * G.trees.length)];
        const s = 0.7 + r() * 0.5, yaw = r() * TAU, tint = r(), keep = r(), h = landH(is, x, z);
        if (h < 1.1 || (!G.hill && h > 14) || inApproach(is, x, z, h + PLANT_TOPS[name] * s)) continue;
        // (on a hill: not on the faces too steep to hold a tree)
        if (G.hill && hypot(landH(is, x + 3, z) - landH(is, x - 3, z), landH(is, x, z + 3) - landH(is, x, z - 3)) > 7.5) continue;
        plants.x.push(x); plants.y.push(h - 0.15); plants.z.push(z); plants.s.push(s); plants.yaw.push(yaw); plants.lx.push(0); plants.lz.push(0);
        plants.kind.push(PLANT_NAMES.indexOf(name)); plants.keep.push(keep); plants.tint.push(tint); n++;
    }
    // (not on Low: near palms are five draws)
    if (!low) for (const c of APRON.palms.across) for (let a = APRON.palms.along[0]; a <= APRON.palms.along[1]; a += APRON.palms.step) {
        const [x, z] = strip(is, a + r() * 6, c + r() * 4), name = ["palm_a", "palm_b"][Math.floor(r() * 2)];
        if (landH(is, x, z) < 1.1) continue;
        plants.x.push(x); plants.y.push(landH(is, x, z) - 0.15); plants.z.push(z); plants.s.push(0.75 + r() * 0.2); plants.yaw.push(r() * TAU); plants.lx.push(0); plants.lz.push(0);
        plants.kind.push(PLANT_NAMES.indexOf(name)); plants.keep.push(r() * 0.3); plants.tint.push(r());
    }
    return plants;
}

// the strip's heading as a turn about the upright (a model's front is its +z)
export const heading = is => datan2(is.rw.dx, is.rw.dz);
// what is solid by the start, as capsules in the world's frame: { ax … bz, r, who } (src/solids.js). craft: an aircraft's
// own capsules (flight/hit.js craftShape("runner")), for the two parked ones, which the lowest tier does without
export function homeSolids(is, low, craft) {
    const out = [], y = (x, z) => landH(is, x, z), h = heading(is);
    const put = ([a, c], turn, size, lift, caps, who) => {
        const [x, z] = strip(is, a, c), yy = y(x, z) + lift, cs = dcos(h + turn), sn = dsin(h + turn);
        for (const [ax, ay, az, bx, by, bz, r] of caps) out.push({ ax: x + (ax * cs + az * sn) * size, ay: yy + ay * size, az: z + (az * cs - ax * sn) * size, bx: x + (bx * cs + bz * sn) * size, by: yy + by * size, bz: z + (bz * cs - bx * sn) * size, r: r * size, who });
    };
    for (const [key, B] of Object.entries(BUILDINGS)) put(APRON[key], B.turn, B.size, 0, B.caps, { said: B.said });
    put(APRON.flag, 0, 1, 0, [[0, 0, 0, 0, POLE.high, 0, POLE.r]], { said: "the flagpole" });
    if (!low) for (const [a, c, turn] of APRON.parked) put([a, c], 3.141592653589793 + turn, 1, 1.05, craft, { said: "a parked aircraft" });
    return out;
}

// the little reef's bed at (x, z) (data/homekey.js REEF), drawn only: the land's own where that is higher, else a shelf with
// sand banks and hollows that falls away to the real bed at its edge. The animals on it swim by this
export function reefBed(is, x, z) {
    const h = landH(is, x, z), d = hypot(x - REEF.at[0], z - REEF.at[1]);
    if (h > -0.5 || d >= REEF.r * 1.3) return h;
    const shelf = -REEF.depth + (noise(x / 23, z / 23) - 0.5) * 2.4 + (noise(x / 7.5 + 5, z / 7.5) - 0.5) * 0.7;
    return Math.max(h, h + (Math.min(-0.6, shelf) - h) * smooth(REEF.r * 1.3, REEF.r * 1.02, d));
}
