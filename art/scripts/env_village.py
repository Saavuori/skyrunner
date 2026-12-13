# Sky Runner environment: settlements: five houses, a chapel, a shop, a jetty, a lighthouse and fishing-village
# props (outrigger canoe, net rack, drums). Building fronts face Blender -Y (game +Z). Origins at ground level;
# the jetty's origin is at its shore end on the waterline.
import bpy, math
import numpy as np
from mathutils import Vector
import env_common as C
import env_mats as Mt
import env_asset as A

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
    name = 'house_stilt'
    c, root = C.asset(name, CAT)
    M, I = lib(name, ['plank_green', 'thatch', 'wood_post', 'wood_deck', 'glass', 'paint_white', 'wood_dark', 'roof_rust'],
               thatch=dict(axis='X'), wood_deck=dict(axis='X'))
    W, D, FH, WH = 6.0, 4.6, 1.9, 2.5
    mb = C.MB()
    for x in np.linspace(-W / 2 + 0.2, W / 2 - 0.2, 4):
        for y in (-D / 2 - 1.5, -D / 2 + 0.2, D / 2 - 0.2):
            mb.box((0.18, 0.18, FH + 0.1), at=(x, y, (FH + 0.1) / 2 - 0.1), mi=I['wood_post'])
    mb.box((W + 0.2, D + 1.9, 0.15), at=(0, -0.75, FH), mi=I['wood_deck'])
    mb.box((W, D, WH), at=(0, 0, FH + WH / 2), mi=I['plank_green'])
    window(mb, -1.6, -D / 2, FH + 1.4, 0.9, 0.8, I, shutters='wood_dark')
    window(mb, 1.6, -D / 2, FH + 1.4, 0.9, 0.8, I, shutters='wood_dark')
    window(mb, W / 2, 0.6, FH + 1.4, 0.9, 0.8, I, face='X', shutters='wood_dark')
    mb.box((0.9, 0.08, 1.95), at=(0, -D / 2 - 0.03, FH + 1.0), mi=I['wood_dark'])
    h = gable_roof(mb, W, D + 1.6, FH + WH, 35, 0.5, I['thatch'], I['wood_dark'])
    gables(mb, W, D, FH + WH, (D / 2) * math.tan(math.radians(35)), I['plank_green'])
    # veranda rail and ladder
    for x in np.linspace(-W / 2, W / 2, 9):
        mb.box((0.06, 0.06, 0.9), at=(x, -D / 2 - 1.6, FH + 0.45), mi=I['wood_post'])
    mb.box((W, 0.06, 0.08), at=(0, -D / 2 - 1.6, FH + 0.9), mi=I['wood_post'])
    for s in (-1, 1):
        mb.box((0.08, 0.08, 2.4), at=(1.2 + s * 0.3, -D / 2 - 2.3, 1.0), rot=(0.45, 0, 0), mi=I['wood_post'])
    for k in range(6):
        mb.box((0.6, 0.06, 0.05), at=(1.2, -D / 2 - 2.75 + k * 0.17, 0.15 + k * 0.33), mi=I['wood_post'])
    body = mb.obj(f'{name}.House', c, list(M.values()), parent=root, sharp=40)
    root['kind'] = 'house'
    return A.finish(name, CAT, [(name, [body], 1024)], lod1_target=300)


