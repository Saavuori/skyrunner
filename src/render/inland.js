import { riverShape } from "../world/watershape.js";
import * as THREE from "three";
import { abs, attribute, cameraPosition, clamp, dot, float, floor, fract, length, max, min, mix, modelViewMatrix, normalize, positionLocal, positionWorld, pow, reflect, select, sin, smoothstep, sqrt, texture, uv, varying, vec2, vec3, vec4, luminance, cross, modelWorldMatrix, positionGeometry, step } from "three/tsl";
import { uniform } from "./uniforms.js";
import { uniform as ofObject } from "three/tsl";   // (a value of one island's own, set as its water is drawn)
import { canvas, canvasTex } from "./graphics.js";
import { asLight, skyColor, skyUniforms } from "./sky.js";
import { draw } from "./tier.js";
import { paintedLight } from "./tone.js";
import { noiseTex, seaU, stirred } from "./sea.js";
import { craftShadow, hullWater, wadeWater } from "./waterline.js";
import { waterSky } from "./cloudreflect.js";
import { lakeImage, lakeTry } from "./lakemirror.js";
import { rng } from "../util.js";
import { BANK, FAR, VIEW } from "../data/isleview.js";
import { CF } from "./cloudfield.js";
import { fogDensity } from "./sky.js";
import { lin } from "./graphics.js";
import { SKYLIGHT } from "./sky.js";
import { ac, noiseBed } from "../audio.js";
import { state } from "../game.js";
import { clock } from "../world/daytime.js";
import { reliefH, reliefUv, skyHaze, tallHaze } from "../world/epicland.js";
import { dropFire, makeFire } from "./fire.js";
import { ergRidges } from "../world/epic.js";
import { dropMirror, makeMirror, mirrorFrame } from "./saltmirror.js";

// ---------- inland water: lakes, rivers, falls and mist ----------
// docs/ARCHITECTURE.md ("Inland water"). The sea (render/sea.js) is one sheet at height 0; this is the water that stands or
// runs above it, on the authored islands (world/epic.js lakes, rivers, falls). One material draws every lake and river of
// an island: each vertex says how deep the water is, how it flows and how broken it is. It reflects the sky, and the
// mountains: the reflected ray is followed a few steps over the island's relief map (world/epicland.js), so the peaks
// stand upside down in the lake without the scene being drawn twice. The falls are sheets that follow the arc water takes,
// their streaks speeding up as they fall; spray, dawn mist and the hot pools' steam are soft cards that fade where they
// meet the ground. Colours are worked out as shown (sRGB), as the sea's are.

// a tileable ripple map (normals), calmer than the sea's
const ripples = (() => {
    const S = 256, r = rng(977), w = [];
    for (let i = 0; i < 22; i++) { let kx = Math.round((r() - 0.5) * (6 + i * 1.4)), ky = Math.round((r() - 0.5) * (6 + i * 1.4)); if (!kx && !ky) ky = 1; w.push([kx, ky, 1 / Math.hypot(kx, ky) ** 1.1, r() * 6.283]); }
    const h = new Float32Array(S * S);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { let v = 0; for (const [a, b, k, p] of w) v += k * Math.sin((a * x + b * y) / S * 6.28318 + p); h[y * S + x] = v; }
    const [c, g] = canvas(S, S), im = g.createImageData(S, S);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
        const dx = (h[y * S + (x + 1) % S] - h[y * S + (x + S - 1) % S]) * 2, dy = (h[((y + 1) % S) * S + x] - h[((y + S - 1) % S) * S + x]) * 2, l = Math.hypot(dx, dy, 1), i = (y * S + x) * 4;
        im.data[i] = (0.5 - dx / l * 0.5) * 255; im.data[i + 1] = (0.5 - dy / l * 0.5) * 255; im.data[i + 2] = 255; im.data[i + 3] = 255;
    }
    g.putImageData(im, 0, 0);
    const t = canvasTex(c, false); t.anisotropy = 8;
    return t;
})();
// ---------- the light the water's colours are worked out in, as shown on the screen ----------
const sunShown = uniform(new THREE.Color(1, 0.95, 0.85)), skyShown = uniform(new THREE.Color(0.55, 0.68, 0.8)), dayK = uniform(1), openK = uniform(1);

// what the reflected ray R from W meets over the colour `mirror`: the mountains on the relief map, where the tier follows it
export function landMirror(V, W, R, mirror, own = null) {
    const U = V.U;
    if (!V.T.mirror) return mirror;
    const n = V.T.mirror; let hitT = float(-1), prev = float(0), gap = float(-26), tt = 26;
    for (let i = 0; i < n; i++) {
        const d = float(tt), p = W.add(R.mul(d)), g1 = U.relief.sample(reliefUv(U, p.xz)).r.sub(p.y).toVar(), in_ = g1.greaterThan(0).and(hitT.lessThan(0));
        // (where between the two steps it went in, by how far under and over the ground they were: else the far shore comes in slices)
        hitT = select(in_, mix(prev, d, gap.negate().div(g1.sub(gap).max(0.01)).clamp(0, 1)), hitT).toVar(); prev = d; gap = g1.min(-0.01); tt *= n > 10 ? 1.32 : 1.95;
    }
    const p = W.add(R.mul(hitT.max(0))), s = U.relief.sample(reliefUv(U, p.xz)), l = U.light.sample(reliefUv(U, p.xz));
    const nn = vec3(s.g, sqrt(max(float(1).sub(s.g.mul(s.g)).sub(s.b.mul(s.b)), 0.01)), s.b), ndl = max(dot(nn, U.sun), 0).mul(l.r);
    // (as the ground itself is drawn: on the desktop tiers its faces are bare and dark, world/epicground.js)
    // (own: [flat, steep] colours as shown, of hills that are not green)
    const bare = V.land && draw().air, alb = own ? mix(vec3(...own[1]), vec3(...own[0]), smoothstep(0.6, 0.9, nn.y)) : mix(bare ? mix(vec3(0.27, 0.27, 0.27), vec3(0.23, 0.3, 0.15), smoothstep(0.55, 0.85, nn.y)) : mix(vec3(0.44, 0.42, 0.39), vec3(0.3, 0.42, 0.19), smoothstep(0.5, 0.72, nn.y)), bare ? vec3(0.15, 0.23, 0.1) : vec3(0.19, 0.31, 0.12), s.a);
    const lit = alb.mul(sunShown.mul(ndl.mul(0.95)).add(skyShown.mul(openK).mul(l.g.mul(0.42).add(0.14))));
    const hz = smoothstep(0, 9000, hitT);
    mirror = mix(mirror, paintedLight(mix(lit, skyShown.mul(0.9), hz.mul(0.6))), hitT.greaterThan(0).select(U.has, float(0)));
    return mirror;
}

