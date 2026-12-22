// ---------- the developer's world map: ?geo ----------
// A developer tool, not player UI: opened with ?geo in the URL (?geo=region, ?geo=rivers) or window.__sky.geoMap().
// Draws the generated planet (world/geo.js, world/climate.js, world/drainage.js) on a 2D canvas over the game: shaded
// relief in natural colours, coastlines, rivers and lakes; temperature, rain and the biomes (world/biome.js) as
// layers; three views: the whole planet (equirectangular, the coarse rivers), the region round the home archipelago
// (azimuthal equidistant, thousands of km, the fine rivers), and a river system close up. The work runs in a pool of
// module workers (world/geoworker.js); this module only draws.
import { RADIUS, homeFrame, latLon, tileToUnit, unitToTile, decodeTile } from "../world/planet.js";
import { grid } from "../world/grid.js";
import { project } from "../world/geoworker.js";
import { CLIMATE, DRAINAGE } from "../data/geo.js";
import { FAMILIES } from "../data/biomes.js";
import { evaporation, latOf, windAt } from "../world/climate.js";
import { island } from "../world/islands.js";
import { devMode } from "../progress.js";
import { teleportAir } from "../game.js";
import { groundOver } from "../devmode.js";

const RKM = RADIUS / 1000, FL = DRAINAGE.fine, CL = DRAINAGE.coarse;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const mixc = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const yieldNow = () => new Promise(ok => setTimeout(ok, 0));

// ---------- the worker pool ----------
let pool = null;
function workers() {
    if (pool) return pool;
    const n = Math.max(2, Math.min(8, (navigator.hardwareConcurrency || 4) - 1)), list = [], pending = new Map();
    let id = 0;
    for (let k = 0; k < n; k++) {
        const w = new Worker(new URL("../world/geoworker.js", import.meta.url), { type: "module" });
        w.busy = 0;
        w.onmessage = e => { const p = pending.get(e.data.id); if (!p) return; pending.delete(e.data.id); w.busy--; e.data.error ? p.no(new Error(e.data.error)) : p.ok(e.data); };
        w.onerror = e => { for (const [k2, p] of pending) if (p.w === w) { pending.delete(k2); p.no(new Error(e.message || "worker failed")); } };
        list.push(w);
    }
    const run = (msg, w) => new Promise((ok, no) => {
        w = w || list.reduce((a, b) => a.busy <= b.busy ? a : b);
        w.busy++; const i = ++id; pending.set(i, { ok, no, w }); w.postMessage({ ...msg, id: i });
    });
    pool = { list, run, n };
    return pool;
}

// ---------- shared data, fetched once ----------
let BASINS = null, CLIM = null;
const basinsData = () => BASINS || (BASINS = workers().run({ job: "basins" }));
const climateData = () => CLIM || (CLIM = workers().run({ job: "climate" }));
const DRAIN = new Map();
const drainage = tile => { const k = `${tile.face}/${tile.x}/${tile.y}`; if (!DRAIN.has(k)) DRAIN.set(k, workers().run({ job: "drainage", tile })); return DRAIN.get(k); };

