# Sky Runner aircraft: the Loop Runner, a small open aerobatic biplane for one. An original design: a round-backed body with
# a short closed cowl, two wings of nearly one size joined by a pair of struts a side, a fairing behind the pilot's head that
# runs into a rounded fin, three faired wheels on fixed legs. Nothing stands in the view ahead: the windscreen ends below the
# line of sight and the upper wing begins 22 degrees above it. Built in the GAME frame (Y up, metres, nose to -Z, right
# wing +X) with the shared helpers of the other aircraft.
#   blender -b --python art/scripts/loop_main.py -- [build] [tex] [export] [view:dir]
import math
import numpy as np
import bpy, bmesh
import sr_common as C
from sr_common import make_mesh, grid_mesh, empty, place, sweep, lathe, box, cylinder
import sr_build as B
from sr_build import Z
Z['int_red'] = 60      # (the air brake's knob, as in the Jet Runner)
Z['int_tube'] = 61     # (the frame of steel tubes inside)
import sr_gear as G
import sr_wing as SW_
from amphibian_build import cr, flat, clean, recalc, loose, solid, up_facing, face_to, rx

ID = 'loop'
GROUND_M, GROUND_N = -1.35, -1.31       # the tyres' bottoms, legs at full reach (src/data/aircraft.js loop.body.at)
MAIN, NOSEZ = (0.85, 0.12), -1.55
RT, WT, RN, WN = 0.19, 0.12, 0.16, 0.10
EYE = np.array([0.0, 0.72, 0.95])       # a 180 cm pilot's
HUB = np.array([0.0, 0.02, -2.0]); PROP_R = 0.92


class Ctx:
    def __init__(self):
        self.id = ID; self.cfg = dict(engine='loop', paint=(0.48, 0.02, 0.014)); self.c = C.coll(ID); self.nodes = {}; self.gear = {}

    def n(self, name):
        return f'{ID}.{name}'


def ss(a, b, x):
    t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


# ---------------------------------------------------------------- the body's lines
KEEL = cr([(-1.93, -0.13), (-1.90, -0.24), (-1.84, -0.33), (-1.72, -0.42), (-1.35, -0.55), (-0.6, -0.635), (0.4, -0.635), (1.0, -0.565), (1.4, -0.47), (2.0, -0.295), (2.5, -0.145), (3.13, 0.035)])
WIDE = cr([(-1.93, 0.02), (-1.2, -0.05), (0.0, -0.08), (1.0, -0.06), (2.0, 0.05), (3.13, 0.12)])
HW = cr([(-1.93, 0.16), (-1.90, 0.24), (-1.84, 0.30), (-1.72, 0.348), (-1.5, 0.385), (-1.12, 0.41), (-0.6, 0.42), (0.4, 0.42), (0.9, 0.412), (1.4, 0.375), (2.0, 0.282), (2.5, 0.185), (2.85, 0.112), (3.13, 0.045)])
SILL = cr([(-1.93, 0.075), (-1.84, 0.115), (-1.5, 0.16), (-1.0, 0.215), (-0.3, 0.30), (0.3, 0.385), (0.6, 0.395), (1.0, 0.395), (1.38, 0.42), (1.8, 0.36), (2.4, 0.265), (3.13, 0.17)])
SW = cr([(-1.93, 0.13), (-1.90, 0.20), (-1.84, 0.255), (-1.72, 0.30), (-1.5, 0.325), (-1.0, 0.345), (-0.3, 0.34), (0.4, 0.33), (1.0, 0.325), (1.38, 0.30), (2.0, 0.205), (2.5, 0.125), (3.13, 0.035)])
TOP = cr([(-1.93, 0.15), (-1.90, 0.20), (-1.84, 0.232), (-1.72, 0.258), (-1.5, 0.287), (-1.0, 0.345), (-0.3, 0.405), (0.2, 0.448), (0.31, 0.45), (0.5, 0.42), (1.2, 0.42), (1.35, 0.752), (1.44, 0.752), (1.8, 0.685), (2.2, 0.545), (2.6, 0.40), (3.13, 0.25)])
FULL = cr([(-1.93, 2.0), (-1.0, 2.15), (0.3, 2.2), (1.38, 1.85), (2.2, 1.95), (3.13, 2.0)])
NB, NS, NU = 12, 5, 12
ROW_SILL = NB + NS - 1
NROW = NB + NS + NU - 1
CAN0, CAN1 = 0.32, 1.38
STATIONS = np.unique(np.concatenate([[-1.93, -1.92, -1.90, -1.87, -1.84, -1.78, -1.72, -1.62, -1.5, -1.32, -1.14, -1.10, -0.9, -0.65, -0.4, -0.15, 0.05, 0.2], np.linspace(CAN0, CAN1, 13), [1.42, 1.5, 1.62, 1.78, 1.95, 2.12, 2.3, 2.5, 2.7, 2.9, 3.05, 3.13]]))


def warp(z, s):
    """the cockpit's front edge runs forward to the middle"""
    return -0.09 * s ** 1.5 * math.exp(-((z - CAN0) / 0.16) ** 2)


def half_ring(z):
    """the right half of the section at station z, keel to top"""
    K, Y, W, S, WS, n = (float(f(z)) for f in (KEEL, WIDE, HW, SILL, SW, FULL)); P = []; e = 2 / 2.25
    for a in np.linspace(0, math.pi / 2, NB):
        P.append((W * math.sin(a) ** e, Y - (Y - K) * max(0.0, math.cos(a)) ** e, z))
    for t in np.linspace(0, 1, NS + 1)[1:]:
        P.append((W + (WS - W) * t ** 1.8, Y + (S - Y) * t, z))
    for a in np.linspace(0, math.pi / 2, NU)[1:]:
        s, c = math.sin(a), max(0.0, math.cos(a)); zz = z + warp(z, s)
        S2 = S + (float(SILL(zz)) - S) * s; W2 = WS + (float(SW(zz)) - WS) * s
        P.append((W2 * c ** (2 / n), S2 + (float(TOP(zz)) - S2) * s ** (2 / n), zz))
    return np.array(P)


def body_x(y, z):
    h = half_ring(z)[:ROW_SILL + 1]; return float(np.interp(y, h[:, 1], h[:, 0]))


def body_y(x, z):
    """the height of the body's upper surface at x"""
    h = half_ring(z)[ROW_SILL - NS + 1:][::-1]; return float(np.interp(abs(x), h[:, 0], h[:, 1]))


def full(P):
    L = P[1:-1].copy(); L[:, 0] *= -1; return np.concatenate([P[::-1], L], 0)


def ellipse(cx, cy, z, a, b, n=22):
    th = np.linspace(0, 2 * np.pi, n, endpoint=False); return np.stack([cx + a * np.cos(th), cy + b * np.sin(th), np.full(n, z)], 1)


