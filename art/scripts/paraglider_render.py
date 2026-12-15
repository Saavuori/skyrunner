# Sky Runner paraglider trike: the Cycles review renders (1920x1080) of LOD0 with its exported materials.
#   blender -b art/blender/paraglider.blend --python art/scripts/paraglider_render.py -- [shot ...] [--samples N] [--res P]
# shots: strip (three-quarter front on a grass strip, golden hour), coast (flying over the coast and hills),
#        eye (the pilot's view from the eye point), rear (the motor and cage), top (from above)
# The scenes are built here and not saved: paraglider.blend keeps only the aircraft. The pilot figure and the scenery
# are for the renders only. Trees, shrubs, the windsock and the strip cones come from art/blender/environment.blend.
import bpy, sys, os, math
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import paraglider_common as C
import paraglider_chassis as CH
import paraglider_wing as W
from mathutils import Vector, Matrix, Euler

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
SAMPLES = int(argv[argv.index('--samples') + 1]) if '--samples' in argv else 384
RESP = int(argv[argv.index('--res') + 1]) if '--res' in argv else 100
SHOTS = [a for a in argv if not a.startswith('--') and not a.isdigit()] or ['strip', 'rear', 'coast', 'eye', 'eyeup', 'top']
RDIR = os.path.join(C.OUT, 'renders')
ENV = os.path.join(C.ROOT, 'art', 'blender', 'environment.blend')
sc = bpy.context.scene
EXPOSURE = float(argv[argv.index('--exp') + 1]) if '--exp' in argv else -0.4


# ---------------------------------------------------------------- render settings
def setup_render():
    sc.render.engine = 'CYCLES'
    sc.cycles.device = 'GPU'
    prefs = bpy.context.preferences.addons['cycles'].preferences
    for t in ('OPTIX', 'CUDA'):
        try:
            prefs.compute_device_type = t; prefs.get_devices()
            for d in prefs.devices:
                d.use = True
            break
        except Exception:
            pass
    sc.cycles.samples = SAMPLES
    sc.cycles.use_denoising = True
    try:
        sc.cycles.denoiser = 'OPTIX'
    except Exception:
        pass
    sc.cycles.max_bounces = 10; sc.cycles.transparent_max_bounces = 24
    sc.cycles.caustics_reflective = False; sc.cycles.caustics_refractive = False
    sc.render.resolution_x, sc.render.resolution_y = 1920, 1080
    sc.render.resolution_percentage = RESP
    try:
        sc.view_settings.view_transform = 'Khronos PBR Neutral'
    except Exception:
        sc.view_settings.view_transform = 'AgX'
    sc.view_settings.look = 'None'
    sc.view_settings.exposure = EXPOSURE
    sc.render.image_settings.file_format = 'JPEG'
    sc.render.image_settings.quality = 92
    sc.render.fps = 24
    for c in bpy.data.collections:
        if c.name.startswith('Paraglider_LOD'):
            lc = bpy.context.view_layer.layer_collection.children.get(c.name)
            if lc:
                lc.exclude = c.name != 'Paraglider_LOD0'


def mat(name, col, rough=0.5, metal=0.0, sheen=0.0, coat=0.0, alpha=1.0):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = C.lin(col) + (1,)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    b.inputs['Sheen Weight'].default_value = sheen
    b.inputs['Coat Weight'].default_value = coat
    b.inputs['Alpha'].default_value = alpha
    return m


def rcoll(name):
    c = bpy.data.collections.get(name)
    if c is None:
        c = bpy.data.collections.new(name); sc.collection.children.link(c)
    return c


