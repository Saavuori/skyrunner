// ---------- deterministic maths: the same bits in every JavaScript engine ----------
// Anything that decides geography, IDs, placement or physics is computed here, from + - * /, Math.imul, Math.floor,
// Math.sqrt (IEEE-exact), comparisons and bit operations only. Math.sin, Math.exp, Math.pow and the like are not
// specified to the last bit, so they may differ between engines; these replacements are accurate to about one unit
// in the last place, and, above all, identical everywhere. (JavaScript never fuses a multiply and an add, so the
// same expression always rounds the same way.) Pure: no imports, no state, so Node and the tests can load it as is.
// tests/flight.test.js checks every function against stored values (tests/fixtures/determinism.json), in Node and in
// the browser, and a lint-style test keeps Math.sin and friends out of the generation modules (docs/ARCHITECTURE.md).

export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const mix = (a, b, t) => a + (b - a) * t;
export const fract = x => x - Math.floor(x);
export const PI = 3.141592653589793, TAU = 6.283185307179586;
export const hypot = (x, y) => Math.sqrt(x * x + y * y);

// ---------- trigonometry ----------
// the argument is brought into [-π/4, π/4] by a multiple of π/2, split into four 26-bit parts so that each product
// k × part is exact for |k| < 2^27 (|x| up to about 2e8); then a Taylor series that is exact to the last bit there
const P1 = 1.5707963109016418, P2 = 1.5893254712295857e-8, P3 = 6.1232339320535943e-17, P4 = 6.3683170552252827e-25;
const TWO_OVER_PI = 0.6366197723675814;
// 1/n! for the series, by plain division (the same everywhere)
const INVF = (() => { const f = [1]; for (let n = 1; n <= 22; n++) f[n] = f[n - 1] / n; return f; })();
const S = [-INVF[3], INVF[5], -INVF[7], INVF[9], -INVF[11], INVF[13], -INVF[15], INVF[17], -INVF[19]];
const C = [-INVF[2], INVF[4], -INVF[6], INVF[8], -INVF[10], INVF[12], -INVF[14], INVF[16], -INVF[18], INVF[20]];
function sinPoly(z) { const z2 = z * z; let p = S[8]; for (let i = 7; i >= 0; i--) p = p * z2 + S[i]; return z + z * z2 * p; }
function cosPoly(z) { const z2 = z * z; let p = C[9]; for (let i = 8; i >= 0; i--) p = p * z2 + C[i]; return 1 + z2 * p; }
// k and the reduced argument z, with x = k·π/2 + z
function reduce(x) {
    const k = Math.floor(x * TWO_OVER_PI + 0.5);
    return [k - 4 * Math.floor(k / 4), (((x - k * P1) - k * P2) - k * P3) - k * P4];
}
export function dsin(x) {
    if (!(x - x === 0)) return NaN;   // ±Infinity, NaN
    const [q, z] = reduce(x);
    return q === 0 ? sinPoly(z) : q === 1 ? cosPoly(z) : q === 2 ? -sinPoly(z) : -cosPoly(z);
}
export function dcos(x) {
    if (!(x - x === 0)) return NaN;
    const [q, z] = reduce(x);
    return q === 0 ? cosPoly(z) : q === 1 ? -sinPoly(z) : q === 2 ? -cosPoly(z) : sinPoly(z);
}
// sine and cosine at once into out[0], out[1]: the same values as dsin and dcos, one reduction, nothing allocated
// (the sea's waves, world/waves.js, which the physics samples many times a step)
export function dsincos(x, out) {
    if (!(x - x === 0)) { out[0] = out[1] = NaN; return out; }
    const k0 = Math.floor(x * TWO_OVER_PI + 0.5), q = k0 - 4 * Math.floor(k0 / 4), z = (((x - k0 * P1) - k0 * P2) - k0 * P3) - k0 * P4;
    const s = sinPoly(z), c = cosPoly(z);
    if (q === 0) { out[0] = s; out[1] = c; } else if (q === 1) { out[0] = c; out[1] = -s; } else if (q === 2) { out[0] = -s; out[1] = -c; } else { out[0] = -c; out[1] = s; }
    return out;
}
export const dtan = x => dsin(x) / dcos(x);
// arctangent: |x| > 1 folds to π/2 − atan(1/x), above tan(π/8) to π/4 + atan((x−1)/(x+1)), then a series
const PIO2_HI = 1.5707963267948966, PIO2_LO = 6.123233995736766e-17, PIO4_HI = 0.7853981633974483, PIO4_LO = 3.061616997868383e-17;
const TAN_PI_8 = 0.41421356237309503;
const ATAN = (() => { const a = []; for (let k = 0; k < 24; k++) a.push((k % 2 ? -1 : 1) / (2 * k + 1)); return a; })();
function atanSeries(t) { const t2 = t * t; let p = ATAN[23]; for (let i = 22; i >= 0; i--) p = p * t2 + ATAN[i]; return t * p; }
export function datan(x) {
    if (x !== x) return NaN;
    const neg = x < 0; let a = neg ? -x : x, r;
    if (a > 1) {
        if (a === Infinity) r = PIO2_HI;
        else { const b = 1 / a; r = b > TAN_PI_8 ? (PIO2_HI - PIO4_HI) - (atanSeries((b - 1) / (b + 1)) + (PIO4_LO - PIO2_LO)) : PIO2_HI - (atanSeries(b) - PIO2_LO); }
    } else r = a > TAN_PI_8 ? PIO4_HI + (atanSeries((a - 1) / (a + 1)) + PIO4_LO) : atanSeries(a);
    return neg ? -r : r;
}
// the angle of (x, y), like Math.atan2(y, x)
export function datan2(y, x) {
    if (x !== x || y !== y) return NaN;
    if (x > 0) return datan(y / x);
    if (x < 0) return y >= 0 ? datan(y / x) + PI : datan(y / x) - PI;
    return y > 0 ? PIO2_HI : y < 0 ? -PIO2_HI : 0;
}

