import * as THREE from "three";
import { attribute, cameraViewMatrix, cos, float, luminance, normalize, sin, varying, vec3, vec4 } from "three/tsl";
import { FLYFISH } from "../data/flyfish.js";
import { makeFlyfish } from "./flyfish.js";
import { registerNear } from "./near.js";
import { puff } from "./seaspray.js";
import { seaBottom, seaWave } from "./opensea.js";
import { scene } from "../render/graphics.js";
import { seaRing } from "../render/sea.js";
import { lightU } from "../render/sky.js";
import { st } from "../flight/physics.js";
import { tierOf } from "../render/tier.js";

// ---------- the flying fish, drawn ----------
// src/life/flyfish.js says where each is; this is one instanced draw, its own shape made here, and the little splashes.
export const FLYVIEW = { W: null, drawn: 0 };
const low = () => tierOf({ high: false, balanced: true }, "flyfish");
let me = null, I = null, J = null, tierWas = null;

// a fish a metre long, heading +z: silver below and dark blue above, two long fins out like wings, a forked tail
function shape() {
    const pos = [], col = [], idx = [], wing = [];
    const v = (p, c, w = 0) => { pos.push(...p); col.push(...c); wing.push(w); return pos.length / 3 - 1; };
    const tri = (a, b, c) => idx.push(a, b, c);
    const back = [0.02, 0.07, 0.2], side = [0.78, 0.84, 0.9], fin = [0.12, 0.3, 0.62], edge = [0.85, 0.92, 1];
    // a round, tapering body: rings from the nose to the root of the tail, dark above, silver below
    const RING = [[0.5, 0.004, 0.004], [0.4, 0.05, 0.055], [0.2, 0.08, 0.095], [0, 0.078, 0.09], [-0.2, 0.05, 0.06], [-0.34, 0.018, 0.024]], N = 8;
    const rings = RING.map(([z, rx, ry]) => Array.from({ length: N }, (_, k) => { const q = k / N * 2 * Math.PI, y = Math.sin(q); return v([Math.cos(q) * rx, y * ry, z], y > 0.3 ? back : side); }));
    for (let i = 0; i + 1 < rings.length; i++) for (let k = 0; k < N; k++) { const n = (k + 1) % N; tri(rings[i][k], rings[i + 1][k], rings[i + 1][n]); tri(rings[i][k], rings[i + 1][n], rings[i][n]); }
    // a fan of a fin from its root: points out along the front edge, round the tip and back
    const fan = (s, P) => { const ids = P.map(([x, y, z, w], i) => v([s * x, y, z], i === 0 || i === P.length - 1 ? fin : w > 0.75 ? edge : fin, w)); for (let i = 1; i + 1 < ids.length; i++) tri(ids[0], ids[i], ids[i + 1]); };
    for (const s of [-1, 1]) {
        // the long wings, their leading edge bowed
        fan(s, [[0.07, 0.02, 0.24, 0], [0.3, 0.05, 0.19, 0.4], [0.52, 0.07, 0.07, 0.8], [0.7, 0.08, -0.14, 1], [0.6, 0.07, -0.18, 0.9], [0.44, 0.05, -0.17, 0.65], [0.24, 0.03, -0.12, 0.3], [0.07, 0.015, -0.02, 0]]);
        fan(s, [[0.04, -0.03, -0.1, 0], [0.2, -0.035, -0.2, 0.6], [0.3, -0.035, -0.36, 1], [0.16, -0.03, -0.31, 0.5], [0.035, -0.02, -0.24, 0]]);
    }
    // the tail: the lower lobe much the longer (it sculls with it)
    const t0 = v([0, 0.015, -0.33], back), t1 = v([0, -0.015, -0.33], back), up = v([0, 0.14, -0.52], fin), mid = v([0, -0.005, -0.42], back), down = v([0, -0.24, -0.6], fin);
    tri(t0, up, mid); tri(t1, mid, down); tri(t0, mid, t1);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("aCol", new THREE.Float32BufferAttribute(col, 3)); g.setAttribute("aWing", new THREE.Float32BufferAttribute(wing, 1));
    g.setIndex(idx); g.computeVertexNormals();
    return g;
}
function make(cap) {
    const src = shape(), g = new THREE.InstancedBufferGeometry();
    for (const k in src.attributes) g.setAttribute(k, src.attributes[k]); g.setIndex(src.index); g.instanceCount = 0;
    I = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); J = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); g.setAttribute("aI", I); g.setAttribute("aJ", J);
    // aI: where and heading; aJ: the fins' quiver, size, pitch, how far the fins are folded
    const A = attribute("aI", "vec4"), B = attribute("aJ", "vec4"), w = attribute("aWing", "float"), p0 = attribute("position", "vec3"), n0 = attribute("normal", "vec3");
    const fold = B.w;
    const p = vec3(p0.x.mul(fold.mul(w).mul(0.85).oneMinus()), p0.y.add(sin(B.x).mul(w).mul(0.035)), p0.z.sub(w.mul(fold).mul(0.2)));
    const rx = (v, a) => vec3(v.x, v.y.mul(cos(a)).sub(v.z.mul(sin(a))), v.y.mul(sin(a)).add(v.z.mul(cos(a)))), ry = (v, a) => vec3(v.x.mul(cos(a)).add(v.z.mul(sin(a))), v.y, v.z.mul(cos(a)).sub(v.x.mul(sin(a))));
    const turn = v => ry(rx(v, B.z.negate()), A.w);
    const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.28, metalness: 0.1, side: THREE.DoubleSide });
    m.positionNode = turn(p.mul(B.y)).add(A.xyz);
    m.normalNode = varying(normalize(cameraViewMatrix.mul(vec4(turn(n0), 0)).xyz));
    m.colorNode = vec4(attribute("aCol", "vec3"), float(1));
    // (wet silver catches more light than it has on a dark sea: a little of it shines of itself, by day)
    m.emissiveNode = attribute("aCol", "vec3").mul(luminance(lightU.uFlat).div(2.4).clamp(0.05, 1)).mul(0.14);
    const q = new THREE.Mesh(g, m); q.frustumCulled = false; q.name = "flying fish"; q.userData.stream = true;
    return q;
}
// for whoever asks which animals are near (src/life/near.js)
registerNear((p, r) => (FLYVIEW.W ? FLYVIEW.W.fish : []).filter(f => !f.gone && f.y > -0.3 && hypot3(f.x - p.x, f.y - p.y, f.z - p.z) < r).map(f => ({ kind: "flyingfish", name: FLYFISH.name, pos: { x: f.x, y: f.y, z: f.z }, length: f.size, fleeing: true })));
const hypot3 = (x, y, z) => Math.sqrt(x * x + y * y + z * z);

