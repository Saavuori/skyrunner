# Sky Runner environment: procedural Cycles materials for hard-surface assets. They are only used for baking
# (env_common.bake turns them into one base colour / ORM / normal set per asset), so they may use anything Cycles
# can bake: world position, ambient occlusion, noise. Weathering is driven by height above the ground (splash dirt),
# AO (grime in corners) and vertical streaks (rain runs down from edges).
import bpy, math
import env_common as C


def _in(node, name, kind=None):
    for s in node.inputs:
        if s.name == name and s.enabled and (kind is None or s.type == kind):
            return s
    return node.inputs[name]


def _out(node, name, kind=None):
    for s in node.outputs:
        if s.name == name and s.enabled and (kind is None or s.type == kind):
            return s
    return node.outputs[name]


class NB:
    def __init__(self, m):
        self.nt = m.node_tree
        self.N = self.nt.nodes.new
        self.L = self.nt.links.new

    def math(self, op, a, b=None, c=None, clamp=False):
        n = self.N('ShaderNodeMath'); n.operation = op; n.use_clamp = clamp
        for i, v in enumerate((a, b, c)):
            if v is None:
                continue
            if isinstance(v, (int, float)):
                n.inputs[i].default_value = v
            else:
                self.L(v, n.inputs[i])
        return n.outputs[0]

    def mix(self, fac, a, b):
        n = self.N('ShaderNodeMix'); n.data_type = 'RGBA'
        for sock, v in ((_in(n, 'Factor', 'VALUE'), fac), (_in(n, 'A', 'RGBA'), a), (_in(n, 'B', 'RGBA'), b)):
            if isinstance(v, (int, float)):
                sock.default_value = v
            elif isinstance(v, tuple):
                sock.default_value = v if len(v) == 4 else v + (1,)
            else:
                self.L(v, sock)
        return _out(n, 'Result', 'RGBA')

    def noise(self, vec, scale, detail=4, rough=0.55, distortion=0.0, dims='3D', w=0.0):
        n = self.N('ShaderNodeTexNoise'); n.noise_dimensions = dims
        n.inputs['Scale'].default_value = scale; n.inputs['Detail'].default_value = detail
        n.inputs['Roughness'].default_value = rough; n.inputs['Distortion'].default_value = distortion
        if dims == '4D':
            n.inputs['W'].default_value = w
        if vec is not None:
            self.L(vec, n.inputs['Vector'])
        return n.outputs['Fac']

    def mapping(self, vec, scale=(1, 1, 1), loc=(0, 0, 0)):
        n = self.N('ShaderNodeMapping'); n.inputs['Scale'].default_value = scale; n.inputs['Location'].default_value = loc
        self.L(vec, n.inputs['Vector'])
        return n.outputs['Vector']

    def ramp(self, v, a, b):
        """smoothstep-ish map v from [a, b] to [0, 1]"""
        n = self.N('ShaderNodeMapRange'); n.interpolation_type = 'SMOOTHSTEP'
        n.inputs['From Min'].default_value = a; n.inputs['From Max'].default_value = b
        self.L(v, n.inputs['Value'])
        return n.outputs['Result']

    def sep(self, vec):
        n = self.N('ShaderNodeSeparateXYZ'); self.L(vec, n.inputs[0])
        return n.outputs

    def comb(self, x=0.0, y=0.0, z=0.0):
        n = self.N('ShaderNodeCombineXYZ')
        for i, v in enumerate((x, y, z)):
            if isinstance(v, (int, float)):
                n.inputs[i].default_value = v
            else:
                self.L(v, n.inputs[i])
        return n.outputs[0]

    def rgb(self, c):
        n = self.N('ShaderNodeRGB'); n.outputs[0].default_value = tuple(c) + (1,)
        return n.outputs[0]


def lin(c):
    if isinstance(c, str):
        c = tuple(int(c[i:i + 2], 16) / 255 for i in (1, 3, 5))
    return tuple(v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in c)


