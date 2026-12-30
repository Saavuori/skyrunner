// ---------- clear water over warm shallows: what it does to what lies under it, the floor there, the rocks in it ----------
// One rule, by depth, for whatever is drawn under the sea round a warm authored island: the island's floor and the feet of its
// rocks (world/epicground.js), the coral on it (world/reefheads.js) and what swims there (underWater). Over those islands the
// sea itself (render/sea.js) is glass: it adds the sky it mirrors, its glitter and its foam, and nothing else.
import * as THREE from "three";
import { abs, atan, diffuseColor, int, ivec2, textureLoad, clamp, cameraPosition, dot, exp, float, floor as floorN, fract, length, luminance, max, min, mix, pow, sin, smoothstep, sqrt, texture, vec2, vec3, vec4, uv } from "three/tsl";
import { uniform, uniformArray } from "./uniforms.js";
import { CLEAR, FLOOR, ROCK } from "../data/reef.js";
import { lightU } from "./sky.js";
import { noiseTex, seaU } from "./sea.js";
import { rockDist, wetSolids } from "../world/reefmask.js";

const V3 = a => vec3(a[0], a[1], a[2]);
// (edges either way round, as render/sea.js sstep)
const ss = (a, b, x) => { const t = clamp(float(x).sub(a).div(float(b).sub(a)), 0, 1); return t.mul(t).mul(t.mul(-2).add(3)); };

// ---------- what water does ----------
// c: the light leaving what lies at world W (under 0: under water) as it would be in air; as it reaches the eye
export function underWater(c, W, { caustics = true } = {}) {
    const d = max(W.y.negate(), 0), to = cameraPosition.sub(W), dist = length(to), cosV = clamp(to.y.div(max(dist, 0.001)), 0, 1);
    // (the way down to it and back up, the eye's leg bent towards the upright as it comes into the water)
    const cosT = sqrt(cosV.mul(cosV).oneMinus().div(1.77).oneMinus()), path = d.mul(float(1).add(float(1).div(cosT)));
    const day = luminance(lightU.uFlat).div(2.4);
    let lit = c.mul(exp(V3(CLEAR.absorb).mul(path).negate()));
    if (caustics) {
        const C = CLEAR.caustics, t = seaU.uTime, q = W.xz.div(C.size * 16);
        const a = texture(noiseTex, q.add(vec2(0.011, 0.007).mul(t))).r, b = texture(noiseTex, vec2(q.x.mul(0.8).sub(q.y.mul(0.6)), q.x.mul(0.6).add(q.y.mul(0.8))).mul(1.31).sub(vec2(0.009, 0.012).mul(t))).r;
        const line = pow(clamp(abs(a.sub(b)).mul(6).oneMinus(), 0, 1), 3);
        const k = ss(C.to, 1.2, d).mul(ss(0.02, 0.35, d)).mul(ss(260, 60, dist)).mul(C.k);
        lit = lit.mul(line.sub(0.22).mul(k).add(1));
    }
    return lit.add(V3(CLEAR.scatter).mul(exp(path.mul(-CLEAR.build)).oneMinus()).mul(day));
}

// The same rule for a floor that is only painted (the lagoons off the home and the generated coasts, render/sea.js): what
// an albedo d metres down looks like from above, in the light `light`
export function clearColour(albedo, d, light) {
    const path = d.mul(2.1);
    return albedo.mul(light).mul(exp(V3(CLEAR.absorb).mul(path).negate())).add(V3(CLEAR.scatter).mul(exp(path.mul(-CLEAR.build)).oneMinus()).mul(luminance(light).div(2.4)));
}

