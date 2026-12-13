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
            galv=dict(axis='Y'), galv_wall=dict(axis='X'))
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
        # door-track outrigger: a stout post at the end of the track, a knee brace, and a bottom rail
        mb.box((0.36, 0.36, DOOR_H + 0.7), at=(s * (DOOR_W + 0.4), -HL / 2 - 0.35, (DOOR_H + 0.7) / 2), mi=I['galv_wall'])
        mb.box((0.5, 0.5, 0.25), at=(s * (DOOR_W + 0.4), -HL / 2 - 0.35, 0.12), mi=I['concrete'])
        mb.box((0.14, 0.14, 2.6), at=(s * (DOOR_W - 0.5), -HL / 2 - 0.35, DOOR_H - 0.6), rot=(0, s * 0.75, 0), mi=I['steel_dark'])
        mb.box((0.18, 1.0, 0.18), at=(s * (DOOR_W + 0.4), -HL / 2 + 0.15, DOOR_H + 0.2), mi=I['steel_dark'])
        mb.box((0.25, 0.4, DOOR_H), at=(s * (DOOR_W / 2 + 0.15), -HL / 2 - 0.1, DOOR_H / 2), mi=I['steel_dark'])
        mb.cyl(0.05, 0.05, 1.6, at=(s * (HW / 2 - 0.6), -HL / 2 - 0.05, 0.0), seg=8, mi=I['steel_grey'])
    mb.box((HW + 0.3, 0.3, 0.35), at=(0, HL / 2, 0.17), mi=I['concrete'])
    mb.box((DOOR_W * 2 + 1.2, 0.3, 0.55), at=(0, -HL / 2 - 0.35, DOOR_H + 0.3), mi=I['galv_wall'])
    mb.box((DOOR_W * 2 + 1.2, 0.36, 0.06), at=(0, -HL / 2 - 0.35, DOOR_H + 0.6), mi=I['steel_dark'])
    mb.box((DOOR_W * 2 + 1.2, 0.18, 0.06), at=(0, -HL / 2 - 0.3, 0.03), mi=I['steel_dark'])
    for y in (-4.0, 4.0):
        mb.cyl(0.32, 0.32, 0.5, at=(0, y, HH - 0.05), seg=14, mi=I['steel_grey'])
        mb.cyl(0.45, 0.1, 0.3, at=(0, y, HH + 0.45), seg=14, mi=I['steel_grey'])
    # translucent skylight sheets on both flanks
    for s in (-1, 1):
        for y in (-6, 0, 6):
            t = math.radians(52)
            x = s * HW / 2 * math.cos(t); z = HH * math.sin(t)
            slope = math.atan2(HH * math.cos(t), HW / 2 * math.sin(t))
            mb.box((1.1, 2.4, 0.03), at=(x * 1.004, y, z * 1.004 + 0.02), rot=(0, s * slope, 0), mi=I['canvas'])
    mb.box((1.0, 0.12, 2.1), at=(5.5, HL / 2 + 0.02, 1.05), mi=I['steel_red'])
    for x in (-5.0, -2.0):
        mb.box((1.4, 0.1, 1.0), at=(x, HL / 2 + 0.02, 1.9), mi=I['glass'])
    mb.box((0.6, 0.25, 0.12), at=(0, -HL / 2 - 0.25, DOOR_H + 0.6), mi=I['steel_dark'])
    mb.box((0.5, 0.2, 0.03), at=(0, -HL / 2 - 0.25, DOOR_H + 0.53), mi=I['lamp'])
    shell = mb.obj(f'{name}.Shell', c, mats, parent=root, sharp=40)
    doors = []
    for nm_, s in (('DoorL', -1), ('DoorR', 1)):
        d = C.MB()
        d.box((DOOR_W / 2 + 0.1, 0.12, DOOR_H + 0.05), at=(0, 0, (DOOR_H + 0.05) / 2), mi=I['galv_wall'])
        d.box((DOOR_W / 2 + 0.1, 0.16, 0.12), at=(0, 0, 0.06), mi=I['steel_dark'])
        d.box((DOOR_W / 2 + 0.1, 0.16, 0.12), at=(0, 0, DOOR_H - 0.06), mi=I['steel_dark'])
        d.box((0.08, 0.2, 0.5), at=(-s * (DOOR_W / 4 - 0.3), -0.12, 1.2), mi=I['steel_dark'])
        o = d.obj(f'{name}.{nm_}', c, mats, parent=root, at=(s * DOOR_W / 4, -HL / 2 - 0.15, 0), sharp=40)
        o['slide_open_x'] = s * (DOOR_W / 2 + 0.2)
        doors.append(o)
    C.node(f'{name}.DoorLight', c, root, at=(0, -HL / 2 - 0.4, DOOR_H + 0.5))
    root['kind'] = 'hangar'
    return A.finish(name, CAT, [(name, [shell] + doors, 2048)], lod1_target=420)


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
    name = 'terminal'
    c, root = C.asset(name, CAT)
    M = lib(name, ['plaster_white', 'roof_red', 'wood_deck', 'wood_post', 'concrete', 'glass', 'plank_blue', 'steel_grey',
                   'paint_white', 'steel_green', 'paint_blue'], roof_red=dict(axis='X'))
    mats = list(M.values())
    I = idx(M)
    W, D, WH, fl = 14.0, 8.0, 3.2, 0.45
    mb = C.MB()
    mb.box((W + 0.4, D + 0.4, fl), at=(0, 0, fl / 2), mi=I['concrete'])
    mb.box((W, D, WH), at=(0, 0, fl + WH / 2), mi=I['plaster_white'])
    for x in (-5.2, -2.6, 2.6, 5.2):
        for y, s in ((-D / 2, -1), (D / 2, 1)):
            mb.box((1.5, 0.08, 1.3), at=(x, y + s * 0.02, fl + 1.75), mi=I['glass'])
            mb.box((1.7, 0.14, 0.08), at=(x, y + s * 0.04, fl + 1.06), mi=I['paint_white'])
            mb.box((1.7, 0.1, 0.1), at=(x, y + s * 0.03, fl + 2.44), mi=I['paint_white'])
            mb.box((0.06, 0.1, 1.3), at=(x, y + s * 0.05, fl + 1.75), mi=I['paint_white'])
    mb.box((1.1, 0.1, 2.2), at=(0, -D / 2 - 0.02, fl + 1.1), mi=I['plank_blue'])
    mb.box((1.1, 0.1, 2.2), at=(3.8, D / 2 + 0.02, fl + 1.1), mi=I['plank_blue'])
    for y in (-1.2, 1.2):
        mb.box((0.08, 1.2, 1.2), at=(W / 2 + 0.02, y, fl + 1.8), mi=I['glass'])
    pitch = math.radians(18); ov = 0.6
    hr = (D / 2 + ov) * math.tan(pitch)
    z0 = fl + WH - ov * math.tan(pitch)
    for s in (-1, 1):
        L = (D / 2 + ov) / math.cos(pitch)
        mb.box((W + 1.2, L, 0.05), at=(0, s * (D / 2 + ov) / 2, z0 + hr / 2), rot=(-s * pitch, 0, 0), mi=I['roof_red'])
    mb.box((W + 1.3, 0.25, 0.1), at=(0, 0, z0 + hr + 0.03), mi=I['steel_grey'])
    gb = mb.bm
    for s in (-1, 1):
        zz = fl + WH; htop = (D / 2) * math.tan(pitch)
        vs = [gb.verts.new((s * W / 2, -D / 2, zz)), gb.verts.new((s * W / 2, D / 2, zz)), gb.verts.new((s * W / 2, 0, zz + htop))]
        f = gb.faces.new(vs if s > 0 else vs[::-1]); f.material_index = I['plaster_white']
    VD = 2.6
    mb.box((W + 0.4, VD, 0.12), at=(0, -D / 2 - VD / 2, fl - 0.06), mi=I['wood_deck'])
    for x in np.linspace(-W / 2, W / 2, 6):
        mb.box((0.16, 0.16, 2.8), at=(x, -D / 2 - VD + 0.15, fl + 1.4), mi=I['wood_post'])
        mb.box((0.14, 0.14, fl), at=(x, -D / 2 - VD + 0.15, fl / 2), mi=I['concrete'])
    vz = fl + 2.85
    vp = math.atan2(0.45, VD)
    mb.box((W + 0.8, VD / math.cos(vp) + 0.3, 0.05), at=(0, -D / 2 - VD / 2 - 0.1, vz + 0.22), rot=(vp, 0, 0), mi=I['roof_red'])
    mb.box((W + 0.4, 0.18, 0.18), at=(0, -D / 2 - VD + 0.15, vz), mi=I['wood_post'])
    for s in (-1, 1):
        x0 = s * 1.0; x1 = s * (W / 2)
        mb.box((abs(x1 - x0), 0.06, 0.08), at=((x0 + x1) / 2, -D / 2 - VD + 0.15, fl + 0.95), mi=I['paint_white'])
        for x in np.arange(min(x0, x1) + 0.15, max(x0, x1), 0.15):
            mb.box((0.03, 0.03, 0.9), at=(x, -D / 2 - VD + 0.15, fl + 0.48), mi=I['paint_white'])
    for k in range(3):
        mb.box((1.8, 0.32, fl / 3 * (3 - k)), at=(0, -D / 2 - VD - 0.16 - 0.32 * k, fl / 6 * (3 - k)), mi=I['concrete'])
    mb.box((0.8, 0.35, 0.6), at=(W / 2 + 0.2, 2.6, fl + 1.2), mi=I['steel_grey'])
    mb.cyl(0.9, 0.9, 1.6, at=(-W / 2 - 1.3, 2.0, 0.6), seg=20, mi=I['steel_green'])
    mb.box((1.6, 1.6, 0.6), at=(-W / 2 - 1.3, 2.0, 0.3), mi=I['concrete'])
    mb.box((1.6, 0.4, 0.06), at=(-3.6, -D / 2 - 0.5, fl + 0.45), mi=I['wood_post'])
    mb.box((2.6, 0.06, 0.5), at=(0, -D / 2 - VD + 0.1, vz + 0.45), mi=I['paint_blue'])
    body = mb.obj(f'{name}.Building', c, mats, parent=root, sharp=40)
    root['kind'] = 'terminal'
    return A.finish(name, CAT, [(name, [body], 1024)], lod1_target=380)


