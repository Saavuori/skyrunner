# Sky Runner environment: the flora set (ground cover, bushes, saplings, deadwood, stones) and the rebuilt Scots pine,
# in art/blender/environment.blend (collection 'vegetation'; the pine stays in 'biome'), shipped to
# assets/env/vegetation/ (the pine to assets/env/biome/).
#   ground cover (under 300 triangles, LOD1 ~40%): grass_meadow, grass_tall, grass_dry, reeds_cattail, flower_lupin,
#       flower_daisy, flower_poppy, flower_buttercup, flower_fireweed, flower_heather, clover_patch, fern_moss
#   bushes and small things (under 1.5k): bush_berry, bush_juniper, bush_rose, sapling_birch, sapling_spruce,
#       log_fallen, stump, stones_scatter
#   trees: tree_pine (Scots pine, rebuilt: 1.5-4k)
# Every plant is built like env_veg's: a root empty <name> with <name>_LOD0 and <name>_LOD1 (hidden). Cards are cut from
# three shared atlases (env_flora_src.py renders their cells from full 3D plants, env_flora_pack.py packs them):
# flora_flowers, flora_grass, flora_shrub; wood, bark ends and stone share flora_wood (env_flora_tex.py); the saplings
# and the pine take their bark from bark_biome. So a set of plants is a handful of materials: 'flora.Flowers',
# 'flora.Grass', 'flora.Shrub' (alpha cut at 0.5, double-sided), 'flora.Wood', 'veg.BarkB'.
# Per vertex:
#   COLOR_0 ('tint')    multiplies the base colour (variation between cards); alpha 1
#   TEXCOORD_1 ('Wind') x = sway weight: 0 where the plant is rooted (the ground, the trunk's foot) rising to 1 at the
#                       tips (ground cover: (height / plant height)^1.5; trees and bushes: 0.35 (height / H)^2 +
#                       0.65 (distance from the trunk axis / the crown's radius)^1.5, clamped; deadwood and stones 0);
#                       y = phase 0-1, one random value per card or branch, to offset each one's sway in time
#   normals             cards: ground cover leans up (the clump shades as one tuft), crowns point out of the crown
#                       (env_veg's convention); a double-sided card's back face should keep its front face's normal
# Run inside Blender (art/blender/environment.blend):
#   import env_flora as F; F.build_all(); F.ship_all(); C.save()
import bpy, math, os, json
import numpy as np
from mathutils import Vector, Matrix, Quaternion
import env_common as C
import env_veg as V

CAT = 'vegetation'
ATLASES = os.path.join(C.TEX, 'flora_atlases.json')
_ATL = None


def atl():
    global _ATL
    if _ATL is None:
        _ATL = json.load(open(ATLASES))['atlases']
    return _ATL


def cell(atlas, name):
    c = atl()[atlas]['cells'][name]
    return tuple(c['uv']), tuple(c['size_m'])


def mats():
    M = {}
    M['flowers'] = C.texset('flora.Flowers', 'flora_flowers', alpha_clip=True, double=True, tint=True)
    M['grass'] = C.texset('flora.Grass', 'flora_grass', alpha_clip=True, double=True, tint=True)
    M['shrub'] = C.texset('flora.Shrub', 'flora_shrub', alpha_clip=True, double=True, tint=True)
    M['wood'] = C.texset('flora.Wood', 'flora_wood', tint=True)
    M['barkB'] = C.texset('veg.BarkB', 'bark_biome', tint=True)
    return M


# atlas -> material key
AMAT = {'flora_flowers': 'flowers', 'flora_grass': 'grass', 'flora_shrub': 'shrub'}


class Geo(V.Geo):
    """env_veg's Geo with a phase per add() call (one card, tube or strip): the wind's second channel"""

    def __init__(self, seed=0):
        super().__init__()
        self.P = []
        self._r = np.random.default_rng(seed + 7919)

    def add(self, Vv, F, UVc, T, N, mi, phase=None):
        super().add(Vv, F, UVc, T, N, mi)
        ph = float(self._r.random()) if phase is None else phase
        self.P += [ph] * len(Vv)

    def obj(self, name, c, parent, mlist, wind='ground', H=None, R=None):
        o = super().obj(name, c, parent, mlist)
        me = o.data
        P = np.array(self.V, np.float64)
        if wind == 'ground':
            Hh = H or max(1e-3, P[:, 2].max())
            w = np.clip(P[:, 2] / Hh, 0, 1) ** 1.5
        elif wind == 'tree':
            Hh = H or max(1e-3, P[:, 2].max())
            r = np.hypot(P[:, 0], P[:, 1])
            Rr = R or max(1e-3, np.percentile(r, 99))
            w = np.clip(0.35 * np.clip(P[:, 2] / Hh, 0, 1) ** 2 + 0.65 * np.clip(r / Rr, 0, 1) ** 1.5, 0, 1)
        else:
            w = np.zeros(len(P))
        wv = np.stack([w, np.array(self.P)], -1).astype(np.float32)
        lay = me.uv_layers.new(name='Wind')
        idx = np.zeros(len(me.loops), np.int64)
        me.loops.foreach_get('vertex_index', idx)
        lay.data.foreach_set('uv', wv[idx].ravel())
        me.uv_layers['UVMap'].active_render = True
        me.uv_layers.active = me.uv_layers['UVMap']
        return o


def finish(G, name, c, root, mlist, lod, **kw):
    o = G.obj(f'{name}.{name}_LOD{lod}', c, root, mlist, **kw)
    if lod == 1:
        o['default_hidden'] = 1
        o.hide_set(True); o.hide_render = True
    return G.tris()


