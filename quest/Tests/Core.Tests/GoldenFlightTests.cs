// The golden flights: tests/fixtures/golden-flights.json holds four flights the web build's flight model flew under a
// scripted pilot (quest/tools/record-flights.js). The C# flight model replays the same inputs from the same state.
// spec() must match exactly. The trajectories cannot be bit-exact: physics.js uses Math.sin, cos, atan2, asin and
// pow (`**`), which V8 and the C runtime .NET calls compute independently (both within an ulp, not always the same
// one), and the flight model is not built from the project's deterministic maths (it does not shape the world).
// So the replay is held to tolerances far below anything a pilot could see, and every flight must end the same way.
using System;
using System.Collections.Generic;
using System.Linq;
using SkyRunner.Core;
using SkyRunner.Core.Flight;
using Xunit;
using Xunit.Abstractions;

namespace SkyRunner.Core.Tests
{
    public class GoldenFlightTests
    {
        // the largest differences allowed anywhere along a flight (every 0.1 s), against the web build's
        // (seen on Windows x64: under 2e-10 m, 2e-11 m/s; the margin is for other C runtimes' sin, atan2 and pow)
        public const double POS_M = 1e-6, VEL_MS = 1e-6, QUAT = 1e-9, RATE_RADS = 1e-9, RPM = 1e-12;

        readonly ITestOutputHelper log;
        public GoldenFlightTests(ITestOutputHelper log) { this.log = log; Fixtures.Data(); }

        static JsonNode fixture;
        static JsonNode Fixture() => fixture ??= Fixtures.Load("tests", "fixtures", "golden-flights.json");
        public static IEnumerable<object[]> Flights() { Fixtures.Data(); return Fixture()["flights"].Items.Select(f => new object[] { f["name"].S }); }
        static JsonNode Flight(string name) => Fixture()["flights"].Items.First(f => f["name"].S == name);
        static Dictionary<string, int> Ups(JsonNode f) => f["up"].Fields.ToDictionary(kv => kv.Key, kv => kv.Value.I);

        [Theory]
        [MemberData(nameof(Flights))]
        public void SpecMatchesExactly(string name)
        {
            var f = Flight(name); var sp = Spec.Of(f["plane"].S, Ups(f));
            Assert.Equal(Spec.Keys, f["SP"].Keys.ToArray());
            foreach (var k in Spec.Keys) Assert.True(sp[k] == f["SP"][k].D, $"{name}: SP.{k} is {sp[k]:R} in C#, {f["SP"][k].D:R} in JS");
            Assert.Equal(f["MASS"].D, sp.mass);
        }

        public sealed class Replay { public double pos, vel, quat, rate, rpm; public int states, exact; public string crashed; public FlightModel model; }

