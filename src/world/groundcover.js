// ---------- the ground cover, drawn: grass, wildflowers, ferns and reeds round the camera ----------
// docs/ARCHITECTURE.md ("Ground cover"). world/cover.js says which clumps stand in each lattice cell; this keeps the
// cells within the tier's radius of the camera, and of where it will be LEAD seconds on (a few new ones a frame, nearest
// first, each made once and whole; all dropped when the floating origin moves), and draws them: each kind that names a Blender model (assets/env/vegetation/) as that model,
// one instanced mesh for its full version near the camera and one for its decimated one beyond, once it has loaded;
// every other clump (and every model kind until then, or where the tier doesn't draw its model) with one instanced
// mesh of a shared clump of ten tapered blades, three of them with flower or seed heads, shaped per clump. In the
// vertex shader the clumps sway in the wind (a model by the sway weight and phase in its second UV set, blades
// stronger at the tip; gusts rolling across the field), the clumps thin out past the tier's `near` distance, each one
// left drawn wider so the ground stays covered, and shrink away towards the radius, the sparse ones first, so the
// edge of the cover never shows. Nothing is drawn when the camera is higher above the ground than the tier's ceiling.
// Drawing code: Math is fine here.
import { warmList } from "../render/warm.js";
import * as THREE from "three";
import { abs, atan, attribute, cameraPosition, cameraViewMatrix, clamp, cos, float, length, max, min, mix, normalize, pow, sin, smoothstep, sqrt, step, texture, uv, varying, vec3, vec4 } from "three/tsl";
import { uniform } from "../render/uniforms.js";
import { scene } from "../render/graphics.js";
import { seaU } from "../render/sea.js";
import { wantAsset } from "../assets.js";
import { inLandLight } from "../render/landlight.js";
import { LOOK_NEW } from "../render/surfaces.js";
import { uCover } from "./scanground.js";
import { BLADES, KINDS, TIERS } from "../data/groundcover.js";
import { GROUND_REF, KIND_NAMES, STRIDE, cellAt, cellCentre, cellCover } from "./cover.js";
import { WIND, leafGlow, windAt } from "./envkit.js";
import { keepCover } from "../render/cutout.js";
import { FADE, fadeOut, shownOut } from "../render/fade.js";
import { genRw, groundAt, land } from "./jobs.js";
import { atHome, frameNo } from "./origin.js";
import { HEIGHT } from "../data/terrain.js";
import { clumpOf } from "./blades.js";
import { tier as tierNow, tierOf } from "../render/tier.js";

// ?noenv (the tests' pages for other things) leaves the cover out, as it does the island scenery (world/scenery.js);
// ?nocover only the cover
const Q = typeof location !== "undefined" ? location.search : "";
export const GC = { tier: "", T: null, cells: new Map(), frameNo: -1, dirty: false, on: !/[?&](noenv|nocover)\b/.test(Q), mesh: null, models: [], stats: { cells: 0, clumps: 0, made: 0, ms: 0, hidden: false, reach: 0, byMesh: {} }, at: { x: 1e9, y: 0, z: 1e9 }, seen: { x: 1e9, y: 0, z: 1e9 }, pending: true };
const uR = uniform(95), uInner = uniform(50), uNear = uniform(20), uShare = uniform(0.3);
// how much of all that is drawn (under 1 where there is more than the tier's max: startFill), and how much wider the ones left may be
const uAll = uniform(1), uWiden = uniform(1.4), uLod0 = uniform(0);
const MODEL_OF = KIND_NAMES.map(k => KINDS[k].model || null);
// the models the tier draws
const tierModels = T => [...new Set(MODEL_OF.filter(m => m && (T.models === true || (Array.isArray(T.models) && T.models.includes(m)))))];

// the share of the clumps drawn at a distance d (m): all of them to `near`, down to `share` at (1 − fade) of the
// radius, none at the radius; and the part of that before the last fade (the clumps left there are drawn wider by
// 1 / √ of it). The same numbers on the CPU (which clumps go to the GPU) and in the shader (which of those show).
const clampN = (v, m) => Math.max(-m, Math.min(m, v));
const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function shareAt(T, d) {
    const inner = T.radius * (1 - T.fade), thin = 1 + (T.share - 1) * sstep(T.near, inner, d);
    return thin * (1 - sstep(inner, T.radius, d));
}

