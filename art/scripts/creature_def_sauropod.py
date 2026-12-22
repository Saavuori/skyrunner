# The giant: a high-shouldered titanosaur, about 23 m long and 11 m tall with its neck half raised, some 32 tonnes.
# Proportions from published titanosauriform skeletons (columnar limbs, forelimb nearly as long as the hind limb, wide
# gauge, clawless horseshoe forefeet, three hind claws, a barrel of a rib cage); skin from the fossil impressions (small
# non-overlapping polygonal scales with rosettes of larger ones); the colours are ours.
import numpy as np
from creature_core import Tube, Ell, P, horn, ball, orient

ID = 'sauropod'
VOXEL = 0.022

HP = np.array([8.05, 10.02]); HA = np.radians(-14)          # the skull's joint (f, z) and its pitch


def H(x, f, z):
    c, s = np.cos(HA), np.sin(HA)
    return (x, HP[0] + f * c - z * s, HP[1] + f * s + z * c)


J = {   # joint: (parent, x, f, z)
    'root': (None, 0, 0, 0), 'hips': ('root', 0, -1.55, 4.2),
    'spine1': ('hips', 0, -0.35, 4.35), 'spine2': ('spine1', 0, 0.75, 4.42), 'chest': ('spine2', 0, 1.8, 4.4),
    'breath': ('spine2', 0, 0.95, 3.9),
    'neck1': ('chest', 0, 3.0, 4.75), 'neck2': ('neck1', 0, 4.0, 5.5), 'neck3': ('neck2', 0, 4.95, 6.45),
    'neck4': ('neck3', 0, 5.8, 7.5), 'neck5': ('neck4', 0, 6.6, 8.6), 'neck6': ('neck5', 0, 7.4, 9.5),
    'head': ('neck6', 0, 8.05, 10.02), 'jaw': ('head',) + H(0, 0.10, -0.13),
    'tail1': ('hips', 0, -2.55, 4.2), 'tail2': ('tail1', 0, -4.0, 3.78), 'tail3': ('tail2', 0, -5.6, 3.2),
    'tail4': ('tail3', 0, -7.3, 2.72), 'tail5': ('tail4', 0, -9.0, 2.45), 'tail6': ('tail5', 0, -10.8, 2.36),
    'thigh.L': ('hips', 0.68, -1.6, 3.72), 'shin.L': ('thigh.L', 0.80, -1.22, 2.02), 'foot.L': ('shin.L', 0.76, -1.62, 0.62),
    'toes.L': ('foot.L', 0.76, -1.32, 0.16),
    'scap.L': ('chest', 0.62, 2.1, 4.3), 'arm.L': ('scap.L', 0.84, 2.62, 3.22), 'fore.L': ('arm.L', 0.90, 2.18, 1.92),
    'hand.L': ('fore.L', 0.84, 2.36, 0.72), 'fingers.L': ('hand.L', 0.84, 2.42, 0.14),
}
TIP = {'head': H(0, 0.85, 0), 'jaw': H(0, 0.75, -0.2), 'tail6': (0, -12.6, 2.42), 'toes.L': (0.76, -0.86, 0.0),
       'fingers.L': (0.84, 2.72, 0.0), 'breath': (0, 0.95, 3.0)}

