# The boar's young: the same beast small, sandy brown with pale stripes from nose to tail, no tusks. Drawn at about half her size.
import numpy as np
import creature_def_boar as B
from creature_def_boar import *      # noqa: F401,F403
import creature_mammal as M
from creature_core import smooth
from creature_core import ball

ID = 'boar_young'; EYE = dict(c=B.EYE['c'], r=B.EYE['r'] * 1.2)


def hard(lod): return [p for p in B.hard(lod) if p[0] != 'tusk']


def paint(X):
    from creature_skin import hexc, mix
    from creature_common import hardpaint
    z, f, d = X.z, X.f, X.dorsal; c = X.chart; n = len(z); limb = np.isin(c, ['hind', 'fore', 'in_hind', 'in_fore'])
    col = hexc('8d7250') * np.ones((n, 3)); col = mix(col, hexc('b39d76')[None], 1 - smooth(-.6, .0, d))
    # five dark stripes along the back and flanks
    a = np.arccos(np.clip(d, -1, 1)) + .09 * (X.noise(.12, 2) - .5); stripe = np.zeros(n)
    for at, w in ((0.0, .13), (.62, .12), (1.22, .11)): stripe = np.maximum(stripe, 1 - smooth(w * .6, w, np.abs(a - at)))
    col = mix(col, hexc('cfbb8e')[None], stripe * ~limb * (f < .85))
    col = mix(col, hexc('4a2c18')[None], limb * (1 - smooth(.15, .4, z))); col = mix(col, hexc('a8705c')[None], (c == 'head') * smooth(1.1, 1.15, f))
    hair = X.noise(.01, 2); col = col * (.88 + .24 * hair)[:, None]
    return hardpaint(X, np.clip(col, 0, 1), .003 * hair, np.full(n, .9), '2a160a', claw=('3a2a20', '17100c'), hornc=('cdbb92', 'f6f0dc'))


def clips(rig, Clip): return B.clips(rig, Clip)


CELL = (2048, 1024, 1024, 0, 1024, 1024); DATA = dict(B.DATA, name='Piglet', what='striped', mass_kg=20)
