# The orca of the ice fjord: the old male, 7.6 m and some five tonnes. A blunt head with no beak, big round paddles of
# flippers, and a straight back fin taller than a person. Black above, white chin and belly with a lobe up each flank behind
# the fin, an oval white patch behind the eye, a grey saddle behind the fin, white under the flukes. From the air the fin,
# the eye patch and the white lobe are what say "orca"; nothing is painted finer than that. (creature_def_orcacow.py: the
# females, the same animal with a smaller, hooked fin.)
import numpy as np
from creature_core import Tube, Ell, P, smooth
from creature_rig import curve
from creature_cetacean import skeleton, Swim, steer, marked, ease, bump, eyeball, eyepaint, trunk

ID = 'orca'; LENGTH = 7.6; SIZE = 2.9; VOXEL = .0105
AT = dict(hips=-.30, spine1=.42, spine2=1.15, chest=1.85, head=2.50, tail1=-1.00, tail2=-1.65, tail3=-2.25, tail4=-2.80, flk=-3.20)
J, TIP = skeleton(LENGTH, 3.80, AT, [(.50, 1.72, -.44), (.86, 1.53, -.71), (1.20, 1.28, -.91), (1.60, .90, -1.11)], [(.30, -3.42, .0), (1.14, -3.84, .0)])
AXIS = Tube('axis', [(0, -3.58, .0, .045, .055, .055), (0, -3.15, .0, .072, .135, .135), (0, -2.75, .0, .105, .220, .220), (0, -2.20, .0, .185, .325, .330), (0, -1.55, .0, .320, .460, .470), (0, -.75, .0, .520, .620, .660), (0, .15, .0, .680, .725, .800), (0, 1.05, .0, .745, .750, .850),
                     (0, 1.85, .0, .710, .690, .810), (0, 2.55, -.01, .610, .570, .670), (0, 3.10, -.04, .480, .430, .490), (0, 3.45, -.07, .350, .310, .330), (0, 3.68, -.10, .220, .190, .195), (0, 3.78, -.12, .100, .090, .090)], cap=.9,
            k=.30, n=240, soft=.28, bones=['flk', 'tail4', 'tail3', 'tail2', 'tail1', 'hips', 'spine1', 'spine2', 'chest', 'head'], sections=[('tail', (0, -1.8, 0)), ('body', (0, 2.05, 0)), ('head', None)])
# fins: (x, f, z, half the chord, half the thickness either way)
FIN = Tube('dorsal', [(0, .28, .52, .640, .105, .105, 2.5), (0, .24, .95, .490, .062, .062, 2.5), (0, .16, 1.40, .370, .045, .045, 2.5), (0, .07, 1.85, .275, .033, .033, 2.5), (0, -.01, 2.25, .180, .022, .022, 2.5), (0, -.07, 2.50, .095, .014, .014, 2.5), (0, -.10, 2.62, .030, .008, .008, 2.5)],
           k=.24, axis=(0, -1, 0), bones=['spine1'], n=70, soft=.16, group='dorsal', cap=1.2)
REST = [
    Tube('ffl', [(.42, 1.76, -.38, .32, .150, .150, 2.6), (.72, 1.62, -.61, .37, .072, .072, 2.6), (1.02, 1.43, -.80, .42, .055, .055, 2.6), (1.30, 1.21, -.96, .40, .044, .044, 2.6), (1.51, 1.02, -1.07, .31, .034, .034, 2.6), (1.63, .89, -1.12, .13, .020, .020, 2.6)], k=.14, axis=(0, -1, 0), bones=['chest', 'ffl1.L', 'ffl2.L', 'ffl3.L'], n=60, soft=.12, group='ffl', cap=1.2),
    Tube('fluke', [(0, -3.20, .0, .24, .052, .052, 2.7), (.14, -3.24, .0, .28, .050, .050, 2.7), (.36, -3.33, .0, .26, .040, .040, 2.7), (.62, -3.46, .0, .20, .030, .030, 2.7), (.86, -3.58, .0, .125, .022, .022, 2.7), (1.06, -3.72, .0, .060, .014, .014, 2.7), (1.17, -3.84, .0, .020, .009, .009, 2.7)], k=.09, axis=(0, -1, 0), bones=['flk', 'tip.L'], n=70, soft=.12, group='fluke', cap=1.1),
    Ell('notch', (0, -3.70, 0), (.038, .11, .14), k=.035, sub=True, group='none')]
PARTS = [AXIS, FIN] + REST
EYE = dict(c=(.555, 2.66, -.02), r=.036); LOOK = (1, .2, -.1); MOUTH_BACK = (0, 2.7, -.2)
def hard(lod): return eyeball(EYE, lod, PARTS)


TRIS = (6400, 2200, 640, 180); REGION = (2048, 1024); TURNS = (0, 30, 60, 90, 120, 150); DENSITY = {'head': 1.7, 'eye+': 3.0, 'eye-': .5, 'in_ffl': .8}
RELAX = 4


