# The mere buffalo of Veilcrown: a water buffalo of our own, a third as big again as the real one (4 m long, 2.2 m at the
# hump), blue-black with a paler belly and stockings, and long pale crescent horns three metres from tip to tip, which are
# what tells it from the air: dark on the pale shallows, pale crescents on the dark hide.
import numpy as np
from creature_core import Tube, Ell, P, horn, ball, orient, smooth
import creature_mammal as M

ID = 'buffalo'; VOXEL = .0095; SIZE = 1.5
J = {'root': (None, 0, 0, 0), 'hips': ('root', 0, -.90, 1.55), 'spine1': ('hips', 0, -.40, 1.56), 'spine2': ('spine1', 0, .20, 1.55), 'chest': ('spine2', 0, .75, 1.55), 'breath': ('spine2', 0, .20, 1.25),
     'neck1': ('chest', 0, 1.18, 1.60), 'neck2': ('neck1', 0, 1.45, 1.62), 'head': ('neck2', 0, 1.72, 1.64), 'jaw': ('head', 0, 1.86, 1.48),
     'tail1': ('hips', 0, -1.45, 1.70), 'tail2': ('tail1', 0, -1.62, 1.35),
     'thigh.L': ('hips', .33, -.95, 1.40), 'shin.L': ('thigh.L', .42, -.66, .94), 'foot.L': ('shin.L', .40, -1.04, .55), 'toes.L': ('foot.L', .40, -.95, .11),
     'scap.L': ('chest', .30, .76, 1.66), 'arm.L': ('scap.L', .43, 1.04, 1.22), 'fore.L': ('arm.L', .42, .69, .90), 'hand.L': ('fore.L', .40, .87, .48), 'fingers.L': ('hand.L', .40, .90, .11)}
