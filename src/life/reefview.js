import * as THREE from "three";
import { attribute, cameraViewMatrix, cos, float, length, normalize, positionWorld, sin, varying, vec2, vec3, vec4 } from "three/tsl";
import { KINDS, REEFS } from "../data/reeflife.js";
import { makeReef } from "./reef.js";
import { registerNear } from "./near.js";
import { SHAPES } from "./reefshapes.js";
import { underWater } from "../render/clearwater.js";
import { puff } from "./seaspray.js";
import { seaRing, sunDir } from "../render/sea.js";
import { noiseBurst } from "../audio.js";
import { st } from "../flight/physics.js";
import { lightAt, tallHaze } from "../world/epicland.js";
import { tierOf } from "../render/tier.js";

// ---------- a reef's animals, drawn ----------
// src/life/reef.js says where each is and what it does; this draws them, one instanced draw a kind (six or seven draws), and turns
// what they do into rings and spray. Everything an animal needs is in its instance's numbers, written each frame: the shader moves
// wings, flippers and tails from them. Nothing comes into view at a line: out to KINDS far they shrink over the last sixth.
export const REEFVIEW = { key: "", drawn: 0, draws: 0, triangles: 0, met: null, R: null, off: false, ms: 0, sum: 0, frames: 0 };
// for whoever asks which animals are near (src/life/near.js): p and the answers in the frame the game is in
registerNear((p, r) => {
    const R = REEFVIEW.R, I = REEFVIEW.isle; if (!R || !I) return [];
    const craft = { x: st.pos.x - I.X, y: st.pos.y, z: st.pos.z - I.Z };
    return R.near({ x: p.x - I.X, y: p.y, z: p.z - I.Z }, r, craft).map(a => (a.pos.x += I.X, a.pos.z += I.Z, a));
});
const low = () => tierOf({ high: false, balanced: true }, "reef");
const viewDir = v => normalize(cameraViewMatrix.mul(vec4(v, 0)).xyz);

// aI: where (from the island's middle) and heading; aJ: its beat's phase, how hard, its size, its pitch; aK: roll, fold
// flat: its shadow on the sand (aI then lies on the ground)
const SHADOWED = { manta: 1, ray: 1, hammerhead: 1 };
function material(V, flat = false) {
    const I = attribute("aI", "vec4"), J = attribute("aJ", "vec4"), Kk = attribute("aK", "vec2"), F = attribute("aFlex", "vec3"), p0 = attribute("position", "vec3"), n0 = attribute("normal", "vec3");
    const wave = sin(J.x.sub(F.z)).mul(J.y), fold = Kk.y;
    let p = p0.add(vec3(F.y.mul(wave), F.x.mul(wave), 0));
    // folded wings (a diving or a sitting bird): drawn in and swept back
    p = vec3(p.x.mul(fold.mul(F.x.sign()).mul(0.78).oneMinus()), p.y, p.z.sub(p.x.abs().mul(fold).mul(F.x.sign()).mul(0.55)));
    // (the normal leans with the beat)
    let n = n0.add(vec3(F.x.mul(cos(J.x.sub(F.z))).mul(J.y).mul(p0.x.sign()).mul(-0.9), 0, 0));
    const rz = (v, a) => vec3(v.x.mul(cos(a)).sub(v.y.mul(sin(a))), v.x.mul(sin(a)).add(v.y.mul(cos(a))), v.z), rx = (v, a) => vec3(v.x, v.y.mul(cos(a)).sub(v.z.mul(sin(a))), v.y.mul(sin(a)).add(v.z.mul(cos(a)))), ry = (v, a) => vec3(v.x.mul(cos(a)).add(v.z.mul(sin(a))), v.y, v.z.mul(cos(a)).sub(v.x.mul(sin(a))));
    const turn = v => ry(rx(rz(v, Kk.x), J.w.negate()), I.w);
    if (flat) {
        const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide });
        const q = turn(p.mul(J.z)); m.positionNode = vec3(q.x, q.y.mul(0.03), q.z).add(I.xyz);
        m.colorNode = vec4(0.0, 0.03, 0.05, 0.32);
        return m;
    }
    const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.55, metalness: 0, side: THREE.DoubleSide });
    m.positionNode = turn(p.mul(J.z)).add(I.xyz);
    m.normalNode = varying(viewDir(turn(normalize(n))));
    m.colorNode = vec4(attribute("aCol", "vec3").mul(varying(lightAt(V.U, I.xz.add(vec3(V.isle.X, 0, V.isle.Z).xz)))), float(1));
    m.hazeNode = tallHaze;
    // (what is under water looks as the floor does there: render/clearwater.js)
    m.afterLight = lit => underWater(lit, positionWorld, { caustics: false });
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
        V.group.add(me); const q = { kind, me, list, I, J, K, tris: src.index.count / 3 }; Q.meshes.push(q);
        // the big ones throw their shape on the sand, a little to one side: seen from above it doubles them
        if (SHADOWED[kind]) {
            const h = new THREE.InstancedBufferGeometry(); // (a coarser shape does for a shadow: a quarter of the faces)
            const flat = SHAPES[kind](true); for (const k in flat.attributes) h.setAttribute(k, flat.attributes[k]); h.setIndex(flat.index); h.instanceCount = 0;
            const S = new THREE.InstancedBufferAttribute(new Float32Array(list.length * 4), 4); h.setAttribute("aI", S); h.setAttribute("aJ", J); h.setAttribute("aK", K); h.userData.shared = false;
            const sh = new THREE.Mesh(h, material(V, true)); sh.frustumCulled = false; sh.visible = false; sh.renderOrder = -1; sh.name = "reef shade " + kind; sh.position.copy(me.position); V.group.add(sh); q.shade = { me: sh, S, tris: flat.index.count / 3 };
        }
    }
    const t = tracks(V, R.D.tracks); if (t) { V.group.add(t); Q.still.push(t); }
    Q.sand = sandTrail(V); V.group.add(Q.sand.me);
}

