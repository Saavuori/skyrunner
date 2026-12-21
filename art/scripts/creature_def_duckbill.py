# The duck-billed herd animal: 8.6 m and 3.3 tonnes. Broad cropping bill, a deep narrow tail, a skin frill of soft points
# down the back, and a low fleshy comb on the crown (such soft crests are known from mummies; the shape is ours). Walks
# and trots on all fours on mitten hands, as the trackways show.
import numpy as np
from creature_core import Tube, Ell, P, horn, ball, orient, smooth, fatten

ID = 'duckbill'; VOXEL = .0105; SIZE = 2.6
HP = np.array([2.72, 2.72]); HA = np.radians(-20)


def H(x, f, z): c, s = np.cos(HA), np.sin(HA); return (x, HP[0] + f * c - z * s, HP[1] + f * s + z * c)


J = {'root': (None, 0, 0, 0), 'hips': ('root', 0, -.75, 2.2), 'spine1': ('hips', 0, -.2, 2.2), 'spine2': ('spine1', 0, .45, 2.12), 'chest': ('spine2', 0, 1.05, 2.0), 'breath': ('spine2', 0, .45, 1.8),
     'neck1': ('chest', 0, 1.6, 2.02), 'neck2': ('neck1', 0, 1.95, 2.2), 'neck3': ('neck2', 0, 2.32, 2.48), 'head': ('neck3',) + H(0, 0, 0), 'jaw': ('head',) + H(0, .10, -.13),
     'tail1': ('hips', 0, -1.35, 2.14), 'tail2': ('tail1', 0, -2.15, 2.06), 'tail3': ('tail2', 0, -3.0, 2.0), 'tail4': ('tail3', 0, -3.8, 1.95), 'tail5': ('tail4', 0, -4.5, 1.9),
     'thigh.L': ('hips', .27, -.78, 2.02), 'shin.L': ('thigh.L', .40, -.30, 1.26), 'foot.L': ('shin.L', .35, -.82, .52), 'toes.L': ('foot.L', .35, -.58, .13),
     'scap.L': ('chest', .24, 1.0, 1.95), 'arm.L': ('scap.L', .33, 1.38, 1.55), 'fore.L': ('arm.L', .42, 1.10, 1.08), 'hand.L': ('fore.L', .37, 1.30, .40), 'fingers.L': ('hand.L', .37, 1.35, .12)}
