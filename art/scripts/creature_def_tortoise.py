# The cinder tortoise of Emberhorn: a giant of our own, 3.6 m from beak to tail and 2 m to the top of a high dome of dark
# plates, each with a pale middle and pale seams, so that the shell reads as a shell from the air against black sand and green.
import numpy as np
from creature_core import Tube, Ell, P, horn, ball, orient, smooth
import creature_mammal as M

ID = 'tortoise'; VOXEL = .011; SIZE = 1.3
J = {'root': (None, 0, 0, 0), 'hips': ('root', 0, -.75, .95), 'spine1': ('hips', 0, -.30, 1.0), 'spine2': ('spine1', 0, .20, 1.0), 'chest': ('spine2', 0, .65, .95), 'breath': ('spine2', 0, .1, .8),
     'neck1': ('chest', 0, 1.15, .88), 'neck2': ('neck1', 0, 1.50, 1.10), 'head': ('neck2', 0, 1.80, 1.34), 'jaw': ('head', 0, 1.92, 1.26),
     'tail1': ('hips', 0, -1.35, .78), 'tail2': ('tail1', 0, -1.55, .66),
     'thigh.L': ('hips', .62, -.80, .85), 'shin.L': ('thigh.L', .82, -.66, .52), 'foot.L': ('shin.L', .80, -.90, .28), 'toes.L': ('foot.L', .80, -.84, .09),
     'scap.L': ('chest', .55, .72, .98), 'arm.L': ('scap.L', .80, .92, .78), 'fore.L': ('arm.L', .90, .72, .52), 'hand.L': ('fore.L', .82, .88, .28), 'fingers.L': ('hand.L', .82, .94, .09)}
TIP = {'head': (0, 2.20, 1.34), 'jaw': (0, 2.12, 1.22), 'tail2': (0, -1.70, .55), 'toes.L': (.80, -.66, 0), 'fingers.L': (.82, 1.14, 0), 'breath': (0, .1, .55)}
PARTS = [
    Tube('axis', [(0, -1.55, .66, .05, .06, .06), (0, -1.30, .80, .25, .22, .24), (0, -.80, .92, .62, .40, .40), (0, -.20, .98, .75, .45, .46), (0, .40, .98, .70, .42, .44), (0, .90, .92, .45, .32, .34),
                  (0, 1.20, .92, .20, .20, .22), (0, 1.48, 1.08, .15, .15, .17), (0, 1.70, 1.26, .13, .13, .14), (0, 1.85, 1.34, .12, .12, .12)],
         k=.16, n=200, soft=.12, bones=['tail2', 'tail1', 'hips', 'spine1', 'spine2', 'chest', 'neck1', 'neck2'], sections=[('tail', (0, -1.30, .80)), ('body', (0, 1.15, .92)), ('neck', None)]),
    # the shell: a high dome with a rim all round, over the hips and the chest
    Ell('dome', (0, -.15, 1.28), (.98, 1.22, .78), k=.06, group='shell', bone='spine2'), Ell('rim', (0, -.15, 1.02), (1.10, 1.36, .20), k=.06, group='shell', bone='spine2'),
    Tube('thigh', [(.48, -.80, .95, .20, .24, .26), (.70, -.76, .72, .23, .25, .26), (.82, -.67, .52, .18, .19, .20)], k=.12, bones=['thigh.L'], n=30, soft=.08, group='hind'),
    Tube('shin', [(.82, -.67, .54, .18, .19, .19), (.81, -.78, .40, .17, .18, .18), (.80, -.89, .27, .165, .175, .17)], k=.09, bones=['shin.L'], n=24, soft=.06, group='hind'),
    Tube('foot', [(.80, -.89, .30, .16, .17, .17), (.80, -.87, .14, .17, .19, .18), (.80, -.84, .06, .185, .22, .19, 2.4)], k=.07, bones=['foot.L', 'toes.L'], n=20, soft=.05, group='hind', cap=.3),
    Tube('shoulder', [(.45, .70, 1.02, .20, .24, .24), (.68, .86, .88, .21, .25, .25), (.80, .92, .76, .18, .20, .20)], k=.12, bones=['scap.L', 'arm.L'], n=24, soft=.08, group='fore'),
    Tube('arm', [(.79, .92, .78, .18, .20, .20), (.88, .82, .64, .17, .19, .19), (.90, .73, .52, .16, .17, .17)], k=.09, bones=['arm.L'], n=24, soft=.06, group='fore'),
    Tube('fore', [(.90, .73, .53, .155, .165, .165), (.86, .80, .40, .15, .16, .16), (.82, .88, .28, .155, .165, .165)], k=.08, bones=['fore.L'], n=24, soft=.05, group='fore'),
    Tube('hand', [(.82, .88, .30, .15, .16, .16), (.82, .92, .15, .17, .19, .18), (.82, .95, .06, .185, .22, .19, 2.4)], k=.07, bones=['hand.L', 'fingers.L'], n=20, soft=.05, group='fore', cap=.3),
    Tube('skull', [(0, 1.74, 1.34, .14, .13, .13), (0, 1.90, 1.37, .175, .14, .14), (0, 2.04, 1.35, .14, .11, .11), (0, 2.17, 1.31, .08, .075, .07), (0, 2.22, 1.28, .03, .035, .035)], k=.05, bones=['head'], n=40, soft=.03, group='head'),
    Tube('jaw', [(0, 1.82, 1.24, .12, .05, .08), (0, 2.00, 1.23, .095, .045, .07), (0, 2.15, 1.23, .045, .03, .045)], k=.025, bones=['jaw'], n=30, soft=.015, group='head'),
    Ell('brow', (.115, 1.96, 1.45), (.05, .08, .035), k=.04, group='head'), Ell('socket', (.165, 1.98, 1.385), (.03, .045, .035), k=.02, sub=True, group='head'), Ell('nostril', (.035, 2.22, 1.33), (.014, .018, .014), k=.012, sub=True, group='head')]
