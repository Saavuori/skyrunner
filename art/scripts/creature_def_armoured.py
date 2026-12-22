# The armoured one: an ankylosaurid, 6.3 m and 5 tonnes, wider than it is tall. Rows of keeled bone plates, a pair of big
# flat spikes at the shoulder, horns at the back corners of a broad skull, and a stiff tail that ends in a club.
import numpy as np, os
from creature_core import Tube, Ell, P, horn, ball, orient, smooth, normalize, fatten
from creature_paths import BUILD

ID = 'armoured'; VOXEL = .0095; SIZE = 1.9
HP = np.array([1.86, 1.03]); HA = np.radians(-16)


def H(x, f, z): c, s = np.cos(HA), np.sin(HA); return (x, HP[0] + f * c - z * s, HP[1] + f * s + z * c)


J = {'root': (None, 0, 0, 0), 'hips': ('root', 0, -.95, 1.30), 'spine1': ('hips', 0, -.4, 1.30), 'spine2': ('spine1', 0, .2, 1.26), 'chest': ('spine2', 0, .75, 1.2), 'breath': ('spine2', 0, .1, 1.05),
     'neck1': ('chest', 0, 1.25, 1.10), 'neck2': ('neck1', 0, 1.58, 1.06), 'head': ('neck2',) + H(0, 0, 0), 'jaw': ('head',) + H(0, .10, -.12),
     'tail1': ('hips', 0, -1.45, 1.20), 'tail2': ('tail1', 0, -2.0, 1.02), 'tail3': ('tail2', 0, -2.6, .86), 'tail4': ('tail3', 0, -3.2, .76),
     'thigh.L': ('hips', .52, -.92, 1.12), 'shin.L': ('thigh.L', .68, -.62, .68), 'foot.L': ('shin.L', .62, -.86, .28), 'toes.L': ('foot.L', .62, -.72, .08),
     'scap.L': ('chest', .48, .60, 1.15), 'arm.L': ('scap.L', .60, .90, .86), 'fore.L': ('arm.L', .76, .66, .54), 'hand.L': ('fore.L', .67, .78, .22), 'fingers.L': ('hand.L', .67, .83, .07)}
