# Sky Runner VR cockpits: procedural Cycles materials, used only for baking (cockpit_tex.bake turns each slot's
# objects into one base colour / ORM / normal atlas). They read metric object coordinates, ambient occlusion (grime
# in corners), a bevel-normal edge mask (worn edges: paint chipped to metal, leather and vinyl rubbed lighter) and
# low-frequency noise (dirt, fade). Wear is per aircraft: the Sky Runner clean, the Bush Runner well used, the Twin
# Runner kept nice.
import bpy, math
import cockpit_common as C


def lin(c):
    if isinstance(c, str):
        c = tuple(int(c[i:i + 2], 16) / 255 for i in (1, 3, 5))
    return tuple(v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in c)


# zone -> (kind, params). Colours are sRGB hex.
PALETTE = {
    'runner': dict(wear=0.18, dirt=0.10,
        panel=('paint', dict(col='#2b2d30', rough=0.62, wrinkle=1.0, under='#9a9ea3')),
        glare=('vinyl', dict(col='#151617', rough=0.88)),
        bezel=('paint', dict(col='#121314', rough=0.45, wrinkle=0.0, under='#5a5d61')),
        radio=('anod', dict(col='#1d1e20', rough=0.42)),
        knob=('plastic', dict(col='#161616', rough=0.38, stipple=0.4)),
        wall=('plastic', dict(col='#b9b4aa', rough=0.55, stipple=1.0)),
        wall2=('plastic', dict(col='#8f8a81', rough=0.55, stipple=1.0)),
        trim=('plastic', dict(col='#3a3c3f', rough=0.5, stipple=0.8)),
        door=('vinyl', dict(col='#5b5e63', rough=0.55)),
        doorins=('fabric', dict(col='#43536a', col2='#384558', rough=0.9)),
        headliner=('fabric', dict(col='#d9d5cb', col2='#cfcabe', rough=0.92)),
        carpet=('carpet', dict(col='#2c323c')),
        seat=('vinyl', dict(col='#3c3f44', rough=0.5)),
        seatins=('fabric', dict(col='#3f5675', col2='#34465f', rough=0.9)),
        piping=('vinyl', dict(col='#1d1e20', rough=0.45)),
        belt=('webbing', dict(col='#2d3137')),
        metal=('metal', dict(col='#b8bcc2', rough=0.32)),
        steel=('metal', dict(col='#8d9196', rough=0.42)),
        chrome=('metal', dict(col='#e4e6e9', rough=0.08)),
        black=('paint', dict(col='#111213', rough=0.5, wrinkle=0.0, under='#777b80')),
        rubber=('rubber', dict(col='#1a1a1a')),
        grip=('rubber', dict(col='#181818', rough=0.7)),
        yoke=('plastic', dict(col='#1b1c1e', rough=0.42, stipple=0.6)),
        white=('paint', dict(col='#e9e7e1', rough=0.45, wrinkle=0.0, under='#888888')),
        red=('plastic', dict(col='#b3221b', rough=0.4, stipple=0.2)),
        blue=('plastic', dict(col='#1f4fa3', rough=0.4, stipple=0.2)),
        tunnel=('carpet', dict(col='#2c323c'))),
    'bush': dict(wear=0.85, dirt=0.75,
        panel=('paint', dict(col='#35372f', rough=0.78, wrinkle=0.6, under='#a8acae')),
        glare=('vinyl', dict(col='#1b1b19', rough=0.88)),
        bezel=('paint', dict(col='#141414', rough=0.55, wrinkle=0.0, under='#80848a')),
        radio=('anod', dict(col='#202122', rough=0.5)),
        knob=('plastic', dict(col='#181818', rough=0.5, stipple=0.4)),
        wall=('paint', dict(col='#8b8f84', rough=0.7, wrinkle=0.0, under='#b7bbbe')),
        wall2=('paint', dict(col='#6f7369', rough=0.72, wrinkle=0.0, under='#b7bbbe')),
        trim=('paint', dict(col='#2f312b', rough=0.7, wrinkle=0.3, under='#a6aaae')),
        door=('paint', dict(col='#6f7369', rough=0.72, wrinkle=0.0, under='#b7bbbe')),
        doorins=('canvas', dict(col='#6b6550', rough=0.92)),
        headliner=('canvas', dict(col='#a49f8c', rough=0.95)),
        carpet=('rubber', dict(col='#232321', rough=0.88, ribs=1.0)),
        seat=('leather', dict(col='#5a3a22', rough=0.55)),
        seatins=('canvas', dict(col='#6e6650', rough=0.9)),
        piping=('leather', dict(col='#3a2617', rough=0.5)),
        belt=('webbing', dict(col='#4f5236')),
        metal=('metal', dict(col='#a9adb2', rough=0.42)),
        steel=('metal', dict(col='#83878b', rough=0.5)),
        chrome=('metal', dict(col='#cfd2d5', rough=0.2)),
        black=('paint', dict(col='#151515', rough=0.6, wrinkle=0.0, under='#888c90')),
        rubber=('rubber', dict(col='#1c1c1b')),
        grip=('rubber', dict(col='#161616', rough=0.75)),
        yoke=('paint', dict(col='#1d1e1c', rough=0.5, wrinkle=0.0, under='#a0a4a8')),
        white=('paint', dict(col='#e6e1d2', rough=0.5, wrinkle=0.0, under='#888888')),
        red=('plastic', dict(col='#a5231c', rough=0.5, stipple=0.2)),
        blue=('plastic', dict(col='#1d4a99', rough=0.5, stipple=0.2)),
        tunnel=('paint', dict(col='#3a3c35', rough=0.75, wrinkle=0.0, under='#b0b4b7'))),
    'twin': dict(wear=0.25, dirt=0.08,
        panel=('paint', dict(col='#25272a', rough=0.5, wrinkle=0.5, under='#9a9ea3')),
        glare=('suede', dict(col='#1b1a19', rough=0.95)),
        bezel=('paint', dict(col='#101112', rough=0.38, wrinkle=0.0, under='#5a5d61')),
        radio=('anod', dict(col='#1b1c1e', rough=0.38)),
        knob=('plastic', dict(col='#141414', rough=0.32, stipple=0.3)),
        wall=('leather', dict(col='#cbbfa9', rough=0.5)),
        wall2=('plastic', dict(col='#6d675e', rough=0.45, stipple=0.6)),
        trim=('plastic', dict(col='#2f2e2c', rough=0.4, stipple=0.5)),
        door=('leather', dict(col='#3e2d22', rough=0.45)),
        doorins=('leather', dict(col='#cbbfa9', rough=0.5)),
        headliner=('suede', dict(col='#d3cec4', rough=0.95)),
        carpet=('carpet', dict(col='#3a332d')),
        seat=('leather', dict(col='#c9b79a', rough=0.45)),
        seatins=('leather', dict(col='#bfad8f', rough=0.5, perf=1.0)),
        piping=('leather', dict(col='#4a3424', rough=0.45)),
        belt=('webbing', dict(col='#3b3a37')),
        metal=('metal', dict(col='#c3c6ca', rough=0.26)),
        steel=('metal', dict(col='#8d9196', rough=0.38)),
        chrome=('metal', dict(col='#eceef0', rough=0.06)),
        black=('paint', dict(col='#0f1011', rough=0.42, wrinkle=0.0, under='#777b80')),
        rubber=('rubber', dict(col='#1a1a1a')),
        grip=('leather', dict(col='#1d1a18', rough=0.45)),
        yoke=('plastic', dict(col='#18191b', rough=0.35, stipple=0.4)),
        white=('paint', dict(col='#ecebe6', rough=0.4, wrinkle=0.0, under='#888888')),
        red=('plastic', dict(col='#b1201a', rough=0.35, stipple=0.2)),
        blue=('plastic', dict(col='#1c4ea6', rough=0.35, stipple=0.2)),
        tunnel=('carpet', dict(col='#3a332d'))),
}


