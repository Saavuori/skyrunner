import { VIEW } from "../data/isleview.js";
import * as THREE from "three";
import { normalViewGeometry } from "three/tsl";
import { V3, noise, rng, smooth } from "../util.js";
import { landH, rwBlend } from "./islands.js";
import { TYPES } from "../data/islands.js";
import { canvas, canvasTex, lin, scene, std } from "../render/graphics.js";
import { SHORE } from "../render/sea.js";
import { landMat, terrainColor } from "./terrain.js";
import { buildRunway } from "./airfield.js";
import { splatWeights } from "./ground.js";
import { makeGrid } from "./scatter.js";
import { sceneryAdd } from "./scenery.js";
import { FL } from "./flora.js";
import { full, tierOf } from "../render/tier.js";

// ---------- vegetation ----------
function frondTexture() {
    const [c, g] = canvas(64, 256);
    g.lineCap = "round";
    for (let y = 8; y < 250; y += 3) {
        const t = y / 256, w = 30 * Math.sin(Math.PI * Math.min(1, t * 1.15)) + 2;
        g.strokeStyle = `rgb(${40 + 30 * t | 0},${95 + 40 * (1 - t) | 0},${30 + 10 * t | 0})`;
        g.lineWidth = 2.2;
        for (const s of [-1, 1]) { g.beginPath(); g.moveTo(32, y); g.quadraticCurveTo(32 + s * w * 0.5, y + 2, 32 + s * w, y + 12); g.stroke(); }
    }
    g.strokeStyle = "#7a7a3c"; g.lineWidth = 3; g.beginPath(); g.moveTo(32, 0); g.lineTo(32, 256); g.stroke();
    return canvasTex(c);
}
function leafTexture() {
    const [c, g] = canvas(128, 128), r = rng(3);
    g.fillStyle = "#8a8a8a"; g.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 900; i++) { const v = 90 + r() * 165 | 0; g.fillStyle = `rgb(${v},${v},${v})`; g.beginPath(); g.ellipse(r() * 128, r() * 128, 1.5 + r() * 3, 1 + r() * 2, r() * 3, 0, 6.3); g.fill(); }
    return canvasTex(c);
}
function palmGeometry() {
    const pos = [], uv = [], top = new V3(1.1, 8.4, 0);
    for (let f = 0; f < 10; f++) {
        const a = f / 10 * Math.PI * 2 + (f % 2) * 0.25, L = 3.4 + (f % 3) * 0.6, W = 1.1;
        const dir = new V3(Math.cos(a), 0, Math.sin(a)), side = new V3(-Math.sin(a), 0, Math.cos(a));
        const pt = (s, e) => { const w = W * Math.sin(Math.PI * Math.min(1, s * 1.1 + 0.05)); return top.clone().addScaledVector(dir, L * s).add(new V3(0, 1.0 * s - 2.6 * s * s - Math.abs(e) * w * 0.25, 0)).addScaledVector(side, e * w * 0.5); };
        const N = 6;
        for (let i = 0; i < N; i++) {
            const s0 = i / N, s1 = (i + 1) / N, q = [pt(s0, -1), pt(s0, 1), pt(s1, -1), pt(s1, 1)], u = [[0, s0], [1, s0], [0, s1], [1, s1]];
            for (const k of [0, 1, 2, 1, 3, 2]) { pos.push(q[k].x, q[k].y, q[k].z); uv.push(u[k][0], u[k][1]); }
        }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    g.computeVertexNormals();
    for (let i = 0, n = g.attributes.normal; i < n.count; i++) n.setY(i, Math.abs(n.getY(i)) + 0.6);   // fronds are lit from above whichever way they face
    return g;
}
const VEG = {};
VEG.trunkGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new V3(0, -0.5, 0), new V3(0.1, 3, 0), new V3(0.5, 6, 0), new V3(1.1, 8.5, 0)]), 10, 0.2, 6, false);
VEG.frondGeo = palmGeometry();
VEG.bushGeo = new THREE.SphereGeometry(1, 12, 9);
{ const p = VEG.bushGeo.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + (noise(x * 1.8 + y * 0.9 + 5, z * 1.8 - y * 0.7) - 0.5) * 0.55; p.setXYZ(i, x * k, y * k * 0.8 + 0.55, z * k); } VEG.bushGeo.computeVertexNormals(); }
const frondTex = frondTexture(), leafTex = leafTexture(); leafTex.repeat.set(3, 2);
VEG.trunkMat = std("#7d6a52", { roughness: 0.95 });
VEG.frondMat = new THREE.MeshStandardMaterial({ map: frondTex, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.75 });
// both sides of a frond are lit as its front: a leaf's underside glows in the sun too
VEG.frondMat.normalNode = normalViewGeometry;
VEG.bushMat = new THREE.MeshStandardMaterial({ map: leafTex, roughness: 0.95 });
const bushCols = ["#3f6b2a", "#4f7d31", "#355a24", "#5a8436", "#44702c"].map(lin);
// instanced meshes are culled by their geometry's bounds, so each island gets a geometry that shares the buffers but has its own bounds
function shareGeo(base, x, z, r) {
    const g = new THREE.BufferGeometry();
    for (const k in base.attributes) g.setAttribute(k, base.attributes[k]);
    if (base.index) g.setIndex(base.index);
    g.boundingSphere = new THREE.Sphere(new V3(x, 30, z), r);
    g.userData.shared = true;
    return g;
}
export let papis = [], socks = [];

