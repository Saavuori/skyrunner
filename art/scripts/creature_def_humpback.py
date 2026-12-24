# The whale of the deep channels: a humpback, 14 m and about 30 tonnes. Thick set, a flat head with rows of knobs, each a hair's
# root, a broad lower jaw with a boss at the chin, grooves from the chin to the navel, flippers a third of its length with a
# knobbly front edge, white beneath, a low hump of a fin two thirds of the way back, and wide flukes with a ragged edge.
import numpy as np
from creature_core import Tube, Ell, P, smooth
from creature_rig import curve
from creature_cetacean import skeleton, Swim, steer, marked, ease, bump, eyeball, scars, pleats, eyepaint, line, trunk, barnacles

ID = 'humpback'; LENGTH = 14.0; SIZE = 5.0; VOXEL = .019
AT = dict(hips=-.9, spine1=.5, spine2=1.8, chest=3.0, head=3.9, tail1=-2.2, tail2=-3.4, tail3=-4.5, tail4=-5.5, flk=-6.3)
J, TIP = skeleton(LENGTH, 6.9, AT, [(1.28, 2.45, -.62), (2.10, 1.75, -1.00), (3.15, .85, -1.32), (4.35, -.55, -1.55)], [(.75, -6.75, .0), (2.35, -7.30, .0)])
PARTS = [
    Tube('axis', [(0, -6.95, .0, .09, .10, .10), (0, -6.35, .0, .13, .24, .24), (0, -5.6, .0, .19, .43, .42), (0, -4.6, .0, .40, .64, .62), (0, -3.4, .02, .76, .90, .92), (0, -2.1, .03, 1.09, 1.12, 1.22), (0, -.8, .02, 1.33, 1.26, 1.47), (0, .6, .0, 1.46, 1.29, 1.62), (0, 1.9, .0, 1.48, 1.20, 1.66), (0, 3.0, -.04, 1.43, .94, 1.56),
                  (0, 4.0, -.12, 1.33, .58, 1.36, 2.1), (0, 5.0, -.20, 1.12, .32, 1.06, 2.2), (0, 5.9, -.24, .82, .19, .72, 2.2), (0, 6.5, -.24, .52, .13, .44, 2.1), (0, 6.86, -.22, .24, .08, .20)],
         k=.55, n=260, soft=.5, bones=['flk', 'tail4', 'tail3', 'tail2', 'tail1', 'hips', 'spine1', 'spine2', 'chest', 'head'], sections=[('tail', (0, -3.2, 0)), ('body', (0, 2.6, 0)), ('head', None)]),
    # the upper jaw: narrower than the lower, flat on top, lying in it with a lip all round
    Tube('skull', [(0, 2.3, .34, 1.14, .84, .6), (0, 3.2, .36, 1.10, .69, .5), (0, 4.2, .27, .95, .47, .4, 2.05), (0, 5.1, .14, .74, .32, .3, 2.05), (0, 5.9, .02, .50, .23, .22, 2.05), (0, 6.45, -.05, .29, .155, .16, 2.0), (0, 6.76, -.09, .11, .08, .08)], k=.13, bones=['chest', 'head'], n=90, soft=.4, group='head'),
    Tube('ridge', [(0, 3.75, .74, .085, .05, .1), (0, 4.5, .60, .075, .06, .1), (0, 5.4, .36, .06, .05, .1), (0, 6.2, .13, .05, .03, .1)], k=.13, n=40, skin=False, group='head'),
    # the guard in front of the blowholes, and the pair of them
    Ell('guard', (.06, 3.56, .965), (.20, .30, .115), pitch=8, k=.22, group='head'), Ell('blowlip', (.10, 3.22, .985), (.17, .40, .075), k=.20, group='head'),
    Ell('chin', (0, 6.38, -.62), (.24, .28, .16), k=.16, group='head', bone='head'), Ell('lid', (1.215, 3.62, -.29), (.06, .20, .13), k=.14, group='head', bone='head'),
    # fins
    # the fin runs along the back, its height the `up` radius: a long low ramp, a blunt hook, a steep back edge
    Tube('dorsal', [(0, -1.05, .98, .20, .12, .2), (0, -1.45, .98, .19, .26, .2), (0, -1.85, .96, .165, .38, .2), (0, -2.20, .94, .135, .52, .2), (0, -2.48, .92, .105, .645, .2), (0, -2.66, .90, .080, .665, .2), (0, -2.78, .89, .060, .55, .2), (0, -2.87, .88, .05, .33, .2), (0, -2.98, .86, .05, .15, .2)], k=.20, bones=['tail1'], n=70, soft=.3, group='dorsal'),
    *[Ell(f'knuckle{i}', (0, f, z), (.07, .13, .07), k=.12, group='tail') for i, (f, z) in enumerate(((-3.55, .92), (-3.95, .80), (-4.35, .70), (-4.75, .60), (-5.12, .515)))],
    Tube('ffl', [(.85, 2.60, -.35, .62, .36, .36), (1.28, 2.36, -.62, .53, .20, .20), (1.75, 2.02, -.86, .51, .145, .145, 2.1), (2.35, 1.53, -1.08, .49, .115, .115, 2.1), (2.95, 1.00, -1.27, .45, .092, .092, 2.1), (3.50, .46, -1.41, .38, .070, .070, 2.1), (3.95, -.03, -1.50, .285, .050, .050), (4.24, -.40, -1.545, .16, .032, .032), (4.38, -.60, -1.56, .05, .018, .018)], k=.30, axis=(0, -1, 0), bones=['chest', 'ffl1.L', 'ffl2.L', 'ffl3.L'], n=90, soft=.25, group='ffl', cap=1.2),
    *[Ell(f'fk{i}', (x, f, z), (r, r * .95, r * .62), k=.10, group='ffl') for i, (x, f, z, r) in enumerate(((1.55, 2.66, -.76, .13), (1.98, 2.34, -.94, .16), (2.36, 2.00, -1.08, .115), (2.74, 1.64, -1.20, .12), (3.12, 1.27, -1.31, .10), (3.46, .89, -1.40, .10), (3.78, .50, -1.47, .085), (4.05, .10, -1.525, .075), (4.25, -.22, -1.55, .055)))],
    Tube('fluke', [(0, -6.62, .0, .42, .095, .095), (.22, -6.66, .0, .49, .092, .092), (.60, -6.80, .0, .50, .078, .078), (1.05, -6.97, .0, .43, .060, .060), (1.50, -7.12, .0, .325, .044, .044), (1.90, -7.24, .0, .205, .030, .030), (2.20, -7.33, .0, .095, .019, .019), (2.36, -7.39, .0, .03, .012, .012)], k=.14, axis=(0, -1, 0), bones=['flk', 'tip.L'], n=90, soft=.22, group='fluke', cap=1.1),
    Ell('notch', (0, -7.20, 0), (.075, .24, .3), k=.05, sub=True, group='none'),
    *[Ell(f'nick{i}', (x, f, 0), (.045, .05, .2), k=.03, sub=True, group='none') for i, (x, f) in enumerate(((.34, -7.185), (.58, -7.315), (.80, -7.345), (1.07, -7.42), (1.31, -7.43), (1.57, -7.465), (1.80, -7.465)))],
    # the knobs: down the middle, along the edge of the upper jaw, and along the lower lip
    *[Ell(f'knob{i}', (x, f, z), (r, r * 1.05, r * .72), k=.05, group='head') for i, (x, f, z, r) in enumerate((
        (0, 5.00, .52, .075), (0, 5.38, .42, .080), (0, 5.74, .31, .072), (0, 6.08, .205, .066), (0, 6.38, .105, .055),
        (.66, 3.95, .60, .066), (.68, 4.30, .52, .080), (.64, 4.64, .44, .085), (.58, 4.97, .355, .080), (.51, 5.29, .275, .085), (.435, 5.60, .20, .075), (.36, 5.90, .125, .070), (.28, 6.17, .06, .060), (.20, 6.42, .0, .055),
        (.40, 4.45, .60, .055), (.36, 4.85, .50, .060), (.30, 5.25, .385, .055),
        (1.10, 4.72, -.20, .070), (.985, 5.12, -.21, .085), (.85, 5.50, -.225, .080), (.70, 5.86, -.235, .078), (.54, 6.17, -.24, .070), (.38, 6.44, -.245, .066), (.80, 5.28, -.62, .06), (.60, 5.78, -.58, .066), (.40, 6.18, -.52, .062)))]]
