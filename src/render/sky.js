import * as THREE from "three";
import { Fn, If, shadow as shadowNode, abs, acos, asin, clamp, cos, cross, dot, exp, float, floor, fract, length, max, min, mix, normalize, positionLocal, positionWorld, cameraPosition, pow, sign, sin, smoothstep, sqrt, step, texture, vec2, vec3, vec4, positionView, luminance, materialEnvIntensity, sRGBTransferEOTF, sRGBTransferOETF, premultiplyAlpha, diffuseColor } from "three/tsl";
import { uniform, uniformArray } from "./uniforms.js";
import { V3 } from "../util.js";
import { LAYER, LIGHT_UNIT, SKY, SUN, lin, renderer, scene, tileNoise } from "./graphics.js";
import { SV, rowElev, skyRadiance, setTurbidity, transmittance } from "./atmosphere.js";
import { ATMOSPHERE as ATM } from "../data/weather.js";
import { DAYLIGHT as DL } from "../data/light.js";
import { EXPOSURE, fromDisplay, shownJS, toDisplay } from "./tone.js";
import { cfU, cloudMap } from "./cloudfield.js";
import { AIR } from "../data/graphics.js";
import { draw } from "./tier.js";
import { CSMShadowNode } from "three/addons/csm/CSMShadowNode.js";
import { KEEP, keeps, listsBack } from "./shadowkeep.js";

// ---------- sky: the atmosphere's colours, shared by the sky dome, the sea's reflections, the haze and the lighting ----------
// The shaders are written in TSL, three.js's shading language, which compiles to WGSL for WebGPU.
// Uniforms hold the very objects the game changes (SUN, SKY's colours, MOON), so changing those reaches every shader.
// The sky's colour comes from a table worked out on the CPU from a physically based atmosphere (render/atmosphere.js):
// one texture read per pixel. bakeSky() fills it for the sun's height, the camera's height and the weather (in steps
// over a few frames as the clock runs, at once when forced); it also sets SKY's colours (the zenith, the horizon and
// the ground beyond it, as the colours shown, as the rest of the game has always read them) and SKYLIGHT (the sunlight
// through the air and the sky's own light, for the lights and the clouds), so everything lit agrees with the sky.
// The table holds light, on the same scale as the sun's: one sun (SUN_TOP, above the air) lights both the ground and the
// air, so the sky is as bright against a sunlit wall as it is outside. The eye getting used to a low sun is one number
// (adaptTo) that both are multiplied by.
export const MOON = new V3(0, 1, 0);
export const skyUniforms = { uMoon: uniform(MOON), uNight: uniform(0), uSun: uniform(SUN), uZenith: uniform(SKY.zenith), uHorizon: uniform(SKY.horizon), uGround: uniform(new THREE.Color(0.25, 0.32, 0.4)),
    uSunDisc: uniform(new THREE.Color(1, 0.95, 0.85)), uAureole: uniform(new THREE.Color(0, 0, 0)), uCirrus: uniform(0), uCirrusOff: uniform(new THREE.Vector2()),
    uCirrusLit: uniform(new THREE.Color(1, 1, 1)), uCirrusShade: uniform(new THREE.Color(0.7, 0.75, 0.85)), uFogTint: uniform(new THREE.Vector4(1, 1, 1, 0)), uSunOpen: uniform(1), uInCloud: uniform(0) };
