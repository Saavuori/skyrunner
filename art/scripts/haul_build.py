# Sky Runner aircraft: the Haul Runner, a freighter with four engines. An original design: a round-shouldered body with a
# flat floor one can walk through, a high straight wing with four slim engines ahead of it, two pairs of wheels in pods at
# the body's sides, a tail that sweeps up over a ramp. The pilot sits in the middle of a wide glass nose, on a step above the
# floor, and looks 12 degrees down over it. Built in the GAME frame (Y up, metres, nose to -Z, right wing +X). The seat, the
# panel, the stick and the levers are the Loop Runner's (loop_build.py), moved.
#   blender -b --python art/scripts/haul_main.py -- [build] [tex] [export] [view:dir]
import math
import numpy as np
import bpy
import sr_common as C
from sr_common import make_mesh, grid_mesh, empty, place, sweep, lathe, box, cylinder
import sr_build as B
from sr_build import Z
import loop_build as L
from loop_build import ss, ellipse, span, tipx, CONTROLS_IN, cabin_fit
import sr_gear as G
from amphibian_build import cr, flat, clean, recalc, loose, solid, up_facing, face_to, rx

ID = 'haul'
GROUND = -2.40                          # the tyres' bottoms, legs at full reach (src/data/aircraft.js haul.body.at)
MAIN, NOSEZ = (1.95, 0.75), -6.10
RT, WT, RN, WN = 0.55, 0.30, 0.36, 0.20
SEAT = 0.46                            # the pilot sits on the left, the second seat is as far to the right
OFF = np.array([-SEAT, -0.40, -6.50])    # this pilot sits so far from where the Loop Runner's does
EYE = np.array([0.0, 0.72, 0.95]) + OFF
HUBS = [(sd * x, 1.24, -2.95) for x in (3.35, 6.60) for sd in (-1, 1)]; PROP_R, SR = 1.35, 0.235
DECK, STEP = -1.25, -0.80               # the hold's floor; the flight deck's, a step above it
BULK, LEDGE = -4.30, -4.75              # the wall between them; where the step is
HINGE, RAMP_END, RAMP_L = 4.30, 7.10, 3.0       # the ramp


class Ctx(L.Ctx):
    def __init__(self):
        self.id = ID; self.cfg = dict(engine='haul', paint=(0.10, 0.17, 0.13)); self.c = C.coll(ID); self.nodes = {}; self.gear = {}

    def n(self, name): return f'{ID}.{name}'


# ---------------------------------------------------------------- the body's lines
N0, N1 = -8.28, 10.30
KEEL = cr([(N0, -0.94), (-8.22, -1.05), (-8.05, -1.17), (-7.7, -1.33), (-7.2, -1.47), (-6.4, -1.57), (-5.0, -1.60), (2.3, -1.60), (3.3, -1.52), (4.30, -1.36), (5.2, -1.00), (6.2, -0.58), (7.10, -0.22), (8.2, 0.16), (9.3, 0.47), (N1, 0.70)])
BOT = cr([(N0, 0.02), (-8.05, 0.12), (-7.2, 0.45), (-6.0, 0.80), (-4.6, 1.05), (3.0, 1.12), (4.30, 1.12), (7.10, 0.92), (8.0, 0.55), (9.0, 0.22), (N1, 0.03)])
HW = cr([(N0, 0.16), (-8.22, 0.36), (-8.05, 0.60), (-7.7, 0.87), (-7.2, 1.08), (-6.6, 1.23), (-5.8, 1.33), (-4.8, 1.43), (-4.0, 1.46), (4.0, 1.46), (5.5, 1.38), (7.1, 1.16), (8.4, 0.80), (9.4, 0.46), (N1, 0.12)])
LOW = cr([(N0, -0.86), (-8.05, -0.88), (-7.2, -0.98), (-6.0, -1.08), (-4.6, -1.12), (3.0, -1.12), (4.3, -0.98), (5.5, -0.60), (7.1, 0.02), (8.4, 0.40), (N1, 0.80)])
SILL = cr([(N0, -0.80), (-8.05, -0.72), (-7.7, -0.56), (-7.2, -0.30), (-6.72, -0.055), (-6.3, -0.03), (-5.6, -0.03), (-4.55, -0.03), (-3.9, 0.30), (-3.5, 0.50), (4.3, 0.50), (6.0, 0.56), (7.4, 0.66), (8.6, 0.80), (N1, 0.92)])
TOP = cr([(N0, -0.74), (-8.22, -0.61), (-8.05, -0.50), (-7.7, -0.34), (-7.2, -0.155), (-6.72, 0.0), (-6.62, 0.09), (-6.3, 0.52), (-5.95, 0.88), (-5.6, 1.05), (-5.0, 1.15), (-4.0, 1.18), (-2.7, 1.22), (-1.7, 1.42), (-0.4, 1.56), (1.0, 1.56), (2.3, 1.42), (3.4, 1.26), (5.0, 1.18), (7.1, 1.16), (8.6, 1.13), (N1, 1.02)])
FULL = cr([(N0, 2.0), (-7.2, 2.1), (-6.3, 2.35), (-5.0, 2.6), (-3.0, 2.7), (4.0, 2.7), (7.0, 2.4), (N1, 2.0)])
NF, NC, NS, NU = 5, 6, 7, 13            # points: the flat bottom, its corner, the side, the top
ROW_B, ROW_C, ROW_S = NF - 1, NF + NC - 2, NF + NC + NS - 3
NROW = NF + NC + NS + NU - 3
CAN0, CANM, CAN1, CAN2 = -6.72, -5.72, -5.08, -4.55      # the windscreen, and the two side windows behind it
WINS = [(-3.30, -2.94), (-2.10, -1.74), (-0.90, -0.54), (1.60, 1.96), (2.80, 3.14)]     # the hold's windows
WY = 0.36                                                 # their height, down from the sill line
STATIONS = np.unique(np.round(np.concatenate([[N0, -8.27, -8.22, -8.15, -8.05, -7.9, -7.7, -7.45, -7.2, -6.95], np.linspace(CAN0, CANM, 11), [-5.65, -5.4, -5.15, CAN1, -5.0, -4.8, -4.62, CAN2, -4.42, BULK, -4.15, -3.9, -3.6], [z for w in WINS for z in w], [-2.5, -1.35, -0.1, 0.4, 0.9, 1.3, 2.35, 3.5, 3.9, HINGE, 4.6, 5.0, 5.4, 5.8, 6.2, 6.6, 6.9, RAMP_END, 7.3, 7.7, 8.2, 8.7, 9.2, 9.7, 10.1, 10.24, N1]]), 4))


def warp(z, s): return -0.10 * s ** 1.5 * math.exp(-((z - CAN0) / 0.22) ** 2)


