import * as THREE from "three";
import { attribute, cameraViewMatrix, cos, float, normalize, sin, varying, vec3, vec4 } from "three/tsl";
import { KINDS, REEFS } from "../data/reeflife.js";
import { makeReef } from "./reef.js";
import { SHAPES } from "./reefshapes.js";
import { puff } from "./seaspray.js";
import { seaRing } from "../render/sea.js";
import { st } from "../flight/physics.js";
import { lightAt, tallHaze } from "../world/epicland.js";
import { tierOf } from "../render/tier.js";

// ---------- a reef's animals, drawn ----------
// src/life/reef.js says where each is and what it does; this draws them, one instanced draw a kind (six or seven draws), and turns
// what they do into rings and spray. Everything an animal needs is in its instance's numbers, written each frame: the shader moves
// wings, flippers and tails from them. Nothing comes into view at a line: out to KINDS far they shrink over the last sixth.
export const REEFVIEW = { key: "", drawn: 0, draws: 0, triangles: 0, met: null, R: null };
const low = () => tierOf({ high: false, balanced: true }, "reef");
const viewDir = v => normalize(cameraViewMatrix.mul(vec4(v, 0)).xyz);

// aI: where (from the island's middle) and heading; aJ: its beat's phase, how hard, its size, its pitch; aK: roll, fold
function material(V) {
    const I = attribute("aI", "vec4"), J = attribute("aJ", "vec4"), Kk = attribute("aK", "vec2"), F = attribute("aFlex", "vec3"), p0 = attribute("position", "vec3"), n0 = attribute("normal", "vec3");
    const wave = sin(J.x.sub(F.z)).mul(J.y), fold = Kk.y;
    let p = p0.add(vec3(F.y.mul(wave), F.x.mul(wave), 0));
    // folded wings (a diving or a sitting bird): drawn in and swept back
    p = vec3(p.x.mul(fold.mul(F.x.sign()).mul(0.78).oneMinus()), p.y, p.z.sub(p.x.abs().mul(fold).mul(F.x.sign()).mul(0.55)));
    // (the normal leans with the beat)
    let n = n0.add(vec3(F.x.mul(cos(J.x.sub(F.z))).mul(J.y).mul(p0.x.sign()).mul(-0.9), 0, 0));
    const rz = (v, a) => vec3(v.x.mul(cos(a)).sub(v.y.mul(sin(a))), v.x.mul(sin(a)).add(v.y.mul(cos(a))), v.z), rx = (v, a) => vec3(v.x, v.y.mul(cos(a)).sub(v.z.mul(sin(a))), v.y.mul(sin(a)).add(v.z.mul(cos(a)))), ry = (v, a) => vec3(v.x.mul(cos(a)).add(v.z.mul(sin(a))), v.y, v.z.mul(cos(a)).sub(v.x.mul(sin(a))));
    const turn = v => ry(rx(rz(v, Kk.x), J.w.negate()), I.w);
    const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.55, metalness: 0, side: THREE.DoubleSide });
    m.positionNode = turn(p.mul(J.z)).add(I.xyz);
    m.normalNode = varying(viewDir(turn(normalize(n))));
    m.colorNode = vec4(attribute("aCol", "vec3").mul(varying(lightAt(V.U, I.xz.add(vec3(V.isle.X, 0, V.isle.Z).xz)))), float(1));
    m.hazeNode = tallHaze;
    return m;
}

function build(V, Q) {
    const R = Q.reef;
    for (const kind of Object.keys(R.kinds)) {
        const src = SHAPES[kind](), list = R.kinds[kind], g = new THREE.InstancedBufferGeometry();
        for (const k in src.attributes) g.setAttribute(k, src.attributes[k]); g.setIndex(src.index); g.instanceCount = 0;
        const I = new THREE.InstancedBufferAttribute(new Float32Array(list.length * 4), 4), J = new THREE.InstancedBufferAttribute(new Float32Array(list.length * 4), 4), K = new THREE.InstancedBufferAttribute(new Float32Array(list.length * 2), 2);
        g.setAttribute("aI", I); g.setAttribute("aJ", J); g.setAttribute("aK", K); g.userData.shared = false;
        const me = new THREE.Mesh(g, material(V)); me.frustumCulled = false; me.visible = false; me.name = "reef " + kind; me.position.set(V.isle.X, 0, V.isle.Z);
        V.group.add(me); Q.meshes.push({ kind, me, list, I, J, K, tris: src.index.count / 3 });
    }
    const t = tracks(V, R.D.tracks); if (t) { V.group.add(t); Q.still.push(t); }
}

