# Sky Runner props: a small mesh builder for very cheap models on the shared props atlas (numpy only, no bpy).
# A model is built by a function that takes a builder B and adds parts: boxes, cylinders, tubes, lathes, skins,
# blobs, flat polygons and cards. Each part is mapped into one cell of the atlas (env_props_atlas.CELLS), carries a
# tint (vertex colour, multiplies the texture) and a motion weight (UV2: x weight, y phase, as the flora's wind).
# Vertices are shared only where the surface is smooth, so every face is smooth-shaded and hard edges stay hard.
# Frame: Blender's (Z up, metres), the model standing on its origin; -Y is the front.
# B(lod): lod 0 is the full model; at lod 1 the round parts get fewer sides and parts marked d=1 are left out.
import math
from contextlib import contextmanager
import numpy as np
import env_props_atlas as A


def lin(c):
    """'#rrggbb' or an sRGB triple -> linear rgb"""
    if isinstance(c, str):
        c = [int(c[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    c = np.asarray(c, np.float64)
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


WHITE = np.ones(3)


def grad(c0, c1, lo, hi, axis=2, p=1.0):
    """a tint that runs from c0 at `lo` to c1 at `hi` along an axis (world frame): for bellies, tips, grime"""
    a, b = lin(c0), lin(c1)

    def f(P):
        t = np.clip((P[:, axis] - lo) / (hi - lo), 0, 1) ** p
        return a[None] * (1 - t[:, None]) + b[None] * t[:, None]
    return f


def bez(p0, p1, p2, p3=None, k=6):
    """k + 1 points on a quadratic (3 points) or cubic (4) Bezier curve"""
    P = [np.asarray(p, np.float64) for p in ((p0, p1, p2) if p3 is None else (p0, p1, p2, p3))]
    out = []
    for i in range(k + 1):
        t = i / k
        Q = list(P)
        while len(Q) > 1:
            Q = [Q[j] * (1 - t) + Q[j + 1] * t for j in range(len(Q) - 1)]
        out.append(Q[0])
    return out


def arc(c, r, a0, a1, k=6, plane='xy'):
    """k + 1 points on a circular arc (degrees) about c in a plane"""
    out = []
    for i in range(k + 1):
        a = math.radians(a0 + (a1 - a0) * i / k)
        d = {'xy': (math.cos(a), math.sin(a), 0), 'xz': (math.cos(a), 0, math.sin(a)), 'yz': (0, math.cos(a), math.sin(a))}[plane]
        out.append(np.asarray(c, np.float64) + r * np.array(d))
    return out


def rot(rx=0, ry=0, rz=0):
    rx, ry, rz = (math.radians(a) for a in (rx, ry, rz))
    cx, sx, cy, sy, cz, sz = math.cos(rx), math.sin(rx), math.cos(ry), math.sin(ry), math.cos(rz), math.sin(rz)
    Rx = np.array([[1, 0, 0], [0, cx, -sx], [0, sx, cx]]); Ry = np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]])
    Rz = np.array([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]])
    return Rz @ Ry @ Rx


def unit(v):
    v = np.asarray(v, np.float64)
    L = np.linalg.norm(v)
    return v / L if L > 1e-12 else v


def frame(t, up=(0, 0, 1)):
    """u, v with u x v = t; v leans toward `up`"""
    t = unit(t)
    up = np.asarray(up, np.float64)
    if abs(np.dot(t, up)) > 0.95:
        up = np.array([0.0, -1.0, 0.0]) if abs(t[1]) < 0.9 else np.array([1.0, 0.0, 0.0])
    u = unit(np.cross(up, t))
    v = np.cross(t, u)
    return u, v


def ring(c, t, ru, rv=None, n=8, up=(0, 0, 1), a0=0.0):
    """n points round centre c in the plane across t (counter-clockwise seen from the tip of t): ru sideways, rv 'up'"""
    u, v = frame(t, up)
    rv = ru if rv is None else rv
    a = a0 + np.arange(n) * 2 * math.pi / n
    return np.asarray(c, np.float64)[None] + np.cos(a)[:, None] * u[None] * ru + np.sin(a)[:, None] * v[None] * rv


