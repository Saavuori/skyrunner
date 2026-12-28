import * as THREE from "three";
import { attribute, cameraPosition, cameraViewMatrix, clamp, float, fract, int, length, luminance, max, mix, normalize, normalWorld, positionLocal, positionWorld, smoothstep, texture, uniform, vec2, vec3, vec4 } from "three/tsl";
import { noise, smooth } from "../util.js";
import { rwBlend } from "./islands.js";
import { woodsAt } from "./epic.js";
import { GROUND, GROUND_RULES, GROUND_SETS, SLOTS, STRIP_SETS, TIERS } from "../data/scenery.js";
import { lin } from "../render/graphics.js";
import { floor, noiseTex, seaU, texOrigin } from "../render/sea.js";
import { EXPOSURE } from "../render/tone.js";
import { getAsset, listedAsset, wantAsset } from "../assets.js";
import { tierOf } from "../render/tier.js";

// ---------- the ground: the Blender texture sets (assets/env/textures) splatted by height, slope and moisture ----------
// Each island's mesh carries, per vertex, how much of each of six slots (data/scenery.js SLOTS: sand, wet sand,
// grass, forest floor, rock, dirt) it shows: splatWeights() below, from the same height, slope and moisture fields
// that colour the procedural ground and place the plants. The island type picks the texture set in each slot. The
// sets are packed into two texture arrays (colour with the occlusion multiplied in and the roughness in alpha;
// normals), so a shader samples twelve sets through three textures, well inside a phone's sixteen.
// The shader blends the slots by weight and by each texture's own brightness (sand fills the gaps between rocks
// first), breaks up the repeat with the same set at 7.3× the scale far off and the macro map's slow brightness
// changes, and bends the normal by the sets' normal maps up close (High). Balanced samples one scale and no normals.
// Until the textures are in (or if they fail) the procedural ground (world/terrain.js) stays.
const ARR = { color: null, normal: null, macro: null, sets: [], size: 0, state: "none", mats: new Map(), strips: null };
export const GROUND_STATE = ARR;

// the weights at one vertex: out[0..5] in SLOTS order (not normalised: the shader does that)
export function splatWeights(is, h, ny, x, z, out) {
    if (is.epic) return epicSplat(is, h, ny, x, z, out);
    const R = GROUND_RULES, n2 = noise(x / 23, z / 23 + 7), sandTop = R.beachTop + (noise(x / 40, z / 40) - 0.5) * 2;
    const wetness = noise(x / 140 - 5, z / 140 + 2);
    const cR = Math.cos(R.rockFrom * Math.PI / 180), cF = Math.cos(R.rockFull * Math.PI / 180);
    let rock = smooth(cR, cF, ny);
    const hi = is.cone ? R.coneHigh : R.rockHigh;
    rock = Math.max(rock, smooth(hi[0], hi[1], h) * (is.cone ? 0.97 : 0.85));
    const beach = 1 - smooth(sandTop, sandTop + 1.4, h);
    const wet = smooth(-2.5, -0.4, h) * (1 - smooth(R.wetTop - 0.2, R.wetTop + 0.5, h));
    const under = 1 - smooth(-2.6, -1.6, h);
    const near = is.rw ? 1 - rwBlend(is.rw, x, z) : 0;
    const forest = Math.max(smooth(0.5, 0.74, wetness) * smooth(5, 16, h), smooth(R.woodedFrom[0], R.woodedFrom[1], h) * 0.85) * (1 - beach);
    const dirt = Math.max(near * smooth(0.35, 0.75, noise(x / 19 + 3, z / 19)) * 0.55, smooth(0.66, 0.86, n2) * 0.45 * (1 - forest)) * (1 - beach);
    const land = 1 - beach;
    out[0] = Math.max(0, beach - wet) * (1 - rock * 0.7) + under;
    out[1] = wet * (1 - under);
    out[2] = land * (1 - rock) * (1 - forest) * (1 - dirt) + 0.001;
    out[3] = land * (1 - rock) * forest;
    out[4] = rock * land + rock * beach * 0.4;
    out[5] = land * (1 - rock) * dirt * (1 - forest * 0.6);
    return out;
}

