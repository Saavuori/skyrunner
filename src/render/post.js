import * as THREE from "three";
import { Fn, Loop, rtt, step, clamp, colorToDirection, cos, diffuseColor, directionToColor, exp, float, interleavedGradientNoise, length, luminance, max, mix, mrt, normalView, output, pass, perspectiveDepthToViewZ, pow, sample, screenCoordinate, sin, smoothstep, uv, vec2, vec3, vec4, velocity, sRGBTransferOETF, texture3D } from "three/tsl";
import { uniform } from "./uniforms.js";
import { V3 } from "../util.js";
import { save } from "../progress.js";
import { draw } from "./tier.js";
import { SUN, camera, renderer, scene } from "./graphics.js";
import { exposure, neutral } from "./tone.js";
import { EYE_T, eye } from "./eye.js";
import { vclouds } from "./vclouds.js";
import { gradeTable } from "./grade.js";
import { LOOK_NEW } from "./surfaces.js";
import { GRADE } from "../data/surfaces.js";
import { CF } from "./cloudfield.js";
import { OUT, lightU, sun } from "./sky.js";
import "./motion.js";
import { fadeFrame } from "./fade.js";
import { bloom } from "three/addons/tsl/display/BloomNode.js";
import { fxaa } from "three/addons/tsl/display/FXAANode.js";
import { smaa } from "three/addons/tsl/display/SMAANode.js";
import { ao } from "three/addons/tsl/display/GTAONode.js";
import { taau } from "three/addons/tsl/display/TAAUNode.js";
import { sharpen } from "three/addons/tsl/display/SharpenNode.js";
import { ssgi } from "three/addons/tsl/display/SSGINode.js";
import { sss } from "three/addons/tsl/display/SSSNode.js";

// ---------- post-processing: the frame after the scene is drawn ----------
// The scene is drawn in linear light (half floats, so the sun's glint and the lights can be far brighter than white)
// into a texture, and this chain turns it into the picture: ambient occlusion, temporal anti-aliasing, a sun glare,
// bloom, the tone curve (render/tone.js), a colour grade, the vignette, then the screen's sRGB, and FXAA or SMAA where
// they are the anti-aliasing. It is three.js's RenderPipeline with its TSL display nodes (vendor/addons/tsl/display),
// all TSL. The world and the hangar each have a pipeline of their own (the hangar
// frames the plane with a view offset, which TRAA's jitter would overwrite, so it uses SMAA instead).
//
// Which effects are on is the graphics tier's (src/data/graphics.js DRAW): Low (phones) has only what costs no extra pass
// but FXAA, the others all of them. The Graphics settings can switch each one on or off (save.fx: null follows the tier).

