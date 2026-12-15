# Sky Runner environment: settlements, part 2 (world step 5a-5): the houses of the generated world's colder and drier
# lands. A boreal log cabin and an arid adobe house, built like env_village.py's (fronts face Blender -Y, game +Z;
# origins at ground level), each with a LOD1.
#   blender -b art/blender/environment.blend --python-expr "import sys; sys.path.insert(0, 'art/scripts'); import env_village_b as V; V.log_cabin(); V.adobe()"
import math
import numpy as np
import env_common as C
import env_arch as AR
from env_village import mats, rect_walls, finish_building

CAT = 'village'


def log_cabin():
    """a log cabin on a stone footing: round logs crossing at notched corners, a steep green steel roof with deep
    eaves, a stone chimney on one gable, a porch on posts with a bench and a woodpile"""
    name = 'house_log_cabin'
    c, root = C.asset(name, CAT)
    mats_, I = mats(name, {
        'log': ('wood_dark', dict(col='#6e5134', pattern='planks', axis='Z', board=0.24, var=0.3, streak=0.3, splash=0.8, wear=0.2, wear_col='#8d7a62')),
        'logend': ('wood_dark', dict(col='#a07c52', var=0.35, nscale=10)),
        'trim': ('paint_white', dict(col='#e2ddd0', wear=0.3, streak=0.15)),
        'glass': ('glass', {}),
        'leaf': ('wood_post', dict(col='#5b3b28', pattern='vplanks', axis='X', board=0.12)),
        'roof': ('ROOF', dict(col='#3f5a46', rust=0.25, fade=0.25, zeave=2.8, zridge=5.0)),
        'ridge': ('ROOF', dict(col='#3f5a46', rust=0.25, fade=0.25, zeave=2.8, zridge=5.0)),
        'soffit': ('wood_grey', dict(col='#7a6a55')),
        'fascia': ('wood_dark', dict(col='#4c3826')),
        'gutter': ('steel_dark', {}),
        'stone': ('stone', dict(col='#7d786c', splash=1.0)),
        'dark': ('paint_black', {}),
        'deck': ('wood_deck', dict(col='#6f604c')),
        'post': ('wood_post', dict(col='#5e4a36')),
        'fire': ('wood_dark', dict(col='#8a6a44', var=0.45, nscale=14)),
    })
    W, D, fl, WH = 6.4, 4.8, 0.45, 2.45
    ze = fl + WH
    mb = C.MB(); mbR = C.MB()
    # the stone footing
    mb.box((W + 0.3, D + 0.3, fl), at=(0, 0, fl / 2 - 0.05), mi=I['stone'])
    # the wall faces (logs as a texture), and the round logs themselves: courses alternating between the long and short
    # walls, ends crossing past the corners
    F, R, B, L = rect_walls(W, D)
    win = dict(kind='win', z=fl + 0.9, w=0.9, h=1.0, frame=I['trim'], glass=I['glass'], sill_mi=I['trim'], trim=I['trim'], mullion=True, rev=0.16)
    door = dict(kind='door', z=fl, w=0.9, h=2.0, frame=I['trim'], leaf=I['leaf'], trim=I['trim'], handle=I['dark'], sill_mi=I['trim'], rev=0.16)
    AR.wall(mb, F, fl, ze, I['log'], [dict(win, u=1.2), dict(door, u=W / 2 + 0.6), dict(win, u=W - 1.0, w=0.7)], jamb=I['log'])
    AR.wall(mb, R, fl, ze, I['log'], [dict(win, u=D / 2)], jamb=I['log'])
    AR.wall(mb, B, fl, ze, I['log'], [dict(win, u=W / 2, w=1.2)], jamb=I['log'])
    AR.wall(mb, L, fl, ze, I['log'], [], jamb=I['log'])
    r, n = 0.13, int(WH / 0.26)
    for k in range(n):
        z = fl + 0.13 + k * 0.26
        long_ = k % 2 == 0
        for s in (-1, 1):
            if long_:
                for x0 in (-W / 2 - 0.3, W / 2 + 0.3):
                    mb.cyl(r, r, 0.6, at=(x0 - 0.3, s * (D / 2 + 0.02), z), rot=(0, math.pi / 2, 0), seg=8, mi=I['log'])
                    mb.cyl(r * 0.92, r * 0.92, 0.01, at=(x0 + (0.3 if x0 > 0 else -0.31), s * (D / 2 + 0.02), z), rot=(0, math.pi / 2, 0), seg=8, mi=I['logend'])
            else:
                for y0 in (-D / 2 - 0.3, D / 2 + 0.3):
                    mb.cyl(r, r, 0.6, at=(s * (W / 2 + 0.02), y0 + 0.3, z), rot=(math.pi / 2, 0, 0), seg=8, mi=I['log'])
                    mb.cyl(r * 0.92, r * 0.92, 0.01, at=(s * (W / 2 + 0.02), y0 + (-0.3 if y0 < 0 else 0.31), z), rot=(math.pi / 2, 0, 0), seg=8, mi=I['logend'])
    p = 38
    t = math.tan(math.radians(p))
    for Wl in (R, L):
        AR.gable_face(mb, Wl, ze, D / 2 * t, I['log'])
    zr, zE, half = AR.roof_gable(mbR, mb, W, D, ze, p, I, ov=0.6, ovg=0.55, along='X', gutters=False)
    # the chimney on the left gable, through the eaves to above the ridge
    mb.box((0.75, 0.9, zr + 0.8), at=(-W / 2 - 0.42, 0.3, (zr + 0.8) / 2), mi=I['stone'])
    mb.box((0.85, 1.0, 0.12), at=(-W / 2 - 0.42, 0.3, zr + 0.86), mi=I['stone'])
    # the porch: a deck along the front under a lean-to on four posts
    mb.box((W + 0.2, 1.6, 0.12), at=(0, -D / 2 - 0.8, fl - 0.02), mi=I['deck'])
    for x in (-W / 2 + 0.1, -W / 6, W / 6, W / 2 - 0.1):
        mb.box((0.16, 0.16, 2.15), at=(x, -D / 2 - 1.5, fl + 1.07), mi=I['post'])
        mb.box((0.25, 0.25, fl), at=(x, -D / 2 - 1.5, fl / 2 - 0.05), mi=I['stone'])
    AR.skillion(mbR, mb, -W / 2 - 0.15, W / 2 + 0.15, -D / 2 - 1.75, -D / 2 - 0.55, fl + 2.15, ze - 0.05, I)
    AR.steps(mb, F, W / 2 + 0.6, 2, fl / 2, 0.3, 1.0, I['deck'], o0=1.6)
    # a bench by the door, and split wood stacked under the right-hand eave
    F.box(mb, 1.9, fl + 0.42, 0.35, 1.4, 0.35, 0.06, I['deck'])
    for u in (1.3, 2.5):
        F.box(mb, u, fl + 0.2, 0.35, 0.06, 0.3, 0.4, I['post'])
    for k in range(4):
        for j in range(6):
            mb.cyl(0.07, 0.07, 0.45, at=(W / 2 + 0.33, -1.4 + j * 0.15 + (k % 2) * 0.07, 0.1 + k * 0.14), rot=(0, math.pi / 2, 0), seg=6, mi=I['fire'])
    root['kind'] = 'house'
    return finish_building(name, root, c, mb, mbR, mats_, 'House', 650)


