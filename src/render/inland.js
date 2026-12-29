import * as THREE from "three";
import { attribute, cameraPosition, clamp, dot, float, fract, length, max, min, mix, modelViewMatrix, normalize, positionLocal, positionWorld, pow, reflect, select, smoothstep, sqrt, texture, uv, varying, vec2, vec3, vec4, luminance } from "three/tsl";
import { uniform } from "./uniforms.js";
import { canvas, canvasTex } from "./graphics.js";
import { asLight, skyColor, skyUniforms } from "./sky.js";
import { draw } from "./tier.js";
import { paintedLight } from "./tone.js";
import { noiseTex } from "./sea.js";
import { hullWater } from "./waterline.js";
import { rng } from "../util.js";
import { SKYLIGHT } from "./sky.js";
import { ac, noiseBed } from "../audio.js";
import { state } from "../game.js";
import { clock } from "../world/daytime.js";
import { reliefH, reliefUv, tallHaze } from "../world/epicland.js";
import { dropFire, makeFire } from "./fire.js";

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

// aWater: x depth (m, negative on the bank), y how broken (0 glass, 1 white), z heat (a hot pool's colour), w speed (m/s);
// aFlow: along and across the flow (m), for a river; a lake's are its place in the world, with speed 0
// (dark: under a roof, how much light there is at a point, world/caveview.js)
export function waterMaterial(V, dark = null) {
    const U = V.U, a = attribute("aWater", "vec4"), f = attribute("aFlow", "vec2"), W = positionWorld, t = U.time;
    const depth = a.x, broken = a.y, hot = a.z.max(0), tar = a.z.negate().max(0), speed = a.w, toCam = cameraPosition.sub(W), dist = length(toCam), Vw = toCam.div(dist);
    const rip = (p, k) => texture(ripples, p).xy.mul(2).sub(1).mul(k);
    // still water: two slow ripple layers, catspaws of wind between glassy patches; running water: ripples carried along
    const paws = smoothstep(0.42, 0.7, texture(noiseTex, f.div(610).add(t.mul(0.004))).r), run = smoothstep(0.02, 0.5, speed);
    const still = rip(f.div(19).add(vec2(t.mul(0.011), t.mul(-0.007))), 0.05).add(rip(f.div(61).add(vec2(t.mul(-0.004), t.mul(0.006))), 0.045)).mul(paws.mul(1.3).add(0.12));
    // two phases of the same ripples, each fading out before it is stretched, so the flow never tears
    const ph = fract(t.mul(0.6)), ph2 = fract(t.mul(0.6).add(0.5)), fl = p => vec2(f.x.div(9), f.y.sub(speed.mul(p.div(0.6)).mul(1)).div(14));
    const flow = mix(rip(fl(ph), 1), rip(fl(ph2).add(0.37), 1), ph.sub(0.5).abs().mul(2)).mul(broken.mul(0.5).add(0.2));
    const g = mix(still, flow, run).mul(smoothstep(2600, 200, dist).mul(0.85).add(0.15));
    const N = normalize(vec3(g.x, 1, g.y));
    const R0 = reflect(Vw.negate(), N), R = normalize(vec3(R0.x, R0.y.abs().max(0.015), R0.z));
    const fres = pow(max(dot(N, Vw), 0).oneMinus(), 5).mul(0.95).add(0.05);
    // what the reflected ray meets: the mountains on the relief map, else the sky
    let mirror = skyColor(R);
    if (V.T.mirror) {
        const n = V.T.mirror; let hitT = float(-1), prev = float(0), gap = float(-26), tt = 26;
        for (let i = 0; i < n; i++) {
            const d = float(tt), p = W.add(R.mul(d)), g1 = U.relief.sample(reliefUv(U, p.xz)).r.sub(p.y).toVar(), in_ = g1.greaterThan(0).and(hitT.lessThan(0));
            // (where between the two steps it went in, by how far under and over the ground they were: else the far shore comes in slices)
            hitT = select(in_, mix(prev, d, gap.negate().div(g1.sub(gap).max(0.01)).clamp(0, 1)), hitT).toVar(); prev = d; gap = g1.min(-0.01); tt *= n > 10 ? 1.32 : 1.95;
        }
        const p = W.add(R.mul(hitT.max(0))), s = U.relief.sample(reliefUv(U, p.xz)), l = U.light.sample(reliefUv(U, p.xz));
        const nn = vec3(s.g, sqrt(max(float(1).sub(s.g.mul(s.g)).sub(s.b.mul(s.b)), 0.01)), s.b), ndl = max(dot(nn, U.sun), 0).mul(l.r);
        // (as the ground itself is drawn: on the desktop tiers its faces are bare and dark, world/epicground.js)
        const bare = V.land && draw().air, alb = mix(bare ? mix(vec3(0.27, 0.27, 0.27), vec3(0.23, 0.3, 0.15), smoothstep(0.55, 0.85, nn.y)) : mix(vec3(0.44, 0.42, 0.39), vec3(0.3, 0.42, 0.19), smoothstep(0.5, 0.72, nn.y)), bare ? vec3(0.15, 0.23, 0.1) : vec3(0.19, 0.31, 0.12), s.a);
        const lit = alb.mul(sunShown.mul(ndl.mul(0.95)).add(skyShown.mul(openK).mul(l.g.mul(0.42).add(0.14))));
        const hz = smoothstep(0, 9000, hitT);
        mirror = mix(mirror, paintedLight(mix(lit, skyShown.mul(0.9), hz.mul(0.6))), hitT.greaterThan(0).select(U.has, float(0)));
    }
    const l0 = U.light.sample(reliefUv(U, W.xz)), amb = skyShown.mul(l0.g.mul(0.5).add(0.35)), sunHere = sunShown.mul(l0.r);
    // the water's own colour: green over the shallows, near black in the deep; a hot pool milky and turquoise
    const body = mix(mix(mix(vec3(0.27, 0.5, 0.38), vec3(0.2, 0.3, 0.2), run), mix(vec3(0.035, 0.19, 0.175), vec3(0.03, 0.12, 0.1), run), smoothstep(0.3, 16, depth)), mix(vec3(0.5, 0.88, 0.82), vec3(0.1, 0.62, 0.7), smoothstep(0.2, 1.8, depth)), hot);
    const own = mix(body, vec3(0.018, 0.015, 0.012), tar).mul(hot.mul(0.45).add(1)).mul(texture(noiseTex, vec2(f.x.div(53), f.y.sub(t.mul(speed)).div(171))).g.mul(run).mul(0.7).add(run.mul(-0.35)).add(1)).mul(amb.mul(0.95).add(sunHere.mul(0.75)));
    let c = mix(paintedLight(own), mirror, fres);
    // the sun's glitter
    const nh = max(dot(N, normalize(Vw.add(skyUniforms.uSun))), 0);
    c = c.add(sunHere.mul(pow(nh, 700).mul(11).add(pow(nh, 90).mul(0.2))).mul(dayK));
    // white water: streaks running with the flow, foam along the banks and round the fall's foot
    const fy = f.y.sub(t.mul(speed)), s1 = texture(noiseTex, vec2(f.x.mul(0.93).add(fy.mul(0.11)).div(31), fy.sub(f.x.mul(0.2)).div(127))).r, s2 = texture(noiseTex, vec2(f.x.sub(fy.mul(0.07)).div(11.7), f.y.sub(t.mul(speed).mul(1.2)).add(f.x.mul(0.3)).div(41))).g;
    // (torn into lace, or it is paint)
    const lace = texture(noiseTex, vec2(f.x.add(fy.mul(0.23)).div(5.3), fy.sub(f.x.mul(0.31)).div(11.9))).r.mul(0.55).add(texture(noiseTex, vec2(f.x.sub(fy.mul(0.4)).div(1.9), fy.add(f.x.mul(0.4)).div(3.3)).add(0.3)).g.mul(0.45));
    const white0 = smoothstep(broken.oneMinus().mul(0.62).add(0.16), broken.oneMinus().mul(0.62).add(0.46), s1.mul(0.55).add(s2.mul(0.6))), white = white0.mul(smoothstep(0.62, 0.3, lace.sub(white0.mul(0.32)).sub(broken.mul(0.12))));
    const edge = smoothstep(0.55, 0.05, depth).mul(smoothstep(0.35, 0.6, s2.add(0.12))).mul(smoothstep(0.6, 0.38, lace)).mul(smoothstep(0.05, 0.3, broken).mul(0.7).add(0.1)).mul(max(hot, tar).oneMinus());
    const foam = clamp(white.mul(smoothstep(0.02, 0.12, broken)).add(edge), 0, 0.96);
    // (white water in the sun is as bright as snow: over what the curve can show, so it keeps its shape)
    const white1 = paintedLight(vec3(0.93, 0.96, 0.96).mul(amb.mul(0.8).add(sunHere.mul(0.6)))).mul(1.35);
    c = mix(c, white1, foam);
    // round a floating hull, as on the sea
    const hull = hullWater(noiseTex, dist), wl = max(hull.x, hull.y);
    c = mix(mix(c, paintedLight(vec3(0.02, 0.05, 0.07)), hull.y), white1, hull.x);
    const see = mix(smoothstep(0, 0.5, depth).mul(mix(float(0.4), float(0.97), smoothstep(0.3, 5, depth))), smoothstep(0, 0.3, depth).mul(0.93), max(hot, tar));
    const m = asLight(new THREE.MeshBasicNodeMaterial({ colorNode: (dark ? c.mul(dark(W)) : c).min(mix(float(24), float(0.6), hot)), opacityNode: clamp(max(max(see, wl), max(foam, fres.mul(smoothstep(0, 0.4, depth)))), 0, 1), transparent: true, depthWrite: false, toneMapped: false }));
    m.hazeNode = tallHaze;
    // seen from far off the ground's mesh is coarser than the water's edge: a little nearer the eye, so it isn't lost in it
    m.setupPositionView = () => modelViewMatrix.mul(vec4(attribute("position", "vec3"), 1)).xyz.mul(0.9965);
    return m;
}
function waterMesh(V, pos, wat, flow, idx) {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("aWater", new THREE.Float32BufferAttribute(wat, 4)); g.setAttribute("aFlow", new THREE.Float32BufferAttribute(flow, 2)); g.setIndex(idx); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, V.wmat); m.position.set(V.isle.X, 0, V.isle.Z); m.renderOrder = 1; V.group.add(m);
    return m;
}
const gauss = (x, w) => Math.exp(-x * x / (w * w));
function lakeMesh(V, l) {
    const C = V.isle.C, A = l.hot ? 28 : 112, R = l.hot ? 8 : 26, pos = [], wat = [], flow = [], idx = [], X = V.isle.X, Z = V.isle.Z;
    const falls = V.isle.D.falls;
    for (let r = 0; r <= R; r++) for (let a = 0; a < A; a++) {
        const b = a / A * 720, T = l.T[Math.round(b)] * 1.012, k = r / R, q = 1 - (1 - k) ** 1.7, th = b / 720 * Math.PI * 2, x = l.x + Math.sin(th) * T * q, z = l.z - Math.cos(th) * T * q;
        let br = 0; for (const f of falls) if (Math.abs(f.foot[1] - l.level) < 6) br = Math.max(br, gauss(Math.hypot(x - f.foot[0], z - f.foot[2]), f.width));
        pos.push(x, l.level, z); wat.push(r === R ? -0.05 : l.level - C.ground(x, z), br, l.tar ? -1 : l.hot ? 1 : 0, 0); flow.push(x + X, z + Z);
    }
    for (let r = 0; r < R; r++) for (let a = 0; a < A; a++) { const n = (a + 1) % A, p = r * A + a, q = r * A + n, s = p + A, t = q + A; idx.push(p, q, s, q, t, s); }
    const m = waterMesh(V, pos, wat, flow, idx); m.name = "lake " + l.id; return m;
}
export function riverMesh(V, r) {
    const C = V.isle.C, P = r.P.a, n = r.P.n, pos = [], wat = [], flow = [], idx = [], across = 10, D = V.isle.D, steps = [];
    for (let i = 0; i + 1 < n; i++) { const o = i * 5, L = P[o + 9] - P[o + 4], k = Math.max(1, Math.ceil(L / 14)); for (let j = 0; j < k; j++) steps.push([i, j / k]); }
    steps.push([n - 2, 1]);
    const at = (i, t, c) => P[i * 5 + c] + (P[i * 5 + 5 + c] - P[i * 5 + c]) * t;
    // the river goes on over the rock lip to where the water leaves it
    const lip = D.falls.find(f => Math.hypot(P[(n - 1) * 5] - f.lip[0], P[(n - 1) * 5 + 1] - f.lip[2]) < 120), rows = [];
    for (const [i, t] of steps) rows.push([at(i, t, 0), at(i, t, 1), at(i, t, 2), at(i, t, 3), at(i, t, 4)]);
    if (lip) { const e = rows[rows.length - 1], L = Math.hypot(lip.lip[0] - e[0], lip.lip[2] - e[1]); for (let k = 1; k <= 6; k++) { const t = k / 6; rows.push([e[0] + (lip.lip[0] - e[0]) * t, e[1] + (lip.lip[2] - e[1]) * t, e[2] + (lip.lip[1] - e[2]) * t, e[3] + (lip.width / 2 - e[3]) * t, e[4] + L * t, true]); } }
    rows.forEach((q, k) => {
        const a = rows[Math.max(0, k - 1)], b = rows[Math.min(rows.length - 1, k + 1)], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1, nx = -dz / l, nz = dx / l, fall = (a[2] - b[2]) / l;
        const speed = Math.min(9, 1.1 + Math.sqrt(Math.max(0, fall)) * 26) * (q[2] < 1.5 ? 0.5 : 1);
        let near = 0; for (const f of D.falls) { near = Math.max(near, gauss(Math.hypot(q[0] - f.foot[0], q[1] - f.foot[2]), f.width * 1.6) * (q[2] < f.lip[1] - 20 ? 1 : 0)); if (lip === f) near = Math.max(near, 0.65 * gauss(Math.hypot(q[0] - f.lip[0], q[1] - f.lip[2]), 90)); }
        for (let i = 0; i <= across; i++) {
            const s = (i / across * 2 - 1), w = q[3] * 1.05, x = q[0] + nx * s * w, z = q[1] + nz * s * w;
            pos.push(x, q[2] + 0.02, z); wat.push(q[5] ? 1.4 * (1 - s ** 6) : (q[2] - C.ground(x, z)) * Math.min(1, Math.max(0, (q[2] - 0.25) / 0.9)), Math.min(1, near + Math.max(0, fall - 0.004) * 11), 0, speed); flow.push(s * w, q[4]);
        }
    });
    for (let k = 0; k + 1 < rows.length; k++) for (let i = 0; i < across; i++) { const p = k * (across + 1) + i, q = p + 1, s = p + across + 1, t = s + 1; idx.push(p, q, s, q, t, s); }
    // drawn whichever way the winding falls
    const m = waterMesh(V, pos, wat, flow, idx); m.name = "river " + r.id; return m;
}

