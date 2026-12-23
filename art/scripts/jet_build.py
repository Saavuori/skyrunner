# Sky Runner aircraft: the Jet Runner, a little two-seat jet with one turbine. An original design: one line from the nose
# over a wide bubble canopy into an intake on the back and up the fin, a low wing that is flat at the root and curves up to
# raked tips, a high tailplane clear of the jet, wheels that fold into the wing roots and the nose. Built in the GAME frame
# (Y up, metres, nose to -Z, right wing +X) with the shared helpers of the other aircraft.
#   blender -b --python art/scripts/jet_main.py -- [build] [tex] [export] [view:dir]
import math
import numpy as np
import bpy, bmesh
import sr_common as C
from sr_common import make_mesh, grid_mesh, empty, place, sweep, lathe, box, cylinder
import sr_build as B
from sr_build import Z
Z['int_red'] = 60      # (the air brake's knob; a number no other aircraft uses)
import sr_gear as G
from amphibian_build import cr, flat, clean, recalc, loose, solid, up_facing, fore, face_to, rx

ID = 'jet'
GROUND_M, GROUND_N = -1.35, -1.22       # the tyres' bottoms, legs at full reach (src/data/aircraft.js jet.at)
MAIN, NOSEZ = (1.15, 0.12), -2.5
RT, WT, RN, WN = 0.20, 0.13, 0.165, 0.10
EYE = np.array([-0.30, 0.62, -1.02])    # a 180 cm pilot's, in the left seat


class Ctx:
    def __init__(self):
        self.id = ID; self.cfg = dict(engine='jet', paint=(0.09, 0.195, 0.30)); self.c = C.coll(ID); self.nodes = {}; self.gear = {}

    def n(self, name):
        return f'{ID}.{name}'


# ---------------------------------------------------------------- the body's lines
KEEL = cr([(-3.78, -0.315), (-3.7, -0.39), (-3.5, -0.468), (-3.1, -0.548), (-2.5, -0.602), (-1.5, -0.625), (-0.2, -0.61), (1.0, -0.52), (2.2, -0.335), (3.1, -0.165), (3.72, -0.075)])
WIDE = cr([(-3.78, -0.27), (-3.2, -0.20), (-2.4, -0.13), (-1.2, -0.08), (0.2, -0.06), (1.6, 0.02), (2.8, 0.10), (3.72, 0.125)])      # the height of the widest place
HW = cr([(-3.78, 0.03), (-3.72, 0.10), (-3.5, 0.205), (-3.1, 0.335), (-2.6, 0.475), (-2.0, 0.615), (-1.4, 0.70), (-0.7, 0.725), (0.0, 0.70), (0.8, 0.595), (1.8, 0.425), (2.8, 0.285), (3.72, 0.200)])
SILL = cr([(-3.78, -0.235), (-3.2, -0.085), (-2.6, 0.03), (-2.1, 0.125), (-1.5, 0.18), (-0.8, 0.205), (0.0, 0.235), (0.6, 0.265), (1.6, 0.285), (2.8, 0.275), (3.72, 0.245)])
SW = cr([(-3.78, 0.026), (-3.72, 0.088), (-3.5, 0.185), (-3.1, 0.31), (-2.6, 0.445), (-2.0, 0.585), (-1.4, 0.668), (-0.7, 0.69), (0.0, 0.655), (0.8, 0.52), (1.8, 0.35), (2.8, 0.235), (3.72, 0.165)])
TOP = cr([(-3.78, -0.215), (-3.7, -0.15), (-3.45, -0.045), (-3.0, 0.075), (-2.65, 0.155), (-2.42, 0.235), (-2.1, 0.505), (-1.75, 0.76), (-1.35, 0.935), (-0.95, 1.005), (-0.6, 1.005), (-0.2, 0.94), (0.15, 0.82), (0.5, 0.675), (1.0, 0.60), (2.0, 0.545), (3.0, 0.42), (3.72, 0.325)])
FULL = cr([(-3.78, 2.0), (-2.4, 2.1), (-1.5, 2.5), (-0.5, 2.5), (0.5, 2.15), (3.72, 2.0)])
NB, NS, NU = 11, 5, 14
ROW_SILL = NB + NS - 1
NROW = NB + NS + NU - 1
CAN0, CAN1 = -2.22, 0.20
STATIONS = np.unique(np.concatenate([[-3.78, -3.765, -3.72, -3.64, -3.5, -3.32, -3.1, -2.88, -2.66, -2.5, -2.35], np.linspace(CAN0, CAN1, 23), [0.34, 0.5, 0.7, 0.95, 1.25, 1.6, 1.95, 2.3, 2.65, 3.0, 3.35, 3.6, 3.72]]))


def warp(z, s):
    """the windscreen's foot runs forward to the middle, the canopy's back edge runs aft like a drop"""
    return -0.27 * s ** 1.4 * math.exp(-((z - CAN0) / 0.48) ** 2) + 0.24 * s ** 1.3 * math.exp(-((z - CAN1) / 0.42) ** 2)


def half_ring(z):
    """the right half of the section at station z, keel to top"""
    K, Y, W, S, WS, n = (float(f(z)) for f in (KEEL, WIDE, HW, SILL, SW, FULL)); P = []
    for a in np.linspace(0, math.pi / 2, NB):
        P.append((W * math.sin(a) ** (2 / 2.35), Y - (Y - K) * max(0.0, math.cos(a)) ** (2 / 2.35), z))
    for t in np.linspace(0, 1, NS + 1)[1:]:
        P.append((W + (WS - W) * t ** 1.7, Y + (S - Y) * t, z))
    for a in np.linspace(0, math.pi / 2, NU)[1:]:
        s, c = math.sin(a), max(0.0, math.cos(a)); zz = z + warp(z, s)
        S2 = S + (float(SILL(zz)) - S) * s; W2 = WS + (float(SW(zz)) - WS) * s
        P.append((W2 * c ** (2 / n), S2 + (float(TOP(zz)) - S2) * s ** (2 / n), zz))
    return np.array(P)


def body_x(y, z):
    h = half_ring(z)[:ROW_SILL + 1]; return float(np.interp(y, h[:, 1], h[:, 0]))


def full(P):
    L = P[1:-1].copy(); L[:, 0] *= -1; return np.concatenate([P[::-1], L], 0)


