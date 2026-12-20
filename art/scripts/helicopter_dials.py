# Sky Runner utility helicopter: the instruments' graphics atlas (dial faces, the heading card, the attitude ball, the
# compass drum, warning-light caps, the switch strip, placards, colour swatches). Original designs, no real panel.
# Pillow and NumPy only (Blender 5.3's Python has both; helicopter_build.py calls draw()):
#   textures/instruments.png      2048² base colour (sRGB)
# Every cell is drawn at SS x its size and filtered down. The font is Inter (SIL Open Font License), from Blender's
# own datafiles. DIALS holds each needle's value-to-angle mapping; the sidecar is written from the same numbers.
import math, os
try:
    from PIL import Image, ImageDraw, ImageFont
except ImportError:      # Blender leaves the user's site-packages off its path (pip install --user pillow puts it there)
    import site, sys
    sys.path.append(site.getusersitepackages())
    from PIL import Image, ImageDraw, ImageFont

FONT = r'C:/Program Files/Blender Foundation/Blender 5.3/5.3/datafiles/fonts/Inter.woff2'
SS = 3
SIZE = 2048
INK = (236, 234, 226)
FACE = (15, 16, 17)
COL = dict(white=(240, 240, 236), green=(40, 168, 78), yellow=(236, 192, 40), red=(220, 46, 38), amber=(250, 160, 30),
           orange=(244, 122, 24), black=(12, 12, 13), grey=(96, 99, 103), sky=(58, 132, 214), earth=(124, 78, 40))

# clockwise angle (deg from 12 o'clock, as the pilot sees it) = a0 + k * value
DIALS = {
    'ASI':  dict(title='AIRSPEED', unit='KNOTS', input='airspeed_kt', a0=20.0, k=300.0 / 130.0, min=0, max=130),
    'VSI':  dict(title='VERTICAL SPEED', unit='100 FT/MIN', input='vertical_speed_fpm', a0=-90.0, k=170.0 / 2000.0, min=-2000, max=2000),
    'RPM':  dict(title='RPM', unit='PERCENT', a0=-135.0, k=270.0 / 120.0, min=0, max=120),
    'MAP':  dict(title='MANIFOLD', unit='IN HG', input='manifold_inhg', a0=-135.0 - 10 * 10.8, k=10.8, min=10, max=35),
    'FUEL': dict(title='FUEL', unit='', input='fuel_fraction', a0=-60.0, k=120.0, min=0, max=1),
}
FACE_MM = 74.0          # the printed face's diameter (the bezel's opening is 72)
CELL = 448              # a dial face's cell: 6.05 px per mm

# name: (x, y, w, h) in pixels from the top left
RECTS = {}
for i, n in enumerate(('ASI', 'ALT', 'VSI', 'RPM')):
    RECTS[n] = (16 + i * 480, 16, CELL, CELL)
for i, n in enumerate(('MAP', 'FUEL', 'HI', 'AI_MASK')):
    RECTS[n] = (16 + i * 480, 496, CELL, CELL)
LIGHTS = [('LOW_RPM', 'LOW\nRPM', 'red'), ('OIL', 'OIL\nPRESS', 'red'), ('FUEL_LOW', 'LOW\nFUEL', 'amber'),
          ('GEN', 'GEN', 'amber'), ('GOV', 'GOV\nOFF', 'amber'), ('CLUTCH', 'CLUTCH', 'amber')]
for i, (n, _, _) in enumerate(LIGHTS):
    RECTS['L_' + n + '_off'] = (16 + i * 168, 976, 160, 96)
    RECTS['L_' + n + '_on'] = (16 + i * 168, 1080, 160, 96)