// ---------- the falls ----------
export function fallMaterial(V) {
    const U = V.U, a = attribute("aFall", "vec4"), W = positionWorld, t = U.time, side = a.x, tf = a.y, sheet = a.z, w = a.w;
    // streaks move evenly in the time water has been falling, so they stretch and speed up on the way down
    const su = side.mul(w).div(33).add(sheet.mul(0.31)), sv = tf.mul(0.4).sub(t.mul(0.4)), s = vec2(su.add(sv.mul(0.23)), sv.add(su.mul(0.37)).add(texture(noiseTex, vec2(su.mul(0.7), 0.13)).g.mul(0.5)));
    const n1 = texture(noiseTex, s).r, n2 = texture(noiseTex, s.mul(vec2(1.9, 2.3)).add(0.4)).g, n3 = texture(noiseTex, s.mul(vec2(0.6, 0.5)).add(0.7)).g;
    const body = n1.mul(0.55).add(n2.mul(0.3)).add(n3.mul(0.35));
    const torn = smoothstep(0, 7, tf), rim = smoothstep(1, float(0.72).sub(torn.mul(0.25)), side.abs().add(n3.sub(0.5).mul(torn.mul(0.5).add(0.12))));
    const al = smoothstep(float(0.2).add(torn.mul(0.2)).add(sheet.mul(0.08)), float(0.62).add(torn.mul(0.1)), body).mul(rim).mul(float(0.97).sub(sheet.mul(0.2)));
    const l = U.light.sample(reliefUv(U, W.xz)), c = mix(vec3(0.62, 0.74, 0.76), vec3(0.97, 0.985, 0.99), smoothstep(0.35, 0.8, body.add(torn.mul(0.2)))).mul(skyShown.mul(0.72).add(0.06).add(sunShown.mul(l.r.mul(0.42))));
    const m = new THREE.MeshBasicNodeMaterial({ colorNode: paintedLight(c.min(1.2)).mul(1.35), opacityNode: clamp(al.mul(smoothstep(3, 22, length(cameraPosition.sub(W)))), 0, 1), transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
    m.hazeNode = tallHaze; m.forceSinglePass = true;
    return asLight(m);
}
export function fallMesh(V, f) {
    const pos = [], a = [], idx = [], H = f.lip[1] - f.foot[1], T = Math.sqrt(2 * H / 9.81), dx = f.foot[0] - f.lip[0], dz = f.foot[2] - f.lip[2], L = Math.hypot(dx, dz) || 1, ox = dx / L, oz = dz / L, sx = -oz, sz = ox, rows = 30, cols = 14;
    let v = 0;
    for (let k = 0; k < V.T.sheets; k++) {
        for (let r = 0; r <= rows; r++) for (let c = 0; c <= cols; c++) {
            const t = r / rows * T * 1.01, y = 0.5 * 9.81 * t * t, tf = (Math.sqrt(170 + 2 * 9.81 * y) - 13) / 9.81, s = c / cols * 2 - 1, spread = 1 + 0.16 * (t / T), out = L * (0.55 + 0.45 * t / T) * (t / T) + k * 2.6 * (0.3 + t / T) + 3 * (1 - s * s) * Math.min(1, t);
            // over the edge first level, then down
            pos.push(f.lip[0] + ox * out + sx * s * f.width / 2 * spread, f.lip[1] + 0.3 - 0.5 * 9.81 * t * t, f.lip[2] + oz * out + sz * s * f.width / 2 * spread); a.push(s, tf, k, f.width);
        }
        for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const p = v + r * (cols + 1) + c; idx.push(p, p + 1, p + cols + 1, p + 1, p + cols + 2, p + cols + 1); }
        v += (rows + 1) * (cols + 1);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("aFall", new THREE.Float32BufferAttribute(a, 4)); g.setIndex(idx); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, V.fmat); m.position.set(V.isle.X, 0, V.isle.Z); m.renderOrder = 3; m.name = "fall " + f.id; V.group.add(m);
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
function mistMesh(V) {
    const D = V.isle.D, L = [], r = rng(D.seed + 5), k = V.T.mist, X = V.isle.X, Z = V.isle.Z;
    const add = (x, y, z, s, kind, str, wide) => L.push([x + X, y, z + Z, s, r(), kind, str, wide]);
    for (const f of D.falls) {
        const H = f.lip[1] - f.foot[1], n = Math.round((f.width > 30 ? 34 : 14) * k);
        for (let i = 0; i < n; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * f.width * 1.1, up = r() ** 1.6 * H * 0.42; add(f.foot[0] + Math.cos(a) * d, f.foot[1] + 6 + up, f.foot[2] + Math.sin(a) * d, f.width * (0.9 + r() * 0.9) + up * 0.4, 0, 0.42 * (1 - up / H), 1.15); }
    }
    // cloud along a crown's crest: `ring` m out from it, but not between the bearings of its gap
    const crest = (D.relief.find(o => o.op === "crown") || {}).ring, crestAt = b => { let i = crest.length - 1; for (let j = 0; j < crest.length; j++) if (crest[j][0] <= b) i = j; const p = crest[i], q = crest[(i + 1) % crest.length], w = (q[0] - p[0] + 360) % 360 || 360; return p[1] + (q[1] - p[1]) * ((b - p[0] + 360) % 360) / w; };
    for (const m of D.mists || []) if (m.ring !== undefined) for (let i = 0, n = Math.round(m.n * Math.max(k, 0.6)); i < n; i++) { const b = m.gap[1] + (i + r()) / n * (360 - m.gap[1] + m.gap[0]), a = b * Math.PI / 180, d = crestAt(b % 360) + m.ring + (r() - 0.5) * 520; add(Math.sin(a) * d, m.y + (r() - 0.5) * m.h, -Math.cos(a) * d, m.size * (0.75 + r() * 0.6), m.kind, m.strength, m.wide); }
    for (const m of D.mists || []) if (m.ring === undefined) for (let i = 0, n = Math.round(m.n * k); i < n; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * m.r, x = m.x + Math.cos(a) * d, z = m.z + Math.sin(a) * d; add(x, m.y + (r() - 0.3) * m.h, z, m.size * (0.7 + r() * 0.7), m.kind, m.strength, m.wide); }
    const n = L.length, C = new Float32Array(n * 4), K = new Float32Array(n * 4);
    L.forEach((q, i) => { C.set(q.slice(0, 4), i * 4); K.set(q.slice(4, 8), i * 4); });
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2)); g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute("aC", new THREE.InstancedBufferAttribute(C, 4)); g.setAttribute("aK", new THREE.InstancedBufferAttribute(K, 4)); g.instanceCount = n;
    const U = V.U, aC = attribute("aC", "vec4"), aK = attribute("aK", "vec4"), t = U.time, ph = aK.x, kind = aK.y, corner = attribute("position", "vec3");
    const is = v => float(1).sub(clamp(kind.sub(v).abs(), 0, 1)), spray = is(0), dawn = is(1), steam = is(2), cap = is(3);
    // spray and steam rise and thin out, over and over; mist and cloud drift a little
    const life = fract(t.mul(mix(float(0.11), float(0.075), steam)).add(ph)), moving = max(spray, steam);
    const drift = vec3(t.mul(0.05).add(ph.mul(40)).sin().mul(aC.w.mul(0.16)), 0, t.mul(0.043).add(ph.mul(71)).cos().mul(aC.w.mul(0.16)));
    const mid = aC.xyz.add(drift.mul(moving.oneMinus())).add(vec3(life.mul(aC.w).mul(0.35), life.mul(aC.w).mul(mix(float(0.35), float(1.1), steam)), life.mul(aC.w).mul(-0.12)).mul(moving));
    const size = aC.w.mul(mix(float(1), life.mul(0.9).add(0.55), moving)), toCam = cameraPosition.sub(mid), dc = length(toCam), fwd = toCam.div(dc), right = normalize(vec3(fwd.z, 0, fwd.x.negate())), up = normalize(vec3(fwd.x.mul(fwd.y).negate(), float(1).sub(fwd.y.mul(fwd.y)).max(0.05), fwd.z.mul(fwd.y).negate()));
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
    m.positionNode = mid.add(right.mul(corner.x.mul(size).mul(aK.w))).add(up.mul(corner.y.mul(size)));
    // the ground under a cloud's middle: one height for the whole card, so a crag doesn't cut a cloud to shreds
    const vY = varying(U.relief.sample(reliefUv(U, aC.xz)).level(0).r);
    const vK = varying(aK), vLife = varying(life), vD = varying(dc), vS = varying(aC.w), W = positionWorld, q = uv().sub(0.5), sp = vK.x.mul(6.283).add(t.mul(0.012));
    const u2 = vec2(q.x.mul(sp.cos()).sub(q.y.mul(sp.sin())), q.x.mul(sp.sin()).add(q.y.mul(sp.cos())));
    // torn at the edges: noise eats into a soft round
    const n1 = texture(noiseTex, u2.mul(0.3).add(vK.x.mul(7.3)).add(vec2(t.mul(0.0035), 0))).g, n2 = texture(noiseTex, u2.mul(0.85).add(vK.x.mul(3.1)).sub(vec2(0, t.mul(0.006)))).r;
    const round = smoothstep(0.5, 0.05, length(q)), torn = smoothstep(0.18, 0.95, round.mul(n1.mul(0.9).add(n2.mul(0.6)).add(0.12))).mul(round);
    // (a cloud's billows: as wide as they are high, whatever the card's shape)
    const cq = vec2(q.x.mul(vK.w), q.y).mul(0.62).add(vec2(vK.x.mul(5.1), vK.x.mul(8.7))), b1 = texture(noiseTex, cq.add(vec2(t.mul(0.0016), 0))).g, b2 = texture(noiseTex, cq.mul(2.7).sub(vec2(t.mul(0.003), 0.3))).r, puff = smoothstep(0.24, 0.8, round.mul(b1.mul(0.75).add(b2.mul(0.45)).add(0.3)));
    const shape = mix(torn, puff, max(float(1).sub(clamp(vK.y.sub(4).abs(), 0, 1)), float(1).sub(clamp(vK.y.sub(5).abs(), 0, 1))));
    const kOf = v => float(1).sub(clamp(vK.y.sub(v).abs(), 0, 1)), mv = max(kOf(0), kOf(2));
    const cloud = max(kOf(4), kOf(5));
    const amount = kOf(0).add(kOf(1).mul(mistU.dawn)).add(kOf(2).mul(mistU.steam)).add(kOf(3).mul(mistU.cap)).add(kOf(4)).add(kOf(5).mul(mistU.door));
    // soft where it meets the ground, and thin right in front of the eye
    // (the ground a little to each side and behind too: a card must be gone before it reaches a wall)
    const hAt = d => U.relief.sample(reliefUv(U, W.xz.add(d))).r, vR = varying(right.xz.mul(aC.w.mul(0.16))), vF = varying(fwd.xz.mul(aC.w.mul(-0.12)));
    const h = max(max(hAt(vR), hAt(vR.negate())), max(hAt(vF), hAt(vec2(0)))), soft = mix(float(1), mix(smoothstep(-2, vS.mul(0.22).add(4), W.y.sub(h)), smoothstep(-190, 150, W.y.sub(vY)), cloud), U.has);
    // (the clouds are above the mountains' shadows)
    const l = mix(U.light.sample(reliefUv(U, W.xz)), vec4(1), cloud), seen = W.sub(cameraPosition).normalize(), into = max(dot(seen, U.sun), 0);
    let c = skyShown.mul(l.g.mul(0.35).add(0.6)).add(sunShown.mul(l.r.mul(mix(float(0.3), float(0.12), kOf(1))).add(0.06).add(pow(into, 6).mul(0.4))));
    // a bow in the falls' spray, where the sun is behind you
    const bow = dot(seen, U.sun.negate()), band = v => { const d = bow.sub(v).div(0.0085); return d.mul(d).negate().exp(); };
    c = c.add(vec3(band(0.741), band(0.752), band(0.764)).mul(kOf(0)).mul(l.r).mul(0.5).mul(dayK));
    c = c.mul(mix(float(1), mix(float(0.7), float(0.93), smoothstep(0.3, 0.72, b1.mul(0.6).add(uv().y.mul(0.5)))), cloud));
    // (cloud and mist are white water: the sky's blue and the sun's yellow over one another would dye them turquoise)
    c = mix(c, vec3(luminance(c)), max(kOf(3).add(kOf(1)), cloud).mul(0.86));
    asLight(m).colorNode = paintedLight(c.min(max(kOf(3).add(kOf(1)), cloud).mul(-0.24).add(1.12)));
    m.opacityNode = shape.mul(vK.z).mul(amount).mul(soft).mul(smoothstep(vS.mul(mix(float(0.25), float(0.9), kOf(1))).add(6), vS.mul(mix(float(1.1), float(2.6), kOf(1))).add(30), vD)).mul(mix(float(1), smoothstep(0, 0.2, vLife).mul(smoothstep(1, 0.45, vLife)), mv)).clamp(0, 0.85);
    m.hazeNode = tallHaze;
    // (the clouds a little nearer the eye than they are, so a wall inside one is veiled by it and not cut through it)
    m.setupPositionView = () => modelViewMatrix.mul(vec4(positionLocal, 1)).xyz.mul(mix(float(1), float(0.96), smoothstep(3.4, 3.6, kind)));
    const me = new THREE.Mesh(g, m); me.frustumCulled = false; me.renderOrder = 4; me.name = "mist"; V.group.add(me);
    return me;
}

