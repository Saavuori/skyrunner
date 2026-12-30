import * as THREE from "three";
import { attribute, clamp, cross, dFdx, dFdy, dot, float, floor, fract, int, inverseSqrt, ivec2, max, mix, normalize, positionView, select, smoothstep, texture, textureLoad, uv, varying, vec2, vec3, vec4, cameraViewMatrix, length, cameraPosition, modelWorldMatrix, uniform, min } from "three/tsl";
import { listedAsset, wantAsset } from "../assets.js";
import { withHosts } from "../meet.js";
import { camera, renderer } from "../render/graphics.js";
import { st } from "../flight/physics.js";
import { makeEncounters } from "./encounters.js";
import { ENCOUNTERS } from "../data/encounters.js";
import { active } from "../run.js";
import { woodsAt } from "../world/epic.js";
import { HERD_DUST, LIZARD, SEA_LIFE, SEEN, SPECIES, TIERS, TINTS } from "../data/creatures.js";
import { dust } from "../render/dust.js";
import { seaRing } from "../render/sea.js";
import { lightAt, tallHaze } from "../world/epicland.js";
import { clock } from "../world/daytime.js";
import { ANIMALS } from "../data/solids.js";
import { makeHerds } from "./herds.js";
import { voicesFrame, hushVoices } from "./voices.js";
import { deepMaterial, deepSkin, wetSkin } from "./wetskin.js";
import { tierOf } from "../render/tier.js";
import { movers } from "../render/shadowkeep.js";

// ---------- the great animals, drawn ----------
// docs/ARCHITECTURE.md ("The great animals"). src/life/herds.js says where every animal of an authored island is and what
// it is doing; this puts them on the screen. One material a species, every animal of it at one level of detail one
// instanced draw: the vertex shader reads the pose from the species' bone texture (assets/creatures/<id>_bones.bin: a
// turn and a move for every bone in every frame), two clips mixed while one turns into the other. The nearest few are the
// full model, posed from the same texture by its four bones a vertex, so nothing moves when one takes the other's place.
// Nothing is fetched until an island with herds is near (TIERS.wake), and the full models only as an animal comes close.
export const LIFE = { on: true, drawn: 0, draws: 0, triangles: 0, loaded: new Set() };
const tier = () => tierOf(TIERS, "creatures");

// ---------- what a species is made of ----------
// a picture ready to use: decoded by the browser in the background (handing the GPU a picture not yet decoded holds the
// frame up for a tenth of a second or more on a phone), at the tier's size (TIERS pictures),
// and sent to the GPU in a frame of its own
const pictures = new Map(); let turnOf = Promise.resolve();
function picture(x) {
    if (!pictures.has(x)) pictures.set(x, turnOf = turnOf.then(async () => {
        const im = x.image, w = tier().pictures;
        try { x.image = await createImageBitmap(im, { resizeWidth: Math.round(im.width * w), resizeHeight: Math.round(im.height * w), resizeQuality: "high", premultiplyAlpha: "none", colorSpaceConversion: "none" }); } catch (e) { /* the picture as it came */ }
        x.flipY = false; x.wrapS = x.wrapT = THREE.RepeatWrapping; x.anisotropy = 4; x.needsUpdate = true;
        // (one that will not go up now goes up with its first draw, and those after it still have their turn)
        try { renderer.initTexture(x); } catch (e) { console.warn("a creature's picture was not sent ahead:", e); }
        await new Promise(ok => setTimeout(ok, 60));
    }));
    return pictures.get(x);
}
const kits = new Map();
async function kitOf(c, mats) {
    if (kits.has(c.id)) return kits.get(c.id);
    const p = (async () => {
        const t = mats[c.material], names = ["color", "normal", "orm"].map(k => "creature.tex." + t[k].replace(/\.[a-z0-9]+$/, ""));
        const [herd, bin, ...tex] = await Promise.all([wantAsset(`creature.${c.id}.herd`), wantAsset(`creature.${c.id}.bones`), ...names.map(n => wantAsset(n))]);
        if (!herd || !bin || !tex[0]) return null;
        for (const x of tex) if (x) await picture(x);
        const b = c.bone_texture, bones = new THREE.DataTexture(new Float32Array(bin), b.width, b.height, THREE.RGBAFormat, THREE.FloatType); bones.needsUpdate = true;
        const lods = [null, null, null, null]; let neck = null;
        herd.scene.traverse(o => {
            if (!o.isMesh) return;
            const m = /LOD(\d)$/.exec(o.name) || /LOD(\d)$/.exec(o.parent && o.parent.name || ""); if (!m) return;
            const A = o.geometry.attributes, n = A.position.count, bone = new Float32Array(n * 4);
            for (let i = 0; i < n; i++) { bone[i * 4] = A.uv1.getX(i); bone[i * 4 + 1] = A.uv1.getY(i); bone[i * 4 + 2] = A.uv2.getX(i); bone[i * 4 + 3] = A.uv2.getY(i); }
            const lod = +m[1], N = neckOf(c, (i, k) => Math.round(bone[i * 4 + k]), i => lod === 3 ? [[0, 1]] : [[0, bone[i * 4 + 2]], [1, 1 - bone[i * 4 + 2]]], n, A.position);
            if (N.at && (!neck || lod === 1)) neck = N.at;
            lods[lod] = { position: A.position, normal: A.normal, uv: A.uv, aBone: new THREE.BufferAttribute(bone, 4), aNeck: N.aNeck, index: o.geometry.index };
        });
        LIFE.loaded.add(c.id);
        return { c, bones, tex, lods, neck, whole: 0 };
    })();
    kits.set(c.id, p);
    return p;
}
// the full model, asked for as one comes close: its four bones a vertex, by the bone texture's numbers
// how far each vertex goes with a turn of the head: by its bones, 0 up to the chest, 1 at the head; most of the turn is in
// the lower neck, so the neck leads into the head without a kink. And where the neck starts: the middle of the
// vertices that hang from both it and the chest
function neckOf(c, bone, weight, n, position) {
    const B = c.bone_names, neck = B.filter(b => /^neck/.test(b)).length, of = B.map(b => { const m = /^neck(\d+)$/.exec(b), t = m ? (m[1] - 0.5) / neck : /^(head|jaw|tongue|lid|ear)/.test(b) ? 1 : b === "throat" ? (neck - 0.5) / neck : 0; return t * (2 - t); });
    const out = new Float32Array(n), root = B.indexOf("neck1"), at = [0, 0, 0, 0];
    for (let i = 0; i < n; i++) {
        let on = 0, rest = 0;
        for (const [k, w] of weight(i)) { const b = bone(i, k); out[i] += of[b] * w; if (b === root) on += w; else if (!of[b]) rest += w; }
        const w = on * rest; at[0] += position.getX(i) * w; at[1] += position.getY(i) * w; at[2] += position.getZ(i) * w; at[3] += w;
    }
    return { aNeck: new THREE.BufferAttribute(out, 1), at: at[3] > 0 ? at.slice(0, 3).map(v => v / at[3]) : null };
}
function wantWhole(K) {
    if (K.whole) return;
    K.whole = 1;
    wantAsset("creature." + K.c.id).then(g => {
        if (!g) return;
        let me = null; g.scene.traverse(o => { if (o.isSkinnedMesh && /LOD0/.test(o.name + (o.parent ? o.parent.name : ""))) me = o; });
        if (!me) g.scene.traverse(o => { if (!me && o.isSkinnedMesh) me = o; });
        if (!me) return;
        const A = me.geometry.attributes, n = A.position.count, I = new Float32Array(n * 4), W = new Float32Array(n * 4), num = me.skeleton.bones.map(b => Math.max(0, K.c.bone_names.indexOf(b.name)));
        for (let i = 0; i < n; i++) { let s = 0; for (let k = 0; k < 4; k++) { I[i * 4 + k] = num[A.skinIndex.getComponent(i, k)] || 0; s += W[i * 4 + k] = A.skinWeight.getComponent(i, k); } for (let k = 0; k < 4; k++) W[i * 4 + k] /= s || 1; }
        K.lods[0] = { position: A.position, normal: A.normal, uv: A.uv, aBone: new THREE.BufferAttribute(I, 4), aWeight: new THREE.BufferAttribute(W, 4), aNeck: neckOf(K.c, (i, k) => I[i * 4 + k], i => [0, 1, 2, 3].map(k => [k, W[i * 4 + k]]), n, A.position).aNeck, index: me.geometry.index };
        K.whole = 2;
    });
}

