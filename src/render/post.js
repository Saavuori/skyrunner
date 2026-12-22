import * as THREE from "three";
import { Fn, clamp, exp, float, length, luminance, max, mix, mrt, output, pass, perspectiveDepthToViewZ, pow, smoothstep, uniform, uv, vec2, vec3, vec4, velocity, sRGBTransferOETF, texture3D } from "three/tsl";
import { V3 } from "../util.js";
import { save } from "../progress.js";
import { SUN, camera, renderer, scene, usingWebGPU } from "./graphics.js";
import { exposure, fromDisplay, neutral } from "./tone.js";
import { vclouds } from "./vclouds.js";
import { gradeTable } from "./grade.js";
import { LOOK_NEW } from "./surfaces.js";
import { GRADE } from "../data/surfaces.js";
import { CF } from "./cloudfield.js";
import { OUT } from "./sky.js";
import { bloom } from "three/addons/tsl/display/BloomNode.js";
import { fxaa } from "three/addons/tsl/display/FXAANode.js";
import { smaa } from "three/addons/tsl/display/SMAANode.js";
import { ao } from "three/addons/tsl/display/GTAONode.js";
import { traa } from "three/addons/tsl/display/TRAANode.js";

// ---------- post-processing: the frame after the scene is drawn ----------
// The scene is drawn in linear light (half floats, so the sun's glint and the lights can be far brighter than white)
// into a texture, and this chain turns it into the picture: ambient occlusion, temporal anti-aliasing, a sun glare,
// bloom, the tone curve (render/tone.js), a colour grade, the vignette, then the screen's sRGB, and FXAA or SMAA where
// they are the anti-aliasing. It is three.js's RenderPipeline with its TSL display nodes (vendor/addons/tsl/display),
// so the same chain runs on WebGPU and WebGL 2. The world and the hangar each have a pipeline of their own (the hangar
// frames the plane with a view offset, which TRAA's jitter would overwrite, so it uses SMAA instead).
//
// Each effect has a quality tier (FX below): High has them all; Balanced (phones) only what costs no extra pass but
// FXAA. The Graphics settings can switch each one on or off (save.fx: null follows the tier).