def pmat(name, col, rough=0.7, metal=0.0, pattern=None, axis='X', period=0.076, depth=0.012, var=0.18, nscale=2.0,
         grime=0.6, splash=0.6, streak=0.0, streak_col=None, wear=0.0, wear_col=None, rust=0.0, bump=0.25, fine=0.15,
         board=0.2, panel=1.2, ground=0.0):
    """col: '#hex' (sRGB). pattern: None, 'corrugate', 'planks', 'vplanks', 'panels', 'blocks', 'tiles'.
    axis: the axis the corrugations or planks run across ('X', 'Y' or 'Z'). ground: z of the ground (splash dirt)."""
    m = bpy.data.materials.get(name)
    if m is not None:
        bpy.data.materials.remove(m)
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree; nt.nodes.clear()
    B = NB(m)
    out = B.N('ShaderNodeOutputMaterial')
    bs = B.N('ShaderNodeBsdfPrincipled')
    B.L(bs.outputs[0], out.inputs['Surface'])
    geo = B.N('ShaderNodeNewGeometry')
    P = geo.outputs['Position']
    X, Y, Z = B.sep(P)
    base = B.rgb(lin(col))
    # broad colour variation and fine mottling
    n1 = B.noise(P, nscale, 6, 0.6)
    n2 = B.noise(P, nscale * 14, 3, 0.5)
    v1 = B.math('MULTIPLY_ADD', n1, var * 2, 1 - var)
    v2 = B.math('MULTIPLY_ADD', n2, 0.12, 0.94)
    shade = B.math('MULTIPLY', v1, v2)
    c = B.mix(1.0, base, base)  # placeholder to get an RGBA socket
    cm = B.N('ShaderNodeMix'); cm.data_type = 'RGBA'; cm.blend_type = 'MULTIPLY'
    _in(cm, 'Factor', 'VALUE').default_value = 1.0
    B.L(base, _in(cm, 'A', 'RGBA'))
    sc = B.N('ShaderNodeCombineColor'); B.L(shade, sc.inputs[0]); B.L(shade, sc.inputs[1]); B.L(shade, sc.inputs[2])
    B.L(sc.outputs[0], _in(cm, 'B', 'RGBA'))
    c = _out(cm, 'Result', 'RGBA')
    height = B.math('MULTIPLY', n2, fine * 0.2)
    rgh = B.math('MULTIPLY_ADD', n1, 0.12, rough - 0.06)
    # patterns
    ax = {'X': X, 'Y': Y, 'Z': Z}[axis]
    if pattern == 'corrugate':
        s = B.math('SINE', B.math('MULTIPLY', ax, 2 * math.pi / period))
        height = B.math('MULTIPLY_ADD', s, 0.5, height)
        # paler crests, darker valleys (dirt collects)
        cr = B.math('MULTIPLY_ADD', s, 0.06, 0.97)
        cc = B.N('ShaderNodeCombineColor'); [B.L(cr, cc.inputs[i]) for i in range(3)]
        mm = B.N('ShaderNodeMix'); mm.data_type = 'RGBA'; mm.blend_type = 'MULTIPLY'; _in(mm, 'Factor', 'VALUE').default_value = 1
        B.L(c, _in(mm, 'A', 'RGBA')); B.L(cc.outputs[0], _in(mm, 'B', 'RGBA')); c = _out(mm, 'Result', 'RGBA')
    elif pattern in ('planks', 'vplanks'):
        # boards of width `board` across `axis`: a groove at each joint and a colour per board
        q = B.math('DIVIDE', ax, board)
        fr = B.math('FRACT', q)
        idx = B.math('FLOOR', q)
        groove = B.math('MULTIPLY', B.ramp(fr, 0.0, 0.05), B.ramp(fr, 1.0, 0.95))
        height = B.math('MULTIPLY_ADD', groove, 1.0, height)
        pb = B.noise(B.comb(idx, B.math('MULTIPLY', idx, 0.37), 0.5), 3.3, 1, 0.5)
        pv = B.math('MULTIPLY_ADD', pb, 0.3, 0.85)
        # grain: noise stretched along the board
        grain_scale = {'X': (2, 60, 60), 'Y': (60, 2, 60), 'Z': (60, 60, 2)}[axis] if pattern == 'planks' else {'X': (60, 3, 3), 'Y': (3, 60, 3), 'Z': (3, 3, 60)}[axis]
        gr = B.noise(B.mapping(P, (1, 1, 1)), 1.0, 2, 0.5)
        gr = B.noise(B.mapping(P, grain_scale), 1.0, 6, 0.6)
        gv = B.math('MULTIPLY_ADD', gr, 0.25, 0.85)
        f = B.math('MULTIPLY', B.math('MULTIPLY', pv, gv), B.math('MULTIPLY_ADD', groove, 0.5, 0.5))
        cc = B.N('ShaderNodeCombineColor'); [B.L(f, cc.inputs[i]) for i in range(3)]
        mm = B.N('ShaderNodeMix'); mm.data_type = 'RGBA'; mm.blend_type = 'MULTIPLY'; _in(mm, 'Factor', 'VALUE').default_value = 1
        B.L(c, _in(mm, 'A', 'RGBA')); B.L(cc.outputs[0], _in(mm, 'B', 'RGBA')); c = _out(mm, 'Result', 'RGBA')
        height = B.math('MULTIPLY_ADD', gr, 0.15, height)
    elif pattern in ('panels', 'blocks', 'tiles'):
        # seams on a grid: panels (vertical seams every `panel` m plus horizontal), blocks (masonry 0.4 x 0.2)
        if pattern == 'blocks':
            sx, sz = 0.4, 0.2
        elif pattern == 'tiles':
            sx, sz = panel, panel
        else:
            sx, sz = panel, panel * 2
        def seam(v, s):
            fr = B.math('FRACT', B.math('DIVIDE', v, s))
            return B.math('MULTIPLY', B.ramp(fr, 0.0, 0.02 / s * 1.5), B.ramp(fr, 1.0, 1 - 0.02 / s * 1.5))
        if pattern == 'tiles':
            sm = B.math('MULTIPLY', seam(X, sx), seam(Y, sz))
        else:
            row = B.math('FLOOR', B.math('DIVIDE', Z, sz))
            off = B.math('MULTIPLY', B.math('MODULO', row, 2.0), sx / 2)
            sm = B.math('MULTIPLY', B.math('MULTIPLY', seam(B.math('ADD', X, off), sx), seam(B.math('ADD', Y, off), sx)), seam(Z, sz))
        height = B.math('MULTIPLY_ADD', sm, 1.0, height)
        f = B.math('MULTIPLY_ADD', sm, 0.35, 0.65)
        cc = B.N('ShaderNodeCombineColor'); [B.L(f, cc.inputs[i]) for i in range(3)]
        mm = B.N('ShaderNodeMix'); mm.data_type = 'RGBA'; mm.blend_type = 'MULTIPLY'; _in(mm, 'Factor', 'VALUE').default_value = 1
        B.L(c, _in(mm, 'A', 'RGBA')); B.L(cc.outputs[0], _in(mm, 'B', 'RGBA')); c = _out(mm, 'Result', 'RGBA')
    metal_v = B.math('ADD', 0.0, float(metal))
    # paint wear: a second colour shows through in noisy patches
    if wear > 0:
        wn = B.noise(P, nscale * 3, 8, 0.7, 0.3)
        wm = B.ramp(wn, 0.72 - wear * 0.3, 0.74 - wear * 0.3)
        c = B.mix(wm, c, B.rgb(lin(wear_col or '#6e6a62')))
        rgh = B.math('MULTIPLY_ADD', wm, 0.15, rgh)
        height = B.math('MULTIPLY_ADD', wm, -0.3, height)
    # rust: patches and runs, kill the metal there
    if rust > 0:
        rn = B.noise(B.mapping(P, (1, 1, 0.35)), nscale * 2, 8, 0.65, 0.4)
        rm = B.ramp(rn, 0.7 - rust * 0.35, 0.78 - rust * 0.3)
        rc = B.mix(B.noise(P, 30, 3), B.rgb(lin('#5a2d14')), B.rgb(lin('#8a4a22')))
        c = B.mix(rm, c, rc)
        rgh = B.math('MULTIPLY_ADD', rm, 0.35, rgh)
        metal_v = B.math('MULTIPLY', metal_v, B.math('SUBTRACT', 1.0, rm))
        height = B.math('MULTIPLY_ADD', rm, 0.2, height)
    # vertical streaks (rain runs)
    if streak > 0:
        sn = B.noise(B.mapping(P, (9, 9, 0.5)), 1.5, 4, 0.5)
        sm = B.math('MULTIPLY', B.ramp(sn, 0.55, 0.75), streak)
        c = B.mix(sm, c, B.rgb(lin(streak_col or '#3b342a')))
    # grime in corners (AO) and splash dirt near the ground
    if grime > 0:
        ao = B.N('ShaderNodeAmbientOcclusion'); ao.inputs['Distance'].default_value = 0.6; ao.samples = 8
        g = B.math('MULTIPLY', B.math('SUBTRACT', 1.0, ao.outputs['AO']), grime)
        g = B.math('MULTIPLY', g, B.math('MULTIPLY_ADD', B.noise(P, 4, 4), 0.8, 0.6), clamp=True)
        c = B.mix(g, c, B.rgb(lin('#2e2a22')))
    if splash > 0:
        zr = B.math('SUBTRACT', 1.0, B.ramp(B.math('SUBTRACT', Z, ground), 0.0, 0.7))
        zs = B.math('MULTIPLY', B.math('MULTIPLY', zr, splash), B.math('MULTIPLY_ADD', B.noise(P, 6, 5), 0.8, 0.5), clamp=True)
        c = B.mix(zs, c, B.rgb(lin('#5c4a35')))
        rgh = B.math('MULTIPLY_ADD', zs, 0.2, rgh)
    B.L(c, bs.inputs['Base Color'])
    B.L(B.math('MINIMUM', B.math('MAXIMUM', rgh, 0.04), 1.0), bs.inputs['Roughness'])
    B.L(metal_v, bs.inputs['Metallic'])
    bp = B.N('ShaderNodeBump'); bp.inputs['Strength'].default_value = bump; bp.inputs['Distance'].default_value = depth
    B.L(height, bp.inputs['Height']); B.L(bp.outputs['Normal'], bs.inputs['Normal'])
    return m


