# Creatures: the skeleton and how it moves. Plain numpy (Blender and the system's Python run the same code), so the
# Blender actions, the bone textures and the checks all come from one set of numbers.
#
# A pose is, for every frame and bone, the turn from the rest pose in the animal's own axes (R) and where the joint is (T).
# Legs are placed foot first: in stance a foot stands still on the ground, which moves back at exactly the clip's speed,
# and the knee and ankle follow by inverse kinematics. So a foot cannot slide, whatever the body above it does.
import numpy as np
from creature_core import P, normalize, smooth

TAU = 2 * np.pi


def rot(axis, a):
    a = np.asarray(a, float); c, s, o, z = np.cos(a), np.sin(a), np.ones_like(a), np.zeros_like(a)
    m = {'x': [o, z, z, z, c, -s, z, s, c], 'y': [c, z, s, z, o, z, -s, z, c], 'z': [c, -s, z, s, c, z, z, z, o]}[axis]
    return np.stack(m, -1).reshape(a.shape + (3, 3))


def euler(pitch=0, yaw=0, roll=0):
    """Degrees. pitch + = the front end up, yaw + = to its left, roll + = left side up."""
    p, y, r = np.broadcast_arrays(*[np.radians(np.asarray(v, float)) for v in (pitch, yaw, roll)])
    return rot('z', y) @ rot('x', -p) @ rot('y', -r)


def frame(d, n):
    d = normalize(d); n = normalize(n - (n * d).sum(-1, keepdims=True) * d)
    return np.stack([d, n, np.cross(d, n)], -1)


def quat(R):
    """(..., 3, 3) to (..., 4) x y z w, w >= 0 at the start and continuous along axis 0."""
    m = R; t = np.stack([1 + m[..., 0, 0] - m[..., 1, 1] - m[..., 2, 2], 1 - m[..., 0, 0] + m[..., 1, 1] - m[..., 2, 2],
                         1 - m[..., 0, 0] - m[..., 1, 1] + m[..., 2, 2], 1 + m[..., 0, 0] + m[..., 1, 1] + m[..., 2, 2]], -1)
    k = t.argmax(-1); s = np.sqrt(np.maximum(np.take_along_axis(t, k[..., None], -1), 1e-12)) * 2
    a, b, c = m[..., 2, 1] - m[..., 1, 2], m[..., 0, 2] - m[..., 2, 0], m[..., 1, 0] - m[..., 0, 1]
    d, e, f = m[..., 0, 1] + m[..., 1, 0], m[..., 0, 2] + m[..., 2, 0], m[..., 1, 2] + m[..., 2, 1]
    s = s[..., 0]; o = [np.stack([s / 4, d / s, e / s, a / s], -1), np.stack([d / s, s / 4, f / s, b / s], -1), np.stack([e / s, f / s, s / 4, c / s], -1), np.stack([a / s, b / s, c / s, s / 4], -1)]
    q = np.choose(k[..., None], o); q = np.where(q[:1, ..., 3:] < 0, -q, q)
    for i in range(1, len(q)): q[i] = np.where((q[i] * q[i - 1]).sum(-1, keepdims=True) < 0, -q[i], q[i])
    return q


def curve(keys, u):
    """A smooth periodic curve through [(phase, value)...] (monotone between keys)."""
    k = np.array(sorted(keys), float); x = np.concatenate([k[-1:, 0] - 1, k[:, 0], k[:1, 0] + 1]); y = np.concatenate([k[-1:, 1], k[:, 1], k[:1, 1]])
    d = np.diff(y) / np.diff(x); m = np.zeros(len(x)); dd = np.concatenate([d[-2:-1], d, d[1:2]])
    for i in range(len(x)):
        a, b = dd[i], dd[i + 1]; m[i] = 0 if a * b <= 0 else 2 * a * b / (a + b)
    u = np.mod(u - x[1], 1) + x[1]; i = np.clip(np.searchsorted(x, u, side='right') - 1, 0, len(x) - 2); h = x[i + 1] - x[i]; t = (u - x[i]) / h
    return (2 * t ** 3 - 3 * t ** 2 + 1) * y[i] + (t ** 3 - 2 * t ** 2 + t) * h * m[i] + (-2 * t ** 3 + 3 * t ** 2) * y[i + 1] + (t ** 3 - t ** 2) * h * m[i + 1]


