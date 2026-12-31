import * as THREE from "three";
import { Fn, If, cameraPosition, clamp, dot, float, materialColor, max, mix, normalWorld, positionWorld, screenUV, smoothstep, texture, vec2, vec3, vec4 } from "three/tsl";
import { uniform } from "./uniforms.js";
import { asLight, lightU, skyUniforms } from "./sky.js";
import { camera, renderer } from "./graphics.js";
import { warmList, warmStart, warmStep } from "./warm.js";
import { tier } from "./tier.js";
import { plane } from "../plane/model.js";
import { dressed } from "../plane/upgrades.js";
import { save } from "../progress.js";
import { freshLevel } from "../flight/physics.js";

// ---------- one's own aeroplane in a still lake ----------
// docs/ARCHITECTURE.md ("Inland water"). The lakes mirror the sky, the clouds and the hills by themselves (render/inland.js); the
// aeroplane, low over one, is drawn once more on its own: stand-ins that share its shapes, turned over about the water's level,
// into a small picture that the water reads at its own place on the screen, shifted by its ripples. Only our own aeroplane, its
// solid parts, on High and Ultra, under 60 m over fresh water with the image in view. Otherwise there is nothing: no pass, no
// picture cleared, and the water does not read. What one sees in water is the aeroplane from below, so it is lit as its
// underside is: by the sky and by what comes back off the water, the sun only where a face is turned down or aside to it.
const blank = new THREE.DataTexture(new Uint8Array(4), 1, 1); blank.needsUpdate = true;
const picture = texture(blank);
// how much of the image there is (0: none), and the level it is mirrored about
const uK = uniform(0), uLevel = uniform(0);
// for the ripples' shift: the eye's right and ahead on the level (x, z each), the projection's scales, and how high the aeroplane is
const uAxes = uniform(new THREE.Vector4(1, 0, 0, -1)), uProj = uniform(new THREE.Vector2(1, 1)), uOver = uniform(2);
const TOP = 60, FULL = 30, FAR = 500;

// what the water at world point W (screen normal N, dist from the eye) shows over `mirror`; still: 0 broken or running, 1 still
export const lakeImage = (mirror, W, N, dist, still) => Fn(() => {
    const out = vec4(mirror, 0).toVar();   // (a: how much of it is the aeroplane)
    If(uK.greaterThan(0), () => {
        const near = float(1).sub(smoothstep(150, FAR, dist));
        // (a ripple tips the reflected sight by twice its own slope, as for the hills beside it; what is mirrored is near by, so it
        // moves the less the nearer the aeroplane is to the water, seen from as high as the eye is)
        const far = uOver.div(max(cameraPosition.y.sub(W.y), 1).add(uOver));
        const tip = vec2(N.x.mul(uAxes.x).add(N.z.mul(uAxes.y)), N.x.mul(uAxes.z).add(N.z.mul(uAxes.w)));
        const at = screenUV.add(clamp(tip.mul(uProj).mul(far), vec2(-0.05), vec2(0.05)));
        const p = picture.sample(at).level(0), here = float(1).sub(smoothstep(0.3, 1, W.y.sub(uLevel).abs()));
        const k = p.a.mul(uK).mul(still).mul(near).mul(here).clamp(0, 1);
        out.assign(vec4(mix(out.rgb, p.rgb.div(max(p.a, 0.001)), k), k));
    });
    return out;
})();

// the stand-in's material: the part's own colours, lit as seen from the water
function imageMaterial(source) {
    const m = new THREE.MeshBasicNodeMaterial({ toneMapped: false, fog: false, side: THREE.DoubleSide, alphaTest: 0.5 });
    for (const k of ["map", "color", "vertexColors"]) if (source[k] !== undefined) m[k] = source[k];
    const own = source.colorNode ? vec4(source.colorNode).rgb : materialColor.rgb;
    const n = vec3(normalWorld.x, normalWorld.y.negate(), normalWorld.z);   // (the real face's)
    // (from below: what comes back off bright water and from the sky round it, about two fifths of what the sunny side has)
    const lit = lightU.uShade.mul(1.1).add(lightU.uFlat.mul(0.36)).add(lightU.uFlat.mul(max(dot(n, skyUniforms.uSun), 0).mul(0.45)));
    asLight(m).colorNode = own.mul(lit);
    // (what is under the water has no image in it)
    m.opacityNode = positionWorld.y.lessThan(uLevel).select(float(1), float(0));
    return m;
}

