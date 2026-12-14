# Sky Runner aircraft: shrink a written GLB's textures without touching anything else. Plain Python with Pillow.
#   python art/scripts/sr_pack.py <file.glb> [quality]
# The ORM maps (occlusion, roughness, metal) are re-encoded at half size: they hold no detail that needs the full
# 2048 / 1024 px. Base colour and normal maps are copied through. Runs after sr_export.export (it calls this).
import io, json, struct, sys
from PIL import Image

ORM_SCALE = 0.5


def read_glb(path):
    data = open(path, 'rb').read()
    off = 12; js = None; bn = b''
    while off < len(data):
        l, t = struct.unpack_from('<II', data, off)
        c = data[off + 8: off + 8 + l]
        if t == 0x4E4F534A:
            js = json.loads(c)
        elif t == 0x004E4942:
            bn = c
        off += 8 + l
    return js, bn


def write_glb(path, js, bn):
    j = json.dumps(js, separators=(',', ':')).encode('utf-8'); j += b' ' * ((-len(j)) % 4)
    b = bn + b'\0' * ((-len(bn)) % 4)
    with open(path, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(j) + 8 + len(b)))
        f.write(struct.pack('<II', len(j), 0x4E4F534A)); f.write(j)
        f.write(struct.pack('<II', len(b), 0x004E4942)); f.write(b)


def shrink(path, quality=85):
    js, bn = read_glb(path)
    views = js['bufferViews']
    repl = {}
    for im in js.get('images', []):
        if not (im.get('name') or '').endswith('_orm') or 'bufferView' not in im:
            continue
        bv = views[im['bufferView']]
        raw = bn[bv.get('byteOffset', 0): bv.get('byteOffset', 0) + bv['byteLength']]
        img = Image.open(io.BytesIO(raw)); img.load()
        if img.width <= 128:
            continue
        img = img.resize((img.width // 2 if ORM_SCALE == 0.5 else int(img.width * ORM_SCALE),
                          img.height // 2 if ORM_SCALE == 0.5 else int(img.height * ORM_SCALE)), Image.LANCZOS)
        b = io.BytesIO(); img.save(b, 'WEBP', quality=quality, method=6)
        if len(b.getvalue()) < len(raw):
            repl[im['bufferView']] = b.getvalue()
    if not repl:
        return 0
    out = bytearray()
    for i, bv in enumerate(views):
        raw = repl.get(i) or bn[bv.get('byteOffset', 0): bv.get('byteOffset', 0) + bv['byteLength']]
        out += b'\0' * ((-len(out)) % 4)
        bv['byteOffset'] = len(out); bv['byteLength'] = len(raw)
        out += raw
    js['buffers'][0]['byteLength'] = len(out)
    write_glb(path, js, bytes(out))
    return len(repl)


if __name__ == '__main__':
    print(shrink(sys.argv[1], int(sys.argv[2]) if len(sys.argv) > 2 else 85))
