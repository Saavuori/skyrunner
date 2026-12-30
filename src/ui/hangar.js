import * as THREE from "three";
import { $, V3, clamp, rng } from "../util.js";
import { LIGHT_UNIT, camera, canvas, canvasTex, glowTex, lin, phys, renderer, scene, std, tileNoise } from "../render/graphics.js";
import { PM, discMat, plane } from "../plane/model.js";
import { REST, poseAircraft, showCockpit } from "../plane/aircraft.js";
import { drawFrame } from "../render/post.js";
import { OUT, mirrorRoom } from "../render/sky.js";
import { dressPlane, dressed } from "../plane/upgrades.js";
import { save, spanOf } from "../progress.js";
import { frameOf } from "../plane/frame.js";
import { rideHeight } from "../flight/physics.js";
import { state } from "../game.js";
import { htab, lookChip } from "./hub.js";
import { _c, _l, fitView, setViewW, viewH, viewW } from "../main.js";

// ---------- the hangar: the island stop, with the plane under work lights ----------
// A scene of its own; the plane moves into it when the ground operations hub opens (ui/hub.js) and back out when it closes.
const hs = new THREE.Scene();
OUT.scenes.push(hs);
hs.background = lin("#15191d");
const HG = { R: 16, L: 40, yaw: Math.PI - 0.45 };
const room = new THREE.Scene();
{
    // reflections: a dim room with bright lamps overhead and daylight through the door
    const add = (geo, rgb, x, y, z) => { const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: new THREE.Color(...rgb), side: THREE.DoubleSide })); m.position.set(x, y, z); room.add(m); return m; };
    add(new THREE.BoxGeometry(34, 14, 40), [0.1, 0.105, 0.11], 0, 5, 0);
    for (const z of [-8, 0, 8]) add(new THREE.PlaneGeometry(5, 1.4), [7, 6.5, 5.8], 0, 10.5, z).rotation.x = Math.PI / 2;
    add(new THREE.PlaneGeometry(22, 8.5), [3.2, 3.6, 4.2], 0, 3.2, 19.8);
    add(new THREE.PlaneGeometry(34, 40), [0.28, 0.28, 0.27], 0, -1.4, 0).rotation.x = -Math.PI / 2;
    const pm = new THREE.PMREMGenerator(renderer);
    hs.environment = pm.fromScene(room, 0.03).texture;
    pm.dispose();
}
function hangarFloorTexture() {
    const W = 512, H = 640, M = 16, [c, g] = canvas(W, H), [nc, ng] = canvas(128, 128), n = tileNoise(128, [[8, 0.45], [32, 0.35], [64, 0.2]], 33), img = ng.createImageData(128, 128);
    for (let i = 0; i < n.length; i++) { const v = 150 + (n[i] - 0.5) * 60; img.data[i * 4] = v; img.data[i * 4 + 1] = v; img.data[i * 4 + 2] = v - 3; img.data[i * 4 + 3] = 255; }
    ng.putImageData(img, 0, 0);
    g.fillStyle = g.createPattern(nc, "repeat"); g.fillRect(0, 0, W, H);
    const X = x => (x + 16) * M, Y = z => (z + 20) * M, r = rng(77);
    // oil stains, expansion joints
    for (let k = 0; k < 14; k++) { const x = X((r() - 0.5) * 18), y = Y((r() - 0.5) * 22), rad = 10 + r() * 34, gr = g.createRadialGradient(x, y, 0, x, y, rad); gr.addColorStop(0, "rgba(40,36,30,0.28)"); gr.addColorStop(1, "rgba(40,36,30,0)"); g.fillStyle = gr; g.fillRect(x - rad, y - rad, rad * 2, rad * 2); }
    g.strokeStyle = "rgba(30,30,30,0.35)"; g.lineWidth = 1;
    for (let x = -16; x <= 16; x += 4) { g.beginPath(); g.moveTo(X(x), 0); g.lineTo(X(x), H); g.stroke(); }
    for (let z = -20; z <= 20; z += 4) { g.beginPath(); g.moveTo(0, Y(z)); g.lineTo(W, Y(z)); g.stroke(); }
    // the parking circle and the lead-in line from the door
    g.fillStyle = "rgba(20,24,28,0.16)"; g.beginPath(); g.arc(X(0), Y(0), 7.6 * M, 0, Math.PI * 2); g.fill();
    g.strokeStyle = "#e8b520"; g.lineWidth = 0.16 * M; g.beginPath(); g.arc(X(0), Y(0), 7.6 * M, 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.moveTo(X(0), Y(20)); g.lineTo(X(0), Y(7.6)); g.stroke();
    g.strokeStyle = "rgba(255,255,255,0.7)"; g.lineWidth = 0.06 * M; g.beginPath(); g.arc(X(0), Y(0), 7.25 * M, 0, Math.PI * 2); g.stroke();
    // hazard bands along the walls
    for (const sgn of [-1, 1]) {
        const x0 = X(sgn * 13.6) - 0.5 * M; g.fillStyle = "#e8b520"; g.fillRect(x0, 0, M, H);
        g.save(); g.beginPath(); g.rect(x0, 0, M, H); g.clip(); g.fillStyle = "#222";
        for (let y = -M; y < H + M; y += M) { g.beginPath(); g.moveTo(x0, y); g.lineTo(x0 + M, y - M * 0.5); g.lineTo(x0 + M, y); g.lineTo(x0, y + M * 0.5); g.fill(); }
        g.restore();
    }
    return canvasTex(c, true, false);
}
function backWallTexture() {
    const [c, g] = canvas(1024, 1024);
    g.fillStyle = "#5d646c"; g.fillRect(0, 0, 1024, 512);
    g.strokeStyle = "rgba(0,0,0,0.25)"; g.lineWidth = 2;
    for (let x = 0; x < 1024; x += 64) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 512); g.stroke(); }
    // banner
    g.fillStyle = "#b5261d"; g.fillRect(232, 250, 560, 112);
    g.fillStyle = "#d9a13a"; g.fillRect(232, 362, 560, 8);
    g.fillStyle = "#fff"; g.textAlign = "center"; g.textBaseline = "middle";
    g.font = "bold 66px Arial, Helvetica, sans-serif"; g.fillText("FARWING", 512, 296);
    g.font = "bold 24px Arial, Helvetica, sans-serif"; g.fillText("ISLAND AIR CARGO", 512, 342);
    // pegboard with tools
    g.fillStyle = "#8a6c4a"; g.fillRect(150, 398, 230, 100);
    g.fillStyle = "rgba(0,0,0,0.35)"; for (let y = 406; y < 498; y += 12) for (let x = 158; x < 380; x += 12) g.fillRect(x, y, 2, 2);
    g.strokeStyle = "#2a2c2f"; g.lineWidth = 6; g.lineCap = "round";
    for (const [x, l] of [[180, 60], [208, 44], [236, 70], [264, 52], [292, 40], [320, 64], [348, 48]]) { g.beginPath(); g.moveTo(x, 412); g.lineTo(x, 412 + l); g.stroke(); g.beginPath(); g.arc(x, 412, 6, 0, Math.PI * 2); g.stroke(); }
    // a poster of the next upgrades
    g.fillStyle = "#e9e6df"; g.fillRect(700, 400, 120, 92); g.fillStyle = "#b5261d"; g.fillRect(700, 400, 120, 18);
    g.fillStyle = "#555"; for (let k = 0; k < 5; k++) g.fillRect(712, 428 + k * 12, 70 + (k * 37) % 30, 5);
    return canvasTex(c, true, false);
}
function crateTexture() {
    const [c, g] = canvas(128, 128);
    g.fillStyle = "#b8874e"; g.fillRect(0, 0, 128, 128);
    g.strokeStyle = "rgba(60,36,14,0.55)"; g.lineWidth = 2;
    for (let y = 0; y < 128; y += 21) { g.beginPath(); g.moveTo(0, y); g.lineTo(128, y); g.stroke(); }
    g.fillStyle = "#8d6234"; g.fillRect(0, 0, 128, 12); g.fillRect(0, 116, 128, 12); g.fillRect(0, 0, 12, 128); g.fillRect(116, 0, 12, 128);
    g.fillStyle = "rgba(30,20,10,0.8)"; g.textAlign = "center"; g.font = "bold 15px Arial, Helvetica, sans-serif";
    g.fillText("FARWING", 64, 58); g.font = "bold 20px Arial, Helvetica, sans-serif"; g.fillText("50 KG", 64, 84);
    return canvasTex(c, true, false);
}
const crates = [];
{
    const R = HG.R, L = HG.L, add = (geo, m, x, y, z, shadow = true, parent = hs) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = shadow; o.receiveShadow = true; parent.add(o); return o; };
    const floor = new THREE.PlaneGeometry(2 * R, L); floor.rotateX(-Math.PI / 2);
    add(floor, std("#ffffff", { map: hangarFloorTexture(), roughness: 0.42 }), 0, 0, 0, false);
    // corrugated arch, steel frames
    const [cc, cg] = canvas(4, 32);
    for (let y = 0; y < 32; y++) { const v = 150 + 70 * Math.sin(y / 32 * Math.PI * 2) | 0; cg.fillStyle = `rgb(${v},${v + 3},${v + 6})`; cg.fillRect(0, y, 4, 1); }
    const corr = canvasTex(cc); corr.repeat.set(1, 90);
    const shell = add(new THREE.CylinderGeometry(R, R, L, 48, 1, true, 0, Math.PI).rotateX(Math.PI / 2).rotateZ(Math.PI / 2), std("#d2d6da", { map: corr, metalness: 0.45, roughness: 0.48, side: THREE.BackSide }), 0, 0, 0, false);
    shell.scale.y = 0.8;
    const steel = std("#59606a", { metalness: 0.6, roughness: 0.45 });
    for (let z = -18; z <= 18; z += 6) add(new THREE.TorusGeometry(R - 0.14, 0.14, 6, 40, Math.PI), steel, 0, 0, z, false).scale.y = 0.8;
    const back = add(new THREE.CircleGeometry(R, 48, 0, Math.PI), std("#ffffff", { map: backWallTexture(), roughness: 0.85 }), 0, 0, -L / 2, false); back.scale.y = 0.8;
    // the front wall around a wide door, with daylight outside
    const sh = new THREE.Shape(); sh.moveTo(-R, 0); sh.absellipse(0, 0, R, R * 0.8, Math.PI, 0, true); sh.lineTo(11, 0); sh.lineTo(11, 8.6); sh.lineTo(-11, 8.6); sh.lineTo(-11, 0); sh.lineTo(-R, 0);
    add(new THREE.ShapeGeometry(sh, 24), std("#c9cdd1", { metalness: 0.3, roughness: 0.6, side: THREE.DoubleSide }), 0, 0, L / 2, false);
    for (const sgn of [-1, 1]) add(new THREE.BoxGeometry(0.4, 8.6, 0.5), steel, sgn * 11.2, 4.3, L / 2, false);
    const [dc, dg] = canvas(8, 128), dgr = dg.createLinearGradient(0, 0, 0, 128);
    dgr.addColorStop(0, "#9fc8ec"); dgr.addColorStop(0.62, "#eaf4fb"); dgr.addColorStop(0.66, "#7fb2c9"); dgr.addColorStop(0.72, "#c9d0cf"); dgr.addColorStop(1, "#e2e0da");
    dg.fillStyle = dgr; dg.fillRect(0, 0, 8, 128);
    const day = new THREE.MeshBasicMaterial({ map: canvasTex(dc, true, false) }); day.color.setScalar(1.8);
    const out = add(new THREE.PlaneGeometry(26, 12), day, 0, 5, L / 2 + 0.05, false); out.rotation.y = Math.PI;
    // hanging lamps
    const shade = std("#2e4637", { metalness: 0.4, roughness: 0.5, side: THREE.DoubleSide }), bulb = new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 2.85, 2.5) });
    for (const z of [-8, 0, 8]) {
        add(new THREE.CylinderGeometry(0.22, 0.85, 0.55, 20, 1, true), shade, 0, 9.6, z, false);
        const b = add(new THREE.CircleGeometry(0.7, 20), bulb, 0, 9.36, z, false); b.rotation.x = Math.PI / 2;
        add(new THREE.CylinderGeometry(0.015, 0.015, 3, 4), steel, 0, 11.3, z, false);
    }
    // a workbench, a tool chest, oil drums, spare tyres and a ladder
    const wood = std("#8a6a45", { roughness: 0.7 }), toolRed = phys("#b5261d", { roughness: 0.35 });
    add(new THREE.BoxGeometry(5, 0.1, 1.1), wood, -7, 0.95, -19);
    for (const x of [-9.3, -4.7]) for (const z of [-19.4, -18.6]) add(new THREE.BoxGeometry(0.08, 0.95, 0.08), steel, x, 0.47, z);
    add(new THREE.BoxGeometry(0.5, 0.3, 0.3), steel, -5.4, 1.15, -19);
    const chest = add(new THREE.BoxGeometry(1.5, 1.1, 0.65), toolRed, -12, 0.6, -17.5);
    for (let k = 0; k < 5; k++) add(new THREE.BoxGeometry(1.3, 0.02, 0.02), PM.metal, 0, -0.42 + k * 0.2, 0.34, false, chest);
    [["#2d5f9a", 10.8, -16], ["#b5261d", 11.6, -16.4], ["#3d7f4a", 11.1, -15.2]].forEach(([c, x, z]) => { const d = add(new THREE.CylinderGeometry(0.3, 0.3, 0.9, 20), phys(c, { roughness: 0.4 }), x, 0.45, z); for (const y of [-0.3, 0.3]) add(new THREE.TorusGeometry(0.3, 0.02, 6, 20), steel, 0, y, 0, false, d).rotation.x = Math.PI / 2; });
    for (let k = 0; k < 3; k++) add(new THREE.TorusGeometry(0.42, 0.16, 10, 24).rotateX(Math.PI / 2), PM.tyre, -12.4, 0.16 + k * 0.32, 4);
    const ladder = new THREE.Group(); ladder.position.set(12.3, 0, -6); ladder.rotation.set(0, -0.4, 0.12); hs.add(ladder);
    const yel = std("#e8b520", { roughness: 0.5 });
    for (const x of [-0.25, 0.25]) add(new THREE.BoxGeometry(0.06, 3.2, 0.06), yel, x, 1.6, 0, true, ladder);
    for (let k = 0; k < 9; k++) add(new THREE.BoxGeometry(0.5, 0.04, 0.05), yel, 0, 0.3 + k * 0.33, 0, true, ladder);
    // a pallet for the cargo you pick
    const pallet = new THREE.Group(); pallet.position.set(-7, 0, 5); pallet.rotation.y = 0.3; hs.add(pallet);
    add(new THREE.BoxGeometry(1.8, 0.14, 1.8), wood, 0, 0.07, 0, true, pallet);
    const cm = std("#ffffff", { map: crateTexture(), roughness: 0.8 }), cgeo = new THREE.BoxGeometry(0.8, 0.8, 0.8);
    for (let i = 0; i < 8; i++) { const m = add(cgeo, cm, (i % 2 - 0.5) * 0.86, 0.55 + Math.floor(i / 4) * 0.81, ((i >> 1) % 2 - 0.5) * 0.86, true, pallet); m.rotation.y = (i * 0.37) % 0.12; m.visible = false; crates.push(m); }
    // light: a big work lamp overhead that casts the plane's shadow, sky light, daylight from the door
    const spot = new THREE.SpotLight(lin("#fff3df"), 2.6 * LIGHT_UNIT, 60, 0.8, 0.55, 0);
    // a 2048 map and a soft edge: the plane shadows itself (wing on cabin, tail on fuselage) without stair-steps
    spot.position.set(1.5, 12, 2); spot.castShadow = true; spot.shadow.mapSize.set(2048, 2048); spot.shadow.bias = -0.0003; spot.shadow.normalBias = 0.02; spot.shadow.radius = 4; spot.shadow.camera.near = 4; spot.shadow.camera.far = 30;
    // daylight from the door, which shades the side of the plane away from it (no shadow of its own: the lamp's is the one)
    const doorLight = new THREE.DirectionalLight(lin("#e8f2ff"), 0.9 * LIGHT_UNIT); doorLight.position.set(0, 6, 30);
    const fill = new THREE.PointLight(lin("#ffd9a8"), 0.5 * LIGHT_UNIT, 40, 0); fill.position.set(-8, 7, -12);
    hs.add(spot, spot.target, doorLight, new THREE.HemisphereLight(lin("#dbe6f0"), lin("#5a5650"), 0.55 * LIGHT_UNIT), fill);
}
export const setCrates = n => crates.forEach((c, i) => c.visible = i < n);
// the camera circles the plane; an upgrade being looked at brings it to that part
export const FOCUS = {
    all: { at: [0, 0.1, 0.4], el: 0.26, az: 0.75 },
    engine: { at: [0, -0.1, -3.0], d: 4.6, el: 0.14, az: 0.95 },
    eff: { at: [0, -0.05, -3.9], d: 4.2, el: 0.1, az: 0.35 },
    tank: { at: [4.2, 0.6, -0.5], span: true, d: 6.2, el: 0.32, az: -0.8 },
    wing: { at: [2.9, 0.8, -0.4], span: true, d: 7.5, el: 0.85, az: -0.35 },
    gear: { at: [1.0, -1.0, -0.7], d: 5.2, el: 0.07, az: -1.2 },
    hold: { at: [0, -0.7, 0.3], d: 6.0, el: 0.05, az: 1.5 },
    floats: { at: [0, -1.3, -0.5], d: 9.5, el: 0.12, az: 1.0 },
    // the Cargo tab shows the plane with the crates you are loading on the pallet beside it
    cargo: { world: [-3.4, 0.9, 2.2], d: 12, el: 0.3, azW: -0.3 },
};
export const orbit = { az: 0, el: 0.3, dist: 14, tgt: new V3(), seek: true, drag: null, idle: 0 };
export let focus = null, preview = false, boughtT = 0, hintT = 0, projKey = "";
const shot = () => focus || (htab === "cargo" ? "cargo" : "all");
// (an aircraft of another shape has its own: plane/frame.js)
const focusOf = id => { const F = frameOf(save.plane).focus; return F && F[id] || FOCUS[id]; };
const focusPoint = (id, out) => { const f = focusOf(id || "all"), span = spanOf(dressed); return f.world ? out.set(...f.world) : out.set(f.at[0] * (f.span ? span : 1), f.at[1], f.at[2]).applyMatrix4(plane.matrixWorld); };
// the flying boat's wings folded back along its tail, or spread, over a few seconds (only here)
let wantFold = 0, foldT = 0;
export const folding = () => wantFold > 0.5;
export function foldWings(on) { wantFold = on ? 1 : 0; }
export function enterHangar() {
    hs.add(plane); mirrorRoom(room);
    plane.position.set(0, Math.max(1.45, -(frameOf(save.plane).tyre || 0)), 0); plane.rotation.set(0, HG.yaw, 0); plane.updateMatrixWorld(true);
    // the parts at rest, the propeller still
    discMat.opacity = 0; wantFold = foldT = REST.fold = 0; poseAircraft(REST, 0); showCockpit(false);
    focus = null; preview = false; boughtT = 0; hintT = 7;
    Object.assign(orbit, { az: HG.yaw + Math.PI + FOCUS.all.az + 0.9, el: 0.42, dist: 19, seek: true, drag: null, idle: 0 });
    focusPoint(null, orbit.tgt);
}
export function leaveHangar() {
    mirrorRoom(null); scene.add(plane); wantFold = foldT = REST.fold = 0;
    focus = null; preview = false; dressPlane();
    camera.clearViewOffset(); projKey = ""; setViewW(0); fitView();
}
renderer.domElement.addEventListener("pointerdown", e => { if (state !== "hangar") return; orbit.drag = { id: e.pointerId, x: e.clientX, y: e.clientY }; orbit.seek = false; orbit.idle = 0; if (hintT > 0) { hintT = 0; lookChip(); } });
addEventListener("pointermove", e => { const d = orbit.drag; if (!d || d.id !== e.pointerId) return; orbit.az -= (e.clientX - d.x) * 0.008; orbit.el = clamp(orbit.el + (e.clientY - d.y) * 0.005, 0.02, 1.25); d.x = e.clientX; d.y = e.clientY; });
for (const ev of ["pointerup", "pointercancel"]) addEventListener(ev, e => { if (orbit.drag && orbit.drag.id === e.pointerId) orbit.drag = null; });
const sparks = [];
export function sparkle(id) {
    const at = focusPoint(id, new V3());
    for (let i = 0; i < 30; i++) {
        const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: lin(i % 3 ? "#ffd24a" : "#ffffff"), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
        s.position.copy(at).add(new V3((Math.random() - 0.5) * 1.6, (Math.random() - 0.5) * 0.8, (Math.random() - 0.5) * 1.6));
        s.userData = { v: new V3((Math.random() - 0.5) * 2.2, 0.6 + Math.random() * 1.8, (Math.random() - 0.5) * 2.2), life: 0.8 + Math.random() * 0.7, t: 0 };
        hs.add(s); sparks.push(s);
    }
}
export function hangarFrame(dt) {
    // the camera's centre sits in the part of the screen the panel leaves free
    const W = viewW, H = viewH, card = $("hangarCard"), port = W < H;
    const fw = port ? W : Math.max(160, W - card.offsetWidth), fh = port ? Math.max(140, H - card.offsetHeight) : H, key = [W, H, fw, fh].join();
    if (key !== projKey) { projKey = key; camera.fov = port ? 50 : 46; camera.aspect = fw / fh; camera.setViewOffset(fw, fh, 0, 0, W, H); }
    // (it stands higher with floats fitted, or looked at)
    plane.position.y = rideHeight(dressed.floats || 0);
    if (frameOf(save.plane).tyre) { const s = clamp(wantFold - foldT, -dt / 3.2, dt / 3.2); foldT = clamp(foldT + s, 0, 1); REST.fold = foldT * foldT * (3 - 2 * foldT); poseAircraft(REST, 0); }
    plane.updateMatrixWorld(true);
    const id = shot(), f = focusOf(id), k = 1 - Math.exp(-dt * 3.2);
    orbit.tgt.lerp(focusPoint(id, _l), k);
    orbit.dist += ((f.d || (port ? 15.5 : 14.5)) - orbit.dist) * k;
    if (orbit.seek) {
        const want = f.azW !== undefined ? f.azW : HG.yaw + Math.PI + f.az, da = Math.atan2(Math.sin(want - orbit.az), Math.cos(want - orbit.az));
        orbit.az += da * k; orbit.el += (f.el - orbit.el) * k;
        if (Math.abs(da) < 0.005 && Math.abs(f.el - orbit.el) < 0.005) orbit.seek = false;
    } else if (id === "all" && !orbit.drag && (orbit.idle += dt) > 4) orbit.az += dt * 0.06;
    _c.set(Math.sin(orbit.az) * Math.cos(orbit.el), Math.sin(orbit.el), Math.cos(orbit.az) * Math.cos(orbit.el)).multiplyScalar(orbit.dist).add(orbit.tgt);
    // stay inside the building: within the walls and under the curve of the roof
    const r = Math.hypot(_c.x, _c.z); if (r > 14.5) { _c.x *= 14.5 / r; _c.z *= 14.5 / r; }
    _c.y = clamp(_c.y, 0.35, 0.8 * Math.sqrt(Math.max(0, 15.4 ** 2 - _c.x * _c.x)) - 0.8);
    camera.position.copy(_c); camera.up.set(0, 1, 0); camera.lookAt(orbit.tgt);
    for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i], u = s.userData, q = (u.t += dt) / u.life;
        s.position.addScaledVector(u.v, dt); u.v.y -= dt * 1.6;
        s.material.opacity = 1 - q; s.scale.setScalar(0.4 * (1 - q * 0.5));
        if (q >= 1) { hs.remove(s); s.material.dispose(); sparks.splice(i, 1); }
    }
    if (boughtT > 0 && (boughtT -= dt) <= 0) lookChip();
    if (hintT > 0 && (hintT -= dt) <= 0) lookChip();
    drawFrame(hs, camera);
}

// other modules can read these, but only this one can assign them: they go through these setters
export function setFocus(v) { focus = v; }
export function setPreview(v) { preview = v; }
export function setBoughtT(v) { boughtT = v; }
export function setProjKey(v) { projKey = v; }
