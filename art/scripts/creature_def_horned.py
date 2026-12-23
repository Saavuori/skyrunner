# The horned grazer: a big ceratopsid of our own arrangement, 7.3 m and about 6 tonnes. A broad solid frill edged with
# blunt points, two long brow horns that sweep out and then forward, and a low rough boss instead of a nose horn. Body
# from ceratopsid skeletons (hind legs longer than fore, elbows slightly out, four hoofed toes behind, short thick tail).
import numpy as np
from creature_core import Tube, Ell, P, horn, ball, orient, smooth, fatten

ID = 'horned'; VOXEL = .0105; SIZE = 2.3
HP = np.array([2.32, 1.62]); HA = np.radians(-24)


HS = 1.17          # the head's scale: a third of the animal


def H(x, f, z): c, s = np.cos(HA), np.sin(HA); x, f, z = x * HS, f * HS, z * HS; return (x, HP[0] + f * c - z * s, HP[1] + f * s + z * c)


J = {'root': (None, 0, 0, 0), 'hips': ('root', 0, -1.05, 2.0), 'spine1': ('hips', 0, -.45, 2.0), 'spine2': ('spine1', 0, .25, 1.95), 'chest': ('spine2', 0, .9, 1.88), 'breath': ('spine2', 0, .3, 1.6),
     'neck1': ('chest', 0, 1.55, 1.74), 'neck2': ('neck1', 0, 1.95, 1.68), 'head': ('neck2',) + H(0, 0, 0), 'jaw': ('head',) + H(0, .22, -.24),
     'tail1': ('hips', 0, -1.75, 1.82), 'tail2': ('tail1', 0, -2.4, 1.52), 'tail3': ('tail2', 0, -3.05, 1.2), 'tail4': ('tail3', 0, -3.6, 1.0),
     'thigh.L': ('hips', .40, -1.08, 1.82), 'shin.L': ('thigh.L', .54, -.74, 1.10), 'foot.L': ('shin.L', .50, -1.06, .40), 'toes.L': ('foot.L', .50, -.88, .11),
     'scap.L': ('chest', .36, 1.0, 1.85), 'arm.L': ('scap.L', .50, 1.38, 1.30), 'fore.L': ('arm.L', .64, 1.08, .82), 'hand.L': ('fore.L', .56, 1.24, .32), 'fingers.L': ('hand.L', .56, 1.31, .09)}
