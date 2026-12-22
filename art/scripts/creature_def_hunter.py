# The large hunter: an 11 m, 6-tonne theropod of our own mix: a deep narrow skull with a low double row of rough bone from
# snout to brow, three-fingered arms that are small but not tiny, a long counterbalancing tail held level. The tips
# of the upper teeth show when the mouth is shut. Skin with fine scales and a few rows of larger ones, as the impressions show.
import numpy as np
from creature_core import Tube, Ell, P, horn, ball, orient, smooth, fatten

ID = 'hunter'; VOXEL = .013; SIZE = 3.4
HP = np.array([2.98, 3.80]); HA = np.radians(-9)


HS = 1.14


def H(x, f, z): c, s = np.cos(HA), np.sin(HA); x, f, z = x * HS, f * HS, z * HS; return (x, HP[0] + f * c - z * s, HP[1] + f * s + z * c)


J = {'root': (None, 0, 0, 0), 'hips': ('root', 0, -.25, 3.02), 'spine1': ('hips', 0, .3, 3.04), 'spine2': ('spine1', 0, .85, 3.04), 'chest': ('spine2', 0, 1.4, 3.06), 'breath': ('spine2', 0, .8, 2.65),
     'neck1': ('chest', 0, 1.95, 3.15), 'neck2': ('neck1', 0, 2.32, 3.38), 'neck3': ('neck2', 0, 2.66, 3.62), 'head': ('neck3',) + H(0, 0, 0), 'jaw': ('head',) + H(0, .16, -.22),
     'tail1': ('hips', 0, -1.0, 2.98), 'tail2': ('tail1', 0, -1.95, 2.90), 'tail3': ('tail2', 0, -3.0, 2.84), 'tail4': ('tail3', 0, -4.1, 2.80), 'tail5': ('tail4', 0, -5.2, 2.78),
     'thigh.L': ('hips', .40, -.22, 2.82), 'shin.L': ('thigh.L', .56, .44, 1.88), 'foot.L': ('shin.L', .48, -.30, .92), 'toes.L': ('foot.L', .48, .06, .17),
     'arm.L': ('chest', .46, 1.52, 2.42), 'fore.L': ('arm.L', .56, 1.22, 2.02), 'hand.L': ('fore.L', .50, 1.56, 1.80)}
