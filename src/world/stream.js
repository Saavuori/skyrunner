// ---------- the streamed terrain: which tiles, made where, kept how long ----------
// docs/ARCHITECTURE.md ("Streamed terrain"). The generated world beyond the archipelago, drawn as a quadtree of the
// planet's cube-sphere tiles (world/planet.js) from about 64 km down to a few hundred metres:
//   - choosing: each frame, the tiles round the camera (and where the aircraft will be soon) split while the camera
//     is nearer than split × their size, down to the tier's finest level; a tile beyond the horizon or the view is
//     left out, and one that never rises above the floor under the sea is not drawn (nor split, when well below it)
//   - making: tiles are made by world/tilegen.js in Web Workers (world/tileworker.js), nearest and most needed first
//     (round the aircraft and its landing area, ahead, the horizon and coasts, airfields, behind:
//     docs/MASTER_PLAN_WORLD.md 5.2); a queued tile no longer wanted is dropped, and one that comes back unwanted is
//     thrown away. Without workers, the main thread makes them, a few milliseconds a frame
//   - keeping: made tiles stay in a cache of the tier's size, the least recently drawn going first; their slots in
//     the batch go to the next tile
//   - drawing: a tile's vertices are directions from its centre and heights, projected on the GPU into whatever flat
//     frame the game is in (world/origin.js), so the same tile serves every frame and neighbours meet to the
//     millimetre. Their edges hang skirts to hide the steps between levels. All the tiles are one batched mesh, each
//     in a slot of its buffers (one draw, its ranges merged; a new tile sends only its own slot to the GPU, a few a
//     frame, the most urgent first). The near ground is drawn with the scanned surfaces of its biome (world/biome.js; until
//     they are in, or if they fail, with detail textures), and
//     plants and rocks stand on the finer tiles: drawn by world/biomeflora.js as the Blender models, near, and their
//     impostors further off, a few draws for all of them; procedural shapes until those have loaded (or if they fail).
// Its budgets per graphics tier are TIERS in src/data/terrain.js; its numbers show in the ?stats overlay and in
// window.__sky.world. Drawing code, so it may use Math freely; what decides the ground is in height.js / tilegen.js.
import * as THREE from "three";
import { Fn, step, abs, If, attribute, cameraPosition, cameraViewMatrix, clamp, dot, exp2, float, fract, int, ivec2, length, max, mix, normalize, positionWorld, pow, property, select as pick, smoothstep, texture, textureLoad, varying, vec2, vec3, vec4, vertexIndex } from "three/tsl";
import { uniform } from "../render/uniforms.js";
import { noiseTex, seaU, SHORE } from "../render/sea.js";
import { LAGOON } from "../render/lagoon.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { LAYER, camera, lin, scene } from "../render/graphics.js";
import { LOAD, room } from "./load.js";
import { blendLayers, wetten } from "../render/surfaces.js";
import { dropAt } from "../render/curve.js";
import { HEIGHT, PREDICT, TIERS, TILES } from "../data/terrain.js";
import { DETAIL, KINDS, TIERS as BIOME_TIERS } from "../data/biomes.js";
import { TIERS as SCENERY_TIERS } from "../data/scenery.js";
import { BALANCED_SCALE, CLIFFS, LAND_LAYERS, LAND_LOOK, PLAIN, SURFACES } from "../data/surfaces.js";
import { SCAN, hasRelief, landLibrary, uWet } from "./scanground.js";
import { crowns } from "../render/crowns.js";
import { wantAsset, listedAsset } from "../assets.js";
import { BF, biomeFloraClear, biomeFloraDraws, biomeFloraHide, biomeFloraDrop, biomeFloraFrame, biomeFloraReady, wantBiomeFlora } from "./biomeflora.js";
import { RADIUS, childTiles, neighbours, tileKey, tileToUnit, unitToTile } from "./planet.js";
import { homeDistance } from "./geo.js";
import { buildTile, tileIndex, tileVertices } from "./tilegen.js";
import { frame, frameNo } from "./origin.js";
import { knownKey, put as putSites } from "./sites.js";
import { forgetHeights } from "./height.js";
import { tier as tierNow, tierOf } from "../render/tier.js";

const Q = new URLSearchParams(typeof location !== "undefined" ? location.search : "");
const R = RADIUS;
export const ST = {
    on: !Q.has("nostream"), wantWorkers: !Q.has("noworkers"), debug: Q.has("tiles"),
    noCull: Q.has("nocull"),   // (?nocull: every tile drawn, none culled by the view: to measure)
    tier: null, T: null, N: 0, maxLevel: 0,
    cache: new Map(),      // key → tile record, made or being made
    drawn: new Set(),      // records drawn this frame
    workers: [], idle: [], jobs: new Map(), nextId: 1, failed: false,
    uploads: [],           // records made, waiting for their mesh
    frame: 0, chosen: 0, frameNo: -1, wanted: new Map(),
    stats: { drawn: 0, visible: 0, queued: 0, active: 0, cached: 0, made: 0, hits: 0, misses: 0, cancelled: 0, discarded: 0, evicted: 0, ms: 0, uploads: 0, bytes: 0, pool: 0, empty: 0, mode: "", gen: {}, props: 0, roots: 0, frameNo: 0 },
};
// a record: { key, t, level, state ("queued", "active", "made"), pri, seen (frame last wanted), used (frame last
// drawn), c, tx, ty, size, ang (angular radius), minH, maxH, empty, data, slot (in the batch), o (its centre in the
// frame), vis (drawn this frame), pm (its props' matrices) }