def bent_card(G, base, right, up, out, w, h, uv, mi, tint, nrm, segs=3, bend=0.0, phase=None):
    """a card standing on `base` (bottom centre), `segs` rows high, curving toward `out` by bend x h at the top"""
    r = Vector(right).normalized() * (w / 2); u = Vector(up).normalized(); o = Vector(out).normalized()
    u0, v0, u1, v1 = uv
    Vv = []; Nn = []
    for j in range(segs + 1):
        s = j / segs
        c = Vector(base) + u * h * s + o * h * bend * s * s
        Vv += [c - r, c + r]
        n = nrm(s) if callable(nrm) else nrm
        Nn += [n, n]
    F = []; UV = []
    for j in range(segs):
        a = 2 * j
        va = v0 + (v1 - v0) * j / segs; vb = v0 + (v1 - v0) * (j + 1) / segs
        F.append((a, a + 1, a + 3, a + 2)); UV.append(((u0, va), (u1, va), (u1, vb), (u0, vb)))
    G.add(Vv, F, UV, [tint] * len(Vv), Nn, mi, phase)


def flat_card(G, centre, yaw, tilt, size, uv, mi, tint, nrm=None, phase=None):
    """a near-horizontal card centred on `centre` (a top-view cell), turned by yaw, tipped by tilt (radians)"""
    q = Quaternion((0, 0, 1), yaw) @ Quaternion((1, 0, 0), tilt)
    ex = q @ Vector((size / 2, 0, 0)); ey = q @ Vector((0, size / 2, 0))
    c = Vector(centre)
    u0, v0, u1, v1 = uv
    Vv = [c - ex - ey, c + ex - ey, c + ex + ey, c - ex + ey]
    n = nrm or (q @ Vector((0, 0, 1)))
    G.add(Vv, [(0, 1, 2, 3)], [((u0, v0), (u1, v0), (u1, v1), (u0, v1))], [tint] * 4, [n] * 4, mi, phase)


def tint_of(rng, base=(1, 1, 1), k=0.1, warm=0.05):
    g = 1 + rng.normal(0, k)
    return tuple(float(np.clip(v, 0, 1)) for v in (base[0] * g * (1 + rng.normal(0, warm)), base[1] * g, base[2] * g * (1 - abs(rng.normal(0, warm)))))


# ---------------------------------------------------------------- ground cover
# cards: [(atlas cell, (LOD0 count, LOD1 count), (LOD0 rows, LOD1 rows), scale range, lean (deg), bend, spread (m))];
# top: near-flat cards of a top-view cell [(cell, height m, (LOD0, LOD1), size k, tilt deg)]
GROUND = {
    'grass_meadow': dict(atlas='flora_grass', seed=401, cards=[('meadow', (8, 3), (3, 3), (0.75, 1.1), 14, 0.12, 0.06)],
                         top=[('grass_top', 0.16, (2, 1), 0.9, 12)], tint=(0.95, 1.0, 0.95), what='lush meadow tuft'),
    'grass_tall': dict(atlas='flora_grass', seed=402, cards=[('tall', (7, 3), (4, 4), (0.8, 1.1), 8, 0.08, 0.05)],
                       tint=(1.0, 1.0, 0.95), what='tall seeding grass with panicles and timothy spikes'),
    'grass_dry': dict(atlas='flora_grass', seed=403, cards=[('dry', (8, 3), (3, 3), (0.7, 1.05), 16, 0.1, 0.06)],
                      tint=(1.0, 0.97, 0.92), what='dry golden grass with oat-like heads'),
    'reeds_cattail': dict(atlas='flora_grass', seed=404, cards=[('reeds', (6, 3), (4, 3), (0.8, 1.05), 5, 0.04, 0.08)],
                          tint=(0.97, 1.0, 0.95), what='reeds and cattails for wet shores'),
    'flower_lupin': dict(atlas='flora_flowers', seed=411, cards=[('lupin', (5, 2), (4, 4), (0.8, 1.05), 6, 0.05, 0.08)],
                         tint=(1, 1, 1), what='blue, violet and pink lupin spikes over palmate leaves'),
    'flower_daisy': dict(atlas='flora_flowers', seed=412, cards=[('daisy', (6, 3), (3, 2), (0.8, 1.1), 10, 0.08, 0.06)],
                         top=[('meadow_top', 0.1, (1, 1), 0.85, 6)], tint=(1, 1, 1), what='ox-eye daisies'),
    'flower_poppy': dict(atlas='flora_flowers', seed=413, cards=[('poppy', (7, 3), (3, 2), (0.8, 1.1), 10, 0.08, 0.06)],
                         tint=(1, 1, 1), what='red field poppies'),
    'flower_buttercup': dict(atlas='flora_flowers', seed=414, cards=[('buttercup', (7, 3), (3, 2), (0.85, 1.15), 12, 0.08, 0.06)],
                             tint=(1, 1, 1), what='yellow meadow buttercups'),
    'flower_fireweed': dict(atlas='flora_flowers', seed=415, cards=[('fireweed', (5, 2), (4, 4), (0.8, 1.05), 6, 0.05, 0.08)],
                            tint=(1, 1, 1), what='pink fireweed (rosebay willowherb)'),
    'flower_heather': dict(atlas='flora_flowers', seed=416, cards=[('heather', (6, 3), (2, 2), (0.75, 1.1), 30, 0.12, 0.08)],
                           tint=(1, 1, 1), what='a mound of flowering heather'),
    'clover_patch': dict(atlas='flora_flowers', seed=417, cards=[('clover', (5, 2), (1, 1), (0.8, 1.1), 15, 0.0, 0.07)],
                         top=[('clover_top', 0.03, (2, 1), 1.0, 4), ('clover_top', 0.06, (1, 0), 0.8, 8)], tint=(1, 1, 1),
                         what='a low patch of white and red clover'),
}


