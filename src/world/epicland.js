import { seaIsleLight } from "../render/hillsun.js";
import * as THREE from "three";
import { Fn, attribute, cameraPosition, clamp, diffuseColor, dot, float, int, length, log, luminance, max, min, mix, normalize, normalWorld, positionView, positionWorld, pow, cameraFar, property, select, smoothstep, specularF90, sqrt, texture, varying, vec2, vec3, vec4, cameraViewMatrix } from "three/tsl";
import { uniform } from "../render/uniforms.js";
import { SUN, lin, scene } from "../render/graphics.js";
import { SHADOWS, fogDensity, hazeColor, hazeOf, hemi, sun } from "../render/sky.js";
import { noiseTex, floor, SHORE, seaShoal } from "../render/sea.js";
import { floorPaint, underWater, sunkLight, washUp, swash, seaGlass, seaRocks, seaReef } from "../render/clearwater.js";
import { reefFrame, reefInfo } from "./reefheads.js";
import { lagoonFrame } from "./lagoonview.js";
import { EXPOSURE } from "../render/tone.js";
import { GROUND_STATE } from "./ground.js";
import { FL, KEPT, farShadows, floraAdd, floraDrop, impostorGeometry, impostorMaterial, impostorShadowMaterial, impostorShadowMesh, plantColour, reachKind } from "./flora.js";
import { biomeFloraHome } from "./biomeflora.js";
import { PLANTS, TIERS as PLANT_TIERS } from "../data/scenery.js";
import { PLANT_NAMES } from "./scatter.js";
import { epicIsles, woodsAt } from "./epic.js";
import { runJob } from "./epicgen.js";
import { LOAD, grounded, room } from "./load.js";
import { BUILD, TIERS } from "../data/epic.js";
import { built, seenOnce } from "../render/engine.js";
import { makeWaters, watersFrame, dropWaters } from "../render/inland.js";
import { lifeFrame, makeLife, dropLife } from "./wildlife.js";
import { finderFrame, makeFinds, dropFinds } from "./epicfinds.js";
import { atHome } from "./origin.js";
import { creaturesFrame, dropCreatures, makeCreatures, creatureMeshes } from "../life/creatures.js";
import { warmList } from "../render/warm.js";
import { dropIceLife, iceLifeFrame, makeIceLife } from "../life/iceview.js";
import { choirFrame, forestFrame } from "../life/voices.js";
import { LIGHT } from "./daytime.js";
import { LOOK_NEW, surfaceLibrary } from "../render/surfaces.js";
import { BALANCED_SCALE, LANDS, MOUNTAIN, SHADE, STONES, SURFACES } from "../data/surfaces.js";
import { landNodes, landScans } from "./epicground.js";
import { LN } from "./land.js";
import { hasRelief } from "./scanground.js";
import { skin } from "./isleskin.js";
import { FAR, VIEW } from "../data/isleview.js";
import { caveFrame, dropCave, makeCaveView, redress } from "./caveview.js";
import { dropIce, iceFrame, makeIce } from "../render/ice.js";
import { tier, tierOf } from "../render/tier.js";

// ---------- the authored islands, drawn ----------
// docs/ARCHITECTURE.md ("The Sleeping Isles"). An island (world/epic.js) is far bigger than the chain's, so it has its own
// drawing. From beyond the tier's `far` it is one coarse mesh; nearer, a quadtree of ground tiles, finer the nearer, each
// with skirts. Over both lies the relief map, one picture of the whole island (height, normal, canopy) that lights the
// far ground in more detail than its mesh has, and a light map: which slopes the mountains keep the sun from, worked out
// again as the sun moves. The ground is one material: the Blender texture sets by height and slope, the rock projected
// from three sides (so a cliff is rock and not stretched grass) in beds and streaks, moss and fern on all but the
// sheerest of it, and beyond the plants' reach the forest's canopy. The trees come in chunks of CHUNK m: far off as
// impostors, near the camera as models with every other island's (world/flora.js).
// Everything is made in Web Workers (world/epicgen.js) and put into the scene a piece or a few a frame.
// The water is render/inland.js, the animals world/wildlife.js, the hidden things' looks world/epicfinds.js.
export const EL = { views: new Map(), jobs: { queue: [], busy: 0, id: 1, wait: new Map(), workers: null, failed: false }, ready: [], stats: { tiles: 0, chunks: 0, impostors: 0, made: 0 }, tier: "", first: null, want: new Set() };
// (want: islands held ready however far off they are: a challenge's, src/run.js)
// a view's tiles start as V.top by V.top squares of TOP m: as many as cover the island
const TOP = 2816, CHUNK = 1056;
// (the trees can have a tier of their own: Settings, Graphics)
export const epicTier = () => { const T = tierOf(TIERS, "epic"), P = tierOf(TIERS, "epic", "trees"); return T === P ? T : { ...T, trees: P.trees }; };
const tierKey = () => tier() + tier("trees");

// ---------- jobs ----------
const J = EL.jobs;
LOAD.busy.push(() => J.wait.size);
function workers() {
    if (J.workers || J.failed) return J.workers;
    if (typeof Worker === "undefined" || /[?&]noworkers\b/.test(location.search)) { J.failed = true; return null; }
    try {
        J.workers = Array.from({ length: epicTier().workers }, () => {
            const w = new Worker(new URL("./epicworker.js", import.meta.url), { type: "module" });
            w.busy = false;
            w.onmessage = e => { w.busy = false; const p = J.wait.get(e.data.id); J.wait.delete(e.data.id); if (p) { if (e.data.error) console.warn("epic island worker:", e.data.error); p.done(e.data.r || null); } pump(); };
            w.onerror = e => { e.preventDefault && e.preventDefault(); console.warn("epic islands: a worker failed; making them here", e.message || ""); J.failed = true; for (const q of J.wait.values()) J.queue.push(q); J.wait.clear(); J.workers = null; };
            return w;
        });
    } catch (e) { J.failed = true; J.workers = null; }
    return J.workers;
}
// ask for a piece: pri, the lower the sooner (a number or a function, asked again each time); at: a worker by number, for
// jobs that lean on what it keeps
const mainState = {};
// (hold: asked while the aircraft has not left the ground; true: not started before it has)
export function job(m, pri, at = -1, hold = null) { return new Promise(done => { J.queue.push({ m, pri, done, at, hold }); }); }
// (EL.first: the island someone waits for, its work before the others')
const priOf = q => (typeof q.pri === "function" ? q.pri() : q.pri) + (EL.first && q.m.key !== EL.first ? 1e8 : 0);
function pump() {
    const W = workers();
    if (!J.queue.length) return;
    J.queue.sort((a, b) => priOf(a) - priOf(b));
    if (W) {
        for (let k = 0; k < W.length; k++) {
            const w = W[k]; if (w.busy) continue;
            if (!room()) break;
            const i = J.queue.findIndex(q => (q.at < 0 || q.at === k) && !(q.hold && grounded() && q.hold()));
            if (i < 0) continue;
            const q = J.queue.splice(i, 1)[0], id = J.id++;
            w.busy = true; J.wait.set(id, q); w.postMessage(Object.assign({ id }, q.m));
        }
    }
}
// without workers: a job a frame here
function pumpHere() {
    if (workers() || !J.queue.length) return;
    J.queue.sort((a, b) => priOf(a) - priOf(b));
    const q = J.queue.shift();
    let r = null; try { r = runJob(q.m, mainState); } catch (e) { console.warn("epic islands:", e); }
    q.done(r);
}

// ---------- the haze over something tall ----------
// The haze lies low, so a mountain's top stands out of it: the haze between the eye and a point is thinned by how much of
// the way is above it (the mean, up the line of sight, of the thinning the weather gives a camera that high). In clear
// weather an island far off comes through less of it still (src/data/isleview.js FAR), so that its shape can be told
const farWeight = d => smoothstep(FAR.from, FAR.to, d);
const HZ0 = 120, HZ = 1100;
// how much of it: less off dark ground, and less at its foot than up its peaks, so that an island sits in the air; most off
// pale ground, whose own colour is near the haze's and is lost in it
const thinBy = () => mix(mix(float(FAR.thin[0]), float(FAR.thin[1]), smoothstep(0, FAR.peak, positionWorld.y)), float(FAR.pale), smoothstep(0.2, 0.4, luminance(diffuseColor.rgb)));
const tall = thinned => {
    const yc = max(cameraPosition.y, 0), yp = max(positionWorld.y, 0), F = y => y.min(HZ0).add(log(max(y.sub(HZ0), 0).div(HZ).add(1)).mul(HZ));
    const lo = min(yc, yp), hi = max(yc, yp), here = float(1).div(max(yc.sub(300), 0).div(700).add(1));
    // (level with the eye the mean is the thinning at that height: 1 there drew a bright line across the mountains, 8 m tall)
    const level = float(1).div(max(hi.add(lo).mul(0.5).sub(HZ0), 0).div(HZ).add(1));
    const m = select(hi.sub(lo).greaterThan(4), F(hi).sub(F(lo)).div(max(hi.sub(lo), 1)), level).div(here).min(1);
    const far = positionView.z.negate(), clear = float(1).sub(smoothstep(FAR.clear[0], FAR.clear[1], fogDensity)), share = mix(float(FAR.low), float(FAR.haze), smoothstep(0, FAR.foot, positionWorld.y));
    // (and in the middle distance, in clear weather, less of it: FAR.thin)
    const mid = smoothstep(FAR.band[0], FAR.band[1], far).mul(smoothstep(FAR.band[2], FAR.band[3], far).oneMinus()).mul(clear);
    const h = hazeOf(far.mul(m).mul(mix(float(1), share, farWeight(far).mul(clear)))).mul(thinned ? thinBy().mul(mid).oneMinus() : float(1));
    // (and wholly into the haze before the camera's reach ends, or it would be cut there in full view)
    return mix(h, float(1), smoothstep(cameraFar.mul(FAR.fade[0]), cameraFar.mul(FAR.fade[1]), far));
};
export const tallHaze = tall(true);
// (the cloud banks and mists are the sky's: none of their haze is taken off)
export const skyHaze = tall(false);
// far off, white sand and rock are no brighter than the air round them lets them be: a land's light, not paper's
const farDim = c => {
    const seen = positionWorld.sub(cameraPosition), sky = luminance(hazeColor(normalize(seen))).mul(FAR.white), lum = max(luminance(c), 0.0001);
    // (and in the middle distance sand is warmed, or it is the haze's own colour: warm is what is redder than it is blue)
    const d = length(seen), warm = smoothstep(FAR.band[0], FAR.band[1], d).mul(smoothstep(FAR.band[2], FAR.band[3], d).oneMinus()).mul(smoothstep(0.08, 0.25, c.r.sub(c.b).div(lum)));
    return c.mul(mix(vec3(1), vec3(...FAR.warm), warm)).mul(mix(float(1), min(float(1), sky.div(lum)), farWeight(d)));
};

