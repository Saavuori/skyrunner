import * as THREE from "three";
import { Fn, attribute, cameraPosition, cameraViewMatrix, clamp, dot, float, floor, fract, length, luminance, max, min, mix, normalWorldGeometry, normalize, positionWorld, sin, smoothstep, specularF90, texture, vec2, vec3, vec4 } from "three/tsl";
import { lin } from "../render/graphics.js";
import { noiseTex } from "../render/sea.js";
import { VIEW } from "../data/isleview.js";
import { reliefUv } from "./epicland.js";

// ---------- the ground of the islands that are not green ----------
// The authored islands' ground (world/epicland.js, world/epicground.js) is made for wet green mountains. An island of sand, salt, ash
// or ice (src/data/isleview.js) keeps that material, its borders, its light and its far and near versions, and has its colours, gloss and small
// relief laid over it here, as a last step: so near tiles, the far mesh and the solid rock agree.
const C = v => { const c = lin(v); return vec3(c.r, c.g, c.b); };
export const skinOf = isle => (VIEW[isle.key] || {}).ground || null;

// how far p (in cells) is from the nearest border between cells whose middles are strewn about: cracked mud, dried salt
const hash = p => fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))).mul(43758.5453));
export const border = Fn(([p]) => {
    const i = floor(p).toVar(), f = fract(p).toVar(), a = float(9).toVar(), b = float(9).toVar();
    for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) { const o = vec2(x, y), r = o.add(hash(i.add(o)).mul(0.8).add(0.1)).sub(f), d = dot(r, r).toVar(); b.assign(min(b, max(a, d))); a.assign(min(a, d)); }
    return b.sqrt().sub(a.sqrt());
});

