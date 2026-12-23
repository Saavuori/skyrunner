# The small fast one: a feathered pack hunter, 2.3 m long and 28 kg, hip-high to a person. A paravian: long legs with a raised
# claw on the inner toe, real wings folded on the forearms, a frond of a tail, body feathers down to the ankles, scaled
# feet. The feathers are what fossils of its kin show; the colours are ours.
import numpy as np
from creature_core import Tube, Ell, P, horn, ball, orient, smooth, normalize

ID = 'runner'; VOXEL = .0034; SIZE = .85
HP = np.array([.70, 1.145]); HA = np.radians(-12)


def H(x, f, z): c, s = np.cos(HA), np.sin(HA); return (x, HP[0] + f * c - z * s, HP[1] + f * s + z * c)


J = {'root': (None, 0, 0, 0), 'hips': ('root', 0, -.02, .79), 'spine1': ('hips', 0, .13, .79), 'chest': ('spine1', 0, .28, .80), 'breath': ('spine1', 0, .18, .73),
     'neck1': ('chest', 0, .42, .85), 'neck2': ('neck1', 0, .52, .95), 'neck3': ('neck2', 0, .60, 1.05), 'head': ('neck3',) + H(0, 0, 0), 'jaw': ('head',) + H(0, .03, -.032),
     'tail1': ('hips', 0, -.20, .79), 'tail2': ('tail1', 0, -.43, .80), 'tail3': ('tail2', 0, -.70, .82), 'tail4': ('tail3', 0, -.98, .85),
     'thigh.L': ('hips', .075, -.01, .73), 'shin.L': ('thigh.L', .105, .17, .51), 'foot.L': ('shin.L', .09, -.06, .27), 'toes.L': ('foot.L', .09, .025, .045),
     'arm.L': ('chest', .085, .37, .765), 'fore.L': ('arm.L', .125, .245, .675), 'hand.L': ('fore.L', .135, .40, .625)}