const U = skyUniforms;
// the sky view table (render/atmosphere.js SV): half floats, so the gradients don't band; filtered, clamped
const LUT = { data: new Uint16Array(SV.W * SV.H * 4), back: new Float32Array(SV.W * SV.H * 3), row: SV.H, want: null, have: null };
export const skyLUT = new THREE.DataTexture(LUT.data, SV.W, SV.H, THREE.RGBAFormat, THREE.HalfFloatType);
skyLUT.magFilter = skyLUT.minFilter = THREE.LinearFilter; skyLUT.wrapS = skyLUT.wrapT = THREE.ClampToEdgeWrapping; skyLUT.generateMipmaps = false;
// what the lights read: the sun's colour (linear, brightest channel 1) and strength (1 at noon) through the air from
// the camera's height, the sky's average colour above (linear, its mean 1) and how bright the sky is, and the
// colours the clouds are lit with (in sRGB); E: what a sun of 1 is multiplied by, the eye's adapting included
export const SKYLIGHT = { sun: new THREE.Color(1, 1, 1), sunK: 1, sky: new THREE.Color(1, 1, 1), skyK: 1, sunDisp: new THREE.Color(1, 1, 1), skyDisp: new THREE.Color(0.7, 0.8, 0.95), E: 1 };
const lum = c => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
// the sunlight above the air: what the noon sun's strength on the ground (DAYLIGHT.noon, a white wall's light) was before it
// came through it
const SUN_TOP = DL.noon * Math.PI / lum(transmittance(300, 0.87, [0, 0, 0]));
// how much the eye (or a camera) opens up as the light falls: the ground's light at noon over the light now, partly
// (DAYLIGHT.adapt; 1 would show dusk as bright as noon), and no more than DAYLIGHT.most
const flat = e => { const s = Math.sin(e), T = lum(transmittance(300, Math.max(s, -0.2), [0, 0, 0])); return Math.max(0, s) * T + DL.sky * Math.max(0.0005, smoothJS(-0.12, 0.45, s) ** 2); };
export const adaptTo = e => Math.min(DL.most, Math.pow(flat(62 * Math.PI / 180) / flat(e), DL.adapt));
const s2l = x => x <= 0.04045 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4);
const smoothJS = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const NIGHT = { z: new THREE.Color(ATM.night.zenith), h: new THREE.Color(ATM.night.horizon) };
// the sky for p = { sunEl (radians), camH (m), turb, grey (0 to 1), greyCols: { zenith, horizon, ground }, night (0 to 1) }:
// rows j0 to j1 of the table, in light
const _r = [0, 0, 0], _o = [0, 0, 0], lit3 = c => c.toArray().map(v => s2l(v) / EXPOSURE.base);
function bakeRows(p, j0, j1) {
    const G = p.greyCols, gz = lit3(G.zenith), gh = lit3(G.horizon), nz = lit3(NIGHT.z), nh = lit3(NIGHT.h), gk = p.greyK * DL.overcast, sat = DL.saturation + DL.evening * smoothJS(0.35, 0.05, p.sunEl);
    for (let j = j0; j < j1; j++) {
        const el = Math.max(rowElev(j / (SV.H - 1)), 0.002), up = Math.sqrt(el / (Math.PI / 2));
        for (let i = 0; i < SV.W; i++) {
            skyRadiance(p.camH, el, i / (SV.W - 1) * Math.PI, p.sunEl, _r, 16);
            // (a little more colour than the physics gives: photographs and eyes see more)
            const l0 = lum(_r), k = (j * SV.W + i) * 3;
            for (let c = 0; c < 3; c++) {
                // the weather greys it (overcast is brightest at the horizon), and the night has its own faint blue
                const g = gh[c] + (gz[c] - gh[c]) * up, n = nh[c] + (nz[c] - nh[c]) * up;
                const day = Math.max(0, l0 + (_r[c] - l0) * sat) * p.E;
                LUT.back[k + c] = day + (g * gk - day) * p.grey + n * p.night;
            }
        }
    }
}
const at = (i, j, out) => { const k = (j * SV.W + i) * 3; out[0] = LUT.back[k]; out[1] = LUT.back[k + 1]; out[2] = LUT.back[k + 2]; return out; };
const rowOf = el => Math.round(Math.sqrt(Math.max(0, el) / (Math.PI / 2)) * (SV.H - 1));
// the table is done: upload it, and work out what the rest of the game reads from it
function finish(p) {
    for (let k = 0, q = 0; k < LUT.back.length; k += 3, q += 4) {
        LUT.data[q] = THREE.DataUtils.toHalfFloat(LUT.back[k]); LUT.data[q + 1] = THREE.DataUtils.toHalfFloat(LUT.back[k + 1]); LUT.data[q + 2] = THREE.DataUtils.toHalfFloat(LUT.back[k + 2]); LUT.data[q + 3] = 15360;
    }
    skyLUT.needsUpdate = true;
    const hz = [0, 0, 0], avg = [0, 0, 0], jh = rowOf(0.02), jt = SV.H - 1;
    for (let i = 0; i < SV.W; i++) { at(i, jh, _o); for (let c = 0; c < 3; c++) hz[c] += _o[c] / SV.W; }
    // (SKY: the colours shown, for the game's own use; the shaders' uniforms below are light)
    shownJS(hz, _o); SKY.horizon.setRGB(..._o); SKY.ground.setRGB(_o[0] * 0.72, _o[1] * 0.75, _o[2] * 0.72);
    at(0, jt, _r); shownJS(_r, _o); SKY.zenith.setRGB(..._o);
    // the dome below the horizon: the horizon's light, a sea's share of it
    U.uGround.value.setRGB(hz[0] * 0.45, hz[1] * 0.5, hz[2] * 0.52);
    // the sky's light: the average of the upper half (in light, not display values), its colour and its strength
    let n = 0;
    for (let j = rowOf(0.05); j < SV.H; j += 2) for (let i = 0; i < SV.W; i += 4) { at(i, j, _o); for (let c = 0; c < 3; c++) avg[c] += _o[c]; n++; }
    const al = lum(avg) / n || 1e-6;
    SKYLIGHT.sky.setRGB(avg[0] / n / al, avg[1] / n / al, avg[2] / n / al); SKYLIGHT.skyK = al;
    SKYLIGHT.skyDisp.setRGB(...shownJS(avg.map(v => v / n), _o));
    // the sun through the air from here, against the noon sun's
    const T = transmittance(p.camH, Math.sin(Math.max(p.sunEl, -0.2))), T0 = transmittance(p.camH, 0.87, [0, 0, 0]);
    const t = T.map((v, i) => v / T0[i]), mx = Math.max(...t, 1e-6);
    SKYLIGHT.sun.setRGB(t[0] / mx, t[1] / mx, t[2] / mx); SKYLIGHT.sunK = lum(t);
    SKYLIGHT.sunDisp.setRGB(...SKYLIGHT.sun.toArray().map(v => Math.pow(v, 1 / 2.2)));
    SKYLIGHT.E = p.E;
    U.uSunDisc.value.copy(SKYLIGHT.sun);
    LUT.have = p;
}
// asks for the sky for p: at once (force: the weather or the clock jumped), or spread over the next frames (skyFrame)
export function bakeSky(p, force) {
    p.E = SUN_TOP * adaptTo(p.sunEl);
    setTurbidity(p.turb);
    if (force) { bakeRows(p, 0, SV.H); finish(p); LUT.want = null; LUT.row = SV.H; return; }
    LUT.want = p; LUT.row = 0;
}
// each frame: three more rows of a table being worked out (about 0.4 ms here, 1.5 ms on a phone's CPU; a table every
// 16 frames); true when one has just been finished
export function skyFrame() {
    const p = LUT.want;
    if (!p) return false;
    const j1 = Math.min(SV.H, LUT.row + 3);
    bakeRows(p, LUT.row, j1); LUT.row = j1;
    if (j1 < SV.H) return false;
    finish(p); LUT.want = null;
    return true;
}
export const skyBaked = () => LUT.have;
// the sky's light in direction d (unit vector): the table, by the angle from the sun's azimuth and the
// height above the horizon, plus the sun's aureole (too sharp for the table)
// (halo: how much of the sun's sharp glow goes with it; the haze takes less, or a mountain under a low sun wore a
// bright upright bar)
const skyWith = Fn(([d, narrow]) => {
    // (only with a low sun: from 25 degrees up the haze is what it was)
    const halo = mix(float(1), narrow, smoothstep(0.2, 0.42, U.uSun.y).oneMinus());
    const sl = max(length(U.uSun.xz), 1e-4), dl = max(length(d.xz), 1e-4);
    // (for the haze the glow towards the sun is spread over a wider bearing, and wider yet where the land stands between
    // the eye and the sun, uSunOpen: at its narrowest it lay on a mountain before the sun as a bright column)
    const u0 = acos(clamp(dot(d.xz.div(dl), U.uSun.xz.div(sl)), -1, 1)).div(Math.PI), spread = float(1).sub(halo).mul(mix(float(0.6), float(0.22), U.uSunOpen)), u = sqrt(u0.mul(u0).add(spread.mul(spread))).min(1);
    const v = sqrt(asin(clamp(d.y, 0, 1)).div(Math.PI / 2));
    const c = texture(skyLUT, vec2(u.mul((SV.W - 1) / SV.W).add(0.5 / SV.W), v.mul((SV.H - 1) / SV.H).add(0.5 / SV.H))).rgb;
    const s = max(dot(d, U.uSun), 0);
    return mix(c.add(U.uAureole.mul(pow(s, 1500).mul(1.6).add(pow(s, 70).mul(0.12))).mul(halo)), U.uGround, smoothstep(-0.25, 0, d.y).oneMinus());
});
export const skyColor = Fn(([d]) => skyWith(d, float(1)));
// aerial perspective: far things fade into the sky just above the horizon in their own direction,
// so the haze is warmer towards the sun and matches the sky behind each distant island or cloud
// Inside a cloud the haze turns the cloud's own grey-white: uFogTint (rgb, and how much) is set by world/weather.js.
// (with a low sun its colour changes from the warm one at eye level to the blue above over twice the height: on a mountain
// it was a level line at the height of the eye, warm land under it and cold over it)
export const hazeColor = Fn(([d]) => {
    const rise = max(d.y, 0).mul(mix(float(1), float(0.5), smoothstep(0.2, 0.42, U.uSun.y).oneMinus()));
    return mix(skyWith(normalize(vec3(d.x, rise, d.z)), float(0.3)), U.uFogTint.xyz, U.uFogTint.w);
});
// the haze's density: set by the weather and the rain
export const fogDensity = uniform(0.0001);
// how much of a thing `d` metres away is haze: real air's (AIR in src/data/graphics.js), or on Low the plain fog's square alone
const uAir = uniform(new THREE.Vector2(0, 1)), uAirTint = uniform(new THREE.Vector3(1, 1, 1));
export const hazeOf = d => { const q = d.mul(fogDensity); return exp(q.mul(q.mul(uAir.y).add(uAir.x)).negate()).oneMinus(); };
// the same share for red, green and blue
const airTint = f => pow(vec3(max(float(1).sub(f), 1e-5)), uAirTint).oneMinus();
export function airFrame() { const on = draw().air; uAir.value.set(on ? AIR.near : 0, on ? AIR.far : 1); uAirTint.value.set(...(on ? AIR.tint : [1, 1, 1])); }
airFrame();
// The clouds' shadows: the cover map (render/cloudfield.js) looked up where the ray from P towards the sun meets the
// clouds' lower part, its edge broken up by a little noise, so the shadows are the clouds' own shapes and drift with them
const cloudHash = Fn(([p]) => fract(sin(dot(p, vec2(127.1, 311.7))).mul(43758.5453)));
const cloudNoise = Fn(([p]) => {
    const i = floor(p), f = fract(p), u = f.mul(f).mul(f.mul(-2).add(3));
    return mix(mix(cloudHash(i), cloudHash(i.add(vec2(1, 0))), u.x), mix(cloudHash(i.add(vec2(0, 1))), cloudHash(i.add(vec2(1, 1))), u.x), u.y);
});
// how much of the sun the clouds hide at P (0 to 1)
export const cloudShade = Fn(([P]) => {
    const q = P.xz.add(U.uSun.xz.mul(cfU.uMid.sub(P.y).div(max(U.uSun.y, 0.08)))), d = q.sub(cfU.uAt);
    const m = texture(cloudMap, d.div(cfU.uSize).add(0.5));
    const wob = cloudNoise(q.div(70)).mul(0.5).add(cloudNoise(q.div(23).add(9)).mul(0.25)).add(0.25);
    // (soft and never quite black: the great clouds would put a whole island out at once)
    const c = smoothstep(0.03, 1.05, m.r.mul(wob.mul(0.7).add(0.55))).mul(0.8).mul(smoothstep(0.01, 0.04, m.g));
    return c.mul(smoothstep(-30, 0, P.y)).mul(smoothstep(0.03, 0.09, U.uSun.y)).mul(smoothstep(cfU.uSize.mul(0.487), cfU.uSize.mul(0.425), max(abs(d.x), abs(d.y))));
});
// ---------- the output stage ----------
// What every material ends with. The scene is drawn into the post chain's texture (render/post.js) in linear light,
// which the chain tone maps once for the whole frame; here a material's light is only faded into the haze by its
// distance: into hazeColor(), the sky behind it, rather than one flat fog colour. (The clouds' shadows are in the sun's own
// light, below: what lies in one keeps the sky's.) A material's own afterLight(c) step comes before the haze.
// The sky, the sea and the clouds write light themselves (they set `light`). The few materials that aren't tone mapped
// and don't (lamps, the instruments' faces, spray, the beacons' beams) write the colour they should show: it is turned
// back into light through the curve, so that the curve gives them their colour again; a white one becomes light about
// twelve times a white wall, which is what makes lamps bloom.
// Drawn straight to the screen (if the post chain fails) the stage does it all itself, as it did before the chain.
// Other render targets (the shore map, the baked sky, the effects' own passes) get the plain linear colour.
const hazeHere = hazeColor(normalize(positionWorld.sub(cameraPosition))), hazeFactor = hazeOf(positionView.z.negate());
scene.fogNode = vec4(0);   // only a marker that this scene is hazy (the hangar's isn't): the haze is mixed in below
// how the stage was built: "post" into the chain, "direct" to the screen. Part of every material's program cache key,
// so switching rebuilds them (OUT.direct()).
export const OUT = { mode: "post", direct() { OUT.mode = "direct"; for (const s of OUT.scenes) s.traverse(o => { const m = o.material; if (m) (Array.isArray(m) ? m : [m]).forEach(x => x.needsUpdate = true); }); }, scenes: [scene] };
const cacheKey = THREE.NodeMaterial.prototype.customProgramCacheKey;
THREE.NodeMaterial.prototype.customProgramCacheKey = function () { return cacheKey.call(this) + OUT.mode + (this.hazeNode ? "H" : "") + (this.light ? "L" : ""); };
// (hazeNode: a material's own share of haze, for things so tall that their tops stand out of it: world/epicland.js)
THREE.NodeMaterial.prototype.setupOutput = function (builder, out) {
    const rt = builder.renderer.getRenderTarget(), pipe = this.name === "RenderPipeline";
    let o = out;
    if (!pipe && (rt === null || rt.isSceneOut)) {
        let c = out.rgb;
        if (!this.toneMapped && !this.light) c = fromDisplay(sRGBTransferOETF(max(c, 0)));
        if (this.afterLight) c = this.afterLight(c);
        if (this.fog && builder.fogNode) c = mix(c, hazeHere, airTint(this.hazeNode || hazeFactor));
        o = vec4(rt === null ? toDisplay(c) : c, out.a);
    }
    return this.premultipliedAlpha ? premultiplyAlpha(o) : o;
};
// How strongly a material mirrors the sky is its own envMapIntensity times the scene's: three.js reads it only for a
// material with a picture of its own, and the scene's alone for the rest, so the numbers on the materials did nothing
materialEnvIntensity.onObjectUpdate(({ material: m, scene: s }) => m.envMap && m.envMap !== mirrorEnv ? m.envMapIntensity : s.environmentIntensity * (m.envMapIntensity ?? 1));
// marks a material whose colour is light already (the output stage leaves it so)
export function asLight(m) { m.light = true; return m; }
// A material that writes the colour it should show, in sRGB: this hands it to the output stage, which expects linear
// values and turns them into the light that shows as that colour.
export const srgbOut = c => sRGBTransferEOTF(max(c, 0));
// high cirrus: fibrous streaks on a layer 8 km up, drawn in the sky dome only (a tileable noise, stretched along the wind)
export const cloudNoiseTex = (() => {
    const N = 128, v = tileNoise(N, [[4, 1], [8, 0.6], [16, 0.35], [32, 0.2]], 4242), d = new Uint8Array(N * N * 4);
    for (let i = 0; i < N * N; i++) { d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = Math.round(v[i] * 255); d[i * 4 + 3] = 255; }
    const t = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
    return t;
})();
const cirrusTex = (() => {
    const N = 512, v = tileNoise(N, [[4, 1], [8, 0.6], [16, 0.4], [32, 0.26], [64, 0.16]], 977), d = new Uint8Array(N * N * 4);
    for (let i = 0; i < N * N; i++) { d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = Math.round(v[i] * 255); d[i * 4 + 3] = 255; }
    const t = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
    return t;
})();
const hash3 = p => fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))).mul(43758.5453));
// env: the sky as the surfaces' light and mirror: without the sun (the sun's own light shines on everything already),
// and below the horizon the light that comes back off the ground and the sea (uBounce)
const uBounce = uniform(new THREE.Color(0.2, 0.2, 0.17)), uNeutral = uniform(DL.neutral);
export const skyBounce = uBounce.value;
// the high cirrus laid over the sky's colour c in direction d: the dome's, and what a mirror shows of it (render/saltmirror.js)
export const cirrusOver = Fn(([d, sky]) => {
    const c = sky.toVar(), s = dot(d, U.uSun);
    // cirrus, lit by the sun (brighter looking towards it) and the sky's own light from below
    If(U.uCirrus.greaterThan(0.001).and(d.y.greaterThan(0.005)), () => {
        const p = d.xz.div(d.y.add(0.07)).mul(0.22).add(U.uCirrusOff).toVar();
        // (ice falling through the wind: threads drawn out along it, hooked and combed by slow swirls, in sheets with clear
        // sky between; and finer than any one thread, a veil)
        const at = (q, s, o) => texture(cirrusTex, q.mul(s).add(o)).r;
        const w = vec2(at(p, 0.21, 0.1), at(p, 0.21, 0.6)).sub(0.5).toVar(), q = p.add(w.mul(0.42)).toVar(), a = float(0.5).add(w.x.mul(0.5)), run = vec2(q.x.mul(a.cos()).add(q.y.mul(a.sin())), q.y.mul(a.cos()).sub(q.x.mul(a.sin()))).toVar();
        const sheet = at(p.add(w), 0.13, 0.3).mul(0.6).add(at(run, vec2(0.12, 0.4), 0.8).mul(0.4)), n1 = at(run, vec2(0.22, 1.5), 0), n2 = at(run, vec2(0.6, 4.1), 0.37).toVar(), n3 = at(run, vec2(1.7, 11), 0.71);
        const n = n1.mul(0.5).add(n2.mul(0.32)).add(n3.mul(0.18));
        const there = smoothstep(float(0.6).sub(U.uCirrus.mul(0.32)), float(0.88).sub(U.uCirrus.mul(0.26)), sheet);
        const k = there.mul(smoothstep(0.3, 0.8, n).mul(0.72).add(0.1)).mul(smoothstep(0.01, 0.16, d.y)).mul(0.8);
        const lit = mix(U.uCirrusShade, U.uCirrusLit, smoothstep(0.35, 0.85, n2)).add(U.uCirrusLit.mul(pow(max(s, 0), 12).mul(0.8)));
        c.assign(mix(c, lit, k));
    });
    return c;
});
function skyMaterial(env) {
    const colorNode = Fn(() => {
    const d = normalize(positionLocal), c = skyColor(d).toVar();
    const s = dot(d, U.uSun);
    c.assign(cirrusOver(d, c));
    if (env) {
        // (the eye takes most of the sky's blue out of the shade, as it does indoors by a lamp: so do we)
        const g = mix(c, uBounce, smoothstep(0.02, -0.06, d.y));
        return mix(g, vec3(luminance(g)), uNeutral);
    }
    // the sun's disc (0.9° across, larger than the real one so it reads on a phone), darker at its limb, coloured by
    // the air it shines through; bright enough to bloom
    const r = acos(clamp(s, -1, 1)).div(0.0079), disc = smoothstep(1, 0.92, r), limb = sqrt(max(float(1).sub(r.mul(r)), 0)).mul(0.6).add(0.4);
    c.addAssign(U.uSunDisc.mul(disc).mul(limb).mul(24).mul(smoothstep(-0.03, 0.01, U.uSun.y)));
    // night: the moon with its glow, the Milky Way and stars of a few sizes and colours, fading towards the horizon's haze
    const m = dot(d, U.uMoon), moon = smoothstep(0.99993, 0.99996, m);
    const mp = cross(d, U.uMoon), mare = texture(cloudNoiseTex, mp.xy.mul(18).add(0.2)).r;
    const moonC = vec3(0.95, 0.96, 1).mul(moon).mul(mare.mul(0.5).add(0.65)).mul(1.6).add(vec3(0.35, 0.42, 0.6).mul(pow(max(m, 0), 900).mul(0.12)));
    const sd = d.mul(300), id = floor(sd), h = hash3(id), tw = fract(h.mul(91.7)), tint = fract(h.mul(17.3));
    const star = step(0.9965, h).mul(smoothstep(0.45, 0.05, length(fract(sd).sub(0.5)))).mul(tw.mul(tw).mul(0.9).add(0.15));
    const starC = mix(vec3(1, 0.82, 0.65), vec3(0.75, 0.85, 1), tint).mul(star);
    // the Milky Way: a band round the sky, tilted, mottled by the same noise
    const gal = dot(d, normalize(vec3(0.35, 0.55, 0.76))), band = exp(gal.mul(gal).mul(-28)).mul(texture(cloudNoiseTex, d.xz.mul(1.7).add(d.y)).r.mul(1.3).sub(0.3).max(0));
    const night = starC.mul(0.55).add(vec3(0.55, 0.6, 0.8).mul(band).mul(0.07)).mul(smoothstep(0.02, 0.3, d.y)).add(moonC);
    c.addAssign(night.mul(U.uNight).div(EXPOSURE.base));
    return c;
    })();
    return asLight(new THREE.MeshBasicNodeMaterial({ colorNode, side: THREE.BackSide, depthWrite: false, fog: false, toneMapped: false }));
}
export const sky = new THREE.Mesh(new THREE.SphereGeometry(20000, 32, 16), skyMaterial(false));
sky.renderOrder = -10; sky.frustumCulled = false;
scene.add(sky);
// image-based light from the same sky, so paint, glass and metal reflect it; baked again when the weather changes the sky
const envScene = new THREE.Scene();
envScene.add(new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), skyMaterial(true)));
// (into the same picture every time, by the same generator: a new one would have every lit material in the world built
// again, a frame of a second or more on a phone each time the sun had moved a little)
let pmrem = null, baked = null, mirrored = null, mirrorEnv = null;
export function bakeEnv() {
    pmrem ||= new THREE.PMREMGenerator(renderer);
    baked = pmrem.fromScene(envScene, 0.02, 0.1, 100, { renderTarget: baked });
    scene.environment = baked.texture;
    bakeMirror();
}
// paint, glass and metal mirror the sky in its own colour (greyed, as the shade's light is, red paint and a canopy showed
// a dull sky); in the hangar, its room. Into the same picture every time, from Medium up
let mirrorOf = null;
function bakeMirror() {
    if (!draw().clouds && !mirrorEnv) return;
    const k = uNeutral.value; uNeutral.value = 0;
    mirrored = pmrem.fromScene(mirrorOf || envScene, mirrorOf ? 0.03 : 0.02, 0.1, 100, { renderTarget: mirrored });
    uNeutral.value = k; mirrorEnv = mirrored.texture;
}
export function mirrorRoom(room) { mirrorOf = room; bakeMirror(); }
// gives painted, glazed and metal things the sky in its own colour to mirror
export function mirrors(list) { if (mirrorEnv) for (const m of list) if (m.isMeshStandardMaterial || m.isMeshStandardNodeMaterial) m.envMap = mirrorEnv; return list; }
// a first sky (fair, the start's sun) so the dome and the baked light have one before world/daytime.js sets the clock's
bakeSky({ sunEl: Math.asin(SUN.y), camH: 300, turb: 1, grey: 0, greyCols: { zenith: SKY.zenith.clone(), horizon: SKY.horizon.clone(), ground: SKY.ground.clone() }, greyK: 1, night: 0 }, true);
bakeEnv();
export const sun = new THREE.DirectionalLight(lin("#fff1dc"), 2.4 * LIGHT_UNIT);
sun.castShadow = true;
// the sun's light where a cloud stands in its way: most of it gone, the sky's left
const uSunNow = uniform(new THREE.Color()).onRenderUpdate((f, self) => self.value.copy(sun.color).multiplyScalar(sun.intensity));
// (on white ground, salt, sand and snow, the light thrown about from all round keeps a shadow mild and blue: less of the sun
// is taken there, and less of its blue than of its red)
const pale = smoothstep(0.16, 0.6, luminance(diffuseColor.rgb));
sun.colorNode = uSunNow.mul(cloudShade(positionWorld).mul(DL.cloudShade).mul(mix(vec3(1), vec3(0.66, 0.56, 0.4), pale)).oneMinus());
sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.04;
// a soft edge (PCF over a wider footprint): the wing's shadow on the cabin and the tail's on the fuselage read as soft,
// as under a real sun, instead of stepped
sun.shadow.radius = 2.5;
Object.assign(sun.shadow.camera, { left: -55, right: 55, top: 55, bottom: -55, near: 1, far: 900 });
export const hemi = new THREE.HemisphereLight(lin("#cfe2f4"), lin("#4d5d3a"), 0.15 * LIGHT_UNIT);
scene.add(sun, sun.target, hemi);

