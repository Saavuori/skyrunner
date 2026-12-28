# Sky Runner environment: the new trees from the command line, in art/blender/trees.blend (no Blender window needed):
#   blender -b --python art/scripts/env_trees_run.py -- build [name ...]      builds them and saves the file
#   blender -b --python art/scripts/env_trees_run.py -- sheet <folder>        the sheet's pictures (env_trees_sheet.py)
#   blender -b --python art/scripts/env_trees_run.py -- web [name ...]        assets/env/trees/*.glb, and the pictures for env_impostor_pack.py
#   blender -b --python art/scripts/env_trees_run.py -- quest [name ...]      art/export/quest/env/ (after env_impostor_pack.py)
import bpy, sys, os, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import env_common as C
C.BLEND = os.path.join(C.ROOT, 'art', 'blender', 'trees.blend')
import env_trees as T

a = sys.argv[sys.argv.index('--') + 1:]
if os.path.exists(C.BLEND):
    bpy.ops.wm.open_mainfile(filepath=C.BLEND)
else:
    C.new_file()
if a[0] == 'build':
    log = T.build_all(a[1:] or None)
    p = os.path.join(C.ROOT, 'art', 'textures', 'env', 'trees_built.json'); old = json.load(open(p)) if os.path.exists(p) else {}
    old.update(log); json.dump(old, open(p, 'w'), indent=1)
    for n, i in log.items():
        print('TREE', n, i['LOD0'], i['LOD1'], i['height'], i['radius'])
    bpy.context.preferences.filepaths.save_version = 0
    C.save()
elif a[0] == 'sheet':
    import env_trees_sheet as S
    S.render(a[1], a[2:])
elif a[0] == 'web':
    import env_impostor as I, env_render as R
    C.coll(R.SC)
    names = a[1:] or list(T.BUILD)
    for n in names:
        C.export(n, os.path.join(C.OUT, 'biome' if n == 'tree_oak' else 'vegetation' if n in T.RELEAF else 'trees', n + '.glb'), tint=True, images=False)
    I.render_views(names, os.path.join(C.SCRATCH, "tree_views"))
elif a[0] == 'spray':      # spray [name ...]: the web game's trees with env_spray.py's leaves (nothing saved in trees.blend)
    import env_impostor as I, env_render as R
    T.SPRAY = True; C.coll(R.SC); names = a[1:] or list(T.BUILD); T.build_all(names)
    for n in names:
        C.export(n, os.path.join(C.OUT, 'biome' if n == 'tree_oak' else 'vegetation' if n in T.RELEAF else 'trees', n + '.glb'), tint=True, images=False)
    I.render_views(names, os.path.join(os.environ['VIEWS'], names[0]))
elif a[0] == 'quest':
    import env_flora_quest as Q
    print('QUEST', Q.export_all(a[1:] or list(T.BUILD)))
