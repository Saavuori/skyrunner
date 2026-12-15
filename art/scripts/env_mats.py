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
    elif pattern == 'lap':
        # lapped weatherboards across `axis` (normally Z): each board thicker at its lower edge, a shadow line under it
        q = B.math('DIVIDE', ax, board)
        fr = B.math('FRACT', q)
        idx = B.math('FLOOR', q)
        lapH = B.math('SUBTRACT', 1.0, fr)
        height = B.math('MULTIPLY_ADD', lapH, 1.0, height)
        shadow = B.ramp(fr, 0.0, 0.09)
        pb = B.noise(B.comb(idx, B.math('MULTIPLY', idx, 0.37), 0.5), 3.3, 1, 0.5)
        pv = B.math('MULTIPLY_ADD', pb, 0.16, 0.92)
        gr = B.noise(B.mapping(P, (3, 3, 60)), 1.0, 6, 0.6)
        f = B.math('MULTIPLY', B.math('MULTIPLY', pv, B.math('MULTIPLY_ADD', gr, 0.08, 0.96)), B.math('MULTIPLY_ADD', shadow, 0.45, 0.55))
        cc = B.N('ShaderNodeCombineColor'); [B.L(f, cc.inputs[i]) for i in range(3)]
        mm = B.N('ShaderNodeMix'); mm.data_type = 'RGBA'; mm.blend_type = 'MULTIPLY'; _in(mm, 'Factor', 'VALUE').default_value = 1
        B.L(c, _in(mm, 'A', 'RGBA')); B.L(cc.outputs[0], _in(mm, 'B', 'RGBA')); c = _out(mm, 'Result', 'RGBA')
    elif pattern == 'sheets':
        # flat-laid roof sheets seen along `axis`: a lap line every `panel` m and rows of fixing screws
        q = B.math('DIVIDE', ax, panel)
        fr = B.math('FRACT', q)
        lap = B.math('MULTIPLY', B.ramp(fr, 0.0, 0.015), 1.0)
        height = B.math('MULTIPLY_ADD', lap, 0.6, height)
        pb = B.noise(B.comb(B.math('FLOOR', q), 0.3, 0.7), 3.3, 1, 0.5)
        f = B.math('MULTIPLY', B.math('MULTIPLY_ADD', pb, 0.14, 0.93), B.math('MULTIPLY_ADD', lap, 0.25, 0.75))
        cc = B.N('ShaderNodeCombineColor'); [B.L(f, cc.inputs[i]) for i in range(3)]
        mm = B.N('ShaderNodeMix'); mm.data_type = 'RGBA'; mm.blend_type = 'MULTIPLY'; _in(mm, 'Factor', 'VALUE').default_value = 1
        B.L(c, _in(mm, 'A', 'RGBA')); B.L(cc.outputs[0], _in(mm, 'B', 'RGBA')); c = _out(mm, 'Result', 'RGBA')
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
        wv = B.mapping(P, (0.35, 0.35, 5.0)) if pattern == 'lap' else P
        wn = B.noise(wv, nscale * 2.2, 10, 0.72, 0.15)
        gate = B.ramp(B.noise(P, 0.6, 2, 0.5), 0.35, 0.65)
        wn = B.math('MULTIPLY_ADD', gate, 0.12, wn)
        wm = B.ramp(wn, 0.78 - wear * 0.22, 0.785 - wear * 0.22)
        fade = B.math('MULTIPLY', B.ramp(B.noise(P, 0.9, 3, 0.5), 0.35, 0.7), 0.25 * wear)
        c = B.mix(fade, c, B.rgb(lin('#c9c4b8')))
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


