import * as THREE from "three";
import { uniform } from "../render/uniforms.js";
import { LOOK_NEW } from "../render/surfaces.js";
import { scene } from "../render/graphics.js";
import { KINDS, TIERS } from "../data/biomes.js";
import { PLANTS as ISLAND_PLANTS, TIERS as SCENERY_TIERS } from "../data/scenery.js";
import { conform, kit, wantKit } from "./envkit.js";
import { hasRelief } from "./scanground.js";
import { PLAIN } from "../data/surfaces.js";
import { FADE, LEAVES, ROW, fadeColor, fades, setFade } from "../render/fade.js";
import { BITS, bandGeometry, freeBuffers, thinned, farShadows, impostorGeometry, impostorMaterial, impostorPictures, impostorShadowMesh, lookGain, uEye, uGain } from "./flora.js";
import { getAsset, wantAsset } from "../assets.js";
import { atHome, frameNo } from "./origin.js";
import { Patches, culled } from "../render/culled.js";
import { shaped, together } from "../render/shapes.js";
import { movers } from "../render/shadowkeep.js";
import { cuts, leafFrame } from "../render/leaves.js";
import { tier as tierNow, tierOf } from "../render/tier.js";

// ---------- the streamed ground's plants and rocks, drawn as the Blender models (world step 5a-4) ----------
// docs/ARCHITECTURE.md ("Biomes"). world/tilegen.js scatters them by biome; world/stream.js hands over the tiles near
// enough, their props already placed in the frame. Drawn as the islands' plants are (world/flora.js): the full model
// (LOD0) within the tier's lod0, casting shadows on High, the decimated one (LOD1) to its mesh distance, then
// impostors (a picture of the plant on a camera-facing quad) to the terrain tier's propsFar; rocks are models to
// their own distance and nothing beyond. Each material is one BatchedMesh for every model near and one for every
// model in the middle distance, whatever the kinds, and the impostors are one instanced mesh: a handful of draws
// for every plant in view. The undergrowth (bushes, saplings, logs, stumps, stones: src/data/biomes.js UNDER) is
// drawn as the rocks are, models to the tier's `under` distance and nothing beyond. Until every model and picture has
// loaded (or if one fails) world/stream.js draws its procedural shapes instead.
// every streamed plant's mesh sits in one group, so the scene holds one object for them all
const GROUP = new THREE.Group();
GROUP.name = "streamed plants"; GROUP.userData.stream = true;
export const BF = { state: "idle", pools: null, imp: null, tiles: new Set(), at: new THREE.Vector3(1e9, 0, 0), tier: "", full: false, stats: { near: 0, mid: 0, imp: 0 } };
// the kinds with impostors: not the rocks, not the undergrowth
const PLANT_KINDS = KINDS.map((k, i) => k.kind === "rock" || k.kind === "under" ? -1 : i).filter(i => i >= 0);
const IMP_NAMES = PLANT_KINDS.map(i => KINDS[i].model);
const LAYER = KINDS.map((k, i) => PLANT_KINDS.indexOf(i));
const ROCK = KINDS.map(k => k.kind === "rock" || k.kind === "under"), UNDER_K = KINDS.map(k => k.kind === "under");
// kinds whose decimated model isn't drawn (the palms: world/flora.js) are their full model in the middle band too
const NO_LOD1 = KINDS.map(k => !!(ISLAND_PLANTS[k.model] && ISLAND_PLANTS[k.model].lod1 === false));
const uMesh = uniform(260), uWhole = uniform(260), uFar = uniform(5000), uDensity = uniform(1);
const normalsWanted = () => !!tierOf(SCENERY_TIERS, "scenery", "trees").impostorNormals;

