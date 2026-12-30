import { built } from "../render/engine.js";
import * as THREE from "three";
import { kit, wantKit } from "./envkit.js";
import { GROUND_STATE, groundMaterial, splatWeights, wantGround, wantStrips } from "./ground.js";
import { ROW, fadeColor } from "../render/fade.js";
import { FL, bloomOf, floraAdd, floraDrop, floraDraws, floraFrame, floraStart, impostorProbe, plantColour, setImpostorNear, wantImpostors, modelAt, uEye } from "./flora.js";
import { PR, addProp, dropProps, moveProp, propsDraws, propsFrame, propsKitArrived } from "./props.js";
import { PLANT_NAMES, ROCK_NAMES, placeSettlements, scatterPlants, scatterRocks, scatterUnder } from "./scatter.js";
import { BF, biomeFloraHome, biomePlants, setBiomeImpostorNear } from "./biomeflora.js";
import { cfU } from "../render/cloudfield.js";
import { AIRFIELD, AIRFIELD_LIGHTS, BLOOM, BOATS, PLANTS, TIERS } from "../data/scenery.js";
import { SCAN, dressLand, landLift, wearLand, scanBark, scanMaterial, scanNear, shadeTrees, undressLand } from "./scanground.js";
import { camera, renderer, scene } from "../render/graphics.js";
import { wantAsset } from "../assets.js";
import { growth, inSight, placesOf } from "./sights.js";
import { KINDS as UNDER_KINDS } from "../data/biomes.js";
import { tierOf } from "../render/tier.js";
import { homeDress, homeDrop, homeFrame, homeKeep, isHome } from "./homekey.js";

// ---------- the island scenery from assets/env/: what to load, when, and putting it in the world ----------
// world/vegetation.js builds each island's terrain (and its procedural palms and bushes) at once, then hands the island
// here. In the background, one island at a time (so no frame waits for it), its plants, rocks, villages, boats and
// landmarks are placed (world/scatter.js) and the models they need are asked for; they load on demand
// (assets/manifest.json lists them as lazy). As things arrive they replace the procedural scenery:
//   the ground textures: the splat material (world/ground.js) on every island;
//   every plant model and impostor: the batched plants (world/flora.js), and the procedural palms and bushes go;
//   the airfield models: the strips are built again with them (world/airfield.js);
//   anything else: its copies appear (world/props.js).
// Whatever fails or never arrives, the procedural scenery stays, and the game plays the same.
export const SC = { queue: [], waiting: new Set(), lastLook: new THREE.Vector3(1e9, 0, 0), busy: false, asked: new Set(), pending: 0, failed: new Set(), islands: new Set(), boats: [], onAirfield: null, applied: { ground: false, flora: false, airfield: false } };
const ENV_OK = () => !/[?&]noenv\b/.test(location.search);

