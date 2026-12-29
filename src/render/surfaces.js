import * as THREE from "three";
import { Fn, If, abs, clamp, dFdx, dFdy, float, floor, fract, int, luminance, max, mix, pow, select, smoothstep, texture, vec2, vec3, vec4 } from "three/tsl";
import { assetUrl, listedAsset } from "../assets.js";
import { pix } from "./pixels.js";
import { toCard } from "./tocard.js";
import { noiseTex } from "./sea.js";
import { DEFAULT_LOOK, SURFACES, TIERS } from "../data/surfaces.js";
import { tierOf } from "./tier.js";

// ---------- the surface library: scanned rock, soil, sand, bark, asphalt, ready for any shader ----------
// docs/ARCHITECTURE.md ("Scanned surfaces"). The surfaces are photographs of real ground (Poly Haven, CC0:
// assets/CREDITS.md), de-lit, calibrated and packed by art/scripts/surfaces/; their numbers (metres a picture covers,
// average colour, height range) are src/data/surfaces.js. A shader asks for the ones it draws:
//
//   const lib = await surfaceLibrary(["sand_dry", "cliff_rock"]);          // null if a picture is missing
//   material.colorNode = Fn(() => {
//       const g = lib.grads(P);                                            // P: metres, in a frame that stays put
//       const s = lib.layer("cliff_rock", { P, N, g, w, dist });
//       return vec4(s.albedo, 1);                                          // and s.height, s.rough, s.ao, s.bump
//   })();
//
// layer() must be called inside a Fn. It samples only where the weight w is above nothing and the ground nearer than
// the tier's `far` (beyond it a surface is its average colour, which is what its smallest mipmap is anyway), so a
// pixel pays for the one or two surfaces it shows and not for the six or eight a material blends.
//   no repeat       each lookup is shifted by an offset picked from a slow noise; where two offsets meet the two
//                   lookups are blended by which stands higher, so the seam runs between the stones
//   no stretching   { cliff: true }: projected from above and from the two sides, blended by the slope
// High has colour + height and normal + roughness + occlusion; Balanced colour + height alone (the rest is the
// surface's average, shaped by the height), 512² pictures.
export const LOOK_NEW = typeof location === "undefined" ? DEFAULT_LOOK === "new" : (new URLSearchParams(location.search).get("surfaces") || DEFAULT_LOOK) !== "old";
export const SURF = { libs: new Map(), of: new Map(), files: new Set(), state: "none" };

const myTier = () => tierOf(TIERS, "surfaces");
// a surface's pictures, unpacked: { color: RGB + height, data: normal x, y, roughness, occlusion (null on Balanced) }
async function unpack(name, T) {
    const id = m => `env.surf.${name}_${m}`, small = T.size <= 512 && await listedAsset(id("a_512"));
    const ids = { a: id(small ? "a_512" : "a"), h: id("h"), ...(T.data ? { m: id("m"), n: id("n") } : {}) }, U = {};
    for (const k in ids) { SURF.files.add(ids[k]); U[k] = await assetUrl(ids[k]); if (!U[k]) throw new Error(`${name} is missing`); }
    try { return await pix({ what: "scan", urls: U, S: SURFACES[name].big ? T.size * 2 : T.size }); } catch (e) { throw new Error(`${name} is missing (${e.message})`); }
}
function finish(t, srgb) {
    t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true;
    return t;
}
// the library for these surfaces, at the graphics setting in use; the same names give the same library. Resolves to
// null (once, with a warning) if anything is missing: the caller keeps what it drew before.
export function surfaceLibrary(names) {
    // Each scan is on the graphics card once, whoever asks: those there (or on their way) are used where they are, and only the others make a new
    // stack. (A stack for each set of names had the six big scans there fourteen times, 600 MB.) The land's, big and small,
    // are asked for by nearly every island, now these, now those: all of a size at once. (In more stacks a ground's shader would read more than the 16
    // samplers a card may have)
    const T = myTier(), at = T.size + "|" + T.data, own = n => SURF.of.get(n + "|" + at), need = [...new Set(names)], parts = new Set();
    for (const n of need) if (!SURFACES[n]) return Promise.reject(new Error(`no surface called ${n}`));
    const make = list => { if (!list.length) return; const p = build(list, T).catch(e => { console.warn(`surfaces: ${e.message}: the painted ground stays`); return null; }); SURF.libs.set(list.join() + "|" + at, p); for (const n of list) SURF.of.set(n + "|" + at, p); };
    for (const L of [LAND_BIG, LAND_SMALL]) if (need.some(n => L.includes(n) && !own(n))) make(L.filter(n => !own(n)));
    make(need.filter(n => SURFACES[n].big && !own(n))); make(need.filter(n => !own(n)));
    for (const n of need) parts.add(own(n));
    if (parts.size === 1) return own(need[0]);
    return Promise.all(need.map(own)).then(L => L.every(Boolean) ? { ...L[0], names: need, data: L.every(l => l.data) ? L[0].data : null, layer: (name, o) => L[need.indexOf(name)].layer(name, o) } : null);
}
const LAND_SMALL = ["cliff_rock", "sand_dry", "sand_wet", "grass_green", "meadow", "jungle_floor", "moss_rock", "soil_brown", "basalt", "scree", "forest_soil", "grass_dry"];
const LAND_BIG = ["bluff", "crag", "hillside", "ledge", "stony_turf", "worn_soil"];
// the scans of two lists in one library
export const surfaceSet = (base, names) => surfaceLibrary([...base, ...names]);
async function build(names, T) {
    for (const n of names) if (!SURFACES[n]) throw new Error(`no surface called ${n}`);
    const S = SURFACES[names[0]].big ? T.size * 2 : T.size, k = S * S * 4, col = new Uint8Array(k * names.length), dat = T.data ? new Uint8Array(k * names.length) : null;
    await Promise.all(names.map(async (n, i) => { const u = await unpack(n, T); col.set(u.color, i * k); if (dat) dat.set(u.data, i * k); }));
    const color = finish(new THREE.DataArrayTexture(col, S, S, names.length), true), data = dat && finish(new THREE.DataArrayTexture(dat, S, S, names.length), false);
    await toCard(color, true); if (data) await toCard(data, true);
    return { names, color, data, tier: T, grads, layer: (name, o) => layer({ names, color, data, T }, name, o), dispose() { color.dispose(); if (data) data.dispose(); } };
}
// one surface as plain textures, for a material with UVs of its own (bark): { map, normalMap, roughnessMap } or null
export async function surfaceMaps(name) {
    try {
        const T = myTier(), u = await unpack(name, T), S = T.size, k = S * S * 4, c = new Uint8Array(u.color);
        for (let p = 3; p < k; p += 4) c[p] = 255;
        const out = { map: finish(new THREE.DataTexture(c, S, S), true) };
        if (u.data) {
            const n = new Uint8Array(k), r = new Uint8Array(k);
            for (let p = 0; p < k; p += 4) {
                const x = u.data[p] / 127.5 - 1, y = u.data[p + 1] / 127.5 - 1;
                n[p] = u.data[p]; n[p + 1] = u.data[p + 1]; n[p + 2] = 127.5 + 127.5 * Math.sqrt(Math.max(0, 1 - x * x - y * y)); n[p + 3] = 255;
                r[p] = u.data[p + 3]; r[p + 1] = u.data[p + 2]; r[p + 2] = 0; r[p + 3] = 255;
            }
            out.normalMap = finish(new THREE.DataTexture(n, S, S), false); out.roughnessMap = finish(new THREE.DataTexture(r, S, S), false);
        }
        return out;
    } catch (e) { console.warn(`surfaces: ${e.message}`); return null; }
}

