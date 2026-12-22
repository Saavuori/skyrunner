# Sky Runner aircraft: the Tide Runner, a little flying boat (docs/AMPHIBIAN.md). An original design: a planing hull with
# a step and sponsons, a high wing that folds along the tail, the engine in a pod over the wing pushing from behind the
# cabin, a cruciform tail. Built in the GAME frame (Y up, metres, nose to -Z, right wing +X) with the shared helpers of
# the other aircraft; textures, export and far copy in amphibian_tex.py and amphibian_main.py.
#   blender -b --python art/scripts/amphibian_main.py -- [build] [tex] [export] [render]
import math
import numpy as np
import bpy, bmesh
import sr_common as C
from sr_common import make_mesh, grid_mesh, empty, place, sweep, lathe, box, cylinder
import sr_build as B
from sr_build import Z
import sr_gear as G

ID = 'tide'
CLS = dict(none=0, hull=1, wing=2, tail=3, ctl=4, sponson=5, nacelle=6, deck=7)
GROUND = -1.3                      # the tyres' bottoms with the legs at full reach (src/data/hull.js gear.at)
MAIN = (0.98, 0.34)                # x, z of a main wheel
NOSEZ = -1.95
RT, WT, RN, WN = 0.18, 0.13, 0.165, 0.11
HUB = np.array([0.0, 1.02, 1.46])  # the propeller
PROP_R = 0.85
SPAN = 5.2
FOLD_X = 0.97                      # the wing's fold
EYE = np.array([-0.28, 0.50, -0.80])  # a 180 cm pilot's, head by the headrest (cabin_fit measures the room round it)


class Ctx:
    def __init__(self):
        self.id = ID
        self.cfg = dict(engine='tide', paint=(0.05, 0.5, 0.52))
        self.c = C.coll(ID)
        self.nodes = {}
        self.gear = {}

    def n(self, name):
        return f'{ID}.{name}'


def cr(pairs):
    """a smooth curve through (z, value) pairs that doesn't overshoot (monotone cubic)"""
    P = np.array(pairs, float); X, Y = P[:, 0], P[:, 1]
    h = np.diff(X); d = np.diff(Y) / h
    m = np.zeros(len(X)); m[0], m[-1] = d[0], d[-1]
    for i in range(1, len(X) - 1):
        m[i] = 0 if d[i - 1] * d[i] <= 0 else 2 * d[i - 1] * d[i] / (d[i - 1] + d[i])

    def f(x):
        x = np.clip(np.asarray(x, float), X[0], X[-1])
        i = np.clip(np.searchsorted(X, x, side='right') - 1, 0, len(X) - 2)
        t = (x - X[i]) / h[i]
        t2, t3 = t * t, t ** 3
        return (2 * t3 - 3 * t2 + 1) * Y[i] + (t3 - 2 * t2 + t) * h[i] * m[i] + (-2 * t3 + 3 * t2) * Y[i + 1] + (t3 - t2) * h[i] * m[i + 1]
    return f


# ---------------------------------------------------------------- the hull's lines
STEP = 0.14
KEEL_F = cr([(-3.18, -0.27), (-3.02, -0.44), (-2.75, -0.60), (-2.3, -0.755), (-1.7, -0.87), (-0.9, -0.94), (0.14, -0.95), (5, -0.95)])
KEEL_A = cr([(0.13, -0.855), (0.8, -0.79), (1.5, -0.68), (2.2, -0.555), (2.62, -0.46), (2.85, -0.30), (3.2, -0.12), (3.95, 0.06)])
CHINE_F = cr([(-3.18, -0.215), (-3.0, -0.27), (-2.6, -0.36), (-2.0, -0.475), (-1.2, -0.56), (0.14, -0.60)])
CHINE_A = cr([(0.13, -0.60), (0.8, -0.565), (1.5, -0.49), (2.2, -0.40), (2.62, -0.33), (2.85, -0.2), (3.2, -0.04), (3.95, 0.10)])
CHW = cr([(-3.18, 0.035), (-3.05, 0.15), (-2.8, 0.31), (-2.4, 0.46), (-1.8, 0.585), (-1.1, 0.635), (0.14, 0.62), (0.8, 0.50), (1.5, 0.33), (2.2, 0.205), (2.62, 0.155), (3.2, 0.105), (3.95, 0.04)])
SHEER = cr([(-3.18, -0.16), (-2.8, -0.07), (-2.35, 0.0), (-1.95, 0.02), (-1.4, -0.02), (-0.9, -0.03), (-0.35, 0.02), (0.2, 0.08), (1.0, 0.0), (1.8, -0.02), (2.6, 0.04), (3.95, 0.16)])
SHW = cr([(-3.18, 0.03), (-3.05, 0.13), (-2.8, 0.28), (-2.4, 0.42), (-1.8, 0.575), (-1.1, 0.665), (-0.3, 0.645), (0.4, 0.49), (1.0, 0.31), (1.8, 0.205), (2.6, 0.15), (3.95, 0.05)])
TOP = cr([(-3.18, -0.10), (-3.0, -0.045), (-2.7, 0.02), (-2.35, 0.07), (-2.1, 0.15), (-1.75, 0.50), (-1.4, 0.745), (-1.0, 0.845), (-0.6, 0.86), (-0.3, 0.84), (0.1, 0.76), (0.55, 0.56), (1.0, 0.34), (1.5, 0.215), (2.2, 0.20), (3.0, 0.235), (3.95, 0.27)])
# how square the section's top is: fuller over the cabin, for the heads in it
FULL = cr([(-3.18, 2.25), (-2.3, 2.3), (-1.4, 2.65), (-0.3, 2.65), (0.4, 2.25), (3.95, 2.25)])
NB, NR, NS, NU = 8, 3, 6, 13        # points across the bottom, the spray rail, the side, the top
ROW_CHINE, ROW_SIDE, ROW_SHEER = NB - 1, NB + NR - 1, NB + NR + NS - 1
NROW = NB + NR + NS + NU - 1


def warp(z, s):
    """the windscreen's foot runs forward to the middle, and the cabin's back edge leans under the wing"""
    return -0.26 * s ** 1.4 * math.exp(-((z + 1.86) / 0.46) ** 2) - 0.22 * s * math.exp(-((z + 0.2) / 0.36) ** 2)


def half_ring(z, aft, inset=0.0):
    """the right half of the section at station z, keel to top; aft: behind the step"""
    P = []
    keel, chine = (KEEL_A, CHINE_A) if aft else (KEEL_F, CHINE_F)
    K, Cc, W = float(keel(z)), float(chine(z)), float(CHW(z))
    for t in np.linspace(0, 1, NB):
        P.append((W * t, K + (Cc - K) * t ** 1.12 - 0.018 * math.sin(math.pi * t) * min(1, W / 0.4), z))
    r = 0.03 * min(1.0, W / 0.35)
    P += [(W + r, Cc - 0.004, z), (W + r, Cc + 0.012, z), (W + 0.003, Cc + 0.03, z)]
    S, WS = float(SHEER(z)), float(SHW(z))
    for t in np.linspace(0, 1, NS + 1)[1:]:
        P.append((W + 0.003 + (WS - W) * t + 0.022 * math.sin(math.pi * t) * min(1, W / 0.4), Cc + 0.03 + (S - Cc - 0.03) * t, z))
    n = float(FULL(z))
    for a in np.linspace(0, math.pi / 2, NU)[1:]:
        s, c = math.sin(a), max(0.0, math.cos(a))
        zz = z + warp(z, s)
        S2, W2, T2 = float(SHEER(zz)), float(SHW(zz)), float(TOP(zz))
        S2 = S + (S2 - S) * s; W2 = WS + (W2 - WS) * s
        P.append((W2 * c ** (2 / n), S2 + (T2 - S2) * s ** (2 / n), zz))
    P = np.array(P)
    if inset:
        P[:, 0] = np.maximum(0, P[:, 0] - inset)
    return P


CAN0, CAN1 = -2.0, -0.32           # the canopy between these stations
STATIONS_F = np.unique(np.concatenate([np.array([-3.18, -3.14, -3.08, -3.0, -2.9, -2.78, -2.64, -2.48, -2.32, -2.16]), np.linspace(CAN0, CAN1, 19), np.array([-0.2, -0.05, 0.06, STEP])]))
STATIONS_A = np.array([STEP, 0.26, 0.4, 0.56, 0.74, 0.94, 1.16, 1.4, 1.65, 1.9, 2.15, 2.4, 2.6, 2.72, 2.85, 3.0, 3.2, 3.45, 3.7, 3.9, 3.95])


def full(P):
    """the whole ring from its right half: left side mirrored, once round from the top's middle over the right to the keel"""
    L = P[1:-1].copy(); L[:, 0] *= -1
    return np.concatenate([P[::-1], L], 0)     # top, right side down, keel, left side up