        public static Replay Fly(JsonNode f)
        {
            var sp = Spec.Of(f["plane"].S, Ups(f));
            var m = new FlightModel(sp, Profile.Of(f["profile"].S), new HomeGround(f["land"].Strings()));
            var s = f["start"]; var st = m.st;
            st.pos = new V3(s["pos"][0].D, s["pos"][1].D, s["pos"][2].D); st.vel = new V3(s["vel"][0].D, s["vel"][1].D, s["vel"][2].D);
            st.q = new Quat(s["q"][0].D, s["q"][1].D, s["q"][2].D, s["q"][3].D); st.w = new V3(s["w"][0].D, s["w"][1].D, s["w"][2].D);
            st.thr = s["thr"].D; st.rpm = s["rpm"].D; st.feed = s["feed"].D; st.cht = s["cht"].D; st.hot = s["hot"].D; st.fuel = s["fuel"].D;
            st.flaps = s["flaps"].D; st.flapPos = s["flapPos"].D; st.spoil = s["spoil"].D; st.spoilPos = s["spoilPos"].D; st.brake = s["brake"].Bool; st.t = s["t"].D; st.gz = s["gz"].D;
            st.cargo = s["cargo"].D; st.trim = s["trim"].D; st.airT = s["airT"].D; st.tdT = s["tdT"].D; st.impact = s["impact"].D; st.drift = s["drift"].D; st.ias = s["ias"].D;
            for (int i = 0; i < 4; i++) { var wn = s["wheels"][i]; m.WHEELS[i].on = wn[0].Bool; m.WHEELS[i].first = wn[1].Bool; m.WHEELS[i].comp = wn[2].D; }
            m.windV = new V3(f["windV"][0].D, f["windV"][1].D, f["windV"][2].D);
            double h = Fixture()["h"].D; int N = f["steps"].I, every = f["every"].I;
            var ctl = f["controls"].Items; var states = f["states"].Items; int k = 0, si = 0;
            var r = new Replay { model = m }; var c = new Controls();
            void Compare(int step)
            {
                while (si < states.Count && states[si][0].I < step) si++;
                if (si >= states.Count || states[si][0].I != step) return;
                var x = states[si]; r.states++;
                r.pos = Math.Max(r.pos, Math.Sqrt(Sq(st.pos.x - x[1].D) + Sq(st.pos.y - x[2].D) + Sq(st.pos.z - x[3].D)));
                r.vel = Math.Max(r.vel, Math.Sqrt(Sq(st.vel.x - x[4].D) + Sq(st.vel.y - x[5].D) + Sq(st.vel.z - x[6].D)));
                double dq = Math.Max(Math.Max(Math.Abs(st.q.x - x[7].D), Math.Abs(st.q.y - x[8].D)), Math.Max(Math.Abs(st.q.z - x[9].D), Math.Abs(st.q.w - x[10].D)));
                r.quat = Math.Max(r.quat, dq);
                bool same = st.pos.x == x[1].D && st.pos.y == x[2].D && st.pos.z == x[3].D && st.vel.x == x[4].D && st.vel.y == x[5].D && st.vel.z == x[6].D && dq == 0
                    && st.w.x == x[11].D && st.w.y == x[12].D && st.w.z == x[13].D && st.rpm == x[14].D;
                if (same) r.exact++;
                r.rate = Math.Max(r.rate, Math.Sqrt(Sq(st.w.x - x[11].D) + Sq(st.w.y - x[12].D) + Sq(st.w.z - x[13].D)));
                r.rpm = Math.Max(r.rpm, Math.Abs(st.rpm - x[14].D));
            }
            Compare(0);
            for (int i = 0; i < N; i++)
            {
                if (k < ctl.Count && ctl[k][0].I == i)
                {
                    var u = ctl[k++]; c = new Controls(u[1].D, u[2].D, u[3].D);
                    st.thr = u[4].D; st.flaps = u[5].D; st.spoil = u[6].D; st.brake = u[7].D != 0;
                }
                if (!m.Step(h, c)) { r.crashed = m.crashed + " at step " + i; return r; }
                if ((i + 1) % every == 0) Compare(i + 1);
            }
            return r;
        }
        static double Sq(double v) => v * v;

        [Theory]
        [MemberData(nameof(Flights))]
        public void ReplayFollowsTheWebBuild(string name)
        {
            var f = Flight(name); var r = Fly(f); var st = r.model.st; var end = f["end"];
            log.WriteLine($"{name}: {r.states} states compared, {r.exact} of them bit-identical; largest differences: position {r.pos:E2} m, velocity {r.vel:E2} m/s, quaternion {r.quat:E2}, rates {r.rate:E2} rad/s, rpm {r.rpm:E2}");
            log.WriteLine($"  end: C# at y {st.pos.y:F4} m, {st.ias:F4} m/s, {st.wheels} wheels, impact {st.impact:F4}, drift {st.drift:F4}; JS y {end["pos"][1].D:F4}, {end["ias"].D:F4} m/s, {end["wheels"].D} wheels, impact {end["impact"].D:F4}, drift {end["drift"].D:F4}");
            Assert.Null(r.crashed);
            Assert.Equal(f["states"].Count, r.states);
            Assert.True(r.pos <= POS_M, $"{name}: position off by {r.pos} m");
            Assert.True(r.vel <= VEL_MS, $"{name}: velocity off by {r.vel} m/s");
            Assert.True(r.quat <= QUAT, $"{name}: attitude quaternion off by {r.quat}");
            Assert.True(r.rate <= RATE_RADS, $"{name}: rates off by {r.rate} rad/s");
            Assert.True(r.rpm <= RPM, $"{name}: rpm off by {r.rpm}");
            Assert.Equal(end["wheels"].D, st.wheels);
            Assert.True(Math.Abs(st.impact - end["impact"].D) < 0.01 && Math.Abs(st.drift - end["drift"].D) < 0.01, $"{name}: touchdown impact {st.impact} / drift {st.drift}, JS {end["impact"].D} / {end["drift"].D}");
        }
    }
}
