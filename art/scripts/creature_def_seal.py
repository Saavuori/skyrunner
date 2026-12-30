# Winterhark's seal, 2.4 m: a loaf of blubber lying on the ice, a round dog-like head, short fore flippers, hind flippers
# together like a fan. Silver grey with dark blotches. (creature_def_walrus.py: the same build, bigger, with tusks.)
import numpy as np
from creature_core import Tube, Ell, P, smooth
from creature_rig import curve
from creature_cetacean import eyeball, bump, ease

ID = 'seal'; LENGTH = 2.4; SIZE = .9; VOXEL = .0075
J = {'root': (None, 0, 0, 0), 'hips': ('root', 0, -.45, .24), 'spine1': ('hips', 0, -.05, .28), 'chest': ('spine1', 0, .38, .32), 'neck1': ('chest', 0, .66, .36), 'head': ('neck1', 0, .84, .40),
     'tail1': ('hips', 0, -.82, .16), 'ffl1.L': ('chest', .25, .36, .18), 'ffl2.L': ('ffl1.L', .40, .30, .07)}
TIP = {'head': (0, 1.14, .38), 'jaw': (0, 1.10, .34), 'ffl2.L': (.52, .20, .02), 'tail1': (0, -1.22, .08)}
PARTS = [
    Tube('axis', [(0, -1.05, .10, .05, .05, .06), (0, -.85, .16, .13, .12, .14), (0, -.55, .23, .23, .21, .22), (0, -.15, .29, .32, .28, .28), (0, .25, .31, .34, .31, .30), (0, .55, .34, .26, .25, .26), (0, .72, .38, .17, .17, .19), (0, .85, .41, .15, .15, .15), (0, .98, .40, .12, .11, .12), (0, 1.10, .38, .07, .06, .07)],
         k=.10, n=140, soft=.09, bones=['tail1', 'hips', 'spine1', 'chest', 'neck1', 'head'], sections=[('tail', (0, -.62, .22)), ('body', (0, .62, .36)), ('head', None)]),
    Tube('ffl', [(.20, .40, .24, .07, .09, .09), (.32, .36, .12, .035, .10, .10), (.43, .28, .05, .022, .09, .09), (.52, .20, .025, .012, .05, .05)], k=.04, axis=(1, 0, .4), bones=['chest', 'ffl1.L', 'ffl2.L'], n=40, soft=.04, group='ffl', cap=1.2),
    Tube('fluke', [(.03, -.98, .11, .05, .035, .035), (.09, -1.10, .09, .09, .022, .022), (.14, -1.22, .08, .08, .014, .014), (.17, -1.30, .08, .03, .008, .008)], k=.05, bones=['tail1'], n=30, soft=.04, group='fluke', cap=1.1)]
EYE = dict(c=(.098, .96, .45), r=.026); LOOK = (1, .5, .2)
def hard(lod): return eyeball(EYE, lod, PARTS)


TRIS = (3200, 1100, 360, 110); REGION = (1024, 1024); TURNS = (0, 30, 60, 90, 120, 150); DENSITY = {'head': 1.6, 'eye+': 3.0, 'eye-': .5, 'in_ffl': .9}
RELAX = 3; MARGIN = .02


def importance(V):
    f = -V[:, 1]; w = np.full(len(V), .35); w[f > .75] = .72; w[f < -.9] = .7; w[V[:, 0] > .32] = .72; return w


def chart_rules(c, p, n):
    c = c.copy()
    for g in ('ffl', 'fluke'): c[(c == g) & (n[:, 2] < 0)] = 'in_' + g
    c[(c == 'body') & (n[:, 2] < -.6)] = 'under'; return c


# the colony's clips (src/life/colony.js): idle, walk (humping along), toboggan (the same, fast), swim, flap (head up, alarmed), call
def clips(rig, Clip): return seal_clips(rig, Clip)


