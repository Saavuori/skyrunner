# The penguin of Winterhark's ice: an emperor, 1.15 m standing (the game draws it larger). Black back and head, white front,
# a warm patch at the side of the neck, flippers that hang like paddles, short feet. Far off only two things read: the black
# against the white, and that it moves, so the line between them is hard and the back is nearly black.
import numpy as np
from creature_core import Tube, Ell, P, smooth
from creature_rig import curve
from creature_cetacean import eyeball, bump, ease

ID = 'penguin'; LENGTH = 1.15; SIZE = .6; VOXEL = .0042
J = {'root': (None, 0, 0, 0), 'hips': ('root', 0, -.02, .24), 'spine1': ('hips', 0, -.01, .44), 'chest': ('spine1', 0, .0, .66), 'neck1': ('chest', 0, .0, .83), 'head': ('neck1', 0, .01, .95),
     'ffl1.L': ('chest', .165, -.02, .76), 'ffl2.L': ('ffl1.L', .235, -.035, .56), 'foot.L': ('hips', .075, .0, .075)}
TIP = {'head': (0, .23, 1.02), 'jaw': (0, .21, .995), 'ffl2.L': (.285, -.06, .33), 'foot.L': (.085, .17, .02)}
PARTS = [
    # (x, forward, up, half width, out to the front, out to the back)
    Tube('axis', [(0, -.04, .10, .085, .075, .085), (0, -.03, .19, .165, .145, .165), (0, -.01, .34, .215, .200, .200), (0, .005, .50, .220, .215, .190), (0, .005, .66, .190, .185, .165), (0, .0, .79, .130, .125, .115), (0, .005, .88, .086, .084, .086), (0, .02, .975, .098, .098, .100), (0, .02, 1.055, .086, .090, .092), (0, .015, 1.115, .044, .046, .050)],
         k=.06, n=120, soft=.06, bones=['hips', 'spine1', 'chest', 'neck1', 'head'], sections=[('body', (0, 0, .86)), ('head', None)], cap=1.0),
    Tube('beak', [(0, .07, 1.015, .036, .032, .030), (0, .13, 1.010, .023, .020, .019), (0, .19, 1.000, .014, .012, .012), (0, .235, .985, .006, .005, .005)], k=.02, bones=['head'], n=40, soft=.02, group='head'),
    Tube('ffl', [(.160, -.015, .775, .034, .060, .060), (.205, -.025, .690, .026, .072, .070), (.235, -.035, .570, .018, .074, .074), (.262, -.048, .450, .013, .060, .060), (.285, -.060, .345, .007, .030, .030)],
         k=.022, bones=['chest', 'ffl1.L', 'ffl2.L'], n=60, soft=.03, group='ffl', cap=1.2),
    Tube('tail', [(0, -.13, .19, .075, .040, .040), (0, -.22, .10, .045, .022, .022), (0, -.29, .045, .014, .010, .010)], k=.06, bones=['hips'], n=30, soft=.05, group='tail'),
    Tube('foot', [(.072, -.02, .085, .038, .040, .040), (.078, .04, .040, .046, .030, .030), (.084, .11, .022, .050, .019, .019), (.088, .17, .016, .028, .012, .012)], k=.02, bones=['foot.L'], n=40, soft=.02, group='foot', cap=1.1)]
EYE = dict(c=(.082, .060, 1.045), r=.0125); LOOK = (1, .25, .05)
def hard(lod): return eyeball(EYE, lod, PARTS)


TRIS = (3200, 1000, 340, 110); REGION = (1024, 1024); TURNS = (0, 30, 60, 90, 120, 150); DENSITY = {'head': 1.6, 'eye+': 3.0, 'eye-': .5, 'in_ffl': .9}
RELAX = 3; MARGIN = .022


def importance(V):
    w = np.full(len(V), .35); w[V[:, 2] > .86] = .75; w[V[:, 0] > .19] = .72; w[V[:, 2] < .09] = .65; return w


