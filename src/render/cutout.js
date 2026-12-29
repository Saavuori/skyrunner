import * as THREE from "three";
import { dFdx, dFdy, dot, exp2, float, log2, max, min, texture, uv, vec2, vec4 } from "three/tsl";
import { uniform } from "./uniforms.js";
import { LEVELS, scalesOf } from "./pixelwork.js";
export { cutoutMips } from "./pixelwork.js";

// ---------- cut-out pictures that stay as thick far away as near ----------
// A cut-out (a leaf, a far tree) shows where its alpha passes 0.5. Each mipmap averages the leaves with the gaps between them, so
// the share that passes changes from level to level, up in one picture and down in another: a crown grew by half over 200 m, a far
// pine went thin and vanished. So each picture's levels are measured, and their alpha scaled to let through what the first does.
// docs/SPEED_AND_QUALITY.md has the figures.

let pad = null;
// the scale of the alpha for levels 0 to 7 of a picture, measured here (render/pixels.js measures the big ones in a worker: knowCover); null when it can't be read
export function coverScales(img) {
    const W = img && (img.width || img.videoWidth), H = img && img.height; if (!W || !H || typeof document === "undefined") return null;
    return scalesOf(img, W, H, (w, h) => { pad = pad || document.createElement("canvas"); pad.width = w; pad.height = h; return pad; });
}
export const knowCover = (img, scales) => { if (img && scales) known.set(img, scales); };
const known = new WeakMap(), TENT = [vec4(0, 1, 2, 3), vec4(4, 5, 6, 7)];
// a picture's alpha, scaled by its table at the level the card reads it from (between two levels: between their scales). Never from
// a level so coarse that the leaves of an atlas run into the gaps between them (FEWEST texels across the whole picture): there
// none of a crown passed any more, and palms were bare from 150 m. Read finer than the pixels are, single leaves flicker in and out: the
// temporal anti-aliasing makes that the right share of leaf
export const FEWEST = 32;
export function keepCover(map, opacity = 1, mapNode = null) {
    const img = map.image, W = (img && (img.width || img.videoWidth)) || 1024, H = (img && img.height) || W;
    if (img && !known.has(img)) known.set(img, coverScales(img));
    const s = (img && known.get(img)) || new Array(LEVELS).fill(1);
    const at0 = uv(map.channel || 0), p = at0.mul(vec2(W, H)), dx = dFdx(p), dy = dFdy(p), a = dot(dx, dx), b = dot(dy, dy);
    // (seen aslant with anisotropic filtering the finer of the two directions counts)
    const an = map.anisotropy || 1, top = Math.min(LEVELS - 1, Math.max(0, Math.log2(Math.max(W, H) / FEWEST)));
    const raw = log2(max(max(min(a, b), max(a, b).div(an * an)), 1)).mul(0.5), level = min(raw, top), finer = exp2(level.sub(raw));
    const size = vec2(W, H), t = mapNode || texture(map, at0).grad(dx.mul(finer).div(size), dy.mul(finer).div(size));
    const at = [0, 1].map(k => dot(uniform(new THREE.Vector4(...s.slice(k * 4, k * 4 + 4))), max(float(1).sub(level.sub(TENT[k]).abs()), 0)));
    return min(float(1), t.a.mul(opacity).mul(at[0].add(at[1])));
}
