import * as THREE from "three";
import { V3 } from "../util.js";
import { LIGHT_UNIT, SKY, SUN, lin, renderer, scene } from "./graphics.js";

// ---------- sky: one gradient + sun function shared by the sky dome, the sea's reflections and the lighting ----------
const SKY_FN = `
vec3 skyColor(vec3 d) {
    float h = d.y;
    vec3 c = mix(uHorizon, uZenith, pow(clamp(h, 0.0, 1.0), 0.5));
    float s = max(dot(d, uSun), 0.0);
    c += vec3(1.0, 0.85, 0.6) * (pow(s, 6.0) * 0.14 + pow(s, 60.0) * 0.3);
    c = mix(c, uHorizon, exp(-max(h, 0.0) * 14.0) * 0.55);
    return mix(c, uGround, 1.0 - smoothstep(-0.25, 0.0, h));
}
// aerial perspective: far things fade into the sky just above the horizon in their own direction,
// so the haze is warmer towards the sun and matches the sky behind each distant island or cloud
vec3 hazeColor(vec3 d) { return skyColor(normalize(vec3(d.x, max(d.y, 0.0), d.z))); }`;
export const SKY_GLSL = "uniform vec3 uSun; uniform vec3 uZenith; uniform vec3 uHorizon; uniform vec3 uGround; uniform vec3 uMoon; uniform float uNight;" + SKY_FN;
export const MOON = new V3(0, 1, 0);
export const skyUniforms = { uMoon: { value: MOON }, uNight: { value: 0 }, uSun: { value: SUN }, uZenith: { value: SKY.zenith }, uHorizon: { value: SKY.horizon }, uGround: { value: SKY.ground } };
// Every built-in material fogs to hazeColor() rather than one flat colour, and lit ones darken under the
// clouds' shadows. The sky is fixed, so its colours go in as constants; the cloud list is one uniform
// object shared by all materials (handed to each as it compiles), so updating it once a frame reaches them all.
export const cloudShU = { value: Array.from({ length: 30 }, () => new THREE.Vector4()) };
export const withClouds = sh => { sh.uniforms.uCloudSh = cloudShU; Object.assign(sh.uniforms, skyUniforms); };
THREE.Material.prototype.onBeforeCompile = withClouds;
export const CLOUD_GLSL = `
uniform vec4 uCloudSh[30];
float cloudHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float cloudNoise(vec2 p) {
    vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
    return mix(mix(cloudHash(i), cloudHash(i + vec2(1.0, 0.0)), u.x), mix(cloudHash(i + vec2(0.0, 1.0)), cloudHash(i + vec2(1.0, 1.0)), u.x), u.y);
}
// how much of the sun the clouds hide at P: follow the ray towards the sun up to each cloud's height,
// and see how far inside the cloud's footprint (x, y, z, width) it passes
float cloudShade(vec3 P) {
    float s = 0.0;
    vec2 wob = vec2(cloudNoise(P.xz / 90.0), cloudNoise(P.xz / 37.0 + 9.0));
    for (int i = 0; i < 30; i++) {
        vec4 c = uCloudSh[i];
        if (c.w <= 0.0) continue;
        vec2 d = P.xz + uSun.xz * ((c.y - P.y) / uSun.y) - c.xz;
        float e = length(d / vec2(c.w * 0.5 + 50.0, c.w * 0.25 + 50.0)) * (0.8 + 0.3 * wob.x + 0.15 * wob.y);
        s = max(s, 1.0 - smoothstep(0.45, 1.0, e));
    }
    return s * smoothstep(-30.0, 0.0, P.y);
}`;
{
    const v3 = c => `vec3(${c.r.toFixed(5)}, ${c.g.toFixed(5)}, ${c.b.toFixed(5)})`;
    // live uniforms, not constants: the time of day and the weather move the sun and change the sky
    const consts = "uniform vec3 uSun; uniform vec3 uZenith; uniform vec3 uHorizon; uniform vec3 uGround;";
    const SC = THREE.ShaderChunk;
    SC.fog_pars_vertex = "#ifdef USE_FOG\n varying float vFogDepth; varying vec3 vFogW;\n#endif";
    // the world-space ray from the camera to this point (the view matrix's rotation, transposed)
    SC.fog_vertex = "#ifdef USE_FOG\n vFogDepth = - mvPosition.z; vFogW = (vec4(mvPosition.xyz, 0.0) * viewMatrix).xyz;\n#endif";
    SC.fog_pars_fragment = SC.fog_pars_fragment.replace("varying float vFogDepth;", "varying float vFogDepth; varying vec3 vFogW;\n" + consts + SKY_FN + CLOUD_GLSL);
    SC.fog_fragment = `#ifdef USE_FOG
    #if defined(STANDARD) || defined(PHONG) || defined(TOON)
        gl_FragColor.rgb *= 1.0 - 0.32 * cloudShade(cameraPosition + vFogW);
    #endif
    #ifdef FOG_EXP2
        float fogFactor = 1.0 - exp(- fogDensity * fogDensity * vFogDepth * vFogDepth);
    #else
        float fogFactor = smoothstep(fogNear, fogFar, vFogDepth);
    #endif
    gl_FragColor.rgb = mix(gl_FragColor.rgb, hazeColor(normalize(vFogW)), fogFactor);
#endif`;
}
function skyMaterial(env) {
    return new THREE.ShaderMaterial({
        uniforms: skyUniforms,
        vertexShader: "varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
        fragmentShader: SKY_GLSL + `
            varying vec3 vDir;
            void main() {
                vec3 d = normalize(vDir), c = pow(skyColor(d), vec3(2.2));
                float s = max(dot(d, uSun), 0.0);
                c += vec3(1.0, 0.95, 0.85) * smoothstep(0.99955, 0.99975, s) * ${env ? "40.0" : "3.0"} * smoothstep(-0.03, 0.02, uSun.y);
                // night: the moon and a scatter of stars, fading out towards the haze on the horizon
                vec3 sd = d * 260.0, id = floor(sd);
                float h = fract(sin(dot(id, vec3(12.9898, 78.233, 37.719))) * 43758.5453), tw = fract(h * 91.7);
                float star = step(0.9972, h) * smoothstep(0.5, 0.1, length(fract(sd) - 0.5)) * (0.4 + 0.6 * tw);
                c += (vec3(0.8, 0.85, 1.0) * star * 0.5 * smoothstep(0.02, 0.25, d.y) + vec3(0.9, 0.92, 1.0) * smoothstep(0.99935, 0.9996, dot(d, uMoon)) * 0.9) * uNight;
                gl_FragColor = linearToOutputTexel(vec4(c, 1.0));
            }`,
        side: THREE.BackSide, depthWrite: false, fog: false, toneMapped: false,
    });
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
Object.assign(sun.shadow.camera, { left: -55, right: 55, top: 55, bottom: -55, near: 1, far: 900 });
export const hemi = new THREE.HemisphereLight(lin("#cfe2f4"), lin("#4d5d3a"), 0.15 * LIGHT_UNIT);
scene.add(sun, sun.target, hemi);