def chart_rules(c, p, n):
    c = c.copy(); c[(c == 'ffl') & (n[:, 0] < 0)] = 'in_ffl'; c[(c == 'foot') & (n[:, 2] < 0)] = 'in_foot'; return c


# ---------- movement ----------
def clips(rig, Clip):
    out = []
    def arms(c, a, b=None):      # flippers out from the sides (degrees), each its own if b
        for s, q, v in (('L', 1, a), ('R', -1, a if b is None else b)): c.add('ffl1.' + s, roll=q * np.asarray(v) * .72); c.add('ffl2.' + s, roll=q * np.asarray(v) * .28)
    # standing: shifts its weight, looks about
    c = Clip(rig, 'idle', 7.0, 12, fade=.5); c.add('hips', roll=1.6 * c.sin(1), pitch=1.0 * c.sin(2, .2)); c.add('neck1', yaw=curve([(0, 0), (.12, 20), (.34, 18), (.5, -4), (.66, -24), (.84, -18), (.95, 0)], c.u), pitch=4 * c.sin(1, .3)); c.add('head', yaw=8 * c.sin(1, .1), pitch=6 * c.sin(2, .1), roll=5 * c.sin(1, .6)); arms(c, 4 + 3 * c.sin(2)); out.append(c.solve())
    # the waddle: the whole bird rolls from foot to foot, flippers out to keep its balance
    c = Clip(rig, 'walk', .72, 30, speed=.42, fade=.3); c.add('hips', roll=13 * c.sin(1), yaw=8 * c.sin(1, .25), pitch=-7); c.move('hips', x=.02 * c.sin(1), z=.018 * np.abs(c.sin(1))); c.add('spine1', roll=-3 * c.sin(1, .05)); c.add('neck1', roll=-6 * c.sin(1), pitch=6); c.add('head', roll=-4 * c.sin(1), pitch=3 * c.sin(2)); arms(c, 30 + 8 * c.sin(1), 30 - 8 * c.sin(1))
    for s, ph in (('L', 0), ('R', .5)):
        t = np.mod(c.u + ph, 1); c.move('foot.' + s, f=.10 * np.sin(2 * np.pi * t), z=.055 * np.clip(np.sin(2 * np.pi * (t + .25)), 0, 1)); c.add('foot.' + s, roll=-13 * c.sin(1) * .7, yaw=-8 * c.sin(1, .25) * .6)
    out.append(c.solve())
    # calling: bill to the sky
    c = Clip(rig, 'call', 4.0, 20, loop=False, fade=.3); w = ease(c.u, .08, .3) * (1 - ease(c.u, .74, .96)); sh = np.sin(2 * np.pi * 11 * c.u); c.add('chest', pitch=6 * w); c.add('neck1', pitch=28 * w + 2 * sh * w); c.add('head', pitch=38 * w + 3 * sh * w, yaw=9 * np.sin(2 * np.pi * 2 * c.u) * w); arms(c, 4 + 34 * w); out.append(c.solve())
    # alarmed: up on its toes, flippers beating, head swinging
    c = Clip(rig, 'flap', 1.0, 30, fade=.25); arms(c, 52 + 38 * c.sin(3)); c.add('hips', pitch=-10, roll=5 * c.sin(2)); c.move('hips', z=.04 * np.abs(c.sin(2))); c.add('neck1', pitch=12, yaw=28 * c.sin(1)); c.add('head', pitch=10); out.append(c.solve())
    # on its belly, pushing with its feet and flippers: the fast way over the ice
    c = Clip(rig, 'toboggan', .8, 30, speed=2.2, fade=.3); c.add('hips', pitch=-84 + 2.5 * c.sin(1), roll=3 * c.sin(1, .2)); c.move('hips', z=-.04 + .006 * c.sin(2)); c.add('neck1', pitch=38); c.add('head', pitch=34 + 3 * c.sin(1, .3)); arms(c, 38 + 30 * c.sin(1), 38 + 30 * c.sin(1, .5))
    for s, ph in (('L', 0), ('R', .5)): c.add('foot.' + s, pitch=58 + 26 * c.sin(1, ph)); c.move('foot.' + s, f=.02, z=.035 * c.sin(1, ph))
    out.append(c.solve())
    # in the water and in the air over it: stretched out, flippers beating like wings
    c = Clip(rig, 'swim', .55, 30, speed=3.0, fade=.2); c.add('hips', pitch=-90); c.move('hips', z=-.04); c.add('neck1', pitch=34); c.add('head', pitch=48); arms(c, 58 + 40 * c.sin(1))
    for s in 'LR': c.add('foot.' + s, pitch=75)
    out.append(c.solve())
    return out


