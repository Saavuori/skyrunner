import { $, clamp } from "../util.js";
import { AC, FREE, devMode, save } from "../progress.js";
import { groundOver, homePlaces } from "../devmode.js";
import { teleportAir, teleportStrip } from "../game.js";
import { homeFrame, latLon } from "../world/planet.js";
import { FD, nearPlaces } from "../world/fields.js";
import { TYPE_NAMES, byId, island, islandOf, landH } from "../world/islands.js";
import { CHARTED, SIGHTED, UNKNOWN, VISITED, STATES, aim, bearing, candidates, compass, isLead, leadArea, leadOf, level, placeId, tally } from "../discovery.js";
import { REGION } from "../data/settlements.js";
import { live as liveTrack, points } from "../tracks.js";
import { CHART, FOG, OUTCOMES } from "../data/discovery.js";
import { FACILITIES } from "../data/services.js";
import { WEATHER, forecast } from "../world/weather.js";
import { CRATE, SURF, rangeEst } from "../world/jobs.js";
import { VIEW } from "../data/isleview.js";
import { greenAt } from "../world/epic.js";
import { isLava } from "../world/fire.js";
import { landingSense, rwyNum } from "../world/beacons.js";
import { isNight } from "../world/daytime.js";
import { st } from "../flight/physics.js";
import { facilitiesAt, suggestLoad } from "../ops.js";
import { difficulty, payFor } from "../world/delivery.js";
import { atHome, frame as wframe, toHome } from "../world/origin.js";
import { DOTS } from "../net/peers.js";
import { nameText } from "../net/client.js";
import { foundOf, hints } from "../finds.js";
import { canMove, owns, yieldOf, fixesOf } from "../bases.js";
import { listHtml, markOf, signSvg, words } from "./startlist.js";
import { offChart } from "../mode.js";

// ---------- the map: the player's atlas ----------
// The full-screen exploration map (docs/MASTER_PLAN_ADDENDUM.md, section 22): the home archipelago as far as the
// player has found it, drawn on a 2D canvas, north up. Places are drawn by their discovery state (src/discovery.js):
// visited and charted ones with their coastline, terrain, runway and name; sighted ones as a rough, nameless shape;
// rumoured ones as a dashed area with a question mark; unknown ones not at all, under a hatched fog that only flying
// clears. The big (authored) islands lead: each charted one carries its own sign, name and a line of what is there
// (src/data/isleview.js mark), and the map opens fitted to them; the small islands are quiet dots until the map is zoomed
// in on them, pointed at or tapped. In free flying the list of places to start from stands beside it (ui/startlist.js).
// Layers switch on and off: airstrips, missions, services, weather, hazards, ownership, flight tracks and the
// aircraft's range. Tapping a place opens its panel, which shows only what is known of it.
// In developer mode it shows every place as charted, with no fog, and any point of it can be teleported to (devmode.js,
// game.js); what the save knows does not change, and a place's panel still says whether it has been found.
// It opens from the hub (where a destination can be picked: Fly here) and from the pause menu in flight
// (read only, with the flight so far). It renders state and asks: the rules are in discovery.js and ops.js.
// Pan with a drag (mouse or one finger), zoom with the wheel, a pinch or the buttons; every target is at least 44 px.

const pMap = $("pMap"), cv = $("mapc");
// the canvas the drawing goes to: the map's own, or for a moment the hub's small copy (drawPreview)
let cvNow = cv, g = cv.getContext("2d");
// the map's own state: open or not, how it was opened (opts), the view (the world point in the middle, x and z in
// metres, and k pixels a metre), the place or track picked, the layers, and what it draws (model)
export const A = { open: false, opts: null, hover: null, listOpen: null, smalls: false, view: { cx: 0, cz: 0, k: 0.02 }, sel: null, track: null, spot: null, model: null, picks: [], W: 0, H: 0, dpr: 1 };
export const LAYERS = [
    { id: "strips", label: "Airstrips", on: true, note: "Places by what you know of them" },
    { id: "missions", label: "Deliveries", on: true, note: "Where the load aboard goes" },
    { id: "tracks", label: "Flight tracks", on: true, note: "Every flight you piloted" },
    { id: "services", label: "Services", on: false, note: "Fuel, hangar, workshop, cargo: known once you land" },
    { id: "weather", label: "Weather", on: false, note: "Prevailing winds and the forecast" },
    { id: "hazards", label: "Hazards", on: true, note: "Slopes, cliffs, volcanoes, showers, night" },
    { id: "ownership", label: "Your strips", on: true, note: "The airstrips you own, and your home base" },
    { id: "range", label: "Range", on: false, note: "How far a full tank takes you" },
];
// (free flying has no deliveries, services or strips of your own, and its fuel never runs out)
const shown = l => !FREE || !["missions", "services", "ownership", "range"].includes(l.id);
const layer = id => { const l = LAYERS.find(l => l.id === id); return l.on && shown(l); };
export const atlasOn = () => A.open;
const KMIN = 0.0015, KMAX = 0.25;   // px a metre: the whole region to 4 m a pixel

// ---------- colours ----------
const LAND = {
    tropical: ["#5d9455", "#4a7d45", "#3b6638"], volcanic: ["#6b625c", "#544b46", "#3e3632"], rocky: ["#b0a68f", "#968c76", "#7b725f"],
    atoll: ["#e8dcb5", "#d9cc9f", "#cbbd8e"], easy: ["#8db86c", "#77a35b", "#628c4b"], islet: ["#6e9160", "#5b7d50", "#4a6a42"],
    // the generated world's settlements, by their biome family
    temperate: ["#7fa465", "#6a8f55", "#587a47"], boreal: ["#5f7d5a", "#4e6a4b", "#3f573d"], arid: ["#c8ad7c", "#b39669", "#9c8158"],
};
const GOLD = "#ffc935", CYAN = "#7fe0ff", HERE = "#4dff70", WHITE = "#f4f1e8", CORAL = "#ff8a6a";
// a charted authored island: it leads the map. A small place of the archipelago is a dot while its island would be
// less than DOT px in radius on the screen; a big island's strips are drawn once its radius is NEAR px, and till then
// its sign stands in its middle
const DOT = 12, NEAR = 90;
const isBig = p => p.lv >= CHARTED && !!p.pl.epic && !p.pl.sub && !!markOf(p.pl);
const isDot = p => !p.pl.epic && !p.pl.gen && p.pl.R * A.view.k < DOT;
const isleR = pl => pl.epic.D.R * A.view.k;
const signR = pl => clamp(isleR(pl) * 0.45, Math.min(A.W, A.H) < 500 ? 9 : 12, 15);
// the places whose names show even as dots: the one picked, the one pointed at, where the map is seen from, and where to
const named = (id, o, t) => id === A.sel || id === A.hover || (o.here && o.here.id === id) || (t && t.id === id);
const landOf = pl => LAND[pl.rw ? (pl.easy ? "easy" : pl.type || "tropical") : "islet"] || LAND.tropical;

// ---------- what there is to draw ----------
// the places the player knows of (sighted or better, or with a lead), with their state. The archipelago and the
// mainland's settlements (world/fields.js) are an ocean apart: the map shows the one it is seen from.
const genSide = () => (A.opts || {}).mode === "flight" ? !atHome() : !!islandOf(save.at).gen;
function buildModel() {
    const s = save, seen = new Set(), places = [], gen = genSide(), o = origin(), dev = devMode();
    const known = Object.keys(s.places || {}).filter(id => FREE || id.startsWith("gen.") || id.startsWith("epic."));
    const extra = [save.job && save.job.to, save.dest, ...s.leads.map(l => l.id), ...known].filter(Boolean).map(id => byId(placeId(id))).filter(Boolean);
    for (const pl of [...(gen ? dev ? nearPlaces() : [] : dev ? homePlaces() : candidates(s)), ...extra]) {
        // (of the mainland's places, those this side of it: the map is a region's, as the fog is)
        if (seen.has(pl.id) || !!pl.gen !== gen || !Number.isFinite(pl.x) || (gen && Math.hypot(pl.x - o.x, pl.z - o.z) > REGION.km * 1000)) continue;
        seen.add(pl.id);
        const p = entry(pl);
        if (p.lv !== UNKNOWN || p.lead) places.push(p);
    }
    // free flying's chart leaves out what has nothing near it (data/mode.js OFF_CHART)
    const kept = [save.at, save.dest].filter(Boolean).map(id => (byId(id) || {}).id);
    A.model = { places: dev ? places : places.filter(p => !offChart(p.id) || kept.includes(p.id)), fog: null };
}
// a place as the map shows it: lv its discovery state, known what the save says of it (the same, but in developer mode
// every place is shown as charted at least)
function entry(pl) {
    const known = level(save, pl.id), lv = devMode() ? Math.max(known, CHARTED) : known, lead = isLead(save, pl.id) && lv === UNKNOWN;
    return { pl, id: pl.id, lv, known, lead, area: lead ? leadArea(pl.id) : null };
}
const placeById = id => A.model.places.find(p => p.id === id);
// where the map is seen from: the strip in the hub, the aircraft in flight
function origin() {
    const o = A.opts || {};
    if (o.mode === "flight") { const h = toHome(st.pos.x, st.pos.z) || st.pos; return { x: h.x, z: h.z, plane: true }; }
    const h = o.here || islandOf(save.at);
    return { x: h.rw.x, z: h.rw.z, here: h };
}

