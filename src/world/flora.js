import * as THREE from "three";
import { Fn, abs, attribute, cameraPosition, cameraViewMatrix, clamp, diffuseColor, dot, float, floor, fract, int, length, max, min, mix, normalize, smoothstep, specularColor, specularColorBlended, specularF90, step, texture, varying, vec2, vec3, vec4 } from "three/tsl";
import { uniform, uniformArray } from "../render/uniforms.js";
import { scene } from "../render/graphics.js";
import { shaped, together } from "../render/shapes.js";
import { SHADOWS, lightU, throughLeaf } from "../render/sky.js";
import { BLOOM, PLANTS, TIERS } from "../data/scenery.js";
import { blossomAt, brightness, conform, kit, leafGlow } from "./envkit.js";
import { PLANT_NAMES } from "./scatter.js";
import { assetUrl, getAsset } from "../assets.js";
import { LOOK_NEW } from "../render/surfaces.js";
import { inLandLight } from "../render/landlight.js";
import { FADE, LEAVES, ROW, fadeColor, fadeIn, fades, setFade, shownIn, uEye } from "../render/fade.js";
import { IMPOSTOR_GAIN, LEAF_THROUGH, TREE_TINTS } from "../data/surfaces.js";
import { Patches, culled } from "../render/culled.js";
import { cuts, leafFrame } from "../render/leaves.js";
import { pix } from "../render/pixels.js";
import { toCard } from "../render/tocard.js";
import { ENGINE } from "../render/engine.js";
import { atHome } from "./origin.js";
import { full, tier, tierOf } from "../render/tier.js";

// ---------- the plants: the Blender trees, drawn in batches, with impostors far away ----------
// Every plant of every island built is in one list per island (world/scatter.js placed them). Near the camera they are
// drawn as models: the full model (LOD0) within the tier's lod0, casting shadows on High, the decimated one (LOD1) out
// to its mesh distance (the palms: the full model again, out to the tier's whole distance). Each material (palm bark, fronds, coconuts, bark, leaves) is one BatchedMesh for every plant near and
// one for every plant in the middle distance, so all the plants in view cost nine draws (and five in the shadow pass)
// however many islands there are. Which plants are models is worked out again whenever the camera has moved 8 m, from
// a grid of 64 m cells round the camera. Beyond the mesh distance each plant is an impostor: one camera-facing quad
// showing a picture of the plant from the front or the side (blended by the angle you see it from), all of them one
// instanced mesh whose vertex shader drops those nearer than the mesh distance, too far, or thinned out with distance.
// (off: they were wanted and can't be had, so nothing need wait for them)
export const FL = { on: false, off: false, pools: null, imp: null, islands: new Set(), at: new THREE.Vector3(1e9, 0, 0), tier: "", full: false, stats: { near: 0, mid: 0, imp: 0 } };
const CELL = 64;
const uMesh = uniform(300), uWhole = uniform(200), uFar = uniform(8000), uDensity = uniform(1);
// The low plants (bushes, saplings, ferns) are models for a shorter way: LOW_REACH of the trees'. A bush is as few pixels high
// there as a tree is at the end of its own, and they are half of what grows
const LOW_REACH = 0.45, LOW = PLANT_NAMES.map(p => PLANTS[p].top < 7);
// what an instance's aN says of its kind (render: from where its picture shows): 1 no LOD1, 2 low, else 0
export const reachKind = k => NO_LOD1[k] ? 1 : LOW[k] ? 2 : 0;
const pictureFrom = (U, aN) => aN.lessThan(0.5).select(U.mesh, aN.lessThan(1.5).select(U.whole, U.mesh.mul(LOW_REACH)));
export const uGain = uniform(new THREE.Vector3(1, 1, 1));
// the impostors are hidden nearer than this (tests set it to see one up close; floraFrame sets it every frame)
export const setImpostorNear = m => { uMesh.value = m; uWhole.value = m; };

