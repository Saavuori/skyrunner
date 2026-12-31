import * as THREE from "three";
import { remade } from "../render/engine.js";
import { Fn, attribute, cameraPosition, cameraViewMatrix, builtinShadowContext, clamp, dot, float, fract, length, luminance, max, min, mix, normalWorldGeometry, normalize, positionLocal, positionWorld, property, smoothstep, step, texture, transformNormalToView, uv, varying, vec2, vec3, vec4 } from "three/tsl";
import { uniform } from "../render/uniforms.js";
import { hypot, smooth } from "./dmath.js";
import { atHome } from "./origin.js";
import { camera } from "../render/graphics.js";
import { floor, noiseTex, seaU } from "../render/sea.js";
import { EXPOSURE } from "../render/tone.js";
import { sun } from "../render/sky.js";
import { inCraftLight, landLightHour, landLightNone, landLightOn, pastHorizon, setLandLight, sunAt, uCraftSun, uSunA, uSunB, uSunSin } from "../render/landlight.js";
import { LOOK_NEW, blendLayers, surfaceLibrary, surfaceMaps, surfaceSet, wetten } from "../render/surfaces.js";
import { REAL, RELIEF, HELD, ISLE_LAYERS, ISLE_TINTS, CLIFFS, ASPHALT, BARKS, COVER_TINT, GRASS_BALANCED, SOIL_TONE, GRASS_TONES, STRIP_LAYERS, SURFACES, TIERS, BALANCED_SCALE } from "../data/surfaces.js";
import { PLANTS } from "../data/scenery.js";
import { PLANT_NAMES } from "./scatter.js";
import { canopy, horizons, sunWeights } from "./landshade.js";
// (kept as it was, no dependence found: the flight model used to bring the game with it from here, and this line keeps the
// order the modules are evaluated in. Nothing was seen to read another too early or to need its listeners first without it)
import "../game.js";
import { st } from "../flight/physics.js";
import { PM } from "../plane/model.js";
import { tier, tierOf } from "../render/tier.js";
import { realLayers } from "./realground.js";
import { slabs, tarmac } from "./realstrip.js";
import { atVertices, liftAt, reliefWith } from "./relief.js";
import { rwBlend } from "./islands.js";
import { manyTextures } from "../render/graphics.js";

// ---------- the island chain's ground: the scanned surfaces and the land's own shade ----------
// docs/ARCHITECTURE.md ("Scanned surfaces", "Light on the land"). The islands of the chain, each by its type (src/data/surfaces.js
// ISLE_LAYERS), are drawn with the surface library (render/surfaces.js) instead of the painted sets (world/ground.js), by the same
// weights per vertex, so what grows and stands where is the same; ?surfaces=old draws them as before. On top of the
// surfaces: slow changes of tone over tens of metres, sand wet where the last wave reached and a line of drift above
// it, everything wet in the rain, foam as elsewhere, and per vertex (world/landshade.js) the hills' shadows, the share
// of open sky and the shade under the trees.
export const SCAN = { on: LOOK_NEW, mats: new Map(), libs: new Map(), lands: new Map(), near: new Set(), pending: 0, wet: 0, wetTo: null, ms: 0 };
export const scanned = is => SCAN.on && !is.epic;
// (an islet is of no type)
const typeOf = is => (is.rw || is.easy) && ISLE_LAYERS[is.type] ? is.type : "tropical";
// how wet the rain has left things
export const uWet = uniform(0);
// what the grass and flowers standing on the scanned ground are multiplied by (white elsewhere)
export const uCover = uniform(new THREE.Color(1, 1, 1));
// (Balanced samples the first of each slot only)
// (and where the ground has its real shape, the big scans)
export const hasRelief = () => manyTextures ? tierOf(TIERS, "surfaces").relief : 0;
const names = type => [...new Set([...(hasRelief() ? [...REAL.scans, "cliff_rock"] : []), ...Object.values(ISLE_LAYERS[type]).flatMap(l => tierOf(TIERS, "surfaces").data ? l : l.slice(0, 1))])];
// the library with these surfaces besides the base set (the tropical islands')
export const landLibrary = more => surfaceSet(names("tropical").filter(n => !SURFACES[n].big), more);

