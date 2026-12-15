// three.js r187's Vector3 and Quaternion, the operations the flight model uses, with its exact order of operations
// (normalize multiplies by 1 / length, applyQuaternion goes through t = 2 q × v), so the C# flight model rounds as the
// web build does. Mutable value types: call the methods on fields and locals, never on a copy.
using System;

namespace SkyRunner.Core.Flight
{
    public struct V3
    {
        public double x, y, z;
        public V3(double x, double y, double z) { this.x = x; this.y = y; this.z = z; }
        public void Set(double x, double y, double z) { this.x = x; this.y = y; this.z = z; }
        public void Copy(in V3 v) { x = v.x; y = v.y; z = v.z; }
        public void Add(in V3 v) { x += v.x; y += v.y; z += v.z; }
        public void Sub(in V3 v) { x -= v.x; y -= v.y; z -= v.z; }
        public void AddScaledVector(in V3 v, double s) { x += v.x * s; y += v.y * s; z += v.z * s; }
        public void MultiplyScalar(double s) { x *= s; y *= s; z *= s; }
        public void DivideScalar(double s) => MultiplyScalar(1 / s);
        public double Dot(in V3 v) => x * v.x + y * v.y + z * v.z;
        public double LengthSq() => x * x + y * y + z * z;
        public double Length() => Math.Sqrt(x * x + y * y + z * z);
        public void Normalize() { double l = Length(); DivideScalar(l != 0 && !double.IsNaN(l) ? l : 1); }
        public void CrossVectors(in V3 a, in V3 b)
        {
            double ax = a.x, ay = a.y, az = a.z, bx = b.x, by = b.y, bz = b.z;
            x = ay * bz - az * by; y = az * bx - ax * bz; z = ax * by - ay * bx;
        }
        public void ApplyQuaternion(in Quat q)
        {
            double vx = x, vy = y, vz = z, qx = q.x, qy = q.y, qz = q.z, qw = q.w;
            double tx = 2 * (qy * vz - qz * vy), ty = 2 * (qz * vx - qx * vz), tz = 2 * (qx * vy - qy * vx);
            x = vx + qw * tx + qy * tz - qz * ty;
            y = vy + qw * ty + qz * tx - qx * tz;
            z = vz + qw * tz + qx * ty - qy * tx;
        }
        public void ApplyAxisAngle(in V3 axis, double angle) { var q = new Quat(); q.SetFromAxisAngle(axis, angle); ApplyQuaternion(q); }
        public override string ToString() => $"({x}, {y}, {z})";
    }

    public struct Quat
    {
        public double x, y, z, w;
        public Quat(double x, double y, double z, double w) { this.x = x; this.y = y; this.z = z; this.w = w; }
        public static Quat Identity => new Quat(0, 0, 0, 1);
        public void Set(double x, double y, double z, double w) { this.x = x; this.y = y; this.z = z; this.w = w; }
        public void Copy(in Quat q) { x = q.x; y = q.y; z = q.z; w = q.w; }
        public void Invert() { x *= -1; y *= -1; z *= -1; }
        public double Length() => Math.Sqrt(x * x + y * y + z * z + w * w);
        public void Normalize()
        {
            double l = Length();
            if (l == 0) { x = 0; y = 0; z = 0; w = 1; }
            else { l = 1 / l; x = x * l; y = y * l; z = z * l; w = w * l; }
        }
        public void SetFromAxisAngle(in V3 axis, double angle)
        {
            double half = angle / 2, s = Math.Sin(half);
            x = axis.x * s; y = axis.y * s; z = axis.z * s; w = Math.Cos(half);
        }
        /// <summary>this = this × b (three.js multiply).</summary>
        public void Multiply(in Quat b)
        {
            double qax = x, qay = y, qaz = z, qaw = w, qbx = b.x, qby = b.y, qbz = b.z, qbw = b.w;
            x = qax * qbw + qaw * qbx + qay * qbz - qaz * qby;
            y = qay * qbw + qaw * qby + qaz * qbx - qax * qbz;
            z = qaz * qbw + qaw * qbz + qax * qby - qay * qbx;
            w = qaw * qbw - qax * qbx - qay * qby - qaz * qbz;
        }
        public override string ToString() => $"({x}, {y}, {z}, {w})";
    }
}
