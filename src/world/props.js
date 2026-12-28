import * as THREE from "three";
import { KINDS as FLORA_KINDS } from "../data/biomes.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { SUN, scene } from "../render/graphics.js";
import { SHADOWS } from "../render/sky.js";
import { attribute, float, int, normalMap, texture, uv, vec3, vec4 } from "three/tsl";
import { MODELS, TIERS } from "../data/scenery.js";
import { conform, kit } from "./envkit.js";
import { inLandLight } from "../render/landlight.js";
import { atHome } from "./origin.js";
import { tier, tierOf } from "../render/tier.js";

// ---------- props: the Blender buildings, rocks, boats and landmarks, batched ----------
// Everything else the islands are dressed with (world/scenery.js places it) is a prop: one copy of a model (a kit,
// world/envkit.js) at a place. Each material of each model is one BatchedMesh for all its copies in the world, so
// twenty houses of one kind are one draw. A copy is in its batches only while it is within the tier's far distance;
// within lod0 it shows its full model, beyond it the decimated one (LOD1). Which is worked out again whenever the
// camera has moved 8 m, island by island (an island whose nearest edge is far beyond is skipped). A copy that moves
// (a boat) or has a part that moves (the windsock's sock) is updated every frame while it is drawn.
// The islands' copies are in the home frame: away from it (world/origin.js) they are not drawn. The generated world's
// settlements (world/fields.js) own copies placed with them: owner.place is the matrix that puts the owner's own
// frame in the current one, and placeOwner() moves them all when it changes. The batches are drawn in every frame.
export const PR = { batches: new Map(), owners: new Map(), at: new THREE.Vector3(1e9, 0, 0), tier: "", dirty: true, moving: new Set(), lamps: new Set(), stats: { live: 0, items: 0 } };
// a batch per kit material, made when the kit is first drawn, holding every level's and every part's geometry; on
// tiers with an atlas (Balanced), the models' baked materials share a few batches instead (below)
function batchesFor(K) {
    if (K.batches) return K.batches;
    const by = new Map();
    const add = (mk, g, tag) => { if (!by.has(mk)) by.set(mk, []); by.get(mk).push([tag, g]); };
    K.lods.forEach((lod, L) => lod && lod.forEach((g, mk) => add(mk, g, "L" + L)));
    for (const [pn, p] of Object.entries(K.parts)) p.geos.forEach((g, mk) => add(mk, g, "P" + pn));
    K.batches = [];
    const castOf = mat => !mat.userData.lamp && !/rock/.test(K.extras.kind || "") || /cliff/.test(K.extras.kind || "");
    for (const [mk, list] of by) {
        const mat = K.mats.get(mk), layer = atlasLayer(K, mat);
        if (layer >= 0) {
            // into the shared batch for its side and shadow, with the atlas layer in every vertex
            const bm = sharedBatch(mat.side, castOf(mat)), geo = {};
            for (const [tag, g] of list) geo[tag] = sharedAdd(bm, g, layer);
            K.batches.push({ bm, geo, mk });
            continue;
        }
        conform(list.map(([, g]) => g));
        const v = list.reduce((s, [, g]) => s + g.attributes.position.count, 0), ix = list.reduce((s, [, g]) => s + g.index.count, 0);
        const bm = new THREE.BatchedMesh(16, v, ix, mat);
        cullable(bm, list.map(([, g]) => g));
        // lamps and lenses neither cast nor take shadows; the rest only while a copy is near enough for its shadow to
        // fall in the shadow box (propsFrame)
        bm.userData.cast = castOf(mat);
        bm.castShadow = bm.userData.cast;
        bm.receiveShadow = !mat.userData.lamp;
        bm.name = `props ${mk}`; bm.userData.live = 0;
        const geo = {};
        for (const [tag, g] of list) geo[tag] = bm.addGeometry(g);
        if (mat.userData.lamp) PR.lamps.add(mat);
        bm.userData.stream = true;
        scene.add(bm);
        K.batches.push({ bm, geo, mk });
        PR.batches.set(`${K.name}|${mk}`, bm);
    }
    return K.batches;
}
// no per-copy culling (three.js would walk every copy in every pass), but the batch as a whole is culled by a sphere
// round the copies it draws (propsFrame), in the view and in the shadow pass; r: how far its models reach
function cullable(bm, geos) {
    bm.sortObjects = false; bm.perObjectFrustumCulled = false; bm.frustumCulled = true;
    bm.boundingSphere = bm.boundingSphere || new THREE.Sphere(new THREE.Vector3(), 0);
    let r = bm.userData.r || 0;
    for (const g of geos) { if (!g.boundingSphere) g.computeBoundingSphere(); r = Math.max(r, g.boundingSphere.center.length() + g.boundingSphere.radius); }
    bm.userData.r = r;
}

