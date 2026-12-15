# Sky Runner environment: half-size ground textures for phones (the Balanced tier's 512 splat arrays).
# For every set in assets/env/textures writes <set>_color_512.webp, <set>_normal_512.webp and <set>_orm_512.webp
# next to the originals. Plain Python (numpy + Pillow):
#   python art/scripts/env_ground_half.py
# - Resampled wrap-around (the source is tiled 3x3 before filtering), so the 512 tiles stay seamless.
# - Colour: Lanczos down to 512, then a light wrap-around unsharp mask (radius 0.8 px, 35 %) so the first mip
#   keeps the grain the 1024/2048 texture shows at the same screen size; the mean colour is unchanged.
# - Normal: the decoded vectors are averaged (a box-filtered mip, so a 512 tile carries the same slopes a GPU mip of
#   the original would), the XY lifted 12 % for the detail the averaging smooths, and renormalised.
# - ORM: occlusion and roughness averaged; roughness raised by the normal variance lost in the averaging (Toksvig),
#   so far ground does not turn glossy; metallic stays 0.
import os, sys
import numpy as np
from PIL import Image, ImageFilter

ROOT = r"C:\projects\skyrunner\.claude\worktrees\sky-runner-master-plan-72a9ac"
SRC = os.path.join(ROOT, 'art', 'textures', 'env')
OUT = os.path.join(ROOT, 'assets', 'env', 'textures')
SETS = ['beach_sand', 'wet_sand', 'tropical_grass', 'forest_floor', 'mossy_rock', 'granite_rock', 'volcanic_rock', 'gravel',
        'packed_dirt', 'coral_rubble', 'asphalt', 'concrete_apron', 'meadow_grass', 'needle_moss', 'dry_earth', 'desert_sand', 'snow']
N = 512


def load(name, kind):
    p = os.path.join(SRC, f'{name}_{kind}.png')
    if not os.path.exists(p):
        p = os.path.join(OUT, f'{name}_{kind}.webp')
    return Image.open(p).convert('RGB')


def wrap_resize(im, n, sharpen=None):
    w = im.width
    big = Image.new('RGB', (w * 3, w * 3))
    for i in range(3):
        for j in range(3):
            big.paste(im, (i * w, j * w))
    big = big.resize((n * 3, n * 3), Image.LANCZOS)
    if sharpen:
        big = big.filter(ImageFilter.UnsharpMask(radius=sharpen[0], percent=sharpen[1], threshold=0))
    return big.crop((n, n, 2 * n, 2 * n))


def box(a, n):
    f = a.shape[0] // n
    return a.reshape(n, f, n, f, a.shape[2]).mean((1, 3))


def main(sets=SETS):
    out = {}
    for s in sets:
        r = {}
        # colour
        c = load(s, 'color')
        c5 = wrap_resize(c, N, sharpen=(0.8, 35))
        # keep the mean exactly (the sharpen is zero-mean, the clip at 0/255 is not quite)
        a0 = np.asarray(c, np.float64).mean((0, 1)); a1 = np.asarray(c5, np.float64)
        a1 = np.clip(a1 * (a0 / np.maximum(a1.mean((0, 1)), 1e-6)), 0, 255)
        c5 = Image.fromarray((a1 + 0.5).astype(np.uint8))
        p = os.path.join(OUT, f'{s}_color_512.webp'); c5.save(p, 'WEBP', quality=84, method=6); r['color'] = os.path.getsize(p)
        # normal
        nm = np.asarray(load(s, 'normal'), np.float64) / 255 * 2 - 1
        if nm.shape[0] % N:
            nm = np.asarray(Image.fromarray(((nm * 0.5 + 0.5) * 255).astype(np.uint8)).resize((N * 2, N * 2), Image.LANCZOS), np.float64) / 255 * 2 - 1
        nm = nm / np.maximum(np.linalg.norm(nm, axis=-1, keepdims=True), 1e-6)
        avg = box(nm, N)
        ln = np.linalg.norm(avg, axis=-1)                 # < 1 where the detail averaged out
        n5 = avg.copy(); n5[..., :2] *= 1.12
        n5 /= np.maximum(np.linalg.norm(n5, axis=-1, keepdims=True), 1e-6)
        n8 = (np.clip(n5 * 0.5 + 0.5, 0, 1) * 255 + 0.5).astype(np.uint8)
        p = os.path.join(OUT, f'{s}_normal_512.webp'); Image.fromarray(n8).save(p, 'WEBP', quality=90, method=6); r['normal'] = os.path.getsize(p)
        # orm
        orm = np.asarray(load(s, 'orm'), np.float64) / 255
        if orm.shape[0] % N:
            orm = np.asarray(load(s, 'orm').resize((N * 2, N * 2), Image.LANCZOS), np.float64) / 255
        o5 = box(orm, N)
        ln = np.clip(ln, 1e-3, 1)
        var = (1 - ln) / ln                               # Toksvig: the lost normal variance
        rough = np.sqrt(np.clip(o5[..., 1] ** 2 + 0.5 * var, 0, 1))
        o5[..., 1] = rough; o5[..., 2] = 0
        p = os.path.join(OUT, f'{s}_orm_512.webp')
        Image.fromarray((np.clip(o5, 0, 1) * 255 + 0.5).astype(np.uint8)).save(p, 'WEBP', quality=86, method=6); r['orm'] = os.path.getsize(p)
        out[s] = r
        print(s, r, flush=True)
    return out


if __name__ == '__main__':
    o = main(sys.argv[1:] or SETS)
    print('total KB', round(sum(sum(v.values()) for v in o.values()) / 1024, 1))
