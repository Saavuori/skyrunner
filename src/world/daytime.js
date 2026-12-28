import * as THREE from "three";
import { V3, clamp, smooth } from "../util.js";
import { save } from "../progress.js";
import { groundAt } from "./jobs.js";
import { LOOK_NEW } from "../render/surfaces.js";
import { SHADE } from "../data/surfaces.js";
import { LIGHT_UNIT, SKY, SUN, camera, glowTex, lin, renderer, scene } from "../render/graphics.js";
import { CURVE } from "../data/terrain.js";
import { MOON, SKYLIGHT, bakeEnv, bakeSky, lightU, fogDensity, hemi, skyFrame, skyUniforms, srgbOut, sun } from "../render/sky.js";
import { transmittance } from "../render/atmosphere.js";
import { attribute, max, positionView, screenDPR, texture, uniform, uv } from "three/tsl";
import { seaU } from "../render/sea.js";
import { GREY, RAIN_N, SKY0, cloudFrame, clouds, rain, rainMat, setCloudLight, shaftMat, shafts, wx } from "./weather.js";
import { landLight } from "../plane/model.js";
import { ac, rainGain } from "../audio.js";
import { st, wind, windV } from "../flight/physics.js";
import { cloudLift, slopeLift } from "../flight/lift.js";
import { state } from "../game.js";
import { draw } from "../render/tier.js";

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
const sunElev = () => Math.asin(clamp(SUN.y, -1, 1)) * 180 / Math.PI;
// how dark it is: 0 by day, 1 at night
const nightK = () => smooth(-1, -9, sunElev());
export const isNight = (h = clock) => { const e = Math.asin(sunAt(h).y) * 180 / Math.PI; return e < -4; };
export const clockText = h => { const m = Math.round(((h % 24) + 24) % 24 * 60) % 1440; return String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0"); };
const _c1 = new THREE.Color(), _c2 = new THREE.Color();
let bakedAt = 999, skyAt = { e: 999, h: -1e9 };
const _T = [0, 0, 0], _T0 = [0, 0, 0], _c3 = new THREE.Color(), GROUND0 = hemi.groundColor.clone();
// sky, sun, moon, haze, sea and clouds for the clock and the weather. The sky comes from the atmosphere
// (render/sky.js bakeSky), worked out again when the sun has moved a little, the camera has climbed or the weather
// changed; the sunlight's colour and strength are the sun's light left after its path through the air, and the
// sky's light (the hemisphere light, the clouds' shadowed sides) is the baked sky's own average colour.
export function applySky(force) {
    sunAt(clock, SUN);
    const e = sunElev(), day = smooth(-3, 8, e), nk = nightK(), W = wx, camH = clamp(camera.position.y, 0, 12000);
    if (force || Math.abs(e - skyAt.e) > 0.35 || Math.abs(camH - skyAt.h) > 350) {
        skyAt = { e, h: camH };
        bakeSky({ sunEl: e * Math.PI / 180, camH, turb: W.turb, grey: W.grey, greyCols: GREY, greyK: (1 - 0.85 * nk) * (0.45 + 0.55 * smooth(-4, 25, e)), night: nk * (1 - 0.8 * W.grey) }, force);
    }
    for (const k of ["zenith", "horizon", "ground"]) SKY0[k].copy(SKY[k]);
    // the moon rides opposite the sun, never lower than 20°
    MOON.set(-SUN.x, Math.max(0.35, -SUN.y), -SUN.z).normalize();
    skyUniforms.uNight.value = nk * (1 - 0.8 * W.grey);
    LIGHT.copy(day > 0.02 ? SUN : MOON);
    if (day > 0.02) { LIGHT.y = Math.max(LIGHT.y, 0.06); LIGHT.normalize(); }
    // sunlight through the air: white at noon, gold low down, red as it sets (against the noon sun's own colour)
    transmittance(camH, Math.sin(Math.max(e, -2) * Math.PI / 180), _T); transmittance(camH, 0.87, _T0);
    // (the eye adapts to the light's colour: with the sun well up, only part of the physical warming shows; low down,
    // all of it)
    const tl = (0.2126 * _T[0] + 0.7152 * _T[1] + 0.0722 * _T[2]) / (0.2126 * _T0[0] + 0.7152 * _T0[1] + 0.0722 * _T0[2]), adapt = 0.35 + 0.65 * smooth(20, 2, e);
    const tr = _T.map((v, i) => Math.pow(v / _T0[i], adapt)), mx = Math.max(tr[0], tr[1], tr[2], 1e-6);
    const warm = smooth(18, 2, e) * smooth(-7, -1, e);
    sun.color.copy(lin("#fff6ea")).multiply(_c3.setRGB(tr[0] / mx, tr[1] / mx, tr[2] / mx));
    sun.intensity = (day > 0.02 ? 2.4 * W.sun * Math.sqrt(clamp(tl, 0, 1)) * smooth(-2.5, 2, e) : 0.32 * nk * (1 - 0.6 * W.grey)) * LIGHT_UNIT;
    if (day <= 0.02) sun.color.copy(lin("#8ea6d8"));
    lightU.uSunCol.value.copy(sun.color).multiplyScalar(day > 0.02 ? sun.intensity / LIGHT_UNIT : 0);
    // the sky's light: its own colour (blue by day, warmer at dusk, grey under cloud)
    // (as bright as the hemisphere light was tuned at, #cfe2f4: only its colour follows the sky)
    hemi.color.copy(SKYLIGHT.sky).lerp(_c3.setRGB(1, 1, 1), 0.7).multiplyScalar(0.74);
    hemi.intensity = (0.15 + 0.35 * W.grey) * (1 - 0.7 * nk) * LIGHT_UNIT;
    // as the sun sinks the sky keeps lighting the shade: it weighs more against the sun, and the eye opens up to it
    // (?surfaces=old: without it) and the light that comes back off the sunlit ground and sea, on whatever faces it: the
    // hemisphere light's lower half, so cliffs and undersides out of the sun are lit from below, warm, and not by the blue
    // sky alone. Low sun lights the slopes facing it more than the level ground, hence the least height
    if (LOOK_NEW) {
        const low = smooth(28, 5, e) * smooth(-5, 2, e), was = hemi.intensity;
        hemi.color.lerp(_c3.copy(sun.color).lerp(_c1.setRGB(1, 1, 1), 0.45).multiplyScalar(0.74), 0.85 * low);
        hemi.intensity *= 1 + SHADE.dusk * low;
        scene.environmentIntensity = 1 - SHADE.lessBlue * low;
        sun.intensity *= 1 + SHADE.goldSun * low;
        const back = day > 0.02 ? sun.intensity * Math.max(Math.sin(e * Math.PI / 180), SHADE.least * smooth(-2, 4, e)) * SHADE.ground : 0;
        hemi.groundColor.copy(GROUND0).multiplyScalar(was).add(_c3.copy(sun.color).multiply(_c1.setRGB(...SHADE.tint)).multiplyScalar(back)).multiplyScalar(1 / Math.max(hemi.intensity, 1e-3));
        hemi.userData.low = low; hemi.userData.env = scene.environmentIntensity; (sun.userData.col = sun.userData.col || new THREE.Color()).copy(sun.color);
        hemi.userData.dim = NaN;   // (world/epicland.js lays its own over these: it reads them again)
    }
    renderer.toneMappingExposure = (1 - 0.1 * W.grey) * (1 + 0.6 * nk);
    seaU.uSunI.value = W.sun * W.sun * smooth(-2, 6, e);
    seaU.uSunC.value.setRGB(...[tr[0] / mx, tr[1] / mx, tr[2] / mx].map(v => Math.pow(v, 1 / 2.2)));
    seaU.uDeep.value.set("#0b3a56").multiplyScalar(0.2 + 0.8 * smooth(-6, 10, e));
    // the clouds: lit by the sun's colour, their shadowed sides by the sky's; dimmer through dusk, moonlit at night
    const L = 0.12 + 0.88 * smooth(-8, 6, e), moonTint = _c1.setRGB(1, 1, 1).lerp(_c2.setRGB(0.72, 0.84, 1.2), nk).clone();
    const sunD = _c2.setRGB(...[tr[0] / mx, tr[1] / mx, tr[2] / mx].map(v => Math.pow(v, 1 / 2.2))).clone();
    // (under the stratus less sunlight reaches the clouds; at dusk the sky round the horizon lights their shadowed sides)
    setCloudLight(sunD.clone().lerp(GREY.horizon, W.grey * 0.5).multiplyScalar(L * (0.55 + 0.45 * smooth(-3, 6, e)) * (1 - 0.55 * W.deck)).multiply(moonTint),
        _c2.copy(SKYLIGHT.skyDisp).lerp(SKY.horizon, 0.4 * (1 - warm)).lerp(SKY.zenith, 0.3 * warm).lerp(GREY.horizon, W.grey * 0.6).multiplyScalar((0.9 + 0.1 * day) * (1 + 0.9 * warm)).multiply(moonTint), L, warm,
        sunD.clone().multiplyScalar(L * (0.55 + 0.45 * smooth(-3, 6, e))).multiply(moonTint));
    skyUniforms.uAureole.value.copy(sunD).multiplyScalar(smooth(-2, 1, e) * (1 - W.grey) * (0.5 + 0.25 * W.turb));
    skyUniforms.uCirrus.value = W.cirrus;
    skyUniforms.uCirrusLit.value.copy(sunD).multiplyScalar(0.25 + 0.7 * smooth(-4, 4, e)).lerp(_c2.set("#c9d1e0"), 0.25 * day);
    skyUniforms.uCirrusShade.value.copy(SKY.horizon).multiplyScalar(0.92);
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
// the rising air a motor glider sails on (flight/lift.js): along the slopes that face the wind, and under the cumulus there are
export function risingAt(p) {
    const agl = p.y - Math.max(0, groundAt(p.x, p.z));
    let up = slopeLift(groundAt, p.x, p.y, p.z, -Math.sin(wind.from) * wind.spd, Math.cos(wind.from) * wind.spd), most = 0;
    if (wx.therm > 0) for (const c of clouds) if (!c.userData.cell && c.visible) most = Math.max(most, cloudLift(c.position.x, c.position.z, c.geometry.userData.W * 0.5, c.position.y, p.x, p.y, p.z, agl));
    return up + most * Math.min(1, wx.therm) - 3 * rainAt(p.x, p.y, p.z).k * clamp(agl / 80, 0.3, 1);
}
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
    // (a shaft reaches up to its cloud, raised over high ground, world/weather.js liftClouds)
    shafts.forEach((m, i) => { const c = wx.cells[i]; m.visible = !!c; if (c) { const H = wx.base + 40 + (c.lift || 0); m.scale.y = H; m.position.set(c.x, H / 2 - 20, c.z); } });
    shaftMat.uniforms.uTime.value = tt;
    const k = rainAt(camera.position.x, camera.position.y, camera.position.z).k;
    // the haze thins with height: high up the view reaches far enough to see the planet's curve
    const d = (wx.vis + 0.0007 * k) / (1 + Math.max(0, camera.position.y - CURVE.hazeFrom) / CURVE.hazeScale);
    // inside a cloud (or the stratus layer) the haze closes in to a hundred metres or so, in the cloud's own colour
    fogDensity.value = Math.max(d, cloudFrame(dt, tt, wvx, wvz) * 0.014);
    // the sky being worked out over a few frames (render/sky.js)
    skyFrame();
    rain.visible = k > 0.02; rainMat.uniforms.uK.value = k;
    if (rain.visible) {
        rainMat.uniforms.uCam.value.copy(camera.position); rainMat.uniforms.uTime.value = tt;
        rainMat.uniforms.uRel.value.set(windV.x - st.vel.x, -9 - st.vel.y, windV.z - st.vel.z);
        rain.geometry.setDrawRange(0, RAIN_N * 2 * draw().rain);
    }
    if (rainGain) rainGain.gain.setTargetAtTime(state === "fly" ? 0.09 * k : 0, ac.currentTime, 0.3);
}

// other modules can read these, but only this one can assign them: they go through these setters
export function setClock(v) { clock = v; return v; }
