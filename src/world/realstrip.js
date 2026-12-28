// ---------- a paved strip on High and Ultra: tarmac that has been used ----------
// docs/ARCHITECTURE.md ("Relief"). world/scanground.js dresses the strips; where the tier has the relief, this is their tarmac:
// a scan thirty metres across under one of four, sun-bleached and stained, with everything years of use leave on it, each
// thing once and nowhere the same: joints and cracks, some sealed with tar, squares cut out and filled again, the
// rubber of every landing where the wheels touch, the two paths they roll along, oil, sand blown in from the
// sides, and its paint, drawn here and not over it, chipped, driven off and grey. Worked out from the strip's own metres (x
// across from the middle, z along from the middle), its length and its two numbers (attribute "strip").
import { abs, attribute, clamp, exp, float, floor, fract, hash, length, luminance, max, min, mix, mod, select, sign, smoothstep, step, texture, vec2, vec3, vec4 } from "three/tsl";
import { noiseTex } from "../render/sea.js";
import { ASPHALT, PAVED, SURFACES } from "../data/surfaces.js";

const V = a => vec3(...a), N2 = (q, k, o = 0) => texture(noiseTex, q.div(k).add(o)).rg;
// a line of half width h (m) at distance d: solid inside, and never thinner than a pixel, but fainter (px: a pixel's size, m)
const line = (d, h, px) => smoothstep(max(h, px).mul(1.35), max(h, px).mul(0.65), d).mul(min(float(h).div(px), 1));
// a contour of a noise, as a crack: the noise's own distance from a half over how fast it changes
const contour = (q, k, o) => { const e = 0.04 * k, n = N2(q, k, o).x.toVar(), gx = N2(q.add(vec2(e, 0)), k, o).x.sub(n).div(e), gz = N2(q.add(vec2(0, e)), k, o).x.sub(n).div(e); return abs(n.sub(0.5)).div(max(length(vec2(gx, gz)), 0.02 / k)); };

