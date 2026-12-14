# Sky Runner environment: settlements: five houses, a chapel, a shop, a jetty, a lighthouse and fishing-village
# props (outrigger canoe, net rack, drums). Building fronts face Blender -Y (game +Z). Origins at ground level;
# the jetty's origin is at its shore end on the waterline.
import bpy, math
import numpy as np
from mathutils import Vector
import env_common as C
import env_mats as Mt
import env_asset as A
import env_arch as AR

CAT = 'village'


def lib(name, keys, **over):
    M = Mt.lib(name, keys)
    for k, kw in over.items():
        M[k] = Mt.pmat(f'{name}.{k}', **dict(Mt.LIB[k], **kw))
    return M, {k: i for i, k in enumerate(M)}


def gable_roof(mb, W, D, z_eave, pitch_deg, ov, mi, ridge_mi=None, along='X', thick=0.05):
    """two roof planes meeting at a ridge along X (or Y), resting on the wall plate at z_eave, with an overhang ov;
    returns the ridge height above z_eave"""
    p = math.radians(pitch_deg)
    t = math.tan(p)
    if along == 'X':
        half = D / 2 + ov
        L = half / math.cos(p)
        zc = z_eave - ov * t + half * t / 2
        for s in (-1, 1):
            mb.box((W + 2 * ov, L, thick), at=(0, s * half / 2, zc + thick / 2), rot=(-s * p, 0, 0), mi=mi)
        if ridge_mi is not None:
            mb.box((W + 2 * ov + 0.05, 0.22, 0.08), at=(0, 0, z_eave + D / 2 * t + thick + 0.02), mi=ridge_mi)
        return D / 2 * t
    half = W / 2 + ov
    L = half / math.cos(p)
    zc = z_eave - ov * t + half * t / 2
    for s in (-1, 1):
        mb.box((L, D + 2 * ov, thick), at=(s * half / 2, 0, zc + thick / 2), rot=(0, s * p, 0), mi=mi)
    if ridge_mi is not None:
        mb.box((0.22, D + 2 * ov + 0.05, 0.08), at=(0, 0, z_eave + W / 2 * t + thick + 0.02), mi=ridge_mi)
    return W / 2 * t


def gables(mb, W, D, z0, h, mi, along='X'):
    bm = mb.bm
    if along == 'X':
        for s in (-1, 1):
            vs = [bm.verts.new((s * W / 2, -D / 2, z0)), bm.verts.new((s * W / 2, D / 2, z0)), bm.verts.new((s * W / 2, 0, z0 + h))]
            f = bm.faces.new(vs if s > 0 else vs[::-1]); f.material_index = mi
    else:
        for s in (-1, 1):
            vs = [bm.verts.new((-W / 2, s * D / 2, z0)), bm.verts.new((W / 2, s * D / 2, z0)), bm.verts.new((0, s * D / 2, z0 + h))]
            f = bm.faces.new(vs[::-1] if s > 0 else vs); f.material_index = mi


def window(mb, x, y, z, w, h, I, frame='paint_white', face='Y', shutters=None):
    if face == 'Y':
        s = 1 if y > 0 else -1
        mb.box((w, 0.06, h), at=(x, y + s * 0.02, z), mi=I['glass'])
        mb.box((w + 0.16, 0.1, 0.08), at=(x, y + s * 0.04, z - h / 2 - 0.04), mi=I[frame])
        mb.box((w + 0.12, 0.08, 0.06), at=(x, y + s * 0.03, z + h / 2 + 0.03), mi=I[frame])
        if shutters:
            for k in (-1, 1):
                mb.box((w / 2, 0.05, h + 0.05), at=(x + k * (w * 0.75 + 0.03), y + s * 0.05, z), mi=I[shutters])
    else:
        s = 1 if x > 0 else -1
        mb.box((0.06, w, h), at=(x + s * 0.02, y, z), mi=I['glass'])
        mb.box((0.1, w + 0.16, 0.08), at=(x + s * 0.04, y, z - h / 2 - 0.04), mi=I[frame])
        if shutters:
            for k in (-1, 1):
                mb.box((0.05, w / 2, h + 0.05), at=(x + s * 0.05, y + k * (w * 0.75 + 0.03), z), mi=I[shutters])


