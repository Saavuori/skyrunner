# Sky Runner props: the sights (family "sights"): abandoned bungalows one can walk into, what lies round them, a lookout, a
# wind pump, a lost machine, and the small life of the shore. Same builder, same atlas and materials as the other props
# (env_props_lib.py); art/scripts/sights/make.py exports them and packs assets/sights/. All designs are original.
# Frame: Z up, metres; -Y is the front (the door's side); the origin on the ground (a house on stilts: on the water).
# Every model also says what is solid and what can be stood on, in its own frame, from the same numbers it is built with:
#   b.solids  [x0, y0, z0, x1, y1, z1]                boxes nothing passes through
#   b.floors  [x0, y0, x1, y1, z at x0/y0, z at x1/y1, axis]   a floor, or a ramp (steps) rising along axis 0 (x) or 1 (y)
# LODs: 0 all of it, rooms and all; 1 the outside; 2 (houses, tower, pump) a few boxes for far off.
import math
import numpy as np
from env_props_lib import lin, grad, arc
from env_props_models import asset, ALL, rope, tuft
from env_props_models_b import bar, crate
from env_props_models_c import bird, wing, eye

GREY, OLD, DARK = '#b8b2a6', '#8d8579', '#5c564d'


def solid(b, x0, y0, z0, x1, y1, z1):
    b.__dict__.setdefault('solids', []).append([round(float(v), 3) for v in (min(x0, x1), min(y0, y1), min(z0, z1), max(x0, x1), max(y0, y1), max(z0, z1))])


def floor(b, x0, y0, x1, y1, z0, z1=None, axis=1):
    b.__dict__.setdefault('floors', []).append([round(float(v), 3) for v in (x0, y0, x1, y1, z0, z0 if z1 is None else z1)] + [axis])


def sheet(b, o, ux, uy, cell, size, **kw):
    """a flat rectangle in tiles of about `size` m (twice that at LOD1, whole at LOD2), front along ux x uy"""
    o, ux, uy = (np.asarray(v, np.float64) for v in (o, ux, uy))
    s = size * (1, 2.2, 1e9)[b.lod]
    nx = max(1, int(round(np.linalg.norm(ux) / s))); ny = max(1, int(round(np.linalg.norm(uy) / s)))
    lu, lv = np.linalg.norm(ux) / nx / (size if b.lod < 2 else 1e-9), np.linalg.norm(uy) / ny / (size if b.lod < 2 else 1e-9)
    lu, lv = min(1.0, lu), min(1.0, lv)
    drop = kw.pop('drop', None)
    for i in range(nx):
        for j in range(ny):
            if drop and drop((i + 0.5) / nx, (j + 0.5) / ny):
                continue
            P = [o + ux * (i + a) / nx + uy * (j + c) / ny for a, c in ((0, 0), (1, 0), (1, 1), (0, 1))]
            u = (0, lu) if i % 2 == 0 else (lu, 0); v = (0, lv) if j % 2 == 0 else (lv, 0)
            b._add(P, [([0, 1, 2, 3], [(u[0], v[0]), (u[1], v[0]), (u[1], v[1]), (u[0], v[1])])], cell, **kw)


def wall(b, p0, p1, z0, z1, holes, cell, tint, inner=None, th=0.09, gaps=(), frame='#cfc8ba', solid_=True):
    """an upright wall from p0 to p1 (x, y), its outside on the right of the way p0 -> p1, with holes [(from, to, sill, top)]
    in metres along it and up from z0; gaps: such holes with ragged ends where boards have gone, no frame"""
    p0, p1 = np.array(p0, float), np.array(p1, float); L = np.linalg.norm(p1 - p0); d = (p1 - p0) / L; out = np.array([d[1], -d[0]])
    H = z1 - z0; every = sorted(list(holes) + list(gaps)); at = lambda a, z, o=0.0: (*(p0 + d * a + out * o), z0 + z)
    rects, x = [], 0.0
    for (a0, a1, lo, hi) in every:
        if a0 > x:
            rects.append((x, a0, 0, H))
        if lo > 0.01:
            rects.append((a0, a1, 0, lo))
        if hi < H - 0.01:
            rects.append((a0, a1, hi, H))
        x = a1
    if x < L:
        rects.append((x, L, 0, H))
    if b.lod == 2:
        rects = [(0, L, 0, H)]
    for (a0, a1, lo, hi) in rects:
        sheet(b, at(a0, lo, th / 2), d_(d, a1 - a0), (0, 0, hi - lo), cell, 1.25, tint=tint)
        if b.lod == 0:
            sheet(b, at(a1, lo, -th / 2), d_(-d, a1 - a0), (0, 0, hi - lo), cell, 1.25, tint=inner or tint)
        if solid_ and b.lod == 0 and lo < 1.7 and hi > 0.65:
            q0, q1 = at(a0, lo), at(a1, hi)
            solid(b, min(q0[0], q1[0]) - th / 2 * abs(out[0]), min(q0[1], q1[1]) - th / 2 * abs(out[1]), z0 + lo, max(q0[0], q1[0]) + th / 2 * abs(out[0]), max(q0[1], q1[1]) + th / 2 * abs(out[1]), z0 + hi)
    if b.lod == 2:
        return
    for (a0, a1, lo, hi) in every:
        framed = (a0, a1, lo, hi) in holes
        if b.lod == 1:                                      # from outside a room is dark
            sheet(b, at(a0, lo, 0.0), d_(d, a1 - a0), (0, 0, hi - lo), 'plain_dark', 9, tint='#3a3833')
            continue
        yaw = math.degrees(math.atan2(d[1], d[0])); t = 0.07 if framed else 0.012; c = frame if framed else DARK
        with b.at((*p0, z0), (0, 0, yaw)):
            for a in (a0, a1):
                b.box((a, 0, (lo + hi) / 2), (t, th + (0.05 if framed else 0), hi - lo + 0.02), 'paint_white' if framed else 'planks_grey', tint=c, S=1.4, grain=2, skip='-z+z')
            b.box(((a0 + a1) / 2, 0, hi), (a1 - a0 + 0.1, th + (0.05 if framed else 0), t), 'paint_white' if framed else 'planks_grey', tint=c, S=1.4, grain=0)
            if lo > 0.05:
                b.box(((a0 + a1) / 2, 0, lo), (a1 - a0 + 0.14, th + (0.12 if framed else 0), t * 0.7), 'paint_white' if framed else 'planks_grey', tint=c, S=1.4, grain=0)


def d_(d, k):
    return (d[0] * k, d[1] * k, 0)


def deck(b, x0, y0, x1, y1, z, tint=GREY, gone=(), along=0, board=0.32, th=0.05, cell='planks_grey', room=False):
    """a floor of boards running along an axis; gone: the numbers of those that are missing (only where nobody walks)"""
    if b.lod:
        sheet(b, (x0, y0, z), (x1 - x0, 0, 0), (0, y1 - y0, 0), cell, 1.6, tint=tint)
        b.box(((x0 + x1) / 2, (y0 + y1) / 2, z - 0.06), (x1 - x0, y1 - y0, 0.12), cell, tint=OLD, S=3, skip='+z' + ('-z' if b.lod == 2 else ''))
        return
    w0, w1 = (y0, y1) if along == 0 else (x0, x1); n = max(1, int(round((w1 - w0) / board))); s = (w1 - w0) / n
    for i in range(n):
        if i in gone:
            continue
        c = w0 + (i + 0.5) * s; dz = float(b.rng.uniform(-0.008, 0.006)); k = float(b.rng.uniform(0.82, 1.08))
        t = lin(tint) * k
        if room:                                              # only its top, in pieces of about a metre: the light is painted on them
            m = max(2, int(round((x1 - x0) / 1.05))); v0 = float(b.rng.uniform(0, 0.8)); X = np.linspace(x0, x1, m + 1); a, e = c - s / 2 + 0.008, c + s / 2 - 0.008
            for q in range(m):
                u = (0.05, 0.5) if q % 2 == 0 else (0.5, 0.95)
                b._add([(X[q], a, z + dz), (X[q + 1], a, z + dz), (X[q + 1], e, z + dz), (X[q], e, z + dz)], [([0, 1, 2, 3], [(u[0], v0), (u[1], v0), (u[1], v0 + 0.15), (u[0], v0 + 0.15)])], cell, np.tile(t, (4, 1)))
            continue
        if along == 0:
            b.box(((x0 + x1) / 2, c, z - th / 2 + dz), (x1 - x0, s - 0.018, th), cell, tint=np.tile(t, (4, 1)), S=2.2, grain=0)
        else:
            b.box((c, (y0 + y1) / 2, z - th / 2 + dz), (s - 0.018, y1 - y0, th), cell, tint=np.tile(t, (4, 1)), S=2.2, grain=1)


def post(b, x, y, z0, z1, r=0.075, tint=OLD, cell='bark', lean=(0, 0)):
    if b.lod == 2:
        b.box((x, y, (z0 + z1) / 2), (r * 2, r * 2, z1 - z0), 'planks_grey', tint=tint, S=2, skip='-z+z')
    else:
        b.cyl((x, y, z0), (x + lean[0], y + lean[1], z1), r * 1.08, cell, r1=r * 0.92, n=b.n(7, 4), cap=(False, True), tint=tint, S=1.2)


def steps(b, x, y, z, w, n, run=0.28, tint=GREY):
    """steps down from a floor's front edge (y) at height z to the ground, going out along -Y"""
    rise = z / (n + 1)
    if b.lod < 2:
        for i in range(n):
            b.box((x, y - run * (i + 0.5), z - rise * (i + 1) - 0.025), (w, run - 0.03, 0.05), 'planks_grey', tint=tint, S=1.4, grain=0)
        for s in (-1, 1):
            with b.at((x + s * (w / 2 - 0.05), y, z - 0.08), (math.degrees(math.atan2(z, run * (n + 1))), 0, 0)):
                b.box((0, -math.hypot(z, run * (n + 1)) / 2, -0.05), (0.05, math.hypot(z, run * (n + 1)), 0.16), 'planks_grey', tint=OLD, S=1.6, grain=1)
    floor(b, x - w / 2, y - run * (n + 1), x + w / 2, y, -0.02, z, 1)


def gable(b, x0, x1, y0, y1, ze, zr, over, cell, tint, under, drop=(None, None), rafters=True, moss=None, ridge='x', th=0.05):
    """a gable roof over the walls x0..x1, y0..y1 (ridge along X): eaves at ze, ridge at zr, `over` m of overhang. drop: per slope
    (front, back) a rule over (along, up) 0..1 that says which sheets are gone: the rafters show"""
    ym = (y0 + y1) / 2; X0, X1 = x0 - over * 0.7, x1 + over * 0.7; k = (zr - ze) / (ym - y0); yl, yh = y0 - over, y1 + over; zl = ze - over * k
    n = np.array([0, -(zr - ze), ym - y0]); n = n / np.linalg.norm(n) * th
    for i, (ya, s) in enumerate(((yl, 1), (yh, -1))):
        o = (X0, ya, zl) if s > 0 else (X1, ya, zl); ux = (s * (X1 - X0), 0, 0); uy = (0, ym - ya, zr - zl); size = 1.1
        nn = np.array([0, n[1] * s, n[2]]); d = drop[i] if b.lod < 2 else None
        dd = (lambda f: None if f is None else (lambda u, v: f(u if s > 0 else 1 - u, v)))(d)
        sheet(b, np.array(o) + nn, ux, uy, cell, size, tint=tint if not callable(moss) else moss, drop=dd)
        if b.lod == 0:
            dm = None if d is None else (lambda u, v, d=d, s=s: d(1 - u if s > 0 else u, v))
            sheet(b, np.array((X1 if s > 0 else X0, ya, zl)), (-s * (X1 - X0), 0, 0), uy, under, size, tint=OLD, drop=dm)
        if b.lod < 2:
            b.box(((X0 + X1) / 2, ya, zl + 0.0), (X1 - X0, 0.04, 0.13), 'planks_grey', tint=OLD, S=2, grain=0)
        if rafters and b.lod == 0:
            m = max(3, int((x1 - x0) / 1.1)); a = math.degrees(math.atan2(zr - zl, ym - ya)); Lr = math.hypot(zr - zl, ym - ya)
            for j in range(m + 1):
                with b.at((x0 + (x1 - x0) * j / m, ya, zl - 0.07), (a if s > 0 else a, 0, 0)):
                    b.box((0, Lr / 2, 0), (0.055, Lr, 0.1), 'planks_grey', tint=DARK, S=2, grain=1, skip='-y+y')
    if b.lod < 2:
        b.box(((X0 + X1) / 2, ym, zr + 0.03), (X1 - X0, 0.22, 0.05), 'metal_rust' if cell == 'corrugated' else 'nest', tint='#b9a58c' if cell == 'corrugated' else tint if isinstance(tint, str) else GREY, S=2.5, grain=0)
        for X, s in ((X0, -1), (X1, 1)):
            for ya in (yl, yh):
                a = math.degrees(math.atan2(zr - zl, ym - ya)); Lr = math.hypot(zr - zl, ym - ya)
                with b.at((X + s * 0.01, ya, zl + 0.02), (a, 0, 0)):
                    b.box((0, Lr / 2, 0), (0.04, Lr, 0.15), 'planks_grey', tint=GREY, S=2, grain=1)
    # the gable ends' triangles
    for x, s in ((x0, -1), (x1, 1)):
        P = [(x + s * 0.045, y0 if s > 0 else y1, ze), (x + s * 0.045, y1 if s > 0 else y0, ze), (x + s * 0.045, ym, zr - 0.02)]
        b.poly(P, 'planks_grey', tint=OLD, uvr=(0, 0, 1, 0.8), ds=b.lod == 0)


# ---------------------------------------------------------------- what is found inside
def table(b, x, y, z, w=1.1, d=0.62, h=0.74, tint='#b58d60', yaw=0):
    with b.at((x, y, z), (0, 0, yaw)):
        b.box((0, 0, h - 0.02), (w, d, 0.04), 'planks_fresh', tint=tint, S=1.2, grain=0)
        for sx in (-1, 1):
            for sy in (-1, 1):
                b.box((sx * (w / 2 - 0.06), sy * (d / 2 - 0.06), 0), (0.05, 0.05, h - 0.04), 'planks_fresh', tint=tint, bottom=True, S=1, skip='-z+z')
        b.box((0, -d / 2 + 0.06, h - 0.1), (w - 0.14, 0.02, 0.1), 'planks_fresh', tint=tint, S=1.2, grain=0)


def chart(b, x, y, z, w=0.62, d=0.44, yaw=0, up=False):
    """a hand-drawn chart: paper, sea, two islands, a dotted course; lying on a table, or pinned to a wall (up; faces -Y)"""
    with b.at((x, y, z), (90 if up else 0, 0, yaw)):
        t = 0.0015
        q = lambda x0, y0, x1, y1, k, tint, cell='plain_white': b.poly([(x0, y0, t * k), (x1, y0, t * k), (x1, y1, t * k), (x0, y1, t * k)], cell, tint=tint)
        q(-w / 2, -d / 2, w / 2, d / 2, 1, '#e4d5ae', 'canvas'); q(-w / 2 + 0.03, -d / 2 + 0.03, w / 2 - 0.03, d / 2 - 0.03, 2.4, '#a9c3bd')
        for (cx, cy, r, s) in ((-0.13, 0.05, 0.075, 1), (0.16, -0.06, 0.055, 2)):
            for k, (f, c) in enumerate(((1.0, '#e2cf9c'), (0.7, '#8ea55e'))):
                b.poly([(cx + r * f * (1 + 0.25 * math.sin(i * 2.1 + s)) * math.cos(i * math.pi / 4), cy + 0.8 * r * f * (1 + 0.25 * math.sin(i * 2.1 + s)) * math.sin(i * math.pi / 4), t * (4 + 1.5 * k)) for i in range(8)], 'plain_white', tint=c)
        for i in range(5):
            u = i / 4; cx, cy = -0.04 + 0.13 * u, 0.03 - 0.07 * u + 0.03 * math.sin(u * 3)
            q(cx - 0.007, cy - 0.003, cx + 0.007, cy + 0.003, 7, '#a02c1e')


def radio(b, x, y, z, yaw=0):
    """a valve radio set with its dial, two knobs, a wire up the wall"""
    with b.at((x, y, z), (0, 0, yaw)):
        b.box((0, 0, 0), (0.42, 0.22, 0.27), 'metal_paint', tint='#5e6b52', bottom=True, S=0.6)
        b.box((-0.09, -0.112, 0.13), (0.16, 0.008, 0.16), 'plain_dark', tint='#6a675c', bottom=False, S=0.3)
        b.poly([(0.05 + 0.055 * math.cos(a), -0.114, 0.19 + 0.055 * math.sin(a)) for a in np.linspace(0, 2 * math.pi, 8, endpoint=False)], 'plain_white', tint='#e9dfb8')
        b.box((0.05, -0.117, 0.205), (0.005, 0.003, 0.045), 'plain_dark')
        for kx in (0.02, 0.1):
            b.cyl((kx, -0.11, 0.07), (kx, -0.135, 0.07), 0.02, 'plain_dark', n=7, tint='#555555')
        with b.at((0.36, -0.06, 0), (0, 0, 20)):
            b.tube(arc((0, 0, 0.03), 0.09, 0, 180, k=6, plane='xz'), 0.007, 'steel', n=3)
            for s in (-1, 1):
                b.cyl((s * 0.09, -0.02, 0.035), (s * 0.09, 0.02, 0.035), 0.035, 'plain_dark', n=7, tint='#666666')