function ask(name, moving) {
    if (SC.asked.has(name)) return wantKit(name, moving);
    SC.asked.add(name); SC.pending++;
    return wantKit(name, moving).then(k => { SC.pending--; if (!k) SC.failed.add(name); else propsKitArrived(); return k; });
}
function askAsset(id) {
    if (SC.asked.has(id)) return wantAsset(id);
    SC.asked.add(id); SC.pending++;
    return wantAsset(id).then(a => { SC.pending--; if (!a) SC.failed.add(id); return a; });
}
// everything the airfields need: the buildings, the PAPI housings, the edge-light fittings, the strips' textures
export const AIRFIELD_MODELS = [...new Set(AIRFIELD.map(a => a.model).concat(Object.values(AIRFIELD_LIGHTS)))];
export const airfieldReady = () => AIRFIELD_MODELS.every(m => kit(m));
let started = false;
// (called for the first ordinary island built, and by main.js for an authored one: a game opened on the dinosaur island has
// none of the others near, and its trees are these same files)
export { start as wantScenery };
function start() {
    if (started || !ENV_OK()) return;
    started = true;
    // the ground
    SC.pending++;
    wantGround().then(ok => { SC.pending--; if (ok) applyGround(); else SC.failed.add("ground"); });
    SC.pending++;
    wantStrips().then(() => { SC.pending--; if (SC.onStrips) SC.onStrips(); });
    // the plants and their impostors
    SC.pending++; const far = wantImpostors().then(p => { SC.pending--; if (!p) SC.failed.add("env.imp"); return p; });
    Promise.all([...PLANT_NAMES.map(p => ask(p)), askAsset("env.impostors")]).then(() => far).then(pictures => {
        for (const p of PLANT_NAMES) { const k = kit(p); if (k) for (const m of k.mats.values()) scanBark(m); }
        if (floraStart(pictures)) { SC.applied.flora = true; FL.at.set(1e9, 0, 0); } else FL.off = true;
    });
    // the airfields
    Promise.all(AIRFIELD_MODELS.map(m => ask(m, m === "windsock" ? ["Sock"] : []))).then(() => {
        if (airfieldReady() && SC.onAirfield) { SC.applied.airfield = true; SC.onAirfield(); }
    });
}
// an island's ground material: the scanned surfaces (world/scanground.js), else, and until they are in, the painted sets
// (its shader takes the driver a second the first time: what is there stays until it is ready, render/engine.js built)
const READY = new WeakSet();
function wear(is) {
    const m = scanMaterial(is) || groundMaterial(is.rw || is.easy ? is.type || "tropical" : "tropical"); if (!m) return;
    if (READY.has(m)) return wearLand(is, m);
    if (is.wearing === m) return; is.wearing = m; SC.pending++;
    const on = m.userData.ground === "scanned" && is.skin || is.ground;
    built(m, on).then(() => { SC.pending--; READY.add(m); if (is.wearing === m) is.wearing = null; if (is.ground) wear(is); });
}
SCAN.onReady = () => { for (const is of SC.islands) if (is.ground) wear(is); };
// the splat material on every island built so far (and on those built later, in sceneryAdd)
function applyGround() {
    for (const is of SC.islands) if (is.ground) wear(is);
    SC.applied.ground = GROUND_STATE.state === "ready";
}
// a new island's terrain is built: G is its height grid (world/scatter.js makeGrid)
export function sceneryAdd(is, G) {
    if (!ENV_OK()) return;
    start();
    SC.islands.add(is);
    dressLand(is, G);
    wear(is);
    is.sceneGrid = G;
    // placed (and its models fetched) only once the camera comes within sight of it: sceneryFrame
    SC.waiting.add(is);
    SC.lastLook.set(1e9, 0, 0);
}
// An island's scenery is placed, and the models it needs asked for, only when the camera is within the tier's far
// distance for plants (5 km on Balanced, 8 km on High) of its shore; until then it keeps its procedural palms and
// bushes, which is all the haze lets you see that far. So a phone doesn't fetch the villages, boats and landmarks of
// islands it never flies near. Looked at again whenever the camera has moved 200 m.
function wake(cam) {
    if (!SC.waiting.size || SC.lastLook.distanceToSquared(cam) < 200 * 200) return;
    SC.lastLook.copy(cam);
    const T = tierOf(TIERS, "scenery");
    for (const is of [...SC.waiting]) {
        if (Math.hypot(is.x - cam.x, is.z - cam.z) - (is.R || 300) * 1.2 > T.far) continue;
        SC.waiting.delete(is);
        scanNear(is);
        SC.queue.push(is);
    }
    pump();
}
export function sceneryDrop(is) {
    SC.islands.delete(is);
    SC.waiting.delete(is);
    SC.queue = SC.queue.filter(q => q !== is);
    undressLand(is);
    floraDrop(is);
    biomeFloraHome(is, null);
    dropProps(is);
    if (is.afOwner) dropProps(is.afOwner);
    SC.boats = SC.boats.filter(b => b.is !== is);
    if (isHome(is)) homeDrop();
    is.sceneGrid = null;
}
// one island at a time, between frames
function pump() {
    if (SC.busy || !SC.queue.length) return;
    SC.busy = true;
    setTimeout(() => {
        SC.busy = false;
        // (one whose hills are still being shaped waits for them)
        const at = SC.queue.findIndex(q => !q.shaping);
        if (at < 0) { setTimeout(pump, 60); return; }
        const is = SC.queue.splice(at, 1)[0];
        if (is && is.sceneGrid && SC.islands.has(is)) {
            try { place(is, is.sceneGrid); } catch (e) { console.warn("scenery: placing failed on", is.name || "an islet", e); }
            is.sceneGrid = null;
        }
        pump();
    }, 0);
}
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _e = new THREE.Euler(), Y = new THREE.Vector3(0, 1, 0);
function place(is, G) {
    const S = placeSettlements(is, G);
    // Home Key has more to it than the others (world/homekey.js): its places are kept clear before anything is scattered
    const home = isHome(is);
    if (home) S.keep.push(...homeKeep(is));
    const plants = scatterPlants(is, G, S.keep), rocks = scatterRocks(is, G, S.keep);
    // (they stand on the ground as it is drawn)
    const own = home && homeDress(is, (model, x, y, z, yaw, size) => S.props.push({ model, x, y, z, yaw, size }), (model, x, z, yaw, ph) => { const b = { model, x, z, yaw, ph }; S.boats.push(b); return b; });
    const stand = L => { for (let i = 0; i < L.x.length; i++) L.y[i] += landLift(is, L.x[i], L.z[i]); };
    stand(plants); stand(rocks);
    // what would stand in the way of a place to come upon (world/sights.js) is left out, after all the chances are drawn, so
    // nothing else on the island moves; and the bushes and saplings round the place are put in
    const mine = placesOf(is.n);
    const leave = (L, m) => { if (!mine.length) return; const ok = L.x.map((x, i) => !inSight(mine[0].P.island, x - is.x, L.z[i] - is.z, m(i))); for (const k in L) L[k] = L[k].filter((_, i) => ok[i]); };
    leave(plants, () => 1.6); leave(rocks, i => 1.5 * rocks.s[i]);
    is.scenery = { plants: plants.x.length, rocks: rocks.x.length, props: S.props.length, boats: S.boats.length, villages: S.villages.map(v => ({ x: Math.round(v.x), z: Math.round(v.z), houses: v.n })), landmarks: S.props.filter(p => p.landmark).map(p => ({ model: p.model, x: Math.round(p.x), z: Math.round(p.z) })) };
    floraAdd(is, plants);
    // (and the shade under what Home Key plants by hand, world/homekey.js)
    shadeTrees(is, G, own ? Object.fromEntries(Object.entries(own).map(([k, v]) => [k, plants[k].concat(v)])) : plants);
    // the undergrowth (bushes, logs, stones, saplings), drawn with the streamed ground's (world/biomeflora.js)
    const under = scatterUnder(is, G, S.keep, (h, ny, x, z, out) => splatWeights(is, h, ny, x, z, out));
    leave(under, () => 0.7); stand(under);
    for (const T of mine) for (const g of growth(T.P)) { under.x.push(g.x + is.x); under.y.push(g.y); under.z.push(g.z + is.z); under.s.push(g.s); under.yaw.push(g.yaw); under.kind.push(UNDER_KINDS.findIndex(k => k.model === g.model)); under.tint.push(Math.floor(g.tint * 256)); }
    is.scenery.under = under.x.length;
    biomeFloraHome(is, under);
    rocks.kind.forEach((k, i) => {
        const name = ROCK_NAMES[k];
        if (is.skin && /cliff/.test(name)) return;   // (the hills have faces of their own)
        _q.setFromEuler(_e.set((rocks.tint[i] - 0.5) * 0.3, rocks.yaw[i], (rocks.keep[i] - 0.5) * 0.3));
        // cliffs are scaled a little unevenly, so the same chunk reads differently
        const s = rocks.s[i], sy = /cliff/.test(name) ? s * (0.85 + rocks.tint[i] * 0.3) : s;
        _m.compose(_p.set(rocks.x[i], rocks.y[i], rocks.z[i]), _q, _s.set(s, sy, s));
        addProp(is, name, _m, "rock");
        ask(name);
    });
    for (const p of S.props) {
        _m.compose(_p.set(p.x, p.y, p.z), _q.setFromAxisAngle(Y, p.yaw), _s.setScalar(p.size || 1));
        p.item = addProp(is, p.model, _m);
        ask(p.model);
    }
    for (const b of S.boats) {
        _m.compose(_p.set(b.x, 0, b.z), _q.setFromAxisAngle(Y, b.yaw), _s.setScalar(1));
        const item = addProp(is, b.model, _m);
        // (the boat itself goes in, so that one that sails can be moved: world/homekey.js)
        SC.boats.push(Object.assign(b, { is, item }));
        ask(b.model);
    }
}