def cottage(name, wall, roof, trim, W=5.4, D=4.2, seed=1):
    c, root = C.asset(name, CAT)
    M, I = lib(name, [wall, roof, trim, 'glass', 'blocks', 'wood_dark', 'steel_grey', 'wood_post', 'steel_green'], **{roof: dict(axis='Y' if False else 'X')})
    WH, fl = 2.6, 0.5
    mb = C.MB()
    for x in np.linspace(-W / 2 + 0.2, W / 2 - 0.2, 3):
        for y in (-D / 2 + 0.2, D / 2 - 0.2):
            mb.box((0.35, 0.35, fl), at=(x, y, fl / 2), mi=I['blocks'])
    mb.box((W, D, WH), at=(0, 0, fl + WH / 2), mi=I[wall])
    for x in (-1.5, 1.5):
        window(mb, x, -D / 2, fl + 1.45, 0.8, 0.9, I, frame=trim, shutters=trim)
    window(mb, 0, D / 2, fl + 1.45, 0.8, 0.9, I, frame=trim)
    window(mb, -W / 2, 0, fl + 1.45, 0.8, 0.9, I, frame=trim, face='X', shutters=trim)
    mb.box((0.85, 0.08, 1.95), at=(0, -D / 2 - 0.03, fl + 0.98), mi=I['wood_dark'])
    for k in range(2):
        mb.box((1.2, 0.35, fl / 2 * (2 - k)), at=(0, -D / 2 - 0.2 - 0.35 * k, fl / 4 * (2 - k)), mi=I['blocks'])
    h = gable_roof(mb, W, D, fl + WH, 24, 0.45, I[roof], I['steel_grey'])
    gables(mb, W, D, fl + WH, (D / 2) * math.tan(math.radians(24)), I[wall])
    # rain tank and a small lean-to
    mb.cyl(0.55, 0.55, 1.3, at=(W / 2 + 0.75, 1.0, 0.3), seg=14, mi=I['steel_green'])
    mb.box((0.9, 0.9, 0.3), at=(W / 2 + 0.75, 1.0, 0.15), mi=I['blocks'])
    mb.box((0.05, 1.8, 0.05), at=(W / 2 + 0.05, 0.6, fl + WH - 0.1), mi=I['steel_grey'])
    body = mb.obj(f'{name}.House', c, list(M.values()), parent=root, sharp=40)
    root['kind'] = 'house'
    return A.finish(name, CAT, [(name, [body], 1024)], lod1_target=260)


def house_tin_cottage():
    return cottage('house_tin_cottage', 'plank_white', 'roof_red', 'plank_blue')


def house_tin_cottage_b():
    return cottage('house_tin_cottage_b', 'plank_yellow', 'roof_rust', 'plank_green', W=6.0, D=4.6)


def concrete_house(name, wall, roof, two_storey=False):
    c, root = C.asset(name, CAT)
    M, I = lib(name, [wall, roof, 'concrete', 'glass', 'paint_white', 'steel_grey', 'wood_dark', 'plank_blue', 'steel_green'],
               **{roof: dict(axis='Y')})
    W, D = 8.0, 6.5
    WH = 3.0
    mb = C.MB()
    mb.box((W + 0.3, D + 0.3, 0.3), at=(0, 0, 0.15), mi=I['concrete'])
    floors = 2 if two_storey else 1
    mb.box((W, D, WH * floors), at=(0, 0, 0.3 + WH * floors / 2), mi=I[wall])
    for f in range(floors):
        z = 0.3 + f * WH + 1.55
        for x in (-2.6, 0.0, 2.6):
            if f == 0 and x == 0.0:
                continue
            window(mb, x, -D / 2, z, 1.2, 1.1, I, frame='paint_white')
            window(mb, x, D / 2, z, 1.0, 1.0, I, frame='paint_white')
        window(mb, W / 2, 0, z, 1.0, 1.0, I, frame='paint_white', face='X')
        window(mb, -W / 2, 0, z, 1.0, 1.0, I, frame='paint_white', face='X')
        # security grilles
        for x in (-2.6, 2.6):
            for k in range(5):
                mb.box((0.02, 0.06, 1.1), at=(x - 0.5 + k * 0.25, -D / 2 - 0.08, z), mi=I['steel_grey'])
    mb.box((1.0, 0.08, 2.1), at=(0, -D / 2 - 0.03, 0.3 + 1.05), mi=I['plank_blue'])
    if two_storey:
        mb.box((W - 1.0, 1.4, 0.15), at=(0, -D / 2 - 0.7, 0.3 + WH), mi=I['concrete'])
        for x in np.linspace(-W / 2 + 0.5, W / 2 - 0.5, 14):
            mb.box((0.05, 0.05, 0.9), at=(x, -D / 2 - 1.35, 0.3 + WH + 0.5), mi=I['paint_white'])
        mb.box((W - 1.0, 0.08, 0.08), at=(0, -D / 2 - 1.35, 0.3 + WH + 0.95), mi=I['paint_white'])
        for x in (-W / 2 + 0.6, W / 2 - 0.6):
            mb.box((0.2, 0.2, WH), at=(x, -D / 2 - 1.3, 0.3 + WH / 2), mi=I['concrete'])
    top = 0.3 + WH * floors
    # low-pitch tin roof on a parapet
    mb.box((W + 0.1, D + 0.1, 0.35), at=(0, 0, top + 0.17), mi=I[wall])
    h = gable_roof(mb, W, D, top + 0.3, 10, 0.3, I[roof], I['steel_grey'], along='Y')
    gables(mb, W, D, top + 0.3, (W / 2) * math.tan(math.radians(10)), I[wall], along='Y')
    mb.cyl(0.6, 0.6, 1.2, at=(W / 2 - 1.0, D / 2 - 1.0, top + 0.6), seg=14, mi=I['steel_green'])
    mb.box((0.8, 0.4, 0.6), at=(W / 2 + 0.25, 1.5, 0.3 + 2.0), mi=I['steel_grey'])
    body = mb.obj(f'{name}.House', c, list(M.values()), parent=root, sharp=40)
    root['kind'] = 'house'
    return A.finish(name, CAT, [(name, [body], 1024)], lod1_target=320)