def importance(V):
    f = -V[:, 1]; w = np.full(len(V), .30); w[f > 2.1] = .65; w[V[:, 0] > .9] = .75; w[V[:, 2] > .85] = .86; w[f < -3.0] = .8; return w


def chart_rules(c, p, n):
    c = c.copy()
    for g in ('ffl', 'fluke'): c[(c == g) & (n[:, 2] < 0)] = 'in_' + g
    return c


# ---------- movement ----------
CRUISE = 1.55


def clips(rig, Clip):
    import creature_def_orca as D
    return cetacean_clips(rig, Clip, D)


def cetacean_clips(rig, Clip, D):
    out = []; A = .085 * LENGTH; kz = lambda u, K: curve(K, np.minimum(u, .9999))
    def clip(*a, **k): c = Clip(rig, *a, **k); return c, Swim(c, D)
    c, s = clip('swim', 2.1, 20, speed=3.2, fade=.8, note='level, the back fin cutting the surface'); s.beat(A, wave=1.15).solve(feather=15, flap=9); s.fins(out=-8 + 5 * c.sin(1, .1), back=10, twist=3 * c.sin(1, .3)); out.append(marked(c, rig, D))
    c, s = clip('glide', 6.0, 12, speed=1.4, fade=1.2, note='hardly moving'); s.beat(.25 * A, wave=1.2).solve(); c.add('root', roll=4 * c.sin(1, .2)); s.fins(out=6 + 8 * c.sin(1, .1), back=6, twist=8 * c.sin(1, .3)); out.append(marked(c, rig, D))
    # a breath: the head and blowhole first, then the long back and the tall fin roll over
    c, s = clip('blow', 4.6, 24, loop=False, speed=3.0, fade=.6, note='one-shot: comes up, blows and rolls under, the fin high'); u = c.u; z = 1.55 * bump(u, .02, .98, 1.4); s.beat(.45 * A * (1 - .7 * bump(u, .2, .8)), 2, wave=1.15).bend(20 * bump(u, .28, .86)).solve(); steer(c, u, z, 3.4); s.fins(out=-6, back=10); out.append(marked(c, rig, D, blow=.36, slip=.84))
    # spyhopping: straight up out of the water to the flippers, a look round, and back down
    c, s = clip('roll', 9.0, 20, loop=False, speed=.5, fade=1.0, note='one-shot: stands up out of the water to look about'); u = c.u; w = ease(u, .08, .34) * (1 - ease(u, .68, .94)); z = 2.35 * w - .25 * bump(u, 0, .2); s.beat(.3 * A, 5, wave=1.15).solve(); steer(c, u, z, .8, pitch=76 * w); c.add('root', roll=40 * ease(u, .36, .66) * (1 - ease(u, .7, .9))); s.fins(out=18 * w, back=8 * w); out.append(marked(c, rig, D, out=.2, slip=.9))
    # down: a high round of the back and gone
    c, s = clip('dive', 6.0, 20, loop=False, speed=2.4, fade=.8, note='one-shot: a breath and under; goes on down by `sink`'); u = c.u; sink = (.55, 1.0, 7.0)
    z = np.where(u < .001, 0, kz(u, [(0, 0), (.18, 1.6), (.36, 1.5), (.52, .5), (.68, -1.0), (.82, -1.1), (.93, -.4), (.9999, 0)])); lean = -kz(u, [(0, 0), (.08, -12), (.2, 0), (.38, 14), (.55, 36), (.7, 30), (.86, 10), (.9999, 0)])
    s.beat(.35 * A, 3, wave=1.15).bend(34 * bump(u, .2, .75)).solve(); steer(c, u, z, 2.4, pitch=lean); s.fins(out=-8, back=14); out.append(marked(c, rig, D, blow=.14, flukes=.6, slip=.66, sink=list(sink)))
    # clear out of the water, over on to its side, and down flat
    c, s = clip('breach', 3.9, 30, loop=False, speed=4.0, fade=.6, note='one-shot: up from below, clean out, and down on its side'); u = c.u
    z = np.where(u < .001, 0, kz(u, [(0, 0), (.14, -.9), (.26, .4), (.38, 3.6), (.48, 4.6), (.58, 3.7), (.68, 1.2), (.78, -.2), (.9, -.3), (.9999, 0)])); lean = kz(u, [(0, 0), (.1, -8), (.2, 40), (.32, 58), (.44, 34), (.52, 6), (.6, -18), (.7, -20), (.82, 0), (.9999, 0)])
    s.beat(1.2 * A * (1 - ease(u, .3, .4)) * ease(u, .02, .1), 4, wave=1.15).bend(-16 * bump(u, .3, .65)).solve(feather=18, flap=10); steer(c, u, z, 3.0, pitch=lean); c.add('hips', roll=95 * ease(u, .34, .66) - 95 * ease(u, .74, .97)); fl = bump(u, .28, .72); s.fins(out=34 * fl, back=-6 * fl); out.append(marked(c, rig, D, out=.27, land=.685, slip=.93))
    return out