// every frame: the plants and props near the camera, boats bobbing at anchor
const _b = new THREE.Matrix4();
export function sceneryFrame(cam, t) {
    if (!started) return;
    wake(cam);
    floraFrame(cam);
    const bob = BOATS.bob, roll = BOATS.roll * Math.PI / 180;
    for (const b of SC.boats) {
        if (!b.item.ids) continue;
        const y = Math.sin(t * 0.9 + b.ph) * bob, p = Math.sin(t * 0.63 + b.ph * 1.3) * roll * 0.6, r = Math.sin(t * 0.81 + b.ph * 0.7) * roll;
        _q.setFromEuler(_e.set(p, b.yaw, r, "YXZ"));
        _b.compose(_p.set(b.x, y, b.z), _q, _s.setScalar(1));
        moveProp(b.item, _b);
    }
    homeFrame(cam, t);
    propsFrame(cam);
}
// for tests and the stats: what has arrived and what is drawn
export function sceneryState() {
    return { pending: SC.pending, queued: SC.queue.length + (SC.busy ? 1 : 0), waiting: SC.waiting.size, placed: [...SC.islands].filter(is => is.scenery).length, failed: [...SC.failed], applied: Object.assign({}, SC.applied), ground: GROUND_STATE.state, flora: FL.on, plants: FL.stats, props: Object.assign({}, PR.stats), draws: { flora: floraDraws(), props: propsDraws() }, full: FL.full };
}
// resolves once nothing is queued or loading (or after ms): for tests and screenshots; all: place every island's
// scenery now, however far
export async function sceneryReady(ms = 60000, all = false) {
    const t0 = performance.now();
    if (all) { for (const is of SC.waiting) { scanNear(is); SC.queue.push(is); } SC.waiting.clear(); pump(); }
    // the islands in sight of the camera now are woken here too (the tests hold the frames that would)
    const look = () => { if (started) { SC.lastLook.set(1e9, 0, 0); wake(camera.position); } };
    look();
    while (performance.now() - t0 < ms && (!started || SC.pending > 0 || SCAN.pending > 0 || SC.queue.length || SC.busy)) { await new Promise(ok => setTimeout(ok, 50)); look(); }
    return sceneryState();
}
// whoever builds the airfields hears when their models are in (world/airfield.js)
export function onAirfieldModels(fn) { SC.onAirfield = fn; if (SC.applied.airfield) fn(); }
export function onStripTextures(fn) { SC.onStrips = fn; }