def build_body(ctx):
    M, body = ctx.M, ctx.nodes['Body']
    R = np.array([full(half_ring(z)) for z in STATIONS]); n = R.shape[1]; half = NROW
    row = np.concatenate([np.arange(half)[::-1], np.arange(1, half - 1)]); low = np.minimum(row, np.roll(row, -1))
    V = R.reshape(-1, 3); F = []
    for i in range(len(STATIONS) - 1):
        cz = (STATIONS[i] + STATIONS[i + 1]) / 2
        for j in range(n):
            if not (low[j] >= ROW_SILL and CAN0 < cz < CAN1): F.append((i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j))
    c0, c1 = len(V), len(V) + 1; last = (len(STATIONS) - 1) * n; V = np.concatenate([V, [V[:n].mean(0)], [V[last:last + n].mean(0)]], 0)
    F += [((j + 1) % n, j, c0) for j in range(n)] + [(last + j, last + (j + 1) % n, c1) for j in range(n)]
    h = make_mesh(ctx.n('body.hull'), V, F, ctx.c, uv=V[:, :2], zone=Z['paint'], mats=[M['Paint']], parent=body, weld=2e-4)
    loose(h); clean(h); h.data.set_sharp_from_angle(angle=math.radians(38))
    # the cooling air: two cheeks beside the spinner, and a small mouth for the oil cooler below
    for nm, cx, cy, a, b, z0 in (('r', 0.222, -0.030, 0.078, 0.036, -1.925), ('l', -0.222, -0.030, 0.078, 0.036, -1.925), ('o', 0.0, -0.275, 0.115, 0.030, -1.920)):
        rows = [ellipse(cx, cy, z, a + g, b + g) for z, g in ((-1.70, 0.016), (-1.82, 0.016), (z0 + 0.018, 0.010), (z0 + 0.004, 0.007), (z0, 0.0), (z0 + 0.006, -0.006))]
        o = grid_mesh(ctx.n('body.hin_' + nm), np.array(rows), ctx.c, cv=True, zone=Z['paint'], mats=[M['Paint']], parent=body); recalc(o); o.data.set_sharp_from_angle(angle=math.radians(60))
        q = np.array([ellipse(cx, cy, z, a + g, b + g) for z, g in ((z0 + 0.006, -0.006), (z0 + 0.05, -0.012), (z0 + 0.055, -0.030 if nm != 'o' else -0.026))])
        o = grid_mesh(ctx.n('body.in_' + nm), q, ctx.c, cv=True, zone=Z['cavity'], mats=[M['Trim']], parent=body); C.add_caps(o, False, True); face_to(o, (cx, cy, -2.3))
        for k in (-1, 0, 1) if nm != 'o' else (-2, -1, 0, 1, 2):      # the cooler's fins
            box(ctx.n(f'body.fn_{nm}{k}'), ctx.c, (0.005, 0.050, 0.03) if nm != 'o' else (0.005, 0.042, 0.03), at=(cx + k * 0.036, cy, z0 + 0.042), zone=Z['steel'], mats=[M['Trim']], parent=body)
    # two short exhausts a side under the cowl
    for sd in (1, -1):
        for k, z in enumerate((-1.36, -1.22)):
            p = np.array([(sd * 0.30, -0.42, z - 0.06), (sd * 0.355, -0.49, z), (sd * 0.375, -0.545, z + 0.09), (sd * 0.38, -0.575, z + 0.20)])
            sweep(ctx.n(f'body.ex{sd}{k}'), p, ctx.c, radius=0.027, seg=14, zone=Z['exhaust'], mats=[M['Trim']], parent=body)
            cylinder(ctx.n(f'body.exc{sd}{k}'), ctx.c, p[-1], p[-1] + (p[-1] - p[-2]) * 0.03, 0.022, seg=12, zone=Z['cavity'], mats=[M['Trim']], parent=body)
        # a step below the cockpit, over the wing's root
        box(ctx.n(f'body.step{sd}'), ctx.c, (0.13, 0.014, 0.12), at=(sd * (body_x(-0.16, 1.05) + 0.045), -0.16, 1.05), bevel=0.006, seg=2, zone=Z['black_plastic'], mats=[M['Trim']], parent=body)
    # the windscreen: one low bent pane without a frame, its top below the line of sight
    P = []; A = np.linspace(-1, 1, 25) * math.pi / 2 * 0.985
    foot = np.array([(0.332 * math.copysign(abs(math.sin(a)) ** 0.5, a), 0, 0.60 - 0.385 * max(0, math.cos(a)) ** 0.5) for a in np.sign(A) * np.abs(A / A[-1]) ** 1.15 * A[-1]]); foot[:, 1] = [body_y(x, z) - 0.004 if z < 0.30 else float(SILL(z)) + 0.016 for x, _, z in foot]
    for t in np.linspace(0, 1, 7):
        P.append([(f[0] * (1 - 0.10 * t), f[1] + (0.022 + 0.150 * max(0, math.cos(a)) ** 0.75) * t, f[2] + (0.03 + 0.12 * math.cos(a)) * t * (0.75 + 0.25 * t)) for f, a in zip(foot, A)])
    P = np.array(P); assert P[..., 1].max() < 0.625, P[..., 1].max()
    g = grid_mesh(ctx.n('Glass'), P, ctx.c, zone=Z['glass'], mats=[M['Glass']], parent=ctx.root); solid(g, 0.004); recalc(g); ctx.nodes['Glass'] = g
    sweep(ctx.n('body.wsfoot'), foot + [0, 0.004, -0.002], ctx.c, rad_fn=lambda t: (0.007, 0.010), section=flat(), zone=Z['rubber'], mats=[M['Trim']], parent=body)
    for k in range(3, 23, 4): cylinder(ctx.n(f'body.wsb{k}'), ctx.c, foot[k] + [0, 0.010, 0], foot[k] + [0, 0.0165, 0], 0.0065, seg=6, zone=Z['steel'], mats=[M['Trim']], parent=body)


# ---------------------------------------------------------------- the wings
class Wing:
    """a wing by its outline: front and back edge, height, half span, thickness"""
    def __init__(s, z0, z1, y, half, round_, thick, cut=0.0):
        s.z0, s.z1, s.y, s.half, s.rnd, s.thick, s.cut = z0, z1, y, half, round_, thick, cut
    def r(s, x): return np.clip((np.abs(x) - (s.half - s.rnd)) / s.rnd, 0, 1)
    def le(s, x): return s.z0 + 0.36 * s.r(x) ** 2.6
    def te(s, x): return s.z1 - 0.20 * s.r(x) ** 2.6 - s.cut * (1 - ss(0.30, 0.52, np.abs(x)))
    def rib(s, x, z0=-9, z1=9, n=14):
        le, te = float(s.le(x)), float(s.te(x)); c = te - le; u0, u1 = max(0, (z0 - le) / c), min(1, (z1 - le) / c); u = u0 + (u1 - u0) * C.cosine_spacing(n)
        yt, yc = C.naca(u, s.thick * (s.z1 - s.z0) / c, 0.012); y0 = float(s.y(x)); yt = np.maximum(yt, 0.0018)
        return np.concatenate([np.stack([y0 + (yc + yt) * c, le + u * c], 1)[::-1], np.stack([y0 + (yc - yt) * c, le + u * c], 1)[1:]], 0)
    def top(s, x, z): r = s.rib(x)[:15][::-1]; return float(np.interp(z, r[:, 1], r[:, 0]))
    def bot(s, x, z): r = s.rib(x)[14:]; return float(np.interp(z, r[:, 1], r[:, 0]))


