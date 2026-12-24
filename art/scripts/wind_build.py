# Sky Runner aircraft: the Wind Runner, a motor glider for one. An original design: a pod of a body under one wide clear
# canopy, a thin boom behind it to a tail in the shape of a T, very long narrow wings that curve up at their ends, three
# faired wheels on short fixed legs, a small engine whose two blades fold back along the nose when it stops. The pilot sits
# over the wing's front edge and looks 14 degrees down over the nose. Built in the GAME frame (Y up, metres, nose to -Z,
# right wing +X). The seat, the panel, the stick and the levers are the Loop Runner's (loop_build.py), moved.
#   blender -b --python art/scripts/wind_main.py -- [build] [tex] [export] [view:dir]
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

ID = 'wind'
GROUND_M, GROUND_N = -1.08, -1.04       # the tyres' bottoms, legs at full reach (src/data/aircraft.js wind.body.at)
MAIN, NOSEZ = (1.10, 0.25), -1.75
RT, WT, RN, WN = 0.17, 0.11, 0.14, 0.09
OFF = np.array([0.0, 0.06, -0.85])      # this pilot sits so far from where the Loop Runner's does
EYE = np.array([0.0, 0.72, 0.95]) + OFF
HUB = np.array([0.0, -0.09, -2.44]); PROP_R = 0.90
SR = 0.140                              # the spinner's radius


class Ctx(L.Ctx):
    def __init__(self):
        self.id = ID; self.cfg = dict(engine='wind', paint=(0.88, 0.87, 0.82)); self.c = C.coll(ID); self.nodes = {}; self.gear = {}

    def n(self, name): return f'{ID}.{name}'


