# Sky Runner aircraft: the Swift Runner, a low-winged racer for one. An original design: a long slim nose with six short
# exhausts a side behind a big pointed spinner and four blades, the seat far back under a small clear canopy that runs into
# a rounded spine, tapered wings, wheels that fold away: the mains inwards into the wing's roots, the nose wheel backwards.
# The pilot looks over the nose 10 degrees down. Built in the GAME frame (Y up, metres, nose to -Z, right wing +X). The
# seat, the panel, the stick and the levers are the Loop Runner's (loop_build.py), moved to where this pilot sits.
#   blender -b --python art/scripts/swift_main.py -- [build] [tex] [export] [view:dir]
import math
import numpy as np
import bpy
import sr_common as C
from sr_common import make_mesh, grid_mesh, empty, place, sweep, lathe, box, cylinder
import sr_build as B
from sr_build import Z
import loop_build as L
from loop_build import ss, full, ellipse, span, tipx, NB, NS, NU, ROW_SILL, NROW, CONTROLS_IN, cabin_fit
import sr_gear as G
from amphibian_build import cr, flat, clean, recalc, loose, solid, up_facing, face_to, rx

ID = 'swift'
GROUND_M, GROUND_N = -1.33, -1.28       # the tyres' bottoms, legs at full reach (src/data/aircraft.js swift.body.at)
MAIN, NOSEZ = (1.45, 0.25), -2.1
RT, WT, RN, WN = 0.20, 0.12, 0.16, 0.10
OFF = np.array([0.0, 0.08, -0.20])      # this pilot sits so far from where the Loop Runner's does
EYE = np.array([0.0, 0.72, 0.95]) + OFF
HUB = np.array([0.0, -0.13, -3.05]); PROP_R = 0.95
SR = 0.205                              # the spinner's radius


class Ctx(L.Ctx):
    def __init__(self):
        self.id = ID; self.cfg = dict(engine='swift', paint=(0.012, 0.15, 0.07)); self.c = C.coll(ID); self.nodes = {}; self.gear = {}

    def n(self, name): return f'{ID}.{name}'


# ---------------------------------------------------------------- the body's lines
N0 = -2.93
KEEL = cr([(N0, -0.40), (-2.90, -0.44), (-2.82, -0.49), (-2.6, -0.545), (-2.1, -0.60), (-1.2, -0.63), (-0.2, -0.63), (0.8, -0.60), (1.6, -0.475), (2.4, -0.275), (3.1, -0.07), (3.75, 0.13)])
WIDE = cr([(N0, -0.13), (-2.0, -0.14), (-1.0, -0.14), (0.4, -0.08), (1.6, 0.0), (2.6, 0.12), (3.75, 0.21)])
HW = cr([(N0, 0.262), (-2.90, 0.295), (-2.82, 0.330), (-2.6, 0.368), (-2.1, 0.400), (-1.2, 0.425), (-0.2, 0.445), (0.8, 0.440), (1.6, 0.385), (2.4, 0.275), (3.1, 0.160), (3.75, 0.040)])
SILL = cr([(N0, 0.0), (-2.6, 0.045), (-2.1, 0.105), (-1.2, 0.205), (-0.4, 0.33), (0.0, 0.425), (0.3, 0.462), (0.7, 0.480), (1.2, 0.495), (1.8, 0.440), (2.6, 0.345), (3.75, 0.250)])
SW = cr([(N0, 0.215), (-2.82, 0.275), (-2.6, 0.305), (-2.1, 0.330), (-1.2, 0.350), (-0.2, 0.365), (0.8, 0.360), (1.2, 0.335), (1.8, 0.265), (2.6, 0.155), (3.75, 0.030)])
TOP = cr([(N0, 0.105), (-2.90, 0.135), (-2.82, 0.160), (-2.6, 0.195), (-2.1, 0.255), (-1.2, 0.350), (-0.4, 0.452), (-0.02, 0.510), (0.05, 0.545), (0.20, 0.690), (0.42, 0.890), (0.66, 1.000), (0.90, 1.025), (1.2, 0.990), (1.6, 0.885), (2.2, 0.700), (2.9, 0.510), (3.75, 0.330)])
FULL = cr([(N0, 2.0), (-1.0, 2.1), (0.6, 2.25), (1.2, 2.1), (2.2, 2.0), (3.75, 2.0)])
CAN0, CAN1 = 0.0, 1.2
STATIONS = np.unique(np.concatenate([[N0, -2.925, -2.90, -2.87, -2.82, -2.74, -2.6, -2.4, -2.1, -1.8, -1.45, -1.1, -0.8, -0.5, -0.25, -0.1], np.linspace(CAN0, CAN1, 17), [1.24, 1.32, 1.45, 1.62, 1.82, 2.05, 2.3, 2.55, 2.8, 3.05, 3.3, 3.55, 3.70, 3.75]]))