# ---------- skin ----------
def paint(X):
    from creature_skin import hexc, mix
    f, z, x = X.f, X.z, X.x; one = np.ones((len(f), 3)); fl = np.isin(X.chart, ['ffl', 'in_ffl']); ft = np.isin(X.chart, ['foot', 'in_foot'])
    black, back, white, warm, gold = hexc('111316'), hexc('252b33'), hexc('f2f1ea'), hexc('f6c64a'), hexc('e8862a')
    col = mix(black * one, back[None], smooth(.80, .55, z) * (.4 + .6 * X.noise(.035, 3)))
    # the white front: a hard edge from the throat down, widest at the belly
    ang = np.degrees(np.arctan2(np.abs(x), f - .005)); wide = np.interp(z, [.06, .14, .35, .60, .72, .80, .86], [20, 74, 92, 80, 66, 52, 18]) + 5 * (X.noise(.08, 2) - .5)
    front = (1 - smooth(wide - 4, wide + 4, ang)) * smooth(.08, .12, z) * (1 - smooth(.855, .885, z)) * ~fl * ~ft
    col = mix(col, white[None], front); col = mix(col, hexc('f7df8c')[None], front * smooth(.62, .84, z) * .85)
    # the patch at the side of the neck
    q = np.sqrt(((z - .925 + .55 * (f - .0)) / .055) ** 2 + ((f + .025) / .075) ** 2); patch = (1 - smooth(.75, 1.1, q)) * smooth(.045, .07, x); col = mix(col, mix(warm[None] * one, gold[None], smooth(.93, .97, z)), patch)
    col = mix(col, hexc('d9dadd')[None], fl * (X.chart == 'in_ffl') * smooth(.40, .55, z) * (1 - smooth(.70, .76, z)))
    beak = smooth(.095, .11, f) * (z > .9) * (z < 1.07); col = mix(col, black[None], beak); col = mix(col, gold[None], beak * np.exp(-((z - .994 + .12 * (f - .12)) / .007) ** 2) * (1 - smooth(.2, .22, f)))
    col = mix(col, hexc('2c2a2c')[None], ft.astype(float))
    rough = .62 + .10 * X.noise(.02, 3) - .25 * beak; A, B, r, h = X.plumes(.030, .014, np.tile([0, 0, -1.0], (len(f), 1)))
    col = col * (.95 + .09 * r)[:, None] * np.where(front > .5, 1.0, .9 + .2 * A)[:, None]; hgt = .0016 * h * ~ft * (1 - beak)
    m = X.mat == 'eye'; col[m] = hexc('1c120c'); hgt[m] = 0; rough[m] = .12
    return col, hgt, rough


MATERIAL = 'creatures.Penguins'; ATLAS = 'penguins'; CELL = (2048, 1024, 0, 0, 1024, 1024); LOD_M = [14, 45, 140, 2200]
DATA = dict(name='Emperor penguin', kind='penguin', what='the crowd on the ice', length_m=1.15, height_m=1.15, mass_kg=32, speeds=dict(walk=.42, toboggan=2.2, swim=3.0), herd=dict(min=40, max=600, young=0, spacing_m=1.1), habitat=['ice', 'cold sea'], diet='fish and krill',
            senses=dict(notice_m=400, look_m=300, wake_m=0, flee_m=90, foot_notice_m=20, foot_flee_m=4), group_speed_variation=.15, turn_radius_m=.3, behaviour='Stands about in a crowd, waddles, tobogganes on its belly. An aircraft that comes low sends the colony streaming to the edge of the ice and into the sea.',
            sounds=[])
