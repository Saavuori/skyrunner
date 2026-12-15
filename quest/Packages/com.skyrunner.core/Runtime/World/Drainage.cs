// A port of src/world/drainage.js: the planet's basins on the coarse grid (priority flood, lakes, flow), and one
// macro-region's fine drainage. Whole-number water throughout, as in the JS, so both builds agree exactly.
using System;
using System.Collections.Generic;

namespace SkyRunner.Core
{
    public static class Drainage
    {
        static readonly JsonNode DR = SkyData.Module("geo")["DRAINAGE"];
        static readonly double LAPSE = SkyData.Module("geo")["CLIMATE"]["lapse"].D;
        public static readonly int CL = DR["coarse"].I, FL = DR["fine"].I, R = 1 << (FL - CL), RR = R * R, MACRO = 2;
        const double SQ2 = 1.4142135623730951, JITTER = 0.005;
        static readonly double RUNOFF_UNIT = DR["runoffUnit"].D, EDGE = DR["edge"].D, WANDER = DR["wander"].D;
        static readonly int LAKE = DR["lake"].I, LAKE_MAX = DR["lakeMax"].I; static readonly double LAKE_DEPTH = DR["lakeDepth"].D;

        public sealed class Lake { public int id, head; public List<int> cells; public double[] loss; public double level, spill, depth; public bool terminal, real; }
        public sealed class Basins { public PlanetGrid grid; public double[] level, area, flow, pass; public int[] down, order, runoff, lake; public byte[] terminal; public List<Lake> lakes; }

        static Basins BAS; static readonly object gate = new object();
        public static Basins GetBasins()
        {
            lock (gate)
            {
                if (BAS != null) return BAS;
                var G = Geo.GeoGrid(); var Cg = Climate.ClimateGrid(); var g = G.grid; int N = g.N; var nb = g.nb; var len = g.len; var h = G.h;
                var level = new double[N]; var down = Fill(new int[N], -1); var parent = Fill(new int[N], -1); var order = new int[N];
                var seen = new byte[N]; var Q = new CellQueue(N);
                for (int i = 0; i < N; i++) if (G.outlet[i] != 0) { level[i] = 0; seen[i] = 1; Q.Push(0, i); }
                int kk = 0;
                while (Q.Size > 0)
                {
                    int i = Q.Pop();
                    order[kk++] = i;
                    for (int d = 0; d < 8; d++)
                    {
                        int j = nb[i * 8 + d];
                        if (j < 0 || seen[j] != 0) continue;
                        seen[j] = 1; parent[j] = i; level[j] = h[j] > level[i] ? h[j] : level[i];
                        Q.Push(level[j], j);
                    }
                }
                for (int i = 0; i < N; i++)
                {
                    if (G.outlet[i] != 0) continue;
                    int best = -1; double bs = 0;
                    for (int d = 0; d < 8; d++)
                    {
                        int j = nb[i * 8 + d];
                        if (j < 0 || !(level[j] < level[i])) continue;
                        double s = (level[i] - level[j]) / len[i * 8 + d];
                        if (s > bs) { bs = s; best = j; }
                    }
                    down[i] = best >= 0 ? best : parent[i];
                }
                var pos = new int[N];
                for (int k = 0; k < N; k++) pos[order[k]] = k;
                var lake = Fill(new int[N], -1); var lakes = new List<Lake>();
                for (int i = 0; i < N; i++)
                {
                    if (lake[i] != -1 || G.outlet[i] != 0 || !(level[i] > h[i])) continue;
                    int id = lakes.Count; var cells = new List<int> { i }; double L = level[i];
                    int head = i;
                    lake[i] = id;
                    for (int c = 0; c < cells.Count; c++)
                    {
                        int a = cells[c];
                        if (pos[a] < pos[head]) head = a;
                        for (int d = 0; d < 8; d++) { int j = nb[a * 8 + d]; if (j >= 0 && lake[j] == -1 && G.outlet[j] == 0 && level[j] == L && L > h[j]) { lake[j] = id; cells.Add(j); } }
                    }
                    cells.Sort((a, b) => { double dd = h[a] - h[b]; if (dd != 0) return dd < 0 ? -1 : 1; return a - b; });
                    var loss = new double[cells.Count];
                    for (int q = 0; q < cells.Count; q++) { int c = cells[q]; double T = Cg.tSea[c] - LAPSE * (L > 0 ? L : 0) / 1000, e = Climate.Evaporation(T) - Cg.rain[c]; loss[q] = RR * (e > 0 ? Js.Round(e / RUNOFF_UNIT) : 0); }
                    lakes.Add(new Lake { id = id, head = head, cells = cells, loss = loss, level = L, spill = L, depth = 0, terminal = false, real = false });
                }
                var headOf = Fill(new int[N], -1);
                foreach (var l in lakes) headOf[l.head] = l.id;
                var runoff = new int[N]; var area = new double[N]; var flow = new double[N]; var pass = new double[N]; var terminal = new byte[N];
                for (int i = 0; i < N; i++) runoff[i] = G.sea[i] != 0 ? 0 : (int)Js.Round(Cg.runoff[i] / RUNOFF_UNIT);
                for (int k = N - 1; k >= 0; k--)
                {
                    int i = order[k];
                    area[i] += RR; flow[i] += RR * runoff[i];
                    double o = flow[i];
                    if (headOf[i] >= 0)
                    {
                        var l = lakes[headOf[i]];
                        int n = 0; double need = 0;
                        while (n < l.cells.Count && need + l.loss[n] <= o) need += l.loss[n++];
                        if (n == l.cells.Count) o -= need;
                        else { l.terminal = true; terminal[i] = 1; o = 0; l.level = h[l.cells[n]]; }
                        l.cells.RemoveRange(n, l.cells.Count - n);
                        l.depth = n != 0 ? l.level - h[l.cells[0]] : 0;
                        l.real = n >= LAKE && n <= LAKE_MAX && l.depth >= LAKE_DEPTH;
                    }
                    pass[i] = o;
                    int jd = down[i];
                    if (jd >= 0) { area[jd] += area[i]; flow[jd] += o; }
                }
                for (int i = 0; i < N; i++) lake[i] = -1;
                foreach (var l in lakes) { if (l.real) foreach (int c in l.cells) lake[c] = l.id; l.loss = null; }
                BAS = new Basins { grid = g, level = level, down = down, order = order, runoff = runoff, area = area, flow = flow, pass = pass, terminal = terminal, lake = lake, lakes = lakes };
                return BAS;
            }
        }
        static int[] Fill(int[] a, int v) { for (int i = 0; i < a.Length; i++) a[i] = v; return a; }

