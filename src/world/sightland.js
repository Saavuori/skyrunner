import * as THREE from "three";
import { abs, attribute, cameraPosition, cameraViewMatrix, cos, float, length, max, mx_noise_float, normalize, positionWorld, sin, smoothstep, texture, uniform, uv, varying, vec3, vec4 } from "three/tsl";
import { wantAsset } from "../assets.js";
import { SUN, lin } from "../render/graphics.js";
import { save } from "../progress.js";
import { atHome } from "./origin.js";
import { EL, lightAt } from "./epicland.js";
import { makeShore, shoreStep } from "../life/shore.js";
import { SIGHTS_OFF, sightIsle, sightPlaces } from "./sights.js";
import { BUDGET, DRAW, SHORE } from "../data/sights.js";

// ---------- the things to come upon, drawn ----------
// world/sights.js says where everything stands; this fetches the models (assets/sights/sights.glb with the picture the other
// small models use) when the first place comes near, joins a place's pieces into one mesh for each level of detail, and moves
// the shore's small life (life/shore.js) round the viewer. Everything hangs on its island's own group, so it is hidden, dropped
// and carried with the island. If the file never comes nothing is drawn, and nothing is solid (SL.on).
export const SL = { on: false, failed: false, asked: false, places: new Map(), shores: new Map(), stats: { places: 0, tris: 0, draws: 0, life: 0, lifeTris: 0, lifeDraws: 0 } };
const Q = typeof location === "undefined" ? "" : location.search, OFF = SIGHTS_OFF || /[?&]noenv\b/.test(Q);

// the pack: each model's levels of detail as plain arrays; aPart: a moving part's hinge and what it is
const KIND = { wing_L: 1, wing_R: 2, leg_L: 3, leg_R: 4, flipper_L: 5, flipper_R: 6, head: 7, tail: 8 };
let pack = null;
function want() {
    if (SL.asked) return; SL.asked = true;
    Promise.all([wantAsset("sights.pack"), wantAsset("epic.props.color")]).then(([g, color]) => {
        if (!g || !color) { SL.failed = true; return; }
        color.flipY = false; color.wrapS = color.wrapT = THREE.RepeatWrapping; color.anisotropy = 4; color.needsUpdate = true;
        const models = {}, m = new THREE.Matrix4(), v = new THREE.Vector3(), n = new THREE.Vector3(), h = new THREE.Vector3();
        for (const root of g.scene.children) {
            const [id, lod] = root.name.split("-"), D = { pos: [], nrm: [], uvs: [], col: [], part: [], idx: [] };
            root.updateMatrixWorld(true); const inv = root.matrixWorld.clone().invert();
            root.traverse(o => {
                if (!o.isMesh) return;
                m.multiplyMatrices(inv, o.matrixWorld); h.setFromMatrixPosition(m);
                const A = o.geometry.attributes, base = D.pos.length / 3, part = [o.name, o.parent && o.parent.name].map(s => KIND[(s || "").replace(/^.*__/, "").replace(/_\d+$/, "")]).find(Boolean) || 0;
                for (let i = 0; i < A.position.count; i++) {
                    v.fromBufferAttribute(A.position, i).applyMatrix4(m); n.fromBufferAttribute(A.normal, i).transformDirection(m);
                    D.pos.push(v.x, v.y, v.z); D.nrm.push(n.x, n.y, n.z); D.uvs.push(A.uv.getX(i), A.uv.getY(i)); D.part.push(h.x, h.y, h.z, part);
                    D.col.push(A.color ? A.color.getX(i) : 1, A.color ? A.color.getY(i) : 1, A.color ? A.color.getZ(i) : 1);
                }
                const I = o.geometry.index; for (let i = 0; i < I.count; i++) D.idx.push(I.getX(i) + base);
            });
            (models[id] || (models[id] = []))[+lod] = D;
        }
        pack = { models, color }; SL.on = true;
    });
}
const attr = (g, name, a, n) => g.setAttribute(name, new THREE.Float32BufferAttribute(a, n));
const colour = () => texture(pack.color, uv()).mul(vec4(attribute("aCol", "vec3"), 1));

