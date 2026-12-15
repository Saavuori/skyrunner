// A port of src/world/biome.js: the biome at a point (the families' weights, forest, tundra, rock, snow, beach, the
// colour seen from the air and the detail layers' weights), from the slow climate and the ground's height and slope.
// BiomeResult is a value type with fixed-size fields (no arrays), so a tile job can fill thousands without allocating.
using System;

namespace SkyRunner.Core
{
    public struct SlowClimate { public double tSea, rain, coastKm; }

    public struct BiomeResult
    {
        public double w0, w1, w2, w3;            // the families' weights (FAMILIES order)
        public double T, A, forest, tundra, rock, snow, beach, sea, cover;
        public double r, g, b;                    // sRGB 0..255
        public double l0, l1, l2, l3, l4, l5, l6, l7;   // the detail layers (LAYERS order)
        public double W(int f) => f == 0 ? w0 : f == 1 ? w1 : f == 2 ? w2 : w3;
        public double Layer(int i) { switch (i) { case 0: return l0; case 1: return l1; case 2: return l2; case 3: return l3; case 4: return l4; case 5: return l5; case 6: return l6; default: return l7; } }
    }

    public static class Biome
    {
        static readonly JsonNode BD = SkyData.Module("biomes");
        static readonly JsonNode BC = BD["CLIMATE"], GROUND = BD["GROUND"], PALETTE = BD["PALETTE"];
        static readonly string[] FAMILIES = BD["FAMILIES"].Strings(), LAYERS = BD["LAYERS"].Strings();
        static readonly double LAPSE = SkyData.Module("geo")["CLIMATE"]["lapse"].D;
        static readonly double KM = Planet.RADIUS / 1000;
        static readonly double KW = KM / BC["warp"]["wavelength"].D, AW = BC["warp"]["amp"].D / KM, KJ = KM / BC["jitter"]["wavelength"].D;
        static readonly double J_temp = BC["jitter"]["temperature"].D, J_arid = BC["jitter"]["aridity"].D;
        static readonly Octaves[] OW = { new Octaves(BC["warp"]["octaves"].I, 0xb10e0 + 0 * 977), new Octaves(BC["warp"]["octaves"].I, 0xb10e0 + 1 * 977), new Octaves(BC["warp"]["octaves"].I, 0xb10e0 + 2 * 977) };
        static readonly Octaves[] OJ = { new Octaves(BC["jitter"]["octaves"].I, 0xb1e70 + 0 * 131), new Octaves(BC["jitter"]["octaves"].I, 0xb1e70 + 1 * 131) };
        static readonly double KP = Planet.RADIUS / GROUND["patches"]["wavelength"].D, P_edge = GROUND["patches"]["edge"].D;
        static readonly Octaves OP = new Octaves(GROUND["patches"]["octaves"].I, 0xf0e57);
        static readonly double KV = Planet.RADIUS / GROUND["variation"]["wavelength"].D, V_amount = GROUND["variation"]["amount"].D;
        static readonly Octaves OV = new Octaves(GROUND["variation"]["octaves"].I, 0x7a21a);
        static readonly double COAST_WET = BC["coast"]["wet"].D, COAST_KM = BC["coast"]["km"].D;
        static readonly double G_treeBelow = GROUND["treeline"]["below"].D, G_treeSpan = GROUND["treeline"]["span"].D, G_snowBelow = GROUND["snow"]["below"].D, G_snowSpan = GROUND["snow"]["span"].D,
            G_rockFrom = GROUND["rock"]["from"].D, G_rockFull = GROUND["rock"]["full"].D, G_rockAlpine = GROUND["rock"]["alpine"].D, G_beachTop = GROUND["beach"]["top"].D, G_beachSlope = GROUND["beach"]["slope"].D;
        static readonly double[] COV_A0 = new double[4], COV_A1 = new double[4], COV_C0 = new double[4], COV_C1 = new double[4];

