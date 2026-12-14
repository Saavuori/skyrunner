// ---------- the streamed terrain: which tiles, made where, kept how long ----------
// docs/ARCHITECTURE.md ("Streamed terrain"). The generated world beyond the archipelago, drawn as a quadtree of the
// planet's cube-sphere tiles (world/planet.js) from about 64 km down to a few hundred metres:
//   - choosing: each frame, the tiles round the camera (and where the aircraft will be soon) split while the camera
//     is nearer than split × their size, down to the tier's finest level; a tile beyond the horizon or the view is
//     left out, and one that never rises above the floor under the sea is not drawn (nor split, when well below it)
//   - making: tiles are made by world/tilegen.js in Web Workers (world/tileworker.js), nearest and most needed first
//     (round the aircraft and its landing area, ahead, the horizon and coasts, airfields, behind:
//     docs/MASTER_PLAN_WORLD.md 5.2); a queued tile no longer wanted is dropped, and one that comes back unwanted is
//     thrown away. Without workers, the main thread makes them, a few milliseconds a frame
//   - keeping: made tiles stay in a cache of the tier's size, the least recently drawn going first; their meshes'
//     buffers go back to a pool for the next tile
//   - drawing: a tile's vertices are directions from its centre and heights, projected on the GPU into whatever flat
//     frame the game is in (world/origin.js), so the same tile serves every frame and neighbours meet to the
//     millimetre. Their edges hang skirts to hide the steps between levels. Props stand on the finer tiles: one
//     instanced draw per kind per tile.
// Its budgets per graphics tier are TIERS in src/data/terrain.js; its numbers show in the ?stats overlay and in
// window.__sky.world. Drawing code, so it may use Math freely; what decides the ground is in height.js / tilegen.js.
import * as THREE from "three";
import { attribute, cameraViewMatrix, dot, float, fract, mix, normalize, pow, uniform, vec2, vec3, vec4 } from "three/tsl";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { camera, scene } from "../render/graphics.js";
import { dropAt } from "../render/curve.js";
import { save } from "../progress.js";
import { HEIGHT, PREDICT, PROPS, TIERS, TILES } from "../data/terrain.js";
import { RADIUS, childTiles, neighbours, tileKey, tileToUnit, unitToTile } from "./planet.js";
import { homeDistance } from "./geo.js";
import { buildTile, tileIndex, tileVertices } from "./tilegen.js";
import { frame, frameNo } from "./origin.js";

const Q = new URLSearchParams(typeof location !== "undefined" ? location.search : "");
const R = RADIUS;
export const ST = {
    on: !Q.has("nostream"), wantWorkers: !Q.has("noworkers"), debug: Q.has("tiles"),
    tier: null, T: null, N: 0, maxLevel: 0,
    cache: new Map(),      // key → tile record, made or being made
    drawn: new Set(),      // records drawn this frame
    workers: [], idle: [], jobs: new Map(), nextId: 1, failed: false,
    uploads: [],           // records made, waiting for their mesh
    frame: 0, frameNo: -1, wanted: new Map(),
    stats: { drawn: 0, visible: 0, queued: 0, active: 0, cached: 0, made: 0, hits: 0, misses: 0, cancelled: 0, discarded: 0, evicted: 0, ms: 0, uploads: 0, bytes: 0, pool: 0, empty: 0, mode: "", gen: {}, props: 0, roots: 0, frameNo: 0 },
};
// a record: { key, t, level, state ("queued", "active", "made"), pri, seen (frame last wanted), used (frame last
// drawn), c, tx, ty, size, ang (angular radius), minH, maxH, empty, data, mesh }