// A rough surface seen against the light: three.js has any material mirror all of the light at a grazing angle, which put a
// pale sheen over crowns and grass towards the sun. Leaves hide it among each other: only k of it is left
function dull(m, k) { const was = m.setupSpecular; m.setupSpecular = function () { was.call(this); specularF90.assign(k); }; }

// ---------- the ground's material ----------
// U: the island's uniforms and pictures: at (its middle), size (the pictures' width), relief, light, shade
export function islandUniforms(isle) {
    const blank = new THREE.DataTexture(new Uint16Array(4), 1, 1, THREE.RGBAFormat, THREE.HalfFloatType); blank.needsUpdate = true;
    const lit = new THREE.DataTexture(new Uint8Array([255, 255, 0, 255]), 1, 1); lit.needsUpdate = true;
    // (the sampler a material gets is its stand-in's: with a DataTexture's own, nearest, the maps would show their texels as squares)
    for (const t of [blank, lit]) { t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; }
    return { guano: isle.D.guano || null, at: uniform(new THREE.Vector2(isle.X, isle.Z)), size: 2 * isle.D.R, warm: !!isle.D.reef, reef: isle.D.reef || null, bed: isle.D.seabed || undefined, relief: texture(blank), light: texture(lit), land: texture(Object.assign(lit.clone(), { anisotropy: 4 })), has: uniform(0), shade: uniform(0.35), sunC: uniform(new THREE.Color(1, 1, 1)), skyC: uniform(new THREE.Color(0.3, 0.4, 0.5)), sun: uniform(new THREE.Vector3(0, 1, 0)), night: uniform(0), time: uniform(0) };
}
export const reliefUv = (U, xz) => xz.sub(U.at).div(U.size).add(0.5);
// how much of its light a point keeps: the mountains' shadow and how open its sky is
export const lightAt = (U, xz) => { const l = U.light.sample(reliefUv(U, xz)); return mix(U.shade.mul(0.5).add(0.5), float(1), l.r).mul(mix(float(0.62), float(1), l.g)); };
const PAL = Object.fromEntries(Object.entries({ grass: "#5d7a35", grass2: "#43602a", fern: "#38561f", moss: "#5a6b2f", canopy: "#2f4c1d", canopy2: "#4c6d2b", rock: "#7d766b", rock2: "#4b463f", pale: "#a39a8a", sand: "#cbb98f", wet: "#8e7d60", silt: "#5f5a43", shallow: "#7fc2b4", deep: "#25627a", abyss: "#062236", mown: "#6a8a3c", earth: "#6b5438", straw: "#948a4c" }).map(([k, v]) => { const c = lin(v); return [k, vec3(c.r, c.g, c.b)]; }));
const abyss = uniform(floor.material.color.clone().multiplyScalar(1 / EXPOSURE.base));
// lib, stone: the scanned surfaces (render/surfaces.js) and which of them (src/data/surfaces.js STONES), for an island that has them.
// They give the ground near by its grain, laid over the same broad colours, so near and far agree
export function groundMat(U, tier, solid = false, { lib = null, stone = null } = {}) {
    const A = !lib && GROUND_STATE.state === "ready" ? GROUND_STATE : null, ST = stone && Object.fromEntries(Object.entries(stone.colours).map(([k, v]) => { const c = lin(v); return [k, vec3(c.r, c.g, c.b)]; })), two = !!A && tier.triplanar;
    const W = positionWorld, P = W.xz.sub(U.at), dist = length(cameraPosition.sub(W)), y = W.y;
    // Without the relief (Low and Medium) a noise that comes round every few tens of metres is the pattern one sees from the
    // air: a lattice over every slope, at any angle. There each of those gives way to its own mean (render/sea.js noiseTex:
    // red 0.493, green 0.433) from 90 to 300 m off, where its repeats start to stand side by side; the broad ones, from
    // 80 m to a repeat, keep the meadows' and the woods' patches. No reading of a picture more than before
    const coarse = !hasRelief(), lost = smoothstep(90, 300, dist);
    const n2 = (k, ch, o = 0) => { const n = texture(noiseTex, P.div(k).add(o))[ch]; return coarse && k <= 40 ? mix(n, float(ch === "r" ? 0.493 : 0.433), lost) : n; };
    const hm = U.relief.sample(reliefUv(U, W.xz)), NF = vec3(hm.g, sqrt(max(float(1).sub(hm.g.mul(hm.g)).sub(hm.b.mul(hm.b)), 0.01)), hm.b);
    let N = normalize(normalWorld);
    if (!solid) N = normalize(mix(N, NF, smoothstep(500, 1800, dist).mul(U.has)));
    const mixA = solid ? vec4(0, 0, 0, 1) : attribute("aMix", "vec4");
    const big = n2(410, "r"), mid = n2(83, "g"), fine = n2(17, "r"), up = N.y;
    // ----- rock: seen from its two sides, near and (six times larger) far, in faint beds, darker where water runs down it
    const bw = pow(max(N.xz.abs(), 0.001), vec2(3)), wx = bw.x.div(bw.x.add(bw.y));
    // (each reading pushed about by a slower one and turned, so no repeat of the picture lines up into a weave)
    const push = vec2(n2(233, "r", 0.7).sub(0.5), n2(187, "g", 0.2).sub(0.5));
    const sideNoise = (k, ky, ch, tilt = 0.31, w = 1.1) => { const at = (u, o) => vec2(u.div(k).add(y.mul(tilt).div(ky)).add(o), y.div(ky).sub(u.mul(tilt).div(k))).add(push.mul(w)); return mix(texture(noiseTex, at(P.x, 0))[ch], texture(noiseTex, at(P.y, 0.37))[ch], wx); };
    const bed = sideNoise(1400, 95, "g", 0.05, 0.4), streak = sideNoise(173, 900, "r", 0.03, 1.3).add(sideNoise(391, 1500, "g", 0.05, 1.6)).mul(0.5), off = smoothstep(700, 3200, dist),
        // (far off, the fine noise would show its own repeat as a weave over the whole face: broader noise takes its place)
        crack = mix(sideNoise(97, 121, "g", 0.4), sideNoise(613, 780, "g", 0.4, 2), off.mul(0.9)), crack2 = two ? mix(sideNoise(29, 33, "r", -0.55), sideNoise(271, 330, "r", -0.55, 1.6), off.mul(0.9)) : sideNoise(29, 33, "r", -0.55);
    const L = name => int(A.sets.indexOf(name)), tex = (name, uv) => texture(A.color, uv).depth(L(name));
    let rock = mix(PAL.rock2, PAL.rock, crack.mul(0.8).add(crack2.mul(0.45)).sub(0.12).clamp(0, 1.2));
    if (A) {
        const S = (n, k, o) => { const sw = push.mul(k > 20 ? 0.9 : 0.3); return mix(tex(n, vec2(P.x.div(k).add(o), y.div(k)).add(sw)).rgb, tex(n, vec2(P.y.div(k).add(o), y.div(k)).add(sw)).rgb, wx); };
        const near = S("volcanic_rock", 6.5, 0).mul(vec3(1.75, 1.64, 1.5)), farA = S("volcanic_rock", 37, 0.31).mul(vec3(1.78, 1.66, 1.5)), farB = S("mossy_rock", 131, 0.13).mul(vec3(1.0, 0.86, 0.72));
        rock = mix(near, mix(farA, farB, smoothstep(0.3, 0.7, mid).mul(0.7).add(0.15)), smoothstep(40, 700, dist).mul(0.65).add(0.25)).mul(crack.mul(0.9).add(0.55)).mul(crack2.mul(0.5).add(0.75));
        rock = mix(rock, mix(PAL.rock2, PAL.rock, crack.mul(0.7).add(crack2.mul(0.5)).clamp(0, 1.15)).mul(1.05), off.mul(0.7));
    }
    rock = rock.mul(mix(vec3(0.86, 0.84, 0.82), vec3(1.2, 1.13, 1.02), smoothstep(0.35, 0.65, bed))).mul(mix(float(0.62), float(1.06), smoothstep(0.28, 0.55, streak)));
    if (ST) {
        // old reef limestone: pale, stained black where water runs and rusty beside it, and eaten away dark along the tide's line
        const run = smoothstep(0.52, 0.3, streak), rust = smoothstep(0.5, 0.72, sideNoise(211, 640, "g", 0.04, 1.2));
        rock = mix(ST.dark, ST.light, crack.mul(0.75).add(crack2.mul(0.45)).sub(0.05).clamp(0, 1.1)).mul(mix(vec3(0.9, 0.89, 0.87), vec3(1.12, 1.09, 1.03), smoothstep(0.35, 0.65, bed)));
        rock = mix(mix(rock, ST.rust, rust.mul(0.38)), ST.stain, run.mul(0.62));
        rock = mix(rock, ST.tide, smoothstep(3.4, 1.2, y.add(mid.sub(0.5).mul(2))).mul(0.85));
    }
    // where seabirds sit (data/epic.js guano): the pillar white at the top and streaked down from it, seen from kilometres off
    let white = null;
    if (U.guano) {
        let w = float(0);
        for (const [x, z, top, r] of U.guano) w = max(w, smoothstep(r + 26, r + 2, length(P.sub(vec2(x, z)))).mul(smoothstep(top - 105, top - 4, y)));
        const drip = sideNoise(19, 420, "r", 0.02, 0.5), speck = n2(3.1, "g", 0.4);
        // (thick at the very top, then in long drips down the face)
        white = smoothstep(0.42, 0.72, w.mul(w).mul(0.9).add(drip.sub(0.5).mul(1.5).mul(w)).add(speck.sub(0.5).mul(0.25))).mul(0.92);
        rock = mix(rock, vec3(0.74, 0.73, 0.66), white);
    }
    // ----- what clings to it: moss and fern on all but the sheerest, in tongues down the gullies
    const hold = up.add(mid.sub(0.5).mul(0.42)).add(fine.sub(0.5).mul(0.22)).add(crack.sub(0.5).mul(0.3)).add(crack2.sub(0.5).mul(0.3)).add(streak.sub(0.5).mul(-0.25).mul(smoothstep(0.84, 0.55, up)));
    let fern = mix(PAL.fern, PAL.moss, smoothstep(0.35, 0.7, mid)).mul(fine.mul(0.7).add(0.62));
    // ----- open ground: grass, drier and paler up high; the forest's floor under the trees
    let grass = mix(PAL.grass2, PAL.grass, smoothstep(0.3, 0.7, mid)).mul(fine.mul(0.2).add(0.9));
    grass = mix(grass, PAL.moss.mul(1.15), smoothstep(700, 1050, y).mul(0.7));
    // no meadow is one green: straw where it is dry, deep where the wet lies, earth showing through where it is thin
    {
        const lie = n2(271, "g", 0.63).mul(0.55).add(n2(97, "r", 0.18).mul(0.4)).add(fine.mul(0.05)), thin = n2(139, "r", 0.44).mul(0.85).add(n2(23, "g", 0.27).mul(0.15));
        grass = mix(grass, PAL.straw.mul(fine.mul(0.6).add(0.62)), smoothstep(0.5, 0.68, lie).mul(0.42));
        grass = mix(grass, PAL.fern.mul(fine.mul(0.5).add(0.5)), smoothstep(0.47, 0.33, lie).mul(0.7));
        grass = mix(grass, PAL.earth.mul(fine.mul(0.7).add(0.6)), smoothstep(0.58, 0.7, thin).mul(0.5)).mul(vec3(1.42, 1.32, 0.95));
    }
    let soil = PAL.earth.mul(0.55);
    if (A) {
        const g = tex("tropical_grass", P.div(3.4)), g2 = tex("tropical_grass", vec2(P.x.mul(0.8).sub(P.y.mul(0.6)), P.x.mul(0.6).add(P.y.mul(0.8))).div(23)), gn = luminance(mix(g, g2, smoothstep(20, 160, dist).mul(0.7)).rgb).mul(7).clamp(0.3, 1.9), gl = coarse ? mix(gn, float(1), lost) : gn;   // (turned, 23 m to a repeat)
        grass = grass.mul(gl.mul(0.4).add(0.65)); fern = fern.mul(gl.mul(0.7).add(0.35));
        soil = tex("forest_floor", P.div(4)).rgb.mul(vec3(0.8, 0.82, 0.62));
    }
    // under the trees: litter and shade, with low green over most of it
    soil = mix(soil.mul(0.62), PAL.fern.mul(fine.mul(0.55).add(0.32)), smoothstep(0.3, 0.52, mid.mul(0.45).add(fine.mul(0.55))).mul(0.85));
    const wood = solid ? float(0) : mix(mixA.x, hm.a, smoothstep(700, 1600, dist).mul(U.has));
    // ----- beyond the models the forest is seen from above: crowns, darker between them, no two quite the same green
    // (far off, the crowns' own noise, 31 m to a repeat, was a lattice over every green slope: there its mean stands for it)
    const crown = coarse ? n2(31, "g", 0.21) : mix(n2(31, "g", 0.21), float(0.5), smoothstep(700, 2000, dist)), crown2 = n2(12, "r", 0.6), far = smoothstep(90, 380, dist);
    let canopy = mix(PAL.canopy, PAL.canopy2, smoothstep(0.32, 0.7, crown.mul(0.6).add(big.mul(0.5)))).mul(crown2.mul(0.9).add(crown.mul(0.7)).add(0.18));
    canopy = canopy.mul(mix(0.5, 1, smoothstep(700, 1700, dist)));   // (the ground in the shade between the trees while they still stand close on it)
    const leafy = wood.mul(far);
    let c = mix(grass, soil, wood.mul(far.oneMinus()).mul(0.9));
    c = mix(c, fern, smoothstep(0.86, 0.7, up));
    c = mix(c, canopy, smoothstep(0.12, 0.55, leafy.add(crown.sub(0.5).mul(0.3))));
    c = mix(c, PAL.mown.mul(fine.mul(0.15).add(0.92)), mixA.z.mul(0.7));
    // trodden earth, where people have been
    c = mix(c, PAL.earth.mul(fine.mul(0.9).add(0.55)), mixA.w.oneMinus().mul(0.9));
    const bare = smoothstep(0.52, 0.36, hold).toVar();
    c = mix(c, rock, bare);
    // ----- the shore: sand, wet sand; the lakes' and rivers' silt and stones; the sea's floor
    const beachTop = mid.mul(2.4).add(1.2), sand = smoothstep(beachTop.add(1.1), beachTop, y).mul(smoothstep(0.7, 0.86, up)), wetSand = smoothstep(0.75, 0.1, y);
    let sandC = mix(PAL.sand, PAL.wet, wetSand).mul(fine.mul(0.35).add(0.82));
    if (A) sandC = sandC.mul(luminance(tex("beach_sand", P.div(4)).rgb).mul(2.2).clamp(0.5, 1.5));
    c = mix(c, sandC, sand);
    // (the sea's edge runs up it and back: render/clearwater.js swash)
    const SW = solid ? null : swash(W), wetSw = SW ? SW.wet.mul(sand) : float(0);
    if (SW) c = mix(c.mul(wetSw.mul(-0.38).add(1)), vec3(0.75, 0.78, 0.8), SW.rim.mul(sand));
    c = mix(c, PAL.silt.mul(fine.mul(1.1).add(0.35)), smoothstep(0.25, 0.8, mixA.y).mul(0.92));
    const under = smoothstep(-0.2, -1.4, y);
    // (where the water is clear, warm seas, the floor is what is seen through it: render/clearwater.js)
    const F = U.warm && !solid ? floorPaint(U.reef, P, max(y.negate(), 0), W, !lib, U.bed) : null, sunk = smoothstep(0.05, -0.45, y);
    if (F) c = mix(c, F.albedo, sunk);
    else {
        c = mix(c, mix(PAL.shallow, PAL.deep, smoothstep(-1, -9, y)), under.mul(solid ? 0 : 1));
        // (an island with a bed of its own shows it through the shallows)
        if (U.bed && !solid) c = mix(c, vec3(...U.bed.sand), under.mul(smoothstep(-9, -2, y)));
    }
    // a rock's foot in the sea: dark and wet as far as the water reaches
    const wetRock = solid && U.warm ? smoothstep(1.5, 0.35, y.add(mid.sub(0.5).mul(0.9))) : float(0);
    if (solid && U.warm) c = c.mul(mix(vec3(1), vec3(0.36, 0.38, 0.36), wetRock));
    if (solid && U.warm) c = mix(c, vec3(0.75, 0.78, 0.78), washUp(y, W));
    // ----- the scans: each surface's own light and dark, its stones and blades, over the colours above
    const pBump = lib ? property("vec3", "epicBump") : null;
    if (lib) {
        const hq = !!lib.data, scale = s => hq ? 1 : BALANCED_SCALE[s] || BALANCED_SCALE.other;
        const w = { rock: bare, sand: sand.mul(bare.oneMinus()), floor: solid ? null : wood.mul(far.oneMinus()).mul(bare.oneMinus()).mul(sand.oneMinus()) };
        const grain = Fn(() => {
            const P3 = vec3(P.x, y, P.y).toVar(), g = lib.grads(P3), out = vec3(0).toVar(), b = vec3(0).toVar(), left = float(1).toVar();
            const put = (slot, k, o = {}) => { const s = lib.layer(stone[slot], { P: P3, N, g, w: k, dist, scale: scale(slot), pick: mid, ...o }), avg = vec3(...SURFACES[stone[slot]].avg); out.addAssign(s.albedo.div(avg).clamp(0.25, 2.2).mul(s.ao).mul(k)); b.addAssign(s.bump.mul(k)); left.subAssign(k); };
            put("rock", w.rock.toVar(), { cliff: true });
            if (!solid) { put("sand", w.sand.toVar()); put("floor", w.floor.toVar()); put("grass", w.rock.oneMinus().sub(w.sand).sub(w.floor).max(0).mul(leafy.oneMinus()).toVar()); }
            out.addAssign(left.max(0));
            if (hq) { const s = lib.layer(stone.rock, { P: P3.add(vec3(7, 3, 11)), N, g, w: w.rock, dist: dist.mul(0.35), cliff: true, scale: stone.big, pick: mid }); out.mulAssign(mix(vec3(1), s.albedo.div(vec3(...SURFACES[stone.rock].avg)).clamp(0.5, 1.7), w.rock.mul(0.8))); b.addAssign(s.bump.mul(w.rock)); }
            pBump.assign(b.mul(mix(float(1), float(0.3), smoothstep(60, 500, dist))));
            return out;
        })();
        c = c.mul(mix(vec3(1), grain, smoothstep(0.3, -0.8, y).oneMinus()));
    }
    // light: the mountains' shadows and the open sky; the night glow of what grows in some places (epicfinds) is its own
    // (read a little way out from a wall's face: a texel is wide, and a cliff's top is sunlit when its face isn't)
    const l = U.light.sample(reliefUv(U, W.xz.add(N.xz.mul(smoothstep(0.75, 0.4, up)).mul(26))));
    const sh = mix(U.shade, float(1), l.r).mul(mix(float(0.62), float(1), l.g));
    const m = new THREE.MeshStandardNodeMaterial({ metalness: 0 });
    m.colorNode = vec4(c.mul(solid ? sh.max(0.4) : sh), 1);
    m.roughnessNode = mix(mix(mix(mix(float(0.95), float(0.8), bare), float(0.5), max(mixA.y.mul(0.8), sand.mul(wetSand))), float(0.28), wetRock), float(0.22), wetSw);
    // ----- relief finer than the mesh: the crowns' roundness, the crags
    {
        const lump = vec3(n2(26, "r", 0.1).sub(0.5), 0, n2(26, "g", 0.45).sub(0.5)).mul(1.7).mul(leafy).mul(smoothstep(6000, 1500, dist));
        const crags = vec3(crack.sub(0.5), crack2.sub(0.5).mul(0.9), crack2.sub(crack)).mul(1.5).mul(bare).mul(smoothstep(7000, 600, dist));
        let fineN = vec3(0);
        if (A && A.normal && two) {
            // the rock's own normals, close by
            const nS = uv => texture(A.normal, uv).depth(L("volcanic_rock")).rgb.mul(2).sub(1), a = nS(vec2(P.x.div(6.5), y.div(6.5))), b = nS(vec2(P.y.div(6.5), y.div(6.5)));
            fineN = mix(vec3(a.x, a.y, 0), vec3(0, b.y, b.x), wx).mul(1.1).mul(bare).mul(smoothstep(420, 60, dist));
        }
        if (lib && lib.data) fineN = pBump;
        const bent = normalize(N.add(lump).add(crags).add(fineN));
        m.normalNode = normalize(cameraViewMatrix.mul(vec4(F ? normalize(mix(bent, normalize(N.add(F.bump)), sunk)) : bent, 0)).xyz);
    }
    m.afterLight = U.warm ? c => farDim(underWater(c, W, { caustics: !!lib })) : c => farDim(mix(c, abyss, smoothstep(0.5, 15, y.negate())));
    if (U.warm && !solid) sunkLight(m, W);
    m.hazeNode = tallHaze;
    dull(m, mix(float(1), float(0.15), smoothstep(0.75, 0.93, m.roughnessNode)));
    m.userData.epic = true;
    return m;
}

