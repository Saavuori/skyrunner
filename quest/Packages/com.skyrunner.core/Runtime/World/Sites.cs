// A port of the deterministic part of src/world/sites.js: each terrain tile's candidate spots, its settlement (or
// none), the settlement's strip and the ground levelled under it (padAt), and where plants may grow (clearAt). The
// houses' layout and models (houseModels, gateway, cellsNear...) are drawing and game logic: not ported yet.
using System;
using System.Collections.Generic;

namespace SkyRunner.Core
{
    public sealed class Spot { public double fx, fy, h, slope, tundra, score; public D3 u; public bool coast, river, lake; public double[] w; }
    public sealed class SiteStrip { public double len, hw, elev, slope, dx, dz, cut, windFrom, windSpd; public string surf; }
    public sealed class Site
    {
        public double key; public int face, x, y; public string id, strip, name, tier, family; public double[] w;
        public double score; public bool coast, river, lake; public D3 u; public SiteStrip rw; public int houses; public uint seed; public double R;
        internal LocalFrame frame;
        public LocalFrame Frame => frame ?? (frame = new LocalFrame(u));
    }

    public static class Sites
    {
        static readonly JsonNode SD = SkyData.Module("settlements");
        static readonly JsonNode CELLS = SD["CELLS"], SUIT = SD["SUIT"], TIERS = SD["TIERS"], HARD = SD["HARD"], LAYOUT = SD["LAYOUT"], STRIP = SD["STRIP"], WIND = SD["WIND"], NAMES = SD["NAMES"];
        static readonly double SPACING = SD["SPACING"].D;
        static readonly string[] FAMILIES = SkyData.Module("biomes")["FAMILIES"].Strings();
        const int L = Ids.GEN_LEVEL; static readonly int NL = 1 << L;
        static readonly double KD = Planet.RADIUS / (SUIT["density"]["wavelength"].D * 1000);
        static readonly Octaves DOPT = new Octaves(SUIT["density"]["octaves"].I, (uint)SUIT["density"]["seed"].D);
        static readonly uint CSEED = (uint)CELLS["seed"].D;
        static readonly double[] FAMW = new double[4];
        static Sites() { for (int f = 0; f < 4; f++) FAMW[f] = SUIT["family"][FAMILIES[f]].D; }

        public static double CellKey(int face, int x, int y) => ((double)face * NL + y) * NL + x;
        static uint HashOf(int face, int x, int y, int k = 0) => DMath.Hash3(x, y, face * 16 + k, CSEED);
        static double Metres(in D3 a, in D3 b) => Planet.RADIUS * DMath.Hypot(DMath.Hypot(a.x - b.x, a.y - b.y), a.z - b.z);