// the impostors' colour gains: the islands' own for the plants they share, the biome data's for the rest
const gainOf = (p, k) => { const I = ISLAND_PLANTS[p], K = KINDS.find(q => q.model === p); return lookGain((I && (I[k] || I.imp)) || (K && (K[k] || K.imp)) || null, p, k); };
// for the tests (world/scenery.js plantMatch): the kinds with impostors that the islands don't have, and their impostors from m on
export const biomePlants = () => BF.state !== "ready" ? [] : IMP_NAMES.map((name, layer) => ({ name, layer })).filter(p => !ISLAND_PLANTS[p.name]);
export const setBiomeImpostorNear = m => { uMesh.value = m; uWhole.value = m; };

// ---------- loading ----------
// every model, the impostors' sizes and pictures (and their normal pictures where the tier draws them)
export function wantBiomeFlora() {
    if (BF.state !== "idle") return BF.loading;
    BF.state = "loading";
    BF.loading = Promise.all([impostorPictures(IMP_NAMES, gainOf, normalsWanted()), wantAsset("env.impostors"), ...KINDS.map(k => wantKit(k.model))]).then(got => {
        if (got.some(g => !g) || KINDS.some(k => !kit(k.model))) { BF.state = "failed"; console.warn("streamed plants: a model or picture is missing; the procedural shapes stay"); return false; }
        try { start(got[0]); } catch (e) { BF.state = "failed"; console.warn("streamed plants couldn't start:", e); return false; }
        warmStart(); return true;
    }, e => { BF.state = "failed"; console.warn("streamed plants:", e); return false; });
    return BF.loading;
}
export const biomeFloraReady = () => BF.state === "ready";

// Before any plant is drawn, every pool is drawn for a few frames with one instance of each of its models, shrunk to
// nothing (an empty batch is skipped), so their shaders are built for every pass the frame has: otherwise the first
// forest met stalls a frame (100 ms or more on a phone) while they build
const WARM_FRAMES = 3;
function warmStart() {
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    BF.warm = { left: WARM_FRAMES, h: [] };
    for (const b of ["near", "mid"]) for (const kind of KINDS.keys()) BF.warm.h.push([b, BF.pools[b].add(kind, zero, _c.setRGB(1, 1, 1))]);
    rebuildImpostors([]); BF.imp.geo.instanceCount = 1;
    BF.state = "warming";
}
function warmFrame() {
    for (const o of GROUP.children) o.visible = true;
    if (--BF.warm.left > 0) return;
    for (const [b, h] of BF.warm.h) BF.pools[b].drop(h);
    BF.imp.geo.instanceCount = 0; BF.warm = null; BF.state = "ready";
    for (const o of GROUP.children) o.visible = false;
}