// ---------- pools: the plants drawn as models, near (LOD0, shadows on High) and middle (LOD1, no shadows) ----------
// A pool is a BatchedMesh per material (palm bark, fronds, coconuts, bark, leaves) holding every kind of plant, drawn
// with one multi-draw call each. add gives a handle for a plant put in, drop takes it out again. (Measured against an
// InstancedMesh per plant kind and material on WebGPU: the same frame time and draw count, so one way for both.)
// Plants with no LOD1 (the palms) are their full model in the middle band too, without shadows.
const CAP = { near: 3200, mid: 13000 };
// A crown that thins out by itself (render/leaves.js) is in the middle pool alone, near by too; only its wood has two models
export const thinned = K => K.lods[1] ? [...K.lods[0]].filter(([, g]) => g.attributes.aCard) : [];
export const bandGeometry = (K, lod, L) => { const own = thinned(K), is = new Set(own.map(([mk]) => mk)); return own.length && lod === K.lods[L] ? [...[...lod].filter(([mk]) => !is.has(mk)), ...(L ? own : [])] : [...lod]; };
// a whole tree's model at a level, on its own: [material, geometry] of its wood there and its one set of leaves (for the measuring tools)
export const modelAt = (K, L) => { const lod = K.lods[L] || K.lods[0], own = thinned(K), is = new Set(own.map(([mk]) => mk)); return [...[...lod].filter(([mk]) => !is.has(mk)), ...own]; };
function batchPool(band, L) {
    const meshes = new Map(), geo = new Map(), per = new Map(), patches = new Patches();
    PLANT_NAMES.forEach((p, pi) => { const K = kit(p); const lod = (!NO_LOD1[pi] && K.lods[L]) || K.lods[0]; for (const [mk, g] of bandGeometry(K, lod, L)) { if (!per.has(mk)) per.set(mk, []); per.get(mk).push([pi, g]); } });
    for (const [mk, list] of per) {
        conform(list.map(([, g]) => g));
        const v = list.reduce((s, [, g]) => s + g.attributes.position.count, 0), ix = list.reduce((s, [, g]) => s + g.index.count, 0);
        const bm = new THREE.BatchedMesh(CAP[band], v, ix, kit(PLANT_NAMES[list[0][0]]).mats.get(mk));
        // no per-plant culling: three.js would walk every plant of every batch in every pass, and the plants drawn as
        // models are only those round the camera anyway
        bm.sortObjects = false; bm.perObjectFrustumCulled = false; bm.frustumCulled = false;
        bm.receiveShadow = true; bm.name = `flora ${band} ${mk}`; bm.userData.live = 0; fades(bm.material);
        const ids = new Map(), parts = [], thin = list.some(([, g]) => g.attributes.aCard); bm.userData.thin = thin;
        for (const [pi, g] of list) { const id = bm.addGeometry(g); ids.set(pi, id); parts[id] = cuts(g); }
        culled(bm, patches, thin ? parts : null);
        meshes.set(mk, bm); geo.set(mk, ids);
        scene.add(bm); shaped(bm);
    }
    together([...meshes.values()]);
    return {
        meshes: [...meshes.values()],
        add(kind, m, leaf, wood, row) {
            const h = [];
            for (const [mk, bm] of meshes) {
                const gid = geo.get(mk).get(kind);
                if (gid === undefined) continue;
                if (bm.userData.live >= bm.maxInstanceCount) { FL.full = true; continue; }
                const id = bm.addInstance(gid);
                bm.userData.live++; bm.setMatrixAt(id, m); bm.setColorAt(id, fadeColor(bm.material.alphaTest > 0 ? leaf : wood, bm.userData.thin ? row + LEAVES : row));
                h.push([bm, id]);
            }
            return h;
        },
        drop(kind, h) { for (const [bm, id] of h) { bm.deleteInstance(id); bm.userData.live--; } },
        frame(shadows) { for (const bm of meshes.values()) { bm.visible = bm.userData.live > 0; bm.castShadow = shadows; } },
    };
}
function makePools() {
    return { near: batchPool("near", 0), mid: batchPool("mid", 1) };
}

