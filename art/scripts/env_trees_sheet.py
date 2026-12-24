# Sky Runner environment: the trees side by side at one scale, with a person of 1.8 m.
#   blender -b --python art/scripts/env_trees_run.py -- sheet <folder> [name ...]     a front and a top picture of each (PX pixels a metre)
#   python art/scripts/env_trees_sheet.py <folder> <out.jpg>                          joins them: lit, and as silhouettes
import os, sys, json, math
PX = 20
TODAY = ['tree_rainforest', 'tree_broadleaf', 'tree_flowering', 'palm_a', 'palm_b', 'palm_c', 'palm_d', 'tree_oak', 'tree_spruce', 'tree_pine', 'tree_birch', 'tree_acacia']
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))


def lit(me, sun=(-0.45, -0.55, 0.70), sky=0.50, light=0.75):
    """the mesh as the game lights it: each corner's own normal (not turned for a leaf's back), its tint, no cast shadows"""
    import bpy
    import numpy as np
    n = np.zeros(len(me.loops) * 3, np.float32); me.corner_normals.foreach_get('vector', n); n = n.reshape(-1, 3); vi = np.zeros(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', vi)
    t = np.ones(len(me.vertices) * 4, np.float32)
    if 'tint' in me.color_attributes and me.color_attributes['tint'].domain == 'POINT': me.color_attributes['tint'].data.foreach_get('color', t)
    s = np.array(sun) / np.linalg.norm(sun); k = sky * (0.75 + 0.25 * n[:, 2]) + light * np.clip(n @ s, 0, 1); c = np.ones((len(vi), 4), np.float32); c[:, :3] = t.reshape(-1, 4)[vi, :3] * k[:, None]
    me.color_attributes.new('lit', 'FLOAT_COLOR', 'CORNER').data.foreach_set('color', c.ravel())
    for i, m in enumerate(list(me.materials)):
        q = bpy.data.materials.new('_lit'); q.use_nodes = True; nt = q.node_tree; nt.nodes.clear(); N = nt.nodes.new; L = nt.links.new; out = N('ShaderNodeOutputMaterial'); em = N('ShaderNodeEmission'); vc = N('ShaderNodeVertexColor'); vc.layer_name = 'lit'
        tex = next((x.image for x in m.node_tree.nodes if x.type == 'TEX_IMAGE' and x.image and '_color' in x.image.filepath), None); leaf = any(x.type == 'BSDF_PRINCIPLED' and x.inputs['Alpha'].links for x in m.node_tree.nodes)
        if tex is None: L(vc.outputs[0], em.inputs[0]); em.inputs[1].default_value = 0.12; L(em.outputs[0], out.inputs[0]); me.materials[i] = q; continue
        im = N('ShaderNodeTexImage'); im.image = tex; mx = N('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs['Factor'].default_value = 1; L(im.outputs[0], mx.inputs['A']); L(vc.outputs[0], mx.inputs['B']); L(mx.outputs['Result'], em.inputs[0]); sh = em.outputs[0]
        if leaf: tr = N('ShaderNodeBsdfTransparent'); ms = N('ShaderNodeMixShader'); rd = N('ShaderNodeMath'); rd.operation = 'GREATER_THAN'; rd.inputs[1].default_value = 0.45; L(im.outputs[1], rd.inputs[0]); L(rd.outputs[0], ms.inputs[0]); L(tr.outputs[0], ms.inputs[1]); L(sh, ms.inputs[2]); sh = ms.outputs[0]
        L(sh, out.inputs[0]); me.materials[i] = q


def render(out, names=None):
    import bpy
    import numpy as np
    from mathutils import Vector
    import env_common as C, env_render as R, env_trees as T
    os.makedirs(out, exist_ok=True); names = names or TODAY + list(T.BUILD)
    old = [n for n in names if n not in T.BUILD]
    if old:      # today's, out of environment.blend (only read)
        with bpy.data.libraries.load(os.path.join(C.ROOT, 'art', 'blender', 'environment.blend'), link=False) as (src, dst): dst.objects = [f'{n}.{n}_LOD0' for n in old]
    R.world(50, 215, 0.42, 1.5); R.show_assets(False); sc = bpy.context.scene; col = C.coll(R.SC)
    sc.render.engine = 'CYCLES'; sc.cycles.device = 'GPU'; sc.view_settings.view_transform = 'Standard'; sc.cycles.transparent_max_bounces = 64; sc.cycles.samples = 24; sc.cycles.use_denoising = False; sc.render.film_transparent = True; sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'
    try:
        p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'OPTIX'; p.get_devices()
        for d in p.devices: d.use = True
    except Exception as e: print('no GPU:', e)
    cam = bpy.data.objects.new('_cam', bpy.data.cameras.new('_cam')); col.objects.link(cam); cam.data.type = 'ORTHO'; cam.data.clip_end = 500; sc.camera = cam; mp = os.path.join(out, 'meta.json'); meta = json.load(open(mp)) if os.path.exists(mp) else {}
    for im in bpy.data.images:      # (the pictures in environment.blend are named by other checkouts' folders)
        q = os.path.join(C.TEX, os.path.basename(im.filepath.replace('\\', '/')))
        if im.filepath and os.path.exists(q): im.filepath = q; im.reload()
    for n in names:
        src = bpy.data.objects[f'{n}.{n}_LOD0']; o = bpy.data.objects.new('_t', src.data.copy()); col.objects.link(o); lit(o.data)
        P = np.array([v.co for v in src.data.vertices]); lo, hi = P.min(0), P.max(0); w = math.ceil(hi[0] - lo[0]) + 1; h = math.ceil(hi[2]) + 1; d = math.ceil(hi[1] - lo[1]) + 1; cx = (lo[0] + hi[0]) / 2; cy = (lo[1] + hi[1]) / 2
        for view, a, b in (('front', w, h), ('top', w, d)):
            sc.render.resolution_x, sc.render.resolution_y = a * PX, b * PX; sc.render.resolution_percentage = 100; cam.data.ortho_scale = max(a, b)
            if view == 'front': cam.location = (cx, lo[1] - 60, h / 2); cam.rotation_euler = (math.pi / 2, 0, 0)
            else: cam.location = (cx, cy, 150); cam.rotation_euler = (0, 0, 0)
            sc.render.filepath = os.path.join(out, f'{n}_{view}.png'); bpy.ops.render.render(write_still=True)
        bpy.data.objects.remove(o); meta[n] = dict(tris=C.tris(src), height=round(float(hi[2]), 1), width=round(float(hi[0] - lo[0]), 1), x0=float((0 - cx + w / 2)))
    json.dump(meta, open(mp, 'w'), indent=1)


def person(d, x, y, px, fill):
    """1.8 m, its feet at (x, y)"""
    q = lambda a, b, c, e: d.ellipse([x + a * px, y - e * px, x + c * px, y - b * px], fill=fill); q(-0.12, 1.55, 0.12, 1.8)
    d.rounded_rectangle([x - 0.22 * px, y - 1.55 * px, x + 0.22 * px, y - 0.8 * px], 0.1 * px, fill=fill); d.rectangle([x - 0.17 * px, y - 0.85 * px, x - 0.03 * px, y], fill=fill); d.rectangle([x + 0.03 * px, y - 0.85 * px, x + 0.17 * px, y], fill=fill)


def join(src, out, rows, title):
    from PIL import Image, ImageDraw, ImageFont
    meta = json.load(open(os.path.join(src, 'meta.json'))); f = ImageFont.truetype('arial.ttf', 26); g = ImageFont.truetype('arialbd.ttf', 34); gap = 2.4 * PX; wide = 0; strips = []
    for label, names, view in rows:
        ims = [Image.open(os.path.join(src, f'{n}_{"top" if view == "top" else "front"}.png')) for n in names]; ws = [max(i.width, 250) for i in ims]; W = int(sum(ws) + gap * (len(ims) + 1)); H = max(i.height for i in ims); top = 60; lab = 74
        s = Image.new('RGB', (W, H + top + lab), (226, 232, 238) if view == 'lit' else (250, 250, 250) if view == 'black' else (92, 104, 78)); d = ImageDraw.Draw(s); base = top + H; x = gap; ink = (20, 24, 28) if view != 'top' else (240, 240, 240)
        if view != 'top':
            for m in range(10, 60, 10):
                if m * PX < H: d.line([(0, base - m * PX), (W, base - m * PX)], fill=(196, 204, 212)); d.text((6, base - m * PX - 28), f'{m} m', fill=(130, 140, 150), font=f)
            d.line([(0, base), (W, base)], fill=(110, 110, 100), width=2)
        for n, i, w in zip(names, ims, ws):
            m = meta[n]; X = int(x + (w - i.width) / 2); Y = base - i.height
            if view == 'black': i = Image.merge('RGBA', [i.split()[3].point(lambda v: 0)] * 3 + [i.split()[3].point(lambda v: 255 if v > 110 else 0)])
            s.paste(i, (X, Y), i)
            if view != 'top': person(d, x + w + gap * 0.35, base, PX, (200, 60, 30) if view == 'lit' else (0, 0, 0))
            d.text((x, base + 6), n.replace('tree_', ''), fill=ink, font=f); d.text((x, base + 36), f'{m["height"]:.0f} m, {m["tris"]}', fill=ink, font=f); x += w + gap
        d.text((10, 8), label, fill=ink, font=g); strips.append(s); wide = max(wide, W)
    sheet = Image.new('RGB', (wide, sum(s.height for s in strips) + 60), (255, 255, 255)); ImageDraw.Draw(sheet).text((10, 10), title, fill=(0, 0, 0), font=g); y = 60
    for s in strips: sheet.paste(s, (0, y)); y += s.height
    k = min(1, 4000 / sheet.width); sheet = sheet.resize((int(sheet.width * k), int(sheet.height * k)), Image.LANCZOS) if k < 1 else sheet; sheet.save(out, quality=88); return sheet.size


if __name__ == '__main__' and 'bpy' not in sys.modules:
    meta = json.load(open(os.path.join(sys.argv[1], 'meta.json'))); new = [n for n in meta if n not in TODAY]; i = new.index('tree_oak_old'); T1, T2 = new[:i], new[i:]; stem = os.path.splitext(sys.argv[2])[0]
    R = lambda v: [("Today's trees", TODAY, v), ('New, tropical', T1, v), ('New: oak, spruce, pine, birch, acacia', T2, v)]
    print(join(sys.argv[1], stem + '-lit.jpg', R('lit'), 'All at one scale; the person is 1.8 m. Under each: height, triangles of the full model'), join(sys.argv[1], stem + '-black.jpg', R('black'), 'The same as silhouettes'), join(sys.argv[1], stem + '-top.jpg', R('top'), 'From straight above'))
