import * as THREE from "three";
import { attribute, cameraPosition, cameraViewMatrix, clamp, float, fract, int, length, luminance, max, mix, normalize, normalWorld, positionLocal, positionWorld, smoothstep, texture, vec2, vec3, vec4 } from "three/tsl";
import { uniform } from "../render/uniforms.js";
import { GROUND, GROUND_SETS, SLOTS, STRIP_SETS, TIERS } from "../data/scenery.js";
import { lin } from "../render/graphics.js";
import { floor, noiseTex, seaU, texOrigin } from "../render/sea.js";
import { EXPOSURE } from "../render/tone.js";
export { splatWeights } from "./splat.js";
import { assetUrl, getAsset, listedAsset, wantAsset } from "../assets.js";
import { pix } from "../render/pixels.js";
import { toCard } from "../render/tocard.js";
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
// loads the sets and builds the arrays; resolves true once the ground can be splatted, false if it can't
let building = null;
export function wantGround() {
    if (building) return building;
    return building = (async () => {
        try {
            ARR.state = "loading";
            const sets = groundSets(), tier = tierOf(TIERS, "scenery"), S = tier.ground.size, NS = Math.min(512, S);
            // (the normal maps only where the tier draws them, not on Balanced: a phone needn't fetch them). Unpacked in workers, render/pixelwork.js
            const url = async (s, m) => { const u = await assetUrl(await groundTexId(s, m)); if (!u) throw new Error("a ground texture is missing"); return u; };
            const [macro, ...done] = await Promise.all([wantAsset("env.tex.ground_macro"), ...sets.map(async s => pix({ what: "set", S, NS, urls: { color: await url(s, "color"), orm: await url(s, "orm"), normal: tier.ground.normals ? await url(s, "normal") : null } }))]);
            if (!macro) throw new Error("a ground texture is missing");
            const col = new Uint8Array(S * S * 4 * sets.length), nrm = done.every(d => d.nrm) ? new Uint8Array(NS * NS * 4 * sets.length) : null;
            done.forEach((d, i) => { col.set(d.col, i * S * S * 4); if (nrm) nrm.set(d.nrm, i * NS * NS * 4); });
            const arr = (data, size, srgb) => {
                const t = new THREE.DataArrayTexture(data, size, size, sets.length);
                t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.wrapS = t.wrapT = THREE.RepeatWrapping;
                t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8;
                if (srgb) t.colorSpace = THREE.SRGBColorSpace;
                t.needsUpdate = true;
                return t;
            };
            ARR.color = await toCard(arr(col, S, true), true); ARR.normal = nrm && await toCard(arr(nrm, NS, false), true);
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
// (and the mean colour of each, which the strips' own is worked out by, world/airfield.js)
export const wantStrips = () => Promise.all(Object.values(STRIP_SETS).flatMap(s => ["color", "normal", "orm"].map(async m => {
    const t = await wantTex(s, m);
    if (t && m === "color" && !t.userData.mean && t.userData.url) try { t.userData.mean = (await pix({ what: "mean", url: t.userData.url })).mean; } catch (e) { /* worked out there */ }
    return t;
})));