// ---------- views ----------
const HOME = homeFrame.anchor;
function discFrame(c) {
    const l = Math.hypot(c[0], c[1], c[2]), C = [c[0] / l, c[1] / l, c[2] / l];
    let e = [C[2], 0, -C[0]]; const el = Math.hypot(e[0], e[2]) || 1; e = [e[0] / el, 0, e[2] / el];
    const nN = [C[1] * e[2] - C[2] * e[1], C[2] * e[0] - C[0] * e[2], C[0] * e[1] - C[1] * e[0]];
    return { centre: C, east: e, north: nN };
}
// screen position (in the image's pixels) of a unit vector, or null if it is off the view's side of the planet
function toScreen(P, p, W, H) {
    if (P.kind === "planet") {
        const lat = Math.asin(clamp(p[1], -1, 1)), lon = Math.atan2(-p[2], p[0]);
        return [(lon / (2 * Math.PI) + 0.5) * W, (0.5 - lat / Math.PI) * H];
    }
    const d = p[0] * P.centre[0] + p[1] * P.centre[1] + p[2] * P.centre[2];
    if (d < -0.2) return null;
    const rho = Math.acos(clamp(d, -1, 1)), x = p[0] * P.east[0] + p[1] * P.east[1] + p[2] * P.east[2], y = p[0] * P.north[0] + p[1] * P.north[1] + p[2] * P.north[2], l = Math.hypot(x, y) || 1;
    const k = rho * RKM / (P.span / W);
    return [W / 2 + x / l * k, H / 2 - y / l * k];
}
// the largest river system within reach of home: its basin's middle and a span that holds it
async function riverView() {
    const B = await basinsData(), g = grid(CL), { N, centres: C } = g;
    const mouth = new Float64Array(N);
    for (let i = 0; i < N; i++) { const d = B.down[i]; if (d >= 0 && !B.outlet[i] && B.outlet[d]) mouth[d] += B.flow[i]; }
    const reach = Math.cos(2600 / RKM);
    let best = -1;
    for (let i = 0; i < N; i++) if (mouth[i] > 0 && C[i * 3] * HOME[0] + C[i * 3 + 1] * HOME[1] + C[i * 3 + 2] * HOME[2] > reach && (best < 0 || mouth[i] > mouth[best])) best = i;
    // the basin: every cell whose water ends there
    const term = new Int32Array(N).fill(-1), stack = [];
    for (let i = 0; i < N; i++) {
        let j = i; stack.length = 0;
        while (term[j] < 0 && !B.outlet[j] && B.down[j] >= 0) { stack.push(j); j = B.down[j]; }
        const t = term[j] >= 0 ? term[j] : j;
        for (const s of stack) term[s] = t;
        term[j] = t;
    }
    let sx = 0, sy = 0, sz = 0, c = 0;
    for (let i = 0; i < N; i++) if (term[i] === best && !B.outlet[i]) { sx += C[i * 3]; sy += C[i * 3 + 1]; sz += C[i * 3 + 2]; c++; }
    const mid = c ? [sx / c, sy / c, sz / c] : [C[best * 3], C[best * 3 + 1], C[best * 3 + 2]], ml = Math.hypot(...mid), M = mid.map(v => v / ml);
    let far = 0;
    for (let i = 0; i < N; i++) if (term[i] === best && !B.outlet[i]) far = Math.max(far, Math.acos(clamp(C[i * 3] * M[0] + C[i * 3 + 1] * M[1] + C[i * 3 + 2] * M[2], -1, 1)) * RKM);
    return { centre: M, span: clamp(far * 2.5, 700, 2000), flow: mouth[best], cells: c };
}

// ---------- colours ----------
const SEA = [[0, [118, 186, 200]], [-120, [80, 156, 192]], [-400, [52, 116, 170]], [-2000, [30, 76, 136]], [-4500, [19, 47, 98]], [-7000, [11, 28, 66]], [-11000, [6, 15, 40]]];
function seaColour(h) { for (let k = 1; k < SEA.length; k++) if (h >= SEA[k][0]) return mixc(SEA[k - 1][1], SEA[k][1], (SEA[k - 1][0] - h) / (SEA[k - 1][0] - SEA[k][0])); return SEA[SEA.length - 1][1]; }
const NAT = { desert: [214, 190, 140], steppe: [186, 172, 118], grass: [138, 152, 88], forest: [64, 108, 58], rain: [38, 92, 46], boreal: [70, 98, 78], tundra: [148, 150, 130], ice: [242, 245, 249], rock: [128, 116, 104], snow: [250, 251, 253] };
// the land in natural colours, from the climate there
function landColour(h, T, AI) {
    let c = mixc(NAT.desert, NAT.steppe, sm(0.07, 0.2, AI));
    c = mixc(c, NAT.grass, sm(0.2, 0.45, AI));
    c = mixc(c, mixc(NAT.forest, NAT.rain, sm(18, 23, T)), sm(0.5, 1.1, AI) * 0.95);
    c = mixc(c, NAT.boreal, sm(8, 0, T) * sm(0.4, 0.8, AI));
    c = mixc(c, NAT.tundra, sm(1, -5, T));
    c = mixc(c, NAT.rock, sm(1900, 3600, h) * 0.75);
    c = mixc(c, NAT.ice, sm(-7, -12, T));
    return mixc(c, NAT.snow, sm(-4, -9, T) * sm(1500, 2500, h));
}
const TEMP = [[-30, [70, 30, 110]], [-15, [60, 70, 170]], [-3, [80, 150, 210]], [5, [110, 195, 170]], [12, [150, 205, 100]], [19, [230, 215, 80]], [25, [240, 150, 50]], [31, [205, 60, 40]], [40, [130, 20, 30]]];
const RAIN = [[60, [140, 80, 40]], [150, [200, 150, 80]], [300, [228, 205, 120]], [600, [170, 200, 100]], [1000, [80, 170, 100]], [1600, [40, 150, 150]], [2500, [40, 100, 190]], [4000, [40, 50, 150]]];
function ramp(R, v) { if (v <= R[0][0]) return R[0][1]; for (let k = 1; k < R.length; k++) if (v <= R[k][0]) return mixc(R[k - 1][1], R[k][1], (v - R[k - 1][0]) / (R[k][0] - R[k - 1][0])); return R[R.length - 1][1]; }
// the biome layer: the four families' colours blended by their weights (world/biome.js), with tundra and snow over them
const BIOME_C = { ocean: [36, 66, 112], tropical: [36, 122, 62], temperate: [128, 172, 88], boreal: [58, 98, 92], arid: [222, 194, 124], tundra: [150, 140, 112], snow: [240, 244, 248] };
const BIOME_NAMES = { tropical: "tropical", temperate: "temperate", boreal: "boreal", arid: "arid", tundra: "tundra / alpine", snow: "snow and ice", ocean: "ocean" };
const BIOME_KEYS = [...FAMILIES, "tundra", "snow"];
function biomeColour(b, k) {
    const c = [0, 0, 0];
    for (let f = 0; f < 4; f++) { const w = b[k * 6 + f] / 255, F = BIOME_C[FAMILIES[f]]; c[0] += F[0] * w; c[1] += F[1] * w; c[2] += F[2] * w; }
    return mixc(mixc(c, BIOME_C.tundra, b[k * 6 + 4] / 255 * 0.9), BIOME_C.snow, b[k * 6 + 5] / 255);
}

