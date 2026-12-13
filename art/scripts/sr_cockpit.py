# Sky Runner aircraft: the cockpit and cabin interior (game frame).
# Everything here is joined into the Cockpit node at export; PanelFace stays a separate child mesh.
import math
import numpy as np
import sr_common as C
import sr_fus as FU
from sr_common import make_mesh, place, empty, sweep, box, cylinder, lathe
from sr_build import Z

PANEL_C = np.array([0.0, 0.26, -1.92])    # model.js: the instrument face centre
# model.js draws the panel face 1.12 x 0.33; that pokes through the skin at the top corners, so the face here is
# 0.96 x 0.283 (same aspect) at the same centre and tilt
PANEL_W, PANEL_H, PANEL_TILT = 0.96, 0.283, -0.12
FLOOR_Y = -0.50
INSET = 0.035


def _ip(ctx, name):
    return ctx.n('cockpit.' + name)


def ibox(ctx, name, size, at, zone, bevel=0.01, seg=2, rot=None):
    return box(_ip(ctx, name), ctx.c, size, at=at, bevel=bevel, seg=seg, zone=zone, mats=[ctx.M['Interior']],
               parent=ctx.nodes['Cockpit'], rot=rot)


def rot_x(a):
    c, s = math.cos(a), math.sin(a)
    return np.array([[1, 0, 0], [0, c, -s], [0, s, c]])


def rot_y(a):
    c, s = math.cos(a), math.sin(a)
    return np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])


