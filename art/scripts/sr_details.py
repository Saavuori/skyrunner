# Sky Runner aircraft: small exterior details and the light anchors (game frame).
import math
import numpy as np
import sr_common as C
from sr_common import make_mesh, place, empty, sweep, box, cylinder, lathe
from sr_build import Z
from sr_wing import _fix_normals


def plate(ctx, name, poly, x, t, axis='x', zone=None, mat='Paint', parent=None, bevel=0.0):
    """an extruded polygon: poly in (z, y) extruded along x (axis='x'), or in (x, z) along y (axis='y')"""
    poly = np.asarray(poly, float)
    n = len(poly)
    if axis == 'x':
        A = np.stack([np.full(n, x - t / 2), poly[:, 1], poly[:, 0]], 1)
        B = np.stack([np.full(n, x + t / 2), poly[:, 1], poly[:, 0]], 1)
    else:
        A = np.stack([poly[:, 0], np.full(n, x - t / 2), poly[:, 1]], 1)
        B = np.stack([poly[:, 0], np.full(n, x + t / 2), poly[:, 1]], 1)
    V = np.concatenate([A, B], 0)
    F = [tuple(range(n))[::-1], tuple(range(n, 2 * n))]
    for i in range(n):
        j = (i + 1) % n
        F.append((i, j, n + j, n + i))
    o = make_mesh(ctx.n(name), V, F, ctx.c, zone=zone or Z['paint'], mats=[ctx.M[mat]], parent=parent or ctx.nodes['Body'],
                  smooth=False)
    import bmesh
    bm = bmesh.new(); bm.from_mesh(o.data)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if bevel > 0:
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bevel, segments=1, affect='EDGES')
    bm.to_mesh(o.data); bm.free()
    o.data.polygons.foreach_set('use_smooth', [True] * len(o.data.polygons))
    o.data.set_sharp_from_angle(angle=math.radians(35))
    return o


NAC = [[-2.20, 0.205, 0.205, 0.0], [-2.05, 0.245, 0.25, 0.015], [-1.7, 0.27, 0.29, 0.04], [-1.2, 0.275, 0.31, 0.06],
       [-0.5, 0.26, 0.31, 0.07], [0.1, 0.2, 0.27, 0.09], [0.55, 0.11, 0.18, 0.13], [0.85, 0.025, 0.05, 0.17]]


def build_nacelles(ctx):
    """the twin's engine nacelles under the wing at x = +-2.05, y = 0.5 (model.js twinParts)"""
    import sr_fus as FU
    from sr_build import build_cowl_face
    M = ctx.M
    body = ctx.nodes['Body']
    nf = FU.Fuselage(NAC)
    zs = np.concatenate([np.linspace(NAC[0][0], -1.9, 6), np.linspace(-1.75, NAC[-1][0], 16)])
    s = np.linspace(0, 1, 41)[:-1]
    for sd in (-1, 1):
        cx = sd * 2.05
        G = np.stack([nf.point(s, np.full(len(s), z)) for z in zs], 0)
        G[:, :, 0] += cx; G[:, :, 1] += 0.5
        o = C.grid_mesh(ctx.n(f'body.nacelle{sd}'), G, ctx.c, cv=True, zone=Z['paint'], mats=[M['Paint']], parent=body)
        _fix_normals(o, lambda p, cx=cx: np.array([cx, 0.56, p[2]]))
        C.add_caps(o, False, True)
        o.data.set_sharp_from_angle(angle=math.radians(50))
        build_cowl_face(ctx, 40, fus=nf, off=(cx, 0.5), sp=(0.0, 0.0), r_in=0.196, tag=f'nac{sd}',
                        back=0.0015)      # in the face's own plane the duct's edge flickers in VR
        # exhaust stub on the outboard side, oil-cooler scoop underneath
        p0 = np.array([cx + sd * 0.26, 0.42, -1.45])
        sweep(ctx.n(f'body.nexh{sd}'), [p0, p0 + [sd * 0.04, -0.05, 0.08], p0 + [sd * 0.06, -0.08, 0.2]], ctx.c, radius=0.03, seg=10,
              caps=False, zone=Z['exhaust'], mats=[M['Trim']], parent=body)
        box(ctx.n(f'body.ncool{sd}'), ctx.c, (0.16, 0.07, 0.34), at=(cx, 0.5 - 0.29, -1.55), bevel=0.025, seg=2, zone=Z['paint'],
            mats=[M['Paint']], parent=body)
        box(ctx.n(f'body.ncoolin{sd}'), ctx.c, (0.13, 0.045, 0.01), at=(cx, 0.5 - 0.29, -1.722), zone=Z['cavity'], mats=[M['Trim']],
            parent=body)