PARTS = [
    # rows: x, f, z(centre), half width, up, down, squareness. One tube from the tail's tip to the skull
    Tube('axis', [(0, -12.6, 2.42, .028, .03, .03), (0, -10.8, 2.36, .07, .075, .08), (0, -9.0, 2.45, .135, .14, .15), (0, -7.3, 2.72, .225, .24, .26),
                  (0, -5.6, 3.2, .36, .37, .41), (0, -4.0, 3.78, .56, .52, .62), (0, -2.9, 4.12, .78, .72, .86, 2.1), (0, -2.1, 4.22, .98, .86, 1.10, 2.2),
                  (0, -1.4, 4.24, 1.14, .96, 1.28, 2.25), (0, -0.5, 4.2, 1.36, 1.02, 1.56, 2.25), (0, 0.5, 4.16, 1.52, 1.05, 1.76, 2.2),
                  (0, 1.4, 4.24, 1.46, 1.0, 1.72, 2.2), (0, 2.2, 4.42, 1.22, .92, 1.50, 2.15), (0, 2.9, 4.72, .95, .82, 1.18, 2.1), (0, 3.45, 5.1, .74, .68, .88),
                  (0, 4.0, 5.55, .60, .55, .66), (0, 4.95, 6.47, .47, .45, .50), (0, 5.8, 7.5, .385, .385, .41), (0, 6.6, 8.6, .32, .33, .345), (0, 7.4, 9.5, .265, .275, .295),
                  (0, 7.85, 9.92, .235, .24, .27), (0, 8.12, 10.03, .20, .20, .24)],
         k=.4, bones=['tail6', 'tail5', 'tail4', 'tail3', 'tail2', 'tail1', 'hips', 'spine1', 'spine2', 'chest', 'neck1', 'neck2', 'neck3', 'neck4', 'neck5', 'neck6'],
         n=300, soft=.3, sections=[('tail', (0, -3.3, 4.0)), ('body', (0, 3.3, 5.0)), ('neck', None)]),
    # the row of tall spines under the skin of the back: a low ridge, not a sail
    Tube('ridge', [(0, 5.6, 7.35, .06, .05, .2), (0, 4.6, 6.38, .10, .10, .3), (0, 3.4, 5.52, .16, .10, .4), (0, 2.5, 5.12, .22, .14, .4), (0, 1.0, 5.12, .24, .13, .4),
                   (0, -0.6, 5.14, .24, .13, .4), (0, -1.9, 5.0, .22, .14, .4), (0, -3.2, 4.5, .16, .12, .4), (0, -4.6, 3.88, .10, .10, .3), (0, -6.5, 3.05, .05, .05, .2)],
         k=.32, n=60, group='body', skin=False),
    # hind limb
    Tube('thigh', [(.52, -1.62, 4.5, .40, .66, .80), (.78, -1.62, 3.8, .52, .82, .92), (.86, -1.5, 3.05, .47, .68, .74), (.86, -1.3, 2.35, .37, .47, .50),
                   (.84, -1.24, 1.98, .32, .37, .38)],
         k=.42, bones=['thigh.L'], n=40, soft=.22, group='hind'),
    Tube('shin', [(.84, -1.24, 2.12, .31, .35, .35), (.82, -1.34, 1.75, .30, .31, .39), (.79, -1.48, 1.25, .27, .27, .33), (.77, -1.58, .80, .265, .28, .285), (.765, -1.57, .50, .30, .345, .315)],
         k=.22, bones=['shin.L'], n=30, soft=.15, group='hind'),
    Tube('foot', [(.765, -1.60, .75, .20, .21, .21), (.765, -1.56, .45, .295, .35, .315), (.765, -1.50, .20, .355, .47, .40), (.77, -1.49, .09, .375, .50, .42, 2.4)],
         k=.2, bones=['foot.L', 'toes.L'], n=20, soft=.1, group='hind', cap=.22),
    Ell('calf', (.90, -1.54, 1.72), (.19, .20, .42), pitch=-10, k=.22, group='hind'),
    Ell('quad', (1.02, -1.22, 2.98), (.24, .30, .62), pitch=12, k=.35, group='hind'),
    Ell('knee', (.84, -1.03, 2.08), (.17, .14, .20), k=.16, group='hind'),
    Ell('caudofem', (.36, -2.75, 3.62), (.30, .95, .34), pitch=12, k=.4, group='tail'),
    # forelimb
    Tube('shoulder', [(.78, 1.7, 4.75, .22, .36, .36), (.95, 2.2, 4.0, .34, .50, .52), (.95, 2.55, 3.3, .38, .50, .52), (.95, 2.45, 2.75, .33, .42, .42)],
         k=.42, bones=['scap.L', 'arm.L'], n=30, soft=.22, group='fore'),
    Tube('arm', [(.92, 2.6, 3.2, .36, .46, .48), (.95, 2.42, 2.55, .33, .37, .41), (.94, 2.22, 1.98, .29, .31, .34)],
         k=.3, bones=['arm.L'], n=30, soft=.18, group='fore'),
    Tube('fore', [(.94, 2.2, 2.08, .28, .30, .33), (.915, 2.24, 1.6, .27, .285, .31), (.875, 2.33, 1.05, .235, .245, .25), (.85, 2.37, .60, .235, .255, .235)],
         k=.18, bones=['fore.L'], n=30, soft=.14, group='fore'),
    Tube('hand', [(.85, 2.36, .85, .17, .18, .17), (.845, 2.38, .45, .23, .26, .225), (.84, 2.42, .20, .275, .325, .24), (.84, 2.43, .09, .295, .35, .25, 2.4)],
         k=.16, bones=['hand.L', 'fingers.L'], n=20, soft=.1, group='fore', cap=.22),
    Ell('elbow', (.95, 1.98, 2.10), (.15, .15, .2), k=.16, group='fore'),
    Ell('deltoid', (1.06, 2.62, 3.12), (.20, .30, .42), k=.32, group='fore'),
    Ell('pec', (.42, 2.75, 3.35), (.40, .46, .42), k=.45, group='body'),
    # skull: a short, broad-muzzled head with fleshy nostrils on the front of the nasal arch
    Tube('skull', [H(0, -.12, -.02) + (.185, .17, .20), H(0, .08, .03) + (.205, .185, .19), H(0, .28, .045) + (.195, .185, .200), H(0, .46, .02) + (.178, .15, .168),
                   H(0, .64, -.02) + (.180, .11, .115, 2.4), H(0, .79, -.05) + (.150, .075, .075, 2.6)],
         k=.10, bones=['head'], n=60, soft=.05, group='head'),
    Ell('nasal', H(0, .40, .15), (.085, .17, .075), pitch=-26, k=.10, group='head'),
    Ell('nostril', H(.062, .55, .118), (.018, .036, .020), pitch=-20, yaw=20, k=.035, sub=True, group='head'),
    Ell('brow', H(.165, .20, .135), (.05, .115, .035), pitch=-8, k=.06, group='head'),
    Ell('socket', H(.215, .205, .075), (.045, .058, .052), k=.035, sub=True, group='head'),
    Ell('cheek', H(.13, .12, -.10), (.075, .16, .11), pitch=-20, k=.10, group='head', bone='head'),
    Tube('jaw', [H(0, .02, -.17) + (.15, .06, .10), H(0, .22, -.215) + (.155, .080, .085), H(0, .45, -.245) + (.158, .072, .07, 2.4), H(0, .62, -.262) + (.160, .05, .062, 2.6),
                 H(0, .745, -.27) + (.138, .042, .05, 2.6)],
         k=.03, bones=['jaw'], n=40, soft=.02, group='jaw'),
    Ell('throat', H(0, -.02, -.20), (.16, .26, .12), pitch=20, k=.14, group='head', bone='head'),
]

