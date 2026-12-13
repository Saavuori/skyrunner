import * as THREE from "three";
import { clamp, rng } from "../util.js";
import { save } from "../progress.js";
import { SKY, SUN, canvas, canvasTex, scene } from "../render/graphics.js";
import { SKY_GLSL, skyUniforms } from "../render/sky.js";
import { noiseTex } from "../render/sea.js";
import { applySky } from "./daytime.js";
import { st } from "../flight/physics.js";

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
export const cloudMat = new THREE.ShaderMaterial({
    uniforms: Object.assign({ uMap: { value: puffTex }, uLit: { value: new THREE.Color("#ffffff") }, uShade: { value: new THREE.Color("#94a2b4") }, uDensity: { value: scene.fog.density } }, skyUniforms),
    vertexShader: `attribute vec2 aCorner; attribute float aSize; attribute float aShade; attribute float aRot; uniform float uDensity;
        varying vec2 vUv; varying float vShade; varying float vFog; varying float vFade; varying float vY; varying vec3 vDir;
        void main() {
            vec4 mv = modelViewMatrix * vec4(position, 1.0);
            float d = -mv.z, cr = cos(aRot), sr = sin(aRot);
            mv.xy += aCorner * aSize;
            vUv = vec2(cr * aCorner.x - sr * aCorner.y, sr * aCorner.x + cr * aCorner.y) + 0.5; vShade = aShade;
            vY = position.y + aCorner.y * aSize;
            vFog = 1.0 - exp(-uDensity * uDensity * d * d);
            vDir = (vec4(mv.xyz, 0.0) * viewMatrix).xyz;
            vFade = smoothstep(aSize * 0.3, aSize * 1.3, d);
            gl_Position = projectionMatrix * mv;
        }`,
    fragmentShader: SKY_GLSL + `uniform sampler2D uMap; uniform vec3 uLit; uniform vec3 uShade;
        varying vec2 vUv; varying float vShade; varying float vFog; varying float vFade; varying float vY; varying vec3 vDir;
        void main() {
            vec4 t = texture2D(uMap, vUv);
            float base = smoothstep(-10.0, 30.0, vY);
            vec3 c = mix(uShade, uLit, vShade * mix(0.55, 1.0, base)) * mix(0.84, 1.04, t.r);
            gl_FragColor = vec4(mix(c, hazeColor(normalize(vDir)), vFog), t.a * vFade * base);
        }`,
    transparent: true, depthWrite: false, fog: false, toneMapped: false,
});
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
    return g;
}
export const clouds = [];
{ const r = rng(901); for (let i = 0; i < 30; i++) { const c = new THREE.Mesh(cloudGeometry(r), cloudMat); c.frustumCulled = false; clouds.push(c); scene.add(c); } }
export function placeCloud(c, px, pz, far) {
    const a = Math.random() * Math.PI * 2, d = far ? 5500 + Math.random() * 1500 : 400 + Math.random() * 6600;
    c.position.set(px + Math.cos(a) * d, wx.base + Math.random() * wx.spread, pz + Math.sin(a) * d);
}

// ---------- weather: a forecast for each flight ----------
// Fair, hazy, scattered showers or showers, picked for each flight from where you are, where you are going and how
// many deliveries you have made, so it changes from flight to flight but stays the same while you sit in the hangar.
// The wind veers and strengthens or eases around each island's prevailing wind. Showers are rain shafts under dark
// clouds, drifting with the wind: inside one the visibility closes in, the air sinks and bumps, and the outflow
// under it gusts. Cumulus have rising air under them, and a bumpy ride.
export const WEATHER = {
    calm: { name: "calm", vis: 0.0001, base: 650, spread: 450, grey: 0, sun: 1, gust: 0.7, nCells: 0, therm: 0 },   // fair without thermals: the flight tests fly in this
    fair: { name: "fair", vis: 0.0001, base: 650, spread: 450, grey: 0, sun: 1, gust: 0.7, nCells: 0, therm: 1 },
    hazy: { name: "hazy", vis: 0.00016, base: 600, spread: 350, grey: 0.12, sun: 0.85, gust: 0.8, nCells: 0, therm: 0.7 },
    scattered: { name: "scattered showers", vis: 0.00013, base: 480, spread: 300, grey: 0.28, sun: 0.72, gust: 1, nCells: 2, therm: 1.2 },
    showers: { name: "showers", vis: 0.00019, base: 380, spread: 220, grey: 0.5, sun: 0.55, gust: 1.25, nCells: 4, therm: 1.4 },
};
export const wx = Object.assign({ kind: "calm", cells: [] }, WEATHER.calm);
export const SKY0 = { zenith: SKY.zenith.clone(), horizon: SKY.horizon.clone(), ground: SKY.ground.clone() };
export const GREY = { zenith: new THREE.Color("#6d7b8a"), horizon: new THREE.Color("#aab3bb"), ground: new THREE.Color("#7a858f") };
export const cloudMatDark = new THREE.ShaderMaterial({ uniforms: Object.assign({}, cloudMat.uniforms, { uLit: { value: new THREE.Color("#8f98a2") }, uShade: { value: new THREE.Color("#4c5560") } }),
    vertexShader: cloudMat.vertexShader, fragmentShader: cloudMat.fragmentShader, transparent: true, depthWrite: false, fog: false, toneMapped: false });
