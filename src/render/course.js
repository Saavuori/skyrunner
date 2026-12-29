// ---------- challenges: what stands in the world ----------
// The painted line across a runway, the floating gates and the floats along the sea (src/run.js). A handful of draws, each
// made once and kept, so that trying again costs nothing. Unlit, in their own colours: they read against sea, sky and rock
// at noon and at sunset alike.
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { lin, scene } from "./graphics.js";
import { lineAt } from "../challenges.js";

const made = new Map();
let shown = null;
// (the gates are unlit and the eye's bloom takes what is brighter than white: kept below it, so their edges stay clear. The next
// one in full gold, those after it pale)
const GOLD = lin("#ffc935"), WHITE = lin("#ffffff"), NEXT = lin("#ffc935").multiplyScalar(0.55), LATER = lin("#e8d8a8").multiplyScalar(0.22), RED = lin("#e0392f"), GREEN = lin("#38c46a"), ORANGE = lin("#ff7a1a");
// (vertex colours, so a course's parts go into one draw)
const paint = (g, c) => { const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3); g.setAttribute("color", new THREE.BufferAttribute(a, 3)); g.deleteAttribute("uv"); return g; };
const flat = o => new THREE.MeshBasicNodeMaterial({ toneMapped: false, ...o });
const mesh = (parts, o = {}) => { const g = mergeGeometries(parts); parts.forEach(p => p.dispose()); const m = new THREE.Mesh(g, flat({ vertexColors: true, ...o })); m.matrixAutoUpdate = false; return m; };

// the line across the runway, its squares gold and white, and a post with a ball at each end
function spotCourse(G) {
    const { dir, mark, rw } = G, across = { x: -dir.z, z: dir.x }, parts = [];
    const n = 8, w = rw.hw * 2 / n, turn = Math.atan2(across.x, across.z);
    for (let i = 0; i < n; i++) for (const row of [-1, 1]) {
        const c = -rw.hw + (i + 0.5) * w, along = row * 1.2;
        const g = new THREE.PlaneGeometry(w, 2.4).rotateX(-Math.PI / 2).rotateY(turn - Math.PI / 2);
        g.translate(mark.x + across.x * c + dir.x * along, mark.y + 0.09, mark.z + across.z * c + dir.z * along);
        parts.push(paint(g, (i + (row > 0)) % 2 ? RED : WHITE));
    }
    for (const side of [-1, 1]) {
        const x = mark.x + across.x * side * (rw.hw + 3), z = mark.z + across.z * side * (rw.hw + 3);
        parts.push(paint(new THREE.CylinderGeometry(0.3, 0.3, 9, 6).translate(x, mark.y + 4.5, z), WHITE));
        parts.push(paint(new THREE.SphereGeometry(1.9, 10, 8).translate(x, mark.y + 10, z), RED));
    }
    // (the ground falls and rises under the paint: a little nearer the eye)
    return { objects: [mesh(parts, { polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })] };
}

// each gate a frame the size of its opening, with a balloon on each top corner; one draw of bars and one of balloons, their
// colours set gate by gate
function gateCourse(G) {
    const n = G.gates.length, bar = new THREE.CylinderGeometry(1, 1, 1, 8, 1, true), ball = new THREE.SphereGeometry(1, 12, 9);
    const bars = new THREE.InstancedMesh(bar, flat(), n * 4), balls = new THREE.InstancedMesh(ball, flat(), n * 2);
    const M = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), p = new THREE.Vector3(), s = new THREE.Vector3(), R = 0.55;
    G.gates.forEach((g, i) => {
        const a = g.hdg * Math.PI / 180, rx = Math.cos(a), rz = Math.sin(a), [y0, y1] = g.y, h = y1 - y0, side = new THREE.Vector3(rx, 0, rz);
        const put = (k, x, y, z, axis, len) => bars.setMatrixAt(i * 4 + k, M.compose(p.set(x, y, z), q.setFromUnitVectors(up, axis), s.set(R, len, R)));
        for (const [k, e] of [[0, -1], [1, 1]]) { put(k, g.x + rx * e * g.w, y0 + h / 2, g.z + rz * e * g.w, up, h); balls.setMatrixAt(i * 2 + k, M.compose(p.set(g.x + rx * e * g.w, y1 + 2.6, g.z + rz * e * g.w), q.identity(), s.set(2.2, 2.6, 2.2))); }
        put(2, g.x, y1, g.z, side, g.w * 2); put(3, g.x, y0, g.z, side, g.w * 2);
    });
    // every colour set before the first draw: the next gate gold, the rest pale
    for (let i = 0; i < n * 4; i++) bars.setColorAt(i, i < 4 ? NEXT : LATER);
    for (let i = 0; i < n * 2; i++) balls.setColorAt(i, i < 2 ? RED : RED.clone().multiplyScalar(0.45));
    bars.computeBoundingSphere(); balls.computeBoundingSphere();
    const kept = (m, count) => Array.from({ length: count }, (_, i) => { const x = new THREE.Matrix4(); m.getMatrixAt(i, x); return x; });
    const set = { bars: kept(bars, n * 4), balls: kept(balls, n * 2) }, NONE = new THREE.Matrix4().makeScale(0, 0, 0);
    let at = "";
    const state = (next, got) => {
        const key = next + ":" + got.join("");
        if (key === at) return;
        at = key;
        // (a gate flown is taken away at once: the camera follows the aircraft through it)
        for (let i = 0; i < n; i++) {
            for (let k = 0; k < 4; k++) { bars.setColorAt(i * 4 + k, i === next ? NEXT : LATER); bars.setMatrixAt(i * 4 + k, i < next ? NONE : set.bars[i * 4 + k]); }
            for (let k = 0; k < 2; k++) { balls.setColorAt(i * 2 + k, i === next ? RED : RED.clone().multiplyScalar(0.45)); balls.setMatrixAt(i * 2 + k, i < next ? NONE : set.balls[i * 2 + k]); }
        }
        bars.instanceColor.needsUpdate = balls.instanceColor.needsUpdate = bars.instanceMatrix.needsUpdate = balls.instanceMatrix.needsUpdate = true;
    };
    return { objects: [bars, balls], frame: R => state(R.next, R.got) };
}