TIP = {'head': H(0, 1.42, -.2), 'jaw': H(0, 1.25, -.46), 'tail4': (0, -4.2, .88), 'toes.L': (.50, -.55, 0), 'fingers.L': (.56, 1.62, 0), 'breath': (0, .3, 1.2)}
PARTS = [
    Tube('axis', [(0, -4.2, .88, .03, .035, .035), (0, -3.6, 1.0, .085, .10, .10), (0, -3.05, 1.2, .16, .18, .19), (0, -2.4, 1.5, .28, .29, .33), (0, -1.8, 1.74, .46, .44, .54, 2.1), (0, -1.2, 1.86, .64, .58, .74, 2.2),
                  (0, -.5, 1.84, .82, .66, .92, 2.25), (0, .2, 1.76, .92, .70, .98, 2.2), (0, .9, 1.70, .86, .74, .94, 2.15), (0, 1.45, 1.68, .68, .70, .80), (0, 1.9, 1.66, .50, .56, .60), (0, 2.3, 1.62, .38, .42, .42), (0, 2.5, 1.56, .30, .32, .32)],
         k=.2, n=200, soft=.16, bones=['tail4', 'tail3', 'tail2', 'tail1', 'hips', 'spine1', 'spine2', 'chest', 'neck1', 'neck2'], sections=[('tail', (0, -1.95, 1.7)), ('body', (0, 1.5, 1.68)), ('neck', None)]),
    Tube('thigh', [(.30, -1.08, 2.18, .22, .38, .42), (.47, -1.05, 1.80, .29, .44, .46), (.55, -.92, 1.42, .25, .33, .34), (.56, -.76, 1.10, .185, .22, .23)], k=.2, bones=['thigh.L'], n=40, soft=.11, group='hind'),
    Tube('shin', [(.56, -.76, 1.16, .17, .20, .21), (.55, -.84, .90, .155, .165, .20), (.52, -.98, .62, .125, .13, .155), (.50, -1.05, .38, .125, .135, .13)], k=.11, bones=['shin.L'], n=30, soft=.08, group='hind'),
    Tube('foot', [(.50, -1.05, .44, .095, .10, .10), (.50, -1.00, .24, .145, .18, .14), (.50, -.95, .10, .175, .26, .16), (.50, -.94, .045, .18, .275, .165, 2.4)], k=.1, bones=['foot.L', 'toes.L'], n=20, soft=.05, group='hind', cap=.22),
    Ell('calf', (.58, -.98, .92), (.09, .10, .20), pitch=-10, k=.12, group='hind'), Ell('knee', (.57, -.64, 1.12), (.09, .08, .11), k=.09, group='hind'), Ell('rump', (.36, -1.45, 1.95), (.28, .42, .34), k=.28, group='body'),
    Ell('scapula', (.62, 1.0, 1.72), (.18, .30, .42), pitch=25, k=.24, group='body'),
    Tube('shoulder', [(.44, .92, 2.0, .14, .24, .24), (.54, 1.2, 1.62, .23, .33, .33), (.58, 1.36, 1.28, .22, .28, .28), (.62, 1.22, 1.02, .175, .20, .21)], k=.2, bones=['scap.L', 'arm.L'], n=30, soft=.11, group='fore'),
    Tube('arm', [(.55, 1.38, 1.30, .18, .22, .22), (.63, 1.22, 1.02, .165, .185, .20), (.66, 1.08, .80, .14, .15, .165)], k=.14, bones=['arm.L'], n=30, soft=.08, group='fore'),
    Tube('fore', [(.66, 1.09, .86, .14, .15, .155), (.63, 1.13, .66, .125, .13, .14), (.585, 1.21, .42, .10, .105, .11), (.565, 1.24, .28, .105, .115, .11)], k=.1, bones=['fore.L'], n=30, soft=.07, group='fore'),
    Tube('hand', [(.565, 1.24, .36, .08, .086, .082), (.56, 1.26, .20, .125, .15, .11), (.56, 1.29, .09, .15, .205, .13), (.56, 1.30, .04, .155, .215, .135, 2.4)], k=.08, bones=['hand.L', 'fingers.L'], n=20, soft=.05, group='fore', cap=.22),
    Ell('elbow', (.67, .98, .86), (.08, .08, .10), k=.09, group='fore'), Ell('pec', (.26, 1.45, 1.22), (.28, .30, .30), k=.24, group='body'),
    # the skull: deep cheeks, a parrot's beak, and the frill rising behind
    Tube('skull', [H(0, -.12, -.02) + (.28, .26, .28), H(0, .14, .02) + (.30, .26, .30), H(0, .42, .0) + (.255, .26, .27), H(0, .70, -.05) + (.205, .24, .21), H(0, .95, -.10) + (.165, .22, .175), H(0, 1.18, -.15) + (.10, .19, .13), H(0, 1.36, -.24) + (.058, .12, .10), H(0, 1.45, -.36) + (.025, .04, .06)],
         k=.10, bones=['head'], n=70, soft=.05, group='head'),
    Ell('jugal', H(.27, .28, -.20), (.07, .15, .12), pitch=-35, yaw=12, k=.10, group='head', bone='head'), Ell('boss', H(0, .92, .10), (.085, .24, .085), pitch=-14, k=.09, group='head'),
    Ell('browL', H(.17, .47, .20), (.095, .12, .10), k=.09, group='head'), Ell('socket', H(.268, .47, .055), (.045, .062, .05), k=.03, sub=True, group='head'), Ell('nostril', H(.16, 1.0, -.03), (.055, .07, .05), pitch=20, k=.04, sub=True, group='head'),
    Tube('frill', [H(0, .30, .20) + (.24, .09, .14), H(0, .08, .30) + (.42, .075, .13), H(0, -.18, .44) + (.60, .06, .09), H(0, -.45, .60) + (.73, .05, .065), H(0, -.72, .76) + (.755, .045, .05), H(0, -.93, .885) + (.64, .042, .045), H(0, -1.05, .955) + (.42, .038, .04), H(0, -1.09, .98) + (.20, .034, .036)],
         k=.10, bones=['head'], n=80, soft=.05, group='frill', cap=1.6),
    Tube('jaw', [H(0, .12, -.30) + (.20, .09, .13), H(0, .40, -.35) + (.185, .125, .12), H(0, .70, -.385) + (.14, .105, .11), H(0, .98, -.42) + (.095, .06, .10), H(0, 1.20, -.44) + (.055, .05, .085), H(0, 1.30, -.43) + (.03, .035, .05)], k=.025, bones=['jaw'], n=50, soft=.02, group='jaw'),
    Ell('throat', H(0, .02, -.27), (.22, .30, .16), pitch=20, k=.16, group='head', bone='head')]
