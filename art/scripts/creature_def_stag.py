# The crown stag of Veilcrown: a deer of our own, half as big again as a red deer (3 m long, antler tips 3.2 m up), tawny,
# with a cream rump and throat and near-white antlers with a wide spread, so that a herd reads from the air against dark jungle.
import numpy as np
from creature_core import Tube, Ell, P, horn, ball, orient, smooth
import creature_mammal as M

ID = 'stag'; VOXEL = .0075; SIZE = 1.1
J = {'root': (None, 0, 0, 0), 'hips': ('root', 0, -.62, 1.45), 'spine1': ('hips', 0, -.25, 1.45), 'spine2': ('spine1', 0, .15, 1.43), 'chest': ('spine2', 0, .5, 1.42), 'breath': ('spine2', 0, .15, 1.22),
     'neck1': ('chest', 0, .80, 1.55), 'neck2': ('neck1', 0, 1.03, 1.83), 'head': ('neck2', 0, 1.22, 2.10), 'jaw': ('head', 0, 1.32, 2.02),
     'tail1': ('hips', 0, -.92, 1.55), 'tail2': ('tail1', 0, -1.05, 1.46),
     'thigh.L': ('hips', .19, -.66, 1.34), 'shin.L': ('thigh.L', .23, -.40, .94), 'foot.L': ('shin.L', .22, -.80, .55), 'toes.L': ('foot.L', .22, -.70, .09),
     'scap.L': ('chest', .16, .50, 1.52), 'arm.L': ('scap.L', .22, .74, 1.17), 'fore.L': ('arm.L', .21, .49, .89), 'hand.L': ('fore.L', .21, .60, .46), 'fingers.L': ('hand.L', .21, .62, .09)}
TIP = {'head': (0, 1.70, 1.98), 'jaw': (0, 1.64, 1.91), 'tail2': (0, -1.14, 1.30), 'toes.L': (.22, -.58, 0), 'fingers.L': (.21, .74, 0), 'breath': (0, .15, .95)}
PARTS = [
    Tube('axis', [(0, -1.12, 1.32, .02, .02, .02), (0, -1.04, 1.45, .045, .05, .055), (0, -.93, 1.48, .17, .15, .20), (0, -.72, 1.45, .29, .23, .33, 2.2), (0, -.40, 1.40, .29, .24, .34, 2.2), (0, -.05, 1.35, .29, .25, .37, 2.2), (0, .30, 1.35, .30, .29, .43, 2.2),
                  (0, .58, 1.40, .27, .31, .42, 2.1), (0, .78, 1.55, .19, .23, .28), (0, .93, 1.72, .125, .17, .20), (0, 1.07, 1.91, .10, .13, .15), (0, 1.20, 2.07, .09, .11, .12), (0, 1.28, 2.13, .085, .09, .09)],
         k=.14, n=200, soft=.09, bones=['tail2', 'tail1', 'hips', 'spine1', 'spine2', 'chest', 'neck1', 'neck2'], sections=[('tail', (0, -.95, 1.48)), ('body', (0, .70, 1.47)), ('neck', None)]),
    Tube('thigh', [(.12, -.68, 1.52, .11, .22, .24), (.20, -.64, 1.30, .15, .23, .26), (.24, -.52, 1.10, .12, .17, .17), (.235, -.40, .93, .075, .095, .10)], k=.12, bones=['thigh.L'], n=40, soft=.06, group='hind'),
    Tube('shin', [(.235, -.41, .96, .07, .09, .095), (.23, -.56, .77, .055, .065, .085), (.22, -.74, .60, .042, .048, .062), (.22, -.80, .54, .042, .05, .05)], k=.05, bones=['shin.L'], n=30, soft=.035, group='hind'),
    Tube('foot', [(.22, -.80, .57, .037, .043, .046), (.22, -.775, .40, .030, .033, .034), (.22, -.73, .18, .030, .033, .033), (.22, -.70, .11, .042, .046, .042)], k=.04, bones=['foot.L'], n=30, soft=.025, group='hind'),
    Tube('pastern', [(.22, -.70, .12, .04, .042, .04), (.22, -.665, .045, .05, .062, .05)], k=.03, bones=['toes.L'], n=14, soft=.02, group='hind', cap=.3),
    Tube('shoulder', [(.14, .46, 1.64, .08, .15, .15), (.20, .62, 1.38, .13, .21, .21), (.23, .74, 1.17, .11, .16, .15), (.23, .60, 1.02, .09, .11, .12)], k=.12, bones=['scap.L', 'arm.L'], n=30, soft=.07, group='fore'),
    Tube('arm', [(.22, .74, 1.17, .09, .11, .12), (.215, .60, 1.02, .085, .10, .12), (.21, .49, .89, .07, .085, .09)], k=.08, bones=['arm.L'], n=24, soft=.045, group='fore'),
    Tube('fore', [(.21, .49, .90, .065, .075, .075), (.21, .54, .72, .047, .056, .055), (.21, .595, .50, .036, .040, .040), (.21, .60, .44, .043, .048, .044)], k=.045, bones=['fore.L'], n=30, soft=.03, group='fore'),
    Tube('hand', [(.21, .60, .46, .037, .040, .040), (.21, .605, .28, .029, .031, .030), (.21, .615, .12, .040, .043, .040)], k=.035, bones=['hand.L'], n=24, soft=.022, group='fore'),
    Tube('paw', [(.21, .615, .12, .04, .04, .04), (.21, .655, .045, .05, .062, .05)], k=.03, bones=['fingers.L'], n=14, soft=.02, group='fore', cap=.3),
    Ell('buttock', (.13, -.86, 1.38), (.16, .19, .23), k=.16, group='body'), Ell('brisket', (.08, .76, 1.22), (.16, .20, .22), k=.16, group='body'),
    Tube('skull', [(0, 1.17, 2.12, .105, .10, .11), (0, 1.30, 2.13, .12, .11, .12), (0, 1.44, 2.07, .085, .085, .095), (0, 1.57, 2.01, .062, .062, .065), (0, 1.69, 1.975, .052, .05, .045), (0, 1.73, 1.965, .025, .028, .025)],
         k=.05, bones=['head'], n=50, soft=.03, group='head'),
    Tube('jaw', [(0, 1.24, 1.99, .075, .035, .05), (0, 1.42, 1.955, .055, .032, .04), (0, 1.57, 1.925, .04, .028, .032), (0, 1.67, 1.915, .025, .022, .026)], k=.02, bones=['jaw'], n=36, soft=.012, group='head'),
    Tube('ear', [(.085, 1.20, 2.19, .02, .035, .035), (.19, 1.16, 2.25, .018, .07, .07), (.30, 1.12, 2.30, .012, .045, .045), (.36, 1.09, 2.32, .006, .012, .012)], k=.035, axis=(0, 1, 0), bones=['head'], n=30, soft=.02, group='ear', cap=.8),
    Ell('pedicel', (.055, 1.28, 2.24), (.035, .04, .06), k=.04, group='head'), Ell('socket', (.118, 1.40, 2.125), (.028, .042, .032), k=.02, sub=True, group='head'), Ell('nostril', (.047, 1.70, 1.99), (.016, .022, .016), k=.014, sub=True, group='head')]
