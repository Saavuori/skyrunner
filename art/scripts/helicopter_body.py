# Sky Runner utility helicopter: the airframe (pod, doors, tail, rotors, skids, the cargo basket). An original design.
# build(q) returns the parts of one LOD: [{name, mb, origin, parent, mat}], origins and points in Blender space.
import math
from mathutils import Vector, Matrix
import helicopter_common as C

V = C.V
R_MAIN = 4.0                    # main rotor radius
CHORD = 0.20
HUB = (0.0, 0.0, 2.80)          # the teeter bolt: the main rotor's pivot
BLADE_ROOT = 0.30               # the blade grips' bolts: each blade's pivot, out from the hub
TR_HUB = (-5.52, -0.25, 1.66)   # the tail rotor's hub (on the left of the boom)
TR_R = 0.55
TR_CHORD = 0.105
SKID_HALF = 0.98                # skid tubes at r = +-0.98
DOOR_F = (0.12, 1.30)           # the doors: rear edge, front (hinge) edge
DOOR_T = (34.0, 128.0)          # and their top and bottom edges, as section angles
CONING = math.radians(2.0)      # the blur disc's cone
TIP = 2.25                      # the nose's tip
INSET = 0.022                   # skin to lining
UP = Vector((0, 0, 1))
LEFT = V(0, -1, 0)              # direction vectors (V is linear)
FWD = V(1, 0, 0)

F_LOD = {
    0: [TIP, 2.235, 2.20, 2.12, 2.02, 1.90, 1.76, 1.62, 1.50, 1.38, 1.30, 1.22, 1.05, 0.88, 0.71, 0.54, 0.37, 0.20, 0.12,
        0.05, -0.12, -0.35, -0.60, -0.80, -1.00, -1.25, -1.50, -1.70, -1.85],
    1: [TIP, 2.20, 2.12, 1.94, 1.70, 1.50, 1.38, 1.30, 1.22, 0.88, 0.54, 0.20, 0.12, 0.05, -0.35, -0.80, -1.00, -1.40, -1.85],
    2: [TIP, 2.12, 1.80, 1.38, 1.30, 0.70, 0.12, 0.05, -0.80, -1.85],
}
def _refine(xs, step):
    """the list with a midpoint in every gap wider than step: LOD0's skin is the coarse grid, halved where it curves"""
    out = [xs[0]]
    for x in xs[1:]:
        if abs(x - out[-1]) > step:
            out.append((x + out[-1]) / 2)
        out.append(x)
    return out


TH_LOD = {
    0: [0, 6, 12, 23, 34, 42, 54, 66, 78, 90, 100, 104, 112, 116, 128, 141, 154, 166, 173, 180],
    1: [0, 12, 34, 42, 60, 80, 100, 104, 112, 116, 128, 147, 166, 180],
    2: [0, 34, 42, 72, 100, 116, 128, 166, 180],
}
F_LOD[0] = _refine(sorted(set(F_LOD[0] + [1.34, 1.26]), reverse=True), 0.10)
TH_LOD[0] = _refine(TH_LOD[0], 7.0)


def sec(f):
    """the pod's section at f: half width, top, bottom, the superellipse's exponent"""
    if f >= 1.15:
        t = min(1.0, (f - 1.15) / 1.10)
        return (0.76 * (1 - t ** 2.4) ** 0.5, 1.02 + 0.94 * (1 - t ** 2.2) ** 0.5, 1.02 - 0.52 * (1 - t ** 2.6) ** 0.5, 2.6 - 0.6 * t * t)
    if f >= 0.05:
        s = (1.15 - f) / 1.10
        return (0.76 - 0.04 * s * s, 1.96 - 0.02 * s * s, 0.50 + 0.03 * s * s, 2.6)
    s = min(1.0, (0.05 - f) / 1.90); e = s * s * (3 - 2 * s)
    return (0.72 + (0.15 - 0.72) * e, 1.94 + (1.68 - 1.94) * s ** 1.3, 0.53 + (1.38 - 0.53) * e, 2.6 - 0.6 * s)


def pt(f, th, inset=0.0):
    """a point of the pod's skin: section angle th in degrees (0 top, 90 right, 180 keel, 270 left)"""
    w, top, bot, p = sec(f)
    w = max(0.0, w - inset); top -= inset; bot += inset
    if top < bot:
        top = bot = (top + bot) / 2
    a = math.radians(th); s = math.sin(a); c = math.cos(a); e = 2.0 / p
    return V(f, w * math.copysign(abs(s) ** e, s), (top + bot) / 2 + (top - bot) / 2 * math.copysign(abs(c) ** e, c))


def outward(f, th):
    """the skin's outward normal at (f, th), near enough"""
    a = pt(f, th - 2); b = pt(f, th + 2); c = pt(f - 0.02, th); d = pt(f + 0.02, th)
    n = (b - a).cross(d - c)
    p = pt(f, th)
    w, top, bot, _ = sec(f)
    if n.dot(p - V(f, 0, (top + bot) / 2)) < 0:
        n = -n
    return n.normalized()


