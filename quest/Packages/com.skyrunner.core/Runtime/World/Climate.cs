// A port of src/world/climate.js: temperature, wind, rain and aridity on the coarse grid, the climate at a point, and
// the biome families' weights.
using System;

namespace SkyRunner.Core
{
    public struct ClimateSample
    {
        public double temperature, rain, moist, evaporation, aridity, lat, coastKm, windE, windN;
        public string biome;
    }

    public static class Climate
    {
        static readonly JsonNode CL = SkyData.Module("geo")["CLIMATE"], BC = SkyData.Module("biomes")["CLIMATE"], GROUND = SkyData.Module("biomes")["GROUND"];
        static readonly string[] FAMILIES = SkyData.Module("biomes")["FAMILIES"].Strings();
        static readonly double RKM = Planet.RADIUS / 1000, DEG = 180 / DMath.PI;
        static double[][] Rows(JsonNode t) { var r = new double[t.Count][]; for (int i = 0; i < r.Length; i++) r[i] = t[i].Doubles(); return r; }
        static readonly double[][] T_TEMP = Rows(CL["temperature"]), T_RAIN = Rows(CL["rain"]), T_WIND = Rows(CL["wind"]);
        static readonly double[][] T_ITCZ = Rows(CL["march"]["itcz"]), T_RECYCLE = Rows(CL["march"]["recycle"]);
        static readonly double LAPSE = CL["lapse"].D;
        static readonly double E_base = CL["evaporation"]["base"].D, E_per = CL["evaporation"]["perDegree"].D, E_min = CL["evaporation"]["min"].D;
        static readonly double BT_above = BC["tropical"]["above"].D, BT_span = BC["tropical"]["span"].D, BB_below = BC["boreal"]["below"].D, BB_span = BC["boreal"]["span"].D,
            BA_below = BC["arid"]["below"].D, BA_span = BC["arid"]["span"].D;
        static readonly double G_snow = GROUND["snow"]["below"].D, G_tree = GROUND["treeline"]["below"].D;

        public static double Table(double[][] T, double lat, int col = 1)
        {
            double a = lat < 0 ? -lat : lat;
            for (int i = 1; i < T.Length; i++) if (a <= T[i][0]) { double t = (a - T[i - 1][0]) / (T[i][0] - T[i - 1][0]); return T[i - 1][col] + (T[i][col] - T[i - 1][col]) * t; }
            return T[T.Length - 1][col];
        }
        public static double LatOf(double x, double y, double z) => DMath.Atan2(y, DMath.Hypot(x, z)) * DEG;
        public static double ZonalTemperature(double lat) => Table(T_TEMP, lat);
        public static double ZonalRain(double lat) => Table(T_RAIN, lat);
        public static void WindAt(double lat, out double east, out double north) { east = Table(T_WIND, lat, 1); double p = Table(T_WIND, lat, 2); north = lat < 0 ? -p : p; }
        public static double Evaporation(double T) => Js.Max(E_min, E_base + E_per * (T > 0 ? T : 0));
        public static double RunoffOf(double P, double PET)
        {
            if (P <= 0) return 0;
            double phi = PET / P, e = 1 + phi - DMath.Pow(1 + DMath.Pow(phi, 2.6), 1 / 2.6);
            return DMath.Clamp(P * (1 - e), 0, P);
        }

