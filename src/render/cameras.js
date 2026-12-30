import * as THREE from "three";
import { $, Q, V3, clamp, noise, rng, smooth } from "../util.js";
import { FREE, SP, save } from "../progress.js";
import { rwElevAt } from "../world/islands.js";
import { groundAt } from "../world/jobs.js";
import { appr } from "../world/beacons.js";
import { UP, camera, renderer } from "./graphics.js";
import { st } from "../flight/physics.js";
import { WETS } from "../flight/ditch.js";
import { WATER } from "../data/shallows.js";
import { jolt, state, target } from "../game.js";
import { live as liveOf } from "../world/fields.js";
import { AIR } from "../plane/aircraft.js";
import { EYE } from "../plane/rig.js";
import { frameOf } from "../plane/frame.js";
import { CRASH } from "../plane/wreck.js";
import { TIMES, VIEW } from "../data/crash.js";

// ---------- cameras ----------
// Every view of the plane: the chase camera behind it, the cockpit, cameras fixed to the airframe (wing, tail,
// nose), an orbit you drag around the plane, a landing camera beside the destination strip, the menu's slow circle,
// and the director that cuts between angles in a replay. C (or the camera button, or Y on a gamepad) steps through
// the flying views; dragging the view looks around and springs back when let go (in the orbit it stays).
// The views move with the plane a little: they sag under g, shake in rough air, near the stall and on a rough
// strip, and jolt on a touchdown; the "Camera motion" setting scales all of that, down to none.
export const CAM_ORDER = ["chase", "cockpit", "wing", "tail", "nose", "orbit", "landing"];
export const CAM_NAMES = { chase: "Chase", cockpit: "Cockpit", wing: "Wing", tail: "Tail", nose: "Nose", orbit: "Orbit", landing: "Landing" };
// the cameras fixed to the airframe: where they sit and what they look at, in the plane's own frame (metres, forward
// is -Z); the wing camera moves out with a longer wing
const MOUNTS = {
    cockpit: { eye: [0, 0.58, -1.15], at: null },
    wing: { eye: [-6.0, 1.25, 2.2], at: [-0.6, 0.55, -2.4], span: true },
    tail: { eye: [0, 2.15, 5.3], at: [0, 0.8, -7] },
    nose: { eye: [0.32, 0.78, -3.25], at: [0, 0.45, 3] },
};
// (an aircraft of another shape has its own: plane/frame.js)
const mountOf = mode => { const F = frameOf(save.plane); return mode === "cockpit" ? F.eye || (AIR.rig ? EYE : MOUNTS.cockpit) : F.mounts && F.mounts[mode] || MOUNTS[mode]; };
export const cam = { mode: "chase", g: 1, look: { yaw: 0, pitch: 0, tyaw: 0, tpitch: 0, held: false, padX: 0, padY: 0 }, orbit: { yaw: 0.7, pitch: 0.22, dist: 20 }, base: 62, landing: false };
export const camF = new V3(0, 0, -1);
const _c = new V3(), _l = new V3(), _b = new V3(), _f = new V3(), _u = new V3(), _r = new V3(), _v = new V3(), _q = new Q(), _q2 = new Q(), _m = new THREE.Matrix4(), _e = new THREE.Euler(0, 0, 0, "YXZ");
const prevVel = new V3();
let camY = null, labT = 0;

// the motion setting: 1 full, 0.5 reduced, 0 none
const motion = () => { const m = save.camera && save.camera.motion; return typeof m === "number" ? clamp(m, 0, 1) : 1; };
export const insideView = () => cam.mode === "cockpit";
export function setBaseFov(f) { cam.base = f; }
// the field of view and near plane, changed only when they differ (each change rebuilds the projection)
function setLens(fov, near) {
    if (Math.abs(fov - camera.fov) < 0.01 && near === camera.near) return;
    camera.fov = fov; camera.near = near; camera.updateProjectionMatrix();
}
export function resetLens() { setLens(cam.base, 1); }
export function setCam(mode, quiet) {
    if (!CAM_NAMES[mode]) return;
    cam.mode = mode;
    cam.look.yaw = cam.look.pitch = cam.look.tyaw = cam.look.tpitch = 0;
    camY = null;
    if (!quiet) showLabel(CAM_NAMES[mode] + (mode === "landing" ? " camera: from 4 km out" : mode === "orbit" ? ": drag to look around" : ""));
}
export function cycleCam(dir = 1) { const i = CAM_ORDER.indexOf(cam.mode); setCam(CAM_ORDER[(i + dir + CAM_ORDER.length) % CAM_ORDER.length]); }
function showLabel(text) { const el = $("camlab"); if (!el) return; el.textContent = text; el.classList.add("on"); labT = 1.6; }

