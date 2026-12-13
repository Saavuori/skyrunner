import * as THREE from "three";
import { V3, rng } from "../util.js";
import { save } from "../progress.js";

// ---------- graphics ----------
// High on desktops, Balanced on touch devices, until changed in the menu
if (save.gfx !== "high" && save.gfx !== "balanced") save.gfx = matchMedia("(pointer: coarse)").matches ? "balanced" : "high";
export const UP = new V3(0, 1, 0);
// Colours are written as sRGB hex throughout. Those that light or tint lit materials are converted to linear
// with lin(); the sky, sea and cloud shaders take theirs in sRGB on purpose and mix them as they are. So three.js
// should not convert colours behind our back.
THREE.ColorManagement.enabled = false;
// three.js measures light in physical units since r155. The intensities here were tuned in the old units,
// where the renderer multiplied every light by π, so they are given in those and scaled by LIGHT_UNIT. Spot and point lights use decay 0, whose falloff
// (a smooth fade to nothing at their range) is closest to the old one.
export const LIGHT_UNIT = Math.PI;
export const lin = h => new THREE.Color(h).convertSRGBToLinear();
export const std = (hex, o = {}) => new THREE.MeshStandardMaterial(Object.assign({ color: lin(hex), roughness: 0.8, metalness: 0 }, o));
export const phys = (hex, o = {}) => new THREE.MeshPhysicalMaterial(Object.assign({ color: lin(hex), roughness: 0.3, metalness: 0.05, clearcoat: 1, clearcoatRoughness: 0.08 }, o));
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

export const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
renderer.setSize(innerWidth, innerHeight, false);
renderer.domElement.id = "view";
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;   // soft PCF is gone since r180; plain PCF filters as well now
document.body.prepend(renderer.domElement);
export const scene = new THREE.Scene();
scene.background = SKY.horizon.clone();
// fog, sky, sea and clouds all fade to the same horizon colour, so distant islands sink into the haze
scene.fog = new THREE.FogExp2(SKY.horizon.clone(), 0.0001);
export const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 1, 30000);

// a soft round glow, for lights seen from afar
function glowTexture() {
    const [c, g] = canvas(64, 64), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(0.25, "rgba(255,255,255,0.5)"); gr.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    return canvasTex(c, true, false);
}
export const glowTex = glowTexture();
