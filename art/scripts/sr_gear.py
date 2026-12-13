# Sky Runner aircraft: landing gear, wheels, spinners and propellers (game frame).
import math
import numpy as np
import sr_common as C
from sr_common import grid_mesh, make_mesh, place, empty, lathe, sweep, box, cylinder
from sr_build import Z
from sr_wing import ring, _fix_normals

CONTACT_Y = -1.55     # wheel contact height at rest (physics.js WHEELS)
PIVOT_Y = -0.6        # gear node height (model.js gearPiv)


# ---------------------------------------------------------------- wheels
def tyre_profile(R, W, rim):
    """half-section of a tyre (x across, r radial) from the inner bead round the crown to the outer bead"""
    h = W / 2
    pts = []
    # sidewall bulge, crown with rounded shoulders: superellipse in (x, r) around (0, rc)
    rc = (R + rim) / 2 + 0.02 * (R - rim)
    a, b = h, R - rc
    for t in np.linspace(-np.pi / 2, np.pi / 2, 15):
        x = a * np.sign(np.sin(t)) * np.abs(np.sin(t)) ** 0.62
        r = rc + b * np.abs(np.cos(t)) ** 0.55
        pts.append((x, r))
    # beads tuck in to the rim
    pts = [(-h * 0.80, rim + 0.004)] + pts + [(h * 0.80, rim + 0.004)]
    return np.array(pts)


def wheel(ctx, name, centre, R, W, parent, hub_style='runner'):
    """a wheel whose origin is the axle; spins about local X"""
    rim = R * 0.47
    prof = tyre_profile(R, W, rim)
    # lathe about the X axis: profile (r, t) with t along the axis
    pr = [(r, x) for x, r in prof]
    parts = []
    t = C.lathe(ctx.n(name + '_tyre'), pr, ctx.c, seg=30, axis_o=centre, axis_d=(1, 0, 0), up=(0, 1, 0),
                zone=Z['tyre'], mats=[ctx.M['Parts']], Q=None)
    parts.append(t)
    # wheel halves: rim flange, dished face with a raised hub, hub cap
    h = W / 2
    for sd in (1, -1):
        wp = [(rim + 0.006, sd * h * 0.80), (rim + 0.004, sd * h * 0.86), (rim - 0.006, sd * h * 0.86), (rim - 0.012, sd * h * 0.72),
              (rim * 0.72, sd * h * 0.62), (rim * 0.55, sd * h * 0.70), (rim * 0.42, sd * h * 0.78), (rim * 0.30, sd * h * 0.86),
              (rim * 0.12, sd * h * 0.9), (0.0, sd * h * 0.92)]
        o = C.lathe(ctx.n(f'{name}_hub{sd}'), [(r, x) for r, x in wp], ctx.c, seg=18, axis_o=centre, axis_d=(1, 0, 0),
                    zone=Z['hub'], mats=[ctx.M['Parts']])
        parts.append(o)
        # wheel bolts round the hub
        for k in range(6):
            a = k * np.pi / 3 + 0.3
            p = np.array(centre) + [sd * h * 0.74, rim * 0.49 * math.cos(a), rim * 0.49 * math.sin(a)]
            parts.append(C.cylinder(ctx.n(f'{name}_bolt{sd}{k}'), ctx.c, p, p + [sd * 0.018, 0, 0], 0.008, seg=6,
                                    zone=Z['steel'], mats=[ctx.M['Parts']]))
    # brake disc on the inboard side (inboard = toward the fuselage)
    inb = -np.sign(centre[0]) if abs(centre[0]) > 0.01 else 1
    dx = inb * (h * 0.86 + 0.012)
    disc = C.lathe(ctx.n(name + '_disc'), [(rim * 0.55, -0.004), (rim * 0.92, -0.004), (rim * 0.92, 0.004), (rim * 0.55, 0.004)],
                   ctx.c, seg=28, axis_o=np.array(centre) + [dx, 0, 0], axis_d=(1, 0, 0), zone=Z['steel'], mats=[ctx.M['Parts']])
    parts.append(disc)
    w = C.join(parts, ctx.n(name))
    # origin to the axle
    _set_origin(w, centre)
    w.parent = parent
    from mathutils import Matrix
    w.matrix_parent_inverse = Matrix.Identity(4)
    import bpy
    bpy.context.view_layer.update()
    place(w, centre, parent)
    w.data.set_sharp_from_angle(angle=math.radians(40))
    return w


