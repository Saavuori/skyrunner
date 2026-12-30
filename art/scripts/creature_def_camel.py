# Palesand's camel, one hump, 2.9 m long and 2.2 m at the top of it: long thin legs with broad pads, a neck that dips and
# rises again to a small long head, the one high hump, a thin tail. Sandy, so it is its long shadow and its line that read.
import numpy as np
from creature_core import Tube, Ell, P, horn, ball, orient, smooth
import creature_mammal as M

ID = 'camel'; VOXEL = .0075; SIZE = 1.1
J = {'root': (None, 0, 0, 0), 'hips': ('root', 0, -.62, 1.66), 'spine1': ('hips', 0, -.25, 1.66), 'spine2': ('spine1', 0, .12, 1.66), 'chest': ('spine2', 0, .48, 1.62), 'breath': ('spine2', 0, .12, 1.40),
     'neck1': ('chest', 0, .80, 1.52), 'neck2': ('neck1', 0, 1.18, 1.58), 'head': ('neck2', 0, 1.34, 2.24), 'jaw': ('head', 0, 1.43, 2.17),
     'tail1': ('hips', 0, -.90, 1.70), 'tail2': ('tail1', 0, -1.02, 1.40),
     'thigh.L': ('hips', .17, -.66, 1.54), 'shin.L': ('thigh.L', .20, -.46, 1.08), 'foot.L': ('shin.L', .19, -.80, .68), 'toes.L': ('foot.L', .19, -.73, .10),
     'scap.L': ('chest', .15, .46, 1.72), 'arm.L': ('scap.L', .19, .66, 1.32), 'fore.L': ('arm.L', .18, .50, 1.04), 'hand.L': ('fore.L', .18, .57, .56), 'fingers.L': ('hand.L', .18, .58, .10)}
