# The dragon: a Komodo dragon half as big again as the biggest alive, 4 m from nose to tail's end and about 200 kg. A low
# heavy barrel slung between bowed legs, a thick neck with loose skin on it, a long flat head with the nostrils near its
# blunt end, a deep tail as long as the rest, and beaded skin the colour of dry mud with rust and paler patches in it.
import numpy as np
from creature_core import Tube, Ell, P, ball, orient, smooth
from creature_lizard import lid, tongue, digit, claw

ID = 'dragon'; VOXEL = .0042; SIZE = 1.45
HP = np.array([1.085, .565]); HA = np.radians(-9)


def H(x, f, z): c, s = np.cos(HA), np.sin(HA); return (x, HP[0] + f * c - z * s, HP[1] + f * s + z * c)


OPEN = 9; JA = np.radians(-OPEN); JP = (.02, -.045)      # the jaw is sculpted open by OPEN degrees about its joint (f, z of the head)


def Jw(x, f, z): c, s = np.cos(JA), np.sin(JA); f, z = f - JP[0], z - JP[1]; return H(x, JP[0] + f * c - z * s, JP[1] + f * s + z * c)


EYE = dict(c=H(.0610, .158, .0290), r=.0150); LOOK = (1, .30, .10); MOUTH_BACK = H(0, .075, -.05); MOUTH_FRONT = H(0, .292, -.05); LID = 100
J = {'root': (None, 0, 0, 0), 'hips': ('root', 0, -.52, .43), 'spine1': ('hips', 0, -.28, .435), 'spine2': ('spine1', 0, .02, .435), 'chest': ('spine2', 0, .32, .44), 'breath': ('spine2', 0, .0, .37),
     'neck1': ('chest', 0, .66, .47), 'neck2': ('neck1', 0, .83, .505), 'neck3': ('neck2', 0, .97, .54), 'head': ('neck3',) + H(0, 0, 0), 'jaw': ('head',) + H(0, *JP), 'tongue': ('jaw',) + Jw(0, .10, -.0495), 'tongue2': ('tongue',) + Jw(0, .20, -.0485), 'throat': ('neck3',) + H(0, -.02, -.07),
     'tail1': ('hips', 0, -.76, .385), 'tail2': ('tail1', 0, -1.06, .29), 'tail3': ('tail2', 0, -1.40, .195), 'tail4': ('tail3', 0, -1.76, .12), 'tail5': ('tail4', 0, -2.10, .068), 'tail6': ('tail5', 0, -2.38, .040),
     'thigh.L': ('hips', .120, -.53, .385), 'shin.L': ('thigh.L', .335, -.375, .310), 'foot.L': ('shin.L', .385, -.615, .100), 'toes.L': ('foot.L', .440, -.505, .032),
     'scap.L': ('chest', .10, .50, .46), 'arm.L': ('scap.L', .145, .560, .360), 'fore.L': ('arm.L', .300, .430, .265), 'hand.L': ('fore.L', .335, .585, .085), 'fingers.L': ('hand.L', .365, .645, .026),
     'lid.L': ('head',) + EYE['c']}
TIP = {'head': H(0, .335, -.02), 'jaw': Jw(0, .315, -.055), 'tongue2': Jw(0, .305, -.055), 'throat': H(0, .10, -.12), 'tail6': (0, -2.62, .026), 'toes.L': (.520, -.350, 0), 'fingers.L': (.385, .775, 0), 'breath': (0, 0, .2), 'lid.L': H(.09, .165, .03)}
def on(f, a, r, sink=.55):
    """A roll of skin on the trunk's own surface: so far forwards, a degrees up from its side, r thick, half sunk in."""
    T = np.array([(-.60, .410, .142, .130, .172), (-.40, .425, .178, .134, .200), (-.12, .430, .222, .142, .232), (.15, .432, .228, .146, .238), (.40, .438, .200, .140, .215), (.60, .458, .164, .126, .180), (.78, .488, .134, .116, .150), (.93, .520, .116, .102, .128), (1.07, .548, .098, .076, .096)]); z, w, u, d = (np.interp(f, T[:, 0], T[:, i]) for i in range(1, 5)); c, s = np.cos(np.radians(a)), np.sin(np.radians(a))
    return (max(0, w * c - r * sink * c), f, z + (u if s > 0 else d) * s - r * sink * s, r * .95, r * .85, r)


