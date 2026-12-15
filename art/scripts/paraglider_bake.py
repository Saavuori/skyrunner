# Sky Runner paraglider trike: bakes the LOD0 chassis (and so the first-person rig) into one 2048 atlas.
# Procedural Cycles source materials, one per source material name (the face attribute 'pg_src'), are baked through
# a shared smart-projected UV layer into base colour, ORM (occlusion, roughness, metallic) and a tangent-space normal map.
import bpy, os, math
import numpy as np
import paraglider_common as C
import paraglider_tex as T

RES = 2048
GRIME = {'powder': 0.55, 'alu': 0.35, 'alu_dark': 0.25, 'steel': 0.3, 'weld': 0.2, 'engine': 0.3, 'fins': 0.45,
         'stainless': 0.2, 'carbon': 0.15, 'rubber': 0.25, 'rim': 0.5, 'disc': 0.4, 'seat': 0.25, 'seat_trim': 0.3,
         'webbing': 0.2, 'tank': 0.5, 'red': 0.2, 'yellow': 0.3, 'screen': 0.0, 'net': 0.1, 'foam': 0.2, 'glass': 0.0}
DUSTY = {'powder', 'rim', 'alu_dark', 'disc', 'steel', 'tank', 'alu'}
BUMP = {  # (kind, scale, strength)
    'powder': ('noise', 260, 0.06), 'alu': ('brush', 900, 0.05), 'alu_dark': ('noise', 300, 0.04), 'steel': ('noise', 300, 0.05),
    'weld': ('ripple', 900, 0.5), 'engine': ('noise', 140, 0.22), 'fins': ('noise', 160, 0.18), 'stainless': ('noise', 200, 0.05),
    'carbon': ('weave', 160, 0.12), 'rubber': ('noise', 500, 0.12), 'rim': ('noise', 260, 0.05), 'disc': ('ring', 300, 0.1),
    'seat': ('weave', 250, 0.2), 'seat_trim': ('weave', 250, 0.2), 'webbing': ('ribbed', 400, 0.25), 'tank': ('noise', 60, 0.03),
    'red': ('noise', 200, 0.03), 'yellow': ('noise', 200, 0.05), 'screen': ('noise', 50, 0.0), 'net': ('noise', 300, 0.1),
    'foam': ('noise', 300, 0.3), 'glass': ('noise', 50, 0.0),
}