// ---------- coastlines ----------
// A place's coast and two contour lines (22 m and 60 m), traced from the terrain (world/islands.js landH) along 48
// rays from its middle: the outermost point on each ray above each height. Kept once traced.
const outlines = new Map(), RAYS = 48, TIERS = [0.4, 22, 60];
function outline(pl) {
    let o = outlines.get(pl.id);
    if (o) return o;
    o = TIERS.map(() => []);
    const R = pl.R * 1.45, N = 28;
    for (let i = 0; i < RAYS; i++) {
        const a = i / RAYS * Math.PI * 2, dx = Math.sin(a), dz = Math.cos(a), found = TIERS.map(() => 0);
        for (let j = N; j >= 0; j--) {
            const r = j / N * R, h = landH(pl, pl.x + dx * r, pl.z + dz * r);
            TIERS.forEach((t, l) => { if (!found[l] && h > t) found[l] = r; });
            if (found[2]) break;
        }
        // the coast to a few metres: halve the step it lies in
        if (found[0]) { let lo = found[0], hi = Math.min(R, found[0] + R / N); for (let b = 0; b < 5; b++) { const m = (lo + hi) / 2; if (landH(pl, pl.x + dx * m, pl.z + dz * m) > TIERS[0]) lo = m; else hi = m; } found[0] = lo; }
        TIERS.forEach((t, l) => o[l].push([pl.x + dx * found[l], pl.z + dz * found[l]]));
    }
    outlines.set(pl.id, o);
    return o;
}
// a sighted place: its coast smoothed into a rough shape, all that a look from afar gives
function rough(pl) {
    const c = outline(pl)[0];
    return c.map((_, i) => {
        let x = 0, z = 0;
        for (let j = -5; j <= 5; j++) { const p = c[(i + j + RAYS) % RAYS]; x += p[0]; z += p[1]; }
        return [x / 11, z / 11];
    });
}

// ---------- the view ----------
const sx = x => A.W / 2 + (x - A.view.cx) * A.view.k, sy = z => A.H / 2 + (z - A.view.cz) * A.view.k;
const wx = px => A.view.cx + (px - A.W / 2) / A.view.k, wz = py => A.view.cz + (py - A.H / 2) / A.view.k;
// the room the controls leave for the map (CSS px): the top bar, and the panel when it is open
function room() {
    if (cvNow !== cv) return { x0: 0, y0: 0, x1: A.W, y1: A.H };
    // (a folded list on a wide screen is only a button in the corner: the map runs on under it)
    const top = devMode() ? 116 : 70, el = $("mapSheet"), side = !el.hidden && !(el.classList.contains("folded") && A.H <= A.W) ? sheetBox() : null;
    const foot = Math.max(50, $("mapScale").offsetHeight + $("mapLegend").offsetHeight + 20);
    if (side && side.portrait) return { x0: 0, y0: top, x1: A.W, y1: A.H - side.h };
    if (side) return { x0: 0, y0: top, x1: A.W - side.w - 20, y1: A.H - foot };
    return { x0: 0, y0: top, x1: A.W, y1: A.H - foot };
}
// show a box of the world (x0, z0, x1, z1) in the room left for the map, `pad` px kept clear round it
function frame(x0, z0, x1, z1, max = 0.05, padX = 40, padY = 40) {
    const r = room(), w = Math.max(200, r.x1 - r.x0 - padX), h = Math.max(200, r.y1 - r.y0 - padY);
    A.view.k = clamp(Math.min(w / Math.max(1, x1 - x0), h / Math.max(1, z1 - z0)), KMIN, max);
    // the box's middle at the room's middle
    A.view.cx = (x0 + x1) / 2 - ((r.x0 + r.x1) / 2 - A.W / 2) / A.view.k;
    A.view.cz = (z0 + z1) / 2 - ((r.y0 + r.y1) / 2 - A.H / 2) / A.view.k;
}
// what the map opens on: in free flying the big islands and where the player is, with room for their names; otherwise,
// and where there are none (the mainland), everything known: the places, the leads' areas and where the map is seen from
function fitAll() {
    const big = FREE ? A.model.places.filter(isBig) : [];
    if (big.length) {
        const o = origin(), xs = [o.x, ...big.flatMap(p => [p.pl.x - p.pl.R, p.pl.x + p.pl.R])], zs = [o.z, ...big.flatMap(p => [p.pl.z - p.pl.R, p.pl.z + p.pl.R])];
        const r = room(), narrow = r.x1 - r.x0 < 600, short = r.y1 - r.y0 < 500;
        return frame(Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs), 0.05, narrow ? 60 : 130, short ? 56 : 90);
    }
    const o = origin(), b = [o.x - 2500, o.z - 2500, o.x + 2500, o.z + 2500];
    const grow = (x, z, r = 0) => { b[0] = Math.min(b[0], x - r); b[1] = Math.min(b[1], z - r); b[2] = Math.max(b[2], x + r); b[3] = Math.max(b[3], z + r); };
    for (const p of A.model.places) p.area ? grow(p.area.x, p.area.z, p.area.r) : grow(p.pl.x, p.pl.z, p.pl.R + 600);
    frame(...b);
}
function focusOn(x, z, r) { frame(x - r, z - r, x + r, z + r, 0.06); }

// ---------- fog ----------
// What flying has revealed, as a mask over the region (one pixel ~ 100 m): soft discs round every track point (and
// the flight so far), wider ones round the places charted or visited, smaller round those sighted. Drawn once each
// time the map opens; the fog itself is a hatched screen-space pattern with the mask cut out of it.
let dot = null, fogCv = null;
function makeDot() {
    const c = document.createElement("canvas"); c.width = c.height = 64;
    const x = c.getContext("2d"), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, "rgba(0,0,0,1)"); gr.addColorStop(0.55, "rgba(0,0,0,0.95)"); gr.addColorStop(1, "rgba(0,0,0,0)");
    x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
    return c;
}
let hatch = null;
function makeHatch() {
    const c = document.createElement("canvas"); c.width = c.height = 48;
    const x = c.getContext("2d");
    x.fillStyle = "rgba(8,22,36,0.86)"; x.fillRect(0, 0, 48, 48);
    x.strokeStyle = "rgba(160,200,230,0.07)"; x.lineWidth = 1.5;
    for (let i = -48; i < 96; i += 12) { x.beginPath(); x.moveTo(i, 48); x.lineTo(i + 48, 0); x.stroke(); }
    return c;
}
function buildFog() {
    if (devMode()) return;
    // (only what is near enough to be on this side of the ocean)
    const o = origin(), pts = [], add = (x, z, r) => { if (Math.hypot(x - o.x, z - o.z) < REGION.km * 1000) pts.push([x, z, r]); };
    for (const t of save.tracks) for (const p of points(t)) add(p.x, p.z, FOG.reveal);
    if (liveTrack) for (const p of points(liveTrack)) add(p.x, p.z, FOG.reveal);
    add(o.x, o.z, FOG.reveal);
    for (const p of A.model.places) if (p.pl.sub) continue; else if (p.lv >= CHARTED) add(p.pl.x, p.pl.z, p.pl.R + FOG.place); else if (p.lv === SIGHTED) add(p.pl.x, p.pl.z, p.pl.R + FOG.sighted);
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (const [x, z, r] of pts) { x0 = Math.min(x0, x - r); z0 = Math.min(z0, z - r); x1 = Math.max(x1, x + r); z1 = Math.max(z1, z + r); }
    const m = Math.max((x1 - x0) / 640, (z1 - z0) / 640, 40), c = document.createElement("canvas");
    c.width = Math.ceil((x1 - x0) / m); c.height = Math.ceil((z1 - z0) / m);
    const x = c.getContext("2d");
    dot = dot || makeDot();
    for (const [px, pz, r] of pts) x.drawImage(dot, (px - x0 - r) / m, (pz - z0 - r) / m, 2 * r / m, 2 * r / m);
    A.model.fog = { c, x0, z0, m };
}
function drawFog() {
    const F = A.model.fog;
    if (!F) return;
    fogCv = fogCv || document.createElement("canvas");
    if (fogCv.width !== cvNow.width || fogCv.height !== cvNow.height) { fogCv.width = cvNow.width; fogCv.height = cvNow.height; }
    const f = fogCv.getContext("2d");
    f.setTransform(1, 0, 0, 1, 0, 0); f.globalCompositeOperation = "source-over"; f.clearRect(0, 0, fogCv.width, fogCv.height);
    hatch = hatch || makeHatch();
    f.fillStyle = f.createPattern(hatch, "repeat"); f.fillRect(0, 0, fogCv.width, fogCv.height);
    f.globalCompositeOperation = "destination-out"; f.imageSmoothingEnabled = true;
    f.setTransform(A.dpr, 0, 0, A.dpr, 0, 0);
    f.drawImage(F.c, sx(F.x0), sy(F.z0), F.c.width * F.m * A.view.k, F.c.height * F.m * A.view.k);
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(fogCv, 0, 0); g.restore();
}