def rockmat(name, kind='granite', moss=0.0):
    """rock for the boulders and cliffs: layered noise colour, cracks from Voronoi, moss on up-facing faces"""
    m = bpy.data.materials.get(name)
    if m is not None:
        bpy.data.materials.remove(m)
    m = bpy.data.materials.new(name); m.use_nodes = True
    nt = m.node_tree; nt.nodes.clear()
    B = NB(m)
    out = B.N('ShaderNodeOutputMaterial'); bs = B.N('ShaderNodeBsdfPrincipled'); B.L(bs.outputs[0], out.inputs['Surface'])
    geo = B.N('ShaderNodeNewGeometry'); P = geo.outputs['Position']; Nw = geo.outputs['Normal']
    pal = {'granite': ('#57554f', '#7b7871', '#99958d'), 'basalt': ('#1e1c1b', '#2f2c2a', '#45403c'),
           'limestone': ('#7a7466', '#9a927f', '#b3aa95')}[kind]
    n1 = B.noise(P, 0.6, 8, 0.65, 0.2)
    n2 = B.noise(P, 6.0, 6, 0.6)
    cr = B.N('ShaderNodeValToRGB')
    cr.color_ramp.elements[0].color = lin(pal[0]) + (1,); cr.color_ramp.elements[1].color = lin(pal[2]) + (1,)
    el = cr.color_ramp.elements.new(0.5); el.color = lin(pal[1]) + (1,)
    B.L(B.math('MULTIPLY_ADD', n1, 0.7, B.math('MULTIPLY', n2, 0.3)), cr.inputs[0])
    c = cr.outputs['Color']
    # speckle (granite crystals) / vesicles (basalt)
    vo = B.N('ShaderNodeTexVoronoi'); vo.inputs['Scale'].default_value = 140 if kind == 'granite' else 40
    B.L(P, vo.inputs['Vector'])
    sp = B.ramp(_out(vo, 'Distance'), 0.25, 0.05)
    c = B.mix(B.math('MULTIPLY', sp, 0.35 if kind == 'granite' else 0.6), c, B.rgb(lin('#1a1918')))
    # cracks
    vc = B.N('ShaderNodeTexVoronoi'); vc.feature = 'DISTANCE_TO_EDGE'; vc.inputs['Scale'].default_value = 0.9
    vc.inputs['Randomness'].default_value = 1.0
    # warp the crack network so it is not a tidy cell pattern, and gate it so only some edges crack
    wp = B.N('ShaderNodeVectorMath'); wp.operation = 'ADD'
    B.L(B.mapping(P, (1, 1, 1.6)), wp.inputs[0])
    wn = B.N('ShaderNodeTexNoise'); wn.inputs['Scale'].default_value = 1.2; wn.inputs['Detail'].default_value = 4
    B.L(P, wn.inputs['Vector'])
    wsc = B.N('ShaderNodeVectorMath'); wsc.operation = 'SCALE'; wsc.inputs['Scale'].default_value = 0.6
    B.L(wn.outputs['Color'], wsc.inputs[0]); B.L(wsc.outputs[0], wp.inputs[1])
    B.L(wp.outputs[0], vc.inputs['Vector'])
    gate = B.ramp(B.noise(P, 0.7, 3), 0.45, 0.6)
    crack = B.math('MULTIPLY', B.ramp(_out(vc, 'Distance'), 0.018, 0.0), gate)
    c = B.mix(B.math('MULTIPLY', crack, 0.45), c, B.rgb(lin('#1c1a17')))
    # dark weathering streaks down the faces
    st = B.ramp(B.noise(B.mapping(P, (6, 6, 0.4)), 1.0, 4), 0.55, 0.8)
    c = B.mix(B.math('MULTIPLY', st, 0.35), c, B.rgb(lin('#2a2620')))
    # lichen / moss on faces pointing up
    up = B.ramp(B.sep(Nw)[2], 0.35, 0.8)
    if moss > 0:
        mn = B.ramp(B.noise(P, 1.5, 8, 0.7), 0.45, 0.6)
        mm = B.math('MULTIPLY', B.math('MULTIPLY', up, mn), moss)
        c = B.mix(mm, c, B.mix(B.noise(P, 25, 4), B.rgb(lin('#2f4214')), B.rgb(lin('#5e6e26'))))
    lich = B.math('MULTIPLY', B.ramp(B.noise(P, 4.0, 6, 0.7), 0.7, 0.74), 0.3)
    c = B.mix(lich, c, B.rgb(lin('#8f8e7c' if kind != 'basalt' else '#5a5852')))
    # ground contact: sand and dirt staining the bottom
    zr = B.math('SUBTRACT', 1.0, B.ramp(B.sep(P)[2], 0.0, 0.5))
    c = B.mix(B.math('MULTIPLY', zr, 0.6), c, B.rgb(lin('#7a6a50')))
    B.L(c, bs.inputs['Base Color'])
    B.L(B.math('MULTIPLY_ADD', n2, 0.15, 0.78 if kind != 'basalt' else 0.7), bs.inputs['Roughness'])
    h = B.math('ADD', B.math('MULTIPLY', n2, 0.5), B.math('MULTIPLY', crack, -1.0))
    h = B.math('ADD', h, B.math('MULTIPLY', sp, -0.15))
    bp = B.N('ShaderNodeBump'); bp.inputs['Strength'].default_value = 0.6; bp.inputs['Distance'].default_value = 0.03
    B.L(h, bp.inputs['Height']); B.L(bp.outputs['Normal'], bs.inputs['Normal'])
    return m