def roll(name, f, lean, a0, a1, r, bone, group='neck', k=.022):
    A = np.linspace(a0, a1, 7); return Tube(name, [on(f + lean * (a - (a0 + a1) / 2) / 100, a, r * q) for a, q in zip(A, (.35, .7, .95, 1.05, 1, .8, .5))], k=k, axis=(0, 1, 0), bones=[bone], n=40, soft=.025, group=group)


PARTS = [
    Tube('axis', [(0, -2.60, .024, .007, .010, .010), (0, -2.38, .038, .015, .022, .022), (0, -2.10, .066, .025, .038, .038), (0, -1.76, .118, .037, .056, .056), (0, -1.40, .193, .052, .076, .078), (0, -1.06, .285, .075, .098, .108, 2.1), (0, -.80, .365, .108, .120, .142, 2.1), (0, -.60, .410, .142, .130, .172, 2.1),
                  (0, -.40, .425, .178, .134, .200, 2.15), (0, -.12, .430, .222, .142, .232, 2.2), (0, .15, .432, .228, .146, .238, 2.2), (0, .40, .438, .200, .140, .215, 2.15), (0, .60, .458, .164, .126, .180, 2.1), (0, .78, .488, .134, .116, .150), (0, .93, .520, .116, .102, .128), (0, 1.07, .548, .098, .076, .096), (0, 1.16, .548, .082, .056, .076)],
         k=.07, n=220, soft=.07, bones=['tail6', 'tail5', 'tail4', 'tail3', 'tail2', 'tail1', 'hips', 'spine1', 'spine2', 'chest', 'neck1', 'neck2', 'neck3'], sections=[('tail3', (0, -1.40, .193)), ('tail', (0, -.72, .40)), ('body', (0, .72, .48)), ('neck', None)]),
    # muscle and bone under the skin: the haunch and shoulder, the edge of the hips, the loose skin under the neck
    Ell('haunch', (.105, -.58, .425), (.085, .155, .100), yaw=8, k=.07, group='body', bone='hips', soft=.05), Ell('tailbase', (.055, -.86, .335), (.058, .20, .085), pitch=17, k=.06, group='tail', bone='tail1', soft=.05), Ell('blade', (.120, .50, .475), (.062, .125, .085), yaw=-12, k=.07, group='body', bone='scap.L', soft=.05), Ell('pec', (.085, .60, .345), (.085, .13, .07), k=.07, group='body'),
    Ell('pouch', (.0, .90, .418), (.066, .15, .052), pitch=16, k=.06, group='neck', bone='throat', soft=.035), Ell('nape', (.058, .87, .520), (.040, .13, .050), pitch=14, yaw=-6, k=.045, group='neck'), Ell('belly', (0, .02, .285), (.17, .38, .085), k=.09, group='body', bone='breath', soft=.06),
    Tube('foldring', [(.0, .745, .352, .030, .024, .024), (.080, .742, .390, .022, .022, .022), (.112, .725, .465, .018, .018, .018), (.080, .700, .550, .010, .010, .010)], k=.05, axis=(0, 1, 0), bones=['neck1'], n=28, soft=.03, group='neck'),
    Tube('foldring2', [(.0, .845, .392, .026, .020, .020), (.072, .840, .425, .018, .018, .018), (.090, .825, .490, .012, .012, .012)], k=.045, axis=(0, 1, 0), bones=['neck2'], n=24, soft=.03, group='neck'),
    # the loose skin: rolls round the neck, no two alike, and slack folds along the flank and before the haunch
    roll('slack0', .700, .05, 34, -84, .0190, 'neck1'), roll('slack1', .772, .03, 46, -88, .0165, 'neck1'), roll('slack2', .836, .06, 22, -84, .0180, 'neck2'), roll('slack3', .900, .02, 40, -88, .0145, 'neck2'), roll('slack4', .955, .05, 12, -86, .0150, 'neck3'),
    Tube('flankfold', [on(f_, a_, r_) for f_, a_, r_ in ((.38, -14, .011), (.22, -27, .021), (.02, -33, .025), (-.18, -29, .022), (-.36, -16, .012))], k=.035, bones=['chest', 'spine2', 'spine1', 'hips'], n=60, soft=.05, group='body'), roll('slack5', -.300, .10, 24, -52, .0200, 'spine1', 'body', .03), roll('slack6', -.200, .08, 4, -58, .0150, 'spine1', 'body', .03), roll('slack7', .395, -.08, 10, -56, .0170, 'chest', 'body', .03),
    # hind leg
    Tube('thigh', [(.080, -.550, .395, .112, .112, .112), (.18, -.500, .378, .104, .106, .106), (.27, -.425, .345, .090, .090, .090), (.335, -.376, .312, .070, .070, .070)], k=.07, axis=(0, 1, 0), bones=['thigh.L'], n=36, soft=.045, group='hind'), Ell('calf', (.362, -.440, .240), (.052, .066, .098), pitch=-47, k=.04, group='hind', bone='shin.L', soft=.03),
    Tube('shin', [(.335, -.372, .318, .066, .068, .070), (.358, -.440, .240, .064, .064, .070), (.378, -.540, .150, .050, .049, .052), (.386, -.612, .100, .046, .044, .046)], k=.04, bones=['shin.L'], n=28, soft=.03, group='hind'),
    Tube('foot', [(.385, -.622, .094, .046, .046, .042), (.402, -.590, .060, .050, .042, .044), (.424, -.545, .038, .056, .032, .036), (.448, -.488, .029, .057, .025, .028)], k=.03, bones=['foot.L', 'toes.L'], n=24, soft=.022, group='hind', cap=.5),
    # foreleg: as thick as a man's thigh at the shoulder
    Tube('arm', [(.095, .575, .395, .094, .096, .098), (.180, .535, .345, .088, .092, .092), (.250, .475, .300, .074, .076, .076), (.300, .431, .266, .060, .062, .064)], k=.06, axis=(0, 1, 0), bones=['scap.L', 'arm.L'], n=36, soft=.04, group='fore'), Ell('tricep', (.235, .455, .325), (.066, .058, .052), yaw=-35, k=.045, group='fore', bone='arm.L', soft=.03),
    Tube('fore', [(.300, .425, .272, .058, .060, .062), (.324, .468, .215, .062, .058, .062), (.334, .535, .140, .048, .046, .048), (.335, .584, .088, .044, .040, .043)], k=.036, bones=['fore.L'], n=28, soft=.028, group='fore'),
    Tube('hand', [(.335, .578, .090, .044, .041, .041), (.342, .603, .056, .049, .038, .041), (.354, .636, .036, .057, .030, .034), (.364, .662, .029, .057, .025, .027)], k=.028, bones=['hand.L', 'fingers.L'], n=20, soft=.022, group='fore', cap=.5),
    # head: flat on top, sides falling steeply, a blunt round nose
    Tube('skull', [H(0, -.075, -.012) + (.092, .062, .078), H(0, .000, -.004) + (.0935, .062, .062, 2.2), H(0, .070, .000) + (.0890, .060, .050, 2.4), H(0, .145, -.001) + (.0755, .054, .044, 2.5), H(0, .215, -.006) + (.0610, .046, .038, 2.5), H(0, .275, -.011) + (.0530, .040, .033, 2.5), H(0, .310, -.014) + (.0475, .036, .029, 2.5), H(0, .322, -.016) + (.0420, .031, .026, 2.3)], k=.03, bones=['head'], n=70, soft=.018, group='head', cap=.75),
    Tube('brow', [H(.0640, .080, .0390) + (.010, .009, .009), H(.0660, .125, .0460) + (.010, .0085, .009), H(.0630, .160, .0455) + (.009, .0075, .008), H(.0520, .200, .0360) + (.007, .006, .006), H(.0430, .245, .0270) + (.006, .005, .005)], k=.016, bones=['head'], n=30, soft=.018, group='head'), Ell('cheekbone', H(.0700, .070, -.004), (.026, .060, .026), yaw=-9, k=.026, group='head', bone='head'), Ell('temple', H(.0740, -.010, -.020), (.030, .055, .050), k=.035, group='head', bone='head'),
    Ell('snout', H(.0240, .292, .0100), (.0230, .034, .0170), yaw=-10, pitch=-14, k=.018, group='head'), Tube('lip', [H(.0800, .055, -.0370) + (.007, .008, .008), H(.0700, .130, -.0350) + (.007, .0075, .0075), H(.0560, .215, -.0340) + (.006, .007, .007), H(.0490, .275, -.0340) + (.006, .006, .006), H(.0370, .315, -.0330) + (.005, .005, .005)], k=.012, bones=['head'], n=40, soft=.018, group='head'),
    Ell('lids', H(.0600, .159, .0290), (.0200, .0250, .0200), yaw=-10, k=.012, group='head'), Ell('socket', H(.0790, .1605, .0290), (.0130, .0185, .0128), yaw=-10, k=.005, sub=True, group='head'), Ell('nostril', H(.0480, .300, .0030), (.0100, .0115, .0072), yaw=30, pitch=15, k=.006, sub=True, group='head'), Ell('ear', H(.1010, .000, -.012), (.0140, .0120, .0190), pitch=12, k=.010, sub=True, group='head'),
    Tube('jaw', [Jw(0, -.030, -.082) + (.070, .030, .036), Jw(0, .055, -.0790) + (.0790, .027, .036, 2.4), Jw(0, .145, -.0720) + (.0655, .024, .030, 2.6), Jw(0, .225, -.0660) + (.0540, .020, .026, 2.6), Jw(0, .280, -.0610) + (.0445, .016, .022, 2.5), Jw(0, .310, -.0590) + (.0350, .011, .018, 2.3)], k=.010, bones=['jaw'], n=60, soft=.010, group='jaw'),
    Tube('underlip', [Jw(.0670, .045, -.0590) + (.010, .016, .018), Jw(.0580, .130, -.0540) + (.0095, .016, .018), Jw(.0470, .215, -.0520) + (.009, .015, .017), Jw(.0400, .272, -.0510) + (.0085, .013, .015), Jw(.0275, .303, -.0510) + (.008, .010, .012), Jw(.0060, .315, -.0540) + (.008, .008, .010)], k=.012, bones=['jaw'], n=40, soft=.010, group='jaw'), Ell('gullet', H(0, -.005, -.075), (.075, .075, .042), pitch=8, k=.035, group='head', bone='head'), Ell('bag', H(0, -.020, -.118), (.060, .095, .034), pitch=14, k=.035, group='neck', bone='throat', soft=.035), Ell('jowl', H(.0560, .010, -.0880), (.028, .070, .026), pitch=8, k=.026, group='neck', bone='throat', soft=.03),
]
HIND = [((.410, -.498, .024), -8, .085, .0172), ((.428, -.490, .024), 7, .115, .0178), ((.447, -.487, .024), 21, .140, .0182), ((.467, -.496, .024), 36, .152, .0178), ((.458, -.560, .026), 76, .090, .0165)]
FORE = [((.322, .640, .024), -26, .070, .0162), ((.340, .655, .024), -6, .092, .0168), ((.360, .660, .024), 13, .102, .0170), ((.380, .654, .024), 33, .092, .0168), ((.392, .628, .024), 62, .070, .0158)]
for _n, _g, _b in (('hind', HIND, 'toes.L'), ('fore', FORE, 'fingers.L')):
    for _i, (_p, _a, _l, _r) in enumerate(_g): PARTS.append(digit(f'{_n}toe{_i}', _p, _a, _l, _r, [_b], group=_n))


