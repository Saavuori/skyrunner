# Creatures: what the whales and dolphins share: their skeleton, how they swim (the tail up and down, never sideways), and what
# a cetacean's skin has. The definitions (creature_def_dolphin.py, _humpback.py, _bluewhale.py) give the numbers.
#
# The origin is the middle of the body, not the water: the game puts it `cruise_m` under the surface. Clips that leave
# that depth (a breath, a leap, a dive with the tail lifted out) carry the way up and down themselves and come back to
# where they started, so nothing jumps when one clip turns into another. Their `path` in the sidecar says where the nose, the
# middle and the flukes are (metres over the cruising depth), and `marks` when what happens happens.
import numpy as np
from creature_core import Field, P, Tube, Ell, ball, smooth, normalize
from creature_rig import curve, TAU

SPINE = ['hips', 'spine1', 'spine2', 'chest', 'head']; TAIL = ['tail1', 'tail2', 'tail3', 'tail4', 'flk']


def skeleton(L, nose, at, fin, fluke, z=lambda f: 0.0):
    """at: the joints along the body, metres forward, by name; fin: the flipper's three joints and its tip; fluke: the left
    fluke's joint and tip."""
    J = {'root': (None, 0, 0, 0)}; up = {'hips': 'root', 'spine1': 'hips', 'spine2': 'spine1', 'chest': 'spine2', 'head': 'chest', 'tail1': 'hips', 'tail2': 'tail1', 'tail3': 'tail2', 'tail4': 'tail3', 'flk': 'tail4'}
    for b, p in up.items(): J[b] = (p, 0, at[b], z(at[b]))
    J['breath'] = ('spine2', 0, at['spine2'], z(at['spine2']))
    for i, q in enumerate(fin[:3]): J[f'ffl{i + 1}.L'] = (f'ffl{i}.L' if i else 'chest',) + tuple(q)
    J['tip.L'] = ('flk',) + tuple(fluke[0])
    T = {'head': (0, nose, z(nose)), 'jaw': (0, nose, z(nose) - .02 * L), 'flk': (0, at['flk'] - .05 * L, z(at['flk'])), 'ffl3.L': tuple(fin[3]), 'tip.L': tuple(fluke[1]), 'breath': (0, at['spine2'], z(at['spine2']) - .05 * L)}
    return J, T


