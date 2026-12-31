import * as THREE from "three";
import { abs, attribute, modelWorldMatrix, step, cameraPosition, cameraViewMatrix, clamp, cos, dot, float, fract, length, max, mix, normalize, normalWorldGeometry, positionWorld, pow, sin, smoothstep, texture, uv, varying, vec2, vec3, vec4 } from "three/tsl";
import { noiseTex } from "../render/sea.js";
import { skyColor } from "../render/sky.js";
import { TAU, dcos, dsin, hash2, u01 } from "./dmath.js";

// ---------- the light in a cave ----------
// What makes a hole in the roof a place (world/caveview.js draws the rock and the water; this is the daylight that comes down): the
// patch the sun lays on the floor and the walls, the shaft it makes in the damp air with dust turning in it, what the still water
// shows of the roof, and the green that hangs from the lip. All from the wells of `cave` (src/data/epic.js) and the sun.
const RAD = Math.PI / 180;
// the sun's height under which it sends nothing down a well
const lit = U => smoothstep(0.08, 0.3, U.sun.y);
const wellsOf = V => V.isle.D.cave.wells.map(w => { const s = dsin(w.turn * RAD), c = -dcos(w.turn * RAD); return { ...w, s, c, x: w.x + V.isle.X, z: w.z + V.isle.Z }; });
// how far out of the well's opening (1: its lip) a point of the plane at the lip's height is
const out = (w, q) => { const d = q.sub(vec2(w.x, w.z)), a = dot(d, vec2(w.s, w.c)).div(w.long), b = dot(d, vec2(w.c, -w.s)).div(w.wide); return length(vec2(a, b)); };

// how much of the sun comes through a well on to the point W (all of the island's frame), 0 to 1: the way from it towards the sun
// goes out through the opening, its edge ragged with what grows there
export function sunThrough(V, U, W) {
    let in_ = float(0);
    for (const w of wellsOf(V)) {
        const run = max(float(w.rim).sub(W.y), 0).div(U.sun.y.max(0.08)), q = W.xz.add(U.sun.xz.mul(run)), rag = texture(noiseTex, q.div(190)).g.sub(0.5).mul(0.34);
        // (only round about under the opening: further off the rock stands in the way, and would come out speckled)
        in_ = max(in_, smoothstep(1.02, 0.82, out(w, q).add(rag)).mul(smoothstep(1.9, 1.15, out(w, W.xz))));
    }
    return in_.mul(lit(U));
}
// how the daylight from the openings falls on a surface: what faces the nearest of them is lit, what looks away is in its own
// shade (0.55 to about 1.6, times what reaches the place)
export function shaped(V, W, N) {
    let sum = float(0.001), lit_ = float(0);
    for (const w of wellsOf(V)) {
        const to = vec3(w.x, w.rim - 40, w.z).sub(W), d = length(to), near = float(1).div(d.mul(d).add(900));
        sum = sum.add(near); lit_ = lit_.add(dot(N, to.div(d)).mul(0.5).add(0.5).mul(near));
    }
    return pow(lit_.div(sum), 1.6).mul(1.55).add(0.5);
}
// what the still water shows: the roof's dark rock, lit round the openings, and the sky through them; far to the east, the gate
export function caveMirror(V, U) {
    const wells = wellsOf(V);
    return (W, R) => {
        const up = R.y.max(0.03), n = texture(noiseTex, R.xz.div(up.add(0.35)).mul(0.9)).g;
        let c = mix(vec3(0.012, 0.022, 0.026), vec3(0.075, 0.085, 0.07), smoothstep(0.3, 0.75, n)), open = float(0), halo = float(0);
        for (const w of wells) {
            const d = float(w.rim).sub(W.y), q = W.xz.add(R.xz.mul(d.div(up))), e = out(w, q).add(texture(noiseTex, q.div(39)).r.sub(0.5).mul(0.22));
            open = max(open, smoothstep(1.04, 0.94, e)); halo = max(halo, smoothstep(2.1, 1.0, e));
        }
        c = mix(c, vec3(0.34, 0.33, 0.26).mul(n.add(0.45)), halo.mul(halo).mul(0.85));
        const day = U.night.oneMinus().mul(0.94).add(0.06), gate = smoothstep(0.82, 0.98, R.x).mul(smoothstep(0.24, 0.02, R.y));
        return mix(c, skyColor(R), max(open, gate.mul(0.75))).mul(mix(float(1), day, max(halo, open).oneMinus()));
    };
}