// for tests and tuning: every plant drawn as the model you see just before it turns into its impostor (left) and as
// that impostor (right), side by side up in the sky at the switch distance, under the game's sun and sky. Returns each
// one's mean colour (linear, over the pixels the plant covers, found against a frame without it) and the share of the
// frame it covers. A plant too big for the frame at that distance gets a wider one, so all of it is measured; beyond 330 m the
// frame grows no wider, or a thin tree would be a few pixels and its colour chance. dist and
// level (0, 1) override the distance and the model's level of detail; the generated land's own plants are measured too,
// once they have loaded. tint: every tree in the colours of this number (0 to 1; world/flora.js plantColour()); only those
// that flower when it is one in flower.
export async function plantMatch(dist = null, level = null, tint = null) {
    if (!FL.on) return null;
    const T = tierOf(TIERS, "scenery"), W = 256, H = 256;
    const rt = new THREE.RenderTarget(W * 2, H);
    const cam = new THREE.PerspectiveCamera(5, 2, 10, 20000), base = new THREE.Vector3(0, 400, 0);
    cam.position.copy(base); cam.lookAt(base.x, base.y, base.z - 1); cam.updateMatrixWorld();
    const read = async () => { renderer.setRenderTarget(rt); renderer.render(scene, cam); renderer.setRenderTarget(null); return await renderer.readRenderTargetPixelsAsync(rt, 0, 0, W * 2, H); };
    const out = {}, hidden = [];
    // only the plant on show and the lights: the rest of the world hidden while it draws (and the sky behind)
    for (const o of scene.children) if (!o.isLight) { hidden.push([o, o.visible]); o.visible = false; }
    setImpostorNear(0); setBiomeImpostorNear(0);
    // (and no cloud's shadow, which could fall on the one and not on the other)
    const clouds = cfU.uSize.value, eye = uEye.value.clone(); cfU.uSize.value = 1e-3;
    // the WebGL2 backend waits for the pixels by polling on animation frames; the tests hold those, so poll on timers
    const raf = window.requestAnimationFrame;
    window.requestAnimationFrame = cb => setTimeout(() => cb(performance.now()), 4);
    try {
        const bg = await read();
        const all = [...PLANT_NAMES.map((name, layer) => ({ name, layer, I: FL.imp })), ...biomePlants().map(p => ({ ...p, I: BF.imp }))];
        for (const { name, layer: k, I } of all) {
            if (tint !== null && (I !== FL.imp || (tint > 1 - BLOOM.share && !bloomOf(k, tint)))) continue;
            const col = tint === null ? [1, 1, 1, 1] : plantColour(k, tint, [0, 0, 0, 0]);
            const whole = !!PLANTS[name] && PLANTS[name].lod1 === false, D = dist || (whole ? T.whole : T.mesh) + 10;
            const K = kit(name), lod = modelAt(K, level ?? (whole || D < T.lod0 ? 0 : 1)), model = new THREE.Group();
            for (const [mk, g] of lod) {
                // (in a batch as the game's own are: a tree in flower has its blossom on part of its leaves only there)
                const mat = K.mats.get(mk), me = tint === null ? new THREE.Mesh(g, mat) : new THREE.BatchedMesh(1, g.attributes.position.count, g.index.count, mat);
                if (tint !== null) { const id = me.addInstance(me.addGeometry(g)); me.setMatrixAt(id, new THREE.Matrix4()); me.setColorAt(id, fadeColor(mat.alphaTest > 0 ? new THREE.Color().fromArray(col) : new THREE.Color().setScalar(col[3]), ROW.none)); me.frustumCulled = false; me.perObjectFrustumCulled = false; }
                model.add(me);
            }
            const size = I.size[k] || 10, half = Math.max(Math.tan(2.5 * Math.PI / 180) * Math.min(D, 330), size * 0.52), x = half, y = base.y - size * 0.5;
            cam.fov = 2 * Math.atan(half / D) * 180 / Math.PI; cam.updateProjectionMatrix();
            model.position.set(-x, y, base.z - D);
            // (as many leaves as it has there; the near model, level 0: all of them)
            uEye.value.copy(level === 0 ? model.position : base);
            const imp = impostorProbe(k, x, y, base.z - D, 0, I, whole, col);
            scene.add(model, imp);
            const px = await read();
            scene.remove(model, imp); imp.geometry.dispose(); for (const me of model.children) if (me.isBatchedMesh) me.dispose();
            const m = [[0, 0, 0, 0], [0, 0, 0, 0]];
            for (let i = 0; i < W * 2 * H; i++) {
                const o = i * 4, d = Math.abs(px[o] - bg[o]) + Math.abs(px[o + 1] - bg[o + 1]) + Math.abs(px[o + 2] - bg[o + 2]);
                if (d < 6) continue;
                const a = m[(i % (W * 2)) < W ? 0 : 1];
                a[0] += px[o]; a[1] += px[o + 1]; a[2] += px[o + 2]; a[3]++;
            }
            // [the model, the impostor, the distance]
            out[name] = [...m.map(a => ({ rgb: a.slice(0, 3).map(v => +(v / Math.max(1, a[3]) / 255).toFixed(4)), cover: +(a[3] / (W * H)).toFixed(4) })), D];
        }
    } finally {
        window.requestAnimationFrame = raf; cfU.uSize.value = clouds; uEye.value.copy(eye);
        for (const [o, v] of hidden) o.visible = v;
    }
    FL.tier = "";
    rt.dispose();
    return { plants: out };
}