def ground_clump(name, M, P):
    rng0 = np.random.default_rng(P['seed'])
    c, root = C.asset(name, CAT)
    mi = 0
    out = {}
    top_h = 0.0
    for lod in (0, 1):
        rng = np.random.default_rng(P['seed'])
        G = Geo(P['seed'] + lod)
        for (cn, ncount, rows, (s_lo, s_hi), lean, bend, spread) in P['cards']:
            uv, (W, H) = cell(P['atlas'], cn)
            n = ncount[lod]
            k1 = 1.0 if lod == 0 else 1.12
            yaw0 = rng.uniform(0, math.pi)
            for k in range(n):
                yaw = yaw0 + math.pi * k / n + rng.normal(0, 0.12)
                right = Vector((math.cos(yaw), math.sin(yaw), 0))
                fwd = Vector((-math.sin(yaw), math.cos(yaw), 0))
                sgn = 1 if rng.random() < 0.5 else -1
                le = math.radians(rng.uniform(0.3, 1.0) * lean) * sgn
                up = (Vector((0, 0, 1)) * math.cos(le) + fwd * math.sin(le)).normalized()
                off = Vector((rng.normal(0, spread), rng.normal(0, spread), 0)) * (1.0 if lod == 0 else 0.7)
                s = rng.uniform(s_lo, s_hi) * k1
                nrm = (Vector((0, 0, 1)) + fwd * sgn * 0.3).normalized()
                bent_card(G, off + Vector((0, 0, -0.02)), right, up, fwd * sgn, W * s, H * s, uv, mi, tint_of(rng, P['tint'], 0.08), nrm,
                          segs=rows[lod], bend=bend * rng.uniform(0.5, 1.2))
                top_h = max(top_h, H * s)
        for (cn, z, ncount, ksize, tilt) in P.get('top', []):
            uv, (W, H) = cell(P['atlas'], cn)
            for k in range(ncount[lod]):
                yaw = rng.uniform(0, TAU)
                flat_card(G, Vector((rng.normal(0, 0.03), rng.normal(0, 0.03), z)), yaw, math.radians(rng.uniform(-tilt, tilt)),
                          W * ksize * rng.uniform(0.9, 1.1), uv, mi, tint_of(rng, P['tint'], 0.06),
                          nrm=Vector((0, 0, 1)))
        out[f'LOD{lod}'] = finish(G, name, c, root, [M[AMAT[P['atlas']]]], lod, wind='ground')
    root['kind'] = 'groundcover'
    return out


TAU = 2 * math.pi


def fern_moss(M):
    """lady ferns arching out of a moss carpet: each frond a 5-row strip bent along its own arch (cell 'fern'), and
    two moss cards on the ground (cell 'moss_top')"""
    name = 'fern_moss'
    c, root = C.asset(name, CAT)
    uvf, (Wf, Hf) = cell('flora_grass', 'fern')
    uvm, (Wm, _) = cell('flora_grass', 'moss_top')
    out = {}
    for lod in (0, 1):
        rng = np.random.default_rng(421)
        G = Geo(421 + lod)
        nf = 9 if lod == 0 else 5
        segs = 5 if lod == 0 else 3
        for k in range(nf):
            az = TAU * k / nf + rng.normal(0, 0.2)
            el = math.radians(rng.uniform(50, 72))
            L = Hf * rng.uniform(0.85, 1.25) * (1.0 if lod == 0 else 1.08)
            hdir = Vector((math.cos(az), math.sin(az), 0))
            side = Vector((-math.sin(az), math.cos(az), 0))
            roll = rng.normal(0, 0.25)
            Vv = []; Nn = []
            p = Vector((rng.normal(0, 0.02), rng.normal(0, 0.02), 0))
            a = el
            wid = Wf * (L / Hf) * (1.0 if lod == 0 else 1.1)
            for j in range(segs + 1):
                s = j / segs
                d = hdir * math.cos(a) + Vector((0, 0, 1)) * math.sin(a)
                sd = (side * math.cos(roll) + Vector((0, 0, 1)) * math.sin(roll) * 0.3).normalized()
                Vv += [p - sd * wid / 2, p + sd * wid / 2]
                n = (d.cross(sd)).normalized()
                if n.z < 0:
                    n = -n
                n = (n + Vector((0, 0, 0.6))).normalized()
                Nn += [n, n]
                p = p + d * (L / segs)
                a -= math.radians(rng.uniform(22, 34)) * (1 if j > 0 else 0.5)
            F = []; UV = []
            u0, v0, u1, v1 = uvf
            for j in range(segs):
                va = v0 + (v1 - v0) * j / segs; vb = v0 + (v1 - v0) * (j + 1) / segs
                F.append((2 * j, 2 * j + 1, 2 * j + 3, 2 * j + 2)); UV.append(((u0, va), (u1, va), (u1, vb), (u0, vb)))
            G.add(Vv, F, UV, [tint_of(rng, (0.95, 1, 0.92), 0.08)] * len(Vv), Nn, 0)
        for k in range(2 if lod == 0 else 1):
            flat_card(G, Vector((rng.normal(0, 0.08), rng.normal(0, 0.08), 0.01 + 0.005 * k)), rng.uniform(0, TAU), 0.0,
                      Wm * (1.5 if lod == 0 else 1.7), uvm, 0, tint_of(rng, (0.72, 0.78, 0.68), 0.06), nrm=Vector((0, 0, 1)))
        out[f'LOD{lod}'] = finish(G, name, c, root, [M['grass']], lod, wind='ground')
    root['kind'] = 'groundcover'
    return out