EYE = dict(c=(1.268, 3.62, -.312), r=.062); LOOK = (1, .1, -.12); MOUTH_BACK = (0, 4.0, 0)
def hard(lod): return eyeball(EYE, lod, PARTS)


TRIS = (10400, 3000, 800, 200); REGION = (2048, 2048); DENSITY = {'head': 1.45, 'eye+': 3.0, 'eye-': .5, 'in_ffl': .9, 'under': .9}
BREATH = ((0, 1.6, -.1), (1.9, 2.6, 1.7), .5); RELAX = 4


def importance(V):
    f = -V[:, 1]; w = np.full(len(V), .28); w[f > 3.2] = .66; w[(f > 3.6) & (V[:, 2] > -.14)] = .85; w[V[:, 0] > 1.6] = .72; w[f < -6.1] = .76; w[(f < -1.7) & (f > -3.0) & (V[:, 2] > 1.05)] = .7; return w


def chart_rules(c, p, n):
    c = c.copy()
    for g in ('ffl', 'fluke'): c[(c == g) & (n[:, 2] < 0)] = 'in_' + g
    c[np.isin(c, ['body', 'head']) & (n[:, 2] < -.45)] = 'under'; return c


# ---------- movement ----------
CRUISE = 3.4


def clips(rig, Clip):
    import creature_def_humpback as D
    out = []; A = .085 * LENGTH; kz = lambda u, K: curve(K, np.minimum(u, .9999))
    def clip(*a, **k): c = Clip(rig, *a, **k); return c, Swim(c, D)
    c, s = clip('swim', 5.2, 15, speed=1.9, fade=1.6, note='level, under water'); s.beat(A, wave=1.25).solve(feather=13, flap=8); s.fins(out=-14 + 9 * c.sin(1, .1), back=16 + 5 * c.sin(1, .3), twist=5 * c.sin(1, .35)); c.breathe(.01); out.append(marked(c, rig, D))
    c, s = clip('glide', 9.0, 12, speed=.9, fade=2.0, note='hanging in the water, or resting at the surface'); s.beat(.22 * A, wave=1.25).solve(); c.add('root', roll=4 * c.sin(1, .2)); s.fins(out=2 + 8 * c.sin(1, .1), back=6 + 4 * c.sin(1, .3), twist=9 * c.sin(1, .3)); c.breathe(.015); out.append(marked(c, rig, D))
    # a breath: the guard and the blowholes first, the plume, then the long back and the fin turning over
    c, s = clip('blow', 10.0, 20, loop=False, speed=1.9, fade=1.2, note='one-shot: comes up, blows, breathes in, and slides under'); u = c.u; z = 2.62 * bump(u, .02, .98, 1.5); s.beat(.5 * A * (1 - .7 * bump(u, .15, .85)), 2, wave=1.25).bend(17 * bump(u, .30, .92)).solve(); steer(c, u, z, 2.4); s.fins(out=-8 + 6 * c.sin(1), back=14); c.s[:, rig.ix['breath']] = 1 + .05 * bump(u, .42, .75); out.append(marked(c, rig, D, blow=.40, slip=.86))
    # on its side at the surface, a flipper straight up like a sail, and down flat on the water
    c, s = clip('roll', 19.0, 20, loop=False, speed=.7, fade=1.6, note='one-shot: rolls on its side, holds a flipper up, slaps it down'); u = c.u; w = ease(u, .04, .26) * (1 - ease(u, .72, .94)); z = 2.35 * ease(u, 0, .22) * (1 - ease(u, .78, 1)); up = ease(u, .18, .34) * (1 - ease(u, .58, .635)); s.beat(.18 * A, 3, wave=1.25).solve(); steer(c, u, z, 1.0, pitch=0)
    c.add('hips', roll=82 * w); s.fins(left=(-4 + 60 * up + 5 * np.sin(np.pi * 14 * u) * up, 10 - 16 * up, 8 * up * np.sin(np.pi * 9 * u)), right=(-6, 12, 0)); out.append(marked(c, rig, D, out=.24, slap=.64, slip=.92))
    # the long dive: a breath, the back humps higher and higher, and the flukes come up, stand and slide straight under. The
    # last of the way down is the game's: `sink` (from, to, metres) is added to its depth
    c, s = clip('dive', 17.0, 20, loop=False, speed=1.1, fade=1.4, note='one-shot: a breath, a high round of the back, the tail lifted out; goes on down by `sink`'); u = c.u; sink = (.60, 1.0, 11.0)
    z = kz(u, [(0, 0), (.13, 2.60), (.24, 2.45), (.36, 1.95), (.46, .6), (.55, -1.0), (.62, -2.1), (.72, -3.1), (.85, -1.6), (.95, -.3), (.9999, 0)])
    z = np.where(u < .001, 0, z); lean = -kz(u, [(0, 0), (.05, -14), (.13, -2), (.24, 6), (.36, 24), (.46, 44), (.55, 60), (.64, 70), (.74, 70), (.86, 42), (.96, 6), (.9999, 0)])
    s.beat(.30 * A * (bump(u, 0, .2) + bump(u, .74, 1)), 3, wave=1.25).bend(46 * ease(u, .16, .40) * (1 - ease(u, .46, .60))).bend(-30 * ease(u, .46, .60) * (1 - ease(u, .72, .9)), -.5, -.12).solve(); steer(c, u, z, 1.6, pitch=lean); s.fins(out=-10, back=18); c.s[:, rig.ix['breath']] = 1 + .05 * bump(u, .14, .5); out.append(marked(c, rig, D, blow=.11, flukes=.55, slip=.72, sink=list(sink)))
    # clear out of the water to the navel, turning on to its back in the air, and down flat
    c, s = clip('breach', 12.0, 30, loop=False, speed=1.5, fade=1.0, note='one-shot: up from below, two thirds out, over on to its back'); u = c.u
    z = np.where(u < .001, 0, kz(u, [(0, 0), (.10, -1.6), (.20, -3.6), (.27, -2.4), (.33, 1.4), (.385, 4.5), (.43, 5.3), (.475, 4.7), (.52, 3.0), (.57, 1.9), (.66, 1.9), (.80, 1.4), (.93, .2), (.9999, 0)])); lean = kz(u, [(0, 0), (.08, -16), (.16, 8), (.24, 58), (.33, 64), (.42, 54), (.50, 16), (.54, 4), (.62, 0), (.9, -3), (.9999, 0)])
    s.beat(1.25 * A * (1 - ease(u, .26, .34)) * ease(u, .02, .12), 9, wave=1.25).bend(-22 * bump(u, .30, .56)).solve(feather=18, flap=11); steer(c, u, z, 1.5, pitch=lean); c.add('hips', roll=128 * ease(u, .30, .535) - 128 * ease(u, .66, .96)); fl = bump(u, .30, .60); s.fins(left=(-10 + 58 * fl, 16 - 22 * fl, 0), right=(-10 + 46 * fl, 16 - 20 * fl, 0)); out.append(marked(c, rig, D, out=.285, land=.525, slip=.94))
    return out