def house_stilt():
    """a plank house on log stilts: thick thatched roof carried out over a front veranda, railing, ladder"""
    name = 'house_stilt'
    c, root = C.asset(name, CAT)
    mats_, I = mats(name, {
        'wall': ('plank_green', dict(col='#7c8f6c', pattern='vplanks', axis='X', board=0.2, wear=0.35, wear_col='#6f6656', streak=0.3, splash=0.0)),
        'trim': ('wood_dark', dict(col='#5a4a38')),
        'glass': ('glass', {}),
        'leaf': ('wood_dark', dict(col='#6b5a44', pattern='vplanks', axis='X', board=0.14)),
        'thatch': ('THATCH', dict(axis='X')),
        'ridge': ('THATCH', dict(axis='Y')),
        'post': ('wood_post', dict(col='#6e6250', splash=1.0)),
        'deck': ('wood_deck', dict(axis='X', board=0.14, splash=0.0, wear=0.0)),
        'dark': ('paint_black', {}),
    })
    W, D, FH, WH = 6.0, 4.6, 1.9, 2.4
    VD = 1.6
    ze = FH + WH
    mb = C.MB(); mbR = C.MB()
    rng = np.random.default_rng(3)
    for x in np.linspace(-W / 2 + 0.15, W / 2 - 0.15, 4):
        for y in (-D / 2 - VD + 0.1, -D / 2 + 0.1, 0.0, D / 2 - 0.1):
            mb.cyl(0.1, 0.085, FH + 0.35, at=(x + rng.normal(0, 0.02), y, -0.3), rot=(rng.normal(0, 0.02), rng.normal(0, 0.02), 0), seg=7, mi=I['post'])
    for y in (-D / 2 + 0.1, D / 2 - 0.1):          # cross braces
        for s_ in (-1, 1):
            mb.box((W / 3 * 1.2, 0.06, 0.08), at=(s_ * W / 3, y, FH * 0.5), rot=(0, s_ * 0.45, 0), mi=I['post'])
    for y in (-D / 2 - VD + 0.1, -D / 2 + 0.1, D / 2 - 0.1):
        mb.box((W + 0.3, 0.14, 0.18), at=(0, y, FH - 0.17), mi=I['post'])
    mb.box((W + 0.2, D + VD + 0.1, 0.1), at=(0, -VD / 2, FH - 0.03), mi=I['deck'])
    F, R, B, L = rect_walls(W, D)
    win = dict(kind='win', z=FH + 0.85, w=0.9, h=0.85, frame=I['trim'], glass=I['glass'], sill_mi=I['trim'], trim=I['trim'], mullion=True, rev=0.06,
               shutters=None, hood=None)
    door = dict(kind='door', z=FH + 0.02, w=0.85, h=1.95, frame=I['trim'], leaf=I['leaf'], trim=I['trim'], handle=I['dark'], sill_mi=I['trim'], rev=0.06)
    AR.wall(mb, F, FH, ze + 0.06, I['wall'], [dict(win, u=1.3), dict(door, u=W / 2 + 0.3), dict(win, u=W - 1.1)], jamb=I['trim'])
    AR.wall(mb, R, FH, ze + 0.06, I['wall'], [dict(win, u=D / 2)], jamb=I['trim'])
    AR.wall(mb, B, FH, ze + 0.06, I['wall'], [dict(win, u=W / 2, w=1.2)], jamb=I['trim'])
    AR.wall(mb, L, FH, ze + 0.06, I['wall'], [], jamb=I['trim'])
    AR.corner_boards(mb, [(sx * (W / 2 + 0.03), sy * (D / 2 + 0.03)) for sx in (-1, 1) for sy in (-1, 1)], FH, ze + 0.06, I['post'], w=0.13)
    # thatched roof: thick sloped slabs over the house and veranda with a bundled ridge
    p = math.radians(34); t = math.tan(p)
    DD = D + VD; cy = -VD / 2; ov, ovg = 0.55, 0.45
    half = DD / 2 + ov
    zr = ze + DD / 2 * t + 0.1
    def zu(y):
        return zr - abs(y - cy) * t - 0.22
    zb = ze + 0.06
    for Wl, sgn in ((R, 1), (L, -1)):
        yat = lambda u: (u - D / 2) * sgn
        pts = [Wl.P(0, zb), Wl.P(D, zb)]
        if zu(yat(D)) > zb:
            pts.append(Wl.P(D, zu(yat(D))))
        pts.append(Wl.P(D / 2 + sgn * cy, zu(cy)))
        if zu(yat(0)) > zb:
            pts.append(Wl.P(0, zu(yat(0))))
        AR.face(mb.bm, pts, Wl.n, I['wall'])
    for s_ in (-1, 1):
        Lr = half / math.cos(p)
        zc = zr - half * t / 2
        mb.box((W + 2 * ovg, Lr + 0.1, 0.3), at=(0, cy + s_ * half / 2, zc - 0.05), rot=(-s_ * p, 0, 0), mi=I['thatch'])
        # a ragged second layer along the eave
        mb.box((W + 2 * ovg + 0.1, 0.9, 0.16), at=(0, cy + s_ * (half - 0.35), zr - (half - 0.35) * t + 0.08), rot=(-s_ * p * 1.1, 0, 0), mi=I['thatch'])
    # ragged tufts hanging from the eaves and the gable edges
    for s_ in (-1, 1):
        ye = cy + s_ * half; zeav = zr - half * t - 0.2
        for k, x in enumerate(np.arange(-W / 2 - ovg, W / 2 + ovg, 0.13)):
            L_ = 0.08 + 0.22 * rng.random()
            AR.face(mb.bm, [(x, ye + s_ * 0.02, zeav + 0.05), (x + 0.16, ye + s_ * 0.02, zeav + 0.05), (x + 0.08 + rng.normal(0, 0.03), ye + s_ * (0.06 + L_ * 0.3), zeav - L_)],
                    (0, s_, -0.2), I['thatch'])
    mb.cyl(0.22, 0.22, W + 2 * ovg + 0.2, at=(-W / 2 - ovg - 0.1, cy, zr + 0.08), rot=(0, math.pi / 2, 0), seg=8, mi=I['ridge'])
    for x in np.linspace(-W / 2 - ovg + 0.3, W / 2 + ovg - 0.3, 6):
        mb.box((0.06, 0.5, 0.5), at=(x, cy, zr + 0.06), rot=(math.pi / 4, 0, 0), mi=I['post'])
    # veranda posts, beam, railing and the ladder
    for x in np.linspace(-W / 2 + 0.15, W / 2 - 0.15, 4):
        mb.box((0.12, 0.12, ze - FH + 0.1), at=(x, -D / 2 - VD + 0.1, FH + (ze - FH + 0.1) / 2), mi=I['post'])
    mb.box((W + 0.3, 0.14, 0.16), at=(0, -D / 2 - VD + 0.1, ze + 0.05), mi=I['post'])
    AR.railing(mb, (-W / 2 + 0.15, -D / 2 - VD + 0.1), (0.5, -D / 2 - VD + 0.1), FH + 0.02, 0.85, I['post'], spacing=0.22, bal=0.04)
    AR.railing(mb, (1.5, -D / 2 - VD + 0.1), (W / 2 - 0.15, -D / 2 - VD + 0.1), FH + 0.02, 0.85, I['post'], spacing=0.22, bal=0.04)
    for s_ in (-1, 1):
        AR.railing(mb, (s_ * (W / 2 - 0.05), -D / 2 - VD + 0.1), (s_ * (W / 2 - 0.05), -D / 2), FH + 0.02, 0.85, I['post'], spacing=0.22, bal=0.04)
    for s_ in (-1, 1):
        mb.box((0.08, 0.08, 2.4), at=(1.0 + s_ * 0.3, -D / 2 - VD - 0.75, 0.95), rot=(0.45, 0, 0), mi=I['post'])
    for k in range(6):
        mb.box((0.6, 0.06, 0.05), at=(1.0, -D / 2 - VD - 1.2 + k * 0.17, 0.12 + k * 0.33), mi=I['post'])
    AR.face(mb.bm, [(-W / 2 - 0.1, -D / 2 - VD - 0.05, FH - 0.08), (W / 2 + 0.1, -D / 2 - VD - 0.05, FH - 0.08), (W / 2 + 0.1, D / 2 + 0.05, FH - 0.08),
                    (-W / 2 - 0.1, D / 2 + 0.05, FH - 0.08)], (0, 0, -1), I['deck'])
    root['kind'] = 'house'
    return finish_building(name, root, c, mb, mbR, mats_, 'House', 600)


def mats(name, spec):
    """spec: {role: (LIB key, overrides)} -> (materials in role order, {role: index});
    key 'ROOF' makes a roof-sheet material (env_mats.roofmat) from the overrides"""
    M = {}
    for role, (key, over) in spec.items():
        if key == 'ROOF':
            M[role] = Mt.roofmat(f'{name}.{role}', **over)
            continue
        if key == 'THATCH':
            M[role] = Mt.thatchmat(f'{name}.{role}', **over)
            continue
        kw = dict(Mt.LIB[key]); kw.update(over)
        M[role] = Mt.pmat(f'{name}.{role}', **kw)
    return list(M.values()), {k: i for i, k in enumerate(M)}


def rect_walls(W, D, cx=0.0, cy=0.0):
    """front (-Y), right (+X), back (+Y), left (-X) walls of a W x D plan, counter-clockwise"""
    a, b, c, d = (cx - W / 2, cy - D / 2), (cx + W / 2, cy - D / 2), (cx + W / 2, cy + D / 2), (cx - W / 2, cy + D / 2)
    return [AR.Wall(a, b), AR.Wall(b, c), AR.Wall(c, d), AR.Wall(d, a)]


def finish_building(name, root, c, mb, mbR, mats_, body_name, lod1, res=1024, drip=1.0, extra=(), cat=CAT, others=()):
    body = mb.obj(f'{name}.{body_name}', c, mats_, parent=root, sharp=40, recalc=False)
    parts = [body]
    if len(mbR.bm.faces):
        parts.append(mbR.obj(f'{name}._roof', c, mats_, parent=root, smooth=True, sharp=None, recalc=False))
    else:
        mbR.bm.free()
    parts += list(extra)
    if len(parts) > 1:
        body = C.join(parts, f'{name}.{body_name}')
    return A.finish(name, cat, [(name, [body] + list(others), res, dict(drip=drip))], lod1_target=lod1)