TIP = {'head': H(0, .70, -.05), 'jaw': H(0, .62, -.20), 'tail4': (0, -3.95, .72), 'toes.L': (.62, -.46, 0), 'fingers.L': (.67, 1.06, 0), 'breath': (0, .1, .75)}
PARTS = [
    Tube('axis', [(0, -3.75, .72, .085, .075, .085), (0, -3.2, .76, .105, .095, .105), (0, -2.6, .86, .15, .14, .155), (0, -2.0, 1.02, .28, .23, .27), (0, -1.45, 1.16, .52, .34, .44, 2.2), (0, -.95, 1.20, .82, .42, .60, 2.35), (0, -.4, 1.20, 1.02, .46, .70, 2.4), (0, .2, 1.16, 1.06, .46, .72, 2.4),
                  (0, .72, 1.10, .92, .44, .64, 2.35), (0, 1.12, 1.06, .66, .37, .48, 2.2), (0, 1.45, 1.04, .44, .30, .34), (0, 1.75, 1.03, .33, .24, .25), (0, 1.98, .99, .26, .19, .20)],
         k=.16, n=180, soft=.14, bones=['tail4', 'tail3', 'tail2', 'tail1', 'hips', 'spine1', 'spine2', 'chest', 'neck1', 'neck2'], sections=[('tail', (0, -1.6, 1.15)), ('body', (0, 1.2, 1.06)), ('neck', None)]),
    Ell('club', (.17, -3.72, .73), (.21, .25, .145), yaw=-12, k=.09, group='tail', bone='tail4', soft=.06), Ell('clubtip', (0, -3.90, .72), (.13, .15, .11), k=.09, group='tail', bone='tail4', soft=.06),
    Tube('thigh', [(.42, -.95, 1.30, .22, .32, .34), (.60, -.90, 1.06, .24, .33, .33), (.69, -.76, .84, .20, .24, .25), (.69, -.64, .66, .145, .16, .17)], k=.16, bones=['thigh.L'], n=36, soft=.09, group='hind'),
    Tube('shin', [(.69, -.64, .70, .135, .15, .16), (.665, -.72, .52, .12, .125, .145), (.63, -.84, .30, .105, .11, .115)], k=.08, bones=['shin.L'], n=24, soft=.06, group='hind'),
    Tube('foot', [(.625, -.85, .33, .084, .088, .088), (.62, -.81, .18, .125, .15, .12), (.62, -.77, .08, .15, .215, .14), (.62, -.76, .035, .155, .225, .145, 2.4)], k=.07, bones=['foot.L', 'toes.L'], n=20, soft=.045, group='hind', cap=.22), Ell('knee', (.71, -.54, .69), (.07, .07, .09), k=.08, group='hind'),
    Tube('shoulder', [(.50, .55, 1.28, .16, .22, .22), (.60, .78, 1.02, .21, .26, .27), (.65, .88, .84, .19, .22, .22), (.72, .78, .68, .15, .165, .17)], k=.16, bones=['scap.L', 'arm.L'], n=28, soft=.09, group='fore'),
    Tube('arm', [(.64, .90, .85, .16, .18, .18), (.73, .78, .68, .145, .155, .165), (.77, .66, .52, .12, .125, .14)], k=.1, bones=['arm.L'], n=24, soft=.06, group='fore'),
    Tube('fore', [(.77, .665, .56, .12, .125, .13), (.735, .70, .42, .105, .11, .115), (.68, .77, .24, .09, .10, .095)], k=.08, bones=['fore.L'], n=24, soft=.055, group='fore'),
    Tube('hand', [(.675, .775, .28, .07, .075, .073), (.67, .80, .15, .105, .125, .10), (.67, .82, .07, .125, .165, .11), (.67, .825, .03, .13, .175, .115, 2.4)], k=.06, bones=['hand.L', 'fingers.L'], n=20, soft=.045, group='fore', cap=.22), Ell('pec', (.26, 1.0, .78), (.28, .24, .20), k=.18, group='body'),
    Tube('skull', [H(0, -.10, -.0) + (.24, .17, .17), H(0, .08, .02) + (.285, .17, .16, 2.4), H(0, .28, .01) + (.285, .155, .15, 2.6), H(0, .46, -.02) + (.225, .135, .125, 2.6), H(0, .60, -.05) + (.15, .10, .075, 2.4), H(0, .69, -.08) + (.10, .06, .05, 2.3)], k=.06, bones=['head'], n=50, soft=.04, group='head'),
    Ell('brow', H(.20, .27, .115), (.09, .11, .045), roll=-12, k=.05, group='head'), Ell('socket', H(.268, .29, .035), (.04, .044, .034), k=.02, sub=True, group='head'), Ell('nostril', H(.085, .625, .0), (.026, .035, .022), yaw=25, k=.02, sub=True, group='head'), Ell('cheek', H(.20, .10, -.10), (.08, .14, .09), k=.07, group='head', bone='head'),
    Tube('jaw', [H(0, .02, -.155) + (.20, .05, .075), H(0, .22, -.185) + (.205, .075, .075, 2.3), H(0, .42, -.195) + (.17, .055, .062, 2.4), H(0, .565, -.20) + (.105, .034, .038, 2.4)], k=.018, bones=['jaw'], n=36, soft=.015, group='jaw'), Ell('throat', H(0, -.02, -.13), (.20, .20, .09), pitch=14, k=.09, group='head', bone='head')]
EYE = dict(c=H(.232, .29, .036), r=.031); LOOK = (1, -.35, .05); MOUTH_BACK = H(0, .30, -.14)
fatten(PARTS, {'hind': 1.12, 'fore': 1.14})

# the armour: (x, f) of each plate, its half length, half width, height and the way it leans out; rays find the skin under it
PLATES = []
for _f in np.arange(-1.35, 1.16, .33):
    w = np.interp(_f, [-1.45, -.95, -.4, .2, .72, 1.12], [.50, .80, 1.0, 1.04, .90, .64])
    for i, (u, s) in enumerate(((.16, .100), (.47, .118), (.76, .112))): PLATES.append(dict(o=(u * w, _f + .1 * (i % 2), 3.0), d=(0, 0, -1), l=s * 1.25, w=s, h=s * .72, lean=0, bone=None))
    PLATES.append(dict(o=(3, _f + .05, 1.17), d=(-1, 0, 0), l=.17, w=.10, h=.20 if _f < .6 else .30, lean=1, bone=None))