// floats on the sea along the line, every 25 m, and two tall posts with a bar at each end
function skimCourse(G) {
    const step = 25, n = Math.floor(G.len / step) + 1;
    const float = mergeGeometries([
        paint(new THREE.CylinderGeometry(0.45, 0.6, 0.7, 8).translate(0, 0.25, 0), ORANGE),
        paint(new THREE.CylinderGeometry(0.07, 0.07, 1.4, 5).translate(0, 1.2, 0), WHITE),
        paint(new THREE.SphereGeometry(0.28, 8, 6).translate(0, 2, 0), ORANGE),
    ]);
    const floats = new THREE.InstancedMesh(float, flat({ vertexColors: true }), n), M = new THREE.Matrix4();
    for (let i = 0; i < n; i++) { const a = lineAt(G.line, i * step); floats.setMatrixAt(i, M.makeTranslation(a.x, 0, a.z)); floats.setColorAt(i, i % 4 ? WHITE : GOLD); }
    floats.computeBoundingSphere();
    const parts = [];
    for (const [s, c] of [[0, GREEN], [G.len, RED]]) {
        const a = lineAt(G.line, s), wide = G.C.wide;
        for (const side of [-1, 1]) {
            const x = a.x - a.dz * side * wide, z = a.z + a.dx * side * wide;
            parts.push(paint(new THREE.CylinderGeometry(0.5, 0.5, 14, 8).translate(x, 6, z), c), paint(new THREE.SphereGeometry(1.8, 10, 8).translate(x, 14, z), c));
        }
    }
    // the narrows: a post each side with a ball at the top, its top as high as the wheels may be
    const N = G.C.narrows;
    for (const s of N.at) {
        const a = lineAt(G.line, s);
        for (const side of [-1, 1]) {
            const x = a.x - a.dz * side * N.w, z = a.z + a.dx * side * N.w;
            parts.push(paint(new THREE.CylinderGeometry(0.35, 0.5, N.under + 0.5, 8).translate(x, (N.under - 0.5) / 2, z), WHITE), paint(new THREE.SphereGeometry(1, 10, 8).translate(x, N.under, z), RED));
        }
    }
    return { objects: [floats, mesh(parts)] };
}
const BUILD = { spot: spotCourse, gates: gateCourse, skim: skimCourse };
export function buildCourse(G) {
    dropCourse();
    // (the island may have moved since: a course is made anew for another place)
    const key = `${G.C.id}.${G.isle.X}.${G.isle.Z}`;
    let c = made.get(key);
    if (!c) { c = BUILD[G.C.kind](G); made.set(key, c); for (const o of c.objects) { o.frustumCulled = true; o.name = "course"; } }
    for (const o of c.objects) scene.add(o);
    shown = c;
}
export function dropCourse() { if (shown) for (const o of shown.objects) scene.remove(o); shown = null; }
// each frame of a run: the gates' colours
export function courseFrame(run) { if (shown && shown.frame && run) shown.frame(run); }