fatten(PARTS, {'head': HS, 'frill': HS, 'jaw': HS, 'hind': 1.17, 'fore': 1.2}); PARTS[-1].r /= HS ** .5
EYE = dict(c=H(.232, .47, .055), r=.044); LOOK = (1, -.35, .05); MOUTH_BACK = H(0, .42, -.2)
RIM = [(.50, -.02, .37), (.655, -.24, .475), (.755, -.50, .63), (.76, -.77, .79), (.64, -.97, .905), (.40, -1.10, .985), (.14, -1.14, 1.01)]


def hard(lod):
    out = []; seg = [8, 6, 4, 0][lod]
    if lod < 3: v, f, t = ball(EYE['c'], EYE['r'], *[(12, 7), (6, 4), (4, 3)][lod]); out.append(('eye', 'eye', 'head', v, f, t))
    if lod == 3: seg = 3
    v, f, t = horn([H(.16, .44, .20), H(.235, .50, .42), H(.33, .66, .62), H(.385, .90, .745), H(.385, 1.14, .80)], [.115, .10, .074, .042, 0], seg + (2 if lod == 0 else 0), [9, 5, 3, 1][lod]); out.append(('brow', 'horn', 'head', v, orient(v, f), t))
    if lod < 2:
        for i, (x, a, b) in enumerate(RIM):
            c = np.array([x, a, b]); d = np.array([x * .9, (a + .35) * .75, (a + .35) * -.42]); d /= np.linalg.norm(d); s = .15 - .008 * abs(i - 3)
            v, f, t = horn([H(*(c - d * .05)), H(*(c + d * s * .4)), H(*(c + d * s))], [.085, .062, 0], [6, 4][lod], [2, 1][lod], flat=1); out.append((f'rim{i}', 'horn', 'head', v, orient(v, f), t))
        for nm, pts, bn in (('hoof', ((.375, -.70), (.46, -.645), (.555, -.655), (.64, -.715)), 'toes.L'), ('nail', ((.45, 1.49), (.53, 1.54), (.615, 1.53), (.69, 1.47)), 'fingers.L')):
            for i, (x, f0) in enumerate(pts):
                xo = (x - (.50 if bn[0] == 't' else .56)) * .5; v, f, t = horn([(x, f0 - .06, .075), (x + xo * .5, f0 + .02, .055), (x + xo, f0 + .075, .018)], [.052, .046, .012], [6, 4][lod], [2, 1][lod], tip=False); out.append((f'{nm}{i}', 'claw', bn, v, orient(v, f), t))
    return out


TRIS = (9600, 2400, 600, 150); REGION = (1024, 1024); DENSITY = {'head': 1.7, 'jaw': 1.4, 'frill': 1.15, 'frill_b': .8, 'palate': .8, 'tongue': .8, 'eye+': 2.5, 'eye-': .4, 'sole': .5, 'in_hind': .7, 'in_fore': .7, **{f'hoof{i}': .8 for i in range(4)}, **{f'nail{i}': .8 for i in range(4)}}
FAR = 1.0      # the furthest model from the next one, by creature_mesh.far (the head's importance times this)
BREATH = ((0, .25, 1.7), (1.05, 1.15, 1.0), .75)


def importance(V):
    f, z = -V[:, 1], V[:, 2]; w = np.full(len(V), .32); w[z < .5] = .5; w[f < -2.6] = .45; w[f > 1.75] = .62; w[(f > 2.4)] = .85; w[(z > 2.15) & (f > 1.0)] = .55; return w