TIP = {'head': H(0, 1.32, -.08), 'jaw': H(0, 1.20, -.42), 'tail5': (0, -6.5, 2.80), 'toes.L': (.48, .82, 0), 'hand.L': (.46, 1.92, 1.62), 'breath': (0, .8, 2.0)}
PARTS = [
    Tube('axis', [(0, -6.5, 2.80, .025, .025, .03), (0, -5.2, 2.78, .10, .11, .12), (0, -4.1, 2.80, .19, .20, .23), (0, -3.0, 2.84, .29, .30, .36), (0, -1.95, 2.90, .42, .42, .52), (0, -1.0, 2.96, .54, .50, .70, 2.1), (0, -.25, 2.98, .62, .54, .80, 2.15), (0, .4, 2.96, .66, .54, .94, 2.15),
                  (0, 1.0, 2.96, .66, .54, .98, 2.1), (0, 1.5, 3.02, .57, .52, .86, 2.05), (0, 1.95, 3.16, .43, .46, .64), (0, 2.32, 3.38, .335, .40, .48), (0, 2.66, 3.62, .285, .345, .39), (0, 2.95, 3.78, .25, .27, .31), (0, 3.12, 3.82, .20, .21, .24)],
         k=.26, n=260, soft=.2, bones=['tail5', 'tail4', 'tail3', 'tail2', 'tail1', 'hips', 'spine1', 'spine2', 'chest', 'neck1', 'neck2', 'neck3'], sections=[('tail', (0, -1.35, 2.94)), ('body', (0, 1.8, 3.1)), ('neck', None)]),
    Tube('thigh', [(.26, -.35, 3.22, .22, .46, .50), (.46, -.22, 2.78, .32, .56, .58), (.56, .08, 2.36, .28, .42, .44), (.575, .40, 1.92, .185, .24, .25)], k=.26, bones=['thigh.L'], n=44, soft=.13, group='hind'),
    Tube('shin', [(.575, .42, 1.98, .175, .21, .23), (.56, .22, 1.66, .175, .17, .27), (.52, -.08, 1.22, .12, .115, .165), (.485, -.28, .92, .115, .125, .13)], k=.14, bones=['shin.L'], n=36, soft=.09, group='hind'),
    Tube('foot', [(.485, -.31, .96, .095, .10, .10), (.48, -.20, .66, .105, .11, .115), (.48, -.04, .34, .125, .125, .125), (.48, .08, .17, .155, .14, .13), (.48, .18, .11, .16, .12, .10)], k=.10, bones=['foot.L', 'toes.L'], n=36, soft=.065, group='hind'),
    Tube('toeM', [(.48, .06, .15, .085, .085, .085), (.48, .36, .115, .088, .085, .11), (.48, .56, .085, .075, .065, .083), (.48, .70, .066, .05, .046, .062)], k=.06, bones=['toes.L'], n=24, soft=.05, group='hind', axis=(1, 0, 0)),
    Tube('toeO', [(.54, .02, .14, .08, .08, .08), (.68, .24, .105, .08, .08, .10), (.775, .42, .08, .068, .06, .078), (.825, .54, .062, .046, .042, .058)], k=.06, bones=['toes.L'], n=24, soft=.05, group='hind'), Tube('toeI', [(.42, .04, .14, .08, .08, .08), (.30, .27, .105, .08, .08, .10), (.215, .45, .08, .066, .06, .078), (.17, .57, .062, .045, .042, .058)], k=.06, bones=['toes.L'], n=24, soft=.05, group='hind'),
    Ell('calf', (.60, .08, 1.66), (.12, .17, .32), pitch=-24, k=.16, group='hind'), Ell('quad', (.62, .12, 2.55), (.18, .28, .42), pitch=-25, k=.24, group='hind'), Ell('knee', (.58, .56, 1.94), (.11, .09, .13), k=.10, group='hind'), Ell('caudofem', (.24, -1.15, 2.66), (.24, .75, .28), pitch=6, k=.28, group='tail'),
    Tube('shoulder', [(.36, 1.15, 2.85, .13, .22, .22), (.42, 1.38, 2.58, .16, .21, .21), (.48, 1.50, 2.36, .125, .15, .15), (.52, 1.38, 2.20, .095, .11, .11)], k=.18, bones=['chest', 'arm.L'], n=30, soft=.09, group='fore'),
    Tube('arm', [(.47, 1.52, 2.42, .10, .115, .12), (.53, 1.38, 2.21, .088, .10, .105), (.565, 1.23, 2.01, .072, .076, .085)], k=.09, bones=['arm.L'], n=24, soft=.05, group='fore'),
    Tube('fore', [(.565, 1.225, 2.03, .072, .074, .08), (.545, 1.36, 1.93, .068, .066, .072), (.505, 1.55, 1.805, .05, .046, .05)], k=.06, bones=['fore.L'], n=24, soft=.04, group='fore'),
    Tube('hand', [(.505, 1.55, 1.805, .05, .045, .05), (.495, 1.66, 1.745, .062, .042, .045)], k=.045, bones=['hand.L'], n=14, soft=.03, group='fore'),
    Tube('fing1', [(.52, 1.65, 1.75, .028, .028, .028), (.545, 1.77, 1.70, .026, .026, .026), (.55, 1.86, 1.635, .02, .02, .02)], k=.025, bones=['hand.L'], n=14, soft=.025, group='fore'), Tube('fing2', [(.49, 1.67, 1.74, .028, .028, .028), (.49, 1.81, 1.685, .026, .026, .026), (.485, 1.91, 1.61, .02, .02, .02)], k=.025, bones=['hand.L'], n=14, soft=.025, group='fore'),
    Tube('fing3', [(.46, 1.62, 1.75, .028, .028, .028), (.43, 1.72, 1.69, .026, .026, .026), (.425, 1.79, 1.62, .02, .02, .02)], k=.025, bones=['hand.L'], n=14, soft=.025, group='fore'), Ell('pec', (.22, 1.62, 2.45), (.24, .30, .34), k=.24, group='body'),
    Tube('skull', [H(0, -.10, -.0) + (.22, .22, .28), H(0, .12, .04) + (.255, .25, .28), H(0, .38, .06) + (.235, .25, .27), H(0, .66, .04) + (.182, .225, .245), H(0, .94, .0) + (.152, .185, .205), H(0, 1.16, -.035) + (.128, .14, .165), H(0, 1.31, -.075) + (.092, .085, .115)], k=.08, bones=['head'], n=70, soft=.05, group='head'),
    Tube('ridge', [H(.068, .46, .285) + (.022, .03, .04), H(.07, .62, .268) + (.036, .042, .05), H(.066, .80, .228) + (.038, .045, .05), H(.058, .98, .172) + (.032, .036, .05), H(.048, 1.12, .115) + (.018, .015, .04)], k=.05, bones=['head'], n=40, soft=.05, group='head'), Ell('browhorn', H(.135, .37, .285), (.05, .115, .065), pitch=12, k=.05, group='head'), Ell('browbar', H(.205, .36, .185), (.05, .13, .038), pitch=4, yaw=8, k=.05, group='head'),
    Ell('socket', H(.248, .36, .11), (.05, .058, .048), k=.03, sub=True, group='head'), Ell('nostril', H(.118, 1.20, .02), (.03, .045, .027), pitch=20, yaw=-20, k=.025, sub=True, group='head'), Ell('fossa', H(.215, .72, .06), (.045, .15, .08), pitch=-5, yaw=-13, k=.06, sub=True, group='head'), Ell('cheek', H(.17, .14, -.13), (.10, .20, .16), pitch=-10, k=.10, group='head', bone='head'),
    Tube('jaw', [H(0, .06, -.30) + (.17, .075, .12), H(0, .32, -.345) + (.17, .095, .13), H(0, .62, -.375) + (.142, .085, .115), H(0, .92, -.40) + (.118, .072, .095), H(0, 1.10, -.415) + (.092, .055, .068), H(0, 1.20, -.42) + (.06, .035, .045)], k=.025, bones=['jaw'], n=50, soft=.02, group='jaw'), Ell('throat', H(0, -.02, -.27), (.19, .32, .16), pitch=22, k=.15, group='head', bone='head')]