// ---------- looking around ----------
// Drag the 3D view (mouse or a finger outside the controls) to turn your head; let go and it springs back. In the
// orbit view the drag moves the camera round the plane and stays, and the wheel or a pinch zooms. A gamepad's right
// stick looks around while it is pushed.
const drag = { id: null, x: 0, y: 0, pts: new Map(), pinch: 0 };
const lookable = () => state === "fly" || state === "paused";
export function lookBy(dx, dy) {
    if (cam.mode === "orbit") { cam.orbit.yaw -= dx * 0.008; cam.orbit.pitch = clamp(cam.orbit.pitch + dy * 0.006, -0.25, 1.35); return; }
    const L = cam.look, inside = cam.mode !== "chase";
    L.held = true;
    L.tyaw = clamp(L.tyaw - dx * 0.006, inside ? -2.6 : -Math.PI, inside ? 2.6 : Math.PI);
    L.tpitch = clamp(L.tpitch - dy * 0.005, -0.9, inside ? 0.9 : 0.6);
}
export function lookRelease() { cam.look.held = false; }
export function zoomBy(f) { cam.orbit.dist = clamp(cam.orbit.dist * f, 8, 70); }
export function lookPad(x, y) { cam.look.padX = x; cam.look.padY = y; }
{
    const el = renderer.domElement;
    el.addEventListener("pointerdown", e => {
        if (!lookable()) return;
        drag.pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (drag.pts.size === 2) { const [a, b] = [...drag.pts.values()]; drag.pinch = Math.hypot(a.x - b.x, a.y - b.y); }
        if (drag.id !== null) return;
        drag.id = e.pointerId; drag.x = e.clientX; drag.y = e.clientY;
        try { el.setPointerCapture(e.pointerId); } catch (err) {}
    });
    el.addEventListener("pointermove", e => {
        const p = drag.pts.get(e.pointerId);
        if (p) { p.x = e.clientX; p.y = e.clientY; }
        if (drag.pts.size === 2 && cam.mode === "orbit") {
            const [a, b] = [...drag.pts.values()], d = Math.hypot(a.x - b.x, a.y - b.y);
            if (drag.pinch > 0 && d > 0) zoomBy(drag.pinch / d);
            drag.pinch = d; return;
        }
        if (e.pointerId !== drag.id) return;
        lookBy(e.clientX - drag.x, e.clientY - drag.y);
        drag.x = e.clientX; drag.y = e.clientY;
    });
    const up = e => { drag.pts.delete(e.pointerId); if (e.pointerId === drag.id) { drag.id = null; lookRelease(); } if (drag.pts.size < 2) drag.pinch = 0; };
    el.addEventListener("pointerup", up); el.addEventListener("pointercancel", up);
    el.addEventListener("wheel", e => { if (cam.mode === "orbit" && lookable()) { zoomBy(Math.exp(e.deltaY * 0.001)); e.preventDefault(); } }, { passive: false });
}
function lookFrame(dt) {
    const L = cam.look, pad = Math.hypot(L.padX, L.padY) > 0.05;
    if (pad) { L.tyaw = -L.padX * (cam.mode === "chase" ? Math.PI : 2.4); L.tpitch = -L.padY * 0.7; }
    else if (!L.held) { const k = Math.exp(-dt * 4); L.tyaw *= k; L.tpitch *= k; if (Math.abs(L.tyaw) < 1e-4) L.tyaw = 0; if (Math.abs(L.tpitch) < 1e-4) L.tpitch = 0; }
    const s = 1 - Math.exp(-dt * 14);
    L.yaw += (L.tyaw - L.yaw) * s; L.pitch += (L.tpitch - L.pitch) * s;
}

