// Where the repository's files are, and the shared core's data loaded once for every test.
using System;
using System.IO;
using SkyRunner.Core;

namespace SkyRunner.Core.Tests
{
    public static class Fixtures
    {
        static readonly object gate = new object();
        static string root;

        /// <summary>The repository's root: the first folder above the test's binaries that has tests/fixtures/determinism.json.</summary>
        public static string Root
        {
            get
            {
                if (root != null) return root;
                for (var d = new DirectoryInfo(AppContext.BaseDirectory); d != null; d = d.Parent)
                    if (File.Exists(Path.Combine(d.FullName, "tests", "fixtures", "determinism.json"))) return root = d.FullName;
                throw new DirectoryNotFoundException("cannot find the repository (tests/fixtures/determinism.json) above " + AppContext.BaseDirectory);
            }
        }
        public static string Path_(params string[] parts) => Path.Combine(Root, Path.Combine(parts));
        public static JsonNode Load(params string[] parts) => Json.Parse(File.ReadAllText(Path_(parts)));

        /// <summary>Loads Runtime/Data/*.json (once).</summary>
        public static void Data()
        {
            lock (gate) if (!SkyData.Loaded) SkyData.LoadDirectory(Path_("quest", "Packages", "com.skyrunner.core", "Runtime", "Data"));
        }
    }
}