def cottage(name, wall, roof, trim, leaf, W=5.4, D=4.2, seed=1, tank_side=1, roof_rust=0.3, fade=0.2, wear=0.3):
    c, root = C.asset(name, CAT)
    mats_, I = mats(name, {
        'wall': (wall, dict(pattern='lap', axis='Z', board=0.17, streak=0.15, splash=0.8, wear=wear)),
        'trim': (trim, dict(pattern=None, wear=0.25, streak=0.1)),
        'glass': ('glass', {}),
        'leaf': (leaf, dict(pattern='vplanks', axis='X', board=0.12)),
        'roof': ('ROOF', dict(col=roof, rust=roof_rust, fade=fade, zeave=2.9, zridge=4.2)),
        'ridge': ('ROOF', dict(col=roof, rust=roof_rust, fade=fade, zeave=2.9, zridge=4.2)),
        'soffit': ('paint_white', dict(col='#cfcabd', grime=0.9, streak=0.0)),
        'fascia': (trim, dict(pattern=None, wear=0.3)),
        'gutter': ('steel_grey', dict(rust=0.3, metal=0.5)),
        'stump': ('blocks', dict(splash=1.0)),
        'bearer': ('wood_dark', dict(splash=0.6)),
        'tank': ('galv', dict(pattern='corrugate', axis='Z', period=0.068, depth=0.008, streak=0.5, rust=0.3)),
        'dark': ('paint_black', {}),
        'step': ('concrete', dict(pattern=None, splash=1.0)),
        'post': ('wood_post', {}),
    })
    WH, fl = 2.55, 0.6
    ze = fl + WH
    mb = C.MB(); mbR = C.MB()
    for x in np.linspace(-W / 2 + 0.15, W / 2 - 0.15, 3):
        for y in np.linspace(-D / 2 + 0.15, D / 2 - 0.15, 3):
            mb.box((0.3, 0.3, fl - 0.15), at=(x, y, (fl - 0.15) / 2), mi=I['stump'])
    mb.box((W + 0.06, D + 0.06, 0.22), at=(0, 0, fl - 0.08), mi=I['bearer'])
    AR.face(mb.bm, [(-W / 2, -D / 2, fl - 0.19), (W / 2, -D / 2, fl - 0.19), (W / 2, D / 2, fl - 0.19), (-W / 2, D / 2, fl - 0.19)], (0, 0, -1), I['bearer'])
    F, R, B, L = rect_walls(W, D)
    win = dict(kind='win', z=fl + 0.95, w=0.8, h=1.05, frame=I['trim'], glass=I['glass'], sill_mi=I['trim'], trim=I['trim'],
               shutters=I['leaf'], transom=0.62, mullion=False, rev=0.1)
    jal = dict(win, kind='jal', w=0.6, h=0.7, z=fl + 1.35, shutters=None)
    door = dict(kind='door', z=fl, w=0.86, h=2.05, frame=I['trim'], leaf=I['leaf'], trim=I['trim'], handle=I['dark'], sill_mi=I['trim'], rev=0.1)
    AR.wall(mb, F, fl - 0.05, ze + 0.07, I['wall'], [dict(win, u=1.05), dict(door, u=W / 2 + 0.2), dict(win, u=W - 1.05)], jamb=I['trim'])
    AR.wall(mb, R, fl - 0.05, ze + 0.07, I['wall'], [dict(win, u=D / 2)], jamb=I['trim'])
    AR.wall(mb, B, fl - 0.05, ze + 0.07, I['wall'], [dict(win, u=1.3, shutters=None), dict(jal, u=W - 1.2)], jamb=I['trim'])
    AR.wall(mb, L, fl - 0.05, ze + 0.07, I['wall'], [dict(win, u=D / 2 - 0.3)], jamb=I['trim'])
    p = 24
    t = math.tan(math.radians(p))
    for Wl in (R, L):
        AR.gable_face(mb, Wl, ze + 0.07, D / 2 * t, I['wall'])
        Wl.box(mb, Wl.L / 2, ze + 0.07 + D / 2 * t * 0.45, 0.02, 0.45, 0.04, 0.3, I['trim'])
        for k in range(4):
            Wl.box(mb, Wl.L / 2, ze + 0.07 + D / 2 * t * 0.45 - 0.11 + k * 0.075, 0.045, 0.4, 0.012, 0.05, I['dark'], rx=0.7)
    AR.corner_boards(mb, [(sx * (W / 2 + 0.02), sy * (D / 2 + 0.02)) for sx in (-1, 1) for sy in (-1, 1)], fl - 0.05, ze + 0.07, I['trim'])
    zr, zE, half = AR.roof_gable(mbR, mb, W, D, ze, p, I, ov=0.45, ovg=0.35, along='X')
    # front landing, steps and a hood on brackets over the door
    du = W / 2 + 0.2
    F.box(mb, du, fl - 0.08, 0.55, 1.5, 1.1, 0.16, I['step'])
    AR.steps(mb, F, du, 3, (fl - 0.16) / 3, 0.28, 1.2, I['step'], o0=1.1)
    F.box(mb, du, fl + 2.45, 0.42, 1.5, 0.95, 0.04, I['roof'], rx=-0.25)
    for s in (-1, 1):
        F.box(mb, du + s * 0.68, fl + 2.3, 0.35, 0.05, 0.7, 0.05, I['trim'], rx=0.6)
    # downpipes: front corner to the ground, back corner into the rain tank
    xs = tank_side * (W / 2 + 0.35 + 0.15)
    tz = AR.tank(mb, (tank_side * (W / 2 + 0.95), 0.9, 0.0), 0.62, 1.4, I['tank'], I['step'], stand_h=0.45)
    gy = half + 0.09; gz = zE - 0.18
    AR.downpipe(mb, [(-tank_side * (W / 2 + 0.2), -gy, gz), (-tank_side * (W / 2 + 0.2), -gy, gz - 0.25), (-tank_side * (W / 2 + 0.06), -D / 2 - 0.08, gz - 0.55),
                     (-tank_side * (W / 2 + 0.06), -D / 2 - 0.08, 0.25), (-tank_side * (W / 2 + 0.06), -D / 2 - 0.3, 0.06)], I['gutter'])
    AR.downpipe(mb, [(tank_side * (W / 2 + 0.2), gy, gz), (tank_side * (W / 2 + 0.2), gy, gz - 0.3), (tank_side * (W / 2 + 0.75), 1.3, tz + 0.5),
                     (tank_side * (W / 2 + 0.85), 1.0, tz + 0.12)], I['gutter'])
    root['kind'] = 'house'
    return finish_building(name, root, c, mb, mbR, mats_, 'House', 600)


def house_tin_cottage():
    return cottage('house_tin_cottage', 'plank_white', '#7e3326', 'plank_blue', 'plank_blue', roof_rust=0.3, fade=0.12)


def house_tin_cottage_b():
    return cottage('house_tin_cottage_b', 'plank_yellow', '#6f6a62', 'plank_green', 'plank_green', W=6.0, D=4.6, tank_side=-1, roof_rust=0.85, wear=0.2, fade=0.3)