UP = Wing(-0.75, 0.30, lambda x: 1.42, 3.30, 0.62, 0.12, cut=0.22)
LO = Wing(-0.20, 0.85, lambda x: -0.50 + 0.046 * np.abs(x), 3.05, 0.42, 0.12)
HINGE_Z = 0.60


def span(ctx, name, w, xs, z0, z1, parent, origin=(0, 0, 0), n=14, tip=False):
    P = []
    for x in xs:
        r = w.rib(x, z0, z1, n); k = 1.0
        if tip:      # the last hand's width rounds off in thickness
            k = math.sqrt(max(0.02, 1 - max(0, (abs(x) - (w.half - 0.09)) / 0.09) ** 2)); y0 = float(w.y(x)); r[:, 0] = y0 + (r[:, 0] - y0) * k
        P.append([(x, y, z) for y, z in r])
    P = np.array(P); P = np.concatenate([P, P[:, :1]], 1)
    o = grid_mesh(ctx.n(name), P, ctx.c, zone=Z['paint'], mats=[ctx.M['Paint']], weld=1e-5); C.add_caps(o, True, True); recalc(o); o.data.set_sharp_from_angle(angle=math.radians(40))
    G._set_origin(o, origin); o.parent = parent; place(o, origin, parent); return o


def tipx(w, x0): return np.concatenate([np.linspace(x0, w.half - 0.12, 7), w.half - np.array([0.085, 0.055, 0.032, 0.015, 0.004, 0.0])])


def strut(ctx, name, a, b, chord, thick):
    return SW_.strut_mesh(ctx, 'body.' + name, a, b, chord, thick, n=7, zone=Z['paint_white'], mat='Trim')


def wire(ctx, name, a, b, r=0.0042):
    a, b = np.asarray(a, float), np.asarray(b, float); d = (b - a) / np.linalg.norm(b - a); body = ctx.nodes['Body']; M = [ctx.M['Trim']]
    cylinder(ctx.n('body.' + name), ctx.c, a, b, r, seg=5, zone=Z['steel'], mats=M, parent=body)
    for k, (p, s) in enumerate(((a, 1), (b, -1))): cylinder(ctx.n(f'body.{name}e{k}'), ctx.c, p, p + s * d * 0.075, r * 1.9, seg=6, zone=Z['steel'], mats=M, parent=body)


def build_wings(ctx):
    M, body, root = ctx.M, ctx.nodes['Body'], ctx.root; flap, ail = (0.56, 1.56), (1.60, 2.62)
    half = np.concatenate([[0, 0.15, 0.28, 0.34, 0.40, 0.46, 0.53], np.linspace(0.7, UP.half - UP.rnd, 9), tipx(UP, UP.half - UP.rnd)[1:]])
    span(ctx, 'body.wup', UP, np.concatenate([-half[::-1], half[1:]]), -9, 9, body, tip=True)
    for tag, sd in (('R', 1), ('L', -1)):
        span(ctx, f'body.wlo{tag}', LO, sd * np.linspace(0.16, 2.63, 14), -9, HINGE_Z - 0.010, body)
        span(ctx, f'body.wroot{tag}', LO, sd * np.linspace(0.16, 0.55, 4), HINGE_Z - 0.011, 9, body, n=7)
        span(ctx, f'body.wtip{tag}', LO, sd * tipx(LO, 2.63), -9, 9, body, tip=True)
        for nm, (x0, x1) in (('Flap', flap), ('Aileron', ail)):
            xm = (x0 + x1) / 2; at = (sd * xm, (LO.top(xm, HINGE_Z) + LO.bot(xm, HINGE_Z)) / 2, HINGE_Z)
            ctx.nodes[nm + tag] = span(ctx, nm + tag, LO, sd * np.linspace(x0, x1, 7), HINGE_Z, 9, root, at, n=7)
        # the air brake: a plate on the lower wing's back
        zs = np.linspace(0.30, 0.50, 4); P = np.array([[(sd * x, LO.top(x, z) + 0.004, z) for z in zs] for x in np.linspace(0.85, 1.75, 5)]); s = grid_mesh(ctx.n('Spoiler' + tag), P, ctx.c, zone=Z['paint'], mats=[M['Paint']]); up_facing(s); solid(s, 0.006)
        at = np.array([sd * 1.30, LO.top(1.30, 0.30) + 0.004, 0.30]); G._set_origin(s, at); s.parent = root; place(s, at, root); ctx.nodes['Spoiler' + tag] = s
        for x in (0.75, 1.40, 1.80, 2.45): box(ctx.n(f'body.hinge{tag}{x}'), ctx.c, (0.020, 0.035, 0.20), at=(sd * x, LO.bot(x, 0.56) - 0.004, 0.56), bevel=0.008, seg=2, zone=Z['paint'], mats=[M['Paint']], parent=body)
        # the struts between the wings, one pair a side, and the four that carry the upper wing over the body
        pair = ((-0.46, 0.00), (0.06, 0.48))
        for k, (zu, zl) in enumerate(pair):
            a, b = (sd * 2.25, LO.top(2.25, zl) - 0.015, zl), (sd * 2.35, UP.bot(2.35, zu) + 0.015, zu); strut(ctx, f'st{tag}{k}', a, b, 0.115, 0.036)
            for nm, p, w, up in (('a', a, LO, 1), ('b', b, UP, -1)):       # a small cuff at each foot
                y = (w.top if up > 0 else w.bot)(abs(p[0]), p[2]); box(ctx.n(f'body.cuff{tag}{k}{nm}'), ctx.c, (0.062, 0.022, 0.155), at=(p[0], y + up * 0.006, p[2]), bevel=0.010, seg=2, zone=Z['alu'], mats=[M['Trim']], parent=body)
        for k, (zu, zl) in enumerate(((-0.52, -0.46), (0.02, 0.10))):
            strut(ctx, f'cab{tag}{k}', (sd * 0.27, body_y(0.27, zl) - 0.02, zl), (sd * 0.45, UP.bot(0.45, zu) + 0.015, zu), 0.046, 0.020)
        # the wires: two that carry the lift, two that carry the weight
        lo = lambda z: (sd * (body_x(-0.40, z) - 0.01), -0.40, z)
        wire(ctx, f'wf{tag}0', lo(-0.02), (sd * 2.30, UP.bot(2.3, -0.42), -0.42)); wire(ctx, f'wf{tag}1', lo(0.46), (sd * 2.30, UP.bot(2.3, 0.02), 0.02))
        wire(ctx, f'wl{tag}0', (sd * 0.50, UP.bot(0.5, -0.50), -0.50), (sd * 2.19, LO.top(2.19, 0.03), 0.03)); wire(ctx, f'wl{tag}1', (sd * 0.50, UP.bot(0.5, 0.0), 0.0), (sd * 2.19, LO.top(2.19, 0.44), 0.44))
    x = 2.70; y = LO.bot(x, 0.0); sweep(ctx.n('body.pitot'), [(-x, y, 0.0), (-x, y - 0.075, -0.05), (-x, y - 0.075, -0.42)], ctx.c, radius=0.007, seg=8, zone=Z['steel'], mats=[M['Trim']], parent=body)