def src_material(name):
    col, rough, metal = C.SRC[name]
    m = bpy.data.materials.get('_src_' + name)
    if m:
        bpy.data.materials.remove(m)
    m = bpy.data.materials.new('_src_' + name)
    m.use_nodes = True
    nt = m.node_tree; nt.nodes.clear(); N = nt.nodes; L = nt.links
    out = N.new('ShaderNodeOutputMaterial'); out.name = 'OUT'
    bs = N.new('ShaderNodeBsdfPrincipled'); bs.name = 'BSDF'
    tc = N.new('ShaderNodeTexCoord')
    nz = N.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 9; nz.inputs['Detail'].default_value = 6
    L.new(tc.outputs['Object'], nz.inputs['Vector'])
    big = N.new('ShaderNodeTexNoise'); big.inputs['Scale'].default_value = 2.5; big.inputs['Detail'].default_value = 3
    L.new(tc.outputs['Object'], big.inputs['Vector'])
    # base colour with a gentle variation
    c = C.lin(col)
    rgb = N.new('ShaderNodeRGB'); rgb.outputs[0].default_value = c + (1,)
    var = N.new('ShaderNodeMapRange'); var.inputs['To Min'].default_value = 0.9; var.inputs['To Max'].default_value = 1.08
    L.new(nz.outputs['Fac'], var.inputs['Value'])
    mul = N.new('ShaderNodeMix'); mul.data_type = 'RGBA'; mul.blend_type = 'MULTIPLY'; mul.inputs['Factor'].default_value = 1
    L.new(rgb.outputs[0], mul.inputs['A']); L.new(var.outputs[0], mul.inputs['B'])
    cur = mul.outputs['Result']
    if name == 'stainless':
        # heat tint: gold and blue patches near the hot end
        for tint, sc_, amt in (('#a07a40', 3.0, 0.55), ('#3c4c78', 5.0, 0.35)):
            n2 = N.new('ShaderNodeTexNoise'); n2.inputs['Scale'].default_value = sc_; L.new(tc.outputs['Object'], n2.inputs['Vector'])
            mr = N.new('ShaderNodeMapRange'); mr.inputs['From Min'].default_value = 0.45; mr.inputs['From Max'].default_value = 0.7
            mr.inputs['To Max'].default_value = amt; L.new(n2.outputs['Fac'], mr.inputs['Value'])
            mx = N.new('ShaderNodeMix'); mx.data_type = 'RGBA'
            mx.inputs['B'].default_value = C.lin(tint) + (1,)
            L.new(mr.outputs[0], mx.inputs['Factor']); L.new(cur, mx.inputs['A']); cur = mx.outputs['Result']
    # grime in the crevices (ambient occlusion) and dust low down
    ao = N.new('ShaderNodeAmbientOcclusion'); ao.samples = 16; ao.inputs['Distance'].default_value = 0.06
    inv = N.new('ShaderNodeMath'); inv.operation = 'SUBTRACT'; inv.inputs[0].default_value = 1.0
    L.new(ao.outputs['AO'], inv.inputs[1])
    g = N.new('ShaderNodeMath'); g.operation = 'MULTIPLY'; g.inputs[1].default_value = GRIME[name]
    L.new(inv.outputs[0], g.inputs[0])
    gr = N.new('ShaderNodeMix'); gr.data_type = 'RGBA'; gr.inputs['B'].default_value = C.lin('#3d352b') + (1,)
    L.new(g.outputs[0], gr.inputs['Factor']); L.new(cur, gr.inputs['A']); cur = gr.outputs['Result']
    dust_f = None
    if name in DUSTY:
        geo = N.new('ShaderNodeNewGeometry'); sep = N.new('ShaderNodeSeparateXYZ'); L.new(geo.outputs['Position'], sep.inputs[0])
        mr = N.new('ShaderNodeMapRange'); mr.inputs['From Min'].default_value = 0.45; mr.inputs['From Max'].default_value = 0.05
        mr.inputs['To Max'].default_value = 0.55; L.new(sep.outputs['Z'], mr.inputs['Value'])
        mm = N.new('ShaderNodeMath'); mm.operation = 'MULTIPLY'; L.new(mr.outputs[0], mm.inputs[0]); L.new(big.outputs['Fac'], mm.inputs[1])
        dust_f = mm.outputs[0]
        du = N.new('ShaderNodeMix'); du.data_type = 'RGBA'; du.inputs['B'].default_value = C.lin('#9c8a6c') + (1,)
        L.new(dust_f, du.inputs['Factor']); L.new(cur, du.inputs['A']); cur = du.outputs['Result']
    ob = N.new('ShaderNodeMix'); ob.data_type = 'RGBA'; ob.name = 'OUT_BASE'; ob.inputs['Factor'].default_value = 0
    L.new(cur, ob.inputs['A'])
    L.new(ob.outputs['Result'], bs.inputs['Base Color'])
    # roughness: varied, rougher where dirty or dusty
    rr = N.new('ShaderNodeMapRange'); rr.inputs['To Min'].default_value = max(0.03, rough - 0.07); rr.inputs['To Max'].default_value = min(1, rough + 0.07)
    L.new(nz.outputs['Fac'], rr.inputs['Value'])
    ra = N.new('ShaderNodeMath'); ra.operation = 'MULTIPLY_ADD'; ra.inputs[1].default_value = 0.35
    L.new(g.outputs[0], ra.inputs[0]); L.new(rr.outputs[0], ra.inputs[2])
    rcur = ra.outputs[0]
    if dust_f is not None:
        rd = N.new('ShaderNodeMath'); rd.operation = 'MULTIPLY_ADD'; rd.inputs[1].default_value = 0.5
        L.new(dust_f, rd.inputs[0]); L.new(rcur, rd.inputs[2]); rcur = rd.outputs[0]
    rc = N.new('ShaderNodeClamp'); rc.name = 'OUT_ROUGH'; L.new(rcur, rc.inputs['Value'])
    L.new(rc.outputs[0], bs.inputs['Roughness'])
    mv = N.new('ShaderNodeValue'); mv.name = 'OUT_METAL'; mv.outputs[0].default_value = metal
    if dust_f is not None and metal > 0:
        md = N.new('ShaderNodeMath'); md.operation = 'MULTIPLY_ADD'; md.inputs[1].default_value = -metal
        L.new(dust_f, md.inputs[0]); L.new(mv.outputs[0], md.inputs[2])
        mc = N.new('ShaderNodeClamp'); mc.name = 'OUT_METAL2'; L.new(md.outputs[0], mc.inputs['Value'])
        L.new(mc.outputs[0], bs.inputs['Metallic'])
    else:
        L.new(mv.outputs[0], bs.inputs['Metallic'])
    # surface detail as a bump: orange peel, cast metal, fabric weave, carbon twill, weld ripples
    kind, scale, strength = BUMP[name]
    if strength > 0:
        if kind == 'brush':
            # brushed: fine streaks along the tube (mostly vertical on the uprights)
            mp = N.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (1.0, 1.0, 0.012)
            L.new(tc.outputs['Object'], mp.inputs['Vector'])
            h = N.new('ShaderNodeTexNoise'); h.inputs['Scale'].default_value = scale; h.inputs['Detail'].default_value = 2
            L.new(mp.outputs['Vector'], h.inputs['Vector']); hout = h.outputs['Fac']
        elif kind in ('noise',):
            h = N.new('ShaderNodeTexNoise'); h.inputs['Scale'].default_value = scale; h.inputs['Detail'].default_value = 4
            L.new(tc.outputs['Object'], h.inputs['Vector']); hout = h.outputs['Fac']
        elif kind in ('weave', 'ribbed'):
            w1 = N.new('ShaderNodeTexWave'); w1.inputs['Scale'].default_value = scale; w1.wave_profile = 'SIN'
            L.new(tc.outputs['Object'], w1.inputs['Vector'])
            if kind == 'weave':
                w2 = N.new('ShaderNodeTexWave'); w2.inputs['Scale'].default_value = scale; w2.wave_profile = 'SIN'; w2.bands_direction = 'Y'
                L.new(tc.outputs['Object'], w2.inputs['Vector'])
                mx = N.new('ShaderNodeMath'); mx.operation = 'MULTIPLY'; L.new(w1.outputs['Fac'], mx.inputs[0]); L.new(w2.outputs['Fac'], mx.inputs[1])
                hout = mx.outputs[0]
            else:
                hout = w1.outputs['Fac']
        elif kind == 'ripple':
            w1 = N.new('ShaderNodeTexWave'); w1.inputs['Scale'].default_value = scale * 0.01; w1.wave_type = 'RINGS'
            L.new(tc.outputs['Object'], w1.inputs['Vector']); hout = w1.outputs['Fac']
        else:  # ring: machined brake disc
            w1 = N.new('ShaderNodeTexWave'); w1.inputs['Scale'].default_value = scale * 0.05; w1.wave_type = 'RINGS'
            L.new(tc.outputs['Object'], w1.inputs['Vector']); hout = w1.outputs['Fac']
        bp = N.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = strength; bp.inputs['Distance'].default_value = 0.002
        L.new(hout, bp.inputs['Height']); L.new(bp.outputs['Normal'], bs.inputs['Normal'])
    L.new(bs.outputs[0], out.inputs['Surface'])
    em = N.new('ShaderNodeEmission'); em.name = 'EMIT'
    tgt = N.new('ShaderNodeTexImage'); tgt.name = 'BAKE'
    N.active = tgt
    return m


