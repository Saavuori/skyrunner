// ---------- the ground cover, drawn: grass, wildflowers and ferns round the camera ----------
// docs/ARCHITECTURE.md ("Ground cover"). world/cover.js says which clumps stand in each lattice cell; this keeps the
// cells within the tier's radius of the camera (a few new ones a frame, nearest first; all dropped when the floating
// origin moves), and draws every clump of blades with one instanced mesh (a shared clump of ten tapered blades,
// three of them with flower or seed heads, shaped per clump by its height, width, lean and colours), and each kind
// that names a Blender model with its own instanced mesh of that model once it has loaded. In the vertex shader the
// blades sway in the wind (stronger at the tip, gusts rolling across the field), and each clump shrinks away as the
// camera leaves it, the sparse ones first, so the edge of the cover never shows. Nothing is drawn when the camera
// is higher above the ground than the tier's ceiling. Drawing code: Math is fine here.
import * as THREE from "three";
import { attribute, cameraPosition, cameraViewMatrix, clamp, float, length, max, mix, normalize, pow, sin, smoothstep, texture, uniform, uv, varying, vec2, vec3, vec4 } from "three/tsl";
import { save } from "../progress.js";
import { scene } from "../render/graphics.js";
import { seaU } from "../render/sea.js";
import { KINDS, SWAY, TIERS } from "../data/groundcover.js";
import { KIND_NAMES, STRIDE, cellAt, cellCentre, cellCover } from "./cover.js";
import { kit, keepCover, wantKit } from "./envkit.js";
import { groundAt } from "./jobs.js";
import { frameNo } from "./origin.js";

// ?noenv (the tests' pages for other things) leaves the cover out, as it does the island scenery (world/scenery.js);
// ?nocover only the cover
const Q = typeof location !== "undefined" ? location.search : "";
export const GC = { tier: "", T: null, cells: new Map(), frameNo: -1, dirty: false, on: !/[?&](noenv|nocover)\b/.test(Q), mesh: null, models: [], stats: { cells: 0, clumps: 0, made: 0, ms: 0, hidden: false }, at: { x: 1e9, z: 1e9 }, seen: { x: 1e9, z: 1e9 }, pending: true };
const uWind = uniform(new THREE.Vector2(0, 0)), uR = uniform(95), uFade = uniform(0.5);
const tierOf = () => TIERS[save.gfx] ? save.gfx : "balanced";
const MODEL_KINDS = KIND_NAMES.map(k => KINDS[k].model || null);

// ---------- the clump of blades ----------
// ten blades from a disc, each a tapered strip of two segments and a tip (five vertices, three triangles), leaning
// out from the middle; blades 0–2 carry a small head (two crossed quads) at the tip
function clumpGeometry() {
    const pos = [], side = [], lean = [], head = [], idx = [];
    let seed = 7;
    const r = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (let b = 0; b < 10; b++) {
        const a = b / 10 * Math.PI * 2 + r() * 0.6, rad = Math.sqrt(r()) * 0.9, bx = Math.cos(a) * rad, bz = Math.sin(a) * rad;
        // the blade faces a random way; it leans out from the middle, give or take
        const f = r() * Math.PI, sx = Math.cos(f), sz = Math.sin(f), la = a + (r() - 0.5) * 1.2, lx = Math.cos(la), lz = Math.sin(la), tall = 0.75 + r() * 0.25;
        const base = pos.length / 3;
        for (const [t, w] of [[0, 1], [0.5, 0.62]]) for (const s of [-1, 1]) { pos.push(bx, t * tall, bz); side.push(sx * s * w, sz * s * w, 0, 0); lean.push(lx, lz); head.push(0, 0, 0); }
        pos.push(bx, tall, bz); side.push(0, 0, 0, 0); lean.push(lx, lz); head.push(0, 0, 0);
        idx.push(base, base + 1, base + 3, base, base + 3, base + 2, base + 2, base + 3, base + 4);
        if (b < 3) {
            // the head: two crossed quads round the tip, flagged by side.z = 1
            for (const q of [0, 1]) {
                const h0 = pos.length / 3, ca = q ? 0 : 1, sa = q ? 1 : 0;
                for (const [u, v] of [[-1, -0.6], [1, -0.6], [1, 1], [-1, 1]]) { pos.push(bx, tall, bz); side.push(0, 0, 1, 0); lean.push(lx, lz); head.push(u * ca, v, u * sa); }
                idx.push(h0, h0 + 1, h0 + 2, h0, h0 + 2, h0 + 3);
            }
        }
    }
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("aSide", new THREE.Float32BufferAttribute(side, 4));
    g.setAttribute("aLean", new THREE.Float32BufferAttribute(lean, 2));
    g.setAttribute("aHead", new THREE.Float32BufferAttribute(head, 3));
    g.setIndex(idx);
    g.instanceCount = 0;
    return g;
}

