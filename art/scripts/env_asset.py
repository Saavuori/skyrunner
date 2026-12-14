# Sky Runner environment: finishing a hard-surface asset: bake its procedural materials, add a LOD1, export, verify,
# save the .blend. Assets with a LOD1 get the layout  <name> / <name>_LOD0 / (parts...)  and  <name> / <name>_LOD1
# (one decimated mesh, extras.default_hidden = 1), both using the same baked material.
import bpy
import env_common as C


def meshes_under(o):
    return [x for x in C.hierarchy(o) if x.type == 'MESH']


def lod1(name, target):
    root = bpy.data.objects[name]
    c = root.users_collection[0]
    kids = list(root.children)
    lod0 = C.node(f'{name}.{name}_LOD0', c, root)
    for k in kids:
        mw = k.matrix_world.copy()
        k.parent = lod0
        k.matrix_world = mw
    bpy.context.view_layer.update()
    parts = []
    for o in meshes_under(lod0):
        n = o.copy(); n.data = o.data.copy(); c.objects.link(n)
        n.parent = None
        n.matrix_world = o.matrix_world.copy()
        n.modifiers.clear()
        parts.append(n)
    bpy.context.view_layer.update()
    for n in parts:
        n.data.transform(n.matrix_world)
        n.matrix_world.identity()
    j = C.join(parts, f'{name}.{name}_LOD1')
    # merge coincident verts so the decimator can collapse across part seams
    import bmesh
    bm = bmesh.new(); bm.from_mesh(j.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.002)
    bm.to_mesh(j.data); bm.free()
    target = min(target, max(60, C.tris(j) // 2))     # a LOD1 is worth having only if it is much lighter
    t = C.decimate(j, target)
    j.data.validate()
    for k in list(j.keys()):      # the join keeps the first part's custom properties (e.g. a door's slide_open_x)
        del j[k]
    j.parent = root
    j['default_hidden'] = 1
    j.hide_render = True
    return t


def finish(name, cat, groups, lod1_target=None, quality=80, anim=False):
    """groups: [(bake_name, objects, res), ...] (each group becomes one baked texture set)"""
    log = {}
    for g in groups:
        gname, objs, res = g[:3]
        log[gname] = C.bake(gname, objs, res, **(g[3] if len(g) > 3 else {}))
    if lod1_target:
        log['lod1'] = lod1(name, lod1_target)
    log['ship'] = C.ship(name, cat, quality=quality, anim=anim)
    C.save()
    return log
