import * as THREE from "three";
import { cameraPosition, cameraViewMatrix, clamp, dot, exp, float, max, mix, normalize, positionWorld, pow, smoothstep, texture, uniform, vec2, vec3, vec4 } from "three/tsl";
import { fogDensity, skyUniforms, srgbOut } from "../render/sky.js";
import { noiseTex, seaU } from "../render/sea.js";

// ---------- the skin of what lives in the sea ----------
// Out of the water it shines wet while the water still runs off it, then goes dull; a line of foam runs along it where it breaks the surface, and water runs down off it. What is under the
// water is drawn a second time right after the sea, as light from it comes up through the water: its own colour gone blue-green, less
// of it the deeper, none at a low angle, where the surface only mirrors the sky. That needs no picture of what is under the sea
// (the headset has none), only that the sea writes no depth (render/sea.js). It writes its own, so that no part shows through another. sea: the height (m) of the water at this animal; dry: how long (s) some
// of it has been out of the water.
export const wetU = { t: uniform(0) };
// how light goes on through d metres of clear warm water: red is lost first
const through = d => exp(vec3(0.34, 0.075, 0.055).mul(d).negate());
export function wetSkin(m, sea, size, dry) {
    const P = positionWorld, up = P.y.sub(sea).toVar(), wet = smoothstep(-0.05, 0.1, up), own = m.colorNode, rough = m.roughnessNode;
    // water running down: threads that slide over the skin, near the water most
    const run = texture(noiseTex, vec2(P.x.add(P.z).mul(0.8), P.y.mul(0.16).add(wetU.t.mul(0.3)))).r, sheet = smoothstep(0.52, 0.74, run).mul(0.7).mul(smoothstep(3.2, 0.2, up).mul(wet));
    // the foam where it breaks the surface
    const frayed = texture(noiseTex, P.xz.mul(0.45).add(vec2(wetU.t.mul(0.05), 0))).r, reach = frayed.mul(0.2).add(clamp(size, 0.5, 1.2).mul(0.05));
    const foam = float(1).sub(smoothstep(reach.mul(0.3), reach, up.abs())).mul(smoothstep(0.4, 0.62, frayed)).mul(0.7);
    m.colorNode = mix(own.rgb.mul(through(max(up.negate(), 0))).mul(sheet.mul(0.35).add(1)), vec3(0.78, 0.84, 0.86), foam);
    // the film of water: all over as it comes out, then in streaks, longest low down; dull skin before and after
    const film = clamp(sheet.add(0.75).sub(dry.mul(0.16)).add(smoothstep(0.7, 0.05, up).mul(0.35)), 0, 1).mul(wet);
    // (rough edges, the lips and the ridge of the head, never shine like glass)
    m.roughnessNode = mix(mix(max(rough, 0.5), max(rough.sub(0.45), 0.2), film), float(0.9), foam);
}
export const deepMaterial = () => new THREE.MeshBasicNodeMaterial({ transparent: true, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2, toneMapped: false, fog: false });
export function deepSkin(m, own, Nv, sea) {
    const P = positionWorld, d = max(sea.sub(P.y), 0).toVar(), E = cameraPosition.sub(P).toVar(), dist = E.length().toVar(), V = E.div(dist).toVar();
    // the way through the water, up to the eye and down from the sun
    const way = d.div(max(V.y, 0.32)).toVar(), water = srgbOut(seaU.uDeep), day = mix(float(1), float(0.12), skyUniforms.uNight);
    // the light the waves gather and spread, and the surface's own sheen between it and the eye
    const dapple = texture(noiseTex, P.xz.add(V.xz.div(max(V.y, 0.3)).mul(d)).mul(0.11).add(vec2(wetU.t.mul(0.021), wetU.t.mul(0.013)))).r.toVar();
    const light = dot(Nv, normalize(cameraViewMatrix.mul(vec4(0, 1, 0, 0)).xyz)).mul(0.3).add(0.3).mul(dapple.mul(1.1).add(0.45)).mul(day);
    // from the air a back near the surface shows paler than the deep water round it, as it does in life, a dark skin the most (or a dolphin would be the water's own colour), its rim a little darker
    const to = dot(Nv, normalize(cameraViewMatrix.mul(vec4(V, 0)).xyz)).clamp(0, 1).toVar(), air = smoothstep(8, 22, dist).toVar(), skin = mix(own, own.mul(0.5).add(vec3(0.08, 0.085, 0.09)), air);
    const pale = air.mul(exp(way.mul(-0.2))).mul(1.1).add(1.2).mul(mix(float(0.42), float(1), smoothstep(0.15, 0.65, to)));
    const seen = skin.mul(through(way.add(d))).mul(light).mul(pale), c = mix(water.mul(0.7), seen.add(water.mul(0.25)), exp(way.mul(-0.16)));
    const low = pow(max(V.y, 0).oneMinus(), 4), fog = exp(fogDensity.mul(fogDensity).mul(dist).mul(dist).negate());
    // its outline softens the more water is over it
    const soft = mix(float(1), smoothstep(0, 0.6, to), way.div(7).add(0.1).clamp(0, 1));
    m.colorNode = c;
    m.opacityNode = exp(way.mul(-0.1)).mul(0.94).mul(dapple.mul(0.5).add(0.72)).mul(soft).mul(smoothstep(0, 0.07, d)).mul(low.oneMinus()).mul(fog).mul(smoothstep(0.05, 0.3, V.y));
    return m;
}
