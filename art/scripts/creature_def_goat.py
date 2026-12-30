# Hacklestone's mountain goat, a metre at the shoulder: cream white and shaggy, so that it stands out on the dark blades, a
# beard, and two long horns swept back. Built on the crown stag's frame at 0.6 of its size (creature_def_stag.py).
import numpy as np
from creature_core import Tube, Ell, P, horn, ball, orient, smooth
import creature_mammal as M

ID = 'goat'; VOXEL = .0048; SIZE = .66
J = {'root': (None, 0, 0, 0), 'hips': ('root', 0, -0.372, 0.87), 'spine1': ('hips', 0, -0.15, 0.87), 'spine2': ('spine1', 0, 0.09, 0.858), 'chest': ('spine2', 0, 0.3, 0.852), 'breath': ('spine2', 0, 0.09, 0.732),
     'neck1': ('chest', 0, 0.48, 0.93), 'neck2': ('neck1', 0, 0.618, 1.098), 'head': ('neck2', 0, 0.732, 1.26), 'jaw': ('head', 0, 0.792, 1.212),
     'tail1': ('hips', 0, -0.552, 0.93), 'tail2': ('tail1', 0, -0.63, 0.876),
     'thigh.L': ('hips', 0.114, -0.396, 0.804), 'shin.L': ('thigh.L', 0.138, -0.24, 0.564), 'foot.L': ('shin.L', 0.132, -0.48, 0.33), 'toes.L': ('foot.L', 0.132, -0.42, 0.054),
     'scap.L': ('chest', 0.096, 0.3, 0.912), 'arm.L': ('scap.L', 0.132, 0.444, 0.702), 'fore.L': ('arm.L', 0.126, 0.294, 0.534), 'hand.L': ('fore.L', 0.126, 0.36, 0.276), 'fingers.L': ('hand.L', 0.126, 0.372, 0.054)}
