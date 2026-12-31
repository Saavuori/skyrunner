import * as THREE from "three";
import { Fn, If, cameraPosition, clamp, dot, float, materialColor, max, mix, normalWorld, positionWorld, screenUV, smoothstep, texture, vec2, vec3, vec4 } from "three/tsl";
import { uniform } from "./uniforms.js";
import { asLight, lightU, skyUniforms } from "./sky.js";
import { camera, renderer } from "./graphics.js";
import { warmList, warmStart, warmStep } from "./warm.js";
import { tier } from "./tier.js";
import { plane } from "../plane/model.js";
import { AIR, modelRoot } from "../plane/aircraft.js";
import { dressed } from "../plane/upgrades.js";
import { save } from "../progress.js";
import { freshLevel, st } from "../flight/physics.js";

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
scene.name = "lake mirror";
// images: what is drawn, a mesh for each material (and each skinned part, which cannot be joined); materials: by what shader
// they take; next: the joining under way
const materials = new Map(), size = new THREE.Vector2(), flip = new THREE.Matrix4(), _p = new THREE.Vector3(), _m = new THREE.Vector3();
const ball = new THREE.Sphere(), view = new THREE.Frustum(), see = new THREE.Matrix4(), _c = new THREE.Color();
let images = [], next = null, have = "", worn = "", gearAt = 1, target = null, k = 0, level = 0, longest = 0;   // (longest: ms, the dearest step of a joining, for the tests)
// (the shaders not yet made: render/warm.js makes them, off the frame)
const waiting = () => images.filter(me => !me.material.userData.ready);
warmList.add(waiting);

// a material whose shader is yet to be made. One not made in RETRY ms (a hidden tab, a lost call) is put aside for a new one
// and asked for again: the lake is drawn without the image until then, and nothing waits
const RETRY = 15000;
function fresh(source) { const m = imageMaterial(source); m.userData.ready = false; m.userData.since = performance.now(); m.userData.source = source; return m; }
const aside = m => ({ scene, target, done: () => { m.userData.ready = true; } });
function again() {
    for (const [key, old] of materials) if (!old.userData.ready && performance.now() - old.userData.since > RETRY) {
        const m = fresh(old.userData.source); materials.set(key, m);
        for (const me of images) if (me.material === old) { me.material = m; me.userData.aside = aside(m); }
        warmStart();
    }
}