// ---------- the land's shade, for any material whose geometry carries hzA, hzB and landShade ----------
// { sun, sky }: how much of the sun reaches the point past the hills (and, where the trees cast no shadow of their own,
// the trees), and how much of the open sky it sees. All but one smoothstep is done at the vertices.
export function landLightNodes(treesShadeSun) {
    const a = attribute("hzA", "vec4"), b = attribute("hzB", "vec4"), under = varying(attribute("landShade", "vec4").x);
    const hz = varying(dot(a, uSunA).add(dot(b, uSunB))), open = varying(float(1).sub(dot(a, a).add(dot(b, b)).div(8)));
    let s = pastHorizon(hz);
    if (treesShadeSun) s = s.mul(float(1).sub(under.mul(0.6)));
    return { sun: s, sky: open.mul(float(1).sub(under.mul(0.45))), under };
}

const abyss = uniform(floor.material.color.clone().multiplyScalar(1 / EXPOSURE.base));
function landMaterial(lib, type) {
    const hq = !!lib.data, real = hq && hasRelief(), own = ISLE_TINTS[type] || {}, m = new THREE.MeshStandardNodeMaterial({ metalness: 0 });
    const pRough = property("float", "srfRough"), pAO = property("float", "srfAO"), pN = property("vec3", "srfN");
    const shade = landLightNodes(!hq);
    m.colorNode = Fn(() => {
        const P = positionLocal.toVar(), N = normalize(normalWorldGeometry).toVar(), g = lib.grads(P), dist = length(cameraPosition.sub(positionWorld)).toVar();
        const A = attribute("splatA", "vec4"), B = attribute("splatB", "vec2");
        // slow noises: 160 m, 37 m and 9 m
        const n1 = texture(noiseTex, P.xz.div(640)).toVar(), n2 = texture(noiseTex, P.xz.div(150).add(0.31)).toVar(), n3 = texture(noiseTex, P.xz.div(37).add(0.67)).toVar();
        const slots = { sand: A.x, wet: A.y, grass: A.z, forest: A.w, rock: B.x, dirt: B.y };
        // the weights' own edges broken up, or the vertices' triangles would show between them
        const total = A.x.add(A.y).add(A.z).add(A.w).add(B.x).add(B.y), rag = n3.r.sub(0.5).mul(0.3).add(n2.g.sub(0.5).mul(0.2));
        const fine = texture(noiseTex, P.xz.div(13)).toVar();
        const list = [], grass = mix(vec3(...GRASS_TONES[0]), vec3(...GRASS_TONES[1]), smoothstep(0.3, 0.7, n1.g.mul(0.5).add(n2.g.mul(0.5)))).mul(hq ? vec3(1) : vec3(...GRASS_BALANCED)).toVar();
        if (!real) for (const [slot, ls] of Object.entries(ISLE_LAYERS[type])) {
            let w = slots[slot].div(max(total, 0.001));
            w = clamp(w.add(rag.mul(w.mul(w.oneMinus()).mul(3))), 0, 1);
            // (loose sand drifts over what grows at its edge: a thinning cover, in tongues tens of metres long, then
            // patches, then handfuls; not on the beach itself, where the waves keep it bare)
            if (slot === "sand") w = clamp(w.mul(smoothstep(7, 3, positionWorld.y).add(1)), 0, 1), w = smoothstep(0.14, 0.82, w.add(n2.r.sub(0.5).mul(0.55).add(n3.r.sub(0.5).mul(0.75)).add(fine.r.sub(0.5).mul(0.6)).mul(w.mul(w.oneMinus()).mul(2.8)))).mul(1.35);
            if (ls.length === 1) { list.push([ls[0], w, slot]); continue; }
            const k = slot === "rock" ? smoothstep(0.55, 0.8, N.y.add(n2.r.sub(0.5).mul(0.5))) : smoothstep(0.4, 0.62, n2.r.mul(0.6).add(n1.g.mul(0.4)));
            // (Balanced samples one of the two, turned towards the other's colour)
            if (hq) list.push([ls[0], w.mul(k.oneMinus()), slot], [ls[1], w.mul(k), slot]);
            else list.push([ls[0], w, slot, mix(vec3(1), vec3(...SURFACES[ls[1]].avg.map((v, i) => v / SURFACES[ls[0]].avg[i])), k)]);
        }
        const whole = k => slots[k].div(max(total, 0.001)).toVar(), dentMask = varying(attribute("landShade", "vec4").yz), edge = w => clamp(w.add(rag.mul(w.mul(w.oneMinus()).mul(3))), 0, 1);
        const r = real ? blendLayers(realLayers({ lib, P, N, g, dist, dent: dentMask.x, n1, n2, n3, fine }, type, ISLE_LAYERS[type], { sand: smoothstep(0.14, 0.82, whole("sand").add(n2.r.sub(0.5).mul(0.55).add(n3.r.sub(0.5).mul(0.75)).add(fine.r.sub(0.5).mul(0.6)).mul(whole("sand").mul(whole("sand").oneMinus()).mul(2.8)))), wet: whole("wet"), grass: whole("grass"), forest: whole("forest"), rock: whole("rock"), dirt: whole("dirt") }, dentMask.y, edge, { sand: vec3(...(own.sand || [1, 1, 1])), wet: vec3(...(own.wet || [1, 1, 1])) }), mix(float(0.3), float(0.7), smoothstep(10, 200, dist)))
            : blendLayers(list.map(([name, w0, slot, tint]) => { const w = w0.toVar(); const s = lib.layer(name, { P, N, g, w, dist, cliff: slot === "rock", pick: n3.g, scale: hq ? 1 : BALANCED_SCALE[slot] || BALANCED_SCALE.other });
            if (tint) s.albedo.mulAssign(tint);
            if (own[slot] && name === ISLE_LAYERS[type][slot][0]) s.albedo.mulAssign(vec3(...own[slot]));
            if (slot === "grass" || slot === "forest") s.albedo.mulAssign(grass);
            if (slot === "dirt") s.albedo.mulAssign(vec3(...SOIL_TONE));
            // the rock face's own large shapes: the same scan fourteen times its size (38 m) over itself, its light and dark
            // and its bump, so a cliff has ledges and clefts from afar; and dark streaks where water runs down it
            if (hq && slot === "rock" && CLIFFS.includes(name)) {
                const b = lib.layer(name, { P: P.add(vec3(7, 3, 11)), N, g, w, dist: dist.mul(0.35), cliff: true, scale: 14 });
                const streak = q => texture(noiseTex, vec2(q.div(47), P.y.div(400))).r.mul(0.6).add(texture(noiseTex, vec2(q.div(173), P.y.div(900))).g.mul(0.4));
                const nx = N.x.mul(N.x), run = mix(streak(P.x), streak(P.z.add(71)), nx.div(nx.add(N.z.mul(N.z)).add(0.001)));
                s.albedo.mulAssign(clamp(b.albedo.div(vec3(...SURFACES[name].avg)), 0.55, 1.6).sub(1).mul(0.85).add(1)).mulAssign(smoothstep(0.35, 0.6, run).mul(0.22).add(0.86));
                s.bump.mulAssign(0.7); s.bump.addAssign(b.bump.mul(0.8)); s.ao.mulAssign(smoothstep(0, 0.45, b.height).mul(0.3).add(0.7));
            }
            return { w, s }; }), mix(float(0.3), float(0.8), smoothstep(10, 200, dist)));
        const albedo = r.albedo.toVar();
        // tone: lighter and darker over tens and hundreds of metres; (the grass's own two: GRASS_TONES, below its edges' blending, so sand and rock keep their colour)
        const tone = real ? n1.r.sub(0.5).mul(0.35).add(n2.r.sub(0.5).mul(0.3)) : n1.r.sub(0.5).mul(0.5).add(n2.r.sub(0.5).mul(0.45)).add(n3.g.sub(0.5).mul(0.3));
        albedo.mulAssign(tone.add(1));
        // the sea: the last wave's reach (wet, glossy), the drift line it left higher up, and the foam (as world/ground.js)
        const hh = positionWorld.y, W = P.xz, brk = n3.r, brk2 = fine.g;
        const reach = brk.mul(0.5).add(n2.g.mul(0.5)).add(0.25), seaWet = smoothstep(reach.add(0.18), reach.sub(0.12), hh).mul(step(-3, hh));
        const drift = smoothstep(0.1, 0, hh.sub(reach.add(0.42)).sub(brk2.sub(0.5).mul(0.3)).abs()).mul(smoothstep(0.42, 0.6, n3.r.mul(0.5).add(brk2.mul(0.5)))).mul(clamp(A.x, 0, 1));
        albedo.assign(mix(albedo, vec3(0.055, 0.042, 0.026), drift.mul(0.75)));
        // (steep ground sheds the rain, and the ground under trees gets less of it)
        const level = smoothstep(0.75, 0.98, N.y), wet = max(seaWet, uWet.mul(smoothstep(0.35, 1, shade.under).mul(0.5).oneMinus()).mul(level.mul(0.4).add(0.35))).toVar();
        const q = wetten({ albedo, rough: r.rough, height: r.height }, wet, mix(float(0.6), float(0.2), seaWet));
        const ph = fract(hh.mul(-0.45).add(seaU.uTime.mul(0.13)).add(brk.mul(0.8)));
        const wash = smoothstep(-0.3, 0, hh).mul(smoothstep(0.05, 0.35, hh).oneMinus()).mul(smoothstep(0.5, 0.95, ph).mul(0.7).add(0.3)).mul(smoothstep(0.25, 0.55, brk2.add(brk.mul(0.3))));
        const foam = clamp(wash.mul(0.65), 0, 0.8);
            // the bump: whole near, a quarter of it by 400 m (before it can shimmer), gone under standing water and foam
        const kb = mix(float(1), float(0.25), smoothstep(40, 400, dist)).mul(q.flat.oneMinus()).mul(foam.oneMinus());
        pN.assign(normalize(N.add(r.bump.mul(kb))));
        // (what lies under the sea has no shine of its own: the water over it has)
        pRough.assign(clamp(mix(mix(q.rough, float(0.95), smoothstep(0.12, -0.06, hh)), float(0.8), foam), 0.22, 1));
        pAO.assign(shade.sky.mul(r.ao));
        return vec4(mix(q.albedo, vec3(0.8, 0.84, 0.84), foam), 1);
    })();
    m.roughnessNode = pRough; m.aoNode = pAO;
    if (hq) m.normalNode = normalize(cameraViewMatrix.mul(vec4(pN, 0)).xyz);
    // (the sun's light alone is scaled: the landing light and the sky's are as they were)
    m.contextNode = builtinShadowContext(shade.sun, sun);
    m.afterLight = c => mix(c, abyss, smoothstep(0.5, 15, positionWorld.y.negate()));
    m.userData.ground = "scanned";
    return m;
}

