import * as THREE from "three";
import { Fn, If, Loop, abs, clamp, cos, dot, exp, float, floor, fract, length, max, mix, normalize, positionLocal, positionWorld, cameraPosition, pow, sin, smoothstep, step, uniform, uniformArray, vec2, vec3, vec4, densityFogFactor, sRGBTransferEOTF, sRGBTransferOETF, premultiplyAlpha } from "three/tsl";
import { V3 } from "../util.js";
import { LIGHT_UNIT, SKY, SUN, lin, renderer, scene } from "./graphics.js";
import { fromDisplay, toDisplay } from "./tone.js";

// ---------- sky: one gradient + sun function shared by the sky dome, the sea's reflections and the lighting ----------
// The shaders are written in TSL, three.js's shading language, which compiles to WGSL for WebGPU and GLSL for WebGL.
// Uniforms hold the very objects the game changes (SUN, SKY's colours, MOON), so changing those reaches every shader.
export const MOON = new V3(0, 1, 0);
export const skyUniforms = { uMoon: uniform(MOON), uNight: uniform(0), uSun: uniform(SUN), uZenith: uniform(SKY.zenith), uHorizon: uniform(SKY.horizon), uGround: uniform(SKY.ground) };
const U = skyUniforms;
// the sky's colour in direction d (unit vector), in sRGB
export const skyColor = Fn(([d]) => {
    const h = d.y;
    const c = mix(U.uHorizon, U.uZenith, pow(clamp(h, 0, 1), 0.5)).toVar();
    const s = max(dot(d, U.uSun), 0);
    c.addAssign(vec3(1, 0.85, 0.6).mul(pow(s, 6).mul(0.14).add(pow(s, 60).mul(0.3))));
    c.assign(mix(c, U.uHorizon, exp(max(h, 0).mul(-14)).mul(0.55)));
    return mix(c, U.uGround, smoothstep(-0.25, 0, h).oneMinus());
});
// aerial perspective: far things fade into the sky just above the horizon in their own direction,
// so the haze is warmer towards the sun and matches the sky behind each distant island or cloud
export const hazeColor = Fn(([d]) => skyColor(normalize(vec3(d.x, max(d.y, 0), d.z))));
// the haze's density: set by the weather and the rain
export const fogDensity = uniform(0.0001);
// The clouds' shadows: one list of (x, y, z, width) shared by every shader, updated once a frame.
export const cloudShU = { value: Array.from({ length: 30 }, () => new THREE.Vector4()) };
const cloudArr = uniformArray(cloudShU.value, "vec4");
const cloudHash = Fn(([p]) => fract(sin(dot(p, vec2(127.1, 311.7))).mul(43758.5453)));
const cloudNoise = Fn(([p]) => {
    const i = floor(p), f = fract(p), u = f.mul(f).mul(f.mul(-2).add(3));
    return mix(mix(cloudHash(i), cloudHash(i.add(vec2(1, 0))), u.x), mix(cloudHash(i.add(vec2(0, 1))), cloudHash(i.add(vec2(1, 1))), u.x), u.y);
});
// how much of the sun the clouds hide at P: follow the ray towards the sun up to each cloud's height,
// and see how far inside the cloud's footprint (x, y, z, width) it passes
export const cloudShade = Fn(([P]) => {
    const s = float(0).toVar();
    const wob = vec2(cloudNoise(P.xz.div(90)), cloudNoise(P.xz.div(37).add(9)));
    Loop(30, ({ i }) => {
        const c = cloudArr.element(i);
        If(c.w.greaterThan(0), () => {
            const d = P.xz.add(U.uSun.xz.mul(c.y.sub(P.y).div(U.uSun.y))).sub(c.xz);
            const e = length(d.div(vec2(c.w.mul(0.5).add(50), c.w.mul(0.25).add(50)))).mul(wob.x.mul(0.3).add(0.8).add(wob.y.mul(0.15)));
            s.assign(max(s, smoothstep(0.45, 1, e).oneMinus()));
        });
    });
    return s.mul(smoothstep(-30, 0, P.y));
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
THREE.NodeMaterial.prototype.customProgramCacheKey = function () { return cacheKey.call(this) + OUT.mode; };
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
                d = mix(d, hazeHere, hazeFactor);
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
function skyMaterial(env) {
    const colorNode = Fn(() => {
    const d = normalize(positionLocal), c = pow(skyColor(d), vec3(2.2)).toVar();
    const s = max(dot(d, U.uSun), 0);
    c.addAssign(vec3(1, 0.95, 0.85).mul(smoothstep(0.99955, 0.99975, s)).mul(env ? 40 : 3).mul(smoothstep(-0.03, 0.02, U.uSun.y)));
    // night: the moon and a scatter of stars, fading out towards the haze on the horizon
    const sd = d.mul(260), id = floor(sd);
    const h = fract(sin(dot(id, vec3(12.9898, 78.233, 37.719))).mul(43758.5453)), tw = fract(h.mul(91.7));
    const star = step(0.9972, h).mul(smoothstep(0.5, 0.1, length(fract(sd).sub(0.5)))).mul(tw.mul(0.6).add(0.4));
    c.addAssign(vec3(0.8, 0.85, 1).mul(star).mul(0.5).mul(smoothstep(0.02, 0.25, d.y)).add(vec3(0.9, 0.92, 1).mul(smoothstep(0.99935, 0.9996, dot(d, U.uMoon))).mul(0.9)).mul(U.uNight));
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
export function bakeEnv() {
    const pmrem = new THREE.PMREMGenerator(renderer), old = scene.environment;
    scene.environment = pmrem.fromScene(envScene, 0.02).texture;
    pmrem.dispose(); if (old) old.dispose();
}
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
