# Sky Runner VR cockpits: Cycles review renders (the pilot's eye, a panel close-up, the right seat) and a contact
# sheet. The cockpit is posed through its own sidecar channels (pose()), so the shots also check the pivots and
# the angle mappings. The exterior (ext_<ac>, from aircraft.blend) and a ground plane give the view out.
import bpy, math, os, json
import numpy as np
from mathutils import Vector, Matrix
import cockpit_common as C
import cockpit_spec as S

SC = '_review'

# a parked, engine-idling pose: values per sidecar input
POSE = dict(airspeed_kt=0, bank_deg=0, pitch_deg=2.0, altitude_ft=350, turn_rate_dps=0, lateral_g=0, heading_deg=75,
            vertical_speed_fpm=0, rpm=1000, oil_temp_c=72, oil_press_psi=62, cht_c=118, fuel_fraction=0.78, amps=6,
            flap_deg=0, trim=0.0, clock_hours=10 + 9 / 60, clock_minutes=9.5, pitch=0.0, roll=0.0, rudder=0.0, brake_left=0,
            brake_right=0, throttle=0.12, prop=1.0, mixture=1.0, flap_select=0, ignition=3, fuel_selector=1,
            fuel_selector_l=0, fuel_selector_r=0)
POSE_AC = {'bush': dict(heading_deg=212, altitude_ft=1180, fuel_fraction=0.55, cht_c=126, flap_deg=10, flap_select=1),
           'twin': dict(heading_deg=322, altitude_ft=40, rpm=1100, fuel_fraction=0.9)}

G2B = np.array([[1, 0, 0], [0, 0, -1], [0, 1, 0]], float)     # glTF local axis -> Blender local axis


def rest(o):
    if 'rest' not in o:
        o['rest'] = [v for row in o.matrix_basis for v in row]
    return Matrix([o['rest'][i * 4:(i + 1) * 4] for i in range(4)])


def channel_value(ch, x):
    if x is None:
        return 0.0
    if ch.get('min') is not None:
        x = max(ch['min'], x)
    if ch.get('max') is not None:
        x = min(ch['max'], x)
    if 'table' in ch:
        t = ch['table']
        xs = [p[0] for p in t]; ys = [p[1] for p in t]
        return float(np.interp(x, xs, ys))
    if ch['kind'] == 'rotate':
        return ch['rest_deg'] + ch['deg_per_unit'] * x
    return ch['rest_m'] + ch['m_per_unit'] * x


def pose(ac, values=None):
    vals = dict(POSE)
    vals.update(POSE_AC.get(ac, {}))
    if values:
        vals.update(values)
    c = bpy.data.collections.get(f'cockpit_{ac}')
    n = 0
    for o in c.all_objects:
        if 'drive' not in o:
            continue
        M0 = rest(o)
        Mx = Matrix.Identity(4)
        for ch in json.loads(o['drive']):
            inp = ch['input']
            if inp == 'fuel_selector' and o.name.endswith('_L'):
                inp = 'fuel_selector_l'
            if inp == 'fuel_selector' and o.name.endswith('_R'):
                inp = 'fuel_selector_r'
            v = channel_value(ch, vals.get(inp, 0.0))
            ax = Vector((G2B @ np.array(ch['axis'], float)).tolist())
            if ch['kind'] == 'rotate':
                Mx = Mx @ Matrix.Rotation(math.radians(v), 4, ax)
            else:
                Mx = Mx @ Matrix.Translation(ax * v)
        o.matrix_basis = M0 @ Mx
        n += 1
    return n


def world(sun_elev=34, sun_rot=200, strength=0.9, sun_energy=4.0):
    sc = bpy.context.scene
    w = sc.world or bpy.data.worlds.new('World')
    sc.world = w
    w.use_nodes = True
    nt = w.node_tree
    nt.nodes.clear()
    sky = nt.nodes.new('ShaderNodeTexSky')
    for t in ('NISHITA', 'MULTIPLE_SCATTERING', 'SINGLE_SCATTERING'):
        try:
            sky.sky_type = t
            break
        except Exception:
            pass
    sky.sun_elevation = math.radians(sun_elev)
    sky.sun_rotation = math.radians(sun_rot)
    try:
        sky.altitude = 300; sky.air_density = 1.0; sky.dust_density = 1.0; sky.sun_disc = True
        sky.sun_size = math.radians(0.6); sky.sun_intensity = 0.6
    except Exception:
        pass
    bg = nt.nodes.new('ShaderNodeBackground'); bg.inputs['Strength'].default_value = strength
    out = nt.nodes.new('ShaderNodeOutputWorld')
    nt.links.new(sky.outputs[0], bg.inputs[0]); nt.links.new(bg.outputs[0], out.inputs[0])
    c = C.coll(SC)
    sun = bpy.data.objects.get('_sun')
    if sun is None:
        sun = bpy.data.objects.new('_sun', bpy.data.lights.new('_sun', 'SUN'))
        c.objects.link(sun)
    sun.data.energy = sun_energy
    sun.data.angle = math.radians(0.6)
    sun.data.color = (1.0, 0.96, 0.9)
    el, az = math.radians(sun_elev), math.radians(sun_rot)
    d = Vector((math.sin(az) * math.cos(el), math.cos(az) * math.cos(el), math.sin(el)))
    sun.rotation_euler = d.to_track_quat('Z', 'Y').to_euler()
    sc.view_settings.view_transform = 'AgX'
    try:
        sc.view_settings.look = 'AgX - Medium High Contrast'
    except Exception:
        pass
    sc.view_settings.exposure = -0.3
    return sun


