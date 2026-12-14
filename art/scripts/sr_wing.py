# Sky Runner aircraft: wing, tail, control surfaces and struts (game frame).
import math
import numpy as np
import sr_common as C
from sr_common import grid_mesh, make_mesh, place, empty, naca, cosine_spacing
from sr_build import Z


# ---------------------------------------------------------------- planform
class Wing:
    """the main wing: chord and LE as model.js (wingChord / wingLE / wingY), scaled for the bigger wings;
    the trailing edge is straightened ahead of the ailerons so the hinge gap stays even"""
    def __init__(self, cfg):
        self.cfg = cfg
        self.Xt = cfg['span']
        self.c0 = cfg['chord']
        self.k = self.Xt / 5.1
        self.Xb = 2.6 * self.k                  # end of the constant-chord centre section
        self.th = cfg['thick']
        self.te_root = -1.25 + self.c0
        f0, f1, fc = cfg['flap']
        a0, a1, ac = cfg['ail']
        self.flap = (f0, f1, fc)
        self.ail = (a0, a1, ac)
        # hinge lines: flaps hang just below and behind the root trailing edge (Junkers style, as model.js),
        # ailerons behind the straightened outer trailing edge
        self.flap_hz = self.te_root
        self.ail_hz = 0.2 if cfg is not None and abs(self.c0 - 1.5) < 1e-6 else self.te_root - 0.05
        self.te_ail = self.ail_hz - 0.035
        self.tipc = 0.15                        # length of the rounded tip cap

    def y(self, X):
        return 0.72 + 0.022 * np.abs(X)

    def le(self, X):
        return -1.25 + np.maximum(0, np.abs(X) - self.Xb) * 0.04

    def te(self, X):
        X = np.abs(np.asarray(X, float))
        f1 = self.flap[1]; a0 = self.ail[0]
        t0, t1 = f1 + 0.02, max(f1 + 0.05, a0 - 0.02)
        w = np.clip((X - t0) / (t1 - t0), 0, 1)
        w = w * w * (3 - 2 * w)
        return self.te_root * (1 - w) + self.te_ail * w

    def chord(self, X):
        return self.te(X) - self.le(X)

    def top(self, X, u):
        yt, yc = naca(u, self.th, 0.02)
        return self.y(X) + (yc + yt) * self.chord(X)

    def bottom(self, X, u):
        yt, yc = naca(u, self.th, 0.02)
        return self.y(X) + (yc - yt) * self.chord(X)

    def z_at(self, X, u):
        return self.le(X) + u * self.chord(X)


def ring(n, thick, camber, te=0.004):
    """(u, yc, yt, sign) for a closed aerofoil ring: TE upper -> LE -> TE lower"""
    xs = cosine_spacing(n)
    yt, yc = naca(xs, thick, camber)
    yt = np.maximum(yt, te / 2)
    us = np.concatenate([xs[::-1], xs[1:]])
    ycs = np.concatenate([yc[::-1], yc[1:]])
    yts = np.concatenate([yt[::-1], -yt[1:]])
    w = np.concatenate([1 - xs[::-1], 1 + xs[1:]])     # 0 at TE upper, 1 at LE, 2 at TE lower
    return us, ycs, yts, w


def section_grid(Xs, le, ch, yy, scale, rg, axis='x', lift=None):
    """P (nX, nRing, 3): aerofoil sections along X (or along Y for the fin)"""
    us, ycs, yts, w = rg
    nX = len(Xs)
    P = np.zeros((nX, len(us), 3))
    Q = np.zeros((nX, len(us), 2))
    for i, X in enumerate(Xs):
        h = (ycs + yts * scale[i]) * ch[i]
        if axis == 'x':
            P[i, :, 0] = X
            P[i, :, 1] = yy[i] + h
            P[i, :, 2] = le[i] + us * ch[i]
        else:  # vertical surface: sections at height X, thickness along x
            P[i, :, 0] = h
            P[i, :, 1] = X
            P[i, :, 2] = le[i] + us * ch[i]
        Q[i, :, 0] = X
        Q[i, :, 1] = w
    return P, Q


def tip_profile(n=7):
    t = np.linspace(0, 1, n)
    return t, np.sqrt(np.clip(1 - t ** 2, 0, 1)) ** 0.85