# ---------------------------------------------------------------- bushes and saplings
def crown(G, rng, ends, centre, n, uv, size, mi, tint, k_scale=(0.8, 1.2), spread=0.15, zsq=1.0, normal_up=0.6, pull=1.0,
          up_bias=0.3, base_k=0.35, every=False, hang=0.0):
    """foliage cards round branch ends (env_veg's crown): stem toward the inside, normals out of the crown"""
    for k in range(n):
        e = ends[k % len(ends)] if every else ends[rng.integers(0, len(ends))]
        p = e + Vector(rng.normal(0, 1, 3)) * spread
        p = centre + (p - centre) * pull
        out_d = (p - centre); out_d.z *= zsq
        out_d = out_d.normalized() if out_d.length > 1e-6 else Vector((0, 0, 1))
        up = (out_d + Vector(rng.normal(0, 0.5, 3)) + Vector((0, 0, up_bias - hang))).normalized()
        right = up.cross(Vector(rng.normal(0, 1, 3))).normalized()
        s = rng.uniform(*k_scale)
        w, h = size[0] * s, size[1] * s
        nrm = (out_d + Vector((0, 0, normal_up))).normalized()
        V.card(G, p - up * h * base_k, right, up, w, h, uv, mi, tint_of(rng, tint, 0.1), [nrm])


def stems_from_base(rng, n, H, spread_deg, L_k=(0.7, 1.0), droop=0.2, base_r=0.1):
    st = []
    for k in range(n):
        az = TAU * k / n + rng.normal(0, 0.3)
        el = math.radians(90 - rng.uniform(spread_deg * 0.3, spread_deg))
        d = Vector((math.cos(az) * math.cos(el), math.sin(az) * math.cos(el), math.sin(el)))
        p0 = Vector((math.cos(az) * base_r * rng.random(), math.sin(az) * base_r * rng.random(), -0.05))
        st.append(V.branch_pts(p0, d, H * rng.uniform(*L_k), 4, droop, rng))
    return st


def side_twigs(rng, stems, k, L, droop=0.1, up=0.3):
    tw = []
    for b in stems:
        for _ in range(k):
            s = 1 + rng.integers(0, len(b) - 1)
            d = (b[s] - b[s - 1]).normalized() + Vector((rng.normal(0, 0.7), rng.normal(0, 0.7), up))
            tw.append(V.branch_pts(b[s], d, L * rng.uniform(0.6, 1.1), 3, droop, rng))
    return tw


def wood_tube(G, pts, radii, seg, tint=(1, 1, 1), vscale=1.0):
    """bark from flora_wood (u 0-0.5 once round, v along)"""
    n0 = len(G.UV)
    V.tube(G, pts, radii, seg, 0, tint, uscale=1.0, vscale=vscale)
    G.UV[n0:] = [(0.004 + u * 0.492, v) for u, v in G.UV[n0:]]


def bark_col_tube(G, pts, radii, seg, column, tint=(1, 1, 1), vscale=1.0, mi=0):
    """bark from bark_biome's column (0 birch, 1 pine, 2 acacia/grey, 3 cactus)"""
    n0 = len(G.UV)
    V.tube(G, pts, radii, seg, mi, tint, uscale=1.0, vscale=vscale)
    u0 = column * 0.25 + 0.004
    G.UV[n0:] = [(u0 + u * (0.25 - 0.008), v) for u, v in G.UV[n0:]]


BUSHES = {
    'bush_berry': dict(H=1.5, stems=7, spread=40, droop=0.25, twigs=3, crown_r=0.85, cz=0.9, cards=(300, 140), k=(1.55, 2.1),
                       cell='berry', tint=(0.95, 1.0, 0.95), seed=501, zsq=1.3, what='a berry bush: glossy oval leaves and red berries'),
    'bush_rose': dict(H=1.7, stems=8, spread=55, droop=0.6, twigs=3, crown_r=1.0, cz=0.95, cards=(300, 140), k=(1.6, 2.15),
                      cell='rose', tint=(1, 1, 1), seed=502, zsq=1.4, hang=0.4, what='a wild rose in flower, arching canes'),
}


def bush(name, M, P):
    rng = np.random.default_rng(P['seed'])
    c, root = C.asset(name, CAT)
    stems = stems_from_base(rng, P['stems'], P['H'] * 0.95, P['spread'], droop=P['droop'])
    twigs = side_twigs(rng, stems, P['twigs'], P['crown_r'] * 0.5)
    ends = [b[-1] for b in stems] + [b[-2] for b in stems] + [t[-1] for t in twigs] + [t[-2] for t in twigs]
    centre = Vector((0, 0, P['cz']))
    uv, size = cell('flora_shrub', P['cell'])
    out = {}
    for lod in (0, 1):
        G = Geo(P['seed'] + lod)
        for b in stems:
            wood_tube(G, b, [0.028 * (1 - i / len(b) * 0.7) for i in range(len(b))], 5 if lod == 0 else 3, (0.9, 0.88, 0.85))
        if lod == 0:
            for t in twigs:
                wood_tube(G, t, [0.011 * (1 - i / len(t) * 0.5) for i in range(len(t))], 3, (0.9, 0.88, 0.85))
        n = P['cards'][lod]
        k = P['k'][lod]
        crown(G, np.random.default_rng(P['seed'] + 50), ends, centre, n, uv, (size[0] * k, size[1] * k), 1, P['tint'],
              spread=P['crown_r'] * 0.22, zsq=P['zsq'], pull=1.0 if lod == 0 else 0.9, every=lod == 1, hang=P.get('hang', 0.0))
        out[f'LOD{lod}'] = finish(G, name, c, root, [M['wood'], M['shrub']], lod, wind='tree', H=P['H'], R=P['crown_r'] * 1.3)
    root['kind'] = 'shrub'
    return out