EYE = dict(c=(.14, 1.98, 1.385), r=.034); LOOK = (1, -.45, 0); MOUTH_BACK = (0, 1.90, 1.27)


def hard(lod):
    out = []
    if lod < 2: v, f, t = ball(EYE['c'], EYE['r'], *[(10, 6), (5, 3)][lod]); out.append(('eye', 'eye', 'head', v, f, t))
    if lod < 2:
        for nm, bn, x, fr in (('hoof', 'toes.L', .80, -.84), ('paw', 'fingers.L', .82, .95)):
            for i, dx in enumerate((-.10, 0, .10)):
                v, f, t = horn([(x + dx, fr + .13, .08), (x + dx * 1.15, fr + .22, .05), (x + dx * 1.25, fr + .29, .015)], [.04, .03, 0], [5, 4][lod], [2, 1][lod]); out.append((f'{nm}{i}', 'claw', bn, v, orient(v, f), t))
    return out


TRIS = (6600, 1800, 500, 130); REGION = (1024, 1024); DENSITY = {'shell': 1.3, 'head': 1.6, 'eye+': 2.5, 'eye-': .4, 'sole': .4, 'in_hind': .6, 'in_fore': .6, **{f'{n}{i}': .5 for n in ('hoof', 'paw') for i in range(3)}}
FAR = 1.0
BREATH = ((0, .1, .75), (.8, 1.0, .5), .5)


def importance(V):
    f, z = -V[:, 1], V[:, 2]; w = np.full(len(V), .34); w[z < .5] = .55; w[f > 1.6] = .62; return w


def chart_rules(c, p, n): return M.chart_rules(c, p, n, {'hind': ([0, .3, .5, .9], [.80, .80, .82, .65]), 'fore': ([0, .3, .5, .9], [.82, .82, .90, .70])})


LEGS = {'hind': (['thigh', 'shin', 'foot', 'toes'], 1), 'fore': (['arm', 'fore', 'hand', 'fingers'], -1)}