def hermite(p0, p1, m0, m1, t):
    return (2 * t ** 3 - 3 * t ** 2 + 1) * p0 + (t ** 3 - 2 * t ** 2 + t) * m0 + (-2 * t ** 3 + 3 * t ** 2) * p1 + (t ** 3 - t ** 2) * m1


class Rig:
    def __init__(self, D):
        from creature_fit_joints import joints
        self.pos, self.par = joints(D); self.names = list(self.pos); self.ix = {n: i for i, n in enumerate(self.names)}
        self.rest = np.array([self.pos[n] for n in self.names]); self.p = [self.ix[self.par[n]] if self.par[n] else -1 for n in self.names]
        self.tip = {}
        for n, c in D.TIP.items():
            self.tip[n] = P(*c)
            if n.endswith('.L'): self.tip[n[:-1] + 'R'] = self.tip[n] * [-1, 1, 1]
        self.legs = {}
        for k, (bones, bend) in getattr(D, 'LEGS', {}).items():
            for s in 'LR': self.legs[f'{k}.{s}'] = ([f'{b}.{s}' for b in bones], bend)
        self.D = D

    def children(self, n): return [c for c in self.names if self.par[c] == n]

    def boneTail(self, n):
        if n in self.tip: return self.tip[n]
        c = self.children(n); same = [x for x in c if x.rstrip('0123456789') == n.rstrip('0123456789')] or c
        return self.pos[same[0]] if same else self.pos[n] + [0, 0, .1]