EYE = dict(c=H(.166, .205, .072), r=.044)


def hard(lod):
    """Shells: (name, material, bone, verts, faces, t)."""
    out = []
    seg = [8, 6, 5, 0][lod]
    if lod < 3:
        v, f, t = ball(EYE['c'], EYE['r'], *[(10, 6), (6, 4), (4, 3)][lod]); out.append(('eye', 'eye', 'head', v, f, t))
    if seg:
        r = [4, 3, 2][lod]
        # three claws on the inner front of the hind foot, pointing forwards and out; a thumb claw's stub on the hand
        for i, (x, f, a) in enumerate(((.60, -1.08, .02), (.74, -1.00, .10), (.90, -1.04, .22))):
            v, fc, t = horn([(x, f - .10, .16), (x + a * .5, f + .08, .13), (x + a, f + .20, .035)], [.085, .066, 0], seg, r, flat=.72)
            out.append((f'claw{i}', 'claw', 'toes.L', v, orient(v, fc), t))
    if lod == 0:
        for i in range(7):     # peg teeth round the front of the muzzle, upper and lower
            a = np.radians(8 + i * 12); x, f = .138 * np.sin(a), .665 + .125 * np.cos(a)
            v, fc, t = horn([H(x, f, -.125), H(x, f + .002, -.158)], [.012, .008], 4, 1, tip=False); out.append((f'toothu{i}', 'tooth', 'head', v, orient(v, fc), t))
            v, fc, t = horn([H(x * .95, f - .03, -.225), H(x * .95, f - .028, -.198)], [.011, .008], 4, 1, tip=False); out.append((f'toothl{i}', 'tooth', 'jaw', v, orient(v, fc), t))
    return out

