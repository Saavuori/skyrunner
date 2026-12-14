# Sky Runner environment: airfield set, part 2 (hangar exterior and interior, terminal, tower, windsock, lights,
# PAPI, strip markers, fence and gate). Blender frame: Z up; building fronts face -Y (game +Z).
import bpy, math
import numpy as np
from mathutils import Vector
import env_common as C
import env_mats as Mt
import env_asset as A
from env_airfield import ellipse_arch, fuel_tank

CAT = 'airfield'
HW, HH, HL = 22.0, 8.6, 20.0          # width, height, length (src/world/airfield.js: radius 11, 0.78 squash, 20 long)
DOOR_W, DOOR_H = 16.3, 6.2


def arch_surface(mb, w, h, y0, y1, n, rings, mi, inward=False):
    prof = ellipse_arch(w, h, n)
    ys = np.linspace(y0, y1, rings)
    vs = [[mb.bm.verts.new((x, y, z)) for (x, z) in prof] for y in ys]
    for j in range(rings - 1):
        for i in range(n):
            q = (vs[j][i], vs[j][i + 1], vs[j + 1][i + 1], vs[j + 1][i])
            f = mb.bm.faces.new(q[::-1] if inward else q)
            f.material_index = mi


def end_wall(mb, w, h, y, n, mi, door=None, facing=-1):
    """half-ellipse wall at y; door=(half width, height) cuts an opening from the ground"""
    prof = ellipse_arch(w, h, n)
    pts = [(x, y, z) for x, z in prof]
    if door is not None:
        dw, dh = door
        pts += [(dw, y, 0), (dw, y, dh), (-dw, y, dh), (-dw, y, 0)]
    vs = [mb.bm.verts.new(p) for p in pts]
    f = mb.bm.faces.new(vs if facing > 0 else vs[::-1])
    f.material_index = mi
    return f


def lib(name, keys, **over):
    M = Mt.lib(name, keys)
    for k, kw in over.items():
        M[k] = Mt.pmat(f'{name}.{k}', **dict(Mt.LIB[k], **kw))
    return M


def idx(M, extra=()):
    I = {k: i for i, k in enumerate(M)}
    for j, k in enumerate(extra):
        I[k] = len(M) + j
    return I


