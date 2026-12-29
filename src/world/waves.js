// ---------- the sea's waves: one model for the drawing, the flight model and the sound ----------
// The sea is a sum of trochoidal (Gerstner) waves: a few long swells and a spectrum of wind waves, whose heights,
// lengths and directions come from the flight's wind and weather (data/sea.js). A point of the surface at rest at
// p = (x, z) is, at time t,
//     θᵢ = kᵢ·dᵢ·p − ωᵢ·t + φᵢ,   ωᵢ = √(g·kᵢ)   (deep water)
//     height     y = Σ Aᵢ·aᵢ·cos θᵢ
//     sideways   p − Σ Aᵢ·qᵢ·aᵢ·dᵢ·sin θᵢ        (the crests lean forward and sharpen)
// with Aᵢ what the place does to that wave: the lee of land and the shoaling and breaking at a shore (localSea).
// Everything here is the project's own maths (world/dmath.js), a pure function of place and time: the physics gets
// the same sea on every machine and at every frame rate, and the shader (render/sea.js) draws these same waves from
// the same numbers (the GPU's own sine: the two agree to a millimetre or so, which the tests check).
// No three.js, no DOM: plain numbers, so the tests run it in Node and the VR build ports it as it is.
import { SEA } from "../data/sea.js";
import { ROCK } from "../data/reef.js";
import { TAU, clamp, dpow, dsincos, fract, hash2, mix, smooth, u01 } from "./dmath.js";

// how far a rock standing in the sea is from (x, z) (m), if whoever knows of rocks has said (world/reefmask.js)
let rocks = null;
export const setRocks = f => { rocks = f; };
export const calmBy = d => mix(ROCK.least, 1, smooth(0, ROCK.calm, d));
export const NS = SEA.swell.waves.length, NW = SEA.wind.waves.length, N = NS + NW;
const SC = [0, 0];

// a sea state: the waves (swells first), and what the sea as a whole is like
export function makeSea() {
    const f = () => new Float64Array(N);
    return { n: N, dx: f(), dz: f(), k: f(), om: f(), a: f(), q: f(), ph: f(), off: f(), len: f(),
        U: 0, from: 0, swellFrom: 0, kind: "", gust: 0, hs: 0, hsWind: 0, hsSwell: 0, peak: 0, db: 0, pinch: 0, cap: 0, streak: 0, surfH: 0, top: 0 };
}
// The sea for a wind (from: the bearing it blows from, radians; spd m/s, as flight/physics.js's wind), a weather
// (data/weather.js's kind) and its gustiness. Each wave keeps its phase offset `off` (reframeSea).
export function setSea(S, from, spd, kind, gust = 0.7) {
    const W = SEA.wind, SW = SEA.swell, g = SEA.g;
    const U = Math.max(spd, W.breath) * (1 + W.gust * Math.max(0, gust - 0.7)), F = W.fetch[kind] ?? W.fetch.fair;
    const hsW = Math.min(W.hs[0] * U * Math.sqrt(F / g), W.hs[1] * U * U), tp = W.tp * dpow(U * F, 1 / 3) / dpow(g, 2 / 3), peak = g * tp * tp / TAU;
    const sw = SW.by[kind] || SW.by.fair, swellFrom = from + sw.off;
    Object.assign(S, { U, from, swellFrom, kind, gust, hsWind: hsW, hsSwell: sw.h, hs: Math.sqrt(hsW * hsW + sw.h * sw.h), peak });
    let i = 0;
    for (const [set, hs, L, brg, fan] of [[SW.waves, sw.h, sw.len, swellFrom, sw.fan], [W.waves, hsW, peak, from, 1]]) {
        let n2 = 0;
        for (const w of set) n2 += w.amp * w.amp;
        for (const w of set) {
            // the wave runs with the wind: the wind's velocity is (−sin from, cos from)
            dsincos(brg + w.off * fan, SC);
            S.dx[i] = -SC[0]; S.dz[i] = SC[1];
            S.len[i] = L * w.len; S.k[i] = TAU / S.len[i]; S.om[i] = Math.sqrt(g * S.k[i]);
            S.a[i] = w.amp / Math.sqrt(n2) * hs / (2 * Math.SQRT2);
            S.q[i] = w.chop;
            S.ph[i] = u01(hash2(i, 77, SEA.seed)) * TAU;
            i++;
        }
    }
    let pin = 0;
    for (i = 0; i < N; i++) pin += S.q[i] * S.a[i] * S.k[i];
    const cut = pin > SEA.steep ? SEA.steep / pin : 1;
    S.pinch = 0;
    for (i = 0; i < N; i++) { S.q[i] *= cut; if (i >= NS) S.pinch += S.q[i] * S.a[i] * S.k[i]; }
    S.db = Math.max(SEA.shore.brkMin, SEA.shore.brk * S.hs);
    S.cap = smooth(SEA.foam.wind[0], SEA.foam.wind[1], U);
    S.streak = smooth(SEA.foam.streak, SEA.foam.wind[1], U);
    S.surfH = Math.min(SEA.surf.max, SEA.surf.base + SEA.surf.hs * S.hs);
    S.top = seaTop(S);
    return S;
}
// The game moves into a new flat frame (world/origin.js) and turns the wind with it: after setSea for the turned
// wind, give every wave the phase it had at one point, (x0, z0) in the old frame and (x1, z1) in the new, so the
// sea round the aircraft carries on unbroken. th: the waves' phases there before (phasesAt), without the time.
export function phasesAt(S, x, z, out = new Float64Array(N)) {
    for (let i = 0; i < N; i++) out[i] = S.k[i] * (S.dx[i] * x + S.dz[i] * z) + S.ph[i] + S.off[i];
    return out;
}
export function reframeSea(S, th, x1, z1) {
    for (let i = 0; i < N; i++) S.off[i] = TAU * fract((th[i] - S.k[i] * (S.dx[i] * x1 + S.dz[i] * z1) - S.ph[i]) / TAU);
}

