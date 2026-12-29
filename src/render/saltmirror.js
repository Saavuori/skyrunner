// ---------- the mirror of salt ----------
// docs/ARCHITECTURE.md ("Inland water"). A finger of water standing on a flat of salt (src/data/isleview.js VIEW's `mirror`): the
// sky, the clouds and the hills the other way up, and the aeroplane, the salt towers and the birds under their own feet. Nothing is
// drawn twice for the sky and the land: the reflected ray is followed to the cloud field (render/cloudfield.js) and over the
// island's relief map (render/inland.js landMirror). What stands on the water is drawn a second time, each point laid where its
// image is seen on the water (mirrored under it, then drawn along the eye's ray onto it), so that it is exact from any eye and
// costs no more than the thing itself. Low has the sky and the clouds only.
import * as THREE from "three";
import { cameraPosition, clamp, dot, float, length, materialColor, max, min, mix, modelViewMatrix, modelWorldMatrix, modelWorldMatrixInverse, normalize, positionLocal, positionWorld, pow, reflect, smoothstep, texture, vec2, vec3, vec4, attribute } from "three/tsl";
import { asLight, cirrusOver, cloudNoiseTex, lightU, skyColor, skyUniforms } from "./sky.js";
import { CL, TOPS, cfU, cloudMap } from "./cloudfield.js";
import { noiseTex, seaU, stirred } from "./sea.js";
import { paintedLight } from "./tone.js";
import { draw, tier } from "./tier.js";
import { tallHaze } from "../world/epicland.js";
import { landMirror } from "./inland.js";
import { modelRoot } from "../plane/aircraft.js";
import { plane } from "../plane/model.js";

// How much of the flat at P (m from the island's middle) lies under water: wide shallow lobes, none round the strip and none past
// the flat's edge. M: VIEW's mirror
export const filmNode = (P, M) => {
    const lobes = texture(noiseTex, P.div(2300)).g.mul(0.62).add(texture(noiseTex, P.div(790)).r.mul(0.38));
    // (its edge broken into tongues and islets of salt)
    const lace = texture(noiseTex, P.div(137)).g.sub(0.5).mul(0.07).add(texture(noiseTex, P.div(41)).r.sub(0.5).mul(0.035));
    return smoothstep(M.from, M.from + 0.025, lobes.add(lace)).mul(smoothstep(M.dry[2], M.dry[2] + 260, length(P.sub(vec2(M.dry[0], M.dry[1]))))).mul(smoothstep(M.r + 60, M.r - 140, length(P)));
};
const _n = [0, 0], _m = [0, 0], step = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// the same on the processor, for what the wheels throw up (plane/touch.js): x, z from the island's middle
export function filmAt(M, x, z) {
    const lobes = noiseTex.userData.at(x / 2300, z / 2300, _n)[1] * 0.62 + noiseTex.userData.at(x / 790, z / 790, _m)[0] * 0.38;
    return step(M.from, M.from + 0.06, lobes) * step(M.dry[2], M.dry[2] + 260, Math.hypot(x - M.dry[0], z - M.dry[1])) * step(M.r + 60, M.r - 140, Math.hypot(x, z));
}

// the cumulus as the mirror shows them over the colour `sky`: where the reflected ray R from W meets their bases and their middles
function clouds(W, R, sky) {
    const up = max(R.y, 0.02);
    let out = sky;
    // (four slices up through them, or they would lie flat in the water while the ones above stand tall)
    for (const [rise, light, much] of [[0, 0.5, 0.95], [110, 0.75, 0.9], [240, 0.95, 0.85], [390, 1, 0.75]]) {
        const q = W.xz.add(R.xz.mul(cfU.uMid.add(rise - 60).sub(W.y).div(up))), d = q.sub(cfU.uAt), m = texture(cloudMap, d.div(cfU.uSize).add(0.5));
        const wob = texture(cloudNoiseTex, q.div(1400)).r.mul(0.45).add(texture(cloudNoiseTex, q.div(330)).r.mul(0.35)).add(texture(cloudNoiseTex, q.div(83)).r.mul(0.2));
        const c = smoothstep(0.1, 0.85, m.r.mul(wob.mul(2.2).sub(0.25).max(0))).mul(smoothstep(rise, rise + 90, m.g.mul(TOPS).add(20))).mul(smoothstep(cfU.uSize.mul(0.49), cfU.uSize.mul(0.4), max(d.x.abs(), d.y.abs()))).mul(smoothstep(0.015, 0.09, R.y));
        out = mix(out, paintedLight(mix(CL.uAmbC, CL.uTop, light)).mul(1.25), c.mul(much));
    }
    return out;
}

