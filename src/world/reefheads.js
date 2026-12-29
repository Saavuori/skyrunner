// ---------- the coral that stands up off the floor ----------
// Boulders, tables, branching thickets, fans and tufts of sea grass on an authored island's bed, where the floor is painted as
// coral or grass (world/reefmask.js, the same sums the shader paints by), our own shapes made here. Round the camera only, one
// instanced mesh a shape; each shrinks to nothing into the painted floor towards the far edge, so none comes or goes at a line.
// Drawn only: nothing of it stands higher than HEADS.tall over the floor, and nothing flies or floats into it.
import * as THREE from "three";
import { attribute, cameraPosition, cameraViewMatrix, cos, float, length, mix, normalGeometry, normalize, positionGeometry, positionWorld, sin, smoothstep, vec3, vec4 } from "three/tsl";
import { uniform } from "../render/uniforms.js";
import { scene } from "../render/graphics.js";
import { tier } from "../render/tier.js";
import { noiseTex, seaU } from "../render/sea.js";
import { sunkLight, underWater } from "../render/clearwater.js";
import { CLEAR, FLOOR, HEADS } from "../data/reef.js";
import { dcos, dsin, gnoise, hash2, u01 } from "./dmath.js";
import { coralAt, grassAt } from "./reefmask.js";