def chart_rules(c, p, n):
    c = c.copy(); f, z = -p[:, 1], p[:, 2]; ca, sa = np.cos(HA), np.sin(HA); hz = (-(f - HP[0]) * sa + (z - HP[1]) * ca) / HS; hf = ((f - HP[0]) * ca + (z - HP[1]) * sa) / HS; nz = n[:, 1] * sa + n[:, 2] * ca
    for g, (zs, xs) in (('hind', ([0, .4, 1.1, 1.8], [.50, .50, .555, .52])), ('fore', ([0, .35, .85, 1.4], [.56, .57, .66, .58]))):
        k = c == g; xm = np.interp(z, zs, xs); c[k & (n[:, 0] < -.05) & (p[:, 0] < xm + .06)] = 'in_' + g; c[k & (n[:, 0] < .2) & (p[:, 0] < xm - .03)] = 'in_' + g
    c[(z < .035) & (n[:, 2] < -.7)] = 'sole'; c[(c == 'frill') & (n[:, 1] * ca - n[:, 2] * -sa > 0) & (nz + .6 * -(n[:, 1] * -ca + n[:, 2] * sa) < .2)] = 'frill_b'
    c[(c == 'head') & (nz < -.45) & (hf > .42)] = 'palate'; c[(c == 'jaw') & (nz > .45)] = 'tongue'; return c


LEGS = {'hind': (['thigh', 'shin', 'foot', 'toes'], 1), 'fore': (['arm', 'fore', 'hand', 'fingers'], -1)}


def clips(rig, Clip):
    from creature_common import standard
    W = {'hind.L': 0, 'fore.L': .22, 'hind.R': .5, 'fore.R': .72}; R = {'hind.L': 0, 'fore.R': .06, 'hind.R': .5, 'fore.L': .56}
    return standard(rig, Clip, dict(k=.5, q=.75, shut=9, neckw=[1, 1], tail=-2, scap=7,
        idle=dict(T=8, yaw=14, head=-4), graze=dict(T=7, w=[1.4, 1], head=-14, z=.05, bow=7, kneel=.10, sweep=12, fade=1.0),
        walk=dict(v=1.35, T=1.55, phase=W, duty={'hind': .66, 'fore': .65}, lift={'hind': .16, 'fore': .17}, toe={'hind': 32, 'fore': 28}, foot={'hind': 12, 'fore': 26}, width={'hind': .10, 'fore': .04}, bob=.05, nod=1.6, head=-3),
        run=dict(v=6.2, T=.66, phase=R, duty={'hind': .40, 'fore': .39}, lift={'hind': .30, 'fore': .30}, toe={'hind': 45, 'fore': 42}, foot={'hind': 24, 'fore': 40}, width={'hind': .16, 'fore': .08}, bob=.11, bobph=.62, drop=.12, effort=1.7, sway=.6, nod=1.4, neck=3, head=2, tail=5, gape=3, note='a heavy trot, all feet just clear of the ground twice a stride'),
        look=dict(T=6, neck=12, head=14, yaw=18, roll=14, body=2), call=dict(T=3.4, neck=7, head=10, gape=17, body=2, shake=1.0, note='a grunting bellow from 28% to 74%')))