// ---------- an island of the area ----------
// its geometry gets its shade (G: its height grid, world/scatter.js makeGrid, a value a vertex) and, once the library
// is in, the scanned material; if that fails, it keeps what it has
// (asked for once the island is in sight: scanNear)
const libKey = type => `${tier()}|${type}`;
function wantLib(type) {
    const k = libKey(type);
    if (SCAN.libs.has(k)) return;
    SCAN.libs.set(k, null); SCAN.pending++;
    landLibrary(names(type)).then(l => { SCAN.pending--; SCAN.libs.set(k, l); if (l && SCAN.onReady) SCAN.onReady(); });
}
export function scanNear(is) { if (scanned(is)) { SCAN.near.add(typeOf(is)); wantLib(typeOf(is)); } }
export function dressLand(is, G) {
    if (!scanned(is)) return;
    const t0 = performance.now(), h = horizons(G.h, G.n, G.step), g = is.ground.geometry;
    SCAN.ms = performance.now() - t0;
    g.setAttribute("hzA", new THREE.BufferAttribute(h.a, 4, true)); g.setAttribute("hzB", new THREE.BufferAttribute(h.b, 4, true));
    g.setAttribute("landShade", new THREE.BufferAttribute(new Uint8Array(G.n * G.n * 4), 4, true));
    if (is.rw || is.easy) SCAN.lands.set(is, { a: h.a, b: h.b, grid: { h: Float32Array.from(G.h), n: G.n, step: G.step, x0: G.x0, z0: G.z0 } });
    AREA_AT.look = 0;
    shapeLand(is, G);
}
export function undressLand(is) { is.skin = null; is.shaping = null; SCAN.lands.delete(is); if (AREA_AT.is === is) { AREA_AT.is = null; SCAN.grid = null; landLightNone(); } AREA_AT.look = 0; }
// the island whose hills shade what stands on the land: the nearest by its shore (a few hundred metres nearer than the one so far, so
// it does not change back and forth between two)
function nearestLand() {
    const far = is => hypot(camera.position.x - is.x, camera.position.z - is.z) - is.R;
    let best = AREA_AT.is, d = best ? far(best) - 200 : Infinity;
    for (const is of SCAN.lands.keys()) { const k = far(is); if (k < d) { d = k; best = is; } }
    if (best === AREA_AT.is) return;
    AREA_AT.is = best;
    const L = SCAN.lands.get(best), G = L.grid;
    setLandLight(L, G.n, G.step, G.x0, G.z0); SCAN.grid = G;
}
export function scanMaterial(is) {
    if (!scanned(is) || !is.ground.geometry.attributes.hzA) return null;
    const type = typeOf(is), k = libKey(type), l = SCAN.libs.get(k);
    if (!l) { if (SCAN.near.has(type)) wantLib(type); return null; }
    if (!SCAN.mats.has(k)) SCAN.mats.set(k, landMaterial(l, type));
    return SCAN.mats.get(k);
}
// ---------- the hills' real shape ----------
// (world/relief.js) made in a worker once the island's ground is there, and drawn in its place as soon as it and the scans are:
// is.skin, a mesh beside is.ground. is.shaping: until it is made (the scenery waits, to stand on it)
const RW = { worker: null, failed: false, id: 0, wait: new Map() };
function shape(q) {
    if (!RW.worker && !RW.failed && typeof Worker !== "undefined" && !/[?&]noworkers\b/.test(location.search)) try {
        RW.worker = new Worker(new URL("./reliefworker.js", import.meta.url), { type: "module" });
        RW.worker.onmessage = e => { const f = RW.wait.get(e.data.id); RW.wait.delete(e.data.id); if (f) f.ok(e.data.r); };
        RW.worker.onerror = e => { if (e.preventDefault) e.preventDefault(); RW.failed = true; RW.worker = null; for (const f of RW.wait.values()) f.ok(reliefWith(f.q)); RW.wait.clear(); };
    } catch { RW.failed = true; }
    if (!RW.worker) return Promise.resolve(reliefWith(q));
    return new Promise(ok => { const id = ++RW.id; RW.wait.set(id, { ok, q }); RW.worker.postMessage({ id, q }); });
}
const LAYERS = [["splatA", 4], ["splatB", 2], ["hzA", 4], ["hzB", 4]];
function shapeLand(is, G) {
    const cut = hasRelief(); if (!cut) return;
    const mesh = is.ground, free = new Float32Array(G.n * G.n).fill(1);
    if (is.rw) for (let k = 0; k < free.length; k++) free[k] = smooth(0.15, 0.6, rwBlend(is.rw, G.x0 + k % G.n * G.step, G.z0 + Math.floor(k / G.n) * G.step));
    const A = mesh.geometry.attributes, layers = {}; for (const [k, c] of LAYERS) layers[k] = [A[k].array, c];
    is.shaping = shape({ layers, n: G.n, step: G.step, h: Float32Array.from(G.h), ny: Float32Array.from(G.ny), free, shape: RELIEF[typeOf(is)], held: HELD, cut, seed: Math.floor((is.seed || 0) * 1000), x0: G.x0 - is.x, z0: G.z0 - is.z }).then(R => {
        if (is.ground !== mesh || !is.mesh) return;
        const g = new THREE.BufferGeometry(), a = mesh.geometry.attributes, half = G.size / 2;
        for (let k = 0; k < R.pos.length; k += 3) { R.pos[k] -= half; R.pos[k + 2] -= half; }
        g.setAttribute("position", new THREE.BufferAttribute(R.pos, 3)); g.setAttribute("normal", new THREE.BufferAttribute(R.nrm, 3)); g.setIndex(new THREE.BufferAttribute(R.idx, 1));
        for (const [k, c] of LAYERS) g.setAttribute(k, new THREE.BufferAttribute(R.layers[k], c, a[k].normalized));
        R.layers = null;
        g.setAttribute("landShade", new THREE.BufferAttribute(new Uint8Array(R.mask.length * 4), 4, true));
        const s = new THREE.Mesh(g, mesh.material); s.position.copy(mesh.position); s.receiveShadow = s.castShadow = true; s.layers.mask = mesh.layers.mask; s.visible = false;
        R.pos = R.nrm = R.idx = null; s.userData.R = R; is.skin = s; shadeSkin(is); mesh.parent.add(s);
        if (SCAN.onReady) SCAN.onReady();
    }).catch(e => console.warn("relief:", e)).finally(() => { if (is.ground === mesh) is.shaping = null; });
}
function shadeSkin(is) {
    const s = is.skin; if (!s) return;
    const R = s.userData.R, a = s.geometry.attributes.landShade; atVertices(R.at, Math.sqrt(is.ground.geometry.attributes.landShade.count), is.ground.geometry.attributes.landShade.array, 4, a.array);
    for (let p = 0; p < R.mask.length; p++) { a.array[p * 4 + 1] = 255 * R.dent[p]; a.array[p * 4 + 2] = 255 * R.mask[p]; }
    a.needsUpdate = true;
}
// the ground's material, and which of the two meshes is drawn
export function wearLand(is, m) { is.ground.material = m; const s = is.skin, on = !!s && m.userData.ground === "scanned"; if (s) { s.material = m; s.visible = on; } is.ground.visible = !on; }
// how much higher the ground is drawn at (x, z) than the smooth one
export const landLift = (is, x, z) => is.skin ? liftAt(is.skin.userData.R, x - is.x + is.drawn.size / 2, z - is.z + is.drawn.size / 2) : 0;
// the trees are placed: the shade under them (a crown is about a third as wide as its tree is tall)
export function shadeTrees(is, G, L) {
    const a = scanned(is) && is.ground.geometry.attributes.landShade;
    if (!a) return;
    const c = canopy(L.x.map((x, i) => ({ x: x - G.x0, z: L.z[i] - G.z0, r: PLANTS[PLANT_NAMES[L.kind[i]]].top * L.s[i] * (PLANTS[PLANT_NAMES[L.kind[i]]].kind === "palm" ? 0.2 : 0.32) })), G.n, G.step);
    for (let i = 0; i < c.length; i++) a.array[i * 4] = c[i];
    a.needsUpdate = true; shadeSkin(is);
}