# ---------------------------------------------------------------- the body's lines
N0 = -2.30
KEEL = cr([(N0, -0.265), (-2.27, -0.295), (-2.18, -0.335), (-1.9, -0.415), (-1.2, -0.525), (-0.4, -0.555), (0.4, -0.525), (0.9, -0.42), (1.4, -0.245), (1.9, -0.105), (2.6, -0.005), (3.4, 0.05), (4.15, 0.125)])
WIDE = cr([(N0, -0.09), (-1.2, -0.10), (0.2, -0.04), (1.2, 0.06), (2.2, 0.13), (4.15, 0.19)])
HW = cr([(N0, 0.150), (-2.27, 0.178), (-2.18, 0.208), (-1.9, 0.268), (-1.6, 0.322), (-1.2, 0.382), (-0.65, 0.437), (0.0, 0.468), (0.35, 0.460), (0.8, 0.385), (1.4, 0.245), (2.0, 0.160), (2.8, 0.115), (4.15, 0.050)])
SILL = cr([(N0, -0.045), (-1.9, 0.035), (-1.6, 0.115), (-1.2, 0.235), (-0.9, 0.32), (-0.65, 0.385), (-0.35, 0.415), (0.0, 0.425), (0.55, 0.440), (0.95, 0.360), (1.4, 0.215), (1.9, 0.165), (2.6, 0.175), (4.15, 0.205)])
SW = cr([(N0, 0.144), (-2.27, 0.170), (-2.18, 0.199), (-1.9, 0.253), (-1.6, 0.300), (-1.2, 0.347), (-0.65, 0.380), (0.0, 0.410), (0.3, 0.400), (0.55, 0.362), (0.95, 0.290), (1.4, 0.225), (1.9, 0.168), (2.6, 0.1215), (4.15, 0.048)])
TOP = cr([(N0, 0.060), (-2.27, 0.085), (-2.18, 0.108), (-1.9, 0.178), (-1.6, 0.255), (-1.2, 0.355), (-0.9, 0.418), (-0.67, 0.468), (-0.60, 0.503), (-0.45, 0.660), (-0.23, 0.870), (0.01, 0.985), (0.25, 1.010), (0.55, 0.955), (0.95, 0.760), (1.4, 0.545), (1.9, 0.400), (2.6, 0.325), (4.15, 0.270)])
FULL = cr([(N0, 2.0), (-1.2, 2.1), (0.0, 2.25), (0.55, 2.1), (1.5, 2.0), (4.15, 2.0)])
CAN0, CAN1 = -0.65, 0.55
STATIONS = np.unique(np.concatenate([[N0, -2.295, -2.27, -2.24, -2.18, -2.08, -1.9, -1.7, -1.5, -1.3, -1.1, -0.92, -0.78, -0.70], np.linspace(CAN0, CAN1, 17), [0.59, 0.68, 0.80, 0.95, 1.12, 1.3, 1.5, 1.72, 1.95, 2.25, 2.6, 3.0, 3.4, 3.8, 4.05, 4.15]]))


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
    # the cooling air: one mouth under the spinner, its way out under the belly; one short exhaust beside that
    cx, cy, a, b, z0 = 0.0, -0.232, 0.080, 0.022, N0 - 0.010
    o = grid_mesh(ctx.n('body.hin_o'), np.array([ellipse(cx, cy, z, a + q, b + q) for z, q in ((z0 + 0.15, 0.012), (z0 + 0.08, 0.012), (z0 + 0.016, 0.009), (z0 + 0.004, 0.006), (z0, 0.0), (z0 + 0.006, -0.005))]), ctx.c, cv=True, zone=Z['paint'], mats=[M['Paint']], parent=body); recalc(o); o.data.set_sharp_from_angle(angle=math.radians(60))
    o = grid_mesh(ctx.n('body.in_o'), np.array([ellipse(cx, cy, z, a + r, b + r) for z, r in ((z0 + 0.006, -0.005), (z0 + 0.0085, -0.008), (z0 + 0.0095, -0.018))]), ctx.c, cv=True, zone=Z['cavity'], mats=[M['Trim']], parent=body); C.add_caps(o, False, True); face_to(o, (cx, cy, -3.0))
    P = np.array([[(x, body_low(x, z) - 0.040 * math.sin(math.pi * min(1, (z + 1.55) / 0.50)) ** 0.8 * (1 - (x / 0.13) ** 4) - 0.002, z) for x in np.linspace(-0.13, 0.13, 7)] for z in np.linspace(-1.55, -1.16, 7)]); o = grid_mesh(ctx.n('body.hinge_c'), P, ctx.c, zone=Z['paint'], mats=[M['Paint']], parent=body); up_facing(o, -1)
    q = P[-1]; o = make_mesh(ctx.n('body.in_c'), np.concatenate([q, [(x, body_low(x, -1.16), -1.16) for x, _, _ in q]]), C.grid_faces(2, 7), ctx.c, uv=np.zeros((14, 2)), zone=Z['cavity'], mats=[M['Trim']], parent=body); face_to(o, (0, -0.6, 5))
    p = np.array([(0.19, body_low(0.19, -1.45) + 0.03, -1.45), (0.20, body_low(0.20, -1.40) - 0.020, -1.40), (0.20, body_low(0.20, -1.30) - 0.038, -1.32), (0.20, body_low(0.20, -1.22) - 0.040, -1.20)])
    sweep(ctx.n('body.ex'), p, ctx.c, radius=0.020, seg=12, zone=Z['exhaust'], mats=[M['Trim']], parent=body); cylinder(ctx.n('body.exc'), ctx.c, p[-1], p[-1] + (p[-1] - p[-2]) * 0.03, 0.016, seg=10, zone=Z['cavity'], mats=[M['Trim']], parent=body)


