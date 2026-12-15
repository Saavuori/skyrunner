// JavaScript's number semantics, where the web build's code relies on them, so the C# port computes the same bits.
//   - JS numbers are IEEE doubles and every + - * / rounds once: C# doubles do the same (RyuJIT, Mono and IL2CPP never
//     fuse a multiply and an add unless asked; Burst must run with FloatMode.Strict, see quest/CLAUDE.md).
//   - `x | 0`, `x >>> 0`, Math.imul: ToInt32/ToUint32 wrap modulo 2^32. Where the JS operands are whole numbers inside
//     2^53 this is plain unchecked int/uint arithmetic; ToInt32() below covers doubles that may be out of range.
//   - Math.round rounds half up (towards +∞), not to even as Math.Round does.
using System;

namespace SkyRunner.Core
{
    public static class Js
    {
        const double TWO32 = 4294967296.0;

        /// <summary>ECMAScript ToInt32: truncate, wrap modulo 2^32 into a signed 32-bit integer (NaN and ±∞ give 0).</summary>
        public static int ToInt32(double v)
        {
            if (double.IsNaN(v) || double.IsInfinity(v)) return 0;
            if (v >= -2147483648.0 && v <= 2147483647.0) return (int)v;   // truncates toward zero, as ToInt32 does
            double m = Math.Truncate(v) % TWO32;
            if (m < 0) m += TWO32;
            return unchecked((int)(uint)m);
        }

        /// <summary>ECMAScript ToUint32 (`x >>> 0`).</summary>
        public static uint ToUint32(double v) => unchecked((uint)ToInt32(v));

        /// <summary>Storing into a Uint8Array (ECMAScript ToUint8): truncate, wrap modulo 256.</summary>
        public static byte ToUint8(double v) => unchecked((byte)ToInt32(v));

        /// <summary>Math.round: the nearest whole number, halves towards +∞.</summary>
        public static double Round(double x)
        {
            if (double.IsNaN(x) || double.IsInfinity(x)) return x;
            double r = Math.Floor(x);
            if (x - r >= 0.5) r += 1;
            if (r == 0 && (x < 0 || (x == 0 && double.IsNegative(x)))) return -0.0;   // Math.round(-0.3) is -0
            return r;
        }

        /// <summary>Math.clz32 for a positive int.</summary>
        public static int Clz32(uint x)
        {
            if (x == 0) return 32;
            int n = 0;
            while ((x & 0x80000000u) == 0) { x <<= 1; n++; }
            return n;
        }

        /// <summary>Number.isInteger.</summary>
        public static bool IsInteger(double v) => !double.IsNaN(v) && !double.IsInfinity(v) && Math.Floor(v) == v;

        /// <summary>Math.max of two numbers (NaN if either is NaN; +0 over −0).</summary>
        public static double Max(double a, double b)
        {
            if (double.IsNaN(a) || double.IsNaN(b)) return double.NaN;
            if (a == b) return double.IsNegative(a) ? b : a;
            return a > b ? a : b;
        }

        /// <summary>Math.min of two numbers (NaN if either is NaN; −0 under +0).</summary>
        public static double Min(double a, double b)
        {
            if (double.IsNaN(a) || double.IsNaN(b)) return double.NaN;
            if (a == b) return double.IsNegative(a) ? a : b;
            return a < b ? a : b;
        }
    }
}
