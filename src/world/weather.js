import * as THREE from "three";
import { clamp, rng } from "../util.js";
import { save } from "../progress.js";
import { islandOf } from "./islands.js";
import { SKY, SUN, camera, canvas, canvasTex, scene } from "../render/graphics.js";
import { cloudNoiseTex, fogDensity, hazeColor, skyUniforms, srgbOut } from "../render/sky.js";
import { abs, attribute, cameraPosition, float, max, min, sqrt, cameraProjectionMatrix, cameraWorldMatrix, cos, dot, exp, floor, length, mix, modelViewMatrix, modelWorldMatrix, normalize, positionGeometry, positionView, positionWorld, pow, sin, smoothstep, texture, uniform, uv, varying, vec2, vec3, vec4 } from "three/tsl";
import { noiseTex } from "../render/sea.js";
import { applySky } from "./daytime.js";
import { st } from "../flight/physics.js";
import { FORECAST, WEATHER } from "../data/weather.js";
export { WEATHER };

// ---------- clouds: cumulus built from camera-facing puffs, shaded as rounded volumes ----------
// Each puff is a soft cauliflower texture on a quad that faces the camera, shaded as if it were a ball: lit on the
// sun's side, its far side and underside in the sky's own colour, darker the deeper it sits in the cloud and the
// lower it is (flat grey bases, bright tops), with a silver lining where the sun shines through the thin edges of a
// cloud in front of it. The colours come from the atmosphere (world/daytime.js setCloudLight): white at noon, gold
// and pink at sunset, grey under an overcast, moonlit at night.
function puffTexture() {
    const N = 256, [c, g] = canvas(N, N), r = rng(77);
    // big soft lobes in the middle, then smaller and smaller ones towards the rim: a cauliflower edge
    for (const [n, r0, r1, spread] of [[14, 34, 60, 0.4], [40, 14, 30, 0.62], [90, 5, 13, 0.78]]) for (let i = 0; i < n; i++) {
        const a = r() * 6.283, d = Math.sqrt(r()) * spread * N / 2, x = N / 2 + Math.cos(a) * d, y = N / 2 + Math.sin(a) * d * 0.9, rad = r0 + r() * (r1 - r0), v = 200 + r() * 55 | 0;
        const gr = g.createRadialGradient(x, y, 0, x, y, rad);
        gr.addColorStop(0, `rgba(${v},${v},${v},0.5)`); gr.addColorStop(0.6, `rgba(${v},${v},${v},0.3)`); gr.addColorStop(1, `rgba(${v},${v},${v},0)`);
        g.fillStyle = gr; g.fillRect(0, 0, N, N);
    }
    g.globalCompositeOperation = "destination-in";
    const m = g.createRadialGradient(N / 2, N / 2, N * 0.2, N / 2, N / 2, N / 2); m.addColorStop(0, "rgba(0,0,0,1)"); m.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = m; g.fillRect(0, 0, N, N);
    return canvasTex(c, false, false);
}
export const puffTex = puffTexture();
// the light on the clouds (display colours, as the shaders mix them): the sun's, the sky's, and the light from the
// direction it comes from (the sun by day, the moon by night: world/daytime.js LIGHT)
const CL = { uTop: uniform(new THREE.Color(1, 1, 1)), uSunC: uniform(new THREE.Color(1, 1, 1)), uAmbC: uniform(new THREE.Color(0.62, 0.7, 0.82)), uL: uniform(SUN), uDark: uniform(1), uWarm: uniform(0) };
// Each puff is a quad (four vertices at its centre, pushed out to its corners in view space), so it always faces you.
function cloudMaterial(dark) {
    const aCorner = attribute("aCorner", "vec2"), aSize = attribute("aSize", "float"), aRot = attribute("aRot", "float");
    const mv0 = modelViewMatrix.mul(vec4(positionGeometry, 1)), d = mv0.z.negate();
    const mv = vec4(mv0.xy.add(aCorner.mul(aSize)), mv0.z, mv0.w);
    const cr = cos(aRot), sr = sin(aRot);
    const vUv = varying(vec2(cr.mul(aCorner.x).sub(sr.mul(aCorner.y)), sr.mul(aCorner.x).add(cr.mul(aCorner.y))).add(0.5));
    const vQ = varying(aCorner.mul(2)), vShade = varying(attribute("aShade", "float")), vY = varying(positionGeometry.y.add(aCorner.y.mul(aSize)));
    const vFog = varying(exp(fogDensity.mul(fogDensity).mul(d).mul(d).negate()).oneMinus());
    const vDir = varying(cameraWorldMatrix.mul(vec4(mv.xyz, 0)).xyz), vFade = varying(smoothstep(aSize.mul(0.3), aSize.mul(1.3), d));
    const t = texture(puffTex, vUv), base = smoothstep(-10, 30, vY);
    // the puff as a ball: its normal from where on the quad this is, turned from view into world space
    const q = vQ, r2 = dot(q, q), N = normalize(cameraWorldMatrix.mul(vec4(q.x, q.y, sqrt(max(float(1).sub(r2), 0)).add(0.15), 0)).xyz);
    const V = normalize(vDir), L = CL.uL;
    const wrap = dot(N, L).mul(0.5).add(0.5), deep = mix(0.35, 1, vShade), low = smoothstep(-5, 120, vY);
    // direct light, with some always getting through (light scatters many times inside a cloud)
    const sunT = pow(wrap, 2).mul(0.9).add(0.1).mul(deep).mul(mix(0.5, 1, low)).mul(t.r.mul(0.35).add(0.75));
    const ambT = N.y.mul(0.2).add(0.8).mul(mix(0.75, 1, low)).mul(mix(0.85, 1, vShade));
    // forward scattering: looking towards the sun the whole cloud brightens a little, and its thin rims glow
    const vl = max(dot(V, L), 0), fwd = pow(vl, 8), rim = smoothstep(0.4, 0.95, sqrt(r2)).mul(t.a.oneMinus().mul(0.6).add(0.4));
    const col = CL.uAmbC.mul(ambT).add(CL.uSunC.mul(sunT).mul(0.75)).add(CL.uSunC.mul(fwd.mul(rim).mul(1.1).add(pow(vl, 3).mul(0.12)))).mul(dark ? CL.uDark.mul(0.55) : 1);
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false, toneMapped: false });
    m.vertexNode = cameraProjectionMatrix.mul(mv);
    m.colorNode = srgbOut(mix(min(col, 1), hazeColor(V), vFog));
    m.opacityNode = t.a.mul(vFade).mul(base);
    return m;
}
export const cloudMat = cloudMaterial(false);
// the clouds' light for the time of day and the weather (world/daytime.js)
export function setCloudLight(sunC, ambC, L, warm, top = sunC) { CL.uTop.value.copy(top); CL.uSunC.value.copy(sunC); CL.uAmbC.value.copy(ambC); CL.uDark.value = 0.6 + 0.4 * L; CL.uWarm.value = warm; }
function cloudGeometry(r) {
    const n = 26 + Math.floor(r() * 14), W = 260 + r() * 420, H = W * (0.3 + r() * 0.25), puffs = [];
    for (let j = 0; j < n; j++) {
        const x = (r() - 0.5) * W, z = (r() - 0.5) * W * 0.5, edge = Math.max(0, 1 - Math.abs(x) / W * 1.8), s = (80 + r() * 110) * (0.55 + 0.7 * edge);
        // a flat base and a domed top, highest in the middle
        puffs.push([x, s * 0.25 + r() * H * Math.pow(edge, 1.5), z, s]);
    }
    puffs.sort((a, b) => a[1] - b[1]);
    const pos = [], cor = [], size = [], shade = [], rot = [], idx = [];
    puffs.forEach(([x, y, z, s], j) => {
        const turn = r() * 6.28;
        // how exposed the puff is: high in the cloud and on its rim it gets the light, deep inside it doesn't
        const sh = clamp(0.25 + y / (H + 60) * 0.6 + Math.hypot(x / W, z / W * 2) * 0.5, 0, 1);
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
    g.userData.W = W; g.userData.H = H + 80;
    // each puff is pushed out to its corners in the vertex shader, so the bounds grow by the largest puff's half
    // diagonal: then three.js can skip the clouds out of view (most of them) instead of drawing all thirty
    g.computeBoundingSphere();
    g.boundingSphere.radius += Math.max(...size) * 0.72;
    return g;
}
export const clouds = [];
{ const r = rng(901); for (let i = 0; i < 30; i++) { const c = new THREE.Mesh(cloudGeometry(r), cloudMat); clouds.push(c); scene.add(c); } }
// where the clouds sit: from a seeded stream (set again with each weather), so a flight and the screenshots repeat
let placeR = rng(17);
export function placeCloud(c, px, pz, far) {
    const r = placeR, a = r() * Math.PI * 2, d = far ? 5500 + r() * 1500 : 400 + r() * 6600;
    c.position.set(px + Math.cos(a) * d, wx.base + r() * wx.spread, pz + Math.sin(a) * d);
}
// the stratus layer: one sheet at the weather's deck height following the camera, its cover a noise thresholded by
// the weather's `deck`; grey and lumpy seen from below, sunlit from above, faded into the haze at the edges
const DK = { uCover: uniform(0), uH: uniform(1800), uOff: uniform(new THREE.Vector2()) };
export const deck = (() => {
    const P = positionWorld, uvA = P.xz.div(9000).add(DK.uOff), uvB = P.xz.div(2300).add(DK.uOff.mul(1.7)).add(0.31);
    const n = texture(cloudNoiseTex, uvA).r.mul(0.65).add(texture(cloudNoiseTex, uvB).r.mul(0.35));
    const dens = smoothstep(float(0.9).sub(DK.uCover.mul(0.75)), float(1.05).sub(DK.uCover.mul(0.6)), n);
    const V = normalize(P.sub(cameraPosition)), below = cameraPosition.y.lessThan(DK.uH);
    const under = CL.uAmbC.mul(mix(1.0, 0.55, dens)).mul(0.9), over = CL.uTop.mul(0.8).add(CL.uAmbC.mul(0.3)).mul(mix(0.82, 1, dens));
    const fwd = pow(max(dot(V, CL.uL), 0), 6).mul(dens.oneMinus()).mul(0.5);
    // (the haze over the sheet is thinner from above it: the air between is the thin air up high)
    const dist = length(P.xz.sub(cameraPosition.xz)), fog = exp(fogDensity.mul(fogDensity).mul(dist).mul(dist).mul(below.select(float(0.5), float(0.12))).negate()).oneMinus();
    const col = mix(over, under.add(CL.uSunC.mul(fwd)), below.select(float(1), float(0)));
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false });
    m.colorNode = srgbOut(mix(min(col, 1), hazeColor(V), fog.mul(0.85)));
    m.opacityNode = dens.mul(0.97).mul(smoothstep(30000, 22000, dist));
    const me = new THREE.Mesh(new THREE.PlaneGeometry(64000, 64000).rotateX(-Math.PI / 2), m);
    me.frustumCulled = false; me.visible = false; me.renderOrder = -5;
    scene.add(me);
    return me;
})();
// how far inside a cloud a point is: 0 outside, 1 well within (the puffs' ellipsoid, or the stratus where it is dense)
export function inCloud(p) {
    let k = 0;
    for (const c of clouds) {
        if (!c.visible) continue;
        const g = c.geometry.userData, sy = c.scale.y;
        const ex = (p.x - c.position.x) / (g.W * 0.42), ez = (p.z - c.position.z) / (g.W * 0.2), ey = (p.y - c.position.y - g.H * sy * 0.45) / (g.H * sy * 0.5);
        const e = ex * ex + ey * ey + ez * ez;
        if (e < 1) k = Math.max(k, Math.min(1, (1 - e) * 2.5));
    }
    if (deck.visible && wx.deck > 0) k = Math.max(k, Math.min(1, wx.deck * 1.3) * clamp(1 - Math.abs(p.y - wx.deckH) / 70, 0, 1));
    return k;
}
// each frame: the clouds drift with the wind aloft, the stratus follows the camera, and inside a cloud the haze
// takes the cloud's colour; returns how far inside one the camera is (the haze thickens with it)
const CF = { k: 0 }, _tint = new THREE.Color();
export function cloudFrame(dt, tt, wvx, wvz) {
    // the wind aloft: the wind here, stronger, plus a light westerly so the sky moves even on a still day
    wx.drift.x = wvx * 1.6 + 3; wx.drift.z = wvz * 1.6;
    DK.uOff.value.x -= wx.drift.x * dt / 9000; DK.uOff.value.y -= wx.drift.z * dt / 9000;
    skyUniforms.uCirrusOff.value.x -= wx.drift.x * dt * 2 / 60000; skyUniforms.uCirrusOff.value.y -= wx.drift.z * dt * 2 / 60000;
    deck.position.set(camera.position.x, wx.deckH, camera.position.z);
    const k = inCloud(camera.position);
    CF.k += (k - CF.k) * Math.min(1, dt * 4 || 1);
    _tint.copy(CL.uAmbC.value).lerp(CL.uSunC.value, 0.45);
    skyUniforms.uFogTint.value.set(_tint.r, _tint.g, _tint.b, CF.k * 0.92);
    return CF.k;
}
// ---------- weather: a forecast for each flight ----------
// Fair, hazy, scattered showers or showers, picked for each flight from where you are, where you are going and how
// many deliveries you have made, so it changes from flight to flight but stays the same while you sit in the hangar.
// The wind veers and strengthens or eases around each island's prevailing wind. Showers are rain shafts under dark
// clouds, drifting with the wind: inside one the visibility closes in, the air sinks and bumps, and the outflow
// under it gusts. Cumulus have rising air under them, and a bumpy ride. The profiles and the chances of each are
// content, in src/data/weather.js.
export const wx = Object.assign({ kind: "calm", cells: [], drift: { x: 3, z: 0 } }, WEATHER.calm);
export const SKY0 = { zenith: SKY.zenith.clone(), horizon: SKY.horizon.clone(), ground: SKY.ground.clone() };
export const GREY = { zenith: new THREE.Color("#6d7b8a"), horizon: new THREE.Color("#aab3bb"), ground: new THREE.Color("#7a858f") };
// the clouds over showers: towering, darker cumulus (stretched up, their bases dark with rain)
export const cloudMatDark = cloudMaterial(true);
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
    placeR = rng(seed * 7 + 3);
    deck.visible = W.deck > 0; DK.uCover.value = W.deck; DK.uH.value = W.deckH;
    applySky(true);
    // shower cells along the way, the first one close to the line between the islands
    const r = rng(seed), ax = a.x, az = a.z, dx = b.x - ax, dz = b.z - az, L = Math.hypot(dx, dz) || 1;
    for (let i = 0; i < W.nCells; i++) {
        const f = 0.3 + r() * 0.65, lat = (r() - 0.5) * (i ? 6000 : 1600), R = 450 + r() * 450;
        wx.cells.push({ x: ax + dx * f - dz / L * lat, z: az + dz * f + dx / L * lat, R, warned: false });
    }
    clouds.forEach((c, i) => {
        const ci = CELL_CLOUDS.indexOf(i), cell = ci >= 0 ? wx.cells[ci >> 1] : null;
        c.userData.cell = cell || null; c.material = cell ? cloudMatDark : cloudMat; c.scale.y = cell ? 2.6 : 1;
        if (cell) c.userData.off = [(ci & 1 ? 1 : -1) * cell.R * 0.25 + (r() - 0.5) * 100, (r() - 0.5) * cell.R * 0.3, W.base - 20 + r() * 60];
        else placeCloud(c, st.pos.x, st.pos.z, false);
    });
    shafts.forEach((m, i) => { const c = wx.cells[i]; m.visible = !!c; if (c) m.scale.set(c.R * 0.6, W.base + 40, c.R * 0.6); });
}
