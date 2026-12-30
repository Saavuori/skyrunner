import * as THREE from "three";
import { attribute, cameraPosition, clamp, float, length, normalize, smoothstep, texture, uv, varying, vec2, vec3 } from "three/tsl";
import { uniform } from "./uniforms.js";
import { asLight, SKYLIGHT } from "./sky.js";
import { paintedLight } from "./tone.js";
import { noiseTex, seaU } from "./sea.js";
import { SEAS } from "../world/seastate.js";
import { NS, waveAt } from "../world/waves.js";
import { rng } from "../util.js";
import { tallHaze } from "../world/epicland.js";

// ---------- the blowholes ----------
// Holes in two shelves of rock (src/data/isleview.js: ground.blows, [x, z, the sea beside it x, z]). A jet goes up when a crest of
// the swell that is drawn and ridden (world/waves.js) arrives at the sea beside the hole, and as high as that crest stands. Each is
// a handful of soft cards thrown up and falling: their places come from the seconds since the crest, so nothing is kept from frame
// to frame.
const N = 70, STEP = 0.25, LOOK = 14, G = 9.8, o = {}, H = new Float64Array(LOOK);

// seconds since the last crest at (x, z) (frame coordinates), and how great it was (0..1); -1 when none lately
export function lastCrest(x, z, t) {
    let top = 0;
    for (let i = 0; i < NS; i++) top += SEAS.a[i];
    for (let k = 0; k < LOOK; k++) H[k] = waveAt(SEAS, x, z, t - k * STEP, o, 0, 1).h;
    for (let k = 1; k < LOOK - 1; k++) {
        const a = H[k - 1], b = H[k], c = H[k + 1];
        if (b <= a || b < c || b < 0.12 * top) continue;
        // (where between the samples the crest was, so that the jet rises smoothly)
        const off = 0.5 * (a - c) / (a - 2 * b + c);
        return { age: Math.max(0, (k + off) * STEP), much: Math.min(1, b / (0.7 * top)) };
    }
    return { age: -1, much: 0 };
}

const tint = uniform(new THREE.Color(0.9, 0.93, 0.95));
function jet(V, hole, i) {
    const [x, z] = hole, r = rng(9100 + i), seed = new Float32Array(N * 4);
    for (let k = 0; k < N; k++) seed.set([r(), r(), r(), r()], k * 4);
    const age = uniform(-1), much = uniform(0), g = new THREE.InstancedBufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2)); g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute("aSeed", new THREE.InstancedBufferAttribute(seed, 4)); g.instanceCount = N;
    const s = attribute("aSeed", "vec4"), corner = attribute("position", "vec3"), at = vec3(V.isle.X + x, Math.max(1.5, V.isle.C.ground(x, z)), V.isle.Z + z);
    // (the later a drop leaves the hole, the slower it leaves)
    const tau = age.sub(s.x.mul(0.7)), up = much.mul(18).add(16).mul(float(1).sub(s.x.mul(0.45))).mul(s.y.mul(0.3).add(0.75)), y = up.mul(tau).sub(tau.mul(tau).mul(G / 2));
    const drift = vec3(s.z.sub(0.5).mul(tau.mul(5).add(1.5)), y.max(0), s.w.sub(0.5).mul(tau.mul(5).add(1.5))), mid = at.add(drift);
    const size = tau.mul(5.5).add(3.2).mul(s.y.mul(0.6).add(0.7)), toCam = cameraPosition.sub(mid), fwd = toCam.div(length(toCam)), right = normalize(vec3(fwd.z, 0, fwd.x.negate())), top = normalize(vec3(fwd.x.mul(fwd.y).negate(), float(1).sub(fwd.y.mul(fwd.y)).max(0.05), fwd.z.mul(fwd.y).negate()));
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
    m.positionNode = mid.add(right.mul(corner.x.mul(size))).add(top.mul(corner.y.mul(size)));
    const vT = varying(tau), vY = varying(y), vS = varying(s), q = uv().sub(0.5);
    const torn = texture(noiseTex, q.mul(0.7).add(vec2(vS.z.mul(7.3), vS.w.mul(5.1).sub(vT.mul(0.15))))).g;
    const shape = smoothstep(0.5, 0.1, length(q)).mul(smoothstep(0.2, 0.75, torn.add(0.15)));
    asLight(m).colorNode = paintedLight(tint.mul(uv().y.mul(0.2).add(0.85)));
    m.opacityNode = shape.mul(smoothstep(0, 0.1, vT)).mul(smoothstep(2.6, 0.9, vT)).mul(smoothstep(-3, 2, vY)).mul(clamp(much.mul(1.4), 0, 1)).mul(0.85);
    m.hazeNode = tallHaze;
    const me = new THREE.Mesh(g, m); me.frustumCulled = false; me.renderOrder = 4; me.name = "blowhole"; me.visible = false; V.group.add(me);
    return { me, age, much, sea: [hole[2], hole[3]] };
}

export function makeBlowholes(V, holes) { return holes.map((h, i) => jet(V, h, i)); }
export function blowFrame(V) {
    if (!V.blows) return;
    const near = V.near < 6000, D = SKYLIGHT.sunDisp, Y = SKYLIGHT.skyDisp, night = V.U.night.value > 0.5;
    // (broken water: white in the sun, grey-blue in the shade)
    if (near) tint.value.setRGB(Y.r * 0.6 + D.r * 0.45, Y.g * 0.6 + D.g * 0.45, Y.b * 0.6 + D.b * 0.45).multiplyScalar(night ? 0.12 : 1);
    for (const b of V.blows) {
        const c = near ? lastCrest(V.isle.X + b.sea[0], V.isle.Z + b.sea[1], seaU.uTime.value) : null;
        b.me.visible = !!c && c.age >= 0;
        if (b.me.visible) { b.age.value = c.age; b.much.value = c.much; }
    }
}
export function dropBlowholes(V) { for (const b of V.blows || []) { b.me.geometry.dispose(); b.me.material.dispose(); } }