def build_vgs(ctx, name='body.vgs', parent=None, mat='Paint'):
    """vortex generators along the upper leading edge (the bush has them as standard)"""
    W = ctx.wing
    parts = []
    k = 0
    for side in (-1, 1):
        X = 0.9
        while X < W.Xt - 0.35:
            Xs = side * X
            u = 0.1
            z = float(W.z_at(Xs, u)); y = float(W.top(Xs, u))
            a = (0.3 if k % 2 else -0.3)
            c_, s_ = math.cos(a), math.sin(a)
            parts.append(box(ctx.n(f'vgb{k}'), ctx.c, (0.004, 0.022, 0.05), at=(Xs, y + 0.009, z), zone=Z['alu'], mats=[ctx.M[mat]],
                             rot=np.array([[c_, 0, s_], [0, 1, 0], [-s_, 0, c_]])))
            k += 1
            X += 0.24
    o = C.join(parts, ctx.n(name))
    o.parent = parent or ctx.nodes['Body']
    return o


def build_details(ctx):
    fus, W, M = ctx.fus, ctx.wing, ctx.M
    body = ctx.nodes['Body']
    single = ctx.cfg['engine'] == 'single'
    if not single:
        build_nacelles(ctx)
    if ctx.cfg.get('vg'):
        build_vgs(ctx)
    # ---------- control-surface hinge brackets under the wing (Junkers-style external hinges)
    for side in (-1, 1):
        f0, f1, fc = W.flap
        a0, a1, ac = W.ail
        hinge_sets = []
        flap_x = [f0 + 0.12, (f0 + f1) / 2, f1 - 0.12]
        if ctx.cfg['engine'] == 'twin':
            flap_x = [f0 + 0.12, 1.55, 2.55, f1 - 0.12]
        for X in flap_x:
            hinge_sets.append((X, W.flap_hz, float(W.y(side * (f0 + f1) / 2)) - 0.022, 'f'))
        for X in [a0 + 0.15, (a0 + a1) / 2, a1 - 0.15]:
            hinge_sets.append((X, W.ail_hz, float(W.y(side * (a0 + a1) / 2)) - 0.012, 'a'))
        for k, (X, hz, hy, kind) in enumerate(hinge_sets):
            Xs = side * X
            hy_local = hy + 0.022 * (X - (f0 + f1) / 2 if kind == 'f' else X - (a0 + a1) / 2)
            zte = float(W.te(Xs))
            u1 = (zte - 0.24 - W.le(Xs)) / W.chord(Xs); u2 = (zte - 0.03 - W.le(Xs)) / W.chord(Xs)
            yb1 = float(W.bottom(Xs, u1)) + 0.01; yb2 = float(W.bottom(Xs, u2)) + 0.005
            poly = [(zte - 0.24, yb1), (zte - 0.03, yb2), (hz + 0.025, hy_local + 0.012), (hz + 0.012, hy_local - 0.022),
                    (hz - 0.02, hy_local - 0.028), (zte - 0.10, yb1 - 0.035)]
            plate(ctx, f'body.hb{side}{k}', poly, Xs, 0.008, zone=Z['metal'], mat='Trim', bevel=0.0015)
    # ---------- exhaust stubs under the cowl, and the cowl-flap outlet lip
    if single:
        for sd in (-1, 1):
            p0 = np.array([sd * 0.24, -0.50, -2.62])
            path = [p0, p0 + [sd * 0.01, -0.10, 0.04], p0 + [sd * 0.02, -0.16, 0.13]]
            o = sweep(ctx.n(f'body.exhaust{sd}'), path, ctx.c, radius=0.034, seg=12, caps=False, zone=Z['exhaust'],
                      mats=[M['Trim']], parent=body)
            # dark bore inside the stack mouth
            q = path[-1]
            cylinder(ctx.n(f'body.exbore{sd}'), ctx.c, q - [0, -0.01, 0.02], q + [0, 0.0, 0.002], 0.028, seg=10,
                     zone=Z['cavity'], mats=[M['Trim']], parent=body)
        # cowl outlet lip on the belly behind the engine
        zz = -2.36
        hw, hh, yc = [v[0] for v in fus.sec(np.array([zz]))]
        xs = np.linspace(-0.3, 0.3, 9)
        P = []
        for t in (0.0, 1.0):
            row = []
            for x in xs:
                s = fus.s_side(np.array([zz]), np.array([yc - hh * 0.98]), 1)[0]
                yb = yc - hh * (1 - (abs(x) / hw) ** 2.7) ** (1 / 2.7) - 0.004
                row.append([x, yb - 0.035 * t, zz + 0.10 * t])
            P.append(row)
        P = np.array(P)
        lip = C.grid_mesh(ctx.n('body.cowlflap'), P, ctx.c, zone=Z['paint'], mats=[M['Paint']], parent=body)
        _solidify(lip, 0.006)
        # air-filter intake scoop on the lower cowl front
        cylinder(ctx.n('body.filter'), ctx.c, (0.0, -0.47, -3.38), (0.0, -0.45, -3.18), 0.055, seg=14, bevel=0.01,
                 zone=Z['paint'], mats=[M['Paint']], parent=body)
        cylinder(ctx.n('body.filter_in'), ctx.c, (0.0, -0.47, -3.39), (0.0, -0.468, -3.375), 0.045, seg=14,
                 zone=Z['cavity'], mats=[M['Trim']], parent=body)
    # ---------- doors: handles and hinges
    for sd in (-1, 1):
        x = float(fus.x_at(np.array([-0.62]), np.array([0.06]))[0]) * sd
        path = [np.array([x + sd * 0.004, 0.06, -0.70]), np.array([x + sd * 0.025, 0.06, -0.68]), np.array([x + sd * 0.028, 0.06, -0.60]),
                np.array([x + sd * 0.006, 0.06, -0.57])]
        sweep(ctx.n(f'body.handle{sd}'), path, ctx.c, radius=0.008, seg=8, zone=Z['chrome'], mats=[M['Trim']], parent=body)
        for y in (0.30, -0.15):
            xh = float(fus.x_at(np.array([-1.84]), np.array([y]))[0]) * sd
            box(ctx.n(f'body.dhinge{sd}{y}'), ctx.c, (0.022, 0.06, 0.035), at=(xh + sd * 0.006, y, -1.845), bevel=0.005, seg=1,
                zone=Z['metal'], mats=[M['Trim']], parent=body)
    # ---------- antennas
    roof_y = float(fus.point(np.array([0.5]), np.array([0.55]))[0, 1])
    # com whip, bent back
    p0 = np.array([0, roof_y - 0.01, 0.55])
    whip = [p0 + [0, 0.02 * k, 0.0] for k in range(2)] + [p0 + [0, 0.05 + 0.32 * t, 0.06 + 0.34 * t ** 1.4] for t in np.linspace(0.1, 1, 8)]
    sweep(ctx.n('body.whip'), whip, ctx.c, rad_fn=lambda t: (0.006 - 0.003 * t, 0.006 - 0.003 * t), seg=6, zone=Z['black_plastic'],
          mats=[M['Trim']], parent=body)
    box(ctx.n('body.whipbase'), ctx.c, (0.05, 0.02, 0.09), at=p0 + [0, 0.008, 0.02], bevel=0.008, seg=2, zone=Z['black_plastic'],
        mats=[M['Trim']], parent=body)
    # GPS puck on the roof
    lathe(ctx.n('body.gps'), [(0.0, 0.0), (0.055, 0.0), (0.06, 0.008), (0.05, 0.02), (0.0, 0.024)], ctx.c, seg=18,
          axis_o=(0, roof_y - 0.004, 0.85), axis_d=(0, 1, 0), zone=Z['paint_white'], mats=[M['Paint']], parent=body)
    # blade antennas on the belly (com 2 and transponder)
    for z0, h in [(0.9, 0.2), (-0.2, 0.09)]:
        yb = float(fus.point(np.array([0.0]), np.array([z0]))[0, 1])
        poly = [(z0 - 0.06, yb + 0.01), (z0 + 0.08, yb + 0.01), (z0 + 0.10, yb - h), (z0 + 0.05, yb - h)]
        plate(ctx, f'body.blade{z0}', poly, 0.0, 0.012, zone=Z['black_plastic'], mat='Trim', bevel=0.003)
    # ELT whip on the tail cone
    ty = float(fus.point(np.array([0.5]), np.array([2.75]))[0, 1])
    sweep(ctx.n('body.elt'), [np.array([0, ty - 0.01, 2.75]), np.array([0, ty + 0.06, 2.77]), np.array([0, ty + 0.34, 2.95])], ctx.c,
          radius=0.004, seg=6, zone=Z['black_plastic'], mats=[M['Trim']], parent=body)
    # ---------- pitot tube under the left wing, stall warning vane in the leading edge
    X = -3.25
    u = 0.2
    zb = float(W.z_at(X, u)); yb = float(W.bottom(X, u))
    mast = [np.array([X, yb + 0.01, zb]), np.array([X, yb - 0.10, zb - 0.02]), np.array([X, yb - 0.12, zb - 0.06])]
    sweep(ctx.n('body.pitotmast'), mast, ctx.c, rad_fn=lambda t: (0.008, 0.018), section=_lens_sec(), seg=8, zone=Z['metal'],
          mats=[M['Trim']], parent=body, up=(1, 0, 0))
    cylinder(ctx.n('body.pitot'), ctx.c, (X, yb - 0.12, zb - 0.05), (X, yb - 0.12, zb - 0.30), 0.009, seg=10, zone=Z['metal'],
             mats=[M['Trim']], parent=body)
    X = -2.35
    zl = float(W.le(X)); yl = float(W.y(X)) - 0.005
    box(ctx.n('body.stallvane'), ctx.c, (0.03, 0.003, 0.03), at=(X, yl, zl - 0.01), zone=Z['metal'], mats=[M['Trim']], parent=body)
    # ---------- fuel caps on the wing tops and vents underneath
    for sd in (-1, 1):
        X = sd * 1.05
        u = 0.30
        z = float(W.z_at(X, u)); y = float(W.top(X, u))
        lathe(ctx.n(f'body.fuelcap{sd}'), [(0.0, -0.005), (0.048, -0.005), (0.05, 0.004), (0.045, 0.009), (0.012, 0.011), (0.0, 0.011)],
              ctx.c, seg=18, axis_o=(X, y, z), axis_d=(0, 1, 0), zone=Z['alu'], mats=[M['Trim']], parent=body)
        box(ctx.n(f'body.fuelcaptab{sd}'), ctx.c, (0.06, 0.008, 0.012), at=(X, y + 0.014, z), bevel=0.003, seg=1, zone=Z['alu'],
            mats=[M['Trim']], parent=body)
        # fuel vent tube under the wing near the strut
        Xv = sd * 2.55; uv = 0.32
        zv = float(W.z_at(Xv, uv)); yv = float(W.bottom(Xv, uv))
        sweep(ctx.n(f'body.vent{sd}'), [np.array([Xv, yv + 0.01, zv]), np.array([Xv, yv - 0.06, zv - 0.01]), np.array([Xv, yv - 0.08, zv - 0.07])],
              ctx.c, radius=0.006, seg=6, zone=Z['metal'], mats=[M['Trim']], parent=body)
        # tie-down ring under the wing
        Xt = sd * 3.05; ut = 0.35
        zt = float(W.z_at(Xt, ut)); yt = float(W.bottom(Xt, ut))
        _ring(ctx, f'body.tiedown{sd}', (Xt, yt - 0.03, zt), 0.022, 0.004, body)
    # tail tie-down and bumper
    yb = float(fus.point(np.array([0.0]), np.array([4.05]))[0, 1])
    box(ctx.n('body.tailbumper'), ctx.c, (0.05, 0.05, 0.12), at=(0, yb - 0.02, 4.05), bevel=0.012, seg=2, zone=Z['steel'],
        mats=[M['Trim']], parent=body)
    _ring(ctx, 'body.tailring', (0, yb - 0.065, 4.05), 0.02, 0.0045, body)
    # ---------- static port discs on both sides of the tail cone (shows as a little button)
    for sd in (-1, 1):
        x = float(fus.x_at(np.array([1.9]), np.array([0.1]))[0]) * sd
        cylinder(ctx.n(f'body.static{sd}'), ctx.c, (x - sd * 0.002, 0.1, 1.9), (x + sd * 0.003, 0.1, 1.9), 0.018, seg=12,
                 zone=Z['alu'], mats=[M['Trim']], parent=body)