def build_hull(ctx):
    M, body = ctx.M, ctx.nodes['Body']
    rf = np.array([full(half_ring(z, False)) for z in STATIONS_F])
    ra = np.array([full(half_ring(z, True)) for z in STATIONS_A])
    n = rf.shape[1]
    half = NROW                                # points in a half ring
    row = np.concatenate([np.arange(half)[::-1], np.arange(1, half - 1)])  # the half-ring row of each ring point
    rows_f = np.minimum(row, np.roll(row, -1))   # the lower row of each quad
    glass_V, glass_F = None, []
    V = np.concatenate([rf.reshape(-1, 3), ra.reshape(-1, 3)], 0)
    F, zone = [], []
    nf = len(STATIONS_F)
    for i in range(nf - 1):
        cz = (STATIONS_F[i] + STATIONS_F[i + 1]) / 2
        for j in range(n):
            j2 = (j + 1) % n
            f = (i * n + j, i * n + j2, (i + 1) * n + j2, (i + 1) * n + j)
            if rows_f[j] >= ROW_SHEER and CAN0 < cz < CAN1:
                glass_F.append(f)
            else:
                F.append(f); zone.append(Z['paint'])
    o0 = nf * n
    for i in range(len(STATIONS_A) - 1):
        for j in range(n):
            j2 = (j + 1) % n
            F.append((o0 + i * n + j, o0 + i * n + j2, o0 + (i + 1) * n + j2, o0 + (i + 1) * n + j)); zone.append(Z['paint'])
    # the step's face, between the two bottoms; above the chine the rings are the same points
    a, b = (nf - 1) * n, o0
    for j in range(n):
        j2 = (j + 1) % n
        F.append((a + j, a + j2, b + j2, b + j)); zone.append(Z['paint'])
    # the bow and the tail closed
    for base, flip in ((0, True), (o0 + (len(STATIONS_A) - 1) * n, False)):
        cen = len(V); V = np.concatenate([V, [V[base:base + n].mean(0) + [0, 0, -0.03 if flip else 0.05]]], 0)
        for j in range(n):
            j2 = (j + 1) % n
            F.append((base + j2, base + j, cen) if flip else (base + j, base + j2, cen)); zone.append(Z['paint'])
    h = make_mesh(ctx.n('body.hull'), V, F, ctx.c, uv=V[:, :2], zone=zone, mats=[M['Paint']], parent=body, weld=2e-4)
    clean(h); h.data.set_sharp_from_angle(angle=math.radians(33))
    ctx.hull = h
    g = make_mesh(ctx.n('Glass'), V, glass_F, ctx.c, uv=V[:, :2], zone=Z['glass'], mats=[M['Glass']], parent=ctx.root)
    loose(g); recalc(g, True)
    ctx.nodes['Glass'] = g
    # the canopy's frame: the sill on each side, the windscreen's foot, an arch in front of the seats and the back edge
    def on(i, j0, j1, out=0.004):
        P = half_ring(STATIONS_F[i], False)[j0:j1 + 1]
        q = P.copy(); q[:, 1] += out; q[:, 0] += np.where(q[:, 0] > 0.02, out, 0)
        return q
    i0 = int(np.argmin(np.abs(STATIONS_F - CAN0))); i1 = int(np.argmin(np.abs(STATIONS_F - CAN1)))
    im = int(np.argmin(np.abs(STATIONS_F + 1.38)))
    for nm, i, w in (('front', i0, 0.020), ('arch', im, 0.017), ('back', i1, 0.026)):
        q = on(i, ROW_SHEER, NROW - 1); L = q[::-1][1:].copy(); L[:, 0] *= -1
        sweep(ctx.n('body.frame_' + nm), np.concatenate([q, L]), ctx.c, rad_fn=lambda t, w=w: (w * (0.7 if nm == 'front' else 0.45), w * (0.7 if nm == 'front' else 1)), section=flat(), up=(0, 0, 1), zone=Z['paint_white'], mats=[M['Paint']], parent=body)
    for sd in (1, -1):
        q = np.array([half_ring(z, False)[ROW_SHEER] for z in STATIONS_F[i0:i1 + 1]]); q[:, 0] = sd * (q[:, 0] + 0.004)
        sweep(ctx.n(f'body.sill{sd}'), q, ctx.c, rad_fn=lambda t: (0.012, 0.02), section=flat(), up=(1, 0, 0), zone=Z['paint_white'], mats=[M['Paint']], parent=body)
        q = half_ring(CAN0, False)[ROW_SHEER]
        box(ctx.n(f'body.corner{sd}'), ctx.c, (0.034, 0.036, 0.075), at=(sd * (q[0] + 0.002), q[1] + 0.002, q[2] + 0.012), bevel=0.013, seg=3, zone=Z['paint_white'], mats=[M['Paint']], parent=body)
        # lift strakes along the forebody's bottom, and a rubber keel strip
        for frac, z0 in ((0.52, -2.5),):
            q = []
            for z in np.linspace(z0, STEP - 0.03, 16):
                P = half_ring(z, False); w = float(CHW(z)) * frac; q.append((sd * w, np.interp(w, P[:NB, 0], P[:NB, 1]) - 0.004, z))
            sweep(ctx.n(f'body.strake{sd}'), np.array(q), ctx.c, rad_fn=lambda t: (0.014 * min(1, t * 8 + 0.15), 0.014 * min(1, t * 8 + 0.15)), section=np.array([(1, 0.6), (-1, 0.6), (0.8, -0.7)]), up=(0, 1, 0), zone=Z['paint'], mats=[M['Paint']], parent=body)
    zz = np.linspace(-2.75, STEP - 0.01, 26)
    sweep(ctx.n('body.keelstrip'), np.array([(0, float(KEEL_F(z)) - 0.004, z) for z in zz]), ctx.c, rad_fn=lambda t: (0.02, 0.009), section=flat(), up=(1, 0, 0), zone=Z['alu'], mats=[M['Trim']], parent=body)
    # deck fittings: a mooring cleat on the bow and on each side of the stern, an anchor locker, the fuel filler
    for p, a in (((0, float(TOP(-3.0)) - 0.004, -3.0), 0), ((0.12, float(TOP(1.75)) - 0.004, 1.75), 0), ((-0.12, float(TOP(1.75)) - 0.004, 1.75), 0)):
        p = np.array(p, float)
        cylinder(ctx.n('body.cleat_p'), ctx.c, p + [0, -0.02, -0.02], p + [0, 0.028, -0.02], 0.006, seg=8, zone=Z['chrome'], mats=[M['Trim']], parent=body)
        cylinder(ctx.n('body.cleat_q'), ctx.c, p + [0, -0.02, 0.02], p + [0, 0.028, 0.02], 0.006, seg=8, zone=Z['chrome'], mats=[M['Trim']], parent=body)
        cylinder(ctx.n('body.cleat_b'), ctx.c, p + [0, 0.03, -0.06], p + [0, 0.03, 0.06], 0.008, seg=8, bevel=0.003, zone=Z['chrome'], mats=[M['Trim']], parent=body)
    # a bow eye and a black rub rail at the stem
    cylinder(ctx.n('body.boweye'), ctx.c, (0, -0.30, -3.19), (0, -0.30, -3.23), 0.014, seg=10, bevel=0.004, zone=Z['chrome'], mats=[M['Trim']], parent=body)
    # non-slip steps on the sponson roots are in build_sponsons; a pitot under the left wing in build_wing
    ctx.canopy = (i0, i1)


def flat(n=3):
    """a rounded flat section for frames and strips"""
    return G.rrect_section(n)


def clean(o):
    bm = bmesh.new(); bm.from_mesh(o.data)
    bmesh.ops.dissolve_degenerate(bm, dist=1e-5, edges=bm.edges)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(o.data); bm.free()
    outward(o)


def recalc(o, out=True):
    bm = bmesh.new(); bm.from_mesh(o.data)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(o.data); bm.free()
    outward(o, out)


def outward(o, out=True):
    """the whole mesh turned to face away from its middle (or towards it)"""
    me = o.data
    c = np.mean([v.co[:] for v in me.vertices], 0)
    s = sum(p.area * float(np.dot(np.array(p.normal[:]), np.array(p.center[:]) - c)) for p in me.polygons)
    if (s < 0) == out:
        bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.reverse_faces(bm, faces=bm.faces); bm.to_mesh(me); bm.free()


def loose(o):
    bm = bmesh.new(); bm.from_mesh(o.data)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
    bm.to_mesh(o.data); bm.free()


# ---------------------------------------------------------------- the sponsons
def sponson_section(x):
    """the section at x (from the hull's side out): a flat-bottomed wing, [(z, y)] once round"""
    t = np.clip((x - 0.5) / (1.6 - 0.5), 0, 1)
    le, te = -0.92 + 0.42 * t ** 1.3, 1.04 - 0.10 * t
    bot, th = -0.745 + 0.03 * t, 0.29 - 0.055 * t
    e = max(0.0, (t - 0.86) / 0.14)          # the tip rounds off
    k = math.sqrt(max(0.0, 1 - e * e))
    c = te - le; u = C.cosine_spacing(12)
    up = th * (np.sin(np.pi * np.clip(u, 0, 1) ** 0.62) ** 0.75) * (0.35 + 0.65 * k)
    lo = 0.10 * (1 - np.clip(u / 0.30, 0, 1)) ** 2 + 0.055 * np.clip((u - 0.78) / 0.22, 0, 1) ** 1.5      # bow up at the front, a little at the back
    mid = bot + th * 0.45
    z0 = le + 0.5 * c; zz = z0 + (le + u * c - z0) * (0.55 + 0.45 * k)
    yl = mid + (bot + lo - mid) * (0.25 + 0.75 * k); yu = np.maximum(mid + (bot + lo + np.maximum(up, 0.012) - mid) * (0.25 + 0.75 * k), yl + 0.004)
    return np.concatenate([np.stack([zz[::-1], yu[::-1]], 1), np.stack([zz[1:-1], yl[1:-1]], 1)], 0)


def build_sponsons(ctx):
    M, body = ctx.M, ctx.nodes['Body']
    xs = np.concatenate([np.linspace(0.5, 1.44, 10), [1.49, 1.53, 1.56, 1.58, 1.595, 1.6]])
    for sd in (1, -1):
        P = np.array([[(sd * x, y, z) for z, y in sponson_section(x)] for x in xs])
        s = grid_mesh(ctx.n(f'body.sponson{sd}'), P, ctx.c, cv=True, zone=Z['paint'], mats=[M['Paint']], parent=body)
        C.add_caps(s, False, True); recalc(s); s.data.set_sharp_from_angle(angle=math.radians(38))
        # the walkway where people climb aboard
        ys = lambda x, z: np.interp(z, sponson_section(x)[:13][::-1, 0], sponson_section(x)[:13][::-1, 1])
        zz = np.linspace(-0.42, 0.42, 9); xx = np.linspace(0.70, 1.22, 7)
        W = np.array([[(sd * x, ys(x, z) + 0.004, z) for z in zz] for x in xx])
        w = grid_mesh(ctx.n(f'body.walk{sd}'), W, ctx.c, zone=Z['black_plastic'], mats=[M['Trim']], parent=body); recalc(w); up_facing(w)
        # the wheel well's opening underneath, seen while the wheel is out of it (the game shrinks it away when folded)
        yb = lambda x, z: np.interp(z, sponson_section(x)[13:, 0], sponson_section(x)[13:, 1])
        pts = []
        for a in np.linspace(0, 2 * np.pi, 28, endpoint=False):
            pts.append((1.305 + 0.205 * math.cos(a), MAIN[1] + 0.205 * math.sin(a)))
        cx = 1.0
        V = [(sd * cx, yb(cx, MAIN[1]) - 0.004, MAIN[1])] + [(sd * x, yb(x, z) - 0.004, z) for x, z in slot(pts, 0.72, 0.06)]
        n = len(V) - 1
        F = [(0, 1 + k, 1 + (k + 1) % n) for k in range(n)]
        tag = 'R' if sd > 0 else 'L'
        wl = make_mesh(ctx.n('Well' + tag), np.array(V), F, ctx.c, uv=np.array(V)[:, [0, 2]], zone=Z['cavity'], mats=[M['Trim']], origin=(sd * cx, V[0][1], MAIN[1]), parent=ctx.root, smooth=False)
        up_facing(wl, -1); ctx.nodes['Well' + tag] = wl
    # the nose wheel's slot in the keel
    zz = np.linspace(-2.64, -1.62, 14); V = []
    for z in zz:
        w = 0.085 * min(1.0, 0.35 + 8 * min(z + 2.64, -1.62 - z)); P = half_ring(z, False)
        for x in (-w, -w * 0.4, 0, w * 0.4, w):
            V.append((x, np.interp(abs(x), P[:NB, 0], P[:NB, 1]) - 0.0155, z))
    F = C.grid_faces(len(zz), 5)
    wl = make_mesh(ctx.n('WellN'), np.array(V), F, ctx.c, uv=np.array(V)[:, [0, 2]], zone=Z['cavity'], mats=[M['Trim']], origin=(0, -0.85, -2.1), parent=ctx.root)
    up_facing(wl, -1); ctx.nodes['WellN'] = wl


def slot(ring, x0, w):
    """a wheel-shaped opening with a slot for the leg running in to x0"""
    R = [(x, z) for x, z in ring if not (x < 1.16 and abs(z - MAIN[1]) < w)]
    k = max(range(len(R)), key=lambda i: math.hypot(R[i][0] - R[i - 1][0], R[i][1] - R[i - 1][1]))
    a, b = R[k - 1], R[k]
    return R[:k] + [(x0, a[1]), (x0, b[1])] + R[k:]


