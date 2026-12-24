# The aircraft's name on the fin, repainted without baking the whole livery again: the old letters are filled with the
# paint round them and the new ones (sr_build's `script`, in the size and place sr_tex.synth_ext gives them) go on top, in
# art/textures/<ac>_ext_base.png and in the base colour image of both GLBs. Everything else stays as it was. Then
# python art/scripts/manifest_add.py for the two files. Needs Pillow in Blender's Python (pip install --user pillow).
#   blender -b art/blender/aircraft.blend --python art/scripts/sr_letter.py -- runner
import bpy, io, os, site, sys
import numpy as np
sys.path.append(site.getusersitepackages()); sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from PIL import Image, ImageDraw, ImageFont
import sr_build, sr_pack

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
FONT = r"C:\Windows\Fonts\segoescb.ttf"
ac = sys.argv[sys.argv.index('--') + 1]
cfg = next(v for v in vars(sr_build).values() if isinstance(v, dict) and ac in v and 'script' in v[ac])[ac]


def mask(text, px=400):
    f = ImageFont.truetype(FONT, px); b = f.getbbox(text)
    im = Image.new('L', (b[2] - b[0], b[3] - b[1])); ImageDraw.Draw(im).text((-b[0], -b[1]), text, font=f, fill=255)
    return np.asarray(im, np.float32)[::-1] / 255        # row 0 at the bottom


