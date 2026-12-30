# The ember sea lion of Emberhorn: a big eared seal of our own, 3.2 m long, tawny gold with a pale throat and dark flippers,
# pale enough that a colony reads on black sand. It goes about on its flippers as on short legs, head and chest held up.
import numpy as np
from creature_core import Tube, Ell, P, horn, ball, orient, smooth
import creature_mammal as M

ID = 'sealion'; VOXEL = .008; SIZE = 1.1
J = {'root': (None, 0, 0, 0), 'hips': ('root', 0, -.75, .48), 'spine1': ('hips', 0, -.35, .55), 'spine2': ('spine1', 0, .05, .66), 'chest': ('spine2', 0, .40, .80), 'breath': ('spine2', 0, .1, .5),
     'neck1': ('chest', 0, .65, 1.05), 'neck2': ('neck1', 0, .82, 1.32), 'head': ('neck2', 0, .97, 1.55), 'jaw': ('head', 0, 1.08, 1.47),
     'tail1': ('hips', 0, -1.15, .35), 'tail2': ('tail1', 0, -1.35, .24),
     'thigh.L': ('hips', .22, -.88, .42), 'shin.L': ('thigh.L', .36, -.68, .27), 'foot.L': ('shin.L', .40, -.98, .14), 'toes.L': ('foot.L', .46, -.98, .05),
     'scap.L': ('chest', .24, .36, .80), 'arm.L': ('scap.L', .40, .52, .56), 'fore.L': ('arm.L', .52, .32, .33), 'hand.L': ('fore.L', .58, .52, .13), 'fingers.L': ('hand.L', .64, .64, .045)}
TIP = {'head': (0, 1.40, 1.50), 'jaw': (0, 1.32, 1.42), 'tail2': (0, -1.55, .16), 'toes.L': (.52, -1.22, 0), 'fingers.L': (.76, .98, 0), 'breath': (0, .1, .2)}
PARTS = [
    Tube('axis', [(0, -1.50, .18, .03, .03, .03), (0, -1.25, .28, .14, .10, .11), (0, -1.0, .40, .27, .22, .24), (0, -.60, .50, .38, .33, .36), (0, -.10, .60, .46, .40, .43), (0, .30, .75, .45, .42, .45),
                  (0, .58, .97, .31, .30, .32), (0, .76, 1.22, .20, .20, .22), (0, .90, 1.45, .16, .17, .17), (0, 1.02, 1.56, .13, .13, .13)],
         k=.15, n=200, soft=.10, bones=['tail2', 'tail1', 'hips', 'spine1', 'spine2', 'chest', 'neck1', 'neck2'], sections=[('tail', (0, -1.05, .38)), ('body', (0, .60, 1.0)), ('neck', None)]),
    # the fore flippers: a thick arm down and a broad flat blade turned out
    Tube('shoulder', [(.20, .34, .82, .10, .17, .17), (.34, .46, .66, .12, .18, .18), (.42, .50, .55, .09, .13, .13)], k=.14, bones=['scap.L', 'arm.L'], n=24, soft=.07, group='fore'),
    Tube('arm', [(.40, .51, .56, .09, .12, .12), (.48, .40, .43, .075, .11, .11), (.52, .33, .33, .065, .095, .095)], k=.08, bones=['arm.L'], n=24, soft=.05, group='fore'),
    Tube('fore', [(.52, .33, .34, .065, .09, .09), (.55, .43, .23, .06, .085, .085), (.58, .52, .13, .07, .075, .075)], k=.06, bones=['fore.L'], n=24, soft=.04, group='fore'),
    Tube('hand', [(.575, .51, .12, .11, .06, .07), (.66, .66, .06, .17, .035, .04), (.74, .86, .035, .12, .02, .025), (.78, .98, .025, .03, .012, .012)], k=.05, bones=['hand.L', 'fingers.L'], n=30, soft=.03, group='fore'),
    Tube('thigh', [(.14, -.90, .46, .11, .15, .15), (.28, -.80, .36, .10, .12, .12), (.36, -.69, .27, .07, .085, .085)], k=.09, bones=['thigh.L'], n=24, soft=.05, group='hind'),
    Tube('shin', [(.36, -.69, .28, .07, .08, .08), (.39, -.84, .20, .06, .065, .065), (.40, -.97, .13, .055, .06, .06)], k=.05, bones=['shin.L'], n=24, soft=.035, group='hind'),
    Tube('foot', [(.40, -.97, .13, .07, .05, .055), (.46, -1.08, .06, .13, .03, .035), (.52, -1.22, .03, .09, .018, .02), (.55, -1.32, .022, .025, .01, .01)], k=.04, bones=['foot.L', 'toes.L'], n=24, soft=.025, group='hind'),
    Tube('skull', [(0, .93, 1.55, .125, .12, .13), (0, 1.07, 1.57, .145, .125, .12), (0, 1.20, 1.54, .10, .085, .09), (0, 1.32, 1.52, .085, .07, .06), (0, 1.40, 1.50, .04, .04, .035)], k=.05, bones=['head'], n=40, soft=.03, group='head'),
    Tube('jaw', [(0, 1.00, 1.45, .10, .045, .07), (0, 1.16, 1.43, .08, .035, .05), (0, 1.32, 1.43, .045, .025, .03)], k=.02, bones=['jaw'], n=30, soft=.012, group='head'),
    Tube('ear', [(.13, .98, 1.60, .012, .025, .025), (.19, .92, 1.62, .008, .014, .014), (.22, .88, 1.61, .004, .005, .005)], k=.015, axis=(0, 1, 0), bones=['head'], n=14, soft=.01, group='ear'),
    Ell('socket', (.128, 1.17, 1.60), (.026, .035, .028), k=.018, sub=True, group='head'), Ell('nostril', (.035, 1.40, 1.53), (.012, .014, .012), k=.01, sub=True, group='head'), Ell('muzzle', (.05, 1.30, 1.49), (.055, .07, .045), k=.035, group='head')]
