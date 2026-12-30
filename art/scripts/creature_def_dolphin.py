# The dolphin of the lagoons: a bottlenose, 2.6 m and about 230 kg. A stout body widest ahead of the back fin, a short beak
# set off from the melon by a crease, a curved back fin in the middle of the back, small pointed flippers, and level
# flukes with a notch on a tail stock that is a tall narrow blade. Slate cape, paler flanks, off-white belly.
import numpy as np
from creature_core import Tube, Ell, P, smooth
from creature_cetacean import skeleton, Swim, steer, marked, ease, bump, eyeball, scars, eyepaint, trunk

ID = 'dolphin'; LENGTH = 2.6; SIZE = 1.0; VOXEL = .0029
AT = dict(hips=-.10, spine1=.14, spine2=.38, chest=.62, head=.82, tail1=-.34, tail2=-.56, tail3=-.77, tail4=-.95, flk=-1.10)
J, TIP = skeleton(LENGTH, 1.27, AT, [(.165, .66, -.105), (.235, .57, -.165), (.300, .47, -.212), (.375, .335, -.262)], [(.10, -1.215, .0), (.31, -1.355, .0)])
PARTS = [
    Tube('axis', [(0, -1.235, .0, .016, .020, .020), (0, -1.10, .0, .024, .046, .046), (0, -.95, .0, .034, .072, .070), (0, -.75, .0, .058, .108, .108), (0, -.50, .0, .104, .152, .154), (0, -.20, .0, .160, .192, .202), (0, .10, .0, .203, .216, .232), (0, .35, .0, .222, .224, .240),
                  (0, .56, .0, .214, .212, .226), (0, .74, .0, .186, .188, .198), (0, .87, -.004, .152, .160, .156), (0, .94, -.012, .126, .130, .124), (0, .99, -.022, .099, .092, .088), (0, 1.025, -.032, .074, .056, .056)], cap=.8,
         k=.10, n=240, soft=.09, bones=['flk', 'tail4', 'tail3', 'tail2', 'tail1', 'hips', 'spine1', 'spine2', 'chest', 'head'], sections=[('tail', (0, -.62, 0)), ('body', (0, .70, 0)), ('head', None)]),
    # the beak: an upper half and a slightly longer lower one, a line between them that turns up at the corner
    Tube('skull', [(0, .95, -.030, .092, .050, .040), (0, 1.06, -.044, .068, .036, .022), (0, 1.13, -.049, .050, .028, .017), (0, 1.20, -.050, .041, .023, .015), (0, 1.245, -.051, .031, .018, .012), (0, 1.262, -.052, .016, .010, .008)], k=.062, bones=['head'], n=60, soft=.03, group='head'),
    Tube('jaw', [(0, .90, -.098, .088, .030, .046), (0, 1.04, -.088, .062, .022, .032), (0, 1.13, -.083, .047, .022, .024), (0, 1.21, -.080, .037, .021, .019), (0, 1.255, -.078, .027, .020, .013), (0, 1.272, -.075, .014, .012, .008)], k=.007, bones=['head'], n=60, soft=.03, group='head'),
    Ell('cheek', (.088, .90, -.050), (.050, .110, .055), k=.06, group='head', bone='head'),
    Ell('ear', (.156, .80, -.032), (.006, .004, .004), k=.006, sub=True, group='head'),
    # fins: (x, f, z, half the chord, half the thickness either way)
    Tube('dorsal', [(0, .050, .120, .200, .034, .034, 2.7), (0, .015, .200, .160, .023, .023, 2.7), (0, -.030, .255, .120, .0165, .0165, 2.7), (0, -.090, .318, .080, .0115, .0115, 2.7), (0, -.150, .370, .048, .0075, .0075, 2.7), (0, -.197, .403, .023, .005, .005, 2.7), (0, -.220, .416, .009, .003, .003, 2.7)], k=.085, axis=(0, -1, 0), bones=['spine1'], n=60, soft=.05, group='dorsal', cap=1.2),
    Tube('ffl', [(.100, .69, -.070, .100, .045, .045, 2.7), (.165, .655, -.108, .088, .026, .026, 2.7), (.222, .590, -.156, .079, .0175, .0175, 2.7), (.278, .510, -.198, .062, .0125, .0125, 2.7), (.325, .430, -.231, .043, .008, .008, 2.7), (.358, .368, -.252, .022, .005, .005, 2.7), (.374, .336, -.261, .008, .003, .003, 2.7)], k=.05, axis=(0, -1, 0), bones=['chest', 'ffl1.L', 'ffl2.L', 'ffl3.L'], n=60, soft=.04, group='ffl', cap=1.2),
    Tube('fluke', [(0, -1.185, .0, .080, .017, .017, 2.7), (.045, -1.198, .0, .092, .0165, .0165, 2.7), (.10, -1.225, .0, .084, .0135, .0135, 2.7), (.17, -1.265, .0, .064, .010, .010, 2.7), (.235, -1.306, .0, .040, .007, .007, 2.7), (.285, -1.340, .0, .019, .0045, .0045, 2.7), (.308, -1.356, .0, .007, .003, .003, 2.7)], k=.030, axis=(0, -1, 0), bones=['flk', 'tip.L'], n=70, soft=.04, group='fluke', cap=1.1),
    Ell('notch', (0, -1.290, 0), (.013, .034, .05), k=.012, sub=True, group='none')]
