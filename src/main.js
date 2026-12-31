import * as THREE from "three";
import { $, Q, V3, clamp, smooth } from "./util.js";
import { AC, FREE, SP, devMode, reach, save, saves, spec } from "./progress.js";
import { EASY, island, islandOf, landH, rwElevAt } from "./world/islands.js";
import { SURF, approachKt, groundAt, land, rotateKt, runEstimate, stallV, surfaceAt } from "./world/jobs.js";
import * as delivery from "./world/delivery.js";
import * as bases from "./bases.js";
import { clearDest, maxLoad, setDest, setLoad, suggestLoad } from "./ops.js";
import { SKY, SUN, camera, renderer, scene } from "./render/graphics.js";
import { SHADOWS, SKYLIGHT, cascadeFrame, fogDensity, placeSunShadow, sky, skyLUT, sun } from "./render/sky.js";
import { CF } from "./render/cloudfield.js";
import { VC } from "./render/vclouds.js";
import { SC } from "./render/solidclouds.js";
const _sv = new THREE.Vector3();
import * as devmode from "./devmode.js";
import { lineFrame, lineNow, noLine } from "./render/waterline.js";
import { shelfFrame } from "./render/shelf.js";
import { SHORE, drawShore, shoreDue, floor, sea, seaDetail, seaFrame, seaFx, seaFxFrame, seaReach, seaRing, seaTrail, seaTrailBreak, seaU, shiftSeaFx, sunDir, texOrigin } from "./render/sea.js";
import { SEAS, forgetNear, seaAfter, seaBefore, seaHeight, syncSea } from "./world/seastate.js";
import { papis, socks, vegFrame } from "./world/vegetation.js";
import { plantMatch, sceneryFrame, sceneryReady, sceneryState, wantScenery } from "./world/scenery.js";
import { groundFiles } from "./world/ground.js";
import { propsAtlas } from "./world/props.js";
import { PAPI_R, PAPI_W, refreshLand } from "./world/airfield.js";
import { appr, guideMat, landingSense, placeBeams, placeGuide, setAppr } from "./world/beacons.js";
import { WEATHER, clouds, deck, forecast, placeCloud, rain, setCloudGround, setWeather, shafts, visKm, wx } from "./world/weather.js";
import { LIGHT, airAt, applySky, clock, isNight, rainAt, risingAt, rwGlowMat, setClock, sunAt, weatherFrame } from "./world/daytime.js";
import { LAMP, carryLamp, cockpit, discMat, landLight, plane } from "./plane/model.js";
import { CRASH, crashFrame, crashInfo, endCrash, readyFrame, shiftCrash } from "./plane/wreck.js";
import { cockpitFrame, readings } from "./plane/cockpit.js";
import { dressPlane } from "./plane/upgrades.js";
import { AIR, REST, lodFor, modelId, modelRoot, poseAircraft, rigFor, showCockpit, wantModels } from "./plane/aircraft.js";
import { dressRig } from "./plane/rig.js";
import { POST, applyPost, drawFrame, fxNow } from "./render/post.js";
import { EYE_T } from "./render/eye.js";
import { LIGHT_UNIT } from "./render/graphics.js";
import { hangarFrame, leaveHangar } from "./ui/hangar.js";
import { sprayOne } from "./render/spray.js";
import { shiftSplash, splashFrame, splashOne, splashSend } from "./render/splash.js";
import { shiftWake, wakeAt, wakeFrame } from "./render/wakestrip.js";
import { drawPanel } from "./ui/panel.js";
import { cycleGear, gearStep, gearWanted, gearWrong, hullReset } from "./flight/hull.js";
import { HULLS } from "./data/hull.js";
import { fits } from "./progress.js";
import { foldWings, folding } from "./ui/hangar.js";
import { boat } from "./plane/boat.js";
import { jetBody } from "./plane/jet.js";
import { likeness } from "./plane/likeness.js";
import { hullSpray, noSpray, spraying } from "./plane/spray.js";
import { TOUCH, dustNow, groundKind, sprayNow, touchFrame } from "./plane/touch.js";
import { shiftDust } from "./render/dust.js";
import { shiftSpray } from "./render/spray.js";
import { shiftSlalom } from "./render/slalom.js";
import { FLOAT_SPRAY, LINES, TIERS as TOUCH_TIERS, WAKE } from "./data/touch.js";
import { CHT, WHEELS, wheelAt, _b, _f, _r, _u, chtTarget, freshLevel, mis, physics, setWind, sideLimit, st, wind, windV } from "./flight/physics.js";
import { ctl, keys, pollInput, restRing, stick } from "./ui/input.js";
import { auto, autoReset } from "./ui/auto.js";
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
import { arrival, arrive, ferry, reposition, teleportAir, teleportStrip, flight, jolt, legText, meas, msgT, openFlightMap, openHub, parkFromHub, parkedOn, pauseGame, setMsgT, setState, show, spawnOn, state, syncToggles, target } from "./game.js";
import { AREAS, htab, openHubMap, pick } from "./ui/hub.js";
import { NEAR, solidName, solidsNear } from "./solids.js";
import { STEP, drawnPose, gameTick, remapPose, snapPose, stepAcc } from "./tick.js";
import { hud } from "./ui/hud.js";
import { REC, endReplay, recTick, replayFrame, rp, shiftRec, startReplay } from "./replay.js";
import { AQ, AT, adaptQuality, applyGfx, autoFrame, autoWanted, pickTier } from "./render/quality.js";
import { GPU, gpuBegin, gpuEnd } from "./render/gputime.js";
import { changeTier } from "./ui/settings.js";
import { statsFrame } from "./ui/stats.js";
import { FIRST_MS, getAsset, loadAssets, loadFirst, loading, whenAsset } from "./assets.js";
import * as meet from "./meet.js";
import * as discovery from "./discovery.js";
import { SIGHTED, level } from "./discovery.js";
import * as tracks from "./tracks.js";
import { A as atlas, LAYERS as mapLayers, atlasOn, closeAtlas, openAtlas, select as mapSelect, selectTrack as mapTrack, pick as mapTap, sheetHtml, zoomBy as mapZoom } from "./ui/atlas.js";
import "./world/terrain.js";
import { EL as EPIC, epicDrawn, epicFrame, epicInfo, epicReady, epicWooded } from "./world/epicland.js";
import * as epic from "./world/epic.js";
import * as finds from "./finds.js";
import * as sights from "./world/sights.js";
import { SL, sightsFrame, sightsInfo, sightsReady } from "./world/sightland.js";
import { LIFE, pointOf } from "./life/creatures.js";
import { SEALIFE, openSeaFrame, shiftSeaLife } from "./life/opensea.js";
import { flyfishFrame, shiftFlyfish } from "./life/flyfishview.js";
import * as CREATURES from "./data/creatures.js";
import { nearbyFrame, views as nearbyViews } from "./life/nearby.js";
import { LOUD, VOICES, call, choirFrame, forestFrame, freshVoices, voicesFrame } from "./life/voices.js";
import { epicNear } from "./world/airfield.js";
import { lakeMirrorFrame, lakeMirrorNow, lakeTry } from "./render/lakemirror.js";
import { freshWaterVoice, waterSound, watersFrame } from "./render/inland.js";
import { atHome, frame as wframe, frameFor, frameNo, globalOf, mapPoint, mapTurn, setFrame, toHome } from "./world/origin.js";
import { FD, fieldsFrame, fieldsInfo, findPlace, live, placeFor, placeOf, rebuildField, wantGateway } from "./world/fields.js";
import * as sites from "./world/sites.js";
import { SCAN, scanFrame, sunPast } from "./world/scanground.js";
import { SURF as SCANS } from "./render/surfaces.js";
import { shapesFrame } from "./render/shapes.js";
import { GC, groundCoverClumps, groundCoverFrame, groundCoverInfo, setGroundCover } from "./world/groundcover.js";
import { BF, biomeFloraHomeItems } from "./world/biomeflora.js";
import { ST as STREAM, drawStreamShore, drawnTiles, resetStream, setStreamDebug, setStreamOn, setStreamWorkers, streamFrame, streamIdle, streamInfo, tileArrays } from "./world/stream.js";
import { curveOff, curveOn, curveU, dropAt } from "./render/curve.js";
import { FLOATS, SEA } from "./data/sea.js";
import * as wavesMod from "./world/waves.js";
import { CURVE, TIERS as STREAM_TIERS } from "./data/terrain.js";
import { homeFrame, localFrame, RADIUS } from "./world/planet.js";
import { heightAt, surfaceAt as streamedAt } from "./world/height.js";
import { biomeAt, familyAt } from "./world/biome.js";
import { FAMILIES } from "./data/biomes.js";
import { noiseBurst, seaSound, useContext } from "./audio.js";
import "./ui/map.js";
import { flyNow, openFly, starts, syncPicker } from "./ui/freefly.js";
import { full, tier, tierOf } from "./render/tier.js";
import { PIPES } from "./render/engine.js";
import { active, board, challengeStep, leaveChallenge, run, startChallenge } from "./run.js";
import { recordLine, recorder } from "./recording.js";
import { challengeLine } from "./ui/challenges.js";
import { courseFrame } from "./render/course.js";
import { COVER, coverFrame } from "./ui/loading.js";
import { titleCovers, titleFrame, titleGone, titleReady } from "./ui/title.js";
import { netFrame, netInfo } from "./net/ui.js";
import { VIEW_LIMIT, viewInfo } from "./net/view.js";