// ---------- the clump of blades ----------
// ten blades from a disc, each a tapered strip of two segments and a tip (five vertices, three triangles), leaning
// out from the middle; blades 0–2 carry a small head (two crossed quads) at the tip, its own across in side.w
function clumpGeometry() {
    const pos = [], side = [], lean = [], head = [], idx = [];
    let seed = 7;
    const r = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (let b = 0; b < 10; b++) {
        const a = b / 10 * Math.PI * 2 + r() * 0.6, rad = Math.sqrt(r()) * 0.9, bx = Math.cos(a) * rad, bz = Math.sin(a) * rad;
        // the blade faces a random way; it leans out from the middle, give or take
        const f = r() * Math.PI, sx = Math.cos(f), sz = Math.sin(f), la = a + (r() - 0.5) * 1.2, lx = Math.cos(la), lz = Math.sin(la), tall = 0.75 + r() * 0.25;
        const base = pos.length / 3;
        for (const [t, w] of [[0, 1], [0.5, 0.62]]) for (const s of [-1, 1]) { pos.push(bx, t * tall, bz); side.push(sx * s * w, sz * s * w, 0, 0); lean.push(lx, lz); head.push(0, 0, 0); }
        pos.push(bx, tall, bz); side.push(0, 0, 0, 0); lean.push(lx, lz); head.push(0, 0, 0);
        idx.push(base, base + 1, base + 3, base, base + 3, base + 2, base + 2, base + 3, base + 4);
        if (b < 3) {
            // the head: two crossed quads round the tip, flagged by side.z = 1
            for (const q of [0, 1]) {
                const h0 = pos.length / 3, ca = q ? 0 : 1, sa = q ? 1 : 0;
                for (const [u, v] of [[-1, -0.6], [1, -0.6], [1, 1], [-1, 1]]) { pos.push(bx, tall, bz); side.push(0, 0, 1, u); lean.push(lx, lz); head.push(u * ca, v, u * sa); }
                idx.push(h0, h0 + 1, h0 + 2, h0, h0 + 2, h0 + 3);
            }
        }
    }
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("aSide", new THREE.Float32BufferAttribute(side, 4));
    g.setAttribute("aLean", new THREE.Float32BufferAttribute(lean, 2));
    g.setAttribute("aHead", new THREE.Float32BufferAttribute(head, 3));
    g.setIndex(idx);
    g.instanceCount = 0;
    return g;
}

// the per-clump numbers (world/cover.js STRIDE): seven vec4s, one buffer, read through interleaved views; made
// larger (twice, or what is needed) when a refill needs more room
function instanceAttrs(g, cap) {
    const buf = new THREE.InstancedInterleavedBuffer(new Float32Array(cap * STRIDE), STRIDE);
    // (never DynamicDrawUsage: three.js sends such a buffer whole in every frame, changed or not; needsUpdate says when)
    ["aP", "aS", "aC", "aT", "aH", "aG", "aM"].forEach((n, i) => g.setAttribute(n, new THREE.InterleavedBufferAttribute(buf, 4, i * 4)));
    g.userData.buf = buf; g.userData.cap = cap;
    return buf;
}

// where a clump shows: its share by the camera's distance (thinning by its rank, then shrinking), how much wider the
// ones left are drawn, and the wind
// lod: 0 for a kind's full model, 1 for its decimated one, null where there is one alone. Near the tier's lod0 both are drawn, clump by
// clump: the decimated one is there, hidden in the full one, which then dissolves (render/fade.js). Whole cells changed there at once
const lodFade = (m, d, lod) => { if (lod === 0) m.maskNode = shownOut(varying(fadeOut(d, uLod0))); };
function common(lod = null) {
    const P = attribute("aP", "vec4"), S = attribute("aS", "vec4"), C = attribute("aC", "vec4"), Tt = attribute("aT", "vec4");
    const d = length(cameraPosition.sub(P.xyz));
    const thin = mix(float(1), uShare, smoothstep(uNear, uInner, d)).mul(uAll);
    const keep = thin.mul(smoothstep(uR, uInner, d));
    let show = clamp(keep.sub(C.w).mul(14), 0, 1); if (lod === 0) show = show.mul(step(d, uLod0)); else if (lod === 1) show = show.mul(step(uLod0.mul(1 - FADE), d));
    const widen = clamp(float(1).div(sqrt(max(thin, 0.05))), 1, uWiden);
    const cy = P.w.cos(), sy = P.w.sin();
    const rot = v => vec3(v.x.mul(cy).sub(v.z.mul(sy)), v.y, v.x.mul(sy).add(v.z.mul(cy)));
    // the wind (world/envkit.js windAt, the same as the bushes'): k how far this point moves (m at full sway), ph its
    // phase (the clump's, and a card's own for the models)
    const wind = windAt(P.x, P.z), windAt_ = (k, ph = Tt.w) => wind(k, ph);
    return { P, S, C, Tt, show, widen, rot, windAt: windAt_, d };
}

