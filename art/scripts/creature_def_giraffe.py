# The table giraffe of Highshade: our own, built large (9.5 m to the horns), so that its neck stands above the umbrella trees
# and is seen a kilometre off; cream with big warm brown patches.
import numpy as np
from creature_core import Tube, Ell, P, horn, ball, orient, smooth
import creature_mammal as M

ID = 'giraffe'; VOXEL = .016; SIZE = 2.6
J = {'root': (None, 0, 0, 0), 'hips': ('root', 0, -.95, 3.55), 'spine1': ('hips', 0, -.35, 3.75), 'spine2': ('spine1', 0, .25, 3.95), 'chest': ('spine2', 0, .85, 4.15), 'breath': ('spine2', 0, .25, 3.4),
     'neck1': ('chest', 0, 1.30, 4.60), 'neck2': ('neck1', 0, 1.75, 5.60), 'neck3': ('neck2', 0, 2.15, 6.60), 'neck4': ('neck3', 0, 2.50, 7.55), 'head': ('neck4', 0, 2.75, 8.40), 'jaw': ('head', 0, 2.95, 8.22),
     'tail1': ('hips', 0, -1.50, 3.60), 'tail2': ('tail1', 0, -1.72, 2.60),
     'thigh.L': ('hips', .40, -1.0, 3.25), 'shin.L': ('thigh.L', .46, -.72, 2.25), 'foot.L': ('shin.L', .44, -1.18, 1.35), 'toes.L': ('foot.L', .44, -1.02, .18),
     'scap.L': ('chest', .34, .85, 4.05), 'arm.L': ('scap.L', .46, 1.20, 3.10), 'fore.L': ('arm.L', .44, .70, 2.35), 'hand.L': ('fore.L', .44, 1.00, 1.20), 'fingers.L': ('hand.L', .44, 1.05, .18)}
TIP = {'head': (0, 3.65, 8.05), 'jaw': (0, 3.52, 7.95), 'tail2': (0, -1.80, 1.75), 'toes.L': (.44, -.80, 0), 'fingers.L': (.44, 1.32, 0), 'breath': (0, .25, 2.8)}
PARTS = [
    Tube('axis', [(0, -1.60, 3.35, .10, .12, .12), (0, -1.40, 3.45, .48, .38, .50), (0, -.90, 3.55, .62, .48, .70, 2.2), (0, -.20, 3.60, .58, .52, .78, 2.2), (0, .55, 3.80, .62, .70, .92, 2.2), (0, 1.00, 4.10, .50, .68, .80),
                  (0, 1.40, 4.80, .34, .44, .46), (0, 1.80, 5.75, .25, .31, .32), (0, 2.18, 6.70, .21, .25, .26), (0, 2.50, 7.60, .18, .21, .22), (0, 2.72, 8.30, .17, .19, .19), (0, 2.82, 8.50, .15, .15, .15)],
         k=.22, n=240, soft=.16, bones=['tail1', 'hips', 'spine1', 'spine2', 'chest', 'neck1', 'neck2', 'neck3', 'neck4'], sections=[('tail', (0, -1.40, 3.45)), ('body', (0, 1.20, 4.45)), ('neck', None)]),
    Tube('tail', [(0, -1.52, 3.62, .08, .08, .08), (0, -1.72, 2.7, .045, .045, .045), (0, -1.77, 2.15, .035, .035, .035), (0, -1.80, 1.90, .11, .11, .11), (0, -1.81, 1.55, .02, .02, .02)], k=.09, bones=['tail1', 'tail2'], n=24, soft=.04, group='tuft'),
    Tube('thigh', [(.26, -1.0, 3.55, .22, .42, .46), (.42, -.94, 3.05, .26, .40, .42), (.48, -.80, 2.60, .20, .27, .28), (.46, -.72, 2.25, .14, .17, .18)], k=.2, bones=['thigh.L'], n=30, soft=.11, group='hind'),
    Tube('shin', [(.46, -.73, 2.30, .13, .16, .16), (.45, -.94, 1.85, .10, .12, .14), (.44, -1.17, 1.37, .11, .13, .12)], k=.09, bones=['shin.L'], n=24, soft=.06, group='hind'),
    Tube('foot', [(.44, -1.18, 1.40, .09, .11, .11), (.44, -1.12, .85, .075, .085, .085), (.44, -1.04, .30, .085, .095, .09)], k=.07, bones=['foot.L'], n=24, soft=.05, group='hind'),
    Tube('pastern', [(.44, -1.04, .32, .09, .10, .095), (.44, -.98, .09, .13, .17, .13)], k=.07, bones=['toes.L'], n=14, soft=.04, group='hind', cap=.3),
    Tube('shoulder', [(.28, .80, 4.30, .18, .40, .40), (.44, 1.05, 3.60, .24, .40, .40), (.48, 1.20, 3.10, .19, .26, .26)], k=.2, bones=['scap.L', 'arm.L'], n=24, soft=.12, group='fore'),
    Tube('arm', [(.46, 1.20, 3.12, .18, .22, .24), (.45, .95, 2.72, .17, .19, .21), (.44, .72, 2.35, .13, .15, .15)], k=.13, bones=['arm.L'], n=24, soft=.08, group='fore'),
    Tube('fore', [(.44, .72, 2.38, .12, .14, .14), (.44, .86, 1.80, .09, .10, .10), (.44, 1.00, 1.25, .10, .12, .11)], k=.08, bones=['fore.L'], n=24, soft=.06, group='fore'),
    Tube('hand', [(.44, 1.00, 1.28, .085, .10, .10), (.44, 1.02, .75, .072, .08, .08), (.44, 1.05, .30, .085, .095, .09)], k=.065, bones=['hand.L'], n=24, soft=.045, group='fore'),
    Tube('paw', [(.44, 1.05, .32, .09, .10, .095), (.44, 1.11, .09, .13, .17, .13)], k=.07, bones=['fingers.L'], n=14, soft=.04, group='fore', cap=.3),
    Tube('skull', [(0, 2.68, 8.45, .19, .19, .18), (0, 2.95, 8.42, .20, .18, .19), (0, 3.20, 8.28, .14, .12, .14), (0, 3.45, 8.14, .11, .10, .10), (0, 3.62, 8.08, .07, .07, .06)], k=.07, bones=['head'], n=40, soft=.04, group='head'),
    Tube('jaw', [(0, 2.85, 8.20, .13, .06, .09), (0, 3.20, 8.07, .09, .05, .06), (0, 3.52, 7.97, .05, .035, .04)], k=.03, bones=['jaw'], n=30, soft=.02, group='head'),
    Tube('ear', [(.16, 2.70, 8.55, .02, .06, .06), (.38, 2.62, 8.62, .018, .12, .12), (.55, 2.58, 8.63, .008, .04, .04)], k=.05, axis=(0, 1, 0), bones=['head'], n=20, soft=.02, group='ear', cap=.8),
    Ell('socket', (.19, 3.0, 8.46), (.04, .055, .045), k=.03, sub=True, group='head')]
