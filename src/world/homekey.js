// Home Key as a home (numbers: data/homekey.js): the harbour, the north-east bay one takes off towards, and the small
// movements on and between them. The buildings, boats and trees are the islands' own models, given to world/scenery.js to
// place with the rest, so that whatever stands here is as real as the rest; the little made here is what no model can be
// (paths, mown grass, the games field, washing, kites, the flag, birds, wakes, the lamps), a few draws in all. Drawn only: nothing here moves the ground, a strip or
// anything that is flown into.
import * as THREE from "three";
import { attribute, float, instanceIndex, max, mix, positionLocal, positionWorld, sin, smoothstep, texture, vec3, vec4 } from "three/tsl";
import { uniform } from "../render/uniforms.js";
import { floraAdd, floraDrop } from "./flora.js";
import { homePlants, homeSolids, reefBed, strip, walk } from "./homeplan.js";
import { floorPaint, seaPatch, underWater } from "../render/clearwater.js";
import { dropReefView, makeReefView, reefFrame } from "../life/reefview.js";
import { islandUniforms } from "./epicland.js";
import { HEAD_SHAPES } from "./reefheads.js";
import { lagoonView } from "./lagoonview.js";
import { FLOOR } from "../data/reef.js";
import { craftShape } from "../flight/hit.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { APRON, BAR, BEACHED, BUILDINGS, REEF, FIELD, FLEET, HOUSES, ISLAND, KITES, MOORED, PATHS, PIERS, REGROWN, ROW, SHORE_THINGS, SLOOP, TRAWLER, WASHING } from "../data/homekey.js";
import { datan2, dcos, dsin, hypot, rng } from "./dmath.js";
import { landH } from "./islands.js";
import { drawnH } from "./vegetation.js";
import { landLift } from "./scanground.js";
import { atHome } from "./origin.js";
import { canvas, canvasTex, scene } from "../render/graphics.js";
import { tierOf } from "../render/tier.js";
import { dropLife, homeBirds, lifeFrame } from "./wildlife.js";
import { noiseTex } from "../render/sea.js";
import { parkedCopy, whenModel } from "../plane/aircraft.js";
import { bake } from "../render/batch.js";
import { st } from "../flight/physics.js";

const TAU = Math.PI * 2;
export const isHome = is => !is.epic && !is.gen && is.n === ISLAND;
// (a model's front is its +z: the yaw that turns it to look along (dx, dz))
const yawTo = (dx, dz) => datan2(dx, dz);
const groundY = (is, x, z) => landH(is, x, z) + landLift(is, x, z);

// how far off the north shore one is at x: the first water going north, and `out` m on
function offShore(is, x, out) { let z = -340; while (z > -520 && landH(is, x, z) > -0.3) z -= 2; return z - out; }
const rowAt = is => ROW.x.map(x => [x, offShore(is, x, ROW.out)]);