// The sun's shadow box follows the aircraft. Its centre is snapped to whole shadow-map texels in the light's own frame,
// so as the plane flies the texels stay put on the ground instead of crawling, and shadow edges don't shimmer.
const _lx = new V3(), _ly = new V3(), _lc = new V3();
export function placeSunShadow(at, dir) {
    const cam = sun.shadow.camera, texel = (cam.right - cam.left) / sun.shadow.mapSize.x;
    _lx.set(0, 1, 0).cross(dir); if (_lx.lengthSq() < 1e-6) _lx.set(1, 0, 0); _lx.normalize(); _ly.copy(dir).cross(_lx).normalize();
    const x = Math.round(at.dot(_lx) / texel) * texel, y = Math.round(at.dot(_ly) / texel) * texel, z = at.dot(dir);
    _lc.copy(_lx).multiplyScalar(x).addScaledVector(_ly, y).addScaledVector(dir, z);
    sun.target.position.copy(_lc); sun.position.copy(_lc).addScaledVector(dir, 400);
}
// ---------- cascaded shadows (from Medium up) ----------
// From Medium up the sun's shadow is four cascades (three's CSMShadowNode, vendor/addons/csm/): four maps of 2048² texels
// (4096² on Ultra),
// each over a slice of the view, the nearest about 60 m deep (texels of a few centimetres: the wing's shadow on the
// cabin), the furthest out to the tier's shadowFar (hills', houses' and trees' long shadows at a low sun), faded out at its far end:
// everything that casts does so out to there, so that no shadow appears as the aircraft comes near.
// Each cascade's box is snapped to its texels (no shimmer as the view moves) and its depth range and bias are its own:
// the bias in metres grows with the texel. On Low the single 110 m box (placeSunShadow) stays.
export const SHADOWS = { csm: null, box: null, far: 2500, uFar: uniform(2500), cascades: 4, terrainIn: 4, splits: [60, 250, 900], margin: 400, key: "", forced: 0, size: 0 };
function makeCSM() {
    SHADOWS.size = sun.shadow.mapSize.x;
    const csm = new CSMShadowNode(sun, { cascades: SHADOWS.cascades, maxFar: SHADOWS.far, mode: "custom", lightMargin: SHADOWS.margin,
        customSplitsCallback: (n, near, far, breaks) => { for (const d of SHADOWS.splits) breaks.push(d / far); breaks.push(1); } });
    csm.fade = true;
    // (after the cascades are made from the sun's shadow: each its own depth range, bias and softness)
    const init = csm._init.bind(csm);
    csm._init = b => { init(b); csm._shadowNodes.forEach((n, i) => { listsBack(n); if (i < KEPT) keeps(n, i); }); tuneCascades(csm); };
    const upd = csm._updateShadowBounds.bind(csm);
    csm._updateShadowBounds = () => { upd(); tuneCascades(csm); };
    return csm;
}
function tuneCascades(csm) {
    csm.lights.forEach((l, i) => {
        const c = l.shadow.camera, w = c.right - c.left, texel = w / l.shadow.mapSize.x;
        c.near = 1; c.far = SHADOWS.margin + w * 1.5 + 200; c.updateProjectionMatrix();
        // (bias: about a texel and a half, in depth units of this cascade's range; and along the normal, a texel)
        l.shadow.bias = -(texel * 1.5 + 0.03) / c.far; l.shadow.normalBias = texel * (i ? 1.2 : 0.8);
        l.shadow.radius = i ? 1.5 : 2.5;
        // what each draws: the streamed ground into the first terrainIn (all of them: into the nearest two alone, a hill's
        // shadow came out of nowhere at 250 m); the far
        // plants' shadow cards (world/flora.js SHADOW_LAYER, 7) only into the far ones (the nearest has the models'
        // own shadows); the aircraft, trees and buildings into all
        // (a shadow camera that sees only the default layer takes the view's layers instead: hence the empty one)
        c.layers.set(0);
        if (i < SHADOWS.terrainIn) c.layers.enable(LAYER.terrain);
        if (i) c.layers.enable(7);
        if (c.layers.mask === 1) c.layers.enable(LAYER.none);
        // the nearest have something drawn every frame (render/shadowkeep.js), the others when they are due (cascadeFrame)
        l.shadow.autoUpdate = i < KEPT;
        // (a map that is kept keeps its place: three.js moves the matrix it is read through every frame, drawn or not
        // (lightShadowMatrix), and the shadows of a kept map then lay beside what cast them, and flickered)
        if (!l.shadow.stays) { l.shadow.stays = true; const own = l.shadow.updateMatrices; l.shadow.updateMatrices = function (light) { if (this.due || this.needsUpdate) own.call(this, light); }; }
    });
}
// on (from Medium up) or off (Low), with maps of the size the sun's shadow has now: the materials that receive the sun's shadow are rebuilt for the change
export function setCascades(on, far = 2500) {
    const old = SHADOWS.csm, moved = SHADOWS.far !== far;
    SHADOWS.far = SHADOWS.uFar.value = far;
    if (on && (!old || moved || SHADOWS.size !== sun.shadow.mapSize.x)) { SHADOWS.csm = makeCSM(); SHADOWS.key = ""; }
    // (Low: the sun's own shadow node made here, so the leaves' glow can share it, render/sky.js translucency)
    if (!SHADOWS.box) SHADOWS.box = listsBack(shadowNode(sun, sun.shadow));
    const want = on ? SHADOWS.csm : SHADOWS.box;
    if (sun.shadow.shadowNode === want) return;
    sun.shadow.shadowNode = want;
    if (old && old !== want) { old.dispose(); if (!on) SHADOWS.csm = null; }
    scene.traverse(o => { if (o.material) for (const m of Array.isArray(o.material) ? o.material : [o.material]) m.needsUpdate = true; });
}
// the cascades follow the camera's field of view and shape (each frame: cheap when nothing changed)
export function cascadeFrame(cam, low = false) {
    const csm = SHADOWS.csm;
    if (!csm || !csm.camera) return;
    const key = `${cam.fov.toFixed(2)}|${cam.aspect.toFixed(3)}|${cam.near}|${SHADOWS.terrainIn}`;
    if (key !== SHADOWS.key) { SHADOWS.key = key; csm.updateFrustums(); }
    // The still things of each are drawn again only when they must be (render/shadowkeep.js draws what moves in the nearest KEPT every
    // frame): when the map no longer holds all of its slice of the view (at once, so none is ever missing), when the sun has moved, and
    // else after AGE frames, one map a frame, for trees and ground that came or went. Higher up the aircraft's own shadow falls in the
    // third, which is drawn whole: that one every fourth frame
    cam.updateMatrixWorld(); SHADOWS.forced = 0;
    _sd.subVectors(sun.position, sun.target.position).normalize();
    let old = -1, late = 0;
    csm.lights.forEach((l, i) => {
        const s = l.shadow; s.age = (s.age ?? 1e9) + 1;
        const over = s.age - (low || i !== 2 ? AGE[i] : 4);
        if (!KEEP.on || !s.sun || s.sun.dot(_sd) < 0.999998 || !holds(csm, i, cam)) { if (over < 0) SHADOWS.forced++; again(s, i); } else if (over >= late) { late = over; old = i; }
    });
    if (old >= 0) again(csm.lights[old].shadow, old);
}
const KEPT = 2, AGE = [12, 16, 24, 32], _vc = new V3(), _sd = new V3();
const again = (s, i) => { s.age = 0; (s.sun || (s.sun = new V3())).copy(_sd); if (i < KEPT) s.due = true; else s.needsUpdate = true; };
// does cascade i's map, as it was last drawn, cover its slice of the view now, the parts that fade into its neighbours included?
// (the last fades into none: asked for a part beyond the far end, it was drawn again every frame where the view lies across the sun)
function holds(csm, i, cam) {
    const m = csm.lights[i].shadow.matrix, F = csm.frustums[i].vertices, near = (csm.breaks[i - 1] || 0), far = csm.breaks[i];
    for (const [vs, k] of [[F.near, 1 - 0.125 * near], [F.far, i < csm.lights.length - 1 ? 1 + 0.125 * far : 1]]) for (const v of vs) {
        _vc.copy(v).multiplyScalar(k).applyMatrix4(cam.matrixWorld).applyMatrix4(m);
        if (_vc.x < 0.001 || _vc.x > 0.999 || _vc.y < 0.001 || _vc.y > 0.999 || _vc.z > 0.999) return false;
    }
    return true;
}
// For the plants' materials (world/flora.js, world/groundcover.js and friends): the light that comes through a leaf
// from the sun behind it, in linear light, to add to a foliage material's emissive or colour. viewDir: from the camera
// to the point (world, unit); thin: how much light the leaf lets through (0 to 1). Follows the sun's colour and
// strength, and the sun's shadow: a blade in the shadow of the aircraft or a tree doesn't glow (it did, so a backlit
// meadow showed the shadow on the ground only, as a blue-green patch with bright grass standing in it).
// (uFlat, uShade: what a white level ground gives off now, in the sun and in the shade: for the foam, the rain and
// whatever else is lit without a light of its own; world/daytime.js sets them)
export const lightU = { uSunCol: uniform(new THREE.Color(1, 1, 1)), uSunDir: uniform(SUN), uFlat: uniform(new THREE.Color(2.4, 2.35, 2.25)), uShade: uniform(new THREE.Color(0.24, 0.27, 0.32)) };
// the sun's shadow as the light itself uses it (the cascades on High, the one box on Balanced: whichever is the sun's
// shadow node when the material is built; materials are rebuilt when it changes, setCascades)
class SunShadowNode extends THREE.Node {
    static get type() { return "SunShadowNode"; }
    constructor() { super("float"); }
    setup() { return sun.shadow.shadowNode && sun.castShadow ? sun.shadow.shadowNode.x : float(1); }
}
const sunShadowNode = new SunShadowNode();
// and the same for the sun on a leaf's far side, whichever way the camera looks: it comes through spread out, so the
// shaded side of a crown is green and not black. n: the leaf's normal towards the camera (world)
export const throughLeaf = (n, k) => lightU.uSunCol.mul(max(dot(n, lightU.uSunDir).negate(), 0)).mul(k).mul(sunShadowNode);
export const translucency = Fn(([viewDir, thin]) => {
    const b = max(dot(viewDir, lightU.uSunDir), 0);
    return lightU.uSunCol.mul(pow(b, 4).mul(0.6).add(pow(b, 24).mul(0.8))).mul(thin).mul(smoothstep(-0.02, 0.08, lightU.uSunDir.y)).mul(sunShadowNode);
});
