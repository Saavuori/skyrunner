// tests/determinism-probe.js in C#: the same values at the same inputs, built as a JSON tree in the same shape, so the
// test can compare it with tests/fixtures/determinism.json value by value. Each section is built on its own, so a
// failing section names itself.
using System;
using System.Collections.Generic;
using System.Linq;
using SkyRunner.Core;

namespace SkyRunner.Core.Tests
{
    public static class DeterminismProbe
    {
        static JsonNode N(double v) => JsonNode.Num(v);
        static JsonNode S(string s) => JsonNode.Str(s);
        static JsonNode A(params double[] v) => JsonNode.Arr(v);
        static JsonNode A(IEnumerable<JsonNode> v) => JsonNode.Arr(v.ToArray());
        static JsonNode V(in D3 p) => A(p.x, p.y, p.z);

        static readonly double[] ARGS = { 0, 1e-9, 0.1, 0.5, 0.7853981633974483, 1, 1.5707963267948966, 2, 3.141592653589793, 4.5, 10, -7.25, 100.125, 1234.5678, -98765.4321, 3e5 + 0.3, 2.5e7 + 0.77 };
        static readonly double[][] PTS = { new[] { 0.0, 0 }, new[] { 0.5, 0.25 }, new[] { 3.7, -1.2 }, new[] { -12.34, 56.78 }, new[] { 1000.1, -2000.2 }, new[] { 123456.7, 76543.21 } };

        public static readonly string[] Sections = { "sin", "cos", "tan", "atan", "atan2", "exp", "log", "pow", "mix32", "hash2", "hash3", "hashStr", "hashNum", "rng", "vnoise", "gnoise", "fbm", "warp",
            "legacyNoise", "legacyFbm", "streams", "world", "tiles", "frame", "islands", "ground", "ids", "geo", "climate", "grids", "drainage", "stream", "biome" };