TIP = {'head': H(0, .98, -.05), 'jaw': H(0, .90, -.22), 'tail5': (0, -5.2, 1.86), 'toes.L': (.35, -.18, 0), 'fingers.L': (.37, 1.50, 0), 'breath': (0, .45, 1.3)}
PARTS = [
    Tube('axis', [(0, -5.2, 1.86, .018, .04, .04), (0, -4.5, 1.9, .045, .12, .13), (0, -3.8, 1.95, .075, .19, .21), (0, -3.0, 2.0, .12, .26, .30), (0, -2.15, 2.06, .22, .34, .42), (0, -1.4, 2.1, .37, .42, .58, 2.1), (0, -.75, 2.1, .50, .48, .74, 2.15), (0, -.1, 2.04, .60, .50, .88, 2.2), (0, .5, 1.95, .62, .52, .88, 2.2),
                  (0, 1.05, 1.90, .52, .50, .76, 2.1), (0, 1.5, 1.96, .38, .42, .56), (0, 1.9, 2.16, .26, .34, .38), (0, 2.28, 2.45, .195, .26, .27), (0, 2.6, 2.68, .165, .19, .21), (0, 2.80, 2.74, .14, .15, .17)],
         k=.2, n=240, soft=.14, bones=['tail5', 'tail4', 'tail3', 'tail2', 'tail1', 'hips', 'spine1', 'spine2', 'chest', 'neck1', 'neck2', 'neck3'], sections=[('tail', (0, -1.7, 2.1)), ('body', (0, 1.45, 1.95)), ('neck', None)]),
    Tube('fin', [(0, -5.0, 1.84, .01, .02, .05), (0, -4.3, 2.10, .014, .04, .1), (0, -3.0, 2.30, .022, .075, .1), (0, -1.8, 2.50, .034, .09, .12), (0, -.6, 2.62, .042, .09, .12), (0, .5, 2.50, .04, .085, .12), (0, 1.3, 2.38, .034, .08, .12), (0, 1.85, 2.48, .026, .07, .1), (0, 2.25, 2.66, .02, .04, .08), (0, 2.5, 2.70, .014, .02, .05)], k=.07, n=80, group='body', skin=False),
    Tube('thigh', [(.20, -.80, 2.30, .16, .32, .36), (.33, -.74, 1.98, .225, .38, .42), (.40, -.55, 1.62, .195, .28, .31), (.41, -.33, 1.28, .13, .17, .19)], k=.18, bones=['thigh.L'], n=40, soft=.09, group='hind'),
    Tube('shin', [(.41, -.32, 1.32, .12, .155, .18), (.40, -.46, 1.06, .115, .125, .185), (.37, -.68, .74, .082, .085, .115), (.355, -.81, .52, .08, .09, .09)], k=.09, bones=['shin.L'], n=30, soft=.06, group='hind'),
    Tube('foot', [(.355, -.82, .55, .064, .07, .07), (.35, -.74, .36, .08, .085, .085), (.35, -.62, .19, .10, .12, .10), (.35, -.50, .105, .135, .13, .11), (.35, -.40, .06, .155, .12, .08, 2.2)], k=.07, bones=['foot.L', 'toes.L'], n=28, soft=.045, group='hind'),
    Tube('toeM', [(.35, -.52, .10, .06, .06, .06), (.35, -.32, .068, .062, .055, .06), (.35, -.18, .045, .05, .036, .04)], k=.05, bones=['toes.L'], n=16, soft=.04, group='hind', axis=(1, 0, 0)), Tube('toeO', [(.40, -.54, .10, .055, .055, .055), (.475, -.36, .064, .055, .05, .055), (.515, -.24, .042, .044, .034, .036)], k=.05, bones=['toes.L'], n=16, soft=.04, group='hind'),
    Tube('toeI', [(.30, -.54, .10, .055, .055, .055), (.225, -.37, .064, .055, .05, .055), (.185, -.26, .042, .044, .034, .036)], k=.05, bones=['toes.L'], n=16, soft=.04, group='hind'),
    Ell('calf', (.43, -.60, 1.10), (.075, .10, .20), pitch=-20, k=.10, group='hind'), Ell('rump', (.22, -1.15, 2.12), (.22, .42, .30), k=.25, group='body'), Ell('scapula', (.40, .95, 1.85), (.13, .20, .38), pitch=30, k=.2, group='body'),
    Tube('shoulder', [(.30, .95, 2.05, .10, .17, .17), (.35, 1.2, 1.78, .16, .23, .23), (.375, 1.36, 1.52, .15, .19, .19), (.40, 1.24, 1.30, .115, .135, .14)], k=.16, bones=['scap.L', 'arm.L'], n=30, soft=.08, group='fore'),
    Tube('arm', [(.36, 1.38, 1.55, .12, .15, .15), (.41, 1.24, 1.30, .105, .12, .13), (.43, 1.10, 1.07, .085, .09, .105)], k=.1, bones=['arm.L'], n=30, soft=.06, group='fore'),
    Tube('fore', [(.43, 1.11, 1.11, .085, .09, .10), (.415, 1.16, .86, .078, .08, .09), (.385, 1.26, .55, .06, .064, .066), (.37, 1.30, .38, .064, .07, .066)], k=.07, bones=['fore.L'], n=30, soft=.05, group='fore'),
    Tube('hand', [(.37, 1.30, .44, .048, .052, .05), (.37, 1.32, .25, .064, .072, .06), (.37, 1.35, .10, .085, .10, .075), (.37, 1.37, .04, .09, .115, .075, 2.3)], k=.05, bones=['hand.L', 'fingers.L'], n=20, soft=.035, group='fore', cap=.3), Ell('pec', (.17, 1.42, 1.60), (.18, .24, .24), k=.2, group='body'),
    Tube('skull', [H(0, -.10, -.01) + (.135, .14, .16), H(0, .08, .02) + (.155, .155, .17), H(0, .28, .02) + (.150, .16, .165), H(0, .50, -.01) + (.122, .145, .140), H(0, .70, -.045) + (.128, .115, .105, 2.3), H(0, .86, -.085) + (.155, .070, .070, 2.7), H(0, .965, -.13) + (.125, .032, .055, 2.7)], k=.06, bones=['head'], n=60, soft=.035, group='head'),
    Tube('comb', [H(0, -.22, .10) + (.02, .05, .08), H(0, -.12, .165) + (.028, .09, .10), H(0, .02, .20) + (.036, .135, .10), H(0, .18, .19) + (.034, .115, .10), H(0, .34, .13) + (.026, .06, .08)], k=.05, bones=['head'], n=30, soft=.03, group='head'),
    Ell('cheek', H(.10, .22, -.08), (.06, .16, .09), pitch=-12, k=.07, group='head', bone='head'), Ell('brow', H(.125, .20, .125), (.035, .075, .025), k=.04, group='head'), Ell('socket', H(.163, .20, .07), (.034, .044, .037), k=.025, sub=True, group='head'), Ell('nostril', H(.085, .70, .0), (.03, .075, .024), pitch=-14, yaw=-6, k=.03, sub=True, group='head'),
    Tube('jaw', [H(0, .02, -.17) + (.115, .06, .10), H(0, .25, -.205) + (.115, .08, .095), H(0, .50, -.225) + (.10, .062, .078), H(0, .72, -.235) + (.112, .038, .055, 2.5), H(0, .885, -.25) + (.118, .026, .032, 2.7)], k=.02, bones=['jaw'], n=40, soft=.015, group='jaw'),
    Ell('throat', H(0, -.02, -.15), (.115, .20, .09), pitch=25, k=.10, group='head', bone='head')]
