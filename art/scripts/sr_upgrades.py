# Sky Runner aircraft: visible upgrade parts, one node per part: up_<upgrade>_<level>_<part>.
# All are exported hidden-by-default (custom property default_hidden = 1 -> glTF extras -> three.js userData).
import math
import numpy as np
import sr_common as C
import sr_fus as FU
from sr_common import make_mesh, place, empty, sweep, box, cylinder, lathe, grid_mesh
from sr_build import Z
from sr_wing import ring, section_grid, tip_profile, _fix_normals
from sr_gear import spinner, tyre_profile, rrect_section, _set_origin, CONTACT_Y, PIVOT_Y

SPAN_STEP = 0.07           # progress.js: span = 1 + 0.07 * wing level


def _hide(o):
    o['default_hidden'] = 1
    return o


def _un(ctx, name):
    return ctx.n(name)


def tank(ctx, name, at, r, L, zone, parent=None, fins=False):
    """a teardrop fuel tank along z"""
    t = np.linspace(0, 1, 17)
    prof = [(r * (math.sin(math.pi * tt) ** 0.55) * (1 - 0.18 * tt), (tt - 0.5) * L) for tt in t]
    prof[0] = (0.0, -0.5 * L); prof[-1] = (0.0, 0.5 * L)
    o = lathe(_un(ctx, name), prof, ctx.c, seg=20, axis_o=at, axis_d=(0, 0, 1), zone=zone, mats=[ctx.M['Upgrades']])
    parts = [o]
    if fins:
        for k, a in enumerate((0.0, math.pi / 2, math.pi, 1.5 * math.pi)):
            pass
    o = C.join(parts, _un(ctx, name))
    _set_origin(o, at)
    place(o, at, parent or ctx.root)
    return _hide(o)


def wing_ext(ctx, name, side, X1, red):
    """a tip extension from inside the base tip cap out to X1, with its own rounded tip and lenses"""
    W = ctx.wing
    rg = ring(18, W.th, 0.02)
    X0 = W.Xt - W.tipc - 0.03
    base = list(np.linspace(X0, X1 - W.tipc, max(2, int((X1 - W.tipc - X0) / 0.25) + 2)))
    t, sc = tip_profile(8)
    Xcap = X1 - W.tipc + W.tipc * t
    Xs = np.array(base + list(Xcap[1:]))
    scale = np.concatenate([np.ones(len(base)), sc[1:]]) * 1.0
    k = np.concatenate([np.zeros(len(base)), t[1:]])
    le = -1.25 + np.maximum(0, Xs - W.Xb) * 0.04 + 0.20 * (1 - np.sqrt(np.clip(1 - k ** 2, 0, 1)))
    te = np.full_like(Xs, W.te_ail) - 0.06 * k ** 2
    ch = te - le
    yy = W.y(Xs)
    # a few millimetres proud of the base wing so it sleeves over the old tip
    grow = 0.005
    us, ycs, yts, w = rg
    yts = np.sign(yts) * (np.abs(yts) + grow / np.maximum(ch.min(), 0.5))
    P, Q = section_grid(side * Xs, le - grow, ch + 2 * grow, yy, scale, (us, ycs, yts, w))
    flip = side < 0
    o = grid_mesh(_un(ctx, name), P, ctx.c, cv=True, Q=Q, zone=Z['paint'] if red else Z['paint_white'], mats=[ctx.M['Upgrades']],
                  flip=flip)
    C.add_caps(o, True, False)
    _fix_normals(o, lambda p: np.array([p[0], float(W.y(p[0])) + 0.04, (W.le(p[0]) + W.te_ail) / 2]))
    o.data.set_sharp_from_angle(angle=math.radians(50))
    # nav and strobe lenses on the new tip
    zl = float(-1.25 + (X1 - W.Xb) * 0.04) + 0.20 * 0.55 + 0.05
    y = float(W.y(X1)) + 0.005
    lz = Z['lens_red'] if side < 0 else Z['lens_green']
    l1 = lathe(_un(ctx, name + '_nav'), [(0.0, 0.0), (0.032, 0.0), (0.03, 0.02), (0.018, 0.04), (0.0, 0.046)], ctx.c, seg=14,
               axis_o=(side * (X1 - 0.035), y, zl), axis_d=(side, 0, 0), zone=lz, mats=[ctx.M['Upgrades']])
    l2 = lathe(_un(ctx, name + '_strobe'), [(0.0, 0.0), (0.022, 0.0), (0.02, 0.016), (0.0, 0.03)], ctx.c, seg=12,
               axis_o=(side * (X1 - 0.035), y, zl + 0.13), axis_d=(side, 0, 0), zone=Z['lens_clear'], mats=[ctx.M['Upgrades']])
    o = C.join([o, l1, l2], _un(ctx, name))
    root_at = np.array([side * X0, float(W.y(X0)), float(W.le(X0))])
    _set_origin(o, root_at)
    place(o, root_at, ctx.root)
    o['nav_anchor'] = [round(side * (X1 + 0.012), 4), round(y, 4), round(zl, 4)]
    return _hide(o)


