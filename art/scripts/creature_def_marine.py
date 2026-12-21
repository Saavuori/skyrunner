# The one in the water: an elasmosaur, 11.8 m and about 5 tonnes: a small head on five metres of neck, a flat broad body, four
# long flippers that fly it through the water, a short tail with a low fin. Smooth skin, dark above and pale below. The
# origin is at the water's surface; the back lies just under it at rest.
import numpy as np
from creature_core import Tube, Ell, P, horn, ball, orient, smooth

ID = 'marine'; VOXEL = .0125; SIZE = 2.4
Z = -.46; HP = np.array([6.52, -.26]); HA = np.radians(-3)


def H(x, f, z): c, s = np.cos(HA), np.sin(HA); return (x, HP[0] + f * c - z * s, HP[1] + f * s + z * c)


J = {'root': (None, 0, 0, 0), 'hips': ('root', 0, -.7, Z), 'spine1': ('hips', 0, .0, Z), 'chest': ('spine1', 0, .75, Z + .02), 'breath': ('spine1', 0, .1, Z),
     **{f'neck{i + 1}': (f'neck{i}' if i else 'chest', 0, f, z) for i, (f, z) in enumerate(((1.45, Z + .06), (2.1, Z + .10), (2.8, Z + .13), (3.5, Z + .16), (4.25, Z + .18), (5.0, Z + .19), (5.8, Z + .20)))},
     'head': ('neck7',) + H(0, 0, 0), 'jaw': ('head',) + H(0, .06, -.055), 'tail1': ('hips', 0, -1.5, Z), 'tail2': ('tail1', 0, -2.3, Z), 'tail3': ('tail2', 0, -3.1, Z), 'tail4': ('tail3', 0, -3.8, Z),
     'ffl1.L': ('chest', .52, .95, Z - .20), 'ffl2.L': ('ffl1.L', 1.12, .74, Z - .27), 'ffl3.L': ('ffl2.L', 1.70, .42, Z - .32), 'hfl1.L': ('hips', .48, -1.0, Z - .18), 'hfl2.L': ('hfl1.L', 1.02, -1.22, Z - .25), 'hfl3.L': ('hfl2.L', 1.54, -1.54, Z - .29)}
