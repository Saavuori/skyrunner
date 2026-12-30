import * as THREE from "three";
import { clamp, rng } from "../util.js";
import { save } from "../progress.js";
import { islandOf } from "./islands.js";
import { SKY, SUN, camera, canvas, canvasTex, scene } from "../render/graphics.js";
import { asLight, cloudNoiseTex, hazeColor, hazeOf, lightU, skyUniforms } from "../render/sky.js";
import { paintedLight } from "../render/tone.js";
import { abs, attribute, cameraPosition, float, max, min, sqrt, cameraProjectionMatrix, cameraWorldMatrix, cos, dot, exp, floor, length, mix, modelViewMatrix, modelWorldMatrix, normalize, positionGeometry, positionView, positionWorld, pow, sin, smoothstep, texture, uv, varying, vec2, vec3, vec4 } from "three/tsl";
import { uniform } from "../render/uniforms.js";
import { noiseTex } from "../render/sea.js";
import { CF, CL, SHEAR, cloudFieldFrame, fieldAt } from "../render/cloudfield.js";
import { solidCloudFrame } from "../render/solidclouds.js";
import { applySky } from "./daytime.js";
import { st } from "../flight/physics.js";
import { CUMULUS, FORECAST, WEATHER } from "../data/weather.js";
import { epicIsles } from "./epic.js";
import { VIEW } from "../data/isleview.js";
export { WEATHER };

