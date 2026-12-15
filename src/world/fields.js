import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { SUN, scene } from "../render/graphics.js";
import { save } from "../progress.js";
import { atHome, frame, frameNo, fromHome, mapPoint, mapTurn } from "./origin.js";
import { RADIUS, homeFrame } from "./planet.js";
import { cellKey, cellsNear, frameOf, gateway as findGateway, houseModels, knownKey, put, site, sitesNear, village } from "./sites.js";
import { groundHeight } from "./height.js";
import { biomeAt, slowClimate } from "./biome.js";
import { setGenHooks } from "./islands.js";
import { leadOffset, setGenDiscovery } from "../discovery.js";
import { setGenAim } from "./delivery.js";
import { DETAIL, LAYOUT, LIT, STRIP, TIERS } from "../data/settlements.js";
import { FIX, fixesOf } from "../bases.js";
import { buildRunway, dropRunway, setGenRebuild } from "./airfield.js";
import { dropProps, mergedProps, placeOwner, propsKitArrived } from "./props.js";
import { TIERS as PTIERS } from "../data/scenery.js";
const _w = new THREE.Vector3();
import { kit, wantKit } from "./envkit.js";
import { airfieldReady } from "./scenery.js";
import { setGenRunways } from "./jobs.js";
import { papis, socks } from "./vegetation.js";
import { datan2, dcos, dsin, hash3, hypot, u01 } from "./dmath.js";
const dist3 = (a, b) => Math.sqrt((a[0] - b[0]) * (a[0] - b[0]) + (a[1] - b[1]) * (a[1] - b[1]) + (a[2] - b[2]) * (a[2] - b[2]));

// ---------- the generated world's settlements and airfields, in the game ----------
// docs/ARCHITECTURE.md ("Settlements and airfields"). world/sites.js says where the settlements are and what their
// strips are like (plain records, the same in the workers); this module makes them places the game knows:
//   - a place for each (placeFor): like an island (world/islands.js) to the hub, the map, the deliveries and discovery,
//     in the home frame (x, z, R, rw, wind0), with what it is (gen, tier, family, facilities) and its strip's unit
//     vector (u). byId() and landH() reach them through world/islands.js's hooks; discovery's rumours and the places
//     worth checking in flight through src/discovery.js's
//   - live(place): the same place in the frame the game is in now (world/origin.js), for everything that flies: the
//     beams, the approach, the wheels, the arrival. A home island away from the home frame is carried over too
//   - what stands there, built when the aircraft comes within BUILD m and dropped beyond DROP m (fieldsFrame): the
//     strip (world/airfield.js buildRunway, in a group of its own placed in the frame), the airfield's and the
//     settlement's Blender models (world/props.js, placed with the group), procedural houses until those have loaded
//   - the settlements round the aircraft, asked of a worker of their own (a tile worker: world/tileworker.js) so the
//     main thread never works them out in flight; the gateway (the ferry's destination from Home Key) the same way
const BUILD = 10000, DROP = 13000, NEAR_KM = 16, ASK_KM = 22, ASK_MOVE = 5000;
const GEN_N = 1e6;
export const FD = { places: new Map(), near: new Map(), list: [], gateway: null, gatewayKm: 0, asking: false, askAt: null, worker: null, failed: false, stats: { built: 0, asked: 0, known: 0 }, scanAt: null, scanNo: -1, kits: false };

