# Sky Runner aircraft: pictures of the Jet Runner for looking at while it is made (jet_main.py view / render).
import math, os
import bpy
from mathutils import Vector
import sr_common as C

VIEWS = {
    'front34': ((-6.2, 1.7, -7.0), (0, 0.15, 0.0), 40), 'side': ((-14, 0.5, 0.2), (0, 0.25, 0.2), 40), 'rear34': ((5.6, 2.6, 8.2), (0, 0.4, 0.8), 40),
    'top': ((0.01, 16, 0.3), (0, 0, 0.29), 44), 'below': ((-4.4, -3.4, -4.6), (0, -0.2, 0.0), 42), 'front': ((0, 0.4, -14), (0, 0.2, 0), 42),
    'right_side': ((14, 0.5, 0.2), (0, 0.25, 0.2), 40), 'rear': ((0, 0.7, 15), (0, 0.25, 0), 42), 'eye_ahead': ((-0.30, 0.62, -1.02), (-0.30, 0.42, -3.0), 90), 'eye_left': ((-0.30, 0.62, -1.02), (-3.0, 0.25, -1.3), 90), 'eye_right': ((-0.30, 0.62, -1.02), (3.0, 0.15, -1.9), 90),
    'eye': ((-0.30, 0.62, -1.02), (-0.24, 0.30, -3.0), 82), 'left': ((-0.30, 0.62, -1.02), (-3.0, 0.1, -1.4), 82), 'cabin': ((-1.5, 1.75, -2.5), (0.05, 0.0, -1.2), 45), 'gear': ((3.0, -0.75, 2.3), (0.7, -0.75, 0.1), 38),
    'levers': ((-0.30, 0.62, -1.02), (0.0, -0.10, -1.31), 38), 'legs': ((3.0, -0.55, -3.0), (0.75, -0.75, 0.15), 34),
    'scoop': ((-1.7, 1.7, -1.6), (0, 0.8, 0.8), 40), 'tail': ((2.6, 1.0, 6.2), (0, 0.8, 3.4), 40),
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
        m = bpy.data.materials.get('jet.' + nm)
        if m and not any(n.type == 'TEX_IMAGE' for n in (m.node_tree.nodes if m.node_tree else [])):
            m.use_nodes = True; b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'); b.inputs['Base Color'].default_value = (*col, 1); b.inputs['Alpha'].default_value = al; b.inputs['Roughness'].default_value = 0.35
    # a sea and its horizon, for the views from the seat
    bpy.ops.mesh.primitive_plane_add(size=60000, location=(0, 0, -120)); sea = bpy.context.object; sea.name = '_vsea'; m = bpy.data.materials.new('_vsea'); m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'); b.inputs['Base Color'].default_value = (0.02, 0.10, 0.14, 1); b.inputs['Roughness'].default_value = 0.5; sea.data.materials.append(m); cam.data.clip_end = 60000
    for nm, (eye, at, fov) in VIEWS.items():
        if only and nm not in only:
            continue
        sea.hide_render = not nm.startswith('eye_')
        cam.location = C.gv(*eye); d = C.gv(*at) - C.gv(*eye); cam.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler(); cam.data.angle = math.radians(fov)
        sc.render.filepath = os.path.join(out, nm + '.png'); bpy.ops.render.render(write_still=True)


def parents(o):
    while o.parent:
        o = o.parent; yield o