// the pale sand the ray squadrons stir up behind them: soft rounds on the floor, spreading and settling over SAND.life s
const SAND = { n: 160, every: 0.45, life: 14 };
function sandTrail(V) {
    const g = new THREE.InstancedBufferGeometry(), ring = new THREE.CircleGeometry(1, 10).rotateX(-Math.PI / 2);
    g.setAttribute("position", ring.attributes.position); g.setIndex(ring.index); g.instanceCount = 0;
    const I = new THREE.InstancedBufferAttribute(new Float32Array(SAND.n * 4), 4); g.setAttribute("aS", I); g.userData.shared = false;
    const A = attribute("aS", "vec4"), p = attribute("position", "vec3"), m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
    // aS: where, and its age as a share of its life
    m.positionNode = vec3(p.x, float(0), p.z).mul(A.w.mul(3.2).add(1.3)).add(A.xyz);
    m.colorNode = vec4(0.82, 0.76, 0.6, length(vec2(p.x, p.z)).oneMinus().clamp(0, 1).mul(A.w.oneMinus()).mul(0.75));
    const me = new THREE.Mesh(g, m); me.frustumCulled = false; me.renderOrder = -2; me.name = "reef sand"; me.position.set(V.isle.X, 0, V.isle.Z); me.visible = false;
    return { me, I, list: [], next: 0, wait: 0, k: 0 };
}
function sandFrame(V, Q, dt, cx, cz) {
    const S = Q.sand, rays = Q.reef.kinds.ray; if (!rays) return;
    for (const s of S.list) s.age += dt / SAND.life;
    S.wait -= dt;
    if (S.wait <= 0) {
        S.wait = SAND.every;
        for (const g of Q.reef.groups) {
            if (g.kind !== "ray" || Math.hypot(g.x - cx, g.z - cz) > 900) continue;
            const a = g.all[S.k++ % g.all.length]; if (a.state) continue;
            S.list[S.next] = { x: a.x, y: Q.reef.ground(a.x, a.z) + 0.2, z: a.z, age: 0 }; S.next = (S.next + 1) % SAND.n;
        }
    }
    const A = S.I.array; let n = 0;
    for (const s of S.list) { if (s.age >= 1) continue; A[n * 4] = s.x; A[n * 4 + 1] = s.y; A[n * 4 + 2] = s.z; A[n * 4 + 3] = s.age; n++; }
    S.me.visible = n > 0; S.me.geometry.instanceCount = n; S.I.needsUpdate = true;
}

