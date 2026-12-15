# Sky Runner VR cockpits: the graphics atlas (dial faces, cards, the attitude ball, radio faces, placards, swatches).
# Runs in system Python 3 with Pillow, NumPy and SciPy (not in Blender):
#   python art/scripts/cockpit_dials.py [runner bush twin]
# Every cell is drawn at SS x its size and filtered down, so lines and numerals stay crisp. Writes, per aircraft:
#   art/textures/cockpits_4k/instruments_<ac>.png          4096² authoring source (not in git)
#   art/export/quest/cockpits/<ac>/textures/instruments_<ac>.png       2048² base colour (sRGB)
#   art/export/quest/cockpits/<ac>/textures/instruments_<ac>_sdf.png   2048² distance field of the light markings
# The font is Inter (SIL Open Font License), from Blender's own datafiles. Layout: cockpit_spec.layout(ac).
import math, os, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
from scipy import ndimage

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import cockpit_spec as S

REPO = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SRC4K = os.path.join(REPO, 'art', 'textures', 'cockpits_4k')
FONT = r'C:/Program Files/Blender Foundation/Blender 5.3/5.3/datafiles/fonts/Inter.woff2'
SS = 3

INK = (236, 234, 226)          # the off-white of dial markings
FACE = (16, 17, 18)
COL = dict(white=(238, 238, 236), green=(38, 160, 74), yellow=(232, 190, 40), red=(214, 46, 38), blue=(40, 110, 220),
           orange=(240, 128, 20), black=(14, 14, 15), grey=(92, 95, 99), steel=(170, 172, 176), amber=(255, 170, 40),
           lcd=(18, 24, 20), bezel=(26, 27, 29))

_fonts = {}


def font(px, weight=600):
    key = (int(px), weight)
    if key not in _fonts:
        f = ImageFont.truetype(FONT, max(4, int(px)))
        try:
            f.set_variation_by_axes([min(32, max(14, px / SS / 3)), weight])
        except Exception:
            pass
        _fonts[key] = f
    return _fonts[key]


class Cell:
    """a drawing surface for one atlas rect, at SS x resolution; coordinates in mm from the cell centre (y up)"""

    def __init__(self, w, h, bg=(0, 0, 0, 0), px_mm=S.PX_MM):
        self.w, self.h = w, h
        self.k = px_mm * SS
        self.im = Image.new('RGBA', (w * SS, h * SS), bg)
        self.d = ImageDraw.Draw(self.im)

    def P(self, x, y):
        return (self.w * SS / 2 + x * self.k, self.h * SS / 2 - y * self.k)

    def polar(self, r, cw_deg):
        a = math.radians(cw_deg)
        return self.P(r * math.sin(a), r * math.cos(a))

    def circle(self, r, fill=None, outline=None, width=0.0):
        cx, cy = self.P(0, 0)
        R = r * self.k
        self.d.ellipse([cx - R, cy - R, cx + R, cy + R], fill=fill, outline=outline, width=max(1, int(width * self.k)) if outline else 0)

    def tick(self, r0, r1, cw_deg, width, col=INK):
        a = math.radians(cw_deg)
        s, c = math.sin(a), math.cos(a)
        hw = width / 2
        pts = [(r0 * s - hw * c, r0 * c + hw * s), (r1 * s - hw * c, r1 * c + hw * s), (r1 * s + hw * c, r1 * c - hw * s),
               (r0 * s + hw * c, r0 * c - hw * s)]
        self.d.polygon([self.P(*p) for p in pts], fill=col)

    def arc(self, r, width, cw0, cw1, col):
        """a band from radius r-width to r between two cw angles"""
        n = max(8, int(abs(cw1 - cw0) / 1.5))
        out = [(r * math.sin(math.radians(cw0 + (cw1 - cw0) * i / n)), r * math.cos(math.radians(cw0 + (cw1 - cw0) * i / n))) for i in range(n + 1)]
        ri = r - width
        inn = [(ri * math.sin(math.radians(cw1 - (cw1 - cw0) * i / n)), ri * math.cos(math.radians(cw1 - (cw1 - cw0) * i / n))) for i in range(n + 1)]
        self.d.polygon([self.P(*p) for p in out + inn], fill=col)

    def text(self, x, y, s, size_mm, col=INK, weight=600, anchor='mm', rot=0.0, maxw=None):
        f = font(size_mm * self.k * 1.36, weight)
        if maxw is not None:
            bb = self.d.textbbox((0, 0), s, font=f, anchor='mm')
            wmm = (bb[2] - bb[0]) / self.k
            if wmm > maxw:
                f = font(size_mm * self.k * 1.36 * maxw / wmm, weight)
        if rot == 0:
            self.d.text(self.P(x, y), s, font=f, fill=col, anchor=anchor)
            return
        # rotated text: draw on its own layer, rotate about its anchor and paste
        bb = self.d.textbbox((0, 0), s, font=f, anchor='mm')
        pad = int(size_mm * self.k)
        W = int(bb[2] - bb[0]) + 2 * pad; H = int(bb[3] - bb[1]) + 2 * pad
        lay = Image.new('RGBA', (W, H), (0, 0, 0, 0))
        ImageDraw.Draw(lay).text((W / 2, H / 2), s, font=f, fill=col, anchor='mm')
        lay = lay.rotate(-rot, resample=Image.BICUBIC, expand=True)
        cx, cy = self.P(x, y)
        self.im.alpha_composite(lay, (int(cx - lay.width / 2), int(cy - lay.height / 2)))

    def rect(self, x0, y0, x1, y1, fill=None, outline=None, width=0.0, radius=0.0):
        a = self.P(x0, y1); b = self.P(x1, y0)
        if radius > 0:
            self.d.rounded_rectangle([a, b], radius=radius * self.k, fill=fill, outline=outline,
                                     width=max(1, int(width * self.k)) if outline else 0)
        else:
            self.d.rectangle([a, b], fill=fill, outline=outline, width=max(1, int(width * self.k)) if outline else 0)

    def poly(self, pts, fill):
        self.d.polygon([self.P(*p) for p in pts], fill=fill)

    def done(self):
        return self.im.resize((self.w, self.h), Image.LANCZOS)