// ---------- what world/scenery.js places with the island ----------
// where its own scattered plants and rocks stay out of
// add(model, x, y, z, yaw); boat(model, x, z, yaw, ph) returns the boat, which may then be sailed
export function homeDress(is, add, boat) {
    // the planting (world/homeplan.js), set on the ground as it is drawn
    const plants = homePlants(is, !!tierOf({ high: false, balanced: true }, "life"));
    plants.y = plants.y.map((y, i) => y + landLift(is, plants.x[i], plants.z[i]));
    for (const [model, x, z, dx, dz] of HOUSES) add(model, x, Math.max(-0.2, groundY(is, x, z)) - 0.1, z, yawTo(dx, dz));
    const row = rowAt(is), front = 8;
    for (const [x, z] of row) add("house_stilt", x, 0.1, z, yawTo(0.15, -1), ROW.size);
    // (the walkway in front of their doors, a jetty laid from each to the next; its own length is 36.9 m)
    for (let i = 0; i + 1 < row.length; i++) { const [x0, z0] = row[i], [x1, z1] = row[i + 1]; add("jetty", x0, 0, z0 + front, yawTo(x1 - x0, z1 - z0), hypot(x1 - x0, z1 - z0) / 36.9); }
    for (const i of [0, 5, 9]) { const [x, z] = row[i], to = offShore(is, x, -5); add("jetty", x, 0, to, yawTo(0, -1), Math.max(0.25, (to - z - front) / 36.9)); }
    // the bar: a long pier out from the row and a house over the water at its end, under lanterns
    {
        const z0 = offShore(is, BAR.x, ROW.out - front);
        add("jetty", BAR.x, 0, z0, yawTo(0, -1), BAR.long / 36.9);
        add("house_stilt", BAR.x, 0.2, z0 - BAR.long - 6, yawTo(0, 1), BAR.size);
        H.bar = [BAR.x, z0];
    }
    for (const [model, x, z, dx, dz] of PIERS) add(model, x, 0, z, yawTo(dx, dz));
    for (const [model, x, z, dx, dz] of SHORE_THINGS) add(model, x, Math.max(0.1, groundY(is, x, z)) - 0.05, z, yawTo(dx, dz));
    for (const [x, turn] of BEACHED) { const z = offShore(is, x, -4); add("canoe_outrigger", x, Math.max(0.15, groundY(is, x, z)), z, turn, 1.3); }
    MOORED.forEach(([model, x, z, dx, dz], i) => boat(model, x, z, yawTo(dx, dz), i * 1.7));
    H.trawler = boat("fishing_boat", TRAWLER.at[0] + TRAWLER.r, TRAWLER.at[1], 0, 0.4);
    H.sloop = boat("sailing_yacht", SLOOP.at[0] + SLOOP.r, SLOOP.at[1], 0, 2.2);
    // the terminal and the shed by the start, and drums: the islands' own buildings
    {
        const h = yawTo(is.rw.dx, is.rw.dz);
        for (const [key, B] of Object.entries(BUILDINGS)) { const [x, z] = strip(is, ...APRON[key]); add(B.model, x, groundY(is, x, z) - 0.08, z, h + B.turn, B.size); }
        APRON.drums.forEach(([a, c], i) => { const [x, z] = strip(is, a, c); add("drums_cluster", x, groundY(is, x, z) - 0.03, z, h + i * 1.9); });
    }
    const r = rng(0x40e5);
    // boats lying off the row, each one of the islands' own
    {
        const n = tierOf({ high: false, balanced: true }, "life") ? FLEET.nLow : FLEET.n, got = [];
        for (let i = 0; got.length < n && i < 400; i++) {
            const x = FLEET.at[0] + (r() - 0.5) * 2 * FLEET.spread[0], z = FLEET.at[1] + (r() - 0.5) * 2 * FLEET.spread[1];
            if (landH(is, x, z) > -1.5 || got.some(([px, pz]) => hypot(px - x, pz - z) < 15)) continue;
            got.push([x, z]);
            boat(FLEET.models[got.length % FLEET.models.length], x, z, r() * TAU, r() * TAU);
        }
    }
    build(is);
    floraDrop(H.planted);
    floraAdd(H.planted, plants);
    return plants;
}
export function homeDrop() {
    seaPatch(0, 0, 1, 0);
    if (H.reef) { dropReefView(H.reef.V.reef); H.reef.life.drop(); H.reef = null; }
    H.solids = [];
    floraDrop(H.planted);
    if (!H.group) return;
    if (H.birds) { H.birds.dead = true; dropLife(H.birds); H.birds = null; }
    scene.remove(H.group);
    // (the parked aircraft share the model's own shapes: taken out, not thrown away)
    for (const o of [...H.group.children]) if (o.userData.borrowed) H.group.remove(o);
    H.group.traverse(o => { if (o.geometry) o.geometry.dispose(); });
    H.group = null; H.trawler = null; H.sloop = null;
}


// the buildings, the flagpole and the parked aircraft by the start, as the aircraft meets them
export const homeSolidList = () => H.solids;