RECTS['AI_BALL'] = (1040, 976, 512, 512)
RECTS['SWITCHES'] = (16, 1192, 1008, 150)
RECTS['PLACARD_LIMITS'] = (16, 1352, 500, 136)
RECTS['PLACARD_REG'] = (524, 1352, 500, 136)
RECTS['COMPASS'] = (16, 1504, 1440, 120)
RECTS['SLIP'] = (1568, 976, 448, 96)
RECTS['PLACARD_COLL'] = (1568, 1088, 448, 120)
RECTS['PLACARD_DOOR'] = (1568, 1224, 448, 120)
RECTS['TAIL_REG'] = (16, 1640, 1024, 200)
RECTS['RADIO'] = (1056, 1640, 480, 130)
RECTS['XPDR'] = (1056, 1780, 480, 130)
RECTS['HOBBS'] = (1552, 1640, 220, 110)
RECTS['CB'] = (1552, 1760, 480, 150)
for i, n in enumerate(('white', 'orange', 'red', 'black', 'yellow', 'green', 'amber', 'grey')):
    RECTS['SW_' + n] = (1568 + i * 56, 1360, 48, 48)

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
    """a drawing surface for one rect at SS x; coordinates in mm from the centre (y up) at k px per mm"""

    def __init__(self, w, h, px_mm, bg=FACE):
        self.w, self.h = w, h
        self.k = px_mm * SS
        self.im = Image.new('RGB', (w * SS, h * SS), bg)
        self.d = ImageDraw.Draw(self.im)

    def P(self, x, y):
        return (self.w * SS / 2 + x * self.k, self.h * SS / 2 - y * self.k)

    def polar(self, r, cw):
        a = math.radians(cw)
        return self.P(r * math.sin(a), r * math.cos(a))

    def tick(self, cw, r0, r1, w=0.6, col=INK):
        self.d.line([self.polar(r0, cw), self.polar(r1, cw)], fill=col, width=max(1, int(w * self.k)))

    def arc(self, r0, r1, cw0, cw1, col):
        n = max(8, int(abs(cw1 - cw0) / 1.5))
        pts = [self.polar(r1, cw0 + (cw1 - cw0) * i / n) for i in range(n + 1)]
        pts += [self.polar(r0, cw1 + (cw0 - cw1) * i / n) for i in range(n + 1)]
        self.d.polygon(pts, fill=col)

    def text(self, x, y, s, mm, col=INK, weight=600, anchor='mm'):
        self.d.multiline_text(self.P(x, y), s, font=font(mm * self.k, weight), fill=col, anchor=anchor, align='center',
                              spacing=mm * self.k * 0.15)

    def tpolar(self, r, cw, s, mm, col=INK, weight=600):
        a = math.radians(cw)
        self.text(r * math.sin(a), r * math.cos(a), s, mm, col, weight)

    def rect(self, x0, y0, x1, y1, fill=None, outline=None, width=0.3, radius=0.0):
        a = self.P(x0, y1); b = self.P(x1, y0)
        self.d.rounded_rectangle([a, b], radius=radius * self.k, fill=fill, outline=outline, width=max(1, int(width * self.k)))

    def circle(self, x, y, r, fill=None, outline=None, width=0.3):
        cx, cy = self.P(x, y); rr = r * self.k
        self.d.ellipse([cx - rr, cy - rr, cx + rr, cy + rr], fill=fill, outline=outline, width=max(1, int(width * self.k)))

    def poly(self, pts, fill):
        self.d.polygon([self.P(*p) for p in pts], fill=fill)

    def out(self):
        return self.im.resize((self.w, self.h), Image.LANCZOS)