def _lens_sec():
    t = np.linspace(0, 2 * np.pi, 10, endpoint=False)
    return np.stack([np.cos(t), np.sin(t)], 1)


def _ring(ctx, name, at, R, r, parent):
    t = np.linspace(0, 2 * np.pi, 13)
    path = np.stack([np.zeros_like(t), R * np.cos(t), R * np.sin(t)], 1) + np.asarray(at)
    sweep(ctx.n(name), path[:-1], ctx.c, radius=r, seg=6, caps=True, zone=Z['steel'], mats=[ctx.M['Trim']], parent=parent)


def _solidify(o, t):
    import bmesh
    bm = bmesh.new(); bm.from_mesh(o.data)
    res = bmesh.ops.solidify(bm, geom=bm.faces[:], thickness=t)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(o.data); bm.free()


# ---------------------------------------------------------------- lights
def build_lights(ctx):
    W, M, fus = ctx.wing, ctx.M, ctx.fus
    body = ctx.nodes['Body']
    nodes = ctx.nodes
    Xt = W.Xt
    for side, tag, zone in [(-1, 'L', Z['lens_red']), (1, 'R', Z['lens_green'])]:
        # the tip lens sits on the outboard face of the tip cap, near its leading edge
        X = side * (Xt - 0.035)
        zl = float(W.le(Xt)) + 0.20 * 0.55 + 0.05
        y = float(W.y(Xt)) + 0.005
        lathe(ctx.n(f'body.navlens{tag}'), [(0.0, 0.0), (0.032, 0.0), (0.03, 0.02), (0.018, 0.04), (0.0, 0.046)], ctx.c, seg=14,
              axis_o=(X, y, zl), axis_d=(side, 0, 0), zone=zone, mats=[M['Trim']], parent=body)
        lathe(ctx.n(f'body.strobelens{tag}'), [(0.0, 0.0), (0.022, 0.0), (0.02, 0.016), (0.0, 0.03)], ctx.c, seg=12,
              axis_o=(X, y, zl + 0.13), axis_d=(side, 0, 0), zone=Z['lens_clear'], mats=[M['Trim']], parent=body)
        nodes['Nav' + tag] = empty(ctx.n('Nav' + tag), ctx.c, at=(side * (Xt + 0.012), y, zl), parent=ctx.root, size=0.08, kind='SPHERE')
        nodes['Strobe' + tag] = empty(ctx.n('Strobe' + tag), ctx.c, at=(side * (Xt + 0.0), y, zl + 0.13), parent=ctx.root, size=0.06, kind='SPHERE')
    # beacon on the fin top
    zb = 4.30
    ytop = 1.66 - (zb - 4.12) / 0.33 * 0.06
    lathe(ctx.n('body.beaconbase'), [(0.0, -0.02), (0.035, -0.02), (0.04, 0.0), (0.035, 0.012), (0.0, 0.012)], ctx.c, seg=14,
          axis_o=(0, ytop, zb), axis_d=(0, 1, 0), zone=Z['black_plastic'], mats=[M['Trim']], parent=body)
    lathe(ctx.n('body.beaconlens'), [(0.0, 0.0), (0.03, 0.0), (0.03, 0.03), (0.02, 0.05), (0.0, 0.055)], ctx.c, seg=14,
          axis_o=(0, ytop + 0.012, zb), axis_d=(0, 1, 0), zone=Z['lens_red'], mats=[M['Trim']], parent=body)
    nodes['Beacon'] = empty(ctx.n('Beacon'), ctx.c, at=(0, ytop + 0.04, zb), parent=ctx.root, size=0.08, kind='SPHERE')
    # white tail position light at the end of the tail cone
    z1 = fus.z1
    hw, hh, yc = [v[0] for v in fus.sec(np.array([z1]))]
    nodes['TailLight'] = empty(ctx.n('TailLight'), ctx.c, at=(0, yc, z1 + 0.05), parent=ctx.root, size=0.05, kind='SPHERE')
    # landing and taxi lights: lenses in the left wing's leading edge, beams forward and a little down
    for name, X, tilt in [('LandingLight', -1.72, -8.0), ('TaxiLight', -1.98, -3.0)]:
        y = float(W.y(X))
        zl = float(W.le(X))
        e = empty(ctx.n(name), ctx.c, at=(X, y - 0.004, zl - 0.004), parent=ctx.root, size=0.25, kind='SINGLE_ARROW')
        # empties point along local -Z in the game frame (glTF light convention): Blender +Y; tilt down about X
        e.rotation_euler = (math.radians(tilt) + math.radians(90) - math.radians(90), 0, 0)
        e.rotation_mode = 'XYZ'
        _aim_minus_z(e, tilt)
        nodes[name] = e
        # the lens itself: a slightly proud patch following the leading-edge curve
        ang = np.linspace(-1.0, 1.0, 9)
        xs = np.linspace(X - 0.075, X + 0.075, 5)
        P = np.zeros((len(xs), len(ang), 3))
        for i, xx in enumerate(xs):
            ch = float(W.chord(xx)); le = float(W.le(xx)); yy = float(W.y(xx))
            rle = 1.1019 * W.th ** 2 * ch            # NACA leading-edge radius
            cx = le + rle
            P[i, :, 0] = xx
            P[i, :, 1] = yy + 0.002 + np.sin(ang) * (rle + 0.003)
            P[i, :, 2] = cx - np.cos(ang) * (rle + 0.003)
        lens = C.grid_mesh(ctx.n(f'body.{name}_lens'), P, ctx.c, zone=Z['landing_lens'], mats=[M['Trim']], parent=body)
        _fix_normals(lens, lambda p: np.array([p[0], float(W.y(p[0])), float(W.le(p[0])) + 0.1]))


def _aim_minus_z(e, tilt_deg):
    """orient an empty so that its local -Z (game frame) points forward and tilt_deg up (negative = down).
    Game -Z is Blender +Y; a rotation about X by the same angle tilts it identically in both frames."""
    e.rotation_euler = (math.radians(tilt_deg), 0, 0)