// ---------- the tiles' material: projection into the frame, slopes into normals, the biome's detail textures ----------
// Every tile is drawn by one batched mesh (one draw, or a few ranges of it): a tile's vertices sit in a slot of its
// buffers, slot s holding vertices s·V to (s+1)·V − 1, and what the projection needs per tile (its centre in the
// frame's axes, the slopes' matrix, its offset from the batch, where it starts on the height lattice) is three texels
// of a small float texture, row s
const uA = uniform(new THREE.Vector3()), uE = uniform(new THREE.Vector3()), uN = uniform(new THREE.Vector3());
export const uDebug = uniform(ST.debug ? 1 : 0);
// the detail textures (src/data/biomes.js LAYERS, packed four to a picture as each set's brightness about its mean:
// art/scripts/env_ground_detail.py): mid-grey (no change) until they have loaded; uTwo blends in a second, larger scale
// (High), uDetail turns them off
const flatTex = (() => { const t = new THREE.DataTexture(new Uint8Array([128, 128, 128, 128]), 1, 1); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.needsUpdate = true; return t; })();
const uFinest = uniform(13), uTwo = uniform(0), uDetail = uniform(DETAIL.strength), uVariety = uniform(1);
const DT = { nodes: { a: [], b: [] }, state: "idle", tier: "", scan: "off", lib: null };
// the lattice's coordinates start again every LAP cells (tilegen.js org), so whatever is laid over them has to repeat a
// whole number of times in that, or the ground has a seam there: every(d) is the size nearest d that does, in the units of
// the detail textures' coordinates
const LAP = 256, every = d => LAP * DETAIL.repeat / Math.max(1, Math.round(LAP * DETAIL.repeat / d));
// a lap in metres (a cell at the middle of a cube's face is a quarter larger, at its corners smaller)
const LAPM = LAP * R * Math.PI / 2 / 2 ** TILES.lattice;
// lib: the scanned surfaces (world/scanground.js landLibrary), or null: the detail textures alone
function tileMaterial(tex, V, N, lib = null) {
    const d = attribute("position", "vec3"), h = attribute("aH", "float"), g = attribute("aG", "vec2"), col = attribute("aC", "vec4");
    const slot = int(vertexIndex).div(int(V));
    const uC = textureLoad(tex, ivec2(0, slot)), uM = textureLoad(tex, ivec2(1, slot)), uO = textureLoad(tex, ivec2(2, slot));
    // x = R (p·E) / (p·A), with p = c + d, less the centre's own x (the tile's offset from the batch adds it back):
    // worked out so that only the small terms are added in float32
    const a = dot(d, uA), e = dot(d, uE), n = dot(d, uN), ca = uC.x, ce = uC.y, cn = uC.z, den = ca.mul(ca.add(a));
    const x = float(R).mul(e.mul(ca).sub(ce.mul(a))).div(den), z = float(-R).mul(n.mul(ca).sub(cn.mul(a))).div(den);
    const gF = vec2(uM.x.mul(g.x).add(uM.y.mul(g.y)), uM.z.mul(g.x).add(uM.w.mul(g.y)));
    const nW = normalize(vec3(gF.x.negate(), 1, gF.y.negate()));
    // the debug overlay: a colour for each level, lighter and darker on alternate tiles
    const lv = uC.w.floor(), par = fract(uC.w).mul(2);
    const dbg = vec3(fract(lv.mul(0.37).add(0.1)), fract(lv.mul(0.61).add(0.45)), fract(lv.mul(0.83).add(0.7))).mul(par.mul(0.35).add(0.65));
    // the vertex's place on the height lattice, from its index in the slot (the grid, then the skirt's four edges:
    // y = 0, x = N, y = N, x = 0): the detail textures' coordinates, the same for every tile that shares a point, in
    // whatever frame, so they meet across tiles and never slide when the frame moves
    const W = N + 1, G = W * W, loc = int(vertexIndex).sub(slot.mul(int(V))), inGrid = loc.lessThan(int(G));
    const sk = max(loc.sub(int(G)), int(0)), edge = sk.div(int(W)), q = sk.mod(int(W));
    const si = pick(edge.equal(int(1)), int(N), pick(edge.equal(int(3)), int(0), q)), sj = pick(edge.equal(int(0)), int(0), pick(edge.equal(int(2)), int(N), q));
    const I = pick(inGrid, loc.mod(int(W)), si), J = pick(inGrid, loc.div(int(W)), sj), step = exp2(uFinest.sub(lv));
    const vUV = varying(vec2(uO.z.add(float(I).mul(step)), uO.w.add(float(J).mul(step))).mul(DETAIL.repeat));
    const w0 = attribute("aL0", "vec4"), w1 = attribute("aL1", "vec4");
    const tA = texture(flatTex, vUV), tB = texture(flatTex, vUV), fA = texture(flatTex, vUV.div(every(DETAIL.far))), fB = texture(flatTex, vUV.div(every(DETAIL.far)));
    DT.nodes.a.push(tA, fA); DT.nodes.b.push(tB, fB);
    // each picture is brightness about its mean, 0.5 = the mean: × 2 gives a factor that averages 1
    const near = dot(tA, w0).add(dot(tB, w1)).mul(2), far = dot(fA, w0).add(dot(fB, w1)).mul(2);
    const detail = mix(float(1), near.mul(mix(float(1), far, uTwo.mul(0.7))), uDetail);
    const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.95, metalness: 0, side: THREE.DoubleSide });
    m.positionNode = vec3(uO.x.add(x), h, uO.y.add(z));
    // (the ground under the sea casts no shadow on the water above it: pushed well down in the shadow maps, where the
    // shadows' bias would otherwise darken the shallows over it)
    m.castShadowPositionNode = vec3(uO.x.add(x), h.lessThan(1).select(h.sub(60), h), uO.y.add(z));
    m.normalNode = normalize(cameraViewMatrix.mul(vec4(nW, 0)).xyz);
    // Variety the vertex colours are too coarse to carry, in the lattice's own coordinates (so it never slides): the
    // land's brightness and greenness wander over a few hundred metres to a few km (drier, yellower stretches of open
    // ground, darker lusher ones), and a forest's canopy is broken into crowns and gaps a few metres across, lit and
    // shaded, which from the air reads as trees where the plants are no longer drawn. The forest is the forest floor's
    // detail weight, and in the boreal family (whose open ground and forest share the needle moss) its darker colour.
    const base = pow(col.rgb, vec3(2.2)), lum = dot(base, vec3(0.2126, 0.7152, 0.0722));
    const canopy = clamp(w0.z.add(w0.w.mul(smoothstep(0.05, 0.025, lum))), 0, 1).mul(uVariety);
    const nM = texture(noiseTex, vUV.div(every(2048)).add(vec2(0.37, 0.11))), nC = texture(noiseTex, vUV.div(every(240)));
    const open = canopy.oneMinus().mul(w1.z.add(w1.w).oneMinus()).mul(uVariety);
    const dryK = smoothstep(0.5, 0.8, nM.r).mul(0.5).mul(open), lushK = smoothstep(0.45, 0.18, nM.r).mul(0.45).mul(open);
    let tint = mix(base, base.mul(vec3(1.18, 1.0, 0.78)), dryK);
    tint = mix(tint, tint.mul(vec3(0.7, 0.86, 0.72)), lushK).mul(mix(float(1), mix(float(0.8), float(1.16), nM.g), uVariety));
    // the beach at the water's edge: sand darker and wetter in the last half metre above the sea, and the swash's
    // foam running up it and draining back (as the islands' ground does, world/ground.js)
    const brk = texture(noiseTex, vUV.div(every(10.5))).r, brk2 = texture(noiseTex, vUV.div(every(3.3))).g;
    const ph = fract(h.mul(-0.45).add(seaU.uTime.mul(0.13)).add(brk.mul(0.8)));
    const wash = smoothstep(-0.3, 0, h).mul(smoothstep(0.05, 0.35, h).oneMinus()).mul(smoothstep(0.5, 0.95, ph).mul(0.7).add(0.3)).mul(smoothstep(0.25, 0.55, brk2.add(brk.mul(0.3))));
    const damp = smoothstep(0.7, -0.1, h).mul(smoothstep(-1.5, -0.2, h)).mul(0.38);
    tint = mix(tint.mul(float(1).sub(damp)), vec3(0.78, 0.82, 0.82), clamp(wash.mul(0.6), 0, 0.75));
    // open ground mottled at a hundred metres or so (lusher hollows, drier rises), and a little less saturated than the
    // palette (grass seen from the air is greyed by its seed heads, the soil and the shade between its blades)
    const mot = lib && lib.names.includes("hillside") ? float(0.5) : smoothstep(0.25, 0.75, nC.g);
    tint = mix(tint, tint.mul(mix(vec3(0.78, 0.86, 0.76), vec3(1.14, 1.06, 0.92), mot)), open);
    tint = mix(tint, vec3(dot(tint, vec3(0.2126, 0.7152, 0.0722))), open.mul(0.22));
    // the crowns: bright tops and dark gaps, and a slower patchiness of younger and older stands
    const crown = mix(float(0.5), float(1.42), smoothstep(0.32, 0.72, nC.r)).mul(mix(float(0.85), float(1.12), nC.g));
    if (!(lib && lib.names.includes("hillside"))) tint = tint.mul(mix(float(1), crown, canopy.mul(0.9)));   // (realLand draws its own crowns)
    if (lib) scanLand(m, lib, { h, g, uM: varying(uM), vUV, w0, w1, tint, snow: tB, canopy, wash: clamp(wash.mul(0.6), 0, 0.75), dbg });
    else m.colorNode = mix(tint.mul(detail), dbg, uDebug.mul(0.65));
    // the sea's shore map (render/sea.js) sees the tiles' heights through this one: same projection, height as red
    const sm = new THREE.MeshBasicNodeMaterial({ fog: false, toneMapped: false, side: THREE.DoubleSide });
    sm.positionNode = m.positionNode; sm.colorNode = vec3(clamp(h.add(8).div(12), 0, 1), 0, 0);
    m.userData.shore = sm;
    return m;
}
// the scanned surfaces over the land's colours (src/data/surfaces.js LAND_LAYERS): each a layer by its weight, blended by
// height, as shares of their averages, so that seen from afar the land has the colours it had. It is worked out in the
// lattice's own axes (x and z along it, y up, in metres), where the pictures stay put whatever the frame, and only the
// normal is turned into the frame, as the slopes are.
function scanLand(m, lib, { h, g, uM, vUV, w0, w1, tint, snow, wash, dbg, canopy }) {
    const hq = !!lib.data, W8 = [w0.x, w0.y, w0.z, w0.w, w1.x, w1.y, w1.z, w1.w], K = LAND_LOOK;
    const pRough = property("float", "srfRough"), pAO = property("float", "srfAO"), pN = property("vec3", "srfN");
    // a scan's size, a little changed so that it fits the lap
    const fit = (name, k) => { const s = SURFACES[name].m; return LAPM / Math.round(LAPM / (s * k)) / s; };
    m.colorNode = Fn(() => {
        const P = vec3(vUV.x, 0, vUV.y).mul(LAPM / LAP / DETAIL.repeat).add(vec3(0, h, 0)).toVar(), N = normalize(vec3(g.x.negate(), 1, g.y.negate())).toVar();
        const G = lib.grads(P), dist = length(cameraPosition.sub(positionWorld)).toVar(), real = lib.names.includes("hillside"), px = max(length(G.x.xz), length(G.y.xz)).toVar();
        // (real: two reads turned by whole steps of the lattice, which never line up: one alone shows its rows from the air)
        const turned = (d, turn) => { const a = Math.round(LAPM / d * Math.cos(turn)), b = Math.round(LAPM / d * Math.sin(turn)), w = q => vec2(q.x.mul(a).add(q.z.mul(b)), q.z.mul(a).sub(q.x.mul(b))).div(LAPM); return mix(texture(noiseTex, w(P)).grad(w(G.x), w(G.y)), vec4(0.5), smoothstep(d / 40, d / 13, px)); };
        const noise = d => real ? turned(d, 0.6).add(turned(d * 1.63, 2.2)).sub(1).mul(0.85).add(0.5).toVar() : texture(noiseTex, P.xz.div(LAPM / Math.round(LAPM / d))).toVar();
        const n2 = noise(150), n3 = noise(37);
        // the weights' own edges broken up, or the vertices' triangles would show between them
        const rag = n3.r.sub(0.5).mul(0.7).add(n2.g.sub(0.5).mul(0.5)), ws = W8.map(w => clamp(w.add(rag.mul(w.mul(w.oneMinus()).mul(3))).sub(0.08).div(0.92), 0, 1).toVar());   // (a trace of a layer is not worth its lookups)
        // what the layers' colours are together: each one's share of it is how it differs from the land's colour here
        const col = LAND_LAYERS.map(l => { const c = lin(l.colour); return vec3(c.r, c.g, c.b); });
        const mean = ws.map((w, i) => col[i].mul(w)).reduce((a, b) => a.add(b)).div(max(ws.reduce((a, b) => a.add(b)), 0.001)).toVar();
        // (a scan's own size only as far as it can be seen, and the larger copy only from where it can: no pixel reads both
        // but in between)
        const fine = lib.tier.far / K.fine[hq ? 0 : 1], wide = smoothstep(K.wideFrom[0], K.wideFrom[1], dist).toVar();
        // (and once a scan's features are smaller than a pixel only its repeat is left, a grid: gone before that)
        const told = real ? smoothstep(2.4, 0.8, px).toVar() : float(1);
        const close = smoothstep(K.to, K.from, dist).mul(K.near).toVar(), ground = tint.toVar();
        const r = blendLayers(LAND_LAYERS.map((l, i) => {
            const w = ws[i], own = ground.mul(mix(vec3(1), col[i].div(max(mean, 0.005)), K.pull));
            if (!l.scan) {
                // snow: its picture's light and dark, smooth, a little glossy
                const k = float(1).toVar(); k.assign(snow.w.mul(2));
                return { w, s: { albedo: own.mul(mix(float(1), k, 0.5)), height: clamp(k.mul(0.5), 0, 1), rough: float(0.6), ao: float(1), bump: vec3(0) } };
            }
            const rock = CLIFFS.includes(l.scan), avg = vec3(...SURFACES[l.scan].avg), s = lib.layer(l.scan, { P, N, g: G, w, dist: rock ? dist : dist.mul(fine), cliff: rock, pick: n3.g, scale: fit(l.scan, hq ? 1 : BALANCED_SCALE[rock ? "rock" : i === 5 ? "sand" : "other"]) });
            const rel = clamp(s.albedo.div(avg), 0, 2.5).toVar();
            // the same scan larger, a quarter turned: what the air still sees, where its own grain has melted together
            if (hq && !rock) {
                const turn = v => vec3(v.z, v.y, v.x.negate()), b = lib.layer(l.scan, { P: turn(P), N, g: { x: turn(G.x), y: turn(G.y) }, w: w.mul(wide), dist, pick: n2.r, scale: fit(l.scan, K.wide) });
                const far = clamp(b.albedo.div(avg), 0.4, 2);
                rel.mulAssign(mix(vec3(1), mix(vec3(dot(far, vec3(0.2126, 0.7152, 0.0722))), far, 0.25), wide.mul(told)));
                s.bump.addAssign(vec3(b.bump.z.negate(), 0, b.bump.x).mul(wide.mul(0.6).mul(told)));
            }
            if (hq && rock) {
                const b = lib.layer(l.scan, { P: P.add(vec3(7, 3, 11)), N, g: G, w, dist: dist.mul(0.35), cliff: true, scale: fit(l.scan, K.big) });
                rel.mulAssign(clamp(b.albedo.div(avg), 0.55, 1.6).sub(1).mul(0.85).add(1));
                s.bump.mulAssign(0.7); s.bump.addAssign(b.bump.mul(0.8)); s.ao.mulAssign(smoothstep(0, 0.45, b.height).mul(0.3).add(0.7));
            }
            return { w, s: { albedo: (l.near ? mix(own, avg, close) : own).mul(rel), height: s.height, rough: s.rough, ao: s.ao, bump: s.bump } };
        }), mix(float(0.3), float(0.8), smoothstep(10, 200, dist)));
        if (lib.names.includes("hillside")) realLand(r, { lib, P, N, G, dist, ws, canopy, fit, white: w1.w });
        // lighter and darker over ten to a hundred and fifty metres (as the islands' ground)
        r.albedo.mulAssign(n2.r.sub(0.5).mul(0.45).add(n3.g.sub(0.5).mul(0.35)).add(noise(11).r.sub(0.5).mul(0.35)).add(1));
        // rain, which runs off steep ground
        const wet = uWet.mul(smoothstep(0.75, 0.98, N.y).mul(0.4).add(0.35)), q = wetten({ albedo: r.albedo, rough: r.rough, height: r.height }, wet, float(0.6));
        const kb = mix(float(1), float(lib.names.includes("hillside") ? 0.75 : 0.25), smoothstep(40, 400, dist)).mul(q.flat.oneMinus()).mul(wash.oneMinus());
        const n = N.add(r.bump.mul(kb)).toVar();
        pN.assign(normalize(vec3(uM.x.mul(n.x).add(uM.y.mul(n.z)), n.y, uM.z.mul(n.x).add(uM.w.mul(n.z)))));
        pRough.assign(clamp(q.rough, 0.08, 1)); pAO.assign(r.ao);
        return vec4(mix(q.albedo, dbg, uDebug.mul(0.65)), 1);
    })();
    m.roughnessNode = pRough; m.aoNode = pAO;
    if (hq) m.normalNode = normalize(cameraViewMatrix.mul(vec4(pN, 0)).xyz);
    m.userData.lib = lib;
}
// ---------- the country between the grain at your feet and the horizon (High and Ultra: src/data/surfaces.js PLAIN) ----------
// No plain is one colour: straw where it is dry, lush where the wet lies, bare earth and stones where it is thin, bushes in
// their thousands, streams' green ribbons (dry beds in a desert), woods that are crowns, snow that lies in the hollows. All of
// it only drawn: nothing here is a height, a place or a plant of the world's.
function realLand(r, { lib, P, N, G, dist, ws, canopy, fit, white }) {
    const V = a => vec3(...a), Q = P.xz, px = max(length(G.x.xz), length(G.y.xz)).toVar();
    // the noise d metres wide, turned by about `turn` (whole steps along the lattice, so that it still fits the lap)
    const fitTo = d => LAPM / Math.round(LAPM / d), nz = (d, turn, o = 0) => { const a = Math.round(LAPM / d * Math.cos(turn)), b = Math.round(LAPM / d * Math.sin(turn)), w = q => vec2(q.x.mul(a).add(q.y.mul(b)), q.y.mul(a).sub(q.x.mul(b))).div(LAPM); return mix(texture(noiseTex, w(Q).add(o)).grad(w(G.x.xz), w(G.y.xz)), vec4(0.5), smoothstep(d / 40, d / 13, px)).toVar(); };   // (gone before a pixel is as wide as its features: what is left of a picture after that is its own repeat, a grid)
    const two = (a, b) => a.add(b).sub(1).mul(0.95).add(0.5).toVar(), a1 = two(nz(1900, 0.5), nz(2870, 2.2, 0.15)), a0 = nz(4700, 1.9, 0.7), high = smoothstep(1.2, 5, px).toVar(), a2 = two(nz(610, 1.2, 0.3), nz(970, 2.75, 0.85)), a3 = two(nz(190, 2.1, 0.6), nz(287, 0.65, 0.22)), a4 = two(nz(57, 0.9, 0.1), nz(93, 2.5, 0.45)), a5 = two(nz(19, 1.7, 0.8), nz(33, 0.2, 0.35));   // (two that never line up, or from afar the picture's own rows show)
    const sandy = ws[5], woody = clamp(canopy, 0, 1).toVar(), snowy = white.toVar(), grassy = clamp(ws[0].add(ws[1]).add(ws[4]).add(ws[2].add(ws[3]).mul(woody.oneMinus())), 0, 1).toVar(), land = max(grassy, sandy).toVar();
    // ----- the big scans, near and far, as shares of their means
    const far = smoothstep(260, 900, dist).toVar(), share = (s, n, lo, hi) => clamp(s.albedo.div(V(SURFACES[n].avg)), lo, hi);
    const put = (name, w, k, off = 0) => { const s = lib.layer(name, { P: P.add(vec3(off, 0, off * 1.7)), N, g: G, w, scale: fit(name, k), pick: a3.g }); return { ...s, rel: mix(vec3(1), mix(vec3(dot(share(s, name, 0.3, 2.2), vec3(0.2126, 0.7152, 0.0722))), share(s, name, 0.3, 2.2), 0.45), w) }; };
    const mid = smoothstep(25, 90, dist).mul(far.mul(0.7).oneMinus()).toVar();
    const t1 = put("stony_turf", grassy.mul(mid).toVar(), 1.3), t2 = put("hillside", grassy.mul(far).toVar(), 5, 31), s1 = put("worn_soil", sandy.mul(mid).toVar(), 1.4), s2 = put("worn_soil", sandy.mul(far).toVar(), 9, 57);
    const col = r.albedo.toVar(), lum = c => dot(c, vec3(0.2126, 0.7152, 0.0722));
    col.assign(mix(col, vec3(lum(col)), grassy.mul(PLAIN.grey.green).add(sandy.mul(PLAIN.grey.sand))));
    // ----- what grows and what is bare
    const dry = smoothstep(0.44, 0.62, a1.r.mul(0.3).add(a2.g.mul(0.34)).add(a3.r.mul(0.22)).add(a4.g.mul(0.14))).toVar(), lush = smoothstep(0.47, 0.32, a1.g.mul(0.3).add(a2.r.mul(0.36)).add(a3.g.mul(0.2)).add(a4.r.mul(0.14))).toVar();
    // a stream's course: where the slow noise crosses its middle, winding; broader where another says so
    const run = abs(a2.r.sub(0.5).add(a3.g.sub(0.5).mul(0.22)).add(a4.r.sub(0.5).mul(0.06))), course = smoothstep(0.032, 0.008, run).mul(smoothstep(0.42, 0.56, a1.g.add(a3.r.sub(0.5).mul(0.3)))).toVar();
    const bare = smoothstep(0.6, 0.7, a3.g.mul(0.42).add(a4.r.mul(0.33)).add(a5.g.mul(0.25)).add(dry.sub(0.5).mul(0.09)).add(t1.height.sub(0.5).mul(mid).mul(0.12))).mul(course.oneMinus()).toVar();
    const g1 = mix(col, V(PLAIN.straw), dry.mul(0.62)).toVar();
    g1.assign(mix(g1, g1.mul(vec3(0.55, 0.72, 0.55)), max(lush.mul(0.75), course))); g1.assign(mix(g1, V(PLAIN.earth), bare.mul(0.8)));
    const d1 = mix(col, V(PLAIN.pavement).mul(a4.g.mul(0.5).add(0.75)), smoothstep(0.42, 0.6, a2.g.mul(0.5).add(a3.r.mul(0.3)).add(a4.r.mul(0.2))).mul(0.72)).toVar();
    d1.assign(mix(d1, V(PLAIN.bed), course.mul(0.75)));
    // (from high up, where bushes and stones are less than a pixel, what is left of them is the country's own patchwork: parishes
    // of greener and of drier land, scrub that darkens whole slopes)
    g1.mulAssign(mix(vec3(1), mix(vec3(0.5, 0.62, 0.52), vec3(1.16, 1.08, 1), smoothstep(0.42, 0.57, a0.r.mul(0.3).add(a1.r.mul(0.3)).add(a2.g.mul(0.25)).add(a3.g.mul(0.15)))), high.mul(0.7).add(0.3)));
    g1.mulAssign(mix(vec3(1), vec3(0.72, 0.8, 0.8), high));
    g1.assign(mix(g1, V(PLAIN.bush).mul(1.5), smoothstep(0.5, 0.58, a4.g.mul(0.36).add(a3.r.mul(0.34)).add(a2.r.mul(0.3)).add(lush.mul(0.08)).add(course.mul(0.2))).mul(high).mul(0.75)));
    col.assign(mix(col, g1, grassy)); col.assign(mix(col, d1, sandy));
    // (from high up the scans' own repeats would show as a weave: only their mean is left)
    col.mulAssign(mix(t1.rel.mul(t2.rel).mul(s1.rel).mul(s2.rel), vec3(1), smoothstep(0.9, 3, px).mul(0.9))); r.bump.addAssign(t1.bump.add(s1.bump).mul(0.9).add(t2.bump.add(s2.bump).mul(1.4)).mul(smoothstep(2.4, 0.8, px)));
    // ----- bushes: thick along the courses and in the lush, a few anywhere, each a small dome with its shadow beside it
    If(land.greaterThan(0.1).and(px.lessThan(PLAIN.bushes.size)), () => {
        const b = crowns(Q, px, PLAIN.bushes.size), leafs = texture(noiseTex, Q.div(fitTo(1.3))).grad(G.x.xz.div(fitTo(1.3)), G.y.xz.div(fitTo(1.3))), many = clamp(lush.mul(0.3).add(course.mul(0.7)).add(a4.g.sub(0.5).mul(0.9)).add(0.05).sub(bare.mul(0.2)).sub(sandy.mul(0.02)), 0.02, 0.8), on = step(b.own.x, many).mul(smoothstep(0.3, 0.52, b.h.add(leafs.r.sub(0.5).mul(0.9)).sub(b.own.y.mul(0.3)))).mul(land).mul(smoothstep(60, 240, dist)).mul(b.show).toVar();
        const leaf = mix(V(PLAIN.bush), V(PLAIN.dryBush), max(sandy, dry.mul(0.6)).mul(b.own.y.mul(0.7).add(0.5)).min(1)).mul(b.own.z.mul(0.8).add(0.6)).mul(b.h.mul(1.2).add(leafs.g.sub(0.5).mul(1.3)).max(0.12).add(0.1));
        col.mulAssign(step(b.own.x, many).mul(smoothstep(0.02, 0.2, b.h)).mul(land).mul(smoothstep(60, 240, dist)).mul(b.show).mul(0.45).oneMinus());   // (its shade on the ground round it)
        col.assign(mix(col, leaf, on.mul(0.88))); r.bump.assign(mix(r.bump, vec3(b.lean.x, 0, b.lean.y).mul(1.3), on));
    });
    // ----- woods from above
    const glade = smoothstep(0.63, 0.7, a3.r.mul(0.5).add(a2.r.mul(0.2)).add(a4.g.mul(0.3))), roof = woody.mul(smoothstep(PLAIN.canopy[0], PLAIN.canopy[1], dist)).mul(glade.mul(0.85).oneMinus()).toVar(), thick = smoothstep(0.32, 0.5, roof.add(woody.mul(woody.oneMinus()).mul(4).mul(a4.r.sub(0.5).mul(2.4).add(a3.g.sub(0.5).mul(2.6)).add(a2.g.sub(0.5).mul(1.6)).add(a5.r.sub(0.5).mul(1.5))))).toVar();
    If(thick.greaterThan(0.02), () => {
        const t = crowns(Q.add(97), px, PLAIN.crown), own = mix(vec3(0.5), t.own, t.show), hh = mix(float(0.62), t.h, t.show), base = mix(r.albedo, vec3(lum(r.albedo)), 0.15);
        const leaf = base.mul(mix(vec3(0.72, 0.8, 0.74), vec3(1.55, 1.34, 0.92), clamp(own.x.mul(0.7).add(a3.r.mul(0.6)).sub(0.2), 0, 1))).mul(own.y.mul(0.6).add(0.7));
        // (and stands of old and young trees, thirty metres across: what is left of it from high up)
        const c = crowns(Q.add(41), px, 31), ch = mix(float(0.6), c.h, c.show), co = mix(vec3(0.5), c.own, c.show), stand = ch.mul(0.75).add(0.5).mul(co.x.mul(0.5).add(0.75));
        // (from higher still, whole stands: old wood, young wood, wet ground, each its own shade, and the edges between them)
        const e = crowns(Q.add(211), px, 128), eo = mix(vec3(0.5), e.own, e.show), block = eo.x.mul(0.75).add(0.62).mul(mix(float(1), e.h.mul(0.5).add(0.68), e.show)).mul(a2.g.sub(0.5).mul(1.1).add(1));
        col.assign(mix(col, leaf.mul(smoothstep(0.05, 0.85, hh).mul(1.15).add(0.2)).mul(mix(float(1), stand.mul(0.62).mul(mix(float(1), block, smoothstep(0.8, 3, px))), smoothstep(0.4, 2, px))), thick)); r.bump.assign(mix(r.bump, vec3(t.lean.x, 0, t.lean.y).mul(t.show).mul(1.2).add(vec3(c.lean.x, 0, c.lean.y).mul(c.show).mul(0.6)), thick));
    });
    // ----- snow: whole on the heights, further down only where it drifts together, blown into ridges; stones and heath between
    If(snowy.greaterThan(0.02), () => {
        const drift = a2.g.mul(0.3).add(a3.r.mul(0.32)).add(a4.g.mul(0.24)).add(a5.r.mul(0.14)).sub(0.5).mul(1.9), lie = smoothstep(0.42, 0.56, snowy.add(drift.mul(snowy.oneMinus().mul(0.75).add(0.32))).sub(smoothstep(0.93, 0.7, N.y).mul(0.5))).toVar();
        const h1 = lib.layer("stony_turf", { P: P.add(vec3(13, 0, 5)), N, g: G, w: snowy, scale: fit("stony_turf", 1.7), pick: a3.g }), h2 = lib.layer("hillside", { P: P.add(vec3(3, 0, 55)), N, g: G, w: snowy, scale: fit("hillside", 6), pick: a3.r });
        const h = { rel: clamp(h1.albedo.div(V(SURFACES.stony_turf.avg)), 0.3, 2.2).mul(clamp(h2.albedo.div(V(SURFACES.hillside.avg)), 0.4, 2)), height: h1.height.mul(0.6).add(h2.height.mul(0.4)), bump: h1.bump.add(h2.bump.mul(1.3)) }, blown = nz(23, 0.35, 0.2), blown2 = nz(7.7, 0.42, 0.5);
        const heath = mix(mix(V(PLAIN.fell), V(PLAIN.fell).mul(vec3(0.62, 0.78, 0.5)), smoothstep(0.42, 0.62, a4.g.mul(0.6).add(a3.g.mul(0.4)))), vec3(0.17, 0.163, 0.15), smoothstep(0.52, 0.66, a4.r.mul(0.5).add(a5.g.mul(0.5)))), fell = heath.mul(mix(vec3(1), h.rel, smoothstep(3, 0.8, px).mul(0.72).add(0.08))).mul(a4.r.mul(0.8).add(0.6)), sn = V(PLAIN.snow).mul(blown.r.sub(0.5).mul(0.3).add(blown2.g.sub(0.5).mul(0.14)).add(a3.g.sub(0.5).mul(0.35)).add(a2.r.sub(0.5).mul(0.4)).add(1));
        const poke = smoothstep(0.62, 0.72, h.height.add(blown2.r.sub(0.5).mul(0.25))).mul(smoothstep(900, 200, dist)).mul(0.7), s = lie.mul(poke.oneMinus()).toVar();
        const k = smoothstep(0.02, 0.2, snowy).toVar(); col.assign(mix(col, mix(fell, sn, s), k));
        r.bump.assign(mix(r.bump, mix(h.bump.mul(1.3), vec3(blown.g.sub(0.5), 0, blown.r.sub(0.5)).mul(0.5).add(vec3(blown2.g.sub(0.5), 0, blown2.r.sub(0.5)).mul(0.3)), s), k)); r.rough.assign(mix(r.rough, mix(float(0.92), float(0.55), s), k));
    });
    r.albedo.assign(col);
}
// the scans for this tier: asked for with the first tiles, and the tiles' material made again once they are in
async function wantScans(tier) {
    DT.lib = null; DT.scan = SCAN.on ? "loading" : "off";
    if (!SCAN.on) return;
    const lib = await landLibrary([...LAND_LAYERS.map(l => l.scan).filter(Boolean), ...(hasRelief() ? PLAIN.scans : [])]);
    if (ST.tier !== tier) return;
    DT.lib = lib; DT.scan = lib ? "ready" : "failed";
    if (lib && B && B.mesh.material.userData.lib !== lib) { const old = B.mesh.material; B.mesh.material = tileMaterial(B.tex, B.V, ST.N, lib); wearDetail(); old.dispose(); }
}
// the detail pictures for this tier (the 512² ones where the scenery's ground is 512² or less: Balanced)
async function wantDetail(tier) {
    if (DT.tier === tier) return;
    DT.tier = tier;
    const small = tierOf(SCENERY_TIERS, "scenery").ground.size <= 512;
    const id = async k => { const base = `env.tex.biome_detail_${k}`; return small && await listedAsset(base + "_512") ? base + "_512" : base; };
    const [a, b] = await Promise.all([wantAsset(await id("a")), wantAsset(await id("b"))]);
    if (DT.tier !== tier) return;
    if (!a || !b) { DT.state = "failed"; console.warn("streamed terrain: the detail textures are missing; the ground is drawn without them"); return; }
    for (const t of [a, b]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.NoColorSpace; t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.needsUpdate = true; }
    DT.maps = [a, b];
    wearDetail();
    DT.state = "ready";
}
function wearDetail() { if (DT.maps) { for (const nd of DT.nodes.a) nd.value = DT.maps[0]; for (const nd of DT.nodes.b) nd.value = DT.maps[1]; } }

