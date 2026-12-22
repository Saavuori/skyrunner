# Creatures, step 7: the atlases. python art/scripts/creature_atlas.py <atlas> <id> [<id> ...]
# Puts each animal's baked part in its cell: colour and normal at full size, occlusion-roughness at half. PNG for the Quest
# build (which makes its own ASTC), WebP for the web.
import sys, os, importlib
import numpy as np
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from creature_paths import BUILD, ROOT

if __name__ == '__main__':
    atlas, ids = sys.argv[1], sys.argv[2:]; q = os.path.join(ROOT, 'art', 'export', 'quest', 'creatures', 'textures'); w = os.path.join(ROOT, 'assets', 'creatures'); os.makedirs(q, exist_ok=True); os.makedirs(w, exist_ok=True)
    for k, name, fill in (('col', 'color', (96, 86, 72)), ('nrm', 'normal', (128, 128, 255)), ('orm', 'orm', (255, 200, 0))):
        im = None
        for i in ids:
            D = importlib.import_module('creature_def_' + i); W, H, x, y, cw, ch = D.CELL
            if im is None: im = Image.new('RGB', (W, H), fill)
            im.paste(Image.open(os.path.join(BUILD, f'{i}_{k}.png')).convert('RGB').resize((cw, ch)), (x, y))
        if k == 'orm': im = im.resize((W // 2, H // 2), Image.LANCZOS)
        im.save(os.path.join(q, f'{atlas}_{name}.png'), optimize=True)
        im.save(os.path.join(w, f'{atlas}_{name}.webp'), quality={'col': 84, 'nrm': 86, 'orm': 78}[k], method=6); print(atlas, name, im.size, os.path.getsize(os.path.join(w, f'{atlas}_{name}.webp')) // 1024, 'kB webp')
