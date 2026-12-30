# The umbrella elephant of Highshade: our own, built large (6 m from trunk root to tail, 4 m at the shoulder), slate grey
# with a dusty back, great ears that stand out, long pale tusks and a trunk that lifts when it calls.
import numpy as np
from creature_core import Tube, Ell, P, horn, ball, orient, smooth
import creature_mammal as M

ID = 'elephant'; VOXEL = .016; SIZE = 2.2
J = {'root': (None, 0, 0, 0), 'hips': ('root', 0, -1.35, 2.75), 'spine1': ('hips', 0, -.6, 2.85), 'spine2': ('spine1', 0, .25, 2.9), 'chest': ('spine2', 0, 1.05, 2.85), 'breath': ('spine2', 0, .25, 2.3),
     'neck1': ('chest', 0, 1.7, 3.05), 'neck2': ('neck1', 0, 2.05, 3.25), 'head': ('neck2', 0, 2.35, 3.35), 'jaw': ('head', 0, 2.55, 2.8),
     'ear.L': ('head', .56, 2.30, 3.50),
     'tail1': ('hips', 0, -2.25, 2.95), 'tail2': ('tail1', 0, -2.45, 2.2),
     'thigh.L': ('hips', .62, -1.4, 2.45), 'shin.L': ('thigh.L', .68, -1.18, 1.45), 'foot.L': ('shin.L', .66, -1.48, .55), 'toes.L': ('foot.L', .66, -1.40, .15),
     'scap.L': ('chest', .55, 1.05, 3.0), 'arm.L': ('scap.L', .75, 1.35, 2.2), 'fore.L': ('arm.L', .72, .88, 1.4), 'hand.L': ('fore.L', .70, 1.18, .55), 'fingers.L': ('hand.L', .70, 1.22, .15)}
TIP = {'ear.L': (.80, 1.60, 3.2), 'head': (0, 3.25, 1.4), 'jaw': (0, 2.95, 2.4), 'tail2': (0, -2.52, 1.4), 'toes.L': (.66, -1.02, 0), 'fingers.L': (.70, 1.62, 0), 'breath': (0, .25, 1.4)}
PARTS = [
    Tube('axis', [(0, -2.35, 2.65, .12, .14, .14), (0, -2.10, 2.72, .70, .55, .75, 2.3), (0, -1.45, 2.78, 1.00, .86, 1.02, 2.3), (0, -.55, 2.62, 1.05, .66, 1.10, 2.3), (0, .35, 2.68, 1.08, .68, 1.12, 2.3), (0, 1.10, 2.92, .90, 1.02, 1.02, 2.2),
                  (0, 1.70, 3.02, .62, .68, .72), (0, 2.10, 3.24, .50, .52, .55), (0, 2.40, 3.36, .45, .45, .48)],
         k=.3, n=200, soft=.22, bones=['tail1', 'hips', 'spine1', 'spine2', 'chest', 'neck1', 'neck2'], sections=[('tail', (0, -2.10, 2.75)), ('body', (0, 1.65, 3.02)), ('neck', None)]),
    Tube('tail', [(0, -2.28, 2.98, .12, .12, .12), (0, -2.45, 2.3, .06, .06, .06), (0, -2.50, 1.55, .045, .045, .045), (0, -2.52, 1.35, .10, .10, .10), (0, -2.52, 1.12, .02, .02, .02)], k=.1, bones=['tail1', 'tail2'], n=30, soft=.05, group='tuft'),
    Tube('thigh', [(.40, -1.42, 2.75, .36, .55, .60), (.64, -1.36, 2.25, .38, .48, .52), (.70, -1.22, 1.75, .32, .36, .38), (.68, -1.18, 1.45, .28, .31, .31)], k=.28, bones=['thigh.L'], n=30, soft=.15, group='hind'),
    Tube('shin', [(.68, -1.19, 1.50, .28, .30, .30), (.67, -1.33, 1.05, .25, .27, .27), (.66, -1.47, .55, .25, .27, .26)], k=.14, bones=['shin.L'], n=24, soft=.1, group='hind'),
    Tube('foot', [(.66, -1.47, .58, .25, .26, .26), (.66, -1.44, .28, .27, .29, .28), (.66, -1.40, .10, .31, .36, .32, 2.4)], k=.12, bones=['foot.L', 'toes.L'], n=20, soft=.08, group='hind', cap=.3),
    Tube('shoulder', [(.48, .98, 3.05, .36, .55, .55), (.72, 1.25, 2.6, .36, .50, .50), (.76, 1.35, 2.2, .30, .36, .36)], k=.28, bones=['scap.L', 'arm.L'], n=24, soft=.15, group='fore'),
    Tube('arm', [(.75, 1.35, 2.22, .30, .34, .34), (.74, 1.10, 1.8, .28, .31, .31), (.72, .88, 1.40, .25, .27, .27)], k=.16, bones=['arm.L'], n=24, soft=.1, group='fore'),
    Tube('fore', [(.72, .89, 1.45, .25, .27, .27), (.71, 1.03, 1.0, .23, .25, .25), (.70, 1.18, .55, .24, .26, .25)], k=.13, bones=['fore.L'], n=24, soft=.09, group='fore'),
    Tube('hand', [(.70, 1.18, .58, .24, .25, .25), (.70, 1.21, .28, .27, .29, .28), (.70, 1.24, .10, .31, .36, .32, 2.4)], k=.12, bones=['hand.L', 'fingers.L'], n=20, soft=.08, group='fore', cap=.3),
    # the head: a high double dome, the trunk hanging from it to the ground in front
    Tube('skull', [(0, 2.20, 3.35, .50, .50, .45), (0, 2.55, 3.40, .56, .52, .50), (0, 2.85, 3.10, .38, .36, .40), (0, 3.02, 2.75, .26, .24, .26)], k=.14, bones=['head'], n=40, soft=.09, group='head'),
    Tube('trunk', [(0, 2.90, 3.00, .40, .36, .40), (0, 3.14, 2.45, .27, .26, .27), (0, 3.25, 1.82, .17, .17, .17), (0, 3.24, 1.20, .115, .115, .115), (0, 3.30, .75, .09, .09, .09), (0, 3.46, .62, .075, .075, .075)], k=.1, bones=['head'], n=50, soft=.05, group='trunk'),
    Tube('jaw', [(0, 2.45, 2.80, .30, .16, .22), (0, 2.75, 2.55, .20, .11, .14), (0, 2.95, 2.45, .10, .06, .08)], k=.08, bones=['jaw'], n=24, soft=.05, group='head'),
    # the ears: wide leaves lying back along the neck, folded over at the upper edge
    Tube('ear', [(.56, 2.22, 3.98, .16, .05, .05), (.74, 2.02, 3.74, .56, .045, .045), (.82, 1.82, 3.20, .72, .04, .04), (.80, 1.84, 2.72, .56, .04, .04), (.72, 2.00, 2.34, .30, .035, .035), (.62, 2.12, 2.04, .06, .03, .03)], k=.06, axis=(0, 1, 0), bones=['ear.L'], n=40, soft=.04, group='ear', cap=.8),
    Tube('fold', [(.52, 2.34, 3.92, .06, .06, .06), (.68, 2.18, 4.00, .085, .075, .075), (.84, 1.80, 3.90, .07, .06, .06), (.88, 1.42, 3.62, .03, .03, .03)], k=.07, bones=['ear.L'], n=20, soft=.03, group='ear'),
    Ell('dome', (.20, 2.42, 3.82), (.24, .26, .18), k=.16, group='head'), Ell('socket', (.505, 2.70, 3.22), (.05, .07, .055), k=.04, sub=True, group='head')]