for _f, s in ((-1.72, .10), (-2.0, .088), (-2.28, .076), (-2.55, .066)): PLATES += [dict(o=(.11, _f, 3), d=(0, 0, -1), l=s * 1.2, w=s * .8, h=s * .75, lean=0, bone=None), dict(o=(3, _f, np.interp(_f, [-2.6, -1.45], [.88, 1.16])), d=(-1, 0, 0), l=s * 1.4, w=s * .7, h=s * 1.7, lean=1, bone=None)]
for _f, a in ((1.42, .30), (1.42, .75), (1.66, .32), (1.66, .80)): PLATES.append(dict(o=(2.5 * np.sin(a * 1.4), _f, 1.05 + 2.5 * np.cos(a * 1.4)), d=(-np.sin(a * 1.4), 0, -np.cos(a * 1.4)), l=.085, w=.085, h=.075, lean=0, bone=None))
RAYS = [(P(*q['o']), P(*q['d'])) for q in PLATES]


def plate(p, n, l, w, h, lean, seg, ridge):
    """A keeled plate: an oval foot sunk in the skin, a ridge rising towards the tail."""
    b = np.array([0, 1.0, 0]); b = normalize(b - n * (b @ n)); s = np.cross(b, n); V = [p + s * w * np.cos(a) + b * l * np.sin(a) - n * .02 for a in 2 * np.pi * np.arange(seg) / seg]; F = []; t = [0.0] * seg
    up = n * h + b * h * (.55 if not lean else .8); 
    if ridge: V += [p + (s * w * np.cos(a) + b * l * np.sin(a)) * .62 + up * .52 for a in 2 * np.pi * np.arange(seg) / seg]; t += [.5] * seg; F += [(j, (j + 1) % seg, (j + 1) % seg + seg, j + seg) for j in range(seg)]
    V.append(p + up); t.append(1.0); o = seg if ridge else 0; F += [(o + j, o + (j + 1) % seg, len(V) - 1) for j in range(seg)]; V = np.array(V); return V, orient(V, F), np.array(t)


def hard(lod):
    out = []; z = np.load(os.path.join(BUILD, ID + '_spots.npz')); seg = [8, 6, 4, 0][lod]
    if lod < 3: v, f, t = ball(EYE['c'], EYE['r'], *[(10, 6), (6, 4), (4, 3)][lod]); out.append(('eye', 'eye', 'head', v, f, t))
    if lod < 3:
        for i, q in enumerate(PLATES):
            if lod == 2 and (not q['lean'] or q['h'] < .15): continue
            v, f, t = plate(z['p'][i], z['n'][i], q['l'], q['w'], q['h'], q['lean'], seg, lod == 0); y = -z['p'][i][1]
            bn = 'tail4' if y < -3.2 else 'tail3' if y < -2.6 else 'tail2' if y < -2.0 else 'tail1' if y < -1.45 else 'hips' if y < -.6 else 'spine1' if y < .0 else 'spine2' if y < .6 else 'chest' if y < 1.3 else 'neck1' if y < 1.56 else 'neck2'
            out.append((f'plate{i}', 'horn', bn, v, f, t))
    v, f, t = horn([(.78, .86, 1.14), (.98, .90, 1.18), (1.20, .84, 1.20), (1.38, .68, 1.18)], [.15, .125, .075, 0], max(seg, 3), [5, 3, 1, 1][lod], axis=(0, 0, 1), flat=.55); out.append(('spike', 'horn', 'scap.L', v, orient(v, f), t))
    if lod < 3:
        for nm, a, b, r in (('hornb', H(.20, -.02, .10), H(.37, -.20, .19), .075), ('hornc', H(.22, .02, -.10), H(.375, -.08, -.15), .062)):
            v, f, t = horn([a, tuple((np.array(a) + b) / 2 + np.array([.02, .01, 0])), b], [r, r * .72, 0], seg, [3, 2, 1][lod]); out.append((nm, 'horn', 'head', v, orient(v, f), t))
    if lod < 2:
        for nm, pts, bn, xc in (('hoof', ((.52, -.575), (.60, -.54), (.69, -.555)), 'toes.L', .62), ('nail', ((.585, .965), (.65, .995), (.72, .985), (.775, .94)), 'fingers.L', .67)):
            for i, (x, f0) in enumerate(pts): xo = (x - xc) * .5; v, f, t = horn([(x, f0 - .05, .06), (x + xo * .5, f0 + .015, .045), (x + xo, f0 + .06, .015)], [.042, .037, .01], [6, 4][lod], [2, 1][lod], tip=False); out.append((f'{nm}{i}', 'claw', bn, v, orient(v, f), t))
    return out