# ---------- meshes and textures ----------
SIZE = 5.0                          # metres: a rough body scale for tolerances
TRIS = (11000, 2700, 640, 150)      # the skin's triangles per LOD (horns, claws, teeth and eyes come on top)
REGION = (1024, 2048)               # its part of the atlas, pixels
DENSITY = {'head': 2.6, 'jaw': 2.2, 'palate': 1.2, 'tongue': 1.2, 'eye+': 3, 'eye-': .5, 'sole': .5, 'in_hind': .8, 'in_fore': .8,
           'tail': .95, **{f'toothu{i}': .8 for i in range(7)}, **{f'toothl{i}': .8 for i in range(7)}}
BREATH = ((0, .9, 4.0), (1.7, 2.0, 1.7), .75)


def importance(V):
    """How much of the triangle budget a place deserves (1 = most)."""
    f, z = -V[:, 1], V[:, 2]
    w = np.full(len(V), .16)
    w[(z < 1.0)] = .28; w[z < .5] = .4
    w[f > 7.7] = 1.0
    w[(f < -7)] = .3
    return w


def chart_rules(c, p, n):
    c = c.copy(); f, z = -p[:, 1], p[:, 2]
    for g, x0 in (('hind', None), ('fore', None)):
        k = c == g
        # split each leg into its outer and inner half, along the leg's own middle
        xm = np.interp(z, [0, .7, 2.0, 3.3], [.77, .77, .84, .84] if g == 'hind' else [.84, .85, .94, .95])
        c[k & (n[:, 0] < -.05) & (p[:, 0] < xm + .12)] = 'in_' + g
        c[k & (n[:, 0] < .2) & (p[:, 0] < xm - .05)] = 'in_' + g
    c[(z < .06) & (n[:, 2] < -.7)] = 'sole'
    k = c == 'head'; c[k & (n[:, 2] < -.45) & (f > H(0, .16, 0)[1]) & (z > H(0, .2, -.2)[2] - .25 * (f - H(0, .2, 0)[1]))] = 'palate'
    k = c == 'jaw'; c[k & (n[:, 2] > .45)] = 'tongue'
    return c

# ---------- movement ----------
from creature_rig import curve, TAU  # noqa: E402
LEGS = {'hind': (['thigh', 'shin', 'foot', 'toes'], 1), 'fore': (['arm', 'fore', 'hand', 'fingers'], -1)}
NECK = ['neck1', 'neck2', 'neck3', 'neck4', 'neck5', 'neck6']; TAIL = ['tail1', 'tail2', 'tail3', 'tail4', 'tail5', 'tail6']
SHUT = 11.0                          # degrees that close the jaw from the sculpted, slightly open pose
WALK = {'hind.L': 0, 'fore.L': .22, 'hind.R': .5, 'fore.R': .72}      # lateral sequence, as heavy walkers do


def body(c, amp=1.0):
    """What every clip shares: a slow breath, the jaw closed, the tail's own slow swing."""
    c.add('jaw', SHUT); return c