// ---------- render loop ----------
export { camF };
export const _c = new V3(), _l = new V3();   // scratch vectors (the hangar camera uses them)
const _pm = new THREE.Matrix4(), _pp = new V3(), _pq = new Q(), _ps = new V3();
// the plane's moving parts this frame (plane/aircraft.js poseAircraft)
const POSE = { flap: 0, ailL: 0, ailR: 0, elev: 0, rud: 0, spoil: 0, comp: [0, 0, 0], roll: 0, spin: 0, blur: 0, strobe: false, beacon: false, lamps: 0, gear: 1, wrud: 0, fold: 0, furl: 0 };
let last = performance.now(), cloudsPlaced = false, panelT = 0;
// the frame, timed for the stats readout (and for tests/perf.js, which collects every frame's numbers in PERF.log:
// when, the frame's time, the part of it in renderer.render(), draw calls, triangles, pixel ratio)
const PERF = { log: null, draw: 0 };
// ---------- the floating origin (world/origin.js) ----------
// Everything that holds a position in the frame, carried into frame F in one place: the aircraft (its position, and
// its velocity and attitude turned by the frames' turn there), the drawn pose, the camera, the particles, the
// replay's recording, the clouds and showers, the take-off and landing measures, the wind's direction. The tracks
// and discoveries are kept in the home frame anyway (tick.js converts), and the streamed tiles place themselves.
const _turn = new Q(), _upv = new V3(0, 1, 0);
export function reanchor(F) {
    const A = wframe, turn = mapTurn(A, F, st.pos.x, st.pos.z);
    _turn.setFromAxisAngle(_upv, turn);
    const mp = v => { const p = mapPoint(A, F, v.x, v.z); v.x = p.x; v.z = p.z; return v; };
    const _seaAt = { x: st.pos.x, z: st.pos.z };
    mp(st.pos); st.vel.applyQuaternion(_turn); st.q.premultiply(_turn);
    remapPose(mp, _turn);
    mp(camera.position); camera.quaternion.premultiply(_turn); camera.updateMatrixWorld(); camF.applyQuaternion(_turn);
    shiftDust(mp, _turn); shiftSpray(mp, _turn); shiftSplash(mp, _turn); shiftWake(mp, _turn); shiftSlalom(mp, _turn); shiftCrash(mp, _turn); shiftRec(mp, _turn);
    for (const c of clouds) mp(c.position);
    CF.dirty = true;
    for (const c of wx.cells) { const p = mapPoint(A, F, c.x, c.z); c.x = p.x; c.z = p.z; }
    for (const k of ["from", "lift", "td"]) if (meas[k]) mp(meas[k]);
    // the sea's waves round the aircraft carry on unbroken into the new frame (world/seastate.js)
    seaBefore(_seaAt.x, _seaAt.z);
    setWind({ ...wind, from: wind.from - turn });
    syncSea(wind, wx.kind, wx.gust); seaAfter(st.pos.x, st.pos.z); shiftSeaFx(mp);
    setFrame(F);
    shiftSeaLife(A, F, turn);
    shiftFlyfish((x, z) => mapPoint(A, F, x, z), turn);
    SHORE.dirty = true;
}
// is a built (authored) island within km of home-frame point (x, z)?
const nearAuthored = (x, z, km) => land.some(is => Math.hypot(is.x - x, is.z - z) < km * 1000);
function followOrigin() { const F = frameFor(st.pos.x, st.pos.z, nearAuthored); if (F) reanchor(F); }
// Far from home the authored world (in the home frame) is not where the frame says: it is hidden while the view is
// drawn. What is kept: lights, the sky, the sea, the aircraft, clouds and weather, particles, the streamed tiles.
const KEEP = new Set();
function hideAuthored() {
    if (atHome()) return null;
    if (!KEEP.size) [sky, sea, floor, plane, sun, sun.target, landLight.target, deck, ...clouds, ...shafts, rain].forEach(o => KEEP.add(o));
    const hid = [];
    for (const o of scene.children) if (o.visible && !o.isLight && !o.isSprite && !KEEP.has(o) && !o.userData.stream && !o.userData.air && !o.userData.everywhere && !o.userData.groundCover && o !== rp.ghost) { o.visible = false; hid.push(o); }
    return hid;
}
let shoreT = -1, seaT = 0;
// the streamed tiles draw their heights into the shore map too, so the generated coasts get their shallows and surf
SHORE.extra.push(drawStreamShore);
const showAuthored = hid => { if (hid) for (const o of hid) o.visible = true; };
// how far the view reaches: to where the haze hides all, at least 30 km, at most the tier's streamed view; the haze
// is never so thin that the end of that view shows (1 − e^−(2.15)² ≈ 99% haze there)
function farView() {
    const T = tierOf(STREAM_TIERS, "terrain"), reach = STREAM.on ? T.view : 30000;
    fogDensity.value = Math.max(fogDensity.value, 2.15 / reach);
    const far = clamp(2.3 / fogDensity.value, 30000, reach);
    if (Math.abs(far - camera.far) > camera.far * 0.02) { camera.far = far; camera.updateProjectionMatrix(); }
    seaReach(Math.max(30000, camera.far * 1.05));
}
// The aircraft on the water or low over it, from the same sea: the floats' wake (a trail of foam that widens behind,
// stronger the faster) and the spray off their bows, flung up where they meet the waves; and the air a low pass
// blows down onto the water (the propeller's wash now; a rotor's downwash would call seaRing and seaTrail the same).
let lowTip = 0; // the side of the wing tip that runs low over the water (1, -1), 0: none
let floatSide = 1, sprayAcc = 0, heardT = 0, coast = 0;
const _sp = new V3(), _sf = new V3(), _sr = new V3(), _sv2 = new V3();
// What the sea sounds like from the camera: surf where a coast is near (land and water both within 160 m), louder
// the higher the breakers stand; the wash of the open sea's waves, by their height; both only near the surface.
// And the floats: water rushing along them, and the slap of each wave they meet.
function seaSoundFrame(dt) {
    const c = camera.position, low = 1 - smooth(8, 150, c.y);
    heardT -= dt;
    if (heardT <= 0 && low > 0) {
        heardT = 0.4;
        let landN = 0;
        for (let k = 0; k < 8; k++) { const r = k < 4 ? 60 : 160, a = k * Math.PI / 2 + (k < 4 ? 0 : 0.8); if (groundAt(c.x + Math.sin(a) * r, c.z + Math.cos(a) * r) > 0.2) landN++; }
        coast = landN > 0 && landN < 8 ? 1 : 0;
    }
    const flying = state === "fly", beat = 0.75 + 0.25 * Math.sin(seaT * 0.9) * Math.sin(seaT * 0.37 + 1);
    const surf = flying ? low * beat * Math.min(1, coast * (0.25 + 1.5 * SEAS.surfH) + 0.5 * Math.min(1, SEAS.hs / 1.2)) : 0;
    seaSound(surf, flying && st.afloat ? smooth(1.5, 20, Math.hypot(st.vel.x, st.vel.z)) : 0);
    if (st.slap > 1) { if (flying) noiseBurst(0.22, Math.min(0.32, 0.045 * st.slap), 420); }
    st.slap = 0;
}
function waterFrame(dt) {
    // (over a lake on an authored island: its level)
    const lake = state === "fly" ? freshLevel(st.pos.x, st.pos.z) : null;
    // the line where a floating hull meets the water, at the height the water is drawn (Balanced's sea is flat)
    if (SP.hull && st.afloat && !st.wheels && state === "fly") {
        const h = lake !== null ? () => lake : seaDetail().moved ? (x, z) => seaHeight(groundAt, x, z, seaT) : () => 0;
        lineFrame(st.pos, _sr.set(1, 0, 0).applyQuaternion(st.q), _sv2.set(0, 1, 0).applyQuaternion(st.q), h, Math.hypot(st.vel.x, st.vel.z), SP.hull.spray, seaT, fxNow().ao);
    } else if (state !== "paused") noLine();
    if (state !== "fly" || (lake === null && (st.pos.y > 30 || groundAt(st.pos.x, st.pos.z) >= 0))) return;
    const { pos, vel, q } = st, V = Math.hypot(vel.x, vel.z);
    _sf.set(0, 0, -1).applyQuaternion(q);
    if (SP.hull && st.wheels === 0) hullSpray(dt, pos, q, SP.hull.spray, V, st.afloat ? 0.6 + 0.1 * st.afloat : 0, lake !== null ? lake : seaHeight(groundAt, pos.x, pos.z, seaT), seaT); else noSpray();
    if (st.afloat && SP.hull) {
        // the hull: a wake that narrows as it climbs onto the step; the bow throws water aside while it ploughs, and
        // planing it leaves two flat sheets from the chines at the step
        const Y = SP.hull.spray, k = smooth(Y.v[0], Y.v[1], V), h = lake !== null ? lake : seaHeight(groundAt, pos.x, pos.z, seaT);
        if (V > 0.8) seaTrail("plane", pos.x - _sf.x * (0.4 + 1.4 * k), pos.z - _sf.z * (0.4 + 1.4 * k), 1.7 - 0.7 * k, clamp(0.3 * V, 0.35, 1.9), 0.35 + 0.65 * smooth(1, 9, V), { v: V, line: { side: 0, wide: LINES.hull, grow: LINES.wide[1], fade: LINES.fade, s: smooth(LINES.v[0], LINES.v[1], V) } });
        // a few drops torn off the sheets (plane/spray.js), thrown further
        _sr.set(1, 0, 0).applyQuaternion(q);
        sprayAcc += dt * (V > 4 && st.wheels === 0 ? 4 + 9 * k : 0);
        while (sprayAcc >= 1) {
            sprayAcc -= 1;
            const s = Math.random() < 0.5 ? -1 : 1, a = Y.plough, b = Y.plane, r = Math.random();
            _sp.set(s * (a[0] + (b[0] - a[0]) * k + 0.4), 0, a[2] + (b[2] - a[2]) * k + 0.8 + r).applyQuaternion(q).add(pos); _sp.y = h + 0.2;
            _sv2.copy(_sr).multiplyScalar(s * (0.8 + 0.2 * V) * (0.6 + 0.6 * r)); _sv2.x += vel.x * 0.3; _sv2.z += vel.z * 0.3; _sv2.y = 0.8 + 0.06 * V;
            throwSplash(_sp, _sv2, 0.14 + 0.16 * k, 1.6, 0.45, h);
        }
    } else if (st.afloat) {
        const k = smooth(FLOATS.spray[0], FLOATS.spray[1], V), h = lake !== null ? lake : seaHeight(groundAt, pos.x, pos.z, seaT);
        // (and behind them their torn foam: render/wakestrip.js)
        if (V > LINES.v[0]) wakeAt(pos.x - _sf.x * 2.2, pos.z - _sf.z * 2.2, lake !== null ? lake : 0, lake === null && seaDetail().moved ? 1 : 0, WAKE.strong[0] + WAKE.strong[1] * k, WAKE.fade[0] + (WAKE.fade[1] - WAKE.fade[0]) * k, V);
        // spray: what each float throws, by its speed (data/touch.js FLOAT_SPRAY)
        const F = FLOAT_SPRAY, fast = smooth(F.sheet.v[0], F.sheet.v[1], V), faster = smooth(F.flat.v[0], F.flat.v[1], V), mixed = key => {
            const a = F.low[key], b = F.sheet[key], c = F.flat[key], ab = a + (b - a) * fast; return ab + (c - ab) * faster;
        };
        const from = F.low.at.map((a, n) => { const ab = a + (F.sheet.at[n] - a) * fast; return ab + (F.flat.at[n] - ab) * faster; });
        sprayAcc += dt * (V > F.low.v[0] ? 2 * mixed("throws") * smooth(F.low.v[0], F.low.v[1], V) : 0);
        while (sprayAcc >= 1) {
            sprayAcc -= 1;
            const s = (floatSide = -floatSide), keep = mixed("keep"), out = s * mixed("out") * (0.6 + 0.8 * Math.random());
            _sp.set(s * (FLOATS.x + 0.25), FLOATS.y + 0.25, from[0] + (from[1] - from[0]) * Math.random()).applyQuaternion(q).add(pos); _sp.y = Math.max(_sp.y, h + 0.1);
            _sr.set(1, 0, 0).applyQuaternion(q); _sv2.set(vel.x * keep + _sr.x * out, mixed("up") * (0.6 + 0.6 * Math.random()), vel.z * keep + _sr.z * out);
            throwSplash(_sp, _sv2, mixed("half"), mixed("long"), mixed("life"), h);
        }
    } else if (lake === null && pos.y < 18 && V > 12 && !st.inWater) {
        // a low pass: the air pressed down ruffles a wide strip behind, more the lower it is. Banked with a wing tip near the
        // water, a narrow streak runs under that tip instead; and a tip that cuts a wave throws it up (physics.js brush)
        _sp.set(5.1 * SP.span, 0.7, 0.5).applyQuaternion(q); _sr.set(-5.1 * SP.span, 0.7, 0.5).applyQuaternion(q);
        const side = _sp.y < _sr.y ? 1 : -1, t = side > 0 ? _sp : _sr, low = t.y; t.add(pos);
        const sea = seaHeight(groundAt, t.x, t.z, seaT), over = t.y - sea, cut = st.tipT > 0 && st.tipClear < 0.02;
        const was = lowTip; lowTip = cut || low < -1 && over < (was ? 3.6 : 2.4) ? side : 0;
        if (lowTip) {
            if (was !== lowTip) seaTrailBreak(t.x, t.z);
            seaTrail(cut ? "plane" : "wash", t.x, t.z, cut ? 0.7 : 1.1, 1.3, cut ? 1 : 0.85 * clamp(1 - over / 4.5, 0, 1), { v: V });
            sprayAcc += cut ? dt * 90 : 0;
            while (sprayAcc >= 1) {
                sprayAcc -= 1; const r = Math.random();
                _sv2.set(vel.x * (0.25 + 0.3 * r) + (Math.random() - 0.5) * 6, 2 + 0.09 * V * (0.5 + r), vel.z * (0.25 + 0.3 * r) + (Math.random() - 0.5) * 6); _sf.copy(t); _sf.y = sea + 0.15;
                throwSplash(_sf, _sv2, 0.25 + 0.2 * r, 1.6, 0.7, sea);
            }
        } else {
            const s = (1 - (pos.y - seaHeight(groundAt, pos.x, pos.z, seaT)) / 15) * (0.6 + 0.4 * st.rpm), x = pos.x - _sf.x * 3, z = pos.z - _sf.z * 3;
            if (was) seaTrailBreak(x, z);
            if (s > 0.1) seaTrail("wash", x, z, 3.2, 1.3, Math.min(1, s), { v: V });
        }
    }
}
// one throw of water (data/touch.js FLOAT_SPRAY): from p, going at v; half: a piece's half height, long: how many times as
// long, life (s), level: the water's height. Pieces for its body, fine drops flung past its edge, a little mist
function throwSplash(p, v, half, long, life, level) {
    const F = FLOAT_SPRAY, share = tierOf(TOUCH_TIERS, "touch").share, r = () => Math.random() - 0.5, between = a => a[0] + (a[1] - a[0]) * Math.random();
    for (let i = Math.max(1, Math.round(F.pieces * share)); i > 0; i--)
        splashOne(p.x + r() * half, p.y + r() * half * 0.5, p.z + r() * half, v.x * (0.9 + 0.2 * Math.random()) + r(), v.y * (0.7 + 0.6 * Math.random()), v.z * (0.9 + 0.2 * Math.random()) + r(),
            half * (0.7 + 0.6 * Math.random()), half * 0.9, long, life * (0.8 + 0.4 * Math.random()), F.thick, level, Math.random() * 0.05);
    for (let i = Math.round(F.drops * share); i > 0; i--)
        sprayOne(p.x + r() * 0.5, p.y + r() * 0.2, p.z + r() * 0.5, v.x * (0.85 + 0.3 * Math.random()) + r() * 2.5, v.y * (0.7 + 0.8 * Math.random()) + r(), v.z * (0.85 + 0.3 * Math.random()) + r() * 2.5,
            between(F.drop), 0.003, life * (0.7 + 0.8 * Math.random()), 0.6, 0.95, false, level, Math.random() * 0.04);
    sprayOne(p.x, p.y + half, p.z, v.x * 0.7, v.y * 0.4, v.z * 0.7, half, half * 2.5, life * 1.6, 1.6, F.mist, false, level, 0, 8);
}
function frame(now) {
    const t0 = performance.now();
    gpuBegin();
    frame0(now);
    gpuEnd();
    const cpu = performance.now() - t0;
    autoTest(cpu);
    statsFrame(now, cpu);
    if (PERF.log) { const r = renderer.info.render; PERF.log.push(now, cpu, PERF.draw, r.drawCalls, r.triangles, renderer.getPixelRatio()); }
}
// Auto's test (render/quality.js), behind the menu or the pause card, once the view is all there
function autoTest(cpu) {
    if ((state !== "menu" && state !== "paused") || !autoWanted() || $("pLoad").classList.contains("on") || sceneryState().pending) return;
    const r = autoFrame(Math.min(0.25, (performance.now() - autoT) / 1000), cpu); autoT = performance.now();
    if (r) changeTier(() => { save.gfxAuto = r; });
}
let autoT = 0;
function frame0(now) {
    fitView();
    // (never backwards: the tests' clock can be ahead of the browser's)
    const dt = Math.max(0, Math.min(0.05, (now - last) / 1000)); last = now;
    pollInput(dt);
    if (COVER.pressed) return;
    // the map covers the screen: nothing behind it is drawn (the game is paused or in the hub then)
    if (atlasOn()) return;
    if (!coverFrame(now) && state === "fly") { gameTick(dt); recTick(dt); }
    if (state === "menu" && !$("pLoad").classList.contains("on")) titleFrame(now); else titleGone();
    // (the cover has just been put up: it gets on screen before the frame that may take long)
    if (COVER.skip) { COVER.skip = false; return; }
    if (state !== "hangar") followOrigin();
    if (state === "fly" && (devMode() || FREE)) devmode.landFrame(toHome(st.pos.x, st.pos.z), dt);
    if (state === "fly" || state === "replay") adaptQuality(dt);
    if (state === "hangar") { hangarFrame(dt); return; }
    if (state === "menu" && !land.length) { refreshLand(); spawnOn(islandOf(save.at)); dressPlane(); }
    if (!cloudsPlaced) { clouds.forEach(c => placeCloud(c, st.pos.x, st.pos.z, false)); cloudsPlaced = true; }

    // the plane, the cameras and the shadow box follow the drawn pose (between physics steps), not the physics itself; after a crash the wreck
    crashFrame(dt, state !== "replay", seaT);
    const P = drawnPose(state === "fly" || state === "paused"), pos = CRASH.on && state === "crashed" ? CRASH.focus : P.pos, q = P.q;
    plane.position.copy(pos); plane.quaternion.copy(q); carryLamp();
    if (!CRASH.on && (state === "fly" || state === "menu" || state === "paused")) readyFrame();
    // the blades fade into a blurred disc as the propeller speeds up
    const ps = st.furl > 0.02 ? 0 : state === "fly" && st.fuel > 0 ? 8 + st.rpm * 40 : st.ias * 0.3, blur = smooth(9, 22, ps);
    discMat.opacity = blur * 0.85; discMat.visible = blur > 0;   // (a clear disc would still cost its draws)
    const tt = now / 1000;
    // control surfaces, gear legs on their springs, wheels rolling, propellers, strobes and beacon, the lamps' glow
    const S = POSE;
    S.flap = st.flapPos * 0.28; S.ailL = ctl.a * 0.35; S.ailR = -ctl.a * 0.35; S.elev = -clamp(ctl.e + st.trim, -1, 1) * 0.35;
    S.rud = ctl.r * 0.4; S.brk = st.spoilPos; S.spoil = -Math.min(1, st.spoilPos + st.appr * 0.6) * 0.9;   // (a jet's brakes stand out by themselves on the approach)
    for (let i = 0; i < 3; i++) S.comp[i] = Math.min(0.32, WHEELS[i].comp);
    S.gear = st.gear; S.wrud = st.wrud; S.thr = st.thr;
    _f.set(0, 0, -1).applyQuaternion(q); S.roll = st.vel.dot(_f);
    S.spin = ps; S.blur = blur; S.furl = st.furl;
    S.strobe = tt % 1.3 < 0.05 || (tt % 1.3 > 0.14 && tt % 1.3 < 0.19); S.beacon = tt % 1.1 < 0.16;
    S.lamps = clamp(LAMP.level / (3 * LIGHT_UNIT), 0, 1);
    poseAircraft(S, state === "paused" ? 0 : dt);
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
    // (a camera of the tests' own: tests/shots.js)
    const free = window.__sky.freeCam;
    if (free) { camera.position.copy(free.pos); camera.up.set(0, 1, 0); camera.lookAt(free.at); if (free.fov && camera.fov !== free.fov) { camera.fov = free.fov; camera.updateProjectionMatrix(); } camera.getWorldDirection(camF); }
    plane.visible = state !== "crashed" && !CRASH.on;
    const seated = cam.mode === "cockpit" && state !== "crashed" && state !== "menu" && state !== "replay";
    showCockpit(seated);
    if (seated) _r.set(1, 0, 0).applyQuaternion(q);
    cockpitFrame(AIR.rig, seated, seated ? readings(st, ctl, SP.cap, st.ias * 1.944, st.pos.y * 3.28, st.vel.y * 196.85, Math.asin(clamp(_f.y, -1, 1)), Math.atan2(-_r.y, _u.y), Math.atan2(_f.x, -_f.z), dt) : null);

    sky.position.copy(camera.position);
    sea.position.x = floor.position.x = camera.position.x; sea.position.z = floor.position.z = camera.position.z;
    texOrigin.set(Math.round(camera.position.x / 4096) * 4096, Math.round(camera.position.z / 4096) * 4096);
    // the sea: the state for this wind and weather, at the flight's own time (the floats ride the waves drawn: in
    // flight the last step's, less what the drawn pose lags; frozen while paused; running on by itself otherwise)
    syncSea(wind, wx.kind, wx.gust);
    seaT = state === "fly" ? st.t - (1 - stepAcc) * STEP : state === "paused" ? seaT : seaT + dt;
    seaFrame(SEAS, seaT);
    seaFxFrame(state === "paused" ? 0 : dt, wx.cells, 1);
    // (and, at most twice a second, when streamed tiles at the coast have come in: STREAM.shoreDirty)
    if (STREAM.shoreDirty && Math.abs(tt - shoreT) > 0.5) { SHORE.dirty = true; STREAM.shoreDirty = false; }
    if (shoreDue(camera.position.x, camera.position.z, tt)) {
        shoreT = tt; const hid = hideAuthored(); drawShore(camera.position.x, camera.position.z, tt); showAuthored(hid); }
    shelfFrame(camera.position.x, camera.position.z);
    // the shadow box follows the plane, shifted towards what the camera sees
    placeSunShadow(_sv.copy(pos).addScaledVector(camF, state === "menu" ? 0 : 14), LIGHT);
    shapesFrame();
    cascadeFrame(camera, pos.y - Math.max(0, groundAt(pos.x, pos.z)) < 260);
    for (const c of clouds) {
        if (c.userData.cell) continue;
        c.position.x += dt * wx.drift.x; c.position.z += dt * wx.drift.z;
        if (Math.hypot(c.position.x - st.pos.x, c.position.z - st.pos.z) > 7200) placeCloud(c, st.pos.x, st.pos.z, true);
    }
    weatherFrame(state === "fly" || state === "menu" ? dt : 0, tt);
    farView();
    const t = live(target());
    if (appr.n !== t.n) setAppr({ n: t.n, s: landingSense(t, st.pos.x, st.pos.z) });
    {
        const rw = t.rw, Lx = rw.dx * appr.s, Lz = rw.dz * appr.s, h = rw.len / 2;
        // the beams mark a strip the pilot has seen: none over a place known only by rumour (src/discovery.js)
        const seen = level(save, t.id) >= SIGHTED;
        placeBeams(camera.position, [[rw.x - Lx * h, rw.z - Lz * h], [rw.x + Lx * h, rw.z + Lz * h]], seen && save.beams !== false && !active());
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
            // the Blender lenses stay in their housings (world/airfield.js), growing with distance; the procedural
            // lights spread apart as they grow, so the four stay apart down to a pixel each
            _pm.compose(_pp.set(-(p.hw + 8 + k * 6 * (p.q !== undefined ? 1 : s)), p.y ?? 0.7, p.z), p.q || _pq, _ps.setScalar(p.q !== undefined ? Math.min(s, 3) : s));
            p.inst.setMatrixAt(p.base + k, _pm); p.inst.setColorAt(p.base + k, ang > [3.5, 3.17, 2.83, 2.5][k] ? PAPI_W : PAPI_R);
        }
        p.inst.instanceMatrix.needsUpdate = true; p.inst.instanceColor.needsUpdate = true;
    }
    const wet = state === "paused" ? 0 : dt;
    splashFrame(wet, FLOAT_SPRAY.cap[full("touch") ? "high" : "balanced"], st.vel); wakeFrame(wet);
    waterFrame(wet); splashSend(); seaSoundFrame(dt);
    touchFrame(state === "paused" ? 0 : dt, state, (x, z) => freshLevel(x, z) ?? seaHeight(groundAt, x, z, seaT));
    vegFrame(land, camera.position.x, camera.position.z);
    if (state !== "hangar") fieldsFrame(st.pos, camera.position);
    scanFrame(dt, rainAt(camera.position.x, camera.position.y, camera.position.z).k, wx.grey > 0.4 ? 0.5 : 0);
    if (EPIC.views.size) wantScenery();
    sceneryFrame(camera.position, tt);
    // the authored islands (world/epicland.js), and their strips once one is near
    epicFrame(camera.position, tt, state === "paused" ? 0 : dt, state !== "crashed" && !COVER.on && (state !== "fly" || st.parked), st.q);   // (not while a wreck is burning in view, nor while a flight is being made ready)
    // the places to come upon and the shores' small life (world/sightland.js)
    sightsFrame(camera.position, state === "hangar" ? null : { x: st.pos.x, y: st.pos.y, z: st.pos.z, v: st.vel.length() }, state === "paused" ? 0 : dt);
    openSeaFrame(camera.position, state === "paused" ? 0 : dt, seaT);
    flyfishFrame(camera.position, state === "paused" ? 0 : dt);
    nearbyFrame(camera.position, state === "paused" ? 0 : dt);
    // (not of those only made ready from afar)
    { const near = [...EPIC.views.values()].filter(V => V.within).map(V => V.isle.key); if (near.length !== epicNear.size || near.some(k => !epicNear.has(k))) { epicNear.clear(); for (const k of near) epicNear.add(k); refreshLand(); } }
    // the others, when flying together (net/ui.js)
    netFrame();
    if (msgT > 0) { setMsgT(msgT - (dt)); if (msgT <= 0) $("msg").style.opacity = 0; }
    if (state === "fly" || state === "crashed") hud(dt);
    recordLine(dt, state === "fly" && !active());
    if (active()) { challengeLine(); courseFrame(run.R); }
    // the streamed terrain for this view, then the view, bent by the planet's curve
    camera.updateMatrixWorld();
    streamFrame(camera.position, st.vel);
    // the grass and flowers round the camera (world/groundcover.js)
    groundCoverFrame(camera.position, windV, state === "fly" ? 1.5 : 3, state === "fly" ? st.vel : null);
    const hid = hideAuthored();
    curveOn(camera.position);
    const r0 = performance.now();
    EYE_T.dt = dt;
    // (behind the title screen's pictures the view is drawn only now and then, unless something is on its way)
    const menuUp = state === "menu" && $("pMenu").classList.contains("on"), loading = state === "menu" && $("pLoad").classList.contains("on");
    if (!((menuUp || loading) && titleCovers(PIPES.pending > 0 || sceneryState().pending > 0, loading))) { lakeMirrorFrame(dt, state !== "hangar"); drawFrame(scene, camera); }
    PERF.draw = performance.now() - r0;
    curveOff();
    showAuthored(hid);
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
setCloudGround(groundAt);
fitView();
addEventListener("resize", fitView);
document.addEventListener("visibilitychange", () => { if (document.hidden) pauseGame(); });
// The loading screen, until the files the game waits for (assets/manifest.json) are in, failed or late; then the
// menu, unless something (a test) has already moved on. ready never fails.
{ const id = AC[save.plane] ? save.plane : "runner"; loadFirst([modelId(id), modelId(id, 1), `${modelId(id)}.waterline`]); }
// (the loading screen's bar, index.html: the game's code is in, the files next)
const boot = window.__boot;
boot.at(0.55, 0.65, "Warming the engine…");
const ready = loadAssets(L => {
    if (L.total) boot.at(0.55 + 0.15 * L.done / L.total, 0.72, "Fetching the islands…");
}).then(() => {
    // the aircraft you fly is worth the wait (at most FIRST_MS more): the menu shows it parked, in the authored model
    const id = AC[save.plane] ? save.plane : "runner";
    if (rigFor(id)) return;
    boot.at(0.7, 0.9, "Rolling out your aircraft…");
    return Promise.race([wantModels(id), new Promise(ok => setTimeout(ok, FIRST_MS))]);
}).then(() => {
    boot.at(0.92, 1, "Painting the islands…");
    // (the words get on screen before the first look at the scene, which takes a while; not by requestAnimationFrame,
    // which the tests hold for the game's frames)
    return new Promise(ok => { const later = () => setTimeout(ok, 0); $("loadbar").animate(null, 1).finished.then(later, later); setTimeout(ok, 100); });
}).then(titleReady).then(() => { if ($("pLoad").classList.contains("on")) show("pMenu"); });
// for tests: how many objects the renderer drew while fn ran (every pass: the shadow map, the view, the post chain),
// split by kind. It is this count, not renderer.info's draw calls (which on WebGPU read every copy in a BatchedMesh as
// a draw), that costs the CPU time on a phone.
function objectsIn(fn) {
    const f = renderer._renderObjectDirect, by = {};
    let n = 0;
    renderer._renderObjectDirect = function (object, ...rest) {
        n++; const k = object.isSkinnedMesh ? "skinned" : object.isBatchedMesh ? "batched" : object.isInstancedMesh ? "instanced" : object.isSprite ? "sprite" : "mesh";
        by[k] = (by[k] || 0) + 1;
        return f.call(this, object, ...rest);
    };
    try { fn(); } finally { renderer._renderObjectDirect = f; }
    return { n, by };
}
window.__sky = {
    pipes: PIPES, lakeMirror: lakeMirrorNow, lakeTry,   // (render/engine.js: sync, gone)
    challenges: { run, start: startChallenge, leave: leaveChallenge, board, step: challengeStep }, recorder,
    // the sea (world/waves.js, world/seastate.js, render/sea.js): the state now, the model, the surface's height at a
    // point (at the sea's time now, or t), what disturbs it, the shore map and the water's detail as drawn
    sea: { SEAS, SEA, FLOATS, waves: wavesMod, sync: () => syncSea(wind, wx.kind, wx.gust), height: (x, z, t = seaT) => seaHeight(groundAt, x, z, t), get t() { return seaT; }, detail: seaDetail, line: lineNow, lineStep: () => waterFrame(0), frame: (t = seaT) => seaFrame(SEAS, t), fx: seaFx, trail: seaTrail, ring: seaRing, forget: forgetNear, SHORE, seaU, sunDir },
    // free flying (src/mode.js): whether it is on, and its chooser
    FREE, free: { starts, flyNow, open: openFly, sync: syncPicker },
    net: { info: netInfo, view: viewInfo, limit: VIEW_LIMIT }, crash: { info: crashInfo, frame: crashFrame, CRASH }, AQ, AT, GPU, tier, tierOf, pickTier, hud, objectsIn, groundFiles, propsAtlas, adaptQuality, startReplay, endReplay, REC, recTick, set state(v) { setState(v); }, get rp() { return rp; }, mis, AC, spec, sideLimit, stallV, get SP() { return SP; }, EASY, landH, rwElevAt, refreshLand, get clock() { return clock; }, set clock(h) { setClock(h); applySky(true); }, sunAt, SKY, sun, landLight, rwGlowMat, isNight, applySky, st, WHEELS, chtTarget, CHT, wx, WEATHER, setWeather, forecast, airAt, rainAt, visKm, clouds, deck, CF, VC, SC, SHADOWS, SKYLIGHT, skyLUT, SUN, surfaceAt, SURF, get land() { return land; }, keys, stick, ctl, tick: dt => gameTick(dt), setWind(spd, from = 0) { setWind({ from, spd }); }, physics, get save() { return save; }, island, groundAt, runEstimate, rotateKt, approachKt, meas, flight, get pick() { return pick; },
    // deliveries (world/delivery.js): the module's functions as they are (difficulty, payFor, destinations on a given
    // save), and here/go/load/clear/suggest/max: the hub's actions (ops.js) on the live save at the strip the plane is on
    delivery: Object.assign({}, delivery, { here: () => delivery.destinations(save, islandOf(save.at)), go: id => setDest(islandOf(save.at), id), load: n => setLoad(islandOf(save.at), n), clear: () => clearDest(), suggest: () => suggestLoad(islandOf(save.at)), max: () => maxLoad() }),
    // airstrip ownership and repositioning (src/bases.js): the rules as they are, on any save; move(to): the hub's
    // Reposition from the strip the plane is on (the game's own: refused unless the hub is open there)
    bases: Object.assign({}, bases, { move: to => reposition(islandOf(save.at), to) }),
    hub: { open(n = save.at, tab = "missions") { openHub(typeof n === "number" ? island(n) : islandOf(n), tab); }, park() { parkFromHub(islandOf(save.at)); }, parkedOn, get tab() { return htab; }, AREAS }, get state() { return state; }, respawn() { if (state === "hangar") leaveHangar(); spawnOn(islandOf(save.at)); setState("fly"); show(null); }, arrive(n = save.at) { arrive(typeof n === "number" ? island(n) : islandOf(n)); }, get arrival() { return arrival; }, islandOf, reach, dress: lv => dressPlane(lv), get appr() { return appr; }, ready, getAsset, whenAsset, loading, saves, drawnPose, PERF,
    // the trees and the great animals as the aircraft meets them (src/solids.js)
    solids: { NEAR, near: solidsNear, name: solidName, pointOf },
    // cameras, control profiles and input (step 1b); the flaps and brakes that work themselves (ui/auto.js)
    auto, autoReset,
    target, cam, CAM_ORDER, setCam, cycleCam, lookBy, lookRelease, director, directorNext, PROFILES, pad, tilt, tiltAngles, shape, shape2, applyLayout, currentLayout, startEdit, stopEdit, openSettings, settingsTab, syncToggles,
    plane, cockpit, bake, unbake, SYSTEMS, registerSystem, haptics,
    // the authored aircraft and the post-processing (step 4a)
    cycleGear, gearStep, gearWanted, gearWrong, hullReset, HULLS, fits, foldWings, folding, boat, jetBody, likeness, spraying, wheelAt, touch: { TOUCH, now: dustNow, kind: groundKind, spray: sprayNow },
    risingAt, AIR, rigFor, lodFor, wantModels, modelRoot, dressRig, REST, POST, fxNow, applyPost, applyGfx, poseAircraft,
    // the authored islands (world/epic.js, world/epicland.js)
    camera, epic: Object.assign({}, epic, { EL: EPIC, info: epicInfo, ready: epicReady, drawn: epicDrawn, wooded: epicWooded, sound: waterSound }), finds, life: LIFE, nearby: nearbyViews, sealife: SEALIFE, creatureData: CREATURES, voices: VOICES,
    // the islands' sounds, played into a context of the caller's (tests/listen.js)
    sound: { useContext(c) { freshVoices(); freshWaterVoice(); return useContext(c); }, LOUD, call, choirFrame, forestFrame, voicesFrame, watersFrame },
    // the island scenery from assets/env (step 4b)
    plantMatch, sceneryReady, sceneryState,
    // the scanned surfaces and the land's shade (render/surfaces.js, world/scanground.js)
    SCAN, SCANS, sunPast,
    // the exploration map (Release 2): the discovery rules, the flight log, and the map itself
    meet, discovery, tracks, legText, teleportAir, teleportStrip, devmode, atlas, map: { open: openAtlas, close: closeAtlas, hub: (tab = {}) => openHubMap(islandOf(save.at), tab), flight: openFlightMap, select: mapSelect, track: mapTrack, tap: mapTap, sheetHtml, zoom: mapZoom, layers: mapLayers },
    // the developer's world map (step 5a-2): geoMap(opts) resolves when it is drawn
    geoMap: opts => import("./ui/geomap.js").then(m => m.openGeoMap(opts)), geoPick: (x, y) => import("./ui/geomap.js").then(m => m.pickSpot(x, y)), closeGeoMap: () => import("./ui/geomap.js").then(m => m.closeGeoMap()) };
