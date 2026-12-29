import * as THREE from "three";
import { attribute, float, length, mix, positionWorld, smoothstep, texture, vec3, vec4 } from "three/tsl";
import { Q, V3, clamp, smooth } from "../util.js";
import { AC, save } from "../progress.js";
import { CUTS, HARD, PIECES, PUFFS, TIMES, WET , OVER } from "../data/crash.js";
import { LIGHT_UNIT, scene } from "../render/graphics.js";
import { PIPES } from "../render/engine.js";
import { movers } from "../render/shadowkeep.js";
import { uniform } from "../render/uniforms.js";
import { tierOf } from "../render/tier.js";
import { CL } from "../render/cloudfield.js";
import { noiseTex, seaRing } from "../render/sea.js";
import { asLight } from "../render/sky.js";
import { paintedLight } from "../render/tone.js";
import { DROP, FLAKE, STREAK, dropPuffs, hidePuffs, puffsFrame, puffsInfo, shiftPuffs, throwPuffs, warmPuffs } from "../render/puffs.js";
import { groundAt, surfaceAt } from "../world/jobs.js";
import { atHome } from "../world/origin.js";
import { epicAt } from "../world/epic.js";
import { isLava } from "../world/fire.js";
import { seaHeight } from "../world/seastate.js";
import { noiseBurst } from "../audio.js";
import { bedAt, freshLevel, windV } from "../flight/physics.js";
import { WATER } from "../data/shallows.js";
import { LAMP, landLight, plane } from "./model.js";

// ---------- the crash: the aircraft comes apart ----------
// The aircraft drawn is cut into its nose, cabin, tail, wings, wheels and propellers, in whatever model it has, and the pieces go on with the speed it
// had: they tumble, dig in, slide and come to rest, or splash and go under. How much of it comes apart, and whether it burns, is how hard it hit
// (src/data/crash.js). Everything is made while the aircraft stands at the start (readyFrame): the pieces are drawn with the aircraft's own materials as
// skinned meshes, as it is itself, so nothing is new to the graphics card when it happens.
//   CRASH.on      a wreck is there; focus, dir, hard, t: for the camera (render/cameras.js): where it is, the way it came, 0 to 1, seconds since
export const CRASH = { on: false, t: 0, hard: 0, focus: new V3(), dir: new V3(0, 0, -1), water: false, broken: false, fire: 0 };
const MID = 0, NOSE = 1, TAIL = 2, WINGL = 3, WINGR = 4, GEAR = 5, PROP = 8, MOST = 12;
const _m = new THREE.Matrix4(), _inv = new THREE.Matrix4(), _p = new V3(), _r = new V3(), _n = new V3(), _v = new V3(), _j = new V3(), _q = new Q(), _a = new V3();
const rand = (a, b) => a + (b - a) * Math.random();
// the ways the outermost points of a piece are looked for: it stands and slides on those
const WAYS = []; for (const x of [-1, 0, 1]) for (const y of [-1, 0, 1]) for (const z of [-1, 0, 1]) if (x || y || z) WAYS.push(new V3(x, y, z).normalize());