def build_body(ctx):
    M, body = ctx.M, ctx.nodes['Body']
    R = np.array([full(half_ring(z)) for z in STATIONS]); n = R.shape[1]; half = NROW
    row = np.concatenate([np.arange(half)[::-1], np.arange(1, half - 1)]); low = np.minimum(row, np.roll(row, -1))
    V = R.reshape(-1, 3); F, gF = [], []
    for i in range(len(STATIONS) - 1):
        cz = (STATIONS[i] + STATIONS[i + 1]) / 2
        for j in range(n):
            f = (i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j)
            (gF if low[j] >= ROW_SILL and CAN0 < cz < CAN1 else F).append(f)
    c = len(V); V = np.concatenate([V, [V[:n].mean(0) + [0, 0, -0.012]]], 0)
    F += [((j + 1) % n, j, c) for j in range(n)]
    h = make_mesh(ctx.n('body.hull'), V, F, ctx.c, uv=V[:, :2], zone=Z['paint'], mats=[M['Paint']], parent=body, weld=2e-4)
    loose(h); clean(h); h.data.set_sharp_from_angle(angle=math.radians(38))
    g = make_mesh(ctx.n('Glass'), V, gF, ctx.c, uv=V[:, :2], zone=Z['glass'], mats=[M['Glass']], parent=ctx.root); loose(g); recalc(g, True); ctx.nodes['Glass'] = g
    # the canopy's frame, thin and out of the way: its rim, and one slim bow behind the heads: nothing at all ahead of them
    i0, i1 = (int(np.argmin(np.abs(STATIONS - v))) for v in (CAN0, CAN1)); im = int(np.argmin(np.abs(STATIONS + 0.42)))
    for nm, i, w, d in (('front', i0, 0.011, 0.010), ('bow', im, 0.010, 0.007), ('back', i1, 0.016, 0.010)):
        q = half_ring(STATIONS[i])[ROW_SILL:]; q[:, 1] += 0.003; L = q[::-1][1:].copy(); L[:, 0] *= -1
        sweep(ctx.n('body.frame_' + nm), np.concatenate([q, L]), ctx.c, rad_fn=lambda t, w=w, d=d: (d, w), section=flat(), up=(0, 0, 1), zone=Z['dark'], mats=[M['Trim']], parent=body)
    for sd in (1, -1):
        q = np.array([half_ring(z)[ROW_SILL] for z in STATIONS[i0:i1 + 1]]); q[:, 0] = sd * (q[:, 0] + 0.002)
        sweep(ctx.n(f'body.rim{sd}'), q, ctx.c, rad_fn=lambda t: (0.008, 0.013), section=flat(), up=(1, 0, 0), zone=Z['dark'], mats=[M['Trim']], parent=body)
        # a folding step under the sill, and the static port
        box(ctx.n(f'body.step{sd}'), ctx.c, (0.10, 0.016, 0.16), at=(sd * (body_x(-0.30, -0.55) + 0.02), -0.30, -0.55), bevel=0.006, seg=2, zone=Z['black_plastic'], mats=[M['Trim']], parent=body)
    ctx.canopy = (i0, i1)
    # the nozzle: a dark steel ring in the tail, a bright inner pipe, a cone
    y0 = 0.125
    prof = [(0.197, -0.02), (0.196, 0.10), (0.178, 0.23), (0.170, 0.245), (0.160, 0.235), (0.158, 0.05), (0.150, -0.35)]
    o = lathe(ctx.n('body.nozzle'), prof, ctx.c, seg=32, axis_o=(0, y0, 3.70), axis_d=(0, 0, 1), zone=Z['exhaust'], mats=[M['Trim']], parent=body); o.data.set_sharp_from_angle(angle=math.radians(40))
    o = lathe(ctx.n('body.nozzleend'), [(0.152, 0.0), (0.07, 0.0), (0.066, 0.04), (0.03, 0.26), (0.0, 0.30)], ctx.c, seg=24, axis_o=(0, y0, 3.36), axis_d=(0, 0, 1), zone=Z['exhaust'], mats=[M['Trim']], parent=body); fore(o); C and None
    bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.reverse_faces(bm, faces=bm.faces); bm.to_mesh(o.data); bm.free()


# ---------------------------------------------------------------- the intake on the back
SC_W = cr([(0.40, 0.295), (0.7, 0.315), (1.2, 0.285), (1.8, 0.190), (2.35, 0.105), (2.85, 0.055), (3.2, 0.030)])
SC_T = cr([(0.40, 0.985), (0.62, 1.025), (0.95, 1.025), (1.4, 0.955), (1.9, 0.845), (2.4, 0.755), (2.85, 0.70), (3.2, 0.66)])


def scoop_ring(z, g=0.0, n=20, floor=None):
    w, t = float(SC_W(z)) - g, float(SC_T(z)) - g; b = (float(TOP(z)) + 0.035 + g) if floor is None else floor; e = 2 / 2.5
    m, r = b + (t - b) * 0.42, (t - b)
    P = []
    for a in np.linspace(0, 2 * math.pi, 2 * n, endpoint=False):
        c, s = math.cos(a), math.sin(a); P.append((w * np.sign(c) * abs(c) ** e, m + (t - m if s > 0 else m - b) * np.sign(s) * abs(s) ** e, z))
    return np.array(P)


def build_scoop(ctx):
    M, body = ctx.M, ctx.nodes['Body']
    # outside: from the lip back into the fin's foot; the lip leans back, its floor stands off the deck on a splitter
    zz = np.concatenate([[0.40, 0.43, 0.50], np.linspace(0.62, 3.2, 20)]); P = []
    for i, z in enumerate(zz):
        g = (0.022, 0.006, 0.0)[i] if i < 3 else 0.0; r = scoop_ring(z, g)
        if z > 0.6:   # behind the splitter its foot reaches down into the back, more the lower the point, so the sides meet it in a clean line
            b, m = r[:, 1].min(), r[:, 1].min() + 0.42 * (r[:, 1].max() - r[:, 1].min()); u = np.clip((m - r[:, 1]) / max(m - b, 1e-6), 0, 1); r[:, 1] -= 0.24 * min(1, (z - 0.6) / 0.35) * u * u * (3 - 2 * u)
        r[:, 2] += 0.16 * (float(SC_T(z)) - r[:, 1]) / 0.4 * -1 * max(0, 1 - (z - 0.4) / 0.6); P.append(r)
    o = grid_mesh(ctx.n('body.scoop'), np.array(P), ctx.c, cv=True, zone=Z['paint'], mats=[M['Paint']], parent=body); recalc(o); o.data.set_sharp_from_angle(angle=math.radians(50))
    # inside: the duct, dark, dropping towards the engine
    P = []
    for z, g in ((0.40, 0.022), (0.41, 0.034), (0.46, 0.044), (0.70, 0.055), (1.0, 0.075), (1.3, 0.11)):
        r = scoop_ring(z, g); r[:, 2] -= 0.16 * (float(SC_T(z)) - r[:, 1]) / 0.4 * max(0, 1 - (z - 0.4) / 0.6); r[:, 1] -= 0.25 * max(0, z - 0.6); P.append(r)
    o = grid_mesh(ctx.n('body.duct'), np.array(P), ctx.c, cv=True, zone=Z['cavity'], mats=[M['Trim']], parent=body); recalc(o, False)
    # what one sees down there: the fan's face and its spinner
    o = lathe(ctx.n('body.fan'), [(0.0, -0.10), (0.03, -0.085), (0.055, -0.03), (0.06, 0.0), (0.21, 0.02)], ctx.c, seg=24, axis_o=(0, 0.66, 1.18), axis_d=(0, 0, 1), zone=Z['steel'], mats=[M['Trim']], parent=body); fore(o)