def _route(m, what):
    nt = m.node_tree; N = nt.nodes; L = nt.links
    out = N['OUT']; em = N['EMIT']
    for l in list(out.inputs['Surface'].links):
        L.remove(l)
    for l in list(em.inputs['Color'].links):
        L.remove(l)
    if what == 'shader':
        L.new(N['BSDF'].outputs[0], out.inputs['Surface']); return
    src = {'base': N['OUT_BASE'].outputs['Result'], 'rough': N['OUT_ROUGH'].outputs[0],
           'metal': (N['OUT_METAL2'] if 'OUT_METAL2' in N else N['OUT_METAL']).outputs[0]}[what]
    L.new(src, em.inputs['Color'])
    L.new(em.outputs[0], out.inputs['Surface'])


def _new_img(name, float_=True):
    im = bpy.data.images.get(name)
    if im:
        bpy.data.images.remove(im)
    return bpy.data.images.new(name, RES, RES, alpha=False, float_buffer=float_)


def unwrap(objs):
    bpy.ops.object.mode_set(mode='OBJECT') if bpy.context.object and bpy.context.object.mode != 'OBJECT' else None
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        uv = o.data.uv_layers.get('Atlas') or o.data.uv_layers.new(name='Atlas')
        o.data.uv_layers.active = uv
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=0.0015, area_weight=0.0, correct_aspect=True, scale_to_bounds=False)
    bpy.ops.uv.pack_islands(rotate=True, margin=0.0015)
    bpy.ops.object.mode_set(mode='OBJECT')


