# Sky Runner environment: pack the impostor views (rendered by env_impostor.py) into one RGBA WebP per plant
# (front view on the left half, side view on the right), bleed colour into the transparent texels, and write
# assets/env/impostors/impostors.json. Plain Python (numpy + Pillow):
#   python art/scripts/env_impostor_pack.py <render dir>
import os, sys, json
import numpy as np
from PIL import Image
sys.path.insert(0, os.path.dirname(__file__))
from env_foliage import bleed  # noqa

ROOT = r"C:\projects\skyrunner\.claude\worktrees\sky-runner-master-plan-72a9ac"
OUT = os.path.join(ROOT, 'assets', 'env', 'impostors')
SRC = os.path.join(ROOT, 'art', 'textures', 'env', 'impostors')


def main(rdir):
    os.makedirs(OUT, exist_ok=True); os.makedirs(SRC, exist_ok=True)
    meta = json.load(open(os.path.join(rdir, 'meta.json')))
    out = {}
    for nm, m in meta.items():
        views = [np.asarray(Image.open(os.path.join(rdir, f'{nm}_{v}.png')).convert('RGBA'), np.float64) / 255 for v in ('front', 'side')]
        atlas = np.concatenate(views, 1)
        a = atlas[..., 3]
        rgb = np.where(a[..., None] > 0, atlas[..., :3] / np.maximum(a[..., None], 1e-6), 0) if False else atlas[..., :3]
        # Cycles writes straight (unpremultiplied) colour for film_transparent PNGs
        rgb = bleed(rgb, a, iters=16)
        a8 = (np.clip(np.concatenate([rgb, a[..., None]], -1), 0, 1) * 255 + 0.5).astype(np.uint8)
        im = Image.fromarray(a8, 'RGBA')
        im.save(os.path.join(SRC, f'{nm}_impostor.png'))
        p = os.path.join(OUT, f'{nm}_impostor.webp')
        im.save(p, 'WEBP', quality=88, method=6, exact=False)
        out[nm] = dict(file=f'impostors/{nm}_impostor.webp', size_px=list(im.size), kb=round(os.path.getsize(p) / 1024, 1),
                       views=['front (left half)', 'side (right half)'], quad_width_m=m['width_m'], quad_height_m=m['height_m'],
                       origin='bottom centre of each half', plant_top_m=m['top_m'])
    json.dump(out, open(os.path.join(OUT, 'impostors.json'), 'w'), indent=1)
    return out


if __name__ == '__main__':
    print(json.dumps(main(sys.argv[1]), indent=1))