export const FX = ["aa", "ao", "bloom", "lens", "clouds"];
export const AA_KINDS = ["traa", "smaa", "fxaa", "off"];
// the effects in use: the tier's, with the player's own choices on top
export function fxNow() {
    const t = draw(), o = save.fx || {}, f = {};
    for (const k of FX) f[k] = o[k] === null || o[k] === undefined ? t[k] : o[k];
    if (!AA_KINDS.includes(f.aa)) f.aa = t.aa;
    // light that bounces needs the temporal pass to smooth it, and comes with the ambient occlusion
    f.gi = !!t.gi && f.ao && f.aa === "traa"; f.scale = f.aa === "traa" ? t.scale : 1;
    return f;
}
// what the grade and the lens do: tuned by looking at tests/shots.js
export const LOOK = { bloom: 0.16, bloomRadius: 0.45, bloomFrom: 2.2, aoRadius: 0.9, aoFar: 160, sharp: 0.25, bounce: 3, bounceRadius: 5, bounceFar: 500, contact: 0.9, sat: 0.94, contrast: 0.06, vignette: 0.22, glare: 0.22 };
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
// shafts of light: with the sun low, the air behind a cloud, a ridge or a tree is in its shadow, and the picture is darker
// there than beside it, out to some 45 degrees from the sun. For each place, how much of the way to the sun is open sky is
// walked at a quarter of the frame's size, evened out along the way (the steps would show), and held against the mean of
// that round the sun: the picture is multiplied, so the shafts show on a bright sky and it is no darker on the whole.
// uRays: how strong, by the sun's height and whether it is in or near the picture (none: nothing of this is drawn)
const uRays = uniform(0), uRayCol = uniform(new THREE.Color(1, 0.8, 0.55)), RAYS = 32, RAY_REACH = 0.95;
// (the light in a shaft's shadow, against beside it: a touch blue)
const RAY_SHADE = [0.7, 0.72, 0.78];
// (for the pictures: 1 shows the openness to the sun by itself)
export const RAYS_TEST = uniform(0);
let rays = null;
const onScreen = q => step(0, q.x).mul(step(q.x, 1)).mul(step(0, q.y)).mul(step(q.y, 1));
const godRays = (depth, cloudTex) => {
    const walk = rtt(Fn(() => {
        const p = uv(), stp = uSun.sub(p).mul(RAY_REACH / RAYS), sum = float(0).toVar(), total = float(0).toVar();
        Loop(RAYS, ({ i }) => {
            const q = p.add(stp.mul(float(i).add(0.5)));
            // (beyond the picture's edge nothing is known: open)
            const open = mix(float(1), step(0.99999, depth.sample(q).r).mul(cloudTex ? cloudTex.sample(q).a : float(1)), onScreen(q));
            // (what hides the sun itself counts for most)
            const w = exp(length(q.sub(uSun).mul(vec2(uAspect, 1))).mul(-3));
            sum.addAssign(open.mul(w)); total.addAssign(w);
        });
        return vec4(sum.div(total.max(0.001)), 0, 0, 1);
    })(), null, null, { resolutionScale: 0.25 });
    const soft = rtt(Fn(() => {
        const p = uv(), stp = uSun.sub(p).mul(RAY_REACH / RAYS / 6), sum = float(0).toVar();
        Loop(6, ({ i }) => { sum.addAssign(walk.sample(p.add(stp.mul(float(i).sub(2.5)))).r); });
        return vec4(sum.div(6), 0, 0, 1);
    })(), null, null, { resolutionScale: 0.25 });
    // the mean round the sun, one pixel
    const mean = rtt(Fn(() => {
        const sum = float(0).toVar(), n = float(0).toVar();
        Loop(64, ({ i }) => {
            const a = float(i).mul(2.39996), r = float(i).add(0.5).div(64).sqrt().mul(0.45), q = uSun.add(vec2(cos(a).div(uAspect), sin(a)).mul(r)), on = onScreen(q);
            sum.addAssign(soft.sample(q).r.mul(on)); n.addAssign(on);
        });
        return vec4(mix(float(1), sum.div(n.max(1)), step(0.5, n)), 0, 0, 1);
    })(), 1, 1);
    return { nodes: [walk, soft, mean], walk, soft, mean };
};
// the picture x with the shafts in it
const shafts = (x, g, depth) => {
    const open = g.soft.sample(uv()).r, r = length(uv().sub(uSun).mul(vec2(uAspect, 1)));
    // (none on what is near: there is no air between to be in shadow)
    const far = smoothstep(200, 2500, perspectiveDepthToViewZ(depth.sample(uv()).r, uNear, uFar).negate()), k = uRays.mul(smoothstep(0.85, 0.15, r)).mul(far);
    const s = clamp(open.sub(g.mean.sample(vec2(0.5)).r).mul(2).add(0.5), 0, 1), shade = vec3(...RAY_SHADE);
    const f = mix(shade, vec3(1), s).div(mix(shade, vec3(1), 0.5));
    // (and a little warm light in the air before what is dark)
    const warm = uRayCol.mul(open).mul(k).mul(0.035).mul(smoothstep(0.35, 0.05, luminance(x)));
    return mix(x.mul(mix(vec3(1), f, k)).add(warm), vec3(open), RAYS_TEST);
};
const vignette = c => c.mul(float(1).sub(smoothstep(0.35, 1.25, length(uv().sub(0.5).mul(vec2(uAspect, 1)).mul(1.15))).mul(LOOK.vignette)));