class NB:
    def __init__(self, m):
        self.nt = m.node_tree
        self.N = self.nt.nodes.new
        self.L = self.nt.links.new

    def v(self, x, sock):
        if isinstance(x, (int, float)):
            sock.default_value = x
        elif isinstance(x, tuple):
            sock.default_value = x if len(x) == 4 else tuple(x) + (1,)
        else:
            self.L(x, sock)

    def math(self, op, a, b=None, clamp=False):
        n = self.N('ShaderNodeMath'); n.operation = op; n.use_clamp = clamp
        self.v(a, n.inputs[0])
        if b is not None:
            self.v(b, n.inputs[1])
        return n.outputs[0]

    def mix(self, fac, a, b, blend='MIX'):
        n = self.N('ShaderNodeMix'); n.data_type = 'RGBA'; n.blend_type = blend; n.clamp_result = True
        self.v(fac, n.inputs['Factor'] if 'Factor' in n.inputs else n.inputs[0])
        self.v(a, n.inputs[6]); self.v(b, n.inputs[7])
        return n.outputs[2]

    def mixf(self, fac, a, b):
        n = self.N('ShaderNodeMix'); n.data_type = 'FLOAT'
        self.v(fac, n.inputs[0]); self.v(a, n.inputs[2]); self.v(b, n.inputs[3])
        return n.outputs[0]

    def coord(self, scale=1.0, aniso=(1, 1, 1)):
        tc = self.N('ShaderNodeTexCoord')
        mp = self.N('ShaderNodeMapping')
        mp.inputs['Scale'].default_value = (scale * aniso[0], scale * aniso[1], scale * aniso[2])
        self.L(tc.outputs['Object'], mp.inputs['Vector'])
        return mp.outputs['Vector']

    def noise(self, scale, detail=4.0, rough=0.55, aniso=(1, 1, 1), dist=0.0):
        n = self.N('ShaderNodeTexNoise')
        n.inputs['Scale'].default_value = 1.0
        n.inputs['Detail'].default_value = detail
        n.inputs['Roughness'].default_value = rough
        n.inputs['Distortion'].default_value = dist
        self.L(self.coord(scale, aniso), n.inputs['Vector'])
        return n.outputs['Fac']

    def voronoi(self, scale, feature='F1', out='Distance'):
        n = self.N('ShaderNodeTexVoronoi'); n.feature = feature
        n.inputs['Scale'].default_value = 1.0
        self.L(self.coord(scale), n.inputs['Vector'])
        return n.outputs[out]

    def ramp(self, x, a, b):
        """smooth remap of x from [a, b] to [0, 1]"""
        n = self.N('ShaderNodeMapRange'); n.interpolation_type = 'SMOOTHSTEP'
        self.v(x, n.inputs['Value']); n.inputs['From Min'].default_value = a; n.inputs['From Max'].default_value = b
        return n.outputs['Result']

    def ao(self, dist=0.04, inside=False):
        n = self.N('ShaderNodeAmbientOcclusion'); n.only_local = True; n.inside = inside; n.samples = 16
        n.inputs['Distance'].default_value = dist
        return n.outputs['AO']

    def edge(self, radius=0.0025):
        """1 on convex edges, 0 on flat faces"""
        bv = self.N('ShaderNodeBevel'); bv.samples = 8; bv.inputs['Radius'].default_value = radius
        g = self.N('ShaderNodeNewGeometry')
        d = self.N('ShaderNodeVectorMath'); d.operation = 'DOT_PRODUCT'
        self.L(bv.outputs[0], d.inputs[0]); self.L(g.outputs['Normal'], d.inputs[1])
        return self.ramp(self.math('SUBTRACT', 1.0, d.outputs['Value']), 0.005, 0.06)

    def bump(self, h, strength, dist=0.001, normal=None):
        n = self.N('ShaderNodeBump'); n.inputs['Strength'].default_value = strength; n.inputs['Distance'].default_value = dist
        self.L(h, n.inputs['Height'])
        if normal is not None:
            self.L(normal, n.inputs['Normal'])
        return n.outputs['Normal']