def bush_juniper(M):
    """common juniper, 2.3 m: a narrow column of upright, prickly blue-green sprays on several leaders"""
    name = 'bush_juniper'
    rng = np.random.default_rng(511)
    c, root = C.asset(name, CAT)
    H = 2.3
    stems = stems_from_base(rng, 5, H, 14, L_k=(0.75, 1.0), droop=-0.1, base_r=0.08)
    twigs = side_twigs(rng, stems, 5, 0.35, droop=-0.1, up=1.2)
    ends = [p for b in stems for p in b[1:]] + [t[-1] for t in twigs]
    uv, size = cell('flora_shrub', 'juniper')
    out = {}
    for lod in (0, 1):
        G = Geo(511 + lod)
        for b in stems:
            wood_tube(G, b, [0.035 * (1 - i / len(b) * 0.7) for i in range(len(b))], 5 if lod == 0 else 3, (0.8, 0.75, 0.72))
        if lod == 0:
            for t in twigs[::2]:
                wood_tube(G, t, [0.01, 0.008, 0.006, 0.004], 3, (0.8, 0.75, 0.72))
        n = (400, 160)[lod]; k = (0.95, 1.35)[lod]
        rr = np.random.default_rng(560)
        for j in range(n):
            e = ends[j % len(ends)] if lod else ends[rr.integers(0, len(ends))]
            p = e + Vector((rr.normal(0, 0.12), rr.normal(0, 0.12), rr.normal(0, 0.1)))
            # the column: pull everything inside a narrow radius that tapers to the top
            rmax = 0.55 * (1 - 0.65 * min(1, p.z / H)) + 0.08
            hz = Vector((p.x, p.y, 0))
            if hz.length > rmax:
                p = Vector((p.x * rmax / hz.length, p.y * rmax / hz.length, p.z))
            p.z = min(p.z, H - 0.35)
            out_d = Vector((p.x, p.y, 0.5)).normalized()
            up = (Vector((0, 0, 1)) + Vector(rr.normal(0, 0.35, 3)) + out_d * 0.3).normalized()
            right = up.cross(Vector(rr.normal(0, 1, 3))).normalized()
            s = rr.uniform(0.75, 1.1)
            V.card(G, p - up * size[1] * k * s * 0.4, right, up, size[0] * k * s, size[1] * k * s, uv, 1, tint_of(rr, (0.95, 1, 1), 0.08),
                   [(out_d + Vector((0, 0, 0.3))).normalized()])
        out[f'LOD{lod}'] = finish(G, name, c, root, [M['wood'], M['shrub']], lod, wind='tree', H=H, R=0.6)
    root['kind'] = 'shrub'
    return out


def sapling_birch(M):
    """a young silver birch, 3.4 m: a slender white stem, a few long whippy branches, a loose bright crown"""
    name = 'sapling_birch'
    rng = np.random.default_rng(521)
    c, root = C.asset(name, CAT)
    H = 3.4
    trunk = [Vector((0, 0, -0.05)), Vector((0.03, 0.01, 1.0)), Vector((0.06, -0.02, 2.0)), Vector((0.04, 0.0, 2.8)), Vector((0.02, 0.02, H - 0.2))]
    rad = [0.045, 0.036, 0.026, 0.016, 0.006]
    br = []
    for k in range(11):
        t = 0.42 + 0.55 * k / 10
        p, _ = (trunk[0].lerp(trunk[-1], t), None)
        az = k * 2.4 + rng.normal(0, 0.3)
        el = math.radians(rng.uniform(25, 50))
        d = Vector((math.cos(az) * math.cos(el), math.sin(az) * math.cos(el), math.sin(el)))
        br.append(V.branch_pts(p, d, rng.uniform(0.8, 1.25) * (1.2 - t * 0.6), 4, 0.6, rng))
    twigs = side_twigs(rng, br, 2, 0.35, droop=0.4, up=-0.2)
    ends = [b[-1] for b in br] + [b[-2] for b in br] + [t[-1] for t in twigs] + [trunk[-1], trunk[-2]]
    uv, size = cell('flora_shrub', 'birch')
    out = {}
    for lod in (0, 1):
        G = Geo(521 + lod)
        bark_col_tube(G, trunk, rad, 7 if lod == 0 else 4, 0, (1, 1, 1))
        for b in br:
            bark_col_tube(G, b, [0.012 * (1 - i / len(b) * 0.7) for i in range(len(b))], 4 if lod == 0 else 3, 0, (0.75, 0.68, 0.65))
        if lod == 0:
            for t in twigs:
                bark_col_tube(G, t, [0.005, 0.004, 0.003, 0.002], 3, 0, (0.55, 0.45, 0.42))
        n = (170, 70)[lod]; k = (1.15, 1.7)[lod]
        crown(G, np.random.default_rng(570), ends, Vector((0.03, 0, 2.5)), n, uv, (size[0] * k, size[1] * k), 1, (0.95, 1, 0.95),
              spread=0.12, zsq=1.0, pull=1.0 if lod == 0 else 0.9, every=lod == 1, hang=0.5, base_k=0.2)
        out[f'LOD{lod}'] = finish(G, name, c, root, [M['barkB'], M['shrub']], lod, wind='tree', H=H, R=1.0)
    root['kind'] = 'tree'
    return out