# ---------------------------------------------------------------- arched hangar (exterior)
def hangar():
    name = 'hangar'
    c, root = C.asset(name, CAT)
    M = lib(name, ['galv', 'galv_wall', 'steel_dark', 'concrete', 'steel_red', 'canvas', 'glass', 'steel_grey'],
            galv=dict(axis='Y'), galv_wall=dict(axis='X'), canvas=dict(col='#c3cbc2', rough=0.35, wear=0.0, streak=0.5))
    lamp = Mt.keep('Lamp', (1.0, 0.95, 0.8), emission=(1.0, 0.9, 0.7, 6.0))
    mats = list(M.values()) + [lamp]
    I = idx(M, ['lamp'])
    mb = C.MB()
    arch_surface(mb, HW, HH, -HL / 2, HL / 2, 28, 9, I['galv'])
    arch_surface(mb, HW - 0.2, HH - 0.1, -HL / 2 + 0.05, HL / 2 - 0.05, 28, 2, I['steel_dark'], inward=True)
    end_wall(mb, HW - 0.1, HH - 0.05, -HL / 2 + 0.05, 28, I['galv_wall'], door=(DOOR_W / 2, DOOR_H), facing=-1)
    end_wall(mb, HW - 0.1, HH - 0.05, HL / 2 - 0.05, 28, I['galv_wall'], facing=1)
    for s in (-1, 1):
        mb.box((0.3, HL + 0.3, 0.35), at=(s * (HW / 2 - 0.05), 0, 0.17), mi=I['concrete'])
        # door pocket: a clad steel box either side of the opening that the leaf slides into (it reaches past the
        # arch, so it stands on its own footing); corrugated sheet front, back and end, a capping flashing, posts
        import env_arch as AR
        x0, x1 = DOOR_W / 2 + 0.05, DOOR_W + 0.85
        yf, yb = -HL / 2 - 0.62, -HL / 2 + 0.12
        ph = DOOR_H + 0.55
        bm = mb.bm
        xa, xb = (x0, x1) if s > 0 else (-x1, -x0)
        AR.corr_sheet(bm, (xa, yf, 0.08), (1, 0, 0), (0, 0, 1), x1 - x0, ph - 0.08, I['galv_wall'], (0, -1, 0), pitch=0.15, amp=0.014)
        xbk = HW / 2 - 0.05
        if s > 0:
            AR.corr_sheet(bm, (xbk, yb, 0.08), (1, 0, 0), (0, 0, 1), x1 - xbk, ph - 0.08, I['galv_wall'], (0, 1, 0), pitch=0.15, amp=0.014)
        else:
            AR.corr_sheet(bm, (-x1, yb, 0.08), (1, 0, 0), (0, 0, 1), x1 - xbk, ph - 0.08, I['galv_wall'], (0, 1, 0), pitch=0.15, amp=0.014)
        AR.corr_sheet(bm, (s * x1, yf, 0.08), (0, 1, 0), (0, 0, 1), yb - yf, ph - 0.08, I['galv_wall'], (s, 0, 0), pitch=0.15, amp=0.014)
        mb.box((x1 - x0 + 0.1, yb - yf + 0.12, 0.08), at=(s * (x0 + x1) / 2, (yf + yb) / 2, ph + 0.04), mi=I['steel_grey'])
        mb.box((x1 - x0 + 0.1, 0.04, 0.22), at=(s * (x0 + x1) / 2, yf - 0.04, ph - 0.07), mi=I['steel_grey'])
        mb.box((x1 - x0 + 0.1, 0.06, 0.1), at=(s * (x0 + x1) / 2, yf - 0.03, 0.05), mi=I['steel_dark'])
        for xx in (x0 + 0.06, x1 - 0.06):
            for yy in (yf + 0.08, yb - 0.08):
                if abs(xx) < HW / 2 - 0.2 and yy > -HL / 2:
                    continue
                mb.box((0.15, 0.15, ph), at=(s * xx, yy, ph / 2), mi=I['steel_dark'])
        mb.box((x1 - x0 + 0.5, yb - yf + 0.5, 0.2), at=(s * (x0 + x1) / 2, (yf + yb) / 2, 0.0), mi=I['concrete'])
        # the jamb post at the opening edge
        mb.box((0.3, 0.5, DOOR_H + 0.4), at=(s * (DOOR_W / 2 + 0.05), -HL / 2 - 0.2, (DOOR_H + 0.4) / 2), mi=I['steel_dark'])
        mb.cyl(0.05, 0.05, 1.6, at=(s * (HW / 2 - 0.6), -HL / 2 - 0.05, 0.0), seg=8, mi=I['steel_grey'])
    mb.box((HW + 0.3, 0.3, 0.35), at=(0, HL / 2, 0.17), mi=I['concrete'])
    # door head: a flashing box over the opening carrying the top track, the bottom track in the slab
    mb.box((DOOR_W + 0.3, 0.75, 0.55), at=(0, -HL / 2 - 0.25, DOOR_H + 0.3), mi=I['galv_wall'])
    mb.box((DOOR_W + 0.4, 0.8, 0.06), at=(0, -HL / 2 - 0.25, DOOR_H + 0.6), mi=I['steel_grey'])
    mb.box((DOOR_W * 2 + 1.8, 0.16, 0.04), at=(0, -HL / 2 - 0.15, 0.02), mi=I['steel_dark'])
    mb.box((DOOR_W * 2 + 2.4, 1.6, 0.12), at=(0, -HL / 2 - 0.5, -0.04), mi=I['concrete'])
    # joint cover strips over the arch sheets, and an eave flashing at the base of the arch
    for y in (-HL / 2 + 0.1, -5.0, 0.0, 5.0, HL / 2 - 0.1):
        prof = ellipse_arch(HW + 0.06, HH + 0.04, 24)
        mb.tube([(x, y, z) for x, z in prof], [0.05] * len(prof), seg=4, mi=I['steel_grey'])
    for s in (-1, 1):
        mb.box((0.12, HL + 0.2, 0.1), at=(s * (HW / 2 + 0.02), 0, 0.42), mi=I['steel_grey'])
    for y in (-4.0, 4.0):
        mb.cyl(0.32, 0.32, 0.5, at=(0, y, HH - 0.05), seg=14, mi=I['steel_grey'])
        mb.cyl(0.45, 0.1, 0.3, at=(0, y, HH + 0.45), seg=14, mi=I['steel_grey'])
    # translucent skylight sheets on both flanks
    for s in (-1, 1):
        for y in (-6, 0, 6):
            t = math.radians(52)
            x = s * HW / 2 * math.cos(t); z = HH * math.sin(t)
            slope = math.atan2(HH * math.cos(t), HW / 2 * math.sin(t))
            mb.box((0.9, 3.6, 0.03), at=(x * 1.004, y, z * 1.004 + 0.02), rot=(0, s * slope, 0), mi=I['canvas'])
    mb.box((1.0, 0.12, 2.1), at=(5.5, HL / 2 + 0.02, 1.05), mi=I['steel_red'])
    for x in (-5.0, -2.0):
        mb.box((1.4, 0.1, 1.0), at=(x, HL / 2 + 0.02, 1.9), mi=I['glass'])
    mb.box((0.6, 0.25, 0.12), at=(0, -HL / 2 - 0.25, DOOR_H + 0.6), mi=I['steel_dark'])
    mb.box((0.5, 0.2, 0.03), at=(0, -HL / 2 - 0.25, DOOR_H + 0.53), mi=I['lamp'])
    shell = mb.obj(f'{name}.Shell', c, mats, parent=root, sharp=40)
    doors = []
    for nm_, s in (('DoorL', -1), ('DoorR', 1)):
        d = C.MB()
        import env_arch as AR
        lw = DOOR_W / 2 + 0.1
        d.box((lw, 0.1, DOOR_H + 0.05), at=(0, 0.02, (DOOR_H + 0.05) / 2), mi=I['steel_dark'])
        AR.corr_sheet(d.bm, (-lw / 2, -0.04, 0.1), (1, 0, 0), (0, 0, 1), lw, DOOR_H - 0.15, I['galv_wall'], (0, -1, 0), pitch=0.15, amp=0.014)
        for z in (0.06, DOOR_H / 2, DOOR_H - 0.06):
            d.box((lw, 0.08, 0.14), at=(0, -0.09, z), mi=I['steel_dark'])
        for x in (-lw / 2 + 0.06, lw / 2 - 0.06):
            d.box((0.12, 0.08, DOOR_H + 0.05), at=(x, -0.09, (DOOR_H + 0.05) / 2), mi=I['steel_dark'])
        d.box((lw - 0.2, 0.03, 0.06), at=(0, -0.13, DOOR_H / 2 + 0.05), rot=(0, math.atan2(DOOR_H / 2 - 0.2, lw - 0.3), 0), mi=I['steel_dark'])
        d.box((0.08, 0.2, 0.5), at=(-s * (DOOR_W / 4 - 0.3), -0.16, 1.2), mi=I['steel_dark'])
        for x in (-lw / 3, lw / 3):
            d.cyl(0.09, 0.09, 0.08, at=(x, -0.02, DOOR_H + 0.04), seg=8, mi=I['steel_grey'])
        o = d.obj(f'{name}.{nm_}', c, mats, parent=root, at=(s * DOOR_W / 4, -HL / 2 - 0.15, 0), sharp=40)
        o['slide_open_x'] = s * (DOOR_W / 2 + 0.2)
        doors.append(o)
    C.node(f'{name}.DoorLight', c, root, at=(0, -HL / 2 - 0.4, DOOR_H + 0.5))
    root['kind'] = 'hangar'
    return A.finish(name, CAT, [(name, [shell] + doors, 2048, dict(drip=0.8, drip_len=3.0))], lod1_target=480)


