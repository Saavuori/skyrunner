# Sky Runner aircraft: glTF export (LOD0 and LOD1) and verification of the written files.
import bpy, json, math, os, struct
import numpy as np
from mathutils import Matrix
import sr_common as C
import sr_tex as T

OUT = os.path.join(C.ROOT, 'assets', 'aircraft')


# ---------------------------------------------------------------- GLB helpers
def read_glb(path):
    with open(path, 'rb') as f:
        data = f.read()
    magic, ver, length = struct.unpack_from('<III', data, 0)
    assert magic == 0x46546C67, 'not a GLB'
    off = 12
    js = None; bin_ = b''
    while off < length:
        clen, ctype = struct.unpack_from('<II', data, off)
        chunk = data[off + 8: off + 8 + clen]
        if ctype == 0x4E4F534A:
            js = json.loads(chunk.decode('utf-8'))
        elif ctype == 0x004E4942:
            bin_ = chunk
        off += 8 + clen
    return js, bin_


def write_glb(path, js, bin_):
    j = json.dumps(js, separators=(',', ':')).encode('utf-8')
    j += b' ' * ((4 - len(j) % 4) % 4)
    b = bin_ + b'\0' * ((4 - len(bin_) % 4) % 4)
    total = 12 + 8 + len(j) + (8 + len(b) if b else 0)
    with open(path, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, total))
        f.write(struct.pack('<II', len(j), 0x4E4F534A)); f.write(j)
        if b:
            f.write(struct.pack('<II', len(b), 0x004E4942)); f.write(b)


def postprocess(path):
    """apply extras.gltf_name (duplicate node names Blender cannot hold, e.g. the twin's two 'Blades')"""
    import re
    js, bin_ = read_glb(path)
    n = 0
    for nd in js.get('nodes', []):
        # the twin's blade sets are BladesL / Blades_3R ... in Blender; in the file both props hold 'Blades', 'Blades_1' ...
        m = re.match(r'^(Blades(?:_\d)?)[LR]$', nd.get('name', ''))
        if m:
            nd['name'] = m.group(1)
            n += 1
        ex = nd.get('extras')
        if ex and 'gltf_name' in ex:
            nd['name'] = ex.pop('gltf_name')
            n += 1
            if not ex:
                nd.pop('extras')
    write_glb(path, js, bin_)
    return n


def _trs(nd):
    if 'matrix' in nd:
        return np.array(nd['matrix'], float).reshape(4, 4).T
    t = nd.get('translation', [0, 0, 0]); r = nd.get('rotation', [0, 0, 0, 1]); s = nd.get('scale', [1, 1, 1])
    x, y, z, w = r
    R = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
                  [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
                  [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])
    M = np.eye(4)
    M[:3, :3] = R * np.array(s)[None, :]
    M[:3, 3] = t
    return M