# ---------------------------------------------------------------- the wing
THICK, CAMBER, HINGE_Z = 0.125, 0.018, 0.89
TIP0, TIPX = 4.22, 4.80
root_ = lambda x: np.clip((0.86 - np.abs(x)) / 0.42, 0, 1) ** 2
rake_ = lambda x: np.clip((np.abs(x) - TIP0) / (TIPX - TIP0), 0, 1)
wle = lambda x: -0.42 + 0.165 * np.maximum(0, np.abs(x) - 0.5) - 0.24 * root_(x) + 0.62 * rake_(x) ** 1.8
wte = lambda x: 1.30 - 0.045 * np.maximum(0, np.abs(x) - 0.5) + 0.22 * root_(x) + 0.16 * rake_(x) ** 1.5
chord = lambda x: wte(x) - wle(x)
wy = lambda x: -0.42 + 0.045 * np.abs(x) + 0.032 * np.maximum(0, np.abs(x) - 2.6) ** 2 + 0.20 * rake_(x) ** 2


def rib(x, z0=-9, z1=9, n=14):
    """the aerofoil's ring at x between two z: [(y, z)], from the back over the top to the back"""
    c, le = float(chord(x)), float(wle(x)); u0, u1 = max(0, (z0 - le) / c), min(1, (z1 - le) / c); u = u0 + (u1 - u0) * C.cosine_spacing(n)
    yt, yc = C.naca(u, THICK * (1 + 0.25 * float(root_(x))) * (1 - 0.35 * float(rake_(x))), CAMBER); yt = np.maximum(yt, 0.0016); y0 = float(wy(x))
    return np.concatenate([np.stack([y0 + (yc + yt) * c, le + u * c], 1)[::-1], np.stack([y0 + (yc - yt) * c, le + u * c], 1)[1:]], 0)


def span(ctx, name, xs, z0, z1, zone, parent, origin=(0, 0, 0), n=14):
    P = np.array([[(x, y, z) for y, z in rib(x, z0, z1, n)] for x in xs]); P = np.concatenate([P, P[:, :1]], 1)
    o = grid_mesh(ctx.n(name), P, ctx.c, zone=zone, mats=[ctx.M['Paint']], weld=1e-5); C.add_caps(o, True, True); recalc(o); o.data.set_sharp_from_angle(angle=math.radians(40))
    G._set_origin(o, origin); o.parent = parent; place(o, origin, parent); return o


def wtop(x, z):
    r = rib(x)[:15][::-1]; return float(np.interp(z, r[:, 1], r[:, 0]))


def wbot(x, z):
    r = rib(x)[14:]; return float(np.interp(z, r[:, 1], r[:, 0]))


def build_wing(ctx):
    M, body, root = ctx.M, ctx.nodes['Body'], ctx.root
    flap, ail = (0.90, 2.72), (2.77, 4.18)
    for tag, sd in (('R', 1), ('L', -1)):
        # the front whole from inside the body to the tip, so that the root's fillet runs into it without a joint; behind it the root's own back
        span(ctx, f'body.wing{tag}', sd * np.concatenate([np.linspace(0.30, 0.90, 10), np.linspace(1.05, 4.20, 20)]), -9, HINGE_Z - 0.012, Z['paint'], body)
        span(ctx, f'body.wroot{tag}', sd * np.linspace(0.30, 0.885, 9), HINGE_Z - 0.013, 9, Z['paint'], body, n=8)
        P = []
        for x in np.concatenate([[4.20], TIP0 + (TIPX - TIP0) * np.array([0.03, 0.2, 0.38, 0.55, 0.7, 0.82, 0.91, 0.965, 0.99, 1.0])]):
            r = rib(x); e = max(0, (float(rake_(x)) - 0.8) / 0.2); q = math.sqrt(max(0.03, 1 - e * e)); m = (float(wy(x)), float(wle(x)) + 0.6 * float(chord(x))); P.append([(sd * x, m[0] + (y - m[0]) * q, m[1] + (z - m[1]) * (0.3 + 0.7 * q)) for y, z in r])
        P = np.array(P); P = np.concatenate([P, P[:, :1]], 1); t = grid_mesh(ctx.n(f'body.wtip{tag}'), P, ctx.c, zone=Z['paint'], mats=[M['Paint']], parent=body, weld=1e-5); C.add_caps(t, True, True); recalc(t); t.data.set_sharp_from_angle(angle=math.radians(40))
        for nm, (x0, x1) in (('Flap', flap), ('Aileron', ail)):
            xm = (x0 + x1) / 2; at = (sd * xm, (wtop(xm, HINGE_Z) + wbot(xm, HINGE_Z)) / 2, HINGE_Z)
            ctx.nodes[nm + tag] = span(ctx, nm + tag, sd * np.linspace(x0, x1, 10), HINGE_Z, 9, Z['paint'], root, at, n=8)
        # the air brake on the wing's back, which also dumps the lift on the wheels: hinged at its front edge
        x0, x1 = 1.15, 2.35; zs = np.linspace(0.47, 0.72, 5)
        P = np.array([[(sd * x, wtop(x, z) + 0.004, z) for z in zs] for x in np.linspace(x0, x1, 7)]); s = grid_mesh(ctx.n('Spoiler' + tag), P, ctx.c, zone=Z['paint'], mats=[M['Paint']]); up_facing(s); solid(s, 0.007)
        at = np.array([sd * 1.75, wtop(1.75, 0.47) + 0.004, 0.47]); G._set_origin(s, at); s.parent = root; place(s, at, root); ctx.nodes['Spoiler' + tag] = s
        for x in (1.2, 2.4, 3.1, 3.9):      # hinge fairings
            box(ctx.n(f'body.hinge{tag}{x}'), ctx.c, (0.026, 0.045, 0.34), at=(sd * x, wbot(x, 0.80) - 0.008, 0.80), bevel=0.011, seg=2, zone=Z['paint'], mats=[M['Paint']], parent=body)
    sweep(ctx.n('body.pitot'), [(-3.3, wbot(3.3, 0.3), 0.3), (-3.3, wbot(3.3, 0.3) - 0.09, 0.22), (-3.3, wbot(3.3, 0.3) - 0.09, -0.28)], ctx.c, radius=0.008, seg=8, zone=Z['steel'], mats=[M['Trim']], parent=body)