EYE = dict(c=(.115, 1.17, 1.60), r=.028); LOOK = (1, -.45, 0); MOUTH_BACK = (0, 1.12, 1.47)


def hard(lod):
    out = []
    if lod < 2: v, f, t = ball(EYE['c'], EYE['r'], *[(10, 6), (5, 3)][lod]); out.append(('eye', 'eye', 'head', v, f, t))
    return out


TRIS = (6200, 1700, 480, 130); REGION = (1024, 1024); DENSITY = {'head': 1.7, 'ear': 1.0, 'eye+': 2.5, 'eye-': .4, 'sole': .4, 'in_hind': .7, 'in_fore': .7}
FAR = 1.0
BREATH = ((0, .1, .55), (.55, .8, .5), .6)


def importance(V):
    f, z = -V[:, 1], V[:, 2]; w = np.full(len(V), .36); w[z < .3] = .55; w[(f > .8) & (z > 1.2)] = .62; return w


def chart_rules(c, p, n): return M.chart_rules(c, p, n, {'hind': ([0, .2, .35, .5], [.46, .40, .34, .2]), 'fore': ([0, .2, .4, .7], [.66, .57, .48, .3])})


LEGS = {'hind': (['thigh', 'shin', 'foot', 'toes'], 1), 'fore': (['arm', 'fore', 'hand', 'fingers'], -1)}