# ---------------------------------------------------------------- hangar interior (for the hangar scene)
def hangar_interior():
    name = 'hangar_interior'
    c, root = C.asset(name, CAT)
    M = lib(name, ['galv', 'galv_wall', 'floor_polish', 'steel_grey', 'steel_dark', 'paint_yellow'],
            galv=dict(axis='Y', grime=0.9, streak=0.2), galv_wall=dict(axis='X', grime=0.9), floor_polish=dict(grime=0.0))
    lamp = Mt.keep('LampBulb', (1.0, 0.95, 0.85), emission=(1.0, 0.92, 0.75, 12.0))
    mats = list(M.values()) + [lamp]
    I = idx(M, ['lamp'])
    mb = C.MB()
    arch_surface(mb, HW - 0.2, HH - 0.1, -HL / 2, HL / 2, 32, 9, I['galv'], inward=True)
    end_wall(mb, HW - 0.2, HH - 0.1, -HL / 2, 32, I['galv_wall'], door=(DOOR_W / 2, DOOR_H), facing=1)
    end_wall(mb, HW - 0.2, HH - 0.1, HL / 2, 32, I['galv_wall'], facing=-1)
    shell = mb.obj(f'{name}.Shell', c, mats, parent=root, sharp=40)
    fb = C.MB()
    fb.box((HW - 0.2, HL, 0.1), at=(0, 0, -0.05), mi=I['floor_polish'])
    for s in (-1, 1):
        fb.box((0.1, HL - 2, 0.004), at=(s * (HW / 2 - 2.6), 0.5, 0.002), mi=I['paint_yellow'])
    fb.box((HW - 5.4, 0.1, 0.004), at=(0, HL / 2 - 1.5, 0.002), mi=I['paint_yellow'])
    floor = fb.obj(f'{name}.Floor', c, mats, parent=root, sharp=40)
    tb = C.MB()
    prof = ellipse_arch(HW - 0.6, HH - 0.4, 20)
    for y in (-8, -4, 0, 4, 8):
        for i in range(len(prof) - 1):
            (x0, z0), (x1, z1) = prof[i], prof[i + 1]
            L = math.hypot(x1 - x0, z1 - z0); ang = math.atan2(z1 - z0, x1 - x0)
            tb.box((L + 0.02, 0.22, 0.3), at=((x0 + x1) / 2, y, (z0 + z1) / 2), rot=(0, -ang, 0), mi=I['steel_grey'])
        zt = 5.4
        xt = (HW / 2 - 0.4) * math.sqrt(1 - (zt / (HH - 0.4)) ** 2)
        tb.box((2 * xt, 0.16, 0.2), at=(0, y, zt), mi=I['steel_grey'])
        for k in range(-3, 4):
            x = k * xt / 4
            ztop = (HH - 0.4) * math.sqrt(max(0, 1 - (x / (HW / 2 - 0.3)) ** 2)) - 0.15
            if ztop - zt > 0.3:
                tb.box((0.08, 0.08, ztop - zt), at=(x, y, (zt + ztop) / 2), mi=I['steel_grey'])
    for i in range(2, len(prof) - 2, 2):
        x, z = prof[i]
        tb.box((0.1, HL, 0.14), at=(x * 0.985, 0, z * 0.985 - 0.05), mi=I['steel_dark'])
    trusses = tb.obj(f'{name}.Trusses', c, mats, parent=root, sharp=40)
    doors = []
    for nm_, s in (('DoorL', -1), ('DoorR', 1)):
        d = C.MB()
        d.box((DOOR_W / 2 + 0.1, 0.12, DOOR_H + 0.05), at=(0, 0, (DOOR_H + 0.05) / 2), mi=I['galv_wall'])
        d.box((DOOR_W / 2 + 0.1, 0.16, 0.12), at=(0, 0, DOOR_H - 0.06), mi=I['steel_dark'])
        doors.append(d.obj(f'{name}.{nm_}', c, mats, parent=root, at=(s * (DOOR_W / 4 + DOOR_W / 2 + 0.2), -HL / 2 - 0.3, 0), sharp=40))
    shell_objs = [shell, floor, trusses] + doors
    P = Mt.lib(name + 'p', ['wood_dark', 'steel_grey', 'steel_red', 'steel_yellow', 'steel_blue', 'rubber', 'canvas',
                            'oil_drum_blue', 'oil_drum_red', 'paint_black', 'lamp_white', 'steel_green'])
    pm = list(P.values()) + [lamp]
    J = idx(P, ['lamp'])
    props = []

    def add(b, nm_, at, rot=0.0):
        o = b.obj(f'{name}.{nm_}', c, pm, parent=root, at=at, sharp=40)
        o.rotation_euler = (0, 0, rot)
        props.append(o)

    def bench(nm_, at, rot):
        b = C.MB()
        b.box((2.2, 0.75, 0.06), at=(0, 0, 0.9), mi=J['wood_dark'])
        for x in (-1.0, 1.0):
            for y in (-0.3, 0.3):
                b.box((0.05, 0.05, 0.88), at=(x, y, 0.44), mi=J['steel_grey'])
        b.box((2.1, 0.7, 0.03), at=(0, 0, 0.25), mi=J['steel_grey'])
        b.box((2.2, 0.03, 1.0), at=(0, 0.38, 1.45), mi=J['canvas'])
        for k in range(9):
            b.box((0.04, 0.03, 0.18 + 0.1 * (k % 3)), at=(-0.9 + k * 0.22, 0.35, 1.5), mi=J['steel_grey'])
        b.box((0.22, 0.16, 0.14), at=(0.85, -0.25, 1.0), mi=J['steel_blue'])
        b.box((0.5, 0.3, 0.25), at=(-0.6, 0.05, 1.05), mi=J['steel_red'])
        b.box((0.3, 0.3, 0.3), at=(0.2, 0.15, 1.08), mi=J['canvas'])
        add(b, nm_, at, rot)

    def shelf(nm_, at, rot, seed):
        rng = np.random.default_rng(seed)
        b = C.MB()
        for x in (-0.95, 0.95):
            for y in (-0.25, 0.25):
                b.box((0.04, 0.04, 2.2), at=(x, y, 1.1), mi=J['steel_green'])
        for z in (0.15, 0.7, 1.25, 1.8, 2.15):
            b.box((1.95, 0.55, 0.03), at=(0, 0, z), mi=J['steel_green'])
            if z < 2.1:
                x = -0.85
                while x < 0.75:
                    w = 0.2 + 0.3 * rng.random(); h = 0.15 + 0.3 * rng.random()
                    kind = str(rng.choice(['canvas', 'steel_red', 'steel_blue', 'paint_black', 'steel_yellow'], p=[0.5, 0.15, 0.1, 0.1, 0.15]))
                    if kind in ('steel_red', 'steel_blue', 'steel_yellow'):
                        b.cyl(min(w, 0.3) / 2, min(w, 0.3) / 2, h, at=(x + w / 2, rng.normal(0, 0.05), z + 0.015), seg=10, mi=J[kind])
                    else:
                        b.box((w, 0.4, h), at=(x + w / 2, 0, z + 0.015 + h / 2), mi=J[kind])
                    x += w + 0.05
        add(b, nm_, at, rot)

    def drums(nm_, at):
        b = C.MB()
        for (x, y, k) in ((0, 0, 'oil_drum_blue'), (0.62, 0.05, 'oil_drum_red'), (0.3, 0.55, 'oil_drum_blue'), (-0.6, 0.3, 'oil_drum_red')):
            b.cyl(0.29, 0.29, 0.88, at=(x, y, 0), seg=18, mi=J[k])
            b.cyl(0.05, 0.05, 0.02, at=(x + 0.15, y, 0.88), seg=8, mi=J['paint_black'])
        b.cyl(0.29, 0.29, 0.88, at=(-0.2, -0.5, 0.29), rot=(math.pi / 2, 0, 0.4), seg=18, mi=J['oil_drum_red'])
        add(b, nm_, at)

    def tug(nm_, at, rot):
        b = C.MB()
        b.box((2.0, 1.1, 0.55), at=(0, 0, 0.55), mi=J['steel_yellow'], bevel=0.04)
        b.box((0.8, 1.0, 0.35), at=(0.55, 0, 1.0), mi=J['steel_yellow'], bevel=0.04)
        b.box((0.45, 0.5, 0.12), at=(-0.35, 0, 0.9), mi=J['paint_black'])
        b.box((0.45, 0.08, 0.45), at=(-0.6, 0, 1.15), mi=J['paint_black'])
        b.cyl(0.03, 0.03, 0.5, at=(0.05, 0, 0.85), rot=(0, -0.5, 0), seg=6, mi=J['paint_black'])
        b.cyl(0.18, 0.18, 0.03, at=(0.18, 0, 1.28), rot=(0, -0.5, 0), seg=14, mi=J['paint_black'])
        for x in (-0.65, 0.65):
            for y in (-0.72, 0.5):
                b.cyl(0.27, 0.27, 0.22, at=(x, y + 0.22, 0.27), rot=(math.pi / 2, 0, 0), seg=16, mi=J['rubber'])
        b.box((1.0, 0.08, 0.08), at=(-1.45, 0, 0.45), mi=J['steel_grey'])
        b.box((0.08, 0.5, 0.08), at=(-1.95, 0, 0.45), mi=J['steel_grey'])
        b.box((0.2, 1.12, 0.15), at=(1.05, 0, 0.4), mi=J['paint_black'])
        for y in (-0.35, 0.35):
            b.cyl(0.06, 0.06, 0.04, at=(1.15, y, 1.0), rot=(0, math.pi / 2, 0), seg=10, mi=J['lamp_white'])
        add(b, nm_, at, rot)

    def chest(nm_, at, rot):
        b = C.MB()
        b.box((1.1, 0.5, 0.9), at=(0, 0, 0.55), mi=J['steel_red'], bevel=0.01)
        for z in (0.35, 0.55, 0.75, 0.9):
            b.box((1.0, 0.02, 0.02), at=(0, -0.26, z), mi=J['steel_grey'])
        b.box((1.1, 0.5, 0.35), at=(0, 0, 1.2), mi=J['steel_red'], bevel=0.01)
        for x in (-0.45, 0.45):
            for y in (-0.18, 0.18):
                b.cyl(0.05, 0.05, 0.04, at=(x, y + 0.02, 0.05), rot=(math.pi / 2, 0, 0), seg=8, mi=J['rubber'])
        add(b, nm_, at, rot)

    bench('Bench_1', (-HW / 2 + 1.6, -2.5, 0), math.pi / 2)
    bench('Bench_2', (-HW / 2 + 1.6, 1.5, 0), math.pi / 2)
    shelf('Shelf_1', (HW / 2 - 1.7, 3.0, 0), -math.pi / 2, 1)
    shelf('Shelf_2', (HW / 2 - 1.7, 5.2, 0), -math.pi / 2, 2)
    shelf('Shelf_3', (-3.0, HL / 2 - 0.5, 0), math.pi, 3)
    drums('Drums', (HW / 2 - 2.0, -4.0, 0))
    tug('Tug', (4.5, -6.5, 0), 0.5)
    chest('ToolChest', (-HW / 2 + 1.9, 5.0, 0), math.pi / 2)
    lb = C.MB()
    k = 0
    for y in (-8, 0, 8):
        for x in (-4.5, 4.5):
            k += 1
            lb.cyl(0.008, 0.008, 1.2, at=(x, y, 4.2), seg=4, mi=J['paint_black'])
            lb.cyl(0.38, 0.06, 0.28, at=(x, y, 3.95), seg=16, mi=J['steel_grey'])
            lb.cyl(0.3, 0.3, 0.01, at=(x, y, 3.94), seg=16, mi=J['lamp'])
            C.node(f'{name}.Light_{k}', c, root, at=(x, y, 3.85))
    lamps = lb.obj(f'{name}.Lamps', c, pm, parent=root, sharp=40)
    root['kind'] = 'hangar_interior'
    return A.finish(name, CAT, [(name, shell_objs, 2048), (name + '_props', props + [lamps], 1024)])