// a head's shape, cut out of its quad (q: across and up, -1 to 1; shape: data/groundcover.js HEADS' index) as an
// alpha: 0 a round head, 1 a daisy's rays round a yellow eye, 2 a cup of five petals round a dark eye, 3 a spike of
// florets narrowing to the top, 4 a seed head (a slim ellipse). Returns [the alpha, how much of the eye's colour]
function headShape(q, shape) {
    const r = length(q), a = atan(q.y, q.x);
    const is = k => float(1).sub(clamp(abs(shape.sub(k)).mul(4), 0, 1));
    const ray = abs(cos(a.mul(6))), lobe = abs(cos(a.mul(2.5)));
    const t = q.y.mul(0.5).add(0.5), spikeW = float(0.7).sub(t.mul(0.45)).mul(abs(sin(q.y.mul(13))).mul(0.35).add(0.65));
    // each shape's edge as a signed distance (inside > 0), then picked
    const round = float(0.85).sub(r);
    const rays = float(0.42).add(pow(ray, 0.7).mul(0.5)).sub(r);
    const cup = float(0.7).add(lobe.mul(0.22)).sub(r);
    const spike = min(spikeW.sub(abs(q.x)), float(0.95).sub(abs(q.y)));
    const seed = float(0.95).sub(length(vec3(q.x.div(0.42), q.y, 0)));
    const edge = round.mul(is(0)).add(rays.mul(is(1))).add(cup.mul(is(2))).add(spike.mul(is(3))).add(seed.mul(is(4)));
    const eye = float(1).sub(smoothstep(0.2, 0.3, r)).mul(is(1).add(is(2)));
    return [step(0, edge), eye];
}
function bladeMaterial() {
    const { P, S, C, Tt, show, widen, rot, windAt } = common();
    const H = attribute("aH", "vec4"), M = attribute("aM", "vec4"), base = attribute("position", "vec3"), sd = attribute("aSide", "vec4"), ln = attribute("aLean", "vec2"), hd = attribute("aHead", "vec3");
    const t = base.y, isHead = sd.z, h = S.x, w = S.y.mul(widen), shape = M.w;
    // a blade: its foot on the clump's disc, its sides tapering in, bending out along its lean as it rises
    const bend = t.mul(t).mul(S.z).mul(h);
    const halfW = h.mul(0.03).add(0.012).mul(float(1).sub(t.mul(0.35)));
    let local = vec3(base.x.mul(w).mul(0.5).add(sd.x.mul(halfW)).add(ln.x.mul(bend)), t.mul(h).mul(float(1).sub(S.z.mul(0.35).mul(t))), base.z.mul(w).mul(0.5).add(sd.y.mul(halfW)).add(ln.y.mul(bend)));
    // the heads: spikes and seed heads tall and slim, the rest as wide as they are tall
    const tall = shape.greaterThan(2.5), hs = vec3(tall.select(float(0.75), float(1.15)), tall.select(float(2.4), float(1.15)), tall.select(float(0.75), float(1.15)));
    local = local.add(hd.mul(hs).mul(S.w).mul(isHead));
    const pos = P.xyz.add(rot(local).add(windAt(t.mul(t).mul(h))).mul(show));
    const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.85, metalness: 0, side: THREE.DoubleSide, alphaTest: 0.5 });
    m.positionNode = pos;
    // the head's shape cut out of its quad (the blades are whole), and its eye
    const vq = varying(vec3(sd.w, hd.y.sub(0.2).div(0.8), isHead)), vs = varying(shape);
    const [cut, eye] = headShape(vq.xy, vs);
    m.opacityNode = mix(float(1), cut, vq.z);
    // dark at the foot, where the clump shades itself, to the lighter tip; the heads their own colour (a daisy's eye
    // yellow, a cup's dark, a spike lighter towards its top)
    const col = varying(mix(mix(C.xyz, Tt.xyz, pow(t, 0.8)).mul(t.mul(0.45).add(0.55)), H.xyz, isHead));
    const eyeCol = vs.lessThan(1.5).select(vec3(0.85, 0.55, 0.04), col.mul(0.18));
    const spikeLit = vs.greaterThan(2.5).select(vq.y.mul(0.2).add(0.95).mul(abs(sin(vq.y.mul(13))).mul(0.25).add(0.8)), float(1));
    m.colorNode = vec4(mix(col.mul(spikeLit), eyeCol, eye.mul(vq.z)).mul(uCover), 1);
    m.emissiveNode = leafGlow(0.6).mul(inLandLight(m, P.xyz, false, !GC.T.shadows));
    // lit as the ground is (the normal straight up, leaning a little with the blade), so a meadow and the ground under
    // it shade alike; the heads face the sky
    const nW = normalize(vec3(ln.x.mul(0.25).mul(t), 1, ln.y.mul(0.25).mul(t)));
    m.normalNode = normalize(cameraViewMatrix.mul(vec4(nW, 0)).xyz);
    return m;
}

// a kind drawn as its Blender model: scaled to the clump's height (its spread by the clump's width and how much wider
// the thinned-out clumps are drawn), swaying by the weight and phase in its second UV set, coloured by its pictures
// and vertex colours, the clump's tint and, by its kind's `ground`, the colour of the ground under it
function modelMaterial(src, modelH, lod) {
    const { P, S, show, widen, rot, windAt, d } = common(lod);
    const G = attribute("aG", "vec4"), M = attribute("aM", "vec4");
    const base = attribute("position", "vec3"), k = S.x.div(modelH), spread = S.y.mul(widen);
    const w1 = src.uv1 ? attribute("uv1", "vec2") : null;
    const sw = w1 ? w1.x : clamp(base.y.div(modelH), 0, 1).mul(clamp(base.y.div(modelH), 0, 1));
    const ph = w1 ? attribute("aT", "vec4").w.add(w1.y.mul(6.283)) : attribute("aT", "vec4").w;
    const local = vec3(base.x.mul(k).mul(spread), base.y.mul(k), base.z.mul(k).mul(spread));
    const pos = P.xyz.add(rot(local).add(windAt(sw.mul(S.x), ph)).mul(show));
    const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.95, metalness: 0, side: THREE.DoubleSide, alphaTest: 0.5 });
    m.positionNode = pos; lodFade(m, d, lod);
    const tex = src.map ? texture(src.map, uv()) : vec4(1);
    const vc = src.color ? attribute("color", src.color === 4 ? "vec4" : "vec3").xyz : vec3(1);
    // the model's own mean colour (assets/env/impostors/impostors.json mean_srgb, linear): the ground's colour over it
    // is what the clump is multiplied by to be the ground's colour on average
    const ref = vec3(...(src.mean || GROUND_REF));
    const ground = mix(vec3(1), clamp(G.xyz.div(ref), 0.3, 2), G.w);
    // a little darker at the root, where the clump shades itself (the pictures carry their own occlusion)
    const foot = sqrt(clamp(sw, 0, 1)).mul(0.25).add(0.75);
    m.colorNode = vec4(tex.rgb.mul(uCover).mul(varying(vc.mul(M.xyz).mul(ground).mul(foot))), 1);
    // the sun through the blades, petals and fronds (the cover has no bark or stones)
    m.emissiveNode = leafGlow(0.6).mul(inLandLight(m, P.xyz, false, !GC.T.shadows));
    if (src.map) m.opacityNode = keepCover(src.map, 1);
    // lit as the ground is: the normal straight up
    m.normalNode = normalize(cameraViewMatrix.mul(vec4(0, 1, 0, 0)).xyz);
    return m;
}

