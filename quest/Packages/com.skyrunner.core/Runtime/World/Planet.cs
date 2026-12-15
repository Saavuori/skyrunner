// A port of src/world/planet.js: the world's identity, cube-sphere tiles and their IDs, and the flat local frames.
using System;

namespace SkyRunner.Core
{
    /// <summary>A double-precision 3-vector (a unit direction on the planet, mostly). Plain struct: no allocation.</summary>
    public struct D3
    {
        public double x, y, z;
        public D3(double x, double y, double z) { this.x = x; this.y = y; this.z = z; }
        public double this[int i] => i == 0 ? x : i == 1 ? y : z;
        public override string ToString() => $"[{x}, {y}, {z}]";
    }

    /// <summary>A tile: face 0-5, level 0-22, x and y in 0 .. 2^level − 1.</summary>
    public struct Tile : IEquatable<Tile>
    {
        public int face, level, x, y;
        public Tile(int face, int level, int x, int y) { this.face = face; this.level = level; this.x = x; this.y = y; }
        public bool Equals(Tile o) => face == o.face && level == o.level && x == o.x && y == o.y;
        public override bool Equals(object o) => o is Tile t && Equals(t);
        public override int GetHashCode() => ((face * 32 + level) * 486187739 + y) * 486187739 + x;
        public string Key => $"{face}/{level}/{x}/{y}";
        public override string ToString() => Key;
    }

    public static class Planet
    {
        static readonly JsonNode W = SkyData.Module("world");
        public static readonly uint WORLD_SEED = Js.ToUint32(W["WORLD"]["seed"].D);
        public static readonly int GENERATOR_VERSION = W["WORLD"]["generatorVersion"].I, DEFINITION_VERSION = W["WORLD"]["definitionVersion"].I;
        public static readonly string WORLD_ID = "local-" + WORLD_SEED.ToString("x8");
        public static readonly double RADIUS = W["WORLD"]["radius"].D;
        public static readonly int LEVEL_FACE = W["LEVELS"]["face"].I, LEVEL_MACRO = W["LEVELS"]["macro"].I, LEVEL_REGION = W["LEVELS"]["region"].I,
            LEVEL_TERRAIN = W["LEVELS"]["terrain"].I, LEVEL_DETAIL = W["LEVELS"]["detail"].I, MAX_LEVEL = W["LEVELS"]["max"].I;
        public static readonly Tile HOME_TILE = new Tile(W["HOME"]["tile"]["face"].I, W["HOME"]["tile"]["level"].I, W["HOME"]["tile"]["x"].I, W["HOME"]["tile"]["y"].I);

        public static Sfc32 WorldStream(double tileId, string name) => Sfc32.Stream(WORLD_SEED, GENERATOR_VERSION, tileId, name);
        public static Sfc32 WorldStream(string tileId, string name) => Sfc32.Stream(WORLD_SEED, GENERATOR_VERSION, tileId, name);

        // ---------- cube faces: normal n, r (x grows), u (y grows) ----------
        static readonly int[][] FN = { new[] { 1, 0, 0 }, new[] { -1, 0, 0 }, new[] { 0, 1, 0 }, new[] { 0, -1, 0 }, new[] { 0, 0, 1 }, new[] { 0, 0, -1 } };
        static readonly int[][] FR = { new[] { 0, 0, -1 }, new[] { 0, 0, 1 }, new[] { 1, 0, 0 }, new[] { 1, 0, 0 }, new[] { 1, 0, 0 }, new[] { -1, 0, 0 } };
        static readonly int[][] FU = { new[] { 0, 1, 0 }, new[] { 0, 1, 0 }, new[] { 0, 0, -1 }, new[] { 0, 0, 1 }, new[] { 0, 1, 0 }, new[] { 0, 1, 0 } };

        public static double Dot(in D3 a, in D3 b) => a.x * b.x + a.y * b.y + a.z * b.z;
        static double DotF(in D3 p, int[] f) => p.x * f[0] + p.y * f[1] + p.z * f[2];
        public static D3 Norm(in D3 v) { double l = Math.Sqrt(Dot(v, v)); return new D3(v.x / l, v.y / l, v.z / l); }
        public static D3 Cross(in D3 a, in D3 b) => new D3(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x);