def up_facing(o, sgn=1):
    s = sum(p.area * p.normal[2] for p in o.data.polygons)
    if s * sgn < 0:
        bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.reverse_faces(bm, faces=bm.faces); bm.to_mesh(o.data); bm.free()


# ---------------------------------------------------------------- the wing
THICK, CAMBER = 0.145, 0.022
chord = lambda x: np.where(np.abs(x) < 3.0, 1.30, 1.30 - (np.abs(x) - 3.0) * 0.155)
wle = lambda x: -0.40 + np.maximum(0, np.abs(x) - 3.0) * 0.045
# straight and a little dihedral, the last half metre turned up: a tip that brushes the water skims off it
wy = lambda x: 0.80 + np.abs(x) * 0.022 + 0.30 * np.clip((np.abs(x) - 4.75) / 0.45, 0, 1.6) ** 2
HINGE = 0.70                       # the flaps' and ailerons' hinge line, as a fraction of the chord


def rib(x, u0=0.0, u1=1.0, n=14, k=1.0, drop=0.0):
    """the aerofoil's ring at x between chord fractions u0 and u1: [(y, z)], from the back over the top to the back"""
    u = u0 + (u1 - u0) * C.cosine_spacing(n)
    yt, yc = C.naca(u, THICK, CAMBER)
    yt = np.maximum(yt, 0.0018)
    c = float(chord(x)) * k; le = float(wle(x)); y0 = float(wy(x)) + drop
    up = np.stack([y0 + (yc + yt) * c, le + u * c], 1)[::-1]; lo = np.stack([y0 + (yc - yt) * c, le + u * c], 1)[1:]
    return np.concatenate([up, lo], 0)


def span_surface(ctx, name, xs, u0, u1, mats, zone, parent, origin=(0, 0, 0), caps=True, n=14):
    P = np.array([[(x, y, z) for y, z in rib(x, u0, u1, n)] for x in xs])
    P = np.concatenate([P, P[:, :1]], 1)      # closed at the back by a last strip
    o = grid_mesh(ctx.n(name), P, ctx.c, zone=zone, mats=mats, parent=None, weld=1e-5)
    if caps:
        C.add_caps(o, True, True)
    recalc(o); o.data.set_sharp_from_angle(angle=math.radians(40))
    G._set_origin(o, origin)
    o.parent = parent
    place(o, origin, parent)
    return o


def hingept(x):
    c = float(chord(x)); yt, yc = C.naca(np.array([HINGE]), THICK, CAMBER)
    return np.array([x, float(wy(x)) + float(yc[0]) * c, float(wle(x)) + HINGE * c])


def build_wing(ctx):
    M, body = ctx.M, ctx.nodes['Body']
    # the middle, fixed to the cabin's roof
    xs = np.concatenate([np.linspace(-FOLD_X, FOLD_X, 15)])
    span_surface(ctx, 'body.wingmid', xs, 0, 1, [M['Paint']], Z['paint'], body)
    flap = (1.02, 2.82); ail = (2.88, 4.62)
    ctx.wing = dict(flap=flap, ail=ail)
    for tag, sd in (('R', 1), ('L', -1)):
        # the fold: at the back corner of the outer wing's root; a third of a turn about (1, 1, 1) lays it back along the tail
        piv = np.array([sd * FOLD_X, 0.80, 0.80])
        w = empty(ctx.n('Wing' + tag), ctx.c, at=piv, parent=ctx.root, size=0.3)
        k = 2 * math.pi / 3 / math.sqrt(3)
        w['fold'] = [-k, -sd * k, -sd * k]
        ctx.nodes['Wing' + tag] = w
        # the main panel ahead of the hinge line, whole where nothing moves: the stub at the fold, and outside the ailerons
        parts = []
        X = np.concatenate([[FOLD_X + 0.004], np.linspace(flap[0], 4.62, 21)])
        parts.append(span_surface(ctx, f'wp_a{tag}', sd * X, 0, HINGE - 0.012, [M['Paint']], Z['paint'], None))
        X = np.concatenate([[4.63], np.linspace(4.7, 4.98, 6), [5.06, 5.12, 5.16, 5.19, 5.2]])
        def tiprib(x):
            e = max(0.0, (x - 4.98) / 0.22); return math.sqrt(max(0.02, 1 - e * e))
        P = []
        for x in X:
            r = rib(x); m = np.array([float(wy(x)), float(wle(x)) + 0.52 * float(chord(x))]); q = tiprib(x)
            P.append([(sd * x, m[0] + (y - m[0]) * q, m[1] + (z - m[1]) * (0.35 + 0.65 * q)) for y, z in r])
        P = np.array(P); P = np.concatenate([P, P[:, :1]], 1)
        t = grid_mesh(ctx.n(f'wp_t{tag}'), P, ctx.c, zone=Z['paint'], mats=[M['Paint']], weld=1e-5); C.add_caps(t, True, True); recalc(t); t.data.set_sharp_from_angle(angle=math.radians(40))
        parts.append(t)
        # the cove behind the panel is its own cap; hinge brackets under the flap and the aileron
        for x in (1.25, 2.55, 3.15, 4.35):
            h = hingept(x); parts.append(box(ctx.n(f'wp_h{tag}{x}'), ctx.c, (0.016, 0.05, 0.20), at=(sd * x, h[1] - 0.055, h[2] - 0.02), bevel=0.006, seg=1, zone=Z['paint_white'], mats=[M['Paint']]))
        # a black seal at the fold, and its latch
        P = np.array([[(sd * x, y, z) for y, z in rib(x, 0, 0.99, 14)] for x in (FOLD_X + 0.001, FOLD_X + 0.006)])
        s = grid_mesh(ctx.n(f'wp_s{tag}'), P, ctx.c, zone=Z['rubber'], mats=[M['Trim']]); recalc(s); parts.append(s)
        parts.append(box(ctx.n(f'wp_l{tag}'), ctx.c, (0.05, 0.012, 0.07), at=(sd * (FOLD_X + 0.05), float(wy(1.0)) + 0.118, -0.02), bevel=0.004, seg=1, zone=Z['steel'], mats=[M['Trim']]))
        # stall strips at the root, drooped cuffs' joint line is painted; the pitot under the left wing
        if sd < 0:
            parts.append(sweep(ctx.n('wp_pitot'), [(-3.4, 0.80, -0.1), (-3.4, 0.70, -0.16), (-3.4, 0.70, -0.62)], ctx.c, radius=0.009, seg=8, zone=Z['steel'], mats=[M['Trim']]))
        p = C.join(parts, ctx.n('WingPanel' + tag)); G._set_origin(p, piv); p.parent = w; place(p, piv, w)
        ctx.nodes['WingPanel' + tag] = p
        # flap, aileron and air brake
        for nm, (x0, x1), h in (('Flap', flap, None), ('Aileron', ail, None)):
            xx = np.linspace(x0, x1, 9); mid = hingept((x0 + x1) / 2) * [sd, 1, 1]
            ctx.nodes[nm + tag] = span_surface(ctx, nm + tag, sd * xx, HINGE, 1.0, [M['Paint']], Z['paint'], w, origin=mid, n=8)
        x0, x1 = 1.45, 2.55; u = np.linspace(0.44, 0.62, 5); yt, yc = C.naca(u, THICK, CAMBER)
        P = np.array([[(sd * x, float(wy(x)) + (yc[i] + yt[i]) * 1.3 + 0.004, float(wle(x)) + u[i] * 1.3) for i in range(5)] for x in np.linspace(x0, x1, 5)])
        sp = grid_mesh(ctx.n('Spoiler' + tag), P, ctx.c, zone=Z['paint'], mats=[M['Paint']]); solid(sp, 0.007)
        o = np.array([sd * (x0 + x1) / 2, P[0, 0, 1], P[0, 0, 2]]); G._set_origin(sp, o); sp.parent = w; place(sp, o, w); ctx.nodes['Spoiler' + tag] = sp
    ctx.wingmid = True


def solid(o, t):
    bm = bmesh.new(); bm.from_mesh(o.data)
    bmesh.ops.solidify(bm, geom=bm.faces[:], thickness=t); bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(o.data); bm.free(); o.data.set_sharp_from_angle(angle=math.radians(35))


# ---------------------------------------------------------------- the engine's pod and the propeller
def build_nacelle(ctx):
    M, body = ctx.M, ctx.nodes['Body']
    S = [(-0.62, 0.02, 0.02, 1.02), (-0.60, 0.085, 0.09, 1.02), (-0.52, 0.155, 0.17, 1.025), (-0.35, 0.225, 0.235, 1.035), (0.0, 0.275, 0.285, 1.04), (0.45, 0.285, 0.29, 1.035), (0.85, 0.255, 0.26, 1.03), (1.15, 0.205, 0.21, 1.02), (1.34, 0.165, 0.165, 1.02)]
    f = [cr([(s[0], s[k]) for s in S]) for k in (1, 2, 3)]
    zz = np.concatenate([[-0.62, -0.61, -0.58], np.linspace(-0.52, 1.34, 22)]); th = np.linspace(0, 2 * np.pi, 33)[:-1]; e = 2 / 2.3
    ctx.nac = f
    P = np.array([[(float(f[0](z)) * np.sign(math.cos(a)) * abs(math.cos(a)) ** e, float(f[2](z)) + float(f[1](z)) * np.sign(math.sin(a)) * abs(math.sin(a)) ** e, z) for a in th] for z in zz])
    n = grid_mesh(ctx.n('body.nacelle'), P, ctx.c, cv=True, zone=Z['paint'], mats=[M['Paint']], parent=body); C.add_caps(n, True, True); recalc(n); n.data.set_sharp_from_angle(angle=math.radians(40))
    # the pylon: a short fat fin from the wing's roof up into the pod
    xs = [0.70, 0.85, 1.02]; P = []
    for y in xs:
        u = C.cosine_spacing(12); yt, _ = C.naca(u, 0.19); c = 1.55; le = -0.42
        P.append([(t * c, y, le + q * c) for q, t in zip(u[::-1], yt[::-1])] + [(-t * c, y, le + q * c) for q, t in zip(u[1:], yt[1:])])
    p = grid_mesh(ctx.n('body.nacpylon'), np.array(P), ctx.c, cv=True, zone=Z['paint'], mats=[M['Paint']], parent=body); recalc(p); p.data.set_sharp_from_angle(angle=math.radians(40))
    # air in: a lipped mouth either side of the pod's nose with a dark throat; out: a slot underneath at the back
    for sd in (1, -1):
        x, y, z = sd * 0.262, 1.06, -0.20
        prof = [(0.052, 0.10), (0.066, 0.06), (0.074, 0.0), (0.072, -0.022), (0.064, -0.028), (0.056, -0.016), (0.052, 0.06)]
        o = lathe(ctx.n(f'body.nacmouth{sd}'), prof, ctx.c, seg=22, axis_o=(0, 0, 0), axis_d=(0, 0, 1), zone=Z['paint'], mats=[M['Paint']], parent=body)
        o.data.transform(__import__('mathutils').Matrix.Diagonal((0.8, 1, 1.25, 1))); o.location = C.gv(x, y, z)
        sweep(ctx.n(f'body.nacduct{sd}'), [(x * 1.0, y, z + 0.03), (x * 0.99, y, z + 0.2), (x * 0.9, y - 0.01, z + 0.42)], ctx.c, rad_fn=lambda t: (0.062 * (1 - 0.7 * t), 0.088 * (1 - 0.6 * t)), seg=20, up=(0, 1, 0), zone=Z['paint'], mats=[M['Paint']], parent=body)
        c = lathe(ctx.n(f'body.nacthroat{sd}'), [(0.055, 0.0), (0.03, 0.0005), (0.0, 0.001)], ctx.c, seg=22, axis_o=(0, 0, 0), axis_d=(0, 0, 1), zone=Z['cavity'], mats=[M['Trim']], parent=body)
        c.data.transform(__import__('mathutils').Matrix.Diagonal((0.8, 1, 1.25, 1))); c.location = C.gv(x, y, z + 0.005); fore(c)
        # exhaust stubs
        sweep(ctx.n(f'body.exhaust{sd}'), [(sd * 0.16, 0.80, 0.72), (sd * 0.22, 0.745, 0.80), (sd * 0.235, 0.735, 0.95)], ctx.c, radius=0.026, seg=12, zone=Z['exhaust'], mats=[M['Trim']], parent=body)
    # a cooling slot and the hatch over the oil filler
    box(ctx.n('body.nacslot'), ctx.c, (0.22, 0.012, 0.05), at=(0, 0.79, 1.12), bevel=0.004, seg=1, zone=Z['cavity'], mats=[M['Trim']], parent=body)
    # the propeller behind it, and its spinner pointing aft
    p = empty(ctx.n('Prop'), ctx.c, at=HUB, parent=ctx.root, size=0.3, kind='ARROWS'); ctx.nodes['Prop'] = p
    for name, nb, ch, sw, pol in (('Blades', 3, 0.125, 0.0, False), ('Blades_1', 3, 0.155, 0.0, False), ('Blades_2', 4, 0.13, 0.0, False), ('Blades_3', 4, 0.135, 0.14, False), ('Blades_4', 5, 0.125, 0.14, False), ('Blades_5', 5, 0.125, 0.14, True)):
        o = G.blade_mesh(ctx, name, PROP_R, ch, sw, nb, origin=HUB, parent=p, zone=Z['alu'] if pol else Z['blade'], hub_r=0.07, pitch_p=1.3)
        ctx.nodes[name] = o
        if name != 'Blades':
            o['default_hidden'] = 1
    ctx.nodes['Spinner'] = spinner(ctx, 'Spinner', 0.34, 0.165, ctx.root)
    lathe(ctx.n('body.prophub'), [(0.0, 0.0), (0.13, 0.0), (0.13, 0.05), (0.0, 0.05)], ctx.c, seg=24, axis_o=(0, HUB[1], 1.335), axis_d=(0, 0, 1), zone=Z['steel'], mats=[M['Trim']], parent=body)


