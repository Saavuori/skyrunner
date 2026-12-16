# Sky Runner environment: preview scenes (Cycles, Nishita sky, Khronos PBR Neutral), composed from collection
# instances of the asset collections, so what renders is exactly what is exported (baked materials, LOD0).
import bpy, math, os
import numpy as np
from mathutils import Vector
import env_common as C

SC = '_scene'


def world(sun_elev=42, sun_rot=135, strength=0.22, sun_energy=2.9):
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
        sky.altitude = 100; sky.air_density = 1.0; sky.dust_density = 1.2; sky.sun_disc = False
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
    sun.data.angle = math.radians(0.8)
    sun.data.color = (1.0, 0.95, 0.88)
    el, az = math.radians(sun_elev), math.radians(sun_rot)
    d = Vector((math.sin(az) * math.cos(el), math.cos(az) * math.cos(el), math.sin(el)))
    sun.rotation_euler = d.to_track_quat('Z', 'Y').to_euler()
    sc.view_settings.view_transform = 'Khronos PBR Neutral'
    sc.view_settings.look = 'None'
    sc.view_settings.exposure = 0.0
    return sun


def clear():
    c = bpy.data.collections.get(SC)
    if c:
        for o in list(c.objects):
            if o.name not in ('_sun',):
                d = o.data
                bpy.data.objects.remove(o)
                if d is not None and getattr(d, 'users', 1) == 0 and isinstance(d, bpy.types.Mesh):
                    bpy.data.meshes.remove(d)


def show_assets(flag):
    """include/exclude the asset category collections in the view layer (instances render either way)"""
    vl = bpy.context.view_layer
    for lc in vl.layer_collection.children:
        if lc.collection.name != SC:
            lc.exclude = not flag


def put(asset, loc=(0, 0, 0), rot=0.0, scale=1.0, name=None):
    col = bpy.data.collections['A_' + asset]
    e = bpy.data.objects.new(name or f'i_{asset}', None)
    e.instance_type = 'COLLECTION'
    e.instance_collection = col
    e.location = loc
    e.rotation_euler = (0, 0, rot)
    e.scale = (scale,) * 3
    C.coll(SC).objects.link(e)
    return e


def ground(mat, size=200, uv_tile=4.0, at=(0, 0, 0), name='_ground', heights=None, res=2):
    """a ground plane (optionally a height function f(x, y) -> z, on a res-metre grid) with UVs at uv_tile metres"""
    n = max(1, int(size / res)) if heights else 1
    xs = np.linspace(-size / 2, size / 2, n + 1)
    V = []
    for y in xs:
        for x in xs:
            V.append((x, y, heights(x + at[0], y + at[1]) if heights else 0.0))
    F = []; UV = []
    for j in range(n):
        for i in range(n):
            a = j * (n + 1) + i
            F.append((a, a + 1, a + n + 2, a + n + 1))
            UV += [(V[k][0] / uv_tile, V[k][1] / uv_tile) for k in (a, a + 1, a + n + 2, a + n + 1)]
    o = C.mesh_obj(name, V, F, C.coll(SC), uv=UV, mats=[mat], smooth=True, at=at)
    return o


def water(size=600, at=(0, 0, 0), depth_col=(0.02, 0.25, 0.28), name='_water'):
    m = bpy.data.materials.get('_water') or bpy.data.materials.new('_water')
    m.use_nodes = True
    nt = m.node_tree; nt.nodes.clear()
    N = nt.nodes.new; L = nt.links.new
    out = N('ShaderNodeOutputMaterial')
    b = N('ShaderNodeBsdfPrincipled')
    b.inputs['Base Color'].default_value = (0.8, 0.95, 1.0, 1)
    b.inputs['Roughness'].default_value = 0.07
    b.inputs['IOR'].default_value = 1.333
    b.inputs['Transmission Weight'].default_value = 1.0
    tc = N('ShaderNodeTexCoord')
    n1 = N('ShaderNodeTexNoise'); n1.inputs['Scale'].default_value = 0.35; n1.inputs['Detail'].default_value = 8
    n1.inputs['Roughness'].default_value = 0.6
    L(tc.outputs['Object'], n1.inputs['Vector'])
    w1 = N('ShaderNodeTexWave'); w1.inputs['Scale'].default_value = 0.08; w1.inputs['Distortion'].default_value = 6
    w1.inputs['Detail'].default_value = 4
    L(tc.outputs['Object'], w1.inputs['Vector'])
    mx = N('ShaderNodeMath'); mx.operation = 'MULTIPLY_ADD'; mx.inputs[1].default_value = 0.2
    L(w1.outputs['Fac'], mx.inputs[0]); L(n1.outputs['Fac'], mx.inputs[2])
    bump = N('ShaderNodeBump'); bump.inputs['Strength'].default_value = 0.3; bump.inputs['Distance'].default_value = 0.4
    L(mx.outputs[0], bump.inputs['Height']); L(bump.outputs['Normal'], b.inputs['Normal'])
    vol = N('ShaderNodeVolumeAbsorption'); vol.inputs['Color'].default_value = depth_col + (1,); vol.inputs['Density'].default_value = 0.35
    sca = N('ShaderNodeVolumeScatter'); sca.inputs['Color'].default_value = (0.3, 0.75, 0.75, 1); sca.inputs['Density'].default_value = 0.04
    av = N('ShaderNodeAddShader'); L(vol.outputs[0], av.inputs[0]); L(sca.outputs[0], av.inputs[1])
    L(b.outputs[0], out.inputs['Surface']); L(av.outputs[0], out.inputs['Volume'])
    # a slab, so the volume has a bottom
    mb = C.MB()
    mb.box((size, size, 20), at=(0, 0, -10))
    o = mb.obj(name, C.coll(SC), [m], at=at, sharp=None)
    return o