fatten(PARTS, {'head': HS, 'jaw': HS, 'fore': 1.18})
EYE = dict(c=H(.203, .36, .108), r=.047); LOOK = (1, -.75, .0); MOUTH_BACK = H(0, .30, -.25)


def hard(lod):
    out = []; seg = [7, 5, 4, 0][lod]
    if lod < 3: v, f, t = ball(EYE['c'], EYE['r'], *[(12, 7), (6, 4), (4, 3)][lod]); out.append(('eye', 'eye', 'head', v, f, t))
    if lod < 3:
        r = [4, 2, 1][lod]
        for i, (x, f0, dx, s) in enumerate(((.48, .68, 0, 1), (.82, .515, .06, .85), (.172, .55, -.05, .85))): v, f, t = horn([(x - dx * .3, f0 - .05 * s, .085 * s), (x + dx * .4, f0 + .06 * s, .082 * s), (x + dx * 1.2, f0 + .17 * s, .012)], [.052 * s, .042 * s, 0], seg, r); out.append((f'claw{i}', 'claw', 'toes.L', v, orient(v, f), t))
    if lod < 2:
        for i, (x, f0, z0) in enumerate(((.55, 1.85, 1.645), (.485, 1.90, 1.62), (.425, 1.78, 1.63))): v, f, t = horn([(x, f0, z0), (x, f0 + .055, z0 - .055), (x, f0 + .05, z0 - .14)], [.023, .019, 0], [5, 3][lod], [3, 1][lod]); out.append((f'fclaw{i}', 'claw', 'hand.L', v, orient(v, f), t))
        n = [12, 6][lod]
        for i in range(n):       # teeth: the longest a third of the way back
            u = (i + .5) / n; f0 = 1.24 - .74 * u; x = np.interp(f0, [.38, .66, .94, 1.16, 1.27], [.19, .148, .122, .098, .06]); L = (.055 + .045 * np.sin(np.pi * min(u * 1.5 + .1, 1))) * (1 if i % 3 else .8); zt = np.interp(f0, [.38, .66, .94, 1.16, 1.31], [-.195, -.190, -.190, -.185, -.170])
            v, f, t = horn([H(x, f0, zt), H(x * 1.02, f0 - .008, zt - L * .5), H(x * 1.0, f0 - .035, zt - L)], [.023, .019, 0], [5, 3][lod], [2, 1][lod], flat=.7); out.append((f'tu{i}', 'tooth', 'head', v, orient(v, f), t))
            f1 = f0 - .06; x = np.interp(f1, [.32, .62, .92, 1.10, 1.2], [.128, .105, .085, .068, .035]); zt = np.interp(f1, [.32, .62, .92, 1.10], [-.265, -.305, -.342, -.367]); L *= .75
            v, f, t = horn([H(x, f1, zt), H(x, f1 - .005, zt + L * .5), H(x * .98, f1 - .028, zt + L)], [.018, .014, 0], [5, 3][lod], [2, 1][lod], flat=.7); out.append((f'tl{i}', 'tooth', 'jaw', v, orient(v, f), t))
    return out