// ---------- the tiles' material: projection into the frame, slopes into normals ----------
const uA = uniform(new THREE.Vector3()), uE = uniform(new THREE.Vector3()), uN = uniform(new THREE.Vector3());
export const uDebug = uniform(ST.debug ? 1 : 0);
const uC = uniform(new THREE.Vector4()).onObjectUpdate(({ object }, n) => { n.value.copy(object.userData.uC); });
const uM = uniform(new THREE.Vector4()).onObjectUpdate(({ object }, n) => { n.value.copy(object.userData.uM); });
const tileMat = (() => {
    const d = attribute("position", "vec3"), h = attribute("aH", "float"), g = attribute("aG", "vec2"), col = attribute("aC", "vec4");
    // x = R (p·E) / (p·A), with p = c + d, less the centre's own x (the mesh sits there): worked out so that only the
    // small terms are added in float32
    const a = dot(d, uA), e = dot(d, uE), n = dot(d, uN), ca = uC.x, ce = uC.y, cn = uC.z, den = ca.mul(ca.add(a));
    const x = float(R).mul(e.mul(ca).sub(ce.mul(a))).div(den), z = float(-R).mul(n.mul(ca).sub(cn.mul(a))).div(den);
    const gF = vec2(uM.x.mul(g.x).add(uM.y.mul(g.y)), uM.z.mul(g.x).add(uM.w.mul(g.y)));
    const nW = normalize(vec3(gF.x.negate(), 1, gF.y.negate()));
    // the debug overlay: a colour for each level, lighter and darker on alternate tiles
    const lv = uC.w.floor(), par = fract(uC.w).mul(2);
    const dbg = vec3(fract(lv.mul(0.37).add(0.1)), fract(lv.mul(0.61).add(0.45)), fract(lv.mul(0.83).add(0.7))).mul(par.mul(0.35).add(0.65));
    const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.95, metalness: 0, side: THREE.DoubleSide });
    m.positionNode = vec3(x, h, z);
    m.normalNode = normalize(cameraViewMatrix.mul(vec4(nW, 0)).xyz);
    m.colorNode = mix(pow(col.rgb, vec3(2.2)), dbg, uDebug.mul(0.65));
    return m;
})();

// ---------- props: one instanced draw per kind per tile ----------
const propGeo = (() => {
    const paint = (g, hex) => { const c = new THREE.Color(hex).convertSRGBToLinear(), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3); g.setAttribute("color", new THREE.BufferAttribute(a, 3)); return g; };
    const T = PROPS.kinds.tree, crown = paint(new THREE.ConeGeometry(0.32, 0.8, 7).translate(0, 0.6, 0), T.colour), trunk = paint(new THREE.CylinderGeometry(0.04, 0.06, 0.3, 5).translate(0, 0.15, 0), T.trunk);
    const rock = paint(new THREE.IcosahedronGeometry(0.5, 0).scale(1, 0.6, 0.8).translate(0, 0.15, 0), PROPS.kinds.rock.colour);
    return [mergeGeometries([crown.toNonIndexed(), trunk.toNonIndexed()]), rock];
})();
const propMat = new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.9, metalness: 0 });
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);

// ---------- geometry buffers: one index per tile size, the vertex buffers pooled ----------
const POOL = [], POOL_MAX = 48;
let INDEX = null;
function takeGeometry(N, r) {
    const D = r.data;
    let g = POOL.pop();
    if (g) {
        g.attributes.position.array.set(D.pos); g.attributes.aH.array.set(D.h); g.attributes.aG.array.set(D.grad); g.attributes.aC.array.set(D.col);
        for (const k of ["position", "aH", "aG", "aC"]) g.attributes[k].needsUpdate = true;
        return g;
    }
    g = new THREE.BufferGeometry();
    g.setIndex(INDEX);
    g.setAttribute("position", new THREE.BufferAttribute(D.pos, 3));
    g.setAttribute("aH", new THREE.BufferAttribute(D.h, 1));
    g.setAttribute("aG", new THREE.BufferAttribute(D.grad, 2));
    g.setAttribute("aC", new THREE.BufferAttribute(D.col, 4, true));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9);
    return g;
}
function giveGeometry(g) { if (POOL.length < POOL_MAX) POOL.push(g); else g.dispose(); }
const tileBytes = N => tileVertices(N) * (12 + 4 + 8 + 4);