def stacks(ctx, name, length, zone):
    parts = []
    for s in (-1, 1):
        for z in (-2.98, -2.72):
            p0 = np.array([s * 0.49, -0.36, z])
            d = np.array([s * math.sin(0.5) * 0.6, -math.cos(0.55), math.sin(0.55) * 0.75])
            d /= np.linalg.norm(d)
            p1 = p0 + d * length
            parts.append(C.cylinder(_un(ctx, f'{name}{s}{z}'), ctx.c, p0 - d * 0.03, p1, 0.046, seg=12, zone=zone,
                                    mats=[ctx.M['Upgrades']]))
            parts.append(C.cylinder(_un(ctx, f'{name}b{s}{z}'), ctx.c, p1 - d * 0.01, p1 + d * 0.002, 0.036, seg=10,
                                    zone=Z['cavity'], mats=[ctx.M['Upgrades']]))
    o = C.join(parts, _un(ctx, name))
    _set_origin(o, (0, -0.36, -2.85))
    place(o, (0, -0.36, -2.85), ctx.root)
    return _hide(o)


def pod(ctx, name, sy, sz, band):
    POD = [[-1.5, 0.04, 0.03, 0.08], [-1.3, 0.24, 0.12, 0.02], [-0.9, 0.34, 0.16, -0.02], [0.5, 0.34, 0.16, -0.01],
           [1.1, 0.26, 0.13, 0.04], [1.5, 0.04, 0.03, 0.2]]
    P = [[z * sz, hw, hh * sy, yc * sy] for z, hw, hh, yc in POD]
    f = FU.Fuselage(P)
    zs = np.linspace(P[0][0], P[-1][0], 30)
    s = np.linspace(0, 1, 29)[:-1]
    G = np.stack([f.point(s, np.full(len(s), z)) for z in zs], 0)
    G[:, :, 1] += -0.68
    o = grid_mesh(_un(ctx, name), G, ctx.c, cv=True, zone=Z['paint'], mats=[ctx.M['Upgrades']])
    _fix_normals(o, lambda p: np.array([0, -0.68 + 0.0, p[2]]))
    C.add_caps(o, True, True)
    parts = [o]
    if band:
        zb = np.linspace(-0.75 * sz, -0.45 * sz, 4)
        Gb = np.stack([f.point(s, np.full(len(s), z), 0.008) for z in zb], 0)
        Gb[:, :, 1] += -0.68
        b = grid_mesh(_un(ctx, name + '_band'), Gb, ctx.c, cv=True, zone=Z['gold'], mats=[ctx.M['Upgrades']])
        _fix_normals(b, lambda p: np.array([0, -0.68, p[2]]))
        parts.append(b)
    # hinged lid line and latches (geometry: two small latches each side)
    for sd in (-1, 1):
        for z in (-0.4, 0.35):
            zz = z * sz
            x = float(f.x_at(np.array([zz]), np.array([0.0]))[0]) * sd
            parts.append(C.box(_un(ctx, f'{name}_latch{sd}{z}'), ctx.c, (0.012, 0.03, 0.07), at=(x + sd * 0.004, -0.68, zz),
                               bevel=0.003, seg=1, zone=Z['chrome'], mats=[ctx.M['Upgrades']]))
    o = C.join(parts, _un(ctx, name))
    _set_origin(o, (0, -0.68, 0))
    place(o, (0, -0.68, 0), ctx.root)
    return _hide(o)