def fore(o):
    s = sum(p.area * p.normal[1] for p in o.data.polygons)      # Blender +Y is the nose
    if s < 0:
        bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.reverse_faces(bm, faces=bm.faces); bm.to_mesh(o.data); bm.free()


def spinner(ctx, name, length, R, parent, mat='Parts', zone=None):
    t = np.linspace(0, 1, 14); r = R * (1 - t ** 1.9) ** 0.7; r[-1] = 0
    prof = [(0.0, 0.0), (R * 0.97, 0.0)] + [(a, b * length + 0.004) for a, b in zip(r, t)]
    o = lathe(ctx.n(name), prof, ctx.c, seg=30, axis_o=(0, HUB[1], 1.392), axis_d=(0, 0, 1), zone=zone or Z['paint_white'], mats=[ctx.M[mat]])
    recalc(o); G._set_origin(o, HUB); place(o, HUB, parent); o.parent = parent; place(o, HUB, parent); o.data.set_sharp_from_angle(angle=math.radians(45))
    return o


# ---------------------------------------------------------------- the tail
FIN_H = 3.60                      # the rudder's hinge (z), upright as the game turns it
fle = lambda y: 2.62 + 0.62 * np.clip((y - 0.15) / 1.6, 0, 1) - 0.42 * np.clip(1 - (y - 0.15) / 0.45, 0, 1) ** 2
fte = lambda y: 4.02 + 0.10 * np.clip((y - 0.15) / 1.6, 0, 1)
STAB_Y = 1.02


def fin_ring(y, z0, z1, n=10, k=1.0):
    le, te = float(fle(y)), float(fte(y)); c = te - le
    u = np.clip((z0 - le) / c, 0, 1) + (min(1, (z1 - le) / c) - np.clip((z0 - le) / c, 0, 1)) * C.cosine_spacing(n)
    yt, _ = C.naca(u, 0.095); yt = np.maximum(yt, 0.0025)
    x = yt * c * k; z = le + u * c
    return np.concatenate([np.stack([x[::-1], np.full(n + 1, y), z[::-1]], 1), np.stack([-x[1:], np.full(n, y), z[1:]], 1)], 0)


def build_tail(ctx):
    M, body = ctx.M, ctx.nodes['Body']
    ys = np.concatenate([np.linspace(0.12, 1.62, 15), [1.68, 1.72, 1.745]]); k = lambda y: math.sqrt(max(0.03, 1 - max(0, (y - 1.62) / 0.13) ** 2))
    P = np.array([fin_ring(y, float(fle(y)), FIN_H - 0.012, k=k(y)) for y in ys]); P = np.concatenate([P, P[:, :1]], 1)
    f = grid_mesh(ctx.n('body.fin'), P, ctx.c, zone=Z['paint'], mats=[M['Paint']], parent=body, weld=1e-5); C.add_caps(f, True, True); recalc(f); f.data.set_sharp_from_angle(angle=math.radians(40))
    ys = np.concatenate([[0.30], np.linspace(0.36, 1.62, 13), [1.68, 1.72, 1.745]])
    P = np.array([fin_ring(y, FIN_H, 9, n=7, k=k(y)) for y in ys]); P = np.concatenate([P, P[:, :1]], 1)
    r = grid_mesh(ctx.n('Rudder'), P, ctx.c, zone=Z['paint'], mats=[M['Paint']], weld=1e-5); C.add_caps(r, True, True); recalc(r); r.data.set_sharp_from_angle(angle=math.radians(40))
    o = np.array([0, 0.9, FIN_H]); G._set_origin(r, o); r.parent = ctx.root; place(r, o, ctx.root); ctx.nodes['Rudder'] = r
    # the tailplane, half way up the fin: clear of the spray, of the propeller's wash at rest and of the folded wings
    sc = lambda x: 0.92 - 0.10 * abs(x); sle = lambda x: 3.02 + 0.11 * abs(x)
    def ring(x, a, b, n=9, k=1.0):
        c = sc(x); le = sle(x); hz = FIN_H + 0.02
        u0, u1 = (0.0, (hz - 0.012 - le) / c) if a == 0 else ((hz - le) / c, 1.0)
        u = u0 + (u1 - u0) * C.cosine_spacing(n); yt, _ = C.naca(u, 0.10); yt = np.maximum(yt, 0.0025) * k
        return np.concatenate([np.stack([np.full(n + 1, x), STAB_Y + yt[::-1] * c, le + u[::-1] * c], 1), np.stack([np.full(n, x), STAB_Y - yt[1:] * c, le + u[1:] * c], 1)], 0)
    kk = lambda x: math.sqrt(max(0.03, 1 - max(0, (abs(x) - 1.38) / 0.12) ** 2))
    xs = np.concatenate([-np.array([1.495, 1.47, 1.43, 1.38]), np.linspace(-1.2, 1.2, 13), [1.38, 1.43, 1.47, 1.495]])
    P = np.array([ring(x, 0, 1, k=kk(x)) for x in xs]); P = np.concatenate([P, P[:, :1]], 1)
    s = grid_mesh(ctx.n('body.stab'), P, ctx.c, zone=Z['paint'], mats=[M['Paint']], parent=body, weld=1e-5); C.add_caps(s, True, True); recalc(s); s.data.set_sharp_from_angle(angle=math.radians(40))
    parts = []
    for sd in (1, -1):
        xs = sd * np.array([0.20, 0.45, 0.8, 1.15, 1.38, 1.43, 1.47, 1.495])
        P = np.array([ring(x, 1, 1, n=7, k=kk(x)) for x in xs]); P = np.concatenate([P, P[:, :1]], 1)
        e = grid_mesh(ctx.n(f'elev{sd}'), P, ctx.c, zone=Z['paint'], mats=[M['Paint']], weld=1e-5); C.add_caps(e, True, True); recalc(e); e.data.set_sharp_from_angle(angle=math.radians(40)); parts.append(e)
    e = C.join(parts, ctx.n('Elevator')); o = np.array([0, STAB_Y, FIN_H + 0.02]); G._set_origin(e, o); e.parent = ctx.root; place(e, o, ctx.root); ctx.nodes['Elevator'] = e
    # the rudder in the water, on the sternpost; it folds up behind the hull
    piv = np.array([0, -0.33, 2.80])
    y = np.array([0.02, -0.06, -0.16, -0.27, -0.33, -0.35]); a = np.array([0.03, 0.02, 0.02, 0.03, 0.06, 0.10]); b = np.array([0.10, 0.18, 0.21, 0.21, 0.19, 0.15]); P = []
    for yy, z0, z1 in zip(y, a, b):
        u = np.array([0, 0.15, 0.5, 1.0]); t = np.array([0.003, 0.010, 0.011, 0.002]); z = z0 + (z1 - z0) * u
        P.append([(tt, piv[1] + yy, piv[2] + zz) for tt, zz in zip(t, z)] + [(-tt, piv[1] + yy, piv[2] + zz) for tt, zz in zip(t[::-1], z[::-1])])
    w = grid_mesh(ctx.n('wrblade'), np.array(P), ctx.c, cv=True, zone=Z['alu'], mats=[M['Parts']]); C.add_caps(w, True, True); recalc(w)
    h = box(ctx.n('wrhead'), ctx.c, (0.05, 0.10, 0.09), at=piv + [0, 0.02, 0.03], bevel=0.012, seg=2, zone=Z['dark'], mats=[M['Parts']])
    w = C.join([w, h], ctx.n('WaterRudder')); G._set_origin(w, piv); w.parent = ctx.root; place(w, piv, ctx.root); w['fold'] = [-1.75, 0.0, 0.0]; ctx.nodes['WaterRudder'] = w