def camera(loc, target, lens=35, name='_cam'):
    cam = bpy.data.objects.get(name)
    if cam is None:
        cam = bpy.data.objects.new(name, bpy.data.cameras.new(name))
        C.coll(SC).objects.link(cam)
    cam.data.type = 'PERSP'
    cam.data.lens = lens
    cam.data.sensor_width = 36
    cam.data.clip_start = 0.1; cam.data.clip_end = 5000
    cam.location = loc
    cam.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    bpy.context.scene.camera = cam
    return cam


def render(path, res=(1600, 900), samples=128, transparent=False, denoise=True):
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.device = 'GPU'
    sc.cycles.samples = samples
    sc.cycles.use_denoising = denoise
    try:
        sc.cycles.denoiser = 'OPTIX'
    except Exception:
        pass
    sc.cycles.max_bounces = 8
    sc.cycles.transparent_max_bounces = 96      # dense alpha-cut crowns: fewer turn black
    sc.render.resolution_x, sc.render.resolution_y = res
    sc.render.resolution_percentage = 100
    sc.render.film_transparent = transparent
    sc.render.image_settings.file_format = 'PNG'
    sc.render.image_settings.color_mode = 'RGBA' if transparent else 'RGB'
    sc.render.filepath = path
    bpy.ops.render.render(write_still=True)
    return path


def bbox_of(asset):
    lo = Vector((1e9,) * 3); hi = Vector((-1e9,) * 3)
    for o in bpy.data.collections['A_' + asset].all_objects:
        if o.type != 'MESH' or o.get('default_hidden'):
            continue
        for corner in o.bound_box:
            w = o.matrix_world @ Vector(corner)
            lo = Vector(map(min, lo, w)); hi = Vector(map(max, hi, w))
    return lo, hi


def look(assets, path, az=-35, el=16, k=1.25, lens=40, ground_set='concrete_apron', tile=5.0, res=(960, 540), samples=48,
         sun=(42, 135), spacing=None):
    """render one or several assets side by side, auto-framed"""
    clear(); world(*sun)
    bpy.context.scene.view_settings.exposure = -0.4
    show_assets(False)
    if isinstance(assets, str):
        assets = [assets]
    x = 0.0
    lo_all = Vector((1e9,) * 3); hi_all = Vector((-1e9,) * 3)
    for a in assets:
        lo, hi = bbox_of(a)
        w = hi.x - lo.x
        put(a, (x - lo.x, 0, 0))
        lo_all = Vector(map(min, lo_all, lo + Vector((x - lo.x, 0, 0))))
        hi_all = Vector(map(max, hi_all, hi + Vector((x - lo.x, 0, 0))))
        x += w + (spacing if spacing is not None else max(1.0, 0.25 * w))
    if ground_set:
        ground(C.texset('_m_' + ground_set, ground_set), size=max(200, (hi_all - lo_all).length * 6), uv_tile=tile)
    ctr = (lo_all + hi_all) / 2
    rad = (hi_all - lo_all).length / 2
    d = rad * k / math.tan(math.radians(36 / lens * 57.3 / 2) if False else math.atan(18 / lens))
    a, e = math.radians(az), math.radians(el)
    loc = ctr + Vector((math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e))) * d
    camera(loc, ctr, lens=lens)
    return render(path, res=res, samples=samples)