// ---------- the shader ----------
// iA: where (from the island's middle) and heading; iB: the two rows of the bone texture, how far from the second to the
// first, size; iC: pitch, roll, tone, how far the head and neck are turned (herds.js gaze)
// 1: seen from the air as data SEEN says; 0: without (for the pictures that compare the two)
export const seenFar = uniform(1);
const turnBy = (q, v) => v.add(cross(q.xyz, cross(q.xyz, v).add(v.mul(q.w))).mul(2));
const WET = id => !!SEA_LIFE.kinds[id];
const TURNS = id => SPECIES[id] && SPECIES[id].neck[0] > 0;
function creatureMaterial(V, K, lod, deep = false) {
    const iA = attribute("iA", "vec4"), iB = attribute("iB", "vec4"), iC = attribute("iC", "vec4"), pos = attribute("position", "vec3"), nrm = attribute("normal", "vec3"), bone = attribute("aBone", "vec4");
    const at = (x, y) => textureLoad(K.bones, ivec2(x, y)), fade = iB.z, blend = lod < 3;
    // a bone's turn and move now: between two frames of its clip, and between two clips
    const pose = b => {
        const x = int(b.add(0.5)).mul(2);
        const get = row => { const y = int(floor(row)), f = fract(row); return [normalize(mix(at(x, y), at(x, y.add(1)), f)), mix(at(x.add(1), y), at(x.add(1), y.add(1)), f)]; };
        const [q, m] = get(iB.x).map(n => n.toVar());
        if (!blend) return [q, m];
        const [q1, m1] = get(iB.y);
        const p = q1.toVar();
        return [normalize(mix(p.mul(select(dot(p, q).lessThan(0), float(-1), float(1))), q, fade)).toVar(), mix(m1, m, fade).toVar()];
    };
    let P = vec3(0), N = vec3(0);
    const add = (b, w) => { const [q, m] = pose(b); P = P.add(turnBy(q, pos).mul(m.w).add(m.xyz).mul(w)); N = N.add(turnBy(q, nrm).mul(w)); };
    if (lod === 0) { const w = attribute("aWeight", "vec4"); add(bone.x, w.x); add(bone.y, w.y); add(bone.z, w.z); add(bone.w, w.w); }
    else if (lod === 3) add(bone.x, float(1));
    else { add(bone.x, bone.z); add(bone.y, float(1).sub(bone.z)); }
    // the head and neck turned towards what it watches: about the upright through the neck's root
    let squeeze = null;      // (the loose skin of a lizard's neck: how much it is pressed together, on the side the head turns to, or drawn out on the other)
    if (K.neck && TURNS(K.c.id)) {
        if (SPECIES[K.c.id].lizard) { const q = attribute("aNeck", "float"); squeeze = q.mul(float(1).sub(q)).mul(4).mul(normalize(N).x).mul(iC.w).toVar(); P = P.add(normalize(N).mul(squeeze.max(0).mul(LIZARD.fold * K.c.length_m))); }
        const g = iC.w.mul(attribute("aNeck", "float")).toVar(), c = g.cos().toVar(), s = g.sin().toVar(), at = vec3(...K.neck), turn = v => vec3(v.x.mul(c).add(v.z.mul(s)), v.y, v.z.mul(c).sub(v.x.mul(s)));
        P = turn(P.toVar().sub(at)).add(at); N = turn(N.toVar());
    }
    // leaning with the ground (or banking), then facing its way
    const place = v => {
        const cr = iC.y.cos(), sr = iC.y.sin(), a = vec3(v.x.mul(cr).sub(v.y.mul(sr)), v.x.mul(sr).add(v.y.mul(cr)), v.z), cp = iC.x.cos(), sp = iC.x.sin(), b = vec3(a.x, a.y.mul(cp).sub(a.z.mul(sp)), a.y.mul(sp).add(a.z.mul(cp))), c = iA.w.cos(), s = iA.w.sin();
        return vec3(b.x.mul(c).add(b.z.mul(s)), b.y, b.z.mul(c).sub(b.x.mul(s)));
    };
    const m = deep ? deepMaterial() : new THREE.MeshStandardNodeMaterial({ metalness: 0, envMapIntensity: 0.7 });
    m.positionNode = place(P.toVar().mul(iB.w)).add(iA.xyz);
    const Nv = normalize(varying(cameraViewMatrix.mul(vec4(place(normalize(N)), 0)).xyz)), [color, normal, orm] = K.tex, t = uv();
    // (the animals of the sea: iC.w is the height of the water over them, wetskin.js)
    if (deep) return deepSkin(m, texture(color, t).rgb.mul(varying(floor(iC.z).div(100))), Nv, varying(iC.w));
    if (lod < 2 && normal) {
        // the normal map, its frame found from how the picture lies on the screen (the models carry no tangents)
        const q0 = dFdx(positionView), q1 = dFdy(positionView), s0 = dFdx(t), s1 = dFdy(t), a = cross(q1, Nv), b = cross(Nv, q0), T = a.mul(s0.x).add(b.mul(s1.x)), B = a.mul(s0.y).add(b.mul(s1.y)), k = inverseSqrt(max(max(dot(T, T), dot(B, B)), 1e-12)), n0 = texture(normal, t).xyz.mul(2).sub(1).toVar(), n = squeeze ? n0.mul(vec3(vec2(clamp(varying(squeeze).mul(1.6).add(1), 0.45, 2.2)), 1)) : n0;
        m.normalNode = normalize(T.mul(n.x.mul(k)).add(B.mul(n.y.mul(k))).add(Nv.mul(n.z)));
    } else m.normalNode = Nv;
    // (a kind with coats has its tone and its place between the two in one number: coatOf)
    const coats = SPECIES[K.c.id] && SPECIES[K.c.id].coats, pale = SPECIES[K.c.id] && SPECIES[K.c.id].pale, greys = SPECIES[K.c.id] && SPECIES[K.c.id].greys, grey = greys ? fract(iC.z).greaterThan(0.77).select(float(1), float(0)) : float(0); let tone = WET(K.c.id) || pale ? vec3(floor(iC.z).div(100)) : coats ? mix(mix(vec3(...coats[0]), vec3(...coats[1]), fract(iC.z)), vec3(1), grey).mul(floor(iC.z).div(100)) : vec3(iC.z);
    // (a kind without coats may have a colour variant in the fraction of its tone: herds.js make, TINTS)
    if (!coats && !WET(K.c.id) && !(SPECIES[K.c.id] && SPECIES[K.c.id].lizard)) { const v = varying(fract(iC.z)).toVar(); let tint = vec3(1); for (let i = TINTS.length - 1; i > 0; i--) tint = select(v.sub(i / 10).abs().lessThan(0.04), vec3(...TINTS[i]), tint); tone = (pale ? tone : vec3(floor(iC.z).div(100))).mul(tint); }
    let skin = texture(color, t).rgb;
    // (a pale one: its own colour, light and dark as the picture has them)
    if (pale) skin = mix(skin, vec3(...pale).mul(dot(skin, vec3(0.3, 0.6, 0.1)).mul(2).add(0.7)), varying(fract(iC.z).greaterThan(0.5).select(float(1), float(0))));
    // (the greys of a herd, and its one white stallion: the picture's light and dark in their colour)
    if (greys) { const lum = dot(skin, vec3(0.3, 0.6, 0.1)), white = varying(fract(iC.z).greaterThan(0.995).select(float(1), float(0))); skin = mix(skin, vec3(...greys).mul(lum.mul(2.2).add(0.55)), varying(grey)); skin = mix(skin, vec3(0.82, 0.8, 0.76).mul(lum.add(0.85)), white); }
    m.colorNode = vec4(skin.mul(varying(V.U ? tone.mul(lightAt(V.U, iA.xz.add(V.U.at))) : tone)), 1);
    if (orm) { const o = texture(orm, t); m.roughnessNode = o.g; m.aoNode = o.r; } else m.roughnessNode = float(0.8);
    // (seen from the air: far off, its tone stands away from the ground's, data SEEN; what lives in the open sea is left as it is)
    if (V.U && !WET(K.c.id)) {
        const far = varying(smoothstep(SEEN.near[0], SEEN.near[1], length(cameraPosition.sub(modelWorldMatrix.mul(vec4(iA.xyz, 1)).xyz))).mul(seenFar)), c = m.colorNode.rgb, lum = dot(c, vec3(0.3, 0.6, 0.1));
        // (by what comes out, not by a factor: the far tone has a luminance to go to, so that no coat burns, white or orange)
        const dark = (SEEN.ground[V.isle.key] ?? SEEN.other) > 1, L = lum.max(0.0001);
        const to = dark ? max(L, min(float(SEEN.lift), L.mul(SEEN.most))) : L.mul(SEEN.ground[V.isle.key] ?? SEEN.other), out = c.mul(mix(float(1), min(to, float(SEEN.cap)).div(L), far));
        const grey = dot(out, vec3(0.3, 0.6, 0.1));
        m.colorNode = vec4(mix(vec3(grey), out, dark ? float(1) : far.mul(SEEN.hue).add(1)).max(0), 1);
    }
    if (V.U) m.hazeNode = WET(K.c.id) ? tallHaze : tallHaze.mul(mix(float(1), mix(float(SEEN.haze), float(1), smoothstep(SEEN.hazeTo[0], SEEN.hazeTo[1], positionView.z.negate())), seenFar));
    if (WET(K.c.id)) wetSkin(m, varying(iC.w), varying(iB.w), varying(fract(iC.z).mul(12)));
    return m;
}
// (one of the sea has its tone and how long it has been out of the water in one number: wetskin.js)
const coatOf = a => a.sea !== undefined ? Math.round(a.tone * 100) + Math.min(0.99, (a.dry || 0) / 12) : a.k.ways && a.k.ways.coats ? Math.round(a.tone * 100) + (a.coat ?? a.lag * 0.99) : a.coat !== undefined ? Math.round(a.tone * 100) + a.coat : a.k.ways && !a.k.ways.lizard && !a.prop ? Math.round(a.tone * 100) : a.tone;
const STRIDE = 12;
// the first n numbers of a buffer to the graphics card, once (no DynamicDrawUsage: three.js would send all of it in every frame)
const send = (buf, n) => { buf.clearUpdateRanges(); buf.addUpdateRange(0, n); buf.needsUpdate = true; };
function instanced(V, src, cap, mat, name) {
    const g = new THREE.InstancedBufferGeometry(), buf = new THREE.InstancedInterleavedBuffer(new Float32Array(cap * STRIDE), STRIDE);
    for (const k of ["position", "normal", "uv", "aBone", "aWeight", "aNeck"]) if (src[k]) g.setAttribute(k, src[k]);
    g.setIndex(src.index);
    ["iA", "iB", "iC"].forEach((k, i) => g.setAttribute(k, new THREE.InterleavedBufferAttribute(buf, 4, i * 4)));
    g.instanceCount = 0;
    const me = new THREE.Mesh(g, mat); me.position.set(V.isle.X, 0, V.isle.Z); me.frustumCulled = false; me.visible = false; me.receiveShadow = true; me.name = name;
    V.group.add(me); movers.set(me, 1);
    return { me, buf, n: 0 };
}
// a soft dark patch on the ground under each: what sets their feet on it wherever the real shadows don't reach
function patches(V, cap) {
    const g = new THREE.InstancedBufferGeometry(), buf = new THREE.InstancedInterleavedBuffer(new Float32Array(cap * 8), 8);
    g.setAttribute("position", new THREE.Float32BufferAttribute([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1], 3)); g.setIndex([0, 2, 1, 0, 3, 2]);
    g.setAttribute("iA", new THREE.InterleavedBufferAttribute(buf, 4, 0)); g.setAttribute("iB", new THREE.InterleavedBufferAttribute(buf, 4, 4)); g.instanceCount = 0;
    const A = attribute("iA", "vec4"), B = attribute("iB", "vec4"), p = attribute("position", "vec3"), c = A.w.cos(), s = A.w.sin(), l = vec2(p.x.mul(B.x), p.z.mul(B.y)), w = vec2(l.x.mul(c).add(l.y.mul(s)), l.y.mul(c).sub(l.x.mul(s)));
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, color: 0x05070a, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 });
    // (far off it lies longer, away from the sun, and darker: shadows are what one sees from the air)
    let at = w, far = float(0);
    if (V.U) {
        far = smoothstep(SEEN.near[0], SEEN.near[1], length(cameraPosition.sub(modelWorldMatrix.mul(vec4(A.xyz, 1)).xyz))).mul(seenFar);
        const away = normalize(V.U.sun.xz.add(vec2(0.0001, 0))).negate();
        at = w.add(away.mul(dot(w, away).mul(far.mul(2.4)).add(far.mul(B.y).mul(2))));
    }
    m.positionNode = vec3(A.x.add(at.x), A.y.add(at.x.mul(B.z)).add(at.y.mul(B.w)).add(0.12), A.z.add(at.y));
    m.opacityNode = smoothstep(1, 0.15, length(varying(p.xz))).mul(varying(far.mul(0.2).add(0.5)));
    if (V.U) m.hazeNode = tallHaze;
    const me = new THREE.Mesh(g, m); me.position.set(V.isle.X, 0, V.isle.Z); me.frustumCulled = false; me.renderOrder = 1; me.name = "creature shade"; V.group.add(me);
    return { me, buf, n: 0 };
}