// ----- the shafts
function shaftMesh(V, w, floor, inner) {
    const U = V.U, A = 56, H = 14, pos = [], nrm = [], u = [], idx = [], k = inner ? 0.42 : 0.82;
    for (let j = 0; j <= H; j++) for (let i = 0; i <= A; i++) {
        const t = i / A * TAU, h = j / H, a = Math.cos(t) * w.long * k, b = Math.sin(t) * w.wide * k, na = Math.cos(t) / w.long, nb = Math.sin(t) / w.wide, nx = na * w.s + nb * w.c, nz = na * w.c - nb * w.s, l = Math.hypot(nx, nz);
        pos.push(w.x + a * w.s + b * w.c, w.rim + 6 - h * (w.rim + 6 - floor), w.z + a * w.c - b * w.s); nrm.push(nx / l, 0, nz / l); u.push(i / A, h);
    }
    for (let j = 0; j < H; j++) for (let i = 0; i < A; i++) { const p = j * (A + 1) + i, q = p + A + 1; idx.push(p, p + 1, q, p + 1, q + 1, q); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("aN", new THREE.Float32BufferAttribute(nrm, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(u, 2)); g.setIndex(idx); g.computeBoundingSphere(); g.boundingSphere.radius += 400;
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
    // (leaning the way the sun comes: the lower, the further from under the opening)
    const p = attribute("position", "vec3"), drop = float(w.rim).sub(p.y).max(0), lean = U.sun.xz.div(U.sun.y.max(0.3)).mul(drop).negate();
    m.positionNode = p.add(vec3(lean.x, 0, lean.y));
    const toCam = cameraPosition.sub(positionWorld), dist = length(toCam), N = varying(attribute("aN", "vec3")), face = abs(dot(normalize(N.xz), normalize(toCam.xz.add(0.0001)))), h = uv().y, round = uv().x;
    // thin at its edges, in rays that slowly move, fading out towards the floor, and not in your eyes
    const rays = texture(noiseTex, vec2(round.mul(5), h.mul(0.25).add(U.time.mul(0.006)))).g.mul(1.7).sub(0.3).clamp(0, 1.3).mul(texture(noiseTex, vec2(round.mul(13).sub(U.time.mul(0.004)), h.mul(0.6))).r.add(0.45));
    const soft = pow(face, 2.2).mul(smoothstep(0.03, 0.34, h)).mul(mix(float(1), float(0.3), smoothstep(0.35, 1, h))).mul(smoothstep(1, 0.86, h)).mul(smoothstep(8, 90, dist));
    // (from below, a beam shows only against the rock: where the way on from the eye leaves by the opening, into the sky, it is gone)
    const mouth = modelWorldMatrix.mul(vec4(w.x, w.rim, w.z, 1)).xyz, ray = positionWorld.sub(cameraPosition), out = cameraPosition.xz.add(ray.xz.mul(mouth.y.sub(cameraPosition.y).div(ray.y.max(0.001)))).sub(mouth.xz);
    const off = length(vec2(out.x.mul(w.s).add(out.y.mul(w.c)).div(w.long), out.x.mul(w.c).sub(out.y.mul(w.s)).div(w.wide)));
    const rock = mix(float(1), smoothstep(0.92, 1.3, off), step(cameraPosition.y, mouth.y).mul(step(0.001, ray.y)));
    m.colorNode = vec4(vec3(1, 0.9, 0.66).mul(rays.mul(soft).mul(rock).mul(lit(U)).mul(inner ? 0.2 : 0.13)), 1);
    m.fog = false;
    const me = new THREE.Mesh(g, m); me.position.set(0, 0, 0); me.renderOrder = 6; me.name = "shaft"; return me;
}
// ----- dust in the shaft: motes that drift and turn and catch the light
function moteMesh(V, w, floor) {
    const U = V.U, n = 420, A = new Float32Array(n * 4), g = new THREE.InstancedBufferGeometry(), r = (i, k) => u01(hash2(i, k, 4111));
    for (let i = 0; i < n; i++) A.set([r(i, 1) * TAU, Math.sqrt(r(i, 2)) * 0.8, r(i, 3), r(i, 4)], i * 4);
    g.setAttribute("position", new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2)); g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute("aS", new THREE.InstancedBufferAttribute(A, 4)); g.instanceCount = n;
    const s = attribute("aS", "vec4"), corner = attribute("position", "vec3"), t = U.time, h = fract(s.z.sub(t.mul(0.0025))), y = float(floor + 6).add(h.mul(w.rim - floor - 10)), turn = s.x.add(t.mul(s.w.sub(0.5).mul(0.05)));
    const a = cos(turn).mul(s.y).mul(w.long), b = sin(turn).mul(s.y).mul(w.wide), lean = U.sun.xz.div(U.sun.y.max(0.3)).mul(float(w.rim).sub(y)).negate();
    const mid = vec3(a.mul(w.s).add(b.mul(w.c)).add(w.x).add(lean.x), y.add(sin(t.mul(0.4).add(s.w.mul(40))).mul(1.6)), a.mul(w.c).sub(b.mul(w.s)).add(w.z).add(lean.y));
    const toCam = cameraPosition.sub(mid), dc = length(toCam), fwd = toCam.div(dc), right = normalize(vec3(fwd.z, 0.0001, fwd.x.negate())), top = normalize(vec3(fwd.x.mul(fwd.y).negate(), float(1).sub(fwd.y.mul(fwd.y)).max(0.05), fwd.z.mul(fwd.y).negate()));
    // (never smaller on the screen than a speck, and dimmer by as much)
    const size = max(s.w.mul(0.16).add(0.14), dc.mul(0.0016)), twinkle = sin(t.mul(s.w.add(0.6)).add(s.x.mul(9))).mul(0.45).add(0.7);
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
    m.positionNode = mid.add(right.mul(corner.x.mul(size))).add(top.mul(corner.y.mul(size)));
    const vD = varying(dc), vK = varying(twinkle);
    m.colorNode = vec4(vec3(1, 0.88, 0.6).mul(smoothstep(0.5, 0.1, length(uv().sub(0.5))).mul(vK).mul(smoothstep(380, 60, vD)).mul(smoothstep(2, 12, vD)).mul(lit(U)).mul(0.55)), 1);
    m.fog = false;
    const me = new THREE.Mesh(g, m); me.frustumCulled = false; me.renderOrder = 7; me.name = "motes"; return me;
}

// ----- what hangs from the lip: ropes of creeper and tree roots, thick in places
function vines(V, w, seed) {
    const C = V.isle.C, pos = [], u = [], idx = [], r = (i, k) => u01(hash2(i, k, seed));
    let v = 0;
    for (let i = 0; i < 340; i++) {
        const t = (i + r(i, 1)) / 340 * TAU;
        // (they come in bunches, with bare rock between)
        if (u01(hash2(Math.floor(t * 4), 7, seed)) < 0.3) continue;
        const ax = dcos(t), bx = dsin(t), lx = w.x - V.isle.X, lz = w.z - V.isle.Z, at = k => [lx + ax * w.long * k * w.s + bx * w.wide * k * w.c, lz + ax * w.long * k * w.c - bx * w.wide * k * w.s];
        // the lip: going out from under the opening, where the rock begins just below the ground
        let k = 0.55, p = null;
        for (; k < 1.7; k += 0.015) { const [x, z] = at(k), y = C.over(x, z); if (C.cave.hollow(x, y - 5, z) > 0.5) { p = [x, z, y]; break; } }
        if (!p) continue;
        const [ix, iz] = at(k - 0.035 - r(i, 2) * 0.05), top = p[2] - 0.5 - r(i, 3) * 4, big = r(i, 4) < 0.28, len = big ? 26 + r(i, 5) * 36 : 7 + r(i, 5) * r(i, 5) * 22, wide = big ? 9 + r(i, 6) * 8 : 2.4 + r(i, 6) * 4, rows = 8;
        const tx = -(bx * w.wide * w.s - ax * w.long * w.c), tz = -(bx * w.wide * w.c + ax * w.long * w.s), tl = Math.hypot(tx, tz) || 1;
        for (let j = 0; j <= rows; j++) {
            const q = j / rows, sag = Math.sin(q * 2.6 + r(i, 7) * 6) * 0.7 * q, hw = wide * (0.5 + 0.5 * (1 - q)) * (j === 0 ? 0.7 : 1);
            for (const side of [-1, 1]) { pos.push(ix + tx / tl * (side * hw / 2 + sag), top - q * len, iz + tz / tl * (side * hw / 2 + sag)); u.push(side * 0.5 + 0.5 + r(i, 8) * 7, q * len, q, r(i, 9)); }
            if (j) { const b = v + j * 2; idx.push(b - 2, b - 1, b, b - 1, b + 1, b); }
        }
        v += (rows + 1) * 2;
    }
    return { pos, u, idx };
}
function vineMesh(V, U, wells) {
    const pos = [], u = [], idx = [];
    wells.forEach((w, n) => { const g = vines(V, w, 5200 + n), at = pos.length / 3; for (const q of g.pos) pos.push(q); for (const q of g.u) u.push(q); for (const q of g.idx) idx.push(q + at); });
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("aV", new THREE.Float32BufferAttribute(u, 4)); g.setIndex(idx); g.computeVertexNormals(); g.computeBoundingSphere();
    const a = attribute("aV", "vec4"), t = U.time, p = attribute("position", "vec3"), sway = sin(t.mul(0.7).add(a.w.mul(31)).add(a.z.mul(2))).mul(a.z.mul(a.z).mul(0.9));
    const m = new THREE.MeshStandardNodeMaterial({ metalness: 0, roughness: 0.85, side: THREE.DoubleSide });
    m.positionNode = p.add(vec3(sway, 0, sway.mul(0.7)));
    // a stem down the middle of each and leaves to both sides of it, thinning to the tip
    const q = vec2(fract(a.x), a.y), mid = abs(q.x.sub(0.5)), leaf = texture(noiseTex, vec2(a.x.mul(0.21), a.y.div(9.5))).g.mul(0.6).add(texture(noiseTex, vec2(a.x.mul(0.57), a.y.div(3.7))).r.mul(0.6));
    const shape = max(smoothstep(0.07, 0.04, mid), smoothstep(0.5, 0.56, leaf.sub(mid.mul(0.55)).sub(a.z.mul(0.14)).add(0.06)).mul(smoothstep(0.5, 0.4, mid)));
    const green = mix(vec3(0.018, 0.04, 0.008), vec3(0.11, 0.19, 0.03), texture(noiseTex, vec2(a.x.mul(0.4), a.y.div(2.3))).g.mul(1.6).sub(0.3).clamp(0, 1));
    m.colorNode = vec4(green, 1); m.opacityNode = shape; m.alphaTest = 0.5;
    // (the daylight shines through them from above)
    m.emissiveNode = green.mul(vec3(0.9, 1.1, 0.5)).mul(U.night.oneMinus().mul(0.55).add(0.02)).mul(a.z.mul(0.7).oneMinus());
    const me = new THREE.Mesh(g, m); me.position.set(V.isle.X, 0, V.isle.Z); me.name = "vines"; return me;
}

// ----- the sea that comes in at the gate: the same dark mirror laid over it, or it lies in there as flat and pale as a road
function inlet(V, water, lightAtPoint) {
    const C = V.isle.under.C, H = V.isle.D.cave.hall, end = H[H.length - 1], x0 = 1100, x1 = end[0] - 20, z0 = -50, z1 = 160, nx = 80, nz = 42, pos = [], wat = [], flow = [], lit = [], idx = [], y = 1.1;
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
        const x = x0 + i / nx * (x1 - x0), z = z0 + j / nz * (z1 - z0);
        pos.push(x, y, z); wat.push(y - C.ground(x, z), 0, 0, 0); flow.push(x + V.isle.X, z + V.isle.Z); lit.push(lightAtPoint(x, y, z));
    }
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("aWater", new THREE.Float32BufferAttribute(wat, 4)); g.setAttribute("aFlow", new THREE.Float32BufferAttribute(flow, 2)); g.setAttribute("aLit", new THREE.Float32BufferAttribute(lit, 1)); g.setAttribute("aTau", new THREE.Float32BufferAttribute(new Float32Array(lit.length), 1)); g.setAttribute("aMouth", new THREE.Float32BufferAttribute(new Float32Array(lit.length), 1)); g.setIndex(idx); g.computeBoundingSphere();
    const me = new THREE.Mesh(g, water); me.position.set(V.isle.X, 0, V.isle.Z); me.renderOrder = 2; me.name = "inlet"; return me;
}

