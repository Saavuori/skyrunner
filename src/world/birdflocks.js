// ---------- the flying flocks of an island: two draws for all of them ----------
// Every bird of the flocks that fly as one body and of those that meet the aircraft (src/data/birds.js, move "form" and
// "meet"), over all kinds, is in one of two meshes: the few faces for far off, the full shape for near. The meshes are made
// once, a few birds a frame, and never written again: what changes is one number a flock (hidden, far or near) and, for a
// meeting, where it is. Which of the two a flock is drawn from is settled ten times a second.
import * as THREE from "three";
import { atan, attribute, cameraPosition, cameraViewMatrix, cos, float, fract, int, length, normalize, positionLocal, sin, smoothstep, varying, vec3, vec4 } from "three/tsl";
import { uniform, uniformArray } from "../render/uniforms.js";
import { BIRDS, KINDS } from "../data/birds.js";
import { clearAt, placeLife } from "./lifeplace.js";
import { made3 } from "./islemodels.js";
import { lightAt, tallHaze } from "./epicland.js";
import { call, live } from "../life/voices.js";
import { st } from "../flight/physics.js";
import { plugMeeting } from "../life/encounters.js";
import { woodsAt } from "./epic.js";
import { clock } from "./daytime.js";

const FLOCKS = 96, MEETS_MOST = 8, MEET = 100, FAR = 900, BUDGET = 1.2;   // m, and ms of building a frame
const uT = uniform(0), uPlane = uniform(new THREE.Vector3(0, -1e5, 0));

// ---------- up from the crowns ----------
// The director of meetings gives the birds a turn over woods: a flock bursts from the trees ahead and to one side and
// climbs across the way. Its line is the world's, not the aircraft's.
const LIVE = new Set(), SPOTS = [110, 140, 90, 170, 200];
// (each firing, for whoever looks on: { t, key, model, n, x, y, z, far })
export const fired = [];
plugMeeting({ id: "birds", start(P, key) {
    for (const F of LIVE) {
        if (F.V.isle.key !== key || !F.meshes || F.V.dead) continue;
        const v = Math.sqrt(P.vx * P.vx + P.vz * P.vz); if (v < 15) continue;
        // (woods at any of twenty places ahead and to the sides, near enough for the birds to be told: asking one place
        // alone, two calls in five over Lanternwell and The Blank found a gap in the trees and were lost)
        const fx = P.vx / v, fz = P.vz / v, C = F.V.isle.C, first = Math.random() < 0.5 ? 1 : -1;
        let x = 0, z = 0, g = 0, side = 0;
        for (let k = 0; k < 20 && !side; k++) {
            const d = SPOTS[k % 5], out = first * (k % 10 < 5 ? 1 : -1) * (k < 10 ? 35 : 70), px = P.x + fx * d - fz * out, pz = P.z + fz * d + fx * out, h = C.ground(px, pz);
            if (woodsAt(C, px, pz, h, 1) > 0.45) { x = px; z = pz; g = h; side = Math.sign(out); }
        }
        if (!side || P.y - g > 260) return false;
        const free = F.meets.filter(m => m.L.how === "crowns" && !(m.s >= 0)); if (!free.length) return false;
        // (macaws and hornbills by turns: the bright ones are the ones seen against the leaves)
        const m = free.find(q => q.L.model !== F.lastCrown) || free[0]; F.lastCrown = m.L.model;
        // (away along the aircraft's way, edging across its path: fast enough to stay in the picture a few seconds)
        const along = 26, across = 8 * side;
        const ux = fx * along + fz * across, uz = fz * along - fx * across;
        m.s = 0; m.from = { x: x + F.V.isle.X, y: g + 30, z: z + F.V.isle.Z, ux, uz, top: Math.max(g + 36, P.y - 3) };
        fired.push({ t: performance.now(), key, model: m.L.model, n: m.L.n, x: m.from.x, y: m.from.y, z: m.from.z, far: Math.hypot(x - P.x, z - P.z) }); if (fired.length > 40) fired.shift();
        return true;
    }
    return false;
} });

