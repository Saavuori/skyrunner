// A port of src/world/tilegen.js: one streamed terrain tile's arrays (heights, directions from the tile's centre,
// slopes, colours, the detail layers' weights) and its plants and rocks. The arrays have the JS build's own types
// (float for Float32Array, byte for Uint8Array) and are filled with its conversions, so a tile's digest matches the
// web build's. The props' lists grow (as the JS arrays do); a Burst job would size them by the tile's cap instead.
using System;
using System.Collections.Generic;

namespace SkyRunner.Core
{
    public sealed class TileProps { public int n; public float[] at, y, s, yaw; public byte[] kind, tint; }
    public sealed class TileResult
    {
        public D3 c; public double[] tx, ty; public double size, minH, maxH; public bool empty;
        public bool hasSite; public double siteKey; public Site site;
        public int orgX, orgY;
        public float[] pos, h, grad; public byte[] col, lay0, lay1;
        public TileProps props;
    }

    public static class TileGen
    {
        static readonly JsonNode TILES = SkyData.Module("terrain")["TILES"], BD = SkyData.Module("biomes");
        static readonly JsonNode PLANTS = BD["PLANTS"];
        static readonly string[] FAMILIES = BD["FAMILIES"].Strings();
        sealed class Kind { public string model; public double s0, s1; }
        static readonly Kind[] KINDS;
        sealed class Table { public int[] k; public double[] b; }
        sealed class Rule { public double forest, open, rocks, steep; public Table plants, openPlants, coastPlants, rockKinds; }
        static readonly Rule[] RULES;
        static readonly double MAXP, P_slope, P_above; static readonly int P_level; static readonly double[] P_share;
        const uint SEEDP = 0x5a4b10e5; const int SLOWN = 8;

        static TileGen()
        {
            var K = BD["KINDS"]; KINDS = new Kind[K.Count]; var KI = new Dictionary<string, int>();
            for (int i = 0; i < K.Count; i++) { KINDS[i] = new Kind { model = K[i]["model"].S, s0 = K[i]["scale"][0].D, s1 = K[i]["scale"][1].D }; KI[KINDS[i].model] = i; }
            Table T(JsonNode o)
            {
                if (o == null || o.Kind != JsonKind.Object) return null;
                double t = 0; foreach (var kv in o.Fields) t += kv.Value.D;
                var tb = new Table { k = new int[o.Count], b = new double[o.Count] }; double c = 0; int i = 0;
                foreach (var kv in o.Fields) { tb.k[i] = KI[kv.Key]; tb.b[i] = (c += kv.Value.D) / t; i++; }
                return tb;
            }
            double N(JsonNode r, string k) { var v = r.Get(k); return v != null && v.Kind == JsonKind.Number ? v.Number : 0; }
            RULES = new Rule[5];
            for (int f = 0; f < 5; f++)
            {
                var r = PLANTS[f < 4 ? FAMILIES[f] : "tundra"];
                RULES[f] = new Rule { forest = N(r, "forest"), open = N(r, "open"), rocks = N(r, "rocks"), steep = N(r, "steep"),
                    plants = T(r.Get("plants")), openPlants = T(r.Get("openPlants")), coastPlants = T(r.Get("coastPlants")), rockKinds = T(r.Get("rockKinds")) };
            }
            P_slope = PLANTS["slope"].D; P_above = PLANTS["above"].D; P_level = PLANTS["level"].I; P_share = PLANTS["share"].Doubles();
            double m = double.NegativeInfinity;
            foreach (var r in RULES) m = Js.Max(m, Js.Max(r.forest, r.open) + r.rocks * (1 + r.steep * P_slope));
            MAXP = m;
        }
        static int Pick(Table T, double r) { for (int i = 0; i < T.k.Length; i++) if (r < T.b[i]) return T.k[i]; return T.k[T.k.Length - 1]; }
        static double Sq(double v) => v * v;