def paint(X):
    from creature_skin import hexc, mix, noise
    from creature_common import hide, finish, mouthpaint, hardpaint
    z, f, d, s = X.z, X.f, X.dorsal, X.s; ca, sa = np.cos(HA), np.sin(HA); hz = (-(f - HP[0]) * sa + (z - HP[1]) * ca) / HS; hf = ((f - HP[0]) * ca + (z - HP[1]) * sa) / HS; c = X.chart
    front = c == 'frill'; back = c == 'frill_b'; hm = np.maximum(smooth(-.05, .15, hf) * np.isin(c, ['neck', 'head', 'jaw', 'palate', 'tongue']), (front | back) * 1.0)
    size = np.where(np.isin(c, ['body', 'tail', 'neck']), .030 + .022 * smooth(-.3, .8, d), .024); size = np.where(hm > .5, .016 + .010 * (front | back), size)
    limb = (np.char.find(c, 'hind') >= 0) | (np.char.find(c, 'fore') >= 0)
    h, crease, dome, r, limb, st, sr = hide(X, size, {'hind': (1.10, .36), 'fore': (.84, .30)}, studs=(.21, .046, smooth(-.35, .3, d) * np.isin(c, ['body', 'tail']) + .6 * limb * (z > .9), .30))
    # the boss and the beak are horn, rough and ridged
    beak = smooth(1.10, 1.18, hf) * hm; bz = np.clip(X.near(*H(0, .92, .22), .30) * 1.5, 0, 1) * smooth(-.02, .12, hz) * hm; h += .010 * bz * X.noise(.035, 3); h = h * (1 - beak) + beak * .0015 * X.noise(.03, 2)
    wv = d + .6 * (X.noise(.55, 4, 1) - .5); col = mix(hexc('8a6e46'), hexc('6d5a3c'), X.noise(.8, 4)); col = mix(col, hexc('41342a')[None], smooth(.10, .75, wv) * .9 * (1 - hm)); col = mix(col, hexc('c2ab7e')[None], (1 - smooth(-.8, -.2, wv)) * (.8 + ((.15) - .8) * limb) * (1 - hm))
    bl = smooth(.55, .63, noise(X.p * [1.1, 2.3, 1.3] + 11, 1)) * smooth(-.25, .3, wv) * (1 - hm) * (1 - limb); col = mix(col, hexc('35291f')[None], .6 * bl); col = mix(col, hexc('a5824f')[None], .28 * st * (sr > .5))
    # face: grey-brown, a pale cheek; the frill carries the display: a dark ringed eye on each side in rust and slate blue
    col = mix(col, mix(hexc('6a5a48'), hexc('57493d'), X.noise(.2, 3)), hm); col = mix(col, hexc('b59a72')[None], .7 * hm * X.near(*H(.27, .30, -.22), .30))
    # rays of rust and cream fanning out from the brow, a slate-blue flush towards the rim, all of it weathered
    fr = front | back; xh = X.x / HS; rr = np.sqrt(xh ** 2 + (hf - .25) ** 2); an = np.arctan2(xh, .25 - hf); wob = .10 * (X.noise(.30, 3) - .5); ray = smooth(.42, .60, noise(np.stack([(an + wob) * 5.2 + 1.3, rr * .9, an * 0], 1) + 41, 1)); fc = mix(hexc('6e3f2a') * np.ones_like(col), hexc('8a5234')[None], X.noise(.15, 3))
    fc = mix(fc, hexc('c39a62')[None], .80 * ray * smooth(.30, .55, rr) * (1 - smooth(1.05, 1.25, rr + wob))); fl = smooth(.62, .85, rr + 2 * wob) * (1 - smooth(.98, 1.18, rr + wob)) * (1 - ray); fc = mix(fc, hexc('3f5a63')[None], .75 * fl); fc = mix(fc, hexc('2c1e19')[None], .7 * smooth(.35, .48, X.noise(.055, 2, 1)) * .35)
    edge = smooth(.86, 1.02, np.sqrt((X.x / HS / .80) ** 2 + (np.minimum(hf + .1, 0) / 1.02) ** 2)); fc = mix(fc, hexc('5a2f22')[None], .7 * edge); fc = np.where(back[:, None], mix(fc, hexc('6a4c36')[None], .8), fc); fm = fr * (1 - smooth(-.10, .12, hf)); col = mix(col, fc, fm)
    col = mix(col, hexc('2b2622')[None], beak); col = mix(col, hexc('4a3d31')[None], .8 * bz); col = mix(col, hexc('1d1916')[None], .7 * X.near(*EYE['c'], .10) * hm)
    col = finish(X, col, r, dome, crease, '8d7550', .28); rough = .76 + .08 * crease - .25 * beak - .1 * bz; col, h, rough = mouthpaint(X, col, h, rough); return hardpaint(X, col, h, rough, '8a4e1c', claw=('5d5040', '2c241c'), hornc=('8d7a5e', '2e2620'))


MATERIAL = 'creatures.Giants'; ATLAS = 'giants'; CELL = (2048, 2048, 1024, 0, 1024, 1024); LOD_M = [28, 85, 260, 1600]
DATA = dict(name='Ringfrill', kind='horned dinosaur (ceratopsid)', what='armoured grazer of the open valley floor', length_m=7.3, height_m=2.9, hip_height_m=2.5, mass_kg=6200, speeds=dict(walk=1.35, run=6.2), herd=dict(min=5, max=22, young=0, spacing_m=7), habitat=['meadow', 'fern prairie', 'river flats'], diet='grazes low plants',
            senses=dict(notice_m=300, look_m=200, wake_m=160, flee_m=60, foot_notice_m=35, foot_flee_m=9), group_speed_variation=.12, turn_radius_m=4, behaviour='Stands its ground: the herd turns to face what worries it, then trots off together. On foot, one that has noticed you lowers its head at 15 m; back off.',
            sounds=[dict(id='step', what='heavy footfalls; a herd at a trot is a rumble', clips=['walk', 'run'], hear_m=150), dict(id='snort', what='a short blow through the nose', clips=['idle', 'look'], hear_m=60), dict(id='call', what='a grunting bellow, two or three pulses', clips=['call'], hear_m=900), dict(id='crop', what='tearing and grinding of plants', clips=['graze'], hear_m=30)])