// ---------- exponentials ----------
const LN2_1 = 0.69314716756343842, LN2_2 = 1.2996506759677118e-8, LN2_3 = 1.3421276753913791e-16, LOG2E = 1.4426950408889634, SQRT2 = 1.4142135623730951;
const DV = new DataView(new ArrayBuffer(8));
// 2^k for a whole k in [-1022, 1023], built from its bits
function pow2(k) { DV.setUint32(0, 0, true); DV.setUint32(4, (k + 1023) * 1048576, true); return DV.getFloat64(0, true); }
export function ldexp(x, k) {
    while (k > 1023) { x *= pow2(1023); k -= 1023; }
    while (k < -1022) { x *= pow2(-1022); k += 1022; }
    return x * pow2(k);
}
export function dexp(x) {
    if (x !== x) return NaN;
    if (x > 709.782712893384) return Infinity;
    if (x < -745.1332191019412) return 0;
    const k = Math.floor(x * LOG2E + 0.5), r = ((x - k * LN2_1) - k * LN2_2) - k * LN2_3;
    let p = INVF[16]; for (let i = 15; i >= 0; i--) p = p * r + INVF[i];
    return ldexp(p, k);
}
const LOGS = (() => { const a = []; for (let k = 0; k < 13; k++) a.push(1 / (2 * k + 1)); return a; })();
export function dlog(x) {
    if (x !== x || x < 0) return NaN;
    if (x === 0) return -Infinity;
    if (x === Infinity) return Infinity;
    let e = 0;
    if (x < 2.2250738585072014e-308) { x *= 18014398509481984; e = -54; }   // subnormal: scale by 2^54 first
    DV.setFloat64(0, x, true);
    const hi = DV.getUint32(4, true);
    e += (hi >>> 20) - 1023;
    DV.setUint32(4, (hi & 0x000fffff) | 0x3ff00000, true);
    let m = DV.getFloat64(0, true);   // in [1, 2)
    if (m > SQRT2) { m *= 0.5; e += 1; }
    const s = (m - 1) / (m + 1), s2 = s * s;
    let p = LOGS[12]; for (let i = 11; i >= 0; i--) p = p * s2 + LOGS[i];
    const lm = 2 * s * p;
    return e * LN2_1 + (lm + e * LN2_2 + e * LN2_3);
}
// x to the power y; whole powers by repeated squaring, the rest as exp(y·log x)
export function dpow(x, y) {
    if (y === 0) return 1;
    if (x !== x || y !== y) return NaN;
    if (Number.isInteger(y) && Math.abs(y) <= 64) {
        let r = 1, b = x, n = Math.abs(y);
        while (n > 0) { if (n & 1) r *= b; b *= b; n = Math.floor(n / 2); }
        return y < 0 ? 1 / r : r;
    }
    if (x === 0) return y > 0 ? 0 : Infinity;
    if (x < 0) {
        if (!Number.isInteger(y)) return NaN;
        const v = dexp(y * dlog(-x));
        return y % 2 === 0 ? v : -v;
    }
    return dexp(y * dlog(x));
}

