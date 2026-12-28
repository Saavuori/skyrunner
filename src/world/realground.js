// ---------- the islands' ground on High and Ultra: real cliffs, hillsides and turf ----------
// docs/ARCHITECTURE.md ("Relief"). world/scanground.js draws the ground; where the tier has the relief (src/data/surfaces.js
// TIERS), what lies on it is worked out here, from the scans that are many metres across (REAL) and with the ground's own
// real shape (world/relief.js): rock where a face is truly steep, stones and moss on the shoulders between, turf and soil on the
// ledges and at the foot. Nothing is one picture over and over: every surface is read at two or three sizes at once, each
// covering up the others' repeat, and at a larger one from afar, so its cracks stay visible; and its colour changes with
// the weather's own marks (rain's streaks, rust, lichen, moss, dust).
import { abs, clamp, dot, float, luminance, max, min, mix, normalize, pow, smoothstep, texture, vec2, vec3 } from "three/tsl";
import { noiseTex } from "../render/sea.js";
import { blendLayers } from "../render/surfaces.js";
import { REAL, SOIL_TONE, SURFACES } from "../data/surfaces.js";

// (the noise picture has two channels, red and green)
const V = a => vec3(...a), share = (s, name, k, lo = 0.3, hi = 2.2) => clamp(s.albedo.div(V(SURFACES[name].avg)), lo, hi).sub(1).mul(k).add(1);
// noise on a steep face: read aslant, moving with the height too, or it would run down it in even stripes
const aslant = (P, k, o = 0) => texture(noiseTex, vec2(P.x.add(P.y.mul(0.62)), P.z.sub(P.y.mul(0.51))).div(k).add(o));

