import * as THREE from "three";
import { Fn, attribute, batchIndirectIndex, clamp, float, floor, fract, int, ivec2, length, max, min, mix, modelWorldMatrix, positionGeometry, positionLocal, positionWorld, pow, sin, smoothstep, textureLoad, textureSize, varyingProperty, vec3, vec4 } from "three/tsl";
import { uniform } from "./uniforms.js";
import { uEye } from "./fade.js";
import { lightU } from "./sky.js";
import { LEAF_WIDE } from "../data/surfaces.js";
import { SWAY } from "../data/groundcover.js";

// ---------- a crown with fewer leaves the further off it is ----------
// A tree's leaves are some hundreds of cards. Drawn all of them, a tree 300 m off is a thousand triangles smaller than a pixel;
// and a second, simpler model for there is another tree: its crown changes shape before your eyes. Here it is one model all the way.
// Its cards have an order in which they go; with distance they shrink away one at a time, and those left grow a little, so that
// the crown covers as much of the sky as before. Nothing changes at any one place, and a tree far off costs a tenth.
//   aCard (a leaf geometry's fourth set): xyz, the point a card grows and shrinks about: its middle, moved towards the crown's outside, so
//   that the outline stays; w, 64 x the smallest share of its cards this crown keeps + 65 x how much the others widen (LEAF_WIDE, in
//   steps) + the card's number in the order (0 to 1)
// The cards lie in the index in that order, so a crown with a tenth of its leaves is the first tenth of its triangles: render/culled.js
// draws no more of them than show (cuts). docs/SPEED_AND_QUALITY.md
export const LEAF = {
    on: !(typeof location !== "undefined" && /[?&]leaves=old\b/.test(location.search)),
    // All the cards within this many m, or the tier's lod0 where that is more (a small lod0, Low's and Medium's: at most twice that).
    // (52 m at first: a card is 20 pixels wide there, and as you flew low past a wood its crowns lost clumps and got them back. They go only
    // where one is a few pixels)
    near: 150,
    fall: 2.5,     // from there the share kept goes down with distance to this power: quickly, for the cards are small by then
    soft: 0.5,     // a card shrinks away over this part of the share left: slowly, over half as far again
    least: 100,    // a crown keeps at least this many cards (with 60 of them chance said which way they faced: a dry shrub went dark at sunset)
    shade: 0.34,   // the most of its cards that cast its shadow
    back: 1.5,     // m
    eye: new THREE.Vector3(1e9, 0, 0), ver: 0, at: 0,
    wind: null,     // the plants' one wind (world/envkit.js WIND, given from there)
};
const uAt = uniform(50);
// (the area of a card goes up with the share kept to a power, down: less than 1, for the cards of a crown hide each other)
export const wideStep = w => Math.max(0, Math.min(31, Math.round((w - 0.3) / 0.03)));