TIP = {'head': H(0, .52, -.01), 'jaw': H(0, .48, -.075), 'tail4': (0, -4.6, Z), 'ffl3.L': (2.28, -.02, Z - .34), 'hfl3.L': (2.04, -1.92, Z - .31), 'breath': (0, .1, Z - .5)}
PARTS = [
    Tube('axis', [(0, -4.6, Z, .015, .025, .025), (0, -3.8, Z, .06, .085, .085), (0, -3.1, Z, .13, .15, .16), (0, -2.3, Z, .28, .25, .29), (0, -1.5, Z, .54, .37, .46), (0, -.7, Z, .76, .44, .58, 2.15), (0, .0, Z, .84, .46, .62, 2.2), (0, .65, Z + .01, .76, .43, .56, 2.1), (0, 1.2, Z + .04, .53, .37, .44), (0, 1.65, Z + .075, .355, .30, .34),
                  (0, 2.1, Z + .10, .27, .245, .27), (0, 2.8, Z + .13, .215, .205, .22), (0, 3.5, Z + .16, .185, .18, .19), (0, 4.25, Z + .18, .163, .16, .168), (0, 5.0, Z + .19, .145, .143, .15), (0, 5.8, Z + .20, .128, .125, .13), (0, 6.4, Z + .20, .112, .105, .11), (0, 6.6, Z + .20, .095, .09, .095)],
         k=.16, n=260, soft=.15, bones=['tail4', 'tail3', 'tail2', 'tail1', 'hips', 'spine1', 'chest'] + [f'neck{i}' for i in range(1, 8)], sections=[('tail', (0, -1.9, Z)), ('body', (0, 1.4, Z + .05)), ('neck', None)]),
    Tube('fin', [(0, -2.4, Z + .22, .03, .05, .1), (0, -3.1, Z + .15, .03, .11, .1), (0, -3.75, Z + .09, .024, .19, .1), (0, -4.25, Z + .05, .018, .15, .1), (0, -4.62, Z + .01, .01, .05, .05)], k=.07, n=50, group='tail', skin=False),
    Tube('ffl', [(.36, .98, Z - .17, .30, .16, .16), (.60, .93, Z - .21, .27, .105, .105), (1.12, .72, Z - .27, .27, .062, .062, 2.2), (1.70, .40, Z - .32, .20, .036, .036, 2.2), (2.10, .12, Z - .335, .12, .02, .02, 2.1), (2.28, -.03, Z - .34, .05, .01, .01)], k=.16, axis=(0, -1, 0), bones=['chest', 'ffl1.L', 'ffl2.L', 'ffl3.L'], n=60, soft=.08, group='ffl', cap=1.5),
    Tube('hfl', [(.34, -.98, Z - .15, .28, .15, .15), (.56, -1.03, Z - .19, .25, .095, .095), (1.02, -1.23, Z - .25, .25, .057, .057, 2.2), (1.54, -1.55, Z - .29, .18, .034, .034, 2.2), (1.88, -1.80, Z - .305, .11, .019, .019, 2.1), (2.04, -1.93, Z - .31, .045, .01, .01)], k=.16, axis=(0, -1, 0), bones=['hips', 'hfl1.L', 'hfl2.L', 'hfl3.L'], n=60, soft=.08, group='hfl', cap=1.5),
    Tube('skull', [H(0, -.08, .0) + (.095, .085, .09), H(0, .05, .005) + (.105, .085, .08), H(0, .17, .005) + (.092, .078, .066), H(0, .31, -.003) + (.070, .058, .052), H(0, .44, -.012) + (.052, .038, .038), H(0, .52, -.018) + (.030, .02, .022)], k=.045, bones=['head'], n=50, soft=.03, group='head'),
    Ell('brow', H(.058, .19, .066), (.018, .045, .012), k=.02, group='head'), Ell('socket', H(.083, .195, .042), (.018, .025, .021), k=.012, sub=True, group='head'), Ell('nostril', H(.036, .33, .05), (.008, .016, .008), k=.008, sub=True, group='head'),
    Tube('jaw', [H(0, .0, -.085) + (.085, .032, .045), H(0, .15, -.097) + (.082, .032, .036), H(0, .30, -.10) + (.064, .026, .03), H(0, .43, -.102) + (.045, .02, .024), H(0, .50, -.10) + (.024, .012, .014)], k=.012, bones=['jaw'], n=40, soft=.012, group='jaw'), Ell('throat', H(0, -.04, -.06), (.085, .14, .06), pitch=10, k=.06, group='head', bone='head')]
EYE = dict(c=H(.0655, .195, .041), r=.0225); LOOK = (1, -.4, .45); MOUTH_BACK = H(0, .13, -.06)


def hard(lod):
    out = []
    if lod < 3: v, f, t = ball(EYE['c'], EYE['r'], *[(10, 6), (6, 4), (4, 3)][lod]); out.append(('eye', 'eye', 'head', v, f, t))
    if lod < 2:
        n = [11, 5][lod]
        for i in range(n):      # needle teeth that mesh outside the lips
            u = (i + .4) / n; f0 = .505 - .36 * u; x = np.interp(f0, [.14, .31, .44, .51], [.082, .062, .045, .026]); L = .052 * (1 - .45 * u) * (1 if i % 2 else .72)
            v, f, t = horn([H(x, f0, -.044), H(x * 1.13, f0 + .012, -.044 - L * .5), H(x * 1.13, f0 + .016, -.044 - L)], [.0062, .0045, 0], 4, [2, 1][lod]); out.append((f'tu{i}', 'tooth', 'head', v, orient(v, f), t)); f0 -= .012
            v, f, t = horn([H(x * .95, f0, -.080), H(x * 1.12, f0 + .012, -.080 + L * .5), H(x * 1.12, f0 + .016, -.080 + L * .95)], [.006, .0045, 0], 4, [2, 1][lod]); out.append((f'tl{i}', 'tooth', 'jaw', v, orient(v, f), t))
    return out


TRIS = (7400, 1900, 480, 120); REGION = (2048, 1024); DENSITY = {'head': 2.6, 'jaw': 2.0, 'palate': 1.0, 'tongue': 1.0, 'eye+': 3.5, 'eye-': .5, 'under': .8, 'in_ffl': .7, 'in_hfl': .7}
BREATH = ((0, .15, Z), (.95, 1.1, .75), .7)


def importance(V):
    f = -V[:, 1]; w = np.full(len(V), .32); w[f > 1.6] = .42; w[f > 6.35] = .92; w[V[:, 0] > .95] = .5; w[f < -2.6] = .42; return w


