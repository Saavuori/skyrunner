# Creatures: what the animals share: how a four-legged and a two-legged body move, and the parts of a skin every reptile has.
# Each definition gives the numbers (creature_def_*.py); nothing here knows which animal it is working on.
import numpy as np
from creature_core import P, smooth, normalize
from creature_rig import curve, TAU


def chains(rig):
    n = rig.names; g = lambda k: sorted(x for x in n if x.startswith(k) and x[len(k):].isdigit())
    return g('neck'), [x for x in ('spine1', 'spine2', 'chest') if x in n], g('tail')


# ---------- movement ----------
def stand(c, rig):
    for l in rig.legs: c.foot(l)
    return c.solve()


def ride(c, g, e, legs, sway=1.0):
    """The body over its moving legs. e = effort; g: size k, bob (m), and the chains."""
    neck, spine, tail = chains(c.rig); k = g['k']; S = c.sin; quad = 'fore.L' in legs; h = legs['hind.L']
    c.move('hips', x=-.05 * k * sway * S(1, .30 - h), z=-g.get('drop', .03) * k + g.get('bob', .03) * k * S(2, g.get('bobph', .05) - 2 * h))
    c.add('hips', roll=1.8 * sway * e * S(1, .28 - h), yaw=2.6 * sway * e * S(1, .02 - h), pitch=g.get('pitch', 0) + .8 * e * S(2, .2 - 2 * h))
    c.chain(spine, yaw=-4.2 * sway * e * S(1, .02 - h), roll=-2.8 * sway * e * S(1, .20 - h), pitch=-1.0 * e * S(2, .1 - 2 * h))
    if quad:
        for s in 'LR':
            if 'scap.' + s in c.rig.ix: c.add('scap.' + s, pitch=g.get('scap', 6) * e ** .5 * S(1, .27 - legs['fore.' + s]))
    m = g.get('neck', 0); c.chain(neck, pitch=m, amp_pitch=g.get('nod', .8) * e, lag=.06, ph=.15 - h)
    c.chain(neck, yaw=1.4 * sway * e * S(1, .52 - h)); c.add('head', pitch=g.get('head', 0) - .8 * m - g.get('nod', .8) * len(neck) * .8 * e * S(2, .08 - 2 * h), yaw=-.8 * sway * e * S(1, .52 - h))
    c.chain(tail, pitch=g.get('tail', 2), amp_yaw=g.get('tailsway', 3.0) * e ** .5, amp_pitch=.6 * e, lag=.09, ph=.03 - h)