// ---------- props while the models load: one instanced draw per shape for all the tiles near enough ----------
// src/data/biomes.js gives each kind a shape (a cone, a round crown, a column, a rock) and a colour: the procedural
// stand-ins world/biomeflora.js's models replace once they have loaded, and the fallback if they fail
const SHAPES = ["cone", "round", "column", "rock"];
const propGeo = (() => {
    const paint = (g, hex) => { const c = new THREE.Color(hex).convertSRGBToLinear(), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3); g.setAttribute("color", new THREE.BufferAttribute(a, 3)); return g.index ? g.toNonIndexed() : g; };
    const trunk = () => paint(new THREE.CylinderGeometry(0.04, 0.06, 0.3, 5).translate(0, 0.15, 0), "#3a3028");
    const cone = mergeGeometries([paint(new THREE.ConeGeometry(0.32, 0.8, 7).translate(0, 0.6, 0), "#ffffff"), trunk()]);
    const round = mergeGeometries([paint(new THREE.IcosahedronGeometry(0.36, 1).scale(1, 0.85, 1).translate(0, 0.58, 0), "#ffffff"), trunk()]);
    const column = paint(new THREE.CylinderGeometry(0.07, 0.08, 0.9, 7).translate(0, 0.45, 0), "#ffffff");
    const rock = paint(new THREE.IcosahedronGeometry(0.5, 0).scale(1, 0.6, 0.8).translate(0, 0.15, 0), "#ffffff");
    return [cone, round, column, rock];
})();
// each kind: its shape, its height at scale 1 (m) and its colour (linear)
const KSHAPE = KINDS.map(k => SHAPES.indexOf(k.fallback)), KSIZE = KINDS.map(k => k.kind === "rock" ? 2.5 : k.kind === "under" ? (/sapling/.test(k.model) ? 3.5 : /bush/.test(k.model) ? 2.2 : 0.6) : k.kind === "shrub" ? 3 : k.kind === "cactus" ? 9 : 14);
const KCOL = KINDS.map(k => new THREE.Color(k.colour).convertSRGBToLinear());
const propMat = new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.9, metalness: 0 });
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), _c = new THREE.Color();