def inner_half_width(f, u, inset=INSET):
    """the cabin's half width at height u (inside the lining)"""
    w, top, bot, p = sec(f)
    w -= inset; top -= inset; bot += inset
    uc = (top + bot) / 2; h = (top - bot) / 2
    c = min(1.0, abs(u - uc) / h)
    return w * (1 - c ** p) ** (1 / p)


def in_roof(a, b):
    """where the line from a (under the roof) up to b (over it) is halfway between the roof's skin and its lining"""
    o = V(0, 0, 0); f1 = FWD.normalized()
    lo, hi = 0.0, 1.0
    for _ in range(40):
        t = (lo + hi) / 2
        q = a.lerp(b, t)
        w, top, bot, p = sec((q - o).dot(f1))
        r = min(1.0, abs((q - o).dot(LEFT)) / w)
        roof = (top + bot) / 2 + (top - bot) / 2 * (1 - r ** p) ** (1 / p)
        lo, hi = (t, hi) if q.z < roof - INSET / 2 else (lo, t)
    return a.lerp(b, lo)


def cls(fm, tm, side):
    """which part and which source material a skin quad at (f, section angle 0..180, side) belongs to"""
    paint = 'trim' if tm > 112 else ('stripe' if tm > 104 else 'paint')
    if fm > DOOR_F[1]:
        if fm < 1.345:
            return 'Fuselage', paint                      # the A pillar
        if tm < 100:
            return 'Glass', 'glass'                       # the bubble
        if 116 < tm < 166 and fm < 2.12:
            return 'Glass', 'glass'                       # the chin windows
        return 'Fuselage', paint
    if fm > DOOR_F[0]:
        if DOOR_T[0] < tm < DOOR_T[1]:
            if 42 < tm < 100 and 0.20 < fm < 1.255:
                return 'DoorGlass' + side, 'glass'
            return 'Door' + side, paint
        if 12 < tm < 34 and 0.37 < fm < 1.22:
            return 'Glass', 'glass'                       # the skylights
        return 'Fuselage', paint
    if -1.0 < fm < -0.35 and 60 < tm < 100:
        return 'Fuselage', 'grille'
    if fm < -1.5:
        return 'Fuselage', 'paint' if tm < 104 else paint
    return 'Fuselage', paint


def _orient(pts, away_from):
    """the points ordered so the face's normal points away from a point"""
    n = (pts[1] - pts[0]).cross(pts[2] - pts[0])
    cen = sum(pts, Vector()) / len(pts)
    return pts if n.dot(cen - away_from) >= 0 else pts[::-1]


def pod(q, P):
    F = F_LOD[q]; TH = TH_LOD[q]
    ring = TH + [360 - t for t in reversed(TH[1:-1])]
    n = len(ring)
    info = {}
    for i in range(len(F) - 1):
        fm = (F[i] + F[i + 1]) / 2
        for j in range(n):
            a = (ring[j] + (ring[j + 1] if j + 1 < n else 360)) / 2
            tm, side = (a, 'R') if a < 180 else (360 - a, 'L')
            info[(i, j)] = cls(fm, tm, side) + (fm,)

    def grid(mb, quads, inset, flip):
        idx = {}; verts = []; faces = []; srcs = []

        def vid(i, j):
            j %= n
            k = (i, 0 if F[i] >= TIP else j)
            if k not in idx:
                idx[k] = len(verts); verts.append(pt(F[i], ring[j], inset))
            return idx[k]
        for (i, j, src) in quads:
            f = [vid(i, j), vid(i + 1, j), vid(i + 1, j + 1), vid(i, j + 1)]
            f = [x for k, x in enumerate(f) if x not in f[:k]]
            if len(f) < 3:
                continue
            faces.append(f[::-1] if flip else f); srcs.append(src)
        base = len(mb.f)
        mb.add(verts, faces, 'paint')
        for k, s in enumerate(srcs):
            mb.src[base + k] = C.SRC_NAMES.index(s)
    groups = {}
    for (i, j), (tgt, src, fm) in info.items():
        groups.setdefault((tgt, 0), []).append((i, j, src))
        if q <= 1 and src != 'glass' and fm > 0.05:
            groups.setdefault((tgt, 1), []).append((i, j, 'liner'))
    for (tgt, shell), quads in groups.items():
        grid(P[tgt], quads, INSET if shell else 0.0, bool(shell))
    if q == 0:
        # rims: where the lined skin ends (at a window, a door's edge, the door's opening), close outer to inner
        for (i, j), (tgt, src, fm) in info.items():
            if src == 'glass' or fm <= 0.05 or F[i] >= TIP:
                continue
            own = sum((pt(F[a], ring[b % n]) for a, b in ((i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1))), Vector()) / 4
            for (di, dj, e) in ((-1, 0, ((i, j), (i, j + 1))), (1, 0, ((i + 1, j), (i + 1, j + 1))),
                                (0, -1, ((i, j), (i + 1, j))), (0, 1, ((i, j + 1), (i + 1, j + 1)))):
                nb = info.get((i + di, (j + dj) % n))
                if nb is None or (nb[0] == tgt and nb[1] != 'glass') or nb[2] <= 0.05:
                    continue
                (a0, b0), (a1, b1) = e
                quad = [pt(F[a0], ring[b0 % n]), pt(F[a1], ring[b1 % n]), pt(F[a1], ring[b1 % n], INSET), pt(F[a0], ring[b0 % n], INSET)]
                quad = _orient(quad, own)
                P[tgt].add(quad, [[0, 1, 2, 3]], 'rubber', smooth=False)