# ---------- skin ----------
def paint(X, D=None):
    from creature_skin import hexc, mix, noise
    f, z, x, d, c = X.f, X.z, X.x, X.dorsal, X.chart; one = np.ones((len(f), 3)); ff = np.isin(c, ['ffl', 'in_ffl']); fk = np.isin(c, ['fluke', 'in_fluke']); fin = c == 'dorsal'; bone_ = ~(ff | fk | fin); body = bone_ * trunk(X, .55); below = X.n[:, 2] < 0
    dark, mid = hexc('23282c'), hexc('3a4145'); col = mix(dark * one, mid[None], X.noise(1.1, 4) * smooth(-.5, .4, d + .4)); white = hexc('cfcdc4')
    # grooves of the throat
    hp, g, w = pleats(X, 13, 6.55, -.5, 1.30, .050, .62); hp, g = hp * body, g * body
    # white: patches on the throat and belly with ragged, spattered edges; the flippers, all below and most of the leading edge above; under the flukes
    r = X.noise(.75, 5, 1); pat = smooth(.50, .60, r + .30 * (smooth(-.35, -.95, d) - .62) + .12 * smooth(3.5, -.5, f)) * smooth(.10, -.30, d + .5 * (X.noise(.9, 4, 1) - .5)) * np.maximum(bone_, ff * smooth(1.95, 1.50, x)); col = mix(col, white[None], .90 * pat)
    lead = np.clip((-.62 * (x - 1.28) + 2.90 - f) / .95, 0, 1); q = np.where(below, smooth(.30, .44, X.noise(.55, 4) + .22), smooth(.52, .66, X.noise(.60, 5, 1) + .34 * (1 - lead) - .10 + .10 * smooth(1.6, 3.6, x))) * ff * smooth(1.50, 1.95, x + .5 * (X.noise(.4, 3) - .5)); col = mix(col, white[None], .93 * q)
    u = below & fk; e = np.clip((f + 7.42 + .10 * np.abs(x - .3)) / .9, 0, 1); q = u * smooth(.40, .55, X.noise(.62, 5) + .42 * smooth(0, .4, e) * smooth(1.05, .6, e) - .18 + .16 * smooth(.1, .8, x)); col = mix(col, white[None], .90 * q)
    # knobs a little paler and worn, a wart in the middle of each; barnacles at the chin, along the flippers and the flukes' tips
    kn = np.zeros(len(f))
    for p in PARTS:
        if p.name.startswith(('knob', 'fk')): kn = np.maximum(kn, 1 - smooth(.6, 1.35, np.linalg.norm(X.p - p.c, axis=1) / p.r[0]))
    col = mix(col, hexc('596064')[None], .55 * kn * (.4 + .6 * X.noise(.05, 3)))
    grow = np.clip(X.near(0, 6.35, -.68, .70) * 1.2 * smooth(.38, .62, X.noise(.30, 3, 1)) + .75 * kn * smooth(.45, .7, X.noise(.5, 2)) + fk * smooth(1.7, 2.3, x) * .8 + ff * smooth(3.4, 4.3, x) * .5 + .22 * smooth(.62, .82, X.noise(.8, 4, 1)) * smooth(-.15, -.6, d) * body * smooth(-1, 1.5, f), 0, 1); ba, crown, hole, sr = barnacles(X, grow, .040); col = mix(col, mix(hexc('6f6d62') * one, hexc('a39e8c')[None], sr), .80 * crown); col = mix(col, hexc('3b3a34')[None], .65 * hole)
    # scars: pale rings where barnacles were, long scratches, rakes along the flukes and flippers
    where = np.clip(X.near(1.0, 4.6, -.9, 1.6) + .7 * X.near(1.4, 1.6, -.5, 1.5), 0, 1) * smooth(.52, .66, X.noise(.8, 2, 1)) * smooth(.35, -.1, d) * body; ring = 0      # (few, of every size, each worn away along part of its rim)
    for sp, r_, k_ in ((.42, .060, 4), (.55, .034, 6), (.75, .085, 8)): a_, rr = X.studs(sp, r_, .016 * where, k_); ring = np.maximum(ring, smooth(0, .75, a_) * (.55 + .45 * smooth(.95, .5, a_)) * smooth(.36, .66, X.noise(.07, 3, 1, o=k_)) * (.3 + .7 * rr))
    sc = np.clip(scars(X, 14, .45, .009, (d > -.3) & (body > .5) & (X.near(1.3, 4.2, -.4, 1.3) < .05), 5) + scars(X, 4, .30, .008, (fk | (f < -2)), 9, 4, .04), 0, 1); col = mix(col, hexc('848b8c')[None], .20 * sc); col = mix(col, hexc('6d7475')[None], .22 * ring)
    # the line of the mouth: from the tip back along the lip, down and under the eye
    lip = line(f, [3.1, 3.6, 4.0, 4.6, 5.2, 5.8, 6.4, 6.8], [-.74, -.50, -.21, -.04, -.05, -.10, -.15, -.17], .22); m = np.exp(-((z - lip) / .032) ** 2) * smooth(3.15, 3.75, f) * body * (x > .05) * (d < .75); col = mix(col, hexc('101315')[None], .75 * m)
    # the blowholes: two slits in the one low mound, closer together in front
    slit = np.exp(-((x - (.055 + .16 * (3.42 - f))) / .013) ** 2) * smooth(3.02, 3.10, f) * (1 - smooth(3.38, 3.45, f)) * (d > .7) * body
    hgt = hp + .030 * np.sqrt(np.clip(ba, 0, 1)) - .030 * hole * ba - .022 * m - .003 * sc - .0012 * ring - .030 * slit + .020 * (X.noise(.55, 4) - .5) + .0045 * (X.noise(.07, 3) - .5) - .010 * X.folds(f + .4 * z, .22, 7, 3) * np.clip(X.near(1.2, 2.5, -.5, 1.5) + .4 * smooth(-3, -5.5, f), 0, 1) * ~fk
    col = mix(col, hexc('15181a')[None], .72 * g); col = mix(col, hexc('0c0e0f')[None], .85 * slit); fre = X.near(1.22, 3.62, -.3, .45)
    rough = .58 + .12 * X.noise(.25, 3) + .20 * crown + .06 * sc + .34 * np.exp(-((z - lip - .08) / .17) ** 2) * smooth(3.4, 4.2, f) * body; col = col * (.90 + .20 * X.noise(.16, 4, 1))[:, None] * (.93 + .14 * X.noise(.035, 3))[:, None]; hgt = hgt - .010 * X.folds(np.hypot(f - 3.62, z + .3), .10, 6, 3) * fre
    return eyepaint(X, col, hgt, rough, dark='16191b')