def concrete_house(name, wall, roof, band, trim, two_storey=False, roof_rust=0.3):
    """a rendered concrete-block house on a slab: jalousie windows behind security bars, a porch (a balcony over it on
    the two-storey house), corrugated roof with gutters, a rain tank on a block stand, an AC unit"""
    c, root = C.asset(name, CAT)
    mats_, I = mats(name, {
        'wall': (wall, dict(streak=0.3, splash=1.0, var=0.1, nscale=1.0)),
        'band': ('plaster_white', dict(col=band, splash=1.0, streak=0.2)),
        'trim': ('paint_white', dict(col=trim, streak=0.1)),
        'glass': ('glass', {}),
        'blade': ('glass', dict(col='#2a3940', rough=0.08)),
        'leaf': ('plank_blue', dict(col='#4d6f86', pattern='vplanks', axis='X', board=0.12, wear=0.3)),
        'bars': ('steel_dark', dict(col='#2c2e2f', rust=0.35)),
        'roof': ('ROOF', dict(col=roof, rust=roof_rust, fade=0.25, zeave=3.0 if not two_storey else 6.0, zridge=4.5 if not two_storey else 7.5)),
        'ridge': ('ROOF', dict(col=roof, rust=roof_rust, fade=0.25)),
        'soffit': ('paint_white', dict(col='#cfcabd', grime=0.9)),
        'fascia': ('paint_white', dict(col=trim, wear=0.3)),
        'gutter': ('steel_grey', dict(col='#8e9293', rust=0.3, metal=0.5)),
        'slab': ('concrete', dict(pattern=None, splash=1.0, streak=0.3)),
        'tank': ('galv', dict(pattern='corrugate', axis='Z', period=0.068, depth=0.008, streak=0.5, rust=0.3)),
        'ac': ('paint_white', dict(col='#d9d7cf', streak=0.3)),
        'dark': ('paint_black', {}),
        'bracket': ('steel_grey', dict(rust=0.5)),
    })
    W, D, WH = 8.0, 6.5, 2.9
    fl = 0.3
    floors = 2 if two_storey else 1
    ze = fl + WH * floors
    mb = C.MB(); mbR = C.MB()
    PD = 1.8
    mb.box((W + 0.3, D + 0.3, fl), at=(0, 0, fl / 2), mi=I['slab'])
    mb.box((W - 1.0, PD, fl - 0.02), at=(0, -D / 2 - PD / 2, (fl - 0.02) / 2), mi=I['slab'])
    walls = rect_walls(W, D)
    F, R, B, L = walls
    jal = dict(kind='jal', w=1.2, h=1.15, frame=I['trim'], glass=I['glass'], blade=I['blade'], sill_mi=I['band'], trim=None, rev=0.14,
               bars=4, bar_mi=I['bars'])
    small = dict(jal, w=0.6, h=0.6, bars=3)
    door = dict(kind='door', w=0.95, h=2.1, frame=I['trim'], leaf=I['leaf'], handle=I['dark'], sill_mi=I['slab'], rev=0.14)
    for f in range(floors):
        z0 = fl + f * WH; zb = z0 + 0.95
        z1 = z0 + WH if f < floors - 1 else ze + 0.08
        fo = [dict(jal, u=1.4, z=zb), dict(jal, u=W - 1.4, z=zb)]
        if f == 0:
            fo.append(dict(door, u=W / 2, z=z0))
        else:
            fo.append(dict(door, u=W / 2, z=z0, w=0.9))
        AR.wall(mb, F, z0, z1, I['wall'], fo)
        AR.wall(mb, R, z0, z1, I['wall'], [dict(jal, u=1.6, z=zb), dict(small, u=D - 1.4, z=z0 + 1.45)])
        AR.wall(mb, B, z0, z1, I['wall'], [dict(jal, u=2.0, z=zb)] + ([dict(door, u=W - 1.5, z=z0)] if f == 0 else [dict(jal, u=W - 2.0, z=zb)]))
        AR.wall(mb, L, z0, z1, I['wall'], [dict(jal, u=D / 2, z=zb)])
    # a painted plinth band round the base, slightly proud
    for Wl in walls:
        segs = [(0.0, Wl.L)]
        if Wl is F:
            segs = [(0.0, W / 2 - 0.55), (W / 2 + 0.55, W)]
        if Wl is B:
            segs = [(0.0, W - 2.05), (W - 0.95, W)]
        for a0, a1 in segs:
            Wl.box(mb, (a0 + a1) / 2, fl + 0.3, 0.012, a1 - a0 + (0.03 if a0 == 0 or a1 == Wl.L else 0), 0.024, 0.6, I['band'])
    if two_storey:
        # floor band between storeys
        for Wl in walls:
            Wl.box(mb, Wl.L / 2, fl + WH, 0.02, Wl.L + 0.04, 0.04, 0.22, I['band'])
    p = 14
    t = math.tan(math.radians(p))
    for Wl in (R, L):
        AR.gable_face(mb, Wl, ze + 0.08, D / 2 * t, I['wall'])
        Wl.box(mb, Wl.L / 2, ze + 0.08 + D / 2 * t * 0.4, 0.03, 0.5, 0.06, 0.3, I['trim'])
    zr, zE, half = AR.roof_gable(mbR, mb, W, D, ze, p, I, ov=0.6, ovg=0.5, along='X', pitch=0.13)
    # porch: columns carrying a balcony (two-storey) or a skillion roof (single storey)
    ch = WH if two_storey else WH - 0.6
    for x in (-W / 2 + 0.75, W / 2 - 0.75):
        mb.box((0.25, 0.25, ch), at=(x, -D / 2 - PD + 0.2, fl + ch / 2), mi=I['wall'])
        mb.box((0.35, 0.35, 0.2), at=(x, -D / 2 - PD + 0.2, fl + 0.1), mi=I['band'])
    if two_storey:
        mb.box((W - 1.0, PD + 0.1, 0.2), at=(0, -D / 2 - PD / 2, fl + WH + 0.1), mi=I['slab'])
        AR.railing(mb, (-W / 2 + 0.55, -D / 2 - PD + 0.12), (W / 2 - 0.55, -D / 2 - PD + 0.12), fl + WH + 0.2, 0.95, I['trim'], spacing=0.16)
        for s_ in (-1, 1):
            AR.railing(mb, (s_ * (W / 2 - 0.55), -D / 2 - PD + 0.12), (s_ * (W / 2 - 0.55), -D / 2), fl + WH + 0.2, 0.95, I['trim'], spacing=0.16)
    else:
        AR.skillion(mbR, mb, -W / 2 + 0.4, W / 2 - 0.4, -D / 2, -D / 2 - PD - 0.3, fl + WH - 0.1, fl + WH - 0.45, I, pitch=0.13)
        mb.box((W - 1.2, 0.16, 0.18), at=(0, -D / 2 - PD + 0.2, fl + ch + 0.09), mi=I['trim'])
    AR.steps(mb, F, W / 2, 2, fl / 2, 0.3, 1.6, I['slab'], o0=PD)
    # rain tank on a block stand at the back corner, fed by a downpipe; an AC unit on the side wall
    tz = AR.tank(mb, (W / 2 + 1.0, D / 2 - 0.6, 0.0), 0.75, 1.7, I['tank'], I['slab'], stand_h=0.6)
    gy = half + 0.09; gz = zE - 0.18
    AR.downpipe(mb, [(W / 2 + 0.3, gy, gz), (W / 2 + 0.3, gy, gz - 0.3), (W / 2 + 0.9, D / 2 - 0.2, max(tz + 0.6, gz - 0.9)), (W / 2 + 1.0, D / 2 - 0.55, tz + 0.12)], I['gutter'])
    AR.downpipe(mb, [(-W / 2 - 0.3, -gy, gz), (-W / 2 - 0.3, -gy, gz - 0.25), (-W / 2 - 0.07, -D / 2 - 0.1, gz - 0.55), (-W / 2 - 0.07, -D / 2 - 0.1, 0.35),
                     (-W / 2 - 0.07, -D / 2 - 0.35, 0.32)], I['gutter'])
    AR.ac_unit(mb, L, D / 2 + 1.3, fl + 1.0, I)
    root['kind'] = 'house'
    return finish_building(name, root, c, mb, mbR, mats_, 'House', 650)