// ---------- the batch: the tiles' buffers in slots, made once per tier ----------
// B: { mesh, tex, data (the texture's floats), K slots, V vertices and I indices a slot, used (slots made so far),
// free (slots let go), inst (instance of each slot), tile (record in each slot), bx, bz (where the batch sits),
// props: [instanced mesh per kind], propSet (the tiles whose props are in them), dirty }
let B = null;
const SLOT = 12;
function makeBatch() {
    const N = ST.N, V = tileVertices(N), index = tileIndex(N), I = index.length, K = ST.T.cache + 8;
    if (B && B.K === K && B.V === V) { B.mesh.castShadow = !!ST.T.shadows; clearBatch(); return; }
    dropBatch();
    const data = new Float32Array(K * SLOT), tex = new THREE.DataTexture(data, 3, K, THREE.RGBAFormat, THREE.FloatType);
    tex.minFilter = tex.magFilter = THREE.NearestFilter; tex.generateMipmaps = false; tex.needsUpdate = true;
    const mesh = new THREE.BatchedMesh(K, K * V, K * I, tileMaterial(tex, V, N, DT.lib));
    wearDetail();
    Object.assign(mesh, { frustumCulled: false, perObjectFrustumCulled: false, sortObjects: false, receiveShadow: true, castShadow: !!ST.T.shadows });
    // (on its own layer: the ground casts into the sun's two nearest shadow cascades only, render/sky.js)
    mesh.layers.set(LAYER.terrain);
    mesh.userData.stream = true;
    const props = propGeo.map((g, shape) => makeProps(shape, 1024)), propGroup = new THREE.Group();
    propGroup.name = "streamed props (fallback shapes)"; propGroup.userData.stream = true; propGroup.add(...props);
    ST.B = B = { mesh, tex, data, K, V, I, propGroup, index: new THREE.BufferAttribute(new Uint32Array(index), 1), used: 0, free: [], inst: [], tile: new Array(K).fill(null), bx: 0, bz: 0, props, propSet: new Set(), dirty: true };
}
function makeProps(shape, cap) {
    const im = new THREE.InstancedMesh(propGeo[shape], propMat, cap);
    im.count = 0; im.frustumCulled = false; im.castShadow = false; im.userData.kind = shape;
    im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3).fill(1), 3);
    return im;
}
// every slot free again (the same tier, started again)
function clearBatch() {
    for (let s = 0; s < B.used; s++) B.mesh.setVisibleAt(B.inst[s], false);
    B.free = []; for (let s = B.used - 1; s >= 0; s--) B.free.push(s);
    B.tile.fill(null); B.propSet = new Set(); B.dirty = true;
    for (const im of B.props) im.count = 0;
}
function dropBatch() {
    if (!B) return;
    for (const o of [B.mesh, ...B.props]) { if (o.parent) o.parent.remove(o); o.dispose(); }
    if (B.propGroup.parent) B.propGroup.parent.remove(B.propGroup);
    B.mesh.material.dispose(); B.tex.dispose();
    B = null;
}
// a made tile into a free slot: its vertices copied into the batch's buffers (only that range goes to the GPU). A
// new slot is added to the batch with its index; a slot used again keeps its index, the same for every tile
const _g = new THREE.BufferGeometry(), ATTR = [["position", "pos", 3], ["aH", "h", 1], ["aG", "grad", 2], ["aC", "col", 4], ["aL0", "lay0", 4], ["aL1", "lay1", 4]];
function takeSlot(r) {
    const D = r.data;
    let s;
    if (B.free.length) {
        s = B.free.pop();
        const A = B.mesh.geometry.attributes, o = s * B.V;
        for (const [name, key, size] of ATTR) { const a = A[name]; a.array.set(D[key], o * size); a.addUpdateRange(o * size, B.V * size); a.needsUpdate = true; }
    } else if (B.used < B.K) {
        _g.setIndex(B.index);
        _g.setAttribute("position", new THREE.BufferAttribute(D.pos, 3));
        _g.setAttribute("aH", new THREE.BufferAttribute(D.h, 1));
        _g.setAttribute("aG", new THREE.BufferAttribute(D.grad, 2));
        _g.setAttribute("aC", new THREE.BufferAttribute(D.col, 4, true));
        _g.setAttribute("aL0", new THREE.BufferAttribute(D.lay0, 4, true));
        _g.setAttribute("aL1", new THREE.BufferAttribute(D.lay1, 4, true));
        s = B.mesh.addGeometry(_g, B.V, B.I);
        for (const [name] of ATTR) _g.deleteAttribute(name);
        if (s !== B.used) throw new Error("streamed terrain: batch slots out of order");
        B.inst[s] = B.mesh.addInstance(s); B.used++;
        B.mesh.setVisibleAt(B.inst[s], false);
    } else return false;
    r.slot = s; B.tile[s] = r; r.vis = false;
    return true;
}
const tileBytes = N => tileVertices(N) * (12 + 4 + 8 + 4 + 8) + tileIndex(N).length * 4;