// an island whose ground is drawn from the land map (its `look` in src/data/epic.js: world/epicground.js); mask: in flat colours
const MASK = typeof location !== "undefined" && /[?&]landmask\b/.test(location.search);
function landMat(U, look, lib, solid) {
    const m = new THREE.MeshStandardNodeMaterial({ metalness: 0 }), n = (EL.landNodes || landNodes)(U, look, lib, { solid, mask: EL.mask ?? MASK, reliefUv });
    m.colorNode = n.color; m.roughnessNode = n.rough; m.normalNode = n.normal; if (n.ao) m.aoNode = n.ao;
    m.afterLight = U.warm ? c => farDim(underWater(c, positionWorld)) : c => farDim(mix(c, abyss, smoothstep(0.5, 15, positionWorld.y.negate())));
    if (U.warm && !solid) sunkLight(m, positionWorld);
    m.hazeNode = tallHaze; dull(m, float(0.15)); m.userData.epic = true;
    return m;
}

// ---------- a view of one island ----------
const WAIT_SCANS = 5000, NEAR_SHOWN = 6000;   // ms; m from its shore
const MAPS = 6000;
const ROCKS = 9000;   // m from its shore: beyond it an island's standing rock is not drawn (and its shader not wanted)
function makeView(isle) {
    const group = new THREE.Group(); group.name = "epic " + isle.key;
    // (detail: an island of slender things is drawn finer from further off: src/data/epic.js)
    const U = islandUniforms(isle), k = isle.D.detail || 1, E = epicTier(), T = k === 1 ? E : { ...E, split: E.split * k, farCells: Math.min(256, E.farCells * 2), far: E.far * k };
    const V = { isle, group, U, T, tiles: new Map(), chunks: new Map(), far: null, H: null, N: 0, size: 2 * isle.D.R, light: { at: new THREE.Vector3(0, -9, 0), busy: false }, top: Math.max(4, Math.ceil(2 * isle.D.R / TOP)), dead: false, at: new THREE.Vector3(1e9, 0, 0), solids: [], drawn: new Set() };
    // (High and Ultra draw the first island from the land map too, with the mountains' big scans)
    const land = LOOK_NEW && LANDS[isle.D.look] ? isle.D.look : LOOK_NEW && hasRelief() && !isle.D.stone ? "basin" : null;
    if (land) { V.land = land; V.ground = skin(landMat(U, land, null, false), V); V.rock = skin(landMat(U, land, null, true), V, true); V.withSets = true; surfaceLibrary([...landScans(land), ...(hasRelief() ? MOUNTAIN.scans : [])]).then(lib => EL.ready.push(() => { V.wait = 0; if (!V.dead && lib) { V.look = { lib }; dress(V); } })); }
    else { V.ground = skin(groundMat(U, T), V); V.rock = skin(groundMat(U, T, true), V, true); V.withSets = GROUND_STATE.state === "ready"; }
    const stone = !land && LOOK_NEW && STONES[isle.D.stone];
    if (stone) surfaceLibrary([stone.rock, stone.grass, stone.floor, stone.sand]).then(lib => EL.ready.push(() => { V.wait = 0; if (V.dead) return; if (lib) { V.withSets = true; V.look = { lib, stone }; dress(V); } }));
    group.userData.epicView = V;
    // (its ground's shader takes three.js a tenth of a second to put together, once plain and once more when the scans are in: an island still
    // far off is not shown until they are, a second or so, and is put together once)
    V.wait = land || stone ? performance.now() + WAIT_SCANS : 0;
    // the far mesh first, then the relief map in strips, then the solids
    const ROOT = V.top * TOP; V.root = -ROOT / 2;
    job({ what: "tile", key: isle.key, x0: -ROOT / 2, z0: -ROOT / 2, size: ROOT, n: T.farCells }, -3e6).then(r => EL.ready.push(() => { if (V.dead || !r) return; V.far = tileMesh(V, r, -ROOT / 2, -ROOT / 2, ROOT); V.far.name = "epic far"; }));
    // (the maps are the dearest work: another island's wait until the aircraft is up, the nearest first. One flown towards
    // is wanted in time: within MAPS m of its shore it waits for nothing)
    const later = () => V.isle.key !== EL.first && !(V.near <= MAPS), by = base => () => base + 20 * Math.max(0, V.near || 0);
    const strips = 8, N = T.relief, half = new Uint16Array(N * N * 4), H = new Float32Array(N * N); let left = strips;
    for (let k = 0; k < strips; k++) job({ what: "relief", key: isle.key, N, j0: k * N / strips, j1: (k + 1) * N / strips }, by(-2e6 + k), -1, later).then(r => { if (r) { half.set(r.half, k * N / strips * N * 4); H.set(r.H, k * N / strips * N); } if (!--left) EL.ready.push(() => reliefIn(V, half, H, N)); });
    if (land) {
        const L = new Uint8Array(LN * LN * 4); let to = strips;
        for (let k = 0; k < strips; k++) job({ what: "land", key: isle.key, j0: k * LN / strips, j1: (k + 1) * LN / strips }, by(-2.5e6 + k), -1, later).then(r => { if (r) L.set(r.out, k * LN / strips * LN * 4); if (!--to) EL.ready.push(() => landIn(V, L)); });
    }
    isle.made3d.forEach((s, i) => s.unseen || job({ what: "solid", key: isle.key, i, cell: s.cell || 3 }, () => 4000 + Math.max(0, V.near || 0)).then(r => EL.ready.push(() => {
        if (V.dead || !r || !r.idx.length) return;
        const g = geometry(r), me = new THREE.Mesh(g, V.rock); me.position.set(isle.X, 0, isle.Z); me.receiveShadow = true; me.castShadow = true; me.name = "epic solid " + s.id; group.add(me); V.solids.push(me);
    })));
    V.waters = makeWaters(V, (m, put) => job(m, -9e5).then(r => EL.ready.push(() => { if (!V.dead && r) put(r); }))); V.life = makeLife(V); V.creatures = makeCreatures(V); V.iceLife = makeIceLife(V); V.finds = makeFinds(V); V.ice = isle.D.ice ? makeIce(V) : null; V.needles = isle.needles ? needleCells(isle) : null; V.cave = isle.under ? makeCaveView(V, caveWays(V)) : null;
    scene.add(group);
    EL.views.set(isle.key, V);
    return V;
}
// The standing rocks (world/needles.js): by squares of NEEDLE m, plain ones for the whole island, finer ones for the squares near the camera
const NEEDLE = 480;
function needleCells(isle) { const M = new Map(); for (const r of isle.needles.list) { const i = Math.floor(r.x / NEEDLE), j = Math.floor(r.z / NEEDLE), k = i + "," + j; if (!M.has(k)) M.set(k, { x0: i * NEEDLE, z0: j * NEEDLE, mesh: [null, null], asked: [false, false] }); } return [...M.values()]; }
function needlesFrame(V, cam) {
    if (V.near > 16000) return;
    const reach = V.T.triplanar ? 1300 : 550, X = cam.x - V.isle.X, Z = cam.z - V.isle.Z;
    for (const c of V.needles) {
        const d = Math.hypot(Math.max(c.x0 - X, 0, X - c.x0 - NEEDLE), Math.max(c.z0 - Z, 0, Z - c.z0 - NEEDLE)), want = d < reach ? 1 : 0;
        for (const f of want ? [0, 1] : [0]) if (!c.asked[f]) {
            c.asked[f] = true;
            job({ what: "needles", key: V.isle.key, x0: c.x0, z0: c.z0, size: NEEDLE, fine: f === 1 }, () => 500 + d + (f ? 0 : -400)).then(r => EL.ready.push(() => { if (V.dead || !r) return; const me = new THREE.Mesh(geometry(r), V.rock); me.position.set(V.isle.X, 0, V.isle.Z); me.receiveShadow = me.castShadow = true; me.visible = false; me.name = "needles"; V.group.add(me); c.mesh[f] = me; }));
        }
        const show = want && c.mesh[1] ? 1 : 0; c.mesh.forEach((m, f) => { if (m) m.visible = f === show; });
    }
}
// the ground's and the rock's materials made again, with what has come in since
async function dress(V) {
    const g = skin(V.land ? landMat(V.U, V.land, V.look.lib, false) : groundMat(V.U, V.T, false, V.look), V), r = skin(V.land ? landMat(V.U, V.land, V.look.lib, true) : groundMat(V.U, V.T, true, V.look), V, true), n = V.dressing = (V.dressing || 0) + 1;
    // (in view already: the old ones until the new are ready)
    if (V.far && V.group.visible) await Promise.all([built(g, V.far), V.solids.length && V.near < 9000 ? built(r, V.solids[0]) : null]);
    if (V.dead || V.dressing !== n) { g.dispose(); r.dispose(); return; }
    V.group.traverse(o => { if (o.material === V.ground) o.material = g; else if (o.material === V.rock) o.material = r; });
    V.ground.dispose(); V.rock.dispose(); V.ground = g; V.rock = r;
    if (V.cave) redress(V, caveWays(V));
}
const caveWays = V => ({ job, ready: f => EL.ready.push(f), rock: () => skin(V.land ? landMat({ ...V.U, warm: false }, V.land, V.look && V.look.lib || null, true) : groundMat({ ...V.U, warm: false }, V.T, true, V.look), V, true) });
// (for the shots: the ground drawn by another epicground.js, or as the mask in flat colours, without starting again)
EL.relook = (nodes, mask) => { EL.landNodes = nodes; EL.mask = mask; for (const V of EL.views.values()) if (V.land && V.look) dress(V); };
function geometry(r, box) {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(r.pos, 3)); g.setAttribute("normal", new THREE.BufferAttribute(r.nrm, 3));
    if (r.mix) g.setAttribute("aMix", new THREE.BufferAttribute(r.mix, 4, true));
    g.setIndex(new THREE.BufferAttribute(r.idx, 1));
    if (box) { g.boundingBox = box; g.boundingSphere = box.getBoundingSphere(new THREE.Sphere()); } else g.computeBoundingSphere();
    return g;
}
function tileMesh(V, r, x0, z0, size) {
    const g = geometry(r, new THREE.Box3(new THREE.Vector3(0, r.lo, 0), new THREE.Vector3(size, r.hi, size))), me = new THREE.Mesh(g, V.ground);
    me.name = "epic tile";
    me.position.set(V.isle.X + x0, 0, V.isle.Z + z0); me.receiveShadow = true; me.visible = false;
    // into the shore map (render/sea.js: the shallows and the surf)
    me.layers.enable(1);
    V.group.add(me);
    return me;
}
function reliefIn(V, d, H, N) {
    if (V.dead) return;
    const t = new THREE.DataTexture(d, N, N, THREE.RGBAFormat, THREE.HalfFloatType);
    t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
    const old = V.U.relief.value; V.U.relief.value = t; old.dispose(); V.U.has.value = 1;
    V.H = H; V.N = N;
    // the light's worker keeps the heights
    job({ what: "heights", key: V.isle.key, H: H.slice() }, -1e6, 0).then(() => { V.light.ready = true; });
}
// the land map (world/land.js): what the ground is made of, a byte each
function landIn(V, L) {
    if (V.dead) return;
    V.isle.C.land.take(L);   // (the wheels, the animals and the tufts ask it here)
    const t = new THREE.DataTexture(L, LN, LN); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
    const old = V.U.land.value; V.U.land.value = t; old.dispose();
}
// the height the relief map has at a place (m, from the island's middle): for the drawing, where a guess is enough
export function reliefH(V, x, z) { if (!V.H) return V.isle.C.ground(x, z); const N = V.N, i = Math.min(N - 1, Math.max(0, ((x / V.size + 0.5) * N) | 0)), j = Math.min(N - 1, Math.max(0, ((z / V.size + 0.5) * N) | 0)); return V.H[j * N + i]; }