// ---------- how the plane moves the camera ----------
// the load factor along the plane's up axis, smoothed over about a quarter of a second
function gFrame(dt, live) {
    if (!live || dt <= 0) { prevVel.copy(st.vel); return; }
    _u.set(0, 1, 0).applyQuaternion(st.q);
    _v.copy(st.vel).sub(prevVel).divideScalar(dt);
    prevVel.copy(st.vel);
    const n = clamp((_v.dot(_u) + 9.81 * _u.y) / 9.81, -2, 5);
    cam.g += (n - cam.g) * (1 - Math.exp(-dt * 4));
}
// a small shake, in radians: rough air, the buffet near the stall, a rough strip under the wheels
function shakeAmp() {
    const k = motion(); if (!k || state !== "fly") return 0;
    const q = Math.min(1.5, st.ias / 40);
    const turb = (st.turb || 0) * q * 0.004, buffet = st.airT > 0.5 && st.ias > 8 ? smooth(0.2, 0.27, st.alpha) * 0.006 : 0;
    const ground = st.wheels > 0 && st.surf ? (st.surf.bump || 0) * Math.min(1, st.ias / 25) * 0.15 : 0;
    // the tyres on the water: more the deeper they go
    let water = 0;
    for (let i = 0; i < 2; i++) { const W = WETS[i]; if (W.h > 0) water = Math.max(water, WATER.ski.shake * Math.min(2, W.deep / WATER.ski.warn) * Math.min(1, W.v / 25)); }
    return Math.min(0.012, turb + buffet + ground + water) * k;
}
function applyShake(amp, t, inside) {
    if (amp > 1e-5) {
        camera.rotateY(amp * (noise(t * 9, 3.1) - 0.5) * 2);
        camera.rotateX(amp * (noise(t * 11, 7.7) - 0.5) * 2);
        if (inside) camera.rotateZ(amp * 0.6 * (noise(t * 7, 1.3) - 0.5) * 2);
    }
    // touchdown jolt: a short shake that grows with the sink rate
    if (jolt.a > 0.003 && state === "fly") {
        const j = jolt.a * Math.exp(-jolt.t * 7) * Math.cos(jolt.t * 24) * (0.4 + 0.6 * motion());
        camera.position.y += j * (inside ? 0.25 : 0.6); camera.rotateX(j * (inside ? 0.12 : 0.08));
    }
}

