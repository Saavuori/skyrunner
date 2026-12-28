# The detailed cockpits (cockpit_main.py) for the browser game: python art/scripts/cockpit_web.py [source folder]
# From each <ac>/cockpit_<ac>.glb, its .json and its 2K pictures it writes assets/aircraft/cockpit_<ac>.glb: the same
# meshes, the pictures as WebP from the PNGs, and in each moving part's extras ("ch") the channels that move it
# (src/plane/cockpit.js reads them). The baked light in the cabin becomes cockpit_<ac>_light.webp: the share of the sky
# each place sees, as its square root. The source is art/export/quest/cockpits, or the headset game's copy of it, which
# has the rear seats split off and the yokes' horns closed.
import io, json, struct, sys, os
import numpy as np
from PIL import Image

SRC = sys.argv[1] if len(sys.argv) > 1 else 'art/export/quest/cockpits'
OUT = 'assets/aircraft'
OPEN_SKY = 25.0     # the light on a surface that sees the whole sky, in the bake's own scale

def webp(im, q):
    b = io.BytesIO(); im.save(b, 'WEBP', quality=q, method=6); return b.getvalue()

# The dark board behind the dials' openings is as wide as the cabin, and its top corners stand above the hood: drawn in.
def tuck(b):
    for s in (-1, 1):
        a = np.float32((s * 0.6, 0.438, -2.028)); P = np.frombuffer(bytes(b[:len(b) // 4 * 4]), '<f4'); at = np.flatnonzero((np.abs(P[:-2] - a[0]) < 6e-4) & (np.abs(P[1:-1] - a[1]) < 6e-4) & (np.abs(P[2:] - a[2]) < 6e-4))
        if len(at) == 0: raise SystemExit('no board corner found')
        for i in at: b[i * 4:i * 4 + 12] = np.float32((s * 0.36, 0.4, -2.0234)).tobytes()
    return b

for ac in ('runner', 'bush', 'twin'):
    d = f'{SRC}/{ac}/'
    raw = open(d + f'cockpit_{ac}.glb', 'rb').read(); n = struct.unpack('<I', raw[12:16])[0]
    j = json.loads(raw[20:20 + n]); blob = raw[28 + n:]; side = json.load(open(d + f'cockpit_{ac}.json', encoding='utf8'))
    pics = {im['bufferView']: im for im in j['images']}
    out = bytearray(); views = []
    for i, v in enumerate(j['bufferViews']):
        o = v.get('byteOffset', 0); data = blob[o:o + v['byteLength']]
        if i in pics:
            im = pics[i]; name = im['name']; png = d + 'textures/' + name + '.png'
            data = webp(Image.open(png).convert('RGB'), 92 if 'normal' in name or 'instruments' in name else 86); im['mimeType'] = 'image/webp'
        while len(out) % 4: out.append(0)
        w = {k: x for k, x in v.items() if k not in ('byteOffset', 'byteLength', 'buffer')}
        views.append({'buffer': 0, 'byteOffset': len(out), 'byteLength': len(data), **w}); out += data
    while len(out) % 4: out.append(0)
    out = tuck(out); j['bufferViews'] = views; j['buffers'] = [{'byteLength': len(out)}]
    for t in j['textures']: t['extensions'] = {'EXT_texture_webp': {'source': t.pop('source')}}
    for k in ('extensionsUsed', 'extensionsRequired'): j[k] = sorted(set(j.get(k, []) + ['EXT_texture_webp']))
    ch = {p['node']: p['channels'] for q in side['instruments'].values() for p in q['parts']} | {p['node']: p['channels'] for p in side['controls']}
    keep = ('kind', 'axis', 'input', 'rest_deg', 'deg_per_unit', 'rest_m', 'm_per_unit', 'min', 'max', 'table')
    for x in j['nodes']:
        x.pop('extras', None)
        if x.get('name') in ch: x['extras'] = {'ch': [{k: c[k] for k in keep if c.get(k) is not None} for c in ch.pop(x['name'])]}
    if ch: print('  no node for', list(ch))
    js = json.dumps(j, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4)
    with open(f'{OUT}/cockpit_{ac}.glb', 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, 28 + len(js) + len(out))); f.write(struct.pack('<II', len(js), 0x4E4F534A)); f.write(js); f.write(struct.pack('<II', len(out), 0x004E4942)); f.write(out)
    a = np.asarray(Image.open(d + f'textures/cockpit_{ac}_lightmap.png').convert('RGB')) / 255.0
    lin = np.where(a <= 0.04045, a / 12.92, ((a + 0.055) / 1.055) ** 2.4).mean(2) * side['lightmap']['scale'] / OPEN_SKY
    Image.fromarray((np.sqrt(np.clip(lin, 0, 1)) * 255).astype('uint8')).resize((1024, 1024), Image.LANCZOS).convert('RGB').save(f'{OUT}/cockpit_{ac}_light.webp', quality=88, method=6)
    print(ac, os.path.getsize(f'{OUT}/cockpit_{ac}.glb'), os.path.getsize(f'{OUT}/cockpit_{ac}_light.webp'))
