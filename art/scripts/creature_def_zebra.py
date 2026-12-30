# The running zebra of Highshade: our own, a third larger than a plains zebra (3.2 m long), black and white stripes broad
# enough to read from the air, a stiff mane and a tail tuft.
import numpy as np
from creature_core import Tube, Ell, P, horn, ball, orient, smooth
import creature_mammal as M

ID = 'zebra'; VOXEL = .0085; SIZE = 1.1
J = {'root': (None, 0, 0, 0), 'hips': ('root', 0, -.66, 1.48), 'spine1': ('hips', 0, -.27, 1.48), 'spine2': ('spine1', 0, .16, 1.46), 'chest': ('spine2', 0, .54, 1.46), 'breath': ('spine2', 0, .16, 1.25),
     'neck1': ('chest', 0, .86, 1.62), 'neck2': ('neck1', 0, 1.10, 1.90), 'head': ('neck2', 0, 1.30, 2.12), 'jaw': ('head', 0, 1.40, 2.02),
     'tail1': ('hips', 0, -1.02, 1.62), 'tail2': ('tail1', 0, -1.20, 1.20),
     'thigh.L': ('hips', .21, -.70, 1.36), 'shin.L': ('thigh.L', .25, -.43, .96), 'foot.L': ('shin.L', .24, -.85, .58), 'toes.L': ('foot.L', .24, -.75, .10),
     'scap.L': ('chest', .18, .54, 1.56), 'arm.L': ('scap.L', .24, .80, 1.19), 'fore.L': ('arm.L', .23, .53, .91), 'hand.L': ('fore.L', .23, .64, .48), 'fingers.L': ('hand.L', .23, .67, .10)}
