# Sky Runner VR cockpits: textures. The procedural zone materials (cockpit_mats.get) are baked, slot by slot, into
# one atlas per slot (Shell, Seats, Panel, Controls): base colour, ORM (occlusion, roughness, metallic) and a tangent
# normal map, authored at 4K (art/textures/cockpits_4k/, not in git) and exported at 2K. Every object of a slot then
# carries the slot's single material, so a static slot joins into one draw. Afterwards the static interior gets a
# second UV set, UVLightmap, and a 2K lightmap of the sky's light (direct and bounced, with the exterior airframe
# occluding; no sun) is baked into it.
import bpy, os, math, json
import numpy as np
import cockpit_common as C
import cockpit_mats as M
import cockpit_spec as S

LIGHTMAP_RES = 2048


def slot_objects(ac, slot):
    c = bpy.data.collections[f'cockpit_{ac}']
    return [o for o in c.all_objects if o.type == 'MESH' and o.get('slot') == slot]


def statics(ac):
    c = bpy.data.collections[f'cockpit_{ac}']
    return [o for o in c.all_objects if o.type == 'MESH' and 'drive' not in o and not _under_moving(o)
            and o.get('slot') not in ('Glass', 'GaugeGlass')]


def _under_moving(o):
    p = o.parent
    while p is not None:
        if 'drive' in p:
            return True
        p = p.parent
    return False


def only(ac, ext=False):
    vl = bpy.context.view_layer
    for lc in vl.layer_collection.children:
        n = lc.collection.name
        lc.exclude = not (n == f'cockpit_{ac}' or (ext and n == f'ext_{ac}'))


def apply_all(objs):
    for o in objs:
        keep = [m for m in o.modifiers if m.name == 'render_thickness']
        if len(o.modifiers) > len(keep):
            for m in keep:
                m.show_render = m.show_viewport = False
            C.apply_mods(o)


def uv_atlas(objs, layer='UVMap', margin=0.002, angle=60, keep_others=True):
    """a UV atlas over several objects in the layer named `layer` (made if missing, others kept)"""
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
        lay = o.data.uv_layers.get(layer) or o.data.uv_layers.new(name=layer)
        o.data.uv_layers.active = lay
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(angle), island_margin=margin, area_weight=0.0, correct_aspect=True,
                             scale_to_bounds=False)
    bpy.ops.uv.select_all(action='SELECT')
    try:
        bpy.ops.uv.pack_islands(udim_source='CLOSEST_UDIM', rotate=True, margin_method='FRACTION', margin=margin,
                                shape_method='CONCAVE')
    except TypeError:
        bpy.ops.uv.pack_islands(rotate=True, margin=margin)
    bpy.ops.object.mode_set(mode='OBJECT')


def proxy(objs, layer):
    """one joined copy of objs (world space) to bake through: Cycles starts a session per baked object, which makes
    baking hundreds of parts take hours. The originals are hidden from render meanwhile. Returns (proxy, restore)."""
    c = bpy.data.collections.get('_bake') or C.coll('_bake')
    for lc in bpy.context.view_layer.layer_collection.children:
        if lc.collection is c:
            lc.exclude = False
    copies = []
    for o in objs:
        me = o.data.copy()
        me.transform(o.matrix_world)
        for l in list(me.uv_layers):
            if l.name != layer:
                me.uv_layers.remove(l)
        me.uv_layers[layer].name = 'BakeUV'
        cp = bpy.data.objects.new('_bake_' + o.name, me)
        c.objects.link(cp)
        copies.append(cp)
    p = C.join(copies, '_bake_proxy')
    p.data.uv_layers.active = p.data.uv_layers['BakeUV']
    state = [(o, o.hide_render) for o in objs]
    for o in objs:
        o.hide_render = True

    def restore():
        for o, h in state:
            o.hide_render = h
        me = p.data
        bpy.data.objects.remove(p)
        bpy.data.meshes.remove(me)
    return p, restore


def _img(name, res, colorspace='Non-Color'):
    old = bpy.data.images.get(name)
    if old is not None:
        bpy.data.images.remove(old)
    im = bpy.data.images.new(name, res, res, alpha=False, float_buffer=True)
    im.colorspace_settings.name = colorspace
    return im


