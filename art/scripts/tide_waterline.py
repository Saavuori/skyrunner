# tide_waterline.py: what the water line of the Tide Runner is drawn from, baked out of its model (blender -b --factory-startup -P this -- tide.glb outdir)
#   waterline.png   96 x 160, 5 cm a pixel, linear: how far (m) the water's surface is from the hull and the side floats at two
#                   draughts: red with the water at y -0.72, green at y -0.55; 0 at and inside the outline, 255 at 0.64 m or more.
#                   Column 0 is the left side (its left edge x -2.4), row 0 the bow's end (its edge z -4): x right, z aft
#   waterline.json  its place, and the strip of the hull between y -0.86 and -0.36 that a wet edge can be drawn on (the same axes, y up)
import bpy, bmesh, sys, json, numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
src, out = sys.argv[sys.argv.index('--') + 1:][:2]
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=src)
o = [x for x in bpy.data.objects if x.type == 'MESH' and x.name.split('.')[0] == 'Body'][0]
bm = bmesh.new(); bm.from_mesh(o.data); bm.transform(o.matrix_world); bmesh.ops.triangulate(bm, faces=bm.faces); T = BVHTree.FromBMesh(bm)
print('body', len(bm.faces), [round(min(v.co[i] for v in bm.verts), 2) for i in range(3)], [round(max(v.co[i] for v in bm.verts), 2) for i in range(3)])
F = 0.02; xs = np.arange(-2.4 + F / 2, 2.4, F); zs = np.arange(-4 + F / 2, 4, F); low = np.full((len(zs), len(xs)), 9.0)
for i, z in enumerate(zs):
    for j, x in enumerate(xs):
        h = T.ray_cast(Vector((x, -z, -3)), Vector((0, 0, 1)))
        if h[0] is not None: low[i, j] = h[0].z
def dist(y):
    ins = low < y; e = np.zeros_like(ins); e[1:] |= ins[1:] != ins[:-1]; e[:, 1:] |= ins[:, 1:] != ins[:, :-1]; q = np.argwhere(e) * F; gz, gx = (np.arange(160) + .5) * .05, (np.arange(96) + .5) * .05; D = np.zeros((160, 96))
    for i, a in enumerate(gz):
        d = np.sqrt((q[None, :, 0] - a) ** 2 + (q[None, :, 1] - gx[:, None]) ** 2).min(1); D[i] = np.where(ins[int(a / F), (gx / F).astype(int)], 0, d)
    w = np.argwhere(ins); print('at', y, 'area %.2f m2' % (ins.sum() * F * F), 'x', (w[:, 1].min() * F - 2.4).round(2), (w[:, 1].max() * F - 2.4).round(2), 'z', (w[:, 0].min() * F - 4).round(2), (w[:, 0].max() * F - 4).round(2)); return D
A, B = dist(-.72), dist(-.55); im = bpy.data.images.new('w', 96, 160, alpha=False, float_buffer=False); im.colorspace_settings.name = 'Non-Color'
px = np.ones((160, 96, 4), 'f'); px[..., 0] = np.clip(A / .64, 0, 1); px[..., 1] = np.clip(B / .64, 0, 1); px[..., 2] = 0; im.pixels = px[::-1].ravel(); im.filepath_raw = out + '/waterline.png'; im.file_format = 'PNG'; im.save()
# the strip: the hull's own faces, cut at both heights, those seen from outside
for y, k in ((-.86, 1), (-.36, -1)): bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, 0, y), plane_no=(0, 0, -k), clear_outer=True)
bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=.002); bmesh.ops.triangulate(bm, faces=bm.faces); bm.normal_update()
def seen(f):
    c = f.calc_center_median() + f.normal * .01
    return any(T.ray_cast(c, (f.normal + Vector(a)).normalized())[0] is None for a in ((0, 0, 0), (0, 0, -.7), (0, 0, .7), (0, .9, 0), (0, -.9, 0)))
bad = [f for f in bm.faces if f.calc_area() < 1e-6 or not seen(f)]; print('strip', len(bm.faces), 'hidden', len(bad)); bmesh.ops.delete(bm, geom=bad, context='FACES')
me = bpy.data.meshes.new('s'); bm.to_mesh(me); so = bpy.data.objects.new('s', me); bpy.context.scene.collection.objects.link(so)
m = so.modifiers.new('d', 'DECIMATE'); m.decimate_type = 'DISSOLVE'; m.angle_limit = np.radians(4); me = so.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); b2 = bmesh.new(); b2.from_mesh(me); bmesh.ops.triangulate(b2, faces=b2.faces); b2.normal_update(); b2.verts.index_update()
P = [round(c, 4) for v in b2.verts for c in (v.co.x, v.co.z, -v.co.y)]; N = [round(c, 3) for v in b2.verts for c in (v.normal.x, v.normal.z, -v.normal.y)]
tris = [v.index for f in b2.faces for v in f.verts]; print('strip kept', len(P) // 3, 'verts', len(tris) // 3, 'tris')
json.dump({'pixel': .05, 'x0': -2.4, 'z0': -4, 'size': [96, 160], 'draughts': [-.72, -.55], 'most': .64, 'pos': P, 'nor': N, 'tri': tris}, open(out + '/waterline.json', 'w'), separators=(',', ':'))