def chart_rules(c, p, n):
    c = c.copy(); f, z = -p[:, 1], p[:, 2]; ca, sa = np.cos(HA), np.sin(HA); hf = (f - HP[0]) * ca + (z - HP[1]) * sa; nz = n[:, 1] * sa + n[:, 2] * ca
    for g in ('ffl', 'hfl'): c[(c == g) & (n[:, 2] < 0)] = 'in_' + g
    c[(c == 'body') & (n[:, 2] < -.35)] = 'under'; c[(c == 'head') & (nz < -.45) & (hf > .13)] = 'palate'; c[(c == 'jaw') & (nz > .45)] = 'tongue'; return c


NECK = [f'neck{i}' for i in range(1, 8)]; TAIL = ['tail1', 'tail2', 'tail3', 'tail4']


def stroke(c, amp, k=1, ph=0.0, hind=.42):
    """Underwater flight: all four flippers beat up and down, the hind pair later, each blade twisting into its stroke."""
    for g, lag, a in (('ffl', 0, 1), ('hfl', hind, .85)):
        for s, sg in (('L', 1), ('R', -1)):
            for i, (r, tw) in enumerate(((24, 16), (9, 9), (12, 5))): c.add(f'{g}{i + 1}.{s}', roll=sg * amp * a * r * np.cos(2 * np.pi * (k * c.u + ph - lag - .07 * i)), pitch=amp * a * tw * np.sin(2 * np.pi * (k * c.u + ph - lag - .03 * i)))