EYE = dict(c=H(.127, .20, .068), r=.034); LOOK = (1, -.3, .02); MOUTH_BACK = H(0, .44, -.18)
fatten(PARTS, {'hind': 1.14, 'fore': 1.22})


def hard(lod):
    out = []
    if lod < 3: v, f, t = ball(EYE['c'], EYE['r'], *[(12, 7), (6, 4), (4, 3)][lod]); out.append(('eye', 'eye', 'head', v, f, t))
    if lod < 2:
        for i, (x, f0, xo) in enumerate(((.35, -.165, 0), (.525, -.215, .03), (.175, -.235, -.03))): v, f, t = horn([(x - xo, f0 - .07, .05), (x, f0, .045), (x + xo, f0 + .06, .014)], [.042, .038, .014], [8, 4][lod], [2, 1][lod], tip=False); out.append((f'hoof{i}', 'claw', 'toes.L', v, orient(v, f), t))
        for i, x in enumerate((.325, .415)): v, f, t = horn([(x, 1.42, .055), (x, 1.475, .04), (x, 1.515, .014)], [.036, .032, .012], [6, 4][lod], [2, 1][lod], tip=False); out.append((f'nail{i}', 'claw', 'fingers.L', v, orient(v, f), t))
    return out


TRIS = (8800, 2200, 560, 140); REGION = (1024, 1024); DENSITY = {'head': 1.9, 'jaw': 1.5, 'palate': .8, 'tongue': .8, 'eye+': 2.5, 'eye-': .4, 'sole': .5, 'in_hind': .7, 'in_fore': .7}
BREATH = ((0, .4, 1.8), (.8, 1.0, .9), .75)


def importance(V):
    f, z = -V[:, 1], V[:, 2]; w = np.full(len(V), .30); w[z < .6] = .55; w[f < -2.4] = .36; w[f > 1.7] = .5; w[f > 2.55] = .88; return w


