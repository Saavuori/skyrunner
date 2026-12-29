import * as THREE from "three";
import { V3, rng } from "../util.js";
import { drawSquares, inBackground, layerMips, rowsOnly, sameDepth, skipHidden } from "./engine.js";
import { precise } from "./precise.js";
import { skipStill } from "./still.js";
import { PAINT } from "../data/light.js";

// ---------- graphics ----------
export const UP = new V3(0, 1, 0);
// Colours are written as sRGB hex throughout. Those that light or tint lit materials are converted to linear
// with lin(); the sky, sea and cloud shaders take theirs in sRGB on purpose and mix them as they are. So three.js
// should not convert colours behind our back.
THREE.ColorManagement.enabled = false;
// three.js measures light in physical units since r155. The intensities here were tuned in the old units,
// where the renderer multiplied every light by π, so they are given in those and scaled by LIGHT_UNIT. Spot and point lights use decay 0, whose falloff
// (a smooth fade to nothing at their range) is closest to the old one.
export const LIGHT_UNIT = Math.PI;
// Since r188 the hemisphere light is also mirrored in shiny materials. It stands for the sky, and the baked sky (render/sky.js,
// bakeEnv) is mirrored in them already: with both, the red paint went pink at sunset. So the lights' own share is left out.
THREE.PhysicalLightingModel.prototype.indirectRadiance = function () {};
export const lin = h => new THREE.Color(h).convertSRGBToLinear();
export const std = (hex, o = {}) => new THREE.MeshStandardMaterial(Object.assign({ color: lin(hex), roughness: 0.8, metalness: 0 }, o));
export const phys = (hex, o = {}) => new THREE.MeshPhysicalMaterial(Object.assign({ color: lin(hex), roughness: 0.3, metalness: 0.05, clearcoat: PAINT.coat, clearcoatRoughness: PAINT.rough, envMapIntensity: PAINT.mirror }, o));
export const SUN = new V3(0.42, 0.55, -0.72).normalize();
export const SKY = { zenith: new THREE.Color("#2a68ae"), horizon: new THREE.Color("#bcd2e2"), ground: new THREE.Color("#7f9cb2") };
export function canvas(w, h) { const c = document.createElement("canvas"); c.width = w; c.height = h; return [c, c.getContext("2d")]; }
export function canvasTex(c, srgb = true, repeat = true) {
    const t = new THREE.CanvasTexture(c);
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 4;
    return t;
}
// Lights drawn as sprites a few pixels wide: one quad per light, instanced, with each light's own values in
// per-instance attributes (WebGPU has no wide points). attrs: { name: [values, itemSize] }.
export function lightSprites(material, attrs) {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    let n = 0;
    for (const k in attrs) { const [v, size] = attrs[k]; g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(v), size)); n = v.length / size; }
    const s = new THREE.Sprite(material);
    s.geometry = g; s.count = n; s.frustumCulled = false;
    return s;
}
// tileable value noise, so textures repeat without seams
export function tileNoise(size, octaves, seed) {
    const out = new Float32Array(size * size), r = rng(seed);
    let total = 0;
    for (const [P, amp] of octaves) {
        total += amp;
        const L = new Float32Array(P * P).map(() => r());
        for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
            const fx = x / size * P, fy = y / size * P, xi = Math.floor(fx), yi = Math.floor(fy), tx = fx - xi, ty = fy - yi;
            const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty), x1 = (xi + 1) % P, y1 = (yi + 1) % P;
            const a = L[yi * P + xi], b = L[yi * P + x1], c = L[y1 * P + xi], d = L[y1 * P + x1];
            out[y * size + x] += amp * (a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy);
        }
    }
    for (let i = 0; i < out.length; i++) out[i] /= total;
    return out;
}

// three.js's WebGPU renderer. The game draws with WebGPU only: index.html looks for it before any of this loads, and says
// which browser to use when there is none. three.js would fall back to WebGL by itself, so that is taken away from it.
// No multisampling on the screen: the post chain (render/post.js) draws one full-screen quad there, and does its own
// anti-aliasing (TRAA, SMAA or FXAA) on the scene.
// (more pictures in one shader than the 16 every card has to allow, where this one can: the scanned ground reads many)
const limits = await (async () => { try { const a = await navigator.gpu.requestAdapter({ powerPreference: "high-performance" }), L = a.limits; return { maxSampledTexturesPerShaderStage: Math.min(48, L.maxSampledTexturesPerShaderStage), maxSamplersPerShaderStage: Math.min(32, L.maxSamplersPerShaderStage) }; } catch { return {}; } })();
export const manyTextures = (limits.maxSampledTexturesPerShaderStage || 16) >= 32;
export const renderer = new THREE.WebGPURenderer({ antialias: false, powerPreference: "high-performance", requiredLimits: limits });
renderer._getFallback = null;
renderer.setSize(innerWidth, innerHeight, false);
renderer.domElement.id = "view";
// where each object is against the camera, exact far from the frame's origin (up to hundreds of km in the home frame) too, or
// the meshes would jitter by centimetres (the streamed terrain, docs/ARCHITECTURE.md). Never renderer.highPrecision = true:
// that sends every object's matrices again in every pass
precise(renderer);
// The post chain tone maps and converts to sRGB itself (render/post.js, render/tone.js), so the renderer must not:
// with a linear output and no tone mapping it writes what the chain gives it. toneMappingExposure is still read: the
// weather and the night set it (world/daytime.js).
renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
renderer.toneMapping = THREE.NoToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;   // soft PCF is gone since r180; plain PCF filters as well now
document.body.prepend(renderer.domElement);
// (an adapter that then gives no device: index.html shows the same page)
try { await renderer.init(); } catch (e) { throw Object.assign(new Error("WebGPU didn't start: " + (e && e.message || e)), { code: "webgpu" }); }
export const scene = new THREE.Scene();
skipHidden(scene); layerMips(renderer); rowsOnly(renderer); drawSquares(renderer); inBackground(renderer, scene); sameDepth(renderer); skipStill(renderer);
scene.background = SKY.horizon.clone();
export const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 1, 30000);
// layers beyond the default: the streamed terrain is on its own (the camera sees it; the sun's far shadow cascades
// don't, render/sky.js), and one no object is on, for a camera that should see only the default layer
export const LAYER = { terrain: 4, none: 30 };
camera.layers.enable(LAYER.terrain);

// a soft round glow, for lights seen from afar
function glowTexture() {
    const [c, g] = canvas(64, 64), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(0.25, "rgba(255,255,255,0.5)"); gr.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    return canvasTex(c, true, false);
}
export const glowTex = glowTexture();