// ---------- placing a tile in the frame ----------
function place(r) {
    const F = frame, c = r.c, o = F.fromUnit(c), D = B.data, i = r.slot * SLOT;
    r.o = [o.x, o.z];
    // a tile that reaches down to the shallows, inside the sea's shore map (render/sea.js), changes that map: main.js
    // redraws it soon
    const reach = SHORE.size / 2 + r.size;
    if (r.minH < 6 && r.maxH > -12 && Math.abs(o.x - SHORE.at.x) < reach && Math.abs(o.z - SHORE.at.y) < reach) ST.shoreDirty = true;
    // (the lagoons' map reaches further: render/lagoon.js)
    if (r.minH < 6 && r.maxH > -12 && Math.abs(o.x - LAGOON.at.x) < reach + (LAGOON.size - SHORE.size) / 2 && Math.abs(o.z - LAGOON.at.y) < reach + (LAGOON.size - SHORE.size) / 2) LAGOON.dirty = true;
    const A = F.anchor, E = F.east, Nn = F.north, d = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
    D[i] = d(c, A); D[i + 1] = d(c, E); D[i + 2] = d(c, Nn); D[i + 3] = r.level + ((r.t.x + r.t.y) & 1) * 0.5;
    // the slopes, along the tile's own directions, into the frame's x and z: J⁻ᵀ, with J the frame's metres per metre
    const eps = 10, at = v => { const p = [c[0] + v[0] * eps / R, c[1] + v[1] * eps / R, c[2] + v[2] * eps / R]; return F.fromUnit(p); };
    const px = at(r.tx), py = at(r.ty), a = (px.x - o.x) / eps, b = (py.x - o.x) / eps, cc = (px.z - o.z) / eps, dd = (py.z - o.z) / eps, det = a * dd - b * cc;
    D[i + 4] = dd / det; D[i + 5] = -cc / det; D[i + 6] = -b / det; D[i + 7] = a / det;
    D[i + 8] = o.x - B.bx; D[i + 9] = o.z - B.bz; D[i + 10] = r.org[0]; D[i + 11] = r.org[1];
    B.tex.needsUpdate = true;
    r.placed = ST.frameNo; r.pm = null; r.pp = null;
}
// a tile's props: their places in the frame (pp: x, y, z each), and as the stand-ins' instance matrices about its
// centre, by shape, with their colours (worked out when first wanted in this frame)
function placeProps(r) {
    const P = r.data.props, F = frame, c = r.c, o = r.o, n = SHAPES.map(() => 0), k = SHAPES.map(() => 0);
    r.pp = new Float32Array(P.n * 3);
    for (let i = 0; i < P.n; i++) n[KSHAPE[P.kind[i]]]++;
    r.pm = n.map(m => new Float32Array(m * 16)); r.pc = n.map(m => new Float32Array(m * 3));
    for (let i = 0; i < P.n; i++) {
        const p = F.fromUnit([c[0] + P.at[i * 3], c[1] + P.at[i * 3 + 1], c[2] + P.at[i * 3 + 2]]), kind = P.kind[i], sh = KSHAPE[kind], s = P.s[i] * KSIZE[kind];
        r.pp[i * 3] = p.x; r.pp[i * 3 + 1] = P.y[i]; r.pp[i * 3 + 2] = p.z;
        _q.setFromAxisAngle(UP, P.yaw[i]); _s.set(s, s, s); _p.set(p.x - o[0], P.y[i] - 0.3, p.z - o[1]);
        _m.compose(_p, _q, _s).toArray(r.pm[sh], k[sh] * 16);
        const t = 0.85 + 0.3 * P.tint[i] / 255; _c.copy(KCOL[kind]).multiplyScalar(t).toArray(r.pc[sh], k[sh]++ * 3);
    }
}
// the stand-ins of these tiles into the shared instanced meshes
function fillProps(list) {
    for (let sh = 0; sh < B.props.length; sh++) {
        let n = 0;
        for (const r of list) n += r.pm[sh].length / 16;
        let im = B.props[sh];
        if (n > im.instanceMatrix.count) {
            const big = makeProps(sh, Math.max(n, im.instanceMatrix.count * 2));
            if (im.parent) { const g = im.parent; g.remove(im); g.add(big); }
            im.dispose(); im = B.props[sh] = big;
        }
        const M = im.instanceMatrix.array, C = im.instanceColor.array;
        let k = 0;
        for (const r of list) {
            const a = r.pm[sh], ox = r.o[0] - B.bx, oz = r.o[1] - B.bz;
            M.set(a, k * 16); C.set(r.pc[sh], k * 3);
            for (let j = k * 16, e = j + a.length; j < e; j += 16) { M[j + 12] += ox; M[j + 14] += oz; }
            k += a.length / 16;
        }
        im.count = n;
        im.instanceMatrix.clearUpdateRanges(); im.instanceMatrix.addUpdateRange(0, n * 16); im.instanceMatrix.needsUpdate = true;
        im.instanceColor.clearUpdateRanges(); im.instanceColor.addUpdateRange(0, n * 3); im.instanceColor.needsUpdate = true;
    }
}
// a tile's plants and rocks with its undergrowth after them, as one set of props
function withUnder(P, U) {
    if (!U || !U.n) return P;
    if (!P || !P.n) return U;
    const cat = (A, B, T) => { const o = new T(A.length + B.length); o.set(A); o.set(B, A.length); return o; };
    return { n: P.n + U.n, at: cat(P.at, U.at, Float32Array), y: cat(P.y, U.y, Float32Array), s: cat(P.s, U.s, Float32Array), yaw: cat(P.yaw, U.yaw, Float32Array), kind: cat(P.kind, U.kind, Uint8Array), tint: cat(P.tint, U.tint, Uint8Array) };
}
function makeMesh(r) {
    if (!takeSlot(r)) return false;
    r.org = r.data.org;
    place(r);
    // the vertex data now lives in the batch: keep only what placing the props needs (the plants and rocks, then the
    // undergrowth after them: world/tilegen.js keeps it apart)
    const P = withUnder(r.data.props, r.data.under);
    r.data = { props: P && P.n ? P : null };
    r.pn = P ? P.n : 0;
    ST.stats.props += r.pn;
    return true;
}
function dropMesh(r) {
    if (r.slot == null) return;
    if (B && B.tile[r.slot] === r) { B.mesh.setVisibleAt(B.inst[r.slot], false); B.tile[r.slot] = null; B.free.push(r.slot); }
    ST.stats.props -= r.pn || 0;
    biomeFloraDrop(r);
    r.slot = null; r.pm = null; r.vis = false;
}