// ---------- light that bounces, and shadows where things touch ----------
// What each pixel's surface is made of (its colour; alpha 1 for what is lit, 0 for the sea, the sky, clouds and lamps) and which way it
// faces are drawn beside the picture. From them: the light the surfaces round a point throw on it and how much of the
// sky they hide (SSGINode, at half size), and thin shadows by a short walk towards the sun (SSSNode), under grass, wheels and leaves,
// which the shadow maps are too coarse for. The sky's part of a surface's light is worked out from its colour and the light
// in the shade (lightU.uShade): the hidden sky takes from that part, the thin shadow from the sun's part.
const lit = builder => { const m = builder.material; return !!(m.isMeshStandardNodeMaterial || m.isMeshStandardMaterial || m.isMeshLambertNodeMaterial || m.isMeshLambertMaterial || m.isMeshPhongNodeMaterial); };
// (the sea is unlit but hides what it lies over: it wipes that colour by as much as it covers, and below, a place with
// next to none takes no shade or bounced light. Else the ground under the sea, drawn in cells where it is not too deep, took
// them through the water, and its cells' edge lay on the sea as a line of many corners round a pillar standing in it)
const albedoOut = Fn((_, builder) => lit(builder) ? vec4(diffuseColor.rgb, 1) : builder.material.userData.covers ? vec4(0, 0, 0, diffuseColor.a) : vec4(0))();
const normalOut = Fn((_, builder) => lit(builder) ? vec4(directionToColor(normalView), 1) : vec4(0.5, 0.5, 1, 0))();
const uTurn = uniform(0);
function bounced(sp, color, depth, scale, nodes) {
    const albedo = sp.getTextureNode("albedo"), normals = sp.getTextureNode("normal"), D = draw();
    const g = ssgi(color, depth, sample(p => colorToDirection(normals.sample(p))), camera);
    g.resolutionScale = 0.5 * scale; g.sliceCount.value = D.giSlices; g.stepCount.value = 12; g.useScreenSpaceSampling.value = false;
    g.radius.value = LOOK.bounceRadius; g.thickness.value = 1; g.giIntensity.value = LOOK.bounce; g.aoIntensity.value = 1;
    const k = sss(depth, camera, sun);
    k.resolutionScale = scale; k.maxDistance.value = 0.7; k.thickness.value = 0.12; k.quality.value = 0.5; k.useTemporalFiltering = true;
    nodes.push(g, k);
    const gi = g.getGINode(), ao = g.getAONode(), shade = k.getTextureNode();
    return Fn(() => {
        const p = uv(), c = color.sample(p).rgb, a = albedo.sample(p).toVar(), zAt = q => perspectiveDepthToViewZ(depth.sample(q).r, uNear, uFar).negate(), z = zAt(p).toVar();
        // (smoothed over the neighbours at the same distance, a different few each frame)
        const turn = interleavedGradientNoise(screenCoordinate.xy).add(uTurn).mul(6.2832), px = vec2(1).div(vec2(gi.size()));
        const sum = vec4(gi.sample(p).rgb, ao.sample(p).r).toVar(), thin = shade.sample(p).r.toVar(), w = float(1).toVar();
        for (let i = 0; i < 8; i++) {
            const t = turn.add(i * 2.39996), q = p.add(vec2(cos(t), sin(t)).mul(Math.sqrt((i + 0.5) / 8) * 5).mul(px));
            const near = exp(zAt(q).sub(z).abs().div(z.mul(0.02).add(0.03)).negate());
            sum.addAssign(vec4(gi.sample(q).rgb, ao.sample(q).r).mul(near));
            thin.addAssign(shade.sample(p.add(vec2(cos(t), sin(t)).mul(Math.sqrt((i + 0.5) / 8) * 1.2).mul(px))).r.mul(near)); w.addAssign(near);
        }
        sum.divAssign(w); thin.divAssign(w);
        const bare = smoothstep(0, 0.012, max(a.r, max(a.g, a.b))).mul(a.a);
        const far = smoothstep(LOOK.bounceFar, LOOK.bounceFar * 0.3, z).mul(bare);
        const sky = clamp(luminance(lightU.uShade.mul(a.rgb)).div(max(luminance(c), 1e-4)), 0, 1);
        const hidden = mix(float(1), sum.a, sky.mul(0.85).add(0.15).mul(far));
        const touch = mix(float(1), thin, sky.oneMinus().mul(LOOK.contact).mul(bare).mul(smoothstep(70, 25, z)));
        return vec4(c.mul(hidden).mul(touch).add(sum.rgb.mul(a.rgb).mul(far)), 1);
    })();
}

