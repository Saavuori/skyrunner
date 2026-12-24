# tide_waterline.py: the picture the Tide Runner's waterline is drawn from, baked out of its model
#   blender -b --factory-startup -P this -- assets/aircraft/tide.glb assets/aircraft/tide_waterline.png
# 96 x 160, 5 cm a pixel, linear: how far (m) the water's surface is from the hull's outline, at three draughts: red with the
# water at y -0.72, green at y -0.55, blue at y -0.88 (a bow a wave has lifted). Signed, so that the outline between two can be mixed from them: 0 is 0.64 m inside
# the hull or more, 128 on its outline, 255 0.64 m outside or more. Where the water covers a sponson it counts as water.
# Column 0 is the left side (its left edge x -2.4), row 0 the bow's end (its edge z -4): x right, z aft.
import bpy, bmesh, sys, numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
src, out = sys.argv[sys.argv.index('--') + 1:][:2]
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=src)
o = [x for x in bpy.data.objects if x.type == 'MESH' and x.name.split('.')[0] == 'Body'][0]
bm = bmesh.new(); bm.from_mesh(o.data); bm.transform(o.matrix_world); T = BVHTree.FromBMesh(bm)
F, W, H, FAR, UP = 0.02, 4.8, 8.0, 0.64, Vector((0, 0, 1))
xs, zs = np.arange(-W / 2 + F / 2, W / 2, F), np.arange(-H / 2 + F / 2, H / 2, F)
low, top = np.full((len(zs), len(xs)), 9.0), np.full((len(zs), len(xs)), 9.0)
for i, z in enumerate(zs):
    for j, x in enumerate(xs):
        h = T.ray_cast(Vector((x, -z, -3)), UP)
        if h[0] is None: continue
        low[i, j] = h[0].z
        # a sponson's top, beside the hull (the hull itself is open inside)
        if abs(x) > 0.5:
            t = T.ray_cast(Vector((x, -z, -0.3)), -UP)
            if t[0] is not None and t[1].z > 0.2: top[i, j] = t[0].z
def signed(y):
    ins = (low < y) & (top > y); e = []
    a = np.argwhere(ins[1:] != ins[:-1]); e.append(np.c_[(a[:, 0] + 1) * F, (a[:, 1] + .5) * F])
    a = np.argwhere(ins[:, 1:] != ins[:, :-1]); e.append(np.c_[(a[:, 0] + .5) * F, (a[:, 1] + 1) * F])
    q = np.concatenate(e); gz, gx = (np.arange(160) + .5) * .05, (np.arange(96) + .5) * .05; D = np.zeros((160, 96))
    for i, a in enumerate(gz):
        d = np.sqrt((q[None, :, 0] - a) ** 2 + (q[None, :, 1] - gx[:, None]) ** 2).min(1)
        D[i] = np.where(ins[min(int(a / F), len(zs) - 1), np.minimum((gx / F).astype(int), len(xs) - 1)], -d, d)
    print('at', y, 'area %.2f m2' % (ins.sum() * F * F)); return D
A, B, C = signed(-.72), signed(-.55), signed(-.88)
im = bpy.data.images.new('w', 96, 160, alpha=False, float_buffer=False); im.colorspace_settings.name = 'Non-Color'
px = np.ones((160, 96, 4), 'f')
for k, D in ((0, A), (1, B), (2, C)): px[..., k] = np.clip((128 + D / FAR * 127) / 255, 0, 1)
im.pixels = px[::-1].ravel(); im.filepath_raw = out; im.file_format = 'PNG'; im.save()