def build_cockpit(ctx):
    fus, M = ctx.fus, ctx.M
    nodes = ctx.nodes
    ck = empty(ctx.n('Cockpit'), ctx.c, at=(0, 0, 0), parent=ctx.root, size=0.3)
    nodes['Cockpit'] = ck
    za, zb = -2.30, 0.95
    twin = ctx.cfg['engine'] == 'twin'
    # ---------- lining: the skin inset by INSET, window openings with reveals, flat floor
    W = ctx.windows
    holes = [v for k, v in W.items()]
    V, F, sz, AB = FU.skin_domain(fus, holes, step=0.09, z0=za, z1=zb)
    V = fus.point(sz[:, 0], sz[:, 1], -INSET)
    # keep the headliner under the wing's lower surface and flatten the floor
    V[:, 1] = np.minimum(V[:, 1], 0.685)
    V[:, 1] = np.maximum(V[:, 1], FLOOR_Y)
    zone = []
    cen = np.array([V[list(f)].mean(0) for f in F])
    for c_ in cen:
        if c_[1] <= FLOOR_Y + 0.01:
            zone.append(Z['int_carpet'])
        elif c_[1] > 0.6:
            zone.append(Z['int_headliner'])
        else:
            zone.append(Z['int_plastic'])
    F = [tuple(reversed(f)) for f in F]       # facing into the cabin
    o = make_mesh(_ip(ctx, 'lining'), V, F, ctx.c, uv=AB, uv2=sz, zone=zone, mats=[M['Interior']], parent=ck, weld=1e-5)
    o.data.set_sharp_from_angle(angle=math.radians(40))
    # window reveals between the lining and the skin
    for k, (name, ol) in enumerate(W.items()):
        P = C.resample(FU.to_A(fus, ol), 0.03)
        szp = FU.from_A(fus, P)
        a = fus.point(szp[:, 0], szp[:, 1], -INSET)
        b = fus.point(szp[:, 0], szp[:, 1], -0.004)
        a[:, 1] = np.minimum(a[:, 1], 0.685)
        G = np.stack([a, b], 0)
        r = C.grid_mesh(_ip(ctx, f'reveal{k}'), G, ctx.c, cv=True, zone=Z['int_plastic'], mats=[M['Interior']], parent=ck)
        _recalc(r)
        _point_inward(r, fus)
    # firewall (front) and baggage bulkhead (back)
    for zz, nm, flip in [(za, 'firewall', False), (zb, 'bulkhead', True)]:
        s = np.linspace(0, 1, 49)[:-1]
        ringp = fus.point(s, np.full(len(s), zz), -INSET)
        ringp[:, 1] = np.clip(ringp[:, 1], FLOOR_Y, 0.685)
        cen_ = ringp.mean(0)
        Vb = np.concatenate([ringp, [cen_]], 0)
        n = len(ringp)
        Fb = [(i, (i + 1) % n, n) for i in range(n)]
        if flip:
            Fb = [tuple(reversed(f)) for f in Fb]
        make_mesh(_ip(ctx, nm), Vb, Fb, ctx.c, uv=Vb[:, :2], zone=Z['int_carpet'] if nm == 'firewall' else Z['int_fabric'],
                  mats=[M['Interior']], parent=ck)
    # ---------- instrument panel, bezel, glare shield, lower panel
    R = rot_x(PANEL_TILT)
    pw = 2 * float(fus.x_at(np.array([-1.92]), np.array([0.33]))[0]) - 2 * INSET - 0.02
    # panel body: a thick slab behind the face
    ibox(ctx, 'panel', (pw, PANEL_H + 0.05, 0.06), PANEL_C + R @ [0, 0, -0.032], Z['int_panel'], bevel=0.028, seg=2, rot=R)
    # bezel: a raised frame round the live instrument face
    bw = 0.018
    for nm, sx, sy, dx, dy in [('bz_t', PANEL_W + 2 * bw, bw, 0, PANEL_H / 2 + bw / 2), ('bz_b', PANEL_W + 2 * bw, bw, 0, -PANEL_H / 2 - bw / 2),
                               ('bz_l', bw, PANEL_H, -PANEL_W / 2 - bw / 2, 0), ('bz_r', bw, PANEL_H, PANEL_W / 2 + bw / 2, 0)]:
        ibox(ctx, nm, (sx, sy, 0.012), PANEL_C + R @ [dx, dy, 0.004], Z['int_glare'], bevel=0.003, seg=1, rot=R)
    # glare shield: a padded hood over the panel reaching forward to the windscreen
    gy = PANEL_C[1] + PANEL_H / 2 + 0.035
    xs = np.linspace(-pw / 2, pw / 2, 13)
    zs = np.array([-1.86, -1.875, -1.92, -1.98, -2.03, -2.07])
    hs = np.array([-0.035, -0.005, 0.012, 0.02, 0.012, -0.02])
    P = np.zeros((len(zs), len(xs), 3))
    for i, (z, h) in enumerate(zip(zs, hs)):
        # keep the hood inside the skin (it must not poke out under the windscreen)
        hw_, hh_, yc_ = [float(v[0]) for v in fus.sec(np.array([z]))]
        xr = xs * min(1.0, (hw_ - 0.04) / (pw / 2))
        ytop = yc_ + hh_ * np.clip(1 - np.abs(xr / hw_) ** 2.7, 0, 1) ** (1 / 2.7) - 0.035
        P[i, :, 0] = xr
        P[i, :, 1] = np.minimum(gy + h + 0.03 * (1 - (xs / (pw / 2)) ** 2), ytop)
        P[i, :, 2] = z
    gs = C.grid_mesh(_ip(ctx, 'glareshield'), P, ctx.c, zone=Z['int_glare'], mats=[M['Interior']], parent=ck)
    _recalc(gs)
    _solidify(gs, 0.012)
    # lower panel below the face (switches, breakers) and the centre console
    ibox(ctx, 'lowerpanel', (pw - 0.04, 0.2, 0.05), (0, -0.02, -1.95), Z['int_panel'], bevel=0.008, seg=1)
    ibox(ctx, 'console', (0.2, 0.36, 0.22), (0, -0.30, -1.86), Z['int_plastic'], bevel=0.02, seg=2)
    # switch row and breaker buttons on the lower panel
    for k in range(9):
        x = -0.48 + k * 0.045
        cylinder(_ip(ctx, f'sw{k}'), ctx.c, (x, -0.02, -1.925), (x, -0.02, -1.895), 0.005, seg=6, zone=Z['int_metal'],
                 mats=[M['Interior']], parent=ck)
    for k in range(8):
        x = 0.22 + k * 0.035
        cylinder(_ip(ctx, f'cb{k}'), ctx.c, (x, -0.06, -1.925), (x, -0.06, -1.912), 0.008, seg=8, zone=Z['int_knob'],
                 mats=[M['Interior']], parent=ck)
    # engine controls: push-pull knobs (single) or a lever quadrant (twin)
    if not twin:
        for k, (x, zone, kind) in enumerate([(0.0, Z['int_knob'], 'round'), (0.07, Z['lens_red'], 'ribbed'), (-0.07, Z['int_metal'], 'square')]):
            cylinder(_ip(ctx, f'plunger{k}'), ctx.c, (x, -0.075, -1.925), (x, -0.075, -1.84), 0.0065, seg=8, zone=Z['int_metal'],
                     mats=[M['Interior']], parent=ck)
            lathe(_ip(ctx, f'knob{k}'), [(0.0, 0.0), (0.016, 0.0), (0.019, 0.012), (0.017, 0.03), (0.0, 0.034)], ctx.c, seg=12,
                  axis_o=(x, -0.075, -1.84), axis_d=(0, 0, 1), zone=zone, mats=[M['Interior']], parent=ck)
    else:
        for k, (x, zone) in enumerate([(-0.05, Z['int_knob']), (-0.02, Z['int_knob']), (0.02, Z['int_metal']), (0.05, Z['int_metal']),
                                       (0.08, Z['lens_red']), (0.11, Z['lens_red'])]):
            p0 = np.array([x, -0.14, -1.80]); p1 = np.array([x, -0.02, -1.74])
            cylinder(_ip(ctx, f'lever{k}'), ctx.c, p0, p1, 0.006, seg=6, zone=Z['int_metal'], mats=[M['Interior']], parent=ck)
            ibox(ctx, f'lknob{k}', (0.022, 0.03, 0.04), p1, zone, bevel=0.006, seg=1)
    # ---------- yokes
    for sd in (-1, 1):
        x = sd * 0.29
        y = 0.03
        cylinder(_ip(ctx, f'yshaft{sd}'), ctx.c, (x, y, -1.93), (x, y, -1.66), 0.013, seg=10, zone=Z['chrome'], mats=[M['Interior']],
                 parent=ck)
        cylinder(_ip(ctx, f'ycollar{sd}'), ctx.c, (x, y, -1.935), (x, y, -1.905), 0.026, seg=12, bevel=0.004, zone=Z['int_glare'],
                 mats=[M['Interior']], parent=ck)
        # ram's-horn yoke: hub and two grips
        ibox(ctx, f'yhub{sd}', (0.09, 0.05, 0.04), (x, y, -1.65), Z['int_knob'], bevel=0.012, seg=2)
        for g in (-1, 1):
            path = [np.array([x + g * 0.03, y + 0.005, -1.65]), np.array([x + g * 0.10, y + 0.0, -1.645]), np.array([x + g * 0.145, y - 0.01, -1.64]),
                    np.array([x + g * 0.16, y + 0.04, -1.64]), np.array([x + g * 0.158, y + 0.085, -1.643])]
            sweep(_ip(ctx, f'ygrip{sd}{g}'), path, ctx.c, rad_fn=lambda t: (0.017 + 0.003 * math.sin(math.pi * t), 0.017),
                  seg=10, zone=Z['int_knob'], mats=[M['Interior']], parent=ck)
    # ---------- rudder pedals
    for sd in (-1, 1):
        for p in (-1, 1):
            x = sd * 0.29 + p * 0.085
            ibox(ctx, f'pedal{sd}{p}', (0.07, 0.13, 0.02), (x, -0.36, -2.13), Z['int_metal'], bevel=0.004, seg=1, rot=rot_x(-0.55))
            cylinder(_ip(ctx, f'pedalarm{sd}{p}'), ctx.c, (x, -0.30, -2.16), (x, -0.08, -2.24), 0.008, seg=6, zone=Z['int_metal'],
                     mats=[M['Interior']], parent=ck)
    # ---------- seats
    seats = [(-0.29, -1.20, 'front'), (0.29, -1.20, 'front'), (-0.27, -0.05, 'rear'), (0.27, -0.05, 'rear')]
    for k, (x, z, kind) in enumerate(seats):
        seat(ctx, f'seat{k}', x, z, kind)
    # ---------- centre floor: fuel selector, trim wheel, flap lever
    ibox(ctx, 'tunnel', (0.12, 0.08, 0.85), (0, FLOOR_Y + 0.04, -1.25), Z['int_plastic'], bevel=0.02, seg=2)
    lathe(_ip(ctx, 'fuelsel'), [(0.0, 0.0), (0.05, 0.0), (0.05, 0.008), (0.0, 0.008)], ctx.c, seg=16, axis_o=(0, FLOOR_Y + 0.08, -1.0),
          axis_d=(0, 1, 0), zone=Z['int_metal'], mats=[M['Interior']], parent=ck)
    ibox(ctx, 'fuelselh', (0.016, 0.025, 0.09), (0, FLOOR_Y + 0.1, -1.0), Z['lens_red'], bevel=0.005, seg=1)
    lathe(_ip(ctx, 'trimwheel'), [(0.0, -0.012), (0.075, -0.012), (0.08, 0.0), (0.075, 0.012), (0.0, 0.012)], ctx.c, seg=20,
          axis_o=(0.0, FLOOR_Y + 0.11, -1.42), axis_d=(1, 0, 0), zone=Z['int_knob'], mats=[M['Interior']], parent=ck)
    sweep(_ip(ctx, 'flaplever'), [np.array([0, FLOOR_Y + 0.08, -1.2]), np.array([0, FLOOR_Y + 0.2, -1.15]), np.array([0, FLOOR_Y + 0.33, -1.02])],
          ctx.c, radius=0.011, seg=8, zone=Z['int_metal'], mats=[M['Interior']], parent=ck)
    cylinder(_ip(ctx, 'flapgrip'), ctx.c, (0, FLOOR_Y + 0.31, -1.04), (0, FLOOR_Y + 0.40, -0.95), 0.017, seg=10, bevel=0.005,
             zone=Z['int_knob'], mats=[M['Interior']], parent=ck)
    # ---------- compass, sun visors, door armrests, air vents
    # wet compass on the windscreen centre post, its card facing the pilot
    lathe(_ip(ctx, 'compass'), [(0.0, 0.0), (0.024, 0.0), (0.026, 0.012), (0.025, 0.03), (0.021, 0.036), (0.0, 0.036)], ctx.c,
          seg=14, axis_o=(0, 0.612, -1.60), axis_d=(0, 0, 1), zone=Z['int_glare'], mats=[M['Interior']], parent=ck)
    ibox(ctx, 'compassface', (0.03, 0.018, 0.003), (0, 0.612, -1.563), Z['int_plastic'], bevel=0.001, seg=1)
    for sd in (-1, 1):
        ibox(ctx, f'visor{sd}', (0.3, 0.008, 0.16), (sd * 0.27, 0.625, -1.47), Z['int_glare'], bevel=0.003, seg=1, rot=rot_x(0.35))
        xw = float(fus.x_at(np.array([-0.95]), np.array([0.0]))[0]) - INSET - 0.035
        ibox(ctx, f'armrest{sd}', (0.06, 0.05, 0.42), (sd * xw, 0.0, -0.95), Z['int_plastic'], bevel=0.015, seg=2)
        ibox(ctx, f'doorpull{sd}', (0.02, 0.02, 0.1), (sd * (xw - 0.01), 0.1, -0.78), Z['int_metal'], bevel=0.005, seg=1)
        for z in (-1.3, 0.05):
            lathe(_ip(ctx, f'vent{sd}{z}'), [(0.0, 0.0), (0.028, 0.0), (0.026, 0.015), (0.0, 0.017)], ctx.c, seg=10,
                  axis_o=(sd * 0.3, 0.645, z), axis_d=(0, -1, 0), zone=Z['int_metal'], mats=[M['Interior']], parent=ck)
    # dome light
    lathe(_ip(ctx, 'domelight'), [(0.0, 0.0), (0.06, 0.0), (0.05, 0.012), (0.0, 0.015)], ctx.c, seg=14, axis_o=(0, 0.682, -0.6),
          axis_d=(0, -1, 0), zone=Z['lens_clear'], mats=[M['Interior']], parent=ck)
    # ---------- the live instrument face
    hw, hh = PANEL_W / 2, PANEL_H / 2
    Vp = np.array([[-hw, -hh, 0], [hw, -hh, 0], [hw, hh, 0], [-hw, hh, 0]]) @ R.T + PANEL_C + R @ [0, 0, 0.0015]
    pf = make_mesh(ctx.n('PanelFace'), Vp, [(0, 1, 2, 3)], ctx.c, uv=np.array([[0, 0], [1, 0], [1, 1], [0, 1]]),
                   zone=Z['int_screen'], mats=[M['PanelScreen']], origin=PANEL_C, parent=ck, smooth=False)
    nodes['PanelFace'] = pf