def lamp(b, x, y, z):
    b.lathe([(0.065, 0), (0.07, 0.03), (0.04, 0.06), (0.05, 0.075)], 'metal_rust', n=8, c=(x, y, z), tint='#c0a890')
    b.lathe([(0.045, 0.075), (0.06, 0.14), (0.04, 0.215)], 'plain_white', n=8, c=(x, y, z), tint='#cfe0dc')
    b.lathe([(0.055, 0.215), (0.02, 0.26), (0, 0.262)], 'metal_rust', n=8, c=(x, y, z), tint='#c0a890')
    b.tube(arc((x, y, z + 0.2), 0.085, 0, 180, k=6, plane='xz'), 0.004, 'steel', n=3)


def chair(b, x, y, z, yaw=0, fallen=False, tint='#a98256'):
    with b.at((x, y, z + (0.2 if fallen else 0)), (0, 86 if fallen else 0, yaw)):
        b.box((0, 0, 0.43), (0.4, 0.4, 0.035), 'planks_fresh', tint=tint, S=0.8)
        for sx in (-1, 1):
            b.box((sx * 0.17, -0.17, 0), (0.035, 0.035, 0.42), 'planks_fresh', tint=tint, bottom=True, S=0.8, skip='+z')
            b.box((sx * 0.17, 0.18, 0), (0.035, 0.035, 0.9), 'planks_fresh', tint=tint, bottom=True, S=0.9)
        for zz in (0.62, 0.8):
            b.box((0, 0.18, zz), (0.32, 0.02, 0.08), 'planks_fresh', tint=tint, S=0.8, grain=0)


def bed(b, x, y, z, yaw=0):
    with b.at((x, y, z), (0, 0, yaw)):
        for sx in (-1, 1):
            b.box((sx * 0.42, 0, 0.32), (0.05, 1.9, 0.07), 'metal_rust', tint='#d8c8b8', S=1.4, grain=1)
            for yy, h in ((-0.95, 0.62), (0.95, 0.9)):
                b.cyl((sx * 0.42, yy, 0), (sx * 0.42, yy, h), 0.02, 'metal_rust', n=5, tint='#d8c8b8')
        for yy, h in ((-0.95, 0.58), (0.95, 0.86)):
            b.cyl((-0.42, yy, h), (0.42, yy, h), 0.016, 'metal_rust', n=4, tint='#d8c8b8')
        b.box((0, 0, 0.41), (0.8, 1.82, 0.12), 'canvas', tint='#c9bda0', S=1.4, taper=(0.96, 0.98))
        b.box((0.03, 0.68, 0.5), (0.5, 0.3, 0.09), 'canvas', tint='#ddd5c0', S=0.8, taper=(0.8, 0.7))
        b.box((-0.05, -0.45, 0.475), (0.86, 0.8, 0.03), 'burlap', tint='#7d8ea0', S=1.0)
    solid(b, x - (0.45 if yaw % 180 == 0 else 1.0), y - (1.0 if yaw % 180 == 0 else 0.45), z, x + (0.45 if yaw % 180 == 0 else 1.0), y + (1.0 if yaw % 180 == 0 else 0.45), z + 0.8)


def shelf(b, x, y, z, w=1.0, yaw=0, what='jars'):
    with b.at((x, y, z), (0, 0, yaw)):
        for zz in (0.0, 0.38):
            b.box((0, 0, zz), (w, 0.2, 0.025), 'planks_grey', tint=GREY, S=1.2, grain=0)
        for sx in (-1, 1):
            b.box((sx * (w / 2 - 0.02), 0, -0.05), (0.03, 0.2, 0.5), 'planks_grey', tint=OLD, bottom=True, S=1)
        for k, zz in enumerate((0.013, 0.393)):
            xx = -w / 2 + 0.1
            while xx < w / 2 - 0.1:
                r = float(b.rng.random())
                if what == 'books' and r < 0.72:
                    h = 0.17 + 0.08 * float(b.rng.random()); c = ['#7a2f26', '#39506b', '#5d6b3a', '#a08040', '#4a3a30'][int(r * 40) % 5]
                    b.box((xx, 0, zz), (0.035, 0.14, h), 'canvas', tint=c, bottom=True, S=0.5); xx += 0.042
                elif r < 0.8:
                    c = ['#cfe3dc', '#d9b56a', '#b9d0a0'][int(r * 31) % 3]
                    b.lathe([(0.038, 0), (0.04, 0.09), (0.03, 0.11), (0, 0.112)], 'plain_white', n=6, c=(xx + 0.02, 0, zz), tint=c); xx += 0.11
                else:
                    xx += 0.13


def hammock_mesh(b, p0, p1, sag=0.55, w=0.75, tint='#d8c49a', stripes='#a85a40'):
    k = 9 if b.hi() else 5; p0, p1 = np.array(p0, float), np.array(p1, float); d = p1 - p0; L = np.linalg.norm(d[:2]); s = np.array([-d[1], d[0], 0]) / L
    rows = []
    for i in range(k):
        t = 0.14 + 0.72 * i / (k - 1); f = math.sin((i / (k - 1)) * math.pi); c = p0 + d * t - np.array([0, 0, sag * (1 - (2 * t - 1) ** 2)])
        ww = w * (0.18 + 0.42 * f)
        rows.append([c - s * ww + np.array([0, 0, 0.16 * f]), c - s * ww * 0.55 + np.array([0, 0, 0.02]), c - np.array([0, 0, 0.05 * f]), c + s * ww * 0.55 + np.array([0, 0, 0.02]), c + s * ww + np.array([0, 0, 0.16 * f])])
    b.skin(rows, 'canvas', closed=False, S=0.8, ds=True, tint=[tint if i % 3 else stripes for i in range(k)], sw=0.35, ph=0.3)
    for p, r in ((p0, rows[0]), (p1, rows[-1])):
        for j in ((0, 2, 4) if b.hi() else (0, 4)):
            b.tube([p, r[j]], 0.007, 'rope', n=3, S=0.3)


def leaves(b, pts, r, tint=('#8a8f62', '#c2bf86')):
    """tufts of broad leaves, each leaf a folded solid shape (no cards), over a dark heart"""
    for p in pts:
        p = np.asarray(p, np.float64); rr = r * float(b.rng.uniform(0.8, 1.2)); a0 = float(b.rng.uniform(0, 6.28)); far = b.lod > 0
        b.blob(p - np.array([0, 0, rr * 0.12]), (rr * (0.95 if far else 0.62), rr * (0.9 if far else 0.58), rr * (0.6 if far else 0.42)), 'moss', n=5, m=1, noise=0.25, tint='#7d8460' if far else '#4c5238', sw=0.1)
        if far:
            continue
        for k in range(9):
            a = a0 + k * 2.4; el = 0.15 + 0.95 * (k / 9) ** 1.2; L = rr * float(b.rng.uniform(0.85, 1.25)); w = L * 0.24
            d = np.array([math.cos(a) * math.cos(el), math.sin(a) * math.cos(el), math.sin(el)]); s = np.array([-math.sin(a), math.cos(a), 0.0]); up = np.cross(d, s)
            q0, q1, q2 = p + d * rr * 0.15, p + d * L * 0.62 + up * w * 0.25, p + d * L * 1.12 - np.array([0, 0, L * 0.22])
            c = tuple(lin(tint[0]) * (1 - k / 9) + lin(tint[1]) * k / 9)
            b._add([q0, q1 + s * w + up * w * 0.3, q2, q1 - s * w + up * w * 0.3, q1], [([0, 4, 1], [(0.1, 0.5), (0.5, 0.5), (0.5, 0.8)]), ([4, 2, 1], [(0.5, 0.5), (0.9, 0.5), (0.5, 0.8)]), ([0, 3, 4], [(0.1, 0.5), (0.5, 0.2), (0.5, 0.5)]), ([3, 2, 4], [(0.5, 0.2), (0.9, 0.5), (0.5, 0.5)])], 'moss', np.tile(c, (5, 1)), sw=0.3, ds=True)


def corners(b, x0, x1, y0, y1, z0, z1, tint, w=0.13, cell='paint_white'):
    for x in (x0, x1):
        for y in (y0, y1):
            b.box((x, y, z0), (w, w, z1 - z0), cell, tint=tint, bottom=True, S=1.6, grain=2, skip='-z+z')


def vine(b, pts, r=0.022, tint='#7f8a58', leaf=0.13):
    b.tube(pts, r, 'bark', n=b.n(4, 3), tint=tint, S=0.8)
    if b.lod < 2:
        P = [np.array(p, float) for p in pts]
        for i in range(len(P) - 1):
            for t in (0.5,):
                leaves(b, [P[i] * (1 - t) + P[i + 1] * t + b.rng.uniform(-0.06, 0.06, 3)], leaf * 1.35)


# ---------------------------------------------------------------- how a house sits in its place, and the light in its rooms
def dirt(paint, zf, low='#5d5a45'):
    """a wall's paint with the rain's splash and moss on its lowest metre"""
    top = paint if callable(paint) else (lambda P, c=lin(paint): np.ones((len(P), 3)) * c)
    def f(P):
        k = np.clip((P[:, 2] - zf + 0.1) / 0.95, 0, 1)[:, None] ** 0.8
        return lin(low) * (1 - k) + top(P) * k
    return f


def drift(b, pts, h=0.34, w=1.0, side=1, tint='#dccba6'):
    """sand (or leaf mould) blown up against a wall along pts (x, y): `h` high at the wall, running out over w m, its foot under
    the ground; side: 1 to the right of the way along pts"""
    if b.lod == 2:
        return
    P = [np.array(p, float) for p in pts]; L = [np.linalg.norm(P[i + 1] - P[i]) for i in range(len(P) - 1)]; T = sum(L); m = max(3, int(T / (0.8 if b.hi() else 2.0))); rows = []; ph = float(b.rng.uniform(0, 6))
    for k in range(m + 1):
        t = T * k / m; i = 0
        while i < len(L) - 1 and t > L[i]:
            t -= L[i]; i += 1
        d = (P[i + 1] - P[i]) / L[i]; q = P[i] + d * min(t, L[i]); o = np.array([d[1], -d[0]]) * side; e = math.sin(math.pi * k / m) ** 0.5; f = e * (0.75 + 0.25 * math.sin(k * 1.9 + ph)); W = w * (0.45 + 0.55 * f) * (1 + 0.2 * math.sin(k * 2.7 + ph))
        rows.append([(*(q + o * W * x), h * f * z - dz) for x, z, dz in ((1.0, 0, 0.3), (0.74, 0.1, 0.02), (0.42, 0.5, 0), (0.12, 0.93, 0), (-0.25, 0.85, 0))])
    b.skin(rows if side < 0 else [r[::-1] for r in rows], 'sand' if tint == '#dccba6' else 'duff', closed=False, tint=tint, S=1.3)


def grass_at(b, pts, h=0.45):
    if b.hi():
        for i, (x, y) in enumerate(pts):
            tuft(b, (x, y, -0.05), h * (0.75 + 0.5 * ((i * 0.37) % 1)), h * 0.9)


def daylight(b, room, holes, dim=0.5, k=0.62):
    """paints the light into a room (LOD0): every corner of the mesh inside `room` (x0, y0, z0, x1, y1, z1) is brightened by the
    windows, doors and holes that see it: holes [(centre, way in, area)]. Rooms stay readable without a light of their own"""
    if b.lod:
        return
    nd = b.nodes[b.cur]; P = np.array(nd.P); C = np.array(nd.C); lo, hi = np.array(room[:3]) - 0.02, np.array(room[3:]) + 0.02
    inside = np.all((P > lo) & (P < hi), axis=1); L = np.full(len(P), dim)
    for c, n, area in holes:
        v = P - np.asarray(c, float); d2 = (v ** 2).sum(1); d = np.sqrt(d2) + 1e-6; cs = np.clip((v @ unit_(n)) / d, 0.0, 1)
        L += k * area * (0.25 + 0.75 * cs) / (d2 + 0.55)
    f = np.where(inside, np.clip(L, dim, 1.35), 1.0); nd.C = [tuple(c) for c in np.clip(C * f[:, None], 0, 1)]


def unit_(v):
    v = np.asarray(v, float); return v / np.linalg.norm(v)


# small things that differ from house to house
def sill_shells(b, x, y, z, yaw=0):
    with b.at((x, y, z), (0, 0, yaw)):
        for i, (r, c) in enumerate(((0.035, '#e8c8b0'), (0.026, '#f0e0cc'), (0.04, '#c99a86'), (0.024, '#e6d6c0'), (0.032, '#d8b49a'))):
            egg(b, (-0.24 + i * 0.12, 0.01 * (i % 2), r * 0.55), (r, r * 0.8, r * 0.6), 'shell', n=9, m=5, tint=c, seed=i)


def conch(b, x, y, z, k=1.0):
    with b.at((x, y, z), (0, 0, 35), k):
        limb(b, [(-0.11, 0, 0.03), (-0.04, 0, 0.05), (0.03, 0, 0.055), (0.07, 0, 0.055), (0.12, 0, 0.06)], [0.012, 0.045, 0.06, 0.035, 0.004], 'shell', n=12, sub=3, tint='#f0cdb4')


def floats(b, x, y, z, n=3):
    """glass net floats hung from a beam, green and blue"""
    for i in range(n):
        dx, dy, l, r = (i - 1) * 0.17, 0.05 * math.sin(i * 2.2), 0.35 + 0.17 * ((i * 2) % 3), 0.075 + 0.012 * (i % 2)
        b.tube([(x + dx, y + dy, z), (x + dx, y + dy, z - l)], 0.004, 'rope', n=3, S=0.3)
        egg(b, (x + dx, y + dy, z - l - r), r, 'plain_white', n=12, m=7, tint=('#6fa88c', '#5f93a8', '#8fb46a')[i % 3]); b.tube([(x + dx + r * 1.02 * math.cos(a), y + dy + r * 1.02 * math.sin(a), z - l - r) for a in np.linspace(0, 6.283, 9)], 0.004, 'rope', n=3, S=0.3)


def boots(b, x, y, z, yaw=0):
    with b.at((x, y, z), (0, 0, yaw)):
        for s in (-1, 1):
            with b.at((s * 0.07, 0.02 * s, 0), (0, 0, s * 9)):
                b.loft([(0, 0.06, 0.32), (0, 0.06, 0.16), (0, 0.05, 0.08), (0, -0.03, 0.045), (0, -0.14, 0.04)], [0.052, 0.045, 0.045, 0.045, 0.036], [0.055, 0.05, 0.05, 0.045, 0.035], 'canvas', n=9, up=(0, 1, 0.01), tint='#4e5a3c', tip1=0.03)


def lifebuoy(b, x, y, z, yaw=0):
    with b.at((x, y, z), (90, 0, yaw)):
        p = [(0.27 * math.cos(a), 0.27 * math.sin(a), 0) for a in np.linspace(0, 2 * math.pi, 17)]
        for i in range(16):
            b.tube(p[i:i + 2], 0.055, 'canvas', n=7, tint='#d8d0bc' if i % 4 < 2 else '#b8482e')
        b.tube([(q[0] * 1.24, q[1] * 1.24, 0) for q in p[::2]], 0.008, 'rope', n=3, S=0.4)


def kettle(b, x, y, z):
    b.lathe([(0.075, 0), (0.095, 0.04), (0.085, 0.11), (0.045, 0.145), (0.015, 0.15), (0.018, 0.17), (0, 0.175)], 'metal_paint', n=12, c=(x, y, z), tint='#4a6a80')
    b.tube([(x + 0.08, y, z + 0.07), (x + 0.13, y, z + 0.1), (x + 0.15, y, z + 0.14)], [0.018, 0.012, 0.009], 'metal_paint', n=6, tint='#4a6a80'); b.tube(arc((x, y, z + 0.13), 0.075, 0, 180, k=7, plane='xz'), 0.006, 'steel', n=4)
    b.lathe([(0.03, 0), (0.038, 0.075), (0.034, 0.075), (0.028, 0.01), (0, 0.01)], 'plain_white', n=9, c=(x + 0.02, y - 0.2, z), tint='#d8d8cc')


def nest(b, x, y, z):
    b.lathe([(0.1, 0), (0.15, 0.05), (0.13, 0.085), (0.08, 0.035), (0, 0.025)], 'nest', n=11, c=(x, y, z))
    for i in range(3):
        egg(b, (x + 0.032 * math.cos(i * 2.1), y + 0.032 * math.sin(i * 2.1), z + 0.05), (0.021, 0.021, 0.028), 'plain_white', n=8, m=5, tint='#cfe0d8')