def get(ac, zone):
    """the procedural material for a zone of an aircraft (made once)"""
    name = f'Z.{ac}.{zone}'
    m = bpy.data.materials.get(name)
    if m is not None:
        return m
    kind, p = PALETTE[ac][zone]
    wear, dirt = PALETTE[ac]['wear'], PALETTE[ac]['dirt']
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    b = nt.nodes.new('ShaderNodeBsdfPrincipled')
    nt.links.new(b.outputs[0], out.inputs['Surface'])
    B = NB(m)
    col = lin(p['col']) + (1,)
    rough = p.get('rough', 0.6)
    metal = 0.0
    h = None
    hs = 0.0
    # base variation: a soft mottle everywhere
    mott = B.noise(14, 3, 0.5)
    base = B.mix(B.math('MULTIPLY', B.math('SUBTRACT', mott, 0.5), 0.35), col, tuple(c * 0.82 for c in col[:3]) + (1,))
    rough_s = rough
    if kind == 'paint':
        wr = p.get('wrinkle', 0.0)
        if wr > 0:
            h = B.noise(1400, 2, 0.6, dist=0.6); hs = 0.22 * wr
        else:
            h = B.noise(500, 3, 0.5); hs = 0.04
        # worn edges: paint chipped to bare metal
        e = B.edge(0.003)
        chip = B.ramp(B.math('MULTIPLY', e, B.math('ADD', B.noise(160, 6, 0.75), 0.1)), 0.42 - 0.12 * wear, 0.48 - 0.12 * wear)
        chip = B.math('MULTIPLY', chip, min(1.0, 0.15 + wear))
        under = lin(p.get('under', '#9a9ea3')) + (1,)
        base = B.mix(chip, base, under)
        rough_s = B.mixf(chip, rough, 0.35)
        metal = B.mixf(chip, 0.0, 1.0)
    elif kind in ('leather', 'vinyl', 'suede'):
        if kind == 'leather':
            h = B.math('ADD', B.math('MULTIPLY', B.voronoi(700), 0.7), B.math('MULTIPLY', B.noise(60, 4, 0.6), 0.6)); hs = 0.25
        elif kind == 'vinyl':
            h = B.math('ADD', B.voronoi(1500), B.math('MULTIPLY', B.noise(40, 3, 0.5), 0.4)); hs = 0.18
        else:
            h = B.noise(2200, 2, 0.7); hs = 0.12
        e = B.edge(0.006)
        rub = B.math('MULTIPLY', B.ramp(B.math('MULTIPLY', e, B.noise(30, 3, 0.5)), 0.15, 0.45), 0.3 + 0.7 * wear)
        base = B.mix(rub, base, tuple(min(1, c * 1.45 + 0.02) for c in col[:3]) + (1,))
        rough_s = B.mixf(rub, rough, max(0.2, rough - 0.25))
        if kind == 'suede':
            rough_s = rough
    elif kind in ('fabric', 'canvas'):
        c2 = lin(p.get('col2', p['col'])) + (1,)
        weave = B.noise(260, 2, 0.4, aniso=(1, 1, 3))
        base = B.mix(B.ramp(weave, 0.35, 0.65), base, c2)
        h = B.math('ADD', B.noise(900, 2, 0.6), B.math('MULTIPLY', weave, 0.5)); hs = 0.3 if kind == 'fabric' else 0.4
        rough_s = rough
    elif kind == 'carpet':
        fib = B.noise(1800, 2, 0.8)
        base = B.mix(B.math('MULTIPLY', fib, 0.5), base, tuple(c * 1.35 for c in col[:3]) + (1,))
        h = B.math('ADD', fib, B.math('MULTIPLY', B.noise(90, 3, 0.6), 0.8)); hs = 0.5
        rough_s = 0.97
    elif kind == 'plastic':
        h = B.noise(2600, 2, 0.6); hs = 0.12 * p.get('stipple', 1.0)
        e = B.edge(0.003)
        rub = B.math('MULTIPLY', B.ramp(B.math('MULTIPLY', e, B.noise(50, 3, 0.5)), 0.2, 0.5), 0.2 + 0.6 * wear)
        base = B.mix(rub, base, tuple(min(1, c * 1.25 + 0.03) for c in col[:3]) + (1,))
        rough_s = B.mixf(rub, rough, max(0.15, rough - 0.2))
    elif kind == 'rubber':
        h = B.noise(700, 3, 0.6); hs = 0.15
        rough_s = p.get('rough', 0.88)
    elif kind == 'metal':
        metal = 1.0
        h = B.noise(300, 3, 0.5, aniso=(1, 40, 1)); hs = 0.03
        rough_s = B.math('ADD', rough, B.math('MULTIPLY', B.math('SUBTRACT', B.noise(120, 4, 0.6, aniso=(1, 30, 1)), 0.5), 0.15))
    elif kind == 'anod':
        h = B.noise(400, 3, 0.5, aniso=(1, 60, 1)); hs = 0.03
        rough_s = B.math('ADD', rough, B.math('MULTIPLY', B.math('SUBTRACT', B.noise(200, 4, 0.6, aniso=(1, 50, 1)), 0.5), 0.12))
    elif kind == 'webbing':
        w = B.N('ShaderNodeTexWave'); w.wave_type = 'BANDS'; w.inputs['Scale'].default_value = 1.0
        w.inputs['Distortion'].default_value = 0.5
        B.L(B.coord(220), w.inputs['Vector'])
        h = B.math('ADD', w.outputs['Fac'], B.math('MULTIPLY', B.noise(800, 2, 0.6), 0.5)); hs = 0.3
        base = B.mix(B.math('MULTIPLY', w.outputs['Fac'], 0.4), base, tuple(c * 1.3 for c in col[:3]) + (1,))
        rough_s = 0.85
    # grime in corners and crevices, and dirt patches (more on the Bush Runner)
    ao = B.ao(0.05)
    grime = B.math('MULTIPLY', B.ramp(B.math('SUBTRACT', 1.0, ao), 0.15, 0.85), 0.25 + 0.6 * dirt)
    dirtcol = lin('#4a4236') + (1,)
    base = B.mix(grime, base, B.mix(0.6, base, dirtcol, 'MULTIPLY'))
    if dirt > 0.3 and kind not in ('metal',):
        patch = B.math('MULTIPLY', B.ramp(B.noise(6, 5, 0.6), 0.52, 0.75), dirt * 0.55)
        base = B.mix(patch, base, lin('#6e6352') + (1,))
        rough_s = B.mixf(patch, rough_s if not isinstance(rough_s, float) else rough_s, 0.92)
    if dirt > 0.3 and kind in ('paint', 'plastic', 'metal', 'anod'):
        scr = B.ramp(B.noise(90, 8, 0.8, aniso=(1, 25, 1)), 0.66, 0.70)
        base = B.mix(B.math('MULTIPLY', scr, 0.5 * wear), base, tuple(min(1, c * 1.8 + 0.06) for c in col[:3]) + (1,))
    B.v(base, b.inputs['Base Color'])
    B.v(rough_s, b.inputs['Roughness'])
    B.v(metal, b.inputs['Metallic'])
    if h is not None and hs > 0:
        B.L(B.bump(h, hs, 0.0006), b.inputs['Normal'])
    m['kind'] = kind
    return m


