# Lanternwell's wild boar, 1.6 m and about 100 kg (the game draws it far larger): a deep chest and high shoulders that fall
# away to the hams, a long head ending in the flat disc of the snout, upright ears, short legs, a bristle crest down the
# back, pale tusks. Nearly black against the grass. (creature_def_piglet.py: her young, striped.)
import numpy as np
from creature_core import Tube, Ell, P, horn, ball, orient, smooth
import creature_mammal as M

ID = 'boar'; VOXEL = .0052; SIZE = .7
J = {'root': (None, 0, 0, 0), 'hips': ('root', 0, -.44, .66), 'spine1': ('hips', 0, -.19, .68), 'spine2': ('spine1', 0, .08, .68), 'chest': ('spine2', 0, .32, .68), 'breath': ('spine2', 0, .08, .55),
     'neck1': ('chest', 0, .50, .68), 'neck2': ('neck1', 0, .62, .67), 'head': ('neck2', 0, .74, .66), 'jaw': ('head', 0, .80, .56),
     'tail1': ('hips', 0, -.66, .72), 'tail2': ('tail1', 0, -.75, .60),
     'thigh.L': ('hips', .13, -.46, .62), 'shin.L': ('thigh.L', .16, -.32, .42), 'foot.L': ('shin.L', .15, -.51, .24), 'toes.L': ('foot.L', .15, -.46, .055),
     'scap.L': ('chest', .11, .28, .76), 'arm.L': ('scap.L', .16, .42, .52), 'fore.L': ('arm.L', .14, .31, .37), 'hand.L': ('fore.L', .14, .37, .18), 'fingers.L': ('hand.L', .14, .385, .055)}