        public static int[] TileIndex(int N)
        {
            int W = N + 1, G = W * W; var idx = new List<int>();
            for (int j = 0; j < N; j++) for (int i = 0; i < N; i++) { int a = j * W + i, b = a + 1, c = a + W + 1, d = a + W; idx.Add(a); idx.Add(b); idx.Add(c); idx.Add(a); idx.Add(c); idx.Add(d); }
            int Edge(int e, int k) => e == 0 ? k : e == 1 ? k * W + N : e == 2 ? N * W + k : k * W;
            for (int e = 0; e < 4; e++) for (int k = 0; k < N; k++)
            {
                int g0 = Edge(e, k), g1 = Edge(e, k + 1), s0 = G + e * W + k, s1 = s0 + 1;
                idx.Add(g0); idx.Add(s0); idx.Add(g1); idx.Add(g1); idx.Add(s0); idx.Add(s1);
            }
            return idx.ToArray();
        }
        public static int TileVertices(int N) => (N + 1) * (N + 1) + 4 * (N + 1);

        static double[] SlowGrid(in Tile t)
        {
            int n = SLOWN + 1; var F = new double[n * n * 3];
            for (int j = 0; j < n; j++) for (int i = 0; i < n; i++)
            {
                var p = Planet.TileToUnit(t, i / (double)SLOWN, j / (double)SLOWN); int o = (j * n + i) * 3;
                var S = Biome.Slow(p.x, p.y, p.z);
                F[o] = S.tSea; F[o + 1] = S.rain; F[o + 2] = S.coastKm;
            }
            return F;
        }
        static SlowClimate SlowAt(double[] F, double u, double v)
        {
            int n = SLOWN + 1; double x = DMath.Clamp(u, 0, 1) * SLOWN, y = DMath.Clamp(v, 0, 1) * SLOWN;
            int i = (int)Js.Min(SLOWN - 1, Math.Floor(x)), j = (int)Js.Min(SLOWN - 1, Math.Floor(y)); double a = x - i, b = y - j;
            int o = (j * n + i) * 3, r = n * 3;
            double f(int k) => (F[o + k] * (1 - a) + F[o + 3 + k] * a) * (1 - b) + (F[o + r + k] * (1 - a) + F[o + r + 3 + k] * a) * b;
            SlowClimate S; S.tSea = f(0); S.rain = f(1); S.coastKm = f(2);
            return S;
        }