def _set_origin(o, at_g):
    """move an object's origin to game point at_g keeping the mesh in place (object has no parent yet)"""
    from mathutils import Matrix, Vector
    import bpy
    bpy.context.view_layer.update()
    wm = o.matrix_world.copy()
    tgt = Vector(C.g2b(at_g).tolist())
    off = wm.inverted() @ tgt
    o.data.transform(Matrix.Translation(-off))
    o.matrix_world = Matrix.Translation(tgt)


def rrect_section(n=4):
    """rounded-rectangle ring for flat spring legs: (m, 2) in [-1, 1]"""
    pts = []
    r = 0.35
    for cx, cy, a0 in [(1 - r, 1 - r, 0), (-1 + r, 1 - r, 90), (-1 + r, -1 + r, 180), (1 - r, -1 + r, 270)]:
        for k in range(n + 1):
            a = math.radians(a0 + 90 * k / n)
            pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    return np.array(pts)


def main_leg(ctx, name, x, z, R, W, kind, thick=1.0, zone=None):
    """a main gear leg from the belly pivot to the axle for tyre radius R; returns (object, pivot, axle)"""
    s = np.sign(x)
    piv = np.array([x * 0.45, PIVOT_Y, z])
    axle = np.array([x, CONTACT_Y + R, z])
    inner = x - s * (W / 2 + 0.05)
    P = []
    for t in np.linspace(0, 1, 12):
        p = piv + (np.array([inner, axle[1] + 0.02, z]) - piv) * t
        p[0] += -s * 0.05 * math.sin(math.pi * t)       # a slight curve
        P.append(p)
    heavy = kind == 'spring_heavy'
    if kind == 'oleo':
        us, ycs, yts, _ = ring(8, 0.36, 0.0, te=0.1)
        sec = np.stack([(us - 0.4) * 2.2, yts * 2.2], 1)
        leg = C.sweep(ctx.n(name + '_l'), P, ctx.c, rad_fn=lambda t: ((0.085 - 0.02 * t) * thick, (0.085 - 0.02 * t) * thick), section=sec,
                      up=(0, 0, 1), zone=zone or Z['paint'], mats=[ctx.M['Parts']])
    else:
        wv, th = (0.12, 0.042) if heavy else (0.10, 0.034)
        leg = C.sweep(ctx.n(name + '_l'), P, ctx.c, rad_fn=lambda t: (th / 2 * (1 - 0.2 * t) * thick, wv / 2 * (1 - 0.35 * t) * thick),
                      section=rrect_section(), up=(0, 0, 1), zone=zone or Z['paint_white'], mats=[ctx.M['Parts']])
    parts = [leg]
    tag = name
    parts.append(C.box(ctx.n(f'axfit{tag}'), ctx.c, (0.05, 0.09, 0.11), at=(inner, axle[1], z), bevel=0.01, seg=1,
                       zone=Z['steel'], mats=[ctx.M['Parts']]))
    parts.append(C.cylinder(ctx.n(f'axle{tag}'), ctx.c, (inner, axle[1], z), (x + s * 0.02, axle[1], z), 0.022, seg=10,
                            zone=Z['steel'], mats=[ctx.M['Parts']]))
    rim = R * 0.47
    cal_x = x - s * (W / 2 * 0.86 + 0.012)
    parts.append(C.box(ctx.n(f'caliper{tag}'), ctx.c, (0.045, 0.075, 0.05), at=(cal_x - s * 0.004, axle[1] - 0.02, z + rim * 0.74),
                       bevel=0.008, seg=1, zone=Z['dark'], mats=[ctx.M['Parts']]))
    line = [np.array([cal_x - s * 0.02, axle[1] + 0.02, z + rim * 0.6])] + [p + [0, 0, 0.045] for p in P[::-1][1:-2]]
    parts.append(C.sweep(ctx.n(f'bline{tag}'), np.array(line), ctx.c, radius=0.006, seg=6, zone=Z['dark'], mats=[ctx.M['Parts']]))
    sp = P[5] + [0, 0, -0.02]
    parts.append(C.sweep(ctx.n(f'stepbar{tag}'), [sp, sp + [0, -0.08, -0.12], sp + [0, -0.1, -0.2]], ctx.c, radius=0.011,
                         seg=8, zone=Z['steel'], mats=[ctx.M['Parts']]))
    parts.append(C.box(ctx.n(f'stepplate{tag}'), ctx.c, (0.11, 0.012, 0.13), at=sp + [0, -0.105, -0.25], bevel=0.004, seg=1,
                       zone=Z['step'], mats=[ctx.M['Parts']]))
    lg = C.join(parts, ctx.n(name))
    _set_origin(lg, piv)
    lg.data.set_sharp_from_angle(angle=math.radians(40))
    return lg, piv, axle