class _N(int):
    """a count already chosen for the LOD (see B.n)"""


class Node:
    def __init__(self, pivot=(0, 0, 0)):
        self.P = []; self.C = []; self.W = []; self.NUP = []; self.F = []; self.pivot = tuple(float(x) for x in pivot)


class B:
    def __init__(self, lod=0, seed=1):
        self.lod = lod
        self.rng = np.random.default_rng(seed)
        self.M = [np.eye(4)]
        self.nodes = {'': Node()}
        self.cur = ''
        self.pivots = {}
        self.ao = (0.14, 0.6)          # height and darkest factor of the baked contact shade at the ground; None: off
        self.dflt_w = None

    # ---------------- helpers
    def n(self, hi, lo=None):
        """a count for this LOD: hi at LOD0, lo (or half) at LOD1. A count that already went through here is kept"""
        if isinstance(hi, _N):
            return hi
        return _N(hi if self.lod == 0 else (lo if lo is not None else max(3, int(round(hi * 0.5)))))

    def hi(self):
        return self.lod == 0

    @contextmanager
    def at(self, loc=(0, 0, 0), r=(0, 0, 0), s=1.0):
        m = np.eye(4)
        sc = np.asarray(s if np.ndim(s) else (s, s, s), np.float64)
        m[:3, :3] = rot(*r) * sc[None, :]
        m[:3, 3] = loc
        self.M.append(self.M[-1] @ m)
        try:
            yield
        finally:
            self.M.pop()

    @contextmanager
    def node(self, name, pivot):
        """the parts added inside go to a child node whose origin is `pivot` (given in the current frame)"""
        pw = (self.M[-1] @ np.append(np.asarray(pivot, np.float64), 1))[:3]
        self.nodes.setdefault(name, Node(pw))
        self.pivots[name] = [float(x) for x in pw]
        prev = self.cur; self.cur = name
        try:
            yield
        finally:
            self.cur = prev

    def pivot(self, name, p):
        """record a named point (for a vertex animation's pivot), without making a node"""
        self.pivots[name] = [float(x) for x in (self.M[-1] @ np.append(np.asarray(p, np.float64), 1))[:3]]

    def rect(self, cell, uvr=None):
        u0, v0, u1, v1 = A.decal_rect(cell[6:]) if cell.startswith('decal:') else A.cell_rect(cell)
        if uvr is not None:
            a, b, c, d = uvr
            u0, u1 = u0 + (u1 - u0) * a, u0 + (u1 - u0) * c
            v0, v1 = v0 + (v1 - v0) * b, v0 + (v1 - v0) * d
        return u0, v0, u1, v1

    review = False

    def _add(self, P, faces, cell, tint=None, sw=None, ph=None, nup=False, ds=False):
        """P (k,3) local points; faces [(indices, [(u, v) in the cell, 0..1]...)]; tint: one colour or (k,3) linear"""
        nd = self.nodes[self.cur]
        M = self.M[-1]
        P = np.asarray(P, np.float64).reshape(-1, 3)
        Pw = P @ M[:3, :3].T + M[:3, 3]
        flip = np.linalg.det(M[:3, :3]) < 0
        k = len(P)
        if tint is None:
            C = np.ones((k, 3))
        elif isinstance(tint, np.ndarray) and tint.ndim == 2:
            C = tint
        elif callable(tint):
            C = np.asarray(tint(Pw), np.float64)
        else:
            C = np.ones((k, 3)) * lin(tint)
        w = self.dflt_w if sw is None else sw          # the motion weight (UV2 x): a number, 'h' (by height), or f(points)
        if w is None:
            Wt = np.zeros(k)
        elif callable(w):
            Wt = np.asarray(w(Pw), np.float64)
        elif isinstance(w, str):
            Wt = np.full(k, -1.0)              # 'h': by height, set in finish()
        else:
            Wt = np.full(k, float(w))
        ph = float(self.rng.random()) if ph is None else float(ph)
        mat = 2 if cell.startswith('decal:') else (1 if A.is_cutout(cell) else 0)
        if ds and mat == 0 and B.review:
            mat = 3                            # review renders only: two-sided opaque parts, not flagged as turned faces
        r = self.rect(cell)
        for rep in ((0, 1) if ds else (0,)):
            base = len(nd.P)
            nd.P += [tuple(p) for p in Pw]
            nd.C += [tuple(c) for c in C]
            nd.W += [(float(x), ph) for x in Wt]
            nd.NUP += [bool(nup)] * k
            for idx, uv in faces:
                idx = list(idx); uv = list(uv)
                if flip != (rep == 1):
                    idx = idx[::-1]; uv = uv[::-1]
                nd.F.append(([base + i for i in idx], [(r[0] + (r[2] - r[0]) * a, r[1] + (r[3] - r[1]) * b) for a, b in uv], mat))

    # ---------------- parts
    def box(self, c, size, cell, tint=None, grain=None, S=None, skip='', taper=(1, 1), end=None, fit=False, bottom=False, jit=True, **kw):
        """a box centred on c (bottom=True: standing on c). grain: the axis (0, 1, 2) that runs along the cell's U (the
        longest by default); S: the metres one cell spans (the longest side by default); fit: every face fills the cell;
        end: another cell for the two faces across the grain; skip: faces to leave out, e.g. '-z' or '-z+y'"""
        c = np.asarray(c, np.float64); size = np.asarray(size, np.float64)
        if bottom:
            c = c + np.array([0, 0, size[2] / 2])
        g = int(np.argmax(size)) if grain is None else grain
        S = float(size.max()) if S is None else S
        h = size / 2
        for a in range(3):
            for sg in (1, -1):
                if ('+' if sg > 0 else '-') + 'xyz'[a] in skip:
                    continue
                i, j = (a + 1) % 3, (a + 2) % 3
                corners = []
                for (si, sj) in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                    p = np.zeros(3); p[a] = sg * h[a]; p[i] = si * h[i]; p[j] = sj * h[j]
                    if p[2] > 0:
                        p[0] *= taper[0]; p[1] *= taper[1]
                    corners.append(p + c)
                cl = cell
                signs = ((-1, -1), (1, -1), (1, 1), (-1, 1))
                if (a == g and end is not None) or fit:
                    if a == g and end is not None:
                        cl = end
                    uvs = []
                    for (si, sj) in signs:              # upright and unmirrored seen from outside
                        u, v = (si * sg, sj) if a == 0 else ((-sj * sg, si) if a == 1 else (si * sg, sj))
                        uvs.append(((u + 1) / 2, (v + 1) / 2))
                else:
                    ua, va = (i, j) if (i == g or (j != g and size[i] >= size[j])) else (j, i)
                    du = min(1.0, size[ua] / S); dv = min(1.0, size[va] / S)
                    ou = self.rng.random() * (1 - du) if jit else 0.0; ov = self.rng.random() * (1 - dv) if jit else 0.0
                    uvs = []
                    for (si, sj) in signs:
                        s_u = si if ua == i else sj; s_v = sj if va == j else si
                        uvs.append((ou + du * (s_u + 1) / 2, ov + dv * (s_v + 1) / 2))
                idx = [0, 1, 2, 3] if sg > 0 else [3, 2, 1, 0]
                self._add(corners, [(idx, [uvs[q] for q in idx])], cl, tint, **kw)

    def skin(self, rings, cell, tint=None, around='v', along=None, S=None, closed=True, cap0=False, cap1=False, cap_cell=None,
             uvr=(0, 0, 1, 1), ds=False, cap_tint=None, wrap=1.0, planar=None, **kw):
        """a surface through a list of rings (each (n,3), counter-clockwise seen from the next ring) or apex points (3,).
        around: which cell axis runs round the rings ('v' or 'u'); the other runs along them: `along` (0..1 per ring), or
        the length along the rings over S metres per cell, folding back and forth, or 0..1 over the whole length.
        tint: one colour, or one per ring; closed=False: an open sheet (no seam)"""
        R = [np.asarray(r, np.float64) for r in rings]
        isap = [r.ndim == 1 for r in R]
        n = next(len(r) for r, a in zip(R, isap) if not a)
        ctr = [r if a else r.mean(0) for r, a in zip(R, isap)]
        L = np.concatenate([[0], np.cumsum([np.linalg.norm(ctr[i + 1] - ctr[i]) for i in range(len(R) - 1)])])
        if along is None:
            if S is None:
                along = L / max(L[-1], 1e-9)
            else:
                t = L / S
                along = [abs(((x + 1) % 2) - 1) for x in t]          # a triangle wave: the swatch mirrors, never wraps
        a0, b0, a1, b1 = uvr
        tints = None
        if isinstance(tint, (list, tuple)) and len(tint) == len(R) and not (len(tint) == 3 and np.isscalar(tint[0]) and not isinstance(tint[0], str)):
            tints = [lin(t) for t in tint]
        P = []; C = []; start = []
        for i, r in enumerate(R):
            start.append(len(P))
            pts = [r] * n if isap[i] else (list(r) + [r[0]] if closed else list(r))
            P += pts
            if tints is not None:
                C += [tints[i]] * len(pts)
        faces = []
        m = n if closed else n - 1

        def uv(i, j, mid=False):
            ar = ((j + (0.5 if mid else 0)) / m) * wrap
            al = along[i]
            ar = a0 + (a1 - a0) * ar if around == 'u' else b0 + (b1 - b0) * ar
            al = b0 + (b1 - b0) * al if around == 'u' else a0 + (a1 - a0) * al
            return (ar, al) if around == 'u' else (al, ar)
        for i in range(len(R) - 1):
            for j in range(m):
                if isap[i] and isap[i + 1]:
                    continue
                if isap[i]:
                    faces.append(([start[i] + j, start[i + 1] + j + 1, start[i + 1] + j], [uv(i, j, True), uv(i + 1, j + 1), uv(i + 1, j)]))
                elif isap[i + 1]:
                    faces.append(([start[i] + j, start[i] + j + 1, start[i + 1] + j], [uv(i, j), uv(i, j + 1), uv(i + 1, j, True)]))
                else:
                    faces.append(([start[i] + j, start[i] + j + 1, start[i + 1] + j + 1, start[i + 1] + j],
                                  [uv(i, j), uv(i, j + 1), uv(i + 1, j + 1), uv(i + 1, j)]))
        if planar is not None:                # the cell laid flat over the part: planar = the two axes, e.g. (0, 1)
            Pa = np.array(P)
            lo = Pa.min(0); sp = np.maximum(np.ptp(Pa, axis=0), 1e-9)
            pu = lambda k: (a0 + (a1 - a0) * (Pa[k, planar[0]] - lo[planar[0]]) / sp[planar[0]], b0 + (b1 - b0) * (Pa[k, planar[1]] - lo[planar[1]]) / sp[planar[1]])
            faces = [(idx, [pu(k) for k in idx]) for idx, _ in faces]
        self._add(P, faces, cell, np.array(C) if tints is not None else tint, ds=ds, **kw)
        for flag, i, rev in ((cap0, 0, True), (cap1, len(R) - 1, False)):
            if flag and not isap[i]:
                r = R[i]
                c = r.mean(0); u = r[0] - c; ru = np.linalg.norm(u) or 1.0
                nrm = unit(np.cross(r[1] - r[0], r[2] - r[0]))
                v = np.cross(nrm, u / ru)
                uvs = [(0.5 + 0.48 * np.dot(p - c, u / ru) / ru, 0.5 + 0.48 * np.dot(p - c, v) / ru) for p in r]
                idx = list(range(n))[::-1] if rev else list(range(n))
                ct = cap_tint if cap_tint is not None else (tints[i] if tints is not None else tint)
                if isinstance(ct, np.ndarray) and ct.ndim == 1:
                    ct = np.ones((n, 3)) * ct
                self._add(r, [(idx, [uvs[q] for q in idx])], cap_cell or cell, ct, **kw)

    def cyl(self, p0, p1, r0, cell, r1=None, n=8, cap=(True, True), up=(0, 0, 1), **kw):
        p0 = np.asarray(p0, np.float64); p1 = np.asarray(p1, np.float64)
        r1 = r0 if r1 is None else r1
        t = p1 - p0
        n = self.n(n)
        self.skin([ring(p0, t, r0, n=n, up=up), ring(p1, t, r1, n=n, up=up)], cell, cap0=cap[0], cap1=cap[1], **kw)

    def tube(self, pts, r, cell, n=5, cap=(False, False), up=(0, 0, 1), tip=False, **kw):
        """a tube along a polyline; r: one radius or one per point; tip=True closes the far end to a point"""
        pts = [np.asarray(p, np.float64) for p in pts]
        if self.lod and len(pts) > 3:
            pts = pts[::2] + ([pts[-1]] if (len(pts) - 1) % 2 else [])
            if not np.isscalar(r):
                r = list(r)[::2] + ([r[-1]] if (len(r) - 1) % 2 else [])
        rs = [r] * len(pts) if np.isscalar(r) else list(r)
        n = self.n(n)
        R = []
        for i, p in enumerate(pts):
            t = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)])
            R.append(ring(p, t, rs[i], n=n, up=up))
        if tip:
            R[-1] = pts[-1]
        self.skin(R, cell, cap0=cap[0], cap1=cap[1] and not tip, **kw)

    def lathe(self, prof, cell, n=8, c=(0, 0, 0), vs=None, squash=(1, 1), a0=0.0, **kw):
        """a profile [(radius, z), ...] turned round the vertical axis through c, bottom to top; a radius of 0 at an end
        is an apex. The cell's U runs round, V up the profile (vs: 0..1 per point, else by length)"""
        n = self.n(n)
        c = np.asarray(c, np.float64)
        R = []
        for (r, z) in prof:
            if r <= 1e-9:
                R.append(c + np.array([0, 0, z]))
            else:
                R.append(ring(c + np.array([0, 0, z]), (0, 0, 1), r * squash[0], r * squash[1], n=n, up=(0, 1, 0), a0=a0))
        if vs is None:
            L = np.concatenate([[0], np.cumsum([math.hypot(prof[i + 1][0] - prof[i][0], prof[i + 1][1] - prof[i][1]) for i in range(len(prof) - 1)])])
            vs = L / max(L[-1], 1e-9)
        self.skin(R, cell, around='u', along=list(vs), **kw)

    def blob(self, c, r, cell, n=6, m=3, noise=0.18, bottom=-1.0, top=1.0, seed=None, **kw):
        """a lumpy ellipsoid: n sides, m rings between the poles; bottom/top: the sine of the latitude where it starts
        and ends (-1, 1: a whole ellipsoid; bottom=0: a dome sitting on c, open below)"""
        rng = np.random.default_rng(seed) if seed is not None else self.rng
        n = self.n(n, max(4, n - 2)); m = self.n(m, max(1, m - 1))
        c = np.asarray(c, np.float64); r = np.asarray(r if np.ndim(r) else (r, r, r), np.float64)
        la0 = math.asin(max(-1, bottom)); la1 = math.asin(min(1, top))
        R = []; vs = []
        for i in range(m + 2):
            la = la0 + (la1 - la0) * i / (m + 1)
            z = math.sin(la); rr = math.cos(la)
            if rr < 1e-6:
                R.append(c + np.array([0, 0, z * r[2] * (1 + noise * 0.5 * (rng.random() - 0.5))]))
            else:
                a = (i % 2) * math.pi / n + np.arange(n) * 2 * math.pi / n
                k = 1 + noise * (rng.random(n) - 0.5) * 2
                R.append(c[None] + np.stack([np.cos(a) * rr * r[0] * k, np.sin(a) * rr * r[1] * k, np.full(n, z * r[2]) * (0.5 + 0.5 * k)], -1))
            vs.append(i / (m + 1))
        self.skin(R, cell, around='u', along=vs, **kw)

    def loft(self, spine, wid, hgt, cell, n=6, up=(0, 0, 1), tip0=None, tip1=None, **kw):
        """a body along a spine: elliptical sections `wid` wide and `hgt` high (half sizes) at each spine point;
        tip0/tip1: how far past the ends the surface closes to a point (None: an open end)"""
        sp = [np.asarray(p, np.float64) for p in spine]
        n = self.n(n, max(4, n - 2))
        R = []
        for i, p in enumerate(sp):
            t = sp[min(i + 1, len(sp) - 1)] - sp[max(i - 1, 0)]
            R.append(ring(p, t, wid[i], hgt[i], n=n, up=up))
        if tip0 is not None:
            R.insert(0, sp[0] - unit(sp[1] - sp[0]) * tip0)
        if tip1 is not None:
            R.append(sp[-1] + unit(sp[-1] - sp[-2]) * tip1)
        t = kw.get('tint')
        if isinstance(t, list) and len(t) == len(sp):
            kw['tint'] = ([t[0]] if tip0 is not None else []) + t + ([t[-1]] if tip1 is not None else [])
        self.skin(R, cell, **kw)

    def poly(self, pts, cell, uv=None, uvr=(0, 0, 1, 1), **kw):
        """a flat polygon (counter-clockwise seen from its front). uv: per point in the cell, else its box fitted to uvr"""
        P = np.asarray(pts, np.float64)
        if uv is None:
            nrm = unit(np.cross(P[1] - P[0], P[2] - P[0]))
            u, v = frame(nrm, up=(0, 0, 1) if abs(nrm[2]) < 0.9 else (0, 1, 0))
            a = P @ u; b = P @ v
            a = (a - a.min()) / max(np.ptp(a), 1e-9); b = (b - b.min()) / max(np.ptp(b), 1e-9)
            uv = [(uvr[0] + (uvr[2] - uvr[0]) * x, uvr[1] + (uvr[3] - uvr[1]) * y) for x, y in zip(a, b)]
        self._add(P, [(list(range(len(P))), list(uv))], cell, **kw)

    def card(self, c, w, h, cell, yaw=0.0, tilt=0.0, roll=0.0, uvr=(0, 0, 1, 1), **kw):
        """an upright card w wide and h high standing on c (bottom centre), turned yaw degrees and tilted back"""
        with self.at(c, (tilt, roll, yaw)):
            a, b, c2, d = uvr
            self._add([(-w / 2, 0, 0), (w / 2, 0, 0), (w / 2, 0, h), (-w / 2, 0, h)], [([0, 1, 2, 3], [(a, b), (c2, b), (c2, d), (a, d)])], cell, **kw)

    def flatcard(self, c, w, l, cell, yaw=0.0, z=0.012, uvr=(0, 0, 1, 1), **kw):
        """a card lying on the ground: w along its x, l along its y"""
        with self.at((c[0], c[1], (c[2] if len(c) > 2 else 0) + z), (0, 0, yaw)):
            a, b, c2, d = uvr
            self._add([(-w / 2, -l / 2, 0), (w / 2, -l / 2, 0), (w / 2, l / 2, 0), (-w / 2, l / 2, 0)],
                      [([0, 1, 2, 3], [(a, b), (c2, b), (c2, d), (a, d)])], cell, nup=True, **kw)

    def extrude(self, prof, lo, hi, cell, end=None, ends=(True, True), S=None, fit_end=True, skip=(), **kw):
        """a 2D profile [(a, b), ...] (counter-clockwise) in the local YZ plane, pushed along X from lo to hi. The cell's U
        runs along X, V round the profile (S metres per cell, else the whole way round once); end: the cell of the two
        end faces (fitted to the profile's box); skip: the profile edges (by index) to leave open"""
        prof = [(float(a), float(b)) for a, b in prof]
        k = len(prof)
        if sum(prof[i][0] * prof[(i + 1) % k][1] - prof[(i + 1) % k][0] * prof[i][1] for i in range(k)) < 0:
            prof = prof[::-1]                      # clockwise: turn it round, so the faces look outward either way
            skip = [(k - 2 - i) % k for i in skip]
        L = [0.0]
        for i in range(k):
            a, b = prof[i], prof[(i + 1) % k]
            L.append(L[-1] + math.hypot(b[0] - a[0], b[1] - a[1]))
        S = S or L[-1]
        du = min(1.0, (hi - lo) / S)
        for i in range(k):
            if i in skip:
                continue
            a, b = prof[i], prof[(i + 1) % k]
            v0 = min(1.0, L[i] / S) if L[i + 1] / S <= 1.0 else 0.0
            v1 = min(1.0, v0 + (L[i + 1] - L[i]) / S)
            P = [(lo, a[0], a[1]), (hi, a[0], a[1]), (hi, b[0], b[1]), (lo, b[0], b[1])]
            self._add(P, [([3, 2, 1, 0], [(0, v1), (du, v1), (du, v0), (0, v0)])], cell, **kw)
        ya = [p[0] for p in prof]; za = [p[1] for p in prof]
        fy = lambda y: (y - min(ya)) / max(max(ya) - min(ya), 1e-9); fz = lambda z: (z - min(za)) / max(max(za) - min(za), 1e-9)
        if ends[0]:
            self._add([(lo, a, b) for a, b in prof], [(list(range(k))[::-1], [(1 - fy(a), fz(b)) for a, b in prof][::-1])], end or cell, **kw)
        if ends[1]:
            self._add([(hi, a, b) for a, b in prof], [(list(range(k)), [(fy(a), fz(b)) for a, b in prof])], end or cell, **kw)

    def panel(self, o, ux, uy, cell, size=1.0, ds=False, **kw):
        """a flat rectangle from corner o spanned by ux and uy (its front faces ux x uy), cut into tiles of about `size`
        metres, each showing the whole cell, mirrored in turn so the joins match"""
        o = np.asarray(o, np.float64); ux = np.asarray(ux, np.float64); uy = np.asarray(uy, np.float64)
        nx = 1 if self.lod else max(1, int(round(np.linalg.norm(ux) / size))); ny = 1 if self.lod else max(1, int(round(np.linalg.norm(uy) / size)))
        for i in range(nx):
            for j in range(ny):
                P = [o + ux * (i + a) / nx + uy * (j + b) / ny for a, b in ((0, 0), (1, 0), (1, 1), (0, 1))]
                u0, u1 = (0, 1) if i % 2 == 0 else (1, 0); v0, v1 = (0, 1) if j % 2 == 0 else (1, 0)
                self._add(P, [([0, 1, 2, 3], [(u0, v0), (u1, v0), (u1, v1), (u0, v1)])], cell, ds=ds, **kw)

    # ---------------- result
    def finish(self):
        allz = [p[2] for nd in self.nodes.values() for p in nd.P]
        H = max(max(allz) if allz else 1.0, 1e-3)
        out = {}
        for name, nd in self.nodes.items():
            if not nd.F:
                continue
            P = np.array(nd.P); C = np.array(nd.C); W = np.array(nd.W)
            hm = W[:, 0] < 0
            W[hm, 0] = np.clip(P[hm, 2] / H, 0, 1) ** 1.5
            if self.ao:
                ah, ak = self.ao
                C = C * (ak + (1 - ak) * np.clip(P[:, 2] / ah, 0, 1))[:, None]
            out[name] = dict(P=P, C=np.clip(C, 0, 1), W=W, NUP=np.array(nd.NUP), F=nd.F, pivot=nd.pivot)
        return out

    def tris(self):
        return sum(len(f[0]) - 2 for nd in self.nodes.values() for f in nd.F)
