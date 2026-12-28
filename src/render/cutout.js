import * as THREE from "three";
import { dFdx, dFdy, dot, exp2, float, log2, max, min, texture, uv, vec2, vec4 } from "three/tsl";
import { uniform } from "./uniforms.js";

// ---------- cut-out pictures that stay as thick far away as near ----------
// A cut-out (a leaf, a far tree) shows where its alpha passes 0.5. Each mipmap averages the leaves with the gaps between them, so
// the share that passes changes from level to level, up in one picture and down in another: a crown grew by half over 200 m, a far
// pine went thin and vanished. So each picture's levels are measured, and their alpha scaled to let through what the first does.
// docs/SPEED_AND_QUALITY.md has the figures.

// the alpha (0 to 255, a count of each value in h, n in all) above which `share` of the texels lie
function cutAt(h, n, share) { let a = 0, t = 255; while (t > 0 && a + h[t] < share * n) a += h[t--]; return Math.max(1, t); }
const LEVELS = 8, MEASURE = 512;
let pad = null;
// the scale of the alpha for levels 0 to 7 of a picture; null when it can't be read
export function coverScales(img) {
    const W0 = img && (img.width || img.videoWidth), H0 = img && img.height; if (!W0 || !H0 || typeof document === "undefined") return null;
    let W = Math.min(MEASURE, W0), H = Math.max(1, Math.round(H0 * W / W0)), px;
    try {
        pad = pad || document.createElement("canvas").getContext("2d", { willReadFrequently: true }); pad.canvas.width = W; pad.canvas.height = H;
        pad.imageSmoothingQuality = "high"; pad.drawImage(img, 0, 0, W, H); px = pad.getImageData(0, 0, W, H).data;
    } catch (e) { return null; }
    let a = new Float32Array(W * H); for (let i = 0; i < a.length; i++) a[i] = px[i * 4 + 3];
    const first = Math.round(Math.log2(W0 / W)), out = new Array(LEVELS).fill(1); let share = 0;
    for (let l = first; l < LEVELS; l++) {
        const h = new Uint32Array(256); for (const v of a) h[Math.round(v)]++;
        if (l === first) { let n = 0; for (let t = 128; t < 256; t++) n += h[t]; share = n / a.length; if (share < 0.001 || share > 0.999) return null; }
        else out[l] = Math.min(2.5, Math.max(0.7, 127.5 / cutAt(h, a.length, share)));
        if (W < 4 || H < 4) { out.fill(out[l], l); break; }
        a = halve(a, W, H); W >>= 1; H >>= 1;
    }
    return out;
}
function halve(a, W, H) {
    const w = W >> 1, h = H >> 1, b = new Float32Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const o = 2 * y * W + 2 * x; b[y * w + x] = (a[o] + a[o + 1] + a[o + W] + a[o + W + 1]) / 4; }
    return b;
}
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

// ---------- the far trees' pictures: their levels made here ----------
// data: RGBA bytes, `n` layers of W x H, each `views` square pictures side by side. A level's colour is the mean of what is there,
// not of the clear texels between (black: far trees went a third darker), in linear light where `srgb`; it is spread into the
// clear texels, for the filter; and its alpha is scaled for each picture to cover what the first level's covers.
export function cutoutMips(data, W, H, n, { views = 2, srgb = true } = {}) {
    const lin = new Float32Array(256), toS = new Uint8Array(4097);
    for (let v = 0; v < 256; v++) { const c = v / 255; lin[v] = !srgb ? c : c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }
    for (let v = 0; v <= 4096; v++) { const l = v / 4096; toS[v] = Math.round(255 * (!srgb ? l : l <= 0.0031308 ? l * 12.92 : 1.055 * l ** (1 / 2.4) - 0.055)); }
    const mips = [{ data, width: W, height: H }], count = Math.floor(Math.log2(H)) + 1;
    for (let l = 1; l < count; l++) mips.push({ data: new Uint8Array((W >> l) * (H >> l) * 4 * n), width: W >> l, height: H >> l });
    for (let i = 0; i < n; i++) {
        // (premultiplied linear colour and alpha, a level at a time)
        let w = W, h = H, p = new Float32Array(W * H * 4); const o0 = i * W * H * 4, cover = new Float32Array(views), keep = [];
        for (let k = 0; k < p.length; k += 4) { const a = data[o0 + k + 3] / 255; p[k] = lin[data[o0 + k]] * a; p[k + 1] = lin[data[o0 + k + 1]] * a; p[k + 2] = lin[data[o0 + k + 2]] * a; p[k + 3] = a; if (a >= 0.5) cover[Math.floor((k / 4 % W) / (W / views))]++; }
        for (let v = 0; v < views; v++) cover[v] /= W * H / views;
        keep.push(p);
        for (let l = 1; l < count; l++) {
            const q = new Float32Array((w >> 1) * (h >> 1) * 4), W2 = w >> 1, H2 = h >> 1;
            for (let y = 0; y < H2; y++) for (let x = 0; x < W2; x++) { const a = (2 * y * w + 2 * x) * 4, b = a + w * 4, c = (y * W2 + x) * 4; for (let k = 0; k < 4; k++) q[c + k] = (p[a + k] + p[a + 4 + k] + p[b + k] + p[b + 4 + k]) / 4; }
            keep.push(q); p = q; w = W2; h = H2;
        }
        // from the coarsest up: where a texel is (nearly) clear its colour is the coarser level's there
        let up = null;
        for (let l = count - 1; l >= 0; l--) {
            const M = mips[l], w = M.width, h = M.height, q = keep[l], c = new Float32Array(w * h * 3), out = M.data, o = i * w * h * 4, V = w / views, scale = new Float32Array(views).fill(1);
            if (l) for (let v = 0; v < views; v++) { const H1 = new Uint32Array(256); for (let y = 0; y < h; y++) for (let x = 0; x < V; x++) H1[Math.round(q[(y * w + v * V + x) * 4 + 3] * 255)]++; scale[v] = cover[v] ? Math.min(4, Math.max(0.6, 127.6 / cutAt(H1, V * h, Math.max(cover[v], 0.5 / (V * h))))) : 1; }
            for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
                const k = y * w + x, a = q[k * 4 + 3], u = up ? ((y >> 1) * (w >> 1) + (x >> 1)) * 3 : 0;
                for (let j = 0; j < 3; j++) { const s = up ? up[u + j] : 0, v = a > 0.02 ? q[k * 4 + j] / a : s; c[k * 3 + j] = v; out[o + k * 4 + j] = toS[Math.min(4096, Math.round(v * 4096))]; }
                if (l) out[o + k * 4 + 3] = Math.min(255, Math.round(a * 255 * scale[Math.floor(x / V)]));
            }
            up = c;
        }
    }
    return mips;
}