# ---------------------------------------------------------------- terminal / office with veranda
def terminal():
    """the strip's office and passenger shelter: rendered walls on a slab, aluminium sliding windows, a corrugated
    roof with gutters and downpipes, a deep front veranda on timber posts with a railing, a blank sign board on the
    veranda beam, steps, a bench, two AC units, a rain tank"""
    import env_arch as AR
    from env_village import mats, rect_walls, finish_building
    name = 'terminal'
    c, root = C.asset(name, CAT)
    mats_, I = mats(name, {
        'wall': ('plaster_white', dict(col='#e0dbcf', streak=0.45, splash=1.0, var=0.1)),
        'band': ('plaster_white', dict(col='#7d7a72', splash=1.0)),
        'alu': ('alu', dict(col='#b6b8b6', pattern=None, metal=0.7, rough=0.4, streak=0.2)),
        'glass': ('glass', {}),
        'leaf': ('plank_blue', dict(col='#3e627c', pattern='vplanks', axis='X', board=0.12, wear=0.3)),
        'roof': ('ROOF', dict(col='#5a261c', rust=0.8, fade=0.35, fade_col='#7a6258', axis='X', zeave=3.6, zridge=5.0)),
        'ridge': ('ROOF', dict(col='#5a261c', rust=0.8, fade=0.35, fade_col='#7a6258', axis='X')),
        'vroof': ('ROOF', dict(col='#a3a7a6', rust=0.4, fade=0.1, axis='X', metal=0.6, zeave=3.0, zridge=3.6)),
        'soffit': ('paint_white', dict(col='#d2cdc0', grime=0.9)),
        'fascia': ('paint_white', dict(col='#e2ded3', wear=0.3)),
        'gutter': ('steel_grey', dict(col='#8e9293', rust=0.3, metal=0.5)),
        'slab': ('concrete', dict(pattern=None, splash=1.0, streak=0.3)),
        'deck': ('wood_deck', dict(axis='X', board=0.14, splash=0.0)),
        'post': ('wood_post', dict(col='#7a6a55', splash=0.8)),
        'rail': ('paint_white', dict(col='#e6e3da', wear=0.3)),
        'sign': ('paint_blue', dict(col='#2f5679', streak=0.3, wear=0.2)),
        'tank': ('galv', dict(pattern='corrugate', axis='Z', period=0.068, depth=0.008, streak=0.5, rust=0.3)),
        'ac': ('paint_white', dict(col='#d9d7cf', streak=0.3)),
        'dark': ('paint_black', {}),
        'bracket': ('steel_grey', dict(rust=0.5)),
    })
    W, D, WH, fl = 14.0, 8.0, 3.2, 0.45
    ze = fl + WH
    mb = C.MB(); mbR = C.MB()
    VD = 2.6
    mb.box((W + 0.4, D + 0.4, fl), at=(0, 0, fl / 2), mi=I['slab'])
    F, R, B, L = rect_walls(W, D)
    win = dict(kind='win', w=1.5, h=1.3, z=fl + 1.0, frame=I['alu'], glass=I['glass'], sill_mi=I['slab'], rev=0.14, fw=0.05)
    door = dict(kind='door', w=1.0, h=2.15, z=fl, frame=I['alu'], leaf=I['leaf'], handle=I['dark'], sill_mi=I['slab'], rev=0.14)
    gdoor = dict(door, w=1.8, leaves=2, leaf=I['glass'])
    AR.wall(mb, F, fl, ze + 0.08, I['wall'], [dict(win, u=1.8), dict(win, u=4.4), dict(gdoor, u=W / 2), dict(win, u=W - 4.4), dict(win, u=W - 1.8)])
    AR.wall(mb, R, fl, ze + 0.08, I['wall'], [dict(win, u=D / 2 - 1.2, w=1.2), dict(win, u=D / 2 + 1.2, w=1.2)])
    AR.wall(mb, B, fl, ze + 0.08, I['wall'], [dict(win, u=2.0), dict(door, u=W / 2 - 3.8), dict(win, u=W / 2 + 0.5, w=0.7, h=0.7, z=fl + 1.6), dict(win, u=W - 2.0)])
    AR.wall(mb, L, fl, ze + 0.08, I['wall'], [dict(win, u=D / 2, w=1.2)])
    for Wl in (F, R, B, L):
        segs = [(0, Wl.L)]
        if Wl is F:
            segs = [(0, W / 2 - 0.9), (W / 2 + 0.9, W)]
        if Wl is B:
            segs = [(0, W / 2 - 4.3), (W / 2 - 3.3, W)]
        for a0, a1 in segs:
            Wl.box(mb, (a0 + a1) / 2, fl + 0.22, 0.012, a1 - a0, 0.024, 0.44, I['band'])
    p = 18; t = math.tan(math.radians(p))
    for Wl in (R, L):
        AR.gable_face(mb, Wl, ze + 0.08, D / 2 * t, I['wall'])
        Wl.box(mb, Wl.L / 2, ze + 0.08 + D / 2 * t * 0.4, 0.03, 0.6, 0.06, 0.35, I['alu'])
    zr, zE, half = AR.roof_gable(mbR, mb, W, D, ze, p, I, ov=0.6, ovg=0.5, along='X', pitch=0.17)
    # veranda: deck on the slab edge, posts, beam with the sign board, skillion roof, railing either side of the steps
    mb.box((W + 0.4, VD, 0.12), at=(0, -D / 2 - VD / 2, fl - 0.06), mi=I['deck'])
    mb.box((W + 0.4, 0.2, fl - 0.12), at=(0, -D / 2 - VD + 0.1, (fl - 0.12) / 2), mi=I['slab'])
    vy = -D / 2 - VD + 0.15
    vz = ze - 0.35
    for x in np.linspace(-W / 2, W / 2, 6):
        mb.box((0.15, 0.15, vz - fl), at=(x, vy, fl + (vz - fl) / 2), mi=I['post'])
        mb.box((0.06, 0.6, 0.06), at=(x, vy + 0.25, vz - 0.25), rot=(-0.78, 0, 0), mi=I['post'])
    mb.box((W + 0.3, 0.16, 0.22), at=(0, vy, vz + 0.04), mi=I['post'])
    AR.skillion(mbR, mb, -W / 2 - 0.35, W / 2 + 0.35, -D / 2, vy - 0.4, ze - 0.2, vz + 0.2, I, sheet='vroof', pitch=0.2)
    mb.box((3.0, 0.05, 0.55), at=(0, vy - 0.11, vz + 0.42), mi=I['sign'])
    mb.box((3.1, 0.03, 0.62), at=(0, vy - 0.09, vz + 0.42), mi=I['rail'])
    for s_ in (-1, 1):
        AR.railing(mb, (s_ * 1.2, vy), (s_ * (W / 2 - 0.05), vy), fl, 0.95, I['rail'], spacing=0.26)
    AR.steps(mb, F, W / 2, 3, fl / 3, 0.3, 2.2, I['slab'], o0=VD)
    # bench, AC units on the back wall, rain tank at the end
    mb.box((1.8, 0.42, 0.05), at=(-3.6, -D / 2 - 0.45, fl + 0.45), mi=I['post'])
    mb.box((1.8, 0.05, 0.35), at=(-3.6, -D / 2 - 0.22, fl + 0.75), mi=I['post'])
    for x in (-4.6, -2.6):
        mb.box((0.06, 0.4, 0.45), at=(x, -D / 2 - 0.45, fl + 0.22), mi=I['post'])
    AR.ac_unit(mb, B, 4.0, fl + 0.9, I)
    AR.ac_unit(mb, B, 9.0, fl + 0.9, I)
    tz = AR.tank(mb, (-W / 2 - 1.3, 1.8, 0.0), 0.9, 1.8, I['tank'], I['slab'], stand_h=0.5)
    gy = half + 0.09; gz = zE - 0.18
    AR.downpipe(mb, [(-W / 2 + 0.2, gy, gz), (-W / 2 + 0.2, gy, gz - 0.3), (-W / 2 - 0.9, 2.3, tz + 0.6), (-W / 2 - 1.15, 2.0, tz + 0.12)], I['gutter'])
    AR.downpipe(mb, [(W / 2 - 0.2, gy, gz), (W / 2 - 0.2, gy, gz - 0.3), (W / 2 - 0.3, D / 2 + 0.07, gz - 0.6), (W / 2 - 0.3, D / 2 + 0.07, 0.3),
                     (W / 2 - 0.3, D / 2 + 0.3, 0.06)], I['gutter'])
    root['kind'] = 'terminal'
    return finish_building(name, root, c, mb, mbR, mats_, 'Building', 700, cat=CAT)


