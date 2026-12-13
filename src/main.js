import { $, V3, clamp, smooth } from "./util.js";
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
import { hangarFrame } from "./ui/hangar.js";
import { tickFx } from "./render/effects.js";
import { drawPanel } from "./ui/panel.js";
import { CHT, WHEELS, _b, _f, _r, _u, chtTarget, mis, physics, setWind, sideLimit, st, windV } from "./flight/physics.js";
import { ctl, keys, restRing, stick, view } from "./ui/input.js";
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
export const camF = new V3(0, 0, -1), _c = new V3(), _l = new V3();
let last = performance.now(), cloudsPlaced = false, panelT = 0, camY = null;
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
    if (state === "replay") replayFrame(dt);
    else if (state === "menu") {
        const a = now / 7000;
        camera.position.set(st.pos.x + Math.sin(a) * 16, st.pos.y + 3.5, st.pos.z + Math.cos(a) * 16);
        camera.up.set(0, 1, 0);
        camera.lookAt(st.pos.x, st.pos.y + 1, st.pos.z);
    } else if (state === "replay") {
    } else if (view === 1 && state !== "crashed") {
        camera.position.set(0, 0.58, -1.15).applyQuaternion(q).add(pos);
        camera.quaternion.copy(q);
        panelT -= dt;
        if (panelT <= 0) { panelT = 0.06; _r.set(1, 0, 0).applyQuaternion(q); drawPanel(st.ias * 1.944, st.pos.y * 3.28, st.vel.y * 196.85, Math.asin(clamp(_f.y, -1, 1)), Math.atan2(-_r.y, _u.y)); }
    } else {
        camF.lerp(_f, 1 - Math.exp(-dt * 3)).normalize();
        const tall = camera.aspect < 1;
        camY = camY === null || Math.abs(camY - pos.y) > 20 ? pos.y : camY + (pos.y - camY) * (1 - Math.exp(-dt * 6));
        const lag = camY - pos.y;
        _c.copy(pos).addScaledVector(camF, tall ? -19 : -17); _c.y += (tall ? 3.2 : 4.5) + lag;
        _c.y = Math.max(_c.y, Math.max(0, groundAt(_c.x, _c.z)) + 1.2);
        camera.position.copy(_c);
        camera.up.set(0, 1, 0).lerp(_u, 0.25).normalize();
        camera.lookAt(_l.copy(pos).addScaledVector(camF, 30).add(_b.set(0, (tall ? -5 : 1.5) + lag, 0)));
    }
    // touchdown jolt: a short shake that grows with the sink rate
    if (jolt.a > 0.003 && state === "fly") {
        jolt.t += dt;
        const j = jolt.a * Math.exp(-jolt.t * 7) * Math.cos(jolt.t * 24);
        camera.position.y += j * (view ? 0.25 : 0.6); camera.rotateX(j * (view ? 0.12 : 0.08));
        if (jolt.t > 1) jolt.a = 0;
    }
    plane.visible = state !== "crashed";
    cockpit.visible = view === 1 && state !== "crashed" && state !== "menu";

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
        p.lights.forEach((m, k) => { m.material.color.copy(ang > [3.5, 3.17, 2.83, 2.5][k] ? PAPI_W : PAPI_R); m.scale.setScalar(s); m.position.x = -(p.hw + 8 + k * 6 * s); });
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
    camera.aspect = w / h; camera.fov = w < h ? 74 : 62; camera.updateProjectionMatrix();
    restRing();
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
window.__sky = { AQ, adaptQuality, startReplay, endReplay, REC, recTick, set state(v) { setState(v); }, get rp() { return rp; }, mis, MISSION, AC, spec, sideLimit, stallV, get SP() { return SP; }, EASY, landH, rwElevAt, refreshLand, get clock() { return clock; }, set clock(h) { setClock(h); applySky(true); }, sunAt, SKY, sun, landLight, rwGlowMat, isNight, applySky, st, WHEELS, chtTarget, CHT, wx, WEATHER, setWeather, forecast, airAt, rainAt, visKm, clouds, SUN, surfaceAt, SURF, get land() { return land; }, keys, stick, ctl, tick: dt => gameTick(dt), setWind(spd, from = 0) { setWind({ from, spd }); }, physics, get save() { return save; }, island, groundAt, jobsAt, runEstimate, rotateKt, approachKt, meas, flight, get pick() { return pick; }, get state() { return state; }, respawn() { spawnOn(island(save.at)); setState("fly"); show(null); }, arrive(n = save.at) { arrive(island(n)); }, dress: lv => dressPlane(lv), get appr() { return appr; }, ready, getAsset, whenAsset, loading, saves, drawnPose, PERF };
// the renderer runs the loop: it updates its own per-frame values (lights, timers) and then calls frame()
renderer.setAnimationLoop(frame);

// other modules can read these, but only this one can assign them: they go through these setters
export function setViewW(v) { viewW = v; }