# ---------------------------------------------------------------- the wheels
def leg_parts(ctx, tag, thick=1.0, zone=None):
    M = ctx.M; zw = zone or Z['paint_white']
    if tag != 'N':
        s = 1 if tag == 'R' else -1
        piv = np.array([s * 0.68, -0.56, MAIN[1]]); axle = np.array([s * MAIN[0], GROUND + RT, MAIN[1]])
        inner = np.array([s * (MAIN[0] - WT / 2 - 0.045), axle[1] + 0.01, MAIN[1]])
        P = [piv + (inner - piv) * t for t in np.linspace(0, 1, 8)]
        p = [sweep(ctx.n('l1' + tag), np.array(P), ctx.c, rad_fn=lambda t: (0.020 * thick, (0.052 - 0.018 * t) * thick), section=flat(4), up=(0, 0, 1), zone=zw, mats=[M['Parts']]),
             cylinder(ctx.n('l2' + tag), ctx.c, piv + [0, 0, -0.075], piv + [0, 0, 0.075], 0.026 * thick, seg=12, bevel=0.005, zone=Z['steel'], mats=[M['Parts']]),
             cylinder(ctx.n('l3' + tag), ctx.c, inner + [-s * 0.02, 0, 0], axle + [s * 0.02, 0, 0], 0.017, seg=10, zone=Z['steel'], mats=[M['Parts']]),
             box(ctx.n('l4' + tag), ctx.c, (0.035, 0.06, 0.045), at=(s * (MAIN[0] - WT / 2 - 0.012), axle[1] - 0.005, MAIN[1] + 0.07), bevel=0.007, seg=1, zone=Z['dark'], mats=[M['Parts']]),
             cylinder(ctx.n('l5' + tag), ctx.c, piv + [s * 0.02, -0.03, -0.05], P[5] + [0, 0, -0.03], 0.012, seg=10, zone=Z['chrome'], mats=[M['Parts']])]
    else:
        piv = np.array([0, -0.45, -1.72]); axle = np.array([0, GROUND + RN, NOSEZ]); d = (axle - piv) / np.linalg.norm(axle - piv)
        crown = axle - d * (RN + 0.045); fw = WN / 2 + 0.022
        p = [cylinder(ctx.n('l1N'), ctx.c, piv - d * 0.02, piv + d * 0.27, 0.034 * thick, seg=14, bevel=0.004, zone=zw, mats=[M['Parts']]),
             cylinder(ctx.n('l2N'), ctx.c, piv + d * 0.25, crown, 0.023 * thick, seg=12, zone=Z['chrome'], mats=[M['Parts']]),
             cylinder(ctx.n('l3N'), ctx.c, piv + [-0.07, 0, 0], piv + [0.07, 0, 0], 0.02, seg=12, zone=Z['steel'], mats=[M['Parts']]),
             box(ctx.n('l4N'), ctx.c, (2 * fw + 0.026, 0.042, 0.07 * thick), at=crown, bevel=0.012, seg=2, zone=zw, mats=[M['Parts']]),
             cylinder(ctx.n('l5N'), ctx.c, axle + [-fw - 0.012, 0, 0], axle + [fw + 0.012, 0, 0], 0.012, seg=10, zone=Z['steel'], mats=[M['Parts']])]
        for sd in (1, -1):
            p.append(sweep(ctx.n(f'l6N{sd}'), [crown + [sd * fw, 0, 0], (crown + axle) / 2 + [sd * fw, 0, 0], axle + [sd * fw, 0, 0]], ctx.c, rad_fn=lambda t: (0.010 * thick, 0.024 * thick), section=flat(), up=(0, 0, 1), zone=zw, mats=[M['Parts']]))
    return p, piv, axle


def build_leg(ctx, name, tag, parent, thick=1.0, zone=None, mat=None):
    p, piv, axle = leg_parts(ctx, tag, thick, zone)
    o = C.join(p, ctx.n(name)); G._set_origin(o, piv); o.parent = parent; place(o, piv, parent); o.data.set_sharp_from_angle(angle=math.radians(40))
    if mat:
        o.data.materials.clear(); o.data.materials.append(bpy.data.materials[ctx.M[mat]])
    return o, piv, axle


def build_gear(ctx):
    for tag in ('R', 'L', 'N'):
        _, piv, axle = None, *leg_axis(tag)
        g = empty(ctx.n('Gear' + tag), ctx.c, at=piv, parent=ctx.root, size=0.2); ctx.nodes['Gear' + tag] = g
        lg, piv, axle = build_leg(ctx, 'Leg' + tag, tag, g); ctx.nodes['Leg' + tag] = lg
        R, W = (RN, WN) if tag == 'N' else (RT, WT)
        w = G.wheel(ctx, 'Wheel' + tag, axle, R, W, g); ctx.nodes['Wheel' + tag] = w
        s = {'R': 1, 'L': -1, 'N': 0}[tag]
        # folded (turns about x, y, z in radians): the mains swing out and lie flat in the sponsons, the nose wheel goes up into the bow
        g['fold'] = [1.31, 0.0, 0.0] if tag == 'N' else [0.0, 0.0, s * 1.03]
        w['fold'] = [0.0, 0.0, 0.0] if tag == 'N' else [0.0, 0.0, s * 0.54]
        ctx.gear[tag] = dict(pivot=piv, axle=axle, R=R, W=W, x=axle[0], z=axle[2])


def leg_axis(tag):
    if tag == 'N':
        return np.array([0, -0.45, -1.72]), np.array([0, GROUND + RN, NOSEZ])
    s = 1 if tag == 'R' else -1
    return np.array([s * 0.68, -0.56, MAIN[1]]), np.array([s * MAIN[0], GROUND + RT, MAIN[1]])


# ---------------------------------------------------------------- lights
def build_lights(ctx):
    M, nodes = ctx.M, ctx.nodes
    def lamp(name, at, parent, r, zone, fwd=(0, 0, -1), mat='Trim'):
        o = lathe(ctx.n(name + '_lens'), [(r * 1.05, -0.006), (r, 0.0), (r * 0.86, r * 0.45), (r * 0.5, r * 0.78), (0, r * 0.88)], ctx.c, seg=14, axis_o=at, axis_d=fwd, zone=zone, mats=[M[mat]])
        recalc(o); return o
    for tag, sd in (('L', -1), ('R', 1)):
        w = nodes['Wing' + tag]
        x = 5.06; at = np.array([sd * x, float(wy(x)) + 0.005, float(wle(x)) + 0.20]); st = np.array([sd * 5.04, float(wy(5.04)) + 0.075, float(wle(5.0)) + 0.48])
        a = lamp('nav' + tag, at + [0, 0, 0.03], None, 0.028, Z['lens_red'] if sd < 0 else Z['lens_green'], fwd=(sd * 0.6, 0, -1)); b = lamp('str' + tag, st, None, 0.022, Z['lens_clear'], fwd=(0, 1, 0))
        p = nodes['WingPanel' + tag]; nm = p.name; j = C.join([p, a, b], nm); nodes['WingPanel' + tag] = j
        nodes['Nav' + tag] = empty(ctx.n('Nav' + tag), ctx.c, at=at, parent=w, size=0.05); nodes['Strobe' + tag] = empty(ctx.n('Strobe' + tag), ctx.c, at=st + [0, 0.03, 0], parent=w, size=0.05)
    body = nodes['Body']
    for nm, at, r, z, f in (('Beacon', (0, 1.75, 3.42), 0.026, 'lens_red', (0, 1, 0)), ('TailLight', (0, 0.16, 4.0), 0.022, 'lens_clear', (0, 0, 1)), ('LandingLight', (-0.13, -0.05, -2.93), 0.05, 'landing_lens', (0, 0.12, -1)), ('TaxiLight', (0.13, -0.05, -2.93), 0.05, 'landing_lens', (0, 0.12, -1))):
        o = lamp('l_' + nm, at, body, r, Z[z], f); o.name = ctx.n('body.l_' + nm); o.parent = body
        if 'L' in nm and 'Tail' not in nm:
            b = lathe(ctx.n('body.b_' + nm), [(r * 1.0, 0.10), (r * 1.25, 0.05), (r * 1.25, -0.004), (r * 1.05, -0.010), (r * 1.02, 0.0)], ctx.c, seg=18, axis_o=at, axis_d=(0, 0, 1), zone=Z['chrome'], mats=[M['Trim']], parent=body)
        nodes[nm] = empty(ctx.n(nm), ctx.c, at=at, parent=ctx.root, size=0.05)


# ---------------------------------------------------------------- the cabin
PANEL_W, PANEL_H = 0.90, 0.90 * 300 / 1024
PANEL_C = np.array([0, 0.045, -1.62]); TILT = -0.30
FLOOR = -0.52


def rx(a):
    c, s = math.cos(a), math.sin(a)
    return np.array([[1, 0, 0], [0, c, -s], [0, s, c]])