# ---------------------------------------------------------------- the tail
FIN_H, STAB_Y, STAB_H = 3.15, 0.20, 3.18
fle = cr([(0.0, 2.30), (0.25, 2.22), (0.42, 2.36), (0.70, 2.565), (0.95, 2.735), (1.08, 2.85), (1.16, 2.955), (1.20, 3.06)])
fte = cr([(0.0, 3.44), (0.35, 3.53), (0.70, 3.555), (0.95, 3.53), (1.08, 3.47), (1.16, 3.385), (1.20, 3.28)])


def fin_ring(y, z0, z1, n=10, k=1.0):
    le, te = float(fle(y)), float(fte(y)); c = te - le; a, b = max(0, (z0 - le) / c), min(1, (z1 - le) / c); u = a + (b - a) * C.cosine_spacing(n)
    yt, _ = C.naca(u, 0.088 * min(1, 1.1 / c)); yt = np.maximum(yt, 0.0022); x, z = yt * c * k, le + u * c
    return np.concatenate([np.stack([x[::-1], np.full(n + 1, y), z[::-1]], 1), np.stack([-x[1:], np.full(n, y), z[1:]], 1)], 0)


s_r = lambda x: np.clip((np.abs(x) - 0.85) / 0.50, 0, 1)
s_c0 = lambda x: 2.60 + 0.10 * np.abs(x) + 0.34 * s_r(x) ** 2.6
s_c1 = lambda x: 3.62 - 0.24 * s_r(x) ** 2.8


def stab_ring(x, a, n=8):
    le, te = float(s_c0(x)), float(s_c1(x)); c = te - le; u0, u1 = (0, (STAB_H - 0.010 - le) / c) if a == 0 else ((STAB_H - le) / c, 1); u = u0 + (u1 - u0) * C.cosine_spacing(n)
    k = math.sqrt(max(0.03, 1 - max(0, (abs(x) - 1.27) / 0.08) ** 2)); yt, _ = C.naca(u, 0.075); yt = np.maximum(yt, 0.002) * k
    return np.concatenate([np.stack([np.full(n + 1, x), STAB_Y + yt[::-1] * c, le + u[::-1] * c], 1), np.stack([np.full(n, x), STAB_Y - yt[1:] * c, le + u[1:] * c], 1)], 0)


def closed(ctx, name, P, parent=None):
    P = np.array(P); P = np.concatenate([P, P[:, :1]], 1); o = grid_mesh(ctx.n(name), P, ctx.c, zone=Z['paint'], mats=[ctx.M['Paint']], parent=parent, weld=1e-5); C.add_caps(o, True, True); recalc(o); o.data.set_sharp_from_angle(angle=math.radians(40)); return o


def build_tail(ctx):
    M, body, root = ctx.M, ctx.nodes['Body'], ctx.root; ys = np.concatenate([np.linspace(0.18, 0.95, 9), [1.02, 1.08, 1.125, 1.16, 1.185, 1.2]]); k = lambda y: math.sqrt(max(0.03, 1 - max(0, (y - 1.10) / 0.10) ** 2))
    closed(ctx, 'body.fin', [fin_ring(y, -9, FIN_H - 0.010, k=k(y)) for y in ys], body)
    yr = np.concatenate([np.linspace(0.06, 0.95, 9), ys[9:]]); r = closed(ctx, 'Rudder', [fin_ring(y, FIN_H, 9, n=7, k=k(y)) for y in yr]); at = (0, 0.6, FIN_H); G._set_origin(r, at); r.parent = root; place(r, at, root); ctx.nodes['Rudder'] = r
    xs = np.array([0.0, 0.18, 0.4, 0.65, 0.85, 1.0, 1.12, 1.21, 1.27, 1.305, 1.33, 1.345, 1.35])
    closed(ctx, 'body.stab', [stab_ring(x, 0) for x in np.concatenate([-xs[::-1], xs[1:]])], body)
    parts = [closed(ctx, f'elev{sd}', [stab_ring(sd * x, 1, 7) for x in np.concatenate([[0.17], xs[2:]])]) for sd in (1, -1)] + [cylinder(ctx.n('elevtube'), ctx.c, (-0.2, STAB_Y, STAB_H + 0.012), (0.2, STAB_Y, STAB_H + 0.012), 0.011, seg=8, zone=Z['paint'], mats=[M['Paint']])]
    e = C.join(parts, ctx.n('Elevator')); at = (0, STAB_Y, STAB_H); G._set_origin(e, at); e.parent = root; place(e, at, root); ctx.nodes['Elevator'] = e
    for sd in (1, -1):
        wire(ctx, f'wt{sd}0', (sd * 0.025, 0.86, 2.98), (sd * 0.98, STAB_Y + 0.03, 3.02), 0.0036); wire(ctx, f'wt{sd}1', (sd * (body_x(-0.02, 2.95) - 0.004), -0.02, 2.95), (sd * 0.98, STAB_Y - 0.03, 3.02), 0.0036)


# ---------------------------------------------------------------- the wheels
def spat(ctx, name, axle, R, W):
    """a wheel's fairing: a drop that stops short of the ground, its underside dark round the tyre"""
    k = R / 0.19; Hw = cr([(-0.33, 0.012), (-0.30, 0.045), (-0.20, 0.083), (-0.05, 0.100), (0.10, 0.098), (0.28, 0.066), (0.45, 0.026), (0.54, 0.008)]); T = cr([(-0.33, 0.045), (-0.30, 0.095), (-0.20, 0.180), (-0.05, 0.238), (0.10, 0.225), (0.28, 0.150), (0.45, 0.080), (0.54, 0.052)]); Bt = cr([(-0.33, 0.020), (-0.30, -0.030), (-0.20, -0.075), (-0.05, -0.086), (0.10, -0.084), (0.28, -0.045), (0.45, 0.010), (0.54, 0.040)])
    P = []; zs = [-0.33, -0.322, -0.30, -0.26, -0.20, -0.12, -0.04, 0.05, 0.14, 0.24, 0.34, 0.44, 0.51, 0.54]
    for z in zs:
        w, t, b = float(Hw(z)), float(T(z)), float(Bt(z)); m = b + 0.35 * (t - b); r = []
        for a in np.linspace(0, 2 * np.pi, 20, endpoint=False):
            c, s = math.cos(a), math.sin(a); e = 2 / 2.1 if s > 0 else 2 / 3.6; r.append((w * np.sign(c) * abs(c) ** e, m + ((t - m) if s > 0 else (m - b)) * np.sign(s) * abs(s) ** e, z))
        P.append(r)
    P = np.array(P) * k; P[..., 0] *= W / 0.12 / k * (0.5 + 0.5 * k); P += np.asarray(axle)
    o = grid_mesh(ctx.n(name), P, ctx.c, cv=True, zone=Z['paint'], mats=[ctx.M['Parts']]); C.add_caps(o, True, True); recalc(o); o.data.set_sharp_from_angle(angle=math.radians(42))
    q = [[(axle[0] + x * (W * 0.5 + 0.012), axle[1] + float(Bt(z / k)) * k - 0.0025, axle[2] + z) for x in (-1, 0, 1)] for z in np.linspace(-0.19, 0.19, 9) * k]
    d = grid_mesh(ctx.n(name + '_slot'), np.array(q), ctx.c, zone=Z['cavity'], mats=[ctx.M['Parts']]); up_facing(d, -1); return [o, d]