TIP = {'head': H(0, .30, -.012), 'jaw': H(0, .27, -.055), 'tail4': (0, -1.30, .88), 'toes.L': (.09, .185, 0), 'hand.L': (.125, .51, .56), 'breath': (0, .18, .60)}
PARTS = [
    Tube('axis', [(0, -1.22, .87, .008, .008, .008), (0, -.98, .85, .020, .022, .022), (0, -.70, .82, .031, .035, .036), (0, -.43, .80, .048, .055, .06), (0, -.20, .79, .078, .080, .10), (0, -.02, .78, .102, .095, .135), (0, .15, .775, .112, .10, .155), (0, .29, .795, .100, .098, .145),
                  (0, .40, .845, .084, .092, .122), (0, .50, .935, .068, .078, .094), (0, .585, 1.035, .057, .064, .072), (0, .655, 1.11, .047, .050, .057), (0, .70, 1.14, .036, .036, .040)],
         k=.05, n=220, soft=.045, bones=['tail4', 'tail3', 'tail2', 'tail1', 'hips', 'spine1', 'chest', 'neck1', 'neck2', 'neck3'], sections=[('tail', (0, -.22, .79)), ('body', (0, .40, .845)), ('neck', None)]),
    Tube('thigh', [(.05, -.05, .80, .05, .09, .095), (.088, .0, .72, .066, .10, .105), (.102, .09, .61, .056, .072, .08), (.106, .165, .515, .038, .043, .046)], k=.05, bones=['thigh.L'], n=36, soft=.028, group='hind'),
    Tube('shin', [(.106, .16, .53, .034, .038, .042), (.102, .10, .46, .032, .032, .046), (.094, .0, .345, .021, .021, .028), (.09, -.055, .275, .0185, .02, .021)], k=.025, bones=['shin.L'], n=30, soft=.018, group='hind'),
    Tube('foot', [(.09, -.062, .285, .0165, .0175, .018), (.09, -.03, .18, .0145, .0145, .015), (.09, .01, .08, .0165, .0165, .017), (.09, .03, .043, .022, .02, .019)], k=.014, bones=['foot.L', 'toes.L'], n=30, soft=.012, group='foot'),
    Tube('toeM', [(.093, .02, .038, .0145, .0145, .0145), (.098, .085, .021, .0135, .0135, .0165), (.10, .15, .014, .009, .009, .012)], k=.011, bones=['toes.L'], n=20, soft=.01, group='foot'), Tube('toeO', [(.10, .015, .036, .0135, .0135, .0135), (.125, .07, .020, .012, .012, .0155), (.14, .125, .013, .0085, .0085, .011)], k=.011, bones=['toes.L'], n=20, soft=.01, group='foot'),
    Tube('toeI', [(.079, .02, .042, .0125, .0125, .0125), (.068, .055, .046, .0115, .0115, .0115), (.063, .075, .066, .010, .010, .010)], k=.011, bones=['toes.L'], n=20, soft=.01, group='foot'),
    Tube('shoulder', [(.055, .30, .82, .035, .055, .055), (.085, .35, .765, .038, .045, .045), (.105, .30, .72, .03, .034, .036)], k=.04, bones=['chest', 'arm.L'], n=24, soft=.02, group='fore'),
    Tube('arm', [(.088, .365, .765, .027, .032, .034), (.11, .30, .715, .024, .028, .03), (.125, .248, .677, .019, .021, .022)], k=.02, bones=['arm.L'], n=24, soft=.014, group='fore'),
    Tube('fore', [(.125, .246, .678, .019, .02, .021), (.131, .32, .652, .0165, .016, .017), (.135, .40, .625, .011, .011, .011)], k=.014, bones=['fore.L'], n=24, soft=.012, group='fore'), Tube('hand', [(.135, .40, .625, .011, .0105, .0105), (.132, .455, .597, .0105, .009, .009), (.126, .505, .563, .006, .006, .006)], k=.01, bones=['hand.L'], n=18, soft=.01, group='fore'),
    Tube('skull', [H(0, -.03, -.004) + (.035, .034, .04), H(0, .02, .004) + (.041, .040, .041), H(0, .07, .006) + (.037, .038, .036), H(0, .13, -.001) + (.0245, .029, .027), H(0, .20, -.008) + (.018, .021, .021), H(0, .265, -.014) + (.013, .014, .015), H(0, .298, -.02) + (.008, .007, .009)], k=.012, bones=['head'], n=50, soft=.008, group='head'),
    Ell('brow', H(.032, .075, .029), (.008, .022, .006), k=.01, group='head'), Ell('socket', H(.042, .072, .012), (.009, .0135, .0115), k=.006, sub=True, group='head'), Ell('nostril', H(.0145, .268, -.006), (.004, .009, .004), k=.004, sub=True, group='head'),
    Tube('jaw', [H(0, .0, -.044) + (.028, .012, .017), H(0, .06, -.050) + (.0265, .014, .015), H(0, .13, -.052) + (.019, .010, .012), H(0, .21, -.054) + (.0135, .008, .009), H(0, .272, -.055) + (.008, .005, .006)], k=.005, bones=['jaw'], n=36, soft=.004, group='jaw'), Ell('throat', H(0, -.02, -.035), (.03, .05, .028), pitch=22, k=.022, group='head', bone='head')]
EYE = dict(c=H(.0315, .072, .011), r=.0125); LOOK = (1, -.6, .02); MOUTH_BACK = H(0, .075, -.03)