def build_gear(ctx):
    cfg = ctx.cfg
    R, RN, W = cfg['tyre'], cfg['tyre_n'], cfg['tyre_w']
    kind = cfg['gear']
    nodes = ctx.nodes
    ctx.gear = {}
    for tag, x, z in [('L', -1.2, 0.1), ('R', 1.2, 0.1)]:
        piv = np.array([x * 0.45, PIVOT_Y, z])
        g = empty(ctx.n('Gear' + tag), ctx.c, at=piv, parent=ctx.root, size=0.2)
        nodes['Gear' + tag] = g
        lg, piv, axle = main_leg(ctx, 'Leg' + tag, x, z, R, W, kind)
        place(lg, piv, g)
        nodes['Leg' + tag] = lg
        nodes['Wheel' + tag] = wheel(ctx, 'Wheel' + tag, axle, R, W, g)
        ctx.gear[tag] = dict(pivot=piv, axle=axle, R=R, W=W, x=x, z=z)
    build_nose_gear(ctx, RN, W * 0.8)
    # gear-leg fairings where the legs meet the belly
    for x in (-1, 1):
        C.box(ctx.n(f'body.legfair{x}'), ctx.c, (0.16, 0.09, 0.26), at=(x * 0.5, -0.6, 0.1), parent=nodes['Body'], bevel=0.035,
              seg=3, zone=Z['paint'], mats=[ctx.M['Paint']])


def nose_leg(ctx, name, R, W, thick=1.0, zone=None):
    piv = np.array([0, PIVOT_Y, -2.4])
    axle = np.array([0, CONTACT_Y + R, -2.4])
    top_tyre = axle[1] + R
    crown = top_tyre + 0.05
    zw = zone or Z['paint_white']
    parts = []
    cyl_bot = crown + 0.12
    parts.append(C.cylinder(ctx.n(name + 'cyl'), ctx.c, piv + [0, 0.05, 0], (0, cyl_bot, -2.4), 0.042 * thick, seg=14, bevel=0.004,
                            zone=zw, mats=[ctx.M['Parts']]))
    parts.append(C.cylinder(ctx.n(name + 'collar'), ctx.c, (0, cyl_bot + 0.03, -2.4), (0, cyl_bot - 0.005, -2.4), 0.05 * thick, seg=14,
                            bevel=0.004, zone=Z['steel'], mats=[ctx.M['Parts']]))
    parts.append(C.cylinder(ctx.n(name + 'piston'), ctx.c, (0, cyl_bot, -2.4), (0, crown, -2.4), 0.028 * thick, seg=12, zone=Z['chrome'],
                            mats=[ctx.M['Parts']]))
    fw = W / 2 + 0.03
    parts.append(C.box(ctx.n(name + 'crown'), ctx.c, (2 * fw + 0.03, 0.05, 0.09 * thick), at=(0, crown, -2.4), bevel=0.012, seg=2,
                       zone=zw, mats=[ctx.M['Parts']]))
    for sd in (-1, 1):
        arm = [np.array([sd * fw, crown - 0.01, -2.4]), np.array([sd * fw, (crown + axle[1]) / 2, -2.41]), np.array([sd * fw, axle[1], -2.4])]
        parts.append(C.sweep(ctx.n(f'{name}arm{sd}'), arm, ctx.c, rad_fn=lambda t: (0.012 * thick, (0.03 - 0.008 * t) * thick), up=(0, 0, 1),
                             section=rrect_section(), zone=zw, mats=[ctx.M['Parts']]))
    parts.append(C.cylinder(ctx.n(name + 'axle'), ctx.c, (-fw - 0.015, axle[1], -2.4), (fw + 0.015, axle[1], -2.4), 0.016, seg=10,
                            zone=Z['steel'], mats=[ctx.M['Parts']]))
    a = np.array([0, cyl_bot + 0.02, -2.4 - 0.05]); b = np.array([0, (cyl_bot + crown) / 2, -2.4 - 0.11]); c = np.array([0, crown + 0.02, -2.4 - 0.05])
    for p0, p1, k in [(a, b, 0), (b, c, 1)]:
        parts.append(C.sweep(ctx.n(f'{name}link{k}'), [p0, p1], ctx.c, rad_fn=lambda t: (0.008, 0.016), section=rrect_section(), up=(1, 0, 0),
                             zone=Z['steel'], mats=[ctx.M['Parts']]))
    parts.append(C.cylinder(ctx.n(name + 'damper'), ctx.c, (0.065, cyl_bot + 0.1, -2.4), (0.065, cyl_bot + 0.1, -2.62), 0.017, seg=10,
                            zone=Z['dark'], mats=[ctx.M['Parts']]))
    lg = C.join(parts, ctx.n(name))
    _set_origin(lg, piv)
    lg.data.set_sharp_from_angle(angle=math.radians(40))
    return lg, piv, axle


