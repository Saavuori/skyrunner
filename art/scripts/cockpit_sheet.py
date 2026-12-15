# Sky Runner VR cockpits: the contact sheet of the review renders (system Python with Pillow, not Blender):
#   python art/scripts/cockpit_sheet.py
# reads docs/art/cockpits/<ac>/<ac>_<shot>.png and writes docs/art/cockpits/contact_sheet.jpg
import os
from PIL import Image, ImageDraw, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(os.path.dirname(HERE))
DOCS = os.path.join(REPO, 'docs', 'art', 'cockpits')
FONT = 'C:/Program Files/Blender Foundation/Blender 5.3/5.3/datafiles/fonts/Inter.woff2'
AIRCRAFT = [('runner', 'Sky Runner'), ('bush', 'Bush Runner'), ('twin', 'Twin Runner')]
SHOTS = [('eye', "pilot's eye"), ('panel', 'panel close-up'), ('right', 'right seat'), ('cabin', 'cabin')]


def font(size, weight=600):
    try:
        f = ImageFont.truetype(FONT, size)
        try:
            f.set_variation_by_axes([min(32, max(14, size)), weight])
        except Exception:
            pass
        return f
    except Exception:
        return ImageFont.load_default()


def sheet(w=640, pad=14, head=34):
    h = w * 9 // 16
    shots = [s for s in SHOTS if any(os.path.exists(os.path.join(DOCS, ac, f'{ac}_{s[0]}.png')) for ac, _ in AIRCRAFT)]
    W = pad + len(shots) * (w + pad)
    H = pad + head + len(AIRCRAFT) * (h + head + pad)
    im = Image.new('RGB', (W, H), (24, 25, 27))
    d = ImageDraw.Draw(im)
    d.text((pad, pad), 'Sky Runner VR cockpits: Cycles review renders', font=font(22, 700), fill=(235, 235, 230))
    for r, (ac, title) in enumerate(AIRCRAFT):
        y = pad + head + r * (h + head + pad)
        for c, (shot, label) in enumerate(shots):
            x = pad + c * (w + pad)
            p = os.path.join(DOCS, ac, f'{ac}_{shot}.png')
            d.text((x, y + 6), f'{title}  ·  {label}', font=font(16), fill=(200, 200, 195))
            if os.path.exists(p):
                im.paste(Image.open(p).convert('RGB').resize((w, h), Image.LANCZOS), (x, y + head))
    out = os.path.join(DOCS, 'contact_sheet.jpg')
    im.save(out, quality=88)
    return out


if __name__ == '__main__':
    print(sheet())