# ---------------------------------------------------------------- the pilot (renders only)
def pilot(hide_head=False):
    c = rcoll('_pilot')
    for o in list(c.objects):
        bpy.data.objects.remove(o, do_unlink=True)
    bpy.data.objects['Paraglider'].matrix_world = Matrix.Identity(4)
    V = C.V
    hands = {s: W.pulley(sg) - Vector((0, 0, W.TOGGLE_REST + 0.12)) for s, sg in (('L', -1), ('R', 1))}
    # the skeleton: (point, skin radius x, y)
    J = {
        'pelvis': (V(0.04, 0, 0.62), 0.15, 0.12), 'belly': (V(-0.06, 0, 0.82), 0.15, 0.11), 'chest': (V(-0.14, 0, 1.02), 0.17, 0.12),
        'neck': (V(-0.17, 0, 1.20), 0.055, 0.055),
    }
    edges = [('pelvis', 'belly'), ('belly', 'chest'), ('chest', 'neck')]
    for s, sg in (('L', -1), ('R', 1)):
        h = hands[s]
        sh = V(-0.19, 0.18 * sg, 1.13)
        el = sh + (h - sh) * 0.5 + V(0.02, 0.13 * sg, -0.06) - V(0, 0, 0)
        J['sh' + s] = (sh, 0.065, 0.065)
        J['el' + s] = (el, 0.05, 0.05)
        J['wr' + s] = (h + Vector((0, 0, -0.06)) + (V(0, -0.02 * sg, 0) - V(0, 0, 0)), 0.038, 0.034)
        J['hip' + s] = (V(0.05, 0.10 * sg, 0.62), 0.09, 0.09)
        J['kn' + s] = (V(0.50, 0.14 * sg, 0.70), 0.065, 0.065)
        J['an' + s] = (V(0.93, 0.20 * sg, 0.56), 0.045, 0.045)
        edges += [('chest', 'sh' + s), ('sh' + s, 'el' + s), ('el' + s, 'wr' + s), ('pelvis', 'hip' + s), ('hip' + s, 'kn' + s), ('kn' + s, 'an' + s)]
    names = list(J)
    me = bpy.data.meshes.new('pilot_body')
    me.from_pydata([J[n][0] for n in names], [(names.index(a), names.index(b)) for a, b in edges], [])
    body = bpy.data.objects.new('pilot_body', me); c.objects.link(body)
    sk = body.modifiers.new('skin', 'SKIN')
    for i, n in enumerate(names):
        body.data.skin_vertices[0].data[i].radius = (J[n][1], J[n][2])
    body.data.skin_vertices[0].data[0].use_root = True
    sub = body.modifiers.new('sub', 'SUBSURF'); sub.levels = sub.render_levels = 2
    body.data.materials.append(mat('suit', '#2c323b', 0.8, sheen=0.5))
    for p in body.data.polygons:
        p.use_smooth = True
    # gloves on the toggles, boots on the foot bar, a helmet
    for s, sg in (('L', -1), ('R', 1)):
        bpy.ops.mesh.primitive_uv_sphere_add(radius=0.045, location=hands[s] + Vector((0, 0, -0.01)), segments=16, ring_count=10)
        g = bpy.context.object; g.scale = (1.0, 1.25, 1.5); g.name = 'glove' + s
        g.data.materials.append(mat('glove', '#151515', 0.6)); c.objects.link(g); bpy.context.scene.collection.objects.unlink(g)
        bpy.ops.mesh.primitive_cube_add(size=1, location=V(1.00, 0.22 * sg, 0.57))
        b = bpy.context.object; b.scale = (0.10, 0.27, 0.12); b.name = 'boot' + s
        b.rotation_euler = (math.radians(30), 0, 0)
        bv = b.modifiers.new('bev', 'BEVEL'); bv.width = 0.03; bv.segments = 3
        b.data.materials.append(mat('boot', '#3a2a1d', 0.7)); c.objects.link(b); bpy.context.scene.collection.objects.unlink(b)
    if not hide_head:
        bpy.ops.mesh.primitive_uv_sphere_add(radius=0.14, location=V(-0.15, 0, 1.36), segments=32, ring_count=16)
        hm = bpy.context.object; hm.scale = (0.92, 1.0, 1.0); hm.name = 'helmet'
        hm.data.materials.append(mat('helmet', '#30343a', 0.35, coat=1.0)); c.objects.link(hm); bpy.context.scene.collection.objects.unlink(hm)
        for p in hm.data.polygons:
            p.use_smooth = True
        bpy.ops.mesh.primitive_uv_sphere_add(radius=0.145, location=V(-0.13, 0, 1.33), segments=32, ring_count=16)
        vz = bpy.context.object; vz.scale = (0.85, 0.75, 0.55); vz.name = 'visor'
        vz.data.materials.append(mat('visor', '#1a1c20', 0.05, coat=1.0)); c.objects.link(vz); bpy.context.scene.collection.objects.unlink(vz)
        for p in vz.data.polygons:
            p.use_smooth = True
    return c


# ---------------------------------------------------------------- the aircraft's pose and its propeller
def pose(loc=(0, 0, 0), heading=0.0, bank=0.0, pitch=0.0, spin=True):
    root = bpy.data.objects['Paraglider']
    pc = bpy.data.collections.get('_pilot')
    pil = list(pc.objects) if pc else []
    for o in pil:
        if o.parent is None:
            o.parent = root
    root.rotation_mode = 'XYZ'
    # heading about Z, then pitch about X (the lateral axis), then bank about -Y (the forward axis)
    R = Matrix.Rotation(heading, 4, 'Z') @ Matrix.Rotation(-pitch, 4, 'X') @ Matrix.Rotation(-bank, 4, 'Y')
    root.matrix_world = Matrix.Translation(Vector(loc)) @ R
    prop = bpy.data.objects['Prop']; disc = bpy.data.objects['PropDisc']
    disc.hide_render = True
    prop.animation_data_clear()
    prop.rotation_euler = (0, 0, 0)
    if spin:
        # 2400 rpm: 40 turns a second; the motion blur draws the disc. Spins about the forward axis (Blender -Y).
        prop.rotation_euler = (0, 0, 0); prop.keyframe_insert('rotation_euler', index=1, frame=1)
        prop.rotation_euler = (0, -2 * math.pi * 40 / 24, 0); prop.keyframe_insert('rotation_euler', index=1, frame=2)
        for fc in prop.animation_data.action.fcurves if hasattr(prop.animation_data.action, 'fcurves') else []:
            for k in fc.keyframe_points:
                k.interpolation = 'LINEAR'
        try:
            for layer in prop.animation_data.action.layers:
                for strip in layer.strips:
                    for cb in strip.channelbags:
                        for fc in cb.fcurves:
                            for k in fc.keyframe_points:
                                k.interpolation = 'LINEAR'
        except Exception:
            pass
        sc.render.use_motion_blur = True
        sc.render.motion_blur_shutter = 0.35
    else:
        sc.render.use_motion_blur = False
    sc.frame_set(1)


