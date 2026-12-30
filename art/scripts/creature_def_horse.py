# Skyglass's wild horse, 2.5 m from nose to rump and 1.55 m at the withers: a deep chest, a long arched neck with a falling
# mane, a long head, clean legs with single hoofs, and a full tail that streams out at the gallop. The coat is light and
# dark enough for the game to tint each animal from black bay to pale dun.
import numpy as np
from creature_core import Tube, Ell, P, horn, ball, orient, smooth
import creature_mammal as M

ID = 'horse'; VOXEL = .0075; SIZE = 1.1
J = {'root': (None, 0, 0, 0), 'hips': ('root', 0, -.60, 1.36), 'spine1': ('hips', 0, -.25, 1.34), 'spine2': ('spine1', 0, .12, 1.32), 'chest': ('spine2', 0, .46, 1.32), 'breath': ('spine2', 0, .12, 1.12),
     'neck1': ('chest', 0, .72, 1.45), 'neck2': ('neck1', 0, .93, 1.74), 'head': ('neck2', 0, 1.10, 2.00), 'jaw': ('head', 0, 1.20, 1.90),
     'tail1': ('hips', 0, -.90, 1.46), 'tail2': ('tail1', 0, -1.10, 1.28),
     'thigh.L': ('hips', .18, -.64, 1.26), 'shin.L': ('thigh.L', .21, -.42, .88), 'foot.L': ('shin.L', .20, -.76, .55), 'toes.L': ('foot.L', .20, -.70, .10),
     'scap.L': ('chest', .15, .46, 1.44), 'arm.L': ('scap.L', .20, .70, 1.10), 'fore.L': ('arm.L', .19, .48, .86), 'hand.L': ('fore.L', .19, .56, .46), 'fingers.L': ('hand.L', .19, .58, .10)}