# ---------------------------------------------------------------- shapes
def loft(mb, rings, src, cap0=False, cap1=False, smooth=True):
    """closed rings of equal length joined into a skin; the outside is away from the rings' middle"""
    n = len(rings[0])
    verts = [Vector(p) for r in rings for p in r]
    faces = []
    for i in range(len(rings) - 1):
        for k in range(n):
            k2 = (k + 1) % n
            faces.append([i * n + k, i * n + k2, (i + 1) * n + k2, (i + 1) * n + k])
    c0 = sum(rings[0], Vector()) / n; c1 = sum(rings[1], Vector()) / n
    f = faces[0]
    nrm = (verts[f[1]] - verts[f[0]]).cross(verts[f[3]] - verts[f[0]])
    cen = sum((verts[i] for i in f), Vector()) / 4
    if nrm.dot(cen - (c0 + c1) / 2) < 0:
        faces = [fc[::-1] for fc in faces]
    mb.add(verts, faces, src, smooth=smooth)
    cl = sum(rings[-1], Vector()) / n; cp = sum(rings[-2], Vector()) / n
    for flag, r, out in ((cap0, rings[0], c0 - c1), (cap1, rings[-1], cl - cp)):
        if flag:
            pts = [Vector(p) for p in r]
            nr = Vector()
            for k in range(1, n - 1):
                nr += (pts[k] - pts[0]).cross(pts[k + 1] - pts[0])
            mb.add(pts if nr.dot(out) >= 0 else pts[::-1], [list(range(n))], src, smooth=False)


def ell(center, a, b, n):
    c = Vector(center); a = Vector(a); b = Vector(b)
    return [c + a * math.cos(2 * math.pi * k / n) + b * math.sin(2 * math.pi * k / n) for k in range(n)]


def foil_ring(le, te, nrm, tc=0.12, fine=True):
    """a symmetric aerofoil section from the leading to the trailing edge, its thickness along nrm"""
    le = Vector(le); ch = Vector(te) - le; c = ch.length; nrm = Vector(nrm).normalized()
    xs = [0.0, 0.025, 0.09, 0.22, 0.42, 0.68, 1.0] if fine else [0.0, 0.08, 0.35, 1.0]
    yt = lambda x: 5 * tc * c * (0.2969 * math.sqrt(x) - 0.126 * x - 0.3516 * x * x + 0.2843 * x ** 3 - 0.1036 * x ** 4)
    return [le + ch * x + nrm * yt(x) for x in xs] + [le + ch * x - nrm * yt(x) for x in xs[-2:0:-1]]


# ---------------------------------------------------------------- the rotors
def blade_dirs(k):
    """blade k's span and leading directions (Blender vectors): blade 1 points forward at rest, the rotor turns
    anticlockwise seen from above"""
    return (FWD, LEFT) if k == 1 else (-FWD, -LEFT)


def blade(q, k):
    mb = C.MB()
    s, lead = blade_dirs(k)
    hub = V(*HUB)
    st = [(0.30, 0.10, 0.20, 9.0), (0.50, CHORD, 0.14, 8.5), (1.3, CHORD, 0.12, 6.5), (2.3, CHORD, 0.12, 4.5), (3.2, CHORD, 0.12, 2.5),
          (3.72, CHORD, 0.12, 1.5), (3.93, CHORD, 0.11, 1.0), (R_MAIN, 0.13, 0.10, 1.0)]
    if q == 1:
        st = [st[0], st[1], st[3], st[5], st[7]]
    if q == 2:
        st = [st[1], st[5], st[7]]

    def ring(x, c, tc, tw):
        a = math.radians(tw)
        ld = lead * math.cos(a) + UP * math.sin(a); nr = UP * math.cos(a) - lead * math.sin(a)
        o = hub + s * x - lead * (0.0 if x < R_MAIN else 0.05)
        return foil_ring(o + ld * 0.25 * c, o - ld * 0.75 * c, nr, tc, fine=q == 0)
    rings = [ring(*a) for a in st]
    cut = next(i for i, a in enumerate(st) if a[0] >= 3.7)
    loft(mb, rings[:cut + 1], 'blade', cap0=True)
    loft(mb, rings[cut:], 'blade_tip', cap1=True)
    if q == 0:
        # the root doubler, its bolts, the trim tab and the tip weight's cover
        C.rbox(mb, hub + s * 0.40, (0.15, 0.16, 0.034), 0.006, 2, 'alu_dark')
        for dx in (-0.04, 0.04):
            for dy in (-0.04, 0.04):
                C.bolt(mb, hub + s * (0.40 + dx) + lead * dy + UP * 0.017, UP, 0.008)
        C.box8(mb, hub + s * 2.9 - lead * 0.165, (0.05, 0.30, 0.003), 'alu')
        C.box8(mb, hub + s * 3.86 + lead * 0.01 + UP * 0.0125, (0.06, 0.10, 0.003), 'alu')
    return mb