TIP = {'head': (0, 2.25, 1.25), 'jaw': (0, 2.18, 1.16), 'tail2': (0, -1.68, .72), 'toes.L': (.40, -.71, 0), 'fingers.L': (.40, 1.14, 0), 'breath': (0, .20, .9)}
PARTS = [
    Tube('axis', [(0, -1.55, 1.50, .06, .07, .07), (0, -1.40, 1.55, .32, .24, .34, 2.3), (0, -1.05, 1.52, .52, .36, .52, 2.3), (0, -.55, 1.45, .56, .36, .58, 2.3), (0, 0, 1.40, .60, .40, .66, 2.3), (0, .50, 1.45, .58, .56, .70, 2.3),
                  (0, .90, 1.55, .48, .64, .66, 2.2), (0, 1.22, 1.58, .34, .40, .50), (0, 1.48, 1.62, .25, .27, .33), (0, 1.70, 1.66, .20, .21, .22), (0, 1.82, 1.64, .17, .17, .17)],
         k=.2, n=200, soft=.14, bones=['tail1', 'hips', 'spine1', 'spine2', 'chest', 'neck1', 'neck2'], sections=[('tail', (0, -1.38, 1.55)), ('body', (0, 1.12, 1.57)), ('neck', None)]),
    Tube('tail', [(0, -1.44, 1.72, .07, .07, .07), (0, -1.60, 1.42, .045, .045, .045), (0, -1.65, 1.05, .035, .035, .035), (0, -1.68, .78, .085, .085, .085), (0, -1.69, .58, .02, .02, .02)], k=.07, bones=['tail1', 'tail2'], n=40, soft=.03, group='tuft'),
    Tube('thigh', [(.22, -.98, 1.66, .20, .36, .40), (.37, -.92, 1.38, .25, .36, .42), (.43, -.78, 1.12, .20, .26, .27), (.43, -.66, .93, .13, .16, .17)], k=.2, bones=['thigh.L'], n=40, soft=.1, group='hind'),
    Tube('shin', [(.43, -.67, .96, .125, .155, .165), (.42, -.82, .78, .10, .115, .15), (.40, -.99, .60, .082, .09, .115), (.40, -1.04, .54, .085, .095, .095)], k=.09, bones=['shin.L'], n=30, soft=.06, group='hind'),
    Tube('foot', [(.40, -1.04, .58, .075, .085, .09), (.40, -1.01, .38, .065, .072, .07), (.40, -.97, .20, .068, .075, .072), (.40, -.95, .13, .095, .10, .09)], k=.07, bones=['foot.L'], n=30, soft=.045, group='hind'),
    Tube('pastern', [(.40, -.95, .14, .09, .095, .09), (.40, -.90, .055, .115, .14, .11)], k=.06, bones=['toes.L'], n=14, soft=.035, group='hind', cap=.3),
    Tube('shoulder', [(.26, .70, 1.86, .14, .28, .28), (.40, .92, 1.48, .23, .38, .38), (.45, 1.04, 1.22, .21, .28, .28), (.45, .88, 1.04, .17, .21, .22)], k=.2, bones=['scap.L', 'arm.L'], n=30, soft=.11, group='fore'),
    Tube('arm', [(.43, 1.04, 1.22, .17, .20, .22), (.43, .85, 1.05, .165, .19, .22), (.42, .69, .91, .13, .155, .165)], k=.14, bones=['arm.L'], n=24, soft=.08, group='fore'),
    Tube('fore', [(.42, .69, .92, .12, .14, .14), (.41, .79, .73, .09, .105, .105), (.40, .865, .52, .074, .082, .082), (.40, .87, .46, .086, .096, .09)], k=.08, bones=['fore.L'], n=30, soft=.055, group='fore'),
    Tube('hand', [(.40, .87, .48, .076, .082, .082), (.40, .88, .30, .064, .07, .068), (.40, .89, .14, .092, .097, .09)], k=.065, bones=['hand.L'], n=24, soft=.04, group='fore'),
    Tube('paw', [(.40, .89, .14, .09, .09, .09), (.40, .945, .055, .115, .14, .11)], k=.06, bones=['fingers.L'], n=14, soft=.035, group='fore', cap=.3),
    Ell('hump', (.10, .72, 1.98), (.26, .46, .24), pitch=12, k=.3, group='body'), Ell('pinbone', (.30, -1.30, 1.66), (.17, .24, .18), k=.18, group='body'), Ell('dewlap', (.05, 1.28, 1.20), (.11, .36, .30), pitch=30, k=.2, group='body'),
    Tube('skull', [(0, 1.66, 1.66, .20, .19, .21), (0, 1.84, 1.66, .235, .17, .22, 2.6), (0, 1.99, 1.52, .165, .14, .19), (0, 2.12, 1.38, .135, .12, .14), (0, 2.22, 1.29, .15, .12, .11, 2.6), (0, 2.28, 1.24, .08, .08, .07)],
         k=.09, bones=['head'], n=50, soft=.05, group='head'),
    Tube('jaw', [(0, 1.72, 1.46, .17, .08, .10), (0, 1.90, 1.38, .13, .07, .09), (0, 2.06, 1.26, .10, .06, .07), (0, 2.18, 1.17, .09, .045, .055)], k=.04, bones=['jaw'], n=36, soft=.025, group='head'),
    Tube('ear', [(.20, 1.68, 1.68, .03, .07, .07), (.36, 1.66, 1.63, .025, .12, .12), (.52, 1.64, 1.58, .015, .07, .07), (.60, 1.63, 1.55, .008, .015, .015)], k=.06, axis=(0, 1, 0), bones=['head'], n=30, soft=.03, group='ear', cap=.8),
    Ell('boss', (.13, 1.78, 1.86), (.14, .13, .09), k=.08, group='head'), Ell('socket', (.232, 1.90, 1.64), (.04, .06, .045), k=.03, sub=True, group='head'), Ell('nostril', (.085, 2.26, 1.31), (.035, .04, .03), k=.025, sub=True, group='head')]
EYE = dict(c=(.205, 1.90, 1.64), r=.040); LOOK = (1, -.45, 0); MOUTH_BACK = (0, 1.95, 1.33)

HORN = [(.14, 1.80, 1.86), (.55, 1.76, 1.92), (.98, 1.58, 2.00), (1.30, 1.28, 2.16), (1.42, .96, 2.38), (1.30, .76, 2.58)]


def hard(lod):
    out = []
    if lod < 2: v, f, t = ball(EYE['c'], EYE['r'], *[(10, 6), (5, 3)][lod]); out.append(('eye', 'eye', 'head', v, f, t))
    seg = [9, 7, 5, 3][lod]; thick = [1, 1, 1.15, 1.45][lod]
    v, f, t = horn(HORN if lod < 3 else [HORN[0], HORN[2], HORN[3], HORN[5]], [r * thick for r in ([.13, .115, .095, .07, .042, 0] if lod < 3 else [.13, .095, .07, 0])], seg, [12, 8, 5, 3][lod], flat=.8); out.append(('crescent', 'horn', 'head', v, orient(v, f), t))
    if lod < 2:
        for nm, bn, x, fr in (('hoof', 'toes.L', .40, -.90), ('paw', 'fingers.L', .40, .945)):
            for i, dx in enumerate((-.06, .06)):
                v, f, t = horn([(x + dx, fr - .04, .11), (x + dx * 1.2, fr + .075, .07), (x + dx * 1.3, fr + .19, .02)], [.082, .072, .02], [6, 4][lod], [2, 1][lod], tip=False); out.append((f'{nm}{i}', 'claw', bn, v, orient(v, f), t))
    return out