def clips(rig, Clip):
    from creature_rig import curve, TAU
    out = []; SH = 8.0
    def common(c): c.add('jaw', SH)
    # cruising below the surface: the game sets the depth
    c = Clip(rig, 'swim', 3.2, 24, speed=1.9, fade=1.0, note='level under water: put the instance 1.5 m or more below the surface'); common(c); stroke(c, 1.0); c.move('hips', z=.06 * c.sin(1, .02), f=.05 * c.sin(1, .3)); c.add('hips', pitch=1.6 * c.sin(1, .25)); c.chain(NECK, amp_yaw=1.1, amp_pitch=.35, lag=.07, ph=.1); c.add('head', yaw=2 * c.sin(1, .4), pitch=-1.2 * c.sin(1, .2)); c.chain(TAIL, amp_yaw=2.6, lag=.10); out.append(c.solve())
    c = Clip(rig, 'run', 1.5, 30, speed=4.6, fade=.6, note='fleeing or hunting under water'); common(c); stroke(c, 1.45); c.move('hips', z=.09 * c.sin(1, .02), f=.09 * c.sin(1, .3)); c.add('hips', pitch=2.4 * c.sin(1, .25)); c.chain(NECK, amp_yaw=.6, amp_pitch=.4, lag=.06, ph=.1); c.chain(TAIL, amp_yaw=3.4, lag=.11); out.append(c.solve())
    # at the surface: back awash, neck up in a long S, sculling, breathing out in a puff once
    up = [2.2, 2.4, 1.8, .8, -.4, -1.5, -1.9]
    def raised(c, a=1.0, deg=17):
        w = np.array(up); 
        for b, q in zip(NECK, w): c.add(b, pitch=a * q * deg / 2.0 * .62)
        c.add('head', pitch=a * -20)
    c = Clip(rig, 'idle', 8, 15, speed=.35, fade=1.5, note='at the surface: the back awash, the head about 2 m up; blow a puff of spray at 10%'); common(c); raised(c); c.breathe(.05, 1); stroke(c, .42, 2); c.move('hips', z=.05 + .06 * c.sin(1) + .02 * c.sin(3, .2)); c.add('hips', pitch=1.6 + 1.0 * c.sin(1, .2), roll=1.8 * c.sin(1, .4)); c.chain(NECK, yaw=17 * c.sin(1, .1), pitch=2.5 * c.sin(2, .1)); c.add('head', yaw=11 * c.sin(1, .22), pitch=3 * c.sin(2, .3), roll=3 * c.sin(1)); c.chain(TAIL, amp_yaw=2.2, lag=.1); out.append(c.solve())
    # coming up: from 4 m down to the idle pose
    c = Clip(rig, 'surface', 5, 24, loop=False, speed=1.2, fade=.8, note='one-shot: starts in the swim pose 4 m down (the depth is in the clip) and ends in idle; the head breaks the surface at about 45%, the back at 80%: splash there'); u = c.u / c.u[-1]; common(c); e = lambda a, b: np.clip((u - a) / (b - a), 0, 1) ** 2 * (3 - 2 * np.clip((u - a) / (b - a), 0, 1)); raised(c, e(.42, .95)); stroke(c, 1.1 * (1 - .62 * e(.6, 1)), 2)
    c.move('hips', z=-4 * (1 - e(0, .88)) + .05 * e(.8, 1) + .10 * np.sin(np.pi * e(.72, 1))); c.add('hips', pitch=27 * np.sin(np.pi * np.clip(u / .86, 0, 1)) ** 1.1 + 1.6 * e(.8, 1)); c.chain(NECK, pitch=-12 * np.sin(np.pi * np.clip((u - .35) / .6, 0, 1)) + 10 * np.sin(np.pi * np.clip(u / .5, 0, 1))); c.chain(TAIL, pitch=-8 * np.sin(np.pi * np.clip(u / .8, 0, 1)), amp_yaw=2, lag=.1); c.s[:, rig.ix['breath']] = 1 + .05 * e(.5, .9); out.append(c.solve())
    # going down: the neck lies forward and under, the back rolls over, the hind flippers last
    c = Clip(rig, 'dive', 4.5, 24, loop=False, speed=1.6, fade=.8, note='one-shot: starts in idle, ends in the swim pose 4 m down (the depth is in the clip); the head goes under at about 25%, the body is gone by 65%'); u = c.u / c.u[-1]; common(c); raised(c, 1 - e(.0, .34)); stroke(c, .42 + .8 * e(.2, .6), 2)
    c.move('hips', z=.05 * (1 - e(0, .2)) + .10 * np.sin(np.pi * e(0, .4)) - 4 * e(.22, 1)); c.add('hips', pitch=1.6 * (1 - e(0, .2)) - 33 * np.sin(np.pi * np.clip((u - .14) / .82, 0, 1)) ** 1.1); c.chain(NECK, pitch=-34 * np.sin(np.pi * np.clip((u - .05) / .7, 0, 1)), w=[1.6, 1.4, 1.2, 1, .8, .6, .4]); c.chain(TAIL, pitch=9 * np.sin(np.pi * np.clip((u - .2) / .7, 0, 1)), amp_yaw=2, lag=.1); out.append(c.solve())
    # watching an aircraft go over
    c = Clip(rig, 'look', 6, 15, speed=.2, fade=1.2, note='at the surface'); common(c); raised(c, 1.18); c.breathe(.05, 1); stroke(c, .38, 2); c.move('hips', z=.05 + .05 * c.sin(1)); c.add('hips', pitch=3 + .8 * c.sin(1, .2), roll=1.4 * c.sin(1, .4)); c.chain(NECK, yaw=24 + 14 * c.sin(1, .05), pitch=4 + 2 * c.sin(1, .3)); c.add('head', pitch=15 + 3 * c.sin(1, .2), roll=-20 + 4 * c.sin(1, .1), yaw=10 + 6 * c.sin(1, .15)); c.chain(TAIL, amp_yaw=2, lag=.1); out.append(c.solve())
    c = Clip(rig, 'call', 4.5, 24, loop=False, speed=.2, fade=.8, note='at the surface; starts and ends in idle; a moan from 28% to 72%'); u = c.u; g = curve([(0, 0), (.22, 1), (.7, 1), (.94, 0)], u); o = curve([(0, 0), (.22, 0), (.32, 1), (.64, .8), (.76, 0)], u); c.add('jaw', pitch=SH - 26 * o); raised(c, 1 + .12 * g); c.s[:, rig.ix['breath']] = 1 + .07 * g; stroke(c, .42, 2); c.move('hips', z=.05 + .05 * c.sin(1)); c.add('hips', pitch=1.6 + 1.5 * g); c.add('head', pitch=20 * g + .8 * o * np.sin(TAU * 18 * u)); c.chain(TAIL, amp_yaw=2, lag=.1); out.append(c.solve())
    return out