TIP = {'head': (0, 1.80, 2.14), 'jaw': (0, 1.74, 2.09), 'tail2': (0, -1.08, .98), 'toes.L': (.19, -.60, 0), 'fingers.L': (.18, .71, 0), 'breath': (0, .12, 1.12)}
PARTS = [
    Tube('axis', [(0, -.99, 1.60, .03, .03, .03), (0, -.92, 1.68, .11, .11, .13), (0, -.72, 1.66, .26, .22, .32, 2.2), (0, -.40, 1.62, .29, .24, .36, 2.2), (0, -.05, 1.62, .30, .30, .40, 2.2), (0, .28, 1.62, .29, .26, .46, 2.2),
                  (0, .54, 1.62, .24, .24, .44, 2.1), (0, .76, 1.54, .15, .17, .24), (0, .96, 1.46, .105, .14, .17), (0, 1.16, 1.57, .085, .11, .13), (0, 1.27, 1.86, .08, .10, .10), (0, 1.33, 2.20, .075, .09, .09), (0, 1.40, 2.27, .06, .07, .07)],
         k=.12, n=200, soft=.09, bones=['tail2', 'tail1', 'hips', 'spine1', 'spine2', 'chest', 'neck1', 'neck2'], sections=[('tail', (0, -.95, 1.66)), ('body', (0, .66, 1.58)), ('neck', None)]),
    Tube('hump', [(0, -.45, 1.84, .15, .10, .10), (0, -.20, 2.00, .17, .17, .12), (0, -.02, 2.10, .12, .14, .12), (0, .16, 1.96, .14, .12, .10), (0, .34, 1.84, .12, .08, .08)], k=.16, bones=['spine1', 'spine2'], n=40, soft=.1, group='body'),
    Tube('thigh', [(.11, -.68, 1.70, .10, .20, .22), (.18, -.64, 1.48, .12, .18, .20), (.21, -.54, 1.28, .085, .12, .12), (.205, -.46, 1.08, .058, .072, .076)], k=.11, bones=['thigh.L'], n=40, soft=.06, group='hind'),
    Tube('shin', [(.205, -.47, 1.10, .052, .066, .07), (.20, -.62, .90, .040, .047, .058), (.19, -.77, .72, .034, .040, .048), (.19, -.80, .67, .037, .046, .044)], k=.04, bones=['shin.L'], n=30, soft=.03, group='hind'),
    Tube('foot', [(.19, -.80, .70, .032, .036, .040), (.19, -.78, .48, .028, .031, .031), (.19, -.745, .22, .029, .031, .031), (.19, -.73, .12, .042, .046, .042)], k=.035, bones=['foot.L'], n=30, soft=.022, group='hind'),
    Tube('pastern', [(.19, -.73, .13, .042, .044, .042), (.19, -.69, .05, .07, .09, .05)], k=.03, bones=['toes.L'], n=14, soft=.02, group='hind', cap=.3),
    Tube('shoulder', [(.13, .44, 1.78, .07, .13, .13), (.17, .56, 1.52, .11, .17, .17), (.195, .66, 1.32, .09, .12, .12), (.19, .58, 1.18, .07, .085, .09)], k=.11, bones=['scap.L', 'arm.L'], n=30, soft=.07, group='fore'),
    Tube('arm', [(.19, .66, 1.32, .072, .085, .09), (.185, .57, 1.18, .065, .075, .085), (.18, .50, 1.04, .055, .065, .068)], k=.07, bones=['arm.L'], n=24, soft=.04, group='fore'),
    Tube('fore', [(.18, .50, 1.05, .054, .060, .060), (.18, .535, .83, .038, .044, .043), (.18, .565, .60, .032, .036, .036), (.18, .57, .54, .044, .050, .044)], k=.04, bones=['fore.L'], n=30, soft=.028, group='fore'),
    Tube('hand', [(.18, .57, .56, .034, .036, .036), (.18, .575, .34, .027, .029, .028), (.18, .58, .12, .040, .043, .040)], k=.03, bones=['hand.L'], n=24, soft=.02, group='fore'),
    Tube('paw', [(.18, .58, .13, .042, .043, .042), (.18, .625, .05, .07, .09, .05)], k=.03, bones=['fingers.L'], n=14, soft=.02, group='fore', cap=.3),
    Tube('skull', [(0, 1.30, 2.27, .085, .085, .09), (0, 1.43, 2.26, .098, .09, .10), (0, 1.56, 2.22, .064, .062, .072), (0, 1.68, 2.17, .055, .055, .055), (0, 1.77, 2.15, .060, .055, .050), (0, 1.81, 2.14, .032, .03, .03)],
         k=.045, bones=['head'], n=50, soft=.028, group='head'),
    Tube('jaw', [(0, 1.36, 2.16, .06, .036, .05), (0, 1.52, 2.14, .046, .03, .036), (0, 1.66, 2.09, .040, .028, .030), (0, 1.74, 2.07, .034, .022, .026)], k=.018, bones=['jaw'], n=36, soft=.012, group='head'),
    Tube('ear', [(.065, 1.33, 2.33, .020, .025, .025), (.11, 1.31, 2.39, .014, .030, .030), (.13, 1.30, 2.45, .006, .010, .010)], k=.028, axis=(0, 1, 0), bones=['head'], n=20, soft=.018, group='ear', cap=.8),
    Ell('socket', (.098, 1.47, 2.27), (.026, .038, .030), k=.018, sub=True, group='head'), Ell('nostril', (.04, 1.79, 2.17), (.016, .02, .016), k=.012, sub=True, group='head'),
    Tube('tassel', [(0, -.90, 1.72, .055, .06, .06), (0, -1.00, 1.60, .036, .04, .04), (0, -1.04, 1.42, .030, .032, .032), (0, -1.07, 1.14, .042, .05, .05), (0, -1.08, 1.00, .018, .02, .02)], k=.05, bones=['tail1', 'tail2'], n=30, soft=.03, group='tail')]
EYE = dict(c=(.082, 1.47, 2.27), r=.026); LOOK = (1, -.45, 0); MOUTH_BACK = (0, 1.52, 2.14)


def hard(lod):
    out = []
    if lod < 2: v, f, t = ball(EYE['c'], EYE['r'], *[(10, 6), (5, 3)][lod]); out.append(('eye', 'eye', 'head', v, f, t))
    if lod < 2:
        for nm, bn, x, fr in (('hoof', 'toes.L', .19, -.69), ('paw', 'fingers.L', .18, .625)):
            v, f, t = horn([(x, fr - .02, .10), (x, fr + .03, .06), (x, fr + .075, .012)], [.050, .062, .052], [8, 5][lod], [2, 1][lod], tip=False); out.append((nm, 'claw', bn, v, orient(v, f), t))
    return out