# ---------------------------------------------------------------- the tail
FIN_H, STAB_Y, STAB_H = 3.50, 1.70, 3.74
f_t = lambda y: np.clip((y - 0.42) / 1.26, 0, 1.05)
fle = lambda y: 2.36 + 0.66 * f_t(y) - 0.75 * np.clip(1 - (y - 0.42) / 0.62, 0, 1) ** 2.4
fte = lambda y: 3.80 + 0.26 * f_t(y)


def fin_ring(y, z0, z1, n=11, k=1.0):
    le, te = float(fle(y)), float(fte(y)); c = te - le; a, b = max(0, (z0 - le) / c), min(1, (z1 - le) / c); u = a + (b - a) * C.cosine_spacing(n)
    yt, _ = C.naca(u, 0.10 * min(1, 1.35 / c)); yt = np.maximum(yt, 0.0022); x, z = yt * c * k, le + u * c
    return np.concatenate([np.stack([x[::-1], np.full(n + 1, y), z[::-1]], 1), np.stack([-x[1:], np.full(n, y), z[1:]], 1)], 0)


s_c0 = lambda x: 2.98 + 0.30 * np.abs(x) + 0.20 * np.clip((np.abs(x) - 1.38) / 0.24, 0, 1) ** 2
s_c1 = lambda x: 4.10 + 0.045 * np.abs(x)


def stab_ring(x, a, n=9):
    le, te = float(s_c0(x)), float(s_c1(x)); c = te - le; u0, u1 = (0, (STAB_H - 0.012 - le) / c) if a == 0 else ((STAB_H - le) / c, 1); u = u0 + (u1 - u0) * C.cosine_spacing(n)
    k = math.sqrt(max(0.04, 1 - max(0, (abs(x) - 1.48) / 0.14) ** 2)); yt, _ = C.naca(u, 0.095); yt = np.maximum(yt, 0.002) * k
    return np.concatenate([np.stack([np.full(n + 1, x), STAB_Y + yt[::-1] * c, le + u[::-1] * c], 1), np.stack([np.full(n, x), STAB_Y - yt[1:] * c, le + u[1:] * c], 1)], 0)


def closed(ctx, name, P, parent=None):
    P = np.array(P); P = np.concatenate([P, P[:, :1]], 1); o = grid_mesh(ctx.n(name), P, ctx.c, zone=Z['paint'], mats=[ctx.M['Paint']], parent=parent, weld=1e-5); C.add_caps(o, True, True); recalc(o); o.data.set_sharp_from_angle(angle=math.radians(40)); return o


def build_tail(ctx):
    M, body, root = ctx.M, ctx.nodes['Body'], ctx.root
    closed(ctx, 'body.fin', [fin_ring(y, -9, FIN_H - 0.012) for y in np.concatenate([np.linspace(0.30, 0.95, 9), np.linspace(1.05, 1.68, 6)])], body)
    r = closed(ctx, 'Rudder', [fin_ring(y, FIN_H, 9, n=7) for y in np.linspace(0.40, 1.60, 12)]); at = (0, 1.0, FIN_H); G._set_origin(r, at); r.parent = root; place(r, at, root); ctx.nodes['Rudder'] = r
    # the bullet where the tailplane sits
    t = np.linspace(0, 1, 15); prof = [(0.062 * math.sin(math.pi * q ** 0.75) ** 0.62, q * 1.42) for q in t]; prof[0] = (0, 0); prof[-1] = (0, 1.42)
    o = lathe(ctx.n('body.bullet'), prof, ctx.c, seg=16, axis_o=(0, STAB_Y, 2.80), axis_d=(0, 0, 1), zone=Z['paint'], mats=[M['Paint']], parent=body); recalc(o)
    xs = np.array([0.0, 0.2, 0.45, 0.7, 0.95, 1.2, 1.38, 1.46, 1.52, 1.57, 1.605, 1.62])
    closed(ctx, 'body.stab', [stab_ring(x, 0) for x in np.concatenate([-xs[::-1], xs[1:]])], body)
    parts = [closed(ctx, f'elev{sd}', [stab_ring(sd * x, 1, 7) for x in np.concatenate([[0.075], xs[1:]])]) for sd in (1, -1)]
    e = C.join(parts, ctx.n('Elevator')); at = (0, STAB_Y, STAB_H); G._set_origin(e, at); e.parent = root; place(e, at, root); ctx.nodes['Elevator'] = e


# ---------------------------------------------------------------- the wheels
def leg_axis(tag):
    if tag == 'N':
        return np.array([0, -0.40, -2.58]), np.array([0, GROUND_N + RN, NOSEZ])
    s = 1 if tag == 'R' else -1; return np.array([s * 1.10, -0.335, 0.12]), np.array([s * MAIN[0], GROUND_M + RT, MAIN[1]])


