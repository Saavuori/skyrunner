# Sky Runner creatures: the sculpting core. Plain numpy, so the same code runs in Blender's Python and in the system's.
# An animal is a signed distance field built from tubes (a centre line with a side, an upper and a lower radius at each
# point, the way an anatomical drawing gives a top and a bottom contour) and ellipsoids, melted into each other. The same
# field gives the sculpture (surface nets), every LOD's exact surface and normals, the skin weights and the texture bake.
#
# Frame: x = the animal's left, y = backwards (it faces -Y), z = up, metres, ground at z = 0. Specs are written with
# f = forward, so a point is P(x, f, z) = (x, -f, z). Everything is symmetric in x: only the left half is described.
import numpy as np
try: from scipy.spatial import cKDTree
except ImportError: cKDTree = None      # Blender's Python: it never evaluates the field

F32 = np.float32
THREADS = 4


def chunked(f):
    """Run f(self or nothing, points, ...) on slices of the points in a few threads (numpy lets them run side by side)."""
    from concurrent.futures import ThreadPoolExecutor
    import functools

    @functools.wraps(f)
    def g(*a, **k):
        i = 0 if isinstance(a[0], np.ndarray) else 1; Q = a[i]; n = len(Q)
        if n < 40000: return f(*a, **k)
        e = np.linspace(0, n, max(THREADS, n // 60000) + 1).astype(int)
        with ThreadPoolExecutor(THREADS) as ex: return np.concatenate(list(ex.map(lambda r: f(*a[:i], Q[r[0]:r[1]], *a[i + 1:], **k), zip(e, e[1:]))))
    return g



def P(x, f, z):
    return np.array([x, -f, z], float)


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def lerp(a, b, t):
    return a + (b - a) * t


def normalize(v, axis=-1):
    return v / np.maximum(np.linalg.norm(v, axis=axis, keepdims=True), 1e-12)


def catmull(vals, n):
    """Resample rows of vals (k, m) into n rows with a centripetal-like Catmull-Rom (uniform in the first 3 columns' length)."""
    v = np.asarray(vals, float)
    k = len(v)
    d = np.linalg.norm(np.diff(v[:, :3], axis=0), axis=1)
    s = np.concatenate([[0], np.cumsum(np.maximum(d, 1e-6))])
    # monotone-ish cubic Hermite with finite-difference tangents on the arc length
    m = np.zeros_like(v)
    for i in range(k):
        if i == 0: m[i] = (v[1] - v[0]) / (s[1] - s[0])
        elif i == k - 1: m[i] = (v[-1] - v[-2]) / (s[-1] - s[-2])
        else:
            a = (v[i] - v[i - 1]) / (s[i] - s[i - 1]); b = (v[i + 1] - v[i]) / (s[i + 1] - s[i])
            w = (s[i + 1] - s[i]) / (s[i + 1] - s[i - 1])
            m[i] = a * w + b * (1 - w)
            m[i, 3:] = np.where(a[3:] * b[3:] <= 0, 0, m[i, 3:])   # radii never overshoot
    q = np.linspace(0, s[-1], n)
    i = np.clip(np.searchsorted(s, q, side='right') - 1, 0, k - 2)
    h = (s[i + 1] - s[i])[:, None]; t = ((q - s[i])[:, None]) / h
    return ((2 * t ** 3 - 3 * t ** 2 + 1) * v[i] + (t ** 3 - 2 * t ** 2 + t) * h * m[i]
            + (-2 * t ** 3 + 3 * t ** 2) * v[i + 1] + (t ** 3 - t ** 2) * h * m[i + 1])


class Tube:
    """rows: (x, f, z, side, up, down[, e]) from one end to the other. side = half width along `axis`, up / down = the
    radius on either side of the centre line across it, e = the superellipse exponent (2 = ellipse, 3 = boxier).
    bones: the bones it drives, in order (their joints are found on the centre line). k: melt radius into the rest."""
    def __init__(self, name, rows, k=0.1, axis=(1, 0, 0), bones=(), n=64, cap=1.0, soft=None, skin=True, group='body', sub=False, chart=None, sections=None):
        self.tree, self.sections = None, sections
        r = np.array([list(w) + [2.0] * (7 - len(w)) for w in rows], float)
        r[:, 1] *= -1
        self.name, self.k, self.bones, self.cap, self.sub = name, k, list(bones), cap, sub
        self.skin, self.group, self.chart = skin and bool(bones), group, chart or name
        s = catmull(r, n)
        self.C = s[:, :3]; self.R = np.maximum(s[:, 3:6], 1e-4); self.E = np.clip(s[:, 6], 1.6, 6)
        ax = normalize(np.array(axis, float))
        T = np.gradient(self.C, axis=0); T = normalize(T)
        S = normalize(ax - T * (T @ ax)[:, None])
        U = np.cross(T, S)
        # "up" is +z for lengthwise tubes; for upright limbs it is forwards (-y)
        w = U[:, 2] - 0.35 * U[:, 1] if abs(T[:, 2]).mean() < 0.75 else -U[:, 1]
        if w.sum() < 0: U = -U
        self.T, self.S, self.U = T, S, U
        self.A = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(self.C, axis=0), axis=1))])
        self.L = self.A[-1]
        self.soft = soft
        m = self.R.max() * 1.05 + k * 1.5
        self.lo, self.hi = self.C.min(0) - m, self.C.max(0) + m

    def near(self, Q):
        """Which points are close enough to matter, and their nearest samples."""
        if self.tree is None: self.reach = max(self.R.max() * 1.02, self.L / len(self.C)) + self.k * 1.3; self.tree = cKDTree(self.C)      # (the tree last: other threads look for it)
        d, i = self.tree.query(Q, workers=1, distance_upper_bound=self.reach); m = np.isfinite(d); return m, i[m]

    def local(self, Q, i0=None):
        """Nearest place on the centre line: (arc length s, side u, up v, axial a, radii (3), exponent), in metres. a is
        only non-zero past the ends."""
        Q = np.asarray(Q, F32); n = len(Q)
        if i0 is None:
            if self.tree is None: self.near(Q[:1])
            i0 = self.tree.query(Q, workers=1)[1]
        C, D = self.C.astype(F32), np.diff(self.C, axis=0).astype(F32); L2 = (D * D).sum(1); N = len(C)
        best = None
        for off in (-1, 0):
            i = np.clip(i0 + off, 0, N - 2); w = Q - C[i]
            tt = (w * D[i]).sum(1) / L2[i]; t = np.clip(tt, 0, 1); e = w - t[:, None] * D[i]; d2 = (e * e).sum(1)
            if best is None: best = [i, t, e, d2]
            else:
                m = d2 < best[3]
                for k, v in enumerate((i, t, e, d2)): best[k] = np.where(m[:, None] if v.ndim > 1 else m, v, best[k])
        i, t, e, _ = best
        end = ((i == 0) & (t <= 0)) | ((i == N - 2) & (t >= 1))
        # then slide along to where the offset is square to the smoothed axis (Newton), so the bends show no facets
        A = self.A.astype(F32); dT = np.gradient(self.T, self.A, axis=0).astype(F32); s = A[i] + t * (A[i + 1] - A[i])
        lim = 4 * self.L / N; s0 = s
        for _ in range(4):
            i = np.clip(np.searchsorted(A, s, side='right') - 1, 0, N - 2); t = (s - A[i]) / (A[i + 1] - A[i])
            f = lambda X: (X[i] + (X[i + 1] - X[i]) * (t[:, None] if X.ndim > 1 else t)).astype(F32)
            e = Q - f(C); T = f(self.T)
            ds = (e * T).sum(1) / np.maximum(1 - (e * f(dT)).sum(1), 0.3)
            s = np.where(end, s, np.clip(np.clip(s + ds, s0 - lim, s0 + lim), 0, A[-1]))
        i = np.clip(np.searchsorted(A, s, side='right') - 1, 0, N - 2); t = (s - A[i]) / (A[i + 1] - A[i])
        f = lambda X: (X[i] + (X[i + 1] - X[i]) * (t[:, None] if X.ndim > 1 else t)).astype(F32)
        e = Q - f(C); S, U, T = f(self.S), f(self.U), f(self.T); R = f(self.R)
        a = (e * T).sum(1); u, v = (e * S).sum(1), (e * U).sum(1); m = 1.0
        return np.stack([f(self.A), u * m, v * m, np.where(end, a, 0), R[:, 0], R[:, 1], R[:, 2], f(self.E)], 1)

    def dist(self, Q, loc=None):
        l = self.local(Q) if loc is None else loc
        s, u, v, a, rs, ru, rd, e = l.T
        rv = np.where(v > 0, ru, rd)
        rc = np.minimum(np.minimum(rs, rv), 1e9) * self.cap
        rho = (np.abs(u / rs) ** e + np.abs(v / rv) ** e + np.abs(a / np.maximum(rc, 1e-4)) ** e + 1e-12) ** (1 / e)
        m = np.sqrt(u * u + v * v + a * a + 1e-12)
        d = m * (1 - 1 / np.maximum(rho, 1e-5))
        # inside, the radial measure is fine; outside a flat tube it overshoots, so damp it towards the thin radius
        return np.where(d > 0, np.minimum(d, (rho - 1) * np.maximum(rs, rv)), np.maximum(d, -np.minimum(rs, rv))).astype(F32)

    def at(self, p):
        """Arc length nearest a point."""
        return self.A[((self.C - p) ** 2).sum(1).argmin()]

    def boneweights(self, l, joints, parents, blend=1.1):
        """(n, len(bones)) weights along the tube, crossing over smoothly at each joint (the child's of each pair)."""
        s = l[:, 0]; n = len(self.bones); W = np.ones((len(s), n), F32)
        if n == 1: return W
        rr = np.minimum(self.R[:, 0], (self.R[:, 1] + self.R[:, 2]) / 2)
        cut = [0] + [self.at(joints[a] if parents[a] == b else joints[b]) for a, b in zip(self.bones, self.bones[1:])] + [self.L]
        S = [np.ones_like(s)]
        for i in range(1, n):
            r = np.interp(cut[i], self.A, rr) * blend
            gap = min(cut[i] - cut[i - 1], cut[i + 1] - cut[i])
            w = max(min(r * 2, gap * 1.8), 1e-3)
            S.append(smooth(cut[i] - w / 2, cut[i] + w / 2, s))
        S.append(np.zeros_like(s))
        for i in range(n): W[:, i] = S[i] * (1 - S[i + 1])
        return W / np.maximum(W.sum(1, keepdims=True), 1e-6)

    def charts(self, l):
        """The texture chart's name at each place: one per tube, or one per section [(name, (x, f, z) where it ends)...]."""
        if not self.sections: return np.full(len(l), self.chart, object)
        out = np.full(len(l), self.sections[-1][0], object)
        for nm, end in reversed(self.sections[:-1]): out[l[:, 0] < self.at(P(*end))] = nm
        return out


