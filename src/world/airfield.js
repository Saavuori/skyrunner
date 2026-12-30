import * as THREE from "three";
import { remade } from "../render/engine.js";
import { V3, rng } from "../util.js";
import { landH } from "./islands.js";
import { DEF, FREE, devMode, reach, save } from "../progress.js";
import { EASY, island, islandOf } from "./islands.js";
import { land, setLand } from "./jobs.js";
import { canvas, canvasTex, lightSprites, lin, scene, std, tileNoise } from "../render/graphics.js";
import { SHORE } from "../render/sea.js";
import { buildLand, papis, setPapis, setSocks, socks } from "./vegetation.js";
import { rwGlowMat } from "./daytime.js";
import { PM, proc, wingMesh } from "../plane/model.js";
import { dressProc, dressed } from "../plane/upgrades.js";
import { parkedCopy, whenModel } from "../plane/aircraft.js";
import { frameOf } from "../plane/frame.js";
import { AC } from "../progress.js";
import { bake, cloneBaked } from "../render/batch.js";
import { AIRFIELD, STRIP_LOOK } from "../data/scenery.js";
import { kit } from "./envkit.js";
import { addProp, dropProps } from "./props.js";
import { airfieldReady, onAirfieldModels, onStripTextures, sceneryDrop } from "./scenery.js";
import { stripMaps } from "./ground.js";
import { stripSkin } from "./stripskin.js";
import { scanned, DIGITS, realStrip, stripMaterial } from "./scanground.js";
import { inLandLight } from "../render/landlight.js";
import { epicIsles } from "./epic.js";
import { draw } from "../render/tier.js";

// the authored islands near enough to be built (world/epicland.js says which): refreshLand puts their strips up
export const epicNear = new Set();

// the runway numbers: one material for every strip, its texture all 36 numbers in a 6 × 6 grid (a new material is a new
// shader to prepare, tens of milliseconds on a phone, and the generated world builds strips as the aircraft flies)
let NUM_MAT = null;
function numMat() {
    if (NUM_MAT) return NUM_MAT;
    NUM_MAT = std("#dddbd3", Object.assign({ transparent: true, alphaTest: 0.4, roughness: 0.7 }, decal(4)));
    inLandLight(NUM_MAT, null, true);
    NUM_MAT.map = designator(); NUM_MAT.needsUpdate = true;
    return NUM_MAT;
}
// where number n's (1 to 36) plate is in that texture: (u, v) of the plate's corners scaled into its cell
const numUV = (n, u, v) => { const k = n - 1, c = k % 6, r = Math.floor(k / 6); return [(c + u) / 6, (5 - r + v) / 6]; };