// ---------- places ----------
// a settlement's strip and village in frame F: { x, z (the strip's middle), cx, cz (the place's middle), rw, wind }
function inFrame(s, F) {
    const S = frameOf(s), rw = s.rw, c = F.fromUnit(s.u), e = F.fromUnit(S.toUnit(rw.dx * 100, rw.dz * 100));
    const dl = hypot(e.x - c.x, e.z - c.z) || 1, dx = (e.x - c.x) / dl, dz = (e.z - c.z) / dl;
    const v = village(s), m = mid(s, v), mp = F.fromUnit(S.toUnit(m.a * rw.dx + m.c * rw.dz, m.a * rw.dz - m.c * rw.dx));
    const turn = F === S ? 0 : mapTurn(S, F, 0, 0);
    return { x: c.x, z: c.z, cx: mp.x, cz: mp.z, turn, rw: { id: s.strip, x: c.x, z: c.z, dx, dz, len: rw.len, hw: rw.hw, elev: rw.elev, slope: rw.slope, surf: rw.surf }, wind: { from: rw.wind.from - turn, spd: rw.wind.spd } };
}
// the middle of a place (between its strip and its houses) and its reach, in the strip's (along, across)
const mid = (s, v) => ({ a: v.a / 2, c: v.c / 2 });
const reachOf = (s, v) => Math.round(Math.max(s.rw.len / 2, hypot(v.a, v.c) / 2 + v.r) + 80);
// the place for a settlement's record (kept: the same object every time)
export function placeFor(s) {
    let pl = FD.places.get(s.key);
    if (pl) return pl;
    const a = homeFrame.anchor, far = s.u[0] * a[0] + s.u[1] * a[1] + s.u[2] * a[2] < 0.2;
    const H = far ? null : inFrame(s, homeFrame), T = TIERS[s.tier];
    pl = {
        id: s.id, gen: true, site: s, n: GEN_N + s.key, name: s.name, tier: s.tier, tierName: T.name, family: s.family, type: s.family,
        easy: false, islets: [], u: s.u, R: reachOf(s, village(s)), facilities: T.facilities.slice(),
        // in the home frame, where the map, the hub and the saves are (far round the planet: not on the map)
        x: H ? H.cx : NaN, z: H ? H.cz : NaN, rw: H ? H.rw : { id: s.strip, x: NaN, z: NaN, dx: 1, dz: 0, len: s.rw.len, hw: s.rw.hw, elev: s.rw.elev, slope: s.rw.slope, surf: s.rw.surf },
        wind0: H ? H.wind : s.rw.wind, wind: H ? H.wind : s.rw.wind,
    };
    FD.places.set(s.key, pl);
    return pl;
}
// where discovery's aim at place t (discovery.js aim(): in the home frame) is in the frame the game is in. A generated
// place is worked out from the place itself, which the home frame can't hold far from home: its strip once charted,
// its middle once sighted, its lead's area (the same offset from the place) while rumoured
export function aimHere(t, a) {
    if (!t || !t.gen) return fromHome(a.x, a.z);
    const L = live(t);
    if (a.known) return { x: L.rw.x, z: L.rw.z };
    if (!a.lead) return { x: L.x, z: L.z };
    const o = leadOffset(t.id);
    return { x: L.x + o.dx, z: L.z + o.dz };
}
// the place in cell (face, x, y), or null: worked out now if it isn't known (a save's places, an ID from the map)
export function placeOf(face, x, y) { const s = site(face, x, y); return s ? placeFor(s) : null; }

// ---------- the place in the frame the game is in ----------
const LIVE = new WeakMap();
export function live(is) {
    if (!is || (!is.gen && atHome())) return is;
    let L = LIVE.get(is);
    if (L && L.frameNo === frameNo) return L;
    if (is.gen) {
        const r = inFrame(is.site, frame);
        L = Object.assign(Object.create(is), { x: r.cx, z: r.cz, rw: r.rw, wind: r.wind, wind0: r.wind, frameNo, canon: is });
    } else {
        // a home island seen from another frame: its strip carried over
        const rw = is.rw, c = mapPoint(homeFrame, frame, rw.x, rw.z), e = mapPoint(homeFrame, frame, rw.x + rw.dx * 100, rw.z + rw.dz * 100), m = mapPoint(homeFrame, frame, is.x, is.z);
        const dl = hypot(e.x - c.x, e.z - c.z) || 1, turn = mapTurn(homeFrame, frame, rw.x, rw.z), w = is.wind || is.wind0;
        L = Object.assign(Object.create(is), { x: m.x, z: m.z, rw: Object.assign({}, rw, { x: c.x, z: c.z, dx: (e.x - c.x) / dl, dz: (e.z - c.z) / dl }), wind: w && { from: w.from - turn, spd: w.spd }, frameNo, canon: is });
    }
    LIVE.set(is, L);
    return L;
}
// the canonical place of a live one
export const canon = is => (is && is.canon) || is;

