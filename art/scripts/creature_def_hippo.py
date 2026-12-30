# The river horse of Highshade: a hippopotamus of our own, 5 m long, slate with pink folds, ears and eye ridges standing high
# so that the head shows over the water, and a mouth that gapes wide with pale tusks when it calls.
import numpy as np
from creature_core import Tube, Ell, P, horn, ball, orient, smooth
import creature_mammal as M

ID = 'hippo'; VOXEL = .011; SIZE = 1.5
J = {'root': (None, 0, 0, 0), 'hips': ('root', 0, -1.0, 1.25), 'spine1': ('hips', 0, -.45, 1.28), 'spine2': ('spine1', 0, .15, 1.28), 'chest': ('spine2', 0, .70, 1.28), 'breath': ('spine2', 0, .15, 1.0),
     'neck1': ('chest', 0, 1.20, 1.36), 'neck2': ('neck1', 0, 1.50, 1.42), 'head': ('neck2', 0, 1.78, 1.50), 'jaw': ('head', 0, 1.88, 1.30),
     'tail1': ('hips', 0, -1.62, 1.40), 'tail2': ('tail1', 0, -1.78, 1.15),
     'thigh.L': ('hips', .45, -1.05, 1.05), 'shin.L': ('thigh.L', .52, -.86, .68), 'foot.L': ('shin.L', .50, -1.12, .36), 'toes.L': ('foot.L', .50, -1.04, .10),
     'scap.L': ('chest', .40, .72, 1.32), 'arm.L': ('scap.L', .54, .98, .98), 'fore.L': ('arm.L', .54, .72, .68), 'hand.L': ('fore.L', .52, .84, .36), 'fingers.L': ('hand.L', .52, .88, .10)}
TIP = {'head': (0, 2.62, 1.34), 'jaw': (0, 2.54, 1.12), 'tail2': (0, -1.84, .95), 'toes.L': (.50, -.82, 0), 'fingers.L': (.52, 1.12, 0), 'breath': (0, .15, .6)}
PARTS = [
    Tube('axis', [(0, -1.72, 1.25, .08, .09, .09), (0, -1.50, 1.30, .48, .36, .48, 2.3), (0, -1.05, 1.28, .70, .48, .66, 2.3), (0, -.40, 1.18, .78, .48, .72, 2.3), (0, .25, 1.18, .76, .50, .70, 2.3), (0, .80, 1.28, .64, .52, .62, 2.2),
                  (0, 1.20, 1.36, .44, .44, .48), (0, 1.55, 1.44, .34, .34, .38), (0, 1.80, 1.50, .30, .28, .30)],
         k=.2, n=200, soft=.15, bones=['tail1', 'hips', 'spine1', 'spine2', 'chest', 'neck1', 'neck2'], sections=[('tail', (0, -1.50, 1.30)), ('body', (0, 1.15, 1.35)), ('neck', None)]),
    Tube('tail', [(0, -1.66, 1.42, .08, .08, .08), (0, -1.78, 1.18, .05, .05, .05), (0, -1.83, .96, .035, .035, .035)], k=.07, bones=['tail1', 'tail2'], n=20, soft=.03, group='tuft'),
    Tube('thigh', [(.30, -1.08, 1.30, .24, .36, .38), (.48, -1.02, 1.05, .28, .36, .40), (.53, -.92, .84, .22, .26, .27), (.52, -.86, .68, .17, .20, .20)], k=.18, bones=['thigh.L'], n=30, soft=.1, group='hind'),
    Tube('shin', [(.52, -.87, .70, .17, .19, .19), (.51, -.98, .54, .16, .17, .17), (.50, -1.11, .35, .155, .165, .16)], k=.08, bones=['shin.L'], n=24, soft=.06, group='hind'),
    Tube('foot', [(.50, -1.11, .38, .15, .16, .16), (.50, -1.08, .18, .165, .18, .17), (.50, -1.04, .07, .185, .22, .19, 2.4)], k=.07, bones=['foot.L', 'toes.L'], n=20, soft=.05, group='hind', cap=.3),
    Tube('shoulder', [(.34, .68, 1.40, .24, .34, .34), (.52, .88, 1.14, .27, .34, .34), (.55, .98, .96, .21, .24, .24)], k=.18, bones=['scap.L', 'arm.L'], n=24, soft=.1, group='fore'),
    Tube('arm', [(.54, .98, .98, .20, .23, .23), (.55, .84, .82, .19, .21, .21), (.54, .72, .68, .165, .18, .18)], k=.1, bones=['arm.L'], n=24, soft=.07, group='fore'),
    Tube('fore', [(.54, .72, .70, .165, .175, .175), (.53, .78, .53, .155, .165, .165), (.52, .84, .36, .155, .165, .165)], k=.08, bones=['fore.L'], n=24, soft=.05, group='fore'),
    Tube('hand', [(.52, .84, .38, .15, .16, .16), (.52, .87, .19, .165, .18, .17), (.52, .90, .07, .185, .22, .19, 2.4)], k=.07, bones=['hand.L', 'fingers.L'], n=20, soft=.05, group='fore', cap=.3),
    # the great head: a broad square muzzle, a deep lower jaw
    Tube('skull', [(0, 1.68, 1.54, .32, .24, .26), (0, 1.92, 1.56, .30, .20, .22), (0, 2.15, 1.45, .24, .16, .17), (0, 2.38, 1.40, .34, .18, .16, 2.8), (0, 2.58, 1.37, .31, .15, .13, 2.8), (0, 2.66, 1.34, .14, .08, .08)], k=.08, bones=['head'], n=60, soft=.05, group='head'),
    Tube('jaw', [(0, 1.75, 1.26, .27, .13, .17), (0, 2.05, 1.19, .23, .10, .14), (0, 2.34, 1.15, .28, .09, .12, 2.6), (0, 2.54, 1.15, .24, .07, .09, 2.6)], k=.04, bones=['jaw'], n=40, soft=.03, group='head'),
    Ell('brow', (.19, 1.93, 1.76), (.085, .12, .08), k=.06, group='head'), Ell('socket', (.262, 1.96, 1.74), (.035, .045, .04), k=.02, sub=True, group='head'),
    Ell('nostril', (.13, 2.56, 1.51), (.08, .09, .05), k=.04, group='head'),
    Tube('ear', [(.21, 1.68, 1.76, .02, .05, .05), (.28, 1.66, 1.88, .014, .07, .07), (.31, 1.65, 1.97, .006, .02, .02)], k=.04, axis=(0, 1, 0), bones=['head'], n=16, soft=.02, group='ear')]
