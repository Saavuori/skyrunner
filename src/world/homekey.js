// Home Key as a home (numbers: data/homekey.js): the harbour, the north-east bay one takes off towards, and the small
// movements on and between them. The buildings, boats and trees are the islands' own models, given to world/scenery.js to
// place with the rest; the small things (paths, gardens, stalls, the games field, goats, washing, kites, gulls, a
// catamaran, wakes, the lamps) are made here, a few draws in all. Drawn only: nothing here moves the ground, a strip or
// anything that is flown into.
import * as THREE from "three";
import { attribute, instanceIndex, positionLocal, sin, uniform, vec3 } from "three/tsl";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { APRON, BAR, BEACHED, BOATS, CATAMARAN, FIELD, GARDENS, GROVES, HOUSES, ISLAND, KITES, LEAPERS, MOORED, PADDOCK, PATHS, PIERS, ROW, SHORE_THINGS, STALLS, SWIMMERS, TRAWLER, WASHING } from "../data/homekey.js";
import { datan2, dcos, dsin, hypot, rng } from "./dmath.js";
import { landH } from "./islands.js";
import { PLANT_NAMES, PLANT_TOPS, inApproach } from "./scatter.js";
import { landLift } from "./scanground.js";
import { atHome } from "./origin.js";
import { scene } from "../render/graphics.js";
import { tierOf } from "../render/tier.js";
import { seaRing } from "../render/sea.js";
import { parkedCopy, whenModel } from "../plane/aircraft.js";
import { st } from "../flight/physics.js";

const TAU = Math.PI * 2;
export const isHome = is => !is.epic && !is.gen && is.n === ISLAND;
// (a model's front is its +z: the yaw that turns it to look along (dx, dz))
const yawTo = (dx, dz) => datan2(dx, dz);
const groundY = (is, x, z) => landH(is, x, z) + landLift(is, x, z);

// the strip's own frame (data/homekey.js APRON): a along it, c to the left of take-off
const strip = (is, a, c) => [is.rw.x + is.rw.dx * a + is.rw.dz * c, is.rw.z + is.rw.dz * a - is.rw.dx * c];
// how far off the north shore one is at x: the first water going north, and `out` m on
function offShore(is, x, out) { let z = -340; while (z > -520 && landH(is, x, z) > -0.3) z -= 2; return z - out; }
const rowAt = is => ROW.x.map(x => [x, offShore(is, x, ROW.out)]);