// ---------- making tiles: workers, or the main thread ----------
function startWorkers(n) {
    stopWorkers();
    ST.failed = false;
    if (!ST.wantWorkers || typeof Worker === "undefined") return;
    for (let i = 0; i < n; i++) {
        let w;
        try { w = new Worker(new URL("./tileworker.js", import.meta.url), { type: "module" }); } catch (e) { ST.failed = true; break; }
        w.onmessage = e => onMade(w, e.data);
        w.onerror = e => { e.preventDefault && e.preventDefault(); workerFailed(w, e.message || "worker error"); };
        ST.workers.push(w); ST.idle.push(w);
    }
}
function stopWorkers() { for (const w of ST.workers) w.terminate(); ST.workers = []; ST.idle = []; for (const j of ST.jobs.values()) { const r = ST.cache.get(j.key); if (r && r.state === "active") ST.cache.delete(j.key); } ST.jobs.clear(); }
// a worker that fails (no module workers, a script error): all go, and the main thread makes the tiles from now on
function workerFailed(w, why) {
    if (ST.failed) return;
    console.warn("streamed terrain: workers failed, making tiles on the main thread:", why);
    stopWorkers(); ST.failed = true;
}
// a settlement record from a tile: kept, unless the main thread has it already (a new one means the heights the
// physics kept round it may have been read before it was known: forgotten, to be read again)
function gotSite([key, s]) {
    if (knownKey(key) !== undefined) return;
    putSites([[key, s]]);
    if (s) forgetHeights();
}
function onMade(w, m) {
    const j = ST.jobs.get(m.id);
    ST.jobs.delete(m.id);
    if (ST.workers.includes(w)) ST.idle.push(w);
    // the settlement of the tile's terrain tile (world/sites.js), for the physics and world/fields.js
    if (m.site) gotSite(m.site);
    if (!j) return;
    if (m.error) { console.warn("streamed terrain: a tile failed", j.key, m.error); ST.cache.delete(j.key); return; }
    accept(j.key, m, j.gen);
}
// a tile made: kept if it is still wanted (or near enough to be soon), else thrown away
function accept(key, data, gen) {
    const r = ST.cache.get(key);
    if (!r || gen !== ST.gen) return;
    const S = ST.stats, gs = S.gen[r.level] || (S.gen[r.level] = { n: 0, ms: 0, max: 0 });
    gs.n++; gs.ms += data.ms; gs.max = Math.max(gs.max, data.ms); S.made++;
    if (ST.frame - r.seen > 20) { ST.cache.delete(key); S.discarded++; return; }
    Object.assign(r, { state: "made", c: data.c, tx: data.tx, ty: data.ty, size: data.size, minH: data.minH, maxH: data.maxH, empty: data.empty, data: data.empty ? null : data });
    if (!r.empty) { r.state = "upload"; ST.uploads.push(r); }
}
function mainThreadWork(budgetMs) {
    const t0 = performance.now();
    while (performance.now() - t0 < budgetMs) {
        const r = nextJob();
        if (!r) break;
        r.state = "active";
        const d = buildTile(r.t, ST.N, { props: ST.T.props });
        if (d.site) gotSite(d.site);
        accept(r.key, d, ST.gen);
    }
}
function nextJob() {
    let best = null;
    for (const r of ST.cache.values()) if (r.state === "queued" && (!best || r.pri < best.pri)) best = r;
    return best;
}
LOAD.busy.push(() => ST.jobs.size);
function dispatch() {
    while (ST.idle.length && room()) {
        const r = nextJob();
        if (!r) break;
        const w = ST.idle.pop(), id = ST.nextId++;
        r.state = "active";
        ST.jobs.set(id, { key: r.key, gen: ST.gen });
        w.postMessage({ id, tile: r.t, N: ST.N, props: ST.T.props });
    }
}

