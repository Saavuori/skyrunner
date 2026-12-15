// A port of src/flight/physics.js (the rigid body: lift, drag, side force, thrust, gravity, spring-damper wheels),
// src/flight/aero.js (the airframe's drag, the propeller) and the simple engine of src/flight/systems.js, plus the
// part of tick.js's flightStep the flight model owns (the engine, flaps and spoilers moving, the fuel, the clock).
// Same order of operations as the JS; Math.sin/cos/atan2/asin/pow are the platform's here as there (V8's and the C
// runtime's agree to the last bit almost always, not always), so a replay matches the web build closely, not exactly:
// see GoldenFlightTests. No allocation per step.
using System;

namespace SkyRunner.Core.Flight
{
    public struct Controls { public double e, a, r; public Controls(double e, double a, double r) { this.e = e; this.a = a; this.r = r; } }

    /// <summary>physics.js `st`: the aircraft's state.</summary>
    public sealed class FlightState
    {
        public V3 pos, vel, w; public Quat q = Quat.Identity;
        public double thr, rpm, feed = 1, gz = 1, flaps, flapPos, cargo, spoil, spoilPos, ias, fuel = 30, alpha, beta, trim, cht = 80, hot = 1, turb, airT, tdT, impact, t, drift;
        public int wheels; public bool brake, engineOut;
        public Surface surf;
    }

    public sealed class Wheel
    {
        public V3 p; public bool main, nose, skid; public double comp; public bool on, first;
        public Wheel(double x, double y, double z, bool main = false, bool nose = false, bool skid = false, double comp = 0) { p = new V3(x, y, z); this.main = main; this.nose = nose; this.skid = skid; this.comp = comp; }
    }

    public sealed class FlightModel
    {
        public Spec SP; public Profile P; public IGround ground;
        public readonly FlightState st = new FlightState();
        public V3 windV;
        /// <summary>Why the last step ended the flight (physics.js crash()), or null.</summary>
        public string crashed;

        static readonly V3 INERTIA = new V3(1300, 2300, 1000), UP = new V3(0, 1, 0);
        public const double NEG_STALL = -0.17, FEED_G = 0.1, FEED_DRAIN = 0.8, FEED_FILL = 0.4;
        public readonly Wheel[] WHEELS = { new Wheel(1.2, -1.55, 0.1, main: true, comp: 0.1), new Wheel(-1.2, -1.55, 0.1, main: true, comp: 0.1), new Wheel(0, -1.55, -2.4, nose: true, comp: 0.04), new Wheel(0, -0.55, 4.3, skid: true) };
        static readonly string[] HARD_WHY = { "Belly strike", "Tail strike", "Prop strike", "Wingtip strike", "Wingtip strike", "Flipped over", "Flipped over", "Nosed in" };
        static readonly V3[] HARD = { new V3(0, -0.68, -0.6), new V3(0, -0.5, 2.2), new V3(0, -1.05, -4.08), new V3(5.1, 0.72, -0.5), new V3(-5.1, 0.72, -0.5), new V3(0, 1.65, 3.95), new V3(0, 0.75, -1.4), new V3(0, -0.6, -3.6) };

        public FlightModel(Spec sp, Profile p, IGround g) { SP = sp; P = p; ground = g; }

        double MASS => SP.mass;
        public double SinkLimit() => SP.sink * Math.Sqrt(MASS / (MASS + st.cargo));
        public double SideLimit() => 0.75 * SP.side * SinkLimit();
        public double CdAirframe(double cl, double ge = 1) => SP.cd0 + SP.k * cl * cl * ge;
        public double PropForce(double pw, double u, double qd, double hot = 1) { double off = 1 - pw; return pw * hot * SP.thrust * Js.Max(0, 1 - Js.Max(u, 0) / SP.propV) - off * off * SP.prop * qd; }
        static double CLof(double a, double brk = 3.5)
        {
            if (a > 0.27) return Js.Max(1.6 - (a - 0.27) * brk, 0.9 * Math.Sin(2 * a));
            if (a < NEG_STALL) return Js.Min(0.25 + 5 * NEG_STALL + (NEG_STALL - a) * 3.5, 0.9 * Math.Sin(2 * a));
            return 0.25 + 5 * a;
        }
        public static double ChtTarget(double rpm, double V) => 70 + 170 * Math.Pow(rpm, 1.3) * (1.25 - 0.45 * Js.Min(1, V / 50));
        static double Clamp(double v, double a, double b) => v < a ? a : v > b ? b : v;
        static double Sq(double v) => v * v;   // JS `v ** 2` (.NET's Math.Pow(v, 2) replays the golden flights no differently)