// ---------- what world/scenery.js places with the island ----------
// where its own scattered plants and rocks stay out of
export const homeKeep = is => [
    ...[APRON.terminal, APRON.truck, ...APRON.parked, ...APRON.beds].map(([a, c]) => { const [x, z] = strip(is, a, c); return { x, z, r: 7 }; }),
    ...Array.from({ length: 16 }, (_, i) => [APRON.lawn.along[0] + (i >> 1) * 28, i % 2 ? 31 : -31]).map(([a, c]) => { const [x, z] = strip(is, a, c); return { x, z, r: 19 }; }),
    ...HOUSES.map(([, x, z]) => ({ x, z, r: 9 })), ...GARDENS.map(([x, z, l, w]) => ({ x, z, r: Math.max(l, w) * 0.65 })), ...STALLS.map(([x, z]) => ({ x, z, r: 6 })),
    { x: FIELD.at[0], z: FIELD.at[1], r: FIELD.long * 0.62 }, { x: PADDOCK.at[0], z: PADDOCK.at[1], r: PADDOCK.r + 2 },
    ...PATHS.flatMap(P => walk(P, 5).map(([x, z]) => ({ x, z, r: 2.6 }))),
];
// add(model, x, y, z, yaw); boat(model, x, z, yaw, ph) returns the boat, which may then be sailed
export function homeDress(is, plants, add, boat) {
    for (const [model, x, z, dx, dz] of HOUSES) add(model, x, Math.max(-0.2, groundY(is, x, z)) - 0.1, z, yawTo(dx, dz));
    for (const [x, z] of rowAt(is)) add("house_stilt", x, 0.1, z, yawTo(0.15, -1), ROW.size);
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
    for (const c of APRON.palms.across) for (let a = APRON.palms.along[0]; a <= APRON.palms.along[1]; a += APRON.palms.step) {
        const [x, z] = strip(is, a + r() * 6, c + r() * 4), name = ["palm_a", "palm_b"][Math.floor(r() * 2)];
        if (landH(is, x, z) < 1.1) continue;
        plants.x.push(x); plants.y.push(landH(is, x, z) - 0.15); plants.z.push(z); plants.s.push(0.75 + r() * 0.2); plants.yaw.push(r() * TAU); plants.lx.push(0); plants.lz.push(0);
        plants.kind.push(PLANT_NAMES.indexOf(name)); plants.keep.push(r() * 0.3); plants.tint.push(r()); if (plants.rule) plants.rule.push(0);
    }
    build(is);
}
export function homeDrop() {
    if (!H.group) return;
    scene.remove(H.group);
    // (the parked aircraft share the model's own shapes: taken out, not thrown away)
    for (const o of [...H.group.children]) if (o.userData.borrowed) H.group.remove(o);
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
const _c = new THREE.Color(), _k = new THREE.Color(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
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
// a piece of ground-laid cloth: w × l m about (x, z), turned by hdg, following the ground; colour(u, v) of each square
function draped(out, is, x, z, hdg, w, l, step, lift, colour) {
    const nx = Math.ceil(w / step), nz = Math.ceil(l / step), c = Math.cos(hdg), s = Math.sin(hdg);
    const P = (i, j) => { const px = -w / 2 + i * w / nx, pz = -l / 2 + j * l / nz, qx = x + px * c + pz * s, qz = z - px * s + pz * c; return [qx, groundY(is, qx, qz) + lift, qz]; };
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
        const g = new THREE.BufferGeometry(), a = P(i, j), b = P(i + 1, j), d = P(i, j + 1), e = P(i + 1, j + 1);
        g.setAttribute("position", new THREE.Float32BufferAttribute([...a, ...d, ...b, ...b, ...d, ...e], 3));
        g.setAttribute("normal", new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
        const col = colour((i + 0.5) / nx, (j + 0.5) / nz, i, j);
        if (col) out.push(part(g, col, new THREE.Matrix4()));
    }
}
const ball = (out, M, rx, ry, rz, x, y, z, colour) => out.push(part(new THREE.SphereGeometry(1, 9, 7), colour, M.clone().multiply(at(x, y, z, 0, rx, ry, rz))));
const rod = (out, M, r0, r1, len, x, y, z, colour, tilt = 0) => out.push(part(new THREE.CylinderGeometry(r1, r0, len, 7), colour, M.clone().multiply(new THREE.Matrix4().makeRotationZ(tilt).setPosition(x, y + len / 2, z))));
// mown grass: two greens in stripes, no square quite like its neighbour
const mown = (stripe, k) => _k.set(stripe ? "#4d7428" : "#587f2c").multiplyScalar(0.96 + ((Math.imul(k, 2654435761) >>> 24) / 255) * 0.08).getStyle();
// a person, standing: legs, a shirt, a head
function person(out, M, x, z, shirt) {
    for (const s of [-1, 1]) rod(out, M, 0.09, 0.11, 0.8, x + s * 0.13, 0, z, "#3a3f52");
    ball(out, M, 0.28, 0.42, 0.2, x, 1.15, z, shirt); ball(out, M, 0.17, 0.19, 0.17, x, 1.72, z, "#a8714a");
}
// a catamaran with its sail, the hulls 8.6 m
function catamaran(out, M, sailColour) {
    for (const s of [-1, 1]) { box(out, M, 0.8, 0.9, 8.6, s * 1.9, -0.25, 0, "#f6f4ee"); box(out, M, 0.5, 0.6, 1.6, s * 1.9, -0.05, 4.9, "#f6f4ee"); box(out, M, 0.82, 0.18, 8.6, s * 1.9, 0.35, 0, "#1f6fb5"); }
    box(out, M, 4.2, 0.16, 4.6, 0, 0.65, -0.6, "#caa571");
    box(out, M, 0.18, 10.5, 0.18, 0, 0.8, 0.6, "#dcdcdc");
    const sail = (pts, colour) => { const t = new THREE.BufferGeometry(); t.setAttribute("position", new THREE.Float32BufferAttribute(pts.flat(), 3)); t.computeVertexNormals(); out.push(part(t, colour, M)); };
    sail([[0.05, 11.2, 0.5], [0.45, 2, -4.2], [0.05, 2, 0.5]], "#fff8ea"); sail([[0.05, 8.2, 0.6], [0.05, 1.2, 0.7], [0.35, 1.3, 4.8]], sailColour);
}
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
    // the games field: mown ground laid on the land, its lines, two goals at its ends
    {
        const [x, z] = FIELD.at, w = FIELD.wide, l = FIELD.long, c = Math.cos(FIELD.hdg), s = Math.sin(FIELD.hdg);
        const P = (px, pz) => [x + px * c + pz * s, z - px * s + pz * c];
        const lay = (px, pz, sw, sl, lift, colour) => draped(still, is, ...P(px, pz), FIELD.hdg, sw, sl, 4, lift, colour);
        lay(0, 0, w, l, 0.12, (u, v) => Math.floor(v * 8) % 2 ? "#4f8a2c" : "#5d9a34");
        for (const k of [-1, 1]) { lay(k * (w / 2 - 0.5), 0, 0.35, l - 1, 0.16, () => "#f4f4ee"); lay(0, k * (l / 2 - 0.5), w - 1, 0.35, 0.16, () => "#f4f4ee"); }
        lay(0, 0, w - 1, 0.35, 0.16, () => "#f4f4ee");
        for (let i = 0; i < 24; i++) { const a = i / 24 * TAU; lay(Math.sin(a) * 5, Math.cos(a) * 5, 0.6, 0.6, 0.17, () => "#f4f4ee"); }
        for (const k of [-1, 1]) {
            const [gx, gz] = P(0, k * (l / 2 - 0.6)), M = at(gx, y(gx, gz), gz, FIELD.hdg);
            for (const sx of [-1, 1]) box(still, M, 0.24, 2.5, 0.24, sx * 3.6, 0, 0, "#ffffff");
            box(still, M, 7.45, 0.24, 0.24, 0, 2.4, 0, "#ffffff");
            for (let i = -3; i <= 3; i++) box(still, M, 0.05, 2.4, 0.05, i * 1.1, 0, k * 1.4, "#d8dce0");
        }
        for (let i = 0; i < 10; i++) { const [px, pz] = P((r() - 0.5) * (w - 8), (r() - 0.5) * (l - 10)); person(still, at(px, y(px, pz), pz, r() * TAU), 0, 0, i < 5 ? "#e8382f" : "#2f66d8"); }
    }
    // the paddock's fence
    {
        const [x, z] = PADDOCK.at, R = PADDOCK.r;
        draped(still, is, x, z, 0, R * 2, R * 2, 2.5, 0.08, (u, v, i, j) => hypot(u - 0.5, v - 0.5) > 0.49 ? null : mown(1, i * 7 + j * 13));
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
        ball(g, M, 0.36, 0.34, 0.62, 0, 0.82, 0, "#ffffff");
        rod(g, M, 0.19, 0.14, 0.26, 0, 0.88, 0.46, "#ffffff"); ball(g, M, 0.2, 0.19, 0.3, 0, 1.19, 0.68, "#ffffff"); ball(g, M, 0.12, 0.11, 0.14, 0, 1.12, 0.95, "#9a8a76"); ball(g, M, 0.04, 0.13, 0.05, 0, 0.97, 0.86, "#e8ddcc");
        for (const sx of [-1, 1]) {
            rod(g, M, 0.045, 0.012, 0.34, sx * 0.09, 1.3, 0.62, "#cbbda0", -sx * 0.35); ball(g, M, 0.14, 0.04, 0.07, sx * 0.25, 1.21, 0.62, "#e8ddcc");
            for (const sz of [-1, 1]) rod(g, M, 0.05, 0.09, 0.66, sx * 0.19, 0, sz * 0.38, "#7a6a58");
        }
        ball(g, M, 0.07, 0.14, 0.07, 0, 1.05, -0.62, "#ffffff");
        const n = low ? PADDOCK.goatsLow : PADDOCK.goats, me = new THREE.InstancedMesh(mergeGeometries(g), material(), n);
        for (const q of g) q.dispose();
        const goats = Array.from({ length: n }, () => ({ a: r() * TAU, d: 3 + r() * (PADDOCK.r - 7), ph: r() * TAU, s: 1.2 + r() * 0.35 }));
        goats.forEach((q, i) => me.setColorAt(i, _c.set(["#f2ede2", "#c99a6a", "#a8826a", "#e8e0d0"][i % 4]).convertSRGBToLinear()));
        me.castShadow = me.receiveShadow = true; me.frustumCulled = false; H.group.add(me);
        H.goats = { me, goats };
        H.ground = (x, z) => y(x, z);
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
        const g = [];
        catamaran(g, new THREE.Matrix4(), "#f26a3c");
        H.cat = mesh(g, material({ side: THREE.DoubleSide }));
    }
    apron(is);
    bay(is, r, low);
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
// the strip's edges: what one sees from where one starts
function apron(is) {
    const g = [], cloth = [], y = (x, z) => groundY(is, x, z), r = rng(0xa9a), h = yawTo(is.rw.dx, is.rw.dz);
    const frame = (a, c, turn = 0) => { const [x, z] = strip(is, a, c); return at(x, y(x, z), z, h + turn); };
    const L = APRON.lawn, mid = (L.along[0] + L.along[1]) / 2, long = L.along[1] - L.along[0], wide = L.across[1] - L.across[0];
    for (const side of [-1, 1]) { const [x, z] = strip(is, mid, side * (L.across[0] + L.across[1]) / 2); draped(g, is, x, z, h, wide, long, 6, 0.07, (u, v, i, j) => mown(Math.floor(v * long / 9) % 2, i * 7 + j * 13 + side)); }
    // the terminal: wooden walls, a deep veranda on posts facing the strip (its -x), a tin roof
    {
        const M = frame(...APRON.terminal);
        box(g, M, 8, 3.4, 16, 1, 0.3, 0, "#b98452"); box(g, M, 12.6, 0.3, 17.6, -1, 0, 0, "#8a6238");
        for (let i = -7; i <= 7; i += 3.5) { rod(g, M, 0.14, 0.14, 2.9, -5, 0.3, i, "#efe6d2"); if (i < 7) box(g, M, 0.1, 0.1, 3.5, -5, 1.25, i + 1.75, "#efe6d2"); }
        for (const i of [-5.2, -1.8, 1.8, 5.2]) box(g, M, 0.12, 1.3, 1.6, -3.02, 1.5, i, "#2d4a63");
        box(g, M, 0.14, 2.4, 1.5, -3.04, 0.3, 0, "#3d2b1c");
        const roof = (cx, w, tilt, height) => g.push(part(new THREE.BoxGeometry(w, 0.18, 18.4), "#b3432f", M.clone().multiply(new THREE.Matrix4().makeRotationZ(tilt).setPosition(cx, height, 0))));
        roof(-4.1, 4.4, 0.12, 3.5); roof(-0.7, 4.9, 0.42, 4.75); roof(3.3, 4.9, -0.42, 4.75);
        box(g, M, 0.2, 0.7, 5, -5.15, 3.2, 0, "#f2ead8");
        for (let i = 0; i < 4; i++) { box(g, M, 0.8, 0.45, 0.8, -4.2, 0.3, -6 + i * 3.3, "#6f8f9e"); person(g, M, -4.4 + (i % 2) * 0.9, -4.6 + i * 3.1, ["#f5c33b", "#2f8fd0", "#e8455a", "#3fae7a"][i]); }
    }
    // a tin shed across the strip, its doors open, drums beside it
    {
        const M = frame(...APRON.shed);
        box(g, M, 7, 3, 9, 0, 0, 0, "#7f97a3"); box(g, M, 0.14, 2.5, 3.4, 3.52, 0, 0, "#2a2622");
        for (const s of [-1, 1]) g.push(part(new THREE.BoxGeometry(4.2, 0.16, 9.8), "#d9dde0", M.clone().multiply(new THREE.Matrix4().makeRotationZ(-s * 0.42).setPosition(s * 1.85, 3.75, 0))));
        for (let i = 0; i < 6; i++) rod(g, M, 0.36, 0.36, 0.95, 4.6 + (i % 2) * 0.8, 0, -3.5 + Math.floor(i / 2) * 0.85, ["#c8362c", "#1f6fb5", "#e9b62f"][i % 3]);
        person(g, M, 4.6, 1.2, "#e9b62f"); person(g, M, 5.8, 2.6, "#f4f1e8");
    }
    // the flag, torn by the wind
    {
        const M = frame(...APRON.flag);
        rod(g, M, 0.14, 0.09, 8.5, 0, 0, 0, "#d8d8d8");
        for (let k = 0; k < 3; k++) { const p = new THREE.PlaneGeometry(2.8 - (k % 2) * 0.55, 0.5, 8, 1), w = p.parameters.width; cloth.push(part(p, ["#e8382f", "#f4f1e8", "#2f66d8"][k], M.clone().multiply(at(0, 8.1 - k * 0.5, w / 2, Math.PI / 2)), px => (w / 2 + px) / w * 1.5)); }
    }
    for (const [a, c] of APRON.crates) { const M = frame(a, c, r() * 2); box(g, M, 1.1, 0.9, 1.1, 0, 0, 0, "#9b7447"); box(g, M, 0.9, 0.75, 0.9, 1.25, 0, 0.2, "#b08a54"); box(g, M, 0.8, 0.65, 0.8, 0.3, 0.9, 0.1, "#8a6a42"); }
    // the fuel truck
    {
        const M = frame(...APRON.truck, 0.25);
        box(g, M, 2.3, 0.5, 6.2, 0, 0.6, 0, "#3a3d42"); box(g, M, 2.4, 1.7, 1.8, 0, 1.1, 2.3, "#e9b62f"); box(g, M, 2.2, 0.7, 0.1, 0, 1.9, 3.22, "#2d4a63");
        g.push(part(new THREE.CylinderGeometry(1.15, 1.15, 3.7, 14), "#e7e9ec", M.clone().multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(0, 2.2, -0.9))));
        box(g, M, 2.35, 0.25, 3.0, 0, 2.1, -0.9, "#c8362c");
        for (const sx of [-1, 1]) for (const sz of [2.1, -0.9, -2.3]) g.push(part(new THREE.CylinderGeometry(0.62, 0.62, 0.45, 12), "#17181a", M.clone().multiply(new THREE.Matrix4().makeRotationZ(Math.PI / 2).setPosition(sx * 1.2, 0.62, sz))));
    }
    { const M = frame(...APRON.mechanic, 1.2); person(g, M, 0, 0, "#2f66d8"); box(g, M, 0.7, 0.45, 0.4, 0.7, 0, 0.2, "#c8362c"); }
    // flower beds along both edges
    const BLOOM = ["#e8455a", "#f5c33b", "#f08bd0", "#ffffff", "#8a62d8", "#ff7a2f"];
    APRON.beds.forEach(([a, c], k) => {
        const M = frame(a, c);
        box(g, M, 1.6, 0.16, 7, 0, 0, 0, "#6e4a30");
        for (let i = 0; i < 22; i++) { const px = (i % 3 - 1) * 0.48, pz = -3.2 + i * 0.3; ball(g, M, 0.22, 0.2, 0.22, px, 0.26, pz, "#3f7a32"); ball(g, M, 0.17, 0.13, 0.17, px + 0.06, 0.46, pz, BLOOM[(k + (i % 5 === 0 ? 2 : 0)) % BLOOM.length]); }
    });
    mesh(g, material()); mesh(cloth, material({ flutter: 0.5, side: THREE.DoubleSide }), false);
    // two aircraft parked, once their far model is in
    const group = H.group;
    whenModel("runner", 1).then(() => {
        if (H.group !== group) return;
        for (const [a, c, turn] of APRON.parked) {
            const p = parkedCopy("runner");
            if (!p) continue;
            const [x, z] = strip(is, a, c);
            p.userData.borrowed = true; p.position.set(x, y(x, z) + 1.05, z); p.rotation.y = h + Math.PI + turn; group.add(p);
        }
    });
    // the birds that go up as the engine does
    {
        const q = [], tri = (a, b, c) => { const t = new THREE.BufferGeometry(); t.setAttribute("position", new THREE.Float32BufferAttribute([...a, ...b, ...c], 3)); t.setAttribute("normal", new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0], 3)); q.push(part(t, "#ffffff", new THREE.Matrix4(), x => Math.abs(x) * 1.1)); };
        tri([0, 0.03, 0.3], [-0.12, 0, 0], [0.12, 0, 0]); tri([-0.12, 0, 0], [0, 0.01, -0.45], [0.12, 0, 0]);
        for (const s of [-1, 1]) { tri([s * 0.08, 0.01, 0.13], [s * 0.85, 0.02, -0.08], [s * 0.08, 0.01, -0.1]); }
        const n = tierOf({ high: false, balanced: true }, "life") ? APRON.flockLow : APRON.flock, me = new THREE.InstancedMesh(mergeGeometries(q), material({ gulls: true, side: THREE.DoubleSide }), n);
        for (const o of q) o.dispose();
        me.frustumCulled = false; H.group.add(me);
        const list = Array.from({ length: n }, (_, i) => ({ x: (r() - 0.5) * 14, z: (r() - 0.5) * 14, rad: 9 + r() * 22, high: 9 + r() * 20, ph: r() * TAU, w: 0.45 + r() * 0.35, late: r() * 0.9, s: 1.5 + r() * 0.6 }));
        list.forEach((b, i) => me.setColorAt(i, _c.set(["#ffffff", "#ffffff", "#2fbf4a", "#e8382f", "#ffffff", "#1f8fe0", "#f5c33b"][i % 7]).convertSRGBToLinear()));
        const [x, z] = strip(is, ...APRON.birds);
        H.flock = { me, list, x, z, y: y(x, z), up: 0, at: null, last: 0 };
    }
}
// the north bay: walkways along the row, the bar on its pier, boats, beached catamarans, swimmers, dolphins
function bay(is, r, low) {
    const g = [], row = rowAt(is), y = (x, z) => groundY(is, x, z);
    const walkway = (x0, z0, x1, z1, wide) => {
        const len = hypot(x1 - x0, z1 - z0), M = at(x0, 1.15, z0, yawTo(x1 - x0, z1 - z0));
        box(g, M, wide, 0.18, len, 0, 0, len / 2, "#b08a5c");
        for (let d = 1; d < len; d += 4.5) for (const s of [-1, 1]) box(g, M, 0.22, 2.6, 0.22, s * (wide / 2 - 0.15), -2.4, d, "#6a4c30");
    };
    // (in front of the doors, on the shore's side)
    for (let i = 0; i + 1 < row.length; i++) walkway(row[i][0], row[i][1] + 7, row[i + 1][0], row[i + 1][1] + 7, 2.4);
    for (const i of [0, 5, 9]) walkway(row[i][0], row[i][1] + 7, row[i][0], offShore(is, row[i][0], -6), 2);
    // the bar: a long pier out from the row, a deck at its end under thatch, lanterns along it
    {
        const x = BAR.x, z0 = offShore(is, x, ROW.out - 7), z1 = z0 - BAR.long, M = at(x, 1.15, z1);
        walkway(x, z0, x, z1, 3.4);
        box(g, M, 17, 0.25, 13, 0, 0, -5, "#a97f50");
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) { rod(g, M, 0.2, 0.2, 3.4, sx * 6.5, 0, -5 + sz * 4.5, "#6a4c30"); rod(g, M, 0.2, 0.2, 2.6, sx * 8, -2.4, -5 + sz * 6, "#6a4c30"); }
        g.push(part(new THREE.ConeGeometry(10, 5.2, 14), "#6e5226", M.clone().multiply(at(0, 5.9, -5, Math.PI / 8))));
        g.push(part(new THREE.ConeGeometry(6.4, 3.6, 14), "#8a6a32", M.clone().multiply(at(0, 7.6, -5, 0))));
        box(g, M, 6.5, 1.15, 1.1, 0, 0.25, -7, "#7a4c2a");
        for (let i = -2; i <= 2; i++) person(g, M.clone().multiply(at(0, 0.25, 0)), i * 2.3, -3.4 - (i & 1) * 1.6, ["#f5c33b", "#e8455a", "#ffffff", "#2f8fd0", "#3fae7a"][i + 2]);
        const lamps = [];
        for (let d = 4; d < BAR.long; d += 6) for (const s of [-1, 1]) lamps.push([x + s * 1.6, z0 - d]);
        for (let i = -3; i <= 3; i++) lamps.push([x + i * 2.7, z1 - 11.2]);
        for (const [lx, lz] of lamps) box(g, at(lx, 1.3, lz), 0.1, 1.2, 0.1, 0, 0, 0, "#3d2b1c");
        const glow = new THREE.InstancedMesh(new THREE.SphereGeometry(0.28, 7, 5), new THREE.MeshBasicMaterial({ color: "#ffd27a", toneMapped: false }), lamps.length);
        lamps.forEach(([lx, lz], i) => { _m.makeTranslation(lx, 2.6, lz); glow.setMatrixAt(i, _m); });
        glow.frustumCulled = false; H.group.add(glow);
    }
    // catamarans drawn up on the sand
    BEACHED.forEach(([x, turn], i) => { const z = offShore(is, x, -5); catamaran(g, at(x, Math.max(0.3, y(x, z)) + 0.2, z, turn), ["#2fbf9a", "#f5c33b"][i % 2]); });
    mesh(g, material({ side: THREE.DoubleSide }));
    // boats of many colours, lying off the row
    {
        const q = [], I = new THREE.Matrix4();
        // a hull drawn in plan (a pointed bow, a square stern) and drawn out upwards; the top strip pale, a mast with a furled sail
        const hull = (w, l, deep, up, colour) => {
            const P = new THREE.Shape([[-w * 0.8, -l / 2], [w * 0.8, -l / 2], [w, -l * 0.1], [w * 0.75, l * 0.25], [0, l / 2], [-w * 0.75, l * 0.25], [-w, -l * 0.1]].map(([x, z]) => new THREE.Vector2(x, -z)));
            const g = new THREE.ExtrudeGeometry(P, { depth: deep, bevelEnabled: false }); g.rotateX(-Math.PI / 2);
            q.push(part(g, colour, new THREE.Matrix4().makeTranslation(0, up, 0)));
        };
        hull(1.05, 6, 0.75, -0.25, "#ffffff"); hull(1.12, 6.2, 0.14, 0.5, "#e6e0d2"); hull(0.8, 5, 0.06, 0.62, "#8a6a42");
        box(q, I, 1.1, 0.6, 1.3, 0, 0.62, -1.4, "#d8d2c4"); rod(q, I, 0.07, 0.05, 4.6, 0, 0.6, 0.6, "#8a6a42"); box(q, I, 0.16, 0.16, 2.6, 0, 1.5, -0.6, "#f4f1e8");
        const n = low ? BOATS.nLow : BOATS.n, me = new THREE.InstancedMesh(mergeGeometries(q), material(), n), list = [];
        for (const o of q) o.dispose();
        for (let i = 0; list.length < n && i < 400; i++) {
            const x = BOATS.at[0] + (r() - 0.5) * 2 * BOATS.spread[0], z = BOATS.at[1] + (r() - 0.5) * 2 * BOATS.spread[1];
            if (landH(is, x, z) > -1.5 || list.some(b => hypot(b.x - x, b.z - z) < 14)) continue;
            list.push({ x, z, yaw: r() * TAU, ph: r() * TAU, s: 1 + r() * 0.5 });
        }
        list.forEach((b, i) => me.setColorAt(i, _c.set(["#c8473a", "#2f78b0", "#d9ae45", "#3d9a6a", "#d97a3c", "#5a6a9a", "#f2efe6"][i % 7]).convertSRGBToLinear()));
        me.count = list.length; me.castShadow = true; me.frustumCulled = false; H.group.add(me);
        H.boats = { me, list };
    }
    // swimmers in the shallows: a head, two arms, a ring of broken water
    {
        const q = [], I = new THREE.Matrix4();
        ball(q, I, 0.34, 0.34, 0.34, 0, 0.3, 0, "#a8714a"); for (const s of [-1, 1]) ball(q, I, 0.55, 0.1, 0.14, s * 0.7, 0.08, 0, "#a8714a");
        const ring = new THREE.RingGeometry(0.9, 1.35, 12).rotateX(-Math.PI / 2); q.push(part(ring, "#dff6f4", new THREE.Matrix4().makeTranslation(0, 0.06, 0)));
        const n = low ? SWIMMERS.nLow : SWIMMERS.n, me = new THREE.InstancedMesh(mergeGeometries(q), material({ side: THREE.DoubleSide }), n), list = [];
        for (const o of q) o.dispose();
        for (let i = 0; list.length < n && i < 500; i++) {
            const x = SWIMMERS.x[0] + r() * (SWIMMERS.x[1] - SWIMMERS.x[0]), z = offShore(is, x, -2 + r() * 12);
            if (landH(is, x, z) < -0.5) list.push({ x, z, yaw: r() * TAU, ph: r() * TAU });
        }
        me.count = list.length; me.frustumCulled = false; H.group.add(me);
        H.swim = { me, list };
    }
    // dolphins leaping under the climb-out
    {
        const q = [], I = new THREE.Matrix4(), back = "#3d5568", belly = "#b8c6d0";
        ball(q, I, 0.42, 0.45, 1.5, 0, 0, 0, back); ball(q, I, 0.36, 0.3, 1.2, 0, -0.18, 0.1, belly); ball(q, I, 0.13, 0.11, 0.45, 0, -0.08, 1.6, back);
        q.push(part(new THREE.ConeGeometry(0.34, 0.75, 3), back, new THREE.Matrix4().makeRotationX(-0.7).setPosition(0, 0.62, -0.1)));
        for (const s of [-1, 1]) { ball(q, I, 0.5, 0.05, 0.22, s * 0.36, 0, -1.55, back); ball(q, I, 0.42, 0.05, 0.16, s * 0.55, -0.2, 0.5, back); }
        const me = new THREE.InstancedMesh(mergeGeometries(q), material(), LEAPERS.n);
        for (const o of q) o.dispose();
        me.castShadow = true; me.frustumCulled = false; H.group.add(me);
        H.leap = { me, list: Array.from({ length: LEAPERS.n }, (_, i) => ({ x: (r() - 0.5) * 34, z: (r() - 0.5) * 34, late: i * 0.55 + r() * 0.4, up: false })) };
    }
}
// every frame: the flock by the strip, the bay
function moving(t) {
    const F = H.flock, dt = Math.min(0.1, Math.max(0, t - F.last)); F.last = t;
    // (up as the engine opens with the aircraft near; down again a while after it has gone)
    const near = hypot(st.pos.x - F.x, st.pos.z - F.z);
    if (F.at === null && st.thr > 0.12 && near < 220) F.at = t;
    else if (F.at !== null && near > 900) F.at = null;
    F.list.forEach((b, i) => {
        const u = F.at === null ? 0 : Math.max(0, Math.min(1, (t - F.at - b.late) / 3.5)), k = u * u * (3 - 2 * u), a = b.ph + t * b.w;
        const x = F.x + b.x + Math.cos(a) * b.rad * k, z = F.z + b.z + Math.sin(a) * b.rad * k;
        _m.compose(_p.set(x, F.y + 0.25 + b.high * k + Math.sin(a * 2.3) * 1.5 * k, z), _q.setFromAxisAngle(Y, k ? Math.atan2(-Math.sin(a), Math.cos(a)) : b.ph), _s.set(k > 0.02 ? b.s : b.s * 0.35, b.s, b.s));
        F.me.setMatrixAt(i, _m);
    });
    F.me.instanceMatrix.needsUpdate = true;
    H.boats.list.forEach((b, i) => { _m.compose(_p.set(b.x, Math.sin(t * 0.9 + b.ph) * 0.14, b.z), _q.setFromEuler(new THREE.Euler(Math.sin(t * 0.6 + b.ph) * 0.03, b.yaw, Math.sin(t * 0.8 + b.ph) * 0.05, "YXZ")), _s.setScalar(b.s)); H.boats.me.setMatrixAt(i, _m); });
    H.boats.me.instanceMatrix.needsUpdate = true;
    H.swim.list.forEach((b, i) => { _m.compose(_p.set(b.x + Math.sin(t * 0.21 + b.ph) * 2, Math.sin(t * 2.1 + b.ph) * 0.07, b.z + Math.cos(t * 0.17 + b.ph) * 2), _q.setFromAxisAngle(Y, b.yaw + Math.sin(t * 0.3 + b.ph)), _s.setScalar(1.15 + Math.sin(t * 3 + b.ph) * 0.06)); H.swim.me.setMatrixAt(i, _m); });
    H.swim.me.instanceMatrix.needsUpdate = true;
    H.leap.list.forEach((d, i) => {
        // (a bow out of the water and in again, one after another, travelling round a slow circle)
        const c = ((t - d.late) % LEAPERS.every + LEAPERS.every) % LEAPERS.every, u = c / 1.7, a = t * 0.05, x = LEAPERS.at[0] + Math.cos(a) * 14 + d.x + (u < 1 ? (u - 0.5) * 9 * -Math.sin(a) : 0), z = LEAPERS.at[1] + Math.sin(a) * 14 + d.z + (u < 1 ? (u - 0.5) * 9 * Math.cos(a) : 0);
        const up = u < 1, h = up ? Math.sin(Math.PI * u) * 3.4 - 0.7 : -4;
        if (up !== d.up) { d.up = up; seaRing(x, z, 0.6, 1.4, 0.4, 0.5); }
        _m.compose(_p.set(x, h, z), _q.setFromEuler(new THREE.Euler(up ? -Math.cos(Math.PI * u) * 1.0 : 0, Math.atan2(-Math.sin(a), Math.cos(a)), 0, "YXZ")), _s.setScalar(1.45));
        H.leap.me.setMatrixAt(i, _m);
    });
    H.leap.me.instanceMatrix.needsUpdate = true;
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
        _m.compose(_p.set(x, H.ground(x, z), z), _q.setFromAxisAngle(Y, Math.atan2(-Math.sin(a), Math.cos(a)) + Math.sin(g.ph * 5) * 0.6), _s.setScalar(g.s));
        H.goats.me.setMatrixAt(i, _m);
    });
    H.goats.me.instanceMatrix.needsUpdate = true;
    for (const k of H.kites) {
        const x = k.x + Math.sin(t * 0.43 + k.ph) * 5 + 7, z = k.z + Math.sin(t * 0.31 + k.ph * 2) * 5, h = k.y + k.high + Math.sin(t * 0.9 + k.ph) * 1.8;
        k.me.position.set(x, h, z); k.me.rotation.set(-0.3, 1.1 + Math.sin(t * 0.7 + k.ph) * 0.3, Math.sin(t * 1.1 + k.ph) * 0.22);
        _p.set(x - k.x, h - k.y - 1.3, z - k.z);
        k.line.position.set(k.x, k.y + 1.3, k.z); k.line.scale.set(1, _p.length(), 1); k.line.quaternion.setFromUnitVectors(Y, _p.normalize());
    }
    moving(t);
    H.beam.rotation.y = t * 0.9;
    H.blink.visible = t % 1.6 < 0.35;
}