def dial(name):
    c = Cell(CELL, CELL, CELL / FACE_MM)
    R = FACE_MM / 2
    if name in DIALS:
        D = DIALS[name]
        cw = lambda v: D['a0'] + D['k'] * v
    if name == 'ASI':
        c.arc(R - 5.5, R - 3.2, cw(20), cw(105), COL['green'])
        c.arc(R - 5.5, R - 3.2, cw(105), cw(110), COL['yellow'])
        for v in range(0, 131, 5):
            c.tick(cw(v), R - (7.5 if v % 10 == 0 else 5.5), R - 1.2, 0.75 if v % 10 == 0 else 0.45)
        for v in range(20, 131, 20):
            c.tpolar(R - 13.5, cw(v), str(v), 6.6, weight=650)
        c.tick(cw(110), R - 9.5, R - 0.8, 1.2, COL['red'])
        c.text(0, 12.5, 'AIRSPEED', 3.6); c.text(0, -13.5, 'KNOTS', 3.4)
    elif name == 'ALT':
        for i in range(50):
            a = i * 7.2
            c.tick(a, R - (7.0 if i % 5 == 0 else 4.4), R - 1.2, 0.8 if i % 5 == 0 else 0.4)
        for i in range(10):
            c.tpolar(R - 13.0, i * 36, str(i), 8.4, weight=700)
        c.text(0, 11.5, 'ALT', 4.0); c.text(-11, -1.5, '100\nFEET', 2.7); c.text(11.5, -1.5, '1000\nFEET', 2.7)
        c.rect(-7.5, -16.5, 7.5, -10.5, fill=(34, 35, 37), outline=COL['grey'], radius=0.8)
        c.text(0, -13.5, '29.92', 4.0, weight=500)
    elif name == 'VSI':
        for v in range(-2000, 2001, 100):
            big = v % 500 == 0
            c.tick(cw(v), R - (7.0 if big else 4.6), R - 1.2, 0.8 if big else 0.4)
        for v in (500, 1000, 1500, 2000):
            for s in (1, -1):
                if v == 2000 and s == -1:
                    continue
                c.tpolar(R - 12.5, cw(s * v), str(v // 100), 6.6, weight=650)
        c.tpolar(R - 12.0, cw(0), '0', 6.6, weight=650)
        c.text(8.5, 9.5, 'UP', 3.4); c.text(8.5, -9.5, 'DN', 3.4)
        c.text(9.5, 0, 'VERTICAL\nSPEED\n100 FT/MIN', 2.6)
    elif name == 'RPM':
        c.arc(R - 5.5, R - 3.2, cw(0), cw(90), (70, 20, 18))
        c.arc(R - 5.5, R - 3.2, cw(90), cw(97), COL['yellow'])
        c.arc(R - 5.5, R - 3.2, cw(97), cw(104), COL['green'])
        c.arc(R - 5.5, R - 3.2, cw(104), cw(110), COL['yellow'])
        for v in range(0, 121, 2):
            big = v % 10 == 0
            if v < 60 and v % 10:
                continue
            c.tick(cw(v), R - (7.5 if big else 5.2), R - 1.2, 0.75 if big else 0.4)
        for v in range(0, 121, 20):
            c.tpolar(R - 13.5, cw(v), str(v), 6.0, weight=650)
        c.tick(cw(90), R - 9.5, R - 0.8, 1.2, COL['red']); c.tick(cw(110), R - 9.5, R - 0.8, 1.2, COL['red'])
        c.text(0, 13.0, 'RPM %', 3.8)
        c.text(-6.5, -12.5, 'E', 5.0, COL['white'], 700); c.text(6.5, -12.5, 'R', 5.0, COL['amber'], 700)
        c.text(0, -19.5, 'ENGINE · ROTOR', 2.6)
    elif name == 'MAP':
        c.arc(R - 5.5, R - 3.2, cw(15), cw(26), COL['green'])
        c.arc(R - 5.5, R - 3.2, cw(26), cw(29), COL['yellow'])
        for v2 in range(20, 71):
            v = v2 / 2
            big = v2 % 10 == 0
            c.tick(cw(v), R - (7.5 if big else (5.8 if v2 % 2 == 0 else 4.4)), R - 1.2, 0.75 if big else 0.4)
        for v in range(10, 36, 5):
            c.tpolar(R - 13.5, cw(v), str(v), 6.4, weight=650)
        c.tick(cw(29), R - 9.5, R - 0.8, 1.2, COL['red'])
        c.text(0, 12.5, 'MANIFOLD\nPRESS', 3.2); c.text(0, -14.5, 'IN HG', 3.4)
    elif name == 'FUEL':
        c.arc(R - 5.5, R - 3.2, cw(0), cw(0.125), COL['red'])
        c.arc(R - 5.0, R - 3.6, cw(0.125), cw(1), INK)
        for i in range(9):
            v = i / 8
            c.tick(cw(v), R - (8.5 if i % 2 == 0 else 6.0), R - 1.2, 0.9 if i % 2 == 0 else 0.5)
        for v, s in ((0, 'E'), (0.5, '½'), (1, 'F')):
            c.tpolar(R - 14.5, cw(v), s, 7.6, weight=700)
        c.text(0, -9.0, 'FUEL', 5.0)
        c.text(0, -15.5, '95 L USABLE', 2.9)
        c.text(0, -21.5, 'AVGAS 100LL', 2.6, COL['amber'])
    elif name == 'HI':
        for d in range(0, 360, 5):
            c.tick(d, R - (6.5 if d % 10 == 0 else 4.0), R - 1.0, 0.7 if d % 10 == 0 else 0.4)
        for d in range(0, 360, 30):
            s = {0: 'N', 90: 'E', 180: 'S', 270: 'W'}.get(d, str(d // 10))
            # each label upright when it is at the top of the card
            t = Image.new('RGBA', (int(14 * c.k), int(12 * c.k)), (0, 0, 0, 0))
            td = ImageDraw.Draw(t)
            td.text((t.width / 2, t.height / 2), s, font=font((8.6 if len(s) == 1 else 7.4) * c.k, 700), fill=INK + (255,), anchor='mm')
            t = t.rotate(-d, resample=Image.BICUBIC, expand=True)
            x, y = c.polar(R - 12.5, d)
            c.im.paste(t, (int(x - t.width / 2), int(y - t.height / 2)), t)
    elif name == 'AI_MASK':
        # the fixed ring in front of the ball: the bank scale (on black; the ball shows through the mesh's hole)
        for d in (-60, -30, -20, -10, 0, 10, 20, 30, 60):
            big = d in (-60, -30, 0, 30, 60)
            c.tick(d, R - (8.0 if big else 5.5), R - 1.0, 0.9 if big else 0.5)
        c.poly([(-2.6, R - 1.0), (2.6, R - 1.0), (0, R - 6.0)], INK)
    return c.out()


def ai_ball():
    # an equirectangular patch: 160 deg of longitude across, latitude -80..+80 up the cell
    w, h = RECTS['AI_BALL'][2:]
    c = Cell(w, h, 1.0, COL['earth'])
    c.rect(-w / 2, 0, w / 2, h / 2, fill=COL['sky'])
    ppd = h / 160.0
    c.d.line([c.P(-w / 2, 0), c.P(w / 2, 0)], fill=INK, width=int(4 * SS))
    for p in range(-60, 61, 5):
        if p == 0:
            continue
        half = (62 if p % 10 == 0 else 30) * (0.75 if abs(p) > 30 else 1)
        c.d.line([c.P(-half, p * ppd), c.P(half, p * ppd)], fill=INK, width=int(3 * SS))
        if p % 10 == 0:
            for s in (-1, 1):
                c.text(s * (half + 26), p * ppd, str(abs(p)), 24, weight=650)
    return c.out()


def light(label, colour, on):
    w, h = 160, 96
    base = COL[colour]
    bg = base if on else tuple(int(v * 0.16 + 10) for v in base)
    c = Cell(w, h, 1.0, (10, 10, 11))
    c.rect(-w / 2 + 4, -h / 2 + 4, w / 2 - 4, h / 2 - 4, fill=bg, radius=8)
    ink = (20, 14, 8) if on else tuple(int(v * 0.55) for v in base)
    c.text(0, 0, label, 30 if '\n' in label else (28 if len(label) > 4 else 34), ink, 750)
    return c.out()


def switches():
    w, h = RECTS['SWITCHES'][2:]
    c = Cell(w, h, 1.0, (24, 25, 27))
    names = ['MASTER', 'ALT', 'FUEL\nPUMP', 'GOV', 'CLUTCH', 'NAV\nLTS', 'STROBE', 'LDG\nLT', 'PANEL\nLTS', 'RADIO']
    for i, s in enumerate(names):
        x = -w / 2 + (i + 0.5) * w / len(names)
        c.text(x, h / 2 - 30, s, 20, weight=650)
        c.text(x, -h / 2 + 15, 'OFF', 14, COL['grey'])
        c.d.line([c.P(x - w / len(names) / 2, -h / 2 + 6), c.P(x - w / len(names) / 2, h / 2 - 6)], fill=(50, 52, 55), width=SS)
    return c.out()


def placard(key):
    w, h = RECTS[key][2:]
    text = {
        'PLACARD_LIMITS': ('VNE 110 KT · ROTOR 97–104 %\nMAX MAP 29 IN · HOVER 20–25 IN\nLOW RPM HORN BELOW 95 %', 26),
        'PLACARD_REG': ('SR-H12\nSKY RUNNER HOPPER', 44),
        'PLACARD_COLL': ('COLLECTIVE  UP ▲\nTWIST GRIP  OPEN ◀', 30),
        'PLACARD_DOOR': ('DOORS OFF: VNE 90 KT\nSECURE LOOSE ITEMS', 30),
    }[key]
    c = Cell(w, h, 1.0, (212, 208, 194))
    c.rect(-w / 2 + 3, -h / 2 + 3, w / 2 - 3, h / 2 - 3, outline=(40, 40, 42), width=3, radius=8)
    c.text(0, 0, text[0], text[1], (22, 22, 24), 700)
    return c.out()


def compass():
    w, h = RECTS['COMPASS'][2:]
    c = Cell(w, h, 1.0, (14, 15, 16))
    for d in range(0, 360, 5):
        x = -w / 2 + (d + 0.5) / 360 * w if False else -w / 2 + d / 360 * w
        for xx in (x, x + w):
            tall = 34 if d % 30 == 0 else (24 if d % 10 == 0 else 14)
            c.d.line([c.P(xx, -h / 2 + 6), c.P(xx, -h / 2 + 6 + tall)], fill=INK, width=int(3 * SS))
    for d in range(0, 360, 30):
        s = {0: 'N', 90: 'E', 180: 'S', 270: 'W'}.get(d, str(d // 10))
        x = -w / 2 + d / 360 * w
        for xx in (x, x + w):
            c.text(xx, 18, s, 46, weight=700)
    return c.out()


def slip():
    w, h = RECTS['SLIP'][2:]
    c = Cell(w, h, 1.0, (16, 17, 18))
    c.rect(-w / 2 + 14, -30, w / 2 - 14, 30, fill=(206, 204, 186), radius=30)
    for x in (-46, 46):
        c.d.line([c.P(x, -30), c.P(x, 30)], fill=(20, 20, 22), width=int(5 * SS))
    return c.out()


def tail_reg():
    w, h = RECTS['TAIL_REG'][2:]
    c = Cell(w, h, 1.0, (233, 228, 212))
    c.text(0, 0, 'SR-H12', 170, (31, 93, 74), 800)
    return c.out()


def radio(key):
    w, h = RECTS[key][2:]
    c = Cell(w, h, 1.0, (20, 21, 23))
    c.rect(-w / 2 + 3, -h / 2 + 3, w / 2 - 3, h / 2 - 3, outline=(70, 72, 76), width=2, radius=6)
    c.rect(-150, -38, 150, 38, fill=(8, 14, 10), outline=(50, 52, 55), width=2, radius=4)
    if key == 'RADIO':
        c.text(-72, 4, '122.80', 44, (120, 235, 150), 600); c.text(78, 4, '118.10', 34, (70, 150, 95), 500)
        c.text(-72, -27, 'COM  ACT', 13, (70, 150, 95)); c.text(78, -27, 'STBY', 13, (70, 150, 95))
        c.text(-198, 0, 'VOL\nSQ', 16); c.text(198, 0, 'FREQ', 16)
    else:
        c.text(-60, 4, '7000', 50, (240, 170, 60), 600); c.text(80, 8, 'ALT', 26, (150, 105, 40), 600)
        c.text(80, -22, 'FL 012', 16, (150, 105, 40))
        c.text(-198, 0, 'XPDR', 16); c.text(198, 0, 'IDENT', 16)
    return c.out()


def hobbs():
    w, h = RECTS['HOBBS'][2:]
    c = Cell(w, h, 1.0, (16, 17, 18))
    c.rect(-92, -22, 92, 26, fill=(232, 230, 220), radius=3)
    c.text(0, 2, '0412.6', 40, (16, 16, 18), 700)
    c.text(0, -38, 'HOURS', 15)
    return c.out()


def breakers():
    w, h = RECTS['CB'][2:]
    c = Cell(w, h, 1.0, (24, 25, 27))
    names = ['GEN', 'BATT', 'GOV', 'CLUTCH', 'PUMP', 'LTS', 'COM', 'XPDR']
    for i, s in enumerate(names):
        x = -w / 2 + (i + 0.5) * w / 8
        c.text(x, 52, s, 17, weight=650)
        c.text(x, -58, ('5', '30', '5', '10', '10', '10', '5', '3')[i], 17, COL['grey'], 650)
    return c.out()


def uv(name, inset=0.0):
    """a rect's corners as UV (u0, v0, u1, v1), v up; inset in pixels"""
    x, y, w, h = RECTS[name]
    return ((x + inset) / SIZE, 1 - (y + h - inset) / SIZE, (x + w - inset) / SIZE, 1 - (y + inset) / SIZE)


def draw(path):
    im = Image.new('RGB', (SIZE, SIZE), (10, 10, 11))
    for n in ('ASI', 'ALT', 'VSI', 'RPM', 'MAP', 'FUEL', 'HI', 'AI_MASK'):
        im.paste(dial(n), RECTS[n][:2])
    for n, label, colour in LIGHTS:
        im.paste(light(label, colour, False), RECTS['L_' + n + '_off'][:2])
        im.paste(light(label, colour, True), RECTS['L_' + n + '_on'][:2])
    im.paste(ai_ball(), RECTS['AI_BALL'][:2])
    im.paste(switches(), RECTS['SWITCHES'][:2])
    for k in ('PLACARD_LIMITS', 'PLACARD_REG', 'PLACARD_COLL', 'PLACARD_DOOR'):
        im.paste(placard(k), RECTS[k][:2])
    im.paste(compass(), RECTS['COMPASS'][:2])
    im.paste(slip(), RECTS['SLIP'][:2])
    im.paste(tail_reg(), RECTS['TAIL_REG'][:2])
    im.paste(radio('RADIO'), RECTS['RADIO'][:2]); im.paste(radio('XPDR'), RECTS['XPDR'][:2])
    im.paste(hobbs(), RECTS['HOBBS'][:2]); im.paste(breakers(), RECTS['CB'][:2])
    d = ImageDraw.Draw(im)
    for n in ('white', 'orange', 'red', 'black', 'yellow', 'green', 'amber', 'grey'):
        x, y, w, h = RECTS['SW_' + n]
        d.rectangle([x - 3, y - 3, x + w + 3, y + h + 3], fill=COL[n])
    os.makedirs(os.path.dirname(path), exist_ok=True)
    im.save(path)
    return path


if __name__ == '__main__':
    import sys
    print(draw(sys.argv[1] if len(sys.argv) > 1 else 'instruments.png'))