# ---------- skin ----------
def paint(X):
    from creature_skin import hexc, mix
    f, z, x, d, c = X.f, X.z, X.x, X.dorsal, X.chart; one = np.ones((len(f), 3)); fk = np.isin(c, ['fluke', 'in_fluke']); ff = np.isin(c, ['ffl', 'in_ffl']); fin = c == 'dorsal'; body = ~(fk | ff | fin)
    black, white, grey = hexc('0c0f13'), hexc('ecebe4'), hexc('858b92')
    col = black * one
    soft = lambda q, w=.018: smooth(-w, w, q)
    # the white underside: the chin and throat to half way up the head, narrowing between the flippers to a belly stripe
    lim = np.interp(f, [-3.2, -2.6, -1.9, -1.0, 0.0, 1.0, 1.7, 2.3, 2.9, 3.4, 3.8], [-.6, -.24, -.30, -.50, -.62, -.60, -.42, -.24, -.16, -.13, -.12]) + .025 * (X.noise(.3, 2) - .5)
    wide = np.interp(f, [-3.2, -2.4, -1.0, 0.0, 1.0, 2.0, 2.8, 3.8], [0, .5, .55, .40, .45, 1, 1, 1])
    col = mix(col, white[None], soft(lim - z) * body * np.clip((wide - x) * 6 + 1, 0, 1) * smooth(-3.1, -2.7, f))
    # the lobe of white up each flank behind the fin
    a = np.radians(20); u = (f + 1.45) * np.cos(a) - (z + .10) * np.sin(a); v = (f + 1.45) * np.sin(a) + (z + .10) * np.cos(a)
    q = np.sqrt((u / .74) ** 2 + (v / (.20 * np.clip(.7 + .5 * u, .35, 1.1))) ** 2); col = mix(col, white[None], soft(1 - q, .05) * body)
    col = mix(col, white[None], soft(-z - .16 - .30 * np.clip((f + 1.0) / .8, 0, 1), .03) * body * (1 - smooth(-1.05, -.55, f)) * smooth(-2.6, -2.0, f))
    # the eye patch
    u = (f - 2.56) + .35 * (z - .20); v = (z - .185) - .12 * (f - 2.56); q = np.sqrt((u / .40) ** 2 + (v / .135) ** 2); col = mix(col, white[None], soft(1 - q, .06) * body * (x > .15))
    # the saddle
    u = (f + .48) / .58; q = np.sqrt(u ** 2 + ((np.abs(d - .78) + .0) / .34) ** 2) + .18 * (X.noise(.22, 3) - .5); col = mix(col, grey[None], .92 * soft(1 - q, .14) * body * (z > .15))
    col = mix(col, white[None], (fk & (X.n[:, 2] < -.2)) * (1 - smooth(.9, 1.1, x)) * .95)
    rough = .42 + .06 * X.noise(.15, 3); hgt = .0024 * (X.noise(.25, 3) - .5)
    col = col * (.96 + .07 * X.noise(.12, 3, 1))[:, None]
    bh = np.exp(-(np.hypot(x, f - 2.85) / .055) ** 2) * (d > .7) * body; hgt = hgt - .012 * bh
    ey = EYE['c']; col = mix(col, black[None], X.near(*ey, .085))
    col, hgt, rough = eyepaint(X, col, hgt, rough, dark='07080a'); return col, hgt, rough


MATERIAL = 'creatures.Orcas'; ATLAS = 'orcas'; CELL = (2048, 2048, 0, 0, 2048, 1024); LOD_M = [40, 130, 420, 2800]
DATA = dict(name='Orca', kind='toothed whale of cold seas', what='the tall black fin', water=True, wet=True, cruise_m=CRUISE, length_m=7.6, height_m=1.6, mass_kg=5000, speeds=dict(swim=3.2, glide=1.4), herd=dict(min=5, max=9, young=1, spacing_m=8), habitat=['fjord', 'pack ice'], diet='fish and seals',
            senses=dict(notice_m=900, look_m=200, wake_m=0, flee_m=40, foot_notice_m=0, foot_flee_m=0), group_speed_variation=.08, turn_radius_m=9, behaviour='A pod on patrol between the icebergs: up to breathe one after another, the old male fin high; now and then one stands on its tail to look about, or leaps clean out.',
            sounds=[dict(id='blow', what='a sharp hollow puff', clips=['blow', 'dive'], hear_m=600), dict(id='splash', what='five tonnes on its side', clips=['breach'], hear_m=1200), dict(id='call', what='high gliding calls through the water', clips=['swim', 'glide'], hear_m=200)])