def chest(b, x, y, z, yaw=0):
    """a sea chest with its lid up: a bottle, a coil of line, a folded chart in it"""
    with b.at((x, y, z), (0, 0, yaw)):
        w, d, h, t = 0.8, 0.45, 0.36, 0.025
        for sy in (-1, 1):
            b.box((0, sy * (d / 2 - t / 2), 0), (w, t, h), 'planks_fresh', tint='#7a5638', bottom=True, S=1, grain=0)
        for sx in (-1, 1):
            b.box((sx * (w / 2 - t / 2), 0, 0), (t, d - 2 * t, h), 'planks_fresh', tint='#7a5638', bottom=True, S=1, grain=1); b.box((sx * 0.27, -d / 2 - 0.004, 0), (0.04, 0.008, h), 'metal_rust', bottom=True)
        b.box((0, 0, 0.05), (w - 0.05, d - 0.05, 0.1), 'burlap', tint='#8d8a70', S=1); b.box((0, d / 2 + 0.03, h + 0.2), (w, 0.035, 0.44), 'planks_fresh', tint='#7a5638', S=1, grain=0)
        limb(b, [(-0.2, -0.05, 0.14), (-0.06, 0.0, 0.14), (0.0, 0.02, 0.14), (0.07, 0.045, 0.14)], [0.04, 0.04, 0.015, 0.013], 'plain_white', n=9, sub=2, tint='#5f8a6a')
        for k in range(2):
            b.lathe([(0.1, 0.0), (0.12, 0.02), (0.1, 0.04), (0.05, 0.04)], 'rope', n=9, c=(0.2, 0.02, 0.1 + 0.035 * k))