// ---------- choosing the tiles ----------
const angleOf = (a, b) => { const d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; return Math.acos(Math.max(-1, Math.min(1, d))); };
// the geometry of a tile (centre, angular radius, size) before it is made, kept for the selection
const GEO = new Map();
function tileGeo(t) {
    const k = tileKey(t);
    let g = GEO.get(k);
    if (!g) {
        if (GEO.size > 20000) GEO.clear();
        const c = tileToUnit(t), corners = [[0, 0], [1, 0], [0, 1], [1, 1]].map(([u, v]) => tileToUnit(t, u, v));
        const ang = Math.max(...corners.map(p => angleOf(c, p)));
        // tiles wholly inside the home sea's cap never rise above the floor: they need not be made at all
        const hd = homeDistance(c[0], c[1], c[2]), quiet = hd + ang * R / 1000 < HEIGHT.home.clearKm - 1;
        g = { c, ang, size: ang * R * Math.SQRT2, quiet };
        GEO.set(k, g);
    }
    return g;
}
function want(t, key, pri) {
    let r = ST.cache.get(key);
    if (!r) {
        const g = tileGeo(t);
        if (g.quiet) { r = { key, t, level: t.level, state: "made", empty: true, quiet: true, c: g.c, ang: g.ang, size: g.size, minH: -1e4, maxH: HEIGHT.home.cap, seen: ST.frame, used: 0, pri }; ST.cache.set(key, r); return r; }
        r = { key, t, level: t.level, state: "queued", pri, seen: ST.frame, used: 0, c: g.c, ang: g.ang, size: g.size };
        ST.cache.set(key, r); ST.stats.misses++;
        return r;
    }
    // wanted again this frame: its most urgent reason counts
    r.pri = r.seen === ST.frame ? Math.min(r.pri, pri) : pri;
    r.seen = ST.frame;
    return r;
}
const ready = r => r.state === "made" && (r.empty || r.slot != null);
const _f = new THREE.Frustum(), _pm = new THREE.Matrix4(), _sph = new THREE.Sphere();
function select(cam, vel) {
    const T = ST.T, F = frame, view = Math.min(T.view, camera.far);
    const camU = F.toUnit(cam.x, cam.z), alt = Math.max(1, cam.y);
    // where the aircraft will be soon: further ahead the higher it flies
    const lead = Math.min(PREDICT.maxLead, PREDICT.lead + PREDICT.perKm * alt / 1000), spd = Math.hypot(vel.x, vel.z);
    const predU = spd > 5 ? F.toUnit(cam.x + vel.x * lead, cam.z + vel.z * lead) : null;
    const head = spd > 5 ? [vel.x / spd, vel.z / spd] : null;
    const horizon = Math.acos(R / (R + alt));
    let budget = T.maxTiles;
    const drawList = [];
    const dist = (g, u) => Math.max(0, (angleOf(u, g.c) - g.ang) * R);
    const assess = (t, key) => {
        const g = tileGeo(t), dc = dist(g, camU), dp = predU ? dist(g, predU) * 1.25 : Infinity, ds = Math.min(dc, dp);
        // the order tiles are made in: round the aircraft, ahead, the horizon and coasts, airfields, behind
        let cls = 4;
        if (dc < PREDICT.near + g.size) cls = 0;
        else if (dp < dc || (head && (() => { const o = F.fromUnit(g.c); const dx = o.x - cam.x, dz = o.z - cam.z, l = Math.hypot(dx, dz) || 1; return (dx * head[0] + dz * head[1]) / l > PREDICT.ahead; })())) cls = 1;
        else if (dc > view * 0.6) cls = 2;
        return { g, dc, ds, pri: cls * 1e8 + dc, cls };
    };
    const visit = (t, depth) => {
        const key = tileKey(t), a = assess(t, key), r = want(t, key, a.pri);
        if (r.state === "made" && !r.quiet && r.minH < 0 && r.maxH > 0) r.coast = true;
        if (!ready(r)) return;
        // beyond the horizon: the tile's highest point can't be seen over the curve
        const top = Math.max(0, r.maxH ?? 0), beyond = Math.acos(R / (R + top));
        if (angleOf(camU, r.c) - r.ang > horizon + beyond + 0.002) return;
        const deep = r.maxH < TILES.sea - (TILES.deepMargin[Math.min(TILES.deepMargin.length - 1, r.level - TILES.root)] || 8);
        const d3 = Math.hypot(a.ds, Math.max(0, alt - Math.max(0, r.maxH)));
        const split = r.level < ST.maxLevel && !deep && !r.quiet && d3 < T.split * r.size && budget > 4;
        if (split) {
            const kids = childTiles(t), recs = kids.map(k => { const kk = tileKey(k), ka = assess(k, kk); return want(k, kk, ka.pri); });
            if (recs.every(ready)) { budget -= 3; for (const k of kids) visit(k, depth + 1); return; }
        }
        if (!r.empty) drawList.push(r);
    };
    // the root tiles within view: from the one under the camera, outwards across neighbours
    const start = unitToTile(camU, TILES.root).tile, seen = new Set([tileKey(start)]), roots = [start];
    for (let i = 0; i < roots.length; i++) {
        for (const nb of neighbours(roots[i])) {
            const k = tileKey(nb);
            if (seen.has(k)) continue;
            seen.add(k);
            if (dist(tileGeo(nb), camU) < view) roots.push(nb);
        }
    }
    roots.sort((a, b) => dist(tileGeo(a), camU) - dist(tileGeo(b), camU));
    ST.stats.roots = roots.length;
    budget -= roots.length;
    for (const t of roots) visit(t, 0);
    return drawList;
}

