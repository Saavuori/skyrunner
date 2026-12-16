import * as THREE from "three";
import { rng } from "../util.js";
import { canvas, canvasTex, lin, renderer, scene, tileNoise } from "./graphics.js";
import { cloudShade, fogDensity, hazeColor, skyColor, skyUniforms, srgbOut } from "./sky.js";
import { abs, clamp, cameraPosition, dot, exp, float, fract, length, max, min, mix, normalize, positionWorld, pow, reflect, smoothstep, step, texture, uniform, vec2, vec3 } from "three/tsl";

// ---------- sea: sky reflections, sun glint, moving ripples, and see-through shallows ----------
function makeWaterNormals() {
    const S = 256, r = rng(4242), waves = [];
    for (let i = 0; i < 26; i++) { let kx = Math.round((r() - 0.5) * (4 + i)), ky = Math.round((r() - 0.5) * (4 + i)); if (!kx && !ky) kx = 1; waves.push([kx, ky, 1 / Math.hypot(kx, ky) ** 1.2, r() * 6.28]); }
    const hgt = new Float32Array(S * S);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { let h = 0; for (const [kx, ky, a, p] of waves) h += a * Math.sin((kx * x + ky * y) / S * 6.2832 + p); hgt[y * S + x] = h; }
    const [c, g] = canvas(S, S), img = g.createImageData(S, S), k = 2.2;
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
        const dx = (hgt[y * S + (x + 1) % S] - hgt[y * S + (x + S - 1) % S]) * k, dy = (hgt[((y + 1) % S) * S + x] - hgt[((y + S - 1) % S) * S + x]) * k;
        const l = Math.hypot(dx, dy, 1), i = (y * S + x) * 4;
        img.data[i] = (-dx / l * 0.5 + 0.5) * 255; img.data[i + 1] = (-dy / l * 0.5 + 0.5) * 255; img.data[i + 2] = (1 / l * 0.5 + 0.5) * 255; img.data[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    const t = canvasTex(c, false); t.anisotropy = 8;
    return t;
}
export const noiseTex = (() => {
    const S = 256, a = tileNoise(S, [[8, 0.45], [16, 0.25], [32, 0.15], [64, 0.1], [128, 0.05]], 11), b = tileNoise(S, [[4, 0.5], [8, 0.3], [16, 0.2]], 29);
    const [c, g] = canvas(S, S), img = g.createImageData(S, S);
    for (let i = 0; i < S * S; i++) { img.data[i * 4] = a[i] * 255; img.data[i * 4 + 1] = b[i] * 255; img.data[i * 4 + 2] = 128; img.data[i * 4 + 3] = 255; }
    g.putImageData(img, 0, 0);
    return canvasTex(c, false);
})();
// world-space textures are sampled relative to an origin that snaps to whole 4096 m tiles near the camera, for precision far from home
export const texOrigin = new THREE.Vector2();
// shore map: the islands' heights seen from above, over a square around the camera, so the sea knows
// how shallow it is and can draw surf rolling in over the shallows (redrawn when the camera moves on)
export const SHORE = { size: 6000, rt: new THREE.RenderTarget(1024, 1024, { depthBuffer: true }), cam: new THREE.OrthographicCamera(-3000, 3000, 3000, -3000, 1, 1000), at: new THREE.Vector2(1e9, 1e9), dirty: true, extra: [] };
SHORE.rt.texture.generateMipmaps = false;
SHORE.cam.rotation.x = -Math.PI / 2;
SHORE.cam.layers.set(1);
SHORE.mat = new THREE.MeshBasicNodeMaterial({ colorNode: vec3(clamp(positionWorld.y.add(8).div(12), 0, 1), 0, 0), fog: false, toneMapped: false });
export function drawShore(x, z) {
    SHORE.at.set(Math.round(x / 500) * 500, Math.round(z / 500) * 500);
    SHORE.cam.position.set(SHORE.at.x, 500, SHORE.at.y); SHORE.cam.updateMatrixWorld();
    const bg = scene.background, fog = scene.fogNode, cc = renderer.getClearColor(new THREE.Color()), ca = renderer.getClearAlpha();
    scene.background = null; scene.fogNode = null; scene.overrideMaterial = SHORE.mat;
    renderer.setClearColor(0x000000, 1);
    renderer.setRenderTarget(SHORE.rt); renderer.clear(); renderer.render(scene, SHORE.cam);
    scene.overrideMaterial = null;
    // and whatever draws its own heights (the streamed tiles: world/stream.js drawStreamShore), over the same picture
    const ac = renderer.autoClear; renderer.autoClear = false;
    for (const f of SHORE.extra) f(renderer, SHORE.cam);
    renderer.autoClear = ac;
    renderer.setRenderTarget(null);
    scene.background = bg; scene.fogNode = fog; scene.overrideMaterial = null;
    renderer.setClearColor(cc, ca);
    SHORE.dirty = false;
}
export const seaU = { uTime: uniform(0), uOrigin: uniform(texOrigin), uDeep: uniform(new THREE.Color("#0b3a56")), uDensity: fogDensity, uShoreAt: uniform(SHORE.at), uShoreSize: uniform(SHORE.size), uSunI: uniform(1), uSunC: uniform(new THREE.Color(1, 0.92, 0.78)) };
// GLSL's mat2(a, b, c, d) * q, with the matrix given column by column
const m2 = (a, b, c, d, q) => vec2(q.x.mul(a).add(q.y.mul(c)), q.x.mul(b).add(q.y.mul(d)));
const seaMaterial = () => {
    const S = seaU, W = positionWorld, normals = makeWaterNormals();
    const p = W.xz.sub(S.uOrigin), dist = length(cameraPosition.sub(W));
    // each layer turns the ripple map by a different angle and scale; integer matrices keep the 4096 m snap seamless
    const q = p.div(4096), bias = clamp(dist.sub(400).div(1500), 0, 1.5);
    // calm and choppy patches, as wind slicks on a real sea
    const rough = mix(0.45, 1.15, smoothstep(0.3, 0.7, texture(noiseTex, m2(1, 2, -2, 1, q)).r));
    // fine ripples fade out with distance before they can shimmer
    const ripple = (uv, biased) => (biased ? texture(normals, uv).bias(bias) : texture(normals, uv)).xy.mul(2).sub(1);
    const t = S.uTime;
    // each layer's strength wanders with its own slow noise (at scales that share no period with the layer), so no
    // repeat of the ripple map lines up into a grid when the sea is seen from high up
    const wander = (a, b, c, d, ch, lo = 0.25) => mix(float(lo), float(1.35), smoothstep(0.2, 0.8, texture(noiseTex, m2(a, b, c, d, q).add(0.31))[ch]));
    // the swell: a long, slow layer kilometres across, the same ripple map turned and stretched
    const swell = ripple(m2(3, 1, -1, 3, q).add(vec2(0.0011, 0.0007).mul(t)), true).mul(0.22).mul(smoothstep(4000, 16000, dist).oneMinus());
    const g = ripple(m2(16, -16, 16, 16, q).add(vec2(0.003, -0.004).mul(t)), true).mul(0.3).mul(smoothstep(1500, 7000, dist).mul(0.75).oneMinus()).mul(wander(5, -3, 3, 5, "g"))
        .add(ripple(m2(48, -16, 16, 48, q).add(vec2(0.012, 0.007).mul(t)), true).mul(0.22).mul(smoothstep(1200, 4000, dist).oneMinus()).mul(wander(7, 4, -4, 7, "r", 0.4)))
        .add(ripple(m2(112, 176, -176, 112, q).add(vec2(-0.021, 0.016).mul(t)), true).mul(0.16).mul(smoothstep(250, 1200, dist).oneMinus()).mul(wander(13, -9, 9, 13, "g", 0.5)))
        .add(ripple(m2(368, -144, 144, 368, q).add(vec2(0.03, 0.02).mul(t)), false).mul(0.1).mul(smoothstep(100, 450, dist).oneMinus()))
        .add(swell)
        .mul(rough);
    const N = normalize(vec3(g.x, 1, g.y)), V = normalize(cameraPosition.sub(W));
    const fres = pow(max(dot(N, V), 0).oneMinus(), 5).mul(0.98).add(0.02);
    const R0 = reflect(V.negate(), N), R = vec3(R0.x, abs(R0.y), R0.z);
    const nh = max(dot(N, normalize(V.add(skyUniforms.uSun))), 0);
    // under a cloud's shadow the sun's glint goes out and the water darkens
    const shade = cloudShade(W).oneMinus();
    const spec = pow(nh, 900).mul(6).add(pow(nh, 120).mul(0.25)).mul(shade).mul(S.uSunI);
    const col = mix(S.uDeep.mul(shade.mul(0.3).add(0.7)), skyColor(R), fres).add(S.uSunC.mul(spec));
    const a = clamp(mix(0.9, 1, fres).add(spec), 0, 1);
    // surf: how deep the water is here, from the shore map; foam lines roll in towards the beach
    // over the last few metres of depth, broken up along their length, and wash up on the sand.
    // (Worked out everywhere and masked, since a texture can't be sampled inside a branch in WebGPU.)
    const su = p.add(S.uOrigin).sub(S.uShoreAt).div(S.uShoreSize).add(0.5);
    // (faded out over the map's last 400 m, so its square edge never shows as a line across the water)
    const edge = min(min(su.x, su.x.oneMinus()), min(su.y, su.y.oneMinus())).mul(S.uShoreSize);
    const onMap = smoothstep(20, 400, edge), inside = onMap.mul(step(dist, 3200));
    // (read as su is, unflipped: the map's rows run with z on both backends, as checked from straight above. Flipped, as
    // it was, each island's shallows showed mirrored across the map's middle: a ghost shelf in open water)
    // (four reads 1.5 texels apart, averaged: where the streamed ground's tiles of different detail meet, their heights
    // differ a little, and one read would show that as a straight seam in the shallows' colour)
    const so = float(1.5 / 1024), sh = texture(SHORE.rt.texture, su.add(vec2(so, so))).r.add(texture(SHORE.rt.texture, su.add(vec2(so.negate(), so))).r)
        .add(texture(SHORE.rt.texture, su.add(vec2(so, so.negate()))).r).add(texture(SHORE.rt.texture, su.sub(vec2(so, so))).r).mul(0.25);
    const depth = float(8).sub(sh.mul(12));
    const brk = texture(noiseTex, p.div(61)).r, brk2 = texture(noiseTex, p.div(23)).g;
    const zone = smoothstep(4.5, 1.5, depth).mul(smoothstep(-0.2, 0.15, depth));
    const ph = fract(depth.mul(0.45).add(t.mul(0.13)).add(brk.mul(0.8)));
    const crest = smoothstep(0.7, 0.88, ph).mul(smoothstep(0.88, 0.99, ph).oneMinus()).mul(smoothstep(0.35, 0.65, brk2.add(brk.mul(0.4))));
    const wash = smoothstep(0.9, 0.2, depth).mul(smoothstep(0.5, 0.95, ph).mul(0.6).add(0.4));
    const foam = clamp(zone.mul(crest.add(wash.mul(0.6))), 0, 0.9).mul(smoothstep(1800, 3200, dist).oneMinus()).mul(inside);
    // the shallows: turquoise over the sand, clearer the shallower, out to about 7 m of depth (on the map round the
    // camera; beyond it the sea is all deep blue, as it was)
    const shallow = smoothstep(7, 0.6, depth).mul(onMap).mul(smoothstep(3000, 2000, dist));
    const turq = vec3(0.16, 0.56, 0.58).mul(shade.mul(0.35).add(0.65));
    const colS = mix(col, mix(turq, col, fres.mul(0.8)), shallow.mul(0.6));
    // see-through over the shallows, more so the shallower (the seabed shows, then the sand at the water's edge), and
    // all but opaque in deep water, where only the dark floor would show
    const clear = shallow.mul(smoothstep(5, 0.8, depth));
    // (and opaque where it is deeper, the floor's dark colour mixed in as it showed through before: else the ground
    // under the sea showed faintly through deep water too, and where the streamed tiles end, the edge between them and
    // the floor was a straight line across the sea)
    const aS = mix(float(1), a.mul(mix(float(0.62), float(0.35), smoothstep(2.5, 0.3, depth))), clear);
    const colD = mix(colS, mix(colS, vec3(0.027, 0.165, 0.251), a.oneMinus()), clear.oneMinus());
    // the waterline: a thin unbroken line of white water where the sea meets the beach, seen from far off
    // (wider with distance, so from 1,500 ft the island still has its white rim of surf)
    const line = smoothstep(dist.mul(0.0011).add(0.5), 0.12, depth).mul(smoothstep(-0.25, 0.02, depth)).mul(smoothstep(0.2, 0.55, brk.add(brk2.mul(0.5)))).mul(onMap).mul(smoothstep(3200, 2400, dist)).mul(0.8);
    const foamAll = max(foam, line);
    const col2 = mix(colD, vec3(0.9, 0.94, 0.95).mul(shade.mul(0.25).add(0.75)), foamAll), a2 = max(aS, foamAll);
    const f = exp(fogDensity.mul(fogDensity).mul(dist).mul(dist).negate()).oneMinus();
    return new THREE.MeshBasicNodeMaterial({ colorNode: srgbOut(mix(col2, hazeColor(V.negate()), f)), opacityNode: mix(a2, 1, f), transparent: true, fog: false, toneMapped: false });
};
// The sea and the dark floor under it follow the camera out to the far plane (main.js scales them to it). Their grid
// is fine near the middle and coarse at the rim (a point at t in [-1, 1] across sits at t·|t|), so the planet's curve
// (render/curve.js, which bends vertices) bends them smoothly.
function seaGrid(n = 96) {
    const g = new THREE.PlaneGeometry(2, 2, n, n), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); p.setXY(i, x * Math.abs(x), y * Math.abs(y)); }
    return g;
}
export const sea = new THREE.Mesh(seaGrid(), seaMaterial());
sea.rotation.x = -Math.PI / 2; sea.frustumCulled = false; sea.renderOrder = -1;
export const floor = new THREE.Mesh(seaGrid(48), new THREE.MeshBasicNodeMaterial({ color: lin("#072a40"), toneMapped: false }));
floor.rotation.x = -Math.PI / 2; floor.position.y = -24.5; floor.frustumCulled = false;
// the sea's reach: half its width (m), at least the 30 km it always had
export function seaReach(r) { sea.scale.set(r, r, 1); floor.scale.set(r, r, 1); }
seaReach(30000);
scene.add(sea, floor);