// an authored island's: its own forest (world/epic.js woodsAt), rock and loose stones where the land map has them
// (world/land.js), sand by the sea
const LA = {};
function epicSplat(is, h, ny, x, z, out) {
    const E = is.epic, lx = x - E.X, lz = z - E.Z, wood = woodsAt(E.C, lx, lz, h, ny), l = E.D.look ? E.C.land.at(lx, lz, LA) : null, rock = !l ? smooth(0.72, 0.5, ny) : Math.max(smooth(0.42, 0.58, l.rock), smooth(0.45, 0.95, l.scree), smooth(0.5, 0.36, ny)), wl = E.C.water(lx, lz), beach = Math.max(1 - smooth(2, 3.6, h), wl !== null && h < wl + 0.15 ? 1 : 0);
    let bare = 0; for (const b of E.D.bare || []) if ((lx - b[0]) * (lx - b[0]) + (lz - b[1]) * (lz - b[1]) < b[2] * b[2]) bare = 1;
    if (bare) { out.fill(0); out[4] = 1; return out; }
    out[0] = beach; out[1] = 0; out[2] = (1 - beach) * (1 - rock) * (1 - wood) + 0.001; out[3] = (1 - beach) * (1 - rock) * wood; out[4] = rock * (1 - beach); out[5] = 0;
    // (thin, worn turf carries the dry ground's tufts)
    if (!l) return out;
    const thin = Math.max(smooth(0.3, 0.7, l.earth), smooth(0.68, 0.9, l.dry)); out[5] = out[2] * thin; out[2] *= 1 - thin;
    return out;
}

// ---------- the texture arrays ----------
const texId = (set, map) => `env.tex.${set}_${map}`;
// Which file of a set's map to fetch: on a tier whose ground is 512² or smaller (Balanced), the half-size one
// (env.tex.<set>_<map>_512) when the manifest lists it, so a phone neither downloads the 1024² files nor shrinks them;
// else, and when there is no small one, the full-size one. Settled once per map, the first time it is asked for.
const CHOSEN = new Map();
export async function groundTexId(set, map) {
    const id = texId(set, map);
    if (CHOSEN.has(id)) return CHOSEN.get(id);
    const T = tierOf(TIERS, "scenery"), small = T.ground.size <= 512 && await listedAsset(id + "_512");
    if (!CHOSEN.has(id)) CHOSEN.set(id, small ? id + "_512" : id);
    return CHOSEN.get(id);
}
const wantTex = async (set, map) => wantAsset(await groundTexId(set, map));
// for tests: which files the ground and strips asked for
export const groundFiles = () => [...CHOSEN.values()];
// the sets the ground uses, in array order
function groundSets() { const s = new Set(); for (const t of Object.values(GROUND)) for (const k of SLOTS) s.add(t[k]); return [...s]; }
const yieldFrame = () => new Promise(ok => setTimeout(ok, 0));
function pixels(img, S, ctx) { ctx.clearRect(0, 0, S, S); ctx.drawImage(img, 0, 0, S, S); return ctx.getImageData(0, 0, S, S).data; }
// loads the sets and builds the arrays; resolves true once the ground can be splatted, false if it can't
let building = null;
export function wantGround() {
    if (building) return building;
    return building = (async () => {
        try {
            ARR.state = "loading";
            const sets = groundSets(), tier = tierOf(TIERS, "scenery"), S = tier.ground.size, NS = Math.min(512, S);
            // the normal maps only where the tier draws them (not on Balanced: a phone needn't fetch them)
            const maps = await Promise.all(sets.map(s => Promise.all(["color", "orm", "normal"].map(m => m !== "normal" || tier.ground.normals ? wantTex(s, m) : null))));
            const macro = await wantAsset("env.tex.ground_macro");
            if (maps.some(m => !m[0] || !m[1]) || !macro) throw new Error("a ground texture is missing");
            const c = document.createElement("canvas"); c.width = c.height = S;
            const g = c.getContext("2d", { willReadFrequently: true });
            const col = new Uint8Array(S * S * 4 * sets.length);
            const nrm = maps.every(m => m[2]) ? new Uint8Array(NS * NS * 4 * sets.length) : null;
            for (let i = 0; i < sets.length; i++) {
                const a = pixels(maps[i][0].image, S, g), o = pixels(maps[i][1].image, S, g), base = i * S * S * 4;
                // colour × occlusion in RGB, roughness in A
                for (let p = 0; p < S * S * 4; p += 4) { const ao = 0.35 + 0.65 * o[p] / 255; col[base + p] = a[p] * ao; col[base + p + 1] = a[p + 1] * ao; col[base + p + 2] = a[p + 2] * ao; col[base + p + 3] = o[p + 1]; }
                if (nrm) { c.width = c.height = NS; nrm.set(pixels(maps[i][2].image, NS, g), i * NS * NS * 4); c.width = c.height = S; }
                await yieldFrame();
            }
            const arr = (data, size, srgb) => {
                const t = new THREE.DataArrayTexture(data, size, size, sets.length);
                t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.wrapS = t.wrapT = THREE.RepeatWrapping;
                t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8;
                if (srgb) t.colorSpace = THREE.SRGBColorSpace;
                t.needsUpdate = true;
                return t;
            };
            ARR.color = arr(col, S, true); ARR.normal = nrm && arr(nrm, NS, false);
            macro.wrapS = macro.wrapT = THREE.RepeatWrapping; macro.colorSpace = THREE.NoColorSpace; macro.needsUpdate = true;
            ARR.macro = macro; ARR.sets = sets; ARR.size = S; ARR.state = "ready";
            return true;
        } catch (e) {
            console.warn(`scenery: the ground textures can't be used (${e.message}): the procedural ground stays`);
            ARR.state = "failed";
            return false;
        }
    })();
}