// aWater: x depth (m, negative on the bank), y how broken (0 glass, 1 white), z what it is (world/watershape.js: 0 water; 1 to 2
// a hot pool, its middle to its rim; 3 to 4 a warm stream, its middle to its banks; -1 to -2 tar; lava has its own material,
// render/fire.js), w speed (m/s);
// aFlow: along and across the flow (m), for a river; a lake's are its place in the world, with speed 0
// (cave: under a roof, what is different about water there: light() how much daylight it has, mirror(W, R) what it shows,
// sun(W) whether the sun comes down on it; world/caveview.js and cavelight.js)
// ----- one material for every island's water
// Each island had a water material of its own, and each was put together at its first look, 30 ms of one frame: other
// islands' lakes, come into sight as one climbs, were jolts. They differ by numbers and two maps alone, so those are the
// drawn mesh's own (userData.water, waterValues) and the material is one: written once.
const WATERS = new Map();
// an island's uniforms and maps, read from the mesh being drawn (its userData[key].U)
function islandOfMesh(key) {
    // (stand-ins until a mesh is drawn, as the islands' own begin with: world/epicland.js islandUniforms)
    const still = (data, type) => { const t = new THREE.DataTexture(data, 1, 1, THREE.RGBAFormat, type); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.needsUpdate = true; return t; };
    const per = (first, get) => ofObject(first).onObjectUpdate(({ object }) => get(object.userData[key]));
    const map = (t, name) => texture(t).onObjectUpdate(({ object }) => object.userData[key].U[name].value);
    return {
        at: per(new THREE.Vector2(), w => w.U.at.value), size: per(1, w => w.U.size), has: per(0, w => w.U.has.value), sun: per(new THREE.Vector3(0, 1, 0), w => w.U.sun.value), time: per(0, w => w.U.time.value),
        relief: map(still(new Uint16Array(4), THREE.HalfFloatType), "relief"), light: map(still(new Uint8Array([255, 255, 0, 255]), THREE.UnsignedByteType), "light"),
    };
}
export function waterValues(V) {
    const own = (VIEW[V.isle.key] || {}).water, col = (c, d) => new THREE.Color().setRGB(...(c || d));
    return { U: V.U, shallow: col(own && own.shallow, [0.27, 0.5, 0.38]), shallowRun: col(own && own.shallow, [0.2, 0.37, 0.31]), deep: col(own && own.deep, [0.035, 0.19, 0.175]), deepEnd: own ? 7 : 16, murk: own && own.murk ? 0.96 : 0.4 };
}
export function sharedWater(V) {
    const key = `${V.T.mirror}|${!!(V.land && draw().air)}|${lakeTry.bare}`;
    let m = WATERS.get(key);
    if (!m) {
        const U = islandOfMesh("water");
        const per = (first, get) => ofObject(first).onObjectUpdate(({ object }) => get(object.userData.water));
        const of = { shallow: per(new THREE.Color(), w => w.shallow), shallowRun: per(new THREE.Color(), w => w.shallowRun), deep: per(new THREE.Color(), w => w.deep), deepEnd: per(16, w => w.deepEnd), murk: per(0.4, w => w.murk) };
        m = waterMaterial({ U, T: V.T, land: V.land, own: of });
        m.userData.shared = true;
        WATERS.set(key, m);
    }
    return m;
}
export function waterMaterial(V, cave = null) {
    const U = V.U, a = attribute("aWater", "vec4"), f = attribute("aFlow", "vec2"), W = positionWorld, t = U.time, tau = attribute("aTau", "float");
    const depth = a.x, broken = a.y, hot = clamp(a.z, 0, 1), tar = clamp(a.z.negate(), 0, 1), creek = smoothstep(2.4, 2.8, a.z), speed = a.w, toCam = cameraPosition.sub(W), dist = length(toCam), Vw = toCam.div(dist);
    const rip = (p, k) => texture(ripples, p).xy.mul(2).sub(1).mul(k), out = attribute("aMouth", "float");
    // still water: two slow ripple layers, catspaws of wind between glassy patches; running water: ripples carried along
    const paws = smoothstep(0.42, 0.7, texture(noiseTex, f.div(610).add(t.mul(0.004))).r), run = smoothstep(0.02, 0.5, speed);
    const still = rip(f.div(19).add(vec2(t.mul(0.011), t.mul(-0.007))), 0.05).add(rip(f.div(61).add(vec2(t.mul(-0.004), t.mul(0.006))), 0.045)).mul(paws.mul(1.3).add(0.12));
    // where a running water's drift lies along it: by the time the water takes (world/watershape.js), in metres at 3 m/s, so
    // that it runs as fast as the water does everywhere and, however long one looks, is never drawn out or squeezed. Still water: its place
    const along = k => speed.greaterThan(0.01).select(tau.sub(t.mul(k)).mul(3), f.y), fy = along(1);
    // two phases of the same ripples, each fading out before it is stretched, so the flow never tears
    const ph = fract(t.mul(0.6)), ph2 = fract(t.mul(0.6).add(0.5)), fl = p => vec2(f.x.div(9), f.y.sub(speed.mul(p.div(0.6)).mul(1)).div(14));
    // (two sizes of ripple, the second turned a little: one alone repeats down a river as a lattice)
    const fine = p => vec2(p.x.mul(0.86).add(p.y.mul(0.51)), p.y.mul(0.86).sub(p.x.mul(0.51))).mul(2.37).add(0.21);
    const flow = mix(rip(fl(ph), 0.65).add(rip(fine(fl(ph)), 0.45)), rip(fl(ph2).add(0.37), 0.65).add(rip(fine(fl(ph2)).add(0.6), 0.45)), ph.sub(0.5).abs().mul(2)).mul(broken.mul(0.5).add(0.13));
    // what floats on it stirs it as it does the sea: the wake, the floats' lines, the rings of a splash (render/sea.js)
    const by = stirred(W.xz.sub(seaU.uOrigin)).toVar();
    // (in a cave no wind reaches it: it slides by like oil, but for the rings where the roof drips into it)
    let drips = vec2(0);
    if (cave) {
        const cell = floor(f.add(U.at).div(11)), h = fract(sin(dot(cell, vec2(127.1, 311.7))).mul(43758.5453)), turn = fract(t.mul(h.mul(0.14).add(0.16)).add(h.mul(7.3)));
        const off = fract(f.add(U.at).div(11)).sub(vec2(fract(h.mul(17.3)).mul(0.5).add(0.25), fract(h.mul(41.9)).mul(0.5).add(0.25))).mul(11), d = length(off), x = d.sub(turn.mul(5.2));
        drips = off.div(d.max(0.05)).mul(sin(x.mul(9))).mul(smoothstep(1.1, 0, abs(x))).mul(turn.oneMinus().mul(turn.oneMinus())).mul(smoothstep(0.35, 0.45, h)).mul(0.16).mul(smoothstep(500, 60, dist));
    }
    const g = (cave ? still.mul(0.55).add(flow.mul(0.06)).add(drips) : mix(still, flow, run).mul(smoothstep(2600, 200, dist).mul(0.85).add(0.15))).add(by.xy);
    // a hot pool boils over its vent
    const boil = hot.mul(creek.oneMinus()).mul(smoothstep(0.4, 0.05, a.z.sub(1))), pop = rip(f.div(3.1).add(vec2(t.mul(0.07), t.mul(0.11))), 1).add(rip(f.div(4.7).sub(vec2(t.mul(0.09), t.mul(0.05))), 1)).mul(boil.mul(0.16)).mul(smoothstep(900, 100, dist));
    // tar heaves: here and there a slow dome swells, stands and falls in
    let heave = vec2(0);
    {
        const cell = floor(f.div(6.5)), h = fract(sin(dot(cell, vec2(127.1, 311.7))).mul(43758.5453)), turn = fract(t.mul(h.mul(0.05).add(0.05)).add(h.mul(7.3))), grow = smoothstep(0, 0.75, turn).mul(smoothstep(0.86, 0.78, turn));
        const off = fract(f.div(6.5)).sub(vec2(fract(h.mul(17.3)).mul(0.5).add(0.25), fract(h.mul(41.9)).mul(0.5).add(0.25))).mul(6.5), d = length(off), R = grow.mul(h.mul(1.7).add(0.3)).add(0.001);
        heave = off.div(R).mul(smoothstep(R, R.mul(0.7), d)).mul(1.1).add(off.div(d.max(0.05)).mul(smoothstep(0.5, 0, d.sub(turn.sub(0.8).mul(14)).abs())).mul(smoothstep(0.8, 0.86, turn)).mul(smoothstep(1, 0.9, turn)).mul(0.25)).mul(tar).mul(smoothstep(900, 100, dist));
    }
    const N = normalize(vec3(g.x.mul(tar.mul(0.8).oneMinus()).add(heave.x).add(pop.x), 1, g.y.mul(tar.mul(0.8).oneMinus()).add(heave.y).add(pop.y)));
    const R0 = reflect(Vw.negate(), N), R = normalize(vec3(R0.x, R0.y.abs().max(0.015), R0.z));
    const fres = pow(max(dot(N, Vw), 0).oneMinus(), cave ? 3 : 5).mul(cave ? 0.82 : 0.95).add(cave ? 0.18 : 0.05);
    // what the reflected ray meets: the mountains on the relief map, else the sky
    // (the clouds in it: on still water near by, none on a broken or far one; the mountains stand before them)
    let mirror = cave ? cave.mirror(W, R) : waterSky(W, R, skyColor(R), smoothstep(0.6, 0.05, broken).mul(smoothstep(1500, 6000, dist).oneMinus()));
    // (the shadow of an aeroplane goes where the bed is seen, and has the sun's own shadow on it)
    const craft = cave ? float(0) : craftShadow().mul(smoothstep(0.3, 4, depth)).toVar();
    if (!cave) mirror = landMirror(V, W, R, mirror);
    // our own aeroplane, nearer than the hills: in still water only (render/lakemirror.js)
    const image = cave ? vec4(0) : lakeImage(mirror, W, N, dist, smoothstep(0.6, 0.1, broken).mul(run.oneMinus())).toVar();
    if (!cave) mirror = image.rgb;
    // (the aeroplane's shadow does not darken its own image)
    const shaded = craft.mul(image.a.oneMinus());
    const l0 = U.light.sample(reliefUv(U, W.xz)), amb = skyShown.mul(l0.g.mul(0.5).add(0.35)), sunHere = sunShown.mul(l0.r).mul(cave ? cave.sun(W) : float(1));
    // warm water has its colours in rings: what lives in it goes by the heat. Blue over the vent, then turquoise, green, yellow and
    // rust at the cool rim (and in a stream, along the banks), ragged, in streaks and fingers
    function warm() {
        const ragged = texture(noiseTex, f.div(23)).g.sub(0.5).mul(0.34).add(texture(noiseTex, f.div(6.1)).r.sub(0.5).mul(0.16));
        const q = a.z.sub(1).add(ragged), band = (c, from, to, next) => mix(c, next, smoothstep(from, to, q));
        let c = band(vec3(0.008, 0.08, 0.28), 0.12, 0.45, vec3(0.02, 0.27, 0.44));
        c = band(c, 0.48, 0.64, vec3(0.08, 0.47, 0.4)); c = band(c, 0.66, 0.74, vec3(0.36, 0.5, 0.1));
        c = band(c, 0.76, 0.84, vec3(0.8, 0.55, 0.04)); c = band(c, 0.87, 0.96, vec3(0.55, 0.17, 0.025));
        // (seen through a few feet of water, milky with what is dissolved in it)
        // (a stream is clear along its middle and has ochre and rust only where it is shallow, at its banks)
        const bank = a.z.sub(3).add(ragged.mul(1.3)), run_ = mix(mix(vec3(0.05, 0.24, 0.27), vec3(0.3, 0.36, 0.16), smoothstep(0.4, 0.66, bank)), vec3(0.45, 0.22, 0.045), smoothstep(0.64, 0.9, bank));
        return mix(mix(c, vec3(0.2, 0.34, 0.34), 0.3), run_, creek);
    }
    // the water's own colour: green over the shallows, near black in the deep; a hot pool milky and turquoise
    // (an island may have waters of its own colour, src/data/isleview.js)
    const o = V.own || (() => { const w = waterValues(V); return { shallow: vec3(w.shallow.r, w.shallow.g, w.shallow.b), shallowRun: vec3(w.shallowRun.r, w.shallowRun.g, w.shallowRun.b), deep: vec3(w.deep.r, w.deep.g, w.deep.b), deepEnd: float(w.deepEnd), murk: float(w.murk) }; })();
    // running water has pools and riffles one after another down its bed: deep and green-blue in the one, thin, broken and
    // white over stones in the other
    const flows = run.mul(max(hot, tar).oneMinus()), riffle = smoothstep(0.5, 0.66, texture(noiseTex, vec2(0.31, f.y.div(540))).r.add(texture(noiseTex, vec2(f.y.div(170), 0.77)).g.sub(0.5).mul(0.5))).mul(flows);
    const pool = smoothstep(0.25, 1.7, depth).mul(riffle.mul(0.75).oneMinus());
    const body = mix(mix(mix(o.shallow, o.shallowRun, run), mix(o.deep, vec3(0.015, 0.13, 0.15), run), mix(smoothstep(float(0.3), o.deepEnd, depth), pool, run)), warm(), hot);
    const own = mix(body, vec3(0.018, 0.015, 0.012), tar).mul(hot.mul(0.12).add(1)).mul(texture(noiseTex, vec2(f.x.div(53), fy.div(171))).g.mul(run).mul(0.7).add(run.mul(-0.35)).add(1)).mul(amb.mul(0.95).add(sunHere.mul(0.75)));
    // (a river is never a glass: it shows more of its own colour than of the sky; in a cave it is clear and nearly black: all one sees in it is what it mirrors, and the green floor where the sun reaches it)
    let c = cave ? mix(paintedLight(mix(vec3(0.004, 0.022, 0.026), vec3(0.02, 0.15, 0.14).mul(smoothstep(3, 0.2, depth).add(0.25)), cave.sun(W))).mul(cave.light()), mirror, fres) : mix(paintedLight(own), mirror, fres.mul(run.mul(0.3).oneMinus()));
    // the sun's glitter
    const nh = max(dot(N, normalize(Vw.add(skyUniforms.uSun))), 0);
    c = c.add(sunHere.mul(pow(nh, 700).mul(11).add(pow(nh, 90).mul(0.2))).mul(dayK).mul(shaded.oneMinus()));
    // white water: streaks running with the flow, foam along the banks and round the fall's foot
    const s1 = texture(noiseTex, vec2(f.x.mul(0.93).add(fy.mul(0.11)).div(31), fy.sub(f.x.mul(0.2)).div(61))).r, s2 = texture(noiseTex, vec2(f.x.sub(fy.mul(0.07)).div(11.7), along(1.2).add(f.x.mul(0.3)).div(41))).g;
    // (torn into lace, or it is paint)
    const lace = texture(noiseTex, vec2(f.x.add(fy.mul(0.23)).div(5.3), fy.sub(f.x.mul(0.31)).div(11.9))).r.mul(0.55).add(texture(noiseTex, vec2(f.x.sub(fy.mul(0.4)).div(1.9), fy.add(f.x.mul(0.4)).div(3.3)).add(0.3)).g.mul(0.45));
    const foaming = creek.mul(0.55).oneMinus();
    const white0 = smoothstep(broken.oneMinus().mul(0.62).add(0.16), broken.oneMinus().mul(0.62).add(0.46), s1.mul(0.55).add(s2.mul(0.6))), white = white0.mul(smoothstep(0.62, 0.3, lace.sub(white0.mul(0.32)).sub(broken.mul(0.12))));
    const edge = smoothstep(0.55, 0.05, depth).mul(smoothstep(0.35, 0.6, s2.add(0.12))).mul(smoothstep(0.6, 0.38, lace)).mul(smoothstep(0.05, 0.3, broken).mul(0.7).add(0.1)).mul(max(hot, tar).oneMinus());
    const wake = by.z.mul(smoothstep(0.3, 0.75, lace.oneMinus().mul(0.6).add(by.z.mul(0.75))));
    // stones: along the banks and across the riffles, standing out of the water; the current breaks white against them and
    // trails away behind them (none from far off, where they would only shimmer)
    const stoneAt = p => texture(noiseTex, p.div(vec2(23, 31))).r.mul(0.6).add(texture(noiseTex, vec2(p.x.mul(0.8).add(p.y.mul(0.6)), p.y.mul(0.8).sub(p.x.mul(0.6))).div(9.7).add(0.37)).g.mul(0.4));
    const bank = smoothstep(0.95, 0.1, depth), more = bank.mul(0.17).add(riffle.mul(0.09)).sub(smoothstep(0.7, 2, depth).mul(0.14)), sn = stoneAt(f).add(more), nearby = flows.mul(smoothstep(1600, 500, dist));
    // (none under a roof: the cave's water is still)
    const stone = smoothstep(0.57, 0.59, sn).mul(nearby).mul(cave ? float(0) : float(1)).mul(smoothstep(0, 0.2, out).oneMinus()).mul(smoothstep(-0.04, 0.02, depth));
    const collar = smoothstep(0.525, 0.585, sn.add(lace.sub(0.5).mul(0.16))).mul(stone.oneMinus()).mul(riffle.mul(0.8).add(0.2)).mul(smoothstep(0.55, 0.25, lace));
    const trail = smoothstep(0.57, 0.65, stoneAt(vec2(f.x, f.y.sub(4.5))).add(more)).mul(smoothstep(0.62, 0.34, texture(noiseTex, vec2(f.x.div(3.1), fy.div(9))).r)).mul(stone.oneMinus()).mul(riffle.mul(0.7).add(0.3));
    const tumble = riffle.mul(smoothstep(0.5, 0.7, s2.mul(0.55).add(lace.oneMinus().mul(0.5)))).mul(smoothstep(1.8, 0.4, depth));
    const streaks = white.mul(smoothstep(0.02, 0.12, broken)).mul(foaming).mul(mix(float(1), max(riffle.mul(0.8).add(0.15), smoothstep(0.45, 0.85, broken)), run));
    const rough = max(collar.add(trail).mul(nearby), tumble.mul(0.85).mul(flows));
    const foam = clamp(cave ? max(streaks.add(edge).mul(smoothstep(0.55, 0.9, broken)), wake) : max(max(streaks.add(edge), wake), rough), 0, 0.96).mul(smoothstep(0, 0.45, out).oneMinus());
    // (white water in the sun is as bright as snow: over what the curve can show, so it keeps its shape)
    const white1 = paintedLight(vec3(0.93, 0.96, 0.96).mul(amb.mul(0.8).add(sunHere.mul(0.6)))).mul(1.35);
    const rock = paintedLight(mix(vec3(0.24, 0.235, 0.2), vec3(0.62, 0.56, 0.46), texture(noiseTex, f.div(3.7)).g).mul(amb.mul(0.8).add(sunHere.mul(0.75))).mul(smoothstep(0.57, 0.68, sn).mul(0.6).add(0.62)));
    c = mix(mix(c, rock, stone), white1, foam);
    // and at its rim tar has dried: a brown skin, cracked and dusty, that mirrors nothing
    const dried = smoothstep(0.52, 0.66, a.z.negate().sub(1).add(texture(noiseTex, f.div(19)).g.sub(0.5).mul(0.6)).add(texture(noiseTex, f.div(5.3)).r.sub(0.5).mul(0.25))).mul(tar);
    const cracks = smoothstep(0.035, 0.008, texture(noiseTex, f.div(23).add(texture(noiseTex, f.div(9)).rg.mul(0.12))).r.sub(0.5).abs());
    const skin = mix(vec3(0.24, 0.17, 0.11), vec3(0.55, 0.45, 0.31), smoothstep(0.3, 0.7, texture(noiseTex, f.div(31)).g.mul(0.6).add(texture(noiseTex, f.div(6.7)).r.mul(0.4)))).mul(cracks.mul(0.55).oneMinus()).mul(amb.mul(0.95).add(sunHere.mul(0.75)));
    c = mix(c, paintedLight(skin), dried);
    // round a floating hull, as on the sea
    const hull = hullWater(noiseTex, dist), wl = max(hull.x, hull.y);
    c = mix(mix(c, paintedLight(vec3(0.02, 0.05, 0.07)), hull.y), white1, hull.x);
    // and round a wheeled aeroplane standing in it
    const wade = wadeWater(noiseTex).toVar();
    c = mix(mix(c.mul(shaded.mul(0.6).oneMinus()).mul(wade.y.mul(0.32).oneMinus()), paintedLight(vec3(0.09, 0.3, 0.3)), wade.z.mul(0.7)), white1, wade.x);
    // (a river hides its bed sooner than still water does)
    const clear = smoothstep(0, 0.5, depth).mul(mix(o.murk, float(0.97), smoothstep(0.3, 5, depth))), thick = smoothstep(-0.02, 0.22, depth).mul(mix(float(0.68), float(0.97), smoothstep(0.15, 1.5, depth)));
    const see = cave ? smoothstep(0, 0.25, depth) : max(mix(mix(clear, thick, run), smoothstep(0, 0.3, depth).mul(mix(float(0.93), float(1), tar)), max(hot, tar)), stone);
    // at a mouth the river runs out into the sea in tongues that the waves break up, brown with what it carries, taking on the
    // sea's own green as it goes (`out`: how far gone, watershape.js)
    const eddy = texture(noiseTex, W.xz.div(61).add(vec2(t.mul(0.011), 0.21))).r.mul(0.6).add(texture(noiseTex, W.xz.div(17).sub(vec2(0, t.mul(0.028)))).g.mul(0.4)), atSea = smoothstep(0, 0.2, out), far = clamp(out.add(eddy.sub(0.52).mul(1.9).mul(atSea)), 0, 1);
    const silt = paintedLight(vec3(0.44, 0.38, 0.22).mul(amb.mul(0.9).add(sunHere.mul(0.7)))), green = paintedLight(vec3(0.16, 0.52, 0.48).mul(amb.mul(0.9).add(sunHere.mul(0.7))));
    c = mix(mix(c, silt, atSea.mul(smoothstep(0.62, 0.34, eddy)).mul(0.45)), green, smoothstep(0.1, 0.8, far).mul(0.7));
    const m = asLight(new THREE.MeshBasicNodeMaterial({ colorNode: c.min(mix(float(24), float(0.6), hot)), opacityNode: clamp(max(max(mix(max(max(see, wl), max(foam, fres.mul(smoothstep(0, 0.4, depth)))), 0.5, wade.z), wade.x), craft.mul(smoothstep(0, 0.2, depth)).mul(0.3)), 0, 1).mul(smoothstep(0.1, 0.95, far).oneMinus()), transparent: true, depthWrite: false, toneMapped: false }));
    m.hazeNode = tallHaze;
    // seen from far off the ground's mesh is coarser than the water's edge: a little nearer the eye, so it isn't lost in it
    m.setupPositionView = () => modelViewMatrix.mul(vec4(attribute("position", "vec3"), 1)).xyz.mul(0.9965);
    return m;
}
// (r: from world/watershape.js; without one it is empty until filled)
function waterMesh(V, r) {
    const g = new THREE.BufferGeometry(), m = new THREE.Mesh(g, V.wmat); if (V.wmat.userData.shared) m.userData.water = V.waterOf ||= waterValues(V);
    m.position.set(V.isle.X, 0, V.isle.Z); m.renderOrder = 1; m.visible = false; V.group.add(m);
    if (r) fill(m, r);
    return m;
}
function fill(m, r) {
    const g = m.geometry; g.setAttribute("position", new THREE.BufferAttribute(r.pos, 3)); g.setAttribute("aWater", new THREE.BufferAttribute(r.wat, 4)); g.setAttribute("aFlow", new THREE.BufferAttribute(r.flow, 2)); g.setAttribute("aMouth", new THREE.BufferAttribute(r.mouth, 1)); g.setAttribute("aTau", new THREE.BufferAttribute(r.tau, 1)); g.setIndex(new THREE.BufferAttribute(r.idx, 1)); g.computeBoundingSphere();
    m.userData.made = m.visible = true;
}
export const riverMesh = (V, r) => { const m = waterMesh(V, riverShape(V.isle, r)); m.name = "river " + r.id; return m; };