def leg_parts(ctx, tag):
    M = [ctx.M['Parts']]; piv, axle = leg_axis(tag); s = {'R': 1, 'L': -1, 'N': 0}[tag]; n = lambda k: ctx.n(k + tag); d = axle - piv
    if tag == 'N':
        crown = axle + [0, 0.225, 0.012]
        p = [cylinder(n('l1'), ctx.c, piv, piv + (crown - piv) * 0.62, 0.030, seg=14, bevel=0.004, zone=Z['paint_white'], mats=M), cylinder(n('l2'), ctx.c, piv + (crown - piv) * 0.55, crown, 0.021, seg=12, zone=Z['chrome'], mats=M),
             cylinder(n('l3'), ctx.c, piv + [-0.06, 0, 0], piv + [0.06, 0, 0], 0.018, seg=10, zone=Z['steel'], mats=M), box(n('l4'), ctx.c, (0.150, 0.038, 0.06), at=crown, bevel=0.012, seg=2, zone=Z['paint_white'], mats=M),
             cylinder(n('l5'), ctx.c, axle - [0.073, 0, 0], axle + [0.073, 0, 0], 0.011, seg=10, zone=Z['steel'], mats=M), sweep(n('l7'), [piv + [0, -0.12, 0.02], (piv + crown) / 2 + [0, -0.02, 0.09], crown + [0, 0.02, 0.02]], ctx.c, radius=0.009, seg=8, zone=Z['steel'], mats=M)]
        for g in (1, -1): p.append(sweep(n(f'l6{g}'), [crown + [g * 0.066, 0, 0], axle + [g * 0.066, 0, 0]], ctx.c, rad_fn=lambda t: (0.008, 0.021), section=flat(), up=(0, 0, 1), zone=Z['paint_white'], mats=M))
        return p, piv, axle
    # a trailing link: a sturdy post, and an arm behind it that carries the wheel over rough ground
    knee = np.array([axle[0] - s * 0.10, axle[1] + 0.10, axle[2] - 0.20]); top = piv
    # the post in a streamlined fairing down to a steel collar at the knee
    p = [sweep(n('l1'), [top, top + (knee - top) * 0.5, top + (knee - top) * 0.88], ctx.c, rad_fn=lambda t: (0.036, 0.066 - 0.012 * t), seg=18, up=(0, 0, 1), zone=Z['paint_white'], mats=M), cylinder(n('l4'), ctx.c, top + (knee - top) * 0.84, knee, 0.041, seg=16, bevel=0.005, zone=Z['steel'], mats=M), cylinder(n('l3'), ctx.c, piv + [0, 0, -0.09], piv + [0, 0, 0.09], 0.022, seg=12, zone=Z['steel'], mats=M),
         sweep(n('l2'), [knee, (knee + axle) / 2 + [-s * 0.045, -0.02, 0], axle + [-s * 0.10, 0, 0]], ctx.c, rad_fn=lambda t: (0.026, 0.044 - 0.008 * t), section=flat(), up=(1, 0, 0), zone=Z['paint_white'], mats=M),
         cylinder(n('l5'), ctx.c, axle + [-s * 0.12, 0, 0], axle + [s * 0.05, 0, 0], 0.014, seg=10, zone=Z['steel'], mats=M),
         cylinder(n('l6'), ctx.c, top + (knee - top) * 0.45 + [0, 0, 0.02], axle + [-s * 0.10, 0.03, -0.03], 0.023, seg=12, zone=Z['chrome'], mats=M), cylinder(n('l8'), ctx.c, knee - [0.052, 0, 0], knee + [0.052, 0, 0], 0.027, seg=12, zone=Z['steel'], mats=M)]
    return p, piv, axle


def ss(a, b, x):
    t = min(1, max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t)


def skin_under(ctx, x, z):
    """the height of the aircraft's painted skin straight above a point below it"""
    if not hasattr(ctx, 'bvh'):
        from mathutils.bvhtree import BVHTree
        bpy.context.view_layer.update(); V, T = [], []
        for o in bpy.data.objects:
            if o.type == 'MESH' and o.name.split(f'{ID}.', 1)[-1].startswith(('body.hull', 'body.wing', 'body.wroot', 'Flap')):
                k = len(V); V += [o.matrix_world @ v.co for v in o.data.vertices]; T += [tuple(k + i for i in p.vertices) for p in o.data.polygons]
        ctx.bvh = BVHTree.FromPolygons(V, T)
    hit = ctx.bvh.ray_cast((x, -z, -3.0), (0, 0, 1))[0]      # (Blender's frame: z up)
    assert hit is not None, ('no skin above', x, z)
    return hit.z


def build_gear(ctx):
    M, root = ctx.M, ctx.root
    for tag in ('R', 'L', 'N'):
        s = {'R': 1, 'L': -1, 'N': 0}[tag]; p, piv, axle = leg_parts(ctx, tag); g = empty(ctx.n('Gear' + tag), ctx.c, at=piv, parent=root, size=0.2); ctx.nodes['Gear' + tag] = g
        lg = C.join(p, ctx.n('Leg' + tag)); G._set_origin(lg, piv); lg.parent = g; place(lg, piv, g); lg.data.set_sharp_from_angle(angle=math.radians(40)); ctx.nodes['Leg' + tag] = lg
        R, W = (RN, WN) if tag == 'N' else (RT, WT); w = G.wheel(ctx, 'Wheel' + tag, axle, R, W, g); ctx.nodes['Wheel' + tag] = w
        # folded (turned about x, y, z by radians): the mains inwards into the wing's root, the nose wheel forwards into the nose
        g['fold'] = [1.80, 0.0, 0.0] if tag == 'N' else [0.0, 0.0, -s * 1.545]; w['fold'] = [0.0, 0.0, 0.0]
        # folded, no part of the wheel or its leg may show under the skin
        turn = [lambda v: (v[0], v[1] * math.cos(1.80) - v[2] * math.sin(1.80), v[1] * math.sin(1.80) + v[2] * math.cos(1.80)), lambda v: (v[0] * math.cos(1.545) + s * v[1] * math.sin(1.545), -s * v[0] * math.sin(1.545) + v[1] * math.cos(1.545), v[2])][abs(s)]
        bpy.context.view_layer.update(); out = 0
        for q in [o.matrix_world @ v.co for o in (lg, w) for v in o.data.vertices]:
            u = np.add(turn((q.x - piv[0], q.z - piv[1], -q.y - piv[2])), piv); out = max(out, skin_under(ctx, u[0], u[2]) - u[1])
        assert out < 0.004, ('the folded wheel shows', tag, round(out, 3))
        ctx.gear[tag] = dict(pivot=piv, axle=axle, R=R, W=W, x=axle[0], z=axle[2])
        # the dark openings they fold into, seen while the wheels are down (the game shrinks them away once they are up)
        # laid on the skin itself: a grid over the opening's outline, each point dropped onto the body or wing from below
        if s: a = np.linspace(0.12, 1.16, 27); lim = lambda x: (-0.12 + 0.14 * ss(0.58, 0.68, x), 0.36 - 0.12 * ss(0.58, 0.68, x)); at = (s * 0.6, skin_under(ctx, s * 0.6, 0.12), 0.12)
        else: a = np.linspace(-3.40, -2.50, 19); lim = lambda z: (-(0.055 + 0.045 * ss(-3.40, -3.12, z) - 0.03 * ss(-2.64, -2.50, z)), 0.055 + 0.045 * ss(-3.40, -3.12, z) - 0.03 * ss(-2.64, -2.50, z)); at = (0, skin_under(ctx, 0, -2.9), -2.9)
        P = []
        for u in a:
            lo, hi = lim(u)
            P.append([(s * u, skin_under(ctx, s * u, v), v) if s else (v, skin_under(ctx, v, u), u) for v in np.linspace(lo, hi, 9 if s else 7)])
        P = np.array(P); P[..., 1] -= 0.005; V2 = P.reshape(-1, 3)
        o = make_mesh(ctx.n('Well' + tag), V2, C.grid_faces(P.shape[0], P.shape[1]), ctx.c, uv=V2[:, [0, 2]], zone=Z['cavity'], mats=[M['Trim']], origin=at, parent=root, smooth=False); up_facing(o, -1); ctx.nodes['Well' + tag] = o


