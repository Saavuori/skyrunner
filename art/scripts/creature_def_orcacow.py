# The orca's females and young males: the same animal as creature_def_orca.py with a lower, hooked back fin.
import creature_def_orca as M
from creature_def_orca import *      # noqa: F401,F403
from creature_core import Tube
from creature_cetacean import eyeball

ID = 'orcacow'
FIN = Tube('dorsal', [(0, .30, .52, .520, .100, .100, 2.5), (0, .16, .86, .340, .055, .055, 2.5), (0, -.02, 1.10, .230, .036, .036, 2.5), (0, -.22, 1.27, .140, .022, .022, 2.5), (0, -.42, 1.37, .070, .012, .012, 2.5), (0, -.53, 1.39, .025, .007, .007, 2.5)],
           k=.22, axis=(0, -1, 0), bones=['spine1'], n=60, soft=.14, group='dorsal', cap=1.2)
PARTS = [M.AXIS, FIN] + M.REST
EYE = dict(c=M.EYE['c'], r=M.EYE['r'])
def hard(lod): return eyeball(EYE, lod, PARTS)


def clips(rig, Clip):
    import creature_def_orcacow as D
    return M.cetacean_clips(rig, Clip, D)


def paint(X): return M.paint(X)


CELL = (2048, 2048, 0, 1024, 2048, 1024); DATA = dict(M.DATA, name='Orca cow', what='the pod')