// ---------- the falls ----------
// The shape is world/watershape.js fallShape, made in the island's worker. One material draws its four layers: the wet
// rock, the foam at the foot, the veil and the strands. The water is white; only its shade side takes the sky's blue.
// Its pattern comes down at the water's own speed, a second one faster over it.
export function fallMaterial(V) {
    const U = V.U, a = attribute("aFall", "vec4"), D = attribute("aDir", "vec4"), sd = attribute("aSeed", "float"), t = U.time;
    const side = a.x, tf = a.y, kind = a.z, hw = a.w, frac = D.w, W = positionWorld;
    const is = v => float(1).sub(clamp(kind.sub(v).abs().mul(2), 0, 1)), veil = is(0), strand = is(1), rock = is(2), foamy = is(3);
    // a strand's card is turned to the eye about the way the water goes, and never thinner than shows from where one is
    const world = modelWorldMatrix.mul(vec4(positionGeometry, 1)).xyz, toEye = cameraPosition.sub(world), wide = max(hw, length(toEye).mul(0.0009)).mul(step(0.001, hw));
    const at = positionGeometry.add(normalize(cross(D.xyz, toEye)).mul(side.mul(wide)));
    // the water's own pattern: drawn out along the fall
    const su = mix(side.mul(0.9), side.mul(max(hw, 1).div(16)), strand).add(sd.mul(7.3)), s1 = tf.sub(t).mul(0.23), s2 = tf.sub(t.mul(1.55)).mul(0.47);
    const n1 = texture(noiseTex, vec2(su.add(s1.mul(0.13)), s1.add(su.mul(0.3)))).r, n2 = texture(noiseTex, vec2(su.mul(2.3).add(0.4), s2.add(su.mul(0.5)))).g, n3 = texture(noiseTex, vec2(su.mul(0.8).add(0.7), tf.sub(t.mul(1.2)).mul(0.9))).g;
    const dens = n1.mul(0.6).add(n2.mul(0.55)), dist = length(cameraPosition.sub(W)), ragged = side.abs().add(n3.sub(0.5).mul(0.9)), lip = smoothstep(0, 0.035, frac), solid = smoothstep(0.22, 0, frac).mul(0.26);
    const n4side = texture(noiseTex, vec2(side.mul(0.4).add(0.6), tf.sub(t).mul(0.5))).r;
    // (nothing is left at a card's very edge, or it shows as a straight cut)
    const inside = smoothstep(1, 0.6, side.abs()), core = smoothstep(1.05, 0.35, ragged).mul(inside);
    // (lower down the water comes apart into falling clumps, with air between them)
    const n4 = texture(noiseTex, vec2(su.mul(0.55).add(0.17), tf.sub(t).mul(0.85).add(sd.mul(3.1)))).r, clumps = mix(float(1), smoothstep(0.28, 0.62, n4.add(n3.sub(0.5).mul(0.3))), smoothstep(0.06, 0.45, frac).mul(0.85));
    const aStrand = max(core.mul(smoothstep(float(0.42).sub(solid), float(0.72).sub(solid), dens)).mul(clumps), core.mul(smoothstep(500, 2600, dist)).mul(0.7)).mul(0.97);
    const aVeil = smoothstep(1, 0.4, ragged).mul(smoothstep(1, 0.35, side.abs().add(n4side.sub(0.5).mul(0.7)))).mul(inside).mul(smoothstep(float(0.36).sub(solid), 0.9, dens)).mul(0.6);
    // the foam: rings of it pushed outward over the water
    const nA = texture(noiseTex, W.xz.mul(0.011).sub(D.xz.mul(t.mul(0.017)))).r, nB = texture(noiseTex, W.xz.mul(0.0217).add(vec2(t.mul(0.005), 0.3))).g, nC = texture(noiseTex, vec2(W.x.mul(0.8).add(W.z.mul(0.6)), W.z.mul(0.8).sub(W.x.mul(0.6))).mul(0.0061).sub(D.xz.mul(t.mul(0.009)))).r;
    const aFoam = smoothstep(1, 0.25, side.add(nA.sub(0.5).mul(0.9)).add(nC.sub(0.5).mul(1.1))).mul(smoothstep(0.3, 0.8, nB.add(nC.sub(0.5).mul(0.8)).add(float(1).sub(side).mul(0.4)))).mul(smoothstep(1, 0.7, side)).mul(0.93);
    // the wet rock: dark, fading ragged into the dry
    const g1 = texture(noiseTex, W.xz.add(W.y.mul(0.4)).mul(0.019)).r, aRock = smoothstep(1, 0.25, side.abs().add(g1.sub(0.5).mul(1.4))).mul(smoothstep(1, 0.7, side.abs())).mul(smoothstep(0, 0.1, frac)).mul(0.66);
    const l = U.light.sample(reliefUv(U, W.xz)), sky = mix(skyShown, vec3(luminance(skyShown)), 0.6);
    const light = sky.mul(0.74).add(0.05).add(sunShown.mul(l.r.mul(0.5)));
    const tone = vec3(0.94, 0.965, 0.975).mul(light).mul(mix(float(0.74), float(1.12), smoothstep(0.34, 0.78, dens.add(mix(float(0), n3.sub(0.5).mul(0.3), strand))))).mul(mix(vec3(0.82, 0.91, 1.05), vec3(1), l.r.mul(0.8).add(0.2)));
    const water = paintedLight(tone.min(1.15)).mul(1.35);
    const alpha = aStrand.mul(strand).mul(lip).add(aVeil.mul(veil).mul(lip)).add(aFoam.mul(foamy)).add(aRock.mul(rock));
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
    m.positionNode = at;
    m.colorNode = mix(water, vec3(0.008, 0.012, 0.015), rock);
    m.opacityNode = clamp(alpha.mul(smoothstep(3, 22, dist)), 0, 1);
    m.hazeNode = tallHaze; m.forceSinglePass = true;
    // (a little nearer the eye than it is, so that the coarser ground seen from afar doesn't swallow it)
    m.setupPositionView = () => modelViewMatrix.mul(vec4(positionLocal, 1)).xyz.mul(mix(float(0.997), float(0.9985), rock));
    return asLight(m);
}
// ask(message, then): the island's worker. got(spots): when the shape is there
export function fallMesh(V, f, i, ask, got) {
    const g = new THREE.BufferGeometry(), m = new THREE.Mesh(g, V.fmat); m.position.set(V.isle.X, 0, V.isle.Z); m.renderOrder = 3; m.name = "fall " + f.id; m.visible = false; V.group.add(m);
    ask({ what: "water", key: V.isle.key, kind: "fall", i, sheets: V.T.sheets, mist: V.T.mist }, r => {
        g.setAttribute("position", new THREE.BufferAttribute(r.pos, 3)); g.setAttribute("aFall", new THREE.BufferAttribute(r.fall, 4)); g.setAttribute("aDir", new THREE.BufferAttribute(r.dir, 4)); g.setAttribute("aSeed", new THREE.BufferAttribute(r.seed, 1)); g.setIndex(new THREE.BufferAttribute(r.idx, 1)); g.computeBoundingSphere();
        m.userData.made = m.visible = true; if (got) got(r.spots);
    });
    return m;
}