def half_ring(z, inn=0.0):
    """the right half of the section at station z, keel to top; inn: the same, so far inside"""
    K, Bt, W, Y, S, T, n = (float(f(z)) for f in (KEEL, BOT, HW, LOW, SILL, TOP, FULL)); P = []
    if inn: K += inn; Bt = max(0.01, Bt - inn * 0.4); W = max(0.03, W - inn); T = min(T, 1.18) - inn; T = max(T, S + 0.02)
    for t in np.linspace(0, 1, NF): P.append((Bt * t, K, z))
    for a in np.linspace(0, math.pi / 2, NC)[1:]: P.append((Bt + (W - Bt) * math.sin(a) ** 0.85, Y - (Y - K) * max(0.0, math.cos(a)) ** 0.85, z))
    ys = np.concatenate([np.linspace(Y, S - WY, NS - 2), [S - WY / 2, S]]) if S - WY > Y + 0.05 else np.linspace(Y, S, NS); k = float(ss(-4.6, -6.4, z)) * 0.07
    for y in ys[1:]: P.append((W * (1 - k * ((y - Y) / max(0.01, S - Y)) ** 2), y, z))
    W2 = W * (1 - k)
    for a in np.linspace(0, math.pi / 2, NU)[1:]:
        s, c = math.sin(a), max(0.0, math.cos(a)); zz = z + warp(z, s); T2 = float(TOP(zz)) if not inn else T
        P.append((W2 * c ** (2 / n), S + (T2 - S) * s ** (2 / n), zz))
    return np.array(P)


def full(P): l = P[1:-1].copy(); l[:, 0] *= -1; return np.concatenate([P[::-1], l], 0)


def body_x(y, z): h = half_ring(z)[ROW_B:ROW_S + 1]; return float(np.interp(y, h[:, 1], h[:, 0]))


def body_top(x, z): h = half_ring(z)[ROW_S:][::-1]; return float(np.interp(abs(x), h[:, 0], h[:, 1]))


ROW_SIDEWIN = ROW_S + 5                 # how far up the side windows of the flight deck go


def opening(row, cz):
    """what the skin has there: 'glass', the ramp ('ramp'), or nothing"""
    if row >= ROW_S and CAN0 < cz < CANM: return 'glass'
    if ROW_S <= row < ROW_SIDEWIN and (CANM < cz < CAN1 or CAN1 + 0.05 < cz < CAN2): return 'glass'
    if row in (ROW_S - 1, ROW_S - 2) and any(a < cz < b for a, b in WINS): return 'glass'
    if row < ROW_B and HINGE < cz < RAMP_END: return 'ramp'
    return None


def shell(inn=0.0):
    R = np.array([full(half_ring(z, inn)) for z in STATIONS]); n = R.shape[1]; row = np.concatenate([np.arange(NROW)[::-1], np.arange(1, NROW - 1)]); low = np.minimum(row, np.roll(row, -1))
    return R.reshape(-1, 3), n, low


def build_body(ctx):
    M, body, root = ctx.M, ctx.nodes['Body'], ctx.root; V, n, low = shell(); F, gF, rF = [], [], []
    for i in range(len(STATIONS) - 1):
        cz = (STATIONS[i] + STATIONS[i + 1]) / 2
        for j in range(n): {'glass': gF, 'ramp': rF, None: F}[opening(low[j], cz)].append((i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j))
    c0, c1 = len(V), len(V) + 1; last = (len(STATIONS) - 1) * n; V2 = np.concatenate([V, [V[:n].mean(0)], [V[last:last + n].mean(0)]], 0)
    F += [((j + 1) % n, j, c0) for j in range(n)] + [(last + j, last + (j + 1) % n, c1) for j in range(n)]
    h = make_mesh(ctx.n('body.hull'), V2, F, ctx.c, uv=V2[:, :2], zone=Z['paint'], mats=[M['Paint']], parent=body, weld=2e-4); loose(h); clean(h); h.data.set_sharp_from_angle(angle=math.radians(38))
    g = make_mesh(ctx.n('Glass'), V, gF, ctx.c, uv=V[:, :2], zone=Z['glass'], mats=[M['Glass']], parent=root); loose(g); C_out(g); ctx.nodes['Glass'] = g
    # the frames of the windscreen (its foot, its back) and round the side windows: thin, and none ahead
    for nm, z, r0, r1, w in (('f', CAN0, ROW_S, NROW, 0.022), ('b', CANM, ROW_S, NROW, 0.030), ('m', CAN1 + 0.04, ROW_S, ROW_SIDEWIN + 1, 0.036), ('e', CAN2, ROW_S, ROW_SIDEWIN + 1, 0.020)):
        q = half_ring(z)[r0:r1] + [0, 0.002, 0]; l = q[::-1].copy(); l[:, 0] *= -1; sets = [np.concatenate([q, l[1:]])] if r1 == NROW else [q, l]
        for k, p in enumerate(sets): sweep(ctx.n(f'body.cf{nm}{k}'), p, ctx.c, rad_fn=lambda t, w=w: (0.008, w), up=(0, 0, 1), section=flat(), zone=Z['paint'], mats=[M['Paint']], parent=body)
    for sd in (1, -1):
        for nm, r, z0, z1 in (('s', ROW_S, CAN0, CAN2), ('u', ROW_SIDEWIN, CANM, CAN2)): sweep(ctx.n(f'body.c{nm}{sd}'), [half_ring(z)[r] * [sd, 1, 1] + [sd * 0.001, 0, 0] for z in np.linspace(z0, z1, 12)], ctx.c, rad_fn=lambda t: (0.008, 0.020), up=(0, 1, 0), section=flat(), zone=Z['paint'], mats=[M['Paint']], parent=body)
        for k, (a, b) in enumerate(WINS):       # a rounded frame in each of the hold's windows, through the wall
            m, y1 = (a + b) / 2, float(SILL((a + b) / 2)); y0 = y1 - WY; r = 0.075; hw, hh = (b - a) / 2 - 0.004, WY / 2 - 0.004; out = []
            for cx, cy, a0 in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)): out += [(m + cx * (hw - r) + r * math.cos(math.radians(a0 + t)), (y0 + y1) / 2 + cy * (hh - r) + r * math.sin(math.radians(a0 + t))) for t in (0, 30, 60, 90)]
            sq = [(m + max(-1, min(1, (u - m) / (hw - 0.001) * 1.6)) * (hw + 0.016), (y0 + y1) / 2 + max(-1, min(1, (v - (y0 + y1) / 2) / (hh - 0.001) * 1.6)) * (hh + 0.016)) for u, v in out]; X = float(HW(m))
            P = np.array([[(sd * (X + dx), v, u) for u, v in ring] for dx, ring in ((0.001, sq), (0.010, sq), (0.012, out), (-0.095, out), (-0.100, sq), (-0.090, sq))]); o = grid_mesh(ctx.n(f'body.wf{sd}{k}'), P, ctx.c, cv=True, zone=Z['paint_white'], mats=[M['Trim']], parent=body); recalc(o); o.data.set_sharp_from_angle(angle=math.radians(40))
    # the ramp's underside: the body's own skin there, with an edge; it turns about the hinge line at the floor's end
    used = sorted({i for f in rF for i in f}); at = {i: k for k, i in enumerate(used)}; at_h = (0, DECK, HINGE)
    r = make_mesh(ctx.n('Ramp'), V[used] - [0, 0.004, 0], [[at[i] for i in f] for f in rF], ctx.c, uv=V[used][:, :2], zone=Z['paint'], mats=[M['Paint']], weld=2e-4); up_facing(r, -1); solid(r, 0.03); G._set_origin(r, at_h); r.parent = root; place(r, at_h, root); ctx.nodes['Ramp'] = r
    r['fold'] = [float(math.asin((float(KEEL(RAMP_END)) + 0.10 - DECK) / RAMP_L) + math.asin((DECK + 2.29) / RAMP_L)), 0.0, 0.0]; print('RAMP turns', [round(math.degrees(a), 1) for a in r['fold']])
    # two air scoops low on the nose, a radome's seam is painted; the wheels' pods
    for tag, sd in (('R', 1), ('L', -1)):
        zs = np.array([-1.35, -1.33, -1.25, -1.05, -0.75, -0.35, -0.02, 0.03, 0.10, 0.25, 0.75, 1.25, 1.40, 1.47, 1.52, 1.75, 2.10, 2.50, 2.80, 2.93, 2.96]); u = (zs + 1.35) / 4.31
        fat = lambda z: max(0.02, (1 - abs((z - 0.75) / 2.16) ** 3.2)) ** 0.62
        P = []
        for z in zs:
            f = fat(z); arch = float(ss(-0.04, 0.08, z) * ss(1.54, 1.42, z)); yb, yt, xo, xi = -1.52 - 0.47 * f, -1.42 + 0.56 * f, 1.36 + 1.06 * f, 1.18; yb = yb + (-1.19 - yb) * arch; ring = []
            for a in np.linspace(0, math.pi, 13): s, c = math.sin(a), math.cos(a); ring.append((sd * (xi + (xo - xi) * s ** 0.62), (yb + yt) / 2 + (yt - yb) / 2 * np.sign(c) * abs(c) ** 0.55, z))
            P.append(ring)
        o = grid_mesh(ctx.n('body.pod' + tag), np.array(P), ctx.c, cv=True, zone=Z['paint'], mats=[M['Paint']], parent=body); C.add_caps(o, True, True); recalc(o); o.data.set_sharp_from_angle(angle=math.radians(38))
        ff = o.data.attributes['zone'].data
        for p in o.data.polygons:                  # the arch over the wheels is dark
            cz, cy = -p.center.y, p.center.z
            if (0.02 < cz < 1.48 and p.normal.z < -0.5) or (cy < -1.22 and (-0.03 < cz < 0.11 or 1.39 < cz < 1.53) and abs(p.normal.y) > 0.7): ff[p.index].value = Z['cavity']