def clips(rig, Clip, k=1.0):
    """k: size against the adult (the young one's strides and times scale with it, by the pendulum rule)."""
    out = []; q = k ** .5; S = lambda c, *a, **kw: c.sin(*a, **kw)
    # standing: two slow breaths, weight from side to side, the neck and tail never quite still
    c = Clip(rig, 'idle', 9 * q, 15); body(c).breathe(.035, 2)
    c.move('hips', x=.05 * k * S(c), z=-.03 * k - .012 * k * S(c, 2)); c.add('hips', roll=.7 * S(c)); c.add('spine2', roll=-.5 * S(c, 1, -.1), pitch=.3 * S(c, 2, .1))
    c.chain(NECK, pitch=-4 + 2.5 * S(c, 1, .1), yaw=9 * S(c, 1, -.05), amp_pitch=.35, lag=.05); c.add('head', pitch=2 + 3 * S(c, 1, .3), yaw=5 * S(c, 1, .12), roll=2 * S(c, 1, .2))
    c.chain(TAIL, pitch=2 * S(c, 1, .2), amp_yaw=2.6, lag=.09)
    for l in rig.legs: c.foot(l)
    out.append(c.solve())
    # feeding low: the neck swings down and forwards, sweeps from side to side and pulls
    c = Clip(rig, 'graze', 10 * q, 15, fade=2.2 * q, note='head at ground level; drinking uses the same clip at a shore'); c.breathe(.03, 2)
    c.move('hips', z=-.05 * k); c.add('chest', pitch=-5); c.move('chest', z=-.05 * k)
    w = [2.2, 1.5, 1, .8, .6, .5]; a = c.reach(NECK, w, 'jaw', rig.D.TIP['jaw'], .22 * k); c.chain(NECK, pitch=a + 1.6 * S(c, 3) * np.clip(S(c, 1, .1), 0, 1), w=w)
    sweep = 16 * S(c); c.chain(NECK, yaw=sweep, w=[1.2, 1, 1, 1, .8, .6]); c.chain(TAIL, amp_yaw=2.4, lag=.09, ph=.2)
    c.add('head', pitch=62 + 6 * S(c, 3, .2), roll=4 * S(c)); c.add('jaw', pitch=SHUT - 5 + 5 * S(c, 6))
    for l in rig.legs: c.foot(l)
    out.append(c.solve())
    # walking: 1.25 m/s, a stride of nearly three seconds, never fewer than two feet down
    v, T = 1.25 * q, 2.8 * q
    c = Clip(rig, 'walk', T, 24, speed=v); body(c).breathe(.02, 1); locomote(c, k, 1.0)
    c.gait(duty={'hind': .68, 'fore': .67}, phase=WALK, lift={'hind': .30 * k, 'fore': .34 * k}, toe={'hind': 30, 'fore': 26}, foot={'hind': 13, 'fore': 26}, width={'hind': .10 * k, 'fore': .08 * k}, swingtoe={'hind': 8, 'fore': 4})
    out.append(c.settle())
    # hurrying: an amble, the fastest something this heavy can go; still no moment with all feet off the ground
    v, T = 3.15 * q, 1.6 * q
    c = Clip(rig, 'run', T, 30, speed=v, note='an amble: a sauropod never gallops'); body(c).breathe(.04, 1); locomote(c, k, 1.7)
    c.chain(NECK, pitch=-16, w=[1.5, 1.2, 1, .6, .4, .3]); c.add('head', pitch=12)
    c.gait(duty={'hind': .56, 'fore': .55}, phase={'hind.L': 0, 'fore.L': .18, 'hind.R': .5, 'fore.R': .68}, lift={'hind': .42 * k, 'fore': .50 * k}, toe={'hind': 38, 'fore': 34}, foot={'hind': 20, 'fore': 34}, width={'hind': .16 * k, 'fore': .12 * k}, swingtoe={'hind': 8, 'fore': 4})
    out.append(c.settle())
    # an aircraft: the neck goes up, the head tips so one eye can follow it
    c = Clip(rig, 'look', 7 * q, 15, fade=1.6 * q, note='turn the whole look with NECK yaw towards the aircraft if the game can'); body(c).breathe(.045, 2)
    c.move('hips', z=-.03 * k, x=.03 * k * S(c)); c.chain(NECK, pitch=26 + 2 * S(c), yaw=20 + 12 * S(c), w=[1, 1.1, 1.1, 1, .9, .8]); c.add('head', pitch=-14 + 3 * S(c, 1, .2), roll=-16 + 4 * S(c, 1, .1), yaw=10 + 8 * S(c, 1, .1))
    c.chain(TAIL, pitch=5, amp_yaw=1.6, lag=.1)
    for l in rig.legs: c.foot(l)
    out.append(c.solve())
    # calling: breath in, neck out and up, a long low note with the throat shaking, and back
    c = Clip(rig, 'call', 6.5 * q, 24, loop=False, fade=.8 * q, note='starts and ends in the idle pose; the note runs from 28% to 74%'); u = c.u
    g = curve([(0, 0), (.20, 1), (.30, 1.08), (.72, 1), (.95, 0)], u); o = curve([(0, 0), (.22, 0), (.33, 1), (.66, .85), (.78, 0)], u); inn = curve([(0, 0), (.22, 1), (.74, .1), (.9, 0)], u)
    c.s[:, rig.ix['breath']] = 1 + .07 * inn; c.move('hips', z=-.03 * k); c.add('chest', pitch=2.5 * g)
    c.chain(NECK, pitch=-4 + 15 * g, w=[1, 1.2, 1.2, 1, .8, .6]); c.add('head', pitch=2 + 12 * g + .5 * o * np.sin(TAU * 21 * u)); c.add('jaw', pitch=SHUT - 25 * o + 1.2 * o * np.sin(TAU * 26 * u))
    c.chain(TAIL, pitch=5 * g, amp_yaw=1.2, lag=.08)
    for l in rig.legs: c.foot(l)
    out.append(c.solve())
    return out