def roofmat(name, col, rust=0.3, fade=0.3, axis='X', panel=0.76, zeave=3.0, zridge=5.0, metal=0.0, dirt=0.4, fade_col='#b9b1a5'):
    """painted (or bare galvanised, metal > 0) corrugated roof sheets: per-sheet tint, chalky fading, rust bleeding from
    the laps and the eave, dark rain streaks down the slope, lichen. axis: the axis the sheets are laid side by side
    along (across the corrugations); zeave/zridge: heights, so rust gathers toward the eave"""
    m = bpy.data.materials.get(name)
    if m is not None:
        bpy.data.materials.remove(m)
    m = bpy.data.materials.new(name); m.use_nodes = True
    nt = m.node_tree; nt.nodes.clear()
    B = NB(m)
    out = B.N('ShaderNodeOutputMaterial'); bs = B.N('ShaderNodeBsdfPrincipled'); B.L(bs.outputs[0], out.inputs['Surface'])
    geo = B.N('ShaderNodeNewGeometry'); P = geo.outputs['Position']
    X, Y, Z = B.sep(P)
    ax = X if axis == 'X' else Y
    # stretch along the slope: narrow across the sheets
    slope_map = (14, 0.5, 0.5) if axis == 'X' else (0.5, 14, 0.5)
    q = B.math('DIVIDE', ax, panel)
    fr = B.math('FRACT', q); sid = B.math('FLOOR', q)
    lap = B.math('MULTIPLY', B.ramp(fr, 0.0, 0.012), B.ramp(fr, 1.0, 0.985))
    sheet_t = B.noise(B.comb(sid, 0.31, 0.77), 4.1, 1, 0.5)
    c = B.rgb(lin(col))
    # per-sheet shade and a broad chalky fade
    sv = B.math('MULTIPLY_ADD', sheet_t, 0.16, 0.92)
    cc = B.N('ShaderNodeCombineColor'); [B.L(sv, cc.inputs[i]) for i in range(3)]
    mm = B.N('ShaderNodeMix'); mm.data_type = 'RGBA'; mm.blend_type = 'MULTIPLY'; _in(mm, 'Factor', 'VALUE').default_value = 1
    B.L(c, _in(mm, 'A', 'RGBA')); B.L(cc.outputs[0], _in(mm, 'B', 'RGBA')); c = _out(mm, 'Result', 'RGBA')
    fd = B.math('MULTIPLY', B.ramp(B.noise(P, 0.35, 4, 0.55), 0.3, 0.75), fade)
    c = B.mix(fd, c, B.rgb(lin(fade_col)))
    # fine mottling
    mo = B.math('MULTIPLY_ADD', B.noise(P, 9.0, 6, 0.6), 0.14, 0.93)
    cc2 = B.N('ShaderNodeCombineColor'); [B.L(mo, cc2.inputs[i]) for i in range(3)]
    m2 = B.N('ShaderNodeMix'); m2.data_type = 'RGBA'; m2.blend_type = 'MULTIPLY'; _in(m2, 'Factor', 'VALUE').default_value = 1
    B.L(c, _in(m2, 'A', 'RGBA')); B.L(cc2.outputs[0], _in(m2, 'B', 'RGBA')); c = _out(m2, 'Result', 'RGBA')
    rgh = B.math('MULTIPLY_ADD', fd, 0.25, 0.5 if metal == 0 else 0.38)
    # rust: bleeding out of the laps and up from the eave, broken up along the slope
    toward_eave = B.math('SUBTRACT', 1.0, B.ramp(Z, zeave, zeave + (zridge - zeave) * 0.6))
    rn = B.noise(B.mapping(P, slope_map), 1.2, 8, 0.65, 0.2)
    lapd = B.math('SUBTRACT', 1.0, B.math('MINIMUM', B.ramp(fr, 0.0, 0.05), B.ramp(fr, 1.0, 0.95)))
    rmask = B.math('ADD', B.math('MULTIPLY', lapd, 0.25), B.math('MULTIPLY', toward_eave, 0.3))
    rmask = B.math('ADD', rmask, B.math('MULTIPLY', B.noise(P, 1.4, 6, 0.6), 0.5))
    rm = B.ramp(B.math('MULTIPLY', rmask, B.math('ADD', rn, 0.5)), 0.78 - rust * 0.42, 0.84 - rust * 0.42)
    rc = B.mix(B.noise(P, 22, 4), B.rgb(lin('#4a2412')), B.rgb(lin('#8c4a22')))
    c = B.mix(B.math('MULTIPLY', rm, 0.9), c, rc)
    rgh = B.math('MULTIPLY_ADD', rm, 0.35, rgh)
    # dark rain streaks down the slope and dirt in the laps
    st = B.ramp(B.noise(B.mapping(P, slope_map), 2.0, 4, 0.5), 0.55, 0.78)
    c = B.mix(B.math('MULTIPLY', st, 0.35 * dirt), c, B.rgb(lin('#3a342b')))
    c = B.mix(B.math('MULTIPLY', lap, 0.35), c, B.rgb(lin('#2c2822')))
    # lichen and dark mould patches
    li = B.ramp(B.noise(P, 2.5, 8, 0.7), 0.66, 0.7)
    c = B.mix(B.math('MULTIPLY', li, 0.4 * dirt), c, B.rgb(lin('#55513f')))
    B.L(c, bs.inputs['Base Color'])
    B.L(B.math('MINIMUM', rgh, 0.95), bs.inputs['Roughness'])
    if metal > 0:
        B.L(B.math('MULTIPLY', B.math('SUBTRACT', 1.0, rm), metal), bs.inputs['Metallic'])
    h = B.math('ADD', B.math('MULTIPLY', lap, 0.4), B.math('MULTIPLY', rm, 0.15))
    h = B.math('ADD', h, B.math('MULTIPLY', B.noise(P, 30, 4), 0.05))
    bp = B.N('ShaderNodeBump'); bp.inputs['Strength'].default_value = 0.3; bp.inputs['Distance'].default_value = 0.006
    B.L(h, bp.inputs['Height']); B.L(bp.outputs['Normal'], bs.inputs['Normal'])
    return m