# ---------------------------------------------------------------- scenery helpers
def world_sky(elev, rot, strength=1.0, haze=0.0, sun=None, aerosol=1.6):
    w = bpy.data.worlds.get('review') or bpy.data.worlds.new('review')
    sc.world = w; w.use_nodes = True
    nt = w.node_tree; nt.nodes.clear()
    sky = nt.nodes.new('ShaderNodeTexSky'); sky.sky_type = 'MULTIPLE_SCATTERING'
    sky.sun_elevation = math.radians(elev); sky.sun_rotation = math.radians(rot)
    sky.sun_disc = False
    try:
        sky.air_density = 1.0; sky.aerosol_density = aerosol; sky.ozone_density = 1.0
    except Exception:
        pass
    bg = nt.nodes.new('ShaderNodeBackground'); bg.inputs['Strength'].default_value = strength
    out = nt.nodes.new('ShaderNodeOutputWorld')
    nt.links.new(sky.outputs[0], bg.inputs[0]); nt.links.new(bg.outputs[0], out.inputs['Surface'])
    if sun is not None:
        # sun = (towards-the-sun vector, strength, sRGB colour)
        ld = bpy.data.lights.new('sun', 'SUN'); ld.energy = sun[1]; ld.color = C.lin(sun[2]); ld.angle = math.radians(0.6)
        lo = bpy.data.objects.new('sun', ld); rcoll('_scene').objects.link(lo)
        lo.rotation_euler = (-Vector(sun[0])).to_track_quat('-Z', 'Y').to_euler()
    if haze > 0:
        # a bounded box of thin haze (a world volume would swallow the sky)
        bpy.ops.mesh.primitive_cube_add(size=1, location=(0, -200, 300))
        hb = bpy.context.object; hb.name = 'haze'; hb.scale = (1600, 1600, 600)
        hm = bpy.data.materials.new('haze'); hm.use_nodes = True
        hn = hm.node_tree.nodes; hn.remove(hn['Principled BSDF'])
        vs = hn.new('ShaderNodeVolumePrincipled')
        vs.inputs['Density'].default_value = haze
        vs.inputs['Color'].default_value = (0.8, 0.85, 0.95, 1)
        vs.inputs['Anisotropy'].default_value = 0.6
        hm.node_tree.links.new(vs.outputs[0], hn['Material Output'].inputs['Volume'])
        hb.data.materials.append(hm)
        rcoll('_scene').objects.link(hb); sc.collection.objects.unlink(hb)
    return sky


def sun_dir(elev, rot):
    """the direction towards the sun for the sky texture's angles"""
    e = math.radians(elev); r = math.radians(rot)
    return Vector((math.sin(r) * math.cos(e), -math.cos(r) * math.cos(e) * -1, math.sin(e)))


def append_assets(names):
    have = [n for n in names if bpy.data.collections.get(n)]
    need = [n for n in names if n not in have]
    if need:
        with bpy.data.libraries.load(ENV, link=False) as (src, dst):
            dst.collections = need
    out = {}
    for n in names:
        c = bpy.data.collections[n]
        meshes = [o for o in c.all_objects if o.type == 'MESH' and not o.hide_render]
        out[n] = meshes
    return out


def instancer_coll(name, objs):
    """a collection holding copies of the asset's render meshes, each with its origin at the asset's base"""
    c = bpy.data.collections.get(name)
    if c:
        return c
    c = bpy.data.collections.new(name)
    for o in objs:
        cp = o.copy(); cp.parent = None
        cp.matrix_world = o.matrix_world.copy()
        c.objects.link(cp)
    return c


def place(coll, loc, rot=0.0, scale=1.0, name='inst'):
    e = bpy.data.objects.new(name, None)
    e.instance_type = 'COLLECTION'; e.instance_collection = coll
    e.location = loc; e.rotation_euler = (0, 0, rot); e.scale = (scale,) * 3
    rcoll('_scene').objects.link(e)
    return e


def hide_asset_sources():
    for c in bpy.data.collections:
        if c.name.startswith('A_') or c.name.startswith('_inst_'):
            lc = bpy.context.view_layer.layer_collection.children.get(c.name)
            if lc:
                lc.exclude = True


# ---------------------------------------------------------------- deterministic noise (numpy)
def vnoise(x, y, seed, octaves=5):
    tot = np.zeros_like(x); amp = 1.0; norm = 0.0
    for o in range(octaves):
        rng = np.random.default_rng(seed + o * 101)
        G = rng.random((257, 257))
        xi = np.floor(x).astype(np.int64); yi = np.floor(y).astype(np.int64)
        fx = x - xi; fy = y - yi
        fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy)
        a = G[xi % 256, yi % 256]; b = G[(xi + 1) % 256, yi % 256]; c = G[xi % 256, (yi + 1) % 256]; d = G[(xi + 1) % 256, (yi + 1) % 256]
        tot += amp * (a * (1 - fx) * (1 - fy) + b * fx * (1 - fy) + c * (1 - fx) * fy + d * fx * fy)
        norm += amp; amp *= 0.5; x = x * 2.03 + 17.3; y = y * 2.03 + 5.1
    return tot / norm


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