class Ell:
    """An ellipsoid: a muscle, a pad, a bony boss. radii along its own (side, forward, up); pitch and yaw/roll in degrees.
    sub=True cuts it away instead."""
    def __init__(self, name, c, r, pitch=0, yaw=0, roll=0, k=0.1, sub=False, bone=None, group='body', soft=None):
        self.name, self.k, self.sub, self.group, self.bones, self.soft = name, k, sub, group, [bone] if bone else [], soft
        self.skin = bool(bone); self.chart = name
        self.c = P(*c); self.r = np.array(r, float)
        a, b, c_ = np.radians([pitch, yaw, roll])
        # columns: side, forward, up
        f = np.array([np.sin(b) * np.cos(a), -np.cos(b) * np.cos(a), np.sin(a)])
        s = normalize(np.cross(f, [0, 0, 1.0])) * -1
        u = np.cross(s, f) * 1.0
        if u[2] < 0: u = -u
        s, u = s * np.cos(c_) + u * np.sin(c_), u * np.cos(c_) - s * np.sin(c_)
        self.M = np.stack([s, f, u])
        m = self.r.max() + k * 1.5
        self.lo, self.hi = self.c - m, self.c + m

    def local(self, Q): return ((Q - self.c) @ self.M.T).astype(F32)

    def dist(self, Q, loc=None):
        q = self.local(Q) if loc is None else loc
        k0 = np.linalg.norm(q / self.r, axis=1) + 1e-9
        k1 = np.linalg.norm(q / (self.r ** 2), axis=1) + 1e-9
        return (k0 * (k0 - 1) / k1).astype(F32)

    def boneweights(self, l, joints, parents, blend=1): return np.ones((len(l), 1), F32)

    def charts(self, l): return np.full(len(l), self.group, object)