EYE = dict(c=(.1495, .862, -.028), r=.0165); LOOK = (1, .15, -.1); MOUTH_BACK = (0, .93, -.06)
def hard(lod): return eyeball(EYE, lod, PARTS)


TRIS = (5200, 1700, 520, 150); REGION = (2048, 1024); TURNS = (0, 30, 60, 90, 120, 150); DENSITY = {'head': 1.9, 'eye+': 3.0, 'eye-': .5, 'in_ffl': .9, 'under': .9}
BREATH = ((0, .35, -.02), (.30, .45, .28), .5); RELAX = 4


def importance(V):
    f = -V[:, 1]; w = np.full(len(V), .30); w[f > .80] = .72; w[(f > .95) & (V[:, 2] < -.02)] = .85; w[V[:, 0] > .24] = .8; w[(V[:, 2] > .26)] = .8; w[f < -1.05] = .82; return w


def chart_rules(c, p, n):
    c = c.copy()
    for g in ('ffl', 'fluke'): c[(c == g) & (n[:, 2] < 0)] = 'in_' + g
    return c


# ---------- movement ----------
CRUISE = 1.3


def clips(rig, Clip):
    import creature_def_dolphin as D
    out = []; A = .1 * LENGTH
    def clip(*a, **k): c = Clip(rig, *a, **k); return c, Swim(c, D)
    c, s = clip('swim', .90, 30, speed=2.8, fade=.35, note='level, under water'); s.beat(.85 * A).solve(); s.fins(out=4 + 3 * c.sin(1, .1), twist=2 * c.sin(1, .3)); c.breathe(.01); out.append(marked(c, rig, D))
    c, s = clip('fast', .46, 40, speed=7.0, fade=.25, note='flat out, just under the surface'); s.beat(.98 * A).solve(feather=20, flap=12); s.fins(out=-6, back=12); out.append(marked(c, rig, D))
    # along with something: long glides, a few beats, leaning a little to one side and the other
    c, s = clip('ride', 3.6, 24, speed=4.2, fade=.4, note='riding a bow wave or keeping pace: glides and a few beats'); w = bump(c.u, .52, .98, 1.0); s.beat(.7 * A * w, 4).bend(4 * c.sin(1, .2)).solve(); c.add('root', roll=13 * c.sin(1, .05), yaw=2.5 * c.sin(1, .3)); s.fins(left=(8 + 5 * c.sin(1), 0, 7 * c.sin(1, .2)), right=(8 - 5 * c.sin(1), 0, -7 * c.sin(1, .2))); out.append(marked(c, rig, D))
    c, s = clip('glide', 4.0, 20, speed=1.5, fade=.6, note='hardly moving, looking about'); s.beat(.22 * A, 2).solve(); c.add('root', roll=5 * c.sin(1)); c.add('head', yaw=7 * c.sin(1, .2), pitch=3 * c.sin(1, .4)); s.fins(out=12 + 8 * c.sin(1, .1), twist=9 * c.sin(1, .3)); out.append(marked(c, rig, D))
    # over on its side near the surface, one eye up at whoever is there
    c, s = clip('look', 4.5, 24, loop=False, speed=1.8, fade=.5, note='one-shot: turns on its side, one eye up, and back'); u = c.u; w = ease(u, 0, .28) * (1 - ease(u, .70, 1)); s.beat(.35 * A, 4).solve(); c.off[:, rig.ix['root'], 2] += .62 * w; c.add('root', roll=72 * w); c.add('head', yaw=6 * w, pitch=4 * w); s.fins(left=(26 * w, 0, 0), right=(6 * w, 0, 0)); out.append(marked(c, rig, D))
    # a breath: the blowhole clears the water first, then the back and its fin roll over, and it goes under with no splash
    c, s = clip('surface', 2.8, 30, loop=False, speed=2.8, fade=.3, note='one-shot: a breath'); u = c.u; z = 1.26 * bump(u, .02, .98, 1.7); s.beat(.55 * A * (1 - .75 * bump(u, .2, .8)), 3).bend(24 * bump(u, .24, .82)).solve(); steer(c, u, z, 3.7); s.fins(out=4); out.append(marked(c, rig, D, blow=.42, slip=.78))
    # out in a throw: up from below nose first, through the air on gravity alone, in again nose first at the angle it came out.
    # The clip's speed is the throw's own speed over the water (the game keeps the animal at it), and the body points along the way
    # it goes. top: the middle's height over the water (m); out: the angle it leaves at (degrees)
    for nm, top, out_deg, bow, turn, note in (('leap', 1.8, 47, 50, 0, 'one-shot: clean out, over and in'), ('leap_turn', 2.5, 55, 34, 1, 'one-shot: high, a half roll on its way down, and in on its side: a great splash')):
        vz = (2 * 9.81 * top) ** .5; v = vz / np.tan(np.radians(out_deg)); up = 2.6 * CRUISE / vz; air = 2 * vz / 9.81; T = 2 * up + air; c, s = clip(nm, T, 30, loop=False, speed=v, fade=.2, note=note); u = c.u; t = u * T
        # under water: from level at the cruising depth to the surface, leaving it at vz (and the same backwards on the way in)
        def rise(q): return (-2 * q ** 3 + 3 * q ** 2) * CRUISE + (q ** 3 - q ** 2) * up * vz
        q = t - up; z = np.where(t < up, rise(np.clip(t / up, 0, 1)), np.where(t <= up + air, CRUISE + vz * q - 4.905 * q * q, rise(np.clip((T - t) / up, 0, 1)))); z[0] = 0
        a, b = up / T, (up + air) / T; w = ease(u, a - .14, a + .08) * (1 - ease(u, b - .06, b + .14)); beats = 1 - ease(u, a - .04, a + .06) + ease(u, b + .06, b + .2) * .6
        s.beat(1.05 * A * beats, 3).bend(bow * w + 8 * turn * bump(u, a, b)).solve(feather=20, flap=12); steer(c, u, z, v)
        if turn: c.add('hips', roll=(150 * ease(u, a + .08, b - .02) - 150 * ease(u, b + .06, .99)))
        s.fins(out=-8 * w + 16 * turn * bump(u, a, b), back=10 * w); hits = dict(out=round(a - .05, 3), land=round(b, 3)) if turn else {'out': round(a - .05, 3), 'in': round(b, 3)}; out.append(marked(c, rig, D, **hits))
    # the low one: it rolls up only far enough to show its back and the fin, on its way, and throws no splash
    c, s = clip('leap_low', 1.7, 30, loop=False, speed=5.5, fade=.25, note='one-shot: rolls up on its way, only its back out'); u = c.u; z = (CRUISE - .12) * bump(u, .02, .98, 1.5); s.beat(.7 * A * (1 - .6 * bump(u, .25, .75)), 4).bend(24 * bump(u, .2, .8)).solve(); steer(c, u, z, 5.5); s.fins(out=4); out.append(marked(c, rig, D, slip=.6))
    return out