def house_concrete_a():
    return concrete_house('house_concrete_a', 'plaster_turq', 'roof_blue')


def house_concrete_b():
    return concrete_house('house_concrete_b', 'plaster_pink', 'roof_green', two_storey=True)


def chapel():
    name = 'chapel'
    c, root = C.asset(name, CAT)
    M, I = lib(name, ['plaster_white', 'roof_red', 'concrete', 'glass', 'wood_dark', 'steel_grey', 'paint_white'], roof_red=dict(axis='Y'))
    W, D, WH = 7.0, 13.0, 4.0
    mb = C.MB()
    mb.box((W + 0.4, D + 0.4, 0.4), at=(0, 0, 0.2), mi=I['concrete'])
    mb.box((W, D, WH), at=(0, 0, 0.4 + WH / 2), mi=I['plaster_white'])
    # ridge along Y (nave), steep roof
    p = math.radians(38)
    half = W / 2 + 0.5
    h = half * math.tan(p)
    for s in (-1, 1):
        mb.box((half / math.cos(p), D + 0.8, 0.06), at=(s * half / 2, 0, 0.4 + WH + h / 2 - 0.5 * math.tan(p)), rot=(0, s * p, 0), mi=I['roof_red'])
    gables(mb, W, D, 0.4 + WH, (W / 2) * math.tan(p), I['plaster_white'], along='Y')
    # tall arched windows (as tall slits) along the nave
    for y in np.linspace(-D / 2 + 2, D / 2 - 2, 4):
        for s in (-1, 1):
            mb.box((0.06, 0.7, 1.9), at=(s * (W / 2 + 0.02), y, 0.4 + 2.2), mi=I['glass'])
            mb.box((0.1, 0.9, 0.1), at=(s * (W / 2 + 0.04), y, 0.4 + 1.2), mi=I['paint_white'])
    # front: bell tower with louvred opening and a simple cross, double doors, steps
    T = 2.6
    mb.box((T, T, 9.0), at=(0, -D / 2 - T / 2 + 0.3, 0.4 + 4.5), mi=I['plaster_white'])
    for s in (-1, 1):
        mb.box((1.0, 0.06, 1.2), at=(0, -D / 2 - T + 0.27, 0.4 + 7.3), mi=I['wood_dark'])
        mb.box((0.06, 1.0, 1.2), at=(s * (T / 2 + 0.02), -D / 2 - T / 2 + 0.3, 0.4 + 7.3), mi=I['wood_dark'])
    mb.cyl(T / 2 * 1.42, 0.05, 2.2, at=(0, -D / 2 - T / 2 + 0.3, 0.4 + 9.0), rot=(0, 0, math.pi / 4), seg=4, mi=I['roof_red'])
    mb.box((0.08, 0.08, 1.1), at=(0, -D / 2 - T / 2 + 0.3, 0.4 + 11.6), mi=I['steel_grey'])
    mb.box((0.55, 0.08, 0.08), at=(0, -D / 2 - T / 2 + 0.3, 0.4 + 11.85), mi=I['steel_grey'])
    mb.box((1.5, 0.1, 2.5), at=(0, -D / 2 - T + 0.27, 0.4 + 1.25), mi=I['wood_dark'])
    for k in range(3):
        mb.box((2.6, 0.35, 0.4 / 3 * (3 - k)), at=(0, -D / 2 - T + 0.1 - 0.35 * k, 0.2 / 3 * (3 - k)), mi=I['concrete'])
    body = mb.obj(f'{name}.Chapel', c, list(M.values()), parent=root, sharp=40)
    root['kind'] = 'chapel'
    return A.finish(name, CAT, [(name, [body], 1024)], lod1_target=320)


