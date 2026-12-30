// ---------- the trees' trunks, on High and Ultra: scanned bark, roots, moss, and shapes that are not tubes ----------
// docs/ARCHITECTURE.md ("Bark"). The tree models carry small painted bark pictures (Low and Medium draw those). Here each trunk
// and limb gets its bark in metres (barkGeometry: worked out once, when a model has loaded), and the full model's trunks are drawn
// again rounder, lumpy, flaring into roots at the foot; the material then shows the scanned bark (render/surfaces.js) with
// what a tree collects: a dark damp foot, moss on the side away from the sun, lichen, stains where the rain runs down.
// Every tree its own shade. The numbers are in data/surfaces.js (TRUNKS).
import * as THREE from "three";
import { remade } from "./engine.js";
import { swayed } from "./leaves.js";
import { Fn, abs, attribute, clamp, cross, dFdx, dFdy, dot, float, int, inverseSqrt, luminance, max, mix, normalViewGeometry, normalWorldGeometry, normalize, positionGeometry, positionView, positionWorld, property, select, smoothstep, texture, uv, varying, vec2, vec3 } from "three/tsl";
import { LOOK_NEW, surfaceLibrary } from "./surfaces.js";
import { noiseTex } from "./sea.js";
import { SURFACES, TIERS, TRUNKS as D } from "../data/surfaces.js";
import { tierOf } from "./tier.js";

const NAMES = [...new Set(D.kinds.map(k => k.scan))], wanted = () => LOOK_NEW && tierOf(TIERS, "surfaces").relief > 0;
export const isBark = name => !!D.of[name];