        static int FaceOf(double px, double py, double pz)
        {
            double ax = Math.Abs(px), ay = Math.Abs(py), az = Math.Abs(pz);
            if (ax >= ay && ax >= az) return px >= 0 ? 0 : 1;
            if (ay >= az) return py >= 0 ? 2 : 3;
            return pz >= 0 ? 4 : 5;
        }
        static double Warp(double s) { double a = s < 0 ? -s : s, w = a == 1 ? 1 : a == 0 ? 0 : DMath.Sin(a * DMath.PI / 4) / DMath.Cos(a * DMath.PI / 4); return s < 0 ? -w : w; }
        static double Unwarp(double w) { double a = w < 0 ? -w : w, s = a == 1 ? 1 : a == 0 ? 0 : DMath.Atan(a) * 4 / DMath.PI; return w < 0 ? -s : s; }

        // ---------- tile IDs ----------
        const double B = 4194304;
        public static bool ValidTile(in Tile t)
        {
            if (t.level < 0 || t.level > MAX_LEVEL) return false;
            int n = 1 << t.level;
            return t.face >= 0 && t.face < 6 && t.x >= 0 && t.x < n && t.y >= 0 && t.y < n;
        }
        public static double EncodeTile(in Tile t)
        {
            if (!ValidTile(t)) throw new ArgumentException("not a tile: " + t.Key);
            return ((t.face * 32.0 + t.level) * B + t.y) * B + t.x;
        }
        public static Tile DecodeTile(double id)
        {
            if (!Js.IsInteger(id) || id < 0) throw new ArgumentException("not a tile ID: " + id);
            double x = id % B, rest = Math.Floor(id / B), y = rest % B, fl = Math.Floor(rest / B);
            var t = new Tile((int)Math.Floor(fl / 32), (int)(fl % 32), (int)x, (int)y);
            if (!ValidTile(t)) throw new ArgumentException("not a tile ID: " + id);
            return t;
        }
        public static string TileKey(in Tile t) => t.Key;
        public static bool TryParseTileKey(string s, out Tile t)
        {
            t = default;
            var p = s.Split('/');
            if (p.Length != 4 || p[0].Length != 1 || p[1].Length < 1 || p[1].Length > 2) return false;
            foreach (var q in p) { if (q.Length == 0) return false; foreach (char c in q) if (c < '0' || c > '9') return false; }
            if (p[2].Length > 9 || p[3].Length > 9) return false;
            t = new Tile(int.Parse(p[0]), int.Parse(p[1]), int.Parse(p[2]), int.Parse(p[3]));
            return ValidTile(t);
        }

        /// <summary>The four tiles sharing an edge with t: [+x, +y, −x, −y].</summary>
        public static Tile[] Neighbours(in Tile t)
        {
            int n = 1 << t.level, S = 2 * t.x + 1 - n, T = 2 * t.y + 1 - n;
            int[] Fn = FN[t.face], Fr = FR[t.face], Fu = FU[t.face];
            var res = new Tile[4];
            int[] DS = { 2, 0, -2, 0 }, DT = { 0, 2, 0, -2 };
            for (int k = 0; k < 4; k++)
            {
                int s = S + DS[k], tt = T + DT[k];
                if (s > -n && s < n && tt > -n && tt < n) { res[k] = new Tile(t.face, t.level, (s + n - 1) / 2, (tt + n - 1) / 2); continue; }
                var p = new long[3];
                for (int i = 0; i < 3; i++) p[i] = (long)n * Fn[i] + (long)s * Fr[i] + (long)tt * Fu[i];
                int[] over = DS[k] != 0 ? Fr : Fu;
                int ax = Array.FindIndex(over, v => v != 0), nx = Array.FindIndex(Fn, v => v != 0);
                long beyond = Math.Abs(p[ax]) - n;
                p[ax] = Math.Sign(p[ax]) * (long)n;
                p[nx] -= Math.Sign(p[nx]) * beyond;
                int f = FaceOf(p[0], p[1], p[2]);
                long a = p[0] * FR[f][0] + p[1] * FR[f][1] + p[2] * FR[f][2], b = p[0] * FU[f][0] + p[1] * FU[f][1] + p[2] * FU[f][2];
                res[k] = new Tile(f, t.level, (int)((a + n - 1) / 2), (int)((b + n - 1) / 2));
            }
            return res;
        }