def warp(z, s): return -0.07 * s ** 1.5 * math.exp(-((z - CAN0) / 0.16) ** 2)


def half_ring(z):
    """the right half of the section at station z, keel to top (as the Loop Runner's)"""
    K, Y, W, S, WS, n = (float(f(z)) for f in (KEEL, WIDE, HW, SILL, SW, FULL)); P = []; e = 2 / 2.3
    for a in np.linspace(0, math.pi / 2, NB): P.append((W * math.sin(a) ** e, Y - (Y - K) * max(0.0, math.cos(a)) ** e, z))
    for t in np.linspace(0, 1, NS + 1)[1:]: P.append((W + (WS - W) * t ** 1.8, Y + (S - Y) * t, z))
    for a in np.linspace(0, math.pi / 2, NU)[1:]:
        s, c = math.sin(a), max(0.0, math.cos(a)); zz = z + warp(z, s); S2 = S + (float(SILL(zz)) - S) * s; W2 = WS + (float(SW(zz)) - WS) * s
        P.append((W2 * c ** (2 / n), S2 + (float(TOP(zz)) - S2) * s ** (2 / n), zz))
    return np.array(P)


def body_x(y, z): h = half_ring(z)[:ROW_SILL + 1]; return float(np.interp(y, h[:, 1], h[:, 0]))


def body_low(x, z): h = half_ring(z)[:NB]; return float(np.interp(abs(x), h[:, 0], h[:, 1]))