// ----- stones that have come down, lying about on the dry floor: small ones, dark and wet
function stones(V, lightAtPoint) {
    const C = V.isle.under.C, r = (i, k) => u01(hash2(i, k, 6131)), list = [];
    for (let i = 0; i < 2600; i++) {
        // (most of them toward the sea gate, where one flies low over the floor)
        const x = i < 1400 ? 850 + r(i, 1) * 560 : -900 + r(i, 1) * 2300, z = -460 + r(i, 2) * 680;
        const y = C.ground(x, z); if (V.isle.C.cave.hollow(x, y + 4, z) > -3 || y < 0.2) continue;
        const w = C.water(x, z); if (w !== null && w > y - 0.2) continue;
        const s = 0.25 + r(i, 3) ** 3 * 2.1;
        list.push([x, y + s * 0.15, z, r(i, 4) * TAU, s, s * (0.45 + r(i, 5) * 0.5), s * (0.7 + r(i, 6) * 0.6), lightAtPoint(x, y, z)]);
    }
    const geo = new THREE.IcosahedronGeometry(1, 0), m = new THREE.MeshStandardNodeMaterial({ metalness: 0, roughness: 0.55, flatShading: true });
    const me = new THREE.InstancedMesh(geo, m, list.length), M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), col = new THREE.Color();
    list.forEach(([x, y, z, turn, a, b, c, l], i) => {
        me.setMatrixAt(i, M.compose(new THREE.Vector3(x, y, z), q.setFromEuler(e.set(turn * 0.3, turn, turn * 0.2)), new THREE.Vector3(a, b, c)));
        const k = (0.6 + r(i, 9) * 0.7) * (0.25 + l); me.setColorAt(i, col.setRGB(0.055 * k, 0.047 * k, 0.035 * k));
    });
    me.position.set(V.isle.X, 0, V.isle.Z); me.name = "stones"; me.computeBoundingSphere(); return me;
}