        // ---------- layer A: a cell's candidate spots ----------
        public sealed class Spots { public double key; public List<Spot> list; public double top; }
        static readonly Dictionary<double, Spots> A = new Dictionary<double, Spots>();
        static void Water(in D3 p, out bool river, out bool lake)
        {
            var B = Drainage.GetBasins(); int i = B.grid.CellAt(p.x, p.y, p.z);
            river = B.flow[i] >= SUIT["water"]["riverFlow"].D; lake = B.lake[i] >= 0;
        }
        public static Spots SpotsOf(int face, int x, int y)
        {
            double key = CellKey(face, x, y);
            lock (A) { if (A.TryGetValue(key, out var have)) return have; }
            int n = CELLS["spots"].I; double m = CELLS["margin"].D; var list = new List<Spot>(); var T = new Tile(face, L, x, y);
            double probe = CELLS["probe"].D; var coastRings = CELLS["coast"].Doubles();
            for (int j = 0; j < n; j++) for (int i = 0; i < n; i++)
            {
                uint hs = HashOf(face, x, y, j * n + i + 1); double jx = DMath.U01(hs), jy = DMath.U01(DMath.Mix32(hs ^ 0x9e3779b9));
                double fx = m + (i + 0.15 + 0.7 * jx) / n * (1 - 2 * m), fy = m + (j + 0.15 + 0.7 * jy) / n * (1 - 2 * m);
                var p = Planet.TileToUnit(T, fx, fy); double h = Height.RawHeightXYZ(p.x, p.y, p.z);
                if (h < SUIT["low"].D || h > SUIT["high"][1].D) continue;
                var F = new LocalFrame(p); double e = probe;
                double HAt(double ax, double az) { var q = F.ToUnit(ax, az); return Height.RawHeightXYZ(q.x, q.y, q.z); }
                double slope = Js.Max(Math.Abs(HAt(e, 0) - HAt(-e, 0)), Math.Abs(HAt(0, e) - HAt(0, -e))) / (2 * e);
                if (slope > SUIT["flat"][1].D) continue;
                bool coast = false;
                foreach (double r in coastRings)
                {
                    for (int k = 0; k < 6 && !coast; k++) { double a = k * 1.0471975511965976 + (r == coastRings[0] ? 0 : 0.5235987755982988); if (HAt(DMath.Sin(a) * r, DMath.Cos(a) * r) < 0) coast = true; }
                    if (coast) break;
                }
                Water(p, out bool river, out bool lake);
                var b = Biome.At(p.x, p.y, p.z, h, slope, Biome.Slow(p.x, p.y, p.z));
                double fam = 0;
                for (int f = 0; f < 4; f++) fam += b.W(f) * FAMW[f];
                double flat0 = SUIT["flat"][0].D, flat1 = SUIT["flat"][1].D;
                double flat = slope <= flat0 ? 1 : 1 - (slope - flat0) / (flat1 - flat0);
                double high = 1 - DMath.Smooth(SUIT["high"][0].D, SUIT["high"][1].D, h);
                double share = SUIT["density"]["share"].D, dens = 1 - share + share * DMath.Clamp(0.5 + 2.5 * DMath.Fbm3(p.x * KD, p.y * KD, p.z * KD, DOPT), 0, 1);
                double wet = (river ? SUIT["water"]["river"].D : 0) + (lake ? SUIT["water"]["lake"].D : 0) + (coast ? SUIT["water"]["coast"].D : 0);
                double score = flat * high * (0.7 + wet) * fam * dens * (1 - 0.5 * b.snow) * (1 - 0.6 * b.tundra);
                if (score < SUIT["min"].D) continue;
                list.Add(new Spot { fx = fx, fy = fy, u = p, h = h, slope = slope, coast = coast, river = river, lake = lake, w = new[] { b.w0, b.w1, b.w2, b.w3 }, tundra = b.tundra, score = score });
            }
            list.Sort((a, b) => { int c = Cmp(b.score, a.score); if (c != 0) return c; c = Cmp(a.fy, b.fy); if (c != 0) return c; return Cmp(a.fx, b.fx); });
            var s = new Spots { key = key, list = list, top = list.Count > 0 ? list[0].score : 0 };
            lock (A) { if (A.Count > 60000) A.Clear(); A[key] = s; }
            return s;
        }
        static int Cmp(double a, double b) => a < b ? -1 : a > b ? 1 : 0;

        static bool Around(int face, int x, int y, int r, Func<int, int, bool> fn)
        {
            for (int dy = -r; dy <= r; dy++) for (int dx = -r; dx <= r; dx++)
            {
                if (dx == 0 && dy == 0) continue;
                int X = x + dx, Y = y + dy;
                if (X < 0 || Y < 0 || X >= NL || Y >= NL) continue;
                if (!fn(X, Y)) return false;
            }
            return true;
        }
        static bool Beats(double sa, double ka, double sb, double kb) => sa > sb || (sa == sb && ka < kb);

        // ---------- layer B: a cell's settlement ----------
        static readonly Dictionary<double, Site> B = new Dictionary<double, Site>();
        /// <summary>The settlement in cell (face, x, y) (a level-9 tile), or null.</summary>
        public static Site Get(int face, int x, int y)
        {
            double key = CellKey(face, x, y);
            lock (B) { if (B.TryGetValue(key, out var have)) return have; }
            var s = MakeSite(face, x, y);
            lock (B) { if (B.Count > 20000) B.Clear(); B[key] = s; }
            return s;
        }
        public static Site At(in D3 p) { var t = Planet.UnitToTile(p, L); return Get(t.face, t.x, t.y); }