// ---------- integer hashing ----------
// a 32-bit finaliser (the "lowbias32" mix): every input bit reaches every output bit
export function mix32(h) {
    h ^= h >>> 16; h = Math.imul(h, 0x7feb352d);
    h ^= h >>> 15; h = Math.imul(h, 0x846ca68b);
    h ^= h >>> 16;
    return h >>> 0;
}
// whole coordinates (each taken as a 32-bit integer) and a seed to 32 bits
export function hash2(x, y, seed = 0) {
    let h = mix32((seed ^ 0x9e3779b9) >>> 0);
    h = mix32((h ^ Math.imul(x | 0, 0x27d4eb2d)) >>> 0);
    return mix32((h ^ Math.imul(y | 0, 0x165667b1)) >>> 0);
}
export function hash3(x, y, z, seed = 0) { return mix32((hash2(x, y, seed) ^ Math.imul(z | 0, 0x2545f491)) >>> 0); }
// a string (its UTF-16 code units) to 32 bits: FNV-1a, then the mix
export function hashStr(s, seed = 0) {
    let h = (0x811c9dc5 ^ seed) >>> 0;
    for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193) >>> 0;
    return mix32(h);
}
// a whole number up to 2^53 (an encoded tile ID) to 32 bits
export function hashNum(n, seed = 0) {
    const lo = n % 4294967296, hi = Math.floor(n / 4294967296);
    return mix32((hash2(lo >>> 0, hi >>> 0, seed) ^ 0x68e31da4) >>> 0);
}
export const u01 = h => (h >>> 0) / 4294967296;

// ---------- random sequences ----------
// mulberry32: the generator the game has always used (its seeds keep the home archipelago where it was)
export const rng = seed => () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
// sfc32 over four 32-bit words: r() is in [0, 1); r.u32() a whole 32-bit number; r.int(n) in 0..n-1; r.range(a, b)
export function sfc32(a, b, c, d) {
    const u32 = () => {
        const t = (((a + b) | 0) + d) | 0;
        d = (d + 1) | 0; a = b ^ (b >>> 9); b = (c + (c << 3)) | 0; c = (c << 21) | (c >>> 11); c = (c + t) | 0;
        return t >>> 0;
    };
    for (let i = 0; i < 12; i++) u32();
    const r = () => u32() / 4294967296;
    r.u32 = u32;
    r.int = n => Math.floor(r() * n);
    r.range = (lo, hi) => lo + (hi - lo) * r();
    return r;
}
// A named random stream: everything generated for a tile draws from its own stream, keyed by the world's seed, the
// generator's version, the tile (an encoded number or a string ID) and the stream's name ("terrain", "vegetation",
// "airfields"...). Streams never share state, so adding one, or drawing more from one, never shifts another.
export function stream(worldSeed, generatorVersion, tileId, name) {
    let h = mix32((worldSeed ^ 0x5bd1e995) >>> 0);
    h = mix32((h ^ Math.imul(generatorVersion | 0, 0x9e3779b1)) >>> 0);
    h = typeof tileId === "number" ? hashNum(tileId, h) : hashStr(String(tileId), h);
    h = hashStr(String(name), h);
    return sfc32(mix32(h ^ 0x01234567), mix32(h ^ 0x89abcdef), mix32(h ^ 0xfedcba98), mix32(h ^ 0x76543210));
}

