// What the wheels meet (world/jobs.js groundAt, surfaceAt and bumpAt), behind an interface so the Unity build can
// hand the flight model its streamed terrain. HomeGround is the home sea's: the authored islands the game has loaded
// (jobs.js `land`), the highest of their land, never below the sea floor at −25 m.
using System;
using System.Collections.Generic;

namespace SkyRunner.Core.Flight
{
    public interface IGround
    {
        /// <summary>The ground's height (m) at (x, z) of the frame the flight runs in.</summary>
        double GroundAt(double x, double z);
        /// <summary>The surface under a wheel at (x, z).</summary>
        Surface SurfaceAt(double x, double z);
    }

    public static class Bumps
    {
        /// <summary>jobs.js bumpAt: small bumps in an unpaved surface.</summary>
        public static double At(Surface S, double x, double z) =>
            S.bump != 0 ? S.bump * ((DMath.LegacyNoise(x * 0.55, z * 0.55) - 0.5) * 1.4 + (DMath.LegacyNoise(x * 1.9 + 7, z * 1.9) - 0.5) * 0.6) : 0;
    }

    public sealed class HomeGround : IGround
    {
        readonly Island[] land;
        readonly double quiet2;

        /// <param name="landIds">the islands and islets loaded (their IDs), as jobs.js `land` lists them</param>
        public HomeGround(IEnumerable<string> landIds)
        {
            var l = new List<Island>();
            foreach (var id in landIds) l.Add(Islands.ById(id) ?? throw new ArgumentException("no island " + id));
            land = l.ToArray();
            double c = SkyData.Module("terrain")["HEIGHT"]["home"]["clearKm"].D * 750;
            quiet2 = c * c;
        }

        public double GroundAt(double x, double z)
        {
            double h = -25;
            foreach (var iz in land) { double v = Islands.LandH(iz, x, z); if (v > h) h = v; }
            if (x * x + z * z < quiet2) return h;
            // beyond the quiet water the game reads the streamed terrain too (jobs.js streamedAt): the Unity build's job
            throw new NotSupportedException("HomeGround covers the home sea only; the streamed terrain beyond it is the Unity build's");
        }

        public Surface SurfaceAt(double x, double z)
        {
            foreach (var iz in land)
            {
                var rw = iz.rw;
                if (rw == null) continue;
                Islands.RwLocal(rw, x, z, out double a, out double c);
                if ((Math.Abs(a) <= rw.len / 2 + 6 && Math.Abs(c) <= rw.hw + 2) || (Math.Abs(a) <= 8 && c > 0 && c <= rw.hw + 16) || (Math.Abs(a) <= 38 && c >= rw.hw + 9 && c <= rw.hw + 51))
                    return Surface.Of(rw.surf) ?? Surface.Paved;
            }
            return Surface.Rough;
        }
    }
}
