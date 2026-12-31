import * as THREE from "three";
import { rng } from "../util.js";
import { canvas, canvasTex, lin, renderer, scene, tileNoise } from "./graphics.js";
import { asLight, cloudShade, fogDensity, hazeColor, hazeOf, lightU, skyColor, skyPast, skyUniforms } from "./sky.js";
import { paintedLight } from "./tone.js";
import { Fn, If, abs, clamp, cameraPosition, cos, dFdx, dFdy, dot, exp, float, floor as floorN, fract, int, length, luminance, max, min, mix, normalize, positionGeometry, positionWorld, pow, reflect, sin, smoothstep, step, texture, varying, vec2, vec3, vec4, select } from "three/tsl";
import { uniform, uniformArray } from "./uniforms.js";
import { SEA } from "../data/sea.js";
import { RIPPLE, ripplesFrame } from "./ripples.js";
import { craftShadow, hullWater, wadeWater } from "./waterline.js";
import { cloudsInWater, waterSky } from "./cloudreflect.js";
import { isleSunAt, sunAt } from "./hillsun.js";
import { tier } from "./tier.js";
import { LAGOON, drawLagoons, lagoonAt, lagoonDepth, lagoonsDue } from "./lagoon.js";
import { shelfAt } from "./shelf.js";
import { SHELF } from "../data/shallows.js";
import { SEALOOK } from "../data/graphics.js";
import { glassAt, reefEdge, rockAt } from "./clearwater.js";
import { ROCK } from "../data/reef.js";
import { N as NWAVES, NS } from "../world/waves.js";

// ---------- sea: the simulated waves (world/waves.js) drawn: their shape, their light, their foam, the shore ----------
// The physics and the drawing read one sea state. Here each wave is two vec4 uniforms, written every frame by
// seaFrame(): the same sum of trochoids, with the GPU's sine. On High the surface near the camera is really moved by
// it (a polar grid round the camera, fine near and coarse far, each wave moving only the vertices fine enough to
// carry it); everywhere, and on Balanced's flat sea, the waves shade the water through their slopes, each fading
// out before it is too small on screen to draw without shimmer. Finer than the waves, the old ripple map still
// roughens the surface.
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
    const S = 256, a = tileNoise(S, [[8, 0.45], [16, 0.25], [32, 0.15], [64, 0.1], [128, 0.05]], 11), b = tileNoise(S, [[4, 0.5], [8, 0.3], [16, 0.2]], 29), e = tileNoise(S, [[8, 0.4], [16, 0.3], [32, 0.2], [64, 0.1]], 47);
    const [c, g] = canvas(S, S), img = g.createImageData(S, S);
    for (let i = 0; i < S * S; i++) { img.data[i * 4] = a[i] * 255; img.data[i * 4 + 1] = b[i] * 255; img.data[i * 4 + 2] = e[i] * 255; img.data[i * 4 + 3] = 255; }
    g.putImageData(img, 0, 0);
    const t = canvasTex(c, false);
    // the same worked out here, not on the graphics card: its red and green at (u, v)
    t.userData.at = (u, v, out = [0, 0]) => {
        const x = (u - Math.floor(u)) * S - 0.5 + S, y = (1 - (v - Math.floor(v))) * S - 0.5 + S, xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
        const i = (yi % S) * S + xi % S, j = (yi % S) * S + (xi + 1) % S, k = ((yi + 1) % S) * S + xi % S, l = ((yi + 1) % S) * S + (xi + 1) % S;
        for (const [c, q] of [[0, a], [1, b]]) out[c] = (q[i] * (1 - fx) + q[j] * fx) * (1 - fy) + (q[k] * (1 - fx) + q[l] * fx) * fy;
        return out;
    };
    return t;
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
// a smoothstep that takes its edges either way round (GLSL's is undefined when the first is the greater)
const sstep = (a, b, x) => { const t = clamp(float(x).sub(a).div(float(b).sub(a)), 0, 1); return t.mul(t).mul(t.mul(-2).add(3)); };
// The picture the sea reads is made from those heights in a second pass: red the height still, green how open each
// point is to the wind's waves and blue to the swell's (world/waves.js exposure(): land upwind shelters the water
// behind it), so there is a lee behind every island and surf on its windward shore.
SHORE.map = new THREE.RenderTarget(1024, 1024, { depthBuffer: false });
SHORE.map.texture.generateMipmaps = false;
SHORE.up = uniform(new THREE.Vector2(0, -1)); SHORE.swellUp = uniform(new THREE.Vector2(0, -1));
{
    const L = SEA.shore.lee, at = uniform(SHORE.at), su = positionWorld.xz.sub(at).div(SHORE.size).add(0.5);
    const hOf = uv => texture(SHORE.rt.texture, uv).r.mul(12).sub(8);
    const expo = dir => { let sh = float(0); for (const r of L.taps) sh = max(sh, sstep(L.h[0], L.h[1], hOf(su.add(dir.mul(r / SHORE.size)))).mul(1 - r / L.reach)); return sh.oneMinus(); };
    const mat = new THREE.MeshBasicNodeMaterial({ colorNode: vec3(texture(SHORE.rt.texture, su).r, expo(SHORE.up), expo(SHORE.swellUp)), fog: false, toneMapped: false });
    mat.userData.flat = true;
    const g = new THREE.PlaneGeometry(SHORE.size, SHORE.size); g.rotateX(-Math.PI / 2);
    SHORE.lee = new THREE.Mesh(g, mat); SHORE.lee.layers.set(1); SHORE.lee.frustumCulled = false;
    SHORE.leeScene = new THREE.Scene(); SHORE.leeScene.add(SHORE.lee);
}
// the land's heights seen by cam from above, into rt
function heightsInto(rt, cam) {
    const bg = scene.background, fog = scene.fogNode, cc = renderer.getClearColor(new THREE.Color()), ca = renderer.getClearAlpha();
    scene.background = null; scene.fogNode = null; scene.overrideMaterial = SHORE.mat;
    renderer.setClearColor(0x000000, 1);
    renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, cam);
    scene.overrideMaterial = null;
    // and whatever draws its own heights (the streamed tiles: world/stream.js drawStreamShore), over the same picture
    const ac = renderer.autoClear; renderer.autoClear = false;
    for (const f of SHORE.extra) f(renderer, cam);
    renderer.autoClear = ac;
    renderer.setRenderTarget(null);
    scene.background = bg; scene.fogNode = fog; scene.overrideMaterial = null;
    renderer.setClearColor(cc, ca);
}
// (t: the time, for the lagoons' map, which is wider and is drawn again less often: render/lagoon.js)
export const shoreDue = (x, z, t) => SHORE.dirty || Math.abs(x - SHORE.at.x) > 1000 || Math.abs(z - SHORE.at.y) > 1000 || (moved.visible && lagoonsDue(x, z, t));
export function drawShore(x, z, t = 0) {
    if (moved.visible) { if (SHORE.dirty) LAGOON.dirty = true; if (lagoonsDue(x, z, t)) drawLagoons(x, z, t, heightsInto, SHORE.up.value, SHORE.swellUp.value); }
    SHORE.at.set(Math.round(x / 500) * 500, Math.round(z / 500) * 500);
    SHORE.cam.position.set(SHORE.at.x, 500, SHORE.at.y); SHORE.cam.updateMatrixWorld();
    heightsInto(SHORE.rt, SHORE.cam);
    const cc = renderer.getClearColor(new THREE.Color()), ca = renderer.getClearAlpha();
    renderer.setClearColor(0x000000, 1);
    SHORE.lee.position.set(SHORE.at.x, 0, SHORE.at.y); SHORE.lee.updateMatrixWorld();
    renderer.setRenderTarget(SHORE.map); renderer.clear(); renderer.render(SHORE.leeScene, SHORE.cam);
    renderer.setRenderTarget(null);
    renderer.setClearColor(cc, ca);
    SHORE.dirty = false;
}
// ---------- the sea's uniforms ----------
// WA, WB: the waves, one vec4 pair each (seaFrame): WA = (k·dx, k·dz, the phase now at the texture origin, amplitude),
// WB = (q·a·dx, q·a·dz, wavelength, q·a·k). trail, rings, cells: what disturbs the water (below; a trail point's strength is negative for wash);
// lines: the thin lines the floats draw within a trail, a vec4 a point = (how far to each side of its middle, half-width, strength, how white the water between them is churned).
const NT = 16, NR = 8, NC = 4;
const V4 = n => Array.from({ length: n }, () => new THREE.Vector4());
// the colour of the shallows: the sea's own, or that of the island one is by (its `water`, src/data/epic.js)
const SHOAL = new THREE.Vector3(0.16, 0.56, 0.58), shoalU = uniform(SHOAL.clone());
export function seaShoal(colour, k) { shoalU.value.copy(SHOAL); if (colour) shoalU.value.lerp(new THREE.Vector3(colour[0], colour[1], colour[2]), k); }
export const seaU = { uTime: uniform(0), uOrigin: uniform(texOrigin), uDeep: uniform(new THREE.Color("#0b3a56")), uDensity: fogDensity, uShoreAt: uniform(SHORE.at), uShoreSize: uniform(SHORE.size), uSunI: uniform(1), uSunC: uniform(new THREE.Color(1, 0.92, 0.78)),
    WA: V4(NWAVES), WB: V4(NWAVES), uDb: uniform(0.5), uSurf: uniform(new THREE.Vector2(0.2, 0)), uCap: uniform(0), uStreak: uniform(0), uPinch: uniform(0.1), uWind: uniform(new THREE.Vector2(0, 1)), uRip: uniform(1), uHs: uniform(0.3),
    uCenter: uniform(new THREE.Vector2()), trail: V4(NT), lines: V4(NT), rings: V4(NR), cells: V4(NC), uFx: uniform(0), uRain: uniform(0), uFxT: uniform(0) };
