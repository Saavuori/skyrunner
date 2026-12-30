import * as THREE from "three";
import { V3, clamp } from "../util.js";
import { movers } from "../render/shadowkeep.js";
import { UP, canvas, canvasTex, glowTex, lin, phys, scene, std } from "../render/graphics.js";
import { mirrors } from "../render/sky.js";

// ---------- the aeroplane (metres; forward is -Z, wings at y 0.72, wheels touch at y -1.55) ----------
function crs(a, b, c, d, t) { const t2 = t * t, t3 = t2 * t; return 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (3 * b - a - 3 * c + d) * t3); }
function station(S, z) {
    let i = 0; while (i < S.length - 2 && z > S[i + 1][0]) i++;
    const t = clamp((z - S[i][0]) / (S[i + 1][0] - S[i][0]), 0, 1), g = k => crs(S[Math.max(0, i - 1)][k], S[i][k], S[i + 1][k], S[Math.min(S.length - 1, i + 2)][k], t);
    return [g(1), g(2), g(3)];
}
// a body of rounded-rectangle (superellipse) sections swept along Z; th runs from the belly up the right side
export function loft(S, { seg = 36, steps = 56, t0 = -Math.PI / 2, t1 = Math.PI * 1.5, z0 = S[0][0], z1 = S[S.length - 1][0], grow = 0, n = 2.7 } = {}) {
    const pos = [], uv = [], idx = [], zA = S[0][0], zB = S[S.length - 1][0];
    for (let j = 0; j <= steps; j++) {
        const z = z0 + (z1 - z0) * j / steps, [hw, hh, yc] = station(S, z);
        for (let i = 0; i <= seg; i++) {
            const th = t0 + (t1 - t0) * i / seg, c = Math.cos(th), s = Math.sin(th);
            pos.push((hw + grow) * Math.sign(c) * Math.abs(c) ** (2 / n), yc + (hh + grow) * Math.sign(s) * Math.abs(s) ** (2 / n), z);
            uv.push((th + Math.PI / 2) / (Math.PI * 2), (z - zA) / (zB - zA));
        }
    }
    for (let j = 0; j < steps; j++) for (let i = 0; i < seg; i++) { const a = j * (seg + 1) + i, b = a + seg + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals();
    return g;
}
// a cambered aerofoil (NACA 4-digit shape) swept along X; the chord runs along +Z from the leading edge
function aerofoilSurface(xs, chordAt, leAt, yAt, thick, camber, colorAt) {
    const prof = [], N = 14;
    for (let i = 0; i <= N; i++) prof.push((1 - Math.cos(Math.PI * i / N)) / 2);
    const yt = x => 5 * thick * (0.2969 * Math.sqrt(x) - 0.126 * x - 0.3516 * x * x + 0.2843 * x ** 3 - 0.1036 * x ** 4);
    const yc = x => camber ? (x < 0.4 ? camber / 0.16 * (0.8 * x - x * x) : camber / 0.36 * (0.2 + 0.8 * x - x * x)) : 0;
    const ring = [...prof.slice().reverse().map(x => [x, yc(x) + yt(x)]), ...prof.slice(1).map(x => [x, yc(x) - yt(x)])];
    const pos = [], col = [], idx = [], R = ring.length, cc = new THREE.Color();
    xs.forEach(X => { const c = chordAt(X), le = leAt(X), y0 = yAt(X); colorAt(X, cc); for (const [u, v] of ring) { pos.push(X, y0 + v * c, le + u * c); col.push(cc.r, cc.g, cc.b); } });
    for (let j = 0; j < xs.length - 1; j++) for (let i = 0; i < R - 1; i++) { const a = j * R + i, b = a + R; idx.push(a, b, a + 1, b, b + 1, a + 1); }
    const last = (xs.length - 1) * R;
    for (let i = 1; i < R - 1; i++) { idx.push(0, i, i + 1); idx.push(last, last + i + 1, last + i); }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx); g.computeVertexNormals();
    return g;
}
// livery on the fuselage: u goes round (0 belly, 0.25 right side, 0.5 top, 0.75 left side), v runs nose to tail
function paintTexture() {
    const [c, g] = canvas(1024, 1024);
    g.save(); g.scale(1, 2);
    g.fillStyle = "#f4f3ef"; g.fillRect(0, 0, 1024, 512);
    g.fillStyle = "#c8c9c6"; g.fillRect(0, 0, 60, 512); g.fillRect(964, 0, 60, 512);
    g.fillStyle = "#b5261d"; g.fillRect(0, 0, 1024, 90);
    // cheat line along both sides, sweeping up towards the tail
    for (const [u0, dir] of [[256, 1], [768, -1]]) {
        g.fillStyle = "#b5261d"; g.beginPath(); g.moveTo(u0 - dir * 36, 80); g.lineTo(u0 - dir * 14, 80); g.lineTo(u0 + dir * 34, 512); g.lineTo(u0 + dir * 2, 512); g.closePath(); g.fill();
        g.fillStyle = "#d9a13a"; g.beginPath(); g.moveTo(u0 - dir * 10, 80); g.lineTo(u0 - dir * 6, 80); g.lineTo(u0 + dir * 44, 512); g.lineTo(u0 + dir * 38, 512); g.closePath(); g.fill();
    }
    g.fillStyle = "#2a2d31"; g.fillRect(0, 88, 1024, 3);
    g.strokeStyle = "rgba(60,60,60,0.35)"; g.lineWidth = 1.5;   // panel seams and the cabin doors
    for (const y of [210, 300, 380]) { g.beginPath(); g.moveTo(0, y); g.lineTo(1024, y); g.stroke(); }
    for (const u0 of [256, 768]) g.strokeRect(u0 - 70, 112, 140, 88);
    g.restore();
    // registration below the cheat line, reading forwards on both sides
    g.fillStyle = "#1f2a44"; g.font = "bold 100px Arial, Helvetica, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
    const reg = "OH-SKY", sx = 158 / g.measureText(reg).width, sy = 1.25, cy = (2.25 + 3.72) / 8.42 * 1024;
    g.setTransform(0, -sx, -sy, 0, 187, cy); g.fillText(reg, 0, 0);
    g.setTransform(0, sx, sy, 0, 837, cy); g.fillText(reg, 0, 0);
    const t = canvasTex(c, true, false); t.flipY = false;
    return t;
}
export const PM = {
    paint: phys("#ffffff", { map: paintTexture() }),
    white: phys("#ffffff", { vertexColors: true }),
    solid: phys("#f4f3ef"), red: phys("#b5261d"), spinner: phys("#f4f3ef", { metalness: 0.3, roughness: 0.22 }),
    glass: phys("#1e2c36", { roughness: 0.03, metalness: 0.3, envMapIntensity: 1.6 }),
    metal: std("#9aa0a6", { metalness: 0.85, roughness: 0.32 }), tyre: std("#1a1a1a", { roughness: 0.92 }),
    blade: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.3, transparent: true }),
    bladeSolid: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.3 }),
    gold: std("#c9952f", { metalness: 0.85, roughness: 0.28 }),
};
mirrors(Object.values(PM));
// plane: what the game moves about; proc: the procedural model in it, the fallback when the authored model (plane/rig.js)
// hasn't loaded, which plane/aircraft.js puts beside it
export const plane = new THREE.Group(), proc = new THREE.Group();
plane.add(proc);
// fuselage stations: z, half width, half height, centre height
export const FUS = [[-3.72, 0.3, 0.28, -0.09], [-3.5, 0.45, 0.39, -0.11], [-3.0, 0.54, 0.48, -0.12], [-2.3, 0.58, 0.53, -0.11], [-1.6, 0.61, 0.68, 0.03], [-0.4, 0.62, 0.685, 0.035], [0.6, 0.57, 0.63, 0.05], [1.6, 0.44, 0.5, 0.08], [2.8, 0.29, 0.35, 0.15], [3.9, 0.17, 0.23, 0.25], [4.7, 0.04, 0.07, 0.31]];
export function mesh(geo, m, parent = proc, shadow = true) { const o = new THREE.Mesh(geo, m); o.castShadow = shadow; o.receiveShadow = true; parent.add(o); return o; }
mesh(loft(FUS), PM.paint);
// windscreen and side windows sit just proud of the skin
mesh(loft(FUS, { z0: -2.25, z1: -1.58, t0: 0.55, t1: Math.PI - 0.55, seg: 18, steps: 10, grow: 0.012 }), PM.glass, proc, false);
for (const [a, b] of [[0.15, 1.0], [Math.PI - 1.0, Math.PI - 0.15]]) {
    mesh(loft(FUS, { z0: -1.5, z1: -0.45, t0: a, t1: b, seg: 8, steps: 8, grow: 0.012 }), PM.glass, proc, false);
    mesh(loft(FUS, { z0: -0.32, z1: 0.42, t0: a + 0.1, t1: b - 0.1, seg: 6, steps: 6, grow: 0.012 }), PM.glass, proc, false);
}
export const wing = new THREE.Group(); proc.add(wing);
const WHITE = lin("#f4f3ef"), RED = lin("#b5261d"), CUFF = lin("#7f878e"), STRIPE = lin("#d9a13a");
export const wingChord = X => (X = Math.abs(X), X < 2.6 ? 1.5 : 1.5 - (X - 2.6) * 0.13 - (X > 4.95 ? 0.15 : 0));
export const wingLE = X => -1.25 + (Math.abs(X) < 2.6 ? 0 : (Math.abs(X) - 2.6) * 0.04);
const wingY = X => 0.72 + Math.abs(X) * 0.022;
// the upper surface at chord fraction u, for parts that sit on the wing
export const wingTop = (X, u) => wingY(X) + (5 * 0.12 * (0.2969 * Math.sqrt(u) - 0.126 * u - 0.3516 * u * u + 0.2843 * u ** 3 - 0.1036 * u ** 4) + (u < 0.4 ? 0.125 * (0.8 * u - u * u) : 0.02 / 0.36 * (0.2 + 0.8 * u - u * u))) * wingChord(X);
// paired sections make the colour change sharply at the stripes, cuffs and tips that upgrades paint on
const WX = [2.58, 2.6, 3.4, 3.5, 3.52, 3.8, 3.82, 4.2, 4.3, 4.32, 4.58, 4.6, 4.95, 5.1];
export const wingMesh = mesh(aerofoilSurface([...WX.map(x => -x).reverse(), -1.6, -0.6, 0, 0.6, 1.6, ...WX], wingChord, wingLE, wingY, 0.12, 0.02, (X, c) => c.copy(Math.abs(X) > 4.59 ? RED : WHITE)), PM.white, wing);
export function paintWing(lv) {
    const p = wingMesh.geometry.attributes.position, c = wingMesh.geometry.attributes.color;
    for (let i = 0; i < p.count; i++) {
        const X = Math.abs(p.getX(i)), u = (p.getZ(i) - wingLE(X)) / wingChord(X);
        const k = X > (lv >= 3 ? 4.31 : 4.59) ? RED : lv >= 4 && X > 3.51 && X < 3.81 ? STRIPE : lv >= 1 && X > 2.59 && u < 0.2 ? CUFF : WHITE;
        c.setXYZ(i, k.r, k.g, k.b);
    }
    c.needsUpdate = true;
}
export const tankGeo = (r, len) => { const pts = []; for (let i = 0; i <= 10; i++) { const t = i / 10; pts.push(new THREE.Vector2(r * Math.sin(Math.PI * t) ** 0.6, (t - 0.5) * len)); } const geo = new THREE.LatheGeometry(pts, 14); geo.rotateX(Math.PI / 2); return geo; };
export const tipTanks = [-1, 1].map(s => { const m = mesh(tankGeo(0.2, 1.9), PM.gold, wing); m.position.set(s * 5.25, 0.83, -0.55); return m; });
export function hinge(parent, x, y, z) { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; }
function slab(parent, w, h, d, m, x, y, z) { const o = mesh(new THREE.BoxGeometry(w, h, d), m, parent); o.position.set(x, y, z); return o; }
export const flapL = hinge(wing, -1.75, 0.74, 0.25), flapR = hinge(wing, 1.75, 0.74, 0.25);
export const flapSlabs = [slab(flapL, 2.0, 0.06, 0.42, PM.solid, 0, 0, 0.2), slab(flapR, 2.0, 0.06, 0.42, PM.solid, 0, 0, 0.2)];
export const ailL = hinge(wing, -3.7, 0.79, 0.2), ailR = hinge(wing, 3.7, 0.79, 0.2);
slab(ailL, 1.75, 0.05, 0.36, PM.solid, 0, 0, 0.17); slab(ailR, 1.75, 0.05, 0.36, PM.solid, 0, 0, 0.17);
export const spL = hinge(wing, -2.1, 0.87, -0.75), spR = hinge(wing, 2.1, 0.87, -0.75);
slab(spL, 1.5, 0.025, 0.36, PM.metal, 0, 0, 0.18); slab(spR, 1.5, 0.025, 0.36, PM.metal, 0, 0, 0.18);
// wing struts from the lower fuselage to the wing
for (const s of [-1, 1]) {
    const a = new V3(s * 0.55, -0.42, -0.75), b = new V3(s * 2.7, 0.66, -0.7);
    const geo = new THREE.CylinderGeometry(0.045, 0.06, a.distanceTo(b), 8); geo.scale(1.8, 1, 0.6);
    const m = mesh(geo, PM.solid, wing);
    m.position.copy(a).add(b).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(UP, b.clone().sub(a).normalize());
}
mesh(aerofoilSurface([-1.75, -1.6, -1.0, 0, 1.0, 1.6, 1.75], X => 0.82 - Math.abs(X) * 0.08, X => 3.6 + Math.abs(X) * 0.05, () => 0.36, 0.09, 0, (X, c) => c.copy(WHITE)), PM.white);
export const elev = hinge(proc, 0, 0.36, 4.42); slab(elev, 3.1, 0.05, 0.36, PM.solid, 0, 0, 0.17);
{
    const sh = new THREE.Shape(); sh.moveTo(3.35, 0.42); sh.lineTo(4.45, 0.42); sh.lineTo(4.45, 1.6); sh.lineTo(4.12, 1.66); sh.quadraticCurveTo(3.7, 0.95, 3.35, 0.42);
    const geo = new THREE.ExtrudeGeometry(sh, { depth: 0.08, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.025, bevelSegments: 2, steps: 1 });
    geo.rotateY(-Math.PI / 2); geo.translate(0.04, 0, 0);
    mesh(geo, PM.red);
}
export const rudder = hinge(proc, 0, 0.42, 4.47);
{ const sh = new THREE.Shape(); sh.moveTo(0, 0); sh.lineTo(0.38, 0.06); sh.lineTo(0.34, 1.12); sh.lineTo(0, 1.18); sh.lineTo(0, 0); const geo = new THREE.ExtrudeGeometry(sh, { depth: 0.05, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.015, bevelSegments: 1 }); geo.rotateY(-Math.PI / 2); geo.translate(0.025, 0, 0); mesh(geo, PM.red, rudder); }
// spinner and two-blade propeller, with a blur disc that takes over as the engine spins up
export let spinner;
{
    const pts = [[0.25, 0], [0.24, 0.09], [0.2, 0.18], [0.12, 0.26], [0.0, 0.31]].map(([r, y]) => new THREE.Vector2(r, y));
    const geo = new THREE.LatheGeometry(pts, 24); geo.rotateX(-Math.PI / 2);
    spinner = mesh(geo, PM.spinner); spinner.position.set(0, -0.05, -3.72);
}
export const prop = new THREE.Group(); prop.position.set(0, -0.05, -3.86); proc.add(prop);
// a twisted blade, narrowing to the tip; sweep bends it back into a scimitar
function bladeGeo(w, sweep, body) {
    const geo = new THREE.BoxGeometry(w, 0.92, 0.035, 1, 12, 1); geo.translate(0, 0.52, 0);
    const p = geo.attributes.position, cols = [], tip = lin("#f2c230"), root = lin(body);
    for (let i = 0; i < p.count; i++) { const y = p.getY(i), tw = 0.75 - y * 0.5, x = p.getX(i) * (1 - y * 0.35) + sweep * (y - 0.06) ** 2, z = p.getZ(i); p.setX(i, x * Math.cos(tw) - z * Math.sin(tw)); p.setZ(i, x * Math.sin(tw) + z * Math.cos(tw)); const c = y > 0.85 ? tip : root; cols.push(c.r, c.g, c.b); }
    geo.setAttribute("color", new THREE.Float32BufferAttribute(cols, 3)); geo.computeVertexNormals();
    return geo;
}
// propeller by level: blade shape and count
const PROPS = [[bladeGeo(0.13, 0, "#2a2c2f"), 2], [bladeGeo(0.18, 0, "#2a2c2f"), 2], [bladeGeo(0.15, 0, "#2a2c2f"), 3], [bladeGeo(0.17, 0.14, "#2a2c2f"), 3], [bladeGeo(0.15, 0.14, "#2a2c2f"), 4], [bladeGeo(0.15, 0.14, "#c4c9ce"), 4]];
let propLv = -1;
export function setProp(lv) {
    if (lv === propLv) return;
    propLv = lv;
    while (prop.children.length) prop.remove(prop.children[0]);
    const [geo, n] = PROPS[lv];
    for (let i = 0; i < n; i++) mesh(geo, PM.blade, prop).rotation.z = i * Math.PI * 2 / n;
}
setProp(0);
export const discMat = new THREE.MeshBasicMaterial({ map: (() => { const [c, g] = canvas(128, 128), gr = g.createRadialGradient(64, 64, 8, 64, 64, 64); gr.addColorStop(0, "rgba(40,40,44,0.5)"); gr.addColorStop(0.85, "rgba(40,40,44,0.32)"); gr.addColorStop(0.9, "rgba(240,200,60,0.5)"); gr.addColorStop(1, "rgba(240,200,60,0)"); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); return canvasTex(c, true, false); })(), transparent: true, depthWrite: false, opacity: 0, side: THREE.DoubleSide });
export const disc = new THREE.Mesh(new THREE.CircleGeometry(0.98, 40), discMat); disc.position.copy(prop.position); disc.userData.live = true; proc.add(disc);
// the twin's engines: a nacelle under each wing with its own spinner, three-blade propeller and blur disc
export const twinParts = [], twinProps = [];
for (const sd of [-1, 1]) {
    const g = new THREE.Group(); g.position.set(sd * 2.05, 0.5, -1.1); g.visible = false; proc.add(g);
    const body = mesh(new THREE.CylinderGeometry(0.27, 0.2, 2.2, 18).rotateX(Math.PI / 2), PM.solid, g); body.castShadow = true;
    const sp = mesh(spinner.geometry, PM.spinner, g); sp.position.set(0, 0, -1.1); sp.scale.setScalar(0.72);
    const pr = new THREE.Group(); pr.position.z = -1.22; g.add(pr);
    for (let i = 0; i < 3; i++) { const b = new THREE.Mesh(PROPS[2][0], PM.blade); b.rotation.z = i * 2.094; b.scale.setScalar(0.82); pr.add(b); }
    const dk = new THREE.Mesh(new THREE.CircleGeometry(0.8, 32), discMat); dk.position.z = -1.22; dk.userData.live = true; g.add(dk);
    twinParts.push(g); twinProps.push(pr);
}
// fixed tricycle gear: each leg hangs from a hinge on the belly and slides up as its spring compresses
export const gearPiv = [], gearParts = [];
const tyreGeo = new THREE.TorusGeometry(0.21, 0.09, 10, 20); tyreGeo.rotateY(Math.PI / 2);
const hubGeo = new THREE.CylinderGeometry(0.13, 0.13, 0.14, 14); hubGeo.rotateZ(Math.PI / 2);
// a teardrop wheel spat, open enough at the bottom for the tyre to show
const spatGeo = (() => { const pts = []; for (let i = 0; i <= 12; i++) { const t = i / 12; pts.push(new THREE.Vector2(0.36 * Math.sin(Math.PI * Math.min(1, t * 1.25)) ** 0.7 * (1 - t * 0.35), -0.5 + t * 1.15)); } const g = new THREE.LatheGeometry(pts, 18); g.rotateX(Math.PI / 2); g.scale(0.45, 0.85, 1); return g; })();
for (const [x, z] of [[1.2, 0.1], [-1.2, 0.1], [0, -2.4]]) {
    const px = x * 0.45, dx = x - px, piv = hinge(proc, px, -0.6, z);
    gearPiv.push(piv);
    const leg = mesh(new THREE.CylinderGeometry(0.035, 0.06, Math.hypot(dx, 0.65), 8), PM.metal, piv); leg.position.set(dx / 2, -0.325, 0); leg.rotation.z = Math.atan2(dx, 0.65);
    const tyre = mesh(tyreGeo, PM.tyre, piv); tyre.position.set(dx, -0.65, 0);
    const hub = mesh(hubGeo, PM.metal, piv); hub.position.set(dx, -0.65, 0);
    const spat = mesh(spatGeo, PM.red, piv); spat.position.set(dx, -0.58, 0); spat.visible = false;
    gearParts.push({ leg, tyre, hub, spat });
}
// navigation lights, strobes and the beacon
const glow = (color, size, parent, x, y, z) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: lin(color).multiplyScalar(0.4), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })); s.scale.set(size, size, 1); s.position.set(x, y, z); s.userData.live = true; parent.add(s); return s; };
glow("#ff2a20", 0.7, wing, -5.12, 0.83, -0.55); glow("#2aff5a", 0.7, wing, 5.12, 0.83, -0.55);
export const strobes = [glow("#ffffff", 1.8, wing, -5.12, 0.83, -0.35), glow("#ffffff", 1.8, wing, 5.12, 0.83, -0.35)];
export const beacon = glow("#ff3020", 0.9, proc, 0, 1.72, 4.3);
// a landing light in the left wing, on from dusk to dawn: it lights the runway in front of you on the way in
export const landLight = new THREE.SpotLight(lin("#fff4e0"), 0, 420, 0.32, 0.55, 0);
// It stands in the scene, not in the aircraft, and is carried along (carryLamp, once a frame): a light that is hidden with the aircraft changes the
// number of lights, and three.js then makes every lit material in the world anew. A crash, and starting again after it, stood still for seconds
//   at, to: where the lamp is and what it points at, in the aircraft's own frame; level: how bright the hour makes it; lent: a fire has it (plane/wreck.js)
export const LAMP = { at: new V3(-1.6, 0.6, -1.2), to: new V3(-1.6, -14, -80), level: 0, lent: false,
    set(level) { LAMP.level = level; if (!LAMP.lent) landLight.intensity = level; },
    back() { LAMP.lent = false; landLight.color.copy(LAMP_COLOR); landLight.angle = 0.32; landLight.penumbra = 0.55; landLight.distance = 420; landLight.intensity = LAMP.level; } };
