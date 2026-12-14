# Sky Runner environment: billboard impostors for the trees. Each plant (its LOD0) is rendered orthographically
#   - front: looking along Blender +Y (from game +Z toward -Z), image right = game +X;
#   - side: looking along Blender -X (from game +X), image right = game -Z;
#   - top: looking straight down, image right = game +X, image up = game -Z;
# each view twice:
#   - albedo: every material's base colour (texture x tint) as emission, so the picture is the plain albedo, with no
#     sky, sun or occlusion in it (the game lights it);
#   - normal: the shading normal (the cards' crown-outward normals, with their normal maps) in the view's own frame,
#     X right, Y up, Z toward the viewer, encoded n * 0.5 + 0.5 like a tangent-space normal map (OpenGL +Y), so
#     the game can shade the billboard as the rounded crown it is.
# env_impostor_pack.py (plain Python) packs the PNGs into the WebPs and writes impostors.json.
import bpy, math, os, json
from mathutils import Vector
import env_common as C
import env_render as R

VIEW_W, VIEW_H = 512, 512
VIEWS = (('front', (0, -200, None), (math.radians(90), 0, 0)),
         ('side', (200, 0, None), (math.radians(90), 0, math.radians(90))),
         ('top', (0, 0, 200), (0, 0, 0)))


def lod0_bbox(name):
    o = bpy.data.objects[f'{name}.{name}_LOD0']
    lo = Vector((1e9,) * 3); hi = Vector((-1e9,) * 3)
    for v in o.data.vertices:
        w = o.matrix_world @ v.co
        lo = Vector(map(min, lo, w)); hi = Vector(map(max, hi, w))
    return lo, hi


def _foliage_centre(o):
    """the centroid (world) of the alpha-cut foliage faces of a LOD0 mesh"""
    fol = {i for i, s_ in enumerate(o.material_slots) if s_.material and _principled(s_.material) is not None
           and _principled(s_.material).inputs['Alpha'].links}
    P = [o.matrix_world @ f.center for f in o.data.polygons if f.material_index in fol]
    if not P:
        return None
    c = sum(P, Vector()) / len(P)
    return (c.x, c.y, c.z)


def _principled(m):
    for n in m.node_tree.nodes:
        if n.type == 'BSDF_PRINCIPLED':
            return n
    return None


