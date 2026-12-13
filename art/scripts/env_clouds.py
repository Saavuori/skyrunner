# Sky Runner environment: a cumulus sprite sheet, 8 variants in a 4 x 2 grid (each cell 512 px), rendered in Cycles
# from volumetric clouds (a cluster of noise-eroded spheres in a Principled Volume) against a transparent film, lit by
# a high sun from the upper left. Premultiplied-free RGBA WebP: colour is the lit cloud, alpha its opacity.
# Run in a scratch scene (it does not touch the asset collections):  blender -b --python <job calling render_sheet()>
import math, os
import numpy as np
try:
    import bpy
except ImportError:    # plain Python (compose only)
    bpy = None
try:
    import env_common as C
except Exception:      # plain Python (compose only)
    C = None

CELL = 512


def _cloud_material():
    m = bpy.data.materials.get('_cloud') or bpy.data.materials.new('_cloud')
    m.use_nodes = True
    nt = m.node_tree; nt.nodes.clear()
    N = nt.nodes.new; L = nt.links.new
    out = N('ShaderNodeOutputMaterial')
    vol = N('ShaderNodeVolumePrincipled')
    vol.inputs['Color'].default_value = (1, 1, 1, 1)
    vol.inputs['Anisotropy'].default_value = 0.35
    tc = N('ShaderNodeTexCoord')
    # density: distance falloff inside each blob (object-space), eroded by billowy noise
    nz = N('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 2.6; nz.inputs['Detail'].default_value = 10; nz.inputs['Roughness'].default_value = 0.62
    L(tc.outputs['Object'], nz.inputs['Vector'])
    ln = N('ShaderNodeVectorMath'); ln.operation = 'LENGTH'; L(tc.outputs['Object'], ln.inputs[0])
    edge = N('ShaderNodeMapRange'); edge.inputs['From Min'].default_value = 1.0; edge.inputs['From Max'].default_value = 0.55
    L(ln.outputs['Value'], edge.inputs['Value'])
    sub = N('ShaderNodeMath'); sub.operation = 'SUBTRACT'
    L(edge.outputs['Result'], sub.inputs[0])
    sc_ = N('ShaderNodeMath'); sc_.operation = 'MULTIPLY'; sc_.inputs[1].default_value = 0.9
    L(nz.outputs['Fac'], sc_.inputs[0])
    off = N('ShaderNodeMath'); off.operation = 'SUBTRACT'; off.inputs[1].default_value = 0.3
    L(sc_.outputs[0], off.inputs[0]); L(off.outputs[0], sub.inputs[1])
    # flat-ish base: fade out below the blob's lower third
    geo = N('ShaderNodeNewGeometry')
    sep = N('ShaderNodeSeparateXYZ'); L(geo.outputs['Position'], sep.inputs[0])
    base = N('ShaderNodeMapRange'); base.inputs['From Min'].default_value = -0.05; base.inputs['From Max'].default_value = 0.35
    L(sep.outputs['Z'], base.inputs['Value'])
    mul = N('ShaderNodeMath'); mul.operation = 'MULTIPLY'; L(sub.outputs[0], mul.inputs[0]); L(base.outputs['Result'], mul.inputs[1])
    dens = N('ShaderNodeMath'); dens.operation = 'MULTIPLY'; dens.inputs[1].default_value = 30.0; dens.use_clamp = False
    cl = N('ShaderNodeMath'); cl.operation = 'MAXIMUM'; cl.inputs[1].default_value = 0.0
    L(mul.outputs[0], cl.inputs[0]); L(cl.outputs[0], dens.inputs[0])
    L(dens.outputs[0], vol.inputs['Density'])
    L(vol.outputs[0], out.inputs['Volume'])
    return m


def _cloud(seed, coll, mat):
    """a cumulus: billows packed in a dome over a flat base"""
    rng = np.random.default_rng(seed)
    objs = []
    W = rng.uniform(1.8, 2.5)
    H = rng.uniform(1.6, 2.6)
    n = int(rng.integers(26, 36))
    me = bpy.data.meshes.get('_cloud_ico')
    if me is None:
        import bmesh
        bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=3, radius=1.0)
        me = bpy.data.meshes.new('_cloud_ico'); bm.to_mesh(me); bm.free()
        me.materials.append(mat)
    for k in range(n):
        u = rng.uniform(-0.85, 0.85)
        x = u * W
        top = H * (1 - u * u) ** 0.8 + 0.4
        z = rng.uniform(0.3, 0.95) * top
        r = rng.uniform(0.6, 1.0) * (0.7 + 0.5 * (1 - abs(u)))
        o = bpy.data.objects.new(f'_cl{seed}_{k}', me)
        o.location = (x, rng.uniform(-0.5, 0.5), max(z, r * 0.55))
        o.scale = (r * rng.uniform(1.0, 1.25), r, r * rng.uniform(0.85, 1.0))
        o.rotation_euler = tuple(rng.uniform(0, 6.3, 3))
        coll.objects.link(o)
        objs.append(o)
    return objs