        public sealed class ClimateGridData { public double[] tSea, rain, moist, runoff, windE, windN; }
        static ClimateGridData CG; static readonly object gate = new object();
        public static ClimateGridData ClimateGrid()
        {
            lock (gate)
            {
                if (CG != null) return CG;
                var G = Geo.GeoGrid(); var g = G.grid; int N = g.N; var nb = g.nb; var C = g.centres; var M = CL["march"];
                var tSea = new double[N]; var rain = new double[N]; var moist = new double[N]; var runoff = new double[N]; var windE = new double[N]; var windN = new double[N];
                var DI = new int[N * 4]; var DW = new double[N * 4]; var rise = new double[N]; var stepKm = new double[N];
                for (int i = 0; i < N; i++)
                {
                    double x = C[i * 3], y = C[i * 3 + 1], z = C[i * 3 + 2], lat = LatOf(x, y, z); WindAt(lat, out double w0, out double w1);
                    double r = DMath.Hypot(x, z); if (r == 0) r = 1e-9;
                    windE[i] = w0; windN[i] = w1;
                    double wx = w0 * z / r - w1 * x * y / r, wy = w1 * r, wz = -w0 * x / r - w1 * z * y / r, wl = Math.Sqrt(wx * wx + wy * wy + wz * wz); if (wl == 0) wl = 1;
                    double step = g.len[i * 8], ux = x - wx / wl * step, uy = y - wy / wl * step, uz = z - wz / wl * step, ul = Math.Sqrt(ux * ux + uy * uy + uz * uz);
                    g.Weights(ux / ul, uy / ul, uz / ul, out int a0, out int a1, out int a2, out int a3, out double b0, out double b1, out double b2, out double b3);
                    DI[i * 4] = a0; DI[i * 4 + 1] = a1; DI[i * 4 + 2] = a2; DI[i * 4 + 3] = a3; DW[i * 4] = b0; DW[i * 4 + 1] = b1; DW[i * 4 + 2] = b2; DW[i * 4 + 3] = b3;
                    double hu = 0;
                    for (int k = 0; k < 4; k++) hu += G.h[DI[i * 4 + k]] * DW[i * 4 + k];
                    rise[i] = G.h[i] > 0 ? G.h[i] - (hu > 0 ? hu : 0) : 0;
                    stepKm[i] = step * RKM;
                }
                double mStart = M["start"].D, mSea = M["sea"].D, mLand = M["land"].D, mLift = M["lift"].D, mMix = M["mix"].D, mMixEq = M["mixEquator"].D, mWindward = M["windward"].D; int sweeps = M["sweeps"].I;
                var m = new double[N]; for (int i = 0; i < N; i++) m[i] = mStart; var m2 = new double[N];
                var fill = new double[N]; var dry = new double[N]; var mix = new double[N];
                for (int i = 0; i < N; i++)
                {
                    double s = stepKm[i] / 100;
                    fill[i] = G.sea[i] != 0 ? 1 - DMath.Exp(-mSea * s) : 0;
                    double lat = LatOf(C[i * 3], C[i * 3 + 1], C[i * 3 + 2]), al = lat < 0 ? -lat : lat;
                    mix[i] = mMix + (mMixEq - mMix) * (al < 10 ? 1 - al / 10 : 0);
                    dry[i] = G.sea[i] != 0 ? 1 : DMath.Exp(-mLand * s * (1 - Table(T_RECYCLE, lat, 1))) * (rise[i] > 0 ? DMath.Exp(-mLift * rise[i] / 1000) : 1);
                }
                for (int it = 0; it < sweeps; it++)
                {
                    for (int i = 0; i < N; i++)
                    {
                        int j = i * 4;
                        double v = m[DI[j]] * DW[j] + m[DI[j + 1]] * DW[j + 1] + m[DI[j + 2]] * DW[j + 2] + m[DI[j + 3]] * DW[j + 3];
                        double a = 0; int c = 0;
                        for (int d = 0; d < 8; d++) { int k = nb[i * 8 + d]; if (k >= 0) { a += m[k]; c++; } }
                        v = v * (1 - mix[i]) + a / c * mix[i];
                        v += (1 - v) * fill[i]; v *= dry[i];
                        m2[i] = v;
                    }
                    var t = m; m = m2; m2 = t;
                }
                double Icold = CL["interior"]["cold"].D, Ifar = CL["interior"]["far"].D;
                for (int i = 0; i < N; i++)
                {
                    double lat = LatOf(C[i * 3], C[i * 3 + 1], C[i * 3 + 2]);
                    double fl = Table(T_ITCZ, lat, 1), mi = m[i] > fl ? m[i] : fl;
                    moist[i] = mi;
                    rain[i] = ZonalRain(lat) * mi * (1 + mWindward * DMath.Clamp(rise[i] / 1000, 0, 2));
                    double land = G.sea[i] != 0 ? 0 : 1;
                    tSea[i] = ZonalTemperature(lat) - land * Icold * DMath.Clamp(G.coastKm[i] / Ifar, 0, 1) * DMath.Clamp((lat < 0 ? -lat : lat) / 60, 0, 1);
                    double T = tSea[i] - LAPSE * (G.h[i] > 0 ? G.h[i] : 0) / 1000;
                    runoff[i] = land != 0 ? RunoffOf(rain[i], Evaporation(T)) : 0;
                }
                CG = new ClimateGridData { tSea = tSea, rain = rain, moist = moist, runoff = runoff, windE = windE, windN = windN };
                return CG;
            }
        }

        /// <summary>The climate at a unit vector, h its height (climate.js climateAt).</summary>
        public static ClimateSample ClimateAt(double x, double y, double z, double h)
        {
            var g = Geo.GeoGrid(); var c = ClimateGrid(); var G = g.grid;
            G.Weights(x, y, z, out int i0, out int i1, out int i2, out int i3, out double w0, out double w1, out double w2, out double w3);
            double At(double[] F) => F[i0] * w0 + F[i1] * w1 + F[i2] * w2 + F[i3] * w3;
            var o = new ClimateSample();
            double lat = LatOf(x, y, z), T = At(c.tSea) - LAPSE * (h > 0 ? h : 0) / 1000, E = Evaporation(T), rain = At(c.rain);
            o.temperature = T; o.rain = rain; o.moist = At(c.moist); o.evaporation = E; o.aridity = rain / E;
            WindAt(lat, out o.windE, out o.windN); o.lat = lat; o.coastKm = At(g.coastKm);
            o.biome = BiomeOf(h, T, o.aridity);
            return o;
        }

        /// <summary>The families' weights at temperature T and aridity A (FAMILIES order), into w[0..3].</summary>
        public static void FamilyWeights(double T, double A, Span<double> w)
        {
            double tr = DMath.Smooth(BT_above - BT_span, BT_above + BT_span, T);
            double cold = DMath.Smooth(BB_below + BB_span, BB_below - BB_span, T);
            double dry = DMath.Smooth(BA_below + BA_span, BA_below - BA_span, A);
            w[0] = tr * (1 - dry) * (1 - cold); w[1] = (1 - tr) * (1 - dry) * (1 - cold); w[2] = cold; w[3] = dry * (1 - cold);
        }
        public static string BiomeOf(double h, double T, double aridity)
        {
            if (h < 0) return "ocean";
            if (T < G_snow) return "snow";
            if (T < G_tree) return "tundra";
            Span<double> FW = stackalloc double[4];
            FamilyWeights(T, aridity, FW);
            int k = 0; for (int f = 1; f < 4; f++) if (FW[f] > FW[k]) k = f;
            return FAMILIES[k];
        }
    }
}
