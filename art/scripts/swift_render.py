# Sky Runner aircraft: pictures of the Swift Runner for looking at while it is made (swift_main.py view / render).
import math, os
import bpy
from mathutils import Vector
import sr_common as C

E = (0, 0.80, 0.75)
VIEWS = {
    'front34': ((-5.4, 1.5, -7.2), (0, 0.0, 0.1), 40), 'side': ((-12, 0.4, 0.4), (0, 0.0, 0.4), 40), 'rear34': ((5.4, 2.2, 7.0), (0, 0.1, 0.5), 42),
    'top': ((0.01, 14, 0.4), (0, 0, 0.39), 42), 'below': ((-3.6, -3.4, -4.6), (0, 0.0, 0.2), 50), 'front': ((0, 0.4, -12), (0, 0.05, 0), 42),
    'eye_ahead': (E, (0, 0.62, -3.0), 90), 'eye_left': (E, (-3.0, 0.45, 0.0), 90), 'eye_right': (E, (3.0, 0.45, 0.0), 90), 'eye_up': (E, (0, 2.0, -0.6), 90), 'eye_down': (E, (0, -0.27, -0.15), 80),
    'levers': (E, (-0.30, 0.18, 0.42), 50), 'cockpit_out': ((-1.9, 1.3, -0.4), (0, 0.5, 0.6), 40), 'name': ((-1.9, 0.5, 0.3), (-0.4, 0.15, 0.3), 40), 'nose': ((-2.0, 0.35, -4.9), (0, -0.1, -2.3), 38), 'tail': ((2.6, 1.3, 6.0), (0, 0.5, 3.2), 36), 'legs': ((-2.6, -0.8, -2.2), (-0.5, -0.8, 0.0), 44), 'folded': ((-3.6, -3.4, -4.6), (0, 0.0, 0.2), 50),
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
        m = bpy.data.materials.get('swift.' + nm)
        if m and not any(n.type == 'TEX_IMAGE' for n in (m.node_tree.nodes if m.node_tree else [])):
            m.use_nodes = True; b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'); b.inputs['Base Color'].default_value = (*col, 1); b.inputs['Alpha'].default_value = al; b.inputs['Roughness'].default_value = 0.35
    # a sea and its horizon, for the views from the seat
    bpy.ops.mesh.primitive_plane_add(size=60000, location=(0, 0, -120)); sea = bpy.context.object; sea.name = '_vsea'; m = bpy.data.materials.new('_vsea'); m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'); b.inputs['Base Color'].default_value = (0.02, 0.10, 0.14, 1); b.inputs['Roughness'].default_value = 0.5; sea.data.materials.append(m); cam.data.clip_end = 60000
    for nm, (eye, at, fov) in VIEWS.items():
        if only and nm not in only:
            continue
        sea.hide_render = not nm.startswith(('eye_', 'levers'))
        cam.location = C.gv(*eye); d = C.gv(*at) - C.gv(*eye); cam.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler(); cam.data.angle = math.radians(fov)
        for g in bpy.data.objects:
            if '.Gear' in g.name and g.get('fold') and 'lod1' not in g.name:
                f = g['fold'] if nm == 'folded' else (0, 0, 0); g.rotation_mode = 'XYZ'; g.rotation_euler = (f[0], -f[2], f[1])
        sc.render.filepath = os.path.join(out, nm + '.png'); bpy.ops.render.render(write_still=True)


def parents(o):
    while o.parent:
        o = o.parent; yield o