// the clouds that sit over showers: none of them is one that Balanced graphics hides
const CELL_CLOUDS = [1, 2, 4, 5, 7, 8, 10, 11];
// rain shafts: open cylinders of streaky grey, densest where you look straight through them, fading up into the cloud
export const shaftMat = new THREE.ShaderMaterial({
    uniforms: Object.assign({ uNoise: { value: noiseTex }, uTime: { value: 0 }, uDensity: cloudMat.uniforms.uDensity, uLight: { value: 1 } }, skyUniforms),
    vertexShader: `uniform float uDensity; varying vec3 vW; varying vec3 vN; varying vec2 vUv; varying float vFog;
        void main() {
            vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vUv = uv;
            vN = normalize((modelMatrix * vec4(position.x, 0.0, position.z, 0.0)).xyz);
            vec4 mv = viewMatrix * w; float d = -mv.z; vFog = 1.0 - exp(-uDensity * uDensity * d * d);
            gl_Position = projectionMatrix * mv;
        }`,
    fragmentShader: SKY_GLSL + `uniform sampler2D uNoise; uniform float uTime; uniform float uLight; varying vec3 vW; varying vec3 vN; varying vec2 vUv; varying float vFog;
        void main() {
            vec3 V = normalize(cameraPosition - vW);
            float face = abs(dot(vN, V)), streak = texture2D(uNoise, vec2(vUv.x * 9.0, vUv.y * 0.35 + uTime * 0.6)).r;
            float a = 0.6 * pow(face, 0.7) * smoothstep(1.0, 0.5, vUv.y) * (0.5 + 0.5 * streak);
            gl_FragColor = vec4(mix(vec3(0.36, 0.4, 0.45) * uLight, hazeColor(-V), vFog * 0.8), a * (1.0 - 0.5 * vFog));
        }`,
    transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false,
});
export const shafts = Array.from({ length: 4 }, () => { const m = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 28, 1, true), shaftMat); m.visible = false; m.frustumCulled = false; scene.add(m); return m; });
// rain round the camera: short streaks falling past you, slanted by your speed through it
export const RAIN_N = 1400, rainMat = new THREE.ShaderMaterial({
    uniforms: { uCam: { value: new THREE.Vector3() }, uTime: { value: 0 }, uRel: { value: new THREE.Vector3() }, uK: { value: 0 }, uLight: { value: 1 } },
    vertexShader: `attribute float aEnd; uniform vec3 uCam; uniform float uTime; uniform vec3 uRel; varying float vA;
        void main() {
            vec3 box = vec3(70.0, 50.0, 70.0), p = position + vec3(0.0, -uTime * 9.0, 0.0);
            p = mod(p - uCam + box * 0.5, box) - box * 0.5;
            vA = 1.0 - smoothstep(12.0, 34.0, length(p));
            p += uCam + uRel * 0.045 * aEnd;
            gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
        }`,
    fragmentShader: "uniform float uK; uniform float uLight; varying float vA; void main() { gl_FragColor = vec4(vec3(0.82, 0.86, 0.9) * uLight, 0.45 * uK * vA); }",
    transparent: true, depthWrite: false, fog: false, toneMapped: false,
});
export const rain = (() => {
    const pos = [], end = [], r = rng(515);
    for (let i = 0; i < RAIN_N; i++) { const x = r() * 70, y = r() * 50, z = r() * 70; pos.push(x, y, z, x, y, z); end.push(0, 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("aEnd", new THREE.Float32BufferAttribute(end, 1));
    const m = new THREE.LineSegments(g, rainMat); m.frustumCulled = false; m.visible = false; scene.add(m); return m;
})();

// the forecast for a flight from here to t: weather, wind, and a seed for where the showers are
export function forecast(t) {
    const r = rng(Math.imul(t.n * 131 + save.at * 31 + save.trips * 7 + 1, 0x85ebca6b) ^ 0xc2b2ae35); r();
    const p = r(), kind = t.easy || t.n < 2 ? (p < 0.75 ? "fair" : "hazy") : p < 0.42 ? "fair" : p < 0.62 ? "hazy" : p < 0.86 ? "scattered" : "showers";
    const w0 = t.wind0, veer = (r() - 0.5) * 1.2, k = 0.6 + r() * 0.8;
    return { kind, wind: t.easy ? { from: w0.from + veer * 0.25, spd: w0.spd * Math.min(k, 1) } : { from: w0.from + veer, spd: w0.spd * k * (kind === "showers" ? 1.2 : 1) }, seed: r() * 1e9 | 0 };
}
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