// ---------- the settlements round the aircraft ----------
// the worker that works them out (a tile worker: it answers settlement queries too)
let nextId = 1;
const waiting = new Map();
function worker() {
    if (FD.worker || FD.failed || typeof Worker === "undefined" || /[?&]noworkers\b/.test(location.search)) return FD.worker;
    try {
        const w = new Worker(new URL("./tileworker.js", import.meta.url), { type: "module" });
        w.onmessage = e => { const m = e.data, cb = waiting.get(m.id); waiting.delete(m.id); if (cb) cb(m); };
        w.onerror = e => { e.preventDefault && e.preventDefault(); console.warn("settlements: the worker failed; working them out here", e.message || ""); FD.failed = true; FD.worker = null; for (const cb of waiting.values()) cb({ error: true }); waiting.clear(); };
        FD.worker = w;
    } catch (e) { FD.failed = true; }
    return FD.worker;
}
function ask(msg) {
    return new Promise(ok => {
        const w = worker();
        if (!w) return ok(null);
        const id = nextId++;
        waiting.set(id, m => ok(m.error ? null : m));
        w.postMessage(Object.assign({ id }, msg));
    });
}
// the settlements within ASK_KM of unit vector u: asked of the worker (or worked out here without one)
function askNear(u) {
    if (FD.asking) return;
    FD.asking = true; FD.askAt = u; FD.stats.asked++;
    ask({ near: [u, ASK_KM] }).then(m => {
        if (m) put(m.sites);
        else for (const t of cellsNear(u, ASK_KM)) site(t.face, t.x, t.y);
        FD.asking = false; FD.scanNo = -1;
    });
}
// the gateway: the strip a ferry from Home Key flies to (world/sites.js gateway), once found
export function wantGateway() {
    // (one question: a second caller waits for the same answer)
    if (FD.gateway) return Promise.resolve(FD.gateway);
    if (FD.gwAsked) return FD.gwAsked;
    const A = homeFrame;
    return FD.gwAsked = ask({ gateway: [A.anchor, A.north, A.east] }).then(m => {
        let g = null;
        if (m && m.gateway) { put(m.sites); const s = knownKey(m.gateway.key); if (s) g = { site: s, km: m.gateway.km }; }
        if (!g && !m) g = findGateway(A.anchor, A.north, A.east);
        if (g) { FD.gateway = placeFor(g.site); FD.gatewayKm = g.km; }
        for (const f of FD.onGateway || []) f(FD.gateway);
        return FD.gateway;
    });
}
export function onGateway(f) { (FD.onGateway || (FD.onGateway = [])).push(f); }

// the generated places known within NEAR_KM of the aircraft (for discovery), nearest first; and the built ones
function scan(pos) {
    const u = frame.toUnit(pos.x, pos.z);
    if (!FD.askAt || RADIUS * dist3(u, FD.askAt) > ASK_MOVE) askNear(u);
    const list = [];
    for (const t of cellsNear(u, NEAR_KM)) {
        const s = knownKey(cellKey(t.face, t.x, t.y));
        if (!s) continue;
        const pl = placeFor(s), d = RADIUS * dist3(s.u, u);
        if (d < NEAR_KM * 1000) list.push({ pl, d });
    }
    list.sort((a, b) => a.d - b.d || a.pl.n - b.pl.n);
    FD.list = list.map(e => e.pl);
    FD.stats.known = list.length;
    // build the near ones, drop the far
    const want = new Set();
    for (const e of list) if (e.d < BUILD || (FD.near.has(e.pl.site.key) && e.d < DROP)) want.add(e.pl.site.key);
    for (const [k, F] of FD.near) if (!want.has(k)) drop(F);
    for (const e of list) if (want.has(e.pl.site.key) && !FD.near.has(e.pl.site.key)) build(e.pl);
    runways();
}
// the strips under the wheels (world/jobs.js surfaceAt): every known one near, in the frame now
function runways() { setGenRunways(FD.list.map(pl => live(pl).rw)); }