EYE = dict(c=(.095, 1.40, 2.125), r=.030); LOOK = (1, -.45, 0); MOUTH_BACK = (0, 1.40, 1.96)

# the antlers: the beam sweeping out, back, up and forward again, a brow tine, two on the beam and a fork at the top
BEAM = [(.06, 1.27, 2.25), (.22, 1.19, 2.47), (.50, 1.08, 2.66), (.80, 1.07, 2.90), (.93, 1.18, 3.14), (.88, 1.34, 3.32)]
TINES = [[(.11, 1.25, 2.33), (.16, 1.42, 2.40), (.18, 1.55, 2.53)], [(.46, 1.09, 2.63), (.50, 1.24, 2.76), (.47, 1.34, 2.95)], [(.78, 1.07, 2.89), (.88, .93, 3.09), (.88, .83, 3.30)], [(.91, 1.17, 3.11), (1.12, 1.26, 3.24), (1.24, 1.32, 3.42)]]


def hard(lod):
    out = []
    if lod < 2: v, f, t = ball(EYE['c'], EYE['r'], *[(10, 6), (5, 3)][lod]); out.append(('eye', 'eye', 'head', v, f, t))
    seg = [7, 5, 4, 3][lod]; thick = [1, 1.05, 1.25, 1.6][lod]      # (from far off the antlers are drawn thicker, or they are lost)
    v, f, t = horn(BEAM if lod < 3 else [BEAM[0], BEAM[2], BEAM[3], BEAM[5]], [r * thick for r in ([.058, .048, .040, .034, .028, 0] if lod < 3 else [.058, .042, .036, 0])], seg, [9, 6, 4, 3][lod]); out.append(('beam', 'horn', 'head', v, orient(v, f), t))
    for i, p in enumerate(TINES):
        if lod == 3 and i in (0, 1): continue
        v, f, t = horn(p, [.032 * thick, .022 * thick, 0], max(seg - 1, 3), [4, 3, 2, 1][lod]); out.append((f'tine{i}', 'horn', 'head', v, orient(v, f), t))
    if lod < 2:
        for nm, bn, x, fr in (('hoof', 'toes.L', .22, -.665), ('paw', 'fingers.L', .21, .655)):
            for i, dx in enumerate((-.026, .026)):
                v, f, t = horn([(x + dx, fr - .02, .075), (x + dx * 1.2, fr + .035, .05), (x + dx * 1.35, fr + .085, .012)], [.036, .032, .008], [6, 4][lod], [2, 1][lod], tip=False); out.append((f'{nm}{i}', 'claw', bn, v, orient(v, f), t))
    return out