// The floor under water is lit from all round by what the water scatters, so a shadow falling on it (a rock's, the
// aircraft's) is turquoise-dark and no black or violet mat, and its edge wavers with the waves. For a material drawn under
// water: (colour: its albedo) emissiveNode and where its shadow is looked up
export function sunkLight(m, W) {
    const sunk = smoothstep(0, 1.6, W.y.negate()), t = seaU.uTime;
    // (from the colour the material has worked out already: its colour node is not to be read a second time, for that left the
    // normals it sets unset, and steep ground went black)
    m.emissiveNode = diffuseColor.rgb.mul(vec3(1.2, 1, 0.84)).mul(sunk).mul(luminance(lightU.uFlat)).mul(0.2);
    const w = texture(noiseTex, W.xz.div(61).add(vec2(t.mul(0.017), t.mul(0.011)))).rg, w2 = texture(noiseTex, W.xz.div(17).sub(vec2(t.mul(0.023), t.mul(-0.019)))).gr;
    const off = w.sub(0.5).mul(5).add(w2.sub(0.5).mul(2.2)).mul(sunk).mul(W.y.negate().mul(0.12).add(0.7));
    // (near a rock the sun's shadow map is stepped over, towards the sun: its hard outline would lie there as a mat; the
    // rock's shade is painted on the floor instead, soft: rockShade)
    const past = sunk.mul(ss(36, 24, rockAt(W.xz).d)).mul(70);
    m.receivedShadowPositionNode = W.add(vec3(off.x, 0, off.y)).add(lightU.uSunDir.mul(past));
}

// the white water that runs up a rock's foot and drops again (so the sea meets no rock in a clean cut): 0..1 at world W
export function washUp(y, W) {
    const t = seaU.uTime, n = texture(noiseTex, W.xz.div(31)).r, f = texture(noiseTex, vec2(W.x.add(W.z), W.y.mul(2.6).sub(t.mul(0.7))).div(9.7)).g;
    const top = sin(t.mul(1.25).add(n.mul(9))).mul(0.3).add(0.5).add(n.sub(0.5).mul(0.9));
    return ss(top.add(0.25), top.sub(0.35), y).mul(ss(-0.7, -0.2, y)).mul(ss(0.34, 0.6, f.add(ss(top, -0.1, y).mul(0.2)))).mul(0.8);
}

// how much of a floor's light a rock takes from it (0..1) at world W: what lies towards the sun from there, soft over a
// dozen metres, its edge moved by the waves, and some of it all round the foot, under the overhang
function rockShade(W) {
    const t = seaU.uTime, sun = lightU.uSunDir, up = float(13).sub(W.y).div(max(sun.y, 0.3));
    const w = texture(noiseTex, W.xz.div(43).add(vec2(t.mul(0.013), t.mul(-0.017)))).rg.sub(0.5).mul(17);
    const under = ss(11, -7, rockAt(W.xz.add(sun.xz.mul(up)).add(w)).d), foot = ss(10, -3, rockAt(W.xz.add(w.mul(0.5))).d);
    return under.mul(0.38).add(foot.mul(0.25));
}

// The sea's edge on a sand beach breathes: the last wave's water runs up and drains back, and the sand it wetted stays dark
// and shining a while. { wet, rim }, each 0..1 at world W (only just above the sea): the wet sand, and its thin rim of froth (near
// only: a line that fine would twinkle far off)
export function swash(W) {
    const t = seaU.uTime, n = texture(noiseTex, W.xz.div(97)).r, f = texture(noiseTex, W.xz.div(13)).g;
    const beat = sin(t.mul(0.9).add(n.mul(17))), top = beat.mul(0.17).add(0.3).add(f.sub(0.5).mul(0.22));
    const wet = ss(top.add(0.3), top, W.y), rim = ss(450, 150, length(cameraPosition.sub(W))).mul(ss(0.1, 0.02, abs(W.y.sub(top)))).mul(ss(0.42, 0.62, texture(noiseTex, W.xz.div(3.1)).r)).mul(beat.mul(0.3).add(0.7));
    return { wet, rim };
}