// ---------- the views ----------
// a camera fixed to an airframe: the plane's pose, the mount, and a head turn (yaw, then pitch) on top
function mounted(pos, q, m, yaw = 0, pitch = 0) {
    const sx = m.span ? (SP ? SP.span : 1) : 1;
    _c.set(m.eye[0] * sx, m.eye[1], m.eye[2]);
    if (m.at) { _l.set(m.at[0], m.at[1], m.at[2]); _m.lookAt(_c, _l, UP); _q.setFromRotationMatrix(_m); } else _q.identity();
    if (yaw || pitch) _q.multiply(_q2.setFromEuler(_e.set(pitch, yaw, 0)));
    camera.position.copy(_c).applyQuaternion(q).add(pos);
    camera.quaternion.copy(q).multiply(_q);
}
function chase(dt, pos, q, inside) {
    const k = motion(), L = cam.look, far = frameOf(save.plane).far || 1;
    _f.set(0, 0, -1).applyQuaternion(q); _u.set(0, 1, 0).applyQuaternion(q);
    camF.lerp(_f, 1 - Math.exp(-dt * 3)).normalize();
    const tall = camera.aspect < 1;
    camY = camY === null || Math.abs(camY - pos.y) > 20 ? pos.y : camY + (pos.y - camY) * (1 - Math.exp(-dt * 6));
    const lag = camY - pos.y;
    // looking around: the camera swings round the plane (yaw about the vertical, pitch over the top)
    _v.copy(camF);
    if (L.yaw || L.pitch) { _v.applyAxisAngle(UP, L.yaw); _r.crossVectors(_v, UP).normalize(); if (_r.lengthSq() > 0.5) _v.applyAxisAngle(_r, -L.pitch); }
    // under g the plane pulls up and away from the camera a little, and drops towards it when pushed over
    const g = clamp(cam.g - 1, -1, 2.5) * k;
    _c.copy(pos).addScaledVector(_v, -((tall ? 19 : 17) * far + g * 0.5));
    _c.y += (tall ? 3.2 : 4.5) * far + lag - g * 0.35;
    _c.y = Math.max(_c.y, Math.max(0, groundAt(_c.x, _c.z)) + 1.2);
    camera.position.copy(_c);
    camera.up.set(0, 1, 0).lerp(_u, 0.25).normalize();
    // straight ahead it looks 30 m past the plane; turned round, at the plane
    const turned = smooth(0, 0.7, Math.abs(L.yaw) + Math.abs(L.pitch));
    _l.copy(pos).addScaledVector(camF, 30 * (1 - turned)).add(_b.set(0, ((tall ? -5 : 1.5) + lag) * (1 - turned), 0));
    camera.lookAt(_l);
}
// O: where round the plane (yaw from behind, pitch up) and how far; the player's orbit, or the director's own
function orbit(pos, q, O = cam.orbit) {
    _f.set(0, 0, -1).applyQuaternion(q); _f.y = 0;
    if (_f.lengthSq() < 1e-6) _f.set(0, 0, -1);
    _f.normalize(); _r.set(-_f.z, 0, _f.x);
    const cp = Math.cos(O.pitch), dist = O.dist * (frameOf(save.plane).far || 1);
    _c.copy(pos).addScaledVector(_f, -Math.cos(O.yaw) * cp * dist).addScaledVector(_r, Math.sin(O.yaw) * cp * dist);
    _c.y += Math.sin(O.pitch) * dist;
    _c.y = Math.max(_c.y, Math.max(0, groundAt(_c.x, _c.z)) + 1.2);
    camera.position.copy(_c); camera.up.set(0, 1, 0); camera.lookAt(pos);
}
// a camera on the ground beside a strip's touchdown zone, on the side away from the hangar, landing direction s
export function besideStrip(rw, s, out, along = 140, off = 45, up = 6) {
    const Lx = rw.dx * s, Lz = rw.dz * s, a = -rw.len / 2 + along, x = rw.x + Lx * a - rw.dz * (rw.hw + off), z = rw.z + Lz * a + rw.dx * (rw.hw + off);
    return out.set(x, Math.max(groundAt(x, z), rwElevAt(rw, x, z), 0) + up, z);
}
// a long lens from a fixed point: zoom so the plane fills about the same part of the picture wherever it is
// (no narrower than 4 degrees; while the plane is high above the camera it sits in the upper part of the picture, so
// the horizon and the water or the strip below it stay in shot)
function longLens(from, at, size = 16) {
    const d = Math.max(1, from.distanceTo(at)), fov = clamp(2 * Math.atan(size / d) * 57.3, 4, cam.base), half = fov / 114.6;
    const hd = Math.max(1, Math.hypot(at.x - from.x, at.z - from.z)), elev = Math.atan2(at.y - from.y, hd);
    const aim = elev > 0 ? Math.max(elev - half * 0.6, elev * 0.4) : elev;
    camera.position.copy(from); camera.up.set(0, 1, 0);
    camera.lookAt(_l.set(at.x, from.y + hd * Math.tan(aim), at.z));
    setLens(fov, 1);
}

