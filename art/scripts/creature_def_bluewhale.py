# The giant: a blue whale, 25 m and about 110 tonnes. Long and slender, a broad flat U of a head a quarter of its length with
# one ridge down it and a great guard before the blowholes, some seventy fine grooves to the navel, short pointed flippers,
# a tiny back fin far aft, a mighty tail stock and wide straight-edged flukes. Blue-grey, mottled all over with paler spots.
import numpy as np
from creature_core import Tube, Ell, P, smooth
from creature_rig import curve
from creature_cetacean import skeleton, Swim, steer, marked, ease, bump, eyeball, scars, pleats, eyepaint, line, trunk

ID = 'bluewhale'; LENGTH = 25.0; SIZE = 7.0; VOXEL = .030
AT = dict(hips=-1.4, spine1=1.2, spine2=3.6, chest=5.6, head=7.2, tail1=-3.9, tail2=-6.2, tail3=-8.2, tail4=-10.0, flk=-11.4)
J, TIP = skeleton(LENGTH, 12.45, AT, [(1.55, 5.15, -.92), (2.15, 4.35, -1.32), (2.85, 3.35, -1.70), (3.55, 2.25, -2.00)], [(1.0, -12.15, .0), (3.00, -13.00, .0)])
PARTS = [
    Tube('axis', [(0, -12.45, .0, .13, .14, .14), (0, -11.5, .0, .19, .40, .40), (0, -10.3, .0, .32, .70, .68), (0, -8.5, .0, .66, 1.00, .96), (0, -6.2, .0, 1.08, 1.27, 1.26), (0, -3.4, .0, 1.44, 1.45, 1.50), (0, -.4, .0, 1.66, 1.53, 1.74), (0, 2.6, .0, 1.77, 1.48, 1.88), (0, 4.9, -.02, 1.76, 1.24, 1.84),
                  (0, 6.8, -.10, 1.72, .84, 1.60, 2.1), (0, 8.6, -.22, 1.66, .46, 1.24, 2.2), (0, 10.0, -.29, 1.54, .29, .90, 2.2), (0, 10.9, -.32, 1.37, .20, .64, 2.1), (0, 11.5, -.325, 1.16, .16, .46), (0, 11.95, -.325, .90, .125, .32), (0, 12.22, -.325, .65, .10, .225), (0, 12.38, -.325, .42, .075, .15), (0, 12.46, -.325, .20, .045, .08)], cap=.50,
         k=.65, n=300, soft=.6, bones=['flk', 'tail4', 'tail3', 'tail2', 'tail1', 'hips', 'spine1', 'spine2', 'chest', 'head'], sections=[('tail', (0, -6.6, 0)), ('body', (0, -.2, 0)), ('fore', (0, 5.6, 0)), ('head', None)]),
    Tube('skull', [(0, 4.4, .36, 1.38, 1.02, .7), (0, 6.2, .40, 1.42, .72, .5, 2.2), (0, 8.0, .27, 1.42, .45, .4, 2.2), (0, 9.6, .10, 1.36, .30, .3, 2.2), (0, 10.6, -.01, 1.19, .21, .24, 2.1), (0, 11.2, -.07, .98, .165, .19), (0, 11.65, -.12, .74, .13, .15), (0, 11.95, -.155, .50, .10, .11), (0, 12.12, -.18, .29, .07, .075), (0, 12.20, -.195, .13, .04, .04)], cap=.50, k=.17, bones=['chest', 'head'], n=110, soft=.5, group='head'),
    Tube('ridge', [(0, 6.6, 1.03, .17, .07, .15), (0, 8.0, .69, .15, .07, .12), (0, 9.8, .35, .13, .05, .1), (0, 11.3, .06, .09, .025, .1)], k=.32, n=50, skin=False, group='head'),
    Ell('guard', (.10, 6.42, 1.09), (.36, .50, .23), pitch=9, k=.40, group='head'), Ell('blowlip', (.16, 5.80, 1.17), (.30, .75, .13), k=.36, group='head'),
    Ell('lid', (1.61, 6.72, -.36), (.06, .26, .17), k=.18, group='head', bone='head'),
    Tube('dorsal', [(0, -6.25, 1.02, .16, .12, .2), (0, -6.55, 1.01, .15, .24, .2), (0, -6.80, 1.00, .125, .38, .2), (0, -7.02, .99, .095, .53, .2), (0, -7.17, .98, .070, .57, .2), (0, -7.27, .97, .055, .44, .2), (0, -7.35, .96, .045, .25, .2), (0, -7.45, .95, .045, .14, .2)], k=.16, bones=['tail2'], n=60, soft=.3, group='dorsal'),
    Tube('ffl', [(1.10, 5.35, -.62, .62, .38, .38), (1.55, 5.02, -.92, .53, .22, .22), (2.00, 4.50, -1.22, .52, .155, .155, 2.1), (2.45, 3.88, -1.48, .46, .115, .115, 2.1), (2.90, 3.20, -1.71, .37, .083, .083, 2.1), (3.28, 2.62, -1.88, .245, .055, .055), (3.52, 2.24, -1.985, .12, .032, .032), (3.63, 2.05, -2.03, .04, .018, .018)], k=.36, axis=(0, -1, 0), bones=['chest', 'ffl1.L', 'ffl2.L', 'ffl3.L'], n=80, soft=.28, group='ffl', cap=1.2),
    Tube('fluke', [(0, -12.05, .0, .62, .15, .15), (.30, -12.10, .0, .70, .145, .145), (.80, -12.26, .0, .66, .115, .115), (1.40, -12.48, .0, .53, .085, .085), (2.00, -12.71, .0, .37, .060, .060), (2.50, -12.90, .0, .215, .040, .040), (2.88, -13.03, .0, .09, .024, .024), (3.05, -13.09, .0, .03, .014, .014)], k=.20, axis=(0, -1, 0), bones=['flk', 'tip.L'], n=90, soft=.28, group='fluke', cap=1.1),
    Ell('notch', (0, -12.86, 0), (.07, .28, .4), k=.06, sub=True, group='none')]