def build_gear(ctx):
    M, root = [ctx.M['Parts']], ctx.root
    for tag, s in (('R', 1), ('L', -1), ('N', 0)):
        R, W = (RN, WN) if not s else (RT, WT); n = lambda k: ctx.n(k + tag)
        if s:
            axle = np.array([s * MAIN[0], GROUND_M + R, MAIN[1]]); piv = np.array([s * 0.30, -0.56, 0.04])
            path = np.array([(s * 0.26, -0.555, 0.03), (s * 0.40, -0.625, 0.045), (s * 0.55, -0.765, 0.07), (s * 0.68, -0.930, 0.095), (s * 0.79, -1.075, 0.115)])
            p = [sweep(n('l1'), path, ctx.c, rad_fn=lambda t: (0.017 - 0.004 * t, 0.078 - 0.026 * t), seg=14, up=(1, 0, 0), zone=Z['paint_white'], mats=M), cylinder(n('l5'), ctx.c, axle - [s * 0.11, 0, 0], axle + [s * 0.045, 0, 0], 0.014, seg=10, zone=Z['steel'], mats=M)]
        else:
            axle = np.array([0, GROUND_N + R, NOSEZ]); piv = np.array([0, -0.46, -1.50]); top = axle + [0, 0.165, 0.0]
            p = [sweep(n('l1'), [piv, piv + (top - piv) * 0.35, piv + (top - piv) * 0.72], ctx.c, rad_fn=lambda t: (0.030, 0.056 - 0.012 * t), seg=16, up=(0, 0, 1), zone=Z['paint_white'], mats=M), cylinder(n('l2'), ctx.c, piv + (top - piv) * 0.6, top, 0.021, seg=12, zone=Z['chrome'], mats=M), cylinder(n('l5'), ctx.c, axle - [0.06, 0, 0], axle + [0.06, 0, 0], 0.012, seg=10, zone=Z['steel'], mats=M)]
        p += spat(ctx, 'spat' + tag, axle, R, W); g = empty(ctx.n('Gear' + tag), ctx.c, at=piv, parent=root, size=0.2); ctx.nodes['Gear' + tag] = g
        lg = C.join(p, ctx.n('Leg' + tag)); G._set_origin(lg, piv); lg.parent = g; place(lg, piv, g); lg.data.set_sharp_from_angle(angle=math.radians(42)); ctx.nodes['Leg' + tag] = lg
        w = G.wheel(ctx, 'Wheel' + tag, axle, R, W, g); ctx.nodes['Wheel' + tag] = w; ctx.gear[tag] = dict(pivot=piv, axle=axle, R=R, W=W, x=axle[0], z=axle[2])


# ---------------------------------------------------------------- the propeller
def build_prop(ctx):
    p = empty(ctx.n('Prop'), ctx.c, at=HUB, parent=ctx.root, size=0.3, kind='ARROWS'); ctx.nodes['Prop'] = p
    ctx.nodes['Blades'] = G.blade_mesh(ctx, 'Blades', PROP_R, 0.150, 0.0, 2, origin=HUB, parent=p, zone=Z['blade'], pitch_p=1.3)
    ctx.nodes['Spinner'] = G.spinner(ctx, 'Spinner', HUB, -1.955, 0.245, 0.152, ctx.root, zone=Z['paint_white'])


# ---------------------------------------------------------------- lights
def build_lights(ctx):
    M, nodes, body, root = ctx.M, ctx.nodes, ctx.nodes['Body'], ctx.root
    def lamp(nm, at, r, zone, f):
        o = lathe(ctx.n('body.l_' + nm), [(r * 1.05, -0.006), (r, 0.0), (r * 0.86, r * 0.45), (r * 0.5, r * 0.78), (0, r * 0.88)], ctx.c, seg=14, axis_o=at, axis_d=f, zone=Z[zone], mats=[M['Trim']], parent=body); recalc(o); nodes[nm] = empty(ctx.n(nm), ctx.c, at=at, parent=root, size=0.05)
    for tag, sd in (('L', -1), ('R', 1)):
        lamp('Nav' + tag, (sd * 3.285, 1.425, -0.22), 0.022, 'lens_red' if sd < 0 else 'lens_green', (sd, 0, -0.35)); lamp('Strobe' + tag, (sd * 3.27, 1.425, -0.08), 0.017, 'lens_clear', (sd, 0, 0.3))
    lamp('Beacon', (0, float(TOP(1.95)) - 0.003, 1.95), 0.024, 'lens_red', (0, 1, 0.3)); lamp('TailLight', (0, 1.196, 3.10), 0.016, 'lens_clear', (0, 0.6, 1))
    for nm, x in (('LandingLight', -1.15), ('TaxiLight', 1.15)): z = float(LO.le(x)); lamp(nm, (x, float(LO.y(x)), z + 0.016), 0.027, 'landing_lens', (0, 0, -1))


# ---------------------------------------------------------------- the cockpit
PANEL_W, PANEL_H = 0.62, 0.62 * 300 / 1024
PANEL_C, TILT, FLOOR = np.array([0, 0.255, 0.345]), -0.42, -0.40


