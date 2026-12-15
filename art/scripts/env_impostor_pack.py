# Sky Runner environment: pack the impostor views (rendered by env_impostor.py) into WebPs per plant and write
# assets/env/impostors/impostors.json. Plain Python (numpy + Pillow):
#   python art/scripts/env_impostor_pack.py <render dir>
# Per plant:
#   <name>_impostor.webp         1024 x 512 RGBA: albedo, front view on the left half, side view on the right
#   <name>_impostor_normal.webp  1024 x 512 RGBA: the same two views' normals (view frame: X right, Y up, Z toward
#                                the viewer; n * 0.5 + 0.5), the same alpha
#   <name>_impostor_top.webp     1024 x 512 RGBA: the view from straight above, albedo on the left half, normals on
#                                the right (image right = +X, image up = -Z), centred on the plant's origin
# Colour is bled into the transparent texels so mipmaps do not darken the edges. The JSON keeps the plants not rendered
# this time, and every field it had
# and adds the new files' names, the top view's size, and each picture's mean colour.
import os, sys, json
import numpy as np
from PIL import Image
sys.path.insert(0, os.path.dirname(__file__))
from env_foliage import bleed  # noqa

ROOT = r"C:\projects\skyrunner\.claude\worktrees\sky-runner-master-plan-72a9ac"
OUT = os.path.join(ROOT, 'assets', 'env', 'impostors')
SRC = os.path.join(ROOT, 'art', 'textures', 'env', 'impostors')


def _load(rdir, nm, view, sfx=''):
    return np.asarray(Image.open(os.path.join(rdir, f'{nm}_{view}{sfx}.png')).convert('RGBA'), np.float64) / 255


def _write(arr, a, name, quality, bleed_rgb=True):
    rgb = bleed(arr[..., :3], a, iters=16) if bleed_rgb else arr[..., :3]
    a8 = (np.clip(np.concatenate([rgb, a[..., None]], -1), 0, 1) * 255 + 0.5).astype(np.uint8)
    im = Image.fromarray(a8, 'RGBA')
    im.save(os.path.join(SRC, name.replace('.webp', '.png')))
    p = os.path.join(OUT, name)
    im.save(p, 'WEBP', quality=quality, method=6, exact=False)
    return round(os.path.getsize(p) / 1024, 1)


def mean_srgb(path):
    """mean sRGB (0-255) of the opaque texels (alpha > 0.5) of an RGBA picture"""
    a = np.asarray(Image.open(path).convert('RGBA'), np.float64)
    m = a[..., 3] > 127
    return [round(float(v), 1) for v in a[..., :3][m].mean(0)]


def main(rdir):
    os.makedirs(OUT, exist_ok=True); os.makedirs(SRC, exist_ok=True)
    meta = json.load(open(os.path.join(rdir, 'meta.json')))
    # the plants rendered this time replace their entries; the rest are kept
    jp = os.path.join(OUT, 'impostors.json')
    out = json.load(open(jp)) if os.path.exists(jp) else {}
    for nm, m in meta.items():
        alb = np.concatenate([_load(rdir, nm, v) for v in ('front', 'side')], 1)
        nrm = np.concatenate([_load(rdir, nm, v, '_n') for v in ('front', 'side')], 1)
        a = alb[..., 3]
        kb = _write(alb, a, f'{nm}_impostor.webp', 88)
        # normals: renormalise the antialiased edge texels, then bleed
        n = nrm[..., :3] * 2 - 1; n /= np.maximum(np.linalg.norm(n, axis=-1, keepdims=True), 1e-6)
        kbn = _write(np.concatenate([n * 0.5 + 0.5, a[..., None]], -1), a, f'{nm}_impostor_normal.webp', 82)
        ta = _load(rdir, nm, 'top'); tn = _load(rdir, nm, 'top', '_n')
        t_n = tn[..., :3] * 2 - 1; t_n /= np.maximum(np.linalg.norm(t_n, axis=-1, keepdims=True), 1e-6)
        top = np.concatenate([ta, np.concatenate([t_n * 0.5 + 0.5, ta[..., 3:]], -1)], 1)
        top_rgb = np.concatenate([bleed(ta[..., :3], ta[..., 3], iters=16), bleed(t_n * 0.5 + 0.5, ta[..., 3], iters=16)], 1)
        kbt = _write(np.concatenate([top_rgb, top[..., 3:]], -1), top[..., 3], f'{nm}_impostor_top.webp', 85, bleed_rgb=False)
        out[nm] = dict(file=f'impostors/{nm}_impostor.webp', size_px=[alb.shape[1], alb.shape[0]], kb=kb,
                       views=['front (left half)', 'side (right half)'], quad_width_m=m['width_m'], quad_height_m=m['height_m'],
                       origin='bottom centre of each half', plant_top_m=m['top_m'],
                       colour='albedo: base colour only, no lighting or occlusion',
                       mean_srgb=mean_srgb(os.path.join(OUT, f'{nm}_impostor.webp')),
                       normal_file=f'impostors/{nm}_impostor_normal.webp', normal_kb=kbn,
                       normal_space='per half: X right, Y up, Z toward the viewer; rgb = n * 0.5 + 0.5',
                       top_file=f'impostors/{nm}_impostor_top.webp', top_kb=kbt,
                       top_views=['albedo (left half)', 'normal (right half)'],
                       top_quad_m=m['width_m'], top_origin='centre of each half = the plant origin; image right +X, image up -Z')
    json.dump(out, open(os.path.join(OUT, 'impostors.json'), 'w'), indent=1)
    return out


if __name__ == '__main__':
    print(json.dumps(main(sys.argv[1]), indent=1))