// ---------- the light map ----------
function lightFrame(V) {
    const L = V.light;
    if (!L.ready || L.busy || (L.at.distanceToSquared(LIGHT) < 0.00016 && L.sky)) return;
    L.busy = true; L.at.copy(LIGHT);
    const M = V.T.light, sky = !L.sky;
    job({ what: "light", key: V.isle.key, N: V.N, size: V.size, M, sun: [LIGHT.x, LIGHT.y, LIGHT.z], sky }, -5e5, 0).then(r => EL.ready.push(() => {
        L.busy = false; if (V.dead || !r) return;
        if (sky) L.sky = r.out.slice(M * M);
        const d = new Uint8Array(M * M * 4); for (let i = 0; i < M * M; i++) { d[i * 4] = r.out[i]; d[i * 4 + 1] = L.sky[i]; d[i * 4 + 3] = 255; }
        L.sun = r.out;
        const t = V.U.light.value;
        if (t.image.width === M) { t.image.data.set(d); t.needsUpdate = true; }
        else { const n = new THREE.DataTexture(d, M, M); n.magFilter = n.minFilter = THREE.LinearFilter; n.needsUpdate = true; V.U.light.value = n; t.dispose(); }
    }));
}

// ---------- which tiles ----------
const _box = new THREE.Vector3();
function selectTiles(V, cam) {
    const T = V.T, want = new Set(), isle = V.isle, cx = cam.x - isle.X, cz = cam.z - isle.Z;
    const get = (x0, z0, size) => {
        const id = `${x0},${z0},${size}`; let t = V.tiles.get(id);
        if (!t) {
            t = { id, x0, z0, size, mesh: null, state: "asked", used: 0 }; V.tiles.set(id, t);
            const mid = size / 2;
            job({ what: "tile", key: isle.key, x0, z0, size, n: T.cells }, () => t.used < V.tick - 30 ? 1e7 : Math.hypot(V.at.x - isle.X - x0 - mid, V.at.z - isle.Z - z0 - mid) - size * 2).then(r => EL.ready.push(() => {
                if (V.dead) return;
                if (!r || r.empty) { t.state = "empty"; return; }
                t.mesh = tileMesh(V, r, x0, z0, size); t.hi = r.hi; t.lo = r.lo; t.state = "ready"; EL.stats.made++; V.fresh = true;
            }));
        }
        t.used = V.tick;
        return t;
    };
    const ok = t => t.state !== "asked";
    // a tile is shown when it is near enough for its size, or stands in for finer ones still being made
    const walk = (x0, z0, size) => {
        const t = get(x0, z0, size);
        const dx = Math.max(x0 - cx, 0, cx - x0 - size), dz = Math.max(z0 - cz, 0, cz - z0 - size), dy = Math.max(0, cam.y - (t.hi ?? 1500)), d = Math.sqrt(dx * dx + dz * dz + dy * dy);
        if (size > T.leaf && d < size * T.split * (1 + d / T.ease) && t.state !== "empty") {
            const h = size / 2, k = [[x0, z0], [x0 + h, z0], [x0, z0 + h], [x0 + h, z0 + h]], kids = k.map(p => get(p[0], p[1], h));
            if (kids.every(ok)) { k.forEach(p => walk(p[0], p[1], h)); return; }
        }
        if (t.mesh) want.add(t);
    };
    const n = V.top, at = i => V.root + i * TOP;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) walk(at(i), at(j), TOP);
    // until the coarse ones are in, the far mesh stays
    const whole = [...Array(n * n).keys()].every(i => ok(V.tiles.get(`${at(i % n)},${at(i / n | 0)},${TOP}`)));
    return whole ? want : null;
}
function tilesFrame(V, cam) {
    const far = V.near > V.T.far;
    let want = null;
    if (!far) want = selectTiles(V, cam);
    if (V.far) V.far.visible = !want;
    for (const t of V.drawn) if (!want || !want.has(t)) { if (t.mesh) t.mesh.visible = false; }
    if (want) for (const t of want) t.mesh.visible = true;
    const next = want || new Set();
    if (next.size !== V.drawn.size || V.fresh) { SHORE.dirty = SHORE.dirty || V.near < 3500; V.fresh = false; }
    V.drawn = next;
    // let go of what hasn't been drawn for a while
    if (V.tiles.size > 700 || far) for (const t of V.tiles.values()) if (t.used < V.tick - (far ? 2000 : 900) && t.state !== "asked") { if (t.mesh) { V.group.remove(t.mesh); t.mesh.geometry.dispose(); } V.tiles.delete(t.id); if (V.tiles.size < 500) break; }
}

