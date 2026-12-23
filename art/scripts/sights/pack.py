# The sights' models for the web game in one file, and what is solid in them:
#   assets/sights/sights.glb     every model of the family "sights" at every LOD, each a root node "<model>-<lod>", its moving parts
#                                "<model>-<lod>__<part>"; one material, the picture is the one the other small models use (assets/epic/props_color.webp)
#   src/data/sightshapes.js      the solid boxes, floors and sizes, in the model's frame (metres; x right, y up, z towards the front)
#   python art/scripts/sights/pack.py
import json, os, struct
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..')); SRC = os.path.join(ROOT, 'art/export/quest/props'); OUT = os.path.join(ROOT, 'assets/sights')
shapes = json.load(open(os.path.join(SRC, 'sights_shapes.json'))); P = json.load(open(os.path.join(SRC, 'props.json')))['props']
info = P if isinstance(P, dict) else {p['id']: p for p in P}
out = {'asset': {'version': '2.0', 'generator': 'art/scripts/sights/pack.py'}, 'scene': 0, 'scenes': [{'nodes': []}], 'nodes': [], 'meshes': [], 'accessors': [], 'bufferViews': [], 'buffers': [], 'materials': [{'name': 'sights'}]}
blob = bytearray(); table = {}; r3 = lambda v: round(v + 0.0, 3) + 0.0
CT = {5120: ('b', 127), 5121: ('B', 255), 5122: ('h', 32767), 5123: ('H', 65535), 5125: ('I', 1), 5126: ('f', 1)}; NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}
def put(b, view, a, kind):
    """one accessor into the file: normals in bytes, texture coordinates and colours in shorts, positions as they are"""
    t, top = CT[a['componentType']]; n = NC[a['type']]; k = a['count'] * n; at = view.get('byteOffset', 0) + a.get('byteOffset', 0); assert not view.get('byteStride')
    v = struct.unpack_from('<%d%s' % (k, t), b, at)
    if kind == 'TEXCOORD_1': k = 0; a['count'] = 0
    if kind in ('NORMAL', 'TEXCOORD_0', 'COLOR_0'):
        f = [x / top for x in v] if a.get('normalized') else v; m = {'NORMAL': 3, 'TEXCOORD_0': 2, 'COLOR_0': n}[kind]; w = 4 if m == 3 else m; rows = [f[i:i + n] for i in range(0, k, n)]
        c, q = ('b', 127) if kind == 'NORMAL' else ('H', 65535); raw = b''.join(struct.pack('<%d%s' % (w, c), *[int(round(max(-1 if c == 'b' else 0, min(1, x)) * q)) for x in r], *([0] * (w - m))) for r in rows)
        a.update(componentType=5120 if c == 'b' else 5123, normalized=True); a.pop('min', None); a.pop('max', None); stride = w * struct.calcsize(c)
    else: raw = struct.pack('<%d%s' % (len(v), t), *v) if k else b''; stride = 0
    e = {'buffer': 0, 'byteOffset': len(blob), 'byteLength': len(raw), 'target': 34963 if kind == 'INDEX' else 34962}
    if stride: e['byteStride'] = stride
    if k: blob.extend(raw)
    while len(blob) % 4: blob.append(0)
    a['bufferView'] = len(out['bufferViews']); a.pop('byteOffset', None); out['bufferViews'].append(e); out['accessors'].append(a)