# ---------- skin ----------
def paint(X):
    from creature_skin import hexc, mix, noise
    f, z, x, d, c = X.f, X.z, X.x, X.dorsal, X.chart; one = np.ones((len(f), 3)); fk = np.isin(c, ['fluke', 'in_fluke']); fin = c == 'dorsal'
    # the flipper by where it leaves the body, not by its chart: the colours run into each other
    ff = smooth(.232, .272, np.hypot(x, z)) * smooth(.16, .19, x) * smooth(-.05, -.08, z) * (f > .28) * (f < .84); body = ~(fk | fin); trunk_ = trunk(X, .07)
    # the cape: dark over the back, dipping under the fin; a paler flank; a white belly that thins out behind the vent
    line = .30 - .42 * np.exp(-((f + .06) / .30) ** 2) - .18 * np.exp(-((f - .80) / .22) ** 2) + .10 * (X.noise(.22, 3) - .5); low = -.56 - .20 * smooth(.2, .75, f) * (1 - smooth(.95, 1.15, f)) - .46 * smooth(-.30, -.75, f) + .10 * (X.noise(.30, 3, 1) - .5)
    cape = smooth(-.16, .22, d - line); belly = 1 - smooth(-.17, .13, d - low)
    slate, flank, white = hexc('39434b'), hexc('74808a'), hexc('d6d4cd'); col = mix(flank * one, slate[None], cape); col = mix(col, white[None], belly * .97)
    # a soft pale brush up the flank from the belly, behind the flipper; the face: dark from eye to beak, a dark line to the flipper
    col = mix(col, hexc('97a2a8')[None], .55 * np.exp(-((f - (.28 + 1.3 * (z + .02))) / .13) ** 2) * smooth(-.6, -.1, d) * (1 - cape) * body)
    ey = EYE['c']; q = np.abs((z - (ey[2] + .10 * (f - ey[1]))) + .012 * (X.noise(.1, 2) - .5)); col = mix(col, slate[None], .62 * (1 - smooth(.012, .036, q)) * smooth(.80, .86, f) * (1 - smooth(1.05, 1.12, f)) * (x > .02) * body)
    t = np.clip((f - .68) / (.86 - .68), 0, 1); q = np.abs(z - (-.11 + t * (ey[2] + .11))); col = mix(col, slate[None], .40 * (1 - smooth(.008, .045, q)) * smooth(.60, .70, f) * (1 - smooth(.84, .88, f)) * (x > .08) * body)
    beak = smooth(1.05, 1.10, f) * body; col = mix(col, mix(slate[None] * one, hexc('b9b7b0')[None], 1 - smooth(-.078, -.062, z)), .9 * beak)
    # the line of the mouth, turned up at the corner: a groove
    m = -.0655 + .030 * smooth(1.05, .93, f); g = np.exp(-((z - m) / .0042) ** 2) * smooth(.905, .93, f) * (x > .004) * body; lip = np.exp(-((z - m + .011) / .007) ** 2) * smooth(.93, .97, f) * body; col = mix(col, hexc('23272a')[None], .85 * g); col = mix(col, hexc('cfccc4')[None], .4 * lip)
    col = mix(col, mix(slate[None] * one, hexc('6d7882')[None], .55 * smooth(.1, -.3, X.n[:, 2]) * (.4 + .6 * X.noise(.12, 3))), np.maximum(ff, fk)); col = np.where(fin[:, None], mix(slate[None] * one, hexc('525d66')[None], .5 * X.noise(.15, 3)), col)
    # what a life in company leaves: rakes of teeth in fours, single scratches, a few round healed bites, worn pale fin edges
    up = (d > -.45) & (f < 1.0); rake = scars(X, 4, .07, .0018, up & (ff < .5) & (f < .7), 11, 4, .008); one_ = scars(X, 8, .06, .0016, up & (X.near(*EYE['c'], .22) < .05), 5); tr = np.clip(rake + .8 * one_, 0, 1); col = mix(col, hexc('a9b1b5')[None], .20 * tr)
    nick = fin * smooth(.012, .0, x) * 0; wear = np.clip(fin * smooth(.36, .44, z) + fk * smooth(.24, .30, x) + ff * smooth(.33, .37, x), 0, 1); col = mix(col, hexc('8e989d')[None], .45 * wear * X.noise(.03, 3))
    rings = X.folds(f, .030, 7, 2.2) * trunk_ * (1 - beak) * (.10 + .90 * np.clip(X.near(.14, .70, -.09, .16) + X.near(.1, .92, -.1, .14), 0, 1)); hgt = -.0011 * g * 2.4 - .0006 * tr + .0014 * (X.noise(.09, 3) - .5) - .0005 * rings
    # the blowhole: one crescent, its horns forward, level with the skin
    q = np.hypot(x, f - .882); bh = np.exp(-((q - .021) / .0024) ** 2) * smooth(.892, .880, f) * (d > .7) * body; hgt = hgt - .0030 * bh; col = mix(col, hexc('15181a')[None], .85 * bh); col = mix(col, slate[None], .5 * X.near(*ey, .05)); rough = .52 + .10 * X.noise(.05, 3) + .10 * tr
    col = col * (.93 + .14 * X.noise(.045, 4, 1))[:, None] * (.96 + .08 * X.noise(.4, 3))[:, None] * (1 - .06 * rings)[:, None]; col, hgt, rough = eyepaint(X, col, hgt, rough, dark='2a3036'); return col, hgt, rough


