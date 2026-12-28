// ---------- the wear on everything built: aircraft, houses, hangars, boats ----------
// docs/ARCHITECTURE.md ("Wear"). High and Ultra (where the tier has the relief). Laid over a model's own pictures, by what causes it:
// stones chip the edges that meet the air, the sun bleaches what faces up, soot and oil streak the belly, mud flies up from
// the wheels; on a house rain runs down the walls, paint flakes in patches, rust bleeds, and dirt and algae climb from
// the ground. Read from one picture at several sizes, in metres: over the aircraft in its own frame, over what stands
// still in the world's, so no two houses of a kind are worn alike. The numbers are in data/wear.js.
import * as THREE from "three";
import { Fn, abs, atan, clamp, float, fract, fwidth, length, luminance, materialClearcoat, materialColor, materialMetalness, materialNormal, materialRoughness, max, mix, modelNormalMatrix, normalGeometry, normalWorldGeometry, normalize, positionGeometry, positionWorld, property, smoothstep, texture, vec2, vec3 } from "three/tsl";
import { wantAsset } from "../assets.js";
import { WEAR as D } from "../data/wear.js";

const blank = new THREE.DataTexture(new Uint8Array([0, 255, 128, 255]), 1, 1); blank.needsUpdate = true;
const map = texture(blank), V = a => vec3(...a), C = Object.fromEntries(Object.entries(D.colours).map(([k, a]) => [k, V(a)]));
let asked = false;
function ask() {
    if (asked) return; asked = true;
    wantAsset(D.map).then(t => { if (!t) return; t.colorSpace = THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.needsUpdate = true; map.value = t; }).catch(() => {});
}
export const wearMap = ask;
// the picture from three sides, k metres across
export const around = (P, w, k) => { const q = P.div(k); return map.sample(q.zy).rgb.mul(w.x).add(map.sample(q.xz.add(0.37)).rgb.mul(w.y)).add(map.sample(q.xy.add(0.71)).rgb.mul(w.z)); };
export const sides = N => { const a = abs(N).pow(5), s = a.x.add(a.y).add(a.z).max(1e-4); return a.div(s); };
// how much of a thing there is where v (even over 0 to 1) is under the share k, with an edge of e
const share = (v, k, e = 0.03) => smoothstep(float(k).add(e), float(k).sub(e), v).mul(smoothstep(0, e, k));
// a line of half width h (m) at distance d, never thinner than a pixel (px, m) but fainter
const line = (d, h, px) => smoothstep(max(px, h).mul(1.4), max(px, h).mul(0.6), d).mul(float(h).div(px).min(1));
const pRough = property("float", "wearRough"), pMetal = property("float", "wearMetal"), pCoat = property("float", "wearCoat"), pBump = property("vec3", "wearBump");