export function skin(m, V, solid = false) {
    const K = skinOf(V.isle); if (!K) return m;
    const U = V.U, W = positionWorld, P = W.xz.sub(U.at), y = W.y, dist = length(cameraPosition.sub(W)), G = normalize(normalWorldGeometry), up = G.y, base = m.colorNode.rgb, fine = V.T.triplanar !== false;
    const n = (k, ch = "r", o = 0) => texture(noiseTex, P.div(k).add(o))[ch];
    const l = U.light.sample(reliefUv(U, W.xz)), sh = mix(U.shade, float(1), l.r).mul(mix(float(0.62), float(1), l.g)), shade = solid ? sh.max(0.4) : sh;
    const land = solid || !V.land ? vec4(0) : U.land.sample(reliefUv(U, W.xz)), n0 = m.normalNode, r0 = m.roughnessNode;
    // (the sea's floor keeps its own colours)
    const dry = smoothstep(-1.2, 0.2, y), silt = solid ? float(0) : attribute("aMix", "vec4").y;
    const near = m0 => smoothstep(m0, m0 * 0.25, dist), bump = (gx, gz) => normalize(cameraViewMatrix.mul(vec4(normalize(G.add(vec3(gx.negate(), 0, gz.negate()))), 0)).xyz);
    const put = (colour, w, rough, normal = null) => { const c = m.colorNode.rgb; m.colorNode = vec4(mix(c, colour.mul(shade), w), 1); m.roughnessNode = mix(m.roughnessNode, rough, w); if (normal) m.normalNode = normalize(mix(m.normalNode, normal, w)); };
    // the ground's own light and dark, in another colour: what is turf and what is rock by the land map, or by how steep it lies
    const recolour = (grass, rock) => {
        const g = luminance(base.div(shade.max(0.05))), k = clamp(g.div(0.1), 0.45, 1.75), stone = V.land && !solid ? max(smoothstep(0.35, 0.6, land.r), smoothstep(0.62, 0.45, up)) : solid ? float(1) : smoothstep(0.85, 0.68, up);
        const own = base.div(shade.max(0.05)), c = mix(grass ? C(grass).mul(k.mul(0.75).add(0.25)) : own, C(rock).mul(k.mul(0.6).add(0.4)), stone);
        const wood = solid ? float(0) : attribute("aMix", "vec4").x;
        put(c, dry.mul(smoothstep(2.2, 4.5, y)).mul(grass ? wood.mul(0.75).oneMinus() : stone), r0);
    };

    if (K.kind === "dry") recolour(K.grass, K.rock);

    if (K.kind === "dune") {
        const Gn = V.isle.D.woods.green, green = Gn ? smoothstep(Gn[2] - 60, Gn[2] + Gn[3] + 60, P.x.mul(Gn[0]).add(P.y.mul(Gn[1])).add(n(900, "g").sub(0.5).mul(420))) : float(0);
        const sand = mix(C(K.sand), C(K.shade), n(640, "g").mul(0.6).add(n(57).mul(0.4)).sub(0.25).clamp(0, 1)).mul(n(9.1, "g").mul(0.1).add(n(1.7).mul(0.1)).add(0.9));
        // the wind's ripples: long low ones, and the small ones at your feet
        const way = V.isle.D.wind.from * Math.PI / 180, d = vec2(Math.sin(way), -Math.cos(way)), run = dot(P, d), wob = n(61, "g").mul(9).add(n(17).mul(3));
        const r1 = sin(run.div(4.6).add(wob)).mul(0.055).mul(near(900)), r2 = sin(run.div(0.19).add(wob.mul(3.1))).mul(0.14).mul(near(70)), r = r1.add(r2).mul(silt.oneMinus());
        const wet = max(smoothstep(0.15, 0.7, silt), smoothstep(1.1, 0.3, y));
        put(sand.mul(mix(float(1), float(0.66), wet)).mul(r.mul(-1.2).add(1)), dry.mul(green.oneMinus()), mix(float(0.92), float(0.55), wet), solid ? null : bump(r.mul(d.x), r.mul(d.y)));
        // old wood, bleached and silvered by the sun, its grain along it; the sand all round throws light back up into it (without
        // that and with the ground's shade laid on it once more it was a black hole against the dunes)
        if (solid) {
            const grain = texture(noiseTex, vec2(P.x.add(P.y).div(9.3), y.div(1.6))).g.mul(0.65).add(n(1.3).mul(0.35)), wood = mix(mix(C("#8a7358"), C("#c9b79a"), smoothstep(0.3, 0.7, grain)), C("#5a4330"), smoothstep(0.55, 0.75, n(6.7, "g", 0.3)).mul(0.6));
            m.colorNode = vec4(wood, 1); m.roughnessNode = float(0.9);
            m.emissiveNode = wood.mul(vec3(0.3, 0.23, 0.15)).mul(U.night.oneMinus()); m.normalNode = null; m.aoNode = null;
        }
    }

    if (K.kind === "salt") {
        recolour(K.grass, K.rock);
        const r = length(P), plain = smoothstep(5.6, 4.35, y).mul(smoothstep(1.2, 2.2, y)).mul(smoothstep(K.r + 130, K.r - 60, r)), DR = K.dry;
        // the wet part: a film over most of it, in great shallow lobes, none where the strip lies
        const lobes = n(2300, "g").mul(0.62).add(n(790).mul(0.38)), film = solid ? float(0) : smoothstep(0.4, 0.47, lobes).mul(smoothstep(DR[2], DR[2] + 260, length(P.sub(vec2(DR[0], DR[1]))))).toVar();
        const near1 = near(240), edge = fine ? border(P.div(1.35).add(n(23, "g").mul(0.6))).mul(near1).add(near1.oneMinus()) : float(1), ridge = smoothstep(0.14, 0.02, edge).mul(near1), wide = n(31).mul(0.5).add(n(7.3, "g").mul(0.5));
        const salt = mix(C(K.salt), C(K.crust), smoothstep(0.5, 0.75, n(190, "g").mul(0.6).add(wide.mul(0.4))).mul(0.55)).mul(wide.mul(0.12).add(0.9)).mul(mix(float(1), float(1.06), ridge));
        // (under the film the salt is wet: darker, and what you see is mostly the sky on it)
        const flat = normalize(cameraViewMatrix.mul(vec4(normalize(vec3(n(2.9).sub(0.5).mul(0.012), 1, n(3.7, "g").sub(0.5).mul(0.012))), 0)).xyz), rough = bump(ridge.mul(wide.sub(0.5)).mul(0.9), ridge.mul(n(5.1).sub(0.5)).mul(0.9));
        put(mix(salt, salt.mul(vec3(0.5, 0.53, 0.56)), film), plain, mix(float(0.86), float(0.045), film), solid ? null : mix(rough, flat, film));
        const was = m.setupSpecular; m.setupSpecular = function () { was.call(this); specularF90.assign(mix(specularF90, float(1), film.mul(plain))); };
    }

    if (K.kind === "ash") {
        const O = K.olive, hot = land.a, hy = y.add(n(260, "g").sub(0.5).mul(240)).add(n(71).sub(0.5).mul(70));
        // old lava: black, ropy where it ran, broken where it cooled
        const rope = sin(dot(P, vec2(0.21, 0.13)).add(n(37, "g").mul(16)).add(n(11).mul(5))), crust = n(6.3, "g").mul(0.5).add(n(1.9).mul(0.5));
        const lava = mix(vec3(0.02, 0.019, 0.019), vec3(0.075, 0.068, 0.064), crust.mul(0.75).add(rope.mul(0.12)).clamp(0, 1));
        // (patches on a face that steep, read from above, would be drawn out into stripes: read them from a slant)
        const Q = P.add(vec2(y.mul(0.83), y.mul(-0.61))), q = (k, ch = "r", o = 0) => texture(noiseTex, Q.div(k).add(o))[ch];
        const rust = smoothstep(0.55, 0.72, q(330, "r", 0.3).mul(0.65).add(q(83, "g").mul(0.35))), ash = mix(mix(vec3(0.052, 0.049, 0.049), vec3(0.115, 0.107, 0.1), n(47, "g").mul(0.6).add(crust.mul(0.4))), vec3(0.2, 0.066, 0.036).mul(crust.mul(0.6).add(0.6)), rust.mul(0.75));
        // sulphur lies only round the vents: a crust at the mouth, broken into blots further out, and a pale bloom round it all
        const rag = q(41, "g").sub(0.5).mul(1.3).add(q(13, "r", 0.4).sub(0.5).mul(0.8)), blot = q(7.3, "g", 0.2).mul(0.55).add(q(19, "r", 0.7).mul(0.55));
        let vent = float(0), bloom = float(0);
        for (const [vx, vz, r] of K.vents || []) { const d = length(P.sub(vec2(vx, vz))).div(r * 0.72).add(rag); vent = max(vent, smoothstep(1.05, 0.15, d)); bloom = max(bloom, smoothstep(1.7, 0.4, d)); }
        const sulphur = smoothstep(0.76, 0.9, vent.mul(0.52).add(blot.mul(0.66))).mul(smoothstep(0.02, 0.2, vent)), mouth = smoothstep(0.62, 0.92, vent.add(blot.sub(0.55).mul(0.5)));
        const high = smoothstep(K.from, K.to, hy), small = fine && !solid ? bump(rope.mul(0.16).add(crust.sub(0.5).mul(0.9)).mul(near(260)), crust.sub(0.5).mul(0.9).mul(near(260))) : null;
        put(mix(mix(ash, vec3(0.2, 0.17, 0.11).mul(crust.mul(0.6).add(0.7)), bloom.mul(blot).mul(0.8)), mix(vec3(0.21, 0.14, 0.008), vec3(0.34, 0.29, 0.07), mouth).mul(crust.mul(0.45).add(0.75)), sulphur.mul(0.82)), dry.mul(high), float(0.95), small);
        put(lava, dry.mul(solid ? float(1) : smoothstep(0.3, 0.62, hot.add(crust.sub(0.5).mul(0.35)))), float(0.8), small);
        const beach = smoothstep(5.2, 3.4, y.add(n(19).mul(1.6))).mul(smoothstep(0.62, 0.8, up)), olive = smoothstep(O[2], O[2] * 0.7, length(P.sub(vec2(O[0], O[1]))));
        const trod = solid ? float(0) : max(attribute("aMix", "vec4").w.oneMinus(), attribute("aMix", "vec4").z.mul(0.9)).mul(smoothstep(60, 30, y));
        const grain = n(3.3, "g").mul(0.4).add(n(0.8).mul(0.3)).add(0.65);
        // round a hot spring: black and glossy where the water laps, then a shelf of pale sinter with orange where it spills over
        if (!solid) for (const [sx, sz, level, reach] of K.springs || []) {
            const inside = smoothstep(reach, reach * 0.8, length(P.sub(vec2(sx, sz)))), over = y.sub(level).add(n(11, "g").sub(0.5).mul(0.7)), runs = smoothstep(0.52, 0.72, n(29, "r", 0.1).mul(0.6).add(n(9, "g").mul(0.4)));
            const sinter = mix(vec3(0.34, 0.3, 0.23), vec3(0.55, 0.5, 0.4), n(3.7, "r").mul(0.6).add(n(13, "g").mul(0.5)));
            put(mix(sinter, vec3(0.42, 0.17, 0.03), runs.mul(smoothstep(2, 0.7, over))), inside.mul(smoothstep(2.3, 1.2, over)), float(0.6));
            put(mix(vec3(0.06, 0.045, 0.02), vec3(0.2, 0.09, 0.02), runs), inside.mul(smoothstep(0.75, 0.35, over)).mul(smoothstep(-0.4, 0.1, over)), float(0.08));
        }
        if (!solid) put(mix(vec3(0.047, 0.045, 0.047), vec3(0.2, 0.235, 0.085), olive).mul(grain).mul(mix(float(0.6), float(1), smoothstep(0.2, 1.3, y))), dry.mul(max(max(beach, smoothstep(0.1, 0.5, trod.add(n(23).sub(0.5).mul(0.3)))), olive.mul(smoothstep(0.55, 0.75, up)))), mix(float(0.35), float(0.9), smoothstep(0.2, 1.3, y)));
        // the rock beside running lava stands in its light: faint by day, plain at dusk (aMix.y by lava: world/epicgen.js wetness)
        if (!solid) {
            const lit = silt.mul(smoothstep(0.08, 0.6, hot)), evening = smoothstep(0.42, 0.04, U.sun.y);
            m.emissiveNode = vec3(1, 0.17, 0.018).mul(lit.mul(lit)).mul(crust.mul(0.7).add(0.45)).mul(mix(float(0.006), float(0.038), max(evening, U.night)));
        }
    }

    if (K.kind === "ice") {
        recolour("#5c5540", "#4a4a4e");
        const grit = n(5.7, "g").mul(0.5).add(n(1.6).mul(0.5)), drift = n(210, "g").sub(0.5).mul(340).add(n(53).sub(0.5).mul(150));
        // gravel by the water
        if (!solid) put(mix(vec3(0.1, 0.098, 0.096), vec3(0.24, 0.235, 0.23), grit), dry.mul(smoothstep(9, 4, y.add(n(41).mul(4)))).mul(smoothstep(0.6, 0.85, up)), float(0.9));
        // snow where it can lie, in the gullies lower down
        const lies = smoothstep(0.5, 0.74, up.add(n(29, "g").sub(0.5).mul(0.26))), snow = smoothstep(K.from, K.to, y.add(drift)).mul(lies), blown = n(17, "g").mul(0.06).add(0.86);
        put(vec3(0.86, 0.9, 0.95).mul(blown), snow.mul(dry), float(0.7), solid ? null : bump(n(13).sub(0.5).mul(0.3).mul(near(500)), n(11, "g").sub(0.5).mul(0.3).mul(near(500))));
        // the glacier: white and worn on top, blue where it is steep or split
        const ice = solid ? float(1) : smoothstep(0.35, 0.65, land.a), deep = smoothstep(0.93, 0.55, up.add(n(23, "g").sub(0.5).mul(0.12))), band = sin(y.div(2.3).add(n(47).mul(9))).mul(0.5).add(0.5);
        const old = mix(vec3(0.74, 0.82, 0.88), vec3(0.5, 0.56, 0.6), smoothstep(0.5, 0.72, n(130, "g").mul(0.6).add(n(9.7).mul(0.4)))), blue = mix(vec3(0.1, 0.36, 0.56), vec3(0.42, 0.68, 0.82), band.mul(0.6).add(grit.mul(0.4)));
        put(mix(old, blue, deep), ice.mul(dry), mix(float(0.6), float(0.3), deep), solid ? null : bump(grit.sub(0.5).mul(0.7).mul(near(400)), n(3.1).sub(0.5).mul(0.7).mul(near(400))));
        m.emissiveNode = blue.mul(shade).mul(ice.mul(deep).mul(dry)).mul(0.1).mul(U.night ? U.night.oneMinus() : 1);
    }
    return m;
}
