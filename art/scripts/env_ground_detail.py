# Sky Runner environment: the streamed ground's detail textures (world step 5a-4), from the tileable ground sets.
#   python art/scripts/env_ground_detail.py
# The generated world's tiles carry no splat maps: their colour comes from the biome, per vertex (world/biome.js), and
# near the ground eight detail layers (src/data/biomes.js LAYERS, in that order) modulate it by their weights. Each
# layer is its set's brightness about its own mean (0.5 = the mean, 0.25 half as bright, 0.75 half again), so the
# vertex colour stays the colour seen from the air and the set adds only its grain. Four layers to a picture, one per
# channel: biome_detail_a.webp (layers 0-3) and biome_detail_b.webp (4-7), 512 px, lossless; and 256 px versions
# (_512 in their ids, for the Balanced tier, whose ground textures are the 512 ones). Resampled wrap-around, so they
# tile; the sets' different repeat sizes are not kept (every layer repeats DETAIL.repeat times a lattice cell).
import os, sys
import numpy as np
from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
TEX = os.path.join(ROOT, 'assets', 'env', 'textures')
LAYERS = ['tropical_grass', 'meadow_grass', 'forest_floor', 'needle_moss', 'dry_earth', 'desert_sand', 'granite_rock', 'snow']
# how strongly each layer's grain shows (1 = as the set has it): the snow's soft drifts a little stronger, the rock
# and cracked earth a little softer so their cracks don't read as a grid from low passes, the moss's lichen too
GAIN = {'tropical_grass': 1.0, 'meadow_grass': 1.0, 'forest_floor': 1.0, 'needle_moss': 0.6, 'dry_earth': 0.85,
        'desert_sand': 1.0, 'granite_rock': 0.85, 'snow': 1.6}


def wrap_resize(im, n):
    w = im.width
    big = Image.new(im.mode, (w * 3, w * 3))
    for i in range(3):
        for j in range(3):
            big.paste(im, (i * w, j * w))
    return big.resize((n * 3, n * 3), Image.LANCZOS).crop((n, n, 2 * n, 2 * n))


def layer(name, n):
    c = wrap_resize(Image.open(os.path.join(TEX, f'{name}_color.webp')).convert('RGB'), n)
    a = np.asarray(c, np.float64) / 255
    lin = np.where(a <= 0.04045, a / 12.92, ((a + 0.055) / 1.055) ** 2.4)
    lum = lin @ np.array([0.2126, 0.7152, 0.0722])
    f = 1 + (lum / lum.mean() - 1) * GAIN[name]
    return np.clip(0.5 * f, 0.02, 1)


def main():
    out = {}
    for n, suffix in ((512, ''), (256, '_512')):
        L = [layer(s, n) for s in LAYERS]
        for k, part in enumerate('ab'):
            px = np.stack(L[k * 4:k * 4 + 4], -1)
            img = Image.fromarray((px * 255 + 0.5).astype(np.uint8), 'RGBA')
            p = os.path.join(TEX, f'biome_detail_{part}{suffix}.webp')
            img.save(p, 'WEBP', lossless=True, exact=True, method=6)
            out[os.path.basename(p)] = os.path.getsize(p)
    return out


if __name__ == '__main__':
    print(main())