// a face of rock. c: { lib, P, N, g, dist, dent }, w: its weight
export function rockFace(c, type, w) {
    const { lib, P, N, g, dist, dent } = c, n83 = aslant(P, 83).toVar(), n19 = aslant(P, 19, 0.3).toVar(), n211 = aslant(P, 211, 0.6).toVar(), n57 = aslant(P, 57, 0.2).toVar(), n11 = aslant(P, 11, 0.7).toVar();
    // from afar each scan three and a half times its size: its cracks are the cliff's clefts
    const off = smoothstep(90, 330, dist).toVar(), on = off.oneMinus();
    const read = (name, w1, scale, at = P) => lib.layer(name, { P: at, N, g, w: w1, dist: dist.mul(0.5), cliff: true, scale, pick: n83.g });
    const which = smoothstep(0.4, 0.6, n211.r.mul(0.6).add(n83.r.mul(0.4))).toVar();
    const two = (scale, k) => blendLayers([{ w: which.oneMinus(), s: read("crag", which.oneMinus().mul(k).mul(w), scale) }, { w: which, s: read("ledge", which.mul(k).mul(w), scale * 1.15, P.add(vec3(3, 1, 7))) }], 0.3);
    const a = two(1, on), b = two(3.6, off), mean = V(SURFACES.crag.avg);
    // the big, slow shapes over it, and close by the grain of the stone
    const big = read("bluff", w, 1.7, P.add(vec3(11, 4, 5))), fine = lib.layer("cliff_rock", { P, N, g, w: w.mul(smoothstep(45, 20, dist)), dist, cliff: true, scale: 0.55, pick: n19.g });
    const col = mix(a.albedo, b.albedo, off).mul(share(big, "bluff", 0.75)).mul(share(fine, "cliff_rock", 0.55)).toVar();
    const height = mix(a.height, b.height, off).toVar(), rough = mix(a.rough, b.rough, off).toVar();
    // (the scans are of a warm, pale stone: greyer, then the island's own)
    col.assign(mix(vec3(luminance(col)).mul(V([1.04, 1, 0.95])), col, 0.42).mul(V(REAL.rock[type])));
    const face = smoothstep(0.75, 0.35, N.y), wetSide = smoothstep(0.42, 0.62, n211.g);
    // rain's streaks down the faces, from under every ledge; rust; pale lichen on what stands out; moss where water stays
    const q = mix(P.x, P.z, smoothstep(0.35, 0.65, abs(N.x).div(abs(N.x).add(abs(N.z)).add(0.001)))), run = texture(noiseTex, vec2(q.div(31), P.y.div(260))).r.mul(0.55).add(texture(noiseTex, vec2(q.div(9.7), P.y.div(120).add(0.4))).g.mul(0.45));
    const stain = smoothstep(0.5, 0.72, run.add(n57.g.sub(0.5).mul(0.5))).mul(face).toVar();
    col.mulAssign(mix(vec3(1), V(REAL.dark), stain.mul(0.75)));
    col.assign(mix(col, col.mul(V(REAL.rust)), smoothstep(0.55, 0.72, n83.r.add(n19.r.sub(0.5).mul(0.3))).mul(0.6)));
    const pale = smoothstep(0.58, 0.7, n11.r.add(height.sub(0.5).mul(0.35))).mul(dent.oneMinus()).mul(smoothstep(0.7, 0.4, stain.add(wetSide.mul(0.4))));
    col.assign(mix(col, V(REAL.lichen).mul(mix(float(0.8), float(1.25), n19.g)), pale.mul(0.38)));
    const damp = smoothstep(0.55, 0.3, height.add(n19.r.sub(0.5).mul(0.35)).sub(dent.mul(0.25)).sub(N.y.max(0).mul(0.3))).mul(wetSide.mul(0.75).add(0.2)).mul(smoothstep(-0.1, 0.3, N.y));
    col.assign(mix(col, V(REAL.moss).mul(fine.height.add(0.6)), damp.mul(0.85)));
    // light and dark over the whole hill, and the cracks' own shade
    col.mulAssign(aslant(P, 307, 0.1).r.sub(0.5).mul(0.6).add(n83.g.sub(0.5).mul(0.35)).add(1)).mulAssign(dent.mul(0.55).oneMinus());
    const bump = a.bump.mul(on).add(b.bump.mul(off).mul(0.9)).add(big.bump.mul(0.7)).add(fine.bump.mul(0.45)).toVar();
    return { albedo: col, height, rough: clamp(rough.sub(stain.mul(0.15)), 0.5, 1), ao: mix(a.ao, b.ao, off).mul(big.ao).mul(dent.mul(0.5).oneMinus()), bump };
}
// turf: blades near by, the ground's own patches of stones, moss and dry grass over fifteen metres, and from afar over seventy.
// dry: how dry the ground is (0 to 1)
export function turf(c, name, w, dry) {
    const { lib, P, N, g, dist, n2, n3 } = c, off = smoothstep(70, 260, dist).toVar();
    const near = lib.layer(name, { P, N, g, w, dist, pick: n3.g, cliff: true }), mid = lib.layer("stony_turf", { P: P.add(vec3(5, 0, 9)), N, g, w: w.mul(off.oneMinus()), dist, pick: n3.r, cliff: true, scale: 0.9 }), far = lib.layer("stony_turf", { P, N, g, w: w.mul(off), dist: dist.mul(0.4), pick: n2.r, cliff: true, scale: 4.3 });
    const l = share(near, name, 0.9, 0.2, 2.6), m = mix(share(mid, "stony_turf", 0.9), share(far, "stony_turf", 1), off);
    const tone = mix(V(REAL.turf[0]), V(REAL.turf[1]), dry), base = V(SURFACES[name].avg).mul(tone);
    return { albedo: base.mul(l).mul(m).toVar(), height: near.height.mul(0.6).add(mid.height.mul(0.4)), rough: near.rough.max(0.75), ao: near.ao, bump: near.bump.add(mid.bump.mul(0.7)).add(far.bump.mul(off).mul(0.8)).toVar() };
}
// bare earth: trodden and washed over twenty metres, its crumbs near by
export function earth(c, w) {
    const { lib, P, N, g, dist, n2, n3 } = c, big = lib.layer("worn_soil", { P, N, g, w, dist: dist.mul(0.6), pick: n2.r, scale: 1 }), near = lib.layer("soil_brown", { P, N, g, w: w.mul(smoothstep(60, 25, dist)), dist, pick: n3.g, scale: 1.3 });
    // (greyer and darker than the scan's desert: earth under a tropical turf)
    const a = big.albedo.mul(share(near, "soil_brown", 0.8)).toVar();
    return { albedo: mix(vec3(luminance(a)).mul(V([1.12, 0.98, 0.78])), a, 0.45).mul(0.68).toVar(), height: near.height.mul(0.6).add(big.height.mul(0.4)), rough: big.rough.max(0.8), ao: near.ao.mul(big.ao), bump: near.bump.add(big.bump).toVar() };
}
// the island's ground, as blendLayers' list. slots: its six weights (they add up to one); mask: how far the ground here has
// its own shape; edge(w): a weight with its border broken up
export function realLayers(c, type, layers, slots, mask, edge, tint) {
    const { lib, P, N, g, dist, dent, n1, n2, n3, fine } = c;
    const lie = N.y.add(aslant(P, 23).r.sub(0.5).mul(0.22)).add(fine.r.sub(0.5).mul(0.1)).sub(dent.mul(0.04)).toVar(), own = smoothstep(0.08, 0.5, mask).toVar();
    // rock by the true steepness, and the shoulders, neither face nor meadow: stones and moss
    const rock = mix(slots.rock, smoothstep(0.79, 0.63, lie), own).toVar();
    const shoulder = smoothstep(0.93, 0.82, lie).mul(smoothstep(0.6, 0.74, lie)).mul(smoothstep(0.02, 0.3, mask)).mul(smoothstep(0.3, 0.6, n3.g.mul(0.6).add(n2.g.mul(0.4)))).mul(rock.oneMinus()).toVar();
    const rest = float(1).sub(rock).sub(shoulder).max(0).div(max(slots.rock.oneMinus(), 0.02)).toVar();
    // (sand far from the water is grown over, but for its driest patches)
    const inland = smoothstep(1.6, 3.2, P.y).mul(smoothstep(0.62, 0.46, n3.r.mul(0.45).add(n2.r.mul(0.35)).add(fine.r.mul(0.2)))).mul(0.95);
    const w = { sand: slots.sand.mul(rest).mul(inland.oneMinus()).toVar(), wet: slots.wet.mul(rest).toVar(), forest: slots.forest.mul(rest).toVar(), dirt: slots.dirt.mul(rest).toVar() };
    const grass = max(float(1).sub(rock).sub(shoulder).sub(w.sand).sub(w.wet).sub(w.forest).sub(w.dirt), 0).toVar();
    const dry = clamp(n1.g.mul(0.55).add(n2.g.mul(0.45)).sub(0.32).mul(2.4).add(N.y.oneMinus().mul(0.5)), 0, 1).toVar();
    // the turf worn through to the soil in places
    const bare = smoothstep(0.6, 0.74, n3.r.mul(0.5).add(fine.g.mul(0.3)).add(n1.r.mul(0.2)).add(dry.mul(0.06))).mul(0.9).toVar();
    const out = [], put = (k, f) => { const v = edge(k).toVar(); out.push({ w: v, s: f(v) }); }, one = (name, scale = 1) => v => lib.layer(name, { P, N, g, w: v, dist, pick: n3.g, scale });
    const kind = smoothstep(0.42, 0.58, n2.r.mul(0.6).add(n1.g.mul(0.4))).toVar(), G = layers.grass;
    put(rock, v => rockFace(c, type, v));
    put(shoulder, v => { const s = lib.layer("hillside", { P, N, g, w: v, dist: dist.mul(0.5), pick: n2.g, cliff: true, scale: 0.55 }), near = one(G[0])(v.mul(smoothstep(80, 30, dist))); return { ...s, albedo: s.albedo.mul(share(near, G[0], 0.6)).mul(V(type === "volcanic" ? [0.7, 0.75, 0.7] : [0.86, 0.95, 0.82])).toVar() }; });
    put(grass.mul(bare.oneMinus()).mul(kind.oneMinus()), v => turf(c, G[0], v, dry));
    put(grass.mul(bare.oneMinus()).mul(kind), v => turf(c, G[1] || G[0], v, dry));
    put(max(w.dirt, grass.mul(bare)), v => earth(c, v));
    put(w.forest, v => { const s = one(layers.forest[0])(v), t = lib.layer("stony_turf", { P, N, g, w: v, dist: dist.mul(0.4), pick: n2.r, scale: 3.1 }); return { ...s, albedo: s.albedo.mul(share(t, "stony_turf", 1)).mul(V([0.62, 0.78, 0.5])).toVar() }; });
    put(w.sand, v => { const s = one(layers.sand[0])(v), b = one(layers.sand[0], 7.3)(v); const a = s.albedo.mul(share(b, layers.sand[0], 0.7)).mul(tint.sand).toVar(); return { ...s, albedo: a, bump: s.bump.add(b.bump).toVar() }; });
    put(w.wet, v => { const s = one(layers.wet[0])(v); return { ...s, albedo: s.albedo.mul(tint.wet).toVar() }; });
    return out;
}