def build_cockpit(ctx):
    M = ctx.M; I = [M['Interior']]; ck = empty(ctx.n('Cockpit'), ctx.c, parent=ctx.root, size=0.3); ctx.nodes['Cockpit'] = ck; n = lambda s: ctx.n('cockpit.' + s)
    def ib(name, size, at, zone, bevel=0.01, seg=2, rot=None): return box(n(name), ctx.c, size, at=at, bevel=bevel, seg=seg, zone=zone, mats=I, parent=ck, rot=rot)
    def knob(name, prof, at, d, zone, seg=20): return lathe(n(name), prof, ctx.c, seg=seg, axis_o=at, axis_d=d, zone=zone, mats=I, parent=ck)
    def tube(name, a, b, r=0.010, zone='int_tube', seg=8): return cylinder(n(name), ctx.c, a, b, r, seg=seg, zone=Z[zone], mats=I, parent=ck)
    ZZ = np.concatenate([[-0.35, -0.1, 0.1, 0.22], [z for z in STATIONS if CAN0 <= z <= CAN1]]); inx = lambda y, z, g=0.014: max(0.02, body_x(y, z) - g)
    # the fabric seen from inside, and the frame of steel tubes that carries it
    for sd in (1, -1):
        P = [[(sd * inx(y, z), y, z) for y in np.linspace(FLOOR, float(SILL(z)) + 0.002, 9)] for z in ZZ]; o = grid_mesh(n(f'side{sd}'), np.array(P), ctx.c, zone=Z['int_plastic'], mats=I, parent=ck); face_to(o, (0, 0.1, 0.8))
        q = lambda y, z, sd=sd: np.array([sd * inx(y, z, 0.030), y, z])
        for nm, y0, y1 in (('lo', -0.375, -0.36), ('mid', 0.02, 0.05), ('up', 0.345, 0.365)): sweep(n(f'lg{nm}{sd}'), [q(y0 + (y1 - y0) * t, -0.30 + 1.66 * t) for t in np.linspace(0, 1, 9)], ctx.c, radius=0.011, seg=8, zone=Z['int_tube'], mats=I, parent=ck)
        for k, z in enumerate((0.40, 0.92, 1.34)): sweep(n(f'fr{k}{sd}'), [q(y, z) for y in np.linspace(-0.37, 0.355, 6)], ctx.c, radius=0.010, seg=8, zone=Z['int_tube'], mats=I, parent=ck)
        for k, (z0, y0, z1, y1) in enumerate(((0.42, -0.36, 0.90, 0.035), (0.94, 0.03, 1.32, -0.35))): sweep(n(f'dg{k}{sd}'), [q(y0 + (y1 - y0) * t, z0 + (z1 - z0) * t) for t in np.linspace(0, 1, 6)], ctx.c, radius=0.008, seg=8, zone=Z['int_tube'], mats=I, parent=ck)
    # the padded edge of the opening
    zs = np.linspace(CAN0 + 0.01, CAN1 - 0.005, 12); side = np.array([(float(SW(z)) + 0.002, float(SILL(z)) + 0.006, z) for z in zs]); L = side[::-1].copy(); L[:, 0] *= -1
    arcR = half_ring(CAN0)[ROW_SILL + 3:]; arcL = arcR[::-1][1:].copy(); arcL[:, 0] *= -1; path = np.concatenate([side[::-1][:-1], arcR + [0, 0.006, 0.004], arcL + [0, 0.006, 0.004], L[::-1][1:]])
    sweep(n('pad'), path, ctx.c, rad_fn=lambda t: (0.017, 0.017), seg=10, zone=Z['int_leather'], mats=I, parent=ck)
    # the floor, over the lower wing
    V = []
    for z in ZZ: w = inx(FLOOR, z); V += [(-w, FLOOR, z), (0, FLOOR, z), (w, FLOOR, z)]
    o = make_mesh(n('floor'), np.array(V), C.grid_faces(len(ZZ), 3), ctx.c, uv=np.array(V)[:, [0, 2]], zone=Z['int_carpet'], mats=I, parent=ck); up_facing(o)
    for sd in (1, -1): ib(f'heel{sd}', (0.13, 0.004, 0.42), (sd * 0.12, FLOOR + 0.004, 0.30), Z['int_metal'], 0.0015, 1)
    # the walls ahead of the feet and behind the seat (up to the fairing's top)
    def bulk(nm, z, top, zone, dz=0.0):
        r = half_ring(z)[:NROW]; r = r[(r[:, 1] >= FLOOR) & (r[:, 1] <= top)] * [0.965, 1, 1]; r = np.concatenate([[(inx(FLOOR, z), FLOOR, z)], r]); r[:, 2] = z + dz; L = r[::-1].copy(); L[:, 0] *= -1; ring = np.concatenate([r, L]); V = np.concatenate([ring, [ring.mean(0)]]); k = len(ring)
        o = make_mesh(n('bulk_' + nm), V, [(i, (i + 1) % k, k) for i in range(k)], ctx.c, uv=V[:, :2], zone=Z[zone], mats=I, parent=ck, weld=1e-5); face_to(o, (0, 0.0, 0.8))
    bulk('front', -0.33, 0.3, 'int_carpet'); bulk('back', CAN1, 0.76, 'int_plastic', -0.004)
    q = half_ring(CAN1)[ROW_SILL:] + [0, 0.002, -0.004]; L = q[::-1][1:].copy(); L[:, 0] *= -1; sweep(n('hoop'), np.concatenate([q, L]), ctx.c, radius=0.012, seg=8, zone=Z['int_leather'], mats=I, parent=ck)
    # the panel: a plate across the body under the coaming, the live face on it, the switches below
    r = half_ring(0.33); r = r[(r[:, 1] > 0.045) & (r[:, 1] < 0.43)] * [0.93, 1, 1]; r = np.concatenate([[(inx(0.045, 0.33, 0.022), 0.045, 0.33)], r]); r[:, 2] = 0.322; L = r[::-1].copy(); L[:, 0] *= -1; ring = np.concatenate([r, L]); V = np.concatenate([ring, [ring.mean(0)]]); k = len(ring)
    o = make_mesh(n('plate'), V, [(i, (i + 1) % k, k) for i in range(k)], ctx.c, uv=V[:, :2], zone=Z['int_panel'], mats=I, parent=ck, weld=1e-5); face_to(o, (0, 0.3, 0.9))
    R = rx(TILT); ib('panel', (PANEL_W + 0.05, PANEL_H + 0.035, 0.05), PANEL_C + R @ [0, 0, -0.028], Z['int_panel'], 0.018, 3, R)
    for nm, sx, sy, dx, dy in (('t', PANEL_W + 0.03, 0.012, 0, PANEL_H / 2 + 0.006), ('b', PANEL_W + 0.03, 0.012, 0, -PANEL_H / 2 - 0.006), ('l', 0.012, PANEL_H, -PANEL_W / 2 - 0.006, 0), ('r', 0.012, PANEL_H, PANEL_W / 2 + 0.006, 0)):
        ib('bz_' + nm, (sx, sy, 0.010), PANEL_C + R @ [dx, dy, 0.003], Z['int_metal'], 0.003, 1, R)
    ib('shelf', (0.60, 0.062, 0.045), (0, 0.095, 0.350), Z['int_panel'], 0.014, 2)
    for k in range(4): ib(f'sw{k}', (0.020, 0.032, 0.014), (-0.265 + k * 0.042, 0.095, 0.378), Z['int_knob'], 0.004, 1)
    START = (-0.055, 0.095, 0.373); knob('start', [(0, 0.0), (0.020, 0.0), (0.020, 0.012), (0.016, 0.016), (0.0, 0.016)], START, (0, 0, 1), Z['lens_red'])
    for k, x in enumerate((0.09, 0.17, 0.25)): knob(f'knob{k}', [(0, 0.0), (0.018, 0.0), (0.015, 0.022), (0.0, 0.024)], (x, 0.095, 0.373), (0, 0, 1), Z['int_knob'], 16)
    # the levers on a rail along the left wall: power, flaps, air brake, a hand's width apart, each with its own shape and colour
    lx, y = -0.318, 0.075; ib('rail', (0.060, 0.055, 0.50), (lx, y - 0.0275, 0.705), Z['int_panel'], 0.012, 2)
    LV = (('thr', 0.555, 0.105, 'int_belt'), ('flp', 0.705, 0.090, 'paint_white'), ('brk', 0.850, 0.090, 'int_red'))
    for nm, zz, hgt, plate in LV:
        cylinder(n(nm), ctx.c, (lx, y - 0.01, zz), (lx, y + hgt, zz), 0.0065, seg=10, zone=Z['int_metal'], mats=I, parent=ck)
        for sx in (1, -1): ib(f'{nm}gate{sx}', (0.005, 0.004, 0.100), (lx + sx * 0.0135, y + 0.0015, zz), Z[plate], 0.0015, 1)
        ib(f'{nm}slot', (0.016, 0.003, 0.095), (lx, y + 0.0015, zz), Z['int_glare'], 0.001, 1)
    ib('thrk', (0.048, 0.042, 0.050), (lx, y + 0.120, 0.555), Z['int_knob'], 0.016, 3); ib('thrc', (0.034, 0.006, 0.032), (lx, y + 0.1415, 0.555), Z['int_belt'], 0.0025, 2)
    ib('flpk', (0.030, 0.022, 0.066), (lx, y + 0.098, 0.705), Z['paint_white'], 0.008, 3); knob('brkk', [(0.0, -0.020), (0.010, -0.0173), (0.0173, -0.010), (0.020, 0.0), (0.0173, 0.010), (0.010, 0.0173), (0.0, 0.020)], (lx, y + 0.102, 0.850), (0, 1, 0), Z['int_red'], 18)
    ib('pocket', (0.012, 0.15, 0.30), (inx(-0.12, 0.80) - 0.020, -0.12, 0.80), Z['int_fabric'], 0.005, 1)
    # the stick between the knees, two pedals, and the rods that run back from them
    STK = (0, FLOOR + 0.05, 0.63); sweep(n('stick'), [(0, FLOOR + 0.03, 0.63), (0, FLOOR + 0.24, 0.625), (0, FLOOR + 0.42, 0.585)], ctx.c, radius=0.012, seg=10, zone=Z['int_metal'], mats=I, parent=ck)
    sweep(n('grip'), [(0, FLOOR + 0.40, 0.588), (0, FLOOR + 0.47, 0.574), (0, FLOOR + 0.53, 0.566), (0, FLOOR + 0.57, 0.572)], ctx.c, rad_fn=lambda t: (0.016 + 0.004 * math.sin(3.1 * t), 0.018 + 0.004 * math.sin(3.1 * t)), seg=12, zone=Z['int_knob'], mats=I, parent=ck)
    knob('boot', [(0.050, 0.0), (0.042, 0.02), (0.022, 0.055), (0.013, 0.075)], (0, FLOOR + 0.004, 0.63), (0, 1, 0), Z['int_leather'], 16); tube('rod', (0, FLOOR + 0.03, 0.66), (0, FLOOR + 0.03, 1.30), 0.009, 'int_metal')
    PZ = 0.075
    for p in (1, -1):
        ib(f'pedal{p}', (0.080, 0.12, 0.016), (p * 0.12, -0.225, PZ + 0.06), Z['int_metal'], 0.005, 1, rx(-0.45)); cylinder(n(f'parm{p}'), ctx.c, (p * 0.12, FLOOR + 0.01, PZ), (p * 0.12, -0.235, PZ + 0.05), 0.008, seg=8, zone=Z['int_metal'], mats=I, parent=ck); tube(f'cable{p}', (p * 0.17, FLOOR + 0.02, PZ), (p * 0.20, FLOOR + 0.02, 1.33), 0.0035, 'int_metal', 5)
    # the seat: the Jet Runner's cushions in a light pan, with a four-strap harness for flying upside down
    dy, dz = 0.10, 1.97; rb = rx(0.24); b0 = np.array([0, 0.115 + dy, -0.77 + dz])
    ib('cush', (0.42, 0.08, 0.50), (0, -0.230 + dy, -1.12 + dz), Z['int_leather'], 0.034, 4, rx(0.15)); ib('pan', (0.46, 0.05, 0.54), (0, -0.285 + dy, -1.11 + dz), Z['int_metal'], 0.02, 2, rx(0.15))
    ib('back', (0.40, 0.62, 0.080), b0, Z['int_leather'], 0.034, 4, rb); ib('bshell', (0.44, 0.62, 0.04), b0 + rb @ [0, -0.02, 0.048], Z['int_metal'], 0.018, 2, rb)
    for g in (1, -1):
        ib(f'bol{g}', (0.050, 0.42, 0.070), b0 + rb @ [g * 0.19, -0.05, -0.033], Z['int_leather'], 0.024, 3, rb); ib(f'sbol{g}', (0.050, 0.050, 0.42), (g * 0.19, -0.195 + dy, -1.13 + dz), Z['int_leather'], 0.022, 3, rx(0.15))
        sweep(n(f'belt{g}'), np.array([b0 + rb @ [g * 0.085, 0.32, -0.049], b0 + rb @ [g * 0.075, 0.05, -0.051], b0 + rb @ [g * 0.04, -0.19, -0.050], (0, -0.168 + dy, -1.08 + dz)]), ctx.c, rad_fn=lambda t: (0.023, 0.0025), up=(0, 0, 1), section=flat(1), zone=Z['int_belt'], mats=I, parent=ck)
        tube(f'leg{g}', (g * 0.18, FLOOR, 0.72), (g * 0.18, -0.21, 0.70), 0.011); tube(f'lega{g}', (g * 0.18, FLOOR, 1.18), (g * 0.18, -0.26, 1.05), 0.011)
    ib('lap', (0.36, 0.006, 0.047), (0, -0.182 + dy, -1.10 + dz), Z['int_belt'], 0.002, 1, rx(0.15)); knob('buckle', [(0, 0.0), (0.030, 0.0), (0.028, 0.010), (0.012, 0.013), (0.0, 0.013)], (0, -0.170 + dy, -1.08 + dz), (0, 1, 0.15), Z['int_metal'])
    ib('head', (0.22, 0.17, 0.065), (0, 0.625, CAN1 - 0.040), Z['int_leather'], 0.030, 4, rx(0.10))
    hw, hh = PANEL_W / 2, PANEL_H / 2; Vp = np.array([[-hw, -hh, 0], [hw, -hh, 0], [hw, hh, 0], [-hw, hh, 0]]) @ R.T + PANEL_C + R @ [0, 0, 0.0015]
    ctx.nodes['PanelFace'] = make_mesh(ctx.n('PanelFace'), Vp, [(0, 1, 2, 3)], ctx.c, uv=np.array([[0, 0], [1, 0], [1, 1], [0, 1]]), zone=Z['int_screen'], mats=[M['PanelScreen']], origin=PANEL_C, parent=ck, smooth=False)
    def control(name, parts, at): o = C.join([bpy.data.objects[n(q)] for q in parts], ctx.n(name)); G._set_origin(o, at); o.parent = ck; place(o, at, ck); ctx.nodes[name] = o
    control('StickL', ['stick', 'grip'], STK)
    for u, p in (('R', 1), ('L', -1)): control('PedalL' + u, [f'pedal{p}', f'parm{p}'], (p * 0.12, FLOOR + 0.01, PZ))
    control('Throttle', ['thrk', 'thr', 'thrc'], (lx, y - 0.02, 0.555)); control('FlapLever', ['flpk', 'flp'], (lx, y - 0.02, 0.705)); control('BrakeLever', ['brkk', 'brk'], (lx, y - 0.02, 0.850)); control('StartButton', ['start'], START)


