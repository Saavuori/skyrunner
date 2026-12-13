# Sky Runner aircraft: preview lighting, cameras and renders.
import math
import bpy
import numpy as np
from mathutils import Vector, Euler
import sr_common as C

SCRATCH = r"C:\Users\samps\AppData\Local\Temp\claude\s\683281121116\scratchpad"


def world_sky(sun_elev=38, sun_rot=150, strength=0.22):
    sc = bpy.context.scene
    w = sc.world or bpy.data.worlds.new('World')
    sc.world = w
    w.use_nodes = True
    nt = w.node_tree
    nt.nodes.clear()
    sky = nt.nodes.new('ShaderNodeTexSky')
    for t in ('NISHITA', 'MULTIPLE_SCATTERING', 'SINGLE_SCATTERING', 'PREETHAM'):
        try:
            sky.sky_type = t
            break
        except Exception:
            pass
    try:
        sky.sun_elevation = math.radians(sun_elev)
        sky.sun_rotation = math.radians(sun_rot)
        sky.altitude = 200
        sky.air_density = 1.0
        sky.dust_density = 1.5
        sky.sun_disc = False
    except Exception:
        pass
    bg = nt.nodes.new('ShaderNodeBackground')
    bg.inputs['Strength'].default_value = strength
    out = nt.nodes.new('ShaderNodeOutputWorld')
    nt.links.new(sky.outputs[0], bg.inputs[0])
    nt.links.new(bg.outputs[0], out.inputs[0])
    return sky


def studio(sun_elev=38, sun_rot=150, ground=True, exposure=0.0):
    sc = bpy.context.scene
    st = C.coll('_studio')
    sky = world_sky(sun_elev, sun_rot)
    sun = bpy.data.objects.get('_sun')
    if sun is None:
        sun = bpy.data.objects.new('_sun', bpy.data.lights.new('_sun', 'SUN'))
        st.objects.link(sun)
    sun.data.energy = 3.2
    sun.data.angle = math.radians(0.6)
    sun.data.color = (1.0, 0.96, 0.9)
    # point the sun to match the sky's sun direction
    el, az = math.radians(sun_elev), math.radians(sun_rot)
    d = Vector((math.sin(az) * math.cos(el), math.cos(az) * math.cos(el), math.sin(el)))
    sun.rotation_euler = d.to_track_quat('Z', 'Y').to_euler()
    if ground:
        g = bpy.data.objects.get('_ground')
        if g is None:
            me = bpy.data.meshes.new('_ground')
            s = 120
            me.from_pydata([(-s, -s, 0), (s, -s, 0), (s, s, 0), (-s, s, 0)], [], [(0, 1, 2, 3)])
            g = bpy.data.objects.new('_ground', me)
            st.objects.link(g)
        g.location = (0, 0, -1.55 + 0.0)
        m = bpy.data.materials.get('_ground') or ground_material()
        g.data.materials.clear(); g.data.materials.append(m)
    # Khronos PBR Neutral keeps saturated paint colours true (AgX pushes bright reds toward salmon);
    # it is also what three.js NeutralToneMapping implements
    try:
        sc.view_settings.view_transform = 'Khronos PBR Neutral'
        sc.view_settings.look = 'None'
    except Exception:
        sc.view_settings.view_transform = 'Standard'
    sc.view_settings.exposure = exposure
    return sun


