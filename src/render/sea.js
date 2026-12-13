import * as THREE from "three";
import { rng } from "../util.js";
import { canvas, canvasTex, lin, renderer, scene, tileNoise } from "./graphics.js";
import { CLOUD_GLSL, SKY_GLSL, cloudShU, skyUniforms } from "./sky.js";

// ---------- sea: sky reflections, sun glint, moving ripples, and see-through shallows ----------
function makeWaterNormals() {
    const S = 256, r = rng(4242), waves = [];
    for (let i = 0; i < 26; i++) { let kx = Math.round((r() - 0.5) * (4 + i)), ky = Math.round((r() - 0.5) * (4 + i)); if (!kx && !ky) kx = 1; waves.push([kx, ky, 1 / Math.hypot(kx, ky) ** 1.2, r() * 6.28]); }
    const hgt = new Float32Array(S * S);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { let h = 0; for (const [kx, ky, a, p] of waves) h += a * Math.sin((kx * x + ky * y) / S * 6.2832 + p); hgt[y * S + x] = h; }
    const [c, g] = canvas(S, S), img = g.createImageData(S, S), k = 2.2;
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
        const dx = (hgt[y * S + (x + 1) % S] - hgt[y * S + (x + S - 1) % S]) * k, dy = (hgt[((y + 1) % S) * S + x] - hgt[((y + S - 1) % S) * S + x]) * k;
        const l = Math.hypot(dx, dy, 1), i = (y * S + x) * 4;
        img.data[i] = (-dx / l * 0.5 + 0.5) * 255; img.data[i + 1] = (-dy / l * 0.5 + 0.5) * 255; img.data[i + 2] = (1 / l * 0.5 + 0.5) * 255; img.data[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    const t = canvasTex(c, false); t.anisotropy = 8;
    return t;
}
export const noiseTex = (() => {
    const S = 256, a = tileNoise(S, [[8, 0.45], [16, 0.25], [32, 0.15], [64, 0.1], [128, 0.05]], 11), b = tileNoise(S, [[4, 0.5], [8, 0.3], [16, 0.2]], 29);
    const [c, g] = canvas(S, S), img = g.createImageData(S, S);
    for (let i = 0; i < S * S; i++) { img.data[i * 4] = a[i] * 255; img.data[i * 4 + 1] = b[i] * 255; img.data[i * 4 + 2] = 128; img.data[i * 4 + 3] = 255; }
    g.putImageData(img, 0, 0);
    return canvasTex(c, false);
})();
// world-space textures are sampled relative to an origin that snaps to whole 4096 m tiles near the camera, for precision far from home
export const texOrigin = new THREE.Vector2();
// shore map: the islands' heights seen from above, over a square around the camera, so the sea knows
// how shallow it is and can draw surf rolling in over the shallows (redrawn when the camera moves on)
export const SHORE = { size: 6000, rt: new THREE.WebGLRenderTarget(1024, 1024, { depthBuffer: true }), cam: new THREE.OrthographicCamera(-3000, 3000, 3000, -3000, 1, 1000), at: new THREE.Vector2(1e9, 1e9), dirty: true };
SHORE.rt.texture.generateMipmaps = false;
SHORE.cam.rotation.x = -Math.PI / 2;
SHORE.cam.layers.set(1);
SHORE.mat = new THREE.ShaderMaterial({
    vertexShader: "varying float vY; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vY = w.y; gl_Position = projectionMatrix * viewMatrix * w; }",
    fragmentShader: "varying float vY; void main() { gl_FragColor = vec4(clamp((vY + 8.0) / 12.0, 0.0, 1.0), 0.0, 0.0, 1.0); }",
});
export function drawShore(x, z) {
    SHORE.at.set(Math.round(x / 500) * 500, Math.round(z / 500) * 500);
    SHORE.cam.position.set(SHORE.at.x, 500, SHORE.at.y); SHORE.cam.updateMatrixWorld();
    const bg = scene.background, fog = scene.fog, cc = renderer.getClearColor(new THREE.Color()), ca = renderer.getClearAlpha();
    scene.background = null; scene.fog = null; scene.overrideMaterial = SHORE.mat;
    renderer.setClearColor(0x000000, 1); renderer.shadowMap.autoUpdate = false;
    renderer.setRenderTarget(SHORE.rt); renderer.clear(); renderer.render(scene, SHORE.cam); renderer.setRenderTarget(null);
    renderer.shadowMap.autoUpdate = true;
    scene.background = bg; scene.fog = fog; scene.overrideMaterial = null;
    renderer.setClearColor(cc, ca);
    SHORE.dirty = false;
}
export const seaU = Object.assign({ uNormal: { value: makeWaterNormals() }, uNoise: { value: noiseTex }, uTime: { value: 0 }, uOrigin: { value: texOrigin }, uDeep: { value: new THREE.Color("#0b3a56") }, uDensity: { value: scene.fog.density }, uCloudSh: cloudShU, uShore: { value: SHORE.rt.texture }, uShoreAt: { value: SHORE.at }, uShoreSize: { value: SHORE.size }, uSunI: { value: 1 }, uSunC: { value: new THREE.Color(1, 0.92, 0.78) } }, skyUniforms);
export const sea = new THREE.Mesh(new THREE.PlaneGeometry(60000, 60000), new THREE.ShaderMaterial({
    uniforms: seaU, transparent: true, fog: false, toneMapped: false,
    vertexShader: "varying vec3 vW; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }",
    fragmentShader: SKY_GLSL + CLOUD_GLSL + `
        uniform sampler2D uNormal; uniform sampler2D uNoise; uniform float uTime; uniform vec2 uOrigin; uniform vec3 uDeep; uniform float uDensity; uniform sampler2D uShore; uniform vec2 uShoreAt; uniform float uShoreSize; uniform float uSunI; uniform vec3 uSunC;
        varying vec3 vW;
        void main() {
            vec2 p = vW.xz - uOrigin;
            float dist = length(cameraPosition - vW);
            // each layer turns the ripple map by a different angle and scale; integer matrices keep the 4096 m snap seamless
            vec2 q = p / 4096.0;
            float bias = clamp((dist - 400.0) / 1500.0, 0.0, 1.5);
            // calm and choppy patches, as wind slicks on a real sea
            float rough = mix(0.45, 1.15, smoothstep(0.3, 0.7, texture2D(uNoise, mat2(1.0, 2.0, -2.0, 1.0) * q).r));
            // fine ripples fade out with distance before they can shimmer
            vec2 g = (texture2D(uNormal, mat2(16.0, -16.0, 16.0, 16.0) * q + vec2(0.003, -0.004) * uTime, bias).xy * 2.0 - 1.0) * 0.3 * (1.0 - 0.6 * smoothstep(2000.0, 8000.0, dist))
                   + (texture2D(uNormal, mat2(48.0, -16.0, 16.0, 48.0) * q + vec2(0.012, 0.007) * uTime, bias).xy * 2.0 - 1.0) * 0.22 * (1.0 - smoothstep(1200.0, 4000.0, dist))
                   + (texture2D(uNormal, mat2(112.0, 176.0, -176.0, 112.0) * q + vec2(-0.021, 0.016) * uTime, bias).xy * 2.0 - 1.0) * 0.16 * (1.0 - smoothstep(250.0, 1200.0, dist))
                   + (texture2D(uNormal, mat2(368.0, -144.0, 144.0, 368.0) * q + vec2(0.03, 0.02) * uTime).xy * 2.0 - 1.0) * 0.1 * (1.0 - smoothstep(100.0, 450.0, dist));
            g *= rough;
            vec3 N = normalize(vec3(g.x, 1.0, g.y)), V = normalize(cameraPosition - vW);
            float fres = 0.02 + 0.98 * pow(1.0 - max(dot(N, V), 0.0), 5.0);
            vec3 R = reflect(-V, N); R.y = abs(R.y);
            float nh = max(dot(N, normalize(V + uSun)), 0.0);
            float spec = pow(nh, 900.0) * 6.0 + pow(nh, 120.0) * 0.25;
            // under a cloud's shadow the sun's glint goes out and the water darkens
            float shade = 1.0 - cloudShade(vW);
            spec *= shade * uSunI;
            vec3 col = mix(uDeep * (0.7 + 0.3 * shade), skyColor(R), fres) + uSunC * spec;
            float a = clamp(mix(0.5, 1.0, fres) + spec, 0.0, 1.0);
            // surf: how deep the water is here, from the shore map; foam lines roll in towards the beach
            // over the last few metres of depth, broken up along their length, and wash up on the sand
            vec2 su = (p + uOrigin - uShoreAt) / uShoreSize + 0.5;
            if (dist < 2500.0 && su.x > 0.0 && su.x < 1.0 && su.y > 0.0 && su.y < 1.0) {
                float depth = 8.0 - texture2D(uShore, vec2(su.x, 1.0 - su.y)).r * 12.0;
                float brk = texture2D(uNoise, p / 61.0).r, brk2 = texture2D(uNoise, p / 23.0).g;
                float zone = smoothstep(4.5, 1.5, depth) * smoothstep(-0.2, 0.15, depth);
                float ph = fract(depth * 0.45 + uTime * 0.13 + brk * 0.8);
                float crest = smoothstep(0.7, 0.88, ph) * (1.0 - smoothstep(0.88, 0.99, ph)) * smoothstep(0.35, 0.65, brk2 + brk * 0.4);
                float wash = smoothstep(0.9, 0.2, depth) * (0.4 + 0.6 * smoothstep(0.5, 0.95, ph));
                float foam = clamp(zone * (crest + wash * 0.6), 0.0, 0.9) * (1.0 - smoothstep(1200.0, 2500.0, dist));
                col = mix(col, vec3(0.9, 0.94, 0.95) * (0.75 + 0.25 * shade), foam);
                a = max(a, foam);
            }
            float f = 1.0 - exp(-uDensity * uDensity * dist * dist);
            gl_FragColor = vec4(mix(col, hazeColor(-V), f), mix(a, 1.0, f));
        }`,
}));
sea.rotation.x = -Math.PI / 2; sea.frustumCulled = false; sea.renderOrder = -1;
export const floor = new THREE.Mesh(new THREE.PlaneGeometry(60000, 60000), new THREE.MeshBasicMaterial({ color: lin("#072a40"), toneMapped: false }));
floor.rotation.x = -Math.PI / 2; floor.position.y = -24.5; floor.frustumCulled = false;
scene.add(sea, floor);