// ---------- pools: one BatchedMesh per material for the near models (LOD0) and one for the middle ones (LOD1) ----------
// The most of each band at once (the tiers' lod0 and mesh distances hold a few hundred at most in a forest): each
// instance's matrix is a texel row of a texture sent whole when one changes, so they are kept small
const CAP = { near: 2400, mid: 9000 };
function pool(band, L) {
    const meshes = new Map(), geo = new Map(), per = new Map(), patches = new Patches();
    KINDS.forEach((k, i) => { const K = kit(k.model); const lod = (!NO_LOD1[i] && K.lods[L]) || K.lods[0]; for (const [mk, g] of bandGeometry(K, lod, L)) { if (!per.has(mk)) per.set(mk, []); per.get(mk).push([i, g.clone()]); } });
    for (const [mk, list] of per) {
        conform(list.map(([, g]) => g));
        const v = list.reduce((s, [, g]) => s + g.attributes.position.count, 0), ix = list.reduce((s, [, g]) => s + g.index.count, 0);
        const bm = new THREE.BatchedMesh(CAP[band], v, ix, kit(KINDS[list[0][0]].model).mats.get(mk));
        bm.sortObjects = false; bm.perObjectFrustumCulled = false; bm.frustumCulled = false;
        bm.receiveShadow = true; bm.name = `streamed plants ${band} ${mk}`; bm.userData.live = 0; fades(bm.material); bm.visible = false;
        const ids = new Map(), parts = [], thin = list.some(([, g]) => g.attributes.aCard); bm.userData.thin = thin;
        for (const [i, g] of list) { const id = bm.addGeometry(g); ids.set(i, id); parts[id] = cuts(g); }
        culled(bm, patches, thin ? parts : null);
        meshes.set(mk, bm); geo.set(mk, ids);
        if (!GROUP.parent) scene.add(GROUP);
        GROUP.add(bm); shaped(bm);
        // (the bushes and saplings sway: in the nearest shadow map as they do, further off they stand still between two drawings of it)
        if (band === "mid" && !list.every(([i]) => ROCK[i])) movers.set(bm, 0);
    }
    together([...meshes.values()]);
    return {
        meshes: [...meshes.values()],
        add(kind, m, c, row = 0) {
            const h = [];
            for (const [mk, bm] of meshes) {
                const gid = geo.get(mk).get(kind);
                if (gid === undefined) continue;
                if (bm.userData.live >= bm.maxInstanceCount) { BF.full = true; continue; }
                const id = bm.addInstance(gid);
                bm.userData.live++; bm.setMatrixAt(id, m); bm.setColorAt(id, fadeColor(c, bm.userData.thin ? row + LEAVES : row));
                h.push([bm, id]);
            }
            return h;
        },
        drop(h) { for (const [bm, id] of h) { bm.deleteInstance(id); bm.userData.live--; } },
        frame(shadows, on) { for (const bm of meshes.values()) { bm.visible = on && bm.userData.live > 0; bm.castShadow = shadows; } },
    };
}
function start(P) {
    THIN = KINDS.map(k => thinned(kit(k.model)).length > 0);
    BF.pools = { near: pool("near", 0), mid: pool("mid", 1) };
    const info = getAsset("env.impostors"), arr = P.col, nArr = P.nrm;
    const g = impostorGeometry(), m = impostorMaterial(arr, nArr, { mesh: uMesh, whole: uWhole, far: uFar, density: uDensity, gain: uGain, own: hasRelief() });
    const mesh = new THREE.Mesh(g, m);
    mesh.frustumCulled = false; mesh.name = "streamed plant impostors"; mesh.castShadow = false; mesh.receiveShadow = LOOK_NEW; mesh.visible = false;
    if (!GROUP.parent) scene.add(GROUP);
    GROUP.add(mesh);
    // their shadows into the far cascades (High), from where the near models' end (world/flora.js)
    const shadow = impostorShadowMesh(mesh, arr, { mesh: uMesh, whole: uWhole, density: uDensity });
    BF.imp = { mesh, geo: g, shadow, size: IMP_NAMES.map(p => (info[p] && info[p].quad_width_m) || 10) };
}

