// ---------- an authored island's ground, drawn from the land map ----------
// What lies where is world/land.js's answer, read from its picture (rock, loose, dry, stone: a texel some 12 m wide,
// smooth through every border); this draws it: the borders sharp and ragged, stones standing through turf and turf in
// the cracks, each surface from its scan (render/surfaces.js) over the island's own colours (src/data/surfaces.js LANDS).
// A scan is read at two of its sizes, the one for this distance and the next, four times as large, one giving way to the other
// (LAND_LOD): sharp at arm's length and full of cracks from three kilometres, and never small enough to show its repeat.
// Steep ground is read from the side it faces, two sides only in the narrow bands between.
import * as THREE from "three";
import { Fn, If, attribute, cameraPosition, cameraViewMatrix, clamp, dFdx, dFdy, dot, float, floor, int, length, log, luminance, max, min, mix, normalWorldGeometry, normalize, positionWorld, pow, property, select, smoothstep, step, sqrt, texture, vec2, vec3, vec4 } from "three/tsl";
import { lin } from "../render/graphics.js";
import { noiseTex } from "../render/sea.js";
import { LANDS, LAND_LOD, MOUNTAIN, SURFACES } from "../data/surfaces.js";
import { blendLayers } from "../render/surfaces.js";
import { crowns } from "../render/crowns.js";
import { floorPaint, washUp, swash } from "../render/clearwater.js";

const C3 = v => { const c = lin(v); return vec3(c.r, c.g, c.b); };
export const landScans = look => { const K = LANDS[look]; return [...new Set([...K.rocks.map(r => r.scan), K.scree.scan, K.earth.scan, K.floor.scan, K.grass.scan])]; };