// a grass of single blades (world/blades.js): each as thick as it is, but never thinner than a pixel; lit half as the ground
// and half as itself, so a field shimmers as it bends; the sun comes through it
function bladesMaterial(mean, lod) {
    const { P, S, show, widen, rot, windAt, d } = common(lod), G = attribute("aG", "vec4"), M = attribute("aM", "vec4");
    const root = attribute("aRoot", "vec4"), off = attribute("position", "vec3"), side = attribute("aAcross", "vec2"), sway = attribute("aSway", "float");
    const h = S.x, wide = S.y.mul(widen).mul(0.36), half = max(root.w, d.mul(0.00048)).mul(widen);
    const local = vec3(root.x.mul(wide).add(off.x.mul(h)).add(side.x.mul(half)), off.y.mul(h), root.y.mul(wide).add(off.z.mul(h)).add(side.y.mul(half)));
    const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.62, metalness: 0, side: THREE.DoubleSide });
    m.positionNode = P.xyz.add(rot(local).add(windAt(sway.mul(h), attribute("aT", "vec4").w.add(root.z.mul(0.35)))).mul(show)); lodFade(m, d, lod);
    const ground = mix(vec3(1), clamp(G.xyz.div(vec3(...mean)), 0.4, 1.8), G.w.mul(0.6)), deep = smoothstep(0, 0.6, off.y).mul(0.62).add(0.38);
    m.colorNode = vec4(varying(attribute("aColor", "vec3").mul(M.xyz).mul(ground).mul(deep)).mul(uCover), 1);
    m.emissiveNode = leafGlow(0.75).mul(varying(deep)).mul(inLandLight(m, P.xyz, false, !GC.T.shadows));
    const n = varying(rot(attribute("normal", "vec3")));
    m.normalNode = normalize(cameraViewMatrix.mul(vec4(normalize(mix(vec3(0, 1, 0), n, 0.55)), 0)).xyz);
    return m;
}
function bladesGeometry(c) {
    const g = new THREE.InstancedBufferGeometry(), put = (k, a, n) => g.setAttribute(k, new THREE.Float32BufferAttribute(a, n));
    put("position", c.off, 3); put("aRoot", c.root, 4); put("aAcross", c.side, 2); put("normal", c.normal, 3); put("aColor", c.color, 3); put("aSway", c.sway, 1);
    g.setIndex(c.index); g.instanceCount = 0;
    return g;
}
function addBlades(name) {
    const T = GC.T, lods = [];
    for (const L of T.lod0 > 0 ? [0, 1] : [1]) {
        const c = clumpOf(name, L === 1), g = bladesGeometry(c); instanceAttrs(g, 512);
        lods.push({ L, slot: makeSlot(g, bladesMaterial(c.mean, T.lod0 > 0 ? L : null), `ground cover ${name} LOD${L}`, T.shadows) });
    }
    GC.models.push({ name, kinds: new Set(MODEL_OF.map((m, i) => m === name ? i : -1).filter(i => i >= 0)), lods });
    GC.dirty = true;
}

