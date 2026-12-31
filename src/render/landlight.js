import * as THREE from "three";
import { Fn, builtinAOContext, builtinShadowContext, clamp, dot, float, max, mix, positionWorld, smoothstep, step, texture, varying, context } from "three/tsl";
import { uniform } from "./uniforms.js";
import { A, B, N, landLightHour, pastHorizon, sunAt, uAt, uSunA, uSunB, uSunSin } from "./hillsun.js";
export { landLightHour, pastHorizon, sunAt, uSunA, uSunB, uSunSin };
import { LOOK_NEW } from "./surfaces.js";
import { sun } from "./sky.js";

// ---------- the land's shade for what stands on it ----------
// docs/ARCHITECTURE.md ("Light on the land"). The ground carries its horizons (world/landshade.js) per vertex; the grass,
// bushes and trees on it look theirs up, per clump or vertex, in a small picture of the same bytes, so a valley's grass
// goes into the hill's shadow with the valley. One area at a time: the island of the chain nearest the camera.
// H: horizons() of a grid n × n (n up to 256) of step metres from (x0, z0)
export function setLandLight(H, n, step, x0, z0) {
    for (const [t, src] of [[A, H.a], [B, H.b]]) { const d = t.image.data; d.fill(0); for (let z = 0; z < n; z++) d.set(src.subarray(z * n * 4, (z + 1) * n * 4), z * N * 4); t.needsUpdate = true; }
    uAt.value.set(x0, z0, step, n);
}
export function landLightNone() { uAt.value.set(0, 0, 1, 0); }
// is the area in the frame the game is in (it is in the home frame only)
export function landLightOn(on) { uAt.value.w = Math.abs(uAt.value.w) * (on ? 1 : -1); }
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
