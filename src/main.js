import * as THREE from "three";
import { $, Q, V3, clamp, smooth } from "./util.js";
import { AC, SP, save, saves, spec } from "./progress.js";
import { EASY, island, landH, rwElevAt } from "./world/islands.js";
import { MISSION, SURF, approachKt, groundAt, jobsAt, land, rotateKt, runEstimate, stallV, surfaceAt } from "./world/jobs.js";
import { SKY, SUN, camera, renderer, scene } from "./render/graphics.js";
import { cloudShU, sky, sun } from "./render/sky.js";
import { SHORE, drawShore, floor, sea, seaU, texOrigin } from "./render/sea.js";
import { papis, socks, vegFrame } from "./world/vegetation.js";
import { PAPI_R, PAPI_W, refreshLand } from "./world/airfield.js";
import { appr, beams, guideMat, landingSense, placeGuide, setAppr } from "./world/beacons.js";
import { WEATHER, clouds, forecast, placeCloud, setWeather, visKm, wx } from "./world/weather.js";
import { LIGHT, airAt, applySky, clock, isNight, rainAt, rwGlowMat, setClock, sunAt, weatherFrame } from "./world/daytime.js";
import { PM, ailL, ailR, beacon, cockpit, discMat, elev, flapL, flapR, gearPiv, landLight, plane, prop, rudder, spL, spR, strobes, twinProps } from "./plane/model.js";
import { dressPlane } from "./plane/upgrades.js";
import { hangarFrame, leaveHangar } from "./ui/hangar.js";
import { tickFx } from "./render/effects.js";
import { drawPanel } from "./ui/panel.js";
import { CHT, WHEELS, _b, _f, _r, _u, chtTarget, mis, physics, setWind, sideLimit, st, windV } from "./flight/physics.js";
import { ctl, keys, pollInput, restRing, stick } from "./ui/input.js";
import { CAM_ORDER, cam, camF, cycleCam, director, directorNext, flightCamera, lookBy, lookRelease, menuCamera, setBaseFov, setCam } from "./render/cameras.js";
import { bake, unbake } from "./render/batch.js";
import { SYSTEMS, registerSystem } from "./flight/systems.js";
import * as haptics from "./ui/haptics.js";
import { PROFILES } from "./data/profiles.js";
import { pad } from "./ui/gamepad.js";
import { tilt, tiltAngles } from "./ui/tilt.js";
import { shape, shape2 } from "./ui/curves.js";
import { applyLayout, currentLayout, startEdit, stopEdit } from "./ui/layout.js";
import { openSettings, settingsTab } from "./ui/settings.js";
import { arrive, flight, jolt, meas, msgT, pauseGame, pick, setMsgT, setState, show, spawnOn, state, target } from "./game.js";
import { drawnPose, gameTick } from "./tick.js";
import { hud } from "./ui/hud.js";
import { REC, endReplay, recTick, replayFrame, rp, startReplay } from "./replay.js";
import { AQ, adaptQuality, applyGfx } from "./render/quality.js";
import { statsFrame } from "./ui/stats.js";
import { getAsset, loadAssets, loading, whenAsset } from "./assets.js";
import "./world/terrain.js";
import "./audio.js";
import "./ui/map.js";

