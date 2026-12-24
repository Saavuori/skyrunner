import * as THREE from "three";
import { Break, Fn, If, Loop, attribute, cameraPosition, clamp, dot, exp, float, length, max, min, mix, modelWorldMatrix, normalize, positionGeometry, positionWorld, pow, smoothstep, texture3D, uniform, varying, vec3, vec4 } from "three/tsl";
import { wantAsset } from "../assets.js";
import { CL } from "./cloudfield.js";
import { fogDensity, hazeColor, srgbOut } from "./sky.js";

// ---------- solid clouds: the cumulus where the volumetric clouds (render/vclouds.js) don't run ----------
// Balanced, and WebGL 2. Four cloud shapes made beforehand (art/scripts/clouds/make_clouds.py, assets/env/clouds.bin, 1 MB): the
// distance to each one's skin, and how much light reaches inside it from six sides, as small 3D textures. Each cloud is a box
// round one shape; every pixel of its far sides walks along the line of sight by that distance, gathers how much the soft skin
// hides, and is lit once or twice (the first layer, and what shows behind it). So a cloud is the same thing from every side, flat
// underneath, and nothing in it turns to face you. Until the shapes have loaded (or if they never do) the puff clusters of
// world/weather.js are drawn, at the same places and sizes.
export const SC = {
    want: !new URLSearchParams(location.search).has("puffs"),   // (?puffs: the old clusters, for comparing)
    ready: false, steps: 26, mat: null, matDark: null, asked: false,
    skin: 12, billow: 7, cell: 130,          // the skin's softness, the smallest billows' height and size (m)
    grow: 1.12, rise: 1.45,                  // wider and taller than the puffs' own cluster
};
const uSteps = uniform(26, "int");
let S = null;

// the file: "SKCL", version, how many shapes, the distance's cells, the light's cells, the noise's; the distances kept, the room
// round a shape, each shape's height; then the textures
function read(buf) {
    const d = new DataView(buf); let at = 8;
    if (d.getUint32(0, true) !== 0x4c434b53 || d.getUint32(4, true) !== 1) throw new Error("clouds.bin: not version 1 of the shapes");
    const I = () => { const v = d.getUint32(at, true); at += 4; return v; }, F = () => { const v = d.getFloat32(at, true); at += 4; return v; };
    const n = I(), sx = I(), sy = I(), sz = I(), lx = I(), ly = I(), lz = I(), nn = I(), d0 = F(), d1 = F(), margin = F(), heights = Array.from({ length: n }, F);
    const tex = (x, y, z, ch, repeat) => {
        const t = new THREE.Data3DTexture(new Uint8Array(buf, at, x * y * z * ch), x, y, z); at += x * y * z * ch;
        t.format = ch === 1 ? THREE.RedFormat : THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.unpackAlignment = 1;
        t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = t.wrapR = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping; t.needsUpdate = true;
        return t;
    };
    return { n, nn, sx, lx, d0, d1, margin, heights, sdf: tex(sx, sy, sz * n, 1), lit0: tex(lx, ly, lz * n, 4), lit1: tex(lx, ly, lz * n, 4), noise: tex(nn, nn, nn, 1, true) };
}

