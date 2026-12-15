// The generated cross-check: quest/tools/make-probes.mjs draws hundreds of inputs from a fixed seed (points over the
// planet and near home, level-9 cells on land, terrain tiles under settlements) and stores what the web build makes
// of them; the C# core must make exactly the same of the same inputs.
using System.Collections.Generic;
using System.Linq;
using SkyRunner.Core;
using Xunit;
using Xunit.Abstractions;

namespace SkyRunner.Core.Tests
{
    public class CrossProbeTests
    {
        readonly ITestOutputHelper log;
        public CrossProbeTests(ITestOutputHelper log) { this.log = log; Fixtures.Data(); }

        static JsonNode fixture;
        static JsonNode Fixture() => fixture ??= Fixtures.Load("quest", "Tests", "Fixtures", "cross-probes.json");
        static JsonNode N(double v) => JsonNode.Num(v);
        static JsonNode S(string s) => JsonNode.Str(s);
        static JsonNode Bo(bool b) => JsonNode.Boolean(b);
        static JsonNode A(params double[] v) => JsonNode.Arr(v);
        static JsonNode V(in D3 p) => A(p.x, p.y, p.z);
        static D3 P(JsonNode n) => new D3(n[0].D, n[1].D, n[2].D);

        void Check(string what, JsonNode got, JsonNode want)
        {
            var c = JsonCompare.Run(got, want, what);
            log.WriteLine($"{what}: {c.Numbers} numbers, {c.Strings} strings, {c.Others} other values compared; {c.Diffs.Count} differ");
            foreach (var d in c.Diffs.Take(30)) log.WriteLine("  " + d);
            Assert.True(c.Diffs.Count == 0, $"{what}: {c.Diffs.Count} values differ from the web build, first: {string.Join("; ", c.Diffs.Take(6))}");
        }

        static JsonNode Bio(in D3 p, double h, double s)
        {
            var b = Biome.At(p.x, p.y, p.z, h, s);
            return JsonNode.Arr(A(b.w0, b.w1, b.w2, b.w3), N(b.T), N(b.A), N(b.forest), N(b.tundra), N(b.rock), N(b.snow), N(b.beach), N(b.sea), N(b.cover), A(b.r, b.g, b.b),
                A(Enumerable.Range(0, 8).Select(b.Layer).ToArray()), N(Biome.FamilyAt(b)));
        }

        [Fact]
        public void PointsMatchTheWebBuild()
        {
            var got = JsonNode.Arr();
            foreach (var pn in Fixture()["inputs"]["points"].Items)
            {
                var p = P(pn); Geo.Sample(p.x, p.y, p.z, out var g); double h = Height.HeightAt(p); var c = Climate.ClimateAt(p.x, p.y, p.z, h);
                got.Push(JsonNode.Obj().Add("h", h).Add("surface", Height.SurfaceAt(p))
                    .Add("geo", A(g.h, g.crust, g.landW, g.plate, g.other, g.edge, g.conv, g.uplift, g.home))
                    .Add("climate", JsonNode.Arr(N(c.temperature), N(c.rain), N(c.moist), N(c.evaporation), N(c.aridity), N(c.lat), N(c.coastKm), S(c.biome)))
                    .Add("flat", Bio(p, h, 0)).Add("slope", Bio(p, h, 0.35)));
            }
            Check("points", got, Fixture()["points"]);
        }

        [Fact]
        public void SettlementsMatchTheWebBuild()
        {
            var got = JsonNode.Arr(); int found = 0;
            foreach (var cn in Fixture()["inputs"]["cells"].Items)
            {
                var s = Sites.Get(cn[0].I, cn[1].I, cn[2].I);
                if (s == null) { got.Push(JsonNode.Null()); continue; }
                found++;
                var rw = s.rw; Sites.Village(s, out double va, out double vc, out double vr); var F = s.Frame; var around = JsonNode.Arr();
                foreach (var ac in new[] { (0.0, 0.0), (rw.len * 0.4, 3.0), (-rw.len / 2 - 30, -8.0), (rw.len / 2 + 300, 10.0), (20.0, rw.hw + 40), (va, vc), (rw.len, 400.0), (-900.0, -250.0) })
                {
                    double a = ac.Item1, c = ac.Item2; var u = F.ToUnit(a * rw.dx + c * rw.dz, a * rw.dz - c * rw.dx); double raw = Height.HeightAt(u);
                    around.Push(JsonNode.Arr(N(Sites.PadAt(s, u, raw)), Bo(Sites.ClearAt(s, u)), N(Height.GroundHeight(u)), N(Height.SurfaceAt(u))));
                }
                got.Push(JsonNode.Obj().Add("key", s.key).Add("id", s.id).Add("strip", s.strip).Add("name", s.name).Add("tier", s.tier).Add("family", s.family).Add("w", A(s.w))
                    .Add("score", s.score).Add("coast", s.coast).Add("river", s.river).Add("lake", s.lake).Add("u", V(s.u))
                    .Add("rw", JsonNode.Arr(N(rw.len), N(rw.hw), S(rw.surf), N(rw.elev), N(rw.slope), N(rw.dx), N(rw.dz), N(rw.cut), N(rw.windFrom), N(rw.windSpd)))
                    .Add("houses", s.houses).Add("seed", s.seed).Add("R", s.R).Add("village", A(va, vc, vr)).Add("around", around));
            }
            log.WriteLine($"{found} settlements in {got.Count} cells");
            Check("sites", got, Fixture()["sites"]);
        }

        [Fact]
        public void TilesMatchTheWebBuild()
        {
            var got = JsonNode.Arr();
            foreach (var tn in Fixture()["inputs"]["tiles"].Items)
            {
                var o = TileGen.BuildTile(new Tile(tn[0].I, tn[1].I, tn[2].I, tn[3].I), tn[4].I, 1);
                got.Push(JsonNode.Obj().Add("minH", o.minH).Add("maxH", o.maxH).Add("size", o.size).Add("empty", o.empty).Add("c", V(o.c)).Add("tx", A(o.tx)).Add("ty", A(o.ty))
                    .Add("site", o.hasSite ? JsonNode.Arr(N(o.siteKey), S(o.site?.id)) : JsonNode.Null())
                    .Add("org", o.empty ? JsonNode.Null() : A(o.orgX, o.orgY))
                    .Add("pos", S(o.pos != null ? Digest.Of(o.pos) : null)).Add("h", S(o.h != null ? Digest.Of(o.h) : null)).Add("grad", S(o.grad != null ? Digest.Of(o.grad) : null))
                    .Add("col", S(o.col != null ? Digest.Of(o.col) : null)).Add("lay", o.lay0 != null ? JsonNode.Arr(S(Digest.Of(o.lay0)), S(Digest.Of(o.lay1))) : JsonNode.Null())
                    .Add("props", o.props != null ? JsonNode.Arr(N(o.props.n), S(Digest.Of(o.props.at)), S(Digest.Of(o.props.y)), S(Digest.Of(o.props.s)), S(Digest.Of(o.props.yaw)), S(Digest.Of(o.props.kind)), S(Digest.Of(o.props.tint))) : JsonNode.Null()));
            }
            Check("tiles", got, Fixture()["tiles"]);
        }
    }
}