TIP = {'head': (0, 1.55, 1.62), 'jaw': (0, 1.49, 1.55), 'tail2': (0, -1.32, .80), 'toes.L': (.20, -.59, 0), 'fingers.L': (.19, .70, 0), 'breath': (0, .12, .86)}
PARTS = [
    Tube('axis', [(0, -1.02, 1.30, .03, .03, .03), (0, -.95, 1.38, .12, .12, .14), (0, -.74, 1.36, .28, .25, .33, 2.2), (0, -.42, 1.30, .29, .22, .34, 2.2), (0, -.06, 1.27, .29, .21, .37, 2.2), (0, .28, 1.29, .29, .25, .42, 2.2),
                  (0, .54, 1.33, .25, .29, .40, 2.1), (0, .72, 1.47, .17, .23, .28), (0, .86, 1.66, .11, .18, .21), (0, .99, 1.84, .09, .14, .15), (0, 1.09, 1.99, .085, .11, .11), (0, 1.16, 2.02, .075, .08, .08)],
         k=.14, n=200, soft=.09, bones=['tail2', 'tail1', 'hips', 'spine1', 'spine2', 'chest', 'neck1', 'neck2'], sections=[('tail', (0, -.95, 1.40)), ('body', (0, .66, 1.40)), ('neck', None)]),
    Tube('thigh', [(.12, -.66, 1.44, .12, .22, .24), (.19, -.63, 1.24, .15, .23, .26), (.22, -.52, 1.04, .12, .17, .17), (.215, -.42, .87, .075, .095, .10)], k=.12, bones=['thigh.L'], n=40, soft=.06, group='hind'),
    Tube('shin', [(.215, -.43, .90, .07, .09, .095), (.21, -.56, .73, .055, .065, .085), (.20, -.72, .59, .042, .048, .062), (.20, -.76, .54, .042, .05, .05)], k=.05, bones=['shin.L'], n=30, soft=.035, group='hind'),
    Tube('foot', [(.20, -.76, .57, .040, .045, .048), (.20, -.745, .40, .033, .036, .037), (.20, -.715, .19, .033, .036, .036), (.20, -.70, .12, .045, .050, .046)], k=.04, bones=['foot.L'], n=30, soft=.025, group='hind'),
    Tube('pastern', [(.20, -.70, .13, .044, .046, .044), (.20, -.665, .06, .055, .066, .055)], k=.03, bones=['toes.L'], n=14, soft=.02, group='hind', cap=.3),
    Tube('shoulder', [(.13, .42, 1.55, .08, .15, .15), (.18, .58, 1.30, .13, .21, .21), (.21, .70, 1.10, .11, .15, .15), (.21, .58, .98, .09, .11, .12)], k=.12, bones=['scap.L', 'arm.L'], n=30, soft=.07, group='fore'),
    Tube('arm', [(.20, .70, 1.10, .09, .11, .12), (.195, .58, .98, .085, .10, .12), (.19, .48, .86, .070, .085, .090)], k=.08, bones=['arm.L'], n=24, soft=.045, group='fore'),
    Tube('fore', [(.19, .48, .87, .068, .078, .078), (.19, .52, .70, .050, .058, .057), (.19, .555, .50, .039, .044, .044), (.19, .56, .44, .047, .052, .048)], k=.045, bones=['fore.L'], n=30, soft=.03, group='fore'),
    Tube('hand', [(.19, .56, .46, .040, .043, .043), (.19, .565, .28, .032, .035, .034), (.19, .575, .13, .043, .046, .043)], k=.035, bones=['hand.L'], n=24, soft=.022, group='fore'),
    Tube('paw', [(.19, .575, .13, .044, .045, .044), (.19, .615, .06, .055, .066, .055)], k=.03, bones=['fingers.L'], n=14, soft=.02, group='fore', cap=.3),
    Ell('buttock', (.13, -.80, 1.30), (.17, .21, .25), k=.16, group='body'), Ell('brisket', (.08, .68, 1.14), (.16, .19, .22), k=.16, group='body'),
    # the mane: a thin crest that falls from the poll to the withers
    Tube('mane', [(0, .42, 1.62, .030, .06, .05), (0, .62, 1.76, .036, .13, .06), (0, .82, 1.94, .036, .14, .06), (0, .99, 2.08, .030, .12, .05), (0, 1.13, 2.14, .022, .06, .04)], k=.05, bones=['chest', 'neck1', 'neck2'], n=40, soft=.04, group='body'),
    Tube('skull', [(0, 1.05, 2.02, .105, .10, .12), (0, 1.17, 2.00, .115, .11, .13), (0, 1.29, 1.89, .080, .085, .100), (0, 1.40, 1.77, .062, .060, .072), (0, 1.50, 1.67, .066, .058, .058), (0, 1.56, 1.61, .040, .035, .035)],
         k=.05, bones=['head'], n=50, soft=.03, group='head'),
    Tube('jaw', [(0, 1.09, 1.88, .075, .045, .060), (0, 1.26, 1.79, .058, .036, .048), (0, 1.40, 1.66, .040, .028, .032), (0, 1.49, 1.58, .034, .022, .026)], k=.02, bones=['jaw'], n=36, soft=.012, group='head'),
    Tube('ear', [(.065, 1.07, 2.11, .022, .032, .032), (.095, 1.05, 2.21, .016, .045, .045), (.11, 1.04, 2.31, .006, .012, .012)], k=.035, axis=(0, 1, 0), bones=['head'], n=24, soft=.02, group='ear', cap=.8),
    Ell('socket', (.115, 1.24, 1.975), (.028, .042, .032), k=.02, sub=True, group='head'), Ell('nostril', (.045, 1.545, 1.65), (.018, .022, .020), k=.014, sub=True, group='head'),
    # the tail: the dock and the long hair
    Tube('tassel', [(0, -1.06, 1.36, .055, .065, .065), (0, -1.18, 1.18, .085, .105, .105), (0, -1.27, .93, .085, .11, .11), (0, -1.31, .68, .055, .07, .07), (0, -1.33, .50, .018, .020, .020)], k=.05, bones=['tail2'], n=30, soft=.04, group='tail')]
EYE = dict(c=(.095, 1.24, 1.975), r=.028); LOOK = (1, -.45, 0); MOUTH_BACK = (0, 1.28, 1.80)