// ---------- what stands there ----------
const houseMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0 });
const WALL = { tropical: "#e8dcc2", temperate: "#e6e2da", boreal: "#8a6a4a", arid: "#c9a27a" }, ROOF = { tropical: "#9a3b2e", temperate: "#5d4a44", boreal: "#3e4a3e", arid: "#b08a62" };
function boxGeo(w, h, d, x, y, z, yaw, hex) {
    const g = new THREE.BoxGeometry(w, h, d).toNonIndexed(), c = new THREE.Color(hex).convertSRGBToLinear(), n = g.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
    g.setAttribute("color", new THREE.BufferAttribute(a, 3));
    g.deleteAttribute("uv");
    return g.rotateY(yaw).translate(x, y + h / 2, z);
}
// where the houses stand, in the strip's group (x, z, ground y, yaw) and which models: the hash's own order
function layout(pl) {
    const s = pl.site, S = frameOf(s), rw = s.rw, v = village(s), M = houseModels(s), out = [];
    const want = M.extras.concat(M.houses), pad = STRIP.pad, gx = (a, c) => [a * rw.dx + c * rw.dz, a * rw.dz - c * rw.dx];
    const gAt = (x, z) => groundHeight(S.toUnit(x, z));
    const sp = LAYOUT.spacing;
    for (let i = 0, k = 0; k < want.length && i < want.length * 4; i++) {
        const r = u01(hash3(i, s.key & 0xffff, s.key >>> 16, 0x40a5e)), ang = i * 2.399963, rad = (sp[0] + (sp[1] - sp[0]) * r) * Math.sqrt(i + 0.6) * 0.9;
        const a = v.a + dcos(ang) * rad, c = v.c + dsin(ang) * rad;
        // off the strip's levelled ground and its approaches
        if (c < rw.hw + pad.apron + 15 && Math.abs(a) < rw.len / 2 + pad.ends + 20) continue;
        if (Math.abs(c) < rw.hw * STRIP.approachW + 10 && Math.abs(a) < rw.len / 2 + STRIP.approach) continue;
        const [x, z] = gx(a, c), h = gAt(x, z), sl = Math.max(Math.abs(gAt(x + 4, z) - gAt(x - 4, z)), Math.abs(gAt(x, z + 4) - gAt(x, z - 4))) / 8;
        if (h < 0.8 || sl > LAYOUT.maxSlope) continue;
        // facing the strip, give or take
        const yaw = datan2(rw.dz, -rw.dx) + (r - 0.5) * 0.9;
        out.push({ model: want[k++], x, z, y: h, yaw });
    }
    return out;
}
function build(pl) {
    const s = pl.site, rw = s.rw, root = new THREE.Group();
    root.name = `settlement ${s.name}`; root.userData.stream = true;
    const owner = { x: 0, z: 0, R: pl.R, place: root.matrix };
    const isL = { n: pl.n, gen: true, name: s.name, rw: { id: s.strip, x: 0, z: 0, dx: rw.dx, dz: rw.dz, len: rw.len, hw: rw.hw, elev: rw.elev, slope: rw.slope, surf: rw.surf } };
    const F = { pl, s, root, owner, isL, houses: layout(pl), fallback: null, models: [] };
    place(F);
    makeStrip(F);
    // the houses: the Blender models (props), and plain boxes until every one of them has loaded
    const fam = s.family, geos = [];
    for (const h of F.houses) {
        const big = /chapel|shop|lighthouse/.test(h.model), w = big ? 9 : 6.5, d = big ? 12 : 8, ht = h.model === "lighthouse" ? 14 : big ? 5 : 3.2;
        if (/net_rack|drums/.test(h.model)) { geos.push(boxGeo(2.5, 1.2, 1.5, h.x, h.y, h.z, h.yaw, "#6b5a43")); continue; }
        geos.push(boxGeo(w, ht, d, h.x, h.y - 0.2, h.z, h.yaw, WALL[fam] || WALL.temperate));
        geos.push(boxGeo(w + 0.8, 0.9, d + 0.8, h.x, h.y - 0.2 + ht, h.z, h.yaw, ROOF[fam] || ROOF.temperate));
        F.models.push(h.model);
    }
    if (geos.length) {
        const m = new THREE.Mesh(mergeGeometries(geos), houseMat);
        m.castShadow = m.receiveShadow = true; root.add(m); F.fallback = m;
        geos.forEach(g => g.dispose());
    }
    for (const m of new Set(F.houses.map(h => h.model))) if (!kit(m)) wantKit(m).then(k => { if (k) propsKitArrived(); });
    scene.add(root);
    FD.near.set(s.key, F); FD.stats.built++;
}
// the strip and the airfield's buildings, in the settlement's group (again once the airfield's models arrive)
// the colour of the ground round a settlement's strip (sRGB, 0 to 255), as the terrain is drawn: its biome's at four
// points beside the strip, clear of the levelled pad, averaged (worked out once)
const _bio = {}, _slow = {};
function groundColour(F, S) {
    if (F.groundColour) return F.groundColour;
    const rw = F.s.rw, l = hypot(rw.dx, rw.dz) || 1, ax = rw.dx / l, az = rw.dz / l, out = [0, 0, 0];
    for (const [a, c] of [[-0.3, 1], [0.3, 1], [-0.3, -1], [0.3, -1]]) {
        const off = rw.hw + 90, x = ax * a * rw.len + az * c * off, z = az * a * rw.len - ax * c * off, p = S.toUnit(x, z);
        const b = biomeAt(p[0], p[1], p[2], groundHeight(p), 0.02, _bio, slowClimate(p[0], p[1], p[2], _slow));
        for (let k = 0; k < 3; k++) out[k] += b.colour[k] / 4;
    }
    return (F.groundColour = out);
}
function makeStrip(F) {
    const s = F.s, T = TIERS[s.tier], S = frameOf(s);
    if (F.g) { F.root.remove(F.g); unStrip(F); }
    if (F.afLods) for (const g of F.afLods) { F.root.remove(g); disposeAll(g); }
    const merge = [];
    F.small = undefined;
    // (the owner's upgrades add their buildings and lights: src/bases.js)
    const ups = fixesOf(save, s.strip).map(id => FIX[id]).filter(Boolean), models = [...T.buildings, ...ups.map(f => f.model).filter(m => m && !T.buildings.includes(m))];
    F.g = buildRunway(F.isL, { ground: (x, z) => groundHeight(S.toUnit(x, z)), owner: F.owner, models, lights: LIT.includes(s.tier) || ups.some(f => f.lights), sister: false, merge, groundColour: groundColour(F, S) });
    // the airfield's buildings, edge-light and PAPI housings merged as the houses are (the windsock stays a prop: its
    // sock swings), once they are near enough to be drawn (merging is tens of milliseconds on a phone, and a
    // settlement passed high above never needs it)
    F.merge = merge; F.afLods = null;
    F.root.add(F.g);
    relocate(F);
}
// the houses' models, once all have loaded: merged into one mesh a material (world/props.js mergedProps), a level of
// detail each, in the settlement's group; a village is then a draw or two, not a draw a house
function dressHouses(F) {
    const copies = F.houses.filter(h => kit(h.model)).map(h => ({ model: h.model, m: new THREE.Matrix4().compose(new THREE.Vector3(h.x, h.y - 0.05, h.z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), h.yaw), new THREE.Vector3(1, 1, 1)) }));
    F.lods = [0, 1].map(L => { const g = new THREE.Group(); g.name = `houses LOD${L}`; for (const m of mergedProps(copies, L)) g.add(m); g.visible = false; F.root.add(g); return g; });
    // their middle and reach in the group, for the distance they are seen from
    let x = 0, z = 0;
    for (const h of F.houses) { x += h.x; z += h.z; }
    x /= F.houses.length || 1; z /= F.houses.length || 1;
    F.mid = new THREE.Vector3(x, 0, z); F.reach = Math.max(0, ...F.houses.map(h => hypot(h.x - x, h.z - z))) + 10;
    if (F.fallback) F.fallback.visible = false;
}
const disposeAll = g => g.traverse(o => { if (o.geometry) o.geometry.dispose(); });
function unStrip(F) {
    dropRunway(F.isL);
    F.g.traverse(o => { if (o.geometry && !o.geometry.userData.shared && !o.userData.plane) o.geometry.dispose(); if (o.material && o.material.userData.own) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); } });
}
// the group put where the strip is in the frame now
function place(F) {
    const r = inFrame(F.s, frame);
    F.root.position.set(r.x, 0, r.z); F.root.rotation.set(0, r.turn, 0); F.root.updateMatrix(); F.root.updateMatrixWorld(true);
    F.owner.x = r.x; F.owner.z = r.z;
}
function relocate(F) {
    place(F);
    placeOwner(F.owner);
    for (const p of papis) if (p.is === F.isL) p.at.copy(p.atL).applyMatrix4(F.root.matrix);
    for (const k of socks) if (k.is === F.isL) k.gr = k.gr0 + F.root.rotation.y;
}
function drop(F) {
    F.root.removeFromParent();
    if (F.g) unStrip(F);
    dropProps(F.owner);
    if (F.fallback) F.fallback.geometry.dispose();
    for (const g of [...(F.lods || []), ...(F.afLods || [])]) disposeAll(g);
    FD.near.delete(F.s.key);
}
// the airfield's models arrived: every strip built without them again
setGenRebuild(() => { for (const F of FD.near.values()) { dropProps(F.owner); makeStrip(F); } });
// a strip's upgrades changed (bought, or the strip sold): built again with them, if it is built
export function rebuildField(strip) { for (const F of FD.near.values()) if (F.s.strip === strip) { dropProps(F.owner); makeStrip(F); } }

