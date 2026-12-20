# Sky Runner utility helicopter: shared geometry helpers (the paraglider trike's builder, with this aircraft's
# source materials and paths).
# Design frame: f forward, r right, u up (metres); origin on the ground (skids resting) straight under the main rotor's
# mast. Blender: (x, y, z) = (-r, -f, u), so the glTF exporter (+Y up) writes (-r, u, f): glTF +X = the pilot's left,
# +Y = up, +Z = forward (glTF's own "front faces +Z"). Unity's glTF importers negate X, which gives Unity +X right,
# +Y up, +Z forward.
import bpy, math, os
from mathutils import Vector, Matrix

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
BLEND = os.path.join(ROOT, 'art', 'blender', 'helicopter.blend')
OUT = os.path.join(ROOT, 'art', 'export', 'quest', 'aircraft', 'helicopter')
TEX = os.path.join(OUT, 'textures')


def V(f, r, u):
    """a design-frame point as a Blender vector"""
    return Vector((-r, -f, u))


def gltf(p):
    """a Blender point or direction in the glTF frame (x left, y up, z forward)"""
    return [round(p[0] + 0.0, 4), round(p[2] + 0.0, 4), round(-p[1] + 0.0, 4)]


def unity(p):
    """the same in Unity's frame after a glTF import (x right, y up, z forward)"""
    g = gltf(p)
    return [round(-g[0] + 0.0, 4), g[1], g[2]]


# ---------------------------------------------------------------- source materials
# Every face carries the index of its source material (face attribute 'pg_src'): the palette texture and the bakes
# colour it from that. name: (sRGB base, roughness, metallic)
SRC = {
    'paint':      ('#e9e4d4', 0.34, 0.0),   # the airframe's warm white
    'trim':       ('#1f5d4a', 0.34, 0.0),   # spruce green: the belly, the fin, the mast fairing
    'stripe':     ('#d9930f', 0.36, 0.0),   # the amber cheat line (the Bush Runner's paint)
    'liner':      ('#494c4f', 0.92, 0.0),   # the cabin's inner skin: grey felt
    'floor':      ('#232527', 0.82, 0.0),   # ribbed rubber floor mat
    'alu':        ('#c4c8cc', 0.40, 1.0),   # bare aluminium: the basket, steps, hub parts
    'alu_dark':   ('#2a2c30', 0.38, 1.0),   # black anodised: hub, swashplate, brackets
    'steel':      ('#a9adb3', 0.30, 1.0),   # mast, links, bolts
    'stainless':  ('#8b8580', 0.36, 1.0),   # the exhaust
    'skid':       ('#26282b', 0.50, 0.0),   # black painted skid tubes
    'rubber':     ('#141414', 0.85, 0.0),   # grips, boots, pedal pads
    'blade':      ('#2b2d30', 0.48, 0.0),   # rotor blades, matt dark grey
    'blade_tip':  ('#e2b31c', 0.45, 0.0),   # the blades' yellow tip bands
    'grille':     ('#121314', 0.70, 0.3),   # cooling grilles, intakes
    'lamp':       ('#eef1f4', 0.10, 0.0),   # landing light lens, tail light
    'nav_red':    ('#c22218', 0.20, 0.0),
    'nav_green':  ('#18a04a', 0.20, 0.0),
    'red':        ('#b3241c', 0.45, 0.0),   # fuel cap, extinguisher, rotor brake, guards
    'yellow':     ('#d9a018', 0.45, 0.0),   # handles, the cargo hook
    'seat':       ('#2e3236', 0.82, 0.0),   # the seats' cordura
    'seat_trim':  ('#b8641f', 0.78, 0.0),   # amber piping and panels
    'webbing':    ('#1a1b1d', 0.80, 0.0),   # harness webbing
    'panel':      ('#1b1c1e', 0.58, 0.0),   # the instrument panel's wrinkle black
    'bezel':      ('#0d0e0f', 0.42, 0.0),   # instrument bezels, knobs
    'console':    ('#33363a', 0.55, 0.0),   # the pedestal and the consoles, grey
    'placard':    ('#d8d4c4', 0.60, 0.0),   # engraved placards, switch tips
    'glass':      ('#d0dade', 0.05, 0.0),   # canopy and windows (their own material)
}
SRC_NAMES = list(SRC)


def lin(c):
    if isinstance(c, str):
        c = tuple(int(c[i:i + 2], 16) / 255 for i in (1, 3, 5))
    return tuple(v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in c)