def sapling_spruce(M):
    """a young Norway spruce, 2.6 m: a narrow cone of whorls, sprays laid along each branch, fresh pale tips"""
    name = 'sapling_spruce'
    rng = np.random.default_rng(531)
    c, root = C.asset(name, CAT)
    H = 2.6
    trunk = [Vector((rng.normal(0, 0.01), rng.normal(0, 0.01), z)) for z in np.linspace(-0.05, H, 6)]
    rad = [0.045 * (1 - z / H) ** 0.9 + 0.004 for z in np.linspace(0, H, 6)]
    whorls = []
    z = 0.18; k = 0
    while z < H - 0.25:
        s = z / H
        L = 0.95 * (1 - s) ** 0.9 + 0.12
        nb = 5
        for j in range(nb):
            az = j / nb * TAU + k * 0.7 + rng.normal(0, 0.25)
            el = math.radians(-8 + 40 * s + rng.normal(0, 6))
            d = Vector((math.cos(az) * math.cos(el), math.sin(az) * math.cos(el), math.sin(el)))
            whorls.append(([Vector((0, 0, z)), Vector((0, 0, z)) + d * L * 0.5 + Vector((0, 0, 0.02)), Vector((0, 0, z)) + d * L + Vector((0, 0, 0.06))], s, L))
        z += 0.24 + rng.normal(0, 0.03); k += 1
    uv, size = cell('flora_shrub', 'spruce')
    out = {}
    for lod in (0, 1):
        G = Geo(531 + lod)
        bark_col_tube(G, trunk, rad, 6 if lod == 0 else 4, 2, (0.82, 0.76, 0.7))
        rr = np.random.default_rng(580)
        for idx, (pts, s, L) in enumerate(whorls):
            if lod == 0 or idx % 2 == 0:
                bark_col_tube(G, pts, [0.01, 0.007, 0.003], 3, 2, (0.8, 0.72, 0.65))
            out_d = (pts[-1] - pts[0]).normalized()
            hz = Vector((out_d.x, out_d.y, 0)).normalized()
            side = Vector((-hz.y, hz.x, 0))
            nspray = 3 if lod == 0 else 1
            for j in range(nspray):
                t = 0.1 + 0.3 * j
                p = pts[0].lerp(pts[-1], t)
                up = (out_d + Vector((0, 0, rr.normal(0.08, 0.1)))).normalized()
                roll = rr.normal(0, 0.3) + (0.5 if j % 2 else -0.5) * (lod == 0)
                right = (side * math.cos(roll) + Vector((0, 0, 1)) * math.sin(roll)).normalized()
                kk = (0.9, 1.5)[lod]
                w = max(0.35, L * 0.75) * kk * rr.uniform(0.85, 1.15)
                h = max(0.3, L * (1.05 - t * 0.6)) * kk
                V.card(G, p, right, up, w, h, uv, 1, tint_of(rr, (0.95, 0.98, 1.0), 0.07), [(out_d * 0.7 + Vector((0, 0, 0.8))).normalized()])
        for j in range(3 if lod == 0 else 2):
            a = j / 3 * math.pi
            V.card(G, Vector((0, 0, H - 0.5)), Vector((math.cos(a), math.sin(a), 0)), Vector((0, 0, 1)), 0.32, 0.62, uv, 1, (0.95, 1.0, 1.0),
                   [Vector((math.cos(a + 1.57), math.sin(a + 1.57), 0.6)).normalized()])
        out[f'LOD{lod}'] = finish(G, name, c, root, [M['barkB'], M['shrub']], lod, wind='tree', H=H, R=1.0)
    root['kind'] = 'tree'
    return out


# ---------------------------------------------------------------- deadwood and stones (flora_wood)
def _disc(G, centre, axis, r, seg, jag, rng, mi=0, tint=(1, 1, 1)):
    """an end-grain disc (flora_wood right top: centre u 0.75, v 0.75, radius 0.25), with a ragged edge"""
    d = Vector(axis).normalized()
    s = d.orthogonal().normalized(); f = d.cross(s)
    Vv = [Vector(centre) + d * jag * 0.3]; UVc = []
    pts = []
    for k in range(seg):
        a = TAU * k / seg
        rr = r * (1 + rng.normal(0, 0.03))
        pts.append((Vector(centre) + (s * math.cos(a) + f * math.sin(a)) * rr + d * jag * rng.normal(0, 1), a))
    Vv += [p for p, _ in pts]
    F = []; UV = []
    for k in range(seg):
        a0 = TAU * k / seg; a1 = TAU * (k + 1) / seg
        F.append((0, 1 + k, 1 + (k + 1) % seg))
        UV.append(((0.75, 0.75), (0.75 + 0.235 * math.cos(a0), 0.75 + 0.235 * math.sin(a0)), (0.75 + 0.235 * math.cos(a1), 0.75 + 0.235 * math.sin(a1))))
    G.add(Vv, F, UV, [tint] * len(Vv), [d] * len(Vv), mi)


def log_fallen(M):
    """a fallen trunk, 4.2 m, half sunk in the ground: mossy fissured bark, a sawn end and a broken one, two stubs"""
    name = 'log_fallen'
    rng = np.random.default_rng(541)
    c, root = C.asset(name, CAT)
    L = 4.2; R0 = 0.24
    out = {}
    for lod in (0, 1):
        G = Geo(541 + lod)
        n = 9 if lod == 0 else 5
        seg = 12 if lod == 0 else 8
        pts = [Vector((-L / 2 + L * i / (n - 1), 0.04 * math.sin(i * 1.3), R0 * 0.72 + 0.02 * math.sin(i * 0.9))) for i in range(n)]
        radii = [R0 * (1.08 - 0.25 * i / (n - 1)) for i in range(n)]
        wood_tube(G, pts, radii, seg, (0.95, 0.92, 0.88), vscale=2.0)
        _disc(G, pts[0], pts[0] - pts[1], radii[0] * 0.98, seg, 0.0, rng)
        _disc(G, pts[-1], pts[-1] - pts[-2], radii[-1] * 0.98, seg, 0.03, rng)
        if lod == 0:
            for k, (t, az) in enumerate([(0.3, 0.9), (0.65, 2.4), (0.8, -0.6)]):
                p = pts[0].lerp(pts[-1], t)
                d = Vector((0.4, math.cos(az), math.sin(az) + 0.3)).normalized()
                st = [p, p + d * 0.25, p + d * 0.45]
                wood_tube(G, st, [0.06, 0.045, 0.03], 5, (0.9, 0.88, 0.85))
                _disc(G, st[-1], d, 0.03, 5, 0.01, rng)
        out[f'LOD{lod}'] = finish(G, name, c, root, [M['wood']], lod, wind='none')
    root['kind'] = 'deadwood'
    return out