# a small library of the recurring surfaces (each call makes a fresh material named <prefix>.<key>)
LIB = {
    'galv': dict(col='#a3a6a6', rough=0.45, metal=0.85, pattern='corrugate', streak=0.5, streak_col='#6b4a2c', rust=0.25, nscale=1.2),
    'galv_wall': dict(col='#9fa3a3', rough=0.5, metal=0.8, pattern='corrugate', axis='X', streak=0.5, streak_col='#6b4a2c', rust=0.2),
    'roof_red': dict(col='#8e3424', rough=0.6, pattern='corrugate', wear=0.3, wear_col='#7d7a73', rust=0.15, streak=0.3),
    'roof_green': dict(col='#3d5f4a', rough=0.6, pattern='corrugate', wear=0.3, wear_col='#7d7a73', rust=0.15, streak=0.3),
    'roof_blue': dict(col='#355a7a', rough=0.6, pattern='corrugate', wear=0.3, wear_col='#7d7a73', rust=0.15, streak=0.3),
    'roof_rust': dict(col='#7a4a2a', rough=0.85, pattern='corrugate', rust=0.8, streak=0.3),
    'plank_white': dict(col='#dedbd2', rough=0.75, pattern='planks', axis='Z', board=0.18, wear=0.35, wear_col='#7a7468', streak=0.25),
    'plank_blue': dict(col='#5b8fb0', rough=0.75, pattern='planks', axis='Z', board=0.18, wear=0.35, wear_col='#7a7468', streak=0.25),
    'plank_yellow': dict(col='#d8b85a', rough=0.75, pattern='planks', axis='Z', board=0.18, wear=0.35, wear_col='#7a7468', streak=0.25),
    'plank_green': dict(col='#7fa37a', rough=0.75, pattern='planks', axis='Z', board=0.18, wear=0.35, wear_col='#7a7468', streak=0.25),
    'wood_grey': dict(col='#8a8173', rough=0.85, pattern='planks', axis='X', board=0.16, var=0.3, streak=0.2),
    'wood_deck': dict(col='#7d6d58', rough=0.85, pattern='planks', axis='Y', board=0.15, var=0.3),
    'wood_dark': dict(col='#4f3f2e', rough=0.8, var=0.25, nscale=6),
    'wood_post': dict(col='#6b5d4c', rough=0.9, pattern='vplanks', axis='X', board=0.5, var=0.3),
    'plaster_white': dict(col='#e4e0d6', rough=0.85, streak=0.4, nscale=1.5, var=0.12),
    'plaster_pink': dict(col='#e0a6a0', rough=0.85, streak=0.4, nscale=1.5, var=0.12),
    'plaster_turq': dict(col='#6fc0b6', rough=0.85, streak=0.4, nscale=1.5, var=0.12),
    'plaster_yellow': dict(col='#e8cc7a', rough=0.85, streak=0.4, nscale=1.5, var=0.12),
    'concrete': dict(col='#9c988f', rough=0.88, streak=0.5, nscale=1.0, var=0.2, pattern='panels', panel=3.0),
    'concrete_old': dict(col='#8a8579', rough=0.92, streak=0.8, streak_col='#2c2a24', nscale=0.8, var=0.3, wear=0.3, wear_col='#5e5a50'),
    'blocks': dict(col='#a7a297', rough=0.9, pattern='blocks', streak=0.3),
    'stone': dict(col='#8b8475', rough=0.92, pattern='blocks', streak=0.5, var=0.35, nscale=4, grime=0.9),
    'steel_white': dict(col='#e8e8e4', rough=0.4, metal=0.0, streak=0.35, rust=0.1, pattern='panels', panel=1.5),
    'steel_grey': dict(col='#8b8f92', rough=0.45, metal=0.6, rust=0.25, streak=0.3),
    'steel_dark': dict(col='#3a3d40', rough=0.55, metal=0.5, rust=0.2),
    'steel_red': dict(col='#a22c20', rough=0.4, rust=0.2, streak=0.3),
    'steel_yellow': dict(col='#d9a51e', rough=0.45, rust=0.15),
    'steel_orange': dict(col='#d0571e', rough=0.45, rust=0.1),
    'steel_green': dict(col='#4f6a3a', rough=0.5, rust=0.25),
    'steel_blue': dict(col='#2f5a8a', rough=0.45, rust=0.15),
    'rust': dict(col='#6a3a1e', rough=0.9, rust=1.0, nscale=3, var=0.35),
    'alu': dict(col='#b9bcbe', rough=0.35, metal=0.9, pattern='panels', panel=1.0, streak=0.3),
    'alu_old': dict(col='#9fa29f', rough=0.55, metal=0.7, pattern='panels', panel=0.8, streak=0.6, rust=0.35, wear=0.4, wear_col='#c9c2b0'),
    'rubber': dict(col='#1c1c1c', rough=0.9, grime=0.2, splash=0.3),
    'glass': dict(col='#18232a', rough=0.06, grime=0.3, splash=0.0, var=0.05),
    'canvas': dict(col='#b7ab8e', rough=0.95, nscale=3),
    'thatch': dict(col='#9b8458', rough=0.95, pattern='planks', axis='Z', board=0.07, var=0.35, nscale=8, grime=0.8),
    'hull_white': dict(col='#e9e7e1', rough=0.35, streak=0.4, streak_col='#6b5a40', rust=0.08, pattern='panels', panel=2.0),
    'hull_blue': dict(col='#1f4a78', rough=0.35, streak=0.3, rust=0.1),
    'hull_red': dict(col='#962a1e', rough=0.45, rust=0.15, streak=0.3),
    'hull_green': dict(col='#2f5a45', rough=0.45, rust=0.15, streak=0.3),
    'hull_black': dict(col='#1d1e20', rough=0.45, rust=0.2, streak=0.3),
    'antifoul': dict(col='#7a2a1e', rough=0.8, splash=0.0),
    'deck_grey': dict(col='#7c7f7c', rough=0.75, rust=0.15),
    'sail': dict(col='#efece4', rough=0.85, grime=0.2, splash=0.0, nscale=1.5),
    'rope': dict(col='#a8936a', rough=0.95),
    'paint_white': dict(col='#e6e4de', rough=0.55, streak=0.3),
    'paint_red': dict(col='#b0281c', rough=0.55, streak=0.2),
    'paint_orange': dict(col='#e0651c', rough=0.55),
    'paint_yellow': dict(col='#e2b32a', rough=0.5),
    'paint_black': dict(col='#151515', rough=0.6),
    'paint_green': dict(col='#3f6a3a', rough=0.55),
    'paint_blue': dict(col='#2a5c9a', rough=0.5),
    'oil_drum_blue': dict(col='#244e86', rough=0.45, rust=0.35, pattern='corrugate', axis='Z', period=0.29, depth=0.006, streak=0.3),
    'oil_drum_red': dict(col='#9a2a1c', rough=0.45, rust=0.35, pattern='corrugate', axis='Z', period=0.29, depth=0.006, streak=0.3),
    'floor_polish': dict(col='#8f8c86', rough=0.25, pattern='tiles', panel=4.0, var=0.12, splash=0.0, grime=0.3),
    'lamp_white': dict(col='#f5f2e8', rough=0.3, grime=0.0, splash=0.0),
    'moss_stone': dict(col='#6d6a5e', rough=0.95, pattern='blocks', streak=0.6, var=0.4, nscale=3, grime=1.0, wear=0.5, wear_col='#3e5220'),
    'coral': dict(col='#9c917c', rough=0.95, var=0.45, nscale=6, grime=1.0),
}


def lib(prefix, keys, **over):
    out = {}
    for k in keys:
        kw = dict(LIB[k]); kw.update(over.get(k, {}))
        out[k] = pmat(f'{prefix}.{k}', **kw)
    return out


def keep(name, rgb, rough=0.3, emission=None, alpha=None, metal=0.0):
    """a material that is not baked (name starts with K_): lamp lenses, light glass"""
    return C.flat('K_' + name, rgb, rough=rough, metal=metal, emission=emission, alpha=alpha)