def verify(path):
    """node tree with world positions, triangle counts (visible / hidden by default), materials and images"""
    js, bin_ = read_glb(path)
    nodes = js['nodes']
    parent = {}
    for i, nd in enumerate(nodes):
        for c in nd.get('children', []):
            parent[c] = i
    acc = js['accessors']

    def world(i):
        M = _trs(nodes[i])
        p = parent.get(i)
        while p is not None:
            M = _trs(nodes[p]) @ M
            p = parent.get(p)
        return M

    def hidden(i):
        while i is not None:
            if (nodes[i].get('extras') or {}).get('default_hidden'):
                return True
            i = parent.get(i)
        return False

    def path_of(i):
        names = []
        while i is not None:
            names.append(nodes[i].get('name', '?'))
            i = parent.get(i)
        return '/'.join(reversed(names))

    info = {}
    vis = hid = 0
    bb_lo = np.full(3, 1e9); bb_hi = np.full(3, -1e9)
    for i, nd in enumerate(nodes):
        M = world(i)
        local = nd.get('translation', [0, 0, 0])
        rot = nd.get('rotation', [0, 0, 0, 1])
        tris = 0
        if 'mesh' in nd:
            for pr in js['meshes'][nd['mesh']]['primitives']:
                if pr.get('mode', 4) == 4:
                    tris += (acc[pr['indices']]['count'] if 'indices' in pr else acc[pr['attributes']['POSITION']]['count']) // 3
                pa = acc[pr['attributes']['POSITION']]
                if 'min' in pa and not hidden(i):
                    for corner in np.array(np.meshgrid(*[[pa['min'][k], pa['max'][k]] for k in range(3)])).T.reshape(-1, 3):
                        w = M @ np.r_[corner, 1]
                        bb_lo = np.minimum(bb_lo, w[:3]); bb_hi = np.maximum(bb_hi, w[:3])
        h = hidden(i)
        if h:
            hid += tris
        else:
            vis += tris
        info[path_of(i)] = dict(world=[round(float(v), 4) for v in M[:3, 3]], local=[round(float(v), 4) for v in local],
                                rot=[round(float(v), 4) for v in rot], tris=tris, hidden=h,
                                extras=nd.get('extras'))
    mats = []
    for m in js.get('materials', []):
        ext = sorted((m.get('extensions') or {}).keys())
        pbr = m.get('pbrMetallicRoughness', {})
        mats.append(dict(name=m.get('name'), ext=ext, alpha=m.get('alphaMode', 'OPAQUE'), double=m.get('doubleSided', False),
                         base='baseColorTexture' in pbr, mr='metallicRoughnessTexture' in pbr,
                         normal='normalTexture' in m, occl='occlusionTexture' in m, emissive='emissiveTexture' in m))
    imgs = [dict(name=im.get('name'), mime=im.get('mimeType'), bytes=js['bufferViews'][im['bufferView']]['byteLength'])
            for im in js.get('images', [])]
    return dict(size=os.path.getsize(path), nodes=info, vis_tris=vis, hidden_tris=hid, materials=mats, images=imgs,
                ext_used=js.get('extensionsUsed', []), ext_req=js.get('extensionsRequired', []),
                bbox=[[round(float(v), 3) for v in bb_lo], [round(float(v), 3) for v in bb_hi]])


# ---------------------------------------------------------------- export
def _hierarchy(root):
    out = [root]
    for c in root.children:
        out += _hierarchy(c)
    return out


# Draco (KHR_draco_mesh_compression): positions to ~1.3 mm over the 10 m span, normals to < 0.5 deg, UVs to 1/4096
DRACO = dict(export_draco_mesh_compression_level=10, export_draco_position_quantization=13, export_draco_normal_quantization=9,
             export_draco_texcoord_quantization=12, export_draco_generic_quantization=12)


def export(ac, path, root_name=None, prefix=None, quality=85, fmt='WEBP', draco=None):
    """export the hierarchy under bpy.data.objects[ac] (or root_name) with '<prefix>.' stripped from names"""
    root_name = root_name or ac
    prefix = (prefix or ac) + '.'
    root = bpy.data.objects[root_name]
    objs = _hierarchy(root)
    # free the plain names for the duration of the export
    renamed = []
    holder = bpy.data.objects.get(ac)
    if root_name != ac and holder is not None:
        holder.name = ac + '__hold'
        renamed.append((holder, ac))
    for o in objs:
        old = o.name
        if o is root:
            o.name = ac
        elif old.startswith(prefix):
            o.name = old[len(prefix):]
        renamed.append((o, old))
    state = []
    for o in objs:
        state.append((o, o.hide_viewport, o.hide_get(), o.hide_select))
        o.hide_viewport = False
        o.hide_set(False)
        o.hide_select = False
    vl = bpy.context.view_layer
    excl = []
    for c in bpy.data.collections:
        lc = T._find_lc(vl.layer_collection, c.name)
        if lc is not None and any(o.name in c.objects for o in objs):
            excl.append((lc, lc.exclude)); lc.exclude = False
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    vl.objects.active = root
    os.makedirs(os.path.dirname(path), exist_ok=True)
    try:
        with T._quiet():
            bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, use_visible=False,
                                      export_extras=True, export_yup=True, export_apply=False,
                                      export_image_format=fmt, export_image_quality=quality,
                                      export_texcoords=True, export_normals=True, export_tangents=False,
                                      export_materials='EXPORT', export_cameras=False, export_lights=False,
                                      export_animations=False, export_skins=False, export_morph=False,
                                      export_attributes=False, export_draco_mesh_compression_enable=True,
                                      **dict(DRACO, **(draco or {})))
    finally:
        for o, hv, hg, hs in state:
            o.hide_viewport = hv; o.hide_set(hg); o.hide_select = hs
        for o, old in reversed(renamed):
            o.name = old
        for lc, ex in excl:
            lc.exclude = ex
    n = postprocess(path)
    _pack(path, quality)
    return n