        /// <summary>One tile's arrays (tilegen.js buildTile). props: the plants' density (0 for none).</summary>
        public static TileResult BuildTile(in Tile t, int N, double props = 0)
        {
            double R = Planet.RADIUS;
            int k = 31 - Js.Clz32((uint)N), step = 1 << (Height.LATTICE - t.level - k), X0 = t.x * N * step, Y0 = t.y * N * step;
            var c = Planet.TileToUnit(t); int W = N + 1, B = N + 3, G = W * W, V = G + 4 * W;
            int sh = t.level - 9; Site site = sh >= 0 ? Sites.Get(t.face, t.x >> sh, t.y >> sh) : null;
            var P = new double[B * B * 3]; var H = new double[B * B];
            for (int j = -1; j <= N + 1; j++) for (int i = -1; i <= N + 1; i++)
            {
                var p = Planet.TileToUnit(t.face, Height.LATTICE, X0 + i * step, Y0 + j * step, 0, 0); int o = (j + 1) * B + i + 1;
                P[o * 3] = p.x; P[o * 3 + 1] = p.y; P[o * 3 + 2] = p.z;
                H[o] = Height.HeightXYZ(p.x, p.y, p.z, site);
            }
            double At(int i, int j, int a) => P[((j + 1) * B + i + 1) * 3 + a];
            var tx = new double[3]; for (int a = 0; a < 3; a++) tx[a] = At(N, N >> 1, a) - At(0, N >> 1, a);
            double Dot(double[] u, double[] v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
            double[] Unit(double[] v) { double l = Math.Sqrt(Dot(v, v)); v[0] /= l; v[1] /= l; v[2] /= l; return v; }
            var ca = new[] { c.x, c.y, c.z };
            { double d = Dot(tx, ca); for (int a = 0; a < 3; a++) tx[a] -= d * ca[a]; Unit(tx); }
            var ty = Unit(new[] { ca[1] * tx[2] - ca[2] * tx[1], ca[2] * tx[0] - ca[0] * tx[2], ca[0] * tx[1] - ca[1] * tx[0] });
            double minH = double.PositiveInfinity, maxH = double.NegativeInfinity;
            for (int j = 0; j <= N; j++) for (int i = 0; i <= N; i++) { double v = H[(j + 1) * B + i + 1]; if (v < minH) minH = v; if (v > maxH) maxH = v; }
            double size = R * Math.Sqrt(Sq(At(N, 0, 0) - At(0, N, 0)) + Sq(At(N, 0, 1) - At(0, N, 1)) + Sq(At(N, 0, 2) - At(0, N, 2))) / 1.4142135623730951;
            var outp = new TileResult { c = c, tx = tx, ty = ty, size = size, minH = minH, maxH = maxH, empty = maxH < TILES["sea"].D };
            if (sh >= 0) { outp.hasSite = true; outp.siteKey = Sites.CellKey(t.face, t.x >> sh, t.y >> sh); outp.site = site; }
            if (outp.empty) return outp;

            var pos = new float[V * 3]; var h = new float[V]; var grad = new float[V * 2]; var col = new byte[V * 4]; var lay0 = new byte[V * 4]; var lay1 = new byte[V * 4];
            double cell = size / N; var slow = SlowGrid(t);
            outp.orgX = X0 % 256; outp.orgY = Y0 % 256;
            double Dl(int o1, int o2) => R * Math.Sqrt(Sq(P[o1 * 3] - P[o2 * 3]) + Sq(P[o1 * 3 + 1] - P[o2 * 3 + 1]) + Sq(P[o1 * 3 + 2] - P[o2 * 3 + 2]));
            for (int j = 0; j <= N; j++) for (int i = 0; i <= N; i++)
            {
                int o = (j + 1) * B + i + 1, v = j * W + i;
                for (int a = 0; a < 3; a++) pos[v * 3 + a] = (float)(P[o * 3 + a] - ca[a]);
                h[v] = (float)H[o];
                double gx = (H[o + 1] - H[o - 1]) / Dl(o + 1, o - 1), gy = (H[o + B] - H[o - B]) / Dl(o + B, o - B);
                grad[v * 2] = (float)gx; grad[v * 2 + 1] = (float)gy;
                var b = Biome.At(P[o * 3], P[o * 3 + 1], P[o * 3 + 2], H[o], Math.Sqrt(gx * gx + gy * gy), SlowAt(slow, i / (double)N, j / (double)N));
                col[v * 4] = Js.ToUint8(b.r + 0.5); col[v * 4 + 1] = Js.ToUint8(b.g + 0.5); col[v * 4 + 2] = Js.ToUint8(b.b + 0.5); col[v * 4 + 3] = 255;
                double sum = 0; int big = 0;
                for (int q = 0; q < 8; q++)
                {
                    double qv = Js.Round(b.Layer(q) * 255);
                    (q < 4 ? lay0 : lay1)[v * 4 + (q & 3)] = Js.ToUint8(qv); sum += qv;
                    if (b.Layer(q) > b.Layer(big)) big = q;
                }
                var L = big < 4 ? lay0 : lay1; int li = v * 4 + (big & 3);
                L[li] = Js.ToUint8(L[li] + (255 - sum));
            }
            double drop = TILES["skirt"]["base"].D + TILES["skirt"]["perCell"].D * cell;
            int Edge(int e, int q) => e == 0 ? q : e == 1 ? q * W + N : e == 2 ? N * W + q : q * W;
            for (int e = 0; e < 4; e++) for (int q = 0; q <= N; q++)
            {
                int g = Edge(e, q), s = G + e * W + q;
                pos[s * 3] = pos[g * 3]; pos[s * 3 + 1] = pos[g * 3 + 1]; pos[s * 3 + 2] = pos[g * 3 + 2];
                h[s] = (float)(h[g] - drop); grad[s * 2] = grad[g * 2]; grad[s * 2 + 1] = grad[g * 2 + 1];
                for (int a = 0; a < 4; a++) col[s * 4 + a] = col[g * 4 + a];
                for (int a = 0; a < 4; a++) { lay0[s * 4 + a] = lay0[g * 4 + a]; lay1[s * 4 + a] = lay1[g * 4 + a]; }
            }
            outp.pos = pos; outp.h = h; outp.grad = grad; outp.col = col; outp.lay0 = lay0; outp.lay1 = lay1;

            int si = Height.LATTICE - k - t.level;
            double share = si >= 0 && si < P_share.Length ? P_share[si] : 0;
            if (props > 0 && t.level >= P_level && share > 0)
            {
                int span = N * step; double dens = props * share, cut = MAXP * dens;
                var A = new List<float>(); var Y = new List<float>(); var Sc = new List<float>(); var Yaw = new List<float>(); var Kd = new List<byte>(); var Tn = new List<byte>();
                uint seed = SEEDP ^ unchecked((uint)((t.face + 1) * 0x27d4eb2d));
                for (int Yl = 0; Yl < span; Yl++) for (int Xl = 0; Xl < span; Xl++)
                {
                    uint hs = DMath.Hash3(X0 + Xl, Y0 + Yl, t.face, seed); double u = DMath.U01(hs);
                    if (u >= cut) continue;
                    uint h2 = DMath.Mix32(hs ^ 0x68e31da4), h3 = DMath.Mix32(unchecked(h2 + 0x1b56c4e9)), h4 = DMath.Mix32(h3 ^ 0x3c6ef372), h5 = DMath.Mix32(unchecked(h4 + 0x7f4a7c15));
                    double fx = DMath.U01(h2), fy = DMath.U01(h3);
                    double cx = (Xl + fx) / step, cy = (Yl + fy) / step; int gi = (int)Js.Min(N - 1, Math.Floor(cx)), gj = (int)Js.Min(N - 1, Math.Floor(cy)); double ax = cx - gi, ay = cy - gj;
                    int v00 = gj * W + gi; double h00 = h[v00], h10 = h[v00 + 1], h11 = h[v00 + W + 1], h01 = h[v00 + W];
                    double y = ax >= ay ? h00 + (h10 - h00) * ax + (h11 - h10) * ay : h00 + (h11 - h01) * ax + (h01 - h00) * ay;
                    if (y < P_above) continue;
                    double gx = grad[v00 * 2], gy = grad[v00 * 2 + 1], sl = Math.Sqrt(gx * gx + gy * gy);
                    if (sl > P_slope) continue;
                    var p = Planet.TileToUnit(t.face, Height.LATTICE, X0 + Xl, Y0 + Yl, fx, fy);
                    var b = Biome.At(p.x, p.y, p.z, y, sl, SlowAt(slow, cx / N, cy / N));
                    if (b.snow > 0.5 || b.beach > 0.4) continue;
                    if (site != null && !Sites.ClearAt(site, p)) continue;
                    double pl = 0, rk = 0, tu = b.tundra, fo = b.forest;
                    for (int f = 0; f < 4; f++) { double wf = b.W(f); if (wf > 0) { var Rf = RULES[f]; pl += wf * (fo * Rf.forest + (1 - fo) * Rf.open); rk += wf * Rf.rocks * (1 + Rf.steep * sl); } }
                    var RT = RULES[4];
                    pl = pl * (1 - tu) + tu * RT.open; rk = rk * (1 - tu) + tu * RT.rocks * (1 + 3 * sl);
                    if (u >= (pl + rk) * dens) continue;
                    double r1 = DMath.U01(h4), r2 = DMath.U01(h5);
                    int fam = 4;
                    if (r1 >= tu)
                    {
                        double acc = 0, d = 1 - tu, x = (r1 - tu) / (d != 0 ? d : 1); fam = 3;
                        for (int q = 0; q < 4; q++) { acc += b.W(q); if (x < acc) { fam = q; break; } }
                    }
                    int kind;
                    if (u >= pl * dens) kind = Pick(RULES[fam].rockKinds ?? RULES[4].rockKinds, r2);
                    else
                    {
                        var Rf = RULES[fam]; bool under = DMath.U01(DMath.Mix32(h5 ^ 0x2545f491)) < fo;
                        kind = Pick(fam == 0 && y < 12 && Rf.coastPlants != null ? Rf.coastPlants : under && Rf.plants != null ? Rf.plants : Rf.openPlants ?? Rf.plants, r2);
                    }
                    var Kk = KINDS[kind]; uint h6 = DMath.Mix32(h5 ^ 0x51ed270b);
                    A.Add((float)(p.x - c.x)); A.Add((float)(p.y - c.y)); A.Add((float)(p.z - c.z)); Y.Add((float)y);
                    Sc.Add((float)(Kk.s0 + (Kk.s1 - Kk.s0) * DMath.U01(h6))); Yaw.Add((float)(DMath.U01(DMath.Mix32(unchecked(h6 + 0x6a09e667))) * 6.2831853));
                    Kd.Add((byte)kind); Tn.Add((byte)(h6 >> 24));
                }
                outp.props = new TileProps { n = Y.Count, at = A.ToArray(), y = Y.ToArray(), s = Sc.ToArray(), yaw = Yaw.ToArray(), kind = Kd.ToArray(), tint = Tn.ToArray() };
            }
            return outp;
        }
    }
}