// ---------- a meeting ----------
// Once a flight, so long after take-off: the flock is laid on the way the aircraft is going then, and keeps to that line.
// Each how: where it is after `s` seconds, [ahead, to the right, up] of where the aircraft would then be.
const ramp = x => { x = x < 0 ? 0 : x > 1 ? 1 : x; return x * x * (3 - 2 * x); };
export const MEETS = {
    rise: { lasts: 9, at: (s, side, low, o) => { o[0] = 104 - 9 * s; o[1] = side * 22; o[2] = low * (1 - ramp(s / 5)) + 3 * ramp(s / 5); } },
    cross: { lasts: 10, at: (s, side, low, o) => { o[0] = 44 - 0.6 * s; o[1] = side * (20 * s - 100); o[2] = 0.4 * s - 3; } },
    under: { lasts: 10, at: (s, side, low, o) => { o[0] = 46 - s; o[1] = side * (8 * s - 40); o[2] = Math.max(low + 2, -11); } },
    skim: { lasts: 12, at: (s, side, low, o) => { o[0] = Math.max(70, -low * 2.2) + 40 - 6 * s; o[1] = side * 24; o[2] = low + 2 + Math.sin(s * 0.8) * 0.5; } },
    over: { lasts: 11, at: (s, side, low, o) => { o[0] = 12 * s - 60; o[1] = side * 24; o[2] = 2 + Math.sin(s * 0.7) * 2; } },
    beside: { lasts: 13, at: (s, side, low, o) => { o[0] = Math.min(34, 13 * s - 70); o[1] = side * 24; o[2] = 1 + Math.sin(s * 0.8) * 2; } },
};
const meetAt = (M, s, side, low, o) => { M.at(Math.min(s, M.lasts), side, low, o); const on = Math.max(0, s - M.lasts); o[0] += on * 6; o[1] += side * on * 22; o[2] += on * 7; return o; };

// the island's flocks: what each bird is, laid by world/lifeplace.js
export function makeFlocks(V) {
    const list = BIRDS[V.isle.key]; if (!list || !list.some(L => L.move === "form" || L.move === "meet")) return null;
    const flocks = [], meets = [], birds = [];
    list.forEach((L, i) => {
        if (L.move !== "form" && L.move !== "meet") return;
        const rows = placeLife(V.isle, L, V.isle.D.seed + 900 + i), span = KINDS[L.model].span;
        if (L.move === "meet") {
            if (meets.length >= MEETS_MOST) return;
            const id = MEET + meets.length; meets.push({ L, flown: 0, s: -1, done: -1, base: { x: 0, y: 0, z: 0, px: 0, pz: 0, fx: 0, fz: 1 }, low: 0, floor: -1e9, asked: 0 });
            for (const q of rows) birds.push({ q, model: L.model, span, id });
            return;
        }
        // (the rows of a flock follow one another and share their ring)
        let last = null;
        for (const q of rows) {
            if (!last || last.ring !== q[4] || last.ph !== q[5]) {
                if (flocks.length >= FLOCKS) break;
                last = { ring: q[4], ph: q[5], x: q[0], z: q[2], span, model: L.model, hours: L.hours, id: flocks.length }; flocks.push(last);
            }
            birds.push({ q, model: L.model, span, id: last.id });
        }
    });
    // (a skua is after somebody: it goes where a flock of others goes, a little behind, weaving)
    const prey = flocks.filter(f => f.model === "puffin" || f.model === "tern");
    let n = 0;
    for (const s of flocks) {
        if (s.model !== "skua" || !prey.length) continue;
        const p = prey[n++ % prey.length], lead = birds.find(b => b.id === p.id).q;
        for (const b of birds) if (b.id === s.id) { b.q = b.q.slice(); b.q[0] = lead[0]; b.q[1] = lead[1] + 3; b.q[2] = lead[2]; b.q[3] += 24; b.q[4] = lead[4]; b.q[5] = lead[5]; b.q[6] = lead[6]; }
        s.x = p.x; s.z = p.z; s.ring = p.ring;
    }
    const flag = new Array(FLOCKS).fill(0), mid = Array.from({ length: MEETS_MOST }, () => new THREE.Vector4()), shown = new Array(MEETS_MOST).fill(0);
    const F = { V, flocks, meets, birds, flag, mid, shown, uFlag: uniformArray(flag, "float"), uMid: uniformArray(mid), uShow: uniformArray(shown, "float"), uFlight: uniform(0), building: null, meshes: null, tick: 0, flight: 0, stood: false, eye: new Float64Array(3), ahead: [0, 0, 0], after: [0, 0, 0] };
    LIVE.add(F);
    return F;
}