for p in PARTS:       # each part pulls the skin as far as it is small
    if not p.soft: p.soft = .015 if p.group in ('head', 'jaw') else .05


def hard(lod):
    out = []
    if lod < 3: v, f, t = ball(EYE['c'], EYE['r'], *[(14, 9), (8, 5), (4, 3)][lod]); out.append(('eye', 'eye', 'head', v, f, t))
    if lod < 2: v, f, t = lid(EYE['c'], EYE['r'] * 1.09, LOOK, -LID, *[(10, 4), (6, 2)][lod]); out.append(('lid', 'lid', 'lid.L', v, orient(v, f), t))
    if lod < 2:
        r, a = Jw(0, .100, -.0495), np.array(Jw(0, .31, -.0475)); w = (a - r)[1:]; v, f, t = tongue(r, w, 1, .205, .0100, rings=[8, 5][lod]); k = np.clip((t - .42) / .2, 0, 1); out.append(('tongue', 'tongue', '*', v, orient(v, f), t, {'tongue': 1 - k, 'tongue2': k}))
    if lod < 3:
        for nm, G, bn in (('hc', HIND, 'toes.L'), ('fc', FORE, 'fingers.L')):
            for i, (p, a, l, r) in enumerate(G): v, f, t = claw(p, a, l, .052 if nm == 'hc' else .056, r, [6, 4, 3][lod], [4, 3, 1][lod]); out.append((f'{nm}{i}', 'claw', bn, v, f, t))
    return out