// ---------- impostors ----------
// the ten pictures in one texture array (512 × 256 each: front view left, side view right). The albedo pictures
// (env.imp.<plant>) are the plants' plain base colour, scaled by each one's gain (src/data/scenery.js: imp where the
// impostors are lit by their normal pictures, impFlat where they aren't) in linear light, once here rather than per
// pixel drawn; the normal pictures (env.imp.<plant>.normal: the crown's normals in each
// view's own frame) are copied as they are
export const lookGain = (g, p, k) => { const m = LOOK_NEW && IMPOSTOR_GAIN[k] && IMPOSTOR_GAIN[k][p], l = LOOK_NEW && k === "imp" && !full("trees") && IMPOSTOR_GAIN.low[p]; return g && m ? g.map((v, i) => v * m[i] * (l ? l[i] : 1)) : g; };
const plantGain = (p, k) => lookGain(PLANTS[p] && (PLANTS[p][k] || PLANTS[p].imp), p, k);
// (names: the plants, in layer order; gainOf(p, gain): a plant's gain, or null for none; world/biomeflora.js makes
// its own for the streamed ground's plants). Unpacked and gone through in a worker (render/pixelwork.js farTrees); resolves to what impostorArray takes, null if a picture is missing
export async function impostorWork(suffix = "", gain = "imp", names = PLANT_NAMES, gainOf = plantGain) {
    const big = full("trees"), W = big ? 512 : 256, H = big ? 256 : 128, urls = await Promise.all(names.map(p => assetUrl("env.imp." + p + suffix)));
    if (urls.some(u => !u)) return null;
    // (and the pictures from above, two plants to a layer: the colours from their left halves, the normals from their
    // right; without all of them, none)
    let above = await Promise.all(names.map(p => assetUrl("env.imp." + p + ".top")));
    if (above.some(u => !u)) above = [];
    const gains = gain ? names.map(p => gainOf(p, gain) || [1, 1, 1]) : null;
    try { return { ...await pix({ what: "far", urls, above, side: suffix ? 1 : 0, gains: gains && (above.length ? [...gains, ...gains] : gains), W, H, levels: ENGINE.layerMips, stems: names.map(p => /palm/.test(p)) }), W, H, gain, n: names.length + Math.ceil(above.length / 2), tops: above.length ? names.length : 0 }; }
    catch (e) { console.warn(`scenery: a far tree's picture is missing (${e.message})`); return null; }
}
// both of a set: the colours, and the normals where the tier draws them and all are there
export async function impostorPictures(names, gainOf, normals) {
    const nrm = normals ? await impostorWork(".normal", false, names) : null, col = await impostorWork("", nrm ? "imp" : "impFlat", names, gainOf);
    return col && { col: await toCard(impostorArray(col)), nrm: nrm && await toCard(impostorArray(nrm)) };
}
export function impostorArray({ data, W, H, gain, n, tops, box, crown, high, mips }) {
    const t = new THREE.DataArrayTexture(data, W, H, n);
    t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.colorSpace = gain ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
    // (its levels made here, each tree as wide and as bright in all of them: render/cutout.js)
    if (mips) { t.generateMipmaps = false; t.mipmaps = [{ data, width: W, height: H }, ...mips]; } else t.generateMipmaps = true;
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.needsUpdate = true; t.userData.tops = tops; t.userData.box = box.map(v => new THREE.Vector2(...v)); t.userData.crown = crown.map(v => new THREE.Vector4(...v)); t.userData.high = high.map(v => new THREE.Vector4(...v));
    return t;
}
// a list of the pictures' as one uniform array, however many of a shader's steps read it (each array is a buffer of the
// graphics card's, and there are only so many to a stage)
const LISTS = new WeakMap();
const list = (arr, name, type) => { let L = LISTS.get(arr); if (!L) LISTS.set(arr, L = {}); return L[name] || (L[name] = uniformArray(arr.userData[name], type)); };
// a corner of a plant's card, no more of it than its pictures fill (and a hundredth and a pixel or so round them, for the
// soft edge): x from the middle and y from the foot, as shares of the square; its uv is (x + 0.5, y)
const cardCorner = (arr, layer, corner, d, size) => {
    const b = list(arr, "box", "vec2").element(int(layer.add(0.5))), pad = d.mul(0.0012).div(size).add(0.01);
    return vec2(corner.x.mul(2).mul(min(b.x.add(pad), 0.5)), corner.y.mul(min(b.y.add(pad), 1)));
};
// half the width of the square round a picture from above that its crown fills, as a share of it
const cardHalf = (arr, entry) => list(arr, "box", "vec2").element(int(entry.add(0.5))).x;
// the normal pictures are drawn where the tier asks for them and every one has arrived
const impNormalsWanted = () => !!tierOf(TIERS, "scenery", "trees").impostorNormals;
export const wantImpostors = () => impostorPictures(PLANT_NAMES, plantGain, impNormalsWanted());
function impostorMesh(P) {
    const info = getAsset("env.impostors"), arr = P.col, nArr = P.nrm;
    // each plant's quad size (m) and how far up its picture the plant stands
    const size = PLANT_NAMES.map(p => (info[p] && info[p].quad_width_m) || 10);
    const g = impostorGeometry(), m = impostorMaterial(arr, nArr, { mesh: uMesh, whole: uWhole, far: uFar, density: uDensity, gain: uGain, own: true });
    const mesh = new THREE.Mesh(g, m);
    mesh.frustumCulled = false; mesh.name = "flora impostors"; mesh.castShadow = false; mesh.receiveShadow = LOOK_NEW;
    scene.add(mesh);
    const shadow = impostorShadowMesh(mesh, arr, { mesh: uMesh, whole: uWhole, density: uDensity });
    return { mesh, geo: g, size, shadow, arr, nArr };
}
// ---------- the far plants' shadows (High) ----------
// The plants drawn as models cast shadows only within the tier's lod0; beyond it (the decimated models and the
// impostors) each plant casts its shadow as a card: its impostor's front picture, alpha-tested, standing upright and
// turned square to the sun, so at a low sun its shadow is the tree's long shadow. The cards are a second mesh over the
// impostors' own instances (no copy of them), drawn only into the far cascades of the sun's shadow (render/sky.js:
// they are on SHADOW_LAYER, which only cascades 2–4 see, and no camera), between the main camera's distance `near`
// and SHADOWS.far, thinned as the impostors are. On Balanced (one shadow box round the aircraft) they are off.
export const SHADOW_LAYER = 7;
export { uEye };
// (the material alone, for an owner of many meshes: world/epicland.js's chunks. U.thin: its own thinning, as its impostors')
export function impostorShadowMaterial(arr, U) {
    const aP = attribute("aP", "vec4"), aQ = attribute("aQ", "vec4"), corner = attribute("position", "vec3");
    const C = aP.xyz, d = length(uEye.sub(C)), from = pictureFrom(U, attribute("aN", "float")).sub(3);
    // (a tree on its way out: its shadow shrinks away, for noise would flicker in a map drawn now and then)
    const share = keptShare(U, d, aQ.w), show = step(from, d).mul(step(d, SHADOWS.uFar)).mul(step(1e-3, share)).mul(corner.z.oneMinus());
    const sv = normalize(vec2(lightU.uSunDir.x, lightU.uSunDir.z).add(vec2(1e-4, 0))), right = vec3(sv.y, 0, sv.x.negate());
    const m = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide, alphaTest: 0.5 });
    // (a card not shown collapses to a point far below)
    const at = cardCorner(arr, aQ.x, corner, d, aP.w), big = aP.w.mul(share.sqrt());
    // (standing in the plant's middle, it would cut the plant's own picture into a light half and a dark one: so it leans back
    // along the sun's rays, behind the crown. Its shadow on the ground stays where it was: never leaning so far as to go under)
    const sL = max(length(vec2(lightU.uSunDir.x, lightU.uSunDir.z)), 0.05), lean = min(float(0.65).div(sL), float(0.5).div(max(lightU.uSunDir.y, 0.02))).mul(at.y).mul(big);
    m.positionNode = C.add(right.mul(at.x.mul(big))).add(vec3(0, at.y.mul(big), 0)).sub(lightU.uSunDir.mul(lean)).mul(show).add(vec3(0, -1e4, 0).mul(show.oneMinus()));
    const u = varying(vec2(at.x.add(0.5), at.y)), a = texture(arr, vec2(u.x.mul(0.5), u.y.oneMinus())).depth(int(varying(aQ.x).add(0.5))).a;
    m.colorNode = vec4(0, 0, 0, a);
    return m;
}
export function impostorShadowMesh(imp, arr, U, m = impostorShadowMaterial(arr, U)) {
    const me = new THREE.Mesh(imp.geometry, m);
    me.name = imp.name + " shadows"; me.frustumCulled = imp.frustumCulled; me.castShadow = true; me.receiveShadow = false; me.layers.set(SHADOW_LAYER);
    // a child of the impostors: hidden with them
    imp.add(me);
    return me;
}
// whether the far plants cast shadows now: High's cascades are the sun's shadow
// (?nofarshadows leaves them out, to compare)
const NO_FAR = typeof location !== "undefined" && /[?&]nofarshadows\b/.test(location.search);
export const farShadows = () => !!SHADOWS.csm && !NO_FAR;