// builds the chain for a scene with the effects f; returns { pp, nodes } (nodes: what to dispose)
function build(scn, f) {
    const sp = pass(scn, camera);
    sp.renderTarget.isSceneOut = true;   // the output stage (render/sky.js) writes linear light into this target
    if (f.aa === "traa") {
        const out = mrt(f.gi ? { output, velocity, normal: normalOut, albedo: albedoOut } : { output, velocity });
        // (what a surface is made of and which way it faces are laid over what is there as its colour is, by their own alpha,
        // which is 0 for the unlit: a light's or a glow's card, see-through round its spot, wrote them over its whole square,
        // and a pale box stood round each runway light where the bounced light was lost)
        if (f.gi) for (const n of ["normal", "albedo"]) out.setBlendMode(n, new THREE.BlendMode(THREE.MaterialBlending));
        sp.setMRT(out);
        sp.setResolutionScale(f.scale);
        for (const n of f.gi ? ["normal", "albedo"] : []) sp.getTexture(n).type = THREE.UnsignedByteType;
    }
    const nodes = [sp], color = sp.getTextureNode("output"), depth = sp.getTextureNode("depth");
    let c = color;
    if (f.gi) c = bounced(sp, color, depth, f.scale, nodes);
    else if (f.ao) {
        const a = ao(depth, null, camera);
        a.resolutionScale = 0.5; a.radius.value = LOOK.aoRadius; a.thickness.value = 1.5; a.samples.value = 12; a.distanceFallOff.value = 1;
        nodes.push(a);
        // ambient occlusion up close only: far away it would darken the haze
        const z = perspectiveDepthToViewZ(depth, uNear, uFar).negate(), k = smoothstep(LOOK.aoFar, LOOK.aoFar * 0.35, z).mul(0.85);
        c = vec4(c.rgb.mul(mix(float(1), a.getTextureNode().r, k)), 1);
    }
    // the volumetric clouds over the scene (render/vclouds.js)
    let ct = null;
    if (f.clouds) {
        const vc = vclouds(depth, camera); nodes.push(vc); ct = vc.getTextureNode();
        c = vc.over(c);
    }
    // the last frames' pictures, each a fraction of a pixel off, gathered into one at the screen's full size
    if (f.aa === "traa") { const t = taau(c, depth, sp.getTextureNode("velocity"), camera); nodes.push(t); c = t.getTextureNode(); }
    // the eye getting used to what it looks at (render/eye.js; the hangar's lamps are what they are)
    let x = c.rgb.mul(exposure);
    if (scn === scene) { const e = eye(color); nodes.push(e); x = x.mul(e.getTextureNode().sample(vec2(0.5)).r); }
    if (f.lens) x = glare(x, color, ct);
    // (the shafts: High and Ultra)
    rays = null;
    if (f.lens && f.gi) { rays = godRays(depth, ct); nodes.push(...rays.nodes); x = shafts(x, rays, depth); }
    if (f.bloom) { const b = bloom(vec4(x, 1), LOOK.bloom, LOOK.bloomRadius, LOOK.bloomFrom); nodes.push(b); x = x.add(b.rgb); }
    let d = LOOK_NEW ? gradeLUT(sRGBTransferOETF(neutral(x))) : grade(neutral(x));
    // (the vignette is worked out in light: on display colours it is the same darkening to the power 1/2.2)
    if (f.lens) d = LOOK_NEW ? d.mul(pow(vignette(float(1)), 1 / 2.2)) : vignette(d);
    let o = vec4(LOOK_NEW ? d : sRGBTransferOETF(d), 1);
    if (f.aa === "fxaa") { o = fxaa(o); nodes.push(o); } else if (f.aa === "smaa") { o = smaa(o); nodes.push(o); }
    if (f.aa === "traa") { o = sharpen(o, LOOK.sharp); nodes.push(o); }
    const pp = new THREE.RenderPipeline(renderer, o);
    pp.outputColorTransform = false;   // the chain ends in sRGB itself
    return { pp, nodes, sp };
}
// the pipelines, built when first needed and again when the effects change
export const POST = { on: true, world: null, hangar: null, key: "", failed: "", frames: 0 };
const fxKey = f => `${f.aa}|${f.ao}|${f.bloom}|${f.lens}|${f.clouds}|${f.gi}|${f.scale}`;
function drop(P) { if (!P) return; try { P.pp.dispose(); P.nodes.forEach(n => n.dispose && n.dispose()); P.sp.renderTarget.dispose(); } catch (e) { /* already gone */ } }
// the settings changed: the next frame builds the chains again
export function applyPost() { drop(POST.world); drop(POST.hangar); POST.world = POST.hangar = null; POST.key = ""; }
const _v = new V3(), _was = new V3(1e9, 0, 0);
// draws a frame of scn (the world or the hangar) through its chain; without one (it failed), straight to the screen
export function drawFrame(scn, cam = camera) {
    if (!POST.on) { fadeFrame(false); renderer.render(scn, cam); return; }
    const f = fxNow(), key = fxKey(f), hangar = scn !== scene;
    fadeFrame(f.aa === "traa" && !hangar);
    // the volumetric clouds are drawn in this chain: world/weather.js hides the puff clusters then
    if (!hangar) CF.vol = !!f.clouds;
    if (key !== POST.key) { applyPost(); POST.key = key; }
    const which = hangar ? "hangar" : "world";
    try {
        if (!POST[which]) POST[which] = build(scn, hangar ? Object.assign({}, f, { aa: f.aa === "traa" ? "smaa" : f.aa, clouds: false, gi: false, scale: 1 }) : f);
        uNear.value = cam.near; uFar.value = cam.far;
        // (somewhere else at once: the eye is used to it already)
        if (!hangar) { if (_was.distanceToSquared(cam.position) > 9e4) EYE_T.fresh = true; _was.copy(cam.position); }
        const el = renderer.domElement; uAspect.value = el.width / Math.max(1, el.height);
        // the sun on screen (the hangar has none)
        _v.copy(SUN).multiplyScalar(10000).add(cam.position).project(cam);
        const ahead = _v.z < 1 && !hangar && SUN.y > -0.02;
        uRays.value = ahead ? smoothstep01(0.5, 0.36, SUN.y) * smoothstep01(0.0, 0.05, SUN.y) * (1 - smoothstep01(1.0, 1.6, Math.max(Math.abs(_v.x), Math.abs(_v.y)))) : 0;
        if (rays) { for (const n of rays.nodes) n.autoUpdate = uRays.value > 0.001; uRayCol.value.copy(sun.color); }
        uSun.value.set(_v.x * 0.5 + 0.5, 0.5 - _v.y * 0.5); uSunOn.value = ahead ? smoothstep01(-0.02, 0.06, SUN.y) * (1 - smoothstep01(0.9, 1.6, Math.max(Math.abs(_v.x), Math.abs(_v.y)))) : 0;
        uTurn.value = (POST.frames % 32) * 0.618034;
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