// ---------- the same mountains where the tier has the big scans (src/data/surfaces.js TIERS.relief) ----------
// A mountain's face is not a small stone drawn large: its cracks, beds and overhangs are those of the scans many metres across,
// each read at the size for its distance and handed over to the next (MOUNTAIN.sizes), with their own shade in the clefts.
// c: { lib, P, N, G (P's change from pixel to pixel), dist }. nz(f): the noise at f(P), f linear (its level worked out here,
// since this is read inside branches)
const V = a => vec3(...a), nzOf = c => (f, o = 0) => texture(noiseTex, f(c.P).add(o)).grad(f(c.G.x), f(c.G.y));
const askew = k => p => vec2(p.x.add(p.y.mul(0.62)), p.z.sub(p.y.mul(0.51))).div(k);
const share = (s, name, k, lo = 0.25, hi = 2.3) => clamp(s.albedo.div(V(SURFACES[name].avg)), lo, hi).sub(1).mul(k).add(1);
// how much each size counts at this distance
const bands = dist => MOUNTAIN.sizes.map((s, i, A) => { const a = i ? smoothstep(A[i - 1].to * 0.45, A[i - 1].to, dist) : float(1), b = i < A.length - 1 ? smoothstep(s.to * 0.45, s.to, dist).oneMinus() : float(1); return a.mul(b).toVar(); });
function mountainRock(c, dry, which) {
    const { lib, P, N, G, dist } = c, nz = nzOf(c), n83 = nz(askew(83)).toVar(), n23 = nz(askew(23), 0.3).toVar(), n7 = nz(askew(7.3), 0.7).toVar(), n410 = nz(askew(410), 0.15).toVar();
    const pickA = n83.g, read = (name, w, scale, off = 0) => lib.layer(name, { P: P.add(vec3(off, off * 0.4, off * 1.7)), N, g: G, w, cliff: true, scale, pick: pickA });
    const K = bands(dist), kind = smoothstep(0.42, 0.58, n410.r.mul(0.55).add(n83.r.mul(0.45))).toVar(), rel = vec3(0).toVar(), bump = vec3(0).toVar(), h = float(0).toVar(), ao = float(0).toVar(), rough = float(0).toVar();
    MOUNTAIN.sizes.forEach((s, i) => {
        const a = read("crag", K[i].mul(kind.oneMinus()), s.k), b = read("ledge", K[i].mul(kind), s.k * 1.4, 3), r = blendLayers([{ w: kind.oneMinus(), s: { ...a, albedo: share(a, "crag", 1) } }, { w: kind, s: { ...b, albedo: share(b, "ledge", 1) } }], 0.3);
        rel.addAssign(r.albedo.mul(K[i])); bump.addAssign(r.bump.mul(K[i]).mul(s.bump)); h.addAssign(r.height.mul(K[i])); ao.addAssign(r.ao.mul(K[i])); rough.addAssign(r.rough.mul(K[i]));
    });
    // the slow shapes over them, forty metres wide and two hundred
    const b1 = read("bluff", smoothstep(2200, 900, dist), 2.1, 11), b2 = read("bluff", float(1), 11, 23);
    rel.mulAssign(mix(vec3(1), share(b1, "bluff", 0.8), smoothstep(2200, 900, dist))).mulAssign(share(b2, "bluff", 1.1));
    bump.addAssign(b1.bump.mul(1.1)).addAssign(b2.bump.mul(2.6));
    const col = mix(V(MOUNTAIN.rock[0]), V(MOUNTAIN.rock[1]), which).mul(mix(vec3(luminance(rel)), rel, 0.4)).toVar();
    // the clefts' own shade
    const cleft = smoothstep(0.5, 0.2, h).toVar(), face = smoothstep(0.8, 0.4, N.y), wet = smoothstep(0.62, 0.2, dry.add(n410.g.sub(0.5).mul(0.7))).toVar();
    col.mulAssign(cleft.mul(0.6).oneMinus());
    // what the weather has done: black streaks under every ledge, rust and ochre, pale lichen on the dry, moss and fern in the wet
    const side = smoothstep(0.35, 0.65, N.x.abs().div(N.x.abs().add(N.z.abs()).add(0.001))), along = p => mix(p.x, p.z, side);
    const run = nz(p => vec2(along(p).div(41), p.y.div(420))).r.mul(0.5).add(nz(p => vec2(along(p).div(12.7), p.y.div(150)), 0.4).g.mul(0.5)), stain = smoothstep(0.47, 0.7, run.add(n83.g.sub(0.5).mul(0.6))).mul(face).toVar();
    col.mulAssign(mix(vec3(1), V(MOUNTAIN.stain), stain.mul(0.8)));
    col.assign(mix(col, col.mul(V(MOUNTAIN.rust)), smoothstep(0.52, 0.74, n83.r.add(n23.r.sub(0.5).mul(0.4))).mul(0.5)));
    col.assign(mix(col, V(MOUNTAIN.lichen).mul(n23.g.mul(0.6).add(0.7)), smoothstep(0.56, 0.7, n7.r.add(h.sub(0.5).mul(0.5))).mul(dry).mul(stain.oneMinus()).mul(0.42)));
    const grown = smoothstep(0.56, 0.34, h.add(n23.r.sub(0.5).mul(0.5)).add(n83.g.sub(0.5).mul(0.2)).sub(N.y.max(0).mul(0.42))).mul(wet.mul(0.8).add(0.18)).toVar();
    col.assign(mix(col, V(MOUNTAIN.moss).mul(n7.g.mul(0.9).add(0.5)), grown.mul(smoothstep(0.3, 0.7, N.y).mul(0.55).add(0.3))));
    col.mulAssign(n410.r.sub(0.5).mul(1.25).add(n83.g.sub(0.5).mul(0.5)).add(1));
    // and wherever a root can hold, on ledges, in gullies and down every slope short of a wall: ferns, creepers and low scrub
    const hold = N.y.mul(1.15).add(n83.r.sub(0.5).mul(0.95)).add(n410.g.sub(0.5).mul(0.7)).add(n23.g.sub(0.5).mul(0.5)).add(float(0.5).sub(h).mul(0.75)).add(wet.mul(0.22)).sub(stain.mul(0.1)).sub(smoothstep(0.66, 0.36, N.y).mul(0.42)), green = smoothstep(0.47, 0.76, hold).toVar();
    const leaf = V(MOUNTAIN.fern).mul(mix(vec3(0.7, 0.82, 0.8), vec3(1.5, 1.25, 1), smoothstep(0.35, 0.68, n23.r.mul(0.5).add(n83.g.mul(0.5))))).mul(n7.r.mul(1.1).add(0.45)).mul(h.mul(0.7).add(0.65));
    col.assign(mix(col, leaf, green.mul(0.94)));
    return { col, bump: bump.mul(max(grown.mul(0.5), green.mul(0.35)).oneMinus()), h, ao: ao.mul(b2.ao), rough: clamp(rough.sub(stain.mul(0.2)), 0.45, 1) };
}
// open slopes: stones, tussocks, washed-out scars and scrub over fifteen metres, sixty and two hundred, as shares of the turf's colour
function mountainSlope(c) {
    const { lib, P, N, G, dist } = c, nz = nzOf(c), pick = nz(askew(61), 0.2).g, k1 = smoothstep(520, 200, dist).toVar(), k2 = smoothstep(120, 420, dist).toVar();
    const a = lib.layer("stony_turf", { P, N, g: G, w: k1, cliff: true, scale: 1.1, pick }), b = lib.layer("hillside", { P: P.add(vec3(9, 3, 4)), N, g: G, w: k2.mul(smoothstep(6000, 3000, dist)), cliff: true, scale: 2.2, pick }), d = lib.layer("stony_turf", { P: P.add(vec3(31, 0, 17)), N, g: G, w: k2, cliff: true, scale: 9, pick });
    const sa = share(a, "stony_turf", 0.9), sb = share(b, "hillside", 0.9), sd = share(d, "stony_turf", 0.75);
    return { rel: mix(vec3(1), sa, k1).mul(mix(vec3(1), sb, k2.mul(smoothstep(6000, 3000, dist)))).mul(mix(vec3(1), sd, k2)).toVar(), bump: a.bump.mul(k1).add(b.bump.mul(k2).mul(1.6)).add(d.bump.mul(k2).mul(1.3)).toVar(), h: mix(a.height, b.height, k2) };
}