        static double[] Rgb(string s) => new double[] { Convert.ToInt32(s.Substring(1, 2), 16), Convert.ToInt32(s.Substring(3, 2), 16), Convert.ToInt32(s.Substring(5, 2), 16) };
        static readonly double[][] P_OPEN = new double[4][], P_DRY = new double[4][], P_FOREST = new double[4][];
        static readonly double[] TUNDRA = Rgb(PALETTE["tundra"].S), ROCK = Rgb(PALETTE["rock"].S), AROCK = Rgb(PALETTE["aridRock"].S), SNOW = Rgb(PALETTE["snow"].S), BEACH = Rgb(PALETTE["beach"].S), SHINGLE = Rgb(PALETTE["shingle"].S);
        static readonly double[] SEABED = Rgb(SkyData.Module("terrain")["COLOURS"]["seabed"].S), SHALLOWS = Rgb(SkyData.Module("terrain")["COLOURS"]["shallows"].S);
        static readonly int LT, LM, LF, LN, LD, LS, LR, LW;

        static Biome()
        {
            for (int f = 0; f < 4; f++)
            {
                var p = PALETTE[FAMILIES[f]]; P_OPEN[f] = Rgb(p["open"].S); P_DRY[f] = Rgb(p["dry"].S); P_FOREST[f] = Rgb(p["forest"].S);
                var c = GROUND["cover"][FAMILIES[f]]; COV_A0[f] = c["a"][0].D; COV_A1[f] = c["a"][1].D; COV_C0[f] = c["cover"][0].D; COV_C1[f] = c["cover"][1].D;
            }
            int L(string k) => Array.IndexOf(LAYERS, k);
            LT = L("tropical_grass"); LM = L("meadow_grass"); LF = L("forest_floor"); LN = L("needle_moss"); LD = L("dry_earth"); LS = L("desert_sand"); LR = L("granite_rock"); LW = L("snow");
        }

        public static SlowClimate Slow(double x, double y, double z)
        {
            var G = Geo.GeoGrid(); var CG = Climate.ClimateGrid();
            double qx = x + AW * DMath.Fbm3(x * KW, y * KW, z * KW, OW[0]), qy = y + AW * DMath.Fbm3(x * KW, y * KW, z * KW, OW[1]), qz = z + AW * DMath.Fbm3(x * KW, y * KW, z * KW, OW[2]);
            double l = Math.Sqrt(qx * qx + qy * qy + qz * qz);
            G.grid.Weights(qx / l, qy / l, qz / l, out int i0, out int i1, out int i2, out int i3, out double w0, out double w1, out double w2, out double w3);
            double At(double[] F) => F[i0] * w0 + F[i1] * w1 + F[i2] * w2 + F[i3] * w3;
            SlowClimate o;
            o.tSea = At(CG.tSea) + J_temp * 2.5 * DMath.Fbm3(x * KJ, y * KJ, z * KJ, OJ[0]);
            o.rain = At(CG.rain) * (1 + J_arid * 2.5 * DMath.Fbm3(x * KJ, y * KJ, z * KJ, OJ[1]));
            o.coastKm = At(G.coastKm);
            return o;
        }

        static double CoverOf(int f, double A) => COV_C0[f] + (COV_C1[f] - COV_C0[f]) * DMath.Smooth(COV_A0[f], COV_A1[f], A);