def rotor_hub(q):
    mb = C.MB(); hub = V(*HUB)
    seg = (16, 10, 6)[q]
    C.tube(mb, [V(0, 0, 2.30), hub + UP * 0.02], 0.032, seg, 'steel')
    C.tube(mb, [V(-0.36, 0, HUB[2]), V(0.36, 0, HUB[2])], 0.040, seg, 'alu')
    C.rbox(mb, hub, (0.11, 0.20, 0.11), 0.015, 2 if q == 0 else 1, 'alu_dark')
    if q <= 1:
        C.tube(mb, [V(0, -0.09, HUB[2]), V(0, 0.09, HUB[2])], 0.016, 8, 'steel')
        C.revolve(mb, [(0.0, 0.055), (0.03, 0.055), (0.042, 0.075), (0.03, 0.10), (0.0, 0.105)], hub, UP, 12, 'alu_dark')
    sw = HUB[2] - 0.37
    C.revolve(mb, [(0.045, -0.014), (0.135, -0.014), (0.145, 0.0), (0.135, 0.014), (0.045, 0.014)], V(0, 0, sw), UP, (24, 12, 8)[q], 'alu_dark')
    for k in (1, 2):
        s, lead = blade_dirs(k)
        C.rbox(mb, hub + s * BLADE_ROOT, (0.12, 0.13, 0.075), 0.012, 2 if q == 0 else 1, 'alu_dark')
        if q <= 1:
            horn = hub + s * 0.27 + lead * 0.14 - UP * 0.01
            low = V(0, 0, sw) + s * 0.05 + lead * 0.125
            C.tube(mb, [hub + s * 0.27 + lead * 0.04, horn], 0.014, 6, 'alu_dark')
            C.tube(mb, [horn, low], 0.008, 6, 'steel')
        if q == 0:
            for dx in (-0.03, 0.03):
                C.bolt(mb, hub + s * (BLADE_ROOT + dx) + UP * 0.0375, UP, 0.010)
            # rod ends, the scissor link that drives the swashplate, the teeter stops, balance weights
            for p_ in (horn, low):
                C.revolve(mb, [(0.0, -0.012), (0.014, -0.012), (0.014, 0.012), (0.0, 0.012)], p_, s, 8, 'alu')
            a = hub + lead * 0.045 - UP * 0.10; b = a + s * 0.10 - UP * 0.12; c_ = V(0, 0, sw) + s * 0.10 + UP * 0.014
            C.strip(mb, a, b, 0.022, 0.008, 'alu', up=lead); C.strip(mb, b, c_, 0.022, 0.008, 'alu', up=lead)
            for p_ in (a, b, c_):
                C.bolt(mb, p_ + lead * 0.004, lead, 0.007)
            C.rbox(mb, hub + s * 0.085 - UP * 0.065, (0.05, 0.03, 0.03), 0.006, 1, 'rubber')
            C.revolve(mb, [(0.0, -0.02), (0.022, -0.02), (0.022, 0.02), (0.0, 0.02)], hub + s * 0.375, s, 10, 'steel')
    if q == 0:
        for k in range(8):
            a = 2 * math.pi * (k + 0.5) / 8
            C.bolt(mb, V(0, 0, sw) + Vector((math.cos(a), math.sin(a), 0)) * 0.10 + UP * 0.014, UP, 0.007)
        # the mast's lower collar
        C.revolve(mb, [(0.032, -0.03), (0.05, -0.03), (0.05, 0.0), (0.04, 0.02), (0.032, 0.02)], V(0, 0, sw + 0.05), UP, 14, 'alu_dark')
    return mb


def disc_mesh(center, axis, a_dir, radius, cone, seg):
    """a blur disc: a shallow cone of two rings, UV 0..1 across the disc"""
    mb = C.MB()
    c = Vector(center); ax = Vector(axis).normalized(); a = Vector(a_dir).normalized(); b = ax.cross(a)
    verts = [c]; uvp = [(0.5, 0.5)]
    for rr in (radius * 0.5, radius):
        for k in range(seg):
            an = 2 * math.pi * k / seg
            verts.append(c + (a * math.cos(an) + b * math.sin(an)) * rr + ax * rr * math.tan(cone))
            uvp.append((0.5 + 0.5 * rr / radius * math.cos(an), 0.5 + 0.5 * rr / radius * math.sin(an)))
    faces = []; uvs = []
    for k in range(seg):
        k2 = (k + 1) % seg
        f = [0, 1 + k, 1 + k2]; faces.append(f); uvs.append([uvp[i] for i in f])
        f = [1 + k, 1 + seg + k, 1 + seg + k2, 1 + k2]; faces.append(f); uvs.append([uvp[i] for i in f])
    mb.add(verts, faces, 'glass', uvs=uvs)
    return mb