TRIS = (9800, 2500, 620, 150); REGION = (1408, 2048); DENSITY = {'head': 1.9, 'jaw': 1.6, 'palate': .9, 'tongue': .9, 'eye+': 2.6, 'eye-': .4, 'sole': .5, 'in_hind': .75, 'in_fore': .7, 'fore': 1.2, **{f't{a}{i}': .8 for a in 'ul' for i in range(12)}}
BREATH = ((0, .85, 2.7), (.95, 1.05, 1.1), .75)


def importance(V):
    f, z = -V[:, 1], V[:, 2]; x = V[:, 0]; w = np.full(len(V), .28); w[z < 1.1] = .42; w[z < .3] = .55; w[f < -3] = .36; w[f > 2.2] = .5; w[f > 2.95] = .85; w[(f > 1.15) & (z < 2.4) & (x > .38) & (z > 1.4)] = .68; w[(f > 1.5) & (z < 1.9) & (x > .38) & (z > 1.4)] = .9; return w


def chart_rules(c, p, n):
    c = c.copy(); f, z = -p[:, 1], p[:, 2]; ca, sa = np.cos(HA), np.sin(HA); hf = (f - HP[0]) * ca + (z - HP[1]) * sa; nz = n[:, 1] * sa + n[:, 2] * ca
    k = c == 'hind'; xm = np.interp(z, [0, .9, 1.9, 2.8], [.48, .485, .575, .48]); c[k & (n[:, 0] < -.05) & (p[:, 0] < xm + .07) & (z > .22)] = 'in_hind'; c[k & (n[:, 0] < .2) & (p[:, 0] < xm - .03) & (z > .22)] = 'in_hind'
    k = c == 'fore'; c[k & (n[:, 0] < -.05)] = 'in_fore'; c[(z < .06) & (n[:, 2] < -.5)] = 'sole'; c[(c == 'head') & (nz < -.45) & (hf > .30)] = 'palate'; c[(c == 'jaw') & (nz > .45)] = 'tongue'; return c


