# A heap of dark sea rocks with broad tops to lie on (creature_perch.py).
import numpy as np
from creature_perch import boulder, rocks, rockpicture, top

ID = 'searock'; SIZE = 2.0; J = {'root': (None, 0, 0, 0), 'stone': ('root', 0, 0, .1)}; TIP = {'stone': (0, 0, .5)}; LEGS = {}
# (x, y, z of the middle), (half sizes), turn, tilt of the top, seed; the first four are the big ones
SHAPE = [((.0, .15, .10), (1.30, 1.05, .92), 20, (.06, -.10), 1, 1), ((1.55, -.75, .00), (1.05, .85, .74), -35, (-.10, -.08), 2, 1), ((-1.45, -.60, -.02), (1.10, .90, .66), 50, (.12, .04), 3, 1), ((.35, -1.55, -.10), (1.15, .80, .52), 5, (.02, .10), 4, 1), ((-1.10, 1.25, -.05), (.75, .62, .55), 70, (.10, -.12), 5, 0), ((1.35, 1.05, -.08), (.70, .60, .50), 10, (-.12, -.10), 6, 0), ((2.45, .35, -.10), (.55, .45, .38), 40, (-.1, 0), 7, 0), ((-2.35, .55, -.10), (.50, .46, .36), -20, (.1, 0), 8, 0), ((-.75, -2.25, -.10), (.45, .40, .32), 15, (0, .1), 9, 0)]
S = [(boulder(np.array(c), r, y, t, s), big) for c, r, y, t, s, big in SHAPE]


def level(l): return rocks(l, S)
def picture(): rockpicture(ID)
def clips(rig, Clip): return [Clip(rig, 'still', 1, 2).solve()]


def cloud():
    q = np.random.default_rng(1).normal(size=(240000, 3)); q[:, 2] = np.abs(q[:, 2]); q /= np.linalg.norm(q, axis=1, keepdims=True); v = np.concatenate([f(q) for f, _ in S]); return v[v[:, 2] > -.1]


# where an animal lies: x, z (glTF frame), the way it faces (degrees, from +z towards +x)
SPOTS = [[-.35, -.35, 30], [.45, .05, 200], [1.55, .70, 110], [-1.45, .62, 300], [.40, 1.55, 20], [-1.15, -1.25, 230], [.05, -.80, 160]]
MATERIAL = 'creatures.Searock'; ATLAS = 'searock'; CELL = (1024, 1024, 0, 0, 1024, 1024); LOD_M = [16, 45, 140, 700]
DATA = dict(name='Sea rocks', perch=True, length_m=5.4, height_m=1.0, top=top(cloud()), spots=SPOTS)