def tail_rotor(q):
    mb = C.MB(); hub = V(*TR_HUB); ax = LEFT
    seg = (12, 8, 6)[q]
    C.tube(mb, [hub - ax * 0.20, hub + ax * 0.03], 0.018, seg, 'steel')
    C.revolve(mb, [(0.0, 0.035), (0.03, 0.035), (0.05, 0.015), (0.05, -0.02), (0.02, -0.03)], hub, ax, seg, 'alu_dark')
    for sgn in (1, -1):
        s = UP * sgn; lead = FWD * sgn      # the upper blade moves forward
        st = [(0.07, 0.06, 0.20), (0.14, TR_CHORD, 0.13), (0.34, TR_CHORD, 0.12), (0.50, TR_CHORD, 0.12), (TR_R, 0.08, 0.11)]
        if q:
            st = [st[1], st[3], st[4]]
        a = math.radians(8)
        ld = lead * math.cos(a) + ax * math.sin(a); nr = ax * math.cos(a) - lead * math.sin(a)
        rings = [foil_ring(hub + s * x + ld * 0.3 * c, hub + s * x - ld * 0.7 * c, nr, tc, fine=q == 0) for (x, c, tc) in st]
        loft(mb, rings[:-1], 'blade', cap0=True)
        loft(mb, rings[-2:], 'blade_tip', cap1=True)
        if q == 0:
            # the pitch link from the slider to the blade's horn
            C.tube(mb, [hub + ax * 0.085 + lead * 0.03, hub + s * 0.10 + lead * 0.05 + ax * 0.01], 0.006, 5, 'steel')
    if q == 0:
        C.revolve(mb, [(0.018, 0.06), (0.04, 0.06), (0.04, 0.095), (0.0, 0.10)], hub, ax, 10, 'alu')
    return mb


# ---------------------------------------------------------------- the airframe's fixed parts
BOOM = [(-1.80, 1.53, 0.152), (-2.2, 1.54, 0.142), (-3.0, 1.565, 0.123), (-3.8, 1.585, 0.105), (-4.6, 1.607, 0.088), (-5.10, 1.62, 0.079), (-5.42, 1.63, 0.075)]