LEGS = {'hind': (['thigh', 'shin', 'foot', 'toes'], 1)}


def arms(c, nm=''):
    for s, sg in (('L', 1), ('R', -1)): c.add('arm.' + s, pitch=-12 + 5 * c.sin(1, .1 * sg)); c.add('fore.' + s, pitch=18 + 4 * c.sin(1, .2 + .1 * sg)); c.add('hand.' + s, pitch=-14 + 5 * c.sin(1, .35))


def clips(rig, Clip):
    from creature_common import standard
    W = {'hind.L': 0, 'hind.R': .5}
    return standard(rig, Clip, dict(k=.72, q=.85, shut=14, arms=arms, neckw=[1, 1, .9], tail=1, tailsway=2.8,
        idle=dict(T=7, yaw=20, head=0, tail=3), graze=dict(T=6, w=[1.4, 1.2, .9], head=-14, z=.12, bow=20, lean=24, kneel=0, drop=.55, sweep=10, fade=1.0, tail=3),
        walk=dict(v=1.9, T=1.45, phase=W, duty={'hind': .62}, lift={'hind': .34}, toe={'hind': 42}, foot={'hind': 14}, rock={'hind': 22}, width={'hind': .22}, swingtoe={'hind': 14}, bob=.07, bobph=.60, sway=1.2, nod=1.8, drop=.10),
        run=dict(v=7.4, T=.74, phase=W, duty={'hind': .42}, lift={'hind': .62}, toe={'hind': 58}, foot={'hind': 26}, rock={'hind': 34}, width={'hind': .30}, swingtoe={'hind': 14}, bob=.10, bobph=.60, drop=.22, effort=1.7, sway=.9, nod=1.4, neck=-6, head=5, tail=3, pitch=-3, gape=5, note='as fast as 6 tonnes should go: a driving run with barely a moment off the ground'),
        look=dict(T=5, neck=18, head=8, yaw=20, roll=13, body=6), call=dict(T=4.4, neck=8, head=12, gape=31, body=4, shake=.8, roll=2.0, tail=6, note='a closed-throat boom that opens into a roar, 28% to 74%')))


