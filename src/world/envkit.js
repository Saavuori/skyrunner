import * as THREE from "three";
import { keepCover, knowCover } from "../render/cutout.js";
import { pix } from "../render/pixels.js";
import { Fn, attribute, batchColor, cameraPosition, cameraViewMatrix, diffuseColor, faceDirection, float, fract, length, materialColor, max, min, mix, normalViewGeometry, normalWorldGeometry, normalize, positionGeometry, positionLocal, positionWorld, sin, step, uv, vec2, vec3, vec4 } from "three/tsl";
import { uniform } from "../render/uniforms.js";
import { wantAsset } from "../assets.js";
import { throughLeaf, translucency } from "../render/sky.js";
import { LEAF, cards, frondSway, sways, thins } from "../render/leaves.js";
import { worn } from "../render/wear.js";
import { barkGeometry, barked } from "../render/bark.js";
import { inLandLight } from "../render/landlight.js";
import { LOOK_NEW } from "../render/surfaces.js";
import { LEAF_THROUGH } from "../data/surfaces.js";
import { SWAY } from "../data/groundcover.js";
import { BLOOM } from "../data/scenery.js";

// The sun through a leaf or blade (render/sky.js translucency): what a material adds to its emissive where the camera
// looks towards the sun through it, in the leaf's own colour. thin: how much light it lets through (0 to 1)
export const leafGlow = thin => translucency(normalize(positionWorld.sub(cameraPosition)), float(thin)).mul(diffuseColor.rgb);

// ---------- the wind in the plants ----------
// One wind for everything that sways (the ground cover, world/groundcover.js, and the flora set's bushes and
// saplings here): its direction and strength (m/s, x and z, from physics.js windV) and the clock, set once a frame by
// world/groundcover.js. windAt(px, pz) is the wind at a point of the ground (gusts roll across the field in the wind's
// direction, SWAY.gust m apart); it returns (k, ph) → the offset (m) of a point that moves k m at full sway, at
// phase ph: a slow sway, a quicker flutter, the gusts, a little across the wind, and dipping as it bends.
export const WIND = { dir: uniform(new THREE.Vector2(0, 0)), time: uniform(0) };
LEAF.wind = WIND;   // (the trees sway in it too: render/leaves.js)
export function windAt(px, pz) {
    const t = WIND.time, wl = length(WIND.dir), wdir = WIND.dir.div(max(wl, 0.001));
    const gust = sin(px.mul(wdir.x).add(pz.mul(wdir.y)).div(SWAY.gust).sub(t.mul(1.3).mul(wl.mul(0.25).add(0.6)))).mul(0.5).add(0.5);
    const amt = wl.div(SWAY.strength).add(SWAY.calm).min(1.6).mul(SWAY.amount);
    return (k, ph) => {
        const sway = sin(t.mul(2.1).add(ph)).mul(0.35).add(sin(t.mul(4.7).add(ph.mul(1.7))).mul(0.12)).add(gust.mul(0.9)).mul(amt);
        const across = sin(t.mul(1.6).add(ph.mul(2.3))).mul(amt).mul(0.35);
        return vec3(wdir.x.mul(sway).sub(wdir.y.mul(across)), 0, wdir.y.mul(sway).add(wdir.x.mul(across))).mul(k).add(vec3(0, sway.abs().mul(k).mul(-0.25), 0));
    };
}
// a batched plant's sway (the flora set's bushes and saplings): its second UV set is the wind channel (assets/env/
// README.md, "Wind": x the sway weight, 0 at the root to 1 at the tips, y a phase per card), SWAY.plants m at full
// weight; the phase also wanders across the ground, so neighbours don't sway in step. positionLocal here is already
// in the batch's frame (three.js places each copy before the material's position node), which is the world's.
function plantSway() {
    const w = attribute("uv1", "vec2"), p = positionLocal;
    const ph = w.y.mul(6.283).add(p.x.mul(0.37)).add(p.z.mul(0.29));
    return p.add(windAt(p.x, p.z)(w.x.mul(SWAY.plants), ph));
}

