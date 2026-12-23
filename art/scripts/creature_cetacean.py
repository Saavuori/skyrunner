# Creatures: what the whales and dolphins share: their skeleton, how they swim (the tail up and down, never sideways), and what
# a cetacean's skin has. The definitions (creature_def_dolphin.py, _humpback.py, _bluewhale.py) give the numbers.
#
# The origin is the middle of the body, not the water: the game puts it `cruise_m` under the surface. Clips that leave
# that depth (a breath, a leap, a dive with the tail lifted out) carry the way up and down themselves and come back to
# where they started, so nothing jumps when one clip turns into another. Their `path` in the sidecar says where the nose, the
# middle and the flukes are (metres over the cruising depth), and `marks` when what happens happens.
import numpy as np
from creature_core import P, Tube, Ell, ball, smooth, normalize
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


def pleats(X, n, frm, to, half=1.25, depth=.03, sharp=.32):
    """Throat grooves: n to a side, from f = frm (the chin) back to f = to, up to `half` radians round from the middle of the
    belly. Returns (height, how deep in a groove 0..1, where they are 0..1)."""
    a = np.arctan2(X.u, -X.v); w = (1 - smooth(half * .86, half, a)) * smooth(to, to + .16 * (frm - to), X.f) * (X.v < .35)
    a = a + .035 * (X.noise(.35 * X.D.SIZE, 2) - .5) * 2; ph = a / half * n; d = np.abs((ph % 1) - .5) * 2      # 0 in the middle of a ridge, 1 in the groove
    # some grooves end early, one running into the next
    cut = smooth(0, .22, (np.sin(np.floor(ph) * 12.9898) * 43758.5453 % 1) * .5 + smooth(to, frm, X.f) * 1.3 - .10); g = smooth(1 - sharp, 1, d) * cut * w
    return -depth * g, g, w


def eyepaint(X, col, h, rough, r=1.0, dark='1a1c1e'):
    """A dark eye with a pale brow of wrinkles round it."""
    from creature_skin import hexc, mix
    m = X.mat == 'eye'; col[m] = hexc('120e0b'); h[m] = 0; rough[m] = .05
    d = np.linalg.norm(X.p - P(*X.D.EYE['c']), axis=1) / (X.D.EYE['r'] * r); lid = np.exp(-((d - 1.35) / .28) ** 2); fold = np.exp(-((d - 2.1) / .22) ** 2) * .6 + np.exp(-((d - 2.9) / .3) ** 2) * .3
    h = h - .22 * X.D.EYE['r'] * fold * ~m; col = mix(col, hexc(dark)[None], .75 * lid * ~m); return col, h, rough


def eyeball(D, lod, segs=((12, 8), (8, 5), (5, 4))):
    if lod > 2: return []
    v, f, t = ball(D['c'], D['r'], *segs[lod]); return [('eye', 'eye', 'head', v, f, t)]