def stump(M):
    """a weathered stump, 0.55 m: a cut top with rings and checks, flared buttress roots running into the ground"""
    name = 'stump'
    rng = np.random.default_rng(551)
    c, root = C.asset(name, CAT)
    R0 = 0.3; Hs = 0.55
    out = {}
    for lod in (0, 1):
        G = Geo(551 + lod)
        seg = 14 if lod == 0 else 8
        pts = [Vector((0, 0, -0.1)), Vector((0, 0, 0.12)), Vector((0, 0, Hs * 0.6)), Vector((0, 0, Hs))]
        wood_tube(G, pts, [R0 * 1.45, R0 * 1.12, R0, R0 * 0.97], seg, (0.92, 0.9, 0.86), vscale=1.0)
        top = pts[-1] + Vector((0, 0, 0.0))
        _disc(G, top, Vector((0.05, 0.02, 1)), R0 * 0.95, seg, 0.015, rng, tint=(0.95, 0.92, 0.88))
        nr = 6 if lod == 0 else 4
        for k in range(nr):
            az = TAU * k / nr + rng.normal(0, 0.2)
            d = Vector((math.cos(az), math.sin(az), 0))
            rt = [d * R0 * 0.6 + Vector((0, 0, 0.25)), d * R0 * 1.4 + Vector((0, 0, 0.05)), d * R0 * 2.4 + Vector((0, 0, -0.06))]
            wood_tube(G, rt, [0.12, 0.08, 0.035], 5 if lod == 0 else 3, (0.88, 0.85, 0.8))
        out[f'LOD{lod}'] = finish(G, name, c, root, [M['wood']], lod, wind='none')
    root['kind'] = 'deadwood'
    return out


def _stone(G, rng, centre, size, sub, seed):
    """a low-poly stone: an icosphere pushed by smooth noise, flattened, sunk; UVs into flora_wood's stone region by
    a box projection"""
    import bmesh
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1.0)
    r = np.random.default_rng(seed)
    dirs = [Vector(r.normal(0, 1, 3)).normalized() for _ in range(5)]
    amps = r.uniform(0.08, 0.22, 5)
    Vv = []
    for v in bm.verts:
        p = v.co.normalized()
        k = 1 + sum(a * max(0, p.dot(d)) ** 2 for a, d in zip(amps, dirs)) - 0.12 * max(0, -p.z)
        q = Vector((p.x * size[0] * k, p.y * size[1] * k, p.z * size[2] * k))
        q.z = max(q.z, -size[2] * 0.35)
        Vv.append(q)
    F = [[v.index for v in f.verts] for f in bm.faces]
    bm.free()
    Nn = []
    acc = [Vector() for _ in Vv]
    for f in F:
        n = (Vv[f[1]] - Vv[f[0]]).cross(Vv[f[2]] - Vv[f[0]])
        for i in f:
            acc[i] += n
    Nn = [a.normalized() for a in acc]
    UV = []
    for f in F:
        n = (Vv[f[1]] - Vv[f[0]]).cross(Vv[f[2]] - Vv[f[0]])
        ax = max(range(3), key=lambda i: abs(n[i]))
        uv = []
        for i in f:
            p = Vv[i] + Vector(centre)
            a, b = [p[j] for j in range(3) if j != ax]
            uv.append((0.5 + 0.004 + ((a / 0.5) % 1) * 0.492, 0.004 + ((b / 0.5) % 1) * 0.492))
        # keep a face's UVs from straddling the wrap: shift corners back next to the first
        u0 = uv[0]
        uv = [(u if abs(u - u0[0]) < 0.25 else (u - 0.492 if u > u0[0] else u + 0.492), v if abs(v - u0[1]) < 0.25 else (v - 0.492 if v > u0[1] else v + 0.492)) for u, v in uv]
        UV.append(uv)
    G.add([p + Vector(centre) for p in Vv], F, UV, [tint_of(r, (1, 1, 1), 0.08)] * len(Vv), Nn, 0)


def stones_scatter(M):
    """a scatter of nine stones, 5 to 40 cm, lichen-spotted, sunk into the ground, over about 1.6 m"""
    name = 'stones_scatter'
    rng = np.random.default_rng(561)
    c, root = C.asset(name, CAT)
    spots = [((0, 0), (0.4, 0.32, 0.22)), ((0.55, 0.25), (0.22, 0.18, 0.13)), ((-0.5, 0.3), (0.18, 0.15, 0.1)), ((0.3, -0.5), (0.15, 0.12, 0.09)),
             ((-0.35, -0.45), (0.25, 0.2, 0.14)), ((0.7, -0.15), (0.1, 0.08, 0.06)), ((-0.75, -0.05), (0.08, 0.07, 0.05)), ((0.1, 0.6), (0.09, 0.08, 0.05)),
             ((-0.15, 0.35), (0.06, 0.05, 0.04))]
    out = {}
    for lod in (0, 1):
        G = Geo(561 + lod)
        for i, ((x, y), sz) in enumerate(spots):
            if lod == 1 and sz[0] < 0.09:
                continue
            sub = (2 if sz[0] > 0.12 else 1) if lod == 0 else 1
            _stone(G, rng, (x, y, sz[2] * 0.25), sz, sub, 600 + i)
        out[f'LOD{lod}'] = finish(G, name, c, root, [M['wood']], lod, wind='none')
    root['kind'] = 'rock'
    return out