TRIS = (7000, 1900, 520, 140); REGION = (1024, 1024); DENSITY = {'head': 1.6, 'ear': 1.1, 'eye+': 2.5, 'eye-': .4, 'sole': .4, 'in_hind': .6, 'in_fore': .6, 'crescent': .8, **{f'{n}{i}': .6 for n in ('hoof', 'paw') for i in range(2)}}
FAR = 1.0
BREATH = ((0, .2, 1.2), (.85, 1.0, .75), .6)


def importance(V):
    f, z = -V[:, 1], V[:, 2]; w = np.full(len(V), .34); w[z < .85] = .6; w[(f > 1.6) & (z > 1.0)] = .6; return w


def chart_rules(c, p, n): return M.chart_rules(c, p, n, {'hind': ([0, .5, .95, 1.5], [.40, .40, .43, .36]), 'fore': ([0, .5, .95, 1.5], [.40, .40, .42, .42])})


LEGS = {'hind': (['thigh', 'shin', 'foot', 'toes'], 1), 'fore': (['arm', 'fore', 'hand', 'fingers'], -1)}


def clips(rig, Clip): return M.clips(rig, Clip, walk=(1.1, 1.15), run=(6.0, .56), pace=1.25)


def paint(X):
    from creature_skin import hexc, mix, noise
    from creature_common import hardpaint
    z, f, d = X.z, X.f, X.dorsal; c = X.chart; n = len(z)
    limb = np.isin(c, ['hind', 'fore', 'in_hind', 'in_fore']); hair = X.noise(.016, 2, 0, (1, .3, 1)); clump = X.noise(.14, 3)
    col = mix(hexc('2a2a30') * np.ones((n, 3)), hexc('3a3433')[None], X.noise(.6, 3))
    col = mix(col, hexc('141318')[None], smooth(.5, .98, d) * .55 * (~limb)); col = mix(col, hexc('5d514a')[None], (1 - smooth(-.85, -.3, d)) * (~limb) * .8)
    col = mix(col, hexc('a89c8c')[None], limb * (1 - smooth(.42, .62, z)) * .85)        # pale stockings
    head = c == 'head'; col = mix(col, hexc('968878')[None], head * X.near(0, 2.20, 1.24, .26) * .9); col = mix(col, hexc('151215')[None], X.near(0, 2.29, 1.27, .12))
    col = mix(col, hexc('8d7b70')[None], (c == 'ear') * smooth(.2, .9, -X.n[:, 1]) * .8)
    col = mix(col, hexc('17141a')[None], (c == 'tuft') * (1 - smooth(.8, 1.0, z)))
    col = col * (.85 + .30 * hair)[:, None] * (.88 + .24 * clump)[:, None]
    col = mix(col, hexc('0c0a0c')[None], X.near(.205, 1.90, 1.64, .065) * .85)
    wr = X.folds(z * .8 + f * .2, .11, 5, 3) * np.isin(c, ['neck', 'body']) * smooth(.6, 1.0, f); h = .004 * hair + .010 * clump - .012 * wr; rough = .78 - .08 * clump
    return hardpaint(X, np.clip(col, 0, 1), h, rough, '4a2c0c', claw=('2e2822', '100d0b'), hornc=('d6c8a6', 'efe7cf'))


MATERIAL = 'creatures.Meadow'; ATLAS = 'meadow'; CELL = (2048, 1024, 1024, 0, 1024, 1024); LOD_M = [28, 85, 260, 1600]
DATA = dict(name='Mere buffalo', kind='water buffalo', what='the great buffalo of the crater lake and the river mouth', length_m=4.0, height_m=2.6, hip_height_m=1.8, mass_kg=1500, speeds=dict(walk=1.2, run=7.5), herd=dict(min=10, max=40, young=0, spacing_m=6), habitat=['shallows', 'lake shore', 'river flats'], diet='grazes water plants and grass',
            senses=dict(notice_m=350, look_m=260, wake_m=200, flee_m=110, foot_notice_m=40, foot_flee_m=15), group_speed_variation=.12, turn_radius_m=3.2, behaviour='Slow to trouble. Turns its head to look; a low pass sends the herd lumbering off through the shallows.',
            sounds=[dict(id='step', what='heavy hoofs; splashing in the shallows', clips=['walk', 'run'], hear_m=200), dict(id='call', what='a deep lowing', clips=['call'], hear_m=900), dict(id='crop', what='tearing grass', clips=['graze'], hear_m=30)])