// the per-clump numbers (world/cover.js STRIDE): five vec4s, one buffer, read through interleaved views
function instanceAttrs(g, cap) {
    const buf = new THREE.InstancedInterleavedBuffer(new Float32Array(cap * STRIDE), STRIDE);
    buf.setUsage(THREE.DynamicDrawUsage);
    ["aP", "aS", "aC", "aT", "aH"].forEach((n, i) => g.setAttribute(n, new THREE.InterleavedBufferAttribute(buf, 4, i * 4)));
    g.userData.buf = buf; g.userData.cap = cap;
    return buf;
}

// where a clump shows: its fade with the camera's distance (thinning by its rank first, then shrinking), and the wind
function common() {
    const P = attribute("aP", "vec4"), S = attribute("aS", "vec4"), C = attribute("aC", "vec4"), Tt = attribute("aT", "vec4");
    const d = length(cameraPosition.sub(P.xyz));
    // the share of clumps kept at this distance: all of them out to (1 − fade) of the radius, none at the radius
    const keep = smoothstep(uR, uR.mul(float(1).sub(uFade)), d);
    const show = clamp(keep.sub(C.w.mul(0.85)).mul(6), 0, 1);
    const cy = P.w.cos(), sy = P.w.sin();
    const rot = v => vec3(v.x.mul(cy).sub(v.z.mul(sy)), v.y, v.x.mul(sy).add(v.z.mul(cy)));
    // the wind: a slow sway and a quicker flutter, gusts rolling across the field in the wind's direction
    const t = seaU.uTime, wl = length(uWind), wdir = uWind.div(max(wl, 0.001));
    const gust = sin(P.x.mul(wdir.x).add(P.z.mul(wdir.y)).div(SWAY.gust).sub(t.mul(1.3).mul(wl.mul(0.25).add(0.6)))).mul(0.5).add(0.5);
    const amt = wl.div(SWAY.strength).add(SWAY.calm).min(1.6).mul(SWAY.amount);
    const sway = sin(t.mul(2.1).add(Tt.w)).mul(0.35).add(sin(t.mul(4.7).add(Tt.w.mul(1.7))).mul(0.12)).add(gust.mul(0.9)).mul(amt);
    const across = sin(t.mul(1.6).add(Tt.w.mul(2.3))).mul(amt).mul(0.35);
    const windAt = k => vec3(wdir.x.mul(sway).sub(wdir.y.mul(across)), 0, wdir.y.mul(sway).add(wdir.x.mul(across))).mul(k).add(vec3(0, sway.abs().mul(k).mul(-0.25), 0));
    return { P, S, C, Tt, show, rot, windAt, d };
}

function bladeMaterial() {
    const { P, S, C, Tt, show, rot, windAt } = common();
    const H = attribute("aH", "vec4"), base = attribute("position", "vec3"), sd = attribute("aSide", "vec4"), ln = attribute("aLean", "vec2"), hd = attribute("aHead", "vec3");
    const t = base.y, isHead = sd.z, h = S.x, w = S.y;
    // a blade: its foot on the clump's disc, its sides tapering in, bending out along its lean as it rises
    const bend = t.mul(t).mul(S.z).mul(h);
    const halfW = h.mul(0.03).add(0.012).mul(float(1).sub(t.mul(0.35)));
    let local = vec3(base.x.mul(w).mul(0.5).add(sd.x.mul(halfW)).add(ln.x.mul(bend)), t.mul(h).mul(float(1).sub(S.z.mul(0.35).mul(t))), base.z.mul(w).mul(0.5).add(sd.y.mul(halfW)).add(ln.y.mul(bend)));
    local = local.add(hd.mul(S.w).mul(isHead));
    const pos = P.xyz.add(rot(local).add(windAt(t.mul(t).mul(h))).mul(show));
    const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.85, metalness: 0, side: THREE.DoubleSide });
    m.positionNode = pos;
    // dark at the foot, where the clump shades itself, to the lighter tip; the heads their own colour
    const col = mix(mix(C.xyz, Tt.xyz, pow(t, 0.8)).mul(t.mul(0.45).add(0.55)), H.xyz, isHead);
    m.colorNode = vec4(varying(col), 1);
    // lit as the ground is (the normal straight up, leaning a little with the blade), so a meadow and the ground under
    // it shade alike; the heads face the sky
    const nW = normalize(vec3(ln.x.mul(0.25).mul(t), 1, ln.y.mul(0.25).mul(t)));
    m.normalNode = normalize(cameraViewMatrix.mul(vec4(nW, 0)).xyz);
    return m;
}