TIP = {'head': (0, 1.02, 1.188), 'jaw': (0, 0.984, 1.146), 'tail2': (0, -0.684, 0.78), 'toes.L': (0.132, -0.348, 0), 'fingers.L': (0.126, 0.444, 0), 'breath': (0, 0.09, 0.57)}
PARTS = [
    Tube('axis', [(0, -0.672, 0.792, 0.012, 0.012, 0.012), (0, -0.624, 0.87, 0.027, 0.03, 0.033), (0, -0.558, 0.888, 0.102, 0.09, 0.12), (0, -0.432, 0.87, 0.174, 0.138, 0.198, 2.2), (0, -0.24, 0.84, 0.174, 0.144, 0.204, 2.2), (0, -0.03, 0.81, 0.174, 0.15, 0.222, 2.2), (0, 0.18, 0.81, 0.18, 0.174, 0.258, 2.2),
                  (0, 0.348, 0.84, 0.162, 0.186, 0.252, 2.1), (0, 0.468, 0.93, 0.114, 0.138, 0.168), (0, 0.558, 1.032, 0.075, 0.102, 0.12), (0, 0.642, 1.146, 0.06, 0.078, 0.09), (0, 0.72, 1.242, 0.054, 0.066, 0.072), (0, 0.768, 1.278, 0.051, 0.054, 0.054)],
         k=0.084, n=200, soft=0.054, bones=['tail2', 'tail1', 'hips', 'spine1', 'spine2', 'chest', 'neck1', 'neck2'], sections=[('tail', (0, -0.57, 0.888)), ('body', (0, 0.42, 0.882)), ('neck', None)]),
    Tube('thigh', [(0.072, -0.408, 0.912, 0.066, 0.132, 0.144), (0.12, -0.384, 0.78, 0.09, 0.138, 0.156), (0.144, -0.312, 0.66, 0.072, 0.102, 0.102), (0.141, -0.24, 0.558, 0.045, 0.057, 0.06)], k=0.072, bones=['thigh.L'], n=40, soft=0.036, group='hind'),
    Tube('shin', [(0.141, -0.246, 0.576, 0.042, 0.054, 0.057), (0.138, -0.336, 0.462, 0.033, 0.039, 0.051), (0.132, -0.444, 0.36, 0.0252, 0.0288, 0.0372), (0.132, -0.48, 0.324, 0.0252, 0.03, 0.03)], k=0.03, bones=['shin.L'], n=30, soft=0.021, group='hind'),
    Tube('foot', [(0.132, -0.48, 0.342, 0.0222, 0.0258, 0.0276), (0.132, -0.465, 0.24, 0.018, 0.0198, 0.0204), (0.132, -0.438, 0.108, 0.018, 0.0198, 0.0198), (0.132, -0.42, 0.066, 0.0252, 0.0276, 0.0252)], k=0.024, bones=['foot.L'], n=30, soft=0.015, group='hind'),
    Tube('pastern', [(0.132, -0.42, 0.072, 0.024, 0.0252, 0.024), (0.132, -0.399, 0.027, 0.03, 0.0372, 0.03)], k=0.018, bones=['toes.L'], n=14, soft=0.012, group='hind', cap=.3),
    Tube('shoulder', [(0.084, 0.276, 0.984, 0.048, 0.09, 0.09), (0.12, 0.372, 0.828, 0.078, 0.126, 0.126), (0.138, 0.444, 0.702, 0.066, 0.096, 0.09), (0.138, 0.36, 0.612, 0.054, 0.066, 0.072)], k=0.072, bones=['scap.L', 'arm.L'], n=30, soft=0.042, group='fore'),
    Tube('arm', [(0.132, 0.444, 0.702, 0.054, 0.066, 0.072), (0.129, 0.36, 0.612, 0.051, 0.06, 0.072), (0.126, 0.294, 0.534, 0.042, 0.051, 0.054)], k=0.048, bones=['arm.L'], n=24, soft=0.027, group='fore'),
    Tube('fore', [(0.126, 0.294, 0.54, 0.039, 0.045, 0.045), (0.126, 0.324, 0.432, 0.0282, 0.0336, 0.033), (0.126, 0.357, 0.3, 0.0216, 0.024, 0.024), (0.126, 0.36, 0.264, 0.0258, 0.0288, 0.0264)], k=0.027, bones=['fore.L'], n=30, soft=0.018, group='fore'),
    Tube('hand', [(0.126, 0.36, 0.276, 0.0222, 0.024, 0.024), (0.126, 0.363, 0.168, 0.0174, 0.0186, 0.018), (0.126, 0.369, 0.072, 0.024, 0.0258, 0.024)], k=0.021, bones=['hand.L'], n=24, soft=0.0132, group='fore'),
    Tube('paw', [(0.126, 0.369, 0.072, 0.024, 0.024, 0.024), (0.126, 0.393, 0.027, 0.03, 0.0372, 0.03)], k=0.018, bones=['fingers.L'], n=14, soft=0.012, group='fore', cap=.3),
    Ell('buttock', (0.078, -0.516, 0.828), (0.096, 0.114, 0.138), k=0.096, group='body'), Ell('brisket', (0.048, 0.456, 0.732), (0.096, 0.12, 0.132), k=0.096, group='body'),
    Tube('skull', [(0, 0.702, 1.272, 0.063, 0.06, 0.066), (0, 0.78, 1.278, 0.072, 0.066, 0.072), (0, 0.864, 1.242, 0.051, 0.051, 0.057), (0, 0.942, 1.206, 0.0372, 0.0372, 0.039), (0, 1.014, 1.185, 0.0312, 0.03, 0.027), (0, 1.038, 1.179, 0.015, 0.0168, 0.015)],
         k=0.03, bones=['head'], n=50, soft=0.018, group='head'),
    Tube('jaw', [(0, 0.744, 1.194, 0.045, 0.021, 0.03), (0, 0.852, 1.173, 0.033, 0.0192, 0.024), (0, 0.942, 1.155, 0.024, 0.0168, 0.0192), (0, 1.002, 1.149, 0.015, 0.0132, 0.0156)], k=0.012, bones=['jaw'], n=36, soft=0.0072, group='head'),
    Tube('ear', [(0.051, 0.72, 1.314, 0.012, 0.021, 0.021), (0.114, 0.696, 1.35, 0.0108, 0.042, 0.042), (0.18, 0.672, 1.38, 0.0072, 0.027, 0.027), (0.216, 0.654, 1.392, 0.0036, 0.0072, 0.0072)], k=0.021, axis=(0, 1, 0), bones=['head'], n=30, soft=0.012, group='ear', cap=.8),
    Ell('pedicel', (0.033, 0.768, 1.344), (0.021, 0.024, 0.036), k=0.024, group='head'), Ell('socket', (0.0708, 0.84, 1.275), (0.0168, 0.0252, 0.0192), k=0.012, sub=True, group='head'), Ell('nostril', (0.0282, 1.02, 1.194), (0.0096, 0.0132, 0.0096), k=0.0084, sub=True, group='head')]
EYE = dict(c=(0.057, 0.84, 1.275), r=0.018); LOOK = (1, -0.27, 0); MOUTH_BACK = (0, 0.84, 1.176)