# ---------------------------------------------------------------- control tower
def control_tower():
    """a 10 m board-marked concrete shaft with recessed stair windows and a door under a canopy, a walkway on
    cantilevered brackets with a railing, an octagonal cab: concrete parapet, raked glazing between steel mullions,
    an overhanging roof with a fascia, antenna mast, rotating beacon (empty `Beacon`), AC units"""
    import env_arch as AR
    from env_village import mats, rect_walls, finish_building
    name = 'control_tower'
    c, root = C.asset(name, CAT)
    mats_, I = mats(name, {
        'conc': ('concrete', dict(col='#a29e95', pattern='panels', panel=1.2, streak=0.8, streak_col='#3a372f', splash=1.0, var=0.18)),
        'slab': ('concrete', dict(col='#9a968d', pattern=None, streak=0.6, splash=0.0)),
        'glass': ('glass', dict(col='#1c2b33', rough=0.04)),
        'steel': ('steel_dark', dict(col='#3b3e41', rust=0.25)),
        'rail': ('paint_white', dict(col='#dedbd2', wear=0.3, rust=0.2)),
        'leaf': ('steel_grey', dict(col='#5d6b75', pattern='panels', panel=0.5, rust=0.3)),
        'roof': ('paint_white', dict(col='#d7d3c9', streak=0.6)),
        'ac': ('paint_white', dict(col='#d9d7cf', streak=0.3)),
        'dark': ('paint_black', {}),
        'bracket': ('steel_grey', dict(rust=0.5)),
    })
    beacon = Mt.keep('Beacon', (1.0, 0.25, 0.1), emission=(1.0, 0.2, 0.05, 8.0))
    mats_ = mats_ + [beacon]; I['beacon'] = len(mats_) - 1
    mb = C.MB(); mbR = C.MB()
    S = 4.6; H = 10.0
    walls = rect_walls(S, S)
    sw = dict(kind='win', w=0.9, h=1.1, frame=I['steel'], glass=I['glass'], sill_mi=I['slab'], rev=0.22, mullion=False)
    door = dict(kind='door', u=S / 2, w=1.1, h=2.2, z=0.0, frame=I['steel'], leaf=I['leaf'], handle=I['dark'], sill_mi=I['slab'], rev=0.22)
    for k, Wl in enumerate(walls):
        ops = [dict(sw, u=S / 2 + (0.8 if k % 2 else -0.8), z=3.4), dict(sw, u=S / 2 - (0.8 if k % 2 else -0.8), z=6.6)]
        if k == 0:
            ops.append(door)
        AR.wall(mb, Wl, 0.0, H, I['conc'], ops)
    mb.box((S + 0.3, S + 0.3, 0.25), at=(0, 0, 0.12), mi=I['slab'])
    mb.box((1.8, 0.9, 0.14), at=(0, -S / 2 - 0.45, 2.5), mi=I['slab'])
    AR.steps(mb, walls[0], S / 2, 1, 0.12, 0.4, 1.6, I['slab'], o0=0.0)
    # walkway slab on brackets, railing
    PW = 7.4
    mb.box((PW, PW, 0.25), at=(0, 0, H + 0.125), mi=I['slab'])
    for Wl in walls:
        for u in (0.4, S - 0.4):
            Wl.box(mb, u, H - 0.45, 0.6, 0.18, 1.3, 0.7, I['slab'], rx=0.0)
    hw = PW / 2 - 0.08
    corners = [(-hw, -hw), (hw, -hw), (hw, hw), (-hw, hw)]
    for k in range(4):
        a, b = corners[k], corners[(k + 1) % 4]
        AR.railing(mb, a, b, H + 0.25, 1.05, I['rail'], spacing=0.6, bal=0.04, top=0.06)
        mb.box((0.06, 0.06, 1.05), at=(a[0], a[1], H + 0.25 + 0.52), mi=I['rail'])
    # cab: octagonal concrete parapet, raked glazing, mullions, roof with fascia
    n = 8; r0, r1 = 2.9, 3.25; zc0 = H + 0.25; zg0 = zc0 + 0.95; zc1 = zg0 + 2.0
    ang = [2 * math.pi * k / n + math.pi / 8 for k in range(n)]
    rc = r0 / math.cos(math.pi / 8)
    mb.cyl(rc, rc, zg0 - zc0, at=(0, 0, zc0), rot=(0, 0, math.pi / 8), seg=8, mi=I['conc'], caps=False)
    bm = mb.bm
    low = [Vector((r0 / math.cos(math.pi / 8) * math.cos(a), r0 / math.cos(math.pi / 8) * math.sin(a), zg0)) for a in ang]
    hi_ = [Vector((r1 / math.cos(math.pi / 8) * math.cos(a), r1 / math.cos(math.pi / 8) * math.sin(a), zc1)) for a in ang]
    for k in range(n):
        mid = (low[k] + low[(k + 1) % n]) / 2
        AR.face(bm, [low[k], low[(k + 1) % n], hi_[(k + 1) % n], hi_[k]], Vector((mid.x, mid.y, 0)), I['glass'])
        mb.tube([tuple(low[k]), tuple(hi_[k])], [0.06, 0.06], seg=4, mi=I['steel'])
        mb.tube([tuple(low[k] * 1.005 + Vector((0, 0, 0.02))), tuple(low[(k + 1) % n] * 1.005 + Vector((0, 0, 0.02)))], [0.04, 0.04], seg=4, mi=I['steel'])
    rr = r1 / math.cos(math.pi / 8) + 0.55
    mb.cyl(rr, rr, 0.32, at=(0, 0, zc1), rot=(0, 0, math.pi / 8), seg=8, mi=I['roof'])
    mb.cyl(rr + 0.02, rr + 0.02, 0.12, at=(0, 0, zc1 + 0.32), rot=(0, 0, math.pi / 8), seg=8, mi=I['steel'], caps=False)
    mb.cyl(rr - 0.4, rr - 0.4, 0.15, at=(0, 0, zc1 + 0.32), rot=(0, 0, math.pi / 8), seg=8, mi=I['slab'])
    # mast, beacon, aerials, AC units on the walkway, a roof ladder
    mb.cyl(0.06, 0.035, 4.0, at=(1.3, 0.9, zc1 + 0.47), seg=6, mi=I['steel'])
    for z in (zc1 + 2.0, zc1 + 3.2):
        mb.box((0.9, 0.04, 0.04), at=(1.3, 0.9, z), mi=I['steel'])
    mb.cyl(0.13, 0.13, 0.08, at=(0, 0, zc1 + 0.47), seg=10, mi=I['steel'])
    mb.cyl(0.11, 0.11, 0.22, at=(0, 0, zc1 + 0.55), seg=10, mi=I['beacon'])
    mb.box((0.9, 0.4, 0.6), at=(-1.6, -0.9, zc1 + 0.77), mi=I['ac'])
    for (x, y, a) in ((3.25, 0.5, 0.0), (-3.25, -1.0, math.pi)):
        mb.box((0.8, 0.35, 0.6), at=(x - 0.15 * math.cos(a), y, H + 0.55), mi=I['ac'])
        mb.cyl(0.2, 0.2, 0.01, at=(x - 0.15 * math.cos(a) + 0.18 * math.cos(a), y - 0.1, H + 0.55), rot=(0, math.pi / 2, 0), seg=12, mi=I['dark'])
    for y in (-0.25, 0.25):
        mb.box((0.04, 0.04, zc1 - H + 0.4), at=(-3.45, y, H + (zc1 - H + 0.4) / 2 + 0.25), mi=I['steel'])
    for k in range(9):
        mb.box((0.04, 0.5, 0.03), at=(-3.45, 0, H + 0.5 + k * 0.35), mi=I['steel'])
    # conduit and a cable tray down one face
    walls[1].box(mb, 1.0, H / 2, 0.06, 0.14, 0.08, H, I['steel'])
    C.node(f'{name}.Beacon', c, root, at=(0, 0, zc1 + 0.66))
    root['kind'] = 'control_tower'
    return finish_building(name, root, c, mb, mbR, mats_, 'Tower', 700, cat=CAT)