def ground_material():
    """an asphalt taxiway (along the aircraft axis) with a worn yellow centre line, grass beyond; all procedural"""
    m = bpy.data.materials.new('_ground')
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    N = nt.nodes.new
    L = nt.links.new
    out = N('ShaderNodeOutputMaterial')
    bs = N('ShaderNodeBsdfPrincipled')
    tc = N('ShaderNodeTexCoord')
    sep = N('ShaderNodeSeparateXYZ'); L(tc.outputs['Object'], sep.inputs[0])
    ax = N('ShaderNodeMath'); ax.operation = 'ABSOLUTE'; L(sep.outputs['X'], ax.inputs[0])
    edge_n = N('ShaderNodeTexNoise'); edge_n.inputs['Scale'].default_value = 1.2; L(tc.outputs['Object'], edge_n.inputs['Vector'])
    ew = N('ShaderNodeMath'); ew.operation = 'MULTIPLY_ADD'; L(edge_n.outputs['Fac'], ew.inputs[0])
    ew.inputs[1].default_value = 0.8; ew.inputs[2].default_value = 6.6
    ed = N('ShaderNodeMath'); ed.operation = 'SUBTRACT'; L(ax.outputs[0], ed.inputs[0]); L(ew.outputs[0], ed.inputs[1])
    grass_t = N('ShaderNodeMapRange'); grass_t.inputs['From Min'].default_value = -0.05; grass_t.inputs['From Max'].default_value = 0.25
    L(ed.outputs[0], grass_t.inputs['Value'])
    # asphalt
    a1 = N('ShaderNodeTexNoise'); a1.inputs['Scale'].default_value = 140; a1.inputs['Detail'].default_value = 6
    a2 = N('ShaderNodeTexNoise'); a2.inputs['Scale'].default_value = 0.6; a2.inputs['Detail'].default_value = 4
    L(tc.outputs['Object'], a1.inputs['Vector']); L(tc.outputs['Object'], a2.inputs['Vector'])
    ar = N('ShaderNodeValToRGB')
    ar.color_ramp.elements[0].color = (0.028, 0.028, 0.03, 1); ar.color_ramp.elements[1].color = (0.085, 0.083, 0.08, 1)
    am = N('ShaderNodeMath'); am.operation = 'MULTIPLY_ADD'; L(a1.outputs['Fac'], am.inputs[0]); am.inputs[1].default_value = 0.6
    L(a2.outputs['Fac'], am.inputs[2])
    am2 = N('ShaderNodeMath'); am2.operation = 'MULTIPLY'; L(am.outputs[0], am2.inputs[0]); am2.inputs[1].default_value = 0.62
    L(am2.outputs[0], ar.inputs['Fac'])
    # centre line
    cl = N('ShaderNodeMapRange'); cl.inputs['From Min'].default_value = 0.075; cl.inputs['From Max'].default_value = 0.06
    L(ax.outputs[0], cl.inputs['Value'])
    wear = N('ShaderNodeTexNoise'); wear.inputs['Scale'].default_value = 9; L(tc.outputs['Object'], wear.inputs['Vector'])
    wr = N('ShaderNodeMapRange'); wr.inputs['From Min'].default_value = 0.35; wr.inputs['From Max'].default_value = 0.55
    L(wear.outputs['Fac'], wr.inputs['Value'])
    clw = N('ShaderNodeMath'); clw.operation = 'MULTIPLY'; L(cl.outputs[0], clw.inputs[0]); L(wr.outputs[0], clw.inputs[1])
    asph = N('ShaderNodeMix'); asph.data_type = 'RGBA'; L(clw.outputs[0], asph.inputs['Factor'])
    L(ar.outputs['Color'], asph.inputs['A']); asph.inputs['B'].default_value = (0.42, 0.29, 0.02, 1)
    # grass
    g1 = N('ShaderNodeTexNoise'); g1.inputs['Scale'].default_value = 0.4; g1.inputs['Detail'].default_value = 8
    g2 = N('ShaderNodeTexNoise'); g2.inputs['Scale'].default_value = 60; g2.inputs['Detail'].default_value = 10
    L(tc.outputs['Object'], g1.inputs['Vector']); L(tc.outputs['Object'], g2.inputs['Vector'])
    gr = N('ShaderNodeValToRGB')
    gr.color_ramp.elements[0].color = (0.03, 0.055, 0.012, 1); gr.color_ramp.elements[1].color = (0.09, 0.11, 0.03, 1)
    gm = N('ShaderNodeMath'); gm.operation = 'MULTIPLY_ADD'; L(g2.outputs['Fac'], gm.inputs[0]); gm.inputs[1].default_value = 0.5
    L(g1.outputs['Fac'], gm.inputs[2])
    gm2 = N('ShaderNodeMath'); gm2.operation = 'MULTIPLY'; L(gm.outputs[0], gm2.inputs[0]); gm2.inputs[1].default_value = 0.67
    L(gm2.outputs[0], gr.inputs['Fac'])
    mixc = N('ShaderNodeMix'); mixc.data_type = 'RGBA'; L(grass_t.outputs[0], mixc.inputs['Factor'])
    L(asph.outputs['Result'], mixc.inputs['A']); L(gr.outputs['Color'], mixc.inputs['B'])
    L(mixc.outputs['Result'], bs.inputs['Base Color'])
    rough = N('ShaderNodeMapRange'); L(grass_t.outputs[0], rough.inputs['Value'])
    rough.inputs['To Min'].default_value = 0.82; rough.inputs['To Max'].default_value = 0.95
    L(rough.outputs[0], bs.inputs['Roughness'])
    hb = N('ShaderNodeMath'); hb.operation = 'MULTIPLY_ADD'; L(g2.outputs['Fac'], hb.inputs[0]); L(grass_t.outputs[0], hb.inputs[1])
    L(a1.outputs['Fac'], hb.inputs[2])
    bump = N('ShaderNodeBump'); bump.inputs['Strength'].default_value = 0.35; bump.inputs['Distance'].default_value = 0.01
    L(hb.outputs[0], bump.inputs['Height'])
    L(bump.outputs['Normal'], bs.inputs['Normal'])
    L(bs.outputs[0], out.inputs[0])
    return m


