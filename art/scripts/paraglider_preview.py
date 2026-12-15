# Quick look renders (not the review renders): a plain sky and a grey ground, Cycles at low samples.
#   blender -b art/blender/paraglider.blend --python art/scripts/paraglider_preview.py -- <outdir> [lod]
import bpy, sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import paraglider_common as C
from mathutils import Vector

args = sys.argv[sys.argv.index('--') + 1:]
out = args[0]; os.makedirs(out, exist_ok=True)
lod = int(args[1]) if len(args) > 1 else 0
sc = bpy.context.scene
for c in bpy.data.collections:
    if c.name.startswith('Paraglider_LOD'):
        lc = bpy.context.view_layer.layer_collection.children.get(c.name)
        if lc:
            lc.exclude = c.name != f'Paraglider_LOD{lod}'
w = bpy.data.worlds.new('pv'); sc.world = w
nt = w.node_tree; nt.nodes.clear()
sky = nt.nodes.new('ShaderNodeTexSky')
try:
    sky.sky_type = 'MULTIPLE_SCATTERING'
except Exception:
    pass
sky.sun_elevation = math.radians(35); sky.sun_rotation = math.radians(140)
bg = nt.nodes.new('ShaderNodeBackground'); bg.inputs[1].default_value = 0.35
o = nt.nodes.new('ShaderNodeOutputWorld')
nt.links.new(sky.outputs[0], bg.inputs[0]); nt.links.new(bg.outputs[0], o.inputs[0])
bpy.ops.mesh.primitive_plane_add(size=60)
g = bpy.context.object; gm = bpy.data.materials.new('pv_ground'); g.data.materials.append(gm)
gm.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.18, 0.2, 0.14, 1)
sc.render.engine = 'CYCLES'; sc.cycles.device = 'GPU'; sc.cycles.samples = 48; sc.cycles.use_denoising = True
prefs = bpy.context.preferences.addons['cycles'].preferences
for t in ('OPTIX', 'CUDA'):
    try:
        prefs.compute_device_type = t; prefs.get_devices()
        for d in prefs.devices:
            d.use = True
        break
    except Exception:
        pass
sc.render.resolution_x, sc.render.resolution_y = 1280, 720
sc.view_settings.view_transform = 'AgX'


def cam(name, loc, tgt, lens=35):
    cd = bpy.data.cameras.new(name); cd.lens = lens; cd.clip_start = 0.02
    co = bpy.data.objects.new(name, cd); sc.collection.objects.link(co)
    co.location = C.V(*loc); co.rotation_euler = (C.V(*tgt) - C.V(*loc)).to_track_quat('-Z', 'Y').to_euler()
    return co


shots = {
    'front34': ((2.6, 2.4, 1.3), (0.2, 0, 0.7), 35),
    'side': ((0.3, 4.5, 0.9), (0.3, 0, 0.8), 40),
    'rear34': ((-3.0, -2.2, 1.6), (-0.6, 0, 0.9), 35),
    'top': ((0.2, 0.01, 6.0), (0.2, 0, 0.5), 30),
    'full': ((16, 12, 4.5), (0, 0, 4.5), 30),
    'eye': ((-0.08, 0, 1.32), (2.0, 0, 0.2), 14),
    'eye_up': ((-0.08, 0, 1.32), (0.5, 0.3, 5.0), 14),
}
only = args[2].split(',') if len(args) > 2 else list(shots)
for k in only:
    loc, tgt, lens = shots[k]
    sc.camera = cam(k, loc, tgt, lens)
    sc.render.filepath = os.path.join(out, f'{k}_lod{lod}.png')
    bpy.ops.render.render(write_still=True)