        public void EngineHeat(double dt)
        {
            double T = st.fuel > 0 ? ChtTarget(st.rpm, st.ias) : 30;
            st.cht += (T - st.cht) * Js.Min(1, dt / (T > st.cht ? 30 : 20));
            st.hot = 1 - 0.3 * DMath.Smooth(250, 285, st.cht);
        }
        /// <summary>systems.js simpleTick: the fuel feed, the engine spooling, its heat.</summary>
        public void SimpleEngine(double dt)
        {
            bool fed = st.gz > FEED_G;
            st.feed += ((fed ? 1 : 0) - st.feed) * Js.Min(1, dt / (fed ? FEED_FILL : FEED_DRAIN));
            double rt = st.fuel > 0 && !st.engineOut ? st.thr * DMath.Smooth(0.15, 0.6, st.feed) : 0;
            st.rpm += (rt - st.rpm) * Js.Min(1, dt / (rt > st.rpm ? 2.4 : 0.9));
            EngineHeat(dt);
        }

        /// <summary>One fixed step as tick.js's flightStep runs the flight model (without its input shaping, assists, systems
        /// and weather): the engine, the flaps and spoilers moving, the fuel, the clock, then physics. False if it crashed.</summary>
        public bool Step(double h, in Controls c)
        {
            SimpleEngine(h);
            st.flapPos += Clamp(st.flaps - st.flapPos, -h * 0.6, h * 0.6);
            st.spoilPos += Clamp(st.spoil - st.spoilPos, -h * 1.5, h * 1.5);
            if (st.fuel > 0) { st.fuel -= h * SP.burn * (0.12 + 0.88 * st.rpm); if (st.fuel <= 0) st.fuel = 0; }
            st.t += h;
            return Physics(h, c);
        }

        V3 _n, _f, _r, _vb, _F, _T, _a, _b, _ww, _rp, _wp, _pv, _d, _lat, _Fc, _tq, _up, _va; Quat _qi, _dq;

        bool Crash(string why) { crashed = why; return false; }