def camera(name, loc_g, target_g, lens=50, sensor=36):
    cam = bpy.data.objects.get(name)
    if cam is None:
        cam = bpy.data.objects.new(name, bpy.data.cameras.new(name))
        C.coll('_studio').objects.link(cam)
    cam.data.lens = lens
    cam.data.sensor_width = sensor
    cam.data.clip_start = 0.05
    cam.data.clip_end = 2000
    loc = Vector(C.g2b(loc_g).tolist()); tgt = Vector(C.g2b(target_g).tolist())
    cam.location = loc
    cam.rotation_euler = (tgt - loc).to_track_quat('-Z', 'Y').to_euler()
    return cam


def render(path, cam, res=(960, 540), engine='CYCLES', samples=64, only=None, denoise=True):
    sc = bpy.context.scene
    sc.camera = cam
    sc.render.engine = engine
    sc.render.resolution_x, sc.render.resolution_y = res
    sc.render.resolution_percentage = 100
    sc.render.film_transparent = False
    if engine == 'CYCLES':
        sc.cycles.device = 'GPU'
        sc.cycles.samples = samples
        sc.cycles.use_denoising = denoise
        try:
            sc.cycles.denoiser = 'OPTIX'
        except Exception:
            pass
        sc.cycles.max_bounces = 8
    sc.render.image_settings.file_format = 'PNG'
    sc.render.filepath = path
    hidden = []
    if only is not None:
        for c in bpy.data.collections:
            if c.name.startswith('_'):
                continue
            lc = _layer_coll(bpy.context.view_layer.layer_collection, c.name)
            if lc is not None:
                ex = c.name not in only
                hidden.append((lc, lc.exclude))
                lc.exclude = ex
    bpy.ops.render.render(write_still=True)
    for lc, ex in hidden:
        lc.exclude = ex
    return path


def _layer_coll(lc, name):
    if lc.collection.name == name:
        return lc
    for ch in lc.children:
        r = _layer_coll(ch, name)
        if r:
            return r
    return None


def quick_materials(ac, paint):
    """simple preview materials before the bake exists"""
    def pb(name, col, rough=0.4, metal=0.0, coat=0.0, alpha=1.0):
        m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
        m.use_nodes = True
        b = m.node_tree.nodes.get('Principled BSDF')
        b.inputs['Base Color'].default_value = col
        b.inputs['Roughness'].default_value = rough
        b.inputs['Metallic'].default_value = metal
        b.inputs['Coat Weight'].default_value = coat
        b.inputs['Alpha'].default_value = alpha
        return m
    pb(f'{ac}.Paint', C.lin(paint) + (1,), 0.35, 0, 1.0)
    pb(f'{ac}.Trim', (0.05, 0.05, 0.05, 1), 0.6)
    pb(f'{ac}.Glass', (0.05, 0.07, 0.08, 1), 0.03, 0, 0, 0.35)
    pb(f'{ac}.Parts', (0.4, 0.4, 0.42, 1), 0.4, 0.6)
    pb(f'{ac}.Interior', (0.3, 0.27, 0.22, 1), 0.7)
    pb(f'{ac}.Upgrades', (0.7, 0.7, 0.7, 1), 0.3, 0.5)
    pb(f'{ac}.Floats', (0.6, 0.6, 0.62, 1), 0.35, 0.7)