CONTROLS_IN = ('StickL', 'PedalLR', 'PedalLL', 'Throttle', 'FlapLever', 'BrakeLever', 'StartButton')


def cabin_fit():
    """the room round the pilot, measured by rays from the finished meshes: over the nose, under the upper wing, beside the shoulders"""
    from mathutils.bvhtree import BVHTree
    bpy.context.view_layer.update(); V, T, own = [], [], []; dg = bpy.context.evaluated_depsgraph_get()
    for o in bpy.data.objects:
        if o.type != 'MESH' or not o.name.startswith(ID + '.') or 'lod1' in o.name or 'Blades' in o.name or o.name.endswith('Glass'): continue
        k = len(V); V += [o.matrix_world @ v.co for v in o.data.vertices]
        for p in o.data.polygons: T.append(tuple(k + i for i in p.vertices)); own.append(o.name)
    bvh = BVHTree.FromPolygons(V, T)
    def ray(p, d): h = bvh.ray_cast(C.gv(*p), C.gv(*d)); return (h[3], own[h[2]]) if h[0] is not None else (9e9, '')
    down = next(a for a in np.arange(0, 60, 0.25) if ray(EYE, (0, -math.sin(math.radians(a)), -math.cos(math.radians(a))))[0] < 20); up = next(a for a in np.arange(0, 80, 0.25) if ray(EYE, (0, math.sin(math.radians(a)), -math.cos(math.radians(a))))[0] < 20); up2 = next((a for a in np.arange(up + 2, 90, 0.25) if ray(EYE, (0, math.sin(math.radians(a)), -math.cos(math.radians(a))))[0] > 20), 90)
    sh = EYE + [0, -0.25, 0.10]; print('FIT over the nose', down, 'under the upper wing', up, 'to', up2, 'cushion', round(ray(EYE + [0, -0.3, 0.02], (0, -1, 0))[0] + 0.3, 3), ray(EYE + [0, -0.3, 0.02], (0, -1, 0))[1])
    for nm, p in (('shoulder', sh), ('elbow', EYE + [0, -0.50, 0.0]), ('hip', EYE + [0, -0.70, 0.10]), ('knee', np.array([0, 0.0, 0.50]))): print('   ', nm, [round(ray(p, (s, 0, 0))[0], 3) for s in (-1, 1)], [ray(p, (s, 0, 0))[1] for s in (-1, 1)])
    print('    behind the eye', round(ray(EYE, (0, -0.15, 1))[0], 3), 'grip', [round(float(q), 3) for q in (np.array([0, FLOOR + 0.50, 0.570]) - EYE)])
    seen = {}
    for az in range(-60, 61, 2):
        for el in range(-6, 16, 2):
            d = (math.sin(math.radians(az)) * math.cos(math.radians(el)), math.sin(math.radians(el)), -math.cos(math.radians(az)) * math.cos(math.radians(el))); h = ray(EYE, d)
            if h[0] < 20: seen[h[1]] = seen.get(h[1], 0) + 1
    print('    in the view 60 degrees either side, 6 down to 14 up:', seen, 'of', 61 * 11)