# ---------------------------------------------------------------- the wings
class Slender(L.Wing):
    """a long narrow wing: tapered, thinner outwards, bent up in flight's way at its ends, swelling into the body at its root"""
    def __init__(s): super().__init__(-0.30, 0.80, lambda x: -0.415 + 0.040 * np.abs(x) + 0.0042 * np.abs(x) ** 2 + 0.16 * ss(7.45, 8.6, np.abs(x)), 8.35, 0.75, 0.15)
    def root(s, x): return 1 - ss(0.40, 0.68, np.abs(x))
    def le(s, x): return -0.30 + 0.050 * np.abs(x) + 0.30 * s.r(x) ** 2.4 - 0.20 * s.root(x)
    def te(s, x): return 0.80 - 0.027 * np.abs(x) + 0.03 * s.r(x) ** 2.0 + 0.22 * s.root(x)
    def rib(s, x, z0=-9, z1=9, n=14):
        le, te = float(s.le(x)), float(s.te(x)); c = te - le; u0, u1 = max(0, (z0 - le) / c), min(1, (z1 - le) / c); u = u0 + (u1 - u0) * C.cosine_spacing(n)
        yt, yc = C.naca(u, 0.150 - 0.0035 * abs(float(x)), 0.022); y0 = float(s.y(x)); yt = np.maximum(yt, 0.0016); lift = 0.05 * float(s.root(x)) * np.sin(np.pi * np.clip(u, 0, 1)) ** 0.7
        return np.concatenate([np.stack([y0 + (yc + yt) * c + lift, le + u * c], 1)[::-1], np.stack([y0 + (yc - yt) * c, le + u * c], 1)[1:]], 0)


W = Slender(); HF, HA = 0.585, 0.485        # the flaps' and the ailerons' hinges


def build_wings(ctx):
    M, body, root = ctx.M, ctx.nodes['Body'], ctx.root; flap, ail = (0.70, 4.20), (4.25, 7.40); fine = [0.05, 0.32, 0.40, 0.46, 0.52, 0.58, 0.64, 0.69]
    for tag, sd in (('R', 1), ('L', -1)):
        span(ctx, f'body.wlo{tag}', W, sd * np.concatenate([fine, np.linspace(1.0, 4.225, 9)]), -9, HF - 0.008, body, n=12)
        span(ctx, f'body.wroot{tag}', W, sd * np.array(fine), HF - 0.009, 9, body, n=7)
        span(ctx, f'body.wout{tag}', W, sd * np.linspace(4.225, 7.41, 11), -9, HA - 0.008, body, n=12)
        span(ctx, f'body.wtip{tag}', W, sd * tipx(W, 7.41), -9, 9, body, n=12, tip=True)
        for nm, (x0, x1), hz in (('Flap', flap, HF), ('Aileron', ail, HA)):
            xm = (x0 + x1) / 2; at = (sd * xm, (W.top(xm, hz) + W.bot(xm, hz)) / 2, hz); ctx.nodes[nm + tag] = span(ctx, nm + tag, W, sd * np.linspace(x0, x1, 11), hz, 9, root, at, n=6)
        # the air brake: a long narrow plate that stands up from the wing's back
        zs = np.linspace(0.24, 0.36, 3); P = np.array([[(sd * x, W.top(x, z) + 0.003, z) for z in zs] for x in np.linspace(2.30, 3.70, 7)]); s = grid_mesh(ctx.n('Spoiler' + tag), P, ctx.c, zone=Z['paint'], mats=[M['Paint']]); up_facing(s); solid(s, 0.005)
        at = np.array([sd * 3.0, W.top(3.0, 0.24) + 0.003, 0.24]); G._set_origin(s, at); s.parent = root; place(s, at, root); ctx.nodes['Spoiler' + tag] = s
        for x, hz in ((1.3, HF), (2.9, HF), (4.9, HA), (6.6, HA)): box(ctx.n(f'body.hinge{tag}{x}'), ctx.c, (0.016, 0.022, 0.13), at=(sd * x, W.bot(x, hz - 0.04) - 0.001, hz - 0.04), bevel=0.006, seg=1, zone=Z['paint'], mats=[M['Paint']], parent=body)


# ---------------------------------------------------------------- the tail
FIN_H, STAB_Y, STAB_H = 3.93, 1.545, 3.87
L.FIN_H, L.STAB_Y, L.STAB_H = FIN_H, STAB_Y, STAB_H
fle = L.fle = cr([(-0.05, 3.30), (0.15, 3.18), (0.30, 3.20), (0.45, 3.32), (0.80, 3.415), (1.20, 3.495), (1.56, 3.56)])
fte = L.fte = cr([(-0.05, 4.16), (0.30, 4.27), (0.80, 4.235), (1.20, 4.19), (1.56, 4.14)])
s_r = lambda x: np.clip((np.abs(x) - 1.10) / 0.50, 0, 1)
s_c0 = lambda x: 3.50 + 0.10 * np.abs(x) + 0.16 * s_r(x) ** 2.6
s_c1 = lambda x: 4.10 - 0.05 * np.abs(x) - 0.05 * s_r(x) ** 2.8