def paint(X):
    from creature_skin import hexc, mix, noise
    from creature_common import mouthpaint, hardpaint
    z, f, x, d, s = X.z, X.f, X.x, X.dorsal, X.s; ca, sa = np.cos(HA), np.sin(HA); hz = -(f - HP[0]) * sa + (z - HP[1]) * ca; hf = (f - HP[0]) * ca + (z - HP[1]) * sa; c = X.chart; one = np.ones((len(f), 3)); hm = smooth(-.10, .02, hf); fl = np.isin(c, ['ffl', 'in_ffl', 'hfl', 'in_hfl'])
    # smooth, taut skin: very fine scales, long shallow folds at the flippers' roots and round the neck
    dome, r, e = X.scales(np.where(hm > .5, .008, .013)); near = np.clip(X.near(.50, .95, Z - .2, .75) + X.near(.46, -1.0, Z - .18, .75), 0, 1); fo = X.folds(np.where(fl, x, f), .13, 6, 3) * near; ring = X.folds(s, .15, 9, 3.4) * (c == 'neck') * (.25 + .75 * (d < .1)) * (1 - hm); scar = np.clip((ridge(X) - .90) / .05, 0, 1) * (d > -.3) * (1 - hm); h = .0008 * dome - .010 * fo - .005 * ring - .0018 * scar + .012 * (X.noise(.7, 3) - .5) * (1 - hm)
    up = np.where(fl, np.where(X.n[:, 2] > 0, .55, -.6), d) + .5 * (X.noise(.5, 4, 1) - .5); col = mix(hexc('46606a') * one, hexc('56727a')[None], X.noise(.8, 4)); col = mix(col, hexc('1c2b33')[None], smooth(-.05, .5, up) * .93); col = mix(col, hexc('dcd9c6')[None], (1 - smooth(-.50, -.10, up)) * .95)
    sp = smooth(.60, .68, X.noise(.17, 3, 1, o=20)) * smooth(.0, .35, up); col = mix(col, hexc('6f8d8e')[None], .60 * sp); bar = smooth(.50, .57, noise(np.stack([s / .30, s * 0, s * 0], 1) + 13, 1)) * smooth(-.35, .1, up) * (~fl) * smooth(1.0, 1.9, f) * (1 - hm); col = mix(col, hexc('a9b7a4')[None], .55 * bar); tipf = fl * smooth(1.75, 2.15, x); col = mix(col, hexc('c9c7b2')[None], .5 * tipf)
    face = mix(hexc('22333a') * one, hexc('dcd3b0')[None], .95 * (1 - smooth(-.035, -.005, hz))); face = mix(face, hexc('b98d3c')[None], .75 * X.near(*H(.09, .08, -.02), .085)); col = mix(col, face, hm); col = mix(col, hexc('0f1416')[None], .85 * X.near(*EYE['c'], .05) * hm); col = mix(col, hexc('8fa6a4')[None], .35 * scar)
    col = col * (.95 + .10 * r)[:, None] * (.92 + .10 * dome)[:, None] * (1 - .28 * np.clip(fo + .7 * ring, 0, 1))[:, None] * (.90 + .20 * X.noise(.12, 3, 1))[:, None]; rough = .34 + .10 * X.noise(.3, 3) + .10 * (1 - dome); col, h, rough = mouthpaint(X, col, h, rough); return hardpaint(X, col, h, rough, 'b98a2a', pupil='round')


def ridge(X):
    from creature_skin import ridged
    return ridged(X.p * [1.2, .8, 2.2] + 3, 2, 1)


MATERIAL = 'creatures.Skysea'; ATLAS = 'skysea'; CELL = (2048, 2048, 0, 1024, 2048, 1024); LOD_M = [35, 105, 320, 1800]
DATA = dict(name='Mereneck', kind='long-necked marine reptile (elasmosaurid)', what='the shape under the lake', water=True, length_m=11.6, height_m=2.4, mass_kg=5000, speeds=dict(swim=1.9, run=4.6, surface=1.2, dive=1.6, idle=.35), herd=dict(min=1, max=5, young=0, spacing_m=20), habitat=['lake', 'sheltered bay', 'river mouth'], diet='fish',
            senses=dict(notice_m=350, look_m=220, wake_m=180, flee_m=80, foot_notice_m=60, foot_flee_m=20), group_speed_variation=.08, turn_radius_m=9, behaviour='Up for two or three minutes to breathe and look about, down for five to ten. A low pass or a floatplane landing sends it under; stop the engine and it may come back to look at you.',
            draught_m=1.1, sounds=[dict(id='blow', what='a sharp wet breath out, a slow one in', clips=['idle', 'surface'], hear_m=200), dict(id='splash', what='water closing over the back, dripping', clips=['surface', 'dive'], hear_m=150), dict(id='call', what='a long moan over the water', clips=['call'], hear_m=1500)])
