import * as THREE from "three";
import { attribute, cameraPosition, clamp, cos, float, fract, floor, length, mix, positionLocal, positionWorld, sin, smoothstep, texture, uv, varying, vec2, vec3, vec4 } from "three/tsl";
import { noiseTex } from "./sea.js";
import { lightAt, tallHaze } from "../world/epicland.js";
import { iceFace } from "../world/epic.js";
import { gnoise, hash2, u01 } from "../world/dmath.js";
import { rng } from "../util.js";

// ---------- the glacier's cliff ----------
// Where the ice ends in the fjord (src/data/isles/winterhark.js, the glacier and `ice.front`): a broken wall of ice some sixty metres
// high, in pillars and clefts, blue in every crack, undercut at the water, with teeth along its top, what has fallen lying at its foot,
// and now and then a piece that lets go. Its line is the ground's own (world/epic.js iceFace), so what is hit is what is seen.
const STEP = 3.5, ROWS = 22, PERIOD = 60;   // metres a column, rows up the face, seconds from one fall to the next

// how far the face stands out (+) or back (-) from its line at x, the share u of its height up
function shape(x, u, seed) {
    const n = (a, b, k) => gnoise(a, b, seed + k);
    // pillars some 17 m wide, each pushed out or back by its own, with clefts between them
    const w = x + 5 * n(x / 31, u * 3, 1), col = Math.floor(w / 17), f = w / 17 - col, own = u01(hash2(col, 3, seed)) - 0.5, cleft = Math.max(0, 1 - Math.min(f, 1 - f) / 0.17);
    // and broken across: blocks that have dropped out leave hollows with a roof over them
    const tier = Math.floor(u * 3 + 1.7 * n(x / 53, 0.5, 2)), gone = u01(hash2(col, tier + 11, seed)) < 0.16 ? 1 : 0;
    let d = own * 7 - cleft * cleft * 7.5 - gone * 5.5 + 2.6 * n(x / 7, u * 9, 3) + 1.4 * n(x / 3.1, u * 21, 4);
    // the sea eats a notch at the water; the top leans out over it
    d -= Math.max(0, 1 - Math.abs(u - 0.05) / 0.09) * 4.5; d += Math.max(0, (u - 0.72) / 0.28) * 2.4 * (0.5 + n(x / 41, 1.5, 5));
    // where the meltwater comes out: dark mouths in its foot
    let mouth = 0;
    for (const [cx, hw, hh] of [[-182, 17, 0.3], [236, 11, 0.22], [-455, 9, 0.18]]) { const a = (x - cx) / hw, b = u / hh; const q = a * a + b * b; if (q < 1) mouth = Math.max(mouth, Math.min(1, (1 - q) * 2.5)); }
    return { d: d - mouth * 11, deep: Math.min(1, Math.max(0, cleft * 0.9 + gone * 0.7 + mouth)), mouth };
}