def smin(a, b, k):
    h = np.maximum(k - np.abs(a - b), 0) / k
    return np.minimum(a, b) - h * h * k * 0.25


class Field:
    """All the parts of one animal. Mirrored in x by evaluating |x|."""
    def __init__(self, parts):
        self.parts = parts
        self.lo = np.min([p.lo for p in parts if not p.sub], 0); self.hi = np.max([p.hi for p in parts if not p.sub], 0)

    @chunked
    def __call__(self, Q, far=9.0):
        Q = np.array(Q, F32); Q[:, 0] = np.abs(Q[:, 0])
        d = np.full(len(Q), far, F32)
        for p in self.parts:
            m = np.all((Q > p.lo) & (Q < p.hi), axis=1)
            if not m.any(): continue
            i = np.flatnonzero(m)
            if isinstance(p, Tube):
                k, i0 = p.near(Q[i]); i = i[k]
                if not len(i): continue
                e = p.dist(Q[i], p.local(Q[i], i0))
            else: e = p.dist(Q[i])
            d[i] = -smin(-d[i], e, p.k) if p.sub else smin(d[i], e, p.k)
        return d

    def grad(self, Q, h):
        Q = np.asarray(Q, F32); g = np.zeros((len(Q), 3), F32)
        for i in range(3):
            o = np.zeros(3, F32); o[i] = h
            g[:, i] = self(Q + o) - self(Q - o)
        return g / (2 * h)

    def project(self, Q, h=0.004, it=4, limit=0.08, fixx=None):
        """Move points onto the surface."""
        Q = np.array(Q, F32); Q0 = Q.copy()
        for _ in range(it):
            d = self(Q); g = self.grad(Q, h)
            Q -= g * (np.clip(d, -limit, limit) / np.maximum((g * g).sum(1), 0.05))[:, None]
            if fixx is not None: Q[fixx, 0] = 0
        bad = np.linalg.norm(Q - Q0, axis=1) > limit * 1.5
        Q[bad] = Q0[bad]
        return Q

    def normals(self, Q, h=0.004):
        return normalize(self.grad(Q, h))

    def ao(self, Q, N, dists):
        a = np.ones(len(Q), F32)
        for d in dists: a *= 0.35 + 0.65 * np.clip(self(Q + N * d) / d, 0, 1)
        return a


