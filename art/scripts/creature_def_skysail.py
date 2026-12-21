# The great flier: an azhdarchid-like pterosaur, 9.6 m across the wings and about 210 kg, as wide as a light aircraft. Wing
# spars from the fossils (short upper arm, long forearm and hand, one huge finger carrying the outer wing), a membrane to the
# ankle, a stiff neck, a long toothless beak, and a low swept crest of our own shape. The body and neck are fuzzy, as
# pterosaurs were. Modelled in flight; the origin is at the body, and it faces the way it flies.
import numpy as np
from creature_core import Tube, Ell, P, horn, ball, orient, smooth, normalize, catmull

ID = 'skysail'; VOXEL = .0085; SIZE = 1.9
HP = np.array([2.62, .40]); HA = np.radians(-7)


def H(x, f, z): c, s = np.cos(HA), np.sin(HA); return (x, HP[0] + f * c - z * s, HP[1] + f * s + z * c)


SPAR = [(.20, .52, .10), (.74, .30, .17), (1.52, .62, .15), (2.42, .74, .10), (3.42, .52, .08), (4.16, .12, .06), (4.62, -.24, .05), (4.80, -.50, .045)]     # shoulder, elbow, wrist, knuckle, three joints, tip
J = {'root': (None, 0, 0, 0), 'hips': ('root', 0, -.30, .02), 'spine1': ('hips', 0, .05, .04), 'chest': ('spine1', 0, .40, .06), 'breath': ('spine1', 0, .30, -.05),
     'neck1': ('chest', 0, .82, .10), 'neck2': ('neck1', 0, 1.22, .19), 'neck3': ('neck2', 0, 1.68, .28), 'neck4': ('neck3', 0, 2.15, .36), 'head': ('neck4',) + H(0, 0, 0), 'jaw': ('head',) + H(0, .10, -.10),
     'arm.L': ('chest',) + SPAR[0], 'fore.L': ('arm.L',) + SPAR[1], 'hand.L': ('fore.L',) + SPAR[2], 'wing1.L': ('hand.L',) + SPAR[3], 'wing2.L': ('wing1.L',) + SPAR[4], 'wing3.L': ('wing2.L',) + SPAR[5],
     'thigh.L': ('hips', .11, -.34, .0), 'shin.L': ('thigh.L', .28, -.66, .03), 'foot.L': ('shin.L', .30, -1.16, -.02)}