# small models made earlier that these places use too
EXTRA = ['campfire_ring', 'driftwood_a', 'driftwood_b', 'shells_scatter', 'starfish', 'oil_drum_rusty', 'backpack', 'crate_wood', 'butterfly_a', 'butterfly_b']
for name in list(shapes) + EXTRA:
    lods = []; box = [1e9] * 3 + [-1e9] * 3
    for lod in range(9):
        f = os.path.join(SRC, name, '%s_lod%d.glb' % (name, lod))
        if not os.path.exists(f) or (name in shapes and lod >= shapes[name]['lods']): break
        d = open(f, 'rb').read(); n = struct.unpack('<I', d[12:16])[0]; j = json.loads(d[20:20 + n]); b = d[28 + n:]
        n0, m0, a0 = (len(out[k]) for k in ('nodes', 'meshes', 'accessors'))
        kind = {p['attributes'][k]: k for m in j['meshes'] for p in m['primitives'] for k in p['attributes']}
        for i, a in enumerate(j['accessors']): put(b, j['bufferViews'][a['bufferView']], a, kind.get(i, 'INDEX'))
        for m in j['meshes']:
            for p in m['primitives']:
                q = j['accessors'][p['attributes']['POSITION']]; box = [min(a, b) for a, b in zip(box, q['min'])] + [max(a, b) for a, b in zip(box[3:], q['max'])]
        lods.append(sum(j['accessors'][p['indices']]['count'] // 3 for m in j['meshes'] for p in m['primitives']))
        for m in j['meshes']:
            for p in m['primitives']: p['attributes'] = {k: v + a0 for k, v in p['attributes'].items() if k != 'TEXCOORD_1'}; p['indices'] += a0; p['material'] = 0
            m.pop('name', None); out['meshes'].append(m)
        roots = j['scenes'][0]['nodes']; assert len(roots) == 1, name
        for i, o in enumerate(j['nodes']):
            o['name'] = '%s-%d' % (name, lod) + ('' if i in roots else '__' + o['name'].split('.')[-1])
            if 'mesh' in o: o['mesh'] += m0
            if 'children' in o: o['children'] = [c + n0 for c in o['children']]
            out['nodes'].append(o)
        out['scenes'][0]['nodes'] += [r + n0 for r in roots]
    S = shapes.get(name) or dict(r=round(max(abs(v) for v in (box[0], box[2], box[3], box[5])), 2), top=round(box[4], 2), solids=[], floors=[])
    table[name] = dict(tris=lods, r=S['r'], top=S['top'], foot=round(box[1], 2),
                       solids=[[r3(a[0]), r3(a[2]), r3(-a[4]), r3(a[3]), r3(a[5]), r3(-a[1])] for a in S['solids']],
                       # x0, z0, x1, z1, the height at the (x0 or z0) side, at the other, the axis it climbs along (0 x, 1 z)
                       floors=[[r3(a[0]), r3(-a[3]), r3(a[2]), r3(-a[1])] + ([r3(a[5]), r3(a[4])] if a[6] == 1 else [r3(a[4]), r3(a[5])]) + [a[6]] for a in S['floors']])
# (the second set of texture coordinates, the wind's weights, is not used here: its accessors go)
keep = [i for i, a in enumerate(out['accessors']) if a['count']]; to = {o: n for n, o in enumerate(keep)}; vk = [out['accessors'][i]['bufferView'] for i in keep]
out['accessors'] = [dict(out['accessors'][i], bufferView=n) for n, i in enumerate(keep)]; out['bufferViews'] = [out['bufferViews'][v] for v in vk]
for m in out['meshes']:
    for p in m['primitives']: p['attributes'] = {k: to[v] for k, v in p['attributes'].items()}; p['indices'] = to[p['indices']]
out['extensionsUsed'] = out['extensionsRequired'] = ['KHR_mesh_quantization']
out['buffers'] = [{'byteLength': len(blob)}]
js = json.dumps(out, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4)
os.makedirs(OUT, exist_ok=True)
open(os.path.join(OUT, 'sights.glb'), 'wb').write(struct.pack('<4sII', b'glTF', 2, 12 + 8 + len(js) + 8 + len(blob)) + struct.pack('<I4s', len(js), b'JSON') + js + struct.pack('<I4s', len(blob), b'BIN\0') + bytes(blob))
with open(os.path.join(ROOT, 'src/data/sightshapes.js'), 'w', newline='\n') as f:
    f.write('// What the sights\' models are like (made by art/scripts/sights/pack.py from the models themselves: do not edit): triangles at each\n// level of detail, reach, height and how far down it goes (m), and in the model\'s frame (x right, y up, z towards the front) the boxes nothing passes\n// through [x0, y0, z0, x1, y1, z1] and the floors one can stand on [x0, z0, x1, z1, height at the low side of the axis, at the high side, axis 0 x or 1 z].\n')
    f.write('export const VERSION = 1;\nexport const SHAPES = {\n' + ''.join('    %s: %s,\n' % (k, json.dumps(v, separators=(', ', ': ')).replace('"tris"', 'tris').replace('"r"', 'r').replace('"top"', 'top').replace('"foot"', 'foot').replace('"solids"', 'solids').replace('"floors"', 'floors')) for k, v in table.items()) + '};\n')
print(len(table), 'models', os.path.getsize(os.path.join(OUT, 'sights.glb')), 'bytes')