def C_out(g):
    """the glass faces out: every face away from the body's middle line"""
    import bmesh
    bm = bmesh.new(); bm.from_mesh(g.data)
    for f in bm.faces:
        c = f.calc_center_median(); d = (c.x, 0.3 * min(0, -c.y + 6.5) * 0, c.z - 0.1)
        if f.normal.x * d[0] + f.normal.z * d[2] < 0: f.normal_flip()
    bm.to_mesh(g.data); bm.free()


# ---------------------------------------------------------------- the wing and the engines
class High(L.Wing):
    """a long straight wing that lies on the body's shoulders: a little taper, a little up towards its ends"""
    def __init__(s): super().__init__(-1.35, 2.05, lambda x: 1.30 + 0.022 * np.abs(x), 11.9, 0.9, 0.16)
    def le(s, x): return -1.35 + 0.040 * np.abs(x) + 0.42 * s.r(x) ** 2.6
    def te(s, x): return 2.05 - 0.078 * np.abs(x) - 0.12 * s.r(x) ** 2.6
    def rib(s, x, z0=-9, z1=9, n=14):
        le, te = float(s.le(x)), float(s.te(x)); c = te - le; u0, u1 = max(0, (z0 - le) / c), min(1, (z1 - le) / c); u = u0 + (u1 - u0) * C.cosine_spacing(n)
        yt, yc = C.naca(u, 0.165 - 0.0035 * abs(float(x)), 0.024); y0 = float(s.y(x)); yt = np.maximum(yt, 0.0022)
        return np.concatenate([np.stack([y0 + (yc + yt) * c, le + u * c], 1)[::-1], np.stack([y0 + (yc - yt) * c, le + u * c], 1)[1:]], 0)


W = High(); HF, HA = 0.98, 0.76


def build_wings(ctx):
    M, body, root = ctx.M, ctx.nodes['Body'], ctx.root; flap, ail = (1.62, 7.45), (7.55, 11.05)
    for tag, sd in (('R', 1), ('L', -1)):
        span(ctx, f'body.wlo{tag}', W, sd * np.concatenate([[0.0, 0.8, 1.2, 1.6], np.linspace(2.2, 7.50, 10)]), -9, HF - 0.012, body, n=12)
        span(ctx, f'body.wroot{tag}', W, sd * np.array([0.0, 0.8, 1.2, 1.59]), HF - 0.013, 9, body, n=7)
        span(ctx, f'body.wout{tag}', W, sd * np.linspace(7.50, 11.08, 8), -9, HA - 0.012, body, n=12)
        span(ctx, f'body.wtip{tag}', W, sd * np.concatenate([[11.08], W.half - np.array([0.66, 0.52, 0.38, 0.26, 0.16, 0.085, 0.055, 0.032, 0.015, 0.004, 0.0])]), -9, 9, body, n=12, tip=True)
        for nm, (x0, x1), hz in (('Flap', flap, HF), ('Aileron', ail, HA)):
            xm = (x0 + x1) / 2; at = (sd * xm, (W.top(xm, hz) + W.bot(xm, hz)) / 2, hz); ctx.nodes[nm + tag] = span(ctx, nm + tag, W, sd * np.linspace(x0, x1, 10), hz, 9, root, at, n=7)
        zs = np.linspace(0.44, 0.80, 4); P = np.array([[(sd * x, W.top(x, z) + 0.005, z) for z in zs] for x in np.linspace(4.0, 6.0, 5)]); s = grid_mesh(ctx.n('Spoiler' + tag), P, ctx.c, zone=Z['paint'], mats=[M['Paint']]); up_facing(s); solid(s, 0.012)
        at = np.array([sd * 5.0, W.top(5.0, 0.44) + 0.005, 0.44]); G._set_origin(s, at); s.parent = root; place(s, at, root); ctx.nodes['Spoiler' + tag] = s
        for x, hz in ((2.3, HF), (4.95, HF), (7.1, HF), (8.4, HA), (10.4, HA)):       # the flaps' tracks, in slim fairings
            k = 1.0 if hz == HF else 0.6; y = W.bot(x, hz - 0.1); sweep(ctx.n(f'body.hinge{tag}{x}'), [(sd * x, y - 0.03 * k, hz - 0.55 * k + t * 1.05 * k) for t in np.linspace(0, 1, 7)], ctx.c, rad_fn=lambda t, k=k: (0.045 * k * (0.15 + math.sin(math.pi * min(1, 0.03 + 0.94 * t)) ** 0.7), 0.085 * k * (0.12 + math.sin(math.pi * min(1, 0.03 + 0.94 * t)) ** 0.7)), seg=10, up=(1, 0, 0), zone=Z['paint'], mats=[M['Paint']], parent=body)


