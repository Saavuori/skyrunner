# Sky Runner environment: airfield set. Blender frame: Z up; the "front" of each building faces -Y (game +Z).
import bpy, math
import numpy as np
from mathutils import Vector
import env_common as C
import env_mats as Mt
import env_asset as A

CAT = 'airfield'


def ellipse_arch(w, h, n):
    """points (x, z) of a half ellipse from (-w/2, 0) over the top to (w/2, 0)"""
    return [(-w / 2 * math.cos(math.pi * i / n), h * math.sin(math.pi * i / n)) for i in range(n + 1)]


# ---------------------------------------------------------------- fuel tank with pump and hose
def fuel_tank():
    name = 'fuel_tank'
    c, root = C.asset(name, CAT)
    M = Mt.lib(name, ['paint_white', 'steel_red', 'steel_dark', 'concrete', 'rubber', 'steel_grey', 'paint_yellow'])
    mats = list(M.values())
    I = {k: i for i, k in enumerate(M)}
    mb = C.MB()
    # concrete pad and two saddles, horizontal tank (r 1.5, 6.5 long) along X
    mb.box((8.5, 4.2, 0.2), at=(0, 0, 0.1), mi=I['concrete'])
    for x in (-2.2, 2.2):
        mb.box((0.35, 2.4, 0.55), at=(x, 0, 0.47), mi=I['steel_dark'])
    mb.cyl(1.5, 1.5, 6.5, at=(-3.25, 0, 1.95), rot=(0, math.pi / 2, 0), seg=28, mi=I['paint_white'])
    for x in (-3.25, 3.25):
        mb.sphere(1.5, at=(x, 0, 1.95), seg=28, rings=10, mi=I['paint_white'], scale=(0.12, 1, 1))
    # bands, ladder, manhole, vent pipe
    for x in (-1.6, 1.6):
        mb.cyl(1.52, 1.52, 0.12, at=(x - 0.06, 0, 1.95), rot=(0, math.pi / 2, 0), seg=28, mi=I['steel_red'])
    mb.cyl(0.32, 0.32, 0.18, at=(0.6, 0, 3.4), seg=14, mi=I['steel_grey'])
    mb.cyl(0.05, 0.05, 1.4, at=(-1.0, 0.4, 3.35), seg=8, mi=I['steel_grey'])
    mb.cyl(0.09, 0.09, 0.12, at=(-1.0, 0.4, 4.7), seg=8, mi=I['steel_dark'])
    for x in (2.5, 3.0):
        mb.box((0.05, 0.05, 3.4), at=(x, -1.62, 1.9), rot=(0.18, 0, 0), mi=I['paint_yellow'])
    for k in range(9):
        mb.box((0.55, 0.04, 0.04), at=(2.75, -1.5 - 0.0 + 0.0 - 0.07 * (k - 4) * 0 - 0.035 * (8 - k) * 0.0 - (0.62 * 0.18) * (k / 8 - 0.5), 0.4 + k * 0.38), mi=I['paint_yellow'])
    # outlet pipe to the pump
    mb.tube([(-3.0, -0.8, 0.9), (-3.6, -1.4, 0.6), (-3.6, -2.2, 0.6)], [0.07] * 3, seg=8, mi=I['steel_grey'])
    body = mb.obj(f'{name}.Tank', c, mats, parent=root, sharp=35)
    # pump cabinet with hose reel, hose drooping to a nozzle hook
    pb = C.MB()
    pb.box((0.9, 0.7, 1.7), at=(-3.9, -2.7, 1.05), mi=I['steel_red'], bevel=0.02)
    pb.box((0.6, 0.05, 0.4), at=(-3.9, -3.07, 1.45), mi=I['steel_dark'])
    pb.cyl(0.35, 0.35, 0.25, at=(-3.3, -2.7, 1.3), rot=(0, math.pi / 2, 0), seg=16, mi=I['steel_grey'])
    pb.box((0.12, 0.2, 0.3), at=(-3.9, -3.1, 1.1), mi=I['steel_dark'])
    pts = [(-3.05, -2.7, 1.3), (-2.9, -2.9, 1.0), (-2.95, -3.2, 0.45), (-3.3, -3.35, 0.32), (-3.7, -3.2, 0.6), (-3.85, -3.12, 1.05)]
    pb.tube(pts, [0.035] * len(pts), seg=7, mi=I['rubber'])
    pump = pb.obj(f'{name}.Pump', c, mats, parent=root, sharp=35)
    root['kind'] = 'fuel_tank'
    return A.finish(name, CAT, [(name, [body, pump], 1024)], lod1_target=500)