const LAMP_COLOR = landLight.color.clone();
scene.add(landLight, landLight.target);
export function carryLamp() {
    if (LAMP.lent) return;
    landLight.position.copy(LAMP.at).applyQuaternion(plane.quaternion).add(plane.position); landLight.target.position.copy(LAMP.to).applyQuaternion(plane.quaternion).add(plane.position);
}
// cockpit: cabin lining, glare shield and an instrument panel drawn live; only shown in the cockpit view
export const cockpit = new THREE.Group(); cockpit.userData.live = true; cockpit.visible = false; proc.add(cockpit);
export const [panelCanvas, pctx] = canvas(1024, 300);
export const panelTex = canvasTex(panelCanvas, true, false);
{
    const lining = std("#9a9b98", { side: THREE.BackSide, roughness: 0.9 });
    cockpit.add(new THREE.Mesh(loft(FUS, { z0: -2.3, z1: 0.6, t0: -Math.PI - 0.12, t1: 0.12, seg: 18, steps: 14, grow: -0.03 }), lining));
    for (const [a, b] of [[0.1, 0.6], [Math.PI - 0.6, Math.PI - 0.1]]) cockpit.add(new THREE.Mesh(loft(FUS, { z0: -2.3, z1: -1.5, t0: a, t1: b, seg: 6, steps: 6, grow: -0.03 }), lining));
    cockpit.add(new THREE.Mesh(loft(FUS, { z0: -1.58, z1: 0.6, t0: 1.0, t1: Math.PI - 1.0, seg: 8, steps: 10, grow: -0.03 }), lining));
    const face = new THREE.Mesh(new THREE.PlaneGeometry(1.12, 0.33), new THREE.MeshBasicMaterial({ map: panelTex, toneMapped: false })); face.position.set(0, 0.26, -1.92); face.rotation.x = -0.12; cockpit.add(face);
    const shield = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.05, 0.32), std("#18191b", { roughness: 0.95 })); shield.position.set(0, 0.43, -1.86); cockpit.add(shield);
    const below = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.5, 0.05), std("#2b2d30")); below.position.set(0, -0.16, -1.9); cockpit.add(below);
    const yoke = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.018, 8, 20, Math.PI), std("#151515")); yoke.rotation.z = Math.PI; yoke.position.set(-0.3, 0.05, -1.6); cockpit.add(yoke);
}
scene.add(plane); movers.set(plane, 1);
// the parts that move (control surfaces, propellers, gear legs): render/batch.js leaves them out when it merges the
// rest of the airframe into one mesh per material
for (const o of [flapL, flapR, ailL, ailR, spL, spR, elev, rudder, prop, ...twinProps, ...gearPiv]) o.userData.moves = true;
// (the landing light belongs to the plane, whichever model is drawn: plane/aircraft.js moves it to the model's lamp)
