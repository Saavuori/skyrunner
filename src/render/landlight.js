import * as THREE from "three";
import { Fn, builtinAOContext, builtinShadowContext, clamp, dot, float, max, mix, positionWorld, smoothstep, step, texture, varying, context } from "three/tsl";
import { uniform } from "./uniforms.js";
import { LOOK_NEW } from "./surfaces.js";
import { sun } from "./sky.js";

// ---------- the land's shade for what stands on it ----------
// docs/ARCHITECTURE.md ("Light on the land"). The ground carries its horizons (world/landshade.js) per vertex; the grass,
// bushes and trees on it look theirs up, per clump or vertex, in a small picture of the same bytes, so a valley's grass
// goes into the hill's shadow with the valley. One area at a time: the island of the chain nearest the camera.
const N = 256;
const blank = () => { const t = new THREE.DataTexture(new Uint8Array(N * N * 4), N, N); t.minFilter = t.magFilter = THREE.LinearFilter; t.generateMipmaps = false; t.needsUpdate = true; return t; };
const A = blank(), B = blank();
// (three.js keeps a copy of these for each object drawn and writes it again when one has changed: some fifty writes a
// frame on Balanced and two hundred on High if they followed the sun every frame. So they are set twice a second,
// world/scanground.js scanFrame, in which the sun moves a fortieth of a degree)
// the sun's direction as weights of the eight horizon directions, and its height (its sine)
export const uSunA = uniform(new THREE.Vector4()), uSunB = uniform(new THREE.Vector4()), uSunSin = uniform(1);
// how soft the edge of a hill's shadow is (in sines), and how much of the evening sun's warm glow (the bright sky round
// it) still reaches ground from which the sun itself is just hidden: both grow as it sinks (landLightHour)
const uSoft = uniform(0.025), uGlow = uniform(0);
export function landLightHour(sin) { const k = Math.min(1, Math.max(0, (0.42 - sin) / 0.32)), e = k * k * (3 - 2 * k); uSoft.value = 0.025 + 0.035 * e; uGlow.value = 0.5 * e; }
// the sun's light past a horizon hz (a sine), 0 to 1
export const pastHorizon = hz => max(smoothstep(hz.sub(uSoft), hz.add(uSoft), uSunSin.add(0.004)), smoothstep(hz.sub(0.4), hz.add(0.02), uSunSin).mul(uGlow));
// where the area is: its first point (x, z), a point's step (m), and how many points a side (0: nowhere)
const uAt = uniform(new THREE.Vector4(0, 0, 1, 0));
// H: horizons() of a grid n × n (n up to 256) of step metres from (x0, z0)
export function setLandLight(H, n, step, x0, z0) {
    for (const [t, src] of [[A, H.a], [B, H.b]]) { const d = t.image.data; d.fill(0); for (let z = 0; z < n; z++) d.set(src.subarray(z * n * 4, (z + 1) * n * 4), z * N * 4); t.needsUpdate = true; }
    uAt.value.set(x0, z0, step, n);
}
export function landLightNone() { uAt.value.set(0, 0, 1, 0); }
// is the area in the frame the game is in (it is in the home frame only)
export function landLightOn(on) { uAt.value.w = Math.abs(uAt.value.w) * (on ? 1 : -1); }
// how much of the sun gets past the hills to P (world), 0 to 1: for a vertex shader
export const sunAt = Fn(([P]) => {
    const g = P.xz.sub(uAt.xy).div(uAt.z), n = uAt.w;
    const inside = step(0, g.x).mul(step(0, g.y)).mul(step(g.x, n.sub(1))).mul(step(g.y, n.sub(1)));
    const uv = clamp(g, 0, N - 1).add(0.5).div(N);
    // (what stands up reaches out of the shadow's foot: a crown 10 m up sees a lower horizon)
    const hz = dot(texture(A, uv, 0), uSunA).add(dot(texture(B, uv, 0), uSunB));
    return mix(float(1), pastHorizon(hz), inside);
});
// a plant's material in the land's shade: at P (its root, or null: each vertex). Returns the factor (for its glow), 1
// with the painted look
// (each: worked out at each pixel, for the strip's paint and tyre marks, whose corners are too far apart)
// (alone: for a mesh that takes no shadow of the sun's shadow map, which three.js would leave out of this too: it must
// have receiveShadow on, and the map is then not read)
export function inLandLight(m, P = null, each = false, alone = false) {
    if (!LOOK_NEW) return float(1);
    const k = each ? sunAt(positionWorld) : varying(sunAt(P || positionWorld));
    m.contextNode = alone ? context(null, { getShadow: n => n.light === sun ? n.baseColorNode.mul(k) : n.shadowColorNode }) : builtinShadowContext(k, sun);
    return k;
}
// The aircraft flies, so the ground's horizons say nothing of it: how much of the sun reaches it is worked out from the
// heights once a frame (world/scanground.js scanFrame) and is one number for all of it. (Down there the hill also hides part of the sky)
export const uCraftSun = uniform(1);
export function inCraftLight(m) { if (LOOK_NEW && !m.contextNode) m.contextNode = builtinAOContext(uCraftSun.mul(0.45).add(0.55), builtinShadowContext(uCraftSun, sun)); return m; }