def build_nose_gear(ctx, R, W):
    nodes = ctx.nodes
    piv = np.array([0, PIVOT_Y, -2.4])
    g = empty(ctx.n('GearN'), ctx.c, at=piv, parent=ctx.root, size=0.2)
    nodes['GearN'] = g
    lg, piv, axle = nose_leg(ctx, 'LegN', R, W)
    place(lg, piv, g)
    nodes['LegN'] = lg
    nodes['WheelN'] = wheel(ctx, 'WheelN', axle, R, W, g)
    ctx.gear['N'] = dict(pivot=piv, axle=axle, R=R, W=W, x=0, z=-2.4)
    # boot where the leg enters the cowl
    C.cylinder(ctx.n('body.noseboot'), ctx.c, (0, -0.56, -2.4), (0, -0.70, -2.4), 0.07, seg=14, bevel=0.02, parent=nodes['Body'],
               zone=Z['rubber'], mats=[ctx.M['Trim']])


# ---------------------------------------------------------------- spinner and propellers
def spinner(ctx, name, hub, back_z, length, R, parent, mat='Parts', zone=None):
    """ogive spinner from its backplate at back_z forward by `length`; origin at the hub"""
    t = np.linspace(0, 1, 16)
    r = R * (1 - t ** 2.1) ** 0.62
    r[-1] = 0
    prof = [(R * 1.0, -0.012), (R * 1.0, 0.0)] + [(rr, tt * length) for rr, tt in zip(r, t)]
    prof = [(R * 0.92, -0.012)] + prof
    o = C.lathe(ctx.n(name), prof, ctx.c, seg=32, axis_o=(hub[0], hub[1], back_z), axis_d=(0, 0, -1),
                zone=zone or Z['paint'], mats=[ctx.M[mat]])
    _set_origin(o, hub)
    place(o, hub, parent)
    o.data.set_sharp_from_angle(angle=math.radians(45))
    return o


def blade_mesh(ctx, name, R, chord, sweep=0.0, nb=2, hub_r=0.075, mirror=False, origin=(0, 0, 0), parent=None,
               zone=None, pitch_p=1.6, scale=1.0, nst=11, nring=7):
    """a set of nb blades in the XY plane around the local Z axis (game frame), hub at origin.
    The rotation is +Z (counter-clockwise seen from behind); mirror=True for the opposite rotation."""
    rs = hub_r + (R - hub_r) * (1 - np.cos(np.linspace(0, np.pi / 2, nst)))      # denser toward the tip
    rs = np.concatenate([[hub_r, hub_r + 0.04], rs[1:]])
    rs = np.unique(np.clip(rs, hub_r, R))
    n = nring
    xs = C.cosine_spacing(n)
    V, F, Q = [], [], []
    rg_len = 2 * n + 1
    for b in range(nb):
        ang = 2 * np.pi * b / nb
        cb, sb = math.cos(ang), math.sin(ang)
        base = len(V)
        for i, r in enumerate(rs):
            f = (r - hub_r) / (R - hub_r)
            # planform: round shank -> aerofoil, max chord near 60%, rounded tip
            ch = chord * (0.55 + 0.75 * f - 0.55 * f * f) * (1 if f < 0.92 else math.sqrt(max(0.0, 1 - ((f - 0.92) / 0.08) ** 2)) * 0.85 + 0.15)
            ch = max(ch, 0.012)
            shank = f < 0.12
            thick = 0.26 * (1 - f) + 0.07 * f
            beta = math.atan(pitch_p / (2 * math.pi * max(r, 0.15)))
            sw = sweep * max(0.0, f - 0.15) ** 2 * R
            yt, yc = C.naca(xs, thick, 0.04 if not shank else 0.0)
            up_c = np.stack([xs[::-1], (yc + yt)[::-1]], 1)
            lo_c = np.stack([xs[1:], (yc - yt)[1:]], 1)
            sec = np.concatenate([up_c, lo_c], 0)
            if shank:
                k = f / 0.12
                uu = np.concatenate([xs[::-1], xs[1:]])
                circ = np.stack([0.4 - np.cos(np.pi * uu) * 0.028 / ch,
                                 np.concatenate([np.sin(np.pi * xs[::-1]), -np.sin(np.pi * xs[1:])]) * 0.028 / ch], 1)
                sec = circ * (1 - k) + sec * k
            # chord coordinate c from LE (-) to TE (+), centred at 40% chord; thickness h toward the front (-z)
            c = (sec[:, 0] - 0.4) * ch + sw
            h = sec[:, 1] * ch
            # blade-local: x along the rotation direction reversed (LE at -x), z forward negative
            lx = c * math.cos(beta) + h * math.sin(beta)
            lz = c * math.sin(beta) - h * math.cos(beta)
            if mirror:
                lx = -lx
            ly = np.full_like(lx, r)
            # rotate blade about z by ang
            gx = lx * cb - ly * sb
            gy = lx * sb + ly * cb
            for j in range(len(sec)):
                V.append((gx[j] * scale, gy[j] * scale, lz[j] * scale))
                Q.append((f, j / (len(sec) - 1)))
        nr = len(rs)
        for i in range(nr - 1):
            for j in range(rg_len):
                j2 = (j + 1) % rg_len
                a = base + i * rg_len + j; bq = base + (i + 1) * rg_len + j
                c2 = base + (i + 1) * rg_len + j2; d = base + i * rg_len + j2
                F.append((a, d, c2, bq) if not mirror else (a, bq, c2, d))
        # tip cap
        last = base + (nr - 1) * rg_len
        F.append(tuple(range(last, last + rg_len))[::-1] if not mirror else tuple(range(last, last + rg_len)))
    V = np.array(V) + np.asarray(origin)
    o = make_mesh(ctx.n(name), V, F, ctx.c, uv2=np.array(Q), uv=np.array(Q) * [0.5, 0.2], zone=zone or Z['blade'],
                  mats=[ctx.M['Parts']], origin=origin, parent=parent)
    _fix_blade_normals(o)
    o.data.set_sharp_from_angle(angle=math.radians(50))
    return o