// where turtles have hauled out: two rows of flipper marks from the water up to a scraped hollow, and the turtle in it
function tracks(V, T) {
    if (!T) return null;
    const C = V.isle.C, pos = [], col = [], idx = [];
    const vert = (x, z, lift, c) => { pos.push(x, C.ground(x, z) + lift, z); col.push(...c); return pos.length / 3 - 1; };
    const patch = (x, z, fx, fz, l, w, c) => { const a = vert(x + fx * l - fz * w, z + fz * l + fx * w, 0.05, c), b = vert(x + fx * l + fz * w, z + fz * l - fx * w, 0.05, c), d = vert(x - fx * l - fz * w, z - fz * l + fx * w, 0.05, c), e = vert(x - fx * l + fz * w, z - fz * l - fx * w, 0.05, c); idx.push(a, d, b, b, d, e); };
    const dark = [0.2, 0.15, 0.085];
    let n = 0;
    for (let k = 0; k < 400 && n < T.n; k++) {
        const a = k * 2.399963, d = Math.sqrt((k % 97) / 97) * T.r * 1.6, x = T.at[0] + Math.cos(a) * d, z = T.at[1] + Math.sin(a) * d, h = C.ground(x, z);
        if (h < 0.7 || h > 2.2) continue;
        // down the slope to the water
        const gx = C.ground(x + 3, z) - C.ground(x - 3, z), gz = C.ground(x, z + 3) - C.ground(x, z - 3), l = Math.hypot(gx, gz); if (l < 0.02) continue;
        const fx = -gx / l, fz = -gz / l; let s = 1.5, ok = false;
        for (let i = 0; i < 90; i++) { const X = x + fx * s, Z = z + fz * s, g = C.ground(X, Z); if (g < 0.02) { ok = i > 4; break; } for (const side of [-1, 1]) patch(X - fz * side * 0.62 + fx * (side > 0 ? 0.3 : 0), Z + fx * side * 0.62 + fz * (side > 0 ? 0.3 : 0), fx, fz, 0.14, 0.3, dark); patch(X, Z, fx, fz, 0.32, 0.09, dark); s += 0.7; }
        if (!ok) continue;
        patch(x, z, fx, fz, 1.1, 0.95, [0.28, 0.21, 0.12]); n++;
    }
    if (!idx.length) return null;
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("aCol", new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); g.computeBoundingSphere();
    const m = new THREE.MeshStandardNodeMaterial({ roughness: 1, metalness: 0, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    m.colorNode = vec4(attribute("aCol", "vec3"), float(1)); m.hazeNode = tallHaze;
    const me = new THREE.Mesh(g, m); me.position.set(V.isle.X, 0, V.isle.Z); me.receiveShadow = true; me.name = "reef tracks";
    return me;
}

export function makeReefView(V) { return REEFS[V.isle.key] ? { reef: null, meshes: [], still: [], low: low() } : null; }
export function dropReefView(Q) { for (const q of Q.meshes) { q.me.material.dispose(); q.me.geometry.dispose(); } for (const m of Q.still) { m.material.dispose(); m.geometry.dispose(); } REEFVIEW.met = REEFVIEW.R = null; }

// spray and rings for what one of them did, at x, z (from the island's middle)
function show(V, e, cx, cz) {
    const x = V.isle.X + e.x, z = V.isle.Z + e.z, d = Math.hypot(cx - e.x, cz - e.z), s = e.size;
    if (d > 1400) return;
    seaRing(x, z, Math.min(1, 0.4 + s * 0.3), 0.8 + s * 0.5, 0.4 + s * 0.6, 0.25);
    if (e.kind === "ring") return;
    if (e.kind === "slap") seaRing(x, z, 1, 2.6, 2, 0.14);
    const up = e.kind === "plunge" ? 5.5 : 2.5 + s * 1.3;
    puff(Math.round((e.kind === "plunge" ? 9 : 14) * s * (low() ? 0.5 : 1)), x, 0.1, z, { v: [0, up, 0], out: 0.9 * s, wide: 0.5 * s, size: 0.16 + 0.12 * s, grow: 0.45 * s, life: 0.8 + 0.2 * s, hold: 0.5, thick: 0.75, sea: 0 });
}

export function reefFrame(V, cam, dt) {
    const Q = V.reef; if (!Q) return;
    const I = V.isle, cx = cam.x - I.X, cz = cam.z - I.Z;
    if (!Q.reef) { if (V.near > 3500) return; Q.reef = makeReef(V.isle.key, V.isle.D.seed, (x, z) => V.isle.C.ground(x, z), { low: Q.low, lazy: true }); }
    // (a group a frame, and the drawing when all are there)
    if (!Q.meshes.length) { if (Q.reef.more()) build(V, Q); return; }
    const R = Q.reef, craft = { x: st.pos.x - I.X, y: st.pos.y, z: st.pos.z - I.Z };
    R.step(dt, craft, { x: cx, z: cz });
    for (const e of R.events) show(V, e, cx, cz);
    let drawn = 0, draws = 0, triangles = 0;
    for (const q of Q.meshes) {
        const far = KINDS[q.kind].far * (Q.low ? 0.7 : 1), from = far * (5 / 6), A = q.I.array, B = q.J.array, C = q.K.array;
        let n = 0;
        for (const a of q.list) {
            const d = Math.hypot(a.x - cx, a.y - cam.y, a.z - cz); if (d >= far) continue;
            // (deep down it is lost in the water)
            if (a.y < -9) continue;
            const s = d > from ? (far - d) / (far - from) : 1;
            A[n * 4] = a.x; A[n * 4 + 1] = a.y; A[n * 4 + 2] = a.z; A[n * 4 + 3] = a.hd;
            B[n * 4] = a.ph % (Math.PI * 200); B[n * 4 + 1] = a.amp; B[n * 4 + 2] = a.size * s; B[n * 4 + 3] = a.pitch;
            C[n * 2] = a.roll; C[n * 2 + 1] = a.fold; n++;
        }
        q.me.visible = n > 0; q.me.geometry.instanceCount = n;
        if (n) { q.I.needsUpdate = q.J.needsUpdate = q.K.needsUpdate = true; drawn += n; draws++; triangles += n * q.tris; }
    }
    for (const m of Q.still) m.visible = Math.hypot(cx - R.D.tracks.at[0], cz - R.D.tracks.at[1]) < 900;
    REEFVIEW.drawn = drawn; REEFVIEW.draws = draws; REEFVIEW.triangles = triangles;
    REEFVIEW.met = R.met({ x: craft.x, y: craft.y, z: craft.z }); REEFVIEW.key = I.key; REEFVIEW.R = R;
}