def locomote(c, k, e):
    """The body over walking legs: e = effort. The hips drop as each hind leg swings; the shoulders answer half a beat later."""
    S = c.sin; ph = .02
    c.move('hips', x=-.055 * k * S(1, .30), z=-.05 * k + .035 * k * e * S(2, .05)); c.add('hips', roll=1.5 * e * S(1, .28), yaw=1.8 * e * S(1, .02), pitch=.5 * e * S(2, .2))
    c.chain(['spine1', 'spine2', 'chest'], yaw=-3.0 * e * S(1, .02), roll=-2.6 * e * S(1, .20), pitch=-.8 * e * S(2, .1))
    for s, p in (('L', WALK['fore.L']), ('R', WALK['fore.R'])): c.add('scap.' + s, pitch=5.5 * e ** .6 * S(1, .25 - p + .02))
    # the neck: a long lever that lags and is held back, so the head rides level
    c.chain(NECK, pitch=-7, amp_pitch=.55 * e, lag=.06, ph=.15, w=[1.4, 1.2, 1, .9, .8, .7]); c.chain(NECK, amp_yaw=1.0 * e, lag=.07, ph=.1); c.add('head', pitch=5 - 1.4 * e * S(2, -.1), yaw=-2 * e * S(1, -.3))
    c.chain(TAIL, pitch=3 * e, amp_yaw=2.7 * e ** .5, amp_pitch=.5 * e, lag=.10, ph=.05)


# ---------- skin ----------
def paint(X):
    from creature_skin import hexc, mix, smooth, noise
    from creature_common import mouthpaint, hardpaint
    S = SIZE; f, z, d = X.f, X.z, X.dorsal; head = np.isin(X.chart, ['head', 'jaw', 'palate', 'tongue']); hm = smooth(X.at(0, 7.65, 9.75), X.at(0, 8.1, 10.03), X.s) * (z > 9); limb = np.char.find(X.chart, 'hind') >= 0; limb |= np.char.find(X.chart, 'fore') >= 0
    neck = X.chart == 'neck'; tail = X.chart == 'tail'; body_ = X.chart == 'body'
    # scales: small on the head and joints, hand-sized on the flank, back and thigh
    size = .040 + .030 * smooth(-.4, .8, d) * body_ + .018 * limb * smooth(.8, 3, z); size = np.where(neck, .034 + .012 * smooth(0, 1, d), size); size = np.where(tail, .032 + .02 * smooth(-9, -4, f), size); size = np.where(X.chart == 'neck', size + (.018 - size) * hm, size); size = np.where(head, .016, size)
    dome, r, e = X.scales(size); h = .085 * size * dome * (.6 + .5 * r)
    st, sr = X.studs(.42, .085, smooth(.05, .5, d) * (body_ | tail | (limb & (z > 2.4))) * .8, 1); h = np.maximum(h, .016 * st)
    # folds: rings at the joints, sagging creases over the shoulder and hip, throat and neck rings, rolls behind the legs
    lm = limb.astype(float); j = lambda zz, r_: np.exp(-((z - zz) / r_) ** 2)
    hind = np.char.find(X.chart, 'hind') >= 0; joint = np.where(hind, j(2.05, .42) + .9 * j(.62, .30), j(1.95, .40) + .9 * j(.66, .26)); wob = z + .10 * (X.noise(.6, 2) - .5) * 2 + .10 * f * np.where(hind, -1, 1)
    c1 = X.folds(wob, .15, 6, 3) * lm * np.clip(joint, 0, 1); c2 = X.folds(wob, .24, 5, 3.5, 1) * lm * .55 * (1 - np.clip(joint, 0, 1)); h -= .020 * c1 + .014 * c2
    diag = z * .75 + f * .55; sag = X.folds(diag, .30, 5, 3.5, 1, 40) * np.clip(X.near(1.1, 1.6, 3.3, 1.7) + X.near(1.0, -.4, 3.2, 1.5) + .6 * X.near(.6, -2.7, 3.4, 1.4), 0, 1); h -= .024 * sag
    along = X.s; und = 1 - smooth(-.75, .55, d); ring = X.folds(along, .19, 7, 3.2) * (neck * (.35 + .65 * und) + body_ * .25 * und + tail * .45); h -= .015 * ring
    lng = X.folds(X.u * .8 + X.v * .3, .16, 9, 3, 1, 70) * neck * (1 - und) * .5; h -= .008 * lng
    big = (X.noise(.9, 3) - .5); h += .020 * big * (body_ | neck | tail | limb)
    ribs = np.sin((f + .22 * (z - 4)) * 2 * np.pi / .34) * body_ * smooth(-.75, -.35, d) * (1 - smooth(.25, .6, d)) * smooth(-.9, -.2, f) * (1 - smooth(1.2, 1.9, f)); h += .006 * ribs
    crease = np.clip(1.1 * c1 + .8 * c2 + sag + ring + .6 * lng, 0, 1)
    # colour: umber and slate above, sand below, dark uneven bars down the flank and round the tail, a rust throat
    base = mix(hexc('6d6353'), hexc('8a7a60'), X.noise(1.6, 4)); back = hexc('3f3c38'); belly = hexc('b3a17f'); rust = hexc('8c5236')
    wv = d + .55 * (X.noise(1.1, 4, 1) - .5); col = mix(base, back[None], smooth(.15, .85, wv) * .85); col = mix(col, belly[None], (1 - smooth(-.85, -.25, wv)) * (.85 - .60 * X.soft(limb)))
    bars = smooth(.52, .66, noise(np.stack([(along + .25 * z) / .62, X.p[:, 0] * .25, z * .28], 1) + 4, 1)) * smooth(-.35, .25, wv) * (~limb | (z > 2.6)) * (1 - hm); col = mix(col, hexc('2f2c2a')[None], .74 * bars)
    pale = smooth(.60, .72, X.noise(.42, 3, 1, o=50)) * smooth(.35, .8, d); col = mix(col, hexc('a08c62')[None], .55 * pale)
    thr = np.maximum(smooth(4.6, 6.8, f) * neck, hm * (z > 9)) * (1 - smooth(-.55, -.05, wv)); col = mix(col, rust[None], .75 * thr); col = mix(col, hexc('4a443c')[None], .6 * hm * (1 - thr))
    col = mix(col, hexc('8b7a62')[None], .55 * (1 - smooth(.15, 1.5, z + .7 * (X.noise(.5, 3) - .5))) )                                      # dust and dried mud up the legs
    col = col * (.915 + .17 * r)[:, None] * (.84 + .19 * np.clip(e / .35, 0, 1))[:, None]; col = mix(col, hexc('9c8d70')[None], .30 * st * (sr > .5)); col *= (1 - .30 * crease)[:, None]; col *= (.86 + .28 * X.noise(.25, 3, 1))[:, None]
    ey = H(0, EYE['c'][1] * 0, 0); near = X.near(*EYE['c'], .11); col = mix(col, hexc('26211d')[None], .7 * near * head)
    rough = .74 + .10 * (1 - dome) - .06 * st + .08 * crease; rough = np.where(z < .8, rough + .08, rough)
    col, h, rough = mouthpaint(X, col, h, rough)
    return hardpaint(X, col, h, rough, '6b4a22', claw=('4d4336', '241f1a'))