def wreckmat(name, paint='#1d1e20', rust=0.6, flakes=0.5, streaks=0.8, waterline=0.0, marine=True, nscale=1.0):
    """a rusting steel wreck: paint flaking off in chips that show rust and dark primer, orange-brown rust runs
    falling from edges and seams, a band of barnacles and green algae round the waterline (world z = waterline),
    slime and weed below it"""
    m = bpy.data.materials.get(name)
    if m is not None:
        bpy.data.materials.remove(m)
    m = bpy.data.materials.new(name); m.use_nodes = True
    nt = m.node_tree; nt.nodes.clear()
    B = NB(m)
    out = B.N('ShaderNodeOutputMaterial'); bs = B.N('ShaderNodeBsdfPrincipled'); B.L(bs.outputs[0], out.inputs['Surface'])
    geo = B.N('ShaderNodeNewGeometry'); P = geo.outputs['Position']
    X, Y, Z = B.sep(P)
    # paint with sun-faded variation
    c = B.mix(B.ramp(B.noise(P, 0.4 * nscale, 4, 0.6), 0.3, 0.75), B.rgb(lin(paint)), B.mix(0.35, B.rgb(lin(paint)), B.rgb(lin('#8d8a82'))))
    mo = B.math('MULTIPLY_ADD', B.noise(P, 7.0, 5, 0.6), 0.16, 0.92)
    cc = B.N('ShaderNodeCombineColor'); [B.L(mo, cc.inputs[i]) for i in range(3)]
    mm = B.N('ShaderNodeMix'); mm.data_type = 'RGBA'; mm.blend_type = 'MULTIPLY'; _in(mm, 'Factor', 'VALUE').default_value = 1
    B.L(c, _in(mm, 'A', 'RGBA')); B.L(cc.outputs[0], _in(mm, 'B', 'RGBA')); c = _out(mm, 'Result', 'RGBA')
    rgh = B.math('ADD', 0.0, 0.55)
    height = B.math('MULTIPLY', B.noise(P, 40, 3), 0.05)
    rust_col = B.mix(B.noise(P, 18, 6, 0.6), B.rgb(lin('#3e1d0d')), B.rgb(lin('#7e3f1b')))
    rust_col = B.mix(B.math('MULTIPLY', B.ramp(B.noise(P, 3.0, 4), 0.55, 0.8), 0.6), rust_col, B.rgb(lin('#a5602a')))
    # broad corrosion: big patches where the paint has gone completely
    big = B.ramp(B.math('ADD', B.noise(P, 0.35 * nscale, 6, 0.62, 0.3), B.math('MULTIPLY', B.noise(P, 2.0, 4), 0.25)), 0.8 - rust * 0.2, 0.83 - rust * 0.2)
    # paint chips: sharp-edged flakes revealing primer and rust, with a dark rim
    chip_n = B.noise(P, 4.5 * nscale, 12, 0.75, 0.1)
    chip_g = B.ramp(B.noise(P, 0.8, 3), 0.3, 0.7)
    chip_v = B.math('MULTIPLY_ADD', chip_g, 0.1 * flakes, chip_n)
    chip = B.ramp(chip_v, 0.7 - flakes * 0.08, 0.705 - flakes * 0.08)
    rim = B.math('SUBTRACT', B.ramp(chip_v, 0.68 - flakes * 0.08, 0.7 - flakes * 0.08), chip)
    c = B.mix(B.math('MULTIPLY', rim, 0.7), c, B.rgb(lin('#1b130d')))
    c = B.mix(chip, c, B.mix(B.ramp(B.noise(P, 9, 3), 0.4, 0.6), B.rgb(lin('#6e6252')), rust_col))
    c = B.mix(big, c, rust_col)
    corr = B.math('MAXIMUM', big, chip)
    rgh = B.math('MULTIPLY_ADD', corr, 0.35, rgh)
    height = B.math('ADD', height, B.math('MULTIPLY', B.math('SUBTRACT', 1.0, corr), 0.4))
    height = B.math('ADD', height, B.math('MULTIPLY', B.noise(P, 25, 6, 0.7), B.math('MULTIPLY', big, 0.5)))
    # rust runs: narrow vertical streaks of various lengths, stronger toward the top of each surface
    sv = B.noise(B.mapping(P, (16, 16, 0.25)), 1.0, 5, 0.6)
    sl = B.noise(B.mapping(P, (3, 3, 0.05)), 1.0, 2, 0.5)
    run_ = B.math('MULTIPLY', B.ramp(sv, 0.62, 0.74), B.ramp(sl, 0.45, 0.65))
    c = B.mix(B.math('MULTIPLY', run_, 0.75 * streaks), c, B.mix(0.5, rust_col, B.rgb(lin('#5a2c12'))))
    thin = B.math('MULTIPLY', B.ramp(B.noise(B.mapping(P, (40, 40, 0.5)), 1.0, 3, 0.5), 0.62, 0.7), 0.5 * streaks)
    c = B.mix(thin, c, B.rgb(lin('#6a3416')))
    if marine:
        dz = B.math('SUBTRACT', Z, waterline)
        band_n = B.math('MULTIPLY', B.noise(B.mapping(P, (1, 1, 0.2)), 2.0, 3), 0.35)
        dzn = B.math('ADD', dz, B.math('SUBTRACT', band_n, 0.17))
        # green algae fringe just above the water, barnacles across the waterline, weed and slime below
        algae = B.math('MULTIPLY', B.ramp(dzn, 0.55, 0.15), B.ramp(dzn, -0.9, -0.5))
        c = B.mix(B.math('MULTIPLY', algae, 0.85), c, B.mix(B.noise(P, 12, 4), B.rgb(lin('#2f3d17')), B.rgb(lin('#5d6a2a'))))
        vb = B.N('ShaderNodeTexVoronoi'); vb.inputs['Scale'].default_value = 38; B.L(P, vb.inputs['Vector'])
        bar = B.math('MULTIPLY', B.ramp(_out(vb, 'Distance'), 0.32, 0.12), B.math('MULTIPLY', B.ramp(dzn, 0.25, -0.05), B.ramp(dzn, -1.2, -0.7)))
        bar = B.math('MULTIPLY', bar, B.ramp(B.noise(P, 3, 3), 0.35, 0.55))
        c = B.mix(bar, c, B.mix(B.noise(P, 30, 2), B.rgb(lin('#8f8a7a')), B.rgb(lin('#c8c2ae'))))
        height = B.math('ADD', height, B.math('MULTIPLY', bar, 1.5))
        below = B.ramp(dzn, -0.4, -1.0)
        c = B.mix(B.math('MULTIPLY', below, 0.8), c, B.mix(B.noise(P, 6, 4), B.rgb(lin('#1e2717')), B.rgb(lin('#3b4626'))))
        wet = B.ramp(dzn, 0.6, 0.0)
        rgh = B.math('MULTIPLY_ADD', wet, -0.3, rgh)
        height = B.math('ADD', height, B.math('MULTIPLY', below, B.math('MULTIPLY', B.noise(P, 14, 5), 0.6)))
    # grime in corners
    ao = B.N('ShaderNodeAmbientOcclusion'); ao.inputs['Distance'].default_value = 0.8; ao.samples = 8
    g = B.math('MULTIPLY', B.math('SUBTRACT', 1.0, ao.outputs['AO']), 0.8)
    c = B.mix(g, c, B.rgb(lin('#22170f')))
    B.L(c, bs.inputs['Base Color'])
    B.L(B.math('MINIMUM', B.math('MAXIMUM', rgh, 0.2), 0.97), bs.inputs['Roughness'])
    bp = B.N('ShaderNodeBump'); bp.inputs['Strength'].default_value = 0.5; bp.inputs['Distance'].default_value = 0.01
    B.L(height, bp.inputs['Height']); B.L(bp.outputs['Normal'], bs.inputs['Normal'])
    return m