        static Site MakeSite(int face, int x, int y)
        {
            var S = SpotsOf(face, x, y);
            if (S.list.Count == 0) return null;
            var best = S.list[0];
            bool lose = !Around(face, x, y, 1, (X, Y) => { var o = SpotsOf(face, X, Y); if (o.list.Count == 0) return true; var b = o.list[0]; return !(Beats(b.score, o.key, best.score, S.key) && Metres(b.u, best.u) < SPACING * 1000); });
            if (lose) return null;
            bool Top(int r) => Around(face, x, y, r, (X, Y) => { var o = SpotsOf(face, X, Y); return !(o.list.Count > 0 && Beats(o.top, o.key, best.score, S.key)); });
            double mx = best.w[0]; for (int f = 1; f < 4; f++) mx = Js.Max(mx, best.w[f]);
            int fam = Array.IndexOf(best.w, mx); string family = FAMILIES[fam];
            string tier;
            if (best.score >= TIERS["hub"]["minScore"].D && Top(2)) tier = best.coast ? "port" : "hub";
            else if (best.score >= TIERS["town"]["minScore"].D && Top(1)) tier = "town";
            else if (best.coast) tier = "fishing";
            else if (best.h > HARD["high"].D || best.w[2] >= HARD["family"].D || best.w[3] >= HARD["family"].D || best.tundra > 0.5) tier = "outpost";
            else if (best.river || best.lake || best.score >= TIERS["village"]["minScore"].D) tier = "village";
            else tier = "homestead";
            var T = TIERS[tier]; uint hs = HashOf(face, x, y, 99);
            double lo = T["strip"]["len"][0].D, hi = T["strip"]["len"][1].D;
            double len = Js.Round(lo + (hi - lo) * DMath.U01(hs));
            var sf = T["surfaces"].Get(family); string surf = sf != null && sf.Kind == JsonKind.String && sf.S.Length > 0 ? sf.S : "grass";
            for (int i = 0; i < 3 && i < S.list.Count; i++)
            {
                var sp = S.list[i];
                var rw = FitStrip(face, x, y, sp, len, T["strip"]["hw"].D, surf);
                if (rw == null) continue;
                double r = DMath.U01(DMath.Mix32(hs ^ 0x51ed270b)), r2 = DMath.U01(DMath.Mix32(hs ^ 0x2545f491));
                var Na = NAMES[family]["a"]; var Nb = NAMES[family]["b"];
                string name = Na[(int)Math.Floor(r * Na.Count)].S + Nb[(int)Math.Floor(r2 * Nb.Count)].S;
                int h0 = T["houses"][0].I, h1 = T["houses"][1].I;
                int houses = h0 + (int)Math.Floor(DMath.U01(DMath.Mix32(unchecked(hs + 0x6a09e667))) * (h1 - h0 + 1));
                return new Site { key = S.key, face = face, x = x, y = y, id = Ids.GenPlaceId(face, x, y), strip = Ids.GenStripId(face, x, y), name = name, tier = tier, family = family, w = sp.w,
                    score = Js.Round(sp.score * 1000) / 1000, coast = sp.coast, river = sp.river, lake = sp.lake, u = sp.u, rw = rw, houses = houses, seed = hs, R = Js.Round(len / 2 + 250) };
            }
            return null;
        }

        // ---------- the strip ----------
        static SiteStrip FitStrip(int face, int x, int y, Spot sp, double len, double hw, string surf)
        {
            var F = new LocalFrame(sp.u); var P = STRIP; int n = P["samples"].I;
            double padEnds = P["pad"]["ends"].D, padSide = P["pad"]["side"].D, padApron = P["pad"]["apron"].D, blend = P["blend"].D;
            double HAt(double ax, double az) { var q = F.ToUnit(ax, az); return Height.RawHeightXYZ(q.x, q.y, q.z); }
            Climate.WindAt(Climate.LatOf(sp.u.x, sp.u.y, sp.u.z), out double wv0, out double wv1); double wl = DMath.Hypot(wv0, wv1); if (wl == 0) wl = 1;
            double spd = DMath.Clamp(wl * WIND["share"].D, WIND["min"].D, WIND["max"].D), from = DMath.Atan2(-wv0, -wv1);
            double wx = -DMath.Sin(from) * spd, wz = DMath.Cos(from) * spd;
            double[] lines = { -(hw + 20), 0, hw + 40, hw + 90 }; bool paved = surf == "paved";
            double maxSlope = P["maxSlope"].D, maxCut = P["maxCut"].D, minElev = P["minElev"].D, approach = P["approach"].D, windW = P["wind"].D, step = P["step"].D;
            bool have = false; double bCost = 0, bCut = 0, bDx = 0, bDz = 0, bSlope = 0, bElev = 0;
            var pts = new List<double>();
            for (double deg = 0; deg < 180; deg += step)
            {
                double a = deg * Math.PI / 180, dx = DMath.Sin(a), dz = DMath.Cos(a);
                double sa = 0, sh = 0, saa = 0, sah = 0; int k = 0; bool sea = false;
                pts.Clear();
                foreach (double c in lines) for (int i = 0; i < n; i++)
                {
                    double al = (i / (double)(n - 1) - 0.5) * (len + 2 * padEnds), X = al * dx + c * dz, Z = al * dz - c * dx, h = HAt(X, Z);
                    if (h < 0.5) sea = true;
                    pts.Add(al); pts.Add(h); sa += al; sh += h; saa += al * al; sah += al * h; k++;
                }
                if (sea) continue;
                double slope = (k * sah - sa * sh) / (k * saa - sa * sa);
                slope = paved ? 0 : DMath.Clamp(slope, -maxSlope, maxSlope);
                double elev = (sh - slope * sa) / k;
                double cut = 0;
                for (int i = 0; i < pts.Count; i += 2) cut = Js.Max(cut, Math.Abs(pts[i + 1] - (elev + slope * pts[i])));
                if (cut > maxCut) continue;
                elev = Js.Max(elev, minElev);
                bool blocked = false;
                foreach (int e in new[] { -1, 1 }) for (double d = 100; d <= approach && !blocked; d += 125)
                {
                    double al = e * (len / 2 + d), end = elev + slope * e * len / 2;
                    if (HAt(al * dx, al * dz) > end + 0.06 * d + 8) blocked = true;
                }
                if (blocked) continue;
                double cross = Math.Abs(wx * dz - wz * dx), cost = cut + cross * windW;
                if (!have || cost < bCost - 1e-9) { have = true; bCost = cost; bCut = cut; bDx = dx; bDz = dz; bSlope = slope; bElev = elev; }
            }
            if (!have) return null;
            double A0 = len / 2 + padEnds + blend, C0 = hw + padSide + blend, C1 = hw + padApron + blend;
            double[][] corners = { new[] { -A0, -C0 }, new[] { A0, -C0 }, new[] { -A0, C1 }, new[] { A0, C1 } };
            foreach (var cc in corners)
            {
                double al = cc[0], c = cc[1];
                var t = Planet.UnitToTile(F.ToUnit(al * bDx + c * bDz, al * bDz - c * bDx), L);
                if (t.face != face || t.x != x || t.y != y) return null;
            }
            double R3(double v) => Js.Round(v * 1000) / 1000;
            return new SiteStrip { len = len, hw = hw, surf = surf, elev = R3(bElev), slope = Math.Abs(bSlope) < 0.004 ? 0 : Js.Round(bSlope * 1000) / 1000, dx = bDx, dz = bDz, cut = R3(bCut), windFrom = from, windSpd = R3(spd) };
        }