def chart_rules(c, p, n):
    c = c.copy(); f, z = -p[:, 1], p[:, 2]; ca, sa = np.cos(HA), np.sin(HA); hf = (f - HP[0]) * ca + (z - HP[1]) * sa; nz = n[:, 1] * sa + n[:, 2] * ca
    for g, (zs, xs) in (('hind', ([0, .5, 1.26, 2.0], [.35, .355, .41, .36])), ('fore', ([0, .4, 1.08, 1.6], [.37, .37, .43, .38]))):
        k = c == g; xm = np.interp(z, zs, xs); c[k & (n[:, 0] < -.05) & (p[:, 0] < xm + .05)] = 'in_' + g; c[k & (n[:, 0] < .2) & (p[:, 0] < xm - .02)] = 'in_' + g
    c[(z < .04) & (n[:, 2] < -.6)] = 'sole'; c[(c == 'head') & (nz < -.45) & (hf > .45)] = 'palate'; c[(c == 'jaw') & (nz > .45)] = 'tongue'; return c


LEGS = {'hind': (['thigh', 'shin', 'foot', 'toes'], 1), 'fore': (['arm', 'fore', 'hand', 'fingers'], -1)}


def clips(rig, Clip):
    from creature_common import standard
    W = {'hind.L': 0, 'fore.L': .23, 'hind.R': .5, 'fore.R': .73}; R = {'hind.L': 0, 'fore.R': .04, 'hind.R': .5, 'fore.L': .54}
    return standard(rig, Clip, dict(k=.55, q=.78, shut=9.5, neckw=[1.1, 1, .8], tail=0, scap=7, tailsway=2.6,
        idle=dict(T=7, yaw=22, head=2), graze=dict(T=6.5, w=[1.5, 1.1, .7], head=-2, z=.05, bow=14, kneel=.24, sweep=12, fade=1.0),
        walk=dict(v=1.55, T=1.55, phase=W, duty={'hind': .64, 'fore': .62}, lift={'hind': .20, 'fore': .18}, toe={'hind': 38, 'fore': 34}, foot={'hind': 14, 'fore': 26}, rock={'hind': 16}, width={'hind': .12, 'fore': .08}, bob=.05, nod=1.5),
        run=dict(v=7.8, T=.62, phase=R, duty={'hind': .33, 'fore': .32}, lift={'hind': .42, 'fore': .36}, toe={'hind': 55, 'fore': 48}, foot={'hind': 26, 'fore': 44}, rock={'hind': 26}, width={'hind': .16, 'fore': .10}, bob=.13, bobph=.62, drop=.14, effort=1.8, sway=.5, nod=1.2, neck=-5, head=5, tail=3, gape=2, note='a long trot, all feet clear of the ground twice a stride'),
        look=dict(T=5.5, neck=22, head=2, yaw=24, roll=16, body=3), call=dict(T=4.2, neck=16, head=14, gape=20, body=3, shake=.4, note='a hollow horn note, rising, from 28% to 74%')))