TIP = {'head': H(0, 1.70, -.09), 'jaw': H(0, 1.62, -.17), 'wing3.L': SPAR[7], 'foot.L': (.29, -1.42, -.03), 'breath': (0, .30, -.25)}
PARTS = [
    Tube('axis', [(0, -.74, .02, .018, .016, .016), (0, -.56, .02, .07, .06, .06), (0, -.32, .02, .135, .115, .125), (0, .0, .03, .18, .145, .185), (0, .30, .04, .215, .17, .23), (0, .58, .06, .205, .165, .225), (0, .82, .10, .15, .135, .165), (0, 1.05, .155, .115, .115, .125),
                  (0, 1.35, .22, .092, .098, .10), (0, 1.75, .295, .080, .086, .086), (0, 2.15, .36, .076, .084, .084), (0, 2.45, .395, .078, .086, .088), (0, 2.65, .40, .070, .075, .08)],
         k=.09, n=200, soft=.10, bones=['hips', 'spine1', 'chest', 'neck1', 'neck2', 'neck3', 'neck4'], sections=[('body', (0, .86, .11)), ('neck', None)]),
    Tube('arm', [(.08, .54, .08, .13, .11, .11), (.24, .50, .105, .115, .095, .10), (.48, .40, .14, .082, .070, .072), (.74, .30, .17, .062, .055, .055)], k=.10, axis=(0, -1, 0), bones=['arm.L'], n=30, soft=.05, group='arm'),
    Tube('fore', [(.72, .30, .17, .06, .052, .052), (.95, .39, .167, .064, .052, .052), (1.25, .51, .158, .045, .038, .038), (1.52, .62, .15, .046, .04, .04)], k=.04, axis=(0, -1, 0), bones=['fore.L'], n=30, soft=.035, group='arm'),
    Tube('hand', [(1.50, .61, .15, .044, .038, .038), (1.95, .69, .125, .030, .026, .026), (2.42, .74, .10, .040, .034, .034)], k=.03, axis=(0, -1, 0), bones=['hand.L'], n=30, soft=.03, group='arm'),
    Tube('wing', [(2.40, .74, .10, .038, .032, .032), (2.9, .66, .09, .028, .024, .024), (3.42, .52, .08, .027, .023, .023), (3.82, .33, .068, .021, .018, .018), (4.16, .12, .06, .021, .018, .018), (4.42, -.07, .054, .016, .014, .014), (4.62, -.24, .05, .015, .013, .013), (4.80, -.50, .045, .008, .008, .008)], k=.025, axis=(0, -1, 0), bones=['wing1.L', 'wing2.L', 'wing3.L'], n=90, soft=.03, group='arm'),
    Tube('fing', [(2.40, .77, .09, .016, .016, .016), (2.44, .88, .065, .013, .013, .013), (2.45, .94, .03, .009, .009, .009)], k=.02, axis=(1, 0, 0), bones=['hand.L'], n=14, soft=.02, group='arm'),
    Tube('thigh', [(.06, -.30, .02, .075, .08, .08), (.14, -.42, .01, .062, .066, .066), (.28, -.66, .03, .04, .042, .042)], k=.06, axis=(1, 0, 0), bones=['thigh.L'], n=26, soft=.035, group='leg'),
    Tube('shin', [(.28, -.65, .03, .04, .04, .042), (.295, -.85, .015, .038, .034, .038), (.30, -1.16, -.02, .021, .021, .021)], k=.03, axis=(1, 0, 0), bones=['shin.L'], n=26, soft=.025, group='leg'), Tube('foot', [(.30, -1.15, -.02, .022, .021, .021), (.298, -1.28, -.028, .034, .014, .014), (.292, -1.41, -.03, .026, .008, .008)], k=.02, axis=(1, 0, 0), bones=['foot.L'], n=18, soft=.02, group='leg'),
    Tube('skull', [H(0, -.08, -.01) + (.066, .072, .085), H(0, .06, .01) + (.082, .09, .095), H(0, .20, .01) + (.076, .095, .085), H(0, .42, -.005) + (.056, .078, .062), H(0, .75, -.025) + (.040, .055, .042), H(0, 1.15, -.05) + (.027, .037, .028), H(0, 1.50, -.075) + (.015, .021, .016), H(0, 1.70, -.09) + (.005, .008, .007)], k=.03, bones=['head'], n=70, soft=.02, group='head'),
    Tube('crest', [H(0, -.34, .20) + (.006, .03, .05), H(0, -.16, .165) + (.012, .055, .08), H(0, .06, .135) + (.017, .075, .08), H(0, .30, .095) + (.017, .07, .07), H(0, .55, .05) + (.013, .045, .05), H(0, .82, .01) + (.009, .02, .04)], k=.03, bones=['head'], n=50, soft=.02, group='head'),
    Ell('socket', H(.083, .165, .04), (.018, .029, .025), k=.012, sub=True, group='head'), Ell('fossa', H(.062, .42, .02), (.018, .10, .024), pitch=-10, yaw=-4, k=.02, sub=True, group='head'), Ell('brow', H(.066, .16, .078), (.016, .05, .012), k=.02, group='head'),
    Tube('jaw', [H(0, .02, -.105) + (.056, .03, .045), H(0, .20, -.128) + (.052, .034, .036), H(0, .45, -.138) + (.036, .026, .028), H(0, .80, -.152) + (.025, .02, .026), H(0, 1.20, -.163) + (.017, .014, .018), H(0, 1.50, -.17) + (.010, .009, .011), H(0, 1.63, -.172) + (.004, .004, .005)], k=.012, bones=['jaw'], n=70, soft=.01, group='jaw'), Ell('throat', H(0, -.03, -.085), (.055, .12, .055), pitch=14, k=.05, group='head', bone='head')]