// Before any settlement is drawn, a strip of every surface with lights, merged buildings and stand-in houses is drawn for
// a few frames, shrunk to nothing in front of the camera, so their shaders are built then (once the airfield's models
// are in, early in a session): otherwise the first settlement met stalls a frame (250 ms on the phone set-up)
const WARM = { state: 0, left: 3, root: null, isLs: [] };
function warmFrame(cam) {
    if (WARM.state === 0) {
        if (!airfieldReady()) return;
        // (shrunk first: the windsock, a prop placed through the root's matrix, is then as small)
        const root = new THREE.Group(), merge = [];
        root.scale.setScalar(1e-4); root.updateMatrix();
        for (const surf of ["paved", "grass", "gravel", "dirt"]) {
            const isL = { n: -1, gen: true, name: "warm", rw: { id: "warm", x: 0, z: 0, dx: 0, dz: 1, len: 400, hw: 9, elev: 0, slope: 0, surf } };
            root.add(buildRunway(isL, { ground: () => 0, owner: { x: 0, z: 0, R: 1, place: root.matrix }, lights: true, sister: false, merge, groundColour: [120, 128, 80] }));
            WARM.isLs.push(isL);
        }
        for (const L of [0, 1]) for (const m of mergedProps(merge, L)) root.add(m);
        root.add(new THREE.Mesh(boxGeo(5, 3, 5, 0, 0, 0, 0, "#ffffff"), houseMat));
        root.traverse(o => { o.frustumCulled = false; });
        scene.add(root); WARM.root = root; WARM.state = 1;
    }
    if (WARM.state !== 1) return;
    // in front of the camera, where it is drawn
    WARM.root.position.copy(cam).add(_w.set(0, -1, 0)); WARM.root.updateMatrixWorld(true);
    if (--WARM.left > 0) return;
    WARM.root.removeFromParent();
    for (const isL of WARM.isLs) dropRunway(isL);
    WARM.root.traverse(o => { if (o.geometry && !o.geometry.userData.shared) o.geometry.dispose(); });
    WARM.root = null; WARM.isLs = []; WARM.state = 2;
}