def build_body(ctx):
    M, body = ctx.M, ctx.nodes['Body']
    R = np.array([full(half_ring(z)) for z in STATIONS]); n = R.shape[1]; half = NROW
    row = np.concatenate([np.arange(half)[::-1], np.arange(1, half - 1)]); low = np.minimum(row, np.roll(row, -1)); V = R.reshape(-1, 3); F, gF = [], []
    for i in range(len(STATIONS) - 1):
        cz = (STATIONS[i] + STATIONS[i + 1]) / 2
        for j in range(n): (gF if low[j] >= ROW_SILL and CAN0 < cz < CAN1 else F).append((i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j))
    c0, c1 = len(V), len(V) + 1; last = (len(STATIONS) - 1) * n; V2 = np.concatenate([V, [V[:n].mean(0)], [V[last:last + n].mean(0)]], 0)
    F += [((j + 1) % n, j, c0) for j in range(n)] + [(last + j, last + (j + 1) % n, c1) for j in range(n)]
    h = make_mesh(ctx.n('body.hull'), V2, F, ctx.c, uv=V2[:, :2], zone=Z['paint'], mats=[M['Paint']], parent=body, weld=2e-4); loose(h); clean(h); h.data.set_sharp_from_angle(angle=math.radians(38))
    g = make_mesh(ctx.n('Glass'), V, gF, ctx.c, uv=V[:, :2], zone=Z['glass'], mats=[M['Glass']], parent=ctx.root); loose(g); recalc(g, True); ctx.nodes['Glass'] = g
    # the canopy's thin frame: round its front edge, along the sills, over its back
    for nm, z, w in (('f', CAN0, 0.011), ('b', CAN1, 0.017)):
        q = half_ring(z)[ROW_SILL:] + [0, 0.001, 0]; l = q[::-1][1:].copy(); l[:, 0] *= -1; sweep(ctx.n('body.cf' + nm), np.concatenate([q, l]), ctx.c, rad_fn=lambda t, w=w: (0.0045, w), up=(0, 0, 1), section=flat(), zone=Z['paint'], mats=[M['Paint']], parent=body)
    for sd in (1, -1): sweep(ctx.n(f'body.cs{sd}'), [(sd * (float(SW(z)) + 0.001), float(SILL(z)), z) for z in np.linspace(CAN0, CAN1, 10)], ctx.c, rad_fn=lambda t: (0.0045, 0.013), up=(0, 1, 0), section=flat(), zone=Z['paint'], mats=[M['Paint']], parent=body)
    # the cooling air: a tall slot each side of the spinner and a wide mouth below it
    for nm, cx, cy, a, b, z0 in (('r', 0.247, -0.125, 0.030, 0.095, N0 - 0.012), ('l', -0.247, -0.125, 0.030, 0.095, N0 - 0.012), ('o', 0.0, -0.395, 0.150, 0.036, N0 - 0.012)):
        rows = [ellipse(cx, cy, z, a + q, b + q) for z, q in ((z0 + 0.17, 0.014), (z0 + 0.09, 0.014), (z0 + 0.018, 0.010), (z0 + 0.004, 0.007), (z0, 0.0), (z0 + 0.006, -0.006))]
        o = grid_mesh(ctx.n('body.hin_' + nm), np.array(rows), ctx.c, cv=True, zone=Z['paint'], mats=[M['Paint']], parent=body); recalc(o); o.data.set_sharp_from_angle(angle=math.radians(60))
        q = np.array([ellipse(cx, cy, z, a + r, b + r) for z, r in ((z0 + 0.006, -0.006), (z0 + 0.009, -0.010), (z0 + 0.0105, -0.026))]); o = grid_mesh(ctx.n('body.in_' + nm), q, ctx.c, cv=True, zone=Z['cavity'], mats=[M['Trim']], parent=body); C.add_caps(o, False, True); face_to(o, (cx, cy, -3.5))
    # six short exhausts a side, each out of its own slot
    for sd in (1, -1):
        for k in range(6):
            z = -2.42 + 0.165 * k; y = 0.045 + 0.105 * (z + 2.1); x = body_x(min(y, float(SILL(z)) - 0.005), z)
            p = np.array([(sd * (x - 0.03), y, z), (sd * (x + 0.022), y - 0.004, z + 0.012), (sd * (x + 0.045), y - 0.010, z + 0.050), (sd * (x + 0.054), y - 0.016, z + 0.115)])
            sweep(ctx.n(f'body.ex{sd}{k}'), p, ctx.c, rad_fn=lambda t: (0.021, 0.030), up=(0, 1, 0), seg=12, zone=Z['exhaust'], mats=[M['Trim']], parent=body); cylinder(ctx.n(f'body.exc{sd}{k}'), ctx.c, p[-1], p[-1] + (p[-1] - p[-2]) * 0.02, 0.017, seg=10, zone=Z['cavity'], mats=[M['Trim']], parent=body)
        box(ctx.n(f'body.step{sd}'), ctx.c, (0.014, 0.05, 0.13), at=(sd * (body_x(-0.10, 1.32) + 0.002), -0.10, 1.32), bevel=0.005, seg=2, zone=Z['black_plastic'], mats=[M['Trim']], parent=body)
    # the oil cooler's flap under the belly, its air let out behind the wing
    P = np.array([[(x, body_low(x, z) - 0.055 * math.sin(math.pi * min(1, (z - 0.55) / 0.62)) ** 0.8 * (1 - (x / 0.19) ** 4) - 0.002, z) for x in np.linspace(-0.19, 0.19, 9)] for z in np.linspace(0.55, 1.10, 8)]); o = grid_mesh(ctx.n('body.hinge_c'), P, ctx.c, zone=Z['paint'], mats=[M['Paint']], parent=body); up_facing(o, -1)
    q = P[-1]; o = make_mesh(ctx.n('body.in_c'), np.concatenate([q, [(x, body_low(x, 1.10), 1.10) for x, _, _ in q]]), C.grid_faces(2, 9), ctx.c, uv=np.zeros((18, 2)), zone=Z['cavity'], mats=[M['Trim']], parent=body); face_to(o, (0, -0.6, 5))