// ---------- the material ----------
const abyss = uniform(floor.material.color.clone().multiplyScalar(1 / EXPOSURE.base));
// the splat material for an island type, at the graphics setting in use (one per type and setting, shared by islands)
export function groundMaterial(type) {
    if (ARR.state !== "ready") return null;
    const tier = tierOf(TIERS, "scenery"), normals = tier.ground.normals && !!ARR.normal, two = tier.ground.twoScale;
    const key = `${type}|${normals}|${two}`;
    if (ARR.mats.has(key)) return ARR.mats.get(key);
    const T = GROUND[type] || GROUND.tropical, tint = T.tint || {};
    const P = positionLocal.xz, dist = length(cameraPosition.sub(positionWorld));
    const w0 = attributeVec("splatA"), w1 = attributeVec2("splatB");
    const weights = [w0.x, w0.y, w0.z, w0.w, w1.x, w1.y];
    const macro = texture(ARR.macro, P.div(256));
    // Close detail (High): the sets at their own scale, sampled a little sharper than the mip the slope would pick
    // (bias −0.6: TRAA settles the shimmer), so the ground a few dozen metres below a low pass keeps its grain instead
    // of melting into its mean colour. Further off the same set 7.3× larger (turned, so the two repeats don't line up)
    // comes in, but only half-way: both scales stay, the small one for texture, the large one against the repeat.
    const farK = two ? smoothstep(20, 220, dist).mul(0.55) : float(0), bias = two ? -0.6 : 0;
    const cols = [], hts = [];
    SLOTS.forEach((slot, i) => {
        const layer = int(ARR.sets.indexOf(T[slot])), tile = GROUND_SETS[T[slot]] * (two ? 1 : 1.6);
        const uv = P.div(tile);
        let c = (bias ? texture(ARR.color, uv).bias(bias) : texture(ARR.color, uv)).depth(layer);
        if (two) { const uv2 = vec2(uv.x.mul(0.8).sub(uv.y.mul(0.6)), uv.x.mul(0.6).add(uv.y.mul(0.8))).div(7.3).add(0.37 * i); c = mix(c, texture(ARR.color, uv2).depth(layer), farK); }
        if (tint[slot]) { const t = lin(tint[slot]); c = vec4(c.rgb.mul(vec3(t.r, t.g, t.b)), c.a); }
        cols.push({ c, uv, layer });
        hts.push(luminance(c.rgb));
    });
    // height blending: each slot's weight times its texture's brightness (a proxy for height), sharpened, so the
    // brighter set (sand, the tops of stones) wins where they meet, and the seams follow the textures rather than the mesh
    let sum = float(0);
    // (to the fifth power on High, so the seams are crisp close up; the cube on Balanced)
    const bw = weights.map((w, i) => { const v = max(w.mul(hts[i].mul(1.6).add(0.25)), 0); let s = v.mul(v).mul(v); if (two) s = s.mul(v).mul(v); sum = sum.add(s); return s; });
    const inv = float(1).div(max(sum, 1e-5));
    let albedo = vec3(0), rough = float(0);
    bw.forEach((w, i) => { albedo = albedo.add(cols[i].c.rgb.mul(w)); rough = rough.add(cols[i].c.a.mul(w)); });
    albedo = albedo.mul(inv); rough = rough.mul(inv);
    // the macro map's slow brightness changes, and a wetter, darker tint where it says so
    albedo = albedo.mul(macro.r.mul(0.4).add(0.8)).mul(mix(vec3(1), vec3(0.88, 0.95, 0.86), smoothstep(0.55, 0.8, macro.g).mul(0.6)));
    const W = positionWorld, Tn = (k, ch) => texture(noiseTex, W.xz.sub(uniform(texOrigin)).div(k))[ch];
    // close detail: brightness broken up in patches a few metres across (and, on High, a finer grain under them), so
    // the ground under a low pass reads as ground rather than one smooth colour; it fades out by 700 m, where the
    // textures' own mean is all you see. One noise fetch on Balanced, two on High.
    const near = smoothstep(700, 150, dist);
    let grain = mix(float(0.8), float(1.18), Tn(6.5, "g"));
    if (two) grain = grain.mul(mix(float(0.9), float(1.08), Tn(1.7, "r")));
    albedo = albedo.mul(mix(float(1), grain, near));
    // surf: as the procedural ground (world/terrain.js), lines of foam run up the beach
    const hh = W.y, brk = Tn(41, "r"), brk2 = Tn(13, "g");
    const ph = fract(hh.mul(-0.45).add(seaU.uTime.mul(0.13)).add(brk.mul(0.8)));
    const wash = smoothstep(-0.3, 0, hh).mul(smoothstep(0.05, 0.35, hh).oneMinus()).mul(smoothstep(0.5, 0.95, ph).mul(0.7).add(0.3)).mul(smoothstep(0.25, 0.55, brk2.add(brk.mul(0.3))));
    // wet sand darkens just above the water's edge
    const damp = smoothstep(0.6, -0.1, hh).mul(smoothstep(-1.5, -0.2, hh)).mul(0.35);
    albedo = mix(albedo.mul(float(1).sub(damp)), vec3(0.8, 0.84, 0.84), clamp(wash.mul(0.65), 0, 0.8));
    const m = new THREE.MeshStandardNodeMaterial({ metalness: 0 });
    m.colorNode = vec4(albedo, 1);
    m.roughnessNode = clamp(rough.mul(macro.b.mul(0.2).add(0.9)).sub(damp.mul(0.5)), 0.3, 1);
    if (normals) {
        // the sets' tangent-space normals (glTF's: +Y towards the image's top, which is -Z here), blended by weight,
        // strength 1 close up, fading out with distance (to a quarter at 400 m) before they can shimmer
        let nt = vec3(0);
        bw.forEach((w, i) => { nt = nt.add((bias ? texture(ARR.normal, cols[i].uv).bias(bias) : texture(ARR.normal, cols[i].uv)).depth(cols[i].layer).rgb.mul(2).sub(1).mul(w)); });
        nt = nt.mul(inv);
        const k = mix(float(1), float(0.25), smoothstep(40, 400, dist));
        const N = normalize(normalWorld), Tg = normalize(vec3(1, 0, 0).sub(N.mul(N.x))), B = normalize(vec3(0, 0, -1).sub(N.mul(N.z.negate())));
        const nW = normalize(N.add(Tg.mul(nt.x.mul(k))).add(B.mul(nt.y.mul(k))));
        m.normalNode = normalize(cameraViewMatrix.mul(vec4(nW, 0)).xyz);
    }
    m.afterLight = c => mix(c, abyss, smoothstep(0.5, 15, positionWorld.y.negate()));
    m.userData.ground = type;
    ARR.mats.set(key, m);
    return m;
}
const attributeVec = n => attribute(n, "vec4"), attributeVec2 = n => attribute(n, "vec2");

// ---------- the strips ----------
// asphalt and gravel strips, and the concrete apron, take the sets' colour, normal and roughness maps; repeat: how
// many metres one repeat of the strip's own UVs (one per 12 m) covers
export function stripMaps(kind) {
    const set = STRIP_SETS[kind];
    if (!set) return null;
    const id = m => CHOSEN.get(texId(set, m)) || texId(set, m);
    const c = getAsset(id("color")), n = getAsset(id("normal")), o = getAsset(id("orm"));
    if (!c || !n || !o) return null;
    const rep = 12 / GROUND_SETS[set];
    for (const t of [c, n, o]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep, rep); t.anisotropy = 8; t.needsUpdate = true; }
    return { map: c, normalMap: n, roughnessMap: o };
}
export const wantStrips = () => Promise.all(Object.values(STRIP_SETS).flatMap(s => ["color", "normal", "orm"].map(m => wantTex(s, m))));