MATERIAL = 'creatures.Whales'; ATLAS = 'whales'; CELL = (4096, 2048, 0, 0, 2048, 2048); LOD_M = [45, 150, 480, 2600]
DATA = dict(name='Humpback whale', kind='baleen whale', what='the one that leaps', water=True, wet=True, cruise_m=CRUISE, length_m=14.0, height_m=3.1, mass_kg=30000, speeds=dict(swim=1.9, glide=.9), herd=dict(min=1, max=3, young=1, spacing_m=22), habitat=['channel', 'open sea'], diet='krill and small fish',
            senses=dict(notice_m=1500, look_m=200, wake_m=0, flee_m=70, foot_notice_m=0, foot_flee_m=0), group_speed_variation=.06, turn_radius_m=26, behaviour='Breathes four or five times, a plume each time, then humps its back, lifts its tail and is gone for some minutes; comes up a few hundred metres further on. Now and then it rolls with a flipper in the air, and rarely it leaps.',
            sounds=[dict(id='blow', what='a huge hollow breath out, then in', clips=['blow', 'dive'], hear_m=1500), dict(id='splash', what='thirty tonnes flat on the water', clips=['breach', 'roll'], hear_m=2500), dict(id='call', what='a slow song of groans, creaks and rising cries', clips=['glide'], hear_m=260)])