def clips(rig, Clip):
    from creature_common import standard
    W = {'hind.L': 0, 'fore.L': .25, 'hind.R': .5, 'fore.R': .75}; G = {'hind.L': 0, 'hind.R': .08, 'fore.L': .5, 'fore.R': .58}
    return standard(rig, Clip, dict(k=.3, q=.9, shut=0, neckw=[1, 1], tail=-1, scap=10,
        idle=dict(T=7, yaw=28, head=4, neck=4), graze=dict(T=7, w=[1, 1], head=-10, z=.3, bow=10, kneel=.05, sweep=20, fade=1.0),
        walk=dict(v=.7, T=1.0, phase=W, duty={'hind': .62, 'fore': .62}, lift={'hind': .07, 'fore': .11}, toe={'hind': 12, 'fore': 22}, foot={'hind': 8, 'fore': 20}, width={'hind': 0, 'fore': 0}, bob=.05, nod=4.0, head=0, neck=0, sway=1.6),
        run=dict(v=1.9, T=.62, phase=G, duty={'hind': .42, 'fore': .42}, lift={'hind': .14, 'fore': .2}, toe={'hind': 18, 'fore': 30}, foot={'hind': 10, 'fore': 26}, width={'hind': .02, 'fore': .02}, bob=.14, bobph=.6, effort=2.0, sway=.5, nod=5.0, neck=-22, head=12, note='a galumphing bound'),
        look=dict(T=6, neck=8, head=10, yaw=30, roll=10, body=2), call=dict(T=2.6, neck=16, head=30, gape=28, body=4, shake=1.2, note='barking with its head thrown up, 28% to 74%')))


def paint(X):
    from creature_skin import hexc, mix, noise
    from creature_common import hardpaint
    z, f, d = X.z, X.f, X.dorsal; c = X.chart; n = len(z)
    flip = np.isin(c, ['hind', 'fore', 'in_hind', 'in_fore', 'sole']); hair = X.noise(.012, 2, 0, (1, .3, 1))
    col = mix(hexc('b98b4e') * np.ones((n, 3)), hexc('9c7040')[None], X.noise(.35, 3)); col = mix(col, hexc('7a5432')[None], smooth(.6, .98, d) * .5)
    col = mix(col, hexc('ecd9a8')[None], (1 - smooth(-.7, -.1, d)) * (~flip) * .9)
    col = mix(col, hexc('f0e0b4')[None], smooth(.9, 1.2, z) * smooth(.55, .8, f) * .45)       # the pale mane
    col = mix(col, hexc('3a2b20')[None], flip * (1 - smooth(.20, .45, z)) * .95)
    col = mix(col, hexc('2a1d14')[None], X.near(0, 1.40, 1.52, .09) * .9)
    col = col * (.88 + .24 * hair)[:, None] * (.9 + .2 * X.noise(.1, 3))[:, None]
    col = mix(col, hexc('120e0b')[None], X.near(.115, 1.17, 1.60, .045) * .85)
    h = .003 * hair + .004 * X.noise(.08, 3); rough = np.full(n, .62)
    return hardpaint(X, np.clip(col, 0, 1), h, rough, '241406', claw=('3a2f24', '17120e'), hornc=('cdbb92', 'f6f0dc'))


MATERIAL = 'creatures.Cinder'; ATLAS = 'cinder'; CELL = (2048, 1024, 1024, 0, 1024, 1024); LOD_M = [24, 75, 240, 1600]
DATA = dict(name='Ember sea lion', kind='sea lion', what='the barking crowd of the black beaches', length_m=3.2, height_m=1.7, hip_height_m=.6, mass_kg=520, speeds=dict(walk=.7, run=1.9), herd=dict(min=10, max=60, young=0, spacing_m=3), habitat=['beach', 'rocks', 'surf'], diet='fish',
            senses=dict(notice_m=350, look_m=250, wake_m=200, flee_m=140, foot_notice_m=30, foot_flee_m=10), group_speed_variation=.15, turn_radius_m=1.2, behaviour='Lies and barks on the black beach; a low pass sends the whole colony galloping into the surf, and it hauls out again after.',
            sounds=[dict(id='step', what='flippers slapping', clips=['walk', 'run'], hear_m=60), dict(id='call', what='barking', clips=['call'], hear_m=900)])