// ---------- placing a tile in the frame ----------
function place(r) {
    const F = frame, c = r.c, m = r.mesh;
    const o = F.fromUnit(c);
    m.position.set(o.x, 0, o.z);
    const A = F.anchor, E = F.east, Nn = F.north, d = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
    m.userData.uC.set(d(c, A), d(c, E), d(c, Nn), r.level + ((r.t.x + r.t.y) & 1) * 0.5);
    // the slopes, along the tile's own directions, into the frame's x and z: J⁻ᵀ, with J the frame's metres per metre
    const eps = 10, at = v => { const p = [c[0] + v[0] * eps / R, c[1] + v[1] * eps / R, c[2] + v[2] * eps / R]; return F.fromUnit(p); };
    const px = at(r.tx), py = at(r.ty), a = (px.x - o.x) / eps, b = (py.x - o.x) / eps, cc = (px.z - o.z) / eps, dd = (py.z - o.z) / eps, det = a * dd - b * cc;
    m.userData.uM.set(dd / det, -cc / det, -b / det, a / det);
    for (const im of m.children) placeProps(r, im, o);
    r.placed = ST.frameNo;
}
function placeProps(r, im, o) {
    const P = r.data.props, F = frame, c = r.c;
    let k = 0;
    for (let i = 0; i < P.n; i++) {
        if (P.kind[i] !== im.userData.kind) continue;
        const p = F.fromUnit([c[0] + P.at[i * 3], c[1] + P.at[i * 3 + 1], c[2] + P.at[i * 3 + 2]]), s = P.s[i];
        _q.setFromAxisAngle(UP, P.yaw[i]); _s.set(s, s, s); _p.set(p.x - o.x, P.y[i] - 0.3, p.z - o.z);
        im.setMatrixAt(k++, _m.compose(_p, _q, _s));
    }
    im.instanceMatrix.needsUpdate = true;
}
function makeMesh(r) {
    const g = takeGeometry(ST.N, r), m = new THREE.Mesh(g, tileMat);
    m.frustumCulled = false; m.receiveShadow = true; m.castShadow = false; m.matrixAutoUpdate = true;
    m.userData = { uC: new THREE.Vector4(), uM: new THREE.Vector4(), stream: true };
    const P = r.data.props;
    if (P && P.n) for (let kind = 0; kind < propGeo.length; kind++) {
        let n = 0; for (let i = 0; i < P.n; i++) if (P.kind[i] === kind) n++;
        if (!n) continue;
        const im = new THREE.InstancedMesh(propGeo[kind], propMat, n);
        im.userData.kind = kind; im.frustumCulled = false; im.castShadow = false;
        m.add(im);
        ST.stats.props += n;
    }
    r.mesh = m;
    place(r);
    // the vertex data now lives in the geometry: keep only what placing the props needs
    r.data = { props: r.data.props };
}
function dropMesh(r) {
    if (!r.mesh) return;
    if (r.mesh.parent) r.mesh.parent.remove(r.mesh);
    for (const im of r.mesh.children) { ST.stats.props -= im.count; im.dispose(); }
    giveGeometry(r.mesh.geometry);
    r.mesh = null;
}

// ---------- making tiles: workers, or the main thread ----------
function startWorkers(n) {
    stopWorkers();
    ST.failed = false;
    if (!ST.wantWorkers || typeof Worker === "undefined") return;
    for (let i = 0; i < n; i++) {
        let w;
        try { w = new Worker(new URL("./tileworker.js", import.meta.url), { type: "module" }); } catch (e) { ST.failed = true; break; }
        w.onmessage = e => onMade(w, e.data);
        w.onerror = e => { e.preventDefault && e.preventDefault(); workerFailed(w, e.message || "worker error"); };
        ST.workers.push(w); ST.idle.push(w);
    }
}
function stopWorkers() { for (const w of ST.workers) w.terminate(); ST.workers = []; ST.idle = []; for (const j of ST.jobs.values()) { const r = ST.cache.get(j.key); if (r && r.state === "active") ST.cache.delete(j.key); } ST.jobs.clear(); }
// a worker that fails (no module workers, a script error): all go, and the main thread makes the tiles from now on
function workerFailed(w, why) {
    if (ST.failed) return;
    console.warn("streamed terrain: workers failed, making tiles on the main thread:", why);
    stopWorkers(); ST.failed = true;
}
function onMade(w, m) {
    const j = ST.jobs.get(m.id);
    ST.jobs.delete(m.id);
    if (ST.workers.includes(w)) ST.idle.push(w);
    if (!j) return;
    if (m.error) { console.warn("streamed terrain: a tile failed", j.key, m.error); ST.cache.delete(j.key); return; }
    accept(j.key, m, j.gen);
}
// a tile made: kept if it is still wanted (or near enough to be soon), else thrown away
function accept(key, data, gen) {
    const r = ST.cache.get(key);
    if (!r || gen !== ST.gen) return;
    const S = ST.stats, gs = S.gen[r.level] || (S.gen[r.level] = { n: 0, ms: 0, max: 0 });
    gs.n++; gs.ms += data.ms; gs.max = Math.max(gs.max, data.ms); S.made++;
    if (ST.frame - r.seen > 20) { ST.cache.delete(key); S.discarded++; return; }
    Object.assign(r, { state: "made", c: data.c, tx: data.tx, ty: data.ty, size: data.size, minH: data.minH, maxH: data.maxH, empty: data.empty, data: data.empty ? null : data });
    if (!r.empty) { r.state = "upload"; ST.uploads.push(r); }
}
function mainThreadWork(budgetMs) {
    const t0 = performance.now();
    while (performance.now() - t0 < budgetMs) {
        const r = nextJob();
        if (!r) break;
        r.state = "active";
        accept(r.key, buildTile(r.t, ST.N, { props: ST.T.props }), ST.gen);
    }
}
function nextJob() {
    let best = null;
    for (const r of ST.cache.values()) if (r.state === "queued" && (!best || r.pri < best.pri)) best = r;
    return best;
}
function dispatch() {
    while (ST.idle.length) {
        const r = nextJob();
        if (!r) break;
        const w = ST.idle.pop(), id = ST.nextId++;
        r.state = "active";
        ST.jobs.set(id, { key: r.key, gen: ST.gen });
        w.postMessage({ id, tile: r.t, N: ST.N, props: ST.T.props });
    }
}