// ---------- the two meshes ----------
// One corner of one bird: its shape's, and with it all that bird is. Eight buffers, which is as many as WebGPU draws from.
function* build(F, near) {
    const B = F.birds, shapes = B.map(b => (near ? made3("near:" + b.model) || made3(b.model) : made3(b.model) || made3("near:" + b.model)));
    yield;
    let verts = 0, tris = 0;
    for (const g of shapes) { verts += g.attributes.position.count; tris += g.index.count; }
    const pos = new Float32Array(verts * 3), nrm = new Float32Array(verts * 3), col = new Float32Array(verts * 4), part = new Float32Array(verts * 4), aI = new Float32Array(verts * 4), aJ = new Float32Array(verts * 4), aK = new Float32Array(verts * 4), aB = new Float32Array(verts * 4), idx = new Uint32Array(tris);
    yield;
    let v = 0, t = 0;
    for (let k = 0; k < B.length; k++) {
        const { q, model, span, id } = B[k], g = shapes[k], A = g.attributes, n = A.position.count, K = KINDS[model], tip = A.aTip && A.aTip.array, C = A.aCol.array, P = A.aPart.array;
        pos.set(A.position.array, v * 3); nrm.set(A.normal.array, v * 3);
        for (let i = 0, j = g.index.count; i < j; i++) idx[t + i] = g.index.array[i] + v;
        const wave = model === "pelican" ? 0.25 : model === "skua" ? -3.5 : model === "nightjar" ? -7 : 0.8, share = K.glide ? K.glide[0] / K.glide[1] : 0;
        for (let i = 0; i < n; i++) {
            const o = (v + i) * 4;
            col[o] = C[i * 3]; col[o + 1] = C[i * 3 + 1]; col[o + 2] = C[i * 3 + 2]; col[o + 3] = wave;
            // (hinge x, the wrist's x where the corner is beyond it, hinge z, which wing)
            part[o] = P[i * 4]; part[o + 1] = tip ? tip[i] : 0; part[o + 2] = P[i * 4 + 2]; part[o + 3] = P[i * 4 + 3];
            aI[o] = q[0]; aI[o + 1] = q[1]; aI[o + 2] = q[2]; aI[o + 3] = q[3];
            aJ[o] = q[4]; aJ[o + 1] = q[5]; aJ[o + 2] = q[6]; aJ[o + 3] = q[7] / 1.4;
            aK[o] = q[8]; aK[o + 1] = q[9]; aK[o + 2] = q[10]; aK[o + 3] = id;
            aB[o] = K.hz; aB[o + 1] = K.amp; aB[o + 2] = span; aB[o + 3] = share;
        }
        v += n; t += g.index.count;
        if (k % 8 === 7) yield;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.BufferAttribute(nrm, 3));
    for (const [name, a] of [["aCol", col], ["aPart", part], ["aI", aI], ["aJ", aJ], ["aK", aK], ["aB", aB]]) g.setAttribute(name, new THREE.BufferAttribute(a, 4));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    const me = new THREE.Mesh(g, material(F, near)); me.frustumCulled = false; me.visible = false; me.name = near ? "birds near" : "birds far";
    return me;
}