EYE = dict(c=(.475, 2.70, 3.22), r=.055); LOOK = (1, -.55, 0); MOUTH_BACK = (0, 2.55, 2.75)


def hard(lod):
    out = []
    if lod < 2: v, f, t = ball(EYE['c'], EYE['r'], *[(10, 6), (5, 3)][lod]); out.append(('eye', 'eye', 'head', v, f, t))
    seg = [8, 6, 4, 3][lod]; v, f, t = horn([(.26, 2.80, 2.75), (.36, 3.15, 2.20), (.44, 3.50, 1.90), (.46, 3.90, 1.90), (.42, 4.18, 2.12)], [r * [1, 1, 1.2, 1.6][lod] for r in [.11, .095, .075, .05, 0]], seg, [9, 6, 4, 3][lod]); out.append(('tusk', 'horn', 'head', v, orient(v, f), t))
    return out


TRIS = (7200, 2000, 560, 150); REGION = (1024, 1024); DENSITY = {'head': 1.3, 'ear': .9, 'trunk': 1.0, 'eye+': 2.5, 'eye-': .4, 'sole': .4, 'in_hind': .6, 'in_fore': .6, 'tusk': .8}
FAR = 1.0
BREATH = ((0, .2, 2.3), (1.3, 1.7, 1.2), .5)


def importance(V):
    f, z = -V[:, 1], V[:, 2]; w = np.full(len(V), .34); w[z < 1.0] = .5; w[f > 2.0] = .62; return w


def chart_rules(c, p, n): return M.chart_rules(c, p, n, {'hind': ([0, .8, 1.5, 2.5], [.66, .66, .68, .55]), 'fore': ([0, .8, 1.5, 2.5], [.70, .70, .73, .62])})


