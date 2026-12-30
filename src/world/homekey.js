// Home Key as a home (numbers: data/homekey.js): the harbour, the north-east bay one takes off towards, and the small
// movements on and between them. The buildings, boats and trees are the islands' own models, given to world/scenery.js to
// place with the rest; the small things (paths, gardens, stalls, the games field, goats, washing, kites, gulls, a
// catamaran, wakes, the lamps) are made here, a few draws in all. Drawn only: nothing here moves the ground, a strip or
// anything that is flown into.
import * as THREE from "three";
import { attribute, instanceIndex, positionLocal, sin, uniform, vec3 } from "three/tsl";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { CATAMARAN, FIELD, GARDENS, GROVES, HOUSES, ISLAND, KITES, MOORED, PADDOCK, PATHS, PIERS, SHORE_THINGS, STALLS, TRAWLER, WASHING } from "../data/homekey.js";
import { datan2, dcos, dsin, hypot, rng } from "./dmath.js";
import { landH } from "./islands.js";
import { PLANT_NAMES, PLANT_TOPS, inApproach } from "./scatter.js";
import { landLift } from "./scanground.js";
import { atHome } from "./origin.js";
import { scene } from "../render/graphics.js";
import { tierOf } from "../render/tier.js";

const TAU = Math.PI * 2;
export const isHome = is => !is.epic && !is.gen && is.n === ISLAND;
// (a model's front is its +z: the yaw that turns it to look along (dx, dz))
const yawTo = (dx, dz) => datan2(dx, dz);
const groundY = (is, x, z) => landH(is, x, z) + landLift(is, x, z);

// ---------- what world/scenery.js places with the island ----------
// where its own scattered plants and rocks stay out of
export const homeKeep = () => [
    ...HOUSES.map(([, x, z]) => ({ x, z, r: 9 })), ...GARDENS.map(([x, z, l, w]) => ({ x, z, r: Math.max(l, w) * 0.65 })), ...STALLS.map(([x, z]) => ({ x, z, r: 6 })),
    { x: FIELD.at[0], z: FIELD.at[1], r: FIELD.long * 0.62 }, { x: PADDOCK.at[0], z: PADDOCK.at[1], r: PADDOCK.r + 2 },
    ...PATHS.flatMap(P => walk(P, 5).map(([x, z]) => ({ x, z, r: 2.6 }))),
];
// add(model, x, y, z, yaw); boat(model, x, z, yaw, ph) returns the boat, which may then be sailed
export function homeDress(is, plants, add, boat) {
    for (const [model, x, z, dx, dz] of HOUSES) add(model, x, Math.max(-0.2, groundY(is, x, z)) - 0.1, z, yawTo(dx, dz));
    for (const [model, x, z, dx, dz] of PIERS) add(model, x, 0, z, yawTo(dx, dz));
    for (const [model, x, z, dx, dz] of SHORE_THINGS) add(model, x, Math.max(0.1, groundY(is, x, z)) - 0.05, z, yawTo(dx, dz));
    MOORED.forEach(([model, x, z, dx, dz], i) => boat(model, x, z, yawTo(dx, dz), i * 1.7));
    H.trawler = boat("fishing_boat", TRAWLER.at[0] + TRAWLER.r, TRAWLER.at[1], 0, 0.4);
    // the groves: palms along the water, blossom inland, woods up the bare hills; none under an approach
    const r = rng(0x40e5);
    for (const G of GROVES) for (let i = 0, n = 0; i < G.n * 4 && n < G.n; i++) {
        const a = r() * TAU, d = Math.sqrt(r()) * G.r, x = G.at[0] + dcos(a) * d, z = G.at[1] + dsin(a) * d, name = G.trees[Math.floor(r() * G.trees.length)];
        const s = 0.7 + r() * 0.5, yaw = r() * TAU, tint = r(), keep = r(), h = landH(is, x, z);
        if (h < 1.1 || (!G.hill && h > 14) || inApproach(is, x, z, h + PLANT_TOPS[name] * s)) continue;
        // (on a hill: not on the faces too steep to hold a tree)
        if (G.hill && hypot(landH(is, x + 3, z) - landH(is, x - 3, z), landH(is, x, z + 3) - landH(is, x, z - 3)) > 7.5) continue;
        plants.x.push(x); plants.y.push(h - 0.15); plants.z.push(z); plants.s.push(s); plants.yaw.push(yaw); plants.lx.push(0); plants.lz.push(0);
        plants.kind.push(PLANT_NAMES.indexOf(name)); plants.keep.push(keep); plants.tint.push(tint); if (plants.rule) plants.rule.push(0); n++;
    }
    build(is);
}
export function homeDrop() {
    if (!H.group) return;
    scene.remove(H.group);
    H.group.traverse(o => { if (o.geometry) o.geometry.dispose(); });
    H.group = null; H.trawler = null;
}