EYE = dict(c=(.245, 1.96, 1.745), r=.036); LOOK = (1, -.45, 0); MOUTH_BACK = (0, 1.90, 1.32)


def hard(lod):
    out = []
    if lod < 2: v, f, t = ball(EYE['c'], EYE['r'], *[(10, 6), (5, 3)][lod]); out.append(('eye', 'eye', 'head', v, f, t))
    if lod < 3:
        v, f, t = horn([(.19, 2.44, 1.20), (.22, 2.50, 1.36), (.23, 2.52, 1.46)], [.05, .04, 0], [6, 4, 3][lod], [3, 2, 1][lod]); out.append(('tusk', 'tooth', 'jaw', v, orient(v, f), t))
    return out


TRIS = (6600, 1800, 500, 130); REGION = (1024, 1024); DENSITY = {'head': 1.6, 'ear': 1.2, 'eye+': 2.5, 'eye-': .4, 'sole': .4, 'in_hind': .6, 'in_fore': .6, 'tusk': .6}
FAR = 1.0
BREATH = ((0, .1, .9), (1.0, 1.2, .8), .6)


def importance(V):
    f, z = -V[:, 1], V[:, 2]; w = np.full(len(V), .34); w[z < .6] = .55; w[f > 1.6] = .62; return w


def chart_rules(c, p, n): return M.chart_rules(c, p, n, {'hind': ([0, .4, .7, 1.2], [.50, .50, .52, .42]), 'fore': ([0, .4, .7, 1.2], [.52, .52, .54, .46])})


LEGS = {'hind': (['thigh', 'shin', 'foot', 'toes'], 1), 'fore': (['arm', 'fore', 'hand', 'fingers'], -1)}