TRIS = (7000, 1900, 520, 140); REGION = (1024, 1024); DENSITY = {'head': 1.7, 'ear': 1.2, 'eye+': 2.5, 'eye-': .4, 'sole': .4, 'in_hind': .6, 'in_fore': .6, 'beam': .8, **{f'tine{i}': .7 for i in range(4)}, **{f'{n}{i}': .6 for n in ('hoof', 'paw') for i in range(2)}}
FAR = 1.0
BREATH = ((0, .15, 1.15), (.45, .7, .45), .6)


def importance(V):
    f, z = -V[:, 1], V[:, 2]; w = np.full(len(V), .34); w[z < .8] = .62; w[(f > 1.1) & (z > 1.8)] = .62; return w


def chart_rules(c, p, n): return M.chart_rules(c, p, n, {'hind': ([0, .5, .9, 1.4], [.22, .22, .235, .20]), 'fore': ([0, .5, .9, 1.4], [.21, .21, .21, .22])})


LEGS = {'hind': (['thigh', 'shin', 'foot', 'toes'], 1), 'fore': (['arm', 'fore', 'hand', 'fingers'], -1)}


def clips(rig, Clip): return M.clips(rig, Clip, walk=(1.35, 1.05), run=(9.0, .50))


def paint(X):
    from creature_skin import hexc, mix, noise
    from creature_common import hardpaint
    z, f, d = X.z, X.f, X.dorsal; c = X.chart; n = len(z)
    limb = np.isin(c, ['hind', 'fore', 'in_hind', 'in_fore']); hair = X.noise(.012, 2, 0, (1, .28, 1)); clump = X.noise(.09, 3)
    col = mix(hexc('7c3a1c') * np.ones((n, 3)), hexc('64301a')[None], X.noise(.5, 3))
    col = mix(col, hexc('3f2013')[None], smooth(.55, .98, d) * .65 * (~limb))                               # a darker saddle
    col = mix(col, hexc('f0e3bd')[None], (1 - smooth(-.75, -.2, d)) * (~limb) * .95)                       # pale under the belly
    col = mix(col, hexc('e8d7ae')[None], X.soft(c == 'in_hind', .04) * .8 + X.soft(c == 'in_fore', .04) * .7)
    rump = smooth(.48, .66, -f + .25 * (z - 1.4)) * smooth(.95, 1.14, z); col = mix(col, hexc('fdf6e0')[None], rump)                      # the cream rump
    col = mix(col, hexc('6b4a2c')[None], limb * (1 - smooth(.35, .75, z)) * .75)
    neck = smooth(.62, .85, f) * smooth(1.2, 1.5, z) * (1 - smooth(1.25, 1.4, f)); col = mix(col, hexc('6a4428')[None], .65 * neck)   # the mane's darker neck
    col = mix(col, hexc('e6d3a8')[None], .8 * neck * (1 - smooth(-.6, 0, d)))
    head = np.isin(c, ['head']); col = mix(col, hexc('9a6a40')[None], head * .6); col = mix(col, hexc('e9dab4')[None], head * X.near(0, 1.62, 1.93, .16) * .9); col = mix(col, hexc('2a1d14')[None], X.near(0, 1.74, 1.975, .085))
    col = mix(col, hexc('e9dab4')[None], head * X.near(.095, 1.40, 2.125, .09) * .5); col = mix(col, hexc('d8bd92')[None], (c == 'ear') * smooth(.2, .9, X.n[:, 1] * -1) * .9)
    col = col * (.86 + .28 * hair)[:, None] * (.9 + .2 * clump)[:, None]
    col = mix(col, hexc('171210')[None], X.near(.095, 1.40, 2.125, .048) * .85)
    h = .0035 * hair + .006 * clump; rough = np.full(n, .86)
    return hardpaint(X, np.clip(col, 0, 1), h, rough, '6b4310', claw=('3a2f24', '17120e'), hornc=('cdbb92', 'f6f0dc'))


MATERIAL = 'creatures.Meadow'; ATLAS = 'meadow'; CELL = (2048, 1024, 0, 0, 1024, 1024); LOD_M = [24, 75, 240, 1600]
DATA = dict(name='Crown stag', kind='deer', what='the great deer of the crater meadows', length_m=3.0, height_m=3.3, hip_height_m=1.6, mass_kg=420, speeds=dict(walk=1.4, run=11.0), herd=dict(min=12, max=60, young=0, spacing_m=8), habitat=['meadow', 'river flats', 'open woodland'], diet='grazes and browses',
            senses=dict(notice_m=450, look_m=320, wake_m=250, flee_m=150, foot_notice_m=60, foot_flee_m=30), group_speed_variation=.14, turn_radius_m=2.6, behaviour='Wary. Heads come up as an aircraft nears; a low pass sends the whole herd galloping, and it slows and grazes again once it has gone.',
            sounds=[dict(id='step', what='hoofs; a herd at a gallop drums', clips=['walk', 'run'], hear_m=200), dict(id='call', what='a stag roaring', clips=['call'], hear_m=1200), dict(id='crop', what='tearing grass', clips=['graze'], hear_m=25)])
