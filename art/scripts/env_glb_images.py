# Sky Runner environment: a texture set changed, its models not: put the new pictures into the GLBs that carry them, the
# meshes left as they are. Plain Python (Pillow):
#   python art/scripts/env_glb_images.py flora_shrub      (copy its PNGs to art/export/quest/env/textures/ too)
import glob, io, json, os, struct, sys
from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))


def swap(path, new):
    d = open(path, 'rb').read(); n = struct.unpack_from('<I', d, 12)[0]
    j = json.loads(d[20:20 + n]); b = d[28 + n:]
    at = {im['bufferView']: new[im['name']] for im in j.get('images', []) if im.get('name') in new and 'bufferView' in im}
    if not at:
        return False
    out = bytearray()
    for i, v in enumerate(j['bufferViews']):
        o = v.get('byteOffset', 0); part = at.get(i, b[o:o + v['byteLength']])
        out += b'\0' * (-len(out) % 4); v['byteOffset'], v['byteLength'] = len(out), len(part); out += part
    out += b'\0' * (-len(out) % 4); j['buffers'][0]['byteLength'] = len(out)
    t = json.dumps(j, separators=(',', ':')).encode(); t += b' ' * (-len(t) % 4)
    open(path, 'wb').write(struct.pack('<4sII', b'glTF', 2, 28 + len(t) + len(out)) + struct.pack('<I4s', len(t), b'JSON') + t
                           + struct.pack('<I4s', len(out), b'BIN\0') + out)
    return True


if __name__ == '__main__':
    new = {}
    for k in ('color', 'normal', 'orm'):
        nm = f'{sys.argv[1]}_{k}'; f = io.BytesIO()
        Image.open(os.path.join(ROOT, 'art', 'textures', 'env', nm + '.png')).save(f, 'WEBP', quality=85, method=6, exact=True)
        new[nm] = f.getvalue(); print(nm, len(new[nm]))
    for p in sorted(glob.glob(os.path.join(ROOT, 'assets', 'env', '**', '*.glb'), recursive=True)):
        if swap(p, new):
            print(os.path.relpath(p, ROOT), os.path.getsize(p))
