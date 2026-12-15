// The web game's content (src/data/*.js), as exported to Runtime/Data/*.json by quest/tools/export-data.mjs. Load it
// once at start-up, before anything in the core is touched: SkyData.Load(read) with a function that returns a module's
// JSON text (Unity: a TextAsset's text; plain .NET: LoadDirectory). Each file's digest is recomputed over the parsed
// numbers and must match the one the exporter wrote, so the world is never generated from misread numbers.
using System;
using System.Collections.Generic;
using System.IO;

namespace SkyRunner.Core
{
    public static class SkyData
    {
        public static readonly string[] Modules = { "world", "geo", "terrain", "biomes", "settlements", "islands", "aircraft", "upgrades", "profiles" };
        static Dictionary<string, JsonNode> mods;
        static Dictionary<string, int> versions;

        public static bool Loaded => mods != null;

        public static void Load(Func<string, string> readModule)
        {
            var m = new Dictionary<string, JsonNode>(); var v = new Dictionary<string, int>();
            foreach (var name in Modules)
            {
                var doc = Json.Parse(readModule(name));
                if (doc["module"].S != name) throw new InvalidDataException($"data file for {name} says it is {doc["module"].S}");
                var nums = new List<double>();
                Json.Numbers(doc["exports"], nums);
                string got = Digest.Of(nums.ToArray());
                if (got != doc["digest"].S) throw new InvalidDataException($"data/{name}.json: numbers parsed to digest {got}, the exporter wrote {doc["digest"].S}: this runtime reads numbers differently");
                m[name] = doc["exports"]; v[name] = doc["VERSION"].I;
            }
            mods = m; versions = v;
        }

        public static void LoadDirectory(string dir) => Load(name => File.ReadAllText(Path.Combine(dir, name + ".json")));

        /// <summary>A module's exports, e.g. Module("geo")["GEO"].</summary>
        public static JsonNode Module(string name)
        {
            if (mods == null) throw new InvalidOperationException("SkyData.Load() must run before the core is used");
            return mods[name];
        }
        public static int Version(string name) { Module(name); return versions[name]; }
    }

    /// <summary>tests/determinism-probe.js digest(): every value's bits folded through mix32.</summary>
    public static class Digest
    {
        static string Fold(uint[] u)
        {
            uint h = 0x811c9dc5 ^ (uint)u.Length;
            for (int i = 0; i < u.Length; i++) h = DMath.Mix32(h ^ u[i]) ^ (uint)i;
            return h.ToString("x");
        }
        public static string Of(double[] a)
        {
            var u = new uint[a.Length * 2];
            for (int i = 0; i < a.Length; i++) { ulong b = double.IsNaN(a[i]) ? 0x7FF8000000000000UL : (ulong)BitConverter.DoubleToInt64Bits(a[i]); /* V8's one NaN */ u[2 * i] = (uint)b; u[2 * i + 1] = (uint)(b >> 32); }
            return Fold(u);
        }
        public static string Of(float[] a) { var d = new double[a.Length]; for (int i = 0; i < a.Length; i++) d[i] = a[i]; return Of(d); }
        public static string Of(int[] a) { var u = new uint[a.Length]; for (int i = 0; i < a.Length; i++) u[i] = unchecked((uint)a[i]); return Fold(u); }
        public static string Of(byte[] a) { var u = new uint[a.Length]; for (int i = 0; i < a.Length; i++) u[i] = a[i]; return Fold(u); }
    }
}
