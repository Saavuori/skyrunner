import * as THREE from "three";
import { Fn, If, shadow as shadowNode, abs, acos, asin, clamp, cos, cross, dot, exp, float, floor, fract, length, max, min, mix, normalize, positionLocal, positionWorld, cameraPosition, pow, sign, sin, smoothstep, sqrt, step, texture, uniform, uniformArray, vec2, vec3, vec4, densityFogFactor, sRGBTransferEOTF, sRGBTransferOETF, premultiplyAlpha } from "three/tsl";
import { V3 } from "../util.js";
import { LAYER, LIGHT_UNIT, SKY, SUN, lin, renderer, scene, tileNoise } from "./graphics.js";
import { SV, rowElev, skyRadiance, setTurbidity, transmittance } from "./atmosphere.js";
import { ATMOSPHERE as ATM } from "../data/weather.js";
import { fromDisplay, toDisplay } from "./tone.js";
import { cfU, cloudMap } from "./cloudfield.js";
import { CSMShadowNode } from "three/addons/csm/CSMShadowNode.js";

// ---------- sky: the atmosphere's colours, shared by the sky dome, the sea's reflections, the haze and the lighting ----------
// The shaders are written in TSL, three.js's shading language, which compiles to WGSL for WebGPU.
// Uniforms hold the very objects the game changes (SUN, SKY's colours, MOON), so changing those reaches every shader.
// The sky's colour comes from a table worked out on the CPU from a physically based atmosphere (render/atmosphere.js):
// one texture read per pixel. bakeSky() fills it for the sun's height, the camera's height and the weather (in steps
// over a few frames as the clock runs, at once when forced); it also sets SKY's colours (the zenith, the horizon and
// the ground beyond it, as the rest of the game has always read them) and SKYLIGHT (the sunlight through the air
// and the sky's own light, for the lights and the clouds), so everything lit agrees with the sky.
export const MOON = new V3(0, 1, 0);
export const skyUniforms = { uMoon: uniform(MOON), uNight: uniform(0), uSun: uniform(SUN), uZenith: uniform(SKY.zenith), uHorizon: uniform(SKY.horizon), uGround: uniform(SKY.ground),
    uSunDisc: uniform(new THREE.Color(1, 0.95, 0.85)), uAureole: uniform(new THREE.Color(0, 0, 0)), uCirrus: uniform(0), uCirrusOff: uniform(new THREE.Vector2()),
    uCirrusLit: uniform(new THREE.Color(1, 1, 1)), uCirrusShade: uniform(new THREE.Color(0.7, 0.75, 0.85)), uFogTint: uniform(new THREE.Vector4(1, 1, 1, 0)) };