// ---------- choosing the tiles ----------
const angleOf = (a, b) => { const d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; return Math.acos(Math.max(-1, Math.min(1, d))); };
// the geometry of a tile (centre, angular radius, size) before it is made, kept for the selection
const GEO = new Map();
function tileGeo(t) {
    const k = tileKey(t);
    let g = GEO.get(k);
    if (!g) {
        if (GEO.size > 20000) GEO.clear();
        const c = tileToUnit(t), corners = [[0, 0], [1, 0], [0, 1], [1, 1]].map(([u, v]) => tileToUnit(t, u, v));
        const ang = Math.max(...corners.map(p => angleOf(c, p)));
        // tiles wholly inside the home sea's cap never rise above the floor: they need not be made at all
        const hd = homeDistance(c[0], c[1], c[2]), quiet = hd + ang * R / 1000 < HEIGHT.home.clearKm - 1;
        g = { c, ang, size: ang * R * Math.SQRT2, quiet };
        GEO.set(k, g);
    }
    return g;
}
function want(t, key, pri) {
    let r = ST.cache.get(key);
    if (!r) {
        const g = tileGeo(t);
        if (g.quiet) { r = { key, t, level: t.level, state: "made", empty: true, quiet: true, c: g.c, ang: g.ang, size: g.size, minH: -1e4, maxH: HEIGHT.home.cap, seen: ST.frame, used: 0, pri }; ST.cache.set(key, r); return r; }
        r = { key, t, level: t.level, state: "queued", pri, seen: ST.frame, used: 0, c: g.c, ang: g.ang, size: g.size };
        ST.cache.set(key, r); ST.stats.misses++;
        return r;
    }
    // wanted again this frame: its most urgent reason counts
    r.pri = r.seen === ST.frame ? Math.min(r.pri, pri) : pri;
    r.seen = ST.frame;
    return r;
}
const ready = r => r.state === "made" && (r.empty || r.mesh);
const _f = new THREE.Frustum(), _pm = new THREE.Matrix4(), _sph = new THREE.Sphere();
function select(cam, vel) {
    const T = ST.T, F = frame, view = Math.min(T.view, camera.far);
    const camU = F.toUnit(cam.x, cam.z), alt = Math.max(1, cam.y);
    // where the aircraft will be soon: further ahead the higher it flies
    const lead = Math.min(PREDICT.maxLead, PREDICT.lead + PREDICT.perKm * alt / 1000), spd = Math.hypot(vel.x, vel.z);
    const predU = spd > 5 ? F.toUnit(cam.x + vel.x * lead, cam.z + vel.z * lead) : null;
    const head = spd > 5 ? [vel.x / spd, vel.z / spd] : null;
    const horizon = Math.acos(R / (R + alt));
    let budget = T.maxTiles;
    const drawList = [];
    const dist = (g, u) => Math.max(0, (angleOf(u, g.c) - g.ang) * R);
    const assess = (t, key) => {
        const g = tileGeo(t), dc = dist(g, camU), dp = predU ? dist(g, predU) * 1.25 : Infinity, ds = Math.min(dc, dp);
        // the order tiles are made in: round the aircraft, ahead, the horizon and coasts, airfields, behind
        let cls = 4;
        if (dc < PREDICT.near + g.size) cls = 0;
        else if (dp < dc || (head && (() => { const o = F.fromUnit(g.c); const dx = o.x - cam.x, dz = o.z - cam.z, l = Math.hypot(dx, dz) || 1; return (dx * head[0] + dz * head[1]) / l > PREDICT.ahead; })())) cls = 1;
        else if (dc > view * 0.6) cls = 2;
        return { g, dc, ds, pri: cls * 1e8 + dc, cls };
    };
    const visit = (t, depth) => {
        const key = tileKey(t), a = assess(t, key), r = want(t, key, a.pri);
        if (r.state === "made" && !r.quiet && r.minH < 0 && r.maxH > 0) r.coast = true;
        if (!ready(r)) return;
        // beyond the horizon: the tile's highest point can't be seen over the curve
        const top = Math.max(0, r.maxH ?? 0), beyond = Math.acos(R / (R + top));
        if (angleOf(camU, r.c) - r.ang > horizon + beyond + 0.002) return;
        const deep = r.maxH < TILES.sea - (TILES.deepMargin[Math.min(TILES.deepMargin.length - 1, r.level - TILES.root)] || 8);
        const d3 = Math.hypot(a.ds, Math.max(0, alt - Math.max(0, r.maxH)));
        const split = r.level < ST.maxLevel && !deep && !r.quiet && d3 < T.split * r.size && budget > 4;
        if (split) {
            const kids = childTiles(t), recs = kids.map(k => { const kk = tileKey(k), ka = assess(k, kk); return want(k, kk, ka.pri); });
            if (recs.every(ready)) { budget -= 3; for (const k of kids) visit(k, depth + 1); return; }
        }
        if (!r.empty) drawList.push(r);
    };
    // the root tiles within view: from the one under the camera, outwards across neighbours
    const start = unitToTile(camU, TILES.root).tile, seen = new Set([tileKey(start)]), roots = [start];
    for (let i = 0; i < roots.length; i++) {
        for (const nb of neighbours(roots[i])) {
            const k = tileKey(nb);
            if (seen.has(k)) continue;
            seen.add(k);
            if (dist(tileGeo(nb), camU) < view) roots.push(nb);
        }
    }
    roots.sort((a, b) => dist(tileGeo(a), camU) - dist(tileGeo(b), camU));
    ST.stats.roots = roots.length;
    budget -= roots.length;
    for (const t of roots) visit(t, 0);
    return drawList;
}