def feather(base, tip, n, w, segs, curl=0.0, off=.0012):
    """A vane with both its faces: [(verts, faces, t (along, across))] top and bottom."""
    b, e = P(*base), P(*tip); d = e - b; L = np.linalg.norm(d); d = d / L; n = normalize(np.array([n[0], -n[1], n[2]], float)); n = normalize(n - d * (n @ d)); s = np.cross(d, n); out = []; prof = {3: (.35, 1, .8), 2: (.5, 1), 1: (.8,)}[segs]
    for sg in (1, -1):
        V, t, F = [], [], []
        for i, p_ in enumerate(prof):
            u = i / segs; c = b + d * L * u - n * curl * L * u * u + n * off * sg
            V += [c - s * w * p_ * .42, c + s * w * p_ * .58]; t += [(u, -1), (u, 1)]
        V.append(e - n * curl * L + n * off * sg); t.append((1, 0)); k = len(V) - 1
        for i in range(segs - 1): F.append((2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2))
        F.append((k - 2, k - 1, k)); F = F if sg > 0 else [tuple(reversed(f)) for f in F]; V = np.array(V); a, b_, c_ = V[list(F[0][:3])]
        if np.dot(np.cross(b_ - a, c_ - a), n) * sg < 0: F = [tuple(reversed(f)) for f in F]
        out.append((V, F, np.array(t, float)))
    return out


def hard(lod):
    out = []; sg = [3, 2, 1, 0][lod]
    if lod < 2: v, f, t = ball(EYE['c'], EYE['r'], *[(10, 6), (5, 3)][lod]); out.append(('eye', 'eye', 'head', v, f, t))
    if lod < 2:
        r, q = [(3, 6), (2, 3)][lod]
        for nm, c in (('sickle', ([(.063, .072, .064), (.061, .098, .085), (.060, .125, .070), (.060, .130, .042)], [.010, .0085, .006, 0])), ('claw0', ([(.10, .145, .015), (.101, .168, .014), (.102, .188, .003)], [.0085, .0065, 0])), ('claw1', ([(.139, .12, .014), (.143, .142, .013), (.147, .158, .003)], [.0075, .006, 0]))):
            v, f, t = horn(*c, q, r); out.append((nm, 'claw', 'toes.L', v, orient(v, f), t))
    if lod == 0:
        for i, (x, a, b) in enumerate(((.134, .505, .567), (.121, .50, .558))): v, f, t = horn([(x, a, b), (x, a + .016, b - .014), (x, a + .012, b - .04)], [.006, .0045, 0], 4, 2); out.append((f'fclaw{i}', 'claw', 'hand.L', v, orient(v, f), t))
        for i in range(9):
            u = (i + .5) / 9; f0 = .282 - .17 * u; x = np.interp(f0, [.1, .2, .29], [.024, .0145, .008]); v, f, t = horn([H(x, f0, -.030), H(x, f0 - .004, -.044)], [.0032, 0], 3, 1); out.append((f'tu{i}', 'tooth', 'head', v, orient(v, f), t))
    if lod < 3:
        # the wing: flight feathers from the hand and the forearm, fanned back and down, coverts over their roots
        nh, nf, nt = [(5, 7, 9), (3, 4, 5), (2, 2, 3)][lod]; wd = [1, 1.6, 2.6][lod]; k = 0
        for i in range(nh):
            u = i / max(nh - 1, 1); b = np.array([.135 + .002 * u, .49 - .085 * u, .572 + .050 * u]); L = .235 + .045 * np.sin(np.pi * (.25 + .6 * u)); d = normalize(np.array([.20 - .10 * u, -.80 - .5 * u, -.62 + .42 * u])); out += [(f'fh{i}{"ab"[j]}', 'feather', 'hand.L', *g) for j, g in enumerate(feather(b, b + d * L, (1, .15, .3), .054 * wd, sg, .10, .0008 + .0011 * i))]
        for i in range(nf):
            u = i / max(nf - 1, 1); b = np.array([.137 - .008 * u, .40 - .15 * u, .625 + .050 * u]); L = .255 - .075 * u; d = normalize(np.array([.10 - .03 * u, -1.2, -.12 + .02 * u])); out += [(f'ff{i}{"ab"[j]}', 'feather', 'fore.L', *g) for j, g in enumerate(feather(b, b + d * L, (1, .1, .35), .056 * wd, sg, .09, .0063 + .0011 * i))]
        for i in range(nt):       # the tail's frond, a pair at a time, longer to the end
            u = i / max(nt - 1, 1); f0 = -.50 - .74 * u; z0 = np.interp(f0, [-1.22, -.98, -.70, -.43], [.87, .85, .82, .80]); L = .15 + .14 * u; a = np.radians(52 - 40 * u); b = np.array([.012 * (1 - .7 * u), f0, z0]); d = np.array([np.sin(a), -np.cos(a), .03]); out += [(f'ft{i}{"ab"[j]}', 'feather', 'tail4' if f0 < -.98 else 'tail3' if f0 < -.70 else 'tail2', *g) for j, g in enumerate(feather(b, b + d * L, (0, 0, 1), .066 * wd, sg, .05, .001 + .0008 * i))]
        if lod < 2:
            for i in range([5, 3][lod]): u = i / [4, 2][lod]; b = np.array(H(.004, .055 - .075 * u, .040 - .004 * u)); d = np.array([.10, -.80 - .1 * u, .75 - .75 * u]); out += [(f'fc{i}{"ab"[j]}', 'feather', 'head', *g) for j, g in enumerate(feather(b, b + normalize(d) * (.07 + .025 * u), (.9, .3, .3), .024 * wd, sg, .12))]
    return out


