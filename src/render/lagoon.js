import * as THREE from "three";
import { abs, clamp, dot, float, floor, length, max, min, mix, mx_noise_float, normalize, select, smoothstep, step, texture, uv, vec2, vec3, vec4 } from "three/tsl";
import { uniform } from "./uniforms.js";
import { SEALOOK } from "../data/graphics.js";
import { frame, frameNo } from "../world/origin.js";
import { renderer } from "./graphics.js";

// ---------- lagoons and reefs, drawn (Medium and up) ----------
// Round a warm island the sea is not deep at once: a shelf of pale sand and coral, up to several hundred metres wide,
// ends in a reef on which the swell breaks, and beyond it the bottom falls away. None of that is in the heights (nothing
// here is read by the physics or by anything that places things): it is a picture round the camera, LAGOON.size across,
// made from the land seen from above. First the heights; then, by jump flooding, how far each point is from the nearest
// land; then, at each point, how far across its lagoon it lies (red: 0 at the shore, 1 at the reef's edge), how open it is
// to the wind's waves or the swell (green), how whole the reef is there (blue: none in its passes and on coasts without
// one) and the lagoon's width in metres (alpha, 0 in cold water). The width and the passes come from noise on the planet
// itself, so they are the same whatever flat frame the game is in. render/sea.js colours the water by it.
const L = SEALOOK.lagoon, N = L.map;
const target = (o = {}) => { const t = new THREE.RenderTarget(N, N, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: false, ...o }); return t; };
const near = { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter };
export const LAGOON = { size: L.size, at: new THREE.Vector2(1e9, 1e9), map: null, frameNo: -1, dirty: true, t: -1e9, drawn: 0 };
let P = null;   // the passes, made when first wanted
const uAt = uniform(LAGOON.at), uStep = uniform(1), uUp = uniform(new THREE.Vector2(0, -1)), uSwellUp = uniform(new THREE.Vector2(0, -1));
const uAnchor = uniform(new THREE.Vector3()), uEast = uniform(new THREE.Vector3()), uNorth = uniform(new THREE.Vector3()), uR = uniform(1);
const quad = new THREE.QuadMesh();
function make() {
    const heights = new THREE.RenderTarget(N, N, { depthBuffer: true, generateMipmaps: false }), a = target(near), b = target(near);
    LAGOON.map = target({ minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }); LAGOON.map.texture.name = "lagoons";
    const cam = new THREE.OrthographicCamera(-L.size / 2, L.size / 2, L.size / 2, -L.size / 2, 1, 8000);
    cam.rotation.x = -Math.PI / 2; cam.layers.set(1);
    // (where this pixel will be found when the picture is read)
    const at = uv(), px = floor(at.mul(N));
    const pass = node => { const m = new THREE.NodeMaterial(); m.depthTest = m.depthWrite = false; m.fragmentNode = node; return m; };
    // (render/sea.js SHORE.mat: the height + 8 m over 12; land from `land` m up)
    const dry = q => step((L.land + 8) / 12, texture(heights.texture, q).level(0).r);
    const seed = pass(vec4(px, dry(at), 1));
    const jump = src => {
        let best = vec4(0), far = float(1e9);
        for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
            const q = at.add(vec2(i, j).mul(uStep).div(N)), s = texture(src.texture, q).level(0);
            const inside = step(0, q.x).mul(step(0, q.y)).mul(step(q.x, 1)).mul(step(q.y, 1)).mul(s.z);
            const d = select(inside.greaterThan(0.5), length(s.xy.sub(px)), float(1e9)).toVar(), closer = d.lessThan(far);
            best = select(closer, vec4(s.xy, 1, 1), best).toVar(); far = min(far, d).toVar();
        }
        return pass(best);
    };
    const last = src => {
        const s = texture(src.texture, at).level(0), d = mix(float(9000), length(s.xy.sub(px)).mul(L.size / N), s.z);
        // the place on the planet, in metres from its middle
        const xz = at.sub(0.5).mul(L.size).add(uAt), U = normalize(uAnchor.add(uEast.mul(xz.x.div(uR))).sub(uNorth.mul(xz.y.div(uR))));
        const n = (m, o) => mx_noise_float(U.mul(uR).div(m).add(o));
        const wide = mix(float(L.width[0]), float(L.width[1]), smoothstep(-0.45, 0.5, n(L.vary, 3.1)));
        const reef = smoothstep(L.bare - 0.12, L.bare + 0.12, n(L.vary * 1.7, 71.3)), open = smoothstep(L.pass * 0.45, L.pass, abs(n(L.passes, 17.7)));
        // (a coast without a reef keeps a narrow shelf)
        const width = wide.mul(mix(float(L.shelf), float(1), reef));
        const wander = n(980, 5.5).mul(0.42).add(n(390, 9.2).mul(0.24)).add(n(150, 1.7).mul(0.11)).mul(smoothstep(0, 0.7, d.div(width)));
        const warm = smoothstep(L.warm[0], L.warm[1], abs(U.y)).oneMinus();
        const shelter = dir => { let k = float(0); for (const r of L.lee) k = max(k, dry(at.add(dir.mul(r / L.size))).mul(1 - r / (L.lee[L.lee.length - 1] * 1.4))); return k.oneMinus(); };
        // the side that faces the wind or the swell has the surf; a little wraps round to the other
        const outward = px.sub(s.xy).div(max(length(px.sub(s.xy)), 1)), faces = dir => smoothstep(-0.55, 0.65, dot(outward, dir)).mul(0.92).add(0.08);
        return pass(vec4(clamp(d.div(width).add(wander), 0, 9), max(shelter(uUp).mul(faces(uUp)), shelter(uSwellUp).mul(faces(uSwellUp))), reef.mul(open), width.mul(warm)));
    };
    P = { heights, a, b, cam, seed, ab: jump(a), ba: jump(b), lastA: last(a), lastB: last(b) };
}
// is it time to draw it again: the camera has moved on, the frame has changed, or the land has (at most every few seconds)
export const lagoonsDue = (x, z, t) => LAGOON.frameNo !== frameNo || Math.abs(x - LAGOON.at.x) > L.move || Math.abs(z - LAGOON.at.y) > L.move || (LAGOON.dirty && Math.abs(t - LAGOON.t) > L.every);
// draws it round (x, z); heights(target, camera) draws the land's heights (render/sea.js); up, swellUp: where the wind and the swell come from
export function drawLagoons(x, z, t, heights, up, swellUp) {
    if (!P) make();
    LAGOON.at.set(Math.round(x / 500) * 500, Math.round(z / 500) * 500); LAGOON.frameNo = frameNo; LAGOON.dirty = false; LAGOON.t = t; LAGOON.drawn++;
    P.cam.position.set(LAGOON.at.x, 7000, LAGOON.at.y); P.cam.updateMatrixWorld();
    heights(P.heights, P.cam);
    uAnchor.value.fromArray(frame.anchor); uEast.value.fromArray(frame.east); uNorth.value.fromArray(frame.north); uR.value = frame.R;
    uUp.value.copy(up); uSwellUp.value.copy(swellUp);
    const was = renderer.getRenderTarget(), mrt = renderer.getMRT(); renderer.setMRT(null);
    const run = (m, to) => { quad.material = m; renderer.setRenderTarget(to); quad.render(renderer); };
    run(P.seed, P.a);
    let inA = true;
    for (let s = N / 2; s >= 1; s /= 2) { uStep.value = s; run(inA ? P.ab : P.ba, inA ? P.b : P.a); inA = !inA; }
    run(inA ? P.lastA : P.lastB, LAGOON.map);
    renderer.setRenderTarget(was); renderer.setMRT(mrt);
}
// the water's depth (m) at q by the heights the map was made from (8 m and more reads as 8): where no shelf says otherwise
export function lagoonDepth(q) {
    if (!P) make();
    const su = q.sub(uAt).div(L.size).add(0.5);
    return float(8).sub(texture(P.heights.texture, su).level(0).r.mul(12));
}
// the map for the sea's shader: at q (world x, z). t, expo, reef, width as above; on: 1 on the map in warm water, 0 off it
export function lagoonAt(q) {
    if (!P) make();
    const su = q.sub(uAt).div(L.size).add(0.5), edge = min(min(su.x, su.x.oneMinus()), min(su.y, su.y.oneMinus())).mul(L.size);
    const m = texture(LAGOON.map.texture, su).level(0).toVar();
    return { t: m.r, expo: m.g, reef: m.b, width: max(m.a, 1), on: smoothstep(100, 2500, edge).mul(smoothstep(20, 90, m.a)) };
}