def butterfly_case(b, x, y, z, yaw=0):
    """a case of butterflies on the wall (faces -Y)"""
    with b.at((x, y, z), (0, 0, yaw)):
        b.box((0, 0, 0), (0.62, 0.05, 0.44), 'planks_fresh', tint='#6a4a30', S=1); b.box((0, -0.026, 0), (0.55, 0.004, 0.37), 'canvas', tint='#e8e0c8', S=1)
        for i in range(6):
            cx, cz, c = -0.18 + 0.18 * (i % 3), 0.09 - 0.18 * (i // 3), ('#3f7fc0', '#e0912c', '#c8b83a', '#a8402c', '#5aa088', '#d8d0c0')[i]
            for s in (-1, 1):
                q = [(cx, -0.031, cz - 0.015), (cx + s * 0.065, -0.036, cz + 0.05), (cx + s * 0.055, -0.034, cz), (cx + s * 0.04, -0.034, cz - 0.05)]; b.poly(q if s > 0 else q[::-1], 'plain_white', tint=c)
            b.box((cx, -0.034, cz), (0.006, 0.006, 0.055), 'plain_dark')


def microscope(b, x, y, z, yaw=0):
    with b.at((x, y, z), (0, 0, yaw)):
        b.box((0, 0.02, 0), (0.12, 0.17, 0.025), 'plain_dark', tint='#555048', bottom=True); b.box((0, 0.0, 0.12), (0.1, 0.1, 0.012), 'plain_dark', tint='#666055')
        b.tube([(0, 0.08, 0.02), (0, 0.095, 0.12), (0, 0.075, 0.24), (0, 0.02, 0.27)], 0.016, 'plain_dark', n=7, tint='#555048')
        b.tube([(0, 0.0, 0.15), (0, 0.0, 0.2), (0, 0.0, 0.21), (0, 0.0, 0.36)], [0.01, 0.014, 0.022, 0.022], 'metal_paint', n=9, tint='#b08a3c', cap=(True, True))


def typewriter(b, x, y, z, yaw=0):
    with b.at((x, y, z), (0, 0, yaw)):
        b.box((0, 0.04, 0), (0.36, 0.24, 0.13), 'metal_paint', tint='#3c4640', bottom=True, taper=(0.92, 0.7), S=0.7); b.box((0, -0.13, 0), (0.34, 0.14, 0.06), 'metal_paint', tint='#3c4640', bottom=True, taper=(0.98, 0.8), S=0.7)
        b.cyl((-0.23, 0.08, 0.155), (0.23, 0.08, 0.155), 0.024, 'plain_dark', n=9, tint='#4a4a46'); b.poly([(-0.1, 0.1, 0.16), (0.1, 0.1, 0.16), (0.1, 0.14, 0.33), (-0.1, 0.14, 0.33)], 'canvas', tint='#e4dcc4', ds=True)
        for r in range(3):
            for c in range(8):
                b.box((-0.13 + c * 0.037 + r * 0.008, -0.175 + r * 0.035, 0.055 + r * 0.012), (0.022, 0.022, 0.012), 'plain_white', tint='#c8c2ae', skip='-z', S=0.2)


def fern(b, x, y, z, r=0.5):
    """a fern come up through the floor"""
    for k in range(7):
        a = k * 2.4; L = r * (0.8 + 0.3 * ((k * 0.37) % 1)); d = np.array([math.cos(a), math.sin(a), 0]); sd = np.array([-d[1], d[0], 0]); o = np.array([x, y, z])
        pts = [o + d * L * t + np.array([0, 0, L * (1.25 * t - 1.05 * t * t)]) for t in (0.05, 0.35, 0.65, 0.9, 1.05)]; wd = (0.02, 0.09, 0.075, 0.035, 0.004); c = lin('#7d8f4e') * (0.7 + 0.4 * ((k * 0.61) % 1))
        b.skin([[p - sd * w * L * 2 - np.array([0, 0, w * 0.25]), p, p + sd * w * L * 2 - np.array([0, 0, w * 0.25])] for p, w in zip(pts, wd)], 'moss', closed=False, tint=c, S=0.5, ds=True, sw=0.2)


# ---------------------------------------------------------------- the houses
def beach_house(b, fallen):
    """the Keeper's bungalow: a porch to the sea, a living room, a bedroom behind a partition"""
    b.ao = (0.5, 0.62)
    W, D, zf, hw, P = 6.4, 4.6, 0.55, 2.35, 1.9; x0, x1, y0, y1 = -W / 2, W / 2, -D / 2 + 0.6, D / 2 + 0.6
    paint = dirt('#a9c4bf' if not fallen else '#8fa39d', zf); trim = '#e8e2d2'; cell = 'paint_white'
    for x in (x0 + 0.1, 0, x1 - 0.1):
        for y in (y0 + 0.1, (y0 + y1) / 2, y1 - 0.1):
            post(b, x, y, -1.2, zf - 0.05, 0.11)
    deck(b, x0, y0, x1, y1, zf, tint='#c4bba8', room=True); floor(b, x0, y0, x1, y1, zf)
    b.box((0, (y0 + y1) / 2, zf - 0.1), (x1 - x0 - 0.04, y1 - y0 - 0.04, 0.1), 'planks_grey', tint=DARK, S=3, skip='-z') if b.lod == 0 else None
    # the porch: its far end has dropped in the b state (the way in, by the steps, is whole)
    yp = y0 - P
    if fallen and b.lod < 2:
        deck(b, x0, yp, 0.9, y0, zf, tint=OLD, gone=(0,))
        with b.at((0.9, 0, zf), (0, 13, 0)):
            deck(b, 0.05, yp, x1 - 0.95, y0 - 0.05, 0, tint=OLD, gone=(1, 4))
        floor(b, x0, yp, 0.9, y0, zf); solid(b, 1.0, yp, -0.6, x1, y0, zf - 0.05)
    else:
        deck(b, x0, yp, x1, y0, zf, tint=GREY, gone=()); floor(b, x0, yp, x1, y0, zf)
    for x in (x0 + 0.1, -0.35, x1 - 0.1):
        if fallen and x > 1:
            continue
        post(b, x, yp + 0.1, -1.2, zf + 2.02, 0.065, tint=trim, cell='planks_grey')
        solid(b, x - 0.07, yp + 0.03, -0.5, x + 0.07, yp + 0.17, zf + 2.0)
    steps(b, -1.55, yp, zf, 1.3, 2)
    if b.lod < 2:
        for (a, c) in (((x0 + 0.1, -2.25),) if fallen else ((x0 + 0.1, -2.25), (-0.8, x1 - 0.1))):
            for z in (0.45, 0.88):
                b.box(((a + c) / 2, yp + 0.1, zf + z), (c - a, 0.045, 0.07), 'paint_white', tint=trim, S=1.6, grain=0)
            solid(b, a, yp + 0.05, zf, c, yp + 0.15, zf + 0.92)
    door = (1.15, 2.2, 0.0, 2.05); win = lambda a: (a, a + 0.95, 0.85, 1.85)
    gapsF = [(5.35, 5.75, 0.3, 1.5)] if fallen else []
    wall(b, (x0, y0), (x1, y0), zf, zf + hw, [door, win(3.6)], cell, paint, '#c9bfa6', gaps=gapsF, frame=trim)
    wall(b, (x1, y0), (x1, y1), zf, zf + hw, [win(1.7)], cell, paint, '#c9bfa6', gaps=[(3.5, 4.1, 0.0, 1.3)] if fallen else [], frame=trim)
    wall(b, (x1, y1), (x0, y1), zf, zf + hw, [win(1.0), win(4.2)], cell, paint, '#c9bfa6', frame=trim)
    wall(b, (x0, y1), (x0, y0), zf, zf + hw, [win(1.8)], cell, paint, '#c9bfa6', gaps=[(0.5, 0.85, 0.6, 2.0)] if fallen else [], frame=trim)
    hole = (lambda u, v: u > 0.55 and v < 0.8 and (u + v * 0.3) > 0.66) if fallen else (lambda u, v: 0.70 < u < 0.86 and 0.25 < v < 0.55)
    gable(b, x0, x1, y0, y1, zf + hw, zf + hw + 1.25, 0.45, 'corrugated', '#d2c3b2' if not fallen else '#b99a82', 'planks_grey', drop=(hole, None) if fallen else (None, hole))
    corners(b, x0, x1, y0, y1, zf, zf + hw, trim)
    # the porch roof, lower, on its own posts
    if fallen and b.lod < 2:
        with b.at((0.4, 0, 0), (0, 0, 0)):
            sheet(b, (x0 - 0.7, yp - 0.3, zf + 1.98), (3.6, 0, 0), (0, P + 0.32, 0.34), 'corrugated', 1.1, tint='#b99a82', ds=True)
        with b.at((1.1, yp - 0.1, zf - 0.4), (22, 14, -8)):
            sheet(b, (0, 0, 0), (2.5, 0, 0), (0, 2.0, 0.0), 'corrugated', 1.1, tint='#a8886e', ds=True)
    else:
        sheet(b, (x0 - 0.3, yp - 0.3, zf + 2.02), (W + 0.6, 0, 0), (0, P + 0.32, 0.32), 'corrugated', 1.1, tint='#d2c3b2', ds=b.lod < 2)
        if b.lod < 2:
            b.box((0, yp + 0.1, zf + 2.0), (W, 0.09, 0.1), 'planks_grey', tint=OLD, S=2, grain=0)
    drift(b, [(x0 - 0.06, y1 + 0.3), (x0 - 0.06, y0 - 0.2)], 0.62, 1.7, side=1); drift(b, [(x1 + 0.4, y1 + 0.06), (x0 - 0.3, y1 + 0.06)], 0.42, 1.3, side=1); drift(b, [(x0 + 0.1, yp + 0.05), (-2.45, yp + 0.05)], 0.5, 1.1, side=1)
    drift(b, [(-0.75, yp + 0.05), (0.8 if fallen else x1 + 0.2, yp + 0.05)], 0.36, 0.9, side=1); drift(b, [(x1 + 0.06, y0 - 0.3), (x1 + 0.06, y1 + 0.4)], 0.3, 0.9, side=1)
    if b.lod < 2:
        b.blob((-1.9, yp - 0.5, 0.0), (0.75, 0.5, 0.2), 'sand', n=b.n(11, 6), m=2, noise=0.12, tint='#dccba6', bottom=0.0)
    vine(b, [(x1 + 0.12, y1 - 0.4, 0.1), (x1 + 0.1, y1 - 0.7, 1.2), (x1 + 0.12, y1 - 1.0, 2.1), (x1 + 0.3, y1 - 1.6, 2.75), (x1 - 0.2, y1 - 1.7, 3.35)], 0.028, leaf=0.17) if b.lod < 2 else None
    vine(b, [(x1 + 0.1, y1 - 1.2, 0.1), (x1 + 0.09, y1 - 1.5, 0.9), (x1 + 0.1, y1 - 2.0, 1.4), (x1 + 0.1, y1 - 2.4, 2.2)], 0.02, leaf=0.13) if b.lod < 2 else None
    grass_at(b, [(x0 - 0.9, y0 + 0.4), (x0 - 0.7, y1 - 0.6), (x0 + 0.8, y1 + 0.8), (1.2, y1 + 0.7), (x1 + 0.5, y0 + 0.9), (x1 + 0.6, y1 - 1.9), (x0 - 0.5, yp + 0.2), (0.4, yp - 0.55), (2.3, yp - 0.5)])
    if b.lod:
        return
    # the door stands open against the wall, one hinge gone in the b state
    with b.at((x0 + 2.24, y0 - 0.08, zf + 0.02), (0, 9 if fallen else 0, -6)):
        b.box((0.48, 0, 1.0), (0.94, 0.045, 1.98), 'door', tint='#b9c4c0', fit=True)
    # the rooms: a partition with a wide doorway
    xm = 0.75
    wall(b, (xm, y0 + 0.06), (xm, y1 - 0.06), zf, zf + hw, [(1.2, 2.4, 0.0, 2.05)], 'planks_grey', '#b9ab90', '#b9ab90', th=0.06, frame=OLD)
    table(b, -1.9, y1 - 0.55, zf, 1.3); radio(b, -2.25, y1 - 0.42, zf + 0.74); chart(b, -1.55, y1 - 0.6, zf + 0.742, yaw=8); lamp(b, -1.14 - 0.25, y1 - 0.36, zf + 0.74)
    solid(b, -2.55, y1 - 0.87, zf, -1.25, y1 - 0.1, zf + 0.75)
    chair(b, -1.7, y1 - 1.35, zf, yaw=165, fallen=fallen)
    chart(b, -0.55, y1 - 0.06, zf + 1.45, 0.8, 0.6, up=True)
    shelf(b, x0 + 0.17, y0 + 0.75, zf + 1.05, 0.9, yaw=90)
    bed(b, x1 - 0.65, y1 - 1.15, zf)
    b.box((x1 - 1.7, y1 - 0.4, zf), (0.6, 0.42, 0.42), 'crate_side', tint='#c0a070', bottom=True, fit=True); lamp(b, x1 - 1.7, y1 - 0.4, zf + 0.42)
    # sand blown in at the door
    b.blob((-1.5, y0 + 0.45, zf - 0.02), (1.0, 0.75, 0.085), 'sand', n=12, m=2, noise=0.12, bottom=0.0, tint='#dccba6')
    if fallen:
        kettle(b, -1.3, y1 - 0.42, zf + 0.74); nest(b, x0 + 0.17, y0 + 0.5, zf + 1.456); lifebuoy(b, 0.2, y1 - 0.12, zf + 1.45)
    else:
        sill_shells(b, x0 + 4.07, y0 + 0.02, zf + 0.885); floats(b, xm - 0.75, y1 - 0.8, zf + hw + 0.1); boots(b, x0 + 0.35, y0 + 1.7, zf, 100)
    if fallen:
        for (x, y, a) in ((1.9, y1 - 2.2, 24), (2.3, y1 - 2.6, -36), (1.4, y0 + 0.7, 70)):
            b.box((x, y, zf + 0.05), (1.5, 0.16, 0.03), 'planks_grey', tint=OLD, S=1.6, grain=0) if a < 0 else None
            with b.at((x, y, zf + 0.04), (0, 3, a)):
                b.box((0, 0, 0), (1.3, 0.14, 0.03), 'planks_grey', tint=DARK, S=1.6, grain=0)
        leaves(b, [(x1 + 0.1, y1 - 0.9, 0.3), (x1 + 0.35, y1 - 0.3, 0.2), (x1 - 0.2, y1 + 0.3, 0.35)], 0.42)
    m_ = (y0 + y1) / 2
    daylight(b, (x0, y0, zf - 0.02, x1, y1, zf + hw + 1.3), [((x0 + 1.67, y0, zf + 1.0), (0, 1, 0), 2.1), ((x0 + 4.07, y0, zf + 1.35), (0, 1, 0), 0.95), ((x0, y1 - 2.27, zf + 1.35), (1, 0, 0), 0.95), ((x1, y0 + 2.17, zf + 1.35), (-1, 0, 0), 0.95), ((x1 - 1.5, y1, zf + 1.35), (0, -1, 0), 0.95), ((x1 - 4.7, y1, zf + 1.35), (0, -1, 0), 0.95)]
             + ([((2.0, m_ - 1.2, zf + hw + 0.6), (0, 0.4, -1), 4.0)] if fallen else [((-1.7, m_ + 1.3, zf + hw + 0.5), (0, -0.4, -1), 1.0)]))


def stilt_house(b, fallen):
    """the lagoon house: a thatched room on posts over the water, a veranda all round it, a ladder to the water behind"""
    b.ao = None
    W, D, zf, hw, V = 4.6, 3.8, 1.35, 2.15, 1.25; x0, x1, y0, y1 = -W / 2, W / 2, -D / 2, D / 2
    X0, X1, Y0, Y1 = x0 - V, x1 + V, y0 - V, y1 + V; reed = '#c9b184' if not fallen else '#a59474'; th = '#cdb58a' if not fallen else '#a39678'
    wet = grad('#4a4f42', '#a79f90', 0.05, 0.6)
    for x in (X0 + 0.15, x0, 0, x1, X1 - 0.15):
        for y in (Y0 + 0.15, 0, Y1 - 0.15):
            lean = (0.0, 0.0)
            post(b, x, y, -3.4, zf - 0.05, 0.1, tint=wet, lean=lean)
    if b.lod < 2:
        for y in (Y0 + 0.15, 0, Y1 - 0.15):
            b.box((0, y, zf - 0.14), (X1 - X0, 0.1, 0.16), 'planks_grey', tint=OLD, S=2.4, grain=0)
    if fallen:                                            # the back right corner of the veranda is in the water
        deck(b, X0, Y0, X1, y1 - 0.2, zf, tint=GREY, along=1); floor(b, X0, Y0, X1, y1 - 0.2, zf)
        deck(b, X0, y1 - 0.2, 0.6, Y1, zf, tint=OLD, along=1); floor(b, X0, y1 - 0.2, 0.6, Y1, zf)
        if b.lod < 2:
            with b.at((0.7, y1 - 0.1, zf), (-34, 16, 0)):
                deck(b, 0.0, 0.0, 2.5, 1.35, 0, tint=OLD, along=1, gone=(2, 5))
    else:
        deck(b, X0, Y0, X1, Y1, zf, tint=GREY, along=1); floor(b, X0, Y0, X1, Y1, zf)
    door = (1.75, 2.85, 0, 1.98); win = lambda a, w=1.0: (a, a + w, 0.75, 1.65)
    kw = dict(frame='#b89a68')
    wall(b, (x0, y0), (x1, y0), zf, zf + hw, [win(0.4, 0.9), door], 'gills', reed, '#b9a27a', **kw)
    wall(b, (x1, y0), (x1, y1), zf, zf + hw, [win(1.3, 1.2)], 'gills', reed, '#b9a27a', gaps=[(2.9, 3.5, 0, 1.6)] if fallen else [], **kw)
    wall(b, (x1, y1), (x0, y1), zf, zf + hw, [win(1.8)], 'gills', reed, '#b9a27a', gaps=[(0.35, 0.9, 0.3, 2.15)] if fallen else [], **kw)
    wall(b, (x0, y1), (x0, y0), zf, zf + hw, [win(1.3, 1.2)], 'gills', reed, '#b9a27a', **kw)
    corners(b, x0, x1, y0, y1, zf, zf + hw, '#b89a68', 0.12, 'bark')
    # the thatch: a hipped roof, its edge ragged, open where it has slid off
    ze, zr, o = zf + hw - 0.25, zf + hw + 1.75, 0.85
    c = [(x0 - o, y0 - o), (x1 + o, y0 - o), (x1 + o, y1 + o), (x0 - o, y1 + o)]; r0, r1 = (-0.75, 0, zr), (0.75, 0, zr); tops = [(r0, r1), (r1, r1), (r1, r0), (r0, r0)]
    for i in range(4):
        A, B_ = np.array((*c[i], ze)), np.array((*c[(i + 1) % 4], ze)); T0, T1 = np.array(tops[i][0]), np.array(tops[i][1])
        nu = (6, 3, 1)[b.lod]; nv = (4, 2, 1)[b.lod]; gone = (lambda u, v: False) if not fallen or b.lod == 2 else {0: lambda u, v: u > 0.62 and v < 0.75, 1: lambda u, v: u < 0.45 and v < 0.55, 2: lambda u, v: u < 0.42 and v < 0.62}.get(i, lambda u, v: False)
        pt = lambda u, v: (A * (1 - u) + B_ * u) * (1 - v) + (T0 * (1 - u) + T1 * u) * v + np.array([0, 0, (0.05 * math.sin(u * 9 + i * 2 + v * 4) if 0 < u < 1 else 0) - (0.13 * abs(math.sin(u * 13 + i)) if v == 0 and b.lod == 0 else 0)])
        for ku in range(nu):
            for kv in range(nv):
                if gone((ku + 0.5) / nu, (kv + 0.5) / nv):
                    continue
                q = [pt(ku / nu, kv / nv), pt((ku + 1) / nu, kv / nv), pt((ku + 1) / nu, (kv + 1) / nv), pt(ku / nu, (kv + 1) / nv)]
                if np.linalg.norm(q[2] - q[3]) < 1e-6:
                    q = q[:3]; uv = [(0, 0), (1, 0), (0.5, 1)]
                else:
                    uv = [(0, 0), (1, 0), (1, 1), (0, 1)]
                b._add(q, [(list(range(len(q))), uv)], 'nest', grad('#8a7450', th, ze - 0.1, ze + 1.2) if not fallen else grad('#6f6448', th, ze - 0.1, ze + 1.2), ds=b.lod == 0)
                if kv == 0 and b.lod < 2:                  # the cut edge of the thatch
                    dn = np.array([0, 0, 0.16]); b._add([q[0] - dn, q[1] - dn, q[1], q[0]], [([0, 1, 2, 3], [(0, 0), (1, 0), (1, 0.3), (0, 0.3)])], 'nest', '#8f7a52', ds=b.lod == 0)
    if b.lod < 2:
        b.tube([(r0[0] - 0.25, 0, zr + 0.02), (r1[0] + 0.25, 0, zr + 0.02)], 0.13, 'nest', n=b.n(6, 4), tint=th, cap=(True, True))
        for i in range(4):
            b.tube([(*c[i], ze - 0.12), (tops[i][0][0], 0, zr - 0.12)], 0.05, 'bark', n=b.n(5, 3), tint=OLD)
    # the rail, broken off in places; open at the front, where the boardwalk comes
    rails = [((X0 + 0.1, Y0 + 0.1), (-0.75, Y0 + 0.1)), ((0.95, Y0 + 0.1), (X1 - 0.1, Y0 + 0.1)), ((X0 + 0.1, Y0 + 0.1), (X0 + 0.1, Y1 - 0.1))] + ([] if fallen else [((X1 - 0.1, Y0 + 0.1), (X1 - 0.1, Y1 - 0.1))])
    if b.lod < 2:
        for (p, q) in rails:
            L = math.hypot(q[0] - p[0], q[1] - p[1]); n = max(1, int(L / 1.5))
            for i in range(n + 1):
                t = i / n; post(b, p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, zf, zf + 0.92, 0.035, tint=OLD)
            b.tube([(*p, zf + 0.9), (*q, zf + 0.9)], 0.03, 'bark', n=b.n(4, 3), tint=GREY)
            b.tube([(*p, zf + 0.5), (*q, zf + 0.5)], 0.02, 'bark', n=3, tint=GREY)
            solid(b, min(p[0], q[0]) - 0.05, min(p[1], q[1]) - 0.05, zf, max(p[0], q[0]) + 0.05, max(p[1], q[1]) + 0.05, zf + 0.95)
    if b.lod:
        return
    hammock_mesh(b, (x0 + 0.1, y1 - 0.35, zf + 1.75), (x1 - 1.0, y1 - 0.25, zf + 1.75), sag=0.95)
    table(b, x1 - 0.5, y0 + 1.15, zf, 1.0, 0.6, yaw=90); chart(b, x1 - 0.5, y0 + 1.0, zf + 0.742, yaw=80); lamp(b, x1 - 0.42, y0 + 1.5, zf + 0.74); solid(b, x1 - 0.8, y0 + 0.65, zf, x1 - 0.1, y0 + 1.65, zf + 0.75)
    chair(b, x1 - 1.25, y0 + 1.25, zf, yaw=-80, fallen=fallen)
    shelf(b, x0 + 0.17, y0 + 1.0, zf + 1.68, 0.8, yaw=90)
    crate(b, (x0 + 0.45, y0 + 0.5, zf), (0.6, 0.45, 0.42), yaw=5, battens=False); solid(b, x0 + 0.1, y0 + 0.2, zf, x0 + 0.8, y0 + 0.78, zf + 0.42 + 0.3)
    if fallen:
        chest(b, x0 + 1.5, y1 - 0.5, zf, 4); solid(b, x0 + 1.05, y1 - 0.78, zf, x0 + 1.95, y1 - 0.2, zf + 0.8); nest(b, x1 - 0.5, y0 + 1.45 - 0.75, zf + 0.74)
    else:
        floats(b, -0.6, 0.3, zf + hw + 0.35, 3); conch(b, x1 - 0.62, y0 + 0.78, zf + 0.74); sill_shells(b, x0 + 0.85, y0, zf + 0.785)
    daylight(b, (x0, y0, zf - 0.02, x1, y1, zf + hw + 1.6), [((x0 + 2.3, y0, zf + 1.0), (0, 1, 0), 2.1), ((x0 + 0.85, y0, zf + 1.2), (0, 1, 0), 0.8), ((x1, y0 + 1.9, zf + 1.2), (-1, 0, 0), 1.1), ((x1 - 2.3, y1, zf + 1.2), (0, -1, 0), 0.9), ((x0, y1 - 1.9, zf + 1.2), (1, 0, 0), 1.1)] + ([((1.5, -1.0, zf + hw + 0.6), (-0.4, 0.4, -1), 3.0)] if fallen else []))
    # fish traps and a coil of rope on the veranda, a ladder down to the water
    for (x, y) in ((X0 + 0.6, Y1 - 0.5), (X0 + 0.55, Y1 - 1.15)):
        b.lathe([(0.24, 0), (0.27, 0.2), (0.22, 0.5), (0.1, 0.55)], 'net', n=8, c=(x, y, zf), tint='#b9a070')
        b.lathe([(0.25, 0.0), (0.27, 0.03), (0.24, 0.05), (0.23, 0.0)], 'bark', n=8, c=(x, y, zf), tint=OLD)
    for k in range(3):
        b.lathe([(0.17, 0.0), (0.2, 0.025), (0.17, 0.05), (0.08, 0.05), (0.08, 0.0)], 'rope', n=8, c=(X1 - 0.5, Y0 + 0.5, zf + 0.045 * k))
    for s in (-1, 1):
        bar(b, (-1.2 + s * 0.22, Y1 + 0.05, zf + 0.2), (-1.2 + s * 0.22, Y1 + 0.35, -1.2), 0.03, 'bark', OLD)
    for i in range(6):
        t = 0.12 + i * 0.15; bar(b, (-1.42, Y1 + 0.05 + 0.3 * t, zf + 0.2 - 2.55 * t), (-0.98, Y1 + 0.05 + 0.3 * t, zf + 0.2 - 2.55 * t), 0.02, 'bark', GREY)


def forest_house(b, fallen):
    """the green house: a field station the forest is taking back; in the b state a tree has come up through its roof"""
    b.ao = (0.6, 0.6)
    W, D, zf, hw = 5.8, 4.8, 0.7, 2.4; x0, x1, y0, y1 = -W / 2, W / 2, -D / 2, D / 2
    paint = dirt(grad('#5a6446', '#b2b898', 0.6, 2.6), zf, '#48503a'); inner = '#b8b292'; trim = '#9aa084'
    for x in (x0 + 0.22, 0, x1 - 0.22):
        for y in (y0 + 0.22, 0, y1 - 0.22):
            if b.lod == 2:
                continue
            b.box((x, y, -1.0), (0.34, 0.34, zf + 0.92), 'rock', bottom=True, tint='#a3a58c', S=1.4, skip='-z+z')
    deck(b, x0, y0, x1, y1, zf, tint='#b4ab92', room=True); b.box((0, 0, zf - 0.1), (W - 0.04, D - 0.04, 0.1), 'planks_grey', tint=DARK, S=3, skip='-z') if b.lod == 0 else None; floor(b, x0, y0, x1, y1, zf)
    door = (2.35, 3.45, 0, 2.05); win = lambda a, w=1.15: (a, a + w, 0.8, 1.85)
    wall(b, (x0, y0), (x1, y0), zf, zf + hw, [win(0.6), door, win(4.1)], 'paint_white', paint, inner, frame=trim)
    wall(b, (x1, y0), (x1, y1), zf, zf + hw, [win(1.7)], 'paint_white', paint, inner, gaps=[(3.4, 4.5, 0.0, 1.9)] if fallen else [], frame=trim)
    wall(b, (x1, y1), (x0, y1), zf, zf + hw, [win(3.6)], 'paint_white', paint, inner, gaps=[(0.3, 1.5, 0.6, 2.4)] if fallen else [], frame=trim)
    wall(b, (x0, y1), (x0, y0), zf, zf + hw, [win(1.7)], 'paint_white', paint, inner, frame=trim)
    hole = (lambda u, v: 0.6 < u < 0.97 and v < 0.85) if fallen else (lambda u, v: False)
    mossy = grad('#7f8560', '#b8a392', zf + hw - 0.2, zf + hw + 1.3)
    gable(b, x0, x1, y0, y1, zf + hw, zf + hw + 1.45, 0.6, 'corrugated', '#b39c86', 'planks_grey', drop=(hole, None), moss=mossy)
    corners(b, x0, x1, y0, y1, zf, zf + hw, trim)
    # stone steps and a landing: 1.5 m wide
    if b.lod < 2:
        b.box((-0.0, y0 - 0.45, -0.5), (1.7, 0.9, zf + 0.49), 'rock', bottom=True, tint='#a3a58c', S=1.6, skip='-z')
        for i in range(2):
            b.box((-0.0, y0 - 1.05 - 0.3 * i, -0.5), (1.7, 0.32, zf + 0.5 - 0.23 * (i + 1)), 'rock', bottom=True, tint='#a3a58c', S=1.6, skip='-z')
    floor(b, -0.85, y0 - 0.9, 0.85, y0, zf - 0.01); floor(b, -0.85, y0 - 1.8, 0.85, y0 - 0.9, -0.02, zf - 0.01, 1)
    if b.lod == 2:
        for p in ((x0 - 0.2, y1 - 0.6, 0.5), (x1 + 0.1, y0 + 0.8, 0.4)):
            b.blob(p, (0.8, 0.8, 0.7), 'moss', n=5, m=1, noise=0.2, tint='#8a8c64')
        return
    for q in ([(x0 - 0.05, y1 + 0.2), (x0 - 0.05, y0 - 0.2)], [(x1 + 0.2, y1 + 0.05), (x0 - 0.2, y1 + 0.05)], [(x1 + 0.05, y0 - 0.2), (x1 + 0.05, y1 + 0.2)], [(x0 - 0.2, y0 - 0.05), (-1.0, y0 - 0.05)], [(1.0, y0 - 0.05), (x1 + 0.2, y0 - 0.05)]):
        drift(b, q, 0.42, 0.9, side=1, tint='#8f8262')
    grass_at(b, [(x0 - 0.8, y0 + 2.4), (x1 + 0.7, y1 - 2.1), (-1.6, y0 - 0.8), (1.5, y0 - 0.9), (-1.2, y0 - 1.6), (1.3, y0 - 1.9), (0.2, y1 + 0.8), (x0 + 1.4, y1 + 0.7)], 0.55)
    # the forest at it: vines up the corners and over the eaves, leaves heaped at the walls
    vine(b, [(x0 - 0.1, y0 + 0.5, 0.0), (x0 - 0.1, y0 + 0.35, 1.3), (x0 - 0.12, y0 + 0.6, 2.5), (x0 - 0.4, y0 + 0.9, 3.1), (x0 - 0.1, y0 + 1.5, 3.75), (x0 + 0.6, y0 + 2.0, 4.35)], 0.035, leaf=0.2)
    vine(b, [(x1 + 0.1, y0 + 0.3, 0.0), (x1 + 0.09, y0 + 0.5, 1.5), (x1 + 0.3, y0 + 0.2, 3.0), (x1 - 0.5, y0 + 0.3, 3.45), (x1 - 1.4, y0 + 0.4, 3.5)], 0.03, leaf=0.18)
    vine(b, [(x0 + 1.2, y1 + 0.12, 0.0), (x0 + 1.0, y1 + 0.1, 1.6), (x0 + 1.5, y1 + 0.35, 3.0), (x0 + 1.7, y1 - 0.9, 3.9)], 0.03, leaf=0.18)
    leaves(b, [(x0 - 0.45, y0 + 1.2, 0.35), (x0 - 0.5, y1 - 0.8, 0.45), (x0 - 0.3, y1 + 0.3, 0.3), (x1 + 0.45, y1 - 1.0, 0.35), (x1 + 0.5, y0 + 1.6, 0.3), (0.9, y1 + 0.45, 0.3), (x0 + 0.5, y0 - 0.4, 0.22), (x1 - 0.6, y0 - 0.45, 0.25)], 0.52)
    if fallen:
        # the tree through the roof is the game's own (src/data/sights.js `trees`): here only the broken floor about its foot
        tx, ty = 1.7, -0.75; solid(b, tx - 0.2, ty - 0.2, -0.4, tx + 0.2, ty + 0.2, 5)
        if b.hi():
            b.blob((tx, ty, zf - 0.04), (0.5, 0.46, 0.13), 'soil', n=11, m=2, noise=0.25, bottom=0.0, tint='#8a7a5c')
            for a in (20, 95, 160, 250, 320):
                with b.at((tx + 0.42 * math.cos(math.radians(a)), ty + 0.42 * math.sin(math.radians(a)), zf + 0.05), (0, -14, a)):
                    b.box((0, 0, 0), (0.42, 0.13, 0.03), 'planks_grey', tint=DARK, S=1.6, grain=0)
    if b.lod:
        return
    with b.at((x0 + 3.5, y0 - 0.08, zf + 0.02), (0, 0, -8)):
        b.box((0.5, 0, 1.0), (0.98, 0.045, 1.98), 'door', tint='#9fae88', fit=True)
    # the study: a desk with the map being drawn, books, jars, a camp bed
    table(b, x0 + 0.55, 0.35, zf, 1.5, 0.75, yaw=90, tint='#9a7a54'); chart(b, x0 + 0.55, 0.3, zf + 0.742, 0.8, 0.58, yaw=84); lamp(b, x0 + 0.42, 0.95, zf + 0.74); solid(b, x0 + 0.1, -0.45, zf, x0 + 0.95, 1.15, zf + 0.75)
    chair(b, x0 + 1.25, 0.2, zf, yaw=80, fallen=fallen)
    shelf(b, x0 + 3.1, y1 - 0.17, zf + 1.05, 1.4, what='books'); shelf(b, x0 + 0.17, y0 + 0.75, zf + 1.1, 0.8, yaw=90)
    chart(b, x0 + 4.45, y1 - 0.06, zf + 1.5, 0.8, 0.6, up=True) if not fallen else None
    if not fallen:
        bed(b, x1 - 0.6, y1 - 1.15, zf); radio(b, x0 + 0.5, -0.1, zf + 0.742, yaw=95)
        butterfly_case(b, x1 - 0.12, y0 + 0.95, zf + 1.55, -90); microscope(b, x0 + 0.5, 0.75, zf + 0.742, 60)
    else:
        typewriter(b, x0 + 0.55, -0.1, zf + 0.742, 90); fern(b, 0.7, 1.5, zf, 0.62); fern(b, x1 - 0.7, 0.9, zf, 0.5)
    ho = [((x0 + 2.9, y0, zf + 1.0), (0, 1, 0), 2.2), ((x0 + 1.17, y0, zf + 1.3), (0, 1, 0), 1.2), ((x0 + 4.67, y0, zf + 1.3), (0, 1, 0), 1.2), ((x1, y0 + 2.27, zf + 1.3), (-1, 0, 0), 1.2), ((x1 - 4.17, y1, zf + 1.3), (0, -1, 0), 1.2), ((x0, y1 - 2.27, zf + 1.3), (1, 0, 0), 1.2)] + ([((1.7, -1.2, zf + hw + 0.7), (0, 0.4, -1), 4.5)] if fallen else [])
    for (x, y, r) in ((0.6, 0.8, 0.5), (-0.6, -1.3, 0.4), (1.9, -1.2, 0.45)):
        b.flatcard((x, y, zf), r * 2, r * 2, 'leaf_card', yaw=float(b.rng.uniform(0, 360)), z=0.02)
    daylight(b, (x0, y0, zf - 0.02, x1, y1, zf + hw + 1.5), ho)
    b.lathe([(0.13, 0), (0.15, 0.26)], 'metal_rust', n=9, c=(x1 - 0.5, y0 + 0.5, zf)); b.lathe([(0.15, 0.26), (0.12, 0.04), (0, 0.04)], 'metal_rust', n=9, c=(x1 - 0.5, y0 + 0.5, zf), tint='#8a7466')


HOUSE = dict(places=['settlement'], per100=0.0, spacing=300, lods=3, align='yaw', lod0_to=40, cull=1500)
asset('bungalow_beach_a', 'sights', 'an abandoned beach bungalow, weathered: a porch, two rooms, a radio and a chart on the table', **HOUSE)(lambda b: beach_house(b, False))
asset('bungalow_beach_b', 'sights', 'the same kind of house falling down: half the porch gone, a hole in the roof', **HOUSE)(lambda b: beach_house(b, True))
asset('bungalow_stilt_a', 'sights', 'an abandoned thatched house on stilts over the water, a veranda round it, a hammock inside', **HOUSE)(lambda b: stilt_house(b, False))
asset('bungalow_stilt_b', 'sights', 'the same kind of house with a corner of its veranda in the water and the thatch sliding off', **HOUSE)(lambda b: stilt_house(b, True))
asset('bungalow_forest_a', 'sights', 'an abandoned field station in the forest, vines over it, a map on the desk', **HOUSE)(lambda b: forest_house(b, False))
asset('bungalow_forest_b', 'sights', 'the same kind of house with a tree grown up through the roof', **HOUSE)(lambda b: forest_house(b, True))


# ---------------------------------------------------------------- by the water
@asset('boardwalk', 'sights', 'six metres of an old boardwalk on posts, 1.35 m over the water; the far end joins the next', ['water'], per100=0.0, lods=3, lod0_to=40, cull=900)
def boardwalk(b):
    b.ao = None
    for y in (-2.9, 0.0, 2.9):
        for s in (-1, 1):
            post(b, s * 0.52, y, -3.0, 1.32 if (y, s) != (0.0, 1) else 1.9, 0.07, tint=grad('#4a4f42', '#a79f90', 0.05, 0.6))
    if b.lod == 0:
        for s in (-1, 1):
            b.box((s * 0.42, 0, 1.24), (0.08, 6.0, 0.12), 'planks_grey', tint=OLD, S=2.4, grain=1)
        for i in range(19):
            if i in (4, 11, 12):
                b.box((0.18, -2.85 + i * 0.316, 1.325), (0.8, 0.17, 0.045), 'planks_grey', tint=OLD, S=1.6, grain=0); continue
            k = float(b.rng.uniform(0.8, 1.05))
            with b.at((0, -2.85 + i * 0.316, 1.325), (0, 0, float(b.rng.uniform(-3, 3)))):
                b.box((0, 0, 0), (1.16, 0.27, 0.045), 'planks_grey', tint=np.tile(lin(GREY) * k, (4, 1)), S=1.6, grain=0)
    else:
        deck(b, -0.58, -3, 0.58, 3, 1.35, tint=GREY)
    floor(b, -0.6, -3.02, 0.6, 3.02, 1.35)


@asset('boardwalk_ramp', 'sights', 'the shore end of the boardwalk: planks rising from the sand to 1.35 m over 5 m', ['beach'], per100=0.0, lods=2, lod0_to=40, cull=900)
def boardwalk_ramp(b):
    b.ao = None
    a = math.degrees(math.atan2(1.35, 5.0)); L = math.hypot(1.35, 5.0)
    with b.at((0, -2.5, 0), (a, 0, 0)):
        for s in (-1, 1):
            b.box((s * 0.42, L / 2, -0.1), (0.08, L, 0.12), 'planks_grey', tint=OLD, S=2.4, grain=1)
        n = 16 if b.lod == 0 else 1
        for i in range(n):
            b.box((0, (i + 0.5) * L / n, -0.02), (1.16, L / n - (0.05 if n > 1 else 0), 0.045), 'planks_grey', tint=GREY, S=1.6 if n > 1 else 5, grain=0 if n > 1 else 1)
    for y in (0.0, 2.3):
        for s in (-1, 1):
            post(b, s * 0.52, y, -1.5, 0.27 * (y + 2.5) - 0.05, 0.07)
    floor(b, -0.6, -2.5, 0.6, 2.52, 0.0, 1.35, 1)


@asset('jetty_broken', 'sights', 'an old jetty whose middle has gone: twelve metres stand, posts go on without it', ['water'], per100=0.0, lods=3, lod0_to=45, cull=1500)
def jetty_broken(b):
    b.ao = None
    wet = grad('#4a4f42', '#a79f90', 0.05, 0.6)
    for i in range(10):
        y = 0.4 - i * 2.3
        for s in (-1, 1):
            if (i, s) in ((6, 1), (8, -1)):
                continue
            tilt = 0.0 if i < 5 else float(b.rng.uniform(-0.35, 0.35))
            post(b, s * 0.8, y, -3.6, (0.86 if i < 6 else 0.35 + 0.5 * float(b.rng.random())), 0.1, tint=wet, lean=(tilt, 0))
    deck(b, -0.95, -8.9, 0.95, 1.2, 0.9, tint=GREY, along=0, gone=(24, 27)) if b.lod else None
    if b.lod == 0:
        for s in (-1, 1):
            b.box((s * 0.7, -4.6, 0.8), (0.1, 11.2, 0.14), 'planks_grey', tint=OLD, S=2.4, grain=1)
        for i in range(32):
            y = 1.05 - i * 0.316
            if i in (13, 21, 26, 28, 29):
                b.box((-0.35, y, 0.875), (1.1, 0.2, 0.05), 'planks_grey', tint=OLD, S=1.6, grain=0); continue
            with b.at((0, y, 0.875), (0, 0, float(b.rng.uniform(-2, 2)))):
                b.box((0, 0, 0), (1.9, 0.28, 0.05), 'planks_grey', tint=np.tile(lin(GREY) * float(b.rng.uniform(0.78, 1.05)), (4, 1)), S=1.9, grain=0)
        # a bay hanging into the water, a loose plank, a rope from the last post
        with b.at((0.1, -9.2, 0.75), (17, 7, 0)):
            for i in range(7):
                b.box((0, -0.3 - i * 0.34, 0), (1.8, 0.27, 0.05), 'planks_grey', tint=OLD, S=1.9, grain=0)
        rope(b, [(-0.8, -8.8, 0.95), (-0.95, -9.3, 0.3), (-0.8, -9.8, -0.3)], 0.018)
    floor(b, -0.95, -8.9, 0.95, 1.2, 0.9); floor(b, -0.6, 1.2, 0.6, 2.5, 0.9, 0.0, 1)
    with b.at((0, 1.2, 0.9), (0, 0, 0)):
        for i in range(3 if b.lod < 2 else 0):
            b.box((0, 0.2 + i * 0.4, -0.2 - i * 0.24), (1.2, 0.36, 0.05), 'planks_grey', tint=GREY, S=1.6, grain=0)


@asset('boat_holed', 'sights', 'a rowing boat with its planks stove in, heeled over in the sand, 3.6 m', ['beach'], per100=0.0, lods=2, lod0_to=30, cull=500)
def boat_holed(b):
    from env_props_models import _hull
    k, m = (12, 11) if b.hi() else (6, 5); b.ao = (0.25, 0.6)
    with b.at((0, 0, 0.06), (3, 34, 0)):
        H = _hull(b, k, m); P = [[np.array(p, float) * 1.08 for p in r] for r in H]
        def holed(i, j):
            return b.hi() and ((i in (4, 5) and j in (7, 8)) or (i == 6 and j == 7) or (i == 2 and j == 3))
        for flip, dz, cell, t in ((False, 0.0, 'paint_red', '#c9a08e'), (True, 0.012, 'planks_grey', '#a8987c')):
            for i in range(k - 1):
                for j in range(m - 1):
                    if holed(i, j):
                        continue
                    q = [P[i][j], P[i][j + 1], P[i + 1][j + 1], P[i + 1][j]]; q = [p + np.array([0, 0, dz]) for p in q]; uv = [(i / 3 % 1, j / (m - 1)), (i / 3 % 1, (j + 1) / (m - 1)), (i / 3 % 1 + 0.33, (j + 1) / (m - 1)), (i / 3 % 1 + 0.33, j / (m - 1))]
                    ix = [0, 1, 2, 3] if not flip else [3, 2, 1, 0]
                    b._add(q, [(ix, [uv[c] for c in ix])], cell, t)
        b.poly([p for p in P[0]], 'planks_grey', tint='#a8987c', ds=True)
        for s in (0, -1):
            b.tube([r[s] + np.array([0, 0, 0.012]) for r in P], 0.024, 'planks_grey', n=b.n(4, 3), S=1.2, tint=OLD, cap=(True, True))
        if b.hi():
            for i in (2, 3, 5, 7, 8, 9):
                b.tube([P[i][j] + np.array([0, 0, 0.02]) for j in range(0, m, 2)], 0.018, 'planks_grey', n=3, tint=DARK)
            for i in (3, 7):
                q = P[i]; b.box(((q[0] + q[-1]) / 2 - np.array([0, 0, 0.1])), (abs(q[0][0]) * 1.9, 0.24, 0.03), 'planks_grey', tint=OLD, S=1.4, grain=0)
    b.blob((0.35, 0.2, -0.05), (1.0, 1.7, 0.22), 'sand', n=b.n(10, 6), m=2, noise=0.12, bottom=0.0)
    if b.hi():
        with b.at((-1.1, 0.4, 0.03), (0, 2, 18)):
            b.cyl((0, -1.1, 0), (0, 0.7, 0.03), 0.022, 'planks_grey', n=5); b.box((0, 0.95, 0.03), (0.13, 0.55, 0.018), 'planks_grey', S=1)
        tuft(b, (0.95, 0.9, 0), 0.5, 0.4); tuft(b, (0.8, -1.2, 0), 0.4, 0.35)
    solid(b, -0.75, -1.8, -0.2, 0.75, 1.75, 0.75)


@asset('net_poles', 'sights', 'fishing nets left to dry on leaning poles, floats on them, 5 m', ['beach'], per100=0.0, lods=2, lod0_to=30, cull=350)
def net_poles(b):
    P = [(-2.5, 0.1, 1.9), (-0.8, -0.1, 2.1), (0.9, 0.1, 1.95), (2.5, 0.0, 1.5)]
    for i, (x, y, h) in enumerate(P):
        post(b, x, y, -0.5, h, 0.045, lean=(0.12 * (i - 1.5), 0.05)); solid(b, x - 0.08, y - 0.08, -0.3, x + 0.08, y + 0.08, h)
    top = lambda i: np.array([P[i][0] + 0.12 * (i - 1.5), P[i][1] + 0.05, P[i][2] - 0.08])
    for i in range(3):
        a, c = top(i), top(i + 1); k = 5 if b.hi() else 2; up, lo = [], []
        for j in range(k + 1):
            t = j / k; s = math.sin(t * math.pi); p = a * (1 - t) + c * t - np.array([0, 0, 0.28 * s]); up.append(p); lo.append(p - np.array([0, 0.12 * math.sin(j * 1.7), (1.2 if i != 1 else 0.75) + 0.15 * math.sin(j * 2.3)]))
        b.skin([lo, up], 'net', closed=False, tint='#8fa08c', S=1.0, sw=0.3)
        b.tube(up, 0.012, 'rope', n=3, S=0.3)
        for j in range(1, k, 1 if b.hi() else 9):
            b.blob(up[j] - np.array([0, 0, 0.03]), 0.055, 'buoy', n=5, m=1, noise=0, tint='#e8b890')
    b.flatcard((1.3, 0.7, 0), 1.7, 1.2, 'net', yaw=20, z=0.03, tint='#8fa08c')
    if b.hi():
        b.blob((1.5, 0.75, 0.02), (0.6, 0.4, 0.2), 'net', n=8, m=2, noise=0.3, bottom=0.0, tint='#7d8f7c')


# ---------------------------------------------------------------- a camp, a hammock, a lookout, a pump, a machine
@asset('lean_to', 'sights', 'a castaway\'s lean-to of driftwood, palm thatch and a sail, a bed of leaves under it, 3 m', ['beach'], per100=0.0, lods=2, lod0_to=30, cull=450)
def lean_to(b):
    for x in (-1.4, 1.4):
        post(b, x, -0.9, -0.4, 1.95, 0.06, tint='#c4bcae', cell='driftwood'); solid(b, x - 0.08, -0.98, -0.2, x + 0.08, -0.82, 1.9)
        b.tube([(x, -0.95, 1.9), (x * 1.02, 1.35, 0.05)], 0.05, 'driftwood', n=b.n(6, 4), tint='#c4bcae')
    b.tube([(-1.75, -0.9, 1.92), (0, -0.93, 1.88), (1.75, -0.9, 1.94)], 0.05, 'driftwood', n=b.n(6, 4), tint='#c4bcae', cap=(True, True))
    sheet(b, (-1.65, -1.05, 1.98), (1.7, 0, 0.0), (0, 2.45, -1.95), 'nest', 1.0, tint='#bba677', ds=True)
    rows = [[(0.02 + 1.65 * u, -1.1 + 2.45 * v, 1.98 - 1.93 * v - 0.12 * math.sin(math.pi * u) * math.sin(math.pi * v)) for u in np.linspace(0, 1, 4 if b.hi() else 2)] for v in np.linspace(0, 1, 5 if b.hi() else 2)]
    b.skin(rows, 'canvas', closed=False, tint='#d9cdb0', S=1.5, ds=True, sw=0.25)
    if b.hi():
        b.box((0.0, 0.1, 0.05), (2.0, 1.0, 0.1), 'nest', tint='#a0925a', taper=(0.95, 0.9), S=1.2); b.box((0.2, 0.05, 0.13), (1.8, 0.75, 0.05), 'burlap', tint='#8b98a6', S=1.4, taper=(0.97, 0.9))
        crate(b, (-1.0, -0.75, 0), (0.5, 0.36, 0.34), yaw=12, battens=False); lamp(b, -1.0, -0.75, 0.34)
        for (x, y) in ((0.95, -0.7), (1.1, -0.55), (0.98, -0.45)):
            b.blob((x, y, 0.09), (0.1, 0.1, 0.11), 'bark', n=6, m=2, noise=0.05, tint='#b08a5c')
        # days counted on the post
        for i in range(9):
            b.box((-1.4, -0.965, 0.9 + i * 0.045), (0.06, 0.01, 0.008), 'plain_white', tint='#efe4cc')


@asset('hammock_posts', 'sights', 'a hammock between two leaning posts, 3.4 m', ['beach'], per100=0.0, lods=2, lod0_to=25, cull=260)
def hammock_posts(b):
    for s in (-1, 1):
        post(b, s * 1.55, 0, -0.5, 1.95, 0.07, tint='#c4bcae', cell='driftwood', lean=(s * 0.18, 0)); solid(b, s * 1.62 - 0.12, -0.1, -0.2, s * 1.62 + 0.12, 0.1, 1.9)
    hammock_mesh(b, (-1.68, 0, 1.65), (1.68, 0, 1.65), sag=1.0)


@asset('lookout_tower', 'sights', 'a timber lookout, 7.5 m: a ladder, a platform with a roof, a telescope left on its stand', ['meadow'], per100=0.0, lods=3, lod0_to=60, cull=2500)
def lookout_tower(b):
    b.ao = (0.6, 0.65); zt = 5.2; r0, r1 = 1.75, 1.2
    for sx in (-1, 1):
        for sy in (-1, 1):
            if b.lod == 2:
                b.skin([[(sx * r + dx * 0.1, sy * r + dy * 0.1, z) for dx, dy in ((-1, -1), (1, -1), (1, 1), (-1, 1))] for r, z in ((r0, -0.4), (r1, zt + 2.3))], 'planks_grey', tint=OLD)
            else:
                b.cyl((sx * r0, sy * r0, -0.8), (sx * r1, sy * r1, zt), 0.11, 'bark', r1=0.09, n=b.n(7, 4), tint=OLD, S=1.4); b.cyl((sx * r1, sy * r1, zt), (sx * r1, sy * r1, zt + 2.2), 0.07, 'bark', n=b.n(6, 4), tint=OLD, S=1.4)
            solid(b, sx * r0 - 0.16, sy * r0 - 0.16, -0.4, sx * r0 + 0.16, sy * r0 + 0.16, 2.6); solid(b, sx * r1 - 0.3, sy * r1 - 0.3, 2.6, sx * r1 + 0.3, sy * r1 + 0.3, zt)
    if b.lod < 2:
        at = lambda k, z: r0 + (r1 - r0) * (z + 0.8) / (zt + 0.8)
        for (z0, z1) in ((0.3, 2.5), (2.6, 4.8)):
            for (ax, s) in ((0, 1), (0, -1), (1, -1), (1, 1)):
                if (ax, s) == (1, -1) and z0 < 1:
                    continue
                for d in ((-1, 1) if b.hi() else (1,)):
                    a, c = at(0, z0), at(0, z1); p = (s * a, -d * a, z0) if ax == 0 else (-d * a, s * a, z0); q = (s * c, d * c, z1) if ax == 0 else (d * c, s * c, z1)
                    bar(b, p, q, 0.045, 'bark', GREY)
    deck(b, -1.55, -1.55, 1.55, 1.55, zt + 0.08, tint=GREY); solid(b, -1.55, -1.55, zt - 0.1, 1.55, 1.55, zt + 0.05)
    solid(b, -1.55, -1.55, zt + 1.9, 1.55, 1.55, zt + 3.2)
    if b.lod < 2:
        for z in (0.55, 1.0):
            for (p, q) in (((-1.5, -1.5), (1.5, -1.5)), ((1.5, -1.5), (1.5, 1.5)), ((-1.5, 1.5), (-1.5, -1.5)), ((-1.5, 1.5), (0.3, 1.5))):
                bar(b, (*p, zt + z), (*q, zt + z), 0.035, 'bark', GREY)
    ap = (0, 0, zt + 3.3); c = [(-1.9, -1.9), (1.9, -1.9), (1.9, 1.9), (-1.9, 1.9)]
    for i in range(4):
        p, q = c[i], c[(i + 1) % 4]; b.poly([(*p, zt + 2.05), (*q, zt + 2.05), ap], 'nest', tint='#b8a478', uv=[(0, 0), (1, 0), (0.5, 1)], ds=b.lod < 2)
    if b.lod < 2:
        for s in (-1, 1):
            bar(b, (0.9 + s * 0.25, 2.1, -0.2), (0.9 + s * 0.25, 1.5, zt + 1.0), 0.04, 'bark', GREY)
        for i in range(17 if b.hi() else 0):
            t = (i + 0.7) / 19; bar(b, (0.65, 2.1 - 0.6 * t, -0.2 + (zt + 1.2) * t), (1.15, 2.1 - 0.6 * t, -0.2 + (zt + 1.2) * t), 0.025, 'bark', GREY)
    if b.hi():
        z = zt + 0.08
        for a in (90, 210, 330):
            bar(b, (0, -0.9, z + 1.1), (0.4 * math.cos(math.radians(a)), -0.9 + 0.4 * math.sin(math.radians(a)), z), 0.018, 'planks_fresh')
        b.tube([(0, -0.55, z + 1.12), (0, -1.0, z + 1.2), (0, -1.45, z + 1.28)], [0.03, 0.036, 0.05], 'metal_paint', n=8, tint='#a8803c', cap=(True, True))
        crate(b, (-1.0, 0.9, z), (0.55, 0.4, 0.38), battens=False); chart(b, -1.0, 0.9, z + 0.385, 0.42, 0.3)


@asset('wind_pump', 'sights', 'an old wind pump, 9 m: a lattice tower, a rusty wheel that still turns (the node wheel), a tank', ['meadow'], per100=0.0, lods=3, lod0_to=60, cull=2500,
       anim='the child node wheel turns about its origin on the model\'s front axis (glTF Z), 0.6 turns a second in a fresh wind')
def wind_pump(b):
    b.ao = (0.5, 0.65); zt, r0, r1 = 7.6, 1.1, 0.16
    for sx in (-1, 1):
        for sy in (-1, 1):
            bar(b, (sx * r0, sy * r0, -0.5), (sx * r1, sy * r1, zt), 0.05 if b.lod < 2 else 0.07, 'metal_rust', '#c8b4a4', n=b.n(4, 3)); solid(b, sx * r0 * 0.9 - 0.15, sy * r0 * 0.9 - 0.15, -0.3, sx * r0 * 0.9 + 0.15, sy * r0 * 0.9 + 0.15, 2.4)
    solid(b, -0.55, -0.55, 2.4, 0.55, 0.55, 5); solid(b, -0.3, -0.5, 5, 0.3, 1.0, 9)
    at = lambda z: r0 + (r1 - r0) * (z + 0.5) / (zt + 0.5)
    for i, z in enumerate((1.2, 2.8, 4.2, 5.4, 6.4) if b.lod == 0 else (2.8, 5.4) if b.lod == 1 else ()):
        a = at(z); c = [(-a, -a), (a, -a), (a, a), (-a, a)]
        for k in range(4):
            bar(b, (*c[k], z), (*c[(k + 1) % 4], z), 0.022, 'metal_rust', '#c8b4a4', n=3)
            if b.lod == 0 and i < 4:
                z2 = (2.8, 4.2, 5.4, 6.4)[i]; e = at(z2); g = [(-e, -e), (e, -e), (e, e), (-e, e)]
                bar(b, (*c[k], z), (*g[(k + 1) % 4], z2), 0.014, 'steel', n=3)
    b.cyl((0, -0.35, zt + 0.12), (0, 0.4, zt + 0.12), 0.11, 'metal_rust', n=b.n(8, 4))
    bar(b, (0, 0.3, zt + 0.12), (0, 1.6, zt + 0.2), 0.03, 'metal_rust', n=3)
    b.poly([(0, 1.3, zt - 0.15), (0, 2.4, zt - 0.35), (0, 2.4, zt + 0.85), (0, 1.3, zt + 0.55)], 'corrugated', tint='#d8a890', ds=True)
    n, gone = (14, (3, 4, 9)) if b.lod == 0 else (8, (3,)) if b.lod == 1 else (5, ())
    with b.node('wheel', (0, -0.42, zt + 0.12)):
        for i in range(n):
            if i in gone:
                continue
            with b.at((0, -0.42, zt + 0.12), (0, i * 360 / n, 0)):
                w = 0.36 * 14 / n * 0.5; b.poly([(-w * 0.45, -0.03, 0.35), (w * 0.45, 0.05, 0.35), (w, 0.08, 1.35), (-w, -0.06, 1.35)], 'metal_paint', tint='#b9a090', ds=True)
        for r in (0.7, 1.33) if b.lod < 2 else ():
            b.tube(arc((0, -0.42, zt + 0.12), r, 0, 360, k=b.n(16, 9), plane='xz'), 0.014, 'metal_rust', n=3)
        b.cyl((0, -0.5, zt + 0.12), (0, -0.3, zt + 0.12), 0.1, 'metal_rust', n=b.n(8, 4))
    # the tank, holed and mossy, and the pipe to it
    b.lathe([(1.0, -0.2), (1.0, 1.05)], 'corrugated', n=b.n(14, 7) if b.lod < 2 else 6, c=(2.3, 0.4, 0), vs=[0, 1], tint='#c9b8a4')
    b.lathe([(1.0, 1.05), (0.95, 1.05), (0.95, 0.55), (0, 0.55)], 'moss', n=b.n(14, 7) if b.lod < 2 else 6, c=(2.3, 0.4, 0), vs=[0, 0.1, 0.5, 1], tint='#9a9470')
    solid(b, 1.45, -0.45, -0.2, 3.15, 1.25, 1.05); bar(b, (0, 0, 0.0), (0, 0, zt), 0.02, 'steel', n=3) if b.lod < 2 else None
    bar(b, (0, 0, 0.95), (1.45, 0.25, 1.12), 0.03, 'metal_rust', n=b.n(5, 3)) if b.lod < 2 else None


@asset('survey_crawler', 'sights', 'the lost machine: a tracked survey crawler, rusted fast, its cab door open and a drill derrick folded on its back, 6 m', ['meadow', 'beach'], per100=0.0, lods=3,
       lod0_to=45, cull=1500)
def survey_crawler(b):
    b.ao = (0.7, 0.55); ochre = dirt(grad('#7d4f30', '#a8814e', 1.1, 2.6), 1.0, '#4e4630'); rust = dirt('#b98e74', 0.75, '#565036')
    # the tracks: a loop of shoes, wheels inside
    for s in (-1, 1):
        x = s * 1.05; prof = [(-2.5, 0.42), (-2.1, 0.02), (1.95, 0.0), (2.45, 0.42), (2.1, 0.88), (-2.15, 0.88)]
        with b.at((x, 0, -0.06)):
            b.extrude(prof, -0.24, 0.24, 'tyre_tread', end='plain_dark', S=1.2, tint='#9a8472') if b.lod < 2 else b.box((0, 0, 0.44), (0.48, 4.8, 0.88), 'tyre_tread', tint='#9a8472', S=2)
            if b.lod < 2:
                for y in ((-1.95, -1.0, 0.0, 1.0, 1.9) if b.hi() else (-1.9, 0, 1.9)):
                    b.cyl((s * 0.23, y, 0.42), (s * 0.29, y, 0.42), 0.36, 'metal_rust', n=b.n(10, 6), cap=(True, True))
        solid(b, x - 0.28, -2.5, -0.3, x + 0.28, 2.5, 0.9)
    b.box((0, 0.1, 0.95), (1.7, 5.0, 0.42), 'metal_rust', tint=rust, S=1.8); solid(b, -0.85, -2.6, 0.4, 0.85, 2.6, 1.2)
    # the cab: posts, a roof, windows without glass, the left door swung open; a seat and levers
    z = 1.16; y0, y1 = -2.2, -0.5
    if b.lod < 2:
        for sx in (-1, 1):
            for y in (y0, y1):
                b.box((sx * 0.8, y, z), (0.09, 0.09, 1.35), 'metal_paint', tint=ochre, bottom=True, S=1)
            b.box((sx * 0.8, (y0 + y1) / 2, z), (0.05, y1 - y0, 0.5), 'metal_rust', tint=rust, bottom=True, S=1.4) if sx > 0 else None
        b.box((0, y0, z), (1.6, 0.05, 0.55), 'metal_rust', tint=rust, bottom=True, S=1.4); b.box((0, y1, z), (1.6, 0.05, 1.3), 'metal_paint', tint=ochre, bottom=True, S=1.4)
        with b.at((-0.85, y0 + 0.03, z), (0, 0, -118)):
            b.box((0.42, 0, 0.0), (0.84, 0.04, 0.55), 'metal_rust', tint=rust, bottom=True, S=1.2); b.box((0.42, 0, 0.55), (0.84, 0.04, 0.7), 'metal_paint', tint=ochre, bottom=True, S=1.2)
    else:
        b.box((0, (y0 + y1) / 2, z), (1.6, y1 - y0, 1.35), 'metal_paint', tint=ochre, bottom=True, S=2)
    # rust eaten through the paint in runs from the roof and the seams, on both faces of the cab's back wall
    if b.hi():
        for x, w, h0, h in ((-0.55, 0.34, 0.62, 0.68), (-0.1, 0.2, 0.86, 0.44), (0.3, 0.42, 0.74, 0.56), (0.66, 0.16, 0.4, 0.9), (0.0, 1.56, 0.0, 0.36)):
            b.box((x, y1, z + h0), (w, 0.066, h), 'metal_rust', tint='#a87c62', bottom=True, S=0.9)
    b.box((0, (y0 + y1) / 2, z + 1.38), (1.85, y1 - y0 + 0.3, 0.07), 'metal_rust', S=1.6, tint='#c8a890'); solid(b, -0.85, y0 - 0.05, z, 0.85, y1 + 0.05, z + 1.4)
    if b.hi():
        b.box((0.2, -1.0, z), (0.5, 0.45, 0.35), 'canvas', tint='#6a4a34', bottom=True); b.box((0.2, -0.74, z + 0.35), (0.5, 0.1, 0.5), 'canvas', tint='#6a4a34', bottom=True)
        for x in (0.0, 0.14, 0.4):
            bar(b, (x, -1.65, z), (x + 0.02, -1.5, z + 0.6), 0.014, 'steel', n=4); b.blob((x + 0.02, -1.5, z + 0.62), 0.03, 'plain_dark', n=5, m=1, noise=0, tint='#7a2a20')
        chart(b, -0.35, -1.95, z + 0.56, 0.4, 0.28)
    # the engine behind the cab, the derrick laid along the back, a winch, moss and grass on it
    b.box((0, 0.35, z), (1.3, 1.4, 0.75), 'corrugated', tint='#c89a78', bottom=True, S=1.0); solid(b, -0.65, -0.4, z, 0.65, 1.05, z + 0.75)
    b.cyl((0.45, 0.2, z + 0.7), (0.45, 0.2, z + 1.35), 0.06, 'metal_rust', n=b.n(7, 4))
    if b.lod < 2:
        for sx in (-1, 1):
            bar(b, (sx * 0.28, -0.3, z + 0.95), (sx * 0.12, 3.3, z + 0.7), 0.04, 'metal_rust', n=b.n(4, 3))
        for i in range(8 if b.hi() else 3):
            t = (i + 0.5) / (8 if b.hi() else 3); y = -0.3 + 3.6 * t; w = 0.28 - 0.16 * t; zz = z + 0.95 - 0.25 * t; bar(b, (-w, y - 0.15, zz), (w, y + 0.15, zz), 0.02, 'steel', n=3)
        b.cyl((-0.5, 1.7, z + 0.25), (0.5, 1.7, z + 0.25), 0.22, 'rope', n=b.n(9, 5), tint='#8a7466')
        leaves(b, [(-0.6, 0.9, z + 0.75), (0.8, 2.0, z + 0.1), (-1.0, 2.3, 0.95), (1.3, -0.4, 0.92), (-1.35, -1.5, 0.12), (1.4, 1.4, 0.12)], 0.34)
        # what has grown over it since: creepers from the ground over the cab and the engine, moss on the roof and the deck
        vine(b, [(-1.2, -2.5, 0.05), (-0.86, -2.28, 0.9), (-0.84, -2.26, 1.8), (-0.8, -2.2, 2.6), (-0.3, -1.7, 2.63), (0.2, -1.2, 2.63)], 0.03, leaf=0.2)
        vine(b, [(1.35, -0.9, 0.9), (0.9, -0.75, 1.3), (0.88, -0.6, 2.1), (0.7, -0.6, 2.64), (0.1, -0.7, 2.63)], 0.026, leaf=0.17)
        vine(b, [(1.3, 0.9, 0.9), (0.72, 0.8, 1.3), (0.5, 0.6, 1.95), (-0.3, 0.4, 1.95), (-0.72, 0.5, 1.4)], 0.026, leaf=0.18)
        for p, w in (((-0.45, -1.0, 2.6), 0.42), ((0.5, -1.8, 2.6), 0.34), ((0.4, 2.2, 1.15), 0.4), ((-0.3, 2.45, 1.15), 0.3)):
            b.blob(p, (w, w * 0.8, 0.07), 'moss', n=b.n(8, 5), m=2, noise=0.2, tint='#7f8656')
        # leaf mould banked against the tracks, which have settled into the ground
        for sx in (-1, 1):
            drift(b, [(sx * 1.3, -2.6 * sx), (sx * 1.3, 2.6 * sx)], 0.42, 0.9, 1, '#6f6a48')
    if b.hi():
        for p in ((-1.5, 0.6, 0), (1.5, -1.6, 0), (0.6, 2.8, 0), (-0.7, -2.7, 0), (-1.75, -1.4, 0.05), (-1.7, 1.9, 0.05), (1.7, 0.5, 0.05), (1.75, 2.2, 0.05), (0.2, -2.75, 0), (0.0, 2.9, 0)):
            tuft(b, p, 0.7, 0.62)


# ---------------------------------------------------------------- the shore's small life and finds
# The small life has a model for near by (LOD0: on foot, in a headset, half a metre from the eye; to about 8 m, the nearest few
# only), rounded and with normals welded over its seams (b.weld, env_props_build.py), and the plain one beyond.
def egg(b, c, r, cell, n=20, m=11, noise=0.0, shape=None, tint=None, seed=3, **kw):
    """a closed, rounded body: rings from pole to pole along Z, `shape(t, a)` a factor on its radius (t 0 bottom .. 1 top)"""
    rg = np.random.default_rng(seed); wob = rg.uniform(-1, 1, (4, 3)); c = np.asarray(c, float); r = np.ones(3) * r; R = []
    for i in range(m + 1):
        t = i / m; th = math.pi * t; row = []
        for k in range(n):
            a = 2 * math.pi * k / n; d = np.array([math.sin(th) * math.cos(a), math.sin(th) * math.sin(a), -math.cos(th)])
            f = 1 + noise * sum(math.sin(3 * d @ w * (q + 1) + q) for q, w in enumerate(wob)) / 3
            row.append(c + d * r * f * (shape(t, a) if shape else 1))
        R.append(np.array(row) if 0 < i < m else np.array(row).mean(0))
    b.skin(R, cell, tint=tint, around='u', **kw)


def limb(b, pts, r, cell, n=8, sub=3, **kw):
    """a rounded limb through points, its thickness eased between them, closed at the end"""
    P = [np.asarray(p, float) for p in pts]; Q, T = [], []
    for i in range(len(P) - 1):
        a, d = P[max(i - 1, 0)], P[min(i + 2, len(P) - 1)]
        for k in range(sub):
            t = k / sub; m0, m1 = (P[i + 1] - a) * 0.35, (d - P[i]) * 0.35
            Q.append((2 * t**3 - 3 * t**2 + 1) * P[i] + (t**3 - 2 * t**2 + t) * m0 + (3 * t**2 - 2 * t**3) * P[i + 1] + (t**3 - t**2) * m1); T.append(r[i] * (1 - t) + r[i + 1] * t)
    Q.append(P[-1]); T.append(r[-1]); b.tube(Q, T, cell, n=n, cap=(True, True), **kw)


def near_crab(b, back, belly, claw, legs, cell='seal', shell=None, big=1.0):
    """a crab 12 cm across: a domed shell with a toothed rim, stalked eyes, four jointed legs a side, two claws of two fingers"""
    b.ao = (0.03, 0.55); b.weld = True; W, D = 0.05, 0.036; n = 17
    def ringat(k, z, y=0.0, teeth=0.0):
        return [(W * k * math.cos(a) * (1 + teeth * (0.5 + 0.5 * math.cos(9 * a)) * (math.sin(a) < 0.35)), D * k * math.sin(a) * (1 - 0.13 * math.cos(2 * a)) + y, z + 0.0018 * k * (1 - k) * 4 * math.cos(3 * a)) for a in np.linspace(0, 2 * math.pi, n, endpoint=False)]
    b.skin([(0, 0.002, 0.0165), ringat(0.55, 0.0175), ringat(0.86, 0.022), ringat(1.0, 0.0295, 0, 0.05), ringat(0.97, 0.034), ringat(0.82, 0.0415), ringat(0.55, 0.0475, 0.001), ringat(0.26, 0.0498, 0.002), (0, 0.003, 0.0503)], shell or cell, planar=(0, 1), tint=[belly, belly, belly, back, back, back, back, back, back])
    for s in (-1, 1):
        for i in range(4):
            a = math.radians(-24 + i * 27); d = np.array([s * math.cos(a), math.sin(a), 0]); p = np.array([s * 0.041, 0.004 + 0.02 * math.sin(a), 0.027]); L = (1.0, 1.12, 1.08, 0.86)[i]
            q1, q2, q3, q4 = p + d * 0.014, p + d * 0.040 * L + (0, 0, 0.022), p + d * 0.064 * L + (0, 0, 0.004), p + d * 0.079 * L - (0, 0, 0.0265)
            limb(b, [p, q1, q2], [0.0042, 0.0052, 0.0036], cell, n=6, sub=2, tint=legs, sw=1.0, ph=i / 8 + (0.5 if s > 0 else 0)); limb(b, [q2, q3, q4], [0.0036, 0.0031, 0.0008], cell, n=5, sub=1, tint=legs, sw=1.0, ph=i / 8 + (0.5 if s > 0 else 0))
        k = big if s > 0 else 0.8                            # one claw is the bigger
        limb(b, [(s * 0.036, -0.02, 0.027), (s * 0.06, -0.034, 0.03), (s * 0.066, -0.05, 0.028)], [0.0055, 0.007, 0.0055], cell, n=7, sub=2, tint=claw, sw=1.0, ph=0.9)
        with b.at((s * 0.064, -0.052, 0.027), (0, 0, s * -28), k):
            egg(b, (0, -0.012, 0), (0.0105, 0.017, 0.0088), cell, n=10, m=6, tint=claw, sw=1.0, ph=0.9)
            limb(b, [(s * 0.004, -0.022, 0.001), (s * 0.0085, -0.034, 0.002), (s * 0.002, -0.046, 0.0)], [0.0062, 0.0046, 0.0008], cell, n=6, sub=2, tint=grad('#e8cdb4', claw, -0.108, -0.092, axis=1), sw=1.0, ph=0.9)
            limb(b, [(-s * 0.005, -0.021, -0.001), (-s * 0.0065, -0.032, -0.001), (-s * 0.001, -0.042, 0.0)], [0.0045, 0.0034, 0.0007], cell, n=6, sub=1, tint=grad('#e8cdb4', claw, -0.104, -0.09, axis=1), sw=1.0, ph=0.9)
        limb(b, [(s * 0.014, -0.028, 0.04), (s * 0.0155, -0.032, 0.05), (s * 0.016, -0.0335, 0.0545)], [0.0022, 0.0018, 0.002], cell, n=6, sub=1, tint=back)
        egg(b, (s * 0.0163, -0.034, 0.0575), (0.0034, 0.0034, 0.0042), 'plain_dark', n=7, m=4, tint='#2a2622')


def far_crab(b, cell, skin, claw):
    """the same crab from some way off"""
    from env_props_models import crab
    put, kinds = b._add, []
    def add(P, faces, c, tint=None, *a, **kw):
        put(P, faces, cell if c == 'crab' else c, (claw if tint == '#d9703a' else skin) if c == 'crab' else tint, *a, **kw)
    b._add = add; crab(b)


CRAB = dict(places=['beach'], per100=0.0, lods=2, lod0_to=8, cull=60, align='slope', anim='legs and claws carry UV2 x = 1 with a phase per leg: they step as it runs sideways')


@asset('crab_sand', 'sights', 'a ghost crab, sand-coloured, 12 cm across', **CRAB)
def crab_sand(b):
    near_crab(b, '#dcc698', '#f3ead4', '#eadcb8', '#e2cfa2') if b.lod == 0 else far_crab(b, 'seal', '#e6d2a4', '#efe2c0')


@asset('crab_red', 'sights', 'a dark crab with bright red claws, one of them big: seen from a way off, 12 cm across', **CRAB)
def crab_red(b):
    near_crab(b, '#54424a', '#b87a50', '#cf2a10', '#8e3420', cell='plain_white', shell='crab', big=1.45) if b.lod == 0 else far_crab(b, 'plain_white', '#6a3230', '#d8300f')


@asset('coconuts', 'sights', 'three coconuts and a split one under the palms', ['beach'], per100=0.0, lods=2, lod0_to=8, cull=45)
def coconuts(b):
    near = b.lod == 0; b.ao = (0.06, 0.7); b.weld = near; n, m = (14, 9) if near else (7, 4)
    three = lambda t, a: 1 + 0.045 * math.cos(3 * a) * math.sin(math.pi * t) + 0.10 * max(0.0, t - 0.75) * 2
    for q, (x, y, r, t, ti) in enumerate(((0, 0, 0.12, '#7d6242', 64), (0.32, 0.1, 0.115, '#6d7440', -50), (0.14, 0.42, 0.11, '#74583a', 80))):
        with b.at((x, y, r * 0.86), (ti, 0, q * 77)):
            egg(b, (0, 0, 0), (r * 0.93, r * 0.93, r * 1.14), 'fur', n=n, m=m, shape=three, tint=grad('#4e3c28', t, 0.0, 0.1), seed=q)
            if near:
                b.lathe([(0.032, r * 1.07), (0.026, r * 1.16), (0.0, r * 1.18)], 'plain_dark', n=8, tint='#5a4630')
    with b.at((-0.3, 0.2, 0.012), (0, 20, 30)):
        k = 14 if near else 8
        b.lathe([(0, 0.0), (0.05, 0.008), (0.086, 0.034), (0.106, 0.075), (0.11, 0.1)] if near else [(0, 0), (0.08, 0.03), (0.11, 0.1)], 'fur', n=k, tint='#8a6a42')
        b.lathe([(0.11, 0.1), (0.097, 0.102)], 'bark', n=k, tint='#5a4028'); b.lathe([(0.097, 0.102), (0.086, 0.099), (0.07, 0.06), (0.036, 0.036), (0, 0.03)] if near else [(0.097, 0.102), (0.06, 0.045), (0, 0.03)], 'plain_white', n=k, tint='#f6f1e4')


@asset('crab_hole', 'sights', 'a crab\'s hole in the sand with the sand it has thrown out, 0.5 m', ['beach'], per100=0.0, lods=2, lod0_to=8, cull=25, align='slope')
def crab_hole(b):
    b.ao = None; near = b.lod == 0; b.weld = near; n = 26 if near else 10
    def ringat(r, z, k=1.0):                                 # an uneven heap, longer to one side, running out to nothing
        return [(r * (1 + 0.16 * k * math.sin(a * 2 + 0.6) + 0.06 * k * math.sin(a * 3 + 1.1) + 0.3 * k * max(0, math.cos(a - 0.9))) * math.cos(a), r * (1 + 0.16 * k * math.sin(a * 2 + 0.6) + 0.06 * k * math.sin(a * 3 + 1.1) + 0.3 * k * max(0, math.cos(a - 0.9))) * math.sin(a), z * (1 + 0.55 * k * math.cos(a - 0.9))) for a in np.linspace(0, 2 * math.pi, n, endpoint=False)]
    sand = '#e2d2ae'; wet = '#a8946c'
    prof = [(0.23, -0.008, 1), (0.18, 0.004, 1), (0.14, 0.019, 1), (0.105, 0.033, 0.8), (0.08, 0.038, 0.5), (0.06, 0.034, 0.25), (0.048, 0.022, 0.1), (0.042, 0.009, 0)] if near else [(0.21, -0.006, 1), (0.11, 0.032, 0.8), (0.058, 0.032, 0.25), (0.042, 0.009, 0)]
    b.skin([ringat(*p) for p in prof], 'sand', planar=(0, 1), tint=[sand] * (len(prof) - 3) + [sand, wet, '#4a3c28'])
    b.poly(ringat(0.0435, 0.0105, 0), 'plain_dark', tint='#1c1712')
    if near:
        for i in range(10):                                  # the pellets it has rolled, in loose rays from the mouth
            a = -1.9 + (i % 5) * 0.33 + 0.1 * math.sin(i * 7); r = 0.2 + 0.034 * (i // 5) + 0.012 * math.sin(i * 3); egg(b, (r * math.cos(a), r * math.sin(a), 0.006), 0.0075 + 0.002 * math.sin(i * 5), 'sand', n=5, m=3, noise=0.15, tint='#cdb98f', seed=i)


@asset('turtle_beach', 'sights', 'a sea turtle on the sand, 1 m (nodes flipper_L, flipper_R, head)', ['beach'], per100=0.0, lods=2, lod0_to=10, cull=140, align='slope',
       anim='flipper_L and flipper_R row together (about glTF Y, 25 degrees) as it hauls itself on; head nods')
def turtle_beach(b):
    near = b.lod == 0; b.weld = near; b.ao = (0.08, 0.6); shell, skin_ = '#7a6a44', '#b9bd94'; n = 32 if near else 10
    def R(k, z, dy=0.0, edge=0.0):                           # a heart-shaped shell, its rim notched towards the tail
        return [(0.36 * k * math.cos(a) * (1 - 0.1 * max(0, math.sin(a)) ** 2) * (1 + edge * abs(math.sin(a * 8))), 0.46 * k * math.sin(a) * (1 + 0.07 * max(0, math.sin(a)) ** 6) * (1 + edge * abs(math.sin(a * 8))) + dy, z + 0.018 * (1 - k) * math.cos(2 * a)) for a in np.linspace(0, 2 * math.pi, n, endpoint=False)]
    if near:
        b.skin([(0, 0, 0.035), R(0.6, 0.038), R(0.86, 0.06), R(0.99, 0.095, 0, 0.012), R(1.0, 0.115, 0, 0.02), R(0.95, 0.15), R(0.87, 0.2, 0.005), R(0.74, 0.25, 0.01), R(0.56, 0.293, 0.015), R(0.35, 0.325, 0.02), R(0.16, 0.342, 0.02), (0, 0.02, 0.347)], 'leaf_litter', planar=(0, 1), tint=['#d8cc9a', '#d8cc9a', '#c4b27a', '#b09a62', shell, shell, shell, '#86744a', '#8f7c4e', '#97804e', '#9c8653', '#a48c58'])
    else:
        b.skin([R(0.8, 0.05), R(1.0, 0.12), R(0.86, 0.24, 0.01), R(0.5, 0.33, 0.02), (0, 0.02, 0.36)], 'leaf_litter', planar=(0, 1), tint=['#c4b27a', shell, shell, '#97804e', '#a48c58'])
    def blade(s, rows, k, sw):
        """a flipper: flat rounded sections (x, y middle, half length, half thickness, z)"""
        R_ = []
        for x, y, l, t, z in rows:
            R_.append([(s * x, y - l * math.cos(a), z + t * math.sin(a)) for a in np.linspace(0, 2 * math.pi, k, endpoint=False)][::(1 if s > 0 else -1)])
        x, y, l, t, z = rows[-1]; b.skin(R_ + [(s * (x + 0.02), y, z)], 'seal', tint=skin_, sw=sw)
    fl = [(0.2, -0.27, 0.07, 0.03, 0.1), (0.29, -0.295, 0.085, 0.028, 0.095), (0.38, -0.3, 0.09, 0.024, 0.08), (0.47, -0.275, 0.085, 0.019, 0.06), (0.56, -0.22, 0.07, 0.014, 0.04), (0.63, -0.15, 0.045, 0.01, 0.025), (0.67, -0.1, 0.018, 0.006, 0.018)]
    bk = [(0.16, 0.36, 0.055, 0.026, 0.085), (0.23, 0.4, 0.06, 0.022, 0.065), (0.3, 0.45, 0.06, 0.016, 0.04), (0.36, 0.51, 0.04, 0.01, 0.022)]
    for s, name in ((1, 'flipper_L'), (-1, 'flipper_R')):
        with b.node(name, (s * 0.26, -0.28, 0.1)):
            blade(s, fl if near else fl[::2], 12 if near else 5, lambda P: np.clip((np.abs(P[:, 0]) - 0.24) / 0.44, 0, 1))
        blade(s, bk if near else bk[::3], 10 if near else 4, None)
    if near:
        limb(b, [(0, 0.44, 0.07), (0, 0.5, 0.055), (0, 0.55, 0.04)], [0.035, 0.022, 0.004], 'seal', n=8, sub=2, tint=skin_)
    with b.node('head', (0, -0.42, 0.14)):
        if near:
            b.loft([(0, -0.36, 0.115), (0, -0.44, 0.135), (0, -0.5, 0.155), (0, -0.56, 0.168), (0, -0.62, 0.168), (0, -0.665, 0.158), (0, -0.695, 0.146)], [0.085, 0.075, 0.068, 0.076, 0.07, 0.048, 0.022], [0.06, 0.055, 0.054, 0.062, 0.058, 0.042, 0.02], 'seal', n=18, tint=skin_, tip1=0.012)
            for s in (-1, 1):
                egg(b, (s * 0.062, -0.632, 0.18), (0.012, 0.018, 0.015), 'plain_dark', n=10, m=6, tint='#1e1a16'); b.tube(arc((s * 0.064, -0.632, 0.181), 0.02, -10, 190, k=7, plane='yz'), 0.006, 'seal', n=5, tint='#9da27a')
            b.tube([(-0.034, -0.672, 0.14), (0, -0.703, 0.137), (0.034, -0.672, 0.14)], 0.004, 'plain_dark', n=4, tint='#6a6448')
        else:
            b.loft([(0, -0.38, 0.13), (0, -0.52, 0.16), (0, -0.62, 0.165), (0, -0.68, 0.155)], [0.07, 0.07, 0.075, 0.045], [0.055, 0.055, 0.06, 0.04], 'seal', n=5, tint=skin_, tip1=0.03)


SAND_BIRD = ('#a08c70', '#efe9dc')


def wader_body(b, legs):
    z0 = 0.105 if legs else 0.0; near = b.lod == 0; b.weld = near
    lay = lambda lo=-0.012, hi=0.012: grad(SAND_BIRD[1], SAND_BIRD[0], z0 + lo, z0 + hi)
    if near:
        # body, neck and head in one skin: a plump breast, a short neck, a round head
        sp = [(0.098, 0.006, 0.004, 0.0025), (0.082, 0.004, 0.011, 0.006), (0.062, 0.001, 0.02, 0.016), (0.036, -0.001, 0.029, 0.0265), (0.008, -0.001, 0.034, 0.033), (-0.02, 0.001, 0.0335, 0.0335), (-0.044, 0.008, 0.028, 0.029),
              (-0.06, 0.019, 0.0205, 0.0215), (-0.071, 0.031, 0.016, 0.0165), (-0.082, 0.0405, 0.0163, 0.0165), (-0.094, 0.0435, 0.0162, 0.0158), (-0.105, 0.0415, 0.0125, 0.0118), (-0.113, 0.038, 0.006, 0.0055)]
        def coat(P):
            c = lay(-0.008, 0.02)(P); m = np.clip((P[:, 2] - z0 - 0.049) / 0.006, 0, 1) * (P[:, 1] < -0.075); br = np.exp(-((P[:, 1] + 0.058) / 0.009) ** 2) * (P[:, 2] > z0 + 0.002)
            return c * (1 - 0.35 * m - 0.45 * br)[:, None]
        b.loft([(0, y, z + z0) for y, z, _, _ in sp], [w for _, _, w, _ in sp], [h for _, _, _, h in sp], 'fur', n=14, tint=coat, tip0=0.004, tip1=0.002)
        b.tube([(0, -0.111, z0 + 0.038), (0, -0.126, z0 + 0.036), (0, -0.145, z0 + 0.031)], [0.0042, 0.0028, 0.0011], 'plain_dark', n=7, tint='#332c28', cap=(False, True))
        for s in (-1, 1):
            egg(b, (s * 0.0143, -0.0975, z0 + 0.0465), (0.0022, 0.0034, 0.0034), 'plain_dark', n=8, m=5, tint='#14110f')
        for i, x in enumerate((-0.008, 0.0, 0.008)):          # tail feathers, a fan
            b.poly([(x - 0.004, 0.07, z0 + 0.007), (x + 0.004, 0.07, z0 + 0.007), (x * 1.9 + 0.005, 0.118, z0 + 0.0065 - abs(x) * 0.2), (x * 1.9, 0.123, z0 + 0.0065), (x * 1.9 - 0.005, 0.118, z0 + 0.0065 - abs(x) * 0.2)], 'wing', tint='#6a5a48', ds=True)
        return
    sp = [(0.075, 0.0, 0.013, 0.012), (0.045, 0.0, 0.024, 0.022), (0.0, 0.0, 0.032, 0.03), (-0.045, 0.004, 0.028, 0.027), (-0.072, 0.03, 0.016, 0.017), (-0.095, 0.042, 0.0155, 0.0155)]
    b.loft([(0, y, z + z0) for y, z, _, _ in sp], [w for _, _, w, _ in sp], [h for _, _, _, h in sp], 'fur', n=6, tint=lay(), tip0=0.03, tip1=0.014)
    b.tube([(0, -0.106, z0 + 0.04), (0, -0.142, z0 + 0.032)], [0.0045, 0.002], 'plain_dark', n=3, tint='#5a5048', tip=True)


def folded_wing(b, s, z0):
    """the closed wing: a flat, rounded shell lying on the flank, narrowing to the long flight feathers that cross over the tail"""
    P = lambda t: (0.0215 - 0.013 * t ** 1.6, -0.043 + 0.105 * t, 0.0085 + 0.004 * t)        # x, y, z of its middle from shoulder to tip
    R = []
    for t, h, w in ((0.05, 0.010, 0.0085), (0.18, 0.018, 0.0125), (0.36, 0.0215, 0.0135), (0.55, 0.019, 0.0125), (0.74, 0.0135, 0.010), (0.9, 0.008, 0.006)):
        x, y, z = P(t); R.append([(s * (x + w * math.cos(a)), y, z0 + z + h * math.sin(a)) for a in np.linspace(0, 2 * math.pi, 14, endpoint=False)][::(-1 if s > 0 else 1)])
    a, c = P(0.0), P(1.0); b.skin([(s * a[0], a[1], z0 + a[2]), *R, (s * c[0], c[1], z0 + c[2])], 'wing', tint=lambda Q: grad('#5e4d3b', '#8f7859', z0 - 0.008, z0 + 0.026)(Q), S=0.09, uvr=(0.08, 0.3, 0.6, 0.75))
    for i in range(5):                                        # the flight feathers, one over the other
        y0, L, z = 0.022 + i * 0.006, 0.046 + i * 0.007, 0.004 + i * 0.0026; x0, x1 = 0.031 - i * 0.0018, 0.0115 - i * 0.0015; w = 0.0046; o = 0.0006 * i
        q = [(s * (x0 + o), y0, z0 + z - w), (s * (x0 + o), y0, z0 + z + w), (s * ((x0 + x1) / 2 + 0.003 + o), y0 + L * 0.6, z0 + z + w + 0.001), (s * (x1 + o), y0 + L, z0 + z + 0.003), (s * ((x0 + x1) / 2 + 0.003 + o), y0 + L * 0.6, z0 + z - w + 0.002)]
        cs = np.array([lin(k) for k in ('#6e5c48', '#8c765a', '#5a4a3a', '#d8c8ac', '#4e4032')]); b.poly(q, 'wing', tint=cs, uv=[(0.1, 0.4), (0.1, 0.6), (0.45, 0.6), (0.65, 0.5), (0.45, 0.4)], ds=True)


@asset('wader_standing', 'sights', 'a small shore bird on quick legs, 16 cm (nodes leg_L, leg_R)', ['beach'], per100=0.0, lods=2, lod0_to=8, cull=80, align='yaw',
       anim='leg_L and leg_R swing about glTF X, 35 degrees, opposite each other, six steps a second as it runs')
def wader_standing(b):
    b.ao = None; wader_body(b, True); near = b.lod == 0
    for s, name in ((1, 'leg_L'), (-1, 'leg_R')):
        if near:
            folded_wing(b, s, 0.105)
        else:
            b.blob((s * 0.024, 0.012, 0.112), (0.011, 0.055, 0.02), 'fur', n=4, m=1, noise=0, tint='#7c6a50')
        with b.node(name, (s * 0.012, 0.0, 0.085)):
            leg = '#5c4a28'
            if near:                                          # a feathered thigh, the shank, the knee that bends back, three toes
                limb(b, [(s * 0.012, 0.0, 0.09), (s * 0.012, 0.003, 0.078), (s * 0.012, 0.006, 0.066)], [0.0085, 0.006, 0.0021], 'fur', n=9, sub=2, tint='#d8ccb4')
                limb(b, [(s * 0.012, 0.006, 0.068), (s * 0.012, 0.0095, 0.05), (s * 0.012, 0.0105, 0.045), (s * 0.012, 0.008, 0.039), (s * 0.012, 0.001, 0.004)], [0.0016, 0.0015, 0.0026, 0.0015, 0.0015], 'plain_dark', n=7, sub=2, tint=leg)
                for a in (-32, 0, 32):
                    limb(b, [(s * 0.012, 0.001, 0.0035), (s * 0.012 + 0.012 * math.sin(math.radians(a)), 0.001 - 0.012 * math.cos(math.radians(a)), 0.0024), (s * 0.012 + 0.023 * math.sin(math.radians(a)), 0.001 - 0.023 * math.cos(math.radians(a)), 0.0008)], [0.0015, 0.0013, 0.0004], 'plain_dark', n=5, sub=1, tint=leg)
            else:
                b.tube([(s * 0.012, 0.0, 0.085), (s * 0.012, 0.008, 0.045), (s * 0.012, 0.0, 0.0), (s * 0.012, -0.018, 0.001)], 0.0024, 'plain_dark', n=3, tint=leg)


@asset('wader_flying', 'sights', 'the same bird in the air, wings spread 0.34 m (nodes wing_L, wing_R)', ['air'], per100=0.0, lods=2, lod0_to=8, cull=220, align='upright', anim='wing_L and wing_R beat about glTF Z, 40 degrees, nine beats a second')
def wader_flying(b):
    b.ao = None; wader_body(b, False)
    for s, name in ((1, 'wing_L'), (-1, 'wing_R')):
        pv = (s * 0.02, -0.02, 0.016)
        with b.node(name, pv):
            wing(b, s, pv, 0.15, [-0.01, -0.03, -0.035, -0.01, 0.03], [0.055, 0.058, 0.05, 0.036, 0.008], [0.0, 0.008, 0.014, 0.012, 0.004], tint='#a8967c', ph=0.0)
            if b.lod == 0:                                    # the flight feathers' tips, a ragged edge behind the wing
                for i in range(9):
                    t = (i + 0.5) / 9; x = 0.03 + 0.125 * t; at = [0.02, 0.0575, 0.095, 0.1325, 0.17]; y = float(np.interp(x, at, [0.025, 0.008, -0.005, 0.006, 0.018])) - 0.012; z = float(np.interp(x, at, [0.008, 0.0175, 0.026, 0.0267, 0.02])) - 0.0008; L = 0.024 + 0.012 * t; a = 0.15 + 0.8 * t ** 2
                    d = np.array([s * math.sin(a), math.cos(a), 0]); q = np.array([s * math.cos(a), -math.sin(a), 0]) * 0.0062; p = np.array([s * x, y, z])
                    b.poly([p - q, p + q, p + d * L * 0.8 + q * 0.8, p + d * L, p + d * L * 0.8 - q * 0.8], 'wing', tint='#7a6750', uv=[(0.1, 0.4), (0.1, 0.6), (0.45, 0.6), (0.65, 0.5), (0.45, 0.4)], ds=True, sw=lambda Q: np.clip((np.abs(Q[:, 0]) - 0.02) / 0.15, 0, 1))


@asset('fish_reef', 'sights', 'a small reef fish, 22 cm (node tail)', ['water'], per100=0.0, lods=1, lod0_to=20, cull=90, align='upright', anim='tail wags about glTF Y, 25 degrees; the origin is the fish\'s middle')
def fish_reef(b):
    b.ao = None; col = grad('#e8c43a', '#3f7fc0', -0.02, 0.05)
    b.loft([(0, -0.09, 0), (0, -0.05, 0.002), (0, 0.0, 0.004), (0, 0.05, 0.002)], [0.012, 0.02, 0.022, 0.01], [0.022, 0.048, 0.055, 0.022], 'plain_white', n=6, tint=col, tip0=0.025)
    b.poly([(0, -0.04, 0.048), (0, 0.05, 0.022), (0, 0.055, 0.06), (0, 0.0, 0.082)], 'plain_white', tint='#2f5fa0', ds=True)
    with b.node('tail', (0, 0.05, 0)):
        b.poly([(0, 0.048, 0.016), (0, 0.048, -0.012), (0, 0.115, -0.05), (0, 0.095, 0.002), (0, 0.115, 0.054)], 'plain_white', tint='#e8c43a', ds=True)


@asset('ray_spotted', 'sights', 'a spotted ray, 1.3 m across (nodes wing_L, wing_R)', ['water'], per100=0.0, lods=2, lod0_to=10, cull=160, align='upright', anim='wing_L and wing_R beat slowly about glTF Z, 18 degrees; the origin is its middle')
def ray_spotted(b):
    near = b.lod == 0; b.ao = None; b.weld = near; top = '#5b6a74'
    if near:
        b.loft([(0, -0.47, -0.004), (0, -0.42, 0.0), (0, -0.33, 0.012), (0, -0.2, 0.018), (0, -0.04, 0.02), (0, 0.12, 0.016), (0, 0.27, 0.008), (0, 0.37, 0.0)], [0.045, 0.082, 0.125, 0.155, 0.16, 0.13, 0.075, 0.032], [0.02, 0.036, 0.054, 0.064, 0.062, 0.05, 0.03, 0.018], 'seal', n=14, tint=grad('#e8e8e0', top, -0.03, 0.02), tip0=0.025, tip1=0.02)
        for s in (-1, 1):
            egg(b, (s * 0.1, -0.33, 0.045), (0.016, 0.024, 0.017), 'plain_dark', n=7, m=4, tint='#1d2024')
            limb(b, [(s * 0.03, 0.33, 0.0), (s * 0.07, 0.39, -0.002), (s * 0.075, 0.44, -0.004)], [0.03, 0.022, 0.006], 'seal', n=8, sub=2, tint=top)
    else:
        b.loft([(0, -0.42, 0.0), (0, -0.25, 0.015), (0, 0.05, 0.02), (0, 0.36, 0.0)], [0.07, 0.15, 0.16, 0.05], [0.035, 0.06, 0.06, 0.02], 'seal', n=6, tint=grad('#e8e8e0', top, -0.03, 0.02), tip0=0.06, tip1=0.05)
    rows = [(0.08, -0.29, 0.3, 0.02, 0.04), (0.18, -0.265, 0.255, 0.024, 0.034), (0.28, -0.215, 0.2, 0.027, 0.026), (0.38, -0.15, 0.155, 0.027, 0.018), (0.48, -0.07, 0.125, 0.023, 0.012), (0.57, 0.02, 0.112, 0.014, 0.007), (0.645, 0.095, 0.113, 0.002, 0.003)]
    rows = rows if near else [rows[0], rows[3], rows[6]]; k = 12 if near else 6
    for s, name in ((1, 'wing_L'), (-1, 'wing_R')):
        with b.node(name, (s * 0.12, 0, 0.01)):
            R = []
            for x, y0, y1, z, t in rows:                      # a rounded leading edge, a thin trailing one
                m, l = (y0 + y1) / 2, (y1 - y0) / 2; R.append([(s * x, m - l * math.cos(a), z + t * math.sin(a) * (0.62 + 0.38 * math.cos(a))) for a in np.linspace(0, 2 * math.pi, k, endpoint=False)][::(1 if s > 0 else -1)])
            b.skin(R, 'seal', planar=(0, 1), tint=grad('#e4e6e0', top, 0.004, 0.028), sw=lambda P: np.clip((np.abs(P[:, 0]) - 0.1) / 0.54, 0, 1))
    b.tube([(0, 0.35, 0), (0, 0.55, 0.006), (0, 0.8, 0.01), (0, 1.05, 0.006), (0, 1.25, 0.0)] if near else [(0, 0.36, 0), (0, 0.8, 0.01), (0, 1.25, 0.0)], [0.02, 0.013, 0.009, 0.006, 0.003] if near else [0.02, 0.01, 0.004], 'plain_dark', n=8 if near else 3, tint='#8a949c', tip=True)
