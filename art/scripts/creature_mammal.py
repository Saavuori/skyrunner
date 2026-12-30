# Creatures: what the hoofed mammals share (creature_def_stag.py, creature_def_buffalo.py): the rows of a short coat, the
# clips of a long-legged walker from a table of numbers, and the parting of the legs' inner sides for the texture.
import numpy as np
from creature_core import smooth, noise


def chart_rules(c, p, n, legs):
    """legs: {'hind': (heights, the leg's middle x at them), 'fore': ...}. The inner side of each leg and the soles apart."""
    c = c.copy(); z = p[:, 2]
    for g, (zs, xs) in legs.items():
        k = c == g; xm = np.interp(z, zs, xs); c[k & (n[:, 0] < -.05) & (p[:, 0] < xm + .03)] = 'in_' + g
    c[(z < .03) & (n[:, 2] < -.7)] = 'sole'; return c


def clips(rig, Clip, walk, run, pace=1.0, graze=None, tail=18):
    from creature_common import standard
    W = {'hind.L': 0, 'fore.L': .25, 'hind.R': .5, 'fore.R': .75}; G = {'hind.L': 0, 'fore.R': .10, 'hind.R': .48, 'fore.L': .58}
    return standard(rig, Clip, dict(k=.5 * pace, q=.7 * pace, shut=0, neckw=[1, 1.1], tail=-2, scap=8,
        idle=dict(T=8, yaw=20, head=-4), graze=dict(T=7, w=[1.3, 1], head=-34, z=.05, bow=22, kneel=.30, sweep=10, fade=1.0, **(graze or {})),
        walk=dict(v=walk[0], T=walk[1], phase=W, duty={'hind': .63, 'fore': .62}, lift={'hind': .14, 'fore': .16}, toe={'hind': 34, 'fore': 34}, foot={'hind': 16, 'fore': 36}, width={'hind': .05, 'fore': .03}, bob=.03, nod=2.0, head=-2, neck=-8),
        run=dict(v=run[0], T=run[1], phase=G, duty={'hind': .20, 'fore': .20}, lift={'hind': .30, 'fore': .34}, toe={'hind': 50, 'fore': 52}, foot={'hind': 28, 'fore': 62}, width={'hind': .09, 'fore': .05}, bob=.14, bobph=.6, drop=.08, effort=2.2, sway=.35, nod=2.0, neck=-16, head=8, tail=tail, note='a bounding gallop'),
        look=dict(T=6, neck=10, head=6, yaw=22, roll=8, body=1), call=dict(T=3.2, neck=14, head=22, gape=20, body=2, shake=.5, note='a call from 28% to 74%')))