// ---------- the meshes ----------
function makeMesh(g, mat, name, shadows) {
    const me = new THREE.Mesh(g, mat);
    me.frustumCulled = false; me.name = name; me.castShadow = false; me.receiveShadow = shadows || LOOK_NEW;
    // drawn in whatever frame the game is in, like the streamed tiles (main.js hides the authored world far from home)
    me.userData.groundCover = true;
    scene.add(me);
    covers.push(me);
    return me;
}
// a mesh twice: the one drawn, and the one being filled (stepFill), with the same shape and material and their own copies
function makeSlot(g, mat, name, shadows) {
    const g2 = new THREE.InstancedBufferGeometry();
    for (const k in g.attributes) if (!g.attributes[k].isInterleavedBufferAttribute) g2.setAttribute(k, g.attributes[k]);
    g2.setIndex(g.index); g2.instanceCount = 0; instanceAttrs(g2, g.userData.cap);
    return { front: makeMesh(g, mat, name, shadows), back: makeMesh(g2, mat, name, shadows) };
}
// every mesh: the blades, then each model's full and decimated meshes, each with its other half
const allMeshes = () => [GC.mesh, ...GC.models.flatMap(m => m.lods.map(l => l.slot))].filter(Boolean).flatMap(s => [s.front, s.back]);
function setTier() {
    const tier = tierNow("grass");
    if (GC.tier === tier) return;
    dropAll();
    GC.tier = tier; GC.T = tierOf(TIERS, "groundcover", "grass");
    const T = GC.T;
    uR.value = T.radius; uInner.value = T.radius * (1 - T.fade); uNear.value = T.near; uShare.value = T.share; uWiden.value = T.widen; uAll.value = 1; uLod0.value = T.lod0 || 0;
    const g = clumpGeometry(); instanceAttrs(g, 2048);
    GC.mesh = makeSlot(g, bladeMaterial(), "ground cover", T.shadows);
    GC.models = [];
    for (const name of tierModels(T)) if (T.blades && BLADES[name]) addBlades(name); else Promise.all([wantAsset("env." + name), wantAsset("env.impostors")]).then(([gl, info]) => {
        if (gl && GC.tier === tier) try { addModel(name, gl, info && info[name] && info[name].mean_srgb); } catch (e) { console.warn(`ground cover: ${name} couldn't be used: ${e.message}`); }
    });
}
// The clumps share their pictures (flora.Grass, flora.Flowers: one atlas each, the same in every file): the first
// file's colour picture is kept by its material's name and drawn for all of them; every file's other pictures (the
// ground cover reads only the colour) and later files' copies are let go
const MAPS = new Map();
function sharedMap(mat) {
    const name = mat.name || "", have = MAPS.get(name), keep = have || mat.map || null;
    if (!have && keep) MAPS.set(name, keep);
    for (const k of ["map", "normalMap", "roughnessMap", "metalnessMap", "aoMap"]) {
        const t = mat[k];
        if (t && t !== keep && !t.userData.coverKeep) { t.dispose(); if (t.image && t.image.close) t.image.close(); }
    }
    if (keep) keep.userData.coverKeep = true;
    return keep;
}
// a model's level of detail (0, 1) from its glTF: the mesh under <name>_LOD<n>, in the model's own frame, with its
// first and second UV sets and vertex colours, and its material
function lodOf(gl, name, L) {
    const root = gl.scene;
    root.updateMatrixWorld(true);
    let node = null;
    root.traverse(o => { if (!node && o.name === `${name}_LOD${L}`) node = o; });
    let mesh = null;
    if (node) node.traverse(o => { if (!mesh && o.isMesh) mesh = o; });
    if (!mesh) return null;
    const src = mesh.geometry, g = new THREE.InstancedBufferGeometry();
    const pos = src.attributes.position.clone();
    const top = root.children.length === 1 ? root.children[0] : root;
    pos.applyMatrix4(new THREE.Matrix4().copy(top.matrixWorld).invert().multiply(mesh.matrixWorld));
    g.setAttribute("position", pos);
    for (const k of ["uv", "uv1", "color"]) if (src.attributes[k]) g.setAttribute(k, src.attributes[k]);
    g.setIndex(src.index); g.instanceCount = 0;
    g.computeBoundingBox();
    return { g, map: sharedMap(mesh.material), uv1: !!src.attributes.uv1, color: src.attributes.color ? src.attributes.color.itemSize : 0 };
}
// a model kind's meshes once its model is in (LOD0 near the camera when the tier has a lod0 distance, LOD1 beyond):
// the clumps of every kind that names it move over to it
const lin = v => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
function addModel(name, gl, mean) {
    const T = GC.T, lods = [];
    for (const L of T.lod0 > 0 ? [0, 1] : [1]) {
        const l = lodOf(gl, name, L) || lodOf(gl, name, 0);
        if (!l) continue;
        const modelH = Math.max(0.1, l.g.boundingBox.max.y);
        if (mean) l.mean = mean.map(lin);
        instanceAttrs(l.g, 512);
        lods.push({ L, slot: makeSlot(l.g, modelMaterial(l, modelH, T.lod0 > 0 ? L : null), `ground cover ${name} LOD${L}`, T.shadows) });
    }
    if (!lods.length) return;
    const kinds = new Set(MODEL_OF.map((m, i) => m === name ? i : -1).filter(i => i >= 0));
    GC.models.push({ name, kinds, lods });
    GC.dirty = true;
}
function dropAll() {
    for (const me of allMeshes()) { scene.remove(me); me.geometry.dispose(); me.material.dispose(); }
    GC.mesh = null; GC.models = []; GC.cells.clear(); GC.dirty = true; GC.stats.clumps = 0; job = null;
}

// ---------- the cells ahead, made in a worker ----------
// In flight the cells on the way are asked of a Web Worker (world/coverworker.js), some at a time, nearest first, and are there before they
// come within the radius; one still missing within half of it (and every one where there is no worker, or out of the home sea, where the streamed
// ground's settlements are known on this side alone) is made here, within the frame's budget. The same clumps either way.
const CW = { w: null, off: typeof Worker === "undefined" || /[?&]nocoverworker\b/.test(Q), asked: new Map(), id: 0, land: null, gen: null, made: 0 }, ASK = 16;
export const COVER_WORKER = CW;
function coverWorker() {
    if (CW.off) return null;
    if (!CW.w) try {
        CW.w = new Worker(new URL("./coverworker.js", import.meta.url), { type: "module" });
        const fail = why => { console.warn("ground cover: the worker failed, making it here:", why); CW.off = true; CW.w.terminate(); CW.w = null; CW.asked.clear(); };
        CW.w.onerror = e => { e.preventDefault && e.preventDefault(); fail(e.message || "worker error"); };
        CW.w.onmessage = ({ data: m }) => {
            const q = [...CW.asked.values()].find(q => q.id === m.id); if (!q) return;
            CW.asked.delete(q.key);
            if (m.error) return fail(m.error);
            // (not wanted any more, or made here meanwhile)
            if (q.tier !== GC.tier || q.frameNo !== frameNo || GC.cells.has(q.key) || !LIST.keep.has(q.key)) return;
            keepCell(q.key, m.data, q); CW.made++; GC.stats.made++; GC.dirty = true;
        };
    } catch (e) { CW.off = true; return null; }
    if (CW.land !== land || CW.gen !== genRw) {
        CW.land = land; CW.gen = genRw; CW.asked.clear();
        CW.w.postMessage({ land: land.filter(is => !is.gen).map(is => is.id), gen: genRw.map(r => ({ x: r.x, z: r.z, dx: r.dx, dz: r.dz, len: r.len, hw: r.hw })) });
    }
    return CW.w;
}
function keepCell(key, data, at) {
    let lo = Infinity, hi = -Infinity; for (let o = 1; o < data.length; o += STRIDE) { lo = Math.min(lo, data[o]); hi = Math.max(hi, data[o]); }
    GC.cells.set(key, { data, x: at.x, z: at.z, lo, hi });
}