// ---------- a view of one island's animals ----------
export function makeCreatures(V) { return { state: V.isle.D.herds && V.isle.D.herds.length ? "far" : "none", W: null, kinds: new Map(), seen: new Set(), last: 0 }; }
async function wake(V, L) {
    L.state = "asked";
    if (!await listedAsset("creature.data")) { L.state = "none"; return; }
    const art = await wantAsset("creature.data");
    if (!art || V.dead) { L.state = "none"; return; }
    const T = tier(), W = V.make ? V.make(art) : makeHerds(withHosts(V.isle.D), V.isle.C, art, { share: T.share, seed: V.isle.D.seed + 77 });
    // (meetings brought to the pilot's way: their groups are made here, so that they are counted and fetched with the rest)
    if (!V.make && ENCOUNTERS.isles[V.isle.key]) L.dir = director(V, W, T);
    L.shade = patches(V, W.agents.length);
    // the rocks and logs they lie on, drawn as animals that never move
    L.props = (W.perches || []).map(P => ({ ...P, clip: P.k.clips[0], frame: 0, last: null, gaze: 0, prop: true, herd: { q: {} } }));
    for (const c of [...art.creatures, ...(art.perches || [])]) {
        const n = W.agents.filter(a => a.id === c.id).length + L.props.filter(a => a.id === c.id).length; if (!n) continue;
        const k = { c, n, kit: null, sets: [] }; L.kinds.set(c.id, k);
        k.load = () => { k.load = null; kitOf(c, art.materials).then(K => { if (K && !V.dead) k.kit = K; }); };
        // (the open sea fetches a kind only once one is near)
        if (!V.wants) k.load();
    }
    L.W = W; L.state = "on";
}
// the director of meetings (life/encounters.js), its open places looked for by a worker as the island wakes, the nearest first
function director(V, W, T) {
    const key = V.isle.key, C = V.isle.C, places = [], kinds = ENCOUNTERS.isles[key];
    let w = null; try { w = new Worker(new URL("./openworker.js", import.meta.url), { type: "module" }); } catch (e) { return null; }
    w.onmessage = e => { for (const p of e.data.places) places.push(p); };
    V.worker = w;
    const woods = (x, z) => woodsAt(C, x, z, C.ground(x, z), 1);
    const M = makeEncounters(W, key, { ground: (x, z) => Math.max(C.ground(x, z), C.water(x, z) ?? -1e9), woods, places, dry: (x, z) => { const h = C.ground(x, z); return h > 1 && C.water(x, z) === null && Math.hypot(C.ground(x + 5, z) - h, C.ground(x, z + 5) - h) < 3; } }, { seed: (Math.random() * 1e9) | 0, tier: T.share < 1 ? "balanced" : "high" });
    let told = false, t = 0;
    if (M) { const step = M.step; M.step = (dt, P, quiet) => { if (P && (t -= dt) <= 0) { t = 5; w.postMessage(told ? { x: P.x, z: P.z } : { key, types: [...new Set(Object.values(kinds).flatMap(k => k.place))], x: P.x, z: P.z }); told = true; } step(dt, P, quiet); }; }
    return M;
}
// every kind here at every level drawn from afar, for their shaders (render/warm.js)
export function creatureMeshes(V) {
    const out = [];
    if (V.creatures && V.creatures.state === "on") for (const k of V.creatures.kinds.values()) if (k.kit) for (const lod of [1, 2, 3]) out.push(setOf(V, k, lod).me);
    return out;
}
export function dropCreatures(V) { if (V.worker) V.worker.terminate(); const L = V.creatures; for (const k of L.kinds.values()) for (const s of k.sets) if (s) { s.me.material.dispose(); if (s.under) s.under.me.material.dispose(); } if (L.shade) L.shade.me.material.dispose(); L.state = "none"; hushVoices(); }
function setOf(V, k, lod) {
    if (!k.sets[lod]) { const cap = lod === 0 ? (WET(k.c.id) ? 3 : 4) : k.n; k.sets[lod] = instanced(V, k.kit.lods[lod], cap, creatureMaterial(V, k.kit, lod), `creature ${k.c.id} ${lod}`); k.sets[lod].cap = cap; k.sets[lod].tris = k.kit.lods[lod].index.count / 3;
        // what is under the water is drawn right after the sea, by a draw of its own: only one that breaks the surface is in both
        if (WET(k.c.id)) { const u = k.sets[lod].under = instanced(V, k.kit.lods[lod], cap, creatureMaterial(V, k.kit, lod, true), `creature ${k.c.id} ${lod} under`); u.me.renderOrder = -0.5; u.me.receiveShadow = false; u.cap = cap; u.tris = k.sets[lod].tris; } }
    return k.sets[lod];
}
const fr = new THREE.Frustum(), pm = new THREE.Matrix4(), ball = new THREE.Sphere(), up = new THREE.Vector3();
// the aircraft as the animals know it
function craft(V) {
    const p = st.pos, x = p.x - V.isle.X, z = p.z - V.isle.Z;
    if (p.y < -50 || Math.abs(x) > V.isle.D.R + 2000 || Math.abs(z) > V.isle.D.R + 2000) return null;
    const v = st.vel, speed = Math.hypot(v.x, v.y, v.z); up.set(1, 0, 0).applyQuaternion(st.q);
    return { x, y: p.y, z, vx: v.x, vy: v.y, vz: v.z, speed, power: Math.min(1, Math.max(0, st.rpm || 0)), bank: -Math.asin(Math.max(-1, Math.min(1, up.y))), parked: st.wheels > 0 && speed < 1.5, afloat: st.afloat > 0, hd: Math.atan2(up.z, -up.x) };
}
export function creaturesFrame(V, cam, dt) {
    const L = V.creatures, T = tier();
    if (L.state === "far" && V.near < T.wake) { L.state = "asked"; wake(V, L).catch(e => { console.warn("creatures:", e); L.state = "none"; }); }
    if (L.state !== "on") return;
    if (V.near > T.wake + 3000) { for (const k of L.kinds.values()) for (const s of k.sets) if (s) { s.me.visible = false; if (s.under) s.under.me.visible = false; } L.shade.me.visible = false; hushVoices(); return; }
    const W = L.W, X = V.isle.X, Z = V.isle.Z, eye = { x: cam.x - X, y: cam.y, z: cam.z - Z }, P = craft(V);
    // (no step longer than a twentieth of a second, and after a long gap no catching up)
    const events = []; for (let left = Math.min(dt, 0.25); left > 1e-5;) { const h = Math.min(left, 0.05); events.push(...W.step(h, P, eye)); left -= h; }
    if (L.dir) L.dir.step(Math.min(dt, 0.25), P, active());
    if (P) { L.last += dt; if (L.last > 0.25) { L.last = 0; for (const id of W.seen(P)) L.seen.add(id); } }
    if (V.wants) for (const k of L.kinds.values()) if (k.load && V.wants(k.c.id)) k.load();
    if (!V.wants) thrown(V, L, W, eye, dt, events);
    (V.heard || voicesFrame)(V, W, eye, events, dt);
    // ----- who is drawn as what -----
    pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); fr.setFromProjectionMatrix(pm, camera.coordinateSystem, camera.reversedDepth);
    for (const k of L.kinds.values()) for (const s of k.sets) if (s) { s.n = 0; if (s.under) s.under.n = 0; }
    const near = [], all = L.props.length ? L.props.concat(W.agents) : W.agents, shade = L.shade, cost = L.cost = { drawn: 0, draws: 0, triangles: 0 }; shade.n = 0;
    // (a herd far beyond sight is passed over as one)
    if (!V.wants) for (const H of W.herds) H.away = H.all.length > 1 && Math.hypot(H.all[0].x - eye.x, H.all[0].z - eye.z) > T.far * 1.5 + 400;
    for (const a of all) {
        if (a.gone || a.herd && a.herd.away) { a.d = 1e9; continue; }
        const H = a.herd.q.hours; if (H && (clock < H[0] || clock > H[1])) { a.d = 1e9; continue; }
        const k = L.kinds.get(a.id); if (!k || !k.kit) { a.d = 1e9; continue; }
        a.d = Math.hypot(a.x - eye.x, a.y - eye.y, a.z - eye.z); a.k3 = k;
        // (a great one is seen, and in detail, that much further off)
        const big = SPECIES[a.id] && SPECIES[a.id].scale ? a.size : (SPECIES[a.id] && SPECIES[a.id].far) || 1, far = Math.min(T.far, k.c.lods[3].to_m * T.lod * big);
        // (nothing is seen of one deep under the water)
        if (a.d > far || (a.sea !== undefined && a.sea - a.y > SEA_LIFE.sight + k.c.height_m)) { a.d = 1e9; continue; }
        a.show = Math.min(1, (far - a.d) / (far * 0.12));
        // (far off drawn a little larger, growing gently: data SEEN.grow)
        const g = SEEN.small.kinds.includes(a.id) ? SEEN.small : SEEN.grow, q = WET(a.id) ? 0 : Math.min(1, Math.max(0, (a.d - g.from) / (g.to - g.from))); a.grow = 1 + (g.most - 1) * q * q * (3 - 2 * q) * seenFar.value;
        ball.center.set(a.x + X, a.y + k.c.height_m * 0.5 * big, a.z + Z); ball.radius = Math.max(k.c.length_m, k.c.wingspan_m || 0) * 0.62 * SEEN.small.most * big + (a.d < 160 ? 14 : 1);
        if (!fr.intersectsSphere(ball)) { a.d = 1e9; continue; }
        // one level finer only once well inside its distance, so it doesn't flicker at the line
        const D = k.c.lods.map(l => l.to_m * T.lod * big); let l = 1; while (l < 3 && a.d > D[l] * (a.lod !== undefined && a.lod <= l ? 1.08 : 1)) l++;
        a.lod = l; if (l === 1 && a.d < D[0] * 1.15) near.push(a);
    }
    near.sort((a, b) => (b.prop ? 1 : 0) - (a.prop ? 1 : 0) || a.d - b.d); let full = 0;
    for (const a of near) { if (!a.prop && full++ >= T.skinned) break; const K = a.k3.kit; wantWhole(K); if (K.lods[0] && a.d < a.k3.c.lods[0].to_m * T.lod * (a.was0 ? 1.12 : 1)) { a.lod = 0; } }
    for (const a of all) {
        if (a.d > 1e8) { a.was0 = false; continue; }
        a.was0 = a.lod === 0;
        const set = setOf(V, a.k3, a.lod), part = set.under ? W.parts(a) : 1, row = a.clip.texture_row + a.frame, last = a.last ? a.last.clip.texture_row + a.last.frame : row; let shown = false;
        for (const s of [part & 1 ? set : null, part & 2 ? set.under : null]) {
            if (!s || s.n >= s.cap) continue;
            const o = s.n++ * STRIDE, B = s.buf.array; shown = true;
            B[o] = a.x; B[o + 1] = a.y; B[o + 2] = a.z; B[o + 3] = a.hd; B[o + 4] = row; B[o + 5] = last; B[o + 6] = a.last ? a.fade * a.fade * (3 - 2 * a.fade) : 1; B[o + 7] = a.size * a.show * (a.grow || 1);
            B[o + 8] = a.pitch; B[o + 9] = a.roll; B[o + 10] = coatOf(a); B[o + 11] = a.gaze;
        }
        if (!shown) continue;
        cost.drawn++;
        if (a.foot && !(a.depth > 0) && !{ swim: 1, under: 1, back: 1 }[a.mode] && a.herd.state !== "air" && a.herd.state !== "water" && a.d < (seenFar.value ? SEEN.shade : 900)) {
            const e = shade.n++ * 8, S = shade.buf.array, F = a.foot; S[e] = a.x; S[e + 1] = a.on ? a.y - 0.1 : a.y; S[e + 2] = a.z; S[e + 3] = a.hd; S[e + 4] = a.k3.c.length_m * 0.17 * a.size * (a.grow || 1); S[e + 5] = a.k3.c.length_m * 0.36 * a.size * (a.grow || 1); S[e + 6] = F.gx; S[e + 7] = F.gz;
        }
    }
    for (const k of L.kinds.values()) k.sets.flatMap((s, lod) => s && s.under ? [[s, lod], [s.under, 9]] : [[s, lod]]).forEach(([s, lod]) => {
        if (!s) return; s.me.visible = s.n > 0; s.me.geometry.instanceCount = s.n; if (!s.n) return;
        send(s.buf, s.n * STRIDE); // (a colony's hundreds have their soft patches alone: their shadows cost more than they show)
        s.me.castShadow = T.shadows && lod < 2 && !V.flat; cost.draws++; cost.triangles += s.n * s.tris;
        // (the open sea's middle moves)
        if (V.wants) s.me.position.set(X, 0, Z);
    });
    // (LIFE counts the islands' animals; those of the open sea have their own count, SEALIFE.cost)
    if (!V.wants) Object.assign(LIFE, cost);
    shade.me.visible = shade.n > 0; shade.me.geometry.instanceCount = shade.n; if (shade.n) send(shade.buf, shade.n * 8);
}
// The dust off a running herd and the spray where they wade (render/dust.js): from a few of each herd's animals in turn
function thrown(V, L, W, eye, dt, events) {
    for (const e of events) if (e.kind === "roll") { const a = e.a; if (Math.hypot(a.x - eye.x, a.z - eye.z) < HERD_DUST.near) dust(14, HERD_DUST.land, a.x + V.isle.X, a.y + 0.6, a.z + V.isle.Z, { v: [0, 1.4, 0], out: 2.2, ground: a.y, size: a.size * 0.9 }); }
    // (one that calls from the water snorts spray with it)
    for (const e of events) if (e.kind === "call" && SPECIES[e.a.id] && SPECIES[e.a.id].wallow) {
        const a = e.a, w = V.isle.C.water(a.x, a.z), k = a.k.length_m * 0.45 * a.size;
        if (w !== null && w > V.isle.C.ground(a.x, a.z) + 0.3) dust(8, HERD_DUST.wade, a.x + Math.sin(a.hd) * k + V.isle.X, w + 0.6, a.z + Math.cos(a.hd) * k + V.isle.Z, { v: [0, 2.2, 0], out: 0.8, ground: w, size: a.size * 0.5 });
    }
    // (the waders: a bow wave before one that rushes through the water, spray to both sides of its chest, and a soft ring now and then
    // round one that stands: a strong one draws dark and hard on muddy water)
    for (const H of W.herds) {
        if (!SPECIES[H.id] || !SPECIES[H.id].wallow || Math.hypot(H.x - eye.x, H.z - eye.z) > HERD_DUST.near) continue;
        const C = V.isle.C;
        for (const a of H.all) {
            const rush = a.v > 0.8;
            a.bow = (a.bow ?? a.lag * 4) + dt; if (a.bow < (rush ? 0.2 : 4)) continue; a.bow = rush ? 0 : Math.random();
            const w = C.water(a.x, a.z), g = C.ground(a.x, a.z); if (w === null || w - g < 0.6) continue;
            const L = a.k.length_m * a.size, fx = Math.sin(a.hd), fz = Math.cos(a.hd), x = a.x + V.isle.X + fx * L * (rush ? 0.45 : 0), z = a.z + V.isle.Z + fz * L * (rush ? 0.45 : 0);
            if (!rush) { seaRing(x, z, 0.16, 0.6, L * 0.3, 0.06); continue; }
            seaRing(x, z, 0.3, 1.8, 0.8, 0.3);
            for (const q of [-1, 1]) dust(5, HERD_DUST.wade, x + fz * q * L * 0.12, w + 0.05, z - fx * q * L * 0.12, { v: [fz * q * 1.6 + fx * a.v * 0.3, 0.2, -fx * q * 1.6 + fz * a.v * 0.3], out: 1.3, ground: w, size: a.size * 0.8 });
            dust(1, HERD_DUST.foam, x - fx * L * 0.8, w + 0.05, z - fz * L * 0.8, { out: 0.4, ground: w - 0.2, size: a.size });
        }
    }
    for (const H of W.herds) {
        if (!SPECIES[H.id] || !SPECIES[H.id].many || SPECIES[H.id].wallow || Math.hypot(H.x - eye.x, H.z - eye.z) > HERD_DUST.near) continue;
        const C = V.isle.C, out = H.state === "flee";
        H.puff = (H.puff || 0) + dt * HERD_DUST.rate * (out ? 1 : 0.35);
        for (let tries = 0; H.puff >= 1 && tries < 8; tries++) {
            const a = H.all[Math.floor(Math.random() * H.all.length)];
            if (!(a.v > 0.3)) continue;
            // (a film of water over flat ground, drawn only: the salt mirror's. Its horses splash)
            const g = C.ground(a.x, a.z), w = C.water(a.x, a.z) ?? (g < 0 ? 0 : null), wet = w !== null && w - g > 0.1 || !!SPECIES[H.id].splash && !!V.mirror;
            if (!wet && !out && !a.k.ways.dusty) continue;
            H.puff--;
            const y = wet ? w : g, x = a.x + V.isle.X, z = a.z + V.isle.Z;
            dust(1, wet ? HERD_DUST.water : HERD_DUST.land, x, y + 0.2, z, { v: [Math.sin(a.hd) * a.v * 0.2, wet ? 1.4 : 0.3, Math.cos(a.hd) * a.v * 0.2], out: 1.4, ground: y, size: a.size * 0.7 });
        }
        H.puff = Math.min(H.puff, 3);
    }
}
// ---------- what is solid of them ----------
// The capsules (src/data/solids.js) of every animal within `far` m of (x, y, z), over its own length, where the shader above puts
// that bone now: f(animal, ax, ay, az, bx, by, bz, radius), in the frame the game is in. (Between two clips the two places are mixed,
// not the bones' turns: a few centimetres.)
const _s = [0, 0, 0];
function boneAt(K, bone, row, x, y, z, w, out) {
    const D = K.bones.image.data, W = K.bones.image.width * 4, y0 = Math.floor(row), g = row - y0;
    for (let n = 0; n < 2; n++) {
        const u = (n ? g : 1 - g) * w; if (u < 1e-4) continue;
        const o = (y0 + n) * W + bone * 8, qx = D[o], qy = D[o + 1], qz = D[o + 2], qw = D[o + 3], k = D[o + 7], tx = 2 * (qy * z - qz * y), ty = 2 * (qz * x - qx * z), tz = 2 * (qx * y - qy * x);
        out[0] += u * ((x + qw * tx + qy * tz - qz * ty) * k + D[o + 4]); out[1] += u * ((y + qw * ty + qz * tx - qx * tz) * k + D[o + 5]); out[2] += u * ((z + qw * tz + qx * ty - qy * tx) * k + D[o + 6]);
    }
}
export function pointOf(V, a, K, bone, x, y, z, turns, out) {
    const row = a.clip.texture_row + a.frame, w = a.last ? a.fade * a.fade * (3 - 2 * a.fade) : 1; _s[0] = _s[1] = _s[2] = 0;
    boneAt(K, bone, row, x, y, z, w, _s); if (w < 1) boneAt(K, bone, a.last.clip.texture_row + a.last.frame, x, y, z, 1 - w, _s);
    let [X, Y, Z] = _s; const g = a.gaze * turns;
    if (g && K.neck && TURNS(a.id)) { const c = Math.cos(g), s = Math.sin(g), dx = X - K.neck[0], dz = Z - K.neck[2]; X = K.neck[0] + dx * c + dz * s; Z = K.neck[2] + dz * c - dx * s; }
    X *= a.size; Y *= a.size; Z *= a.size;
    const cr = Math.cos(a.roll), sr = Math.sin(a.roll), cp = Math.cos(a.pitch), sp = Math.sin(a.pitch), c = Math.cos(a.hd), s = Math.sin(a.hd), x1 = X * cr - Y * sr, y1 = X * sr + Y * cr, z1 = y1 * sp + Z * cp;
    out[0] = x1 * c + z1 * s + a.x + V.isle.X; out[1] = y1 * cp - Z * sp + a.y; out[2] = z1 * c - x1 * s + a.z + V.isle.Z; return out;
}
const _pa = [0, 0, 0], _pb = [0, 0, 0];
export function creaturesNear(V, x, y, z, far, f) {
    const L = V.creatures; if (!L || L.state !== "on" || !L.W) return;
    for (const a of L.W.agents) {
        const S = ANIMALS[a.id]; if (!S || a.gone) continue;
        const k = L.kinds.get(a.id), H = a.herd.q.hours; if (!k || !k.kit || (H && (clock < H[0] || clock > H[1]))) continue;
        const r = far + k.c.length_m * a.size * 0.7; if (Math.abs(a.x + V.isle.X - x) > r || Math.abs(a.z + V.isle.Z - z) > r || Math.abs(a.y - y) > r + k.c.height_m) continue;
        a.k3 = k;
        for (const p of S) { pointOf(V, a, k.kit, p[0], p[1], p[2], p[3], p[8], _pa); pointOf(V, a, k.kit, p[0], p[4], p[5], p[6], p[8], _pb); f(a, _pa[0], _pa[1], _pa[2], _pb[0], _pb[1], _pb[2], p[7] * a.size); }
    }
}
// the species of an island (by its key) seen from the aircraft since last asked (src/finds.js "see")
export const seenOn = V => { const s = V && V.creatures && V.creatures.seen; if (!s || !s.size) return null; const out = new Set(s); s.clear(); return out; };