def build_cockpit(ctx):
    M = ctx.M; I = [M['Interior']]
    ck = empty(ctx.n('Cockpit'), ctx.c, at=(0, 0, 0), parent=ctx.root, size=0.3); ctx.nodes['Cockpit'] = ck
    n = lambda s: ctx.n('cockpit.' + s)
    def ib(name, size, at, zone, bevel=0.01, seg=2, rot=None):
        return box(n(name), ctx.c, size, at=at, bevel=bevel, seg=seg, zone=zone, mats=I, parent=ck, rot=rot)
    # the lining: the hull's sides inset, from the floor to the sill
    ZZ = np.array([z for z in STATIONS_F if -2.05 <= z <= -0.3] + [-0.22])
    for sd in (1, -1):
        P = []
        for z in ZZ:
            h = half_ring(z, False)
            r = []
            for t in np.linspace(0, 1, 9):
                y = FLOOR + (float(SHEER(z)) + 0.012 - FLOOR) * t
                x = np.interp(y, h[ROW_CHINE:ROW_SHEER + 1, 1], h[ROW_CHINE:ROW_SHEER + 1, 0]) - 0.030 - 0.012 * math.sin(math.pi * t)
                r.append((sd * x, y, z))
            P.append(r)
        o = grid_mesh(n(f'side{sd}'), np.array(P), ctx.c, zone=Z['int_plastic'], mats=I, parent=ck); face_to(o, (0, 0.1, -1.1))
        # the sill's padded top, an armrest and a map pocket
        q = np.array([(sd * (float(SHW(z)) - 0.024), float(SHEER(z)) + 0.006, z) for z in ZZ])
        sweep(n(f'sill{sd}'), q, ctx.c, rad_fn=lambda t: (0.030, 0.014), section=flat(), up=(0, 1, 0), zone=Z['int_glare'], mats=I, parent=ck)
        ib(f'arm{sd}', (0.045, 0.045, 0.46), (sd * 0.606, -0.13, -0.90), Z['int_leather'], 0.018, 3)
        ib(f'pocket{sd}', (0.02, 0.15, 0.34), (sd * 0.548, -0.32, -1.42), Z['int_fabric'], 0.006, 1)
        lathe(n(f'spk{sd}'), [(0, 0.0), (0.045, 0.0), (0.048, 0.006), (0.0, 0.008)], ctx.c, seg=18, axis_o=(sd * 0.558, -0.17, -1.55), axis_d=(-sd, 0, 0), zone=Z['int_metal'], mats=I, parent=ck)
    # the floor, the bulkhead ahead of the feet and the one behind the seats
    V = []; zf = ZZ
    for z in zf:
        h = half_ring(z, False); w = np.interp(FLOOR, h[ROW_CHINE:ROW_SHEER + 1, 1], h[ROW_CHINE:ROW_SHEER + 1, 0]) - 0.03
        V += [(-w, FLOOR, z), (0, FLOOR, z), (w, FLOOR, z)]
    o = make_mesh(n('floor'), np.array(V), C.grid_faces(len(zf), 3), ctx.c, uv=np.array(V)[:, [0, 2]], zone=Z['int_carpet'], mats=I, parent=ck); up_facing(o)
    for zz, nm, zn, top in ((-2.05, 'front', 'int_carpet', 0.10), (-0.24, 'back', 'int_fabric', 0.77)):
        h = half_ring(zz, False); R = []
        for t in np.linspace(0, 1, 9):
            y = FLOOR + (min(top, float(SHEER(zz))) - FLOOR) * t; R.append((np.interp(y, h[ROW_CHINE:ROW_SHEER + 1, 1], h[ROW_CHINE:ROW_SHEER + 1, 0]) - 0.028, y, zz))
        if nm == 'back':
            for a in np.linspace(0, math.pi / 2, 10)[1:]:
                c, s = max(0, math.cos(a)), math.sin(a); y0 = float(SHEER(zz)); R.append(((float(SHW(zz)) - 0.03) * c ** (2 / float(FULL(zz))), y0 + (top - y0) * s ** (2 / float(FULL(zz))), zz - 0.21 * s))
        R = np.array(R); L = R[::-1].copy(); L[:, 0] *= -1; ring = np.concatenate([R, L]); m = ring.mean(0)
        V = np.concatenate([ring, [m]]); k = len(ring)
        o = make_mesh(n('bulk_' + nm), V, [(i, (i + 1) % k, k) for i in range(k)], ctx.c, uv=V[:, :2], zone=Z[zn], mats=I, parent=ck, weld=1e-5); face_to(o, (0, 0.0, -1.1))
    # the panel: low, so the view over it is wide; its live face, a bezel, a soft hood, and the angle-of-attack gauge's own ring in the middle
    R = rx(TILT)
    ib('panel', (0.945, PANEL_H + 0.03, 0.05), PANEL_C + R @ [0, 0, -0.028], Z['int_panel'], 0.024, 3, R)
    ring = lathe(n('aoaring'), [(0.131, 0.0), (0.137, 0.010), (0.133, 0.014), (0.1265, 0.012), (0.1245, 0.0)], ctx.c, seg=40, axis_o=PANEL_C + R @ [0, 0, 0.001], axis_d=R @ [0, 0, 1], zone=Z['int_metal'], mats=I, parent=ck)
    for nm, sx, sy, dx, dy in (('t', PANEL_W + 0.03, 0.013, 0, PANEL_H / 2 + 0.006), ('b', PANEL_W + 0.03, 0.013, 0, -PANEL_H / 2 - 0.006), ('l', 0.013, PANEL_H, -PANEL_W / 2 - 0.006, 0), ('r', 0.013, PANEL_H, PANEL_W / 2 + 0.006, 0)):
        ib('bz_' + nm, (sx, sy, 0.010), PANEL_C + R @ [dx, dy, 0.003], Z['int_glare'], 0.003, 1, R)
    # the dashboard: one padded cowl from an arch over the panel forward to the windscreen's foot
    h0 = half_ring(CAN0, False)[ROW_SHEER:]; front = np.array([np.array([np.interp(t, np.linspace(0, 1, len(h0)), h0[:, k]) for k in range(3)]) for t in np.linspace(0, 1, 15)])
    front[:, 0] = np.maximum(0, front[:, 0] - 0.016); front[:, 1] -= 0.014; front[:, 2] += 0.012
    topy, botz = float((PANEL_C + R @ [0, PANEL_H / 2, 0])[1]) + 0.044, -1.588; y0 = float(SHEER(botz)) + 0.004
    back = []
    for t in np.linspace(0, 1, 15):
        c, q = max(0, math.cos(t * math.pi / 2)), math.sin(t * math.pi / 2)
        back.append((0.553 * c ** 0.28, y0 + (topy - y0) * q ** 0.4, botz + 0.004 * q))
    back = np.array(back); rows = []
    mid = (np.array(back) + 0) * 1.0
    for u, up in ((0.0, -0.030), (0.0, -0.012), (0.035, 0.0), (0.12, 0.004), (0.35, 0.0), (0.65, 0.0), (0.86, 0.0), (1.0, 0.0)):
        r = mid * (1 - u) + front * u; e = np.linspace(0, 1, 15) ** 0.5; r[:, 1] += up * e; r[:, 2] += (0.012 if up == -0.012 else 0.004 if up == -0.030 else 0)
        L = r[::-1][1:].copy(); L[:, 0] *= -1; rows.append(np.concatenate([r, L]))
    o = grid_mesh(n('hood'), np.array(rows), ctx.c, zone=Z['int_glare'], mats=I, parent=ck); up_facing(o); o.data.set_sharp_from_angle(angle=math.radians(50))
    q = np.array(rows[0]); q2 = q.copy(); q2[:, 2] -= 0.10; o = grid_mesh(n('hoodin'), np.array([q, q2]), ctx.c, zone=Z['int_glare'], mats=I, parent=ck); face_to(o, (0, -0.1, -1.58))
    # below it: a shelf with the switches, the start button, the water-rudder and wheel selectors, like a car's
    ib('shelf', (0.98, 0.072, 0.05), (0, -0.138, -1.62), Z['int_panel'], 0.016, 2)
    for k in range(6):
        ib(f'sw{k}', (0.022, 0.034, 0.014), (-0.42 + k * 0.042, -0.137, -1.591), Z['int_knob'], 0.004, 1)
        ib(f'swl{k}', (0.010, 0.004, 0.004), (-0.42 + k * 0.042, -0.113, -1.593), Z['lens_green'], 0.001, 1)
    lathe(n('start'), [(0, 0.0), (0.021, 0.0), (0.021, 0.012), (0.017, 0.016), (0.0, 0.016)], ctx.c, seg=20, axis_o=(-0.12, -0.137, -1.595), axis_d=(0, 0, 1), zone=Z['lens_red'], mats=I, parent=ck)
    for k, x in enumerate((0.14, 0.24, 0.34)):
        lathe(n(f'knob{k}'), [(0, 0.0), (0.020, 0.0), (0.017, 0.024), (0.0, 0.026)], ctx.c, seg=18, axis_o=(x, -0.137, -1.595), axis_d=(0, 0, 1), zone=Z['int_knob'], mats=I, parent=ck)
    # the wheel lever: a little wheel on a stalk at the head of the console, in reach of both seats
    cylinder(n('glev'), ctx.c, (0, FLOOR + 0.225, -1.475), (0, FLOOR + 0.325, -1.44), 0.006, seg=8, zone=Z['int_metal'], mats=I, parent=ck)
    lathe(n('gknob'), [(0.0, -0.008), (0.020, -0.008), (0.023, 0.0), (0.020, 0.008), (0.0, 0.008)], ctx.c, seg=18, axis_o=(0, FLOOR + 0.335, -1.436), axis_d=(1, 0, 0), zone=Z['tyre'], mats=I, parent=ck)
    # the middle console with the throttle, the trim wheel, a cup holder
    ib('console', (0.15, 0.23, 1.06), (0, FLOOR + 0.115, -1.13), Z['int_plastic'], 0.028, 3)
    ib('consoletop', (0.12, 0.010, 0.76), (0, FLOOR + 0.235, -1.22), Z['int_panel'], 0.004, 1)
    sweep(n('thr'), [(0, FLOOR + 0.23, -1.33), (0, FLOOR + 0.31, -1.35), (0, FLOOR + 0.36, -1.35)], ctx.c, radius=0.009, seg=10, zone=Z['int_metal'], mats=I, parent=ck)
    ib('thrk', (0.07, 0.036, 0.05), (0, FLOOR + 0.385, -1.35), Z['int_knob'], 0.014, 3)
    lathe(n('trim'), [(0.0, -0.011), (0.05, -0.011), (0.055, 0.0), (0.05, 0.011), (0.0, 0.011)], ctx.c, seg=26, axis_o=(0, FLOOR + 0.215, -1.13), axis_d=(1, 0, 0), zone=Z['int_metal'], mats=I, parent=ck)
    lathe(n('cup'), [(0.030, 0.006), (0.040, 0.006), (0.041, 0.0), (0.041, -0.004), (0.030, -0.004)], ctx.c, seg=20, axis_o=(0, FLOOR + 0.243, -0.98), axis_d=(0, 1, 0), zone=Z['int_metal'], mats=I, parent=ck)
    # sticks, pedals, seats
    for sd in (1, -1):
        x = sd * 0.28
        sweep(n(f'stick{sd}'), [(x, FLOOR + 0.02, -1.42), (x, FLOOR + 0.16, -1.42), (x, FLOOR + 0.27, -1.37), (x, FLOOR + 0.33, -1.345)], ctx.c, radius=0.012, seg=10, zone=Z['int_metal'], mats=I, parent=ck)
        sweep(n(f'grip{sd}'), [(x, FLOOR + 0.31, -1.352), (x, FLOOR + 0.36, -1.333), (x, FLOOR + 0.42, -1.318), (x, FLOOR + 0.455, -1.322)], ctx.c, rad_fn=lambda t: (0.017 + 0.004 * math.sin(3.1 * t), 0.019 + 0.004 * math.sin(3.1 * t)), seg=12, zone=Z['int_knob'], mats=I, parent=ck)
        lathe(n(f'boot{sd}'), [(0.055, 0.0), (0.045, 0.02), (0.022, 0.055), (0.013, 0.075)], ctx.c, seg=16, axis_o=(x, FLOOR + 0.002, -1.42), axis_d=(0, 1, 0), zone=Z['int_leather'], mats=I, parent=ck)
        for p in (1, -1):
            ib(f'pedal{sd}{p}', (0.075, 0.12, 0.016), (x + p * 0.085, -0.36, -1.90), Z['int_metal'], 0.005, 1, rx(-0.5))
            cylinder(n(f'parm{sd}{p}'), ctx.c, (x + p * 0.085, FLOOR + 0.01, -1.97), (x + p * 0.085, -0.37, -1.91), 0.008, seg=8, zone=Z['int_metal'], mats=I, parent=ck)
        # the seat: a moulded shell with cushions and a four-point belt
        rb = rx(0.22); b0 = np.array([x, 0.02, -0.585])   # reclined 13 degrees, the headrest behind a tall pilot's head
        ib(f'cush{sd}', (0.42, 0.09, 0.50), (x, -0.335, -0.93), Z['int_leather'], 0.036, 4, rx(0.13))
        ib(f'shell{sd}', (0.46, 0.05, 0.54), (x, -0.39, -0.92), Z['int_plastic'], 0.02, 2, rx(0.13))
        ib(f'back{sd}', (0.40, 0.66, 0.085), b0, Z['int_leather'], 0.036, 4, rb); ib(f'bshell{sd}', (0.43, 0.63, 0.05), b0 + rb @ [0, -0.02, 0.05], Z['int_plastic'], 0.02, 2, rb)
        for g in (1, -1):
            ib(f'bol{sd}{g}', (0.055, 0.44, 0.075), b0 + rb @ [g * 0.19, -0.05, -0.035], Z['int_leather'], 0.026, 3, rb)
            ib(f'sbol{sd}{g}', (0.055, 0.055, 0.42), (x + g * 0.19, -0.295, -0.94), Z['int_leather'], 0.024, 3, rx(0.13))
            sweep(n(f'belt{sd}{g}'), np.array([b0 + rb @ [g * 0.075, 0.33, -0.052], b0 + rb @ [g * 0.07, 0.05, -0.054], b0 + rb @ [g * 0.04, -0.18, -0.052], (x, -0.268, -0.90)]), ctx.c, rad_fn=lambda t: (0.021, 0.0025), up=(0, 0, 1), section=flat(), zone=Z['int_belt'], mats=I, parent=ck)
        for g in (1, -1):
            cylinder(n(f'post{sd}{g}'), ctx.c, b0 + rb @ [g * 0.06, 0.30, 0.0], b0 + rb @ [g * 0.06, 0.42, 0.0], 0.006, seg=8, zone=Z['int_metal'], mats=I, parent=ck)
        ib(f'head{sd}', (0.24, 0.15, 0.075), b0 + rb @ [0, 0.455, -0.005], Z['int_leather'], 0.032, 4, rb)
        ib(f'lap{sd}', (0.36, 0.006, 0.045), (x, -0.283, -0.92), Z['int_belt'], 0.002, 1, rx(0.13)); ib(f'buckle{sd}', (0.05, 0.012, 0.05), (x, -0.272, -0.90), Z['int_metal'], 0.005, 1, rx(0.13))
        ib(f'rail{sd}', (0.30, 0.05, 0.50), (x, FLOOR + 0.03, -0.96), Z['int_metal'], 0.008, 1)
    # a fire extinguisher and a paddle: it is a boat
    cylinder(n('ext'), ctx.c, (0.0, -0.34, -0.40), (0.0, -0.06, -0.33), 0.042, seg=16, bevel=0.014, zone=Z['lens_red'], mats=I, parent=ck)
    hw, hh = PANEL_W / 2, PANEL_H / 2
    Vp = np.array([[-hw, -hh, 0], [hw, -hh, 0], [hw, hh, 0], [-hw, hh, 0]]) @ R.T + PANEL_C + R @ [0, 0, 0.0015]
    ctx.nodes['PanelFace'] = make_mesh(ctx.n('PanelFace'), Vp, [(0, 1, 2, 3)], ctx.c, uv=np.array([[0, 0], [1, 0], [1, 1], [0, 1]]), zone=Z['int_screen'], mats=[M['PanelScreen']], origin=PANEL_C, parent=ck, smooth=False)


    # what a hand (or a foot) holds, each a node of its own turning about its own hinge: the game moves them with the
    # controls, and the VR build can take hold of them
    def control(name, parts, at):
        o = C.join([bpy.data.objects[n(q)] for q in parts], ctx.n(name)); G._set_origin(o, at); o.parent = ck; place(o, at, ck); ctx.nodes[name] = o
    for t, sd in (('R', 1), ('L', -1)):
        control('Stick' + t, [f'stick{sd}', f'grip{sd}'], (sd * 0.28, FLOOR + 0.03, -1.42))
        for u, p in (('R', 1), ('L', -1)):
            control('Pedal' + t + u, [f'pedal{sd}{p}', f'parm{sd}{p}'], (sd * 0.28 + p * 0.085, FLOOR + 0.01, -1.97))
    control('Throttle', ['thrk', 'thr'], (0, FLOOR + 0.20, -1.33))
    control('TrimWheel', ['trim'], (0, FLOOR + 0.215, -1.13))
    control('WheelLever', ['gknob', 'glev'], (0, FLOOR + 0.23, -1.475))
    control('StartButton', ['start'], (-0.12, -0.137, -1.595))