TIP = {'head': (0, 1.16, .50), 'jaw': (0, 1.08, .45), 'tail2': (0, -.80, .40), 'toes.L': (.15, -.38, 0), 'fingers.L': (.14, .465, 0), 'breath': (0, .08, .38)}
PARTS = [
    Tube('axis', [(0, -.76, .64, .02, .02, .02), (0, -.69, .66, .10, .11, .12), (0, -.50, .66, .20, .18, .23), (0, -.20, .64, .22, .21, .27), (0, .08, .66, .24, .26, .30), (0, .30, .69, .25, .31, .29),
                  (0, .48, .70, .21, .27, .25), (0, .62, .68, .165, .19, .19), (0, .74, .67, .14, .14, .14)],
         k=.09, n=160, soft=.06, bones=['tail2', 'tail1', 'hips', 'spine1', 'spine2', 'chest', 'neck1', 'neck2'], sections=[('tail', (0, -.68, .66)), ('body', (0, .48, .70)), ('neck', None)]),
    Tube('thigh', [(.09, -.47, .70, .08, .13, .14), (.14, -.44, .58, .095, .14, .15), (.165, -.37, .50, .075, .10, .10), (.16, -.32, .42, .05, .062, .065)], k=.08, bones=['thigh.L'], n=30, soft=.04, group='hind'),
    Tube('shin', [(.16, -.325, .43, .045, .058, .06), (.155, -.41, .33, .033, .04, .052), (.15, -.51, .24, .028, .033, .037)], k=.035, bones=['shin.L'], n=20, soft=.022, group='hind'),
    Tube('foot', [(.15, -.51, .25, .026, .030, .032), (.15, -.49, .15, .022, .024, .024), (.15, -.46, .065, .028, .031, .028)], k=.025, bones=['foot.L'], n=20, soft=.016, group='hind'),
    Tube('pastern', [(.15, -.46, .07, .027, .029, .027), (.15, -.43, .028, .034, .044, .034)], k=.02, bones=['toes.L'], n=12, soft=.012, group='hind', cap=.3),
    Tube('shoulder', [(.09, .27, .80, .06, .12, .12), (.15, .36, .65, .085, .14, .14), (.16, .42, .52, .068, .09, .09)], k=.08, bones=['scap.L', 'arm.L'], n=24, soft=.045, group='fore'),
    Tube('arm', [(.155, .42, .53, .062, .07, .075), (.145, .37, .45, .052, .062, .068), (.14, .31, .37, .045, .052, .055)], k=.05, bones=['arm.L'], n=18, soft=.03, group='fore'),
    Tube('fore', [(.14, .31, .38, .042, .048, .048), (.14, .345, .29, .03, .035, .034), (.14, .37, .185, .027, .030, .030)], k=.03, bones=['fore.L'], n=20, soft=.02, group='fore'),
    Tube('hand', [(.14, .37, .19, .025, .028, .028), (.14, .38, .11, .021, .023, .022), (.14, .385, .065, .028, .030, .028)], k=.025, bones=['hand.L'], n=16, soft=.015, group='fore'),
    Tube('paw', [(.14, .385, .07, .027, .028, .027), (.14, .42, .028, .034, .044, .034)], k=.02, bones=['fingers.L'], n=12, soft=.012, group='fore', cap=.3),
    Ell('ham', (.09, -.55, .62), (.12, .14, .16), k=.10, group='body'),
    Tube('crest', [(0, -.30, .86, .018, .03, .03), (0, .02, .91, .024, .06, .05), (0, .30, .99, .028, .08, .06), (0, .52, .96, .026, .075, .06), (0, .70, .82, .018, .05, .04)], k=.045, bones=['spine1', 'spine2', 'chest', 'neck1'], n=40, soft=.04, group='body'),
    Tube('skull', [(0, .70, .69, .135, .125, .13), (0, .85, .645, .112, .10, .12), (0, .98, .585, .072, .062, .082), (0, 1.09, .535, .056, .048, .056), (0, 1.145, .515, .064, .060, .060), (0, 1.165, .508, .030, .03, .03)],
         k=.035, bones=['head'], n=50, soft=.022, group='head'),
    Tube('jaw', [(0, .76, .545, .085, .04, .055), (0, .92, .505, .052, .030, .038), (0, 1.05, .472, .030, .022, .026)], k=.02, bones=['jaw'], n=30, soft=.012, group='head'),
    Tube('ear', [(.085, .72, .78, .018, .035, .035), (.135, .70, .88, .012, .05, .05), (.17, .68, .97, .006, .012, .012)], k=.028, axis=(0, 1, 0), bones=['head'], n=24, soft=.016, group='ear', cap=.8),
    Ell('socket', (.108, .86, .70), (.022, .030, .024), k=.014, sub=True, group='head'), Ell('nostril', (.026, 1.172, .515), (.013, .018, .016), k=.008, sub=True, group='head'),
    Tube('tassel', [(0, -.75, .60, .016, .016, .016), (0, -.79, .45, .022, .022, .022), (0, -.80, .39, .010, .010, .010)], k=.02, bones=['tail2'], n=16, soft=.015, group='tail')]
EYE = dict(c=(.090, .86, .70), r=.020); LOOK = (1, -.45, 0); MOUTH_BACK = (0, .86, .53)


def hard(lod):
    out = []
    if lod < 2: v, f, t = ball(EYE['c'], EYE['r'], *[(8, 5), (5, 3)][lod]); out.append(('eye', 'eye', 'head', v, f, t))
    thick = [1, 1.1, 1.4, 2.0][lod]
    if lod < 3:
        v, f, t = horn([(.05, 1.06, .49), (.085, 1.085, .53), (.095, 1.075, .59), (.085, 1.05, .625)], [.018 * thick, .015 * thick, .009 * thick, 0], [6, 4, 3][lod], [5, 3, 2][lod]); out.append(('tusk', 'tooth', 'head', v, orient(v, f), t))
    if lod < 2:
        for nm, bn, x, fr in (('hoof', 'toes.L', .15, -.43), ('paw', 'fingers.L', .14, .42)):
            for i, dx in enumerate((-.017, .017)):
                v, f, t = horn([(x + dx, fr - .012, .048), (x + dx * 1.2, fr + .022, .032), (x + dx * 1.3, fr + .055, .008)], [.024, .021, .006], [5, 4][lod], [2, 1][lod], tip=False); out.append((f'{nm}{i}', 'claw', bn, v, orient(v, f), t))
    return out