const uWA = uniformArray(seaU.WA), uWB = uniformArray(seaU.WB), uTrail = uniformArray(seaU.trail), uLines = uniformArray(seaU.lines), uRings = uniformArray(seaU.rings), uCells = uniformArray(seaU.cells);
// GLSL's mat2(a, b, c, d) * q, with the matrix given column by column
const m2 = (a, b, c, d, q) => vec2(q.x.mul(a).add(q.y.mul(c)), q.x.mul(b).add(q.y.mul(d)));
// The waves `list` (their numbers) at rest point p (relative to the texture origin), each weighted by wOf(its wavelength) and by what
// the place does to it (kw the wind sea, ks the swell): world/waves.js waveAt, on the GPU.
//   h the height, sl its slope, pin the crowding of the surface (all waves; pinW the wind sea's only), d the sideways shift
export const ALL_WAVES = Array.from({ length: NWAVES }, (_, i) => i);
export function waveNodes(p, list, wOf, kw, ks, disp = false) {
    let h = float(0), sl = vec2(0), pin = float(0), pinW = float(0), d = vec2(0), lost = float(0);
    for (const i of list) {
        const A = uWA.element(int(i)), B = uWB.element(int(i));
        const th = dot(A.xy, p).add(A.z), s = sin(th), c = cos(th), w = wOf(B.z).mul(i < NS ? ks : kw);
        h = h.add(A.w.mul(c).mul(w));
        sl = sl.sub(A.xy.mul(A.w.mul(s).mul(w)));
        const pc = B.w.mul(c).mul(w);
        // (what is too small to draw still roughens the water: half the square of its slope)
        if (!disp) lost = lost.add(dot(A.xy, A.xy).mul(A.w).mul(A.w).mul(0.5).mul(wOf(B.z).oneMinus()));
        pin = pin.add(pc); if (i >= NS) pinW = pinW.add(pc);
        if (disp) d = d.sub(B.xy.mul(s.mul(w)));
    }
    return { h, sl, pin, pinW, d, lost };
}
// what the shore does to the waves at a texel M of the shore map (world/waves.js localSea); on: 1 on the map, 0 off it
function localOf(M, on) {
    const H = SEA.shore, depth = float(8).sub(M.r.mul(12));
    const sh = sstep(seaU.uDb, H.feel, depth).oneMinus().mul(H.gain).add(1).mul(clamp(depth.div(seaU.uDb), 0, 1));
    return { depth, kw: mix(float(1), mix(float(H.lee.min), float(1), M.g).mul(sh), on), ks: mix(float(1), mix(float(H.lee.swellMin), float(1), M.b).mul(sh), on), expo: max(M.g, M.b), lee: mix(float(1), M.g, on) };
}
// the breakers (world/waves.js surfAt): v the phase past the crest, amp their height here, h the surface's
const brk = v => max(sstep(0, 0.45, v).oneMinus(), sstep(0.86, 1, v));
export function surfOf(pAbs, depth, expo) {
    const B = SEA.surf, w = B.wob;
    const wob = sin(pAbs.x.mul(w[1]).add(pAbs.y.mul(w[2]))).add(sin(pAbs.x.mul(w[3]).add(pAbs.y.mul(w[4])))).mul(w[0]);
    const v = fract(depth.mul(B.k).add(seaU.uSurf.y).add(wob).sub(0.9));
    const amp = seaU.uSurf.x.mul(mix(float(B.lee), float(1), expo)).mul(sstep(B.out, B.peak, depth)).mul(sstep(-B.up, B.in, depth));
    return { v, amp, h: amp.mul(brk(v)) };
}
// What disturbs the water, drawn into the same surface: a trail of points behind whatever runs through or low over
// it (a wake: a ribbon of foam that widens behind, with wavelets along its edges), rings spreading from a splash or
// from air blown down onto it, and rain's rings under the showers. Only worked out while there is any (a real
// branch: no texture is read in it). stirred: the trail and the rings, for the lakes too (render/inland.js); returns (the
// slope's change, foam). effects: with the rain; returns (the slope's change, foam, rain).
export const stirred = Fn(([p]) => {
    const S = seaU, sl = vec2(0).toVar(), fm = float(0).toVar();
    If(S.uFx.greaterThan(0.5), () => {
        // the place in the trail nearest the point, measured in the trail's own half-widths there: one ribbon, with no
        // seams where its pieces meet. nr: (that distance u, the half-width, the strength, 1 for wash); nd: which way
        const nr = vec4(9, 1, 0, 0).toVar(), nd = vec2(0).toVar(), ln = float(0).toVar(), churn = float(1).toVar(), age = float(0).toVar();
        for (let j = 0; j < NT - 1; j++) {
            const a = uTrail.element(int(j)), b = uTrail.element(int(j + 1));
            const ba = b.xy.sub(a.xy), pa = p.sub(a.xy), bb = max(dot(ba, ba), 1e-4), raw = dot(pa, ba).div(bb), t = clamp(raw, 0, 1);
            const dv = pa.sub(ba.mul(t)), w = mix(a.z, b.z, t), u = length(dv).div(w);
            If(u.lessThan(nr.x).and(max(abs(a.w), abs(b.w)).greaterThan(0.001)), () => { nr.assign(vec4(u, w, mix(abs(a.w), abs(b.w), t), mix(step(a.w, -1e-5), step(b.w, -1e-5), t))); nd.assign(dv); churn.assign(mix(uLines.element(int(j)).w, uLines.element(int(j + 1)).w, t)); });
            // the line each float (or the keel) draws: as far to either side of the middle as the floats stand, and no
            // further on than the trail's own ends
            const A = uLines.element(int(j)), C = uLines.element(int(j + 1)), wide = mix(A.y, C.y, t);
            const here = mix(A.z, C.z, t).mul(sstep(1, 0.2, abs(length(dv).sub(mix(A.x, C.x, t))).div(max(wide, 0.05)))).mul(sstep(0.5, 0.1, abs(raw.sub(t)).mul(bb.sqrt())));
            If(here.greaterThan(ln), () => { ln.assign(here); age.assign(mix(A.z, C.z, t)); });
        }
        // churned water down the middle, and the wake's two arms at its edges
        // (air blown down on the water, wash, only ruffles a streak: no arms, little foam)
        const u = nr.x, w = nr.y, it = nr.z, wake = nr.w.oneMinus(), d = u.mul(w);
        // (no foam is an even white: it is lace, more holes than foam the older it is. The arms are the bow wave's, only
        // where the wake is young)
        // (two sizes of it, the one turned against the other, so that nothing comes round again. Read only within a wake: its
        // strength, and a line's, are nothing outside; a level is named, so that it may be read inside a branch)
        const lace = float(0).toVar(), grain = float(0).toVar(), patch = float(0).toVar();
        If(nr.x.lessThan(1.25).or(ln.greaterThan(0)), () => {
            const fine = texture(noiseTex, vec2(p.x.mul(0.8).sub(p.y.mul(0.6)), p.x.mul(0.6).add(p.y.mul(0.8))).div(3.7)).level(1);
            lace.assign(texture(noiseTex, p.div(17.3)).level(1).r.mul(0.45).add(fine.r.mul(0.35)).add(fine.g.mul(0.2)));
            grain.assign(texture(noiseTex, vec2(p.x.mul(0.6).add(p.y.mul(0.8)), p.y.mul(0.6).sub(p.x.mul(0.8))).div(1.9)).level(0.5).g.sub(0.5));
            patch.assign(texture(noiseTex, p.div(41).add(0.37)).level(1).r.sub(0.5));
        });
        const torn = s => { const from = float(0.62).sub(s.mul(0.24)); return sstep(from, from.add(0.09), lace); };
        fm.assign(it.mul(max(sstep(0.55, 0.05, u).mul(wake.mul(0.5).add(0.3)).mul(abs(churn)), sstep(0.3, 0, abs(u.sub(0.9))).mul(0.5).mul(wake).mul(sstep(0.55, 0.9, it)).mul(step(0, churn)))).mul(mix(float(1), torn(it), wake)));
        // (the band behind a pair of floats, a wake with no arms: white and as wide as they stand until it breaks up)
        // (its pieces are torn and soft at the edge, of uneven size, and go to lace as it gets old)
        const ragged = lace.add(grain.mul(it.oneMinus().mul(0.25).add(0.3))).add(patch.mul(0.22)), edge = float(0.62).sub(it.mul(0.24));
        fm.assign(mix(fm, it.mul(1.8).min(0.75).mul(sstep(0.85, 0.3, u)).mul(sstep(edge.sub(0.04), edge.add(0.1), ragged)), step(churn, 0).mul(wake)));
        // (a low pass blows small steep ripples across its whole strip, and tears flecks off the steepest)
        const ruf = it.mul(wake.oneMinus()).mul(sstep(1.05, 0.5, u)), T3 = S.uFxT.mul(3);
        const r1 = sin(dot(p, vec2(5.3, 2.1)).add(T3)).add(sin(dot(p, vec2(-1.9, 1.3)).add(T3.mul(0.7)))), r2 = sin(dot(p, vec2(-3.1, 4.7)).sub(T3)).add(sin(dot(p, vec2(1.1, 2.3)).sub(T3.mul(0.8))));
        sl.addAssign(vec2(r1, r2).mul(ruf).mul(0.2)); fm.assign(max(fm, ruf.mul(sstep(0.7, 2.6, r1.add(r2).add(ruf))).mul(0.7)));
        sl.addAssign(nd.div(max(d, 0.01)).mul(sin(d.mul(2.2).sub(S.uFxT.mul(5))).mul(sstep(0.4, 0.9, u)).mul(sstep(1.9, 1.1, u)).mul(it).mul(0.22)));
        for (let k = 0; k < NR; k++) {
            const R = uRings.element(int(k)), pr = p.sub(R.xy), d = length(pr);
            sl.addAssign(pr.div(max(d, 0.01)).mul(sin(d.sub(R.z).mul(2.6)).mul(sstep(3, 0, abs(d.sub(R.z)))).mul(R.w).mul(0.45)));
            // (broken into lace, more holes than foam as it fades: a solid disc lay on the water like paper)
            const lace = sin(p.x.mul(4.3).add(sin(p.y.mul(1.7)).mul(2))).add(sin(p.y.mul(5.1).add(sin(p.x.mul(2.3)).mul(2)))).add(sin(dot(p, vec2(7.9, 6.1)).add(sin(dot(p, vec2(-3.7, 4.9))).mul(1.5)))).div(3);
            fm.assign(max(fm, R.w.mul(sstep(R.z.mul(0.95), R.z.mul(0.1), d)).mul(sstep(R.w.mul(-0.55).add(0.5), R.w.mul(-0.55).add(0.85), lace)).mul(0.85)));
        }
        fm.assign(max(fm, ln.mul(torn(age))));
    });
    return vec3(sl, fm);
});
const effects = Fn(([p, dist]) => {
    const S = seaU, st = stirred(p), sl = st.xy.toVar(), rn = float(0).toVar();
    If(S.uRain.greaterThan(0.01), () => {
        const m = float(0).toVar();
        for (let k = 0; k < NC; k++) { const C = uCells.element(int(k)); m.assign(max(m, sstep(C.z, C.z.mul(0.6), length(p.sub(C.xy))).mul(step(1, C.z)))); }
        m.mulAssign(S.uRain);
        // each 0.9 m cell of the surface takes a drop now and then; its ring spreads and fades
        const g = p.div(0.9), id = floorN(g), f = fract(g).sub(0.5), hs = fract(sin(dot(id, vec2(127.1, 311.7))).mul(43758.5453));
        const ph = fract(S.uFxT.mul(1.3).add(hs.mul(7))), d = length(f), ring = sstep(0.07, 0, abs(d.sub(ph.mul(0.42)))).mul(ph.oneMinus());
        sl.addAssign(f.div(max(d, 0.01)).mul(ring.mul(m).mul(1.1)).mul(sstep(160, 50, dist)));
        rn.assign(m);
    });
    return vec4(sl, st.z, rn);
});
// how fine the polar grid is: a cell is about CELL × its distance from the middle (seaPolar)
const POLAR = { seg: 224, r0: 1.2, grow: 1.022, r1: 2000, grow2: 1.12, r2: 200000 }, CELL = Math.max(POLAR.grow - 1, 2 * Math.PI / POLAR.seg);
let RIPPLES = null;
// displace: the vertices ride the waves (the polar grid); waves: which of the waves shade the surface (the rest are left
// to the ripple map)
// (white sand through clear water: through a hand of water, and through a metre; by the waterline the sand itself shows)
const STRIP_PALE = vec3(0.34, 0.83, 0.76), STRIP_AQUA = vec3(0.05, 0.58, 0.6), paleOf = d => smoothstep(SHELF.pale[0], SHELF.pale[1], d).oneMinus();
const seaMaterial = ({ displace, waves }) => {
    const S = seaU, W = positionWorld, normals = RIPPLES || (RIPPLES = makeWaterNormals());
    const mapAt = q => { const su = q.add(S.uOrigin).sub(S.uShoreAt).div(S.uShoreSize).add(0.5), edge = min(min(su.x, su.x.oneMinus()), min(su.y, su.y.oneMinus())).mul(S.uShoreSize); return { su, on: smoothstep(20, 400, edge) }; };
    let p, positionNode = null;
    if (displace) {
        // the water at rest under each vertex, and where the waves carry it: a wave moves only vertices at least
        // 2.5 cells a wavelength apart (wholly from 5), so the coarse far rings stay still under the short waves
        const rest = positionGeometry.xz.add(S.uCenter).sub(S.uOrigin), cell = max(length(positionGeometry.xz), 3).mul(CELL);
        const { su, on } = mapAt(rest), L = localOf(texture(SHORE.map.texture, su).level(0), on);
        const calm = mix(float(ROCK.least), float(1), smoothstep(0, ROCK.calm, rockAt(rest.add(S.uOrigin)).d));
        const wv = waveNodes(rest, ALL_WAVES, len => sstep(cell.mul(2.5), cell.mul(5), len), L.kw.mul(calm), L.ks.mul(calm), true);
        const sf = surfOf(rest.add(S.uOrigin), L.depth, L.expo);
        positionNode = positionGeometry.add(vec3(wv.d.x, wv.h.add(sf.h.mul(on).mul(calm).mul(sstep(cell.mul(1.5), cell.mul(4), 8))), wv.d.y));
        p = varying(rest);
    } else p = W.xz.sub(S.uOrigin);
    const dist = length(cameraPosition.sub(W));
    // each layer turns the ripple map by a different angle and scale; integer matrices keep the 4096 m snap seamless
    const q = p.div(4096), bias = clamp(dist.sub(400).div(1500), 0, 1.5);
    // calm and choppy patches, as wind slicks on a real sea
    const rough = mix(0.45, 1.15, smoothstep(0.3, 0.7, texture(noiseTex, m2(1, 2, -2, 1, q)).r)).mul(S.uRip);
    // fine ripples fade out with distance before they can shimmer
    const ripple = (uv, biased) => (biased ? texture(normals, uv).bias(bias) : texture(normals, uv)).xy.mul(2).sub(1);
    const t = S.uTime;
    // the shore map round the camera: the depth, the lee, and (from its four reads) which way the bottom slopes
    // (faded out over the map's last 400 m, so its square edge never shows as a line across the water)
    // (read as su is, unflipped: the map's rows run with z on both backends, as checked from straight above)
    // (four reads 1.5 texels apart, averaged: where the streamed ground's tiles of different detail meet, their heights
    // differ a little, and one read would show that as a straight seam in the shallows' colour)
    const { su, on: onMap } = mapAt(p), inside = onMap.mul(step(dist, 3200));
    const so = 1.5 / 1024, tap = (x, y) => texture(SHORE.map.texture, su.add(vec2(x, y))).rgb;
    const tA = tap(so, so), tB = tap(-so, so), tC = tap(so, -so), tD = tap(-so, -so), L = localOf(tA.add(tB).add(tC).add(tD).mul(0.25), onMap), depth = L.depth;
    const gd = vec2(tA.r.add(tC.r).sub(tB.r).sub(tD.r), tA.r.add(tB.r).sub(tC.r).sub(tD.r)).mul(-12 / 2 / (2 * so * SHORE.size));
    // the simulated waves: each shades the surface until it is about a third of a wavelength to the pixel
    const fw = max(length(dFdx(p)), length(dFdy(p))), wOf = len => sstep(0.2, 0.5, fw.div(len)).oneMinus();
    const seen = displace ? mix(float(1), float(SEALOOK.swell[0]), smoothstep(SEALOOK.swell[1], SEALOOK.swell[2], dist)).toVar() : null;
    // the rocks standing in it (render/clearwater.js): how far off the nearest, and which way is out from it
    const pAbs = p.add(S.uOrigin), rk = rockAt(pAbs), calm = mix(float(ROCK.least), float(1), smoothstep(0, ROCK.calm, rk.d)).toVar();
    const lee = clamp(dot(rk.out, S.uWind), 0, 1), still = mix(float(0.3), float(1), max(smoothstep(0, 9, rk.d), sstep(34, 8, rk.d).mul(lee).oneMinus())).toVar();
    // (and over a warm island's floor the sea is glass: nothing of its own colour, only what it mirrors, glints and breaks into)
    const GL = glassAt(pAbs), glass = GL.g.mul(sstep(6, 7.9, depth).mul(GL.deep).mul(onMap).oneMinus()).toVar();
    const wv = waveNodes(p, waves, displace ? len => wOf(len).mul(seen) : wOf, L.kw.mul(calm), L.ks.mul(calm));
    // an aeroplane's shadow on the surface (render/waterline.js): it goes as the water lets the bed be seen, where the sun's
    // own shadow map has laid it already (a shadow is one shadow)
    const bedSeen = max(sstep(7, 0.6, depth).mul(sstep(5, 0.8, depth)), glass.mul(sstep(9, 3, depth))).mul(onMap);
    const craft = craftShadow().mul(bedSeen.oneMinus()).toVar();
    // and the mountains before the sun: no glitter and no glow of it at their foot
    const hill = sunAt(W).mul(isleSunAt(W)).toVar();
    // the breakers: their face's slope, down the bottom's
    const sf = surfOf(p.add(S.uOrigin), depth, L.expo), dv = 0.02;
    const sfSl = gd.mul(brk(fract(sf.v.add(dv))).sub(brk(fract(sf.v.add(1 - dv)))).mul(sf.amp).mul(SEA.surf.k / (2 * dv))).mul(inside).mul(sstep(1500, 500, dist));
    const fx = effects(p, dist);
    // each layer's strength wanders with its own slow noise (at scales that share no period with the layer), so no
    // repeat of the ripple map lines up into a grid when the sea is seen from high up
    const wander = (a, b, c, d, ch, lo = 0.25) => mix(float(lo), float(1.35), smoothstep(0.2, 0.8, texture(noiseTex, m2(a, b, c, d, q).add(0.31))[ch]));
    // the far swell: the ripple map turned and stretched, taking over where the simulated swell has faded out
    const swell = ripple(m2(3, 1, -1, 3, q).add(vec2(0.0011, 0.0007).mul(t)), true).mul(0.22).mul(smoothstep(4000, 16000, dist).oneMinus()).mul(wOf(uWB.element(int(1)).z).oneMinus());
    const g0 = ripple(m2(16, -16, 16, 16, q).add(vec2(0.003, -0.004).mul(t)), true).mul(0.3).mul(smoothstep(1500, 7000, dist).mul(0.75).oneMinus()).mul(wander(5, -3, 3, 5, "g"))
        .add(displace ? ripple(m2(48, -16, 16, 48, q).add(vec2(0.012, 0.007).mul(t)), true).mul(0.22).mul(smoothstep(1200, 4000, dist).oneMinus()).mul(wander(7, 4, -4, 7, "r", 0.4)) : vec2(0))
        .add(ripple(m2(112, 176, -176, 112, q).add(vec2(-0.021, 0.016).mul(t)), true).mul(0.16).mul(smoothstep(250, 1200, dist).oneMinus()).mul(wander(13, -9, 9, 13, "g", 0.5)))
        .add(ripple(m2(368, -144, 144, 368, q).add(vec2(0.03, 0.02).mul(t)), false).mul(0.1).mul(smoothstep(100, 450, dist).oneMinus()))
        .add(swell);
    // the finest ripples, close by, on High: what the eye has to go by at a float's height (two, turned apart, and
    // patchy, so neither's 2 to 3 m repeat shows in rows)
    // On the desktop tiers the small waves are real ones, each running at its own speed (render/ripples.js), in three sizes and
    // the largest once more, turned and four times as long, so nothing repeats in step. small: the slope, and how rough
    // the water is within a pixel (what the slope squared has over the slope's own square)
    let small = null, rough2 = null, crowd = null;
    // the lagoon here: t across it (1 at the reef's edge), and how much of the water is within it
    const shelf = shelfAt(p.add(S.uOrigin));
    const G = displace ? lagoonAt(p.add(S.uOrigin)) : null, within = displace ? sstep(1.02, 0.86, G.t).mul(G.on).toVar() : float(0);
    if (displace) {
        // (each picture repeats, and its rows lay straight to the horizon: where they are read is bent, a dozen metres one way and
        // the other over some hundreds; smooth, or the water looks stirred. Whole waves to the 4096 m the origin snaps by)
        const wave = (a, b) => sin(q.x.mul(a * 2 * Math.PI).add(q.y.mul(b * 2 * Math.PI)));
        const bend = q.add(vec2(wave(5, 3).mul(0.004).add(wave(-7, 11).mul(0.0022)), wave(-3, 5).mul(0.004).add(wave(11, 6).mul(0.0022))));
        // (cat's paws: the wind comes down in patches some hundred metres across that drift over the water, rippled and dark,
        // with slicker water between them; read far more bent than the ripples, and with the slow patches' own read in it, so
        // that no row of them shows from high up)
        const slow = texture(noiseTex, m2(1, 2, -2, 1, q)).r;
        const astray = q.add(vec2(wave(2, 1).mul(0.045), wave(-1, 2).mul(0.045)));
        const paws = smoothstep(0.38, 0.62, texture(noiseTex, m2(3, 2, -2, 3, astray).add(vec2(t.mul(0.0017), t.mul(0.0011)))).g.add(slow.sub(0.5).mul(0.35)));
        const patch = mix(0.62, 1.18, smoothstep(0.25, 0.75, slow)).mul(L.lee.mul(0.6).add(0.4)).mul(within.mul(-0.4).add(1)).mul(mix(float(0.66), float(1.46), paws)).toVar();
        const at = (R, a, b) => texture(R.rt.texture, m2(a, b, -b, a, bend));
        const c0a = at(RIPPLE[0], RIPPLE[0].t.per, 0), c0b = at(RIPPLE[0], 11, 7).toVar(), c1a = at(RIPPLE[1], RIPPLE[1].t.per, 0), c1b = at(RIPPLE[1], 107, 29).toVar(), c2a = at(RIPPLE[2], RIPPLE[2].t.per, 0), c2b = at(RIPPLE[2], 659, -187).toVar(), cL = at(RIPPLE[0], 4, 1).toVar();
        // (the slope of a picture laid turned by (a, b), turned back)
        const back = (c, a, b) => vec2(c.x.mul(a).add(c.y.mul(b)), c.y.mul(a).sub(c.x.mul(b))).div(Math.hypot(a, b));
        // two layers of the smaller ones, turned apart: neither's repeat shows as a weave from the air
        const both = (c, d, a, b) => vec4(c.xy.add(back(d, a, b)).mul(Math.SQRT1_2), c.z.add(d.z).mul(0.5), c.w.add(d.w).mul(Math.SQRT1_2)).toVar();
        const c0 = both(c0a, c0b, 11, 7), c1 = both(c1a, c1b, 107, 29), c2 = both(c2a, c2b, 659, -187);
        const g1 = wander(13, -9, 9, 13, "g", 0.6).toVar(), g2 = wander(97, 61, -61, 97, "g", 0.5).toVar();
        const left = (c, k) => max(c.z.sub(dot(c.xy, c.xy)), 0).mul(k.mul(k));
        // (the longest ripples' picture repeats every few hundred metres, and far off its rows ran to the horizon like furrows:
        // there their slopes go over into roughness, a plain sheen)
        const f0 = smoothstep(900, 4500, dist).mul(0.5).oneMinus(), far0 = max(c0.z.sub(dot(c0.xy, c0.xy).mul(f0.mul(f0))), 0).mul(patch.mul(patch));
        small = c0.xy.mul(f0).mul(patch).add(c1.xy.mul(patch.mul(g1))).add(c2.xy.mul(patch.mul(g2))).add(back(cL, 4, 1).mul(0.12)).toVar();
        crowd = c0.w.add(c1.w).mul(patch).mul(0.8).toVar();
        rough2 = far0.add(left(c1, patch.mul(g1))).add(left(c2, patch.mul(g2))).add(wv.lost.mul(L.kw.mul(L.kw))).add(0.0012).toVar();
    }
    const g = displace ? small.sub(wv.sl).sub(sfSl).add(fx.xy) : (displace ? g0.add(ripple(m2(1180, 530, -530, 1180, q).add(vec2(-0.05, 0.07).mul(t)), false).add(ripple(m2(613, -1571, 1571, 613, q).add(vec2(0.08, 0.05).mul(t)), false)).mul(0.13).mul(wander(97, 61, -61, 97, "g", 0.2)).mul(smoothstep(15, 90, dist).oneMinus())) : g0)
        .mul(rough).mul(L.lee.mul(0.6).add(0.4))
        .sub(wv.sl).sub(sfSl).add(fx.xy);
    // crests sharpen: where the waves crowd the surface together, its normal leans further
    const gs = g.mul(still).mul(glass.mul(-0.3).add(1));
    const N = normalize(vec3(gs.x, max((displace ? wv.pin.add(crowd) : wv.pin).oneMinus(), 0.3), gs.y)), V = normalize(cameraPosition.sub(W));
    // the sky in the water: by Fresnel, over all the slopes within the pixel (Bruneton's fit), so a rough sea stays dark
    // where a flat one would turn to a mirror towards the horizon, and shows the sky from higher up
    const nv = max(dot(N, V), 0.001), sg = displace ? rough2.sqrt() : null;
    const fres = displace ? pow(nv.oneMinus(), sg.mul(-2.69).exp().mul(5)).div(pow(sg, 1.5).mul(22.7).add(1)).mul(0.98).add(0.02) : pow(max(dot(N, V), 0).oneMinus(), 5).mul(0.98).add(0.02);
    const R0 = reflect(V.negate(), N), R = displace ? normalize(vec3(R0.x, abs(R0.y).add(sg.mul(0.9)), R0.z)) : vec3(R0.x, abs(R0.y), R0.z);
    const nh = max(dot(N, normalize(V.add(skyUniforms.uSun))), 0);
    // under a cloud's shadow the sun's glint goes out and the water darkens; rain dulls it
    const shade = cloudShade(W).oneMinus();
    // (the sun's glitter: how many of the facets within the pixel lean just so as to mirror the sun, Beckmann's share)
    const H = normalize(V.add(skyUniforms.uSun)), nh2 = nh.mul(nh).max(0.01), fH = pow(max(dot(V, H), 0).oneMinus(), 5).mul(0.98).add(0.02);
    const glint = displace ? exp(nh2.oneMinus().div(nh2.mul(rough2)).negate()).div(rough2.mul(Math.PI).mul(nh2).mul(nh2)).mul(fH).div(max(nv, 0.12)).mul(0.6).min(mix(float(2.5), float(8), sstep(0.5, 6, depth))) : pow(nh, 900).mul(8).add(pow(nh, 120).mul(0.2));
    // (no glitter where the hills keep the sun off the water, nor in an aeroplane's shadow)
    const spec = glint.mul(shade).mul(S.uSunI).mul(fx.w.mul(0.6).oneMinus()).mul(hill).mul(craft.oneMinus());
    // the water's own colour: a little lighter and greener in the crests, where the light comes through, darker in the troughs
    const hN = clamp(wv.h.div(max(S.uHs, 0.05)).mul(1.6), -1, 1);
    // (all of it light from here on: the colours picked by eye are what daylight makes of them, render/tone.js paintedLight)
    const deepOf = displace ? paintedLight(S.uDeep).mul(vec3(...SEALOOK.deep)) : paintedLight(S.uDeep);
    const deep = deepOf.mul(shade.mul(0.6).add(0.4)).mul(hN.mul(0.3).add(1)).add(vec3(0.001, 0.02, 0.018).mul(max(hN, 0).mul(displace ? 0.5 : 1)).mul(S.uSunI).mul(shade));
    // how light it is on level water: in the sun, and what a cloud leaves of it
    const lightHere = mix(lightU.uShade, lightU.uFlat, shade), dayHere = luminance(lightHere).div(2.4);
    // the lagoon's floor through its water: pale sand by the shore, turquoise, dark heads of coral, the shallow reef flat along
    // its edge, and outside that the fall into the deep
    let body = deep, reefFoam = null;
    if (displace) {
        const n1 = texture(noiseTex, p.div(397)).r, drift = texture(noiseTex, m2(0.28, -0.96, 0.96, 0.28, p).div(911)).rg.sub(0.5).mul(150),
            n2 = texture(noiseTex, m2(0.8, 0.6, -0.6, 0.8, p.add(drift)).div(137)).g, n3 = texture(noiseTex, p.add(drift.mul(0.3)).div(31)).r;   // (drift: the picture bent out of its rows)
        const thick = smoothstep(0.35, 0.65, texture(noiseTex, m2(0.6, -0.8, 0.8, 0.6, p).div(1730)).r).mul(0.16);
        const spots = n1.mul(0.45).add(n2.mul(0.35)).add(n3.mul(0.2)), t = G.t.add(n2.sub(0.5).mul(0.05)).add(n3.sub(0.5).mul(0.02));
        const coral = smoothstep(0.6, 0.7, spots.add(thick)).mul(sstep(0.12, 0.35, t)).mul(sstep(1.02, 0.85, t));
        const sand = max(sstep(0.46, 0.03, t), smoothstep(0.47, 0.34, spots).mul(0.6));
        const flat = sstep(0.7, 0.88, t).mul(sstep(1.08, 0.98, t)).mul(G.reef);
        const c = mix(mix(mix(vec3(0.06, 0.38, 0.45), vec3(0.42, 0.74, 0.68), sand), vec3(0.07, 0.27, 0.29), coral.mul(0.75)), vec3(0.3, 0.45, 0.38), flat.mul(mix(0.45, 0.8, n3)));
        // (none of it round an island whose floor is really there)
        body = mix(deep, paintedLight(c).mul(dayHere), sstep(1.3, 0.96, t).pow(1.4).mul(G.on).mul(GL.g.oneMinus()).mul(0.94));
        // the swell on the reef: broken lines of white that run in over the edge, and lace behind them; none in the passes nor in the lee
        const out = t.sub(1).mul(G.width).add(n3.sub(0.5).mul(14)), wideAt = dist.mul(0.0012), ph = fract(out.div(30).add(S.uFxT.mul(0.13)).add(n1.mul(3)));
        const line1 = max(sstep(0.72, 0.96, ph), sstep(0.55, 0, ph).mul(0.5)).mul(sstep(wideAt.add(26), 8, out)).mul(sstep(-34, -8, out.add(wideAt)));
        const lace1 = sstep(wideAt.add(13), 0, abs(out.add(4))).mul(0.55);
        reefFoam = max(line1, lace1).mul(smoothstep(0.32, 0.6, n3.mul(0.45).add(n2.mul(0.35)).add(texture(noiseTex, p.div(9.7)).g.mul(0.2)))).mul(G.reef).mul(G.expo).mul(G.on).mul(clamp(S.uHs.mul(0.9).add(0.25), 0, 1)).mul(GL.g.oneMinus());
    }
    // The wading strip: the sand seen through clear water, only where an aeroplane could stand on it. Round a home island by
    // the wading shelf (world/shelf.js, the numbers the wheels stand on; it thins out along the coast where the shelf
    // narrows), elsewhere by the true depth. Clear water over white sand: pale aqua, bluer the deeper; in the last metres by
    // the waterline it is left out, and the water thins over the sand itself as ever. It goes into the water's own colour,
    // with the waves' light on it, so the sky and the glitter lie on it as on the rest
    const stripDepth = shelf.near.greaterThan(0.5).select(shelf.depth, displace ? lagoonDepth(p.add(S.uOrigin)) : depth);
    const grain = texture(noiseTex, p.div(2.3)).r, patch = texture(noiseTex, p.div(19)).g;
    const stripK = paleOf(stripDepth.mul(displace ? patch.sub(0.5).mul(0.14).add(1) : float(1))).mul(shelf.near.greaterThan(0.5).select(sstep(5, 42, shelf.wide), displace ? G.on : onMap)).mul(smoothstep(0.06, 0.3, stripDepth)).toVar();
    const stripOwn = paintedLight(mix(STRIP_PALE, STRIP_AQUA, smoothstep(0.35, 1.2, stripDepth))).mul(dayHere).mul(grain.sub(0.5).mul(0.1).add(patch.sub(0.5).mul(0.08)).add(hN.mul(0.22)).add(1));
    // (never darker than the water it lies over: in a cloud's shadow it is still lit by the whole sky, as that is)
    const stripColour = stripOwn.mul(max(float(1), luminance(body).mul(1.04).div(max(luminance(stripOwn), 0.001))));
    body = mix(body, stripColour, stripK.mul(0.8));
    const mirrored = displace ? waterSky(W, R, skyPast(R, hill), smoothstep(0.03, 0.004, rough2).mul(smoothstep(1500, 6000, dist).oneMinus())) : skyPast(R, hill), skyHere = displace ? mix(mirrored, vec3(luminance(mirrored)), SEALOOK.sky[0]).mul(SEALOOK.sky[1]) : mirrored;
    const col = mix(body, skyHere, fres).add(S.uSunC.mul(spec));
    const a = clamp(mix(0.9, 1, fres).add(spec), 0, 1);
    // surf: the breakers' crests and faces are white, broken up along their length, trailing foam down their backs,
    // and wash up on the sand; more on a shore the waves reach than in the lee
    // (Worked out everywhere and masked, since a texture can't be sampled inside a branch in WebGPU.)
    const brk1 = texture(noiseTex, p.div(61)).r, brk2 = texture(noiseTex, p.div(23)).g;
    const zone = sstep(4.5, 1.5, depth).mul(sstep(-SEA.surf.up, 0.1, depth)), fk = mix(0.4, 1, clamp(sf.amp.div(0.3), 0, 1));
    // foam is lace: a cover c (0..1) of it is solid where it is thick and breaks into holes and threads where it
    // thins, over two scales of the noise; far off, where the holes are too small to see, just its cover
    // (Balanced draws just the cover, and does without the streaks and one ripple layer: the simulated waves' own cost
    // is paid for with those texture reads)
    const l1 = displace ? texture(noiseTex, m2(0.94, 0.34, -0.34, 0.94, p).div(5.3)).r : brk1, laceN = displace ? l1.mul(0.42).add(texture(noiseTex, p.div(1.9)).g.mul(0.33)).add(texture(noiseTex, m2(0.8, -0.6, 0.6, 0.8, p).div(0.71)).r.mul(0.25)) : float(0.57);
    const near = displace ? smoothstep(60, 260, dist).oneMinus() : float(0);
    const lace = c => !displace ? c : mix(c, sstep(c.mul(-0.7).add(0.79), c.mul(-0.7).add(0.97), laceN.add(c.mul(0.12))).mul(sstep(0, 0.12, c)), near);
    const crest = max(sstep(0.78, 0.97, sf.v), sstep(0.42, 0.02, sf.v).mul(0.85)).mul(smoothstep(0.3, 0.6, brk2.add(brk1.mul(0.4))));
    // (the flat sea's breakers: its phase goes with the depth alone, so over a flat beach a crest's share of it was tens of
    // metres of froth. There it is told in metres, by the bed's slope: ashore, how far the waterline is; a band a few metres
    // wide where the wave breaks, and some rags behind it)
    const steep = max(length(gd), 0.008), ashore = depth.div(steep);
    // (from the air the flat sea's gaps, cut by a noise that comes round every few tens of metres, made a dashed line with
    // hooks along every shore: far off each gap's mean stands for it, as the moved sea's line is unbroken from far off)
    const off = smoothstep(300, 900, dist), gaps = (mask, mean) => mix(mask, float(mean), off);
    const lowBreak = c => {
        const past = select(sf.v.greaterThan(0.5), sf.v.oneMinus(), sf.v).div(steep.mul(SEA.surf.k));
        const rags = sstep(14, 4, past).mul(sstep(0.5, 0.4, sf.v)).mul(gaps(smoothstep(0.56, 0.72, brk2.mul(0.6).add(brk1.mul(0.4))), 0.2)).mul(0.6);
        return max(sstep(4, 1.5, past).mul(gaps(smoothstep(0.3, 0.55, brk2.add(brk1.mul(0.4))), 0.55)), rags).mul(c.mul(0.4).add(0.6));
    };
    // (from the air a breaker is a thin torn line with lace behind it, not a band)
    const brk3 = displace ? texture(noiseTex, p.div(167)).g : float(0.5), torn = displace ? smoothstep(0.34, 0.6, l1.mul(0.4).add(brk2.mul(0.35)).add(brk3.mul(0.25)).add(sstep(0.9, 1, sf.v).mul(0.12)).add(sstep(0.12, 0, sf.v).mul(0.12))) : float(1);
    const surf = displace ? max(sstep(0.9, 0.985, sf.v), max(sstep(0.16, 0.0, sf.v), sstep(0.55, 0.05, sf.v).mul(0.5))).mul(torn).mul(smoothstep(0.25, 0.55, brk3.mul(0.7).add(brk1.mul(0.3)))) : lowBreak(crest);
    // (in a warm island's lagoon the swell breaks on its reef, not round every head of coral inside it)
    const open = sstep(0.66, 0.72, GL.out), inner = glass.mul(open.oneMinus());
    // (the flat sea's froth is no lace, so a lasting share of it lay over a flat beach's shallows as a white sheet: there it comes
    // with the wave alone, and torn)
    const wash = sstep(mix(float(0.9), float(0.45), inner), mix(float(0.2), float(0.05), inner), depth).mul(displace ? brk(sf.v).mul(0.6).add(0.4) : brk(sf.v).mul(gaps(smoothstep(0.4, 0.62, brk2), 0.45)).mul(sstep(7, 3, ashore)));
    const foam = clamp(zone.mul(surf.mul(inner.oneMinus()).add(wash.mul(displace ? torn.mul(0.7) : 0.6))).mul(fk), 0, 0.9).mul(smoothstep(1800, 3200, dist).oneMinus()).mul(inside);
    // whitecaps: where the wind sea crowds a crest past what the wind lets stand, broken up by noise; none in a
    // lee. Far off, where the waves themselves have faded, a speckle as dense; and streaks along a strong wind.
    const pn = wv.pinW.div(max(S.uPinch, 1e-4)), th = mix(float(1.2), float(0.27), S.uCap);
    // (thick only along the crest's top and in patches: a crest is threads and holes, not a sheet)
    // (foam stays behind a crest that has broken: on the wave's back, the side the wind comes from, it thins with age)
    const back = clamp(dot(wv.sl, S.uWind).div(max(S.uPinch, 1e-3)).mul(0.5), -0.5, 1).mul(0.55);
    const capNear = displace ? sstep(th.sub(0.22), th.add(0.6), pn.add(crowd.mul(1.6)).add(back).add(brk2.sub(0.5).mul(0.9)).add(l1.sub(0.5).mul(0.6))) : sstep(th, th.add(0.35), pn.add(brk2.sub(0.5).mul(0.9)).add(l1.sub(0.5).mul(0.6))).mul(0.95);
    const far1 = displace ? texture(noiseTex, p.div(37)).r : brk1, far2 = texture(noiseTex, m2(0.6, 0.8, -0.8, 0.6, p).div(131)).g;
    const capFar = sstep(S.uCap.mul(-0.12).add(displace ? 0.7 : 0.78), displace ? 0.95 : 0.86, far1.mul(0.62).add(far2.mul(0.55))).mul(S.uCap).mul(wOf(uWB.element(int(NS + 3)).z).oneMinus()).mul(L.kw);
    // (each repeat of a streak across the wind starts elsewhere along it, and they come in bunches: else one stands in a row every 11 m)
    const across = dot(p, vec2(S.uWind.y.negate(), S.uWind.x)).div(11), along = vec2(dot(p, S.uWind).div(150).add(across.mul(0.618)), across);
    const streak = !displace ? float(0) : sstep(0.6, 0.85, texture(noiseTex, along).r).mul(sstep(0.38, 0.58, far2)).mul(S.uStreak).mul(0.3).mul(L.kw).mul(smoothstep(80, 500, dist)).mul(smoothstep(2500, 6000, dist).oneMinus());
    // drawn out along the wind, thin and see-through where there is little of it: no edge anywhere (its own, not the shore's lace)
    const cover = max(capNear, capFar), lo = cover.mul(-0.42).add(0.54), thr = displace ? texture(noiseTex, along.mul(vec2(4, 1))).r.mul(0.55).add(texture(noiseTex, along.mul(vec2(11, 4))).r.mul(0.45)) : null;
    const caps = (displace ? max(sstep(lo, lo.add(0.36), thr).mul(cover).mul(cover.mul(0.35).add(0.62)), streak) : cover).mul(sstep(0.3, 2, depth));
    // the shallows: turquoise over the sand, clearer the shallower, out to about 7 m of depth (on the map round the
    // camera; beyond it the sea is all deep blue, as it was)
    const shallow = sstep(7, 0.6, depth).mul(onMap).mul(sstep(3000, 2000, dist));
    const turq = paintedLight(shoalU).mul(dayHere);
    // (the flat sea has no body to carry the strip: laid on here)
    const colS0 = mix(col, mix(turq, col, fres.mul(0.8)), shallow.mul(0.6).mul(stripK.oneMinus()));
    // (the flat sea, away from the wading shelf: from some 30 cm of depth the island's own water colour wins over the sand)
    const own = displace ? float(0) : shelf.near.greaterThan(0.5).select(float(0), float(1)), deepen = smoothstep(0.12, 0.55, depth);
    const colS = displace ? colS0 : mix(mix(colS0, mix(stripColour, col, fres), stripK.mul(0.85)), mix(turq, col, fres.mul(0.8)), own.mul(shallow).mul(deepen));
    // see-through over the shallows, more so the shallower (the seabed shows, then the sand at the water's edge), and
    // all but opaque in deep water, where only the dark floor would show
    // (not where the wading shelf stands over a bottom that is really far deeper: there the water is the bed one sees, so the
    // deep floor, its edges and a shadow fallen metres down do not show through what looks knee-deep)
    const lie = sstep(0.9, 2.4, depth.sub(shelf.depth)).mul(sstep(2.6, 1.6, shelf.depth)).mul(sstep(5, 20, shelf.wide)).mul(onMap);
    const clear = shallow.mul(sstep(5, 0.8, depth)).mul(lie.oneMinus());
    // (and opaque where it is deeper, the floor's dark colour mixed in as it showed through before: else the ground
    // under the sea showed faintly through deep water too, and where the streamed tiles end, the edge between them and
    // the floor was a straight line across the sea)
    const aS0 = a.mul(mix(float(0.62), float(0.35), sstep(2.5, 0.3, depth))), aS = mix(float(1), displace ? aS0 : mix(aS0, a.mul(mix(float(0.12), float(0.8), deepen)), own), clear);
    const colD = mix(colS, mix(colS, paintedLight(vec3(0.027, 0.165, 0.251)).mul(dayHere), a.oneMinus()), clear.oneMinus().mul(lie.oneMinus()));   // (no deep floor mixed in over the shelf)
    // the waterline: a thin line of white water where the sea meets the beach. Unbroken from far off; near by it comes with each
    // wave, has gaps along the shore, and fades as the water sinks into the sand
    // (wider with distance, so from 1,500 ft the island still has its white rim of surf)
    const line = sstep(dist.mul(0.0011).add(0.5), 0.12, depth).mul(sstep(-0.25, 0.02, depth)).mul(smoothstep(0.2, 0.55, brk1.add(brk2.mul(0.5)))).mul(onMap).mul(sstep(3200, 2400, dist)).mul(0.8)
        .mul(displace ? mix(float(1), smoothstep(0.44, 0.6, brk1.mul(0.6).add(l1.mul(0.4))).mul(mix(float(0.3), float(1), sstep(0.8, 0.1, sf.v))), near) : gaps(smoothstep(0.44, 0.6, brk1.mul(0.6).add(brk2.mul(0.4))), 0.45).mul(mix(float(0.15), float(1), sstep(0.8, 0.1, sf.v))).mul(sstep(6, 2.5, ashore)));
    // (a wake's foam is broken up as it thins)
    const wake = fx.z.mul(smoothstep(0.15, 0.55, brk2.mul(0.6).add(fx.z.mul(0.75))));
    // round a rock: a skirt of foam that swells and falls with the waves, broken water coming in on the weather side, and
    // threads of foam drawn off to leeward
    const rn = texture(noiseTex, p.div(23)).r, heave = sin(S.uTime.mul(1.25).add(rn.mul(9)).add(dot(p, S.uWind).mul(0.11)));
    const weather = clamp(dot(rk.out, S.uWind).negate(), 0, 1), reach = heave.mul(1.6).add(5.2).add(weather.mul(2.6));
    // (torn, not a band: thick against the rock and on its weather side, holes and threads further out)
    const torn1 = texture(noiseTex, p.div(19).add(vec2(S.uTime.mul(0.011), S.uTime.mul(-0.007)))).g.mul(0.55).add(texture(noiseTex, p.div(5.3).sub(S.uTime.mul(0.019))).r.mul(0.45));
    const foot = sstep(reach, 2, rk.d).mul(sstep(-12, -3, rk.d)).mul(sstep(0.62, 0.3, torn1.add(sstep(2.2, reach, rk.d).mul(0.3)))).mul(weather.mul(0.3).add(0.5));
    let rockFoam = foot;
    if (displace) {
        const run = sstep(0.74, 0.96, fract(rk.d.div(8).add(S.uTime.mul(0.2)).add(rn.mul(2)))).mul(sstep(13, 4, rk.d)).mul(sstep(0.3, 2, rk.d)).mul(weather).mul(0.75);
        const drawn = texture(noiseTex, vec2(dot(p, vec2(S.uWind.y.negate(), S.uWind.x)).div(19), dot(p, S.uWind).div(130).sub(S.uTime.mul(0.012)))).g;
        rockFoam = max(max(foot, run.mul(smoothstep(0.35, 0.6, texture(noiseTex, p.div(5.7)).g))), sstep(0.56, 0.72, drawn).mul(sstep(46, 6, rk.d)).mul(sstep(-1, 1, rk.d)).mul(lee).mul(0.55));
    }
    // the outer reef: the swell breaking along it, a white line that comes and goes, and its wash running in behind; strongest
    // where the wind sends it, seen from far across the lagoon (never thinner than the eye can keep)
    const E = reefEdge(pAbs), facing = clamp(dot(E.out, S.uWind).negate().mul(0.5).add(0.5), 0, 1), fat = dist.mul(0.007);
    const roll = texture(noiseTex, vec2(E.b.mul(23), S.uTime.mul(0.004))).r, sE = E.s.add(sin(S.uTime.mul(0.55).add(roll.mul(19))).mul(7)).add(brk2.sub(0.5).mul(14));
    const broken = smoothstep(0.3, 0.55, texture(noiseTex, vec2(E.b.mul(61), E.s.div(160).add(S.uTime.mul(0.006)))).g.add(brk1.sub(0.5).mul(0.35)));
    const crestE = sstep(fat.add(16), 2, abs(sE.add(4))), washE = sstep(34, 8, abs(sE.add(34))).mul(sstep(0.5, 0.72, brk1.add(brk2).mul(0.5))).mul(0.7);
    const reefSurf = max(crestE.mul(mix(broken, float(0.85), sstep(500, 2500, dist))), washE).mul(facing.mul(0.6).add(0.4)).mul(E.on);
    const foamAll = max(max(max(reefSurf.mul(0.95), lace(clamp(max(max(displace ? max(foam, reefFoam) : foam, line), wake), 0, 1))), displace ? caps.mul(within.mul(-0.85).add(1)).mul(glass.mul(-0.6).add(1)).mul(mix(float(1), sstep(0.3, 0.62, laceN.add(caps.mul(0.22))), near.mul(0.85))) : caps), lace(clamp(rockFoam, 0, 1)).mul(0.8));
    // over a warm floor: the sky mirrored (nearly none looking down, nearly all along the water) and the sun's glitter, the
    // rest let through; under a rock's overhang, dark and still
    const under = sstep(13, -1, rk.d.add(brk1.sub(0.5).mul(9)).add(brk2.sub(0.5).mul(7))), sunOn = spec.mul(0.7), mirror = fres.mul(mix(float(1), float(0.65), smoothstep(0.12, 0.55, V.y))), aG = clamp(mirror.add(sunOn).add(0.015), 0.001, 1);
    const colG = skyHere.mul(mirror).mul(under.mul(-0.75).add(1)).add(S.uSunC.mul(sunOn).mul(under.oneMinus())).div(aG);
    const colB = mix(colD, colG, glass), aB = mix(aS, aG, glass);
    const col2 = mix(colB, lightHere.mul(displace ? vec3(0.7, 0.73, 0.74) : vec3(0.62, 0.65, 0.66)).mul(mix(float(1), laceN.mul(0.7).add(0.6).min(1), near)), foamAll), a2 = max(aB, foamAll);
    // round a floating hull: darker water, and a broken line of foam
    const hull = hullWater(noiseTex, dist), col3 = mix(mix(col2, paintedLight(vec3(0.02, 0.05, 0.07)), hull.y), lightHere.mul(vec3(0.62, 0.65, 0.67)), hull.x), a3 = max(a2, max(hull.x, hull.y));
    // round wheels standing in it, and the shadow of the aeroplane over them (render/waterline.js wadeWater). The shadow
    // only where the water is the bed one sees: where it is see-through, the sun's own shadow already falls on the ground
    const wade = wadeWater(noiseTex).toVar();
    let colW = col3.mul(craft.mul(0.65).oneMinus()).mul(wade.y.mul(0.32).oneMinus());
    colW = mix(colW, paintedLight(vec3(0.09, 0.4, 0.42)).mul(dayHere).mul(craft.mul(0.45).oneMinus()), wade.z.mul(0.8));
    colW = mix(colW, lightHere.mul(vec3(0.7, 0.73, 0.74)), wade.x);
    // (the shadow darkens what is seen through clear water too)
    const aW = max(max(mix(a3, 0.5, wade.z), wade.x), craft.mul(0.3));
    const f = hazeOf(dist);
    const m = asLight(new THREE.MeshBasicNodeMaterial({ colorNode: mix(colW, hazeColor(V.negate()), f), opacityNode: mix(aW, 1, f), transparent: true, depthWrite: false, fog: false, toneMapped: false }));
    if (positionNode) m.positionNode = positionNode;
    m.userData.covers = true;   // (render/post.js: it hides what lies under it from the shade and the bounced light too)
    return m;
};
// The sea and the dark floor under it follow the camera out to the far plane (main.js scales them to it). Their grid
// is fine near the middle and coarse at the rim (a point at t in [-1, 1] across sits at t·|t|), so the planet's curve
// (render/curve.js, which bends vertices) bends them smoothly.
function seaGrid(n = 96) {
    const g = new THREE.PlaneGeometry(2, 2, n, n), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); p.setXY(i, x * Math.abs(x), y * Math.abs(y)); }
    return g;
}
// The sea that moves (High): rings round the camera, each a little wider than the last (grow, then grow2 beyond r1),
// so the grid is as fine as the eye needs at every distance: 1.2 m cells at the middle, 2.5 m at 100 m, out to the
// far plane. In metres, in the frame's own axes (not turned or scaled).
function seaPolar({ seg, r0, grow, r1, grow2, r2 } = POLAR) {
    const rs = [];
    for (let r = r0; r < r2; r *= r < r1 ? grow : grow2) rs.push(r);
    const pos = new Float32Array((1 + rs.length * seg) * 3), idx = [];
    rs.forEach((r, j) => { for (let i = 0; i < seg; i++) { const a = i / seg * Math.PI * 2, o = (1 + j * seg + i) * 3; pos[o] = r * Math.sin(a); pos[o + 2] = r * Math.cos(a); } });
    // (from the far rings in to the near: the sea writes no depth, so that what swims under it can be drawn over it
    // (life/wetskin.js), and the nearer crests must still cover those behind)
    for (let j = rs.length - 2; j >= 0; j--) for (let i = 0; i < seg; i++) {
        const a = 1 + j * seg + i, b = 1 + j * seg + (i + 1) % seg, c = a + seg, d = b + seg;
        idx.push(a, c, b, b, c, d);
    }
    for (let i = 0; i < seg; i++) idx.push(0, 1 + i, 1 + (i + 1) % seg);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setIndex(new THREE.BufferAttribute(new Uint32Array(idx), 1));
    return g;
}
// two seas, one shown: the flat grid (Balanced: the waves shade it) and the polar grid the waves move (High)
const MATS = {};
const flat = new THREE.Mesh(seaGrid(), null), moved = new THREE.Mesh(seaPolar(), null);
// the moved sea once more, its depth alone, after what swims under it has been drawn over it (life/creatures.js, -0.5): the
// shade where things meet and the smoothing (render/post.js, High only) read the depth, and without it a hull or a rock
// lost its shade at the waterline, and what lies under the water threw specks on it
const seal = new THREE.Mesh(moved.geometry, null);
flat.rotation.x = -Math.PI / 2;
for (const m of [flat, moved, seal]) { m.frustumCulled = false; m.renderOrder = m === seal ? -0.4 : -1; }
export const sea = new THREE.Group();
sea.add(flat, moved, seal);
// the water's detail for the graphics setting (render/quality.js): High moves the surface and shades it with every
// wave; Balanced keeps it flat and shades it with the two highest swells and the longer half of the wind sea
export function setSeaDetail(hq) {
    moved.visible = seal.visible = !!hq; flat.visible = !hq;
    if (hq) {
        moved.material = MATS.high || (MATS.high = seaMaterial({ displace: true, waves: ALL_WAVES }));
        if (!MATS.seal) { MATS.seal = new THREE.MeshBasicNodeMaterial({ transparent: true, colorWrite: false, fog: false, toneMapped: false }); MATS.seal.positionNode = MATS.high.positionNode; }
        seal.material = MATS.seal;
    }
    else flat.material = MATS.flat || (MATS.flat = seaMaterial({ displace: false, waves: [1, 2, NS, NS + 1, NS + 2, NS + 3] }));
}
setSeaDetail(false);
export const seaDetail = () => ({ moved: moved.visible, triangles: (moved.visible ? moved : flat).geometry.index.count / 3 });
export const floor = new THREE.Mesh(seaGrid(48), new THREE.MeshBasicNodeMaterial({ color: lin("#072a40"), toneMapped: false }));
floor.rotation.x = -Math.PI / 2; floor.position.y = -24.5; floor.frustumCulled = false;
// the sea's reach: half its width (m), at least the 30 km it always had
export function seaReach(r) { flat.scale.set(r, r, 1); floor.scale.set(r, r, 1); }
seaReach(30000);
scene.add(sea, floor);