# ---------------------------------------------------------------- the wings
class Taper(L.Wing):
    """a tapered wing: its edges and thickness change along the span, and it swells into the body at its root"""
    def __init__(s): super().__init__(-0.62, 1.15, lambda x: -0.480 + 0.080 * np.abs(x), 4.10, 0.50, 0.14)
    def root(s, x): return 1 - ss(0.38, 0.62, np.abs(x))
    def le(s, x): return -0.62 + 0.10 * np.abs(x) + 0.34 * s.r(x) ** 2.6 - 0.26 * s.root(x)
    def te(s, x): return 1.15 - 0.11 * np.abs(x) - 0.20 * s.r(x) ** 2.6 + 0.26 * s.root(x)
    def rib(s, x, z0=-9, z1=9, n=14):
        le, te = float(s.le(x)), float(s.te(x)); c = te - le; u0, u1 = max(0, (z0 - le) / c), min(1, (z1 - le) / c); u = u0 + (u1 - u0) * C.cosine_spacing(n); a = abs(float(x))
        yt, yc = C.naca(u, 0.138 - 0.009 * a, 0.012); y0 = float(s.y(x)); yt = np.maximum(yt, 0.0018); lift = 0.07 * float(s.root(x)) * np.sin(np.pi * np.clip(u, 0, 1)) ** 0.7
        return np.concatenate([np.stack([y0 + (yc + yt) * c + lift, le + u * c], 1)[::-1], np.stack([y0 + (yc - yt) * c, le + u * c], 1)[1:]], 0)


W = Taper(); HF, HA = 0.68, 0.58          # the flaps' and the ailerons' hinges


def build_wings(ctx):
    M, body, root = ctx.M, ctx.nodes['Body'], ctx.root; flap, ail = (0.64, 2.02), (2.07, 3.50)
    for tag, sd in (('R', 1), ('L', -1)):
        span(ctx, f'body.wlo{tag}', W, sd * np.concatenate([[0.05, 0.30, 0.38, 0.43, 0.48, 0.53, 0.58, 0.63], np.linspace(0.8, 2.045, 8)]), -9, HF - 0.010, body)
        span(ctx, f'body.wroot{tag}', W, sd * np.array([0.05, 0.30, 0.38, 0.43, 0.48, 0.53, 0.58, 0.63]), HF - 0.011, 9, body, n=8)
        span(ctx, f'body.wout{tag}', W, sd * np.linspace(2.045, 3.51, 9), -9, HA - 0.010, body)
        span(ctx, f'body.wtip{tag}', W, sd * tipx(W, 3.51), -9, 9, body, tip=True)
        for nm, (x0, x1), hz in (('Flap', flap, HF), ('Aileron', ail, HA)):
            xm = (x0 + x1) / 2; at = (sd * xm, (W.top(xm, hz) + W.bot(xm, hz)) / 2, hz); ctx.nodes[nm + tag] = span(ctx, nm + tag, W, sd * np.linspace(x0, x1, 8), hz, 9, root, at, n=7)
        zs = np.linspace(0.36, 0.56, 4); P = np.array([[(sd * x, W.top(x, z) + 0.004, z) for z in zs] for x in np.linspace(1.10, 1.95, 5)]); s = grid_mesh(ctx.n('Spoiler' + tag), P, ctx.c, zone=Z['paint'], mats=[M['Paint']]); up_facing(s); solid(s, 0.006)
        at = np.array([sd * 1.525, W.top(1.525, 0.36) + 0.004, 0.36]); G._set_origin(s, at); s.parent = root; place(s, at, root); ctx.nodes['Spoiler' + tag] = s
        for x, hz in ((0.85, HF), (1.80, HF), (2.30, HA), (3.25, HA)): box(ctx.n(f'body.hinge{tag}{x}'), ctx.c, (0.022, 0.035, 0.20), at=(sd * x, W.bot(x, hz - 0.05) - 0.002, hz - 0.05), bevel=0.008, seg=2, zone=Z['paint'], mats=[M['Paint']], parent=body)
    x = 3.30; y = W.bot(x, 0.0); sweep(ctx.n('body.pitot'), [(-x, y + 0.02, 0.0), (-x, y - 0.055, -0.05), (-x, y - 0.055, -0.55)], ctx.c, radius=0.007, seg=8, zone=Z['steel'], mats=[M['Trim']], parent=body)