// one quad, instanced: every impostor is one instance of it
export function impostorGeometry() {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0, -0.5, 0, 1, 0.5, 0, 1, 0.5, 1, 1, -0.5, 1, 1], 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1], 2));
    g.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]);
    g.instanceCount = 0;
    return g;
}
// How much of a far tree shows (0 to 1). With distance they thin out from all of them to the share U.rest, and at the end of an owner's
// reach (U.end) to none; a tree's own number, keep, says when it goes, and over KEPT of that way it dissolves (render/fade.js), where
// it stood there whole in one frame and was gone in the next. Where the thinning rests every tree is all there or all gone: none
// stands half dissolved for good. U.density: the share there is at all, near or far (the same for the models: floraFrame)
// Without U.thin, U.rest: all of them within 1 km of the camera, 40% from 4 km
export const KEPT = 0.12;
const going = (left, rank) => clamp(left.mul(1 + KEPT).sub(rank).div(KEPT), 0, 1);
function keptShare(U, d, keep) {
    const rest = U.thin ? U.rest : 0.4, thin = U.thin ? U.thin(d) : float(1).sub(smoothstep(1000, 4000, d).mul(0.6)), k = keep.div(U.density);
    const goes = going(thin.sub(rest).div(1 - rest), k.sub(rest).div(1 - rest)), stays = U.end ? going(U.end(d), k.div(rest)) : float(1);
    return k.lessThan(rest).select(stays, goes).mul(step(k, 1));
}
// ---------- a far tree seen from above ----------
// An upright card seen from above is edge-on: a wood under the aircraft was a fan of slanted strips. Each far plant has a second
// card lying flat at the height of its crown, with the picture from above (arr's and nArr's further layers, arr.userData.tops
// of them in). By how steeply it is looked down on (the sine of that angle), pixel by pixel: the flat card comes in over FLAT
// (not flatter than that: it would be a streak), and the upright one goes over UPRIGHT, when the flat one covers as much as the
// tree did seen level: a narrow crown's is widened for that (render/pixelwork.js farTrees), over WIDEN, for a widened card seen
// flat was a smear
const FLAT = [0.27, 0.55], UPRIGHT = [0.76, 0.9], WIDEN = [0.45, 0.7];
// the impostors' material: pictures arr (and normal pictures nArr, or null), and the uniforms U { mesh, whole, far,
// density, gain } that say where they show. Each instance: aP (x, y, z, quad size), aQ (picture, yaw, tint, keep),
// aN (1 for a kind with no LOD1: shown from `whole` instead of `mesh`), and with U.own aL (plantColour(): what its leaves
// and its wood are multiplied by, the same as its model's)
export function impostorMaterial(arr, nArr, U) {
    const { far: uFar, gain: uGain } = U;
    const aP = attribute("aP", "vec4"), aQ = attribute("aQ", "vec4"), corner = attribute("position", "vec3");
    // aP: x, y, z, quad size; aQ: picture (plant), yaw, tint, keep
    const C = aP.xyz, toCam = cameraPosition.sub(C), d = length(toCam), v = normalize(vec2(toCam.x, toCam.z));
    // shown from where the plant stops being a model (palms sooner: aN is 1 for a kind with no LOD1), let in pixel by pixel
    // over the last stretch before it (render/fade.js)
    const aN = attribute("aN", "float"), from = pictureFrom(U, aN), shows = (min(fadeIn(d, from), min(keptShare(U, d, aQ.w), clamp(uFar.sub(d).div(uFar.mul(0.08)), 0, 1))));
    const right = vec3(v.y, 0, v.x.negate()), tops = arr.userData.tops | 0, top = corner.z;
    // (the crown's middle above the foot, m; and how steeply the eye looks down on it)
    const lift = list(arr, "high", "vec4").element(int(aQ.x.add(0.5))).x.mul(aP.w), steep = toCam.y.sub(lift).div(max(d, 1));
    const flatIn = tops ? smoothstep(FLAT[0], FLAT[1], steep) : float(0), upright = tops ? smoothstep(UPRIGHT[0], UPRIGHT[1], steep).oneMinus() : float(1);
    const part = mix(upright, flatIn, top);
    const show = step(from.mul(1 - FADE), d).mul(step(1e-3, shows)).mul(step(1e-3, part));
    const side0 = cardCorner(arr, aQ.x, corner, d, aP.w);
    // (the flat card: x and, the picture's up being the plant's -z, -z from its middle, as shares of the square; turned as the plant is)
    const half = tops ? min(cardHalf(arr, aQ.x.add(tops)).add(d.mul(0.0012).div(aP.w)).add(0.01), 0.5) : float(0);
    const flat = vec2(corner.x, corner.y.sub(0.5)).mul(half.mul(2)), cy = aQ.y.cos(), sy = aQ.y.sin(), fx = flat.x, fz = flat.y.negate();
    const at = mix(side0, flat, top), vUv = varying(mix(vec2(side0.x.add(0.5), side0.y), flat.add(0.5), top));
    const stood = C.add(right.mul(side0.x.mul(aP.w))).add(vec3(0, side0.y.mul(aP.w), 0));
    const grow = tops ? list(arr, "box", "vec2").element(int(aQ.x.add(tops + 0.5))).y : float(1);
    const lain = C.add(vec3(fx.mul(cy).add(fz.mul(sy)), 0, fz.mul(cy).sub(fx.mul(sy))).mul(aP.w.mul(mix(float(1), grow, smoothstep(WIDEN[0], WIDEN[1], steep))))).add(vec3(0, lift, 0));
    const pos = mix(stood, lain, top).mul(show).add(cameraPosition.mul(show.oneMinus()).sub(vec3(0, 1e4, 0).mul(show.oneMinus())));
    // which picture: the front where you look at the plant's front or back, the side where you look across it
    const fwd = vec2(aQ.y.sin(), aQ.y.cos()), cf = dot(v, fwd), side = vec2(fwd.y, fwd.x.negate()), cs = dot(v, side);
        // (two plants' pictures from above share a layer, after the others: the left square and the right)
    const pair = floor(aQ.x.add(0.5).div(2)), layerAt = mix(aQ.x, pair.add(tops), top), halfAt = aQ.x.sub(pair.mul(2)).add(0.25).floor().mul(0.5);
    // (what is the same all over a card goes to the pixels packed: a shader may hand on 16 values, and an island's woods,
    // with its light and haze, were over that and not drawn at all)
    const vA = varying(vec4(shows, part, mix(smoothstep(0.45, 0.8, abs(cf)), float(1), top), top)), vB = varying(vec4(step(cf, 0).mul(top.oneMinus()), step(cs, 0), layerAt, halfAt));
    const vQ = varying(vec3(aQ.y.cos(), aQ.y.sin(), aQ.z));
    const vIn = vA.x, vPart = vA.y, vFront = vA.z, vTop = vA.w, vFlipF = vB.x, vFlipS = vB.y, vLayer = vB.z, vHalf = vB.w;
    const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.9, metalness: 0, side: THREE.DoubleSide, alphaTest: 0.5 });
    m.positionNode = pos;
    m.maskNode = shownIn(min(vIn, vPart));
    const pick = (A, flipNormal) => Fn(() => {
        const u = vUv, layer = int(vLayer.add(0.5));
        const uf = mix(u.x, u.x.oneMinus(), vFlipF).mul(0.5).add(vHalf.mul(vTop)), us = mix(u.x, u.x.oneMinus(), vFlipS).mul(0.5).add(0.5);
        let a = texture(A, vec2(uf, u.y.oneMinus())).depth(layer), b = texture(A, vec2(us, u.y.oneMinus())).depth(layer);
        // a normal picture seen mirrored (from the plant's back, or its other side) has its x the other way round
        if (flipNormal) { a = vec4(mix(a.x, a.x.oneMinus(), vFlipF), a.yzw); b = vec4(mix(b.x, b.x.oneMinus(), vFlipS), b.yzw); }
        return mix(b, a, vFront);
    })();
    const look = pick(arr, false);
    // the pictures are the plants' plain colour: lit like the trees (the gain brings each to its model's mean colour)
    // (the leaves are what is greener than it is red, or a flame tree's red: they and the wood each have the tree's own
    // colour. One in flower, its blossom in clumps as its model has them (envkit.js blossomAt): only on what is surely a
    // leaf, not the moss on its bark)
    const vL = U.own ? varying(attribute("aL", "vec4")) : null, gr = look.g.div(max(look.r, 0.001)), petals = vL ? step(3, vL.x) : 0;
    const leafy = vL ? max(smoothstep(mix(1.1, 1.15, petals), mix(1.35, 1.4, petals), gr), smoothstep(0.5, 0.62, gr).oneMinus()) : null;
    const lit = look.rgb.mul(uGain);
    let own = vL ? vL.xyz : null;
    if (vL) {
        // (the blossom's clumps by the place on the card and the tree's own number; red over 3 in vL: in flower)
        const q = vec3(vUv.x.mul(7).add(vQ.z.mul(37)), vUv.y.mul(6), vUv.x.mul(4).sub(vUv.y.mul(3)));
        const flower = blossomAt(q, fract(floor(q.x.mul(2.3)).mul(0.371).add(floor(q.y.mul(2.3)).mul(0.557))), BLOOM.farCover);
        own = mix(vL.xyz, mix(vec3(1), vL.xyz.mul(brightness(lit)).div(max(lit, vec3(0.001))), flower).mul(BLOOM.farDim), petals);
    }
    m.colorNode = vec4(lit.mul(vL ? mix(vec3(vL.w), own, leafy) : mix(0.9, 1.15, vQ.z)), 1);
    // a far crown lets less sun through than a near leaf: it is mostly the inside of the crown
    // (in the shadow of the hills it doesn't)
    const sunny = inLandLight(m, C, false, true);
    m.emissiveNode = leafGlow(0.3).mul(sunny);
    m.opacityNode = look.a;
    const toCamN = vec3(v.x, 0, v.y);
    if (nArr) {
        // High: the crown's own normals, from the picture's frame (x right, y up, z towards the viewer) to the world,
        // so the far trees are rounded and lit from the sun's side like the near ones
        const n = pick(nArr, true).xyz.mul(2).sub(1), rgt = vec3(v.y, 0, v.x.negate());
        // (from above: x right, the picture's up -z, towards the viewer up, in the plant's own frame)
        const tc = vQ.x, ts = vQ.y, above = vec3(n.x.mul(tc).sub(n.y.mul(ts)), n.z, n.y.mul(tc).negate().sub(n.x.mul(ts)));
        const nW = normalize(mix(rgt.mul(n.x).add(vec3(0, 1, 0).mul(n.y)).add(toCamN.mul(n.z)), above, vTop));
        m.normalNode = normalize(cameraViewMatrix.mul(vec4(nW, 0)).xyz);
    } else {
        // Balanced: a canopy is lit mostly from above: the normal leans only a little towards the camera, or a tree
        // with the sun behind it would go black against the sky
        let nW = normalize(vec3(v.x.mul(0.35), 1, v.y.mul(0.35)));
        if (LOOK_NEW) {
            // That alone is right at one hour only: a flat mirror of the blue sky above, and dark when the sun is low. So the
            // crown is half round too (by the place on the card: no picture to read), the sun comes through its far side as
            // through the models' leaves, and it mirrors half as much, its leaves facing every way
            const hi = list(arr, "high", "vec4").element(int(aQ.x.add(0.5))), cr = list(arr, "crown", "vec4").element(int(aQ.x.add(0.5)));
            const off = mix(cr.y.mul(vFlipS.mul(-2).add(1)), cr.x.mul(vFlipF.mul(-2).add(1)), vFront), wide = mix(cr.w, cr.z, vFront);
            // (kept within bounds here at each pixel: at the card's four corners it would lose the crown's middle)
            const x = clamp(varying(at.x.sub(off).div(wide)), -1.2, 1.2), y = clamp(varying(at.y.sub(mix(hi.y, hi.x, vFront)).div(mix(hi.w, hi.z, vFront))), -1.2, 1.2).mul(0.8);
            nW = normalize(nW.add(normalize(vec3(v.y, 0, v.x.negate()).mul(x).add(vec3(0, y, 0)).add(toCamN.mul(0.6)))));
            m.emissiveNode = m.emissiveNode.add(throughLeaf(nW, LEAF_THROUGH).mul(diffuseColor.rgb).mul(sunny));
            const was = m.setupSpecular;
            m.setupSpecular = function () { was.call(this); for (const s of [specularColor, specularColorBlended]) s.assign(s.mul(0.5)); specularF90.assign(0.5); };
        }
        // (from above: a dome)
        const q = vUv.sub(0.5).mul(1.6), tc = vQ.x, ts = vQ.y;
        const dome = normalize(vec3(q.x.mul(tc).sub(q.y.mul(ts)), 1, q.y.mul(tc).negate().sub(q.x.mul(ts))));
        nW = normalize(mix(nW, dome, vTop));
        m.normalNode = normalize(cameraViewMatrix.mul(vec4(nW, 0)).xyz);
    }
    return m;
}
// Before a geometry is given new lists: the graphics card's copies of the old ones are let go. three.js does that only when a geometry is
// disposed of; a list merely replaced stays there until the browser happens to clear it up (5 MB for a forest, at every new tile of ground)
export const freeBuffers = g => g.dispose();
// every island's plants into the one impostor list
function rebuildImpostors() {
    const I = FL.imp, own = [...FL.islands].filter(is => !is.ownImpostors), n = own.reduce((s, is) => s + is.flora.n, 0);
    const P = new Float32Array(Math.max(1, n) * 4), Qa = new Float32Array(Math.max(1, n) * 4), La = new Float32Array(Math.max(1, n) * 4);
    let k = 0;
    for (const is of own) {
        const F = is.flora;
        La.set(F.col, k * 4);
        for (let i = 0; i < F.n; i++, k++) {
            P[k * 4] = F.x[i]; P[k * 4 + 1] = F.y[i]; P[k * 4 + 2] = F.z[i]; P[k * 4 + 3] = I.size[F.kind[i]] * F.s[i];
            Qa[k * 4] = F.kind[i]; Qa[k * 4 + 1] = F.yaw[i]; Qa[k * 4 + 2] = F.tint[i]; Qa[k * 4 + 3] = F.keep[i];
        }
    }
    freeBuffers(I.geo);
    I.geo.setAttribute("aP", new THREE.InstancedBufferAttribute(P, 4));
    I.geo.setAttribute("aQ", new THREE.InstancedBufferAttribute(Qa, 4)); I.geo.setAttribute("aL", new THREE.InstancedBufferAttribute(La, 4));
    const N = new Float32Array(Math.max(1, n)); let j = 0;
    for (const is of own) for (let i = 0; i < is.flora.n; i++) N[j++] = reachKind(is.flora.kind[i]);
    I.geo.setAttribute("aN", new THREE.InstancedBufferAttribute(N, 1));
    I.geo.instanceCount = n;
    FL.stats.imp = n;
}