const ramp = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// ---------- mist, spray and steam ----------
// Each card: aC (its middle, and its size), aK (phase, kind, strength, how wide against high). Kinds: 0 spray at a fall's
// foot; 1 the mist that lies over water and in hollows from before dawn until the sun is up; 2 steam; 3 cloud that hangs
// on the heights; 4 cloud that never leaves; 5 a bank before a way in, which lifts at first light
export const mistU = { dawn: uniform(0), steam: uniform(1), cap: uniform(0.6), door: uniform(1) };
// how thick the bank before a hidden way in lies at hour h: gone for a while after first light
export const doorAt = h => 1 - ramp(4.9, 5.7, h) * (1 - ramp(8.2, 9.4, h));
// (bank: the low island's own cloud instead, src/data/isleview.js: kind 6, which stands quite still and has a flat underside)
// (falls: the spray at the falls' feet and where they strike, in a mesh of its own, made when their shapes are)
function mistMesh(V, bank = null, falls = null) {
    const D = falls ? { falls, relief: [], mists: [], seed: V.isle.D.seed + 91 } : bank ? { falls: [], relief: [], mists: [{ x: 0, z: 0, kind: 6, ...bank }], seed: V.isle.D.seed + 71 } : V.isle.D, L = [], r = rng(D.seed + 5), k = bank ? Math.max(V.T.mist, 0.7) : V.T.mist, X = V.isle.X, Z = V.isle.Z;
    const add = (x, y, z, s, kind, str, wide, lit = 0) => L.push([x + X, y, z + Z, s, r() + lit, kind, str, wide]);
    for (const f of falls || []) for (const [x, y, z, size, strength, wide] of f.cards) add(x, y, z, size, 0, strength, wide);
    // cloud along a crown's crest: `ring` m out from it, but not between the bearings of its gap
    const crest = (D.relief.find(o => o.op === "crown") || {}).ring, crestAt = b => { let i = crest.length - 1; for (let j = 0; j < crest.length; j++) if (crest[j][0] <= b) i = j; const p = crest[i], q = crest[(i + 1) % crest.length], w = (q[0] - p[0] + 360) % 360 || 360; return p[1] + (q[1] - p[1]) * ((b - p[0] + 360) % 360) / w; };
    // sand blowing off a sand sea's sharp crests
    for (const o of D.relief) if (o.op === "erg") for (const q of ergRidges(o, D)) for (let t = 30; t < q.P.len; t += 42 / Math.max(k, 0.5)) {
        let i = 0; const a = q.P.a; while (i + 2 < q.P.n && a[i * 5 + 9] < t) i++;
        const f = Math.min(1, (t - a[i * 5 + 4]) / (a[i * 5 + 9] - a[i * 5 + 4] || 1)), x = a[i * 5] + (a[i * 5 + 5] - a[i * 5]) * f, z = a[i * 5 + 1] + (a[i * 5 + 6] - a[i * 5 + 1]) * f, H = a[i * 5 + 2] + (a[i * 5 + 7] - a[i * 5 + 2]) * f;
        if (H < 45) continue;
        const y = V.isle.C.ground(x, z); if (y > 35) { const s = (16 + r() * 24) * (0.6 + H / 220); add(x, y + s * 0.2, z, s, 7, 0.75 + 0.25 * r(), 3); }
    }
    for (const m of D.mists || []) if (m.ring !== undefined) for (let i = 0, n = Math.round(m.n * Math.max(k, 0.6)); i < n; i++) { const b = m.gap[1] + (i + r()) / n * (360 - m.gap[1] + m.gap[0]), a = b * Math.PI / 180, d = crestAt(b % 360) + m.ring + (r() - 0.5) * 520; add(Math.sin(a) * d, m.y + (r() - 0.5) * m.h, -Math.cos(a) * d, m.size * (0.75 + r() * 0.6), m.kind, m.strength, m.wide); }
    for (const m of D.mists || []) if (m.ring === undefined) for (let i = 0, n = Math.round(m.n * k); i < n; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * m.r, x = m.x + Math.cos(a) * d, z = m.z + Math.sin(a) * d; add(x, m.y + (r() - 0.3) * m.h, z, m.size * (0.7 + r() * 0.7), m.kind, m.strength, m.wide, m.glow ? 2 : 0); }
    const n = L.length, C = new Float32Array(n * 4), K = new Float32Array(n * 4);
    L.forEach((q, i) => { C.set(q.slice(0, 4), i * 4); K.set(q.slice(4, 8), i * 4); });
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2)); g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute("aC", new THREE.InstancedBufferAttribute(C, 4)); g.setAttribute("aK", new THREE.InstancedBufferAttribute(K, 4)); g.instanceCount = n;
    let m = MISTS.get(!!bank);
    if (!m) { MISTS.set(!!bank, m = mistMaterial(!!bank)); m.userData.shared = true; }
    const me = new THREE.Mesh(g, m); me.frustumCulled = false; me.renderOrder = 4; me.name = bank ? "bank" : "mist";
    me.userData.mist = { U: V.U, blow: blowOf(V), R: V.isle.D.R, base: bank ? bank.base : 0 };
    V.group.add(me);
    return me;
}
const MISTS = new Map();
const blowOf = V => { const a = (V.isle.D.wind ? V.isle.D.wind.from : 0) * Math.PI / 180; return new THREE.Vector2(-Math.sin(a), Math.cos(a)); };
// one for every island's mists, one for every bank: what differs is the drawn mesh's own (userData.mist)
function mistMaterial(bank) {
    const U = islandOfMesh("mist"), per = (first, get) => ofObject(first).onObjectUpdate(({ object }) => get(object.userData.mist)), own = { blow: per(new THREE.Vector2(0, 1), w => w.blow), R: per(1, w => w.R), base: per(0, w => w.base) };
    const aC = attribute("aC", "vec4"), aK = attribute("aK", "vec4"), t = U.time, ph = aK.x, kind = aK.y, corner = attribute("position", "vec3");
    const is = v => float(1).sub(clamp(kind.sub(v).abs(), 0, 1)), spray = is(0), dawn = is(1), steam = is(2), cap = is(3), still = is(6), sand = is(7);
    // (a plume runs out downwind from its crest, over and over)
    const flown = fract(t.mul(0.16).add(ph));
    // spray and steam rise and thin out, over and over; mist and cloud drift a little
    const life = fract(t.mul(mix(float(0.11), float(0.075), steam)).add(ph)), moving = max(spray, steam);
    const drift = vec3(t.mul(0.05).add(ph.mul(40)).sin().mul(aC.w.mul(0.16)), 0, t.mul(0.043).add(ph.mul(71)).cos().mul(aC.w.mul(0.16)));
    const mid = aC.xyz.add(drift.mul(moving.oneMinus()).mul(still.oneMinus()).mul(sand.oneMinus())).add(vec3(own.blow.x.mul(flown.mul(95)), flown.mul(9), own.blow.y.mul(flown.mul(95))).mul(sand)).add(vec3(life.mul(aC.w).mul(0.35), life.mul(aC.w).mul(mix(float(0.35), float(1.1), steam)), life.mul(aC.w).mul(-0.12)).mul(moving));
    const size = aC.w.mul(mix(float(1), life.mul(0.9).add(0.55), moving)).mul(mix(float(1), flown.mul(1.5).add(0.35), sand)), toCam = cameraPosition.sub(mid), dc = length(toCam), fwd = toCam.div(dc), right = normalize(vec3(fwd.z, 0, fwd.x.negate())), up = normalize(vec3(fwd.x.mul(fwd.y).negate(), float(1).sub(fwd.y.mul(fwd.y)).max(0.05), fwd.z.mul(fwd.y).negate()));
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
    m.positionNode = mid.add(right.mul(corner.x.mul(size).mul(aK.w))).add(up.mul(corner.y.mul(size)));
    // the ground under a cloud's middle: one height for the whole card, so a crag doesn't cut a cloud to shreds
    const vY = varying(U.relief.sample(reliefUv(U, aC.xz)).level(0).r);
    const vK = varying(aK), vFlown = varying(flown), vLife = varying(life), vD = varying(dc), vS = varying(aC.w), W = positionWorld, q = uv().sub(0.5), sp = vK.x.mul(6.283).add(t.mul(0.012));
    const u2 = vec2(q.x.mul(sp.cos()).sub(q.y.mul(sp.sin())), q.x.mul(sp.sin()).add(q.y.mul(sp.cos())));
    // torn at the edges: noise eats into a soft round
    const n1 = texture(noiseTex, u2.mul(0.3).add(vK.x.mul(7.3)).add(vec2(t.mul(0.0035), 0))).g, n2 = texture(noiseTex, u2.mul(0.85).add(vK.x.mul(3.1)).sub(vec2(0, t.mul(0.006)))).r;
    const round = smoothstep(0.5, 0.05, length(q)), torn = smoothstep(0.18, 0.95, round.mul(n1.mul(0.9).add(n2.mul(0.6)).add(0.12))).mul(round);
    // (a cloud's billows: as wide as they are high, whatever the card's shape)
    const cq = vec2(q.x.mul(vK.w), q.y).mul(0.62).add(vec2(vK.x.mul(5.1), vK.x.mul(8.7))), b1 = texture(noiseTex, cq.add(vec2(t.mul(0.0016), 0))).g, b2 = texture(noiseTex, cq.mul(2.7).sub(vec2(t.mul(0.003), 0.3))).r, puff = smoothstep(0.24, 0.8, round.mul(b1.mul(0.75).add(b2.mul(0.45)).add(0.3)));
    const kOf = v => float(1).sub(clamp(vK.y.sub(v).abs(), 0, 1)), mv = max(kOf(0), kOf(2));
    const cloud = max(max(kOf(4), kOf(5)), kOf(6));
    // (a plume is all in streaks along the wind, not a round puff)
    const gust = texture(noiseTex, vec2(q.x.mul(1.7).sub(t.mul(0.21)), q.y.mul(2.2)).add(vK.x.mul(4.7))).r, wisp = texture(noiseTex, vec2(q.x.mul(3.9).sub(t.mul(0.34)), q.y.mul(3.6)).add(vK.x.mul(9.1))).g, plume = smoothstep(0.5, 0.0, length(q.add(vec2(0, q.x.mul(q.x).mul(0.5))))).mul(smoothstep(0.3, 0.75, gust.mul(0.3).add(wisp.mul(0.2)).add(n1.mul(0.55)))).mul(1.3);
    const shape = mix(mix(torn, puff, cloud), plume, float(1).sub(clamp(vK.y.sub(7).abs(), 0, 1)));
    // (a low island's bank: only in clear weather, gone as one comes near or over it)
    const clear = float(1).sub(smoothstep(FAR.clear[0], FAR.clear[1], fogDensity)), off = length(cameraPosition.xz.sub(U.at)).sub(own.R), stand = clear.mul(smoothstep(BANK.near[0], BANK.near[1], off));
    const amount = kOf(0).add(kOf(1).mul(mistU.dawn)).add(kOf(2).mul(mistU.steam)).add(kOf(3).mul(mistU.cap)).add(kOf(4)).add(kOf(5).mul(mistU.door)).add(kOf(6).mul(stand)).add(kOf(7).mul(smoothstep(0, 0.2, vFlown)).mul(smoothstep(1, 0.45, vFlown)).mul(0.32).mul(smoothstep(0.35, 0.65, texture(noiseTex, vec2(t.mul(0.021).add(vK.x.mul(0.23)), vK.x)).r)));
    // soft where it meets the ground, and thin right in front of the eye
    // (the ground a little to each side and behind too: a card must be gone before it reaches a wall)
    const hAt = d => U.relief.sample(reliefUv(U, W.xz.add(d))).r, vR = varying(right.xz.mul(aC.w.mul(0.16))), vF = varying(fwd.xz.mul(aC.w.mul(-0.12)));
    const h = max(max(hAt(vR), hAt(vR.negate())), max(hAt(vF), hAt(vec2(0)))), soft = mix(float(1), mix(smoothstep(-2, vS.mul(mix(float(0.22), float(0.38), kOf(0))).add(4), W.y.sub(h)), smoothstep(-190, 150, W.y.sub(vY)), cloud), U.has);
    // (the clouds are above the mountains' shadows)
    const l = mix(U.light.sample(reliefUv(U, W.xz)), vec4(1), cloud), seen = W.sub(cameraPosition).normalize(), into = max(dot(seen, U.sun), 0);
    let c = skyShown.mul(l.g.mul(0.35).add(0.6)).add(sunShown.mul(l.r.mul(mix(float(0.3), float(0.12), kOf(1))).add(0.06).add(pow(into, 6).mul(0.4))));
    // a bow in the falls' spray, where the sun is behind you
    const bow = dot(seen, U.sun.negate()), band = v => { const d = bow.sub(v).div(0.0085); return d.mul(d).negate().exp(); };
    c = c.add(vec3(band(0.741), band(0.752), band(0.764)).mul(kOf(0)).mul(l.r).mul(0.5).mul(dayK));
    c = c.mul(mix(float(1), mix(float(0.7), float(0.93), smoothstep(0.3, 0.72, b1.mul(0.6).add(uv().y.mul(0.5)))), cloud));
    // (cloud and mist are white water: the sky's blue and the sun's yellow over one another would dye them turquoise)
    c = mix(c, vec3(luminance(c)), max(kOf(3).add(kOf(1)), cloud).mul(0.86));
    // (spray is broken water: white in the sun, grey-blue only in the shade)
    c = mix(c, vec3(0.93, 0.955, 0.975).mul(mix(skyShown, vec3(luminance(skyShown)), 0.7).mul(0.78).add(0.07).add(sunShown.mul(l.r.mul(0.55).add(pow(into, 6).mul(0.3))))), kOf(0).mul(0.85));
    c = mix(c, vec3(0.93, 0.84, 0.72).mul(skyShown.mul(0.45).add(sunShown.mul(l.r.mul(0.5).add(0.15).add(pow(into, 5).mul(0.25))))), kOf(7));
    // (the bank's underside is in its own shade, and warm from the white ground below)
    if (bank) { const t = lin(BANK.tint), under = smoothstep(own.base.add(260), own.base, W.y); c = c.mul(mix(vec3(1), vec3(t.r, t.g, t.b).mul(BANK.shade), under)); }
    // (over running lava the steam is lit orange from below once the day is going; aK.x has 2 added to it for those)
    c = c.add(vec3(0.9, 0.22, 0.03).mul(smoothstep(1.5, 2, vK.x)).mul(float(1).sub(smoothstep(0.1, 0.45, skyUniforms.uSun.y))).mul(smoothstep(1.4, 0.2, uv().y.add(vLife.mul(0.6)))).mul(0.8));
    asLight(m).colorNode = paintedLight(c.min(max(kOf(3).add(kOf(1)), cloud).mul(-0.24).add(1.12)));
    m.opacityNode = shape.mul(vK.z).mul(amount).mul(bank ? smoothstep(own.base.sub(30), own.base.add(50), W.y) : soft).mul(smoothstep(vS.mul(mix(float(0.25), float(0.9), kOf(1))).add(6), vS.mul(mix(float(1.1), float(2.6), kOf(1))).add(30), vD)).mul(mix(float(1), smoothstep(0, 0.2, vLife).mul(smoothstep(1, 0.45, vLife)), mv)).clamp(0, 0.85);
    m.hazeNode = skyHaze;
    // (the clouds a little nearer the eye than they are, so a wall inside one is veiled by it and not cut through it)
    m.setupPositionView = () => modelViewMatrix.mul(vec4(positionLocal, 1)).xyz.mul(mix(float(1), float(0.96), smoothstep(3.4, 3.6, kind)));
    return m;
}