// the sheet of water: V an island's view (world/epicland.js), M its mirror
function sheet(V, M) {
    const n = 110, size = 2 * (M.r + 100), g = new THREE.PlaneGeometry(size, size, n, n); g.rotateX(-Math.PI / 2);
    const U = V.U, W = positionWorld, P = W.xz.sub(U.at), t = U.time, toCam = cameraPosition.sub(W), dist = length(toCam), Vw = toCam.div(dist);
    // all but still: the faintest of ripples, and whatever stirs it (a splash, a wheel)
    const rip = (k, sx, sz) => texture(noiseTex, P.div(k).add(vec2(t.mul(sx), t.mul(sz)))).rg.sub(0.5);
    const by = stirred(W.xz.sub(seaU.uOrigin)).toVar();
    const wind = smoothstep(0.55, 0.75, texture(noiseTex, P.div(900).add(t.mul(0.002))).r);
    const g2 = rip(7, 0.013, -0.009).mul(0.004).add(rip(2.3, -0.021, 0.017).mul(wind.mul(0.03).add(0.002))).mul(smoothstep(1500, 150, dist)).add(by.xy);
    const N = normalize(vec3(g2.x, 1, g2.y)), R0 = reflect(Vw.negate(), N), R = normalize(vec3(R0.x, R0.y.abs().max(0.004), R0.z));
    let c = clouds(W, R, cirrusOver(R, skyColor(R)));
    if (tier() !== "low") c = landMirror(V, W, R, c, M.hills);
    const nv = max(dot(N, Vw), 0), fres = pow(nv.oneMinus(), 3);   // (nv: 0 along the water, 1 straight down)
    // (a mirror: the sky's own colour near the horizon, so that the two melt into one; darker only looking straight down into it)
    c = c.mul(mix(float(0.78), float(1), smoothstep(0.03, 0.45, nv).oneMinus()));
    const glint = pow(max(dot(N, normalize(Vw.add(skyUniforms.uSun))), 0), 1400).mul(9);
    c = c.add(lightU.uFlat.mul(glint).mul(0.25));
    let alpha = mix(float(0.84), float(1), smoothstep(0.06, 0.5, nv).oneMinus());
    // brine pools round the rim: [x, z, half length, half width, turn, colour]
    for (const [x, z, a, b, turn, colour] of M.pools) {
        const q = P.sub(vec2(x, z)), cs = Math.cos(turn), sn = Math.sin(turn), e = length(vec2(q.x.mul(cs).add(q.y.mul(sn)).div(a), q.y.mul(cs).sub(q.x.mul(sn)).div(b))).add(texture(noiseTex, P.div(260)).g.sub(0.5).mul(0.7));
        const inside = smoothstep(1.04, 0.92, e), crust = smoothstep(1.22, 1.06, e).mul(inside.oneMinus());
        const own = paintedLight(mix(vec3(...colour), vec3(0.95, 0.93, 0.88), smoothstep(0.55, 1, e).mul(0.7)));
        c = mix(c, mix(own, c, fres.mul(0.75).add(0.1)), inside);
        c = mix(c, paintedLight(vec3(0.97, 0.95, 0.9)), crust);
        alpha = mix(alpha, float(0.98), inside.add(crust.mul(0.9)).min(1));
    }
    const film = filmNode(P, M), pools = M.pools.reduce((s, [x, z, a]) => max(s, smoothstep(a * 1.3, a, length(P.sub(vec2(x, z))))), float(0));
    const m = asLight(new THREE.MeshBasicNodeMaterial({ colorNode: c, opacityNode: clamp(max(film, pools).mul(alpha), 0, 1), transparent: true, depthWrite: false, toneMapped: false }));
    m.hazeNode = tallHaze;
    m.setupPositionView = () => modelViewMatrix.mul(vec4(attribute("position", "vec3"), 1)).xyz.mul(0.9975);
    const me = new THREE.Mesh(g, m); me.position.set(V.isle.X, M.level, V.isle.Z); me.renderOrder = 1; me.name = "salt mirror"; V.group.add(me);
    return me;
}