// ----- the shapes, about a metre across and a metre high, their colour's light and shade in the vertices -----
const TAU = Math.PI * 2;
function builder() {
    const pos = [], col = [];
    return {
        tri(a, b, c, ka, kb, kc) { pos.push(...a, ...b, ...c); col.push(ka, kb, kc); },
        geometry() {
            const g = new THREE.BufferGeometry();
            g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
            g.setAttribute("aShade", new THREE.Float32BufferAttribute(col, 1));
            g.computeVertexNormals();
            return g;
        },
    };
}
// a lumpy mound: rings of a flattened dome, its skin ridged
function boulder(seed) {
    const B = builder(), R = 7, S = 11;
    const at = (j, i) => {
        const v = j / R, a = i % S / S * TAU, bump = 1 + 0.45 * gnoise(a * 2.2, v * 5, seed) + 0.2 * gnoise(a * 6, v * 13, seed + 1), r = 0.55 * Math.sin(v * Math.PI * 0.55 + 0.12) * bump;
        return [[Math.cos(a) * r, (1 - v) * 0.85 * bump - 0.08, Math.sin(a) * r], 0.55 + 0.75 * (1 - v) + 0.5 * gnoise(a * 7, v * 11, seed + 2)];
    };
    for (let j = 0; j < R; j++) for (let i = 0; i < S; i++) {
        const [a, ka] = at(j, i), [b, kb] = at(j, i + 1), [c, kc] = at(j + 1, i), [d, kd] = at(j + 1, i + 1);
        B.tri(a, b, c, ka, kb, kc); B.tri(b, d, c, kb, kd, kc);
    }
    return B.geometry();
}
// a flat table on a short foot, its rim ragged
function table(seed) {
    const B = builder(), S = 14;
    const rim = i => { const a = i % S / S * TAU, r = 0.7 * (1 + 0.5 * gnoise(a * 2.5, 0.5, seed)); return [Math.cos(a) * r, 0.62 + 0.1 * gnoise(a * 3, 1.5, seed), Math.sin(a) * r]; };
    for (let i = 0; i < S; i++) {
        const a = rim(i), b = rim(i + 1), top = [0, 0.74, 0], under = [0, 0.45, 0];
        B.tri(top, b, a, 1.05, 1.35, 1.35); B.tri(under, a, b, 0.35, 0.6, 0.6);
    }
    for (let i = 0; i < 6; i++) { const a = i / 6 * TAU, b = (i + 1) / 6 * TAU, p = (t, r, y) => [Math.cos(t) * r, y, Math.sin(t) * r]; B.tri(p(a, 0.2, -0.1), p(a, 0.11, 0.55), p(b, 0.2, -0.1), 0.4, 0.5, 0.4); B.tri(p(b, 0.2, -0.1), p(a, 0.11, 0.55), p(b, 0.11, 0.55), 0.4, 0.5, 0.5); }
    return B.geometry();
}
// a thicket of branches, pale at their tips
function branching(seed) {
    const B = builder(), U = i => u01(hash2(seed, i, 6131));
    const limb = (p, q, r0, r1, k0, k1) => {
        const d = new THREE.Vector3(q[0] - p[0], q[1] - p[1], q[2] - p[2]).normalize(), s = new THREE.Vector3(1, 0, 0).cross(d).normalize(), t = d.clone().cross(s);
        const ring = (c, r, j) => { const a = j / 4 * TAU; return [c[0] + (s.x * Math.cos(a) + t.x * Math.sin(a)) * r, c[1] + (s.y * Math.cos(a) + t.y * Math.sin(a)) * r, c[2] + (s.z * Math.cos(a) + t.z * Math.sin(a)) * r]; };
        for (let j = 0; j < 4; j++) { const a = ring(p, r0, j), b = ring(p, r0, j + 1), c = ring(q, r1, j), e = ring(q, r1, j + 1); B.tri(a, b, c, k0, k0, k1); B.tri(b, e, c, k0, k1, k1); }
    };
    for (let i = 0; i < 9; i++) {
        const a = i / 9 * TAU + U(i), out = 0.18 + 0.4 * U(20 + i), h = 0.45 + 0.5 * U(40 + i), m = [Math.cos(a) * out * 0.7, h * 0.55, Math.sin(a) * out * 0.7];
        limb([Math.cos(a) * 0.08, -0.08, Math.sin(a) * 0.08], m, 0.075, 0.05, 0.45, 0.9);
        limb(m, [Math.cos(a + 0.4) * out, h, Math.sin(a + 0.4) * out], 0.05, 0.028, 0.9, 1.8);
        limb(m, [Math.cos(a - 0.5) * out * 1.15, h * 0.82, Math.sin(a - 0.5) * out * 1.15], 0.04, 0.022, 0.9, 1.7);
    }
    return B.geometry();
}
// two or three thin fans, standing
function fan(seed) {
    const B = builder(), U = i => u01(hash2(seed, i, 6133)), S = 8;
    for (let k = 0; k < 3; k++) {
        const t = k / 3 * Math.PI + U(k), c = Math.cos(t), s = Math.sin(t), off = (U(10 + k) - 0.5) * 0.5, h = 0.6 + 0.4 * U(20 + k);
        const p = i => { const a = -1.25 + 2.5 * i / S, r = h * (1 + 0.25 * gnoise(i * 0.9, k, seed)), x = Math.sin(a) * r * 0.6, y = Math.cos(a) * r; return [c * x - s * off, y, s * x + c * off]; };
        const foot = [-s * off, -0.05, c * off];
        for (let i = 0; i < S; i++) { const a = p(i), b = p(i + 1); B.tri(foot, a, b, 0.5, 1.3, 1.3); B.tri(foot, b, a, 0.5, 1.3, 1.3); }
    }
    return B.geometry();
}
// a tuft of blades
function tuft(seed) {
    const B = builder(), U = i => u01(hash2(seed, i, 6137));
    for (let i = 0; i < 14; i++) {
        const a = U(i) * TAU, r = 0.5 * Math.sqrt(U(20 + i)), x = Math.cos(a) * r, z = Math.sin(a) * r, h = 0.45 + 0.55 * U(40 + i), lean = 0.3 * U(60 + i), w = 0.035, lx = Math.cos(a) * lean, lz = Math.sin(a) * lean;
        const p = [x - w, -0.05, z], q = [x + w, -0.05, z], m = [x + lx * 0.4 - w, h * 0.6, z + lz * 0.4], n = [x + lx * 0.4 + w, h * 0.6, z + lz * 0.4], e = [x + lx, h, z + lz];
        for (const [a1, b1, c1, k] of [[p, q, m, [0.5, 0.5, 1]], [q, n, m, [0.5, 1, 1]], [m, n, e, [1, 1, 1.5]]]) { B.tri(a1, b1, c1, ...k); B.tri(a1, c1, b1, k[0], k[2], k[1]); }
    }
    return B.geometry();
}
// kind: its shape, which colours it may have (of FLOOR.coral), how wide against its height, and how often among the coral
const KINDS = [
    { make: () => boulder(11), colours: [0, 5, 3, 0, 4], wide: 1.5, share: 0.34 },
    { make: () => table(23), colours: [1, 0, 5, 4], wide: 1.6, share: 0.14 },
    { make: () => branching(37), colours: [2, 4, 5, 0], wide: 1.5, share: 0.34 },
    { make: () => fan(41), colours: [2, 4], wide: 1, share: 0.16 },
    { make: () => tuft(53), colours: null, wide: 1.1, share: 0 },   // (sea grass)
];
const MAX = [2200, 1100, 2200, 1100, 2600];

