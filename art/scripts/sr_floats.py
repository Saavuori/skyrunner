# Sky Runner aircraft: amphibious floats with struts, spreader bars and water rudders (hidden by default).
import math
import numpy as np
import sr_common as C
from sr_common import grid_mesh, place, empty, sweep, box, cylinder, lathe
from sr_build import Z
from sr_gear import _set_origin, wheel as make_wheel
from sr_wing import _fix_normals

FX = 1.25                 # float centre lines at x = +-FX
BOW, STERN = -4.30, 2.30
STEP_Z = -0.45
DECK_Y = -1.30


def float_lines(z):
    """deck height, chine height, keel height and half beam at station z"""
    z = np.asarray(z, float)
    t_bow = np.clip((z - BOW) / 1.6, 0, 1)
    t_st = np.clip((STERN - z) / 1.4, 0, 1)
    deck = DECK_Y - 0.20 * (1 - np.sqrt(1 - (1 - t_bow) ** 2)) - 0.12 * (1 - t_st) ** 2
    hb = 0.31 * np.sqrt(np.clip(t_bow * 1.0, 0, 1)) ** 0.9 * (0.25 + 0.75 * np.clip(t_st, 0, 1) ** 0.6)
    hb = np.maximum(hb, 0.035)
    fore = z < STEP_Z
    keel_f = -2.02 + 0.44 * np.clip((-2.6 - z) / 1.7, 0, 1) ** 1.8
    keel_a = -1.955 + 0.34 * np.clip((z - STEP_Z) / (STERN - STEP_Z), 0, 1) ** 1.3
    keel = np.where(fore, keel_f, keel_a)
    chine = keel + 0.6 * (deck - keel) * 0.45 + 0.04
    return deck, chine, keel, hb


def hull(ctx, name, xc):
    zs = np.concatenate([np.linspace(BOW, BOW + 0.4, 5), np.linspace(BOW + 0.5, STEP_Z - 0.01, 12), [STEP_Z, STEP_Z + 0.01],
                         np.linspace(STEP_Z + 0.1, STERN - 0.3, 9), np.linspace(STERN - 0.2, STERN, 4)])
    # section points from the deck centre round the right side to the keel, then mirrored up the left
    P = []
    for z in zs:
        deck, chine, keel, hb = [float(v) for v in float_lines(z)]
        r = min(0.07, hb * 0.5, (deck - chine) * 0.4)
        pts = []
        pts.append((0.0, deck + 0.012))
        pts.append((hb * 0.5, deck + 0.008))
        for a in np.linspace(90, 0, 4)[1:]:
            pts.append((hb - r + r * math.cos(math.radians(a)), deck - r + r * math.sin(math.radians(a))))
        pts.append((hb * 1.0, chine + 0.03))
        pts.append((hb * 1.02, chine))                 # chine flat
        pts.append((hb * 0.96, chine - 0.012))
        pts.append((hb * 0.5, (chine + keel) / 2 - 0.01))
        pts.append((0.02, keel + 0.004))
        pts.append((0.0, keel))
        right = np.array(pts)
        left = right[::-1][1:-1] * [-1, 1]
        sec = np.concatenate([right, left], 0)
        P.append(np.stack([xc + sec[:, 0], sec[:, 1], np.full(len(sec), z)], 1))
    P = np.array(P)
    o = grid_mesh(ctx.n(name), P, ctx.c, cv=True, zone=Z['float'], mats=[ctx.M['Floats']])
    C.add_caps(o, True, True)
    _fix_normals(o, lambda p: np.array([xc, -1.65, p[2]]))
    o.data.set_sharp_from_angle(angle=math.radians(38))
    return o