// ---------- the forest ----------
// A chunk's impostors are one instanced draw, its thinnest-last order making the first k of them an even thinning
function woodsMaterial(V) {
    if (V.woods || !FL.on) return V.woods;
    const T = V.T, tr = T.trees, U = V.U;
    V.wu = { mesh: uniform(tr.mesh), whole: uniform(Math.min(tr.mesh, tierOf(PLANT_TIERS, "scenery", "trees").whole)), far: uniform(tr.imp), density: uniform(tr.density), gain: uniform(new THREE.Vector3(1, 1, 1)), own: true };
    V.wu.thin = d => mix(float(1), float(tr.thin), smoothstep(tr.full, tr.imp * 0.6, d)); V.wu.rest = tr.thin; V.wu.end = d => smoothstep(tr.imp, tr.imp * 0.72, d);
    const m = impostorMaterial(FL.imp.arr, FL.imp.nArr, V.wu), C = attribute("aP", "vec4");
    m.colorNode = m.colorNode.mul(vec4(vec3(varying(lightAt(U, C.xz))), 1));
    m.hazeNode = tallHaze; dull(m, 0.12);
    V.woods = m;
    // their shadows, far beyond where the near models' end: without them a wood had shade only once you were in it
    V.woodShade = impostorShadowMaterial(FL.imp.arr, { mesh: V.wu.mesh, whole: V.wu.whole, density: V.wu.density, thin: V.wu.thin, rest: V.wu.rest, end: V.wu.end });
    return m;
}
// No two hillsides the same green: some stands yellower and paler, some deep and blue; and crown by crown: here a dark one,
// there one in new leaf, gold or copper. x, z: from the island's middle; t: the tree's own number
const _n = [0, 0], _g = [0, 0, 0], sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function standGreen(x, z, t) {
    const STAND = STANDS[hasRelief() ? 1 : 0];
    const n1 = noiseTex.userData.at(x / 560, z / 560, _n)[0], n2 = noiseTex.userData.at(x / 97, z / 97, _n)[1], f = sm(0.3, 0.72, n1 * 0.5 + n2 * 0.5 + (t - 0.5) * 0.3);
    const k = 0.86 + 0.3 * t, gold = sm(0.9, 0.96, t * 17.3 % 1), red = sm(0.975, 0.985, t * 31.7 % 1);
    for (let c = 0; c < 3; c++) _g[c] = k * STAND[0][c] * (1 + (STAND[1][c] / STAND[0][c] - 1) * f) * (1 + (STAND[2][c] - 1) * gold) * (1 + (STAND[3][c] - 1) * red);
    return _g;
}
const STANDS = [[[0.8, 0.93, 0.72], [1.53, 1.38, 0.74], [1.5, 1.22, 0.62], [1.55, 0.86, 0.6]], [[0.52, 0.62, 0.5], [0.94, 0.87, 0.56], [1.16, 0.96, 0.5], [1.25, 0.7, 0.48]]];   // (the second: High and Ultra, a real forest's: deeper and greyer)
const COUNT = (tr, d) => { const s = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }; return (1 + (tr.thin - 1) * s(tr.full, tr.imp * 0.6, d)) * (1 - s(tr.imp * 0.72, tr.imp, d)) * tr.density; };
function chunksFrame(V, cam) {
    if (!FL.on || !woodsMaterial(V)) return;
    const isle = V.isle, tr = V.T.trees, cx = cam.x - isle.X, cz = cam.z - isle.Z, reach = tr.imp;
    let imps = 0, n = 0;
    const shade = farShadows(), lim = Math.ceil(isle.D.R / CHUNK), i0 = Math.max(-lim, Math.floor((cx - reach) / CHUNK)), i1 = Math.min(lim - 1, Math.floor((cx + reach) / CHUNK)), j0 = Math.max(-lim, Math.floor((cz - reach) / CHUNK)), j1 = Math.min(lim - 1, Math.floor((cz + reach) / CHUNK));
    if (V.near < reach) for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const x0 = i * CHUNK, z0 = j * CHUNK, d = Math.hypot(Math.max(x0 - cx, 0, cx - x0 - CHUNK), Math.max(z0 - cz, 0, cz - z0 - CHUNK));
        if (d > reach) continue;
        const id = `${i},${j}`; let c = V.chunks.get(id);
        if (!c) {
            c = { id, x0, z0, state: "asked", used: V.tick, x: isle.X + x0 + CHUNK / 2, z: isle.Z + z0 + CHUNK / 2, R: CHUNK * 0.75, ownImpostors: true }; V.chunks.set(id, c);
            job({ what: "woods", key: isle.key, x0, z0, size: CHUNK, under: true }, () => 2500 + Math.hypot(V.at.x - c.x, V.at.z - c.z)).then(r => EL.ready.push(() => chunkIn(V, c, r)));
        }
        c.used = V.tick; c.d = d;
    }
    for (const c of V.chunks.values()) {
        if (c.used !== V.tick) { if (c.mesh) c.mesh.visible = false; if (c.flora) nearOut(c); if (c.used < V.tick - 600 && c.state === "ready") { dropChunk(V, c); V.chunks.delete(c.id); } continue; }
        if (!c.mesh) continue;
        const k = Math.min(c.n, Math.ceil(c.n * (1 + KEPT) * COUNT(tr, Math.max(c.d, Math.abs(cam.y - c.midY) - 260))));
        c.mesh.geometry.instanceCount = k; c.mesh.visible = k > 0; c.shade.visible = shade && c.d < SHADOWS.far; imps += k; n++;
        const nearD = Math.hypot(c.d, Math.max(0, Math.abs(cam.y - c.midY) - c.halfY));
        if (nearD < tr.mesh + 60) { if (!c.flora) { floraAdd(c, c.L); c.flora.midY = c.midY; c.flora.reach = tr.mesh; c.flora.density = tr.density; } } else if (nearD > tr.mesh + 160 && c.flora) floraDrop(c);
        if (nearD < 480) { if (!c.under && c.U && c.U.x.length) { biomeFloraHome(c, c.U); c.under = true; } } else if (nearD > 620 && c.under) { biomeFloraHome(c, null); c.under = false; }
    }
    EL.stats.chunks += n; EL.stats.impostors += imps;
}
function nearOut(c) { if (c.flora) floraDrop(c); if (c.under) { biomeFloraHome(c, null); c.under = false; } }
function chunkIn(V, c, r) {
    if (V.dead) return;
    c.state = "ready";
    if (!r || !r.n || !FL.on) { c.n = 0; if (r && r.n && !FL.on) { V.chunks.delete(c.id); } return; }
    const n = c.n = r.n, X = V.isle.X, Z = V.isle.Z, P = new Float32Array(n * 4), Q = new Float32Array(n * 4), L = new Float32Array(n * 4), K = new Float32Array(n), size = FL.imp.size;
    let lo = 1e9, hi = -1e9;
    for (let i = 0; i < n; i++) {
        plantColour(r.kind[i], r.tint[i], L, i * 4, standGreen(r.x[i], r.z[i], r.tint[i]));
        r.x[i] += X; r.z[i] += Z;
        P[i * 4] = r.x[i]; P[i * 4 + 1] = r.y[i]; P[i * 4 + 2] = r.z[i]; P[i * 4 + 3] = size[r.kind[i]] * r.s[i];
        Q[i * 4] = r.kind[i]; Q[i * 4 + 1] = r.yaw[i]; Q[i * 4 + 2] = r.tint[i]; Q[i * 4 + 3] = r.keep[i]; K[i] = reachKind(r.kind[i]);
        if (r.y[i] < lo) lo = r.y[i]; if (r.y[i] > hi) hi = r.y[i];
    }
    if (r.under) for (let i = 0; i < r.under.x.length; i++) { r.under.x[i] += X; r.under.z[i] += Z; }
    r.col = L; c.midY = (lo + hi) / 2 + 8; c.halfY = (hi - lo) / 2 + 12; c.L = r; c.U = r.under;
    const g = impostorGeometry();
    g.setAttribute("aP", new THREE.InstancedBufferAttribute(P, 4)); g.setAttribute("aQ", new THREE.InstancedBufferAttribute(Q, 4)); g.setAttribute("aN", new THREE.InstancedBufferAttribute(K, 1)); g.setAttribute("aL", new THREE.InstancedBufferAttribute(L, 4));
    g.instanceCount = 0;
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(c.x, c.midY, c.z), Math.hypot(CHUNK * 0.71, c.halfY + 40));
    const me = new THREE.Mesh(g, V.woods); me.name = "epic woods"; me.frustumCulled = true; me.visible = false; me.receiveShadow = false;
    V.group.add(me); c.mesh = me; c.shade = impostorShadowMesh(me, null, null, V.woodShade);
}
function dropChunk(V, c) { nearOut(c); if (c.mesh) { V.group.remove(c.mesh); c.mesh.geometry.dispose(); c.mesh = null; } }