// what a depth of d metres does to a wave's height: it grows as it shoals, then breaks and dies away to the waterline
export function shoal(S, d) {
    const H = SEA.shore;
    return (1 + H.gain * (1 - smooth(S.db, H.feel, d))) * clamp(d / S.db, 0, 1);
}
// how open the water at (x, z) is to waves coming from bearing `from`: 1 with nothing but sea that way, towards 0
// close behind land. ground(x, z): the ground's height (m, negative under the sea).
export function exposure(ground, x, z, from) {
    const L = SEA.shore.lee;
    dsincos(from, SC);
    const ux = SC[0], uz = -SC[1];
    let sh = 0;
    for (const r of L.taps) { const s = smooth(L.h[0], L.h[1], ground(x + ux * r, z + uz * r)) * (1 - r / L.reach); if (s > sh) sh = s; }
    return 1 - sh;
}
// The sea at a place: its depth, and what that and the land upwind do to the wind sea (kw) and the swell (ks), and
// how high the breakers stand there (surf). In open deep water: kw = ks = 1, surf = 0.
export const OPEN = { depth: 25, kw: 1, ks: 1, surf: 0 };
export function localSea(S, ground, x, z, o = {}) {
    const H = SEA.shore, depth = -ground(x, z);
    const ew = exposure(ground, x, z, S.from), es = exposure(ground, x, z, S.swellFrom), sh = shoal(S, depth);
    o.depth = depth;
    o.kw = mix(H.lee.min, 1, ew) * sh; o.ks = mix(H.lee.swellMin, 1, es) * sh;
    o.surf = S.surfH * mix(SEA.surf.lee, 1, Math.max(ew, es));
    // (and near a rock the waves are less: the sea never stands through it)
    if (rocks) { const d = rocks(x, z); if (d < ROCK.calm) { const k = calmBy(d); o.kw *= k; o.ks *= k; o.surf *= k; } }
    return o;
}
// the breaker's shape across one wave: v is the phase past the crest (0 at the crest, rising out to sea, 1 back at
// the next crest's front): a long back, a steep front
export const breaker = v => v < 0.5 ? 1 - smooth(0, 0.45, v) : smooth(0.86, 1, v);
// the breakers' height at (x, z) and t, where the sea is `depth` deep and they stand `surf` high (localSea)
export function surfAt(x, z, t, depth, surf) {
    const B = SEA.surf;
    if (surf <= 0 || depth > B.out || depth < -B.up) return 0;
    const w = B.wob;
    dsincos(x * w[1] + z * w[2], SC); let wob = SC[0];
    dsincos(x * w[3] + z * w[4], SC); wob += SC[0];
    const v = fract(depth * B.k + fract(t * B.rate) + w[0] * wob - 0.9);
    return surf * smooth(B.out, B.peak, depth) * smooth(-B.up, B.in, depth) * breaker(v);
}