# ---------------------------------------------------------------- Scots pine (rebuilt)
def tree_pine(M=None):
    """Scots pine, 21 m: a tall straight trunk, grey and fissured below, thin and orange above; a few dead stubs; an
    open, flat-topped crown of separate pads of long grey-green needles on near-horizontal limbs (cell 'pine')"""
    M = M or mats()
    name = 'tree_pine'
    rng = np.random.default_rng(631)
    c, root = C.asset(name, 'biome')
    H = 21.0
    trunk = [Vector((0, 0, -0.1)), Vector((0.08, 0.04, 4.5)), Vector((0.22, -0.05, 9.5)), Vector((0.3, 0.02, 13.4)), Vector((0.24, 0.1, 17.2)),
             Vector((0.2, 0.12, H - 0.4))]
    rad = [0.4, 0.33, 0.26, 0.19, 0.11, 0.04]
    limbs = []
    for k in range(13):
        z = 11.2 + 8.6 * (k / 12) ** 0.9 + rng.normal(0, 0.25)
        az = k * 2.4 + rng.normal(0, 0.35)
        s = (z - 11.2) / 8.6
        el = math.radians(rng.uniform(5, 25) + 25 * s)
        d = Vector((math.cos(az) * math.cos(el), math.sin(az) * math.cos(el), math.sin(el)))
        Lb = (5.2 - 3.0 * s) * rng.uniform(0.8, 1.1)
        p0 = Vector((0.3 * (1 - s) + 0.2 * s, 0.05, z))
        pts = V.branch_pts(p0, d, Lb, 4, -0.15, rng)
        limbs.append((pts, s))
    subs = []
    for pts, s in limbs:
        for j in range(3):
            q = pts[1 + j]
            dd = (pts[-1] - pts[0]).normalized() + Vector((rng.normal(0, 0.8), rng.normal(0, 0.8), 0.35))
            subs.append(V.branch_pts(q, dd, rng.uniform(0.9, 1.6) * (1 - 0.4 * s), 3, 0.0, rng))
    # pads: each limb's end and its sub-branches' ends carry a pad of needle sprays
    pads = [pts[-1] for pts, _ in limbs] + [sb[-1] for sb in subs] + [Vector((0.2, 0.12, H - 0.6))]
    stubs = []
    for k in range(9):
        z = rng.uniform(5.0, 11.0); az = rng.uniform(0, TAU)
        d = Vector((math.cos(az), math.sin(az), rng.uniform(-0.3, 0.1))).normalized()
        p0 = Vector((0.15, 0, z))
        stubs.append([p0, p0 + d * rng.uniform(0.3, 0.8)])
    uv, size = cell('flora_shrub', 'pine')
    out = {}
    for lod in (0, 1):
        G = Geo(631 + lod)
        seg = 10 if lod == 0 else 6
        # lower trunk grey and fissured (bark_biome 'acacia' column), upper orange plates (the 'pine' column)
        bark_col_tube(G, trunk[:4], rad[:4], seg, 2, (0.8, 0.74, 0.68), vscale=1.2)
        bark_col_tube(G, trunk[3:], rad[3:], seg, 1, (1, 0.95, 0.9), vscale=1.0)
        for pts, s in limbs:
            bark_col_tube(G, pts, [0.11 * (1 - i / len(pts) * 0.75) for i in range(len(pts))], 5 if lod == 0 else 3, 1, (0.95, 0.9, 0.85))
        if lod == 0:
            for sb in subs:
                bark_col_tube(G, sb, [0.035, 0.025, 0.016, 0.008], 3, 1, (0.9, 0.85, 0.8))
            for st in stubs:
                bark_col_tube(G, st, [0.035, 0.008], 3, 2, (0.7, 0.66, 0.62))
        rr = np.random.default_rng(690)
        per = (21, 8)[lod]
        k = (2.6, 3.6)[lod]
        for i, pc in enumerate(pads):
            # a pad: a flattened cluster, sprays radiating out and up from its centre
            n = per if i < len(limbs) else int(per * 0.7)
            hz = Vector((pc.x, pc.y, 0))
            outw = hz.normalized() if hz.length > 0.2 else Vector((1, 0, 0))
            for j in range(n):
                off = Vector((rr.normal(0, 0.8), rr.normal(0, 0.8), rr.normal(0, 0.28)))
                p = pc + off
                up = (outw * 0.6 + Vector((0, 0, 0.55)) + Vector(rr.normal(0, 0.45, 3))).normalized()
                right = up.cross(Vector(rr.normal(0, 1, 3))).normalized()
                s = rr.uniform(0.8, 1.2)
                nrm = (outw * 0.6 + Vector((0, 0, 0.9)) + off * 0.3).normalized()
                V.card(G, p - up * size[1] * k * s * 0.35, right, up, size[0] * k * s, size[1] * k * s, uv, 1, tint_of(rr, (0.92, 0.96, 0.95), 0.08), [nrm])
        out[f'LOD{lod}'] = finish(G, name, c, root, [M['barkB'], M['shrub']], lod, wind='tree', H=H, R=4.5)
    root['kind'] = 'tree'; root['height_m'] = H + 1
    return out


# ---------------------------------------------------------------- the set
GROUNDCOVER = list(GROUND) + ['fern_moss']
SMALL = ['bush_berry', 'bush_rose', 'bush_juniper', 'sapling_birch', 'sapling_spruce', 'log_fallen', 'stump', 'stones_scatter']
NAMES = GROUNDCOVER + SMALL
TREES = ['tree_pine']
BUILD = dict({k: (lambda M, k=k: ground_clump(k, M, GROUND[k])) for k in GROUND},
             fern_moss=fern_moss, bush_berry=lambda M: bush('bush_berry', M, BUSHES['bush_berry']),
             bush_rose=lambda M: bush('bush_rose', M, BUSHES['bush_rose']), bush_juniper=bush_juniper, sapling_birch=sapling_birch,
             sapling_spruce=sapling_spruce, log_fallen=log_fallen, stump=stump, stones_scatter=stones_scatter, tree_pine=tree_pine)


def build_all(names=None):
    M = mats()
    return {nm: BUILD[nm](M) for nm in (names or NAMES + TREES)}


def ship_all(names=None):
    out = {}
    for nm in names or NAMES + TREES:
        out[nm] = C.ship(nm, 'biome' if nm in TREES else CAT, quality=88, tint=True)
    return out