TRIS = (7200, 2100, 560, 150); REGION = (2048, 2048); DENSITY = {'head': 2.3, 'jaw': 1.9, 'palate': .8, 'tongue': .8, 'neck': 1.25, 'tail3': .85, 'under': .75, 'eye+': 3.4, 'eye-': .5, 'lid+': 1.2, 'sole': .5, 'hind': 1.15, 'fore': 1.15, 'in_hind': .8, 'in_fore': .8, 'tongue+': 1, **{f'{a}c{i}': 1.0 for a in 'hf' for i in range(5)}}
BREATH = ((0, .0, .40), (.55, .55, .40), .65); RELAX = 5; KEEP = 1.0


def importance(V):
    f, z, x = -V[:, 1], V[:, 2], V[:, 0]; w = np.full(len(V), .30); w[f < -1.0] = .34; w[(x > .28)] = .52; w[(x > .3) & (z < .075)] = .80; w[f > .72] = .55; w[f > 1.05] = .84; w[f > 1.20] = .88; return w


def chart_rules(c, p, n):
    c = c.copy(); x, f, z = p[:, 0], -p[:, 1], p[:, 2]; ca, sa = np.cos(HA), np.sin(HA); hf = (f - HP[0]) * ca + (z - HP[1]) * sa; nz = n[:, 1] * sa + n[:, 2] * ca
    for g in ('hind', 'fore'):       # the leg opens along its underside
        k = c == g; c[k & (n[:, 2] < -.30) & (z > .12) & (x < .33)] = 'in_' + g; c[k & (n[:, 0] < -.35) & (z > .07)] = 'in_' + g
    c[(np.isin(c, ['body', 'neck', 'tail'])) & (n[:, 2] < -.62) & (hf < -.06)] = 'under'; c[(z < .017) & (n[:, 2] < -.55)] = 'sole'; c[(c == 'head') & (nz < -.5) & (hf > .06)] = 'palate'; c[(c == 'jaw') & (nz > .5)] = 'tongue'; return c