def standard(rig, Clip, G):
    """The clips of a walker, from its table of numbers. Works for two legs and for four."""
    neck, spine, tail = chains(rig); out = []; k = G['k']; q = G.get('q', k ** .5); shut = G.get('shut', 8); quad = 'fore.L' in rig.legs; nw = G.get('neckw', [1] * len(neck)); arms = G.get('arms')
    def base(c, br, n=1):
        c.add('jaw', shut); c.breathe(br, n)
        if arms: arms(c)
        return c
    def quiet(c, a=1.0):
        c.move('hips', x=.022 * k * a * c.sin(), z=-.02 * k - .006 * k * c.sin(2)); c.add('hips', roll=.7 * a * c.sin()); c.chain(spine, roll=-.6 * a * c.sin(1, -.1), pitch=.3 * c.sin(2, .1))
    # standing
    i = G.get('idle', {}); c = Clip(rig, 'idle', i.get('T', 6) * q, 15); base(c, i.get('breath', .035), 2); quiet(c)
    c.chain(neck, pitch=i.get('neck', 0) + 2.5 * c.sin(1, .1), yaw=i.get('yaw', 11) * curve([(0, 0), (.12, 1), (.42, .9), (.55, -.7), (.8, -.9), (.93, 0)] if not i.get('snap') else [(0, 0), (.10, 0), (.125, 1), (.30, 1), (.325, .25), (.48, .25), (.51, -1), (.70, -.95), (.73, -.3), (.90, -.3), (.93, 0)], c.u), w=nw); c.add('head', pitch=i.get('head', 0) + 3 * c.sin(1, .3), yaw=5 * c.sin(1, .05), roll=2.5 * c.sin(1, .2))
    c.chain(tail, pitch=2 * c.sin(1, .2), amp_yaw=i.get('tail', 3), lag=.09); out.append(stand(c, rig))
    # head down
    if 'graze' in G:      # (a hunter feeding from a carcass, or drinking)
        g = G['graze']; c = Clip(rig, 'graze', g.get('T', 6) * q, 15, fade=g.get('fade', 1.1) * q, note='head at the ground; drinking uses the same clip at a shore'); c.breathe(.03, 2)
        c.move('hips', z=-g.get('drop', .03) * k); c.add('hips', pitch=-g.get('lean', 0)); c.chain(tail, pitch=.75 * g.get('lean', 0)); c.add('chest', pitch=-g.get('bow', 6)); c.move('chest', z=-g.get('kneel', .05) * k); c.add('head', pitch=g.get('head', -10)); c.add('jaw', pitch=shut)
        w = g.get('w', nw); a = c.reach(neck, w, 'jaw', rig.D.TIP['jaw'], g.get('z', .04) * k); c.chain(neck, pitch=a, w=w); pull = np.clip(c.sin(3), 0, 1) * np.clip(1.4 * c.sin(1, .1) + .6, 0, 1)
        c.chain(neck, yaw=g.get('sweep', 9) * c.sin(), w=nw); c.add('head', pitch=4 * pull, roll=3 * c.sin(1, .3) + 5 * pull * c.sin(1)); c.add('jaw', pitch=-3.5 + 3.5 * c.sin(6)); c.chain(neck, pitch=2.5 * pull, w=w); c.chain(tail, amp_yaw=g.get('tail', 4), lag=.09, ph=.2); out.append(stand(c, rig))
    # walking and running
    for nm in ('walk', 'run'):
        g = {**G, **G[nm]}; c = Clip(rig, nm, g['T'], g.get('fps', 30), speed=g['v'], fade=.35 * q, note=g.get('note', '')); c.add('jaw', shut - g.get('gape', 0)); c.breathe(.025 if nm == 'walk' else .05, 1)
        if arms: arms(c, nm)
        ride(c, g, g.get('effort', 1), g['phase'], g.get('sway', 1)); c.gait(**{a: g[a] for a in ('duty', 'phase', 'lift', 'toe', 'foot') }, **{a: g[a] for a in ('width', 'shift', 'swingtoe', 'yaw', 'late', 'arc', 'rock') if a in g}); out.append(c.settle())
    # an aircraft overhead
    g = G['look']; c = Clip(rig, 'look', g.get('T', 5) * q, 15, fade=.7 * q, note='turn the neck further towards the aircraft if the game can'); base(c, .05, 2); quiet(c, .6)
    if 'body' in g: c.add('hips' if not quad else 'chest', pitch=g['body'])
    c.chain(neck, pitch=g['neck'] + 2 * c.sin(), yaw=g.get('yaw', 16) + 9 * c.sin(1, .05), w=nw); c.add('head', pitch=g.get('head', 8) + 3 * c.sin(1, .2), roll=-g.get('roll', 16) + 4 * c.sin(1, .1), yaw=6 + 7 * c.sin(1, .1)); c.chain(tail, pitch=g.get('tail', 4), amp_yaw=2, lag=.1); out.append(stand(c, rig))
    # calling
    g = G['call']; c = Clip(rig, 'call', g.get('T', 4), 24, loop=False, fade=.4 * q, note='starts and ends in the idle pose; ' + g.get('note', 'the call runs from 28% to 74%')); u = c.u; m = curve([(0, 0), (.20, 1), (.30, 1.06), (.72, 1), (.95, 0)], u); o = curve(g.get('open', [(0, 0), (.22, 0), (.31, 1), (.66, .85), (.78, 0)]), u); inn = curve([(0, 0), (.22, 1), (.74, .1), (.9, 0)], u); quiet(c, .4)
    if arms: arms(c)
    c.s[:, rig.ix['breath']] = 1 + .08 * inn; c.add('hips' if not quad else 'chest', pitch=g.get('body', 2) * m); c.chain(neck, pitch=i.get('neck', 0) + g['neck'] * m, w=nw); c.add('head', pitch=i.get('head', 0) + g.get('head', 10) * m + g.get('shake', .6) * o * np.sin(TAU * 17 * u), roll=g.get('roll', 0) * o * np.sin(TAU * 4 * u)); c.add('jaw', pitch=shut - g.get('gape', 24) * o + 1.2 * o * np.sin(TAU * 21 * u)); c.chain(tail, pitch=g.get('tail', 5) * m, amp_yaw=1.5, lag=.08); out.append(stand(c, rig))
    return out


# ---------- skin ----------
def mouthpaint(X, col, h, rough, a='7a4642', b='45272a'):
    from creature_skin import hexc, mix
    m = X.mouth(); col = mix(col, mix(hexc(a) * np.ones_like(col), hexc(b)[None], X.noise(.02 * X.D.SIZE, 3)), m); lip = np.clip(m * (1 - m) * 4, 0, 1); col = col * (1 - .35 * lip)[:, None]
    return col, h * (1 - m) + m * .0004 * X.D.SIZE * X.noise(.006 * X.D.SIZE, 2), rough + (.38 - rough) * m


