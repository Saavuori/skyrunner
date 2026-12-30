import * as THREE from "three";
import { attribute, texture, varying, vec3, vec4, positionWorld } from "three/tsl";
import { COLONIES } from "../data/icelife.js";
import { lightAt, tallHaze } from "../world/epicland.js";
import { fbm, vnoise } from "../world/dmath.js";
import { seaRing, noiseTex } from "../render/sea.js";
import { tier } from "../render/tier.js";
import { creaturesFrame, dropCreatures, makeCreatures } from "./creatures.js";
import { makeColony } from "./colony.js";
import { lureSea, seaHeight } from "./opensea.js";
import { puff } from "./seaspray.js";

// ---------- an island's penguins, in the world ----------
// A view of its own beside the island's great animals (src/life/creatures.js draws both): the colony (src/life/colony.js,
// src/data/icelife.js), the stained snow they stand on, the floe the smaller crowd has, and the splashes as they go in.
// Nothing is fetched until the island is near (creatures TIERS.wake).
const EVERY = 4;      // m: the grid the ground is known on
function groundOf(C) {
    const cells = new Map(), at = (i, j) => { const k = i * 100003 + j; let h = cells.get(k); if (h === undefined) cells.set(k, h = C.ground(i * EVERY, j * EVERY)); return h; };
    return (x, z) => { const u = x / EVERY, v = z / EVERY, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j; return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b; };
}

export function makeIceLife(V) {
    const spec = COLONIES[V.isle.key]; if (!spec) return null;
    const P = { isle: { key: V.isle.key, X: V.isle.X, Z: V.isle.Z, D: { herds: [1], R: V.isle.D.R, seed: V.isle.D.seed } }, group: V.group, U: V.U, near: 1e9, flat: true, dead: false, creatures: null, ice: [] };
    const X = V.isle.X, Z = V.isle.Z, ground = groundOf(V.isle.C);
    P.ground = ground; P.todo = [];
    for (const g of spec.groups) if (!g.floe) for (let x = g.x - g.rx * 2.4; x <= g.x + g.rx * 2.4; x += EVERY) for (let z = g.z - g.rz * 2; z <= g.z + g.rz * 2; z += EVERY) P.todo.push([x, z]);
    P.make = art => {
        const W = makeColony(art, { ground, sea: (x, z) => seaHeight(x + X, z + Z) }, spec, { tier: tier() === "low" ? "low" : "high" });
        P.ice = underfoot(V, W, ground, spec);
        return W;
    };
    P.heard = (v, W, eye, events) => splash(W, eye, events, X, Z);
    P.creatures = makeCreatures(P);
    return P;
}
export function iceLifeFrame(V, cam, dt) {
    const P = V.iceLife; if (!P) return;
    P.near = V.near;
    // (the ground under the crowds is looked up a few hundred places a frame, before it is wanted: making them then stops nothing)
    if (P.creatures.state === "far" && V.near < 5000) for (let n = 0; n < 250 && P.todo.length; n++) { const [x, z] = P.todo.pop(); P.ground(x, z); }
    creaturesFrame(P, cam, dt);
    const W = P.creatures.W;
    if (W && W.lure && W.lure !== P.lured) { P.lured = W.lure; lureSea(W.lure.x + P.isle.X, W.lure.z + P.isle.Z); }
}
export function dropIceLife(V) {
    const P = V.iceLife; if (!P) return;
    P.dead = true; dropCreatures(P);
    for (const me of P.ice) { V.group.remove(me); me.geometry.dispose(); me.material.dispose(); }
    V.iceLife = null;
}
// going in and coming out: white water, and a ring on the sea
let budget = 0, last = 0;
function splash(W, eye, events, X, Z) {
    budget = Math.min(10, budget + (W.t - last) * 45); last = W.t;
    for (const e of events) {
        const d = Math.hypot(e.x - eye.x, e.z - eye.z); if (d > 900 || budget < 1) continue;
        budget--;
        const big = e.kind === "splash", s = e.size / 1.8;
        puff(big ? 16 : 8, e.x + X, e.y + 0.1, e.z + Z, { v: [0, (big ? 6 : 4) * s, 0], out: (big ? 2.2 : 1.1) * s, wide: 0.5, size: (big ? 0.7 : 0.42) * s, grow: (big ? 1.2 : 0.6) * s, life: big ? 1.3 : 0.9, hold: 0.5, thick: 0.75, sea: e.y });
        if (big || e.kind === "in") seaRing(e.x + X, e.z + Z, big ? 0.9 : 0.5, big ? 1.8 : 1.1, big ? 0.9 : 0.5, 0.35);
    }
}

