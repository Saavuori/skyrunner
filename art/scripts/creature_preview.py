# Quick look at a sculpture before anything else is built (Blender, Workbench): four views on one sheet.
#   blender -b --python art/scripts/creature_preview.py -- <id> <out.png> [head]
import bpy, sys, os, numpy as np, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import importlib
from mathutils import Vector
from creature_paths import BUILD
a = sys.argv[sys.argv.index('--') + 1:]
D = importlib.import_module('creature_def_' + a[0]); zoom = a[2] if len(a) > 2 else None
bpy.ops.wm.read_factory_settings(use_empty=True)
z = np.load(os.path.join(BUILD, a[0] + '_high.npz')); V, Q = z['v'], z['q']
def mesh(name, V, F, mirror=True, col=(.62, .58, .5, 1)):
    m = bpy.data.meshes.new(name); m.from_pydata([tuple(p) for p in V], [], [tuple(f) for f in F]); m.shade_smooth()
    o = bpy.data.objects.new(name, m); bpy.context.collection.objects.link(o); o.color = col
    if mirror: md = o.modifiers.new('m', 'MIRROR'); md.merge_threshold = .001
    return o
def big(name, V, Q):
    m = bpy.data.meshes.new(name); m.vertices.add(len(V)); m.vertices.foreach_set('co', V.ravel()); m.loops.add(Q.size); m.loops.foreach_set('vertex_index', Q.ravel().astype('i'))
    m.polygons.add(len(Q)); m.polygons.foreach_set('loop_start', np.arange(len(Q), dtype='i') * 4); m.update(calc_edges=True); m.shade_smooth()
    o = bpy.data.objects.new(name, m); bpy.context.collection.objects.link(o); o.color = (.62, .58, .5, 1); md = o.modifiers.new('m', 'MIRROR'); return o
big('body', V, Q)
C = {'eye': (.02, .02, .02, 1), 'claw': (.2, .17, .13, 1), 'tooth': (.9, .87, .75, 1)}
for n, mat, b, v, f, t, *_ in D.hard(0): mesh(n, v, f, True, C.get(mat, (.45, .4, .3, 1)))
lo, hi = V.min(0), V.max(0); size = hi - lo
hx = 0.25; mesh('person', [(hi[0] + 1 + sx * hx - .0, -D.J['hips'][2] + sy * .15 , sz * 1.75) for sx in (-1, 1) for sy in (-1, 1) for sz in (0, 1)],
     [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (1, 5, 7, 3), (0, 2, 6, 4)], False, (.1, .3, .8, 1))
s = bpy.context.scene; s.render.engine = 'BLENDER_WORKBENCH'; sh = s.display.shading
sh.light = 'STUDIO'; sh.color_type = 'OBJECT'; sh.show_cavity = True; sh.cavity_type = 'BOTH'; sh.show_shadows = True; sh.shadow_intensity = .35
w = bpy.data.worlds.new('w'); s.world = w; w.color = (.75, .8, .85); s.view_settings.view_transform = 'Standard'
s.render.resolution_x, s.render.resolution_y = 1100, 700; s.render.film_transparent = False
c = bpy.data.objects.new('c', bpy.data.cameras.new('c')); bpy.context.collection.objects.link(c); s.camera = c; c.data.type = 'ORTHO'
ctr = Vector((lo + hi) / 2); ctr.x = 0; span = max(size[1], size[2] * 1.55, 2 * hi[0] * 1.2) * 1.05
if zoom == 'head':
    q = D.J['head']; t = D.TIP['head']; ctr = Vector(((0, -(q[2] + t[1]) / 2, (q[3] + t[2]) / 2))); span = abs(t[1] - q[2]) * 2.6
ims = []
for i, (az, el) in enumerate(((90, 0), (0, 0), (40, 12), (150, 35))):
    d = Vector((math.sin(math.radians(az)) * math.cos(math.radians(el)), -math.cos(math.radians(az)) * math.cos(math.radians(el)), math.sin(math.radians(el))))
    c.location = ctr + d * 60; c.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler(); c.data.clip_end = 200; c.data.ortho_scale = span
    s.render.filepath = os.path.join(BUILD, f'pv{i}.png'); bpy.ops.render.render(write_still=True); ims.append(s.render.filepath)
import subprocess
subprocess.run([os.environ.get('CREATURE_PY', 'python'), '-c', 'import sys;from PIL import Image\no=Image.new("RGB",(2200,1400))\nfor i,p in enumerate(sys.argv[2:]):o.paste(Image.open(p).convert("RGB"),(i%2*1100,i//2*700))\no.save(sys.argv[1])', a[1]] + ims, check=True)