// the camera in flight (and paused, and while the wreck burns): pos and q are the plane's drawn pose
export function flightCamera(dt, now, pos, q) {
    const live = state === "fly", t = now / 1000;
    gFrame(dt, live);
    if (live) lookFrame(dt); else if (state === "crashed") { cam.look.tyaw = cam.look.tpitch = 0; lookFrame(dt); }
    if (labT > 0) { labT -= dt; if (labT <= 0) $("camlab").classList.remove("on"); }
    if (jolt.a > 0.003 && live) { jolt.t += dt; if (jolt.t > 1) jolt.a = 0; }
    let mode = state === "crashed" && cam.mode !== "orbit" && cam.mode !== "landing" ? "chase" : cam.mode;
    cam.landing = false;
    if (CRASH.on && state === "crashed" && mode === "chase") { crashCamera(dt, t); return; }
    crashAt.on = false;
    if (mode === "landing") {
        const tg = liveOf(target()), rw = tg.rw;
        besideStrip(rw, appr.s, _v);
        if (Math.hypot(_v.x - pos.x, _v.z - pos.z) < 4000) { cam.landing = true; longLens(_v, pos, 16); applyShake(0, t, false); return; }
        mode = "chase";
    }
    const inside = !!MOUNTS[mode];
    if (inside) {
        const k = motion(), L = cam.look;
        mounted(pos, q, mountOf(mode), L.yaw, L.pitch);
        // the head sags a little under g (cockpit only; the other mounts are bolted on)
        if (mode === "cockpit") { _u.set(0, 1, 0).applyQuaternion(q); camera.position.addScaledVector(_u, -clamp((cam.g - 1) * 0.022, -0.03, 0.06) * k); }
        setLens(cam.base, 0.15);
    } else if (mode === "orbit") { orbit(pos, q); setLens(cam.base, 0.5); }
    else { chase(dt, pos, q); setLens(cam.base, 1); }
    applyShake(shakeAmp(), t, inside);
}
// after a crash: from where the camera was (or behind, when it was in the aircraft) it comes to rest on the side the aircraft came from, where nothing
// stood in its way, draws back and goes slowly round, the ground never between it and the wreck
const crashAt = { on: false, p: new V3(), look: new V3(), v: new V3() };
function crashCamera(dt, t) {
    const S = CRASH, T = S.t, k = clamp(S.hard * 1.3, 0, 1), F = S.focus, far = (frameOf(save.plane).far || 1) * (VIEW.far[0] + (VIEW.far[1] - VIEW.far[0]) * k) * (1 + 0.12 * smooth(1, 9, T)) * (camera.aspect < 1 ? 1.25 : 1), a = 0.3 + Math.min(VIEW.most, VIEW.round * T);
    _v.copy(S.dir).applyAxisAngle(UP, a);
    _c.copy(F).addScaledVector(_v, -far); _c.y += VIEW.high[0] + (VIEW.high[1] - VIEW.high[0]) * k;
    for (const s of [1, 0.75, 0.5, 0.25]) { const x = F.x - _v.x * far * s, z = F.z - _v.z * far * s, h = Math.max(0, groundAt(x, z)) + 2.2 * s; _c.y = Math.max(_c.y, F.y + (h - F.y) / s); }
    _l.copy(F); _l.y += 1.2 + 2.2 * k * smooth(0.2, 2.5, T);
    // (beside the card with "Try again" when it comes; over it on a phone held upright)
    const card = smooth(TIMES.card - 0.9, TIMES.card + 0.6, T); if (camera.aspect > 1.2) _l.addScaledVector(_r.set(-_v.z, 0, _v.x), card * far * 0.42); else _l.y -= card * far * 0.3;
    if (!crashAt.on) {
        crashAt.on = true;
        if (camera.position.distanceTo(F) > 60 || camera.position.distanceTo(F) < 9) camera.position.copy(F).addScaledVector(S.dir, -17 * (frameOf(save.plane).far || 1)).add(_b.set(0, 5, 0));
        crashAt.p.copy(camera.position); crashAt.look.copy(_l);
    }
    crashAt.p.lerp(_c, 1 - Math.exp(-dt * 1.5)); crashAt.look.lerp(_l, 1 - Math.exp(-dt * 9));
    crashAt.p.y = Math.max(crashAt.p.y, Math.max(0, groundAt(crashAt.p.x, crashAt.p.z)) + 1.4);
    camera.position.copy(crashAt.p); camera.up.set(0, 1, 0); camera.lookAt(crashAt.look); setLens(cam.base, 1);
    const s = VIEW.shake * (0.35 + 0.65 * k) * Math.exp(-T * 3.2) * motion();
    if (s > 1e-4) { camera.rotateY(s * (noise(t * 21, 3.1) - 0.5) * 2); camera.rotateX(s * (noise(t * 25, 7.7) - 0.5) * 2); camera.rotateZ(s * 0.5 * (noise(t * 17, 1.3) - 0.5) * 2); }
}
// the menu: a slow circle round the plane on its strip
export function menuCamera(now) {
    const a = now / 7000;
    camera.position.set(st.pos.x + Math.sin(a) * 16, st.pos.y + 3.5, st.pos.z + Math.cos(a) * 16);
    camera.up.set(0, 1, 0);
    // (free flying: aimed a little aside, so the aircraft stands beside the chooser, or under it on a phone held upright)
    const wide = FREE && camera.aspect > 1.2 ? (camera.aspect > 1.9 ? 11.5 : 5.5) : 0, tall = FREE && camera.aspect < 0.8 ? 7.5 : 0;
    camera.lookAt(st.pos.x - Math.cos(a) * wide, st.pos.y + 1 + tall, st.pos.z + Math.sin(a) * wide);
    setLens(cam.base, 1);
}

