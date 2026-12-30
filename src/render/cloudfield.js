import * as THREE from "three";
import { uniform } from "./uniforms.js";
import { SUN } from "./graphics.js";
import { draw } from "./tier.js";

// (the clouds lean with the wind's shear: m of the map's x, z for each m above the layer's base, render/vclouds.js)
export const SHEAR = [0.15, 0.06];
// ---------- the cloud field: where the cumulus are, shared by every way of drawing them ----------
// The cumulus are placed as they always were (world/weather.js: thirty clouds from a seeded stream, drifting with the
// wind aloft, the dark ones riding the showers), each a cluster of puffs. This module turns that list into a cover
// map: a 256 × 256 picture of a 16 km square round the camera, each texel holding how much cloud stands over it
// (cover), how high its top is above its base, where its base is, and whether it is a dark shower cloud. Everything
// that needs the clouds reads it: the volumetric clouds (render/vclouds.js) raymarch it, the clouds' shadows on the
// ground and sea (render/sky.js cloudShade) look it up along the ray to the sun, and the haze inside a cloud
// (world/weather.js inCloud) asks fieldAt(). The puff clusters drawn where the raymarch isn't (Low)
// are the same clouds, so every tier sees the same sky. Visual only (never the world's shape), so ordinary Math.
//
// Also here, as they are shared: the light the clouds are lit with (set by world/daytime.js), and the 3D noise the
// volumetric clouds are carved from.
export const CL = { uTop: uniform(new THREE.Color(1, 1, 1)), uSunC: uniform(new THREE.Color(1, 1, 1)), uAmbC: uniform(new THREE.Color(0.62, 0.7, 0.82)), uL: uniform(SUN), uDark: uniform(1), uWarm: uniform(0), uNew: uniform(1), uBank: uniform(1) };

const WIDE = draw().clouds, N = WIDE ? 512 : 256;
// size: the square's side (m); at: its middle when it was drawn; shift: how far the clouds have drifted since (moved: since the next one was begun);
// base, top: the layer's lowest base and highest top (m), for the raymarch's slab; every: frames between redraws
export const CF = { N, tall: 0.18, towers: 2, isles: () => [], size: WIDE ? 32000 : 16000, at: new THREE.Vector2(1e9, 1e9), shift: new THREE.Vector2(), moved: new THREE.Vector2(), base: 650, top: 1200, mid: 800, frames: 0, every: WIDE ? 60 : 20, fill: 0, air: [0, 0], ground: null, dirty: true,
    cov: new Float32Array(N * N), hgt: new Float32Array(N * N), lift: new Float32Array(N * N), dark: new Float32Array(N * N) };
const data = new Uint8Array(N * N * 4);
export const cloudMap = new THREE.DataTexture(data, N, N);
cloudMap.magFilter = cloudMap.minFilter = THREE.LinearFilter; cloudMap.wrapS = cloudMap.wrapT = THREE.ClampToEdgeWrapping; cloudMap.generateMipmaps = false;
// the map's channels: R cover (0 to 1), G the top above the base (/ TOPS m), B the base above the layer's (/ LIFT m),
// A darkness (the shower clouds)
export const TOPS = 3000, LIFT = 4000;
// (each puff's footprint, and the spacing between them, a little larger than the puff clusters draw it: the volume's
// edges are eroded by the noise, where a puff's are a soft disc)
const SPREAD = 1.3;
// (and taller: a cumulus is about as tall as it is wide; the puff clusters, seen from the side, read so at less)
const RISE = 1.8;
// uAt: the map's middle now (drifted); uBase: the layer's base; uMid: where the clouds' shadows are cast from;
// uWind: how far the air aloft has carried the clouds' fine shape (m, wrapped), for the noise
export const cfU = { uAt: uniform(new THREE.Vector2()), uSize: uniform(CF.size), uBase: uniform(650), uTop: uniform(1200), uMid: uniform(800), uWind: uniform(new THREE.Vector3()) };