def build_tail(ctx):
    M, body, root = ctx.M, ctx.nodes['Body'], ctx.root
    L.closed(ctx, 'body.fin', [L.fin_ring(y, -9, FIN_H - 0.008) for y in np.concatenate([np.linspace(0.12, 0.45, 5), np.linspace(0.6, 1.545, 7)])], body)
    r = L.closed(ctx, 'Rudder', [L.fin_ring(y, FIN_H, 9, n=7) for y in np.linspace(0.03, 1.495, 12)]); at = (0, 0.8, FIN_H); G._set_origin(r, at); r.parent = root; place(r, at, root); ctx.nodes['Rudder'] = r
    def ring(x, a, n=8):
        le, te = float(s_c0(x)), float(s_c1(x)); c = te - le; u0, u1 = (0, (STAB_H - 0.008 - le) / c) if a == 0 else ((STAB_H - le) / c, 1); u = u0 + (u1 - u0) * C.cosine_spacing(n); q = math.sqrt(max(0.03, 1 - max(0, (abs(x) - 1.52) / 0.08) ** 2)); yt, _ = C.naca(u, 0.095); yt = np.maximum(yt, 0.0018) * q
        return np.concatenate([np.stack([np.full(n + 1, x), STAB_Y + yt[::-1] * c, le + u[::-1] * c], 1), np.stack([np.full(n, x), STAB_Y - yt[1:] * c, le + u[1:] * c], 1)], 0)
    xs = np.array([0.0, 0.10, 0.4, 0.7, 1.0, 1.2, 1.36, 1.46, 1.52, 1.555, 1.58, 1.595, 1.60])
    L.closed(ctx, 'body.stab', [ring(x, 0) for x in np.concatenate([-xs[::-1], xs[1:]])], body)
    parts = [L.closed(ctx, f'elev{sd}', [ring(sd * x, 1, 6) for x in np.concatenate([[0.0], xs[1:]])]) for sd in (1, -1)]
    e = C.join(parts, ctx.n('Elevator')); at = (0, STAB_Y, STAB_H); G._set_origin(e, at); e.parent = root; place(e, at, root); ctx.nodes['Elevator'] = e
    # where the fin carries the tailplane: a small drop; under the boom a skid
    sweep(ctx.n('body.fin_drop'), [(0, STAB_Y, z) for z in np.linspace(3.40, 3.86, 9)], ctx.c, rad_fn=lambda t: (0.046 * max(0.05, math.sin(math.pi * min(1, 0.02 + 0.62 * t ** 0.7))), 0.046 * max(0.05, math.sin(math.pi * min(1, 0.02 + 0.62 * t ** 0.7)))), up=(0, 1, 0), seg=14, zone=Z['paint'], mats=[M['Paint']], parent=body)
    P = [[(x, y, z) for x, y, z in ((0.012, 0.13, z0), (0.010, yb, z1), (-0.010, yb, z1), (-0.012, 0.13, z0))] for z0, z1, yb in ((3.50, 3.72, 0.00), (3.62, 3.80, -0.085), (3.95, 3.96, -0.105), (4.03, 4.02, -0.085))]; L.closed(ctx, 'body.fin_skid', P, body)