def paint(X):
    from creature_skin import hexc, mix, noise
    from creature_common import hide, finish, mouthpaint, hardpaint
    z, f, d, s = X.z, X.f, X.dorsal, X.s; ca, sa = np.cos(HA), np.sin(HA); hz = (-(f - HP[0]) * sa + (z - HP[1]) * ca) / HS; hf = ((f - HP[0]) * ca + (z - HP[1]) * sa) / HS; c = X.chart; hm = smooth(-.12, .06, hf) * np.isin(c, ['neck', 'head', 'jaw', 'palate', 'tongue'])
    size = np.where(np.isin(c, ['body', 'tail', 'neck']), .022 + .014 * smooth(-.3, .8, d), .022); size = np.where(hm > .5, .017, size); size = np.where(np.isin(c, ['fore', 'in_fore']), .012, size)
    h, crease, dome, r, limb, st, sr = hide(X, size, {'hind': (1.90, .92)}, fold=.85, studs=(.19, .034, smooth(-.1, .6, d) * np.isin(c, ['body', 'tail', 'neck']) * .9, .35))
    ank = (0 + ((1 - smooth(.95, 1.25, z)) - 0) * limb); scute = X.folds(z + .0 * f, .055, 8, 1.6, 0, 90) * ank * (X.n[:, 1] < .2); h -= .006 * scute
    bony = np.clip(X.near(*H(.08, .76, .25), .34) + X.near(*H(.14, .37, .29), .17) + X.near(*H(.08, 1.02, .19), .22), 0, 1) * hm * smooth(.10, .20, hz); h += .016 * bony * (X.noise(.045, 3) - .3)
    wv = d + .55 * (X.noise(.7, 4, 1) - .5); col = mix(hexc('6b655a'), hexc('565047'), X.noise(1.0, 4)); col = mix(col, hexc('2c2a29')[None], smooth(.05, .7, wv) * .9); col = mix(col, hexc('b5a88e')[None], (1 - smooth(-.75, -.15, wv)) * (.85 + ((.2) - .85) * limb))
    # rust stripes that fork and break, running down from the back; close together on the tail
    q = noise(np.stack([(s + .22 * z + .25 * X.noise(.5, 2)) / .30, X.p[:, 0] * .3, z * .55], 1) + 33, 1); bar = smooth(.54, .62, q) * smooth(-.45, .15, wv) * (1 + ((smooth(1.4, 2.0, z)) - 1) * limb) * (1 - .6 * hm); col = mix(col, hexc('7a3d22')[None], .8 * bar); rim = smooth(.47, .52, q) * (1 - smooth(.54, .60, q)) * smooth(-.35, .2, wv) * (1 - hm); col = mix(col, hexc('1e1c1c')[None], .6 * rim)
    face = mix(hexc('4a443d') * np.ones_like(col), hexc('635a4d')[None], X.noise(.25, 3)); face = mix(face, hexc('a99c82')[None], .85 * (1 - smooth(-.30, -.14, hz + .05 * X.noise(.1, 2)))); face = mix(face, hexc('8c2f20')[None], .85 * bony); ring = X.near(*EYE['c'], .20) * smooth(-.02, .05, hz - .05); face = mix(face, hexc('c08a3c')[None], .6 * ring); col = mix(col, face, hm * .92); col = mix(col, hexc('171514')[None], .85 * X.near(*EYE['c'], .10) * hm); col = mix(col, hexc('3a3531')[None], .7 * ank)
    col = mix(col, hexc('9b8b69')[None], .30 * st * (sr > .5)); col = finish(X, col, r, dome, np.maximum(crease, .5 * scute), '6e6049', .16); rough = .72 + .1 * crease - .08 * bony; col, h, rough = mouthpaint(X, col, h, rough, '8a4a46', '3f2025'); return hardpaint(X, col, h, rough, 'c58a22', claw=('3d352c', '15120f'), pupil='round')


MATERIAL = 'creatures.Hunters'; ATLAS = 'hunters'; CELL = (2048, 2048, 0, 0, 1408, 2048); LOD_M = [35, 100, 300, 2000]
DATA = dict(name='Cinderjaw', kind='large two-legged predator (theropod)', what='the one you hear before you see', length_m=10.9, height_m=4.1, hip_height_m=3.3, mass_kg=6000, speeds=dict(walk=1.9, run=7.4), herd=dict(min=1, max=2, young=0, spacing_m=25), habitat=['forest edge', 'river flats', 'canyon floor'], diet='hunts and scavenges',
            senses=dict(notice_m=500, look_m=350, wake_m=300, flee_m=0, foot_notice_m=60, foot_flee_m=0, foot_warn_m=30), group_speed_variation=.05, turn_radius_m=7, behaviour='Does not flee an aircraft: it looks up, calls, and walks the way it was going. On foot it follows at a distance; keep the aircraft close. The herds know where it is: watch which way they all look.',
            sounds=[dict(id='step', what='slow deep footfalls felt before they are heard', clips=['walk', 'run'], hear_m=200), dict(id='breath', what='a long rattling breath', clips=['idle'], hear_m=40), dict(id='call', what='a closed-throat boom that opens into a hoarse roar', clips=['call'], hear_m=4000), dict(id='rumble', what='an almost inaudible low rumble, a warning on foot', clips=['idle', 'look'], hear_m=60), dict(id='feed', what='tearing, bone creaks', clips=['graze'], hear_m=50)])