LEGS = {'hind': (['thigh', 'shin', 'foot', 'toes'], 1), 'fore': (['arm', 'fore', 'hand', 'fingers'], -1)}


def clips(rig, Clip):
    from creature_lizard import lizard
    W = {'hind.L': 0, 'fore.R': .92, 'hind.R': .5, 'fore.L': .42}; R = {'hind.L': 0, 'fore.R': .97, 'hind.R': .5, 'fore.L': .47}
    return lizard(rig, Clip, dict(k=.55, shut=OPEN + .5, drop=.05, belly=.185, trunk=1.05, chest=.85, tongue=(.165, .004),
        idle=dict(T=9, neck=5, head=-3, yaw=20, flicks=[.22, .27, .60, .65]), bask=dict(T=16, neck=-10, down=26, head=2, level=20, bend=12, coil=-46, yaw=14, sag=-1.5, hind=(.02, -.23, 28), fore=(.05, .02, 14), uneven=.45),
        graze=dict(T=8, bow=8, head=-6, z=.035, sweep=17, dig=1, note='smells the ground with its tongue, then scrapes at it with the left forefoot', flicks=[.04, .11, .18, .26, .34, .42]),
        walk=dict(v=.80, T=1.35, phase=W, duty={'hind': .70, 'fore': .69}, lift={'hind': .10, 'fore': .10}, toe={'hind': 13, 'fore': 11}, foot={'hind': 42, 'fore': 34}, width={'hind': .03, 'fore': .02}, shift={'hind': .01, 'fore': -.03}, swing=15, bend=2.6, bob=.02, roll=2.6, drop=.05, neck=3, head=-3, flicks=[.30, .40], wave=.60, out=2),
        run=dict(v=3.4, T=.56, phase=R, duty={'hind': .44, 'fore': .42}, lift={'hind': .15, 'fore': .14}, toe={'hind': 16, 'fore': 14}, foot={'hind': 50, 'fore': 42}, width={'hind': .04, 'fore': .03}, shift={'hind': .0, 'fore': -.02}, swing=21, bob=.05, roll=4.5, drop=.05, neck=8, head=-4, gape=5, up=[.02, .05, .08, .10, .11, .11], wave=.72, tail=.95, out=2, note='a short burst: the tail held off the ground'),
        look=dict(T=8, neck=30, head=-16, body=6, roll=4), call=dict(T=4.2, neck=12, head=8, gape=25, swell=.17, bag=1.05, body=1, arch=13, lash=36, note='a long hoarse hiss from 24% to 78%, the throat and flanks swollen'),
        swim=dict(T=1.5, v=1.1, swing=13, neck=10, head=-6, level=.96, hind=(-.17, -.52, .42, -25), fore=(-.13, -.46, .42, -20))))


