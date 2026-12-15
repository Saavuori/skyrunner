// A port of src/world/dmath.js, bit for bit: the world's deterministic maths (trigonometry, exp/log/pow, integer
// hashes, named random streams, value/gradient noise in 2D and 3D). Every expression keeps the JS operation order, so
// each intermediate rounds exactly as it does there. Pure static functions over doubles and uints, no allocation, no
// managed state beyond static readonly tables: Burst-compilable as they stand (the tables become SharedStatic or
// constant arrays there).
using System;

namespace SkyRunner.Core
{
    public static class DMath
    {
        public const double PI = 3.141592653589793, TAU = 6.283185307179586;

        public static double Clamp(double v, double a, double b) => v < a ? a : v > b ? b : v;
        public static double Smooth(double a, double b, double x) { double t = Clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
        public static double Mix(double a, double b, double t) => a + (b - a) * t;
        public static double Fract(double x) => x - Math.Floor(x);
        public static double Hypot(double x, double y) => Math.Sqrt(x * x + y * y);

        // ---------- trigonometry ----------
        const double P1 = 1.5707963109016418, P2 = 1.5893254712295857e-8, P3 = 6.1232339320535943e-17, P4 = 6.3683170552252827e-25;
        const double TWO_OVER_PI = 0.6366197723675814;
        static readonly double[] INVF = MakeInvf();
        static double[] MakeInvf() { var f = new double[23]; f[0] = 1; for (int n = 1; n <= 22; n++) f[n] = f[n - 1] / n; return f; }
        static readonly double[] S = { -INVF[3], INVF[5], -INVF[7], INVF[9], -INVF[11], INVF[13], -INVF[15], INVF[17], -INVF[19] };
        static readonly double[] C = { -INVF[2], INVF[4], -INVF[6], INVF[8], -INVF[10], INVF[12], -INVF[14], INVF[16], -INVF[18], INVF[20] };
        static double SinPoly(double z) { double z2 = z * z; double p = S[8]; for (int i = 7; i >= 0; i--) p = p * z2 + S[i]; return z + z * z2 * p; }
        static double CosPoly(double z) { double z2 = z * z; double p = C[9]; for (int i = 8; i >= 0; i--) p = p * z2 + C[i]; return 1 + z2 * p; }
        static double Reduce(double x, out double z)
        {
            double k = Math.Floor(x * TWO_OVER_PI + 0.5);
            z = (((x - k * P1) - k * P2) - k * P3) - k * P4;
            return k - 4 * Math.Floor(k / 4);
        }
        public static double Sin(double x)
        {
            if (!(x - x == 0)) return double.NaN;
            double q = Reduce(x, out double z);
            return q == 0 ? SinPoly(z) : q == 1 ? CosPoly(z) : q == 2 ? -SinPoly(z) : -CosPoly(z);
        }
        public static double Cos(double x)
        {
            if (!(x - x == 0)) return double.NaN;
            double q = Reduce(x, out double z);
            return q == 0 ? CosPoly(z) : q == 1 ? -SinPoly(z) : q == 2 ? -CosPoly(z) : SinPoly(z);
        }
        public static double Tan(double x) => Sin(x) / Cos(x);

        const double PIO2_HI = 1.5707963267948966, PIO2_LO = 6.123233995736766e-17, PIO4_HI = 0.7853981633974483, PIO4_LO = 3.061616997868383e-17;
        const double TAN_PI_8 = 0.41421356237309503;
        static readonly double[] ATAN = MakeAtan();
        static double[] MakeAtan() { var a = new double[24]; for (int k = 0; k < 24; k++) a[k] = (k % 2 != 0 ? -1.0 : 1.0) / (2 * k + 1); return a; }
        static double AtanSeries(double t) { double t2 = t * t; double p = ATAN[23]; for (int i = 22; i >= 0; i--) p = p * t2 + ATAN[i]; return t * p; }
        public static double Atan(double x)
        {
            if (double.IsNaN(x)) return double.NaN;
            bool neg = x < 0; double a = neg ? -x : x, r;
            if (a > 1)
            {
                if (double.IsPositiveInfinity(a)) r = PIO2_HI;
                else { double b = 1 / a; r = b > TAN_PI_8 ? (PIO2_HI - PIO4_HI) - (AtanSeries((b - 1) / (b + 1)) + (PIO4_LO - PIO2_LO)) : PIO2_HI - (AtanSeries(b) - PIO2_LO); }
            }
            else r = a > TAN_PI_8 ? PIO4_HI + (AtanSeries((a - 1) / (a + 1)) + PIO4_LO) : AtanSeries(a);
            return neg ? -r : r;
        }
        /// <summary>The angle of (x, y), like Math.atan2(y, x).</summary>
        public static double Atan2(double y, double x)
        {
            if (double.IsNaN(x) || double.IsNaN(y)) return double.NaN;
            if (x > 0) return Atan(y / x);
            if (x < 0) return y >= 0 ? Atan(y / x) + PI : Atan(y / x) - PI;
            return y > 0 ? PIO2_HI : y < 0 ? -PIO2_HI : 0;
        }

        // ---------- exponentials ----------
        const double LN2_1 = 0.69314716756343842, LN2_2 = 1.2996506759677118e-8, LN2_3 = 1.3421276753913791e-16, LOG2E = 1.4426950408889634, SQRT2 = 1.4142135623730951;
        static double Pow2(int k) => BitConverter.Int64BitsToDouble((long)(k + 1023) << 52);
        public static double Ldexp(double x, int k)
        {
            while (k > 1023) { x *= Pow2(1023); k -= 1023; }
            while (k < -1022) { x *= Pow2(-1022); k += 1022; }
            return x * Pow2(k);
        }
        public static double Exp(double x)
        {
            if (double.IsNaN(x)) return double.NaN;
            if (x > 709.782712893384) return double.PositiveInfinity;
            if (x < -745.1332191019412) return 0;
            double k = Math.Floor(x * LOG2E + 0.5), r = ((x - k * LN2_1) - k * LN2_2) - k * LN2_3;
            double p = INVF[16]; for (int i = 15; i >= 0; i--) p = p * r + INVF[i];
            return Ldexp(p, (int)k);
        }
        static readonly double[] LOGS = MakeLogs();
        static double[] MakeLogs() { var a = new double[13]; for (int k = 0; k < 13; k++) a[k] = 1.0 / (2 * k + 1); return a; }
        public static double Log(double x)
        {
            if (double.IsNaN(x) || x < 0) return double.NaN;
            if (x == 0) return double.NegativeInfinity;
            if (double.IsPositiveInfinity(x)) return double.PositiveInfinity;
            int e = 0;
            if (x < 2.2250738585072014e-308) { x *= 18014398509481984; e = -54; }
            long bits = BitConverter.DoubleToInt64Bits(x);
            uint hi = (uint)((ulong)bits >> 32);
            e += (int)(hi >> 20) - 1023;
            bits = ((long)((hi & 0x000fffffu) | 0x3ff00000u) << 32) | (bits & 0xffffffffL);
            double m = BitConverter.Int64BitsToDouble(bits);
            if (m > SQRT2) { m *= 0.5; e += 1; }
            double s = (m - 1) / (m + 1), s2 = s * s;
            double p = LOGS[12]; for (int i = 11; i >= 0; i--) p = p * s2 + LOGS[i];
            double lm = 2 * s * p;
            return e * LN2_1 + (lm + e * LN2_2 + e * LN2_3);
        }
        public static double Pow(double x, double y)
        {
            if (y == 0) return 1;
            if (double.IsNaN(x) || double.IsNaN(y)) return double.NaN;
            if (Js.IsInteger(y) && Math.Abs(y) <= 64)
            {
                double r = 1, b = x; int n = (int)Math.Abs(y);
                while (n > 0) { if ((n & 1) != 0) r *= b; b *= b; n = n / 2; }
                return y < 0 ? 1 / r : r;
            }
            if (x == 0) return y > 0 ? 0 : double.PositiveInfinity;
            if (x < 0)
            {
                if (!Js.IsInteger(y)) return double.NaN;
                double v = Exp(y * Log(-x));
                return y % 2 == 0 ? v : -v;
            }
            return Exp(y * Log(x));
        }

        // ---------- integer hashing ----------
        public static uint Mix32(uint h)
        {
            unchecked
            {
                h ^= h >> 16; h *= 0x7feb352d;
                h ^= h >> 15; h *= 0x846ca68b;
                h ^= h >> 16;
                return h;
            }
        }
        public static uint Hash2(int x, int y, uint seed = 0)
        {
            unchecked
            {
                uint h = Mix32(seed ^ 0x9e3779b9);
                h = Mix32(h ^ (uint)(x * 0x27d4eb2d));
                return Mix32(h ^ (uint)(y * 0x165667b1));
            }
        }
        public static uint Hash3(int x, int y, int z, uint seed = 0) => Mix32(Hash2(x, y, seed) ^ unchecked((uint)(z * 0x2545f491)));
        /// <summary>A string's UTF-16 code units to 32 bits: FNV-1a, then the mix.</summary>
        public static uint HashStr(string s, uint seed = 0)
        {
            unchecked
            {
                uint h = 0x811c9dc5 ^ seed;
                for (int i = 0; i < s.Length; i++) h = (h ^ s[i]) * 0x01000193;
                return Mix32(h);
            }
        }
        /// <summary>A whole number up to 2^53 (an encoded tile ID) to 32 bits.</summary>
        public static uint HashNum(double n, uint seed = 0)
        {
            double lo = n % 4294967296.0, hi = Math.Floor(n / 4294967296.0);
            return Mix32(Hash2(unchecked((int)Js.ToUint32(lo)), unchecked((int)Js.ToUint32(hi)), seed) ^ 0x68e31da4);
        }
        public static double U01(uint h) => h / 4294967296.0;

        // ---------- noise ----------
        static double Fade(double t) => t * t * t * (t * (t * 6 - 15) + 10);
        static int I(double v) => Js.ToInt32(v);
        public static double VNoise(double x, double y, uint seed = 0)
        {
            double xi = Math.Floor(x), yi = Math.Floor(y), u = Fade(x - xi), v = Fade(y - yi);
            double a = U01(Hash2(I(xi), I(yi), seed)), b = U01(Hash2(I(xi + 1), I(yi), seed)), c = U01(Hash2(I(xi), I(yi + 1), seed)), d = U01(Hash2(I(xi + 1), I(yi + 1), seed));
            return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
        }
        const double R2 = 0.7071067811865476;   // Math.SQRT1_2
        static readonly double[] GX = { 1, -1, 0, 0, R2, -R2, R2, -R2 }, GY = { 0, 0, 1, -1, R2, R2, -R2, -R2 };
        static double G2(double xi, double yi, int i, int j, double dx, double dy, uint seed) { uint h = Hash2(I(xi + i), I(yi + j), seed) & 7; return GX[h] * dx + GY[h] * dy; }
        public static double GNoise(double x, double y, uint seed = 0)
        {
            double xi = Math.Floor(x), yi = Math.Floor(y), fx = x - xi, fy = y - yi, u = Fade(fx), v = Fade(fy);
            double a = G2(xi, yi, 0, 0, fx, fy, seed), b = G2(xi, yi, 1, 0, fx - 1, fy, seed), c = G2(xi, yi, 0, 1, fx, fy - 1, seed), d = G2(xi, yi, 1, 1, fx - 1, fy - 1, seed);
            return (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * 1.4142135623730951;
        }
        static uint OctaveSeed(uint seed, int i) => unchecked(seed + (uint)(i * 0x632be5ab));
        /// <summary>fbm(gnoise, x, y, { octaves, lacunarity, gain, seed }).</summary>
        public static double FbmG(double x, double y, int octaves = 4, double lacunarity = 2.03, double gain = 0.5, uint seed = 0)
        {
            double a = 1, s = 0, t = 0, f = 1;
            for (int i = 0; i < octaves; i++) { s += GNoise(x * f, y * f, OctaveSeed(seed, i)) * a; t += a; a *= gain; f *= lacunarity; }
            return s / t;
        }
        /// <summary>fbm(vnoise, x, y, { octaves, lacunarity, gain, seed }).</summary>
        public static double FbmV(double x, double y, int octaves = 4, double lacunarity = 2.03, double gain = 0.5, uint seed = 0)
        {
            double a = 1, s = 0, t = 0, f = 1;
            for (int i = 0; i < octaves; i++) { s += VNoise(x * f, y * f, OctaveSeed(seed, i)) * a; t += a; a *= gain; f *= lacunarity; }
            return s / t;
        }
        public static void Warp(double x, double y, double amp, double scale, uint seed, int octaves, out double wx, out double wy)
        {
            wx = x + amp * FbmG(x / scale, y / scale, octaves, 2.03, 0.5, seed);
            wy = y + amp * FbmG(x / scale + 31.7, y / scale - 17.3, octaves, 2.03, 0.5, seed ^ 0x2f6b9d3);
        }

        // ---------- the home archipelago's noise ----------
        static double LegacyHash(double x, double y) { double n = Sin(x * 127.1 + y * 311.7) * 43758.5453; return n - Math.Floor(n); }
        public static double LegacyNoise(double x, double y)
        {
            double xi = Math.Floor(x), yi = Math.Floor(y), xf = x - xi, yf = y - yi;
            double u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
            double a = LegacyHash(xi, yi), b = LegacyHash(xi + 1, yi), c = LegacyHash(xi, yi + 1), d = LegacyHash(xi + 1, yi + 1);
            return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
        }
        public static double LegacyFbm(double x, double y) { double a = 1, s = 0, t = 0, f = 1; for (int i = 0; i < 4; i++) { s += LegacyNoise(x * f, y * f) * a; t += a; a *= 0.5; f *= 2.03; } return s / t; }

        // ---------- noise in three dimensions ----------
        static readonly int[] G3 = { 1, 1, 0, -1, 1, 0, 1, -1, 0, -1, -1, 0, 1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0, -1, 0, 1, 1, 0, -1, 1, 0, 1, -1, 0, -1, -1, 1, 1, 0, 0, -1, 1, -1, 1, 0, 0, -1, -1 };
        const int GA = 0x27d4eb2d, GB = 0x165667b1, GC = 0x2545f491;
        static double Grad3(uint s0, int X, int Y, int Z, double dx, double dy, double dz)
        {
            int h = (int)(Mix32(unchecked(s0 + (uint)X + (uint)Y + (uint)Z)) & 15) * 3;
            return G3[h] * dx + G3[h + 1] * dy + G3[h + 2] * dz;
        }
        public static double GNoise3(double x, double y, double z, uint seed = 0)
        {
            double xi = Math.Floor(x), yi = Math.Floor(y), zi = Math.Floor(z), fx = x - xi, fy = y - yi, fz = z - zi;
            double u = Fade(fx), v = Fade(fy), w = Fade(fz);
            uint s0 = Mix32(seed ^ 0x9e3779b9);
            int X0, Y0, Z0, X1, Y1, Z1;
            unchecked { X0 = I(xi) * GA; Y0 = I(yi) * GB; Z0 = I(zi) * GC; X1 = X0 + GA; Y1 = Y0 + GB; Z1 = Z0 + GC; }
            double a = Grad3(s0, X0, Y0, Z0, fx, fy, fz), b = Grad3(s0, X1, Y0, Z0, fx - 1, fy, fz), c = Grad3(s0, X0, Y1, Z0, fx, fy - 1, fz), d = Grad3(s0, X1, Y1, Z0, fx - 1, fy - 1, fz);
            double e = Grad3(s0, X0, Y0, Z1, fx, fy, fz - 1), f = Grad3(s0, X1, Y0, Z1, fx - 1, fy, fz - 1), h = Grad3(s0, X0, Y1, Z1, fx, fy - 1, fz - 1), k = Grad3(s0, X1, Y1, Z1, fx - 1, fy - 1, fz - 1);
            double lo = a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v, hi = e + (f - e) * u + (h - e) * v + (e - f - h + k) * u * v;
            return lo + (hi - lo) * w;
        }
        public static double Fbm3(double x, double y, double z, in Octaves o)
        {
            double a = 1, s = 0, t = 0, f = 1;
            for (int i = 0; i < o.octaves; i++) { s += GNoise3(x * f, y * f, z * f, OctaveSeed(o.seed, i)) * a; t += a; a *= o.gain; f *= o.lacunarity; }
            return s / t;
        }
        public static double Ridged3(double x, double y, double z, in Octaves o)
        {
            double a = 1, s = 0, t = 0, f = 1, wgt = 1;
            for (int i = 0; i < o.octaves; i++)
            {
                double n = GNoise3(x * f, y * f, z * f, OctaveSeed(o.seed, i));
                n = 1 - (n < 0 ? -n : n); n *= n;
                s += n * a * wgt; t += a;
                wgt = Clamp(n * 1.6, 0, 1);
                a *= o.gain; f *= o.lacunarity;
            }
            return s / t;
        }
    }

    /// <summary>The options of a fractal sum ({ octaves, lacunarity, gain, seed } in dmath.js), with its defaults.</summary>
    public readonly struct Octaves
    {
        public readonly int octaves; public readonly double lacunarity, gain; public readonly uint seed;
        public Octaves(int octaves, uint seed, double gain = 0.5, double lacunarity = 2.03) { this.octaves = octaves; this.seed = seed; this.gain = gain; this.lacunarity = lacunarity; }
    }

    /// <summary>mulberry32 (dmath.js rng): the generator the home archipelago has always been made with.</summary>
    public sealed class Mulberry32
    {
        int s;
        public Mulberry32(double seed) { s = Js.ToInt32(seed); }
        public double Next()
        {
            unchecked
            {
                s = s + 0x6D2B79F5;
                int t = (int)((uint)s ^ ((uint)s >> 15)) * (1 | s);
                t = (t + (int)((uint)t ^ ((uint)t >> 7)) * (61 | t)) ^ t;
                return (uint)(t ^ (int)((uint)t >> 14)) / 4294967296.0;
            }
        }
    }

    /// <summary>sfc32 (dmath.js sfc32): Next() in [0, 1), U32(), Int(n), Range(lo, hi).</summary>
    public sealed class Sfc32
    {
        uint a, b, c, d;
        public Sfc32(uint a, uint b, uint c, uint d) { this.a = a; this.b = b; this.c = c; this.d = d; for (int i = 0; i < 12; i++) U32(); }
        public uint U32()
        {
            unchecked
            {
                uint t = a + b + d;
                d = d + 1; a = b ^ (b >> 9); b = c + (c << 3); c = (c << 21) | (c >> 11); c = c + t;
                return t;
            }
        }
        public double Next() => U32() / 4294967296.0;
        public int Int(int n) => (int)Math.Floor(Next() * n);
        public double Range(double lo, double hi) => lo + (hi - lo) * Next();

        /// <summary>A named random stream (dmath.js stream) for a tile's packed ID.</summary>
        public static Sfc32 Stream(uint worldSeed, int generatorVersion, double tileId, string name) => FromHash(HashName(StreamBase(worldSeed, generatorVersion, tileId, null), name));
        /// <summary>A named random stream for a string ID ("f/l/x/y", "planet", ...).</summary>
        public static Sfc32 Stream(uint worldSeed, int generatorVersion, string tileId, string name) => FromHash(HashName(StreamBase(worldSeed, generatorVersion, 0, tileId), name));
        static uint StreamBase(uint worldSeed, int gv, double num, string str)
        {
            uint h = DMath.Mix32(worldSeed ^ 0x5bd1e995);
            h = DMath.Mix32(h ^ unchecked((uint)(gv * unchecked((int)0x9e3779b1))));
            return str == null ? DMath.HashNum(num, h) : DMath.HashStr(str, h);
        }
        static uint HashName(uint h, string name) => DMath.HashStr(name, h);
        static Sfc32 FromHash(uint h) => new Sfc32(DMath.Mix32(h ^ 0x01234567), DMath.Mix32(h ^ 0x89abcdef), DMath.Mix32(h ^ 0xfedcba98), DMath.Mix32(h ^ 0x76543210));
    }
}