TRIS = (8200, 2000, 500, 130); REGION = (1024, 1024); DENSITY = {'head': 1.6, 'jaw': 1.2, 'palate': .7, 'tongue': .7, 'eye+': 2.4, 'eye-': .4, 'sole': .5, 'in_hind': .7, 'in_fore': .7, 'spike': .9, **{f'plate{i}': .82 for i in range(60)}}
BREATH = ((0, .1, 1.1), (1.2, 1.0, .75), .7)


def importance(V):
    f, z = -V[:, 1], V[:, 2]; w = np.full(len(V), .34); w[z < .36] = .52; w[f < -2.3] = .5; w[f > 1.3] = .6; w[f > 1.88] = .88; return w


def chart_rules(c, p, n):
    c = c.copy(); f, z = -p[:, 1], p[:, 2]; ca, sa = np.cos(HA), np.sin(HA); hf = (f - HP[0]) * ca + (z - HP[1]) * sa; nz = n[:, 1] * sa + n[:, 2] * ca
    for g, (zs, xs) in (('hind', ([0, .28, .68, 1.1], [.62, .62, .69, .62])), ('fore', ([0, .24, .54, .9], [.67, .67, .77, .67]))):
        k = c == g; xm = np.interp(z, zs, xs); c[k & (n[:, 0] < -.05) & (p[:, 0] < xm + .05)] = 'in_' + g; c[k & (n[:, 0] < .2) & (p[:, 0] < xm - .03)] = 'in_' + g
    c[(c == 'body') & (n[:, 2] < -.35)] = 'under'; c[(z < .03) & (n[:, 2] < -.7)] = 'sole'; c[(c == 'head') & (nz < -.45) & (hf > .22)] = 'palate'; c[(c == 'jaw') & (nz > .45)] = 'tongue'; return c


LEGS = {'hind': (['thigh', 'shin', 'foot', 'toes'], 1), 'fore': (['arm', 'fore', 'hand', 'fingers'], -1)}


def clips(rig, Clip):
    from creature_common import standard
    W = {'hind.L': 0, 'fore.L': .23, 'hind.R': .5, 'fore.R': .73}; R = {'hind.L': 0, 'fore.L': .30, 'hind.R': .5, 'fore.R': .80}
    return standard(rig, Clip, dict(k=.36, q=.72, shut=9, neckw=[1, 1], tail=2, scap=7, tailsway=4.5,
        idle=dict(T=9, yaw=14, head=-2, tail=5), graze=dict(T=7, w=[1.2, 1], head=2, z=.05, bow=5, kneel=.06, sweep=14, fade=.8, tail=5),
        walk=dict(v=.95, T=1.35, phase=W, duty={'hind': .68, 'fore': .67}, lift={'hind': .11, 'fore': .11}, toe={'hind': 30, 'fore': 26}, foot={'hind': 12, 'fore': 24}, width={'hind': .10, 'fore': .05}, bob=.05, sway=1.5, nod=1.4),
        run=dict(v=2.7, T=.62, phase=R, duty={'hind': .52, 'fore': .52}, lift={'hind': .17, 'fore': .17}, toe={'hind': 38, 'fore': 34}, foot={'hind': 20, 'fore': 34}, width={'hind': .13, 'fore': .07}, bob=.10, effort=1.7, sway=1.0, nod=1.4, tail=-6, neck=2, head=-4, gape=3, note='a bustling amble, the club held clear of the ground'),
        look=dict(T=6, neck=15, head=14, yaw=16, roll=14, body=1), call=dict(T=3, neck=8, head=12, gape=16, body=1, shake=.8, note='a hoarse, creaking bark from 28% to 74%')))