function material(F, near) {
    const V = F.V, t = uT, P = attribute("aPart", "vec4"), I = attribute("aI", "vec4"), Jn = attribute("aJ", "vec4"), Kk = attribute("aK", "vec4"), B = attribute("aB", "vec4"), C = attribute("aCol", "vec4"), n0 = attribute("normal", "vec3");
    const is = v => float(1).sub(P.w.sub(v).abs().min(1)), wing = is(1).sub(is(2));
    const turnZ = (v, a) => vec3(v.x.mul(cos(a)).sub(v.y.mul(sin(a))), v.x.mul(sin(a)).add(v.y.mul(cos(a))), v.z);
    const meet = Kk.w.greaterThanEqual(MEET - 0.5), which = int(Kk.w.sub(MEET).max(0).add(0.5)), hz = B.x, amp = B.y, span = B.z, share = B.w;
    // (a flock beats nearly as one; a few beats and then the wings held: the pelican's and the stork's way)
    const beating = sin(t.mul(hz).mul(6.2832).add(Kk.z)).mul(amp).add(0.12), gate = fract(t.mul(hz).mul(0.11).add(Kk.z.mul(0.02))).lessThan(share);
    const flap = share.greaterThan(0.001).select(gate.select(beating, float(0.1)), beating).mul(wing);
    let p = positionLocal, n = n0;
    const hinge = vec3(P.x, near ? 0.03 : 0, P.z);
    if (near) {
        // (the hand follows the arm a moment late, and is held a little arched in a glide)
        const hand = P.y.abs().sign(), bend = sin(t.mul(hz).mul(6.2832).add(Kk.z).sub(1.1)).mul(amp).mul(0.75).sub(0.08).mul(wing).mul(hand), W = vec3(P.y, 0.03, 0);
        p = W.add(turnZ(p.sub(W), bend)).mul(hand).add(p.mul(float(1).sub(hand))); n = turnZ(n, bend);
    }
    p = hinge.add(turnZ(p.sub(hinge), flap)); n = turnZ(n, flap);
    // where it is: round the flock's ring in its place; or, meeting, in its place behind and beside the first
    const zig = C.w.negate().max(0), a = Jn.y.add(F.uFlight).add(t.mul(Jn.z).div(Jn.x)).sub(I.w.div(Jn.x)), r = Jn.x.add(Kk.x).add(sin(t.mul(2.3).sub(I.w.mul(0.12)).add(Jn.y)).mul(zig)), wave = sin(t.mul(1.1).add(Jn.y).sub(I.w.mul(0.09))).mul(C.w.max(0.8));
    const circling = I.xyz.add(vec3(cos(a).mul(r), Kk.y.add(wave), sin(a).mul(r)));
    const M = F.uMid.element(which), fx = sin(M.w), fz = cos(M.w);
    const meeting = M.xyz.add(vec3(fz.negate().mul(Kk.x).sub(fx.mul(I.w)), Kk.y.add(sin(t.mul(1.3).sub(I.w.mul(0.2))).mul(0.4)), fx.mul(Kk.x).sub(fz.mul(I.w))));
    let at = meet.select(meeting, circling);
    const hd = meet.select(M.w, a.negate()), bank = meet.select(float(0), float(-0.2));
    // (no bird lets the aircraft fly into it)
    const d = at.sub(uPlane), gap = length(d).max(0.1); at = at.add(d.div(gap).mul(meet.select(float(20), float(34)).sub(gap).max(0)));
    // little larger than life near by, growing with distance only as far as it needs to be told
    const grown = length(cameraPosition.sub(at)).div(span.mul(90)).clamp(meet.select(float(1.6), float(1.4)), 3.2).mul(Jn.w);
    // (which flocks this mesh draws: a whole flock at a time)
    const state = F.uFlag.element(int(Kk.w.min(FLOCKS - 1).add(0.5))), mine = meet.select(near ? F.uShow.element(which) : float(0), float(1).sub(state.sub(near ? 2 : 1).abs().min(1)));
    const c = cos(hd), s = sin(hd), turn = v => vec3(v.x.mul(c).add(v.z.mul(s)), v.y, v.z.mul(c).sub(v.x.mul(s)));
    const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.85, metalness: 0, side: THREE.DoubleSide });
    m.positionNode = at.add(turn(turnZ(p.mul(grown), bank)).mul(mine));
    m.colorNode = vec4(C.xyz.mul(V.U ? varying(lightAt(V.U, at.xz)) : float(1)), 1);
    // (their colours hold in shade: from the air the red must be red)
    // (and the white kinds, seen against salt and surf, have the sky's and the ground's light on their shaded side: pale blue
    // grey there, never a dark bird)
    const pale = smoothstep(0.4, 0.7, C.x.add(C.y).add(C.z).div(3));
    m.emissiveNode = C.xyz.mul(vec3(0.16).add(vec3(0.2, 0.27, 0.38).mul(pale)));
    m.normalNode = varying(normalize(cameraViewMatrix.mul(vec4(turn(turnZ(n, bank)), 0)).xyz));
    m.hazeNode = tallHaze;
    return m;
}