// ---------- the geometry ----------
// the pieces of a mesh that hang together, by its index: a trunk, a limb, a side of a buttress
function pieces(ix, n) {
    const up = new Int32Array(n).map((_, i) => i), top = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
    for (let i = 0; i < ix.length; i += 3) { const a = top(ix[i]); up[top(ix[i + 1])] = a; up[top(ix[i + 2])] = a; }
    const of = new Map();
    for (let i = 0; i < ix.length; i += 3) { const k = top(ix[i]); if (!of.has(k)) of.set(k, []); of.get(k).push(ix[i], ix[i + 1], ix[i + 2]); }
    return [...of.values()];
}
const V3 = (a, i) => new THREE.Vector3(a[i * 3], a[i * 3 + 1], a[i * 3 + 2]);
// a tube's rings, foot to tip: { v, c (its middle), r, d (each corner, as a direction), i (the corners) }, or null where it is no tube
function rings(tri, P, U) {
    const vs = [...new Set(tri)], by = new Map();
    for (const i of vs) { const k = Math.round(U[i * 2 + 1] * 2000); if (!by.has(k)) by.set(k, []); by.get(k).push(i); }
    const out = [...by.entries()].sort((a, b) => a[0] - b[0]).map(([, l]) => l.sort((a, b) => U[a * 2] - U[b * 2])), n = out[0].length;
    if (out.length < 2 || n < 4 || out.some(l => l.length !== n)) return null;
    const R = out.map(l => { const c = new THREE.Vector3(); for (const i of l.slice(1)) c.add(V3(P, i)); c.multiplyScalar(1 / (n - 1)); return { i: l, v: U[l[0] * 2 + 1], c, r: V3(P, l[0]).distanceTo(c), d: V3(P, l[0]).sub(c).normalize() }; });
    // (from its thick end: a trunk's foot, a limb's fork)
    if (R[R.length - 1].r > R[0].r * 1.001 || (R[R.length - 1].r > R[0].r * 0.999 && R[R.length - 1].c.y < R[0].c.y)) R.reverse();
    return R.every(q => V3(P, q.i[0]).distanceTo(V3(P, q.i[n - 1])) < 0.02 + q.r * 0.1) ? R : null;
}
// metres along the mesh for one step of u and of v, the middle of its triangles
function metres(tri, P, U) {
    const a = [[], []], e = new THREE.Vector3(), f = new THREE.Vector3();
    for (let t = 0; t < tri.length; t += 3) {
        const [i, j, k] = tri.slice(t, t + 3), p = V3(P, i); e.copy(V3(P, j)).sub(p); f.copy(V3(P, k)).sub(p);
        const u1 = U[j * 2] - U[i * 2], v1 = U[j * 2 + 1] - U[i * 2 + 1], u2 = U[k * 2] - U[i * 2], v2 = U[k * 2 + 1] - U[i * 2 + 1], q = u1 * v2 - u2 * v1;
        if (Math.abs(q) < 1e-9) continue;
        a[0].push(e.clone().multiplyScalar(v2 / q).addScaledVector(f, -v1 / q).length()); a[1].push(f.clone().multiplyScalar(u1 / q).addScaledVector(e, -u2 / q).length());
    }
    return a.map(l => l.sort((x, y) => x - y)[l.length >> 1] || 1);
}
// how wide a trunk is at angle a and height y over its foot (r: there; r0: at the foot), times r: lumps all the way up, roots
// at the foot, and a tuck under the ground so they end in it
function shape(a, y, r, r0, s, foot) {
    const F = D.shape, w = Math.min(1, r / 0.15);
    let k = 1 + w * F.lumps * (Math.sin(2 * a + s + y * 0.9 / r0 * 0.4) * 0.5 + Math.sin(3 * a - s * 2 + y * 0.35 / r0) * 0.35 + Math.sin(5 * a + s * 3 - y * 0.55 / r0) * 0.25);
    if (foot) {
        const n = 4 + Math.floor(s % 3), lobe = Math.pow(0.5 + 0.5 * Math.cos(n * a + s + 0.7 * Math.sin(a + s * 1.7)), 1.4) * (0.72 + 0.28 * Math.sin(a * 2 + s * 5)), h = r0 * F.rise;
        k += F.roots * Math.exp(-Math.max(y, -0.1) / h) * (0.22 + lobe) + F.folds * Math.exp(-Math.max(y, 0) / (h * 3)) * (lobe - 0.4);
    }
    return k;
}
// a tube drawn again: finer, along a smooth curve
function round(R, col, U, name, at, B) {
    const S = D.shape, n = R.length, r0 = R[0].r, big = Math.max(...R.map(q => q.r)), seg = S.sides.find(q => big > q[0])[1], C = R.map(q => q.c), L = [0];
    for (let i = 1; i < n; i++) L.push(L[i - 1] + C[i].distanceTo(C[i - 1]));
    const lean = C[1].clone().sub(C[0]).normalize(), foot = C[0].y < 0.3 && lean.y > 0.5 && r0 > 0.08, s = (at * 2.399 + name.length * 1.3) % 6.283 + 1, end = L[n - 1];
    const cr = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
    const spot = l => {
        let i = 0; while (i < n - 2 && l > L[i + 1]) i++;
        const t = Math.min(1, Math.max(0, (l - L[i]) / Math.max(1e-6, L[i + 1] - L[i]))), a = C[i ? i - 1 : 0], b = C[i], c = C[i + 1], d = C[Math.min(n - 1, i + 2)], g = k => a === b ? 2 * b[k] - c[k] : a[k], h = k => d === c ? 2 * c[k] - b[k] : d[k];
        return { i, t, c: new THREE.Vector3(cr(g("x"), b.x, c.x, h("x"), t), cr(g("y"), b.y, c.y, h("y"), t), cr(g("z"), b.z, c.z, h("z"), t)), r: R[i].r + (R[i + 1].r - R[i].r) * t, v: R[i].v + (R[i + 1].v - R[i].v) * t };
    };
    const ls = [0]; for (let l = 0; l < end;) { const q = spot(l); l += Math.max(0.12, foot && q.c.y < r0 * 4 ? Math.max(r0 * 0.4, 0.12) : Math.min(S.step[1], Math.max(S.step[0], q.r * S.step[2]))); ls.push(Math.min(l, end)); }
    if (ls.length > 2 && ls[ls.length - 1] - ls[ls.length - 2] < 0.1) ls.splice(ls.length - 2, 1);
    const Q = ls.map(spot), m = seg + 1, base = B.P.length / 3, e = new THREE.Vector3(), f = new THREE.Vector3(), g = new THREE.Vector3(), o = new THREE.Vector3(), tile = SURFACES[D.kinds[col].scan].m * (D.kinds[col].size || 1), around = Math.max(1, Math.round(6.283 * big / tile)), tight = Math.min(1, Math.max(0.35, 6.283 * big / (around * tile)));
    const p1 = V3(B.src.P, R[0].i[1]).sub(R[0].c), sg = e.copy(C[1]).sub(C[0]).cross(R[0].d).dot(p1) < 0 ? -1 : 1, u0 = U[R[0].i[0] * 2], uw = U[R[0].i[R[0].i.length - 1] * 2] - u0, side = R[0].d.clone();
    const grid = [];
    Q.forEach((q, j) => {
        e.copy(Q[Math.min(Q.length - 1, j + 1)].c).sub(Q[Math.max(0, j - 1)].c).normalize(); side.addScaledVector(e, -side.dot(e)).normalize(); f.copy(e).cross(side).multiplyScalar(sg);
        const T = [0, 1, 2, 3].map(k => { const a = R[q.i].i[0] * 4 + k, b = R[q.i + 1].i[0] * 4 + k; return B.src.T[a] + (B.src.T[b] - B.src.T[a]) * q.t; });
        for (let k = 0; k < m; k++) {
            const a = k % seg / seg * 6.28319, w = q.r * shape(a, q.c.y, q.r, r0, s, foot) * (foot || lean.y > 0.9 ? 1 : 1 + 0.35 * Math.exp(-ls[j] / (r0 * 1.6)));
            o.copy(q.c).addScaledVector(side, Math.cos(a) * w).addScaledVector(f, Math.sin(a) * w); grid.push(o.clone());
            B.P.push(o.x, o.y, o.z); B.U.push(u0 + uw * k / seg, q.v); B.T.push(...T); B.A.push(k / seg * around + at * 0.37, ls[j] / (tile * tight) + at * 0.61, col, q.r);
        }
    });
    Q.forEach((q, j) => { for (let k = 0; k < m; k++) {
        const x = k % seg, a = Math.min(Q.length - 1, j + 1) * m, b = Math.max(0, j - 1) * m; e.copy(grid[a + x]).sub(grid[b + x]); f.copy(grid[j * m + (x + 1) % seg]).sub(grid[j * m + (x + seg - 1) % seg]); g.copy(e).cross(f).normalize(); o.copy(grid[j * m + x]).sub(q.c); if (g.dot(o) < 0) g.negate(); B.N.push(g.x, g.y, g.z);
    } });
    for (let j = 0; j < Q.length - 1; j++) for (let k = 0; k < seg; k++) { const a = base + j * m + k, q = sg < 0 ? [a, a + m, a + 1, a + 1, a + m, a + m + 1] : [a, a + 1, a + m, a + 1, a + m + 1, a + m]; B.I.push(...q); }
}
// a model's bark ready for the shader below: aBark = where in the bark (x, y: pictures), which kind, how thick the limb is [m].
// full: the near model, its trunks drawn again (where this tier shows them)
export function barkGeometry(name, material, g, full) {
    if (!wanted() || !isBark(material) || !g.index || !g.attributes.uv || !g.attributes.color) return g;
    const P = g.attributes.position.array, N = g.attributes.normal.array, U = g.attributes.uv.array, T = g.attributes.color.array, of = D.of[material], B = { P: [], N: [], U: [], T: [], A: [], I: [], src: { P, T } };
    pieces(g.index.array, g.attributes.position.count).forEach((tri, at) => {
        const mean = tri.reduce((s, i) => s + U[i * 2], 0) / tri.length, col = of.length > 1 ? of[Math.min(3, Math.max(0, Math.floor(mean * 4)))] : of[0], K = D.kinds[col], R = rings(tri, P, U);
        if (R && full && !K.asis && /^(tree_|mangrove|sapling)/.test(name) && Math.max(...R.map(q => q.r)) > 0.05) return round(R, col, U, name, at, B);
        const tile = SURFACES[K.scan].m * (K.size || 1), [mu, mv] = metres(tri, P, U), us = tri.map(i => U[i * 2]), u0 = Math.min(...us), w = Math.max(...us) - u0, girth = R ? 6.283 * Math.max(...R.map(q => q.r)) : w * mu;
        const around = R ? Math.max(1, Math.round(girth / tile)) : girth / tile, tight = R ? Math.min(1, Math.max(0.35, girth / (around * tile))) : 1, to = new Map(), v0 = R ? R[0].v : 0, thick = R ? new Map(R.flatMap(q => q.i.map(i => [i, q.r]))) : null;
        for (const i of tri) {
            if (!to.has(i)) {
                to.set(i, B.P.length / 3); B.P.push(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); B.N.push(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]); B.U.push(U[i * 2], U[i * 2 + 1]); B.T.push(T[i * 4], T[i * 4 + 1], T[i * 4 + 2], T[i * 4 + 3]);
                B.A.push((U[i * 2] - u0) / Math.max(1e-6, w) * around + at * 0.37, Math.abs(U[i * 2 + 1] - v0) * mv / (tile * tight) + at * 0.61, col, thick ? thick.get(i) : 0.4);
            }
            B.I.push(to.get(i));
        }
    });
    // what stands on the ground goes on into it, the deeper the further out: on a slope the lower side of the roots hung in the air
    if (/^tree_/.test(name)) for (let i = 0, a = 0; i < B.P.length; i += 3, a += 4) if (B.P[i + 1] < 0.12 && B.A[a + 3] > 0.08) { const down = Math.min(2.5, 0.75 * Math.hypot(B.P[i], B.P[i + 2])); B.P[i + 1] -= down; B.A[a + 1] -= down / SURFACES[D.kinds[B.A[a + 2]].scan].m; }
    const out = new THREE.BufferGeometry();
    for (const [k, a, s] of [["position", B.P, 3], ["normal", B.N, 3], ["uv", B.U, 2], ["color", B.T, 4], ["aBark", B.A, 4]]) out.setAttribute(k, new THREE.BufferAttribute(new Float32Array(a), s));
    out.setIndex(B.I);
    return out;
}