// ---------- noise ----------
// value noise on the integer lattice, smooth (C2) between: in [0, 1)
const fade = t => t * t * t * (t * (t * 6 - 15) + 10);
export function vnoise(x, y, seed = 0) {
    const xi = Math.floor(x), yi = Math.floor(y), u = fade(x - xi), v = fade(y - yi);
    const a = u01(hash2(xi, yi, seed)), b = u01(hash2(xi + 1, yi, seed)), c = u01(hash2(xi, yi + 1, seed)), d = u01(hash2(xi + 1, yi + 1, seed));
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
// gradient (Perlin-style) noise: in about [-1, 1], zero on the lattice; eight gradient directions
const R2 = Math.SQRT1_2;
const GX = [1, -1, 0, 0, R2, -R2, R2, -R2], GY = [0, 0, 1, -1, R2, R2, -R2, -R2];
export function gnoise(x, y, seed = 0) {
    const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = fade(fx), v = fade(fy);
    const g = (i, j, dx, dy) => { const h = hash2(xi + i, yi + j, seed) & 7; return GX[h] * dx + GY[h] * dy; };
    const a = g(0, 0, fx, fy), b = g(1, 0, fx - 1, fy), c = g(0, 1, fx, fy - 1), d = g(1, 1, fx - 1, fy - 1);
    return (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * 1.4142135623730951;
}
// fractal sums of a noise: octaves, each `lacunarity` times finer and `gain` times weaker, each with its own seed;
// normalised so the result keeps the noise's range
export function fbm(fn, x, y, { octaves = 4, lacunarity = 2.03, gain = 0.5, seed = 0 } = {}) {
    let a = 1, s = 0, t = 0, f = 1;
    for (let i = 0; i < octaves; i++) { s += fn(x * f, y * f, (seed + Math.imul(i, 0x632be5ab)) >>> 0) * a; t += a; a *= gain; f *= lacunarity; }
    return s / t;
}
// domain warp: (x, y) pushed by up to `amp` along two fields of gradient noise `scale` across
export function warp(x, y, { amp = 1, scale = 1, seed = 0, octaves = 3 } = {}) {
    const o = { octaves, seed };
    return [x + amp * fbm(gnoise, x / scale, y / scale, o), y + amp * fbm(gnoise, x / scale + 31.7, y / scale - 17.3, { octaves, seed: seed ^ 0x2f6b9d3 })];
}

// ---------- the home archipelago's noise ----------
// The fields the game has always shaped its islands with: a lattice hash from sin(x·127.1 + y·311.7) × 43758.5453,
// smoothed between. Computed with dsin they are the same everywhere, and within a few parts in 10^11 of what
// Math.sin gave, so the islands keep their shape. New terrain uses the integer-hashed noise above instead.
function legacyHash(x, y) { const n = dsin(x * 127.1 + y * 311.7) * 43758.5453; return n - Math.floor(n); }
export function legacyNoise(x, y) {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const a = legacyHash(xi, yi), b = legacyHash(xi + 1, yi), c = legacyHash(xi, yi + 1), d = legacyHash(xi + 1, yi + 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function legacyFbm(x, y) { let a = 1, s = 0, t = 0, f = 1; for (let i = 0; i < 4; i++) { s += legacyNoise(x * f, y * f) * a; t += a; a *= 0.5; f *= 2.03; } return s / t; }

// ---------- noise in three dimensions ----------
// The planet's fields (world/geo.js, world/climate.js) are sampled on the unit sphere through 3D noise, so they have
// no seams where the cube's faces meet. Gradient noise on the integer lattice (Perlin's twelve edge directions, four
// repeated to make sixteen), quintic fade: in about [-1, 1], zero on the lattice.
const G3 = [1, 1, 0, -1, 1, 0, 1, -1, 0, -1, -1, 0, 1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0, -1, 0, 1, 1, 0, -1, 1, 0, 1, -1, 0, -1, -1, 1, 1, 0, 0, -1, 1, -1, 1, 0, 0, -1, -1];
// The lattice hash is lighter than hash3 (one finaliser over a sum of products): it is called eight times a sample.
const GA = 0x27d4eb2d, GB = 0x165667b1, GC = 0x2545f491;
function grad3(s0, X, Y, Z, dx, dy, dz) {
    const h = (mix32((s0 + X + Y + Z) >>> 0) & 15) * 3;
    return G3[h] * dx + G3[h + 1] * dy + G3[h + 2] * dz;
}
export function gnoise3(x, y, z, seed = 0) {
    const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), fx = x - xi, fy = y - yi, fz = z - zi;
    const u = fade(fx), v = fade(fy), w = fade(fz), s0 = mix32((seed ^ 0x9e3779b9) >>> 0);
    const X0 = Math.imul(xi, GA), Y0 = Math.imul(yi, GB), Z0 = Math.imul(zi, GC), X1 = X0 + GA | 0, Y1 = Y0 + GB | 0, Z1 = Z0 + GC | 0;
    const a = grad3(s0, X0, Y0, Z0, fx, fy, fz), b = grad3(s0, X1, Y0, Z0, fx - 1, fy, fz), c = grad3(s0, X0, Y1, Z0, fx, fy - 1, fz), d = grad3(s0, X1, Y1, Z0, fx - 1, fy - 1, fz);
    const e = grad3(s0, X0, Y0, Z1, fx, fy, fz - 1), f = grad3(s0, X1, Y0, Z1, fx - 1, fy, fz - 1), h = grad3(s0, X0, Y1, Z1, fx, fy - 1, fz - 1), k = grad3(s0, X1, Y1, Z1, fx - 1, fy - 1, fz - 1);
    const lo = a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v, hi = e + (f - e) * u + (h - e) * v + (e - f - h + k) * u * v;
    return lo + (hi - lo) * w;
}
// fractal sum of gnoise3, as fbm: octaves `lacunarity` times finer and `gain` times weaker, each with its own seed,
// normalised to the noise's range
export function fbm3(x, y, z, { octaves = 4, lacunarity = 2.03, gain = 0.5, seed = 0 } = {}) {
    let a = 1, s = 0, t = 0, f = 1;
    for (let i = 0; i < octaves; i++) { s += gnoise3(x * f, y * f, z * f, (seed + Math.imul(i, 0x632be5ab)) >>> 0) * a; t += a; a *= gain; f *= lacunarity; }
    return s / t;
}
// ridged fractal sum: each octave folded to a crest, (1 − |n|)², and weighted by the octave above it, so the crests
// join into chains and the valleys between stay smooth. In [0, 1].
export function ridged3(x, y, z, { octaves = 4, lacunarity = 2.03, gain = 0.5, seed = 0 } = {}) {
    let a = 1, s = 0, t = 0, f = 1, wgt = 1;
    for (let i = 0; i < octaves; i++) {
        let n = gnoise3(x * f, y * f, z * f, (seed + Math.imul(i, 0x632be5ab)) >>> 0);
        n = 1 - (n < 0 ? -n : n); n *= n;
        s += n * a * wgt; t += a;
        wgt = clamp(n * 1.6, 0, 1);
        a *= gain; f *= lacunarity;
    }
    return s / t;
}