LEGS = {'hind': (['thigh', 'shin', 'foot', 'toes'], 1), 'fore': (['arm', 'fore', 'hand', 'fingers'], -1)}


def clips(rig, Clip):
    from creature_common import standard
    W = {'hind.L': 0, 'fore.L': .25, 'hind.R': .5, 'fore.R': .75}
    out = standard(rig, Clip, dict(k=.5, q=1.2, shut=0, neckw=[1, 1], tail=-1, scap=6,
        idle=dict(T=8, yaw=12, head=-2), graze=dict(T=7, w=[1, 1], head=-14, z=.3, bow=10, kneel=.05, sweep=12, fade=1.2),
        walk=dict(v=1.35, T=1.4, phase=W, duty={'hind': .64, 'fore': .64}, lift={'hind': .20, 'fore': .24}, toe={'hind': 22, 'fore': 22}, foot={'hind': 14, 'fore': 30}, width={'hind': .10, 'fore': .08}, bob=.04, nod=2.0, head=-2, neck=-2, sway=1.0),
        run=dict(v=3.2, T=.95, phase=W, duty={'hind': .50, 'fore': .50}, lift={'hind': .30, 'fore': .34}, toe={'hind': 30, 'fore': 30}, foot={'hind': 18, 'fore': 36}, width={'hind': .12, 'fore': .1}, bob=.08, effort=1.5, sway=.7, nod=2.4, neck=4, head=6, note='a fast shuffling walk'),
        look=dict(T=6, neck=10, head=14, yaw=18, roll=6, body=1), call=dict(T=3.6, neck=16, head=42, gape=20, body=2, shake=.6, note='head thrown back, the trunk up, trumpeting')))
    from creature_rig import curve
    for c in out:
        if c.name == 'call': spread = 52 * curve([(0, 0), (.18, 1), (.75, 1), (.95, 0)], c.u)
        elif c.name == 'look': spread = 44 + 6 * c.sin()
        else: spread = 5 + 7 * np.clip(c.sin(2), 0, 1)
        c.add('ear.L', yaw=-spread); c.add('ear.R', yaw=spread); c.solve()
    return out


def paint(X):
    from creature_skin import hexc, mix, noise
    from creature_common import hardpaint
    z, f, d = X.z, X.f, X.dorsal; c = X.chart; n = len(z)
    col = mix(hexc('6e6a68') * np.ones((n, 3)), hexc('585450')[None], X.noise(.7, 3))
    col = mix(col, hexc('a0603c')[None], np.clip(smooth(.1, .9, d) * .7 * X.noise(.9, 3) + (1 - smooth(.3, 1.4, z)) * .75, 0, 1))      # red earth on the back and up the legs
    col = mix(col, hexc('a58478')[None], (c == 'ear') * smooth(.2, .9, -X.n[:, 1]) * .5)
    col = mix(col, hexc('a9908a')[None], (c == 'trunk') * (1 - smooth(1.2, 2.2, z)) * .4)
    col = col * (.9 + .2 * X.noise(.09, 3))[:, None]
    col = mix(col, hexc('151010')[None], X.near(.475, 2.70, 3.22, .09) * .85)
    wr = X.folds(z, .14, 4, 2.2) * np.isin(c, ['trunk', 'hind', 'fore', 'in_hind', 'in_fore']) + .7 * X.folds(z * .5 + f, .26, 4, 2.6) * np.isin(c, ['neck', 'body', 'ear']); h = .02 * X.noise(.09, 3) - .035 * wr; rough = np.full(n, .86)
    col *= (1 - .3 * np.clip(wr, 0, 1))[:, None]
    return hardpaint(X, np.clip(col, 0, 1), h, rough, '3a2008', claw=('3a332c', '201a14'), hornc=('e6dcc0', 'fff8e8'))


MATERIAL = 'creatures.Plain'; ATLAS = 'plain'; CELL = (2048, 2048, 0, 0, 1024, 1024); LOD_M = [40, 120, 380, 2400]
DATA = dict(name='Umbrella elephant', kind='elephant', what='the walking hills of the river plain', length_m=6.6, height_m=4.2, hip_height_m=3.2, mass_kg=9000, speeds=dict(walk=1.35, run=3.2), herd=dict(min=8, max=30, young=0, spacing_m=8), habitat=['river plain', 'water', 'open table'], diet='grazes and browses',
            senses=dict(notice_m=450, look_m=350, wake_m=280, flee_m=60, foot_notice_m=60, foot_flee_m=15), group_speed_variation=.08, turn_radius_m=4, behaviour='Walks its way in a line. An aircraft that passes low gets spread ears, raised trunks and a trumpet.',
            sounds=[dict(id='call', what='a trumpet', clips=['call'], hear_m=2000), dict(id='step', what='soft heavy feet', clips=['walk', 'run'], hear_m=120)])
