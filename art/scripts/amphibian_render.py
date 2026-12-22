# Sky Runner aircraft: pictures of the Tide Runner for looking at while it is made (amphibian_main.py view / render).
import math, os
import bpy
from mathutils import Vector
import sr_common as C

VIEWS = {
    'front34': ((-5.6, 1.5, -6.8), (0, 0.05, -0.2), 40), 'side': ((-13, 0.6, 0.3), (0, 0.25, 0.4), 42), 'rear34': ((6.0, 2.4, 7.6), (0, 0.3, 0.6), 40),
    'top': ((0.01, 15, 0.6), (0, 0, 0.5), 46), 'below': ((-4.4, -3.6, -4.2), (0, -0.4, -0.2), 40), 'bow': ((-2.4, 0.4, -4.9), (0, 0.0, -1.6), 40),
    'gear': ((3.4, -0.7, 2.6), (0.6, -0.7, 0.2), 38), 'eye': ((-0.28, 0.50, -0.80), (-0.2, 0.05, -3.0), 78), 'cabin': ((-1.5, 1.5, -2.2), (0.1, -0.1, -1.1), 45), 'foot': ((-1.5, 0.7, -3.0), (-0.35, 0.05, -2.0), 40), 'spon': ((-2.9, 0.1, -2.6), (-1.0, -0.6, -0.4), 40), 'deck': ((1.5, 0.75, 3.0), (0, 0.1, 1.6), 50),
    'panel': ((0.0, 0.52, -0.95), (0, 0.0, -1.75), 70), 'pod': ((2.6, 2.0, 2.6), (0, 0.95, 0.6), 40),
}


def run(out, kind, only=None):
    out, _, sel = out.partition('@'); only = sel.split(',') if sel else only
    os.makedirs(out, exist_ok=True)
    sc = bpy.context.scene
    for o in list(bpy.data.objects):
        if o.name.startswith('_v'):
            bpy.data.objects.remove(o, do_unlink=True)
    cam = bpy.data.objects.new('_vcam', bpy.data.cameras.new('_vcam')); sc.collection.objects.link(cam); sc.camera = cam
    cam.data.clip_start = 0.02
    sun = bpy.data.objects.new('_vsun', bpy.data.lights.new('_vsun', 'SUN')); sun.data.energy = 3.4; sun.data.angle = 0.01; sun.rotation_euler = (math.radians(48), 0, math.radians(150)); sc.collection.objects.link(sun)
    w = sc.world or bpy.data.worlds.new('World'); sc.world = w; w.use_nodes = True
    bg = next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND'); bg.inputs[0].default_value = (0.45, 0.58, 0.75, 1); bg.inputs[1].default_value = 0.75
    sc.render.engine = 'CYCLES'; sc.cycles.samples = 24 if kind == 'view' else 96; sc.cycles.use_denoising = True
    try:
        p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'OPTIX'; p.get_devices(); [setattr(d, 'use', True) for d in p.devices]; sc.cycles.device = 'GPU'
    except Exception as e:
        print('CPU', e)
    sc.render.resolution_x, sc.render.resolution_y = (960, 600) if kind == 'view' else (1600, 1000)
    sc.view_settings.view_transform = 'Khronos PBR Neutral'
    for o in bpy.data.objects:
        h = o.get('default_hidden') or any(p.get('default_hidden') for p in parents(o)); o.hide_render = bool(h) or 'lod1' in o.name
    # before the textures exist: plain colours, and glass one can see through
    for nm, col, al in (('Paint', (0.75, 0.75, 0.72), 1), ('Trim', (0.12, 0.12, 0.13), 1), ('Parts', (0.4, 0.4, 0.42), 1), ('Interior', (0.30, 0.27, 0.24), 1), ('PanelScreen', (0.02, 0.03, 0.05), 1), ('Glass', (0.05, 0.07, 0.08), 0.15)):
        m = bpy.data.materials.get('tide.' + nm)
        if m and not any(n.type == 'TEX_IMAGE' for n in (m.node_tree.nodes if m.node_tree else [])):
            m.use_nodes = True; b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'); b.inputs['Base Color'].default_value = (*col, 1); b.inputs['Alpha'].default_value = al; b.inputs['Roughness'].default_value = 0.35
    for nm, (eye, at, fov) in VIEWS.items():
        if only and nm not in only:
            continue
        cam.location = C.gv(*eye); d = C.gv(*at) - C.gv(*eye); cam.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler(); cam.data.angle = math.radians(fov)
        sc.render.filepath = os.path.join(out, nm + '.png'); bpy.ops.render.render(write_still=True)


def parents(o):
    while o.parent:
        o = o.parent; yield o