// ---------- each plant's band: 0 near (LOD0), 1 middle (LOD1), 2 not a model, 3 near fading into middle ----------
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color(), Y = new THREE.Vector3(0, 1, 0);
// (put in its next band this much (m) before it shows there, as world/flora.js does)
const SLACK = 22;
let THIN = [];
// what a plant's leaves are multiplied by (its models and its far picture alike), then its wood: on High and Ultra a real wood's
// greens (src/data/surfaces.js PLAIN), no two neighbours the same
const _l = [1, 1, 1, 1];
function leafTint(k, t, out, o) {
    if (!hasRelief() || ROCK[k]) { out[o] = 0.86 + t * 0.2; out[o + 1] = 0.9 + t * 0.14; out[o + 2] = 0.86 + (1 - t) * 0.1; out[o + 3] = mix(0.9, 1.15, t); return; }
    const u = t * 2, A = PLAIN.trees[u < 1 ? 0 : 1], B = PLAIN.trees[u < 1 ? 1 : 2], f = u < 1 ? u : u - 1, p = PLAIN.pale[KINDS[k].model] || 1;
    for (let c = 0; c < 3; c++) out[o + c] = (A[c] + (B[c] - A[c]) * f) * p;
    out[o + 3] = 0.8 + 0.2 * t;
}
const mix = (a, b, t) => a + (b - a) * t;
function setBand(r, i, b) {
    const P = r.data.props, old = r.band[i];
    if (old === b) return;
    const was = BITS[old], is = BITS[b], H = r.ids[i] || (r.ids[i] = [null, null]);
    if (was & ~is & 1) { BF.pools.near.drop(H[0]); H[0] = null; BF.stats.near--; }
    if (was & ~is & 2) { BF.pools.mid.drop(H[1]); H[1] = null; BF.stats.mid--; }
    r.band[i] = b;
    if (!is) { r.active.delete(i); r.ids[i] = null; return; }
    r.active.add(i);
    if (!(is & ~was)) return;
    const k = P.kind[i], s = P.s[i], sink = (KINDS[k].sink || 0) * s;
    _q.setFromAxisAngle(Y, P.yaw[i]);
    _m.compose(_p.set(r.pp[i * 3], r.pp[i * 3 + 1] - sink, r.pp[i * 3 + 2]), _q, _s.setScalar(s));
    leafTint(k, P.tint[i] / 255, _l, 0); _c.setRGB(_l[0], _l[1], _l[2]);
    if (is & ~was & 1) { H[0] = BF.pools.near.add(k, _m, _c, NO_LOD1[k] ? ROW.none : ROW.bioNear); BF.stats.near++; }
    if (is & ~was & 2) { H[1] = BF.pools.mid.add(k, _m, _c, UNDER_K[k] ? ROW.bioUnder : ROCK[k] ? ROW.bioRock : NO_LOD1[k] ? ROW.bioWhole : ROW.bioMid); BF.stats.mid++; }
}
function dropTile(r) { if (r.active) for (const i of [...r.active]) setBand(r, i, 2); }

// the impostors of every plant on these tiles
function rebuildImpostors(list) {
    const I = BF.imp;
    let n = 0;
    for (const r of list) { const P = r.data.props; for (let i = 0; i < P.n; i++) if (!ROCK[P.kind[i]]) n++; }
    const AP = new Float32Array(Math.max(1, n) * 4), AQ = new Float32Array(Math.max(1, n) * 4), AN = new Float32Array(Math.max(1, n)), AL = new Float32Array(Math.max(1, n) * 4);
    let j = 0;
    for (const r of list) {
        const P = r.data.props;
        for (let i = 0; i < P.n; i++) {
            const k = P.kind[i];
            if (ROCK[k]) continue;
            AP[j * 4] = r.pp[i * 3]; AP[j * 4 + 1] = r.pp[i * 3 + 1]; AP[j * 4 + 2] = r.pp[i * 3 + 2]; AP[j * 4 + 3] = I.size[LAYER[k]] * P.s[i];
            AQ[j * 4] = LAYER[k]; AQ[j * 4 + 1] = P.yaw[i]; AQ[j * 4 + 2] = P.tint[i] / 255; AQ[j * 4 + 3] = ((P.tint[i] * 37) & 255) / 255;
            AN[j] = NO_LOD1[k] ? 1 : 0; leafTint(k, P.tint[i] / 255, AL, j * 4);
            j++;
        }
    }
    freeBuffers(I.geo);
    I.geo.setAttribute("aP", new THREE.InstancedBufferAttribute(AP, 4));
    I.geo.setAttribute("aQ", new THREE.InstancedBufferAttribute(AQ, 4));
    I.geo.setAttribute("aN", new THREE.InstancedBufferAttribute(AN, 1)); I.geo.setAttribute("aL", new THREE.InstancedBufferAttribute(AL, 4));
    I.geo.instanceCount = n;
    BF.stats.imp = n;
}