function slopeY(is, x, z) { const dx = landH(is, x + 2, z) - landH(is, x - 2, z), dz = landH(is, x, z + 2) - landH(is, x, z - 2); return 4 / Math.hypot(dx, dz, 4); }
// The ground of a start island as it is drawn: buildLand()'s flat triangles, 8 to 12 m wide, which lie some 20 cm off landH()
// between their corners. What stands on it to be looked at from near by (the lizards, src/life/nearby.js) stands on this.
export function drawnH(is, x, z) {
    const D = is.mesh && is.drawn, half = D && D.size / 2, u = D && (x - is.x + half) / D.size * D.seg, v = D && (z - is.z + half) / D.size * D.seg;
    if (!D || !(u >= 0 && v >= 0 && u < D.seg && v < D.seg)) return landH(is, x, z);
    const i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, at = (q, w) => D.y[((j + w) * (D.seg + 1) + i + q) * 3 + 1], h10 = at(1, 0), h01 = at(0, 1);
    // (three's plane: each square cut from its corner (1, 0) to (0, 1))
    if (a + b <= 1) { const h = at(0, 0); return h + (h10 - h) * a + (h01 - h) * b; }
    const h = at(1, 1); return h + (h01 - h) * (1 - a) + (h10 - h) * (1 - b);
}
export function buildLand(is) {
    // a strip on an authored island: its ground and forest are drawn by world/epicland.js
    // (nothing at all marks one that nobody made)
    if (is.epic) { const grp = new THREE.Group(); if (!is.unmarked) grp.add(buildRunway(is, { groundColour: (VIEW[is.epic.key] || {}).strip || [86, 108, 58], stripLook: (VIEW[is.epic.key] || {}).stripLook, stripEdge: (VIEW[is.epic.key] || {}).stripEdge, sister: false, models: is.sub ? ["windsock"] : ["windsock", "fuel_tank"], lights: !is.sub })); scene.add(grp); is.mesh = grp; SHORE.dirty = true; return; }
    const hq = full(), size = is.R * 2.7, seg = Math.min(hq ? 200 : 140, Math.round(size / (hq ? 8.5 : 12)));
    const g = new THREE.PlaneGeometry(size, size, seg, seg);
    g.rotateX(-Math.PI / 2);
    const p = g.attributes.position, col = new Float32Array(p.count * 3), c = new THREE.Color();
    for (let i = 0; i < p.count; i++) p.setY(i, landH(is, p.getX(i) + is.x, p.getZ(i) + is.z));
    g.computeVertexNormals();
    const nrm = g.attributes.normal;
    for (let i = 0; i < p.count; i++) terrainColor(is, p.getY(i), nrm.getY(i), p.getX(i) + is.x, p.getZ(i) + is.z, c).toArray(col, i * 3);
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    // the ground textures' weights (world/ground.js), for when they arrive
    const wa = new Float32Array(p.count * 4), wb = new Float32Array(p.count * 2), w = new Float32Array(6);
    for (let i = 0; i < p.count; i++) { splatWeights(is, p.getY(i), nrm.getY(i), p.getX(i) + is.x, p.getZ(i) + is.z, w); wa.set(w.subarray(0, 4), i * 4); wb.set(w.subarray(4, 6), i * 2); }
    g.setAttribute("splatA", new THREE.BufferAttribute(wa, 4));
    g.setAttribute("splatB", new THREE.BufferAttribute(wb, 2));
    const grp = new THREE.Group(), m = new THREE.Mesh(g, landMat);
    m.position.set(is.x, 0, is.z); m.receiveShadow = true; is.drawn = { y: p.array, seg, size };
    m.layers.enable(1);
    SHORE.dirty = true;
    grp.add(m);
    // palms along the coast, broadleaf trees inland; none on or near the airfield
    const r = rng(Math.floor(is.seed * 1000) + 17), palms = [], bushes = [];
    const T = TYPES[is.type] || {}, kP = T.palms ?? 1, kB = T.bushes ?? 1;
    const nP = Math.round((hq ? 300 : 130) * (is.R / 560) ** 2 * kP), nB = Math.round((hq ? 360 : 150) * (is.R / 560) ** 2 * kB);
    for (let i = 0; i < 4000 && (palms.length < nP || bushes.length < nB); i++) {
        const a = r() * Math.PI * 2, d = Math.sqrt(r()) * is.R * 1.05, x = is.x + Math.cos(a) * d, z = is.z + Math.sin(a) * d, h = landH(is, x, z);
        if (h < 1.6 || h > (is.plateau ? is.plateau + 20 : is.cone ? 30 : 85) || (is.rw && rwBlend(is.rw, x, z) < 0.999)) continue;
        if (slopeY(is, x, z) < 0.8) continue;
        if ((h < 22 || is.type === "atoll") && palms.length < nP && r() < (h < 9 ? 0.95 : 0.4)) palms.push([x, h, z, 0.75 + r() * 0.55, r() * 6.28, (r() - 0.5) * 0.2]);
        else if (h > 5 && bushes.length < nB) bushes.push([x, h, z, 2 + r() * 3.2, r() * 6.28, r()]);
    }
    const dm = new THREE.Object3D(), R = is.R * 1.2 + 20;
    const tr = new THREE.InstancedMesh(shareGeo(VEG.trunkGeo, is.x, is.z, R), VEG.trunkMat, palms.length), fr = new THREE.InstancedMesh(shareGeo(VEG.frondGeo, is.x, is.z, R), VEG.frondMat, palms.length);
    palms.forEach(([x, h, z, s, rot, lean], i) => { dm.position.set(x, h, z); dm.scale.setScalar(s); dm.rotation.set(lean, rot, 0); dm.updateMatrix(); tr.setMatrixAt(i, dm.matrix); fr.setMatrixAt(i, dm.matrix); });
    tr.castShadow = fr.castShadow = true; fr.receiveShadow = true;
    const bu = new THREE.InstancedMesh(shareGeo(VEG.bushGeo, is.x, is.z, R), VEG.bushMat, bushes.length);
    bushes.forEach(([x, h, z, s, rot, k], i) => { dm.position.set(x, h - 0.4, z); dm.scale.set(s, s * (0.8 + k * 0.5), s); dm.rotation.set(0, rot, 0); dm.updateMatrix(); bu.setMatrixAt(i, dm.matrix); bu.setColorAt(i, bushCols[Math.floor(k * bushCols.length)]); });
    bu.castShadow = bu.receiveShadow = true;
    // an island with no palms (or no bushes) adds no empty instanced meshes: an empty one has no colours for the shared shader
    if (palms.length) grp.add(tr, fr);
    if (bushes.length) grp.add(bu);
    // bounds from every instance, before vegFrame draws fewer of them
    for (const m of [tr, fr, bu]) { m.computeBoundingSphere(); m.userData.n = m.count; }
    is.veg = [tr, fr, bu];
    if (is.rw) grp.add(buildRunway(is));
    scene.add(grp);
    is.mesh = grp; is.ground = m;
    // the Blender scenery (world/scenery.js), placed from the same height grid, in the background
    sceneryAdd(is, makeGrid(is, size, seg, p, nrm));
}