# ---------------------------------------------------------------- the tail
FIN_H, STAB_Y, STAB_H = 3.42, 0.300, 3.46
L.FIN_H, L.STAB_Y, L.STAB_H = FIN_H, STAB_Y, STAB_H
fle = L.fle = cr([(0.0, 2.55), (0.40, 2.50), (0.58, 2.66), (0.85, 2.93), (1.15, 3.16), (1.30, 3.29), (1.38, 3.39), (1.42, 3.48)])
fte = L.fte = cr([(0.0, 3.82), (0.40, 3.90), (0.85, 3.88), (1.15, 3.82), (1.30, 3.75), (1.38, 3.68), (1.42, 3.60)])
s_r = lambda x: np.clip((np.abs(x) - 1.05) / 0.45, 0, 1)
s_c0 = lambda x: 2.93 + 0.17 * np.abs(x) + 0.26 * s_r(x) ** 2.6
s_c1 = lambda x: 3.86 - 0.05 * np.abs(x) - 0.16 * s_r(x) ** 2.8


def build_tail(ctx):
    M, body, root = ctx.M, ctx.nodes['Body'], ctx.root; ys = np.concatenate([np.linspace(0.30, 1.15, 9), [1.23, 1.30, 1.345, 1.38, 1.405, 1.42]]); k = lambda y: math.sqrt(max(0.03, 1 - max(0, (y - 1.32) / 0.10) ** 2))
    L.closed(ctx, 'body.fin', [L.fin_ring(y, -9, FIN_H - 0.010, k=k(y)) for y in ys], body)
    yr = np.concatenate([np.linspace(0.12, 1.15, 9), ys[9:]]); r = L.closed(ctx, 'Rudder', [L.fin_ring(y, FIN_H, 9, n=7, k=k(y)) for y in yr]); at = (0, 0.7, FIN_H); G._set_origin(r, at); r.parent = root; place(r, at, root); ctx.nodes['Rudder'] = r
    def ring(x, a, n=8):
        le, te = float(s_c0(x)), float(s_c1(x)); c = te - le; u0, u1 = (0, (STAB_H - 0.010 - le) / c) if a == 0 else ((STAB_H - le) / c, 1); u = u0 + (u1 - u0) * C.cosine_spacing(n); q = math.sqrt(max(0.03, 1 - max(0, (abs(x) - 1.42) / 0.08) ** 2)); yt, _ = C.naca(u, 0.085); yt = np.maximum(yt, 0.002) * q
        return np.concatenate([np.stack([np.full(n + 1, x), STAB_Y + yt[::-1] * c, le + u[::-1] * c], 1), np.stack([np.full(n, x), STAB_Y - yt[1:] * c, le + u[1:] * c], 1)], 0)
    xs = np.array([0.0, 0.18, 0.4, 0.7, 0.95, 1.12, 1.26, 1.36, 1.42, 1.455, 1.48, 1.495, 1.50])
    L.closed(ctx, 'body.stab', [ring(x, 0) for x in np.concatenate([-xs[::-1], xs[1:]])], body)
    parts = [L.closed(ctx, f'elev{sd}', [ring(sd * x, 1, 7) for x in np.concatenate([[0.15], xs[1:]])]) for sd in (1, -1)] + [cylinder(ctx.n('elevtube'), ctx.c, (-0.17, STAB_Y, STAB_H + 0.012), (0.17, STAB_Y, STAB_H + 0.012), 0.011, seg=8, zone=Z['paint'], mats=[M['Paint']])]
    e = C.join(parts, ctx.n('Elevator')); at = (0, STAB_Y, STAB_H); G._set_origin(e, at); e.parent = root; place(e, at, root); ctx.nodes['Elevator'] = e