TRIS = (3000, 760, 230, 74); REGION = (640, 1024); DENSITY = {'head': 1.7, 'jaw': 1.4, 'palate': .8, 'tongue': .8, 'eye+': 2.8, 'eye-': .4, 'sole': .5, 'in_hind': .7, 'in_foot': .8, 'in_fore': .6, **{f'f{a}{i}b': .6 for a in 'hftc' for i in range(9)}}
FAR = 1.0      # the furthest model from the next one, by creature_mesh.far (the head's importance times this)
BREATH = ((0, .18, .75), (.19, .22, .18), .7); RELAX = 5


def importance(V):
    f, z = -V[:, 1], V[:, 2]; w = np.full(len(V), .36); w[z < .3] = .62; w[f < -.45] = .45; w[f > .45] = .55; w[f > .68] = .86; w[(V[:, 0] > .115) & (z > .5)] = .6; return w


def chart_rules(c, p, n):
    c = c.copy(); f, z = -p[:, 1], p[:, 2]; ca, sa = np.cos(HA), np.sin(HA); hf = (f - HP[0]) * ca + (z - HP[1]) * sa; nz = n[:, 1] * sa + n[:, 2] * ca; xm = np.interp(z, [0, .27, .51, .73], [.09, .09, .106, .09]); k = (c == 'hind') | ((c == 'foot') & (z > .05)); i = k & (n[:, 0] < -.05) & (p[:, 0] < xm + .015); c[i] = np.array(['in_' + q for q in c[i]], object)
    c[(c == 'fore') & (n[:, 0] < -.05)] = 'in_fore'; c[(z < .012) & (n[:, 2] < -.5)] = 'sole'; c[(c == 'head') & (nz < -.45) & (hf > .07)] = 'palate'; c[(c == 'jaw') & (nz > .45)] = 'tongue'; return c


LEGS = {'hind': (['thigh', 'shin', 'foot', 'toes'], 1)}


def arms(c, nm=''):
    e = {'walk': 1, 'run': 2.2}.get(nm, .5)
    for s, g in (('L', 1), ('R', -1)): c.add('arm.' + s, pitch=(-6 if nm != 'run' else -14) + 3 * e * c.sin(2, .1), roll=g * (3 if nm != 'run' else 16) + g * 3 * e * c.sin(2, .3), yaw=g * (0 if nm != 'run' else -10)); c.add('fore.' + s, pitch=3 * e * c.sin(2, .2)); c.add('hand.' + s, pitch=3 * e * c.sin(2, .3))