// (GTAO is on by itself on High only with WebGPU: on WebGL 2 it cost 30 to 50 ms a frame in tests/perf.js, against
// 2 to 4 ms for the rest of the chain. The volumetric clouds, render/vclouds.js, likewise: elsewhere the cumulus are
// the puff clusters of world/weather.js)
export const FX = {
    high: { aa: "traa", ao: usingWebGPU, bloom: true, lens: true, clouds: usingWebGPU },
    balanced: { aa: "fxaa", ao: false, bloom: false, lens: true, clouds: false },
};
export const AA_KINDS = ["traa", "smaa", "fxaa", "off"];
// the effects in use: the tier's, with the player's own choices on top
export function fxNow() {
    const t = FX[save.gfx] || FX.balanced, o = save.fx || {}, f = {};
    for (const k in t) f[k] = o[k] === null || o[k] === undefined ? t[k] : o[k];
    if (!AA_KINDS.includes(f.aa)) f.aa = t.aa;
    if (!usingWebGPU) f.clouds = false;
    return f;
}
// what the grade and the lens do: tuned by looking at tests/shots.js
export const LOOK = { bloom: 0.16, bloomRadius: 0.45, bloomFrom: 2.2, aoRadius: 0.9, aoFar: 160, sat: 0.94, contrast: 0.06, vignette: 0.22, glare: 0.22 };
const uNear = uniform(1), uFar = uniform(30000);
// where the sun is on screen (uv, y down) and how much of it is in front of the camera; set each frame
const uSun = uniform(new THREE.Vector2(-9, -9)), uSunOn = uniform(0), uAspect = uniform(1);
const uSunCol = uniform(new THREE.Color(1, 0.92, 0.78));
// the grade: a touch more colour, a gentle S-curve around the middle grey, slightly cool shadows and warm highlights
const grade = Fn(([c0]) => {
    const l = luminance(c0), c = mix(vec3(l), c0, LOOK.sat).max(0).toVar();
    // contrast in perceptual terms, pivoting on the display's middle grey, faded out at both ends so blacks and whites stay
    const p = pow(c, vec3(1 / 2.2)), s = p.sub(0.46).mul(1 + LOOK.contrast).add(0.46);
    c.assign(pow(clamp(mix(p, s, smoothstep(0, 0.25, p).mul(smoothstep(1, 0.75, p))), 0, 1), vec3(2.2)));
    c.mulAssign(mix(vec3(0.985, 0.995, 1.02), vec3(1.02, 1.0, 0.97), smoothstep(0.05, 0.6, l)));
    return c;
});
// the camera's grade (render/grade.js), a table of display colours read with one lookup: the look with the scanned
// surfaces (?surfaces=old has the grade above)
const gradeTex = (() => {
    const N = GRADE.size, t = new THREE.Data3DTexture(gradeTable(), N, N, N);
    t.format = THREE.RGBAFormat; t.minFilter = t.magFilter = THREE.LinearFilter; t.generateMipmaps = false; t.unpackAlignment = 1; t.needsUpdate = true;
    return t;
})();
const gradeLUT = d => texture3D(gradeTex, clamp(d, 0, 1).mul((GRADE.size - 1) / GRADE.size).add(0.5 / GRADE.size), 0).rgb;
// the sun's glare: a soft halo round the sun and two faint ghosts on the line through the middle of the frame, as a
// lens makes them; how bright depends on how much of the sky at the sun is bright (clouds, hills and the plane hide it)
const glare = (col, sceneTex, cloudTex) => {
    const p = uv(), d = p.sub(uSun).mul(vec2(uAspect, 1)), r = length(d);
    // (a volumetric cloud in front of the sun hides it as the scene does)
    const thru = cloudTex ? cloudTex.sample(clamp(uSun, 0.001, 0.999)).a : float(1);
    const seen = smoothstep(1.2, 4.5, luminance(sceneTex.sample(clamp(uSun, 0.001, 0.999)).rgb.mul(exposure))).mul(uSunOn).mul(thru);
    const halo = exp(r.mul(-7)).mul(0.6).add(exp(r.mul(-28)).mul(1.4));
    const mirror = vec2(1, 1).sub(uSun), g1 = length(p.sub(mix(uSun, mirror, 0.7)).mul(vec2(uAspect, 1))), g2 = length(p.sub(mix(uSun, mirror, 1.25)).mul(vec2(uAspect, 1)));
    const ghosts = smoothstep(0.07, 0.04, g1).mul(vec3(0.5, 0.8, 1)).mul(0.08).add(smoothstep(0.13, 0.1, g2).mul(vec3(1, 0.7, 0.4)).mul(0.05));
    return col.add(uSunCol.mul(halo).add(ghosts).mul(seen).mul(LOOK.glare));
};
const vignette = c => c.mul(float(1).sub(smoothstep(0.35, 1.25, length(uv().sub(0.5).mul(vec2(uAspect, 1)).mul(1.15))).mul(LOOK.vignette)));