def seal_clips(rig, Clip):
    out = []
    def fins(c, a, b=None):
        for s, q, v in (('L', 1, a), ('R', -1, a if b is None else b)): c.add('ffl1.' + s, roll=q * np.asarray(v) * .7); c.add('ffl2.' + s, roll=q * np.asarray(v) * .3)
    c = Clip(rig, 'idle', 8.0, 12, fade=.6); w = curve([(0, 0), (.2, 1), (.55, .9), (.75, 0), (.999, 0)], np.minimum(c.u, .999)); c.add('chest', pitch=13 * w); c.add('neck1', pitch=16 * w + 2 * c.sin(1)); c.add('head', pitch=-8 * w, yaw=14 * c.sin(1, .2) * w); c.add('tail1', pitch=5 * c.sin(2, .1)); fins(c, 4 * c.sin(1)); out.append(c.solve())
    for name, T, v, k in (('walk', 1.1, .7, 1.0), ('toboggan', .75, 1.6, 1.4)):
        c = Clip(rig, name, T, 30, speed=v, fade=.3); c.move('hips', z=.05 * k * np.clip(c.sin(1), 0, 1)); c.add('hips', pitch=-9 * k * c.sin(1)); c.add('spine1', pitch=6 * k * c.sin(1, .2)); c.add('chest', pitch=11 * k * c.sin(1, .45)); c.add('neck1', pitch=8 * c.sin(1, .6) + 8); c.add('tail1', pitch=14 * c.sin(1, .1)); fins(c, 22 * k * c.sin(1, .3)); out.append(c.solve())
    c = Clip(rig, 'call', 3.0, 20, loop=False, fade=.3); w = ease(c.u, .1, .35) * (1 - ease(c.u, .7, .95)); c.add('chest', pitch=20 * w); c.add('neck1', pitch=34 * w); c.add('head', pitch=18 * w + 4 * np.sin(2 * np.pi * 9 * c.u) * w); out.append(c.solve())
    c = Clip(rig, 'flap', 1.6, 24, fade=.3); c.add('chest', pitch=19 + 3 * c.sin(1)); c.add('neck1', pitch=26); c.add('head', yaw=22 * c.sin(1), pitch=-6); fins(c, 16 + 14 * c.sin(2)); out.append(c.solve())
    c = Clip(rig, 'swim', .9, 30, speed=2.5, fade=.3); c.move('hips', z=-.04); c.add('hips', yaw=9 * c.sin(1)); c.add('tail1', yaw=26 * c.sin(1, -.2)); c.add('chest', yaw=-7 * c.sin(1, .2)); fins(c, -20); out.append(c.solve())
    return out


def paint(X):
    from creature_skin import hexc, mix
    f, z, x, d, c = X.f, X.z, X.x, X.dorsal, X.chart; one = np.ones((len(f), 3))
    col = mix(hexc('7d848c') * one, hexc('4c535c')[None], smooth(.1, .8, d))
    col = mix(col, hexc('c8c6bd')[None], (1 - smooth(-.7, -.1, d)))
    spot = smooth(.56, .66, X.noise(.11, 3)) * (1 - smooth(-.3, .2, -d)); col = mix(col, hexc('2b2f36')[None], spot * .85)
    col = mix(col, hexc('a9a59a')[None], (c == 'head') * smooth(1.02, 1.1, f)); col = mix(col, hexc('15161a')[None], X.near(0, 1.12, .39, .05))
    col = mix(col, hexc('3a3e44')[None], np.isin(c, ['ffl', 'in_ffl', 'fluke', 'in_fluke']) * .8)
    col = col * (.9 + .2 * X.noise(.02, 3))[:, None]; hgt = .002 * X.noise(.02, 3); rough = np.full(len(f), .55)
    m = X.mat == 'eye'; col[m] = hexc('0d0a08'); hgt[m] = 0; rough[m] = .1
    return col, hgt, rough


MATERIAL = 'creatures.Seals'; ATLAS = 'seals'; CELL = (2048, 1024, 0, 0, 1024, 1024); LOD_M = [16, 50, 160, 2000]
DATA = dict(name='Seal', kind='seal', what='asleep on the ice', length_m=2.4, height_m=.65, mass_kg=140, speeds=dict(walk=.7, toboggan=1.6, swim=2.5), herd=dict(min=3, max=40, young=0, spacing_m=2.6), habitat=['ice', 'cold sea'], diet='fish',
            senses=dict(notice_m=300, look_m=250, wake_m=0, flee_m=80, foot_notice_m=25, foot_flee_m=6), group_speed_variation=.15, turn_radius_m=.8, behaviour='Lies on the floes and lifts its head to look; an aircraft that comes low sends it humping to the edge and into the sea.', sounds=[])
