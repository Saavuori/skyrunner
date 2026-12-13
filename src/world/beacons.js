import * as THREE from "three";
import { landH, rwElevAt } from "./islands.js";
import { SURF } from "./jobs.js";
import { lin, scene } from "../render/graphics.js";

// ---------- finding the next airstrip and its direction from far away ----------
// the end to land on: into the wind; in calm air, the end that faces the island you came from
// on a strip that slopes by more than about 1%, in wind up to 8 kt, the slope decides: land uphill, take off downhill
export function takeoffSense(rw, t, w) {
    const wx = -Math.sin(w.from), wz = Math.cos(w.from);
    return slopeRules(rw, w) ? -Math.sign(rw.slope) : w.spd > 2.5 ? (rw.dx * wx + rw.dz * wz <= 0 ? 1 : -1) : (t.x - rw.x) * rw.dx + (t.z - rw.z) * rw.dz >= 0 ? 1 : -1;
}
// what to know about a strip, landing in direction s: its surface and which way it slopes
export function stripText(rw, s, short) {
    const S = SURF[rw.surf] || SURF.paved, g = (rw.slope || 0) * s, pc = Math.round(Math.abs(g) * 100);
    const ft = Math.round(rw.elev * 3.28 / 10) * 10, high = rw.elev > 20;
    if (short) return [rw.surf !== "paved" ? rw.surf : "", pc ? `${g > 0 ? "uphill" : "downhill"} ${pc}%` : "", high ? `clifftop, ${ft} ft` : ""].filter(Boolean).join(", ");
    let out = rw.surf === "grass" ? " A grass strip: the wheels drag and the brakes grip poorly, so land short and slow." : rw.surf === "gravel" ? " A gravel strip: bumpy, and the brakes grip less than on asphalt." : "";
    if (high) out += ` The strip is on a clifftop ${ft} ft above the sea: fly the approach at its height and don't sink below it before the threshold.`;
    if (pc) out += g > 0 ? ` The strip rises ${pc}% ahead: it will look steep on final, so flare a little early, and it stops you sooner.` : ` The strip falls ${pc}% ahead: you'll roll further, so touch down early.`;
    return out;
}
export const slopeRules = (rw, w) => Math.abs(rw.slope || 0) >= 0.012 && w.spd <= 4;
export function landingSense(t, fx, fz) {
    const rw = t.rw, w = t.wind;
    if (slopeRules(rw, w)) return Math.sign(rw.slope);
    if (w.spd > 2.5) return rw.dx * -Math.sin(w.from) + rw.dz * Math.cos(w.from) <= 0 ? 1 : -1;
    return (rw.x - fx) * rw.dx + (rw.z - fz) * rw.dz >= 0 ? 1 : -1;
}
// the runway number painted at the end you land on: your heading on final, in tens of degrees
export const rwyNum = (t, s) => String(Math.round(((Math.atan2(t.rw.dx * s, -t.rw.dz * s) * 180 / Math.PI + 360) % 360) / 10) || 36).padStart(2, "0");
export let appr = { n: -1, s: 1 };
// two gold beams, a bright one over the end to land on and a pale one over the far end: line them up and you are on the runway's line
const beamGeo = new THREE.CylinderGeometry(1, 1, 1600, 16, 1, true);
export const beams = [["#ffb31a", 10, 0.42], ["#fff1c4", 5, 0.3]].map(([c, r, o]) => {
    const m = new THREE.Mesh(beamGeo, new THREE.MeshBasicMaterial({ color: lin(c), transparent: true, opacity: o, depthWrite: false, fog: false, side: THREE.DoubleSide, toneMapped: false }));
    m.scale.set(r, 1, r); m.userData.o = o; scene.add(m); return m;
});
// lead-in lights: bars of gold lights along the extended centre line, with a white flash running towards the runway
// every second, plus the runway's edge, threshold and end lights; all kept a few pixels wide however far away
export const guideMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uScale: { value: 500 }, uPx: { value: 1 } },
    vertexShader: `attribute vec3 aCol, aLook; uniform float uTime, uScale, uPx; varying vec3 vCol; varying float vA;
        void main() {
            vec4 mv = modelViewMatrix * vec4(position, 1.0);
            mv.xyz *= 0.996;
            float a = 1.0;
            if (aLook.z >= 0.0) { float t = fract(uTime) - aLook.z; a = step(0.0, t) * (1.0 - smoothstep(0.02, 0.08, t)); }
            vCol = aCol; vA = a;
            gl_PointSize = a > 0.01 ? max(aLook.x * uScale / -mv.z, aLook.y * uPx) : 0.0;
            gl_Position = projectionMatrix * mv;
        }`,
    fragmentShader: `varying vec3 vCol; varying float vA;
        void main() { float r = length(gl_PointCoord - 0.5) * 2.0, a = vA * (1.0 - smoothstep(0.35, 1.0, r)); if (a < 0.02) discard; gl_FragColor = vec4(mix(vCol, vec3(1.0), max(0.0, 0.6 - r)), a); }`,
    transparent: true, depthWrite: false,
});
const guide = new THREE.Points(new THREE.BufferGeometry(), guideMat);
guide.frustumCulled = false; scene.add(guide);
let guideKey = "";
export function placeGuide(t, s) {
    const key = t.n + ":" + s;
    if (key === guideKey) return;
    guideKey = key;
    const rw = t.rw, Lx = rw.dx * s, Lz = rw.dz * s, half = rw.len / 2, P = [], C = [], K = [];
    const put = (along, across, col, size, px, phase = -1) => {
        const x = rw.x + Lx * along - Lz * across, z = rw.z + Lz * along + Lx * across;
        P.push(x, Math.abs(along) <= half + 2 ? rwElevAt(rw, x, z) + 0.5 : Math.max(0, landH(t, x, z)) + 1.8, z); C.push(...col); K.push(size, px, phase);
    };
    const GOLD = [1, 0.72, 0.15], WHITE = [1, 1, 0.95], GREEN = [0.3, 1, 0.4], REDL = [1, 0.22, 0.12];
    for (let d = 60; d <= 840; d += 60) {
        for (let a = -3; a <= 3; a += 1.5) put(-half - d, a, GOLD, 1.4, 2.6);
        put(-half - d, 0, WHITE, 2.8, 7, (1 - d / 840) * 0.45);
    }
    for (let a = 6; a <= 15; a += 1.5) for (const sg of [-1, 1]) put(-half - 300, sg * a, GOLD, 1.4, 2.6);
    for (let a = -rw.hw; a <= rw.hw + 0.1; a += 2) { put(-half - 1, a, GREEN, 1.1, 2.8); put(half + 1, a, REDL, 1.0, 2.2); }
    for (let al = -half; al <= half + 0.1; al += 50) for (const sg of [-1, 1]) put(al, sg * (rw.hw + 1.2), WHITE, 0.8, 2);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute("aCol", new THREE.Float32BufferAttribute(C, 3));
    g.setAttribute("aLook", new THREE.Float32BufferAttribute(K, 3));
    guide.geometry.dispose(); guide.geometry = g;
}

// other modules can read these, but only this one can assign them: they go through these setters
export function setAppr(v) { appr = v; }