# ---------------------------------------------------------------- the grass strip at golden hour
GRASS = None


def grass_material(name, base, tip, dry):
    m = bpy.data.materials.get(name)
    if m:
        return m
    m = bpy.data.materials.new(name); m.use_nodes = True
    nt = m.node_tree; N = nt.nodes; L = nt.links
    b = N['Principled BSDF']
    hi = N.new('ShaderNodeHairInfo')
    ramp = N.new('ShaderNodeValToRGB')
    ramp.color_ramp.elements[0].color = C.lin(base) + (1,)
    ramp.color_ramp.elements[1].color = C.lin(tip) + (1,)
    L.new(hi.outputs['Intercept'], ramp.inputs['Fac'])
    mix = N.new('ShaderNodeMix'); mix.data_type = 'RGBA'
    mix.inputs['B'].default_value = C.lin(dry) + (1,)
    rnd = N.new('ShaderNodeMath'); rnd.operation = 'POWER'; rnd.inputs[1].default_value = 3.0
    L.new(hi.outputs['Random'], rnd.inputs[0])
    L.new(rnd.outputs[0], mix.inputs['Factor']); L.new(ramp.outputs['Color'], mix.inputs['A'])
    L.new(mix.outputs['Result'], b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = 0.55
    b.inputs['Subsurface Weight'].default_value = 0.0
    b.inputs['Transmission Weight'].default_value = 0.15
    return m


def ground_material():
    m = bpy.data.materials.get('field')
    if m:
        return m
    m = bpy.data.materials.new('field'); m.use_nodes = True
    nt = m.node_tree; N = nt.nodes; L = nt.links
    b = N['Principled BSDF']
    tc = N.new('ShaderNodeTexCoord')
    n1 = N.new('ShaderNodeTexNoise'); n1.inputs['Scale'].default_value = 0.05; n1.inputs['Detail'].default_value = 8
    L.new(tc.outputs['Object'], n1.inputs['Vector'])
    ramp = N.new('ShaderNodeValToRGB')
    ramp.color_ramp.elements[0].color = C.lin('#4c5a24') + (1,)
    ramp.color_ramp.elements[1].color = C.lin('#8f8a45') + (1,)
    L.new(n1.outputs['Fac'], ramp.inputs['Fac'])
    n2 = N.new('ShaderNodeTexNoise'); n2.inputs['Scale'].default_value = 3.0; n2.inputs['Detail'].default_value = 6
    L.new(tc.outputs['Object'], n2.inputs['Vector'])
    mx = N.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'OVERLAY'; mx.inputs['Factor'].default_value = 0.35
    L.new(ramp.outputs['Color'], mx.inputs['A']); L.new(n2.outputs['Color'], mx.inputs['B'])
    L.new(mx.outputs['Result'], b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = 0.9
    bp = N.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = 0.4
    L.new(n2.outputs['Fac'], bp.inputs['Height']); L.new(bp.outputs['Normal'], b.inputs['Normal'])
    return m


def soil_material():
    return mat('soil', '#6b5638', 0.95)


def sa(obj, **kw):
    for k, v in kw.items():
        try:
            setattr(obj, k, v)
        except Exception as e:
            print('skip', k, e)


def hair_patch(name, verts2d, length, density, mat_, clump=0.0, children=0, rough=0.0, z=0.0, seed=1):
    """a flat emitter polygon (in the ground plane) growing grass"""
    me = bpy.data.meshes.new(name)
    me.from_pydata([Vector((x, y, z)) for (x, y) in verts2d], [], [list(range(len(verts2d)))])
    o = bpy.data.objects.new(name, me); rcoll('_scene').objects.link(o)
    me.materials.append(mat_)
    o.modifiers.new('hair', 'PARTICLE_SYSTEM')
    ps = o.particle_systems[0]; st = ps.settings
    st.type = 'HAIR'
    area = me.polygons[0].area
    st.count = int(area * density); st.hair_length = length
    sa(st, render_type='PATH', display_step=3, render_step=4, child_type='INTERPOLATED' if children else 'NONE',
       rendered_child_count=children, child_percent=1, clump_factor=clump, roughness_2=rough, roughness_endpoint=0.25 * length, roughness_end_shape=0.6,
       roughness_1=0.01, child_length=1.0, child_length_threshold=0.3, use_close_tip=True, root_radius=1.0, tip_radius=0.1,
       radius_scale=0.0035, length_random=0.5)
    st.hair_length = length
    st.material_slot = mat_.name
    ps.seed = seed
    st.use_hair_bspline = True
    return o


def strip_scene():
    global GRASS
    world_sky(4.5, 302, strength=0.5, haze=0.00035, sun=(sun_dir(4.5, 302), 4.0, '#ffad6b'))
    g = rcoll('_scene')
    bpy.ops.mesh.primitive_plane_add(size=4000, location=(0, 0, 0))
    gr = bpy.context.object; gr.name = 'field'; gr.data.materials.append(ground_material())
    g.objects.link(gr); sc.collection.objects.unlink(gr)
    # the strip runs along Y (the trike faces -Y): mown grass, two wheel ruts, long grass beside it
    mown = grass_material('g_mown', '#3d4a1c', '#8e9a4a', '#b19a55')
    longg = grass_material('g_long', '#3a4518', '#a6a058', '#c9ae6a')
    L0, L1 = -38, 26        # along the strip (Blender Y): ahead of the trike is -Y
    # ruts: bare soil lines under the main wheels' and the nose wheel's tracks
    for x, w in ((-0.80, 0.22), (0.80, 0.22), (0.0, 0.16)):
        bpy.ops.mesh.primitive_plane_add(size=1, location=(x, (L0 + L1) / 2, 0.003))
        r = bpy.context.object; r.scale = (w, L1 - L0, 1); r.data.materials.append(soil_material())
        g.objects.link(r); sc.collection.objects.unlink(r)
    bands = [(-7.5, -0.91), (-0.69, -0.08), (0.08, 0.69), (0.91, 7.5)]
    for i, (a, b) in enumerate(bands):
        hair_patch(f'mown{i}', [(a, L0), (b, L0), (b, L1), (a, L1)], 0.07, 900, mown, clump=0.1, rough=0.03, seed=i + 1)
    # thin grass in the ruts
    for i, x in enumerate((-0.80, 0.80, 0.0)):
        hair_patch(f'rut{i}', [(x - 0.11, L0), (x + 0.11, L0), (x + 0.11, L1), (x - 0.11, L1)], 0.04, 120, mown, seed=20 + i)
    for i, (a, b) in enumerate(((-30, -7.5), (7.5, 30))):
        hair_patch(f'long{i}', [(a, L0 - 20), (b, L0 - 20), (b, L1), (a, L1)], 0.38, 260, longg, clump=0.4, children=3, rough=0.08, seed=40 + i)
    # trees and shrubs along the field's edges, the windsock and cones by the strip
    A = append_assets(['A_tree_oak', 'A_tree_broadleaf', 'A_tree_birch', 'A_shrub_round', 'A_shrub_dry', 'A_windsock', 'A_strip_marker_cone'])
    inst = {n: instancer_coll('_inst_' + n, objs) for n, objs in A.items()}
    hide_asset_sources()
    rng = np.random.default_rng(5)
    kinds = ['A_tree_oak', 'A_tree_broadleaf', 'A_tree_birch', 'A_tree_broadleaf']
    for side in (-1, 1):
        y = -260.0
        while y < 120:
            x = side * (95 + rng.random() * 60)
            place(inst[kinds[rng.integers(0, 4)]], (x, y, 0), rng.random() * 6.28, 0.7 + rng.random() * 0.5)
            if rng.random() < 0.6:
                place(inst['A_shrub_round' if rng.random() < 0.5 else 'A_shrub_dry'], (x - side * (8 + rng.random() * 10), y + rng.random() * 8, 0), rng.random() * 6.28, 0.6 + rng.random() * 0.6)
            y += 9 + rng.random() * 12
    # the far end of the field: a belt of trees
    for i in range(70):
        place(inst[kinds[rng.integers(0, 4)]], (-260 + i * 7.5 + rng.random() * 4, -420 - rng.random() * 80, 0), rng.random() * 6.28, 0.8 + rng.random() * 0.5)
    place(inst['A_windsock'], (-9.5, -22, 0), math.radians(200), 1.0)
    for y in range(-36, 26, 12):
        for x in (-7.8, 7.8):
            place(inst['A_strip_marker_cone'], (x, y, 0), 0, 1.0)


# ---------------------------------------------------------------- the coast: terrain, sea, forest
def coast_scene(sun_elev=34, sun_rot=150):
    world_sky(sun_elev, sun_rot, strength=0.6, haze=0.0, aerosol=1.0, sun=(Vector((-0.55, -0.60, 0.58)), 4.5, '#fff1de'))
    g = rcoll('_scene')
    n = 720
    u = np.linspace(-1, 1, n)
    gx = np.sign(u) * np.abs(u) ** 1.9
    X = -150 + gx * 14000; Y = 1500 + gx * 16000
    XX, YY = np.meshgrid(X, Y, indexing='xy')
    coast = 260 * np.sin(YY / 900.0) + 180 * (vnoise(XX / 700 + 50, YY / 700 + 50, 3) - 0.5) * 2
    d = coast - XX                  # + inland (the land is to the west)
    hills = 340 * vnoise(XX / 1600 + 10, YY / 1600 + 10, 11) ** 1.6 * smooth(120, 1500, d)
    hills += 40 * vnoise(XX / 260, YY / 260, 21) * smooth(40, 400, d)
    shore = 2.5 * smooth(-30, 60, d) + 6 * smooth(20, 160, d)
    sea_floor = -3 - 30 * smooth(0, 900, -d)
    Z = np.where(d > -30, shore + hills, sea_floor) + np.where(d > -30, 0, 0) - 3 * smooth(30, -30, d) * (d < 30)
    Z = np.where((d < 0) & (d > -30), -3 * smooth(0, -30, d), Z)
    verts = np.stack([XX, YY, Z], axis=-1).reshape(-1, 3)
    faces = []
    idx = np.arange(n * n).reshape(n, n)
    q = np.stack([idx[:-1, :-1], idx[:-1, 1:], idx[1:, 1:], idx[1:, :-1]], axis=-1).reshape(-1, 4)
    me = bpy.data.meshes.new('terrain')
    me.vertices.add(len(verts)); me.vertices.foreach_set('co', verts.astype(np.float32).ravel())
    me.loops.add(len(q) * 4); me.loops.foreach_set('vertex_index', q.astype(np.int32).ravel())
    me.polygons.add(len(q)); me.polygons.foreach_set('loop_start', (np.arange(len(q)) * 4).astype(np.int32))
    me.update(); me.validate()
    me.polygons.foreach_set('use_smooth', np.ones(len(q), bool))
    # the forest's mask, for the trees and the texture
    forest = (vnoise(XX / 420 + 3, YY / 420 + 3, 31) > 0.46) & (d > 130) & (Z > 10)
    t = bpy.data.objects.new('terrain', me); g.objects.link(t)
    vg = t.vertex_groups.new(name='forest')
    fi = np.nonzero(forest.ravel())[0]
    vg.add(fi.tolist(), 1.0, 'REPLACE')
    attr = me.attributes.new('forest', 'FLOAT', 'POINT'); attr.data.foreach_set('value', forest.ravel().astype(np.float32))
    t.data.materials.append(terrain_material())
    # the sea
    bpy.ops.mesh.primitive_plane_add(size=80000, location=(0, 0, 0))
    s = bpy.context.object; s.name = 'sea'; s.data.materials.append(sea_material())
    g.objects.link(s); sc.collection.objects.unlink(s)
    # trees: instanced on a nearer part of the terrain where the forest mask is set
    A = append_assets(['A_tree_broadleaf', 'A_tree_pine', 'A_tree_oak', 'A_shrub_round'])
    inst = {n_: instancer_coll('_inst_' + n_, objs) for n_, objs in A.items()}
    hide_asset_sources()
    tc = bpy.data.collections.get('_trees_set') or bpy.data.collections.new('_trees_set')
    for k in ('A_tree_broadleaf', 'A_tree_pine', 'A_tree_oak', 'A_shrub_round'):
        for o in inst[k].objects:
            if o.name not in tc.objects:
                tc.objects.link(o)
    # a local emitter: the terrain within 4.5 km of the flight, so the trees are dense where the camera looks
    sel = (np.abs(XX - (-40)) < 4500) & (np.abs(YY - 300) < 4500)
    keep = sel[:-1, :-1] & sel[1:, 1:]
    qk = q[keep.ravel()]
    used = np.unique(qk); remap = -np.ones(n * n, np.int64); remap[used] = np.arange(len(used))
    em = bpy.data.meshes.new('tree_emitter')
    vv = verts[used]
    em.vertices.add(len(vv)); em.vertices.foreach_set('co', vv.astype(np.float32).ravel())
    qq = remap[qk]
    em.loops.add(len(qq) * 4); em.loops.foreach_set('vertex_index', qq.astype(np.int32).ravel())
    em.polygons.add(len(qq)); em.polygons.foreach_set('loop_start', (np.arange(len(qq)) * 4).astype(np.int32))
    em.update(); em.validate()
    eo = bpy.data.objects.new('tree_emitter', em); g.objects.link(eo)
    evg = eo.vertex_groups.new(name='forest')
    fsel = forest.ravel()[used]
    evg.add(np.nonzero(fsel)[0].tolist(), 1.0, 'REPLACE')
    eo.modifiers.new('trees', 'PARTICLE_SYSTEM')
    ps = eo.particle_systems[0]; st = ps.settings
    st.type = 'HAIR'; st.count = 1100000; st.hair_length = 1.0
    st.render_type = 'COLLECTION'; st.instance_collection = tc; st.use_collection_pick_random = True
    st.particle_size = 0.6; st.size_random = 0.45
    st.use_rotations = True; st.rotation_mode = 'GLOB_Z'; st.phase_factor_random = 2.0
    st.distribution = 'RAND'; st.use_even_distribution = True
    ps.vertex_group_density = 'forest'
    ps.seed = 7
    eo.show_instancer_for_render = False
    return t


def terrain_material():
    m = bpy.data.materials.get('terrain')
    if m:
        return m
    m = bpy.data.materials.new('terrain'); m.use_nodes = True
    nt = m.node_tree; N = nt.nodes; L = nt.links
    b = N['Principled BSDF']
    geo = N.new('ShaderNodeNewGeometry')
    sep = N.new('ShaderNodeSeparateXYZ'); L.new(geo.outputs['Position'], sep.inputs[0])
    nsep = N.new('ShaderNodeSeparateXYZ'); L.new(geo.outputs['Normal'], nsep.inputs[0])
    tc = N.new('ShaderNodeTexCoord')
    nz = N.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 0.004; nz.inputs['Detail'].default_value = 10
    L.new(tc.outputs['Object'], nz.inputs['Vector'])
    fine = N.new('ShaderNodeTexNoise'); fine.inputs['Scale'].default_value = 0.08; fine.inputs['Detail'].default_value = 8
    L.new(tc.outputs['Object'], fine.inputs['Vector'])

    def col(h):
        r = N.new('ShaderNodeRGB'); r.outputs[0].default_value = C.lin(h) + (1,); return r.outputs[0]

    def mix(a, b_, f):
        m_ = N.new('ShaderNodeMix'); m_.data_type = 'RGBA'
        L.new(f, m_.inputs['Factor'])
        if isinstance(a, tuple):
            m_.inputs['A'].default_value = a
        else:
            L.new(a, m_.inputs['A'])
        L.new(b_, m_.inputs['B'])
        return m_.outputs['Result']

    def mrange(src, a, b_, lo=0.0, hi=1.0):
        r = N.new('ShaderNodeMapRange'); r.inputs['From Min'].default_value = a; r.inputs['From Max'].default_value = b_
        r.inputs['To Min'].default_value = lo; r.inputs['To Max'].default_value = hi
        L.new(src, r.inputs['Value']); return r.outputs[0]
    # meadow and scrub, with patches; forest from the attribute; sand by the sea; rock on the steep; the sea floor
    mead = mix(col('#33451a'), col('#556028'), nz.outputs['Fac'])
    mead = mix(mead, col('#243312'), mrange(fine.outputs['Fac'], 0.45, 0.7))
    fa = N.new('ShaderNodeAttribute'); fa.attribute_name = 'forest'
    fmix = mrange(fa.outputs['Fac'], 0.3, 0.9)
    # the forest floor under the trees: dark, in large varied masses (conifer-dark, broadleaf-olive)
    fz = N.new('ShaderNodeTexNoise'); fz.inputs['Scale'].default_value = 0.0015; fz.inputs['Detail'].default_value = 6
    L.new(tc.outputs['Object'], fz.inputs['Vector'])
    fcol = mix(col('#131c0b'), col('#26331a'), mrange(fz.outputs['Fac'], 0.35, 0.65))
    fcol = mix(fcol, col('#0d140a'), mrange(fine.outputs['Fac'], 0.55, 0.75))
    land = mix(mead, fcol, fmix)
    land = mix(land, col('#7d776a'), mrange(nsep.outputs['Z'], 0.82, 0.7))
    sand = mix(col('#d6c49a'), col('#c2ad80'), fine.outputs['Fac'])
    # dry sand only on the beach itself; the dark wet band at the waterline
    land = mix(land, sand, mrange(sep.outputs['Z'], 2.25, 1.7))
    wet = mix(sand, col('#6a5c44'), mrange(sep.outputs['Z'], 1.15, 0.45))
    under = mix(wet, col('#3d6f6a'), mrange(sep.outputs['Z'], -1.0, -8.0))
    under = mix(under, col('#16343e'), mrange(sep.outputs['Z'], -8.0, -25.0))
    final = mix(land, wet, mrange(sep.outputs['Z'], 1.15, 0.45))
    final = mix(final, under, mrange(sep.outputs['Z'], 0.3, -0.2))
    # aerial perspective: towards the sky's blue with distance
    cd = N.new('ShaderNodeCameraData')
    # strong aerial perspective with distance, none in the foreground
    haze = mrange(cd.outputs['View Distance'], 400, 9000, 0, 0.78)
    final = mix(final, col('#a7b9cc'), haze)
    L.new(final, b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = 0.92
    bp = N.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = 0.6; bp.inputs['Distance'].default_value = 2.0
    L.new(fine.outputs['Fac'], bp.inputs['Height']); L.new(bp.outputs['Normal'], b.inputs['Normal'])
    return m


def sea_material():
    m = bpy.data.materials.get('sea')
    if m:
        return m
    m = bpy.data.materials.new('sea'); m.use_nodes = True
    nt = m.node_tree; N = nt.nodes; L = nt.links
    b = N['Principled BSDF']
    b.inputs['Base Color'].default_value = C.lin('#0e3a4a') + (1,)
    b.inputs['Roughness'].default_value = 0.035
    b.inputs['IOR'].default_value = 1.333
    b.inputs['Transmission Weight'].default_value = 1.0
    tc = N.new('ShaderNodeTexCoord')
    w = N.new('ShaderNodeTexNoise'); w.inputs['Scale'].default_value = 0.06; w.inputs['Detail'].default_value = 8
    w.noise_dimensions = '3D'
    L.new(tc.outputs['Object'], w.inputs['Vector'])
    w2 = N.new('ShaderNodeTexWave'); w2.inputs['Scale'].default_value = 0.02; w2.inputs['Distortion'].default_value = 6
    L.new(tc.outputs['Object'], w2.inputs['Vector'])
    ad = N.new('ShaderNodeMath'); ad.operation = 'ADD'; L.new(w.outputs['Fac'], ad.inputs[0]); L.new(w2.outputs['Fac'], ad.inputs[1])
    bp = N.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = 0.25; bp.inputs['Distance'].default_value = 0.6
    L.new(ad.outputs[0], bp.inputs['Height']); L.new(bp.outputs['Normal'], b.inputs['Normal'])
    # a volume absorbs light under the surface: the deep water darkens, the shallows show the sand
    vol = N.new('ShaderNodeVolumeAbsorption'); vol.inputs['Color'].default_value = (0.35, 0.75, 0.72, 1); vol.inputs['Density'].default_value = 0.08
    L.new(vol.outputs[0], N['Material Output'].inputs['Volume'])
    return m


# ---------------------------------------------------------------- cameras
def camera(name, loc, tgt, lens=35, ortho=None, fisheye=None, up=Vector((0, 0, 1)), dof=None):
    cd = bpy.data.cameras.new(name)
    cd.lens = lens; cd.clip_start = 0.03; cd.clip_end = 60000; cd.sensor_width = 36
    cd.sensor_fit = 'HORIZONTAL'; cd.sensor_height = 36 * sc.render.resolution_y / sc.render.resolution_x
    if ortho:
        cd.type = 'ORTHO'; cd.ortho_scale = ortho
    if fisheye:
        # a bounded equirectangular view: 210 degrees across, from 50 below to 68 above the horizon
        cd.type = 'PANO'
        cd.panorama_type = 'EQUIRECTANGULAR'
        cd.longitude_min = math.radians(-105); cd.longitude_max = math.radians(105)
        cd.latitude_min = math.radians(-50); cd.latitude_max = math.radians(68)
    if dof:
        cd.dof.use_dof = True; cd.dof.focus_distance = dof[0]; cd.dof.aperture_fstop = dof[1]
    o = bpy.data.objects.new(name, cd); rcoll('_scene').objects.link(o)
    o.location = loc
    o.rotation_euler = (Vector(tgt) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    return o


def wpt(local):
    """a point given in the aircraft's design frame, in the world (after pose)"""
    return bpy.data.objects['Paraglider'].matrix_world @ C.V(*local)


def shoot(name, cam):
    sc.camera = cam
    os.makedirs(RDIR, exist_ok=True)
    sc.render.filepath = os.path.join(RDIR, name + '.jpg')
    bpy.ops.render.render(write_still=True)
    print('RENDERED', sc.render.filepath)


def clear_scene():
    c = bpy.data.collections.get('_scene')
    if c:
        for o in list(c.objects):
            bpy.data.objects.remove(o, do_unlink=True)


def main():
    setup_render()
    if 'LinesAlpha' in bpy.data.objects:
        bpy.data.objects['LinesAlpha'].hide_render = True     # the headset alternative to Lines: one of the two
    ground = [s for s in SHOTS if s in ('strip', 'rear')]
    air = [s for s in SHOTS if s in ('coast', 'eye', 'eyeup', 'top')]
    if ground:
        pilot()
        strip_scene()
        if 'strip' in ground:
            pose((0, 0, 0), spin=True)
            shoot('paraglider_strip_golden_hour', camera('cam_strip', wpt((8.6, 4.6, 0.8)), wpt((0.0, 0.3, 4.3)), 16))
        if 'rear' in ground:
            # parked: the pilot out, the wing packed away
            for o in bpy.data.collections['_pilot'].objects:
                o.hide_render = True
            bpy.data.objects['Wing'].hide_render = True
            for o in bpy.data.objects['Wing'].children_recursive:
                o.hide_render = True
            pose((0, 0, 0), spin=False)
            shoot('paraglider_rear_motor_cage', camera('cam_rear', wpt((-2.75, 1.25, 1.35)), wpt((-0.80, 0.0, 0.92)), 40, dof=(2.3, 4.0)))
            # bring the wing back for the shots that follow (LinesAlpha stays hidden: Lines stands for it)
            for o in [bpy.data.objects['Wing']] + list(bpy.data.objects['Wing'].children_recursive):
                o.hide_render = o.name == 'LinesAlpha'
        clear_scene()
    if air:
        coast_scene()
        H = (-40, 300, 150)     # just inland of the beach, flying south (-Y) along the coast, the sea on the left
        if 'coast' in air:
            pilot()
            pose(H, heading=math.radians(12), bank=math.radians(8), pitch=math.radians(1), spin=True)
            shoot('paraglider_coast_flight', camera('cam_coast', wpt((-19.0, -9.0, 11.0)), wpt((1.0, 0.5, 4.2)), 22))
        if 'eye' in air or 'eyeup' in air:
            # as in the headset: the pilot's body is not drawn (the player sees their own hands)
            c_ = bpy.data.collections.get('_pilot')
            if c_:
                for o in list(c_.objects):
                    bpy.data.objects.remove(o, do_unlink=True)
            bpy.data.objects['Paraglider'].matrix_world = Matrix.Identity(4)
            pose(H, heading=math.radians(12), bank=math.radians(4), pitch=math.radians(1), spin=True)
            e = wpt(CH.EYE)
            if 'eye' in air:
                shoot('paraglider_pilot_view', camera('cam_eye', e, wpt((CH.EYE[0] + 2.0, 0.0, CH.EYE[2])), fisheye=True))
            if 'eyeup' in air:
                # the signature view: straight up the lines into the canopy
                shoot('paraglider_pilot_view_up', camera('cam_eyeup', e, wpt((CH.EYE[0] + 1.2, 0.0, CH.EYE[2] + 7.5)), 10))
        if 'top' in air:
            pilot()
            pose(H, heading=math.radians(0), bank=0, spin=True)
            hp = wpt(CH.HANG)
            cam = camera('cam_top', hp + Vector((0, 0, 60)), hp, ortho=14.5)
            cam.rotation_euler = (0, 0, math.pi)
            shoot('paraglider_top', cam)


main()