// ---------- the home islands' undergrowth ----------
// world/scenery.js places each island's bushes, logs, stones and saplings (world/scatter.js scatterUnder) and hands
// them over here, where they are drawn with the streamed ground's in the same pools, as records shaped like a tile's
// (its props, their places in the frame, a centre and a reach): one per HOME_CHUNK m square of the island, so only the
// squares near the camera are looked at. In the home frame only (the islands' places are in it).
const HOME = new Map(), HOME_CHUNK = 160;
let homeVer = 0, homeSeen = -1, wasHome = false, homeList = [];
export function biomeFloraHome(is, U) {
    const old = HOME.get(is);
    if (old) { for (const r of old) biomeFloraDrop(r); HOME.delete(is); homeVer++; }
    if (!U || !U.x.length) return;
    const by = new Map();
    for (let i = 0; i < U.x.length; i++) { const k = `${Math.floor(U.x[i] / HOME_CHUNK)},${Math.floor(U.z[i] / HOME_CHUNK)}`; if (!by.has(k)) by.set(k, []); by.get(k).push(i); }
    const recs = [];
    for (const [k, ids] of by) {
        const [cx, cz] = k.split(",").map(Number), n = ids.length;
        const P = { n, kind: new Uint8Array(n), s: new Float32Array(n), yaw: new Float32Array(n), tint: new Uint8Array(n) }, pp = new Float32Array(n * 3);
        ids.forEach((i, j) => { P.kind[j] = U.kind[i]; P.s[j] = U.s[i]; P.yaw[j] = U.yaw[i]; P.tint[j] = U.tint[i]; pp[j * 3] = U.x[i]; pp[j * 3 + 1] = U.y[i]; pp[j * 3 + 2] = U.z[i]; });
        recs.push({ data: { props: P }, pp, o: [(cx + 0.5) * HOME_CHUNK, (cz + 0.5) * HOME_CHUNK], size: HOME_CHUNK * 0.75, home: is });
    }
    HOME.set(is, recs); homeVer++;
    wantBiomeFlora();
}
// for the tests: every island's undergrowth, as { x, y, z, model, island }
export function biomeFloraHomeItems() {
    const out = [];
    for (const [is, recs] of HOME) for (const r of recs) for (let i = 0; i < r.data.props.n; i++) out.push({ x: r.pp[i * 3], y: r.pp[i * 3 + 1], z: r.pp[i * 3 + 2], model: KINDS[r.data.props.kind[i]].model, island: is.id || is.name || "" });
    return out;
}

