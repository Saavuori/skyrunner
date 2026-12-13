# Sky Runner aircraft: the fuselage as an analytic surface.
# Sections are superellipses (exponent N) whose half width, half height and centre follow Catmull-Rom splines
# through the stations S [(z, hw, hh, yc)] exactly as src/plane/model.js does.  The surface is parameterised by
# s (normalised arc length round the section: 0 belly, 0.25 right side, 0.5 top, 0.75 left) and z.
import math
import numpy as np
from sr_common import station, cdt_domain, resample, point_in_poly

N = 2.7
E = 2.0 / N
_TH = np.linspace(-np.pi / 2, 1.5 * np.pi, 1441)
_R = np.linspace(0.3, 3.0, 136)          # aspect hw/hh


def _sec(th, hw, hh):
    c, s = np.cos(th), np.sin(th)
    return hw * np.sign(c) * np.abs(c) ** E, hh * np.sign(s) * np.abs(s) ** E


def _build_tables():
    S = np.zeros((len(_R), len(_TH)))
    P = np.zeros(len(_R))
    for i, r in enumerate(_R):
        x, y = _sec(_TH, r, 1.0)
        L = np.concatenate([[0], np.cumsum(np.hypot(np.diff(x), np.diff(y)))])
        P[i] = L[-1]
        S[i] = L / L[-1]
    return S, P


_S, _P = _build_tables()


def _rows(r):
    f = np.clip((r - _R[0]) / (_R[-1] - _R[0]) * (len(_R) - 1), 0, len(_R) - 1.001)
    i = np.floor(f).astype(int)
    return i, f - i


def theta_of_s(s, r):
    s = np.asarray(s, float) % 1.0
    i, w = _rows(np.asarray(r, float))
    out = np.empty_like(s)
    for k in np.unique(i):
        m = i == k
        a = np.interp(s[m], _S[k], _TH); b = np.interp(s[m], _S[k + 1], _TH)
        out[m] = a * (1 - w[m]) + b * w[m]
    return out


def s_of_theta(th, r):
    th = (np.asarray(th, float) + np.pi / 2) % (2 * np.pi) - np.pi / 2
    i, w = _rows(np.asarray(r, float))
    out = np.empty_like(th)
    for k in np.unique(i):
        m = i == k
        a = np.interp(th[m], _TH, _S[k]); b = np.interp(th[m], _TH, _S[k + 1])
        out[m] = a * (1 - w[m]) + b * w[m]
    return out


def perim(hw, hh):
    i, w = _rows(np.asarray(hw / hh, float))
    return hh * (_P[i] * (1 - w) + _P[i + 1] * w)


class Fuselage:
    def __init__(self, S):
        self.S = np.asarray(S, float)
        self.z0, self.z1 = self.S[0, 0], self.S[-1, 0]

    def sec(self, z):
        hw, hh, yc = station(self.S, z)
        return hw, hh, yc

    def point(self, s, z, grow=0.0):
        s = np.asarray(s, float); z = np.asarray(z, float)
        hw, hh, yc = self.sec(z)
        th = theta_of_s(s, hw / hh)
        x, y = _sec(th, hw + grow, hh + grow)
        return np.stack([x, yc + y, z * np.ones_like(x)], -1)

    def normal(self, s, z, e=1e-4):
        s = np.asarray(s, float); z = np.asarray(z, float)
        zz = np.clip(z, self.z0 + e, self.z1 - e)
        ds = self.point(s + e, zz) - self.point(s - e, zz)
        dz = self.point(s, zz + e) - self.point(s, zz - e)
        n = np.cross(ds, dz)
        return n / np.linalg.norm(n, axis=-1, keepdims=True)

    def P(self, z):
        hw, hh, _ = self.sec(z)
        return perim(hw, hh)

    def s_side(self, z, y, side=1):
        """param s of the point at height y on the right (side=+1) or left side at station z"""
        z = np.atleast_1d(np.asarray(z, float)); y = np.atleast_1d(np.asarray(y, float))
        hw, hh, yc = self.sec(z)
        t = np.clip((y - yc) / hh, -0.99999, 0.99999)
        th = np.arcsin(np.sign(t) * np.abs(t) ** (N / 2))
        s = s_of_theta(th, hw / hh)
        return s if side > 0 else 1.0 - s

    def x_at(self, z, y):
        """half width of the skin at height y (right side x)"""
        s = self.s_side(z, y)
        return self.point(s, z)[..., 0]


def chaikin(poly, it=3, closed=True):
    P = np.asarray(poly, float)
    for _ in range(it):
        Q = np.roll(P, -1, 0) if closed else P[1:]
        A = P if closed else P[:-1]
        new = np.empty((2 * len(A), P.shape[1]))
        new[0::2] = 0.75 * A + 0.25 * Q
        new[1::2] = 0.25 * A + 0.75 * Q
        P = new if closed else np.concatenate([P[:1], new, P[-1:]])
    return P