function material(dark) {
    const M = S.margin, N = S.n;
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false, toneMapped: false, side: THREE.BackSide });
    // aShape: which shape, its height (in half widths), half its width (m), metres of height for a half width; aTurn: its turn
    const sh = attribute("aShape", "vec4"), tu = attribute("aTurn", "vec2"), W = modelWorldMatrix;
    const mid = W.mul(vec4(0, 0, 0, 1)).xyz, kx = length(W.mul(vec4(1, 0, 0, 0)).xyz), ky = length(W.mul(vec4(0, 1, 0, 0)).xyz);
    const into = v => vec3(v.x.mul(tu.x).add(v.z.mul(tu.y)), v.y, v.z.mul(tu.x).sub(v.x.mul(tu.y)));   // the world's axes to the shape's
    const scV = vec3(sh.z.mul(kx), sh.w.mul(ky), sh.z.mul(kx)), eyeV = into(cameraPosition.sub(mid)).div(scV);
    const vRo = varying(eyeV), vRd = varying(into(positionWorld.sub(cameraPosition)).div(scV)), vSc = varying(scV), vK = varying(sh.x), vH = varying(sh.y), vSun = varying(into(normalize(CL.uL)));
    m.colorNode = Fn(() => {
        const H = vH.toVar(), sc = vSc.toVar(), ro = vRo.toVar(), len = length(vRd).toVar(), rd = vRd.div(len).toVar(), L = normalize(vSun).toVar();
        const uvw = (p, half) => vec3(p.x.mul(0.5).add(0.5), p.y.add(M).div(H.add(2 * M)), clamp(p.z.mul(0.5).add(0.5), half, 1 - half).add(vK.add(0.5).floor()).div(N));
        const sdf = p => texture3D(S.sdf, uvw(p, 0.5 / S.sx)).level(0).r.mul(S.d1 - S.d0).add(S.d0);
        const mPer = length(rd.mul(sc)).toVar();   // metres for one of the shape's units along this line
        const ta = vec3(-1, -M, -1).sub(ro).div(rd), tb = vec3(1, H.add(M), 1).sub(ro).div(rd), lo = min(ta, tb);
        const t0 = max(max(lo.x, max(lo.y, lo.z)), 0).toVar(), V = rd.mul(sc).div(mPer).toVar(), D = rd.mul(sc).div(mPer);
        const w0 = min(float(SC.skin).div(sc.x), 0.05).toVar(), near = clamp(float(7000).sub(t0.mul(mPer)).div(5000), 0, 1), amp = min(float(SC.billow).div(sc.x), 0.034).mul(near).toVar(), fr = max(sc.x.div(SC.cell), 2);
        amp.mulAssign(clamp(float(1.5).sub(t0.mul(0.0004 * S.nn).mul(fr)), 0, 1));   // (none where a pixel is wider than its texels)
        const t = t0.add(w0.mul(0.3)).toVar(), tr = float(1).toVar(), A = vec3(0).toVar(), B = vec3(0).toVar(), second = float(0).toVar();
        Loop(uSteps, ({ i }) => {
            const p = ro.add(rd.mul(t)).toVar(), d = sdf(p).toVar(), w = w0.add(min(t.mul(0.0012), 0.012)).toVar(), nz = float(0.45).toVar();
            If(d.lessThan(amp.mul(1.3).add(w)), () => { nz.assign(texture3D(S.noise, p.mul(fr)).level(0).r); d.addAssign(max(nz.sub(0.45), -0.18).mul(amp).mul(2.4)); });
            const st = d.lessThan(w).select(w.mul(0.65), max(d.sub(w.mul(0.8)), w.mul(0.45)).mul(i.toFloat().mul(0.025).add(1))).toVar();
            If(d.lessThan(w), () => {
                const a0 = clamp(float(0.5).sub(d.div(w).mul(0.5)), 0, 1), a = exp(a0.mul(a0).mul(a0.mul(-2).add(3)).mul(st.div(w)).mul(-4.5)).oneMinus(), k = tr.mul(a).toVar(), q = vec3(t, nz, 1).mul(k);
                If(second.greaterThan(0.5), () => { B.addAssign(q); }).Else(() => { A.addAssign(q); });
                tr.mulAssign(a.oneMinus());
                If(tr.lessThan(0.03), () => { Break(); });
            }).ElseIf(A.z.greaterThan(0.04), () => { second.assign(1); });
            t.addAssign(st);
            If(t.greaterThan(len), () => { Break(); });
        });
        const cover = A.z.add(B.z).toVar(), full = tr.lessThan(0.03).select(tr.oneMinus().reciprocal(), float(1));
        const out = vec4(0).toVar();
        If(cover.greaterThan(0.004), () => {
            const lin = c => pow(c, vec3(2.2)), sunC = lin(CL.uSunC), ambC = lin(CL.uAmbC), topC = lin(CL.uTop);
            const cosT = dot(D, L), phase = float(1 - 0.36).div(pow(float(1.36).sub(cosT.mul(1.2)), 1.5)).mul(1 / (4 * Math.PI));   // Henyey-Greenstein, g 0.6
            const shade = (q, thin) => {
                const p = ro.add(rd.mul(q.x.div(max(q.z, 1e-3)))).toVar(), nz = q.y.div(max(q.z, 1e-3)), u = uvw(p.add(rd.mul(0.015)), 0.5 / S.lx).toVar();
                const a0 = texture3D(S.lit0, u).level(0), b0 = texture3D(S.lit1, u).level(0), deep = clamp(b0.b.mul(3).sub(0.35), 0, 1), a = mix(a0, vec4(0.5), deep).toVar(), b = mix(b0.rg, vec4(0.5).rg, deep).toVar();
                const w = L.mul(L), six = vec3(L.x.greaterThan(0).select(a.r, a.g), L.y.greaterThan(0).select(a.b, a.a), L.z.greaterThan(0).select(b.r, b.g)), reach = dot(w, six);
                const d0 = sdf(p).toVar(), s1 = sdf(p.add(L.mul(0.05))).sub(d0).mul(20), s2 = sdf(p.add(L.mul(0.15))).sub(d0).mul(6.667);
                const lit = reach.mul(mix(0.3, 1, clamp(s1.mul(0.58).add(0.42), 0, 1).mul(clamp(s2.mul(0.9).add(0.35), 0, 1).mul(0.65).add(0.35)))).mul(mix(0.84, 1.08, nz));
                // the sky's light: most from above, least from below (the ground's), the sides between
                const sky = a.b.mul(0.55).add(a.a.mul(0.2)).add(a.r.add(a.g).add(b.r).add(b.g).mul(0.16)).mul(mix(0.75, 1, clamp(s1.mul(0.5).add(0.5), 0, 1))).mul(mix(0.86, 1.05, nz));
                return sunC.mul(lit.mul(1.25).add(phase.mul(thin).mul(1.6).mul(reach.mul(0.7).add(0.3)))).add(ambC.mul(sky)).add(topC.mul(0.06).mul(a.b));
            };
            const c1 = shade(A, A.z.mul(-0.7).add(1)), c = c1.toVar();
            If(B.z.greaterThan(0.02), () => { c.assign(c1.mul(A.z).add(shade(B, B.z.mul(-0.7).add(1)).mul(B.z)).div(cover)); });
            if (dark) c.mulAssign(CL.uDark.mul(0.42).mul(clamp(ro.y.add(rd.y.mul(A.x.add(B.x).div(cover))).div(H), 0, 1).mul(0.5).add(0.6)));
            const far = A.x.add(B.x).div(cover).mul(mPer), f = exp(fogDensity.mul(fogDensity).mul(far).mul(far).negate()).oneMinus();
            const shown = pow(exp(c.mul(-1.7)).oneMinus(), vec3(1 / 2.2)).mul(0.99);
            out.assign(vec4(srgbOut(mix(shown, hazeColor(V), f)), clamp(cover.mul(full), 0, 1)));
        });
        return out;
    })();
    return m;
}