// ---------- render loop ----------
export { camF };
export const _c = new V3(), _l = new V3();   // scratch vectors (the hangar camera uses them)
const _pm = new THREE.Matrix4(), _pp = new V3(), _pq = new Q(), _ps = new V3();
let last = performance.now(), cloudsPlaced = false, panelT = 0;
// the frame, timed for the stats readout (and for tests/perf.js, which collects every frame's numbers in PERF.log:
// when, the frame's time, the part of it in renderer.render(), draw calls, triangles, pixel ratio)
const PERF = { log: null, draw: 0 };
function frame(now) {
    const t0 = performance.now();
    frame0(now);
    const cpu = performance.now() - t0;
    statsFrame(now, cpu);
    if (PERF.log) { const r = renderer.info.render; PERF.log.push(now, cpu, PERF.draw, r.drawCalls, r.triangles, renderer.getPixelRatio()); }
}
function frame0(now) {
    fitView();
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    pollInput(dt);
    if (state === "fly") { gameTick(dt); recTick(dt); }
    if (state === "fly" || state === "replay") adaptQuality(dt);
    if (state === "hangar") { hangarFrame(dt); return; }
    if (state === "menu" && !land.length) { refreshLand(); spawnOn(island(save.at)); dressPlane(); }
    if (!cloudsPlaced) { clouds.forEach(c => placeCloud(c, st.pos.x, st.pos.z, false)); cloudsPlaced = true; }

    // the plane, the cameras and the shadow box follow the drawn pose (between physics steps), not the physics itself
    const P = drawnPose(state === "fly" || state === "paused"), pos = P.pos, q = P.q;
    plane.position.copy(pos); plane.quaternion.copy(q);
    // the blades fade into a blurred disc as the propeller speeds up
    const ps = state === "fly" && st.fuel > 0 ? 8 + st.rpm * 40 : st.ias * 0.3, blur = smooth(9, 22, ps);
    prop.rotation.z += ps * dt; twinProps[0].rotation.z += ps * dt; twinProps[1].rotation.z -= ps * dt;
    PM.blade.opacity = 1 - blur * 0.88; discMat.opacity = blur * 0.85;
    const tt = now / 1000;
    strobes.forEach(s => s.visible = tt % 1.3 < 0.05 || (tt % 1.3 > 0.14 && tt % 1.3 < 0.19));
    beacon.visible = tt % 1.1 < 0.16;
    flapL.rotation.x = flapR.rotation.x = st.flapPos * 0.28;
    ailR.rotation.x = -ctl.a * 0.35; ailL.rotation.x = ctl.a * 0.35;
    elev.rotation.x = -clamp(ctl.e + st.trim, -1, 1) * 0.35;
    rudder.rotation.y = ctl.r * 0.4;
    spL.rotation.x = spR.rotation.x = -st.spoilPos * 0.9;
    gearPiv.forEach((g, i) => g.position.y = -0.6 + Math.min(0.32, WHEELS[i].comp));
    const wl = Math.hypot(windV.x, windV.z) || 0.01;
    for (const k of socks) { k.p.rotation.y = Math.atan2(-windV.z / wl, windV.x / wl) - k.gr; k.p.rotation.z = -(1 - Math.min(1, wl / 7)) * 0.9; }

    _f.set(0, 0, -1).applyQuaternion(q); _u.set(0, 1, 0).applyQuaternion(q);
    // the camera: the replay's director, the menu's circle, or the view picked in flight (render/cameras.js)
    if (state === "replay") replayFrame(dt);
    else if (state === "menu") menuCamera(now);
    else {
        flightCamera(dt, now, pos, q);
        if (cam.mode === "cockpit" && state !== "crashed") {
            panelT -= dt;
            if (panelT <= 0) { panelT = 0.06; _r.set(1, 0, 0).applyQuaternion(q); drawPanel(st.ias * 1.944, st.pos.y * 3.28, st.vel.y * 196.85, Math.asin(clamp(_f.y, -1, 1)), Math.atan2(-_r.y, _u.y)); }
        }
    }
    plane.visible = state !== "crashed";
    cockpit.visible = cam.mode === "cockpit" && state !== "crashed" && state !== "menu" && state !== "replay";

    sky.position.copy(camera.position);
    sea.position.x = floor.position.x = camera.position.x; sea.position.z = floor.position.z = camera.position.z;
    texOrigin.set(Math.round(camera.position.x / 4096) * 4096, Math.round(camera.position.z / 4096) * 4096);
    seaU.uTime.value = tt;
    if (SHORE.dirty || Math.abs(camera.position.x - SHORE.at.x) > 1000 || Math.abs(camera.position.z - SHORE.at.y) > 1000) drawShore(camera.position.x, camera.position.z);
    // the shadow box follows the plane, shifted towards what the camera sees
    sun.target.position.copy(pos).addScaledVector(camF, state === "menu" ? 0 : 14);
    sun.position.copy(sun.target.position).addScaledVector(LIGHT, 400);
    for (const c of clouds) {
        if (c.userData.cell) continue;
        c.position.x += dt * 3;
        if (Math.hypot(c.position.x - st.pos.x, c.position.z - st.pos.z) > 7200) placeCloud(c, st.pos.x, st.pos.z, true);
    }
    weatherFrame(state === "fly" || state === "menu" ? dt : 0, tt);
    // each cloud's shadow footprint: centre, the height of its dense middle, and its width; 0 = no shadow,
    // for hidden clouds and those whose shadow falls more than 4 km away, where the haze hides it anyway
    clouds.forEach((c, i) => {
        const k = (c.position.y + 70 - Math.max(0, camera.position.y - 200)) / SUN.y, sx = c.position.x - SUN.x * k, sz = c.position.z - SUN.z * k;
        cloudShU.value[i].set(c.position.x, c.position.y + 70, c.position.z, c.visible && SUN.y > 0.08 && Math.hypot(sx - camera.position.x, sz - camera.position.z) < 4000 ? c.geometry.userData.W : 0);
    });
    const t = target();
    if (appr.n !== t.n) setAppr({ n: t.n, s: landingSense(t, st.pos.x, st.pos.z) });
    {
        const rw = t.rw, Lx = rw.dx * appr.s, Lz = rw.dz * appr.s, h = rw.len / 2, fade = 0.3 + 0.7 * smooth(600, 3000, Math.hypot(rw.x - st.pos.x, rw.z - st.pos.z));
        beams[0].position.set(rw.x - Lx * h, 700, rw.z - Lz * h); beams[1].position.set(rw.x + Lx * h, 700, rw.z + Lz * h);
        beams.forEach(b => b.material.opacity = b.userData.o * fade);
        placeGuide(t, appr.s);
        guideMat.uniforms.uTime.value = tt;
        guideMat.uniforms.uScale.value = rwGlowMat.uniforms.uScale.value = renderer.domElement.height / 2 * camera.projectionMatrix.elements[5];
        guideMat.uniforms.uPx.value = renderer.getPixelRatio();
    }
    // PAPI: each light shows white above its angle (3.5°, 3.17°, 2.83°, 2.5°), red below
    for (const p of papis) {
        const dx = st.pos.x - p.at.x, dz = st.pos.z - p.at.z, hd = Math.hypot(dx, dz);
        const ang = Math.atan2(st.pos.y - p.at.y, hd) * 180 / Math.PI, s = clamp(hd / 450, 1, 6);
        if (!p.is.detail || !p.is.detail.visible) continue;
        for (let k = 0; k < 4; k++) {
            _pm.compose(_pp.set(-(p.hw + 8 + k * 6 * s), 0.7, p.z), _pq, _ps.setScalar(s));
            p.inst.setMatrixAt(p.base + k, _pm); p.inst.setColorAt(p.base + k, ang > [3.5, 3.17, 2.83, 2.5][k] ? PAPI_W : PAPI_R);
        }
        p.inst.instanceMatrix.needsUpdate = true; p.inst.instanceColor.needsUpdate = true;
    }
    tickFx(dt);
    vegFrame(land, camera.position.x, camera.position.z);
    if (msgT > 0) { setMsgT(msgT - (dt)); if (msgT <= 0) $("msg").style.opacity = 0; }
    if (state === "fly" || state === "crashed") hud(dt);
    const r0 = performance.now();
    renderer.render(scene, camera);
    PERF.draw = performance.now() - r0;
}
// The 3D view takes its size from its own full-screen box, checked every frame: on Android, turning the
// phone or going full screen can fire "resize" while the window still reports the old size, and no
// correction follows, which left the view covering only part of the screen.
export let viewW = 0, viewH = 0;
export function fitView() {
    const el = renderer.domElement, w = el.clientWidth, h = el.clientHeight;
    if (!w || !h || (w === viewW && h === viewH)) return;
    viewW = w; viewH = h;
    renderer.setSize(w, h, false);
    camera.aspect = w / h; setBaseFov(w < h ? 74 : 62); camera.fov = w < h ? 74 : 62; camera.updateProjectionMatrix();
    restRing(); applyLayout();
}
applyGfx();
fitView();
addEventListener("resize", fitView);
document.addEventListener("visibilitychange", () => { if (document.hidden) pauseGame(); });
// The loading screen, until the files the game waits for (assets/manifest.json) are in, failed or late; then the
// menu, unless something (a test) has already moved on. ready never fails.
const ready = loadAssets(L => {
    if (!L.total) return;
    $("loadbar").classList.add("known"); $("loadfill").style.width = `${Math.round(100 * L.done / L.total)}%`;
    $("loadTxt").textContent = `Loading ${L.done} of ${L.total}…`;
}).then(() => { if ($("pLoad").classList.contains("on")) show("pMenu"); });
window.__sky = { AQ, adaptQuality, startReplay, endReplay, REC, recTick, set state(v) { setState(v); }, get rp() { return rp; }, mis, MISSION, AC, spec, sideLimit, stallV, get SP() { return SP; }, EASY, landH, rwElevAt, refreshLand, get clock() { return clock; }, set clock(h) { setClock(h); applySky(true); }, sunAt, SKY, sun, landLight, rwGlowMat, isNight, applySky, st, WHEELS, chtTarget, CHT, wx, WEATHER, setWeather, forecast, airAt, rainAt, visKm, clouds, SUN, surfaceAt, SURF, get land() { return land; }, keys, stick, ctl, tick: dt => gameTick(dt), setWind(spd, from = 0) { setWind({ from, spd }); }, physics, get save() { return save; }, island, groundAt, jobsAt, runEstimate, rotateKt, approachKt, meas, flight, get pick() { return pick; }, get state() { return state; }, respawn() { if (state === "hangar") leaveHangar(); spawnOn(island(save.at)); setState("fly"); show(null); }, arrive(n = save.at) { arrive(island(n)); }, dress: lv => dressPlane(lv), get appr() { return appr; }, ready, getAsset, whenAsset, loading, saves, drawnPose, PERF,
    // cameras, control profiles and input (step 1b)
    target, cam, CAM_ORDER, setCam, cycleCam, lookBy, lookRelease, director, directorNext, PROFILES, pad, tilt, tiltAngles, shape, shape2, applyLayout, currentLayout, startEdit, stopEdit, openSettings, settingsTab,
    plane, cockpit, bake, unbake, SYSTEMS, registerSystem, haptics };
// the renderer runs the loop: it updates its own per-frame values (lights, timers) and then calls frame()
renderer.setAnimationLoop(frame);

// other modules can read these, but only this one can assign them: they go through these setters
export function setViewW(v) { viewW = v; }