# ---------------------------------------------------------------- the wheels
def build_gear(ctx):
    M, root = [ctx.M['Parts']], ctx.root
    def skin(x, z): return min(body_low(x, z) if abs(x) < float(HW(z)) else 9, W.bot(abs(x), z) if float(W.le(x)) < z < float(W.te(x)) else 9)
    for tag, s in (('R', 1), ('L', -1), ('N', 0)):
        R, Wd = (RN, WN) if not s else (RT, WT); n = lambda k: ctx.n(k + tag)
        if s:
            axle = np.array([s * MAIN[0], GROUND_M + R, MAIN[1]]); piv = np.array([s * 1.385, float(W.y(1.385)) + 0.022, 0.25]); foot = np.array([piv[0], axle[1], axle[2]])
            p = [cylinder(n('l1'), ctx.c, piv + [0, 0.02, 0], piv + (foot - piv) * 0.56, 0.036, seg=16, zone=Z['paint_white'], mats=M), cylinder(n('l2'), ctx.c, piv + (foot - piv) * 0.54, foot + [0, 0.02, 0], 0.024, seg=14, zone=Z['chrome'], mats=M),
                 cylinder(n('l3'), ctx.c, foot - [s * 0.012, 0, 0], axle + [s * 0.045, 0, 0], 0.017, seg=12, zone=Z['steel'], mats=M), cylinder(n('l4'), ctx.c, foot - [0, 0.028, 0], foot + [0, 0.05, 0], 0.031, seg=14, zone=Z['paint_white'], mats=M)]
            m = piv + (foot - piv) * 0.56; q = m + [0, -0.10, 0.085]; e = foot + [0, 0.045, 0.02]
            p += [cylinder(n('l5'), ctx.c, m + [0, 0.02, 0.025], q, 0.009, seg=8, zone=Z['steel'], mats=M), cylinder(n('l6'), ctx.c, q, e, 0.009, seg=8, zone=Z['steel'], mats=M)]
            # its door: a plate on the leg's outer side that closes the wing behind it
            P = np.array([[(s * (1.385 + 0.062 + 0.006 * math.cos(math.pi * v / 2)), piv[1] - 0.045 - u, 0.25 + v * (0.115 - 0.03 * ss(0.30, 0.46, u))) for v in np.linspace(-1, 1, 7)] for u in np.linspace(0, 0.46, 6)]); d = grid_mesh(n('door'), P, ctx.c, zone=Z['paint'], mats=M); solid(d, 0.007); recalc(d); p.append(d)
            fold, th = [0.0, 0.0, -s * 1.545], 1.545; turn = lambda v, s=s: (v[0] * math.cos(1.545) + s * v[1] * math.sin(1.545), -s * v[0] * math.sin(1.545) + v[1] * math.cos(1.545), v[2])
        else:
            axle = np.array([0, GROUND_N + R, NOSEZ]); piv = np.array([0, -0.40, NOSEZ]); top = axle + [0, 0.185, 0]
            p = [cylinder(n('l1'), ctx.c, piv, piv + (top - piv) * 0.75, 0.031, seg=16, zone=Z['paint_white'], mats=M), cylinder(n('l2'), ctx.c, piv + (top - piv) * 0.7, top, 0.021, seg=14, zone=Z['chrome'], mats=M), cylinder(n('l5'), ctx.c, axle - [0.075, 0, 0], axle + [0.075, 0, 0], 0.012, seg=10, zone=Z['steel'], mats=M)]
            for sd in (1, -1): p.append(sweep(n(f'fk{sd}'), [top + [0, 0.006, 0], top + [sd * 0.045, 0.0, 0], top + [sd * 0.070, -0.03, 0], axle + [sd * 0.070, 0.0, 0]], ctx.c, rad_fn=lambda t: (0.010, 0.020), up=(0, 0, 1), seg=10, zone=Z['paint_white'], mats=M))
            fold = [-1.66, 0.0, 0.0]; turn = lambda v: (v[0], v[1] * math.cos(1.66) + v[2] * math.sin(1.66), -v[1] * math.sin(1.66) + v[2] * math.cos(1.66))
        g = empty(ctx.n('Gear' + tag), ctx.c, at=piv, parent=root, size=0.2); ctx.nodes['Gear' + tag] = g; lg = C.join(p, ctx.n('Leg' + tag)); G._set_origin(lg, piv); lg.parent = g; place(lg, piv, g); lg.data.set_sharp_from_angle(angle=math.radians(42)); ctx.nodes['Leg' + tag] = lg
        w = G.wheel(ctx, 'Wheel' + tag, axle, R, Wd, g); ctx.nodes['Wheel' + tag] = w; g['fold'] = fold; w['fold'] = [0.0, 0.0, 0.0]; ctx.gear[tag] = dict(pivot=piv, axle=axle, R=R, W=Wd, x=axle[0], z=axle[2])
        bpy.context.view_layer.update(); out = {}
        for o in (lg, w):
            for v in o.data.vertices: q = o.matrix_world @ v.co; u = np.add(turn((q.x - piv[0], q.z - piv[1], -q.y - piv[2])), piv); out[o.name] = max(out.get(o.name, -9), skin(u[0], u[2]) - u[1])
        print('FOLDED', tag, {k: round(v, 3) for k, v in out.items()}); assert max(out.values()) < 0.006, 'the folded wheel shows'
        # the dark openings, seen while the wheels are down (the game shrinks them away once they are up), laid on the skin
        if s: a = np.linspace(0.42, 1.47, 25); lim = lambda x: (0.03 + 0.10 * ss(0.86, 0.94, x), 0.47 - 0.10 * ss(0.86, 0.94, x)); at = (s * 0.9, skin(s * 0.9, 0.25), 0.25)
        else: a = np.linspace(-2.17, -1.30, 19); lim = lambda z: (-0.060 - 0.035 * ss(-1.90, -1.70, z), 0.060 + 0.035 * ss(-1.90, -1.70, z)); at = (0, skin(0, -1.8), -1.8)
        P = np.array([[(s * u, skin(s * u, v), v) if s else (v, skin(v, u), u) for v in np.linspace(*lim(u), 9 if s else 7)] for u in a]); P[..., 1] -= 0.004; V = P.reshape(-1, 3)
        o = make_mesh(ctx.n('Well' + tag), V, C.grid_faces(P.shape[0], P.shape[1]), ctx.c, uv=V[:, [0, 2]], zone=Z['cavity'], mats=[ctx.M['Trim']], origin=at, parent=root, smooth=False); up_facing(o, -1); ctx.nodes['Well' + tag] = o


