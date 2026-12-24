# The iguanas, two of them made from one body.
#   iguana         the green one of the river banks, 2 m with its tail: a comb of soft spines from nape to tail, a flap of skin
#                  under the throat, one big round scale on each cheek, a banded whip of a tail
#   iguana_shore   the dark one of the sea rocks (creature_def_iguana_shore.py): stouter, a blunt face crusted with salt and
#                  studded with knobs, a low comb, no flap, and a tail flattened to swim with
import numpy as np
from creature_core import Tube, Ell, P, ball, orient, smooth
from creature_lizard import lid, tongue, digit, claw


def make(shore=False):
    S = shore; HP = np.array([.288, .206]); HA = np.radians(-7); hl = .80 if S else 1.0; hw = 1.06 if S else 1.0; fat = 1.10 if S else 1.0; tl = .74 if S else 1.0; leg = 1.14 if S else 1.0

    def H(x, f, z): c, s = np.cos(HA), np.sin(HA); f = .02 + (f - .02) * hl if f > .02 else f; return (x * hw, HP[0] + f * c - z * s, HP[1] + f * s + z * c)

    OPEN = 9; JA = np.radians(-OPEN); JP = (.004, -.020); LOOK = (1, .25, .08)

    def Jw(x, f, z): c, s = np.cos(JA), np.sin(JA); f, z = f - JP[0], z - JP[1]; return H(x, JP[0] + f * c - z * s, JP[1] + f * s + z * c)

    def TF(f): return -.30 + (f + .30) * tl if f < -.30 else f         # along the tail

    EYE = dict(c=H(.0305, .050, .0105), r=.0076)
    J = {'root': (None, 0, 0, 0), 'hips': ('root', 0, -.225, .125), 'spine1': ('hips', 0, -.130, .132), 'spine2': ('spine1', 0, -.030, .136), 'chest': ('spine2', 0, .075, .140), 'breath': ('spine2', 0, -.02, .115),
         'neck1': ('chest', 0, .180, .156), 'neck2': ('neck1', 0, .238, .182), 'head': ('neck2',) + H(0, 0, 0), 'jaw': ('head',) + H(0, *JP), 'tongue': ('jaw',) + Jw(0, .030, -.027), 'tongue2': ('tongue',) + Jw(0, .062, -.027), 'throat': ('neck2',) + H(0, .012, -.034),
         'tail1': ('hips', 0, TF(-.32), .113), 'tail2': ('tail1', 0, TF(-.48), .078), 'tail3': ('tail2', 0, TF(-.68), .043), 'tail4': ('tail3', 0, TF(-.90), .022), 'tail5': ('tail4', 0, TF(-1.13), .013), 'tail6': ('tail5', 0, TF(-1.36), .0085),
         'thigh.L': ('hips', .036, -.236, .113), 'shin.L': ('thigh.L', .112, -.178, .086), 'foot.L': ('shin.L', .128, -.262, .030), 'toes.L': ('foot.L', .148, -.216, .0105),
         'scap.L': ('chest', .030, .150, .140), 'arm.L': ('scap.L', .044, .172, .112), 'fore.L': ('arm.L', .100, .126, .078), 'hand.L': ('fore.L', .110, .180, .027), 'fingers.L': ('hand.L', .117, .201, .0095), 'lid.L': ('head',) + EYE['c']}
    TIP = {'head': H(0, .110, -.006), 'jaw': Jw(0, .104, -.030), 'tongue2': Jw(0, .092, -.027), 'throat': (0, .315, .110), 'tail6': (0, TF(-1.62), .006), 'toes.L': (.192, -.124, 0), 'fingers.L': (.130, .258, 0), 'breath': (0, -.02, .05), 'lid.L': H(.045, .052, .012)}

    # the trunk and tail (the shore kind's tail is deep and flat), then the limbs
    dp, sd, ta = (1.45, .74, 1.04) if S else (1.0, 1.0, 1.0)
    def b_(f, z, s, u, d, e=2.0): return (0, TF(f), z, s * fat, u * ta, d * ta, e)
    def t_(f, z, s, u, d): return (0, TF(f), z + u * (dp - 1) * .55, s * sd, u * dp, d * (1 + (dp - 1) * .45))
    axis = [t_(-1.61, .0055, .0032, .0040, .0040), t_(-1.36, .0085, .0060, .0070, .0070), t_(-1.13, .013, .0090, .0105, .0110), t_(-.90, .022, .0130, .0155, .0160), t_(-.68, .043, .0180, .0225, .0215), t_(-.48, .078, .0250, .0320, .0310), b_(-.36, .105, .0345, .0410, .0420), b_(-.28, .120, .0430, .0470, .0540), b_(-.21, .127, .0520, .0500, .0640, 2.1),
            b_(-.12, .131, .0660, .0560, .0790, 2.15), b_(-.01, .134, .0760, .0600, .0880, 2.2), b_(.09, .139, .0720, .0600, .0840, 2.15), b_(.165, .150, .0600, .0570, .0720, 2.1), b_(.215, .170, .0470, .0480, .0580), b_(.255, .189, .0390, .0400, .0480), b_(.290, .203, .0350, .0340, .0420), b_(.312, .204, .0300, .0270, .0340)]
    def T(nm, rows, **k): return Tube(nm, [tuple(r[:3]) + tuple(v * leg for v in r[3:6]) for r in rows], **k)
    PARTS = [
        Tube('axis', axis, k=.026, n=220, soft=.025, bones=['tail6', 'tail5', 'tail4', 'tail3', 'tail2', 'tail1', 'hips', 'spine1', 'spine2', 'chest', 'neck1', 'neck2'], sections=[('tail3', (0, TF(-.68), .043)), ('tail', (0, -.305, .114)), ('body', (0, .195, .163)), ('neck', None)]),
        Ell('haunch', (.036, -.250, .122), (.031, .058, .036), yaw=8, k=.024, group='body', bone='hips', soft=.018), Ell('blade', (.040, .150, .146), (.022, .045, .030), yaw=-12, k=.024, group='body', bone='scap.L', soft=.018), Ell('pec', (.030, .190, .108), (.030, .044, .025), k=.026, group='body'), Ell('belly', (0, -.02, .076), (.056 * fat, .13, .030), k=.03, group='body', bone='breath', soft=.02),
        Tube('ridge', [(0, -.40, .139, .008, .008, .02), (0, -.20, .176, .009, .008, .02), (0, .0, .193, .010, .008, .02), (0, .13, .198, .009, .008, .02), (0, .22, .216, .008, .007, .02), (0, .28, .234, .007, .005, .02)], k=.020, bones=['tail1', 'hips', 'spine1', 'spine2', 'chest', 'neck1', 'neck2'], n=80, soft=.025, group='body'),
        T('thigh', [(.026, -.242, .116, .034, .034, .035), (.060, -.222, .107, .032, .033, .033), (.090, -.196, .096, .027, .028, .028), (.112, -.178, .087, .0205, .021, .021)], k=.022, axis=(0, 1, 0), bones=['thigh.L'], n=36, soft=.016, group='hind'), Ell('calf', (.118, -.202, .066), (.0155 * leg, .020 * leg, .029), pitch=-52, k=.012, group='hind', bone='shin.L', soft=.01),
        T('shin', [(.112, -.177, .089, .0195, .0205, .021), (.119, -.203, .067, .0190, .0195, .020), (.126, -.236, .042, .0145, .0140, .015), (.1285, -.260, .030, .0135, .0130, .0135)], k=.012, bones=['shin.L'], n=28, soft=.011, group='hind'),
        T('foot', [(.128, -.264, .028, .0135, .0135, .0125), (.133, -.252, .0180, .0150, .0125, .0130), (.141, -.234, .0115, .0170, .0095, .0105), (.151, -.208, .0090, .0175, .0078, .0086)], k=.009, bones=['foot.L', 'toes.L'], n=24, soft=.008, group='hind', cap=.5),
        T('arm', [(.028, .176, .122, .028, .029, .030), (.056, .164, .104, .0255, .027, .027), (.082, .142, .088, .0215, .022, .0225), (.100, .127, .078, .0175, .018, .0185)], k=.020, axis=(0, 1, 0), bones=['scap.L', 'arm.L'], n=36, soft=.014, group='fore'),
        T('fore', [(.100, .125, .080, .0170, .0175, .018), (.107, .140, .062, .0180, .0170, .018), (.110, .163, .040, .0135, .0130, .0135), (.110, .179, .028, .0125, .0118, .0125)], k=.011, bones=['fore.L'], n=28, soft=.010, group='fore'),
        T('hand', [(.110, .178, .028, .0125, .0120, .0120), (.112, .186, .0165, .0140, .0112, .0120), (.115, .197, .0105, .0165, .0088, .0098), (.119, .207, .0085, .0165, .0074, .0080)], k=.008, bones=['hand.L', 'fingers.L'], n=20, soft=.008, group='fore', cap=.5)]

    # the head (the shore kind's nose is steep and full)
    n1, wd = (1.18, 1.1) if S else (1.0, 1.0)
    PARTS += [Tube('skull', [H(0, -.022, -.002) + (.0350, .0310, .0340), H(0, .006, .001) + (.0385, .0335, .0290, 2.15), H(0, .030, .003) + (.0370, .0335, .0245, 2.25), H(0, .052, .002) + (.0325, .0305, .0215, 2.3), H(0, .072, -.001) + (.0275 * n1, .0255 * n1, .0185, 2.3), H(0, .088, -.003) + (.0235 * n1, .0205 * n1, .0165, 2.3), H(0, .0985, -.005) + (.0200 * n1, .0160 * n1, .0140, 2.2)], k=.012, bones=['head'], n=70, soft=.006, group='head', cap=.55), Ell('snout', H(.0110, .089, .0040), (.0110 * n1, .0150, .0100 * n1), yaw=-10, pitch=-16, k=.008, group='head'),
              Tube('brow', [H(.0275, .026, .0225) + (.0045, .0045, .0045), H(.0300, .042, .0225) + (.0048, .0042, .0045), H(.0280, .058, .0190) + (.0042, .0036, .0040), H(.0215, .078, .0130) + (.0030, .0028, .003)], k=.007, bones=['head'], n=30, soft=.006, group='head'),
              Tube('lip', [H(.0325, .020, -.0165) + (.0040, .0045, .0035), H(.0285, .050, -.0160) + (.0040, .0045, .0033), H(.0230 * wd, .075, -.0150) + (.0038, .0042, .0032), H(.0160 * wd, .092, -.0150) + (.0034, .0036, .003), H(.0050 * wd, .1025, -.0150) + (.0030, .0032, .003)], k=.007, bones=['head'], n=40, soft=.006, group='head'),
              Ell('jowl', H(.0300, .000, -.0230), (.0135, .0230, .0175), k=.012, group='head', bone='head'), Ell('lids', H(.0300, .0505, .0105), (.0088, .0125, .0098), yaw=-10, k=.009, group='head'), Ell('socket', H(.0390, .0512, .0094), (.0064, .0094, .0052), yaw=-10, k=.0018, sub=True, group='head'),
              Ell('nostril', H(.0215 * (1.12 if S else 1), .089, .0030), (.0040, .0042, .0034), yaw=25, k=.003, sub=True, group='head'), Ell('ear', H(.0420, .0010, .0000), (.0040, .0068, .0085), k=.004, sub=True, group='head'),
              Tube('jaw', [Jw(0, -.010, -.0320) + (.0290, .0120, .0165), Jw(0, .018, -.0330) + (.0325, .0110, .0155, 2.3), Jw(0, .045, -.0315) + (.0290, .0100, .0135, 2.5), Jw(0, .070, -.0295) + (.0238, .0088, .0115, 2.5), Jw(0, .090, -.0275) + (.0185, .0074, .0090, 2.5), Jw(0, .098, -.0265) + (.0148, .0062, .0072, 2.4)], k=.0045, bones=['jaw'], n=60, soft=.004, group='jaw', cap=.75), Tube('underlip', [Jw(.0275, .016, -.0245) + (.0046, .0075, .0080), Jw(.0238, .050, -.0232) + (.0044, .0074, .0080), Jw(.0186 * wd, .074, -.0222) + (.0042, .0070, .0074), Jw(.0122 * wd, .089, -.0218) + (.0040, .0056, .0062), Jw(.0025, .0945, -.0225) + (.0040, .0048, .0055)], k=.006, bones=['jaw'], n=40, soft=.004, group='jaw'),
              Ell('gullet', H(0, -.004, -.032), (.028, .026, .016), k=.013, group='head', bone='head')]
    if S:       # knobs on the crown, bigger in the middle
        for i, (x, f, r) in enumerate([(.000, .062, .0062), (.0125, .066, .0054), (.0060, .049, .0060), (.0180, .053, .0050), (.0000, .034, .0066), (.0135, .037, .0062), (.0060, .078, .0050), (.0220, .034, .0050), (.0000, .017, .0060), (.0130, .018, .0060), (.0235, .014, .0055), (.0150, .080, .0042)]):
            top_ = np.interp(f, [.006, .030, .052, .072, .090], [.0325, .034, .0305, .0275, .0185]) * (1 - .42 * (x / .031) ** 2); PARTS.append(Ell(f'knob{i}', H(x, f, top_ - r * .22), (r, r * .9, r * .95), k=.0022, group='head', bone='head'))
    else:       # the round cheek scale, the throat's flap, a few pointed scales on the side of the neck
        PARTS += [Ell('shield', H(.0400, .0060, -.0275), (.0070, .0128, .0123), k=.0016, group='head', bone='head'), Ell('flap', (0, .276, .142), (.0056, .066, .032), pitch=26, k=.010, group='neck', bone='throat', soft=.010), Ell('flapedge', (0, .318, .136), (.0052, .026, .054), pitch=-12, k=.010, group='neck', bone='throat', soft=.010)]
        for i, (x, f, z, r) in enumerate([(.0400, -.015, -.012, .0040), (.0375, -.024, -.021, .0036), (.0365, -.030, -.004, .0040), (.0350, -.038, -.016, .0036)]): PARTS.append(Ell(f'nub{i}', H(x, f, z), (r * .8, r, r), k=.002, group='head', bone='head'))

    HIND = [((.1330, -.216, .0074), -6, .032, .0056), ((.1395, -.209, .0074), 8, .050, .0058), ((.1470, -.205, .0074), 20, .070, .0060), ((.1555, -.209, .0074), 33, .088, .0058), ((.1550, -.236, .0080), 74, .044, .0054)]
    FORE = [((.1055, .200, .0074), -26, .028, .0053), ((.1110, .206, .0074), -6, .038, .0055), ((.1180, .208, .0074), 13, .044, .0056), ((.1250, .205, .0074), 33, .041, .0055), ((.1290, .196, .0074), 62, .029, .0052)]
    HIND = [(p, a, l * (.86 if S else 1), r * leg) for p, a, l, r in HIND]; FORE = [(p, a, l * (.9 if S else 1), r * leg) for p, a, l, r in FORE]
    for n_, g_, b in (('hind', HIND, 'toes.L'), ('fore', FORE, 'fingers.L')):
        for i, (p, a, l, r) in enumerate(g_): PARTS.append(digit(f'{n_}toe{i}', p, a, l, r, [b], group=n_, k=.005))

    # ---------- the comb ----------
    ax = PARTS[0]; rid = next(p for p in PARTS if p.name == 'ridge'); LINE = ['tail6', 'tail5', 'tail4', 'tail3', 'tail2', 'tail1', 'hips', 'spine1', 'spine2', 'chest', 'neck1', 'neck2', 'head']; CUT = [TF(-1.36), TF(-1.13), TF(-.90), TF(-.68), TF(-.48), -.30, -.130, -.030, .075, .180, .238, .288]

    def top(f): return max(np.interp(f, -t.C[:, 1], t.C[:, 2] + t.R[:, 1]) for t in ((ax, rid) if -.38 < f < .27 else (ax,)))

    def back_weights(f):
        """Which bones a spot on the back goes with: as the skin there does, blended over each joint."""
        w, prev = {}, np.zeros(len(f))
        for i, n in enumerate(LINE):
            c = 1 - smooth(CUT[i] - .024, CUT[i] + .024, f) if i < len(CUT) else np.ones(len(f)); v = np.clip(c - prev, 0, 1); prev = np.maximum(c, prev)
            if v.max() > 1e-4: w[n] = v
        return w

    for p in PARTS:       # each part pulls the skin as far as it is small (without this the throat holds the jaw half open)
        if not p.soft: p.soft = .006 if p.group in ('head', 'jaw') else .012

    def comb(lod):
        """The spines down the back: flat blades, curved backwards; the tallest over the shoulders."""
        V, F, t = [], [], []; f = .283; i = 0; R = [2, 1, 1][lod]
        while f > TF(-1.05):
            h = np.interp(f, [TF(-1.05), TF(-.7), -.42, -.25, -.05, .10, .20, .27, .283], [.004, .008, .014, .026, .044, .056, .054, .036, .024]) * (.50 if S else 1) * (.90 + .05 * ((i * 7) % 5)) * (1.5 if S and f < -.45 else 1)
            w = .0086 * (.55 + .45 * min(1, h / .03)); step = w * 1.18 * [1, 1, 2.6][lod] * (1.12 if S else 1); w *= [1, 1, 2.4][lod]; z = top(f) - .004; dz = (top(f + .01) - top(f - .01)) / .02; n = np.array([-dz, 1]) / np.hypot(dz, 1); b = np.array([1, dz]) / np.hypot(dz, 1); at = np.array([f, z]); k0 = len(V)
            for r in range(R):       # rings of three (front edge, side, back edge), then the tip
                q = r / R; c = at + n * h * q - b * h * .50 * q ** 1.7; half = w * .56 * (1 - q) ** .75; V += [P(0, *(c + b * half)), P(w * .17 * (1 - q * .7), *c), P(0, *(c - b * half))]; t += [q] * 3
            V.append(P(0, *(at + n * h - b * h * .50))); t.append(1)
            for r in range(R - 1): a = k0 + r * 3; F += [(a, a + 1, a + 4, a + 3), (a + 1, a + 2, a + 5, a + 4)]
            a = k0 + (R - 1) * 3; F += [(a, a + 1, k0 + R * 3), (a + 1, a + 2, k0 + R * 3)]; f -= step; i += 1
        V = np.array(V); f0 = F[0]; out = np.cross(V[f0[1]] - V[f0[0]], V[f0[2]] - V[f0[0]])[0] > 0; return V, F if out else [q[::-1] for q in F], np.array(t)

    def hard(lod):
        out = []
        if lod < 3:
            v, f, t = ball(EYE['c'], EYE['r'], *[(14, 9), (8, 5), (4, 3)][lod]); out.append(('eye', 'eye', 'head', v, f, t)); v, f, t = comb(lod); out.append(('comb', 'horn', '*', v, f, t, back_weights(-v[:, 1])))
        if lod < 2:
            v, f, t = lid(EYE['c'], EYE['r'] * 1.09, LOOK, -100, *[(10, 4), (6, 2)][lod]); out.append(('lid', 'lid', 'lid.L', v, orient(v, f), t))
            r, a = Jw(0, .030, -.0228), np.array(Jw(0, .097, -.0218)); v, f, t = tongue(r, (a - r)[1:], 1, .058 * hl, .0050, fork=.16, rings=[7, 4][lod]); k = np.clip((t - .42) / .2, 0, 1); out.append(('tongue', 'tongue', '*', v, orient(v, f), t, {'tongue': 1 - k, 'tongue2': k}))
        if lod < 3:
            for nm, g_, bn in (('hc', HIND, 'toes.L'), ('fc', FORE, 'fingers.L')):
                for i, (p, a, l, r) in enumerate(g_): v, f, t = claw(p, a, l, .021 if S else .017, r, [6, 4, 3][lod], [4, 3, 1][lod]); out.append((f'{nm}{i}', 'claw', bn, v, f, t))
        return out

    def importance(V):
        f, z, x = -V[:, 1], V[:, 2], V[:, 0]; w = np.full(len(V), .30); w[f < -.45] = .32; w[x > .09] = .55; w[(x > .1) & (z < .024)] = .80; w[f > .20] = .50; w[f > .275] = .84; w[f > .315] = .92; return w

    def chart_rules(c, p, n):
        c = c.copy(); x, f, z = p[:, 0], -p[:, 1], p[:, 2]; ca, sa = np.cos(HA), np.sin(HA); hf = (f - HP[0]) * ca + (z - HP[1]) * sa; nz = n[:, 1] * sa + n[:, 2] * ca
        for g in ('hind', 'fore'): k = c == g; c[k & (n[:, 2] < -.30) & (z > .036) & (x < .105)] = 'in_' + g; c[k & (n[:, 0] < -.35) & (z > .020)] = 'in_' + g
        c[(np.isin(c, ['body', 'neck', 'tail'])) & (n[:, 2] < -.62) & (hf < -.02)] = 'under'; c[(z < .0052) & (n[:, 2] < -.55)] = 'sole'; c[(c == 'head') & (nz < -.5) & (hf > .02)] = 'palate'; c[(c == 'jaw') & (nz > .5)] = 'tongue'; return c

    def clips(rig, Clip):
        from creature_lizard import lizard
        W = {'hind.L': 0, 'fore.R': .93, 'hind.R': .5, 'fore.L': .43}; R = {'hind.L': 0, 'fore.R': .97, 'hind.R': .5, 'fore.L': .47}; n = -6 if S else 0
        return lizard(rig, Clip, dict(k=.165, shut=OPEN + (1.8 if S else .8), drop=.04, belly=.050, trunk=.36, chest=.85, tongue=(.024, .001),
            idle=dict(T=10, neck=10 + n, head=-6, yaw=24, flicks=[.27, .62]), bask=dict(T=18, neck=2 + n, down=20 + n, head=0, level=17 + n, bend=9, coil=-30, yaw=16, sag=0, hind=(.012, -.055, 24), fore=(.012, .0, 12), uneven=.5),
            graze=dict(T=7, bow=6, head=-10, z=.012, sweep=12, dig=0, nibble=9, flicks=[.10, .52], note='scrapes weed off the rock' if S else 'crops leaves'),
            walk=dict(v=.42, T=.92, phase=W, duty={'hind': .68, 'fore': .67}, lift={'hind': .030, 'fore': .030}, toe={'hind': 13, 'fore': 11}, foot={'hind': 42, 'fore': 34}, width={'hind': .008, 'fore': .006}, shift={'hind': .0, 'fore': -.010}, swing=17, bend=.9, bob=.02, roll=2.6, drop=.05, neck=6, head=-4, flicks=[.30], wave=.62, out=2),
            run=dict(v=2.4, T=.28, fps=50, phase=R, duty={'hind': .37, 'fore': .36}, lift={'hind': .045, 'fore': .042}, toe={'hind': 16, 'fore': 14}, foot={'hind': 50, 'fore': 42}, width={'hind': .012, 'fore': .008}, shift={'hind': .0, 'fore': -.006}, swing=23, bob=.05, roll=4.5, drop=.05, neck=10, head=-6, up=[.006, .014, .022, .026, .028, .028], wave=.74, tail=.95, out=2, note='a scuttle: the tail off the ground, whipping'),
            look=dict(T=8, neck=26 + n, head=-14, body=8, roll=7, flicks=[.18, .58]), call=dict(T=4.5, neck=14, head=-4, gape=0, swell=.07, bag=.25 if S else .55, body=5, arch=0, bob=17, lash=8, note='bobs its head at the next rock' if S else 'bobs its head, the flap spread'),
            swim=dict(T=.9, v=.8, swing=14, neck=14, head=-8, level=.95, hind=(-.045, -.62, .40, -25), fore=(-.040, -.56, .42, -20))))

    def paint(X):
        from creature_skin import hexc, mix
        from creature_common import hide, finish, mouthpaint, hardpaint
        from creature_lizard import small, wet
        z, f, d, s, c, x = X.z, X.f, X.dorsal, X.s, X.chart, X.x; ca, sa = np.cos(HA), np.sin(HA); hf = (f - HP[0]) * ca + (z - HP[1]) * sa; hz = -(f - HP[0]) * sa + (z - HP[1]) * ca; one_ = np.ones((len(z), 3))
        head = np.isin(c, ['head', 'jaw', 'palate', 'tongue']); hm = np.where(head, smooth(-.02, .015, hf), 0); limb = (np.char.find(c, 'hind') >= 0) | (np.char.find(c, 'fore') >= 0) | (c == 'sole'); lm = X.soft(limb, .05); trunk = np.isin(c, ['body', 'under', 'neck', 'tail', 'tail3']); tail = smooth(-.28, -.36, f) * trunk
        size = np.where(trunk, .0036 + .0008 * tail, .0035); lipz = -.0165 if S else -.0180; size = np.where(head, .0021 + (.0022 if S else .0024) * smooth(.052, .078, hf) * (c == 'head') + (.0018 if S else .0007) * smooth(.012, .024, hz) + .0016 * smooth(.0065, .0025, np.abs(hz - lipz)) * smooth(.012, .03, hf), size); size = np.where(c == 'neck', .0023 + .0013 * smooth(-.004, -.075, hf), size); size = np.where(limb & (z < .035), .0032, size)
        h, crease, dome, r, _, st, sr = hide(X, size, {'hind': (.082, .030), 'fore': (.078, .027)}, rel=.20 if S else .155, fold=.62, bead=.95, even=True); h = np.asarray(h, float)
        nk = X.soft(c == 'neck', .05) * (1 - hm); wob = X.noise(.035, 3) - .5; n_ = X.folds(s + .012 * wob, .0105, 9, 2.8, 0, 11) * nk * (1 - .6 * smooth(.4, 1, d)); arm = np.clip(X.near(.045, .165, .110, .062) + X.near(.040, -.232, .110, .066), 0, 1); a1 = X.folds(f + .4 * z, .0085, 7, 3, 1, 51) * arm; fl = X.folds(z + .02 * wob, .0115, 9, 3.2, 1, 23) * np.isin(c, ['body', 'under']) * (1 - smooth(.25, .7, np.abs(d + .15)))
        h -= .0015 * n_ + .0011 * a1 + .0008 * fl; crease = np.clip(crease + .8 * n_ + .6 * a1 + .4 * fl, 0, 1)
        rr = np.abs(np.mod(s / .0062, 1) - .5) * 2; h += tail * .0006 * (1 - smooth(.72, 1, rr)); crease = np.clip(crease + tail * .55 * smooth(.80, 1, rr), 0, 1)          # the tail's scales stand in rings
        m1, m2, m3 = X.noise(.09, 4), X.noise(.03, 4, 1), X.noise(.17, 3, 1, o=9)
        if S:
            col = mix(hexc('34322f') * one_, hexc('201f1e')[None], smooth(-.3, .9, d + 1.2 * (m1 - .5))); red = smooth(.50, .68, m3 + .10 * (1 - np.abs(d)) - .06 * lm) * trunk * smooth(-.01, -.09, hf + .05 * (m2 - .5)); col = mix(col, hexc('55312a')[None], .42 * red); gr = smooth(.55, .70, X.noise(.14, 3, 0, o=40) + .10 * smooth(.2, .9, d)); col = mix(col, hexc('4b5844')[None], .45 * gr * trunk); col = mix(col, hexc('6a655c')[None], .30 * smooth(.54, .70, .35 * m2 + .40 * X.noise(.052, 5, 1, o=60) + .25 * X.noise(.006, 3, 0, o=70))); col = mix(col, hexc('4a443c')[None], .5 * smooth(-.4, -.95, d) * trunk)
            salt = smooth(.50, .66, X.noise(.022, 4, 1) * .55 + X.noise(.007, 3) * .45 + .12 * smooth(.0, .06, hf) * smooth(.0, .02, hz) + .06 * (dome - .5)) * hm * smooth(-.014, .006, hz); col = mix(col, hexc('a49f94')[None], .62 * salt); h += .0007 * salt * X.noise(.004, 2)
            dust, tongue_, lids = '6f6a60', ('6a3f3c', '8c5a54'), ('2c2a27', '4a4742'); iris, hornc, cl = '4b2c18', ('5a5650', '9a958a'), ('2a2724', '100f0e')
        else:
            col = mix(hexc('66803a') * one_, hexc('4e6b39')[None], smooth(-.3, .9, d + 1.1 * (m1 - .5))); col = mix(col, hexc('5b8a77')[None], .40 * smooth(.50, .70, m3)); col = mix(col, hexc('a2a765')[None], .60 * smooth(-.25, -.9, d + .3 * (m2 - .5)) * trunk)
            # dark bars down the flanks, broad black bands round the tail, rust on the shoulders and forelegs
            bar = smooth(.42, .80, np.abs(np.mod((f + .10 * (m1 - .5) + .10 * z) / .062, 1) - .5) * 2) * np.isin(c, ['body', 'neck']) * smooth(-.65, .1, d) * smooth(.32, .60, m1 + .15); col = mix(col, hexc('2c3322')[None], .62 * bar)
            band = smooth(.38, .52, np.abs(np.mod((f + .010 * (m1 - .5)) / .104, 1) - .5) * 2) * smooth(-.34, -.44, f) * trunk; col = mix(col, mix(hexc('a59a5e') * one_, hexc('8f8a55')[None], m2), .60 * tail * smooth(-.34, -.55, f)); col = mix(col, hexc('23241c')[None], .86 * band)
            rust = np.clip(X.near(.05, .165, .12, .12) * 1.2, 0, 1) * smooth(.36, .60, m2 * .5 + m1 * .5); col = mix(col, hexc('9a6a33')[None], .55 * np.maximum(rust, .7 * X.soft(np.char.find(c, 'fore') >= 0, .04) * smooth(.40, .62, m1)))
            col = mix(col, mix(hexc('6f8a52') * one_, hexc('90a07c')[None], smooth(.0, .09, hf + .05 * (m2 - .5))), .66 * hm); col = mix(col, hexc('5c8577')[None], .35 * hm * smooth(.5, .66, m1)); col = mix(col, hexc('4c5f36')[None], .45 * hm * smooth(.52, .66, X.noise(.016, 3, 1))); pl = X.near(*H(.0445, .006, -.0275), .0165); sh = np.clip(pl * 3.2 - .9, 0, 1) * (c == 'head'); col = mix(col, mix(hexc('a9b78e') * one_, hexc('c6cbb0')[None], smooth(.25, .6, pl) * (.6 + .8 * (m2 - .2))), .85 * sh); ed = np.clip(1 - np.abs(pl - .28) / .10, 0, 1) * (c == 'head') * (x > .034); col = mix(col, hexc('4b5a3a')[None], .55 * ed); dome = np.where(sh > .5, 1, dome); crease = crease * (1 - sh); h = h * (1 - sh)
            pq = np.linalg.norm((X.p - P(*H(.0465, .006, -.0275))) * [0, 1, 1], axis=1) / .0122; on = (c == 'head') & (x > .034); a_ = np.arctan2(X.p[:, 2] - H(.04, .006, -.0275)[2], X.f - H(.04, .006, -.0275)[1]); ir = .5 + .5 * np.sin(5.2 * pq + 2.6 * np.sin(a_ + .6) + 5 * X.noise(.010, 2)); i2 = .5 + .5 * np.sin(3.1 * pq - 2 * a_ + 6 * X.noise(.014, 2, 1)); pearl = mix(mix(hexc('92a487') * one_, hexc('b9918f')[None], .80 * ir), hexc('5f97a6')[None], .75 * i2 * (1 - .45 * ir)); inn = (1 - smooth(.86, .96, pq)) * on; rim = np.exp(-((pq - 1.0) / .075) ** 2) * on; col = mix(col, pearl * (.90 + .16 * (1 - np.clip(pq, 0, 1) ** 2))[:, None], .92 * inn); col = mix(col, hexc('5f7350')[None], .8 * rim); PEARL = inn; h = h + .0011 * inn * (1 - np.clip(pq, 0, 1) ** 2) + .0005 * rim - .0004 * np.exp(-((pq - 1.16) / .06) ** 2) * on
            flap = X.near(0, .325, .130, .085) * np.isin(c, ['neck', 'under']) * (x < .012) * (z < .165); col = mix(col, hexc('a99a5c')[None], .5 * flap); col = mix(col, hexc('5a5a34')[None], .35 * flap * smooth(.5, .65, m2))
            dust, tongue_, lids = '94915c', ('9c4a4a', 'c27870'), ('6d7d50', '95a176'); iris, hornc, cl = '8a6428', ('5f7448', 'a9ab7a'), ('3a3228', '15120f')
        eye_ = X.near(*EYE['c'], .019) * hm; col = mix(col, hexc('26241c')[None], .45 * np.clip(eye_ * 1.4 - .4, 0, 1)); nos = X.near(*H(.0225, .089, .003), .0065) * hm; col = mix(col, hexc('15120f')[None], np.clip(nos * 1.5 - .3, 0, 1)); eq = np.linalg.norm((X.p - P(*H(.042, .001, 0))) * [0, 1, 1] / [1, .0062, .0078], axis=1); eon = (c == 'head') & (x > .03); ear = (1 - smooth(.80, .98, eq)) * eon; erim = np.exp(-((eq - 1.08) / .10) ** 2) * eon; drum = mix(hexc('221f1c' if S else '4a4532') * one_, hexc('37312b' if S else '776b4c')[None], np.clip(1 - eq, 0, 1) + .3 * (m2 - .5)); col = mix(col, drum, .95 * ear); col = mix(col, hexc('5a554d' if S else '8a9a68')[None], .55 * erim); h = h * (1 - ear) + .0007 * erim + .0005 * ear * (1 - np.clip(eq, 0, 1) ** 2); crease = crease * (1 - ear); one = np.clip(ear + (0 if S else sh), 0, 1) > .4; r = np.where(one, .5, r); dome = np.where(one, .9, dome)
        col = np.where((r > .90)[:, None], col * 1.09, col); col = finish(X, col, r, dome, crease, dust, .055); rough = (.72 if S else .66) + .10 * crease - .08 * dome; rough = rough + (.34 - rough) * ear * .8; rough = rough if S else rough + (.24 - rough) * PEARL; col, h, rough = mouthpaint(X, col, h, rough, 'b9706a', '7a3c3c'); col, h, rough = hardpaint(X, col, h, rough, iris, claw=cl, hornc=hornc, pupil='round'); col, h, rough = wet(X, col, h, rough, '15130f'); return small(X, col, h, rough, lids, tongue_)

    DATA = dict(name='Shore iguana' if S else 'Green iguana', kind='iguana of the sea rocks' if S else 'iguana of the river banks', what='the heap of black rocks that has eyes' if S else 'the green one with the comb, on the log over the water', length_m=1.6 if S else 1.98, height_m=.26 if S else .29, hip_height_m=.125, mass_kg=9 if S else 8, speeds=dict(walk=.42, run=2.4), herd=dict(min=2, max=7, young=0, spacing_m=1.6), habitat=['rocks by the sea'] if S else ['river banks', 'logs and low branches'], diet='weed off the rocks' if S else 'leaves and fruit',
        senses=dict(notice_m=45, look_m=40, wake_m=30, flee_m=14, foot_notice_m=13, foot_warn_m=0, foot_flee_m=5.5), group_speed_variation=.10, turn_radius_m=.9, swim_draft_m=.135, behaviour='Lies in the sun in company, bobs its head at the others. Watches you come, then is gone, tail last, into the water.', sounds=[dict(id='step', what='a scuttle over rock' if S else 'a scuttle through dry leaves', clips=['run'], hear_m=18), dict(id='call', what='a short sneeze of salt' if S else 'a short huff', clips=['call'], hear_m=18), dict(id='crop', what='tearing weed' if S else 'tearing leaves', clips=['graze'], hear_m=8)])
    return dict(ID='iguana_shore' if S else 'iguana', VOXEL=.0020, SIZE=.66, EYE=EYE, LOOK=LOOK, LID=100, MOUTH_BACK=H(0, .022, -.02), MOUTH_FRONT=H(0, .086, -.02), J=J, TIP=TIP, PARTS=PARTS, hard=hard, TRIS=(5450, 1700, 520, 130), REGION=(1024, 2048), TURNS=(0, 30, 60, 90, 120, 150), DENSITY={'head': 2.2, 'jaw': 1.8, 'palate': .7, 'tongue': .7, 'neck': 1.25, 'tail3': .75, 'under': .75, 'eye+': 3.2, 'eye-': .5, 'lid+': 1.1, 'sole': .5, 'hind': 1.1, 'fore': 1.1, 'in_hind': .8, 'in_fore': .8, 'comb': .55, 'comb+': .55, 'tongue+': 1, **{f'{a}c{i}': .9 for a in 'hf' for i in range(5)}},
                BREATH=((0, -.02, .125), (.18, .17, .12), .65), RELAX=5, KEEP=1.0, importance=importance, chart_rules=chart_rules, LEGS={'hind': (['thigh', 'shin', 'foot', 'toes'], 1), 'fore': (['arm', 'fore', 'hand', 'fingers'], -1)}, clips=clips, paint=paint, MATERIAL='creatures.Iguanas', ATLAS='iguanas', CELL=(2048, 2048, 1024 if S else 0, 0, 1024, 2048), LOD_M=[9, 26, 85, 420], DATA=DATA)


globals().update(make(False))