def build_engines(ctx):
    M, body, root = ctx.M, ctx.nodes['Body'], ctx.root
    for k, hub in enumerate(HUBS):
        x, y, z0 = hub; sd = 1 if x > 0 else -1; tag = ('L', 'R')[sd > 0] + ('' if abs(x) < 5 else '2'); zf = z0 + 0.10
        # the engine's body, from behind the spinner to a point over the wing
        zs = [zf, zf + 0.02, zf + 0.10, zf + 0.30, zf + 0.65, zf + 1.1, zf + 1.6, zf + 2.2, zf + 2.8, zf + 3.35, zf + 3.7]; a = cr([(zf, 0.235), (zf + 0.02, 0.262), (zf + 0.10, 0.295), (zf + 0.65, 0.345), (zf + 1.6, 0.355), (zf + 2.8, 0.22), (zf + 3.7, 0.03)]); bb = cr([(zf, 0.235), (zf + 0.02, 0.262), (zf + 0.10, 0.300), (zf + 0.65, 0.385), (zf + 1.6, 0.40), (zf + 2.8, 0.22), (zf + 3.7, 0.03)]); cy = cr([(zf, y), (zf + 0.65, y - 0.02), (zf + 1.6, y + 0.02), (zf + 3.7, y + 0.20)])
        o = grid_mesh(ctx.n(f'body.nac{k}'), np.array([ellipse(x, float(cy(z)), z, float(a(z)), float(bb(z)), 24) for z in zs]), ctx.c, cv=True, zone=Z['paint'], mats=[M['Paint']], parent=body); C.add_caps(o, True, True); recalc(o); o.data.set_sharp_from_angle(angle=math.radians(42))
        # the air's way in under the spinner, and out beside: a broad dark exhaust on the outer side
        ci = y - 0.34; rows = [(zf + 0.75, 0.05, 0.06), (zf + 0.35, 0.20, 0.10), (zf + 0.08, 0.20, 0.098), (zf + 0.02, 0.193, 0.092), (zf, 0.178, 0.077), (zf + 0.02, 0.165, 0.064)]
        o = grid_mesh(ctx.n(f'body.nin{k}'), np.array([ellipse(x, ci + (0.10 if j == 0 else 0), z, p, q, 18) for j, (z, p, q) in enumerate(rows)]), ctx.c, cv=True, zone=Z['paint'], mats=[M['Paint']], parent=body); recalc(o); o.data.set_sharp_from_angle(angle=math.radians(55))
        o = grid_mesh(ctx.n(f'body.nic{k}'), np.array([ellipse(x, ci, z, p, q, 18) for z, p, q in ((zf + 0.02, 0.165, 0.064), (zf + 0.05, 0.160, 0.060), (zf + 0.10, 0.14, 0.05))]), ctx.c, cv=True, zone=Z['cavity'], mats=[M['Trim']], parent=body); C.add_caps(o, False, True); face_to(o, (x, ci, -9))
        p0 = np.array([x + sd * 0.26, y - 0.13, zf + 0.95]); sweep(ctx.n(f'body.ex{k}'), [p0, p0 + [sd * 0.09, -0.02, 0.12], p0 + [sd * 0.15, -0.03, 0.30], p0 + [sd * 0.17, -0.035, 0.52]], ctx.c, rad_fn=lambda t: (0.070, 0.095), seg=14, zone=Z['exhaust'], mats=[M['Trim']], parent=body)
        q = p0 + [sd * 0.17, -0.035, 0.5215]; cylinder(ctx.n(f'body.exc{k}'), ctx.c, q, q + [0, 0, 0.003], 0.058, seg=12, zone=Z['cavity'], mats=[M['Trim']], parent=body)
        p = empty(ctx.n('Prop' + tag), ctx.c, at=hub, parent=root, size=0.4, kind='ARROWS'); ctx.nodes['Prop' + tag] = p
        bl = G.blade_mesh(ctx, f'Blades{tag}', PROP_R, 0.255, 0.0, 4, hub_r=0.15, mirror=sd > 0, origin=hub, parent=p, zone=Z['blade'], pitch_p=2.2, nst=10, nring=6); bl['gltf_name'] = 'Blades'; ctx.nodes['Blades' + tag] = bl
        ctx.nodes['Spinner' + tag] = G.spinner(ctx, 'Spinner' + tag, hub, zf - 0.012, 0.50, SR, root, zone=Z['paint_white'])


# ---------------------------------------------------------------- the tail
FIN_H, STAB_Y, STAB_H = 10.10, 0.98, 9.62
L.FIN_H, L.STAB_Y, L.STAB_H = FIN_H, STAB_Y, STAB_H
fle = L.fle = cr([(0.85, 6.70), (1.20, 7.25), (1.55, 7.95), (2.0, 8.30), (3.0, 8.68), (4.0, 9.03), (5.0, 9.45)])
fte = L.fte = cr([(0.85, 10.60), (1.20, 10.72), (2.0, 10.82), (4.0, 10.98), (5.0, 11.00)])
s_r = lambda x: np.clip((np.abs(x) - 3.45) / 0.85, 0, 1)
s_c0 = lambda x: 8.22 + 0.155 * np.abs(x) + 0.26 * s_r(x) ** 2.6
s_c1 = lambda x: 10.34 - 0.055 * np.abs(x) - 0.08 * s_r(x) ** 2.8


def build_tail(ctx):
    M, body, root = ctx.M, ctx.nodes['Body'], ctx.root; k = lambda y: math.sqrt(max(0.03, 1 - max(0, (y - 4.80) / 0.20) ** 2)); ys = np.concatenate([np.linspace(1.0, 2.0, 6), np.linspace(2.4, 4.8, 6), [4.87, 4.93, 4.97, 4.99, 5.0]])
    L.closed(ctx, 'body.fin', [L.fin_ring(y, -9, FIN_H - 0.014, k=1.25 * k(y)) for y in ys], body)
    yr = np.concatenate([np.linspace(1.10, 4.8, 9), ys[-5:]]); r = L.closed(ctx, 'Rudder', [L.fin_ring(y, FIN_H, 12, n=7, k=1.25 * k(y)) for y in yr]); at = (0, 2.6, FIN_H); G._set_origin(r, at); r.parent = root; place(r, at, root); ctx.nodes['Rudder'] = r
    def ring(x, a, n=8):
        le, te = float(s_c0(x)), float(s_c1(x)); c = te - le; u0, u1 = (0, (STAB_H - 0.014 - le) / c) if a == 0 else ((STAB_H - le) / c, 1); u = u0 + (u1 - u0) * C.cosine_spacing(n); q = math.sqrt(max(0.03, 1 - max(0, (abs(x) - 4.18) / 0.12) ** 2)); yt, _ = C.naca(u, 0.115); yt = np.maximum(yt, 0.0022) * q; y = STAB_Y + 0.05 * max(0, abs(x) - 0.3)
        return np.concatenate([np.stack([np.full(n + 1, x), y + yt[::-1] * c, le + u[::-1] * c], 1), np.stack([np.full(n, x), y - yt[1:] * c, le + u[1:] * c], 1)], 0)
    xs = np.array([0.0, 0.5, 1.2, 2.0, 2.8, 3.45, 3.8, 4.05, 4.18, 4.24, 4.275, 4.295, 4.30])
    L.closed(ctx, 'body.stab', [ring(x, 0) for x in np.concatenate([-xs[::-1], xs[1:]])], body)
    e = C.join([L.closed(ctx, f'elev{sd}', [ring(sd * x, 1, 6) for x in xs[1:]]) for sd in (1, -1)], ctx.n('Elevator')); at = (0, STAB_Y, STAB_H); G._set_origin(e, at); e.parent = root; place(e, at, root); ctx.nodes['Elevator'] = e