// how far (x, z) is from the strip's middle line
const offRun = (K, x, z) => { const dx = K.b[0] - K.a[0], dz = K.b[1] - K.a[1], u = Math.min(1, Math.max(0, ((x - K.a[0]) * dx + (z - K.a[1]) * dz) / (dx * dx + dz * dz))); return Math.hypot(x - K.a[0] - dx * u, z - K.a[1] - dz * u); };
// ---------- the snow under their feet, and the floe ----------
// Snow laid over the ground where the crowd stands, soft and ragged at its edge, trodden grey and stained warm where they
// are thickest and along their paths (from where they are when it is made). Vertex colours, their alpha the cover.
function underfoot(V, W, ground, spec) {
    const out = [], X = V.isle.X, Z = V.isle.Z, seed = spec.seed;
    const snow = [0.34, 0.41, 0.53], trod = [0.11, 0.10, 0.10], stain = [0.21, 0.13, 0.09], edge = [0.62, 0.76, 0.86];
    for (const g of W.groups) {
        // how thick the crowd is, on a 3 m grid
        const S = 3, thick = new Map(), key = (x, z) => Math.round(x / S) * 100003 + Math.round(z / S);
        const add = (x, z, v) => { for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) { const k = key(x + i * S, z + j * S); thick.set(k, (thick.get(k) || 0) + v * Math.exp(-(i * i + j * j) * 0.45)); } };
        for (const a of g.all) {
            add(a.x, a.z, 0.34);
            if (a.path) for (let u = 0; u <= 1; u += 0.1) add(a.path.p.x + (a.path.e.x - a.path.p.x) * u, a.path.p.z + (a.path.e.z - a.path.p.z) * u, 0.02);
        }
        const tint = (x, z) => {
            // (between the marks of the 3 m grid, or the patches would have steps)
            const i = Math.floor(x / S), j = Math.floor(z / S), u = x / S - i, v = z / S - j, at = (a, b) => thick.get(a * 100003 + b) || 0;
            const d = (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v, n = fbm(vnoise, x / 14, z / 14, { octaves: 3, seed }), m = fbm(vnoise, x / 7, z / 7, { octaves: 3, seed: seed + 5 });
            const t = Math.min(0.9, Math.max(0, (d * 0.85 - 0.1) * (0.6 + 0.9 * n))), r = Math.min(0.45, Math.max(0, (m - 0.5) * 2.2) * Math.min(1, d * 0.7));
            // (wind ripples and drifts in the snow: blue in the hollows)
            const fine = 0.80 + 0.22 * fbm(vnoise, x / 9, z / 3.5, { octaves: 3, seed: seed + 11 }) + 0.14 * vnoise(x / 1.7, z / 1.7, seed + 9);
            return [0, 1, 2].map(i => (snow[i] * (1 - t) + trod[i] * t) * (1 - r) * fine + stain[i] * r);
        };
        const pos = [], col = [], idx = [];
        if (g.floe) {
            // a slab of ice: a ragged top, sides down into the water
            const N = 44, rim = [];
            for (let k = 0; k < N; k++) { const a = k / N * Math.PI * 2, w = 1.06 + 0.26 * vnoise(k / 3.1, 3.7, seed) + 0.08 * vnoise(k / 1.1, 9.1, seed); rim.push([g.x + Math.sin(a) * g.rx * w, g.z + Math.cos(a) * g.rz * w]); }
            const put = (x, y, z, c) => { pos.push(x, y, z); col.push(...c, 1); return pos.length / 3 - 1; };
            const rings = [1, 0.8, 0.55, 0.28].map(s => rim.map(([x, z]) => { const px = g.x + (x - g.x) * s, pz = g.z + (z - g.z) * s; return put(px, g.floe - 0.02, pz, tint(px, pz)); }));
            const mid = put(g.x, g.floe - 0.02, g.z, tint(g.x, g.z));
            for (let r = 0; r < rings.length - 1; r++) for (let k = 0; k < N; k++) { const n = (k + 1) % N; idx.push(rings[r][k], rings[r][n], rings[r + 1][k], rings[r][n], rings[r + 1][n], rings[r + 1][k]); }
            for (let k = 0; k < N; k++) idx.push(rings[3][k], rings[3][(k + 1) % N], mid);
            const top = rim.map(([x, z]) => put(x, g.floe - 0.02, z, snow)), low = rim.map(([x, z]) => put(g.x + (x - g.x) * 1.04, -2.5, g.z + (z - g.z) * 1.04, edge));
            for (let k = 0; k < N; k++) { const n = (k + 1) % N; idx.push(top[k], low[k], top[n], top[n], low[k], low[n]); }
        } else {
            const C = 2.5, rx = g.rx * 2.3, rz = g.rz * 1.9, nx = Math.ceil(2 * rx / C), nz = Math.ceil(2 * rz / C);
            for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
                const x = g.x - rx + i * 2 * rx / nx, z = g.z - rz + j * 2 * rz / nz, h = ground(x, z);
                const q = Math.hypot((x - g.x) / g.rx, (z - g.z) / g.rz) + (fbm(vnoise, x / 16, z / 16, { octaves: 3, seed: seed + 2 }) - 0.5) * 1.3;
                // (a beach crowd's trodden ground runs along the water, not round a middle)
                const shore = () => { for (let d = 4; d <= 24; d += 4) if (ground(x - d, z) < 0.1 || ground(x + d, z) < 0.1) return Math.min(1, (28 - d) / 10); return 0; };
                const a = (g.stay ? Math.min(1, Math.max(0, (1.25 - Math.abs(z - g.z) / g.rz) / 0.3)) * shore() : Math.min(1, Math.max(0, (1.45 - q) / 0.45))) * Math.min(1, Math.max(0, (h - 0.15) / 0.7)) * Math.min(1, Math.max(0, (offRun(spec.keep, x, z) - spec.keep.off + 8) / 6));
                pos.push(x, Math.max(h, 0) + 0.16, z); col.push(...tint(x, z), a);
            }
            for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1; if (col[a * 4 + 3] || col[b * 4 + 3] || col[c * 4 + 3] || col[d * 4 + 3]) idx.push(a, c, b, b, c, d); }
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute("aCol", new THREE.Float32BufferAttribute(col, 4)); geo.setIndex(idx); geo.computeVertexNormals();
        const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.82, metalness: 0, transparent: !g.floe, depthWrite: !!g.floe, side: g.floe ? THREE.DoubleSide : THREE.FrontSide });
        if (!g.floe) { m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -4; }
        const c = attribute("aCol", "vec4"), grain = texture(noiseTex, positionWorld.xz.div(9)).r.mul(0.14).add(0.93);
        m.colorNode = vec4(c.rgb.mul(grain).mul(varying(lightAt(V.U, attribute("position", "vec3").xz.add(V.U.at)))), c.a);
        m.hazeNode = tallHaze;
        const me = new THREE.Mesh(geo, m); me.position.set(X, 0, Z); me.receiveShadow = true; me.renderOrder = g.floe ? 0 : 0.5; me.name = "colony ice " + g.id;
        V.group.add(me); out.push(me);
    }
    return out;
}
