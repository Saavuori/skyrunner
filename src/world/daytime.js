import * as THREE from "three";
import { V3, clamp, smooth } from "../util.js";
import { save } from "../progress.js";
import { groundAt } from "./jobs.js";
import { LIGHT_UNIT, SKY, SUN, camera, glowTex, lin, renderer, scene } from "../render/graphics.js";
import { CURVE } from "../data/terrain.js";
import { MOON, bakeEnv, fogDensity, hemi, skyUniforms, srgbOut, sun } from "../render/sky.js";
import { attribute, max, positionView, screenDPR, texture, uniform, uv } from "three/tsl";
import { seaU } from "../render/sea.js";
import { GREY, RAIN_N, SKY0, cloudMat, cloudMatDark, clouds, rain, rainMat, shaftMat, shafts, wx } from "./weather.js";
import { landLight } from "../plane/model.js";
import { ac, rainGain } from "../audio.js";
import { st, wind, windV } from "../flight/physics.js";
import { state } from "../game.js";

// ---------- time of day ----------
// The clock runs twelve times faster than real time in the air (an hour every five minutes) and moves on while you
// turn round on the ground. The sun rises in the east, crosses the northern sky at up to 62° and sets in the west;
// below the horizon the moon takes over the light, the stars come out and the runway lights glow. The sky follows
// the sun's height through golden hour, sunset and twilight to night, and the weather greys it on top.
export let clock = save.clock;
export const LIGHT = new V3().copy(SUN);   // where the light comes from: the sun by day, the moon by night
export function sunAt(h, out = new V3()) {
    const a = (h - 6) / 12 * Math.PI, i = 62 * Math.PI / 180;
    return out.set(Math.cos(a), Math.sin(a) * Math.sin(i), -Math.sin(a) * Math.cos(i));
}
// sky colours by the sun's height in degrees: [height, zenith, horizon, ground]
const SKY_KEYS = [[-14, "#04091a", "#0f1a30", "#080d18"], [-6, "#142349", "#3e4669", "#1f2435"], [-1, "#28406f", "#c98a6c", "#47465a"],
    [4, "#365c96", "#efb586", "#676b7e"], [12, "#2e63a9", "#e2d0b2", "#7a92a8"], [25, "#2a68ae", "#bcd2e2", "#7f9cb2"]].map(([e, z, h, g]) => [e, new THREE.Color(z), new THREE.Color(h), new THREE.Color(g)]);