// ---------- a tree in the wind ----------
// Trunk, limbs and leaves of a tree move by one field over space and time, so that nothing comes apart. The trunk leans a
// little, more the higher; the crown, what is high up and out from the trunk, is pushed by gusts that run through the wood one
// tree after another; a palm's fronds nod, quicker than its trunk and each a little out of step with the next, more towards
// their tips (aSway: frondSway below). What casts the shadow stands still, and a moved leaf takes its shade from where it
// stands at rest. The numbers are m at 8 kt of wind, where the strength is 1: next to nothing below 2 kt, twice that at
// 20 kt, and no more than CAP. (The speeds of the swinging are fixed: a speed that went with the gusty wind would jerk it.)
const GUST = 10, CAP = 2.2, TRUNK = 0.03, CROWN = 0.07, BOB = 0.025, FROND = 0.25, FLUTTER = 0.025;
const moved = (p, foot, far, frond) => {
    const w = LEAF.wind, t = w.time, wl = length(w.dir), dir = w.dir.div(max(wl, 0.001)), h = max(p.y.sub(foot.y), 0);
    const s = min(float(0.03).add(clamp(wl.sub(1).div(3.12), 0, 1).mul(0.97)).add(clamp(wl.sub(4.12).div(6.18), 0, 1.2)), CAP);
    const ph = foot.x.mul(0.37).add(foot.z.mul(0.29)), along = foot.x.mul(dir.x).add(foot.z.mul(dir.y));
    const gust = sin(along.div(GUST).sub(t.mul(2.1))).mul(sin(t.mul(0.53).add(along.div(37)).add(ph)).mul(0.2).add(0.8));
    const trunk = min(h.div(12).pow(2), 1.5).mul(gust.mul(TRUNK).add(sin(t.mul(1.25).add(ph)).mul(0.01)).add(TRUNK));
    const high = smoothstep(4, 9, h).mul(smoothstep(0.5, 2.5, length(p.xz.sub(foot.xz))));
    const push = gust.mul(CROWN).add(sin(t.mul(2.2).add(ph).add(p.x.add(p.z).mul(0.45))).mul(BOB)).mul(high);
    const lean = trunk.add(push);
    let off = vec3(dir.x.mul(lean), push.mul(0.35).sub(trunk.mul(0.15)), dir.y.mul(lean));
    if (far) off = off.add(vec3(1, 0.6, 1).mul(sin(t.mul(6.3).add(p.x.mul(2.1)).add(p.y.mul(1.7)).add(p.z.mul(2.4)))).mul(FLUTTER).mul(min(far, 1)));
    if (frond) off = off.add(vec3(dir.x.mul(0.35), 1, dir.y.mul(0.35)).mul(sin(t.mul(3.6).add(ph.mul(1.7)).add(frond.y.mul(6 * Math.PI)))).mul(FROND).mul(pow(frond.x, 1.5)));
    return off.mul(s);
};
// A palm's fronds' geometry is given aSway: x how far towards a frond's tip a point is (0 at the crown's middle, 1 at the
// furthest), y its way round the crown (a share of a turn), by which one frond's time differs from the next one's
export function frondSway(g) {
    const P = g.attributes.position, n = P.count, c = [0, 0, 0], d = new Float32Array(n), A = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) { c[0] += P.getX(i) / n; c[1] += P.getY(i) / n; c[2] += P.getZ(i) / n; }
    let far = 1e-3;
    for (let i = 0; i < n; i++) far = Math.max(far, d[i] = Math.hypot(P.getX(i) - c[0], P.getY(i) - c[1], P.getZ(i) - c[2]));
    for (let i = 0; i < n; i++) { A[i * 2] = Math.max(0, d[i] / far - 0.1) / 0.9; A[i * 2 + 1] = Math.atan2(P.getZ(i) - c[2], P.getX(i) - c[0]) / (2 * Math.PI); }
    g.setAttribute("aSway", new THREE.BufferAttribute(A, 2));
    return g;
}
const frondOf = geometry => geometry && geometry.attributes.aSway ? attribute("aSway", "vec2") : null;
// where the plant of a batch stands, and its frame (three.js's BatchNode reads it the same way)
const frameOf = o => {
    const t = textureLoad(o._matricesTexture).onObjectUpdate(({ object }) => object._matricesTexture), W = int(textureSize(t, 0).x).toVar(), j = int(batchIndirectIndex).mul(4).toVar(), x = j.mod(W).toVar(), y = j.div(W).toVar();
    const row = k => textureLoad(o._matricesTexture, ivec2(x.add(k), y)).onObjectUpdate(({ object }) => object._matricesTexture).toVar();
    return [row(0), row(1), row(2), row(3)];
};
// how far a point has swayed from where it stands: for what paints by the place in the world (render/bark.js), which would
// else slide over the wood (nothing where nothing sways)
export const swayed = varyingProperty("vec3", "vSwayed");
// (the wood and whatever of a tree is not thinned leaf by leaf: positionLocal of a batch is placed already)
const bowed = Fn((_, builder) => {
    const o = builder.object;
    if (!o || !o.isBatchedMesh) return positionLocal;
    const off = moved(positionLocal, frameOf(o)[3].xyz, null, frondOf(builder.geometry)).toVar();
    swayed.assign(off);
    return positionLocal.add(off);
})();
// where a moved point stands at rest: its shadows are looked up there, or those that stand still would crawl over it
const atRest = positionWorld.sub(swayed);
export function sways(m) {
    if (!LEAF.wind || m.positionNode) return;
    m.positionNode = bowed; m.castShadowPositionNode = positionLocal; m.receivedShadowPositionNode = atRest; m.userData.sways = true;
}