def cabin_fit():
    """the room round the pilot, in cm and degrees, off the finished meshes: roof, sides, a leaning head, the view down"""
    from mathutils.bvhtree import BVHTree
    V = []; T = []; own = []
    bpy.context.view_layer.update()
    for o in bpy.data.objects:
        if o.type != 'MESH' or not o.name.startswith(ID + '.') or any(k in o.name for k in ('Prop', 'Blade', 'Spinner', 'Disc')) or o.get('default_hidden') or any(p.get('default_hidden') for p in _up(o)):
            continue
        k = len(V); V += [o.matrix_world @ v.co for v in o.data.vertices]
        for f in o.data.polygons:
            T.append([k + i for i in f.vertices]); own.append(o.name)
    B = BVHTree.FromPolygons(V, T); W = lambda p: C.gv(*p)
    def ray(e, d):
        h = B.ray_cast(W(e), (W(np.array(e) + d) - W(e)).normalized()); return (h[3] * 100, own[h[2]]) if h[0] is not None else (999, '')
    out = {'eye': EYE.tolist()}
    for nm, d in (('roof', (0, 1, 0)), ('left', (-1, 0, 0)), ('seat', (0, -1, 0)), ('back', (0, 0, 1))):
        out[nm] = ray(EYE, np.array(d, float))
    for nm, y in (('elbow', -0.10), ('shoulder', 0.22)):
        a, b = ray((0, y, -1.0), np.array([1., 0, 0])), ray((0, y, -1.0), np.array([-1., 0, 0])); out[nm] = (a[0] + b[0], a[1])
    # a head: 12 cm up to the crown, 8 to each side, 10 ahead of the eye and 17 behind it: the least gap to anything
    dirs = [np.array([math.cos(a) * math.sin(b), math.cos(b), math.sin(a) * math.sin(b)]) for a in np.linspace(0, 2 * math.pi, 24, endpoint=False) for b in np.linspace(0, math.pi * 0.62, 10)]
    for nm, l in (('upright', (0, 0, 0)), ('lean left', (-.15, 0, 0)), ('lean right', (.15, 0, 0)), ('lean ahead', (0, 0, -.15)), ('seat back 10', (0, 0, .10))):
        g = []
        for d in dirs:
            p = EYE + l; c0 = p + [0, 0, 0.045]; e = np.array([.08 * d[0], .12 * d[1], .125 * d[2]]); L = float(np.linalg.norm(e)); h = ray(c0, e / L); g.append((h[0] - L * 100, h[1]))
        out[nm] = min(g)
    view = {}
    for x in (EYE[0], 0.0):
        for a in np.arange(3, 45, 0.25):
            t = math.radians(a); d = np.array([(x - EYE[0]) / 2.0, -math.tan(t), -1.0]); e = EYE.copy(); far = True
            for _ in range(8):
                h = B.ray_cast(W(e), (W(e + d) - W(e)).normalized())
                if h[0] is None: break
                if own[h[2]].endswith('Glass'): e = e + d / np.linalg.norm(d) * (h[3] + 0.002); continue
                far = False; view[round(float(x), 2)] = (float(a), own[h[2]]); break
            if not far: break
    out['view down'] = view
    for nm, k in (('stick', 'StickL'), ('throttle', 'Throttle'), ('wheel lever', 'WheelLever'), ('start', 'StartButton'), ('panel', 'PanelFace')):
        o = bpy.data.objects[f'{ID}.{k}']; q = max((o.matrix_world @ v.co for v in o.data.vertices), key=lambda v: v.z)
        out[nm] = (round((q.y - W(EYE).y) * 100), round((q - W(EYE)).length * 100))
    for k, v in out.items(): print('FIT', k, v)


def _up(o):
    while o.parent: o = o.parent; yield o


CONTROLS_IN = ('StickR', 'StickL', 'PedalRR', 'PedalRL', 'PedalLR', 'PedalLL', 'Throttle', 'TrimWheel', 'WheelLever', 'StartButton')


def face_to(o, p):
    """an open lining turned to face the point p"""
    b = np.array(C.g2b(np.array(p, float))); s = sum(f.area * float(np.dot(f.normal[:], b - np.array(f.center[:]))) for f in o.data.polygons)
    if s < 0:
        bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.reverse_faces(bm, faces=bm.faces); bm.to_mesh(o.data); bm.free()


