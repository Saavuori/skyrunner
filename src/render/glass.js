import * as THREE from "three";
import { attribute, dot, float, mix, positionGeometry, smoothstep, varying, vec2, vec3 } from "three/tsl";
import { SPRAY } from "../data/touch.js";
import { camera, scene } from "./graphics.js";
import { asLight, lightU } from "./sky.js";
import { cam } from "./cameras.js";

// ---------- water on the windscreen ----------
// Drops flung up from the wheels that hit the glass, seen from the seat: they land, run up and aside with the airflow and dry
// away. A few dozen small quads held just before the eye (nearer than anything of the cockpit), moved here: each a bead with a
// dark rim and the sky's light caught in its upper side. Only drawn.
let G = null, due = 0;
const AT = 0.42;   // (m before the eye)
function make(most) {
    const g = new THREE.InstancedBufferGeometry(), buf = new THREE.InstancedBufferAttribute(new Float32Array(most * 4), 4);
    buf.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute("gA", buf); g.instanceCount = 0;
    // gA: where (x, y before the eye, m), half width (m), how much is left (0 to 1)
    const A = attribute("gA", "vec4"), p = positionGeometry;
    const m = asLight(new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, depthTest: false, toneMapped: false, fog: false }));
    m.positionNode = vec3(A.x.add(p.x.mul(A.z)), A.y.add(p.y.mul(A.z).mul(1.25)), float(-AT));
    const f = varying(p.xy), left = varying(A.w);
    const r = dot(f, f), body = smoothstep(1, 0.55, r), rim = smoothstep(0.35, 0.85, r), lit = smoothstep(0.75, 0.1, dot(f.sub(vec2(0.2, 0.38)), f.sub(vec2(0.2, 0.38))).mul(3));
    m.colorNode = mix(mix(lightU.uFlat.mul(0.28), lightU.uShade.mul(0.35), rim), lightU.uFlat.mul(0.85), lit).mul(vec3(0.94, 0.98, 1));
    m.opacityNode = body.mul(mix(float(0.2), float(0.5), rim).add(lit.mul(0.45))).mul(left);
    const me = new THREE.Mesh(g, m); me.frustumCulled = false; me.renderOrder = 9; me.castShadow = me.receiveShadow = false; me.visible = false; me.name = "drops on the glass"; scene.add(me);
    return { me, buf, most, list: [], warm: 3 };
}
// once a frame: how hard the spray is flying (0: none), the speed (m/s), the graphics' share
export function glassFrame(dt, spraying, V, share) {
    const P = SPRAY.glass;
    if (!G) G = make(P.most);
    const L = G.list, seat = cam.mode === "cockpit";
    if (!seat) L.length = 0;
    // (drawn though empty for a moment at first, so that its shader is ready)
    G.warm = Math.max(0, G.warm - dt);
    const tall = Math.tan(camera.fov * Math.PI / 360) * AT, wide = tall * camera.aspect;
    if (seat && spraying > 0 && dt > 0) {
        due += dt * P.rate * spraying * share;
        for (; due >= 1; due--) {
            if (L.length >= P.most) L.shift();
            const x = (Math.random() * 1.5 - 0.62) * wide * 0.8;
            L.push({ x, y: tall * (-0.1 + 0.8 * Math.random() * Math.random()), r: AT * (0.006 + 0.022 * Math.random() ** 3), vx: x * 0.05 * V / 30, vy: tall * (0.03 + 0.16 * Math.random()) * V / 30, life: 0.8 + 1.6 * Math.random(), age: 0 });
        }
    }
    for (let i = L.length - 1; i >= 0; i--) {
        const q = L[i]; q.age += dt;
        if (q.age >= q.life) { L.splice(i, 1); continue; }
        // (the bigger run, the small ones hold to the glass)
        const run = Math.min(1, q.r / (AT * 0.016));
        q.x += q.vx * run * dt; q.y += q.vy * run * dt;
    }
    const B = G.buf.array;
    L.forEach((q, i) => { B[i * 4] = q.x; B[i * 4 + 1] = q.y; B[i * 4 + 2] = q.r; B[i * 4 + 3] = Math.min(1, q.age * 20) * Math.min(1, (q.life - q.age) * 2); });
    G.me.geometry.instanceCount = L.length || (G.warm > 0 ? 1 : 0);
    G.me.visible = G.me.geometry.instanceCount > 0;
    if (L.length) { G.buf.clearUpdateRanges(); G.buf.addUpdateRange(0, L.length * 4); G.buf.needsUpdate = true; }
    if (G.me.visible) { G.me.position.copy(camera.position); G.me.quaternion.copy(camera.quaternion); }
}