# ---------------------------------------------------------------- windsock
def windsock():
    name = 'windsock'
    c, root = C.asset(name, CAT)
    M = lib(name, ['steel_grey', 'paint_orange', 'sail', 'concrete', 'paint_white', 'paint_red'])
    mats = list(M.values())
    I = idx(M)
    PH = 7.0
    mb = C.MB()
    mb.box((0.8, 0.8, 0.25), at=(0, 0, 0.12), mi=I['concrete'])
    for k in range(7):
        mb.cyl(0.075 - k * 0.004, 0.075 - (k + 1) * 0.004, (PH - 0.25) / 7, at=(0, 0, 0.25 + k * (PH - 0.25) / 7), seg=10, mi=I['paint_red'] if k % 2 else I['paint_white'])
    mb.cyl(0.06, 0.06, 0.25, at=(0, 0, PH), seg=10, mi=I['steel_grey'])
    pole = mb.obj(f'{name}.Pole', c, mats, parent=root, sharp=40)
    sb = C.MB()
    sb.cyl(0.04, 0.04, 0.2, at=(0, 0, -0.1), seg=8, mi=I['steel_grey'])
    sb.tube([(0, 0, 0.0), (0.3, 0, 0.0)], [0.025, 0.025], seg=6, mi=I['steel_grey'])
    ring = [(0.3, 0.45 * math.cos(a), 0.45 * math.sin(a)) for a in np.linspace(0, 2 * math.pi, 17)]
    sb.tube(ring, [0.018] * 17, seg=5, mi=I['steel_grey'])
    L = 3.0
    for k in range(5):
        x0 = 0.3 + k * L / 5
        r0 = 0.45 - 0.23 * k / 5; r1 = 0.45 - 0.23 * (k + 1) / 5
        sb.cyl(r0, r1, L / 5, at=(x0, 0, -0.03 * k), rot=(0, math.pi / 2, 0), seg=16, mi=I['paint_orange'] if k % 2 == 0 else I['sail'], caps=False)
    sock = sb.obj(f'{name}.Sock', c, mats, parent=root, at=(0, 0, PH + 0.2), sharp=50)
    root['kind'] = 'windsock'
    C.bake(name, [pole, sock], 512)
    bpy.data.materials[f'{name}.Baked'].use_backface_culling = False
    r = C.ship(name, CAT, quality=80)
    C.save()
    return r