// builds the chain for a scene with the effects f; returns { pp, nodes } (nodes: what to dispose)
function build(scn, f) {
    const sp = pass(scn, camera);
    sp.renderTarget.isSceneOut = true;   // the output stage (render/sky.js) writes linear light into this target
    if (f.aa === "traa") sp.setMRT(mrt({ output, velocity }));
    const nodes = [sp], color = sp.getTextureNode("output"), depth = sp.getTextureNode("depth");
    let c = color;
    if (f.ao) {
        const a = ao(depth, null, camera);
        a.resolutionScale = 0.5; a.radius.value = LOOK.aoRadius; a.thickness.value = 1.5; a.samples.value = 12; a.distanceFallOff.value = 1;
        nodes.push(a);
        // ambient occlusion up close only: far away it would darken the haze
        const z = perspectiveDepthToViewZ(depth, uNear, uFar).negate(), k = smoothstep(LOOK.aoFar, LOOK.aoFar * 0.35, z).mul(0.85);
        c = vec4(c.rgb.mul(mix(float(1), a.getTextureNode().r, k)), 1);
    }
    if (f.aa === "traa") { c = traa(c, depth, sp.getTextureNode("velocity"), camera); nodes.push(c); }
    // the volumetric clouds over the scene (render/vclouds.js)
    let ct = null;
    if (f.clouds) {
        const vc = vclouds(depth, camera); nodes.push(vc); ct = vc.getTextureNode();
        c = vc.over(c, fromDisplay);
    }
    let x = c.rgb.mul(exposure);
    if (f.lens) x = glare(x, color, ct);
    if (f.bloom) { const b = bloom(vec4(x, 1), LOOK.bloom, LOOK.bloomRadius, LOOK.bloomFrom); nodes.push(b); x = x.add(b.rgb); }
    let d = LOOK_NEW ? gradeLUT(sRGBTransferOETF(neutral(x))) : grade(neutral(x));
    // (the vignette is worked out in light: on display colours it is the same darkening to the power 1/2.2)
    if (f.lens) d = LOOK_NEW ? d.mul(pow(vignette(float(1)), 1 / 2.2)) : vignette(d);
    let o = vec4(LOOK_NEW ? d : sRGBTransferOETF(d), 1);
    if (f.aa === "fxaa") { o = fxaa(o); nodes.push(o); } else if (f.aa === "smaa") { o = smaa(o); nodes.push(o); }
    const pp = new THREE.RenderPipeline(renderer, o);
    pp.outputColorTransform = false;   // the chain ends in sRGB itself
    return { pp, nodes, sp };
}
// the pipelines, built when first needed and again when the effects change
export const POST = { on: true, world: null, hangar: null, key: "", failed: "", frames: 0 };
const fxKey = f => `${f.aa}|${f.ao}|${f.bloom}|${f.lens}|${f.clouds}`;
function drop(P) { if (!P) return; try { P.pp.dispose(); P.nodes.forEach(n => n.dispose && n.dispose()); P.sp.renderTarget.dispose(); } catch (e) { /* already gone */ } }
// the settings changed: the next frame builds the chains again
export function applyPost() { drop(POST.world); drop(POST.hangar); POST.world = POST.hangar = null; POST.key = ""; }
// Builds the shaders of something about to be seen (hidden until then), a little a frame, for the pass that will draw it: built
// when it is first drawn instead, each holds that frame up, by a tenth of a second or more on a phone. One at a time;
// waits until the world has been drawn once, and does nothing without these passes
let warming = Promise.resolve();
export function warmUp(object) {
    return warming = warming.then(async () => {
        while (POST.on && !POST.world) await new Promise(ok => setTimeout(ok, 250));
        const P = POST.world; if (!POST.on || (!object.parent && !object.isScene)) return;
        const rt = renderer.getRenderTarget(), out = renderer.getMRT(), seen = object.visible;
        // (only the list of what to build is made here and now; the building goes on between frames)
        renderer.setRenderTarget(P.sp.renderTarget); renderer.setMRT(P.sp.getMRT());
        object.visible = true;
        const job = renderer.compileAsync(object, camera, scene);
        object.visible = seen; renderer.setRenderTarget(rt); renderer.setMRT(out);
        await job;
    }).catch(e => { console.warn("warm-up:", e); });
}
const _v = new V3();
// draws a frame of scn (the world or the hangar) through its chain; without one (it failed), straight to the screen
export function drawFrame(scn, cam = camera) {
    if (!POST.on) { renderer.render(scn, cam); return; }
    const f = fxNow(), key = fxKey(f), hangar = scn !== scene;
    // the volumetric clouds are drawn in this chain: world/weather.js hides the puff clusters then
    if (!hangar) CF.vol = !!f.clouds;
    if (key !== POST.key) { applyPost(); POST.key = key; }
    const which = hangar ? "hangar" : "world";
    try {
        if (!POST[which]) POST[which] = build(scn, hangar ? Object.assign({}, f, { aa: f.aa === "traa" ? "smaa" : f.aa, clouds: false }) : f);
        uNear.value = cam.near; uFar.value = cam.far;
        const el = renderer.domElement; uAspect.value = el.width / Math.max(1, el.height);
        // the sun on screen (the hangar has none)
        _v.copy(SUN).multiplyScalar(10000).add(cam.position).project(cam);
        const ahead = _v.z < 1 && !hangar && SUN.y > -0.02;
        uSun.value.set(_v.x * 0.5 + 0.5, 0.5 - _v.y * 0.5); uSunOn.value = ahead ? smoothstep01(-0.02, 0.06, SUN.y) * (1 - smoothstep01(0.9, 1.6, Math.max(Math.abs(_v.x), Math.abs(_v.y)))) : 0;
        POST[which].pp.render();
        POST.frames++;
    } catch (e) {
        // a chain that can't be built or drawn here: draw straight to the screen from now on, as before post-processing
        console.warn("post-processing failed, drawing without it:", e);
        POST.failed = String(e && e.message || e); POST.on = false; applyPost(); CF.vol = false;
        OUT.direct();
        renderer.render(scn, cam);
    }
}
const smoothstep01 = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