// The sky between the thirty clouds, and out to the horizon: cumulus of several kinds, from a hash of their place in the
// air, so they drift with the rest and are the same when they come back into view. They are only drawn (and cast
// shadows): the rising air is under the thirty. CF.fill: how many there are (0 to 1). Most are small and flat, some
// middling, and a share of them (CF.tall, the weather's, more over land) stand tall with heaped heads. Round one, at a
// few km, stand great towers (CF.towers); and over each big island its own group of tall cumulus, which turns slowly
// about it instead of blowing away
// With the sun low the new kinds make way for the small flat ones the sky had before them (their evening light is not
// right yet): CF.fresh, from 1 at 34 degrees of sun to 0 at 24, thins the one set out of the map as it brings in the other
const freshness = () => { if (window.__fresh !== undefined) return window.__fresh; const t = Math.min(1, Math.max(0, (SUN.y - 0.407) / (0.559 - 0.407))); return t * t * (3 - 2 * t); };
// those: cell by cell as before, from the same numbers
function oldCell(i, j) {
    const r = rngF(cellSeed(i, j, 0x5eed)), thick = 0.5 + 0.5 * Math.sin(i * 0.9 + 1.3 * Math.sin(j * 0.6)) * Math.cos(j * 0.7 + i * 0.25), cell = [];
    for (let k = 0; k < 3; k++) {
        const big = r() ** 3, W = 130 + 620 * big, puffs = [], m = 4 + Math.floor(5 * r() + 9 * big), turn = r() * 6.283, at = [r() * CELL, r() * CELL], want = r() / (0.25 + 1.15 * thick), low = (r() - 0.5) * 90;
        for (let q = 0; q < m; q++) {
            const a = (r() - 0.5) * W, b = (r() - 0.5) * W * 0.55, edge = Math.max(0, 1 - Math.hypot(a, b * 1.6) / W * 1.7), s = (50 + W * 0.3 * (0.5 + r())) * (0.5 + 0.7 * edge);
            puffs.push([a * Math.cos(turn) - b * Math.sin(turn), s * 0.2 + r() * W * 0.36 * edge, a * Math.sin(turn) + b * Math.cos(turn), s]);
        }
        cell.push({ at, want, low, c: cloud(puffs) });
    }
    return cell;
}
const CELL = 1900, SMALL = new Map(), BIG = 11000, TOWERS = new Map();
const cellSeed = (i, j, k) => Math.imul(i, 73856093) ^ Math.imul(j, 19349663) ^ k;
// a tall cumulus `W` m wide and `H` m tall (as the cover map will make it), its foot at the cloud's height: a broad low
// body, and standing out of it one great head and a few lesser ones of different heights. Its puffs are marked round: the
// map gives them a solid core and a domed top (the march's noise does the cauliflower); thin-rimmed puffs piled up came
// out as cones of cotton with dots trailing round them
function heap(r, W, H, heads = 3) {
    const puffs = [], turn = r() * 6.283;
    const put = (a, d, h, wide) => { const s = wide * 2 / SPREAD; puffs.push([Math.cos(a) * d, Math.max(0, h / (WIDE ? 1.5 : RISE) - s * 0.42), Math.sin(a) * d * 0.8, s, 1]); };
    put(turn, W * 0.06, H, W * 0.27);
    for (let q = 0; q < heads; q++) put(turn + 1 + q * 5.2 / heads + r() * 0.6, W * (0.2 + 0.14 * r()), H * (0.42 + 0.38 * r()), W * (0.19 + 0.07 * r()));
    for (let q = 0; q < 6; q++) put(turn + q * 1.047 + r() * 0.5, W * (0.28 + 0.16 * r()), H * (0.2 + 0.14 * r()), W * (0.17 + 0.08 * r()));
    return puffs;
}
const cloud = puffs => ({ x: 0, y: 0, z: 0, sy: 1, k: 1, dark: 0, puffs });
function smallClouds(list, cx, cz, half) {
    const out = [], base = list.reduce((s, c) => s + c.y, 0) / list.length, [ax, az] = CF.air;
    const i0 = Math.floor((cx - ax - half) / CELL), i1 = Math.ceil((cx - ax + half) / CELL), j0 = Math.floor((cz - az - half) / CELL), j1 = Math.ceil((cz - az + half) / CELL);
    if (SMALL.size > 4000) SMALL.clear();
    // (clear of the hills, as the others are)
    // (wide ones look at the ground under their whole foot, `w` m each way: its crest, not only its middle)
    // (asked of the ground again only when the cloud has drifted 150 m on: the hundreds of them, five places each, took
    // milliseconds of the frame the map was begun in)
    const rise = (c, w = 0) => {
        if (!CF.ground) return;
        if (!(Math.abs(c.x - c.gx) < 150 && Math.abs(c.z - c.gz) < 150)) {
            let g = CF.ground(c.x, c.z);
            if (w) g = Math.max(g, CF.ground(c.x + w, c.z), CF.ground(c.x - w, c.z), CF.ground(c.x, c.z + w), CF.ground(c.x, c.z - w));
            c.g = g; c.gx = c.x; c.gz = c.z;
        }
        if (c.g > 60) c.y = Math.max(c.y, c.g + 450);
    };
    const fresh = CF.fresh = freshness();
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const key = i * 100003 + j;
        let cell = SMALL.get(key);
        if (!cell) {
            const r = rngF(cellSeed(i, j, 0x5eed)), n = 3;
            cell = [];
            // (they come in streets and gatherings, with clear air between)
            const thick = 0.5 + 0.5 * Math.sin(i * 0.9 + 1.3 * Math.sin(j * 0.6)) * Math.cos(j * 0.7 + i * 0.25);
            for (let k = 0; k < n; k++) {
                const big = r() ** 2.6, W = 100 + 760 * big, puffs = [], m = 3 + Math.floor(5 * r() + 9 * big), turn = r() * 6.283, at = [r() * CELL, r() * CELL], want = r() / (0.25 + 1.15 * thick), low = (r() - 0.5) * 90, roll = r();
                for (let q = 0; q < m; q++) {
                    const a = (r() - 0.5) * W, b = (r() - 0.5) * W * 0.55, edge = Math.max(0, 1 - Math.hypot(a, b * 1.6) / W * 1.7), s = (50 + W * 0.3 * (0.5 + r())) * (0.5 + 0.7 * edge);
                    puffs.push([a * Math.cos(turn) - b * Math.sin(turn), s * 0.2 + r() * W * (0.18 + 0.4 * big) * edge, a * Math.sin(turn) + b * Math.cos(turn), s]);
                }
                const tw = 800 + 550 * r(), th = tw * (0.9 + 0.7 * r());
                cell.push({ at, want, low, roll, c: cloud(puffs), tall: cloud(heap(r, tw, Math.min(th, 1900), 2 + Math.floor(3 * r()))) });
            }
            SMALL.set(key, cell);
        }
        if (fresh < 1) {
            for (const q of cell.old ||= oldCell(i, j)) {
                if (q.want > CF.fill) continue;
                const c = q.c; c.x = i * CELL + q.at[0] + ax; c.z = j * CELL + q.at[1] + az; c.y = base + q.low; c.w = 1 - fresh;
                rise(c);
                out.push(c);
            }
        }
        if (fresh <= 0) continue;
        for (const q of cell) {
            if (q.want > CF.fill * 1.5) continue;
            const x = i * CELL + q.at[0] + ax, z = j * CELL + q.at[1] + az;
            // (land or sea is settled when the cloud is first met: asked again as it drifts over a shore, it changed its
            // kind, or came and went, in view)
            const land = q.land ??= CF.ground && CF.ground(x, z) > 120 ? 1 : 0;
            if (q.want > CF.fill * (1 + 0.5 * land)) continue;
            const c = q.roll < CF.tall * (1 + 1.6 * land) ? q.tall : q.c;
            c.x = x; c.z = z; c.y = base + q.low; c.w = fresh;
            rise(c, c === q.tall ? 400 : 0);
            out.push(c);
        }
    }
    // the great towers: one to a square of BIG m at the most; none within 3 km of an island's shore, which they would hide
    const isles = CF.isles();
    const ti0 = Math.floor((cx - ax - half) / BIG), ti1 = Math.floor((cx - ax + half) / BIG), tj0 = Math.floor((cz - az - half) / BIG), tj1 = Math.floor((cz - az + half) / BIG);
    for (let j = tj0; j <= tj1; j++) for (let i = ti0; i <= ti1; i++) {
        const key = i * 100003 + j;
        let t = TOWERS.get(key);
        if (!t) {
            const r = rngF(cellSeed(i, j, 0x70e2)), at = [(0.15 + 0.7 * r()) * BIG, (0.15 + 0.7 * r()) * BIG], want = r(), W = 2600 + 1100 * r();
            TOWERS.set(key, t = { at, want, c: cloud(heap(r, W, 2600 + 300 * r(), 5)) });
        }
        // (towers: how many stand in the 32 km square round one; a square of BIG m is an eighth of it)
        if (t.want > CF.towers / 8) continue;
        const c = t.c; c.x = i * BIG + t.at[0] + ax; c.z = j * BIG + t.at[1] + az; c.y = base;
        // (near an island it sinks away, gently: gone at once it popped)
        const near = Math.min(1, ...isles.map(q => (Math.hypot(c.x - q.X, c.z - q.Z) - q.R - 3000) / 2500));
        if (near <= 0.05) continue;
        c.sy = near; c.k = 0.4 + 0.6 * near; c.w = fresh;
        if (fresh <= 0) continue;
        out.push(c);
    }
    // the islands' own: over a mountain island tall heaps, over a low one (which would hardly be told from the sea,
    // src/data/isleview.js bank) a broad gathering of middling ones; they go round it, slowly, as the wind carries them on
    const turned = Math.hypot(ax, az) / 9000;
    for (const q of isles) {
        if (Math.abs(q.X - cx) > half + q.R || Math.abs(q.Z - cz) > half + q.R) continue;
        if (!q.own) {
            const r = rngF(Math.imul(q.n, 2654435761) ^ 0x151e), n = q.low ? 8 : 5;
            q.own = Array.from({ length: n }, (_, k) => {
                const a = (k + 0.3 + 0.4 * r()) / n * 6.283, d = (q.low ? 0.1 + 0.7 * r() : 0.2 + 0.45 * r()) * q.R, tw = q.low ? 900 + 500 * r() : 900 + 600 * r();
                return { a, d, c: cloud(heap(r, tw, q.low ? 550 + 300 * r() : 900 + 900 * r(), q.low ? 2 : 4)) };
            });
        }
        for (const o of q.own) {
            const c = o.c, a = o.a + turned; c.x = q.X + Math.sin(a) * o.d; c.z = q.Z + Math.cos(a) * o.d; c.y = base + (q.low ? 120 : 400); c.w = fresh;
            if (fresh <= 0) continue;
            rise(c, 450);
            out.push(c);
        }
    }
    return out;
}