        // ---------- fine cells ----------
        public static double FineHeight(int face, int x, int y) { var u = Planet.TileToUnit(new Tile(face, FL, x, y)); Geo.Sample(u.x, u.y, u.z, out var s); return s.h; }
        public static double FineId(int face, int x, int y) => Planet.EncodeTile(new Tile(face, FL, x, y));

        public struct Cross { public int uf, ux, uy, df, dx, dy; }
        public static Cross Crossing(int u, int d, Func<int, int, int, double> h)
        {
            var g = GetBasins().grid; int n = g.n; var nb = g.nb;
            int k = 0;
            while (k < 8 && nb[u * 8 + k] != d) k++;
            if (k == 8) throw new ArgumentException($"cells {u} and {d} are not neighbours");
            int f = u / (n * n), cx = u % n, cy = (u / n) % n, x0 = cx * R, y0 = cy * R, m = R << CL;
            if (k >= 4)
            {
                int ddx = PlanetGrid.DIRS[k, 0], ddy = PlanetGrid.DIRS[k, 1], ux = x0 + (ddx > 0 ? R - 1 : 0), uy = y0 + (ddy > 0 ? R - 1 : 0);
                return new Cross { uf = f, ux = ux, uy = uy, df = f, dx = ux + ddx, dy = uy + ddy };
            }
            Cross best = default; double bs = double.PositiveInfinity; bool any = false;
            for (int i = 0; i < R; i++)
            {
                int ux = k == 0 ? x0 + R - 1 : k == 2 ? x0 : x0 + i, uy = k == 1 ? y0 + R - 1 : k == 3 ? y0 : y0 + i;
                int X = ux + PlanetGrid.DIRS[k, 0], Y = uy + PlanetGrid.DIRS[k, 1];
                int df, dx, dy;
                if (X >= 0 && Y >= 0 && X < m && Y < m) { df = f; dx = X; dy = Y; }
                else { var t = Planet.Neighbours(new Tile(f, FL, ux, uy))[k]; df = t.face; dx = t.x; dy = t.y; }
                double a = h(f, ux, uy), b = h(df, dx, dy), tt = (i - (R - 1) / 2.0) / ((R - 1) / 2.0), s = (a > b ? a : b) + EDGE * tt * tt;
                if (s < bs) { bs = s; best = new Cross { uf = f, ux = ux, uy = uy, df = df, dx = dx, dy = dy }; any = true; }
            }
            if (!any) throw new InvalidOperationException("no crossing");
            return best;
        }