// ask: a piece from the island's workers (world/epicland.js): the shapes of a big island's waters take 60 ms, a jerk in flight
export function makeWaters(V, ask) {
    const later = (kind, q, i) => { const m = waterMesh(V, null); m.name = kind + " " + (q.id || i); ask({ what: "water", key: V.isle.key, kind, i }, r => fill(m, r)); return m; };
    V.wmat = sharedWater(V); V.fmat = fallMaterial(V);
    const C = V.isle.C, spots = [], W = { meshes: [...C.lakes.map((l, i) => later("lake", l, i)), ...C.rivers.map((r, i) => later("river", r, i))], falls: [], spray: null, mist: mistMesh(V), bank: (VIEW[V.isle.key] || {}).bank ? mistMesh(V, VIEW[V.isle.key].bank) : null };
    W.falls = V.isle.D.falls.map((f, i) => fallMesh(V, f, i, ask, sp => { spots.push(sp); if (spots.length === V.isle.D.falls.length) W.spray = mistMesh(V, null, spots); }));
    V.mirror = (VIEW[V.isle.key] || {}).mirror ? makeMirror(V, VIEW[V.isle.key].mirror) : null;
    // (on an island on fire some of the lakes and rivers are lava)
    if (V.isle.D.fire) { W.fire = makeFire(V, { sun: sunShown, sky: skyShown }); [...C.lakes, ...C.rivers].forEach((q, i) => { if (q.lava) { W.meshes[i].material = W.fire.lava; W.meshes[i].renderOrder = 0; } }); }
    return W;
}
export function dropWaters(V) { dropMirror(V); for (const m of [...(V.wmat.userData.shared ? [] : [V.wmat]), V.fmat, ...[V.waters.mist, V.waters.spray, V.waters.bank].filter(q => q && !q.material.userData.shared).map(q => q.material)]) m.dispose(); if (V.waters.fire) dropFire(V.waters.fire); hush(); }