// ---------- the replay director ----------
// A replay cuts between angles every few seconds, like a television broadcast of an air race: behind the plane, a
// fly-past from a point it is about to pass, the wing and tail cameras, a slow orbit, the nose camera looking back,
// and for the last seconds (the landing or the crash) the long lens from beside the strip. The cuts are picked from
// a seed, so the same recording plays the same way. C moves on to the next angle.
const SHOTS = ["chase", "flyby", "wing", "orbit", "tail", "flyby", "nose"];
export const director = { shots: [], i: -1, kind: "", from: new V3(), spin: 0, side: 1, sample: null, tower: null, dur: 0, orbit: { yaw: 0, pitch: 0.18, dist: 18 }, seen: [] };
// dur: the recording's length in seconds; sample(t, outPos, outQ) reads the recording at time t; tower: a point beside
// the strip it ends at, or null
export function directorStart(dur, sample, tower) {
    const D = director, r = rng(Math.round(dur * 1000) + 17);
    D.shots = []; D.i = -1; D.kind = ""; D.seen = []; D.sample = sample; D.tower = tower ? tower.clone() : null; D.dur = dur;
    const end = tower ? Math.max(0, dur - Math.min(7, dur * 0.45)) : dur;
    let t = 0, k = Math.floor(r() * SHOTS.length), last = "";
    while (t < end - 0.01) {
        let len = 3.2 + r() * 1.8;
        if (end - (t + len) < 2.2) len = end - t;
        let kind = SHOTS[k % SHOTS.length]; k += 1 + Math.floor(r() * 2);
        if (kind === last) kind = SHOTS[k++ % SHOTS.length];
        D.shots.push({ t, len, kind, seed: r() }); last = kind; t += len;
    }
    if (tower) D.shots.push({ t: end, len: dur - end, kind: "tower", seed: 0 });
    if (!D.shots.length) D.shots.push({ t: 0, len: dur, kind: "chase", seed: 0 });
    resetLens();
}
// the rest of this shot from the next angle along
export function directorNext() {
    const D = director, s = D.shots[D.i];
    if (!s) return;
    const order = D.tower ? [...new Set(SHOTS), "tower"] : [...new Set(SHOTS)];
    s.kind = order[(order.indexOf(s.kind) + 1) % order.length];
    D.i = -1;
}
function cutTo(D, shot, ghost, t) {
    D.kind = shot.kind; D.seen.push(shot.kind); D.side = shot.seed < 0.5 ? -1 : 1; D.spin = shot.seed * 6.28;
    camY = null; cam.look.yaw = cam.look.pitch = 0;
    _f.set(0, 0, -1).applyQuaternion(ghost.quaternion); camF.copy(_f);
    if (shot.kind === "flyby") {
        // stand beside the point the plane will pass a little over half way through the shot
        const at = Math.min(D.dur, t + shot.len * 0.55);
        D.sample(at, D.from, _q);
        _f.set(0, 0, -1).applyQuaternion(_q); _f.y = 0; if (_f.lengthSq() < 1e-6) _f.set(0, 0, -1); _f.normalize();
        D.from.addScaledVector(_r.set(-_f.z, 0, _f.x), D.side * 22).addScaledVector(_f, 8);
        D.from.y = Math.max(D.from.y + 3, Math.max(0, groundAt(D.from.x, D.from.z)) + 2.5);
    }
}
export function directorFrame(dt, t, ghost) {
    const D = director;
    let i = D.shots.length - 1;
    while (i > 0 && D.shots[i].t > t) i--;
    if (i !== D.i) { D.i = i; cutTo(D, D.shots[i], ghost, t); }
    const pos = ghost.position, q = ghost.quaternion;
    switch (D.kind) {
        case "tower": longLens(D.tower, pos, 16); break;
        case "flyby": camera.position.copy(D.from); camera.up.set(0, 1, 0); camera.lookAt(pos); setLens(clamp(2 * Math.atan(9 / Math.max(1, D.from.distanceTo(pos))) * 57.3, 18, cam.base), 1); break;
        case "orbit": D.orbit.yaw = D.spin + (t - D.shots[D.i].t) * 0.35; orbit(pos, q, D.orbit); setLens(cam.base, 0.5); break;
        case "wing": case "tail": case "nose": mounted(pos, q, mountOf(D.kind)); setLens(cam.base, 0.15); break;
        default: chase(dt, pos, q); setLens(cam.base, 1);
    }
}
