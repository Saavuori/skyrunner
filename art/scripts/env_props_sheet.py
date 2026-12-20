# Sky Runner props: join the review tiles (env_props_render.py tiles) into one contact sheet per family,
# docs/art/props/props_<family>.jpg, each tile labelled with the model's name and triangles per LOD. Plain Python (Pillow):
#   python art/scripts/env_props_sheet.py [tiles dir]
import os, sys, json
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))


def main(tiles=None, cols=4, tw=480, th=300):
    tiles = tiles or os.path.join(os.environ.get('PROPS_WORK') or os.path.join(os.environ.get('TEMP', '.'), 'skyrunner_props'), 'tiles')
    meta = json.load(open(os.path.join(tiles, 'meta.json')))
    try:
        f = ImageFont.truetype('arial.ttf', 15); fs = ImageFont.truetype('arial.ttf', 12)
    except OSError:
        f = fs = ImageFont.load_default()
    out = []
    for fam in sorted({m['family'] for m in meta.values()}):
        ids = [i for i in meta if meta[i]['family'] == fam and os.path.exists(os.path.join(tiles, i + '.png'))]
        lab = 40
        rows = (len(ids) + cols - 1) // cols
        sheet = Image.new('RGB', (cols * tw, rows * (th + lab)), (24, 26, 28))
        d = ImageDraw.Draw(sheet)
        for k, i in enumerate(ids):
            x = (k % cols) * tw; y = (k // cols) * (th + lab)
            sheet.paste(Image.open(os.path.join(tiles, i + '.png')).convert('RGB').resize((tw, th), Image.LANCZOS), (x, y + lab))
            m = meta[i]
            t = '  |  '.join(f'LOD{j} {v}' for j, v in enumerate(m['tris']))
            d.text((x + 6, y + 4), f'{i}    {t} tris', fill=(235, 235, 235), font=f)
            d.text((x + 6, y + 23), ('scale: 1.75 m figure' if m['big'] else 'scale: 10 cm ruler') + '   ' + m['what'][:52], fill=(160, 165, 170), font=fs)
        p = os.path.join(ROOT, 'docs', 'art', 'props', f'props_{fam}.jpg')
        os.makedirs(os.path.dirname(p), exist_ok=True)
        sheet.save(p, quality=86)
        out.append(p)
    return out


if __name__ == '__main__':
    print('\n'.join(main(sys.argv[1] if len(sys.argv) > 1 else None)))
