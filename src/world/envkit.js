import * as THREE from "three";
import { cameraPosition, cameraViewMatrix, dFdx, dFdy, diffuseColor, dot, faceDirection, float, log2, max, min, mix, normalViewGeometry, normalize, positionWorld, texture, uv, vec2, vec4 } from "three/tsl";
import { wantAsset } from "../assets.js";
import { translucency } from "../render/sky.js";

// The sun through a leaf or blade (render/sky.js translucency): what a material adds to its emissive where the camera
// looks towards the sun through it, in the leaf's own colour. thin: how much light it lets through (0 to 1)
export const leafGlow = thin => translucency(normalize(positionWorld.sub(cameraPosition)), float(thin)).mul(diffuseColor.rgb);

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
function plain(src) {
    const g = new THREE.BufferGeometry();
    for (const [k, a] of Object.entries(src.attributes)) {
        if (!["position", "normal", "uv", "color"].includes(k)) continue;
        // colours as RGBA (alpha 1 where the file has none): batched with three components, the palm fronds' cut-out
        // test lost most of their leaflets on WebGPU
        const n = a.count, size = k === "color" ? 4 : a.itemSize, out = new Float32Array(n * size);
        for (let i = 0; i < n; i++) for (let c = 0; c < size; c++) out[i * size + c] = c === 0 ? a.getX(i) : c === 1 ? a.getY(i) : c === 2 ? a.getZ(i) : a.itemSize > 3 ? a.getW(i) : 1;
        g.setAttribute(k, new THREE.BufferAttribute(out, size));
    }
    const n = src.attributes.position.count;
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
const SHARED_NAME = /^(veg|flora)\./;
const MAPS = ["map", "normalMap", "roughnessMap", "metalnessMap", "aoMap", "emissiveMap"];
function material(kit, m) {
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
                m.transparent = false; m.alphaTest = 0.5; m.side = THREE.DoubleSide; if (m.map) m.opacityNode = keepCover(m.map, m.opacity);
                // matte, never metal: at roughness 0.7 (the maps') the cards facing away from the camera mirrored the
                // bright sky at a glancing angle, white specks all over the near crowns
                m.roughnessMap = null; m.metalnessMap = null; m.roughness = 0.95; m.metalness = 0;
                // the flora set's bushes and saplings: each card's normal leaning halfway to the sky, so a bush is lit
                // as one mass (and the side away from the sun isn't black: leaves let light through)
                m.emissiveNode = leafGlow(0.55);
                if (/^flora\./.test(name)) { m.normalMap = null; m.normalNode = normalize(mix(normalViewGeometry.mul(faceDirection), cameraViewMatrix.mul(vec4(0, 1, 0, 0)).xyz, 0.55)); }
            }
            else m.side = THREE.FrontSide;
        } else if (/^K_/.test(name)) {
            m.userData.lamp = m.emissiveIntensity || 1;
        } else m.side = m.side === THREE.DoubleSide && !/sailing_yacht|windsock/.test(kit) ? THREE.FrontSide : m.side;
        m.userData.key = key;
        SHARED.set(key, m);
    }
    return SHARED.get(key);
}
// a cut-out's alpha, kept as thick far away as near. The mipmaps average the alpha of the leaflets with the gaps
// between them, so a few levels down none of a frond passes the 0.5 test any more and the palms go bare: the alpha is
// scaled up by a quarter for every level down (Ben Golus's "anti-aliased alpha test"). The renderer copies this node
// onto the node material it makes from the plain one, on WebGPU and WebGL2 alike.
export function keepCover(map, opacity = 1, mapNode = null) {
    const W = (map.image && (map.image.width || map.image.videoWidth)) || 1024, H = (map.image && map.image.height) || W;
    const t = mapNode || texture(map), p = uv(map.channel || 0).mul(vec2(W, H));
    const dx = dFdx(p), dy = dFdy(p), level = max(float(0), log2(max(dot(dx, dx), dot(dy, dy))).mul(0.5));
    return min(float(1), t.a.mul(opacity).mul(level.mul(0.25).add(1)));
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
        const g = plain(o.geometry);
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
    for (const L of [0, 1]) for (const [k, list] of lod[L]) kit.lods[L].set(k, merge(list));
    for (const [n, p] of Object.entries(parts)) { const geos = new Map(); for (const [k, list] of p.geos) geos.set(k, merge(list)); kit.parts[n] = { geos, matrix: p.matrix }; }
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
    if (!asked.has(name)) asked.set(name, wantAsset("env." + name).then(g => {
        if (!g) return null;
        try { const k = kitFrom(name, g, moving); KITS.set(name, k); return k; } catch (e) { console.warn(`scenery: ${name} couldn't be used: ${e.message}`); return null; }
    }));
    return asked.get(name);
}
// geometries batched together must carry the same attributes: those missing one get it, zeros (uv) or white (color)
export function conform(list) {
    const keys = new Set(list.flatMap(g => Object.keys(g.attributes)));
    for (const g of list) for (const k of keys) {
        if (g.attributes[k]) continue;
        const size = list.find(o => o.attributes[k]).attributes[k].itemSize, a = new Float32Array(g.attributes.position.count * size);
        if (k === "color") a.fill(1);
        g.setAttribute(k, new THREE.BufferAttribute(a, size));
    }
    return list;
}