def _targets(objs, target):
    mats = set()
    for o in objs:
        for s in o.material_slots:
            if s.material is not None:
                mats.add(s.material)
    nodes = {}
    for m in mats:
        nt = m.node_tree
        tn = nt.nodes.new('ShaderNodeTexImage'); tn.image = target; tn.name = '_bake_target'
        for n in nt.nodes:
            n.select = False
        tn.select = True
        nt.nodes.active = tn
        nodes[m] = tn
    return mats, nodes


def _select(objs):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]


def _save_png(arr, path, colorspace, res_out=None):
    """arr (h, w, 3) float -> PNG (8 bit), box-filtered down to res_out"""
    h = arr.shape[0]
    if res_out and res_out < h:
        k = h // res_out
        arr = arr.reshape(res_out, k, res_out, k, 3).mean((1, 3))
    res = arr.shape[0]
    nm = os.path.basename(path)
    im = bpy.data.images.get(nm)
    if im is not None:
        bpy.data.images.remove(im)
    im = bpy.data.images.new(nm, res, res, alpha=False)
    im.colorspace_settings.name = colorspace
    im.pixels.foreach_set(np.concatenate([arr, np.ones((res, res, 1), np.float32)], -1).astype(np.float32).ravel())
    os.makedirs(os.path.dirname(path), exist_ok=True)
    im.filepath_raw = path; im.file_format = 'PNG'; im.save()
    im.filepath = path; im.source = 'FILE'; im.reload()
    im.colorspace_settings.name = colorspace
    return im


