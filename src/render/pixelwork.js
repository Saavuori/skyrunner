// ---------- work on pictures, pixel by pixel ----------
// Reading a picture's file, unpacking it and going through its pixels held the loading screen for ten seconds. It is done in workers now
// (render/pixelworker.js, asked through render/pixels.js), or on the main thread by the same code where they can't be had. No three.js here.
//   work(job, canvas)   canvas(w, h): something with a 2d context. Resolves to what the job makes, in typed arrays; fails if a picture is missing
const AGAIN = [1000, 4000];   // (as assets.js: a line that drops for a moment costs another try, a missing file doesn't)
async function picture(url) {
    if (!url) throw new Error("a picture that isn't listed");
    for (let k = 0; ; k++) {
        try { const r = await fetch(url); if (!r.ok) throw Object.assign(new Error(`${r.status} ${url}`), { status: r.status }); return await createImageBitmap(await r.blob()); }
        catch (e) { const line = e && (e.status ? e.status >= 500 : e instanceof TypeError); if (k >= AGAIN.length || !line) throw e; await new Promise(ok => setTimeout(ok, AGAIN[k])); }
    }
}
// the pixels of a picture drawn at w × h
function pixels(img, w, h, canvas) { const g = canvas(w, h).getContext("2d", { willReadFrequently: true }); g.clearRect(0, 0, w, h); g.drawImage(img, 0, 0, w, h); return g.getImageData(0, 0, w, h).data; }

export async function work(job, canvas) {
    const get = async (url, w, h) => { const b = await picture(url), d = pixels(b, w, h, canvas); b.close(); return d; };
    switch (job.what) {
        // a scan (render/surfaces.js): colour and height; normal x, y, roughness, occlusion
        case "scan": {
            const { urls: U, S } = job, k = S * S * 4, color = new Uint8Array(await get(U.a, S, S)), H = await get(U.h, S, S); let data = null;
            for (let p = 0; p < k; p += 4) color[p + 3] = H[p];
            if (U.n) { const N = await get(U.n, S, S * 2), M = await get(U.m, S, S * 2); data = new Uint8Array(k); for (let p = 0; p < k; p += 4) { data[p] = N[p]; data[p + 1] = N[k + p]; data[p + 2] = M[p]; data[p + 3] = M[k + p]; } }
            return { color, data };
        }
        // a painted ground set (world/ground.js): colour × occlusion in RGB, roughness in A; and its normals
        case "set": {
            const { urls: U, S, NS } = job, a = await get(U.color, S, S), o = await get(U.orm, S, S), col = new Uint8Array(S * S * 4);
            for (let p = 0; p < col.length; p += 4) { const ao = 0.35 + 0.65 * o[p] / 255; col[p] = a[p] * ao; col[p + 1] = a[p + 1] * ao; col[p + 2] = a[p + 2] * ao; col[p + 3] = o[p + 1]; }
            return { col, nrm: U.normal ? new Uint8Array(await get(U.normal, NS, NS)) : null };
        }
        // a picture's mean colour in linear light, from 64 × 64 samples (world/airfield.js)
        case "mean": {
            const d = await get(job.url, 64, 64), m = [0, 0, 0], lin = v => { v /= 255; return v < 0.04045 ? v * 0.0773993808 : Math.pow(v * 0.9478672986 + 0.0521327014, 2.4); };
            for (let i = 0; i < d.length; i += 4) for (let c = 0; c < 3; c++) m[c] += lin(d[i + c]) / 4096;
            return { mean: m.map(v => Math.max(0.02, v)) };
        }
        // how each level of a cut-out picture's alpha is scaled (render/cutout.js)
        case "cover": { const b = await picture(job.url), scales = scalesOf(b, b.width, b.height, canvas); b.close(); return { scales }; }
        case "far": return farTrees(job, get);
        default: throw new Error("unknown work " + job.what);
    }
}

