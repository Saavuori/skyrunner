# Sky Runner utility helicopter: the review renders (Cycles), written to docs/art/helicopter/.
#   blender -b art/blender/helicopter.blend --python art/scripts/helicopter_render.py -- [shots] [--samples N] [--res %] [--out dir]
# shots: hover (over the grass strip), coast (in flight along the coast), eye (the pilot's view), panel (the
# instruments close up), cabin (the cockpit from the left door), top and side (orthographic), doors (parked, doors open),
# head (the rotor head). The scenery (sky, strip, coast, sea, trees from art/blender/environment.blend) is the
# paraglider trike's: its functions are read from paraglider_render.py, so the two aircraft are shown in the same light.
import bpy, sys, os, math, json
import numpy as np
from mathutils import Vector, Matrix
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import helicopter_common as C
import helicopter_body as B
import helicopter_cabin as CB

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
SAMPLES = int(argv[argv.index('--samples') + 1]) if '--samples' in argv else 256
RESP = int(argv[argv.index('--res') + 1]) if '--res' in argv else 100
RDIR = argv[argv.index('--out') + 1] if '--out' in argv else os.path.join(C.ROOT, 'docs', 'art', 'helicopter')
_skip = {argv[i + 1] for i, a in enumerate(argv[:-1]) if a.startswith('--')}
SHOTS = [a for a in argv if not a.startswith('--') and a not in _skip] or ['hover', 'coast', 'eye', 'panel', 'cabin', 'top', 'side', 'doors', 'head']

# the trike's scenery helpers, without running its shots
_src = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'paraglider_render.py'), encoding='utf-8').read()
_src = _src[:_src.rindex('\nmain()')]
_keep = sys.argv[:]
sys.argv = sys.argv[:sys.argv.index('--') + 1] if '--' in sys.argv else sys.argv
PR = {'__name__': 'paraglider_scenery', '__file__': os.path.join(os.path.dirname(os.path.abspath(__file__)), 'paraglider_render.py')}
exec(compile(_src, 'paraglider_render.py', 'exec'), PR)
sys.argv = _keep
sc = bpy.context.scene
V = C.V


def setup():
    PR['SAMPLES'] = SAMPLES; PR['RESP'] = RESP
    PR['setup_render']()
    sc.cycles.samples = SAMPLES
    sc.render.resolution_percentage = RESP
    sc.render.image_settings.file_format = 'PNG'
    for c in bpy.data.collections:
        if c.name.startswith('Helicopter_LOD'):
            lc = bpy.context.view_layer.layer_collection.children.get(c.name)
            if lc:
                lc.exclude = c.name != 'Helicopter_LOD0'
    # glass that renders as glass (the game's material is a plain alpha blend)
    m = bpy.data.materials['HE_Glass']
    nt = m.node_tree
    bs = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    for l in list(bs.inputs['Alpha'].links) + list(bs.inputs['Base Color'].links):
        nt.links.remove(l)
    bs.inputs['Base Color'].default_value = (0.92, 0.97, 0.98, 1)
    bs.inputs['Alpha'].default_value = 0.14
    bs.inputs['Roughness'].default_value = 0.02
    for n in ('HE_RotorDisc', 'HE_TailRotorDisc'):
        bpy.data.materials[n].use_backface_culling = False


def ob(n):
    return bpy.data.objects[n]


def rig(inputs):
    """poses the moving parts from the sidecar's channels, as the game does (Blender's axes: glTF (x, y, z) = (x, z, -y))"""
    side = json.load(open(os.path.join(C.OUT, 'helicopter.json'), encoding='utf-8'))
    parts = [p for i in side['instruments'].values() for p in i['parts']] + side['controls'] + side['lights'] + side['exterior']
    for p in parts:
        o = ob(p['node'])
        if 'he_bind' not in o:
            o['he_bind'] = [list(r) for r in o.matrix_basis]
        Mb = Matrix(o['he_bind'])
        R = Matrix.Identity(4); T = Vector((0, 0, 0))
        for ch in p['channels']:
            v = inputs.get(ch['input'], 0.0)
            if ch.get('min') is not None:
                v = max(ch['min'], v)
            if ch.get('max') is not None:
                v = min(ch['max'], v)
            a = ch['axis']; ax = Vector((a[0], -a[2], a[1]))
            if ch['kind'] == 'rotate':
                R = R @ Matrix.Rotation(math.radians(ch['rest_deg'] + ch['deg_per_unit'] * v), 4, ax)
            else:
                T += ax * (ch['rest_m'] + ch['m_per_unit'] * v)
        o.matrix_basis = Mb @ Matrix.Translation(T) @ R


FLIGHT = dict(airspeed_kt=78, bank_deg=6, pitch_deg=-3, altitude_ft=1240, heading_deg=148, vertical_speed_fpm=250, lateral_g=0.02,
              engine_rpm_pct=101, rotor_rpm_pct=101, manifold_inhg=23.5, fuel_fraction=0.68, pitch=-0.25, roll=0.15, collective=0.55,
              throttle=0.9, rudder=-0.15, coning_deg=2.0, rotor_angle_deg=25.0)
HOVER = dict(FLIGHT, airspeed_kt=0, bank_deg=-2, pitch_deg=2, altitude_ft=35, vertical_speed_fpm=0, manifold_inhg=24.5, pitch=0.05, roll=-0.1, collective=0.6, heading_deg=212)
PARKED = dict(fuel_fraction=0.68, heading_deg=212, coning_deg=-1.5, door_left=1, door_right=1, manifold_inhg=29.9, altitude_ft=20, warn_low_rpm=1, warn_oil=1, warn_gen=1)