def paint(X):
    from creature_skin import hexc, mix, noise
    from creature_common import hide, finish, mouthpaint, hardpaint
    z, f, d, s = X.z, X.f, X.dorsal, X.s; ca, sa = np.cos(HA), np.sin(HA); hz = -(f - HP[0]) * sa + (z - HP[1]) * ca; hf = (f - HP[0]) * ca + (z - HP[1]) * sa; c = X.chart; hm = smooth(-.12, .06, hf) * np.isin(c, ['neck', 'head', 'jaw', 'palate', 'tongue'])
    size = np.where(np.isin(c, ['body', 'tail', 'neck']), .022 + .014 * smooth(-.3, .8, d), .020); size = np.where(hm > .5, .012, size)
    h, crease, dome, r, limb, st, sr = hide(X, size, {'hind': (1.28, .50), 'fore': (1.08, .38)}, fold=.8, studs=(.15, .026, smooth(-.2, .5, d) * np.isin(c, ['body', 'tail']) * .8, .30))
    wv = d + .5 * (X.noise(.6, 4, 1) - .5); col = mix(hexc('6f7350'), hexc('5b6146'), X.noise(.9, 4)); col = mix(col, hexc('2f3a35')[None], smooth(.2, .8, wv) * .85); col = mix(col, hexc('cdbb8c')[None], (1 - smooth(-.55, .05, wv)) * np.where(limb > 0, .35, .92))
    # broken stripes: wide at the back, tapering down the side, tight on the tail
    st1 = noise(np.stack([(s + .35 * (1 - d)) / .24, X.p[:, 0] * .4, z * .5], 1) + 21, 1); bars = smooth(.50, .60, st1 - .10 * (1 - smooth(-.6, .5, d))) * smooth(-.55, .15, wv) * np.where(limb > 0, z > 1.35, 1) * (1 - hm); col = mix(col, hexc('27302c')[None], .78 * bars)
    bow = smooth(-.18, -.02, wv) * (1 - smooth(.10, .26, wv)) * np.isin(c, ['body', 'neck', 'tail']); col = mix(col, hexc('b5813f')[None], .55 * bow * (1 - bars)); fin = smooth(1.02, 1.12, X.v) * (X.u < .4) * np.isin(c, ['body', 'neck', 'tail']) * (1 - hm); col = mix(col, hexc('a35a2c')[None], .7 * fin)
    comb = hm * smooth(.17, .24, hz) * (1 - smooth(.35, .5, hf)); face = mix(hexc('4c5144') * np.ones_like(col), hexc('6d6b50')[None], X.noise(.15, 3)); face = mix(face, hexc('d2bf8e')[None], (1 - smooth(-.12, .0, hz + .03 * X.noise(.1, 2))) * .85); col = mix(col, face, hm); col = mix(col, hexc('b8431f')[None], .9 * comb); col = mix(col, hexc('d98a34')[None], .8 * comb * smooth(.5, .7, noise(np.stack([hf / .035, hz * 4, z * 0], 1) + 2)))
    bill = hm * smooth(.66, .74, hf); h = h * (1 - bill) + bill * .0012 * X.noise(.02, 2); col = mix(col, hexc('39352d')[None], .9 * bill); col = mix(col, hexc('1b1a17')[None], .75 * X.near(*EYE['c'], .085) * hm)
    col = finish(X, col, r, dome, crease, '7d6d4d', .24); rough = .74 + .08 * crease - .22 * bill; col, h, rough = mouthpaint(X, col, h, rough); return hardpaint(X, col, h, rough, 'a8761f', claw=('5a5142', '2a251d'))


MATERIAL = 'creatures.Giants'; ATLAS = 'giants'; CELL = (2048, 2048, 1024, 1024, 1024, 1024); LOD_M = [28, 85, 260, 1600]
DATA = dict(name='Combcrown', kind='duck-billed dinosaur (hadrosaurid)', what='the great herds of the river flats', length_m=8.4, height_m=3.1, hip_height_m=2.6, mass_kg=3300, speeds=dict(walk=1.55, run=7.8), herd=dict(min=12, max=60, young=0, spacing_m=6), habitat=['river flats', 'lake shore', 'meadow', 'open woodland'], diet='crops low plants, browses',
            senses=dict(notice_m=400, look_m=280, wake_m=230, flee_m=120, foot_notice_m=55, foot_flee_m=22), group_speed_variation=.15, turn_radius_m=5, behaviour='The nervous one: heads come up one after another, a horn note, and the whole herd runs, wheeling like birds. Follow the herds from the air to find water.',
            sounds=[dict(id='step', what='footfalls; the herd at a run is a long drumming', clips=['walk', 'run'], hear_m=250), dict(id='call', what='a hollow, rising horn note; several overlap', clips=['call'], hear_m=2000), dict(id='chatter', what='low honks within the herd', clips=['idle', 'graze', 'walk'], hear_m=120), dict(id='crop', what='cropping and chewing', clips=['graze'], hear_m=25)])