MATERIAL = 'creatures.Dolphins'; ATLAS = 'dolphins'; CELL = (2048, 1024, 0, 0, 2048, 1024); LOD_M = [16, 55, 170, 900]
DATA = dict(name='Bottlenose dolphin', kind='toothed whale of warm coasts', what='company on the bow wave', water=True, wet=True, cruise_m=CRUISE, length_m=2.6, height_m=.69, mass_kg=230, speeds=dict(swim=2.8, fast=7.0, ride=4.2, glide=1.5), herd=dict(min=5, max=12, young=1, spacing_m=3.2), habitat=['lagoon', 'coast', 'strait'], diet='fish',
            senses=dict(notice_m=900, look_m=60, wake_m=0, flee_m=12, foot_notice_m=0, foot_flee_m=0), group_speed_variation=.10, turn_radius_m=3.0, behaviour='Travels in a loose group, up to breathe every half minute, never all at once. Comes to the bow of anything that moves slowly over the water, and under a low slow aircraft, and leaps beside it.',
            sounds=[dict(id='blow', what='a short sharp puff', clips=['surface'], hear_m=220), dict(id='splash', what='a clean entry, or a slap flat on the side', clips=['leap', 'leap_turn'], hear_m=300), dict(id='call', what='rising whistles and a run of clicks, thin through the water', clips=['glide', 'ride'], hear_m=90)])