def seat(ctx, name, x, z, kind):
    """a padded seat: cushion and back with rounded edges, frame and rails; facing forward (-z)"""
    front = kind == 'front'
    w = 0.46 if front else 0.48
    cy = -0.24 if front else -0.25
    ck = ctx.nodes['Cockpit']
    # cushion: slightly raked
    ibox(ctx, name + '_cush', (w, 0.10, 0.46), (x, cy, z - 0.02), Z['int_leather'], bevel=0.035, seg=3, rot=rot_x(0.08))
    # back: reclined 14 degrees, with a headrest on the front seats
    rb = rot_x(-0.24)
    bz = z + 0.24
    back_c = np.array([x, cy + 0.33, bz + 0.07])
    ibox(ctx, name + '_back', (w, 0.58, 0.11), back_c, Z['int_leather'], bevel=0.035, seg=3, rot=rb)
    if front:
        ibox(ctx, name + '_head', (0.26, 0.15, 0.09), back_c + rb @ [0, 0.38, 0.0], Z['int_leather'], bevel=0.03, seg=3, rot=rb)
        # seat frame, legs and rails
        for sx in (-1, 1):
            cylinder(_ip(ctx, f'{name}_leg{sx}f'), ctx.c, (x + sx * (w / 2 - 0.05), cy - 0.05, z - 0.18),
                     (x + sx * (w / 2 - 0.05), FLOOR_Y + 0.02, z - 0.2), 0.011, seg=6, zone=Z['int_metal'],
                     mats=[ctx.M['Interior']], parent=ck)
            cylinder(_ip(ctx, f'{name}_leg{sx}b'), ctx.c, (x + sx * (w / 2 - 0.05), cy - 0.05, z + 0.17),
                     (x + sx * (w / 2 - 0.05), FLOOR_Y + 0.02, z + 0.18), 0.011, seg=6, zone=Z['int_metal'],
                     mats=[ctx.M['Interior']], parent=ck)
            ibox(ctx, f'{name}_rail{sx}', (0.03, 0.02, 0.75), (x + sx * (w / 2 - 0.05), FLOOR_Y + 0.01, z), Z['int_metal'],
                 bevel=0.004, seg=1)
        # lap belt across the cushion and shoulder harness down the back
        ibox(ctx, name + '_belt', (w - 0.06, 0.006, 0.05), (x, cy + 0.055, z + 0.05), Z['int_belt'], bevel=0.002, seg=1)
        path = [back_c + rb @ [w / 2 - 0.12, 0.3, -0.058], back_c + rb @ [0.0, 0.0, -0.058], np.array([x - (w / 2 - 0.12) * 0.3, cy + 0.06, z + 0.06])]
        sweep(_ip(ctx, name + '_harness'), np.array(path), ctx.c, rad_fn=lambda t: (0.024, 0.003), up=(0, 0, 1), seg=6,
              zone=Z['int_belt'], mats=[ctx.M['Interior']], parent=ck)
    else:
        ibox(ctx, name + '_base', (w, 0.18, 0.4), (x, FLOOR_Y + 0.09, z), Z['int_plastic'], bevel=0.02, seg=1)


def _recalc(o):
    import bmesh
    bm = bmesh.new(); bm.from_mesh(o.data)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(o.data); bm.free()


def _point_inward(o, fus):
    """window reveals: faces should face the cabin centre line"""
    import bmesh
    from mathutils import Vector
    bm = bmesh.new(); bm.from_mesh(o.data); bm.normal_update()
    bad = 0
    for f in bm.faces:
        c = f.calc_center_median()
        if f.normal.dot(Vector((-c.x, 0, -(c.z - 0.1)))) < 0:
            bad += 1
    if bad > len(bm.faces) / 2:
        bmesh.ops.reverse_faces(bm, faces=bm.faces)
    bm.to_mesh(o.data); bm.free()


def _solidify(o, t):
    import bmesh
    bm = bmesh.new(); bm.from_mesh(o.data)
    bmesh.ops.solidify(bm, geom=bm.faces[:], thickness=t)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(o.data); bm.free()