// Far forests are thinned: an island whose nearest shore is 1 km off draws all its trees and bushes, one 4 km
// or more off 40% of them. They were placed in random order, so drawing the first few spreads them evenly
// and no single tree stands out as it comes and goes. Vegetation is most of the triangles in a frame.
// Palm trunks (20 cm thick) are dropped beyond 2.5 km, where they are less than a tenth of a pixel; the fronds stay.
// An airfield's detail (paint, buildings, PAPI, the parked plane: airfield.js) is dropped beyond FAR_DETAIL, where
// a hangar is a speck in the haze; its runway surface and lights stay.
export const FAR_DETAIL = { high: 7000, balanced: 5000 };
export function vegFrame(islands, cx, cz) {
    const far = tierOf(FAR_DETAIL, "airfields");
    for (const is of islands) {
        if (is.veg) {
            const d = Math.hypot(cx - is.x, cz - is.z) - is.R * 1.2, f = 1 - 0.6 * smooth(1000, 4000, d);
            for (const m of is.veg) m.count = Math.ceil(m.userData.n * f);
            is.veg[0].visible = d < 2500;
            // once the island's Blender plants are in (world/flora.js), the procedural ones go
            if (FL.on && is.flora) for (const m of is.veg) m.visible = false;
        }
        if (is.detail) is.detail.visible = Math.hypot(cx - is.rw.x, cz - is.rw.z) < far;
    }
}

// other modules can read these, but only this one can assign them: they go through these setters
export function setPapis(v) { papis = v; }
export function setSocks(v) { socks = v; }