def spin(on):
    for n in ('Blade1', 'Blade2', 'TailRotor'):
        ob(n).hide_render = on
    for n in ('RotorDisc', 'TailRotorDisc'):
        ob(n).hide_render = not on


def pose(loc=(0, 0, 0), heading=0.0, bank=0.0, pitch=0.0):
    R = Matrix.Rotation(heading, 4, 'Z') @ Matrix.Rotation(-pitch, 4, 'X') @ Matrix.Rotation(-bank, 4, 'Y')
    ob('Helicopter').matrix_world = Matrix.Translation(Vector(loc)) @ R
    bpy.context.view_layer.update()


def wpt(local):
    return ob('Helicopter').matrix_world @ V(*local)


def camera(*a, **k):
    return PR['camera'](*a, **k)


def shoot(name, cam):
    sc.camera = cam
    os.makedirs(RDIR, exist_ok=True)
    sc.render.filepath = os.path.join(RDIR, name + '.png')
    bpy.ops.render.render(write_still=True)
    print('RENDERED', sc.render.filepath)


def studio(elev=38, rot=140):
    """a plain apron under the trike's sky, for the orthographic and close-up shots"""
    PR['world_sky'](elev, rot, strength=0.55, sun=(PR['sun_dir'](elev, rot), 3.6, '#fff0dc'))
    bpy.ops.mesh.primitive_plane_add(size=600, location=(0, 0, 0))
    g = bpy.context.object; g.name = 'apron'
    m = bpy.data.materials.new('apron'); m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (0.36, 0.36, 0.35, 1); b.inputs['Roughness'].default_value = 0.85
    nz = m.node_tree.nodes.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 1.2; nz.inputs['Detail'].default_value = 8
    mr = m.node_tree.nodes.new('ShaderNodeMapRange'); mr.inputs['To Min'].default_value = 0.75; mr.inputs['To Max'].default_value = 1.1
    mx = m.node_tree.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs['Factor'].default_value = 1
    mx.inputs['A'].default_value = (0.36, 0.36, 0.35, 1)
    m.node_tree.links.new(nz.outputs['Fac'], mr.inputs['Value']); m.node_tree.links.new(mr.outputs[0], mx.inputs['B'])
    m.node_tree.links.new(mx.outputs['Result'], b.inputs['Base Color'])
    g.data.materials.append(m)
    PR['rcoll']('_scene').objects.link(g); sc.collection.objects.unlink(g)


COAST_CAM = tuple(float(x) for x in argv[argv.index('--coastcam') + 1].split(',')) if '--coastcam' in argv else (-9.0, -7.5, 4.6)


def main():
    setup()
    eye = CB.EYE
    ground = [s for s in SHOTS if s in ('top', 'side', 'doors', 'head', 'cabin', 'panel', 'front')]
    if ground:
        studio()
        pose((0, 0, 0))
        if 'top' in ground or 'side' in ground or 'front' in ground:
            rig(dict(PARKED, door_left=0, door_right=0)); spin(False)
            if 'top' in ground:
                cam = camera('cam_top', (0, 0.9, 40), (0, 0.9, 0), ortho=11.5)
                cam.rotation_euler = (0, 0, math.pi / 2)
                shoot('helicopter_top', cam)
            if 'side' in ground:
                shoot('helicopter_side', camera('cam_side', (40, 0.9, 1.5), (0, 0.9, 1.5), ortho=11.5))
            if 'front' in ground:
                shoot('helicopter_front', camera('cam_front', (0, -40, 1.5), (0, 0, 1.5), ortho=9.5))
        if 'doors' in ground:
            rig(PARKED); spin(False)
            shoot('helicopter_parked_doors_open', camera('cam_doors', wpt((5.2, 3.6, 1.75)), wpt((-0.3, 0.0, 1.35)), 30))
        if 'head' in ground:
            rig(PARKED); spin(False)
            shoot('helicopter_rotor_head', camera('cam_head', wpt((1.25, 1.05, 3.05)), wpt((0.0, 0.0, 2.58)), 50, dof=(1.7, 5.6)))
        if 'cabin' in ground:
            rig(dict(PARKED, door_left=1, door_right=1)); spin(False)
            shoot('helicopter_cabin_left_door', camera('cam_cabin', wpt((0.95, -1.45, 1.55)), wpt((0.95, 0.2, 1.05)), 20))
        if 'panel' in ground:
            rig(dict(FLIGHT, warn_fuel_low=0)); spin(True)
            p = CB.PC + CB.N * 0.52 + CB.YD * 0.0
            shoot('helicopter_panel', camera('cam_panel', p, CB.PC - CB.YD * 0.02, 32))
        PR['clear_scene']()
    if 'hover' in SHOTS:
        PR['strip_scene']()
        rig(HOVER); spin(True)
        pose((0, 0, 1.6), heading=math.radians(0), bank=math.radians(-2), pitch=math.radians(2))
        shoot('helicopter_hover_strip', camera('cam_hover', wpt((8.2, 5.6, 0.1)), wpt((-0.9, 0.1, 1.55)), 32))
        PR['clear_scene']()
    air = [s for s in SHOTS if s in ('coast', 'eye')]
    if air:
        PR['coast_scene']()
        H = (-40, 300, 150)
        rig(FLIGHT); spin(True)
        pose(H, heading=math.radians(12), bank=math.radians(6), pitch=math.radians(-3))
        if 'coast' in air:
            shoot('helicopter_coast_flight', camera('cam_coast', wpt(COAST_CAM), wpt((-0.8, 0.0, 1.7)), 30))
        if 'eye' in air:
            shoot('helicopter_pilot_eye', camera('cam_eye', wpt(eye), wpt((eye[0] + 2.0, eye[1] - 0.45, eye[2] - 0.62)), 14))


main()
