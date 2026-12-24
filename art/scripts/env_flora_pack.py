# Sky Runner environment: pack the flora cells (rendered by env_flora_src.py) into the three card atlases. Plain Python
# (numpy + Pillow):
#   python art/scripts/env_flora_pack.py [cells dir]
#   python art/scripts/env_flora_pack.py patch [cells dir]     only the cells rendered there, into the atlases as they are
# Per atlas (flora_flowers, flora_grass, flora_shrub), into art/textures/env/ (the materials load these; the GLBs embed
# them as WebP):
#   <atlas>_color.png   1024 x 1024 RGBA: albedo x (0.62 + 0.38 AO), coverage as alpha (the cards cut at 0.5);
#                       colour bled into the transparent texels so mipmaps keep no dark fringes
#   <atlas>_normal.png  tangent-space normal (OpenGL +Y), the card's own frame: X = image right, Y = image up; the
#                       rendered normals eased toward +Z (a card stands for a whole clump, so it must not shade like
#                       one blade), flat outside the plants
#   <atlas>_orm.png     512 x 512: R occlusion (0.4 + 0.6 AO), G roughness (per cell), B metallic 0
# and art/textures/env/flora_atlases.json: every cell's UV rectangle (u0, v0, u1, v1; v up, as Blender and glTF read
# it, inset half a texel), its size in metres at the card's full extent, its view (front: base at the bottom centre;
# top: the plant's origin at the centre) and roughness.
import os, sys, json
import numpy as np
from PIL import Image
sys.path.insert(0, os.path.dirname(__file__))
from env_foliage import bleed  # noqa

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
TEX = os.path.join(ROOT, 'art', 'textures', 'env')
CELLS = r"C:\Users\samps\AppData\Local\Temp\claude\s\683281121116\scratchpad\flora_cells"
OUT_PX = 1024
NORMAL_EASE = 0.7


def _load(d, atlas, nm, pas):
    return np.asarray(Image.open(os.path.join(d, f'{atlas}__{nm}__{pas}.png')).convert('RGBA'), np.float64) / 255


def _down(a, k):
    n0, n1 = a.shape[0] // k, a.shape[1] // k
    return a.reshape(n0, k, n1, k, *a.shape[2:]).mean((1, 3))


def _fill(rgb, value):
    """bleed() leaves the texels it did not reach at a constant olive: set them to `value` (the atlas' mean colour, or
    a flat normal)"""
    far = np.all(np.abs(rgb - np.array([0.2, 0.25, 0.1])) < 1e-9, axis=-1)
    return np.where(far[..., None], value, rgb)