def clips(rig, Clip):
    from creature_common import standard
    W = {'hind.L': 0, 'fore.L': .25, 'hind.R': .5, 'fore.R': .75}; G = {'hind.L': 0, 'fore.R': .1, 'hind.R': .5, 'fore.L': .6}
    return standard(rig, Clip, dict(k=.5, q=1.0, shut=0, neckw=[1, 1], tail=-1, scap=6,
        idle=dict(T=8, yaw=14, head=-2), graze=dict(T=7, w=[1.2, 1], head=-20, z=.05, bow=12, kneel=.12, sweep=14, fade=1.0),
        walk=dict(v=.95, T=1.25, phase=W, duty={'hind': .68, 'fore': .68}, lift={'hind': .12, 'fore': .12}, toe={'hind': 24, 'fore': 24}, foot={'hind': 12, 'fore': 22}, width={'hind': .04, 'fore': .02}, bob=.03, nod=1.5, head=-2, neck=-4),
        run=dict(v=3.6, T=.66, phase=G, duty={'hind': .34, 'fore': .34}, lift={'hind': .18, 'fore': .2}, toe={'hind': 36, 'fore': 36}, foot={'hind': 18, 'fore': 32}, width={'hind': .06, 'fore': .03}, bob=.09, bobph=.6, effort=1.6, sway=.6, nod=1.6, neck=-4, note='a heavy trot'),
        look=dict(T=6, neck=8, head=8, yaw=18, roll=8, body=1), call=dict(T=4.0, neck=10, head=26, gape=58, open=[(0, 0), (.18, 0), (.34, 1), (.70, 1), (.86, 0)], body=2, shake=.4, note='the great yawn and bellow, the mouth wide open')))


def paint(X):
    from creature_skin import hexc, mix, noise
    from creature_common import hardpaint, mouthpaint
    z, f, d = X.z, X.f, X.dorsal; c = X.chart; n = len(z)
    col = mix(hexc('5d5258') * np.ones((n, 3)), hexc('4a4248')[None], X.noise(.5, 3))
    col = mix(col, hexc('d09088')[None], np.clip((1 - smooth(-.6, .05, d)) + (c == 'head') * (1 - smooth(1.15, 1.42, z)) + (c == 'neck') * (1 - smooth(1.0, 1.3, z)), 0, 1) * .9)
    col = mix(col, hexc('b98079')[None], np.clip((c == 'ear') * smooth(.2, .9, -X.n[:, 1]) + X.near(.245, 1.96, 1.745, .16) + X.near(.13, 2.56, 1.50, .12) * .7 + X.near(0, 2.3, 1.22, .35) * (c == 'head'), 0, 1) * .8)
    col = col * (.9 + .2 * X.noise(.06, 3))[:, None]
    col = mix(col, hexc('140d0c')[None], X.near(.245, 1.96, 1.745, .055) * .85)
    h = .004 * X.noise(.05, 3) - .008 * X.folds(z * .7 + f * .3, .14, 5, 3) * smooth(.7, 1.3, f); rough = .22 + .2 * X.noise(.15, 3)
    col, h, rough = mouthpaint(X, col, h, rough, 'c06a66', '8a3a3c')
    return hardpaint(X, np.clip(col, 0, 1), h, rough, '3a1c06', claw=('3a2f28', '17120e'), hornc=('cdbb92', 'f6f0dc'))


MATERIAL = 'creatures.River'; ATLAS = 'river'; CELL = (2048, 1024, 0, 0, 1024, 1024); LOD_M = [28, 85, 260, 1600]
DATA = dict(name='River horse', kind='hippopotamus', what='the great bathers of the deep pools', length_m=4.6, height_m=2.1, hip_height_m=1.4, mass_kg=3200, speeds=dict(walk=.95, run=3.6), herd=dict(min=4, max=20, young=0, spacing_m=5), habitat=['pool', 'river bank'], diet='grazes',
            senses=dict(notice_m=300, look_m=220, wake_m=180, flee_m=80, foot_notice_m=30, foot_flee_m=10), group_speed_variation=.1, turn_radius_m=2.6, behaviour='Lies in the pools with eyes and ears out; gapes and bellows when an aircraft comes near.',
            sounds=[dict(id='call', what='a honking bellow', clips=['call'], hear_m=900), dict(id='step', what='heavy feet', clips=['walk', 'run'], hear_m=120)])