// ----- the fall under the roof: it breaks on its ledges and at its foot into mist that rises through the light. (The mist of the falls
// outdoors, render/inland.js, is laid against the island's ground, and down here that is three hundred metres overhead.)
// cards: [x, y, z, size, strength, wide] from the island's middle, as the worker gives them with the fall's shape
export function caveSpray(V, cards) {
    const U = V.U, each = 5, n = cards.length * each, A = new Float32Array(n * 4), B = new Float32Array(n * 4), g = new THREE.InstancedBufferGeometry(), r = (i, k) => u01(hash2(i, k, 7411));
    // (a card is flat, and where it meets the wall it ends in a hard line: each is made small enough to stand clear of the rock)
    const cave = V.isle.C.cave;
    cards.forEach(([x, y, z, size, strength], i) => { for (let k = 0; k < each; k++) {
        const j = i * each + k, px = x + (r(j, 1) - 0.5) * size * 0.9, py = y + (r(j, 2) - 0.3) * size * 0.5, pz = z + (r(j, 3) - 0.5) * size * 0.9, want = size * (0.8 + r(j, 4) * 1.3);
        const room = -cave.hollow(px, py + want * 0.45, pz), big = Math.max(0, Math.min(want, room * 1.1));
        A.set([px + V.isle.X, py, pz + V.isle.Z, big], j * 4); B.set([r(j, 5), strength * Math.min(1, big / want * 1.6), r(j, 6), 0], j * 4);
    } });
    g.setAttribute("position", new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2)); g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute("aC", new THREE.InstancedBufferAttribute(A, 4)); g.setAttribute("aK", new THREE.InstancedBufferAttribute(B, 4)); g.instanceCount = n;
    const C = attribute("aC", "vec4"), K = attribute("aK", "vec4"), corner = attribute("position", "vec3"), t = U.time, life = fract(t.mul(0.085).add(K.x));
    const mid = C.xyz.add(vec3(sin(t.mul(0.11).add(K.z.mul(31))).mul(C.w.mul(0.2)), life.mul(C.w).mul(0.9), cos(t.mul(0.09).add(K.z.mul(17))).mul(C.w.mul(0.2)))), size = C.w.mul(life.mul(1.1).add(0.6));
    const toCam = cameraPosition.sub(mid), dc = length(toCam), fwd = toCam.div(dc), right = normalize(vec3(fwd.z, 0.0001, fwd.x.negate())), top = normalize(vec3(fwd.x.mul(fwd.y).negate(), float(1).sub(fwd.y.mul(fwd.y)).max(0.05), fwd.z.mul(fwd.y).negate()));
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide });
    m.positionNode = mid.add(right.mul(corner.x.mul(size))).add(top.mul(corner.y.mul(size)));
    const vL = varying(life), vK = varying(K), vD = varying(dc), vS = varying(size), q = uv().sub(0.5), turn = vK.x.mul(6.283).add(t.mul(0.02));
    const at = vec2(q.x.mul(cos(turn)).sub(q.y.mul(sin(turn))), q.x.mul(sin(turn)).add(q.y.mul(cos(turn)))), torn = texture(noiseTex, at.mul(0.45).add(vK.z.mul(7))).g.mul(0.8).add(texture(noiseTex, at.mul(1.2).add(vK.x.mul(3))).r.mul(0.5));
    const soft = smoothstep(0.5, 0.06, length(q)).mul(smoothstep(0.25, 0.85, torn)).mul(vK.y).mul(smoothstep(0, 0.2, vL)).mul(smoothstep(1, 0.4, vL)).mul(smoothstep(vS.mul(0.3), vS.mul(1.6), vD));
    m.colorNode = vec3(0.62, 0.72, 0.74).mul(U.night.oneMinus().mul(0.8).add(0.05));
    m.opacityNode = clamp(soft.mul(0.75), 0, 0.6);
    const me = new THREE.Mesh(g, m); me.frustumCulled = false; me.renderOrder = 8; me.name = "cave spray"; return me;
}

// all of it for one cave, to be added to the view and hidden with it (water: the cave's own, and how much daylight a point has)
export function makeCaveLight(V, water, lightAtPoint) {
    const wells = wellsOf(V), meshes = [vineMesh(V, V.U, wells), inlet(V, water, lightAtPoint), stones(V, lightAtPoint)];
    for (const w of wells) {
        const floor = V.isle.under.C.ground(w.x - V.isle.X, w.z - V.isle.Z);
        meshes.push(shaftMesh(V, w, floor, false), shaftMesh(V, w, floor, true), moteMesh(V, w, floor));
    }
    for (const m of meshes) { m.visible = false; V.group.add(m); }
    return meshes;
}
