// A port of src/world/geo.js: the planet's macro-geography (plates, continents, mountains, island arcs, hotspots, the
// home sea's bank) and the coarse height grid. Sample() is a pure function of a unit vector over static tables (the
// plates, terranes and volcanoes, made once from the world's streams): the shape a Burst job needs. The JS keeps its
// scratch (the dot products, the lazily computed ridge field) in module-level variables, which is not thread-safe;
// here they live on the stack (stackalloc-sized spans would do in Burst), so any number of job threads can sample.
using System;
using System.Collections.Generic;

namespace SkyRunner.Core
{
    /// <summary>What geo.js sample() gives at a point.</summary>
    public struct GeoSample
    {
        public double h, crust, landW, edge, conv, uplift, home;
        public int plate, other;
    }

    public static class Geo
    {
        static readonly JsonNode GD = SkyData.Module("geo");
        static readonly JsonNode GEO = GD["GEO"], HOME_SEA = GD["HOME_SEA"], DRAINAGE = GD["DRAINAGE"];
        static readonly double RKM = Planet.RADIUS / 1000;
        static double ANG(double km) => km / RKM;
        static readonly uint SEED = DMath.Mix32(Planet.WORLD_SEED ^ unchecked((uint)(Planet.GENERATOR_VERSION * unchecked((int)0x9e3779b1))));
        static uint SeedOf(string name) => DMath.HashStr(name, SEED);
        static double Sq(double x) => x * x;

        // ---------- seeds on the sphere ----------
        static List<double[]> Spread(Sfc32 r, int n, double minSep)
        {
            var o = new List<double[]>(); double c = DMath.Cos(minSep);
            for (int tries = 0; o.Count < n && tries < 20000; tries++)
            {
                double z = 2 * r.Next() - 1, t = DMath.TAU * r.Next(), s = Math.Sqrt(1 - z * z);
                var p = new[] { s * DMath.Cos(t), z, s * DMath.Sin(t) };
                bool ok = true;
                foreach (var q in o) if (!(p[0] * q[0] + p[1] * q[1] + p[2] * q[2] < c)) { ok = false; break; }
                if (ok) o.Add(p);
            }
            return o;
        }
        static double[] Unit(Sfc32 r) { double z = 2 * r.Next() - 1, t = DMath.TAU * r.Next(), s = Math.Sqrt(1 - z * z); return new[] { s * DMath.Cos(t), z, s * DMath.Sin(t) }; }
        static double[] Chords(List<double[]> S)
        {
            int n = S.Count; var L = new double[n * n];
            for (int i = 0; i < n; i++) for (int j = 0; j < n; j++) { double v = Math.Sqrt(Sq(S[i][0] - S[j][0]) + Sq(S[i][1] - S[j][1]) + Sq(S[i][2] - S[j][2])); L[i * n + j] = v != 0 ? v : 1; }
            return L;
        }

        // ---------- the plates ----------
        public sealed class Plate { public int i; public double[] s, tilt, pole; public bool continental; public double bias, rate; }
        public static readonly List<Plate> PLATES;
        static readonly int NP;
        static readonly double[] PS, PB, PT, PV, PL;
        // ---------- the terranes ----------
        static readonly int TN; static readonly double[] TS, TL; static readonly uint TSEED;
        // ---------- the hotspots ----------
        public struct Volcano { public double x, y, z, h, r, cut; }
        public static readonly Volcano[] VOLC;
        public static readonly int HOTSPOT_COUNT;
        // ---------- the home sea ----------
        static readonly double[] HOME_LINE, ARC_LINE;
        static readonly D3 HOME_P; static readonly double HOME_REACH;