// the kept share of the cards at d metres of the eye, and what each is widened by there
const shareAt = (d, least) => clamp(pow(uAt.div(max(d, 1)), LEAF.fall), least, 1);
const placed = shade => Fn((_, builder) => {
    const o = builder.object;
    const M = o && o.isBatchedMesh ? frameOf(o) : null;
    // (leaves with no order to thin in, of a material that does thin elsewhere: they sway with their wood all the same)
    if (!builder.geometry || !builder.geometry.attributes.aCard) {
        if (!M || shade || !LEAF.wind) return positionLocal;
        const off = moved(positionLocal, M[3].xyz, null, frondOf(builder.geometry)).toVar();
        swayed.assign(off);
        return positionLocal.add(off);
    }
    const at = M ? M[3].xyz : modelWorldMatrix.mul(vec4(0, 0, 0, 1)).xyz, c = attribute("aCard", "vec4"), code = int(floor(c.w)).toVar(), least = float(code.mod(65)).div(64), wide = float(code.div(65)).mul(0.03).add(0.3), rank = fract(c.w);
    let s = shareAt(length(uEye.sub(at)), least).toVar();
    if (shade) s = min(s, max(float(LEAF.shade), least)).toVar();
    const k = clamp(s.mul(1 + LEAF.soft).sub(rank).div(s.mul(LEAF.soft)), 0, 1).mul(pow(s, wide.mul(-0.5))), p = mix(c.xyz, positionGeometry, k);
    if (!M) return p;
    const up = M[0].xyz.mul(p.x).add(M[1].xyz.mul(p.y)).add(M[2].xyz.mul(p.z)).toVar(), sun = lightU.uSunDir;
    // (what casts the shadow stands a little further along the sun's rays: its shadow on the ground is where it was, but the crown's own
    // outer leaves are out of it, as they were. Never so far as to go under the ground)
    const world = up.add(M[3].xyz);
    if (shade) return world.sub(sun.mul(min(float(LEAF.back), max(up.y, 0).mul(0.5).div(max(sun.y, 0.05)))));
    if (!LEAF.wind) return world;
    const off = moved(world, M[3].xyz, length(positionGeometry.sub(c.xyz)).mul(k), frondOf(builder.geometry)).toVar();
    swayed.assign(off);
    return world.add(off);
})();
export function thins(m) {
    if (!LEAF.on || m.userData.thin) return;
    m.positionNode = placed(false); m.castShadowPositionNode = placed(true); m.receivedShadowPositionNode = atRest; m.userData.thin = true;
}