def surface_nets(field, h, pad=0.1, block=8):
    """The field's surface for x >= -2h as quads (verts, quads). Only blocks near the surface are evaluated."""
    lo = field.lo - pad; hi = field.hi + pad
    lo[0] = -3 * h; lo[2] = min(lo[2], -3 * h)
    n = np.ceil((hi - lo) / (h * block)).astype(int) * block + 1
    V = np.full(n, 9.0, F32)
    # coarse pass at block corners' centres
    bn = (n - 1) // block
    g = np.stack(np.meshgrid(*[(np.arange(b) + 0.5) * block * h for b in bn], indexing='ij'), -1).reshape(-1, 3) + lo
    dc = field(g.astype(F32))
    near = np.flatnonzero(np.abs(dc) < block * h * 2.2)
    inside = np.flatnonzero(dc <= -block * h * 2.2)
    bi = np.stack(np.unravel_index(inside, bn), 1)
    for a, b, c in bi: V[a * block:(a + 1) * block + 1, b * block:(b + 1) * block + 1, c * block:(c + 1) * block + 1] = -9
    r = np.arange(block + 1) * h
    cell = np.stack(np.meshgrid(r, r, r, indexing='ij'), -1).reshape(-1, 3)
    bi = np.stack(np.unravel_index(near, bn), 1)
    for o in range(0, len(bi), 900):
        b = bi[o:o + 900]
        q = (b[:, None, :] * block * h + cell[None] + lo).reshape(-1, 3).astype(F32)
        d = field(q).reshape(len(b), block + 1, block + 1, block + 1)
        for (x, y, z), e in zip(b, d): V[x * block:(x + 1) * block + 1, y * block:(y + 1) * block + 1, z * block:(z + 1) * block + 1] = e
    neg = V < 0
    c = np.zeros(np.array(n) - 1, np.uint8)
    for dx in (0, 1):
        for dy in (0, 1):
            for dz in (0, 1): c += neg[dx:n[0] - 1 + dx, dy:n[1] - 1 + dy, dz:n[2] - 1 + dz]
    act = np.flatnonzero((c > 0) & (c < 8)); shape = c.shape
    ai = np.stack(np.unravel_index(act, shape), 1)
    idx = np.full(c.size, -1, np.int32); idx[act] = np.arange(len(act)); del c
    # vertex: the mean of the crossings on the cell's edges
    acc = np.zeros((len(ai), 3), F32); cnt = np.zeros(len(ai), F32)
    cor = [np.array(k) for k in np.ndindex(2, 2, 2)]
    val = {tuple(k): V[ai[:, 0] + k[0], ai[:, 1] + k[1], ai[:, 2] + k[2]] for k in cor}
    for a in cor:
        for ax in range(3):
            if a[ax]: continue
            b = a.copy(); b[ax] = 1; va, vb = val[tuple(a)], val[tuple(b)]
            m = (va < 0) != (vb < 0); t = np.where(m, va / np.where(m, va - vb, 1), 0)
            p = np.tile(a.astype(F32), (len(ai), 1)); p[:, ax] += t
            acc += p * m[:, None]; cnt += m
    verts = (ai + acc / np.maximum(cnt, 1)[:, None]) * h + lo
    quads = []
    lin = lambda i, j, k: idx[(i * shape[1] + j) * shape[2] + k]
    for ax in range(3):
        s0 = [slice(1, n[k] - 1) for k in range(3)]; s0[ax] = slice(0, n[ax] - 1)
        s1 = list(s0); s1[ax] = slice(1, n[ax])
        a, b = neg[tuple(s0)], neg[tuple(s1)]
        w = np.stack(np.nonzero(a != b), 1); flip = a[tuple(w.T)]
        w = w + np.array([0 if k == ax else 1 for k in range(3)])
        u, v = (ax + 1) % 3, (ax + 2) % 3
        q = []
        for du, dv in ((1, 1), (0, 1), (0, 0), (1, 0)):
            c_ = w.copy(); c_[:, u] -= du; c_[:, v] -= dv; q.append(lin(*c_.T))
        q = np.stack(q, 1); q[~flip] = q[~flip][:, ::-1]
        quads.append(q)
    quads = np.concatenate(quads); quads = quads[(quads >= 0).all(1)]
    return verts.astype(F32), quads