def build_name(ctx):
    """the name on both sides, cut as real letters lying 2 mm off the skin: sharp however close one stands (the far copy leaves it out)"""
    import bpy, bmesh
    for sd in (1, -1):
        cu = bpy.data.curves.new('nm', 'FONT'); cu.body = 'Loop Runner'; cu.font = bpy.data.fonts.load(r"C:\Windows\Fonts\segoescb.ttf", check_existing=True); cu.size = 0.155; cu.resolution_u = 3; cu.align_x = 'CENTER'
        o = bpy.data.objects.new('nm', cu); bpy.context.scene.collection.objects.link(o); bpy.context.view_layer.update()
        me = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5); bmesh.ops.triangulate(bm, faces=bm.faces)
        # cut along the length and the height, so that the letters follow the body's curve
        for ax, ks in ((0, np.arange(-0.5, 0.51, 0.08)), (1, np.arange(-0.06, 0.16, 0.025))):
            for k in ks: bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=((k, 0, 0) if ax == 0 else (0, k, 0)), plane_no=((1, 0, 0) if ax == 0 else (0, 1, 0)))
        bmesh.ops.triangulate(bm, faces=bm.faces); bm.verts.index_update()
        P = [(v.co.x, v.co.y) for v in bm.verts]; F = [[v.index for v in q.verts] for q in bm.faces]; bm.free(); bpy.data.objects.remove(o, do_unlink=True); bpy.data.curves.remove(cu)
        V = [(sd * (body_x(0.165 + b, 0.34 - sd * a) + 0.002), 0.165 + b, 0.34 - sd * a) for a, b in P]
        q = make_mesh(ctx.n(f'body.name{sd}'), np.array(V), F, ctx.c, uv=np.array(P), zone=Z['decal'], mats=[ctx.M['Paint']], parent=ctx.nodes['Body'])
        face_out = np.cross(np.subtract(V[F[0][1]], V[F[0][0]]), np.subtract(V[F[0][2]], V[F[0][0]]))[0] * sd
        if face_out < 0: q.data.flip_normals()
        print('NAME', sd, len(F), 'triangles')


def build():
    C.clear_coll(ID); ctx = Ctx(); B.mats(ctx)
    ctx.root = empty(ID, ctx.c, size=0.5); ctx.nodes['Body'] = empty(ctx.n('Body'), ctx.c, parent=ctx.root, size=0.3)
    build_body(ctx); build_name(ctx); build_wings(ctx); build_tail(ctx); build_gear(ctx); build_prop(ctx); build_lights(ctx); build_cockpit(ctx)
    bpy.context.view_layer.update(); return ctx
