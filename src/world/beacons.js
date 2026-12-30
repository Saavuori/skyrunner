import * as THREE from "three";
import { landH, rwElevAt } from "./islands.js";
import { SURF } from "./jobs.js";
import { lightSprites, scene } from "../render/graphics.js";
import { asLight, srgbOut } from "../render/sky.js";
import { attribute, exp, float, fract, length, materialOpacity, max, mix, modelViewMatrix, positionView, screenDPR, select, smoothstep, step, uv, vec3, vec4 } from "three/tsl";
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
// two soft shafts of light, a gold one over the end to land on and a pale one over the far end: line them up and you are on
// the runway's line. They are for finding a strip from afar, so they are thin at any distance (a few pixels wide), fade
// away above and at their sides, and are gone before one comes near: from some 1.6 km they give way to the lights on the
// ground (below), which show the way from there
const beamGeo = new THREE.PlaneGeometry(2, 1600);
// each: its colour (linear light), its width against the distance from it, its narrowest and widest half width (m)
export const beams = [[[2.4, 1.15, 0.12], 0.0034, 7, 90, 0.7], [[1.7, 1.45, 1.0], 0.0022, 5, 60, 0.45]].map(([c, per, least, most, peak]) => {
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide, forceSinglePass: true });
    const across = uv().x.sub(0.5).mul(2), soft = exp(across.mul(across).mul(-4)).sub(Math.exp(-4));
    m.colorNode = vec3(...c);
    m.opacityNode = materialOpacity.mul(soft).mul(smoothstep(0.3, 1, uv().y).oneMinus());
    const beam = new THREE.Mesh(beamGeo, asLight(m));
    beam.userData = { per, least, most, peak }; scene.add(beam); return beam;
});
export const BEAM_NEAR = [600, 1700];   // m from the eye: nothing of a beam nearer than the first, all of it beyond the second
// every frame: over the two ends of the strip, turned to the eye, as wide as its distance asks
export function placeBeams(eye, ends, show) {
    beams.forEach((b, i) => {
        const [x, z] = ends[i], dx = eye.x - x, dz = eye.z - z, d = Math.hypot(dx, dz), U = b.userData;
        const k = Math.min(1, Math.max(0, (d - BEAM_NEAR[0]) / (BEAM_NEAR[1] - BEAM_NEAR[0])));
        b.material.opacity = U.peak * k * k * (3 - 2 * k);
        b.visible = show && k > 0;
        b.position.set(x, 700, z); b.rotation.y = Math.atan2(dx, dz); b.scale.x = Math.min(U.most, Math.max(U.least, d * U.per));
    });
}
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