// the image of a mesh in the water: its own shape and colours, each point laid on the water where its image is seen
function imageMaterial(V, M, source) {
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
    for (const k of ["map", "color", "vertexColors"]) if (source[k] !== undefined) m[k] = source[k];
    const own = source.colorNode ? vec4(source.colorNode).rgb : materialColor.rgb;
    const at = modelWorldMatrix.mul(vec4(source.positionNode || positionLocal, 1)).xyz, level = float(M.level + 0.05);
    const under = vec3(at.x, float(2 * M.level).sub(at.y), at.z), eye = cameraPosition, t = level.sub(eye.y).div(min(under.y.sub(eye.y), -0.01)), laid = eye.add(under.sub(eye).mul(t));
    m.positionNode = modelWorldMatrixInverse.mul(vec4(laid, 1)).xyz;
    asLight(m).colorNode = own.mul(mix(lightU.uShade, lightU.uFlat, 0.6)).mul(0.9);
    const P = positionWorld.xz.sub(V.U.at), pools = M.pools.reduce((s, [x, z, a]) => max(s, smoothstep(a * 1.3, a, length(P.sub(vec2(x, z))))), float(0));
    m.opacityNode = max(filmNode(P, M), pools).mul(0.86);
    m.hazeNode = tallHaze;
    m.setupPositionView = function (builder) { return THREE.NodeMaterial.prototype.setupPositionView.call(this, builder).mul(0.997); };
    return m;
}

export function makeMirror(V, M) { return { sheet: sheet(V, M), M, images: new Map(), mats: new Map(), wait: 0 }; }

// once a frame: an image for every mesh of the aeroplane and of what stands in the water here (salt towers, birds), kept where its
// own is. near: how far off the island's shore the camera is
export function mirrorFrame(V, cam) {
    const R = V.mirror, M = R.M;
    R.sheet.visible = V.near < 16000;
    const on = draw().air !== undefined && tier() !== "low" && V.near < 2500;
    if (on && (R.wait -= 1) <= 0) {
        R.wait = 30;
        const want = new Set();
        const add = root => root.traverse(o => { if (o.isMesh && o.layers.mask && !o.isBatchedMesh && o.material && !o.material.transparent && !Array.isArray(o.material)) want.add(o); });
        add(modelRoot());
        for (const me of V.solids) want.add(me);
        for (const o of V.group.children) if (o.name.startsWith("life ") && o.geometry.isInstancedBufferGeometry) want.add(o);
        for (const [src, me] of R.images) if (!want.has(src)) { V.group.remove(me); R.images.delete(src); }
        for (const src of want) if (!R.images.has(src)) {
            let mat = R.mats.get(src.material); if (!mat) R.mats.set(src.material, mat = imageMaterial(V, M, src.material));
            // (the aeroplane's moving parts are skinned to its own nodes: the image moves with them)
            const me = src.isSkinnedMesh ? new THREE.SkinnedMesh(src.geometry, mat) : new THREE.Mesh(src.geometry, mat); if (src.isSkinnedMesh) { me.bindMode = src.bindMode; me.bind(src.skeleton, src.bindMatrix); }
            me.name = "image of " + src.name; me.frustumCulled = false; me.renderOrder = 2; me.matrixAutoUpdate = false; me.matrixWorldAutoUpdate = false; V.group.add(me); R.images.set(src, me);
        }
    }
    if (on) plane.updateMatrixWorld();
    for (const [src, me] of R.images) {
        let seen = on; for (let o = src; o && seen; o = o.parent) seen = o.visible;
        me.visible = seen;
        if (seen) me.matrixWorld.copy(src.matrixWorld);
    }
}
export function dropMirror(V) {
    const R = V.mirror; if (!R) return;
    for (const me of R.images.values()) V.group.remove(me);
    for (const m of R.mats.values()) m.dispose();
    R.sheet.material.dispose(); R.sheet.geometry.dispose(); V.group.remove(R.sheet); V.mirror = null;
}