def _fix_blade_normals(o):
    import bmesh
    bm = bmesh.new(); bm.from_mesh(o.data)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(o.data); bm.free()


BLADE_SETS = [  # (name, blades, chord, sweep, polished)
    ('Blades', 2, 0.17, 0.0, False),
    ('Blades_1', 2, 0.21, 0.0, False),
    ('Blades_2', 3, 0.15, 0.0, False),
    ('Blades_3', 3, 0.17, 0.14, False),
    ('Blades_4', 4, 0.15, 0.14, False),
    ('Blades_5', 4, 0.15, 0.14, True),
]
TWIN_SETS = [
    ('Blades', 3, 0.17, 0.0, False),
    ('Blades_1', 3, 0.20, 0.0, False),
    ('Blades_2', 3, 0.16, 0.14, False),
    ('Blades_3', 4, 0.14, 0.0, False),
    ('Blades_4', 4, 0.15, 0.14, False),
    ('Blades_5', 4, 0.15, 0.14, True),
]


def build_props(ctx):
    nodes = ctx.nodes
    if ctx.cfg['engine'] == 'single':
        hub = np.array([0, -0.05, -3.86])
        p = empty(ctx.n('Prop'), ctx.c, at=hub, parent=ctx.root, size=0.3, kind='ARROWS')
        nodes['Prop'] = p
        for name, nb, ch, sw, pol in BLADE_SETS:
            o = blade_mesh(ctx, name, 0.98, ch, sw, nb, origin=hub, parent=p, zone=Z['alu'] if pol else Z['blade'])
            nodes[name] = o
            if name != 'Blades':
                o['default_hidden'] = 1
        nodes['Spinner'] = spinner(ctx, 'Spinner', hub, -3.72, 0.31, 0.25, ctx.root)
    else:
        for tag, sd in [('L', -1), ('R', 1)]:
            hub = np.array([sd * 2.05, 0.5, -2.32])
            p = empty(ctx.n('Prop' + tag), ctx.c, at=hub, parent=ctx.root, size=0.3, kind='ARROWS')
            nodes['Prop' + tag] = p
            for name, nb, ch, sw, pol in TWIN_SETS:
                # the right engine turns the other way (model.js twinProps[1].rotation.z -= ...): mirrored blades
                o = blade_mesh(ctx, f'{name}{tag}', 0.80, ch, sw, nb, origin=hub, parent=p, mirror=(sd > 0),
                               zone=Z['alu'] if pol else Z['blade'], hub_r=0.06)
                o['gltf_name'] = name
                nodes[f'{name}{tag}'] = o
                if name != 'Blades':
                    o['default_hidden'] = 1
            nodes['Spinner' + tag] = spinner(ctx, 'Spinner' + tag, hub, -2.20, 0.25, 0.18, ctx.root)