# ---------------------------------------------------------------- runway edge light, PAPI, strip markers
def edge_light():
    name = 'runway_edge_light'
    c, root = C.asset(name, CAT)
    M = lib(name, ['steel_dark', 'paint_yellow', 'steel_grey'])
    lens = Mt.keep('EdgeLens', (1.0, 0.92, 0.7), rough=0.1, emission=(1.0, 0.85, 0.55, 4.0))
    I = idx(M, ['lens'])
    mb = C.MB()
    mb.cyl(0.11, 0.11, 0.06, seg=10, mi=I['steel_dark'])
    mb.cyl(0.03, 0.03, 0.26, at=(0, 0, 0.06), seg=8, mi=I['paint_yellow'])
    mb.cyl(0.055, 0.055, 0.04, at=(0, 0, 0.31), seg=10, mi=I['steel_grey'])
    mb.cyl(0.05, 0.035, 0.1, at=(0, 0, 0.35), seg=10, mi=I['lens'])
    o = mb.obj(f'{name}.Light', c, list(M.values()) + [lens], parent=root, sharp=40)
    C.node(f'{name}.Glow', c, root, at=(0, 0, 0.4))
    root['kind'] = 'edge_light'
    return A.finish(name, CAT, [(name, [o], 256)])


def papi():
    name = 'papi'
    c, root = C.asset(name, CAT)
    M = lib(name, ['paint_yellow', 'steel_dark', 'concrete', 'steel_grey'])
    lens = Mt.keep('PAPILens', (1.0, 1.0, 1.0), rough=0.05, emission=(1.0, 1.0, 1.0, 5.0))
    I = idx(M)
    mb = C.MB()
    mb.box((1.6, 0.9, 0.12), at=(0, 0, 0.06), mi=I['concrete'])
    for x in (-0.45, 0.45):
        for y in (-0.25, 0.25):
            mb.cyl(0.035, 0.035, 0.45, at=(x, y, 0.12), seg=6, mi=I['steel_grey'])
    mb.box((1.2, 0.7, 0.45), at=(0, 0, 0.8), mi=I['paint_yellow'], bevel=0.02)
    mb.box((1.25, 0.8, 0.05), at=(0, -0.05, 1.05), mi=I['paint_yellow'])
    for x in (-0.28, 0.28):
        mb.cyl(0.14, 0.14, 0.12, at=(x, -0.45, 0.8), rot=(math.pi / 2, 0, 0), seg=14, mi=I['steel_dark'])
    body = mb.obj(f'{name}.Housing', c, list(M.values()), parent=root, sharp=40)
    lb = C.MB()
    for x in (-0.28, 0.28):
        lb.cyl(0.11, 0.11, 0.02, at=(x, -0.465, 0.8), rot=(math.pi / 2, 0, 0), seg=14, mi=0)
    lb.obj(f'{name}.Lens', c, [lens], parent=root, sharp=40)
    root['kind'] = 'papi'
    return A.finish(name, CAT, [(name, [body], 512)])