def _pack(path, quality):
    """halve the ORM images in the written GLB (sr_pack.py, plain Python with Pillow: Blender's Python has none)"""
    import subprocess, sys as _sys
    exe = os.environ.get('SR_PYTHON', 'python')
    r = subprocess.run([exe, os.path.join(os.path.dirname(__file__), 'sr_pack.py'), path, str(quality)], capture_output=True, text=True)
    if r.returncode != 0:
        print('sr_pack failed, ORM maps left at full size:', r.stderr[-400:])
    return r.stdout.strip()


# ---------------------------------------------------------------- LOD1
LOD_TARGET = {'Body': 3600, 'Glass': 180, 'Floats': 900, 'Spinner': 90, 'Leg': 110, 'Wheel': 150, 'Blades': 130,
              'surface': 70, 'WaterRudder': 12}
LOD_TEX = {'ext': 512, 'parts': 256, 'float': 256}


def _lod_target(nm, twin):
    if nm == 'Body':
        return 4300 if twin else 3600
    for k in ('Glass', 'Floats', 'Spinner', 'Leg', 'Wheel', 'Blades', 'WaterRudder'):
        if nm.startswith(k):
            return LOD_TARGET[k]
    return LOD_TARGET['surface']


_lod_strip = None      # an aircraft's own: what its far copy leaves out, taken from each mesh's copy


