// Compares a JSON tree the C# code built with one the JS code wrote, value by value, as the web tests compare JSON text:
// numbers must be the same double (JSON writes −0 as 0, and NaN and ±∞ as null), strings and booleans equal, arrays the
// same length, objects the same keys in the same order.
using System.Collections.Generic;
using SkyRunner.Core;

namespace SkyRunner.Core.Tests
{
    public sealed class JsonCompare
    {
        public int Numbers, Strings, Others;
        public readonly List<string> Diffs = new List<string>();

        public static JsonCompare Run(JsonNode got, JsonNode want, string path = "$") { var c = new JsonCompare(); c.Walk(got, want, path); return c; }

        static string Show(JsonNode n) => n == null ? "(missing)" : n.Kind == JsonKind.Number ? n.Number.ToString("R") : n.Kind == JsonKind.String ? "\"" + n.String + "\"" : n.Kind.ToString();
        void Diff(string path, JsonNode got, JsonNode want) { if (Diffs.Count < 200) Diffs.Add($"{path}: C# {Show(got)}, JS {Show(want)}"); }

        void Walk(JsonNode got, JsonNode want, string path)
        {
            // what JSON.stringify writes for a number that is not finite
            if (got != null && got.Kind == JsonKind.Number && (double.IsNaN(got.Number) || double.IsInfinity(got.Number))) got = JsonNode.Null();
            if (got == null || want == null || got.Kind != want.Kind) { Diff(path, got, want); return; }
            switch (want.Kind)
            {
                case JsonKind.Number: Numbers++; if (!(got.Number == want.Number)) Diff(path, got, want); break;
                case JsonKind.String: Strings++; if (got.String != want.String) Diff(path, got, want); break;
                case JsonKind.Bool: Others++; if (got.Bool != want.Bool) Diff(path, got, want); break;
                case JsonKind.Null: Others++; break;
                case JsonKind.Array:
                    if (got.Items.Count != want.Items.Count) { Diffs.Add($"{path}: C# has {got.Items.Count} items, JS {want.Items.Count}"); }
                    for (int i = 0; i < want.Items.Count && i < got.Items.Count; i++) Walk(got.Items[i], want.Items[i], $"{path}[{i}]");
                    break;
                case JsonKind.Object:
                    if (got.Fields.Count != want.Fields.Count) Diffs.Add($"{path}: C# has {got.Fields.Count} keys, JS {want.Fields.Count}");
                    for (int i = 0; i < want.Fields.Count; i++)
                    {
                        var k = want.Fields[i].Key;
                        if (i < got.Fields.Count && got.Fields[i].Key != k) Diffs.Add($"{path}: key {i} is \"{got.Fields[i].Key}\" in C#, \"{k}\" in JS");
                        Walk(got.Get(k), want.Fields[i].Value, path + "." + k);
                    }
                    break;
            }
        }
    }
}