def _swap(mats, mode, centre=None):
    """point each material's output at an emission of its albedo ('albedo') or of its view-space normal ('normal'),
    with the material's own alpha cut kept; returns what to restore"""
    keep = []
    for m in mats:
        nt = m.node_tree
        out = next(n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL' and n.is_active_output)
        old = out.inputs['Surface'].links[0].from_socket if out.inputs['Surface'].links else None
        b = _principled(m)
        new = []
        N = lambda t: (new.append(nt.nodes.new(t)), new[-1])[1]
        em = N('ShaderNodeEmission'); em.inputs['Strength'].default_value = 1.0
        if mode == 'albedo':
            bc = b.inputs['Base Color']
            if bc.links:
                nt.links.new(bc.links[0].from_socket, em.inputs['Color'])
            else:
                em.inputs['Color'].default_value = bc.default_value
        else:
            geo = N('ShaderNodeNewGeometry')
            src = b.inputs['Normal'].links[0].from_socket if b.inputs['Normal'].links else geo.outputs['Normal']
            sc = N('ShaderNodeVectorMath'); sc.operation = 'NORMALIZE'
            nt.links.new(src, sc.inputs[0])
            if b.inputs['Alpha'].links and centre is not None:
                # foliage cards are double-sided, and Cycles turns some of their normals toward the ray on back faces:
                # turn every card normal back to the outside of the crown (away from the foliage's centroid), as
                # the cards were authored
                cv = N('ShaderNodeCombineXYZ'); cv.inputs[0].default_value, cv.inputs[1].default_value, cv.inputs[2].default_value = centre
                rel = N('ShaderNodeVectorMath'); rel.operation = 'SUBTRACT'
                nt.links.new(geo.outputs['Position'], rel.inputs[0]); nt.links.new(cv.outputs[0], rel.inputs[1])
                dt = N('ShaderNodeVectorMath'); dt.operation = 'DOT_PRODUCT'
                nt.links.new(sc.outputs[0], dt.inputs[0]); nt.links.new(rel.outputs[0], dt.inputs[1])
                sg = N('ShaderNodeMath'); sg.operation = 'SIGN'; nt.links.new(dt.outputs['Value'], sg.inputs[0])
                sc2 = N('ShaderNodeVectorMath'); sc2.operation = 'SCALE'
                nt.links.new(sc.outputs[0], sc2.inputs[0]); nt.links.new(sg.outputs[0], sc2.inputs['Scale'])
                sc = sc2
            vt = N('ShaderNodeVectorTransform'); vt.vector_type = 'NORMAL'; vt.convert_from = 'WORLD'; vt.convert_to = 'CAMERA'
            nt.links.new(sc.outputs[0], vt.inputs[0])
            nz = N('ShaderNodeVectorMath'); nz.operation = 'NORMALIZE'; nt.links.new(vt.outputs[0], nz.inputs[0])
            # Cycles' camera space has +Z forward (into the picture): negate Z, so +Z points toward the viewer
            ma = N('ShaderNodeVectorMath'); ma.operation = 'MULTIPLY_ADD'
            nt.links.new(nz.outputs[0], ma.inputs[0]); ma.inputs[1].default_value = (0.5, 0.5, -0.5); ma.inputs[2].default_value = (0.5, 0.5, 0.5)
            nt.links.new(ma.outputs[0], em.inputs['Color'])
        sh = em.outputs[0]
        if b.inputs['Alpha'].links:
            tr = N('ShaderNodeBsdfTransparent'); mx = N('ShaderNodeMixShader')
            nt.links.new(b.inputs['Alpha'].links[0].from_socket, mx.inputs[0])
            nt.links.new(tr.outputs[0], mx.inputs[1]); nt.links.new(em.outputs[0], mx.inputs[2])
            sh = mx.outputs[0]
        nt.links.new(sh, out.inputs['Surface'])
        keep.append((m, out, old, new))
    return keep


def _restore(keep):
    for m, out, old, new in keep:
        nt = m.node_tree
        for n in new:
            nt.nodes.remove(n)
        if old is not None:
            nt.links.new(old, out.inputs['Surface'])


def render_views(names, outdir, samples=32):
    sc = bpy.context.scene
    keep_world = sc.world
    w = bpy.data.worlds.get('_white') or bpy.data.worlds.new('_white')
    w.use_nodes = True
    bg = w.node_tree.nodes.get('Background')
    bg.inputs['Color'].default_value = (1, 1, 1, 1); bg.inputs['Strength'].default_value = 1.0
    sc.world = w
    vt, look, expo = sc.view_settings.view_transform, sc.view_settings.look, sc.view_settings.exposure
    sc.view_settings.look = 'None'; sc.view_settings.exposure = 0.0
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
            lod0 = bpy.data.objects[f'{nm}.{nm}_LOD0']
            mats = [s.material for s in lod0.material_slots if s.material]
            inst = R.put(nm, (0, 0, 0), name='_imp_inst')
            for mode in ('albedo', 'normal'):
                sc.view_settings.view_transform = 'Standard' if mode == 'albedo' else 'Raw'
                kp = _swap(mats, mode, _foliage_centre(lod0))
                try:
                    for view, loc, rot in VIEWS:
                        cam.location = (loc[0], loc[1], Hf / 2 if loc[2] is None else loc[2] + hi.z)
                        cam.rotation_euler = rot
                        cam.data.ortho_scale = Hf
                        cam.data.clip_start = 1; cam.data.clip_end = 600
                        sfx = '' if mode == 'albedo' else '_n'
                        R.render(os.path.join(outdir, f'{nm}_{view}{sfx}.png'), res=(VIEW_W, VIEW_H), samples=samples, transparent=True,
                                 denoise=False)
                finally:
                    _restore(kp)
            bpy.data.objects.remove(inst)
            meta[nm] = dict(width_m=round(Wf, 3), height_m=round(Hf, 3), top_m=round(hi.z, 2))
    finally:
        sc.world = keep_world
        sc.view_settings.view_transform, sc.view_settings.look, sc.view_settings.exposure = vt, look, expo
        for o, h in hidden:
            o.hide_render = h
        cam.hide_render = True
    json.dump(meta, open(os.path.join(outdir, 'meta.json'), 'w'), indent=1)
    return meta