// a kind drawn as its Blender model: the model's LOD0, scaled to the clump's height, swaying by its own height
function modelMaterial(src, modelH, tintHex) {
    const { P, S, C, show, rot, windAt } = common();
    const base = attribute("position", "vec3"), k = S.x.div(modelH), t = clamp(base.y.div(modelH), 0, 1);
    const local = vec3(base.x.mul(k).mul(S.y), base.y.mul(k), base.z.mul(k).mul(S.y));
    const pos = P.xyz.add(rot(local).add(windAt(t.mul(t).mul(S.x))).mul(show));
    const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.95, metalness: 0, side: THREE.DoubleSide, alphaTest: 0.5 });
    m.positionNode = pos;
    const tex = src.map ? texture(src.map, uv()) : vec4(1);
    const tint = new THREE.Color(tintHex || "#ffffff").convertSRGBToLinear();
    // the model's own colours, tinted, a little of the clump's colour range for variety, darker at the foot
    m.colorNode = vec4(tex.rgb.mul(vec3(tint.r, tint.g, tint.b)).mul(mix(C.xyz.div(max(C.x.add(C.y).add(C.z).div(3), 0.01)), vec3(1), 0.75)).mul(t.mul(0.3).add(0.7)), 1);
    if (src.map) m.opacityNode = keepCover(src.map, 1);
    const nW = vec3(0, 1, 0);
    m.normalNode = normalize(cameraViewMatrix.mul(vec4(nW, 0)).xyz);
    return m;
}

// ---------- the meshes ----------
function makeMesh(g, mat, name, shadows) {
    const me = new THREE.Mesh(g, mat);
    me.frustumCulled = false; me.name = name; me.castShadow = false; me.receiveShadow = shadows;
    // drawn in whatever frame the game is in, like the streamed tiles (main.js hides the authored world far from home)
    me.userData.groundCover = true;
    scene.add(me);
    return me;
}
function setTier() {
    const tier = tierOf();
    if (GC.tier === tier) return;
    dropAll();
    GC.tier = tier; GC.T = TIERS[tier];
    uR.value = GC.T.radius; uFade.value = GC.T.fade;
    const g = clumpGeometry(); instanceAttrs(g, GC.T.max);
    GC.mesh = makeMesh(g, bladeMaterial(), "ground cover", GC.T.shadows);
    GC.models = [];
    if (GC.T.models) for (const name of new Set(MODEL_KINDS.filter(Boolean))) wantKit(name).then(k => { if (k && GC.tier === tier) addModel(name, k); });
}
// a model kind's mesh once its model is in: the clumps of every kind that names it move over to it
function addModel(name, k) {
    const lod = k.lods[0], [key, geo] = [...lod.entries()][0], src = k.mats.get(key);
    const box = geo.boundingBox || (geo.computeBoundingBox(), geo.boundingBox), modelH = Math.max(0.1, box.max.y);
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute("position", geo.attributes.position); if (geo.attributes.uv) g.setAttribute("uv", geo.attributes.uv);
    g.setIndex(geo.index); g.instanceCount = 0;
    instanceAttrs(g, Math.ceil(GC.T.max / 3));
    const kinds = new Set(MODEL_KINDS.map((m, i) => m === name ? i : -1).filter(i => i >= 0));
    GC.models.push({ name, kinds, mesh: makeMesh(g, modelMaterial(src, modelH, KINDS[KIND_NAMES[[...kinds][0]]].tint), "ground cover " + name, GC.T.shadows) });
    GC.dirty = true;
}
function dropAll() {
    for (const me of [GC.mesh, ...GC.models.map(m => m.mesh)]) if (me) { scene.remove(me); me.geometry.dispose(); me.material.dispose(); }
    GC.mesh = null; GC.models = []; GC.cells.clear(); GC.dirty = true;
}