// ---------- drawing ----------
const path = (pts, close = true) => { g.beginPath(); pts.forEach(([x, z], i) => i ? g.lineTo(sx(x), sy(z)) : g.moveTo(sx(x), sy(z))); if (close) g.closePath(); };
let labels = [];
function label(text, x, y, { size = 13, col = "#fff", weight = 700, font = "Barlow", force = false, below = false } = {}) {
    g.font = `${weight} ${size}px ${font}, Arial, sans-serif`;
    const w = g.measureText(text).width, h = size + 4, box = [x - w / 2 - 3, below ? y : y - h, x + w / 2 + 3, below ? y + h : y];
    if (!force && labels.some(b => b[0] < box[2] && b[2] > box[0] && b[1] < box[3] && b[3] > box[1])) return false;
    labels.push(box);
    g.textAlign = "center"; g.textBaseline = below ? "top" : "bottom";
    g.lineJoin = "round"; g.lineWidth = 4; g.strokeStyle = "rgba(6,20,32,0.85)"; g.strokeText(text, x, below ? y + 2 : y - 2);
    g.fillStyle = col; g.fillText(text, x, below ? y + 2 : y - 2);
    return true;
}
function glyph(kind, x, y, s = 1) {
    g.save(); g.translate(x, y); g.scale(s, s); g.lineJoin = "round"; g.lineCap = "round";
    if (kind === "volcano") { g.fillStyle = "#ff9b54"; g.beginPath(); g.moveTo(-8, 6); g.lineTo(0, -7); g.lineTo(8, 6); g.closePath(); g.fill(); g.fillStyle = "#3e3632"; g.fillRect(-2, -7, 4, 3); }
    else if (kind === "cliff") { g.strokeStyle = "#ffd28a"; g.lineWidth = 2; g.beginPath(); g.moveTo(-8, 5); g.lineTo(-3, -5); g.lineTo(3, -5); g.lineTo(8, 5); g.stroke(); }
    else if (kind === "slope") { g.fillStyle = GOLD; g.beginPath(); g.moveTo(-8, 6); g.lineTo(8, 6); g.lineTo(8, -6); g.closePath(); g.fill(); }
    else if (kind === "star") { g.fillStyle = GOLD; g.strokeStyle = "#0b2236"; g.lineWidth = 2; g.beginPath(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5, r = i % 2 ? 3.6 : 8.5; g.lineTo(Math.sin(a) * r, -Math.cos(a) * r); } g.closePath(); g.stroke(); g.fill(); }
    else if (kind === "rain") { g.fillStyle = "rgba(190,205,220,0.9)"; g.beginPath(); g.arc(-4, -2, 5, 0, 7); g.arc(3, -4, 6, 0, 7); g.arc(7, 0, 4, 0, 7); g.fill(); g.strokeStyle = "#9fd0ff"; g.lineWidth = 1.6; for (const i of [-5, 0, 5]) { g.beginPath(); g.moveTo(i, 4); g.lineTo(i - 2, 9); g.stroke(); } }
    else if (kind === "base") { g.strokeStyle = "#0b2236"; g.lineWidth = 4.5; g.beginPath(); g.moveTo(-5, 9); g.lineTo(-5, -9); g.stroke(); g.strokeStyle = GOLD; g.lineWidth = 2; g.stroke(); g.beginPath(); g.moveTo(-5, -9); g.lineTo(8, -5); g.lineTo(-5, -1); g.closePath(); g.fillStyle = GOLD; g.strokeStyle = "#0b2236"; g.lineWidth = 1.5; g.fill(); g.stroke(); }
    else if (kind === "home") { g.fillStyle = GOLD; g.strokeStyle = "#0b2236"; g.lineWidth = 2; g.beginPath(); g.moveTo(-8, -1); g.lineTo(0, -9); g.lineTo(8, -1); g.lineTo(6, -1); g.lineTo(6, 8); g.lineTo(-6, 8); g.lineTo(-6, -1); g.closePath(); g.stroke(); g.fill(); }
    g.restore();
}
function arrow(x, y, from, len, col) {
    // the wind blows from `from` (radians, 0 = from the north): the arrow points where it goes
    const dx = -Math.sin(from), dy = Math.cos(from);
    g.strokeStyle = col; g.fillStyle = col; g.lineWidth = 2.5; g.lineCap = "round";
    g.beginPath(); g.moveTo(x - dx * len / 2, y - dy * len / 2); g.lineTo(x + dx * len / 2, y + dy * len / 2); g.stroke();
    const hx = x + dx * len / 2, hy = y + dy * len / 2;
    g.beginPath(); g.moveTo(hx + dx * 3, hy + dy * 3); g.lineTo(hx - dx * 6 - dy * 5, hy - dy * 6 + dx * 5); g.lineTo(hx - dx * 6 + dy * 5, hy - dy * 6 - dx * 5); g.closePath(); g.fill();
}
// ---------- the authored islands (src/data/epic.js) ----------
// charted, one is drawn as a shaded relief with its lakes and rivers, worked out once from its ground
const reliefs = new Map();
function relief(isle) {
    let c = reliefs.get(isle.key);
    if (c) return c;
    const M = (VIEW[isle.key] || {}).map, N = 230, R = isle.D.R, s = 2 * R / N, H = new Float32Array((N + 1) * (N + 1)), im = new ImageData(N, N);
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) H[j * (N + 1) + i] = isle.C.ground(i * s - R, j * s - R);
    const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * clamp(t, 0, 1));
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        const q = j * (N + 1) + i, h = H[q], gx = (H[q + 1] - h) / s, gz = (H[q + N + 1] - h) / s, l = Math.hypot(gx, gz, 1), w = isle.C.water((i + 0.5) * s - R, (j + 0.5) * s - R), wet = w !== null && w > h - 0.3, o = (j * N + i) * 4;
        if (h < -7 && !wet) continue;
        let k = h < 0 ? [96, 196, 204] : h < 3 ? [239, 226, 184] : M ? mix(M.low, M.high, (h - M.from) / (M.to - M.from)) : mix(mix([104, 158, 92], [66, 116, 62], h / 350), [150, 158, 116], (h - 700) / 450);
        if (M && M.green && h >= 3 && greenAt(isle.C, (i + 0.5) * s - R, (j + 0.5) * s - R) > 0.5) k = [104, 158, 92];
        if (isle.D.ice && h >= 3 && isle.C.frozen((i + 0.5) * s - R, (j + 0.5) * s - R, h) > 0.5) k = [214, 234, 246];
        if (h >= 3) k = mix(k, M ? M.rock || k : [142, 130, 116], (0.78 - 1 / l) / 0.2);
        const sh = wet || h < 0 ? 1 : 0.5 + 0.8 * Math.max(0, (gx * 0.55 + gz * 0.45 + 0.62) / l); if (wet) k = isle.D.fire && isLava(isle, (i + 0.5) * s - R, (j + 0.5) * s - R) ? [255, 112, 32] : [78, 178, 196];
        for (let c2 = 0; c2 < 3; c2++) im.data[o + c2] = Math.min(255, k[c2] * sh); im.data[o + 3] = h < 0 && !wet ? 110 : 255;
    }
    c = document.createElement("canvas"); c.width = c.height = N; c.getContext("2d").putImageData(im, 0, 0);
    reliefs.set(isle.key, c);
    return c;
}
function drawIsle(isle, k) {
    const R = isle.D.R; g.imageSmoothingEnabled = true; g.drawImage(relief(isle), sx(isle.X - R), sy(isle.Z - R), 2 * R * k, 2 * R * k);
}
function drawFinds(isle, k) {
    // what has been found on it: a gold star each, named once there is room
    // (in developer mode the rest too, faint)
    const got = foundOf(save, isle);
    for (const f of devMode() && k > 0.01 ? isle.D.finds : got) { if (f.how === "land") continue; g.globalAlpha = got.includes(f) ? 1 : 0.6; const x = sx(isle.X + f.at[0]), y = sy(isle.Z + f.at[1]); glyph("star", x, y, clamp(k * 28, 0.6, 1)); if (k > 0.045) label(f.name, x, y + 9, { size: 11, col: GOLD, below: true }); }
    g.globalAlpha = 1;
}
// an island's own sign (src/data/isleview.js mark): our drawing on a dark disc with a gold rim, read on any sea
const paths = new Map();
function drawSign(pl, x, y, r) {
    const M = markOf(pl);
    g.save(); g.translate(x, y); g.scale(r / 21, r / 21); g.lineJoin = "round"; g.lineCap = "round";
    g.fillStyle = "#08182a"; g.strokeStyle = GOLD; g.lineWidth = 2.5; g.beginPath(); g.arc(0, 0, 20.5, 0, 7); g.fill(); g.stroke();
    for (const [col, d, w] of M.sign) {
        let P = paths.get(d);
        if (!P) paths.set(d, P = new Path2D(d));
        if (w) { g.strokeStyle = col; g.lineWidth = w; g.stroke(P); } else { g.fillStyle = col; g.fill(P); }
    }
    g.restore();
}
// a big island's name, its line under it, and, zoomed in, its sign beside them: below the island, or wherever round it
// there is room. Its place follows the island, wherever that lies.
function bigLabel(p) {
    const pl = p.pl, X = sx(pl.x), Y = sy(pl.z), far = isleR(pl) < NEAR, narrow = A.W < 600 || A.H < 500, M = markOf(pl);
    const size = narrow ? 13 : 16, out = far ? Math.max(signR(pl), isleR(pl) * 0.8) : isleR(pl) * 0.8, s = far ? 0 : signR(pl);
    const name = () => { g.font = `700 ${size}px Barlow, Arial, sans-serif`; return g.measureText(pl.name).width; };
    const line = () => { g.font = "700 12.5px Barlow, Arial, sans-serif"; return g.measureText(M.say).width; };
    for (const say of narrow ? [false] : [true, false]) {
        const tw = Math.max(name(), say ? line() : 0), w = tw + (s ? 2 * s + 6 : 0) + 8, h = Math.max(say ? size + 19 : size + 6, 2 * s);
        const d = out * 0.7;
        for (const [x, y] of [[X - w / 2, Y + out + 2], [X - w / 2, Y - out - h - 2], [X + out + 4, Y - h / 2], [X - out - w - 4, Y - h / 2], [X + d, Y + d], [X - d - w, Y + d], [X + d, Y - d - h], [X - d - w, Y - d - h]]) {
            const box = [x, y, x + w, y + h];
            if (x < 2 || x + w > A.W - 2 || labels.some(b => b[0] < box[2] && b[2] > box[0] && b[1] < box[3] && b[3] > box[1])) continue;
            labels.push(box);
            const cx = x + w / 2 + (s ? s + 3 : 0);
            if (s) drawSign(pl, x + s + 2, y + h / 2, s);
            g.textAlign = "center"; g.textBaseline = "top"; g.lineJoin = "round"; g.lineWidth = 4; g.strokeStyle = "rgba(6,20,32,0.85)";
            const text = (t, ty, col, px) => { g.font = `700 ${px}px Barlow, Arial, sans-serif`; g.strokeText(t, cx, ty); g.fillStyle = col; g.fillText(t, cx, ty); };
            text(pl.name, y + 2, p.lv === VISITED ? "#fff" : "#e8f2ff", size);
            if (say) text(M.say, y + size + 5, GOLD, 12.5);
            return;
        }
    }
}
// a small island zoomed out: a quiet dot, its state still told (visited ringed, sighted hollow)
function drawDot(p) {
    const pl = p.pl, X = sx(pl.x), Y = sy(pl.z), r = pl.rw ? 4 : 2.5;
    g.beginPath(); g.arc(X, Y, r, 0, 7);
    if (p.lv === SIGHTED) { g.strokeStyle = "rgba(255,255,255,0.7)"; g.lineWidth = 1.4; g.stroke(); }
    else { g.fillStyle = "#8fb8be"; g.fill(); if (p.lv === VISITED) { g.strokeStyle = "#fff"; g.lineWidth = 1.5; g.stroke(); } }
    if (A.sel === p.id || A.hover === p.id) { g.strokeStyle = GOLD; g.lineWidth = 2.5; g.beginPath(); g.arc(X, Y, 10, 0, 7); g.stroke(); }
    if (p.lv === VISITED || pl.rw) A.picks.push({ id: p.id, x: X, y: Y, r: 24, dot: true });
    else A.picks.push({ id: p.id, x: X, y: Y, r: 14, dot: true });
}
function drawPlace(p, o) {
    const pl = p.pl, k = A.view.k, X = sx(pl.x), Y = sy(pl.z), sel = A.sel === p.id;
    // (a big island's own strips wait till it is near enough to tell them apart)
    if (pl.sub && isleR(pl) < NEAR && !sel) return;
    if (isDot(p)) return drawDot(p);
    const signed = isBig(p) && isleR(pl) < NEAR;
    if (p.lv >= CHARTED) {
        const ol = pl.epic ? null : outline(pl), C = landOf(pl);
        if (pl.epic) { if (!pl.sub) drawIsle(pl.epic, k); } else {
        // the shallows, the beach and the land in three tiers
        path(ol[0]); g.strokeStyle = "rgba(110,205,215,0.28)"; g.lineWidth = clamp(180 * k, 3, 22); g.lineJoin = "round"; g.stroke();
        g.fillStyle = C[0]; g.fill(); g.strokeStyle = "#efe2b8"; g.lineWidth = 1.4; g.stroke();
        if (ol[1].some(q => q[0] !== pl.x)) { path(ol[1]); g.fillStyle = C[1]; g.fill(); }
        if (ol[2].some(q => q[0] !== pl.x)) { path(ol[2]); g.fillStyle = C[2]; g.fill(); }
        }
        if (pl.lagoon) { g.fillStyle = "#58c3cf"; g.beginPath(); g.arc(sx(pl.lagoon.x), sy(pl.lagoon.z), pl.lagoon.R * k * 0.9, 0, 7); g.fill(); }
        if (pl.cone) { g.strokeStyle = "rgba(255,255,255,0.25)"; g.lineWidth = 1; for (const f of [0.75, 0.45, 0.18]) { g.beginPath(); g.arc(sx(pl.cone.x), sy(pl.cone.z), pl.cone.R * f * k, 0, 7); g.stroke(); } }
        if (pl.rw && layer("strips") && !signed) {
            const rw = pl.rw, h = Math.max(rw.len * k, 12) / 2, w = clamp(rw.hw * 2 * k, 3, 9), ax = sx(rw.x) - rw.dx * h, ay = sy(rw.z) - rw.dz * h, bx = sx(rw.x) + rw.dx * h, by = sy(rw.z) + rw.dz * h;
            g.lineCap = "butt"; g.strokeStyle = "#14222c"; g.lineWidth = w + 3; g.beginPath(); g.moveTo(ax, ay); g.lineTo(bx, by); g.stroke();
            g.strokeStyle = rw.surf === "paved" ? WHITE : rw.surf === "grass" ? "#b9e08e" : "#d8c9a6"; g.lineWidth = w; g.stroke();
            // the runway numbers at each end once there is room
            if (rw.len * k > 70) { g.font = "700 11px Barlow, Arial, sans-serif"; g.fillStyle = "#fff"; g.textAlign = "center"; g.textBaseline = "middle"; for (const s of [1, -1]) { const ex = sx(rw.x) - rw.dx * s * (h + 10), ey = sy(rw.z) - rw.dz * s * (h + 10); g.fillText(rwyNum(pl, s), ex, ey); } }
            if (layer("hazards")) {
                if (Math.abs(rw.slope || 0) >= 0.01) glyph("slope", bx + 12, by - 10, 0.9);
                if (pl.plateau) glyph("cliff", X - pl.R * k * 0.7, Y + pl.R * k * 0.7, 0.9);
            }
        }
        if (pl.cone && layer("hazards")) glyph("volcano", sx(pl.cone.x), sy(pl.cone.z), 1);
    } else if (p.lv === SIGHTED && pl.sub) {
        g.font = "700 14px Barlow, Arial, sans-serif"; g.fillStyle = GOLD; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("strip?", X, Y);
    } else if (p.lv === SIGHTED) {
        // a rough shape, dotted: seen from afar, not charted
        path(rough(pl)); g.fillStyle = "rgba(150,175,160,0.5)"; g.fill();
        g.setLineDash([3, 4]); g.strokeStyle = "rgba(255,255,255,0.7)"; g.lineWidth = 1.4; g.stroke(); g.setLineDash([]);
        g.font = "700 15px Barlow, Arial, sans-serif"; g.fillStyle = "rgba(255,255,255,0.9)"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("?", X, Y);
    }
    if (p.lv === VISITED && layer("strips")) { g.fillStyle = "#fff"; g.strokeStyle = "#0b2236"; g.lineWidth = 2; g.beginPath(); g.arc(X + pl.R * k * 0.75 + 4, Y - pl.R * k * 0.75 - 4, 5, 0, 7); g.fill(); g.stroke(); }
    if (sel) { g.strokeStyle = GOLD; g.lineWidth = 3; g.setLineDash([]); g.beginPath(); g.arc(X, Y, Math.max(18, pl.R * k + 8), 0, 7); g.stroke(); }
    // (a strip on an island is picked before the island under it)
    A.picks.push({ id: p.id, x: X, y: Y, r: Math.max(24, pl.R * k), sub: pl.sub, big: signed });
}
function drawLead(p) {
    const a = p.area, X = sx(a.x), Y = sy(a.z), r = Math.max(16, a.r * A.view.k), sel = A.sel === p.id;
    g.fillStyle = "rgba(255,201,53,0.09)"; g.beginPath(); g.arc(X, Y, r, 0, 7); g.fill();
    g.setLineDash([8, 7]); g.strokeStyle = sel ? GOLD : "rgba(255,201,53,0.75)"; g.lineWidth = sel ? 3 : 2; g.stroke(); g.setLineDash([]);
    g.font = "22px 'Russo One', Arial, sans-serif"; g.fillStyle = GOLD; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("?", X, Y);
    A.picks.push({ id: p.id, x: X, y: Y, r: Math.max(24, Math.min(r, 60)) });
}
function drawTrack(t, col, w, dash = null) {
    const P = points(t);
    if (P.length < 2) return;
    g.setLineDash(dash || []); g.strokeStyle = col; g.lineWidth = w; g.lineJoin = "round"; g.lineCap = "round";
    g.beginPath(); P.forEach((p, i) => i ? g.lineTo(sx(p.x), sy(p.z)) : g.moveTo(sx(p.x), sy(p.z))); g.stroke(); g.setLineDash([]);
}
function plane(x, y, head, col) {
    g.save(); g.translate(x, y); g.rotate(head);
    g.fillStyle = col; g.strokeStyle = "#0b2236"; g.lineWidth = 2;
    g.beginPath(); g.moveTo(0, -13); g.lineTo(3, -4); g.lineTo(13, 0); g.lineTo(3, 2); g.lineTo(2.5, 8); g.lineTo(6, 11); g.lineTo(-6, 11); g.lineTo(-2.5, 8); g.lineTo(-3, 2); g.lineTo(-13, 0); g.lineTo(-3, -4); g.closePath(); g.stroke(); g.fill();
    g.restore();
}
function grid() {
    const k = A.view.k, step = [500, 1000, 2000, 5000, 10000, 20000, 50000].find(v => v * k >= 90) || 50000;
    g.strokeStyle = "rgba(255,255,255,0.05)"; g.lineWidth = 1; g.beginPath();
    for (let x = Math.floor(wx(0) / step) * step; x <= wx(A.W); x += step) { g.moveTo(sx(x), 0); g.lineTo(sx(x), A.H); }
    for (let z = Math.floor(wz(0) / step) * step; z <= wz(A.H); z += step) { g.moveTo(0, sy(z)); g.lineTo(A.W, sy(z)); }
    g.stroke();
}
// The big islands' neighbourhoods (data/isleview.js mark.hood): a name in the middle of each whose islands all lie within
// HOOD metres of that middle, where no other words are
const HOOD = 20000;
function hoods(places) {
    const by = {}, shores = places.filter(isBig).map(p => { const r = isleR(p.pl) * 0.8, X = sx(p.pl.x), Y = sy(p.pl.z); return [X - r, Y - r, X + r, Y + r]; });
    for (const p of places) if (isBig(p) && markOf(p.pl).hood) (by[markOf(p.pl).hood] ||= []).push(p.pl);
    g.font = "700 14px Barlow, Arial, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = "rgba(190,220,240,0.5)";
    for (const [name, l] of Object.entries(by)) {
        const x = l.reduce((a, p) => a + p.x, 0) / l.length, z = l.reduce((a, p) => a + p.z, 0) / l.length;
        if (l.length < 2 || l.some(p => Math.hypot(p.x - x, p.z - z) > HOOD)) continue;
        const t = name.toUpperCase(), w = g.measureText(t).width / 2 + 4;
        // in the middle of its islands, or else just beside them
        const top = Math.min(...l.map(p => sy(p.z - p.epic.D.R))), low = Math.max(...l.map(p => sy(p.z + p.epic.D.R)));
        const left = Math.min(...l.map(p => sx(p.x - p.epic.D.R))), right = Math.max(...l.map(p => sx(p.x + p.epic.D.R)));
        for (const [X, Y] of [[sx(x), sy(z)], [sx(x), top - 12], [sx(x), low + 14], [right + w, sy(z)], [left - w, sy(z)]]) {
            const box = [X - w, Y - 9, X + w, Y + 9];
            if (box[0] < 2 || box[2] > A.W - 2 || box[1] < 70 || [...labels, ...shores].some(b => b[0] < box[2] && b[2] > box[0] && b[1] < box[3] && b[3] > box[1])) continue;
            labels.push(box); g.fillText(t, X, Y);
            break;
        }
    }
}
// the whole map, into the canvas as it is sized now
function draw() {
    if (!A.model) return;
    const W = A.W, H = A.H, o = origin(), opts = A.opts || {};
    g.setTransform(A.dpr, 0, 0, A.dpr, 0, 0);
    A.picks = []; labels = [];
    const bg = g.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, Math.max(W, H) * 0.75);
    bg.addColorStop(0, "#15496b"); bg.addColorStop(1, "#0d3350");
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    grid();
    const places = A.model.places;
    for (const p of places) if (p.lv >= SIGHTED) drawPlace(p, o);
    if (layer("tracks")) {
        save.tracks.forEach(t => { if (t.no !== A.track) drawTrack(t, t.kind === "piloted" ? "rgba(255,255,255,0.5)" : "rgba(127,224,255,0.7)", 2, t.kind === "piloted" ? null : [4, 6]); });
        if (opts.mode === "flight" && liveTrack) drawTrack(liveTrack, CORAL, 3);
    }
    const tr = A.track && save.tracks.find(t => t.no === A.track);
    if (tr) { drawTrack(tr, "rgba(6,20,32,0.7)", 7); drawTrack(tr, GOLD, 3.5); const P = points(tr), a = P[0], b = P[P.length - 1]; g.fillStyle = HERE; g.beginPath(); g.arc(sx(a.x), sy(a.z), 6, 0, 7); g.fill(); g.fillStyle = tr.out === "crashed" ? CORAL : GOLD; g.beginPath(); g.arc(sx(b.x), sy(b.z), 6, 0, 7); g.fill(); }
    // the repositions: dashed between the two strips, drawn apart from the piloted tracks
    if (layer("tracks")) for (const m of save.moves || []) {
        const a = byId(m.from), b = byId(m.to);
        if (!a || !b || !a.rw || !b.rw || !!a.gen !== genSide() || !!b.gen !== genSide() || !Number.isFinite(a.rw.x + b.rw.x)) continue;
        g.setLineDash([4, 6]); g.strokeStyle = "rgba(255,201,53,0.55)"; g.lineWidth = 2; g.beginPath(); g.moveTo(sx(a.rw.x), sy(a.rw.z)); g.lineTo(sx(b.rw.x), sy(b.rw.z)); g.stroke(); g.setLineDash([]);
    }
    drawFog();
    for (const p of places) if (p.lead) drawLead(p);
    // the big islands' signs, over everything of the sea; what has been found on them over the signs
    for (const p of places) if (isBig(p) && isleR(p.pl) < NEAR) drawSign(p.pl, sx(p.pl.x), sy(p.pl.z), signR(p.pl));
    for (const p of places) if (p.lv >= CHARTED && p.pl.epic && !p.pl.sub) drawFinds(p.pl.epic, A.view.k);
    // the aircraft's range from here
    if (layer("range")) { g.setLineDash([3, 7]); g.strokeStyle = "rgba(127,224,255,0.55)"; g.lineWidth = 2; g.beginPath(); g.arc(sx(o.x), sy(o.z), rangeEst() * A.view.k, 0, 7); g.stroke(); g.setLineDash([]); }
    // the next leg: from here to the target, as far as it is known
    const t = opts.target && opts.target(), ta = t && aim(save, t);
    if (ta && !(o.here && o.here === t)) {
        g.setLineDash([9, 7]); g.strokeStyle = GOLD; g.lineWidth = 2.5; g.beginPath(); g.moveTo(sx(o.x), sy(o.z)); g.lineTo(sx(ta.x), sy(ta.z)); g.stroke(); g.setLineDash([]);
        // showers along it, from the leg's forecast
        if (layer("hazards") && o.here) { const fc = forecast(t); if (WEATHER[fc.kind].nCells) for (const f of [0.35, 0.65]) glyph("rain", sx(o.x + (ta.x - o.x) * f), sy(o.z + (ta.z - o.z) * f) - 8, 0.9); }
    }
    // deliveries: where the load aboard goes
    if (layer("missions")) {
        const mark = (id, col, big) => { const pl = byId(placeId(id)); if (!pl || level(save, id) < CHARTED) return; const x = sx(pl.rw.x), y = sy(pl.rw.z) - Math.max(14, pl.R * A.view.k) - 6, r = big ? 8 : 6; g.fillStyle = col; g.strokeStyle = "#0b2236"; g.lineWidth = 2; g.beginPath(); g.moveTo(x, y - r); g.lineTo(x + r, y); g.lineTo(x, y + r); g.lineTo(x - r, y); g.closePath(); g.stroke(); g.fill(); };
        if (save.job) mark(save.job.to, CYAN, true);
    }
    // weather: the prevailing wind at every charted place; in flight the wind where the aircraft is
    if (layer("weather")) {
        for (const p of places) if (p.lv >= CHARTED && p.pl.rw && !isDot(p) && !p.pl.sub) arrow(sx(p.pl.x) - p.pl.R * A.view.k - 16, sy(p.pl.z), p.pl.wind0.from, 22, "rgba(127,224,255,0.9)");
    }
    // services, known once landed: a letter for each facility
    if (layer("services")) for (const p of places) if (p.lv === VISITED && p.pl.rw && !isDot(p)) {
        const f = facilitiesAt(p.pl), x0 = sx(p.pl.x) - f.length * 8, y = sy(p.pl.z) + Math.max(14, p.pl.R * A.view.k) + 22;
        f.forEach((id, i) => { g.fillStyle = "rgba(125,255,154,0.85)"; g.beginPath(); g.arc(x0 + 8 + i * 16, y, 7, 0, 7); g.fill(); g.fillStyle = "#0b2236"; g.font = "700 10px Barlow, Arial, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(FACILITIES[id].name[0], x0 + 8 + i * 16, y + 0.5); });
    }
    // your strips (src/bases.js): a gold flag on each, the home base a gold house with its label
    if (layer("ownership")) for (const p of places) {
        const pl = p.pl;
        if (!pl.rw || !owns(save, pl.rw.id)) continue;
        const r = Math.max(10, pl.R * A.view.k * 0.6), x = sx(pl.x) + r + 12, y = sy(pl.z) + r + 12, home = save.home === pl.rw.id;
        glyph(home ? "home" : "base", x, y, 1.1);
        if (home) label("Home base", x, y + 12, { size: 11, col: GOLD, below: true });
    }
    // the aircraft (or the strip the hub is on) keeps its room: no name is put over it
    labels.push([sx(o.x) - 15, sy(o.z) - 15, sx(o.x) + 15, sy(o.z) + 15]);
    if (A.spot) labels.push([sx(A.spot.x) - 14, sy(A.spot.z) - 14, sx(A.spot.x) + 14, sy(A.spot.z) + 14]);
    if (o.plane) label("You", sx(o.x), sy(o.z) + 14, { size: 12, col: HERE, below: true, force: true });
    // names: the picked one, the one pointed at, here, the target, then the big islands, then the rest as room allows
    const rank = p => p.id === A.sel ? 5 : p.id === A.hover ? 4 : p.pl === (o.here || null) ? 3 : named(p.id, o, t) ? 2 : isBig(p) ? 1 : 0;
    const order = places.slice().sort((a, b) => rank(b) - rank(a) || b.lv - a.lv);
    for (const p of places) if (isBig(p) && isleR(p.pl) < NEAR) { const r = signR(p.pl), x = sx(p.pl.x), y = sy(p.pl.z); labels.push([x - r, y - r, x + r, y + r]); }
    for (const p of order) {
        const pl = p.pl, out = p.lv >= CHARTED && isDot(p) ? 8 : Math.max(10, pl.R * A.view.k), y = p.area ? sy(p.area.z) - Math.max(16, p.area.r * A.view.k) - 2 : sy(pl.z) - out - 4, x = p.area ? sx(p.area.x) : sx(pl.x);
        const must = p.id === A.sel || p.id === A.hover;
        if (pl.sub && isleR(pl) < NEAR && p.id !== A.sel) continue;
        if (isBig(p)) bigLabel(p);
        else if (!p.lead && isDot(p) && !named(p.id, o, t)) continue;
        else if (p.lv >= CHARTED && !pl.name && !must && A.view.k < 0.02) continue;   // (the islets, once there is room)
        else if (p.lv >= CHARTED && layer("strips")) label(pl.name || "Islet", x, y, { force: must, col: p.lv === VISITED ? "#fff" : "#e8f2ff" });
        else if (p.lv === SIGHTED) label(pl.rw ? "Uncharted" : "Islet", x, y, { size: 12, col: "rgba(255,255,255,0.75)" });
        else if (p.lead) label(pl.gen ? "Rumoured settlement" : "Rumoured island", x, y, { size: 12, col: GOLD, force: p.id === A.sel });
    }
    // the neighbourhoods' names, very quietly, where their islands do lie together
    hoods(places);
    // the others, flying together (net/view.js)
    for (const d of DOTS) if (d.hx !== null) {
        const x = sx(d.hx), y = sy(d.hz);
        g.fillStyle = "#6fe7a0"; g.strokeStyle = "#0b2236"; g.lineWidth = 2; g.beginPath(); g.arc(x, y, 5, 0, 7); g.stroke(); g.fill();
        if (A.view.k > 0.01) label(nameText(d.name), x, y + 7, { size: 11, col: "#6fe7a0", below: true });
    }
    // where the map is seen from: the aircraft, or the strip the hub is on
    if (o.plane) { const f = new st.pos.constructor(0, 0, -1).applyQuaternion(st.q); plane(sx(o.x), sy(o.z), Math.atan2(f.x, -f.z), "#fff"); }
    else { g.strokeStyle = HERE; g.lineWidth = 3; g.beginPath(); g.arc(sx(o.x), sy(o.z), 11, 0, 7); g.stroke(); g.fillStyle = HERE; g.beginPath(); g.arc(sx(o.x), sy(o.z), 4, 0, 7); g.fill(); }
    // developer mode: the point picked to teleport to
    if (A.spot && cvNow === cv) {
        const x = sx(A.spot.x), y = sy(A.spot.z);
        for (const [col, w] of [["#0b2236", 6], [CORAL, 3]]) { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.arc(x, y, 9, 0, 7); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { g.moveTo(x + a * 5, y + b * 5); g.lineTo(x + a * 15, y + b * 15); } g.stroke(); }
    }
    if (cvNow === cv) scaleBar();
}
function scaleBar() {
    const km = [0.5, 1, 2, 5, 10, 20, 50].find(v => v * 1000 * A.view.k >= 60) || 50, el = $("mapScale");
    el.style.setProperty("--w", Math.round(km * 1000 * A.view.k) + "px");
    el.lastChild.textContent = (km < 1 ? km * 1000 + " m" : km + " km");
}

// ---------- the panel ----------
const km = d => (d / 1000).toFixed(1);
const head = d => String(Math.round(d)).padStart(3, "0") + "°";
const fact = (k, v) => `<div><span>${k}</span><b>${v}</b></div>`;
const hrs = h => `${String(Math.floor(h)).padStart(2, "0")}:${String(Math.round(h % 1 * 60) % 60).padStart(2, "0")}`;
const placeName = id => { const pl = byId(placeId(id)); return !pl ? "somewhere" : level(save, id) >= CHARTED ? pl.name : pl.rw ? "an uncharted strip" : "an islet"; };
const windWords = w => `from ${head(((w.from * 180 / Math.PI) % 360 + 360) % 360)} at ${Math.round(w.spd * 1.944)} kt`;
// What the panel says of a place: only what is known (the rule the tests check). An unknown place with a lead gives
// no name, no runway and no services; a sighted one its rough size and where it lies; a charted one its name, runway,
// approach and prevailing wind; a visited one its services and visits too.
export function sheetHtml(id) {
    const p = placeById(id) || (() => { const pl = byId(placeId(id)); return pl && entry(pl); })();
    // a place the player knows nothing of has no panel
    if (!p || (p.lv === UNKNOWN && !p.lead)) return "";
    const pl = p.pl, o = origin(), opts = A.opts || {}, here = o.here && o.here.id === pl.id;
    const at = p.area || (p.lv >= CHARTED && pl.rw ? pl.rw : pl), d = Math.hypot(at.x - o.x, at.z - o.z), brg = bearing(o.x, o.z, at.x, at.z);
    const state = here ? "here" : p.lead ? "lead" : p.known === UNKNOWN ? "unknown" : STATES[p.known];
    const BADGE = { here: "You are here", lead: "Rumour", sighted: "Sighted", charted: "Charted", visited: "Visited", unknown: "Not found yet" };
    const unknown = "<i>unknown</i>";
    let title, sub = "", facts = [], notes = [];
    const where = here ? "" : fact("Distance", p.lead ? `about ${Math.max(1, Math.round(d / 1000))} km ${compass(brg)}` : p.lv === SIGHTED ? `${km(d)} km ${compass(brg)}` : `${km(d)} km on ${head(brg)}`);
    if (p.lead) {
        const L = leadOf(save, pl.id);
        title = pl.gen ? "Rumoured settlement" : pl.rw ? (pl.easy ? "Rumoured islet" : "Rumoured island") : "Rumoured islet";
        notes.push(`Pilots at ${L && L.from ? placeName(L.from) : "the strips"} talk of ${pl.gen ? "a settlement with an airstrip" : pl.easy ? "a small island with a strip" : "an island with an airstrip"} somewhere in the circle on the map.`);
        facts = [where, fact("Where", `within about ${km(p.area.r)} km of the circle's middle`), fact(FREE ? "Name, runway" : "Name, runway, services", unknown)];
        notes.push("Fly into the circle to sight it, then low over it to chart its strip.");
    } else if (p.lv === SIGHTED) {
        title = pl.gen ? "Uncharted settlement" : pl.rw ? (pl.easy ? "Uncharted islet" : "Uncharted island") : "Islet";
        facts = [where, fact("Size", `about ${km(pl.R * 2)} km across`), fact("Runway", pl.rw ? "not charted" : "none seen"), fact(FREE ? "Name" : "Name, services", unknown)];
        notes.push(`Seen from afar. Fly within ${km(CHART.near)} km of its coast, below ${Math.round(CHART.maxAlt * 3.28 / 100) * 100} ft, for ${CHART.hold} s to chart it.`);
    } else {
        title = pl.name || "Islet";
        sub = pl.sub ? `a strip on ${pl.epic.main.name}` : pl.epic ? pl.epic.D.blurb : pl.gen ? `${pl.tierName.toLowerCase()}, ${pl.family} land` : pl.rw ? (pl.easy ? "practice strip" : TYPE_NAMES[pl.type] ? `${TYPE_NAMES[pl.type]} island` : "island") : "islet";
        // a few rows: how far (and how long), the runway in one line, the wind, the approach, the services
        if (!here && pl.rw) facts.push(fact("Distance", `${km(d)} km on ${head(brg)} · about ${Math.max(1, Math.round(d / 46 / 60))} min`));
        else if (!here) facts.push(where);
        if (pl.rw) {
            const rw = pl.rw, s = landingSense(pl, o.x, o.z);
            facts.push(fact("Runway", `${Math.round(rw.len)} m ${(SURF[rw.surf] || SURF.paved).name} · ${rwyNum(pl, 1)}/${rwyNum(pl, -1)} · ${Math.abs(rw.slope || 0) >= 0.005 ? `${Math.abs(rw.slope * 100).toFixed(1)}% slope` : "level"}`), fact("Wind", `usually ${windWords(pl.wind0)}`));
            const hz = [Math.abs(rw.slope || 0) >= 0.01 && "sloping strip: land uphill", pl.plateau && "clifftop strip: no undershoot", pl.cone && "volcano beside the strip", rw.oneWay && "one way in, one way out", rw.surf !== "paved" && `${rw.surf} surface: longer runs`].filter(Boolean);
            facts.push(fact("Approach", hz.length ? hz.join("; ") : "no hazards known"));
            if (p.lv === VISITED) {
                const f = facilitiesAt(pl).map(x => FACILITIES[x].name), n = save.tracks.filter(t => t.to === rw.id).length;
                if (!FREE) facts.push(fact("Services", f.length ? f.join(", ") : "none"));
                facts.push(fact("Flights here", n ? `${n} in the log` : "none yet"));
            } else if (!FREE) facts.push(fact("Services", "unknown until you land"));
            if (!FREE && owns(save, rw.id)) { const y = yieldOf(pl, fixesOf(save, rw.id)); facts.push(fact("Yours", `${save.home === rw.id ? "home base · " : ""}${y.net < 0 ? "−" : "+"}${Math.abs(y.net)} a delivery`)); }
            // an authored island's hidden things: how many, those found, and hints of the next (src/finds.js)
            if (pl.epic && !pl.sub) facts.push(...secrets(pl.epic));
            if (!here) notes.push(`Landing on runway ${rwyNum(pl, s)} from here.`);
        }
    }
    // the actions: in the hub, fly there next (a charted strip with what a load pays there; an uncharted one to explore,
    // for no pay); in flight the map is read only
    const acts = [], t = opts.target && opts.target(), isNext = t && t.id === pl.id;
    if (opts.mode === "hub" && pl.rw && !here && (p.known !== UNKNOWN || isLead(save, pl.id))) {
        if (p.known >= CHARTED) {
            const D = difficulty(pl), n = save.job && save.dest === pl.rw.id ? save.job.crates : suggestLoad(o.here), q = payFor(o.here, pl, n);
            facts.push(fact("Landing", `${D.level} of 5 · ${D.name}${D.why.length ? ": " + D.why.join(", ") : ""}`), fact("Pays", n ? `${q.total} coins for ${n * CRATE} kg` : "nothing without a load"));
        }
        if (save.dest === pl.rw.id) { notes.push(save.job ? `Your destination: ${save.job.crates * CRATE} kg aboard for it.` : "Your destination."); acts.push(`<button class="alt" data-act="clear">Clear destination</button>`); }
        else acts.push(`<button class="main" data-act="dest">${p.known >= CHARTED ? "Fly here" : "Explore here"}</button>`);
        if (p.known < CHARTED) notes.push("Not charted yet: no cargo goes there, so the flight pays nothing but what you find.");
    } else if (opts.mode === "flight" && isNext) notes.push("Your destination on this flight.");
    // free flying: a strip known on the chart can be the next start, and any place with one the way to be guided
    if (FREE && pl.rw && (p.known !== UNKNOWN || isLead(save, pl.id))) {
        if (opts.onStart && p.known >= CHARTED) acts.push(`<button class="main" data-act="start">Start from here</button>`);
        if (save.dest === pl.rw.id) acts.push(`<button class="alt" data-act="clear">Stop guiding me</button>`);
        else if (opts.onDest && !here && !isNext) acts.push(`<button class="alt" data-act="dest">Guide me there</button>`);
    }
    // a strip you own: reposition there, from the hub of another of yours (src/bases.js)
    if (!FREE && pl.rw && !here && owns(save, pl.rw.id)) {
        const c = opts.mode === "hub" && o.here ? canMove(save, o.here, pl.rw.id, true) : null;
        if (c && c.ok) acts.push(`<button class="alt" data-act="move">Reposition · ${c.q.cost}</button>`);
        else notes.push(opts.mode === "hub" && c ? `Reposition: ${c.why}` : "Yours: reposition here from the hub of another strip you own.");
    }
    // developer mode: the teleports, above the rest (an authored island's list of hidden things is long)
    const tp = [];
    if (devMode()) {
        if (pl.rw && !here) tp.push(`<button class="alt" data-act="tpstrip">Teleport to the strip</button>`);
        tp.push(`<button class="alt" data-act="tpair">${A.spot ? "Teleport to the spot tapped" : "Teleport above it"}</button>`);
    }
    return `<div class="dest map"><div class="mhead"><h3>${title}${sub ? `<small>${sub}</small>` : ""}</h3><span class="badge b-${state}">${BADGE[state]}</span><button class="mbtn x" data-act="unsel" aria-label="Close the panel">✕</button></div>${tp.length ? `<div class="row">${tp.join("")}</div>` : ""}
        <div class="facts">${facts.join("")}</div>${notes.map(n => `<p class="note">${n}</p>`).join("")}${acts.length ? `<div class="row">${acts.join("")}</div>` : ""}</div>`;
}
// ---------- developer mode: a point of the map to teleport to ----------
// a point (x, z) of the map on the planet: the map is in the home frame, or far round the planet in the aircraft's own
const unitAt = (x, z) => (A.opts || {}).mode === "flight" && !toHome(st.pos.x, st.pos.z) ? wframe.toUnit(x, z) : homeFrame.toUnit(x, z);
export function spotHtml({ x, z }) {
    const o = origin(), u = unitAt(x, z), h = groundOver(u), ll = latLon(u), deg = (v, a, b) => `${Math.abs(v).toFixed(2)}° ${v < 0 ? b : a}`;
    return `<div class="dest map"><div class="mhead"><h3>${h > 0 ? "Land" : "Open sea"}<small>${deg(ll.lat, "N", "S")}, ${deg(ll.lon, "E", "W")}</small></h3><button class="mbtn x" data-act="unsel" aria-label="Close the panel">✕</button></div>
        <div class="facts">${fact("Distance", `${km(Math.hypot(x - o.x, z - o.z))} km on ${head(bearing(o.x, o.z, x, z))}`)}${h > 0 ? fact("Ground", `${Math.round(h)} m high`) : ""}</div>
        <p class="note">You arrive in the air, flying level, clear of the hills.</p><div class="row"><button class="main" data-act="tpair">Teleport here</button></div></div>`;
}
function secrets(isle) {
    const F = isle.D.finds, got = foundOf(save, isle), H = hints(save, isle);
    if (!F.length) return [];
    if (devMode()) return [fact("Hidden things", `${got.length} of ${F.length} found`), ...F.map(f => `<div class="find${got.includes(f) ? "" : " hint"}"><span>${got.includes(f) ? "★" : "☆"} ${f.name}</span><b>${f.text}</b></div>`)];
    return [fact("Hidden things", `${got.length} of ${F.length} found`), ...got.map(f => `<div class="find"><span>★ ${f.name}</span><b>${f.text}</b></div>`), ...H.map(f => `<div class="find hint"><span>?</span><b><i>${f.hint}</i></b></div>`)];
}
// a flight from the log: where it went, in what, in what weather, how it ended, what it found
export function trackHtml(no) {
    const t = save.tracks.find(x => x.no === no);
    if (!t) return "";
    const found = (t.found || []).map(placeName);
    return `<div class="dest map"><div class="mhead"><h3>Flight ${t.no}<small>${t.kind === "piloted" ? "piloted" : "fast travel"}</small></h3><span class="badge b-${t.out}">${OUTCOMES[t.out] || t.out}</span><button class="mbtn x" data-act="unsel" aria-label="Close the panel">✕</button></div>
        <div class="facts">${fact("From", placeName(t.from))}${fact("To", t.to ? placeName(t.to) : "nowhere")}${fact("Flown", `${t.km} km in ${Math.max(1, Math.round(t.s / 60))} min`)}${fact("Aircraft", (AC[t.ac] || {}).name || "unknown")}${fact("Weather", t.wx ? (WEATHER[t.wx] || { name: t.wx }).name : "unknown")}${t.hr !== null ? fact("Left at", hrs(t.hr)) : ""}${FREE ? "" : fact("Carrying", t.job || "nothing")}${fact("Found", found.length ? found.join(", ") : "nothing new")}</div></div>`;
}
function sheetBox() {
    const el = $("mapSheet"), portrait = A.H > A.W;
    return { portrait, w: portrait ? A.W : Math.min(380, A.W * 0.44), h: portrait ? Math.min(A.H * 0.62, el.offsetHeight || A.H * 0.4) : A.H };
}
// free flying's list of places beside the map, while nothing on it is picked: folded to its heading on a phone and on a
// short screen until asked for
const listOpen = () => A.listOpen ?? (A.W >= A.H && A.H >= 500);
function placesHtml() {
    if (!FREE || !(A.opts || {}).onStart) return "";
    // (the heading says where the start is: the place chosen in the chooser, or where the aircraft stood)
    const open = listOpen(), gen = genSide(), chosen = A.opts.here || islandOf(save.at), plane = A.opts.plane || save.plane;
    return `<button type="button" class="lhead" data-act="fold" aria-expanded="${open}">${signSvg(chosen)}<span><i>Start from</i><b>${words(chosen, plane)[0]}</b></span><svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></button>${open ? `<div class="startlist">${listHtml({ at: chosen.rw.id, plane, fold: A.smalls, only: is => !!is.gen === gen })}</div>` : ""}`;
}
function sheet() {
    const el = $("mapSheet"), own = A.track ? trackHtml(A.track) : A.sel ? sheetHtml(A.sel) : A.spot ? spotHtml(A.spot) : "", html = own || placesHtml(), list = !own && !!html;
    el.innerHTML = html;
    el.hidden = !html;
    el.classList.toggle("list", list);
    el.classList.toggle("folded", list && !listOpen());
    const d = list && el.querySelector("details");
    if (d) d.addEventListener("toggle", () => { A.smalls = d.open; });
    // (the zoom buttons and the foot keep clear of the panel)
    pMap.classList.toggle("sheet", !!own || (list && (listOpen() || A.H > A.W)));
    pMap.classList.toggle("listing", list);
    pMap.style.setProperty("--sheetH", (html ? el.offsetHeight : 0) + "px");
}
export function select(id, { center = false, spot = null } = {}) {
    A.sel = id; A.track = null; A.spot = spot;
    sheet();
    const p = id && placeById(id);
    if (p && center) { const a = p.area || p.pl; focusOn(a.x, a.z, Math.max(3000, (a.r || a.R) * 2.5)); }
    draw();
}
export function selectTrack(no) {
    A.track = no; A.sel = null; A.spot = null;
    sheet();
    const t = save.tracks.find(x => x.no === no);
    if (t) { const P = points(t); let b = [Infinity, Infinity, -Infinity, -Infinity]; for (const p of P) b = [Math.min(b[0], p.x), Math.min(b[1], p.z), Math.max(b[2], p.x), Math.max(b[3], p.z)]; frame(b[0] - 1500, b[1] - 1500, b[2] + 1500, b[3] + 1500); }
    draw();
}

// ---------- the controls ----------
function size() {
    const r = cv.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1);
    A.W = Math.max(1, Math.round(r.width)); A.H = Math.max(1, Math.round(r.height)); A.dpr = dpr;
    cv.width = Math.round(A.W * dpr); cv.height = Math.round(A.H * dpr);
}
function counts() {
    const n = tally(save), dev = devMode();
    $("mapWorld").hidden = !dev; $("mapLegend").hidden = dev;
    $("mapCount").textContent = `${dev ? "Developer mode: everything shown · " : ""}${n.visited} visited · ${n.charted} charted · ${n.sighted} sighted · ${n.leads} ${n.leads === 1 ? "lead" : "leads"}`;
    const o = A.opts || {}, notes = [];
    if (dev && !A.spot && !A.sel) notes.push("Tap anywhere to teleport there. The globe opens the whole planet.");
    if (isNight()) notes.push("Night: islands are harder to see, so sighting ranges are shorter. The strips are lit.");
    const t = o.target && o.target();
    if (t && o.mode === "hub" && layer("weather")) { const fc = forecast(t); notes.push(`Forecast for the next leg: ${WEATHER[fc.kind].name}, wind ${windWords(fc.wind)}.`); }
    if (o.mode === "flight" && layer("weather")) notes.push(`Wind here ${windWords({ from: (A.opts.wind || {}).from || 0, spd: (A.opts.wind || {}).spd || 0 })}.`);
    $("mapNote").innerHTML = notes.map(n => `<span>${n}</span>`).join("");
}
function layersHtml() {
    return LAYERS.filter(shown).map(l => `<label><input type="checkbox" data-layer="${l.id}" ${l.on ? "checked" : ""}><span><b>${l.label}</b><i>${l.note}</i></span></label>`).join("");
}
export function zoomBy(f, px = A.W / 2, py = A.H / 2) {
    const x = wx(px), z = wz(py);
    A.view.k = clamp(A.view.k * f, KMIN, KMAX);
    A.view.cx = x - (px - A.W / 2) / A.view.k; A.view.cz = z - (py - A.H / 2) / A.view.k;
    draw();
}
// Open the map. opts: mode "hub" (on a strip: here is the strip; a destination can be picked) or "flight" (from the
// pause menu: read only, with the flight so far); target(): where the next leg goes; sel: a place to show; track: a
// flight from the log to show; onDest(id) / onClearDest() / onClose(): what the hub does about the panel's buttons and
// the map closing.
export function openAtlas(opts = {}) {
    A.opts = opts; A.open = true; A.sel = null; A.track = null; A.spot = null; A.hover = null; A.listOpen = null; A.smalls = false;
    // the key press that opened the map (M in flight) must not also close it, whichever listener hears it first
    A.openedBy = window.event || null;
    pMap.classList.add("on"); pMap.setAttribute("aria-hidden", "false");
    $("mapLayers").hidden = true; $("mapLayers").innerHTML = layersHtml();
    size();
    $("mapTitle").firstElementChild.textContent = genSide() ? "Chart · the mainland" : "Chart · home archipelago";
    // free flying: a chart shows one side of the ocean, so one button starts from the other
    const over = FREE && opts.onStart ? genSide() ? island(0) : FD.gateway : null;
    $("mapOver").hidden = !over;
    if (over) { $("mapOver").textContent = over.gen ? `To the mainland: ${over.name}` : `To the islands: ${over.name}`; $("mapOver").onclick = () => leave(() => opts.onStart(over.rw.id)); }
    buildModel(); buildFog();
    counts(); sheet();
    fitAll();
    if (opts.track || opts.sel) $("mapNote").textContent = "";
    if (opts.track) selectTrack(opts.track);
    else if (opts.sel) select(placeId(opts.sel) || opts.sel, { center: true });
    else draw();
}
export function closeAtlas() {
    if (!A.open) return;
    A.open = false; pMap.classList.remove("on"); pMap.setAttribute("aria-hidden", "true");
    const cb = A.opts && A.opts.onClose;
    A.opts = null;
    if (cb) cb();
}
// what the map knows now (after a panel's button changed it): built again and drawn
function refresh() { buildModel(); buildFog(); counts(); sheet(); draw(); }