# ---------------------------------------------------------------- the wheels: two on each leg
def build_gear(ctx):
    M, root = [ctx.M['Parts']], ctx.root
    for tag, s in (('R', 1), ('L', -1), ('N', 0)):
        R, Wd, half = (RN, WN, 0.165) if not s else (RT, WT, 0.205); n = lambda k: ctx.n(k + tag); axle = np.array([s * MAIN[0], GROUND + R, MAIN[1]]) if s else np.array([0, GROUND + R, NOSEZ]); piv = np.array([s * MAIN[0], -1.22, MAIN[1]]) if s else np.array([0, float(KEEL(NOSEZ)) + 0.05, NOSEZ - 0.10])
        k = 1.0 if s else 0.62; p = [cylinder(n('l1'), ctx.c, piv, piv + (axle - piv) * 0.58, 0.085 * k, seg=16, bevel=0.01, zone=Z['paint_white'], mats=M), cylinder(n('l2'), ctx.c, piv + (axle - piv) * 0.5, axle, 0.058 * k, seg=14, zone=Z['chrome'], mats=M), cylinder(n('l5'), ctx.c, axle - [half, 0, 0], axle + [half, 0, 0], 0.045 * k, seg=12, zone=Z['steel'], mats=M)]
        a, b = piv + (axle - piv) * 0.55 + [0, 0, 0.085 * k], axle + [0, 0.05, 0.05 * k]; m = (a + b) / 2 + [0, 0, 0.16 * k]; p += [sweep(n('l6'), [a, m], ctx.c, radius=0.020 * k, seg=8, zone=Z['steel'], mats=M), sweep(n('l7'), [m, b], ctx.c, radius=0.020 * k, seg=8, zone=Z['steel'], mats=M)]
        if s: p.append(cylinder(n('l8'), ctx.c, piv + [0, -0.05, -0.50], piv + (axle - piv) * 0.45 + [0, 0, -0.05], 0.035, seg=10, zone=Z['paint_white'], mats=M))
        else: p += [box(n(f'd{q}'), ctx.c, (0.012, 0.30, 0.80), at=(q * 0.33, -1.68, NOSEZ - 0.02), bevel=0.004, seg=1, zone=Z['paint'], mats=M) for q in (1, -1)] + [box(n('l9'), ctx.c, (0.10, 0.07, 0.05), at=piv + (axle - piv) * 0.35 + [0, 0, -0.08], bevel=0.015, seg=2, zone=Z['paint_white'], mats=M)]
        g = empty(ctx.n('Gear' + tag), ctx.c, at=piv, parent=root, size=0.2); ctx.nodes['Gear' + tag] = g
        lg = C.join(p, ctx.n('Leg' + tag)); G._set_origin(lg, piv); lg.parent = g; place(lg, piv, g); lg.data.set_sharp_from_angle(angle=math.radians(42)); ctx.nodes['Leg' + tag] = lg
        ws = [G.wheel(ctx, f'w{tag}{q}', axle + [q * half, 0, 0], R, Wd, g) for q in (1, -1)]; bpy.context.view_layer.update()
        for w in ws: w.data.transform(w.matrix_world); w.parent = None; w.matrix_world.identity()
        w = C.join(ws, ctx.n('Wheel' + tag)); G._set_origin(w, axle); w.parent = g; place(w, axle, g); ctx.nodes['Wheel' + tag] = w; ctx.gear[tag] = dict(pivot=piv, axle=axle, R=R, W=Wd, x=axle[0], z=axle[2], half=half)


def build_lights(ctx):
    M, nodes, body, root = ctx.M, ctx.nodes, ctx.nodes['Body'], ctx.root
    def lamp(nm, at, r, zone, f): o = lathe(ctx.n('body.l_' + nm), [(r * 1.05, -0.012), (r, 0.0), (r * 0.86, r * 0.45), (r * 0.5, r * 0.78), (0, r * 0.88)], ctx.c, seg=14, axis_o=at, axis_d=f, zone=Z[zone], mats=[M['Trim']], parent=body); recalc(o); nodes[nm] = empty(ctx.n(nm), ctx.c, at=at, parent=root, size=0.08)
    y = float(W.y(11.88))
    for tag, sd in (('L', -1), ('R', 1)): lamp('Nav' + tag, (sd * 11.87, y, -0.10), 0.040, 'lens_red' if sd < 0 else 'lens_green', (sd, 0, -0.35)); lamp('Strobe' + tag, (sd * 11.87, y, 0.10), 0.030, 'lens_clear', (sd, 0, 0.3))
    lamp('Beacon', (0, float(TOP(3.9)) - 0.005, 3.9), 0.050, 'lens_red', (0, 1, 0)); lamp('TailLight', (0, 0.86, N1 - 0.012), 0.028, 'lens_clear', (0, 0, 1))
    for nm, sd in (('LandingLight', -1), ('TaxiLight', 1)): lamp(nm, (sd * 1.72, -1.36, -1.10), 0.085, 'landing_lens', (0, 0, -1))


