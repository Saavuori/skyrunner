// progress.js spec(): an aircraft (src/data/aircraft.js) and its upgrade levels (src/data/upgrades.js) to the flight
// numbers (SP and MASS); the control profiles (src/data/profiles.js); the strips' surfaces (src/data/islands.js).
using System;
using System.Collections.Generic;

namespace SkyRunner.Core.Flight
{
    /// <summary>The flight numbers spec() makes (SP in progress.js), and the empty mass.</summary>
    public sealed class Spec
    {
        public double thrust, cap, burn, S, span, sink, brake, crates, cd0, k, propV, prop, fuse, rudder, flap, side, pf, rough, inertia;
        public double mass;
        public string plane;

        /// <summary>The numbers in the order spec() lists them (and JSON.stringify writes them).</summary>
        public static readonly string[] Keys = { "thrust", "cap", "burn", "S", "span", "sink", "brake", "crates", "cd0", "k", "propV", "prop", "fuse", "rudder", "flap", "side", "pf", "rough", "inertia" };
        public double this[string key]
        {
            get
            {
                switch (key)
                {
                    case "thrust": return thrust; case "cap": return cap; case "burn": return burn; case "S": return S; case "span": return span; case "sink": return sink;
                    case "brake": return brake; case "crates": return crates; case "cd0": return cd0; case "k": return k; case "propV": return propV; case "prop": return prop;
                    case "fuse": return fuse; case "rudder": return rudder; case "flap": return flap; case "side": return side; case "pf": return pf; case "rough": return rough;
                    case "inertia": return inertia;
                }
                throw new KeyNotFoundException(key);
            }
        }

        /// <summary>spec() for aircraft `plane` (an AIRCRAFT key; the Sky Runner if unknown) at upgrade levels `up` (by upgrade id; missing = 0).</summary>
        public static Spec Of(string plane, IReadOnlyDictionary<string, int> up)
        {
            var AC = SkyData.Module("aircraft")["AIRCRAFT"];
            var A = AC.Get(plane) ?? AC[SkyData.Module("aircraft")["START"].S];
            var BASE = SkyData.Module("aircraft")["BASE"]; var UPS = SkyData.Module("upgrades")["UPGRADES"];
            double Up(string key)
            {
                var b = BASE.Get(key); double v = b != null ? b.D : 1;
                foreach (var g in UPS.Items)
                {
                    int lv = up != null && up.TryGetValue(g["id"].S, out int l) ? l : 0;
                    var sc = g.Get("scale"); var sv = sc?.Get(key); if (sv != null) v *= 1 + sv.D * lv;
                    var ad = g.Get("add"); var av = ad?.Get(key); if (av != null) v += av.D * lv;
                }
                return v;
            }
            return new Spec
            {
                plane = plane, mass = A["mass"].D,
                thrust = Up("thrust") * A["thrust"].D, cap = Up("cap") * A["cap"].D, burn = Up("burn") * A["burn"].D, S = Up("S") * A["S"].D, span = Up("span"), sink = Up("sink") + A["sink"].D,
                brake = Up("brake"), crates = Up("crates") + A["crates"].D, cd0 = Up("cd0") * A["drag"].D, k = Up("k"), propV = Up("propV"), prop = Up("prop") * A["prop"].D, fuse = Up("fuse"),
                rudder = Up("rudder"), flap = A["flap"].D, side = A["side"].D, pf = A["pf"].D, rough = A["rough"].D, inertia = A["inertia"].D,
            };
        }
    }

    /// <summary>A control profile's numbers the flight model reads (src/data/profiles.js).</summary>
    public sealed class Profile
    {
        public string id; public double pFactor, wingDrop, stallBreak;
        public static Profile Of(string id)
        {
            var P = SkyData.Module("profiles"); var p = P["PROFILES"].Get(id);
            if (p == null) { id = P["DEFAULT_PROFILE"].S; p = P["PROFILES"][id]; }
            return new Profile { id = id, pFactor = p["pFactor"].D, wingDrop = p["wingDrop"].D, stallBreak = p["stallBreak"].D };
        }
    }

    /// <summary>A surface under the wheels (src/data/islands.js SURFACES).</summary>
    public sealed class Surface
    {
        public string id, name; public double roll, brake, bump;
        static Dictionary<string, Surface> all;
        public static Surface Of(string id)
        {
            if (all == null)
            {
                var d = new Dictionary<string, Surface>();
                foreach (var kv in SkyData.Module("islands")["SURFACES"].Fields)
                    d[kv.Key] = new Surface { id = kv.Key, name = kv.Value["name"].S, roll = kv.Value["roll"].D, brake = kv.Value["brake"].D, bump = kv.Value["bump"].D };
                all = d;
            }
            return id != null && all.TryGetValue(id, out var s) ? s : null;
        }
        public static Surface Paved => Of("paved");
        public static Surface Rough => Of("rough");
    }
}