// ---------- each frame ----------
const keyOf = (f, X, Y) => `${f}/${X}/${Y}`;
export function groundCoverFrame(cam, windV, budgetMs = 2) {
    if (!GC.on) { if (GC.mesh) GC.mesh.visible = false; return; }
    setTier();
    const T = GC.T, t0 = performance.now();
    if (windV) uWind.value.set(windV.x, windV.z);
    // the floating origin moved: every clump is somewhere else in the new frame
    if (GC.frameNo !== frameNo) { GC.cells.clear(); GC.frameNo = frameNo; GC.dirty = true; }
    const agl = cam.y - Math.max(0, groundAt(cam.x, cam.z));
    const hidden = agl > T.ceiling;
    GC.stats.hidden = hidden;
    for (const me of [GC.mesh, ...GC.models.map(m => m.mesh)]) me.visible = !hidden && me.geometry.instanceCount > 0;
    if (hidden) return;
    // nothing to do while the camera has moved less than 2 m and every cell in reach is made
    if (!GC.pending && !GC.dirty && Math.hypot(cam.x - GC.seen.x, cam.z - GC.seen.z) < 2) { GC.stats.ms = performance.now() - t0; return; }
    GC.seen = { x: cam.x, z: cam.z };
    // the cells within the radius, nearest first; the ones not yet made are made within the budget
    const c = cellAt(cam.x, cam.z), cc = cellCentre(c.face, c.x, c.y), size = cc.size || 15.6, n = Math.max(2, Math.round(size / T.spacing));
    const reach = T.radius + size, k = Math.ceil(reach / size), want = [];
    for (let dy = -k; dy <= k; dy++) for (let dx = -k; dx <= k; dx++) {
        const d = Math.hypot(dx, dy) * size;
        if (d > reach) continue;
        want.push([d, c.face, c.x + dx, c.y + dy]);
    }
    want.sort((a, b) => a[0] - b[0]);
    const keep = new Set();
    let made = 0, pending = false;
    for (const [, f, X, Y] of want) {
        const key = keyOf(f, X, Y);
        keep.add(key);
        if (GC.cells.has(key)) continue;
        if (performance.now() - t0 > budgetMs && made > 0) { pending = true; continue; }
        const ctr = cellCentre(f, X, Y);
        GC.cells.set(key, { data: cellCover(f, X, Y, n), x: ctr.x, z: ctr.z });
        made++; GC.dirty = true;
    }
    for (const key of GC.cells.keys()) if (!keep.has(key)) { GC.cells.delete(key); GC.dirty = true; }
    // refill the instances when the cells changed, or the camera moved on (the clumps nearer the edge are thinner)
    if (GC.dirty || Math.hypot(cam.x - GC.at.x, cam.z - GC.at.z) > 6) fill(cam);
    GC.pending = pending;
    GC.stats.made += made; GC.stats.cells = GC.cells.size; GC.stats.ms = performance.now() - t0;
}
// copy the cells' clumps into the meshes' buffers: each cell's clumps that its distance keeps (the fade's thinning,
// with a margin), split between the blades and the model kinds
function fill(cam) {
    const T = GC.T, R = T.radius, inner = R * (1 - T.fade);
    const outs = [{ me: GC.mesh, n: 0, kinds: null }, ...GC.models.map(m => ({ me: m.mesh, n: 0, kinds: m.kinds }))];
    const route = new Map();
    for (const o of outs) if (o.kinds) for (const k of o.kinds) route.set(k, o);
    for (const cell of GC.cells.values()) {
        const D = cell.data, d = Math.max(0, Math.hypot(cell.x - cam.x, cell.z - cam.z) - 12);
        const keepShare = d <= inner ? 1 : d >= R ? 0 : 1 - (d - inner) / (R - inner);
        if (keepShare <= 0) continue;
        const lim = keepShare / 0.85 + 0.2;
        for (let o = 0; o < D.length; o += STRIDE) {
            if (D[o + 11] > lim) continue;
            const out = route.get(D[o + 19]) || outs[0], g = out.me.geometry;
            if (out.n >= g.userData.cap) continue;
            g.userData.buf.array.set(D.subarray(o, o + STRIDE), out.n * STRIDE);
            out.n++;
        }
    }
    let total = 0;
    for (const o of outs) {
        const g = o.me.geometry, buf = g.userData.buf;
        buf.clearUpdateRanges(); buf.addUpdateRange(0, Math.max(1, o.n) * STRIDE); buf.needsUpdate = true;
        g.instanceCount = o.n; o.me.visible = o.n > 0; total += o.n;
    }
    GC.stats.clumps = total;
    GC.at = { x: cam.x, z: cam.z }; GC.dirty = false;
}
export function setGroundCover(on) { GC.on = !!on; if (!on) for (const me of [GC.mesh, ...GC.models.map(m => m.mesh)]) if (me) me.visible = false; }
export const groundCoverInfo = () => ({ ...GC.stats, tier: GC.tier, models: GC.models.map(m => m.name), on: GC.on });
export const groundCoverDraws = () => [GC.mesh, ...GC.models.map(m => m.mesh)].filter(me => me && me.visible).length;
// for the tests: every clump in the cells kept now, as { x, y, z, kind }
export function groundCoverClumps() {
    const out = [];
    for (const cell of GC.cells.values()) for (let o = 0; o < cell.data.length; o += STRIDE) out.push({ x: cell.data[o], y: cell.data[o + 1], z: cell.data[o + 2], kind: KIND_NAMES[cell.data[o + 19]] });
    return out;
}