// ---------- under the trees ----------
// The sky's light alone makes a forest floor blue and nearly black. Under the canopy the light is what comes down through
// and off a million leaves, and the eye opens to it: the hemisphere light rises there and turns the leaves' green
let dim = 0, asked = 0;
// and the eye, taking the evening's light for white, sees the last sun gold and not red.
// (under the trees the sky itself is mostly hidden: less of its light)
const LEAF = new THREE.Color(0.95, 1, 0.62), EARTH = new THREE.Color(0.42, 0.36, 0.2), EVENING = new THREE.Color(0.7, 0.74, 0.86), GOLD = new THREE.Color(1, 0.8, 0.56);
function dimFrame(V, cam, dt) {
    if (V.near > 200) { if (dim) { dim = 0; if (hemi.userData.env !== undefined) { scene.environmentIntensity = hemi.userData.env; sun.color.copy(sun.userData.col); } } return; }
    if ((asked = (asked + 1) % 12) === 0) {
        const x = cam.x - V.isle.X, z = cam.z - V.isle.Z, h = V.isle.C.ground(x, z), up = cam.y - h;
        V.under = up < 22 ? woodsAt(V.isle.C, x, z, h, 0.95) * Math.min(1, (22 - up) / 10) : 0;
    }
    // (over the island at all, a little of it: the light off all that green)
    const want = Math.max(V.under || 0, 0.3 * Math.min(1, Math.max(0, -V.near / 800))) * (1 - 0.85 * V.U.night.value) * (V.cave ? V.cave.light : 1);
    const cave = V.cave ? V.cave.light ** 0.6 : 1;   // (under a roof: what light there is, to an eye that opens for it)
    dim += (want - dim) * Math.min(1, dt * 1.6 + (dt ? 0 : 0.2));
    // (world/daytime.js sets it whenever it works the sky out: this is laid over that)
    if (hemi.userData.dim !== hemi.intensity) { hemi.userData.base = hemi.intensity; hemi.userData.col = hemi.color.clone(); hemi.userData.gnd = hemi.groundColor.clone(); }
    const low = hemi.userData.low || 0, over = Math.min(1, Math.max(0, (200 - V.near) / 1000)), up = Math.min(1, 3 * (1 - V.U.night.value));
    hemi.intensity = hemi.userData.dim = hemi.userData.base * (1 + (hasRelief() ? 12 : 7) * dim) * cave;
    hemi.color.copy(hemi.userData.col).lerp(EVENING, 0.42 * low * over).lerp(LEAF, 0.75 * dim * (1 - 0.7 * low)); hemi.groundColor.copy(hemi.userData.gnd).lerp(EVENING, 0.35 * low * over).lerp(EARTH, 0.6 * dim * (1 - 0.5 * low));
    if (hemi.userData.env !== undefined) { scene.environmentIntensity = hemi.userData.env * (1 + (hasRelief() ? 7 : -0.3) * Math.max(0, dim - (hasRelief() ? 0.3 : 0))) * cave; sun.color.copy(sun.userData.col).lerp(GOLD, 0.3 * low * over * up); }
}

