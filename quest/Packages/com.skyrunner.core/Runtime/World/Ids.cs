// A port of src/world/ids.js: the stable string IDs of places (home.island.07, home.strip.easy.03, gen.3.211.340...).
using System;
using System.Collections.Generic;

namespace SkyRunner.Core
{
    /// <summary>What a home-region ID names (ids.js parseHome): kind "island" | "strip" | "islet", n, and j for an islet.</summary>
    public sealed class HomeRef { public string kind; public int n; public int j = -1; }
    /// <summary>What a generated ID names (ids.js parseGen).</summary>
    public sealed class GenRef { public string kind; public int face, x, y; }

    public static class Ids
    {
        public const int LEGACY_EASY = 100;
        public const int GEN_LEVEL = 9;
        static string Pad(int n) => n.ToString().PadLeft(2, '0');
        public static string IslandId(int n) => n >= LEGACY_EASY ? $"home.easy.{Pad(n - LEGACY_EASY)}" : $"home.island.{Pad(n)}";
        public static string StripId(int n) => n >= LEGACY_EASY ? $"home.strip.easy.{Pad(n - LEGACY_EASY)}" : $"home.strip.{Pad(n)}";
        public static string IsletId(int n, int j) => $"home.islet.{Pad(n)}.{j}";
        public static readonly string HOME_STRIP = StripId(0);
        public static string LegacyStrip(double n) => Js.IsInteger(n) && n >= 0 ? StripId((int)n) : null;

        static bool AllDigits(string s, int min) { if (s.Length < min) return false; foreach (char c in s) if (c < '0' || c > '9') return false; return true; }
        // /^\d{2,}$/ and written with exactly two digits or more without a needless leading zero
        static int? Num(string s)
        {
            if (!AllDigits(s, 2)) return null;
            if (s.Length > 9) return null;   // beyond any island number (and int)
            int v = int.Parse(s);
            return Pad(v) == s ? v : (int?)null;
        }
        public static HomeRef ParseHome(string id)
        {
            if (id == null) return null;
            var p = id.Split('.');
            if (p[0] != "home") return null;
            if (p.Length == 3 && (p[1] == "island" || p[1] == "strip")) { var n = Num(p[2]); return n == null || n >= LEGACY_EASY ? null : new HomeRef { kind = p[1], n = n.Value }; }
            if (p.Length == 3 && p[1] == "easy") { var m = Num(p[2]); return m == null ? null : new HomeRef { kind = "island", n = LEGACY_EASY + m.Value }; }
            if (p.Length == 4 && p[1] == "strip" && p[2] == "easy") { var m = Num(p[3]); return m == null ? null : new HomeRef { kind = "strip", n = LEGACY_EASY + m.Value }; }
            if (p.Length == 4 && p[1] == "islet" && (p[3] == "0" || p[3] == "1")) { var n = Num(p[2]); return n == null || n >= LEGACY_EASY ? null : new HomeRef { kind = "islet", n = n.Value, j = p[3][0] - '0' }; }
            return null;
        }
        public static int ReachOf(IEnumerable<string> visited)
        {
            int k = 0;
            if (visited != null) foreach (var id in visited) { var p = ParseHome(id); if (p != null && p.kind == "strip" && p.n < LEGACY_EASY && p.n > k) k = p.n; }
            return k;
        }
        public static string GenPlaceId(int face, int x, int y) => $"gen.{face}.{x}.{y}";
        public static string GenStripId(int face, int x, int y) => $"gen.{face}.{x}.{y}.strip";
        public static GenRef ParseGen(string id)
        {
            if (id == null) return null;
            var p = id.Split('.');
            if (p[0] != "gen" || (p.Length != 4 && !(p.Length == 5 && p[4] == "strip"))) return null;
            int n = 1 << GEN_LEVEL; var v = new int[3];
            for (int i = 0; i < 3; i++) { var s = p[i + 1]; v[i] = s == "0" || (AllDigits(s, 1) && s[0] != '0' && s.Length < 10) ? int.Parse(s) : -1; }
            if (v[0] < 0 || v[0] > 5 || v[1] < 0 || v[1] >= n || v[2] < 0 || v[2] >= n) return null;
            return new GenRef { kind = p.Length == 5 ? "strip" : "place", face = v[0], x = v[1], y = v[2] };
        }
    }
}