const scene = new THREE.Scene();
const images = new Map(), materials = new Map(), size = new THREE.Vector2(), flip = new THREE.Matrix4(), _p = new THREE.Vector3(), _m = new THREE.Vector3();
const ball = new THREE.Sphere(), view = new THREE.Frustum(), see = new THREE.Matrix4(), _c = new THREE.Color();
let target = null, root = null, age = 0, k = 0, level = 0, worn = "";
// (the shaders not yet made: render/warm.js makes them, off the frame)
const waiting = () => [...images.values()].filter(me => !me.material.userData.ready);
warmList.add(waiting);

// a material whose shader is yet to be made. One not made in RETRY ms (a hidden tab, a lost call) is put aside for a new one
// and asked for again: the lake is drawn without the image until then, and nothing waits
const RETRY = 15000;
function fresh(source) { const m = imageMaterial(source); m.userData.ready = false; m.userData.since = performance.now(); m.userData.source = source; return m; }
function again() {
    for (const [key, old] of materials) if (!old.userData.ready && performance.now() - old.userData.since > RETRY) {
        const m = fresh(old.userData.source); materials.set(key, m);
        for (const me of images.values()) if (me.material === old) { me.material = m; me.userData.aside.done = () => { m.userData.ready = true; }; }
        warmStart();
    }
}
// the stand-ins for the aeroplane as it is now
function gather(model) {
    const want = new Set();
    // (not what is too small to be seen in water: nobs and dials)
    // (only what is shown: a likeness put away or the cockpit's parts are no part of the image)
    model.traverseVisible(o => { if (o.isMesh && !o.isInstancedMesh && !o.isBatchedMesh && o.material && !Array.isArray(o.material) && !o.material.transparent && o.geometry.attributes.position) {
        if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere(); if (o.geometry.boundingSphere.radius * o.scale.y > 0.2) want.add(o); } });
    let added = false;
    for (const [src, me] of images) if (!want.has(src)) { scene.remove(me); images.delete(src); }
    for (const src of want) if (!images.has(src)) {
        // (one for each kind of shader it takes: the part's look, skinned or not, what its shape carries)
        const key = `${src.material.uuid} ${!!src.isSkinnedMesh} ${Object.keys(src.geometry.attributes).join()}`;
        let mat = materials.get(key);
        if (!mat) materials.set(key, mat = fresh(src.material));
        const me = src.isSkinnedMesh ? new THREE.SkinnedMesh(src.geometry, mat) : new THREE.Mesh(src.geometry, mat);
        if (src.isSkinnedMesh) { me.bindMode = src.bindMode; me.bind(src.skeleton, src.bindMatrix); }
        me.frustumCulled = false; me.matrixAutoUpdate = false; me.matrixWorldAutoUpdate = false; me.name = "lake image";
        me.userData.aside = { scene, target, done: () => { mat.userData.ready = true; } };
        images.set(src, me); scene.add(me); added = true;
    }
    if (added) warmStart();
    // another aircraft, or fitted otherwise: what nothing wears any more is thrown away, or every one ever flown would stay
    const now = `${save.plane} ${JSON.stringify(dressed)}`;
    if (now !== worn) {
        worn = now;
        const on = new Set([...images.values()].map(me => me.material));
        for (const [key, m] of materials) if (!on.has(m)) { m.dispose(); materials.delete(key); }
    }
}
// is there fresh water where the image would be seen, and is it in the picture: the level, or null
function seen(model) {
    model.getWorldPosition(_p);
    let h = freshLevel(_p.x, _p.z);
    for (let i = 0; i < 2; i++) {
        // (where the sight to the image meets the water)
        const l = h ?? freshLevel(camera.position.x, camera.position.z);
        if (l === null || camera.position.y <= l) return null;
        _m.set(_p.x, 2 * l - _p.y, _p.z);
        const t = (camera.position.y - l) / Math.max(0.01, camera.position.y - _m.y);
        h = freshLevel(camera.position.x + (_m.x - camera.position.x) * t, camera.position.z + (_m.z - camera.position.z) * t);
        if (h === null) return null;
    }
    const over = _p.y - h;
    if (over < -1 || over > TOP || camera.position.distanceTo(_p) > FAR) return null;
    ball.center.set(_p.x, 2 * h - _p.y, _p.z); ball.radius = 14;
    see.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); view.setFromProjectionMatrix(see, camera.coordinateSystem);
    return view.intersectsSphere(ball) ? h : null;
}