HORN = [(.035, .775, 1.34), (.07, .70, 1.47), (.11, .59, 1.55), (.15, .48, 1.55), (.18, .41, 1.49)]


def hard(lod):
    out = []
    if lod < 2: v, f, t = ball(EYE['c'], EYE['r'], *[(8, 5), (5, 3)][lod]); out.append(('eye', 'eye', 'head', v, f, t))
    thick = [1, 1.1, 1.4, 1.9][lod]
    v, f, t = horn(HORN if lod < 3 else [HORN[0], HORN[2], HORN[4]], [r * thick for r in ([.032, .028, .022, .015, 0] if lod < 3 else [.032, .02, 0])], [7, 5, 4, 3][lod], [8, 5, 3, 2][lod]); out.append(('beam', 'horn', 'head', v, orient(v, f), t))
    return out


TRIS = (4800, 1400, 420, 120); REGION = (1024, 1024); DENSITY = {'head': 1.7, 'ear': 1.2, 'eye+': 2.5, 'eye-': .4, 'sole': .4, 'in_hind': .6, 'in_fore': .6, 'beam': .8}
FAR = 1.0
BREATH = ((0, .09, .69), (.27, .42, .27), .6)


def importance(V):
    f, z = -V[:, 1], V[:, 2]; w = np.full(len(V), .34); w[z < .48] = .62; w[(f > .66) & (z > 1.08)] = .62; return w


def chart_rules(c, p, n): return M.chart_rules(c, p, n, {'hind': ([0, .3, .54, .84], [.132, .132, .141, .12]), 'fore': ([0, .3, .54, .84], [.126, .126, .126, .132])})


LEGS = {'hind': (['thigh', 'shin', 'foot', 'toes'], 1), 'fore': (['arm', 'fore', 'hand', 'fingers'], -1)}


def clips(rig, Clip): return M.clips(rig, Clip, walk=(.9, .75), run=(6.0, .40), pace=.6)


def paint(X):
    from creature_skin import hexc, mix
    from creature_common import hardpaint
    z, f, d = X.z, X.f, X.dorsal; c = X.chart; n = len(z); limb = np.isin(c, ['hind', 'fore', 'in_hind', 'in_fore']); head = c == 'head'
    hair = X.noise(.008, 2, 0, (1, .28, 1)); clump = X.noise(.05, 3)
    col = mix(hexc('ece6d4') * np.ones((n, 3)), hexc('d6ccb4')[None], X.noise(.3, 3))
    col = mix(col, hexc('a89a80')[None], smooth(.75, .98, d) * ~limb * .5)
    col = mix(col, hexc('4a4038')[None], limb * (1 - smooth(.12, .2, z)))
    col = mix(col, hexc('8a7a64')[None], head * smooth(.96, 1.02, f) * .7)
    # (a dark line down the back and a dark patch at the rump: it stands on pale stone)
    col = mix(col, hexc('4a382a')[None], smooth(.72, .92, d) * ~limb)
    col = mix(col, hexc('5a4532')[None], smooth(.30, .38, -f) * smooth(.62, .74, z) * ~limb * .95)
    col = col * (.86 + .26 * hair)[:, None] * (.92 + .16 * clump)[:, None]
    col = mix(col, hexc('171210')[None], X.near(*EYE['c'], .03) * .85)
    h = .004 * hair + .006 * clump; rough = np.full(n, .9)
    return hardpaint(X, np.clip(col, 0, 1), h, rough, '8a6a10', claw=('2a2420', '100c0a'), hornc=('5a4c3a', '2a231b'))


MATERIAL = 'creatures.Goats'; ATLAS = 'goats'; CELL = (1024, 1024, 0, 0, 1024, 1024); LOD_M = [14, 45, 140, 1400]
DATA = dict(name='Mountain goat', kind='goat', what='the white ones under the blades', length_m=1.8, height_m=1.55, hip_height_m=.96, mass_kg=90, speeds=dict(walk=.9, run=7.0), herd=dict(min=4, max=30, young=0, spacing_m=3), habitat=['rock', 'meadow'], diet='grazes',
            senses=dict(notice_m=400, look_m=260, wake_m=200, flee_m=120, foot_notice_m=40, foot_flee_m=15), group_speed_variation=.16, turn_radius_m=1.4, behaviour='Grazes in small bands. A low pass sends it bounding away.',
            sounds=[dict(id='step', what='hoofs on stone', clips=['walk', 'run'], hear_m=100), dict(id='call', what='a bleat', clips=['call'], hear_m=500), dict(id='crop', what='tearing grass', clips=['graze'], hear_m=20)])
