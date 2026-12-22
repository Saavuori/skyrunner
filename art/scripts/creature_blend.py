# Creatures: art/blender/creatures.blend, every animal with its skeleton, clips and materials, side by side, from the exported
# files (the scripts are the source; this is for looking at them and for work by hand).
#   blender -b --python art/scripts/creature_blend.py
import bpy, sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from creature_render import Beast, setup, ground
from creature_index import ORDER
from creature_paths import ROOT

setup(1600, 900); ground(); x = 0
for i in ORDER:
    b = Beast(i); hi = b.info['bounds_gltf']['max'][0]; x += hi + 1.5; b.play('idle' if 'idle' in b.acts else 'glide', .1); b.place(x, 0, 0, 3 if b.info.get('air') else 0); x += hi + 1.5; c = bpy.data.collections.new(i); bpy.context.scene.collection.children.link(c)
    for a in b.acts.values(): a.use_fake_user = True; a.name = f'{i}.{a.name.split(".")[0]}'
    for o in b.obs:
        for k in list(o.users_collection): k.objects.unlink(o)
        c.objects.link(o); o.hide_viewport = o.hide_render and o.type == 'MESH'
for im in bpy.data.images:
    if im.filepath: im.filepath = '//../export/quest/creatures/textures/' + os.path.basename(im.filepath)
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(ROOT, 'art', 'blender', 'creatures.blend'), compress=True, relative_remap=False)