# ---------- movement ----------
class Swim:
    """Bends a clip's body to a line: heights along the animal (metres over its middle) at every frame."""
    def __init__(self, c, D):
        self.c, self.D, self.r = c, D, c.rig; self.L = D.LENGTH; self.nose = D.TIP['head'][1]; self.H = 0

    def add(self, h):
        """h(f): the height at f metres forward, for every frame."""
        self.H = (lambda a: lambda f: a(f) + h(f))(self.H) if self.H else h; return self

    def beat(self, amp, k=1, ph=0.0, wave=1.1, head=.16):
        """The swimming stroke: a wave that runs back along the body and grows to amp (m) at the flukes; the head gives a
        little against it. amp may change over the clip."""
        L, n, c = self.L, self.nose, self.c
        def env(f): p = (n - f) / L; return head * (1 - p / .32) ** 2 if p < .32 else ((p - .32) / .68) ** 1.7
        self.add(lambda f: amp * env(f) * np.sin(TAU * (k * c.u + ph - (n - f) / L / wave)))
        self.stroke = (amp, k, ph, wave); return self

    def bend(self, deg, a=-.5, b=.5):
        """A bow of the whole body: deg from end to end, + the back arched (nose and tail down); from a to b of the length."""
        L = self.L; R = np.radians(deg) / max(b - a, 1e-6) / L
        def h(f):
            x = f / L; q = np.clip(x, a, b); m = 0.0       # circular between a and b, straight beyond
            return -R * L * L * ((q - m) ** 2 / 2 + (x - q) * (q - m))
        return self.add(h)

    def solve(self, feather=16, flap=9, lift=0.0):
        """The joints' angles from the line; the flukes feather into their stroke and their tips lag behind."""
        r, c = self.r, self.c; f = {n: -r.pos[n][1] for n in SPINE + TAIL}; f['nose'] = self.nose; f['end'] = f['flk'] - .05 * self.L; H = self.H or (lambda f: 0 * c.u)
        z = {n: H(v) + 0 * c.u for n, v in f.items()}; th = {}
        for chain in (SPINE + ['nose'], ['hips'] + TAIL + ['end']):
            for a, b in zip(chain, chain[1:]): th.setdefault(a, np.degrees(np.arctan((z[b] - z[a]) / (f[b] - f[a]))))
        # the middle is one bone for both halves: the mean of the way it leans to either side
        th['hips'] = np.degrees(np.arctan2(z['spine1'] - z['tail1'], f['spine1'] - f['tail1']))
        c.move('hips', z=z['hips']); c.add('hips', pitch=th['hips'])
        for chain in (SPINE, ['hips'] + TAIL):
            for a, b in zip(chain, chain[1:]): c.add(b, pitch=th[b] - th[a])
        if hasattr(self, 'stroke'):
            amp, k, ph, wave = self.stroke; v = np.cos(TAU * (k * c.u + ph - (self.nose - f['flk']) / self.L / wave)); g = np.asarray(amp) / (.1 * self.L)
            c.add('flk', pitch=feather * v * g)
            for s, q in (('L', 1), ('R', -1)): c.add('tip.' + s, roll=-q * flap * v * g + q * lift)
        return self

    def fins(self, out=0, back=0, twist=0, lag=.08, left=None, right=None):
        """The flippers: out + away from the body and up, back + swept to the tail, twist + the leading edge up (degrees)."""
        for s, q in (('L', 1), ('R', -1)):
            o, b, t = {'L': left, 'R': right}[s] or (out, back, twist)
            for i, w in enumerate((.62, .24, .14)): self.c.add(f'ffl{i + 1}.{s}', roll=q * np.asarray(o) * w, yaw=q * np.asarray(b) * w, pitch=np.asarray(t) * w)
        return self


def steer(c, u, z, speed, pitch=None, keep=.0):
    """Move the middle along the heights z (m, a curve over the clip) at `speed`, pointing the way it goes."""
    d = np.gradient(z, u * c.T); a = np.degrees(np.arctan2(d, speed)) if pitch is None else pitch
    c.off[:, c.rig.ix['root'], 2] += z; c.add('root', pitch=a); return a


def path(c, rig, D, n=24):
    """Where the nose, the middle, the back and the flukes are through a clip: [share of the clip, nose, middle, flukes,
    how far the middle leans (degrees, + nose up), degrees rolled]."""
    out = []; q = [('head', P(*D.TIP['head'])), ('spine1', rig.pos['spine1']), ('flk', P(*D.TIP['flk']))]
    for k in np.round(np.linspace(0, c.n - 1, n)).astype(int):
        z = []
        for b, p in q: i = rig.ix[b]; z.append((c.T_[k, i] + c.R[k, i] @ (p - rig.rest[i]))[2])
        m = c.R[k, rig.ix['hips']]; fw = m @ np.array([0, -1.0, 0]); sd = m @ np.array([1.0, 0, 0]); out.append([round(k / max(c.n - 1, 1), 3)] + [round(float(v), 3) for v in z] + [round(float(np.degrees(np.arcsin(np.clip(fw[2], -1, 1)))), 1), round(float(np.degrees(np.arctan2(sd[2], (m @ np.array([0, 0, 1.0]))[2]))), 1)])
    return out


def marked(c, rig, D, **marks):
    """Solve, and note what happens when: name=(share of the clip) or a list of them."""
    c.solve(); c.path = path(c, rig, D); c.marks = marks; return c