// l: the library, uvm: the strip's UVs in metres (0 to 26 across, along), dist: from the camera, digits: the picture of the numbers.
// Returns { albedo, rough, height, ao, bump } (bump: x across, z along)
export function tarmac(l, uvm, dist, wide, digits) {
    const S = attribute("strip", "vec3"), len = S.x, half = len.mul(0.5), x = uvm.x.sub(wide / 2).toVar(), z = half.add(4).sub(uvm.y).toVar(), q = vec2(x, z).toVar(), ax = abs(x).toVar(), e = half.sub(abs(z)).toVar();
    const seed = S.y.mul(3.7).add(S.z), px = dist.mul(0.0011).add(0.002).toVar(), P = vec3(z, 0, x).toVar(), UP = vec3(0, 1, 0), g = l.grads(P);
    const n60 = N2(q, 61, 0.13).toVar(), n21 = N2(q, 21, 0.4).toVar(), n7 = N2(q, 7.3).toVar(), n2 = N2(q, 1.9, 0.7).toVar(), n05 = N2(q, 0.45, 0.2).toVar(), long = N2(q, vec2(3.1, 71)).toVar(), thin = N2(q, vec2(0.62, 34), 0.3).toVar();
    // ----- the tarmac: chippings near by, the road's own scan, and the big one's stains and marks
    const big = l.layer("tarmac", { P: P.add(vec3(seed.mul(7), 0, 3)), N: UP, g, dist: dist.mul(0.4), pick: n60.x }), mid = l.layer("asphalt", { P, N: UP, g, dist, pick: n21.x });
    const near = smoothstep(ASPHALT.near, ASPHALT.near * 0.25, dist).toVar(), fine = l.layer("asphalt", { P: P.add(vec3(3.1, 0, 1.7)), N: UP, g, dist, w: near, scale: ASPHALT.fine, pick: n7.x });
    const avg = V(SURFACES.asphalt.avg), rel = (s, name, k) => max(luminance(s.albedo).div(luminance(V(SURFACES[name].avg))).sub(1).mul(k).add(1), 0.1);
    const lum = rel(big, "tarmac", 1.05).mul(rel(mid, "asphalt", 0.34)).mul(mix(float(1), rel(fine, "asphalt", 0.42), near)).toVar();
    const base = mix(V(PAVED.new), V(PAVED.old), clamp(n60.y.mul(0.8).add(long.x.mul(0.5)).add(n21.x.mul(0.3)).sub(0.25), 0, 1));
    const albedo = base.mul(lum).toVar(), rough = float(0.9).toVar(), height = mid.height.mul(0.4).add(fine.height.mul(near).mul(0.4)).add(0.1).toVar(), bump = mid.bump.mul(0.45).add(fine.bump.mul(near).mul(0.4)).add(big.bump.mul(0.3)).toVar(), hole = float(0).toVar();
    // the paver's lanes, each a shade of its own
    const lane = floor(x.add(15.05).div(4.3)); albedo.mulAssign(hash(lane.add(seed).add(11)).sub(0.5).mul(0.2).add(1));
    // ----- squares cut out and filled again
    const cell = vec2(floor(x.add(13).div(6.5)), floor(z.add(1000).div(23))), h = k => hash(cell.x.mul(17).add(cell.y.mul(131)).add(seed.mul(7)).add(k)), cx = cell.x.add(0.5).mul(6.5).sub(13).add(h(1).sub(0.5).mul(2.4)), cz = cell.y.add(0.5).mul(23).sub(1000).add(h(2).sub(0.5).mul(11));
    const hx = h(3).mul(1.5).add(0.6), hz = h(4).mul(h(5)).mul(6).add(0.7), wob = n2.sub(0.5).mul(0.09), inX = abs(x.add(wob.x).sub(cx)).sub(hx), inZ = abs(z.add(wob.y).sub(cz)).sub(hz), box = max(inX, inZ).toVar(), has = step(h(6), PAVED.patches);
    const patch = smoothstep(px, px.negate(), box).mul(has).toVar();
    albedo.assign(mix(albedo, V(PAVED.new).mul(mix(float(0.62), float(1.25), h(7))).mul(rel(fine, "asphalt", 1.1).mul(near).add(near.oneMinus())).mul(rel(big, "tarmac", 0.8)), patch.mul(0.88)));
    // ----- joints and cracks: every lane's joint, a crack across every score of metres, and crazed areas; tar poured over some
    const wander = n7.x.sub(0.5).mul(0.5).add(n2.x.sub(0.5).mul(0.12)).add(n05.x.sub(0.5).mul(0.03));
    const jd = abs(fract(x.add(2.15).add(n2.y.sub(0.5).mul(0.07)).add(n05.y.sub(0.5).mul(0.03)).div(4.3)).sub(0.5)).mul(4.3), open = smoothstep(0.35, 0.7, long.y.mul(0.6).add(n7.y.mul(0.5)));
    const row = floor(z.add(1000).div(19)), at = row.add(0.5).mul(19).sub(1000).add(hash(row.add(seed)).sub(0.5).mul(13)), xd = abs(z.sub(at).add(wander.mul(2.2)).add(x.mul(hash(row.add(5)).sub(0.5)).mul(0.12))), some = step(hash(row.add(seed).add(31)), 0.72), side = smoothstep(0.1, 0.3, hash(row.add(77)).mul(1.3).sub(x.div(wide).add(0.5)));
    const across = line(xd, n05.x.mul(0.014).add(0.004), px).mul(some).mul(side);
    const crazed = smoothstep(0.57, 0.66, n21.y.mul(0.65).add(n60.x.mul(0.35))).mul(patch.oneMinus()).toVar(), craze = max(line(contour(q, 2.6, 0.1), 0.007, px), line(contour(q.add(wob), 1.35, 0.5), 0.005, px).mul(0.8)).mul(crazed);
    const lone = line(contour(q, 26, 0.77), 0.009, px).mul(smoothstep(0.5, 0.62, n21.x)).mul(0.8);
    const crack = clamp(max(max(line(jd, 0.007, px).mul(open), across), max(craze, lone)), 0, 1).toVar();
    const sealed = smoothstep(0.5, 0.56, hash(row.add(seed).add(53)).mul(0.6).add(n60.x.mul(0.45))), tar = max(max(line(xd, n7.y.mul(0.05).add(0.03), px).mul(some).mul(side), line(contour(q, 26, 0.77), n7.y.mul(0.05).add(0.025), px)).mul(sealed), smoothstep(0.075, 0.045, abs(box)).mul(has).mul(step(0.4, h(8)))).toVar();
    // ----- where the wheels go: two paths rolled smooth and dark, and at each end the rubber of every landing
    const path = exp(ax.sub(2.1).div(1.15).pow(2).negate()).mul(smoothstep(0, 40, e)).toVar(), touch = smoothstep(55, 105, e).mul(smoothstep(330, 150, e)).toVar();
    const marks = smoothstep(0.52, 0.66, thin.x.mul(0.65).add(long.y.mul(0.35)).add(touch.mul(0.07))).mul(exp(ax.sub(2.3).div(2.3).pow(2).negate())), film = exp(ax.sub(2.2).div(2.6).pow(2).negate()).mul(n21.x.mul(0.5).add(0.5));
    const rubber = clamp(touch.mul(marks.mul(0.85).add(film.mul(0.42))), 0, 0.92).toVar();
    // ----- the paint
    const cover = (dx, dz) => smoothstep(px.mul(0.7), px.mul(-0.7), max(dx, dz)), edge = n05.x.sub(0.5).mul(0.03);
    const bar = (d, w) => abs(d).sub(w / 2).add(edge), rim = wide / 2 - 1;
    const dash = mod(z.add(half).sub(82).add(17), 34).sub(17), mz = z.add(half).sub(72);
    let paint = max(cover(bar(ax.sub(rim - 0.9), 0.9), e.sub(2).negate()), cover(bar(x, 0.9), max(abs(dash).sub(10), max(mz.negate(), mz.sub(len.sub(144))))));
    const k8 = fract(ax.sub(2.6).div(2.5).add(0.5)).sub(0.5).mul(2.5); paint = max(paint, cover(bar(k8, 1.6), max(abs(e.sub(20)).sub(15), max(ax.sub(11.3), ax.sub(1.3).negate()))));
    paint = max(paint, cover(bar(ax.sub(rim * 0.45), 4), abs(e.sub(125)).sub(16)));
    if (digits) {
        const s = sign(z), no = select(s.greaterThan(0), S.y, S.z).sub(1), u = x.mul(s).div(6.5).add(0.5), v = e.sub(52).div(10).add(0.5), c = mod(no, 6), r = floor(no.div(6));
        paint = max(paint, texture(digits, vec2(c.add(clamp(u, 0, 1)).div(6), float(5).sub(r).add(clamp(v, 0, 1)).div(6))).a.mul(step(abs(u.sub(0.5)), 0.5)).mul(step(abs(v.sub(0.5)), 0.5)));
    }
    // (it stays in the hollows between the stones, and goes first where the wheels run, along the cracks and in patches)
    const lost = path.mul(0.22).add(touch.mul(0.12)).add(n7.x.sub(0.5).mul(0.55)).add(n2.x.sub(0.5).mul(0.5)).add(n05.y.sub(0.5).mul(0.42)).add(height.sub(0.5).mul(0.5)).add(crack.mul(0.8)).add(n60.x.sub(0.5).mul(0.3)).add(PAVED.worn);
    const left = smoothstep(0.5, 0.36, lost).mul(patch.mul(0.93).oneMinus()).toVar(), white = V(PAVED.paint).mul(n7.y.mul(0.3).add(0.72)).mul(long.x.mul(0.3).add(0.8)).mul(n05.x.mul(0.25).add(0.87));
    albedo.assign(mix(albedo, mix(albedo.mul(1.3), white, left.mul(0.86).add(0.06)), clamp(paint, 0, 1))); rough.assign(mix(rough, 0.7, paint.mul(left)));
    // ----- what lies over all of it
    albedo.mulAssign(path.mul(n21.y.mul(0.2).add(0.06)).oneMinus());
    albedo.assign(mix(albedo, V(PAVED.rubber), rubber)); rough.subAssign(rubber.mul(0.12));
    const oil = smoothstep(0.68, 0.76, n2.x.mul(0.45).add(n7.y.mul(0.55))).mul(exp(x.div(3.4).pow(2).negate())); albedo.mulAssign(oil.mul(0.45).oneMinus()); rough.subAssign(oil.mul(0.2));
    albedo.assign(mix(albedo, V(PAVED.tar), tar.mul(0.93))); rough.assign(mix(rough, 0.45, tar)); bump.mulAssign(tar.mul(0.85).oneMinus());
    const shown = crack.mul(tar.oneMinus()).toVar(); albedo.mulAssign(shown.mul(0.8).oneMinus()); hole.assign(shown);
    // sand and dust from the sides, most in the cracks, and weeds in the widest near the edge
    const rimward = smoothstep(rim - 5.5, rim + 0.9, ax), dust = clamp(smoothstep(0.62, 1.12, rimward.mul(0.62).add(long.x.mul(0.25)).add(n7.x.mul(0.35)).add(n2.y.mul(0.25)).sub(height.mul(0.2))).mul(0.85).add(crack.mul(rimward).mul(0.6)), 0, 0.9);
    albedo.assign(mix(albedo, V(PAVED.dust).mul(n05.x.mul(0.5).add(0.72)), dust));
    albedo.assign(mix(albedo, V(PAVED.weed).mul(n05.y.mul(1.1).add(0.5)), clamp(crack.mul(2).mul(rimward).mul(smoothstep(0.5, 0.62, n7.y)), 0, 0.9)));
    return { albedo, rough: clamp(rough, 0.35, 1), height, ao: mid.ao.mul(shown.mul(0.5).oneMinus()), bump: vec3(bump.z, 0, bump.x) };
}
// the concrete apron: its slabs weathered each its own way, oil where aircraft stand, dust along its joints
export function slabs(l, uvm, dist) {
    const P = vec3(uvm.x, 0, uvm.y), UP = vec3(0, 1, 0), g = l.grads(P), px = dist.mul(0.0011).add(0.002), n21 = N2(uvm, 21, 0.4).toVar(), n7 = N2(uvm, 7.3).toVar(), n2 = N2(uvm, 1.9, 0.7).toVar(), n05 = N2(uvm, 0.45, 0.2).toVar();
    const s = l.layer("concrete", { P, N: UP, g, dist, pick: n21.x }), big = l.layer("tarmac", { P, N: UP, g, dist: dist.mul(0.4), pick: n21.y });
    const id = floor(uvm.div(5)), h = hash(id.x.mul(13).add(id.y.mul(71)).add(3)), rel = luminance(big.albedo).div(luminance(V(SURFACES.tarmac.avg)));
    const albedo = s.albedo.mul(0.72).mul(rel.sub(1).mul(1.1).add(1)).mul(h.sub(0.5).mul(0.24).add(1)).mul(n21.x.mul(0.5).add(0.72)).mul(n7.y.mul(0.4).add(0.8)).toVar(), rough = s.rough.max(0.62).toVar();
    const f = abs(fract(uvm.div(5)).sub(0.5)), jd = float(0.5).sub(max(f.x, f.y)).mul(5).add(n05.x.sub(0.5).mul(0.02)), joint = line(jd, 0.012, px), grime = smoothstep(0.5, 0.05, jd.add(n2.x.mul(0.3)));
    const crack = line(contour(uvm, 9, 0.3), 0.006, px).mul(step(h, 0.4));
    const oil = smoothstep(0.62, 0.74, n2.x.mul(0.4).add(n7.x.mul(0.6)));
    albedo.assign(mix(albedo, V(PAVED.dust).mul(0.8), grime.mul(0.35))); albedo.mulAssign(oil.mul(0.6).oneMinus()).mulAssign(max(joint, crack).mul(0.75).oneMinus()); rough.subAssign(oil.mul(0.2));
    return { albedo, rough, height: s.height, ao: s.ao, bump: vec3(s.bump.x, 0, s.bump.z) };
}