// ---------- each frame ----------
// The tier's budgets and its tile size: a change of tier starts again
function setTier() {
    const tier = TIERS[save.gfx] ? save.gfx : "balanced";
    if (tier === ST.tier) return;
    resetStream();
    ST.tier = tier; ST.T = TIERS[tier]; ST.N = ST.T.cells;
    ST.maxLevel = TILES.lattice - (31 - Math.clz32(ST.N));
    INDEX = new THREE.BufferAttribute(new Uint32Array(tileIndex(ST.N)), 1);
    for (const g of POOL) g.dispose();
    POOL.length = 0;
    startWorkers(ST.T.workers);
}
// forget every tile (a new tier, or a test)
export function resetStream() {
    for (const r of ST.cache.values()) dropMesh(r);
    ST.cache.clear(); ST.uploads.length = 0; ST.drawn.clear();
    ST.gen = (ST.gen || 0) + 1;
    ST.tier = null;
    stopWorkers();
}
ST.gen = 1;
// main.js calls this once a frame, after the camera is placed: cam is where it is, vel the aircraft's velocity
export function streamFrame(cam = camera.position, vel = _p.set(0, 0, 0)) {
    if (!ST.on) { for (const r of ST.drawn) if (r.mesh) r.mesh.visible = false; return; }
    setTier();
    ST.frame++;
    const S = ST.stats, T = ST.T, t0 = performance.now();
    // a new frame: every tile is placed again (its own data does not change)
    if (ST.frameNo !== frameNo) {
        ST.frameNo = frameNo;
        uA.value.fromArray(frame.anchor); uE.value.fromArray(frame.east); uN.value.fromArray(frame.north);
        for (const r of ST.cache.values()) if (r.mesh) place(r);
    }
    // the meshes for tiles made since the last frame, a few a frame
    let up = 0;
    while (ST.uploads.length && up < T.builds) {
        const r = ST.uploads.shift();
        if (ST.cache.get(r.key) !== r || r.state !== "upload") continue;
        makeMesh(r); r.state = "made"; up++;
    }
    S.uploads = up;
    const list = select(cam, vel);
    // drop the queued tiles nobody wants now
    for (const [k, r] of ST.cache) if (r.state === "queued" && r.seen !== ST.frame) { ST.cache.delete(k); S.cancelled++; }
    if (ST.workers.length) dispatch(); else mainThreadWork(T.mainMs);
    // draw: in the scene, culled against the view
    _pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); _f.setFromProjectionMatrix(_pm);
    const now = new Set(list);
    for (const r of ST.drawn) if (!now.has(r) && r.mesh) r.mesh.visible = false;
    let vis = 0;
    for (const r of list) {
        if (!r.mesh) continue;
        if (!r.mesh.parent) scene.add(r.mesh);
        if (r.used !== ST.frame - 1 && r.used) S.hits++;
        r.used = ST.frame;
        const m = r.mesh, d = Math.hypot(m.position.x - cam.x, m.position.z - cam.z);
        _sph.center.set(m.position.x, (r.minH + r.maxH) / 2 - dropAt(d), m.position.z);
        _sph.radius = r.size * 0.75 + (r.maxH - r.minH) / 2 + dropAt(d + r.size) - dropAt(d) + 50;
        m.visible = _f.intersectsSphere(_sph);
        if (m.visible) vis++;
        for (const im of m.children) im.visible = d < T.propsFar + r.size;
    }
    ST.drawn = now;
    evict();
    let queued = 0, active = 0, made = 0, empty = 0;
    for (const r of ST.cache.values()) { if (r.state === "queued") queued++; else if (r.state === "active") active++; else { made++; if (r.empty) empty++; } }
    Object.assign(S, { drawn: list.length, visible: vis, queued, active, cached: made, empty, pool: POOL.length, frameNo, mode: ST.workers.length ? `${ST.workers.length} workers` : "main thread" });
    S.bytes = (made - empty + POOL.length) * tileBytes(ST.N);
    // this frame's own time on the main thread (choosing, uploading, any tiles made here), smoothed
    S.ms += (performance.now() - t0 - S.ms) * 0.05;
}
// the least recently drawn made tiles go once the cache is over its size
function evict() {
    const T = ST.T;
    let n = 0;
    for (const r of ST.cache.values()) if (r.state === "made" || r.state === "upload") n++;
    if (n <= T.cache) return;
    const old = [...ST.cache.values()].filter(r => (r.state === "made" || r.state === "upload") && r.used !== ST.frame && r.seen !== ST.frame).sort((a, b) => Math.max(a.used, a.seen) - Math.max(b.used, b.seen));
    for (let i = 0; i < old.length && n > T.cache; i++, n--) { dropMesh(old[i]); ST.cache.delete(old[i].key); ST.stats.evicted++; }
}
export function setStreamDebug(on) { ST.debug = !!on; uDebug.value = on ? 1 : 0; }
export function setStreamOn(on) { ST.on = !!on; }
// workers on or off (tests: the main thread's fallback)
export function setStreamWorkers(on) { ST.wantWorkers = !!on; const t = ST.tier; resetStream(); if (t) setTier(); }
// the stream's state for the tests and the stats overlay
export function streamInfo() {
    const S = ST.stats, gen = Object.fromEntries(Object.entries(S.gen).map(([l, g]) => [l, { n: g.n, avg: +(g.ms / g.n).toFixed(2), max: +g.max.toFixed(2) }]));
    return { ...S, gen, tier: ST.tier, cells: ST.N, maxLevel: ST.maxLevel, failed: ST.failed, mb: +(S.bytes / 1048576).toFixed(1) };
}
// how long until nothing is queued or being made, and every made tile has its mesh (for the tests and shots)
export const streamIdle = () => !ST.on || (ST.T && ![...ST.cache.values()].some(r => r.state === "queued" || r.state === "active" || r.state === "upload"));
// the drawn tiles (the tests check their edges and heights)
export const drawnTiles = () => [...ST.drawn].map(r => ({ key: r.key, t: r.t, level: r.level, minH: r.minH, maxH: r.maxH, visible: !!(r.mesh && r.mesh.visible) }));