        static Geo()
        {
            var P = GEO["plates"]; var r = Planet.WorldStream("planet", "plates");
            var seeds = Spread(r, P["count"].I, P["minSep"].D * Math.PI / 180); int n = seeds.Count;
            var order = new int[n]; for (int i = 0; i < n; i++) order[i] = i;
            for (int i = n - 1; i > 0; i--) { int j = r.Int(i + 1), t = order[i]; order[i] = order[j]; order[j] = t; }
            var land = new HashSet<int>(); int nl = (int)Js.Round(n * P["continental"].D);
            for (int i = 0; i < nl && i < n; i++) land.Add(order[i]);
            PLATES = new List<Plate>();
            for (int i = 0; i < n; i++)
            {
                var b = land.Contains(i) ? P["bias"]["land"] : P["bias"]["sea"];
                var pl = new Plate { i = i, s = seeds[i], continental = land.Contains(i) };
                pl.bias = r.Range(b[0].D, b[1].D); pl.tilt = Unit(r); pl.pole = Unit(r); pl.rate = r.Range(P["rate"][0].D, P["rate"][1].D);
                PLATES.Add(pl);
            }
            NP = n; PS = new double[NP * 3]; PB = new double[NP]; PT = new double[NP * 3]; PV = new double[NP * 3];
            double tilt = P["tilt"].D;
            for (int i = 0; i < NP; i++) { var p = PLATES[i]; for (int k = 0; k < 3; k++) { PS[i * 3 + k] = p.s[k]; PT[i * 3 + k] = p.tilt[k] * tilt; PV[i * 3 + k] = p.pole[k] * p.rate; } PB[i] = p.bias; }
            PL = Chords(seeds);

            var T = GEO["terranes"]; var rt = Planet.WorldStream("planet", "terranes");
            var ts = Spread(rt, T["count"].I, 0.12); TN = ts.Count; TS = new double[TN * 3];
            for (int i = 0; i < TN; i++) { TS[i * 3] = ts[i][0]; TS[i * 3 + 1] = ts[i][1]; TS[i * 3 + 2] = ts[i][2]; }
            TL = Chords(ts); TSEED = SeedOf("sutures");

            var H = GEO["hotspots"]; var rh = Planet.WorldStream("planet", "hotspots"); var volc = new List<Volcano>();
            int hc = H["count"].I, chain = H["chain"].I; double spacing = H["spacing"].D, height = H["height"].D, radius = H["radius"].D, decay = H["decay"].D;
            HOTSPOT_COUNT = hc;
            for (int k = 0; k < hc; k++)
            {
                var p = Unit(rh);
                int best = 0; double bd = -2;
                for (int i = 0; i < NP; i++) { double d = p[0] * PS[i * 3] + p[1] * PS[i * 3 + 1] + p[2] * PS[i * 3 + 2]; if (d > bd) { bd = d; best = i; } }
                double[] w = { PV[best * 3], PV[best * 3 + 1], PV[best * 3 + 2] };
                double[] v = { w[1] * p[2] - w[2] * p[1], w[2] * p[0] - w[0] * p[2], w[0] * p[1] - w[1] * p[0] };
                double l = Math.Sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]);
                if (l < 1e-9) { v = Unit(rh); double d = v[0] * p[0] + v[1] * p[1] + v[2] * p[2]; v = new[] { v[0] - d * p[0], v[1] - d * p[1], v[2] - d * p[2] }; l = Math.Sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]); }
                v = new[] { v[0] / l, v[1] / l, v[2] / l };
                for (int j = 0; j < chain; j++)
                {
                    double a = ANG(spacing * j * rh.Range(0.85, 1.15)), c = DMath.Cos(a), s = DMath.Sin(a), side = ANG(rh.Range(-12, 12));
                    double[] q = { p[0] * c + v[0] * s, p[1] * c + v[1] * s, p[2] * c + v[2] * s };
                    double[] t = { v[0] * c - p[0] * s, v[1] * c - p[1] * s, v[2] * c - p[2] * s };
                    double[] bb = { q[1] * t[2] - q[2] * t[1], q[2] * t[0] - q[0] * t[2], q[0] * t[1] - q[1] * t[0] };
                    double[] m = { q[0] + bb[0] * side, q[1] + bb[1] * side, q[2] + bb[2] * side }; double ml = Math.Sqrt(m[0] * m[0] + m[1] * m[1] + m[2] * m[2]);
                    double hgt = height, dec = 1;
                    for (int i = 0; i < j; i++) dec *= decay;
                    hgt *= dec * rh.Range(0.75, 1.1);
                    double R = ANG(radius * rh.Range(0.7, 1.25) * (1 - 0.25 * j / chain));
                    volc.Add(new Volcano { x = m[0] / ml, y = m[1] / ml, z = m[2] / ml, h = hgt, r = R, cut = DMath.Cos(R * 3) });
                }
            }
            VOLC = volc.ToArray();

            // the home sea
            int hi = HOME_SEA["islands"].I; HOME_LINE = new double[hi * 2];
            for (int k = 0; k < hi; k++) { var iz = Islands.Get(k); HOME_LINE[2 * k] = iz.x / 1000; HOME_LINE[2 * k + 1] = iz.z / 1000; }
            ARC_LINE = MakeArc();
            HOME_P = Planet.HomeFrame.anchor; HOME_REACH = DMath.Cos(0.5);

            K_pw = RKM / GEO["plateWarp"]["wavelength"].D; K_pa = ANG(GEO["plateWarp"]["amp"].D);
            var W0 = GEO["warp"][0]; var W1 = GEO["warp"][1];
            K_w0 = RKM / W0["wavelength"].D; K_w1 = RKM / W1["wavelength"].D; K_a0 = ANG(W0["amp"].D); K_a1 = ANG(W1["amp"].D);
            var CR = GEO["crust"]; var LA = GEO["land"]; var SE = GEO["sea"]; var CV = GEO["converge"]; var DV = GEO["diverge"]; var TE = GEO["terranes"];
            K_crust = RKM / CR["wavelength"].D; K_plateau = RKM / LA["plateauWavelength"].D; K_hills = RKM / LA["hillWavelength"].D;
            K_ridged = RKM / CV["ridgedWavelength"].D; K_relief = RKM / LA["reliefWavelength"].D; K_volc = RKM / CV["volcanoWavelength"].D;
            O_w0 = new Octaves[3]; O_w1 = new Octaves[3]; O_pw = new Octaves[3];
            for (int i = 0; i < 3; i++)
            {
                O_w0[i] = new Octaves(W0["octaves"].I, SeedOf("warp0." + i)); O_w1[i] = new Octaves(W1["octaves"].I, SeedOf("warp1." + i));
                O_pw[i] = new Octaves(GEO["plateWarp"]["octaves"].I, SeedOf("plateWarp." + i));
            }
            CR_oct = CR["octaves"].I; CR_gain = CR["gain"].D; CR_seed = SeedOf("crust"); CR_amp = CR["amp"].D; CR_offset = CR["offset"].D;
            O_plateau = new Octaves(3, SeedOf("plateau"));
            O_hills = new Octaves(LA["hillOctaves"].I, SeedOf("hills"), 0.5); O_relief = new Octaves(4, SeedOf("relief"), 0.55); O_ridged = new Octaves(CV["ridgedOctaves"].I, SeedOf("ridges"), 0.52);
            SVOLC = SeedOf("volcanoes");
            TURN_C = DMath.Cos(GEO["turn"].D * Math.PI / 180); TURN_S = DMath.Sin(GEO["turn"].D * Math.PI / 180);
            A_blend = 2 * ANG(P["blend"].D); A_ends = ANG(GEO["ends"].D);
            A_width = ANG(CV["width"].D); A_inset = ANG(CV["inset"].D); A_trenchW = ANG(CV["trenchWidth"].D); A_trenchOff = ANG(CV["trenchOffset"].D);
            A_ridgeW = ANG(DV["ridgeWidth"].D); A_riftW = ANG(DV["riftWidth"].D); A_terW = ANG(TE["width"].D); A_terEnds = ANG(GEO["ends"].D * 0.6);
            LA_low = LA["low"].D; LA_lowSpan = LA["lowSpan"].D; LA_plateau = LA["plateau"].D; LA_plateauOn0 = LA["plateauOn"][0].D; LA_plateauOn1 = LA["plateauOn"][1].D;
            LA_hills = LA["hills"].D; LA_relief = LA["relief"].D; LA_reliefFull = LA["reliefFull"].D;
            SE_shelf0 = SE["shelf"][0].D; SE_shelf1 = SE["shelf"][1].D; SE_shelfSpan = SE["shelfSpan"].D; SE_abyss = SE["abyss"].D; SE_slopeSpan = SE["slopeSpan"].D; SE_hills = SE["hills"].D;
            CV_range = CV["range"].D; CV_collideW = CV["collide"]["width"].D; CV_collideH = CV["collide"]["height"].D; CV_arc = CV["arc"].D; CV_volcano = CV["volcano"].D; CV_trench = CV["trench"].D;
            DV_ridge = DV["ridge"].D; DV_shoulder = DV["shoulder"].D; DV_rift = DV["rift"].D;
            TE_share = TE["share"].D; TE_height = TE["height"].D;
            HS_clear = HOME_SEA["clear"].D; HS_blend = HOME_SEA["blend"].D; HS_bank = HOME_SEA["bank"].D; HS_crest = HOME_SEA["crest"].D; HS_depth = HOME_SEA["depth"].D; HS_slope = HOME_SEA["slope"].D; HS_volcano = HOME_SEA["volcano"].D;
        }

        static double[] MakeArc()
        {
            var L = HOME_LINE; int n = L.Length; var r = Planet.WorldStream("home", "arc"); const double step = 50;
            List<double> Carry(int i0, int i1, int i2, double km)
            {
                double h1 = DMath.Atan2(L[i1] - L[i0], L[i1 + 1] - L[i0 + 1]), h2 = DMath.Atan2(L[i2] - L[i1], L[i2 + 1] - L[i1 + 1]);
                double turn = h2 - h1; while (turn > Math.PI) turn -= DMath.TAU; while (turn < -Math.PI) turn += DMath.TAU;
                double d = Math.Sqrt((L[i2] - L[i1]) * (L[i2] - L[i1]) + (L[i2 + 1] - L[i1 + 1]) * (L[i2 + 1] - L[i1 + 1])); if (d == 0 || double.IsNaN(d)) d = 1;
                double hd = h2, x = L[i2], z = L[i2 + 1], w = 0;
                double per = DMath.Clamp(turn / d, -0.0006, 0.0006) * step; var pts = new List<double>();
                for (double s = 0; s < km; s += step) { w = w * 0.6 + r.Range(-0.05, 0.05); hd += per + w; x += DMath.Sin(hd) * step; z += DMath.Cos(hd) * step; pts.Add(x); pts.Add(z); }
                return pts;
            }
            var head = Carry(12, 6, 0, HOME_SEA["arc"][0].D); var tail = Carry(n - 14, n - 8, n - 2, HOME_SEA["arc"][1].D); var o = new List<double>();
            for (int i = head.Count - 2; i >= 0; i -= 2) { o.Add(head[i]); o.Add(head[i + 1]); }
            o.AddRange(L); o.AddRange(tail);
            return o.ToArray();
        }
        static double LineDistance(double[] L, double X, double Z)
        {
            double best = double.PositiveInfinity;
            for (int i = 0; i + 3 < L.Length; i += 2)
            {
                double ax = L[i], az = L[i + 1], dx = L[i + 2] - ax, dz = L[i + 3] - az;
                double t = DMath.Clamp(((X - ax) * dx + (Z - az) * dz) / (dx * dx + dz * dz), 0, 1), ex = X - ax - dx * t, ez = Z - az - dz * t, e = ex * ex + ez * ez;
                if (e < best) best = e;
            }
            return Math.Sqrt(best);
        }
        static void HomeDistances(double x, double y, double z, out double chain, out double arc)
        {
            chain = arc = double.PositiveInfinity;
            if (x * HOME_P.x + y * HOME_P.y + z * HOME_P.z < HOME_REACH) return;
            Planet.HomeFrame.FromUnit(new D3(x, y, z), out double fx, out double fz); double X = fx / 1000, Z = fz / 1000;
            chain = LineDistance(HOME_LINE, X, Z); arc = LineDistance(ARC_LINE, X, Z);
        }
        public static double HomeDistance(double x, double y, double z) { HomeDistances(x, y, z, out double c, out _); return c; }

        // ---------- the fields' constants ----------
        static readonly double K_pw, K_pa, K_w0, K_w1, K_a0, K_a1, K_crust, K_plateau, K_hills, K_ridged, K_relief, K_volc;
        static readonly Octaves[] O_w0, O_w1, O_pw;
        static readonly Octaves O_plateau, O_hills, O_relief, O_ridged;
        static readonly int CR_oct; static readonly double CR_gain, CR_amp, CR_offset; static readonly uint CR_seed;
        static readonly uint SVOLC;
        static double TURN_C, TURN_S;
        public static void SetTurn(double deg) { TURN_C = DMath.Cos(deg * Math.PI / 180); TURN_S = DMath.Sin(deg * Math.PI / 180); }
        static readonly double A_blend, A_ends, A_width, A_inset, A_trenchW, A_trenchOff, A_ridgeW, A_riftW, A_terW, A_terEnds;
        static readonly double LA_low, LA_lowSpan, LA_plateau, LA_plateauOn0, LA_plateauOn1, LA_hills, LA_relief, LA_reliefFull;
        static readonly double SE_shelf0, SE_shelf1, SE_shelfSpan, SE_abyss, SE_slopeSpan, SE_hills;
        static readonly double CV_range, CV_collideW, CV_collideH, CV_arc, CV_volcano, CV_trench, DV_ridge, DV_shoulder, DV_rift, TE_share, TE_height;
        static readonly double HS_clear, HS_blend, HS_bank, HS_crest, HS_depth, HS_slope, HS_volcano;

        static double Cones(double px, double py, double pz)
        {
            double xi = Math.Floor(px), yi = Math.Floor(py), zi = Math.Floor(pz), best = 0;
            for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) for (int k = -1; k <= 1; k++)
            {
                uint h = DMath.Hash3(Js.ToInt32(xi + i), Js.ToInt32(yi + j), Js.ToInt32(zi + k), SVOLC), h2 = DMath.Mix32(h ^ 0x5f356495);
                double cx = xi + i + 0.15 + 0.7 * DMath.U01(h), cy = yi + j + 0.15 + 0.7 * DMath.U01(h2), cz = zi + k + 0.15 + 0.7 * DMath.U01(DMath.Mix32(h2 ^ 0x2c1b3c6d));
                double d2 = (px - cx) * (px - cx) + (py - cy) * (py - cy) + (pz - cz) * (pz - cz), r = 0.22 + 0.2 * DMath.U01(DMath.Mix32(h ^ 0x68e31da4));
                if (d2 < r * r) { double t = 1 - Math.Sqrt(d2) / r, v = t * t * (0.45 + 0.55 * DMath.U01(DMath.Mix32(h ^ 0x1b873593))); if (v > best) best = v; }
            }
            return best;
        }

        // the ridges' field at the point being sampled, worked out only if a feature needs it (and then once)
        struct Ridges { public double m, x, y, z; public double Get() { if (m < 0) { double k = K_ridged; m = DMath.Ridged3(x * k, y * k, z * k, O_ridged); } return m; } }

        /// <summary>What the planet is like at unit vector (x0, y0, z0) (geo.js sample).</summary>
        public static void Sample(double x0, double y0, double z0, out GeoSample o)
        {
            double x = x0 * TURN_C - z0 * TURN_S, y = y0, z = x0 * TURN_S + z0 * TURN_C;
            double qx = x, qy = y, qz = z;
            {
                double k0 = K_w0, k1 = K_w1;
                qx += K_a0 * DMath.Fbm3(x * k0, y * k0, z * k0, O_w0[0]) + K_a1 * DMath.Fbm3(x * k1, y * k1, z * k1, O_w1[0]);
                qy += K_a0 * DMath.Fbm3(x * k0 + 17.1, y * k0, z * k0, O_w0[1]) + K_a1 * DMath.Fbm3(x * k1 + 17.1, y * k1, z * k1, O_w1[1]);
                qz += K_a0 * DMath.Fbm3(x * k0, y * k0 - 9.3, z * k0, O_w0[2]) + K_a1 * DMath.Fbm3(x * k1, y * k1 - 9.3, z * k1, O_w1[2]);
                double l = Math.Sqrt(qx * qx + qy * qy + qz * qz); qx /= l; qy /= l; qz /= l;
            }
            double gx = x, gy = y, gz = z;
            {
                double k = K_pw;
                gx += K_pa * DMath.Fbm3(x * k + 3.3, y * k, z * k, O_pw[0]); gy += K_pa * DMath.Fbm3(x * k, y * k + 5.1, z * k, O_pw[1]); gz += K_pa * DMath.Fbm3(x * k, y * k, z * k - 7.7, O_pw[2]);
                double l = Math.Sqrt(gx * gx + gy * gy + gz * gz); gx /= l; gy /= l; gz /= l;
            }
            Span<double> DOT = stackalloc double[NP];
            int i1 = 0, i2 = 0, i3 = 0; double d1 = -3, d2 = -3, d3 = -3;
            for (int i = 0; i < NP; i++)
            {
                double d = gx * PS[i * 3] + gy * PS[i * 3 + 1] + gz * PS[i * 3 + 2];
                DOT[i] = d;
                if (d > d1) { d3 = d2; i3 = i2; d2 = d1; i2 = i1; d1 = d; i1 = i; } else if (d > d2) { d3 = d2; i3 = i2; d2 = d; i2 = i; } else if (d > d3) { d3 = d; i3 = i; }
            }
            double c1 = Math.Sqrt(Js.Max(0, 2 - 2 * d1));
            double bs = 0, ws = 0;
            for (int i = 0; i < NP; i++)
            {
                double d = DOT[i], c = Math.Sqrt(Js.Max(0, 2 - 2 * d)), t = 1 - (c - c1) / A_blend;
                if (t <= 0) continue;
                double w = t * t, Bv = PB[i] + gx * PT[i * 3] + gy * PT[i * 3 + 1] + gz * PT[i * 3 + 2];
                bs += w * Bv; ws += w;
            }
            double lean = bs / ws;
            double B1 = PB[i1] + gx * PT[i1 * 3] + gy * PT[i1 * 3 + 1] + gz * PT[i1 * 3 + 2], B2 = PB[i2] + gx * PT[i2 * 3] + gy * PT[i2 * 3 + 1] + gz * PT[i2 * 3 + 2];
            double third = double.PositiveInfinity;
            for (int i = 0; i < NP; i++)
            {
                if (i == i1 || i == i2) continue;
                double t1 = (d1 - DOT[i]) / PL[i1 * NP + i], t2 = (d2 - DOT[i]) / PL[i2 * NP + i], t = t1 < t2 ? t1 : t2;
                if (t < third) third = t;
            }
            double edge = (d1 - d2) / PL[i1 * NP + i2], ends = DMath.Smooth(0, A_ends, third);
            double nx = PS[i2 * 3] - PS[i1 * 3], ny = PS[i2 * 3 + 1] - PS[i1 * 3 + 1], nz = PS[i2 * 3 + 2] - PS[i1 * 3 + 2];
            { double d = nx * gx + ny * gy + nz * gz; nx -= d * gx; ny -= d * gy; nz -= d * gz; double l = Math.Sqrt(nx * nx + ny * ny + nz * nz); if (l == 0 || double.IsNaN(l)) l = 1; nx /= l; ny /= l; nz /= l; }
            double wx = PV[i2 * 3] - PV[i1 * 3], wy = PV[i2 * 3 + 1] - PV[i1 * 3 + 1], wz = PV[i2 * 3 + 2] - PV[i1 * 3 + 2];
            double ux = wy * gz - wz * gy, uy = wz * gx - wx * gz, uz = wx * gy - wy * gx;
            double conv = -(ux * nx + uy * ny + uz * nz);

            double cs = 0, ct = 0, cl = 0;
            {
                double k = K_crust, a = 1, f = 1;
                for (int i = 0; i < CR_oct; i++)
                {
                    cs += DMath.GNoise3(qx * k * f, qy * k * f, qz * k * f, unchecked(CR_seed + (uint)(i * 0x632be5ab))) * a; ct += a;
                    if (i == 2) cl = cs;
                    a *= CR_gain; f *= 2.03;
                }
            }
            double crust = lean + CR_amp * cs / ct + CR_offset, crustLow = lean + CR_amp * cl / ct + CR_offset;
            double landW = DMath.Smooth(-0.03, 0.05, crust);
            double h;
            if (crust >= 0)
            {
                h = LA_low * DMath.Smooth(0, LA_lowSpan, crust) * (0.5 + 0.5 * DMath.Smooth(0, LA_lowSpan * 2.5, crustLow));
                double kp = K_plateau, pf = DMath.Fbm3(x * kp, y * kp, z * kp, O_plateau);
                h += LA_plateau * DMath.Smooth(LA_plateauOn0, LA_plateauOn1, pf) * DMath.Smooth(0, LA_lowSpan * 1.6, crustLow) * DMath.Smooth(0, LA_lowSpan * 0.5, crust);
            }
            else
            {
                double d = -crust, dl = crustLow < 0 ? -crustLow : 0, coast = DMath.Smooth(0, SE_shelfSpan * 0.6, d);
                h = -SE_shelf1 * DMath.Smooth(0, SE_shelfSpan, d) - (SE_abyss - SE_shelf1) * DMath.Smooth(SE_shelfSpan * 0.5, SE_shelfSpan + SE_slopeSpan, dl) * coast;
            }

            double uplift = 0;
            var RM = new Ridges { m = -1, x = x, y = y, z = z };
            if (conv > 0.02 && ends > 0)
            {
                double kC = DMath.Smooth(0.02, 0.7, conv) * ends;
                double ov = DMath.Smooth(-0.06, 0.06, B1 - B2), col = DMath.Smooth(-0.04, 0.08, B1 < B2 ? B1 : B2), sub = B1 < B2 ? B1 : B2;
                double wd = A_width * (1 + (CV_collideW - 1) * col), ins = A_inset * (1 + 0.5 * col);
                double pr = ov * DMath.Exp(-Sq((edge - ins) / wd)) + (1 - ov) * DMath.Exp(-Sq((-edge - ins) / wd));
                if (pr > 0.003)
                {
                    double rg = RM.Get(), hgt = CV_range * (1 + (CV_collideH - 1) * col);
                    double v = Cones(x * K_volc, y * K_volc, z * K_volc);
                    double land = kC * pr * (0.12 + 0.88 * DMath.Smooth(0.15, 0.85, rg)) * hgt, sea = kC * (pr * CV_arc * (0.55 + 0.45 * rg) + DMath.Smooth(0.25, 0.8, pr) * CV_volcano * v);
                    uplift = landW * land + (1 - landW) * sea;
                    h += uplift;
                }
                double tr = ov * DMath.Exp(-Sq((edge + A_trenchOff) / A_trenchW)) + (1 - ov) * DMath.Exp(-Sq((-edge + A_trenchOff) / A_trenchW));
                if (tr > 0.003) h -= kC * tr * CV_trench * (1 - DMath.Smooth(-0.12, 0.04, sub)) * (1 - landW);
            }
            else if (conv < -0.02 && ends > 0)
            {
                double kD = DMath.Smooth(0.02, 0.7, -conv) * ends;
                if (edge < A_ridgeW * 3) h += (1 - landW) * kD * DV_ridge * DMath.Exp(-Sq(edge / A_ridgeW)) * (0.55 + 0.45 * RM.Get());
                if (edge < A_riftW * 6) { double e2 = Sq(edge / A_riftW); h += landW * kD * (DV_shoulder * e2 * DMath.Exp(-e2 / 2.4) - DV_rift * DMath.Exp(-e2)); }
            }

            if (landW > 0)
            {
                int n = TN; Span<double> TDOT = stackalloc double[n];
                int j1 = 0, j2 = 0, j3 = 0; double e1 = -3, e2 = -3, e3 = -3;
                for (int i = 0; i < n; i++)
                {
                    double d = qx * TS[i * 3] + qy * TS[i * 3 + 1] + qz * TS[i * 3 + 2];
                    TDOT[i] = d;
                    if (d > e1) { e3 = e2; j3 = j2; e2 = e1; j2 = j1; e1 = d; j1 = i; } else if (d > e2) { e3 = e2; j3 = j2; e2 = d; j2 = i; } else if (d > e3) { e3 = d; j3 = i; }
                }
                double te = (e1 - e2) / TL[j1 * n + j2];
                if (te < A_terW * 3)
                {
                    double a = DMath.U01(DMath.Hash2(j1 < j2 ? j1 : j2, j1 < j2 ? j2 : j1, TSEED)), on = a < TE_share ? 1 - a / TE_share : 0;
                    double third2 = double.PositiveInfinity;
                    if (on > 0) for (int i = 0; i < n; i++)
                    {
                        if (i == j1 || i == j2) continue;
                        double u1 = (e1 - TDOT[i]) / TL[j1 * n + i], u2 = (e2 - TDOT[i]) / TL[j2 * n + i], u = u1 < u2 ? u1 : u2;
                        if (u < third2) third2 = u;
                    }
                    if (on > 0) h += landW * DMath.Smooth(0, 0.5, on) * DMath.Smooth(0, A_terEnds, third2) * TE_height * DMath.Exp(-Sq(te / A_terW)) * (0.3 + 0.7 * RM.Get());
                }
            }

            for (int i = 0; i < VOLC.Length; i++)
            {
                ref readonly var v = ref VOLC[i]; double d = qx * v.x + qy * v.y + qz * v.z;
                if (d <= v.cut) continue;
                double c2 = Js.Max(0, 2 - 2 * d) / (v.r * v.r);
                h += v.h * DMath.Exp(-c2) * (1 - 0.6 * landW);
            }

            double fh = DMath.Fbm3(x * K_hills, y * K_hills, z * K_hills, O_hills);
            {
                h += landW * LA_hills * fh * (0.3 + 0.7 * DMath.Smooth(0, 2600, h)) + (1 - landW) * SE_hills * fh;
                double up = DMath.Smooth(150, LA_reliefFull, h) * landW;
                if (up > 0) { double kr = K_relief; h += up * LA_relief * (DMath.Ridged3(x * kr, y * kr, z * kr, O_relief) - 0.42); }
            }
            if (crust > 0) { double floor = -1000 + 1025 * DMath.Smooth(0, 0.06, crust); if (h < floor) h = floor; }

            HomeDistances(x0, y0, z0, out double home, out double arc);
            if (arc < HS_blend)
            {
                if (home < HS_clear) { double cap = -60 + 9000 * Sq(DMath.Smooth(HS_clear * 0.55, HS_clear, home)); if (h > cap) h = cap; }
                double crest = -HS_bank - HS_crest * DMath.Smooth(0, 450, home) * (1 + 0.5 * fh), aw = arc * (1 - 0.3 * fh * DMath.Smooth(20, 120, home));
                double bank = crest - HS_depth * DMath.Smooth(0, HS_slope, aw) - 5000 * DMath.Smooth(HS_slope, HS_blend, aw) + SE_hills * 0.6 * fh * DMath.Smooth(10, 60, home);
                double k = 500, d = h - bank, g = k - (d < 0 ? -d : d);
                h = (h > bank ? h : bank) + (g > 0 ? g * g / (4 * k) : 0);
                double on = DMath.Smooth(HS_clear, HS_clear + 160, home) * (1 - DMath.Smooth(15, 60, arc));
                if (on > 0) h += on * HS_volcano * Cones(x * K_volc, y * K_volc, z * K_volc);
            }

            h = DMath.Clamp(h, -10500, 8200);
            o.h = h; o.crust = crust; o.landW = landW; o.plate = i1; o.other = i2; o.edge = edge * RKM; o.conv = conv; o.uplift = uplift; o.home = home;
        }
        public static double ElevationXYZ(double x, double y, double z) { Sample(x, y, z, out var s); return s.h; }
        public static double ElevationAt(in D3 p) => ElevationXYZ(p.x, p.y, p.z);

        public static string ZoneOf(double h) => h >= 0 ? "land" : h > -GEO["sea"]["shelf"][1].D * 1.4 ? "shelf" : h > -3000 ? "slope" : h > -6500 ? "abyss" : "trench";

        // ---------- the coarse grid ----------
        public sealed class GeoGridData { public PlanetGrid grid; public double[] h, coastKm; public byte[] sea, outlet; }
        static GeoGridData GG; static readonly object gate = new object();
        public static GeoGridData GeoGrid()
        {
            lock (gate)
            {
                if (GG != null) return GG;
                var g = PlanetGrid.Of(DRAINAGE["coarse"].I); int N = g.N, n = g.n; var nb = g.nb; var len = g.len; var C = g.centres;
                var h = new double[N]; var sea = new byte[N]; var outlet = new byte[N];
                System.Threading.Tasks.Parallel.For(0, N, i => { Sample(C[i * 3], C[i * 3 + 1], C[i * 3 + 2], out var s); h[i] = s.h; });
                for (int i = 0; i < N; i++) sea[i] = h[i] < 0 ? (byte)1 : (byte)0;
                int m = n + 1; var corner = new double[6 * m * m]; for (int i = 0; i < corner.Length; i++) corner[i] = double.NaN;
                double At(int f, int cx, int cy)
                {
                    int k = (f * m + cy) * m + cx;
                    if (double.IsNaN(corner[k])) { int xx = cx < n ? cx : n - 1, yy = cy < n ? cy : n - 1; var u = Planet.TileToUnit(new Tile(f, g.level, xx, yy), cx - xx, cy - yy); Sample(u.x, u.y, u.z, out var s); corner[k] = s.h; }
                    return corner[k];
                }
                for (int i = 0; i < N; i++)
                {
                    if (sea[i] != 0) { outlet[i] = 1; continue; }
                    int f = i / (n * n), y = (i / n) % n, x = i % n;
                    outlet[i] = At(f, x, y) < 0 || At(f, x + 1, y) < 0 || At(f, x, y + 1) < 0 || At(f, x + 1, y + 1) < 0 ? (byte)1 : (byte)0;
                }
                var dist = new double[N]; for (int i = 0; i < N; i++) dist[i] = double.PositiveInfinity;
                var Q = new CellQueue(N);
                for (int i = 0; i < N; i++) for (int d = 0; d < 8; d++) { int j = nb[i * 8 + d]; if (j >= 0 && sea[j] != sea[i] && len[i * 8 + d] / 2 < dist[i]) dist[i] = len[i * 8 + d] / 2; }
                for (int i = 0; i < N; i++) if (dist[i] < double.PositiveInfinity) Q.Push(dist[i], i);
                while (Q.Size > 0)
                {
                    int i = Q.Pop(); double di = Q.top;
                    if (di > dist[i]) continue;
                    for (int d = 0; d < 8; d++) { int j = nb[i * 8 + d]; if (j < 0) continue; double v = di + len[i * 8 + d]; if (v < dist[j]) { dist[j] = v; Q.Push(v, j); } }
                }
                var coastKm = new double[N];
                for (int i = 0; i < N; i++) coastKm[i] = dist[i] * RKM;
                GG = new GeoGridData { grid = g, h = h, sea = sea, outlet = outlet, coastKm = coastKm };
                return GG;
            }
        }
    }
}