// ---------- the scenery's models as kits: geometry by level of detail and material, ready to batch ----------
// Each model in assets/env/ (assets/env/README.md is the contract) is a root with <name>_LOD0 (the full model) and,
// for most, <name>_LOD1 (one decimated mesh, hidden by default). A kit is the model taken apart once:
//   lods[k]: Map(material key → one geometry), every mesh of that level merged in the model's own frame
//   parts[name]: a node that moves (the windsock's sock): its own geometries in its own frame, and where it rests
//   anchors[name]: the named empties (a lamp, a beacon), as matrices in the model's frame
//   mats: Map(material key → the material), extras: the root's glTF extras
// world/flora.js and world/props.js draw kits with one BatchedMesh per material, whatever the number of copies.
// The plants share their materials (veg.Bark, veg.Leaf, … are the same textures in every file), so every plant's
// bark is one material and one batch.
export const KITS = new Map();
const SHARED = new Map();
// every attribute as plain 32-bit floats, colours as RGBA, with an index: so any two geometries of a material merge and batch
// (wind: keep the second UV set, the wind channel, zeros where the file has none, so every geometry of a swaying
// material carries it)
function plain(src, wind = false) {
    const g = new THREE.BufferGeometry();
    for (const [k, a] of Object.entries(src.attributes)) {
        if (!["position", "normal", "uv", "color", ...(wind ? ["uv1"] : [])].includes(k)) continue;
        // colours as RGBA (alpha 1 where the file has none): batched with three components, the palm fronds' cut-out
        // test lost most of their leaflets on WebGPU
        const n = a.count, size = k === "color" ? 4 : a.itemSize, out = new Float32Array(n * size);
        for (let i = 0; i < n; i++) for (let c = 0; c < size; c++) out[i * size + c] = c === 0 ? a.getX(i) : c === 1 ? a.getY(i) : c === 2 ? a.getZ(i) : a.itemSize > 3 ? a.getW(i) : 1;
        g.setAttribute(k, new THREE.BufferAttribute(out, size));
    }
    const n = src.attributes.position.count;
    if (wind && !g.attributes.uv1) g.setAttribute("uv1", new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    if (src.index) g.setIndex(Array.from({ length: src.index.count }, (_, i) => src.index.getX(i)));
    else g.setIndex(Array.from({ length: n }, (_, i) => i));
    return g;
}
function merge(list) {
    if (list.length === 1) return list[0];
    const keys = Object.keys(list[0].attributes).filter(k => list.every(g => g.attributes[k]));
    const out = new THREE.BufferGeometry(), idx = [];
    let base = 0;
    for (const k of keys) {
        const size = list[0].attributes[k].itemSize, arr = new Float32Array(list.reduce((s, g) => s + g.attributes[k].count * size, 0));
        let o = 0; for (const g of list) { arr.set(g.attributes[k].array, o); o += g.attributes[k].array.length; }
        out.setAttribute(k, new THREE.BufferAttribute(arr, size));
    }
    for (const g of list) { for (let i = 0; i < g.index.count; i++) idx.push(g.index.getX(i) + base); base += g.attributes.position.count; }
    out.setIndex(idx);
    return out;
}
// the material a mesh of this kit draws with: one per name for the shared plant materials, one per kit otherwise
// (the flora set's veg.* and flora.* materials are shared by name: the same atlases in every file, so one material
// and one batch; a later file's own copies of those pictures are let go)
const SHARED_NAME = /^(veg|flora|trees)\./;
const MAPS = ["map", "normalMap", "roughnessMap", "metalnessMap", "aoMap", "emissiveMap"];
// Materials whose pictures are files of their own (assets/env/textures/<set>_color.webp and _normal.webp), not in the
// models: the trees of assets/env/trees/. set: the picture; leaf: cards, cut out; rough: a bark's roughness
const SETS = {
    "trees.Leaf": { set: "spray_trees", leaf: true }, "trees.North": { set: "spray_north", leaf: true }, "trees.Bark": { set: "bark_trees", rough: 0.9 },
    "veg.Leaf": { set: "spray_clusters", leaf: true }, "veg.LeafB": { set: "spray_biome", leaf: true }, "veg.BarkB": { set: "bark_biome", rough: 0.9 }, "veg.Bark": { set: "tree_bark", rough: 0.9 },
};
const wantSet = S => S.asked || (S.asked = Promise.all(["color", "normal"].map(k => wantAsset(`env.tex.${S.set}_${k}`))).then(async ([c, n]) => {
    if (c && S.leaf) try { knowCover(c.image, (await pix({ what: "cover", url: c.userData.url })).scales); } catch (e) { /* measured when it is first drawn */ }
    for (const t of [c, n]) if (t) { t.flipY = false; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.needsUpdate = true; }
    S.maps = c && { map: c, normalMap: n };
}));
// ---------- a tree in flower (src/data/scenery.js BLOOM) ----------
// Some of its leaves are blossom, in clumps: which, by where they are on the crown (p, a few per metre of it matter) and
// a number of their own (rank, 0 to 1). The blossom is the leaf's brightness in the flower's colour, so that it keeps the
// light and the shade of the leaf; the rest stay the green they are. (The far picture does the same: world/flora.js)
export const blossomAt = (p, rank, cover = BLOOM.cover) => step((0.5 - cover) * 1.2, sin(p.x.mul(1.7).add(p.z.mul(0.7))).add(sin(p.z.mul(1.5).sub(p.x.mul(0.8)).add(p.y.mul(0.9)).add(1.3))).add(sin(p.y.mul(2.1).add(p.x.mul(0.9)).add(4))).div(3).add(rank.sub(0.5).mul(0.8)));
export const brightness = c => c.x.mul(0.2126).add(c.y.mul(0.7152)).add(c.z.mul(0.0722));
// a leaf material's colour before the plant's own colour is multiplied in (three.js does that after): in a batch, where
// that colour is a flower's (red over 3), undone on the green leaves and the leaf's brightness alone on the blossom
const leafColour = Fn((_, builder) => {
    if (!builder.object || !builder.object.isBatchedMesh) return materialColor.rgb;
    const b = batchColor.rgb, c = materialColor.rgb, card = builder.geometry.attributes.aCard ? attribute("aCard", "vec4") : null;
    const flower = blossomAt(card ? card.xyz : positionGeometry, card ? fract(card.w) : float(0.5));
    return mix(c, mix(c.div(max(b, vec3(0.001))), vec3(brightness(c)), flower), step(3, b.x));
});
function dressed(m) {
    const S = SETS[m.name];
    if (!S || (m.map && (!S.maps || m.map === S.maps.map))) return m;   // (done already; or its own picture, where the set's file did not load)
    if (!S.maps) throw new Error(`no pictures for ${m.name}`);
    // some of the models carry the set's pictures too, with another colour between the leaves: whichever loaded first gave
    // all of them their look from afar. The set's file it is, always
    for (const k of MAPS) if (m[k]) { m[k].dispose(); if (m[k].image && m[k].image.close) m[k].image.close(); m[k] = null; }
    Object.assign(m, S.maps); m.color.set(1, 1, 1); m.metalness = 0; m.roughness = S.rough || 0.95; if (S.leaf) m.alphaTest = 0.5;
    return m;
}
function material(kit, m) {
    dressed(m);
    const name = m.name || "unnamed", key = SHARED_NAME.test(name) ? name : `${kit}|${name}`;
    if (SHARED.has(key) && SHARED.get(key) !== m && SHARED_NAME.test(name)) {
        const keep = SHARED.get(key);
        for (const k of MAPS) { const t = m[k]; if (t && t !== keep[k] && !MAPS.some(q => keep[q] === t)) { t.dispose(); if (t.image && t.image.close) t.image.close(); } }
    }
    if (!SHARED.has(key)) {
        if (SHARED_NAME.test(name)) {
            // foliage cards: cut out, both sides; the bark and coconuts are closed meshes. The tint (COLOR_0) is
            // multiplied in, and each plant's colour on top (BatchedMesh colours)
            m.vertexColors = true;
            if (m.alphaTest > 0 || m.transparent) {
                m.transparent = false; m.alphaTest = 0.5; m.side = THREE.DoubleSide; if (m.map) { m.map.anisotropy = 8; m.opacityNode = keepCover(m.map, m.opacity);
                    // (the colour without the picture's alpha: three.js multiplies the two, and with the alpha in both the leaves went at 0.7, not 0.5)
                    m.colorNode = vec4(leafColour(), 1); }
                // matte, never metal: at roughness 0.7 (the maps') the cards facing away from the camera mirrored the
                // bright sky at a glancing angle, white specks all over the near crowns
                m.roughnessMap = null; m.metalnessMap = null; m.roughness = 0.95; m.metalness = 0;
                // the flora set's bushes and saplings: each card's normal leaning halfway to the sky, so a bush is lit
                // as one mass (and the side away from the sun isn't black: leaves let light through)
                m.emissiveNode = leafGlow(0.55);
                // (?surfaces=old: without it) the sun on the far side of a leaf comes through it
                if (LOOK_NEW && /^(veg\.(Leaf|LeafB|Frond)|trees\.\w+)$/.test(name)) m.emissiveNode = m.emissiveNode.add(throughLeaf(normalWorldGeometry.mul(faceDirection), LEAF_THROUGH).mul(diffuseColor.rgb));
                if (/^flora\./.test(name)) { m.normalMap = null; m.normalNode = normalize(mix(normalViewGeometry.mul(faceDirection), cameraViewMatrix.mul(vec4(0, 1, 0, 0)).xyz, 0.55)); }
            }
            else m.side = THREE.FrontSide;
            // (and all of a plant is in the shadow of the hills when its ground is)
            { const k = inLandLight(m); if (LOOK_NEW && m.emissiveNode) m.emissiveNode = m.emissiveNode.mul(k); }
            // the flora set's bushes and saplings (leaves, twigs and bark) sway in the wind by their second UV set
            if (/^flora\./.test(name)) { m.positionNode = plantSway(); m.userData.wind = true; }
        } else if (/^K_/.test(name)) {
            m.userData.lamp = m.emissiveIntensity || 1;
        } else { m.side = m.side === THREE.DoubleSide && !/sailing_yacht|windsock/.test(kit) ? THREE.FrontSide : m.side; inLandLight(m); worn(m, kit); }
        barked(m);
        m.userData.key = key;
        SHARED.set(key, m);
    }
    return SHARED.get(key);
}
const _m = new THREE.Matrix4(), _inv = new THREE.Matrix4();
// take a loaded glTF apart (moving: names of the nodes that move on their own)
export function kitFrom(name, gltf, moving = []) {
    const root = gltf.scene;
    root.updateMatrixWorld(true);
    const top = root.children.length === 1 ? root.children[0] : root;
    const kit = { name, extras: Object.assign({}, top.userData), lods: [new Map(), new Map()], parts: {}, anchors: {}, mats: new Map(), tris: [0, 0] };
    const lod = { 0: new Map(), 1: new Map() }, parts = {};
    const add = (bucket, key, geo) => { if (!bucket.has(key)) bucket.set(key, []); bucket.get(key).push(geo); };
    _inv.copy(top.matrixWorld).invert();
    top.traverse(o => {
        if (o === top) return;
        // which level this node is in (the root's direct LOD children), and whether it is (in) a moving part
        let L = 0, part = null;
        for (let p = o; p && p !== top; p = p.parent) {
            if (/_LOD1$/.test(p.name)) L = 1;
            if (moving.includes(p.name)) part = p;
        }
        if (!o.isMesh) {
            if (!o.children.length && !/_LOD\d$/.test(o.name) && L === 0) kit.anchors[o.name] = _m.multiplyMatrices(_inv, o.matrixWorld).clone();
            return;
        }
        const mat = material(name, o.material), key = mat.userData.key;
        kit.mats.set(key, mat);
        const g = plain(o.geometry, !!mat.userData.wind);
        if (part) {
            // in the part's own frame
            const pi = new THREE.Matrix4().copy(part.matrixWorld).invert();
            g.applyMatrix4(_m.multiplyMatrices(pi, o.matrixWorld));
            if (!parts[part.name]) parts[part.name] = { geos: new Map(), matrix: _m.multiplyMatrices(_inv, part.matrixWorld).clone() };
            add(parts[part.name].geos, key, g);
            return;
        }
        g.applyMatrix4(_m.multiplyMatrices(_inv, o.matrixWorld));
        add(lod[L], key, g);
        kit.tris[L] += g.index.count / 3;
    });
    // (a trunk with its bark in metres, and the near one its roots and lumps, where the tier shows them)
    for (const L of [0, 1]) for (const [k, list] of lod[L]) { const g = merge(list), b = barkGeometry(name, k, g, L === 0); kit.tris[L] += (b.index.count - g.index.count) / 3; kit.lods[L].set(k, /Frond/.test(k) ? frondSway(b) : b); }
    for (const [n, p] of Object.entries(parts)) { const geos = new Map(); for (const [k, list] of p.geos) geos.set(k, merge(list)); kit.parts[n] = { geos, matrix: p.matrix }; }
    // (a crown whose leaves go one by one with distance needs no other for there: render/leaves.js)
    if (LEAF.on && kit.lods[1].size) for (const [k, g] of kit.lods[0]) { const m = kit.mats.get(k); if (/^(veg|trees)\./.test(k) && m.alphaTest > 0 && !/Frond/.test(k)) { cards(g, name); thins(m); } }
    // (all else of a tree sways by the same field as its thinned leaves: trunk, limbs, fronds, coconuts)
    for (const m of kit.mats.values()) if (/^(veg|trees)\./.test(m.name)) sways(m);
    // a model with no LOD1 draws its LOD0 at every distance
    if (!kit.lods[1].size) kit.lods[1] = null;
    for (const m of kit.lods) if (m) for (const g of m.values()) { g.computeBoundingBox(); g.computeBoundingSphere(); }
    for (const p of Object.values(kit.parts)) for (const g of p.geos.values()) { g.computeBoundingBox(); g.computeBoundingSphere(); }
    return kit;
}
// the kit for model name once it has loaded (null until then, or if it failed); wantKit starts it loading
export const kit = name => KITS.get(name) || null;
const asked = new Map();
export function wantKit(name, moving = []) {
    if (!asked.has(name)) asked.set(name, wantAsset("env." + name).then(async g => {
        if (!g) return null;
        const sets = new Set(); if (g.scene) g.scene.traverse(o => { if (o.isMesh && SETS[o.material.name]) sets.add(SETS[o.material.name]); });
        await Promise.all([...sets].map(wantSet));
        try { const k = kitFrom(name, g, moving); KITS.set(name, k); return k; } catch (e) { console.warn(`scenery: ${name} couldn't be used: ${e.message}`); return null; }
    }));
    return asked.get(name);
}
// geometries batched together must carry the same attributes: those missing one get it, zeros (uv) or white (color)
// (aCard: a crown that never thins out)
export function conform(list) {
    const keys = new Set(list.flatMap(g => Object.keys(g.attributes)));
    for (const g of list) for (const k of keys) {
        if (g.attributes[k]) continue;
        const size = list.find(o => o.attributes[k]).attributes[k].itemSize, a = new Float32Array(g.attributes.position.count * size);
        if (k === "color") a.fill(1); else if (k === "aCard") for (let i = 3; i < a.length; i += 4) a[i] = 64;
        g.setAttribute(k, new THREE.BufferAttribute(a, size));
    }
    return list;
}