TIP = {'head': (0, 1.86, 1.80), 'jaw': (0, 1.78, 1.74), 'tail2': (0, -1.27, .80), 'toes.L': (.24, -.62, 0), 'fingers.L': (.23, .81, 0), 'breath': (0, .16, 1.0)}
PARTS = [
    Tube('axis', [(0, -1.14, 1.40, .03, .03, .03), (0, -1.04, 1.50, .17, .14, .20), (0, -.78, 1.48, .34, .26, .36, 2.2), (0, -.40, 1.42, .34, .25, .38, 2.2), (0, -.02, 1.37, .35, .26, .42, 2.2), (0, .35, 1.39, .34, .29, .45, 2.2),
                  (0, .65, 1.46, .30, .32, .43, 2.1), (0, .86, 1.62, .20, .26, .30), (0, 1.02, 1.80, .13, .21, .23), (0, 1.17, 1.98, .11, .16, .18), (0, 1.30, 2.12, .10, .13, .14), (0, 1.38, 2.17, .09, .10, .10)],
         k=.15, n=200, soft=.09, bones=['tail1', 'hips', 'spine1', 'spine2', 'chest', 'neck1', 'neck2'], sections=[('tail', (0, -1.0, 1.50)), ('body', (0, .75, 1.52)), ('neck', None)]),
    Tube('mane', [(0, .62, 1.86, .025, .05, .05), (0, .86, 2.01, .028, .10, .09), (0, 1.08, 2.20, .028, .11, .09), (0, 1.30, 2.32, .025, .08, .07), (0, 1.42, 2.30, .015, .03, .03)], k=.05, bones=['neck1', 'neck2', 'head'], n=30, soft=.03, group='mane'),
    Tube('tail', [(0, -1.04, 1.62, .06, .06, .06), (0, -1.19, 1.25, .045, .045, .045), (0, -1.23, 1.05, .085, .085, .085), (0, -1.27, .72, .02, .02, .02)], k=.06, bones=['tail1', 'tail2'], n=24, soft=.03, group='tuft'),
    Tube('thigh', [(.14, -.72, 1.56, .12, .25, .27), (.23, -.68, 1.32, .17, .26, .29), (.27, -.55, 1.11, .13, .19, .19), (.26, -.43, .95, .085, .11, .115)], k=.13, bones=['thigh.L'], n=40, soft=.07, group='hind'),
    Tube('shin', [(.26, -.44, .98, .08, .10, .11), (.25, -.60, .80, .062, .075, .095), (.24, -.79, .63, .048, .055, .07), (.24, -.85, .57, .047, .056, .056)], k=.055, bones=['shin.L'], n=30, soft=.04, group='hind'),
    Tube('foot', [(.24, -.85, .60, .042, .049, .052), (.24, -.825, .42, .035, .038, .04), (.24, -.78, .19, .035, .038, .038), (.24, -.75, .12, .048, .053, .048)], k=.045, bones=['foot.L'], n=30, soft=.028, group='hind'),
    Tube('pastern', [(.24, -.75, .13, .048, .05, .048), (.24, -.71, .05, .065, .085, .065)], k=.035, bones=['toes.L'], n=14, soft=.022, group='hind', cap=.3),
    Tube('shoulder', [(.15, .50, 1.68, .09, .17, .17), (.22, .68, 1.41, .145, .23, .23), (.25, .80, 1.19, .12, .175, .165), (.25, .66, 1.04, .10, .12, .13)], k=.13, bones=['scap.L', 'arm.L'], n=30, soft=.08, group='fore'),
    Tube('arm', [(.24, .80, 1.19, .10, .12, .13), (.235, .66, 1.04, .095, .11, .13), (.23, .53, .91, .078, .095, .10)], k=.09, bones=['arm.L'], n=24, soft=.05, group='fore'),
    Tube('fore', [(.23, .53, .92, .073, .084, .084), (.23, .58, .74, .053, .063, .062), (.23, .63, .52, .041, .046, .046), (.23, .64, .46, .048, .054, .05)], k=.05, bones=['fore.L'], n=30, soft=.033, group='fore'),
    Tube('hand', [(.23, .64, .48, .042, .045, .045), (.23, .645, .29, .033, .035, .034), (.23, .66, .13, .046, .049, .046)], k=.04, bones=['hand.L'], n=24, soft=.025, group='fore'),
    Tube('paw', [(.23, .66, .13, .046, .046, .046), (.23, .70, .05, .065, .085, .065)], k=.035, bones=['fingers.L'], n=14, soft=.022, group='fore', cap=.3),
    Tube('skull', [(0, 1.27, 2.14, .12, .12, .13), (0, 1.43, 2.14, .13, .12, .13), (0, 1.60, 2.01, .09, .09, .11), (0, 1.74, 1.88, .072, .072, .085), (0, 1.84, 1.80, .065, .065, .065), (0, 1.88, 1.77, .03, .035, .03)], k=.055, bones=['head'], n=50, soft=.033, group='head'),
    Tube('jaw', [(0, 1.34, 1.98, .085, .04, .06), (0, 1.55, 1.87, .06, .037, .047), (0, 1.72, 1.76, .044, .03, .036), (0, 1.81, 1.73, .028, .024, .028)], k=.022, bones=['jaw'], n=36, soft=.013, group='head'),
    Tube('ear', [(.085, 1.30, 2.25, .018, .035, .035), (.13, 1.27, 2.39, .016, .065, .065), (.16, 1.25, 2.50, .006, .012, .012)], k=.035, axis=(0, 1, 0), bones=['head'], n=24, soft=.02, group='ear', cap=.8),
    Ell('buttock', (.15, -.92, 1.42), (.18, .21, .26), k=.17, group='body'), Ell('socket', (.133, 1.47, 2.14), (.028, .042, .032), k=.02, sub=True, group='head'), Ell('nostril', (.05, 1.86, 1.81), (.018, .022, .018), k=.014, sub=True, group='head')]
EYE = dict(c=(.108, 1.47, 2.14), r=.031); LOOK = (1, -.45, 0); MOUTH_BACK = (0, 1.56, 1.90)


def hard(lod):
    out = []
    if lod < 2: v, f, t = ball(EYE['c'], EYE['r'], *[(10, 6), (5, 3)][lod]); out.append(('eye', 'eye', 'head', v, f, t))
    if lod < 2:
        for nm, bn, x, fr in (('hoof', 'toes.L', .24, -.71), ('paw', 'fingers.L', .23, .70)):
            v, f, t = horn([(x, fr - .03, .085), (x, fr + .02, .045), (x, fr + .055, .012)], [.072, .068, .045], [6, 4][lod], [2, 1][lod], tip=False); out.append((f'{nm}0', 'claw', bn, v, orient(v, f), t))
    return out