// the settlements round pos (the frame's x, z) known and built now (a spawn on a generated strip)
export function fieldsAt(pos) { FD.scanAt = { x: pos.x, z: pos.z }; FD.scanNo = frameNo; scan(pos); }
// once a frame: the settlements round the aircraft at pos (the frame's x, z), built or dropped, moved with the frame
export function fieldsFrame(pos, cam) {
    if (WARM.state < 2) warmFrame(cam);
    if (FD.scanNo !== frameNo || !FD.scanAt || hypot(pos.x - FD.scanAt.x, pos.z - FD.scanAt.z) > 400) {
        const moved = FD.scanNo !== frameNo;
        FD.scanAt = { x: pos.x, z: pos.z }; FD.scanNo = frameNo;
        if (moved) for (const F of FD.near.values()) relocate(F);
        scan(pos);
    }
    const far = DETAIL[save.gfx] || DETAIL.balanced;
    for (const F of FD.near.values()) {
        // (distances through the air: seen from high above, a settlement is as far as its height)
        const up = cam.y - F.root.position.y, d = hypot(hypot(cam.x - F.root.position.x, cam.z - F.root.position.z), up);
        if (F.isL.detail) F.isL.detail.visible = d < far;
        // the airfield's buildings as far as the houses are drawn (on Balanced the props' own reach is 4.5 km: a
        // settlement seen from afar is its strip), the full models within the props' near distance
        const PT = PTIERS[save.gfx] || PTIERS.balanced, dp = d - F.s.rw.len / 2 - 60, aL = dp < PT.props.lod0 ? 0 : dp < Math.min(PT.props.far, PT.houses.far) ? 1 : -1;
        if (!F.afLods && aL >= 0 && F.merge && F.merge.length) {
            F.afLods = [0, 1].map(L => { const g = new THREE.Group(); g.name = `airfield LOD${L}`; for (const m of mergedProps(F.merge, L)) g.add(m); g.visible = false; F.root.add(g); return g; });
        }
        if (F.afLods) { F.afLods[0].visible = aL === 0; F.afLods[1].visible = aL === 1; }
        // the houses' models merged once all have loaded and the settlement is near enough to draw them
        if (!F.lods && F.houses.every(h => kit(h.model))) {
            if (F.fallback) F.fallback.visible = false;
            if (d - F.s.rw.len / 2 - 300 < PT.houses.far) dressHouses(F);
        }
        // by day the bulbs, their glow and the worn patches only near (too small to see further, and a draw each)
        const small = SUN.y < 0.15 || d < (DETAIL.smallByDay[save.gfx] || DETAIL.smallByDay.balanced);
        if (F.isL.glow) F.isL.glow.visible = small;
        if (F.isL.detail && F.small !== small) { F.small = small; for (const o of F.isL.detail.children) if (o.userData.small) o.visible = small; }
        if (F.lods) {
            // the full models near, the decimated ones further, none beyond the tier's distances for houses
            const H = (PTIERS[save.gfx] || PTIERS.balanced).houses, w = _w.copy(F.mid).applyMatrix4(F.root.matrixWorld);
            const dh = hypot(hypot(cam.x - w.x, cam.z - w.z), cam.y - w.y) - F.reach, L = dh < H.lod0 ? 0 : dh < H.far ? 1 : -1;
            F.lods[0].visible = L === 0; F.lods[1].visible = L === 1;
        }
    }
}
// the nearest place within km of unit vector p that pred accepts (worked out here: for the tests and shots), or null
export function findPlace(p, km, pred = () => true) { for (const s of sitesNear(p, km)) { const pl = placeFor(s); if (pred(pl)) return pl; } return null; }
// for the tests and the stats
export const fieldsInfo = () => ({ near: [...FD.near.values()].map(F => ({ id: F.pl.id, name: F.s.name, tier: F.s.tier, houses: F.houses.length, fallback: !!(F.fallback && F.fallback.visible) })), known: FD.list.map(pl => pl.id), asked: FD.stats.asked, built: FD.stats.built, gateway: FD.gateway && FD.gateway.id, worker: !!FD.worker });
// the places round the aircraft (discovery) and the settlements a generated strip's locals talk about: the nearest
// known ones within 20 km, up to four
export const nearPlaces = () => FD.list;
function rumours(strip) {
    const pl = byStrip(strip);
    if (!pl) return [];
    const u = pl.u, out = [];
    // (worked out here if the worker hasn't yet: on the first landing there, or a ferry's arrival)
    for (const t of cellsNear(u, 20)) { const s = site(t.face, t.x, t.y); if (s && s.id !== pl.id) out.push(s); }
    const d = s => dist3(s.u, u);
    out.sort((a, b) => d(a) - d(b) || a.key - b.key);
    return out.slice(0, 4).map(s => s.id);
}
function byStrip(id) { const p = id.split("."); return p.length >= 4 ? placeOf(+p[1], +p[2], +p[3]) : null; }
// the hooks: world/islands.js byId and landH, discovery's rumours and places in flight
// (landH's x, z are the home frame's, where the places are: the map traces their outlines there)
setGenHooks(placeOf, (x, z) => groundHeight(homeFrame.toUnit(x, z)));
setGenDiscovery(rumours, nearPlaces);
setGenAim((here, is, a) => { const p = aimHere(is, a), o = live(here).rw; return hypot(p.x - o.x, p.z - o.z) / 1000; });
