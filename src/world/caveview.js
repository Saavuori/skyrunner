import * as THREE from "three";
import { attribute, cameraViewMatrix, clamp, float, mix, normalWorldGeometry, normalize, positionWorld, smoothstep, texture, varying, vec3, vec4 } from "three/tsl";
import { uniform } from "../render/uniforms.js";
import { noiseTex } from "../render/sea.js";
import { SHADOWS } from "../render/sky.js";
import { fallMesh, fallMaterial, riverMesh, waterMaterial } from "../render/inland.js";
import { caveBlocks, caveLight } from "./cavegen.js";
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
const bounce = (m, albedo, lit) => { m.emissiveNode = albedo.mul(vec3(0.72, 0.92, 1)).mul(lit.mul(0.9).add(0.075)).mul(smoothstep(0.98, 0.7, lit)).div(uEye.max(0.16)).mul(uDay.mul(0.27).add(0.035)); return m; };
// (Low draws no shadow of the roof: there the sun counts for little under it)
const sunny = V => SHADOWS.csm ? 1 : 0.4;
function rockMaterial(m, V) {
    const lit = varying(attribute("aLit", "float")), k = clamp(lit.div(uEye), 0, 2.6).mul(mix(float(sunny(V)), float(1), smoothstep(0.97, 1, lit)));
    const own = m.colorNode.rgb; m.colorNode = vec4(own.mul(k), 1); return bounce(m, own, lit);
}
function floorMaterial(V) {
    const m = new THREE.MeshStandardNodeMaterial({ metalness: 0, roughness: 0.92 }), P = positionWorld.xz, n = (k, ch = "r", o = 0) => texture(noiseTex, P.div(k).add(o))[ch], a = varying(attribute("aLit", "vec2")), lit = a.x, wet = smoothstep(0.1, 0.6, a.y), up = normalize(normalWorldGeometry).y;
    const stone = n(1.9).mul(0.5).add(n(0.62, "g").mul(0.5)), gravel = mix(vec3(0.075, 0.07, 0.062), vec3(0.27, 0.255, 0.225), stone).mul(n(31, "g").mul(0.35).add(0.8)), moss = mix(vec3(0.03, 0.055, 0.018), vec3(0.085, 0.13, 0.036), n(4.3).mul(0.6).add(n(1.1, "g").mul(0.4)));
    const green = smoothstep(0.24, 0.5, lit.add(n(17, "g").sub(0.5).mul(0.35))).mul(smoothstep(0.6, 0.85, up)).mul(wet.oneMinus());
    const own = mix(mix(gravel, vec3(0.05, 0.045, 0.036), wet.mul(0.75)), moss, green); m.colorNode = vec4(own.mul(clamp(lit.div(uEye), 0, 2.6).mul(sunny(V))), 1); bounce(m, own, lit); m.roughnessNode = mix(float(0.92), float(0.35), wet);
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
    const D = isle.under.D, C = isle.under.C; U.wmat = waterMaterial(U, W => clamp(varying(attribute("aLit", "float")).div(uEye), 0, 1.6)); U.fmat = fallMaterial(U); K.mats.push(U.wmat, U.fmat);
    for (const r of C.rivers) { const m = riverMesh(U, r), p = m.geometry.attributes.position, l = new Float32Array(p.count); for (let i = 0; i < p.count; i++) l[i] = caveLight(isle.D, p.getX(i), p.getY(i), p.getZ(i)); m.geometry.setAttribute("aLit", new THREE.BufferAttribute(l, 1)); K.water.push(m); }
    D.falls.forEach((f, i) => K.water.push(fallMesh(U, f, i, (m, then) => H.job(m, () => 300).then(r => H.ready(() => { if (!V.dead) then(r); })))));
    U.life = makeLife(U); U.finds = makeFinds(U);
    return K;
}
export function caveFrame(V, cam, t, dt, chunks) {
    const K = V.cave, x = cam.x - V.isle.X, z = cam.z - V.isle.Z, box = V.isle.C.cave.inBox(x, z, 900), inside = roofed(V.isle, x, cam.y, z), want = inside ? Math.max(0.045, caveLight(V.isle.D, x, cam.y, z)) : 1;
    K.light += (want - K.light) * Math.min(1, dt * 1.7 + (dt ? 0 : 1)); uEye.value = Math.max(0.05, K.light); uDay.value = 1 - V.U.night.value; K.dark = 1 - K.light;
    if (K.ask && V.near < 9000) K.ask();
    const near = box || V.near < 4500; for (const m of K.meshes) m.visible = near; for (const m of K.water) m.visible = near;
    K.U.near = V.near; K.U.at.copy(cam); K.U.tick = V.tick; if (box || K.U.chunks.size) chunks(K.U, cam);
    lifeFrame(K.U, cam, t, dt); finderFrame(K.U, cam, t, dt);
}
export function redress(V, H) { const K = V.cave, m = rockMaterial(H.rock(), V); for (const me of K.meshes) if (me.material === K.rock) me.material = m; K.rock.dispose(); K.rock = m; }
export function dropCave(V) { const K = V.cave; dropLife(K.U); dropFinds(K.U); for (const m of [K.rock, K.floor, ...K.mats]) m.dispose(); }