def bake_slot(ac, slot, res=4096, out_res=2048, samples=8, ao_samples=32, ao_dist=0.12):
    objs = slot_objects(ac, slot)
    if not objs:
        return None
    sc = bpy.context.scene
    C.gpu()
    if sc.world is None:
        import cockpit_render as R
        R.world()           # the AO bake reads its distance from the world; without one everything is occluded
    apply_all(objs)
    for o in objs:
        for l in list(o.data.uv_layers):
            o.data.uv_layers.remove(l)
    uv_atlas(objs, 'UVMap', margin=0.0015)
    target = _img(f'_bake_{ac}_{slot}', res)
    px, restore = proxy(objs, 'UVMap')
    mats, nodes = _targets([px], target)
    _select([px])
    bk = sc.render.bake
    bk.margin = 6; bk.use_clear = True; bk.target = 'IMAGE_TEXTURES'

    def run(kind, n=1, **kw):
        sc.cycles.samples = n
        bpy.ops.object.bake(type=kind, **kw)
        a = np.empty(res * res * 4, np.float32)
        target.pixels.foreach_get(a)
        return a.reshape(res, res, 4)[..., :3].copy()

    # metallic through an emission bake, then zero it so the colour bake sees the plain albedo
    saved = []
    for m in mats:
        nt = m.node_tree
        outn = [n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL']
        bs = [n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED']
        if not outn or not bs:
            continue
        b = bs[0]; outn = outn[0]
        sock = b.inputs['Metallic']
        src = sock.links[0].from_socket if sock.is_linked else None
        prev = outn.inputs['Surface'].links[0].from_socket if outn.inputs['Surface'].is_linked else None
        em = nt.nodes.new('ShaderNodeEmission')
        if src is not None:
            nt.links.new(src, em.inputs['Color'])
        else:
            em.inputs['Color'].default_value = (sock.default_value,) * 3 + (1,)
        nt.links.new(em.outputs[0], outn.inputs['Surface'])
        saved.append((m, b, outn, prev, em, src, sock.default_value))
    metal = run('EMIT')[..., 0]
    for m, b, outn, prev, em, src, val in saved:
        nt = m.node_tree
        if prev is not None:
            nt.links.new(prev, outn.inputs['Surface'])
        nt.nodes.remove(em)
        for l in list(b.inputs['Metallic'].links):
            nt.links.remove(l)
        b.inputs['Metallic'].default_value = 0.0
    colr = run('DIFFUSE', samples, pass_filter={'COLOR'})
    rough = run('ROUGHNESS', samples)[..., 0]
    nrm = run('NORMAL', samples, normal_space='TANGENT')
    if sc.world is not None:
        sc.world.light_settings.distance = ao_dist
    ao = run('AO', ao_samples)[..., 0]
    for m, b, outn, prev, em, src, val in saved:
        b.inputs['Metallic'].default_value = val
        if src is not None:
            m.node_tree.links.new(src, b.inputs['Metallic'])
    for m, tn in nodes.items():
        m.node_tree.nodes.remove(tn)
    bpy.data.images.remove(target)
    restore()
    # compose: a little AO in the base colour (the lightmap carries the rest), full AO in ORM.R
    colr = np.clip(colr, 0, 1) ** (1 / 2.2)            # the float bake is linear; PNG base colour is sRGB
    ao = np.clip(ao, 0, 1)
    base = np.clip(colr * (0.8 + 0.2 * ao[..., None]), 0, 1)
    orm = np.stack([ao, np.clip(rough, 0.03, 1), np.clip(metal, 0, 1)], -1)
    nrm = np.clip(nrm, 0, 1)
    out = {}
    stem = f'cockpit_{ac}_{slot.lower()}'
    for kind, arr, cs in (('color', base, 'sRGB'), ('orm', orm, 'Non-Color'), ('normal', nrm, 'Non-Color')):
        _save_png(arr, os.path.join(C.SRC4K, ac, f'{stem}_{kind}.png'), cs)
        out[kind] = _save_png(arr, os.path.join(C.tex_dir(ac), f'{stem}_{kind}.png'), cs, out_res)
    m = M.pbr(f'CK_{slot}_{ac}', out['color'], out['orm'], out['normal'])
    for o in objs:
        o.data.materials.clear()
        o.data.materials.append(m)
        o.data.polygons.foreach_set('material_index', np.zeros(len(o.data.polygons), np.int32))
    return dict(slot=slot, objects=len(objs), res=res, out=out_res, material=m.name)


def lightmap(ac, res=LIGHTMAP_RES, samples=256):
    """UVLightmap on every static part; bake the sky light (no sun) with the exterior in place, store it as a
    sRGB PNG of irradiance / scale. The scale goes into the sidecar."""
    sc = bpy.context.scene
    C.gpu()
    only(ac, ext=True)
    objs = statics(ac)
    apply_all(objs)
    for o in objs:
        if o.data.uv_layers.get('UVLightmap'):
            o.data.uv_layers.remove(o.data.uv_layers['UVLightmap'])
        if not o.data.uv_layers.get('UVMap'):
            o.data.uv_layers.new(name='UVMap')
    uv_atlas(objs, 'UVLightmap', margin=0.003, angle=55)
    target = _img(f'_bake_{ac}_lightmap', res)
    px, restore = proxy(objs, 'UVLightmap')
    # a temporary target node in each material, reading nothing (the bake writes through the active node)
    mats, nodes = _targets([px], target)
    _select([px])
    sun = bpy.data.objects.get('_sun')
    sun_state = sun.hide_render if sun else None
    if sun:
        sun.hide_render = True
    import cockpit_render as R
    R.world()
    if sun:
        sun.hide_render = True
    bk = sc.render.bake
    bk.margin = 4; bk.use_clear = True; bk.target = 'IMAGE_TEXTURES'
    sc.cycles.samples = samples
    sc.cycles.use_denoising = False
    bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, margin=4)
    a = np.empty(res * res * 4, np.float32)
    target.pixels.foreach_get(a)
    a = a.reshape(res, res, 4)[..., :3]
    for m, tn in nodes.items():
        m.node_tree.nodes.remove(tn)
    bpy.data.images.remove(target)
    restore()
    for o in objs:
        o.data.uv_layers.active = o.data.uv_layers['UVMap']
        o.data.uv_layers['UVMap'].active_render = True
    if sun:
        sun.hide_render = sun_state
    # denoise lightly (a 3x3 median over each channel keeps edges)
    scale = float(np.percentile(a[a > 0], 99.5)) if (a > 0).any() else 1.0
    enc = np.clip(a / scale, 0, 1) ** (1 / 2.2)
    _save_png(enc, os.path.join(C.tex_dir(ac), f'cockpit_{ac}_lightmap.png'), 'sRGB')
    only(ac, ext=True)
    return dict(objects=len(objs), res=res, scale=round(scale, 5), encoding='png sRGB: irradiance = scale * srgb_to_linear(texel)')


def texture(ac, res=4096, out_res=2048, slots=None):
    only(ac)
    out = {}
    for slot in (slots or C.BAKED_SLOTS):
        out[slot] = bake_slot(ac, slot, res, out_res)
        C.save()
    out['lightmap'] = lightmap(ac)
    bpy.data.collections[f'cockpit_{ac}']['lightmap'] = json.dumps(out['lightmap'])
    return out