TRIS = (6400, 1700, 480, 130); REGION = (1024, 1024); DENSITY = {'head': 1.6, 'ear': 1.1, 'eye+': 2.5, 'eye-': .4, 'sole': .4, 'in_hind': .6, 'in_fore': .6, 'hoof0': .6, 'paw0': .6}
FAR = 1.0
BREATH = ((0, .16, 1.2), (.5, .75, .48), .6)


def importance(V):
    f, z = -V[:, 1], V[:, 2]; w = np.full(len(V), .34); w[z < .8] = .6; w[(f > 1.15) & (z > 1.7)] = .62; return w


def chart_rules(c, p, n): return M.chart_rules(c, p, n, {'hind': ([0, .5, .95, 1.45], [.24, .24, .26, .22]), 'fore': ([0, .5, .95, 1.45], [.23, .23, .235, .24])})


LEGS = {'hind': (['thigh', 'shin', 'foot', 'toes'], 1), 'fore': (['arm', 'fore', 'hand', 'fingers'], -1)}


def clips(rig, Clip): return M.clips(rig, Clip, walk=(1.35, 1.05), run=(9.0, .50))


def paint(X):
    from creature_skin import hexc, mix, noise
    from creature_common import hardpaint
    z, f, d = X.z, X.f, X.dorsal; c = X.chart; n = len(z)
    limb = np.isin(c, ['hind', 'fore', 'in_hind', 'in_fore'])
    wob = .09 * (X.noise(.35, 2) - .5)
    # upright on the trunk and neck, turning level down the legs and over the rump
    along = np.where(limb, z + wob, np.where(c == 'neck', (f * .55 + z * .83) + wob, f + wob + .45 * smooth(-.2, -.9, f) * (z - 1.4)))
    period = np.where(limb, .17, np.where(np.isin(c, ['head', 'jaw']), .09, .27))
    s = np.sin(2 * np.pi * along / period); dark = smooth(-.12, .12, s)
    col = mix(hexc('f2eee0') * np.ones((n, 3)), hexc('161210')[None], dark)
    col = mix(col, hexc('f2eee0')[None], (1 - smooth(-.9, -.55, d)) * (~limb))
    col = mix(col, hexc('181210')[None], X.near(0, 1.86, 1.78, .16) + (c == 'tuft') * (1 - smooth(1.0, 1.2, z)))
    col = col * (.92 + .16 * X.noise(.012, 2, 0, (1, .3, 1)))[:, None]
    col = mix(col, hexc('0c0a08')[None], X.near(.108, 1.47, 2.14, .05) * .9)
    h = .003 * X.noise(.012, 2); rough = np.full(n, .82)
    return hardpaint(X, np.clip(col, 0, 1), h, rough, '241406', claw=('2e2822', '100d0b'), hornc=('cdbb92', 'f6f0dc'))


MATERIAL = 'creatures.Plain'; ATLAS = 'plain'; CELL = (2048, 2048, 0, 1024, 1024, 1024); LOD_M = [24, 75, 240, 1600]
DATA = dict(name='Table zebra', kind='zebra', what='the striped runners of the open table', length_m=3.2, height_m=2.4, hip_height_m=1.55, mass_kg=480, speeds=dict(walk=1.35, run=9.0), herd=dict(min=20, max=70, young=0, spacing_m=4), habitat=['open table'], diet='grazes',
            senses=dict(notice_m=450, look_m=320, wake_m=250, flee_m=150, foot_notice_m=60, foot_flee_m=30), group_speed_variation=.14, turn_radius_m=2.4, behaviour='A low pass sends the whole herd running like water over the table.',
            sounds=[dict(id='step', what='drumming hoofs', clips=['walk', 'run'], hear_m=200), dict(id='call', what='a barking bray', clips=['call'], hear_m=900)])