// U: the island's uniforms and pictures (world/epicland.js islandUniforms), with `land`; lib: the scans, or null (their mean
// colours alone); show: "mask" draws the parts in flat colours. Returns { color, rough, normal } for the material.
export function landNodes(U, look, lib, { solid = false, mask = false, reliefUv }) {
    const hq = !!(lib && lib.data), real = hq && lib.names.includes("crag"), K = real ? { ...LANDS[look], ...MOUNTAIN.look } : LANDS[look], pA = property("float", "landAO"), pN = property("vec3", "landN"), pR = property("float", "landR");
    const color = Fn(() => {
        const W = positionWorld, P = vec3(W.x.sub(U.at.x), W.y, W.z.sub(U.at.y)).toVar(), Q = P.xz, dist = length(cameraPosition.sub(W)).toVar(), y = P.y;
        const gx = vec3(0).toVar(), gy = vec3(0).toVar(); gx.assign(dFdx(P)); gy.assign(dFdy(P));
        const noise = (k, o = 0) => texture(noiseTex, Q.div(k).add(o));
        // (on rock the noise is read aslant, moving with the height too: it would else run down a wall in even stripes)
        const SL = vec2(0.62, -0.51), aslant = (k, o) => texture(noiseTex, Q.add(SL.mul(y)).div(k).add(o)).grad(gx.xz.add(SL.mul(gx.y)).div(k), gy.xz.add(SL.mul(gy.y)).div(k));
        const hm = U.relief.sample(reliefUv(U, W.xz)).toVar(), lm = (solid ? vec4(1, 0.5, 0.5, 0.5) : U.land.sample(reliefUv(U, W.xz))).toVar();
        const NM = normalize(normalWorldGeometry).toVar(), NF = vec3(hm.g, sqrt(max(float(1).sub(hm.g.mul(hm.g)).sub(hm.b.mul(hm.b)), 0.01)), hm.b).toVar();
        const N = (solid ? NM : normalize(mix(NM, NF, smoothstep(450, 1500, dist).mul(U.has)))).toVar();
        const mixA = solid ? vec4(0, 0, 0, 1) : attribute("aMix", "vec4");
        const n83 = noise(83).toVar(), n17 = noise(17, 0.13).toVar(), mid = n83.g, fine = n17.r;
        // ----- the scans at this distance's two sizes
        const l = clamp(log(dist.div(LAND_LOD.d0)).div(log(float(LAND_LOD.step))), 0, LAND_LOD.levels - 1.001).toVar(), l0 = floor(l).toVar(), lf = smoothstep(0.15, 0.85, l.sub(l0)).toVar(), k0 = pow(float(LAND_LOD.step), l0).toVar();
        // (the repeats pulled apart by the noise and by the map's own slow numbers)
        const push = vec2(n83.r.sub(0.5).mul(0.55).add(lm.b.mul(0.7)), n83.b.sub(0.5).mul(0.55).sub(lm.b.mul(0.45))).toVar();
        const read = (tex, i, uv, dx, dy) => texture(tex, uv).depth(int(i)).grad(dx, dy);
        // one surface over plane `pl` (P → its two axes): colour as shares of its mean and height, and its bump
        const scan = (name, size, pl) => {
            const c = vec4(1, 1, 1, 0.5).toVar(), d = vec4(0.5, 0.5, 0.8, 1).toVar();
            if (!lib) return { c, d };
            const i = lib.names.indexOf(name), S = SURFACES[name], m = k0.mul(size).toVar(), p = pl(P), dx = pl(gx), dy = pl(gy), at = (t, k, o) => read(t, i, p.div(m.mul(k)).add(push.div(k)).add(o), dx.div(m.mul(k)), dy.div(m.mul(k)));
            c.assign(mix(at(lib.color, 1, 0), at(lib.color, LAND_LOD.step, 0.37), lf));
            c.assign(vec4(clamp(c.rgb.div(vec3(...S.avg)), 0.2, 2.4), c.a.sub(S.heightMean).add(0.5)));
            if (hq) d.assign(mix(at(lib.data, 1, 0), at(lib.data, LAND_LOD.step, 0.37), lf));
            return { c, d };
        };
        const top = p => p.xz, sideX = p => vec2(p.z, p.y.negate()), sideZ = p => vec2(p.x, p.y.negate());
        // ----- how much of each: the map, its borders broken up by the stones themselves and by where the mesh is steeper than the map knows
        const near = smoothstep(900, 250, dist), rag = n17.g.sub(0.5).mul(0.34).add(mid.sub(0.5).mul(0.2)).toVar(), wide = dist.mul(0.00004).add(0.05).toVar();
        const rockF = lm.r.add(solid ? 0 : NF.y.sub(NM.y).mul(0.9).mul(near).mul(U.has)).add(rag.mul(smoothstep(0.02, 0.2, lm.r))).toVar();
        const big = real ? { lib, P, N, G: { x: gx, y: gy }, dist } : null, shut = float(1).toVar();
        const rock = float(solid ? 1 : 0).toVar(), albedo = vec3(0).toVar(), bump = vec3(0).toVar(), rough = float(0.95).toVar();
        const wood = (solid ? float(0) : mix(mixA.x, hm.a, smoothstep(300, 700, dist).mul(U.has))).toVar(), far = smoothstep(90, 380, dist).toVar(), dry = clamp(lm.b.add(mid.sub(0.5).mul(0.35)), 0, 1).toVar();
        // (on the big faces no turf holds, whatever the map's texel of twelve metres says)
        if (real && !solid) rockF.addAssign(smoothstep(MOUNTAIN.bare[0], MOUNTAIN.bare[1], N.y).mul(0.45).mul(wood.oneMinus()));
        const wx = pow(max(N.xz.abs(), 0.001), vec2(4)), onX = wx.x.div(wx.x.add(wx.y)).toVar();
        // ----- turf, the forest's floor, earth, scree
        const flat = vec3(0.09, 0.2, 0.03).toVar(), farK = smoothstep(500, 2800, dist).toVar();
        If(rockF.lessThan(0.75), () => {
            const at = (k, o) => texture(noiseTex, Q.div(k).add(o)).grad(gx.xz.div(k), gy.xz.div(k));
            // (real: the same read three times, turned and at sizes that never line up: from afar one picture shows its own rows)
            const turned = (k, o) => { const w = p => vec2(p.x.mul(0.798).sub(p.z.mul(0.602)), p.x.mul(0.602).add(p.z.mul(0.798))).div(k); return texture(noiseTex, w(P).add(o)).grad(w(gx), w(gy)); };
            const thrice = (k, o) => at(k, o).add(turned(k * 2.37, o + 0.31)).add(at(k * 7.13, o + 0.57)).div(3).sub(0.5).mul(1.6).add(0.5);
            const c31 = (real ? thrice(31, 0.21) : at(31, 0.21)).toVar(), c12 = (real ? thrice(12, 0.6) : at(12, 0.6)).toVar();
            const steep = smoothstep(0.86, 0.6, N.y), g = scan(K.grass.scan, LAND_LOD.size.grass, p => select(N.y.lessThan(0.62), select(onX.greaterThan(0.5), sideX(p), sideZ(p)), top(p)));
            const tuft = n17.b.mul(0.5).add(fine.mul(0.5)), gl = luminance(g.c.rgb).toVar();
            const turf = mix(C3(K.grass.lush), C3(K.grass.dry), smoothstep(0.3, 1.05, dry.add(c31.g.sub(0.5).mul(0.45)))).toVar();
            turf.assign(mix(turf, C3(K.fern), smoothstep(0.6, 0.25, dry.add(steep.mul(-0.25)).add(tuft.sub(0.5).mul(0.5))).mul(0.85)));
            // hollows darker and ribs paler (the map's dry), patches of fern and low scrub with their own shade, and near rock the turf thin and worn
            const scrub = smoothstep(0.53, 0.63, c31.g.mul(0.62).add(mid.mul(0.38)).add(c12.r.sub(0.5).mul(0.28)).sub(dry.sub(0.45).mul(0.3))).mul(0.85).toVar();
            turf.mulAssign(mix(float(0.62), float(1.12), smoothstep(0.1, 0.95, dry)));
            const worn = smoothstep(0.12, 0.42, rockF).mul(smoothstep(0.35, 0.65, tuft.add(g.c.a.sub(0.5).mul(0.5)))).toVar();
            turf.assign(mix(turf, mix(C3(K.grass.dry), C3(K.earth.color), 0.45).mul(0.9), worn.mul(0.75)));
            const a = turf.mul(gl.mul(0.75).add(0.25)).mul(tuft.mul(0.8).add(0.6)).toVar(), h = g.c.a.toVar();
            a.assign(mix(a, C3(K.fern).mul(c12.g.mul(1.1).add(0.3)).mul(gl.mul(0.5).add(0.5)), scrub));
            const b = vec2(g.d.x.mul(2).sub(1), g.d.y.mul(2).sub(1).negate()).toVar(), r = float(0.95).toVar();
            if (real) { const s = mountainSlope(big); a.assign(mix(vec3(luminance(a)).mul(V([1.05, 1.02, 0.74])), a, 0.8).mul(MOUNTAIN.turf).mul(mix(vec3(luminance(s.rel)), s.rel, 0.45))); b.addAssign(vec2(s.bump.x, s.bump.z.negate())); h.assign(h.mul(0.5).add(s.h.mul(0.5))); }
            // (the clumps' own roundness, where a blade is less than a pixel)
            const under = wood.mul(far.oneMinus()).toVar();
            If(under.greaterThan(0.03), () => { const f = scan(K.floor.scan, LAND_LOD.size.floor, top); a.assign(mix(a, C3(K.floor.color).mul(real ? 1.8 : 1).mul(f.c.rgb), smoothstep(0.25, 0.6, under.add(f.c.a.sub(0.5).mul(0.3))))); });
            const loose = lm.g.sub(0.502).mul(2).add(rag.mul(0.8).mul(smoothstep(0.02, 0.2, lm.g.sub(0.502).abs()))).toVar(), trod = mixA.w.oneMinus();
            If(max(loose.negate(), trod).greaterThan(0.18), () => { const e = scan(K.earth.scan, LAND_LOD.size.earth, top), k = max(smoothstep(0.3, 0.62, loose.negate().add(e.c.a.sub(0.5).mul(0.4)).sub(h.sub(0.5).mul(0.3))), smoothstep(0.2, 0.7, trod)).toVar(); a.assign(mix(a, C3(K.earth.color).mul(mix(vec3(luminance(e.c.rgb)), e.c.rgb, 0.5)), k)); b.assign(mix(b, vec2(e.d.x.mul(2).sub(1), e.d.y.mul(2).sub(1).negate()), k)); });
            // scree: a bed of small stones and grit, and bigger ones lying in it: few and small at the top under the face, more and
            // bigger towards its foot (the map's scree thins out downhill), where earth and turf come through. The big ones show by
            // their own height in the scan, each whole or not at all, so no two patches have the same paving
            If(loose.greaterThan(0.12), () => {
                const lot = c31.g.sub(0.5).mul(1.3).add(c12.r.sub(0.5).mul(0.9)), down = smoothstep(0.95, 0.35, loose), fineS = scan(K.scree.scan, LAND_LOD.size.scree * 0.31, top), bigS = scan(K.scree.scan, LAND_LOD.size.scree * 1.9, top);
                const lies = smoothstep(0, 0.09, bigS.c.a.sub(mix(float(0.7), float(0.46), down)).add(lot.mul(0.4))).toVar(), shade = smoothstep(-0.16, 0.02, bigS.c.a.sub(mix(float(0.7), float(0.46), down)).add(lot.mul(0.4))).mul(lies.oneMinus()).toVar();
                const e = mix(vec4(fineS.c.rgb.mul(mix(float(0.86), float(0.62), shade)), fineS.c.a.mul(0.6)), vec4(bigS.c.rgb.mul(1.08), bigS.c.a.mul(0.5).add(0.5)), lies).toVar(), ed = mix(fineS.d.xy, bigS.d.xy, lies).mul(2).sub(1).toVar();
                const foot = smoothstep(0.62, 0.25, loose.add(c12.g.sub(0.5).mul(0.5))), k = smoothstep(0.3, 0.55, loose.add(e.a.sub(0.5).mul(0.9)).add(c12.r.sub(0.5).mul(0.35))).toVar();
                a.assign(mix(a, C3(K.earth.color).mul(tuft.mul(0.6).add(0.6)), foot.mul(smoothstep(0.12, 0.3, loose)).mul(0.7)));
                // (grit and earth between the big stones, more of it further down)
                const grit = mix(mix(C3(K.scree.color), C3(K.rocks[1].color).mul(1.25), smoothstep(0.35, 0.65, lm.a).mul(0.6)), C3(K.earth.color).mul(1.3), lies.oneMinus().mul(down.mul(0.35).add(0.03)));
                a.assign(mix(a, grit.mul(e.rgb).mul(c12.g.mul(0.5).add(0.72)).mul(mix(float(1), float(0.82), farK)), k));
                b.assign(mix(b, vec2(ed.x, ed.y.negate()).mul(1.4), k)); r.assign(mix(r, float(0.85), k)); scrub.mulAssign(k.oneMinus());
            });
            // the forest from above
            const leafy = wood.mul(far), cover = smoothstep(0.3, 0.55, leafy.add(c31.g.sub(0.5).mul(0.4))).toVar();
            const roof = vec3(0).toVar();
            if (real) If(cover.greaterThan(0.02), () => {
                // its crowns, each its own green, a few in flower or in new leaf, dark in the gaps between them
                const px = max(length(gx.xz), length(gy.xz)), t = crowns(Q, px, 9.5), s = crowns(Q.add(413), px, 4.1), own = mix(vec3(0.5), t.own, t.show), h2 = mix(float(0.62), t.h.mul(0.8).add(s.h.mul(0.2)), t.show);
                const leaf = mix(C3(K.canopy[0]), C3(K.canopy[1]), clamp(own.x.mul(0.6).add(c31.g.mul(0.55)).add(mid.mul(0.35)).sub(0.25), 0, 1.3)).mul(own.y.mul(0.6).add(0.7));
                const lit = mix(leaf, mix(V([0.2, 0.17, 0.035]), V([0.2, 0.075, 0.03]), step(0.5, own.y)), smoothstep(0.955, 0.965, own.z).mul(t.show).mul(0.6));
                a.assign(mix(a, lit.mul(smoothstep(0.05, 0.85, h2).mul(1.05).add(0.16)).mul(mix(float(1), s.h.mul(0.6).add(0.68), s.show)), cover));
                roof.assign(vec3(t.lean.x, 0, t.lean.y).mul(t.show).mul(1.1).add(vec3(s.lean.x, 0, s.lean.y).mul(s.show).mul(0.5)).mul(cover));
            });
            else a.assign(mix(a, mix(C3(K.canopy[0]), C3(K.canopy[1]), smoothstep(0.3, 0.7, c31.g.mul(0.6).add(mid.mul(0.4)))).mul(c12.r.mul(0.9).add(c31.g.mul(0.7)).add(0.18)), cover));
            a.assign(mix(a, C3("#6a8a3c").mul(fine.mul(0.4).add(0.8)).mul(gl.mul(0.6).add(0.4)), mixA.z.mul(0.7)));
            albedo.assign(a); rough.assign(r);
            const lump = vec3(n17.g.sub(0.5), 0, n17.b.sub(0.5)).mul(0.5).mul(cover.oneMinus()).add(vec3(c12.g.sub(0.5), 0, c31.r.sub(0.5)).mul(1.5).mul(real ? scrub.mul(0.8).mul(cover.oneMinus()) : max(cover, scrub.mul(0.8)))).mul(smoothstep(5000, 1200, dist)).add(roof);
            bump.assign(vec3(b.x, 0, b.y.negate()).mul(0.8).mul(cover.oneMinus()).add(lump));
            flat.assign(vec3(h, cover, loose));
        });
        // ----- rock
        If(rockF.greaterThan(solid ? -1 : 0.25), () => {
            const r83 = aslant(83, 0).toVar(), r17 = aslant(17, 0.13).toVar();
            push.assign(vec2(r83.r.sub(0.5), r83.b.sub(0.5)).mul(0.35));
            const which = smoothstep(0.4, 0.6, lm.a.add(r83.g.sub(0.5).mul(0.5)).add(r17.r.sub(0.5).mul(0.2))).toVar(), c = vec4(1, 1, 1, 0.5).toVar(), d = vec4(0.5, 0.5, 0.8, 1).toVar(), both = smoothstep(0.38, 0.62, onX).toVar(), steepR = smoothstep(0.84, 0.74, N.y).toVar();
            const side = K.rocks.map(r => pl => scan(r.scan, LAND_LOD.size.rock, pl)), one = (f) => {
                const cc = vec4(0).toVar(), bb = vec3(0).toVar(), rr = float(0).toVar();
                const add = (pl, U3, k) => { const s = f(pl); cc.addAssign(s.c.mul(k)); bb.addAssign(U3.mul(s.d.x.mul(2).sub(1)).add(vec3(0, 1, 0).mul(s.d.y.mul(2).sub(1))).mul(k)); rr.addAssign(s.d.z.mul(k)); };
                const add2 = (pl, k) => { const s = f(pl); cc.addAssign(s.c.mul(k)); bb.addAssign(vec3(s.d.x.mul(2).sub(1), 0, s.d.y.mul(2).sub(1).negate()).mul(k)); rr.addAssign(s.d.z.mul(k)); };
                If(both.mul(steepR).greaterThan(0.01), () => add(sideX, vec3(0, 0, 1), both.mul(steepR))); If(both.oneMinus().mul(steepR).greaterThan(0.01), () => add(sideZ, vec3(1, 0, 0), both.oneMinus().mul(steepR)));
                If(steepR.lessThan(0.99), () => add2(top, steepR.oneMinus()));
                return { cc, bb, rr };
            };
            // (the two stones meet along a line: one of them is read, by its side of it)
            const col = vec3(0).toVar(), b = vec3(0).toVar(), hh = float(0).toVar(), rr = float(0).toVar();
            if (real) { const s = mountainRock(big, dry, which); col.assign(s.col); b.assign(s.bump.div(1.5)); hh.assign(s.h); rr.assign(s.rough); shut.assign(s.ao); }
            else If(which.lessThan(0.5), () => { const s = one(side[0]); col.assign(C3(K.rocks[0].color).mul(s.cc.rgb)); b.assign(s.bb); hh.assign(s.cc.a); rr.assign(s.rr); }).Else(() => { const s = one(side[1]); col.assign(C3(K.rocks[1].color).mul(s.cc.rgb)); b.assign(s.bb); hh.assign(s.cc.a); rr.assign(s.rr); });
            // weather: paler, warmer patches, black where water hangs about, a green film low on the wet side
            if (!real) {
            col.mulAssign(mix(vec3(0.74, 0.77, 0.8), vec3(1.12, 1.1, 1.06), smoothstep(0.3, 0.72, r83.g.mul(0.5).add(dry.mul(0.5)))));
            col.mulAssign(mix(float(1), float(0.74), farK));   // (from far off, sunlit, it would stand out white)
            // rust here and there, lichen in pale spots on the dry side, moss in the cracks and on the ledges of the wet
            col.assign(mix(col, col.mul(vec3(1.25, 0.98, 0.74)), smoothstep(0.56, 0.7, r83.r).mul(0.55)));
            col.assign(mix(col, vec3(0.42, 0.43, 0.36), smoothstep(0.6, 0.74, r17.b.add(hh.sub(0.5).mul(0.3))).mul(smoothstep(0.35, 0.6, dry)).mul(near).mul(0.4)));   // (near only: far off its noise repeats in rows)
            col.assign(mix(col, C3(K.fern).mul(1.1), smoothstep(0.62, 0.2, dry.add(r83.g.sub(0.5).mul(0.5))).mul(smoothstep(0.5, 0.36, hh.add(b.y.mul(-0.35)).add(r17.r.sub(0.5).mul(0.25)))).mul(0.8)));
            }
            rock.assign(solid ? 1 : smoothstep(float(0.5).sub(wide), float(0.5).add(wide), rockF.add(hh.sub(0.5).mul(0.42)).sub(flat.x.sub(0.5).mul(0.2))));
            albedo.assign(mix(albedo, col, rock)); bump.assign(mix(bump, b.mul(1.5), rock)); rough.assign(mix(rough, clamp(rr, 0.6, 1), rock));
        });
        if (mask) {
            const lo = lm.g.sub(0.502).mul(2), m = mix(mix(mix(vec3(0.16, 0.36, 0.05), vec3(0.36, 0.36, 0.06), smoothstep(0.3, 0.8, lm.b)), vec3(0.01, 0.07, 0.015), smoothstep(0.35, 0.45, wood)), vec3(0.3, 0.08, 0.02), smoothstep(0.4, 0.5, lo.negate()));
            albedo.assign(mix(mix(m, vec3(0.75, 0.6, 0.3), smoothstep(0.4, 0.5, lo)), mix(vec3(0.42, 0.36, 0.3), vec3(0.2, 0.2, 0.24), smoothstep(0.45, 0.55, lm.a)), rock)); bump.assign(vec3(0));
        }
        // ----- the shore: sand; the lakes' and rivers' silt; the sea's floor
        if (!solid) {
            const beach = mid.mul(2.4).add(1.2), sand = smoothstep(beach.add(1.1), beach, y).mul(smoothstep(0.7, 0.86, N.y)).toVar();
            albedo.assign(mix(albedo, mix(C3("#cbb98f"), C3("#8e7d60"), smoothstep(0.75, 0.1, y)).mul(fine.mul(0.35).add(0.82)), sand));
            // (the sea's edge runs up it and back: render/clearwater.js swash)
            const SW = swash(W);
            albedo.assign(mix(albedo.mul(SW.wet.mul(sand).mul(-0.38).add(1)), vec3(0.75, 0.78, 0.8), SW.rim.mul(sand))); rough.assign(mix(rough, 0.22, SW.wet.mul(sand)));
            const silt = smoothstep(0.25, 0.8, mixA.y).toVar();
            albedo.assign(mix(albedo, C3("#5f5a43").mul(fine.mul(1.1).add(0.35)), silt.mul(0.92)));
            // (a real bank: cobbles and gravel, sand between them, dark and wet at the water)
            if (real) If(silt.greaterThan(0.03), () => {
                const s1 = scan(K.scree.scan, LAND_LOD.size.scree * 0.7, top), s2 = scan(K.scree.scan, LAND_LOD.size.scree * 2.6, top), big2 = smoothstep(0.5, 0.62, s2.c.a.add(n17.g.sub(0.5).mul(0.7))).toVar(), st = mix(s1.c, s2.c, big2);
                albedo.assign(mix(albedo, mix(C3("#6e6551"), C3("#7b7a73"), smoothstep(0.3, 0.6, st.a)).mul(st.rgb).mul(fine.mul(0.5).add(0.62)), silt));
                const sd = mix(s1.d.xy, s2.d.xy, big2).mul(2).sub(1); bump.assign(mix(bump, vec3(sd.x, 0, sd.y.negate()).mul(4), silt));
            });
            // (the sea's floor: where the water is clear (warm seas) it is seen, and is what it is: render/clearwater.js)
            if (U.warm) { const under = smoothstep(0.05, -0.45, y), F = floorPaint(U.reef, Q, max(y.negate(), 0), W, false, U.bed); albedo.assign(mix(albedo, F.albedo, under)); bump.assign(mix(bump, F.bump, under)); }
            else if (U.bed) albedo.assign(mix(albedo, vec3(...U.bed.sand), smoothstep(-0.2, -1.4, y)));   // (an island with a bed of its own)
            else albedo.assign(mix(albedo, mix(C3("#7fc2b4"), C3("#25627a"), smoothstep(-1, -9, y)), smoothstep(-0.2, -1.4, y)));
            bump.mulAssign(max(sand, smoothstep(0.25, 0.8, mixA.y)).mul(0.85).oneMinus());
            rough.assign(mix(rough, 0.5, max(mixA.y.mul(0.8), sand.mul(smoothstep(0.75, 0.1, y)))));
        }
        // a rock's foot in the sea: dark and wet as far as the water reaches
        if (solid && U.warm) { const wet = smoothstep(1.5, 0.35, y.add(n17.g.sub(0.5).mul(0.9))); albedo.mulAssign(mix(vec3(1), vec3(0.36, 0.38, 0.36), wet)); rough.assign(mix(rough, 0.28, wet)); albedo.assign(mix(albedo, vec3(0.75, 0.78, 0.78), washUp(y, W))); }
        const li = U.light.sample(reliefUv(U, W.xz.add(N.xz.mul(smoothstep(0.75, 0.4, N.y)).mul(26)))), sh = mix(U.shade, float(1), li.r).mul(mix(float(0.62), float(1), li.g));
        pN.assign(normalize(N.add(bump.mul(mix(float(1), float(real ? 0.8 : 0.55), smoothstep(300, 3000, dist)))))); pR.assign(rough); pA.assign(mix(float(1), shut, rock));
        return vec4(albedo.mul(solid ? sh.max(0.4) : sh), 1);
    })();
    return { color, rough: pR, ao: real ? pA : null, normal: normalize(cameraViewMatrix.mul(vec4(pN, 0)).xyz) };
}
