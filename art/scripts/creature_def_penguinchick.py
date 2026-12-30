# The emperor's chick: the same bird in its down, silver grey all over, a black cap and nape, and the white mask round the
# eyes that says "chick" from far off. The game draws it at about half the adult's height.
import numpy as np
import creature_def_penguin as M
from creature_def_penguin import *      # noqa: F401,F403
from creature_core import smooth

ID = 'penguinchick'; EYE = dict(c=M.EYE['c'], r=M.EYE['r'] * 1.1)
def hard(lod): return eyeball(EYE, lod, PARTS)


def clips(rig, Clip): return M.clips(rig, Clip)


def paint(X):
    from creature_skin import hexc, mix
    f, z, x = X.f, X.z, X.x; one = np.ones((len(f), 3)); ft = np.isin(X.chart, ['foot', 'in_foot'])
    down, pale, black, white = hexc('aab0b8'), hexc('d8d9da'), hexc('14161a'), hexc('f4f4ee')
    ang = np.degrees(np.arctan2(np.abs(x), f - .005)); front = 1 - smooth(50, 100, ang)
    col = mix(down * one, pale[None], front * smooth(.75, .2, z) * .9)
    head = smooth(.875, .900, z); col = mix(col, black[None], head)
    q = np.sqrt(((z - 1.015) / .070) ** 2 + ((f - .075) / .085) ** 2); col = mix(col, white[None], (1 - smooth(.85, 1.1, q)) * head)
    col = mix(col, black[None], (1 - smooth(.022, .032, np.sqrt((z - 1.045) ** 2 + (f - .06) ** 2))) * head)
    col = mix(col, black[None], (f > .10) * (z > .95) * (z < 1.07)); col = mix(col, hexc('2c2a2c')[None], ft.astype(float))
    col = col * (.90 + .18 * X.noise(.018, 3))[:, None]; hgt = .004 * (X.noise(.022, 4) - .5) * ~ft; rough = .88 + .08 * X.noise(.03, 2)
    m = X.mat == 'eye'; col[m] = hexc('100b08'); hgt[m] = 0; rough[m] = .12
    return col, hgt, rough


CELL = (2048, 1024, 1024, 0, 1024, 1024); DATA = dict(M.DATA, name='Penguin chick', what='grey, in its down', mass_kg=8)