// where turtles have hauled out: two rows of flipper marks from the water up to a scraped hollow, and the turtle in it
function tracks(V, T) {
    if (!T) return null;
    const C = V.isle.C, pos = [], col = [], idx = [], made = [];
    const vert = (x, z, lift, c) => { pos.push(x, C.ground(x, z) + lift, z); col.push(...c); return pos.length / 3 - 1; };
    // a flat six-sided mark, l along the way (fx, fz) and w across it
    const mark = (x, z, fx, fz, l, w, c) => { const at = k => { const q = k * Math.PI / 3, u = Math.cos(q) * l, v = Math.sin(q) * w; return vert(x + fx * u - fz * v, z + fz * u + fx * v, 0.05, c); }; const m = vert(x, z, 0.05, c), r = [0, 1, 2, 3, 4, 5].map(at); for (let k = 0; k < 6; k++) idx.push(m, r[(k + 1) % 6], r[k]); };
    const dark = [0.24, 0.17, 0.09], pit = [0.22, 0.16, 0.085];
    // only where the water is a short crawl away: a track is some metres of the night's work, not a road
    for (let k = 0; k < 900 && made.length < T.n; k++) {
        const a = k * 2.399963, d = Math.sqrt((k % 97) / 97) * T.r, x = T.at[0] + Math.cos(a) * d, z = T.at[1] + Math.sin(a) * d, h = C.ground(x, z);
        if (h < 0.45 || h > 1.8 || made.some(q => Math.hypot(q[0] - x, q[1] - z) < 9)) continue;
        const gx = C.ground(x + 3, z) - C.ground(x - 3, z), gz = C.ground(x, z + 3) - C.ground(x, z - 3), l = Math.hypot(gx, gz); if (l < 0.02) continue;
        const fx = -gx / l, fz = -gz / l; let far = 0; while (far < 23 && C.ground(x + fx * far, z + fz * far) > 0.03) far += 0.7; if (far >= 23 || far < 5) continue;
        for (let s = 1.6, i = 0; s < far; s += 0.55, i++) {
            // (she does not crawl straight)
            const w = Math.sin(s * 0.45 + k) * 0.55 * Math.min(1, (s - 1.6) / 3), X = x + fx * s - fz * w, Z = z + fz * s + fx * w, side = i % 2 ? 1 : -1;
            mark(X - fz * side * 0.55, Z + fx * side * 0.55, fx * 0.8 - fz * side * 0.6, fz * 0.8 + fx * side * 0.6, 0.24, 0.1, dark);
            if (!(i % 2)) mark(X, Z, fx, fz, 0.3, 0.07, dark);
        }
        mark(x, z, fx, fz, 1.15, 0.95, pit); made.push([x, z]);
    }
    if (!idx.length) return null;
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("aCol", new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); g.computeBoundingSphere();
    const m = new THREE.MeshStandardNodeMaterial({ roughness: 1, metalness: 0, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    m.colorNode = vec4(attribute("aCol", "vec3"), float(1)); m.hazeNode = tallHaze;
    const me = new THREE.Mesh(g, m); me.position.set(V.isle.X, 0, V.isle.Z); me.receiveShadow = true; me.name = "reef tracks";
    return me;
}

export function makeReefView(V) { return REEFS[V.isle.key] ? { reef: null, meshes: [], still: [], low: low() } : null; }
export function dropReefView(Q) { for (const q of Q.meshes) { q.me.material.dispose(); q.me.geometry.dispose(); } for (const q of Q.meshes) if (q.shade) { q.shade.me.material.dispose(); q.shade.me.geometry.dispose(); } if (Q.sand) { Q.sand.me.material.dispose(); Q.sand.me.geometry.dispose(); } for (const m of Q.still) { m.material.dispose(); m.geometry.dispose(); } REEFVIEW.met = REEFVIEW.R = REEFVIEW.isle = null; }

// spray and rings for what one of them did, at x, z (from the island's middle)
function show(V, e, cx, cz) {
    const x = V.isle.X + e.x, z = V.isle.Z + e.z, d = Math.hypot(cx - e.x, cz - e.z), s = e.size;
    if (d > 1400) return;
    seaRing(x, z, Math.min(1, 0.4 + s * 0.3), 0.8 + s * 0.5, 0.4 + s * 0.6, 0.25);
    if (e.kind === "ring") return;
    if (e.kind === "slap") seaRing(x, z, 1, 2.6, 2, 0.14);
    // (a manta coming down is heard near by and seen from far)
    const big = e.who === "manta" ? 1.8 : 1;
    if (e.kind !== "plunge" && d < 220) noiseBurst(0.5, 0.1 * big * (1 - d / 220), 700);
    const up = e.kind === "plunge" ? 5.5 : (2.5 + s * 1.3) * big;
    puff(Math.round((e.kind === "plunge" ? 10 : 22) * s * big * (low() ? 0.5 : 1)), x, 0.1, z, { v: [0, up, 0], out: 0.9 * s * big, wide: 0.8 * s * big, size: (0.1 + 0.07 * s) * big, grow: 0.2 * s * big, life: (0.8 + 0.2 * s) * big, hold: 0.5, thick: 0.75, sea: 0 });
}

export function reefFrame(V, cam, dt) {
    const Q = V.reef; if (!Q) return;
    const I = V.isle, cx = cam.x - I.X, cz = cam.z - I.Z;
    if (!Q.reef) { if (V.near > 3500) return; Q.reef = makeReef(V.isle.key, V.isle.D.seed, (x, z) => V.isle.C.ground(x, z), { low: Q.low, lazy: true }); }
    // (a group a frame, and the drawing when all are there)
    if (!Q.meshes.length) { if (Q.reef.more()) build(V, Q); return; }
    // (off: left out altogether, to measure what it costs)
    if (REEFVIEW.off) { for (const q of Q.meshes) { q.me.visible = false; if (q.shade) q.shade.me.visible = false; } Q.sand.me.visible = false; return; }
    const R = Q.reef, craft = { x: st.pos.x - I.X, y: st.pos.y, z: st.pos.z - I.Z };
    const t0 = performance.now();
    R.step(dt, craft, { x: cx, z: cz });
    for (const e of R.events) show(V, e, cx, cz);
    sandFrame(V, Q, dt, cx, cz);
    let drawn = 0, draws = 0, triangles = 0;
    // the numbers are written when the animals have moved (30 times a second), the birds' every frame: they are fast
    const moved = Q.at !== R.t; Q.at = R.t;
    for (const q of Q.meshes) {
        if (!moved && q.kind !== "booby") { if (q.me.visible) { const n = q.me.geometry.instanceCount; drawn += n; draws += q.shade ? 2 : 1; triangles += n * (q.tris + (q.shade ? q.shade.tris : 0)); } continue; }
        const far = KINDS[q.kind].far * (Q.low ? 0.7 : 1), from = far * (5 / 6), A = q.I.array, B = q.J.array, C = q.K.array;
        let n = 0;
        for (const a of q.list) {
            const dx = a.x - cx, dy = a.y - cam.y, dz = a.z - cz, d2 = dx * dx + dy * dy + dz * dz; if (d2 >= far * far) continue;
            // (deep down it is lost in the water)
            if (a.y < -9) continue;
            const d = d2 > from * from || q.shade ? Math.sqrt(d2) : 0, s = d > from ? (far - d) / (far - from) : 1;
            A[n * 4] = a.x; A[n * 4 + 1] = a.y; A[n * 4 + 2] = a.z; A[n * 4 + 3] = a.hd;
            B[n * 4] = a.ph % (Math.PI * 200); B[n * 4 + 1] = a.amp; B[n * 4 + 2] = a.size * s; B[n * 4 + 3] = a.pitch;
            C[n * 2] = a.roll; C[n * 2 + 1] = a.fold;
            // (far off no shadow is worked out: put under the ground, where it is not seen)
            if (q.shade && d >= 900) q.shade.S.array[n * 4 + 1] = -60;
            else if (q.shade) {
                // where the sun throws it, and a couple of metres more to one side so that it shows beside its owner
                const sun = sunDir(), S = q.shade.S.array, under = Math.max(0.5, a.y - R.ground(a.x, a.z)), up = Math.max(0.35, sun.y), sx = a.x - sun.x / up * under + a.size * 0.5, sz = a.z - sun.z / up * under + a.size * 0.35;
                S[n * 4] = sx; S[n * 4 + 1] = R.ground(sx, sz) + 0.25; S[n * 4 + 2] = sz; S[n * 4 + 3] = a.hd;
            }
            n++;
        }
        q.me.visible = n > 0; q.me.geometry.instanceCount = n;
        if (q.shade) { q.shade.me.visible = n > 0; q.shade.me.geometry.instanceCount = n; if (n) { q.shade.S.needsUpdate = true; draws++; triangles += n * q.shade.tris; } }
        if (n) { q.I.needsUpdate = q.J.needsUpdate = q.K.needsUpdate = true; drawn += n; draws++; triangles += n * q.tris; }
    }
    for (const m of Q.still) m.visible = Math.hypot(cx - R.D.tracks.at[0], cz - R.D.tracks.at[1]) < 900;
    REEFVIEW.drawn = drawn; REEFVIEW.draws = draws; REEFVIEW.triangles = triangles;
    if (!(R.t - Q.metAt < 0.25)) { Q.metAt = R.t; REEFVIEW.met = R.met({ x: craft.x, y: craft.y, z: craft.z }); } REEFVIEW.key = I.key; REEFVIEW.R = R; REEFVIEW.isle = I; REEFVIEW.ms = performance.now() - t0; REEFVIEW.sum += REEFVIEW.ms; REEFVIEW.frames++;
}