THREAD = {'runner': '#a7b0ba', 'bush': '#cbb68c', 'twin': '#4a3424'}


def stitched(ac, zone, axis='x', across='y', pitch=0.0055, inset=0.07):
    """a zone material with two rows of stitches along an object's long edges: rows from the Generated coordinate
    across the part (inset from each edge), dashes from the metric object coordinate along it"""
    name = f'Z.{ac}.{zone}.st{axis}{across}'
    m = bpy.data.materials.get(name)
    if m is not None:
        return m
    m = get(ac, zone).copy()
    m.name = name
    B = NB(m)
    b = [n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'][0]
    tc = B.N('ShaderNodeTexCoord')
    # 'gen' is the part's own 0..1 box coordinate, stored on the mesh by cockpit_build (it survives joining for the bake)
    at = B.N('ShaderNodeAttribute'); at.attribute_name = 'gen'
    sg = B.N('ShaderNodeSeparateXYZ'); B.L(at.outputs['Vector'], sg.inputs[0])
    so = B.N('ShaderNodeSeparateXYZ'); B.L(tc.outputs['Object'], so.inputs[0])
    g = sg.outputs['XYZ'.index(across.upper())]
    a = so.outputs['XYZ'.index(axis.upper())]
    edge = B.math('ABSOLUTE', B.math('SUBTRACT', g, 0.5))
    row = B.math('MULTIPLY', B.ramp(edge, 0.5 - inset - 0.012, 0.5 - inset - 0.006),
                 B.math('SUBTRACT', 1.0, B.ramp(edge, 0.5 - inset + 0.006, 0.5 - inset + 0.012)))
    dash = B.math('LESS_THAN', B.math('FRACT', B.math('DIVIDE', a, pitch)), 0.62)
    mask = B.math('MULTIPLY', row, dash)
    bc = b.inputs['Base Color']
    src = bc.links[0].from_socket if bc.is_linked else None
    thread = lin(THREAD[ac]) + (1,)
    col = B.mix(mask, src if src is not None else bc.default_value, thread)
    B.L(col, bc)
    rs = b.inputs['Roughness']
    rsrc = rs.links[0].from_socket if rs.is_linked else rs.default_value
    B.L(B.mixf(mask, rsrc, 0.7), rs)
    nrm = b.inputs['Normal']
    prev = nrm.links[0].from_socket if nrm.is_linked else None
    B.L(B.bump(mask, 0.6, 0.0006, normal=prev), nrm)
    return m


def lining(ac, z_low=0.13, z_head=0.60):
    """the cabin lining: the wall material, darker (wall2's colour) below the window sills and the headliner's colour
    above z_head, split along clean horizontal lines in object Z (the lining's origin is the cabin origin)"""
    name = f'Z.{ac}.lining'
    m = bpy.data.materials.get(name)
    if m is not None:
        return m
    m = get(ac, 'wall').copy()
    m.name = name
    B = NB(m)
    b = [n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'][0]
    tc = B.N('ShaderNodeTexCoord')
    sp = B.N('ShaderNodeSeparateXYZ'); B.L(tc.outputs['Object'], sp.inputs[0])
    z = sp.outputs['Z']
    P = PALETTE[ac]
    cw = lin(P['wall'][1]['col'])
    ratio = lambda zone: tuple(min(4.0, a / max(1e-4, c)) for a, c in zip(lin(P[zone][1]['col']), cw)) + (1,)
    bc = b.inputs['Base Color']
    src = bc.links[0].from_socket if bc.is_linked else bc.default_value

    def mul(fac, a, col):
        n = B.N('ShaderNodeMix'); n.data_type = 'RGBA'; n.blend_type = 'MULTIPLY'; n.clamp_result = True
        B.v(fac, n.inputs[0]); B.v(a, n.inputs[6]); B.v(col, n.inputs[7])
        return n.outputs[2]
    low = B.math('SUBTRACT', 1.0, B.ramp(z, z_low - 0.004, z_low + 0.004))
    head = B.ramp(z, z_head - 0.004, z_head + 0.004)
    col = mul(head, mul(low, src, ratio('wall2')), ratio('headliner'))
    B.L(col, bc)
    return m


# ---------------------------------------------------------------- final (shipped) materials
def pbr(name, base, orm=None, nrm=None, nrm_strength=1.0):
    """glTF-ready material from images (base sRGB, ORM, tangent normal)"""
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    N = nt.nodes.new; L = nt.links.new
    out = N('ShaderNodeOutputMaterial')
    b = N('ShaderNodeBsdfPrincipled')
    L(b.outputs[0], out.inputs['Surface'])
    uvm = N('ShaderNodeUVMap'); uvm.uv_map = 'UVMap'
    tb = N('ShaderNodeTexImage'); tb.image = base
    L(uvm.outputs['UV'], tb.inputs['Vector'])
    L(tb.outputs['Color'], b.inputs['Base Color'])
    if orm is not None:
        to = N('ShaderNodeTexImage'); to.image = orm
        L(uvm.outputs['UV'], to.inputs['Vector'])
        sp = N('ShaderNodeSeparateColor')
        L(to.outputs['Color'], sp.inputs['Color'])
        L(sp.outputs['Green'], b.inputs['Roughness'])
        L(sp.outputs['Blue'], b.inputs['Metallic'])
        g = N('ShaderNodeGroup'); g.node_tree = gltf_output_group()
        L(sp.outputs['Red'], g.inputs['Occlusion'])
    if nrm is not None:
        tn = N('ShaderNodeTexImage'); tn.image = nrm
        L(uvm.outputs['UV'], tn.inputs['Vector'])
        nm = N('ShaderNodeNormalMap'); nm.uv_map = 'UVMap'; nm.inputs['Strength'].default_value = nrm_strength
        L(tn.outputs['Color'], nm.inputs['Color']); L(nm.outputs['Normal'], b.inputs['Normal'])
    m.use_backface_culling = True
    return m


def gltf_output_group():
    g = bpy.data.node_groups.get('glTF Material Output')
    if g is None:
        g = bpy.data.node_groups.new('glTF Material Output', 'ShaderNodeTree')
        g.interface.new_socket('Occlusion', in_out='INPUT', socket_type='NodeSocketFloat')
        g.interface.new_socket('Thickness', in_out='INPUT', socket_type='NodeSocketFloat')
    return g


def image(path, colorspace='sRGB'):
    nm = os.path.basename(path)
    im = bpy.data.images.get(nm)
    if im is not None and os.path.normcase(bpy.path.abspath(im.filepath)) != os.path.normcase(path):
        bpy.data.images.remove(im); im = None
    if im is None:
        im = bpy.data.images.load(path, check_existing=False)
        im.name = nm
    else:
        im.reload()
    im.colorspace_settings.name = colorspace
    return im


import os


def instruments(ac):
    """the graphics atlas: dial faces, cards, ball, placards, radio faces, needles (flat colours). Satin print on
    a matte face; the light markings are a touch less rough than the black."""
    name = f'CK_Instruments_{ac}'
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    N = nt.nodes.new; L = nt.links.new
    out = N('ShaderNodeOutputMaterial')
    b = N('ShaderNodeBsdfPrincipled')
    L(b.outputs[0], out.inputs['Surface'])
    tb = N('ShaderNodeTexImage')
    tb.image = image(os.path.join(C.tex_dir(ac), f'instruments_{ac}.png'))
    tb.interpolation = 'Cubic'
    L(tb.outputs['Color'], b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = 0.55
    b.inputs['Metallic'].default_value = 0.0
    m.use_backface_culling = True
    return m


def glass(ac, kind='window'):
    """window glass (acrylic, a faint blue-green tint) and the instrument cover glass (with dust)"""
    name = f'CK_{"Glass" if kind == "window" else "GaugeGlass"}_{ac}'
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    N = nt.nodes.new; L = nt.links.new
    out = N('ShaderNodeOutputMaterial')
    b = N('ShaderNodeBsdfPrincipled')
    L(b.outputs[0], out.inputs['Surface'])
    b.inputs['Base Color'].default_value = (0.86, 0.92, 0.92, 1) if kind == 'window' else (0.95, 0.95, 0.95, 1)
    b.inputs['Roughness'].default_value = 0.02
    b.inputs['IOR'].default_value = 1.49
    b.inputs['Transmission Weight'].default_value = 1.0
    if kind != 'window':
        dust = image(os.path.join(C.tex_dir(ac), 'gaugeglass_dust.png'), 'Non-Color')
        td = N('ShaderNodeTexImage'); td.image = dust
        # dust: rougher and a touch whiter where the texture says
        mr = N('ShaderNodeMapRange'); mr.inputs['To Min'].default_value = 0.02; mr.inputs['To Max'].default_value = 0.07
        L(td.outputs['Color'], mr.inputs['Value']); L(mr.outputs['Result'], b.inputs['Roughness'])
        mt = N('ShaderNodeMapRange'); mt.inputs['To Min'].default_value = 1.0; mt.inputs['To Max'].default_value = 0.93
        L(td.outputs['Color'], mt.inputs['Value']); L(mt.outputs['Result'], b.inputs['Transmission Weight'])
    # Cycles: refraction counts as a caustic, so light coming in through real glass would be lost. Camera and glossy
    # rays see the glass; every other ray (diffuse bounces, shadows) goes straight through a faint tint. The export
    # reads the Principled node (cockpit_export), not this mix.
    lp = N('ShaderNodeLightPath')
    mx = N('ShaderNodeMath'); mx.operation = 'MAXIMUM'
    L(lp.outputs['Is Camera Ray'], mx.inputs[0]); L(lp.outputs['Is Glossy Ray'], mx.inputs[1])
    tr = N('ShaderNodeBsdfTransparent')
    tr.inputs['Color'].default_value = (0.90, 0.94, 0.93, 1) if kind == 'window' else (0.96, 0.96, 0.96, 1)
    mix = N('ShaderNodeMixShader')
    L(mx.outputs[0], mix.inputs['Fac']); L(tr.outputs[0], mix.inputs[1]); L(b.outputs[0], mix.inputs[2])
    L(mix.outputs[0], out.inputs['Surface'])
    m.surface_render_method = 'BLENDED'
    m.use_backface_culling = False
    return m
