# Sky Runner environment: measuring a plant's LODs. Renders the alpha silhouette of <name>_LOD0 and <name>_LOD1
# (orthographic, the same framing for both) from the side, from above and from oblique angles, and returns the cover
# (opaque pixels) of each and LOD1's share of LOD0's, plus both bounding boxes. Used to check rebuilt LOD1s:
#   blender -b art/blender/environment.blend --python-expr "import sys; sys.path.insert(0, 'art/scripts'); import env_cover as K; print(K.compare(['palm_a']))"
import bpy, math, os
import numpy as np
from mathutils import Vector
import env_common as C
import env_render as R

VIEWS = [('side0', 0, 0), ('side90', 90, 0), ('obl30', 45, 30), ('obl30b', 200, 30), ('obl60', 120, 60), ('top', 0, 90)]


def gpu():
    try:
        p = bpy.context.preferences.addons['cycles'].preferences
        for t in ('OPTIX', 'CUDA'):
            try:
                p.compute_device_type = t; p.get_devices()
                if any(d.type == t for d in p.devices):
                    for d in p.devices:
                        d.use = d.type == t
                    return t
            except Exception:
                pass
    except Exception:
        pass
    return None


def lod_objs(name):
    return {l: bpy.data.objects[f'{name}.{name}_LOD{l}'] for l in (0, 1) if f'{name}.{name}_LOD{l}' in bpy.data.objects}


def bbox(o):
    P = np.array([o.matrix_world @ v.co for v in o.data.vertices])
    return P.min(0), P.max(0)


def _silhouettes(name, res=200, samples=2):
    sc = bpy.context.scene
    keep = (sc.world, sc.view_settings.view_transform, sc.cycles.use_denoising)
    w = bpy.data.worlds.get('_white') or bpy.data.worlds.new('_white')
    sc.world = w
    R.clear()
    hidden = [(o, o.hide_render) for o in bpy.data.collections[R.SC].objects]
    for o, _ in hidden:
        o.hide_render = True
    R.show_assets(False)
    L = lod_objs(name)
    st = {l: o.hide_render for l, o in L.items()}
    lo0, hi0 = bbox(L[0])
    ctr = Vector(((lo0 + hi0) / 2).tolist())
    rad = float(np.linalg.norm(hi0 - lo0)) / 2 * 1.25
    cam = bpy.data.objects.get('_cov_cam') or bpy.data.objects.new('_cov_cam', bpy.data.cameras.new('_cov_cam'))
    if cam.name not in C.coll(R.SC).objects:
        C.coll(R.SC).objects.link(cam)
    cam.hide_render = False
    cam.data.type = 'ORTHO'; cam.data.ortho_scale = 2 * rad; cam.data.clip_start = 0.1; cam.data.clip_end = 1000
    sc.camera = cam
    sc.cycles.use_denoising = False
    out = {}
    tmp = os.path.join(C.SCRATCH, '_cov.png')
    try:
        for l in L:
            for k, o in L.items():
                o.hide_render = (k != l)
            inst = R.put(name, (0, 0, 0), name='_cov_inst')
            for vn, az, el in VIEWS:
                a, e = math.radians(az), math.radians(el)
                d = Vector((math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e)))
                cam.location = ctr + d * 200
                cam.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler()
                R.render(tmp, res=(res, res), samples=samples, transparent=True)
                im = bpy.data.images.load(tmp, check_existing=False)
                a_ = np.array(im.pixels[:]).reshape(res, res, 4)[..., 3]
                bpy.data.images.remove(im)
                out[(l, vn)] = float((a_ > 0.5).mean())
            bpy.data.objects.remove(inst)
    finally:
        for l, o in L.items():
            o.hide_render = st[l]
        for o, h in hidden:
            o.hide_render = h
        cam.hide_render = True
        sc.world, sc.view_settings.view_transform, sc.cycles.use_denoising = keep
    return out, L


def compare(names, res=200):
    gpu()
    rep = {}
    for nm in names:
        cov, L = _silhouettes(nm, res)
        b0 = bbox(L[0]); b1 = bbox(L[1])
        rep[nm] = dict(tris=[C.tris(L[0]), C.tris(L[1])],
                       ratio={vn: round(cov[(1, vn)] / max(cov[(0, vn)], 1e-6), 2) for vn, _, _ in VIEWS},
                       size0=[round(float(x), 2) for x in (b0[1] - b0[0])], size1=[round(float(x), 2) for x in (b1[1] - b1[0])],
                       top=[round(float(b0[1][2]), 2), round(float(b1[1][2]), 2)])
    return rep