// ---------- clouds: cumulus built from camera-facing puffs, shaded as rounded volumes ----------
// Each puff is a soft cauliflower texture on a quad that faces the camera, shaded as if it were a ball: lit on the
// sun's side, its far side and underside in the sky's own colour, darker the deeper it sits in the cloud and the
// lower it is (flat grey bases, bright tops), with a silver lining where the sun shines through the thin edges of a
// cloud in front of it. The colours come from the atmosphere (world/daytime.js setCloudLight): white at noon, gold
// and pink at sunset, grey under an overcast, moonlit at night.
function puffTexture() {
    const N = 256, [c, g] = canvas(N, N), r = rng(77);
    // big soft lobes in the middle, then smaller and smaller ones towards the rim: a cauliflower edge
    for (const [n, r0, r1, spread] of [[14, 34, 60, 0.4], [40, 14, 30, 0.62], [90, 5, 13, 0.78]]) for (let i = 0; i < n; i++) {
        const a = r() * 6.283, d = Math.sqrt(r()) * spread * N / 2, x = N / 2 + Math.cos(a) * d, y = N / 2 + Math.sin(a) * d * 0.9, rad = r0 + r() * (r1 - r0), v = 200 + r() * 55 | 0;
        const gr = g.createRadialGradient(x, y, 0, x, y, rad);
        gr.addColorStop(0, `rgba(${v},${v},${v},0.5)`); gr.addColorStop(0.6, `rgba(${v},${v},${v},0.3)`); gr.addColorStop(1, `rgba(${v},${v},${v},0)`);
        g.fillStyle = gr; g.fillRect(0, 0, N, N);
    }
    g.globalCompositeOperation = "destination-in";
    const m = g.createRadialGradient(N / 2, N / 2, N * 0.2, N / 2, N / 2, N / 2); m.addColorStop(0, "rgba(0,0,0,1)"); m.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = m; g.fillRect(0, 0, N, N);
    return canvasTex(c, false, false);
}
export const puffTex = puffTexture();
// the light on the clouds (display colours, as the shaders mix them): the sun's, the sky's, and the light from the
// direction it comes from (the sun by day, the moon by night: world/daytime.js LIGHT): CL, in render/cloudfield.js
// The puffs' own volume, baked (where the volumetric clouds of render/vclouds.js don't run: Low): an
// atlas of four puffs, each a heap of overlapping balls whose edges a noise breaks into cauliflower, stored as how
// thick the puff is through each texel (R), the normal of its front face (G, B: x and y) and how opaque it is (A).
// The shader lights each puff by that normal, lets the sun through where it is thin (the silver lining looking
// towards the sun) and darkens it where it is thick and low.
function puffAtlas() {
    const T = 128, N = T * 2, data = new Uint8Array(N * N * 4), th = new Float32Array(T * T), r = rng(78);
    // a smooth value noise for the edges
    const G = 16, grid = Float32Array.from({ length: (G + 1) * (G + 1) }, () => r());
    for (let j = 0; j <= G; j++) for (let i = 0; i <= G; i++) if (i === G || j === G) grid[j * (G + 1) + i] = grid[(j % G) * (G + 1) + i % G];
    const vn = (x, y) => { x = (x - Math.floor(x)) * G; y = (y - Math.floor(y)) * G; const i = Math.min(G - 1, Math.floor(x)), j = Math.min(G - 1, Math.floor(y)), fx = x - i, fy = y - j, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), a = grid[j * (G + 1) + i], b = grid[j * (G + 1) + i + 1], c = grid[(j + 1) * (G + 1) + i], d = grid[(j + 1) * (G + 1) + i + 1]; return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; };
    for (let k = 0; k < 4; k++) {
        const balls = [];
        // big lobes, then smaller ones round them, higher in the middle: a heap, flatter underneath
        for (const [n, r0, r1, spread] of [[5, 0.17, 0.24, 0.16], [14, 0.08, 0.14, 0.3], [30, 0.04, 0.075, 0.38]]) for (let i = 0; i < n; i++) {
            const a = r() * 6.283, d = Math.sqrt(r()) * spread;
            balls.push([0.5 + Math.cos(a) * d, 0.5 + Math.sin(a) * d * 0.8 - 0.04, r0 + r() * (r1 - r0)]);
        }
        let mx = 0;
        for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
            const u = (x + 0.5) / T, v = (y + 0.5) / T, w = 0.75 + 0.5 * (vn(u + k * 0.37, v) * 0.65 + vn(u * 2 + 0.5, v * 2 + k * 0.21) * 0.35);
            let t = 0;
            for (const [bx, by, br] of balls) { const R = br * w, d2 = (u - bx) ** 2 + (v - by) ** 2; if (d2 < R * R) t = Math.max(t, Math.sqrt(R * R - d2)); }
            // (fading to nothing at the tile's rim)
            t *= Math.min(1, Math.max(0, (0.5 - Math.hypot(u - 0.5, v - 0.5)) * 8));
            th[y * T + x] = t; mx = Math.max(mx, t);
        }
        const ox = (k & 1) * T, oy = (k >> 1) * T;
        for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
            const t = th[y * T + x] / mx, at = (i, j) => th[Math.min(T - 1, Math.max(0, j)) * T + Math.min(T - 1, Math.max(0, i))] / mx;
            // the front face's slope: thickness changes across the texel (the face is half the thickness up)
            let nx = -(at(x + 1, y) - at(x - 1, y)) * T * 0.09, ny = -(at(x, y + 1) - at(x, y - 1)) * T * 0.09; const l = Math.hypot(nx, ny, 1);
            nx /= l; ny /= l;
            const q = ((oy + y) * N + ox + x) * 4;
            // (the canvas's rows run down, the texture's v up: y flipped so the puffs stand the right way up)
            data[q] = Math.round(t * 255); data[q + 1] = Math.round((nx * 0.5 + 0.5) * 255); data[q + 2] = Math.round((ny * 0.5 + 0.5) * 255);
            data[q + 3] = Math.round((1 - Math.exp(-t * 5)) / (1 - Math.exp(-5)) * 255);
        }
    }
    const tex = new THREE.DataTexture(data, N, N, THREE.RGBAFormat);
    tex.minFilter = THREE.LinearMipmapLinearFilter; tex.magFilter = THREE.LinearFilter; tex.generateMipmaps = true; tex.needsUpdate = true;
    return tex;
}
const puffAtlasTex = puffAtlas();
// Each puff is a quad (four vertices at its centre, pushed out to its corners in view space), so it always faces you.
function cloudMaterial(dark) {
    const aCorner = attribute("aCorner", "vec2"), aSize = attribute("aSize", "float"), aRot = attribute("aRot", "float");
    const mv0 = modelViewMatrix.mul(vec4(positionGeometry, 1)), d = mv0.z.negate();
    const mv = vec4(mv0.xy.add(aCorner.mul(aSize)), mv0.z, mv0.w);
    const cr = cos(aRot), sr = sin(aRot);
    // (which of the atlas's four puffs: from the puff's turn)
    const tile = floor(aRot.mul(0.6366)).mod(4), tileO = vec2(tile.mod(2), floor(tile.mul(0.5))).mul(0.5);
    const vUv = varying(vec2(cr.mul(aCorner.x).sub(sr.mul(aCorner.y)), sr.mul(aCorner.x).add(cr.mul(aCorner.y))).add(0.5)), vTile = varying(tileO);
    const vCS = varying(vec2(cr, sr));
    const vQ = varying(aCorner.mul(2)), vShade = varying(attribute("aShade", "float")), vY = varying(positionGeometry.y.add(aCorner.y.mul(aSize)));
    const vFog = varying(hazeOf(d));
    const vDir = varying(cameraWorldMatrix.mul(vec4(mv.xyz, 0)).xyz), vFade = varying(smoothstep(aSize.mul(0.3), aSize.mul(1.3), d));
    // (the turned quad's corners reach past the puff's own tile: held to its edge, which is empty)
    const t = texture(puffAtlasTex, vUv.clamp(0.01, 0.99).mul(0.5).add(vTile));
    // a flat base: the cloud's underside cut level (the puffs' lowest is at the cloud's own height)
    const base = smoothstep(-6, 14, vY);
    // the normal: the baked face's, turned back from the atlas into the quad, then from view into world space;
    // blended with the puff's ball so the whole puff still rounds off
    const nb = t.gb.mul(2).sub(1), c = vCS.x, s2 = vCS.y, nq = vec2(c.mul(nb.x).add(s2.mul(nb.y)), s2.mul(nb.x).negate().add(c.mul(nb.y)));
    const q = vQ, r2 = dot(q, q), ball = vec3(q.x, q.y, sqrt(max(float(1).sub(r2), 0)).add(0.15));
    const nv = normalize(mix(ball, vec3(nq, sqrt(max(float(1).sub(dot(nq, nq)), 0.05))), 0.45));
    const N = normalize(cameraWorldMatrix.mul(vec4(nv, 0)).xyz);
    const V = normalize(vDir), L = CL.uL;
    const thick = t.r, wrap = dot(N, L).mul(0.5).add(0.5), deep = mix(0.3, 1, vShade), low = smoothstep(-5, 140, vY);
    // direct light, with some always getting through (light scatters many times inside a cloud); the thick middles
    // of low puffs darker
    const sunT = pow(wrap, 1.6).mul(0.95).add(0.08).mul(deep).mul(mix(0.45, 1, low)).mul(mix(1.05, 0.8, thick.mul(low.oneMinus())));
    const ambT = N.y.mul(0.25).add(0.75).mul(mix(0.62, 1, low)).mul(mix(0.8, 1, vShade));
    // forward scattering: looking towards the sun the thin parts glow (the silver lining), the thick ones less
    const vl = max(dot(V, L), 0), fwd = pow(vl, 8), rim = pow(thick.oneMinus(), 2).mul(smoothstep(0.02, 0.2, t.a));
    const col = CL.uAmbC.mul(ambT).add(CL.uSunC.mul(sunT).mul(0.78)).add(CL.uSunC.mul(fwd.mul(rim).mul(1.4).add(pow(vl, 3).mul(0.1)))).mul(dark ? CL.uDark.mul(0.55) : 1);
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false, toneMapped: false });
    m.vertexNode = cameraProjectionMatrix.mul(mv);
    asLight(m).colorNode = mix(paintedLight(min(col, 1.1)).mul(1.5), hazeColor(V), vFog);
    m.opacityNode = t.a.mul(vFade).mul(base);
    return m;
}
export const cloudMat = cloudMaterial(false);
// the clouds' light for the time of day and the weather (world/daytime.js)
export function setCloudLight(sunC, ambC, L, warm, top = sunC) { CL.uTop.value.copy(top); CL.uSunC.value.copy(sunC); CL.uAmbC.value.copy(ambC); CL.uDark.value = 0.6 + 0.4 * L; CL.uWarm.value = warm; }
function cloudGeometry(r) {
    const n = 26 + Math.floor(r() * 14), W = 260 + r() * 420, H = W * (0.3 + r() * 0.25), puffs = [];
    for (let j = 0; j < n; j++) {
        const x = (r() - 0.5) * W, z = (r() - 0.5) * W * 0.5, edge = Math.max(0, 1 - Math.abs(x) / W * 1.8), s = (80 + r() * 110) * (0.55 + 0.7 * edge);
        // a flat base and a domed top, highest in the middle
        puffs.push([x, s * 0.25 + r() * H * Math.pow(edge, 1.5), z, s]);
    }
    puffs.sort((a, b) => a[1] - b[1]);
    const pos = [], cor = [], size = [], shade = [], rot = [], idx = [];
    puffs.forEach(([x, y, z, s], j) => {
        const turn = r() * 6.28;
        // how exposed the puff is: high in the cloud and on its rim it gets the light, deep inside it doesn't
        const sh = clamp(0.25 + y / (H + 60) * 0.6 + Math.hypot(x / W, z / W * 2) * 0.5, 0, 1);
        for (const [cx, cy] of [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]]) { pos.push(x, y, z); cor.push(cx, cy); size.push(s); shade.push(sh); rot.push(turn); }
        const b = j * 4; idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("aCorner", new THREE.Float32BufferAttribute(cor, 2));
    g.setAttribute("aSize", new THREE.Float32BufferAttribute(size, 1));
    g.setAttribute("aShade", new THREE.Float32BufferAttribute(shade, 1));
    g.setAttribute("aRot", new THREE.Float32BufferAttribute(rot, 1));
    g.setIndex(idx);
    g.userData.W = W; g.userData.H = H + 80;
    // the puffs (x, y, z, size), for the cover map the volumetric clouds and the clouds' shadows read (render/cloudfield.js)
    g.userData.puffs = puffs;
    // each puff is pushed out to its corners in the vertex shader, so the bounds grow by the largest puff's half
    // diagonal: then three.js can skip the clouds out of view (most of them) instead of drawing all thirty
    g.computeBoundingSphere();
    g.boundingSphere.radius += Math.max(...size) * 0.72;
    return g;
}
export const clouds = [];
{ const r = rng(901); for (let i = 0; i < 30; i++) { const c = new THREE.Mesh(cloudGeometry(r), cloudMat); clouds.push(c); scene.add(c); } }
// where the clouds sit: from a seeded stream (set again with each weather), so a flight and the screenshots repeat
let placeR = rng(17);
export function placeCloud(c, px, pz, far) {
    const r = placeR, a = r() * Math.PI * 2, d = far ? 5500 + r() * 1500 : 400 + r() * 6600;
    // (the bases nearly level, at the condensation level: a fifth of the weather's spread)
    c.position.set(px + Math.cos(a) * d, wx.base + r() * wx.spread * 0.2, pz + Math.sin(a) * d);
    c.userData.lift = c.userData.liftWant = null;
    // (one sent round to the far side in flight: drawn anew over the next frames, not all in this one)
    if (far) CF.frames = CF.every; else CF.dirty = true;
}
// The ground under the clouds (world/jobs.js groundAt, set by main.js): over high ground they rise with it
// (data/weather.js CUMULUS), so their bases never sit in a hillside
let cloudGround = null;
export function setCloudGround(f) { cloudGround = f; CF.ground = f; }
// the big islands, for the clouds that stand over them (render/cloudfield.js): where each is now, how big, and whether it
// is one of the low ones
const OVER = new Map();
CF.isles = () => epicIsles.map(e => { let q = OVER.get(e.key); if (!q) OVER.set(e.key, q = { n: e.D.seed, low: !!(VIEW[e.key] || {}).bank }); q.X = e.X; q.Z = e.Z; q.R = e.D.R; return q; });
const LIFT = { next: 0 };
// how far a cloud must rise (m) to clear the highest ground under its middle and its edges
function liftFor(c, y0) {
    if (!cloudGround) return 0;
    const g = c.geometry.userData, r = (g.W || 400) * 0.5 * c.scale.x;
    let h = cloudGround(c.position.x, c.position.z);
    for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2; h = Math.max(h, cloudGround(c.position.x + Math.cos(a) * r, c.position.z + Math.sin(a) * r)); }
    return Math.max(0, h + CUMULUS.overGround - y0);
}
// each frame: one cloud's ground looked at again (by turns), and every cloud eased towards its height; a cloud placed
// anew is put there at once. (The clouds over showers are set where their shower is each frame, world/daytime.js:
// the rest keep last frame's lift, which comes off first.)
function liftClouds(dt) {
    if (clouds.length) LIFT.next = (LIFT.next + 1) % clouds.length;
    clouds.forEach((c, i) => {
        const u = c.userData;
        if (!u.cell) c.position.y -= u.lift || 0;
        if (u.lift == null || u.liftWant == null || i === LIFT.next) u.liftWant = liftFor(c, c.position.y);
        u.lift = u.lift == null ? u.liftWant : u.lift + (u.liftWant - u.lift) * Math.min(1, dt * CUMULUS.ease);
        c.position.y += u.lift;
        if (u.cell) u.cell.lift = Math.max(u.cell.lift || 0, u.lift);
    });
}
// the stratus layer: one sheet at the weather's deck height following the camera, its cover a noise thresholded by
// the weather's `deck`; grey and lumpy seen from below, sunlit from above, faded into the haze at the edges
const DK = { uCover: uniform(0), uH: uniform(1800), uOff: uniform(new THREE.Vector2()) };
export const deck = (() => {
    const P = positionWorld, uvA = P.xz.div(9000).add(DK.uOff), uvB = P.xz.div(2300).add(DK.uOff.mul(1.7)).add(0.31);
    // (lumps of three sizes, bent about by the largest, so the sheet is heaps and gaps and not stripes seen aslant)
    const bend = texture(cloudNoiseTex, uvA.mul(1.7)).r.sub(0.5).mul(0.35), lump = texture(cloudNoiseTex, uvB.mul(1.5).add(bend)).r, fine = texture(cloudNoiseTex, uvB.mul(3.7).sub(bend)).r;
    const n = texture(cloudNoiseTex, uvA).r.mul(0.42).add(texture(cloudNoiseTex, uvB.add(bend)).r.mul(0.28)).add(lump.mul(0.22)).add(fine.mul(0.08));
    const dens = smoothstep(float(0.82).sub(DK.uCover.mul(0.68)), float(1.07).sub(DK.uCover.mul(0.56)), n);
    const V = normalize(P.sub(cameraPosition)), below = cameraPosition.y.lessThan(DK.uH);
    // (underneath, greyer bellies and paler thin places, neither far from the other)
    const grey = vec3(dot(CL.uAmbC, vec3(0.3, 0.6, 0.1))), under = mix(CL.uAmbC, grey, 0.6).mul(mix(1.0, 0.78, dens)).mul(0.92).mul(mix(float(1.08), float(0.9), smoothstep(0.3, 0.72, lump.mul(0.7).add(fine.mul(0.3))))), over = CL.uTop.mul(0.8).add(CL.uAmbC.mul(0.3)).mul(mix(0.82, 1, dens));
    const fwd = pow(max(dot(V, CL.uL), 0), 6).mul(dens.oneMinus()).mul(0.5);
    // (the haze over the sheet is thinner from above it: the air between is the thin air up high)
    const dist = length(P.xz.sub(cameraPosition.xz)), fog = hazeOf(dist.mul(below.select(float(0.71), float(0.35))));
    const col = mix(over, under.add(CL.uSunC.mul(fwd)), below.select(float(1), float(0)));
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false });
    asLight(m).colorNode = mix(paintedLight(min(col, 1.1)).mul(1.3), hazeColor(V), fog.mul(0.85));
    m.opacityNode = dens.mul(0.97).mul(smoothstep(30000, 22000, dist));
    const me = new THREE.Mesh(new THREE.PlaneGeometry(64000, 64000).rotateX(-Math.PI / 2), m);
    me.frustumCulled = false; me.visible = false; me.renderOrder = -5;
    scene.add(me);
    return me;
})();
// how far inside a cloud a point is: 0 outside, 1 well within (the cover map's cloud, or the stratus where it is dense)
const _fa = { cov: 0, top: 0, base: 0 };
export function inCloud(p) {
    let k = 0;
    const lean = Math.max(0, p.y - CF.base), f = fieldAt(p.x + SHEAR[0] * lean, p.z + SHEAR[1] * lean, _fa);
    if (f.cov > 0.05 && f.top > 10) {
        // within the cloud's column, between its flat base and its domed top (lower towards the cloud's edge)
        const top = f.base + f.top * Math.min(1, f.cov * 1.2), e = Math.min(p.y - f.base, top - p.y);
        if (e > 0) k = Math.min(1, Math.min(1, (f.cov - 0.05) * 2.2) * Math.min(1, e / 40));
    }
    if (deck.visible && wx.deck > 0) k = Math.max(k, Math.min(1, wx.deck * 1.3) * clamp(1 - Math.abs(p.y - wx.deckH) / 70, 0, 1));
    return k;
}
// each frame: the clouds drift with the wind aloft, the stratus follows the camera, and inside a cloud the haze
// takes the cloud's colour; returns how far inside one the camera is (the haze thickens with it)
const CK = { k: 0 }, _tint = new THREE.Color(), FL = { pool: [], list: [], length: 0 };
export function cloudFrame(dt, tt, wvx, wvz) {
    // the wind aloft: the wind here, stronger, plus a light westerly so the sky moves even on a still day
    wx.drift.x = wvx * 1.6 + 3; wx.drift.z = wvz * 1.6;
    DK.uOff.value.x -= wx.drift.x * dt / 9000; DK.uOff.value.y -= wx.drift.z * dt / 9000;
    skyUniforms.uCirrusOff.value.x -= wx.drift.x * dt * 2 / 60000; skyUniforms.uCirrusOff.value.y -= wx.drift.z * dt * 2 / 60000;
    deck.position.set(camera.position.x, wx.deckH, camera.position.z);
    // the cover map follows the clouds (render/cloudfield.js); where the volumetric clouds aren't (render/post.js sets
    // CF.vol) they are drawn solid (render/solidclouds.js), and as puffs until those shapes have loaded
    for (const cl of wx.cells) cl.lift = 0;
    liftClouds(dt);
    FL.length = 0;
    for (const c of clouds) if (c.visible) {
        const g = c.geometry.userData, o = FL.pool[FL.length] ||= { puffs: null };
        Object.assign(o, { x: c.position.x, y: c.position.y, z: c.position.z, sy: c.userData.cell ? c.scale.y * 0.75 : c.scale.y, k: c.userData.cell ? c.scale.x * 1.8 : c.scale.x, top: g.H, dark: c.userData.cell ? 1 : 0, puffs: g.puffs });
        FL.length++;
    }
    FL.list.length = 0; for (let i = 0; i < FL.length; i++) FL.list.push(FL.pool[i]);
    CF.fill = CF.vol ? Math.min(1, 0.52 * (wx.cover || 1)) : 0;
    cloudFieldFrame(FL.list, camera.position.x, camera.position.z, wx.drift.x * dt, wx.drift.z * dt, dt);
    cloudMat.visible = cloudMatDark.visible = !solidCloudFrame(clouds, CF.vol, cloudMatDark) && !CF.vol;
    // (does the land stand between the eye and a low sun: looked at now and then, for the haze's glow, render/sky.js)
    if (cloudGround && (CK.looked = (CK.looked || 0) - dt) <= 0) {
        CK.looked = 0.5; let open = 1;
        if (SUN.y < 0.45) for (let s = 300; s < 24000 && open; s *= 1.18) if (camera.position.y + SUN.y * s < cloudGround(camera.position.x + SUN.x * s, camera.position.z + SUN.z * s)) open = 0;
        CK.open = open; if (CK.sun === undefined) CK.sun = open;
    }
    CK.sun = (CK.sun ?? 1) + ((CK.open ?? 1) - (CK.sun ?? 1)) * Math.min(1, dt * 0.8 || 1);
    skyUniforms.uSunOpen.value = CK.sun;
    const k = inCloud(camera.position);
    CK.k += (k - CK.k) * Math.min(1, dt * 4 || 1);
    // (white and bright, brightest where it is thin near the rim, and its thickness comes and goes as one flies through;
    // only what is seen, so plain sines serve)
    const c = camera.position, lumps = 0.5 + 0.5 * Math.sin(c.x / 47 + Math.sin(c.z / 71) * 2) * Math.sin(c.z / 59 + Math.sin(c.y / 43) * 1.6);
    _tint.copy(CL.uAmbC.value).lerp(CL.uSunC.value, 0.7).multiplyScalar(1.12 + 0.14 * (1 - CK.k) + 0.1 * (1 - lumps));
    skyUniforms.uFogTint.value.set(_tint.r ** 2.2, _tint.g ** 2.2, _tint.b ** 2.2, CK.k * (0.35 + 0.55 * lumps));
    skyUniforms.uInCloud.value = CK.k;
    return CK.k;
}
// ---------- weather: a forecast for each flight ----------
// Fair, hazy, scattered showers or showers, picked for each flight from where you are, where you are going and how
// many deliveries you have made, so it changes from flight to flight but stays the same while you sit in the hangar.
// The wind veers and strengthens or eases around each island's prevailing wind. Showers are rain shafts under dark
// clouds, drifting with the wind: inside one the visibility closes in, the air sinks and bumps, and the outflow
// under it gusts. Cumulus have rising air under them, and a bumpy ride. The profiles and the chances of each are
// content, in src/data/weather.js.
export const wx = Object.assign({ kind: "calm", cells: [], drift: { x: 3, z: 0 } }, WEATHER.calm);
export const SKY0 = { zenith: SKY.zenith.clone(), horizon: SKY.horizon.clone(), ground: SKY.ground.clone() };
export const GREY = { zenith: new THREE.Color("#6d7b8a"), horizon: new THREE.Color("#aab3bb"), ground: new THREE.Color("#7a858f") };
// the clouds over showers: towering, darker cumulus (stretched up, their bases dark with rain)
export const cloudMatDark = cloudMaterial(true);
// the clouds that sit over showers: none of them is one that Balanced graphics hides
const CELL_CLOUDS = [1, 2, 4, 5, 7, 8, 10, 11];
// rain shafts: open cylinders of streaky grey, densest where you look straight through them, fading up into the cloud
export const shaftMat = (() => {
    const uTime = uniform(0), uLight = uniform(1), U = uv();
    const vN = varying(normalize(modelWorldMatrix.mul(vec4(positionGeometry.x, 0, positionGeometry.z, 0)).xyz));
    const d = positionView.z.negate(), vFog = varying(hazeOf(d));
    const V = normalize(cameraPosition.sub(positionWorld));
    const face = abs(dot(vN, V)), streak = texture(noiseTex, vec2(U.x.mul(9), U.y.mul(0.35).add(uTime.mul(0.6)))).r;
    const a = pow(face, 0.7).mul(0.6).mul(smoothstep(1, 0.5, U.y)).mul(streak.mul(0.5).add(0.5));
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false });
    asLight(m).colorNode = mix(paintedLight(vec3(0.36, 0.4, 0.45).mul(uLight)), hazeColor(V.negate()), vFog.mul(0.8));
    m.opacityNode = a.mul(vFog.mul(0.5).oneMinus());
    m.uniforms = { uTime, uLight };
    return m;
})();
export const shafts = Array.from({ length: 4 }, () => { const m = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 28, 1, true), shaftMat); m.visible = false; m.frustumCulled = false; scene.add(m); return m; });
// rain round the camera: short streaks falling past you, slanted by your speed through it
export const RAIN_N = 1400, rainMat = (() => {
    const uCam = uniform(new THREE.Vector3()), uTime = uniform(0), uRel = uniform(new THREE.Vector3()), uK = uniform(0), uLight = uniform(1);
    // the streaks fill a box that wraps round the camera (x - box * floor(x / box) is GLSL's mod, for negatives too)
    const box = vec3(70, 50, 70), wrap = v => v.sub(box.mul(floor(v.div(box))));
    const p = wrap(positionGeometry.add(vec3(0, uTime.mul(-9), 0)).sub(uCam).add(box.mul(0.5))).sub(box.mul(0.5));
    const vA = varying(smoothstep(12, 34, length(p)).oneMinus());
    const m = new THREE.LineBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false, toneMapped: false });
    m.positionNode = p.add(uCam).add(uRel.mul(0.045).mul(attribute("aEnd", "float")));
    asLight(m).colorNode = paintedLight(vec3(0.82, 0.86, 0.9).mul(uLight));
    m.opacityNode = uK.mul(0.45).mul(vA);
    m.uniforms = { uCam, uTime, uRel, uK, uLight };
    return m;
})();
export const rain = (() => {
    const pos = [], end = [], r = rng(515);
    for (let i = 0; i < RAIN_N; i++) { const x = r() * 70, y = r() * 50, z = r() * 70; pos.push(x, y, z, x, y, z); end.push(0, 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("aEnd", new THREE.Float32BufferAttribute(end, 1));
    const m = new THREE.LineSegments(g, rainMat); m.frustumCulled = false; m.visible = false; scene.add(m); return m;
})();

// the forecast for a flight from here to t: weather, wind, and a seed for where the showers are
export function forecast(t) {
    const from = islandOf(save.at), r = rng(Math.imul(t.n * 131 + from.n * 31 + save.trips * 7 + 1, 0x85ebca6b) ^ 0xc2b2ae35); r();
    const p = r(), table = t.easy || t.n < FORECAST.gentleBelow ? FORECAST.gentle : FORECAST.open, kind = (table.find(([, upTo]) => p < upTo) || table[table.length - 1])[0];
    const w0 = t.wind0, veer = (r() - 0.5) * 1.2, k = 0.6 + r() * 0.8;
    // still air from Home Key and to or from the easy islands (the draws above still made, so the weather is unchanged)
    if (calmLeg(from, t)) return { kind, wind: { from: w0.from, spd: 0 }, seed: r() * 1e9 | 0 };
    return { kind, wind: t.easy ? { from: w0.from + veer * 0.25, spd: w0.spd * Math.min(k, 1) } : { from: w0.from + veer, spd: w0.spd * k * (kind === "showers" ? 1.2 : 1) }, seed: r() * 1e9 | 0 };
}
// whether the flight from strip a to t flies in still air (data/weather.js FORECAST.calmBelow)
export const calmLeg = (a, t) => !!(a && (a.easy || (!a.gen && a.n < FORECAST.calmBelow))) || !!(t && t.easy);
// fix the wind for the flight to t, so the hangar, the runway choice and the flight all agree
export function planFlight(t) { const fc = forecast(t); t.wind = fc.wind; return fc; }
// how far you can see, in km: where the haze hides 95%
export const visKm = d => 1.73 / d / 1000;
export function setWeather(kind, seed = 1, a = st.pos, b = a) {
    const W = WEATHER[kind];
    Object.assign(wx, W, { kind, seed, cells: [] });
    CF.tall = W.tall; CF.towers = W.towers;
    placeR = rng(seed * 7 + 3);
    deck.visible = W.deck > 0; DK.uCover.value = W.deck; DK.uH.value = W.deckH;
    applySky(true);
    // shower cells along the way, the first one close to the line between the islands
    const r = rng(seed), ax = a.x, az = a.z, dx = b.x - ax, dz = b.z - az, L = Math.hypot(dx, dz) || 1;
    for (let i = 0; i < W.nCells; i++) {
        const f = 0.3 + r() * 0.65, lat = (r() - 0.5) * (i ? 6000 : 1600), R = 450 + r() * 450;
        wx.cells.push({ x: ax + dx * f - dz / L * lat, z: az + dz * f + dx / L * lat, R, warned: false });
    }
    clouds.forEach((c, i) => {
        const ci = CELL_CLOUDS.indexOf(i), cell = ci >= 0 ? wx.cells[ci >> 1] : null;
        c.userData.cell = cell || null; c.material = cell ? cloudMatDark : cloudMat; c.scale.y = (cell ? 2.6 : 1) * W.tops; c.scale.x = c.scale.z = W.cover;
        CF.dirty = true;
        if (cell) c.userData.off = [(ci & 1 ? 1 : -1) * cell.R * 0.25 + (r() - 0.5) * 100, (r() - 0.5) * cell.R * 0.3, W.base - 20 + r() * 60];
        else placeCloud(c, st.pos.x, st.pos.z, false);
    });
    shafts.forEach((m, i) => { const c = wx.cells[i]; m.visible = !!c; if (c) m.scale.set(c.R * 0.6, W.base + 40, c.R * 0.6); });
}
