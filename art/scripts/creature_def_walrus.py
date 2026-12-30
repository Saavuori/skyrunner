# The walrus of Winterhark's beach, 3.6 m and over a tonne: the seal's build swollen, rolls of brown skin, a blunt whiskered
# muzzle and two long white tusks.
import numpy as np
import creature_def_seal as S
from creature_core import Tube, Ell, P, horn, orient, smooth
from creature_cetacean import eyeball

ID = 'walrus'; LENGTH = 3.6; SIZE = 1.4; VOXEL = .011; K = 1.45
J = {n: (p, x * K, f * K, z * K * 1.15) for n, (p, x, f, z) in S.J.items()}
TIP = {n: (x * K, f * K, z * K * 1.15) for n, (x, f, z) in S.TIP.items()}
def rows(t): return [(r[0] * K, r[1] * K, r[2] * K * 1.15 + .012, r[3] * K * 1.22, r[4] * K * 1.22, r[5] * K * 1.1) for r in t]
AXIS = [(0, -1.05, .10, .05, .05, .06), (0, -.85, .18, .14, .13, .15), (0, -.55, .26, .26, .24, .24), (0, -.15, .33, .36, .34, .30), (0, .25, .37, .40, .40, .32), (0, .55, .42, .31, .32, .28), (0, .72, .46, .22, .22, .22), (0, .85, .50, .17, .17, .18), (0, .98, .49, .15, .13, .15), (0, 1.08, .46, .12, .09, .12)]
PARTS = [
    Tube('axis', rows(AXIS), k=.16, n=140, soft=.14, bones=['tail1', 'hips', 'spine1', 'chest', 'neck1', 'head'], sections=[('tail', (0, -.62 * K, .28)), ('body', (0, .62 * K, .55)), ('head', None)]),
    Tube('ffl', rows([(.24, .40, .24, .08, .10, .10), (.38, .36, .12, .04, .11, .11), (.50, .28, .05, .025, .10, .10), (.58, .20, .025, .014, .06, .06)]), k=.06, axis=(1, 0, .4), bones=['chest', 'ffl1.L', 'ffl2.L'], n=40, soft=.06, group='ffl', cap=1.2),
    Tube('fluke', rows([(.03, -.98, .12, .05, .035, .035), (.10, -1.10, .10, .10, .024, .024), (.16, -1.20, .09, .08, .015, .015), (.18, -1.27, .09, .03, .008, .008)]), k=.07, bones=['tail1'], n=30, soft=.06, group='fluke', cap=1.1)]
EYE = dict(c=(.19, 1.38, .93), r=.03); LOOK = (1, .5, .2)


def hard(lod):
    out = eyeball(EYE, lod, PARTS)
    if lod < 4:
        thick = [1.8, 2.0, 2.5, 3.4][lod]
        v, f, t = horn([(.085, 1.52, .68), (.115, 1.66, .48), (.14, 1.74, .26), (.155, 1.76, .03)], [.038 * thick, .03 * thick, .019 * thick, 0], [7, 5, 4, 3][lod], [6, 4, 3, 2][lod]); out.append(('tusk', 'tooth', 'head', v, orient(v, f), t))
    return out


TRIS = (3800, 1300, 400, 130); REGION = (1024, 1024); TURNS = S.TURNS; DENSITY = {'head': 1.6, 'eye+': 2.5, 'eye-': .5, 'in_ffl': .9, 'tusk': .7}
RELAX = 3; MARGIN = .02


def importance(V):
    f = -V[:, 1]; w = np.full(len(V), .35); w[f > 1.1] = .72; return w


chart_rules = S.chart_rules


def clips(rig, Clip): return S.seal_clips(rig, Clip)


def paint(X):
    from creature_skin import hexc, mix
    from creature_common import hardpaint
    f, d, c = X.f, X.dorsal, X.chart; n = len(f)
    col = mix(hexc('b8857a') * np.ones((n, 3)), hexc('916258')[None], X.noise(.45, 3)); col = mix(col, hexc('d6a096')[None], (1 - smooth(-.7, 0, d)) * .7)
    folds = X.folds(f, .14, 6, 3); col = col * (1 - .48 * folds)[:, None]
    col = mix(col, hexc('d8b09a')[None], (c == 'head') * smooth(1.42, 1.52, f)); col = mix(col, hexc('4a3028')[None], np.isin(c, ['ffl', 'in_ffl', 'fluke', 'in_fluke']) * .7)
    col = col * (.85 + .3 * X.noise(.035, 3))[:, None]; h = .012 * X.noise(.05, 3) - .035 * folds
    return hardpaint(X, np.clip(col, 0, 1), h, np.full(n, .75), '1a0c06', hornc=('e6dcc0', 'f4eedc'))


MATERIAL = 'creatures.Seals'; ATLAS = 'seals'; CELL = (2048, 1024, 1024, 0, 1024, 1024); LOD_M = [20, 65, 220, 2200]
DATA = dict(name='Walrus', kind='walrus', what='the crowd on the beach', length_m=3.6, height_m=1.2, mass_kg=1300, speeds=dict(walk=.6, toboggan=1.2, swim=2.2), herd=dict(min=8, max=60, young=0, spacing_m=3), habitat=['beach', 'ice'], diet='clams',
            senses=dict(notice_m=300, look_m=250, wake_m=0, flee_m=40, foot_notice_m=30, foot_flee_m=10), group_speed_variation=.1, turn_radius_m=1.4, behaviour='Crowds the beach. Heads and tusks come up at an aircraft; they are too heavy to care for long.', sounds=[])