// ---------- the atlas (Balanced) ----------
// Every model's baked material is the same kind of thing: a colour map, a normal map and an occlusion-roughness-metal
// map (assets/env/README.md). On a tier with an atlas size, each model's three maps are drawn into one layer of two
// texture arrays at that size (colour with the metalness in alpha; the normal's x and y, roughness and occlusion), and
// all the models share a batch per side (one- or two-sided) and shadow setting: four draws for every building, boat
// and rock in sight instead of one per model (about thirty), and a fraction of the texture memory. The models' own
// textures are never sent to the GPU. High keeps a batch per model with its full-size maps.
const PROP_MODELS = Object.entries(MODELS).filter(([k]) => k !== "vegetation" && k !== "biome").flatMap(([, v]) => v);
const FLORA_MODELS = new Set(FLORA_KINDS.map(k => k.model));
const AT = { size: 0, cap: 0, layers: new Map(), a: null, b: null, ctx: null, mats: new Map(), shared: new Map() };
function atlasLayer(K, mat) {
    const T = tierOf(TIERS, "scenery"), S = T.props.atlas || 0;
    if (!S || mat.userData.lamp || mat.transparent || mat.alphaTest > 0 || /^veg\./.test(mat.userData.key || "")) return -1;
    if (!mat.map || !mat.normalMap || !mat.roughnessMap || !mat.map.image || !mat.normalMap.image || !mat.roughnessMap.image) return -1;
    const key = mat.userData.key;
    if (AT.layers.has(key)) return AT.layers.get(key);
    if (!AT.a) {
        AT.size = S; AT.cap = PROP_MODELS.length + 4;
        const arr = srgb => {
            const t = new THREE.DataArrayTexture(new Uint8Array(S * S * 4 * AT.cap), S, S, AT.cap);
            t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.wrapS = t.wrapT = THREE.RepeatWrapping;
            t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4;
            t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
            return t;
        };
        AT.a = arr(true); AT.b = arr(false);
        const c = document.createElement("canvas"); c.width = c.height = S;
        AT.ctx = c.getContext("2d", { willReadFrequently: true });
    }
    if (AT.layers.size >= AT.cap || AT.size !== S) return -1;
    const L = AT.layers.size, S2 = AT.size, g = AT.ctx, px = img => { g.clearRect(0, 0, S2, S2); g.drawImage(img, 0, 0, S2, S2); return g.getImageData(0, 0, S2, S2).data; };
    const col = px(mat.map.image), orm = px(mat.roughnessMap.image), nrm = px(mat.normalMap.image), A = AT.a.image.data, B = AT.b.image.data, o = L * S2 * S2 * 4;
    for (let p = 0; p < S2 * S2 * 4; p += 4) {
        A[o + p] = col[p]; A[o + p + 1] = col[p + 1]; A[o + p + 2] = col[p + 2]; A[o + p + 3] = orm[p + 2];
        B[o + p] = nrm[p]; B[o + p + 1] = nrm[p + 1]; B[o + p + 2] = orm[p + 1]; B[o + p + 3] = orm[p];
    }
    for (const t of [AT.a, AT.b]) { t.addLayerUpdate(L); t.needsUpdate = true; }
    // the model's own maps are not needed any more (they were never drawn), unless the streamed plants draw the model
    // with them too (their boulders: world/biomeflora.js), which would then upload a closed picture
    const others = [...K.mats.values()].filter(m => m !== mat);
    if (!FLORA_MODELS.has(key.split("|")[0])) for (const t of new Set([mat.map, mat.normalMap, mat.roughnessMap, mat.metalnessMap, mat.aoMap])) {
        if (!t || others.some(m => [m.map, m.normalMap, m.roughnessMap, m.metalnessMap, m.aoMap].includes(t))) continue;
        t.dispose(); if (t.image && t.image.close) t.image.close();
    }
    AT.layers.set(key, L);
    return L;
}
// the atlas material for one side
function atlasMaterial(side) {
    if (AT.mats.has(side)) return AT.mats.get(side);
    const layer = attribute("layer", "float"), at = uv();
    const a = texture(AT.a, at).depth(int(layer.add(0.5))), b = texture(AT.b, at).depth(int(layer.add(0.5)));
    const m = new THREE.MeshStandardNodeMaterial({ side });
    m.colorNode = vec4(a.rgb, 1);
    m.metalnessNode = a.a;
    m.roughnessNode = b.b;
    m.aoNode = b.a;
    // the normal's x and y, z rebuilt, in tangent space (bent with the screen-space derivatives: no tangents needed)
    const nxy = b.rg.mul(2).sub(1), nz = float(1).sub(nxy.dot(nxy)).max(0).sqrt();
    m.normalNode = normalMap(vec3(nxy, nz).mul(0.5).add(0.5));
    m.name = `props atlas ${side}`;
    inLandLight(m);   // (in the hills' shadow with the ground it stands on)
    AT.mats.set(side, m);
    return m;
}
// the shared batch for a side and shadow setting, made on first use, grown as models arrive
function sharedBatch(side, cast) {
    const key = `${side}|${cast}`;
    if (AT.shared.has(key)) return AT.shared.get(key);
    const bm = new THREE.BatchedMesh(64, 65536, 196608, atlasMaterial(side));
    bm.userData.maxV = 65536; bm.userData.maxI = 196608;
    cullable(bm, []);
    bm.userData.cast = cast; bm.castShadow = cast; bm.receiveShadow = true;
    bm.name = `props atlas ${key}`; bm.userData.live = 0; bm.userData.v = 0; bm.userData.i = 0; bm.userData.stream = true;
    scene.add(bm);
    AT.shared.set(key, bm);
    PR.batches.set(`atlas|${key}`, bm);
    return bm;
}
function sharedAdd(bm, src, layer) {
    const n = src.attributes.position.count, g = new THREE.BufferGeometry();
    g.setAttribute("position", src.attributes.position);
    g.setAttribute("normal", src.attributes.normal || new THREE.BufferAttribute(new Float32Array(n * 3).fill(0), 3));
    g.setAttribute("uv", src.attributes.uv || new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    g.setAttribute("layer", new THREE.BufferAttribute(new Float32Array(n).fill(layer), 1));
    g.setIndex(src.index);
    // the batch's room for geometry (BatchedMesh's own: it grows, never shrinks)
    const v = bm.userData.v + n, i = bm.userData.i + src.index.count, U = bm.userData;
    if (v > U.maxV || i > U.maxI) { U.maxV = Math.max(v, U.maxV * 2); U.maxI = Math.max(i, U.maxI * 2); bm.setGeometrySize(U.maxV, U.maxI); }
    U.v = v; U.i = i;
    cullable(bm, [src]);
    return bm.addGeometry(g);
}
// Copies that never move against their parent, merged: one mesh per material for every copy given (copies: [{ model,
// m: its matrix in the parent's frame, skip: as addProp's }]), from level L of each model (its LOD1 if L is 1 and it
// has one). On tiers with an atlas every baked material is the atlas's, so a whole village is one or two draws on any
// backend (a BatchedMesh is a draw per copy where the browser can't multi-draw, as WebGPU can't). Lamps keep their own
// material, and only at level 0; only level 0 casts shadows (the batched props cast them only near, too). The meshes'
// geometry is their own: dispose it with them.
export function mergedProps(copies, L) {
    const by = new Map();
    for (const c of copies) {
        const K = kit(c.model);
        if (!K) continue;
        const lod = (L && K.lods[L]) || K.lods[0];
        for (const [mk, src] of lod) {
            if (c.skip && c.skip.some(n => mk.endsWith("|" + n))) continue;
            // (lamps only with the full models: each is a draw of its own)
            if (L && K.mats.get(mk).userData.lamp) continue;
            const mat = K.mats.get(mk), layer = atlasLayer(K, mat), use = layer >= 0 ? atlasMaterial(mat.side) : mat;
            const n = src.attributes.position.count, g = new THREE.BufferGeometry();
            g.setAttribute("position", src.attributes.position.clone());
            g.setAttribute("normal", src.attributes.normal ? src.attributes.normal.clone() : new THREE.BufferAttribute(new Float32Array(n * 3), 3));
            g.setAttribute("uv", src.attributes.uv ? src.attributes.uv.clone() : new THREE.BufferAttribute(new Float32Array(n * 2), 2));
            if (layer >= 0) g.setAttribute("layer", new THREE.BufferAttribute(new Float32Array(n).fill(layer), 1));
            g.setIndex(src.index ? src.index.clone() : [...Array(n).keys()]);
            if (!src.attributes.normal) g.computeVertexNormals();
            g.applyMatrix4(c.m);
            if (!by.has(use)) by.set(use, { geos: [], lamp: !!mat.userData.lamp, cast: !L && !mat.userData.lamp });
            by.get(use).geos.push(g);
            if (mat.userData.lamp) PR.lamps.add(mat);
        }
    }
    const out = [];
    for (const [mat, e] of by) {
        const geo = mergeGeometries(e.geos);
        e.geos.forEach(g => g.dispose());
        if (!geo) continue;
        geo.computeBoundingSphere();
        const m = new THREE.Mesh(geo, mat);
        m.castShadow = e.cast; m.receiveShadow = !e.lamp; m.name = `merged props ${mat.name || ""}`;
        out.push(m);
    }
    return out;
}
export const propsAtlas = () => ({ size: AT.size, layers: AT.layers.size, batches: AT.shared.size });
// add a copy of model at matrix m (world) for owner (an island); cat: "rock" or "prop" (which tier distances);
// parts: { name: Matrix4 } for the parts that move (world matrices, kept up to date by whoever moves them)
// skip: names of materials not to draw (those something else draws: the PAPI's and the edge lights' lenses)
// An owner with a place (a generated settlement): m is in the owner's own frame, and placed with it
export function addProp(owner, model, m, cat = "prop", parts = null, skip = null) {
    const lm = owner.place ? m.clone() : null;
    if (lm) m = new THREE.Matrix4().multiplyMatrices(owner.place, lm);
    const p = new THREE.Vector3().setFromMatrixPosition(m);
    const item = { model, m: m.clone(), lm, p, cat, lod: -1, ids: null, parts, owner, skip };
    if (!PR.owners.has(owner)) PR.owners.set(owner, { items: [], x: owner.x, z: owner.z, R: (owner.R || 500) * 1.5, live: 0, gen: !!owner.place });
    PR.owners.get(owner).items.push(item);
    PR.stats.items++;
    PR.dirty = true;
    if (parts) PR.moving.add(item);
    return item;
}
// a copy that moves: its new world matrix
export function moveProp(item, m) {
    item.m.copy(m); item.p.setFromMatrixPosition(m);
    if (item.ids) for (const [bm, id] of item.ids) bm.setMatrixAt(id, item.m);
}
// an owner with a place has moved (a new frame): its copies go with it
export function placeOwner(owner) {
    const O = PR.owners.get(owner);
    if (!O) return;
    O.x = owner.x; O.z = owner.z;
    for (const it of O.items) if (it.lm) moveProp(it, _m.multiplyMatrices(owner.place, it.lm));
    PR.dirty = true;
}
export function dropProps(owner) {
    const O = PR.owners.get(owner);
    if (!O) return;
    for (const it of O.items) { show(it, -1); PR.moving.delete(it); }
    PR.stats.items -= O.items.length;
    PR.owners.delete(owner);
}
const _m = new THREE.Matrix4();
// show copy it at level L (0, 1) or not at all (-1)
function show(it, L) {
    if (it.lod === L) return;
    const K = kit(it.model);
    if (!K) { it.lod = -1; return; }
    const B = batchesFor(K);
    if (L === -1) {
        if (it.ids) for (const [bm, id] of it.ids) { bm.deleteInstance(id); bm.userData.live--; }
        if (it.ids) PR.stats.live--;
        it.ids = null; it.lod = -1;
        return;
    }
    // a model without a LOD1 shows its LOD0 everywhere
    const tag = K.lods[L] ? "L" + L : "L0";
    if (!it.ids) {
        it.ids = [];
        for (const b of B) {
            if (it.skip && it.skip.some(n => b.mk.endsWith("|" + n))) continue;
            for (const t of Object.keys(b.geo)) {
                if (t[0] !== "L" && t[0] !== "P") continue;
                // one instance for the body (its level switched below) and one for each moving part
                if (t[0] === "L" && t !== "L0") continue;
                const bm = b.bm;
                if (bm.userData.live >= bm.maxInstanceCount) bm.setInstanceCount(bm.maxInstanceCount * 2);
                const id = bm.addInstance(b.geo[t]);
                bm.userData.live++;
                bm.setMatrixAt(id, t[0] === "P" && it.parts ? it.parts[t.slice(1)] || it.m : it.m);
                it.ids.push([bm, id, t, b]);
            }
        }
        PR.stats.live++;
    }
    for (const [bm, id, t, b] of it.ids) {
        if (t[0] === "P") { bm.setVisibleAt(id, L === 0 || !K.lods[1]); continue; }
        const g = b.geo[tag];
        if (g === undefined) bm.setVisibleAt(id, false);
        else { bm.setGeometryIdAt(id, g); bm.setVisibleAt(id, true); }
    }
    it.lod = L;
}
// once a frame
export function propsFrame(cam) {
    const tierKey = tier(), T = tierOf(TIERS, "scenery");
    // the moving ones every frame, those near enough to see it (a batch's matrices are sent whole when one changes)
    const near2 = T.props.animate * T.props.animate;
    for (const it of PR.moving) if (it.ids && it.parts && it.p.distanceToSquared(cam) < near2) for (const [bm, id, t] of it.ids) if (t[0] === "P") bm.setMatrixAt(id, it.parts[t.slice(1)] || it.m);
    // lamps glow at night and dimly by day
    const k = SUN.y > 0.1 ? 0.15 : SUN.y > -0.05 ? 0.15 + (0.1 - SUN.y) / 0.15 * 0.85 : 1;
    for (const m of PR.lamps) m.emissiveIntensity = m.userData.lamp * k;
    const home = atHome();
    if (!PR.dirty && PR.tier === tierKey && PR.home === home && PR.at.distanceToSquared(cam) < 64) return;
    PR.dirty = false; PR.at.copy(cam); PR.tier = tierKey; PR.home = home;
    for (const O of PR.owners.values()) {
        // the islands' copies, away from the home frame: none
        if (!home && !O.gen) { if (O.live) { for (const it of O.items) show(it, -1); O.live = 0; } continue; }
        const far = Math.max(T.props.far, T.rocks.far), dO = Math.hypot(O.x - cam.x, O.z - cam.z) - O.R;
        if (dO > far && !O.live) continue;
        let live = 0;
        for (const it of O.items) {
            const D = it.cat === "rock" ? T.rocks : T.props, d = it.p.distanceTo(cam);
            show(it, d > D.far ? -1 : d < D.lod0 ? 0 : 1);
            if (it.lod >= 0) live++;
        }
        O.live = live;
    }
    // each batch's bounds round the copies it draws, and whether any of them is near enough to cast a shadow
    const B = new Map();
    for (const O of PR.owners.values()) {
        if (!O.live) continue;
        for (const it of O.items) {
            if (!it.ids) continue;
            const d2 = it.p.distanceToSquared(cam), s = it.m.getMaxScaleOnAxis();
            for (const [bm] of it.ids) {
                let b = B.get(bm);
                if (!b) B.set(bm, b = { box: new THREE.Box3(), near: Infinity, s: 1 });
                b.box.expandByPoint(it.p); b.near = Math.min(b.near, d2); b.s = Math.max(b.s, s);
            }
        }
    }
    for (const bm of PR.batches.values()) {
        bm.visible = bm.userData.live > 0;
        const b = B.get(bm);
        if (!b) continue;
        b.box.getBoundingSphere(bm.boundingSphere);
        // boats bob and roll a little: a metre spare
        bm.boundingSphere.radius += bm.userData.r * b.s + 1;
        bm.castShadow = bm.userData.cast && bm.userData.r * b.s > SHADOW_SIZE && b.near < shadowNear() ** 2;
    }
}
// copies further than this (m) from the camera cast no shadow: where the shadows end, so that none appears as the aircraft
// comes near; on Low the one shadow box is 110 m across, and a low sun throws a tower's shadow a hundred metres
// (nor do the smallest things, the runway's lamps: a hundred draws in each cascade for a shadow the size of a hand)
const SHADOW_SIZE = 0.6;
const shadowNear = () => SHADOWS.csm ? SHADOWS.far : 220;
// a kit just arrived: its copies can be drawn now
export const propsKitArrived = () => { PR.dirty = true; };
export function propsDraws() { let n = 0; for (const bm of PR.batches.values()) if (bm.visible) n++; return n; }