def build_floats(ctx):
    if ctx.cfg['engine'] != 'single':
        return None
    M = ctx.M
    fus = ctx.fus
    parts = []
    for sd in (-1, 1):
        xc = sd * FX
        parts.append(hull(ctx, f'fl_hull{sd}', xc))
        # deck cleats and pump-out cups
        for z in (-3.6, 1.9):
            parts.append(box(ctx.n(f'fl_cleat{sd}{z}'), ctx.c, (0.03, 0.03, 0.16), at=(xc, float(float_lines(z)[0]) + 0.025, z),
                             bevel=0.008, seg=1, zone=Z['steel'], mats=[M['Floats']]))
        for z in np.linspace(-3.0, 1.4, 7):
            parts.append(lathe(ctx.n(f'fl_cup{sd}{z:.1f}'), [(0.0, 0.0), (0.022, 0.0), (0.02, 0.008), (0.0, 0.01)], ctx.c, seg=10,
                               axis_o=(xc + sd * 0.12, float(float_lines(z)[0]) + 0.004, z), axis_d=(0, 1, 0), zone=Z['steel'],
                               mats=[M['Floats']]))
        # bow bumper
        parts.append(lathe(ctx.n(f'fl_bump{sd}'), [(0.0, 0.0), (0.05, 0.0), (0.045, 0.05), (0.0, 0.07)], ctx.c, seg=12,
                           axis_o=(xc, -1.53, BOW + 0.06), axis_d=(0, 0, -1), zone=Z['rubber'], mats=[M['Floats']]))
        # struts: front and rear legs from the fuselage to the deck, a diagonal, and the wire braces
        y_f = float(float_lines(-1.9)[0]); y_r = float(float_lines(0.1)[0])
        xf = float(fus.x_at(np.array([-1.9]), np.array([-0.45]))[0]) - 0.02
        xr = float(fus.x_at(np.array([0.1]), np.array([-0.5]))[0]) - 0.02
        from sr_wing import strut_mesh
        legs = [((sd * xf, -0.45, -1.9), (xc, y_f + 0.02, -1.9)), ((sd * xr, -0.5, 0.1), (xc, y_r + 0.02, 0.1)),
                ((sd * xr, -0.5, 0.05), (xc, y_f + 0.02, -1.75))]
        for k, (a, b) in enumerate(legs):
            parts.append(strut_mesh(ctx, f'fl_strut{sd}{k}', a, b, chord=0.09, thick=0.035, zone=Z['paint_white'], mat='Floats',
                                    parent=ctx.root))
            parts.append(box(ctx.n(f'fl_fit{sd}{k}'), ctx.c, (0.06, 0.03, 0.12), at=(b[0], b[1] - 0.01, b[2]), bevel=0.008, seg=1,
                             zone=Z['steel'], mats=[M['Floats']]))
        # amphibian wheels showing in their wells: nose wheel in the bow, main wheel behind the step
        for z, R in ((-3.45, 0.13), (STEP_Z + 0.35, 0.19)):
            deck, chine, keel, hb = [float(v) for v in float_lines(z)]
            ay = keel + R * 0.55
            parts.append(lathe(ctx.n(f'fl_tyre{sd}{z}'), [(R * 0.5, -0.05), (R * 0.9, -0.055), (R, -0.03), (R, 0.03), (R * 0.9, 0.055),
                                                         (R * 0.5, 0.05)], ctx.c, seg=20, axis_o=(xc, ay, z), axis_d=(1, 0, 0),
                               zone=Z['tyre'], mats=[M['Floats']]))
    # spreader bars between the floats and the X-brace wires
    for z in (-1.9, 0.1):
        y = float(float_lines(z)[0]) + 0.03
        parts.append(cylinder(ctx.n(f'fl_spread{z}'), ctx.c, (-FX, y, z), (FX, y, z), 0.028, seg=12, zone=Z['alu'], mats=[M['Floats']]))
    for sd in (-1, 1):
        a = (sd * 0.4, -0.55, -1.9); b = (-sd * FX, float(float_lines(-1.9)[0]) + 0.05, -1.9)
        parts.append(cylinder(ctx.n(f'fl_wire{sd}'), ctx.c, a, b, 0.004, seg=5, zone=Z['steel'], mats=[M['Floats']]))
    fl = C.join(parts, ctx.n('Floats'))
    _set_origin(fl, (0, -1.3, 0))
    place(fl, (0, -1.3, 0), ctx.root)
    fl['default_hidden'] = 1
    ctx.nodes['Floats'] = fl
    # water rudders at the sterns: origin on the hinge, they turn about local Y
    for sd, tag in ((-1, 'L'), (1, 'R')):
        hz = STERN - 0.04
        hy = float(float_lines(hz)[0]) - 0.02
        poly = [(hz, hy), (hz + 0.22, hy - 0.05), (hz + 0.22, hy - 0.42), (hz + 0.06, hy - 0.45), (hz, hy - 0.3)]
        from sr_details import plate
        r = plate(ctx, f'WaterRudder{tag}', poly, sd * FX, 0.01, zone=Z['alu'], mat='Floats', parent=fl, bevel=0.002)
        _set_origin_parented(r, (sd * FX, hy, hz), fl)
        r['default_hidden'] = 1
        ctx.nodes['WaterRudder' + tag] = r
    return fl


def _set_origin_parented(o, at, parent):
    import bpy
    bpy.context.view_layer.update()
    mw = o.matrix_world.copy()
    o.parent = None
    o.matrix_world = mw
    bpy.context.view_layer.update()
    _set_origin(o, at)
    place(o, at, parent)