def build_lod1(ac):
    """a light copy: no cockpit, no upgrade parts, decimated meshes, small textures, darker glass"""
    lc_name = f'{ac}_lod1'
    coll = C.coll(lc_name)
    C.clear_coll(lc_name)
    src_root = bpy.data.objects[ac]
    twin = bpy.data.objects.get(f'{ac}.PropL') is not None
    keep = []
    for o in _hierarchy(src_root):
        nm = o.name.split('.', 1)[1] if '.' in o.name else ''
        if o is not src_root and (nm.startswith(('Cockpit', 'PanelFace', 'up_')) or any(p.name.split('.', 1)[-1].startswith(('up_', 'Cockpit'))
                                                                                     for p in T._parents(o))):
            continue
        keep.append(o)
    # materials with downscaled textures
    mats = {}
    for key, res in LOD_TEX.items():
        imgs = {}
        for kind in ('base', 'orm', 'nrm'):
            src = bpy.data.images.get(f'{ac}_{key}_{kind}')
            if src is None:
                continue
            nm = f'{ac}_lod1_{key}_{kind}'
            old = bpy.data.images.get(nm)
            if old is not None:
                bpy.data.images.remove(old)
            im = src.copy(); im.name = nm
            im.scale(res, res)
            im.colorspace_settings.name = src.colorspace_settings.name
            imgs[kind] = im
        if len(imgs) == 3:
            mats[key] = imgs
    M = {}
    if 'ext' in mats:
        M['Paint'] = T.pbr(f'{ac}_lod1.Paint', mats['ext']['base'], mats['ext']['orm'], mats['ext']['nrm'], coat=1.0)
        M['Trim'] = T.pbr(f'{ac}_lod1.Trim', mats['ext']['base'], mats['ext']['orm'], mats['ext']['nrm'])
    if 'parts' in mats:
        M['Parts'] = T.pbr(f'{ac}_lod1.Parts', mats['parts']['base'], mats['parts']['orm'], mats['parts']['nrm'])
    if 'float' in mats:
        M['Floats'] = T.pbr(f'{ac}_lod1.Floats', mats['float']['base'], mats['float']['orm'], mats['float']['nrm'], coat=0.6)
    M['Glass'] = T.glass(f'{ac}_lod1.Glass', alpha=0.82, tint=(0.03, 0.04, 0.045))
    copies = {}
    dg = bpy.context.evaluated_depsgraph_get()
    tris = 0
    for o in keep:
        nm = o.name.split('.', 1)[1] if '.' in o.name else ''
        c = o.copy()
        if o.type == 'MESH':
            c.data = o.data.copy()
        c.name = f'{lc_name}.{nm}' if nm else lc_name
        coll.objects.link(c)
        for uc in list(c.users_collection):
            if uc != coll:
                uc.objects.unlink(c)
        copies[o] = c
    for o, c in copies.items():
        if o.parent in copies:
            c.parent = copies[o.parent]
            c.matrix_parent_inverse = o.matrix_parent_inverse.copy()
        c.matrix_basis = o.matrix_basis.copy()
    bpy.context.view_layer.update()
    for o, c in copies.items():
        if c.type != 'MESH':
            continue
        nm = o.name.split('.', 1)[1]
        me = c.data
        if _lod_strip:
            _lod_strip(me)
        me.calc_loop_triangles()
        n = len(me.loop_triangles)
        target = _lod_target(nm, twin)
        if n > target * 1.1:
            mod = c.modifiers.new('dec', 'DECIMATE')
            mod.ratio = max(0.01, target / n)
            mod.use_collapse_triangulate = True
            st = (c.hide_viewport, c.hide_get())
            c.hide_viewport = False; c.hide_set(False)
            bpy.context.view_layer.update()
            dg = bpy.context.evaluated_depsgraph_get()
            new = bpy.data.meshes.new_from_object(c.evaluated_get(dg))
            c.modifiers.remove(mod)
            old = c.data
            c.data = new
            bpy.data.meshes.remove(old)
            c.hide_viewport, _ = st
            c.hide_set(st[1])
        # materials -> LOD materials
        for s in c.material_slots:
            if s.material is None:
                continue
            k = s.material.name.split('.', 1)[1]
            if k in M:
                s.material = M[k]
        c.data.calc_loop_triangles()
        tris += len(c.data.loop_triangles)
    return dict(objects=len(copies), tris=tris)


def remove_lod1(ac):
    coll = bpy.data.collections.get(f'{ac}_lod1')
    if coll is not None:
        for o in list(coll.objects):
            me = o.data if o.type == 'MESH' else None
            bpy.data.objects.remove(o)
            if me is not None and me.users == 0:
                bpy.data.meshes.remove(me)
        bpy.data.collections.remove(coll)
    for m in [m for m in bpy.data.materials if m.name.startswith(f'{ac}_lod1.')]:
        bpy.data.materials.remove(m)
    for im in [im for im in bpy.data.images if im.name.startswith(f'{ac}_lod1_')]:
        bpy.data.images.remove(im)


def export_all(ac):
    p0 = os.path.join(OUT, f'{ac}.glb')
    n0 = export(ac, p0, quality=80)
    lod = build_lod1(ac)
    p1 = os.path.join(OUT, f'{ac}_lod1.glb')
    n1 = export(ac, p1, root_name=f'{ac}_lod1', prefix=f'{ac}_lod1', quality=80)
    remove_lod1(ac)
    return dict(lod0=p0, lod1=p1, renamed=(n0, n1), lod1_build=lod)