TRIS = (5200, 1500, 420, 120); REGION = (1024, 1024); DENSITY = {'head': 1.7, 'ear': 1.2, 'eye+': 2.5, 'eye-': .4, 'sole': .4, 'in_hind': .6, 'in_fore': .6, 'tusk': .7, **{f'{n}{i}': .6 for n in ('hoof', 'paw') for i in range(2)}}
FAR = 1.0
BREATH = ((0, .08, .50), (.34, .5, .34), .6)


def importance(V):
    f, z = -V[:, 1], V[:, 2]; w = np.full(len(V), .36); w[z < .35] = .6; w[(f > .75) & (z > .4)] = .66; return w


def chart_rules(c, p, n): return M.chart_rules(c, p, n, {'hind': ([0, .25, .45, .7], [.15, .15, .16, .13]), 'fore': ([0, .25, .45, .7], [.14, .14, .15, .14])})


LEGS = {'hind': (['thigh', 'shin', 'foot', 'toes'], 1), 'fore': (['arm', 'fore', 'hand', 'fingers'], -1)}


def clips(rig, Clip): return M.clips(rig, Clip, walk=(1.0, .70), run=(7.5, .36), pace=.55)


def paint(X):
    from creature_skin import hexc, mix
    from creature_common import hardpaint
    z, f, d = X.z, X.f, X.dorsal; c = X.chart; n = len(z); limb = np.isin(c, ['hind', 'fore', 'in_hind', 'in_fore']); head = c == 'head'
    hair = X.noise(.008, 2, 0, (1, .25, 1)); clump = X.noise(.06, 3)
    col = mix(hexc('2c211b') * np.ones((n, 3)), hexc('4a382a')[None], X.noise(.25, 3))
    col = mix(col, hexc('15100d')[None], smooth(.5, .95, d) * ~limb)                                   # the black crest
    col = mix(col, hexc('6b5744')[None], (1 - smooth(-.8, -.3, d)) * ~limb * .7)
    col = mix(col, hexc('17110e')[None], limb * (1 - smooth(.18, .42, z)))
    col = mix(col, hexc('5d4a3a')[None], head * smooth(.9, 1.0, f) * .6); col = mix(col, hexc('8a6a5e')[None], head * smooth(1.135, 1.155, f))
    col = mix(col, hexc('9a8a70')[None], head * X.near(0, .93, .52, .13) * .55)                          # the pale whisker stripe
    col = col * (.8 + .4 * hair)[:, None] * (.9 + .2 * clump)[:, None]
    h = .0045 * hair + .004 * clump; rough = np.full(n, .88)
    return hardpaint(X, np.clip(col, 0, 1), h, rough, '2a160a', claw=('2a211b', '0f0b09'), hornc=('cdbb92', 'f6f0dc'))


MATERIAL = 'creatures.Boars'; ATLAS = 'boars'; CELL = (2048, 1024, 0, 0, 1024, 1024); LOD_M = [16, 50, 160, 1500]
DATA = dict(name='Wild boar', kind='wild pig', what='the sounders of the green table', length_m=1.95, height_m=1.05, hip_height_m=.75, mass_kg=110, speeds=dict(walk=1.0, run=8.5), herd=dict(min=4, max=20, young=0, spacing_m=3.2), habitat=['meadow', 'open woodland'], diet='roots and whatever turns up',
            senses=dict(notice_m=400, look_m=260, wake_m=200, flee_m=140, foot_notice_m=40, foot_flee_m=20), group_speed_variation=.16, turn_radius_m=1.4, behaviour='Roots about in families, the young close. An aircraft low over them sends the whole sounder charging off through the grass in single file.',
            sounds=[dict(id='step', what='trotters drumming', clips=['walk', 'run'], hear_m=120), dict(id='call', what='grunting and a squeal', clips=['call'], hear_m=400), dict(id='crop', what='rooting', clips=['graze'], hear_m=25)])
