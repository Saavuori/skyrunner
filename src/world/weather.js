import * as THREE from "three";
import { clamp, rng } from "../util.js";
import { save } from "../progress.js";
import { islandOf } from "./islands.js";
import { SKY, SUN, canvas, canvasTex, scene } from "../render/graphics.js";
import { fogDensity, hazeColor, srgbOut } from "../render/sky.js";
import { abs, attribute, cameraPosition, cameraProjectionMatrix, cameraWorldMatrix, cos, dot, exp, floor, length, mix, modelViewMatrix, modelWorldMatrix, normalize, positionGeometry, positionView, positionWorld, pow, sin, smoothstep, texture, uniform, uv, varying, vec2, vec3, vec4 } from "three/tsl";
import { noiseTex } from "../render/sea.js";
import { applySky } from "./daytime.js";
import { st } from "../flight/physics.js";
import { FORECAST, WEATHER } from "../data/weather.js";
export { WEATHER };

// ---------- clouds: cumulus built from camera-facing puffs, lit from the sun's side and greyer underneath ----------
function puffTexture() {
    const [c, g] = canvas(128, 128), r = rng(77);
    for (let i = 0; i < 30; i++) {
        const x = 64 + (r() - 0.5) * 50, y = 64 + (r() - 0.5) * 44, rad = 14 + r() * 24, v = 190 + r() * 65 | 0;
        const gr = g.createRadialGradient(x, y, 0, x, y, rad);
        gr.addColorStop(0, `rgba(${v},${v},${v},0.42)`); gr.addColorStop(1, `rgba(${v},${v},${v},0)`);
        g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    }
    g.globalCompositeOperation = "destination-in";
    const m = g.createRadialGradient(64, 64, 16, 64, 64, 64); m.addColorStop(0, "rgba(0,0,0,1)"); m.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = m; g.fillRect(0, 0, 128, 128);
    return canvasTex(c, false, false);
}
export const puffTex = puffTexture();
// Each puff is a quad (four vertices at its centre, pushed out to its corners in view space), so it always faces you.
function cloudMaterial(lit, shade) {
    const uLit = uniform(new THREE.Color(lit)), uShade = uniform(new THREE.Color(shade));
    const aCorner = attribute("aCorner", "vec2"), aSize = attribute("aSize", "float"), aRot = attribute("aRot", "float");
    const mv0 = modelViewMatrix.mul(vec4(positionGeometry, 1)), d = mv0.z.negate();
    const mv = vec4(mv0.xy.add(aCorner.mul(aSize)), mv0.z, mv0.w);
    const cr = cos(aRot), sr = sin(aRot);
    const vUv = varying(vec2(cr.mul(aCorner.x).sub(sr.mul(aCorner.y)), sr.mul(aCorner.x).add(cr.mul(aCorner.y))).add(0.5));
    const vShade = varying(attribute("aShade", "float")), vY = varying(positionGeometry.y.add(aCorner.y.mul(aSize)));
    const vFog = varying(exp(fogDensity.mul(fogDensity).mul(d).mul(d).negate()).oneMinus());
    const vDir = varying(cameraWorldMatrix.mul(vec4(mv.xyz, 0)).xyz), vFade = varying(smoothstep(aSize.mul(0.3), aSize.mul(1.3), d));
    const t = texture(puffTex, vUv), base = smoothstep(-10, 30, vY);
    const c = mix(uShade, uLit, vShade.mul(mix(0.55, 1, base))).mul(mix(0.84, 1.04, t.r));
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false, toneMapped: false });
    m.vertexNode = cameraProjectionMatrix.mul(mv);
    m.colorNode = srgbOut(mix(c, hazeColor(normalize(vDir)), vFog));
    m.opacityNode = t.a.mul(vFade).mul(base);
    m.uniforms = { uLit, uShade };
    return m;
}
export const cloudMat = cloudMaterial("#ffffff", "#94a2b4");
function cloudGeometry(r) {
    const n = 24 + Math.floor(r() * 12), W = 260 + r() * 420, puffs = [];
    for (let j = 0; j < n; j++) {
        const x = (r() - 0.5) * W, z = (r() - 0.5) * W * 0.5, edge = Math.max(0, 1 - Math.abs(x) / W * 1.8), s = (80 + r() * 110) * (0.55 + 0.7 * edge);
        puffs.push([x, s * 0.25 + r() * 150 * edge * edge, z, s]);
    }
    puffs.sort((a, b) => a[1] - b[1]);
    const pos = [], cor = [], size = [], shade = [], rot = [], idx = [];
    puffs.forEach(([x, y, z, s], j) => {
        const turn = r() * 6.28;
        const sh = clamp(0.3 + y / 130 + (x * SUN.x + z * SUN.z) / W * 0.6, 0, 1);
        for (const [cx, cy] of [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]]) { pos.push(x, y, z); cor.push(cx, cy); size.push(s); shade.push(sh); rot.push(turn); }
        const b = j * 4; idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("aCorner", new THREE.Float32BufferAttribute(cor, 2));
    g.setAttribute("aSize", new THREE.Float32BufferAttribute(size, 1));
    g.setAttribute("aShade", new THREE.Float32BufferAttribute(shade, 1));
    g.setAttribute("aRot", new THREE.Float32BufferAttribute(rot, 1));
    g.setIndex(idx);
    g.userData.W = W;
    // each puff is pushed out to its corners in the vertex shader, so the bounds grow by the largest puff's half
    // diagonal: then three.js can skip the clouds out of view (most of them) instead of drawing all thirty
    g.computeBoundingSphere();
    g.boundingSphere.radius += Math.max(...size) * 0.72;
    return g;
}
export const clouds = [];
{ const r = rng(901); for (let i = 0; i < 30; i++) { const c = new THREE.Mesh(cloudGeometry(r), cloudMat); clouds.push(c); scene.add(c); } }
export function placeCloud(c, px, pz, far) {
    const a = Math.random() * Math.PI * 2, d = far ? 5500 + Math.random() * 1500 : 400 + Math.random() * 6600;
    c.position.set(px + Math.cos(a) * d, wx.base + Math.random() * wx.spread, pz + Math.sin(a) * d);
}

// ---------- weather: a forecast for each flight ----------
// Fair, hazy, scattered showers or showers, picked for each flight from where you are, where you are going and how
// many deliveries you have made, so it changes from flight to flight but stays the same while you sit in the hangar.
// The wind veers and strengthens or eases around each island's prevailing wind. Showers are rain shafts under dark
// clouds, drifting with the wind: inside one the visibility closes in, the air sinks and bumps, and the outflow
// under it gusts. Cumulus have rising air under them, and a bumpy ride. The profiles and the chances of each are
// content, in src/data/weather.js.
export const wx = Object.assign({ kind: "calm", cells: [] }, WEATHER.calm);
export const SKY0 = { zenith: SKY.zenith.clone(), horizon: SKY.horizon.clone(), ground: SKY.ground.clone() };
export const GREY = { zenith: new THREE.Color("#6d7b8a"), horizon: new THREE.Color("#aab3bb"), ground: new THREE.Color("#7a858f") };
export const cloudMatDark = cloudMaterial("#8f98a2", "#4c5560");
// the clouds that sit over showers: none of them is one that Balanced graphics hides
const CELL_CLOUDS = [1, 2, 4, 5, 7, 8, 10, 11];
// rain shafts: open cylinders of streaky grey, densest where you look straight through them, fading up into the cloud
export const shaftMat = (() => {
    const uTime = uniform(0), uLight = uniform(1), U = uv();
    const vN = varying(normalize(modelWorldMatrix.mul(vec4(positionGeometry.x, 0, positionGeometry.z, 0)).xyz));
    const d = positionView.z.negate(), vFog = varying(exp(fogDensity.mul(fogDensity).mul(d).mul(d).negate()).oneMinus());
    const V = normalize(cameraPosition.sub(positionWorld));
    const face = abs(dot(vN, V)), streak = texture(noiseTex, vec2(U.x.mul(9), U.y.mul(0.35).add(uTime.mul(0.6)))).r;
    const a = pow(face, 0.7).mul(0.6).mul(smoothstep(1, 0.5, U.y)).mul(streak.mul(0.5).add(0.5));
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false });
    m.colorNode = srgbOut(mix(vec3(0.36, 0.4, 0.45).mul(uLight), hazeColor(V.negate()), vFog.mul(0.8)));
    m.opacityNode = a.mul(vFog.mul(0.5).oneMinus());
    m.uniforms = { uTime, uLight };
    return m;
})();
export const shafts = Array.from({ length: 4 }, () => { const m = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 28, 1, true), shaftMat); m.visible = false; m.frustumCulled = false; scene.add(m); return m; });
// rain round the camera: short streaks falling past you, slanted by your speed through it
export const RAIN_N = 1400, rainMat = (() => {
    const uCam = uniform(new THREE.Vector3()), uTime = uniform(0), uRel = uniform(new THREE.Vector3()), uK = uniform(0), uLight = uniform(1);
    // the streaks fill a box that wraps round the camera (x - box * floor(x / box) is GLSL's mod, for negatives too)
    const box = vec3(70, 50, 70), wrap = v => v.sub(box.mul(floor(v.div(box))));
    const p = wrap(positionGeometry.add(vec3(0, uTime.mul(-9), 0)).sub(uCam).add(box.mul(0.5))).sub(box.mul(0.5));
    const vA = varying(smoothstep(12, 34, length(p)).oneMinus());
    const m = new THREE.LineBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false, toneMapped: false });
    m.positionNode = p.add(uCam).add(uRel.mul(0.045).mul(attribute("aEnd", "float")));
    m.colorNode = srgbOut(vec3(0.82, 0.86, 0.9).mul(uLight));
    m.opacityNode = uK.mul(0.45).mul(vA);
    m.uniforms = { uCam, uTime, uRel, uK, uLight };
    return m;
})();
export const rain = (() => {
    const pos = [], end = [], r = rng(515);
    for (let i = 0; i < RAIN_N; i++) { const x = r() * 70, y = r() * 50, z = r() * 70; pos.push(x, y, z, x, y, z); end.push(0, 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("aEnd", new THREE.Float32BufferAttribute(end, 1));
    const m = new THREE.LineSegments(g, rainMat); m.frustumCulled = false; m.visible = false; scene.add(m); return m;
})();

// the forecast for a flight from here to t: weather, wind, and a seed for where the showers are
export function forecast(t) {
    const from = islandOf(save.at), r = rng(Math.imul(t.n * 131 + from.n * 31 + save.trips * 7 + 1, 0x85ebca6b) ^ 0xc2b2ae35); r();
    const p = r(), table = t.easy || t.n < FORECAST.gentleBelow ? FORECAST.gentle : FORECAST.open, kind = (table.find(([, upTo]) => p < upTo) || table[table.length - 1])[0];
    const w0 = t.wind0, veer = (r() - 0.5) * 1.2, k = 0.6 + r() * 0.8;
    // still air from Home Key and to or from the easy islands (the draws above still made, so the weather is unchanged)
    if (calmLeg(from, t)) return { kind, wind: { from: w0.from, spd: 0 }, seed: r() * 1e9 | 0 };
    return { kind, wind: t.easy ? { from: w0.from + veer * 0.25, spd: w0.spd * Math.min(k, 1) } : { from: w0.from + veer, spd: w0.spd * k * (kind === "showers" ? 1.2 : 1) }, seed: r() * 1e9 | 0 };
}
// whether the flight from strip a to t flies in still air (data/weather.js FORECAST.calmBelow)
export const calmLeg = (a, t) => !!(a && (a.easy || (!a.gen && a.n < FORECAST.calmBelow))) || !!(t && t.easy);
// fix the wind for the flight to t, so the hangar, the runway choice and the flight all agree
export function planFlight(t) { const fc = forecast(t); t.wind = fc.wind; return fc; }
// how far you can see, in km: where the haze hides 95%
export const visKm = d => 1.73 / d / 1000;
export function setWeather(kind, seed = 1, a = st.pos, b = a) {
    const W = WEATHER[kind];
    Object.assign(wx, W, { kind, cells: [] });
    applySky(true);
    // shower cells along the way, the first one close to the line between the islands
    const r = rng(seed), ax = a.x, az = a.z, dx = b.x - ax, dz = b.z - az, L = Math.hypot(dx, dz) || 1;
    for (let i = 0; i < W.nCells; i++) {
        const f = 0.3 + r() * 0.65, lat = (r() - 0.5) * (i ? 6000 : 1600), R = 450 + r() * 450;
        wx.cells.push({ x: ax + dx * f - dz / L * lat, z: az + dz * f + dx / L * lat, R, warned: false });
    }
    clouds.forEach((c, i) => {
        const ci = CELL_CLOUDS.indexOf(i), cell = ci >= 0 ? wx.cells[ci >> 1] : null;
        c.userData.cell = cell || null; c.material = cell ? cloudMatDark : cloudMat;
        if (cell) c.userData.off = [(ci & 1 ? 1 : -1) * cell.R * 0.25 + (r() - 0.5) * 100, (r() - 0.5) * cell.R * 0.3, W.base - 20 + r() * 60];
        else placeCloud(c, st.pos.x, st.pos.z, false);
    });
    shafts.forEach((m, i) => { const c = wx.cells[i]; m.visible = !!c; if (c) m.scale.set(c.R * 0.6, W.base + 40, c.R * 0.6); });
}