def side_outline(fus, pts_zy, side=1, it=4, step=0.01):
    """a side-view outline [(z, y)] (sharp corners, rounded by Chaikin) -> (s, z) param polyline"""
    P = chaikin(resample(np.asarray(pts_zy, float), 0.05), it)
    P = resample(P, step)
    s = fus.s_side(P[:, 0], P[:, 1], side)
    return np.stack([s, P[:, 0]], 1)


def to_A(fus, sz):
    sz = np.asarray(sz, float)
    return np.stack([sz[:, 0] * fus.P(sz[:, 1]), sz[:, 1]], 1)


def from_A(fus, AB):
    AB = np.asarray(AB, float)
    return np.stack([AB[:, 0] / fus.P(AB[:, 1]), AB[:, 1]], 1)


def offset_poly(P, d):
    """offset a closed CCW polyline by d (positive = outward for CCW)"""
    P = np.asarray(P, float)
    t = np.roll(P, -1, 0) - np.roll(P, 1, 0)
    t /= np.linalg.norm(t, axis=1, keepdims=True) + 1e-12
    n = np.stack([t[:, 1], -t[:, 0]], 1)
    return P + n * d


def ensure_ccw(P):
    P = np.asarray(P, float)
    a = 0.5 * np.sum(P[:, 0] * np.roll(P[:, 1], -1) - np.roll(P[:, 0], -1) * P[:, 1])
    return P if a > 0 else P[::-1]


def skin_domain(fus, holes_sz, step=0.08, z0=None, z1=None, nose_ring=None):
    """triangulated skin between z0 and z1 with window holes. returns (V3 game, F, sz param, AB uv)"""
    z0 = fus.z0 if z0 is None else z0
    z1 = fus.z1 if z1 is None else z1
    zs = np.unique(np.concatenate([np.linspace(z0, z1, int((z1 - z0) / 0.02) + 1)]))
    Pz = fus.P(zs)
    # outer boundary in (A, B): bottom seam A=0 going back up from z1 to z0 is the last edge
    n0 = nose_ring if nose_ring is not None else max(24, int(fus.P(np.array([z0]))[0] / step))
    n1 = max(8, int(fus.P(np.array([z1]))[0] / step))
    front = np.stack([np.linspace(0, 1, n0 + 1)[:-1] * Pz[0], np.full(n0, z0)], 1)
    right = np.stack([Pz, zs], 1)
    back = np.stack([np.linspace(1, 0, n1 + 1)[:-1] * Pz[-1], np.full(n1, z1)], 1)
    left = np.stack([np.zeros(len(zs)), zs[::-1]], 1)
    outer = np.concatenate([front, right[:-1], back, left[:-1]], 0)
    holes = [ensure_ccw(to_A(fus, h)) for h in holes_sz]
    # interior points: rows along z, spacing ~ step in both directions
    pts = []
    z = z0 + step * 0.5
    while z < z1 - step * 0.3:
        P = fus.P(np.array([z]))[0]
        n = max(8, int(round(P / step)))
        off = 0.5 * (len(pts) % 2)
        a = (np.arange(n) + 0.25 + 0.5 * ((int((z - z0) / step)) % 2)) / n * P
        pts.append(np.stack([a, np.full(n, z)], 1))
        # denser near the nose where the cowl curves
        z += step * (0.6 if z < z0 + 0.6 else 1.0)
    pts = np.concatenate(pts, 0)
    V2, F = cdt_domain(outer, holes, pts, step, ())
    sz = from_A(fus, V2)
    sz[:, 0] = np.clip(sz[:, 0], 0, 1)
    V3 = fus.point(sz[:, 0], sz[:, 1])
    return V3, F, sz, V2


def patch_domain(fus, outline_sz, step=0.06, grow=0.0):
    """a triangulated patch inside an outline (windows, gaskets): returns V3, F, sz, AB"""
    AB = ensure_ccw(to_A(fus, outline_sz))
    lo, hi = AB.min(0), AB.max(0)
    g = np.stack(np.meshgrid(np.arange(lo[0], hi[0], step), np.arange(lo[1], hi[1], step), indexing='ij'), -1).reshape(-1, 2)
    V2, F = cdt_domain(AB, [], g, step, ())
    sz = from_A(fus, V2)
    V3 = fus.point(sz[:, 0], sz[:, 1], grow)
    return V3, F, sz, V2


def ring_domain(fus, outer_sz, inner_sz, step=0.03, grow=0.0):
    """a strip between two outlines (a gasket or frame)"""
    O = ensure_ccw(to_A(fus, outer_sz)); I = ensure_ccw(to_A(fus, inner_sz))
    V2, F = cdt_domain(O, [I], np.zeros((0, 2)), step, ())
    sz = from_A(fus, V2)
    V3 = fus.point(sz[:, 0], sz[:, 1], grow)
    return V3, F, sz, V2