// ---------- every frame ----------
export function flocksFrame(F, cam, dt, group) {
    uT.value = (uT.value + dt) % 7200; uPlane.value.copy(st.pos);
    if (!F.meshes) {
        // (made a few birds a frame)
        const B = F.building || (F.building = { at: 0, work: [build(F, false), build(F, true)], made: [] }), from = performance.now();
        while (B.at < 2 && performance.now() - from < BUDGET) { const step = B.work[B.at].next(); if (step.done) { B.made.push(step.value); B.at++; } }
        if (B.at < 2) return;
        F.meshes = B.made; F.building = null; for (const m of F.meshes) group.add(m);
    }
    const [far, near] = F.meshes, I = F.V.isle;
    // (every take-off finds them a little otherwise: birds are no part of the shared world)
    if (st.parked && !F.stood) { F.flight = (F.flight + 1) % 1000; F.uFlight.value = F.flight * 2.4; }
    F.stood = st.parked;
    if ((F.tick += dt) >= 0.1) {
        let anyFar = false, anyNear = false;
        for (let i = 0; i < F.flocks.length; i++) {
            const g = F.flocks[i], dx = cam.x - g.x, dz = cam.z - g.z, d = Math.sqrt(dx * dx + dz * dz) - g.ring;
            const H = g.hours, v = H && (clock < H[0] || clock > H[1]) ? 0 : d < g.span * 37 + 40 ? 2 : d < FAR ? 1 : 0;
            F.flag[i] = v; if (v === 1) anyFar = true; else if (v === 2) anyNear = true;
            const K = KINDS[g.model];
            if (K.call && d < 260 && live() && Math.random() < F.tick * (g.model === "swift" ? 0.6 : 0.06)) call(K.call[0], K.call[1], K.call[2], g.x - cam.x, 20 - Math.min(60, cam.y), g.z - cam.z, 320, 0.16);
        }
        F.tick = 0; F.anyFar = anyFar; F.anyNear = anyNear;
    }
    let meeting = false;
    for (let i = 0; i < F.meets.length; i++) if (meetFrame(F, F.meets[i], i, dt)) meeting = true;
    far.visible = !!F.anyFar; near.visible = !!F.anyNear || meeting;
}

