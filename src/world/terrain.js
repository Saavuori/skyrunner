import * as THREE from "three";
import { clamp, fract, mix, positionWorld, smoothstep, texture, vec3, vec4, vertexColor } from "three/tsl";
import { uniform } from "../render/uniforms.js";
import { noise, smooth } from "../util.js";
import { rwBlend } from "./islands.js";
import { TYPES } from "../data/islands.js";
import { lin } from "../render/graphics.js";
import { floor, noiseTex, seaU, texOrigin } from "../render/sea.js";
import { EXPOSURE } from "../render/tone.js";

// ---------- terrain: smooth ground coloured by height, slope and moisture, plus tiled surface detail ----------
// the detail texture and the surf are worked into the ground's colour; deep under water it fades to the sea floor
// (vertexColors stays off: the node material would multiply by the colours a second time)
const landColor = (() => {
    const W = positionWorld, T = (k, ch) => texture(noiseTex, dp.div(k))[ch];
    const dp = W.xz.sub(uniform(texOrigin));
    const detail = T(8, "r").mul(0.76).add(0.62).mul(T(64, "g").mul(0.56).add(0.72)).mul(T(256, "r").mul(0.32).add(0.84));
    // surf: lines of foam roll in over the shallows and run up the beach, broken up along their length
    const hh = W.y, brk = T(41, "r"), brk2 = T(13, "g");
    const ph = fract(hh.mul(-0.45).add(seaU.uTime.mul(0.13)).add(brk.mul(0.8)));
    const wash = smoothstep(-0.3, 0, hh).mul(smoothstep(0.05, 0.35, hh).oneMinus()).mul(smoothstep(0.5, 0.95, ph).mul(0.7).add(0.3)).mul(smoothstep(0.25, 0.55, brk2.add(brk.mul(0.3))));
    return vec4(mix(vertexColor().rgb.mul(detail), vec3(0.93, 0.96, 0.96), clamp(wash.mul(0.7), 0, 0.85)), 1);
})();
const abyss = uniform(floor.material.color.clone().multiplyScalar(1 / EXPOSURE.base));
export const landMat = new THREE.MeshStandardNodeMaterial({ roughness: 0.93, metalness: 0, colorNode: landColor });
landMat.afterLight = c => mix(c, abyss, smoothstep(0.5, 15, positionWorld.y.negate()));
// each island type's own colours (src/data/islands.js), over the tropical ones below
const TC_TYPE = Object.fromEntries(Object.entries(TYPES).filter(([, t]) => t.palette).map(([k, t]) => [k, Object.fromEntries(Object.entries(t.palette).map(([c, hex]) => [c, lin(hex)]))]));
const TC = { sand: lin("#d8c69c"), wet: lin("#a08c68"), foam: lin("#e6eeee"), shallow: lin("#7fc2b4"), deep: lin("#25627a"), abyss: lin("#062236"), grass: lin("#5a8537"), grass2: lin("#3d6a29"), dry: lin("#938f57"), mown: lin("#668e3c"), forest: lin("#3a6229"), rock: lin("#7b7267"), rock2: lin("#5d574f") };
export function terrainColor(is, h, ny, x, z, c) {
    const T = TC_TYPE[is.type];
    if (T) { const keep = {}; for (const k in T) { keep[k] = TC[k]; TC[k] = T[k]; } try { return terrainColor0(is, h, ny, x, z, c); } finally { Object.assign(TC, keep); } }
    return terrainColor0(is, h, ny, x, z, c);
}
function terrainColor0(is, h, ny, x, z, c) {
    if (h < -0.6) return c.copy(TC.shallow).lerp(TC.deep, smooth(0.6, 9, -h)).lerp(TC.abyss, smooth(9, 22, -h));
    if (h < 0.3) return c.copy(TC.shallow).lerp(TC.foam, smooth(-0.6, -0.15, h)).lerp(TC.wet, smooth(-0.1, 0.3, h));
    const sandTop = 2.4 + (noise(x / 40, z / 40) - 0.5) * 2;
    if (h < sandTop) return c.copy(TC.wet).lerp(TC.sand, smooth(0.3, 1.2, h));
    const n1 = noise(x / 90 + 3, z / 90), n2 = noise(x / 23, z / 23 + 7);
    c.copy(TC.grass).lerp(TC.grass2, smooth(0.3, 0.75, n1)).lerp(TC.dry, smooth(0.6, 0.9, n2) * 0.6);
    if (h < sandTop + 1.2) c.lerp(TC.sand, 1 - (h - sandTop) / 1.2);
    if (is.rw) c.lerp(TC.mown, (1 - rwBlend(is.rw, x, z)) * 0.8);
    c.lerp(TC.forest, smooth(0.55, 0.8, noise(x / 140 - 5, z / 140 + 2)) * smooth(10, 25, h) * 0.8);
    c.lerp(TC.rock, smooth(is.cone ? 18 : 55, is.cone ? 45 : 95, h) * (is.cone ? 0.97 : 0.9));
    c.lerp(n2 > 0.5 ? TC.rock : TC.rock2, smooth(0.86, 0.66, ny));
    return c;
}