def paint(X):
    from creature_skin import hexc, mix, noise
    from creature_common import hide, finish, mouthpaint, hardpaint
    from creature_lizard import small, wet
    z, f, d, s, c = X.z, X.f, X.dorsal, X.s, X.chart; ca, sa = np.cos(HA), np.sin(HA); hf = (f - HP[0]) * ca + (z - HP[1]) * sa; hz = -(f - HP[0]) * sa + (z - HP[1]) * ca
    head = np.isin(c, ['head', 'jaw', 'palate', 'tongue']); hm = np.where(head, smooth(-.06, .05, hf), 0); limb = (np.char.find(c, 'hind') >= 0) | (np.char.find(c, 'fore') >= 0) | (c == 'sole'); lm = X.soft(limb, .05); trunk = np.isin(c, ['body', 'under', 'neck', 'tail', 'tail3'])
    # beads: finer on the legs and flanks, bigger along the back, plates on the head, square rows under the belly
    size = np.where(trunk, .0078 + .0012 * smooth(-.1, .7, d) - .0012 * smooth(-1.2, -2.4, f), .0076); size = np.where(head, .0047 + .0026 * smooth(.20, .31, hf) + .0010 * smooth(.02, .06, hz) * (c == 'head') + .0014 * smooth(.012, .004, np.abs(hz + .040)) * smooth(.05, .09, hf), size); size = np.where(c == 'neck', .0050 + .0028 * smooth(-.01, -.20, hf), size); size = np.where(limb & (z < .10), .0072, size)
    h, crease, dome, r, _, st, sr = hide(X, size, {'hind': (.28, .11), 'fore': (.24, .09)}, rel=.17, fold=.55, bead=.95, even=True)
    k = X.D.SIZE / 5; h = np.asarray(h, float)
    # the loose skin: rings round the neck, slack folds along the flank and before the haunch and shoulder
    nk = X.soft(c == 'neck', .05) * (1 - hm); wob = X.noise(.10, 3) - .5; n1 = np.maximum(X.folds(s + .05 * wob + .10 * (1 - d) * .3, .046, 9, 2.0, 0, 11), .6 * X.folds(s + .05 * wob + .10 * (1 - d) * .3, .021, 9, 2.6, 0, 31)) * nk * (1 - .55 * smooth(.5, 1, d)); long = X.folds(z + .30 * wob * .3 + .10 * f * .2, .034, 9, 3.0, 1, 23) * np.isin(c, ['body', 'under', 'neck']) * (1 - smooth(.30, .75, np.abs(d + .15)))
    arm = np.clip(X.near(.15, .56, .37, .20) + X.near(.13, -.52, .39, .22), 0, 1); a1 = X.folds(f + .4 * z, .026, 7, 3, 1, 51) * arm; sl = X.folds(f + .22 * z + .04 * wob, .040, 8, 2.4, 0, 71) * np.isin(c, ['body', 'under']) * (1 - smooth(.25, .7, np.abs(d + .1))) * smooth(-.42, -.18, f) * smooth(.42, .2, f); h -= .0072 * n1 + .0046 * long + .0044 * a1 + .0036 * sl; crease = np.clip(crease + .60 * n1 + .45 * long + .5 * a1 + .4 * sl, 0, 1)
    # colours: dry mud, darker over the back, rust on the legs, neck and flanks, pale patches where old skin hangs on
    m1, m2, m3 = X.noise(.22, 4), X.noise(.075, 4, 1), X.noise(.45, 3, 1, o=9); col = mix(hexc('6f6553'), hexc('4c463b'), smooth(-.2, .9, d + 1.1 * (m1 - .5))); col = mix(col, hexc('8b7d64')[None], .75 * (1 - smooth(-.95, -.25, d + .5 * (m2 - .5))) * trunk)
    rust = smooth(.40, .74, m3 + .10 * lm + .07 * nk + .22 * (m2 - .5) - .03); col = mix(col, hexc('7a5440')[None], .46 * rust * (.6 + .4 * r)); pale = smooth(.60, .72, m2 * .6 + m1 * .4) * (1 - .4 * hm) * smooth(.01, .07, X.x + .03 * (m2 - .5)); col = mix(col, hexc('a3957a')[None], .50 * pale); col = mix(col, hexc('38342d')[None], .55 * smooth(.56, .72, X.noise(.13, 4, 0, o=21)) * (1 - pale) * (.35 + .65 * smooth(.0, .06, X.x)))
    col = mix(col, (mix(hexc('675d4c'), hexc('8a7b61'), smooth(.02, .27, hf + .10 * (m2 - .5)))), .80 * hm); col = mix(col, hexc('9a8564')[None], .45 * hm * smooth(-.02, -.055, hz) * (c != 'palate')); one = r > .90; col = np.where(one[:, None], col * 1.12, col); col = np.where((r < .08)[:, None], col * .88, col)
    lowtail = smooth(-1.3, -2.3, f); col = mix(col, hexc('4a4236')[None], .45 * lowtail * smooth(.45, .60, noise(np.stack([s / .11, s * 0, s * 0], 1) + 3, 1)))
    eye = X.near(*EYE['c'], .040) * hm; col = mix(col, hexc('2a251f')[None], .62 * np.clip(eye * 1.4 - .35, 0, 1)); nos = X.near(*H(.050, .300, .003), .017) * hm; col = mix(col, hexc('17120f')[None], np.clip(nos * 1.5 - .3, 0, 1)); ear = X.near(*H(.098, 0, -.012), .026) * (hf < .06); col = mix(col, hexc('1d1713')[None], np.clip(ear * 1.6 - .45, 0, 1)); h -= .003 * np.clip(ear * 1.5 - .4, 0, 1)
    # the lips: a row of longer scales, slightly paler, with a dark line where they meet
    col = finish(X, col, r, dome, crease, '9c8d72', .055); rough = .74 + .10 * crease - .06 * dome; col, h, rough = mouthpaint(X, col, h, rough, 'a86f62', '6d3a38'); col, h, rough = hardpaint(X, col, h, rough, '6b3f1c', claw=('3d342a', '14110e'), pupil='round'); col, h, rough = wet(X, col, h, rough, '1a1410')
    return small(X, col, h, rough, ('5d5344', '8a7b61'), ('b99a55', 'd8c07c'))