# ---------- noise ----------
_R = np.random.default_rng(7)
_LAT = _R.random((48, 48, 48, 2)).astype(F32)


@chunked
def noise(q, ch=0):
    """Smooth value noise in 0..1 on points (n, 3)."""
    i = np.floor(q).astype(np.int64); f = (q - i).astype(F32); f = f * f * f * (f * (f * 6 - 15) + 10)
    L = _LAT[..., ch]; r = 0
    for dx in (0, 1):
        wx = f[:, 0] if dx else 1 - f[:, 0]
        for dy in (0, 1):
            wy = f[:, 1] if dy else 1 - f[:, 1]
            for dz in (0, 1):
                wz = f[:, 2] if dz else 1 - f[:, 2]
                r = r + wx * wy * wz * L[(i[:, 0] + dx) % 48, (i[:, 1] + dy) % 48, (i[:, 2] + dz) % 48]
    return r


def fbm(q, oct=4, gain=0.5, ch=0):
    a, s, r = 1.0, 0.0, 0.0
    for o in range(oct): r = r + a * noise(q * 2.0 ** o + 13.7 * o, ch); s += a; a *= gain
    return r / s


def ridged(q, oct=3, ch=0):
    a, s, r = 1.0, 0.0, 0.0
    for o in range(oct): r = r + a * (1 - np.abs(2 * noise(q * 2.0 ** o + 5.1 * o, ch) - 1)); s += a; a *= 0.5
    return r / s