// ---------- the strip and its apron ----------
// asphalt and concrete from the library, with the joints between the paver's lanes and the slabs, and a broken edge
// where the grass has eaten into the tarmac. The materials exist from the start (bake() merges by material), drawing the
// painted pictures until the library is in.
const STRIPS = {};
// a strip that draws its own paint, numbers and tyre marks (its geometry then says how long it is: attribute "strip")
export const realStrip = () => SCAN.on && hasRelief() > 0;
// (digits: the picture of the runways' numbers)
export const DIGITS = { map: null };
export function stripMaterial(kind, painted) {
    if (!SCAN.on) return painted;
    const key = kind + (hasRelief() > 0 ? " real" : "");
    if (STRIPS[key]) return STRIPS[key];
    const m = STRIPS[key] = new THREE.MeshStandardNodeMaterial({ color: 0xffffff, map: painted.map, roughness: 0.9, metalness: 0, polygonOffset: true, polygonOffsetFactor: painted.polygonOffsetFactor, polygonOffsetUnits: painted.polygonOffsetUnits });
    SCAN.pending++;
    const real = hasRelief() > 0;
    surfaceLibrary([STRIP_LAYERS[kind], ...(real ? ["tarmac"] : [])]).then(async l => { if (l) await remade(m, m => dressStrip(m, l, kind, real)); SCAN.pending--; });
    return m;
}
function dressStrip(m, l, kind, real) {
    const name = STRIP_LAYERS[kind], hq = !!l.data;
    const pRough = property("float", "srfRough"), pAO = property("float", "srfAO"), pN = property("vec3", "srfN");
    m.map = null;
    m.colorNode = Fn(() => {
        // the strip's own UVs are one per 12 m: across, and along
        const q = uv().mul(12).toVar(), P = vec3(q.x, 0, q.y).toVar(), dist = length(cameraPosition.sub(positionWorld)).toVar();
        if (real) {
            const t = kind === "paved" ? tarmac(l, q, dist, 26, DIGITS.map) : slabs(l, q, dist), w = wetten(t, uWet);
            pN.assign(vec3(0, 1, 0).add(t.bump.mul(mix(float(1), float(0.2), smoothstep(30, 250, dist))).mul(w.flat.oneMinus())).normalize());
            pRough.assign(clamp(w.rough, 0.08, 1)); pAO.assign(t.ao);
            return vec4(w.albedo, 1);
        }
        const s = l.layer(name, { P, N: vec3(0, 1, 0), g: l.grads(P), dist }), n = texture(noiseTex, q.div(57)).toVar(), n2 = texture(noiseTex, q.div(vec2(9, 90))).toVar(), fine = texture(noiseTex, q.div(5)).toVar();
        const albedo = s.albedo.toVar();
        if (kind === "paved") {
            // the scan is a smooth, sun-bleached road: darker, its stones standing out more, and close by the same scan at a
            // third of its size over it, for the grain of the chippings
            const avg = vec3(...SURFACES[name].avg), near = smoothstep(ASPHALT.near, ASPHALT.near * 0.3, dist);
            const g2 = l.layer(name, { P: P.add(vec3(3.1, 0, 1.7)), N: vec3(0, 1, 0), g: l.grads(P), dist, w: near, scale: ASPHALT.fine });
            albedo.assign(max(avg.add(albedo.sub(avg).mul(ASPHALT.contrast)).mul(max(g2.albedo.div(avg).sub(1).mul(ASPHALT.grain).mul(near).add(1), 0.15)), avg.mul(0.12)).mul(vec3(...ASPHALT.tint)));
            albedo.assign(mix(albedo, vec3(luminance(albedo)), 0.65));   // (its stains are brown)
            s.bump.addAssign(g2.bump.mul(near));
        }
        albedo.mulAssign(n.r.sub(0.5).mul(0.5).add(n2.g.sub(0.5).mul(kind === "paved" ? 0.5 : 0.2)).add(1));
        // joints: the paver's lanes every 4.3 m, the slabs every 5 m both ways; dark, a few centimetres wide, broken up.
        // Finer than a pixel they fade out instead of flickering.
        const joint = (x, every, wide) => { const d = fract(x.div(every)).sub(0.5).abs().mul(every), px = dist.mul(0.0012); return smoothstep(max(px, wide).mul(1.6), 0, d).mul(min(float(wide).div(px), 1)); };
        const wob = fine.g.sub(0.5).mul(0.05);
        let j = joint(q.x.add(wob).add(2.15), kind === "paved" ? 4.3 : 5, 0.035);
        if (kind === "apron") j = max(j, joint(q.y.add(wob), 5, 0.035));
        albedo.mulAssign(j.mul(fine.r.mul(0.5).add(0.4)).oneMinus());
        const w = wetten({ albedo, rough: s.rough, height: s.height.mul(0.5).add(n.g.mul(0.5)) }, uWet);
        pN.assign(vec3(0, 1, 0).add(s.bump.mul(mix(float(1), float(0.2), smoothstep(30, 250, dist))).mul(w.flat.oneMinus())).normalize());
        pRough.assign(clamp(w.rough, 0.08, 1)); pAO.assign(s.ao);
        return vec4(w.albedo, 1);
    })();
    m.roughnessNode = pRough; m.aoNode = pAO;
    if (hq) m.normalNode = normalize(transformNormalToView(pN));
    // (in the hills' shadow with the ground beside it: a pixel at a time, the strip's own corners being too far apart)
    m.contextNode = builtinShadowContext(sunAt(positionWorld), sun);
    if (kind === "paved") {
        // the edge: 26 m of tarmac (world/airfield.js), its last half metre broken away in bites
        const x = uv().x.mul(12), e = min(x, float(26).sub(x)), n = texture(noiseTex, uv().mul(12).div(7)).r.mul(0.6).add(texture(noiseTex, uv().mul(12).div(1.9)).g.mul(0.4));
        m.opacityNode = step(n.sub(0.3).mul(1.3), e); m.alphaTest = 0.5;
    }
}