# ---------------------------------------------------------------- the propeller, the lights
def build_prop(ctx):
    p = empty(ctx.n('Prop'), ctx.c, at=HUB, parent=ctx.root, size=0.3, kind='ARROWS'); ctx.nodes['Prop'] = p
    ctx.nodes['Blades'] = G.blade_mesh(ctx, 'Blades', PROP_R, 0.165, 0.10, 4, hub_r=0.10, origin=HUB, parent=p, zone=Z['blade'], pitch_p=2.6)
    ctx.nodes['Spinner'] = G.spinner(ctx, 'Spinner', HUB, N0 - 0.008, 0.50, SR, ctx.root, zone=Z['paint_white'])


def build_lights(ctx):
    M, nodes, body, root = ctx.M, ctx.nodes, ctx.nodes['Body'], ctx.root
    def lamp(nm, at, r, zone, f): o = lathe(ctx.n('body.l_' + nm), [(r * 1.05, -0.006), (r, 0.0), (r * 0.86, r * 0.45), (r * 0.5, r * 0.78), (0, r * 0.88)], ctx.c, seg=14, axis_o=at, axis_d=f, zone=Z[zone], mats=[M['Trim']], parent=body); recalc(o); nodes[nm] = empty(ctx.n(nm), ctx.c, at=at, parent=root, size=0.05)
    y = float(W.y(4.08))
    for tag, sd in (('L', -1), ('R', 1)): lamp('Nav' + tag, (sd * 4.085, y, 0.26), 0.022, 'lens_red' if sd < 0 else 'lens_green', (sd, 0, -0.35)); lamp('Strobe' + tag, (sd * 4.075, y, 0.38), 0.017, 'lens_clear', (sd, 0, 0.3))
    lamp('Beacon', (0, float(TOP(1.9)) - 0.003, 1.9), 0.024, 'lens_red', (0, 1, 0.3)); lamp('TailLight', (0, 1.416, 3.56), 0.016, 'lens_clear', (0, 0.6, 1))
    for nm, x in (('LandingLight', -2.4), ('TaxiLight', 2.4)): lamp(nm, (x, float(W.y(x)), float(W.le(x)) + 0.016), 0.030, 'landing_lens', (0, 0, -1))