EYE = dict(c=(1.655, 6.72, -.383), r=.075); LOOK = (1, .1, -.12); MOUTH_BACK = (0, 7.0, 0)
def hard(lod): return eyeball(EYE, lod, PARTS)


TRIS = (9600, 2800, 760, 190); REGION = (2048, 2048); DENSITY = {'head': 1.25, 'eye+': 3.0, 'eye-': .5, 'in_ffl': .9}
BREATH = ((0, 2.8, -.1), (2.2, 3.6, 1.9), .5); RELAX = 4


def importance(V):
    f = -V[:, 1]; w = np.full(len(V), .28); w[f > 5.4] = .56; w[(f > 6.6) & (V[:, 2] > -.42)] = .95; w[f > 11.4] = 1.0; w[V[:, 0] > 1.95] = .7; w[f < -11.2] = .76; w[(f < -6.2) & (f > -7.5) & (V[:, 2] > 1.18)] = .8; return w


def chart_rules(c, p, n):
    c = c.copy()
    for g in ('ffl', 'fluke'): c[(c == g) & (n[:, 2] < 0)] = 'in_' + g
    c[np.isin(c, ['body', 'fore', 'head']) & (n[:, 2] < -.45)] = 'under'; return c


# ---------- movement ----------
CRUISE = 4.4