// ---------- frames ----------
export function dropView(V) {
    V.dead = true;
    for (const c of V.chunks.values()) dropChunk(V, c);
    dropWaters(V); dropLife(V); dropCreatures(V); dropIceLife(V); dropFinds(V); if (V.ice) dropIce(V.ice); if (V.cave) dropCave(V);
    V.group.traverse(o => { if (o.geometry && !o.geometry.userData.shared) o.geometry.dispose(); });
    for (const m of [V.ground, V.rock, V.woods, V.woodShade]) if (m) m.dispose();
    V.U.relief.value.dispose(); V.U.light.value.dispose();
    scene.remove(V.group); EL.views.delete(V.isle.key);
}
let tick = 0;
// once a frame (main.js): cam, the camera's place in the home frame; t: seconds; dt: since the last frame
const LEFT_OUT = () => /[?&](noenv|noepic)\b/.test(location.search);
// whether an island's ground is there to stand on: its tiles (the one mesh seen from afar is too coarse), lit and with its surfaces on (nothing to wait for where they are left out)
export function epicDrawn(isle) { const V = EL.views.get(isle.key); return LEFT_OUT() || (!!V && V.drawn.size > 0 && !!V.light.sun && (!V.land || !!V.look)); }
// whether its trees stand too: every stretch of forest in the nearer half of the way they are drawn (or they can't be had)
export function epicWooded(isle) {
    if (LEFT_OUT() || FL.off) return true;
    const V = EL.views.get(isle.key);
    if (!V || !FL.on || !V.chunks.size) return false;
    for (const c of V.chunks.values()) if (c.state === "asked" && c.used === V.tick && c.d < V.T.trees.imp / 2) return false;
    return true;
}
// Three.js puts a material's shader together when it is first drawn: 80 to 140 ms for an island's ground, as much again for its rock, a jerk in
// flight. So at quiet moments (parked, paused, in a menu) islands that may be flown to are made ahead (choose, below), one at a time, and each
// of their materials is drawn once: far off, a frame or so, a few pixels at most. In flight they are there.
const QUIET = 62000;   // m from its shore: none is made ahead from further off
const materialsOf = V => { const M = new Map(); V.group.traverse(o => { if (o.isMesh && o.material && !Array.isArray(o.material) && o.geometry && (o.geometry.index ? o.geometry.index.count : (o.geometry.attributes.position || {}).count) && !(o.geometry.isInstancedBufferGeometry && !o.geometry.instanceCount) && !M.has(o.material)) M.set(o.material, o); }); return M; };
let shown = null;
function unshow() { if (!shown) return; const { o, up, cull } = shown; shown = null; o.frustumCulled = cull; for (const [q, v] of up) q.visible = v; }
function warm() {
    for (const V of EL.views.values()) {
        if (V.wait || !V.far || !V.waters) continue;
        V.warm ||= new WeakSet();
        for (const [m, o] of materialsOf(V)) {
            if (V.warm.has(m)) continue;
            V.warm.add(m); EL.stats.warmed = (EL.stats.warmed || 0) + 1;
            let on = true; const up = []; for (let q = o; q && q !== scene; q = q.parent) { if (!q.visible) on = false; up.push([q, q.visible]); }
            if (on && !o.frustumCulled) continue;   // (drawn already)
            shown = { o, up, cull: o.frustumCulled }; o.frustumCulled = false; for (const [q] of up) q.visible = true;
            return;
        }
    }
}
// Which islands are built. Every one near (its strips and rock are needed, whatever the haze says), and every one that
// the eye could make out: the haze lies low (tallHaze), so a mountain shows from further off than a plain of sand. Past
// that only up to BUILD.ahead are held, made ready at quiet moments, the nearest and those ahead of the aircraft first.
// (in the clearest weather, whatever the weather is now: an island is never dropped because a cloud went round you)
const thin = y => Math.min(y, HZ0) + Math.log(Math.max(y - HZ0, 0) / HZ + 1) * HZ;
function seenShare(isle, x, y, z) {
    const d = Math.hypot(x - isle.X, z - isle.Z), yc = Math.max(y, 0), top = isle.D.top, lo = Math.min(yc, top), hi = Math.max(yc, top);
    const here = 1 / (Math.max(yc - 300, 0) / 700 + 1), level = 1 / (Math.max((hi + lo) / 2 - HZ0, 0) / HZ + 1);
    // (and the thinning of islands far off, src/data/isleview.js FAR, as for a point well up the island)
    const w = Math.min(1, Math.max(0, (d - FAR.from) / (FAR.to - FAR.from))), share = 1 + (FAR.haze - 1) * w * w * (3 - 2 * w);
    const q = d * BUILD.haze * share * Math.min(1, (hi - lo > 4 ? (thin(hi) - thin(lo)) / (hi - lo) : level) / here);
    return Math.exp(-q * (q * 0.6 + 0.5));
}
const nearOf = isle => (VIEW[isle.key] || {}).near || BUILD.near;
const ahead = new THREE.Vector3();
// what there is to hold: [the islands that must be there, the others, the best first]
function choose(cam, heading) {
    const must = new Set(), rest = [];
    for (const isle of epicIsles) {
        const V = EL.views.get(isle.key), dx = isle.X - cam.x, dz = isle.Z - cam.z, c = Math.hypot(dx, dz), d = c - isle.D.R;
        // (one held already is let go a little later than it was taken up)
        if (EL.want.has(isle.key) || d < (V ? BUILD.always + 3000 : BUILD.always) || (d < (V ? BUILD.drop : nearOf(isle)) && seenShare(isle, cam.x, cam.y, cam.z) >= BUILD.least * (V ? 0.4 : 1))) must.add(isle);
        else if (d < QUIET) rest.push([d - BUILD.lean * (heading ? (dx * heading.x + dz * heading.z) / Math.max(c, 1) : 0), isle]);
    }
    return [must, rest.sort((a, b) => a[0] - b[0]).map(r => r[1])];
}
// everything an island that is built is drawn with, its animals too
warmList.add(() => { const out = []; for (const V of EL.views.values()) { if (V.wait) continue; V.group.traverse(o => { if (o.isMesh) out.push(o); }); out.push(...creatureMeshes(V)); } return out; });
// Foam, splashes, a fire's fountain and a cave's spray of an island far off are too small to see, yet each had its values sent
// every frame: past SMALL m from its shore they are not looked at at all (their layer, so that their own showing is left alone)
const SMALL = 6000, FINE = /^(foam|splash|fountain|cave spray)$/;
const fine = V => { const layer = V.near > SMALL ? 31 : 0; V.group.traverse(o => { if (FINE.test(o.name)) o.layers.set(layer); }); };
let looked = 0;
function farSmall() {
    if (++looked % 20) return;
    for (const V of EL.views.values()) fine(V);
}