# ---------------------------------------------------------------- control tower
def control_tower():
    name = 'control_tower'
    c, root = C.asset(name, CAT)
    M = lib(name, ['concrete', 'glass', 'steel_grey', 'steel_dark', 'paint_white', 'plank_blue'])
    beacon = Mt.keep('Beacon', (1.0, 0.25, 0.1), emission=(1.0, 0.2, 0.05, 8.0))
    mats = list(M.values()) + [beacon]
    I = idx(M, ['beacon'])
    mb = C.MB()
    S = 4.6
    mb.box((S, S, 10.0), at=(0, 0, 5.0), mi=I['concrete'])
    for z in (3.0, 6.3):
        for (x, y, rx) in ((0, -S / 2 - 0.02, False), (0, S / 2 + 0.02, False), (-S / 2 - 0.02, 0, True), (S / 2 + 0.02, 0, True)):
            mb.box((0.08, 1.4, 1.2) if rx else (1.4, 0.08, 1.2), at=(x, y, z + 1.2), mi=I['glass'])
    mb.box((1.1, 0.1, 2.2), at=(0, -S / 2 - 0.03, 1.1), mi=I['plank_blue'])
    mb.box((1.6, 0.7, 0.12), at=(0, -S / 2 - 0.4, 2.4), mi=I['concrete'])
    mb.box((7.4, 7.4, 0.25), at=(0, 0, 10.0), mi=I['concrete'])
    for s in (-1, 1):
        mb.box((7.4, 0.05, 0.05), at=(0, s * 3.65, 11.05), mi=I['paint_white'])
        mb.box((0.05, 7.4, 0.05), at=(s * 3.65, 0, 11.05), mi=I['paint_white'])
        for t in np.linspace(-3.65, 3.65, 9):
            mb.box((0.05, 0.05, 0.95), at=(t, s * 3.65, 10.6), mi=I['paint_white'])
            mb.box((0.05, 0.05, 0.95), at=(s * 3.65, t, 10.6), mi=I['paint_white'])
    n = 8; r0, r1, zc0, zc1 = 2.9, 3.25, 10.15, 13.0
    bm = mb.bm
    low = [bm.verts.new((r0 * math.cos(2 * math.pi * k / n + math.pi / 8), r0 * math.sin(2 * math.pi * k / n + math.pi / 8), zc0 + 0.9)) for k in range(n)]
    hi = [bm.verts.new((r1 * math.cos(2 * math.pi * k / n + math.pi / 8), r1 * math.sin(2 * math.pi * k / n + math.pi / 8), zc1)) for k in range(n)]
    for k in range(n):
        f = bm.faces.new((low[k], low[(k + 1) % n], hi[(k + 1) % n], hi[k])); f.material_index = I['glass']
    rc = r0 / math.cos(math.pi / 8)
    mb.cyl(rc, rc, 0.9, at=(0, 0, zc0), rot=(0, 0, math.pi / 8), seg=8, mi=I['concrete'])
    for k in range(n):
        a = 2 * math.pi * k / n
        mb.box((0.08, 0.08, zc1 - zc0 - 0.9), at=((r0 + r1) / 2 * math.cos(a) / math.cos(math.pi / 8) * 0.98, (r0 + r1) / 2 * math.sin(a) / math.cos(math.pi / 8) * 0.98, (zc0 + 0.9 + zc1) / 2), mi=I['steel_dark'])
    rr = r1 / math.cos(math.pi / 8) + 0.5
    mb.cyl(rr, rr, 0.35, at=(0, 0, zc1), rot=(0, 0, math.pi / 8), seg=8, mi=I['paint_white'])
    mb.cyl(0.05, 0.03, 4.0, at=(1.2, 0.8, zc1 + 0.35), seg=6, mi=I['steel_grey'])
    mb.cyl(0.12, 0.12, 0.25, at=(0, 0, zc1 + 0.35), seg=12, mi=I['beacon'])
    mb.box((0.6, 0.6, 0.6), at=(-1.4, -0.6, zc1 + 0.65), mi=I['steel_grey'])
    body = mb.obj(f'{name}.Tower', c, mats, parent=root, sharp=40)
    C.node(f'{name}.Beacon', c, root, at=(0, 0, zc1 + 0.5))
    root['kind'] = 'control_tower'
    return A.finish(name, CAT, [(name, [body], 1024)], lod1_target=380)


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