export function makeWaters(V) {
    V.wmat = waterMaterial(V); V.fmat = fallMaterial(V);
    const C = V.isle.C, W = { meshes: [...C.lakes.map(l => lakeMesh(V, l)), ...C.rivers.map(r => riverMesh(V, r))], falls: V.isle.D.falls.map(f => fallMesh(V, f)), mist: mistMesh(V) };
    // (on an island on fire some of the lakes and rivers are lava)
    if (V.isle.D.fire) { W.fire = makeFire(V, { sun: sunShown, sky: skyShown }); [...C.lakes, ...C.rivers].forEach((q, i) => { if (q.lava) { W.meshes[i].material = W.fire.lava; W.meshes[i].renderOrder = 0; } }); }
    return W;
}
export function dropWaters(V) { for (const m of [V.wmat, V.fmat, V.waters.mist.material]) m.dispose(); if (V.waters.fire) dropFire(V.waters.fire); hush(); }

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
    // the light as shown: the sun's and the sky's colours by the sun's height
    const s = V.U.sun.value.y, day = Math.min(1, Math.max(0, (s + 0.02) / 0.16)), night = V.U.night.value;
    dayK.value = night > 0.5 ? 0.06 : day;
    // (the eye opens to the evening's shade as world/daytime.js has it do: the mountains in the water with it)
    openK.value = night > 0.5 ? 1 : 1 + 2.4 * Math.min(1, Math.max(0, (0.34 - s) / 0.26));
    const D = SKYLIGHT.sunDisp, Y = SKYLIGHT.skyDisp, k = night > 0.5 ? 0.1 : 1;
    sunShown.value.setRGB(Math.min(1.1, D.r) * day * k, Math.min(1.1, D.g) * day * k, Math.min(1.1, D.b) * day * k);
    skyShown.value.setRGB(Y.r, Y.g, Y.b).multiplyScalar(night > 0.5 ? 0.12 : 0.6 + 0.4 * day);
    V.waters.meshes.forEach(m => { m.visible = near; });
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