// ---------- a cut-out's cover at each level (render/cutout.js says why) ----------
// the alpha (0 to 255, a count of each value in h, n in all) above which `share` of the texels lie
function cutAt(h, n, share) { let a = 0, t = 255; while (t > 0 && a + h[t] < share * n) a += h[t--]; return Math.max(1, t); }
export const LEVELS = 8;
const MEASURE = 512;
export function scalesOf(img, W0, H0, canvas) {
    let W = Math.min(MEASURE, W0), H = Math.max(1, Math.round(H0 * W / W0)), px;
    try { const g = canvas(W, H).getContext("2d", { willReadFrequently: true }); g.imageSmoothingQuality = "high"; g.drawImage(img, 0, 0, W, H); px = g.getImageData(0, 0, W, H).data; } catch (e) { return null; }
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

// ---------- the far trees' pictures (world/flora.js impostorArray) ----------
// urls: a picture a plant; gains: what each is multiplied by in linear light (null: normals, copied as they are). data: them all, one after another;
// box: how much of its square card each fills, half its width and its top, as shares of it; crown, high: where the crown stands
// above: the pictures from above, one a plant (colours on the left half, normals on the right); the half `side` of two of
// them side by side makes a further layer, after the others. box then has, for each of them too, how far its crown
// reaches from its middle (a share of the square), and by how much its card must be widened there (1 or more): a narrow
// crown seen from above covers a third of what its tree does seen level (a spire), and the wood would go thin
async function farTrees({ urls, gains, W, H, levels, stems, above = [], side = 0 }, get) {
    const layers = urls.length + Math.ceil(above.length / 2), data = new Uint8Array(W * H * 4 * layers), crown = [], high = [], box = [], all = urls.map(u => get(u, W, H)); for (const p of all) p.catch(() => {});   // (the first that fails is told of below)
    const toLin = new Float32Array(256).map((_, v) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
    const toS = l => { l = Math.min(1, l); return Math.round(255 * (l <= 0.0031308 ? l * 12.92 : 1.055 * l ** (1 / 2.4) - 0.055)); };
    const level = [];   // (the share of its two squares each covers, seen level)
    for (let i = 0; i < urls.length; i++) {
        const px = await all[i], k = gains ? gains[i] : null;
        if (gains) for (let o = 0; o < px.length; o += 4) for (let c = 0; c < 3; c++) px[o + c] = toS(toLin[px[o + c]] * k[c]);
        data.set(px, i * W * H * 4);
        let half = 0, top = 0;
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (px[(y * W + x) * 4 + 3] > 8) { half = Math.max(half, Math.abs((x % H) + 0.5 - H / 2) + 0.5); top = Math.max(top, H - y); }
        box.push([half / H, top / H]);
        let solid = 0; for (let o = 3; o < px.length; o += 4) if (px[o] > 127) solid++;
        level.push(solid / (W * H));
        // (where the crown stands in the front and in the side view, from the card's middle, and half its width: a leaning palm's is all
        // to one side; and how high up it stands, and half its height, as shares of the card: a palm's is all at the top)
        const v = [0, 1].map(s => {
            let n = 0, a = 0, b = 0, c = 0, e = 0;
            for (let y = 0; y < H; y++) for (let x = 0; x < H; x++) if (px[(y * W + s * H + x) * 4 + 3] > 127) { const q = (x + 0.5) / H - 0.5, u = 1 - (y + 0.5) / H; n++; a += q; b += q * q; c += u; e += u * u; }
            const m = n ? a / n : 0, h = n ? c / n : 0.5; return [m, Math.max(0.03, 2 * Math.sqrt(Math.max(0, n ? b / n - m * m : 0))), h, Math.max(0.03, 2 * Math.sqrt(Math.max(0, n ? e / n - h * h : 0)))];
        });
        crown.push([v[0][0], v[1][0], v[0][1], v[1][1]]); high.push([v[0][2], v[1][2], v[0][3], v[1][3]]);
    }
    const tops = above.map(u => get(u, W, H)); for (const p of tops) p.catch(() => {});
    for (let i = 0; i < above.length; i++) {
        const px = await tops[i], k = gains ? gains[urls.length + i] : null, o0 = (urls.length + (i >> 1)) * W * H * 4 + (i & 1) * H * 4;
        let half = 0, solid = 0;
        for (let y = 0; y < H; y++) for (let x = 0; x < H; x++) {
            const from = (y * W + side * H + x) * 4, to = o0 + (y * W + x) * 4;
            for (let c = 0; c < 4; c++) data[to + c] = k && c < 3 ? toS(toLin[px[from + c]] * k[c]) : px[from + c];
            if (px[from + 3] > 127) solid++;
            if (px[from + 3] > 8) half = Math.max(half, Math.abs(x + 0.5 - H / 2) + 0.5, Math.abs(y + 0.5 - H / 2) + 0.5);
        }
        // (the width goes as the root of the area)
        box.push([half / H, Math.sqrt(Math.min(7, Math.max(1, 1.2 * level[i] * H * H / Math.max(1, solid))))]);
    }
    return { data, crown, high, box, mips: levels ? cutoutMips(data, W, H, layers, { srgb: !!gains, stems }).slice(1) : null };
}
// ---------- the far trees' pictures: their levels made here ----------
// data: RGBA bytes, `n` layers of W x H, each `views` square pictures side by side. A level's colour is the mean of what is there,
// not of the clear texels between (black: far trees went a third darker), in linear light where `srgb`; it is spread into the
// clear texels, for the filter; and its alpha is scaled for each picture to cover what the first level's covers.
// stems (a flag a picture): a thin trunk under a crown (a palm's) is kept a texel wide in every level. Averaged with the
// clear texels beside it it falls under the cut, and far palms were crowns hanging over the sand
const STEM = 0.15;   // a row of a picture of which less than this share is covered is a trunk's
const THREAD = 190;   // the alpha its texel is given: over the cut across some two thirds of a texel, a thin line that fattens a far palm little
export function cutoutMips(data, W, H, n, { views = 2, srgb = true, stems = null } = {}) {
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
        // (for stems: the share of each row of each view that is covered)
        let rows = null;
        if (stems && stems[i]) { rows = new Float32Array(H * views); for (let k = 0; k < p.length; k += 4) if (p[k + 3] >= 0.5) rows[Math.floor(k / 4 / W) * views + Math.floor((k / 4 % W) / (W / views))] += views / W; }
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
            if (rows && l) for (let y = 0; y < h; y++) for (let v = 0; v < views; v++) {
                let share = 0; for (let r = y << l; r < (y + 1) << l; r++) share += rows[r * views + v];
                share /= 1 << l;
                if (!(share > 0 && share < STEM)) continue;
                let best = -1, most = 0.02;
                for (let x = v * V; x < (v + 1) * V; x++) if (q[(y * w + x) * 4 + 3] > most) { most = q[(y * w + x) * 4 + 3]; best = x; }
                if (best >= 0) out[o + (y * w + best) * 4 + 3] = Math.max(out[o + (y * w + best) * 4 + 3], THREAD);
            }
        }
    }
    return mips;
}
