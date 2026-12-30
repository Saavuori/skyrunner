import * as THREE from "three";
import { Fn, If, attribute, cameraPosition, cameraViewMatrix, abs, clamp, cos, dot, float, floor, fract, fwidth, length, luminance, max, min, mix, normalWorldGeometry, normalize, positionWorld, sin, smoothstep, step, specularF90, texture, vec2, vec3, vec4 } from "three/tsl";
import { lin } from "../render/graphics.js";
import { noiseTex } from "../render/sea.js";
import { VIEW } from "../data/isleview.js";
import { reliefUv } from "./epicland.js";
import { filmNode } from "../render/saltmirror.js";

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

// 1 on the stretch from 0 to L, easing out over 20 m at its ends
const step0 = (t, L) => smoothstep(0, 20, t).mul(smoothstep(L, L - 20, t));

export function skin(m, V, solid = false) {
    const K = skinOf(V.isle); if (!K) return m;
    const U = V.U, W = positionWorld, P = W.xz.sub(U.at), y = W.y, dist = length(cameraPosition.sub(W)), G = normalize(normalWorldGeometry), up = G.y, base = m.colorNode.rgb, fine = V.T.triplanar !== false;
    const n = (k, ch = "r", o = 0) => texture(noiseTex, P.div(k).add(o))[ch];
    // (the ground's colour holds no shade any more: world/epicland.js hillShade; sh is kept for what glows of itself)
    const l = U.light.sample(reliefUv(U, W.xz)), sh = mix(U.shade, float(1), l.r).mul(mix(float(0.62), float(1), l.g)), shade = float(1);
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
    if (K.kind === "dry" && K.tones) {
        // stone in cool and warm by height, pale to cream above; dark varnish running down it, gold on the tips where the sun finds them;
        // moss and hanging green in the depths
        const steep = solid ? float(1) : smoothstep(0.85, 0.66, up), own = luminance(m.colorNode.rgb).div(shade.max(0.05)), light = clamp(own.div(0.26), 0.55, 1.35);
        const along = mix(P.x, P.y, smoothstep(0.3, 0.7, G.x.abs().div(G.x.abs().add(G.z.abs()).max(0.01))));
        const h = y.add(n(310, "g").sub(0.5).mul(60)).add(n(41).sub(0.5).mul(14));
        let stone = mix(C(K.tones[0]), C(K.tones[1]), smoothstep(60, 140, h));
        stone = mix(stone, C(K.tones[2]), smoothstep(150, 230, h));
        stone = mix(stone, C(K.tones[3]), smoothstep(0.5, 0.68, n(120, "r", 0.6).mul(0.6).add(n(33, "g").mul(0.4))).mul(0.65)).mul(light).mul(n(2.3, "g").mul(0.2).add(n(17).mul(0.14)).add(0.83));
        const streak = texture(noiseTex, vec2(along.div(23), y.div(330))).r.mul(0.6).add(texture(noiseTex, vec2(along.div(7.1), y.div(120).add(0.4))).g.mul(0.4));
        stone = mix(stone, stone.mul(vec3(0.42, 0.4, 0.42)), smoothstep(0.54, 0.68, streak).mul(0.75));
        stone = mix(stone, C(K.gold).mul(light), smoothstep(195, 290, h).mul(smoothstep(-0.1, 0.6, dot(G, U.sun))).mul(0.6));
        put(stone, steep.mul(dry).mul(smoothstep(3, 9, y)), float(0.9));
        const deep = smoothstep(150, 70, y).mul(smoothstep(4, 14, y));
        const moss = smoothstep(0.5, 0.64, n(67, "g", 0.2).mul(0.55).add(n(19).mul(0.3)).add(up.mul(0.2))).mul(deep);
        const hang = smoothstep(0.56, 0.66, texture(noiseTex, vec2(along.div(11), y.div(95))).g.mul(0.65).add(n(53, "r", 0.9).mul(0.35))).mul(smoothstep(190, 110, y)).mul(steep);
        put(mix(C("#35531f"), C("#6d8a32"), n(3.7, "g").mul(0.6).add(n(1.3).mul(0.4))), max(moss, hang).mul(dry), float(0.95));
        if (K.court) {
            const [cx, cz, cr] = K.court, [tx, tz] = K.tooth, from = P.sub(vec2(cx, cz)), off = P.sub(vec2(tx, tz)), wob = n(47, "g").sub(0.5).mul(16);
            if (!solid) {
                // the court's floor is a lawn the goats keep short, with paths of pale sand: one round the great tooth, one in from the eye and
                // one out to the south-east
                const inside = smoothstep(cr - 6, cr - 30, length(from)).mul(smoothstep(106, 102.5, y)).mul(smoothstep(0.85, 0.95, up)).mul(smoothstep(99.1, 99.7, y));
                put(mix(C("#748a3c"), C("#98a052"), n(31, "g").mul(0.7).add(n(5.3).mul(0.5)).sub(0.15)).mul(n(1.1).mul(0.18).add(0.91)), inside, float(0.95));
                const seg = (ax, az, bx, bz) => { const a = P.sub(vec2(ax, az)), d = vec2(bx - ax, bz - az), t = clamp(dot(a, d).div(dot(d, d)), 0, 1); return length(a.sub(d.mul(t))); };
                const way = min(abs(length(off).add(wob.mul(0.4)).sub(84)), min(seg(196, -133, tx - 84, tz - 6).add(wob.mul(0.5)), seg(tx + 60, tz + 58, 600, 30).add(wob.mul(0.5))));
                put(mix(C("#d9c498"), C("#c4ac80"), n(2.3, "g")), inside.mul(smoothstep(6.5, 3, way)), float(0.95));
            } else {
                // and the tooth itself stands in the light: paler and warmer than all round it
                const lit = smoothstep(48, 30, length(off)).mul(smoothstep(112, 150, y));
                put(C("#f2d596").mul(n(3.1, "g").mul(0.25).add(n(19).mul(0.2)).add(0.75)), lit.mul(0.6), float(0.9));
                m.emissiveNode = C("#f0c878").mul(lit).mul(0.05).mul(U.night.oneMinus());
            }
        }
    }
    if (K.kind === "dry" && K.beds) {
        // The beds of the rock, as a canyon has them (K.beds: [thickness in m, colour], from the sea up, over and over): a few thick cliff
        // makers and packets of thin ones, colours near one another; broken by small faults where a bed jumps; dark varnish and pale streaks
        // running down over them; and at the foot, fans of scree the colour of what lies above
        const tall = K.beds.reduce((a, b) => a + b[0], 0), fault = step(0, dot(P, vec2(0.91, 0.41)).add(n(190, "g").mul(25)).sub(240)).mul(17).sub(step(0, dot(P, vec2(-0.34, 0.94)).sub(610)).mul(11)).add(step(0, dot(P, vec2(0.6, -0.8)).sub(1280)).mul(8));
        const h = y.add(fault).add(n(520, "g").sub(0.5).mul(30)).add(n(47).sub(0.5).mul(3)), soft = fwidth(h).max(0.5);
        const bedsAt = v => { const q = fract(v.div(tall)).mul(tall); let col = C(K.beds[0][1]), at = 0; for (let i = 1; i < K.beds.length; i++) { at += K.beds[i - 1][0]; col = mix(col, C(K.beds[i][1]), smoothstep(float(at).sub(soft), float(at).add(soft), q)); } return col; };
        const steep = smoothstep(0.82, 0.62, up).mul(smoothstep(14, 30, y)), own = luminance(m.colorNode.rgb).div(shade.max(0.05)), light = clamp(own.div(0.28), 0.62, 1.28);
        const along = mix(P.x, P.y, smoothstep(0.3, 0.7, G.x.abs().div(G.x.abs().add(G.z.abs()).max(0.01))));
        const streak = texture(noiseTex, vec2(along.div(31), y.div(420))).r.mul(0.6).add(texture(noiseTex, vec2(along.div(9.3), y.div(150).add(0.3))).g.mul(0.4));
        let rock = bedsAt(h).mul(n(2.7, "g").mul(0.16).add(n(61).mul(0.14)).add(0.85)).mul(light);
        rock = mix(rock, rock.mul(vec3(0.5, 0.42, 0.4)), smoothstep(0.55, 0.68, streak).mul(n(230, "g", 0.4).mul(1.6).clamp(0, 1)).mul(0.8));
        rock = mix(rock, rock.mul(1.2).add(0.03), smoothstep(0.42, 0.33, streak).mul(0.45));
        put(rock, steep.mul(dry).mul(solid ? float(0.9) : float(1)), float(0.92));
        if (!solid) {
            const foot = smoothstep(95, 40, y.add(texture(noiseTex, vec2(along.div(120), 0.37)).r.sub(0.5).mul(110))).mul(smoothstep(12, 24, y)).mul(smoothstep(0.62, 0.74, up)).mul(smoothstep(0.93, 0.84, up));
            put(mix(bedsAt(h.add(62)), C("#a98660"), float(0.35)).mul(n(1.6, "g").mul(0.35).add(n(7.1).mul(0.25)).add(0.72)), foot.mul(dry), float(0.96));
        }
        if (!solid) {
            // the floor of the Cut: green along the water, dry gravel and sand further out
            const low = smoothstep(34, 22, y).mul(smoothstep(0.86, 0.95, up)).mul(smoothstep(1.2, 2.5, y));
            put(mix(C("#b09268"), C("#8d7454"), n(37, "g").mul(0.5).add(n(9.3).mul(0.5))), low.mul(0.8), float(0.95));
            put(mix(C("#46682a"), C("#7c9440"), n(31, "g").mul(0.6).add(n(8.7).mul(0.4))).mul(n(4.9).mul(0.3).add(0.85)), low.mul(max(smoothstep(0.02, 0.4, silt), smoothstep(0.46, 0.6, n(120, "g", 0.7).mul(0.6).add(n(27).mul(0.4))))), float(0.9));
            // on top, the plains are not one colour: gold, red earth, sage; and the ledges of the walls hang green
            const flat = smoothstep(0.88, 0.96, up), top = flat.mul(smoothstep(225, 245, y)), a = n(1100, "g", 0.13), b = n(430, "r", 0.61);
            put(mix(C("#a4522f"), C("#b9653c"), n(17)), top.mul(smoothstep(0.54, 0.6, a.mul(0.75).add(b.mul(0.25)))).mul(0.85), float(0.95));
            put(mix(C("#7d8a4c"), C("#96a05c"), n(9)), top.mul(smoothstep(0.46, 0.4, a.mul(0.75).add(b.mul(0.25)))).mul(0.8), float(0.95));
            const ledge = smoothstep(0.82, 0.93, up).mul(smoothstep(16, 30, y)).mul(smoothstep(232, 214, y));
            put(mix(C("#3f5c23"), C("#6f8a36"), n(5.1, "g")).mul(n(1.7).mul(0.5).add(0.75)), ledge.mul(smoothstep(0.42, 0.58, n(173, "g", 0.31).mul(0.65).add(n(59, "r", 0.77).mul(0.35)))), float(0.9));
        }
    }

    // bare limestone, as rain leaves it (karst): grey, stained warm and dark; cut into blocks by joints and the grooves between them, where
    // ferns and grass have found soil; moss on the side the sun leaves; small round hollows; and white only where it has lately broken
    if (K.kind === "karst") {
        const own = base.div(shade.max(0.05)), lum = luminance(own);
        const marked = V.land && !solid ? smoothstep(0.35, 0.6, land.r) : solid ? float(1) : float(0);
        // (bare is what the ground under it left grey or pale: turf and forest floor are greener than they are red)
        const palish = smoothstep(0.0, -0.02, own.g.sub(own.r)).mul(smoothstep(0.09, 0.2, lum));
        const bare = max(max(marked, palish), smoothstep(0.62, 0.45, up)).mul(dry).mul(smoothstep(2.6, 4.6, y));
        const Q = P.add(vec2(y.mul(0.83), y.mul(-0.61))), q = (k, ch = "r", o = 0) => texture(noiseTex, Q.div(k).add(o))[ch];
        const big = q(170, "g", 0.13), mid = q(41, "r", 0.57), fine = q(6.3, "g", 0.21), grain = q(1.7, "r", 0.71);
        let stone = mix(vec3(0.17, 0.166, 0.155), vec3(0.37, 0.355, 0.32), smoothstep(0.32, 0.68, mid.mul(0.5).add(fine.mul(0.3)).add(grain.mul(0.2))));
        stone = mix(stone, vec3(0.3, 0.205, 0.115), smoothstep(0.56, 0.72, big.mul(0.6).add(q(23, "g", 0.4).mul(0.4))).mul(0.8));
        stone = mix(stone, vec3(0.065, 0.068, 0.064), smoothstep(0.55, 0.7, q(97, "r", 0.83).mul(0.55).add(q(14, "g", 0.3).mul(0.45))).mul(0.75));
        // the grooves between the blocks (clints): near by a few metres across, further off the larger ones only
        const warp = vec2(q(19, "r"), q(23, "g", 0.5)).sub(0.5), nearC = near(520);
        const small = smoothstep(0.11, 0.02, border(Q.div(4.2).add(warp.mul(1.6)))).mul(nearC), wide = smoothstep(0.085, 0.015, border(Q.div(19).add(warp.mul(1.1)))).mul(near(2600).mul(0.8).add(0.2));
        // and the long straight joints, two families of them, broken off here and there
        const joint = (dx, dz, apart, o) => smoothstep(0.07, 0.015, fract(dot(P, vec2(dx, dz)).add(mid.mul(14)).div(apart).add(o)).sub(0.5).abs()).mul(smoothstep(0.42, 0.6, q(67, "g", o)));
        const joints = max(joint(0.83, 0.56, 27, 0.1), joint(-0.34, 0.94, 43, 0.6)).mul(near(1800).mul(0.85).add(0.15));
        const groove = max(max(small.mul(0.85), wide), joints);
        stone = stone.mul(groove.mul(0.62).oneMinus());
        // runnels down the slopes
        const runnel = smoothstep(0.56, 0.68, texture(noiseTex, vec2(P.x.add(P.y).div(5.3).add(mid.mul(2)), y.div(60))).g).mul(smoothstep(0.9, 0.6, up)).mul(near(700));
        stone = stone.mul(runnel.mul(0.35).oneMinus());
        // soil in the grooves and hollows: grass tufts, fern, a scatter over the flats
        const soil = smoothstep(0.4, 0.55, q(31, "r", 0.9).mul(0.6).add(q(9.7, "g", 0.6).mul(0.4))).mul(smoothstep(0.55, 0.85, up));
        const tuft = max(groove.mul(soil), smoothstep(0.6, 0.68, q(3.1, "g", 0.45).mul(0.45).add(q(17, "r", 0.35).mul(0.55))).mul(soil).mul(near(900).mul(0.7).add(0.3)));
        const green = mix(vec3(0.035, 0.07, 0.015), vec3(0.13, 0.15, 0.04), q(2.3, "r", 0.15));
        stone = mix(stone, green, tuft.clamp(0, 1));
        // moss on what faces north, away from the sun
        const north = smoothstep(0.02, 0.45, G.z.negate()).add(smoothstep(0.55, 0.75, q(53, "g", 0.77)).mul(0.6)).clamp(0, 1);
        stone = mix(stone, vec3(0.045, 0.062, 0.018).mul(fine.add(0.5)), north.mul(smoothstep(0.42, 0.62, q(11, "r", 0.27))).mul(0.75));
        // dolines: here and there a round hollow some metres across, green at its bottom, pale at its lip
        const cell = P.div(73), id = floor(cell), pick = hash(id), at = hash(id.add(19.3)).mul(0.5).add(0.25);
        const d = length(fract(cell).sub(at)).mul(73).add(mid.sub(0.5).mul(7)), r = pick.y.mul(11).add(5), there = smoothstep(0.62, 0.66, pick.x).mul(smoothstep(0.75, 0.9, up));
        const bowl = smoothstep(r, r.mul(0.35), d).mul(there), lip = smoothstep(2.6, 0.3, d.sub(r).abs()).mul(there);
        stone = mix(stone, mix(vec3(0.03, 0.028, 0.022), green.mul(0.75), smoothstep(0.35, 0.8, bowl).mul(smoothstep(0.3, 0.55, fine))), bowl.mul(0.85));
        // fresh breaks: the only white
        const broke = smoothstep(0.64, 0.72, q(37, "r", 0.05).mul(0.65).add(q(7.7, "g", 0.95).mul(0.35))).mul(smoothstep(0.82, 0.55, up)).add(lip.mul(smoothstep(0.45, 0.6, fine)).mul(0.6)).clamp(0, 1);
        stone = mix(stone, vec3(0.62, 0.59, 0.51), broke);
        // the great faces, which one reads from kilometres off: pale scars where a slab has lately come away, long dark tongues where water
        // runs, and beds that stand out one over another (without them the sea cliffs were one smooth grey)
        const face = smoothstep(0.7, 0.45, up), along = P.x.add(P.y.mul(0.73)), far = (k, ky, ch, o) => texture(noiseTex, vec2(along.div(k).add(o), y.div(ky)))[ch];
        const scar = smoothstep(0.55, 0.66, far(330, 190, "r", 0.11).mul(0.65).add(far(97, 70, "g", 0.63).mul(0.35))), tongue = smoothstep(0.53, 0.64, far(150, 1400, "g", 0.27).mul(0.6).add(far(47, 900, "r", 0.88).mul(0.4)));
        const ledge = texture(noiseTex, vec2(y.add(far(400, 900, "g", 0.5).mul(90)).div(260), along.div(3100))).g;
        stone = mix(stone, stone.mul(ledge.mul(1.5).add(0.25)), face.mul(0.8));
        stone = mix(stone, vec3(0.56, 0.52, 0.43), scar.mul(face).mul(0.85));
        stone = mix(stone, vec3(0.06, 0.063, 0.058), tongue.mul(face).mul(0.7));
        // the relief of it: blocks rounded at their edges, the grooves and the bowls sunk
        const tilt = vec2(q(2.6, "r", 0.33).sub(0.5), q(2.6, "g", 0.66).sub(0.5)).mul(groove.mul(1.6).add(0.55)).mul(near(380));
        const into = fract(cell).sub(at).normalize().mul(bowl).mul(smoothstep(0, r, d)).mul(0.9);
        put(stone, bare, float(0.92), solid ? null : bump(tilt.x.sub(into.x), tilt.y.sub(into.y)));
    }

    if (K.kind === "dune") {
        const Gn = V.isle.D.woods.green, green = Gn ? smoothstep(Gn[2] - 60, Gn[2] + Gn[3] + 60, P.x.mul(Gn[0]).add(P.y.mul(Gn[1])).add(n(900, "g").sub(0.5).mul(420))) : float(0);
        // The dunes read by their two sides: cream to windward, darker and rosier on the slip faces (the steep sides turned from the wind), so
        // that every crest is a line between two tones; rose towards the tops; and a soft dark in the troughs, by how far a point lies under
        // the ground round it (the relief map read at a coarse size: one look-up)
        const from = V.isle.D.wind.from * Math.PI / 180, to = vec2(-Math.sin(from), Math.cos(from)), leeward = G.x.mul(to.x).add(G.z.mul(to.y));
        const lee = max(smoothstep(0.2, 0.36, leeward), smoothstep(0.9, 0.84, up).mul(smoothstep(0.02, 0.2, leeward))), wind = smoothstep(0.02, 0.3, leeward.negate());
        const under = solid ? float(0) : U.relief.sample(reliefUv(U, W.xz)).level(3.4).r.sub(y), trough = smoothstep(1, 26, under).mul(U.has), crest = smoothstep(3, 22, under.negate()).mul(U.has);
        const high = smoothstep(14, 160, y.add(n(340, "g").sub(0.5).mul(60))), farAway = smoothstep(2500, 8000, dist);
        const pale = mix(C(K.sand), C(K.shade), n(640, "g").mul(0.6).add(n(57).mul(0.4)).sub(0.25).clamp(0, 1));
        let sand = mix(pale, C(K.rose), high.mul(0.55).add(n(1300).sub(0.5).mul(0.7)).add(high.mul(farAway).mul(0.6)).clamp(0, 1));
        sand = mix(sand, sand.mul(1.1).add(0.015), wind.mul(0.6).add(crest.mul(0.4)));
        sand = mix(sand, C(K.lee), lee.mul(mix(float(0.82), float(1), farAway)));
        sand = sand.mul(trough.mul(0.3).oneMinus()).mul(n(9.1, "g").mul(0.1).add(n(1.7).mul(0.1)).add(0.9));
        // (dark and wet where the sea runs up: a strip by height, its edge ragged)
        const low = y.add(n(13, "g").sub(0.5).mul(0.3));
        sand = sand.mul(mix(float(1), vec3(0.66, 0.64, 0.6), smoothstep(0.6, 0.3, low).mul(smoothstep(-0.4, -0.05, low))));
        // The wind's ripples, in three sizes, bent along the dunes' flanks; each goes out before it is finer than the screen can hold. None
        // on the slip faces, where the sand slides: there, thin streaks running down
        const d = vec2(Math.sin(from), -Math.cos(from)), run = dot(P, d).add(y.mul(0.8)), wob = n(61, "g").mul(9).add(n(17).mul(3));
        const wave = (long, w, much) => { const ph = run.div(long).add(w), c = sin(ph); return vec2(c, cos(ph)).mul(much).mul(smoothstep(2.2, 0.7, fwidth(ph))); };
        const still = silt.oneMinus().mul(lee.oneMinus()), w1 = wave(4.6, wob, float(0.04)).mul(near(700)).mul(smoothstep(0.45, 0.68, n(340, "r", 0.21))), w2 = wave(1.15, wob.mul(0.8).add(n(19, "g").mul(3)), n(130, "g", 0.6).mul(0.08).add(0.025)).mul(still).mul(smoothstep(0.42, 0.66, n(210, "r", 0.47).mul(0.7).add(n(67, "g").mul(0.3)))).mul(near(420)), w3 = wave(0.3, wob.mul(1.6).add(n(5.3).mul(2)), float(0.13)).mul(still);
        const r = w1.x.add(w2.x).add(w3.x), slope = w1.y.mul(0.5).add(w2.y.mul(0.6)).add(w3.y.mul(0.8));
        const streak = lee.mul(near(700)).mul(n(3.6, "r", 0.3).mul(0.3).add(texture(noiseTex, vec2(dot(P, vec2(d.y.negate(), d.x)).div(9), y.div(47))).g.sub(0.5)));
        sand = sand.mul(r.mul(-1.25).add(1)).mul(streak.mul(0.22).add(1));
        // the flats between the dunes: dark gravel here, a crust of white salt there; and the tracks of those who cross them
        const flat = smoothstep(0.955, 0.99, up).mul(smoothstep(22, 13, y)).mul(smoothstep(2.2, 4, y)).mul(silt.oneMinus());
        const gravel = flat.mul(smoothstep(0.54, 0.62, n(230, "g", 0.37).mul(0.65).add(n(53).mul(0.35))));
        const grit = n(1.3, "g").mul(0.6).add(n(0.37).mul(0.4));
        sand = mix(sand, mix(C("#4f3d33"), C("#8d735a"), grit), gravel.mul(smoothstep(0.3, 0.55, grit.add(n(11).mul(0.4))).mul(0.55).add(0.08)));
        const salty = flat.mul(smoothstep(0.67, 0.72, n(190, "r", 0.81).mul(0.7).add(n(27, "g").mul(0.3))));
        sand = mix(sand, mix(C("#e9e6de"), C("#cfc6b2"), n(4.3).mul(1.4).sub(0.2)), salty);
        if (!solid) {
            let tracks = float(0);
            for (const [x0, z0, x1, z1] of K.tracks || []) {
                const a = vec2(x0, z0), along = vec2(x1 - x0, z1 - z0), L = Math.hypot(x1 - x0, z1 - z0), e = along.div(L), rel = P.sub(a), t = dot(rel, e);
                const side = dot(rel, vec2(e.y.negate(), e.x)).add(n(83, "g", 0.1).sub(0.5).mul(34)), step = t.div(2.1), foot = floor(step).mod(2).mul(1.4).sub(0.7);
                const dot1 = smoothstep(0.62, 0.3, length(vec2(side.sub(foot), fract(step).sub(0.5).mul(1.9))));
                const line = smoothstep(1.3, 0.6, abs(side)).mul(0.3), seen = mix(dot1, line, smoothstep(90, 260, dist));
                tracks = max(tracks, seen.mul(step0(t, L)));
            }
            sand = sand.mul(tracks.mul(near(900)).mul(0.4).oneMinus());
        }
        const wet = max(smoothstep(0.8, 0.98, silt), smoothstep(1.1, 0.3, y));
        // (in the low sun a dune's shadow is deep and rose-brown, not grey: the colour under it is warmed by the sand all round)
        const warm = mix(vec3(1.3, 0.92, 0.82), vec3(1), l.r);
        put(sand.mul(mix(float(1), float(0.66), wet)).mul(warm), dry.mul(green.oneMinus()), mix(float(0.92), float(0.55), wet), solid ? null : bump(slope.mul(d.x), slope.mul(d.y)));
        // (what the sand all round throws back into a face the sun does not reach: without it a dune against the light is grey)
        if (!solid) m.emissiveNode = sand.mul(max(dot(G, U.sun), 0).mul(l.r).oneMinus()).mul(0.09).mul(dry).mul(green.oneMinus()).mul(U.night.oneMinus());
        // the green round the water, in tufts and tongues; and the oases' own
        if (!solid) {
            let oasis = float(0); for (const [ox, oz, or] of V.isle.D.woods.oases || []) oasis = max(oasis, smoothstep(or * 1.25, or * 0.55, length(P.sub(vec2(ox, oz))).add(n(53).sub(0.5).mul(120))));
            const tuft = n(27, "g").mul(0.55).add(n(6.1).mul(0.45)), rim = max(smoothstep(0.2, 0.75, silt.add(tuft.sub(0.5).mul(1.5)).add(n(83).sub(0.5).mul(1.1))).mul(smoothstep(0.97, 0.85, silt)), oasis.mul(smoothstep(0.3, 0.55, tuft.add(oasis.mul(0.3)))));
            put(mix(C("#4c6630"), C("#8a8d52"), n(3.3, "g").mul(0.6).add(n(19).mul(0.4))).mul(n(1.1).mul(0.4).add(0.8)), rim.mul(dry).mul(smoothstep(0.75, 0.9, up)), float(0.9));
        }
        if (solid) {
            // (the land map's own shade and bumps are the ground's: they blacken what stands on it)
            m.aoNode = null; m.normalNode = bump(n(1.3).sub(0.5).mul(0.5), n(0.9, "g").sub(0.5).mul(0.5));
            const wood = mix(C("#8d7a66"), C("#5f5043"), n(3.1).mul(0.7).add(n(0.9, "g").mul(0.4))), stone = mix(C("#d8b48c"), C("#a9785a"), n(3.1).mul(0.6).add(texture(noiseTex, vec2(P.x.add(P.y).div(9), y.div(2.1))).g.mul(0.6)).sub(0.1));
            m.colorNode = vec4(mix(stone, wood, smoothstep(190, 150, length(P.sub(vec2(K.ship[0], K.ship[1]))))).mul(shade.max(0.45)), 1);
            // (the sand all round throws light up into what stands on it: without it the ship was a black cut-out against the dunes)
            m.emissiveNode = m.colorNode.rgb.mul(vec3(0.34, 0.26, 0.17)).mul(U.night.oneMinus());
        }
    }

    if (K.kind === "salt") {
        recolour(K.grass, K.rock);
        const r = length(P), plain = smoothstep(5.6, 4.35, y).mul(smoothstep(1.2, 2.2, y)).mul(smoothstep(K.r + 130, K.r - 60, r)), DR = K.dry;
        // the wet part (render/saltmirror.js lays its mirror on it), and none where the strip lies
        const film = solid ? float(0) : filmNode(P, VIEW[V.isle.key].mirror).toVar();
        const near1 = near(1100), edge = fine ? Fn(([p, f, d]) => { const e = float(1).toVar(); If(f.lessThan(0.8).and(d.lessThan(1100)), () => { e.assign(border(p)); }); return e; })(P.div(7.5).add(n(23, "g").mul(0.9)), film, dist).mul(near1).add(near1.oneMinus()) : float(1), ridge = smoothstep(0.075, 0.015, edge).mul(near1), wide = n(31).mul(0.5).add(n(7.3, "g").mul(0.5));
        const salt = mix(C(K.salt), C(K.crust), smoothstep(0.5, 0.75, n(190, "g").mul(0.6).add(wide.mul(0.4))).mul(0.55)).mul(wide.mul(0.12).add(0.9)).mul(mix(float(1), float(1.16), ridge)).mul(mix(float(1), float(0.93), smoothstep(0.2, 0.6, edge).mul(n(13, "g")).mul(near1)));
        // (solid rock on the flat is the salt towers: crusted white, darker in the hollows and at the foot)
        if (solid) { const tufa = mix(C("#efe9dc"), C("#b9a98d"), n(5.3).mul(0.5).add(texture(noiseTex, vec2(P.x.add(P.y).div(23), y.div(2.7))).g).sub(0.35).clamp(0, 1)); m.aoNode = null; m.colorNode = vec4(mix(m.colorNode.rgb, tufa.mul(shade.max(0.55)).mul(mix(float(0.7), float(1), smoothstep(4, 12, y))), smoothstep(K.r + 100, K.r - 60, r)), 1); m.normalNode = bump(n(2.1).sub(0.5).mul(1.2), n(1.7, "g").sub(0.5).mul(1.2)); }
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
        let cracked = vec3(0);
        if (!solid) {
            const rag = n(170, "g", 0.3).sub(0.5).mul(0.55).add(n(41, "r", 0.7).sub(0.5).mul(0.3)), land0 = dry.mul(smoothstep(2.5, 4, y));
            const nearC = near(1500), crack = fine ? border(P.div(11).add(vec2(n(37, "g"), n(29, "r", 0.4)).mul(1.8))) : float(1);
            // young lava: black ropy tongues split by cracks, green coming up in them
            for (const [fx, fz, r, young] of K.fields || []) {
                const inside = smoothstep(1.12, 0.82, length(P.sub(vec2(fx, fz))).div(r).add(rag)).mul(land0);
                const folds = sin(dot(P, vec2(0.16, -0.05)).add(n(73, "g", 0.2).mul(19))).mul(0.5).add(0.5);
                const black = mix(vec3(0.004, 0.004, 0.006), vec3(0.032, 0.028, 0.032), crust.mul(0.45).add(folds.mul(0.55)).clamp(0, 1));
                const line = smoothstep(0.11, 0.02, crack).mul(nearC), grows = smoothstep(young ? 0.5 : 0.4, young ? 0.62 : 0.52, n(96, "r", 0.19).mul(0.65).add(n(23, "g").mul(0.35)));
                const green = mix(vec3(0.1, 0.24, 0.02), vec3(0.34, 0.5, 0.06), n(5.3, "g"));
                put(black, inside, mix(float(0.72), float(0.92), folds), small);
                // (where it stopped, a broken rim of rust-brown clinker)
                put(vec3(0.085, 0.038, 0.022).mul(crust.add(0.5)), inside.mul(smoothstep(0.98, 0.6, inside)), float(0.95));
                put(green, inside.mul(max(line, smoothstep(0.62, 0.74, n(17, "g", 0.6).mul(0.6).add(n(4.1).mul(0.4))).mul(0.8)).mul(grows)), float(0.9));
                if (young) cracked = cracked.add(vec3(1, 0.2, 0.015).mul(inside.mul(line).mul(smoothstep(0.55, 0.38, n(96, "r", 0.19).mul(0.65).add(n(23, "g").mul(0.35))))));
            }
            // fumarole grounds: bare earth gone white and yellow with what comes up, rust round it, and pots of grey mud
            for (const [fx, fz, r] of K.fumaroles || []) {
                const d = length(P.sub(vec2(fx, fz))).div(r).add(rag), inside = smoothstep(1.1, 0.75, d).mul(land0);
                const warp = vec2(n(190, "g", 0.4), n(230, "r", 0.6)).mul(90), w = (k, ch, o) => texture(noiseTex, P.add(warp).div(k).add(o))[ch];
                const a = w(137, "g", 0.8).mul(0.6).add(w(29, "r", 0).mul(0.4)), b = w(79, "r", 0.35).mul(0.65).add(w(17, "g", 0).mul(0.35));
                let earth = mix(vec3(0.13, 0.065, 0.04), vec3(0.24, 0.21, 0.16), smoothstep(0.38, 0.58, a));
                earth = mix(earth, vec3(0.5, 0.47, 0.37), smoothstep(0.55, 0.66, a).mul(smoothstep(1, 0.5, d)));
                earth = mix(earth, vec3(0.42, 0.33, 0.012), smoothstep(0.52, 0.62, b).mul(smoothstep(0.95, 0.45, d)));
                put(earth.mul(crust.mul(0.4).add(0.8)), inside, float(0.92), small);
                const cell = P.div(27), at = hash(floor(cell)), dp = length(fract(cell).sub(at.mul(0.5).add(0.25))).mul(27), pr = at.y.mul(6).add(2.5), there = step(0.55, at.x).mul(smoothstep(0.85, 0.5, d)).mul(land0);
                put(vec3(0.5, 0.46, 0.34), smoothstep(pr.add(2.2), pr.add(0.6), dp).mul(there), float(0.85));
                put(mix(vec3(0.07, 0.065, 0.06), vec3(0.16, 0.15, 0.135), smoothstep(0.3, 0.9, sin(dp.mul(2.4).sub(U.time ? U.time.mul(1.6) : 0)).mul(0.5).add(0.5))), smoothstep(pr, pr.sub(0.7), dp).mul(there), float(0.12));
            }
            // the delta: black sand, the old channels dark and wet, braided across it
            if (K.delta) {
                const [dx, dz, r] = K.delta, inside = smoothstep(1.05, 0.7, length(P.sub(vec2(dx, dz))).div(r).add(rag.mul(0.5))).mul(smoothstep(7, 4, y)).mul(smoothstep(-0.6, 0.2, y));
                // (the channels fan out from the toe of the old tongue, `apex`: each wanders only with how far out it is, so
                // that none closes on itself; widths in metres. Above the sea only: nothing of them is drawn under it)
                const from = P.sub(vec2(K.apex[0], K.apex[1])), far = length(from), out = from.y.abs().add(140), side = from.x.div(out).add(sin(far.div(47)).mul(0.022)).add(sin(far.div(19).add(from.x.div(150))).mul(0.008));
                const off = (many, shift) => fract(side.mul(many).add(shift)).sub(0.5).abs().div(many).mul(out).add(n(7.3, "g").sub(0.5).mul(2.5)), a0 = off(2.6, 0), a1 = off(5.3, 0.31), second = smoothstep(0.42, 0.6, n(130, "r", 0.6));
                const ashore = smoothstep(80, 220, far).mul(smoothstep(0.3, 0.8, y)).mul(inside);
                const damp = max(smoothstep(12, 6, a0), smoothstep(6.5, 2.5, a1).mul(second)).mul(ashore), water = max(smoothstep(7, 4.5, a0), smoothstep(3, 1.5, a1).mul(second)).mul(ashore), deep = max(smoothstep(5, 0.5, a0), smoothstep(2, 0, a1).mul(second));
                const sand = mix(vec3(0.028, 0.026, 0.026), vec3(0.085, 0.077, 0.07), n(19, "r", 0.5).mul(0.6).add(n(3.3, "g").mul(0.4)));
                put(sand, inside, float(0.88));
                // wet black sand fading into the dry, then water so shallow that the sand shows grey-brown through it, with the sky in it
                put(sand.mul(0.3), damp.mul(0.85), float(0.34));
                put(mix(vec3(0.05, 0.04, 0.03), vec3(0.022, 0.022, 0.021), deep).add(n(2.1, "r").sub(0.5).mul(0.012)), water, float(0.14));
            }
            // flat shelves of black rock at the sea, wet towards their middles
            for (const [bx, bz] of K.shelves || []) {
                const d = length(P.sub(vec2(bx, bz))), inside = smoothstep(46, 30, d.add(rag.mul(30))).mul(smoothstep(-0.3, 0.3, y)).mul(smoothstep(7, 4, y));
                put(mix(vec3(0.014, 0.014, 0.016), vec3(0.06, 0.058, 0.056), crust), inside, mix(float(0.1), float(0.6), smoothstep(8, 30, d)), small);
            }
        }
        // the rock beside running lava stands in its light: faint by day, plain at dusk (aMix.y by lava: world/epicgen.js wetness)
        if (!solid) {
            const lit = silt.mul(smoothstep(0.08, 0.6, hot)), evening = smoothstep(0.42, 0.04, U.sun.y);
            m.emissiveNode = vec3(1, 0.17, 0.018).mul(lit.mul(lit)).mul(crust.mul(0.7).add(0.45)).mul(mix(float(0.006), float(0.038), max(evening, U.night))).add(cracked.mul(max(evening, U.night)).mul(0.09));
        }
    }

    if (K.kind === "ice") {
        recolour("#5c5540", "#4a4a4e");
        const grit = n(5.7, "g").mul(0.5).add(n(1.6).mul(0.5)), drift = n(210, "g").sub(0.5).mul(340).add(n(53).sub(0.5).mul(150));
        // gravel by the water
        if (!solid) put(mix(vec3(0.1, 0.098, 0.096), vec3(0.24, 0.235, 0.23), grit), dry.mul(smoothstep(9, 4, y.add(n(41).mul(4)))).mul(smoothstep(0.6, 0.85, up)), float(0.9));
        // the walls are no one weave: great ribs down them, wet bands dark across them, fans of scree at their feet, and snow caught in
        // their gullies well below the line where it lies everywhere
        if (!solid) {
            const along = P.x.add(P.y.mul(0.71)), across = (k, ky, ch, o) => texture(noiseTex, vec2(along.div(k).add(o), y.div(ky)))[ch];
            const wob = n(230, "g", 0.3).sub(0.5), rock = dry.mul(smoothstep(0.7, 0.52, up)).mul(smoothstep(7, 14, y));
            const rib = across(260, 1500, "r", 0.2).mul(0.65).add(across(83, 900, "g", 0.55).mul(0.35)), crest = smoothstep(0.5, 0.66, rib), cleft = smoothstep(0.46, 0.32, rib);
            const stratum = texture(noiseTex, vec2(y.add(wob.mul(70)).div(330), along.div(2600))).g, wet = smoothstep(0.54, 0.64, stratum).mul(smoothstep(0.42, 0.62, across(140, 700, "r", 0.8).add(n(61, "g").sub(0.5))));
            const was = m.colorNode.rgb, tone = crest.mul(0.3).add(cleft.mul(-0.34)).add(1).mul(wet.mul(0.55).oneMinus()).mul(smoothstep(0.35, 0.65, stratum).mul(0.3).add(0.85));
            m.colorNode = vec4(mix(was, was.mul(tone).mul(mix(vec3(1), vec3(1.2, 1.05, 0.88), smoothstep(0.55, 0.68, n(470, "r", 0.45)))), rock), 1);
            m.roughnessNode = mix(m.roughnessNode, float(0.45), wet.mul(rock).mul(0.7));
            const side = across(83, 900, "g", 0.56).sub(across(83, 900, "g", 0.54)).mul(9).add(across(260, 1500, "r", 0.21).sub(across(260, 1500, "r", 0.19)).mul(14)).mul(rock).mul(near(3000).mul(0.7).add(0.3));
            m.normalNode = normalize(m.normalNode.add(cameraViewMatrix.mul(vec4(side.mul(0.7), 0, side.mul(-0.7), 0)).xyz));
            // scree: pale loose stone in fans, spreading downwards from where the gullies come out
            const fan = smoothstep(0.52, 0.66, texture(noiseTex, vec2(along.div(190).add(y.sub(150).mul(along.div(190).fract().sub(0.5)).div(700)), 0.37)).r).mul(smoothstep(0.55, 0.68, up)).mul(smoothstep(0.93, 0.83, up)).mul(smoothstep(240, 90, y.add(wob.mul(140))));
            put(mix(vec3(0.13, 0.125, 0.115), vec3(0.3, 0.29, 0.27), n(3.3, "g").mul(0.6).add(n(1.3).mul(0.4))), fan.mul(dry), float(0.95));
            // (only in the walls' own clefts, high enough, and broken into tongues)
            const gully = smoothstep(0.38, 0.27, rib.add(n(19, "g").sub(0.5).mul(0.2))).mul(smoothstep(140, 320, y.add(wob.mul(220)))).mul(smoothstep(0.3, 0.45, up)).mul(smoothstep(0.66, 0.5, up)).mul(smoothstep(0.4, 0.62, n(67, "r", 0.19).mul(0.6).add(across(31, 110, "g", 0.44).mul(0.4))));
            put(vec3(0.82, 0.86, 0.92), gully.mul(dry), float(0.7));
        }
        // snow where it can lie, in the gullies lower down
        const lies = smoothstep(0.5, 0.74, up.add(n(29, "g").sub(0.5).mul(0.26))), snow = smoothstep(K.from, K.to, y.add(drift)).mul(lies), blown = n(17, "g").mul(0.06).add(0.86);
        put(vec3(0.86, 0.9, 0.95).mul(blown), snow.mul(dry), float(0.7), solid ? null : bump(n(13).sub(0.5).mul(0.3).mul(near(500)), n(11, "g").sub(0.5).mul(0.3).mul(near(500))));
        // the glacier: white and worn on top, blue where it is steep or split
        const ice = solid ? float(1) : smoothstep(0.35, 0.65, land.a), deep = smoothstep(0.93, 0.55, up.add(n(23, "g").sub(0.5).mul(0.12))), band = sin(y.div(2.3).add(n(47).mul(9))).mul(0.5).add(0.5);
        const old = mix(vec3(0.74, 0.82, 0.88), vec3(0.5, 0.56, 0.6), smoothstep(0.5, 0.72, n(130, "g").mul(0.6).add(n(9.7).mul(0.4)))), blue = mix(vec3(0.1, 0.36, 0.56), vec3(0.42, 0.68, 0.82), band.mul(0.6).add(grit.mul(0.4)));
        put(mix(old, blue, deep), ice.mul(dry), mix(float(0.6), float(0.3), deep), solid ? null : bump(grit.sub(0.5).mul(0.7).mul(near(400)), n(3.1).sub(0.5).mul(0.7).mul(near(400))));
        m.emissiveNode = blue.mul(sh).mul(ice.mul(deep).mul(dry)).mul(0.1).mul(U.night ? U.night.oneMinus() : 1);
    }
    return m;
}