def house_concrete_a():
    return concrete_house('house_concrete_a', 'plaster_turq', '#3f5f78', '#5c6f6a', '#e3e0d6', roof_rust=0.35)


def house_concrete_b():
    return concrete_house('house_concrete_b', 'plaster_pink', '#4c6a50', '#8a6460', '#ece8de', two_storey=True, roof_rust=0.25)


def chapel():
    """a whitewashed chapel: buttressed nave with tall windows, steep corrugated roof, a bell tower with louvred
    belfry openings and a pyramid roof with a cross, double doors up a flight of steps"""
    name = 'chapel'
    c, root = C.asset(name, CAT)
    mats_, I = mats(name, {
        'wall': ('plaster_white', dict(col='#e2ded2', streak=0.5, splash=1.0, nscale=1.2, var=0.1)),
        'trim': ('paint_white', dict(col='#c9c3b2')),
        'glass': ('glass', dict(col='#1d2a30')),
        'frame': ('paint_blue', dict(col='#40627a', rough=0.5, wear=0.3)),
        'leaf': ('wood_dark', dict(col='#5a3c26', pattern='vplanks', axis='X', board=0.13, var=0.2)),
        'roof': ('ROOF', dict(col='#7e3326', rust=0.35, fade=0.15, axis='Y', zeave=4.5, zridge=8.0)),
        'ridge': ('ROOF', dict(col='#7e3326', rust=0.3, fade=0.15, axis='Y')),
        'troofx': ('galv', dict(col='#7a3428', metal=0.0, rough=0.55, pattern='corrugate', axis='X', period=0.1, depth=0.014, bump=0.6, rust=0.35, streak=0.4)),
        'troofy': ('galv', dict(col='#7a3428', metal=0.0, rough=0.55, pattern='corrugate', axis='Y', period=0.1, depth=0.014, bump=0.6, rust=0.35, streak=0.4)),
        'soffit': ('paint_white', dict(col='#d4cfc2', grime=0.9)),
        'fascia': ('paint_white', dict(col='#d8d3c6', wear=0.3)),
        'gutter': ('steel_grey', dict(col='#8e9293', rust=0.35, metal=0.5)),
        'base': ('concrete', dict(pattern=None, splash=1.0, streak=0.3)),
        'louvre': ('wood_dark', dict(col='#4e4436')),
        'dark': ('paint_black', {}),
        'metal': ('steel_grey', dict(col='#5d5f60', rust=0.4)),
    })
    W, D, WH, fl = 7.0, 13.0, 4.2, 0.45
    ze = fl + WH
    mb = C.MB(); mbR = C.MB()
    mb.box((W + 0.5, D + 0.5, fl), at=(0, 0, fl / 2), mi=I['base'])
    F, R, B, L = rect_walls(W, D)
    tall = dict(kind='win', w=0.8, h=2.2, z=fl + 1.3, frame=I['frame'], glass=I['glass'], sill_mi=I['trim'], transom=0.75, rev=0.25, trim=I['trim'],
                trim_w=0.12)
    ys = [2.0, 4.6, 7.2, 9.8]
    AR.wall(mb, R, fl, ze + 0.08, I['wall'], [dict(tall, u=y + 0.6) for y in ys])
    AR.wall(mb, L, fl, ze + 0.08, I['wall'], [dict(tall, u=y + 0.6) for y in ys])
    AR.wall(mb, B, fl, ze + 0.08, I['wall'], [dict(tall, u=W / 2, w=1.0, h=2.0, z=fl + 1.6)])
    AR.wall(mb, F, fl, ze + 0.08, I['wall'], [])
    # buttresses between the windows
    for Wl in (R, L):
        for u in (0.25, 3.3, 5.9, 8.5, 11.1, D - 0.25):
            Wl.box(mb, u, fl + 1.1, 0.22, 0.4, 0.44, 2.2, I['wall'])
            Wl.box(mb, u, fl + 2.45, 0.12, 0.4, 0.24, 0.6, I['wall'], rx=0.0)
            Wl.box(mb, u, fl + 2.25, 0.3, 0.42, 0.34, 0.07, I['trim'], rx=0.5)
    p = 40; t = math.tan(math.radians(p))
    for Wl in (F, B):
        AR.gable_face(mb, Wl, ze + 0.08, W / 2 * t, I['wall'])
    zr, zE, half = AR.roof_gable(mbR, mb, D, W, ze, p, I, ov=0.45, ovg=0.35, along='Y', pitch=0.13)
    gx = half + 0.09; gz = zE - 0.18
    for sx in (-1, 1):
        for sy in (-1, 1):
            AR.downpipe(mb, [(sx * gx, sy * (D / 2 + 0.2), gz), (sx * gx, sy * (D / 2 + 0.2), gz - 0.25), (sx * (W / 2 + 0.07), sy * (D / 2 - 0.1), gz - 0.6),
                             (sx * (W / 2 + 0.07), sy * (D / 2 - 0.1), fl + 0.25), (sx * (W / 2 + 0.3), sy * (D / 2 - 0.1), fl + 0.05)], I['gutter'])
    # bell tower
    T = 2.8; TH = 9.6
    ty = -D / 2 - T / 2 + 0.4
    tw = rect_walls(T, T, 0, ty)
    belfry = dict(kind='louvre', w=0.9, h=1.3, z=fl + TH - 2.1, frame=I['louvre'], dark=I['dark'], sill_mi=I['trim'], rev=0.3, trim=I['trim'], trim_w=0.12)
    tdoor = dict(kind='door', u=T / 2, w=1.5, h=2.5, z=fl, frame=I['trim'], leaf=I['leaf'], leaves=2, handle=I['metal'], sill_mi=I['base'], rev=0.3,
                 trim=I['trim'], trim_w=0.16)
    AR.wall(mb, tw[0], fl, fl + TH, I['wall'], [tdoor, dict(belfry, u=T / 2), dict(tall, u=T / 2, z=fl + 3.6, w=0.6, h=1.6, trim=I['trim'])])
    for k in (1, 3):
        AR.wall(mb, tw[k], fl, fl + TH, I['wall'], [dict(belfry, u=T / 2)])
    AR.wall(mb, tw[2], ze + 0.5, fl + TH, I['wall'], [dict(belfry, u=T / 2)])
    for Wl in tw:          # string course and cornice
        Wl.box(mb, Wl.L / 2, fl + TH - 2.55, 0.04, Wl.L + 0.1, 0.08, 0.15, I['trim'])
        Wl.box(mb, Wl.L / 2, fl + TH - 0.1, 0.08, Wl.L + 0.18, 0.16, 0.2, I['trim'])
    # pyramid roof (corrugated sheets on four faces) with a cross
    ztop = fl + TH; ov = 0.35; hp = 2.4
    apex = Vector((0, ty, ztop + hp))
    for k, Wl in enumerate(tw):
        a = Wl.P(-ov, ztop, ov); b = Wl.P(Wl.L + ov, ztop, ov)
        AR.face(mb.bm, [a, b, apex], Wl.n + Vector((0, 0, 0.6)), I['troofx' if abs(Wl.n.y) > 0.5 else 'troofy'])
        AR.face(mb.bm, [a + Vector((0, 0, -0.04)), b + Vector((0, 0, -0.04)), apex + Vector((0, 0, -0.04))], -(Wl.n + Vector((0, 0, 0.6))), I['soffit'])
        mb.box((Wl.L + 2 * ov, 0.03, 0.16), at=tuple(Wl.P(Wl.L / 2, ztop - 0.05, ov + 0.01)), rot=(0, 0, Wl.ang), mi=I['fascia'])
    mb.box((0.07, 0.07, 1.4), at=(0, ty, ztop + hp + 0.6), mi=I['metal'])
    mb.box((0.62, 0.07, 0.07), at=(0, ty, ztop + hp + 0.95), mi=I['metal'])
    AR.steps(mb, tw[0], T / 2, 3, fl / 3, 0.32, 2.4, I['base'])
    root['kind'] = 'chapel'
    return finish_building(name, root, c, mb, mbR, mats_, 'Chapel', 650)