// the waters', steam's and smoke's own clock: it runs only while the game does (dt is 0 while paused)
let waterClock = 0;
export function epicFrame(cam, t, dt, quiet = false, nose = null) {
    waterClock += dt;
    unshow();
    farSmall();
    const idle = quiet && !J.queue.length && !J.wait.size && !EL.ready.length;
    // (?noenv, the tests' pages for other things, leaves them out as it does the other islands' scenery; ?noepic only them)
    if (!atHome() || LEFT_OUT()) { seaShoal(null, 0); seaGlass([]); seaRocks(null); seaReef(null); reefFrame(null, cam); lagoonFrame(null, cam, dt); seaIsleLight(null); return; }
    // (added up over the islands in range: more than one can be)
    tick++; EL.stats.tiles = EL.stats.chunks = EL.stats.impostors = 0;
    if (EL.tier !== tierKey()) { for (const V of [...EL.views.values()]) dropView(V); EL.tier = tierKey(); }
    // What has arrived is put in first, so that this frame's look at what is shown (below) takes it in too: put in after it,
    // a far island's rock or spray was drawn once before being hidden, and its shader put together for that one frame
    let came = false;
    for (let k = epicTier().perFrame; k > 0 && EL.ready.length; k--, came = true) EL.ready.shift()();
    if (came) for (const V of EL.views.values()) fine(V);
    // the sea's glitter goes out where the nearest island's mountains keep the sun off it (render/hillsun.js)
    let near = null;
    for (const V of EL.views.values()) if (V.U.has.value && (!near || V.near < near.near)) near = V;
    seaIsleLight(near && near.U.light.value, near && near.isle.X, near && near.isle.Z, near && near.size);
    const heading = nose ? ahead.set(0, 0, -1).applyQuaternion(nose).setY(0).normalize() : null;
    const [must, rest] = choose(cam, heading);
    // the ones held but not needed: as many as there is room for stay, the best first
    let room = BUILD.ahead - must.size;
    for (const isle of rest) { const V = EL.views.get(isle.key); if (V && room-- <= 0) dropView(V); }
    for (const V of [...EL.views.values()]) if (!must.has(V.isle) && !rest.includes(V.isle)) dropView(V);
    for (const isle of epicIsles) {
        const d = Math.hypot(cam.x - isle.X, cam.z - isle.Z) - isle.D.R; let V = EL.views.get(isle.key);
        const fresh = !V && must.has(isle);
        if (fresh) V = makeView(isle);
        if (!V) continue;
        V.near = d; V.at.copy(cam); V.tick = tick;
        if (fresh) fine(V);   // (before it is first drawn: nothing of a far island's spray is put together)
        V.within = d < (V.within ? BUILD.drop : nearOf(isle));   // (near enough for its strips: main.js)
        if (V.wait && (d < NEAR_SHOWN || performance.now() > V.wait)) V.wait = 0;
        V.group.visible = !V.wait;
        if (!V.withSets && GROUND_STATE.state === "ready") { V.withSets = true; dress(V); }
        // the sun as the light map and the water see it
        V.U.sun.value.copy(LIGHT); V.U.time.value = waterClock % 3600; V.U.night.value = SUN.y < -0.02 ? 1 : SUN.y > 0.08 ? 0 : (0.08 - SUN.y) / 0.1;
        V.U.shade.value = 0.46 + 0.4 * Math.min(1, Math.max(0, (0.14 - LIGHT.y) / 0.14));
        for (const s of V.solids) s.visible = d < ROCKS;
        lightFrame(V);
        tilesFrame(V, cam);
        chunksFrame(V, cam);
        dimFrame(V, cam, dt);
        watersFrame(V, cam, t, dt); if (V.ice) iceFrame(V); if (V.needles) needlesFrame(V, cam); if (V.cave) caveFrame(V, cam, t, dt, chunksFrame); lifeFrame(V, cam, t, dt); finderFrame(V, cam, t, dt); creaturesFrame(V, cam, dt); iceLifeFrame(V, cam, dt); forestFrame(V, cam, dt); choirFrame(V, cam);
        EL.stats.tiles += V.drawn.size;
    }
    // the sea over the warm islands whose floors are drawn is glass, and knows their rocks (render/clearwater.js)
    // (only once the floor is really on screen, its shader put together: glass over nothing would be dark; and it clears over a couple of
    // seconds, not at once)
    for (const V of EL.views.values()) {
        V.floored ||= V.U.warm && V.group.visible && V.drawn.size > 0 && ((V.far && seenOnce(V.far)) || [...V.tiles.values()].some(c => c.mesh && seenOnce(c.mesh)));
        V.glass = V.floored ? Math.min(1, (V.glass || 0) + dt / 2.5) : 0;
    }
    const wet = [...EL.views.values()].filter(V => V.floored && V.group.visible).sort((a, b) => a.near - b.near);
    // (the shallows take the colour of the nearest island's, coming into it on the way there)
    let by = null; for (const V of EL.views.values()) if (V.group.visible && (!by || V.near < by.near)) by = V;
    seaShoal(by && by.isle.D.water, by ? Math.min(1, Math.max(0, (4500 - by.near) / 2000)) : 0);
    seaGlass(wet); seaRocks(wet.length && wet[0].near < 3000 ? wet[0].isle : null); seaReef(wet.length ? wet[0].isle : null);
    reefFrame(wet.length && wet[0].near < 500 && wet[0].isle.D.reef ? wet[0].isle : null, cam);
    // (the lagoon's life is for looking down on: from further off than the coral heads)
    lagoonFrame(wet.length && wet[0].near < 2500 && wet[0].isle.D.reef ? wet[0].isle : null, cam, dt);
    if (idle && EL.views.size < BUILD.ahead && ![...EL.views.values()].some(V => V.wait || !V.far)) { const next = rest.find(i => !EL.views.has(i.key)); if (next) makeView(next); }
    if (quiet) warm();
    pumpHere(); pump();
}
// for the tests and screenshots: resolves once everything asked for is in; step() draws a frame
export async function epicReady(step, ms = 60000) {
    const t0 = performance.now(); let quiet = 0;
    LOAD.off = true;
    while (performance.now() - t0 < ms && quiet < 4) { step(); await new Promise(ok => setTimeout(ok, 15)); quiet = J.queue.length || J.wait.size || EL.ready.length ? 0 : quiet + 1; }
    LOAD.off = false;
    return epicInfo();
}
export const epicInfo = () => ({ ...EL.stats, reef: reefInfo(), queue: J.queue.length + J.wait.size, ready: EL.ready.length, views: [...EL.views.values()].map(V => ({ key: V.isle.key, tiles: V.drawn.size, held: V.tiles.size, relief: V.N, lit: !!V.light.sun, solids: V.solids.length })), workers: J.workers ? J.workers.length : 0 });