def clips(rig, Clip):
    from creature_common import standard
    W = {'hind.L': 0, 'fore.L': .25, 'hind.R': .5, 'fore.R': .75}
    return standard(rig, Clip, dict(k=.5, q=1.2, shut=0, neckw=[1, 1], tail=-1, scap=4,
        idle=dict(T=9, yaw=22, head=-3), graze=dict(T=8, w=[1.2, 1], head=-20, z=.05, bow=6, kneel=.04, sweep=10, fade=1.2),
        walk=dict(v=.45, T=1.7, phase=W, duty={'hind': .74, 'fore': .74}, lift={'hind': .10, 'fore': .11}, toe={'hind': 20, 'fore': 20}, foot={'hind': 10, 'fore': 18}, width={'hind': .02, 'fore': .02}, bob=.02, nod=1.4, head=-2, neck=-4, sway=1.2),
        run=dict(v=.85, T=1.15, phase=W, duty={'hind': .68, 'fore': .68}, lift={'hind': .13, 'fore': .14}, toe={'hind': 24, 'fore': 24}, foot={'hind': 12, 'fore': 22}, width={'hind': .02, 'fore': .02}, bob=.03, nod=2.0, neck=-10, sway=1.5, note='as fast as it goes'),
        look=dict(T=6, neck=22, head=8, yaw=24, roll=8, body=1), call=dict(T=3.2, neck=14, head=18, gape=18, body=2, shake=.4, note='a long groan from 28% to 74%')))


def paint(X):
    from creature_skin import hexc, mix, noise
    from creature_common import hardpaint
    z, f, d = X.z, X.f, X.dorsal; c = X.chart; n = len(z); shell = c == 'shell'
    skin = mix(hexc('6a6258') * np.ones((n, 3)), hexc('4d463e')[None], X.noise(.25, 3)); e = X.scales(np.full(n, .055))[0]; skin *= (.72 + .34 * e)[:, None]
    # the plates: big ones in rows, dark olive-black, a pale amber middle each and pale seams between
    dome, r, edge = X.scales(np.full(n, .46), 3)
    col = mix(hexc('2c261c') * np.ones((n, 3)), hexc('473b25')[None], X.noise(.2, 3)); col = mix(col, hexc('d9b56a')[None], smooth(.45, .95, edge) * .85); col = mix(col, hexc('f0dcae')[None], 1 - smooth(.02, .10, edge))
    col = mix(col, hexc('c9a662')[None], smooth(.5, .7, -(z - 1.12) * 4) * .7)      # the pale rim
    col = np.where(shell[:, None], col * (.85 + .3 * X.noise(.04, 3))[:, None], skin)
    head = c == 'head'; col = mix(col, hexc('a39074')[None], head * X.near(0, 2.05, 1.24, .22) * .8)
    col = mix(col, hexc('14100c')[None], X.near(.14, 1.98, 1.385, .06) * .85)
    h = np.where(shell, .05 * dome + .006 * X.noise(.03, 3), .008 * e); rough = np.where(shell, .55, .82)
    return hardpaint(X, np.clip(col, 0, 1), h, rough, '3a2408', claw=('6e614c', '2c251c'), hornc=('c9b890', 'e6dcc0'))


MATERIAL = 'creatures.Cinder'; ATLAS = 'cinder'; CELL = (2048, 1024, 0, 0, 1024, 1024); LOD_M = [30, 95, 300, 1600]
DATA = dict(name='Cinder tortoise', kind='giant tortoise', what='the old grazer of the green slopes', length_m=3.9, height_m=2.1, hip_height_m=1.0, mass_kg=1800, speeds=dict(walk=.45, run=.85), herd=dict(min=6, max=30, young=0, spacing_m=7), habitat=['green slopes', 'open ground', 'beach'], diet='grazes',
            senses=dict(notice_m=300, look_m=220, wake_m=180, flee_m=40, foot_notice_m=20, foot_flee_m=3), group_speed_variation=.1, turn_radius_m=2.0, behaviour='Fears little. Lifts its head on its long neck to watch an aircraft go by and goes back to grazing.',
            sounds=[dict(id='step', what='a slow heavy tread', clips=['walk', 'run'], hear_m=80), dict(id='call', what='a long low groan', clips=['call'], hear_m=600), dict(id='crop', what='tearing grass', clips=['graze'], hear_m=25)])