def shop():
    """a general store: a false-front parapet with a blank sign board, two shop windows with roller shutters half up, a
    corrugated awning on posts, a drinks cooler, crates, a bench, gas bottles, a rain tank behind"""
    name = 'shop'
    c, root = C.asset(name, CAT)
    mats_, I = mats(name, {
        'wall': ('plaster_yellow', dict(col='#d9bf72', streak=0.45, splash=1.0, var=0.12)),
        'band': ('plaster_white', dict(col='#8b6e45', splash=1.0)),
        'trim': ('paint_white', dict(col='#e2dfd5', wear=0.3)),
        'sign': ('paint_white', dict(col='#ece9e0', streak=0.4, wear=0.2)),
        'glass': ('glass', {}),
        'shutter': ('galv_wall', dict(col='#a8abaa', pattern='corrugate', axis='Z', period=0.09, metal=0.5, rust=0.3, streak=0.5)),
        'leaf': ('plank_blue', dict(col='#3f6a83', pattern='vplanks', axis='X', board=0.12, wear=0.35)),
        'roof': ('ROOF', dict(col='#4f6c53', rust=0.4, fade=0.25, axis='X', zeave=3.0, zridge=4.3)),
        'ridge': ('ROOF', dict(col='#4f6c53', rust=0.4, fade=0.25, axis='X')),
        'awning': ('ROOF', dict(col='#a6aaa8', rust=0.45, fade=0.1, axis='X', metal=0.6, zeave=2.6, zridge=3.6)),
        'soffit': ('paint_white', dict(col='#cfcabd', grime=0.9)),
        'fascia': ('paint_white', dict(col='#4f6c53', wear=0.3)),
        'gutter': ('steel_grey', dict(col='#8e9293', rust=0.3, metal=0.5)),
        'slab': ('concrete', dict(pattern=None, splash=1.0, streak=0.3)),
        'post': ('steel_grey', dict(col='#6e7476', rust=0.4)),
        'red': ('steel_red', dict(col='#a3291f', streak=0.2)),
        'blue': ('steel_blue', dict(col='#2f5a8a')),
        'crate': ('wood_dark', dict(col='#7a6548', pattern='planks', axis='Z', board=0.1)),
        'tank': ('galv', dict(pattern='corrugate', axis='Z', period=0.068, depth=0.008, streak=0.5, rust=0.3)),
        'dark': ('paint_black', {}),
        'gas': ('paint_white', dict(col='#c8cfd2', rust=0.2)),
    })
    W, D, WH, fl = 9.0, 7.0, 3.4, 0.3
    ze = fl + WH
    mb = C.MB(); mbR = C.MB()
    AD = 3.0
    mb.box((W + 0.4, D + 0.3, fl), at=(0, 0, fl / 2), mi=I['slab'])
    mb.box((W + 0.4, AD, fl - 0.02), at=(0, -D / 2 - AD / 2, (fl - 0.02) / 2), mi=I['slab'])
    F, R, B, L = rect_walls(W, D)
    shopwin = dict(kind='win', w=2.8, h=1.9, z=fl + 0.75, frame=I['trim'], glass=I['glass'], sill_mi=I['trim'], transom=0.8, rev=0.18)
    door = dict(kind='door', w=1.3, h=2.3, z=fl, frame=I['trim'], leaf=I['leaf'], leaves=2, handle=I['dark'], sill_mi=I['slab'], rev=0.18)
    win = dict(kind='win', w=1.0, h=1.1, z=fl + 1.2, frame=I['trim'], glass=I['glass'], sill_mi=I['trim'], rev=0.15, bars=4, bar_mi=I['dark'])
    PF = ze + 1.5            # the false front rises above the roof
    AR.wall(mb, F, fl, PF, I['wall'], [dict(shopwin, u=2.0), dict(door, u=W / 2), dict(shopwin, u=W - 2.0)])
    AR.wall(mb, R, fl, ze + 0.08, I['wall'], [dict(win, u=2.0), dict(win, u=D - 2.0)])
    AR.wall(mb, B, fl, ze + 0.08, I['wall'], [dict(door, u=W - 2.0, leaves=1, w=0.9, h=2.1), dict(win, u=3.0)])
    AR.wall(mb, L, fl, ze + 0.08, I['wall'], [dict(win, u=D / 2)])
    # back of the false front and its cap
    face_pts = [F.P(0, ze, -0.2), F.P(W, ze, -0.2), F.P(W, PF, -0.2), F.P(0, PF, -0.2)]
    AR.face(mb.bm, face_pts, -F.n, I['wall'])
    mb.box((W + 0.1, 0.3, 0.1), at=(0, -D / 2 + 0.05, PF + 0.05), mi=I['trim'])
    for s_ in (-1, 1):
        AR.face(mb.bm, [F.P(0 if s_ < 0 else W, ze, 0), F.P(0 if s_ < 0 else W, PF, 0), F.P(0 if s_ < 0 else W, PF, -0.2), F.P(0 if s_ < 0 else W, ze, -0.2)],
                (s_, 0, 0), I['wall'])
    F.box(mb, W / 2, ze + 0.75, 0.04, W - 1.4, 0.06, 1.0, I['sign'])
    F.box(mb, W / 2, ze + 0.75, 0.02, W - 1.25, 0.02, 1.15, I['trim'])
    # roller shutters, half down over the shop windows, with their housings
    for u in (2.0, W - 2.0):
        F.box(mb, u, fl + 0.75 + 1.9 + 0.18, 0.12, 3.0, 0.26, 0.32, I['shutter'])
        F.box(mb, u, fl + 0.75 + 1.9 - 0.4, -0.08, 2.8, 0.03, 0.8, I['shutter'])
        for s_ in (-1, 1):
            F.box(mb, u + s_ * 1.43, fl + 0.75 + 0.95, 0.02, 0.06, 0.06, 1.9, I['post'])
    # plinth band
    for Wl, segs in ((F, [(0, 0.6), (3.4, W / 2 - 0.65), (W / 2 + 0.65, W - 3.4), (W - 0.6, W)]), (R, [(0, D)]), (L, [(0, D)]), (B, [(0, W - 2.45), (W - 1.55, W)])):
        for a0, a1 in segs:
            Wl.box(mb, (a0 + a1) / 2, fl + 0.25, 0.012, a1 - a0, 0.024, 0.5, I['band'])
    t = math.tan(math.radians(10))
    AR.gable_face(mb, B, ze + 0.08, W / 2 * t, I['wall'])
    zr, zE, half = AR.roof_gable(mbR, mb, D, W, ze, 10, I, ov=0.3, ovg=0.2, along='Y', at=(0, 0.25), pitch=0.13)
    # awning: a corrugated skillion on posts across the front
    AR.skillion(mbR, mb, -W / 2 - 0.3, W / 2 + 0.3, -D / 2, -D / 2 - AD, ze - 0.25, ze - 0.75, I, sheet='awning', pitch=0.13)
    for x in (-W / 2 - 0.1, -W / 6, W / 6, W / 2 + 0.1):
        mb.box((0.1, 0.1, ze - 0.8 - fl), at=(x, -D / 2 - AD + 0.15, fl + (ze - 0.8 - fl) / 2), mi=I['post'])
        mb.box((0.2, 0.2, 0.05), at=(x, -D / 2 - AD + 0.15, fl + 0.025), mi=I['post'])
    mb.box((W + 0.6, 0.1, 0.16), at=(0, -D / 2 - AD + 0.15, ze - 0.85), mi=I['post'])
    # a drinks cooler, crates, a bench, gas bottles
    mb.box((0.8, 0.7, 1.75), at=(3.6, -D / 2 - 0.55, fl + 0.875), mi=I['red'], bevel=0.03)
    mb.box((0.62, 0.04, 1.2), at=(3.6, -D / 2 - 0.92, fl + 0.95), mi=I['glass'])
    mb.box((0.7, 0.05, 0.25), at=(3.6, -D / 2 - 0.92, fl + 1.72), mi=I['sign'])
    for k, (x, y, z, m) in enumerate(((-3.9, -D / 2 - 0.6, 0, 'crate'), (-3.35, -D / 2 - 0.62, 0, 'red'), (-3.6, -D / 2 - 0.6, 0.3, 'blue'), (-3.9, -D / 2 - 0.6, 0.3, 'crate'))):
        mb.box((0.48, 0.36, 0.28), at=(x, y, fl + 0.14 + z), rot=(0, 0, 0.05 * k), mi=I[m])
    mb.box((1.7, 0.42, 0.05), at=(-1.1, -D / 2 - 0.45, fl + 0.45), mi=I['crate'])
    for x in (-1.85, -0.35):
        mb.box((0.06, 0.36, 0.43), at=(x, -D / 2 - 0.45, fl + 0.215), mi=I['post'])
    for x in (4.65, 4.95):
        mb.cyl(0.16, 0.16, 0.85, at=(x, -D / 2 - 0.25, fl), seg=10, mi=I['gas'])
        mb.cyl(0.05, 0.05, 0.12, at=(x, -D / 2 - 0.25, fl + 0.85), seg=6, mi=I['dark'])
    tz = AR.tank(mb, (-W / 2 - 0.95, D / 2 - 1.0, 0.0), 0.8, 1.8, I['tank'], I['slab'], stand_h=0.5)
    gx = half + 0.09; gz = zE - 0.18
    AR.downpipe(mb, [(-gx, D / 2 + 0.1, gz), (-gx, D / 2 + 0.1, gz - 0.3), (-W / 2 - 0.85, D / 2 - 0.7, tz + 0.5), (-W / 2 - 0.95, D / 2 - 0.9, tz + 0.12)], I['gutter'])
    AR.downpipe(mb, [(gx, D / 2 + 0.1, gz), (gx, D / 2 + 0.1, gz - 0.3), (W / 2 + 0.07, D / 2 - 0.2, gz - 0.6), (W / 2 + 0.07, D / 2 - 0.2, fl + 0.25),
                     (W / 2 + 0.3, D / 2 - 0.2, fl + 0.05)], I['gutter'])
    root['kind'] = 'shop'
    return finish_building(name, root, c, mb, mbR, mats_, 'Shop', 650)


