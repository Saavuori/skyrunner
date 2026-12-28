import * as THREE from "three";
import { rng } from "../util.js";
import { SEA } from "../data/sea.js";
import { SEALOOK } from "../data/graphics.js";
import { renderer } from "./graphics.js";
import { uniformArray } from "./uniforms.js";
import { Fn, Loop, cos, dot, float, sin, uv, vec2, vec4 } from "three/tsl";

// ---------- the sea's small waves ----------
// The dozen simulated waves (world/waves.js) carry the floats and move the surface. A real sea has thousands more on top,
// each running at its own speed: they make its texture, its glitter and its grain from the air. They are summed here
// every frame into three square pictures that repeat (data/graphics.js SEALOOK.tiles: how many to 4,096 m, so they fit the sea's
// snapping origin), each with `n` waves between two lengths, spread about the wind. A picture holds the slope (red,
// green), the slope squared (blue) and how the crests crowd (alpha); its mipmaps then say, for a patch of water as
// wide as a pixel, which way it leans on the whole and how rough it is, which is what the sun's glitter and the sky's
// reflection need far off (render/sea.js). Only drawn: nothing floats on them.
const C = SEA.small, TAU = Math.PI * 2;
const quad = new THREE.QuadMesh();
export const RIPPLE = SEALOOK.tiles.map((t, j) => {
    const rt = new THREE.RenderTarget(C.size, C.size, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping });
    rt.texture.anisotropy = 16; rt.texture.name = "ripples" + j;
    const list = Array.from({ length: t.n }, () => new THREE.Vector4());
    return { t, rt, list, node: uniformArray(list), waves: [], mat: null };
});
const W = { from: null, U: -1 };
// the waves themselves: whole numbers of them across the tile, so that it repeats without a seam
function choose(from, U) {
    W.from = from; W.U = U;
    // (Cox and Munk's measure of how steep the sea's surface is in a wind of U m/s)
    const steep = C.steep[0] + C.steep[1] * U, dx = -Math.sin(from), dz = Math.cos(from), down = Math.atan2(dz, dx);
    RIPPLE.forEach(({ t, waves, list }, j) => {
        const r = rng(7100 + j), side = 4096 / t.per; waves.length = 0;
        let sum = 0;
        for (let i = 0; i < t.n; i++) {
            const len = t.len[0] * Math.pow(t.len[1] / t.len[0], (i + r()) / t.n), off = (r() * 2 - 1) * t.fan, a = down + off, n = side / len;
            const kx = Math.round(Math.cos(a) * n), kz = Math.round(Math.sin(a) * n) || (kx ? 0 : 1), k = Math.hypot(kx, kz) * TAU / side, w = 0.62 + 0.38 * Math.cos(off) ** 2;
            waves.push({ om: Math.sqrt(9.81 * k + 7.4e-5 * k * k * k), ph: r() * TAU, w }); sum += w * w / 2;
            list[i].set(kx * TAU, kz * TAU, 0, w);
        }
        const amp = Math.sqrt(steep * t.share / sum);
        for (const v of list) v.w *= amp;
    });
}
function material(R) {
    const m = new THREE.NodeMaterial(); m.depthTest = m.depthWrite = false;
    // (the picture's rows run down from the top: v is turned so that a texel lies where the sea will look for it)
    m.fragmentNode = Fn(() => {
        const p = vec2(uv().x, uv().y.oneMinus()), sl = vec2(0).toVar(), sq = float(0).toVar();
        Loop(R.t.n, ({ i }) => {
            const A = R.node.element(i), th = dot(A.xy, p).add(A.z);
            sl.subAssign(A.xy.normalize().mul(sin(th).mul(A.w))); sq.addAssign(cos(th).mul(A.w));
        });
        return vec4(sl, dot(sl, sl), sq);
    })();
    return m;
}
// once a frame, before the sea is drawn: t the sea's time, from and U the wind it runs before
export function ripplesFrame(t, from, U) {
    const turned = W.from === null ? 9 : Math.abs(Math.atan2(Math.sin(from - W.from), Math.cos(from - W.from)));
    if (turned > 0.25 || Math.abs(U - W.U) > 0.6) choose(from, U);
    const was = renderer.getRenderTarget(), mrt = renderer.getMRT(); renderer.setMRT(null);
    for (const R of RIPPLE) {
        R.waves.forEach((w, i) => { const a = w.ph - w.om * t; R.list[i].z = a - TAU * Math.floor(a / TAU); });
        quad.material = R.mat || (R.mat = material(R));
        renderer.setRenderTarget(R.rt); quad.render(renderer);
    }
    renderer.setRenderTarget(was); renderer.setMRT(mrt);
}