def airframe(q, mb):
    n = (20, 12, 8)[q]
    bs = BOOM if q < 2 else [BOOM[0], BOOM[3], BOOM[6]]
    rings = [ell(V(f, 0, u), LEFT * r, UP * r, n) for (f, u, r) in bs]
    loft(mb, rings[:-2] if q < 2 else rings[:2], 'paint')
    loft(mb, rings[-3:] if q < 2 else rings[1:], 'trim', cap1=True)
    if q == 0:
        # the drive shaft's cover along the top of the boom, its bearing hangers, boom frames' strap rings
        C.tube(mb, [V(f, 0, u + r * 0.92) for (f, u, r) in BOOM], 0.028, 8, 'paint')
        for (f, u, r) in BOOM[1:-1]:
            C.revolve(mb, [(r + 0.001, -0.012), (r + 0.004, -0.012), (r + 0.004, 0.012), (r + 0.001, 0.012)], V(f - 0.1, 0, u), FWD, 20, 'paint')
    # the fin (swept, above and below the boom) and the tail guard
    fs = [(1.02, -5.16, 0.30), (1.63, -5.06, 0.60), (2.52, -5.60, 0.34)]
    fr = [foil_ring(V(le, 0, u), V(le - c, 0, u), LEFT, 0.10, fine=q == 0) for (u, le, c) in fs]
    loft(mb, fr, 'trim', cap0=True, cap1=True)
    C.tube(mb, C.fillet([V(-5.30, 0, 1.04), V(-5.28, 0, 0.90), V(-5.02, 0, 0.87)], 0.06, 3), 0.014, 6, 'skid')
    # the stabiliser with its end plates
    st = [foil_ring(V(-4.22, r, 1.60), V(-4.52, r, 1.60), UP, 0.11, fine=q == 0) for r in (-0.62, 0.0, 0.62)]
    loft(mb, st, 'paint', cap0=True, cap1=True)
    for r in (-0.62, 0.62):
        ep = [foil_ring(V(le, r, u), V(le - c, r, u), LEFT, 0.10, fine=False) for (u, le, c) in ((1.40, -4.24, 0.24), (1.60, -4.18, 0.36), (1.84, -4.30, 0.22))]
        loft(mb, ep, 'trim', cap0=True, cap1=True)
    # the tail gearbox
    C.rbox(mb, V(-5.47, -0.02, 1.66), (0.20, 0.20, 0.15), 0.03, 2 if q == 0 else 1, 'alu_dark')
    # the mast fairing
    fa = [(1.76, -0.24, 0.66, 0.21), (1.98, -0.18, 0.55, 0.17), (2.18, -0.11, 0.42, 0.145), (2.31, -0.05, 0.29, 0.135), (2.345, -0.04, 0.25, 0.115), (2.36, -0.04, 0.20, 0.085)]
    rings = [ell(V(cf, 0, u), FWD * a, LEFT * b, (40, 14, 8)[q]) for (u, cf, a, b) in fa]
    rings[0] = [in_roof(a, b) for a, b in zip(rings[0], rings[1])]        # its foot ends in the roof, not down in the cabin
    loft(mb, rings, 'trim', cap1=True)
    sw = HUB[2] - 0.41
    if q <= 1:
        # the fixed swashplate, its boot and three control rods
        C.revolve(mb, [(0.05, -0.012), (0.125, -0.012), (0.125, 0.012), (0.05, 0.012)], V(0, 0, sw), UP, (20, 12)[q], 'alu')
        C.revolve(mb, [(0.10, 2.32 - sw), (0.075, 2.355 - sw), (0.05, -0.012)], V(0, 0, sw), UP, 12, 'rubber')
        for k in range(3):
            a = math.radians(90 + k * 120)
            d = Vector((math.cos(a), math.sin(a), 0))
            C.tube(mb, [V(0, 0, 2.31) + d * 0.075, V(0, 0, sw) + d * 0.11], 0.007, 5, 'steel')
    # the landing light under the nose, the pitot, the exhaust, lights, aerials
    la = V(0.75, 0, -0.66)
    C.revolve(mb, [(0.0, 0.05), (0.052, 0.045), (0.06, 0.03), (0.06, -0.06)], V(2.02, 0, 0.665), la, (16, 10, 6)[q], 'alu_dark')
    C.revolve(mb, [(0.0, 0.058), (0.035, 0.056), (0.052, 0.049)], V(2.02, 0, 0.665), la, (16, 10, 6)[q], 'lamp')
    if q <= 1:
        C.tube(mb, C.fillet([V(1.86, 0.22, 0.66), V(1.86, 0.22, 0.56), V(2.06, 0.22, 0.56)], 0.03, 3), 0.008, 6, 'steel')
        C.tube(mb, C.fillet([V(-0.95, 0.30, 1.02), V(-1.35, 0.36, 0.94), V(-1.78, 0.38, 0.97)], 0.1, 4), 0.045, (12, 8)[q], 'stainless')
        C.tube(mb, [V(-1.775, 0.38, 0.97), V(-1.70, 0.378, 0.966)], 0.036, (12, 8)[q], 'grille')
        for r, src in ((-0.645, 'nav_red'), (0.645, 'nav_green')):
            C.revolve(mb, [(0.0, 0.03), (0.016, 0.022), (0.022, 0.0)], V(-4.30, r, 1.60), LEFT * (-1 if r > 0 else 1), 8, src)
        C.revolve(mb, [(0.0, 0.03), (0.014, 0.02), (0.018, 0.0)], V(-5.66, 0, 1.63), -FWD, 8, 'lamp')
        C.revolve(mb, [(0.035, 0.0), (0.035, 0.015), (0.028, 0.02), (0.026, 0.05), (0.0, 0.065)], V(-2.6, 0, 1.553 + 0.158), UP, 10, 'nav_red')
        C.tube(mb, [V(-3.2, 0, 1.47), V(-3.42, 0, 1.02)], [0.006, 0.003], 5, 'skid')
        C.tube(mb, [V(-0.60, 0.0, 1.86), V(-0.78, 0.0, 2.30)], [0.006, 0.003], 5, 'skid')
        # the fuel filler on the left, the cargo hook under the belly
        C.revolve(mb, [(0.0, 0.016), (0.034, 0.014), (0.040, 0.0), (0.040, -0.01)], pt(-0.22, 290), outward(-0.22, 290), 12, 'red')
        C.rbox(mb, V(0.20, 0, 0.47), (0.07, 0.12, 0.07), 0.012, 1, 'alu_dark')
        C.tube(mb, C.fillet([V(0.20, 0, 0.44), V(0.20, 0, 0.36), V(0.26, 0, 0.34), V(0.28, 0, 0.40)], 0.03, 3), 0.011, 6, 'yellow')
    if q == 0:
        for side in (1, -1):
            m = (lambda t: t) if side > 0 else (lambda t: 360 - t)
            # door hinges, the door's gas strut bracket, intake scoops, static ports, cowl latches
            for th in (46, 118):
                p = pt(DOOR_F[1], m(th)); o = outward(DOOR_F[1], m(th))
                ax = (pt(DOOR_F[1], m(th + 6)) - pt(DOOR_F[1], m(th - 6))).normalized()
                C.tube(mb, [p + o * 0.010 - ax * 0.035, p + o * 0.010 + ax * 0.035], 0.009, 8, 'alu_dark')
                C.rbox(mb, p + o * 0.004 + FWD * 0.03, (0.012, 0.05, 0.05), 0.003, 1, 'alu_dark', rot=C.frame_from(FWD, o))
            p = pt(-0.20, m(40)); o = outward(-0.20, m(40))
            C.rbox(mb, p + o * 0.02, (0.16, 0.30, 0.07), 0.03, 2, 'grille')
            for f in (-0.45, -0.9, -1.3):
                p = pt(f, m(104)); o = outward(f, m(104))
                C.rbox(mb, p + o * 0.003, (0.012, 0.05, 0.022), 0.003, 1, 'alu', rot=C.frame_from(FWD, o))
            p = pt(1.34, m(80)); o = outward(1.34, m(80))
            C.revolve(mb, [(0.0, 0.003), (0.014, 0.003), (0.016, 0.0)], p, o, 10, 'alu')
        # wire-cut style nose cap bolts round the landing light, a belly aerial, the tail gearbox's sight glass and cap
        for k in range(6):
            a = 2 * math.pi * k / 6
            b1 = la.normalized(); t1 = LEFT; t2 = b1.cross(t1)
            C.bolt(mb, V(2.02, 0, 0.665) + (t1 * math.cos(a) + t2 * math.sin(a)) * 0.056 + b1 * 0.035, b1, 0.005)
        fr = [foil_ring(V(0.80, 0, u), V(0.64 - (0.50 - u) * 0.3, 0, u), LEFT, 0.10, fine=False) for u in (0.50, 0.36)]
        loft(mb, fr, 'paint', cap1=True)
        C.revolve(mb, [(0.0, 0.012), (0.02, 0.012), (0.024, 0.0)], V(-5.47, 0.08, 1.66), -LEFT, 10, 'yellow')
        C.revolve(mb, [(0.0, 0.02), (0.016, 0.02), (0.02, 0.0)], V(-5.47, -0.02, 1.735), UP, 8, 'red')
    return mb