        // the 8 × 8 block's own neighbours and their lengths
        static readonly int[] LN = MakeLN(out LL);
        static readonly double[] LL;
        static int[] MakeLN(out double[] ll)
        {
            var ln = Fill(new int[RR * 8], -1); ll = new double[RR * 8];
            for (int y = 0; y < R; y++) for (int x = 0; x < R; x++) for (int d = 0; d < 8; d++)
            {
                int X = x + PlanetGrid.DIRS[d, 0], Y = y + PlanetGrid.DIRS[d, 1];
                if (X >= 0 && Y >= 0 && X < R && Y < R) { ln[(y * R + x) * 8 + d] = Y * R + X; ll[(y * R + x) * 8 + d] = d < 4 ? 1 : SQ2; }
            }
            return ln;
        }

        public sealed class Flow { public double from, to, area, flow; public int up, cell, next; public bool inside; }
        public sealed class MacroRegion
        {
            public Tile tile; public int size, x0, y0;
            public double[] elev, area, flow, level, lake; public int[] down;
            public List<Flow> exits, entries;
        }

        public static MacroRegion MacroDrainage(in Tile tile)
        {
            if (tile.level != MACRO) throw new ArgumentException("MacroDrainage takes a level 2 tile (a macro-region)");
            var B = GetBasins(); var g = B.grid; var G = Geo.GeoGrid(); int n = g.n; var nb = g.nb; int face = tile.face;
            int S = 1 << (FL - MACRO), CS = 1 << (CL - MACRO), fx0 = tile.x * S, fy0 = tile.y * S, cx0 = tile.x * CS, cy0 = tile.y * CS, NN = S * S;
            var elev = new double[NN]; var down = Fill(new int[NN], -1); var area = new double[NN]; var flow = new double[NN]; var level = new double[NN]; var lake = new double[NN];
            for (int i = 0; i < NN; i++) lake[i] = double.NaN;
            System.Threading.Tasks.Parallel.For(0, S, j => { for (int i = 0; i < S; i++) { var u = Planet.TileToUnit(new Tile(face, FL, fx0 + i, fy0 + j)); Geo.Sample(u.x, u.y, u.z, out var s); elev[j * S + i] = s.h; } });
            var outside = new Dictionary<double, double>();
            double HAt(int f, int x, int y)
            {
                if (f == face && x >= fx0 && y >= fy0 && x < fx0 + S && y < fy0 + S) return elev[(y - fy0) * S + (x - fx0)];
                double k = ((double)f * 4194304 + y) * 4194304 + x;
                if (!outside.TryGetValue(k, out double v)) { v = FineHeight(f, x, y); outside[k] = v; }
                return v;
            }
            int InRegion(int f, int x, int y) => f == face && x >= fx0 && y >= fy0 && x < fx0 + S && y < fy0 + S ? (y - fy0) * S + (x - fx0) : -1;
            var crossings = new Dictionary<long, Cross>();
            Cross CrossOf(int u, int d) { long k = (long)u * 8 * n * n + d; if (!crossings.TryGetValue(k, out var c)) { c = Crossing(u, d, HAt); crossings[k] = c; } return c; }
            var exits = new List<Flow>(); var entries = new List<Flow>();
            var eb = new double[RR]; var lv = new double[RR]; var par = new int[RR]; var ord = new int[RR]; var dn = new int[RR]; var seen = new byte[RR];
            var jit = new double[RR]; var inA = new double[RR]; var inQ = new double[RR]; var a = new double[RR]; var q = new double[RR]; var FQ = new CellQueue(RR);
            for (int cy = 0; cy < CS; cy++) for (int cx = 0; cx < CS; cx++)
            {
                int ci = g.Idx(face, cx0 + cx, cy0 + cy), bx = cx * R, by = cy * R;
                for (int y = 0; y < R; y++) for (int x = 0; x < R; x++) eb[y * R + x] = elev[(by + y) * S + bx + x];
                Array.Clear(inA, 0, RR); Array.Clear(inQ, 0, RR); Array.Clear(seen, 0, RR); Fill(dn, -1); Fill(par, -1);
                for (int y = 0; y < R; y++) for (int x = 0; x < R; x++) jit[y * R + x] = JITTER * DMath.U01(DMath.Hash3(face, fx0 + bx + x, fy0 + by + y));
                for (int d = 0; d < 8; d++)
                {
                    int u = nb[ci * 8 + d];
                    if (u < 0 || B.down[u] != ci) continue;
                    var c = CrossOf(u, ci); int li = (c.dy - fy0 - by) * R + (c.dx - fx0 - bx);
                    inA[li] += B.area[u]; inQ[li] += B.pass[u];
                    entries.Add(new Flow { from = FineId(c.uf, c.ux, c.uy), to = (by * S + bx) + (li / R) * S + li % R, area = B.area[u], flow = B.pass[u], up = u, cell = ci });
                }
                int exit = -1; int ef = 0, ex = 0, ey = 0;
                if (G.outlet[ci] == 0)
                {
                    var c = CrossOf(ci, B.down[ci]);
                    exit = (c.uy - fy0 - by) * R + (c.ux - fx0 - bx); ef = c.df; ex = c.dx; ey = c.dy;
                    lv[exit] = eb[exit]; seen[exit] = 1; FQ.Push(lv[exit], exit);
                }
                else
                {
                    int low = 0; bool any = false;
                    for (int x = 0; x < RR; x++) { if (eb[x] < 0) { lv[x] = eb[x]; seen[x] = 1; FQ.Push(lv[x], x); any = true; } if (eb[x] < eb[low]) low = x; }
                    if (!any) { lv[low] = eb[low]; seen[low] = 1; FQ.Push(lv[low], low); }
                }
                int k = 0;
                while (FQ.Size > 0)
                {
                    int x = FQ.Pop();
                    ord[k++] = x;
                    for (int d = 0; d < 8; d++) { int y = LN[x * 8 + d]; if (y < 0 || seen[y] != 0) continue; seen[y] = 1; par[y] = x; lv[y] = eb[y] > lv[x] ? eb[y] : lv[x]; FQ.Push(lv[y] + jit[y], y); }
                }
                for (int x = 0; x < RR; x++)
                {
                    if (par[x] < 0) continue;
                    int best = -1; double bs = 0;
                    uint hx = DMath.Hash3(face, fx0 + bx + x % R, fy0 + by + x / R, 0x5eed);
                    for (int d = 0; d < 8; d++)
                    {
                        int y = LN[x * 8 + d]; if (y < 0 || !(lv[y] < lv[x])) continue;
                        double sl = (lv[x] - lv[y]) / LL[x * 8 + d] * (1 - WANDER + 2 * WANDER * DMath.U01(DMath.Mix32(unchecked(hx + (uint)d))));
                        if (sl > bs) { bs = sl; best = y; }
                    }
                    dn[x] = best >= 0 ? best : par[x];
                }
                double r = B.runoff[ci];
                for (int x = 0; x < RR; x++) { a[x] = 1 + inA[x]; q[x] = r + inQ[x]; }
                for (int kk = RR - 1; kk >= 0; kk--) { int x = ord[kk], y = dn[x]; if (y >= 0) { a[y] += a[x]; q[y] += q[x]; } }
                double hi = G.outlet[ci] != 0 ? 0 : B.level[ci], lo = G.outlet[ci] != 0 ? 0 : B.level[B.down[ci]];
                for (int x = 0; x < RR; x++)
                {
                    int ri = (by + x / R) * S + bx + x % R;
                    area[ri] = a[x]; flow[ri] = q[x]; level[ri] = lv[x] < lo ? lo : lv[x] > hi ? hi : lv[x];
                    down[ri] = dn[x] >= 0 ? (by + dn[x] / R) * S + bx + dn[x] % R : -1;
                }
                if (exit >= 0)
                {
                    int ri = (by + exit / R) * S + bx + exit % R, to = InRegion(ef, ex, ey);
                    down[ri] = to >= 0 ? to : -2;
                    exits.Add(new Flow { from = ri, to = FineId(ef, ex, ey), area = a[exit], flow = B.pass[ci], cell = ci, next = B.down[ci], inside = to >= 0 });
                }
            }
            for (int cy = 0; cy < CS; cy++) for (int cx = 0; cx < CS; cx++)
            {
                int ci = g.Idx(face, cx0 + cx, cy0 + cy);
                double L = double.NegativeInfinity;
                for (int d = -1; d < 8; d++) { int c = d < 0 ? ci : nb[ci * 8 + d]; if (c >= 0 && B.lake[c] >= 0 && B.lakes[B.lake[c]].level > L) L = B.lakes[B.lake[c]].level; }
                if (double.IsNegativeInfinity(L)) continue;
                for (int y = 0; y < R; y++) for (int x = 0; x < R; x++) { int ri = (cy * R + y) * S + cx * R + x; lake[ri] = L; }
            }
            bool Own(int u) => u / (n * n) == face && u % n >= cx0 && (u / n) % n >= cy0 && u % n < cx0 + CS && (u / n) % n < cy0 + CS;
            return new MacroRegion { tile = tile, size = S, x0 = fx0, y0 = fy0, elev = elev, down = down, area = area, flow = flow, level = level, lake = lake,
                exits = exits.FindAll(e => !e.inside), entries = entries.FindAll(e => !Own(e.up)) };
        }
    }
}