// ---------- each frame ----------
// how far the nearest of a cell's clumps may be from the camera: across to its near side, and up from its highest clump or
// down from its lowest (what the shader fades by: from a hundred metres up there is nothing left to draw underneath)
const offOf = (cam, x, z, lo, hi, m) => Math.hypot(Math.max(0, Math.hypot(x - cam.x, z - cam.z) - m), Math.max(0, cam.y - hi, lo - cam.y));
// the middles of the cells in reach that aren't made yet, and the height of the ground there
const tops = new Map();
const topOf = (key, f, X, Y) => { let t = tops.get(key); if (!t) { const c = cellCentre(f, X, Y); tops.set(key, t = { x: c.x, z: c.z, h: groundAt(c.x, c.z) }); } return t; };
const keyOf = (f, X, Y) => `${f}/${X}/${Y}`;
// (made ahead of the camera, so that a cell is there before it comes within the radius; no more than LEAD_MAX m)
const LEAD = 1.5, LEAD_MAX = 180;
const LIST = { id: "", want: [], keep: new Set() };
// every kind of cover, for its shader to be made before it is first met (render/warm.js)
const covers = [];
warmList.add(() => covers);

export function groundCoverFrame(cam, windV, budgetMs = 2, vel = null) {
    // the wind for everything that sways (the cover and the bushes, world/envkit.js), set even with the cover off
    if (windV) WIND.dir.value.set(windV.x, windV.z);
    WIND.time.value = seaU.uTime.value;
    if (!GC.on) { for (const me of allMeshes()) me.visible = false; return; }
    setTier();
    const T = GC.T, t0 = performance.now();
    // the floating origin moved: every clump is somewhere else in the new frame
    if (GC.frameNo !== frameNo) { GC.cells.clear(); tops.clear(); GC.frameNo = frameNo; GC.dirty = true; GC.stats.clumps = 0; job = null; CW.asked.clear(); }
    const agl = cam.y - Math.max(0, groundAt(cam.x, cam.z));
    const hidden = agl > T.ceiling;
    GC.stats.hidden = hidden;
    for (const me of allMeshes()) me.visible = !hidden && me.geometry.instanceCount > 0;
    if (hidden) return;
    // nothing to do while the camera has moved less than 2 m, every cell in reach is made and every clump sent
    if (!GC.pending && !GC.dirty && !job && Math.hypot(cam.x - GC.seen.x, cam.y - GC.seen.y, cam.z - GC.seen.z) < 2) { GC.stats.ms = performance.now() - t0; return; }
    GC.seen = { x: cam.x, y: cam.y, z: cam.z };
    // the cells within the radius of the camera or of its way ahead, nearest first; the ones not yet made are made within the
    // budget. (Whole: most of a cell's cost is its ground, not its spots, so a sparse one made again and again as the camera
    // came near cost four times as much, and the cover fell behind the aircraft)
    const c = cellAt(cam.x, cam.z), cc = cellCentre(c.face, c.x, c.y), size = cc.size || 15.6, n = Math.max(2, Math.round(size / T.spacing));
    const lead = vel ? Math.min(LEAD, LEAD_MAX / Math.max(1, Math.hypot(vel.x, vel.z))) : 0, eye = lead ? { x: cam.x + vel.x * lead, y: cam.y, z: cam.z + vel.z * lead } : cam;
    // (the list is the same for as long as both ends stay in their cells)
    const reach = T.radius + size, k = Math.ceil(reach / size), c2 = lead ? cellAt(eye.x, eye.z) : c, id = `${keyOf(c.face, c.x, c.y)}|${keyOf(c2.face, c2.x, c2.y)}|${reach}|${frameNo}`;
    const fresh = LIST.id !== id, want = fresh ? [] : LIST.want, keep = fresh ? new Set() : LIST.keep;
    const near = (o, back) => { for (let dy = -k; dy <= k; dy++) for (let dx = -k; dx <= k; dx++) {
        if (Math.hypot(dx, dy) * size > reach || o.face !== c.face) continue;
        const X = o.x + dx - c.x, Y = o.y + dy - c.y, d = Math.hypot(X, Y) * size;
        if (!back || d > reach) want.push([d, c.face, o.x + dx, o.y + dy]);
    } };
    if (fresh) {
        near(c, false);
        if (lead) near(c2, true);
        want.sort((a, b) => a[0] - b[0]);
        for (const w of want) keep.add(w[4] = keyOf(w[1], w[2], w[3]));
        Object.assign(LIST, { id, want, keep });
    }
    let made = 0, pending = false;
    // (only in flight, once a first cell is made: at a start all of it is made here at once. Not "once something shows":
    // over water and rock nothing ever does, and every cell of the ground round about was then made on this thread)
    const home = HEIGHT.home.clearKm * 740, W = lead && budgetMs < 100 && GC.cells.size && atHome() && Math.hypot(cam.x, cam.z) < home ? coverWorker() : null;
    for (const [, f, X, Y, key] of want) {
        if (GC.cells.has(key)) continue;
        // (not where it is out of reach by its height: the ground's in the middle, give or take a steep half cell)
        const at = topOf(key, f, X, Y), offAt = p => offOf(p, at.x, at.z, at.h - size * 0.5, at.h + size * 0.5, size * 0.8), off = offAt(cam);
        if (off >= T.radius && (!lead || offAt(eye) >= T.radius)) continue;
        // (asked for, nearest first; made here only where one is missing close by)
        if (W && off >= T.radius * 0.5) {
            pending = true;
            if (CW.asked.has(key)) continue;
            if (CW.asked.size >= ASK) continue;
            const q = { id: ++CW.id, key, x: at.x, z: at.z, tier: GC.tier, frameNo };
            CW.asked.set(key, q); W.postMessage({ id: q.id, face: f, X, Y, n });
            continue;
        }
        if (performance.now() - t0 > budgetMs && made > 0) { pending = true; break; }
        keepCell(key, cellCover(f, X, Y, n), at);
        made++; if (off < T.radius) GC.dirty = true;
    }
    // out of the radius of the whole way ahead, not only of its two ends: a cell off to the side leaves the far end's radius
    // before it comes within the camera's, and would be made twice. (Nothing of those dropped was showing)
    const wx = eye.x - cam.x, wz = eye.z - cam.z, w2 = wx * wx + wz * wz;
    if (fresh) for (const [key, e] of GC.cells) if (!keep.has(key)) {
        const t = w2 ? Math.max(0, Math.min(1, ((e.x - cam.x) * wx + (e.z - cam.z) * wz) / w2)) : 0;
        if (Math.hypot(e.x - cam.x - wx * t, e.z - cam.z - wz * t) > reach + size) GC.cells.delete(key);
    }
    if (fresh && tops.size > want.length * 2) for (const key of tops.keys()) if (!keep.has(key)) tops.delete(key);
    // refill the instances when the cells changed, or the camera moved on (the clumps nearer the edge are thinner)
    // (at once where there is nothing right to show meanwhile: a new frame, or the camera put somewhere else)
    const moved = Math.hypot(cam.x - GC.at.x, cam.y - GC.at.y, cam.z - GC.at.z), whole = !GC.stats.clumps || moved > 60 || budgetMs >= 100;
    // (in flight only every STEP m: each time it is megabytes again. Cells made meanwhile are out by the edge, where nothing shows yet)
    const v = vel ? Math.hypot(vel.x, vel.y, vel.z) : 0, STEP = v > 20 ? Math.max(6, GC.T.radius * 0.06) : 6, due = moved > STEP || (GC.dirty && v <= 20);
    if (whole && (GC.dirty || moved > 6)) job = null;
    if (!job && (due || (whole && GC.dirty))) startFill(cam, whole || !vel ? 0 : Math.min(45, v * 0.35 + STEP));
    uAll.value += clampN(allTo - uAll.value, 0.006);
    if (job) stepFill(whole ? Infinity : Math.max(SLICE, GC.T.max / 18));
    GC.pending = pending;
    GC.stats.made += made; GC.stats.cells = GC.cells.size; GC.stats.ms = performance.now() - t0;
}
// Copy the cells' clumps into the meshes' buffers: each cell's clumps that its distance keeps (the share drawn there,
// with a margin), to their kind's model (its full version in the cells within the tier's lod0, else its decimated
// one) or the blades; at most the tier's max in all, the nearest cells first.
// Not all at once: tens of thousands of clumps are megabytes to copy and to send, and doing it in one frame, frame after
// frame, was half of what a frame cost in flight. Every mesh is two (a slot): the front is drawn while the back is filled a
// slice a frame, each slice sent as it is made (a mesh with no copies draws nothing, but three.js still sends its buffers),
// and when the last is in they change places. `slack` (m): how far the camera may get meanwhile.
const SLICE = 2200, MARGIN = 0.03, SQUARE = 48, SQUARES_FROM = 90;
let job = null, allTo = 1;
const CELL_ACROSS = 34;   // from a cell's nearest point to its furthest, at most (a cell and its clumps' overhang)
function startFill(cam, slack) {
    const T = GC.T, outs = [{ slot: GC.mesh, n: 0, sent: 0 }], route = new Map(), order = [];
    // kind → [near out, far out]
    for (const m of GC.models) {
        const o = m.lods.map(l => { const q = { slot: l.slot, n: 0, sent: 0 }; outs.push(q); return q; });
        for (const k of m.kinds) route.set(k, m.lods[0].L === 0 ? [o[0], o[o.length - 1]] : [o[o.length - 1], o[o.length - 1]]);
    }
    for (const cell of GC.cells.values()) if (cell.data.length) { const d = offOf(cam, cell.x, cell.z, cell.lo, cell.hi, 11); if (d - slack < T.radius) order.push([d, cell]); }
    // By squares (a cell each near by, where most of it stands, SQUARE m further off), those in one direction next to each other, so that what the camera sees is a few stretches of the list
    // (render/engine.js drawSquares)
    const sq = new Map();
    for (const o of order) { const c = o[1], near = o[0] < SQUARES_FROM, x = Math.floor(c.x / SQUARE), z = Math.floor(c.z / SQUARE), k = near ? c : x * 65536 + z; let q = sq.get(k); if (!q) sq.set(k, q = { turn: near ? Math.atan2(c.x - cam.x, c.z - cam.z) : Math.atan2((x + 0.5) * SQUARE - cam.x, (z + 0.5) * SQUARE - cam.z), box: [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity], i: 0 }); o[2] = q; const b = q.box; b[0] = Math.min(b[0], c.x - 14); b[1] = Math.min(b[1], c.lo - 2); b[2] = Math.min(b[2], c.z - 14); b[3] = Math.max(b[3], c.x + 14); b[4] = Math.max(b[4], c.hi + 5); b[5] = Math.max(b[5], c.z + 14); }
    const squares = [...sq.values()].sort((a, b) => a.turn - b.turn); squares.forEach((q, i) => { q.i = i; });
    order.sort((a, b) => a[2].i - b[2].i || a[0] - b[0]);
    const land = { n: squares.length, box: Float32Array.from(squares.flatMap(q => q.box)), seen: new Uint8Array(squares.length), for: -1 };
    for (const o of outs) o.squares = { land, first: new Int32Array(squares.length), count: new Int32Array(squares.length) };
    // more than the tier's max asks for: all of it a little thinner (and wider), never full near by and then nothing (which
    // drew a line across the open meadows of the great islands, sixty metres off). MARGIN: what the fill takes over the share
    let want = 0; for (const [d, cell] of order) want += cell.data.length / STRIDE * Math.min(1, shareAt(T, Math.max(0, d - slack)) + MARGIN);
    job = { outs, route, order, slack, i: 0, o: 0, total: 0, all: 1, put: 1 };
    // (the share changes by a little every frame, below, never at once; so what is on its way out is still put in, up to a quarter over)
    job.all = Math.min(1, T.max * 0.97 / Math.max(1, want)); job.put = slack ? Math.min(1, job.all * 1.25, Math.max(job.all, uAll.value)) : job.all;
    GC.at = { x: cam.x, y: cam.y, z: cam.z }; GC.dirty = false;
}
function put(out, D, i, q) {
    const Q = out.squares; if (!Q.count[q]++) Q.first[q] = out.n;
    const g = out.slot.back.geometry;
    if (out.n >= g.userData.cap) { const old = g.userData.buf.array; instanceAttrs(g, Math.max(out.n * 2, 1024)).array.set(old.subarray(0, out.n * STRIDE)); }
    // (number by number: a view for each of tens of thousands of clumps is garbage to collect in flight)
    for (let A = g.userData.buf.array, e = i + STRIDE, w = out.n * STRIDE; i < e;) A[w++] = D[i++];
    out.n++;
}
// a slice of it: up to `most` clumps; true when it is done and shown
function stepFill(most) {
    const T = GC.T, J = job, stop = J.total + most, MAX = T.max * 1.25;
    for (; J.i < J.order.length && J.total < MAX; J.i++, J.o = 0) {
        const [d, cell, { i: q }] = J.order[J.i], D = cell.data, lim = Math.min(1, shareAt(T, Math.max(0, d - J.slack)) + MARGIN) * J.put, full = d - J.slack < T.lod0, low = d + CELL_ACROSS + J.slack > T.lod0 * (1 - FADE);
        for (; J.o < D.length && J.total < stop && J.total < MAX; J.o += STRIDE) {
            if (D[J.o + 11] > lim) continue;
            const r = J.route.get(D[J.o + 19]); if (!r) put(J.outs[0], D, J.o, q); else { if (full) put(r[0], D, J.o, q); if (r[1] !== r[0] && (low || !full)) put(r[1], D, J.o, q); }
            J.total++;
        }
        if (J.total >= stop) break;
    }
    const done = J.i >= J.order.length || J.total >= MAX;
    if (done) GC.stats.byMesh = {};
    for (const o of J.outs) {
        const { front, back } = o.slot, buf = back.geometry.userData.buf;
        if (o.n > o.sent) { buf.addUpdateRange(o.sent * STRIDE, (o.n - o.sent) * STRIDE); buf.needsUpdate = true; o.sent = o.n; back.visible = true; }
        if (!done) continue;
        back.squares = o.squares; back.geometry.instanceCount = o.n; back.visible = o.n > 0; front.geometry.instanceCount = 0; front.visible = false;
        o.slot.front = back; o.slot.back = front;
        if (o.n) GC.stats.byMesh[back.name] = o.n;
    }
    if (done) { GC.stats.clumps = J.total; GC.stats.reach = J.i >= J.order.length ? GC.T.radius : J.order[J.i][0]; allTo = J.all; uAll.value = J.slack ? Math.min(uAll.value, J.put) : allTo; job = null; }
    return done;
}
export function setGroundCover(on) { GC.on = !!on; if (!on) for (const me of allMeshes()) me.visible = false; }
export const groundCoverInfo = () => ({ ...GC.stats, tier: GC.tier, models: GC.models.map(m => m.name), on: GC.on });
export const groundCoverDraws = () => allMeshes().filter(me => me.visible).length;
// for the tests: every clump in the cells kept now, as { x, y, z, kind }
export function groundCoverClumps() {
    const out = [];
    for (const cell of GC.cells.values()) for (let o = 0; o < cell.data.length; o += STRIDE) out.push({ x: cell.data[o], y: cell.data[o + 1], z: cell.data[o + 2], kind: KIND_NAMES[cell.data[o + 19]], rank: cell.data[o + 11] });
    return out;
}