// a cloud's own box: g its cluster (userData W, H: the puffs' width and height, m), u two numbers of its own (0 to 1)
function box(g, u, v) {
    const hw = (g.W * 0.5 + 45) * SC.grow, high = g.H * SC.rise, asp = high / hw;
    let k = 0; for (let i = 1; i < S.n; i++) if (Math.abs(Math.log(S.heights[i] / asp)) < Math.abs(Math.log(S.heights[k] / asp))) k = i;
    if (u > 0.6 && S.n > 1) { const j = k === S.n - 1 ? k - 1 : k + 1; if (Math.abs(Math.log(S.heights[j] / asp)) < 0.5) k = j; }   // (not all alike)
    const H = S.heights[k], hy = high / H, a = v * Math.PI * 2, cs = Math.cos(a), sn = Math.sin(a), M = S.margin;
    const b = new THREE.BoxGeometry(2 * hw, (H + 2 * M) * hy, 2 * hw).translate(0, H * hy / 2, 0).rotateY(-a), n = b.attributes.position.count, sh = [], tu = [];
    for (let i = 0; i < n; i++) { sh.push(k, H, hw, hy); tu.push(cs, sn); }
    b.setAttribute("aShape", new THREE.Float32BufferAttribute(sh, 4)); b.setAttribute("aTurn", new THREE.Float32BufferAttribute(tu, 2));
    b.deleteAttribute("uv"); b.deleteAttribute("normal"); b.computeBoundingSphere();
    return b;
}

// asks for the shapes the first time they are wanted; done is called when the clouds can be drawn so
export function wantSolidClouds(clouds) {
    if (SC.asked || !SC.want) return;
    SC.asked = true;
    wantAsset("clouds.shapes").then(buf => {
        if (!buf) return;
        S = read(buf); SC.mat = material(false); SC.matDark = material(true);
        clouds.forEach((c, i) => {
            const r = Math.sin(i * 12.9898) * 43758.5453, u = r - Math.floor(r), v = u * 97.13 - Math.floor(u * 97.13);
            const s = new THREE.Mesh(box(c.geometry.userData, u, v), SC.mat); s.name = "solidcloud"; s.visible = false; c.add(s); c.userData.solid = s;
        });
        SC.ready = true;
    }).catch(e => console.warn("solid clouds: " + (e && e.message)));
}
// each frame: which way the clouds are drawn (vol: the volumetric ones are); SC.steps, how far a pixel may walk, is the quality
// tier's (render/quality.js)
export function solidCloudFrame(clouds, vol, darkMat) {
    if (vol === false) wantSolidClouds(clouds);   // (undefined: the first frames, before the post chain has said)
    const on = SC.ready && SC.want && !vol; uSteps.value = SC.steps;
    if (SC.ready) for (const c of clouds) { const s = c.userData.solid; s.visible = on; s.material = c.material === darkMat ? SC.matDark : SC.mat; }
    return on;
}