def adobe():
    """an adobe house: thick earth walls with softened corners, a flat roof behind a parapet carried on round beams
    (vigas) whose ends show along the front, deep small windows, a blue door, rain spouts, a ladder to the roof, a
    bread oven and a low walled yard"""
    name = 'house_adobe'
    c, root = C.asset(name, CAT)
    mats_, I = mats(name, {
        'wall': ('plaster_white', dict(col='#c08f63', var=0.22, streak=0.5, streak_col='#6d4a2c', splash=1.0, nscale=1.2, grime=0.9)),
        'top': ('plaster_white', dict(col='#b5875e', var=0.25, streak=0.0, nscale=2)),
        'viga': ('wood_dark', dict(col='#5d4630', var=0.3, nscale=6)),
        'lintel': ('wood_post', dict(col='#6a5238', pattern=None)),
        'glass': ('glass', {}),
        'door': ('paint_blue', dict(col='#3c6f93', wear=0.35, wear_col='#7d6a52', streak=0.2)),
        'frame': ('paint_blue', dict(col='#3c6f93', wear=0.3)),
        'dark': ('paint_black', {}),
        'spout': ('wood_dark', dict(col='#4f3c2a')),
        'ladder': ('wood_post', dict(col='#7b654a')),
    })
    W, D, H = 7.2, 5.4, 3.0
    mb = C.MB(); mbR = C.MB()
    F, R, B, L = rect_walls(W, D)
    win = dict(kind='win', z=1.0, w=0.75, h=0.85, frame=I['frame'], glass=I['glass'], sill_mi=I['wall'], trim=I['frame'], mullion=False, rev=0.32)
    door = dict(kind='door', z=0.0, w=0.95, h=2.0, frame=I['frame'], leaf=I['door'], trim=I['frame'], handle=I['dark'], sill_mi=I['wall'], rev=0.32)
    AR.wall(mb, F, 0.0, H, I['wall'], [dict(win, u=1.3), dict(door, u=W / 2 + 0.4), dict(win, u=W - 1.2)], jamb=I['wall'])
    AR.wall(mb, R, 0.0, H, I['wall'], [dict(win, u=D / 2, w=0.6)], jamb=I['wall'])
    AR.wall(mb, B, 0.0, H, I['wall'], [dict(win, u=W / 2, w=0.6, h=0.6, z=1.4)], jamb=I['wall'])
    AR.wall(mb, L, 0.0, H, I['wall'], [], jamb=I['wall'])
    # lintels over the openings
    for u, w in ((1.3, 0.75), (W / 2 + 0.4, 0.95), (W - 1.2, 0.75)):
        F.box(mb, u, (2.08 if w > 0.9 else 1.93), 0.04, w + 0.45, 0.14, 0.16, I['lintel'])
    # softened corners: a rounded post of plaster at each
    for sx in (-1, 1):
        for sy in (-1, 1):
            mb.cyl(0.16, 0.13, H + 0.42, at=(sx * (W / 2 - 0.04), sy * (D / 2 - 0.04), 0.0), seg=10, mi=I['wall'])
    # the roof deck a little below the parapet's top, and the parapet
    AR.face(mb.bm, [(-W / 2, -D / 2, H + 0.05), (W / 2, -D / 2, H + 0.05), (W / 2, D / 2, H + 0.05), (-W / 2, D / 2, H + 0.05)], (0, 0, 1), I['top'])
    for Wl in (F, R, B, L):
        Wl.box(mb, Wl.L / 2, H + 0.2, -0.1, Wl.L, 0.24, 0.42, I['wall'])
    # vigas: the round beam ends along the front and back, just under the roof
    for x in np.linspace(-W / 2 + 0.5, W / 2 - 0.5, 8):
        for s in (-1, 1):
            mb.cyl(0.1, 0.1, 0.5, at=(x, s * (D / 2 + 0.2), H - 0.22), rot=(math.pi / 2, 0, 0), seg=8, mi=I['viga'])
    # rain spouts through the parapet
    for x in (-W / 2 + 1.2, W / 2 - 1.6):
        mb.box((0.16, 0.6, 0.12), at=(x, D / 2 + 0.3, H + 0.06), mi=I['spout'])
    # a ladder up the right-hand wall to the roof
    lx = W / 2 + 0.35
    for s in (-1, 1):
        mb.box((0.07, 0.07, H + 1.1), at=(lx, -0.6 + s * 0.24, (H + 1.1) / 2), rot=(0, -0.18, 0), mi=I['ladder'])
    for k in range(9):
        z = 0.35 + k * 0.38
        mb.box((0.05, 0.56, 0.05), at=(lx - z * 0.18 + 0.32, -0.6, z), mi=I['ladder'])
    # the bread oven (horno) by the front corner, and a low yard wall on the left
    ox, oy = -W / 2 - 1.4, -D / 2 - 0.6
    mb.cyl(0.85, 0.85, 0.35, at=(ox, oy, 0.0), seg=14, mi=I['wall'])
    mb.cyl(0.8, 0.2, 1.1, at=(ox, oy, 0.35), seg=14, mi=I['wall'])
    mb.box((0.3, 0.12, 0.32), at=(ox + 0.1, oy - 0.68, 0.62), mi=I['dark'])
    mb.box((0.35, 3.6, 1.0), at=(-W / 2 - 2.5, 1.0, 0.5), mi=I['wall'])
    mb.box((2.2, 0.35, 1.0), at=(-W / 2 - 1.4, D / 2 + 0.9, 0.5), mi=I['wall'])
    root['kind'] = 'house'
    return finish_building(name, root, c, mb, mbR, mats_, 'House', 520, drip=0.6)