// ---------- cutting it up ----------
let W = null;   // the wreck made ready: { key, todo, group, bones, skeleton, parts, meshes, wait }
// what is drawn of the aircraft from outside: each mesh, but not what blinks, spins as a disc or shows only from the seat
function drawnMeshes() {
    const out = [];
    const walk = o => {
        if (o !== plane && (!o.visible || o.userData.live)) return;
        if (o.isMesh && o.layers.mask && o.geometry && o.material && !Array.isArray(o.material) && !o.isInstancedMesh && !o.isBatchedMesh) out.push(o);
        for (const c of o.children) walk(c);
    };
    walk(plane);
    return out;
}
function begin(list, key) {
    const group = new THREE.Group(); group.name = "wreck"; group.userData.everywhere = true;
    const bones = Array.from({ length: MOST }, () => { const b = new THREE.Bone(); group.add(b); return b; });
    plane.updateMatrixWorld(true); _inv.copy(plane.matrixWorld).invert();
    // how long and how wide it is, from its largest mesh
    const box = new THREE.Box3(), b = new THREE.Box3();
    for (const o of list) { if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); box.union(b.copy(o.geometry.boundingBox).applyMatrix4(toPlane(o))); }
    const len = box.max.z - box.min.z;
    return { key, todo: list, group, bones, skeleton: null, meshes: [], props: [], wait: 0, zN: box.min.z + CUTS.nose * len, zT: box.max.z - CUTS.tail * len, xW: Math.max(0.9, CUTS.wing * Math.max(box.max.x, -box.min.x)),
        parts: Array.from({ length: MOST }, () => ({ n: 0, sum: new V3(), far: WAYS.map(() => ({ d: -1e9, p: new V3() })), min: new V3(1e9, 1e9, 1e9), max: new V3(-1e9, -1e9, -1e9) })) };
}
// a skinned mesh's shape is kept as it was when it was put together, in its root's own frame; any other is where it stands
const toPlane = o => _m.multiplyMatrices(_inv, o.isSkinnedMesh ? o.skeleton.bones[0].matrixWorld : o.matrixWorld);
// which piece a point of the aircraft belongs to (x right, y up, z back; m)
function pieceAt(x, y, z) {
    const w = CUTS.ragged * (Math.sin(x * 7.1 + y * 11.3) * Math.sin(z * 9.7 + y * 5.9 + x * 3.1));
    if (z + w > W.zT) return TAIL;
    if (Math.abs(x) + w > W.xW) return x < 0 ? WINGL : WINGR;
    return z + w < W.zN ? NOSE : MID;
}
// (a wheel or a propeller is a piece of its own: known by the name of the part that moves it)
function pieceOfBone(name) {
    const g = /^(Gear|Wheel)([LNR])$/.exec(name); if (g) return GEAR + "LNR".indexOf(g[2]);
    if (!/^(Prop|Blades)/.test(name)) return -1;
    const k = name.replace(/^Blades.*/, "Prop"); let i = W.props.indexOf(k); if (i < 0) { i = W.props.length; W.props.push(k); }
    return Math.min(MOST - 1, PROP + i);
}
function cut(o) {
    const g = o.geometry, P = g.attributes.position, n = P.count, idx = g.index, tris = (idx ? idx.count : n) / 3, S = g.attributes.skinIndex, at = toPlane(o).clone();
    const own = o.isSkinnedMesh ? o.skeleton.bones.map(b => pieceOfBone(b.name)) : null, piece = new Uint8Array(n), index = [], more = [], twin = new Map(), pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
        _p.fromBufferAttribute(P, i).applyMatrix4(at); pos[i * 3] = _p.x; pos[i * 3 + 1] = _p.y; pos[i * 3 + 2] = _p.z;
        const b = own ? own[S.getX(i)] : -1, k = piece[i] = b >= 0 ? b : pieceAt(_p.x, _p.y, _p.z), T = W.parts[k];
        T.n++; T.sum.add(_p); T.min.min(_p); T.max.max(_p);
        if (i % 3 === 0) for (let w = 0; w < WAYS.length; w++) { const d = WAYS[w].dot(_p); if (d > T.far[w].d) { T.far[w].d = d; T.far[w].p.copy(_p); } }
    }
    // a triangle over a break goes with its first corner: the others are made again for that piece
    for (let t = 0; t < tris; t++) {
        const a = idx ? idx.getX(t * 3) : t * 3, k = piece[a]; index.push(a);
        for (const c of [1, 2]) {
            const i = idx ? idx.getX(t * 3 + c) : t * 3 + c; if (piece[i] === k) { index.push(i); continue; }
            const key = i * MOST + k; let j = twin.get(key); if (j === undefined) { j = n + more.length; more.push(i, k); twin.set(key, j = n + more.length / 2 - 1); }
            index.push(j);
        }
    }
    const all = n + more.length / 2, out = new THREE.BufferGeometry(), turn = new THREE.Matrix3().getNormalMatrix(at);
    for (const name of Object.keys(g.attributes)) {
        if (name === "skinIndex" || name === "skinWeight") continue;
        const A = g.attributes[name], s = A.itemSize, d = new Float32Array(all * s);
        for (let i = 0; i < all; i++) { const from = i < n ? i : more[(i - n) * 2]; if (name === "position") { d[i * 3] = pos[from * 3]; d[i * 3 + 1] = pos[from * 3 + 1]; d[i * 3 + 2] = pos[from * 3 + 2]; } else for (let c = 0; c < s; c++) d[i * s + c] = A.getComponent(from, c); }
        const B = new THREE.BufferAttribute(d, s); if (name === "normal") B.applyNormalMatrix(turn); out.setAttribute(name, B);
    }
    const si = new Uint16Array(all * 4), sw = new Float32Array(all * 4);
    for (let i = 0; i < all; i++) { si[i * 4] = i < n ? piece[i] : more[(i - n) * 2 + 1]; sw[i * 4] = 1; }
    out.setAttribute("skinIndex", new THREE.BufferAttribute(si, 4)); out.setAttribute("skinWeight", new THREE.BufferAttribute(sw, 4));
    out.setIndex(all > 65535 ? new THREE.Uint32BufferAttribute(index, 1) : new THREE.Uint16BufferAttribute(index, 1));
    const m = new THREE.SkinnedMesh(out, o.material); m.castShadow = o.castShadow; m.receiveShadow = o.receiveShadow; m.renderOrder = o.renderOrder; m.frustumCulled = false; m.name = "wreck " + (o.material.name || o.material.type);
    W.meshes.push(m);
}
function finish() {
    W.skeleton = new THREE.Skeleton(W.bones, W.bones.map(() => new THREE.Matrix4())); W.group.position.copy(plane.position);
    for (const m of W.meshes) { W.group.add(m); m.bind(W.skeleton, new THREE.Matrix4()); }
    // asked for beside the game, for the view and for the shadows, and not drawn (render/engine.js); then put away
    for (const m of W.meshes) { let view = false, shade = !m.castShadow; m.onReady = v => { if (v) view = true; else shade = true; if (view && shade) delete m.onReady; }; }
    scene.add(W.group); movers.set(W.group, 1); W.wait = 240; W.todo = null;
}
function drop() {
    if (!W) return;
    movers.delete(W.group); scene.remove(W.group); for (const m of W.meshes) m.geometry.dispose(); if (W.skeleton) W.skeleton.dispose();
    W = null;
}
// Each frame of a flight: a little of the wreck is made, until it and the smoke are ready. all: the rest of it now
export function readyFrame(all = false) {
    warmPuffs(tierOf(PUFFS, "crash").most); warmMark();
    if (W && !W.todo && --W.wait > 0 && !all) { if (W.meshes.every(m => !m.onReady)) W.wait = 0; else return; }
    if (W && !W.todo && W.group.visible && !CRASH.on) { for (const m of W.meshes) delete m.onReady; W.group.visible = false; }
    if (!all && (PIPES.pending > 0 && !W || ++looked % 20 && !(W && W.todo))) return;
    const list = drawnMeshes(), key = list.filter(o => o.castShadow).map(o => o.geometry.uuid).join();   // (not the cabin's, which come and go with the view)
    if (!W || W.key !== key) { drop(); W = begin(list, key); if (!all) return; }
    while (W.todo) { const o = W.todo.pop(); if (o) { plane.updateMatrixWorld(true); _inv.copy(plane.matrixWorld).invert(); cut(o); } else finish(); if (!all) return; }
}
let looked = 0;