def clips(rig, Clip):
    import creature_def_bluewhale as D
    out = []; A = .070 * LENGTH; kz = lambda u, K: np.where(u < .001, 0, curve(K, np.minimum(u, .9999)))
    def clip(*a, **k): c = Clip(rig, *a, **k); return c, Swim(c, D)
    c, s = clip('swim', 6.4, 15, speed=2.9, fade=2.0, note='level, under water'); s.beat(A, wave=1.3).solve(feather=12, flap=7); s.fins(out=-10 + 5 * c.sin(1, .1), back=12 + 3 * c.sin(1, .3), twist=4 * c.sin(1, .35)); c.breathe(.01); out.append(marked(c, rig, D))
    c, s = clip('glide', 11.0, 10, speed=1.3, fade=2.4, note='hanging in the water, or resting at the surface'); s.beat(.2 * A, wave=1.3).solve(); c.add('root', roll=2.5 * c.sin(1, .2)); s.fins(out=2 + 6 * c.sin(1, .1), back=6, twist=6 * c.sin(1, .3)); c.breathe(.012); out.append(marked(c, rig, D))
    # a breath: the plume, then the back goes by and by, and last the little fin
    c, s = clip('blow', 15.0, 15, loop=False, speed=2.9, fade=1.6, note='one-shot: comes up, blows, and a long back slides by'); u = c.u; z = 3.42 * bump(u, .01, .99, 1.35); s.beat(.45 * A * (1 - .7 * bump(u, .15, .85)), 2, wave=1.3).bend(13 * bump(u, .30, .95)).solve(); steer(c, u, z, 4.2); s.fins(out=-6, back=12); c.s[:, rig.ix['breath']] = 1 + .05 * bump(u, .40, .72); out.append(marked(c, rig, D, blow=.36, slip=.90))
    # the long dive: the tail stock high out of the water, and the flukes only just clear it. `sink`: as the humpback's
    c, s = clip('dive', 23.0, 15, loop=False, speed=1.9, fade=1.8, note='one-shot: a breath, the back rounds, the tail lifts out low and wide; goes on down by `sink`'); u = c.u
    z = kz(u, [(0, 0), (.13, 3.45), (.25, 3.20), (.37, 2.45), (.47, .7), (.55, -1.2), (.62, -2.7), (.72, -4.0), (.85, -2.0), (.95, -.4), (.9999, 0)]); lean = -kz(u, [(0, 0), (.05, -11), (.13, -1), (.25, 6), (.37, 20), (.47, 34), (.55, 45), (.64, 51), (.74, 50), (.86, 30), (.96, 4), (.9999, 0)])
    s.beat(.30 * A * (bump(u, 0, .2) + bump(u, .74, 1)), 3, wave=1.3).bend(34 * ease(u, .16, .40) * (1 - ease(u, .47, .60))).bend(-28 * ease(u, .46, .60) * (1 - ease(u, .72, .9)), -.5, -.15).solve(); steer(c, u, z, 2.4, pitch=lean); s.fins(out=-8, back=14); c.s[:, rig.ix['breath']] = 1 + .05 * bump(u, .14, .5); out.append(marked(c, rig, D, blow=.10, flukes=.55, slip=.72, sink=[.60, 1.0, 16.0]))
    return out