def skids(q):
    mb = C.MB()
    seg = (12, 8, 6)[q]; st = (6, 4, 2)[q]
    for sg in (-1, 1):
        r = sg * SKID_HALF
        path = [V(-1.10, r, 0.04), V(1.42, r, 0.04), V(1.86, r, 0.30)]
        C.tube(mb, C.fillet(path, 0.32, st), 0.04, seg, 'skid')
        if q == 0:
            for f in (-0.35, 1.05, 0.35):
                C.rbox(mb, V(f, r, 0.006), (0.07, 0.26, 0.014), 0.004, 1, 'steel')
            C.revolve(mb, [(0.0, 0.03), (0.03, 0.02), (0.044, 0.0), (0.044, -0.03)], V(1.86, r, 0.30), V(0.86, 0, 0.5), 10, 'rubber')
            C.revolve(mb, [(0.0, 0.012), (0.036, 0.008), (0.044, 0.0), (0.044, -0.03)], V(-1.10, r, 0.04), -FWD, 10, 'rubber')
            # ground-handling wheel lugs
            for f in (-0.62, -0.50):
                C.tube(mb, [V(f, r + sg * 0.03, 0.05), V(f, r + sg * 0.075, 0.05)], 0.010, 6, 'steel')
    for f in (1.05, -0.35):
        path = [V(f, -SKID_HALF, 0.06), V(f, -0.66, 0.46), V(f, -0.26, 0.555), V(f, 0.26, 0.555), V(f, 0.66, 0.46), V(f, SKID_HALF, 0.06)]
        C.tube(mb, C.fillet(path, 0.16, st), 0.033, seg, 'skid')
        if q == 0:
            for sg in (-1, 1):
                C.rbox(mb, V(f, sg * 0.36, 0.545), (0.10, 0.11, 0.07), 0.012, 1, 'alu_dark')
                for df in (-0.035, 0.035):
                    C.bolt(mb, V(f + df, sg * 0.36, 0.51), -UP, 0.008)
                C.rbox(mb, V(f, sg * (SKID_HALF - 0.005), 0.075), (0.07, 0.09, 0.07), 0.012, 1, 'alu_dark')
                for df in (-0.03, 0.03):
                    C.bolt(mb, V(f + df, sg * (SKID_HALF + 0.03), 0.075), LEFT * -sg, 0.007)
    if q <= 1:
        # the boarding steps on the forward cross tube
        for sg in (-1, 1):
            C.rbox(mb, V(1.05, sg * 0.86, 0.30), (0.20, 0.17, 0.018), 0.006, 1, 'alu')
            C.tube(mb, [V(1.05, sg * 0.80, 0.30), V(1.05, sg * 0.795, 0.33)], 0.012, 5, 'alu_dark')
    return mb


def basket(q, mb):
    """the cargo basket on the left: a tube frame with a slatted floor, on struts to the cross tubes"""
    r0, r1 = -0.80, -1.30; f0, f1 = -0.42, 1.12; u0, u1 = 0.60, 0.84
    seg = 8 if q == 0 else 4
    for u, rad in ((u0, 0.014), (u1, 0.016)):
        C.tube(mb, C.fillet([V(f0, r0, u), V(f1, r0, u), V(f1, r1, u), V(f0, r1, u)], 0.07, 3 if q == 0 else 1), rad, seg, 'alu', closed=True)
    posts = [(f0 + 0.05, r0), (f1 - 0.05, r0), (f1 - 0.05, r1), (f0 + 0.05, r1), (0.35, r0), (0.35, r1)]
    for (f, r) in posts:
        C.tube(mb, [V(f, r, u0), V(f, r, u1)], 0.010, seg, 'alu', cap=False)
    nsl = 6 if q == 0 else 3
    for k in range(nsl):
        r = r0 - 0.05 - k * (r0 - r1 - 0.10) / (nsl - 1)
        C.box8(mb, V((f0 + f1) / 2, r, u0), (0.06 if q == 0 else 0.12, f1 - f0 - 0.04, 0.008), 'alu')
    for f in (1.05, -0.35):
        C.tube(mb, [V(f, -0.86, 0.26), V(f, -0.92, u0)], 0.012, seg, 'alu_dark', cap=False)
        C.tube(mb, [V(f, -0.80, 0.33), V(f, r1 + 0.06, u0)], 0.012, seg, 'alu_dark', cap=False)
    if q == 0:
        # the bush load: a strapped crate, a fuel can, a rolled tarpaulin
        C.rbox(mb, V(0.62, -1.05, u0 + 0.14), (0.36, 0.50, 0.26), 0.012, 1, 'yellow')
        for df in (-0.14, 0.14):
            C.strip(mb, V(0.62 + df, -1.24, u0 + 0.272), V(0.62 + df, -0.86, u0 + 0.272), 0.04, 0.004, 'webbing')
        C.rbox(mb, V(0.02, -1.05, u0 + 0.17), (0.18, 0.34, 0.32), 0.03, 2, 'trim')
        C.revolve(mb, [(0.0, 0.03), (0.02, 0.03), (0.02, 0.0)], V(0.12, -1.05, u0 + 0.33), UP, 8, 'red')
        C.tube(mb, [V(0.0, -1.05, u0 + 0.345), V(-0.06, -1.05, u0 + 0.345)], 0.012, 6, 'trim')
        C.tube(mb, [V(-0.36, -0.90, u0 + 0.07), V(-0.36, -1.22, u0 + 0.07)], 0.065, 10, 'seat')
        for r in (-0.98, -1.14):
            C.revolve(mb, [(0.067, -0.012), (0.069, -0.012), (0.069, 0.012), (0.067, 0.012)], V(-0.36, r, u0 + 0.07), LEFT, 10, 'webbing')