// ---------- the shader pieces ----------
// how P changes from pixel to pixel: worked out once, outside any branch (a branch may not take derivatives)
// (assigned, not just toVar(): three.js writes a variable's first value out where it is first used, which was inside the
// branches, where derivatives are undefined: the scans speckled)
const grads = P => { const x = vec3(0).toVar(), y = vec3(0).toVar(); x.assign(dFdx(P)); y.assign(dFdy(P)); return { x, y }; };
// a lookup of layer i at uv with no visible repeat → sets c (colour, height) and d (normal, roughness, occlusion)
function sampleFree(L, i, uv, gx, gy, c, d, pick) {
    const one = (t, o) => texture(t, uv.add(o)).depth(int(i)).grad(gx, gy);
    // (the noise's own level: the lookup is inside a branch)
    const k = (pick || texture(noiseTex, uv.div(23)).grad(gx.div(23), gy.div(23)).r).mul(9).add(i * 0.37).toVar(), n = floor(k).toVar(), f = fract(k).toVar();
    const off = j => fract(vec2(j.mul(0.754877), j.mul(0.569840)));
    const oa = off(n).toVar(), ob = off(n.add(1)).toVar();
    // two lookups only in the zone where one offset hands over to the next
    If(f.lessThan(0.35), () => { c.assign(one(L.color, oa)); if (d) d.assign(one(L.data, oa)); })
        .ElseIf(f.greaterThan(0.65), () => { c.assign(one(L.color, ob)); if (d) d.assign(one(L.data, ob)); })
        .Else(() => {
            const a = one(L.color, oa).toVar(), b = one(L.color, ob).toVar();
            const t = smoothstep(0.35, 0.65, f.add(b.a.sub(a.a).mul(0.2).mul(smoothstep(0.35, 0.45, f)).mul(smoothstep(0.65, 0.55, f)))).toVar();
            c.assign(mix(a, b, t));
            if (d) d.assign(mix(one(L.data, oa), one(L.data, ob), t));
        });
}
// surface `name` at P (metres; y up). o: N, the ground's own normal (unit); g, lib.grads(P); w, its weight (sampled only
// where above 0.004); dist, metres from the camera; cliff, project from the sides on steep ground; scale, a multiplier on
// its real size; pick, a slow noise (0 to 1) the shader has read already, to choose the offsets by (else each layer reads
// one). Returns variables: albedo (linear), height (0 to 1), rough, ao, and bump: what to add to N (world
// axes) before normalizing it.
function layer(L, name, { P, N, g, w = float(1), dist = float(0), cliff = false, scale = 1, pick = null }) {
    const i = L.names.indexOf(name), s = SURFACES[name], m = s.m * scale;
    if (i < 0) throw new Error(`surface ${name} is not in this library`);
    const avg = vec3(...s.avg), albedo = avg.toVar(), height = float(s.heightMean).toVar(), rough = float(s.rough).toVar(), ao = float(1).toVar(), bump = vec3(0).toVar();
    If(w.greaterThan(0.004).and(dist.lessThan(L.T.far)), () => {
        const c = vec4(avg, s.heightMean).toVar(), d = L.data ? vec4(0.5, 0.5, s.rough, s.ao).toVar() : null;
        const plane = (uvOf, U, V, sink) => {
            const c1 = vec4(0).toVar(), d1 = d ? vec4(0).toVar() : null;
            sampleFree(L, i, uvOf(P).div(m), uvOf(g.x).div(m), uvOf(g.y).div(m), c1, d1, pick);
            sink(c1, d1, d1 ? U.mul(d1.x.mul(2).sub(1)).add(V.mul(d1.y.mul(2).sub(1))) : vec3(0));
        };
        const X = vec3(1, 0, 0), Y = vec3(0, 1, 0), Z = vec3(0, 0, 1);
        const top = p => vec2(p.x, p.z), sideX = p => vec2(p.z, p.y.negate()), sideZ = p => vec2(p.x, p.y.negate());
        if (!cliff) plane(top, X, Z.negate(), (c1, d1, b) => { c.assign(c1); if (d) { d.assign(d1); bump.assign(b); } });
        else if (!d) {
            // Balanced: the one side that shows most, no blend between them
            const a = abs(N), side = a.y.lessThan(0.62), onX = a.x.greaterThan(a.z), pick2 = p => select(side, select(onX, sideX(p), sideZ(p)), top(p));
            plane(pick2, X, Y, c1 => c.assign(c1));
        } else {
            const a = pow(abs(N), vec3(5)).toVar(); a.divAssign(a.x.add(a.y).add(a.z)); a.assign(max(a.sub(0.06), 0)); a.divAssign(a.x.add(a.y).add(a.z));
            c.assign(vec4(0)); if (d) d.assign(vec4(0));
            for (const [k, uvOf, U, V] of [[a.y, top, X, Z.negate()], [a.x, sideX, Z, Y], [a.z, sideZ, X, Y]])
                If(k.greaterThan(0), () => plane(uvOf, U, V, (c1, d1, b) => { c.addAssign(c1.mul(k)); if (d) { d.addAssign(d1.mul(k)); bump.addAssign(b.mul(k)); } }));
        }
        const near = smoothstep(L.T.far, L.T.far * 0.6, dist);
        albedo.assign(mix(avg, c.rgb, near)); height.assign(mix(float(s.heightMean), c.a, near));
        if (d) { rough.assign(mix(float(s.rough), d.z, near)); ao.assign(mix(float(1), d.w, near)); }
        else ao.assign(mix(float(1), clamp(c.a.mul(0.7).add(0.62), 0.6, 1), near));
        bump.mulAssign(near);
    });
    return { albedo, height, rough, ao, bump };
}
// blends layers [{ w, s }] (s from layer()) by weight and height: where two meet, the one standing higher shows, over
// `depth` of their heights' range. Returns { albedo, rough, ao, bump, height }.
export function blendLayers(list, depth = 0.25) {
    const hs = list.map(({ w, s }) => w.mul(1.4).add(s.height.mul(smoothstep(0, 0.12, w))).toVar());
    const top = hs.reduce((a, b) => max(a, b)).sub(depth).toVar();
    const ks = hs.map((h, i) => max(h.sub(top), 0).mul(smoothstep(0.004, 0.02, list[i].w)).toVar());
    const inv = float(1).div(max(ks.reduce((a, b) => a.add(b)), 1e-4)).toVar();
    const sum = f => list.map(({ s }, i) => f(s).mul(ks[i])).reduce((a, b) => a.add(b)).mul(inv).toVar();
    return { albedo: sum(s => s.albedo), rough: sum(s => s.rough), ao: sum(s => s.ao), bump: sum(s => s.bump), height: sum(s => s.height) };
}
// water on a surface: wet (0 to 1) darkens it (its pores fill; colours deepen) and makes it glossy; standing water
// gathers in the low places first. Returns { albedo, rough, flat }: flat, how much of the bump the water hides.
// (shine: how smooth standing water gets, as a roughness: open puddles 0.15, a hillside running with rain 0.4)
export function wetten({ albedo, rough, height }, wet, shine = 0.15) {
    const pool = smoothstep(0.55, 1, wet.add(float(0.5).sub(height).mul(0.5))), l = luminance(albedo);
    const deep = mix(vec3(l), albedo, 1.15).max(0).mul(mix(float(1), float(0.62), wet));
    return { albedo: deep, rough: mix(mix(rough, rough.mul(0.62), wet), float(shine), pool.mul(wet)), flat: pool.mul(wet) };
}