# ---------------------------------------------------------------- the inside: the shell's lining, the flight deck, the hold
def build_inside(ctx):
    M = ctx.M; I = [M['Interior']]; ck = ctx.nodes['Cockpit']; n = lambda s: ctx.n('cockpit.' + s)
    def ib(name, size, at, zone, bevel=0.01, seg=2, rot=None): return box(n(name), ctx.c, size, at=at, bevel=bevel, seg=seg, zone=Z[zone], mats=I, parent=ck, rot=rot)
    INN = 0.075; V, k, low = shell(INN); z0, z1 = -6.75, 7.30; F = []; fl = lambda z: (STEP if z < LEDGE else DECK) if z < HINGE else -9
    V = V.copy(); V[:, 1] = np.where((V[:, 1] < DECK) & (V[:, 2] < HINGE + 0.01), DECK, V[:, 1])
    for i in range(len(STATIONS) - 1):
        cz = (STATIONS[i] + STATIONS[i + 1]) / 2
        if not z0 < cz < z1: continue
        for j in range(k):
            if low[j] < ROW_B or opening(low[j], cz): continue
            F.append((i * k + j, i * k + (j + 1) % k, (i + 1) * k + (j + 1) % k, (i + 1) * k + j))
    o = make_mesh(n('lining'), V, F, ctx.c, uv=V[:, :2], zone=Z['int_plastic'], mats=I, parent=ck, weld=1e-4); loose(o); clean(o); inward(o); o.data.set_sharp_from_angle(angle=math.radians(42))
    hw = lambda z, y: float(np.interp(y, half_ring(z, INN)[ROW_B:ROW_S + 1, 1], half_ring(z, INN)[ROW_B:ROW_S + 1, 0]))
    # the lining's edge to the glass: the windscreen's foot is the glareshield; strips round the side windows
    for sd in (1, -1):
        for nm, r in (('lo', ROW_S), ('up', ROW_SIDEWIN)):
            zs = np.linspace(CAN0 + 0.05 if r == ROW_S else CANM, CAN2, 12); P = np.array([[half_ring(z)[r] * [sd * 0.996, 1, 1], half_ring(z, INN)[r] * [sd, 1, 1]] for z in zs]); o = grid_mesh(n(f'rev{nm}{sd}'), P, ctx.c, zone=Z['int_metal'], mats=I, parent=ck); up_facing(o, 1 if nm == 'lo' else -1)
        for nm, z in (('a', CANM), ('b', CAN1), ('c', CAN1 + 0.08), ('d', CAN2)):
            P = np.array([half_ring(z)[ROW_S:ROW_SIDEWIN + 1] * [sd * 0.996, 1, 1], half_ring(z, INN)[ROW_S:ROW_SIDEWIN + 1] * [sd, 1, 1]]); o = grid_mesh(n(f'rev{nm}{sd}'), P, ctx.c, zone=Z['int_metal'], mats=I, parent=ck); face_to(o, (0, 0.3, (CANM + CAN1) / 2 if nm in 'ab' else (CAN1 + CAN2) / 2 + 0.04))
    q0, q1 = half_ring(CANM)[ROW_SIDEWIN:] * [0.997, 0.997, 1], half_ring(CANM + 0.02, INN)[ROW_SIDEWIN:]; m = lambda q: np.concatenate([q, q[::-1][1:] * [-1, 1, 1]]); o = grid_mesh(n('revtop'), np.array([m(q0), m(q1)]), ctx.c, zone=Z['int_metal'], mats=I, parent=ck); face_to(o, (0, 0.2, -7.5))
    # the floors: the flight deck's and its step, the hold's boards with two rails to tie things to
    def floor(nm, y, zs, zone, g=0.0): V = [(sx * (hw(z, y + 0.01) + g), y, z) for z in zs for sx in (-1, -0.5, 0, 0.5, 1)]; o = make_mesh(n(nm), np.array(V), C.grid_faces(len(zs), 5), ctx.c, uv=np.array(V)[:, [0, 2]], zone=Z[zone], mats=I, parent=ck); up_facing(o)
    floor('fdeck', STEP, np.linspace(-6.75, LEDGE, 8), 'int_carpet'); floor('hdeck', DECK, np.linspace(LEDGE - 0.02, HINGE, 14), 'int_fabric')
    w = hw(LEDGE, STEP); ib('riser', (2 * w, STEP - DECK, 0.03), (0, (STEP + DECK) / 2, LEDGE - 0.005), 'int_metal', 0.002, 1); ib('nosing', (2 * w, 0.022, 0.05), (0, STEP + 0.004, LEDGE - 0.012), 'int_belt', 0.004, 1); ib('step', (0.80, 0.20, 0.26), (0, DECK + 0.10, LEDGE + 0.14), 'int_metal', 0.012, 2); ib('stepn', (0.80, 0.008, 0.035), (0, DECK + 0.203, LEDGE + 0.25), 'int_belt', 0.002, 1)
    for sd in (1, -1):
        ib(f'rail{sd}', (0.075, 0.012, HINGE + 4.0), (sd * 0.56, DECK + 0.006, (HINGE - 4.0) / 2), 'int_metal', 0.003, 1); ib(f'raild{sd}', (0.030, 0.003, HINGE + 3.95), (sd * 0.56, DECK + 0.0132, (HINGE - 4.0) / 2), 'int_glare', 0.001, 1)
        for z in np.arange(-3.4, 4.2, 0.85): lathe(n(f'ring{sd}{z:.2f}'), [(0.026, -0.004), (0.034, 0.0), (0.026, 0.004), (0.020, 0.0)], ctx.c, seg=10, axis_o=(sd * 0.56, DECK + 0.034, z), axis_d=(0.25, 0, 1), zone=Z['steel'], mats=I, parent=ck)
    # the wall behind the flight deck, with its wide way through; the wall over the ramp's end
    def wall(nm, z, y0, hole, zone, look):
        r = half_ring(z, INN)[ROW_B:]; r = r[r[:, 1] > y0 + 0.02]; r = np.concatenate([[(hw(z, y0 + 0.02), y0, z)], r]) * [0.998, 1, 1]; r[:, 2] = z
        if not hole: l = r[::-1][1:] * [-1, 1, 1]; ring = np.concatenate([r, l]); V = np.concatenate([ring, [ring.mean(0)]]); c = len(ring); F = [(i, (i + 1) % c, c) for i in range(c)]
        else:
            a, h = hole; t = np.linspace(0, 1, len(r)); door = np.array([(a, y0 + (h - y0) * min(1, u / 0.62), z) if u < 0.62 else (a * (1 - (u - 0.62) / 0.38), h, z) for u in t]); V = np.concatenate([r, door, r * [-1, 1, 1], door * [-1, 1, 1]]); c = len(r); F = [(o + i, o + i + 1, o + c + i + 1, o + c + i) for o in (0, 2 * c) for i in range(c - 1)]
        o = make_mesh(n(nm), V, F, ctx.c, uv=V[:, :2], zone=Z[zone], mats=I, parent=ck, weld=1e-5); clean(o); solid(o, 0.03); recalc(o) if hole else face_to(o, look)
    wall('bulk', BULK, DECK, (0.52, 0.80), 'int_plastic', (0, 0, 0)); wall('aft', 7.28, float(KEEL(7.28)) + 0.09, None, 'int_plastic', (0, 0, 5))
    for sd in (1, -1): sweep(n(f'jamb{sd}'), [(sd * 0.52, DECK + 0.01, BULK), (sd * 0.52, 0.72, BULK), (sd * 0.47, 0.80, BULK), (0, 0.80, BULK)], ctx.c, rad_fn=lambda t: (0.022, 0.034), up=(0, 0, 1), section=flat(), zone=Z['int_belt'], mats=I, parent=ck)
    # the hold's frames: ribs round it, a rail along each shoulder, two lights in the ceiling
    for i, z in enumerate((-3.60, -2.52, -1.32, -0.10, 1.20, 2.38, 3.55, 4.62, 5.75, 6.80)):
        r = half_ring(z, INN + 0.022)[ROW_B:]; r = r[r[:, 1] > (DECK if z < HINGE else float(KEEL(z)) + 0.12)]; sweep(n(f'rib{i}'), np.concatenate([r, r[::-1][1:] * [-1, 1, 1]]), ctx.c, rad_fn=lambda t: (0.022, 0.030), up=(0, 0, 1), section=flat(1), zone=Z['int_metal'], mats=I, parent=ck)
    for sd in (1, -1):
        for nm, r, z in (('a', ROW_S + 1, 7.2), ('b', ROW_S - 3, 4.2)): sweep(n(f'str{nm}{sd}'), [half_ring(q, INN + 0.03)[r] * [sd, 1, 1] for q in np.linspace(-4.2, z, 14)], ctx.c, rad_fn=lambda t: (0.012, 0.022), up=(0, 1, 0), section=flat(1), zone=Z['int_metal'], mats=I, parent=ck)
        for k, z in enumerate((-2.5, 0.0, 2.5)): y = float(half_ring(z, INN)[-1, 1]) - 0.03; ib(f'lamp{sd}{k}', (0.10, 0.035, 0.90), (sd * 0.34, y, z), 'lens_clear', 0.012, 2)
        # folding seats along the walls: a tube frame, a seat and a back of red webbing
        x = 1.12
        for k, (a, b) in enumerate(((-3.30, -0.30), (0.10, 3.40))):
            if sd < 0 and k == 0: a = -1.70
            m, ln = (a + b) / 2, b - a; ib(f'seat{sd}{k}', (0.40, 0.022, ln), (sd * x, DECK + 0.44, m), 'int_belt', 0.008, 1, None); ib(f'sback{sd}{k}', (0.018, 0.42, ln), (sd * (x + 0.195), DECK + 0.72, m), 'int_belt', 0.006, 1)
            cylinder(n(f'st{sd}{k}'), ctx.c, (sd * (x - 0.20), DECK + 0.43, a), (sd * (x - 0.20), DECK + 0.43, b), 0.017, seg=8, zone=Z['int_metal'], mats=I, parent=ck)
            for z in np.linspace(a + 0.12, b - 0.12, 4): cylinder(n(f'sl{sd}{k}{z:.2f}'), ctx.c, (sd * (x - 0.19), DECK + 0.43, z), (sd * (x + 0.02), DECK, z), 0.012, seg=6, zone=Z['int_metal'], mats=I, parent=ck)
    # a load lashed down at the front left, a fire extinguisher and a first-aid box by the way through
    for nm, s, at in (('c0', (0.62, 0.58, 0.80), (-0.98, DECK + 0.29, -3.62)), ('c1', (0.60, 0.52, 0.72), (-0.99, DECK + 0.26, -2.62)), ('c2', (0.54, 0.40, 0.60), (-1.00, DECK + 0.78, -3.58))):
        ib(nm, s, at, 'int_leather', 0.008, 1)
        for t in (-0.36, 0.36): ib(f'{nm}b{t}', (s[0] + 0.012, s[1] + 0.012, 0.05), (at[0], at[1], at[2] + t * s[2]), 'int_metal', 0.003, 1)
    sweep(n('strap'), [(-0.62, DECK + 0.02, -3.05), (-0.66, DECK + 0.62, -3.10), (-0.70, DECK + 1.00, -3.58), (-1.25, DECK + 1.00, -3.58)], ctx.c, rad_fn=lambda t: (0.025, 0.003), up=(0, 0, 1), section=flat(1), zone=Z['int_belt'], mats=I, parent=ck)
    lathe(n('ext'), [(0, 0), (0.055, 0), (0.062, 0.02), (0.062, 0.34), (0.045, 0.40), (0.018, 0.42), (0.018, 0.47), (0, 0.47)], ctx.c, seg=16, axis_o=(0.80, DECK + 0.35, BULK + 0.10), axis_d=(0, 1, 0), zone=Z['int_red'], mats=I, parent=ck); ib('aid', (0.30, 0.22, 0.10), (0.86, 0.12, BULK + 0.075), 'paint_white', 0.015, 2)
    # the ramp's floor: boards with cleats across them for the feet; it turns with the ramp
    a = math.asin((float(KEEL(RAMP_END)) + 0.10 - DECK) / RAMP_L); u = np.array([0, math.sin(a), math.cos(a)]); up = np.array([0, math.cos(a), -math.sin(a)]); h0 = np.array([0, DECK, HINGE]); wd = lambda t: float(BOT(HINGE + t * (RAMP_END - HINGE))) - 0.03; parts = []
    P = np.array([[h0 + u * RAMP_L * t + np.array([sx * wd(t), 0, 0]) for sx in (-1, -0.5, 0, 0.5, 1)] for t in np.linspace(0.004, 1, 7)]); o = grid_mesh(n('rfloor'), P, ctx.c, zone=Z['int_fabric'], mats=I); up_facing(o); parts.append(o)
    for i, t in enumerate(np.arange(0.06, 0.99, 0.085)): c = h0 + u * RAMP_L * t + up * 0.006; parts.append(box(n(f'cleat{i}'), ctx.c, (2 * wd(t) - 0.30, 0.016, 0.035), at=c, bevel=0.004, seg=1, zone=Z['int_metal'], mats=I, rot=rx(-a)))
    for sd in (1, -1): parts.append(sweep(n(f'redge{sd}'), [h0 + u * RAMP_L * t + up * 0.012 + [sd * (wd(t) - 0.02), 0, 0] for t in np.linspace(0.01, 0.995, 6)], ctx.c, rad_fn=lambda t: (0.022, 0.016), section=flat(1), zone=Z['int_belt'], mats=I))
    o = C.join(parts, ctx.n('RampFloor')); G._set_origin(o, tuple(h0)); o.parent = ctx.root; place(o, tuple(h0), ctx.root); o['fold'] = ctx.nodes['Ramp']['fold']; ctx.nodes['RampFloor'] = o