const farU = uniform(200), atU = uniform(new THREE.Vector2());
let meshes = null;
function make() {
    meshes = KINDS.map((K, k) => {
        const base = K.make(), g = new THREE.InstancedBufferGeometry();
        for (const n of ["position", "normal", "aShade"]) g.setAttribute(n, base.getAttribute(n));
        // aAt: where its foot is (the home frame); aSize: width, height, turn; aTint: its colour
        const at = new THREE.InstancedBufferAttribute(new Float32Array(MAX[k] * 3), 3), size = new THREE.InstancedBufferAttribute(new Float32Array(MAX[k] * 3), 3), tint = new THREE.InstancedBufferAttribute(new Float32Array(MAX[k] * 3), 3);
        g.setAttribute("aAt", at); g.setAttribute("aSize", size); g.setAttribute("aTint", tint); g.instanceCount = 0;
        const m = new THREE.MeshStandardNodeMaterial({ metalness: 0, roughness: 0.95 });
        const A = attribute("aAt", "vec3"), S = attribute("aSize", "vec3"), c = cos(S.z), s = sin(S.z), turn = v => vec3(v.x.mul(c).sub(v.z.mul(s)), v.y, v.x.mul(s).add(v.z.mul(c)));
        const d = length(A.xz.sub(cameraPosition.xz)), grow = smoothstep(farU, farU.mul(0.6), d), P = positionGeometry;
        // (the water's surface bends what one sees: it wavers, more the deeper; grass leans with the swell)
        const t = seaU.uTime, deep = A.y.negate().max(0), waver = vec3(sin(t.mul(1.7).add(A.x.mul(0.9)).add(P.y.mul(3))), 0, cos(t.mul(1.3).add(A.z.mul(0.8)).add(P.x.mul(3)))).mul(deep.mul(CLEAR.wobble * 0.25)).mul(P.y.add(0.3));
        const sway = K.colours ? vec3(0) : vec3(sin(t.mul(1.25).add(A.x.mul(0.31))), 0, sin(t.mul(1.1).add(A.z.mul(0.27)))).mul(P.y.mul(P.y).mul(0.18));
        m.positionNode = turn(P.add(sway).mul(vec3(S.x, S.y, S.x))).mul(grow).add(waver.mul(grow)).add(A);
        m.normalNode = normalize(cameraViewMatrix.mul(vec4(turn(normalize(normalGeometry.div(vec3(S.x, S.y, S.x)))), 0)).xyz);
        // (the light on their tops)
        const skin = attribute("aTint", "vec3").mul(attribute("aShade", "float")).mul(P.y.clamp(0, 1).mul(0.7).add(0.75));
        m.colorNode = vec4(skin, 1);
        sunkLight(m, skin, positionWorld);
        m.afterLight = lit => underWater(lit, positionWorld);
        m.side = K.colours ? THREE.FrontSide : THREE.DoubleSide;
        const me = new THREE.Mesh(g, m); me.name = "reef heads " + k; me.frustumCulled = false; me.receiveShadow = true; me.visible = false;
        me.userData.at = [at, size, tint];
        scene.add(me);
        return me;
    });
}