const _c1 = new THREE.Color(), _c2 = new THREE.Color();
function keyed(e, k) {
    let i = 0; while (i < SKY_KEYS.length - 1 && e > SKY_KEYS[i + 1][0]) i++;
    const a = SKY_KEYS[i], b = SKY_KEYS[Math.min(i + 1, SKY_KEYS.length - 1)], t = b === a ? 0 : clamp((e - a[0]) / (b[0] - a[0]), 0, 1);
    return _c1.copy(a[k]).lerp(b[k], t);
}
const sunElev = () => Math.asin(clamp(SUN.y, -1, 1)) * 180 / Math.PI;
// how dark it is: 0 by day, 1 at night
const nightK = () => smooth(-1, -9, sunElev());
export const isNight = (h = clock) => { const e = Math.asin(sunAt(h).y) * 180 / Math.PI; return e < -4; };
export const clockText = h => { const m = Math.round(((h % 24) + 24) % 24 * 60) % 1440; return String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0"); };
let bakedAt = 999;
// sky, sun, moon, haze, sea and clouds for the clock and the weather
export function applySky(force) {
    sunAt(clock, SUN);
    const e = sunElev(), day = smooth(-3, 8, e), nk = nightK(), W = wx;
    for (const [k, i] of [["zenith", 1], ["horizon", 2], ["ground", 3]]) { SKY0[k].copy(keyed(e, i)); SKY[k].copy(SKY0[k]).lerp(_c2.copy(GREY[k]).multiplyScalar(1 - 0.85 * nk), W.grey); }
    // the moon rides opposite the sun, never lower than 20°
    MOON.set(-SUN.x, Math.max(0.35, -SUN.y), -SUN.z).normalize();
    skyUniforms.uNight.value = nk * (1 - 0.8 * W.grey);
    LIGHT.copy(day > 0.02 ? SUN : MOON);
    if (day > 0.02) { LIGHT.y = Math.max(LIGHT.y, 0.06); LIGHT.normalize(); }
    // sunlight warms and weakens towards the horizon; moonlight is faint and blue
    const warm = smooth(18, 2, e) * smooth(-7, -1, e);
    sun.color.copy(lin("#fff1dc")).lerp(lin("#ff9a52"), warm);
    sun.intensity = (day > 0.02 ? 2.4 * day * W.sun : 0.32 * nk * (1 - 0.6 * W.grey)) * LIGHT_UNIT;
    if (day <= 0.02) sun.color.copy(lin("#8ea6d8"));
    hemi.intensity = (0.15 + 0.35 * W.grey) * (1 - 0.7 * nk) * LIGHT_UNIT;
    renderer.toneMappingExposure = (1 - 0.1 * W.grey) * (1 + 0.6 * nk);
    seaU.uSunI.value = W.sun * W.sun * smooth(-2, 6, e);
    seaU.uSunC.value.setRGB(1, 0.92 - 0.3 * warm, 0.78 - 0.45 * warm);
    seaU.uDeep.value.set("#0b3a56").multiplyScalar(0.2 + 0.8 * smooth(-6, 10, e));
    const L = 0.12 + 0.88 * smooth(-8, 6, e), moonTint = _c1.setRGB(1, 1, 1).lerp(_c2.setRGB(0.72, 0.84, 1.2), nk).clone();
    cloudMat.uniforms.uLit.value.set("#ffffff").lerp(_c2.set("#ffc29a"), warm * 0.8).lerp(GREY.horizon, W.grey * 0.6).multiplyScalar(L).multiply(moonTint);
    cloudMat.uniforms.uShade.value.set("#94a2b4").lerp(_c2.set("#7a6c86"), warm * 0.6).lerp(_c2.set("#5c6672"), W.grey).multiplyScalar(L).multiply(moonTint);
    cloudMatDark.uniforms.uLit.value.set("#8f98a2").multiplyScalar(L); cloudMatDark.uniforms.uShade.value.set("#4c5560").multiplyScalar(L);
    shaftMat.uniforms.uLight.value = rainMat.uniforms.uLight.value = 0.2 + 0.8 * L;
    rwGlowMat.uniforms.uK.value = smooth(4, -2, e);
    landLight.intensity = 3 * smooth(3, -3, e) * LIGHT_UNIT;
    // the image-based light is a baked sky: bake it again when the sky has changed enough to see
    if (force || Math.abs(e - bakedAt) > 1.5) { bakedAt = e; bakeEnv(); }
}
// runway lights at night: a glow on every edge and threshold light, never smaller than a few pixels
// (sizes in device pixels, as uScale is: divided by the pixel ratio for three.js)
export const rwGlowMat = (() => {
    const uScale = uniform(1), uK = uniform(0);
    const m = new THREE.PointsNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, fog: false, sizeAttenuation: false });
    m.positionNode = attribute("aPos", "vec3");
    m.sizeNode = max(3.5, uScale.mul(6).div(positionView.z.negate())).div(screenDPR);
    m.colorNode = srgbOut(attribute("aCol", "vec3").mul(texture(glowTex, uv()).a).mul(uK));
    m.uniforms = { uScale, uK };
    return m;
})();
// rain at a point: 1 in the heart of a shower, 0 outside; and the shower it belongs to
export function rainAt(x, y, z) {
    let k = 0, cell = null;
    for (const c of wx.cells) {
        const v = smooth(c.R, c.R * 0.35, Math.hypot(x - c.x, z - c.z)) * smooth(wx.base + 150, wx.base, y);
        if (v > k) { k = v; cell = c; }
    }
    return { k, cell };
}
// the air the plane meets beyond the steady wind: rising air under cumulus, sinking air and an outflow under showers,
// and how rough it is
const airOut = { up: 0, ox: 0, oz: 0, turb: 0, rain: 0, cell: null };
export function airAt(p) {
    const agl = p.y - Math.max(0, groundAt(p.x, p.z));
    let up = 0, turb = 0, ox = 0, oz = 0;
    if (wx.therm > 0) for (const c of clouds) {
        if (c.userData.cell || !c.visible) continue;
        const W = c.geometry.userData.W, ex = (p.x - c.position.x) / (W * 0.45), ez = (p.z - c.position.z) / (W * 0.25), e = ex * ex + ez * ez;
        if (e >= 1) continue;
        const core = (1 - e) * (1 - e), h = smooth(30, 200, agl) * smooth(c.position.y + 80, c.position.y - 120, p.y);
        up += 1.8 * wx.therm * core * h; turb += 0.7 * wx.therm * core * h;
    }
    const { k, cell } = rainAt(p.x, p.y, p.z);
    if (cell) {
        const d = Math.hypot(p.x - cell.x, p.z - cell.z) || 1, low = 1 - clamp(agl / 250, 0, 1), out = 6 * smooth(0, 0.5, k) * low;
        up -= 3 * k * clamp(agl / 80, 0.3, 1); ox = (p.x - cell.x) / d * out; oz = (p.z - cell.z) / d * out; turb += 1.4 * k;
    }
    return Object.assign(airOut, { up, ox, oz, turb, rain: k, cell });
}
// each frame: showers drift with the wind and their clouds and rain shafts go with them; the haze thickens in rain
export function weatherFrame(dt, tt) {
    const wvx = -Math.sin(wind.from) * wind.spd, wvz = Math.cos(wind.from) * wind.spd;
    for (const c of wx.cells) { c.x += wvx * dt; c.z += wvz * dt; }
    clouds.forEach(c => { const cl = c.userData.cell; if (cl) c.position.set(cl.x + c.userData.off[0], c.userData.off[2], cl.z + c.userData.off[1]); });
    shafts.forEach((m, i) => { const c = wx.cells[i]; m.visible = !!c; if (c) m.position.set(c.x, (wx.base + 40) / 2 - 20, c.z); });
    shaftMat.uniforms.uTime.value = tt;
    const k = rainAt(camera.position.x, camera.position.y, camera.position.z).k;
    // the haze thins with height: high up the view reaches far enough to see the planet's curve
    const d = (wx.vis + 0.0007 * k) / (1 + Math.max(0, camera.position.y - CURVE.hazeFrom) / CURVE.hazeScale);
    fogDensity.value = d;
    rain.visible = k > 0.02; rainMat.uniforms.uK.value = k;
    if (rain.visible) {
        rainMat.uniforms.uCam.value.copy(camera.position); rainMat.uniforms.uTime.value = tt;
        rainMat.uniforms.uRel.value.set(windV.x - st.vel.x, -9 - st.vel.y, windV.z - st.vel.z);
        rain.geometry.setDrawRange(0, save.gfx === "high" ? RAIN_N * 2 : RAIN_N);
    }
    if (rainGain) rainGain.gain.setTargetAtTime(state === "fly" ? 0.09 * k : 0, ac.currentTime, 0.3);
}

// other modules can read these, but only this one can assign them: they go through these setters
export function setClock(v) { clock = v; return v; }