def bake(objs, final_mat, glass_mat):
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'; sc.cycles.device = 'GPU'
    prefs = bpy.context.preferences.addons['cycles'].preferences
    for t in ('OPTIX', 'CUDA'):
        try:
            prefs.compute_device_type = t; prefs.get_devices()
            for d in prefs.devices:
                d.use = True
            break
        except Exception:
            pass
    if sc.world is None:
        sc.world = bpy.data.worlds.new('bake')
    sc.world.light_settings.distance = 0.25
    unwrap(objs)
    srcs = {n: src_material(n) for n in C.SRC_NAMES}
    # each object: one slot per source material, faces by pg_src
    for o in objs:
        me = o.data
        me.materials.clear()
        for n in C.SRC_NAMES:
            me.materials.append(srcs[n])
        a = me.attributes['pg_src']
        for p in me.polygons:
            p.material_index = max(0, a.data[p.index].value)
    imgs = {k: _new_img('_bake_' + k, True) for k in ('base', 'rough', 'metal', 'ao', 'nrm')}
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    sc.render.bake.margin = 6
    sc.render.bake.use_clear = True
    for k in ('base', 'rough', 'metal', 'ao', 'nrm'):
        for m in srcs.values():
            m.node_tree.nodes['BAKE'].image = imgs[k]
            m.node_tree.nodes.active = m.node_tree.nodes['BAKE']
            _route(m, k if k in ('base', 'rough', 'metal') else 'shader')
        if k in ('base', 'rough', 'metal'):
            sc.cycles.samples = 4
            bpy.ops.object.bake(type='EMIT')
        elif k == 'ao':
            sc.cycles.samples = 96
            bpy.ops.object.bake(type='AO')
        else:
            sc.cycles.samples = 8
            bpy.ops.object.bake(type='NORMAL', normal_space='TANGENT')
        print('baked', k)
    px = {k: np.array(imgs[k].pixels[:], np.float32).reshape(RES, RES, 4) for k in imgs}
    base = px['base'][..., :3]
    # the emission bake is linear: back to sRGB for the base colour file
    base = np.where(base <= 0.0031308, base * 12.92, 1.055 * np.power(np.clip(base, 0, None), 1 / 2.4) - 0.055)
    ao = px['ao'][..., 0]
    ao = 0.35 + 0.65 * ao   # keep the occlusion gentle: Cycles' AO is harsher than the engine wants
    orm = np.stack([ao, px['rough'][..., 0], px['metal'][..., 0]], axis=2)
    out = (T._img('PG_Chassis_atlas_base', base, os.path.join(C.TEX, 'chassis_base.png')),
           T._img('PG_Chassis_atlas_orm', orm, os.path.join(C.TEX, 'chassis_orm.png'), 'Non-Color'),
           T._img('PG_Chassis_atlas_nrm', px['nrm'][..., :3], os.path.join(C.TEX, 'chassis_nrm.png'), 'Non-Color'))
    mat = T.material(final_mat, out)
    gi = C.SRC_NAMES.index('glass')
    for o in objs:
        me = o.data
        a = me.attributes['pg_src']
        has_glass = any(a.data[p.index].value == gi for p in me.polygons)
        me.materials.clear()
        me.materials.append(mat)
        if has_glass:
            me.materials.append(glass_mat)
        for p in me.polygons:
            p.material_index = 1 if (has_glass and a.data[p.index].value == gi) else 0
        # the atlas becomes the only UV layer
        pal = me.uv_layers.get('UVMap')
        if pal:
            me.uv_layers.remove(pal)
        me.uv_layers['Atlas'].active = True
        me.uv_layers['Atlas'].active_render = True
    for m in srcs.values():
        bpy.data.materials.remove(m)
    for im in imgs.values():
        bpy.data.images.remove(im)
    return mat