def render_cells():
    sc = bpy.context.scene
    coll = C.coll('_clouds')
    for o in list(coll.objects):
        bpy.data.objects.remove(o)
    for lc in bpy.context.view_layer.layer_collection.children:
        lc.exclude = lc.collection.name != '_clouds'
    mat = _cloud_material()
    w = sc.world or bpy.data.worlds.new('W'); sc.world = w
    w.use_nodes = True
    bg = w.node_tree.nodes.get('Background') or w.node_tree.nodes.new('ShaderNodeBackground')
    for n in list(w.node_tree.nodes):
        if n.type not in ('BACKGROUND', 'OUTPUT_WORLD'):
            w.node_tree.nodes.remove(n)
    bg.inputs['Color'].default_value = (0.35, 0.5, 0.8, 1); bg.inputs['Strength'].default_value = 0.9
    ow = next(n for n in w.node_tree.nodes if n.type == 'OUTPUT_WORLD')
    w.node_tree.links.new(bg.outputs[0], ow.inputs[0])
    sun = bpy.data.objects.new('_cl_sun', bpy.data.lights.new('_cl_sun', 'SUN'))
    sun.data.energy = 7.0; sun.data.color = (1.0, 0.97, 0.92)
    sun.rotation_euler = (math.radians(40), math.radians(-35), 0)
    coll.objects.link(sun)
    cam = bpy.data.objects.new('_cl_cam', bpy.data.cameras.new('_cl_cam'))
    cam.data.type = 'ORTHO'; cam.data.ortho_scale = 7.0
    cam.location = (0, -30, 1.9); cam.rotation_euler = (math.radians(90), 0, 0)
    coll.objects.link(cam); sc.camera = cam
    sc.render.engine = 'CYCLES'; sc.cycles.device = 'GPU'; sc.cycles.samples = 256
    sc.cycles.use_denoising = True
    sc.cycles.volume_bounces = 4; sc.cycles.max_bounces = 8
    sc.cycles.volume_step_rate = 1.0
    sc.render.film_transparent = True
    sc.render.resolution_x = sc.render.resolution_y = CELL
    sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'
    sc.view_settings.view_transform = 'Khronos PBR Neutral'; sc.view_settings.exposure = 0.0
    tmp = os.path.join(C.SCRATCH, 'clouds'); os.makedirs(tmp, exist_ok=True)
    out = []
    for i in range(8):
        objs = _cloud(100 + i, coll, mat)
        p = os.path.join(tmp, f'cloud_{i}.png')
        sc.render.filepath = p
        bpy.ops.render.render(write_still=True)
        for o in objs:
            bpy.data.objects.remove(o)
        out.append(p)
    return out


def compose(cells, out_webp, out_png=None):
    """plain Python: un-premultiply the cells and pack them 4 x 2"""
    from PIL import Image
    sheet = Image.new('RGBA', (CELL * 4, CELL * 2))
    for i, p in enumerate(cells):
        a = np.asarray(Image.open(p).convert('RGBA')).astype(np.float32) / 255
        al = a[..., 3:4]
        rgb = np.clip(np.where(al > 0.04, a[..., :3] / np.maximum(al, 1e-3), 1.0), 0, 1)
        sheet.paste(Image.fromarray((np.concatenate([rgb, al], -1) * 255).astype(np.uint8), 'RGBA'), ((i % 4) * CELL, (i // 4) * CELL))
    os.makedirs(os.path.dirname(out_webp), exist_ok=True)
    sheet.save(out_webp, quality=85, method=6)
    if out_png:
        sheet.save(out_png)
    return out_webp


if __name__ == '__main__':
    import sys, glob
    d = sys.argv[1]
    root = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
    print(compose(sorted(glob.glob(os.path.join(d, 'cloud_*.png'))), os.path.join(root, 'assets', 'env', 'sky', 'cumulus_sheet.webp'),
                  os.path.join(root, 'art', 'textures', 'env', 'cumulus_sheet.png')))