// the group a place's or an animal's island is drawn in now, or null; and the ground as it is drawn there
function ownerOf(I) { if (I.epic) { const V = EL.views.get(I.key); return V && !V.dead ? V.group : null; } return I.is.mesh || null; }
// (a home island's ground is a grid of 8 to 12 m triangles, up to a hand's breadth off the height the wheels meet: what lies on
// the sand must lie on the triangles)
function drawnGround(I) {
    if (I.epic) return I.ground;
    const me = I.is.ground || (I.is.mesh && I.is.mesh.children.find(o => o.isMesh && o.geometry.parameters && o.geometry.parameters.widthSegments));
    const g = me && me.geometry, seg = g && g.parameters && g.parameters.widthSegments; if (!seg) return I.ground;
    const size = g.parameters.width, step = size / seg, n = seg + 1, P = g.attributes.position;
    return (x, z) => {
        const fx = (x + size / 2) / step, fz = (z + size / 2) / step, i = Math.floor(fx), j = Math.floor(fz); if (i < 0 || j < 0 || i >= seg || j >= seg) return I.ground(x, z);
        const u = fx - i, w = fz - j, a = P.getY(j * n + i), d = P.getY(j * n + i + 1), b = P.getY((j + 1) * n + i), c = P.getY((j + 1) * n + i + 1);
        return u + w <= 1 ? a + (d - a) * u + (b - a) * w : c + (b - c) * (1 - u) + (d - c) * (1 - w);
    };
}