// ---------- the floor ----------
// The albedo of a warm island's bed at Q (the island's own metres), d deep: rippled sand with patches, coral where
// world/reefmask.js says (the same sums), sea grass, rubble on the outer flat. R: the island's `reef` data, or null (sand and
// patches alone). Returns { albedo, bump }.
export function floorPaint(R, Q, d, W, simple = false, bed = FLOOR) {
    const shut = rockShade(W).mul(smoothstep(0.1, 0.9, d)).oneMinus();
    const dist = length(cameraPosition.sub(W)), t = seaU.uTime;
    const n = (k, o = 0) => texture(noiseTex, Q.div(k).add(o));
    // (the water's surface bends what one sees: the pattern wavers, more the deeper)
    const w0 = n(7.3, vec2(t.mul(0.021), t.mul(0.013))), P = Q.add(vec2(w0.r, w0.g).sub(0.5).mul(d.mul(CLEAR.wobble * 2)).mul(ss(400, 100, dist)));
    // (the noise repeats every k m: pushed about by a slower one, and every other one turned, so no rows show)
    const n3 = texture(noiseTex, P.div(FLOOR.heads.wander).add(0.3)).r.toVar(), Pw = P.add(vec2(n3.sub(0.5).mul(70), n3.sub(0.5).mul(-55))).toVar();
    const turned = vec2(Pw.x.mul(0.8).sub(Pw.y.mul(0.6)), Pw.x.mul(0.6).add(Pw.y.mul(0.8)));
    const at = (k, o = 0, turn = false) => texture(noiseTex, (turn ? turned : Pw).div(k).add(o));
    const a41 = at(311).toVar(), a11 = at(83, 0.37, true).toVar(), a3 = simple ? a11 : at(23, 0.61).toVar();
    // ripples across the wind, some 0.8 m apart, wandering; faint from far off
    const across = P.x.mul(0.83).add(P.y.mul(0.56)), phase = across.mul(7.4).add(a11.r.mul(9)).add(a41.g.mul(14)), rip = sin(phase).toVar();
    const ripK = ss(140, 25, dist).mul(ss(0.2, 0.9, d)).mul(a41.r.mul(0.8).add(0.5));
    let c = V3(bed.sand).mul(a11.r.sub(0.5).mul(0.3).add(1)).mul(a3.g.sub(0.5).mul(0.22).mul(ss(90, 20, dist)).add(1)).mul(rip.mul(0.11).mul(ripK).add(1));
    c = mix(c, V3(bed.patch), ss(0.54, 0.68, a41.r.add(a11.g.sub(0.5).mul(0.5))).mul(0.75));
    c = mix(c, V3(bed.wet), ss(0.25, 0, d));
    let bump = vec3(0.83, 0, 0.56).mul(sin(phase.add(1.57)).mul(ripK).mul(0.16));
    // keep-clear places
    let bare = float(0);
    if (R) {
        for (const [x, z, r, k = 1] of R.bare || []) bare = max(bare, ss(r + 25, r - 10, length(Q.sub(vec2(x, z)))).mul(k));
        if (R.lane) { const [lx, lz, b, len, half] = R.lane, a = b * Math.PI / 180, dx = Math.sin(a), dz = -Math.cos(a), v = Q.sub(vec2(lx, lz)); bare = max(bare, ss(40, 0, max(abs(v.x.mul(dx).add(v.y.mul(dz))).sub(len / 2), abs(v.x.mul(dz).sub(v.y.mul(dx))).sub(half)))); }
    }
    const open = bare.oneMinus().toVar();
    // sea grass: dim meadows with ragged edges
    const G = FLOOR.grassAt, g1 = at(G.size, 0.7), gv = g1.g.add(a11.r.sub(0.5).mul(0.3)).add(a3.r.sub(0.5).mul(0.12));
    const grass = R ? ss(G.from, G.to, gv).mul(ss(G.band[0], G.band[1], d)).mul(ss(G.band[3], G.band[2], d)).mul(open) : float(0);
    c = mix(c, V3(FLOOR.grass).mul(a3.g.mul(1.2).add(0.4)), grass.mul(0.85));
    if (R) {
        const H = FLOOR.heads;
        const n1 = at(H.sizes[0]).r, n2 = at(H.sizes[1], 0, true).g;
        let v = n1.mul(0.65).add(n2.mul(0.35)).add(n3.sub(0.5).mul(0.35)), deep = ss(H.band[0], H.band[1], d).mul(ss(H.band[3], H.band[2], d));
        if (R.hole) { const h = length(Q.sub(vec2(R.hole[0], R.hole[1]))).sub(R.hole[2]), rim = ss(120, 40, h).mul(ss(2, 9, h)); v = v.add(rim.mul(0.09)); deep = max(deep, rim.mul(ss(0.5, 0.9, d)).mul(ss(9, 6, d))); }
        // (ragged edges, finer than the mask itself)
        const ragged = v.add(a3.r.sub(0.5).mul(0.1)).add(a11.g.sub(0.5).mul(0.06));
        const coral = ss(H.from, H.to, ragged).mul(deep).mul(open).toVar();
        // a halo of bare pale sand round each garden, as the grazing fish leave
        c = mix(c, V3(bed.sand).mul(1.12), ss(H.from - 0.07, H.from - 0.01, ragged).mul(coral.oneMinus()).mul(deep).mul(0.6));
        // the coral's own colours, from patch to patch, lumpy with light and shade
        const pick = at(71, 0.19), pick2 = simple ? a11 : at(37, 0.53, true), lump = simple ? a3 : at(17, 0.11), knob = simple ? a3 : at(29, 0.71, true);
        let k = mix(V3(FLOOR.coral[0]), V3(FLOOR.coral[1]), ss(0.47, 0.55, pick.r));
        k = mix(k, V3(FLOOR.coral[2]), ss(0.55, 0.6, pick.g));
        k = mix(k, V3(FLOOR.coral[3]), ss(0.57, 0.62, pick2.r));
        k = mix(k, V3(FLOOR.coral[4]), ss(0.57, 0.62, pick2.g));
        k = mix(k, V3(FLOOR.coral[5]), ss(0.6, 0.66, knob.r));
        // (each head its own mound: light on its top, dark in the clefts round it)
        const dome = lump.r.add(knob.g.sub(0.5).mul(0.7)), round = ss(0.3, 0.72, dome);
        k = k.mul(round.mul(1.25).add(0.4)).add(V3(FLOOR.coral[5]).mul(ss(0.6, 0.8, dome).mul(0.3)));
        // (clumps, with lanes and pockets of sand between them)
        const gaps = ss(0.47, 0.6, knob.g.add(lump.g.sub(0.5).mul(0.5)));
        c = mix(c, k, coral.mul(gaps.mul(-0.85).add(1)));
        // rubble strewn on the outer flat and round the gardens
        const rub = ss(0.66, 0.72, (simple ? a3 : at(11, 0.83, true)).r.add(a11.r.sub(0.5).mul(0.3))).mul(ss(H.from - 0.16, H.from, v).mul(0.8).add(ss(1.9, 1.1, d).mul(0.35))).mul(ss(0.4, 0.8, d)).mul(open);
        c = mix(c, V3(FLOOR.rubble).mul(lump.g.add(0.4)), rub.mul(coral.oneMinus()));
        bump = bump.mul(coral.oneMinus()).add(vec3(lump.r.sub(0.5), 0, lump.g.sub(0.5)).mul(coral.mul(2.2).mul(ss(200, 40, dist))));
    }
    return { albedo: c.mul(shut), bump };
}