        /// <summary>physics.js physics(dt, c). False if the step crashed (crashed says why).</summary>
        public bool Physics(double dt, in Controls c)
        {
            ref V3 pos = ref st.pos; ref V3 vel = ref st.vel; ref Quat q = ref st.q; ref V3 w = ref st.w;
            double M = MASS + st.cargo, kI = MASS / (MASS + 0.5 * st.cargo) / SP.inertia, sinkMax = SinkLimit();
            _f.Set(0, 0, -1); _f.ApplyQuaternion(q); _r.Set(1, 0, 0); _r.ApplyQuaternion(q);
            _qi.Copy(q); _qi.Invert();
            _va.Copy(vel); _va.Sub(windV);
            _vb.Copy(_va); _vb.ApplyQuaternion(_qi);
            double V = _va.Length(), u = -_vb.z;
            double alpha = V > 2 ? Math.Atan2(-_vb.y, u) : 0, beta = V > 2 ? Math.Asin(Clamp(_vb.x / V, -1, 1)) : 0;
            st.alpha = alpha; st.beta = beta; st.ias = V;
            double c2 = V > 2 ? (_vb.y * _vb.y + _vb.z * _vb.z) / (V * V) : 1, sb = V > 2 ? _vb.x / V : 0;
            double brk = P.stallBreak;
            double qd = 0.6125 * V * V, qn = qd / 1531, sq = Math.Sqrt(qn);
            bool stalled = alpha > 0.27 || alpha < NEG_STALL;
            double hg = Js.Max(0.3, pos.y + 0.7 - Js.Max(0, ground.GroundAt(pos.x, pos.z))), gr = Sq(16 * hg / (10.2 * SP.span)), ge = gr / (1 + gr);
            double cl = (CLof(alpha, brk) + st.flapPos * SP.flap) * (1 - 0.3 * st.spoilPos) * (1 + 0.12 * (1 - ge));
            double cd = CdAirframe(cl * c2, ge) + st.flapPos * 0.022 + 0.06 * st.spoilPos + (stalled ? 0.9 * c2 * Sq(Math.Sin(Math.Abs(alpha))) : 0);
            _F.Set(0, -9.81 * M, 0);
            if (V > 0.5)
            {
                _a.Copy(_va); _a.DivideScalar(V);
                _b.CrossVectors(_r, _a);
                if (_b.LengthSq() > 1e-6) { _b.Normalize(); _F.AddScaledVector(_b, qd * c2 * SP.S * cl); }
                _F.AddScaledVector(_a, -qd * SP.S * cd);
                _F.AddScaledVector(_r, -qd * (3 * sb * Math.Sqrt(c2) + SP.fuse * sb * Math.Abs(sb)));
            }
            double pw = st.rpm;
            _F.AddScaledVector(_f, PropForce(pw, u, qd, st.hot));

            double qe = qn + 0.35 * pw * st.hot * Js.Max(0, 1 - Js.Max(u, 0) / SP.propV), qy = Math.Sqrt(qn * qe);
            double E = Clamp(c.e + st.trim, -1, 1), wash = pw * 0.3 * Js.Max(0, 1 - V / 30);
            double pf = pw * Js.Max(0, 1 - V / 45) * SP.pf * P.pFactor;
            double cg = Js.Min(1.5, st.cargo / 400);
            double dA = V > 10 ? Clamp(w.z * 2.2 * SP.span / V, -0.3, 0.3) : 0, wander = (DMath.LegacyNoise(st.t * 0.6, 4.2) - 0.5) * 0.03;
            double aL = alpha + dA + wander, aR = alpha - dA - wander, wd = P.wingDrop;
            double asym = CLof(aL, brk) - CLof(aR, brk) - 5 * (aL - aR);
            double tb = st.turb * qn, tX = tb != 0 ? tb * (DMath.LegacyNoise(st.t * 1.3, 73) - 0.5) * 1.2 : 0, tZ = tb != 0 ? tb * (DMath.LegacyNoise(st.t * 1.7, 61) - 0.5) * 2.5 : 0;
            double aX = tX + 12 * qn * (0.07 + (E > 0 ? 0.35 : 0.25) * E - alpha) + 0.6 * qn * cl * cg + 4.5 * wash * E - (4.5 * sq + 0.6) * w.x;
            double aY = -6 * qy * beta - SP.rudder * qe * c.r + 0.7 * qn * c.a + 0.5 * pf - (3 * sq + 0.5) * w.y + 4 * qn * (Sdrag(aL) - Sdrag(aR)) * wd;
            double aZ = tZ - 5 * qn * c.a + 1.5 * qn * beta + 0.25 * pf - (4 * sq + 0.5) * w.z - 9 * qn * asym * wd;

            _T.Set(0, 0, 0);
            _ww.Copy(w); _ww.ApplyQuaternion(q);
            int wheels = 0; double sink = 0;
            foreach (var wh in WHEELS)
            {
                _rp.Copy(wh.p); _rp.ApplyQuaternion(q);
                _wp.Copy(_rp); _wp.Add(pos);
                double gh0 = ground.GroundAt(_wp.x, _wp.z);
                var surf = gh0 >= 0 ? ground.SurfaceAt(_wp.x, _wp.z) : Surface.Paved;
                double gh = gh0 >= 0 ? gh0 + Bumps.At(surf, _wp.x, _wp.z) * SP.rough : gh0;
                double pen = Js.Max(gh, 0) - _wp.y;
                wh.comp = Js.Max(0, pen);
                if (pen <= 0) { wh.on = wh.first = false; continue; }
                if (gh < 0) return Crash("Ditched in the sea");
                _n.Set((ground.GroundAt(_wp.x - 1, _wp.z) - ground.GroundAt(_wp.x + 1, _wp.z)) / 2, 1, (ground.GroundAt(_wp.x, _wp.z - 1) - ground.GroundAt(_wp.x, _wp.z + 1)) / 2); _n.Normalize();
                _pv.CrossVectors(_ww, _rp); _pv.Add(vel);
                double vn = _pv.Dot(_n);
                if (!wh.on) { wh.on = true; wh.first = true; st.impact = Js.Max(st.impact, -vn); }
                if (-vn > sinkMax * 1.4) return Crash("Hard landing");
                if (!wh.skid) { wheels++; sink = Js.Max(sink, -vn); }
                double N = Js.Max(0, 38000 * pen + (pen > 0.3 ? 500000 * (pen - 0.3) : 0) - 4200 * vn);
                _d.Copy(_f); _d.y = 0;
                if (_d.LengthSq() < 1e-6) _d.Set(0, 0, -1);
                _d.Normalize();
                if (wh.nose) _d.ApplyAxisAngle(UP, -c.r * 0.55 / (1 + V / 8));
                _d.AddScaledVector(_n, -_d.Dot(_n)); _d.Normalize();
                _lat.CrossVectors(_d, _n);
                double vl = _pv.Dot(_d), vt = _pv.Dot(_lat);
                if (wh.main && wh.first && (st.airT > 1.5 || st.tdT > 0))
                {
                    wh.first = false;
                    double slide = Math.Abs(vel.Dot(_lat));
                    st.drift = Js.Max(st.drift, slide);
                    if (slide > SideLimit() * 2) return Crash("Gear collapsed");
                }
                bool braking = wh.main && st.brake;
                double mu = wh.skid ? 0.4 : braking ? SP.brake * surf.brake : surf == Surface.Paved ? surf.roll : surf.roll * SP.rough;
                if (!wh.skid) st.surf = surf;
                _Fc.Copy(_n); _Fc.MultiplyScalar(N);
                _Fc.AddScaledVector(_d, -Clamp(vl * (braking ? 40000 : 3000), -mu * N, mu * N));
                _Fc.AddScaledVector(_lat, -Clamp(vt * 5000, -0.85 * N, 0.85 * N));
                _F.Add(_Fc);
                _tq.CrossVectors(_rp, _Fc); _T.Add(_tq);
            }
            for (int i = 0; i < HARD.Length; i++)
            {
                _wp.Copy(HARD[i]); _wp.x *= SP.span;
                _wp.ApplyQuaternion(q); _wp.Add(pos);
                double gh = ground.GroundAt(_wp.x, _wp.z);
                if (_wp.y >= Js.Max(gh, 0)) continue;
                if (gh < 0) return Crash("Ditched in the sea");
                return Crash(HARD_WHY[i]);
            }
            st.wheels = wheels;
            _up.Set(0, 1, 0); _up.ApplyQuaternion(q);
            st.gz = (_F.Dot(_up) / M + 9.81 * _up.y) / 9.81;

            vel.AddScaledVector(_F, dt / M);
            pos.AddScaledVector(vel, dt);
            _T.ApplyQuaternion(_qi);
            w.x += (aX + _T.x / INERTIA.x) * kI * dt;
            w.y += (aY + _T.y / INERTIA.y) * kI * dt;
            w.z += (aZ + _T.z / INERTIA.z) * kI * dt;
            double wl = w.Length();
            if (wl > 1e-6) { _a.Copy(w); _a.DivideScalar(wl); _dq.SetFromAxisAngle(_a, wl * dt); q.Multiply(_dq); q.Normalize(); }
            if (pos.y > 3000) { pos.y = 3000; vel.y = Js.Min(vel.y, 0); }
            return true;
        }
        static double Sdrag(double a) => 0.9 * Sq(Math.Sin(a)) * DMath.Smooth(0.25, 0.32, Math.Abs(a));
    }
}
