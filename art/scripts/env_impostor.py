# Sky Runner environment: billboard impostors for the trees. Each plant is rendered twice, orthographic, front
# (looking along Blender +Y, i.e. game -Z) and side (looking along Blender -X, game -X... see README), under a uniform
# white sky with no sun, so the image holds albedo times occlusion and the game can light it. The two views are put
# side by side into one RGBA atlas by env_impostor_pack.py (plain Python), with a JSON of quad sizes.
import bpy, math, os, json
from mathutils import Vector
import env_common as C
import env_render as R

VIEW_W, VIEW_H = 512, 512


def lod0_bbox(name):
    o = bpy.data.objects[f'{name}.{name}_LOD0']
    lo = Vector((1e9,) * 3); hi = Vector((-1e9,) * 3)
    for v in o.data.vertices:
        w = o.matrix_world @ v.co
        lo = Vector(map(min, lo, w)); hi = Vector(map(max, hi, w))
    return lo, hi


def render_views(names, outdir):
    sc = bpy.context.scene
    keep_world = sc.world
    w = bpy.data.worlds.get('_white') or bpy.data.worlds.new('_white')
    w.use_nodes = True
    bg = w.node_tree.nodes.get('Background')
    bg.inputs['Color'].default_value = (1, 1, 1, 1); bg.inputs['Strength'].default_value = 1.0
    sc.world = w
    vt = sc.view_settings.view_transform
    sc.view_settings.view_transform = 'Standard'
    hidden = []
    for o in bpy.data.collections[R.SC].objects:
        hidden.append((o, o.hide_render)); o.hide_render = True
    R.show_assets(False)      # every asset is built at the origin: render only the instance
    os.makedirs(outdir, exist_ok=True)
    meta = {}
    cam = bpy.data.objects.get('_imp_cam')
    if cam is None:
        cam = bpy.data.objects.new('_imp_cam', bpy.data.cameras.new('_imp_cam'))
        C.coll(R.SC).objects.link(cam)
    cam.hide_render = False
    cam.data.type = 'ORTHO'
    sc.camera = cam
    try:
        for nm in names:
            lo, hi = lod0_bbox(nm)
            ext = max(abs(lo.x), abs(hi.x), abs(lo.y), abs(hi.y))
            Wf = max(2 * ext, hi.z) * 1.03     # square, tight framing: the plant fills the view
            Hf = Wf
            inst = R.put(nm, (0, 0, 0), name='_imp_inst')
            for view, loc, rot in (('front', (0, -200, Hf / 2), (math.radians(90), 0, 0)),
                                   ('side', (200, 0, Hf / 2), (math.radians(90), 0, math.radians(90)))):
                cam.location = loc; cam.rotation_euler = rot
                cam.data.ortho_scale = Hf
                cam.data.clip_start = 1; cam.data.clip_end = 500
                R.render(os.path.join(outdir, f'{nm}_{view}.png'), res=(VIEW_W, VIEW_H), samples=48, transparent=True)
            bpy.data.objects.remove(inst)
            meta[nm] = dict(width_m=round(Wf, 3), height_m=round(Hf, 3), top_m=round(hi.z, 2))
    finally:
        sc.world = keep_world
        sc.view_settings.view_transform = vt
        for o, h in hidden:
            o.hide_render = h
        cam.hide_render = True
    json.dump(meta, open(os.path.join(outdir, 'meta.json'), 'w'), indent=1)
    return meta