# ---------- hard parts: horns, claws, teeth, plates (their own shells, set into the skin) ----------
def horn(path, rad, seg=8, rings=5, axis=(1, 0, 0), flat=1.0, tip=True):
    """A tapering spike along a path [(x, f, z)...] with radii [...]: (verts, faces, t along it per vertex).
    flat < 1 squeezes it across `axis`."""
    p = np.array([P(*q) for q in path]); r = np.array(rad, float)
    v = catmull(np.column_stack([p, r]), rings + 1)
    C, R = v[:, :3], np.maximum(v[:, 3], 1e-4)
    T = normalize(np.gradient(C, axis=0)); ax = normalize(np.array(axis, float))
    S = normalize(ax - T * (T @ ax)[:, None]); U = np.cross(T, S)
    V, F, t = [], [], []
    m = rings if tip else rings + 1
    for i in range(m):
        for j in range(seg):
            a = 2 * np.pi * j / seg
            V.append(C[i] + R[i] * (np.cos(a) * S[i] * flat + np.sin(a) * U[i])); t.append(i / rings)
    for i in range(m - 1):
        for j in range(seg):
            a, b = i * seg + j, i * seg + (j + 1) % seg
            F.append((a, b, b + seg, a + seg))
    if tip:
        V.append(C[-1]); t.append(1.0); k = len(V) - 1; b = (m - 1) * seg
        for j in range(seg): F.append((b + j, b + (j + 1) % seg, k))
    return np.array(V), F, np.array(t)


def orient(V, F):
    """Faces turned outwards for a roughly star-shaped shell."""
    c = V.mean(0); s = 0
    for f in F:
        a, b, d = V[f[0]], V[f[1]], V[f[2]]
        s += np.dot(np.cross(b - a, d - a), (a + b + d) / 3 - c)
    return [tuple(reversed(f)) for f in F] if s < 0 else F


def ball(c, r, seg=10, rings=6):
    """An eyeball. c is (x, f, z)."""
    c = P(*c); V = [c + [0, 0, r]]; F = []
    for i in range(1, rings):
        for j in range(seg):
            a, b = np.pi * i / rings, 2 * np.pi * j / seg
            V.append(c + r * np.array([np.sin(a) * np.cos(b), np.sin(a) * np.sin(b), np.cos(a)]))
    V.append(c - [0, 0, r]); k = len(V) - 1
    for j in range(seg):
        F.append((0, 1 + j, 1 + (j + 1) % seg)); b = 1 + (rings - 2) * seg
        F.append((k, b + (j + 1) % seg, b + j))
    for i in range(rings - 2):
        for j in range(seg):
            a = 1 + i * seg + j; b = 1 + i * seg + (j + 1) % seg
            F.append((a, a + seg, b + seg, b))
    return np.array(V), F, np.zeros(len(V))


def fatten(parts, scale):
    """Scale parts' thickness: {group: factor}, centre lines untouched."""
    for p in parts:
        s = scale.get(p.group)
        if not s: continue
        if isinstance(p, Tube): p.R = p.R * s
        else: p.r = p.r * s
        p.k *= s; c = (p.lo + p.hi) / 2; p.lo, p.hi = c + (p.lo - c) * max(s, 1) - .02, c + (p.hi - c) * max(s, 1) + .02
    return parts