def clips(rig, Clip):
    from creature_common import standard
    W = {'hind.L': 0, 'hind.R': .5}
    return standard(rig, Clip, dict(k=.18, q=.62, shut=9.5, arms=arms, neckw=[1, 1, .9], tail=0, tailsway=2.0,
        idle=dict(T=7, yaw=34, head=0, tail=2.5, snap=True), graze=dict(T=5, w=[1.4, 1.2, .9], head=34, z=.05, bow=16, lean=26, drop=.55, sweep=10, fade=.5, tail=2),
        walk=dict(v=1.15, T=.70, phase=W, duty={'hind': .60}, lift={'hind': .13}, toe={'hind': 45}, foot={'hind': 16}, rock={'hind': 26}, width={'hind': .045}, swingtoe={'hind': 16}, bob=.08, bobph=.60, sway=.9, nod=2.6, drop=.08),
        run=dict(v=7.6, T=.37, fps=60, phase=W, duty={'hind': .29}, lift={'hind': .23}, toe={'hind': 62}, foot={'hind': 30}, rock={'hind': 36}, width={'hind': .065}, swingtoe={'hind': 16}, bob=.16, bobph=.62, drop=.30, effort=1.4, sway=.6, nod=1.0, neck=-9, head=6, tail=2, pitch=-5, note='wings half open for balance; both feet are off the ground twice a stride'),
        look=dict(T=4, neck=12, head=12, yaw=26, roll=22, body=9), call=dict(T=2.2, neck=10, head=16, gape=26, body=6, shake=1.6, tail=7, open=[(0, 0), (.24, 0), (.30, 1), (.37, .2), (.43, 1), (.50, .2), (.56, 1), (.66, .7), (.76, 0)], note='three rising barks between 26% and 72%')))


def paint(X):
    from creature_skin import hexc, mix, noise
    from creature_common import finish, mouthpaint, hardpaint
    z, f, d, s = X.z, X.f, X.dorsal, X.s; ca, sa = np.cos(HA), np.sin(HA); hz = -(f - HP[0]) * sa + (z - HP[1]) * ca; hf = (f - HP[0]) * ca + (z - HP[1]) * sa; c = X.chart; hm = smooth(-.03, .03, hf) * np.isin(c, ['neck', 'head', 'jaw', 'palate', 'tongue']); leg = np.char.find(c, 'hind') >= 0
    scaly = np.maximum(np.isin(c, ['foot', 'in_foot', 'sole']) * 1.0, leg * (1 - smooth(.27, .32, z))); bare = np.clip(hm * smooth(.10, .16, hf), 0, 1)
    flow = np.stack([0 * f, np.where(leg, .45, 1.0), np.where(leg, -1.0, -.30 - .25 * (d < .3))], 1); nk = c == 'neck'; flow[nk] = [0, .75, -.75]; flow[np.isin(c, ['head', 'jaw'])] = [0, 1, -.12]; A, B, r, hh = X.plumes(.052, .024, flow); a2, b2, r2, h2 = X.plumes(.022, .010, flow, 1); sm = np.clip(np.maximum(hm, nk * smooth(.52, .62, f)), 0, 1); A, B, r, hh = [u + (v - u) * (sm > .5) for u, v in ((A, a2), (B, b2), (r, r2), (hh, h2))]
    barb = noise(np.stack([(A * 5 + np.abs(B) * 1.6) * 9, B * 0 + r * 40, A * 0], 1) + 3); h = np.where(sm > .5, .0009, .0021) * hh + .00025 * barb; dome, rs, e = X.scales(np.where(z < .3, .0055, .0065), 4); band = X.folds(z, .009, 8, 1.6) * (z > .05) * (X.n[:, 1] < .3); sk = np.maximum(scaly, bare); h = h * (1 - sk) + sk * (.0007 * dome - .0009 * band * scaly)
    wv = d + .5 * (X.noise(.12, 4, 1) - .5); col = mix(hexc('6b5033') * np.ones((len(f), 3)), hexc('7f6340')[None], X.noise(.2, 3)); col = mix(col, hexc('23302f')[None], smooth(.0, .55, wv) * .95); col = mix(col, hexc('d8c49a')[None], (1 - smooth(-.75, -.15, wv)) * np.where(leg, .15, .9)); gl = smooth(.45, .75, X.noise(.09, 3, 1, o=9)) * smooth(.2, .6, wv); col = mix(col, hexc('2f5a5c')[None], .55 * gl)
    nb = smooth(.50, .58, noise(np.stack([s / .055, s * 0, s * 0], 1) + 6, 1)) * nk * smooth(-.4, .2, d); col = mix(col, hexc('1a2021')[None], .7 * nb); face = mix(hexc('1f2726') * np.ones_like(col), hexc('d8c49a')[None], .9 * (1 - smooth(-.018, .0, hz))); face = mix(face, hexc('b0532a')[None], .85 * X.near(*H(.04, .035, .0), .042)); col = mix(col, face, hm); col = mix(col, hexc('5a4a3a')[None], bare * .8); col = mix(col, hexc('121211')[None], .8 * X.near(*EYE['c'], .022) * hm)
    fr = 1 - sk; col = col * (1 + fr * (-.16 + .30 * r + .16 * (A - .6)))[:, None]; col = mix(col, col * 1.45 + .03, fr * .5 * smooth(.80, .97, A)); col = mix(col, col * .55, fr * .5 * (1 - smooth(.02, .16, np.abs(B))) * (sm < .5)); col = mix(col, mix(hexc('8d7440'), hexc('5e4c2e'), rs), scaly); col *= (1 - .3 * band * scaly * .9)[:, None]
    rough = .70 - .10 * gl + .04 * sk; col, h, rough = mouthpaint(X, col, h, rough)
    # the vanes: barred, a pale shaft, barbs slanting out to the edge
    k = X.mat == 'feather'; t, b = X.t[k], X.t2[k]; ch = c[k]; tail = np.char.startswith(ch, 'ft'); crest = np.char.startswith(ch, 'fc'); br = smooth(.42, .58, np.sin(t * np.where(tail, 26, 21) + 2.2 * np.abs(b)) * .5 + .5); v = mix(mix(hexc('2a302c'), hexc('a98f66'), br * .85), hexc('b0532a')[None], (tail & (t > .80)) * .85); v = np.where(crest[:, None], mix(hexc('b0532a') * np.ones_like(v), hexc('20201e')[None], smooth(.6, .9, t)), v)
    under = np.char.endswith(ch, 'b'); v = np.where(under[:, None], v * .8 + .07, v); bb = noise(np.stack([(t * 6 - np.abs(b) * .9) * 11, b * 0 + 2, np.char.str_len(ch) * 0.0 + X.p[k][:, 2] * 5], 1)); sh = 1 - smooth(.03, .11, np.abs(b)); v = v * (.86 + .26 * bb)[:, None]; v = mix(v, hexc('d9cba8')[None], .7 * sh * (t < .9)); col[k] = v; h[k] = .0007 * sh + .00035 * bb - .0012 * np.abs(b) ** 2; rough[k] = .58
    return hardpaint(X, col, h, rough, 'd09a24', claw=('4a4036', '14110f'), pupil='round')