TRIS = (6600, 1800, 500, 140); REGION = (1024, 1024); DENSITY = {'head': 1.7, 'ear': 1.2, 'eye+': 2.5, 'eye-': .4, 'sole': .4, 'in_hind': .6, 'in_fore': .6, 'hoof': .6, 'paw': .6}
FAR = 1.0
BREATH = ((0, .12, 1.35), (.45, .65, .42), .6)


def importance(V):
    f, z = -V[:, 1], V[:, 2]; w = np.full(len(V), .34); w[z < .9] = .62; w[(f > 1.1) & (z > 1.9)] = .62; return w


def chart_rules(c, p, n): return M.chart_rules(c, p, n, {'hind': ([0, .6, 1.1, 1.6], [.19, .19, .205, .18]), 'fore': ([0, .6, 1.1, 1.6], [.18, .18, .18, .19])})


LEGS = {'hind': (['thigh', 'shin', 'foot', 'toes'], 1), 'fore': (['arm', 'fore', 'hand', 'fingers'], -1)}


def clips(rig, Clip): return M.clips(rig, Clip, walk=(1.15, 1.45), run=(9.0, .62))


def paint(X):
    from creature_skin import hexc, mix
    from creature_common import hardpaint
    z, f, d = X.z, X.f, X.dorsal; c = X.chart; n = len(z); limb = np.isin(c, ['hind', 'fore', 'in_hind', 'in_fore']); head = c == 'head'
    hair = X.noise(.012, 2, 0, (1, .4, 1)); clump = X.noise(.10, 3)
    col = mix(hexc('a9733f') * np.ones((n, 3)), hexc('8d5c30')[None], X.noise(.4, 3))
    col = mix(col, hexc('6e4522')[None], smooth(.7, .98, d) * ~limb * .7)
    col = mix(col, hexc('c9a06c')[None], (1 - smooth(-.75, -.15, d)) * ~limb * .7)
    col = mix(col, hexc('7c552f')[None], limb * (1 - smooth(.5, .9, z)) * .6)
    col = mix(col, hexc('5a3a20')[None], np.clip(X.near(0, -.02, 2.14, .24) * 1.6, 0, 1))                       # the dark tuft on the hump
    col = mix(col, hexc('6e4a2c')[None], head * smooth(1.68, 1.80, f))
    col = col * (.86 + .28 * hair)[:, None] * (.9 + .2 * clump)[:, None]
    col = mix(col, hexc('171210')[None], X.near(.082, 1.47, 2.27, .044) * .85)
    h = .004 * hair + .006 * clump; rough = np.full(n, .86)
    return hardpaint(X, np.clip(col, 0, 1), h, rough, '3a2008', claw=('6a5238', '2a2016'), hornc=('cdbb92', 'f6f0dc'))


MATERIAL = 'creatures.Camels'; ATLAS = 'camels'; CELL = (1024, 1024, 0, 0, 1024, 1024); LOD_M = [24, 75, 240, 1700]
DATA = dict(name='Camel', kind='camel', what='the slow line over the dunes', length_m=2.9, height_m=2.4, hip_height_m=1.7, mass_kg=550, speeds=dict(walk=1.3, run=10.0), herd=dict(min=4, max=30, young=0, spacing_m=7), habitat=['dunes', 'oasis'], diet='dry scrub',
            senses=dict(notice_m=450, look_m=300, wake_m=250, flee_m=100, foot_notice_m=50, foot_flee_m=20), group_speed_variation=.08, turn_radius_m=3.2, behaviour='Walks the sand in a long line. A low pass makes it swing into a rolling gallop.',
            sounds=[dict(id='step', what='pads in sand', clips=['walk', 'run'], hear_m=80), dict(id='call', what='a gurgling bellow', clips=['call'], hear_m=600), dict(id='crop', what='chewing', clips=['graze'], hear_m=20)])