// once a frame, before the world is drawn. on: the world is what is shown (not the hangar)
export function lakeMirrorFrame(dt, on) {
    const t = tier(), allowed = on && (t === "high" || t === "ultra");
    // (the whole aeroplane: the model and what is fitted to it, floats and the like)
    const model = allowed && plane.visible ? plane : null, at = model ? seen(model) : null;
    let want = 0;
    if (at !== null) { level = at; const x = Math.min(1, Math.max(0, (TOP - (_p.y - at)) / (TOP - FULL))); want = x * x * (3 - 2 * x); }
    if (want > 0) {
        if (!target) { target = new THREE.RenderTarget(2, 2, { type: THREE.HalfFloatType, samples: 4 }); picture.value = target.texture; }
        if (model !== root || (age -= 1) <= 0) { if (model !== root) k = 0; root = model; age = 30; gather(model); }
        again();
        warmStep(3, { renderer, camera }, o => !!o.userData.aside);
    }
    const all = want > 0 && images.size > 0 && !waiting().length;
    // (in and out softly, whatever comes and goes)
    k += ((all ? want : 0) - k) * Math.min(1, dt * 4);
    if (!(k > 0.005) || !allowed || !root) { k = 0; uK.value = 0; return; }
    renderer.getDrawingBufferSize(size);
    const w = Math.max(2, Math.round(size.x / 2)), h = Math.max(2, Math.round(size.y / 2));
    if (target.width !== w || target.height !== h) target.setSize(w, h);
    flip.makeScale(1, -1, 1).setPosition(0, 2 * level, 0);
    root.updateMatrixWorld();
    for (const [src, me] of images) {
        let shown = me.material.userData.ready; for (let o = src; o && shown && o !== root.parent; o = o.parent) shown = o.visible;
        me.visible = shown;
        if (shown) { me.matrixWorld.multiplyMatrices(flip, src.matrixWorld); if (src.isSkinnedMesh) me.bindMatrixInverse.copy(src.bindMatrixInverse); }
    }
    uLevel.value = level; uK.value = k;
    const e = camera.matrixWorld.elements, rl = Math.hypot(e[0], e[2]) || 1, fl = Math.hypot(e[8], e[10]) || 1;
    uAxes.value.set(e[0] / rl, e[2] / rl, -e[8] / fl, -e[10] / fl);
    uProj.value.set(camera.projectionMatrix.elements[0], camera.projectionMatrix.elements[5]);
    root.getWorldPosition(_p); uOver.value = Math.max(0.5, _p.y - level);
    const was = renderer.getRenderTarget(), mrt = renderer.getMRT(), clear = renderer.autoClear, alpha = renderer.getClearAlpha(); renderer.getClearColor(_c);
    renderer.setMRT(null); renderer.autoClear = true; renderer.setClearColor(0x000000, 0);
    renderer.setRenderTarget(target); renderer.render(scene, camera);
    renderer.setRenderTarget(was); renderer.setMRT(mrt); renderer.autoClear = clear; renderer.setClearColor(_c, alpha);
}
// for the tests
export const lakeMirrorNow = () => ({ k: uK.value, level: uLevel.value, parts: images.size, waiting: waiting().length, shaders: materials.size, made: !!target });