MATERIAL = 'creatures.Hunters'; ATLAS = 'hunters'; CELL = (2048, 2048, 1408, 0, 640, 1024); LOD_M = [12, 38, 110, 420]
DATA = dict(name='Dawnrunner', kind='feathered pack hunter (paravian)', what='flocks that pour through the ferns like water', length_m=2.5, height_m=1.2, hip_height_m=.85, mass_kg=28, speeds=dict(walk=1.15, run=7.6), herd=dict(min=5, max=24, young=0, spacing_m=1.8), habitat=['fern prairie', 'forest edge', 'river bars'], diet='hunts small animals, scavenges',
            senses=dict(notice_m=160, look_m=120, wake_m=100, flee_m=70, foot_notice_m=30, foot_flee_m=9, curious=True), group_speed_variation=.18, turn_radius_m=1.2, behaviour='Curious: a few come close to a parked aircraft and tilt their heads, and scatter if you move fast. From the air the flock turns all together.',
            sounds=[dict(id='step', what='light quick scratch of claws', clips=['walk', 'run'], hear_m=20), dict(id='call', what='three rising barks, taken up by the others', clips=['call'], hear_m=500), dict(id='chirr', what='a soft clicking purr to each other', clips=['idle', 'graze', 'look'], hear_m=20), dict(id='ruffle', what='feathers shaken out', clips=['idle'], hear_m=10)])