def inward(o):
    import bmesh
    bm = bmesh.new(); bm.from_mesh(o.data)
    for f in bm.faces:
        c = f.calc_center_median()
        if f.normal.x * c.x + f.normal.z * (c.z + 0.2) > 0: f.normal_flip()
    bm.to_mesh(o.data); bm.free()


PANEL_W, PANEL_H, PANEL_AT = 0.86, 0.86 * 300 / 1024, np.array([-0.30, -0.205, -6.30])      # the live dials: the flight's before the pilot, the four engines' beside them


def build_cockpit(ctx):
    dy, dz = OFF[1], OFF[2]; low = lambda f: (lambda z: f(np.asarray(z) + dz) - dy)
    for k, v in dict(body_x=lambda y, z: 0.40, half_ring=lambda z: half_ring(max(-6.5, z + dz)) - OFF, SILL=low(SILL), SW=lambda z: HW(np.asarray(z) + dz), CAN0=CAN0 - dz + 0.4, CAN1=-4.9 - dz, STATIONS=STATIONS - dz, ROW_SILL=ROW_S, NROW=NROW, PANEL_W=PANEL_W, PANEL_H=PANEL_H, PANEL_C=PANEL_AT - OFF).items(): setattr(L, k, v)
    L.build_cockpit(ctx); d = C.gv(*OFF); ck, I = ctx.nodes['Cockpit'], [ctx.M['Interior']]; nm_of = lambda o: o.name.split('cockpit.', 1)[-1]
    # what belongs to the small body goes: its walls, its tubes, its floor, the edge of its opening, its shelf
    for o in list(ck.children):
        if nm_of(o).startswith(('side', 'lg', 'fr', 'dg', 'pad', 'floor', 'heel', 'bulk', 'hoop', 'plate', 'pocket', 'cable', 'rod', 'head', 'leg', 'shelf')): bpy.data.objects.remove(o, do_unlink=True)
    for o in ck.children: o.location += d
    def ib(name, size, at, zone, bevel=0.01, seg=2, rot=None): return box(ctx.n('cockpit.' + name), ctx.c, size, at=at, bevel=bevel, seg=seg, zone=Z[zone], mats=I, parent=ck, rot=rot)
    x0, z0 = OFF[0], OFF[2] + 0.89
    ib('plinth', (0.50, 0.14, 0.62), (x0, STEP + 0.06, z0), 'int_metal', 0.02, 2); ib('headr', (0.24, 0.17, 0.070), (x0, 0.235, z0 + 0.415), 'int_leather', 0.030, 4, rx(0.20)); ib('headp', (0.10, 0.20, 0.02), (x0, 0.11, z0 + 0.43), 'int_metal', 0.006, 1, rx(0.24))
    # the second seat, the same as the pilot's
    for o in list(ck.children):
        if nm_of(o).startswith(('cush', 'pan', 'back', 'bshell', 'bol', 'sbol', 'belt', 'lap', 'buckle', 'plinth', 'headr', 'headp')) and not nm_of(o).startswith('panel'):
            c = o.copy(); c.data = o.data.copy(); c.name = ctx.n('cockpit.two_' + nm_of(o)); ctx.c.objects.link(c); c.location.x += 2 * SEAT
    # the levers' stand, left of the pilot
    ib('stand', (0.125, 0.40, 0.56), (x0 - 0.318, STEP + 0.205, OFF[2] + 0.705), 'int_plastic', 0.02, 2)
    # between the seats a stand whose sloping top is free: the game's working buttons go there
    prof = [(-6.30, STEP), (-6.30, -0.325), (-5.98, -0.345), (-5.815, -0.455), (-5.60, -0.465), (-5.58, -0.50), (-5.58, STEP)]; V = [(sx * 0.135, y, z) for sx in (-1, 1) for z, y in prof]; k = len(prof)
    o = make_mesh(ctx.n('cockpit.ped'), np.array(V), [tuple(range(k)), tuple(range(2 * k - 1, k - 1, -1))] + [(i, (i + 1) % k, k + (i + 1) % k, k + i) for i in range(k)], ctx.c, uv=np.array(V)[:, [2, 1]], zone=Z['int_plastic'], mats=I, parent=ck); recalc(o)
    c, u = np.array([0, -0.400, -5.8975]), np.array([0, -0.110, 0.165]) / np.hypot(0.110, 0.165); a = math.atan2(0.110, 0.165); ib('pedtop', (0.235, 0.006, 0.175), c + np.array([0, u[2], -u[1]]) * 0.002, 'int_panel', 0.002, 1, rx(a))
    # the board across the nose: one plate from wall to wall with the live dials let into it, a chart clipped before the second seat, three posts below
    R = rx(L.TILT); mid = PANEL_AT * [0, 1, 1] + R @ [0, 0, -0.030]; ib('board', (2.12, PANEL_H + 0.075, 0.035), mid, 'int_panel', 0.012, 2, R)
    ib('chart', (0.30, 0.20, 0.004), mid + R @ [SEAT + 0.10, 0.0, 0.020], 'paint_white', 0.001, 1, R); ib('clip', (0.10, 0.022, 0.012), mid + R @ [SEAT + 0.10, 0.098, 0.024], 'int_metal', 0.003, 1, R)
    for sd in (1, -1): ib(f'post{sd}', (0.05, 0.46, 0.06), (sd * 0.96, STEP + 0.22, -6.33), 'int_metal', 0.008, 1)
    # the glareshield: short and low, from the glass's foot to just over the dials
    q = half_ring(CAN0 + 0.03)[ROW_S:] * [0.985, 1, 1] - [0, 0.012, 0]; arc = np.concatenate([q, q[::-1][1:] * [-1, 1, 1]]); X = np.clip(arc[:, 0], -1.09, 1.09); lip = np.stack([X, np.full(len(X), -0.066), np.full(len(X), -6.335)], 1)
    P = np.array([arc * (1 - t) + lip * t for t in np.linspace(0, 1, 4)]); o = grid_mesh(ctx.n('cockpit.glare'), P, ctx.c, zone=Z['int_glare'], mats=I, parent=ck); up_facing(o); sweep(ctx.n('cockpit.glarelip'), lip, ctx.c, radius=0.011, seg=8, zone=Z['int_leather'], mats=I, parent=ck)
    build_inside(ctx); build_deck(ctx, ib)