// world/stream.js, once a frame while ready: list, the tiles near enough (each with r.pp, its props' places in the
// frame); changed: that set or the frame changed since the last call (every model and impostor is placed again);
// far: the terrain tier's propsFar; on: whether the streamed world is drawn at all
export function biomeFloraFrame(list, cam, changed, far, on = true) {
    if (BF.state === "warming") { warmFrame(); return; }
    if (BF.state !== "ready") return;
    // the home islands' undergrowth with the tiles, while the game is in the home frame
    const home = atHome() && HOME.size > 0;
    if (home !== wasHome || (home && homeVer !== homeSeen)) { changed = changed || true; wasHome = home; homeSeen = homeVer; homeList = home ? [...HOME.values()].flat() : []; }
    if (home) list = list.concat(homeList);
    const T = tierOf(TIERS, "biomes", "trees"), tier = tierNow("trees");
    uMesh.value = T.mesh; uWhole.value = T.mesh; uFar.value = far; uDensity.value = 1;
    uEye.value.copy(cam); if (!atHome()) leafFrame(cam, T.lod0); BF.imp.shadow.visible = farShadows();
    if (changed || tier !== BF.tier) {
        const now = new Set(list);
        for (const r of BF.tiles) if (!now.has(r) || changed === "moved") dropTile(r);
        for (const r of list) if (!r.band || changed === "moved") { r.band = new Int8Array(r.data.props.n).fill(2); r.ids = new Array(r.data.props.n); r.active = new Set(); }
        BF.tiles = now;
        rebuildImpostors(list);
        BF.at.set(1e9, 0, 0);
    }
    BF.imp.mesh.visible = on; BF.frameNo = frameNo;
    if (BF.tier === tier && BF.at.distanceToSquared(cam) < 256) { BF.pools.near.frame(false, on); BF.pools.mid.frame(!!T.shadows, on); return; }
    BF.at.copy(cam); BF.tier = tier;
    const R = Math.max(T.mesh, T.rocks, T.under || 0) + SLACK + 10;
    setFade(ROW.bioNear, 0, T.lod0); setFade(ROW.bioMid, T.lod0, T.mesh); setFade(ROW.bioWhole, 0, T.mesh); setFade(ROW.bioRock, T.lod0, T.rocks); setFade(ROW.bioUnder, T.lod0, T.under);
    for (const r of list) {
        const P = r.data.props, near = Math.hypot(r.o[0] - cam.x, r.o[1] - cam.z) < R + r.size;
        if (!near && !r.active.size) continue;
        for (let i = 0; i < P.n; i++) {
            if (!near && r.band[i] === 2) continue;
            const d = Math.hypot(r.pp[i * 3] - cam.x, r.pp[i * 3 + 1] - cam.y, r.pp[i * 3 + 2] - cam.z), K = P.kind[i];
            // (where they cast shadows the middle model does it for the near ones too, as in world/flora.js)
            const end = (UNDER_K[K] ? T.under : ROCK[K] ? T.rocks : T.mesh) + SLACK;
            setBand(r, i, d >= end ? 2 : NO_LOD1[K] ? (d < T.lod0 && !T.shadows ? 0 : 1) : d < T.lod0 * (1 - FADE) - SLACK && !T.shadows && !THIN[K] ? 0 : d < T.lod0 + SLACK ? 3 : 1);
        }
    }
    BF.pools.near.frame(false, on); BF.pools.mid.frame(!!T.shadows, on);
}
// every plant within R m of (x, z) on the tiles drawn, as world/flora.js floraNear gives the islands' (the home islands' undergrowth
// is left out: nothing in it is solid). Nothing while the tiles still stand where they did in the frame before
export function biomeFloraNear(x, z, R, f) {
    if (BF.state !== "ready" || BF.frameNo !== frameNo || !BF.imp.mesh.visible) return;
    for (const r of BF.tiles) {
        if (r.home || !r.pp || Math.abs(r.o[0] - x) > R + r.size || Math.abs(r.o[1] - z) > R + r.size) continue;
        const P = r.data.props, pp = r.pp;
        for (let i = 0, o = 0; i < P.n; i++, o += 3) if (!ROCK[P.kind[i]] && Math.abs(pp[o] - x) < R && Math.abs(pp[o + 2] - z) < R) f(KINDS[P.kind[i]].model, pp[o], pp[o + 1] - (KINDS[P.kind[i]].sink || 0) * P.s[i], pp[o + 2], P.s[i], P.yaw[i], 0, 0);
    }
}
// a tile let go by the stream: its models go now (its impostors with the next change of the near set)
export function biomeFloraDrop(r) { if (BF.tiles.has(r)) { dropTile(r); BF.tiles.delete(r); } }
// nothing drawn (the streamed world is off: at home)
export function biomeFloraHide() { if (BF.state !== "ready") return; BF.imp.mesh.visible = false; BF.pools.near.frame(false, false); BF.pools.mid.frame(false, false); }
// let every tile go (a new tier, the stream reset)
export function biomeFloraClear() {
    for (const r of BF.tiles) dropTile(r);
    BF.tiles = new Set();
    if (BF.imp) { BF.imp.geo.instanceCount = 0; BF.stats.imp = 0; }
    BF.at.set(1e9, 0, 0);
}
// how many draws the streamed plants cost in the main view (for the stats and tests)
export function biomeFloraDraws() { if (BF.state !== "ready") return 0; let n = BF.imp.mesh.visible && BF.imp.geo.instanceCount ? 1 : 0; for (const b of ["near", "mid"]) for (const m of BF.pools[b].meshes) if (m.visible) n++; return n; }