function craft(m, skin) {
    const K = D.craft, P = positionGeometry, N = normalize(normalGeometry), base0 = m.colorNode || materialColor, rough0 = m.roughnessNode || materialRoughness;
    m.colorNode = Fn(() => {
        const w = sides(N).toVar(), a = around(P, w, 1.7).toVar(), b = around(P.add(3.1), w, 0.62).toVar(), c = around(P.add(7.7), w, 5.3).toVar();
        const base = vec3(base0.rgb).toVar(), metal = float(materialMetalness).toVar(), up = smoothstep(0.1, 0.9, N.y), under = smoothstep(0.05, -0.75, N.y), rough = float(rough0).toVar(), coat = float(1).toVar();
        const paint = smoothstep(0.6, 0.3, metal), L = luminance(base);
        // chalk where the sun has been, in clouds; and each stretch of skin a shade of its own
        const chalk = up.mul(0.75).add(0.25).mul(c.b.mul(0.7).add(a.b.mul(0.3)).add(0.25)).mul(K.fade).mul(paint).toVar();
        base.assign(mix(base, vec3(L).mul(0.55).add(base.mul(0.62)).add(0.05), chalk)); base.mulAssign(c.b.sub(0.5).mul(0.16).add(1)); rough.addAssign(chalk.mul(0.45)); coat.subAssign(chalk.mul(1.6));
        // the skin is sheets riveted to frames: the seams, a row of rivets either side, and the dirt that gathers there and is
        // dragged aft. (Across a wing the ribs, along a body the frames)
        const seams = float(0).toVar(), studs = float(0).toVar();
        if (skin) {
            const wing = smoothstep(0.72, 0.8, abs(P.x)), girth = P.y.mul(w.x).add(P.x.mul(w.y)).add(P.x.mul(w.z)), px = max(length(fwidth(P)).mul(0.6), 0.0004).toVar();
            const rows = (u, v, every, k) => {
                const q = fract(u.div(every)).sub(0.5).mul(every).toVar(), d = abs(q), r = length(vec2(d.sub(0.014), fract(v.div(0.03)).sub(0.5).mul(0.03)));
                seams.assign(max(seams, line(d, 0.0011, px).mul(k))); studs.assign(max(studs, line(r, 0.0036, px).mul(k)));
                base.assign(mix(base, C.oil, smoothstep(0.09, 0, d).mul(smoothstep(0.35, 0.95, a.b)).mul(0.28 * k)));
            };
            rows(mix(P.z, abs(P.x), wing), mix(girth, P.z, wing), 0.66, 1); rows(mix(girth.add(0.13), P.z, wing), mix(P.z, abs(P.x), wing), 0.51, 0.7);
            base.mulAssign(seams.mul(0.62).oneMinus()); base.assign(mix(base, base.mul(0.72).add(0.035), studs.mul(0.75))); rough.addAssign(studs.mul(0.15));
        }
        // scratches: fine ones everywhere, and the deep ones down to the primer
        const scr = max(a.r, b.r.mul(0.8)).mul(smoothstep(0.25, 0.8, c.g.mul(0.4).add(a.b.mul(0.6)))).mul(K.scratches).toVar();
        base.assign(mix(base, mix(base.mul(1.25).add(0.05), C.primer, 0.45), scr)); rough.addAssign(scr.mul(0.3));
        // stone chips: thick on what meets the air, a few anywhere; primer round the rim, bare metal in the middle
        const front = smoothstep(0.35, 0.95, N.z.negate()), gone = front.mul(K.edges).mul(c.b.mul(0.9).add(0.35)).add(smoothstep(0.7, 0.95, c.b).mul(K.chips * 3)).add(K.chips).toVar();
        const flake = a.g.mul(0.5).add(b.g.mul(0.5)).sub(0.5).mul(1.4).add(0.5).toVar(), chip = share(flake, gone, 0.025).mul(paint).toVar(), bare = share(flake, gone.mul(0.55), 0.02).mul(paint);
        base.assign(mix(base, C.primer, chip)); base.assign(mix(base, C.bare, bare)); metal.assign(mix(metal, 0.75, bare)); rough.assign(mix(rough, 0.5, chip)); coat.subAssign(chip);
        // what the air drags aft: soot and oil under it, thin dirt along its sides
        const flow = map.sample(vec2(P.z.div(5.1), P.x.add(P.y).div(0.8))).b, flow2 = map.sample(vec2(P.z.div(2.3).add(0.4), P.x.sub(P.y).div(0.31))).b;
        const mid = smoothstep(0.9, 0.15, abs(P.x)), run = smoothstep(0.45, 0.95, flow.mul(0.65).add(flow2.mul(0.35)));
        const soot = under.mul(mid).mul(run.mul(0.8).add(0.2)).mul(K.soot).toVar();
        base.assign(mix(base, mix(C.oil, C.soot, flow2), soot)); rough.subAssign(soot.mul(0.1)); coat.subAssign(soot.mul(0.5));
        base.assign(mix(base, C.drip, run.mul(up.oneMinus()).mul(0.2)));
        // mud thrown up behind the wheels, in spots; dust on top, and a hand's smears
        const low = smoothstep(-0.05, -0.85, P.y).max(under.mul(0.45)), spat = share(b.g.mul(0.6).add(a.g.mul(0.4)), low.mul(0.42), 0.05).mul(a.b.mul(0.5).add(0.5)).mul(K.mud), film = low.mul(a.b).mul(0.3);
        base.assign(mix(base, C.mud, clamp(spat.add(film), 0, 0.9))); rough.assign(mix(rough, 0.95, spat.add(film).min(1))); coat.subAssign(spat.add(film));
        const dust = up.mul(smoothstep(0.35, 1, a.b.mul(0.5).add(c.b.mul(0.5)))).mul(K.dust); base.assign(mix(base, C.dust, dust)); rough.addAssign(dust); coat.subAssign(dust);
        rough.addAssign(a.b.sub(0.45).mul(0.2));
        pRough.assign(clamp(rough, 0.16, 1)); pMetal.assign(metal); pCoat.assign(clamp(coat, 0.05, 1).mul(a.b.mul(-0.35).add(1)));
        pBump.assign(vec3(c.b.sub(0.5), c.g.sub(0.5).mul(0.3), a.b.sub(0.5)).mul(K.dents));
        return base;
    })();
    m.roughnessNode = pRough; m.metalnessNode = pMetal;
    if (m.clearcoat > 0) { m.clearcoatNode = materialClearcoat.mul(pCoat); m.clearcoatRoughnessNode = clamp(pRough.mul(0.5), 0.08, 1); }
    m.normalNode = normalize(materialNormal.add(modelNormalMatrix.mul(pBump)));
}
function built(m, K) {
    const base0 = m.colorNode || materialColor, foot = positionGeometry.y, P = K.moves ? positionGeometry : positionWorld, N = normalize(K.moves ? normalGeometry : normalWorldGeometry), under = V(K.under);
    m.colorNode = Fn(() => {
        const w = sides(N).toVar(), a = around(P, w, 2.9).toVar(), b = around(P.add(3.3), w, 1.05).toVar(), c = around(P.add(9.1), w, 13).toVar();
        const base = vec3(base0.rgb).toVar(), rough = float(materialRoughness).toVar(), metal = float(materialMetalness).toVar(), wall = smoothstep(0.75, 0.35, abs(N.y)).toVar(), roof = smoothstep(0.2, 0.5, N.y).mul(smoothstep(1.6, 2.4, foot)).toVar(), L = luminance(base);
        // bleached, in clouds
        const chalk = c.b.mul(0.6).add(a.b.mul(0.4)).mul(0.8).add(0.25).mul(K.fade); base.assign(mix(base, vec3(L).mul(0.62).add(base.mul(0.42)).add(0.02), chalk)); base.mulAssign(a.b.sub(0.5).mul(0.26).add(1)).mulAssign(c.g.sub(0.5).mul(0.12).add(1));
        // rain down the walls: broad runs and thin ones
        const flat = normalize(N.xz.add(1e-4)), h = K.round ? atan(flat.y, flat.x).mul(1.6) : P.z.mul(flat.x).sub(P.x.mul(flat.y)), s1 = map.sample(vec2(h.div(2.1), P.y.div(17))).b, s2 = map.sample(vec2(h.div(0.7).add(0.3), P.y.div(8.3))).b, run = smoothstep(0.42, 0.98, s1.mul(0.55).add(s2.mul(0.45))).mul(c.b.mul(0.9).add(0.35)).mul(wall).toVar();
        base.assign(mix(base, mix(C.drip, base.mul(0.35), 0.4), run.mul(K.streaks)));
        // paint gone in patches, most low down and where the rain runs, with a dark edge where the coat ends
        const worst = smoothstep(0.62, 0.92, c.b.mul(0.55).add(a.b.mul(0.45)).add(smoothstep(1.3, 0, foot).mul(0.16)).add(run.mul(0.12))), gone = mix(float(K.chips[0]), float(K.chips[1]), worst).toVar();
        const v = b.g.mul(0.55).add(a.g.mul(0.45)).sub(0.5).mul(1.35).add(0.5).toVar(), chip = share(v, gone, 0.02).toVar(), lip = share(v, gone.add(0.045), 0.03).sub(chip).max(0);
        base.assign(mix(base, under.mul(b.b.mul(0.6).add(0.7)), chip.mul(0.9))); base.mulAssign(lip.mul(0.45).oneMinus()); rough.assign(mix(rough, 0.95, chip)); metal.assign(mix(metal, 0, chip));
        // rust: in blooms, dark in the middle, bleeding down
        const bloom = smoothstep(0.66, 0.9, a.b.mul(0.5).add(b.b.mul(0.25)).add(c.b.mul(0.25)).add(roof.mul(0.1))).mul(K.rust).toVar(), bleed = smoothstep(0.6, 0.95, s2.mul(0.6).add(c.b.mul(0.4))).mul(wall).mul(K.rust * 0.6);
        const rust = clamp(max(bloom, bleed), 0, 0.92).toVar(); base.assign(mix(base, mix(C.rust, C.rustDark, b.b).mul(b.g.mul(0.7).add(0.7)), rust)); rough.assign(mix(rough, 0.95, rust)); metal.mulAssign(rust.oneMinus());
        // a roof: dirt in its lows, lichen
        const crust = roof.mul(K.roof); base.assign(mix(base, C.drip, crust.mul(smoothstep(0.3, 0.9, a.b)).mul(0.5))); base.assign(mix(base, C.lichen.mul(b.b.mul(0.5).add(0.5)), crust.mul(share(b.g, smoothstep(0.55, 0.9, c.b).mul(0.3), 0.04)).mul(0.6)));
        // and from the ground: mud thrown up by the rain, and green where it stays damp
        if (K.foot) {
            const top = a.b.mul(0.8).add(b.b.mul(0.4)).mul(K.foot), mud = smoothstep(top, top.mul(0.25), foot).mul(0.68).mul(wall); base.assign(mix(base, C.mud, mud));
            const damp = smoothstep(top.mul(2.6), top.mul(0.4), foot).mul(smoothstep(0.45, 0.8, c.g.mul(0.3).add(s1.mul(0.7)))).mul(wall).mul(K.algae); base.assign(mix(base, C.algae, damp)); rough.assign(mix(rough, 0.95, mud));
        }
        base.assign(mix(base, base.mul(1.35).add(0.02), b.r.mul(0.35)));
        pRough.assign(clamp(rough.add(a.b.sub(0.5).mul(0.2)), 0.25, 1)); pMetal.assign(metal);
        return base;
    })();
    m.roughnessNode = pRough; m.metalnessNode = pMetal;
}
// ----- which materials, and when: on where the tier has it, and off again as they were -----
const NODES = ["colorNode", "roughnessNode", "metalnessNode", "clearcoatNode", "clearcoatRoughnessNode", "normalNode"], LIST = new Map();
let on = false;
function dress(m, r) {
    if (r.on === on) return;
    if (on) { ask(); r.was = NODES.map(k => m[k] ?? null); if (r.kit === null) craft(m, /Paint$/.test(m.name)); else built(m, Object.assign({ round: D.round.includes(r.kit) }, D.built[D.kinds[r.kit]])); }
    else NODES.forEach((k, i) => { m[k] = r.was[i]; });
    r.on = on; m.needsUpdate = true;
}
// a material of a kit's (world/envkit.js), or of an aircraft's (kit null)
export function worn(m, kit = null) {
    if (LIST.has(m) || (kit !== null && !D.kinds[kit])) return m;
    const r = { kit, on: false, was: null }; LIST.set(m, r); dress(m, r); return m;
}
export function wearTier(want) { if (want === on) return; on = want; for (const [m, r] of LIST) dress(m, r); }