# ---------------------------------------------------------------- the wheels
def build_gear(ctx):
    M, root = [ctx.M['Parts']], ctx.root
    for tag, s in (('R', 1), ('L', -1), ('N', 0)):
        R, Wd = (RN, WN) if not s else (RT, WT); n = lambda k: ctx.n(k + tag)
        axle = np.array([s * MAIN[0], GROUND_M + R, MAIN[1]]) if s else np.array([0, GROUND_N + R, NOSEZ]); piv = np.array([s * MAIN[0], float(W.y(MAIN[0])), 0.21]) if s else np.array([0, float(KEEL(-1.70)) + 0.04, -1.70]); top = axle + [0, R * 0.95, 0]
        p = [sweep(n('l1'), [piv, piv + (top - piv) * 0.5, top], ctx.c, rad_fn=(lambda t: (0.021, 0.066 - 0.012 * t)) if s else (lambda t: (0.022, 0.046 - 0.008 * t)), seg=16, up=(0, 0, 1), zone=Z['paint_white'], mats=M), cylinder(n('l5'), ctx.c, axle - [0.06, 0, 0], axle + [0.06, 0, 0], 0.012, seg=10, zone=Z['steel'], mats=M)]
        q = L.spat(ctx, 'spat' + tag, axle, R, Wd); p += q
        for v in q[1].data.vertices: v.co.x, v.co.y, v.co.z = axle[0] + (v.co.x - axle[0]) * 0.80, -axle[2] + (v.co.y + axle[2]) * 0.86, v.co.z + 0.002
        g = empty(ctx.n('Gear' + tag), ctx.c, at=piv, parent=root, size=0.2); ctx.nodes['Gear' + tag] = g
        lg = C.join(p, ctx.n('Leg' + tag)); G._set_origin(lg, piv); lg.parent = g; place(lg, piv, g); lg.data.set_sharp_from_angle(angle=math.radians(42)); ctx.nodes['Leg' + tag] = lg
        w = G.wheel(ctx, 'Wheel' + tag, axle, R, Wd, g); ctx.nodes['Wheel' + tag] = w; ctx.gear[tag] = dict(pivot=piv, axle=axle, R=R, W=Wd, x=axle[0], z=axle[2])


# ---------------------------------------------------------------- the propeller, the lights
def build_prop(ctx):
    """two blades, each with a hinge of its own in the spinner's edge: `fold` (an axis, its length the whole turn) lays them back along the nose"""
    p = empty(ctx.n('Prop'), ctx.c, at=HUB, parent=ctx.root, size=0.3, kind='ARROWS'); ctx.nodes['Prop'] = p; hx = 0.120
    clear = lambda a: min(hx + r * math.cos(a) - max(body_x(HUB[1] + e, HUB[2] + r * math.sin(a)) for e in (-0.06, 0.0, 0.06)) for r in np.linspace(0.15, PROP_R - hx, 24) if HUB[2] + r * math.sin(a) > N0)
    ang = max(a for a in np.arange(0.8, 1.5, 0.01) if clear(a) > 0.028); print('BLADES fold', round(math.degrees(ang), 1), 'degrees')
    for nm, sd in (('Blades', 1), ('Blades2', -1)):
        o = G.blade_mesh(ctx, nm, PROP_R, 0.125, 0.0, 1, origin=HUB, parent=p, zone=Z['blade'], pitch_p=1.1, nst=20)
        for v in o.data.vertices: v.co.x, v.co.z = v.co.z, -v.co.x      # (made upright: laid level, its tip out to the right)
        if sd < 0:
            for v in o.data.vertices: v.co.x, v.co.z = -v.co.x, -v.co.z
        at = HUB + [sd * hx, 0, 0]; G._set_origin(o, at); place(o, at, p); o['fold'] = [0.0, -sd * float(ang), 0.0]; ctx.nodes[nm] = o
    ctx.nodes['Spinner'] = G.spinner(ctx, 'Spinner', HUB, N0 - 0.008, 0.34, SR, ctx.root, zone=Z['paint_white'])