        // ---------- the levelled ground ----------
        public static void OnStrip(Site s, in D3 p, out double a, out double c)
        {
            s.Frame.FromUnit(p, out double qx, out double qz); var rw = s.rw;
            a = qx * rw.dx + qz * rw.dz; c = qx * rw.dz - qz * rw.dx;
        }
        static readonly double PAD_ENDS = STRIP["pad"]["ends"].D, PAD_SIDE = STRIP["pad"]["side"].D, PAD_APRON = STRIP["pad"]["apron"].D, BLEND = STRIP["blend"].D,
            CLEAR = STRIP["clear"].D, APPROACH = STRIP["approach"].D, APPROACH_W = STRIP["approachW"].D;
        public static double PadAt(Site s, in D3 p, double raw)
        {
            var rw = s.rw; OnStrip(s, p, out double a, out double c);
            double A0 = rw.len / 2 + PAD_ENDS, ca = c < -(rw.hw + PAD_SIDE) ? -(rw.hw + PAD_SIDE) - c : c > rw.hw + PAD_APRON ? c - (rw.hw + PAD_APRON) : 0;
            double aa = a < -A0 ? -A0 - a : a > A0 ? a - A0 : 0;
            if (aa >= BLEND || ca >= BLEND) return raw;
            double d = aa != 0 && ca != 0 ? DMath.Hypot(aa, ca) : aa + ca;
            if (d >= BLEND) return raw;
            double plane = rw.elev + rw.slope * DMath.Clamp(a, -rw.len / 2 - PAD_ENDS, rw.len / 2 + PAD_ENDS);
            if (d <= 0) return plane;
            return plane + (raw - plane) * DMath.Smooth(0, BLEND, d);
        }
        public static bool ClearAt(Site s, in D3 p)
        {
            var rw = s.rw; OnStrip(s, p, out double a, out double c);
            double A0 = rw.len / 2 + PAD_ENDS + CLEAR;
            if (Math.Abs(a) < A0 && c > -(rw.hw + PAD_SIDE + CLEAR) && c < rw.hw + PAD_APRON + CLEAR) return false;
            if (Math.Abs(a) < rw.len / 2 + APPROACH && Math.Abs(c) < rw.hw * APPROACH_W) return false;
            Village(s, out double va, out double vc, out double vr);
            if (DMath.Hypot(a - va, c - vc) < vr) return false;
            return true;
        }
        public static void Village(Site s, out double a, out double c, out double r)
        {
            double rr = DMath.U01(DMath.Mix32(s.seed ^ 0x3c6ef372)), q = DMath.U01(DMath.Mix32(s.seed ^ 0x7f4a7c15));
            double ac0 = LAYOUT["across"][0].D, ac1 = LAYOUT["across"][1].D, al0 = LAYOUT["along"][0].D, al1 = LAYOUT["along"][1].D;
            c = s.rw.hw + ac0 + (ac1 - ac0) * rr; a = al0 + (al1 - al0) * q;
            r = LAYOUT["ring"].D + Math.Sqrt(s.houses) * 22;
        }
    }
}