// ---------- airfield ----------
function asphaltTexture() {
    const S = 256, n = tileNoise(S, [[16, 0.4], [64, 0.35], [128, 0.25]], 5), [c, g] = canvas(S, S), img = g.createImageData(S, S), r = rng(9);
    for (let i = 0; i < S * S; i++) { const v = 58 + n[i] * 36 + (r() - 0.5) * 26; img.data[i * 4] = v; img.data[i * 4 + 1] = v + 1; img.data[i * 4 + 2] = v + 3; img.data[i * 4 + 3] = 255; }
    g.putImageData(img, 0, 0);
    g.strokeStyle = "rgba(20,20,22,0.5)"; g.lineWidth = 1;
    for (let k = 0; k < 6; k++) { g.beginPath(); let x = r() * S, y = r() * S; g.moveTo(x, y); for (let j = 0; j < 8; j++) { x += (r() - 0.5) * 30; y += (r() - 0.5) * 30; g.lineTo(x, y); } g.stroke(); }
    return canvasTex(c);
}
// mown grass, until the Blender set is in: mottled green (its colour comes from the strip's own, STRIP_LOOK; the
// mowing stripes are the vertices')
function grassStripTexture() {
    const S = 256, n = tileNoise(S, [[8, 0.3], [32, 0.35], [128, 0.35]], 41), [c, g] = canvas(S, S), img = g.createImageData(S, S), r = rng(43);
    for (let i = 0; i < S * S; i++) {
        const v = 0.82 + n[i] * 0.3 + (r() - 0.5) * 0.14;
        img.data[i * 4] = 100 * v; img.data[i * 4 + 1] = 128 * v; img.data[i * 4 + 2] = 70 * v; img.data[i * 4 + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    return canvasTex(c);
}
function gravelTexture() {
    const S = 256, n = tileNoise(S, [[8, 0.3], [32, 0.3], [128, 0.4]], 57), [c, g] = canvas(S, S), img = g.createImageData(S, S), r = rng(61);
    for (let i = 0; i < S * S; i++) {
        const k = r(), v = 92 + n[i] * 42 + (k - 0.5) * 56, warm = k > 0.82 ? 26 : 14;
        img.data[i * 4] = v + warm; img.data[i * 4 + 1] = v + warm * 0.45; img.data[i * 4 + 2] = v - 10; img.data[i * 4 + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    return canvasTex(c);
}
// packed earth: warm brown, with darker wheel-worn patches and a few stones
function dirtTexture() {
    const S = 256, n = tileNoise(S, [[16, 0.35], [48, 0.35], [128, 0.3]], 73), [c, g] = canvas(S, S), img = g.createImageData(S, S), r = rng(79);
    for (let i = 0; i < S * S; i++) {
        const k = r(), v = 0.78 + n[i] * 0.34 + (k - 0.5) * 0.12, stone = k > 0.985 ? 1.25 : 1;
        img.data[i * 4] = 150 * v * stone; img.data[i * 4 + 1] = 118 * v * stone; img.data[i * 4 + 2] = 84 * v * stone; img.data[i * 4 + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    return canvasTex(c);
}
function stripesTexture(a, b, n) {
    const [c, g] = canvas(64, 64);
    for (let i = 0; i < n; i++) { g.fillStyle = i % 2 ? b : a; g.fillRect(0, i * 64 / n, 64, 64 / n); }
    return canvasTex(c);
}
function ribsTexture() {
    const [c, g] = canvas(128, 16);
    for (let x = 0; x < 128; x++) { const v = 170 + 60 * Math.sin(x / 128 * Math.PI * 16) | 0; g.fillStyle = `rgb(${v},${v + 3},${v + 6})`; g.fillRect(x, 0, 1, 16); }
    return canvasTex(c);
}
const decal = n => ({ polygonOffset: true, polygonOffsetFactor: -n, polygonOffsetUnits: -n });
const AF = {
    asphalt: std("#ffffff", Object.assign({ map: asphaltTexture(), roughness: 0.9 }, decal(2))),
    apron: std("#ffffff", Object.assign({ roughness: 0.9 }, decal(2))),
    grass: std("#ffffff", Object.assign({ map: grassStripTexture(), roughness: 0.95 }, decal(2))),
    gravel: std("#ffffff", Object.assign({ map: gravelTexture(), roughness: 0.97 }, decal(2))),
    dirt: std("#ffffff", Object.assign({ map: dirtTexture(), roughness: 1 }, decal(2))),
    worn: std("#6b5a43", Object.assign({ roughness: 1, transparent: true, opacity: 0.25, depthWrite: false }, decal(3))),
    marker: std("#f4f4ef", { roughness: 0.6 }),
    paint: std("#dddbd3", Object.assign({ roughness: 0.75 }, decal(4))),
    rubber: std("#151515", Object.assign({ roughness: 0.9, transparent: true, opacity: 0.4, depthWrite: false }, decal(3))),
    hangar: std("#ffffff", { map: ribsTexture(), metalness: 0.55, roughness: 0.42, side: THREE.DoubleSide }),
    dark: std("#1c1e21", { roughness: 0.9 }), wall: std("#e9e6df", { roughness: 0.85 }), roof: std("#9a3b2e", { roughness: 0.7 }),
    tank: std("#f4f4f2", { roughness: 0.35, metalness: 0.2 }), glass: std("#1d2a33", { roughness: 0.08, metalness: 0.1 }), pole: std("#c9ccd0", { metalness: 0.6, roughness: 0.4 }),
    sock: std("#ffffff", { map: stripesTexture("#ff6a10", "#f6f6f6", 5), side: THREE.DoubleSide, roughness: 0.8 }),
    bulb: new THREE.MeshBasicMaterial({ color: "#ffffff", toneMapped: false }), papi: new THREE.MeshBasicMaterial({ color: "#ffffff", toneMapped: false }),
};
AF.apron.map = AF.asphalt.map;
// (all but the lamps go into the hills' shadow with the ground round them; what lies flat on the strip, pixel by pixel)
for (const [k, m] of Object.entries(AF)) if (k !== "bulb" && k !== "papi") inLandLight(m, null, ["asphalt", "apron", "paint", "rubber", "worn"].includes(k));
// The unpaved strips coloured per vertex (STRIP_LOOK): one material a surface for every such strip, its picture scaled
// by the inverse of its own average so that the vertices' colour is the colour seen
const meanOf = t => {
    if (!t || !t.image) return null;
    if (t.userData.mean) return t.userData.mean;
    // (averaged in linear light, from 64 × 64 samples: a sRGB average of a mottled picture is too dark)
    const N = 64, [, g] = canvas(N, N);
    try { g.drawImage(t.image, 0, 0, N, N); } catch { return null; }
    const d = g.getImageData(0, 0, N, N).data, m = [0, 0, 0], c = new THREE.Color();
    for (let i = 0; i < N * N; i++) { c.setRGB(d[i * 4] / 255, d[i * 4 + 1] / 255, d[i * 4 + 2] / 255, THREE.SRGBColorSpace); m[0] += c.r / (N * N); m[1] += c.g / (N * N); m[2] += c.b / (N * N); }
    return (t.userData.mean = m.map(v => Math.max(0.02, v)));
};
const LOOKM = {};
for (const [k, tex] of [["grass", grassStripTexture], ["gravel", gravelTexture], ["dirt", dirtTexture]]) LOOKM[k] = std("#ffffff", Object.assign({ map: tex(), roughness: 0.97, vertexColors: true }, decal(2)));
function evenOut(m) { const a = meanOf(m.map); if (a) m.color.setRGB(1 / a[0], 1 / a[1], 1 / a[2]); }
for (const m of Object.values(LOOKM)) evenOut(m);
// a strip's colour, linear: its tone, with the ground's round it (sRGB 0 to 255) mixed in where given
function lookColour(surf, ground) {
    const L = STRIP_LOOK[surf], t = new THREE.Color(L.tone), out = [t.r, t.g, t.b];
    if (!ground) return out;
    const g = new THREE.Color().setRGB(Math.min(1, ground[0] / 255 * L.light), Math.min(1, ground[1] / 255 * L.light * L.green), Math.min(1, ground[2] / 255 * L.light * L.blue), THREE.SRGBColorSpace);
    return [out[0] + (g.r - out[0]) * L.ground, out[1] + (g.g - out[1]) * L.ground, out[2] + (g.b - out[2]) * L.ground];
}
// the colour on each vertex of a flat piece w wide, segs across: the mowing stripes along it, a triangle wave (each
// stripe fades into the next)
function lookColours(geo, col, surf) {
    const L = STRIP_LOOK[surf], P = geo.attributes.position, a = new Float32Array(P.count * 3), w = geo.userData.w, segs = geo.userData.segs;
    for (let i = 0; i < P.count; i++) {
        const k = Math.round((P.getX(i) + w / 2) / (w / segs)), f = 1 + (k % 2 ? -L.stripes : L.stripes);
        a[i * 3] = col[0] * f; a[i * 3 + 1] = col[1] * f; a[i * 3 + 2] = col[2] * f;
    }
    geo.setAttribute("color", new THREE.BufferAttribute(a, 3));
}
// the Blender sets (assets/env/textures) on the strips once they are in: asphalt, the concrete apron, gravel
// (world/ground.js stripMaps); the grass strips keep their mown stripes
function useStripTextures() {
    for (const [k, m] of [["paved", AF.asphalt], ["apron", AF.apron], ["gravel", AF.gravel], ["dirt", AF.dirt]]) {
        const t = stripMaps(k);
        if (!t) continue;
        remade(m, m => { Object.assign(m, t); m.color.setRGB(1, 1, 1); m.roughness = 1; m.normalScale.set(0.8, 0.8); });
    }
    for (const [k, m] of Object.entries(LOOKM)) {
        const t = stripMaps(k);
        if (!t) continue;
        remade(m, m => { Object.assign(m, t); evenOut(m); m.roughness = 1; m.normalScale.set(0.8, 0.8); });
    }
}
onStripTextures(useStripTextures);
const BULB = lin("#fff4d0"), GREEN = lin("#5dff7a");
const bulbGeo = new THREE.SphereGeometry(0.22, 8, 6); bulbGeo.userData.shared = true;
const papiGeo = new THREE.BoxGeometry(2.4, 1.0, 1.2); papiGeo.userData.shared = true;
export const PAPI_W = new THREE.Color("#ffffff"), PAPI_R = lin("#ff2a1a");
function scaleUV(geo, su, sv) { const u = geo.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * su, u.getY(i) * sv); return geo; }
// every runway number, 01 to 36, in one texture (a cell of 160 × 240 each), so all strips share a material
function designator() {
    const W = 160, H = 240, [c, g] = canvas(W * 6, H * 6);
    g.fillStyle = "#fff"; g.textAlign = "center"; g.textBaseline = "middle";
    g.font = `bold ${Math.round(H * 0.78)}px Arial, Helvetica, sans-serif`;
    for (let n = 1; n <= 36; n++) { const k = n - 1; g.save(); g.translate(W * (k % 6 + 0.5), H * (Math.floor(k / 6) + 0.52)); g.scale(0.62, 1.15); g.fillText(String(n).padStart(2, "0"), 0, 0); g.restore(); }
    return canvasTex(c, true, false);
}
function quads(list, y) {
    const P = [];
    for (const [cx, cz, w, l] of list) { const x0 = cx - w / 2, x1 = cx + w / 2, z0 = cz - l / 2, z1 = cz + l / 2; P.push(x0, y, z0, x0, y, z1, x1, y, z0, x1, y, z0, x0, y, z1, x1, y, z1); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.computeVertexNormals();
    return g;
}
// The strip in two batches (render/batch.js merges each into one mesh per material): the surface and its lights,
// always drawn, and the detail (paint, marks, boards, buildings, PAPI, windsock, the parked plane), which
// vegFrame hides when the airfield is too far off to make it out. An airfield is about a dozen draw calls near, and
// three far.
// opts, for the generated world's strips (world/fields.js), built in a group of their own placed in the frame:
//   ground(x, z): the ground's height at (x, z) of that group (else the island's landH); owner: the props' owner
//   (world/props.js, its copies placed with it); models: which of the airfield's buildings stand there (else all);
//   lights: edge lights and PAPI (else all strips have them); sister: a parked sister ship on High (else yes);
//   groundColour: the ground's colour round the strip (sRGB, 0 to 255), which its unpaved surface takes on (STRIP_LOOK);
//   merge: an array the buildings' copies that never move go into ({ model, m, skip }, m in the group's parent's frame),
//   for the caller to merge (world/props.js mergedProps), instead of props of their own
export function buildRunway(is, opts = {}) {
    is.rwOpts = opts;
    const rw = is.rw, g = new THREE.Group(), r = rng(is.n * 31 + 5), paved = rw.surf === "paved" || !rw.surf;
    const near = new THREE.Group(); near.userData.bakeRoot = true; g.add(near);
    g.position.set(rw.x, rw.elev, rw.z);
    // turn to the runway's heading, then tilt along it with its slope
    g.rotation.order = "YXZ";
    g.rotation.set(-Math.atan(rw.slope || 0), Math.atan2(rw.dx, rw.dz), 0);
    g.updateMatrix();
    // the Blender buildings (world/props.js) in place of the procedural ones, once all of them have loaded: a copy at
    // (x, z) in the strip's frame, level, standing on the ground, turned yaw degrees from the strip's heading
    const env = airfieldReady(), heading = g.rotation.y, lights = opts.lights !== false, models = opts.models || null;
    is.afOwner = opts.owner || { x: rw.x, z: rw.z, R: rw.len / 2 + 150 };
    const ground = opts.ground || ((x, z) => landH(is, x, z));
    // the ground's height at (x, z) of the strip's frame, in that frame
    const groundAt = (x, z) => { const [wx, wz] = wxz(g, x, z); return ground(wx, wz) - 0.05 - rwElevAt0(rw, g, x, z); };
    const envProp = (model, x, z, yaw, parts, skip) => {
        const w = new V3(x, 0, z).applyMatrix4(g.matrix), m = new THREE.Matrix4().compose(new V3(w.x, ground(w.x, w.z) - 0.05, w.z), new THREE.Quaternion().setFromAxisAngle(new V3(0, 1, 0), heading + yaw * Math.PI / 180), new V3(1, 1, 1));
        // (the copies that never move, handed back to be merged when asked: opts.merge)
        if (opts.merge && !parts) { opts.merge.push({ model, m, skip }); return null; }
        return addProp(is.afOwner, model, m, "prop", parts, skip);
    };
    // local frame: +Z runs along the runway, +X across towards the hangar
    // an unpaved strip coloured per vertex (STRIP_LOOK): every generated one (opts.ground: the ground's colour round
    // it), and the home islands' grass ones
    const look = !paved && STRIP_LOOK[rw.surf] && (opts.groundColour || rw.surf === "grass") ? rw.surf : null, lookCol = look && lookColour(look, opts.groundColour);
    // an authored island's strip in its own ground (world/stripskin.js)
    const skin = !paved && opts.runway ? stripSkin(opts.runway, opts.groundColour) : null;
    const laid = (w, l, x, z, ruts) => {
        const geo = new THREE.PlaneGeometry(w, l, 1, 1); geo.rotateX(-Math.PI / 2);
        const P = geo.attributes.position, at = new Float32Array(P.count * 2), of = new Float32Array(P.count * 3);
        for (let i = 0; i < P.count; i++) { at[i * 2] = P.getX(i); at[i * 2 + 1] = P.getZ(i); of[i * 3] = (w - 2) / 2; of[i * 3 + 1] = (l - 8) / 2; of[i * 3 + 2] = ruts; }
        geo.setAttribute("aAt", new THREE.BufferAttribute(at, 2)); geo.setAttribute("aOf", new THREE.BufferAttribute(of, 3));
        const me = new THREE.Mesh(geo, skin); me.position.set(x, ruts ? 0.022 : 0.02, z); me.receiveShadow = true; g.add(me); return me;
    };
    const flat = (w, l, m, x, z) => {
        const segs = m.vertexColors ? Math.max(1, Math.round(w / STRIP_LOOK[look].stripeW)) : 1;
        const geo = scaleUV(new THREE.PlaneGeometry(w, l, segs, 1), w / 12, l / 12); geo.rotateX(-Math.PI / 2);
        if (m.vertexColors) { geo.userData.w = w; geo.userData.segs = segs; lookColours(geo, lookCol, look); }
        const me = new THREE.Mesh(geo, m); me.position.set(x, 0.02, z); me.receiveShadow = true; g.add(me); return me;
    };
    const scan = paved && !opts.ground && scanned(is);   // the scanned surfaces (world/scanground.js)
    const SM = scan ? stripMaterial("paved", AF.asphalt) : paved ? AF.asphalt : look ? LOOKM[look] : AF[rw.surf];
    const strip = skin ? laid(rw.hw * 2 + 4, rw.len + 12, 0, 0, 1) : flat(rw.hw * 2 + 2, rw.len + 8, SM, 0, 0), real = scan && realStrip();
    // (a real one draws its own paint: how long it is and its two numbers, at +Z and at -Z)
    const numberAt = e => Math.round((Math.atan2(-e * rw.dx, e * rw.dz) * 180 / Math.PI + 360) % 360 / 10) || 36;
    if (real) { DIGITS.map = numMat().map; const n = strip.geometry.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = rw.len; a[i * 3 + 1] = numberAt(1); a[i * 3 + 2] = numberAt(-1); } strip.geometry.setAttribute("strip", new THREE.BufferAttribute(a, 3)); }
    const AM = scan ? stripMaterial("apron", AF.apron) : paved ? AF.apron : SM;
    if (skin) { laid(18, 18, rw.hw + 7, 0, 0); laid(42, 80, rw.hw + 30, 0, 0); }
    else { flat(16, 14, AM, rw.hw + 7, 0); flat(40, 76, AM, rw.hw + 30, 0); }
    // paved: all white paint in one mesh (edge lines, centre line, threshold bars, aiming points) and tyre marks.
    // grass and gravel can't be painted: white marker boards line the edges and the thresholds, and the wheels
    // have worn two tracks down the middle
    const W = [], tyre = [], boards = [];
    if (real) ; else if (paved) {
        for (const s of [-1, 1]) W.push([s * (rw.hw - 0.9), 0, 0.9, rw.len - 4]);
        for (let z = -rw.len / 2 + 72; z < rw.len / 2 - 72; z += 34) W.push([0, z + 10, 0.9, 20]);
    } else {
        for (let z = -rw.len / 2; z <= rw.len / 2 + 0.1; z += 25) for (const s of [-1, 1]) boards.push([s * (rw.hw + 0.4), z, 0.5, 1.6]);
        if (!skin) for (const s of [-1, 1]) tyre.push([s * 1.25, 0, 0.8, rw.len - 30]);
        // lumps of white coral along both edges, as the islanders lay them
        if (opts.runway && opts.runway.edge === "coral") for (let z = -rw.len / 2 - 3, i = 0; z <= rw.len / 2 + 3; z += 2.1, i++) for (const s of [-1, 1]) boards.push([s * (rw.hw + 1.2 + 0.7 * ((i * 0.618 + s + 1) % 1)), z + 0.8 * ((i * 0.414 + s + 1) % 1), 0.4 + 0.55 * ((i * 0.381 + s * 0.2 + 1) % 1), 0.45 + 0.75 * ((i * 0.772 + 1 + s * 0.3) % 1), (i * 2.4 + s) % 3.1]);
    }
    // with the Blender PAPI (assets/env/airfield/papi.glb) the lights are its lenses, in housings (props) beside them
    const PK = env && kit("papi"), lensGeo = PK && PK.lods[0].get("papi|K_PAPILens");
    const papi = new THREE.InstancedMesh(lensGeo || papiGeo, AF.papi, 8);
    for (let k = 0; k < 8; k++) papi.setColorAt(k, PAPI_W);
    papi.frustumCulled = false; if (lights) near.add(papi);
    for (const e of [-1, 1]) {
        if (real) for (let k = 0; k < 14 * 5; k++) r();   // (the chances its tyre marks would have drawn)
        else if (paved) {
            for (let k = 0; k < 8; k++) W.push([(k < 4 ? -1 : 1) * (2.6 + (k % 4) * 2.5), e * (rw.len / 2 - 20), 1.6, 30]);
            for (const s of [-1, 1]) W.push([s * rw.hw * 0.45, e * (rw.len / 2 - 125), 4, 32]);
            // tyre marks where everyone touches down
            for (let k = 0; k < 14; k++) { const s = r() < 0.5 ? -1 : 1; tyre.push([s * (1.2 + r() * 2.2) + (r() - 0.5), e * (rw.len / 2 - 110 - r() * 120), 0.25 + r() * 0.3, 8 + r() * 30]); }
        } else for (let k = 0; k < 6; k++) boards.push([(k - 2.5) * (rw.hw * 2 - 3) / 5, e * (rw.len / 2 - 2), 2.2, 0.5]);
        // runway number: the heading of an aircraft landing over this end, readable on the approach
        const hdg = (Math.atan2(-e * rw.dx, e * rw.dz) * 180 / Math.PI + 360) % 360, num = String(Math.round(hdg / 10) || 36).padStart(2, "0");
        const dgeo = new THREE.PlaneGeometry(6.5, 10); dgeo.rotateX(-Math.PI / 2);
        const uv = dgeo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, ...numUV(+num, uv.getX(i), uv.getY(i)));
        const d = new THREE.Mesh(dgeo, numMat()); d.position.set(0, 0.03, e * (rw.len / 2 - 52)); if (e < 0) d.rotation.y = Math.PI; d.receiveShadow = true; if (!real) near.add(d);
        // the PAPI's four lights: instances of one box, coloured and placed each frame (main.js)
        const at = new V3(0, 0, e * (rw.len / 2 - 90)).applyMatrix4(g.matrix);
        if (lights) papis.push({ inst: papi, base: papis.filter(p => p.inst === papi).length * 4, z: e * (rw.len / 2 - 90), at, atL: at.clone(), is, hw: rw.hw, y: lensGeo ? groundAt(-(rw.hw + 8), e * (rw.len / 2 - 90)) : 0.7, q: lensGeo ? new THREE.Quaternion().setFromAxisAngle(new V3(0, 1, 0), e < 0 ? Math.PI : 0) : undefined });
        if (lights && lensGeo) for (let k = 0; k < 4; k++) envProp("papi", -(rw.hw + 8 + k * 6), e * (rw.len / 2 - 90), e < 0 ? 180 : 0, null, ["K_PAPILens"]);
    }
    if (W.length) { const pm = new THREE.Mesh(quads(W, 0.03), AF.paint); pm.receiveShadow = true; near.add(pm); }
    if (tyre.length) { const worn = new THREE.Mesh(quads(tyre, 0.035), paved ? AF.rubber : AF.worn); worn.userData.small = true; near.add(worn); }
    if (boards.length) {
        const bg = new THREE.BoxGeometry(1, 0.35, 1), bm = new THREE.InstancedMesh(bg, AF.marker, boards.length), o = new THREE.Object3D();
        boards.forEach(([x, z, w, l, turn = 0], i) => { o.position.set(x, 0.17, z); o.rotation.y = turn; o.scale.set(w, 1, l); o.updateMatrix(); bm.setMatrixAt(i, o.matrix); });
        bm.castShadow = bm.receiveShadow = true; near.add(bm);
    }
    // edge lights every 50 m, green threshold lights at both ends (none at a generated bush strip)
    const spots = [];
    if (lights) {
    for (let z = -rw.len / 2; z <= rw.len / 2 + 0.1; z += 50) for (const s of [-1, 1]) spots.push([s * (rw.hw + 1.2), z]);
    const bl = new THREE.InstancedMesh(bulbGeo, AF.bulb, spots.length + 16), dm = new THREE.Object3D();
    // with the Blender fittings under them the bulbs are their lenses: smaller, on top
    if (env) { dm.scale.setScalar(0.4); for (const [x, z] of spots) envProp("runway_edge_light", x, z, 0, null, ["K_EdgeLens"]); }
    spots.forEach(([x, z], i) => { dm.position.set(x, env ? 0.43 : 0.35, z); dm.updateMatrix(); bl.setMatrixAt(i, dm.matrix); bl.setColorAt(i, BULB); });
    for (let i = 0; i < 16; i++) { dm.position.set(-rw.hw + 1 + (i % 8) * (rw.hw * 2 - 2) / 7, 0.3, (i < 8 ? -1 : 1) * (rw.len / 2 + 3)); dm.updateMatrix(); bl.setMatrixAt(spots.length + i, dm.matrix); bl.setColorAt(spots.length + i, GREEN); }
    bl.frustumCulled = false; bl.userData.small = true;
    near.add(bl);
    {
        const P = [], C = [];
        for (const [x, z] of spots) { P.push(x, 0.5, z); C.push(1, 0.9, 0.7); }
        for (let i = 0; i < 16; i++) { P.push(-rw.hw + 1 + (i % 8) * (rw.hw * 2 - 2) / 7, 0.45, (i < 8 ? -1 : 1) * (rw.len / 2 + 3)); C.push(0.3, 1, 0.45); }
        const pts = lightSprites(rwGlowMat, { aPos: [P, 3], aCol: [C, 3] }); pts.renderOrder = 2; g.add(pts); is.glow = pts;
    }
    }
    // the Blender hangar, terminal, fuel tank, tower and windsock (data/scenery.js AIRFIELD)
    if (env) for (const A of AIRFIELD) {
        if (A.paved && !paved) continue;
        if (models && !models.includes(A.model)) continue;
        const z = A.fromEnd !== undefined ? -rw.len / 2 + A.fromEnd : A.along, x = rw.hw + A.across;
        if (A.model !== "windsock") { envProp(A.model, x, z, A.yaw); continue; }
        // the sock swivels on its own: the group the render loop turns with the wind (main.js) carries it
        const sockP = new THREE.Group(); sockP.position.set(x, 7.2 + groundAt(x, z), z); sockP.userData.moves = true; near.add(sockP);
        const parts = {}; Object.defineProperty(parts, "Sock", { get: () => sockP.matrixWorld, enumerable: true });
        envProp("windsock", x, z, A.yaw, parts);
        socks.push({ p: sockP, gr: g.rotation.y, gr0: g.rotation.y, is });
    }
    // arched hangar facing the runway, fuel tank, small terminal
    const hx = rw.hw + 39, has = m => !models || models.includes(m);
    if (!env) {
    if (has("hangar")) {
    const arch = new THREE.Mesh(scaleUV(new THREE.CylinderGeometry(11, 11, 20, 24, 1, true, 0, Math.PI), 6, 1).rotateZ(Math.PI / 2), AF.hangar);
    arch.scale.set(1, 0.78, 1); arch.position.set(hx, 0, -14); arch.castShadow = arch.receiveShadow = true; near.add(arch);
    const halfDisc = new THREE.CircleGeometry(11, 24, 0, Math.PI);
    const back = new THREE.Mesh(halfDisc, AF.wall); back.rotation.y = Math.PI / 2; back.scale.set(1, 0.78, 1); back.position.set(hx + 10, 0, -14); near.add(back);
    const door = new THREE.Mesh(halfDisc, AF.dark); door.rotation.y = -Math.PI / 2; door.scale.set(1, 0.78, 1); door.position.set(hx - 9.6, 0, -14); near.add(door);
    }
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 6.5, 20), AF.tank); tank.rotation.z = Math.PI / 2; tank.position.set(hx + 2, 1.9, 22); tank.castShadow = true; near.add(tank);
    for (const dz of [-2, 2]) { const leg = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.6, 2.4), AF.dark); leg.position.set(hx + 2 + dz, 0.3, 22); near.add(leg); }
    if (has("terminal")) {
    const term = new THREE.Mesh(new THREE.BoxGeometry(9, 4.2, 16), AF.wall); term.position.set(hx + 1, 2.1, 42); term.castShadow = term.receiveShadow = true; near.add(term);
    const band = new THREE.Mesh(new THREE.BoxGeometry(9.1, 1.2, 14), AF.glass); band.position.set(hx + 1, 2.6, 42); near.add(band);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(10, 0.35, 17), AF.roof); roof.position.set(hx + 1, 4.35, 42); roof.castShadow = true; near.add(roof);
    }
    // windsock
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 7, 8), AF.pole); pole.position.set(rw.hw + 14, 3.5, -rw.len / 2 + 40); near.add(pole);
    const sockP = new THREE.Group(); sockP.position.set(rw.hw + 14, 6.8, -rw.len / 2 + 40); sockP.userData.moves = true; near.add(sockP);
    const sock = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.45, 2.8, 14, 1, true), AF.sock); sock.rotation.z = -Math.PI / 2; sock.position.x = 1.45; sockP.add(sock);
    socks.push({ p: sockP, gr: g.rotation.y, gr0: g.rotation.y, is });
    }
    // a sister ship parked on the apron
    // a stock sister ship, so your upgraded plane stands out next to it
    if (draw().sister && opts.sister !== false) {
        // the aircraft's far model (plane/aircraft.js) once it has loaded, else a copy of the procedural one
        const id = AC[save.plane] ? save.plane : "runner";
        let pp = parkedCopy(id);
        if (pp) is.sister = "model";
        else {
            const keep = dressed;
            dressProc(DEF.up);
            pp = cloneBaked(proc); pp.visible = true;
            dressProc(keep);
            is.sister = "procedural";
        }
        // nothing on it moves, so all of it is merged with the airfield's detail (the copies are the airfield's own)
        pp.traverse(o => { o.userData.plane = true; delete o.userData.moves; if (o.userData.live) o.visible = false; if (o.material === PM.blade) o.material = PM.bladeSolid; if (o.geometry === wingMesh.geometry) { o.geometry = o.geometry.clone(); o.userData.plane = false; } });
        pp.position.set(rw.hw + 24, is.sister !== "model" || !frameOf(id).tyre ? 1.53 : -frameOf(id).tyre - 0.02, 16); pp.rotation.set(0, Math.PI * 0.62, 0);
        near.add(pp);
    }
    bake(near); bake(g);
    is.detail = near;
    is.rwGroup = g; is.rwEnv = env;
    return g;
}
// a point of the strip's frame in the world, and the strip's own surface height there
const wxz = (g, x, z) => { const w = new V3(x, 0, z).applyMatrix4(g.matrix); return [w.x, w.z]; };
const rwElevAt0 = (rw, g, x, z) => new V3(x, 0, z).applyMatrix4(g.matrix).y;
export function dropRunway(is) {
    if (is.afOwner) dropProps(is.afOwner);
    setPapis(papis.filter(p => p.is !== is)); setSocks(socks.filter(p => p.is !== is));
}
function dropLand(is) {
    sceneryDrop(is);
    dropRunway(is);
    scene.remove(is.mesh);
    is.mesh.traverse(o => {
        if (o.geometry && !o.geometry.userData.shared && !o.userData.plane) o.geometry.dispose();
        if (o.material && o.material.userData.own) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); }
    });
    is.mesh = null; is.veg = null;
}
// the airfield models have arrived: every strip built without them is built again with them (and the generated
// world's, world/fields.js)
// (kept on the function, not in a let: world/fields.js may set it while this module is still being evaluated)
export function setGenRebuild(f) { setGenRebuild.f = f; }
function buildAgain(is) {
    const old = is.rwGroup;
    dropRunway(is);
    is.mesh.remove(old);
    old.traverse(o => { if (o.geometry && !o.geometry.userData.shared && !o.userData.plane) o.geometry.dispose(); if (o.material && o.material.userData.own) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); } });
    // (an island that lays its own strip (data/isleview.js runway) keeps it when the models arrive; the others are built plain)
    is.mesh.add(buildRunway(is, is.rwOpts && is.rwOpts.runway ? is.rwOpts : undefined));
}
onAirfieldModels(() => {
    if (setGenRebuild.f) setGenRebuild.f();
    for (const is of land) if (is.mesh && is.rwGroup && !is.rwEnv) buildAgain(is);
});
// developer mode and free flying: the home islands near the aircraft, built however far the player has got (devmode.js)
export const extraLand = new Set();
export function refreshLand(rebuild) {
    if (!devMode() && !FREE) extraLand.clear();
    const want = new Set();
    const max = reach();
    // (in free flying any island can come next: those near the aircraft, not those next along the chain)
    if (!FREE) for (let k = Math.max(0, max - 1); k <= max + 2; k++) { const is = island(k); want.add(is); is.islets.forEach(t => want.add(t)); if (k <= max + 1) want.add(island(EASY + k)); }
    const at = islandOf(save.at);
    if (!at.gen) want.add(at);
    // where the load aboard goes, and the strip picked to fly to (the hub's Fly to list or the map); the generated
    // world's strips are built by world/fields.js
    const dest = [];
    if (save.job) dest.push(save.job.to);
    if (save.dest) dest.push(save.dest);
    // the authored islands' strips (world/epicland.js draws the ground they stand on): all of an island's once it is near
    for (const e of epicIsles) if (epicNear.has(e.key) || at.epic === e || extraLand.has(e.main) || dest.some(id => islandOf(id).epic === e)) { want.add(e.main); e.places.forEach(p => want.add(p)); }
    for (const is of extraLand) if (!is.epic) { want.add(is); is.islets.forEach(t => want.add(t)); }
    for (const id of dest) { const is = islandOf(id); if (is.gen || is.epic) continue; want.add(is); is.islets.forEach(t => want.add(t)); }
    for (const is of land) if ((rebuild || !want.has(is)) && is.mesh) dropLand(is);
    setLand([...want]);
    for (const is of land) if (!is.mesh) buildLand(is);
    SHORE.dirty = true;
}
// the airfields built before the far models arrived have a procedural sister ship: build them again with the model (the airfield alone, not its island: that took half a second)
for (const id of Object.keys(AC)) whenModel(id, 1).then(g => { if (g && land.some(is => is.sister === "procedural") && (AC[save.plane] ? save.plane : "runner") === id) for (const is of land) if (is.sister === "procedural" && is.mesh && is.rwGroup) buildAgain(is); });