// The open waves at the world point (x, z) and time t (s), with the wind sea's height scaled by kw and the swell's
// by ks (localSea; 1 in the open sea). Into o:
//   h        the surface's height (m, above the still sea)
//   sx, sz   its slope (dh/dx, dh/dz)
//   vx, vy, vz   the water's own velocity there (the waves' orbital motion, m/s)
//   pinch    how far the waves crowd the surface together there (the crests' sharpness: foam breaks where it is high)
// A trochoid moves its water sideways, so the water over (x, z) rests somewhere near it: found in two steps.
export function waveAt(S, x, z, t, o, kw = 1, ks = 1) {
    let px = x, pz = z, h = 0, sx = 0, sz = 0, vx = 0, vy = 0, vz = 0, pin = 0;
    for (let it = 0; it < 3; it++) {
        let ox = 0, oz = 0;
        h = sx = sz = vx = vy = vz = pin = 0;
        for (let i = 0; i < N; i++) {
            const A = (i < NS ? ks : kw) * S.a[i];
            if (A === 0) continue;
            dsincos(S.k[i] * (S.dx[i] * px + S.dz[i] * pz) - S.om[i] * t + S.ph[i] + S.off[i], SC);
            const s = SC[0], c = SC[1], qa = S.q[i] * A;
            ox -= qa * S.dx[i] * s; oz -= qa * S.dz[i] * s;
            if (it < 2) continue;
            h += A * c;
            sx -= A * S.k[i] * S.dx[i] * s; sz -= A * S.k[i] * S.dz[i] * s;
            vy += A * S.om[i] * s; vx += qa * S.dx[i] * S.om[i] * c; vz += qa * S.dz[i] * S.om[i] * c;
            pin += qa * S.k[i] * c;
        }
        if (it < 2) { px = x - ox; pz = z - oz; }
    }
    o.h = h; o.sx = sx; o.sz = sz; o.vx = vx; o.vy = vy; o.vz = vz; o.pinch = pin;
    return o;
}
// the same from a rest point (no search): where the water resting at (px, pz) is, [x, y, z] (the drawing's vertices)
export function waveFrom(S, px, pz, t, kw = 1, ks = 1) {
    let x = px, y = 0, z = pz;
    for (let i = 0; i < N; i++) {
        const A = (i < NS ? ks : kw) * S.a[i];
        dsincos(S.k[i] * (S.dx[i] * px + S.dz[i] * pz) - S.om[i] * t + S.ph[i] + S.off[i], SC);
        x -= S.q[i] * A * S.dx[i] * SC[0]; z -= S.q[i] * A * S.dz[i] * SC[0]; y += A * SC[1];
    }
    return [x, y, z];
}
// the whole surface at (x, z) and t, as the flight model meets it: the open waves as the place leaves them, and the
// breakers. L: localSea's answer for thereabouts (OPEN for the open sea). Into o as waveAt.
export function seaAt(S, L, x, z, t, o) {
    waveAt(S, x, z, t, o, L.kw, L.ks);
    if (L.surf > 0 && L.depth < SEA.surf.out) o.h += surfAt(x, z, t, L.depth, L.surf);
    return o;
}
// the highest the surface can stand above the still sea in this state (every crest at once, and a breaker)
export function seaTop(S) { let m = S.surfH; for (let i = 0; i < N; i++) m += S.a[i] * (1 + SEA.shore.gain); return m; }