        static List<Island> isl;
        static List<Island> Isl()
        {
            if (isl != null) return isl;
            var l = new List<Island>();
            for (int k = 0; k < 12; k++) l.Add(Islands.Get(k));
            for (int m = 0; m < 6; m++) l.Add(Islands.Get(Islands.EASY + m));
            return isl = l;
        }
        static List<D3> dirs;
        static List<D3> Dirs()
        {
            if (dirs != null) return dirs;
            var d = new List<D3>();
            for (int i = 0; i < 40; i++) { double y = 1 - (2 * i + 1) / 40.0, r = Math.Sqrt(1 - y * y), a = i * 2.399963229728653; d.Add(new D3(DMath.Cos(a) * r, y, DMath.Sin(a) * r)); }
            d.Add(Planet.HomeFrame.anchor); d.Add(Planet.HomeFrame.ToUnit(Islands.Get(10).x, Islands.Get(10).z));
            return dirs = d;
        }
        static List<D3> FarNear()
        {
            var far = new[] { new[] { 0.82, 0.31, 0.48 }, new[] { -0.2, 0.9, 0.38 }, new[] { 0.1, -0.7, -0.7 }, new[] { 0.99, 0.05, 0.12 } }
                .Select(v => { double l = Math.Sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]); return new D3(v[0] / l, v[1] / l, v[2] / l); }).ToList();
            var near = new[] { new[] { 0.0, 0 }, new[] { 30000.0, -12000 }, new[] { 180000.0, 90000 }, new[] { -420000.0, 260000 }, new[] { 610000.0, -380000 } }.Select(v => Planet.HomeFrame.ToUnit(v[0], v[1])).ToList();
            return far.Concat(near).ToList();
        }
        static List<D3> Near() => new[] { new[] { 0.0, 0 }, new[] { 30000.0, -12000 }, new[] { 180000.0, 90000 }, new[] { -420000.0, 260000 }, new[] { 610000.0, -380000 } }.Select(v => Planet.HomeFrame.ToUnit(v[0], v[1])).ToList();
        static List<D3> Far() => FarNear().Take(4).ToList();

        static JsonNode TileNode(in Tile t) => S(t.Key);
        static JsonNode HomeRefNode(HomeRef p)
        {
            if (p == null) return JsonNode.Null();
            var o = JsonNode.Obj().Add("kind", p.kind).Add("n", p.n);
            if (p.kind == "islet") o.Add("j", p.j);
            return o;
        }

        public static JsonNode Section(string name)
        {
            switch (name)
            {
                case "sin": return A(ARGS.Select(DMath.Sin).ToArray());
                case "cos": return A(ARGS.Select(DMath.Cos).ToArray());
                case "tan": return A(ARGS.Take(6).Select(DMath.Tan).ToArray());
                case "atan": return A(new[] { 0, 0.3, -0.41, 0.4142135623730951, 0.9, 1, 1.7, -3, 12.5, 1e6 }.Select(DMath.Atan).ToArray());
                case "atan2": return A(new[] { (1.0, 1.0), (1, -1), (-1, -1), (-1, 1), (0, -2), (3, 0), (-0.5, 2), (250, -1300) }.Select(p => DMath.Atan2(p.Item1, p.Item2)).ToArray());
                case "exp": return A(new[] { 0, 1e-8, 0.5, 1, -1, 2.302585092994046, 10, -20.5, 300, -700 }.Select(DMath.Exp).ToArray());
                case "log": return A(new[] { 1, 1e-300, 1e-8, 0.5, 2, Math.E, 10, 1234.5, 1e300, 5e-324 }.Select(DMath.Log).ToArray());
                case "pow": return A(new[] { (0.3, 1.4), (0.02, 1.4), (0.9, 1.4), (2.0, 0.5), (10, -2.5), (1.5, 30), (-2, 3), (0.75, 1.5) }.Select(p => DMath.Pow(p.Item1, p.Item2)).ToArray());
                case "mix32": return A(new uint[] { 0, 1, 0xdeadbeef, 0xffffffff }.Select(h => (double)DMath.Mix32(h)).ToArray());
                case "hash2": return A(new[] { (0, 0, 0u), (1, 0, 0u), (0, 1, 0u), (-5, 17, 99u), (123456, -654321, 20261214u), (2147483647, -2147483648, 1u) }.Select(p => (double)DMath.Hash2(p.Item1, p.Item2, p.Item3)).ToArray());
                case "hash3": return A(DMath.Hash3(0, 0, 0, 0), DMath.Hash3(7, -3, 11, 5));
                case "hashStr": return A(new[] { "", "a", "vegetation", "home.strip.07", "ünïcødé ✈" }.Select(s => (double)DMath.HashStr(s)).ToArray());
                case "hashNum": return A(new[] { 0, 1, 4294967296, 4503599627370496.0 + 12345 }.Select(n => (double)DMath.HashNum(n)).ToArray());
                case "rng": { var r = new Mulberry32(7001); return A(Enumerable.Range(0, 6).Select(_ => r.Next()).ToArray()); }
                case "vnoise": return A(PTS.Select(p => DMath.VNoise(p[0], p[1], 42)).ToArray());
                case "gnoise": return A(PTS.Select(p => DMath.GNoise(p[0], p[1], 42)).ToArray());
                case "fbm": return A(PTS.Select(p => DMath.FbmG(p[0], p[1], octaves: 5, seed: 7)).ToArray());
                case "warp": return A(PTS.Select(p => { DMath.Warp(p[0], p[1], 30, 200, 3, 3, out double wx, out double wy); return A(wx, wy); }));
                case "legacyNoise": return A(PTS.Select(p => DMath.LegacyNoise(p[0], p[1])).ToArray());
                case "legacyFbm": return A(PTS.Select(p => DMath.LegacyFbm(p[0], p[1])).ToArray());
                case "streams":
                {
                    JsonNode St(Sfc32 r) => A(Enumerable.Range(0, 5).Select(_ => (double)r.U32()).ToArray());
                    double home = Planet.EncodeTile(Planet.HOME_TILE);
                    var raw = Sfc32.Stream(1, 1, "x", "y");
                    return JsonNode.Obj().Add("terrain", St(Planet.WorldStream(home, "terrain"))).Add("vegetation", St(Planet.WorldStream(home, "vegetation")))
                        .Add("keyed", St(Planet.WorldStream(Planet.HOME_TILE.Key, "terrain"))).Add("other", St(Planet.WorldStream(Planet.EncodeTile(new Tile(3, 12, 4095, 0)), "airfields")))
                        .Add("raw", A(raw.Next(), raw.Next(), raw.Next()));
                }
                case "world":
                    return JsonNode.Obj().Add("id", Planet.WORLD_ID).Add("seed", Planet.WORLD_SEED).Add("generatorVersion", Planet.GENERATOR_VERSION).Add("definitionVersion", Planet.DEFINITION_VERSION)
                        .Add("radius", Planet.RADIUS).Add("levels", SkyData.Module("world")["LEVELS"]);
                case "tiles":
                {
                    var tiles = new[] { Planet.HOME_TILE, new Tile(0, 0, 0, 0), new Tile(2, 1, 1, 0), new Tile(5, 3, 7, 7), new Tile(3, 12, 4095, 0), new Tile(4, 22, 4194303, 123) };
                    return A(tiles.Select(t => JsonNode.Obj().Add("key", t.Key).Add("id", Planet.EncodeTile(t)).Add("back", Planet.DecodeTile(Planet.EncodeTile(t)).Key)
                        .Add("nb", A(Planet.Neighbours(t).Select(n => S(n.Key)))).Add("centre", V(Planet.TileToUnit(t))).Add("corner", V(Planet.TileToUnit(t, 0, 1)))));
                }
                case "frame":
                {
                    var F = Planet.HomeFrame; Planet.LatLon(F.anchor, out double lat, out double lon);
                    var pts = new[] { (0.0, 0.0), (2600, -1800), (-15000, 42000), (60000, 60000) }.Select(p =>
                    {
                        var u = F.ToUnit(p.Item1, p.Item2); F.FromUnit(u, out double bx, out double bz);
                        return JsonNode.Obj().Add("u", V(u)).Add("back", A(bx, bz)).Add("tile", F.TileAt(p.Item1, p.Item2, Planet.LEVEL_TERRAIN).Key).Add("detail", F.TileAt(p.Item1, p.Item2, Planet.LEVEL_DETAIL).Key);
                    });
                    F.TileCentre(Planet.HOME_TILE, out double cx, out double cz);
                    return JsonNode.Obj().Add("anchor", V(F.anchor)).Add("east", V(F.east)).Add("north", V(F.north)).Add("latLon", JsonNode.Obj().Add("lat", lat).Add("lon", lon))
                        .Add("points", A(pts)).Add("homeTile", A(cx, cz));
                }
                case "islands":
                    return A(Isl().Select(iz =>
                    {
                        var rw = iz.rw; var h = new double[24];
                        for (int i = 0; i < 24; i++) { double a = i * 2.399963229728653, d = (i + 0.5) / 24 * iz.R * 1.3; h[i] = Islands.LandH(iz, iz.x + DMath.Cos(a) * d, iz.z + DMath.Sin(a) * d); }
                        var strip = new[] { -0.5, -0.25, 0, 0.25, 0.5 }.Select(f => { double x = rw.x + rw.dx * rw.len * f, z = rw.z + rw.dz * rw.len * f; return A(Islands.LandH(iz, x, z), Islands.RwElevAt(rw, x, z)); });
                        return JsonNode.Obj().Add("id", iz.id).Add("n", iz.n).Add("name", iz.name).Add("tile", iz.tile).Add("x", iz.x).Add("z", iz.z).Add("R", iz.R).Add("type", S(iz.type))
                            .Add("islets", A(iz.islets.Select(t => JsonNode.Arr(S(t.id), S(t.tile), N(t.x), N(t.z), N(t.R)))))
                            .Add("rw", JsonNode.Obj().Add("id", rw.id).Add("x", rw.x).Add("z", rw.z).Add("dx", rw.dx).Add("dz", rw.dz).Add("len", rw.len).Add("hw", rw.hw).Add("elev", rw.elev).Add("slope", rw.slope).Add("surf", rw.surf))
                            .Add("h", A(h)).Add("strip", A(strip)).Add("wind", A(iz.windFrom, iz.windSpd));
                    }));
                case "ground":
                {
                    var all = Isl(); var land = new List<Island>();
                    foreach (var iz in all.Take(4)) { land.Add(iz); land.AddRange(iz.islets); }
                    land.AddRange(all.Skip(12).Take(3));
                    var g = new double[40];
                    for (int i = 0; i < 40; i++)
                    {
                        double x = -3000 + (i % 8) * 900 + i * 7.3, z = -9000 + Math.Floor(i / 8.0) * 2300 - i * 3.1, h = -25;
                        foreach (var iz in land) h = Js.Max(h, Islands.LandH(iz, x, z));
                        g[i] = h;
                    }
                    return A(g);
                }
                case "ids":
                    return JsonNode.Obj().Add("strip", A(new[] { 0, 7, 100, 103 }.Select(n => S(Ids.StripId(n))))).Add("island", A(new[] { 0, 7, 100, 103 }.Select(n => S(Ids.IslandId(n)))))
                        .Add("parse", A(new[] { "home.strip.07", "home.strip.easy.03", "home.islet.04.1", "home.strip.7", "home.strip.100", "away.strip.01" }.Select(s => HomeRefNode(Ids.ParseHome(s)))))
                        .Add("reach", Ids.ReachOf(new[] { "home.strip.00", "home.strip.easy.09", "home.strip.04", "nonsense" }))
                        .Add("byId", A(new[] { "home.island.03", "home.strip.easy.02", "home.islet.03.0" }.Select(id => { var iz = Islands.ById(id); return S(iz?.id); })));
                case "geo":
                    return A(Dirs().Select(p => { Geo.Sample(p.x, p.y, p.z, out var s); return JsonNode.Arr(N(s.h), N(s.crust), N(s.plate), N(s.edge), N(s.uplift), S(Geo.ZoneOf(s.h))); }));
                case "climate":
                    return A(Dirs().Select(p => { double h = Geo.ElevationAt(p); var c = Climate.ClimateAt(p.x, p.y, p.z, h); return JsonNode.Arr(N(c.temperature), N(c.rain), N(c.moist), N(c.aridity), S(c.biome)); }));
                case "grids":
                {
                    var gg = Geo.GeoGrid(); var cg = Climate.ClimateGrid(); var B = Drainage.GetBasins();
                    return JsonNode.Obj().Add("h", Digest.Of(gg.h)).Add("coastKm", Digest.Of(gg.coastKm)).Add("tSea", Digest.Of(cg.tSea)).Add("rain", Digest.Of(cg.rain)).Add("runoff", Digest.Of(cg.runoff))
                        .Add("level", Digest.Of(B.level)).Add("down", Digest.Of(B.down)).Add("flow", Digest.Of(B.flow))
                        .Add("lakes", A(B.lakes.Where(l => l.real).Select(l => JsonNode.Arr(N(l.head), N(l.level), N(l.cells.Count), JsonNode.Boolean(l.terminal)))));
                }
                case "drainage":
                {
                    var R = Drainage.MacroDrainage(new Tile(4, 2, 1, 1));
                    JsonNode F(Drainage.Flow e) => A(e.from, e.to, e.area, e.flow);
                    return JsonNode.Obj().Add("elev", Digest.Of(R.elev)).Add("down", Digest.Of(R.down)).Add("flow", Digest.Of(R.flow)).Add("area", Digest.Of(R.area)).Add("level", Digest.Of(R.level)).Add("lake", Digest.Of(R.lake))
                        .Add("exits", A(R.exits.Take(12).Select(F))).Add("entries", A(R.entries.Take(12).Select(F)));
                }
                case "stream":
                {
                    var pts = Dirs().Concat(FarNear()).ToList();
                    var tiles = new[] { (new Tile(0, 10, 435, 536), 32), (new Tile(0, 13, 6980, 8634), 16), (new Tile(4, 7, 40, 99), 32) };
                    return JsonNode.Obj().Add("heights", A(pts.Select(p => Height.HeightAt(p)).ToArray())).Add("surface", A(Near().Concat(Far()).Select(p => Height.SurfaceAt(p)).ToArray()))
                        .Add("tiles", A(tiles.Select(tn =>
                        {
                            var t = tn.Item1; var r = TileGen.BuildTile(t, tn.Item2, 1);
                            return JsonNode.Obj().Add("key", t.Key).Add("minH", r.minH).Add("maxH", r.maxH).Add("size", r.size).Add("empty", r.empty)
                                .Add("h", S(r.h != null ? Digest.Of(r.h) : null)).Add("grad", S(r.grad != null ? Digest.Of(r.grad) : null)).Add("col", S(r.col != null ? Digest.Of(r.col) : null))
                                .Add("lay", r.lay0 != null ? JsonNode.Arr(S(Digest.Of(r.lay0)), S(Digest.Of(r.lay1))) : JsonNode.Null())
                                .Add("props", r.props != null ? JsonNode.Arr(N(r.props.n), S(Digest.Of(r.props.y)), S(Digest.Of(r.props.at)), S(Digest.Of(r.props.kind)), S(Digest.Of(r.props.s))) : JsonNode.Null());
                        })));
                }
                case "biome":
                {
                    var pts = Dirs().Concat(FarNear()).ToList(); var o = new List<JsonNode>();
                    foreach (var p in pts)
                    {
                        double h = Height.HeightAt(p);
                        foreach (double s in new[] { 0, 0.6 })
                        {
                            var b = Biome.At(p.x, p.y, p.z, h, s);
                            o.Add(JsonNode.Arr(A(b.w0, b.w1, b.w2, b.w3), N(b.T), N(b.A), N(b.forest), N(b.tundra), N(b.rock), N(b.snow), N(b.beach), N(b.sea), A(b.r, b.g, b.b),
                                A(Enumerable.Range(0, 8).Select(b.Layer).ToArray()), N(Biome.FamilyAt(b))));
                        }
                    }
                    return A(o);
                }
            }
            throw new ArgumentException("no probe section " + name);
        }
    }
}