        public static BiomeResult At(double x, double y, double z, double h, double s) => At(x, y, z, h, s, Slow(x, y, z));
        public static BiomeResult At(double x, double y, double z, double h, double s, in SlowClimate S)
        {
            var o = new BiomeResult();
            Span<double> w = stackalloc double[4], lay = stackalloc double[8], col = stackalloc double[3], C1 = stackalloc double[3], C2 = stackalloc double[3];
            double T = S.tSea - LAPSE * (h > 0 ? h : 0) / 1000;
            double A = S.rain / Climate.Evaporation(T) * (1 + COAST_WET * DMath.Smooth(COAST_KM, 0, S.coastKm));
            o.T = T; o.A = A;
            Climate.FamilyWeights(T, A, w);
            if (h < 0)
            {
                o.sea = 1;
                Mixc(col, SHALLOWS, SEABED, DMath.Smooth(0, 18, -h));
                lay[LS] = 1;
                return Finish(ref o, w, lay, col);
            }
            double tundra = DMath.Smooth(G_treeBelow + G_treeSpan, G_treeBelow - G_treeSpan, T);
            double snow = DMath.Smooth(G_snowBelow + G_snowSpan, G_snowBelow - G_snowSpan, T) * (1 - 0.65 * DMath.Smooth(0.7, 1.2, s));
            double rock = DMath.Smooth(G_rockFrom - G_rockAlpine * tundra, G_rockFull - G_rockAlpine * tundra, s);
            double beach = (1 - DMath.Smooth(G_beachTop * 0.5, G_beachTop, h)) * (1 - DMath.Smooth(G_beachSlope, G_beachSlope * 2, s));
            double cover = 0;
            for (int f = 0; f < 4; f++) if (w[f] > 0) cover += w[f] * CoverOf(f, A);
            cover *= (1 - tundra) * (1 - DMath.Smooth(0.45, 0.8, s)) * (1 - beach);
            double q = DMath.Clamp(0.5 + 2.2 * DMath.Fbm3(x * KP, y * KP, z * KP, OP), 0, 1), e = P_edge;
            double forest = cover > 0 ? DMath.Smooth(1 - cover - e, 1 - cover + e, q) * DMath.Smooth(0, 0.08, cover) : 0;
            o.forest = forest; o.tundra = tundra; o.rock = rock; o.snow = snow; o.beach = beach; o.cover = cover;

            double dryT = 1 - DMath.Smooth(0.3, 0.75, A), sandy = 1 - DMath.Smooth(0.06, 0.16, A);
            for (int f = 0; f < 4; f++)
            {
                double wf = w[f];
                if (wf <= 0) continue;
                double d = f == 3 ? sandy : dryT;
                Mixc(C1, P_OPEN[f], P_DRY[f], d); Mixc(C1, C1, P_FOREST[f], forest);
                col[0] += C1[0] * wf; col[1] += C1[1] * wf; col[2] += C1[2] * wf;
                double fo = forest * wf, op = (1 - forest) * wf;
                if (f == 0) { lay[LF] += fo; lay[LT] += op * (1 - d * 0.6); lay[LD] += op * d * 0.6; }
                else if (f == 1) { lay[LF] += fo; lay[LM] += op * (1 - d * 0.5); lay[LD] += op * d * 0.5; }
                else if (f == 2) { lay[LN] += wf; }
                else { lay[LS] += wf * d + fo * 0; lay[LD] += wf * (1 - d); }
            }
            Over(col, lay, TUNDRA, tundra * (1 - w[3]) * 0.85, LN);
            if (w[3] > 0.5) { Mixc(C2, ROCK, AROCK, DMath.Smooth(0.5, 0.9, w[3])); Over(col, lay, C2, rock, LR); } else Over(col, lay, ROCK, rock, LR);
            Over(col, lay, SNOW, snow, LW);
            Mixc(C2, BEACH, SHINGLE, DMath.Smooth(0.3, 0.8, w[2])); Over(col, lay, C2, beach, w[2] > 0.5 ? LR : LS);
            double v = 1 + V_amount * 2.5 * DMath.Fbm3(x * KV, y * KV, z * KV, OV) * (1 - snow);
            col[0] = DMath.Clamp(col[0] * v, 0, 255); col[1] = DMath.Clamp(col[1] * v, 0, 255); col[2] = DMath.Clamp(col[2] * v, 0, 255);
            return Finish(ref o, w, lay, col);
        }
        static BiomeResult Finish(ref BiomeResult o, Span<double> w, Span<double> lay, Span<double> col)
        {
            o.w0 = w[0]; o.w1 = w[1]; o.w2 = w[2]; o.w3 = w[3];
            o.l0 = lay[0]; o.l1 = lay[1]; o.l2 = lay[2]; o.l3 = lay[3]; o.l4 = lay[4]; o.l5 = lay[5]; o.l6 = lay[6]; o.l7 = lay[7];
            o.r = col[0]; o.g = col[1]; o.b = col[2];
            return o;
        }
        static void Mixc(Span<double> o, ReadOnlySpan<double> a, ReadOnlySpan<double> b, double t) { o[0] = a[0] + (b[0] - a[0]) * t; o[1] = a[1] + (b[1] - a[1]) * t; o[2] = a[2] + (b[2] - a[2]) * t; }
        static void Over(Span<double> col, Span<double> lay, ReadOnlySpan<double> c, double t, int k)
        {
            if (t <= 0) return;
            Mixc(col, col, c, t);
            for (int i = 0; i < 8; i++) lay[i] *= 1 - t;
            lay[k] += t;
        }

        /// <summary>The dominant family's index into FAMILIES, or −1 under the sea.</summary>
        public static int FamilyAt(in BiomeResult b) { if (b.sea != 0) return -1; int k = 0; for (int f = 1; f < 4; f++) if (b.W(f) > b.W(k)) k = f; return k; }
    }
}