# ---------------------------------------------------------------- lights
def build_lights(ctx):
    M, nodes, body, root = ctx.M, ctx.nodes, ctx.nodes['Body'], ctx.root
    def lamp(nm, at, r, zone, f):
        o = lathe(ctx.n('body.l_' + nm), [(r * 1.05, -0.006), (r, 0.0), (r * 0.86, r * 0.45), (r * 0.5, r * 0.78), (0, r * 0.88)], ctx.c, seg=14, axis_o=at, axis_d=f, zone=Z[zone], mats=[M['Trim']], parent=body); recalc(o); nodes[nm] = empty(ctx.n(nm), ctx.c, at=at, parent=root, size=0.05)
    for tag, sd in (('L', -1), ('R', 1)):
        x = 4.66; lamp('Nav' + tag, (sd * x, float(wy(x)) + 0.005, float(wle(x)) + 0.02), 0.024, 'lens_red' if sd < 0 else 'lens_green', (sd * 0.7, 0, -1)); x = 4.60; lamp('Strobe' + tag, (sd * x, wtop(x, float(wte(x)) - 0.18), float(wte(x)) - 0.18), 0.018, 'lens_clear', (0, 1, 0))
    lamp('Beacon', (0, STAB_Y + 0.062, 3.42), 0.024, 'lens_red', (0, 1, 0)); lamp('TailLight', (0, STAB_Y, 4.20), 0.018, 'lens_clear', (0, 0, 1))
    for nm, x in (('LandingLight', -0.085), ('TaxiLight', 0.085)): lamp(nm, (x, -0.245, -3.745 + 0.02), 0.036, 'landing_lens', (0, 0.08, -1))


# ---------------------------------------------------------------- the cabin
PANEL_W, PANEL_H = 0.90, 0.90 * 300 / 1024
PANEL_C, TILT, FLOOR = np.array([0, 0.115, -1.76]), -0.30, -0.50