// ---------- the places ----------
function joined(T, lod, ground) {
    const D = { pos: [], nrm: [], uvs: [], col: [], idx: [] };
    for (const q of T.pieces) {
        const L = pack.models[q.model]; if (!L) continue;
        const M = L[Math.min(lod, L.length - 1)], base = D.pos.length / 3, fixed = q.shape.floors.length > 0 || q.y < 0.3, y = fixed ? q.y : ground(q.x, q.z) - 0.01;
        for (let i = 0; i < M.pos.length; i += 3) {
            const a = M.pos[i], b = M.pos[i + 2], na = M.nrm[i], nb = M.nrm[i + 2];
            D.pos.push(q.x + a * q.c + b * q.s, y + M.pos[i + 1], q.z - a * q.s + b * q.c); D.nrm.push(na * q.c + nb * q.s, M.nrm[i + 1], -na * q.s + nb * q.c);
        }
        for (const v of M.uvs) D.uvs.push(v); for (const v of M.col) D.col.push(v); for (const i of M.idx) D.idx.push(i + base);
    }
    const g = new THREE.BufferGeometry(); attr(g, "position", D.pos, 3); attr(g, "normal", D.nrm, 3); attr(g, "uv", D.uvs, 2); attr(g, "aCol", D.col, 3); g.setIndex(D.idx); g.computeBoundingSphere(); g.userData.shared = true;
    return g;
}
// a trodden line nearly grown over: a ribbon laid on the drawn ground, worn through in patches, its edges ragged
function pathMesh(T, ground, mats) {
    const P = T.P; if (!P.path) return null;
    const pos = [], nrm = [], aE = [], idx = [], L = P.path.line, w = P.path.w * 0.5 + 0.35; let run = 0, rows = 0;
    const total = L.slice(1).reduce((s, b, i) => s + Math.hypot(b[0] - L[i][0], b[1] - L[i][1]), 0);
    for (let i = 1; i < L.length; i++) {
        const [ax, az] = L[i - 1], [bx, bz] = L[i], d = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(d / 0.7));
        for (let k = i > 1 ? 1 : 0; k <= n; k++) {
            const t = k / n, prev = L[Math.max(0, i - 2)], next = L[Math.min(L.length - 1, i + 1)], tx = (bx - ax) * 1 + ((1 - t) * (ax - prev[0]) + t * (next[0] - bx)) * 0.5, tz = (bz - az) + ((1 - t) * (az - prev[1]) + t * (next[1] - bz)) * 0.5, l = Math.hypot(tx, tz), x = ax + (bx - ax) * t, z = az + (bz - az) * t, along = run + d * t;
            for (let e = -2; e <= 2; e++) { const X = x - tz / l * w * e / 2, Z = z + tx / l * w * e / 2; pos.push(X, ground(X, Z) + 0.035, Z); nrm.push(0, 1, 0); aE.push(Math.abs(e) / 2, Math.min(1, along / 0.8, (total - along) / 1.6)); }
            if (rows++) { const q = (rows - 2) * 5; for (let e = 0; e < 4; e++) idx.push(q + e, q + e + 1, q + e + 5, q + e + 1, q + e + 6, q + e + 5); }
        }
        run += d;
    }
    const g = new THREE.BufferGeometry(); attr(g, "position", pos, 3); attr(g, "normal", nrm, 3); attr(g, "aEdge", aE, 2); g.setIndex(idx); g.computeBoundingSphere(); g.userData.shared = true;
    const me = new THREE.Mesh(g, mats.path); me.receiveShadow = true; me.renderOrder = 1; return me;
}
const home = {};
function matsFor(I, V) {
    const K = V ? V.sightMats || (V.sightMats = {}) : home; if (K.body) return K;
    const lit = V ? varying(lightAt(V.U, positionWorld.xz)) : float(1);
    K.body = new THREE.MeshStandardNodeMaterial({ roughness: 0.88, metalness: 0, side: THREE.DoubleSide, alphaTest: 0.4 });
    const c = colour(); K.body.colorNode = vec4(c.rgb.mul(lit), c.a);
    const e = attribute("aEdge", "vec2"), n = mx_noise_float(positionWorld.xz.mul(1.7)).mul(0.5).add(mx_noise_float(positionWorld.xz.mul(6.1)).mul(0.3)), a = smoothstep(0.12, 0.62, float(0.92).sub(e.x.mul(e.x).mul(0.85)).add(n.mul(0.9)).mul(e.y));
    K.path = new THREE.MeshStandardNodeMaterial({ roughness: 1, metalness: 0, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    K.path.colorNode = vec4(vec3(...lin("#7c6a4c").toArray()).mul(n.mul(0.25).add(1)).mul(lit), a.mul(0.62));
    return K;
}
function placeFrame(T, cam, tier) {
    const owner = ownerOf(T.I); let S = SL.places.get(T.P.id);
    if (S && S.owner !== owner) { if (S.group.parent) S.group.parent.remove(S.group); for (const m of S.lods) if (m) m.geometry.dispose(); if (S.path) S.path.geometry.dispose(); SL.places.delete(T.P.id); S = null; }
    if (!owner) return;
    const x = cam.x - T.I.X, z = cam.z - T.I.Z; let d = 1e9; for (const q of T.pieces) d = Math.min(d, Math.hypot(x - q.x, cam.y - q.y - 1.5, z - q.z));
    if (d > DRAW.far[tier]) { if (S) S.group.visible = false; return; }
    if (!pack) return want();
    if (!S) { S = { owner, group: new THREE.Group(), lods: [], lod: -1, ground: drawnGround(T.I), mats: matsFor(T.I, T.I.epic && EL.views.get(T.I.key)) }; S.group.name = "sight " + T.P.id; S.group.position.set(T.I.X, 0, T.I.Z); owner.add(S.group); SL.places.set(T.P.id, S); }
    // (a little further out before it is let go than it is taken up)
    let lod = d < DRAW.lod[0] + (S.lod === 0 ? 4 : 0) ? 0 : d < DRAW.lod[1] + (S.lod === 1 ? 15 : 0) ? 1 : 2;
    if (!S.lods[lod]) { const me = new THREE.Mesh(joined(T, lod, S.ground), S.mats.body); me.castShadow = lod < 2; me.receiveShadow = true; me.name = `sight ${T.P.id} ${lod}`; S.lods[lod] = me; S.group.add(me); }
    S.lods.forEach((m, i) => { if (m) m.visible = i === lod; }); S.lod = lod; S.group.visible = true;
    if (d < DRAW.path && S.path === undefined) { S.path = pathMesh(T, S.ground, S.mats); if (S.path) S.group.add(S.path); }
    if (S.path) S.path.visible = d < DRAW.path;
    const st = SL.stats; st.places++; st.draws += S.path && S.path.visible ? 2 : 1; st.tris += S.lods[lod].geometry.index.count / 3 + (S.path && S.path.visible ? S.path.geometry.index.count / 3 : 0);
}

// ---------- the small life ----------
const viewDir = v => normalize(cameraViewMatrix.mul(vec4(v, 0)).xyz);
const MODEL = { crab: L => [L.model], wader: () => ["wader_standing", "wader_flying"], turtle: () => ["turtle_beach"], fish: () => ["fish_reef"], ray: () => ["ray_spotted"], butterfly: () => ["butterfly_a", "butterfly_b"] };
// aI: where it is and its heading; aJ: its steps' phase, how hard it moves, its size, its pitch
function lifeMat(kind) {
    const I = attribute("aI", "vec4"), J = attribute("aJ", "vec4"), P = attribute("aPart", "vec4"), p0 = attribute("position", "vec3"), n0 = attribute("normal", "vec3"), is = v => float(1).sub(abs(P.w.sub(v)).min(1)), ph = J.x, amt = J.y;
    const rz = (v, a) => vec3(v.x.mul(cos(a)).sub(v.y.mul(sin(a))), v.x.mul(sin(a)).add(v.y.mul(cos(a))), v.z), rx = (v, a) => vec3(v.x, v.y.mul(cos(a)).sub(v.z.mul(sin(a))), v.y.mul(sin(a)).add(v.z.mul(cos(a)))), ry = (v, a) => vec3(v.x.mul(cos(a)).add(v.z.mul(sin(a))), v.y, v.z.mul(cos(a)).sub(v.x.mul(sin(a))));
    let p = p0, n = n0; const about = (f, a) => { p = P.xyz.add(f(p.sub(P.xyz), a)); n = f(n, a); };
    if (kind === "crab") { const leg = smoothstep(0.045, 0.085, abs(p0.x)).mul(amt); p = p.add(vec3(sin(ph.mul(46).add(p0.z.mul(70)).add(p0.x.sign().mul(1.6))).mul(leg).mul(0.012), max(0, sin(ph.mul(46).add(p0.z.mul(70)).add(p0.x.sign().mul(1.6)).add(1.5))).mul(leg).mul(0.014), 0)); }
    if (kind === "wader") { about(rx, sin(ph.mul(34)).mul(amt).mul(0.75).mul(is(3).sub(is(4)))); about(rz, sin(ph.mul(30)).mul(0.75).add(0.1).mul(is(1).sub(is(2)))); }
    if (kind === "butterfly") about(rz, sin(ph.mul(21)).mul(1.1).add(0.15).mul(is(1).sub(is(2))));
    if (kind === "turtle") { const s = sin(ph.mul(2.6)); about(ry, s.mul(0.5).mul(amt).mul(is(5).sub(is(6)))); about(rz, cos(ph.mul(2.6)).mul(0.22).mul(amt).mul(is(5).sub(is(6)))); about(rx, sin(ph.mul(0.7)).mul(0.14).mul(is(7))); }
    if (kind === "fish") about(ry, sin(ph.mul(11)).mul(0.5).mul(is(8)));
    if (kind === "ray") { const w = sin(ph.mul(2.4).sub(p0.z.mul(2.2))).mul(abs(p0.x)).mul(0.42); p = p.add(vec3(0, w, 0)); }
    p = rx(p, J.w); n = rx(n, J.w); p = ry(p.mul(J.z), I.w); n = ry(n, I.w);
    const m = new THREE.MeshStandardNodeMaterial({ roughness: kind === "crab" || kind === "turtle" ? 0.62 : 0.85, metalness: 0, side: THREE.DoubleSide, alphaTest: 0.4 });
    m.positionNode = p.add(I.xyz); m.colorNode = colour(); m.normalNode = varying(viewDir(n));
    return m;
}
function fireflyMat() {
    const I = attribute("aI", "vec4"), J = attribute("aJ", "vec4"), m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    // a soft round spot that never gets smaller than about a pixel or two
    const d = length(cameraPosition.sub(I.xyz)), s = max(J.z, d.mul(0.0022)), c = attribute("position", "vec3");
    const view = cameraViewMatrix.transpose(), off = view.mul(vec4(c.x, c.y, 0, 0)).xyz;
    m.positionNode = I.xyz.add(off.mul(s)); const r = length(uv().sub(0.5)).mul(2);
    m.colorNode = vec4(vec3(0.75, 1.0, 0.28).mul(3), smoothstep(1, 0, r).pow(2).mul(varying(J.y))); return m;
}
const mats = {}, matOf = k => mats[k] || (mats[k] = k === "firefly" ? fireflyMat() : lifeMat(k));
function instanced(src, n, kind) {
    const g = new THREE.InstancedBufferGeometry();
    if (kind === "firefly") { const q = new THREE.PlaneGeometry(2, 2); for (const k of ["position", "normal", "uv"]) g.setAttribute(k, q.attributes[k]); g.setIndex(q.index); }
    else { attr(g, "position", src.pos, 3); attr(g, "normal", src.nrm, 3); attr(g, "uv", src.uvs, 2); attr(g, "aCol", src.col, 3); attr(g, "aPart", src.part, 4); g.setIndex(src.idx); }
    for (const k of ["aI", "aJ"]) { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); }
    g.instanceCount = 0; g.userData.shared = true;
    const me = new THREE.Mesh(g, matOf(kind)); me.frustumCulled = false; me.visible = false; me.receiveShadow = kind !== "firefly"; return me;
}
const put = (me, A, size) => { const g = me.geometry, k = g.instanceCount++, i = g.attributes.aI, j = g.attributes.aJ; i.setXYZW(k, A.x, A.y, A.z, A.hd); j.setXYZW(k, A.ph, A.go, size, A.pitch); };
function lifeOf(L, I, owner) {
    const S = { L, I, owner, group: new THREE.Group(), sim: makeShore(L, drawnGround(I)), sets: [] }; S.group.name = "shore " + L.id; S.group.position.set(I.X, 0, I.Z);
    const add = (src, kind, n, shade) => { const me = instanced(src, n, kind); me.castShadow = !!shade; me.name = "shore " + L.id; S.group.add(me); return me; };
    if (L.kind === "firefly") S.sets.push([add(null, "firefly", S.sim.all.length)]);
    else for (const id of MODEL[L.kind](L)) { const M = pack.models[id]; S.sets.push(M.map((src, lod) => add(src, L.kind, S.sim.all.length, lod === 0 && M.length > 1))); }
    // each crab's hole, a low mound: it stays when the crab is in it
    if (L.kind === "crab") { const M = pack.models.crab_hole; S.holes = M.map(src => add(src, "hole", S.sim.all.length)); }
    owner.add(S.group); return S;
}
const _far = { x: 0, y: 0, z: 0 };
function shoreFrame(L, cam, craft, dt) {
    const I = sightIsle(L.island); if (!I) return;
    const owner = ownerOf(I); let S = SL.shores.get(L.id);
    if (S && S.owner !== owner) { if (S.group.parent) S.group.parent.remove(S.group); S.group.traverse(o => o.geometry && o.geometry.dispose()); SL.shores.delete(L.id); S = null; }
    if (!owner) return;
    const x = cam.x - I.X, z = cam.z - I.Z, far = DRAW.life[L.kind], d = Math.hypot(x - L.at[0], z - L.at[1]) - L.r;
    const night = SUN.y < 0.03, on = d < far && (L.kind === "firefly" ? night : L.kind === "butterfly" ? !night : true);
    if (!on) { if (S) S.group.visible = false; return; }
    if (!pack) return want();
    if (!S) SL.shores.set(L.id, S = lifeOf(L, I, owner));
    S.group.visible = true; _far.x = x; _far.y = cam.y; _far.z = z;
    shoreStep(S.sim, dt, _far, craft && { x: craft.x - I.X, y: craft.y, z: craft.z - I.Z, v: craft.v });
    const all = [...S.sets.flat(), ...(S.holes || [])]; for (const me of all) me.geometry.instanceCount = 0;
    // the nearest few finely made, the rest plainly; each shrinks away towards the end of its range
    const rank = S.sim.all.map(A => [Math.hypot(A.x - x, A.y - cam.y, A.z - z), A]).sort((p, q) => p[0] - q[0]), most = DRAW.most[L.kind] || 0;
    rank.forEach(([r, A], k) => {
        const fade = Math.min(1, Math.max(0, (far - r) / (far * 0.2))), fine = k < most && r < DRAW.near ? 0 : 1;
        if (S.holes) { const q = 0.62 * (0.8 + A.a * 0.5) * fade; if (q > 0.02) put(S.holes[fine || k >= DRAW.most.hole ? 1 : 0], { x: A.hx, y: S.sim.ground(A.hx, A.hz) - 0.005, z: A.hz, hd: A.b * 6.28, ph: 0, go: 0, pitch: 0 }, q); }
        const s = A.size * fade * A.out; if (s < 0.02) return;
        const set = L.kind === "wader" ? S.sets[A.up > 0.02 ? 1 : 0] : S.sets[A.i % S.sets.length];
        put(set[Math.min(fine, set.length - 1)], A, s);
    });
    const st = SL.stats;
    for (const me of all) { const g = me.geometry, n = g.instanceCount; me.visible = n > 0; if (!n) continue; g.attributes.aI.needsUpdate = g.attributes.aJ.needsUpdate = true; st.life += me.material === matOf("hole") ? 0 : n; st.lifeDraws++; st.lifeTris += n * g.index.count / 3; }
}
// once a frame (main.js): the camera, the aircraft { x, y, z, v } or null, and the time since the last frame
export function sightsFrame(cam, craft, dt) {
    const st = SL.stats; for (const k in st) st[k] = 0;
    if (OFF || !atHome() || SL.failed) return;
    const tier = save.gfx === "high" ? "high" : "balanced";
    for (const T of sightPlaces()) placeFrame(T, cam, tier);
    for (const L of SHORE) shoreFrame(L, cam, craft, dt);
}
// for the tests: resolves once the models are in (or known not to come)
export async function sightsReady(ms = 20000) { if (!OFF) want(); const t0 = performance.now(); while (!SL.on && !SL.failed && performance.now() - t0 < ms) await new Promise(ok => setTimeout(ok, 30)); return SL.on; }
export const sightsInfo = () => ({ on: SL.on, failed: SL.failed, budget: BUDGET, ...SL.stats, lods: Object.fromEntries([...SL.places].map(([k, S]) => [k, S.group.visible ? S.lod : -1])), animals: Object.fromEntries([...SL.shores].map(([k, S]) => [k, S.sim.all.map(A => ({ x: A.x, y: A.y, z: A.z, act: A.act, up: A.up, out: A.out }))])) });