EYE = dict(c=(.165, 3.0, 8.46), r=.05); LOOK = (1, -.45, 0); MOUTH_BACK = (0, 3.05, 8.18)


def hard(lod):
    out = []
    if lod < 2: v, f, t = ball(EYE['c'], EYE['r'], *[(10, 6), (5, 3)][lod]); out.append(('eye', 'eye', 'head', v, f, t))
    if lod < 2:
        for nm, bn, x, fr in (('hoof', 'toes.L', .44, -.98), ('paw', 'fingers.L', .44, 1.11)):
            v, f, t = horn([(x, fr - .06, .17), (x, fr + .04, .09), (x, fr + .11, .022)], [.14, .135, .09], [6, 4][lod], [2, 1][lod], tip=False); out.append((f'{nm}0', 'claw', bn, v, orient(v, f), t))
    seg = [6, 5, 4, 3][lod]; v, f, t = horn([(.09, 2.76, 8.58), (.12, 2.68, 8.88), (.13, 2.62, 9.12)], [.07, .06, .05 if lod < 3 else .07], seg, [4, 3, 2, 1][lod], tip=False); out.append(('horn', 'claw', 'head', v, orient(v, f), t))
    return out


TRIS = (6600, 1800, 520, 140); REGION = (1024, 1024); DENSITY = {'head': 1.5, 'ear': 1.0, 'eye+': 2.5, 'eye-': .4, 'sole': .4, 'in_hind': .6, 'in_fore': .6, 'horn': .6, 'hoof0': .6, 'paw0': .6}
FAR = 1.0
BREATH = ((0, .25, 3.4), (.9, 1.3, 1.1), .5)


def importance(V):
    f, z = -V[:, 1], V[:, 2]; w = np.full(len(V), .36); w[z < 1.6] = .55; w[z > 7.6] = .62; return w


def chart_rules(c, p, n): return M.chart_rules(c, p, n, {'hind': ([0, 1.3, 2.3, 3.2], [.44, .44, .46, .36]), 'fore': ([0, 1.3, 2.3, 3.2], [.44, .44, .45, .40])})