// ---------- the sea state, written to the shader each frame ----------
// S: the sea state (world/waves.js); t: the sea's time (s), the flight's own clock, so the floats ride the waves drawn.
// Each wave's phase is worked out here, in doubles, at the texture origin: the shader adds only k·d·(p − origin).
const TAU = Math.PI * 2, wrap = x => x - TAU * Math.floor(x / TAU);
let leeKey = "";
export function seaFrame(S, t) {
    cloudsInWater(tier() === "high" || tier() === "ultra");
    const U = seaU, O = texOrigin;
    for (let i = 0; i < S.n; i++) {
        const k = S.k[i], qa = S.q[i] * S.a[i];
        U.WA[i].set(k * S.dx[i], k * S.dz[i], wrap(k * (S.dx[i] * O.x + S.dz[i] * O.y) - S.om[i] * t + S.ph[i] + S.off[i]), S.a[i]);
        U.WB[i].set(qa * S.dx[i], qa * S.dz[i], S.len[i], qa * k);
    }
    U.uTime.value = t; U.uFxT.value = t % 1000;
    if (moved.visible) ripplesFrame(t, S.from, Math.max(1.4, S.U));
    U.uDb.value = S.db; U.uSurf.value.set(S.surfH, (t * SEA.surf.rate) % 1);
    U.uCap.value = S.cap; U.uStreak.value = S.streak; U.uPinch.value = S.pinch; U.uHs.value = S.hs;
    U.uWind.value.set(-Math.sin(S.from), Math.cos(S.from));
    // the ripple map stands for the waves too short to simulate: slight on a calm day, strong in a blow
    U.uRip.value = 0.45 + 0.75 * Math.min(1, Math.max(0, (S.U - 1.4) / 8));
    U.uCenter.value.set(sea.position.x, sea.position.z);
    // the lee is drawn into the shore map looking upwind: again when the wind or the swell has turned
    const key = S.from.toFixed(2) + "|" + S.swellFrom.toFixed(2);
    if (key !== leeKey) { leeKey = key; SHORE.up.value.set(Math.sin(S.from), -Math.cos(S.from)); SHORE.swellUp.value.set(Math.sin(S.swellFrom), -Math.cos(S.swellFrom)); SHORE.dirty = true; }
}