// ----- where they stand: by squares of HEADS.cell m, worked out once -----
const cells = new Map();
const noise = (u, v, out) => noiseTex.userData.at(u, v, out);
function cellOf(isle, ci, cj) {
    const key = isle.key + ":" + ci + ":" + cj;
    let c = cells.get(key);
    if (c) return c;
    c = KINDS.map(() => []);
    const R = isle.D.reef, step = HEADS.every, n = Math.round(HEADS.cell / step), side = HEADS.cell / n, g = isle.C.ground;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
        const h = hash2(ci * n + i, cj * n + j, 8017), U = k => u01(hash2(h, k, 8019));
        const x = (ci * n + i + U(1)) * side, z = (cj * n + j + U(2)) * side;
        // (the noise first, at a depth where all grows: the ground is dear to ask for)
        const coral = coralAt(R, noise, x, z, 2.2), grass = grassAt(R, noise, x, z, 3.2);
        if (coral < 0.35 && grass < 0.35) continue;
        const y = g(x, z), d = -y;
        let kind = 4, tall, colour;
        if (U(3) < coralAt(R, noise, x, z, d) * 0.9) {
            let p = U(4); kind = 0; while (kind < 3 && p > KINDS[kind].share) p -= KINDS[kind++].share;
            const list = KINDS[kind].colours; colour = FLOOR.coral[list[(U(5) * list.length) | 0]];
            tall = Math.min(HEADS.tall, d - HEADS.under) * (0.35 + 0.65 * U(6));
        } else if (U(7) < grassAt(R, noise, x, z, d)) { colour = FLOOR.grass; tall = 0.35 + 0.35 * U(6); }
        else continue;
        if (tall < 0.18) continue;
        const wide = Math.max(tall, 0.5) * KINDS[kind].wide * (0.85 + 0.75 * U(8)), lit = 0.8 + 0.5 * U(9);
        c[kind].push([isle.X + x, y, isle.Z + z, wide, tall, U(10) * TAU, colour[0] * lit, colour[1] * lit, colour[2] * lit]);
    }
    cells.set(key, c);
    if (cells.size > 900) cells.delete(cells.keys().next().value);
    return c;
}

// once a frame (world/epicland.js): isle, the island with a reef near the camera, or null; cam in the home frame
let last = "", waiting = 0;
export function reefFrame(isle, cam) {
    const far = HEADS.far[tier()] || 0;
    if (!isle || !far || cam.y > far) { if (meshes) for (const m of meshes) m.visible = false; last = ""; return; }
    if (!meshes) make();
    // (higher up the far edge comes in with the height: from there they are too small to tell from the floor's picture)
    farU.value = Math.sqrt(far * far - cam.y * cam.y * 0.6);
    for (const m of meshes) m.visible = true;
    const x = cam.x - isle.X, z = cam.z - isle.Z, C = HEADS.cell, key = isle.key + far + ":" + Math.round(x / 12) + ":" + Math.round(z / 12);
    if (key === last && !waiting) return;
    last = key;
    const list = [], reach = far + C;
    for (let cj = Math.floor((z - reach) / C); cj <= Math.floor((z + reach) / C); cj++) for (let ci = Math.floor((x - reach) / C); ci <= Math.floor((x + reach) / C); ci++) {
        const d = Math.hypot((ci + 0.5) * C - x, (cj + 0.5) * C - z); if (d < far + C * 0.71) list.push([d, ci, cj]);
    }
    list.sort((a, b) => a[0] - b[0]);
    // (a few new squares a frame, the nearest first: the far ones are next to nothing high anyway)
    let fresh = 8; waiting = 0;
    const count = KINDS.map(() => 0);
    for (const [, ci, cj] of list) {
        if (!cells.has(isle.key + ":" + ci + ":" + cj) && fresh-- <= 0) { waiting++; continue; }
        const c = cellOf(isle, ci, cj);
        c.forEach((L, k) => {
            const [at, size, tint] = meshes[k].userData.at;
            for (const e of L) {
                if (count[k] >= MAX[k]) break;
                const o = count[k]++ * 3;
                for (let q = 0; q < 3; q++) { at.array[o + q] = e[q]; size.array[o + q] = e[3 + q]; tint.array[o + q] = e[6 + q]; }
            }
        });
    }
    meshes.forEach((m, k) => { m.geometry.instanceCount = count[k]; for (const a of m.userData.at) { a.clearUpdateRanges(); a.addUpdateRange(0, Math.max(3, count[k] * 3)); a.needsUpdate = true; } });
}
export const reefInfo = () => ({ heads: meshes ? meshes.map(m => m.visible ? m.geometry.instanceCount : 0) : [], waiting });
