# A drift log, silver and split, one end on the bank and one over the water (creature_perch.py).
import numpy as np
from creature_perch import log, logpicture, top

ID = 'driftlog'; SIZE = 2.0; J = {'root': (None, 0, 0, 0), 'stone': ('root', 0, 0, .1)}; TIP = {'stone': (0, 0, .5)}; LEGS = {}
TRUNK = np.array([(.10, 3.05, .20), (.04, 2.5, .24), (.0, 1.6, .25), (-.03, .6, .24), (.0, -.4, .23), (.07, -1.4, .22), (.12, -2.3, .20), (.13, -3.0, .17)]); GIRTH = np.array([.46, .38, .35, .335, .325, .31, .29, .24])
STUBS = [([(-.10, 2.8, .30), (-.55, 3.05, .42), (-.85, 3.2, .36)], [.17, .11, .05]), ([(.20, 2.85, .25), (.62, 3.10, .22), (.98, 3.15, .02)], [.18, .12, .06]), ([(.05, 2.95, .35), (.12, 3.25, .72), (.05, 3.35, .98)], [.17, .10, .04]), ([(.20, -.95, .32), (.52, -1.10, .62), (.72, -1.28, .92)], [.10, .075, .045]), ([(-.15, .95, .30), (-.55, .70, .50)], [.10, .06])]
import sys; SELF = sys.modules[__name__]


def level(l): return log(l, SELF)
def picture(): logpicture(ID)
def clips(rig, Clip): return [Clip(rig, 'still', 1, 2).solve()]


def cloud():
    """The trunk's own top, without the stubs: what is walked on."""
    import creature_perch as C
    keep, SELF.STUBS = SELF.STUBS, []; v, n, f, uv = C.log(0, SELF); SELF.STUBS = keep; r = np.random.default_rng(2); a, b = r.random((2, len(f), 700)); w = a + b > 1; a[w], b[w] = 1 - a[w], 1 - b[w]; t = v[f]; p = t[:, 0, None] + a[..., None] * (t[:, 1] - t[:, 0])[:, None] + b[..., None] * (t[:, 2] - t[:, 0])[:, None]; return p.reshape(-1, 3)[np.repeat(np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0])[:, 2] > 0, 700)]


SPOTS = [[.03, .55, 2], [-.02, -1.35, 0], [.10, 2.05, 176]]
MATERIAL = 'creatures.Driftlog'; ATLAS = 'driftlog'; CELL = (1024, 1024, 0, 0, 1024, 1024); LOD_M = [16, 45, 140, 600]
DATA = dict(name='Drift log', perch=True, length_m=6.4, height_m=.6, top=top(cloud(), .08), spots=SPOTS)