def build_wing(ctx):
    W = Wing(ctx.cfg)
    ctx.wing = W
    rg = ring(18, W.th, 0.02)
    base = [0.0, 0.3, 0.55, 0.75, 1.0, 1.3, 1.6, 1.9, 2.2, 2.45, 2.6, 2.75, 2.8, 2.85, 3.0, 3.3, 3.6, 3.9, 4.2, 4.5, 4.7]
    base = sorted(set([b * W.k for b in base] + [W.flap[1] + 0.02, W.flap[1] + 0.05, W.ail[0] - 0.02, W.ail[0]]))
    base = [b for b in base if b < W.Xt - W.tipc - 0.05]
    t, sc = tip_profile(8)
    Xcap = W.Xt - W.tipc + W.tipc * t
    halves = []
    for side in (1, -1):
        Xs = np.concatenate([np.array(base), Xcap])
        scale = np.concatenate([np.ones(len(base)), sc])
        le = W.le(Xs).copy(); te = W.te(Xs).copy()
        # rounded tip in plan: LE sweeps back, TE comes forward a little
        k = np.concatenate([np.zeros(len(base)), t])
        le += 0.20 * (1 - np.sqrt(np.clip(1 - k ** 2, 0, 1)))
        te -= 0.06 * k ** 2
        ch = te - le
        yy = W.y(Xs)
        P, Q = section_grid(side * Xs, le, ch, yy, scale, rg)
        if side < 0:
            P = P[::-1].copy(); Q = Q[::-1].copy()
        o = grid_mesh(ctx.n(f'body.wing{"R" if side > 0 else "L"}'), P, ctx.c, cv=True, Q=Q, zone=Z['paint'],
                      mats=[ctx.M['Paint']], parent=ctx.nodes['Body'], flip=(side < 0))
        # orient each half on its own: the left half's reversed span order and flip cancel, and a check on the
        # joined wing (half right, half wrong) could not see it, so the left wing was inside-out
        _fix_normals(o, outward_from=lambda p: np.array([p[0], W.y(abs(p[0])) + 0.04, (W.le(abs(p[0])) + W.te(abs(p[0]))) / 2]))
        halves.append(o)
    w = C.join(halves, ctx.n('body.wing'))
    import bmesh
    bm = bmesh.new(); bm.from_mesh(w.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bm.to_mesh(w.data); bm.free()
    w.data.set_sharp_from_angle(angle=math.radians(50))
    _fix_normals(w, outward_from=lambda p: np.array([0, W.y(p[0]) + 0.04, (W.le(p[0]) + W.te(p[0])) / 2]))
    cut_inside_fuselage(w, ctx.fus)
    ctx.parts['wing'] = w
    build_controls(ctx, W)
    return W


def cut_inside_fuselage(o, fus, margin=0.006):
    """delete the wing's faces that lie inside the cabin (its lower surface dips under the roof)"""
    import bmesh
    from sr_fus import N
    bm = bmesh.new(); bm.from_mesh(o.data)
    dead = []
    for f in bm.faces:
        c = f.calc_center_median()
        x, y, z = c.x, c.z, -c.y
        if z < fus.z0 or z > fus.z1:
            continue
        hw, hh, yc = [v[0] for v in fus.sec(np.array([z]))]
        if (abs(x) / (hw - margin)) ** N + (abs(y - yc) / (hh - margin)) ** N < 1:
            dead.append(f)
    bmesh.ops.delete(bm, geom=dead, context='FACES')
    bm.to_mesh(o.data); bm.free()


def _fix_normals(o, outward_from):
    """flip the mesh if most faces point toward their local section centre"""
    import bmesh
    from mathutils import Vector
    bm = bmesh.new(); bm.from_mesh(o.data); bm.normal_update()
    bad = 0
    for f in bm.faces:
        c = f.calc_center_median()
        g = np.array([c.x, c.z, -c.y])
        ref = outward_from(g)
        d = g - ref
        n = np.array([f.normal.x, f.normal.z, -f.normal.y])
        if np.dot(d, n) < 0:
            bad += 1
    if bad > len(bm.faces) / 2:
        bmesh.ops.reverse_faces(bm, faces=bm.faces)
    bm.to_mesh(o.data); bm.free()


def surface_panel(ctx, name, x0, x1, hinge, chord, thick, camber=0.0, nose=0.075, parent=None, zone=None, mat='Paint',
                  te_taper=0.0, dihedral=None, end_round=0.02, n=14, Q=True):
    """a control surface (aerofoil slab) between x0 and x1; its nose wraps the hinge line.
    hinge = (hx, hy, hz) is the node origin; the chord runs aft along +z from hz - nose*chord."""
    hx, hy, hz = hinge
    rg = ring(n, thick, camber, te=0.003)
    e = end_round
    xs = np.array([x0, x0 + e * 0.25, x0 + e * 0.6, x0 + e] + list(np.linspace(x0 + e, x1 - e, 6)[1:-1]) + [x1 - e, x1 - e * 0.6, x1 - e * 0.25, x1])
    sc = np.array([0.0, 0.62, 0.9, 1.0] + [1.0] * 4 + [1.0, 0.9, 0.62, 0.0])
    sc = np.maximum(sc, 0.18)
    tt = (xs - x0) / (x1 - x0)
    ch = chord * (1 - te_taper * np.abs(2 * tt - 1) * 0 - te_taper * tt)
    le = np.full_like(xs, hz - nose * chord)
    yy = np.full_like(xs, hy) if dihedral is None else hy + dihedral(xs)
    P, Qg = section_grid(xs, le, ch, yy, sc, rg)
    flip = x1 < x0
    o = grid_mesh(ctx.n(name), P, ctx.c, cv=True, Q=Qg if Q else None, zone=zone or Z['paint'], mats=[ctx.M[mat]],
                  origin=(hx, hy, hz), parent=parent or ctx.root, flip=flip)
    C.add_caps(o, True, True)
    o.data.set_sharp_from_angle(angle=math.radians(50))
    _fix_normals(o, lambda p: np.array([p[0], hy + 0.0, hz + chord * 0.35]))
    return o


def build_controls(ctx, W):
    cfg = ctx.cfg
    f0, f1, fc = W.flap
    a0, a1, ac = W.ail
    nodes = ctx.nodes
    dih = lambda xs: 0.022 * (np.abs(xs) - np.abs(xs).mean())
    twin = cfg['engine'] == 'twin'
    for side, tag in [(-1, 'L'), (1, 'R')]:
        # flaps
        xc = side * (f0 + f1) / 2
        hy = float(W.y(xc)) - 0.022
        hinge = (xc, hy, W.flap_hz)
        if twin:
            # the nacelle splits the twin's flap: inner and outer segments on one hinge line
            pieces = [(f0, 1.70), (2.40, f1)]
        else:
            pieces = [(f0, f1)]
        objs = []
        for k, (p0, p1) in enumerate(pieces):
            objs.append(surface_panel(ctx, f'Flap{tag}_{k}', side * p0, side * p1, hinge, fc, 0.13, 0.02, nose=0.02,
                                      dihedral=lambda xs, hy=hy: 0.022 * np.abs(xs) + 0.72 - 0.022 - hy))
        fl = C.join(objs, ctx.n(f'Flap{tag}'))
        nodes[f'Flap{tag}'] = fl
        # ailerons
        xc = side * (a0 + a1) / 2
        hy = float(W.y(xc)) - 0.012
        hinge = (xc, hy, W.ail_hz)
        nodes[f'Aileron{tag}'] = surface_panel(ctx, f'Aileron{tag}', side * a0, side * a1, hinge, ac, 0.12, 0.015, nose=0.07,
                                               dihedral=lambda xs, hy=hy: 0.022 * np.abs(xs) + 0.72 - 0.012 - hy)
        # spoilers: thin panels lying on the upper surface, hinged at their front edge
        s0, s1 = 1.35 * W.k, 2.85 * W.k
        xc = side * (s0 + s1) / 2
        zf = -0.75 if abs(W.c0 - 1.5) < 1e-6 else W.z_at(xc, 0.333)
        uf = (zf - W.le(xc)) / W.chord(xc)
        hyc = float(W.top(xc, uf)) + 0.002
        nodes[f'Spoiler{tag}'] = spoiler(ctx, f'Spoiler{tag}', W, side, s0, s1, zf, 0.36, (xc, hyc, zf))


def spoiler(ctx, name, W, side, s0, s1, zf, chord, hinge):
    xs = np.linspace(s0, s1, 7) * side
    nu = 9
    P = np.zeros((len(xs), 2 * nu, 3))
    for i, X in enumerate(xs):
        zz = np.linspace(zf, zf + chord, nu)
        u = (zz - W.le(X)) / W.chord(X)
        top = W.top(X, u)
        P[i, :nu, 0] = X; P[i, :nu, 1] = top + 0.006; P[i, :nu, 2] = zz
        P[i, nu:, 0] = X; P[i, nu:, 1] = (top + 0.0015)[::-1]; P[i, nu:, 2] = zz[::-1]
    o = grid_mesh(ctx.n(name), P, ctx.c, cv=True, zone=Z['paint'], mats=[ctx.M['Paint']], origin=hinge, parent=ctx.root,
                  flip=side < 0)
    C.add_caps(o, True, True)
    o.data.set_sharp_from_angle(angle=math.radians(40))
    _fix_normals(o, lambda p: np.array([p[0], p[1] - 0.05, p[2]]))
    return o


# ---------------------------------------------------------------- tail
def bezier_q(p0, p1, p2, t):
    t = np.asarray(t)[:, None]
    return (1 - t) ** 2 * np.asarray(p0) + 2 * t * (1 - t) * np.asarray(p1) + t ** 2 * np.asarray(p2)


def build_tail(ctx):
    M = ctx.M
    nodes = ctx.nodes
    # horizontal stabiliser: LE 3.6 + 0.05|X| (model.js), blunt TE at the elevator hinge 4.42
    hinge_e = (0.0, 0.36, 4.42)
    rg = ring(16, 0.10, 0.0, te=0.03)
    t, sc = tip_profile(7)
    base = [0.0, 0.15, 0.4, 0.7, 1.0, 1.3, 1.5, 1.6]
    Xs = np.concatenate([base, 1.6 + 0.15 * t])
    scl = np.concatenate([np.ones(len(base)), sc])
    k = np.concatenate([np.zeros(len(base)), t])
    le = 3.6 + 0.05 * Xs + 0.16 * (1 - np.sqrt(np.clip(1 - k ** 2, 0, 1)))
    te = np.full_like(Xs, 4.40) - 0.05 * k ** 2
    # treat the stab as a truncated aerofoil so its trailing edge is blunt where the elevator nose sits
    halves = []
    for side in (1, -1):
        P, Q = section_grid(side * Xs, le, te - le, np.full_like(Xs, 0.36), scl, rg)
        if side < 0:
            P = P[::-1].copy(); Q = Q[::-1].copy()
        halves.append(grid_mesh(ctx.n(f'body.stab{side}'), P, ctx.c, cv=True, Q=Q, zone=Z['paint'], mats=[M['Paint']],
                                parent=nodes['Body'], flip=side < 0))
    st = C.join(halves, ctx.n('body.stab'))
    _weld(st)
    _fix_normals(st, lambda p: np.array([0, 0.36, 4.0]) * [0, 1, 1] + [p[0], 0, 0])
    st.data.set_sharp_from_angle(angle=math.radians(50))
    # elevator: two halves joined by a torque tube behind the tail cone
    objs = []
    for side in (1, -1):
        objs.append(surface_panel(ctx, f'Elevator_{side}', side * 0.12, side * 1.55, hinge_e, 0.36, 0.11, 0.0, nose=0.07,
                                  te_taper=0.12))
    tube = C.cylinder(ctx.n('Elevator_tube'), ctx.c, (-0.14, 0.36, 4.42), (0.14, 0.36, 4.42), 0.014, seg=10)
    place(tube, hinge_e, ctx.root)
    tube.data.transform(_tr(-np.array(hinge_e)))
    objs.append(tube)
    # trim tab on the left elevator
    tab = C.box(ctx.n('Elevator_tab'), ctx.c, (0.42, 0.006, 0.07), at=(-0.62, 0.36, 4.76), origin=hinge_e, parent=ctx.root,
                zone=Z['paint'], mats=[M['Paint']], bevel=0.002, seg=1)
    objs.append(tab)
    nodes['Elevator'] = C.join(objs, ctx.n('Elevator'))
    for o in objs:
        pass
    # vertical fin: LE is model.js's quadratic curve, TE at 4.45, root buried in the fuselage
    P0, P1, P2 = (3.35, 0.42), (3.7, 0.95), (4.12, 1.66)
    tt = np.linspace(0, 1, 400)
    B = bezier_q(P0, P1, P2, tt)

    def le_at(y):
        return np.interp(y, B[:, 1], B[:, 0])
    ys = np.array([0.30, 0.42, 0.5, 0.6, 0.72, 0.85, 1.0, 1.15, 1.3, 1.45, 1.55, 1.60])
    t2 = np.linspace(0, 1, 7)[1:]
    ytop = 1.60 + 0.06 * t2
    y_all = np.concatenate([ys, ytop])
    le = np.where(y_all < 0.42, 3.35 - (0.42 - y_all) * 2.2, le_at(np.minimum(y_all, 1.66)))
    te = np.where(y_all <= 1.6, 4.445, 4.445 - (y_all - 1.6) / 0.06 * 0.30)
    le = np.where(y_all > 1.6, np.maximum(le, le_at(1.6) + (y_all - 1.6) / 0.06 * 0.06), le)
    scl = np.concatenate([np.ones(len(ys)), np.sqrt(np.clip(1 - t2 ** 2, 0, 1)) ** 0.8])
    rgf = ring(16, 0.10, 0.0, te=0.035)
    P, Q = section_grid(y_all, le, te - le, np.zeros_like(y_all), scl, rgf, axis='y')
    fin = grid_mesh(ctx.n('body.fin'), P, ctx.c, cv=True, Q=Q, zone=Z['paint'], mats=[M['Paint']], parent=nodes['Body'])
    C.add_caps(fin, True, False)
    _fix_normals(fin, lambda p: np.array([0, p[1], 4.0]))
    fin.data.set_sharp_from_angle(angle=math.radians(50))
    # dorsal fillet running forward from the fin root along the top of the tail cone
    ctx.fin_le = le_at
    # rudder: model.js outline relative to the hinge (0, 0.42, 4.47)
    hinge_r = (0.0, 0.42, 4.47)
    dy = np.array([0.03, 0.05, 0.08, 0.3, 0.6, 0.9, 1.1, 1.13, 1.15])
    sc = np.array([0.2, 0.75, 1, 1, 1, 1, 1, 0.75, 0.2])
    chord = np.interp(dy, [0.0, 1.18], [0.40, 0.355])
    lead = 0.07
    rgr = ring(14, 0.12, 0.0, te=0.003)
    P, Q = section_grid(0.42 + dy, np.full_like(dy, 4.47) - lead * chord, chord, np.zeros_like(dy), sc, rgr, axis='y')
    ru = grid_mesh(ctx.n('Rudder'), P, ctx.c, cv=True, Q=Q, zone=Z['paint'], mats=[M['Paint']], origin=hinge_r, parent=ctx.root)
    C.add_caps(ru, True, True)
    _fix_normals(ru, lambda p: np.array([0, p[1], 4.6]))
    ru.data.set_sharp_from_angle(angle=math.radians(50))
    nodes['Rudder'] = ru
    build_dorsal(ctx, le_at)


def build_dorsal(ctx, le_at):
    """a low dorsal fillet from z 2.55 to the fin leading edge"""
    fus = ctx.fus
    zs = np.linspace(2.45, 3.62, 14)
    hw, hh, yc = fus.sec(zs)
    top = yc + hh
    t = (zs - zs[0]) / (zs[-1] - zs[0])
    h = 0.012 + 0.30 * t ** 2.2           # fillet height above the skin
    w = 0.018 + 0.03 * t                  # half thickness at its base
    nseg = 9
    P = np.zeros((len(zs), nseg, 3))
    for i in range(len(zs)):
        a = np.linspace(-np.pi / 2, np.pi / 2, nseg)
        # a rounded wedge: base on the skin (slightly buried), rounded crest
        P[i, :, 0] = w[i] * np.sin(a) * (1 - 0.6 * (np.cos(a) ** 0.5) * 0) * np.cos(a * 0.0)
        P[i, :, 0] = w[i] * np.sin(a)
        P[i, :, 1] = top[i] - 0.03 + (h[i] + 0.03) * np.cos(a) ** 0.35
        P[i, :, 2] = zs[i]
    o = grid_mesh(ctx.n('body.dorsal'), P, ctx.c, zone=Z['paint'], mats=[ctx.M['Paint']], parent=ctx.nodes['Body'])
    _fix_normals(o, lambda p: np.array([0, p[1] - 0.2, p[2]]))
    C.add_caps(o, True, False)


def _weld(o, d=1e-5):
    import bmesh
    bm = bmesh.new(); bm.from_mesh(o.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=d)
    bm.to_mesh(o.data); bm.free()


def _tr(v):
    from mathutils import Matrix, Vector
    b = C.g2b(v)
    return Matrix.Translation(Vector(b.tolist()))


# ---------------------------------------------------------------- struts
def strut_mesh(ctx, name, a, b, chord=0.13, thick=0.042, n=10, zone=None, parent=None, mat='Paint'):
    a = np.asarray(a, float); b = np.asarray(b, float)
    d = (b - a) / np.linalg.norm(b - a)
    zf = np.array([0, 0, 1.0])
    cd = zf - d * np.dot(zf, d); cd /= np.linalg.norm(cd)
    td = np.cross(d, cd)
    us, ycs, yts, _ = ring(n, thick / chord, 0.0, te=0.08)
    L = np.linalg.norm(b - a)
    ts = np.array([0, 0.03, 0.08, 0.2, 0.35, 0.5, 0.65, 0.8, 0.92, 0.97, 1.0])
    P = np.zeros((len(ts), len(us), 3))
    for i, t in enumerate(ts):
        c = a + (b - a) * t
        P[i] = c + ((us - 0.4) * chord)[:, None] * cd + (yts * chord)[:, None] * td
    o = grid_mesh(ctx.n(name), P, ctx.c, cv=True, zone=zone or Z['paint_white'], mats=[ctx.M[mat]],
                  parent=parent or ctx.nodes['Body'])
    C.add_caps(o, True, True)
    _fix_normals(o, lambda p: a + d * np.dot(p - a, d))
    o.data.set_sharp_from_angle(angle=math.radians(60))
    return o


def build_struts(ctx):
    W = ctx.wing
    kind = ctx.cfg['strut']
    if kind == 'none':
        return
    out = []
    for side in (1, -1):
        if kind == 'single':
            pairs = [((0.56, -0.42, -0.75), (2.7, None, -0.70))]
        else:  # vee: front and rear struts meeting at one fuselage fitting
            pairs = [((0.56, -0.42, -0.72), (2.95, None, -0.95)), ((0.56, -0.42, -0.66), (2.95, None, -0.05))]
        for k, (a, b) in enumerate(pairs):
            a = np.array([a[0] * side, a[1], a[2]])
            X = b[0] * side
            u = (b[2] - W.le(X)) / W.chord(X)
            yb = float(W.bottom(X, u)) - 0.035
            b = np.array([X, yb, b[2]])
            s = strut_mesh(ctx, f'body.strut{side}{k}', a, b)
            out.append(s)
            # wing fitting: a streamlined block under the wing, and the fuselage fork
            C.box(ctx.n(f'body.strutfit_w{side}{k}'), ctx.c, (0.05, 0.07, 0.16), at=(X, yb + 0.03, b[2]), parent=ctx.nodes['Body'],
                  zone=Z['paint_white'], mats=[ctx.M['Paint']], bevel=0.012, seg=2)
            # jury strut from 55% along the strut up to the wing
            p = a + (b - a) * 0.58
            u2 = (p[2] - W.le(p[0])) / W.chord(p[0])
            top = np.array([p[0], float(W.bottom(p[0], u2)) - 0.01, p[2]])
            C.sweep(ctx.n(f'body.jury{side}{k}'), np.linspace(p, top, 6), ctx.c, radius=0.014, seg=8,
                    zone=Z['paint_white'], mats=[ctx.M['Paint']], parent=ctx.nodes['Body'])
        a0 = np.array([0.56 * side, -0.42, -0.70 if kind == 'single' else -0.69])
        C.box(ctx.n(f'body.strutfit_f{side}'), ctx.c, (0.07, 0.09, 0.2), at=a0 + [side * -0.02, 0, 0], parent=ctx.nodes['Body'],
              zone=Z['paint'], mats=[ctx.M['Paint']], bevel=0.02, seg=2)
    return out