        // ---------- tiles and the sphere ----------
        public static D3 TileToUnit(in Tile t, double fx = 0.5, double fy = 0.5) => TileToUnit(t.face, t.level, t.x, t.y, fx, fy);
        public static D3 TileToUnit(int face, int level, double x, double y, double fx = 0.5, double fy = 0.5)
        {
            double n = 1 << level;
            int[] Fn = FN[face], Fr = FR[face], Fu = FU[face];
            double a = Warp(2 * (x + fx) / n - 1), b = Warp(2 * (y + fy) / n - 1);
            return Norm(new D3(Fn[0] + a * Fr[0] + b * Fu[0], Fn[1] + a * Fr[1] + b * Fu[1], Fn[2] + a * Fr[2] + b * Fu[2]));
        }
        /// <summary>The tile at a level holding a direction (any length), and where in it.</summary>
        public static Tile UnitToTile(in D3 p, int level, out double fx, out double fy)
        {
            int f = FaceOf(p.x, p.y, p.z); double d = DotF(p, FN[f]); int n = 1 << level;
            double s = (Unwarp(DotF(p, FR[f]) / d) + 1) / 2 * n, t = (Unwarp(DotF(p, FU[f]) / d) + 1) / 2 * n;
            int x = (int)Math.Min(n - 1, Math.Max(0, Math.Floor(s))), y = (int)Math.Min(n - 1, Math.Max(0, Math.Floor(t)));
            fx = s - x; fy = t - y;
            return new Tile(f, level, x, y);
        }
        public static Tile UnitToTile(in D3 p, int level) => UnitToTile(p, level, out _, out _);

        public static readonly LocalFrame HomeFrame = new LocalFrame(TileToUnit(HOME_TILE));

        public static void LatLon(in D3 q, out double lat, out double lon)
        {
            lat = DMath.Atan2(q.y, DMath.Hypot(q.x, q.z)) * 180 / DMath.PI;
            lon = DMath.Atan2(-q.z, q.x) * 180 / DMath.PI;
        }
    }

    /// <summary>A flat frame touching the sphere at an anchor (planet.js localFrame): x east, z south, y up.</summary>
    public sealed class LocalFrame
    {
        public readonly D3 anchor, east, north;
        public readonly double R;
        public LocalFrame(in D3 a, double R = 0)
        {
            this.R = R == 0 ? Planet.RADIUS : R;
            var p = Planet.Norm(a);
            var e = Planet.Cross(new D3(0, 1, 0), p);
            if (Planet.Dot(e, e) < 1e-24) e = new D3(0, 0, -1);
            anchor = p; east = Planet.Norm(e); north = Planet.Cross(p, east);
        }
        public D3 ToUnit(double x, double z)
        {
            D3 p = anchor;
            return Planet.Norm(new D3(p.x + x / R * east.x - z / R * north.x, p.y + x / R * east.y - z / R * north.y, p.z + x / R * east.z - z / R * north.z));
        }
        public void FromUnit(in D3 q, out double x, out double z)
        {
            double d = Planet.Dot(q, anchor);
            x = R * Planet.Dot(q, east) / d; z = -R * Planet.Dot(q, north) / d;
        }
        public Tile TileAt(double x, double z, int level) => Planet.UnitToTile(ToUnit(x, z), level);
        public void TileCentre(in Tile t, out double x, out double z, double fx = 0.5, double fy = 0.5) => FromUnit(Planet.TileToUnit(t, fx, fy), out x, out z);
    }
}