def ease(u, a, b): t = np.clip((u - a) / (b - a), 0, 1); return t * t * t * (t * (t * 6 - 15) + 10)
def bump(u, a, b, p=1.0): return np.sin(np.pi * np.clip((u - a) / (b - a), 0, 1)) ** p


# ---------- skin ----------
def scars(X, n, length, width, mask, seed=3, rake=1, gap=.02, slope=None):
    """Healed scratches: n marks of up to `length` m, `width` m wide; rake: that many side by side, `gap` apart (another's teeth). 0..1."""
    rng = np.random.default_rng(seed); ok = np.flatnonzero(mask > .5); out = np.zeros(len(X.p), 'f4')
    if not len(ok): return out
    for i in rng.choice(ok, n):
        c, nn = X.p[i], X.n[i]; d = np.array([rng.normal() * .25, -1.0 if slope is None else -np.cos(slope), rng.normal() * .55 if slope is None else np.sin(slope)]); d -= nn * (d @ nn); d /= np.linalg.norm(d); s = np.cross(nn, d); L = length * rng.uniform(.35, 1); bend = rng.normal() * .16 / length; q = X.p - c; k = np.flatnonzero((np.abs(q) < L + rake * gap).all(1) & (X.n @ nn > .2))
        a = q[k] @ d; b = q[k] @ s + bend * a * a; v = 0
        for j in range(rake): v = np.maximum(v, (1 - smooth(.35, 1, np.abs(b - j * gap) / (width * (.35 + .65 * np.clip(1 - (a / L) ** 2, 0, 1))))) * (np.abs(a) < L) * smooth(0, .25, 1 - np.abs(a) / L))
        out[k] = np.maximum(out[k], v * rng.uniform(.45, 1))
    return out