// ---------- bark ----------
// the trees' bark pictures swapped for the scans (their UVs are in metres already); mats: Map(material name → material)
export async function scanBark(mat) {
    const name = SCAN.on && BARKS[mat.name];
    if (!name || mat.userData.scan) return;
    mat.userData.scan = true; SCAN.pending++;
    const t = await surfaceMaps(name);
    SCAN.pending--;
    if (!t) return;
    for (const k of ["map", "normalMap", "roughnessMap", "metalnessMap", "aoMap"]) { const o = mat[k]; if (o) o.dispose(); mat[k] = t[k] || null; }
    mat.roughness = t.roughnessMap ? 1 : 0.92; mat.metalness = 0; mat.needsUpdate = true;
}

// ---------- the aircraft in the hills' shadow ----------
// how much of the sun gets past the ground to a point in the air, 0 to 1: its horizon towards the sun, looked for over
// the height grid out to 1.5 km. (The ground's own eight horizons hold only for what stands on it.)
export function sunPast(p, d, G = SCAN.grid) {
    if (!G || d.y <= 0) return 1;
    const L = hypot(d.x, d.z);
    if (L < 1e-3) return 1;
    const dx = d.x / L, dz = d.z / L, at = (x, z) => {
        const u = (x - G.x0) / G.step, v = (z - G.z0) / G.step, i = Math.floor(u), j = Math.floor(v);
        if (i < 0 || j < 0 || i >= G.n - 1 || j >= G.n - 1) return 0;
        const f = u - i, g = v - j, k = j * G.n + i;
        return (G.h[k] * (1 - f) + G.h[k + 1] * f) * (1 - g) + (G.h[k + G.n] * (1 - f) + G.h[k + G.n + 1] * f) * g;
    };
    let hz = 0;
    for (let s = 12; s < 1500; s += Math.max(6, s * 0.06)) { const up = at(p.x + dx * s, p.z + dz * s) - p.y; if (up > 0) hz = Math.max(hz, up / hypot(up, s)); }
    return smooth(hz - 0.03, hz + 0.03, d.y + 0.004);
}
for (const m of Object.values(PM)) inCraftLight(m);

