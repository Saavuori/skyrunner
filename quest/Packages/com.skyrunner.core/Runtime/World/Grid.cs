// A port of src/world/grid.js: the cube-sphere tiles of one level as the cells of one grid (flat arrays: neighbours,
// link lengths, centres), bilinear sampling across the cube's edges, and the priority queue the planet-wide passes use.
using System;
using System.Collections.Generic;

namespace SkyRunner.Core
{
    public sealed class PlanetGrid
    {
        public static readonly int[,] DIRS = { { 1, 0 }, { 0, 1 }, { -1, 0 }, { 0, -1 }, { 1, 1 }, { -1, 1 }, { -1, -1 }, { 1, -1 } };
        static readonly Dictionary<int, PlanetGrid> cache = new Dictionary<int, PlanetGrid>();
        static readonly object gate = new object();

        public readonly int level, n, N;
        public readonly int[] nb;          // nb[i*8 + d], −1 for none
        public readonly double[] len;      // radians between centres
        public readonly double[] centres;  // x, y, z per cell

        public int Idx(int f, int x, int y) => (f * n + y) * n + x;

        public static PlanetGrid Of(int level)
        {
            lock (gate)
            {
                if (cache.TryGetValue(level, out var g)) return g;
                g = new PlanetGrid(level);
                cache[level] = g;
                return g;
            }
        }

        PlanetGrid(int level)
        {
            this.level = level; n = 1 << level; N = 6 * n * n;
            nb = new int[N * 8]; for (int i = 0; i < nb.Length; i++) nb[i] = -1;
            len = new double[N * 8]; centres = new double[N * 3];
            var C = centres;
            for (int f = 0; f < 6; f++) for (int y = 0; y < n; y++) for (int x = 0; x < n; x++)
            {
                int i = Idx(f, x, y); var u = Planet.TileToUnit(new Tile(f, level, x, y));
                C[i * 3] = u.x; C[i * 3 + 1] = u.y; C[i * 3 + 2] = u.z;
            }
            for (int f = 0; f < 6; f++) for (int y = 0; y < n; y++) for (int x = 0; x < n; x++)
            {
                int i = Idx(f, x, y); bool edge = x == 0 || y == 0 || x == n - 1 || y == n - 1;
                Tile[] orth = edge ? Planet.Neighbours(new Tile(f, level, x, y)) : null;
                for (int d = 0; d < 8; d++)
                {
                    int X = x + DIRS[d, 0], Y = y + DIRS[d, 1], j = -1;
                    if (X >= 0 && Y >= 0 && X < n && Y < n) j = Idx(f, X, Y);
                    else if (d < 4) { var t = orth[d]; j = Idx(t.face, t.x, t.y); }
                    nb[i * 8 + d] = j;
                    if (j >= 0) { double dx = C[i * 3] - C[j * 3], dy = C[i * 3 + 1] - C[j * 3 + 1], dz = C[i * 3 + 2] - C[j * 3 + 2]; len[i * 8 + d] = Math.Sqrt(dx * dx + dy * dy + dz * dz); }
                }
            }
        }

        public Tile TileOf(int i) => new Tile(i / (n * n), level, i % n, (i / n) % n);
        public int CellAt(double x, double y, double z) { var t = Planet.UnitToTile(new D3(x, y, z), level); return Idx(t.face, t.x, t.y); }

        /// <summary>The four cells and weights sample() blends at a direction.</summary>
        public void Weights(double x, double y, double z, out int i0, out int i1, out int i2, out int i3, out double w0, out double w1, out double w2, out double w3)
        {
            var T = Planet.UnitToTile(new D3(x, y, z), level, out double fx, out double fy);
            int c = Idx(T.face, T.x, T.y); double sx = fx - 0.5, sy = fy - 0.5;
            int dx = sx >= 0 ? 0 : 2, dy = sy >= 0 ? 1 : 3; double tx = sx >= 0 ? sx : -sx, ty = sy >= 0 ? sy : -sy;
            int cx = nb[c * 8 + dx], cy = nb[c * 8 + dy], face = T.face, per = n * n;
            int cxy = -1;
            if (FloorDiv(cx, per) == face) cxy = nb[cx * 8 + dy];
            else if (FloorDiv(cy, per) == face) cxy = nb[cy * 8 + dx];
            i0 = c; i1 = cx; i2 = cy; w0 = (1 - tx) * (1 - ty); w1 = tx * (1 - ty); w2 = (1 - tx) * ty;
            if (cxy >= 0) { i3 = cxy; w3 = tx * ty; } else { i3 = c; w3 = 0; w1 += tx * ty / 2; w2 += tx * ty / 2; }
        }
        static int FloorDiv(int a, int b) => (int)Math.Floor((double)a / b);
        public double Sample(double[] F, double x, double y, double z)
        {
            Weights(x, y, z, out int i0, out int i1, out int i2, out int i3, out double w0, out double w1, out double w2, out double w3);
            return F[i0] * w0 + F[i1] * w1 + F[i2] * w2 + F[i3] * w3;
        }
    }

    /// <summary>A priority queue of cells (grid.js queue): the lowest key first, ties in the order they were put in.</summary>
    public sealed class CellQueue
    {
        double[] key, seq; int[] val; int size; double count;
        public double top;
        public CellQueue(int cap) { cap = Math.Max(cap, 1); key = new double[cap]; seq = new double[cap]; val = new int[cap]; }
        public int Size => size;
        public void Clear() { size = 0; count = 0; }
        bool Less(int a, int b) => key[a] < key[b] || (key[a] == key[b] && seq[a] < seq[b]);
        void Swap(int a, int b) { double t = key[a]; key[a] = key[b]; key[b] = t; t = seq[a]; seq[a] = seq[b]; seq[b] = t; int v = val[a]; val[a] = val[b]; val[b] = v; }
        public void Push(double k, int v)
        {
            if (size == key.Length) { Array.Resize(ref key, size * 2); Array.Resize(ref seq, size * 2); Array.Resize(ref val, size * 2); }
            int i = size++; key[i] = k; seq[i] = count++; val[i] = v;
            while (i > 0) { int p = (i - 1) >> 1; if (!Less(i, p)) break; Swap(i, p); i = p; }
        }
        public int Pop()
        {
            int v = val[0]; top = key[0];
            size--;
            if (size > 0)
            {
                key[0] = key[size]; seq[0] = seq[size]; val[0] = val[size];
                int i = 0;
                for (;;) { int l = 2 * i + 1, r = l + 1, m = i; if (l < size && Less(l, m)) m = l; if (r < size && Less(r, m)) m = r; if (m == i) break; Swap(i, m); i = m; }
            }
            return v;
        }
    }
}