def jetty():
    name = 'jetty'
    c, root = C.asset(name, CAT)
    M, I = lib(name, ['wood_deck', 'wood_post', 'paint_black', 'rope', 'paint_white', 'steel_grey'], wood_deck=dict(axis='Y', board=0.18, splash=0.0),
               wood_post=dict(ground=-0.3, splash=1.0))
    L, W, Z = 32.0, 2.6, 1.4
    mb = C.MB()
    mb.box((W, L, 0.12), at=(0, -L / 2, Z), mi=I['wood_deck'])
    mb.box((7.0, 5.0, 0.12), at=(0, -L - 2.4, Z), mi=I['wood_deck'])          # T-head
    for y in np.arange(-0.5, -L, -3.0):
        for s in (-1, 1):
            mb.cyl(0.13, 0.12, Z + 3.0, at=(s * (W / 2 - 0.1), y, -3.0), seg=8, mi=I['wood_post'])
        mb.box((W + 0.1, 0.2, 0.25), at=(0, y, Z - 0.18), mi=I['wood_post'])
    for x in (-3.3, -1.1, 1.1, 3.3):
        for y in (-L - 0.2, -L - 2.4, -L - 4.6):
            mb.cyl(0.14, 0.13, Z + 3.0, at=(x, y, -3.0), seg=8, mi=I['wood_post'])
    for s in (-1, 1):
        mb.box((0.12, L, 0.2), at=(s * (W / 2 + 0.06), -L / 2, Z - 0.1), mi=I['wood_post'])
    for x, y in ((-3.2, -L - 4.6), (3.2, -L - 4.6), (-3.2, -L - 0.4), (3.2, -L - 0.4), (1.2, -12), (-1.2, -22)):
        mb.cyl(0.11, 0.13, 0.45, at=(x, y, Z + 0.06), seg=8, mi=I['paint_black'])
    for y in (-10.0, -26.0):
        mb.tube([(1.2, y, Z - 0.3), (1.6, y - 0.4, 0.3), (1.35, y - 0.8, Z - 0.4)], [0.06] * 3, seg=6, mi=I['steel_grey'])
    mb.cyl(0.25, 0.25, 0.08, at=(-1.35, -18, Z + 0.6), rot=(0, math.pi / 2, 0), seg=12, mi=I['paint_white'])
    mb.box((0.06, 0.06, 1.0), at=(-1.32, -18, Z + 0.06 + 0.5), mi=I['wood_post'])
    body = mb.obj(f'{name}.Jetty', c, list(M.values()), parent=root, sharp=40)
    root['kind'] = 'jetty'; root['deck_height_m'] = Z
    return A.finish(name, CAT, [(name, [body], 1024)], lod1_target=350)