// ---------- each frame ----------
const AREA_AT = { is: null, t: 1, craft: 1, look: 0 }, _d = new THREE.Vector3(), _w = new Float32Array(8);
// dt: seconds; rain: how hard it rains at the camera (0 to 1); damp: how wet the weather leaves things anyway
export function scanFrame(dt, rain = 0, damp = 0) {
    if (!SCAN.on) return;
    _d.copy(sun.position).sub(sun.target.position).normalize();
    // (the uniforms only as often as it shows: render/landlight.js says why)
    if ((AREA_AT.t += dt) > 0.5 || Math.abs(_d.y - uSunSin.value) > 0.002) { AREA_AT.t = 0; sunWeights(_d.x, _d.z, _w); uSunA.value.fromArray(_w, 0); uSunB.value.fromArray(_w, 4); uSunSin.value = _d.y; landLightHour(_d.y); }
    if (atHome() && --AREA_AT.look < 0) { AREA_AT.look = 30; nearestLand(); }
    const is = AREA_AT.is, k = is && atHome() ? 1 - smooth(is.R * 1.3, is.R * 1.5, hypot(camera.position.x - is.x, camera.position.z - is.z)) : 0;
    landLightOn(atHome());
    const c = atHome() ? 0.12 + 0.88 * sunPast(st.pos, _d) : 1; AREA_AT.craft += (c - AREA_AT.craft) * Math.min(1, dt * 6 + (dt ? 0 : 1)); uCraftSun.value = Math.round(AREA_AT.craft * 50) / 50;
    uCover.value.setRGB(...COVER_TINT.map(v => 1 + (v - 1) * k));
    // it wets within half a minute and dries in a few
    const to = SCAN.wetTo ?? Math.max(Math.min(1, rain * 1.5), damp);
    SCAN.wet += (to - SCAN.wet) * Math.min(1, dt / (to > SCAN.wet ? 12 : 90));
    uWet.value = SCAN.wetTo ?? Math.round(SCAN.wet * 100) / 100;
}