def spat(ctx, name, g, k, zone, parent):
    """a teardrop wheel fairing sized for tyres scaled by k, open underneath"""
    R = g['R'] * k
    W = g['W'] * k
    axle_y = CONTACT_Y + R
    ax = np.array([g['axle'][0], axle_y, g['axle'][2]])
    L = 2.3 * R
    t = np.linspace(0, 1, 18)
    zz = -0.42 * L + t * L
    # profile in (z, half width, half height)
    hw = (W / 2 + 0.035) * np.sin(np.pi * np.clip(t * 1.15, 0, 1)) ** 0.6 * (1 - 0.3 * t) + 0.004
    hh = (R + 0.04) * np.sin(np.pi * np.clip(t * 1.1, 0, 1)) ** 0.6 * (1 - 0.35 * t) + 0.004
    nseg = 22
    a = np.linspace(-np.pi * 0.62, np.pi * 1.62, nseg)       # leave the bottom open
    G = np.zeros((len(t), nseg, 3))
    for i in range(len(t)):
        G[i, :, 0] = ax[0] + hw[i] * np.cos(a)
        G[i, :, 1] = ax[1] + 0.03 + hh[i] * np.sin(a)
        G[i, :, 2] = ax[2] + zz[i]
    o = grid_mesh(_un(ctx, name), G, ctx.c, zone=zone, mats=[ctx.M['Upgrades']])
    _fix_normals(o, lambda p: np.array([ax[0], ax[1], p[2]]))
    import bmesh
    bm = bmesh.new(); bm.from_mesh(o.data)
    bmesh.ops.solidify(bm, geom=bm.faces[:], thickness=0.006)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(o.data); bm.free()
    _set_origin(o, g['pivot'])
    place(o, g['pivot'], parent)
    return _hide(o)