class Clip:
    """One clip being made: n frames at fps, u = the phase of each frame (0 to 1, the last frame before 1)."""
    def __init__(self, rig, name, seconds, fps=30, loop=True, speed=0.0, fade=0.4, note=''):
        self.rig, self.name, self.loop, self.speed, self.fade, self.note = rig, name, loop, speed, fade, note
        self.n = max(int(round(seconds * fps)), 2); self.fps = self.n / seconds; self.T = seconds; self.u = np.arange(self.n) / self.n
        J = len(rig.names); self.L = np.tile(np.eye(3), (self.n, J, 1, 1)); self.off = np.zeros((self.n, J, 3)); self.s = np.ones((self.n, J)); self.feet = {}; self.stretch = 0
        self.stance = {}; self.turn = 0

    def sin(self, k=1, ph=0.0): return np.sin(TAU * (k * self.u + ph))

    def add(self, b, pitch=0, yaw=0, roll=0):
        i = self.rig.ix[b]; self.L[:, i] = self.L[:, i] @ euler(np.broadcast_to(pitch, self.n), np.broadcast_to(yaw, self.n), np.broadcast_to(roll, self.n)); return self

    def move(self, b, x=0, f=0, z=0): self.off[:, self.rig.ix[b]] += np.stack(np.broadcast_arrays(x, -np.asarray(f, float), z, self.u), -1)[:, :3]; return self

    def chain(self, bones, pitch=0, yaw=0, roll=0, w=None, lag=0.0, k=1, amp_pitch=0, amp_yaw=0, amp_roll=0, ph=0.0):
        """Share a bend along a chain (w: shares), and / or send a wave down it (amp: degrees per bone, lag: phase per bone)."""
        w = np.ones(len(bones)) if w is None else np.array(w, float); w = w / w.sum(); g = w * len(bones)
        for i, b in enumerate(bones):
            s = np.sin(TAU * (k * self.u + ph - lag * i)); s2 = np.sin(TAU * (2 * k * self.u + ph - lag * i))
            self.add(b, np.asarray(pitch) * w[i] + amp_pitch * g[i] * s2, np.asarray(yaw) * w[i] + amp_yaw * g[i] * s, np.asarray(roll) * w[i] + amp_roll * g[i] * s)
        return self

    def breathe(self, amp=.03, k=1, ph=0): 
        if 'breath' in self.rig.ix: self.s[:, self.rig.ix['breath']] = 1 + amp * (.5 - .5 * np.cos(TAU * (k * self.u + ph)))
        return self

    def foot(self, leg, x=0, f=0, z=0, toe=0, foot=0, yaw=0):
        """The ball of the foot's offset from where it stands at rest; toe = the toes' pitch about their tip (+ heel up),
        foot = the metatarsus' own further lean (+ heel up)."""
        self.feet[leg] = [np.broadcast_to(np.asarray(v, float), (self.n,)).copy() for v in (x, f, z, toe, foot, yaw)]; return self

    def fk(self):
        r = self.rig; J = len(r.names); R = np.zeros((self.n, J, 3, 3)); T = np.zeros((self.n, J, 3))
        for i in range(J):
            q = r.p[i]
            if q < 0: R[:, i] = self.L[:, i]; T[:, i] = r.rest[i] + self.off[:, i]
            else: R[:, i] = R[:, q] @ self.L[:, i]; T[:, i] = T[:, q] + (R[:, q] @ (r.rest[i] - r.rest[q] + self.off[:, i])[..., None])[..., 0]
        return R, T

    def solve(self):
        r = self.rig; R, T = self.fk(); ang = np.radians
        for leg, (b, bend) in r.legs.items():
            if leg not in self.feet: continue
            x, f, z, toe, foot, yaw = self.feet[leg]; t, s, m, e = [r.ix[q] for q in b]; tip = r.tip[b[3]]
            H0, K0, A0, M0 = r.rest[[t, s, m, e]]; Y = rot('z', ang(yaw)); Rt = Y @ rot('x', ang(toe)); Rm = Rt @ rot('x', ang(foot))
            off = np.stack([x, -f, z], -1); tp = tip + off
            M = tp + (Rt @ (M0 - tip)[None, :, None])[..., 0]; A = M + (Rm @ (A0 - M0)[None, :, None])[..., 0]
            q = r.p[t]; H = T[:, q] + (R[:, q] @ (H0 - r.rest[q])[None, :, None])[..., 0]
            a, c = np.linalg.norm(K0 - H0), np.linalg.norm(A0 - K0); D = A - H; d = np.linalg.norm(D, axis=1); lim = (a + c) * .9985
            self.stretch = max(self.stretch, float((d / (a + c)).max())); short = d > lim; d = np.clip(d, abs(a - c) * 1.02, lim)
            u = normalize(D); A = H + u * d[:, None]
            pole0 = np.array([0, -bend, 0.0]); k0 = (K0 - H0); d0 = normalize(A0 - H0); p0 = k0 - d0 * (k0 @ d0)
            if np.linalg.norm(p0) < 1e-3: p0 = pole0
            p0 = normalize(p0); pw = (R[:, q] @ p0[None, :, None])[..., 0]; pw = normalize(pw - (pw * u).sum(1, keepdims=True) * u)
            X = (a * a - c * c + d * d) / (2 * d); K = H + u * X[:, None] + pw * np.sqrt(np.maximum(a * a - X * X, 1e-9))[:, None]
            n0 = np.cross(d0, p0); n1 = np.cross(u, pw)
            R[:, t] = frame(K - H, n1) @ frame(K0 - H0, n0).T; R[:, s] = frame(A - K, n1) @ frame(A0 - K0, n0).T
            T[:, t], T[:, s], T[:, m] = H, K, A; R[:, m] = Rm; T[:, e] = A + (Rm @ (M0 - A0)[None, :, None])[..., 0]; R[:, e] = Rt
        self.R, self.T_ = R, T
        return self

    # ---------- walking and running ----------
    def gait(self, duty, phase, lift, toe, foot, width=None, shift=None, swingtoe=None, yaw=0, late=.66, arc=.42, rock=0, turn=0):
        """Feet for a steady gait. The stride is speed x seconds. duty, lift (m), toe and foot (degrees, heel up at
        push-off) per limb kind; phase per foot (when it lands); width: how far each foot moves in under the body (m);
        rock: how far the metatarsus tips forward over the planted foot from landing to push-off (degrees);
        turn: 1 / the radius of the bend it walks round (m, + to the left): the feet stand still on ground that turns too."""
        self.turn = turn
        for leg in self.rig.legs:
            if leg not in phase: continue
            kind, side = leg.split('.'); sg = 1 if side == 'L' else -1; g = lambda v, d=0: (v.get(kind, d) if isinstance(v, dict) else v) if v is not None else d
            b = g(duty); L = self.speed * self.T * b; c = np.mod(self.u - phase[leg], 1.0); st = c < b; s = c / b; t = (c - b) / (1 - b)
            tt, ft, lf, sh = g(toe), g(foot), g(lift), g(shift); sw = g(swingtoe, 12); rk = g(rock)
            h = np.clip((s - late) / (1 - late), 0, 1); h = h ** 2 * (1.6 - .6 * h)
            fst = L * (.5 - s) + sh; m = -self.speed * self.T * (1 - b)
            t_ = np.clip(t, 0, 1); fsw = hermite(-L / 2 + sh, L / 2 + sh, m, m, t_)
            zz = lf * np.where(t_ < arc, np.sin(np.pi / 2 * t_ / arc) ** 2 * (2 - np.sin(np.pi / 2 * t_ / arc) ** 2), .5 + .5 * np.cos(np.pi * (t_ - arc) / (1 - arc)))
            tsw = curve([(0, tt), (.14, tt * 1.12), (.55, -sw), (.82, -sw * .8), (.999, 0)], np.clip(t, 0, .9985)); tc = np.clip(t, 0, 1); fs2 = np.interp(tc, [0, 1], [rk / 2, -rk / 2]) + curve([(0, ft), (.25, ft * 1.7), (.62, ft * .5), (.999, 0)], np.clip(t, 0, .9985))
            zz = zz + np.maximum(0, -np.sin(np.radians(tsw))) * np.linalg.norm((self.rig.rest[self.rig.ix[self.rig.legs[leg][0][2]]] - self.rig.tip[self.rig.legs[leg][0][3]])[:2]) * 1.25   # toes held up must not push the heel into the ground
            # the heel's rise in stance turns about the toes' tip, which stays put; in the air the tip follows the arc
            at, on, by = -sg * g(width), np.where(st, fst, fsw), yaw * sg
            if turn:      # along the arc about the bend's middle, not straight back
                tip = self.rig.tip[self.rig.legs[leg][0][3]]; w = turn * on; x0, y0 = tip[0] + at - 1 / turn, tip[1]
                at, on, by = x0 * np.cos(w) - y0 * np.sin(w) + 1 / turn - tip[0], -(x0 * np.sin(w) + y0 * np.cos(w)) + tip[1], by + np.degrees(w)
            self.foot(leg, at, on, np.where(st, 0, zz), np.where(st, h * tt, tsw), np.where(st, h * ft + rk * (s - .5), fs2), by)
            self.stance[leg] = st & (s < late)
        return self

    def settle(self, bone='hips', most=.993, axis=2):
        """Lower the body just enough that no leg is ever straight."""
        for _ in range(40):
            self.stretch = 0; self.solve()
            if self.stretch <= most: return self
            self.off[:, self.rig.ix[bone], 2] -= .008 * self.rig.D.SIZE / 5
        print('   ', self.name, 'still stretches', round(self.stretch, 3)); return self

    def reach(self, bones, w, bone, point, z, lo=-200, hi=60, extra=None):
        """How many degrees of pitch, shared by w along the bones, bring a point of `bone` to height z (at the first frame)."""
        keep = self.L.copy(); i = self.rig.ix[bone]; q = P(*point) - self.rig.rest[i]; best = (1e9, 0)
        for a in np.arange(0, lo, -1.5):         # the first bend that gets there, or the one that gets nearest
            self.L = keep.copy(); self.chain(bones, pitch=a, w=w); R, T = self.fk(); h = (T[0, i] + R[0, i] @ q)[2]
            if h < best[0]: best = (h, a)
            if h <= z: break
        if best[0] > z + .03 * self.rig.D.SIZE: print('   ', self.name, 'reaches down only to', round(best[0], 2), 'm')
        self.L = keep; return best[1]


def skin(R, T, S, rest, V, J, W, N=None):
    """Linear blend skinning: (frames, verts, 3)."""
    out = np.zeros((len(R), len(V), 3))
    for k in range(4):
        j = J[:, k]; w = W[:, k][None, :, None]
        out += w * (np.einsum('fvab,vb->fva', R[:, j], V - rest[j]) * S[:, j][..., None] + T[:, j])
    return out
