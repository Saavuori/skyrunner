import * as THREE from "three";
import { attribute, float, smoothstep, texture, transformNormalToView, vec2, vec3, vec4 } from "three/tsl";
import { uniform } from "../render/uniforms.js";
import { V3, clamp, smooth } from "../util.js";
import { canvas, canvasTex, scene, tileNoise } from "../render/graphics.js";

// ---------- the spray a hull throws ----------
// Two sheets of water, one off each chine, drawn as one mesh. Every point of a sheet is a drop thrown from the chine t
// seconds ago with its own share of the sideways and upward speed, falling since: so the sheet is the arc real spray
// makes, long and flat when the hull planes and a short curl at the bow while it ploughs, with no particles to move.
// Its streaks and gaps are a noise looked up by each drop's launch time, so they travel along the arc with the water.
const N = 20, M = 8;
const U = { pos: uniform(new V3()), f: uniform(new V3(0, 0, -1)), r: uniform(new V3(1, 0, 0)), from: uniform(new V3()), v: uniform(new V3()), carry: uniform(0), T: uniform(0.5), k: uniform(0), now: uniform(0) };
let sheet = null;
function make() {
    const p = [], idx = [];
    for (const s of [-1, 1]) { const b = p.length / 3; for (let i = 0; i <= N; i++) for (let j = 0; j <= M; j++) p.push(i / N, j / M, s); for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const a = b + i * (M + 1) + j; idx.push(a, a + M + 1, a + 1, a + 1, a + M + 1, a + M + 2); } }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.setIndex(idx);
    // streaks along the flight (x: launch time, y: across the sheet)
    const S = 128, a = tileNoise(S, [[16, 1], [32, 0.7], [64, 0.5]], 91), [c, x] = canvas(S, S), im = x.createImageData(S, S);
    let lo = 9, hi = -9; for (const v of a) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
    a.forEach((v, i) => { const q = 255 * (v - lo) / (hi - lo); im.data.set([q, q, q, 255], i * 4); }); x.putImageData(im, 0, 0);
    const tex = canvasTex(c, false);
    const q = attribute("position", "vec3"), t = q.x.mul(U.T), v = q.y;
    // the drops at the sheet's outer edge fly out furthest, those near the hull go up least
    const out = U.v.x.mul(v.mul(0.85).add(0.15)).mul(t), up = U.v.y.mul(v.mul(0.75).add(0.25)).mul(t).sub(t.mul(t).mul(4.9)), back = U.v.z.mul(t).add(v.mul(0.25));
    const at = U.pos.add(U.r.mul(q.z.mul(U.from.x.add(out)))).add(vec3(0, up.add(U.from.y), 0)).sub(U.f.mul(U.from.z.add(back)));
    const m = new THREE.MeshLambertNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide });
    m.positionNode = at; m.normalNode = transformNormalToView(vec3(0, 1, 0)); m.colorNode = vec4(1.45, 1.6, 1.7, 1);
    const n = texture(tex, vec2(U.now.sub(t).mul(1.9).add(q.z.mul(0.37)), v.mul(1.3).add(q.z.mul(0.21)))).r, n2 = texture(tex, vec2(U.now.sub(t).mul(4.3), v.mul(3.1).add(q.z))).r;
    const age = q.x, body = n.mul(0.65).add(n2.mul(0.35)), torn = smoothstep(age.mul(0.4).add(0.08), age.mul(0.42).add(0.42), body);
    m.opacityNode = torn.mul(smoothstep(0, 0.06, age)).mul(float(1).sub(smoothstep(0.55, 1, age))).mul(float(1).sub(smoothstep(0.7, 1, v).mul(0.8))).mul(U.k);
    sheet = new THREE.Mesh(g, m); sheet.frustumCulled = false; sheet.renderOrder = 4; sheet.castShadow = false; sheet.visible = false; scene.add(sheet);
}
const _f = new V3(), _r = new V3();
// this frame's sheets: Y the hull's spray numbers (data/hull.js), V the speed over the water, wet how much of the hull is
// in it (0 to 1), h the water's level at the hull, now the flight's time. V under a walk, or a dry hull, draws nothing
let thick = 0;
export function hullSpray(dt, pos, quat, Y, V, wet, h, now) {
    const want = clamp(wet, 0, 1) * smooth(Y.v[0], Y.v[0] + 2.5, V);
    thick += (want - thick) * Math.min(1, dt * (want > thick ? 12 : 4));
    if (thick < 0.02) { if (sheet) sheet.visible = false; return; }
    if (!sheet) make();
    const k = smooth(Y.v[0] + 1, Y.v[1], V), mix = i => Y.plough[i] + (Y.plane[i] - Y.plough[i]) * k;
    _f.set(0, 0, -1).applyQuaternion(quat); _f.y = 0; _f.normalize(); _r.set(-_f.z, 0, _f.x);
    U.pos.value.set(pos.x, h, pos.z); U.f.value.copy(_f); U.r.value.copy(_r); U.from.value.set(mix(0), 0.02, mix(2));
    // ploughing it curls up at the bow; planing it goes out flat and fast
    const vy = 2.1 + 0.1 * V, vx = 1.1 + 0.26 * V;
    U.v.value.set(vx, vy, V * 0.86); U.T.value = Math.min(0.95, 2 * vy / 9.8 + 0.06); U.k.value = thick * (0.9 + 0.1 * k); U.now.value = now;
    sheet.visible = true;
}
export function noSpray() { thick = 0; if (sheet) sheet.visible = false; }
// a new flat frame needs nothing: the sheet is placed anew every frame
export const spraying = () => !!(sheet && sheet.visible);