// ---------- the glass: where the sea shows the floor ----------
// up to two islands near the camera whose floors are drawn: (x, z, radius, 1) in the home frame
const G = [new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4(0, 0, 1, 0)];
export const glassU = uniformArray(G);
export function seaGlass(list) {
    for (let i = 0; i < 2; i++) { const V = list[i]; if (V) G[i].set(V.isle.X, V.isle.Z, V.isle.D.R * (V.isle.D.relief[0].op === "atoll" ? 1 : -1), V.glass); else G[i].set(0, 0, 1, 0); }
}
// and one small patch of clear water besides, over a shallow of its own (Home Key's little reef, world/homekey.js): round
// (x, z), r m; k: 0 none, 1 clear
export function seaPatch(x, z, r, k) { G[2].set(x, z, Math.max(1, r), k); }
// how clear the sea is at world (x, z) p (0..1), and (in y) how far out across its island that is (0 at the middle)
export function glassAt(p) {
    // (deep: a high island, off whose coast the sea is opaque again where it is deep; an atoll's is not, for its blue hole)
    let g = float(0), out = float(1), deep = float(0);
    for (let i = 0; i < 3; i++) {
        // (the small patch has a ragged outline: a reef is no circle)
        const q = i < 2 ? p : p.add(vec2(texture(noiseTex, p.div(97)).r, texture(noiseTex, p.div(83).add(0.4)).g).sub(0.5).mul(70));
        const v = glassU.element(i), r = length(q.sub(v.xy)).div(abs(v.z)), k = (i < 2 ? ss(0.93, 0.85, r) : ss(1.02, 0.62, r)).mul(v.w);
        out = k.greaterThan(g).select(r, out); deep = k.greaterThan(g).select(v.z.lessThan(0).select(float(1), float(0)), deep); g = max(g, k);
    }
    return { g, out, deep };
}