def hard(lod):
    out = []
    if lod < 2: v, f, t = ball(EYE['c'], EYE['r'], *[(10, 6), (5, 3)][lod]); out.append(('eye', 'eye', 'head', v, f, t))
    if lod < 2:
        for nm, bn, x, fr in (('hoof', 'toes.L', .20, -.665), ('paw', 'fingers.L', .19, .615)):
            v, f, t = horn([(x, fr - .02, .10), (x, fr + .03, .06), (x, fr + .075, .012)], [.050, .062, .052], [8, 5][lod], [2, 1][lod], tip=False); out.append((nm, 'claw', bn, v, orient(v, f), t))
    return out


TRIS = (6600, 1800, 500, 140); REGION = (1024, 1024); DENSITY = {'head': 1.7, 'ear': 1.2, 'eye+': 2.5, 'eye-': .4, 'sole': .4, 'in_hind': .6, 'in_fore': .6, 'hoof': .6, 'paw': .6}
FAR = 1.0
BREATH = ((0, .12, 1.05), (.45, .65, .42), .6)


def importance(V):
    f, z = -V[:, 1], V[:, 2]; w = np.full(len(V), .34); w[z < .8] = .62; w[(f > .95) & (z > 1.5)] = .62; return w


def chart_rules(c, p, n): return M.chart_rules(c, p, n, {'hind': ([0, .5, .9, 1.3], [.20, .20, .215, .19]), 'fore': ([0, .5, .9, 1.3], [.19, .19, .19, .20])})


LEGS = {'hind': (['thigh', 'shin', 'foot', 'toes'], 1), 'fore': (['arm', 'fore', 'hand', 'fingers'], -1)}


def clips(rig, Clip): return M.clips(rig, Clip, walk=(1.5, 1.05), run=(11.0, .48), tail=46)


def paint(X):
    from creature_skin import hexc, mix
    from creature_common import hardpaint
    z, f, d = X.z, X.f, X.dorsal; c = X.chart; n = len(z); limb = np.isin(c, ['hind', 'fore', 'in_hind', 'in_fore']); head = c == 'head'
    hair = X.noise(.010, 2, 0, (1, .28, 1)); clump = X.noise(.12, 3)
    col = mix(hexc('8a5a34') * np.ones((n, 3)), hexc('74462a')[None], X.noise(.45, 3))
    col = mix(col, hexc('a87c50')[None], (1 - smooth(-.75, -.1, d)) * ~limb * .7)
    col = mix(col, hexc('1a120e')[None], limb * (1 - smooth(.42, .72, z)))                                          # black stockings
    col = mix(col, hexc('3a271c')[None], head * smooth(1.42, 1.52, f))
    mane = X.near(0, .85, 2.02, .42) * smooth(.45, .75, d) * (~head); col = mix(col, hexc('140e0b')[None], np.clip(mane * 2, 0, 1))
    tail = smooth(.98, 1.08, -f) * (z < 1.40); col = mix(col, hexc('140e0b')[None], tail)
    col = col * (.84 + .32 * hair)[:, None] * (.9 + .2 * clump)[:, None]
    col = mix(col, hexc('171210')[None], X.near(.095, 1.24, 1.975, .048) * .85)
    h = .0035 * hair + .004 * clump; rough = np.full(n, .7)
    return hardpaint(X, np.clip(col, 0, 1), h, rough, '3a2008', claw=('2e2620', '14100d'), hornc=('cdbb92', 'f6f0dc'))


MATERIAL = 'creatures.Horses'; ATLAS = 'horses'; CELL = (1024, 1024, 0, 0, 1024, 1024); LOD_M = [22, 70, 230, 1600]
DATA = dict(name='Wild horse', kind='horse', what='the herd on the mirror', length_m=2.5, height_m=2.2, hip_height_m=1.5, mass_kg=420, speeds=dict(walk=1.5, run=12.5), herd=dict(min=8, max=60, young=0, spacing_m=6), habitat=['salt flat', 'steppe'], diet='grazes',
            senses=dict(notice_m=500, look_m=330, wake_m=250, flee_m=170, foot_notice_m=60, foot_flee_m=30), group_speed_variation=.12, turn_radius_m=2.8, behaviour='A herd stands about, and when an aircraft comes low it is off at a flat gallop, manes and tails streaming.',
            sounds=[dict(id='step', what='hoofs drumming', clips=['walk', 'run'], hear_m=250), dict(id='call', what='a whinny', clips=['call'], hear_m=700), dict(id='crop', what='tearing grass', clips=['graze'], hear_m=25)])