// ---------- each frame ----------
// The tier's budgets and its tile size: a change of tier starts again
function setTier() {
    const tier = tierNow();
    if (tier === ST.tier) return;
    resetStream();
    ST.tier = tier; ST.T = tierOf(TIERS, "terrain"); ST.N = ST.T.cells;
    ST.maxLevel = TILES.lattice - (31 - Math.clz32(ST.N));
    uFinest.value = ST.maxLevel; uTwo.value = tierOf(BIOME_TIERS, "biomes").detailFar ? 1 : 0;
    DT.lib = null;
    makeBatch();
    wantDetail(tier);
    wantScans(tier);
    startWorkers(ST.T.workers);
}
// forget every tile (a new tier, or a test); the batch's buffers stay for the next tiles
export function resetStream() {
    biomeFloraClear();
    for (const r of ST.cache.values()) dropMesh(r);
    if (B) clearBatch();
    ST.cache.clear(); ST.uploads.length = 0; ST.drawn.clear(); ST.list = null;
    ST.gen = (ST.gen || 0) + 1;
    ST.tier = null;
    stopWorkers();
}
ST.gen = 1;
// where the batch sits: near the camera, so that what is near is drawn from small numbers; it moves in whole steps
const STEP = 2048;
// main.js calls this once a frame, after the camera is placed: cam is where it is, vel the aircraft's velocity
export function streamFrame(cam = camera.position, vel = _p.set(0, 0, 0)) {
    if (!ST.on) { if (B) { B.mesh.visible = false; for (const im of B.props) im.visible = false; } biomeFloraHide(); return; }
    setTier();
    ST.frame++;
    const S = ST.stats, T = ST.T, t0 = performance.now();
    // the batch goes into the scene with its first tile (its shaders are built for the buffers it then has)
    if (!B.mesh.parent && B.used) { scene.add(B.mesh); scene.add(B.propGroup); }
    B.mesh.visible = true;
    // a new frame, or the camera far from the batch: every tile is placed again (its own data does not change)
    const bx = Math.round(cam.x / STEP) * STEP, bz = Math.round(cam.z / STEP) * STEP;
    if (ST.frameNo !== frameNo || bx !== B.bx || bz !== B.bz) {
        const moved = ST.frameNo !== frameNo;
        ST.frameNo = frameNo; B.bx = bx; B.bz = bz;
        uA.value.fromArray(frame.anchor); uE.value.fromArray(frame.east); uN.value.fromArray(frame.north);
        B.mesh.position.set(bx, 0, bz);
        for (const im of B.props) im.position.set(bx, 0, bz);
        for (let s = 0; s < B.used; s++) {
            const r = B.tile[s];
            if (!r) continue;
            if (moved) place(r);
            else { B.data[s * SLOT + 8] = r.o[0] - bx; B.data[s * SLOT + 9] = r.o[1] - bz; }
        }
        B.tex.needsUpdate = true; B.dirty = true;
    }
    // the meshes for tiles made since the last few frames: the most urgent first, a few a frame
    let up = 0;
    if (ST.uploads.length) {
        ST.uploads = ST.uploads.filter(r => ST.cache.get(r.key) === r && r.state === "upload");
        if (ST.uploads.length > T.builds) ST.uploads.sort((a, b) => a.pri - b.pri);
        while (ST.uploads.length && up < T.builds) {
            const r = ST.uploads[0];
            if (!makeMesh(r)) break;   // no slot free until some are let go
            ST.uploads.shift(); r.state = "made"; up++;
        }
    }
    S.uploads = up;
    // the tiles to draw, chosen every other frame (or at once when the camera jumps, or the frame moves); in between,
    // last frame's choice, culled again
    const L = ST.last, fresh = !ST.list || (ST.frame & 1) === 0 || ST.frameNo !== L.no || Math.hypot(cam.x - L.x, cam.y - L.y, cam.z - L.z) > 100;
    let list = ST.list;
    if (fresh) {
        ST.chosen = ST.frame; list = ST.list = select(cam, vel);
        ST.last = { x: cam.x, y: cam.y, z: cam.z, no: ST.frameNo };
        // drop the queued tiles nobody wants now
        for (const [k, r] of ST.cache) if (r.state === "queued" && r.seen !== ST.frame) { ST.cache.delete(k); S.cancelled++; }
    }
    if (ST.workers.length) dispatch(); else mainThreadWork(T.mainMs);
    // draw: the tiles in view, culled one by one, all in one batched draw
    _pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); _f.setFromProjectionMatrix(_pm);
    const now = new Set(list);
    for (const r of ST.drawn) if (!now.has(r) && r.vis) { B.mesh.setVisibleAt(B.inst[r.slot], false); r.vis = false; }
    let vis = 0;
    const near = [];
    for (const r of list) {
        if (r.slot == null) continue;
        if (r.used !== ST.frame - 1 && r.used) S.hits++;
        r.used = ST.frame;
        const d = Math.hypot(r.o[0] - cam.x, r.o[1] - cam.z);
        _sph.center.set(r.o[0], (r.minH + r.maxH) / 2 - dropAt(d), r.o[1]);
        _sph.radius = r.size * 0.75 + (r.maxH - r.minH) / 2 + dropAt(d + r.size) - dropAt(d) + 50;
        const v = ST.noCull || _f.intersectsSphere(_sph);
        if (v !== r.vis) { B.mesh.setVisibleAt(B.inst[r.slot], v); r.vis = v; }
        if (v) vis++;
        if (r.data.props && d < T.propsFar + r.size) near.push(r);
    }
    ST.drawn = now;
    // the props of the tiles near enough, placed again when that set changes or the batch or frame moves: the Blender
    // models (world/biomeflora.js) once they have all loaded, the procedural stand-ins until then
    if (near.length) wantBiomeFlora();
    const models = biomeFloraReady(), changed = B.dirty || models !== B.models || near.length !== B.propSet.size || near.some(r => !B.propSet.has(r));
    if (changed) for (const r of near) if (!r.pp) placeProps(r);
    if (models) {
        if (changed) { for (const im of B.props) im.count = 0; }
        biomeFloraFrame(near, cam, changed ? (ST.frameNo !== B.flFrame ? "moved" : true) : false, T.propsFar);
        B.flFrame = ST.frameNo;
    } else {
        if (changed) fillProps(near);
        if (BF.state === "warming") biomeFloraFrame(near, cam, false, T.propsFar);
    }
    if (changed) { B.propSet = new Set(near); B.dirty = false; B.models = models; }
    // an empty instanced mesh is hidden: drawn, three.js would send its whole instance buffers to the GPU every frame
    for (const im of B.props) im.visible = im.count > 0;
    let queued = 0, active = 0, made = 0, empty = 0;
    for (const r of ST.cache.values()) { if (r.state === "queued") queued++; else if (r.state === "active") active++; else { made++; if (r.empty) empty++; } }
    evict(made);
    Object.assign(S, { drawn: list.length, visible: vis, queued, active, cached: made, empty, slots: B.used - B.free.length, frameNo, mode: ST.workers.length ? `${ST.workers.length} workers` : "main thread" });
    S.shown = B.models ? BF.stats.near + BF.stats.mid + BF.stats.imp : B.props.reduce((n, im) => n + im.count, 0);
    S.plants = B.models ? "models" : BF.state;
    S.bytes = B.used * tileBytes(ST.N);
    // this frame's own time on the main thread (choosing, uploading, any tiles made here), smoothed
    S.ms += (performance.now() - t0 - S.ms) * 0.05;
}
// the least recently drawn made tiles go once the cache is over its size, a few more than that at once (so that
// the sort is not done every frame). Never one that the last choice wanted, drawn or not: the coarse tiles above the drawn ones,
// too. (They are chosen every other frame, and on the frames between it looked as if nobody wanted those: with Low's small cache they
// were thrown away and made again for ever, 70 a second, and the ground fell back to its coarsest tiles each time)
function evict(n) {
    const T = ST.T;
    if (n <= T.cache) return;
    const to = Math.floor(T.cache * 0.94);
    const old = [...ST.cache.values()].filter(r => (r.state === "made" || r.state === "upload") && r.used < ST.chosen && r.seen < ST.chosen).sort((a, b) => Math.max(a.used, a.seen) - Math.max(b.used, b.seen));
    for (let i = 0; i < old.length && n > to; i++, n--) { dropMesh(old[i]); ST.cache.delete(old[i].key); ST.stats.evicted++; }
}
// the tiles into the sea's shore map (render/sea.js drawShore): their heights, through the shore material, from cam
const SHORE_SCENE = new THREE.Scene();
export function drawStreamShore(renderer, cam) {
    // only tiles placed in the frame the game is in now, and only while the stream draws them (at home it doesn't)
    if (!B || !ST.on || !B.mesh.parent || !B.mesh.visible || ST.frameNo !== frameNo || !ST.drawn.size) return;
    const me = B.mesh, parent = me.parent, mat = me.material;
    me.material = mat.userData.shore; me.layers.enable(1);
    SHORE_SCENE.add(me);
    renderer.render(SHORE_SCENE, cam);
    parent.add(me); me.layers.disable(1); me.material = mat;
}
export function setStreamDebug(on) { ST.debug = !!on; uDebug.value = on ? 1 : 0; }
export function setStreamOn(on) { ST.on = !!on; }
// workers on or off (tests: the main thread's fallback)
export function setStreamWorkers(on) { ST.wantWorkers = !!on; const t = ST.tier; resetStream(); if (t) setTier(); }
// the stream's state for the tests and the stats overlay
export function streamInfo() {
    const S = ST.stats, gen = Object.fromEntries(Object.entries(S.gen).map(([l, g]) => [l, { n: g.n, avg: +(g.ms / g.n).toFixed(2), max: +g.max.toFixed(2) }]));
    return { ...S, gen, tier: ST.tier, cells: ST.N, maxLevel: ST.maxLevel, failed: ST.failed, mb: +(S.bytes / 1048576).toFixed(1), capacity: B ? B.K : 0, draws: B ? 1 + B.props.filter(im => im.count).length + biomeFloraDraws() : 0, detail: DT.state, scans: DT.scan, flora: { ...BF.stats, state: BF.state, full: BF.full } };
}
// how long until nothing is queued or being made, and every made tile has its mesh (for the tests and shots)
export const streamIdle = () => !ST.on || (ST.T && ![...ST.cache.values()].some(r => r.state === "queued" || r.state === "active" || r.state === "upload"));
// the drawn tiles (the tests check their edges and heights)
export const drawnTiles = () => [...ST.drawn].map(r => ({ key: r.key, t: r.t, level: r.level, minH: r.minH, maxH: r.maxH, visible: !!r.vis }));
// a tile's vertices as the batch holds them: directions from its centre, and heights (the tests check them)
export function tileArrays(r) {
    if (!B || r.slot == null) return null;
    const A = B.mesh.geometry.attributes, s = r.slot * B.V, e = s + B.V;
    return { pos: A.position.array.subarray(s * 3, e * 3), h: A.aH.array.subarray(s, e) };
}
