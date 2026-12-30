import * as THREE from "three";
import { attribute, cameraPosition, dot, float, length, mix, normalize, positionWorld, smoothstep, texture, varying, vec2, vec3 } from "three/tsl";
import { SPRAY } from "../data/touch.js";
import { scene } from "./graphics.js";
import { asLight, lightU, skyUniforms } from "./sky.js";
import { noiseTex } from "./sea.js";

// ---------- the wake of skiing tyres ----------
// (the water thrown up is render/spray.js.) On the water behind each main wheel a band of foam that begins narrow and white,
// widens, frays into lace and fades, and outside the two a shallow V of ripples; it lies on the waves. A few hundred points,
// moved here once a frame. Only drawn.
const FOAM = 180;
let S = null, clock = 0;
const foam = [[], []];   // per main wheel, newest first

function strip(cols, rows, sheets) {
    const n = cols * rows * sheets, g = new THREE.BufferGeometry(), pos = new THREE.BufferAttribute(new Float32Array(n * 3), 3), a = new THREE.BufferAttribute(new Float32Array(n * 4), 4), ix = [];
    for (let s = 0; s < sheets; s++) for (let c = 0; c < cols - 1; c++) for (let r = 0; r < rows - 1; r++) { const i = s * cols * rows + c * rows + r; ix.push(i, i + rows, i + 1, i + 1, i + rows, i + rows + 1); }
    pos.setUsage(THREE.DynamicDrawUsage); a.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute("position", pos); g.setAttribute("sP", a); g.setIndex(ix); g.setDrawRange(0, 0);
    return g;
}
const white = () => {
    const to = normalize(positionWorld.sub(cameraPosition)), through = dot(to, skyUniforms.uSun).max(0).pow(4);
    return mix(lightU.uShade.mul(1.7), lightU.uFlat, float(0.68).add(through.mul(0.32))).mul(vec3(0.62, 0.64, 0.66)).mul(through.mul(0.9).add(1)).max(mix(vec3(0.84, 0.72, 0.58), vec3(0.55, 0.56, 0.57), smoothstep(0.1, 0.6, skyUniforms.uSun.y)).mul(skyUniforms.uNight.oneMinus()));
};
function mesh(g, m, order, name) {
    const me = new THREE.Mesh(g, m); me.frustumCulled = false; me.renderOrder = order; me.castShadow = me.receiveShadow = false; me.visible = false; me.name = name; me.userData.air = true; scene.add(me); return me;
}
function make() {
    // sP: along the way (m), across (0 to 1), how much of its life is over, how strong
    const A = attribute("sP", "vec4"), born = varying(A.x), row = varying(A.y), age = varying(A.z), much = varying(A.w);
    const fm = asLight(new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, forceSinglePass: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    const x = row.sub(0.5).abs().mul(2), lace = texture(noiseTex, vec2(born.mul(0.09), row.mul(0.45).add(born.mul(0.013)))).r.mul(0.55).add(texture(noiseTex, vec2(born.mul(0.31), row.mul(1.3))).g.mul(0.45));
    const gate = age.sqrt().mul(0.42).add(0.3).add(x.mul(x).mul(0.24));
    fm.colorNode = white().mul(1.12);
    fm.opacityNode = much.mul(smoothstep(gate, gate.add(0.22), lace)).mul(smoothstep(1, 0.6, x)).mul(age.oneMinus().pow(1.3)).mul(mix(float(1), float(0.5), skyUniforms.uNight)).clamp(0, 0.9);
    const wake = strip(FOAM, 3, 6);
    return { wake, fm: mesh(wake, fm, 2, "ski wake"), at: new THREE.Vector3(), warm: 3 };
}
// once a frame. W: the two main wheels' water, [{ on: it is skiing and how strongly (0 to 1), x, z, h: the tyre's depth (m),
// vx, vz: the way it goes }]; level(x, z): the water's height
export function slalomFrame(dt, W, level) {
    if (!S) S = make();
    const P = SPRAY.wake;
    clock += dt;
    if (dt > 0) for (let i = 0; i < 2; i++) {
        const q = W[i], F = foam[i], head = F[1];
        if (!F.length || !head || Math.hypot(q.x - head.x, q.z - head.z) > P.step) F.unshift({ t: clock, x: q.x, z: q.z, h: q.h, vx: q.vx, vz: q.vz, on: q.on, d: head ? head.d + Math.hypot(q.x - head.x, q.z - head.z) : 0 });
        // (the newest goes with the wheel until it is far enough from the one before)
        if (F.length > 1) Object.assign(F[0], { t: clock, x: q.x, z: q.z, h: q.h, on: q.on, d: F[1].d + Math.hypot(q.x - F[1].x, q.z - F[1].z) });
        while (F.length > FOAM || F.length && clock - F[F.length - 1].t > P.life) F.pop();
    }
    const any = foam.some(F => F.some(p => p.on > 0));
    S.warm = Math.max(0, S.warm - dt);
    S.fm.visible = any || S.warm > 0;
    if (!any) { S.wake.setDrawRange(0, S.warm > 0 ? 3 : 0); return; }
    S.at.set(Math.round(W[0].x), 0, Math.round(W[0].z)); S.fm.position.copy(S.at);
    // the wake: per wheel a band (three points across), and outside it one thin ripple line each side
    {
        const pos = S.wake.attributes.position.array, a = S.wake.attributes.sP.array, P2 = P;
        let o = 0;
        for (let part = 0; part < 6; part++) {
            const i = part % 2, F = foam[i], kind = part >> 1, side = i === 0 ? 1 : -1;   // kind 0: the band; 1, 2: ripples
            for (let c = 0; c < FOAM; c++) {
                const p = F[Math.min(c, F.length - 1)], V = p ? Math.hypot(p.vx, p.vz) || 1 : 1, px = p ? -p.vz / V : 0, pz = p ? p.vx / V : 0;
                const tau = p ? clock - p.t : 0, age = Math.min(1, tau / P2.life);
                const wide = kind ? P2.ripple : P2.wide + P2.grow * Math.min(tau, 4) + 0.35 * (p ? p.h * 8 : 0);
                // (the ripples run out to either side; only the outer of each wheel's two is seen, a shallow V)
                const mid = kind === 0 ? 0 : side * (kind === 1 ? 1 : 1.9) * (0.3 + P2.spread * tau);
                for (let r = 0; r < 3; r++, o++) {
                    const x = p ? p.x + px * (mid + (r - 1) * wide / 2) : 0, z = p ? p.z + pz * (mid + (r - 1) * wide / 2) : 0;
                    pos[o * 3] = x - S.at.x; pos[o * 3 + 1] = p ? level(x, z) + 0.025 : 0; pos[o * 3 + 2] = z - S.at.z;
                    a[o * 4] = (p ? p.d : 0) + part * 11.3; a[o * 4 + 1] = r / 2; a[o * 4 + 2] = age;
                    a[o * 4 + 3] = p && c < F.length - 1 ? p.on * (kind === 0 ? 1 : kind === 1 ? 0.07 : 0) * Math.min(1, tau * 12 + 0.3) : 0;
                }
            }
        }
        S.wake.setDrawRange(0, Infinity);
    }
    for (const k of ["position", "sP"]) S.wake.attributes[k].needsUpdate = true;
}
// a new flat frame (main.js reanchor)
const _p = new THREE.Vector3(), _v = new THREE.Vector3();
export function shiftSlalom(mp, turn) {
    for (const L of foam) for (const p of L) { mp(_p.set(p.x, 0, p.z)); p.x = _p.x; p.z = _p.z; _v.set(p.vx, 0, p.vz).applyQuaternion(turn); p.vx = _v.x; p.vz = _v.z; }
}
export function dropSlalom() { for (const L of foam) L.length = 0; }