def positions(res):
    """where on the aircraft (game frame) each texel of the fin and rudder's sides is"""
    P = np.zeros((res, res, 3), np.float32); side = np.zeros((res, res), np.int8)
    for name in ('Body', 'Rudder'):
        o = bpy.data.objects[f'{ac}.{name}']; me = o.data; me.calc_loop_triangles(); uv = me.uv_layers['ATLAS'].data
        for t in me.loop_triangles:
            v = np.array([o.matrix_world @ me.vertices[i].co for i in t.vertices]); v = np.stack([v[:, 0], v[:, 2], -v[:, 1]], -1)
            n = np.cross(v[1] - v[0], v[2] - v[0]); n /= np.linalg.norm(n) + 1e-12
            if abs(n[0]) < 0.5 or v[:, 2].min() < 3 or v[:, 1].max() < 0.7: continue
            q = np.array([uv[i].uv for i in t.loops]) * res - 0.5
            x0, y0 = np.maximum(np.floor(q.min(0)).astype(int), 0); x1, y1 = np.minimum(np.ceil(q.max(0)).astype(int) + 1, res)
            X, Y = np.meshgrid(np.arange(x0, x1), np.arange(y0, y1)); a, b, c = q
            d = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
            if abs(d) < 1e-9: continue
            w1 = ((X - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (Y - a[1])) / d; w2 = ((b[0] - a[0]) * (Y - a[1]) - (X - a[0]) * (b[1] - a[1])) / d
            i = (w1 >= -1e-4) & (w2 >= -1e-4) & (w1 + w2 <= 1.0001)
            P[Y[i], X[i]] = (v[0] + w1[i][:, None] * (v[1] - v[0]) + w2[i][:, None] * (v[2] - v[0])); side[Y[i], X[i]] = np.sign(n[0])
    return P, side


def shift(a, dy, dx): return np.roll(a, (dy, dx), (0, 1))


png = os.path.join(ROOT, 'art', 'textures', f'{ac}_ext_base.png')
src = Image.open(png); im = np.asarray(src.convert('RGB'), np.float32)[::-1] / 255; res = im.shape[0]
lin = np.where(im <= 0.04045, im / 12.92, ((im + 0.055) / 1.055) ** 2.4)
P, side = positions(res); on = side != 0
y, z = P[..., 1], P[..., 2]
# the old letters: what is lighter than the paint in the band where the name is (and a texel or two round it)
paint = np.median(lin[on & (np.abs(y - 1.0) < 0.12)], 0)
old = on & (np.abs(y - 1.0) < 0.1) & (np.abs(z - 4.25) < 0.42) & (lin[..., 1] > paint[1] * 1.35 + 0.004)
for _ in range(2): old = old | shift(old, 1, 0) | shift(old, -1, 0) | shift(old, 0, 1) | shift(old, 0, -1)
old &= on
ink = np.percentile(lin[old], 90, 0)
good = on & ~old; fill = lin.copy(); todo = old.copy()
while todo.any():
    s = np.zeros_like(lin); n = np.zeros((res, res), np.float32)
    for dy in (-1, 0, 1):
        for dx in (-1, 0, 1): g = shift(good, dy, dx); s += shift(fill, dy, dx) * g[..., None]; n += g
    new = todo & (n > 0)
    if not new.any(): fill[todo] = paint; break
    fill[new] = s[new] / n[new][:, None]; good |= new; todo &= ~new
# the new ones
m = mask(cfg['script']); asp = m.shape[1] / m.shape[0]; h = min(0.16, 0.74 / asp); w = h * asp
cov = np.zeros((res, res), np.float32)
for dy in (-0.25, 0.25):
    for dx in (-0.25, 0.25):       # (four samples a texel, by the position's slope across it)
        q = P + (shift(P, 0, -1) - P) * (on & shift(on, 0, -1))[..., None] * dx + (shift(P, -1, 0) - P) * (on & shift(on, -1, 0))[..., None] * dy
        u = -(q[..., 2] - 4.25) * side / w + 0.5; v = (q[..., 1] - 1.0) / h + 0.5
        i = on & (u >= 0) & (u < 1) & (v >= 0) & (v < 1)
        cov[i] += m[(v[i] * m.shape[0]).astype(int), (u[i] * m.shape[1]).astype(int)] / 4
out = np.where(on[..., None], fill * (1 - cov[..., None]) + ink * cov[..., None], lin)
# the margin round each piece takes its edge's new colour, as the bake's does
edit = on & (old | (cov > 0)); seen = on.copy()
free = ~on
for _ in range(6):
    for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        take = free & ~seen & shift(edit, dy, dx); out[take] = shift(out, dy, dx)[take]; edit = edit | take; seen |= take
srgb = np.where(out <= 0.0031308, out * 12.92, 1.055 * np.maximum(out, 1e-9) ** (1 / 2.4) - 0.055)
new = np.clip(srgb * 255 + 0.5, 0, 255).astype(np.uint8); before = (im * 255 + 0.5).astype(np.uint8)
new = np.where(edit[..., None], new, before)[::-1]
if src.mode == 'RGBA': new = np.dstack([new, np.asarray(src)[..., 3]])
Image.fromarray(new).save(png, optimize=True)
print('letters:', cfg['script'], 'texels', int((cov > 0).sum()), 'old', int(old.sum()), 'size m', round(w, 3), round(h, 3), 'ink', ink, 'paint', paint)

for f in (f'{ac}.glb', f'{ac}_lod1.glb'):
    p = os.path.join(ROOT, 'assets', 'aircraft', f); js, bn = sr_pack.read_glb(p)
    k = next(i['bufferView'] for i in js['images'] if i['name'] == f'{ac}_ext_base'); data = bytearray()
    was = Image.open(io.BytesIO(bn[js['bufferViews'][k].get('byteOffset', 0):][:js['bufferViews'][k]['byteLength']]))
    b = io.BytesIO(); Image.fromarray(new).convert('RGB').resize(was.size, Image.LANCZOS).save(b, 'WEBP', quality=80, method=6)
    for i, bv in enumerate(js['bufferViews']):
        raw = b.getvalue() if i == k else bn[bv.get('byteOffset', 0):][:bv['byteLength']]
        data += b'\0' * (-len(data) % 4); bv['byteOffset'] = len(data); bv['byteLength'] = len(raw); data += raw
    js['buffers'][0]['byteLength'] = len(data); sr_pack.write_glb(p, js, bytes(data)); print(f, was.size, os.path.getsize(p))
