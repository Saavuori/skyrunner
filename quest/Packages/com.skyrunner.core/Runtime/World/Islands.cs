// A port of src/world/islands.js: the authored home archipelago (main islands, their islets, the easy islands), their
// strips, and the ground over them (landH). Seeded with the chain's own mulberry32 seeds, so every island is where the
// web build has it, to the last bit. Islands are made in order and kept (the chain's heading carries from one to the
// next), as in the JS module; generate them from one thread (World.Prepare() does it up front).
using System;
using System.Collections.Generic;

namespace SkyRunner.Core
{
    public sealed class Runway
    {
        public double x, z, dx, dz, len, hw, elev, slope; public string id, surf;
    }
    public sealed class Island
    {
        public int n = -1; public string id, name, tile, type; public bool easy;
        public double x, z, R, hill, seed;
        public Runway rw;
        public List<Island> islets = new List<Island>();
        public Runway[] cut;
        public double windFrom, windSpd;
        public bool hasCone, hasLagoon, hasPlateau;
        public double coneR, coneH, coneX, coneZ, plateau, lagoonR, lagoonX, lagoonZ;
    }

    public static class Islands
    {
        static readonly JsonNode D = SkyData.Module("islands");
        public const int EASY = Ids.LEGACY_EASY;
        static readonly string[] NAMES = D["NAMES"].Strings(), EASY_NAMES = D["EASY_NAMES"].Strings();
        static readonly int TYPES_FROM = D["TYPES_FROM"].I;
        static readonly JsonNode TYPES = D["TYPES"], STRIPS = D["STRIPS"];
        static readonly List<string> KINDS = new List<string>(TYPES.Keys);

        static double SeedChain(int n) => 7001 + n * 7919;
        static double SeedStrip(int n) => unchecked((n + 1) * (int)0x9E3779B1) ^ 0x5bd1e995;
        static double SeedType(int n) => unchecked((n + 7) * 0x27d4eb2d) ^ 0x165667b1;
        static double SeedEasy(int m) => 5003 + m * 613;

        static string TileOf(double x, double z) => Planet.HomeFrame.TileAt(x, z, Planet.LEVEL_TERRAIN).Key;
        static readonly List<Island> isl = new List<Island>();
        static readonly Dictionary<int, Island> easyIsl = new Dictionary<int, Island>();
        static double chainYaw = 0.5;
        static readonly object gate = new object();

        public static Island Get(int k)
        {
            lock (gate)
            {
                if (k >= EASY) return EasyIsland(k - EASY);
                while (isl.Count <= k) MakeNext();
                return isl[k];
            }
        }

        static void MakeNext()
        {
            int n = isl.Count; var r = new Mulberry32(SeedChain(n));
            var iz = new Island { n = n, id = Ids.IslandId(n), name = n < NAMES.Length ? NAMES[n] : "Island " + (n + 1) };
            Island p = n > 0 ? isl[n - 1] : null;
            if (p != null)
            {
                chainYaw += (r.Next() - 0.5) * 1.3;
                double d = 2600 + (n - 1) * 1000 + r.Next() * 400;
                iz.x = p.x - DMath.Sin(chainYaw) * d; iz.z = p.z - DMath.Cos(chainYaw) * d;
            }
            iz.R = n == 0 ? 560 : 430 + r.Next() * 240;
            iz.hill = 50 + r.Next() * 110; iz.seed = r.Next() * 100;
            double hd = r.Next() * DMath.TAU, len = n == 0 ? 650 : Js.Max(340, 600 - n * 22 + r.Next() * 80);
            var rw = new Runway();
            rw.x = iz.x + (r.Next() - 0.5) * iz.R * 0.2; rw.z = iz.z + (r.Next() - 0.5) * iz.R * 0.2; rw.dx = DMath.Sin(hd); rw.dz = DMath.Cos(hd); rw.len = len; rw.hw = 12; rw.elev = 3 + r.Next() * 3; rw.id = Ids.StripId(n);
            iz.rw = rw;
            iz.tile = TileOf(iz.x, iz.z);
            if (p != null) for (int j = 0; j < 2; j++)
            {
                double t = 0.35 + r.Next() * 0.3, off = (r.Next() - 0.5) * 1800, R = 110 + r.Next() * 170;
                double ix = p.x + (iz.x - p.x) * t + DMath.Cos(chainYaw) * off, izz = p.z + (iz.z - p.z) * t - DMath.Sin(chainYaw) * off;
                double hill = 30 + r.Next() * 90, seed = r.Next() * 100;
                if (DMath.Hypot(ix - iz.x, izz - iz.z) > (iz.R + R) * 1.4 && DMath.Hypot(ix - p.x, izz - p.z) > (p.R + R) * 1.4)
                    iz.islets.Add(new Island { id = Ids.IsletId(n, j), x = ix, z = izz, R = R, hill = hill, seed = seed, rw = null, cut = new[] { p.rw, iz.rw }, tile = TileOf(ix, izz) });
            }
            iz.windFrom = r.Next() * DMath.TAU; iz.windSpd = 1.5 + r.Next() * 3 + Js.Min(3, n * 0.3);
            var r2 = new Mulberry32(SeedStrip(n)); r2.Next();
            var S = STRIPS;
            double pv = r2.Next(), unpaved = n < S["pavedUntil"].D ? 0 : Js.Min(S["unpaved"]["max"].D, S["unpaved"]["base"].D + n * S["unpaved"]["per"].D);
            rw.surf = pv >= unpaved ? "paved" : pv < unpaved * S["grassShare"].D ? "grass" : "gravel";
            double sl = r2.Next(), up = r2.Next() < 0.5 ? -1 : 1, mag = r2.Next();
            rw.slope = n >= S["slopeFrom"].D && sl < S["slopeChance"].D ? up * (S["slope"]["min"].D + mag * S["slope"]["rand"].D) : 0;
            rw.elev = Js.Max(rw.elev, 2.5 + Math.Abs(rw.slope) * rw.len / 2);
            IslandType(iz);
            isl.Add(iz);
        }

