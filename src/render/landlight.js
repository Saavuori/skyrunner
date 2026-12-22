import * as THREE from "three";
import { Fn, builtinShadowContext, clamp, dot, float, mix, positionWorld, smoothstep, step, texture, uniform, varying } from "three/tsl";
import { LOOK_NEW } from "./surfaces.js";
import { sun } from "./sky.js";

// ---------- the land's shade for what stands on it ----------
// docs/ARCHITECTURE.md ("Light on the land"). The ground carries its horizons (world/landshade.js) per vertex; the grass,
// bushes and trees on it look theirs up, per clump or vertex, in a small picture of the same bytes, so a valley's grass
// goes into the hill's shadow with the valley. One area at a time: the scanned island the game is at.
const N = 256;
const blank = () => { const t = new THREE.DataTexture(new Uint8Array(N * N * 4), N, N); t.minFilter = t.magFilter = THREE.LinearFilter; t.generateMipmaps = false; t.needsUpdate = true; return t; };
const A = blank(), B = blank();
// the sun's direction as weights of the eight horizon directions, and its height (its sine)
export const uSunA = uniform(new THREE.Vector4()), uSunB = uniform(new THREE.Vector4()), uSunSin = uniform(1);
// where the area is: its first point (x, z), a point's step (m), and how many points a side (0: nowhere)
const uAt = uniform(new THREE.Vector4(0, 0, 1, 0));
// H: horizons() of a grid n × n (n up to 256) of step metres from (x0, z0)
export function setLandLight(H, n, step, x0, z0) {
    for (const [t, src] of [[A, H.a], [B, H.b]]) { const d = t.image.data; d.fill(0); for (let z = 0; z < n; z++) d.set(src.subarray(z * n * 4, (z + 1) * n * 4), z * N * 4); t.needsUpdate = true; }
    uAt.value.set(x0, z0, step, n);
}
// is the area in the frame the game is in (it is in the home frame only)
export function landLightOn(on) { uAt.value.w = Math.abs(uAt.value.w) * (on ? 1 : -1); }
// how much of the sun gets past the hills to P (world), 0 to 1: for a vertex shader
export const sunAt = Fn(([P]) => {
    const g = P.xz.sub(uAt.xy).div(uAt.z), n = uAt.w;
    const inside = step(0, g.x).mul(step(0, g.y)).mul(step(g.x, n.sub(1))).mul(step(g.y, n.sub(1)));
    const uv = clamp(g, 0, N - 1).add(0.5).div(N);
    // (what stands up reaches out of the shadow's foot: a crown 10 m up sees a lower horizon)
    const hz = dot(texture(A, uv, 0), uSunA).add(dot(texture(B, uv, 0), uSunB));
    return mix(float(1), smoothstep(hz.sub(0.03), hz.add(0.03), uSunSin.add(0.004)), inside);
});
// a plant's material in the land's shade: at P (its root, or null: each vertex). Returns the factor (for its glow), 1
// with the painted look
export function inLandLight(m, P = null) {
    if (!LOOK_NEW) return float(1);
    const k = varying(sunAt(P || positionWorld));
    m.contextNode = builtinShadowContext(k, sun);
    return k;
}