def door_hinge(side):
    """the door's hinge line (bottom point, top point), Blender space; side +1 right, -1 left"""
    th0, th1 = DOOR_T
    return pt(DOOR_F[1], th1 if side > 0 else 360 - th1), pt(DOOR_F[1], th0 if side > 0 else 360 - th0)


def door_details(q, mb, side):
    if q:
        return
    m = (lambda t: t) if side > 0 else (lambda t: 360 - t)
    # the outside handle, the inside pull, the latch, a map pocket, the sliding vent's frame
    p = pt(0.30, m(106)); o = outward(0.30, m(106))
    C.rbox(mb, p + o * 0.014, (0.024, 0.12, 0.03), 0.008, 2, 'alu_dark')
    C.revolve(mb, [(0.0, 0.004), (0.02, 0.004), (0.024, 0.0)], pt(0.30, m(110)), outward(0.30, m(110)), 10, 'steel')
    pi = pt(0.62, m(106), INSET)
    C.tube(mb, C.fillet([pi, pi - o * 0.045, pi - o * 0.045 + FWD * 0.16, pi + FWD * 0.16], 0.02, 3), 0.008, 6, 'alu_dark')
    pk = pt(0.72, m(120), INSET)
    C.rbox(mb, pk - o * 0.018 + UP * 0.02, (0.03, 0.42, 0.11), 0.01, 1, 'seat')
    C.rbox(mb, pt(0.16, m(106), INSET) - o * 0.012, (0.03, 0.05, 0.06), 0.006, 1, 'alu_dark')


def build(q):
    P = {k: C.MB() for k in ('Fuselage', 'Glass', 'DoorL', 'DoorR', 'DoorGlassL', 'DoorGlassR')}
    pod(q, P)
    airframe(q, P['Fuselage'])
    if q <= 1:
        basket(q, P['Fuselage'])
    door_details(q, P['DoorR'], 1); door_details(q, P['DoorL'], -1)
    hub = V(*HUB); z = Vector((0, 0, 0))
    hl = door_hinge(-1); hr = door_hinge(1)
    return [
        dict(name='Fuselage', mb=P['Fuselage'], origin=z, parent='Helicopter', mat='body'),
        dict(name='Glass', mb=P['Glass'], origin=z, parent='Helicopter', mat='glass'),
        dict(name='DoorL', mb=P['DoorL'], origin=(hl[0] + hl[1]) / 2, parent='Helicopter', mat='body'),
        dict(name='DoorGlassL', mb=P['DoorGlassL'], origin=(hl[0] + hl[1]) / 2, parent='DoorL', mat='glass'),
        dict(name='DoorR', mb=P['DoorR'], origin=(hr[0] + hr[1]) / 2, parent='Helicopter', mat='body'),
        dict(name='DoorGlassR', mb=P['DoorGlassR'], origin=(hr[0] + hr[1]) / 2, parent='DoorR', mat='glass'),
        dict(name='Skids', mb=skids(q), origin=z, parent='Helicopter', mat='body'),
        dict(name='MainRotor', mb=None, origin=hub, parent='Helicopter'),
        dict(name='RotorHub', mb=rotor_hub(q), origin=hub, parent='MainRotor', mat='body'),
        dict(name='Blade1', mb=blade(q, 1), origin=hub + blade_dirs(1)[0] * BLADE_ROOT, parent='MainRotor', mat='body'),
        dict(name='Blade2', mb=blade(q, 2), origin=hub + blade_dirs(2)[0] * BLADE_ROOT, parent='MainRotor', mat='body'),
        dict(name='RotorDisc', mb=disc_mesh(hub, UP, FWD, R_MAIN + 0.02, CONING, (48, 32, 20)[q]), origin=hub, parent='Helicopter', mat='disc'),
        dict(name='TailRotor', mb=tail_rotor(q), origin=V(*TR_HUB), parent='Helicopter', mat='body'),
        dict(name='TailRotorDisc', mb=disc_mesh(V(*TR_HUB), LEFT, FWD, TR_R + 0.01, 0.0, (28, 20, 12)[q]), origin=V(*TR_HUB), parent='Helicopter', mat='tdisc'),
    ]