function face(V, o, x0, x1) {
    const C = V.isle.C, seed = V.isle.D.seed, nx = Math.ceil((x1 - x0) / STEP), pos = [], aI = [], grid = [], top = [];
    for (let i = 0; i <= nx; i++) {
        const x = x0 + i * STEP, z = iceFace(o.front, seed, x), col = Math.floor((x + 3 * gnoise(x / 23, 0.2, seed + 7)) / 9.5);
        // (the height of the ice just behind, and the teeth it has broken into along the edge)
        const h = Math.max(8, C.ground(x, z - 6)), tooth = u01(hash2(col, 29, seed));
        // (and here and there a tower of it still stands over the rest, leaning, waiting to go)
        const k = Math.floor(x / 87), there = u01(hash2(k, 41, seed)) > 0.45 ? 1 : 0, mid = (k + 0.25 + 0.5 * u01(hash2(k, 43, seed))) * 87, stands = there * Math.max(0, 1 - Math.pow((x - mid) / (7 + 6 * u01(hash2(k, 47, seed))), 2)), rise = stands * (11 + 17 * u01(hash2(k, 53, seed))), lean = (u01(hash2(k, 59, seed)) - 0.5) * 0.9;
        const H = h + 1 + tooth * tooth * 13 - 3 * u01(hash2(i, 31, seed)) + rise;
        const column = [];
        for (let j = 0; j <= ROWS; j++) {
            const u = j / ROWS, y = -5 + u * (H + 5), s = shape(x, Math.max(0, y / H), seed);
            column.push([x + 1.2 * gnoise(x / 5, y / 6, seed + 8) + lean * stands * Math.max(0, y - h * 0.6), y, z + s.d, s.deep, s.mouth, Math.max(0, y / H)]);
        }
        // the lip and the back of the teeth, down into the ice behind
        const e = column[ROWS], over = lean * stands * Math.max(0, H - h * 0.6); column.push([x + over, H - 1.5, z - 9, 0, 0, 1], [x, C.ground(x, z - 26) - 3, z - 26, 0.2, 0, 0.9]);
        grid.push(column); top.push(e);
    }
    const put = q => { pos.push(q[0], q[1], q[2]); aI.push(q[3], q[4], q[5]); };
    for (let i = 0; i < nx; i++) for (let j = 0; j + 1 < grid[0].length; j++) {
        const a = grid[i][j], b = grid[i + 1][j], c = grid[i][j + 1], d = grid[i + 1][j + 1];
        if ((i + j) & 1) { put(a); put(b); put(c); put(b); put(d); put(c); } else { put(a); put(b); put(d); put(a); put(d); put(c); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("aI", new THREE.Float32BufferAttribute(aI, 3)); g.computeVertexNormals(); g.computeBoundingSphere();
    return g;
}

function cliffMaterial(V) {
    const m = new THREE.MeshStandardNodeMaterial({ metalness: 0, side: THREE.DoubleSide }), W = positionWorld, I = varying(attribute("aI", "vec3")), deep = I.x, mouth = I.y, up = I.z;
    const along = W.x.sub(V.U.at.x), n = (a, b, ch = "r") => texture(noiseTex, vec2(a, b))[ch];
    const l = varying(lightAt(V.U, attribute("position", "vec3").xz.add(V.U.at)));
    // old snow on top, white broken faces, and blue wherever it has lately split or lies deep: the older ice the darker
    const bands = n(along.div(230), W.y.div(13).add(n(along.div(90), 0.3).mul(1.5)), "g"), grain = n(along.div(11), W.y.div(7)), cracks = smoothstep(0.05, 0.0, n(along.div(43).add(W.y.div(900)), W.y.div(520), "g").sub(0.5).abs()).mul(0.75).add(smoothstep(0.035, 0.0, n(along.div(11.3), W.y.div(160).add(along.div(400))).sub(0.5).abs()).mul(0.45)).min(1).mul(smoothstep(0.35, 0.6, n(along.div(31), W.y.div(37), "g")));
    const white = mix(vec3(0.5, 0.68, 0.79), vec3(0.83, 0.89, 0.93), smoothstep(0.32, 0.68, grain.mul(0.5).add(bands.mul(0.6)).add(up.mul(0.3)).sub(0.15)));
    let c = mix(white, vec3(0.16, 0.5, 0.68), smoothstep(0.5, 0.68, n(along.div(67), W.y.div(29), "g")).mul(0.8));
    c = mix(c, vec3(0.008, 0.13, 0.31), deep.mul(1.5).max(cracks).clamp(0, 1));
    // grit frozen into it in dark seams, a wet dark foot
    c = mix(c, vec3(0.23, 0.24, 0.24), smoothstep(0.045, 0.012, bands.sub(0.62).abs()).mul(0.55));
    c = mix(c, vec3(0.015, 0.1, 0.17), smoothstep(2.6, -0.3, W.y.add(grain.mul(1.4))));
    // (in the meltwater's mouths the ice is at its deepest blue; never black)
    c = mix(c, vec3(0.006, 0.09, 0.24), smoothstep(0.25, 0.9, mouth));
    m.colorNode = vec4(c.mul(l), 1); m.roughnessNode = mix(float(0.62), float(0.22), deep.max(smoothstep(4, 0, W.y)));
    // (light goes into ice and comes out again, blue)
    m.emissiveNode = vec3(0.03, 0.2, 0.34).mul(deep.max(cracks).mul(0.75).add(0.08)).mul(l).add(vec3(0.01, 0.12, 0.28).mul(mouth)).mul(V.U.night.oneMinus().mul(0.55)); m.hazeNode = tallHaze;
    return m;
}

// ----- a piece lets go: blocks come away from one stretch of the face, fall, and throw the water up; rings run out from it
function calving(V, o, x0, x1) {
    const seed = V.isle.D.seed, t = V.U.time, when = floor(t.div(PERIOD)), age = fract(t.div(PERIOD)).mul(PERIOD), h = fract(sin(when.mul(12.9898).add(4.1)).mul(43758.5453));
    // (where: one of twelve places along the face, each with its own line, read in the shader by number)
    const places = 12, spot = floor(h.mul(places)), px = float(x0 + 90).add(spot.mul((x1 - x0 - 180) / (places - 1)));
    let pz = float(0);
    for (let k = 0; k < places; k++) { const x = x0 + 90 + k * (x1 - x0 - 180) / (places - 1); pz = pz.add(spot.sub(k).abs().oneMinus().max(0).mul(iceFace(o.front, seed, x) + 7)); }
    const at = vec3(px.add(V.isle.X), 0, pz.add(V.isle.Z));
    const quad = n => { const g = new THREE.InstancedBufferGeometry(), r = rng(seed + 91), A = new Float32Array(n * 4); for (let i = 0; i < n * 4; i++) A[i] = r(); g.setAttribute("aS", new THREE.InstancedBufferAttribute(A, 4)); g.instanceCount = n; return g; };
    const out = [];
    const add = (g, m, name, order) => { const me = new THREE.Mesh(g, m); me.frustumCulled = false; me.name = name; me.renderOrder = order; V.group.add(me); out.push(me); };
    // the blocks
    {
        const box = new THREE.IcosahedronGeometry(1, 0), g = quad(64); g.setAttribute("position", box.attributes.position); g.setAttribute("normal", box.attributes.normal);
        const s = attribute("aS", "vec4"), size = s.w.mul(s.w).mul(8.5).add(2), start = s.y.mul(1.4), dt = age.sub(start).max(0), y0 = s.y.mul(44).add(8), y = y0.sub(dt.mul(dt).mul(4.9));
        const off = vec3(s.x.sub(0.5).mul(56), y.max(-9), dt.mul(s.z.mul(7).add(3)).sub(2)), turn = dt.mul(s.z.sub(0.5).mul(5)), ca = cos(turn), sa = sin(turn), p = positionLocal.mul(size).mul(vec3(1, 1.35, 0.8)), q = vec3(p.x, p.y.mul(ca).sub(p.z.mul(sa)), p.y.mul(sa).add(p.z.mul(ca)));
        const m = new THREE.MeshStandardNodeMaterial({ metalness: 0, roughness: 0.4, flatShading: true });
        m.positionNode = at.add(off).add(q.mul(smoothstep(0.0, 0.25, dt)).mul(smoothstep(-8, -3, y)));
        const k = fract(s.x.mul(7.3)); m.colorNode = vec4(mix(vec3(0.16, 0.45, 0.62), vec3(0.84, 0.9, 0.94), k), 1); m.emissiveNode = vec3(0.03, 0.16, 0.26).mul(V.U.night.oneMinus().mul(0.4)); m.hazeNode = tallHaze;
        add(g, m, "calving", 0);
    }
    // the splash: water and powdered ice thrown up where they strike
    {
        const g = quad(520); g.setAttribute("position", new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2)); g.setIndex([0, 1, 2, 0, 2, 3]);
        const s = attribute("aS", "vec4"), corner = attribute("position", "vec3"), dt = age.sub(s.y.mul(2.2).add(1.6)).max(0), a = s.x.mul(6.283), vUp = s.z.mul(s.z).mul(30).add(9), vOut = s.w.mul(11).add(2);
        const mid = at.add(vec3(s.y.sub(0.5).mul(54).add(cos(a).mul(vOut).mul(dt)), vUp.mul(dt).sub(dt.mul(dt).mul(4.9)).max(0.3), sin(a).mul(vOut).mul(dt).add(9)));
        const fwd = cameraPosition.sub(mid).normalize(), right = vec3(fwd.z, 0.0001, fwd.x.negate()).normalize(), top = vec3(fwd.x.mul(fwd.y).negate(), float(1).sub(fwd.y.mul(fwd.y)).max(0.05), fwd.z.mul(fwd.y).negate()).normalize();
        const size = dt.mul(3.6).add(s.w.mul(3.4).add(1.6)).mul(smoothstep(0.0, 0.1, dt));
        const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
        m.positionNode = mid.add(right.mul(corner.x.mul(size))).add(top.mul(corner.y.mul(size)));
        const vd = varying(dt), soft = smoothstep(0.5, 0.08, length(uv().sub(0.5))).mul(texture(noiseTex, uv().mul(0.7).add(varying(s.xz))).r.add(0.45));
        m.colorNode = vec3(0.92, 0.96, 0.98).mul(V.U.night.oneMinus().mul(0.75).add(0.06));
        m.opacityNode = clamp(soft.mul(smoothstep(4.6, 1.2, vd)).mul(smoothstep(0, 0.15, vd)).mul(0.85), 0, 1); m.hazeNode = tallHaze;
        add(g, m, "splash", 4);
    }
    // the foam where it fell: it spreads out over the water, ragged at its front, and comes apart into lace
    {
        const g = new THREE.InstancedBufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute([-1, 0, -1, -1, 0, 1, 1, 0, 1, 1, 0, -1], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = 1;
        const dt = age.sub(2).max(0), R = float(1).sub(dt.mul(-0.16).exp()).mul(96).add(12);
        const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
        m.positionNode = at.add(vec3(0, 0.6, 6)).add(positionLocal.mul(R.mul(1.25)));
        const p = varying(positionLocal.xz.mul(R.mul(1.25))), r = varying(R), a = varying(dt), n = (k, ch, o) => texture(noiseTex, p.div(k).add(o))[ch];
        const d = length(p).add(n(57, "g", 0.2).sub(0.5).mul(r.mul(0.75))).add(n(17, "r", 0.6).sub(0.5).mul(r.mul(0.22))), body = smoothstep(r, r.mul(0.82), d), front = smoothstep(r.mul(0.6), r.mul(0.86), d);
        const lace = n(9.5, "r", a.mul(0.006)).mul(0.6).add(n(3.7, "g", a.mul(-0.01)).mul(0.4)), thin = smoothstep(a.mul(0.022).add(0.34), a.mul(0.022).add(0.54), lace);
        m.colorNode = vec3(0.87, 0.94, 0.96).mul(V.U.night.oneMinus().mul(0.72).add(0.06));
        m.opacityNode = clamp(body.mul(mix(thin, float(1), smoothstep(3.5, 0.3, a).mul(0.7))).mul(front.mul(0.55).add(0.45)).mul(smoothstep(17, 3, a)).mul(smoothstep(0, 0.3, a)).mul(0.8), 0, 1); m.hazeNode = tallHaze;
        add(g, m, "foam", 3);
    }
    return out;
}

// strewn, slab: render/ice.js's own ways with floes, for what has fallen and lies at the foot
export function makeCliff(V, mat, strewn, slab) {
    const o = V.isle.D.relief.find(q => q.op === "glacier"), C = V.isle.C, seed = V.isle.D.seed, F = V.isle.D.ice.front;
    // (from one wall of the fjord to the other: where the sea stands before it)
    let x0 = F.at[0], x1 = F.at[0] + F.step * (F.kinds.length - 1);
    while (x0 > -1200 && C.ground(x0, o.front + 40) < -2) x0 -= 20;
    while (x1 < 1200 && C.ground(x1, o.front + 40) < -2) x1 += 20;
    while (x0 < 0 && C.ground(x0, o.front + 25) > 3) x0 += 10;
    while (x1 > 0 && C.ground(x1, o.front + 25) > 3) x1 -= 10;
    x0 -= 30; x1 += 30;
    const wall = new THREE.Mesh(face(V, o, x0, x1), cliffMaterial(V)); wall.position.set(V.isle.X, 0, V.isle.Z); wall.name = "ice cliff"; wall.receiveShadow = true; wall.castShadow = true; V.group.add(wall);
    // fallen ice along its foot, thickest close in
    const r = rng(seed + 47), list = [];
    for (let i = 0; i < 520; i++) {
        const x = x0 + r() * (x1 - x0), away = r() ** 2 * 55, s = (1.2 + r() ** 3 * 7) * (1 - away / 90), z = iceFace(o.front, seed, x) + 2 + away;
        if (C.ground(x, z) > -1) continue;
        list.push([x, 0, z, r() * 6.2832, s, 0.5 + r() * 1.3, s * (0.6 + r() * 0.7)]);
    }
    const fallen = strewn(V, mat(3500), "fallen ice", list, slab(6, r), 3500);
    const all = [wall, fallen, ...calving(V, o, x0, x1)];
    for (const me of all) me.userData.far ??= 1e9;
    return all;
}