# palette: 16 x 16 cells; source i sits in cell (i % 16, i // 16) counted from the top left
PAL_CELLS = 16


def pal_uv(i):
    return ((i % PAL_CELLS + 0.5) / PAL_CELLS, 1 - (i // PAL_CELLS + 0.5) / PAL_CELLS)


# ---------------------------------------------------------------- collections and objects
def coll(name, parent=None):
    c = bpy.data.collections.get(name)
    if c is None:
        c = bpy.data.collections.new(name)
        (parent or bpy.context.scene.collection).children.link(c)
    return c


def clear_coll(name):
    c = bpy.data.collections.get(name)
    if not c:
        return
    for o in list(c.all_objects):
        bpy.data.objects.remove(o, do_unlink=True)
    for ch in list(c.children_recursive):
        bpy.data.collections.remove(ch)
    bpy.data.collections.remove(c)


def world_loc(o):
    p = Vector(o.location)
    q = o.parent
    while q is not None:
        p += q.location
        q = q.parent
    return p


def empty(name, c, at=(0, 0, 0), parent=None, size=0.1, kind='PLAIN_AXES'):
    o = bpy.data.objects.new(name, None)
    o.empty_display_type = kind
    o.empty_display_size = size
    c.objects.link(o)
    if parent is not None:
        o.parent = parent
        o.location = Vector(at) - world_loc(parent)
    else:
        o.location = Vector(at)
    return o


# ---------------------------------------------------------------- mesh builder
class MB:
    """collects geometry: vertices, faces, per-face source material (chassis) or explicit UVs (wing)"""

    def __init__(self):
        self.v = []; self.f = []; self.src = []; self.uv = []; self.sm = []

    def add(self, verts, faces, src='powder', uvs=None, smooth=True):
        o = len(self.v)
        self.v += [tuple(p) for p in verts]
        si = SRC_NAMES.index(src) if src in SRC else -1
        for i, fc in enumerate(faces):
            self.f.append([o + k for k in fc])
            self.src.append(si)
            self.uv.append(uvs[i] if uvs is not None else None)
            self.sm.append(smooth)
        return o

    def extend(self, other):
        o = len(self.v)
        self.v += other.v
        self.f += [[o + k for k in f] for f in other.f]
        self.src += other.src; self.uv += other.uv; self.sm += other.sm

    def tris(self):
        return sum(len(f) - 2 for f in self.f)

    def build(self, name, c, mats, origin=(0, 0, 0), parent=None, matfn=None):
        """mats: the object's material list; matfn(src index) -> slot index (default: glass to 1, else 0)"""
        me = bpy.data.meshes.new(name)
        org = Vector(origin)
        me.from_pydata([Vector(p) - org for p in self.v], [], self.f)
        uvl = me.uv_layers.new(name='UVMap')
        a = me.attributes.new('pg_src', 'INT', 'FACE')
        gi = SRC_NAMES.index('glass')
        for poly in me.polygons:
            i = poly.index
            poly.use_smooth = self.sm[i]
            s = self.src[i]
            a.data[i].value = s
            if matfn:
                poly.material_index = matfn(s)
            elif len(mats) > 1 and s == gi:
                poly.material_index = 1
            uv = self.uv[i]
            for k, li in enumerate(poly.loop_indices):
                uvl.data[li].uv = uv[k] if uv is not None else pal_uv(max(s, 0))
        for m in mats:
            me.materials.append(m)
        me.validate(clean_customdata=False)
        o = bpy.data.objects.new(name, me)
        c.objects.link(o)
        if parent is not None:
            o.parent = parent
            o.location = org - world_loc(parent)
        else:
            o.location = org
        return o


# ---------------------------------------------------------------- shapes (all points in Blender space)
def _perp(t):
    a = Vector((0, 0, 1)) if abs(t.z) < 0.9 else Vector((1, 0, 0))
    n = a.cross(t); n.normalize()
    return n


DETAIL = 1.0      # LOD0 is built with more sides on every round part (set by the build script)


def _seg(seg):
    return seg if seg < 8 else max(8, int(round(seg * DETAIL)))


def fillet(pts, d=0.08, steps=6):
    """round the corners of a polyline with quadratic arcs of reach d"""
    pts = [Vector(p) for p in pts]
    if len(pts) < 3:
        return pts
    out = [pts[0]]
    for i in range(1, len(pts) - 1):
        a, b, c = pts[i - 1], pts[i], pts[i + 1]
        da = min(d, (b - a).length * 0.45); dc = min(d, (c - b).length * 0.45)
        p0 = b + (a - b).normalized() * da; p2 = b + (c - b).normalized() * dc
        for k in range(steps + 1):
            t = k / steps
            out.append((1 - t) ** 2 * p0 + 2 * (1 - t) * t * b + t * t * p2)
    out.append(pts[-1])
    return out


def tube(mb, pts, rad, seg=12, src='powder', closed=False, cap=True, smooth=True):
    seg = _seg(seg)
    pts = [Vector(p) for p in pts]
    n = len(pts)
    rads = list(rad) if isinstance(rad, (list, tuple)) else [rad] * n
    ts = []
    for i in range(n):
        t = (pts[(i + 1) % n] - pts[i - 1]) if closed else (pts[min(i + 1, n - 1)] - pts[max(i - 1, 0)])
        ts.append(t.normalized())
    nr = _perp(ts[0])
    verts = []
    for i in range(n):
        t = ts[i]
        nr = (nr - t * nr.dot(t)).normalized()
        b = t.cross(nr)
        for k in range(seg):
            a = 2 * math.pi * k / seg
            verts.append(pts[i] + rads[i] * (math.cos(a) * nr + math.sin(a) * b))
    faces = []
    for i in range(n if closed else n - 1):
        j = (i + 1) % n
        for k in range(seg):
            k2 = (k + 1) % seg
            faces.append([i * seg + k, i * seg + k2, j * seg + k2, j * seg + k])
    mb.add(verts, faces, src, smooth=smooth)
    if cap and not closed:
        for i, rev in ((0, True), (n - 1, False)):
            ring = verts[i * seg:(i + 1) * seg]
            fc = list(range(seg))
            mb.add(ring, [fc[::-1] if rev else fc], src, smooth=False)
    return verts


def revolve(mb, prof, center, axis, seg=24, src='powder', smooth=True, cap0=False, cap1=False):
    """prof: [(radius, axial)] revolved around axis through center"""
    seg = _seg(seg)
    # the profile is taken anticlockwise in the (radius, axial) plane, closed along the axis: turned round if it is not
    loop = list(prof) + [(0.0, prof[-1][1]), (0.0, prof[0][1])]
    if sum(loop[i][0] * loop[(i + 1) % len(loop)][1] - loop[(i + 1) % len(loop)][0] * loop[i][1] for i in range(len(loop))) < 0:
        prof = list(prof)[::-1]; cap0, cap1 = cap1, cap0
    axis = Vector(axis).normalized(); c = Vector(center)
    nr = _perp(axis); b = axis.cross(nr)
    verts = []
    for k in range(seg):
        a = 2 * math.pi * k / seg
        d = math.cos(a) * nr + math.sin(a) * b
        for (rr, ax) in prof:
            verts.append(c + axis * ax + d * rr)
    m = len(prof); faces = []
    for k in range(seg):
        k2 = (k + 1) % seg
        for i in range(m - 1):
            faces.append([k * m + i, k2 * m + i, k2 * m + i + 1, k * m + i + 1])
    mb.add(verts, faces, src, smooth=smooth)
    for i, flag in ((0, cap0), (m - 1, cap1)):
        if flag and prof[i][0] > 1e-5:
            ring = [verts[k * m + i] for k in range(seg)]
            fc = list(range(seg))
            mb.add(ring, [fc[::-1] if i == 0 else fc], src, smooth=False)
    return verts


def rbox(mb, center, size, rr=0.01, n=3, src='powder', rot=None, smooth=True):
    """a box (size in its local x, y, z) with edges rounded to radius rr, n segments per rounded corner"""
    H = [s / 2 for s in size]
    rr = max(1e-4, min(rr, *(h * 0.98 for h in H)))
    inner = [h - rr for h in H]
    keys = {}; base = []

    def samples(h):
        s = [-h + rr - rr * math.cos(math.pi / 2 * k / n) for k in range(n + 1)]
        return s + [-x for x in reversed(s)]

    def vid(p):
        k = tuple(round(x, 7) for x in p)
        if k not in keys:
            keys[k] = len(base); base.append(p)
        return keys[k]
    faces = []
    for ax in range(3):
        ua, va = [a for a in range(3) if a != ax]
        for sgn in (-1, 1):
            su = samples(H[ua]); sv = samples(H[va])
            ids = []
            for a_ in su:
                row = []
                for b_ in sv:
                    p = [0.0, 0.0, 0.0]; p[ax] = sgn * H[ax]; p[ua] = a_; p[va] = b_
                    row.append(vid(p))
                ids.append(row)
            for i in range(len(su) - 1):
                for j in range(len(sv) - 1):
                    q = [ids[i][j], ids[i + 1][j], ids[i + 1][j + 1], ids[i][j + 1]]
                    q = [x for k, x in enumerate(q) if x not in q[:k]]
                    if len(q) >= 3:
                        faces.append(q)
    verts = []
    for p in base:
        q = Vector([max(-inner[i], min(inner[i], p[i])) for i in range(3)])
        d = Vector(p) - q
        verts.append(q + (d.normalized() * rr if d.length > 1e-9 else d))
    out = []
    for q in faces:
        a, b, d = (verts[i] for i in q[:3])
        nrm = (b - a).cross(d - a)
        cen = sum((verts[i] for i in q), Vector()) / len(q)
        if nrm.length < 1e-12:
            continue
        out.append(q[::-1] if nrm.dot(cen) < 0 else q)
    M = rot if rot is not None else Matrix.Identity(3)
    c = Vector(center)
    mb.add([c + M @ p for p in verts], out, src, smooth=smooth)


def box8(mb, center, size, src='powder', rot=None, smooth=False):
    """a plain box: 8 vertices, 6 quads"""
    M = rot if rot is not None else Matrix.Identity(3)
    c = Vector(center); hx, hy, hz = (x / 2 for x in size)
    verts = [c + M @ Vector((x * hx, y * hy, z * hz)) for (x, y, z) in
             [(-1, -1, -1), (1, -1, -1), (1, 1, -1), (-1, 1, -1), (-1, -1, 1), (1, -1, 1), (1, 1, 1), (-1, 1, 1)]]
    faces = [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]]
    mb.add(verts, faces, src, smooth=smooth)


def frame_from(fwd, up=(0, 0, 1)):
    """a rotation matrix whose local +Y is fwd and local +Z is as close to up as it can be"""
    y = Vector(fwd).normalized()
    x = y.cross(Vector(up))
    if x.length < 1e-6:
        x = y.cross(Vector((1, 0, 0)))
    x.normalize(); z = x.cross(y)
    return Matrix((x, y, z)).transposed()


def bolt(mb, at, axis, d=0.008, src='steel', seg=6):
    """a hex bolt head on a washer, its axis pointing out of the surface"""
    ax = Vector(axis).normalized(); at = Vector(at)
    revolve(mb, [(0.0, 0.0), (d * 1.2, 0.0), (d * 1.2, d * 0.15), (d * 0.95, d * 0.15), (d * 0.95, d * 0.8), (0.0, d * 0.8)],
            at, ax, seg=seg, src=src, smooth=False)


def weld(mb, at, axis, r, src='weld', seg=12, w=0.0045):
    """a weld bead ring around a tube (radius r) where it meets another"""
    revolve(mb, [(r * 0.98, -w), (r + w * 0.8, -w * 0.35), (r + w * 0.8, w * 0.35), (r * 0.98, w)], at, axis, seg=seg, src=src)


def strip(mb, a, b, w, t, src='webbing', up=(0, 0, 1), uv=None):
    """a flat strap from a to b, w wide and t thick, its wide face towards up"""
    a = Vector(a); b = Vector(b)
    d = b - a; L = d.length
    if L < 1e-6:
        return
    M = frame_from(d, up)
    c = (a + b) / 2
    verts = [c + M @ Vector((x * w / 2, y * L / 2, z * t / 2))
             for (x, y, z) in [(-1, -1, -1), (1, -1, -1), (1, 1, -1), (-1, 1, -1), (-1, -1, 1), (1, -1, 1), (1, 1, 1), (-1, 1, 1)]]
    faces = [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]]
    mb.add(verts, faces, src, uvs=[[uv] * 4] * 6 if uv else None, smooth=False)


def prism(mb, a, b, rad, uv=None, sides=3, src='net'):
    """a thin line from a to b as an open prism (2*sides triangles)"""
    a = Vector(a); b = Vector(b); t = (b - a).normalized()
    n = _perp(t); bb = t.cross(n)
    verts = []
    for p in (a, b):
        for k in range(sides):
            ang = 2 * math.pi * k / sides
            verts.append(p + rad * (math.cos(ang) * n + math.sin(ang) * bb))
    faces = [[k, (k + 1) % sides, sides + (k + 1) % sides, sides + k] for k in range(sides)]
    mb.add(verts, faces, src, uvs=[[uv] * 4] * sides if uv else None, smooth=True)


def save():
    os.makedirs(os.path.dirname(BLEND), exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=BLEND, compress=True)
    print('saved', BLEND)