// ---------- the overlay ----------
let el = null, canvas = null, ctx = null, bar = null, status = null, state = { view: "planet", layer: "relief", rivers: true }, busy = null;
const LAYERS = [["relief", "Relief"], ["temperature", "Temperature"], ["rain", "Rain"], ["biomes", "Biomes"]], VIEWS = [["planet", "Planet"], ["region", "Home region"], ["rivers", "River close-up"]];
function build() {
    el = document.createElement("div");
    el.id = "geomap";
    el.style.cssText = "position:fixed;inset:0;z-index:1000;background:#071226;color:#dfe8f2;font:13px/1.3 Barlow,system-ui,sans-serif;user-select:none";
    canvas = document.createElement("canvas");
    canvas.onclick = e => pickSpot(e.clientX, e.clientY);
    canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%";
    bar = document.createElement("div");
    bar.style.cssText = "position:absolute;left:10px;top:10px;display:flex;flex-wrap:wrap;gap:4px;align-items:center;background:rgba(5,14,30,.78);padding:6px 8px;border-radius:6px;max-width:calc(100% - 20px)";
    const btn = (label, on) => { const b = document.createElement("button"); b.textContent = label; b.style.cssText = "font:inherit;color:inherit;background:#18304f;border:1px solid #3a5a80;border-radius:4px;padding:3px 8px;cursor:pointer"; b.onclick = on; bar.appendChild(b); return b; };
    const title = document.createElement("b"); title.textContent = "World map (developer)"; title.style.marginRight = "8px"; bar.appendChild(title);
    for (const [k, l] of VIEWS) btn(l, () => render({ view: k })).dataset.view = k;
    const sep = () => { const s = document.createElement("span"); s.style.cssText = "width:8px"; bar.appendChild(s); };
    sep();
    for (const [k, l] of LAYERS) btn(l, () => render({ layer: k })).dataset.layer = k;
    sep();
    btn("Rivers", () => render({ rivers: !state.rivers })).dataset.rivers = "1";
    btn("Close", closeGeoMap);
    status = document.createElement("span"); status.style.cssText = "margin-left:8px;opacity:.8"; bar.appendChild(status);
    // developer mode: the point tapped, with a button to teleport there
    spotEl = document.createElement("div");
    spotEl.style.cssText = "position:absolute;display:none;transform:translate(-50%,14px);background:rgba(5,14,30,.92);border:1px solid #3a5a80;border-radius:10px;padding:8px 10px;text-align:center;white-space:nowrap";
    dotEl = document.createElement("div");
    dotEl.style.cssText = "position:absolute;display:none;width:14px;height:14px;margin:-9px 0 0 -9px;border:3px solid #ff8a6a;border-radius:50%;box-shadow:0 0 0 2px #071226;pointer-events:none";
    el.append(canvas, bar, dotEl, spotEl);
    document.body.appendChild(el);
    ctx = canvas.getContext("2d");
    window.addEventListener("keydown", keys);
}
// What a tap picked: { u, text }, or null (off the planet, not drawn yet, or not in developer mode).
let shown = null, spotEl = null, dotEl = null, onTeleport = null;
export function pickSpot(px, py) {
    spotEl.style.display = dotEl.style.display = "none";
    if (!devMode() || !shown) return null;
    const { P, IW, IH, ox, oy } = shown, i = px - ox - 0.5, j = py - oy - 0.5;
    if (i < 0 || j < 0 || i >= IW || j >= IH) return null;
    const u = project(P, i, j, IW, IH, [0, 0, 0]).slice(), h = groundOver(u), { lat, lon } = latLon(u);
    const text = `${h > 0 ? `Land, ${Math.round(h)} m high` : "Open sea"} · ${Math.abs(lat).toFixed(1)}° ${lat < 0 ? "S" : "N"}, ${Math.abs(lon).toFixed(1)}° ${lon < 0 ? "W" : "E"}`;
    spotEl.innerHTML = `<div style="margin-bottom:6px">${text}</div><button id="geoTp" style="font:700 16px Barlow,system-ui,sans-serif;min-height:44px;padding:0 18px;color:#0b2236;background:#ffc935;border:0;border-radius:10px;cursor:pointer">Teleport here</button>`;
    spotEl.firstElementChild.nextElementSibling.onclick = () => { closeGeoMap(); (onTeleport || teleportAir)(u); };
    dotEl.style.left = px + "px"; dotEl.style.top = py + "px";
    spotEl.style.display = dotEl.style.display = "";
    // (kept on the screen: beside the edges, and over the point rather than under it near the bottom)
    const w = spotEl.offsetWidth / 2 + 6;
    spotEl.style.left = clamp(px, w, Math.max(w, window.innerWidth - w)) + "px";
    spotEl.style.top = (py > window.innerHeight - 110 ? py - spotEl.offsetHeight - 30 : py) + "px";
    return { u, text };
}
function keys(e) {
    if (!el || el.style.display === "none") return;
    const k = e.key.toLowerCase(), m = { 1: { view: "planet" }, 2: { view: "region" }, 3: { view: "rivers" }, r: { layer: "relief" }, t: { layer: "temperature" }, p: { layer: "rain" }, b: { layer: "biomes" }, v: { rivers: !state.rivers } }[k];
    if (k === "escape") closeGeoMap(); else if (m) render(m);
    e.stopPropagation();
}
function mark() {
    for (const b of bar.querySelectorAll("button")) {
        const on = b.dataset.view ? b.dataset.view === state.view : b.dataset.layer ? b.dataset.layer === state.layer : b.dataset.rivers ? state.rivers : false;
        b.style.background = on ? "#3d6fa8" : "#18304f";
    }
}