// points every `step` m along a line of [x, z]
function walk(P, step) {
    const out = [];
    for (let i = 0; i + 1 < P.length; i++) {
        const [x0, z0] = P[i], [x1, z1] = P[i + 1], n = Math.max(1, Math.ceil(hypot(x1 - x0, z1 - z0) / step));
        for (let k = i ? 1 : 0; k <= n; k++) out.push([x0 + (x1 - x0) * k / n, z0 + (z1 - z0) * k / n]);
    }
    return out;
}

// ---------- the small things, made here ----------
const H = { group: null, trawler: null, t: uniform(0) };
const _c = new THREE.Color(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
// a coloured copy of geometry g placed by matrix m; flex: how much each vertex moves in the wind
function part(g, colour, m, flex = null) {
    const G = g.index ? g.toNonIndexed() : g.clone(), n = G.attributes.position.count, col = new Float32Array(n * 3), f = new Float32Array(n);
    _c.set(colour).convertSRGBToLinear();
    for (let i = 0; i < n; i++) { _c.toArray(col, i * 3); if (flex) f[i] = flex(G.attributes.position.getX(i), G.attributes.position.getY(i), G.attributes.position.getZ(i)); }
    G.deleteAttribute("uv");
    G.setAttribute("color", new THREE.BufferAttribute(col, 3)); G.setAttribute("aFlex", new THREE.BufferAttribute(f, 1));
    G.applyMatrix4(m);
    return G;
}
const at = (x, y, z, yaw = 0, sx = 1, sy = 1, sz = 1) => new THREE.Matrix4().compose(_p.set(x, y, z), _q.setFromAxisAngle(Y, yaw), _s.set(sx, sy, sz)).clone();
// a box w × h × d standing at (x, y, z) of a frame M
const box = (out, M, w, h, d, x, y, z, colour, yaw = 0) => out.push(part(new THREE.BoxGeometry(w, h, d), colour, M.clone().multiply(at(x, y + h / 2, z, yaw))));
function material({ flutter = 0, side = THREE.FrontSide, gulls = false } = {}) {
    const m = new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.85, metalness: 0, side });
    if (flutter) {
        const f = attribute("aFlex", "float"), w = H.t.mul(5.5).add(positionLocal.x.mul(0.9)).add(positionLocal.z.mul(0.7));
        m.positionNode = positionLocal.add(vec3(sin(w).mul(0.6), sin(w.mul(1.7)).mul(0.25), sin(w.add(1.6))).mul(f.mul(flutter)));
    }
    if (gulls) m.positionNode = positionLocal.add(vec3(0, sin(H.t.mul(8.5).add(instanceIndex.toFloat().mul(1.9))).mul(attribute("aFlex", "float")).mul(0.55), 0));
    return m;
}
function mesh(list, mat, cast = true) {
    const me = new THREE.Mesh(mergeGeometries(list), mat);
    for (const g of list) g.dispose();
    me.castShadow = cast; me.receiveShadow = true;
    H.group.add(me);
    return me;
}
function build(is) {
    homeDropKeepBoat();
    H.group = new THREE.Group(); H.group.name = "home key"; scene.add(H.group);
    const still = [], cloth = [], r = rng(0x51a7), y = (x, z) => groundY(is, x, z), low = !!tierOf({ high: false, balanced: true }, "life");
    // paths: a ribbon of trodden sand laid on the ground
    for (const P of PATHS) {
        const L = walk(P, 3), pos = [];
        const edge = i => { const [x, z] = L[i], [ax, az] = L[Math.max(0, i - 1)], [bx, bz] = L[Math.min(L.length - 1, i + 1)], l = hypot(bx - ax, bz - az) || 1, nx = -(bz - az) / l * 1.3, nz = (bx - ax) / l * 1.3; return [[x + nx, y(x + nx, z + nz) + 0.09, z + nz], [x - nx, y(x - nx, z - nz) + 0.09, z - nz]]; };
        for (let i = 0; i + 1 < L.length; i++) { const [a, b] = edge(i), [c, d] = edge(i + 1); pos.push(...a, ...c, ...b, ...b, ...c, ...d); }
        const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
        for (let i = 0, n = g.attributes.normal; i < n.count; i++) n.setXYZ(i, 0, 1, 0);
        still.push(part(g, "#c9b183", new THREE.Matrix4()));
    }
    // flower gardens: dug beds with rows of blooms and a low fence
    const BLOOM = ["#e8455a", "#f5c33b", "#f08bd0", "#ffffff", "#8a62d8", "#ff7a2f"];
    for (const [x, z, l, w, h] of GARDENS) {
        const M = at(x, y(x, z), z, h);
        box(still, M, l, 0.14, w, 0, -0.04, 0, "#6e4a30");
        for (let row = 0; row < 5; row++) for (let i = 0; i < l * 1.6; i++) {
            const px = -l / 2 + 0.5 + i * 0.62, pz = -w / 2 + 0.6 + row * (w - 1.2) / 4;
            if (px > l / 2 - 0.4) break;
            box(still, M, 0.3, 0.22, 0.3, px, 0.08, pz + (r() - 0.5) * 0.2, "#3f7a32");
            box(still, M, 0.34, 0.16, 0.34, px + (r() - 0.5) * 0.1, 0.3, pz + (r() - 0.5) * 0.2, BLOOM[(row + (r() < 0.15 ? 1 : 0)) % BLOOM.length], r() * 3);
        }
        for (let i = -l / 2; i <= l / 2; i += 1.4) for (const s of [-1, 1]) box(still, M, 0.12, 0.7, 0.12, i, 0, s * (w / 2 + 0.3), "#d9cdb4");
        for (const s of [-1, 1]) box(still, M, l, 0.08, 0.06, 0, 0.5, s * (w / 2 + 0.3), "#d9cdb4");
    }
    // the market's stalls: four posts, a striped roof, a table of fruit
    const ROOF = ["#d9463c", "#2f7fc4", "#e7a52c", "#2f9a6a"];
    STALLS.forEach(([x, z, h], k) => {
        const M = at(x, y(x, z), z, h);
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(still, M, 0.16, 2.3, 0.16, sx * 2, 0, sz * 1.4, "#7a5a3a");
        for (let i = 0; i < 8; i++) box(still, M, 0.56, 0.12, 3.4, -1.96 + i * 0.56, 2.3 + 0.02 * (i % 2), 0, i % 2 ? "#f2ead8" : ROOF[k % ROOF.length]);
        box(still, M, 3.6, 0.12, 1.2, 0, 0.9, 0.5, "#9b7447");
        for (let i = 0; i < 9; i++) box(still, M, 0.3, 0.25, 0.3, -1.6 + i * 0.4, 1.02, 0.5 + (r() - 0.5) * 0.5, BLOOM[i % 3 === 0 ? 0 : i % 3 === 1 ? 1 : 5]);
        box(still, M, 0.9, 0.7, 0.7, -1.3, 0, -0.7, "#8a6a42"); box(still, M, 0.7, 0.55, 0.7, 1.4, 0, -0.8, "#8a6a42");
    });
    // the games field: mown ground, its lines, two goals
    {
        const [x, z] = FIELD.at, M = at(x, y(x, z), z, FIELD.hdg), w = FIELD.wide, l = FIELD.long;
        for (let i = 0; i < 8; i++) box(still, M, w, 0.04, l / 8, 0, 0.02, -l / 2 + l / 16 + i * l / 8, i % 2 ? "#4f8a2e" : "#5c9a35");
        for (const s of [-1, 1]) { box(still, M, 0.3, 0.03, l, s * (w / 2 - 0.5), 0.07, 0, "#f4f4ee"); box(still, M, w - 1, 0.03, 0.3, 0, 0.07, s * (l / 2 - 0.5), "#f4f4ee"); }
        box(still, M, w - 1, 0.03, 0.3, 0, 0.07, 0, "#f4f4ee");
        for (let i = 0; i < 24; i++) box(still, M, 1.1, 0.03, 0.25, dsin(i / 24 * TAU) * 5, 0.07, dcos(i / 24 * TAU) * 5, "#f4f4ee", i / 24 * TAU);
        for (const s of [-1, 1]) {
            for (const sx of [-1, 1]) box(still, M, 0.22, 2.4, 0.22, sx * 3.6, 0, s * (l / 2 - 0.6), "#ffffff");
            box(still, M, 7.4, 0.22, 0.22, 0, 2.3, s * (l / 2 - 0.6), "#ffffff");
        }
        // two sides' worth of children in their shirts
        for (let i = 0; i < 10; i++) {
            const px = (r() - 0.5) * (w - 6), pz = (r() - 0.5) * (l - 8), shirt = i < 5 ? "#e8382f" : "#2f66d8";
            box(still, M, 0.34, 0.55, 0.22, px, 0, pz, "#3a2d24"); box(still, M, 0.56, 0.62, 0.32, px, 0.55, pz, shirt); box(still, M, 0.34, 0.34, 0.34, px, 1.17, pz, "#a8714a");
        }
    }
    // the paddock's fence
    {
        const [x, z] = PADDOCK.at, R = PADDOCK.r;
        for (let i = 0; i < 40; i++) {
            const a = i / 40 * TAU, b = (i + 1) / 40 * TAU, px = x + dcos(a) * R, pz = z + dsin(a) * R, qx = x + dcos(b) * R, qz = z + dsin(b) * R, M = at(px, y(px, pz), pz, yawTo(qx - px, qz - pz));
            box(still, M, 0.22, 1.3, 0.22, 0, 0, 0, "#8a6b47");
            if (i) for (const h of [0.55, 1.05]) box(still, M, 0.09, 0.09, hypot(qx - px, qz - pz), 0, h, hypot(qx - px, qz - pz) / 2, "#a98a62");
        }
    }
    // washing on lines: two posts, the line, and the clothes, which stir
    const WASH = ["#ffffff", "#e8455a", "#2f8fd0", "#f5c33b", "#ffffff", "#3fae7a"];
    WASHING.forEach(([x, z, h], k) => {
        const M = at(x, y(x, z), z, h);
        for (const s of [-1, 1]) box(still, M, 0.18, 2.7, 0.18, s * 4.2, 0, 0, "#7a5a3a");
        box(still, M, 8.4, 0.05, 0.05, 0, 2.55, 0, "#d8d2c4");
        for (let i = 0; i < 6; i++) {
            const g = new THREE.PlaneGeometry(0.9 + r() * 0.35, 1.1 + r() * 0.5, 2, 4), tall = g.parameters.height;
            cloth.push(part(g, WASH[(i + k) % WASH.length], M.clone().multiply(at(-3.3 + i * 1.32, 2.55 - tall / 2, 0)), (px, py) => (tall / 2 - py) / tall));
        }
    });
    mesh(still, material());
    mesh(cloth, material({ flutter: 0.35, side: THREE.DoubleSide }), false);
    // goats in the paddock
    {
        const g = [], M = new THREE.Matrix4();
        box(g, M, 0.5, 0.55, 1.1, 0, 0.55, 0, "#ffffff"); box(g, M, 0.34, 0.38, 0.45, 0, 1.0, 0.68, "#ffffff"); box(g, M, 0.3, 0.16, 0.2, 0, 1.0, 0.95, "#8a7a66");
        for (const sx of [-1, 1]) { box(g, M, 0.06, 0.28, 0.06, sx * 0.1, 1.36, 0.58, "#cbbda0"); for (const sz of [-1, 1]) box(g, M, 0.13, 0.58, 0.13, sx * 0.17, 0, sz * 0.38, "#6a5a48"); }
        const n = low ? PADDOCK.goatsLow : PADDOCK.goats, me = new THREE.InstancedMesh(mergeGeometries(g), material(), n);
        for (const q of g) q.dispose();
        const goats = Array.from({ length: n }, (_, i) => ({ a: r() * TAU, d: 3 + r() * (PADDOCK.r - 6), ph: r() * TAU, s: 1.15 + r() * 0.35 }));
        goats.forEach((q, i) => me.setColorAt(i, _c.set(["#f2ede2", "#c99a6a", "#8a6a50", "#e8e0d0"][i % 4]).convertSRGBToLinear()));
        me.castShadow = me.receiveShadow = true; me.frustumCulled = false; H.group.add(me);
        H.goats = { me, goats, y: y(PADDOCK.at[0], PADDOCK.at[1]) };
    }
    // kites: a diamond with its tail, on a string from whoever holds it
    H.kites = KITES.map(([x, z, high, size], i) => {
        const g = [], M = new THREE.Matrix4(), col = ["#ff4d3d", "#ffd23b", "#35b8ff", "#ff6fd0", "#57d26a"][i % 5];
        const tri = (a, b, c, colour) => { const t = new THREE.BufferGeometry(); t.setAttribute("position", new THREE.Float32BufferAttribute([...a, ...b, ...c], 3)); t.computeVertexNormals(); g.push(part(t, colour, M)); };
        tri([0, 0.62, 0], [-0.5, 0.1, 0.06], [0, 0.1, 0.1], col); tri([0, 0.62, 0], [0, 0.1, 0.1], [0.5, 0.1, 0.06], "#ffffff");
        tri([-0.5, 0.1, 0.06], [0, -0.62, 0], [0, 0.1, 0.1], "#ffffff"); tri([0, 0.1, 0.1], [0, -0.62, 0], [0.5, 0.1, 0.06], col);
        for (let k = 0; k < 7; k++) { const t = new THREE.PlaneGeometry(0.2, 0.09); g.push(part(t, k % 2 ? col : "#ffffff", at(dsin(k * 1.3) * 0.12, -0.75 - k * 0.24, 0), () => 0.1 + k * 0.12)); }
        const me = mesh(g, material({ flutter: 0.22, side: THREE.DoubleSide }), false);
        me.scale.setScalar(size);
        const line = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1, 3, 1, true).translate(0, 0.5, 0), new THREE.MeshBasicMaterial({ color: "#e8e4da" }));
        H.group.add(line);
        return { me, line, x, z, y: y(x, z), high, ph: i * 2.1 };
    });
    // the gulls behind the fishing boat
    {
        const g = [], tri = (a, b, c, colour) => { const t = new THREE.BufferGeometry(); t.setAttribute("position", new THREE.Float32BufferAttribute([...a, ...b, ...c], 3)); t.computeVertexNormals(); for (let i = 0; i < 3; i++) t.attributes.normal.setXYZ(i, 0, 1, 0); g.push(part(t, colour, new THREE.Matrix4(), x => Math.abs(x))); };
        tri([0, 0.02, 0.36], [-0.1, 0, 0], [0.1, 0, 0], "#f4f4f0"); tri([-0.1, 0, 0], [0, 0.01, -0.36], [0.1, 0, 0], "#f4f4f0");
        for (const s of [-1, 1]) { tri([s * 0.07, 0.01, 0.12], [s * 0.62, 0.02, 0.02], [s * 0.07, 0.01, -0.08], "#eef0f0"); tri([s * 0.62, 0.02, 0.02], [s * 1.05, 0.01, -0.12], [s * 0.3, 0.02, -0.06], "#5a5e66"); }
        const n = low ? TRAWLER.gullsLow : TRAWLER.gulls, me = new THREE.InstancedMesh(mergeGeometries(g), material({ gulls: true, side: THREE.DoubleSide }), n);
        for (const q of g) q.dispose();
        me.frustumCulled = false; H.group.add(me);
        H.gulls = { me, list: Array.from({ length: n }, () => ({ back: 4 + r() * r() * 55, off: (r() - 0.5) * 18, high: 3 + r() * 13, ph: r() * TAU, w: 0.5 + r() * 0.9, s: 1.3 + r() * 0.7 })) };
    }
    // the catamaran under sail
    {
        const g = [], M = new THREE.Matrix4();
        for (const s of [-1, 1]) { box(g, M, 0.8, 0.9, 8.6, s * 1.9, -0.25, 0, "#f6f4ee"); box(g, M, 0.5, 0.6, 1.6, s * 1.9, -0.05, 4.9, "#f6f4ee"); box(g, M, 0.82, 0.18, 8.6, s * 1.9, 0.35, 0, "#1f6fb5"); }
        box(g, M, 4.2, 0.16, 4.6, 0, 0.65, -0.6, "#caa571");
        box(g, M, 0.18, 10.5, 0.18, 0, 0.8, 0.6, "#dcdcdc");
        const sail = (pts, colour) => { const t = new THREE.BufferGeometry(); t.setAttribute("position", new THREE.Float32BufferAttribute(pts.flat(), 3)); t.computeVertexNormals(); g.push(part(t, colour, M)); };
        sail([[0.05, 11.2, 0.5], [0.45, 2, -4.2], [0.05, 2, 0.5]], "#fff8ea"); sail([[0.05, 8.2, 0.6], [0.05, 1.2, 0.7], [0.35, 1.3, 4.8]], "#f26a3c");
        H.cat = mesh(g, material({ side: THREE.DoubleSide }));
    }
    // wakes: a widening trail of foam behind the two under way
    H.wakes = [TRAWLER, CATAMARAN].map(W => {
        const N = 40, g = new THREE.BufferGeometry(), pos = new Float32Array(N * 6), col = new Float32Array(N * 8), idx = [];
        for (let i = 0; i < N; i++) { const a = 0.75 * (1 - i / (N - 1)) * Math.min(1, i / 3 + 0.3); for (let s = 0; s < 2; s++) col.set([0.85, 0.92, 0.95, a], (i * 2 + s) * 4); if (i) idx.push(i * 2 - 2, i * 2, i * 2 - 1, i * 2 - 1, i * 2, i * 2 + 1); }
        g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.BufferAttribute(col, 4)); g.setIndex(idx);
        const me = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
        me.frustumCulled = false; H.group.add(me);
        return { W, me, N, pos };
    });
    // the lighthouse's lamp, turning, and the tower's red light, winking
    {
        const beam = new THREE.ConeGeometry(3.2, 70, 10, 1, true).rotateX(-Math.PI / 2).translate(0, 0, 35), both = mergeGeometries([beam, beam.clone().rotateY(Math.PI)]);
        const [, x, z] = SHORE_THINGS.find(s => s[0] === "lighthouse");
        H.beam = new THREE.Mesh(both, new THREE.MeshBasicMaterial({ color: "#fff1c0", transparent: true, opacity: 0.09, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
        H.beam.position.set(x, y(x, z) + 17.2, z); H.group.add(H.beam);
        const rw = is.rw, tx = rw.x + rw.dx * 16 + rw.dz * 66, tz = rw.z + rw.dz * 16 - rw.dx * 66;
        H.blink = new THREE.Mesh(new THREE.SphereGeometry(0.55, 8, 6), new THREE.MeshBasicMaterial({ color: "#ff3b28", toneMapped: false }));
        H.blink.position.set(tx, y(tx, tz) + 18.2, tz); H.group.add(H.blink);
    }
}
// (building again, when the island's scenery is placed anew: the trawler just asked for stays)
function homeDropKeepBoat() { const t = H.trawler; homeDrop(); H.trawler = t; }

// round a circle of W at its speed: where it is at t, and the way it heads
function sailing(W, t) {
    const a = t * W.speed / W.r, x = W.at[0] + Math.cos(a) * W.r, z = W.at[1] + Math.sin(a) * W.r;
    return { x, z, dx: -Math.sin(a), dz: Math.cos(a), a };
}
// every frame (world/scenery.js); t: seconds
export function homeFrame(cam, t) {
    if (!H.group) return;
    H.group.visible = atHome() && cam.x * cam.x + cam.z * cam.z < 6000 * 6000;
    const T = sailing(TRAWLER, t);
    // (the boat itself is a prop: the scenery bobs it where this says)
    if (H.trawler) { H.trawler.x = T.x; H.trawler.z = T.z; H.trawler.yaw = Math.atan2(T.dx, T.dz); }
    if (!H.group.visible) return;
    H.t.value = t % 1000;
    const C = sailing(CATAMARAN, t);
    H.cat.position.set(C.x, Math.sin(t * 0.9) * 0.1, C.z); H.cat.rotation.set(0, Math.atan2(C.dx, C.dz), Math.sin(t * 0.7) * 0.03 - 0.05);
    for (const w of H.wakes) {
        for (let i = 0; i < w.N; i++) {
            const p = sailing(w.W, t - (i * 2.6 + 4) / w.W.speed), half = 0.7 + i * 0.13;
            w.pos.set([p.x - p.dz * half, 0.22, p.z + p.dx * half, p.x + p.dz * half, 0.22, p.z - p.dx * half], i * 6);
        }
        w.me.geometry.attributes.position.needsUpdate = true;
    }
    H.gulls.list.forEach((g, i) => {
        const p = sailing(TRAWLER, t - g.back / TRAWLER.speed), sway = Math.sin(t * g.w + g.ph), off = g.off + sway * 6;
        _q.setFromEuler(new THREE.Euler(Math.sin(t * g.w * 1.7 + g.ph) * 0.2, Math.atan2(p.dx, p.dz) + Math.cos(t * g.w + g.ph) * 0.8, -sway * 0.5, "YXZ"));
        _m.compose(_p.set(p.x - p.dz * off, g.high + Math.sin(t * g.w * 1.3 + g.ph * 2) * 2.2, p.z + p.dx * off), _q, _s.setScalar(g.s));
        H.gulls.me.setMatrixAt(i, _m);
    });
    H.gulls.me.instanceMatrix.needsUpdate = true;
    const [px, pz] = PADDOCK.at;
    H.goats.goats.forEach((g, i) => {
        // (a few steps round, a stop to graze, on again)
        const s = t * 0.07 + g.ph, a = g.a + Math.floor(s) * 0.5 + Math.min(1, (s % 1) * 2.5) * 0.5, x = px + Math.cos(a) * g.d, z = pz + Math.sin(a) * g.d;
        _m.compose(_p.set(x, H.goats.y, z), _q.setFromAxisAngle(Y, Math.atan2(-Math.sin(a), Math.cos(a)) + Math.sin(g.ph * 5) * 0.6), _s.setScalar(g.s));
        H.goats.me.setMatrixAt(i, _m);
    });
    H.goats.me.instanceMatrix.needsUpdate = true;
    for (const k of H.kites) {
        const x = k.x + Math.sin(t * 0.43 + k.ph) * 5 + 7, z = k.z + Math.sin(t * 0.31 + k.ph * 2) * 5, h = k.y + k.high + Math.sin(t * 0.9 + k.ph) * 1.8;
        k.me.position.set(x, h, z); k.me.rotation.set(-0.3, 1.1 + Math.sin(t * 0.7 + k.ph) * 0.3, Math.sin(t * 1.1 + k.ph) * 0.22);
        _p.set(x - k.x, h - k.y - 1.3, z - k.z);
        k.line.position.set(k.x, k.y + 1.3, k.z); k.line.scale.set(1, _p.length(), 1); k.line.quaternion.setFromUnitVectors(Y, _p.normalize());
    }
    H.beam.rotation.y = t * 0.9;
    H.blink.visible = t % 1.6 < 0.35;
}