LEGS = {'hind': (['thigh', 'shin', 'foot', 'toes'], 1), 'fore': (['arm', 'fore', 'hand', 'fingers'], -1)}


def clips(rig, Clip):
    from creature_common import standard
    W = {'hind.L': 0, 'fore.L': .2, 'hind.R': .5, 'fore.R': .7}; G = {'hind.L': 0, 'hind.R': .12, 'fore.L': .5, 'fore.R': .62}
    return standard(rig, Clip, dict(k=.8, q=1.2, shut=0, neckw=[.6, .9, 1, 1.1], tail=-2, scap=6,
        idle=dict(T=9, yaw=18, head=-2), graze=dict(T=8, w=[1, 1, .7, .5], head=10, z=5.2, bow=4, kneel=.02, sweep=10, fade=1.4),
        walk=dict(v=1.45, T=1.7, phase=W, duty={'hind': .62, 'fore': .62}, lift={'hind': .25, 'fore': .3}, toe={'hind': 30, 'fore': 30}, foot={'hind': 14, 'fore': 34}, width={'hind': .06, 'fore': .03}, bob=.05, nod=1.4, head=0, neck=-6),
        run=dict(v=5.5, T=1.0, phase=G, duty={'hind': .30, 'fore': .30}, lift={'hind': .55, 'fore': .6}, toe={'hind': 40, 'fore': 40}, foot={'hind': 22, 'fore': 48}, width={'hind': .1, 'fore': .05}, bob=.16, bobph=.6, effort=1.6, sway=.3, nod=1.6, neck=-10, head=6, note='the slow-looking gallop'),
        look=dict(T=6, neck=4, head=6, yaw=22, roll=6, body=0), call=dict(T=3.0, neck=8, head=18, gape=16, body=1, shake=.3, note='a low cough')))


def paint(X):
    from creature_skin import hexc, mix, noise
    from creature_common import hardpaint
    z, f, d = X.z, X.f, X.dorsal; c = X.chart; n = len(z)
    dome, r, edge = X.scales(np.where(z > 4.6, .34, np.where(z > 1.6, .48, .20)), 5)
    cream = mix(hexc('f0e2ba') * np.ones((n, 3)), hexc('dcc692')[None], X.noise(.4, 3)); patch = mix(hexc('8a4a1e') * np.ones((n, 3)), hexc('64300f')[None], r)
    k = smooth(.22, .34, edge) * smooth(.5, 1.6, z + .5 * (X.noise(.3, 2) - .5))
    col = mix(cream, patch, k); col = mix(col, hexc('f4ead0')[None], (1 - smooth(-.85, -.45, d)) * (z > 2.6) * .7)
    col = mix(col, hexc('5a3a1c')[None], (c == 'neck') * smooth(.75, .97, d))           # the mane
    col = mix(col, hexc('2a1c10')[None], (c == 'tuft') * (1 - smooth(2.0, 2.4, z)) + X.near(0, 3.62, 8.08, .16) * .8)
    col = col * (.9 + .2 * X.noise(.05, 3))[:, None]
    col = mix(col, hexc('120c08')[None], X.near(.165, 3.0, 8.46, .08) * .9)
    h = .004 * X.noise(.05, 3); rough = np.full(n, .84)
    return hardpaint(X, np.clip(col, 0, 1), h, rough, '241406', claw=('5a4632', '241a10'), hornc=('cdbb92', 'f6f0dc'))


MATERIAL = 'creatures.Plain'; ATLAS = 'plain'; CELL = (2048, 2048, 1024, 0, 1024, 1024); LOD_M = [40, 120, 380, 2400]
DATA = dict(name='Table giraffe', kind='giraffe', what='the tallest thing on the open table', length_m=5.3, height_m=9.2, hip_height_m=3.6, mass_kg=2400, speeds=dict(walk=1.45, run=5.5), herd=dict(min=3, max=16, young=0, spacing_m=9), habitat=['umbrella groves', 'open table'], diet='browses the umbrella trees',
            senses=dict(notice_m=600, look_m=450, wake_m=300, flee_m=80, foot_notice_m=80, foot_flee_m=25), group_speed_variation=.1, turn_radius_m=3.5, behaviour='Watches from far off over the trees; canters away from a low pass.',
            sounds=[dict(id='step', what='long soft strides', clips=['walk', 'run'], hear_m=80), dict(id='call', what='a low cough', clips=['call'], hear_m=200)])