# ---------- skin ----------
def paint(X):
    from creature_skin import hexc, mix, noise
    f, z, x, d, c = X.f, X.z, X.x, X.dorsal, X.chart; one = np.ones((len(f), 3)); ff = np.isin(c, ['ffl', 'in_ffl']); fk = np.isin(c, ['fluke', 'in_fluke']); fin = c == 'dorsal'; bone_ = ~(ff | fk | fin); body = bone_ * trunk(X, .8); below = X.n[:, 2] < 0; head = smooth(5.2, 6.6, f) * body
    deep, pale = hexc('3d4e5b'), hexc('8b9ba4'); col = mix(deep * one, hexc('4a5d6a')[None], X.noise(2.2, 4))
    # the mottling: pale blots of a hand to an arm across, crowded together on the flanks and few on the head, darker ones between
    mid_ = smooth(.05, .55, np.abs(x)); b1 = smooth(.42, .72, X.noise(.42, 5) + .10 * (X.noise(3.2, 2, 1) - .5)); b2 = smooth(.50, .64, X.noise(.19, 4, 1)); b3 = smooth(.56, .72, X.noise(.30, 4, 1, o=9)); few = (1 - .80 * head) * (.45 + .55 * mid_)
    col = mix(col, pale[None], .46 * b1 * few * (.55 + .45 * smooth(.9, .0, d))); col = mix(col, pale[None], .32 * b2 * (1 - b1) * few); col = mix(col, hexc('2c3a45')[None], .34 * b3 * few); col = mix(col, hexc('91a0a6')[None], .30 * smooth(-.35, -.95, d) * body)
    hp, g, w = pleats(X, 32, 11.9, 0.2, 1.28, .030, .66); hp, g = hp * body, g * body; col = mix(col, hexc('9aa8ae')[None], .28 * w * (1 - g) * body); col = mix(col, hexc('2b3740')[None], .42 * g)
    col = mix(col, mix(hexc('b9c2c5') * one, hexc('6f818c')[None], X.noise(.7, 4)), ff * below * smooth(1.65, 2.35, x + .5 * (X.noise(.5, 3) - .5))); col = np.where(fk[:, None], col * .92, col)
    lip = line(f, [5.9, 6.7, 7.3, 8.2, 9.6, 10.9, 11.8, 12.3], [-1.10, -.72, -.38, -.16, -.20, -.25, -.28, -.28], .36); m = np.exp(-((z - lip) / .040) ** 2) * smooth(6.05, 6.9, f) * body * (x > .08) * (d < .75); col = mix(col, hexc('1d2830')[None], .72 * m)
    sc = scars(X, 9, .55, .010, (d > -.3) & (body > .5) & (X.near(1.65, 6.7, -.38, 2.0) < .05), 5); pit, _ = X.studs(1.3, .040, .010 * (d < .2) * body, 4); col = mix(col, hexc('94a2a9')[None], .20 * sc); oval = np.exp(-((pit - .6) / .35) ** 2) * (pit > 0) * smooth(.4, .6, X.noise(.10, 2, 1)); col = mix(col, hexc('a5b0b4')[None], .20 * oval)
    slit = np.exp(-((x - (.075 + .13 * (6.12 - f))) / .019) ** 2) * smooth(5.42, 5.54, f) * (1 - smooth(6.06, 6.16, f)) * (d > .7) * body      # the blowholes: two slits in the one mound
    # a wash of yellow-brown films over the belly and sides, that cold water leaves
    col = mix(col, hexc('8a8a66')[None], .16 * smooth(.45, .7, X.noise(3.0, 3, 1, o=4)) * smooth(.3, -.6, d) * body)
    hgt = hp - .026 * m - .004 * sc - .003 * oval - .045 * slit + .026 * (X.noise(.9, 4) - .5) + .0045 * (X.noise(.10, 3) - .5) - .012 * X.folds(f + .4 * z, .30, 7, 3) * np.clip(X.near(1.5, 5.1, -.9, 1.9) + .35 * smooth(-7, -11, f), 0, 1) * ~fk - .012 * X.folds(np.hypot(f - 6.72, z + .37), .12, 6, 3) * X.near(1.6, 6.72, -.37, .55)
    col = mix(col, hexc('12181c')[None], .85 * slit); rough = .57 + .09 * X.noise(.4, 3) + .05 * sc + .34 * body * np.maximum(np.exp(-((z - lip - .10) / .24) ** 2) * smooth(6.2, 7.2, f), smooth(.42, .20, x) * smooth(6.5, 7.1, f) * smooth(12.2, 11.4, f) * (d > .5))
    col = col * (.93 + .14 * X.noise(.18, 4, 1))[:, None] * (.95 + .10 * X.noise(.045, 3))[:, None]; return eyepaint(X, col, hgt, rough, dark='25313a')


MATERIAL = 'creatures.Whales'; ATLAS = 'whales'; CELL = (4096, 2048, 2048, 0, 2048, 2048); LOD_M = [55, 190, 620, 3000]
DATA = dict(name='Blue whale', kind='baleen whale', what='the biggest animal there has ever been', water=True, wet=True, cruise_m=CRUISE, length_m=25.0, height_m=3.6, mass_kg=110000, speeds=dict(swim=2.9, glide=1.3), herd=dict(min=1, max=2, young=0, spacing_m=45), habitat=['open sea'], diet='krill',
            senses=dict(notice_m=1500, look_m=200, wake_m=0, flee_m=90, foot_notice_m=0, foot_flee_m=0), group_speed_variation=.05, turn_radius_m=48, behaviour='Holds its way over deep water. A tall straight plume, a back that goes on and on, the little fin last; four or five breaths, then down for some minutes.',
            sounds=[dict(id='blow', what='a deep roar of breath, as from a pipe', clips=['blow', 'dive'], hear_m=1800), dict(id='call', what='a long note so low that it is felt', clips=['glide', 'swim'], hear_m=300)])