// what the aeroplane shows, gathered by material: the control surfaces stay as they are at that moment, the propellers are
// left out (they turn), the undercarriage is taken where it came to rest
function collect(model, sig) {
    model.updateMatrixWorld(true);
    const back = new THREE.Matrix4().copy(model.matrixWorld).invert(), turning = new Set((AIR.rig ? AIR.rig.props : []).map(q => q.node));
    const groups = new Map();
    model.traverseVisible(o => {
        if (!o.isMesh || o.isInstancedMesh || o.isBatchedMesh || !o.material || Array.isArray(o.material) || o.material.transparent || !o.geometry.attributes.position) return;
        for (let q = o; q && q !== model; q = q.parent) if (turning.has(q)) return;
        // (not what is too small to be seen in water: nobs and dials)
        if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere(); if (o.geometry.boundingSphere.radius * o.scale.y <= 0.2) return;
        // (one for each kind of shader it takes: the part's look, skinned or not, what its shape carries)
        const key = `${o.material.uuid} ${!!o.isSkinnedMesh} ${Object.keys(o.geometry.attributes).sort().join()}`;
        const id = o.isSkinnedMesh ? `${key} ${o.uuid}` : key;
        let g = groups.get(id); if (!g) groups.set(id, g = { key, source: o.material, parts: [] });
        g.parts.push({ mesh: o, at: new THREE.Matrix4().multiplyMatrices(back, o.matrixWorld) });
    });
    return { sig, todo: [...groups.values()], made: [] };
}
// the shapes of a group as one, in the aeroplane's own frame
function join(parts) {
    const names = Object.keys(parts[0].mesh.geometry.attributes);
    let verts = 0, inds = 0;
    for (const { mesh: { geometry: g } } of parts) { verts += g.attributes.position.count; inds += g.index ? g.index.count : g.attributes.position.count; }
    const out = new THREE.BufferGeometry(), index = new Uint32Array(inds), data = {};
    for (const n of names) data[n] = new Float32Array(verts * parts[0].mesh.geometry.attributes[n].itemSize);
    let v0 = 0, i0 = 0; const p = new THREE.Vector3(), nm = new THREE.Matrix3();
    for (const { mesh: { geometry: g }, at } of parts) {
        const count = g.attributes.position.count; nm.getNormalMatrix(at);
        for (const n of names) {
            const a = g.attributes[n], s = a.itemSize, d = data[n];
            for (let i = 0; i < count; i++) {
                if (n === "position") p.fromBufferAttribute(a, i).applyMatrix4(at).toArray(d, (v0 + i) * s);
                else if (n === "normal") p.fromBufferAttribute(a, i).applyMatrix3(nm).normalize().toArray(d, (v0 + i) * s);
                else for (let c = 0; c < s; c++) d[(v0 + i) * s + c] = a.getComponent(i, c);
            }
        }
        if (g.index) for (let i = 0; i < g.index.count; i++) index[i0++] = g.index.getX(i) + v0;
        else for (let i = 0; i < count; i++) index[i0++] = v0 + i;
        v0 += count;
    }
    for (const n of names) out.setAttribute(n, new THREE.BufferAttribute(data[n], parts[0].mesh.geometry.attributes[n].itemSize));
    out.setIndex(new THREE.BufferAttribute(index, 1));
    return out;
}
// one group joined a frame (no long frame for it); when all are, they take the old ones' place
function build() {
    const g = next.todo.pop();
    if (g) {
        let mat = materials.get(g.key);
        if (!mat) materials.set(g.key, mat = fresh(g.source));
        const src = g.parts[0].mesh;
        let me;
        if (src.isSkinnedMesh) { me = new THREE.SkinnedMesh(src.geometry, mat); me.bindMode = src.bindMode; me.bind(src.skeleton, src.bindMatrix); me.userData.of = src; }
        else me = new THREE.Mesh(join(g.parts), mat);
        me.frustumCulled = false; me.matrixAutoUpdate = false; me.matrixWorldAutoUpdate = false; me.name = "lake image";
        me.userData.aside = aside(mat);
        next.made.push(me);
    }
    if (next.todo.length) return;
    for (const me of images) { scene.remove(me); if (!me.userData.of) me.geometry.dispose(); }
    images = next.made; for (const me of images) scene.add(me);
    have = next.sig; next = null;
    warmStart();
    // another aircraft, or fitted otherwise: what nothing wears any more is thrown away, or every one ever flown would stay
    const now = `${save.plane} ${JSON.stringify(dressed)}`;
    if (now !== worn) {
        worn = now;
        const on = new Set(images.map(me => me.material));
        for (const [key, m] of materials) if (!on.has(m)) { m.dispose(); materials.delete(key); }
    }
}
// is the joined aeroplane still the one shown: its model, what is fitted, and the undercarriage once it has stopped moving
// (from the cockpit the outside is put away: what was joined stays)
function keep(model) {
    if (AIR.cockpitView) { if (next) build(); return; }
    if (st.gear === st.gearTo) gearAt = st.gear;
    const sig = `${modelRoot().uuid} ${save.plane} ${JSON.stringify(dressed)} ${gearAt}`;
    if (sig !== have && (!next || next.sig !== sig)) next = collect(model, sig);
    if (next) { const t = performance.now(); build(); longest = Math.max(longest, performance.now() - t); }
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
        keep(model);
        again();
        warmStep(3, { renderer, camera }, o => !!o.userData.aside);
    }
    const all = want > 0 && images.length > 0 && !waiting().length;
    // (in and out softly, whatever comes and goes)
    k += ((all ? want : 0) - k) * Math.min(1, dt * 4);
    if (!(k > 0.005) || !allowed || !images.length) { k = 0; uK.value = 0; return; }
    renderer.getDrawingBufferSize(size);
    const w = Math.max(2, Math.round(size.x / 2)), h = Math.max(2, Math.round(size.y / 2));
    if (target.width !== w || target.height !== h) target.setSize(w, h);
    plane.updateMatrixWorld();
    flip.makeScale(1, -1, 1).setPosition(0, 2 * level, 0);
    for (const me of images) {
        me.visible = plane.visible && me.material.userData.ready;
        const src = me.userData.of;
        if (src) { me.matrixWorld.multiplyMatrices(flip, src.matrixWorld); me.bindMatrixInverse.copy(src.bindMatrixInverse); }
        else me.matrixWorld.multiplyMatrices(flip, plane.matrixWorld);
    }
    uLevel.value = level; uK.value = k;
    const e = camera.matrixWorld.elements, rl = Math.hypot(e[0], e[2]) || 1, fl = Math.hypot(e[8], e[10]) || 1;
    uAxes.value.set(e[0] / rl, e[2] / rl, -e[8] / fl, -e[10] / fl);
    uProj.value.set(camera.projectionMatrix.elements[0], camera.projectionMatrix.elements[5]);
    plane.getWorldPosition(_p); uOver.value = Math.max(0.5, _p.y - level);
    const was = renderer.getRenderTarget(), mrt = renderer.getMRT(), clear = renderer.autoClear, alpha = renderer.getClearAlpha(); renderer.getClearColor(_c);
    renderer.setMRT(null); renderer.autoClear = true; renderer.setClearColor(0x000000, 0);
    renderer.setRenderTarget(target); renderer.render(scene, camera);
    renderer.setRenderTarget(was); renderer.setMRT(mrt); renderer.autoClear = clear; renderer.setClearColor(_c, alpha);
}
// for the tests
export const lakeMirrorNow = () => ({ k: uK.value, level: uLevel.value, parts: images.length, waiting: waiting().length, shaders: materials.size, made: !!target, longest: +longest.toFixed(1) });
