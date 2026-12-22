# The authored islands' small models in one file: assets/epic/props.glb (the chosen models of art/export/quest/props, LOD0,
# each a root node by its own name, its moving parts "<model>__<part>") and assets/epic/props_color.webp (their atlas, 1024).
#   python art/scripts/epic/pack.py
import json, os, struct
from PIL import Image
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..')); SRC = os.path.join(ROOT, 'art/export/quest/props'); OUT = os.path.join(ROOT, 'assets/epic')
MODELS = 'gull_flying eagle_soaring songbird heron duck deer_grazing deer_standing butterfly_a butterfly_b crab seal_on_rock tent campfire_ring picnic_table crates_stack crate_wood oil_drum_rusty jerry_can firewood_stack signpost rowboat backpack tropicbird dolphin turtle_swimming monkey_sitting'.split()
out = {'asset': {'version': '2.0', 'generator': 'art/scripts/epic/pack.py'}, 'scene': 0, 'scenes': [{'nodes': []}], 'nodes': [], 'meshes': [], 'accessors': [], 'bufferViews': [], 'buffers': [], 'materials': [{'name': 'epic.props'}]}
blob = bytearray()
for name in MODELS:
    d = open(os.path.join(SRC, name, name + '_lod0.glb'), 'rb').read(); n = struct.unpack('<I', d[12:16])[0]; j = json.loads(d[20:20 + n]); b = d[28 + n:]
    n0, m0, a0, v0 = (len(out[k]) for k in ('nodes', 'meshes', 'accessors', 'bufferViews')); base = len(blob); blob += b
    while len(blob) % 4: blob.append(0)
    for v in j['bufferViews']: v['byteOffset'] = v.get('byteOffset', 0) + base; out['bufferViews'].append(v)
    for a in j['accessors']: a['bufferView'] += v0; out['accessors'].append(a)
    for m in j['meshes']:
        for p in m['primitives']: p['attributes'] = {k: v + a0 for k, v in p['attributes'].items()}; p['indices'] += a0; p['material'] = 0
        m.pop('name', None); out['meshes'].append(m)
    roots = j['scenes'][0]['nodes']; assert len(roots) == 1
    for i, o in enumerate(j['nodes']):
        o['name'] = name if i in roots else name + '__' + o['name'].split('.')[-1]
        if 'mesh' in o: o['mesh'] += m0
        if 'children' in o: o['children'] = [c + n0 for c in o['children']]
        out['nodes'].append(o)
    out['scenes'][0]['nodes'] += [r + n0 for r in roots]
out['buffers'] = [{'byteLength': len(blob)}]
js = json.dumps(out, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4)
os.makedirs(OUT, exist_ok=True)
open(os.path.join(OUT, 'props.glb'), 'wb').write(struct.pack('<4sII', b'glTF', 2, 12 + 8 + len(js) + 8 + len(blob)) + struct.pack('<I4s', len(js), b'JSON') + js + struct.pack('<I4s', len(blob), b'BIN\0') + bytes(blob))
Image.open(os.path.join(SRC, 'textures/props_color.png')).convert('RGBA').resize((1024, 1024), Image.LANCZOS).save(os.path.join(OUT, 'props_color.webp'), quality=84, exact=True)
print(len(MODELS), 'models', os.path.getsize(os.path.join(OUT, 'props.glb')), os.path.getsize(os.path.join(OUT, 'props_color.webp')))