// ---------- the material ----------
const pRough = property("float", "barkRough"), pBump = property("vec2", "barkBump"), C = a => vec3(...a);
function dressed(m, lib) {
    const at = varying(attribute("aBark", "vec4")), kind = int(at.z.add(0.5)), K = D.kinds, old = m.map;
    const pick = f => K.slice(0, -1).reduceRight((e, k, i) => select(kind.equal(i), f(k, i), e), f(K[K.length - 1], K.length - 1));
    // (the willow's grain runs across its picture: leant back upright)
    const st = vec2(at.x.add(at.y.mul(pick(k => float(k.lean || 0)))), at.y);
    m.colorNode = Fn(() => {
        const layer = pick(k => int(NAMES.indexOf(k.scan))).toVar(), N = normalize(normalWorldGeometry).toVar(), y = positionGeometry.y.toVar(), P = positionWorld.sub(swayed);
        const s = texture(lib.color, st).depth(layer).toVar(), d = texture(lib.data, st).depth(layer).toVar(), wide = texture(lib.color, st.mul(0.31).add(0.43)).depth(layer).rgb;
        // the scan's own light and dark, round the kind's colour; and the same picture three times the size over it, so it doesn't repeat
        const avg = pick(k => C(SURFACES[k.scan].avg)).toVar(), grain = s.rgb.div(avg).toVar(), broad = luminance(wide).div(luminance(avg)).toVar(), tree = texture(noiseTex, P.xz.div(61)).toVar();
        const face = smoothstep(0.35, 0.65, abs(N.x).div(abs(N.x).add(abs(N.z)).max(1e-3))).toVar(), over = k => mix(texture(noiseTex, P.xy.div(k)), texture(noiseTex, P.zy.div(k).add(0.37)), face), n1 = over(3.1).toVar(), n2 = over(0.83).toVar(), high = smoothstep(D.pine[0], D.pine[1], y.add(n1.r.sub(0.5).mul(6)));
        const base = pick(k => k.top ? mix(C(k.colour), C(k.top), high) : C(k.colour)).toVar();
        base.mulAssign(mix(vec3(luminance(grain)), grain, pick(k => float(k.red ?? 0.6)))); base.mulAssign(mix(float(1), broad, 0.6));
        base.mulAssign(tree.r.sub(0.5).mul(D.shade).add(1)); base.mulAssign(mix(vec3(1.08, 1, 0.9), vec3(0.93, 1, 1.05), tree.g));
        const rough = d.b.mul(0.5).add(0.5).toVar(), crack = smoothstep(0.55, 0.1, s.a).toVar();
        // the birch: paper white, thin dark lines across it, black where it has split, and that most at its foot
        const birch = kind.equal(D.birch), dash = texture(noiseTex, vec2(st.x.mul(0.35), st.y.mul(5.2))).r, split = texture(noiseTex, st.mul(vec2(1.3, 0.55)).add(0.2)).g;
        const marks = max(smoothstep(0.58, 0.74, dash).mul(0.75), smoothstep(0.62, 0.74, split.add(smoothstep(2.6, 0, y).mul(0.22)).add(s.a.sub(0.5).mul(-0.2)))).mul(smoothstep(0.02, 0.07, at.w));
        base.assign(select(birch, mix(base, C(D.black).mul(grain), marks), base)); base.mulAssign(crack.mul(D.cracks).oneMinus());
        // rain running down: dark stains, long and thin
        const run = smoothstep(0.5, 0.8, texture(noiseTex, vec2(st.x.mul(0.45), y.div(23).add(at.z.mul(0.13)))).r), thick = smoothstep(0.05, 0.25, at.w).toVar(); base.mulAssign(run.mul(D.stains).mul(thick).oneMinus());
        // lichen: pale crusts with sharp edges, where it is dry and light
        const spots = smoothstep(0.6, 0.66, n2.r.mul(0.55).add(n1.g.mul(0.45)).add(s.a.sub(0.5).mul(0.12))).mul(smoothstep(0.5, 2.5, y)).mul(thick).mul(pick(k => float(k.lichen))); base.assign(mix(base, mix(C(D.lichen[0]), C(D.lichen[1]), n1.r).mul(luminance(grain)), spots)); rough.assign(mix(rough, 0.97, spots));
        // the foot: damp and dark, earth on it; and moss, up from it on the shaded side and along the tops of limbs
        const foot = smoothstep(D.foot, 0, y.add(n1.r.sub(0.5).mul(1.1))).toVar(); base.assign(mix(base, base.mul(C(D.damp)), foot.mul(0.8)));
        const shade = N.z.mul(-0.5).add(0.5), lie = smoothstep(0.35, 0.85, N.y), grow = smoothstep(D.moss[1], D.moss[0], y).mul(shade.mul(0.75).add(0.35)).add(foot.mul(0.16)).add(lie.mul(0.5)).mul(thick).mul(pick(k => float(k.moss)));
        const moss = smoothstep(0.5, 0.68, grow.mul(0.42).add(n1.g.mul(0.62)).add(n2.r.mul(0.42)).add(crack.mul(0.16)).sub(0.31)).toVar(), tuft = n2.g.mul(0.9).add(0.5);
        base.assign(mix(base, mix(C(D.green[0]), C(D.green[1]), n2.r).mul(tuft), moss.mul(crack.mul(0.25).add(0.68)))); rough.assign(mix(rough, 1, moss));
        base.mulAssign(d.a.mul(0.7).add(0.3)); base.mulAssign(N.y.negate().max(0).mul(0.35).oneMinus());
        pRough.assign(clamp(rough, 0.45, 1)); pBump.assign(d.xy.mul(2).sub(1).mul(D.bump).mul(moss.mul(0.5).oneMinus()));
        return old ? select(kind.equal(D.kinds.findIndex(k => k.asis)), texture(old, uv()).rgb, base) : base;
    })();
    m.roughnessNode = pRough; m.metalnessNode = float(0);
    m.normalNode = Fn(() => {
        const n = normalize(normalViewGeometry).toVar(), a = dFdx(positionView).toVar(), b = dFdy(positionView).toVar(), s = dFdx(st).toVar(), t = dFdy(st).toVar(), p = cross(b, n), q = cross(n, a), X = p.mul(s.x).add(q.mul(t.x)).toVar(), Y = p.mul(s.y).add(q.mul(t.y)).toVar(), k = inverseSqrt(max(dot(X, X), dot(Y, Y)).max(1e-12));
        return normalize(n.add(X.mul(k).mul(pBump.x)).add(Y.mul(k).mul(pBump.y)));
    })();
}

// ----- which materials, and when: on where the tier has it, and off again as they were -----
const NODES = ["colorNode", "roughnessNode", "metalnessNode", "normalNode"], LIST = new Map();
async function dress(m, r) {
    const want = wanted(); if (r.want === want) return; r.want = want;
    if (want) { const lib = await surfaceLibrary(NAMES); if (!lib || !lib.data || !r.want) { if (!lib) r.want = false; return; } r.was = NODES.map(k => m[k] ?? null); await remade(m, m => dressed(m, lib)); r.on = true; if (!r.want) { NODES.forEach((k, i) => { m[k] = r.was[i]; }); r.on = false; m.needsUpdate = true; } return; }
    else if (r.on) { NODES.forEach((k, i) => { m[k] = r.was[i]; }); r.on = false; }
    m.needsUpdate = true;
}
export function barked(m) { if (LIST.has(m) || !isBark(m.name)) return; const r = { want: false, on: false, was: null }; LIST.set(m, r); dress(m, r); }
export function barkTier() { for (const [m, r] of LIST) dress(m, r); }