def pack(d=CELLS):
    meta = json.load(open(os.path.join(d, 'cells.json')))
    out = {}
    for atlas, A in meta.items():
        px = A['px']
        col = np.zeros((px, px, 3)); alpha = np.zeros((px, px)); nrm = np.zeros((px, px, 3)); nrm[..., 2] = 1
        orm = np.zeros((px, px, 3)); orm[..., 0] = 1; orm[..., 1] = 0.7
        cells = {}
        for nm, c in A['cells'].items():
            x, y, w, h = c['rect']
            al = _load(d, atlas, nm, 'albedo'); ao = _load(d, atlas, nm, 'ao'); nn = _load(d, atlas, nm, 'normal')
            a = al[..., 3]
            col[y:y + h, x:x + w] = al[..., :3] * (0.62 + 0.38 * ao[..., :1])
            alpha[y:y + h, x:x + w] = a
            n = nn[..., :3] * 2 - 1
            n[..., 2] = np.maximum(n[..., 2], 0) + NORMAL_EASE
            n /= np.maximum(np.linalg.norm(n, axis=-1, keepdims=True), 1e-6)
            nrm[y:y + h, x:x + w] = np.where(a[..., None] > 0.01, n, [0, 0, 1])
            orm[y:y + h, x:x + w, 0] = 0.4 + 0.6 * ao[..., 0]
            orm[y:y + h, x:x + w, 1] = c['rough']
            k = px // OUT_PX
            hx = 0.5 / OUT_PX
            cells[nm] = dict(uv=[round(x / px + hx, 5), round(1 - (y + h) / px + hx, 5), round((x + w) / px - hx, 5), round(1 - y / px - hx, 5)],
                             size_m=c['size_m'], view=c['view'], rough=c['rough'], px=[w // k, h // k])
        k = px // OUT_PX
        # premultiplied 2x2 average, then unpremultiplied
        a2 = _down(alpha, k)
        c2 = _down(col * alpha[..., None], k) / np.maximum(a2[..., None], 1e-6)
        n2 = _down(nrm * alpha[..., None], k) / np.maximum(a2[..., None], 1e-6)
        n2 = np.where(a2[..., None] > 0.004, n2, [0, 0, 1])
        n2 /= np.maximum(np.linalg.norm(n2, axis=-1, keepdims=True), 1e-6)
        o2 = _down(orm, k)
        c2 = _fill(bleed(np.clip(c2, 0, 1), a2, iters=24), (c2[a2 > 0.5]).mean(0))
        n2 = _fill(bleed(n2 * 0.5 + 0.5, a2, iters=24), np.array([0.5, 0.5, 1.0]))
        files = {}
        for kind, arr in (('color', np.concatenate([c2, a2[..., None]], -1)), ('normal', n2), ('orm', o2)):
            a8 = (np.clip(arr, 0, 1) * 255 + 0.5).astype(np.uint8)
            p = os.path.join(TEX, f'{atlas}_{kind}.png')
            im = Image.fromarray(a8, 'RGBA' if a8.shape[2] == 4 else 'RGB')
            if kind == 'orm':
                im = im.resize((OUT_PX // 2, OUT_PX // 2), Image.LANCZOS)     # occlusion and roughness are low-frequency
            im.save(p, optimize=True)
            files[kind] = round(os.path.getsize(p) / 1024, 1)
        out[atlas] = dict(px=OUT_PX, files=files, cells=cells)
    json.dump(dict(about='flora card atlases: cells by env_flora_src.py, packed by env_flora_pack.py; uv = (u0, v0, u1, v1), v up',
                   atlases=out), open(os.path.join(TEX, 'flora_atlases.json'), 'w'), indent=1)
    return out


def patch(d=CELLS):
    """a few cells rendered again (cells.json holds only those): put into the atlases as they are, the rest left alone"""
    meta = json.load(open(os.path.join(d, 'cells.json')))
    for atlas, A in meta.items():
        for nm, c in A['cells'].items():
            k = A['px'] // OUT_PX
            x, y, w, h = (v // k for v in c['rect'])
            al = _load(d, atlas, nm, 'albedo'); ao = _load(d, atlas, nm, 'ao'); nn = _load(d, atlas, nm, 'normal')
            a = al[..., 3]; n = nn[..., :3] * 2 - 1
            n[..., 2] = np.maximum(n[..., 2], 0) + NORMAL_EASE
            n = np.where(a[..., None] > 0.01, n / np.maximum(np.linalg.norm(n, axis=-1, keepdims=True), 1e-6), [0, 0, 1])
            a2 = _down(a, k); s = np.maximum(a2[..., None], 1e-6)
            c2 = _down(al[..., :3] * (0.62 + 0.38 * ao[..., :1]) * a[..., None], k) / s
            n2 = np.where(a2[..., None] > 0.004, _down(n * a[..., None], k) / s, [0, 0, 1])
            n2 /= np.maximum(np.linalg.norm(n2, axis=-1, keepdims=True), 1e-6)
            c2 = _fill(bleed(np.clip(c2, 0, 1), a2, iters=24), (c2[a2 > 0.5]).mean(0))
            n2 = _fill(bleed(n2 * 0.5 + 0.5, a2, iters=24), np.array([0.5, 0.5, 1.0]))
            o2 = _down(np.stack([0.4 + 0.6 * ao[..., 0], np.full(a.shape, c['rough']), np.zeros(a.shape)], -1), 2 * k)
            for kind, arr, q in (('color', np.concatenate([c2, a2[..., None]], -1), 1), ('normal', n2, 1), ('orm', o2, 2)):
                p = os.path.join(TEX, f'{atlas}_{kind}.png')
                im = Image.open(p); im.paste(Image.fromarray((np.clip(arr, 0, 1) * 255 + 0.5).astype(np.uint8)), (x // q, y // q)); im.save(p, optimize=True)
            print(atlas, nm, 'alpha', round(float(a2.mean()), 3), 'size', c['size_m'])


if __name__ == '__main__':
    if sys.argv[1:2] == ['patch']:
        patch(*sys.argv[2:]); sys.exit()
    r = pack(*sys.argv[1:])
    print(json.dumps({k: v['files'] for k, v in r.items()}, indent=1))