def build_cockpit(ctx):
    M = ctx.M; I = [M['Interior']]; ck = empty(ctx.n('Cockpit'), ctx.c, parent=ctx.root, size=0.3); ctx.nodes['Cockpit'] = ck; n = lambda s: ctx.n('cockpit.' + s)
    def ib(name, size, at, zone, bevel=0.01, seg=2, rot=None): return box(n(name), ctx.c, size, at=at, bevel=bevel, seg=seg, zone=zone, mats=I, parent=ck, rot=rot)
    def knob(name, prof, at, d, zone, seg=20): return lathe(n(name), prof, ctx.c, seg=seg, axis_o=at, axis_d=d, zone=zone, mats=I, parent=ck)
    ZZ = np.array([-2.45] + [z for z in STATIONS if CAN0 <= z <= -0.12]); inx = lambda y, z, g=0.028: max(0.02, body_x(y, z) - g)
    for sd in (1, -1):
        P = [[(sd * (inx(y, z) - 0.010 * math.sin(math.pi * t)), y, z) for t, y in ((t, FLOOR + (float(SILL(z)) + 0.008 - FLOOR) * t) for t in np.linspace(0, 1, 9))] for z in ZZ]
        o = grid_mesh(n(f'side{sd}'), np.array(P), ctx.c, zone=Z['int_plastic'], mats=I, parent=ck); face_to(o, (0, 0.1, -1.1))
        q = np.array([(sd * (float(SW(z)) - 0.022), float(SILL(z)) + 0.004, z) for z in ZZ if z > -2.0]); sweep(n(f'sill{sd}'), q, ctx.c, rad_fn=lambda t: (0.026, 0.011), section=flat(), up=(0, 1, 0), zone=Z['int_glare'], mats=I, parent=ck)
        ib(f'arm{sd}', (0.05, 0.045, 0.50), (sd * 0.655, -0.03, -0.96), Z['int_leather'], 0.018, 3); ib(f'pocket{sd}', (0.018, 0.15, 0.34), (sd * (inx(-0.24, -1.45) - 0.016), -0.24, -1.45), Z['int_fabric'], 0.006, 1)
    V = []
    for z in ZZ: w = inx(FLOOR, z); V += [(-w, FLOOR, z), (0, FLOOR, z), (w, FLOOR, z)]
    o = make_mesh(n('floor'), np.array(V), C.grid_faces(len(ZZ), 3), ctx.c, uv=np.array(V)[:, [0, 2]], zone=Z['int_carpet'], mats=I, parent=ck); up_facing(o)
    for zz, nm, zn, top in ((-2.45, 'front', 'int_carpet', 0.02), (-0.13, 'back', 'int_fabric', 0.33)):
        R = np.array([(inx(y, zz), y, zz) for y in np.linspace(FLOOR, min(top, float(SILL(zz)) + 0.1), 9)]); L = R[::-1].copy(); L[:, 0] *= -1; ring = np.concatenate([R, L]); V = np.concatenate([ring, [ring.mean(0)]]); k = len(ring)
        o = make_mesh(n('bulk_' + nm), V, [(i, (i + 1) % k, k) for i in range(k)], ctx.c, uv=V[:, :2], zone=Z[zn], mats=I, parent=ck, weld=1e-5); face_to(o, (0, 0.0, -1.1))
    # a raised floor for bags behind the seats: the wing goes through under it
    q = [z for z in np.linspace(-0.60, -0.12, 6)]; bag = lambda y, z: [(x * inx(y, z, 0.02), y, z) for x in np.linspace(-1, 1, 7)]
    o = grid_mesh(n('bags'), np.array([bag(FLOOR, q[0])] + [bag(-0.19, z) for z in q]), ctx.c, zone=Z['int_carpet'], mats=I, parent=ck); up_facing(o); o.data.set_sharp_from_angle(angle=math.radians(40))
    # the shelf behind the seats, up to the canopy's back edge
    q = [half_ring(z) for z in np.linspace(-0.13, 0.30, 6)]; P = [[(x * (h[ROW_SILL][0] - 0.03), h[ROW_SILL][1] + 0.02, h[ROW_SILL][2]) for x in np.linspace(-1, 1, 9)] for h in q]; o = grid_mesh(n('shelfback'), np.array(P), ctx.c, zone=Z['int_carpet'], mats=I, parent=ck); up_facing(o)
    # and the wall that closes the cabin off from the tail under the canopy's back edge
    h = half_ring(CAN1)[ROW_SILL:] * [0.985, 1, 1] - [0, 0.012, 0.010]; L = h[::-1][1:].copy(); L[:, 0] *= -1; ring = np.concatenate([h, L]); V = np.concatenate([ring, [ring.mean(0)]]); k = len(ring)
    o = make_mesh(n('bulk_rear'), V, [(i, (i + 1) % k, k) for i in range(k)], ctx.c, uv=V[:, :2], zone=Z['int_fabric'], mats=I, parent=ck, weld=1e-5); face_to(o, (0, 0.5, -1.1))
    # the panel, low, with a soft hood; the live face; under it the start button and the lamps
    R = rx(TILT); ib('panel', (0.96, PANEL_H + 0.03, 0.05), PANEL_C + R @ [0, 0, -0.028], Z['int_panel'], 0.024, 3, R)
    for nm, sx, sy, dx, dy in (('t', PANEL_W + 0.03, 0.013, 0, PANEL_H / 2 + 0.006), ('b', PANEL_W + 0.03, 0.013, 0, -PANEL_H / 2 - 0.006), ('l', 0.013, PANEL_H, -PANEL_W / 2 - 0.006, 0), ('r', 0.013, PANEL_H, PANEL_W / 2 + 0.006, 0)):
        ib('bz_' + nm, (sx, sy, 0.010), PANEL_C + R @ [dx, dy, 0.003], Z['int_glare'], 0.003, 1, R)
    h0 = half_ring(CAN0)[ROW_SILL:]; front = np.array([[np.interp(t, np.linspace(0, 1, len(h0)), h0[:, k]) for k in range(3)] for t in np.linspace(0, 1, 15)]); front[:, 0] = np.maximum(0, front[:, 0] - 0.018); front[:, 1] -= 0.012; front[:, 2] += 0.012
    topy, bz = float((PANEL_C + R @ [0, PANEL_H / 2, 0])[1]) + 0.040, -1.735; y0 = float(SILL(bz)) - 0.03; sx = inx(y0, bz, 0.03)
    back = np.array([(sx * max(0, math.cos(t * math.pi / 2)) ** 0.28, y0 + (topy - y0) * math.sin(t * math.pi / 2) ** 0.4, bz) for t in np.linspace(0, 1, 15)]); rows = []
    for u, up in ((0.0, -0.030), (0.0, -0.012), (0.035, 0.0), (0.12, 0.004), (0.35, 0.0), (0.65, 0.0), (0.86, 0.0), (1.0, 0.0)):
        r = back * (1 - u) + front * u; r[:, 1] += up * np.linspace(0, 1, 15) ** 0.5; r[:, 2] += 0.012 if up == -0.012 else 0.004 if up == -0.030 else 0; L = r[::-1][1:].copy(); L[:, 0] *= -1; rows.append(np.concatenate([r, L]))
    o = grid_mesh(n('hood'), np.array(rows), ctx.c, zone=Z['int_glare'], mats=I, parent=ck); up_facing(o); o.data.set_sharp_from_angle(angle=math.radians(50))
    q = np.array(rows[0]); q2 = q.copy(); q2[:, 2] -= 0.10; o = grid_mesh(n('hoodin'), np.array([q, q2]), ctx.c, zone=Z['int_glare'], mats=I, parent=ck); face_to(o, (0, -0.1, -1.6))
    ib('shelf', (1.0, 0.075, 0.05), (0, -0.075, -1.755), Z['int_panel'], 0.016, 2)
    for k in range(6): ib(f'sw{k}', (0.022, 0.034, 0.014), (-0.44 + k * 0.042, -0.075, -1.726), Z['int_knob'], 0.004, 1)
    knob('start', [(0, 0.0), (0.021, 0.0), (0.021, 0.012), (0.017, 0.016), (0.0, 0.016)], (-0.14, -0.075, -1.73), (0, 0, 1), Z['lens_red'])
    for k, x in enumerate((0.16, 0.26, 0.36)): knob(f'knob{k}', [(0, 0.0), (0.020, 0.0), (0.017, 0.024), (0.0, 0.026)], (x, -0.075, -1.73), (0, 0, 1), Z['int_knob'], 18)
    # the console between the seats: throttle, flaps and air brake side by side, each with its own shape of handle
    ib('console', (0.19, 0.29, 0.92), (0, FLOOR + 0.145, -1.20), Z['int_plastic'], 0.028, 3); ib('consoletop', (0.165, 0.010, 0.86), (0, FLOOR + 0.294, -1.20), Z['int_panel'], 0.004, 1)
    y = FLOOR + 0.29
    # apart by a hand's width: a black T with a coral cap (power), a cream paddle (flaps), a red ball (air brake), each on a plate of its colour
    for nm, x, zz, hgt, plate in (('thr', -0.046, -1.36, 0.125, 'int_belt'), ('flp', 0.046, -1.40, 0.100, 'paint_white'), ('brk', 0.046, -1.25, 0.100, 'int_red')):
        cylinder(n(nm), ctx.c, (x, y, zz), (x, y + hgt, zz), 0.0070, seg=10, zone=Z['int_metal'], mats=I, parent=ck)
        for sx in (1, -1): ib(f'{nm}gate{sx}', (0.005, 0.004, 0.105), (x + sx * 0.0135, y + 0.0095, zz), Z[plate], 0.0015, 1)
        ib(f'{nm}slot', (0.016, 0.003, 0.100), (x, y + 0.0095, zz), Z['int_glare'], 0.001, 1)
    ib('thrk', (0.070, 0.044, 0.050), (-0.046, y + 0.142, -1.36), Z['int_knob'], 0.016, 3); ib('thrc', (0.050, 0.006, 0.032), (-0.046, y + 0.1645, -1.36), Z['int_belt'], 0.0025, 2)
    ib('flpk', (0.034, 0.022, 0.072), (0.046, y + 0.108, -1.40), Z['paint_white'], 0.008, 3); knob('brkk', [(0.0, -0.021), (0.0105, -0.0182), (0.0182, -0.0105), (0.021, 0.0), (0.0182, 0.0105), (0.0105, 0.0182), (0.0, 0.021)], (0.046, y + 0.112, -1.25), (0, 1, 0), Z['int_red'], 18)
    knob('cup', [(0.030, 0.006), (0.040, 0.006), (0.041, 0.0), (0.041, -0.004), (0.030, -0.004)], (0, FLOOR + 0.302, -0.98), (0, 1, 0), Z['int_metal'])
    for sd in (1, -1):
        x = sd * 0.30
        sweep(n(f'stick{sd}'), [(x, FLOOR + 0.02, -1.50), (x, FLOOR + 0.20, -1.50), (x, FLOOR + 0.33, -1.45), (x, FLOOR + 0.39, -1.425)], ctx.c, radius=0.012, seg=10, zone=Z['int_metal'], mats=I, parent=ck)
        sweep(n(f'grip{sd}'), [(x, FLOOR + 0.37, -1.432), (x, FLOOR + 0.42, -1.413), (x, FLOOR + 0.48, -1.398), (x, FLOOR + 0.515, -1.402)], ctx.c, rad_fn=lambda t: (0.017 + 0.004 * math.sin(3.1 * t), 0.019 + 0.004 * math.sin(3.1 * t)), seg=12, zone=Z['int_knob'], mats=I, parent=ck)
        knob(f'boot{sd}', [(0.055, 0.0), (0.045, 0.02), (0.022, 0.055), (0.013, 0.075)], (x, FLOOR + 0.002, -1.50), (0, 1, 0), Z['int_leather'], 16)
        for p in (1, -1):
            ib(f'pedal{sd}{p}', (0.078, 0.12, 0.016), (x + p * 0.085, -0.34, -2.10), Z['int_metal'], 0.005, 1, rx(-0.5)); cylinder(n(f'parm{sd}{p}'), ctx.c, (x + p * 0.085, FLOOR + 0.01, -2.17), (x + p * 0.085, -0.35, -2.11), 0.008, seg=8, zone=Z['int_metal'], mats=I, parent=ck)
        # the seat: a shell with cushions and a belt, a little reclined
        rb = rx(0.24); b0 = np.array([x, 0.135, -0.80 + 0.03])
        ib(f'cush{sd}', (0.44, 0.09, 0.52), (x, -0.235, -1.13), Z['int_leather'], 0.036, 4, rx(0.15)); ib(f'shell{sd}', (0.48, 0.05, 0.56), (x, -0.29, -1.12), Z['int_plastic'], 0.02, 2, rx(0.15))
        ib(f'back{sd}', (0.42, 0.68, 0.085), b0, Z['int_leather'], 0.036, 4, rb); ib(f'bshell{sd}', (0.45, 0.65, 0.05), b0 + rb @ [0, -0.02, 0.05], Z['int_plastic'], 0.02, 2, rb)
        for g in (1, -1):
            ib(f'bol{sd}{g}', (0.055, 0.46, 0.075), b0 + rb @ [g * 0.20, -0.05, -0.035], Z['int_leather'], 0.026, 3, rb); ib(f'sbol{sd}{g}', (0.055, 0.055, 0.44), (x + g * 0.20, -0.195, -1.14), Z['int_leather'], 0.024, 3, rx(0.15))
            sweep(n(f'belt{sd}{g}'), np.array([b0 + rb @ [g * 0.075, 0.34, -0.052], b0 + rb @ [g * 0.07, 0.05, -0.054], b0 + rb @ [g * 0.04, -0.19, -0.052], (x, -0.170, -1.09)]), ctx.c, rad_fn=lambda t: (0.021, 0.0025), up=(0, 0, 1), section=flat(1), zone=Z['int_belt'], mats=I, parent=ck)
            cylinder(n(f'post{sd}{g}'), ctx.c, b0 + rb @ [g * 0.06, 0.31, 0.0], b0 + rb @ [g * 0.06, 0.43, 0.0], 0.006, seg=8, zone=Z['int_metal'], mats=I, parent=ck)
        ib(f'head{sd}', (0.24, 0.15, 0.075), b0 + rb @ [0, 0.47, -0.005], Z['int_leather'], 0.032, 4, rb); ib(f'lap{sd}', (0.38, 0.006, 0.045), (x, -0.184, -1.11), Z['int_belt'], 0.002, 1, rx(0.15)); ib(f'buckle{sd}', (0.05, 0.012, 0.05), (x, -0.173, -1.09), Z['int_metal'], 0.005, 1, rx(0.15)); ib(f'base{sd}', (0.34, 0.16, 0.48), (x, FLOOR + 0.08, -1.10), Z['int_plastic'], 0.02, 1)
    hw, hh = PANEL_W / 2, PANEL_H / 2; Vp = np.array([[-hw, -hh, 0], [hw, -hh, 0], [hw, hh, 0], [-hw, hh, 0]]) @ R.T + PANEL_C + R @ [0, 0, 0.0015]
    ctx.nodes['PanelFace'] = make_mesh(ctx.n('PanelFace'), Vp, [(0, 1, 2, 3)], ctx.c, uv=np.array([[0, 0], [1, 0], [1, 1], [0, 1]]), zone=Z['int_screen'], mats=[M['PanelScreen']], origin=PANEL_C, parent=ck, smooth=False)
    def control(name, parts, at):
        o = C.join([bpy.data.objects[n(q)] for q in parts], ctx.n(name)); G._set_origin(o, at); o.parent = ck; place(o, at, ck); ctx.nodes[name] = o
    for t, sd in (('R', 1), ('L', -1)):
        control('Stick' + t, [f'stick{sd}', f'grip{sd}'], (sd * 0.30, FLOOR + 0.03, -1.50))
        for u, p in (('R', 1), ('L', -1)): control('Pedal' + t + u, [f'pedal{sd}{p}', f'parm{sd}{p}'], (sd * 0.30 + p * 0.085, FLOOR + 0.01, -2.17))
    control('Throttle', ['thrk', 'thr', 'thrc'], (-0.046, y - 0.03, -1.36)); control('FlapLever', ['flpk', 'flp'], (0.046, y - 0.03, -1.40)); control('BrakeLever', ['brkk', 'brk'], (0.046, y - 0.03, -1.25)); control('StartButton', ['start'], (-0.14, -0.075, -1.73))


CONTROLS_IN = ('StickR', 'StickL', 'PedalRR', 'PedalRL', 'PedalLR', 'PedalLL', 'Throttle', 'FlapLever', 'BrakeLever', 'StartButton')


def cabin_fit():
    """the room round the pilot, measured off the finished meshes with the Tide Runner's own ruler"""
    import amphibian_build as A
    keep = A.ID, A.EYE; A.ID, A.EYE = ID, EYE; o = bpy.data.objects[f'{ID}.FlapLever']; o.name = f'{ID}.WheelLever'      # (the ruler looks for a lever by that name)
    try: A.cabin_fit()
    finally: o.name = f'{ID}.FlapLever'; A.ID, A.EYE = keep


def build():
    C.clear_coll(ID); ctx = Ctx(); B.mats(ctx)
    ctx.root = empty(ID, ctx.c, size=0.5); ctx.nodes['Body'] = empty(ctx.n('Body'), ctx.c, parent=ctx.root, size=0.3)
    build_body(ctx); build_scoop(ctx); build_wing(ctx); build_tail(ctx); build_gear(ctx); build_lights(ctx); build_cockpit(ctx)
    bpy.context.view_layer.update(); return ctx
