import * as THREE from "three";
import { attribute, cameraViewMatrix, clamp, dot, float, floor, fract, mix, normalWorldGeometry, normalize, positionWorld, smoothstep, specularColor, specularF90, texture, varying, vec2, vec3, vec4, builtinShadowContext } from "three/tsl";
import { uniform } from "../render/uniforms.js";
import { noiseTex } from "../render/sea.js";
import { SHADOWS, sun } from "../render/sky.js";
import { fallMesh, fallMaterial, riverMesh, waterMaterial } from "../render/inland.js";
import { caveBlocks, caveLight } from "./cavegen.js";
import { caveMirror, caveSpray, makeCaveLight, shaped, sunThrough } from "./cavelight.js";
import { lifeFrame, makeLife, dropLife } from "./wildlife.js";
import { dropFinds, finderFrame, makeFinds } from "./epicfinds.js";
import { roofed } from "./epic.js";

// ---------- under a roof ----------
// The cave of an island that has one (world/cave.js), drawn: its rock and floor (world/cavegen.js), and on the floor an island of its own, with
// its river, its fall, trees where light comes down, plants that shine and small animals, all by what draws them outdoors: a view (U) that is
// the island's own but for the ground it stands on.
// The daylight at each corner is baked in (aLit). The eye opens in the dark: what is seen is brightened by how dark it is round the camera, and
// the light on everything else goes down with it (epicland.js dimFrame, by V.cave.dark).
const uEye = uniform(1), uDay = uniform(1);
// the light that comes off the walls, which no lamp of the scene knows of: blue-green dusk, never so dark that the rock is lost. Only under the
// roof: out at the rim the sky itself does it
// (patch: how much of the sun comes down a well on to it)
const bounce = (m, albedo, lit, patch, facing) => { m.emissiveNode = albedo.mul(vec3(0.66, 0.9, 1.04)).mul(lit.mul(lit).mul(0.85).add(0.085)).mul(smoothstep(0.98, 0.7, lit)).div(uEye.max(0.22)).mul(uDay.mul(0.21).add(0.028)).add(albedo.mul(vec3(1.5, 1.2, 0.8)).mul(patch).mul(facing).mul(uDay).div(uEye.max(0.5))); return m; };
// (Low draws no shadow of the roof: there the sun counts for little under it)
const sunny = V => SHADOWS.csm ? 1 : 0.4;
function rockMaterial(m, V) {
    const lit = varying(attribute("aLit", "float")), W = positionWorld, P = W.xz.sub(V.U.at), y = W.y, N = normalize(normalWorldGeometry), up = N.y, n = (u, v, ch = "r") => texture(noiseTex, vec2(u, v))[ch];
    const deep = smoothstep(0.999, 0.975, lit), k = clamp(lit.div(uEye), 0, 1.5).mul(mix(float(sunny(V)), float(1), deep.oneMinus()));
    // limestone laid down in beds: cream, ochre, grey and a few dark ones, each a few metres thick and not quite level, with a shadow in
    // the seam under it
    const along = P.x.add(P.y.mul(0.63)), bend = n(along.div(330), y.div(900), "g").mul(2.6).add(n(along.div(61), y.div(170)).mul(0.55)), bed = y.div(13).add(bend);
    const tone = n(floor(bed).mul(0.137), 0.31), fine = n(floor(bed.mul(3.7)).mul(0.219), 0.77, "g"), seam = smoothstep(0.14, 0.02, fract(bed)).mul(0.8).add(smoothstep(0.1, 0.02, fract(bed.mul(3.7))).mul(0.28));
    let strata = mix(mix(vec3(0.72, 0.7, 0.69), vec3(1.25, 1.15, 0.95), smoothstep(0.38, 0.62, tone)), vec3(1.25, 0.82, 0.46), smoothstep(0.58, 0.72, fine).mul(0.75));
    strata = strata.mul(mix(float(1), float(0.62), smoothstep(0.42, 0.3, tone))).mul(seam.mul(0.7).oneMinus().max(0.35));
    // where water runs down it: dark tongues that shine, and under them the pale drip it leaves
    const run = n(along.div(19), y.div(410)).mul(0.65).add(n(along.div(5.7), y.div(190), "g").mul(0.45)), wet = smoothstep(0.66, 0.74, run).mul(smoothstep(0.55, 0.2, up)), drip = smoothstep(0.56, 0.62, run).mul(smoothstep(0.68, 0.62, run)).mul(smoothstep(0.55, 0.2, up));
    // the underside of the roof is in its own shade (it is what makes a hole's lip look thick), the deep is damp and dim, and green
    // lies on the ledges the daylight reaches
    const under = smoothstep(0.05, -0.75, up), damp = smoothstep(46, 6, y), moss = smoothstep(0.42, 0.85, up.add(n(P.x.div(23), P.y.div(23), "g").sub(0.5).mul(0.7))).mul(smoothstep(0.16, 0.45, lit)).add(smoothstep(0.55, 0.9, lit).mul(smoothstep(0.55, 0.7, n(along.div(31), y.div(57))))).clamp(0, 1);
    // (its own stone, not the hillside's: that one's streaks were smeared all down these walls)
    const grain = n(P.x.add(y.mul(0.7)).div(9.1), P.y.sub(y.mul(0.7)).div(9.1), "g").mul(0.6).add(n(P.x.sub(y).div(2.3), P.y.add(y).div(2.3)).mul(0.4)), stone = mix(vec3(0.14, 0.125, 0.105), vec3(0.3, 0.27, 0.215), grain.mul(1.8).sub(0.4).clamp(0, 1));
    let own = mix(stone.mul(strata), vec3(0.45, 0.42, 0.33), drip.mul(0.25));
    own = own.mul(wet.mul(0.68).oneMinus()).mul(damp.mul(0.42).oneMinus()).mul(under.mul(0.6).oneMinus());
    own = mix(own, mix(vec3(0.022, 0.045, 0.01), vec3(0.1, 0.17, 0.03), n(P.x.add(y).div(4.3), P.y.sub(y).div(4.3), "g")), moss.mul(0.85).mul(deep));
    // out on the lip and beyond, the island's own rock as it is
    own = mix(m.colorNode.rgb, own, deep);
    // (down in the hollow little of the sun's own lamp is let at it: where the roof's shadow misses, it came through in specks)
    m.colorNode = vec4(own.mul(k).mul(mix(float(1), float(0.08), deep)), 1); m.roughnessNode = float(0.96);
    // (the mountains' shade and the land's open sky are the lip's: in the hollow the light is the cave's own)
    if (m.aoNode) m.aoNode = mix(m.aoNode, float(1), deep);
    if (m.hill) m.contextNode = builtinShadowContext(mix(m.hill, float(1), deep), sun);
    // (and no shine: a low sun that gets past the roof's shadow glanced off the wet rock in flecks all over the ceiling)
    const was = m.setupSpecular; m.setupSpecular = function () { was.call(this); specularColor.assign(specularColor.mul(deep.oneMinus())); specularF90.assign(specularF90.mul(deep.oneMinus())); };
    bounce(m, own, lit, sunThrough(V, V.U, W).mul(deep), dot(N, V.U.sun).max(0));
    m.emissiveNode = m.emissiveNode.add(own.mul(k).mul(deep).mul(0.42).mul(uDay.mul(0.8).add(0.2))).mul(mix(float(1), shaped(V, W, N), deep));
    return m;
}
function floorMaterial(V) {
    const m = new THREE.MeshStandardNodeMaterial({ metalness: 0, roughness: 0.92 }), P = positionWorld.xz, n = (k, ch = "r", o = 0) => texture(noiseTex, P.div(k).add(o))[ch], a = varying(attribute("aLit", "vec2")), lit = a.x, wet = smoothstep(0.1, 0.6, a.y), up = normalize(normalWorldGeometry).y;
    const stone = n(1.9).mul(0.5).add(n(0.62, "g").mul(0.5)), gravel = mix(vec3(0.035, 0.028, 0.02), vec3(0.17, 0.14, 0.1), stone.mul(stone).mul(1.4)).mul(n(31, "g").mul(0.5).add(0.72)), moss = mix(vec3(0.03, 0.055, 0.018), vec3(0.085, 0.13, 0.036), n(4.3).mul(0.6).add(n(1.1, "g").mul(0.4)));
    const green = smoothstep(0.24, 0.5, lit.add(n(17, "g").sub(0.5).mul(0.35))).mul(smoothstep(0.6, 0.85, up)).mul(wet.oneMinus());
    const own = mix(mix(gravel, vec3(0.012, 0.012, 0.01), wet), moss, green); m.colorNode = vec4(own.mul(clamp(lit.div(uEye), 0, 1.5).mul(sunny(V))), 1); bounce(m, own, lit, sunThrough(V, V.U, positionWorld), V.U.sun.y.max(0)); m.roughnessNode = float(0.96);
    // puddles stand in the hollows of it, dark but for what they mirror of the pale roof, and the ground round each is soaked
    const puddle = n(23, "r", 0.31).mul(0.65).add(n(7.1, "g", 0.55).mul(0.35)), soaked = smoothstep(0.5, 0.57, puddle).mul(smoothstep(0.9, 0.98, up)).mul(wet.oneMinus()), stands = smoothstep(0.565, 0.59, puddle).mul(smoothstep(0.93, 0.99, up)).mul(wet.oneMinus());
    m.colorNode = vec4(m.colorNode.rgb.mul(soaked.mul(0.55).oneMinus()), 1);
    m.emissiveNode = mix(m.emissiveNode, vec3(0.012, 0.025, 0.03).add(vec3(0.1, 0.13, 0.13).mul(smoothstep(0.45, 0.75, n(61, "g", 0.1)))).mul(lit.mul(1.6).add(0.35)).mul(uDay.mul(0.8).add(0.12)), stands);
    m.normalNode = normalize(cameraViewMatrix.mul(vec4(normalize(normalWorldGeometry.add(vec3(stone.sub(0.5), 0, n(0.8).sub(0.5)).mul(0.6))), 0)).xyz);
    return m;
}
function mesh(V, r, m, name, wide) {
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(r.pos, 3)); g.setAttribute("normal", new THREE.BufferAttribute(r.nrm, 3)); g.setAttribute("aLit", new THREE.BufferAttribute(r.lit, wide)); g.setIndex(new THREE.BufferAttribute(r.idx, 1)); g.computeBoundingSphere();
    const me = new THREE.Mesh(g, m); me.position.set(V.isle.X, 0, V.isle.Z); me.receiveShadow = true; me.castShadow = wide === 1; me.name = name; V.group.add(me); return me;
}
// H: epicland.js's own ways: job, ready (what goes into the scene a few a frame), rock (its material, made anew), chunks (the forest's work)
export function makeCaveView(V, H) {
    const isle = V.isle, U = Object.assign(Object.create(V), { isle: { ...isle.under, D: { ...isle.under.D, R: isle.D.R } }, chunks: new Map(), cavern: true }), K = { U, dark: 0, light: 1, rock: null, floor: floorMaterial(V), meshes: [], water: [], mats: [] };
    K.rock = rockMaterial(H.rock(), V);
    // (asked for once somebody comes near: it is some seconds' work)
    K.ask = () => { for (const [x, z] of caveBlocks(isle)) {
        const d = () => 200 + Math.hypot(V.at.x - isle.X - x, V.at.z - isle.Z - z);
        H.job({ what: "caverock", key: isle.key, x0: x, z0: z }, d).then(r => H.ready(() => { if (V.dead || !r || !r.idx.length) return; K.meshes.push(mesh(V, r, K.rock, "cave rock", 1)); }));
        H.job({ what: "cavefloor", key: isle.key, x0: x, z0: z }, d).then(r => H.ready(() => { if (V.dead || !r || !r.idx.length) return; K.meshes.push(mesh(V, r, K.floor, "cave floor", 2)); }));
    } K.ask = null; };
    // the river mirrors the dark, and what light there is
    const D = isle.under.D, C = isle.under.C; U.wmat = waterMaterial(U, { light: () => clamp(varying(attribute("aLit", "float")).div(uEye), 0, 1.5), mirror: caveMirror(V, V.U), sun: W => sunThrough(V, V.U, W) }); U.fmat = fallMaterial(U); K.mats.push(U.wmat, U.fmat);
    for (const r of C.rivers) { const m = riverMesh(U, r), p = m.geometry.attributes.position, l = new Float32Array(p.count); for (let i = 0; i < p.count; i++) l[i] = caveLight(isle.D, p.getX(i), p.getY(i), p.getZ(i)); m.geometry.setAttribute("aLit", new THREE.BufferAttribute(l, 1)); K.water.push(m); }
    const spray = sp => { const m = caveSpray(V, sp.cards); K.water.push(m); V.group.add(m); K.mats.push(m.material); };
    D.falls.forEach((f, i) => K.water.push(fallMesh(U, f, i, (m, then) => H.job(m, () => 300).then(r => H.ready(() => { if (!V.dead) then(r); })), spray)));
    K.beams = makeCaveLight(V, U.wmat, (x, y, z) => caveLight(isle.D, x, y, z));
    U.life = makeLife(U); U.finds = makeFinds(U);
    return K;
}
export function caveFrame(V, cam, t, dt, chunks) {
    const K = V.cave, x = cam.x - V.isle.X, z = cam.z - V.isle.Z, box = V.isle.C.cave.inBox(x, z, 900), inside = roofed(V.isle, x, cam.y, z), want = inside ? Math.max(0.045, caveLight(V.isle.D, x, cam.y, z)) : 1;
    K.light += (want - K.light) * Math.min(1, dt * 1.7 + (dt ? 0 : 1)); uEye.value = Math.max(0.05, K.light); uDay.value = 1 - V.U.night.value; K.dark = 1 - K.light;
    if (K.ask && V.near < 9000) K.ask();
    const near = box || V.near < 4500; for (const m of K.meshes) m.visible = near; for (const m of K.water) m.visible = near; for (const m of K.beams) m.visible = near;
    K.U.near = V.near; K.U.at.copy(cam); K.U.tick = V.tick; if (box || K.U.chunks.size) chunks(K.U, cam);
    lifeFrame(K.U, cam, t, dt); finderFrame(K.U, cam, t, dt);
}
export function redress(V, H) { const K = V.cave, m = rockMaterial(H.rock(), V); for (const me of K.meshes) if (me.material === K.rock) me.material = m; K.rock.dispose(); K.rock = m; }
export function dropCave(V) { const K = V.cave; dropLife(K.U); dropFinds(K.U); for (const m of [K.rock, K.floor, ...K.mats, ...K.beams.filter(b => b.material !== K.U.wmat).map(b => b.material)]) m.dispose(); for (const b of K.beams) b.geometry.dispose(); }
