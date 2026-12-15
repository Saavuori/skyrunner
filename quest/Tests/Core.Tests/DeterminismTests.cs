// The determinism contract: the C# core reproduces tests/fixtures/determinism.json (the values the web build's
// tests/flight.test.js holds Node and the browsers to) exactly, section by section.
using System.Collections.Generic;
using System.Linq;
using SkyRunner.Core;
using Xunit;
using Xunit.Abstractions;

namespace SkyRunner.Core.Tests
{
    public class DeterminismTests
    {
        readonly ITestOutputHelper log;
        public DeterminismTests(ITestOutputHelper log) { this.log = log; Fixtures.Data(); }

        static JsonNode fixture;
        static JsonNode Fixture() => fixture ??= Fixtures.Load("tests", "fixtures", "determinism.json");

        public static IEnumerable<object[]> Sections() => DeterminismProbe.Sections.Select(s => new object[] { s });

        [Fact]
        public void TheProbeCoversEverySectionOfTheFixture()
        {
            Assert.Equal(Fixture().Keys.ToArray(), DeterminismProbe.Sections);
        }

        [Theory]
        [MemberData(nameof(Sections))]
        public void SectionMatchesTheWebBuildExactly(string section)
        {
            var c = JsonCompare.Run(DeterminismProbe.Section(section), Fixture()[section], section);
            log.WriteLine($"{section}: {c.Numbers} numbers, {c.Strings} strings, {c.Others} other values compared; {c.Diffs.Count} differ");
            foreach (var d in c.Diffs.Take(40)) log.WriteLine("  " + d);
            Assert.True(c.Diffs.Count == 0, $"{section}: {c.Diffs.Count} values differ from the web build, first: {string.Join("; ", c.Diffs.Take(8))}");
        }
    }
}