// once a frame (main.js), after openSeaFrame
export function flyfishFrame(cam, dt) {
    const off = /[?&](noenv|nosealife)\b/.test(location.search);
    if (!me || tierWas !== low()) {
        if (me) { scene.remove(me); me.geometry.dispose(); me.material.dispose(); }
        tierWas = low(); FLYVIEW.W = makeFlyfish(20261230, seaBottom, seaWave, { low: tierWas }); me = make(FLYVIEW.W.fish.length);
    }
    const W = FLYVIEW.W;
    const events = W.step(dt, off || dt <= 0 ? null : { x: st.pos.x, y: st.pos.y, z: st.pos.z, vx: st.vel.x, vy: st.vel.y, vz: st.vel.z });
    for (const e of events) {
        if (Math.hypot(e.x - cam.x, e.z - cam.z) > 500) continue;
        if (e.kind === "tip") { if (!low()) seaRing(e.x, e.z, 0.4, 0.5, 0.3, 0.5); puff(2, e.x, 0.08, e.z, { v: [0, 1.5, 0], out: 0.35, wide: 0.25, size: 0.2, grow: 0.4, life: 0.75, hold: 0.4, thick: 0.85, sea: 0 }); continue; }
        seaRing(e.x, e.z, e.kind === "skip" ? 0.25 : 0.4, 0.8, 0.3, 0.35);
        if (e.kind !== "skip") puff(low() ? 2 : 4, e.x, 0.1, e.z, { v: [0, 2.8, 0], out: 1, wide: 0.45, size: 0.1, grow: 0.16, life: 0.65, hold: 0.4, thick: 0.7, sea: 0 });
    }
    let n = 0; const A = I.array, B = J.array;
    for (const f of W.fish) {
        if (f.gone || f.wait > 0) continue;
        A[n * 4] = f.x; A[n * 4 + 1] = f.y; A[n * 4 + 2] = f.z; A[n * 4 + 3] = f.hd;
        B[n * 4] = f.ph; B[n * 4 + 1] = f.size; B[n * 4 + 2] = f.pitch; B[n * 4 + 3] = f.fold; n++;
    }
    FLYVIEW.drawn = n; me.geometry.instanceCount = n;
    // (in the scene only while there is a fish to draw: an empty sea adds nothing to it)
    if (n > 0 && !me.parent) scene.add(me); else if (!n && me.parent) scene.remove(me);
    if (n) { I.needsUpdate = true; J.needsUpdate = true; }
}
// a new flat frame (main.js reanchor)
export function shiftFlyfish(mp, turn) { if (FLYVIEW.W) FLYVIEW.W.move(mp, turn); }