// ---------- the reef's edge ----------
// The swell breaks all round an atoll's outer reef, seen from afar as a white frame to its lagoon: for the nearest island
// drawn that is one (its relief starts with "atoll"), how far out the reef stands along EDGE bearings, found from the ground
const EDGE = 128, E = Array.from({ length: EDGE / 4 }, () => new THREE.Vector4()), edgeU = uniformArray(E), edgeAt = uniform(new THREE.Vector4());
const edges = new Map(); let ringed = null;
// (a few bearings a frame: the ground is asked some 200 times for each)
export function seaReef(isle) {
    if (!isle || isle.D.relief[0].op !== "atoll") { edgeAt.value.set(0, 0, 0, 0); ringed = null; return; }
    let e = edges.get(isle.key);
    if (!e) edges.set(isle.key, e = { r: new Float32Array(EDGE), n: 0 });
    for (let k = 0; k < 6 && e.n < EDGE; k++, e.n++) {
        const a = e.n / EDGE * Math.PI * 2, x = Math.sin(a), z = -Math.cos(a);
        let d = isle.D.R; while (d > isle.D.R * 0.4 && isle.C.ground(x * d, z * d) < -1.6) d -= 12;
        e.r[e.n] = d;
    }
    if (e.n < EDGE || ringed === isle) return;
    ringed = isle;
    for (let i = 0; i < EDGE; i++) E[i >> 2].setComponent(i & 3, e.r[i]);
    edgeAt.value.set(isle.X, isle.Z, 1, 0);
}
// at world p: s, how far outward of the reef's edge (m); out, the way outward; b, the bearing (turns); on
export function reefEdge(p) {
    const q = p.sub(edgeAt.xy), r = length(q), b = fract(atan(q.x, q.y.negate()).div(Math.PI * 2)), i = b.mul(EDGE);
    const at = k => edgeU.element(int(k.div(4).floor())).element(int(k.mod(4)));
    const i0 = floorN(i), edge = mix(at(i0), at(i0.add(1).mod(EDGE)), fract(i));
    return { s: r.sub(edge), out: q.div(max(r, 1)), b, on: edgeAt.z };
}