// ---------- the cards of a crown, put in order ----------
const spread = v => { v = (v | v << 16) & 0x30000ff; v = (v | v << 8) & 0x300f00f; v = (v | v << 4) & 0x30c30c3; return (v | v << 2) & 0x9249249; };
export function cards(g, name = "") {
    const n = g.attributes.position.count, P = g.attributes.position.array, ix = g.index.array, up = new Int32Array(n).map((_, i) => i);
    const top = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
    for (let i = 0; i < ix.length; i += 3) { const a = top(ix[i]); up[top(ix[i + 1])] = a; up[top(ix[i + 2])] = a; }
    const by = new Map();
    for (let i = 0; i < ix.length; i += 3) { const k = top(ix[i]); let c = by.get(k); if (!c) by.set(k, c = { tri: [], v: [], lo: [1e9, 1e9, 1e9], hi: [-1e9, -1e9, -1e9] }); c.tri.push(ix[i], ix[i + 1], ix[i + 2]); }
    for (let i = 0; i < n; i++) { const c = by.get(top(i)); if (!c) continue; c.v.push(i); for (let a = 0; a < 3; a++) { const q = P[i * 3 + a]; c.lo[a] = Math.min(c.lo[a], q); c.hi[a] = Math.max(c.hi[a], q); } }
    const L = [...by.values()], lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9], mid = [0, 0, 0];
    for (const c of L) { c.m = c.lo.map((v, a) => (v + c.hi[a]) / 2); c.r = Math.hypot(...c.lo.map((v, a) => c.hi[a] - v)) / 2; for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], c.m[a]); hi[a] = Math.max(hi[a], c.m[a]); mid[a] += c.m[a] / L.length; } }
    // Every first part of the order is spread evenly over the crown: the cards in a row along a curve that fills it, and that row
    // gone through by halves
    for (const c of L) { const q = c.m.map((v, a) => Math.min(1023, Math.floor(1024 * (v - lo[a]) / Math.max(1e-6, hi[a] - lo[a])))); c.key = spread(q[0]) + spread(q[1]) * 2 + spread(q[2]) * 4; }
    L.sort((a, b) => a.key - b.key || a.tri[0] - b.tri[0]);
    const bits = Math.max(1, Math.ceil(Math.log2(L.length)));
    L.forEach((c, i) => { let r = 0; for (let b = 0; b < bits; b++) r = r * 2 + (i >> b & 1); c.key = r; });
    L.sort((a, b) => a.key - b.key);
    const A = new Float32Array(n * 4), out = [], least = Math.ceil(64 * Math.min(1, LEAF.least / L.length)), code = least + 65 * wideStep(LEAF_WIDE[name] ?? LEAF_WIDE.other), ends = [];
    L.forEach((c, i) => {
        const o = c.m.map((v, a) => v - mid[a]), l = Math.max(1e-6, Math.hypot(...o)), at = c.m.map((v, a) => v + o[a] / l * c.r * 0.45), w = code + (i + 0.5) / L.length;
        for (const v of c.v) { A[v * 4] = at[0]; A[v * 4 + 1] = at[1]; A[v * 4 + 2] = at[2]; A[v * 4 + 3] = w; }
        out.push(...c.tri); ends.push(out.length);
    });
    g.setAttribute("aCard", new THREE.BufferAttribute(A, 4)); g.setIndex(out);
    g.userData.cards = { ends, least: least / 64 };
    return g;
}

// ---------- how much of a crown's index each distance draws ----------
const PARTS = [1, 0.6, LEAF.shade, 0.2, 0.12];
export const LEVELS = PARTS.length;
const far2 = new Float64Array(LEVELS);   // from what distance (squared) a crown needs no more than each part
// the counts of a geometry's index at each level
export function cuts(g) { const c = g.userData.cards; if (!c) return null; return PARTS.map(p => { const q = Math.max(p, c.least); return c.ends[Math.min(c.ends.length, Math.ceil(Math.min(1, q * (1 + LEAF.soft)) * c.ends.length)) - 1]; }); }
export const SHADE_LEVEL = PARTS.indexOf(LEAF.shade);
export const levelAt = d2 => { let l = LEVELS - 1; while (l > 0 && d2 < far2[l]) l--; return l; };
// Once a frame, before the plants' own work: where the eye is and the tier's lod0. The lists of what is drawn go by where it was up
// to MOVE metres ago
const MOVE = 16;
export function leafFrame(cam, lod0) {
    const at = Math.max(lod0, Math.min(LEAF.near, lod0 * 2));
    if (LEAF.at !== at) { LEAF.at = uAt.value = at; PARTS.forEach((p, l) => { far2[l] = l ? (at * p ** (-1 / LEAF.fall) + MOVE + 1) ** 2 : 0; }); LEAF.eye.set(1e9, 0, 0); }
    if (LEAF.eye.distanceToSquared(cam) > MOVE * MOVE) { LEAF.eye.copy(cam); LEAF.ver++; }
}