// the streamed terrain and the floating origin (step 5a-3)
window.__sky.world = {
    get frame() { return wframe; }, get frameNo() { return frameNo; }, atHome, toHome, globalOf, reanchor, setFrame, homeFrame, localFrame, RADIUS, heightAt, streamedAt, frameFor,
    // the generated world's settlements (step 5a-5): world/sites.js's records, world/fields.js's places and what is built
    sites, fields: { info: fieldsInfo, placeOf, placeFor, live, FD, gateway: wantGateway, ferry, find: findPlace, rebuild: rebuildField },
    cover: { info: groundCoverInfo, clumps: groundCoverClumps, on: setGroundCover, GC },
    // the home islands' undergrowth (world/scatter.js scatterUnder, drawn by world/biomeflora.js) and the streamed plants' state
    under: biomeFloraHomeItems, flora: BF,
    sights: { ...sights, SL, info: sightsInfo, ready: sightsReady },
    follow: followOrigin, home: atHome, sea, floor, info: streamInfo, idle: streamIdle, tiles: drawnTiles, tileArrays, reset: resetStream, debug: setStreamDebug, on: setStreamOn, workers: setStreamWorkers, ST: STREAM, curveU, dropAt, CURVE,
    // the point km along the great circle from Home Key leaving on a bearing of deg degrees (0 north, 90 east)
    along(km, deg) {
        const F = homeFrame, t = km * 1000 / RADIUS, b = deg * Math.PI / 180, c = Math.cos(t), s = Math.sin(t);
        return [0, 1, 2].map(i => F.anchor[i] * c + (Math.sin(b) * F.east[i] + Math.cos(b) * F.north[i]) * s);
    },
    // the biome at unit vector p (world/biome.js), on the generated ground there
    biome(p, slope = 0) { const o = biomeAt(p[0], p[1], p[2], heightAt(p), slope, {}); return { ...o, family: FAMILIES[familyAt(o)], w: [...o.w], h: heightAt(p) }; },
    // a spot for the tests and shots (step 5a-4), searched outwards from Home Key on bearings 15° apart: a family's
    // heartland ("tropical", "temperate", "boreal", "arid": one family almost alone, low ground, part forest),
    // "edge" (two families 50 km apart on one bearing: the point between them) or "snow" (snow on high ground the
    // aircraft can fly over: 1.8 to 2.7 km up).
    // { km, deg, family, h } or null
    findBiome(what) {
        const o = {}, at = (km, deg) => { const p = this.along(km, deg), h = heightAt(p); biomeAt(p[0], p[1], p[2], h, 0.05, o); return { h, f: familyAt(o), w: o.w[familyAt(o)], o }; };
        let best = null;
        for (let km = 300; km < 5000; km += 25) for (let deg = 0; deg < 360; deg += 15) {
            const a = at(km, deg);
            if (a.h < 20) continue;
            if (what === "snow") { if (a.o.snow > 0.4 && a.h > 1800 && a.h < 2700) return { km, deg, family: "snow", h: a.h }; continue; }
            if (what === "edge") {
                if (a.w < 0.8 || a.h > 1500) continue;
                const b = at(km + 50, deg);
                if (b.h > 20 && b.h < 1500 && b.w > 0.8 && b.f !== a.f) return { km: km + 25, deg, family: `${FAMILIES[a.f]}/${FAMILIES[b.f]}`, h: a.h };
                continue;
            }
            if (FAMILIES[a.f] !== what || a.w < 0.92 || a.o.tundra > 0.1 || a.h > 900) continue;
            const score = 1 - Math.abs(a.o.forest - 0.55);
            if (!best || score > best.score) best = { km, deg, family: what, h: a.h, score };
            if (score > 0.9) return best;
        }
        return best;
    },
    // the first coast (sea to land) on that great circle between km0 and km1, in km
    coast(km0, km1, deg) { let prev = null; for (let k = km0; k <= km1; k += 0.25) { const h = heightAt(this.along(k, deg)); if (prev !== null && prev < 0 && h >= 0) return k; prev = h; } return null; },
    // put the aircraft at unit vector p, y m up, heading hd (radians from north towards east), at v m/s: in the home
    // frame if p is in it, else in a frame anchored at p
    teleport(p, y = 500, hd = 0, v = 50) {
        const h = homeFrame.fromUnit(p), home = p[0] * homeFrame.anchor[0] + p[1] * homeFrame.anchor[1] + p[2] * homeFrame.anchor[2] > 0.5 && Math.hypot(h.x, h.z) < 450e3;
        setFrame(home ? homeFrame : localFrame(p));
        endCrash(); st.pos.set(home ? h.x : 0, y, home ? h.z : 0);   // (a wreck, if there was one, stays behind with its camera)
        st.q.setFromAxisAngle(_upv, -hd); st.vel.set(Math.sin(hd) * v, 0, -Math.cos(hd) * v); st.w.set(0, 0, 0);
        snapPose(); SHORE.dirty = true;
        for (const c of clouds) placeCloud(c, st.pos.x, st.pos.z, false);
    },
};
// ?geo opens the developer's world map (?geo=region, ?geo=rivers) once the game has loaded
const GEO_VIEW = new URLSearchParams(location.search).get("geo");
if (GEO_VIEW !== null) ready.then(() => window.__sky.geoMap({ view: GEO_VIEW || "planet" }));
// the renderer runs the loop: it updates its own per-frame values (lights, timers) and then calls frame()
renderer.setAnimationLoop(frame);

// other modules can read these, but only this one can assign them: they go through these setters
export function setViewW(v) { viewW = v; }