# ---------- the data the games read ----------
MATERIAL = 'creatures.Giants'; ATLAS = 'giants'; CELL = (2048, 2048, 0, 0, 1024, 2048)        # atlas size, this animal's corner and size
LOD_M = [45, 130, 380, 2500]
DATA = dict(name='Longneck', kind='sauropod (titanosaur)', what='the giant of the lake shore', length_m=22.6, height_m=10.3, hip_height_m=5.2, mass_kg=32000,
            speeds=dict(walk=1.25, run=3.15), herd=dict(min=4, max=14, young=.25, spacing_m=16), habitat=['lake shore', 'river flats', 'open woodland'], diet='browses trees, grazes ferns',
            senses=dict(notice_m=450, look_m=300, wake_m=220, flee_m=70, foot_notice_m=40, foot_flee_m=6), group_speed_variation=.08, turn_radius_m=9,
            behaviour='Hardly afraid of anything. Low passes make the herd bunch round the young and call; only a very low pass sets it walking off.',
            sounds=[dict(id='step', what='a heavy, dull thud and a small tremor, one per footfall', clips=['walk', 'run'], hear_m=250), dict(id='breath', what='slow bellows breath', clips=['idle', 'graze'], hear_m=25),
                    dict(id='call', what='a very low, long note with a flutter in it, answered by others', clips=['call'], hear_m=3000), dict(id='browse', what='branches stripped, chewing', clips=['graze'], hear_m=60)])