def markers():
    out = {}
    name = 'strip_marker_board'
    c, root = C.asset(name, CAT)
    M = lib(name, ['paint_white', 'wood_post'])
    mb = C.MB()
    mb.box((1.6, 0.08, 0.32), at=(0, 0, 0.3), mi=0, bevel=0.01)
    for x in (-0.6, 0.6):
        mb.box((0.06, 0.06, 0.45), at=(x, 0.07, 0.2), mi=1)
    o = mb.obj(f'{name}.Board', c, list(M.values()), parent=root, sharp=40)
    root['kind'] = 'marker'
    out[name] = A.finish(name, CAT, [(name, [o], 256)])
    name = 'strip_marker_tyre'
    c, root = C.asset(name, CAT)
    M = lib(name, ['paint_white'], paint_white=dict(splash=1.0, grime=0.8))
    mb = C.MB()
    R0, r = 0.36, 0.11
    ring = [(R0 * math.cos(a), 0, 0.12 + R0 * math.sin(a)) for a in np.linspace(0, 2 * math.pi, 25)]
    mb.tube(ring, [r] * 25, seg=10, mi=0)
    o = mb.obj(f'{name}.Tyre', c, list(M.values()), parent=root, sharp=60)
    root['kind'] = 'marker'
    out[name] = A.finish(name, CAT, [(name, [o], 256)])
    name = 'strip_marker_cone'
    c, root = C.asset(name, CAT)
    M = lib(name, ['paint_orange', 'paint_white', 'rubber'])
    mb = C.MB()
    mb.box((0.42, 0.42, 0.04), at=(0, 0, 0.02), mi=2)
    for k in range(4):
        r0 = 0.17 - k * 0.035; r1 = 0.17 - (k + 1) * 0.035
        mb.cyl(r0, max(r1, 0.03), 0.175, at=(0, 0, 0.04 + k * 0.175), seg=14, mi=k % 2)
    o = mb.obj(f'{name}.Cone', c, list(M.values()), parent=root, sharp=40)
    root['kind'] = 'marker'
    out[name] = A.finish(name, CAT, [(name, [o], 256)])
    return out


# ---------------------------------------------------------------- apron fence and gate
def fence():
    out = {}
    t = 0.48     # chain-link tile size (m)
    cl = C.texset('K_Chainlink', 'chainlink', alpha_clip=True, double=True)
    name = 'fence_section'
    c, root = C.asset(name, CAT)
    M = lib(name, ['steel_grey', 'concrete'])
    mats = list(M.values()) + [cl]
    L, H = 3.0, 2.0
    mb = C.MB()
    for x in (-L / 2, L / 2):
        mb.cyl(0.03, 0.03, H + 0.35, at=(x, 0, 0), seg=8, mi=0)
        mb.cyl(0.09, 0.09, 0.08, at=(x, 0, -0.04), seg=10, mi=1)
        mb.box((0.04, 0.3, 0.04), at=(x, -0.12, H + 0.25), rot=(-0.6, 0, 0), mi=0)
    mb.tube([(-L / 2, 0, H), (L / 2, 0, H)], [0.02, 0.02], seg=6, mi=0)
    for z in (H + 0.12, H + 0.24, H + 0.36):
        y = -0.08 - (z - H) * 0.5
        mb.tube([(-L / 2, y, z - 0.02), (L / 2, y, z - 0.02)], [0.004, 0.004], seg=4, mi=0)
    frame = mb.obj(f'{name}.Frame', c, mats, parent=root, sharp=40)
    V = [(-L / 2, 0, 0.05), (L / 2, 0, 0.05), (L / 2, 0, H), (-L / 2, 0, H)]
    C.mesh_obj(f'{name}.Mesh', V, [(0, 1, 2, 3)], c, parent=root, uv=[(0, 0.05 / t), (L / t, 0.05 / t), (L / t, H / t), (0, H / t)], mats=[cl])
    root['kind'] = 'fence'
    out[name] = A.finish(name, CAT, [(name, [frame], 256)])
    name = 'fence_gate'
    c, root = C.asset(name, CAT)
    M = lib(name, ['steel_grey', 'concrete', 'paint_red'])
    mats = list(M.values()) + [cl]
    GW = 4.0
    mb = C.MB()
    for x in (-GW / 2 - 0.08, GW / 2 + 0.08):
        mb.cyl(0.05, 0.05, H + 0.35, at=(x, 0, 0), seg=10, mi=0)
        mb.cyl(0.12, 0.12, 0.08, at=(x, 0, -0.04), seg=10, mi=1)
    posts = mb.obj(f'{name}.Posts', c, mats, parent=root, sharp=40)
    leaves = []
    for nm_, s in (('LeafL', -1), ('LeafR', 1)):
        lb = C.MB()
        w = GW / 2 - 0.05
        xa, xb = 0.0, -s * w
        for z in (0.1, H - 0.05):
            lb.tube([(xa, 0, z), (xb, 0, z)], [0.025, 0.025], seg=6, mi=0)
        for x in (xa, xb):
            lb.tube([(x, 0, 0.1), (x, 0, H - 0.05)], [0.025, 0.025], seg=6, mi=0)
        lb.tube([(xa, 0, 0.1), (xb, 0, H - 0.05)], [0.018, 0.018], seg=6, mi=0)
        lb.box((0.5, 0.02, 0.3), at=(xb * 0.5, -0.03, 1.2), mi=2)
        lo_ = lb.obj(f'{name}.{nm_}', c, mats, parent=root, at=(s * GW / 2, 0, 0), sharp=40)
        Vl = [(min(xa, xb), 0.005, 0.1), (max(xa, xb), 0.005, 0.1), (max(xa, xb), 0.005, H - 0.05), (min(xa, xb), 0.005, H - 0.05)]
        C.mesh_obj(f'{name}.{nm_}Mesh', Vl, [(0, 1, 2, 3)], c, parent=lo_, uv=[(0, 0), (w / t, 0), (w / t, H / t), (0, H / t)], mats=[cl])
        leaves.append(lo_)
    root['kind'] = 'gate'
    out[name] = A.finish(name, CAT, [(name, [posts] + leaves, 512)])
    return out


ALL = [hangar, hangar_interior, terminal, control_tower, windsock, edge_light, papi, markers, fence]