def lighthouse():
    name = 'lighthouse'
    c, root = C.asset(name, CAT)
    M, I = lib(name, ['paint_white', 'paint_red', 'concrete', 'steel_dark', 'glass', 'plaster_white', 'roof_red', 'wood_dark'],
               roof_red=dict(axis='X'))
    lamp = Mt.keep('LighthouseLamp', (1.0, 0.95, 0.8), rough=0.05, emission=(1.0, 0.95, 0.75, 20.0))
    mats = list(M.values()) + [lamp]
    I['lamp'] = len(M)
    mb = C.MB()
    H = 16.0
    mb.cyl(3.0, 3.0, 0.6, seg=20, mi=I['concrete'])
    for k in range(4):
        z0 = 0.6 + k * (H - 0.6) / 4
        r0 = 1.8 - 0.5 * k / 4; r1 = 1.8 - 0.5 * (k + 1) / 4
        mb.cyl(r0, r1, (H - 0.6) / 4, at=(0, 0, z0), seg=20, mi=I['paint_white'] if k % 2 == 0 else I['paint_red'])
    for z in (4.0, 8.5, 12.5):
        mb.box((0.4, 0.1, 0.7), at=(0, -1.7 + z * 0.03, z), mi=I['glass'])
    mb.box((0.9, 0.1, 2.0), at=(0, -1.82, 1.6), mi=I['wood_dark'])
    mb.cyl(1.9, 1.9, 0.2, at=(0, 0, H), seg=20, mi=I['steel_dark'])
    for k in range(16):
        a = 2 * math.pi * k / 16
        mb.box((0.04, 0.04, 0.9), at=(1.8 * math.cos(a), 1.8 * math.sin(a), H + 0.65), mi=I['steel_dark'])
    ring = [(1.8 * math.cos(a), 1.8 * math.sin(a), H + 1.1) for a in np.linspace(0, 2 * math.pi, 21)]
    mb.tube(ring, [0.03] * 21, seg=4, mi=I['steel_dark'])
    mb.cyl(1.1, 1.1, 1.8, at=(0, 0, H + 0.2), seg=12, mi=I['glass'])
    mb.cyl(0.35, 0.35, 0.8, at=(0, 0, H + 0.6), seg=10, mi=I['lamp'])
    mb.cyl(1.25, 0.1, 1.0, at=(0, 0, H + 2.0), seg=12, mi=I['paint_red'])
    mb.cyl(0.1, 0.05, 0.6, at=(0, 0, H + 3.0), seg=6, mi=I['steel_dark'])
    # keeper's hut
    mb.box((4.0, 3.0, 2.6), at=(4.5, 1.0, 1.3), mi=I['plaster_white'])
    for s in (-1, 1):
        mb.box((4.6, 1.9, 0.05), at=(4.5, 1.0 + s * 0.85, 2.85), rot=(-s * 0.45, 0, 0), mi=I['roof_red'])
    mb.box((0.8, 0.06, 1.9), at=(4.5, -0.53, 0.95), mi=I['wood_dark'])
    body = mb.obj(f'{name}.Lighthouse', c, mats, parent=root, sharp=40)
    C.node(f'{name}.Lamp', c, root, at=(0, 0, H + 1.0))
    root['kind'] = 'lighthouse'
    return A.finish(name, CAT, [(name, [body], 1024)], lod1_target=380)


def canoe():
    name = 'canoe_outrigger'
    c, root = C.asset(name, CAT)
    M, I = lib(name, ['wood_dark', 'wood_post', 'rope', 'paint_blue'], wood_dark=dict(splash=0.2))
    from env_boats import hull
    mb = C.MB()
    hull(mb, 6.0, 0.62, 0.15, 0.35, I['paint_blue'], I['wood_dark'], I['wood_dark'], n=16, m=5, transom=0.1, sheer=0.25, vee=0.8,
         waterline_split=0.12, deck=False)
    # hollow inside: a dark floor band
    mb.box((0.4, 4.6, 0.02), at=(0, 0, 0.0), mi=I['wood_dark'])
    for y in (-1.2, 1.0):
        mb.tube([(0.0, y, 0.38), (1.1, y, 0.45), (2.0, y, 0.3), (2.2, y, 0.05)], [0.04] * 4, seg=6, mi=I['wood_post'])
    mb.tube([(2.2, -2.2, 0.0), (2.2, -1.5, -0.04), (2.2, 1.5, -0.04), (2.2, 2.0, 0.02)], [0.05, 0.09, 0.09, 0.05], seg=8, mi=I['wood_post'])
    for y in (-1.6, 0.3):
        mb.box((0.62, 0.18, 0.03), at=(0, y, 0.25), mi=I['wood_post'])
    mb.tube([(0.2, 0.6, 0.28), (0.25, 1.8, 0.55)], [0.025, 0.02], seg=5, mi=I['wood_post'])
    mb.box((0.14, 0.4, 0.01), at=(0.27, 2.0, 0.6), rot=(0.4, 0, 0), mi=I['wood_post'])
    body = mb.obj(f'{name}.Canoe', c, list(M.values()), parent=root, sharp=40)
    root['kind'] = 'canoe'
    return A.finish(name, CAT, [(name, [body], 512)], lod1_target=150)


def net_rack():
    name = 'net_rack'
    c, root = C.asset(name, CAT)
    M, I = lib(name, ['wood_post', 'rope', 'steel_orange'])
    net = C.texset('K_FishNet', 'fishnet', alpha_clip=True, double=True)
    mats = list(M.values()) + [net]
    mb = C.MB()
    for x in (-2.5, 0.0, 2.5):
        mb.cyl(0.06, 0.05, 2.2, at=(x, 0, -0.2), seg=7, mi=I['wood_post'])
    mb.tube([(-2.6, 0, 1.95), (2.6, 0, 1.95)], [0.04, 0.04], seg=6, mi=I['wood_post'])
    for k in range(9):
        mb.sphere(0.07, at=(-2.4 + k * 0.6, -0.05, 1.85 - 0.25 * math.sin(math.pi * (k % 4.5) / 4.5)), seg=6, rings=4, mi=I['steel_orange'])
    frame = mb.obj(f'{name}.Rack', c, mats, parent=root, sharp=40)
    # the hanging net: a draped sheet
    nu, nv = 14, 8
    V = []; UV = []
    for j in range(nv + 1):
        for i in range(nu + 1):
            u = i / nu; v = j / nv
            x = -2.5 + 5.0 * u
            sag = 0.35 * math.sin(math.pi * ((u * 2) % 1)) * (1 - v)
            z = 1.95 - v * 1.7 - sag * 0.6
            y = 0.06 * math.sin(u * 17) + 0.1 * v * v
            V.append((x, y, z))
    F = []; UVc = []
    for j in range(nv):
        for i in range(nu):
            a = j * (nu + 1) + i
            F.append((a, a + 1, a + nu + 2, a + nu + 1))
            for (ii, jj) in ((i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1)):
                UVc.append((ii / nu * 5.0 / 0.4, 1 - jj / nv * 1.7 / 0.4))
    C.mesh_obj(f'{name}.Net', V, F, c, parent=root, uv=UVc, mats=[net], smooth=True)
    root['kind'] = 'net_rack'
    return A.finish(name, CAT, [(name, [frame], 256)])


def drums():
    name = 'drums_cluster'
    c, root = C.asset(name, CAT)
    M, I = lib(name, ['oil_drum_blue', 'oil_drum_red', 'paint_black', 'wood_post', 'steel_yellow'], oil_drum_blue=dict(rust=0.6), oil_drum_red=dict(rust=0.6))
    mb = C.MB()
    for (x, y, k) in ((0, 0, 'oil_drum_blue'), (0.62, 0.1, 'oil_drum_red'), (0.25, 0.6, 'oil_drum_blue'), (-0.55, 0.45, 'steel_yellow')):
        mb.cyl(0.29, 0.29, 0.88, at=(x, y, 0.12), seg=16, mi=I[k])
    mb.cyl(0.29, 0.29, 0.88, at=(-0.4, -0.7, 0.29), rot=(math.pi / 2, 0, 1.1), seg=16, mi=I['oil_drum_red'])
    mb.box((1.2, 1.0, 0.12), at=(0.1, 0.3, 0.06), mi=I['wood_post'])
    for k in range(4):
        mb.box((1.2, 0.12, 0.04), at=(0.1, -0.15 + k * 0.3, 0.14), mi=I['wood_post'])
    body = mb.obj(f'{name}.Drums', c, list(M.values()), parent=root, sharp=40)
    root['kind'] = 'drums'
    return A.finish(name, CAT, [(name, [body], 512)], lod1_target=160)


ALL = [house_stilt, house_tin_cottage, house_tin_cottage_b, house_concrete_a, house_concrete_b, chapel, shop, jetty, lighthouse, canoe, net_rack, drums]