// The map: opts { view: "planet" | "region" | "rivers", layer: "relief" | "temperature" | "rain" | "biomes", rivers }.
// Resolves when it is drawn, with what it drew.
export function openGeoMap(opts = {}) {
    if (!el) build();
    el.style.display = "";
    // (what a teleport from here does first: the map it was opened from closes)
    onTeleport = opts.onTeleport || null;
    const { onTeleport: _, ...view } = opts;
    return render(view);
}
export function closeGeoMap() { if (el) el.style.display = "none"; }

const VIEWCACHE = new Map();
async function render(opts = {}) {
    Object.assign(state, opts);
    mark();
    const mine = busy = {};
    shown = null; spotEl.style.display = dotEl.style.display = "none";
    const t0 = performance.now();
    const W = Math.max(320, window.innerWidth), H = Math.max(200, window.innerHeight);
    canvas.width = W; canvas.height = H;
    ctx.fillStyle = "#071226"; ctx.fillRect(0, 0, W, H);
    const say = s => { if (busy === mine) status.textContent = s; };
    // the view: its projection and the image's place on the screen
    let P, IW, IH, ox = 0, oy = 0;
    if (state.view === "planet") { IW = Math.min(W, 2 * H); IH = Math.round(IW / 2); ox = (W - IW) / 2; oy = (H - IH) / 2; P = { kind: "planet" }; }
    else {
        IW = W; IH = H;
        if (state.view === "rivers") { say("finding a river system…"); const rv = await riverView(); P = { kind: "disc", ...discFrame(rv.centre), span: rv.span }; }
        else P = { kind: "disc", ...discFrame(HOME), span: 5200 };
    }
    const key = JSON.stringify([P, IW, IH]);
    let V = VIEWCACHE.get(key);
    if (!V) {
        V = { P, IW, IH, h: null };
        VIEWCACHE.set(key, V);
        if (VIEWCACHE.size > 6) VIEWCACHE.delete(VIEWCACHE.keys().next().value);
    }
    // heights, in bands of rows across the workers
    if (!V.h) {
        say("heights…");
        const pl = workers(), rows = Math.max(4, Math.ceil(IH / (pl.n * 6))), jobs = [], h = new Float32Array(IW * IH), b = new Uint8Array(IW * IH * 6);
        for (let y = 0; y < IH; y += rows) jobs.push(pl.run({ job: "heights", proj: P, W: IW, H: IH, y0: y, y1: Math.min(IH, y + rows), biomes: true }).then(r => { h.set(r.h, r.y0 * IW); b.set(r.b, r.y0 * IW * 6); }));
        await Promise.all(jobs);
        V.h = h; V.b = b;
    }
    // the climate at every pixel, from the climate grid
    say("climate…");
    const [CG, BS] = await Promise.all([climateData(), basinsData()]);
    const g = grid(CL), I4 = new Int32Array(4), W4 = new Float64Array(4), p = [0, 0, 0];
    if (!V.tSea) {
        V.tSea = new Float32Array(IW * IH); V.rain = new Float32Array(IW * IH); V.cell = new Int32Array(IW * IH);
        for (let j = 0; j < IH; j++) {
            for (let i = 0; i < IW; i++) {
                project(P, i, j, IW, IH, p); g.weights(p[0], p[1], p[2], I4, W4);
                const k = j * IW + i, at = F => F[I4[0]] * W4[0] + F[I4[1]] * W4[1] + F[I4[2]] * W4[2] + F[I4[3]] * W4[3];
                V.tSea[k] = at(CG.tSea); V.rain[k] = at(CG.rain); V.cell[k] = W4[0] >= 0.25 ? I4[0] : g.cellAt(p[0], p[1], p[2]);
            }
            if (j % 64 === 63) await yieldNow();
        }
    }
    // the fine drainage of every macro-region in a regional view that has land
    let regions = [];
    if (P.kind === "disc") {
        const want = new Map();
        for (let j = 0; j < IH; j += 6) for (let i = 0; i < IW; i += 6) { project(P, i, j, IW, IH, p); const t = unitToTile(p, 2).tile; want.set(`${t.face}/${t.x}/${t.y}`, t); }
        const land = t => { const n = 1 << (CL - 2); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const c = g.idx(t.face, t.x * n + x, t.y * n + y); if (!BS.outlet[c] || BS.h[c] > -50) return true; } return false; };
        const list = [...want.values()].filter(land);
        let done = 0;
        say(`rivers: 0 of ${list.length} macro-regions…`);
        regions = await Promise.all(list.map(t => drainage(t).then(r => { done++; say(`rivers: ${done} of ${list.length} macro-regions…`); return r; })));
    }
    if (busy !== mine) return null;
    // the picture, pixel by pixel
    const img = ctx.createImageData(IW, IH), D = img.data, hs = V.h;
    const kmX = j => P.kind === "planet" ? 2 * Math.PI * RKM / IW * Math.max(0.05, Math.cos((0.5 - (j + 0.5) / IH) * Math.PI)) : P.span / IW;
    const kmY = P.kind === "planet" ? Math.PI * RKM / IH : P.span / IW;
    const ex = P.kind === "planet" ? 14 : state.view === "region" ? 7 : 3.5;
    const regionOf = new Map(regions.map(r => [`${r.tile.face}/${r.tile.x}/${r.tile.y}`, r]));
    let landPx = 0;
    for (let j = 0; j < IH; j++) {
        const kx = kmX(j) * 1000, ky = kmY * 1000;
        for (let i = 0; i < IW; i++) {
            const k = j * IW + i, h = hs[k];
            const hx = (hs[j * IW + Math.min(IW - 1, i + 1)] - hs[j * IW + Math.max(0, i - 1)]) / (2 * kx), hy = (hs[Math.min(IH - 1, j + 1) * IW + i] - hs[Math.max(0, j - 1) * IW + i]) / (2 * ky);
            const e = h >= 0 ? ex : ex * 0.35, dx = hx * e, dy = hy * e;
            // light from the north-west: brighter where the ground faces it
            const shade = (dx * -0.5 + dy * 0.5 + 0.7071) / Math.sqrt(1 + dx * dx + dy * dy) / 0.7071;
            const T = V.tSea[k] - CLIMATE.lapse * (h > 0 ? h : 0) / 1000, rain = V.rain[k], AI = rain / evaporation(T);
            // lakes: in the fine drainage where there is one, else the coarse basins' lakes
            let lake = NaN;
            if (h >= 0) {
                if (regions.length) {
                    project(P, i, j, IW, IH, p);
                    const f = unitToTile(p, FL).tile, r = regionOf.get(`${f.face}/${f.x >> (FL - 2)}/${f.y >> (FL - 2)}`);
                    if (r) { const L = r.lake[(f.y - r.y0) * r.size + (f.x - r.x0)]; if (L > h) lake = L; }
                } else { const c = V.cell[k], L = BS.lake[c]; if (L >= 0 && BS.lakes[L] > h) lake = BS.lakes[L]; }
            }
            let c;
            if (h >= 0) landPx++;
            // the sea dimmed on the climate layers, so the land's values stand out; lakes plain blue water
            const wet = h < 0;
            if (lake === lake) c = state.layer === "relief" ? [72, 140, 186] : state.layer === "biomes" ? BIOME_C.ocean : [70, 125, 190];
            else if (state.layer === "relief") c = h < 0 ? seaColour(h) : landColour(h, T, AI);
            else if (state.layer === "temperature") c = wet ? mixc(ramp(TEMP, T), [24, 38, 64], 0.55) : ramp(TEMP, T);
            else if (state.layer === "rain") c = wet ? mixc(ramp(RAIN, rain), [24, 38, 64], 0.6) : ramp(RAIN, rain);
            else if (wet) c = BIOME_C.ocean;
            else c = biomeColour(V.b, k);
            const m = state.layer === "relief" || h >= 0 ? 0.42 + 0.62 * shade : 0.75 + 0.3 * shade;
            // the coast, a fine dark line on the climate layers
            const coast = state.layer !== "relief" && i > 0 && j > 0 && ((hs[k - 1] < 0) !== (h < 0) || (hs[k - IW] < 0) !== (h < 0));
            const q = coast ? 0.35 : 1;
            D[k * 4] = clamp(c[0] * m * q, 0, 255); D[k * 4 + 1] = clamp(c[1] * m * q, 0, 255); D[k * 4 + 2] = clamp(c[2] * m * q, 0, 255); D[k * 4 + 3] = 255;
        }
        if (j % 96 === 95) await yieldNow();
    }
    if (busy !== mine) return null;
    ctx.putImageData(img, ox, oy);
    ctx.save();
    ctx.beginPath(); ctx.rect(ox, oy, IW, IH); ctx.clip();
    ctx.translate(ox, oy);
    if (P.kind === "planet") graticule(IW, IH);
    let riverCount = 0;
    if (state.rivers) riverCount = P.kind === "planet" ? coarseRivers(P, IW, IH, BS) : fineRivers(P, IW, IH, regions);
    if (state.layer === "rain" || state.layer === "temperature") winds(P, IW, IH);
    homeMark(P, IW, IH);
    ctx.restore();
    legend(W, H, P, IW);
    shown = { P, IW, IH, ox, oy };
    const ms = Math.round(performance.now() - t0);
    say(`${IW}×${IH}, ${regions.length} macro-regions, ${riverCount} river segments, ${(landPx / (IW * IH) * 100).toFixed(0)}% land in view, ${ms} ms`);
    busy = null;
    return { view: state.view, layer: state.layer, rivers: riverCount, regions: regions.length, ms, landShare: landPx / (IW * IH), workers: workers().n };
}