MATERIAL = 'creatures.Dragon'; ATLAS = 'dragon'; CELL = (2048, 2048, 0, 0, 2048, 2048); TURNS = (0, 30, 60, 90, 120, 150); LOD_M = [14, 42, 130, 620]
DATA = dict(name='Komodo dragon', kind='monitor lizard, half as big again as the biggest alive', what='the heavy one on the beach that does not move out of your way', length_m=3.96, height_m=.62, hip_height_m=.44, mass_kg=210, speeds=dict(walk=.8, run=3.4), herd=dict(min=1, max=3, young=0, spacing_m=7), habitat=['dry beaches', 'grassy slopes', 'under porches'], diet='carrion, and whatever stands still',
            senses=dict(notice_m=70, look_m=60, wake_m=45, flee_m=12, foot_notice_m=16, foot_warn_m=9, foot_flee_m=0), group_speed_variation=.08, turn_radius_m=2.6, swim_draft_m=.47, behaviour='Lies in the sun with its chin on the ground. Lifts its head at whoever comes, tastes the air, and stays. Nearer, it swells and hisses; nearer still, it comes three steps, stops, and waits for you to think again.',
            sounds=[dict(id='step', what='claws and a dragging tail in sand', clips=['walk', 'walk_l', 'walk_r', 'run'], hear_m=25), dict(id='call', what='a long hoarse hiss', clips=['call'], hear_m=60), dict(id='crop', what='scraping at the ground', clips=['graze'], hear_m=15)])