// ---------- what disturbs the water ----------
// seaTrail(id, x, z, width, spread, strength, more): the trail's head, moved along with whatever runs through the water (one
// trail at a time: the aircraft's, or whatever `id` last laid one); it leaves a point behind every so often, further apart
// the faster it goes (more.v, m/s), so that a fast run's trail is as long in time as a slow one's. Each point's foam widens at
// `spread` m/s and fades. more.line { side, wide, grow, fade, s }: the two thin lines the floats draw, `side` m out from the
// middle (0: one line, a keel's), which last longer than the churned water between them.
// seaRing(x, z, strength, speed): a ring spreading from a splash, or from air blown down on the water (a low pass's
// prop wash now; a rotor's downwash can call the same). seaFxFrame(dt) ages them and writes the uniforms.
const TRAIL = [], RINGS = [], NO_LINE = { side: 0, wide: 0.3, grow: 0, fade: 1, s: 0 };
let trailId = null;
export function seaTrail(id, x, z, width = 1.2, spread = 1, strength = 1, { v = 0, line = NO_LINE, fade = 1, arms = true } = {}) {
    // (the wash of the air is kept apart from a wake point by point, by its sign: a wake goes on behind as its maker lifts off)
    const wash = id === "wash";
    if (!wash && id !== trailId) { if (trailId !== null) TRAIL.length = 0; trailId = id; }
    // (off the water for a while, and on it again further on: no ribbon joins the two)
    if (TRAIL.length && Math.hypot(x - TRAIL[0].x, z - TRAIL[0].z) > 12) seaTrailBreak(x, z);
    const now = { x, z, w: width, spread, wash, fade, arms, s: strength, side: line.side, lw: line.wide, lg: line.grow, lf: line.fade, ls: line.s };
    // (all behind it faded away while it stood still: it begins again)
    if (TRAIL.length === 1) TRAIL.length = 0;
    let h = TRAIL[0]; const b = TRAIL[1];
    if (h && h.live && h.wash === wash && Math.hypot(h.x - b.x, h.z - b.z) < h.gap) { Object.assign(h, now); return; }
    // the head stays where it is, and a new one goes on from it (a trail begins at a point that shows nothing)
    if (!h) TRAIL.unshift(h = { ...now, s: 0, ls: 0, gap: 0 });
    const on = h.live && h.wash === wash; h.live = false;
    TRAIL.unshift({ ...now, live: true, gap: on ? Math.min(14, Math.max(1.5, v * 0.5)) : 1.5 });
    if (TRAIL.length > NT) TRAIL.length = NT;
}
// the trail ends and goes on at (x, z): two points that show nothing, so that no ribbon joins the two
export function seaTrailBreak(x, z) {
    const h = TRAIL[0]; if (!h) return;
    h.live = false; TRAIL.unshift({ ...h, x, z, spread: 0, s: 0, ls: 0, gap: 0 }, { ...h, s: 0, ls: 0 }); if (TRAIL.length > NT) TRAIL.length = NT;
}
// r: how wide it begins (the foam lies within it); fade: how fast it goes (1/s)
export function seaRing(x, z, strength = 1, speed = 2.2, r = 0.6, fade = 0.3) {
    RINGS.unshift({ x, z, r, s: Math.min(1.2, strength), v: speed, fade });
    if (RINGS.length > NR) RINGS.length = NR;
}
export const seaFx = () => ({ trail: TRAIL.length, rings: RINGS.length });
// a new flat frame (main.js reanchor): mp maps a point
export function shiftSeaFx(mp) { for (const a of [TRAIL, RINGS]) for (const e of a) mp(e); }
export function seaFxFrame(dt, cells = [], rain = 0) {
    const U = seaU, O = texOrigin, gone = e => !e || (e.s <= 0 && e.ls <= 0);
    for (let i = TRAIL.length - 1; i >= 0; i--) { const e = TRAIL[i]; e.w += e.spread * dt; e.s -= dt * (0.11 + 0.05 * e.s) * e.fade; e.lw += e.lg * dt; e.ls -= dt * e.lf; if (i === TRAIL.length - 1 && gone(e) && gone(TRAIL[i - 1])) TRAIL.pop(); }
    // (the oldest points fade out, by how far the head has come since the last one was dropped: nothing goes at a step)
    const h = TRAIL[0], full = TRAIL.length === NT && h.live ? Math.min(1, Math.hypot(h.x - TRAIL[1].x, h.z - TRAIL[1].z) / h.gap) : 0, last = i => Math.min(1, Math.max(0, TRAIL.length - 1 - i - full) / 5);
    for (let i = RINGS.length - 1; i >= 0; i--) { const e = RINGS[i]; e.r += e.v * dt; e.s -= dt * e.fade; if (e.s <= 0) RINGS.splice(i, 1); }
    for (let i = 0; i < NT; i++) { const e = TRAIL[Math.min(i, TRAIL.length - 1)]; if (e) U.trail[i].set(e.x - O.x, e.z - O.y, e.w, i < TRAIL.length ? Math.max(0, e.s) * last(i) * (e.wash ? -1 : 1) : 0); else U.trail[i].set(0, 0, 1, 0);
        if (e) U.lines[i].set(e.side, e.lw, i < TRAIL.length ? Math.max(0, e.ls) * last(i) : 0, (e.side > 0 ? 0.5 : 1) * (e.arms === false ? -1 : 1)); else U.lines[i].set(0, 1, 0, 1); }
    for (let i = 0; i < NR; i++) { const e = RINGS[i]; if (e) U.rings[i].set(e.x - O.x, e.z - O.y, e.r, e.s); else U.rings[i].set(0, 0, 1, 0); }
    U.uFx.value = TRAIL.length || RINGS.length ? 1 : 0;
    for (let i = 0; i < NC; i++) { const c = cells[i]; if (c) U.cells[i].set(c.x - O.x, c.z - O.y, c.R, 0); else U.cells[i].set(0, 0, 0, 0); }
    U.uRain.value = cells.length ? rain : 0;
}
// where the sun is (a unit vector towards it), for the tests and shots
export const sunDir = () => skyUniforms.uSun.value;