const U = skyUniforms;
// the sky view table (render/atmosphere.js SV): half floats, so the gradients don't band; filtered, clamped
const LUT = { data: new Uint16Array(SV.W * SV.H * 4), back: new Float32Array(SV.W * SV.H * 3), row: SV.H, want: null, have: null };
export const skyLUT = new THREE.DataTexture(LUT.data, SV.W, SV.H, THREE.RGBAFormat, THREE.HalfFloatType);
skyLUT.magFilter = skyLUT.minFilter = THREE.LinearFilter; skyLUT.wrapS = skyLUT.wrapT = THREE.ClampToEdgeWrapping; skyLUT.generateMipmaps = false;
// what the lights read: the sun's colour (linear, brightest channel 1) and strength (1 at noon) through the air from
// the camera's height, the sky's average colour above (linear, its mean 1) and how bright the sky is, and the display
// colours the clouds are lit with (in sRGB, like the clouds' shaders)
export const SKYLIGHT = { sun: new THREE.Color(1, 1, 1), sunK: 1, sky: new THREE.Color(1, 1, 1), skyK: 1, sunDisp: new THREE.Color(1, 1, 1), skyDisp: new THREE.Color(0.7, 0.8, 0.95), E: 1 };
const lum = c => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
// radiance → the colour shown (sRGB, 0 to 1): a little more colour (photographs and eyes see more than the physics
// gives), a soft roll-off on the luminance that keeps the hue, and only the brightest (round the sun) desaturated to white
function show(c, E, out) {
    const l0 = lum(c), sat = ATM.saturation;
    for (let i = 0; i < 3; i++) out[i] = Math.max(0, l0 + (c[i] - l0) * sat) * E;
    const L = lum(out) || 1e-9, Ld = 1 - Math.exp(-L);
    let mx = 0;
    for (let i = 0; i < 3; i++) { out[i] *= Ld / L; mx = Math.max(mx, out[i]); }
    // (kept below 0.93 in display-linear terms: the output stage turns shown colours near white back into light many
    // times brighter, render/tone.js, so a channel reaching 1 would bloom as a bright ring across the sky)
    const top = 0.93;
    if (mx > top) { const k = Math.min(1, (mx - top) / mx); for (let i = 0; i < 3; i++) out[i] = Math.min(top, out[i] / mx * top * (1 - k) + Math.min(Ld, top) * k); }
    for (let i = 0; i < 3; i++) out[i] = out[i] <= 0.0031308 ? out[i] * 12.92 : 1.055 * Math.pow(out[i], 1 / 2.4) - 0.055;
    return out;
}
const s2l = x => x <= 0.04045 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4);
const smoothJS = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const NIGHT = { z: new THREE.Color(ATM.night.zenith), h: new THREE.Color(ATM.night.horizon) };
// the sky for p = { sunEl (radians), camH (m), turb, grey (0 to 1), greyCols: { zenith, horizon, ground }, night (0 to 1) }:
// rows j0 to j1 of the table
const _r = [0, 0, 0], _o = [0, 0, 0];
function bakeRows(p, j0, j1) {
    const G = p.greyCols, gz = G.zenith.toArray(), gh = G.horizon.toArray(), nz = NIGHT.z.toArray(), nh = NIGHT.h.toArray(), gk = p.greyK;
    for (let j = j0; j < j1; j++) {
        const el = Math.max(rowElev(j / (SV.H - 1)), 0.002), up = Math.sqrt(el / (Math.PI / 2));
        for (let i = 0; i < SV.W; i++) {
            skyRadiance(p.camH, el, i / (SV.W - 1) * Math.PI, p.sunEl, _r, 16);
            show(_r, p.E, _o);
            const k = (j * SV.W + i) * 3;
            for (let c = 0; c < 3; c++) {
                // the weather greys it (overcast is brightest at the horizon), and the night has its own faint blue
                const g = gh[c] + (gz[c] - gh[c]) * up, n = nh[c] + (nz[c] - nh[c]) * up;
                LUT.back[k + c] = _o[c] + (g * gk - _o[c]) * p.grey + n * p.night;
            }
        }
    }
}
// how bright to show the sky for the sun at sunEl: its mean shows at ATM.key, up to a cap (higher in twilight, as
// eyes adapt), so the sky darkens through dusk into night
function exposureFor(p) {
    let m = 0, n = 0;
    for (let i = 0; i < 8; i++) for (let j = 1; j < 6; j++) { m += lum(skyRadiance(p.camH, j / 6 * Math.PI / 2, i / 7 * Math.PI, p.sunEl, _r, 12)); n++; }
    const e = p.sunEl * 180 / Math.PI;
    return Math.min(ATM.maxExposure * (1 + ATM.twilight * smoothJS(0, -6, e)), -Math.log(1 - ATM.key) / Math.max(m / n, 1e-9));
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
    SKY.horizon.setRGB(hz[0], hz[1], hz[2]);
    at(0, jt, _o); SKY.zenith.setRGB(_o[0], _o[1], _o[2]);
    // the ground below the horizon (the sky dome's lower half, which the image-based light sees as the ground): the
    // horizon's colour darkened towards a sea's blue-grey, so it greys and darkens with the sky
    SKY.ground.setRGB(hz[0] * 0.72, hz[1] * 0.75, hz[2] * 0.72);
    // the sky's light: the average of the upper half (in light, not display values), its colour and its strength
    let n = 0;
    for (let j = rowOf(0.05); j < SV.H; j += 2) for (let i = 0; i < SV.W; i += 4) { at(i, j, _o); for (let c = 0; c < 3; c++) avg[c] += s2l(_o[c]); n++; }
    const al = lum(avg) / n || 1e-6;
    SKYLIGHT.sky.setRGB(avg[0] / n / al, avg[1] / n / al, avg[2] / n / al); SKYLIGHT.skyK = al;
    SKYLIGHT.skyDisp.setRGB(...avg.map(v => Math.pow(v / n, 1 / 2.2)));
    // the sun through the air from here, against the noon sun's
    const T = transmittance(p.camH, Math.sin(Math.max(p.sunEl, -0.2))), T0 = transmittance(p.camH, 0.87, [0, 0, 0]);
    const t = T.map((v, i) => v / T0[i]), mx = Math.max(...t, 1e-6);
    SKYLIGHT.sun.setRGB(t[0] / mx, t[1] / mx, t[2] / mx); SKYLIGHT.sunK = lum(t);
    SKYLIGHT.sunDisp.setRGB(...SKYLIGHT.sun.toArray().map(v => Math.pow(v, 1 / 2.2)));
    SKYLIGHT.E = p.E;
    U.uSunDisc.value.copy(SKYLIGHT.sunDisp);
    LUT.have = p;
}
// asks for the sky for p: at once (force: the weather or the clock jumped), or spread over the next frames (skyFrame)
export function bakeSky(p, force) {
    p.E = exposureFor(p);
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
// the sky's colour in direction d (unit vector), in sRGB: the table, by the angle from the sun's azimuth and the
// height above the horizon, plus the sun's aureole (too sharp for the table)
export const skyColor = Fn(([d]) => {
    const sl = max(length(U.uSun.xz), 1e-4), dl = max(length(d.xz), 1e-4);
    const u = acos(clamp(dot(d.xz.div(dl), U.uSun.xz.div(sl)), -1, 1)).div(Math.PI);
    const v = sqrt(asin(clamp(d.y, 0, 1)).div(Math.PI / 2));
    const c = texture(skyLUT, vec2(u.mul((SV.W - 1) / SV.W).add(0.5 / SV.W), v.mul((SV.H - 1) / SV.H).add(0.5 / SV.H))).rgb;
    const s = max(dot(d, U.uSun), 0);
    return mix(min(c.add(U.uAureole.mul(pow(s, 600).mul(0.6).add(pow(s, 60).mul(0.12)))), 0.975), U.uGround, smoothstep(-0.25, 0, d.y).oneMinus());
});
// aerial perspective: far things fade into the sky just above the horizon in their own direction,
// so the haze is warmer towards the sun and matches the sky behind each distant island or cloud
// Inside a cloud the haze turns the cloud's own grey-white: uFogTint (rgb, and how much) is set by world/weather.js.
export const hazeColor = Fn(([d]) => mix(skyColor(normalize(vec3(d.x, max(d.y, 0), d.z))), U.uFogTint.xyz, U.uFogTint.w));
// the haze's density: set by the weather and the rain
export const fogDensity = uniform(0.0001);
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
    const c = smoothstep(0.1, 0.5, m.r.mul(wob.mul(0.7).add(0.55))).mul(smoothstep(0.01, 0.04, m.g));
    return c.mul(smoothstep(-30, 0, P.y)).mul(smoothstep(0.03, 0.09, U.uSun.y)).mul(smoothstep(7800, 6800, max(abs(d.x), abs(d.y))));
});
// ---------- the output stage ----------
// The colours every material ends with. The scene is drawn into the post chain's texture (render/post.js) in linear
// light, which the chain tone maps once for the whole frame; the materials only add what depends on where a pixel
// is: the clouds' shadows on lit surfaces, and the haze, which fades far things into hazeColor() rather than one
// flat fog colour. The haze and a material's own afterEncode(c) step work on the colour as it will be shown (sRGB, as
// the game always mixed them), so the colour goes to the display and back (render/tone.js) around them. Materials
// that aren't tone mapped (the sky, sea, clouds, lights: they write the colour they should show) are turned back into
// light the same way, so the tone curve gives them their colour again; a white one becomes light about twelve
// times a white wall, which is what makes lights and the sun bloom.
// Drawn straight to the screen (if the post chain fails) the stage does it all itself, as it did before the chain.
// Other render targets (the shore map, the baked sky, the effects' own passes) get the plain linear colour.
const hazeHere = hazeColor(normalize(positionWorld.sub(cameraPosition))), hazeFactor = densityFogFactor(fogDensity);
scene.fogNode = vec4(0);   // only a marker that this scene is hazy (the hangar's isn't): the haze is mixed in below
// how the stage was built: "post" into the chain, "direct" to the screen. Part of every material's program cache key,
// so switching rebuilds them (OUT.direct()).
export const OUT = { mode: "post", direct() { OUT.mode = "direct"; for (const s of OUT.scenes) s.traverse(o => { const m = o.material; if (m) (Array.isArray(m) ? m : [m]).forEach(x => x.needsUpdate = true); }); }, scenes: [scene] };
const cacheKey = THREE.NodeMaterial.prototype.customProgramCacheKey;
THREE.NodeMaterial.prototype.customProgramCacheKey = function () { return cacheKey.call(this) + OUT.mode + (this.hazeNode ? "H" : ""); };
// (hazeNode: a material's own share of haze, for things so tall that their tops stand out of it: world/epicland.js)
const lit = m => m.isMeshStandardNodeMaterial || m.isMeshPhongNodeMaterial || m.isMeshToonNodeMaterial || m.isMeshLambertNodeMaterial;
THREE.NodeMaterial.prototype.setupOutput = function (builder, out) {
    const rt = builder.renderer.getRenderTarget(), pipe = this.name === "RenderPipeline";
    let o = out;
    if (!pipe && (rt === null || rt.isSceneOut)) {
        const hazy = this.fog && builder.fogNode, direct = rt === null;
        let c = out.rgb;
        if (direct || hazy || this.afterEncode || !this.toneMapped) {
            // to the display's colours: tone mapped light, or the colour as given
            let d = this.toneMapped ? toDisplay(c) : sRGBTransferOETF(max(c, 0));
            if (this.afterEncode) d = this.afterEncode(d);
            if (hazy) {
                if (lit(this)) d = d.mul(cloudShade(positionWorld).mul(0.32).oneMinus());
                d = mix(d, hazeHere, this.hazeNode || hazeFactor);
            }
            c = direct ? d : fromDisplay(d);
        }
        o = vec4(c, out.a);
    }
    return this.premultipliedAlpha ? premultiplyAlpha(o) : o;
};
// The custom shaders below work out colours in sRGB, as WebGL's did; this hands one to the output stage, which
// expects linear light and turns it back into the same sRGB colour.
export const srgbOut = c => sRGBTransferEOTF(max(c, 0));
// high cirrus: fibrous streaks on a layer 8 km up, drawn in the sky dome only (a tileable noise, stretched along the wind)
export const cloudNoiseTex = (() => {
    const N = 128, v = tileNoise(N, [[4, 1], [8, 0.6], [16, 0.35], [32, 0.2]], 4242), d = new Uint8Array(N * N * 4);
    for (let i = 0; i < N * N; i++) { d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = Math.round(v[i] * 255); d[i * 4 + 3] = 255; }
    const t = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
    return t;
})();
const hash3 = p => fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))).mul(43758.5453));
function skyMaterial(env) {
    const colorNode = Fn(() => {
    const d = normalize(positionLocal), c = pow(skyColor(d), vec3(2.2)).toVar();
    const s = dot(d, U.uSun);
    // cirrus, lit by the sun (brighter looking towards it) and the sky's own light from below
    If(U.uCirrus.greaterThan(0.001).and(d.y.greaterThan(0.005)), () => {
        const p = d.xz.div(d.y.add(0.04)).mul(0.22).add(U.uCirrusOff);
        const n1 = texture(cloudNoiseTex, p.mul(vec2(0.18, 0.9))).r, n2 = texture(cloudNoiseTex, p.mul(vec2(0.7, 2.6)).add(0.37)).r;
        const n = n1.mul(0.75).add(n2.mul(0.25));
        const k = smoothstep(float(0.98).sub(U.uCirrus.mul(0.38)), 1.05, n).mul(smoothstep(0.005, 0.12, d.y)).mul(0.85);
        const lit = mix(U.uCirrusShade, U.uCirrusLit, smoothstep(0.35, 0.85, n2)).add(U.uCirrusLit.mul(pow(max(s, 0), 12).mul(0.8)));
        c.assign(mix(c, pow(lit, vec3(2.2)), k));
    });
    // the sun's disc (0.9° across, larger than the real one so it reads on a phone), darker at its limb, coloured by
    // the air it shines through; bright enough to bloom
    const r = acos(clamp(s, -1, 1)).div(0.0079), disc = smoothstep(1, 0.92, r), limb = sqrt(max(float(1).sub(r.mul(r)), 0)).mul(0.6).add(0.4);
    c.addAssign(pow(U.uSunDisc, vec3(2.2)).mul(disc).mul(limb).mul(env ? 40 : 6).mul(smoothstep(-0.03, 0.01, U.uSun.y)));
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
    c.addAssign(night.mul(U.uNight));
    return c;
    })();
    return new THREE.MeshBasicNodeMaterial({ colorNode, side: THREE.BackSide, depthWrite: false, fog: false, toneMapped: false });
}
export const sky = new THREE.Mesh(new THREE.SphereGeometry(20000, 32, 16), skyMaterial(false));
sky.renderOrder = -10; sky.frustumCulled = false;
scene.add(sky);
// image-based light from the same sky, so paint, glass and metal reflect it; baked again when the weather changes the sky
const envScene = new THREE.Scene();
envScene.add(new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), skyMaterial(true)));
// (into the same picture every time, by the same generator: a new one would have every lit material in the world built
// again, a frame of a second or more on a phone each time the sun had moved a little)
let pmrem = null, baked = null;
export function bakeEnv() {
    pmrem ||= new THREE.PMREMGenerator(renderer);
    baked = pmrem.fromScene(envScene, 0.02, 0.1, 100, { renderTarget: baked });
    scene.environment = baked.texture;
}
// a first sky (fair, the start's sun) so the dome and the baked light have one before world/daytime.js sets the clock's
bakeSky({ sunEl: Math.asin(SUN.y), camH: 300, turb: 1, grey: 0, greyCols: { zenith: SKY.zenith.clone(), horizon: SKY.horizon.clone(), ground: SKY.ground.clone() }, greyK: 1, night: 0 }, true);
bakeEnv();
export const sun = new THREE.DirectionalLight(lin("#fff1dc"), 2.4 * LIGHT_UNIT);
sun.castShadow = true;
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
// cabin), the furthest out to 2.5 km (hills', houses' and trees' long shadows at a low sun), faded out at its far end.
// Each cascade's box is snapped to its texels (no shimmer as the view moves) and its depth range and bias are its own:
// the bias in metres grows with the texel. On Low the single 110 m box (placeSunShadow) stays.
export const SHADOWS = { csm: null, box: null, far: 2500, cascades: 4, terrainIn: 2, splits: [60, 250, 900], margin: 400, key: "", turn: 0, size: 0 };
function makeCSM() {
    SHADOWS.size = sun.shadow.mapSize.x;
    const csm = new CSMShadowNode(sun, { cascades: SHADOWS.cascades, maxFar: SHADOWS.far, mode: "custom", lightMargin: SHADOWS.margin,
        customSplitsCallback: (n, near, far, breaks) => { for (const d of SHADOWS.splits) breaks.push(d / far); breaks.push(1); } });
    csm.fade = true;
    // (after the cascades are made from the sun's shadow: each its own depth range, bias and softness)
    const init = csm._init.bind(csm);
    csm._init = b => { init(b); tuneCascades(csm); };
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
        // what each draws: the streamed ground only into the two nearest (its draws were most of what the cascades
        // cost, and its shadows that far out are its own hills' shading, which the light already gives); the far
        // plants' shadow cards (world/flora.js SHADOW_LAYER, 7) only into the far ones (the nearest has the models'
        // own shadows); the aircraft, trees and buildings into all
        // (a shadow camera that sees only the default layer takes the view's layers instead: hence the empty one)
        c.layers.set(0);
        if (i < SHADOWS.terrainIn) c.layers.enable(LAYER.terrain);
        if (i) c.layers.enable(7);
        if (c.layers.mask === 1) c.layers.enable(LAYER.none);
        // the far ones drawn every other frame, by turns (they move a texel at a time, and slowly)
        l.shadow.autoUpdate = i < 2;
    });
}
// on (from Medium up) or off (Low), with maps of the size the sun's shadow has now: the materials that receive the sun's shadow are rebuilt for the change
export function setCascades(on) {
    const old = SHADOWS.csm;
    if (on && (!old || SHADOWS.size !== sun.shadow.mapSize.x)) { SHADOWS.csm = makeCSM(); SHADOWS.key = ""; }
    // (Low: the sun's own shadow node made here, so the leaves' glow can share it, render/sky.js translucency)
    if (!SHADOWS.box) SHADOWS.box = shadowNode(sun, sun.shadow);
    const want = on ? SHADOWS.csm : SHADOWS.box;
    if (sun.shadow.shadowNode === want) return;
    sun.shadow.shadowNode = want;
    if (old && old !== want) { old.dispose(); if (!on) SHADOWS.csm = null; }
    scene.traverse(o => { if (o.material) for (const m of Array.isArray(o.material) ? o.material : [o.material]) m.needsUpdate = true; });
}
// the cascades follow the camera's field of view and shape (each frame: cheap when nothing changed)
export function cascadeFrame(cam) {
    const csm = SHADOWS.csm;
    if (!csm || !csm.camera) return;
    const key = `${cam.fov.toFixed(2)}|${cam.aspect.toFixed(3)}|${cam.near}|${SHADOWS.terrainIn}`;
    if (key !== SHADOWS.key) { SHADOWS.key = key; csm.updateFrustums(); }
    // the far cascades by turns: one of them each frame (each every other frame on four)
    const far = csm.lights.length - 2;
    if (far > 0) { SHADOWS.turn = (SHADOWS.turn + 1) % far; csm.lights.forEach((l, i) => { if (i >= 2 && i - 2 === SHADOWS.turn) l.shadow.needsUpdate = true; }); }
}
// For the plants' materials (world/flora.js, world/groundcover.js and friends): the light that comes through a leaf
// from the sun behind it, in linear light, to add to a foliage material's emissive or colour. viewDir: from the camera
// to the point (world, unit); thin: how much light the leaf lets through (0 to 1). Follows the sun's colour and
// strength, and the sun's shadow: a blade in the shadow of the aircraft or a tree doesn't glow (it did, so a backlit
// meadow showed the shadow on the ground only, as a blue-green patch with bright grass standing in it).
export const lightU = { uSunCol: uniform(new THREE.Color(1, 1, 1)), uSunDir: uniform(SUN) };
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