def trunk(X, wide):
    """1 on the body, falling to 0 over `wide` metres where a flipper or the flukes grow out of it: nothing painted on the body ends in a cut."""
    from scipy.spatial import cKDTree
    limb = np.isin(X.chart, ['ffl', 'in_ffl', 'fluke', 'in_fluke', 'dorsal']); o = np.where(limb, 0.0, 1.0); q = np.flatnonzero(limb); b = np.flatnonzero(~limb)
    if len(q) and len(b): d, _ = cKDTree(X.p[q[::max(1, len(q) // 40000)]]).query(X.p[b], workers=4, distance_upper_bound=wide); o[b] = smooth(.12, 1, np.minimum(d / wide, 1))
    return o


def barnacles(X, grow, size, seed=1):
    """Barnacles in crusts and singles: (height 0..1, crown 0..1, hole 0..1, tone 0..1). No two alike: worn, tilted, some shut, some broken off to a scar."""
    wob = 1 + .55 * (X.noise(size * .9, 2, 1, o=seed) - .5); h = np.zeros(len(X.p)); hole = h.copy(); tone = h.copy()
    for i, (sp, r, share) in enumerate(((2.0, .95, .30), (1.15, .55, .62), (.62, .30, .55))):
        a, rr = X.studs(size * sp, size * r, share * grow, seed * 10 + i); t = 1 - a * a; e = np.sqrt(np.clip(1 - t * wob ** 2, 0, 1)) * (a > 0); tall = .35 + .65 * (rr * 7.3 % 1); v = e * tall
        up = v > h; h = np.where(up, v, h); tone = np.where(up, rr * 3.7 % 1, tone); hole = np.where(up, smooth(.86, .97, e) * (rr * 5.1 % 1 > .45), hole)
    return h, smooth(.18, .60, h), hole, tone


def pleats(X, n, frm, to, half=1.25, depth=.03, sharp=.32):
    """Throat grooves: n to a side, from f = frm (the chin) back to f = to, up to `half` radians round from the middle of the
    belly. Returns (height, how deep in a groove 0..1, where they are 0..1)."""
    a = np.arctan2(X.u, -X.v); w = (1 - smooth(half * .86, half, a)) * smooth(to, to + .16 * (frm - to), X.f) * (X.v < .35)
    a = a + .035 * (X.noise(.35 * X.D.SIZE, 2) - .5) * 2; ph = a / half * n; d = np.abs((ph % 1) - .5) * 2; no = np.round(ph)      # 0 in the middle of a ridge, 1 in the groove; which groove
    # each fades out where it will: some early, some late, at both ends, and none is as deep all along
    r1, r2, on = np.sin(no * 12.9898) * 43758.5453 % 1, np.sin(no * 78.233) * 12543.123 % 1, np.clip((frm - X.f) / (frm - to), 0, 1)
    cut = smooth(0, .34, 1.02 - .42 * r1 - on) * smooth(0, .12, on - .10 * r2) * (.65 + .35 * X.noise(.5 * X.D.SIZE * .4, 2)); g = smooth(1 - sharp, 1, d) ** 1.4 * cut * w
    return -depth * g, g, w


def line(f, x, y, soft):
    """A smooth curve through points (a mouth has no corners): y at f, rounded over `soft` metres."""
    g = np.linspace(x[0] - 4 * soft, x[-1] + 4 * soft, 800); v = np.interp(g, x, y); a = (y[1] - y[0]) / (x[1] - x[0]); v = np.where(g < x[0], y[0] + a * (g - x[0]), v); k = np.exp(-.5 * ((g[:, None] - g[None]) / soft) ** 2); return np.interp(f, g, (k @ v) / k.sum(1))


LID = (1.28, .84)      # the eye's opening: longer than it is high


def eyepaint(X, col, h, rough, r=1.0, dark='1a1c1e'):
    """A dark eye with a pale brow of wrinkles round it."""
    from creature_skin import hexc, mix
    m = X.mat == 'eye'; col[m] = hexc('120e0b'); h[m] = 0; rough[m] = .14
    if 'at' not in X.D.EYE: X.D.hard(0)
    o, n = X.p - X.D.EYE['at'], X.D.EYE['n']; a = normalize(np.cross(n, [0, 0, 1.0])); b = np.cross(a, n); q = np.stack([o @ a / LID[0], o @ b / LID[1], o @ n], 1) / (X.D.EYE['r'] * r); d = np.linalg.norm(q, axis=1);     # the lid: a soft raised ring right round the ball, a crease outside it, a fainter one beyond
    lid = 1 - smooth(.9, 1.7, d); above = smooth(-.4, .8, q[:, 1]); ring = np.exp(-((d - 1.35) / .34) ** 2) * (.55 + .45 * above); fold = np.exp(-((d - 2.05) / .26) ** 2) * (.25 + .75 * above)
    h = h + X.D.EYE['r'] * (.16 * ring - .20 * fold) * ~m; col = mix(col, hexc(dark)[None], (.80 * lid + .30 * fold) * ~m); return col, h, rough


def eyeball(D, lod, parts, segs=((16, 10), (10, 6), (6, 4)), out=.42):
    """The eye: a low dome whose rim lies in the skin all the way round, set on the sculpture where D['c'] says, square to it."""
    if lod > 2: return []
    if 'at' not in D:
        F = Field(parts); q = F.project(P(*D['c'])[None], D['r'] * .3, 12, D['r'] * 4); D['at'], D['n'] = q[0].astype(float), F.normals(q, D['r'])[0].astype(float); print('eye set at', D['at'].round(3), 'normal', D['n'].round(2))
    n = D['n']; a = normalize(np.cross(n, [0, 0, 1.0])); b = np.cross(n, a); v, f, t = ball((0, 0, 0), 1, *segs[lod]); v = np.asarray(v, float)      # (its poles along n: rings that lie with the skin)
    return [('eye', 'eye', 'head', D['at'] + D['r'] * (v[:, :1] * a * LID[0] + v[:, 1:2] * b * LID[1] * np.sign(np.cross(a, b) @ n) + (v[:, 2:] - .30) * n * out), f, t)]