        static void IslandType(Island iz)
        {
            int n = iz.n; var r = new Mulberry32(SeedType(n)); r.Next();
            double p = r.Next();
            string type = KINDS[KINDS.Count - 1];
            if (n < TYPES_FROM) type = KINDS[0];
            else foreach (var k in KINDS) if (p < TYPES[k]["upTo"].D) { type = k; break; }
            iz.type = type;
            var T = TYPES[type]; var rw = iz.rw; double px = rw.dz, pz = -rw.dx;
            if (T.Has("cone"))
            {
                double side = r.Next() < 0.5 ? -1 : 1;
                iz.hasCone = true; iz.coneR = iz.R * T["cone"]["R"].D; iz.coneH = T["cone"]["h"].D + r.Next() * T["cone"]["hRand"].D;
                double off = iz.coneR + rw.hw + T["cone"]["clear"].D;
                iz.coneX = rw.x + px * side * off; iz.coneZ = rw.z + pz * side * off;
            }
            else if (T.Has("plateau"))
            {
                iz.hasPlateau = true; iz.plateau = T["plateau"]["h"].D + r.Next() * T["plateau"]["hRand"].D;
                rw.len = Js.Min(rw.len, iz.R * T["maxLen"].D);
                rw.slope = 0;
                rw.elev = iz.plateau + 1;
            }
            else if (T.Has("lagoon"))
            {
                double side = r.Next() < 0.5 ? -1 : 1, LR = iz.R * T["lagoon"]["R"].D;
                iz.hasLagoon = true; iz.lagoonR = LR;
                iz.lagoonX = rw.x + px * side * (LR + rw.hw + T["lagoon"]["clear"].D); iz.lagoonZ = rw.z + pz * side * (LR + rw.hw + T["lagoon"]["clear"].D);
                rw.slope = 0; rw.elev = T["elev"].D;
            }
            if (T.Has("hill")) iz.hill *= T["hill"].D;
        }

        static Island EasyIsland(int m)
        {
            if (easyIsl.TryGetValue(m, out var have)) return have;
            Island bas = Get(m), prev = m > 0 ? Get(m - 1) : null, next = Get(m + 1);
            var r = new Mulberry32(SeedEasy(m));
            var from0 = prev ?? bas;
            double along = DMath.Atan2(next.x - from0.x, next.z - from0.z), side = m % 2 != 0 ? 1 : -1;
            var others = new List<Island>();
            foreach (var o in new[] { prev, bas, next, Get(m + 2) }) { if (o == null) continue; others.Add(o); others.AddRange(o.islets); }
            double R = 250 + r.Next() * 70, x = 0, z = 0;
            for (int t = 0; t < 24; t++)
            {
                double a = along + side * DMath.TAU / 4 + (r.Next() - 0.5) * 1.4 + (t > 11 ? DMath.TAU / 2 : 0), d = 1500 + r.Next() * 900;
                x = bas.x + DMath.Sin(a) * d; z = bas.z + DMath.Cos(a) * d;
                bool clear = true;
                foreach (var o in others) if (!(DMath.Hypot(o.x - x, o.z - z) > (o.R + R) * 1.5)) { clear = false; break; }
                if (clear) break;
            }
            double from = bas.windFrom + (r.Next() - 0.5) * 0.3;
            var iz = new Island { n = EASY + m, id = Ids.IslandId(EASY + m), tile = TileOf(x, z), easy = true,
                name = EASY_NAMES[m % EASY_NAMES.Length] + (m >= EASY_NAMES.Length ? " " + (1 + m / EASY_NAMES.Length) : ""), x = x, z = z, R = R };
            iz.hill = 20 + r.Next() * 30; iz.seed = r.Next() * 100;
            iz.windFrom = from; iz.windSpd = Js.Min(3, bas.windSpd * 0.6);
            var rw = new Runway();
            rw.x = x + (r.Next() - 0.5) * 30; rw.z = z + (r.Next() - 0.5) * 30; rw.dx = DMath.Sin(from); rw.dz = DMath.Cos(from); rw.len = 720; rw.hw = 12; rw.elev = 3; rw.surf = "paved"; rw.slope = 0; rw.id = Ids.StripId(EASY + m);
            iz.rw = rw;
            var cut = new List<Runway>();
            foreach (var o in new[] { prev, bas, next }) if (o != null) cut.Add(o.rw);
            iz.cut = cut.ToArray();
            easyIsl[m] = iz;
            return iz;
        }