def shop():
    name = 'shop'
    c, root = C.asset(name, CAT)
    M, I = lib(name, ['plaster_yellow', 'roof_green', 'concrete', 'glass', 'steel_grey', 'steel_red', 'paint_white', 'wood_dark',
                      'steel_blue', 'canvas'], roof_green=dict(axis='Y'))
    W, D, WH = 9.0, 7.0, 3.4
    mb = C.MB()
    mb.box((W + 0.4, D + 3.0, 0.3), at=(0, -1.3, 0.15), mi=I['concrete'])
    mb.box((W, D, WH), at=(0, 0, 0.3 + WH / 2), mi=I['plaster_yellow'])
    # shopfront: two wide openings with roller shutters half up, counter, awning on posts
    for x in (-2.4, 2.4):
        mb.box((3.0, 0.06, 1.6), at=(x, -D / 2 - 0.02, 0.3 + 1.6), mi=I['glass'])
        mb.box((3.2, 0.15, 0.9), at=(x, -D / 2 - 0.05, 0.3 + 2.95), mi=I['steel_grey'])
    mb.box((1.1, 0.08, 2.2), at=(0, -D / 2 - 0.03, 0.3 + 1.1), mi=I['wood_dark'])
    mb.box((W + 0.8, 2.8, 0.06), at=(0, -D / 2 - 1.4, 0.3 + 3.1), rot=(0.12, 0, 0), mi=I['roof_green'])
    for x in (-W / 2, 0, W / 2):
        mb.box((0.1, 0.1, 2.95), at=(x, -D / 2 - 2.7, 0.3 + 1.47), mi=I['steel_grey'])
    mb.box((W - 1.0, 0.06, 0.8), at=(0, -D / 2 - 0.05, 0.3 + WH + 0.45), mi=I['paint_white'])
    mb.box((W + 0.1, D + 0.1, 0.4), at=(0, 0, 0.3 + WH + 0.2), mi=I['plaster_yellow'])
    gable_roof(mb, W, D, 0.3 + WH + 0.35, 8, 0.2, I['roof_green'], None, along='Y')
    # crates, a drinks cooler, a bench and gas bottles out front
    for k, (x, y) in enumerate(((-3.8, -D / 2 - 0.8), (-3.2, -D / 2 - 0.9), (-3.5, -D / 2 - 0.85))):
        mb.box((0.5, 0.4, 0.3), at=(x, y, 0.3 + 0.15 + (0.3 if k == 2 else 0)), mi=I['steel_red' if k != 1 else 'steel_blue'])
    mb.box((0.8, 0.7, 1.6), at=(3.9, -D / 2 - 0.6, 0.3 + 0.8), mi=I['steel_red'], bevel=0.03)
    mb.box((0.6, 0.05, 1.1), at=(3.9, -D / 2 - 0.96, 0.3 + 0.95), mi=I['glass'])
    mb.box((1.6, 0.4, 0.06), at=(0, -D / 2 - 2.2, 0.3 + 0.45), mi=I['wood_dark'])
    for x in (4.4, 4.75):
        mb.cyl(0.16, 0.16, 0.9, at=(x, -0.5, 0.3), seg=10, mi=I['steel_blue'])
    body = mb.obj(f'{name}.Shop', c, list(M.values()), parent=root, sharp=40)
    root['kind'] = 'shop'
    return A.finish(name, CAT, [(name, [body], 1024)], lod1_target=320)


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