# ---------------------------------------------------------------- what the upgrades add
def build_upgrades(ctx):
    M = ctx.M; U = [M['Upgrades']]; root = ctx.root
    def add(upg, lvl, part, objs, at=(0, 0, 0), parent=None, **ex):
        o = C.join(objs, ctx.n(f'up_{upg}_{lvl}_{part}')); G._set_origin(o, at); par = parent or root; o.parent = par; place(o, at, par)
        o['default_hidden'] = 1
        for k, v in ex.items():
            o[k] = v
        o.data.set_sharp_from_angle(angle=math.radians(40)); ctx.nodes[o.name] = o
        return o
    f = ctx.nac
    npt = lambda z, a, g=0.0: np.array([(float(f[0](z)) + g) * np.sign(math.cos(a)) * abs(math.cos(a)) ** 0.87, float(f[2](z)) + (float(f[1](z)) + g) * np.sign(math.sin(a)) * abs(math.sin(a)) ** 0.87, z])
    # engine: longer exhausts, an air scoop, louvres, polished exhausts, a gold band and spinner
    for lvl, zn in ((1, 'exhaust'), (4, 'chrome')):
        o = []
        for sd in (1, -1):
            o.append(sweep(ctx.n(f'ux{lvl}{sd}'), [(sd * 0.18, 0.79, 0.62), (sd * 0.265, 0.735, 0.74), (sd * 0.285, 0.725, 0.98), (sd * 0.29, 0.73, 1.10)], ctx.c, radius=0.037, seg=16, zone=Z[zn], mats=U))
        add('engine', lvl, 'stacks', o)
    P = []
    for z, w, h in ((-0.16, 0.10, 0.075), (-0.10, 0.112, 0.085), (0.05, 0.115, 0.082), (0.25, 0.10, 0.05), (0.42, 0.07, 0.005)):
        y0 = float(f[2](z)) + float(f[1](z)) - 0.02
        P.append([(w * math.cos(a), y0 + (h + 0.02) * max(0, math.sin(a)) ** 0.7 * (1 if math.sin(a) >= 0 else 0), z) for a in np.linspace(0, math.pi, 14)])
    s = grid_mesh(ctx.n('usc'), np.array(P), ctx.c, zone=Z['paint'], mats=U); recalc(s); up_facing(s); solid(s, 0.007)
    add('engine', 2, 'scoop', [s])
    o = []
    for sd in (1, -1):
        for k in range(5):
            q = npt(0.35 + k * 0.075, math.pi / 2 - sd * 1.15, 0.004); o.append(box(ctx.n(f'ulv{sd}{k}'), ctx.c, (0.012, 0.13, 0.028), at=q, bevel=0.005, seg=1, zone=Z['dark'], mats=U))
    add('engine', 3, 'louvres', o)
    th = np.linspace(0, 2 * np.pi, 41)[:-1]
    P = np.array([[npt(z, a, g) for a in th] for z, g in ((-0.36, 0.001), (-0.355, 0.006), (-0.25, 0.006), (-0.245, 0.001))])
    b = grid_mesh(ctx.n('ubd'), P, ctx.c, cv=True, zone=Z['gold'], mats=U); recalc(b); add('engine', 5, 'band', [b])
    for lvl, zn in ((2, 'paint'), (4, 'chrome'), (5, 'gold')):
        o = spinner(ctx, f'usp{lvl}', 0.34, 0.166, None, 'Upgrades', Z[zn]); add('engine', lvl, 'spinner', [o], at=HUB)
    o = spinner(ctx, 'uspe', 0.48, 0.167, None, 'Upgrades', Z['chrome']); add('eff', 5, 'spinner', [o], at=HUB)
    # fuel: tanks at the wing tips, then saddle tanks along the sponsons' roots
    for tag, sd in (('L', -1), ('R', 1)):
        w = ctx.nodes['Wing' + tag]; x = 5.13; c0 = np.array([sd * x, float(wy(5.2)) - 0.02, 0.18])
        for lvl, R_, Ln, zn in ((1, 0.095, 0.85, 'paint'), (2, 0.135, 1.2, 'paint'), (3, 0.137, 1.22, 'gold')):
            t = np.linspace(0, 1, 15); prof = [(R_ * math.sin(math.pi * q ** 0.82) ** 0.62, (q - 0.5) * Ln) for q in t]; prof[0] = (0, prof[0][1]); prof[-1] = (0, prof[-1][1])
            o = lathe(ctx.n(f'utt{tag}{lvl}'), prof, ctx.c, seg=18, axis_o=c0, axis_d=(0, 0, 1), zone=Z[zn], mats=U); recalc(o); add('tank', lvl, 'tiptank' + tag, [o], at=c0, parent=w)
        c1 = np.array([sd * 0.86, -0.40, 0.12])
        for lvl, zn in ((4, 'paint_white'), (5, 'gold')):
            t = np.linspace(0, 1, 15); prof = [(0.088 * math.sin(math.pi * q) ** 0.4, (q - 0.5) * 1.05) for q in t]; prof[0] = (0, prof[0][1]); prof[-1] = (0, prof[-1][1])
            o = [lathe(ctx.n(f'uds{tag}{lvl}'), prof, ctx.c, seg=18, axis_o=c1, axis_d=(0, 0, 1), zone=Z[zn], mats=U)]; recalc(o[0])
            for zz in (-0.2, 0.2):
                o.append(lathe(ctx.n(f'udb{tag}{lvl}{zz}'), [(0.0885, -0.013), (0.0915, -0.011), (0.0915, 0.011), (0.0885, 0.013)], ctx.c, seg=18, axis_o=c1 + [0, 0, zz], axis_d=(0, 0, 1), zone=Z['steel'], mats=U))
                o.append(box(ctx.n(f'udf{tag}{lvl}{zz}'), ctx.c, (0.05, 0.06, 0.03), at=c1 + [0, -0.09, zz], bevel=0.005, seg=1, zone=Z['steel'], mats=U))
            add('tank', lvl, 'drop' + tag, o, at=c1)
        # wings: longer tips, metal cuffs, vortex generators, fences, gold stripes
        for lvl in (1, 2, 3, 4):
            dx = 0.07 * SPAN * lvl; xs = np.concatenate([np.linspace(5.0, 5.0 + dx, 4), 5.0 + dx + np.array([0.08, 0.14, 0.18, 0.205, 0.215])]); P = []
            for X in xs:
                e = max(0, (X - 5.0 - dx) / 0.22); q = math.sqrt(max(0.02, 1 - e * e)); r = rib(5.0); m = np.array([float(wy(5.0)), float(wle(5.0)) + 0.52 * float(chord(5.0))])
                gy = 0.06 * (X - 5.0) + 0.10 * max(0, (X - 5.0 - dx + 0.25)) ** 1.5
                P.append([(sd * X, m[0] + gy + (y - m[0]) * q * 1.03, m[1] + (z - m[1]) * (0.35 + 0.65 * q) * 1.012) for y, z in r])
            P = np.array(P); P = np.concatenate([P, P[:, :1]], 1)
            o = grid_mesh(ctx.n(f'uwt{tag}{lvl}'), P, ctx.c, zone=Z['paint'] if lvl < 3 else Z['lens_red'] if False else Z['paint'], mats=U, weld=1e-5); C.add_caps(o, False, True); recalc(o)
            tipx = 5.0 + dx + 0.10; at = np.array([sd * tipx, float(wy(5.0)) + 0.06 * (tipx - 5.0) + 0.02, float(wle(5.0)) + 0.18])
            parts = [o, lathe(ctx.n(f'uwl{tag}{lvl}'), [(0.029, -0.01), (0.028, 0.0), (0.02, 0.02), (0.0, 0.027)], ctx.c, seg=12, axis_o=at + [0, 0, 0.02], axis_d=(sd * 0.6, 0, -1), zone=Z['lens_red'] if sd < 0 else Z['lens_green'], mats=U)]
            piv = np.array([sd * FOLD_X, 0.80, 0.80])
            add('wing', lvl, 'tip' + tag, parts, at=piv, parent=w, nav_anchor=[float(v) for v in at - piv])
        xs = np.linspace(1.05, 4.55, 12)
        P = []
        for X in xs:
            u = np.array([0.13, 0.05, 0.015, 0.0, 0.015, 0.05, 0.10]); sg = np.array([1, 1, 1, 1, -1, -1, -1]); yt, yc = C.naca(u, THICK, CAMBER); c = float(chord(X))
            P.append([(sd * X, float(wy(X)) + (a + s_ * b) * c + (0.004 if s_ > 0 else -0.004), float(wle(X)) + q * c - (0.004 if q < 0.02 else 0)) for q, a, b, s_ in zip(u, yc, yt, sg)])
        o = grid_mesh(ctx.n('ucf' + tag), np.array(P), ctx.c, zone=Z['alu'], mats=U); recalc(o); fore(o); add('wing', 1, 'cuff' + tag, [o], at=(sd * FOLD_X, 0.8, 0.8), parent=w)
        def topy(X, q):
            yt, yc = C.naca(np.array([q]), THICK, CAMBER); return float(wy(X)) + float(yt[0] + yc[0]) * float(chord(X))
        o = []
        for k, X in enumerate(np.arange(1.2, 4.6, 0.2)):
            a = 0.3 if k % 2 else -0.3; o.append(box(ctx.n(f'uvg{tag}{k}'), ctx.c, (0.004, 0.026, 0.055), at=(sd * X, topy(X, 0.16) + 0.011, float(wle(X)) + 0.16 * 1.28), zone=Z['steel'], mats=U, rot=np.array([[math.cos(a), 0, math.sin(a)], [0, 1, 0], [-math.sin(a), 0, math.cos(a)]])))
        add('wing', 2, 'vgs' + tag, o, at=(sd * FOLD_X, 0.8, 0.8), parent=w)
        X = 2.85; q = np.array([0.0, 0.05, 0.12, 0.22, 0.35, 0.5, 0.62]); lo = [(topy(X, a) - 0.01, float(wle(X)) + a * 1.3) for a in q]; hi = [(y + 0.065 * min(1, a * 7 + 0.15), z - 0.012) for (y, z), a in zip(lo, q)]
        V = [(sd * X, y, z) for y, z in lo] + [(sd * X, y, z) for y, z in hi]; F = [(i, i + 1, i + 8, i + 7) for i in range(6)]
        o = make_mesh(ctx.n('ufn' + tag), np.array(V), F, ctx.c, uv=np.array(V)[:, 1:], zone=Z['paint_white'], mats=U); solid(o, 0.007); add('wing', 3, 'fence' + tag, [o], at=(sd * FOLD_X, 0.8, 0.8), parent=w)
        P = np.array([[(sd * X, y + (0.003 if i < 14 else -0.003), z) for i, (y, z) in enumerate(rib(X, 0.0, HINGE - 0.02))] for X in (3.35, 3.40, 3.55, 3.60)])
        o = grid_mesh(ctx.n('ugs' + tag), P, ctx.c, zone=Z['gold'], mats=U); recalc(o); add('wing', 4, 'stripe' + tag, [o], at=(sd * FOLD_X, 0.8, 0.8), parent=w)
    # the wheels: bigger tyres are the game's scale; gold hubs and sturdier legs, red hub discs, chrome
    for tag in ('R', 'L', 'N'):
        g, w = ctx.nodes['Gear' + tag], ctx.nodes['Wheel' + tag]; gi = ctx.gear[tag]
        for lvl, th_, zn in ((2, 1.25, None), (4, 1.25, Z['chrome'])):
            o, piv, axle = build_leg(ctx, f'ulg{tag}{lvl}', tag, None, th_, zn, 'Upgrades'); add('gear', lvl, 'leg' + tag, [o], at=piv, parent=g)
        for lvl, zn in ((2, 'gold'), (3, 'paint'), (4, 'chrome')):
            o = []
            for sd in (1, -1):
                h = gi['W'] / 2; r_ = gi['R'] * 0.47; o.append(lathe(ctx.n(f'uhb{tag}{lvl}{sd}'), [(r_ * 1.02, h * 0.80), (r_ * 0.98, h * 0.93), (r_ * 0.6, h * 1.02), (0.0, h * 1.06)], ctx.c, seg=20, axis_o=axle, axis_d=(sd, 0, 0), zone=Z[zn], mats=U)); recalc(o[-1])
            add('gear', lvl, 'hub' + tag, o, at=axle, parent=w)
    # cargo: a locker on the deck behind the cabin, bigger, then watertight boxes on the sponsons, then a gold band
    def locker(nm, z0, z1, h, w0):
        zs = np.linspace(z0, z1, 12); P = []
        for z in zs:
            e = min(1, min(z - z0, z1 - z) / 0.12 + 0.12); H = h * math.sqrt(1 - (1 - e) ** 2); y0 = float(TOP(z)) - 0.05; W_ = min(w0, float(SHW(z)) - 0.02)
            P.append([(W_ * np.sign(math.cos(a)) * abs(math.cos(a)) ** 0.5, y0 - 0.06 + (H + 0.11) * math.sin(a) ** 0.55, z) for a in np.linspace(0, math.pi, 16)])
        o = grid_mesh(ctx.n(nm), np.array(P), ctx.c, zone=Z['paint'], mats=U); C.add_caps(o, True, True); recalc(o); return o
    add('hold', 1, 'locker', [locker('ulk1', 0.95, 1.95, 0.10, 0.20)]); add('hold', 2, 'locker', [locker('ulk2', 0.72, 2.25, 0.13, 0.24)])
    o = locker('ulk4', 0.72, 2.55, 0.14, 0.25); z = 1.25; P = []
    for zz, g in ((1.05, 0.002), (1.055, 0.006), (1.145, 0.006), (1.15, 0.002)):
        y0 = float(TOP(zz)) - 0.05; W_ = min(0.25, float(SHW(zz)) - 0.02) + g; P.append([(W_ * np.sign(math.cos(a)) * abs(math.cos(a)) ** 0.5, y0 - 0.06 + (0.25 + g) * math.sin(a) ** 0.55, zz) for a in np.linspace(0, math.pi, 16)])
    b = grid_mesh(ctx.n('ulkb'), np.array(P), ctx.c, zone=Z['gold'], mats=U); recalc(b); up_facing(b); add('hold', 4, 'locker', [o, b])
    o = []
    for sd in (1, -1):
        o.append(box(ctx.n(f'ubx{sd}'), ctx.c, (0.26, 0.15, 0.42), at=(sd * 1.28, -0.41, 0.50), bevel=0.028, seg=3, zone=Z['paint_white'], mats=U))
        for zz in (0.38, 0.62):
            o.append(box(ctx.n(f'ubs{sd}{zz}'), ctx.c, (0.268, 0.158, 0.026), at=(sd * 1.28, -0.41, zz), bevel=0.02, seg=2, zone=Z['int_belt'], mats=U))
    add('hold', 3, 'boxes', o)


def build():
    C.clear_coll(ID)
    ctx = Ctx(); B.mats(ctx)
    ctx.root = empty(ID, ctx.c, size=0.5); ctx.nodes['Body'] = empty(ctx.n('Body'), ctx.c, parent=ctx.root, size=0.3)
    build_hull(ctx); build_sponsons(ctx); build_wing(ctx); build_nacelle(ctx); build_tail(ctx); build_gear(ctx); build_lights(ctx); build_cockpit(ctx); build_upgrades(ctx)
    bpy.context.view_layer.update()
    return ctx