// ---------- the small things, made here ----------
const H = { reef: null, solids: [], planted: { name: "home key planting" }, group: null, trawler: null, sloop: null, bar: null, t: uniform(0) };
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
// mown ground laid over the land's own grass, which shows through it: stripes along each piece, edges frayed by noise.
// The pieces are gathered and drawn as one (lawns)
function lawn(out, is, x, z, hdg, w, l, stripe, strength) {
    const nx = Math.ceil(w / 4), nz = Math.ceil(l / 4), c = Math.cos(hdg), s = Math.sin(hdg), pos = [], uv = [], of = [], idx = [];
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
        const px = -w / 2 + i * w / nx, pz = -l / 2 + j * l / nz, qx = x + px * c + pz * s, qz = z - px * s + pz * c;
        pos.push(qx, groundY(is, qx, qz) + 0.07, qz); uv.push(px, pz); of.push(w / 2, l / 2, stripe, strength);
        if (i < nx && j < nz) { const k = j * (nx + 1) + i; idx.push(k, k + nx + 1, k + 1, k + 1, k + nx + 1, k + nx + 2); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("aAt", new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute("aOf", new THREE.Float32BufferAttribute(of, 4));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(pos.map((_, i) => i % 3 === 1 ? 1 : 0), 3)); g.setIndex(idx);
    out.push(g);
}
function lawns(list) {
    const m = new THREE.MeshStandardNodeMaterial({ roughness: 1, metalness: 0, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const at = attribute("aAt", "vec2"), of = attribute("aOf", "vec4"), fine = texture(noiseTex, positionWorld.xz.div(1.3)).r, broad = texture(noiseTex, positionWorld.xz.div(11)).g;
    const band = sin(at.x.mul(Math.PI).div(of.z)).mul(0.5).add(0.5);
    _c.set("#4b6f2c").convertSRGBToLinear();
    m.colorNode = vec3(_c.r, _c.g, _c.b).mul(band.mul(0.22).add(0.89)).mul(fine.mul(0.7).add(0.65)).mul(broad.mul(0.3).add(0.85));
    // (no ruled line: the edge wanders metres in and out, in big tongues and small, and fades over a wide band)
    const edge = of.x.sub(at.x.abs()).min(of.y.sub(at.y.abs())), tongue = texture(noiseTex, positionWorld.xz.div(37)).r;
    m.opacityNode = smoothstep(0, 7, edge.sub(3).add(tongue.sub(0.5).mul(18)).add(broad.sub(0.5).mul(9)).add(fine.sub(0.5).mul(4))).mul(of.w);
    mesh(list, m, false);
}
// the home flag, ours: a white wing over a yellow sun on sea blue
function flagTexture() {
    const [c, g] = canvas(192, 128);
    g.fillStyle = "#1b5f8c"; g.fillRect(0, 0, 192, 128);
    g.fillStyle = "#f2c230"; g.beginPath(); g.arc(96, 84, 30, 0, TAU); g.fill();
    g.fillStyle = "#f6f3ea"; g.beginPath(); g.moveTo(28, 62); g.quadraticCurveTo(96, 6, 170, 26); g.quadraticCurveTo(128, 36, 118, 50); g.quadraticCurveTo(140, 48, 150, 46); g.quadraticCurveTo(112, 74, 74, 66); g.quadraticCurveTo(50, 60, 28, 62); g.fill();
    return canvasTex(c);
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
    H.birds = homeBirds(H.group, (x, z) => groundY(is, x, z));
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
    // the games field: its lines and two goals (the mown ground is laid in apron)
    {
        const [x, z] = FIELD.at, w = FIELD.wide, l = FIELD.long, c = Math.cos(FIELD.hdg), s = Math.sin(FIELD.hdg);
        const P = (px, pz) => [x + px * c + pz * s, z - px * s + pz * c];
        const line = (px, pz, sw, sl) => { const n = Math.ceil(Math.max(sw, sl) / 3); for (let i = 0; i < n; i++) { const [qx, qz] = P(px + (sw > sl ? -sw / 2 + (i + 0.5) * sw / n : 0), pz + (sw > sl ? 0 : -sl / 2 + (i + 0.5) * sl / n)); box(still, at(qx, y(qx, qz) + 0.06, qz, FIELD.hdg), sw > sl ? sw / n : sw, 0.03, sw > sl ? sl : sl / n, 0, 0, 0, "#dfe3d6"); } };
        for (const k of [-1, 1]) { line(k * (w / 2 - 0.5), 0, 0.22, l - 1); line(0, k * (l / 2 - 0.5), w - 1, 0.22); }
        line(0, 0, w - 1, 0.22);
        for (let i = 0; i < 24; i++) { const a = i / 24 * TAU; line(Math.sin(a) * 5, Math.cos(a) * 5, 0.35, 0.35); }
        for (const k of [-1, 1]) {
            const [gx, gz] = P(0, k * (l / 2 - 0.6)), M = at(gx, y(gx, gz), gz, FIELD.hdg);
            for (const sx of [-1, 1]) box(still, M, 0.14, 2.45, 0.14, sx * 3.6, 0, 0, "#e8e8e4");
            box(still, M, 7.35, 0.14, 0.14, 0, 2.4, 0, "#e8e8e4");
            for (let i = -3; i <= 3; i++) box(still, M, 0.035, 2.4, 0.035, i * 1.15, 0, k * 1.3, "#c9ced2");
            for (let j = 1; j <= 3; j++) box(still, M, 7.2, 0.035, 0.035, 0, j * 0.7, k * 1.3, "#c9ced2");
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
    { const [x, z] = strip(is, ...APRON.flag); still.push(part(new THREE.CylinderGeometry(0.07, 0.13, 9, 8), "#cfd2d4", at(x, y(x, z) + 4.5, z))); }
    // (the same flag in flat colours where there is no object to spare for a stirring one: sea blue, sun, wing)
    if (low) {
        const [x, z] = strip(is, ...APRON.flag), M = at(x, y(x, z) + 7.85, z, yawTo(is.rw.dx, is.rw.dz) + Math.PI / 2);
        for (const s of [-1, 1]) {
            box(still, M, 3.3, 2.2, 0.02, 1.65, -1.1, s * 0.01, "#1b5f8c");
            box(still, M, 0.9, 0.9, 0.02, 1.65, -0.85, s * 0.03, "#f2c230"); box(still, M, 2.3, 0.3, 0.02, 1.7, 0.25, s * 0.03, "#f6f3ea");
        }
    }
    mesh(still, material(), !low);
    if (low) for (const g of cloth) g.dispose(); else mesh(cloth, material({ flutter: 0.35, side: THREE.DoubleSide }), false);
    // kites: a diamond with its tail, on a string from whoever holds it
    H.kites = (low ? [] : KITES).map(([x, z, high, size], i) => {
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
        H.gulls = { me, near: low ? 250 : 900, list: Array.from({ length: n }, () => ({ back: 4 + r() * r() * 55, off: (r() - 0.5) * 18, high: 3 + r() * 13, ph: r() * TAU, w: 0.5 + r() * 0.9, s: 1.3 + r() * 0.7 })) };
    }
    apron(is, low);
    // (solid as it is drawn: src/solids.js asks)
    H.solids = homeSolids(is, low, craftShape("runner").parts);
    if (!low) lanterns(is);
    reef(is, low);
    // wakes: a widening trail of foam behind the two under way
    H.wakes = (low ? [] : [TRAWLER, SLOOP]).map(W => {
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
        if (low) { H.beam = H.blink = null; beam.dispose(); both.dispose(); }
        else {
        H.beam = new THREE.Mesh(both, new THREE.MeshBasicMaterial({ color: "#fff1c0", transparent: true, opacity: 0.09, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
        H.beam.position.set(x, y(x, z) + 17.2, z); H.group.add(H.beam);
        const rw = is.rw, tx = rw.x + rw.dx * 16 + rw.dz * 66, tz = rw.z + rw.dz * 16 - rw.dx * 66;
        H.blink = new THREE.Mesh(new THREE.SphereGeometry(0.55, 8, 6), new THREE.MeshBasicMaterial({ color: "#ff3b28", toneMapped: false }));
        H.blink.position.set(tx, y(tx, tz) + 18.2, tz); H.group.add(H.blink);
        }
    }
}
// the strip's edges: what one sees from where one starts (the buildings are placed with the island: homeDress)
function apron(is, low) {
    const y = (x, z) => groundY(is, x, z), r = rng(0xa9a), h = yawTo(is.rw.dx, is.rw.dz), grass = [];
    const L = APRON.lawn, mid = (L.along[0] + L.along[1]) / 2, long = L.along[1] - L.along[0], wide = L.across[1] - L.across[0];
    for (const side of [-1, 1]) { const [x, z] = strip(is, mid, side * (L.across[0] + L.across[1]) / 2); lawn(grass, is, x, z, h, wide, long, 4.5, 0.52); }
    for (const [x, z, w, l] of REGROWN) lawn(grass, is, x, z, FIELD.hdg, w, l, 40, 0.7);
    lawn(grass, is, FIELD.at[0], FIELD.at[1], FIELD.hdg, FIELD.wide + 6, FIELD.long + 8, 7, 0.85);
    // (not on Low: a phone's strip has no object to spare, and it is fill besides)
    if (low) for (const g of grass) g.dispose(); else lawns(grass);
    // the flag on its mast, the cloth stirring (on Low it is part of the still things: build)
    if (!low) {
        const [x, z] = strip(is, ...APRON.flag), base = y(x, z), M = at(x, base, z, h);
        const g = new THREE.PlaneGeometry(3.3, 2.2, 18, 6), P = g.attributes.position;
        g.setAttribute("aFlex", new THREE.Float32BufferAttribute(Array.from({ length: P.count }, (_, i) => (P.getX(i) + 1.65) / 3.3 * 1.3), 1));
        g.translate(1.65, 0, 0); g.rotateY(-Math.PI / 2);
        const m = new THREE.MeshStandardNodeMaterial({ map: flagTexture(), roughness: 0.9, side: THREE.DoubleSide });
        const f = attribute("aFlex", "float"), w = H.t.mul(6).add(positionLocal.z.mul(2.1));
        m.positionNode = positionLocal.add(vec3(sin(w).mul(f).mul(0.32), sin(w.mul(1.6)).mul(f).mul(0.12), 0));
        const me = new THREE.Mesh(g, m); me.position.set(x, base + 7.85, z); me.rotation.y = h + Math.PI / 2; H.group.add(me);
    }
    // two aircraft parked, once their far model is in
    const group = H.group;
    if (!low) whenModel("runner", 1).then(() => {
        if (H.group !== group) return;
        for (const [a, c, turn] of APRON.parked) {
            const c0 = parkedCopy("runner");
            if (!c0) continue;
            bake(c0);
            const p = c0;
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
// the lanterns of the bar's pier
function lanterns(is) {
    if (!H.bar) return;
    const [x, z0] = H.bar, list = [];
    for (let d = 4; d < BAR.long; d += 5) for (const s of [-1, 1]) list.push([x + s * 2.4, 2.4, z0 - d]);
    for (let i = -3; i <= 3; i++) list.push([x + i * 2.2, 4.2, z0 - BAR.long - 0.5]);
    const posts = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.06, 0.08, 1.4, 5), new THREE.MeshStandardMaterial({ color: "#3d2b1c", roughness: 0.9 }), list.length);
    const glow = new THREE.InstancedMesh(new THREE.SphereGeometry(0.24, 7, 5), new THREE.MeshBasicMaterial({ color: "#ffd27a", toneMapped: false }), list.length);
    list.forEach(([px, py, pz], i) => { _m.makeTranslation(px, py - 0.75, pz); posts.setMatrixAt(i, _m); _m.makeTranslation(px, py, pz); glow.setMatrixAt(i, _m); });
    posts.frustumCulled = glow.frustumCulled = false; H.group.add(posts, glow);
}
// the little reef off the north bay: its bed under clear water, coral heads standing up from it, and who swims there
function reef(is, low) {
    const [cx, cz] = REEF.at, R = REEF.r, step = 4, n = Math.ceil(2.6 * R / step), pos = [], idx = [], at = new Int32Array((n + 1) * (n + 1)).fill(-1), own = [];
    // (laid over all the shallows of the patch, not only where the shelf is: a bed that stopped at the land's own shallows
    // showed an edge there, the steps of its squares. Over the land it lies just on the ground as that is drawn)
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
        const x = cx - 1.3 * R + i * step, z = cz - 1.3 * R + j * step, land = landH(is, x, z), bed = reefBed(is, x, z);
        own.push(bed < -0.25 && hypot(x - cx, z - cz) < 1.3 * R);
        at[j * (n + 1) + i] = pos.length / 3; pos.push(x, bed > land + 0.2 ? bed : Math.min(-0.05, drawnH(is, x, z)) + 0.07, z);
    }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
        const k = j * (n + 1) + i, q = [k, k + 1, k + n + 1, k + n + 2];
        if (q.some(v => own[v])) idx.push(at[q[0]], at[q[2]], at[q[1]], at[q[1]], at[q[2]], at[q[3]]);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    const F = floorPaint({}, positionWorld.xz, max(positionWorld.y.negate(), 0), positionWorld, low);
    const m = new THREE.MeshStandardNodeMaterial({ roughness: 1, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    // (darker than a lagoon's floor: it lies beside open sea, and is not to shine out of it)
    m.colorNode = vec4(F.albedo.mul(mix(float(1), float(0.7), smoothstep(0.4, 2.8, positionWorld.y.negate()))), float(1));
    m.afterLight = lit => underWater(lit, positionWorld);
    const group = new THREE.Group(); group.name = "home reef"; H.group.add(group);
    const bed = new THREE.Mesh(g, m); bed.receiveShadow = true; group.add(bed);
    if (!low) {
        // coral heads, the shapes of Stillwater's (world/reefheads.js: mounds, tables, thickets, fans, sea grass), in
        // gardens with sand between
        const COUNT = [0.3, 0.16, 0.3, 0.12, 0.12], lists = HEAD_SHAPES.map(() => []), r = rng(0xc0a1);
        let count = 0;
        for (let i = 0; i < REEF.heads * 6 && count < REEF.heads; i++) {
            // (in gardens: round a middle drawn now and then)
            const g0 = rng(0x9a + Math.floor(i / 36)), a0 = g0() * TAU, d0 = Math.sqrt(g0()) * R * 0.78;
            const a = r() * TAU, d = r() * 8, x = cx + dcos(a0) * d0 + dcos(a) * d, z = cz + dsin(a0) * d0 + dsin(a) * d, y = reefBed(is, x, z);
            if (y > -1.4 || y < -6 || y <= landH(is, x, z) + 0.4) continue;
            let p = r(), k = 0; while (k < 4 && p > COUNT[k]) p -= COUNT[k++];
            const tall = Math.min(0.35 + r() * r() * 1.2, -y - 0.45), wide = Math.max(tall, 0.5) * HEAD_SHAPES[k].wide * (0.8 + 0.7 * r());
            // (a garden keeps to two or three colours: ochre, rose, violet, rust, cream)
            const c = k === 4 ? FLOOR.grass : FLOOR.coral[[0, 4, 2, 5, 0, 4, 1][(Math.floor(g0() * 7) + (r() < 0.3 ? 1 : 0)) % 7]], lit = 0.85 + 0.45 * r();
            lists[k].push([x, y - 0.05, z, wide, tall, r() * TAU, c[0] * lit, c[1] * lit, c[2] * lit]);
            count++;
        }
        lists.forEach((L, k) => {
            if (!L.length) return;
            const shape = HEAD_SHAPES[k].make(), cm = new THREE.MeshStandardNodeMaterial({ roughness: 0.95, metalness: 0, side: k < 3 ? THREE.FrontSide : THREE.DoubleSide });
            cm.colorNode = vec4(vec3(attribute("aShade", "float")), float(1));
            cm.afterLight = lit => underWater(lit, positionWorld);
            const me = new THREE.InstancedMesh(shape, cm, L.length);
            L.forEach(([x, y, z, wide, tall, turn, cr, cg, cb], i) => {
                _m.compose(_p.set(x, y, z), _q.setFromAxisAngle(Y, turn), _s.set(wide, tall, wide)); me.setMatrixAt(i, _m);
                me.setColorAt(i, _c.setRGB(cr, cg, cb));
            });
            me.receiveShadow = true; me.frustumCulled = false; group.add(me);
        });
    }
    // the animals are the reefs' own (life/reefview.js), told of this reef as of an island
    const isle = { key: "home", X: 0, Z: 0, D: { seed: 640, R: 600 }, C: { ground: (x, z) => reefBed(is, x, z) } };
    const V = { isle, group, U: islandUniforms(isle), near: 0, reef: null };
    V.reef = makeReefView(V);
    H.reef = { V, group, far: low ? REEF.farLow : REEF.far };
    // (and the lagoon's life over it: shoals, the large ones, the bright things on the bed)
    H.reef.life = lagoonView({ X: 0, Z: 0, R: 600, only: [REEF.at[0], REEF.at[1], REEF.r], seed: 640, ground: (x, z) => reefBed(is, x, z), coral: () => 1, grass: () => 0 });
}
// the reef's frame: the sea's clear patch, and the animals
function reefMoves(cam, dt) {
    const Q = H.reef, [x, z] = REEF.at, d = hypot(cam.x - x, cam.z - z), on = atHome() && d < Q.far;
    Q.group.visible = on;
    Q.life.frame(cam, on, dt);
    seaPatch(x, z, REEF.r, on ? 1 : 0);
    if (!on) return;
    Q.V.near = Math.max(0, d - REEF.r);
    reefFrame(Q.V, cam, dt);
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
    F.me.visible = F.at !== null;
}

// (building again, when the island's scenery is placed anew: the trawler just asked for stays)
function homeDropKeepBoat() { const t = H.trawler, s = H.sloop; homeDrop(); H.trawler = t; H.sloop = s; }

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
    const C = sailing(SLOOP, t);
    if (H.sloop) { H.sloop.x = C.x; H.sloop.z = C.z; H.sloop.yaw = Math.atan2(C.dx, C.dz); }
    if (H.reef) reefMoves(cam, Math.min(0.1, Math.max(0, t - (H.at ?? t))));
    H.at = t;
    if (!H.group.visible) return;
    H.t.value = t % 1000;
    if (H.birds) { lifeFrame(H.birds, cam, t, Math.min(0.1, Math.max(0, t - (H.last || 0)))); H.last = t; }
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
    H.gulls.me.visible = hypot(cam.x - T.x, cam.z - T.z) < (H.gulls.near);
    for (const k of H.kites) {
        const x = k.x + Math.sin(t * 0.43 + k.ph) * 5 + 7, z = k.z + Math.sin(t * 0.31 + k.ph * 2) * 5, h = k.y + k.high + Math.sin(t * 0.9 + k.ph) * 1.8;
        k.me.position.set(x, h, z); k.me.rotation.set(-0.3, 1.1 + Math.sin(t * 0.7 + k.ph) * 0.3, Math.sin(t * 1.1 + k.ph) * 0.22);
        _p.set(x - k.x, h - k.y - 1.3, z - k.z);
        k.line.position.set(k.x, k.y + 1.3, k.z); k.line.scale.set(1, _p.length(), 1); k.line.quaternion.setFromUnitVectors(Y, _p.normalize());
    }
    moving(t);
    if (H.beam) { H.beam.rotation.y = t * 0.9; H.blink.visible = t % 1.6 < 0.35; }
}