        public static void RwLocal(Runway rw, double x, double z, out double a, out double c) { double px = x - rw.x, pz = z - rw.z; a = px * rw.dx + pz * rw.dz; c = px * rw.dz - pz * rw.dx; }
        public static double RwElevAt(Runway rw, double x, double z) { RwLocal(rw, x, z, out double a, out _); return rw.elev + rw.slope * a; }
        public static double RwBlend(Runway rw, double x, double z)
        {
            RwLocal(rw, x, z, out double a, out double c);
            return DMath.Smooth(0, 70, DMath.Hypot(Js.Max(0, Math.Abs(a) - rw.len / 2 - 40), Js.Max(0, Math.Abs(c) - rw.hw - 45)));
        }
        static double ApproachCut(Runway rw, double x, double z, double h)
        {
            RwLocal(rw, x, z, out double a, out double c); double d = Math.Abs(a) - rw.len / 2;
            if (d <= 0 || d > 2200) return h;
            double w = rw.hw + 55 + d * 0.16, k = DMath.Smooth(w + 90, w, Math.Abs(c)), cap = rw.elev + d * 0.03 - 4;
            return h > cap ? h - k * (h - cap) : h;
        }
        public static double LandH(Island iz, double x, double z)
        {
            double dx = x - iz.x, dz = z - iz.z, lim = iz.R * 1.4;
            if (dx > lim || dx < -lim || dz > lim || dz < -lim) return -25;
            double r = DMath.Hypot(dx, dz) / iz.R + (DMath.LegacyNoise(x / 150 + iz.seed, z / 150 - iz.seed) - 0.5) * 0.45;
            double h = -25 + (1 - DMath.Smooth(0.55, 1.02, r)) * 28.5;
            if (iz.type == "atoll") h = Js.Min(h, 2.6 + (DMath.LegacyNoise(x / 60, z / 60) - 0.5) * 1.2);
            h += DMath.Pow(Js.Max(0, DMath.LegacyFbm(x / 240 + iz.seed, z / 240 + iz.seed * 0.7) - 0.38), 1.4) * iz.hill * 3.2 * DMath.Smooth(0.05, 0.55, 1 - r);
            if (iz.hasPlateau && iz.plateau != 0) h += (iz.plateau + (DMath.LegacyFbm(x / 70, z / 70) - 0.5) * 10) * DMath.Smooth(0.86, 0.74, r);
            if (iz.hasCone)
            {
                double q = DMath.Hypot(x - iz.coneX, z - iz.coneZ) / iz.coneR + (DMath.LegacyNoise(x / 50, z / 50) - 0.5) * 0.12;
                if (q < 1) h = Js.Max(h, h * q + iz.coneH * (1 - q) * Math.Sqrt(1 - q) - iz.coneH * 0.35 * DMath.Smooth(0.22, 0.05, q));
            }
            if (iz.hasLagoon) { double q = DMath.Hypot(x - iz.lagoonX, z - iz.lagoonZ) / iz.lagoonR + (DMath.LegacyNoise(x / 45, z / 45) - 0.5) * 0.15; h = Js.Min(h, h + (-2.6 - h) * DMath.Smooth(1.05, 0.8, q)); }
            if (iz.rw != null) h = ApproachCut(iz.rw, x, z, h);
            if (iz.cut != null) foreach (var rw in iz.cut) h = ApproachCut(rw, x, z, h);
            if (iz.rw != null) { double e = RwElevAt(iz.rw, x, z); h = e + (h - e) * RwBlend(iz.rw, x, z); }
            return h;
        }

        /// <summary>The island an ID names (an island's, a strip's or an islet's); null for one this world doesn't have.</summary>
        public static Island ById(string id)
        {
            var p = Ids.ParseHome(id);
            if (p == null) return null;
            var iz = Get(p.n);
            if (p.kind == "islet") { foreach (var t in iz.islets) if (t.id == id) return t; return null; }
            return iz;
        }
    }
}
