// A port of src/world/height.js: the generated world's height anywhere (geo.js's elevation plus fractal detail, held
// under the authored home sea), the settlement strips levelled into it, and the drawn surface on the height lattice.
using System;
using System.Collections.Generic;

namespace SkyRunner.Core
{
    public static class Height
    {
        static readonly JsonNode HEIGHT = SkyData.Module("terrain")["HEIGHT"], TILES = SkyData.Module("terrain")["TILES"];
        static readonly double D_max = HEIGHT["detail"]["max"].D, D_base = HEIGHT["detail"]["base"].D, D_per = HEIGHT["detail"]["perMetre"].D;
        static readonly double KD = Planet.RADIUS / HEIGHT["detail"]["wavelength"].D;
        static readonly Octaves DOPT = new Octaves(HEIGHT["detail"]["octaves"].I, 0x5a3);
        static readonly double HM_cap = HEIGHT["home"]["cap"].D, HM_clearKm = HEIGHT["home"]["clearKm"].D, HM_rise = HEIGHT["home"]["rise"].D, HM_footprint = HEIGHT["home"]["footprint"].D, HM_edge = HEIGHT["home"]["edge"].D;
        static readonly int HM_islands = HEIGHT["home"]["islands"].I;
        static readonly D3 HP = Planet.HomeFrame.anchor;
        static readonly double TH = 1600e3 / Planet.RADIUS, NEAR_HOME = 1 - 0.5 * TH * TH;

        static double[] FOOT, BOX; static readonly object gate = new object();
        static double[] Footprints()
        {
            lock (gate)
            {
                if (FOOT != null) return FOOT;
                var f = new List<double>();
                void Add(double x, double z, double R) { f.Add(x); f.Add(z); f.Add(R * HM_footprint); }
                for (int k = 0; k < HM_islands; k++)
                {
                    var iz = Islands.Get(k); Add(iz.x, iz.z, iz.R);
                    foreach (var t in iz.islets) Add(t.x, t.z, t.R);
                    var e = Islands.Get(Islands.EASY + k); Add(e.x, e.z, e.R);
                }
                var box = new[] { double.PositiveInfinity, double.PositiveInfinity, double.NegativeInfinity, double.NegativeInfinity };
                for (int i = 0; i < f.Count; i += 3) { box[0] = Js.Min(box[0], f[i] - f[i + 2]); box[1] = Js.Min(box[1], f[i + 1] - f[i + 2]); box[2] = Js.Max(box[2], f[i] + f[i + 2]); box[3] = Js.Max(box[3], f[i + 1] + f[i + 2]); }
                BOX = box;
                return FOOT = f.ToArray();
            }
        }
        static double FootprintGap(double x, double z)
        {
            var F = Footprints(); double M = 400 / HM_edge + 1000;
            if (x < BOX[0] - M || z < BOX[1] - M || x > BOX[2] + M || z > BOX[3] + M) return double.PositiveInfinity;
            double best = double.PositiveInfinity;
            for (int i = 0; i < F.Length; i += 3)
            {
                double dx = x - F[i], dz = z - F[i + 1], s = Js.Max(dx < 0 ? -dx : dx, dz < 0 ? -dz : dz) - F[i + 2];
                if (s < best) best = s;
            }
            return best;
        }

        /// <summary>The generated ground's own height (m) at unit vector (x, y, z), before any strip is levelled on it.</summary>
        public static double RawHeightXYZ(double x, double y, double z)
        {
            Geo.Sample(x, y, z, out var g);
            double h = g.h;
            double a = h < 0 ? -h : h, amp = Js.Min(D_max, D_base + D_per * a);
            h += amp * DMath.Fbm3(x * KD, y * KD, z * KD, DOPT);
            double home = g.home;
            if (home < HM_clearKm + 2000 / HM_rise)
            {
                double cap = HM_cap + (home > HM_clearKm ? (home - HM_clearKm) * HM_rise : 0);
                if (h > cap) h = cap;
            }
            if (x * HP.x + y * HP.y + z * HP.z > NEAR_HOME)
            {
                Planet.HomeFrame.FromUnit(new D3(x, y, z), out double fx, out double fz); double s = FootprintGap(fx, fz);
                if (s < 2000 / HM_edge) { double cap = HM_cap + (s > 0 ? s * HM_edge : 0); if (h > cap) h = cap; }
            }
            return h;
        }
        public static double HeightXYZ(double x, double y, double z, Site s) { double h = RawHeightXYZ(x, y, z); return s != null ? Sites.PadAt(s, new D3(x, y, z), h) : h; }
        public static double HeightAt(in D3 p) => RawHeightXYZ(p.x, p.y, p.z);
        public static double GroundHeight(in D3 p) { var t = Planet.UnitToTile(p, CELL); var s = Sites.Get(t.face, t.x, t.y); return HeightXYZ(p.x, p.y, p.z, s); }

        // ---------- the lattice ----------
        public static readonly int LATTICE = TILES["lattice"].I;
        static readonly int LN = 1 << LATTICE, CELL = 9, CSHIFT = LATTICE - CELL, CMAX = (1 << CELL) - 1;
        public static D3 LatticeUnit(int face, int X, int Y) => Planet.TileToUnit(face, LATTICE, X, Y, 0, 0);
        static readonly Dictionary<long, double> HC = new Dictionary<long, double>();
        public static void ForgetHeights() { lock (HC) HC.Clear(); }
        public static double LatticeHeight(int face, int X, int Y)
        {
            long k = ((long)face * LN + Y) * (LN + 1) + X;
            lock (HC) { if (HC.TryGetValue(k, out double hv)) return hv; }
            var p = LatticeUnit(face, X, Y); var s = Sites.Get(face, Math.Min(X >> CSHIFT, CMAX), Math.Min(Y >> CSHIFT, CMAX));
            double h = HeightXYZ(p.x, p.y, p.z, s);
            lock (HC) { if (HC.Count > 16384) HC.Clear(); HC[k] = h; }
            return h;
        }
        /// <summary>The drawn height at a unit vector: its lattice cell, split into two triangles along (0, 0)–(1, 1).</summary>
        public static double SurfaceAt(in D3 p)
        {
            var t = Planet.UnitToTile(p, LATTICE, out double fx, out double fy);
            double h00 = LatticeHeight(t.face, t.x, t.y), h11 = LatticeHeight(t.face, t.x + 1, t.y + 1);
            if (fx >= fy) { double h10 = LatticeHeight(t.face, t.x + 1, t.y); return h00 + (h10 - h00) * fx + (h11 - h10) * fy; }
            double h01 = LatticeHeight(t.face, t.x, t.y + 1);
            return h00 + (h11 - h01) * fx + (h01 - h00) * fy;
        }
    }
}
