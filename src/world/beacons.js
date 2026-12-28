import * as THREE from "three";
import { landH, rwElevAt } from "./islands.js";
import { SURF } from "./jobs.js";
import { lightSprites, lin, scene } from "../render/graphics.js";
import { srgbOut } from "../render/sky.js";
import { attribute, float, fract, length, max, mix, modelViewMatrix, positionView, screenDPR, select, smoothstep, step, uv, vec3, vec4 } from "three/tsl";
import { uniform } from "../render/uniforms.js";

// ---------- finding the next airstrip and its direction from far away ----------
// the end to land on: into the wind; in calm air, the end that faces the island you came from
// on a strip that slopes by more than about 1%, in wind up to 8 kt, the slope decides: land uphill, take off downhill
export function takeoffSense(rw, t, w) {
    // a strip with a mountain at one end: always away from it
    if (rw.oneWay) return -rw.oneWay;
    const wx = -Math.sin(w.from), wz = Math.cos(w.from);
    return slopeRules(rw, w) ? -Math.sign(rw.slope) : w.spd > 2.5 ? (rw.dx * wx + rw.dz * wz <= 0 ? 1 : -1) : (t.x - rw.x) * rw.dx + (t.z - rw.z) * rw.dz >= 0 ? 1 : -1;
}
// what to know about a strip, landing in direction s: its surface and which way it slopes
export function stripText(rw, s, short) {
    const S = SURF[rw.surf] || SURF.paved, g = (rw.slope || 0) * s, pc = Math.round(Math.abs(g) * 100);
    const ft = Math.round(rw.elev * 3.28 / 10) * 10, high = rw.elev > 20;
    if (short) return [rw.surf !== "paved" ? rw.surf : "", pc ? `${g > 0 ? "uphill" : "downhill"} ${pc}%` : "", high ? `${rw.oneWay ? "one way in" : "clifftop"}, ${ft} ft` : ""].filter(Boolean).join(", ");
    let out = rw.surf === "grass" ? " A grass strip: the wheels drag and the brakes grip poorly, so land short and slow." : rw.surf === "gravel" ? " A gravel strip: bumpy, and the brakes grip less than on asphalt." : "";
    if (rw.oneWay) out += " One way in and one way out: the ground closes in at the far end, so land towards it, take off away from it, and go around early or not at all.";
    if (high) out += ` The strip is on a clifftop ${ft} ft above the sea: fly the approach at its height and don't sink below it before the threshold.`;
    if (pc) out += g > 0 ? ` The strip rises ${pc}% ahead: it will look steep on final, so flare a little early, and it stops you sooner.` : ` The strip falls ${pc}% ahead: you'll roll further, so touch down early.`;
    return out;
}
export const slopeRules = (rw, w) => Math.abs(rw.slope || 0) >= 0.012 && w.spd <= 4;
export function landingSense(t, fx, fz) {
    const rw = t.rw, w = t.wind;
    if (rw.oneWay) return rw.oneWay;
    if (slopeRules(rw, w)) return Math.sign(rw.slope);
    if (w.spd > 2.5) return rw.dx * -Math.sin(w.from) + rw.dz * Math.cos(w.from) <= 0 ? 1 : -1;
    return (rw.x - fx) * rw.dx + (rw.z - fz) * rw.dz >= 0 ? 1 : -1;
}
// the runway number painted at the end you land on: your heading on final, in tens of degrees
export const rwyNum = (t, s) => String(Math.round(((Math.atan2(t.rw.dx * s, -t.rw.dz * s) * 180 / Math.PI + 360) % 360) / 10) || 36).padStart(2, "0");
export let appr = { n: -1, s: 1 };
// (both sides in one draw: a plain colour looks the same whichever side is blended first)
// two gold beams, a bright one over the end to land on and a pale one over the far end: line them up and you are on the runway's line
const beamGeo = new THREE.CylinderGeometry(1, 1, 1600, 16, 1, true);
export const beams = [["#ffb31a", 10, 0.42], ["#fff1c4", 5, 0.3]].map(([c, r, o]) => {
    const m = new THREE.Mesh(beamGeo, new THREE.MeshBasicMaterial({ color: lin(c), transparent: true, opacity: o, depthWrite: false, fog: false, side: THREE.DoubleSide, toneMapped: false, forceSinglePass: true }));
    m.scale.set(r, 1, r); m.userData.o = o; scene.add(m); return m;
});
// lead-in lights: bars of gold lights along the extended centre line, with a white flash running towards the runway
// every second, plus the runway's edge, threshold and end lights; all kept a few pixels wide however far away
export const guideMat = (() => {
    const uTime = uniform(0), uScale = uniform(500), uPx = uniform(1), L = attribute("aLook", "vec3");
    // the flash: a light with a phase (aLook.z) lights up as the run passes it
    const t = fract(uTime).sub(L.z), a = select(L.z.greaterThanEqual(0), step(0, t).mul(smoothstep(0.02, 0.08, t).oneMinus()), float(1));
    const m = new THREE.PointsNodeMaterial({ transparent: true, depthWrite: false, sizeAttenuation: false });
    m.positionNode = attribute("aPos", "vec3");
    // pulled 0.4% towards the camera, so the lights sit in front of the runway they are on
    m.setupPositionView = () => modelViewMatrix.mul(vec4(attribute("aPos", "vec3"), 1)).xyz.mul(0.996);
    m.sizeNode = select(a.greaterThan(0.01), max(L.x.mul(uScale).div(positionView.z.negate()), L.y.mul(uPx)), float(0)).div(screenDPR);
    const r = length(uv().sub(0.5)).mul(2);
    m.colorNode = srgbOut(mix(attribute("aCol", "vec3"), vec3(1), max(0, float(0.6).sub(r))));
    m.opacityNode = a.mul(smoothstep(0.35, 1, r).oneMinus());
    m.uniforms = { uTime, uScale, uPx };
    return m;
})();
let guide = null;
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
    if (guide) { scene.remove(guide); guide.geometry.dispose(); }
    guide = lightSprites(guideMat, { aPos: [P, 3], aCol: [C, 3], aLook: [K, 3] }); scene.add(guide);
}

// other modules can read these, but only this one can assign them: they go through these setters
export function setAppr(v) { appr = v; }
