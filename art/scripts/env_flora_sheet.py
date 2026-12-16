# Sky Runner environment: join the flora review tiles (env_flora_render.contact_sheet) into
# docs/art/flora/flora_contact_sheet.jpg: every plant of the Quest set, LOD0 and LOD1 side by side, labelled with its
# name and triangles. Plain Python (Pillow):
#   python art/scripts/env_flora_sheet.py <tiles dir>      (env_flora_render.TILES: <env_common.SCRATCH>/flora_tiles)
import os, sys, json
from PIL import Image, ImageDraw, ImageFont
sys.path.insert(0, os.path.dirname(__file__))

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))


def main(tiles, out=None, cols=4, tile=300):
    out = out or os.path.join(ROOT, 'docs', 'art', 'flora', 'flora_contact_sheet.jpg')
    meta = json.load(open(os.path.join(tiles, 'meta.json')))
    order = sorted(meta, key=lambda n: (not meta[n]['new'], ['groundcover', 'rock', 'deadwood', 'shrub', 'tree', 'palm', 'cactus'].index(meta[n]['kind']), n))
    lab = 34
    W = cols * (2 * tile + 12)
    rows = (len(order) + cols - 1) // cols
    sheet = Image.new('RGB', (W, rows * (tile + lab)), (24, 26, 28))
    d = ImageDraw.Draw(sheet)
    try:
        f = ImageFont.truetype('arial.ttf', 15)
    except OSError:
        f = ImageFont.load_default()
    for i, nm in enumerate(order):
        x = (i % cols) * (2 * tile + 12); y = (i // cols) * (tile + lab)
        for k in (0, 1):
            p = os.path.join(tiles, f'{nm}_{k}.png')
            if os.path.exists(p):
                sheet.paste(Image.open(p).convert('RGB').resize((tile, tile), Image.LANCZOS), (x + k * tile, y + lab))
        m = meta[nm]
        d.text((x + 4, y + 8), f"{nm}{'  (new)' if m['new'] else ''}   LOD0 {m['t0']}  |  LOD1 {m['t1']} tris", fill=(230, 230, 230), font=f)
    os.makedirs(os.path.dirname(out), exist_ok=True)
    sheet.save(out, quality=88)
    return out


if __name__ == '__main__':
    print(main(sys.argv[1]))