// the nearest place (or track) to a point on the screen, within reach of a finger
// the place under a point of the screen: a strip on an island before the island, a big island's sign before a dot
function under(px, py) {
    let best = null, bd = Infinity;
    for (const q of A.picks) {
        const d = Math.hypot(q.x - px, q.y - py);
        if (d > q.r) continue;
        const score = q.sub && d < 30 ? -1 : q.big && d < 22 ? d / 100 : d / q.r;
        if (score < bd) { bd = score; best = q.id; }
    }
    return best;
}
export function pick(px, py) {
    const best = under(px, py);
    const spot = devMode() ? { x: wx(px), z: wz(py) } : null;
    if (best) { select(best, { spot }); return counts(); }
    if (layer("tracks")) {
        let tb = null, td = 16;
        for (const t of save.tracks) {
            const P = points(t);
            for (let i = 1; i < P.length; i++) {
                const ax = sx(P[i - 1].x), ay = sy(P[i - 1].z), bx = sx(P[i].x), by = sy(P[i].z), L = (bx - ax) ** 2 + (by - ay) ** 2;
                const u = L ? clamp(((px - ax) * (bx - ax) + (py - ay) * (by - ay)) / L, 0, 1) : 0, d = Math.hypot(ax + (bx - ax) * u - px, ay + (by - ay) * u - py);
                if (d < td) { td = d; tb = t.no; }
            }
        }
        if (tb) return selectTrack(tb);
    }
    if (spot || A.sel || A.track) { A.sel = null; A.track = null; A.spot = spot; sheet(); counts(); draw(); }
}
// pointers: one drags the map, two pinch it (and drag it by their middle); a short press that hardly moves is a tap
const ptr = new Map();
let gest = null;
const local = e => { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
function pinchStart() {
    const [a, b] = [...ptr.values()], mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
    gest = { pinch: true, tap: false, d0: Math.max(10, Math.hypot(a.x - b.x, a.y - b.y)), k0: A.view.k, wx0: wx(mx), wz0: wz(my) };
}
cv.addEventListener("pointerdown", e => {
    try { cv.setPointerCapture(e.pointerId); } catch (_) {}
    const p = local(e);
    ptr.set(e.pointerId, p);
    if (ptr.size === 1) gest = { tap: true, x0: p.x, y0: p.y, t0: performance.now(), last: p };
    else if (ptr.size === 2) pinchStart();
    e.preventDefault();
});
// a mouse pointing at a place: its name, and it is marked
function point(id) {
    if (id === A.hover) return;
    A.hover = id; cv.style.cursor = id ? "pointer" : "";
    draw();
}
cv.addEventListener("pointerleave", () => { if (A.open) point(null); });
cv.addEventListener("pointermove", e => {
    if (e.pointerType === "mouse" && !ptr.size) { const q = local(e); return point(under(q.x, q.y)); }
    if (!ptr.has(e.pointerId) || !gest) return;
    const p = local(e);
    ptr.set(e.pointerId, p);
    if (gest.pinch && ptr.size >= 2) {
        const [a, b] = [...ptr.values()], mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
        A.view.k = clamp(gest.k0 * Math.hypot(a.x - b.x, a.y - b.y) / gest.d0, KMIN, KMAX);
        A.view.cx = gest.wx0 - (mx - A.W / 2) / A.view.k; A.view.cz = gest.wz0 - (my - A.H / 2) / A.view.k;
        draw();
    } else if (!gest.pinch) {
        if (Math.hypot(p.x - gest.x0, p.y - gest.y0) > 8) gest.tap = false;
        A.view.cx -= (p.x - gest.last.x) / A.view.k; A.view.cz -= (p.y - gest.last.y) / A.view.k;
        gest.last = p;
        draw();
    }
});
const up = e => {
    if (!ptr.has(e.pointerId)) return;
    const p = local(e);
    ptr.delete(e.pointerId);
    if (gest && gest.tap && ptr.size === 0 && performance.now() - gest.t0 < 600) pick(p.x, p.y);
    // a finger left after a pinch carries on dragging from where it is
    if (ptr.size === 1) { const q = [...ptr.values()][0]; gest = { tap: false, x0: q.x, y0: q.y, t0: 0, last: q }; }
    else if (!ptr.size) gest = null;
};
cv.addEventListener("pointerup", up);
cv.addEventListener("pointercancel", e => { ptr.delete(e.pointerId); if (!ptr.size) gest = null; });
cv.addEventListener("wheel", e => { e.preventDefault(); const p = local(e); zoomBy(Math.exp(-e.deltaY * 0.0015), p.x, p.y); }, { passive: false });
$("mapIn").onclick = () => zoomBy(1.6);
$("mapOut").onclick = () => zoomBy(1 / 1.6);
$("mapFit").onclick = () => { fitAll(); draw(); };
$("mapClose").onclick = closeAtlas;
$("mapLayersBtn").onclick = () => { const L = $("mapLayers"); L.hidden = !L.hidden; $("mapLayersBtn").setAttribute("aria-expanded", String(!L.hidden)); };
$("mapLayers").addEventListener("change", e => { const id = e.target.dataset.layer; if (!id) return; LAYERS.find(l => l.id === id).on = e.target.checked; counts(); draw(); });
$("mapSheet").addEventListener("click", e => {
    const row = e.target.closest("[data-start]");
    if (row) return choosePlace(byId(row.dataset.start));
    const b = e.target.closest("[data-act]"), act = b && b.dataset.act, o = A.opts || {}, pl = A.sel && byId(A.sel);
    if (!act) return;
    if (act === "fold") { A.listOpen = !listOpen(); sheet(); draw(); return $("mapSheet").querySelector(".lhead").focus({ preventScroll: true }); }
    if (act === "unsel") { A.sel = null; A.track = null; A.spot = null; sheet(); counts(); return draw(); }
    if (act === "tpstrip" && pl) return leave(() => teleportStrip(pl));
    if (act === "tpair" && (A.spot || pl)) { const p = A.spot || pl, u = pl && pl.gen && !A.spot ? pl.u : unitAt(p.x, p.z); return leave(() => teleportAir(u)); }
    if (act === "start" && pl && o.onStart) return leave(() => o.onStart(pl.rw.id));
    if (act === "dest" && pl && o.onDest) { o.onDest(pl.rw.id); return refresh(); }
    if (act === "clear" && o.onClearDest) { o.onClearDest(); return refresh(); }
    if (act === "move" && pl && o.onMove) { o.onMove(pl.rw.id); return closeAtlas(); }
});
// a row of the list: the place picked on the map, brought into view if it was out of it, its panel offering the start
function choosePlace(is) {
    select(is.id);
    const r = room(), X = sx(is.x), Y = sy(is.z);
    if (X < r.x0 + 30 || X > r.x1 - 30 || Y < r.y0 + 30 || Y > r.y1 - 30) { A.view.cx += (X - (r.x0 + r.x1) / 2) / A.view.k; A.view.cz += (Y - (r.y0 + r.y1) / 2) / A.view.k; draw(); }
    $("mapSheet").querySelector('[data-act="start"], [data-act="dest"], [data-act="unsel"]').focus({ preventScroll: true });
}
// close the map for good, without going back to the hub it was opened from, and do go
function leave(go) { if (A.opts) A.opts.onClose = null; closeAtlas(); go(); }
// the whole planet (ui/geomap.js), where any point can be teleported to as well
$("mapWorld").onclick = () => import("./geomap.js").then(m => m.openGeoMap({ view: "planet", onTeleport: u => leave(() => teleportAir(u)) }));
addEventListener("keydown", e => {
    // (the whole planet over it has its own keys)
    const world = $("geomap");
    if (!A.open || e === A.openedBy || (world && world.style.display !== "none")) return;
    if (e.code === "Escape" || e.code === "KeyM") { e.stopImmediatePropagation(); closeAtlas(); }
    else if (e.code === "Equal" || e.code === "NumpadAdd") zoomBy(1.6);
    else if (e.code === "Minus" || e.code === "NumpadSubtract") zoomBy(1 / 1.6);
}, true);
addEventListener("resize", () => { if (A.open) { size(); sheet(); draw(); } });

// ---------- a small copy for the hub ----------
// the whole known map, fitted into another canvas (the hub's Map area), with no controls: tapping it opens the map
export function drawPreview(c, opts) {
    const keep = { opts: A.opts, view: { ...A.view }, W: A.W, H: A.H, dpr: A.dpr, hover: A.hover, sel: A.sel, track: A.track, spot: A.spot, model: A.model, picks: A.picks };
    const W = c.clientWidth || 300, H = Math.round(Math.min(260, Math.max(160, W * 0.56))), dpr = Math.min(2, devicePixelRatio || 1);
    c.style.height = H + "px"; c.width = Math.round(W * dpr); c.height = Math.round(H * dpr);
    Object.assign(A, { opts, W, H, dpr, hover: null, sel: null, track: null, spot: null });
    cvNow = c; g = c.getContext("2d");
    try { buildModel(); buildFog(); fitAll(); draw(); }
    finally { cvNow = cv; g = cv.getContext("2d"); Object.assign(A, keep); }
}