def birdmat(name):
    """a gull's plumage from world position (the bird modelled at the origin, head toward -Y, wings along X): white
    head, body and underparts, a pale grey mantle and upper wing with a white trailing edge, black wing tips with
    white mirrors, feather rows and shafts, a yellow bill with a red spot, a dark eye"""
    m = bpy.data.materials.get(name)
    if m is not None:
        bpy.data.materials.remove(m)
    m = bpy.data.materials.new(name); m.use_nodes = True
    nt = m.node_tree; nt.nodes.clear()
    B = NB(m)
    out = B.N('ShaderNodeOutputMaterial'); bs = B.N('ShaderNodeBsdfPrincipled'); B.L(bs.outputs[0], out.inputs['Surface'])
    geo = B.N('ShaderNodeNewGeometry'); P = geo.outputs['Position']; Nw = geo.outputs['Normal']
    X, Y, Z = B.sep(P)
    ax = B.math('ABSOLUTE', X)
    nz = B.sep(Nw)[2]
    top = B.ramp(nz, -0.1, 0.25)
    white = B.rgb(lin('#e9e8e3')); grey = B.rgb(lin('#8d969d')); black = B.rgb(lin('#17181a'))
    wing = B.ramp(ax, 0.07, 0.1)
    # upper wing grey, mantle grey on the back
    mantle = B.math('MULTIPLY', B.math('MULTIPLY', top, B.ramp(Y, -0.12, -0.05)), B.ramp(Y, 0.2, 0.12))
    g = B.math('MAXIMUM', B.math('MULTIPLY', wing, top), B.math('MULTIPLY', mantle, 0.9))
    trailing = B.ramp(Y, 0.1, 0.14)
    g = B.math('MULTIPLY', g, B.math('SUBTRACT', 1.0, B.math('MULTIPLY', trailing, B.math('SUBTRACT', 1.0, B.ramp(ax, 0.5, 0.56)))))
    c = B.mix(g, white, grey)
    # black tips (both sides, a little less underneath) with white mirrors near the end
    tip = B.math('MULTIPLY', B.ramp(ax, 0.52, 0.58), B.math('MULTIPLY_ADD', top, 0.25, 0.75))
    c = B.mix(tip, c, black)
    mir = B.math('MULTIPLY', B.ramp(B.math('ABSOLUTE', B.math('SUBTRACT', ax, 0.66)), 0.03, 0.015), B.ramp(Y, 0.02, 0.06))
    c = B.mix(mir, c, white)
    # feathers: primaries and secondaries as rows across the span, coverts as scallops, shafts
    rows = B.math('SINE', B.math('MULTIPLY', ax, 2 * math.pi / 0.028))
    fe = B.math('MULTIPLY', B.math('MULTIPLY', B.ramp(rows, 0.6, 1.0), 0.18), B.math('MULTIPLY', wing, B.ramp(Y, 0.0, 0.08)))
    c = B.mix(fe, c, B.rgb(lin('#4e5357')))
    vo = B.N('ShaderNodeTexVoronoi'); vo.inputs['Scale'].default_value = 60; B.L(P, vo.inputs['Vector'])
    scal = B.math('MULTIPLY', B.ramp(_out(vo, 'Distance'), 0.35, 0.55), 0.12)
    c = B.mix(scal, c, B.rgb(lin('#6f747a')))
    c = B.mix(B.math('MULTIPLY', B.noise(P, 80, 3), 0.1), c, B.rgb(lin('#ffffff')))
    # bill and eye
    bill = B.ramp(Y, -0.285, -0.3)
    c = B.mix(bill, c, B.rgb(lin('#d6a31c')))
    spot = B.math('MULTIPLY', bill, B.math('MULTIPLY', B.ramp(Y, -0.33, -0.345), B.ramp(Z, 0.04, 0.03)))
    c = B.mix(spot, c, B.rgb(lin('#b52a1a')))
    ed = B.N('ShaderNodeVectorMath'); ed.operation = 'DISTANCE'; B.L(B.comb(ax, Y, Z), ed.inputs[0])
    ed.inputs[1].default_value = (0.045, -0.255, 0.075)
    eye = B.ramp(_out(ed, 'Value', 'VALUE'), 0.014, 0.009)
    c = B.mix(eye, c, B.rgb(lin('#0b0b0b')))
    B.L(c, bs.inputs['Base Color'])
    B.L(B.math('MULTIPLY_ADD', bill, -0.35, 0.75), bs.inputs['Roughness'])
    h = B.math('ADD', B.math('MULTIPLY', B.ramp(rows, 0.6, 1.0), B.math('MULTIPLY', wing, 0.5)), scal)
    bp = B.N('ShaderNodeBump'); bp.inputs['Strength'].default_value = 0.4; bp.inputs['Distance'].default_value = 0.002
    B.L(h, bp.inputs['Height']); B.L(bp.outputs['Normal'], bs.inputs['Normal'])
    return m