// draws the map from the clouds: list of { x, y, z, sy (vertical stretch), k (how far each puff spreads), dark, puffs: [[x, y, z, size], …] }
// round (cx, cz). In slices (a generator): it takes 5 to 8 ms, a dropped frame each time it was drawn at once in flight; so
// it is worked out beside the one in use, over a few frames, and takes its place when it is done
const SLICE = 45000;   // the map's texels looked at before it stops for the frame (about 0.5 ms)
let back = { cov: new Float32Array(N * N), hgt: new Float32Array(N * N), lift: new Float32Array(N * N), dark: new Float32Array(N * N) }, job = null;
function* drawing(list, cx, cz) {
    const { cov, hgt, lift, dark } = back, t = CF.size / N, half = CF.size / 2;
    // (the clouds as they are now: they drift on while it is drawn)
    const at = [Math.round(cx / 250) * 250, Math.round(cz / 250) * 250], all = list.map(c => ({ ...c }));
    CF.moved.set(0, 0);
    cov.fill(0); hgt.fill(0); lift.fill(0); dark.fill(0);
    if (CF.fill > 0 && list.length) { for (const c of smallClouds(list, cx, cz, half)) all.push({ ...c }); yield; }
    let lo = Infinity, hi = -Infinity, work = 0;
    for (const c of all) lo = Math.min(lo, c.y);
    if (!Number.isFinite(lo)) lo = 650;
    const x0 = at[0] - half, z0 = at[1] - half;
    for (const c of all) {
        const w = c.w ?? 1;
        if (w < 0.02) continue;
        for (const [px, py, pz, s, round] of c.puffs) {
            const wx = c.x + px * c.k * SPREAD, wz = c.z + pz * c.k * SPREAD, r = s * 0.5 * c.k * SPREAD, top = (py + s * 0.42) * c.sy * (WIDE ? 1.5 : RISE) * (0.3 + 0.7 * w), r2 = r * r;
            // (the base is noted a little beyond the puff too: the map is read smoothly, and beside a lifted cloud a bare
            // cell's base of nothing drew the rim down in threads to the lowest cloud's height)
            const far = r + 2 * t, i0 = Math.max(0, Math.floor((wx - far - x0) / t)), i1 = Math.min(N - 1, Math.ceil((wx + far - x0) / t));
            const j0 = Math.max(0, Math.floor((wz - far - z0) / t)), j1 = Math.min(N - 1, Math.ceil((wz + far - z0) / t)), f2 = far * far / r2;
            for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
                const dx = x0 + (i + 0.5) * t - wx, dz = z0 + (j + 0.5) * t - wz, d2 = (dx * dx + dz * dz) / r2;
                if (d2 >= 1) { if (d2 < f2 && !hgt[j * N + i]) lift[j * N + i] = c.y - lo; continue; }
                const f = 1 - d2, k = j * N + i, g = round ? Math.min(1, f * 2.2) : f, v = g * g * (3 - 2 * g);
                // puffs add up (two overlapping are more cloud than one), their tops domed
                cov[k] = 1 - (1 - cov[k]) * (1 - v * 0.85 * w);
                const h = top * (WIDE && !round ? Math.pow(f, 0.75) : Math.sqrt(f));
                if (h > hgt[k]) { hgt[k] = h; lift[k] = c.y - lo; }
                if (c.y + h > hi) hi = c.y + h;
                if (c.dark > dark[k]) dark[k] = c.dark * Math.min(1, v * 3);
            }
            work += 40 + Math.max(0, i1 - i0 + 1) * Math.max(0, j1 - j0 + 1);
            if (work > SLICE) { work = 0; yield; }
        }
    }
    // (into the picture's bytes: they are sent only when it is all there)
    for (let k = 0, q = 0; k < N * N; k++, q += 4) {
        // (the cloud thins away at the map's border: a ray that leaves the map reads its outermost texel, and a cloud
        // cut there was drawn on outwards as a flat upright sheet)
        const i = k % N, j = k / N | 0, rim = Math.min(1, Math.min(i, N - 1 - i, j, N - 1 - j) / (N * 0.05));
        data[q] = Math.round(Math.min(1, cov[k]) * rim * 255); data[q + 1] = Math.round(Math.min(1, hgt[k] / TOPS) * 255);
        data[q + 2] = Math.round(Math.min(1, lift[k] / LIFT) * 255); data[q + 3] = Math.round(dark[k] * 255);
        if ((k & 65535) === 65535) yield;
    }
    cloudMap.needsUpdate = true;
    // (a low island's lens of cloud comes back as its own gathering goes; where there are no volumetric clouds it stays)
    CL.uNew.value = freshness(); CL.uBank.value = CF.vol ? 1 - CL.uNew.value : 1;
    const was = { cov: CF.cov, hgt: CF.hgt, lift: CF.lift, dark: CF.dark };
    Object.assign(CF, back); back = was;
    CF.at.set(at[0], at[1]); CF.shift.copy(CF.moved);
    CF.base = lo; CF.top = all.length ? Math.max(hi, lo + 100) : lo + 100; CF.mid = lo + Math.min(250, (CF.top - lo) * 0.3);
    cfU.uBase.value = CF.base; cfU.uTop.value = CF.top; cfU.uMid.value = CF.mid;
    cfU.uAt.value.copy(CF.at).add(CF.shift);
}
// all of it now
export function drawCloudField(list, cx, cz) {
    job = null;
    for (const _ of drawing(list, cx, cz));
    CF.dirty = false; CF.frames = 0;
}
// each frame: the clouds drift (dx, dz m) and the fine shape with them; the map is drawn again every few frames, or
// at once when asked (the weather or the frame changed)
export function cloudFieldFrame(list, cx, cz, dx, dz, dt) {
    CF.shift.x += dx; CF.shift.y += dz; CF.moved.x += dx; CF.moved.y += dz; CF.air[0] += dx; CF.air[1] += dz; CF.frames++;
    const W = cfU.uWind.value, P = 3200;
    W.x = (W.x + dx) % P; W.z = (W.z + dz) % P; W.y = (W.y - dt * 0.6) % P;   // (and slowly churning up)
    if (CF.dirty || Math.abs(cx - CF.at.x - CF.shift.x) > 2500 || Math.abs(cz - CF.at.y - CF.shift.y) > 2500) drawCloudField(list, cx, cz);
    else if (job || CF.frames >= CF.every) {
        if (!job) { job = drawing(list, cx, cz); CF.frames = 0; }
        if (job.next().done) job = null;
    }
    cfU.uAt.value.set(CF.at.x + CF.shift.x, CF.at.y + CF.shift.y);
}
// the map at (x, z), bilinear: { cov, top (m above the base), base (m) }
const _f = { cov: 0, top: 0, base: 0 };
export function fieldAt(x, z, out = _f) {
    const t = CF.size / N, u = (x - CF.at.x - CF.shift.x + CF.size / 2) / t - 0.5, v = (z - CF.at.y - CF.shift.y + CF.size / 2) / t - 0.5;
    const i = Math.floor(u), j = Math.floor(v), fu = u - i, fv = v - j;
    out.cov = 0; out.top = 0; out.base = CF.base;
    if (i < 0 || j < 0 || i >= N - 1 || j >= N - 1) return out;
    const k = j * N + i, b = (a, s) => (a[k] * (1 - fu) + a[k + 1] * fu) * (1 - fv) + (a[k + N] * (1 - fu) + a[k + N + 1] * fu) * fv;
    out.cov = Math.min(1, b(CF.cov)); out.top = b(CF.hgt); out.base = CF.base + b(CF.lift);
    return out;
}