// ---------- the mark it leaves ----------
// Earth torn up and burnt along the way it slid, and the light of the fire on it: a sheet laid over the ground
const NU = 26, NV = 10, uMark = { k: uniform(0), burnt: uniform(0), glow: uniform(0), own: uniform(0), earth: uniform(new V3(0.27, 0.21, 0.15)) };
let mark = null;
function warmMark() {
    if (mark) return;
    const uv = [], idx = []; for (let i = 0; i <= NU; i++) for (let j = 0; j <= NV; j++) { uv.push(i / NU * 2 - 1, j / NV * 2 - 1); if (i && j) { const a = i * (NV + 1) + j; idx.push(a, a - 1, a - NV - 1, a - 1, a - NV - 2, a - NV - 1); } }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(new Float32Array(uv.length / 2 * 3), 3)); g.setAttribute("aAt", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    const m = asLight(new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
    const a = attribute("aAt", "vec2"), P = positionWorld.xz, n = texture(noiseTex, P.mul(0.045).add(uMark.own)).r, n2 = texture(noiseTex, P.mul(0.21)).r, r = length(a), torn = smoothstep(0.05, 0.5, float(1).sub(r).mul(1.25).add(n.sub(0.5).mul(1.5)).add(n2.sub(0.5).mul(0.5))).mul(smoothstep(1, 0.75, r));
    const soot = mix(uMark.earth, vec3(0.045, 0.04, 0.037), uMark.burnt.mul(smoothstep(0.95, 0.25, r.add(n.sub(0.5).mul(0.5))))), fire = vec3(1, 0.3, 0.05).mul(uMark.glow.mul(smoothstep(0.66, 0.86, n.mul(0.4).add(n2.mul(0.6)).add(float(1).sub(r).mul(0.2))))).mul(0.2);
    m.colorNode = paintedLight(soot.mul(CL.uAmbC.mul(0.55).add(CL.uSunC.mul(0.6))).mul(n2.mul(0.8).add(0.6))).add(fire); m.opacityNode = torn.mul(uMark.k).mul(0.88);
    mark = new THREE.Mesh(g, m); mark.frustumCulled = false; mark.renderOrder = 1; mark.name = "crash mark"; mark.userData.everywhere = true; mark.onReady = () => { delete mark.onReady; if (!mark.userData.laid) mark.visible = false; }; scene.add(mark);
}
function layMark(x, z, dir, long, wide) {
    const p = mark.geometry.attributes.position, a = mark.geometry.attributes.aAt; mark.position.set(Math.round(x), 0, Math.round(z));
    for (let i = 0; i < p.count; i++) { const u = a.getX(i) * long, v = a.getY(i) * wide, X = x + dir.x * u - dir.z * v, Z = z + dir.z * u + dir.x * v; p.setXYZ(i, X - mark.position.x, groundAt(X, Z) + 0.06, Z - mark.position.z); }
    p.needsUpdate = true; uMark.own.value = Math.random(); mark.userData.laid = true; mark.visible = true;
}

// ---------- the pieces, moving ----------
let B = [], want = null, C = null;
const heavy = [6, 3, 1.4, 1.5, 1.5, 0.3, 0.2, 0.3, 0.4, 0.4, 0.4, 0.4];
// the pieces `ks` as one body, its middle at rest c, with what of it can touch the ground
function body(ks, V) {
    ks = ks.filter(k => W.parts[k].n > 20); if (!ks.length) return null;
    const c = new V3(), min = new V3(1e9, 1e9, 1e9), max = min.clone().negate(); let m = 0;
    for (const k of ks) { const T = W.parts[k]; c.addScaledVector(T.sum, heavy[k] / T.n); m += heavy[k]; min.min(T.min); max.max(T.max); }
    c.divideScalar(m); const h = max.sub(min).multiplyScalar(0.5), pts = [];
    for (const k of ks) for (const f of W.parts[k].far) if (!pts.some(p => p.distanceToSquared(f.p) < 0.04)) pts.push(f.p.clone());
    for (const p of pts) p.sub(c);
    const b = { ks, c, m, pts, I: new V3(h.y * h.y + h.z * h.z, h.x * h.x + h.z * h.z, h.x * h.x + h.y * h.y).multiplyScalar(m / 4).addScalar(0.02 * m), size: h.length(), p: c.clone().applyQuaternion(C.q).add(C.p), q: C.q.clone(), v: V.clone(), w: C.w.clone(), n: new V3(0, 1, 0), rest: 0, touch: false, dust: 0, burn: 0, smoke: 0, wet: 0, level: null };
    // (what turned with the aircraft goes on with it)
    b.v.add(_v.crossVectors(C.w, _r.copy(b.p).sub(C.p)).clampLength(0, 12)); B.push(b); return b;
}
const level = (x, z) => { const f = freshLevel(x, z), g = groundAt(x, z); return f !== null && f > g - 0.3 ? f : g < 0 && f === null ? 0 : null; };
// what the turn of a body answers to a push j at r
const turnBy = (b, r, j, k = 1) => { _a.crossVectors(r, j).applyQuaternion(_q.copy(b.q).invert()).divide(b.I).applyQuaternion(b.q); b.w.addScaledVector(_a, k); };
const give = (b, r, n) => { _a.crossVectors(r, n).applyQuaternion(_q.copy(b.q).invert()).divide(b.I).applyQuaternion(b.q).cross(r); return 1 / b.m + n.dot(_a); };
function move(b, h) {
    b.v.y -= 9.81 * h;
    let under = 0;
    if (b.level !== null) {
        under = clamp((b.level + 0.3 - b.p.y) / Math.max(0.6, b.size * 0.4) + 0.5, 0, 1);
        if (under > 0) { const k = Math.exp(-WET.hold * under * h), up = b.floats > 0 ? 1.9 : 1; b.v.x *= k; b.v.z *= k; b.v.y = b.v.y * Math.exp(-WET.hold * 1.4 * under * h) + 9.81 * under * up * h; if (!(b.floats > 0)) b.v.y -= WET.sinks * WET.hold * under * h; b.w.multiplyScalar(Math.exp(-1.6 * under * h)); }
    }
    b.p.addScaledVector(b.v, h); _q.set(b.w.x * h / 2, b.w.y * h / 2, b.w.z * h / 2, 0).multiply(b.q); b.q.set(b.q.x + _q.x, b.q.y + _q.y, b.q.z + _q.z, b.q.w + _q.w).normalize();
    b.touch = false; let deep = 0;
    if (b.p.y - b.size > b.top) return;
    for (const c of b.pts) {
        _r.copy(c).applyQuaternion(b.q); const X = b.p.x + _r.x, Z = b.p.z + _r.z, pen = b.base + (X - b.gx) * b.sx + (Z - b.gz) * b.sz - (b.p.y + _r.y);
        if (pen <= 0) continue;
        b.touch = true; deep = Math.max(deep, pen);
        _v.crossVectors(b.w, _r).add(b.v); const vn = _v.dot(b.n); if (vn >= 0) continue;
        const j = -(1 + (vn < -1.5 ? PIECES.bounce : 0)) * vn / give(b, _r, b.n);
        _j.copy(b.n).multiplyScalar(j); b.v.addScaledVector(_j, 1 / b.m); turnBy(b, _r, _j);
        // along the ground: it grips
        _v.addScaledVector(b.n, -vn); const s = _v.length(); if (s < 1e-3) continue;
        _v.divideScalar(s); const f = Math.min(PIECES.grip * j, s / give(b, _r, _v)); _j.copy(_v).multiplyScalar(-f); b.v.addScaledVector(_j, 1 / b.m); turnBy(b, _r, _j);
    }
    if (b.touch) { const k = Math.exp(-PIECES.plough * (CRASH.broken ? 1 : 0.3) * h); b.v.multiplyScalar(k); b.w.multiplyScalar(k * k); b.p.addScaledVector(b.n, Math.min(deep * 0.3, 0.12)); }
}
// a sheet of water thrown from `at`, fanned round the way `dir`: drops leaving together at much the same speed keep a
// sheet's shape as they rise and fall. n of them, `out` m/s away, `up` m/s upward, `half` radians to either side; a few
// broad thin patches within it
const _way = new V3();
function sheet(at, dir, n, out, up, half) {
    const a0 = Math.atan2(dir.z, dir.x), F = () => at.y - 0.6;
    for (let i = 0; i < n; i++) {
        const a = a0 + rand(-half, half), k = i % 3 ? rand(0.9, 1.06) : rand(0.45, 0.9);
        throwPuffs(1, at, { kind: DROP, v: _way.set(Math.cos(a) * out * k, up * k * rand(0.85, 1.1), Math.sin(a) * out * k), out: 0.35, up: [0, 0], wide: 0.5, size: [0.035, 0.09], grow: [0.01, 0.07], life: [0.7, 1.25], hold: 0.25, fall: 9.8, color: WHITE, alpha: 0.85, ground: F, wind: 0.1 });
    }
    for (let i = 0; i < n / 14; i++) {
        const a = a0 + rand(-half, half);
        throwPuffs(1, at, { kind: DROP, v: _way.set(Math.cos(a) * out * 0.75, up * 0.7, Math.sin(a) * out * 0.75), out: 0.5, up: [0, 0.5], wide: 0.6, size: [0.22, 0.4], grow: [0.2, 0.5], life: [0.45, 0.8], hold: 0.3, fall: 9.8, color: WHITE, alpha: 0.3, ground: F, wind: 0.1 });
    }
}
// over the nose and onto its back (data/crash.js OVER): a fall about the nose, where it dug in
function flip(b, dt) {
    const F = b.flip; if (F.done) return;
    F.t += dt;
    const k = Math.min(1, F.t / OVER.time);
    // (the nose and the engine going on into the water: a second sheet, and water still coming off for about a second)
    if (b.level !== null && F.t < 1) {
        const at = _a.set(F.piv.x, b.level + 0.1, F.piv.z);
        if (!F.second && F.t > 0.3) { F.second = true; sheet(at, CRASH.dir, Math.round(220 * C.share), 6, 6.5, 2.4); }
        sheet(at, CRASH.dir, due(F, "over", 160 * C.share, dt), rand(3, 6), rand(3, 6), 2.6);
    }
    _q.setFromAxisAngle(F.axis, -F.turn * k ** OVER.ease);
    b.q.copy(_q).multiply(F.q0); b.p.copy(F.rel).applyQuaternion(_q).add(F.piv); b.p.y = Math.max(b.p.y, bedAt(b.p.x, b.p.z) + OVER.lies);
    b.v.set(0, 0, 0); b.w.set(0, 0, 0);
    if (k >= 1) {
        F.done = true; b.rest = 1;
        sheet(_a.set(b.p.x, b.level + 0.1, b.p.z), CRASH.dir, Math.round(200 * C.share), 6, 4.5, 3.14);
        seaRing(b.p.x, b.p.z, 0.8, 2.6, 2, 0.16); noiseBurst(0.9, 0.5, 340);
    }
}
// the ground under a body, as a plane: looked up once a frame
function lookUnder(b, t) {
    // (off a home beach the pieces come to rest on the wading shelf, as the wheels stand on it)
    const x = b.p.x, z = b.p.z, d = Math.max(0.6, b.size * 0.35), h = bedAt(x, z);
    b.sx = clamp((bedAt(x + d, z) - bedAt(x - d, z)) / (2 * d), -1.5, 1.5); b.sz = clamp((bedAt(x, z + d) - bedAt(x, z - d)) / (2 * d), -1.5, 1.5);
    b.gx = x; b.gz = z; b.base = h; b.top = h + 2 + 3 * (Math.abs(b.sx) + Math.abs(b.sz)); b.n.set(-b.sx, 1, -b.sz).normalize();
    const L = level(x, z); b.level = L === 0 ? seaHeight(groundAt, x, z, t) : L;
}

// ---------- what happens ----------
// game.js crash(): from the physics' own step; the rest waits for the frame. pos, q, v, w: the aircraft as it hit
export function startCrash(st, why) { want = { p: st.pos.clone(), q: st.q.clone(), v: st.vel.clone(), w: _v.copy(st.w).applyQuaternion(st.q).clone(), why, gear: st.gear === undefined ? 1 : st.gear }; }
const DIRT = { paved: [0.5, 0.49, 0.47], grass: [0.4, 0.34, 0.25], gravel: [0.5, 0.46, 0.4], dirt: [0.5, 0.41, 0.3], rough: [0.47, 0.4, 0.3] }, WHITE = [1, 1, 1], SOOT = [0.25, 0.235, 0.22];
function begun(t) {
    const S = want; want = null; endCrash(); readyFrame(true);
    C = S; const V = S.v.length(), wall = /^(Flew|Ran) into/.test(S.why), g = groundAt(S.p.x, S.p.z), L = level(S.p.x, S.p.z), E = atHome() ? epicAt(S.p.x, S.p.z) : null, lava = !!(E && E.D.fire && isLava(E, S.p.x - E.X, S.p.z - E.Z));
    CRASH.on = true; CRASH.t = 0; CRASH.water = L !== null && !lava && (!wall || S.p.y < L + 6);   // (a whale is met in the water) CRASH.lava = lava;
    CRASH.dir.set(S.v.x, 0, S.v.z); if (CRASH.dir.lengthSq() < 1) CRASH.dir.set(0, 0, -1).applyQuaternion(S.q).setY(0); CRASH.dir.normalize();
    const over = (a, [x, y]) => clamp((a - x) / (y - x), 0, 1), sink = Math.max(0, -S.v.y);
    const hard = CRASH.hard = Math.max(over(V, HARD.speed) * (wall ? 1 : 0.45 + 0.55 * over(sink + (/Nosed|Flipped|Capsized/.test(S.why) ? 8 : 0), [1, 9])), over(sink, HARD.sink), lava ? 0.5 : 0), all = CRASH.broken = hard > HARD.breaks;
    const T = tierOf(PUFFS, "crash"), N = n => Math.round(n * T.share), W2 = CRASH.water, surf = g >= 0 ? surfaceAt(S.p.x, S.p.z) : null, kind = surf ? Object.keys(DIRT).find(k => surf.name.includes(k)) || (/rock|stone/.test(surf.name) ? "gravel" : "rough") : "rough", dirt = DIRT[kind];
    C.dirt = dirt; C.paved = kind === "paved"; if (C.paved) uMark.earth.value.set(0.13, 0.125, 0.12); else uMark.earth.value.set(0.27, 0.21, 0.15); C.share = T.share;
    // what is left of its speed; off a wall it falls back
    const keep = S.v.clone().multiplyScalar(W2 ? 0.5 : all ? PIECES.keep : PIECES.skids); if (wall) { keep.x *= -0.18; keep.z *= -0.18; keep.y *= 0.3; } else keep.y *= 0.4;
    B = [];
    const gear = S.gear > 0.5 ? [GEAR, GEAR + 1, GEAR + 2] : [], props = [0, 1, 2, 3].map(i => PROP + i);
    const main = body(all ? [MID] : [MID, NOSE, TAIL, WINGL, WINGR], keep);
    if (all) for (const k of [NOSE, TAIL, WINGL, WINGR]) body([k], keep);
    if (!(W2 && !all)) for (const k of [...gear, ...props]) body([k], keep);
    else if (main) { for (const k of [...gear, ...props]) if (W.parts[k].n > 20) main.ks.push(k); }
    const loose = V * PIECES.scatter;
    for (const b of B) {
        const small = b.m < 1, k = b === main ? 0.25 : small ? 1.2 : 1; if (b === main && !all) { b.w.multiplyScalar(0.5); }
        b.v.x += rand(-1, 1) * loose * k; b.v.z += rand(-1, 1) * loose * k; b.v.y += rand(0, 0.35) * loose * k * (all || small ? 1 : 0.2) + (small ? 2 : 0);
        // (a wing goes out to its own side)
        if (b.ks[0] === WINGL || b.ks[0] === WINGR) { _v.set(b.ks[0] === WINGL ? -1 : 1, 0.25, 0).applyQuaternion(S.q).multiplyScalar(2 + 0.09 * V); b.v.add(_v); }
        const spin = (all ? 0.5 + 2.6 * hard : 0.12) * (b === main ? 0.45 : small ? 3 : 1); b.w.add(_v.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).multiplyScalar(spin)); b.w.clampLength(0, small ? 25 : 9);
        b.floats = W2 && (b.ks[0] === WINGL || b.ks[0] === WINGR || !all) ? WET.floats * rand(0.8, 1.3) : W2 && b === main ? 3.5 : 0;
        b.burn = all && !W2 ? b === main ? 1 : b.ks[0] === WINGL || b.ks[0] === WINGR ? (Math.random() < 0.7 ? 0.55 : 0) : b.ks[0] === NOSE ? 0.4 : 0 : 0; if (lava && b.m > 1) b.burn = Math.max(b.burn, 0.6);
        b.smoke = !all && !W2 && b === main ? 0.35 : b.burn; b.at = b === main && !all ? W.parts[NOSE].sum.clone().divideScalar(Math.max(1, W.parts[NOSE].n)).sub(b.c) : new V3();
    }
    // (nosed over in shallow water, and still in one piece: it goes on over onto its back)
    if (main && !all && W2 && S.why === "Nosed over" && L - bedAt(S.p.x, S.p.z) < WATER.dig) {
        const axis = new V3(1, 0, 0).applyQuaternion(S.q).setY(0).normalize(), f = new V3(0, 0, -1).applyQuaternion(S.q), piv = new V3(...OVER.nose).applyQuaternion(S.q).add(S.p);
        main.flip = { t: 0, axis, q0: main.q.clone(), rel: main.p.clone().sub(piv), piv, turn: Math.PI - clamp(-Math.asin(f.y), 0, 1.4), done: false };
    }
    C.main = main || B[0]; C.dent = false; W.group.position.set(Math.round(S.p.x), Math.round(S.p.y), Math.round(S.p.z)); W.group.visible = true; W.wait = 0; for (const m of W.meshes) delete m.onReady; place();
    // what flies up as it hits
    const at = _p.set(S.p.x, W2 ? L : wall ? S.p.y : Math.max(g, -20) + 0.3, S.p.z).clone(), ahead = _v.copy(CRASH.dir).multiplyScalar(wall ? -0.12 * V : 0.32 * V).clone(), F = (x, z) => W2 ? L - 0.4 : groundAt(x, z), big = 0.4 + 0.6 * hard;
    if (W2 && S.why === "Nosed over") {
        // (gone over in the shallows: water thrown in sheets and drops that fall back, no cloud of it)
        sheet(at, CRASH.dir, N(420), 7 + 4 * hard, 5 + 3 * hard, 1.5);
        if (L === 0) seaRing(S.p.x, S.p.z, 0.8, 2.4, 1.5, 0.16);
        noiseBurst(1.5, 0.35 + 0.35 * hard, 520); noiseBurst(0.5, 0.3 + 0.4 * hard, 150);
    } else if (W2) {
        throwPuffs(N(70 + 110 * hard), at, { kind: STREAK, v: ahead, out: 4 + 9 * hard, up: [4, 10 + 13 * hard], wide: 2.2, size: [0.03, 0.11], grow: [0.02, 0.14], life: [1.2, 2.6], hold: 0.35, fall: 9.8, color: WHITE, alpha: 0.62, ground: F, wind: 0.2 });
        throwPuffs(N(20 + 34 * hard), at, { v: ahead, out: 3 + 5 * hard, up: [3, 7 + 11 * hard], wide: 2.6, size: [0.9, 1.8], grow: [2.6, 5.2], life: [1.1, 2.6], hold: 0.7, fall: 7.5, color: WHITE, alpha: 0.5, ground: F, wind: 0.5 });
        throwPuffs(N(16), at, { v: ahead.clone().multiplyScalar(0.4), out: 8 + 5 * hard, up: [0.5, 2], wide: 3, size: [0.8, 1.4], grow: [2.4, 4.4], life: [1.8, 3.4], hold: 1.6, fall: 1, color: WHITE, alpha: 0.28, ground: F, wind: 0.6 });
        if (L === 0) { seaRing(S.p.x, S.p.z, 1.2, 3.2, 2, 0.11); seaRing(S.p.x, S.p.z, 0.8, 1.6, 1, 0.14); }
        noiseBurst(1.5, 0.35 + 0.35 * hard, 520); noiseBurst(0.5, 0.3 + 0.4 * hard, 150);
    } else {
        const high = wall && S.p.y - g > 4;   // (a tree's crown, a tower: no earth up there)
        throwPuffs(high ? 0 : N(10 + 30 * hard), at, { v: ahead, out: 3 + 6 * hard, up: [1, 3 + 8 * hard], wide: 1.6, size: [0.5, 1.2], grow: [1.8, 3.4 + 2 * hard], life: [1.6, 3.8], hold: 1.3, fall: 0.9, color: dirt, tint: 0.14, alpha: 0.6, ground: F });
        throwPuffs(high ? 0 : N(12 + 52 * hard), at, { kind: STREAK, v: ahead, out: 4 + 8 * hard, up: [3, 6 + 12 * hard], wide: 1.2, size: [0.04, 0.13], grow: [0, 0.02], life: [2, 5], hold: 0.15, fall: 9.8, color: dirt.map(v => v * 0.55), tint: 0.3, alpha: 1, ground: F, wind: 0 });
        if (all) throwPuffs(N(12 + 18 * hard), at, { kind: FLAKE, v: ahead.clone().multiplyScalar(1.3), out: 6 + 9 * hard, up: [3, 7 + 8 * hard], wide: 1.5, size: [0.03, 0.15], grow: [0, 0.01], life: [12, 26], hold: 0.55, fall: 9.8, color: new THREE.Color(AC[save.plane] ? AC[save.plane].paint : "#b5261d").lerp(new THREE.Color(0.62, 0.62, 0.6), 0.6).toArray(), tint: 0.25, alpha: 1, ground: F, wind: 0.2 });
        if (C.paved || /rock|stone/.test(surf ? surf.name : "") || wall) sparks(at, ahead, N(14 + 24 * hard), F);
        if (!high) layMark(S.p.x + CRASH.dir.x * (wall ? 0 : 3 + 7 * hard), S.p.z + CRASH.dir.z * (wall ? 0 : 3 + 7 * hard), CRASH.dir, wall ? 5 : 5 + 13 * hard, 2.2 + 4.5 * hard);
        noiseBurst(0.45, 0.45 + 0.3 * big, 1500); noiseBurst(1.1, 0.5 + 0.4 * big, 240); if (all) noiseBurst(2.2, 0.9 * big, 85);
    }
}
const sparks = (at, v, n, F) => throwPuffs(n, at, { kind: STREAK, v, out: 6, up: [1, 7], wide: 0.6, size: [0.018, 0.04], grow: [0, 0], life: [0.4, 1.1], hold: 0.4, fall: 9.8, heat: 1, cool: 1, color: [0.1, 0.05, 0.02], alpha: 1, ground: F, wind: 0 });
// the pieces drawn where they are
function place() {
    const g = W.group.position;
    for (const b of W.bones) { b.matrixAutoUpdate = false; b.matrix.makeScale(0, 0, 0); }
    for (const b of B) { _p.copy(b.c).negate().applyQuaternion(b.q).add(b.p).sub(g); _m.compose(_p, b.q, _a.set(1, 1, 1)); for (const k of b.ks) W.bones[k].matrix.copy(_m); }
    for (const b of W.bones) b.matrixWorldNeedsUpdate = true;
}
// n things a second, whatever the frame rate
const due = (o, k, n, dt) => { o[k + "_"] = (o[k + "_"] || 0) + n * dt; const c = Math.floor(o[k + "_"]); o[k + "_"] -= c; return Math.min(c, 6); };
const flat = (x, z) => groundAt(x, z);
// each frame while it lies there: seen is false while a replay plays (all of it waits); t the sea's time
export function crashFrame(dt, seen, t) {
    if (want) begun(t);
    if (!CRASH.on) { puffsFrame(dt, windV); return; }
    W.group.visible = seen; if (mark.userData.laid) mark.visible = seen;
    if (!seen) { hidePuffs(); light(0); return; }
    CRASH.t += dt; const T = CRASH.t, share = C.share;
    for (const b of B) {
        if (b.flip) { if (b.level === null) lookUnder(b, t); flip(b, dt); continue; }
        if (b.rest > 0.6 && b.level === null) continue;
        lookUnder(b, t); const n = Math.max(1, Math.ceil(dt * 120)), h = dt / n, was = b.under;
        for (let i = 0; i < n; i++) move(b, h);
        if (b.floats > 0) b.floats -= dt;
        const s = b.v.length();
        b.rest = b.touch && s < PIECES.still && b.w.length() < 0.5 ? b.rest + dt : 0;
        // sliding: it throws up dust, and sparks from a runway
        if (b.touch && s > 3 && b.level === null) {
            const c = _p.set(b.p.x, b.base + 0.15, b.p.z), k = Math.min(1, s / 22) * (b.m > 1 ? 1 : 0.35);
            throwPuffs(due(b, "dust", 34 * k * share, dt), c, { v: _j.copy(b.v).multiplyScalar(0.35), out: 1.6, up: [0.4, 2.4], wide: Math.min(1.6, b.size * 0.4), size: [0.35, 0.8], grow: [1.4, 2.8], life: [1.2, 2.8], hold: 1.6, fall: 0.5, color: C.dirt, tint: 0.14, alpha: 0.5 * Math.min(1, s / 12), ground: flat });
            throwPuffs(due(b, "clod", 26 * k * share, dt), c, { kind: STREAK, v: _j, out: 2.5, up: [1.5, 5.5], wide: 0.7, size: [0.03, 0.09], life: [1.2, 3], grow: [0, 0], hold: 0.2, fall: 9.8, color: C.dirt.map(v => v * 0.55), tint: 0.3, alpha: 1, ground: flat, wind: 0 });
            if (C.paved) sparks(c, _j.copy(b.v).multiplyScalar(0.7), due(b, "spark", 60 * k * share, dt), flat);
        }
        // into the water and in it: a splash as it goes in, then froth
        if (b.level !== null && !CRASH.lava && !(B.length && C.why === "Nosed over")) {
            b.under = b.p.y < b.level + 0.4; const c = _p.set(b.p.x, b.level + 0.1, b.p.z), lv = b.level, F = () => lv - 0.4;
            if (b.under && !was && (T > 0.15 || !CRASH.water)) { const k = clamp(s / 14, 0.2, 1) * Math.min(1, b.size / 2); throwPuffs(Math.round(34 * k * share), c, { kind: STREAK, out: 3, up: [3, 9 * k + 2], wide: b.size * 0.4, size: [0.025, 0.08], grow: [0.02, 0.1], life: [0.9, 1.8], hold: 0.4, fall: 9.8, color: WHITE, alpha: 0.6, ground: F, wind: 0.2 }); if (lv < 3 && b.m > 1) seaRing(b.p.x, b.p.z, 0.6 * k, 2, 0.5, 0.3); }
            if (b.under && b.p.y > lv - 2.5 && T < 14) throwPuffs(due(b, "froth", (s > 2 ? 12 : 2.5) * share * Math.min(1, b.m), dt), c, { out: 0.7, up: [0.1, 0.8], wide: b.size * 0.45, size: [0.3, 0.6], grow: [0.7, 1.5], life: [1, 2.4], hold: 1.5, fall: 0.4, color: WHITE, alpha: 0.3, ground: F, wind: 0.4 });
        }
    }
    if (CRASH.lava) for (const b of B) if (b.level !== null) b.floats = 0;
    place();
    // the fuel: a ball of fire that rolls up and turns to smoke, then a wreck that burns with a column of smoke
    const m = C.main, out = 1 - smooth(TIMES.burns * 0.6, TIMES.burns, T), a = _p; let fire = 0;
    if (CRASH.broken && !CRASH.water) {
        const s = CRASH.hard;
        if (T < TIMES.ball) {
            a.copy(m.p); a.y = Math.max(a.y, m.base + 0.8);
            throwPuffs(due(C, "ball", (50 + 75 * s) * share / TIMES.ball * 0.8, dt), a, { v: _j.copy(m.v).multiplyScalar(0.55), out: 4 + 6 * s, up: [2, 6 + 6 * s], wide: 1.4 + 1.4 * s, size: [0.8, 1.6], grow: [2.4, 3.6 + 2.6 * s], life: [2.4, 4.6], hold: 1.5, fall: -2.6, heat: 1, cool: 1.15 + 0.5 * s, color: SOOT, tint: 0.2, alpha: 0.92, ground: flat, wind: 0.8 });
        }
        fire = Math.max(1.5 * smooth(1.6, 0.1, T), 0.75) * out;
    }
    for (const b of B) {
        if (CRASH.water && !CRASH.lava) break;
        if (b.level !== null && !CRASH.lava && b.p.y < b.level) continue;
        a.copy(b.at).applyQuaternion(b.q).add(b.p); a.y = Math.max(a.y, b.base + 0.25);
        const k = b.burn * out;
        if (k > 0.05 && T > 0.12) throwPuffs(due(b, "flame", 30 * k * share, dt), a, { v: _j.copy(b.v).multiplyScalar(0.7), out: 0.6, up: [1.6, 4.2], wide: 0.5 + 1.1 * k, size: [0.35, 0.8], grow: [0.5, 1.1], life: [0.5, 1.15], hold: 0.8, fall: -3, heat: 1, cool: 1.05, color: SOOT, alpha: 0.85, ground: flat, wind: 0.7 });
        const c = b.smoke * (b.burn ? out : smooth(14, 5, T));
        if (c > 0.05) { a.y += b.burn ? 1.5 : 0.3; const h = b.burn ? 1 : 0; throwPuffs(due(b, "smoke", (5 + 6 * c) * (0.5 + 0.5 * share), dt), a, { v: _j.copy(b.v).multiplyScalar(0.3), out: 0.7, up: [1.6 + h, 3 + 1.6 * h], wide: 0.4 + c, size: [0.35 + 0.5 * h, 0.7 + 0.7 * h], grow: [1.6 + 2.6 * h, 2.6 + 4 * h], life: [2.6 + 3.4 * h, 4 + 5 * h], hold: 0.35, fall: -0.5, heat: b.burn ? 0.35 : 0, cool: 0.5, color: b.burn ? SOOT : [0.55, 0.54, 0.53], tint: 0.2, alpha: b.burn ? 0.5 : 0.3, ground: flat }); }
    }
    CRASH.fire = fire;
    uMark.k.value = Math.min(1, T * 2.5) * (C.paved && !CRASH.broken ? 0.45 : 1); uMark.burnt.value = CRASH.broken ? smooth(0.1, 6, T) : 0; uMark.glow.value = fire * 0.35 * (0.8 + 0.2 * Math.sin(T * 5.3) * Math.sin(T * 8.1));
    light(fire * (0.82 + 0.18 * Math.sin(T * 13.7) * Math.sin(T * 7.9 + 1)) * smooth(0, 0.08, T));
    // where to look: the largest piece, and a little of the others
    _r.copy(m.p); if (m.level !== null) _r.y = Math.max(_r.y, m.level); if (T <= dt * 1.5) CRASH.focus.copy(_r); else CRASH.focus.lerp(_r, 1 - Math.exp(-dt * 7));
    puffsFrame(dt, windV);
}
// The fire lights what is round it with the aircraft's own landing light, which the wreck has no use for: one more light in the scene, or one less, and
// every material would have to be made anew
function light(k) {
    LAMP.lent = true; const L = landLight, m = C.main;
    L.intensity = k * (0.55 + 0.7 * clamp(LAMP.level / (3 * LIGHT_UNIT), 0, 1)) * LIGHT_UNIT; if (k <= 0) return;
    L.color.setRGB(1, 0.36, 0.09); L.angle = 1.25; L.penumbra = 1; L.distance = 48;
    L.position.set(m.p.x, Math.max(m.p.y, m.base) + 9, m.p.z); L.target.position.set(m.p.x, L.position.y - 10, m.p.z);
}
// the wreck is cleared away: a new flight
export function endCrash() {
    want = null; if (!CRASH.on) return;
    CRASH.on = false; CRASH.fire = 0; B = []; if (W) W.group.visible = false; if (mark) { mark.visible = false; mark.userData.laid = false; }
    dropPuffs(); LAMP.back();
}
// a new flat frame (main.js reanchor)
export function shiftCrash(mp, turn) {
    if (want) { mp(want.p); for (const v of [want.v, want.w]) v.applyQuaternion(turn); want.q.premultiply(turn); }
    if (!CRASH.on) return;
    for (const b of B) { mp(b.p); b.q.premultiply(turn); b.v.applyQuaternion(turn); b.w.applyQuaternion(turn); }
    mp(CRASH.focus); CRASH.dir.applyQuaternion(turn); mp(W.group.position); shiftPuffs(mp, turn); if (mark.userData.laid) { mark.visible = false; mark.userData.laid = false; }
}
// for the tests: what is ready, and where the pieces are
export const crashInfo = () => ({ ...CRASH, focus: CRASH.focus.toArray(), ready: !!(W && !W.todo && !W.group.visible) || CRASH.on, meshes: W ? W.meshes.length : 0, triangles: W ? W.meshes.reduce((n, m) => n + m.geometry.index.count / 3, 0) : 0, puffs: puffsInfo(), marked: !!(mark && mark.userData.laid),
    pieces: B.map(b => ({ ks: b.ks.slice(), p: b.p.toArray(), v: b.v.length(), over: b.p.y - groundAt(b.p.x, b.p.z), size: b.size, burn: b.burn })) });