# ---------------------------------------------------------------- the cockpit: the Loop Runner's, in this body
def build_cockpit(ctx):
    dy, dz = OFF[1], OFF[2]; low = lambda f: (lambda z: f(np.asarray(z) + dz) - dy)
    for k, v in dict(body_x=lambda y, z: body_x(y + dy, z + dz), half_ring=lambda z: half_ring(z + dz) - OFF, SILL=low(SILL), SW=lambda z: SW(np.asarray(z) + dz), CAN0=CAN0 - dz, CAN1=CAN1 - dz, STATIONS=STATIONS - dz).items(): setattr(L, k, v)
    L.build_cockpit(ctx); d = C.gv(*OFF)
    for o in ctx.nodes['Cockpit'].children: o.location += d
    # its upper tubes only as long as the opening (this nose is lower), and the pad over the panel, up to the canopy's foot
    ck, I = ctx.nodes['Cockpit'], [ctx.M['Interior']]
    for sd in (1, -1):
        bpy.data.objects.remove(bpy.data.objects[ctx.n(f'cockpit.lgup{sd}')], do_unlink=True)
        sweep(ctx.n(f'cockpit.lgup{sd}'), [(sd * (body_x(0.40, z) - 0.030), 0.40, z) for z in np.linspace(0.06, 1.16, 8)], ctx.c, radius=0.011, seg=8, zone=Z['int_tube'], mats=I, parent=ck)
    q = half_ring(CAN0)[ROW_SILL + 1:] * [0.985, 1, 1] - [0, 0.012, 0]; l = q[::-1][1:].copy(); l[:, 0] *= -1; arc = np.concatenate([q, l]); xs = np.clip(arc[:, 0], -0.345, 0.345)
    lip = np.stack([xs * 0.985, np.full(len(xs), 0.446), np.full(len(xs), 0.115)], 1); P = np.array([arc * (1 - t) + lip * t + np.outer(np.ones(len(xs)), [0, 0.020 * math.sin(math.pi * t), 0]) for t in np.linspace(0, 1, 6)])
    o = grid_mesh(ctx.n('cockpit.glare'), P, ctx.c, zone=Z['int_glare'], mats=I, parent=ck); face_to(o, (0, 0.9, 0.6)); sweep(ctx.n('cockpit.glarelip'), lip, ctx.c, radius=0.010, seg=8, zone=Z['int_leather'], mats=I, parent=ck)


L.EYE, L.ID = EYE, ID      # (for cabin_fit)


def build_name(ctx):
    L.body_x = body_x; L.build_name(ctx, 'Swift Runner', 0.175, 0.42)


def build():
    C.clear_coll(ID); ctx = Ctx(); B.mats(ctx)
    ctx.root = empty(ID, ctx.c, size=0.5); ctx.nodes['Body'] = empty(ctx.n('Body'), ctx.c, parent=ctx.root, size=0.3)
    build_body(ctx); build_name(ctx); build_wings(ctx); build_tail(ctx); build_gear(ctx); build_prop(ctx); build_lights(ctx); build_cockpit(ctx)
    bpy.context.view_layer.update(); return ctx