def paint(X):
    from creature_skin import hexc, mix, noise
    from creature_common import hide, finish, mouthpaint, hardpaint
    z, f, d, s = X.z, X.f, X.dorsal, X.s; ca, sa = np.cos(HA), np.sin(HA); hz = -(f - HP[0]) * sa + (z - HP[1]) * ca; hf = (f - HP[0]) * ca + (z - HP[1]) * sa; c = X.chart; hm = smooth(-.12, .02, hf) * np.isin(c, ['neck', 'head', 'jaw', 'palate', 'tongue'])
    size = np.where(np.isin(c, ['body', 'tail', 'neck']), .026 + .016 * smooth(-.2, .6, d), .021); size = np.where(hm > .5, .040, size)
    limb = (np.char.find(c, 'hind') >= 0) | (np.char.find(c, 'fore') >= 0)
    h, crease, dome, r, limb, st, sr = hide(X, size, {'hind': (.66, .27), 'fore': (.54, .23)}, rel=.10, studs=(.105, .034, smooth(-.15, .25, d) * np.isin(c, ['body', 'tail', 'neck']) + .5 * limb * (z > .5), .42))
    wv = d + .55 * (X.noise(.4, 4, 1) - .5); col = mix(hexc('7b6148'), hexc('5f4d3c'), X.noise(.6, 4)); col = mix(col, hexc('4a2f26')[None], smooth(.0, .6, wv) * .85); col = mix(col, hexc('bfa67a')[None], (1 - smooth(-.6, -.1, wv)) * (.85 + ((.2) - .85) * limb))
    band = smooth(.53, .60, noise(np.stack([s / .36, X.p[:, 0] * .5, z * 0], 1) + 8, 1)) * smooth(-.1, .3, wv) * (1 - hm) * np.isin(c, ['body', 'tail']); col = mix(col, hexc('b08950')[None], .62 * band); col = mix(col, hexc('d0b283')[None], .6 * st * smooth(-.1, .4, d))
    club = 1 - smooth(-3.62, -3.42, f); col = mix(col, hexc('3b302a')[None], .8 * club); h += .012 * club * X.noise(.07, 3)
    col = mix(col, mix(hexc('6b5442'), hexc('8c7354'), r), .85 * hm); beak = hm * smooth(.56, .62, hf); col = mix(col, hexc('2c2621')[None], beak); col = mix(col, hexc('1c1815')[None], .7 * X.near(*EYE['c'], .075) * hm)
    col = finish(X, col, r, dome, crease, '8a7350', .26); rough = .78 + .08 * crease - .2 * beak; col, h, rough = mouthpaint(X, col, h, rough); return hardpaint(X, col, h, rough, 'a05a20', claw=('5a4d3e', '2a231c'), hornc=('6d5a45', 'c8b48c'))


MATERIAL = 'creatures.Grazers'; ATLAS = 'grazers'; CELL = (2048, 2048, 0, 0, 1024, 1024); LOD_M = [22, 70, 210, 1200]
DATA = dict(name='Stonebow', kind='armoured dinosaur (ankylosaurid)', what='the slow tank of the forest edge', length_m=6.2, height_m=1.75, hip_height_m=1.6, mass_kg=5000, speeds=dict(walk=.95, run=2.7), herd=dict(min=1, max=4, young=0, spacing_m=9), habitat=['forest edge', 'fern prairie', 'tar pools'], diet='grazes ferns and low shrubs',
            senses=dict(notice_m=180, look_m=120, wake_m=90, flee_m=35, foot_notice_m=20, foot_flee_m=5), group_speed_variation=.08, turn_radius_m=3, behaviour='Hunkers rather than runs. Walk up behind it and the club swings.',
            sounds=[dict(id='step', what='short heavy footfalls, plates creaking', clips=['walk', 'run'], hear_m=80), dict(id='call', what='a hoarse creaking bark', clips=['call'], hear_m=500), dict(id='crop', what='rooting and chewing', clips=['graze'], hear_m=25)])