// ---------- the sound of it ----------
// a roar for the falls (low noise) and a rush for the rivers (higher), as loud as the nearest is near
const VOICE = { on: null };
function voice() {
    if (VOICE.on || !ac) return VOICE.on;
    const n = ac.sampleRate * 8, m = n - 4000, b = ac.createBuffer(1, m, ac.sampleRate), w = new Float32Array(n), d = b.getChannelData(0); let low = 0;
    for (let i = 0; i < n; i++) { const r = Math.random() * 2 - 1; low = low * 0.96 + r * 0.04; w[i] = low * 3.4 + r * 0.12; }
    // (its end run into its start, evenly loud all the way)
    d.set(w.subarray(0, m)); for (let i = 0; i < 4000; i++) { const k = i / 4000; d[i] = w[i] * Math.sqrt(k) + w[m + i] * Math.sqrt(1 - k); }
    const mk = (freq, type, rate) => { const f = ac.createBiquadFilter(), g = ac.createGain(), p = ac.createStereoPanner ? ac.createStereoPanner() : null; f.type = type; f.frequency.value = freq; g.gain.value = 0; noiseBed(b, rate).connect(f).connect(g); if (p) g.connect(p).connect(ac.destination); else g.connect(ac.destination); return { f, g, p }; };
    return VOICE.on = { roar: mk(520, "lowpass", 0.8), rush: mk(1500, "bandpass", 1.2) };
}
export function freshWaterVoice() { VOICE.on = null; soundT = 0; }
function hush() { if (VOICE.on) for (const v of Object.values(VOICE.on)) v.g.gain.setTargetAtTime(0, ac.currentTime, 0.2); }
export const waterSound = { roar: 0, rush: 0 };
let soundT = 0;
// how thick the morning's mist lies at hour h: from before dawn, thickest at sunrise, gone by mid-morning; a little at dusk
export const dawnAt = h => Math.max(ramp(3.5, 5.6, h) * (1 - ramp(7.6, 9.8, h)), 0.45 * ramp(18.2, 20, h) * (1 - ramp(22, 24, h)));
export function watersFrame(V, cam, t, dt) {
    const near = V.near < 9000;
    V.waters.mist.visible = V.near < (V.isle.D.clue ? 24000 : 9000);
    if (V.waters.spray) V.waters.spray.visible = V.waters.mist.visible;
    V.waters.falls.forEach(m => { m.visible = !!m.userData.made; });
    // (nothing of the bank is seen from near, nor in thick weather: its big cards are then not drawn at all)
    if (V.waters.bank) V.waters.bank.visible = !CF.vol && V.near > BANK.near[0] - 500 && fogDensity.value < FAR.clear[1];
    // the light as shown: the sun's and the sky's colours by the sun's height
    const s = V.U.sun.value.y, day = Math.min(1, Math.max(0, (s + 0.02) / 0.16)), night = V.U.night.value;
    dayK.value = night > 0.5 ? 0.06 : day;
    // (the eye opens to the evening's shade as world/daytime.js has it do: the mountains in the water with it)
    openK.value = night > 0.5 ? 1 : 1 + 2.4 * Math.min(1, Math.max(0, (0.34 - s) / 0.26));
    const D = SKYLIGHT.sunDisp, Y = SKYLIGHT.skyDisp, k = night > 0.5 ? 0.1 : 1;
    sunShown.value.setRGB(Math.min(1.1, D.r) * day * k, Math.min(1.1, D.g) * day * k, Math.min(1.1, D.b) * day * k);
    skyShown.value.setRGB(Y.r, Y.g, Y.b).multiplyScalar(night > 0.5 ? 0.12 : 0.6 + 0.4 * day);
    V.waters.meshes.forEach(m => { m.visible = near && !!m.userData.made; });
    if (V.mirror) mirrorFrame(V, cam);
    mistU.dawn.value = dawnAt(clock); mistU.door.value = doorAt(clock);
    soundT -= dt;
    if (soundT > 0) return;
    soundT = 0.1;
    let roar = 0, rush = 0, pan = 0;
    const x = cam.x - V.isle.X, z = cam.z - V.isle.Z;
    if (V.near < 1500) {
        for (const f of V.isle.D.falls) { const H = f.lip[1] - f.foot[1], y = Math.min(f.lip[1], Math.max(f.foot[1], cam.y)), d = Math.hypot(x - f.foot[0], cam.y - y, z - f.foot[2]), v = Math.min(1, f.width / 40) * Math.min(1, 130 / (d + 40)) * Math.max(0, 1 - d / 2600); if (v > roar) { roar = v; const r = V.camRight; pan = r ? Math.max(-0.7, Math.min(0.7, ((f.foot[0] - x) * r.x + (f.foot[2] - z) * r.z) / (d + 30))) : 0; } }
        for (const r of V.isle.C.rivers) { const B = r.P.box; if (x < B[0] - 300 || x > B[2] + 300 || z < B[1] - 300 || z > B[3] + 300) continue; const q = V.isle.C.riverAt(r, x, z), d = Math.hypot(Math.max(0, q.d - q.w), cam.y - q.level); rush = Math.max(rush, Math.max(0, 1 - d / 260) ** 2 * 0.5); }
    }
    waterSound.roar = roar; waterSound.rush = rush;
    const on = state === "fly" || state === "replay" || state === "paused" || state === "crashed", v = (roar > 0.004 || rush > 0.004 || VOICE.on) && voice();
    if (v) { const g = on ? 1 : 0; v.roar.g.gain.setTargetAtTime(0.5 * roar * g, ac.currentTime, 0.15); v.roar.f.frequency.setTargetAtTime(260 + 1500 * roar, ac.currentTime, 0.2); if (v.roar.p) v.roar.p.pan.setTargetAtTime(pan, ac.currentTime, 0.2); v.rush.g.gain.setTargetAtTime(0.16 * rush * g, ac.currentTime, 0.2); }
}