// ---------- vector overlays ----------
function graticule(W, H) {
    ctx.strokeStyle = "rgba(255,255,255,.12)"; ctx.lineWidth = 1;
    for (let la = -60; la <= 60; la += 30) { const y = (0.5 - la / 180) * H; ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
    for (let lo = -150; lo <= 180; lo += 30) { const x = (lo / 360 + 0.5) * W; ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
}
const RIVER = "#2c6bb5", RIVER_DARK = "#173c70";
// rivers as smooth curves: each piece from the middle of the step into a cell to the middle of the step out of it
function strokeRivers(pieces, colour) {
    pieces.sort((a, b) => a.w - b.w);
    ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.strokeStyle = colour;
    for (const r of pieces) {
        ctx.lineWidth = r.w; ctx.beginPath();
        ctx.moveTo(r.a[0], r.a[1]); ctx.quadraticCurveTo(r.b[0], r.b[1], r.c[0], r.c[1]); ctx.stroke();
    }
}
const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
function coarseRivers(P, W, H, B) {
    const g = grid(CL), C = g.centres, T = DRAINAGE.riverPlanet, pieces = [];
    const pos = i => toScreen(P, [C[i * 3], C[i * 3 + 1], C[i * 3 + 2]], W, H);
    for (let i = 0; i < g.N; i++) {
        if (B.flow[i] < T || B.outlet[i] || B.lake[i] >= 0) continue;
        const d = B.down[i]; if (d < 0) continue;
        const a = pos(i), b = pos(d), dd = B.outlet[d] || B.down[d] < 0 ? d : B.down[d], c = pos(dd);
        if (Math.abs(a[0] - b[0]) > W / 2 || Math.abs(b[0] - c[0]) > W / 2) continue;
        let up = false;
        for (let k = 0; k < 8 && !up; k++) { const u = g.nb[i * 8 + k]; if (u >= 0 && B.down[u] === i && B.flow[u] >= T) up = true; }
        pieces.push({ a: up ? mid(a, b) : a, b: b, c: dd === d ? b : mid(b, c), w: clamp(0.5 * Math.sqrt(B.flow[i] / T), 0.6, 3.2) });
    }
    strokeRivers(pieces, state.layer === "relief" ? RIVER : RIVER_DARK);
    return pieces.length;
}
function fineRivers(P, W, H, regions) {
    const T = DRAINAGE.river, pieces = [], close = state.view === "rivers", scale = close ? 1.0 : 0.55, max = close ? 6 : 3.2;
    const byKey = new Map(regions.map(r => [`${r.tile.face}/${r.tile.x}/${r.tile.y}`, r]));
    const at = (f, x, y) => toScreen(P, tileToUnit({ face: f, level: FL, x, y }), W, H);
    for (const r of regions) {
        const S = r.size, f = r.tile.face, exitTo = new Map(r.exits.map(e => [e.from, e.to]));
        // where a cell drains: [face, x, y] of the next fine cell, and that cell's own next (for the curve), or null
        const next = (reg, li) => {
            const d = reg.down[li];
            if (d >= 0) return { reg, li: d, f: reg.tile.face, x: reg.x0 + d % S, y: reg.y0 + (d / S | 0) };
            if (d === -2) {
                const t = decodeTile(reg === r ? exitTo.get(li) : new Map(reg.exits.map(e => [e.from, e.to])).get(li));
                const o = byKey.get(`${t.face}/${t.x >> (FL - 2)}/${t.y >> (FL - 2)}`);
                return { reg: o || null, li: o ? (t.y - o.y0) * S + (t.x - o.x0) : -1, f: t.face, x: t.x, y: t.y };
            }
            return null;
        };
        for (let li = 0; li < S * S; li++) {
            if (r.flow[li] < T || r.elev[li] < 0 || r.lake[li] > r.elev[li]) continue;
            const n1 = next(r, li);
            if (!n1) continue;
            const a = at(f, r.x0 + li % S, r.y0 + (li / S | 0)), b = at(n1.f, n1.x, n1.y);
            if (!a || !b) continue;
            // the curve's end: the middle of the next step (or the next cell itself at a mouth or a lake)
            let c = b;
            if (n1.reg && n1.li >= 0 && n1.reg.elev[n1.li] >= 0 && !(n1.reg.lake[n1.li] > n1.reg.elev[n1.li])) { const n2 = next(n1.reg, n1.li); if (n2) { const p2 = at(n2.f, n2.x, n2.y); if (p2) c = mid(b, p2); } }
            // a source (no river flowing in) starts at its own centre, a cell downstream of one at the middle of the step
            let up = false;
            for (const d of [-S - 1, -S, -S + 1, -1, 1, S - 1, S, S + 1]) { const u = li + d; if (u >= 0 && u < S * S && r.down[u] === li && r.flow[u] >= T) { up = true; break; } }
            if (!up && r.entries.some(e => e.to === li && e.flow >= T)) up = true;
            pieces.push({ a: up ? mid(a, b) : a, b, c, w: clamp(scale * Math.sqrt(r.flow[li] / T), close ? 0.8 : 0.5, max) });
        }
    }
    strokeRivers(pieces, state.layer === "relief" ? RIVER : RIVER_DARK);
    return pieces.length;
}
function winds(P, W, H) {
    ctx.strokeStyle = "rgba(255,255,255,.55)"; ctx.fillStyle = "rgba(255,255,255,.55)"; ctx.lineWidth = 1.2;
    const step = Math.max(48, Math.round(W / 18)), p = [0, 0, 0];
    for (let y = step / 2; y < H; y += step) for (let x = step / 2; x < W; x += step) {
        project(P, x, y, W, H, p);
        const lat = latOf(p[0], p[1], p[2]), w = windAt(lat), r = Math.hypot(p[0], p[2]) || 1e-9, sp = Math.hypot(w[0], w[1]);
        if (sp < 0.8) continue;
        const e = [p[2] / r, 0, -p[0] / r], n = [-p[0] * p[1] / r, r, -p[2] * p[1] / r], k = 0.012;
        const q = [0, 1, 2].map(a => p[a] + k * (w[0] * e[a] + w[1] * n[a]) / sp);
        const s0 = toScreen(P, p, W, H), s1 = toScreen(P, q.map(v => v / Math.hypot(...q)), W, H);
        if (!s0 || !s1) continue;
        let dx = s1[0] - s0[0], dy = s1[1] - s0[1]; const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l;
        const L = 8 + sp * 1.6, x0 = x - dx * L / 2, y0 = y - dy * L / 2, x1 = x + dx * L / 2, y1 = y + dy * L / 2;
        ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x1 - dx * 5 - dy * 3, y1 - dy * 5 + dx * 3); ctx.lineTo(x1 - dx * 5 + dy * 3, y1 - dy * 5 - dx * 3); ctx.fill();
    }
}
function homeMark(P, W, H) {
    const s = toScreen(P, HOME, W, H);
    if (!s) return;
    // the authored chain's islands, then a ring round Home Key
    ctx.fillStyle = "#ffcf3a";
    for (let k = 0; k < 26; k++) { const is = island(k), q = toScreen(P, homeFrame.toUnit(is.x, is.z), W, H); if (q) { ctx.beginPath(); ctx.arc(q[0], q[1], P.kind === "planet" ? 0.8 : state.view === "region" ? 1.2 : 2, 0, 7); ctx.fill(); } }
    ctx.strokeStyle = "#ffcf3a"; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(s[0], s[1], 9, 0, 7); ctx.stroke();
    ctx.font = "bold 13px Barlow, system-ui, sans-serif"; ctx.fillStyle = "#fff"; ctx.strokeStyle = "rgba(0,0,0,.7)"; ctx.lineWidth = 3;
    ctx.strokeText("Home archipelago", s[0] + 13, s[1] + 4); ctx.fillText("Home archipelago", s[0] + 13, s[1] + 4);
}
function legend(W, H, P, IW) {
    const x = 12, y = H - 70, w = 230;
    ctx.fillStyle = "rgba(5,14,30,.78)"; ctx.fillRect(x - 6, y - 20, w + 12, 82);
    ctx.font = "12px Barlow, system-ui, sans-serif"; ctx.fillStyle = "#dfe8f2";
    const bar = (R, lo, hi, f, label, units) => {
        for (let i = 0; i < w; i++) { const c = ramp(R, f(lo + (hi - lo) * i / (w - 1))); ctx.fillStyle = `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})`; ctx.fillRect(x + i, y, 1, 12); }
        ctx.fillStyle = "#dfe8f2"; ctx.fillText(label, x, y - 6); ctx.fillText(units[0], x, y + 26); ctx.textAlign = "right"; ctx.fillText(units[1], x + w, y + 26); ctx.textAlign = "left";
    };
    if (state.layer === "temperature") bar(TEMP, -30, 40, v => v, "Mean temperature", ["−30 °C", "40 °C"]);
    else if (state.layer === "rain") bar(RAIN, Math.log(60), Math.log(4000), v => Math.exp(v), "Rain a year", ["60 mm", "4,000 mm"]);
    else if (state.layer === "biomes") {
        ctx.fillText("Biomes", x, y - 6);
        // two columns of three, each wide enough for its longest name
        BIOME_KEYS.forEach((f, i) => { const c = BIOME_C[f], cx = x + (i % 2) * 118, cy = y - 2 + (i / 2 | 0) * 17; ctx.fillStyle = `rgb(${c})`; ctx.fillRect(cx, cy, 10, 10); ctx.fillStyle = "#dfe8f2"; ctx.fillText(BIOME_NAMES[f], cx + 15, cy + 9); });
    } else {
        ctx.fillText("Height", x, y - 6);
        for (let i = 0; i < w; i++) { const hgt = -7000 + 12000 * i / (w - 1), c = hgt < 0 ? seaColour(hgt) : landColour(hgt, 18 - hgt / 160, 0.9); ctx.fillStyle = `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})`; ctx.fillRect(x + i, y, 1, 12); }
        ctx.fillStyle = "#dfe8f2"; ctx.fillText("−7 km", x, y + 26); ctx.textAlign = "center"; ctx.fillText("sea level", x + w * 7 / 12, y + 26); ctx.textAlign = "right"; ctx.fillText("5 km", x + w, y + 26); ctx.textAlign = "left";
    }
    // a scale bar for the regional views
    if (P.kind === "disc") {
        const kmPx = P.span / IW, nice = [100, 200, 250, 500, 1000, 2000].find(v => v / kmPx > 90) || 2000, L = nice / kmPx, sx = W - L - 24, sy = H - 26;
        ctx.fillStyle = "rgba(5,14,30,.78)"; ctx.fillRect(sx - 8, sy - 20, L + 16, 32);
        ctx.strokeStyle = "#dfe8f2"; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx + L, sy); ctx.moveTo(sx, sy - 5); ctx.lineTo(sx, sy + 5); ctx.moveTo(sx + L, sy - 5); ctx.lineTo(sx + L, sy + 5); ctx.stroke();
        ctx.fillStyle = "#dfe8f2"; ctx.textAlign = "center"; ctx.fillText(`${nice.toLocaleString("en")} km`, sx + L / 2, sy - 7); ctx.textAlign = "left";
    }
}