def thatchmat(name, axis='X', col='#584b37', aged='#68655b'):
    """sago-palm thatch: fibrous strands running down the slope, courses of bundles across it with shadowed butts,
    greyed and darkened by weather, dark mould and a few fresh patches. axis: the ridge direction"""
    m = bpy.data.materials.get(name)
    if m is not None:
        bpy.data.materials.remove(m)
    m = bpy.data.materials.new(name); m.use_nodes = True
    nt = m.node_tree; nt.nodes.clear()
    B = NB(m)
    out = B.N('ShaderNodeOutputMaterial'); bs = B.N('ShaderNodeBsdfPrincipled'); B.L(bs.outputs[0], out.inputs['Surface'])
    geo = B.N('ShaderNodeNewGeometry'); P = geo.outputs['Position']
    X, Y, Z = B.sep(P)
    along = (12, 0.8, 0.8) if axis == 'X' else (0.8, 12, 0.8)
    strands = B.noise(B.mapping(P, along), 2.0, 6, 0.7, 0.8)
    course = B.math('FRACT', B.math('DIVIDE', B.math('ADD', Z, B.math('ADD', B.math('MULTIPLY', B.noise(P, 2, 3), 0.1), B.math('MULTIPLY', strands, 0.08))), 0.3))
    butt = B.ramp(course, 0.0, 0.25)
    c = B.mix(B.ramp(B.noise(P, 0.8, 4, 0.6), 0.3, 0.7), B.rgb(lin(col)), B.rgb(lin(aged)))
    f = B.math('MULTIPLY', B.math('MULTIPLY_ADD', strands, 0.9, 0.45), B.math('MULTIPLY_ADD', butt, 0.35, 0.6))
    cc = B.N('ShaderNodeCombineColor'); [B.L(f, cc.inputs[i]) for i in range(3)]
    mm = B.N('ShaderNodeMix'); mm.data_type = 'RGBA'; mm.blend_type = 'MULTIPLY'; _in(mm, 'Factor', 'VALUE').default_value = 1
    B.L(c, _in(mm, 'A', 'RGBA')); B.L(cc.outputs[0], _in(mm, 'B', 'RGBA')); c = _out(mm, 'Result', 'RGBA')
    mould = B.math('MULTIPLY', B.ramp(B.noise(P, 1.3, 6, 0.65), 0.55, 0.7), 0.6)
    c = B.mix(mould, c, B.rgb(lin('#2f2c24')))
    fresh = B.math('MULTIPLY', B.ramp(B.noise(P, 0.9, 3, 0.5), 0.72, 0.76), 0.7)
    c = B.mix(fresh, c, B.rgb(lin('#9c8a5e')))
    B.L(c, bs.inputs['Base Color'])
    bs.inputs['Roughness'].default_value = 0.95
    h = B.math('ADD', B.math('MULTIPLY', strands, 0.6), B.math('MULTIPLY', butt, 0.8))
    bp = B.N('ShaderNodeBump'); bp.inputs['Strength'].default_value = 0.8; bp.inputs['Distance'].default_value = 0.03
    B.L(h, bp.inputs['Height']); B.L(bp.outputs['Normal'], bs.inputs['Normal'])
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
           'limestone': ('#7a7466', '#9a927f', '#b3aa95'), 'sandstone': ('#7c4a30', '#a86e48', '#c9976a')}[kind]
    n1 = B.noise(P, 0.6, 8, 0.65, 0.2)
    n2 = B.noise(P, 6.0, 6, 0.6)
    cr = B.N('ShaderNodeValToRGB')
    cr.color_ramp.elements[0].color = lin(pal[0]) + (1,); cr.color_ramp.elements[1].color = lin(pal[2]) + (1,)
    el = cr.color_ramp.elements.new(0.5); el.color = lin(pal[1]) + (1,)
    B.L(B.math('MULTIPLY_ADD', n1, 0.7, B.math('MULTIPLY', n2, 0.3)), cr.inputs[0])
    c = cr.outputs['Color']
    # speckle (granite crystals) / vesicles (basalt)
    vo = B.N('ShaderNodeTexVoronoi'); vo.inputs['Scale'].default_value = 140 if kind in ('granite', 'sandstone') else 40
    B.L(P, vo.inputs['Vector'])
    sp = B.ramp(_out(vo, 'Distance'), 0.25, 0.05)
    c = B.mix(B.math('MULTIPLY', sp, {'granite': 0.35, 'sandstone': 0.12}.get(kind, 0.6)), c, B.rgb(lin('#1a1918')))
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
    'plank_white': dict(col='#d6d2c6', rough=0.75, pattern='planks', axis='Z', board=0.18, wear=0.35, wear_col='#7a7468', streak=0.25),
    'plank_blue': dict(col='#5f8396', rough=0.75, pattern='planks', axis='Z', board=0.18, wear=0.35, wear_col='#7a7468', streak=0.25),
    'plank_yellow': dict(col='#cdb46c', rough=0.75, pattern='planks', axis='Z', board=0.18, wear=0.35, wear_col='#7a7468', streak=0.25),
    'plank_green': dict(col='#7d9a78', rough=0.75, pattern='planks', axis='Z', board=0.18, wear=0.35, wear_col='#7a7468', streak=0.25),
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