def face_bg(c, R):
    """a matte black face with a faint radial sheen and grain"""
    c.circle(R + 3, fill=COL['bezel'] + (255,))
    c.circle(R, fill=FACE + (255,))


def scale(c, R, kind, part, v0, v1, minor, major, label_every=None, fmt=str, lab_r=0.66, size=0.13, inner=0.80):
    v = v0
    i = 0
    eps = 1e-6
    while v <= v1 + eps:
        a = S.cw(kind, part, v)
        is_major = abs((v - v0) / major - round((v - v0) / major)) < 1e-6
        c.tick(R * (inner if is_major else inner + 0.07), R * 0.95, a, R * (0.035 if is_major else 0.018))
        if label_every and abs((v - v0) / label_every - round((v - v0) / label_every)) < 1e-6:
            c.text(lab_r * R * math.sin(math.radians(a)), lab_r * R * math.cos(math.radians(a)), fmt(v), R * size)
        v += minor
        i += 1


# ---------------------------------------------------------------- dial faces
def dial(ac, kind, px):
    d = S.GAUGES[kind]['size']
    R = d / 2
    c = Cell(px, px)
    face_bg(c, R)
    if kind == 'ASI':
        A = S.ASI_ARCS[ac]
        for key in ('white', 'green', 'yellow'):
            a, b = A[key]
            r = R * 0.95 if key != 'white' else R * 0.86
            c.arc(r, R * (0.07 if key != 'white' else 0.05), S.cw('ASI', 'needle', a), S.cw('ASI', 'needle', b), COL[key])
        c.tick(R * 0.80, R * 0.97, S.cw('ASI', 'needle', A['red']), R * 0.045, COL['red'])
        if 'blue' in A:
            c.tick(R * 0.80, R * 0.97, S.cw('ASI', 'needle', A['blue']), R * 0.04, COL['blue'])
            c.tick(R * 0.80, R * 0.97, S.cw('ASI', 'needle', A['redlow']), R * 0.04, COL['red'])
        scale(c, R, 'ASI', 'needle', 0, 160, 5, 10, 20, lambda v: str(int(v)), lab_r=0.62, size=0.15)
        c.text(0, R * 0.28, 'AIRSPEED', R * 0.075, weight=500)
        c.text(0, -R * 0.32, 'KNOTS', R * 0.095)
    elif kind == 'ALT':
        for i in range(50):
            a = i * 7.2
            maj = i % 5 == 0
            c.tick(R * (0.80 if maj else 0.87), R * 0.95, a, R * (0.035 if maj else 0.018))
            if maj:
                c.text(0.66 * R * math.sin(math.radians(a)), 0.66 * R * math.cos(math.radians(a)), str(i // 5), R * 0.17)
        # the baro window (right) and the 10,000 ft flag window (left)
        c.rect(R * 0.30, -R * 0.09, R * 0.62, R * 0.09, fill=(8, 8, 8, 255), outline=(60, 60, 60, 255), width=R * 0.012)
        c.text(R * 0.46, 0, '1013', R * 0.11, col=(230, 230, 225), weight=500)
        c.text(R * 0.46, -R * 0.16, 'hPa', R * 0.06, weight=500)
        c.text(0, R * 0.30, 'ALT', R * 0.10)
        c.text(0, -R * 0.30, '100 FEET', R * 0.075, weight=500)
        for k in range(12):      # the low-altitude stripes in the 10,000 ft window
            x0 = -R * 0.62 + k * R * 0.03
            c.poly([(x0, -R * 0.07), (x0 + R * 0.015, -R * 0.07), (x0 + R * 0.045, R * 0.07), (x0 + R * 0.03, R * 0.07)],
                   COL['white'] if k % 2 else (20, 20, 20))
        c.rect(-R * 0.63, -R * 0.08, -R * 0.29, R * 0.08, outline=(60, 60, 60, 255), width=R * 0.012)
    elif kind == 'VSI':
        for v in range(-2000, 2001, 100):
            a = S.cw('VSI', 'needle', v)
            maj = v % 500 == 0
            c.tick(R * (0.80 if maj else 0.88), R * 0.95, a, R * (0.035 if maj else 0.018))
            if v % 500 == 0:
                lab = '0' if v == 0 else ('%g' % (abs(v) / 1000))
                c.text(0.66 * R * math.sin(math.radians(a)), 0.66 * R * math.cos(math.radians(a)), lab, R * 0.15)
        c.text(-R * 0.05, R * 0.30, 'UP', R * 0.09)
        c.text(-R * 0.05, -R * 0.30, 'DN', R * 0.09)
        c.text(R * 0.25, 0, 'VERTICAL SPEED', R * 0.055, weight=500)
        c.text(R * 0.25, -R * 0.10, '1000 FT/MIN', R * 0.06, weight=500)
    elif kind == 'TACH':
        a0, a1 = S.cw('TACH', 'needle', 2100), S.cw('TACH', 'needle', 2700)
        c.arc(R * 0.95, R * 0.07, a0, a1, COL['green'])
        c.tick(R * 0.80, R * 0.97, S.cw('TACH', 'needle', 2700), R * 0.045, COL['red'])
        scale(c, R, 'TACH', 'needle', 0, 3000, 100, 500, 500, lambda v: str(int(v // 100)), lab_r=0.63, size=0.16)
        c.text(0, R * 0.30, 'RPM', R * 0.11)
        c.text(0, R * 0.16, 'x100', R * 0.07, weight=500)
        # engine hour meter
        c.rect(-R * 0.30, -R * 0.33, R * 0.30, -R * 0.19, fill=(8, 8, 8, 255), outline=(70, 70, 70, 255), width=R * 0.01)
        hrs = {'runner': '0412.7', 'bush': '3866.2', 'twin': '1290.4'}[ac]
        for i, ch in enumerate(hrs.replace('.', '')):
            x = -R * 0.25 + i * R * 0.1
            if i == 4:
                c.rect(x - R * 0.045, -R * 0.32, x + R * 0.045, -R * 0.20, fill=(230, 230, 225, 255))
                c.text(x, -R * 0.26, ch, R * 0.09, col=(10, 10, 10))
            else:
                c.text(x, -R * 0.26, ch, R * 0.09, col=(230, 230, 225))
        c.text(0, -R * 0.40, 'HOURS', R * 0.05, weight=500)
    elif kind == 'TC':
        c.text(0, R * 0.55, 'TURN COORDINATOR', R * 0.07, weight=500)
        # the wing-level and standard-rate marks
        for cwd in (-90, 90, -110, 110):
            c.tick(R * 0.72, R * 0.93, cwd, R * 0.04)
        c.text(-R * 0.70, -R * 0.42, 'L', R * 0.13)
        c.text(R * 0.70, -R * 0.42, 'R', R * 0.13)
        c.text(0, -R * 0.78, '2 MIN', R * 0.07, weight=500)
        c.text(0, -R * 0.66, 'NO PITCH INFORMATION', R * 0.045, weight=500)
        # the inclinometer tube: a curved glass band whose arc centre is the ball's pivot (cockpit_build TC_BALL)
        cy, rr, half = TC_BALL['cy'], TC_BALL['r'], TC_BALL['half']
        pts_o = []; pts_i = []
        for i in range(41):
            a = math.radians(-half + 2 * half * i / 40)
            pts_o.append((R * (rr + 0.075) * math.sin(a), R * (cy - (rr + 0.075) * math.cos(a))))
            pts_i.append((R * (rr - 0.075) * math.sin(a), R * (cy - (rr - 0.075) * math.cos(a))))
        c.poly(pts_o + pts_i[::-1], (205, 200, 180, 255))
        for s in (-1, 1):
            a = math.radians(s * 4.6)
            x0, y0 = R * (rr - 0.08) * math.sin(a), R * (cy - (rr - 0.08) * math.cos(a))
            x1, y1 = R * (rr + 0.08) * math.sin(a), R * (cy - (rr + 0.08) * math.cos(a))
            w = R * 0.02
            c.poly([(x0 - w, y0), (x0 + w, y0), (x1 + w, y1), (x1 - w, y1)], (10, 10, 10, 255))
    elif kind == 'AI':
        # a fixed ring: the bank scale round a hole (the ball shows through r < 0.74 R)
        c.circle(R, fill=(32, 34, 36, 255))
        for b, ln, w in [(0, 0.16, 0), (10, 0.08, 0.02), (20, 0.08, 0.02), (30, 0.15, 0.03), (60, 0.15, 0.03), (90, 0.12, 0.03)]:
            for s in ((1,) if b == 0 else (-1, 1)):
                if b == 0:
                    c.poly([(0, R * 0.78), (-R * 0.07, R * 0.95), (R * 0.07, R * 0.95)], INK)
                else:
                    c.tick(R * (0.93 - ln), R * 0.95, s * b, R * w)
        for s in (-1, 1):
            a = math.radians(s * 45)
            p = (0.86 * R * math.sin(a), 0.86 * R * math.cos(a))
            c.poly([(p[0] + R * 0.035 * math.sin(a + 2.6), p[1] + R * 0.035 * math.cos(a + 2.6)),
                    (p[0] + R * 0.035 * math.sin(a - 2.6), p[1] + R * 0.035 * math.cos(a - 2.6)),
                    (p[0] + R * 0.06 * math.sin(a), p[1] + R * 0.06 * math.cos(a))], INK)
        c.circle(R * 0.74, fill=(0, 0, 0, 255))
    elif kind == 'HI':
        # the fixed face behind the card: 45-degree marks on the rim
        for a in range(0, 360, 45):
            if a == 0:
                c.poly([(0, R * 0.88), (-R * 0.05, R * 0.98), (R * 0.05, R * 0.98)], COL['orange'])
            else:
                c.tick(R * 0.89, R * 0.98, a, R * 0.035)
        
    elif kind in ('OILT', 'OILP', 'CHT', 'FUEL', 'AMM', 'FLAP', 'TRIM'):
        small(c, R, ac, kind)
    elif kind == 'CLOCK':
        for i in range(60):
            maj = i % 5 == 0
            c.tick(R * (0.80 if maj else 0.88), R * 0.95, i * 6, R * (0.04 if maj else 0.018))
            if maj:
                n = 12 if i == 0 else i // 5
                c.text(0.66 * R * math.sin(math.radians(i * 6)), 0.66 * R * math.cos(math.radians(i * 6)), str(n), R * 0.16)
        c.text(0, -R * 0.33, 'CLOCK', R * 0.07, weight=500)
    return c.done()


TC_BALL = dict(cy=-0.12, r=0.40, half=16.0)      # in units of the dial radius: arc centre y, arc radius, half sweep deg


def small(c, R, ac, kind):
    p = 'needle'
    lab = lambda v: '%g' % v
    if kind == 'OILT':
        c.arc(R * 0.95, R * 0.09, S.cw(kind, p, 60), S.cw(kind, p, 118), COL['green'])
        c.tick(R * 0.78, R * 0.97, S.cw(kind, p, 118), R * 0.05, COL['red'])
        scale(c, R, kind, p, 30, 150, 10, 30, 30, lab, lab_r=0.60, size=0.17)
        c.text(0, -R * 0.38, 'OIL °C', R * 0.13)
    elif kind == 'OILP':
        c.arc(R * 0.95, R * 0.09, S.cw(kind, p, 30), S.cw(kind, p, 90), COL['green'])
        for v in (25, 100):
            c.tick(R * 0.78, R * 0.97, S.cw(kind, p, v), R * 0.05, COL['red'])
        scale(c, R, kind, p, 0, 100, 10, 50, 50, lab, lab_r=0.60, size=0.17)
        c.text(0, -R * 0.38, 'OIL PSI', R * 0.13)
    elif kind == 'CHT':
        c.arc(R * 0.95, R * 0.09, S.cw(kind, p, 120), S.cw(kind, p, 232), COL['green'])
        c.arc(R * 0.95, R * 0.09, S.cw(kind, p, 232), S.cw(kind, p, 245), COL['yellow'])
        c.arc(R * 0.95, R * 0.09, S.cw(kind, p, 245), S.cw(kind, p, 280), COL['red'])
        c.tick(R * 0.74, R * 0.97, S.cw(kind, p, 245), R * 0.05, COL['red'])
        scale(c, R, kind, p, 50, 280, 10, 50, 50, lab, lab_r=0.58, size=0.15)
        c.text(0, -R * 0.38, 'CHT °C', R * 0.13)
    elif kind == 'FUEL':
        c.arc(R * 0.95, R * 0.09, S.cw(kind, p, 0), S.cw(kind, p, 0.12), COL['red'])
        for i in range(9):
            v = i / 8
            maj = i % 2 == 0
            c.tick(R * (0.76 if maj else 0.85), R * 0.95, S.cw(kind, p, v), R * (0.05 if maj else 0.025))
        for v, t in ((0, 'E'), (0.5, '½'), (1, 'F')):
            a = math.radians(S.cw(kind, p, v))
            c.text(0.58 * R * math.sin(a), 0.58 * R * math.cos(a), t, R * 0.2)
        c.text(0, -R * 0.36, 'FUEL', R * 0.13)
    elif kind == 'AMM':
        scale(c, R, kind, p, -60, 60, 10, 30, 30, lambda v: '%+d' % v if v else '0', lab_r=0.60, size=0.15)
        c.text(0, -R * 0.38, 'AMPS', R * 0.13)
    elif kind == 'FLAP':
        for v, t in ((0, 'UP'), (10, '10°'), (20, '20°'), (30, '30°')):
            a = S.cw(kind, p, v)
            c.tick(R * 0.80, R * 0.95, a, R * 0.05)
            c.text(0.60 * R * math.sin(math.radians(a)), 0.60 * R * math.cos(math.radians(a)), t, R * 0.15)
        for v in (5, 15, 25):
            c.tick(R * 0.87, R * 0.95, S.cw(kind, p, v), R * 0.025)
        c.text(0, -R * 0.38, 'FLAPS', R * 0.13)
    elif kind == 'TRIM':
        c.arc(R * 0.95, R * 0.09, S.cw(kind, p, -0.04), S.cw(kind, p, 0.04), COL['green'])
        for i in range(9):
            v = -0.5 + 0.1 * i
            c.tick(R * (0.80 if i % 2 == 1 else 0.87), R * 0.95, S.cw(kind, p, v), R * 0.03)
        for v, t in ((-0.5, 'DN'), (0.0, 'T/O'), (0.3, 'UP')):
            a = S.cw(kind, p, v)
            c.text(0.58 * R * math.sin(math.radians(a)), 0.58 * R * math.cos(math.radians(a)), t, R * 0.15)
        c.text(0, -R * 0.38, 'TRIM', R * 0.13)


def card_HI(px):
    d = S.GAUGES['HI']['size']
    R = d / 2
    c = Cell(px, px)
    rc = R * 0.86
    c.circle(rc, fill=(20, 21, 23, 255))
    for i in range(72):
        a = i * 5
        maj = i % 2 == 0
        c.tick(rc * (0.84 if maj else 0.90), rc * 0.985, a, rc * (0.03 if maj else 0.016))
    names = {0: 'N', 90: 'E', 180: 'S', 270: 'W'}
    for a in range(0, 360, 30):
        t = names.get(a, str(a // 10))
        c.text(0.68 * rc * math.sin(math.radians(a)), 0.68 * rc * math.cos(math.radians(a)), t, rc * (0.17 if a in names else 0.14), rot=a)
    return c.done()


def ball_AI(w, h):
    """equirectangular attitude ball: u = longitude (front at u = 0.5), v = latitude (pitch); sky up"""
    im = Image.new('RGBA', (w * SS, h * SS))
    W, H = w * SS, h * SS
    a = np.zeros((H, W, 4), np.uint8)
    lat = (0.5 - (np.arange(H) + 0.5) / H) * 180.0
    sky = np.array([38, 112, 196]); sky_hi = np.array([20, 70, 150])
    gnd = np.array([118, 72, 38]); gnd_lo = np.array([78, 46, 24])
    for i, la in enumerate(lat):
        if la >= 0:
            t = min(1, la / 60)
            col = sky * (1 - t) + sky_hi * t
        else:
            t = min(1, -la / 60)
            col = gnd * (1 - t) + gnd_lo * t
        a[i, :, :3] = col
    a[..., 3] = 255
    im = Image.fromarray(a)
    d = ImageDraw.Draw(im)
    py = lambda la: (0.5 - la / 180.0) * H
    lw = max(2, int(H * 0.004))
    d.rectangle([0, py(0) - lw, W, py(0) + lw], fill=(245, 245, 245))
    fnt = font(H * 0.035, 650)
    for la in (-30, -20, -15, -10, -5, 5, 10, 15, 20, 30):
        half_deg = {5: 8, 10: 16, 15: 8, 20: 22, 30: 26}[abs(la)] / math.cos(math.radians(la))
        x0 = (0.5 - half_deg / 360) * W; x1 = (0.5 + half_deg / 360) * W
        y = py(la)
        d.rectangle([x0, y - lw * 0.6, x1, y + lw * 0.6], fill=(245, 245, 245))
        if abs(la) in (10, 20, 30):
            for x in (x0 - H * 0.03, x1 + H * 0.03):
                d.text((x, y), str(abs(la)), font=fnt, fill=(245, 245, 245), anchor='mm')
    # sky-pointer marks are on the roll ring; ground lines converging to the front
    for k in (-1, 1):
        for la in (-10, -20, -30):
            pass
    return im.resize((w, h), Image.LANCZOS)


def compass_band(w, h):
    """the wet compass card band: u runs round the card. At heading 0 the pilot sees u = 0.5 (local +Z game, aft);
    a label for heading H sits at card direction (-sin H, cos H) in the game xz plane (see cockpit_build.compass)."""
    c = Cell(w, h, bg=(232, 228, 214, 255), px_mm=1.0)
    # in this cell x is in px from the centre; the card circumference maps to w px
    W = w
    def xpos(hd):
        # angle round the card from the aft point, positive towards -X: u = 0.5 + phi/360, phi = H
        u = 0.5 + hd / 360.0
        return ((u % 1.0) - 0.5) * W
    for hd in range(0, 360, 5):
        maj = hd % 10 == 0
        x = xpos(hd)
        for xx in (x, x - W, x + W):
            c.rect(xx - (1.5 if maj else 1.0), h * 0.5 - (h * 0.30 if maj else h * 0.20), xx + (1.5 if maj else 1.0), h * 0.5,
                   fill=(20, 20, 20, 255))
    names = {0: 'N', 90: 'E', 180: 'S', 270: 'W'}
    for hd in range(0, 360, 30):
        t = names.get(hd, str(hd // 10))
        x = xpos(hd)
        for xx in (x, x - W, x + W):
            c.text(xx, -h * 0.12, t, h * (0.42 if hd in names else 0.34), col=(18, 18, 18))
    return c.done()


# ---------------------------------------------------------------- radios
def seven(c, x, y, s, h, col, dim=None):
    """LCD readout: x is the right edge, h the digit height (mm); a faint glow under the digits"""
    glow = Image.new('RGBA', c.im.size, (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    f = font(h * c.k * 1.36, 500)
    gd.text(c.P(x, y), s, font=f, fill=col[:3] + (150,), anchor='rm')
    glow = glow.filter(ImageFilter.GaussianBlur(h * c.k * 0.12))
    c.im.alpha_composite(glow)
    c.d = ImageDraw.Draw(c.im)
    c.d.text(c.P(x, y), s, font=f, fill=col, anchor='rm')


def _seven_unused(c, x, y, s, h, col, dim=(40, 50, 44)):
    """seven-segment digits: s like '118.500'; x is the right edge"""
    segs = {'0': 'abcdef', '1': 'bc', '2': 'abged', '3': 'abgcd', '4': 'fgbc', '5': 'afgcd', '6': 'afgedc', '7': 'abc',
            '8': 'abcdefg', '9': 'abcdfg', ' ': ''}
    w = h * 0.52; t = h * 0.12; sk = 0.08 * h
    chars = list(s)
    cx = x
    for ch in reversed(chars):
        if ch == '.':
            c.rect(cx - t * 1.2, y - h / 2, cx - t * 0.2, y - h / 2 + t, fill=col)
            cx -= t * 1.6
            continue
        on = segs.get(ch, '')
        x0 = cx - w; ym = y
        def seg(nm, colr):
            k = lambda yy: sk * (yy - (y - h / 2)) / h
            if nm == 'a': pts = [(x0 + t, y + h / 2), (cx - t, y + h / 2), (cx - 2 * t, y + h / 2 - t), (x0 + 2 * t, y + h / 2 - t)]
            if nm == 'd': pts = [(x0 + 2 * t, y - h / 2 + t), (cx - 2 * t, y - h / 2 + t), (cx - t, y - h / 2), (x0 + t, y - h / 2)]
            if nm == 'g': pts = [(x0 + t, ym), (x0 + 2 * t, ym + t / 2), (cx - 2 * t, ym + t / 2), (cx - t, ym), (cx - 2 * t, ym - t / 2), (x0 + 2 * t, ym - t / 2)]
            if nm == 'f': pts = [(x0, y + h / 2 - t), (x0 + t, y + h / 2 - 2 * t), (x0 + t, ym + t), (x0, ym + t / 2)]
            if nm == 'e': pts = [(x0, ym - t / 2), (x0 + t, ym - t), (x0 + t, y - h / 2 + 2 * t), (x0, y - h / 2 + t)]
            if nm == 'b': pts = [(cx, y + h / 2 - t), (cx, ym + t / 2), (cx - t, ym + t), (cx - t, y + h / 2 - 2 * t)]
            if nm == 'c': pts = [(cx, ym - t / 2), (cx, y - h / 2 + t), (cx - t, y - h / 2 + 2 * t), (cx - t, ym - t)]
            c.poly([(px + k(py), py) for px, py in pts], colr)
        for nm in 'abcdefg':
            seg(nm, col if nm in on else dim)
        cx -= w + t * 1.5


def radio(ac, rid, w, h):
    c = Cell(w, h, bg=(30, 31, 33, 255))
    Wm, Hm = w / S.PX_MM, h / S.PX_MM
    # brushed face: fine horizontal grain
    g = np.random.default_rng(7).normal(0, 1, (h * SS, 1)).repeat(w * SS, 1)
    g = ndimage.gaussian_filter1d(g, 2, axis=0)
    base = np.array(c.im).astype(np.float32)
    base[..., :3] += g[..., None] * 2.2
    c.im = Image.fromarray(np.clip(base, 0, 255).astype(np.uint8)); c.d = ImageDraw.Draw(c.im)
    c.rect(-Wm / 2 + 0.4, -Hm / 2 + 0.4, Wm / 2 - 0.4, Hm / 2 - 0.4, outline=(58, 60, 63, 255), width=0.5)
    amber = (255, 168, 40, 255); green = (110, 255, 140, 255)
    if rid.startswith('COMNAV'):
        n = rid[-1]
        com = {'1': ('118.500', '121.500'), '2': ('122.800', '119.100')}[n]
        nav = {'1': ('113.90', '110.50'), '2': ('115.20', '109.30')}[n]
        for k, (lab, (act, stb)) in enumerate((('COM', com), ('NAV', nav))):
            x0 = (-56, -2)[k]
            c.rect(x0 - 2, -9, x0 + 50, 12, fill=(12, 18, 14, 255), outline=(5, 5, 5, 255), width=0.8, radius=1.5)
            seven(c, x0 + 30, 1.5, act, 5.0, green if k == 1 else amber)
            seven(c, x0 + 49, 1.5, stb, 3.4, green if k == 1 else amber)
            c.text(x0 + 1, 15.5, f'{lab} {n}', 2.6, weight=600, anchor='lm')
            c.text(x0 + 24, -12.5, 'USE   STBY', 2.0, weight=500)
            c.rect(x0 + 19, -21, x0 + 29, -16, fill=(52, 54, 57, 255), radius=0.8)
        for x, t in ((-70, 'SQ'), (64, 'IDENT')):
            c.text(x, 17.4, 'PULL', 2.0, weight=500)
            c.text(x, 14.6, t, 2.0, weight=500)
    elif rid == 'XPDR':
        c.rect(-38, -8, 26, 9, fill=(12, 18, 14, 255), outline=(5, 5, 5, 255), width=0.8, radius=1.5)
        seven(c, 4, 0.5, '7000', 7.5, amber)
        c.text(15, 4.0, 'ALT', 2.8, col=amber, weight=700)
        c.text(15, -3.0, 'FL015', 2.2, col=amber, weight=600)
        c.text(-Wm / 2 + 6, 14, 'XPDR', 2.8, weight=700, anchor='lm')
        for (x, y), t in zip(S.RADIO_PARTS['XPDR']['buttons'][:4], ['IDENT', 'VFR', 'FUNC', 'CLR']):
            c.rect(x - 5.5, y - 2.5, x + 5.5, y + 2.5, fill=(52, 54, 57, 255), radius=0.8)
            c.text(x, y, t, 1.9, weight=600)
        for i, (x, y) in enumerate(S.RADIO_PARTS['XPDR']['buttons'][4:]):
            c.rect(x - 3.5, y - 2.5, x + 3.5, y + 2.5, fill=(52, 54, 57, 255), radius=0.8)
            c.text(x, y, str(i), 2.6, weight=600)
        c.text(64, -13.5, 'OFF SBY ON ALT', 1.8, weight=500, maxw=24)
    elif rid == 'AUDIO':
        labs = ['COM1', 'COM2', 'COM3', 'NAV1', 'NAV2', 'MKR', 'DME', 'ADF', 'SPKR', 'PA']
        for i, t in enumerate(labs):
            x = -Wm / 2 + 14 + i * 12.6
            c.rect(x - 5, -2, x + 5, 6, fill=(52, 54, 57, 255), radius=0.8)
            c.text(x, 2, t, 1.9, weight=600)
            c.rect(x - 2.4, 7.3, x + 2.4, 8.4, fill=(70, 210, 90, 255) if t in ('COM1', 'NAV1', 'SPKR') else (36, 40, 38, 255))
        for i, t in enumerate(['MKR  HI / LO', 'TEST', 'ICS  VOL']):
            c.text(-Wm / 2 + 20 + i * 44, -11, t, 2.1, weight=500)
        for i, col in enumerate([(70, 140, 255), (255, 180, 40), (240, 240, 240)]):
            x = Wm / 2 - 30 + i * 6
            c.circle_at = None
            c.rect(x - 1.8, -12.5, x + 1.8, -9.0, fill=(30, 30, 30, 255), outline=col + (255,), width=0.5, radius=1.6)
        c.text(Wm / 2 - 24, -14.5, 'O    M    I', 1.8, weight=600)
    return c.done()


# ---------------------------------------------------------------- placards
def placard(ac, name, w, h, kind, lines):
    Wm, Hm = w / S.PX_MM, h / S.PX_MM
    if kind == 'tape':
        c = Cell(w, h, bg=(214, 202, 170, 255))
        rng = np.random.default_rng(len(name))
        a = np.array(c.im).astype(np.float32)
        n = ndimage.gaussian_filter(rng.normal(0, 1, a.shape[:2]), 6)
        a[..., :3] += n[..., None] * 40
        c.im = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)); c.d = ImageDraw.Draw(c.im)
        c.text(0, 0, lines[0], Hm * 0.42, col=(28, 30, 70), weight=800, rot=-1.5, maxw=Wm - 4)
        return c.done()
    if kind == 'devcard':
        c = Cell(w, h, bg=(238, 236, 228, 255))
        c.rect(-Wm / 2 + 0.6, -Hm / 2 + 0.6, Wm / 2 - 0.6, Hm / 2 - 0.6, outline=(30, 30, 30, 255), width=0.35)
        c.text(0, Hm / 2 - 2.5, 'COMPASS CORRECTION', 2.1, col=(20, 20, 20), weight=700)
        rows = [lines[0:7], lines[7:14], lines[14:21], lines[21:28]]
        for r, row in enumerate(rows):
            y = Hm / 2 - 6.0 - r * 3.5
            for k, t in enumerate(row):
                x = -Wm / 2 + 5 + k * 8.1
                c.text(x, y, t, 1.9, col=(20, 20, 20), weight=700 if k == 0 else 500)
            c.rect(-Wm / 2 + 1, y - 2.0, Wm / 2 - 1, y - 1.85, fill=(60, 60, 60, 255))
        c.text(0, -Hm / 2 + 1.6, 'RADIOS ON', 1.6, col=(20, 20, 20), weight=500)
        return c.done()
    c = Cell(w, h, bg=(22, 23, 24, 255))
    if kind == 'plate':
        c.rect(-Wm / 2 + 0.5, -Hm / 2 + 0.5, Wm / 2 - 0.5, Hm / 2 - 0.5, outline=(150, 150, 145, 255), width=0.25, radius=0.8)
        n = len(lines)
        sz = min(Hm / (n + 0.9) * 0.82, 3.2)
        for i, t in enumerate(lines):
            c.text(0, (n - 1) / 2 * sz * 1.25 - i * sz * 1.25, t, sz, weight=600, maxw=Wm - 3)
    elif kind == 'swlabels':
        us = S.switch_us(ac)
        cu = (us[0] + us[-1]) / 2
        for nm, u in zip(lines, us):
            x = (u - cu) * 1000
            c.text(x, 0.8, nm, 2.3, weight=650, maxw=30)
            c.text(x, -3.2, 'ON', 1.5, weight=500)
    elif kind == 'cblabels':
        L = S.LAYOUT[ac]
        u0, u1 = L['breaker_u']
        cu = (u0 + u1) / 2
        vtop, vbot = L['breaker_v']
        cv = (vtop + vbot) / 2
        for nm, u, v in S.breaker_uvs(ac):
            c.text((u - cu) * 1000, (v - cv) * 1000 - 8.6, nm, 1.9, weight=650, maxw=24)
        c.text(-Wm / 2 + 4, Hm / 2 - 2.5, 'CIRCUIT BREAKERS', 1.8, weight=700, anchor='lm')
    elif kind == 'ignition':
        R = Wm / 2
        c.circle(R - 0.3, fill=(22, 23, 24, 255), outline=(150, 150, 145, 255), width=0.3)
        for t, a in zip(lines, (-90, -45, 0, 45, 90)):
            c.text(0.66 * R * math.sin(math.radians(a)), 0.66 * R * math.cos(math.radians(a)), t, 1.8, weight=700, maxw=9)
    elif kind == 'flapsw':
        c.text(0, Hm / 2 - 3, lines[0], 2.3, weight=700)
        for i, t in enumerate(lines[1:]):
            y = Hm / 2 - 9 - i * 9
            c.text(-4.5, y, t, 2.4, weight=650, anchor='rm')
            c.tick(0, 3.0, 90, 0.4) if False else c.rect(-3.8, y - 0.2, -1.6, y + 0.2, fill=INK)
    elif kind == 'fuelsel':
        R = Wm / 2
        c.circle(R - 0.3, fill=(22, 23, 24, 255), outline=(150, 150, 145, 255), width=0.4)
        c.text(0, R * 0.12, 'FUEL', 3.0, weight=700)
        angles = (-90, 0, 90, 180) if ac != 'twin' else (0, 180, 90)
        for t, a in zip(lines, angles):
            col = COL['red'] if t == 'OFF' else INK
            c.text(0.72 * R * math.sin(math.radians(a)), 0.72 * R * math.cos(math.radians(a)), t, 3.4, col=col, weight=700)
            c.tick(R * 0.86, R * 0.97, a, 1.2, col)
    return c.done()


def swatches(w, h):
    im = Image.new('RGBA', (w, h))
    d = ImageDraw.Draw(im)
    n = len(S.SWATCHES)
    for i, nm in enumerate(S.SWATCHES):
        d.rectangle([i * w / n, 0, (i + 1) * w / n, h], fill=COL[nm])
    return im


# ---------------------------------------------------------------- atlas
def build(ac):
    L = S.layout(ac)
    atlas = Image.new('RGBA', (S.ATLAS, S.ATLAS), (20, 21, 22, 255))
    pl = {('pl_' + p[0]): p for p in S.placards(ac)}
    for name, (x, y, w, h) in L.items():
        if name.startswith('dial_'):
            im = dial(ac, name[5:], w)
        elif name == 'card_HI':
            im = card_HI(w)
        elif name == 'ball_AI':
            im = ball_AI(w, h)
        elif name == 'compass':
            im = compass_band(w, h)
        elif name.startswith('radio_'):
            im = radio(ac, name[6:], w, h)
        elif name.startswith('pl_'):
            _, pw, ph, kind, lines = pl[name]
            im = placard(ac, name[3:], w, h, kind, lines)
        elif name == 'swatch':
            im = swatches(w, h)
        else:
            continue
        # bleed: extend each cell's edge colours 8 px out so mip filtering does not pull in its neighbours
        bg = Image.new('RGBA', (w + 16, h + 16))
        bg.paste(im.resize((w + 16, h + 16), Image.NEAREST), (0, 0))
        bg.paste(im, (8, 8))
        atlas.alpha_composite(bg.convert('RGBA'), (max(0, x - 8), max(0, y - 8)), (0 if x >= 8 else 8 - x, 0 if y >= 8 else 8 - y))
    rgb = atlas.convert('RGB')
    os.makedirs(SRC4K, exist_ok=True)
    p4 = os.path.join(SRC4K, f'instruments_{ac}.png')
    rgb.save(p4, optimize=True)
    out = os.path.join(REPO, 'art', 'export', 'quest', 'cockpits', ac, 'textures')
    os.makedirs(out, exist_ok=True)
    half = rgb.resize((S.ATLAS // 2, S.ATLAS // 2), Image.LANCZOS)
    half.save(os.path.join(out, f'instruments_{ac}.png'), optimize=True)
    # distance field of the light markings (luminance > 0.5): 0.5 at the edge, +/- 8 px (2K) spread
    lum = np.asarray(rgb.convert('L'), np.float32) / 255
    mask = lum > 0.55
    din = ndimage.distance_transform_edt(mask)
    dout = ndimage.distance_transform_edt(~mask)
    sd = (din - dout) / 16.0                  # 16 px at 4K = 8 px at 2K
    sdf = np.clip(0.5 + 0.5 * sd, 0, 1)
    sdf = Image.fromarray((sdf * 255).astype(np.uint8)).resize((S.ATLAS // 2, S.ATLAS // 2), Image.BILINEAR)
    sdf.save(os.path.join(out, f'instruments_{ac}_sdf.png'), optimize=True)
    dust(ac).save(os.path.join(out, 'gaugeglass_dust.png'), optimize=True)
    return p4


def dust(ac, n=512):
    """cover-glass dust and smudges (linear, 0 clean .. 1 dusty): fine specks, a haze that gathers at the rim,
    and a faint wiped arc. The Bush Runner's glass is dustier."""
    rng = np.random.default_rng({'runner': 1, 'bush': 2, 'twin': 3}[ac])
    k = {'runner': 0.6, 'bush': 1.6, 'twin': 0.4}[ac]
    y, x = (np.mgrid[0:n, 0:n] + 0.5) / n * 2 - 1
    r = np.hypot(x, y)
    haze = ndimage.gaussian_filter(rng.random((n, n)), 18)
    haze = (haze - haze.min()) / (np.ptp(haze) + 1e-9)
    a = 0.10 * k * haze + 0.25 * k * np.clip((r - 0.7) / 0.3, 0, 1) ** 2
    specks = (rng.random((n, n)) > 1 - 0.0010 * k).astype(np.float32)
    a += ndimage.gaussian_filter(specks, 0.7) * 1.2
    th = np.arctan2(y, x)
    wipe = np.exp(-((r - 0.55) / 0.05) ** 2) * (0.5 + 0.5 * np.sin(th * 3 + 1.0)) * 0.12 * k
    a += wipe
    return Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8))


if __name__ == '__main__':
    acs = sys.argv[1:] or ['runner', 'bush', 'twin']
    for ac in acs:
        print(build(ac))