EYE = dict(c=H(.060, .165, .038), r=.0265); LOOK = (1, -.35, -.05); MOUTH_BACK = H(0, .20, -.1)


def membrane(lod):
    """The wing's skin: from the spar back to a scalloped trailing edge that runs to the ankle. Two faces."""
    n, m = [(26, 6), (13, 3), (7, 2), (5, 1)][lod]; sp = catmull([(.16, .50, .085)] + SPAR[1:], 400); k = np.linspace(0, 1, n + 1) ** .92; lead = np.array([np.interp(k, np.linspace(0, 1, 400), sp[:, i]) for i in range(3)]).T
    # the trailing edge in the same steps: from the ankle out, a shallow curve to the tip
    te = catmull([(.17, -.62, -.01), (.30, -1.13, -.03), (.75, -.86, .02), (1.5, -.62, .06), (2.5, -.52, .07), (3.5, -.47, .062), (4.3, -.47, .05), SPAR[7]], 400); trail = np.array([np.interp(k, np.linspace(0, 1, 400), te[:, i]) for i in range(3)]).T; trail[0] = (.10, -.40, .0)
    V, T, W = [], [], {b: [] for b in ('hips', 'spine1', 'chest', 'arm.L', 'fore.L', 'hand.L', 'wing1.L', 'wing2.L', 'wing3.L', 'thigh.L', 'shin.L')}
    cum = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(sp, axis=0), axis=1))]); at = [cum[((sp - np.array(s)) ** 2).sum(1).argmin()] for s in SPAR]; bn = ['arm.L', 'fore.L', 'hand.L', 'wing1.L', 'wing2.L', 'wing3.L']; faces = []
    for side in (1, -1):
        o = len(V)
        for i in range(n + 1):
            q = lead[i]; e = trail[i]; s = np.interp(k[i], np.linspace(0, 1, 400), cum)
            for j in range(m + 1):
                v = j / m; c = q + (e - q) * v; c = c + np.array([0, 0, .085 * np.sin(np.pi * v ** .7) * np.sin(np.pi * min(k[i] * 1.15 + .04, 1)) * (1 - .35 * k[i])]); thick = (.010 * (1 - v) + .0015) if 0 < i < n and j < m else 0
                V.append(P(c[0], c[1], c[2] + side * thick)); T.append((k[i], v)); w = np.zeros(6); wd = lambda a: .10 + .10 * v
                S = [1.0] + [float(smooth(at[b] - wd(b) * 1.2, at[b] + wd(b) * 1.2, s)) for b in range(1, 6)] + [0.0]
                for b in range(6): w[b] = S[b] * (1 - S[b + 1])
                body = (1 - smooth(.10, .42, c[0])) * .92; leg = np.clip(smooth(.45, 1.0, v) * (1 - smooth(.30, .95, c[0])), 0, 1); r = (1 - body) * (1 - leg)
                for b in range(6): W[bn[b]].append(w[b] * r)
                lw = leg * (1 - body * .35); sh = float(np.clip((-c[1] - .60) / .25, 0, 1)); W['thigh.L'].append(lw * (1 - sh)); W['shin.L'].append(lw * sh); bw = max(1 - r * w.sum() - lw, 0); fr = float(np.clip((c[1] + .30) / .5, 0, 1)); W['chest'].append(bw * fr); W['hips'].append(bw * (1 - fr)); W['spine1'].append(0.0)
        F = []
        for i in range(n):
            for j in range(m): a = o + i * (m + 1) + j; f = (a, a + 1, a + m + 2, a + m + 1); F.append(f if side > 0 else tuple(reversed(f)))
        faces.append(F)
    V = np.array(V); a, b, c = V[list(faces[0][len(faces[0]) // 2][:3])]
    if np.cross(b - a, c - a)[2] < 0: faces = [[tuple(reversed(f)) for f in F] for F in faces]
    h = len(V) // 2; W = {b: np.array(w) for b, w in W.items() if np.max(w) > 0}; T = np.array(T); out = []
    for q, nm in ((0, 'wingtop'), (1, 'wingbot')): sl = slice(q * h, (q + 1) * h); out.append((nm, 'web', '*', V[sl], [tuple(i - q * h for i in f) for f in faces[q]], T[sl], {b: w[sl] for b, w in W.items()}))
    return out


def hard(lod):
    out = membrane(lod)
    if lod < 3: v, f, t = ball(EYE['c'], EYE['r'], *[(12, 7), (6, 4), (4, 3)][lod]); out.append(('eye', 'eye', 'head', v, f, t))
    if lod == 0: v, f, t = horn([(2.45, .93, .035), (2.452, .96, .015), (2.452, .965, -.02)], [.009, .007, 0], 5, 2); out.append(('claw', 'claw', 'hand.L', v, orient(v, f), t))
    return out


TRIS = (5600, 1300, 330, 72); REGION = (2048, 1024); DENSITY = {'head': 1.9, 'jaw': 1.5, 'palate': .8, 'tongue': .8, 'eye+': 2.6, 'eye-': .4, 'arm': .9, 'in_arm': .8, 'body': 1.3, 'neck': 1.3, 'under': 1.1}
BREATH = ((0, .32, .0), (.32, .5, .4), .6); RELAX = 4


def importance(V):
    f, x = -V[:, 1], V[:, 0]; w = np.full(len(V), .45); w[x > .3] = .42; w[x > 2.6] = .50; w[f > .9] = .5; w[f > 2.5] = .72; w[f > 3.4] = .55; w[(f < -.6)] = .55; return w


def chart_rules(c, p, n):
    c = c.copy(); f, z = -p[:, 1], p[:, 2]; ca, sa = np.cos(HA), np.sin(HA); hf = (f - HP[0]) * ca + (z - HP[1]) * sa; nz = n[:, 1] * sa + n[:, 2] * ca
    c[(c == 'arm') & (n[:, 2] < 0)] = 'in_arm'; c[(c == 'leg') & (n[:, 2] < 0)] = 'in_leg'; c[(c == 'body') & (n[:, 2] < -.3)] = 'under'; c[(c == 'head') & (nz < -.45) & (hf > .20)] = 'palate'; c[(c == 'jaw') & (nz > .45)] = 'tongue'; return c


WINGS = ['arm', 'fore', 'hand', 'wing1', 'wing2', 'wing3']


FOLD = [10, -22, 8, 50, 8, 6]       # degrees each joint turns in the wing's plane when it is wholly half-folded (+ = back)


def wings(c, roll, pitch=0, fold=0, bend=(1, .55, .25, .35, .5, .6)):
    """Both wings: roll = degrees up at the shoulder (a number, or a function of joint and side), each joint after it a
    share; pitch = twist, + = leading edge up; fold 0..1."""
    for i, b in enumerate(WINGS):
        for s, g in (('L', 1), ('R', -1)):
            r = roll(i, s) if callable(roll) else roll; c.add(f'{b}.{s}', yaw=g * fold * FOLD[i], roll=g * r * bend[i], pitch=(pitch(i, s) if callable(pitch) else pitch) * (1 if i in (0, 2) else .4 if i == 1 else .5))


def clips(rig, Clip):
    from creature_rig import curve, TAU
    out = []; N = ['neck1', 'neck2', 'neck3', 'neck4']; SH = 5.0
    def common(c, legs=1.0): c.add('jaw', SH); c.breathe(.03, 2); [c.add(f'thigh.{s}', pitch=2 * legs * c.sin(1, .1)) for s in 'LR']
    # gliding: wings a little up, tips flexing and trimming, the head searching slowly
    c = Clip(rig, 'glide', 6, 15, speed=15.5, fade=.8, note='speed is the airspeed; sinks about 0.8 m/s in still air'); common(c)
    wings(c, lambda i, s: 5 + (1.6 * c.sin(2, -.05 * i) + (1.4 if s == 'L' else -1.4) * c.sin(1, .2 - .04 * i)), pitch=lambda i, s: .8 * c.sin(1, .3 if s == 'L' else .8)); c.add('hips', roll=2.2 * c.sin(1, .15), pitch=.8 * c.sin(2)); c.move('hips', z=.05 * c.sin(2, .1)); c.chain(N, yaw=9 * c.sin(1, .35), pitch=1.5 * c.sin(2, .2)); c.add('head', yaw=5 * c.sin(1, .3), roll=-2.2 * c.sin(1, .15), pitch=1.2 * c.sin(2, .4)); out.append(c.solve())
    # flapping: a slow deep beat; the outer wing lags, folds a little on the way up and twists its leading edge down on the way down
    for nm, T, amp, v, nt in (('flap', 1.35, 1.0, 16.5, 'the cruising beat'), ('climb', 1.0, 1.4, 14.0, 'hard work: climbing, or getting away')):
        c = Clip(rig, nm, T, 30, speed=v, fade=.5, note=nt); common(c, 2); u = c.u; beat = lambda lag: curve([(0, 1), (.46, -1), (.999, 1)], u - lag)
        wings(c, lambda i, s: amp * ((27 if i == 0 else 12 if i == 1 else 0) * beat(.0 + .03 * i) + (0 if i < 2 else 34 * (beat(.10 + .035 * i) - beat(.0)) * .55)) + (6 if i == 0 else 0), pitch=lambda i, s: -amp * 6.5 * np.sin(TAU * (u - .02 - .02 * i)), fold=.30 * np.clip(-np.sin(TAU * (u - .04)), 0, 1), bend=(1, 1, 1, .8, .9, 1.0))
        c.move('hips', z=.17 * amp * np.cos(TAU * (u - .52)), f=.05 * amp * np.sin(TAU * (u - .1))); c.add('hips', pitch=(3 if nm == 'flap' else 11) + 2.5 * amp * np.sin(TAU * (u - .30))); c.chain(N, pitch=(-3 if nm == 'flap' else -10) - 4.5 * amp * np.sin(TAU * (u - .36))); c.add('head', pitch=1.8 * amp * np.sin(TAU * (u - .40))); c.chain(['thigh.L', 'shin.L'], pitch=3 * amp * np.sin(TAU * (u - .5))); c.chain(['thigh.R', 'shin.R'], pitch=3 * amp * np.sin(TAU * (u - .5))); out.append(c.solve())
    # soaring round a thermal to the left: banked, the head turned into the circle
    c = Clip(rig, 'soar', 7, 15, speed=14, fade=1.4, note='a left turn, banked 24 degrees, about 45 m in radius; mirror the instance in x for a right turn. The bank is in the clip'); common(c); wings(c, lambda i, s: 8 + (2.5 if s == 'R' else -1) + 1.5 * c.sin(2, -.05 * i), pitch=lambda i, s: 1.2 * c.sin(1, .2 if s == 'L' else .7)); c.add('hips', roll=-24 + 1.8 * c.sin(1, .1), pitch=3); c.move('hips', z=.06 * c.sin(1)); c.chain(N, yaw=18 + 5 * c.sin(1, .3), pitch=2); c.add('head', roll=14, yaw=8, pitch=-3 + 2 * c.sin(2)); out.append(c.solve())
    # beside an aircraft: gliding, the head turned to look at it, wings making small corrections
    c = Clip(rig, 'look', 5, 20, speed=15.5, fade=.8, note='looks to its left; mirror the instance in x for an aircraft on its right'); common(c); wings(c, lambda i, s: 5 + 3.2 * c.sin(2, -.05 * i) + (2.6 if s == 'L' else -2.6) * c.sin(3, .2 - .04 * i), pitch=lambda i, s: 1.6 * c.sin(3, .3 if s == 'L' else .8)); c.add('hips', roll=-3 + 2 * c.sin(1)); c.chain(N, yaw=38 + 5 * c.sin(1, .1), pitch=4); c.add('head', yaw=24 + 7 * c.sin(1, .2), roll=8 + 5 * c.sin(2, .1), pitch=-3); out.append(c.solve())
    # calling on the glide
    c = Clip(rig, 'call', 3.4, 24, loop=False, speed=15.5, fade=.5, note='starts and ends in the glide; two harsh calls at 28% and 52%'); u = c.u; o = curve([(0, 0), (.24, 0), (.30, 1), (.42, .1), (.52, 1), (.66, .7), (.76, 0)], u); g = curve([(0, 0), (.2, 1), (.68, 1), (.92, 0)], u); c.add('jaw', pitch=SH - 21 * o); c.s[:, rig.ix['breath']] = 1 + .06 * g
    wings(c, lambda i, s: 5 + 2 * c.sin(1, -.05 * i)); c.chain(N, pitch=7 * g); c.add('head', pitch=9 * g + 1.0 * o * np.sin(TAU * 19 * u)); out.append(c.solve())
    # a steep, half-folded stoop towards water or prey
    c = Clip(rig, 'stoop', 2.4, 20, speed=27, fade=.7, note='a fast, half-folded descent; the 20 degree nose-down pitch is in the clip'); common(c); wings(c, lambda i, s: 16 + 1.2 * c.sin(3, -.06 * i) if i == 0 else -7 + 2.0 * c.sin(4, -.1 * i), pitch=1.5, fold=.85); c.add('hips', pitch=-20 + 1.2 * c.sin(2)); c.chain(N, pitch=9); c.add('head', pitch=4 + 1.2 * c.sin(2, .2)); out.append(c.solve())
    return out


def paint(X):
    from creature_skin import hexc, mix, noise, ridged
    from creature_common import mouthpaint, hardpaint
    z, f, x, d, s = X.z, X.f, X.x, X.dorsal, X.s; ca, sa = np.cos(HA), np.sin(HA); hz = -(f - HP[0]) * sa + (z - HP[1]) * ca; hf = (f - HP[0]) * ca + (z - HP[1]) * sa; c = X.chart; one = np.ones((len(f), 3)); hm = smooth(-.10, .02, hf) * np.isin(c, ['neck', 'head', 'jaw', 'palate', 'tongue']); arm = np.isin(c, ['arm', 'in_arm']); leg = np.isin(c, ['leg', 'in_leg']); trunk = np.isin(c, ['body', 'under', 'neck'])
    # fuzz on the body and neck, thinning on to the arms; fine scales on the bare parts
    fl = np.stack([.25 * x, np.ones(len(f)), -.12 * np.ones(len(f))], 1); A, B, r, hh = X.plumes(.060, .012, fl); fz = np.clip(trunk + arm * (1 - smooth(.35, .75, x)) + leg * smooth(-.85, -.5, f), 0, 1) * (1 - hm); dome, rs, e = X.scales(.010, 2); wr = X.folds(np.where(arm, x, f), .05, 6, 3); h = fz * .0020 * hh + (1 - fz) * (.0006 * dome - .0025 * wr * (1 - hm))
    up = np.where(arm | leg, X.n[:, 2], d + .4 * (X.noise(.2, 3, 1) - .5)); col = mix(hexc('5a4334') * one, hexc('6e5440')[None], X.noise(.25, 3)); col = mix(col, hexc('2b2626')[None], smooth(.05, .6, up) * .92); col = mix(col, hexc('e0d2b4')[None], (1 - smooth(-.55, .0, up)) * .92); ruff = trunk * smooth(.75, 1.0, f) * (1 - smooth(1.25, 1.7, f)); col = mix(col, hexc('b0602c')[None], .8 * ruff * smooth(-.5, .1, d)); col = col * (1 + fz * (-.16 + .30 * r + .12 * (A - .5)))[:, None]; col = col * (1 - .2 * wr * (1 - fz))[:, None]
    beak = hm * smooth(.16, .34, hf); face = mix(hexc('2a2625') * one, hexc('ddcdaa')[None], .9 * (1 - smooth(-.03, .03, hz))); cr = hm * smooth(.085, .115, hz + .10 * np.clip(hf, 0, 1)) * (x < .035); bk = mix(hexc('c9a04e') * one, hexc('6d3a22')[None], smooth(.5, 1.6, hf) * .8 + .2 * X.noise(.1, 3)); col = mix(col, face, hm); col = mix(col, bk, beak); stripe = smooth(.45, .6, noise(np.stack([hf / .09, hz * 3, hf * 0], 1) + 4)); col = mix(col, mix(hexc('b8391f') * one, hexc('f0b050')[None], stripe * .8), cr); col = mix(col, hexc('131212')[None], .85 * X.near(*EYE['c'], .055) * hm); rough = .82 * fz + .62 * (1 - fz); rough = rough + (.42 - rough) * beak; col, h, rough = mouthpaint(X, col, h, rough)
    # the membrane: leathery, fibres fanning from the finger, veins, warm where the light comes through
    k = X.mat == 'web'; a, v = X.t[k], X.t2[k]; top = c[k] == 'wingtop'; p = X.p[k]; fib = ridged(np.stack([a * 95 + v * 6, v * 2.2, a * 0], 1), 2); vein = np.clip((ridged(np.stack([p[:, 0] * 2.6, p[:, 1] * 1.5, p[:, 2] * 0 + 2], 1), 3, 1) - .82) / .12, 0, 1); n2 = X.noise(.35, 4)[k]
    m = mix(hexc('4d342a') * np.ones((k.sum(), 3)), hexc('6b4632')[None], n2); m = mix(m, hexc('2a2123')[None], .85 * (1 - smooth(.05, .30, v + .12 * (n2 - .5)))); m = mix(m, hexc('2a2022')[None], .75 * smooth(.80, .97, v + .10 * (n2 - .5))); eyeb = smooth(.52, .60, noise(np.stack([a * 13, v * 2.0, a * 0], 1) + 7)) * smooth(.12, .3, v) * (1 - smooth(.7, .9, v)); m = mix(m, hexc('a9683a')[None], .50 * eyeb)
    lo = mix(hexc('b98e68') * np.ones((k.sum(), 3)), hexc('d3b48c')[None], n2); lo = mix(lo, hexc('6a4031')[None], .8 * smooth(.76, .95, v + .10 * (n2 - .5))); lo = mix(lo, hexc('8a5a40')[None], .4 * eyeb); m = np.where(top[:, None], m, lo); m = m * (.88 + .20 * fib)[:, None] * (1 - .22 * vein)[:, None]; col[k] = m; h[k] = .0022 * fib + .003 * vein + .010 * (n2 - .5); rough[k] = .66
    return hardpaint(X, col, h, rough, 'e0a92c', claw=('4a4036', '14110f'), pupil='round')


MATERIAL = 'creatures.Skysea'; ATLAS = 'skysea'; CELL = (2048, 2048, 0, 0, 2048, 1024); LOD_M = [35, 110, 350, 3000]
DATA = dict(name='Skysail', kind='giant pterosaur (azhdarchid)', what='the one that will fly with you', air=True, length_m=5.8, wingspan_m=9.6, height_m=.9, mass_kg=210, speeds=dict(glide=15.5, flap=16.5, climb=14, soar=14, stoop=27), herd=dict(min=2, max=9, young=0, spacing_m=14), habitat=['inner cliffs', 'lake', 'thermals'], diet='stalks small animals and fish on foot; rides thermals for hours',
            senses=dict(notice_m=900, look_m=250, wake_m=600, flee_m=12, formate_m=22, foot_notice_m=80, foot_flee_m=25), group_speed_variation=.06, turn_radius_m=45, behaviour='Leaves the wall when an aircraft passes and comes up beside it, 20 m off the wing, at up to 27 m/s; peels away if you turn towards it. In real figures its cruise is 55 km/h, so a slow aircraft suits it best.',
            formation=dict(offset_m=[20, 4, 2], max_speed=27, leave_after_s=[40, 120]),
            sounds=[dict(id='flap', what='a slow leathery whoosh on each downstroke (0% to 45% of flap and climb)', clips=['flap', 'climb'], hear_m=60), dict(id='call', what='two harsh, carrying croaks', clips=['call'], hear_m=1500), dict(id='wind', what='wind over a taut membrane when it is close', clips=['glide', 'soar', 'stoop'], hear_m=25)])