// ---------- the rocks' map ----------
// round the nearest island with rocks in its water: a picture seen from above, red: how far from a waterline (m), green and
// blue: which way is out from it
const N = 1024, EMPTY = new Float32Array([ROCK.reach, 0, 0, 1]);
const blank = () => { const data = new Uint16Array(N * N * 4), e = Array.from(EMPTY, v => THREE.DataUtils.toHalfFloat(v)); for (let i = 0; i < data.length; i += 4) data.set(e, i); return data; };
const tex = new THREE.DataTexture(new Uint16Array(4), 1, 1, THREE.RGBAFormat, THREE.HalfFloatType);
tex.magFilter = tex.minFilter = THREE.LinearFilter; tex.generateMipmaps = false; tex.needsUpdate = true;
export const rockU = { at: uniform(new THREE.Vector4(0, 0, 1, 0)) };
const maps = new Map(); let shown = null;
const full = new THREE.DataTexture(blank(), N, N, THREE.RGBAFormat, THREE.HalfFloatType);
full.magFilter = full.minFilter = THREE.NearestFilter; full.generateMipmaps = false;   // (read by its texels: no sampler)
function mapOf(isle) {
    let data = maps.get(isle.key);
    if (data !== undefined) return data;
    const S = isle.D.R * 2, cell = S / N, M = ROCK.reach;
    const boxes = wetSolids(isle).map(s => [s.box[0], s.box[2], s.box[3], s.box[5]]);
    for (const r of (isle.needles && isle.needles.list) || []) if (isle.C.ground(r.x, r.z) < 0.5) boxes.push([r.x - 20 * r.s, r.z - 20 * r.s, r.x + 20 * r.s, r.z + 20 * r.s]);
    if (!boxes.length) { maps.set(isle.key, null); return null; }
    data = blank();
    const half = THREE.DataUtils.toHalfFloat;
    for (const [x0, z0, x1, z1] of boxes) {
        const i0 = Math.max(0, Math.floor((x0 - M + isle.D.R) / cell)), i1 = Math.min(N - 1, Math.ceil((x1 + M + isle.D.R) / cell));
        const j0 = Math.max(0, Math.floor((z0 - M + isle.D.R) / cell)), j1 = Math.min(N - 1, Math.ceil((z1 + M + isle.D.R) / cell));
        for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
            const x = (i + 0.5) * cell - isle.D.R, z = (j + 0.5) * cell - isle.D.R, d = rockDist(isle, x, z);
            if (!(d < M)) continue;
            const e = 1.5, gx = rockDist(isle, x + e, z) - rockDist(isle, x - e, z), gz = rockDist(isle, x, z + e) - rockDist(isle, x, z - e), l = Math.hypot(gx, gz) || 1, o = (j * N + i) * 4;
            data[o] = half(d); data[o + 1] = half(Number.isFinite(gx) ? gx / l : 0); data[o + 2] = half(Number.isFinite(gz) ? gz / l : 0);
        }
    }
    maps.set(isle.key, data);
    return data;
}
// the island whose rocks the sea and the floor are to know of (the nearest one drawn), or null
export function seaRocks(isle) {
    if (shown === isle) return;
    shown = isle;
    const data = isle && mapOf(isle);
    if (!data) { rockU.at.value.set(0, 0, 1, 0); return; }
    full.image.data = data; full.needsUpdate = true;
    rockU.at.value.set(isle.X, isle.Z, isle.D.R * 2, 1);
}
// at world p: d (m, ROCK.reach where there is none), out (the way out from the rock). Read at level 0: in any stage
export function rockAt(p) {
    const u = p.sub(rockU.at.xy).div(rockU.at.z).add(0.5);
    // (read by its texels, four and mixed by hand: a ground's shader has no sampler to spare)
    const q = clamp(u.mul(N).sub(0.5), 0, N - 1.001), i = ivec2(floorN(q)), f = fract(q), read = (x, y) => textureLoad(full, i.add(ivec2(x, y)));
    const m = mix(mix(read(0, 0), read(1, 0), f.x), mix(read(0, 1), read(1, 1), f.x), f.y);
    const on = rockU.at.w.mul(u.x.greaterThan(0).and(u.x.lessThan(1)).and(u.y.greaterThan(0)).and(u.y.lessThan(1)).select(float(1), float(0)));
    return { d: mix(float(ROCK.reach), m.r, on), out: m.gb };
}