def ground():
    o = bpy.data.objects.get('_ground')
    if o is not None:
        return o
    me = bpy.data.meshes.new('_ground')
    s = 3000
    me.from_pydata([(-s, -s, 0), (s, -s, 0), (s, s, 0), (-s, s, 0)], [], [(0, 1, 2, 3)])
    o = bpy.data.objects.new('_ground', me)
    C.coll(SC).objects.link(o)
    o.location = (0, 0, -1.55)
    m = bpy.data.materials.get('_grass') or bpy.data.materials.new('_grass')
    m.use_nodes = True
    nt = m.node_tree; nt.nodes.clear()
    N = nt.nodes.new; L = nt.links.new
    out = N('ShaderNodeOutputMaterial'); b = N('ShaderNodeBsdfPrincipled'); L(b.outputs[0], out.inputs['Surface'])
    tc = N('ShaderNodeTexCoord')
    n1 = N('ShaderNodeTexNoise'); n1.inputs['Scale'].default_value = 0.08; n1.inputs['Detail'].default_value = 8
    L(tc.outputs['Object'], n1.inputs['Vector'])
    n2 = N('ShaderNodeTexNoise'); n2.inputs['Scale'].default_value = 3.0; n2.inputs['Detail'].default_value = 6
    L(tc.outputs['Object'], n2.inputs['Vector'])
    cr = N('ShaderNodeValToRGB')
    cr.color_ramp.elements[0].color = (0.045, 0.075, 0.025, 1); cr.color_ramp.elements[1].color = (0.16, 0.17, 0.07, 1)
    mx = N('ShaderNodeMath'); mx.operation = 'MULTIPLY_ADD'; mx.inputs[1].default_value = 0.5
    L(n1.outputs['Fac'], mx.inputs[0]); L(n2.outputs['Fac'], mx.inputs[2])
    mx2 = N('ShaderNodeMath'); mx2.operation = 'MULTIPLY'; mx2.inputs[1].default_value = 0.75
    L(mx.outputs[0], mx2.inputs[0])
    L(mx2.outputs[0], cr.inputs['Fac']); L(cr.outputs['Color'], b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = 0.95
    me.materials.append(m)
    return o


def camera(name, loc, target, lens=18.0, roll=0.0):
    cam = bpy.data.objects.get(name)
    if cam is None:
        cam = bpy.data.objects.new(name, bpy.data.cameras.new(name))
        C.coll(SC).objects.link(cam)
    cam.location = loc
    d = Vector(target) - Vector(loc)
    q = d.to_track_quat('-Z', 'Y')
    cam.rotation_euler = q.to_euler()
    if roll:
        cam.rotation_euler.rotate_axis('Z', math.radians(roll))
    cam.data.lens = lens
    cam.data.sensor_width = 36
    cam.data.clip_start = 0.01
    cam.data.clip_end = 5000
    return cam


def only(ac):
    """show this aircraft's cockpit and exterior, hide the others"""
    vl = bpy.context.view_layer
    for lc in vl.layer_collection.children:
        n = lc.collection.name
        lc.exclude = not (n in (f'cockpit_{ac}', f'ext_{ac}', SC))


SHOTS = {
    'eye': dict(loc=S.EYE['pilot'], target=(-0.13, 2.4, 0.27), lens=17),
    'panel': dict(loc=(-0.17, 1.42, 0.42), target=(-0.16, 1.93, 0.18), lens=30),
    'right': dict(loc=S.EYE['copilot'], target=(-0.22, 2.05, 0.12), lens=17),
    'low': dict(loc=(0.05, 1.30, 0.30), target=(-0.08, 1.85, -0.28), lens=18),
    'cabin': dict(loc=(0.12, 1.62, 0.52), target=(-0.05, 0.3, -0.05), lens=16),
}


def render(path, res=(1920, 1080), samples=160, denoise=True):
    sc = bpy.context.scene
    C.gpu()
    sc.cycles.samples = samples
    sc.cycles.use_denoising = denoise
    try:
        sc.cycles.denoiser = 'OPTIX'
    except Exception:
        pass
    sc.cycles.max_bounces = 10
    sc.cycles.transmission_bounces = 8
    sc.cycles.glossy_bounces = 6
    sc.cycles.diffuse_bounces = 5
    sc.cycles.caustics_reflective = False
    sc.cycles.caustics_refractive = False
    sc.cycles.blur_glossy = 0.5
    sc.render.resolution_x, sc.render.resolution_y = res
    sc.render.resolution_percentage = 100
    sc.render.film_transparent = False
    sc.render.use_compositing = False
    sc.render.use_sequencer = False
    sc.render.image_settings.file_format = 'PNG'
    sc.render.filepath = path
    os.makedirs(os.path.dirname(path), exist_ok=True)
    bpy.ops.render.render(write_still=True)
    return path


def park_prop(ac, deg=58.0):
    """turn the stopped propeller off the vertical, so it does not stand in the middle of the view"""
    p = bpy.data.objects.get(f'{ac}.Prop')
    if p is None:
        return
    if 'rest' not in p:
        p['rest'] = [v for row in p.matrix_basis for v in row]
    M0 = Matrix([p['rest'][i * 4:(i + 1) * 4] for i in range(4)])
    p.matrix_basis = M0 @ Matrix.Rotation(math.radians(deg), 4, 'Y')


def review(ac, shots=('eye', 'panel', 'right', 'cabin'), res=(1920, 1080), samples=160, out=None, tag=''):
    only(ac)
    park_prop(ac)
    world()
    ground()
    pose(ac)
    out = out or os.path.join(C.DOCS, ac)
    paths = []
    for s in shots:
        d = SHOTS[s]
        cam = camera(f'_cam_{s}', d['loc'], d['target'], d['lens'])
        bpy.context.scene.camera = cam
        paths.append(render(os.path.join(out, f'{ac}_{s}{tag}.png'), res, samples))
    return paths
