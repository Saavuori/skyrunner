import * as THREE from "three";
import { noise, smooth } from "../util.js";
import { rwBlend } from "./islands.js";
import { lin } from "../render/graphics.js";
import { withClouds } from "../render/sky.js";
import { floor, noiseTex, seaU, texOrigin } from "../render/sea.js";

// ---------- terrain: smooth ground coloured by height, slope and moisture, plus tiled surface detail ----------
const detailU = { uTime: seaU.uTime, uDetail: { value: noiseTex }, uOrigin: { value: texOrigin }, uAbyss: { value: floor.material.color.clone().convertLinearToSRGB() } };
export const landMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.93, metalness: 0, envMapIntensity: 0.6 });
landMat.onBeforeCompile = sh => {
    withClouds(sh);
    Object.assign(sh.uniforms, detailU);
    sh.vertexShader = "varying vec3 vWp;\n" + sh.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nvWp = (modelMatrix * vec4(transformed, 1.0)).xyz;");
    sh.fragmentShader = "uniform sampler2D uDetail; uniform vec2 uOrigin; uniform float uTime; uniform vec3 uAbyss; varying vec3 vWp;\n" + sh.fragmentShader.replace("#include <fog_fragment>", "gl_FragColor.rgb = mix(gl_FragColor.rgb, uAbyss, smoothstep(0.5, 15.0, -vWp.y));\n#include <fog_fragment>").replace("#include <color_fragment>", `#include <color_fragment>
        vec2 dp = vWp.xz - uOrigin;
        diffuseColor.rgb *= (0.62 + 0.76 * texture2D(uDetail, dp / 8.0).r) * (0.72 + 0.56 * texture2D(uDetail, dp / 64.0).g) * (0.84 + 0.32 * texture2D(uDetail, dp / 256.0).r);
        // surf: lines of foam roll in over the shallows and run up the beach, broken up along their length
        float hh = vWp.y, brk = texture2D(uDetail, dp / 41.0).r, brk2 = texture2D(uDetail, dp / 13.0).g;
        float ph = fract(-hh * 0.45 + uTime * 0.13 + brk * 0.8);
        float wash = smoothstep(-0.3, 0.0, hh) * (1.0 - smoothstep(0.05, 0.35, hh)) * (0.3 + 0.7 * smoothstep(0.5, 0.95, ph)) * smoothstep(0.25, 0.55, brk2 + brk * 0.3);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.93, 0.96, 0.96), clamp(wash * 0.7, 0.0, 0.85));`);
};
const TC_TYPE = { volcanic: { sand: lin("#4a4541"), rock: lin("#4d4642"), rock2: lin("#3a3532") }, rocky: { sand: lin("#a39c8e"), grass: lin("#6c7a45"), grass2: lin("#56653a"), rock: lin("#8a857c"), rock2: lin("#6a655d") }, atoll: { sand: lin("#efe6cb") } };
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