def build_upgrades(ctx):
    M, W, fus = ctx.M, ctx.wing, ctx.fus
    nodes = ctx.nodes
    U = {}
    single = ctx.cfg['engine'] == 'single'
    # ---------------- engine
    if single:
        U['up_engine_1_stacks'] = stacks(ctx, 'up_engine_1_stacks', 0.26, Z['exhaust'])
        sc = C.cylinder(_un(ctx, 'scoopbody'), ctx.c, (0, -0.6, -3.35), (0, -0.6, -2.55), 0.19, seg=20, zone=Z['paint'],
                        mats=[M['Upgrades']])
        sc.data.transform(_scale_about((0, -0.6, -2.95), (1, 0.55, 1)))
        mouth = C.cylinder(_un(ctx, 'scoopmouth'), ctx.c, (0, -0.6, -3.352), (0, -0.6, -3.30), 0.16, seg=20, zone=Z['cavity'],
                           mats=[M['Upgrades']])
        mouth.data.transform(_scale_about((0, -0.6, -2.95), (1, 0.55, 1)))
        o = C.join([sc, mouth], _un(ctx, 'up_engine_2_scoop'))
        _set_origin(o, (0, -0.6, -2.95)); place(o, (0, -0.6, -2.95), ctx.root); U['up_engine_2_scoop'] = _hide(o)
        hub = np.array([0, -0.05, -3.86])
        for nm, zone in [('up_engine_2_spinner', Z['paint']), ('up_engine_4_spinner', Z['chrome']), ('up_engine_5_spinner', Z['gold'])]:
            U[nm] = _hide(spinner(ctx, nm, hub, -3.72, 0.31, 0.25, ctx.root, mat='Upgrades', zone=zone))
        U['up_eff_5_spinner'] = _hide(spinner(ctx, 'up_eff_5_spinner', hub, -3.72, 0.48, 0.25, ctx.root, mat='Upgrades', zone=Z['chrome']))
        # louvres: slats on both sides of the cowl
        parts = []
        for s in (-1, 1):
            for k in range(4):
                y = -0.1 + k * 0.075
                x = float(fus.x_at(np.array([-2.62]), np.array([y]))[0])
                parts.append(C.box(_un(ctx, f'louv{s}{k}'), ctx.c, (0.026, 0.028, 0.36), at=(s * (x + 0.004), y, -2.62), bevel=0.006,
                                   seg=1, zone=Z['dark'], mats=[M['Upgrades']], rot=_rz(s * 0.5)))
        o = C.join(parts, _un(ctx, 'up_engine_3_louvres'))
        _set_origin(o, (0, 0, -2.62)); place(o, (0, 0, -2.62), ctx.root); U['up_engine_3_louvres'] = _hide(o)
        U['up_engine_4_stacks'] = stacks(ctx, 'up_engine_4_stacks', 0.42, Z['chrome'])
        # gold nose band: a sleeve round the front of the cowl
        zs = np.linspace(-3.72, -3.32, 7)
        s = np.linspace(0, 1, 49)[:-1]
        G = np.stack([fus.point(s, np.full(len(s), z), 0.007) for z in zs], 0)
        o = grid_mesh(_un(ctx, 'up_engine_5_band'), G, ctx.c, cv=True, zone=Z['gold'], mats=[M['Upgrades']])
        _fix_normals(o, lambda p: np.array([0, -0.08, p[2]]))
        _set_origin(o, (0, -0.08, -3.52)); place(o, (0, -0.08, -3.52), ctx.root); U['up_engine_5_band'] = _hide(o)
    else:
        # the twin: stacks and louvres on each nacelle
        parts = []
        for sd in (-1, 1):
            for k in (0, 1):
                p0 = np.array([sd * 2.05 + (k - 0.5) * 0.28, 0.32, -1.55])
                d = np.array([(k - 0.5) * 0.4, -0.8, 0.5]); d /= np.linalg.norm(d)
                parts.append(C.cylinder(_un(ctx, f'tst{sd}{k}'), ctx.c, p0, p0 + d * 0.2, 0.035, seg=10, zone=Z['exhaust'], mats=[M['Upgrades']]))
        o = C.join(parts, _un(ctx, 'up_engine_1_stacks'))
        _set_origin(o, (0, 0.3, -1.5)); place(o, (0, 0.3, -1.5), ctx.root); U['up_engine_1_stacks'] = _hide(o)
        for tag, sd in (('L', -1), ('R', 1)):
            hub = np.array([sd * 2.05, 0.5, -2.32])
            for nm, zone in [('up_engine_2_spinner', Z['paint']), ('up_engine_4_spinner', Z['chrome']), ('up_engine_5_spinner', Z['gold'])]:
                U[nm + tag] = _hide(spinner(ctx, nm + tag, hub, -2.20, 0.25, 0.18, ctx.root, mat='Upgrades', zone=zone))
            U['up_eff_5_spinner' + tag] = _hide(spinner(ctx, 'up_eff_5_spinner' + tag, hub, -2.20, 0.39, 0.18, ctx.root, mat='Upgrades',
                                                        zone=Z['chrome']))
    # ---------------- fuel
    tip_x = W.Xt + 0.15
    for side, tag in ((-1, 'L'), (1, 'R')):
        at = (side * tip_x, float(W.y(W.Xt)) + 0.0, -0.55)
        U[f'up_tank_1_tiptank{tag}'] = tank(ctx, f'up_tank_1_tiptank{tag}', at, 0.2 * 0.68, 1.9 * 0.68, Z['paint'])
        U[f'up_tank_2_tiptank{tag}'] = tank(ctx, f'up_tank_2_tiptank{tag}', at, 0.2, 1.9, Z['paint'])
        U[f'up_tank_3_tiptank{tag}'] = tank(ctx, f'up_tank_3_tiptank{tag}', at, 0.2, 1.9, Z['gold'])
        for lv, zone in ((4, Z['paint_white']), (5, Z['gold'])):
            X = side * 3.05 * W.k
            u = (-0.45 - W.le(X)) / W.chord(X)
            yb = float(W.bottom(X, u))
            at = (X, yb - 0.30, -0.45)
            o = tank(ctx, f'up_tank_{lv}_droptank{tag}', at, 0.2, 2.0, zone)
            py = C.box(_un(ctx, f'pylon{lv}{tag}'), ctx.c, (0.05, 0.2, 0.7), at=(X, yb - 0.1, -0.45), bevel=0.015, seg=2, zone=zone,
                       mats=[M['Upgrades']])
            o2 = C.join([o, py], _un(ctx, f'up_tank_{lv}_droptank{tag}'))
            U[f'up_tank_{lv}_droptank{tag}'] = _hide(o2)
    # ---------------- wings: tip extensions per level, cuffs, VGs, fences, bigger flaps, stripes
    for lv in (1, 2, 3, 4):
        X1 = W.Xt * (1 + SPAN_STEP * lv)
        for side, tag in ((-1, 'L'), (1, 'R')):
            U[f'up_wing_{lv}_tip{tag}'] = wing_ext(ctx, f'up_wing_{lv}_tip{tag}', side, X1, red=True)
    # leading-edge cuffs (outer wing)
    parts = []
    rg = ring(18, W.th, 0.02)
    us, ycs, yts, w = rg
    keep = us < 0.16
    for side in (-1, 1):
        Xs = np.linspace(W.Xb, W.Xt - W.tipc - 0.04, 10)
        le = W.le(Xs); ch = W.chord(Xs); yy = W.y(Xs)
        P, Q = section_grid(side * Xs, le - 0.004, ch, yy, np.ones(len(Xs)), (us[keep], ycs[keep], yts[keep] + np.sign(yts[keep]) * 0.004 / ch.min(), w[keep]))
        if side < 0:
            P = P[::-1].copy()
        o = grid_mesh(_un(ctx, f'cuff{side}'), P, ctx.c, zone=Z['alu'], mats=[M['Upgrades']], flip=side < 0)
        _fix_normals(o, lambda p: np.array([p[0], float(W.y(p[0])) + 0.03, float(W.le(p[0])) + 0.3]))
        parts.append(o)
    o = C.join(parts, _un(ctx, 'up_wing_1_cuffs'))
    _set_origin(o, (0, 0.8, -1.2)); place(o, (0, 0.8, -1.2), ctx.root); U['up_wing_1_cuffs'] = _hide(o)
    # vortex generators
    parts = []
    k = 0
    for side in (-1, 1):
        X = 1.0
        while X < 4.35 * W.k:
            Xs = side * X
            u = 0.1
            z = float(W.z_at(Xs, u)); y = float(W.top(Xs, u))
            a = (0.3 if k % 2 else -0.3)
            parts.append(C.box(_un(ctx, f'vg{k}'), ctx.c, (0.004, 0.022, 0.05), at=(Xs, y + 0.009, z), zone=Z['alu'], mats=[M['Upgrades']],
                               rot=_ry(a)))
            k += 1
            X += 0.26
    o = C.join(parts, _un(ctx, 'up_wing_2_vgs'))
    _set_origin(o, (0, 0.85, -1.1)); place(o, (0, 0.85, -1.1), ctx.root); U['up_wing_2_vgs'] = _hide(o)
    # fences
    parts = []
    for side in (-1, 1):
        X = side * 2.95 * W.k
        uu = np.array([0.01, 0.05, 0.12, 0.22, 0.35, 0.5, 0.65])
        top = W.top(X, uu); z = W.z_at(X, uu)
        poly = [(z[i], top[i] - 0.01) for i in range(len(uu))] + [(z[i], top[i] + 0.07 * min(1, uu[i] * 8)) for i in range(len(uu))[::-1]]
        from sr_details import plate
        parts.append(plate(ctx, f'fence{side}', poly, X, 0.012, zone=Z['paint_white'], mat='Upgrades', parent=ctx.root, bevel=0.002))
    o = C.join(parts, _un(ctx, 'up_wing_3_fences'))
    _set_origin(o, (0, 0.9, -0.8)); place(o, (0, 0.9, -0.8), ctx.root); U['up_wing_3_fences'] = _hide(o)
    # bigger flaps: a trailing-edge extension strip riding on each flap (child of the flap so it moves with it)
    f0, f1, fc = W.flap
    from sr_wing import surface_panel
    for side, tag in ((-1, 'L'), (1, 'R')):
        fl = nodes[f'Flap{tag}']
        hz = W.flap_hz
        hy = float(W.y(side * (f0 + f1) / 2)) - 0.022
        o = surface_panel(ctx, f'up_wing_3_flap{tag}', side * (f0 - 0.05), side * (f1 + 0.18), (side * (f0 + f1) / 2, hy, hz), fc * 1.3,
                          0.12, 0.02, nose=-0.02, parent=fl, mat='Upgrades', Q=False,
                          dihedral=lambda xs, hy=hy: 0.022 * np.abs(xs) + 0.72 - 0.022 - hy - 0.004)
        o.data.materials.clear(); o.data.materials.append(__import__('bpy').data.materials[M['Upgrades']])
        U[f'up_wing_3_flap{tag}'] = _hide(o)
    # gold stripes on the outer wing tops
    parts = []
    for side in (-1, 1):
        Xs = np.linspace(3.5 * W.k, 3.8 * W.k, 4) * side
        uu = np.linspace(0.02, 0.97, 16)
        G = np.zeros((len(Xs), len(uu), 3))
        for i, X in enumerate(Xs):
            G[i, :, 0] = X; G[i, :, 1] = W.top(X, uu) + 0.0012; G[i, :, 2] = W.z_at(X, uu)
        if side < 0:
            G = G[::-1].copy()
        o = grid_mesh(_un(ctx, f'stripe{side}'), G, ctx.c, zone=Z['gold'], mats=[M['Upgrades']], flip=side > 0)
        _fix_normals(o, lambda p: np.array([p[0], p[1] - 0.1, p[2]]))
        parts.append(o)
    o = C.join(parts, _un(ctx, 'up_wing_4_stripes'))
    _set_origin(o, (0, 0.85, -0.5)); place(o, (0, 0.85, -0.5), ctx.root); U['up_wing_4_stripes'] = _hide(o)
    # ---------------- gear
    k1 = 1.15
    for tag in ('L', 'R', 'N'):
        g = ctx.gear[tag]
        gn = nodes['Gear' + tag]
        wn = nodes['Wheel' + tag]
        # gold hub caps (children of the wheel: they spin with it)
        R = g['R']
        hub_parts = []
        for sd in (-1, 1):
            cx = g['axle'][0] + sd * g['W'] / 2 * 0.95
            hub_parts.append(lathe(_un(ctx, f'hc{tag}{sd}'), [(0.0, 0.0), (R * 0.2, 0.0), (R * 0.19, 0.012), (R * 0.1, 0.026), (0.0, 0.03)],
                                   ctx.c, seg=18, axis_o=(cx, g['axle'][1], g['axle'][2]), axis_d=(sd, 0, 0), zone=Z['gold'],
                                   mats=[M['Upgrades']]))
        o = C.join(hub_parts, _un(ctx, f'up_gear_2_hub{tag}'))
        _set_origin(o, g['axle']); place(o, g['axle'], wn); U[f'up_gear_2_hub{tag}'] = _hide(o)
        for lv, zone in ((3, Z['paint']), (4, Z['chrome'])):
            U[f'up_gear_{lv}_spat{tag}'] = spat(ctx, f'up_gear_{lv}_spat{tag}', g, k1, zone, gn)
    # sturdier legs (level 2) and chrome legs (level 4), built for the 1.15x tyres those levels carry
    from sr_gear import main_leg, nose_leg
    import bpy
    for lv, zone in ((2, Z['paint_white']), (4, Z['chrome'])):
        for tag in ('L', 'R', 'N'):
            g = ctx.gear[tag]
            if tag == 'N':
                o, piv, axle = nose_leg(ctx, f'up_gear_{lv}_leg{tag}', g['R'] * k1, g['W'], thick=1.35, zone=zone)
            else:
                o, piv, axle = main_leg(ctx, f'up_gear_{lv}_leg{tag}', g['x'], g['z'], g['R'] * k1, g['W'] * k1, ctx.cfg['gear'],
                                        thick=1.45, zone=zone)
            place(o, piv, nodes['Gear' + tag])
            o.data.materials.clear(); o.data.materials.append(bpy.data.materials[M['Upgrades']])
            U[f'up_gear_{lv}_leg{tag}'] = _hide(o)
    # ---------------- cargo hold
    U['up_hold_1_pod'] = pod(ctx, 'up_hold_1_pod', 0.8, 0.72, False)
    U['up_hold_2_pod'] = pod(ctx, 'up_hold_2_pod', 1.0, 1.0, False)
    U['up_hold_4_pod'] = pod(ctx, 'up_hold_4_pod', 1.0, 1.15, True)
    parts = []
    for sd, (a, b) in ((1, (-0.42, 0.3)), (-1, (math.pi - 0.3, math.pi + 0.42))):
        zs = np.linspace(0.66, 1.32, 7)
        ss = np.linspace(0, 1, 10)
        G = []
        for z in zs:
            hw, hh, yc = [v[0] for v in fus.sec(np.array([z]))]
            th = a + (b - a) * ss
            from sr_fus import theta_of_s, s_of_theta
            sv = s_of_theta(th, np.full(len(th), hw / hh))
            G.append(fus.point(sv, np.full(len(sv), z), 0.008))
        G = np.array(G)
        o = grid_mesh(_un(ctx, f'door{sd}'), G, ctx.c, zone=Z['paint'], mats=[M['Upgrades']])
        _fix_normals(o, lambda p: np.array([0, 0.1, p[2]]))
        import bmesh
        bm = bmesh.new(); bm.from_mesh(o.data)
        bmesh.ops.solidify(bm, geom=bm.faces[:], thickness=0.006)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.to_mesh(o.data); bm.free()
        parts.append(o)
        # handle
        x = float(fus.x_at(np.array([1.2]), np.array([0.05]))[0]) * sd
        parts.append(C.box(_un(ctx, f'dh{sd}'), ctx.c, (0.02, 0.025, 0.12), at=(x + sd * 0.02, 0.05, 1.2), bevel=0.006, seg=1,
                           zone=Z['chrome'], mats=[M['Upgrades']]))
    o = C.join(parts, _un(ctx, 'up_hold_3_doors'))
    _set_origin(o, (0, 0.1, 1.0)); place(o, (0, 0.1, 1.0), ctx.root); U['up_hold_3_doors'] = _hide(o)
    ctx.upgrades = U
    return U


def _scale_about(c, s):
    from mathutils import Matrix, Vector
    cb = Vector(C.g2b(c).tolist())
    sb = (s[0], s[2], s[1])
    return Matrix.Translation(cb) @ Matrix.Diagonal((*sb, 1)) @ Matrix.Translation(-cb)


def _scale_local(s):
    from mathutils import Matrix
    return Matrix.Diagonal((s[0], s[2], s[1], 1))


def _rz(a):
    c, s = math.cos(a), math.sin(a)
    return np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]])


def _ry(a):
    c, s = math.cos(a), math.sin(a)
    return np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])