def build_deck(ctx, ib):
    """the flight deck's sides: a padded panel under the windows, a rail along it, frames between floor and sill, a map pocket, a light above"""
    I = [ctx.M['Interior']]; ck = ctx.nodes['Cockpit']; n = lambda s: ctx.n('cockpit.' + s); r_ = lambda z: half_ring(z, 0.075)[ROW_B:ROW_S + 1]; hw = lambda z, y: float(np.interp(y, r_(z)[:, 1], r_(z)[:, 0]))
    for sd in (1, -1):
        P = np.array([[(sd * (hw(z, y) - g), y, z) for y, g in ((-0.62, 0.002), (-0.615, 0.024), (-0.20, 0.024), (-0.195, 0.002))] for z in np.linspace(-6.22, -4.86, 7)]); o = grid_mesh(n(f'spad{sd}'), P, ctx.c, zone=Z['int_leather'], mats=I, parent=ck); face_to(o, (0, -0.4, -5.5)); o.data.set_sharp_from_angle(angle=math.radians(40))
        sweep(n(f'srail{sd}'), [(sd * (hw(z, -0.13) - 0.022), -0.13, z) for z in np.linspace(-6.28, -4.80, 8)], ctx.c, rad_fn=lambda t: (0.020, 0.012), up=(0, 1, 0), section=flat(1), zone=Z['int_metal'], mats=I, parent=ck)
        for k, z in enumerate((-6.28, -4.82)): sweep(n(f'sfr{k}{sd}'), [(sd * (hw(z, y) - 0.016), y, z) for y in np.linspace(STEP + 0.01, -0.12, 6)], ctx.c, rad_fn=lambda t: (0.020, 0.016), up=(0, 0, 1), section=flat(1), zone=Z['int_metal'], mats=I, parent=ck)
        ib(f'maps{sd}', (0.035, 0.17, 0.34), (sd * (hw(-5.15, -0.42) - 0.040), -0.44, -5.15), 'int_metal', 0.008, 1); ib(f'mapp{sd}', (0.012, 0.10, 0.26), (sd * (hw(-5.15, -0.42) - 0.040), -0.325, -5.15), 'paint_white', 0.002, 1)
    y = float(half_ring(-5.05, 0.075)[-1, 1]); ib('fdlamp', (0.30, 0.030, 0.16), (0, y - 0.012, -5.05), 'lens_clear', 0.012, 2)


L.EYE, L.ID = EYE, ID      # (for cabin_fit)


def build_name(ctx): L.body_x = body_x; L.build_name(ctx, 'Haul Runner', -0.62, -5.35, 2.4, 2)


def build():
    C.clear_coll(ID); ctx = Ctx(); B.mats(ctx)
    ctx.root = empty(ID, ctx.c, size=0.5); ctx.nodes['Body'] = empty(ctx.n('Body'), ctx.c, parent=ctx.root, size=0.3)
    build_body(ctx); build_name(ctx); build_wings(ctx); build_engines(ctx); build_tail(ctx); build_gear(ctx); build_lights(ctx); build_cockpit(ctx)
    bpy.context.view_layer.update(); return ctx