// ---------- islands ----------
// (ownImpostors: an owner whose far plants something else draws: the authored islands' chunks, world/epicland.js, which
// also give their plants' middle height, midY, and how far off they are models, reach)
// L: world/scatter.js's lists (col: its plants' colours, plantColour(), where an owner has its own); the island keeps them in typed arrays with a 64 m cell index
export function floraAdd(is, L) {
    const n = L.x.length, F = { n, x: Float32Array.from(L.x), y: Float32Array.from(L.y), z: Float32Array.from(L.z), s: Float32Array.from(L.s), yaw: Float32Array.from(L.yaw), lx: Float32Array.from(L.lx), lz: Float32Array.from(L.lz), kind: Uint8Array.from(L.kind), keep: Float32Array.from(L.keep), tint: Float32Array.from(L.tint), band: new Int8Array(n).fill(2), ids: new Array(n) };
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (let i = 0; i < n; i++) { x0 = Math.min(x0, F.x[i]); z0 = Math.min(z0, F.z[i]); x1 = Math.max(x1, F.x[i]); z1 = Math.max(z1, F.z[i]); }
    if (!n) { x0 = z0 = x1 = z1 = 0; }
    const cx = Math.max(1, Math.ceil((x1 - x0 + 1) / CELL)), cz = Math.max(1, Math.ceil((z1 - z0 + 1) / CELL)), cellOf = i => Math.floor((F.z[i] - z0) / CELL) * cx + Math.floor((F.x[i] - x0) / CELL);
    const order = Array.from({ length: n }, (_, i) => i).sort((a, b) => cellOf(a) - cellOf(b)), start = new Int32Array(cx * cz + 1);
    for (const i of order) start[cellOf(i) + 1]++;
    for (let c = 0; c < cx * cz; c++) start[c + 1] += start[c];
    Object.assign(F, { order: Int32Array.from(order), start, x0, z0, cx, cz, active: new Set(), col: L.col });
    if (!F.col) { F.col = new Float32Array(n * 4); for (let i = 0; i < n; i++) plantColour(F.kind[i], F.tint[i], F.col, i * 4); }
    is.flora = F;
    FL.islands.add(is);
    if (FL.on && !is.ownImpostors) rebuildImpostors();
    FL.at.set(1e9, 0, 0);
}
export function floraDrop(is) {
    const F = is.flora;
    if (!F) return;
    for (const i of F.active) setBand(F, i, 2);
    FL.islands.delete(is);
    is.flora = null;
    if (FL.on && !is.ownImpostors) rebuildImpostors();
}
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color(), _w = new THREE.Color(), _e = new THREE.Euler();
const Y = new THREE.Vector3(0, 1, 0);
// a plant in flower now and then (src/data/scenery.js BLOOM), by its own number: 0 not, else 1 + its colour's place in the list
const BLOOMS = Object.values(BLOOM.colours), BLOOM_K = PLANT_NAMES.map(p => PLANTS[p].flower ? 1 + Object.keys(BLOOM.colours).indexOf(PLANTS[p].flower) : 0);
export const bloomOf = (kind, tint) => tint > 1 - BLOOM.share ? BLOOM_K[kind] : 0;
// What a plant's own colour is multiplied by, into out at o: its leaves (three: its tint, src/data/surfaces.js TREE_TINTS,
// yellower or darker, never two neighbours the same; or its flowers'), then its wood (one). Its models and its far picture
// are given the same, so it keeps its colour from near to far. (stand: what the leaves of the trees round it are multiplied by)
export function plantColour(kind, tint, out, o = 0, stand = null) {
    const fl = bloomOf(kind, tint), t = tint;
    if (fl) for (let c = 0; c < 3; c++) out[o + c] = BLOOMS[fl - 1][c];
    else if (stand) for (let c = 0; c < 3; c++) out[o + c] = stand[c];
    else if (LOOK_NEW) { const u = t * 2, a = TREE_TINTS[u < 1 ? 0 : 1], b = TREE_TINTS[u < 1 ? 1 : 2], f = u < 1 ? u : u - 1; for (let c = 0; c < 3; c++) out[o + c] = a[c] + (b[c] - a[c]) * f; }
    else { out[o] = 0.86 + t * 0.2; out[o + 1] = 0.9 + t * 0.14; out[o + 2] = 0.86 + (1 - t) * 0.1; }
    out[o + 3] = 0.88 + 0.2 * t;
    return out;
}
// move plant i of island F to band b (0 near, 1 middle, 2 not drawn as a model, 3 near and middle at once: one fading into
// the other). BITS: the pools a band is in
export const BITS = [1, 2, 0, 3];
function setBand(F, i, b) {
    const old = F.band[i];
    if (old === b) return;
    const P = FL.pools, was = BITS[old], is = BITS[b], H = F.ids[i] || (F.ids[i] = [null, null]), kind = F.kind[i];
    if (was & ~is & 1) { P.near.drop(kind, H[0]); H[0] = null; FL.stats.near--; }
    if (was & ~is & 2) { P.mid.drop(kind, H[1]); H[1] = null; FL.stats.mid--; }
    F.band[i] = b;
    if (!is) { F.active.delete(i); F.ids[i] = null; return; }
    F.active.add(i);
    if (!(is & ~was)) return;
    _q.setFromAxisAngle(Y, F.yaw[i]); _q2.setFromEuler(_e.set(F.lx[i], 0, F.lz[i])); _q.premultiply(_q2);
    _m.compose(_p.set(F.x[i], F.y[i], F.z[i]), _q, _s.setScalar(F.s[i]));
    _c.fromArray(F.col, i * 4);
    _w.setScalar(F.col[i * 4 + 3]);
    const whole = NO_LOD1[kind];
    if (is & ~was & 1) { H[0] = P.near.add(kind, _m, _c, _w, whole ? ROW.none : ROW.near); FL.stats.near++; }
    if (is & ~was & 2) { H[1] = P.mid.add(kind, _m, _c, _w, F.reach ? (whole ? ROW.isleWhole : LOW[kind] ? ROW.isleLow : ROW.isleMid) : whole ? ROW.whole : LOW[kind] ? ROW.low : ROW.mid); FL.stats.mid++; }
}
// palms have no LOD1 worth drawing (decimated, their fronds go thin and half of them vanish): they are the full model
// out to the tier's `whole` (shadows only within lod0, like the rest) and impostors beyond
export const NO_LOD1 = PLANT_NAMES.map(p => PLANTS[p].lod1 === false);
// a plant is put in its next band this much (m) before it shows there: its crown is wider than its root, and the bands are
// worked out only every 8 m
const SLACK = 22;
// (kinds whose leaves are in the middle pool)
let THIN = [];
// once a frame: which plants are models, at the camera's place (only once it has moved 16 m, or the tier changed)
export function floraFrame(cam) {
    if (!FL.on) return;
    const T = tierOf(TIERS, "scenery", "trees"), tierKey = tier("trees");
    uMesh.value = T.mesh; uWhole.value = T.whole; uFar.value = T.far; uDensity.value = T.density;
    // the far plants' shadows from where the near models' end
    uEye.value.copy(cam); if (atHome()) leafFrame(cam, T.lod0); FL.imp.shadow.visible = farShadows();
    if (FL.tier === tierKey && FL.at.distanceToSquared(cam) < 256) return;
    FL.at.copy(cam); FL.tier = tierKey;
    const near = T.lod0, R = Math.max(T.mesh, T.whole) + SLACK + 10;
    setFade(ROW.near, 0, near); setFade(ROW.mid, near, T.mesh); setFade(ROW.whole, 0, T.whole); setFade(ROW.low, near, T.mesh * LOW_REACH);
    // (the palms are the same model in both bands: nothing to fade)
    // Where the plants cast shadows it is the middle model that does, for the near ones too (there it is in the shadow alone:
    // render/fade.js hides it from the eye), out to where the cards' take over: so a tree's shadow, and how dark its own crown
    // is, stays the same all the way in, and costs a tenth of the full model's
    const cast = !!T.shadows;
    const bandAt = (k, d, F) => {
        const end = Math.min(F.reach || 1e9, NO_LOD1[k] ? T.whole : T.mesh) * (LOW[k] ? LOW_REACH : 1) + SLACK;
        if (NO_LOD1[k]) return d < near && !cast ? 0 : d < end ? 1 : 2;
        return d >= end ? 2 : d < near * (1 - FADE) - SLACK && !cast && !THIN[k] ? 0 : d < near + SLACK ? 3 : 1;
    };
    for (const is of FL.islands) {
        const F = is.flora, density = F.density || T.density;   // (F.density: an owner's own pictures', or a tree would be a model and no picture)
        if (F.reach) { setFade(ROW.isleMid, near, Math.min(F.reach, T.mesh)); setFade(ROW.isleWhole, 0, Math.min(F.reach, T.whole)); setFade(ROW.isleLow, near, Math.min(F.reach, T.mesh) * LOW_REACH); }
        // those that are models now: keep, move or drop them
        for (const i of [...F.active]) {
            const d = Math.hypot(F.x[i] - cam.x, F.y[i] - cam.y, F.z[i] - cam.z);
            setBand(F, i, F.keep[i] > density ? 2 : bandAt(F.kind[i], d, F));
        }
        // and the ones in the cells round the camera
        const c0 = Math.max(0, Math.floor((cam.x - R - F.x0) / CELL)), c1 = Math.min(F.cx - 1, Math.floor((cam.x + R - F.x0) / CELL));
        const r0 = Math.max(0, Math.floor((cam.z - R - F.z0) / CELL)), r1 = Math.min(F.cz - 1, Math.floor((cam.z + R - F.z0) / CELL));
        if (c0 > c1 || r0 > r1 || Math.abs(cam.y - (F.midY || 0)) > R + 200) continue;
        for (let rz = r0; rz <= r1; rz++) for (let cx = c0; cx <= c1; cx++) {
            const cell = rz * F.cx + cx;
            for (let o = F.start[cell]; o < F.start[cell + 1]; o++) {
                const i = F.order[o];
                if (F.band[i] < 2 || F.keep[i] > density) continue;
                const d = Math.hypot(F.x[i] - cam.x, F.y[i] - cam.y, F.z[i] - cam.z);
                if (d < R) setBand(F, i, bandAt(F.kind[i], d, F));
            }
        }
    }
    // a pool with nothing in it isn't drawn at all; the near plants cast shadows on High only (on Balanced the shadow
    // pass would draw them all again)
    FL.pools.near.frame(false); FL.pools.mid.frame(cast);
}
// every plant within R m of (x, z) that is drawn on this tier, for what is solid (src/solids.js): f(model, x, y, z, size, yaw, lean x, lean z)
export function floraNear(x, z, R, f) {
    if (!FL.on) return;
    const most = tierOf(TIERS, "scenery", "trees").density;
    for (const is of FL.islands) {
        const F = is.flora, density = F.density || most, c0 = Math.max(0, Math.floor((x - R - F.x0) / CELL)), c1 = Math.min(F.cx - 1, Math.floor((x + R - F.x0) / CELL)), r0 = Math.max(0, Math.floor((z - R - F.z0) / CELL)), r1 = Math.min(F.cz - 1, Math.floor((z + R - F.z0) / CELL));
        for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) for (let o = F.start[r * F.cx + c], e = F.start[r * F.cx + c + 1]; o < e; o++) {
            const i = F.order[o]; if (F.keep[i] <= density) f(PLANT_NAMES[F.kind[i]], F.x[i], F.y[i], F.z[i], F.s[i], F.yaw[i], F.lx[i], F.lz[i]);
        }
    }
}
// the kits and the impostors have arrived: start drawing
// (pictures: from wantImpostors)
export function floraStart(pictures) {
    if (FL.on) return true;
    if (PLANT_NAMES.some(p => !kit(p)) || !getAsset("env.impostors") || !pictures) return false;
    FL.normals = !!pictures.nrm;
    FL.pools = makePools(); THIN = PLANT_NAMES.map(p => thinned(kit(p)).length > 0);
    FL.imp = impostorMesh(pictures);
    FL.on = true;
    rebuildImpostors();
    FL.at.set(1e9, 0, 0);
    return true;
}
// one plant as an impostor on its own, drawn with the impostors' material (for tests: does it match the model?)
export function impostorProbe(kind, x, y, z, yaw = 0, I = FL.imp, noLod1 = NO_LOD1[kind], col = [1, 1, 1, 1]) {
    if (!FL.on) return null;
    const g = new THREE.InstancedBufferGeometry();
    for (const k of ["position", "uv"]) g.setAttribute(k, I.geo.attributes[k]);
    g.setIndex(I.geo.index);
    g.setAttribute("aP", new THREE.InstancedBufferAttribute(new Float32Array([x, y, z, I.size[kind]]), 4));
    g.setAttribute("aQ", new THREE.InstancedBufferAttribute(new Float32Array([kind, yaw, 0.5, 0]), 4));
    g.setAttribute("aN", new THREE.InstancedBufferAttribute(new Float32Array([noLod1 ? 1 : 0]), 1));
    g.setAttribute("aL", new THREE.InstancedBufferAttribute(new Float32Array(col), 4));
    g.instanceCount = 1;
    const m = new THREE.Mesh(g, I.mesh.material);
    m.frustumCulled = false;
    return m;
}
// how many draws the plants cost in the main view now (for tests): meshes with plants in them, and the impostors
export function floraDraws() { if (!FL.on) return 0; let n = 1; for (const band of ["near", "mid"]) for (const m of FL.pools[band].meshes) if (m.visible) n++; return n; }