function meetFrame(F, m, i, dt) {
    if (st.parked) { m.flown = 0; m.s = -1; F.shown[i] = 0; }
    else if (st.wheels === 0) m.flown += dt;
    const L = m.L, M = MEETS[L.how], I = F.V.isle;
    if (L.how === "crowns") {
        if (!(m.s >= 0)) { F.shown[i] = 0; return false; }
        m.s += dt; if (m.s > 16) { m.s = -1; F.shown[i] = 0; return false; }
        const O = m.from;
        F.mid[i].set(O.x + O.ux * m.s, Math.min(O.top, O.y + 45 * m.s), O.z + O.uz * m.s, Math.atan2(O.ux, O.uz));
        F.shown[i] = ramp(m.s / 0.8) * ramp((16 - m.s) / 1.5);
        return true;
    }
    if (!(m.s >= 0)) {
        F.shown[i] = 0;
        // (not for one who only comes by, nor a second time)
        if (st.parked || st.wheels !== 0 || m.done === F.flight || !(m.flown >= L.when) || m.flown > L.when + 2 || st.pos.y > 400) return false;
        const dx = st.pos.x - (I.X + L.at[0]), dz = st.pos.z - (I.Z + L.at[1]), h = Math.sqrt(st.vel.x * st.vel.x + st.vel.z * st.vel.z);
        if (dx * dx + dz * dz > 16e6 || h < 15) return false;
        m.s = 0; m.done = F.flight; m.asked = 0;
        const B = m.base; B.x = B.px = st.pos.x; B.y = st.pos.y; B.z = B.pz = st.pos.z; B.fx = st.vel.x / h; B.fz = st.vel.z / h;
    }
    m.s += dt; if (m.s > M.lasts + 5) { m.s = -1; F.shown[i] = 0; return false; }
    // (it goes on at the aircraft's own pace, however that changes, along the way the aircraft was going)
    const B = m.base, fx = B.fx, fz = B.fz, went = (st.pos.x - B.px) * fx + (st.pos.z - B.pz) * fz;
    B.px = st.pos.x; B.pz = st.pos.z; B.x += fx * went; B.z += fz * went; B.y += (st.pos.y - B.y) * Math.min(1, dt * 0.8);
    // (the ground under it, asked ten times a second)
    if ((m.asked -= dt) <= 0) { m.asked = 0.1; const ahead = m.lead || 0; const across = m.off || 0; m.floor = clearAt(I.C, B.x + fx * ahead - fz * across - I.X, B.z + fz * ahead + fx * across - I.Z); }
    const low = Math.min(0, m.floor + 1 - B.y), a = meetAt(M, m.s, L.side, low, F.ahead), b = meetAt(M, m.s + 0.2, L.side, low, F.after);
    m.lead = a[0]; m.off = a[1];
    const x = B.x + fx * a[0] - fz * a[1], z = B.z + fz * a[0] + fx * a[1], pace = Math.max(20, Math.sqrt(st.vel.x * st.vel.x + st.vel.z * st.vel.z)) * 0.2;
    const x2 = B.x + fx * (b[0] + pace) - fz * b[1], z2 = B.z + fz * (b[0] + pace) + fx * b[1];
    F.mid[i].set(x, Math.max(B.y + a[2], m.floor + 2), z, Math.atan2(x2 - x, z2 - z));
    F.shown[i] = ramp(m.s / 0.8) * ramp((M.lasts + 5 - m.s) / 1.5);
    return true;
}
// (for the pictures) the crown flock flying: { model, x, y, z, age }, or null
export function crownNow(key) {
    for (const F of LIVE) { if (F.V.isle.key !== key) continue; for (let i = 0; i < F.meets.length; i++) { const m = F.meets[i]; if (m.L.how === "crowns" && m.s >= 0) return { model: m.L.model, x: F.mid[i].x, y: F.mid[i].y, z: F.mid[i].z, age: m.s }; } }
    return null;
}
// (for the pictures) where a bird of a kind is now, from one of the island's flocks: [x, y, z, heading]
export function whereIs(key, model) {
    for (const F of LIVE) {
        if (F.V.isle.key !== key) continue;
        const g = F.flocks.find(q => q.model === model); if (!g) continue;
        const { q } = F.birds.find(b => b.id === g.id), t = uT.value, a = q[5] + F.uFlight.value + t * q[6] / q[4] - q[3] / q[4], r = q[4] + q[8];
        return [q[0] + Math.cos(a) * r, q[1] + q[9], q[2] + Math.sin(a) * r, -a];
    }
    return null;
}
export function dropFlocks(F) { if (F) LIVE.delete(F); if (F && F.meshes) for (const me of F.meshes) { me.removeFromParent(); me.geometry.dispose(); me.material.dispose(); } }
