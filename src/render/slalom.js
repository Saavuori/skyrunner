import * as THREE from "three";
import { attribute, cameraPosition, dot, float, length, mix, normalize, positionWorld, smoothstep, texture, varying, vec2, vec3 } from "three/tsl";
import { SPRAY } from "../data/touch.js";
import { scene } from "./graphics.js";
import { asLight, lightU, skyUniforms } from "./sky.js";
import { noiseTex } from "./sea.js";
import { sprayOne, spraySend } from "./spray.js";

// ---------- the sheets and the wake of skiing tyres ----------
// The large shapes (the drops and the mist are render/spray.js): from each wheel two ragged sheets thrown out and up to its own
// side and a rooster tail behind, and on the water a band of foam that begins narrow and white, widens, frays into lace and
// fades, with a shallow V of ripples outside it. A sheet is what its water really does: each column of it left the wheel at its
// own moment and has flown since (thrown, held back by the air, falling), each row of it at its own share of the speed; so it
// bends and falls in arcs behind by itself. A few thousand points, moved here once a frame. Only drawn.
const ROWS = 11, COLS = 120, FOAM = 180;
let S = null, clock = 0, torn = 0;
const trail = [[], []], foam = [[], []];   // per main wheel, newest first

function strip(cols, rows, sheets) {
    const n = cols * rows * sheets, g = new THREE.BufferGeometry(), pos = new THREE.BufferAttribute(new Float32Array(n * 3), 3), a = new THREE.BufferAttribute(new Float32Array(n * 4), 4), ix = [];
    for (let s = 0; s < sheets; s++) for (let c = 0; c < cols - 1; c++) for (let r = 0; r < rows - 1; r++) { const i = s * cols * rows + c * rows + r; ix.push(i, i + rows, i + 1, i + 1, i + rows, i + rows + 1); }
    pos.setUsage(THREE.DynamicDrawUsage); a.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute("position", pos); g.setAttribute("sP", a); g.setIndex(ix); g.setDrawRange(0, 0);
    return g;
}
const white = () => {
    const to = normalize(positionWorld.sub(cameraPosition)), through = dot(to, skyUniforms.uSun).max(0).pow(4);
    return { to, through, col: mix(lightU.uShade.mul(1.7), lightU.uFlat, float(0.68).add(through.mul(0.32))).mul(vec3(0.62, 0.64, 0.66)).mul(through.mul(0.9).add(1)).max(vec3(0.5, 0.48, 0.46).mul(skyUniforms.uNight.oneMinus())) };
};
function mesh(g, m, order, name) {
    const me = new THREE.Mesh(g, m); me.frustumCulled = false; me.renderOrder = order; me.castShadow = me.receiveShadow = false; me.visible = false; me.name = name; me.userData.air = true; scene.add(me); return me;
}
function make() {
    // sP: when it left the wheel (s), its row (0 the slowest, 1 the crest), how much of its flight is over (0 to 1), how strong
    const A = attribute("sP", "vec4");
    const born = varying(A.x), row = varying(A.y), age = varying(A.z), much = varying(A.w);
    const sm = asLight(new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, forceSinglePass: true }));
    {
        // streaked along the throw (fine across the columns, long along the rows), torn more as it flies, the crest ragged
        const streak = texture(noiseTex, vec2(born.mul(0.75), row.mul(0.14).sub(age.mul(0.25)))).r, fine = texture(noiseTex, vec2(born.mul(3.1), row.mul(0.55).sub(age.mul(0.9)))).g;
        const n = streak.mul(0.62).add(fine.mul(0.38)), tear = age.mul(0.34).add(row.pow(3).mul(0.3)).add(0.08);
        const body = smoothstep(tear.sub(0.06), tear.add(0.44), n), W = white();
        const crest = smoothstep(0.55, 1, row);
        // a thin bow where the sun is behind the eye: 42 degrees round the point opposite it
        const off = dot(W.to, skyUniforms.uSun).negate().clamp(-1, 1).acos().mul(57.3), hue = off.sub(40.4).div(2.4);
        const bow = smoothstep(0, 0.3, hue).mul(smoothstep(1, 0.7, hue)).mul(smoothstep(0.05, 0.15, skyUniforms.uSun.y));
        const tone = at => smoothstep(0.45, 0, hue.sub(at).abs()), spectrum = vec3(tone(float(0.8)), tone(float(0.5)), tone(float(0.2)));
        sm.colorNode = W.col.mul(crest.mul(W.through.mul(0.6).add(0.22)).add(1)).add(spectrum.mul(bow).mul(lightU.uFlat).mul(0.09));
        sm.opacityNode = much.mul(body).mul(n.mul(1.1).add(0.95)).mul(age.oneMinus().pow(0.55)).mul(smoothstep(1, 0.5, row).mul(0.75).add(smoothstep(1, 0.9, row).mul(0.25))).mul(smoothstep(0, 0.02, age).mul(0.6).add(0.4))
            .mul(smoothstep(1.5, 7, length(cameraPosition.sub(positionWorld)))).mul(mix(float(1), float(0.55), skyUniforms.uNight)).clamp(0, 0.93);
    }
    // the foam: row is across (0 to 1), age 0 to 1 over its fading; born: how far along (m)
    const fm = asLight(new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, forceSinglePass: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    {
        const x = row.sub(0.5).abs().mul(2), lace = texture(noiseTex, vec2(born.mul(0.09), row.mul(0.45).add(born.mul(0.013)))).r.mul(0.55).add(texture(noiseTex, vec2(born.mul(0.31), row.mul(1.3))).g.mul(0.45));
        const gate = age.sqrt().mul(0.42).add(0.3).add(x.mul(x).mul(0.24)), W = white();
        fm.colorNode = W.col.mul(1.12);
        fm.opacityNode = much.mul(smoothstep(gate, gate.add(0.22), lace)).mul(smoothstep(1, 0.6, x)).mul(age.oneMinus().pow(1.3)).mul(mix(float(1), float(0.5), skyUniforms.uNight)).clamp(0, 0.9);
    }
    const sheets = strip(COLS, ROWS, 6), wake = strip(FOAM, 3, 6);
    return { sheets, wake, sm: mesh(sheets, sm, 3, "spray sheets"), fm: mesh(wake, fm, 2, "ski wake"), at: new THREE.Vector3(), warm: 3 };
}
// the six sheets: which wheel, how steep (degrees), its speed's share, sideways share, the aircraft's way it keeps
const SHEETS = [
    { w: 0, up: 46, s: 1, side: 1, keep: 0.8 }, { w: 0, up: 62, s: 0.86, side: 0.62, keep: 0.76 }, { w: 0, up: 76, s: 0.72, side: 0.08, keep: 0.68 },
    { w: 1, up: 46, s: 1, side: 1, keep: 0.8 }, { w: 1, up: 62, s: 0.86, side: 0.62, keep: 0.76 }, { w: 1, up: 76, s: 0.72, side: 0.08, keep: 0.68 },
];
// once a frame. W: the two main wheels' water, [{ on: it is skiing and how strongly (0 to 1), x, y, z, h: the tyre's depth (m),
// vx, vz: the way it goes }]; level(x, z): the water's height; share: of the graphics
export function slalomFrame(dt, W, level, share) {
    if (!S) S = make();
    const P = SPRAY.sheets3;
    clock += dt;
    for (let i = 0; i < 2; i++) {
        const q = W[i], L = trail[i], F = foam[i];
        if (dt > 0) {
            L.unshift({ t: clock, x: q.x, y: q.y, z: q.z, h: q.h, vx: q.vx, vz: q.vz, on: q.on });
            while (L.length > COLS || L.length && clock - L[L.length - 1].t > P.life) L.pop();
            const head = F[1];
            if (!F.length || !head || Math.hypot(q.x - head.x, q.z - head.z) > P.foam.step) F.unshift({ t: clock, x: q.x, z: q.z, h: q.h, vx: q.vx, vz: q.vz, on: q.on, d: head ? head.d + Math.hypot(q.x - head.x, q.z - head.z) : 0 });
            // (the newest goes with the wheel until it is far enough from the one before)
            if (F.length > 1) Object.assign(F[0], { t: clock, x: q.x, z: q.z, h: q.h, on: q.on, d: F[1].d + Math.hypot(q.x - F[1].x, q.z - F[1].z) });
            while (F.length > FOAM || F.length && clock - F[F.length - 1].t > P.foam.life) F.pop();
        }
    }
    const any = trail.some(L => L.some(p => p.on > 0)), old = foam.some(F => F.some(p => p.on > 0));
    S.warm = Math.max(0, S.warm - dt);
    S.sm.visible = any || S.warm > 0; S.fm.visible = old || S.warm > 0;
    if (!any && !old) { S.sheets.setDrawRange(0, S.warm > 0 ? 3 : 0); S.wake.setDrawRange(0, S.warm > 0 ? 3 : 0); return; }
    const near = W[0];
    S.at.set(Math.round(near.x), 0, Math.round(near.z)); S.sm.position.copy(S.at); S.fm.position.copy(S.at);
    // the sheets
    {
        const pos = S.sheets.attributes.position.array, a = S.sheets.attributes.sP.array, k = P.hold, g = 9.81;
        let o = 0;
        SHEETS.forEach((sh, si) => {
            const L = trail[sh.w], side = sh.w === 0 ? 1 : -1, rad = sh.up * Math.PI / 180, cs = Math.cos(rad), sn = Math.sin(rad);
            for (let c = 0; c < COLS; c++) {
                const p = L[Math.min(c, L.length - 1)], V = p ? Math.hypot(p.vx, p.vz) || 1 : 1, ax = p ? p.vx / V : 0, az = p ? p.vz / V : 0;
                // (the deeper the wheel, the faster thrown: up to the wing at 5 cm, well above it from 12)
                const u = p ? Math.min(P.speed[2], P.speed[0] + P.speed[1] * p.h) * sh.s : 0;
                const tau = p ? clock - p.t : 0, wob = p ? 1 + 0.14 * Math.sin(p.t * 23 + si * 2.1) + 0.09 * Math.sin(p.t * 57 + si) : 1;
                for (let r = 0; r < ROWS; r++, o++) {
                    const rr = r / (ROWS - 1), v = u * (0.35 + 0.65 * rr) * wob, e = (1 - Math.exp(-k * tau)) / k, slip = tau - e;
                    const up = v * sn, out = side * sh.side * v * cs * P.wide;
                    let x = 0, y = 0, z = 0, str = 0, over = 1;
                    if (p) {
                        const fx = p.vx * sh.keep - az * out, fz = p.vz * sh.keep + ax * out;
                        x = p.x + fx * e; z = p.z + fz * e; y = p.y + 0.02 + up * e - g / k * slip;
                        // (over when it is down again)
                        over = tau / Math.max(0.25, 1.9 * up / g);
                        str = y < p.y - 0.05 || over >= 1 ? 0 : p.on;
                        y = Math.max(p.y - 0.05, y);
                    }
                    pos[o * 3] = x - S.at.x; pos[o * 3 + 1] = y; pos[o * 3 + 2] = z - S.at.z;
                    a[o * 4] = (p ? p.t : 0) + si * 3.7; a[o * 4 + 1] = rr; a[o * 4 + 2] = Math.min(1, Math.max(0, over)); a[o * 4 + 3] = c < L.length ? str * (sh.side < 0.5 ? 0.75 : 1) : 0;
                }
            }
        });
        S.sheets.setDrawRange(0, Infinity);
    }
    // what tears off the crests: drops and small soft puffs, from where a sheet's upper rows are now and going its way, so that
    // no sheet ends in a hard edge
    if (dt > 0) {
        torn += dt * P.tear * share;
        const k = P.hold, g = 9.81;
        for (; torn >= 1; torn--) {
            const sh = SHEETS[Math.random() * SHEETS.length | 0], L = trail[sh.w], p = L[Math.random() * L.length | 0];
            if (!p || !(p.on > 0.2)) continue;
            const V = Math.hypot(p.vx, p.vz) || 1, ax = p.vx / V, az = p.vz / V, rad = sh.up * Math.PI / 180, v = Math.min(P.speed[2], P.speed[0] + P.speed[1] * p.h) * sh.s * (0.82 + 0.24 * Math.random());
            const tau = clock - p.t, up = v * Math.sin(rad), out = (sh.w === 0 ? 1 : -1) * sh.side * v * Math.cos(rad) * P.wide, held = Math.exp(-k * tau), e = (1 - held) / k, slip = tau - e;
            const fx = p.vx * sh.keep - az * out, fz = p.vz * sh.keep + ax * out, y = p.y + up * e - g / k * slip;
            if (y < p.y) continue;
            const soft = Math.random() < 0.28, j = () => (Math.random() - 0.5) * 1.6;
            sprayOne(p.x + fx * e + j() * 0.3, y + j() * 0.2, p.z + fz * e + j() * 0.3, fx * held + j(), up * held - g / k * (1 - held) + j(), fz * held + j(),
                soft ? 0.22 + 0.34 * Math.random() : 0.012 + 0.02 * Math.random(), soft ? 0.5 : 0.004, 0.25 + 0.55 * Math.random(), 0.6, soft ? 0.2 : 0.9, false, p.y);
        }
        spraySend();
    }
    // the wake: per wheel a band (three points across), and outside it one thin ripple line each side
    {
        const pos = S.wake.attributes.position.array, a = S.wake.attributes.sP.array, P2 = P.foam;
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
    for (const g of [S.sheets, S.wake]) { g.attributes.position.needsUpdate = true; g.attributes.sP.needsUpdate = true; }
}
// a new flat frame (main.js reanchor)
const _p = new THREE.Vector3(), _v = new THREE.Vector3();
export function shiftSlalom(mp, turn) {
    for (const L of [...trail, ...foam]) for (const p of L) { mp(_p.set(p.x, 0, p.z)); p.x = _p.x; p.z = _p.z; _v.set(p.vx, 0, p.vz).applyQuaternion(turn); p.vx = _v.x; p.vz = _v.z; }
}
export function dropSlalom() { for (const L of [...trail, ...foam]) L.length = 0; }