def hardpaint(X, col, h, rough, iris, claw=('4d4336', '241f1a'), hornc=('b9a583', '4a3a2b'), pupil='bar'):
    """Eyes, claws, teeth and horn: the same for every animal but the colours."""
    from creature_skin import hexc, mix, eye, noise, smooth
    m, c = eye(X, None, iris, pupil); col[m] = c; h[m] = 0; rough[m] = .07
    for mt, (a, b) in (('claw', claw), ('horn', hornc), ('tooth', ('cfc3a0', 'e2d9bd'))):
        k = X.mat == mt
        if not k.any(): continue
        t = X.t[k]; gr = noise(np.stack([X.p[k][:, 0] * 60 / X.D.SIZE, X.p[k][:, 1] * 60 / X.D.SIZE, t * 1.5], 1)); rg = noise(np.stack([t * 26, t * 0, X.p[k][:, 0]], 1), 1)
        col[k] = mix(hexc(a) * np.ones((k.sum(), 3)), hexc(b)[None], smooth(.15, .95, t + .25 * (gr - .5))) * (.78 + .3 * gr + .12 * rg)[:, None]; h[k] = (.0011 * gr + (.0016 * rg if mt == 'horn' else 0)) * X.D.SIZE; rough[k] = {'claw': .5, 'horn': .55, 'tooth': .3}[mt]
    return col, h, rough


def hide(X, size, legs, rel=.085, fold=1.0, studs=None, lowbelly=True, bead=0, even=False):
    """What any scaly hide has: polygonal scales of `size` (m, an array), rings of folds at the joints, sagging creases at
    shoulder and hip, rings along neck and tail. legs: {chart word: (knee height, ankle height)}. Lengths go with D.SIZE.
    bead: 0 for flat plates, 1 for scales as round as beads; even: small round scales, evenly spread (Tex.beads). Returns height, crease 0..1, scale dome, random per scale, limb mask."""
    k = X.D.SIZE / 5; z, f, d = X.z, X.f, X.dorsal; dome, r, e = (X.beads if even else X.scales)(size); h = rel * size * (dome if not bead else dome * (1 - bead) + bead * np.sqrt(np.clip(1 - (1 - np.clip(e / .85, 0, 1)) ** 2, 0, 1)) * 1.25) * (.6 + .5 * r)
    lm = np.zeros(len(z)); joint = np.zeros(len(z))
    for w, (kn, an) in legs.items():
        m = X.soft(np.char.find(X.chart, w) >= 0); lm = np.clip(lm + m, 0, 1); joint += m * (np.exp(-((z - kn) / (.42 * k)) ** 2) + .9 * np.exp(-((z - an) / (.28 * k)) ** 2))
    trunk = np.isin(X.chart, ['neck', 'body', 'tail']); wob = z + .10 * k * (X.noise(.6 * k, 2) - .5) * 2
    c1 = X.folds(wob, .15 * k, 6, 3) * lm * np.clip(joint, 0, 1); c2 = X.folds(wob, .24 * k, 5, 3.5, 1) * lm * .5 * (1 - np.clip(joint, 0, 1))
    J = X.D.J; at = lambda n, r_: X.near(J[n][1] * 1.4, J[n][2], J[n][3], r_ * k); up = np.clip(sum(at(n, 1.5) for n in ('thigh.L', 'arm.L') if n in J) * 1.3, 0, 1); sag = X.folds(z * .75 + f * .55, .30 * k, 5, 3.5, 1, 40) * up
    und = 1 - smooth(-.75, .55, d); ring = X.folds(X.s, .19 * k, 7, 3.2) * ((X.chart == 'neck') * (.35 + .65 * und) + (X.chart == 'body') * .3 * und + (X.chart == 'tail') * .45) * trunk
    h = h - fold * k * (.020 * c1 + .013 * c2 + .022 * sag + .014 * ring) + .02 * k * (X.noise(.9 * k, 3) - .5); st = sr = np.zeros(len(z))
    if studs: st, sr = X.studs(studs[0], studs[1], studs[2], 1); h = np.maximum(h, studs[1] * studs[3] * st)
    return h, np.clip(1.1 * c1 + .8 * c2 + sag + ring, 0, 1), dome, r, lm, st, sr


def finish(X, col, r, e_dome, crease, dust=None, dusth=.3):
    """Tone per scale, dark creases, mottling and dusty feet."""
    from creature_skin import mix, hexc
    if dust: col = mix(col, hexc(dust)[None], .5 * (1 - smooth(.03 * X.D.SIZE, dusth * X.D.SIZE, X.z + .14 * X.D.SIZE * (X.noise(.1 * X.D.SIZE, 3) - .5))))
    return col * (.915 + .17 * r)[:, None] * (.85 + .18 * e_dome)[:, None] * (1 - .30 * crease)[:, None] * (.88 + .24 * X.noise(.05 * X.D.SIZE, 3, 1))[:, None]
