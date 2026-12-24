# Sky Runner aircraft: the Haul Runner's pipeline (its geometry is in haul_build.py, its textures in haul_tex.py).
#   blender -b [art/blender/haul.blend] --python art/scripts/haul_main.py -- <stage> ...
# stages: build (a new file), tex (atlases, bakes, materials), export (assets/aircraft/haul.glb and haul_lod1.glb),
# fit (the room round the pilot, measured), view:<dir> (quick pictures), render:<dir> (Cycles pictures). Runs in a background Blender of its own.
import os, sys, time
sys.dont_write_bytecode = True
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import bpy
import sr_common as C
C.ROOT = os.path.dirname(os.path.dirname(HERE))
BLEND = os.path.join(C.ROOT, 'art', 'blender', 'haul.blend')
import haul_build as A

args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else ['build']
ctx = None
for a in args:
    t = time.time(); st, _, arg = a.partition(':')
    if st == 'build':
        for o in list(bpy.data.objects):
            bpy.data.objects.remove(o, do_unlink=True)
        ctx = A.build()
        tris = {}
        for o in bpy.data.objects:
            if o.type == 'MESH':
                tris['up' if '.up_' in o.name or o.get('default_hidden') else 'vis'] = tris.get('up' if '.up_' in o.name or o.get('default_hidden') else 'vis', 0) + C.mesh_tris(o)
        print('TRIS', tris)
        import re; by = {}
        for o in bpy.data.objects:
            if o.type == 'MESH': k = re.sub(r'[-0-9.]+$', '', o.name.split('haul.', 1)[-1]); by[k] = by.get(k, 0) + C.mesh_tris(o)
        print('TRIS most', sorted(by.items(), key=lambda t: -t[1])[:32])
    elif st == 'tex':
        import haul_tex as T
        T.run(ctx or A.build(), arg.split(',') if arg else None)
    elif st == 'fit':
        A.cabin_fit()
    elif st == 'export':
        import haul_tex as T
        T.export()
    elif st in ('view', 'render'):
        import haul_render as R
        R.run(arg, st)
    elif st == 'save':
        bpy.context.preferences.filepaths.save_version = 0
        bpy.ops.wm.save_as_mainfile(filepath=BLEND, compress=True)
    print('STAGE', a, round(time.time() - t, 1), 's')