def build_lights(ctx):
    M, nodes, body, root = ctx.M, ctx.nodes, ctx.nodes['Body'], ctx.root
    def lamp(nm, at, r, zone, f): o = lathe(ctx.n('body.l_' + nm), [(r * 1.05, -0.006), (r, 0.0), (r * 0.86, r * 0.45), (r * 0.5, r * 0.78), (0, r * 0.88)], ctx.c, seg=14, axis_o=at, axis_d=f, zone=Z[zone], mats=[M['Trim']], parent=body); recalc(o); nodes[nm] = empty(ctx.n(nm), ctx.c, at=at, parent=root, size=0.05)
    y = float(W.y(8.33))
    for tag, sd in (('L', -1), ('R', 1)): lamp('Nav' + tag, (sd * 8.335, y, 0.50), 0.018, 'lens_red' if sd < 0 else 'lens_green', (sd, 0, -0.35)); lamp('Strobe' + tag, (sd * 8.33, y, 0.56), 0.014, 'lens_clear', (sd, 0, 0.3))
    lamp('Beacon', (0, float(TOP(1.6)) - 0.003, 1.6), 0.022, 'lens_red', (0, 1, 0.3)); lamp('TailLight', (0, 0.9, float(fte(0.9)) - 0.004), 0.013, 'lens_clear', (0, 0, 1))
    for nm, x in (('LandingLight', -1.7), ('TaxiLight', 1.7)): lamp(nm, (x, float(W.y(x)), float(W.le(x)) + 0.014), 0.028, 'landing_lens', (0, 0, -1))


# ---------------------------------------------------------------- the cockpit: the Loop Runner's, in this body
def build_cockpit(ctx):
    dy, dz = OFF[1], OFF[2]; low = lambda f: (lambda z: f(np.asarray(z) + dz) - dy)
    for k, v in dict(body_x=lambda y, z: body_x(y + dy, z + dz), half_ring=lambda z: half_ring(z + dz) - OFF, SILL=low(SILL), SW=lambda z: SW(np.asarray(z) + dz), CAN0=CAN0 - dz, CAN1=CAN1 - dz, STATIONS=STATIONS - dz).items(): setattr(L, k, v)
    L.build_cockpit(ctx); d = C.gv(*OFF)
    for o in ctx.nodes['Cockpit'].children: o.location += d
    # its upper tubes only as long as the opening (this sill is lower), and the pad over the panel, up to the canopy's foot
    ck, I = ctx.nodes['Cockpit'], [ctx.M['Interior']]
    for sd in (1, -1):
        bpy.data.objects.remove(bpy.data.objects[ctx.n(f'cockpit.lgup{sd}')], do_unlink=True)
        sweep(ctx.n(f'cockpit.lgup{sd}'), [(sd * (body_x(0.36, z) - 0.030), 0.36, z) for z in np.linspace(-0.59, 0.51, 8)], ctx.c, radius=0.011, seg=8, zone=Z['int_tube'], mats=I, parent=ck)
    q = half_ring(CAN0)[ROW_SILL + 1:] * [0.985, 1, 1] - [0, 0.012, 0]; l = q[::-1][1:].copy(); l[:, 0] *= -1; arc = np.concatenate([q, l]); xs = np.clip(arc[:, 0], -0.345, 0.345)
    lip = np.stack([xs * 0.985, np.full(len(xs), 0.426), np.full(len(xs), -0.535)], 1); P = np.array([arc * (1 - t) + lip * t + np.outer(np.ones(len(xs)), [0, 0.020 * math.sin(math.pi * t), 0]) for t in np.linspace(0, 1, 6)])
    o = grid_mesh(ctx.n('cockpit.glare'), P, ctx.c, zone=Z['int_glare'], mats=I, parent=ck); face_to(o, (0, 0.9, -0.1)); sweep(ctx.n('cockpit.glarelip'), lip, ctx.c, radius=0.010, seg=8, zone=Z['int_leather'], mats=I, parent=ck)


L.EYE, L.ID = EYE, ID      # (for cabin_fit)


def build_name(ctx):
    L.body_x = body_x; L.build_name(ctx, 'Wind Runner', 0.13, -1.02)


def build():
    C.clear_coll(ID); ctx = Ctx(); B.mats(ctx)
    ctx.root = empty(ID, ctx.c, size=0.5); ctx.nodes['Body'] = empty(ctx.n('Body'), ctx.c, parent=ctx.root, size=0.3)
    build_body(ctx); build_name(ctx); build_wings(ctx); build_tail(ctx); build_gear(ctx); build_prop(ctx); build_lights(ctx); build_cockpit(ctx)
    bpy.context.view_layer.update(); return ctx