// ---------- the 3D noise the clouds are carved from ----------
// Tileable, 64³, four channels (Schneider's "Perlin-Worley" scheme, as in Horizon Zero Dawn's clouds): R the
// billowing shape (Perlin noise eroded by Worley cells: round heaps, not blobs), G, B and A Worley noise at three
// finer scales (sampled smaller, render/vclouds.js VC.detail) (the cauliflower edges). Made on the CPU once, when the volumetric clouds are first wanted (about a
// fifth of a second here).
export const NOISE = { size: 64, tex: null, ms: 0 };
// feature points, one in each of P³ cells, padded with a cell of wrapped neighbours all round (so no modulo per lookup)
function worleyPoints(P, seed) {
    const r = rngF(seed), p = new Float32Array(P * P * P * 3), Q = P + 2, o = new Float32Array(Q * Q * Q * 3);
    for (let i = 0; i < p.length; i++) p[i] = r();
    for (let z = 0; z < Q; z++) for (let y = 0; y < Q; y++) for (let x = 0; x < Q; x++) {
        const k = (((z + P - 1) % P * P + (y + P - 1) % P) * P + (x + P - 1) % P) * 3, q = ((z * Q + y) * Q + x) * 3;
        o[q] = p[k] + x - 1; o[q + 1] = p[k + 1] + y - 1; o[q + 2] = p[k + 2] + z - 1;
    }
    return { o, P, Q };
}
function rngF(seed) { let s = seed >>> 0; return () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
// 1 − the distance to the nearest feature point (in cells, capped at 1), at (x, y, z) in [0, 1)³
function worley({ o, P, Q }, x, y, z) {
    const fx = x * P, fy = y * P, fz = z * P, ix = Math.floor(fx), iy = Math.floor(fy), iz = Math.floor(fz);
    let best = 9;
    for (let c = 0; c < 3; c++) for (let b = 0; b < 3; b++) {
        let q = (((iz + c) * Q + iy + b) * Q + ix) * 3;
        for (let a = 0; a < 3; a++, q += 3) {
            const dx = o[q] - fx, dy = o[q + 1] - fy, dz = o[q + 2] - fz, d = dx * dx + dy * dy + dz * dz;
            if (d < best) best = d;
        }
    }
    return 1 - Math.min(1, Math.sqrt(best));
}
// tileable gradient noise, P cells a side, in about [−1, 1]
function perlin(g, P, x, y, z) {
    const fx = x * P, fy = y * P, fz = z * P, ix = Math.floor(fx), iy = Math.floor(fy), iz = Math.floor(fz), tx = fx - ix, ty = fy - iy, tz = fz - iz;
    const s = t => t * t * t * (t * (t * 6 - 15) + 10), u = s(tx), v = s(ty), w = s(tz);
    const dot = (a, b, c) => { const k = ((((iz + c) % P) * P + ((iy + b) % P)) * P + ((ix + a) % P)) * 3; return g[k] * (tx - a) + g[k + 1] * (ty - b) + g[k + 2] * (tz - c); };
    const l = (a, b, t) => a + (b - a) * t;
    return l(l(l(dot(0, 0, 0), dot(1, 0, 0), u), l(dot(0, 1, 0), dot(1, 1, 0), u), v), l(l(dot(0, 0, 1), dot(1, 0, 1), u), l(dot(0, 1, 1), dot(1, 1, 1), u), v), w);
}
function gradients(P, seed) {
    const r = rngF(seed), g = new Float32Array(P * P * P * 3);
    for (let i = 0; i < g.length; i += 3) { const z = r() * 2 - 1, a = r() * Math.PI * 2, s = Math.sqrt(1 - z * z); g[i] = Math.cos(a) * s; g[i + 1] = Math.sin(a) * s; g[i + 2] = z; }
    return g;
}
export function cloudNoise() {
    if (NOISE.tex) return NOISE.tex;
    const t0 = performance.now(), S = NOISE.size, d = new Uint8Array(S * S * S * 4);
    // (no feature smaller than four texels: the texture is filtered linearly, and a cell only two texels across shows
    // its facets once the cloud's edge is cut from it sharply, the clouds looking built of little blocks)
    const W4 = worleyPoints(4, 11), W8 = worleyPoints(8, 12), W16 = worleyPoints(16, 13);
    const G4 = gradients(4, 21), G8 = gradients(8, 22);
    const clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v;
    for (let z = 0, q = 0; z < S; z++) for (let y = 0; y < S; y++) for (let x = 0; x < S; x++, q += 4) {
        const X = (x + 0.5) / S, Y = (y + 0.5) / S, Z = (z + 0.5) / S;
        const w4 = worley(W4, X, Y, Z), w8 = worley(W8, X, Y, Z), w16 = worley(W16, X, Y, Z);
        const p = clamp01((perlin(G4, 4, X, Y, Z) * 0.68 + perlin(G8, 8, X, Y, Z) * 0.32) * 0.75 + 0.5);
        const wf = w4 * 0.7 + w8 * 0.3;
        // Perlin–Worley: the Perlin noise remapped from the Worley's floor to 1
        const pw = clamp01((p - (wf - 1)) / (1 - (wf - 1)) - 0.5) * 2;
        d[q] = Math.round(clamp01(pw * 0.55 + wf * 0.45) * 255);
        d[q + 1] = Math.round(clamp01(w4 * 0.625 + w8 * 0.25 + w16 * 0.125) * 255);
        d[q + 2] = Math.round(clamp01(w8 * 0.625 + w16 * 0.375) * 255);
        d[q + 3] = Math.round(clamp01(w16) * 255);
    }
    const tex = new THREE.Data3DTexture(d, S, S, S);
    tex.format = THREE.RGBAFormat; tex.type = THREE.UnsignedByteType;
    tex.magFilter = tex.minFilter = THREE.LinearFilter; tex.wrapS = tex.wrapT = tex.wrapR = THREE.RepeatWrapping; tex.generateMipmaps = false; tex.unpackAlignment = 1;
    tex.needsUpdate = true;
    NOISE.tex = tex; NOISE.ms = performance.now() - t0;
    return tex;
}
