import * as THREE from "three";
import { Fn, clamp, dot, float, max, mix, smoothstep, step, texture } from "three/tsl";
import { uniform } from "./uniforms.js";

// ---------- how much of the sun gets past the hills ----------
// The land's horizons as a small picture, read where something stands (render/landlight.js fills it). By itself, so that the
// sea can read it too without bringing the land's materials with it.
export const N = 256;
const blank = () => { const t = new THREE.DataTexture(new Uint8Array(N * N * 4), N, N); t.minFilter = t.magFilter = THREE.LinearFilter; t.generateMipmaps = false; t.needsUpdate = true; return t; };
export const A = blank(), B = blank();
// (three.js keeps a copy of these for each object drawn and writes it again when one has changed: some fifty writes a
// frame on Balanced and two hundred on High if they followed the sun every frame. So they are set twice a second,
// world/scanground.js scanFrame, in which the sun moves a fortieth of a degree)
// the sun's direction as weights of the eight horizon directions, and its height (its sine)
export const uSunA = uniform(new THREE.Vector4()), uSunB = uniform(new THREE.Vector4()), uSunSin = uniform(1);
// how soft the edge of a hill's shadow is (in sines), and how much of the evening sun's warm glow (the bright sky round
// it) still reaches ground from which the sun itself is just hidden: both grow as it sinks (landLightHour)
export const uSoft = uniform(0.025), uGlow = uniform(0);
export function landLightHour(sin) { const k = Math.min(1, Math.max(0, (0.42 - sin) / 0.32)), e = k * k * (3 - 2 * k); uSoft.value = 0.025 + 0.035 * e; uGlow.value = 0.5 * e; }
// the sun's light past a horizon hz (a sine), 0 to 1
export const pastHorizon = hz => max(smoothstep(hz.sub(uSoft), hz.add(uSoft), uSunSin.add(0.004)), smoothstep(hz.sub(0.4), hz.add(0.02), uSunSin).mul(uGlow));
// where the area is: its first point (x, z), a point's step (m), and how many points a side (0: nowhere)
export const uAt = uniform(new THREE.Vector4(0, 0, 1, 0));
// The great islands carry a light map of their own (world/epicland.js): red is the sun past their mountains, over the sea
// round them too. The sea reads the one of the island nearest the eye; set each frame.
const lit = new THREE.DataTexture(new Uint8Array([255, 255, 0, 255]), 1, 1); lit.needsUpdate = true; lit.magFilter = lit.minFilter = THREE.LinearFilter;
const isleMap = texture(lit), uIsle = uniform(new THREE.Vector4(0, 0, 1, 0));
// map: the island's picture (null: none), at its middle (x, z), size m wide
export function seaIsleLight(map, x = 0, z = 0, size = 1) { uIsle.value.set(x, z, size, map ? 1 : 0); isleMap.value = map || lit; }
export const isleSunAt = Fn(([P]) => {
    const uv = P.xz.sub(uIsle.xy).div(uIsle.z).add(0.5), inside = step(0, uv.x).mul(step(0, uv.y)).mul(step(uv.x, 1)).mul(step(uv.y, 1)).mul(uIsle.w);
    return mix(float(1), isleMap.sample(uv).level(0).r, inside);
});
// how much of the sun gets past the hills to P (world), 0 to 1: for a vertex shader
export const sunAt = Fn(([P]) => {
    const g = P.xz.sub(uAt.xy).div(uAt.z), n = uAt.w;
    const inside = step(0, g.x).mul(step(0, g.y)).mul(step(g.x, n.sub(1))).mul(step(g.y, n.sub(1)));
    const uv = clamp(g, 0, N - 1).add(0.5).div(N);
    // (what stands up reaches out of the shadow's foot: a crown 10 m up sees a lower horizon)
    const hz = dot(texture(A, uv, 0), uSunA).add(dot(texture(B, uv, 0), uSunB));
    return mix(float(1), pastHorizon(hz), inside);
});
