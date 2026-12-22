# Creatures: the three review scenes (Blender, EEVEE), from the exported files.
#   blender -b --python art/scripts/creature_scenes.py -- lake|eye|sky <out.png>
import sys, os, math, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, numpy as np
from mathutils import Vector
from creature_render import setup, flat, Beast, person, cam, shot, R
from creature_core import noise, fbm
from creature_paths import ROOT


def height(x, y, lake=None):
    q = np.stack([x / 60, y / 60, x * 0], 1).astype('f4'); h = (fbm(q + 20, 4) - .45) * 14
    if lake: (cx, cy, r) = lake; d = np.sqrt((x - cx) ** 2 + ((y - cy) * 1.25) ** 2) + 26 * (fbm(q * 1.4 + 5, 3) - .5); t = np.clip((d - r) / 70, 0, 1); h = (h + 4.5) * t * t + np.where(d < r, -3.0 * np.clip((r - d) / 25, 0, 1), .0) + .25 + .9 * np.clip((d - r) / 14, 0, 1)
    return h


def land(size, n, lake=None, fine=False, amp=1.0, down=0.0):
    g = np.linspace(-size / 2, size / 2, n); X, Y = np.meshgrid(g, g, indexing='ij'); x, y = X.ravel(), Y.ravel(); z = height(x, y, lake) * amp; m = bpy.data.meshes.new('land'); V = np.stack([x, y, z], 1).astype('f'); i = np.arange(n * n).reshape(n, n); F = np.stack([i[:-1, :-1], i[1:, :-1], i[1:, 1:], i[:-1, 1:]], -1).reshape(-1, 4)
    m.vertices.add(len(V)); m.vertices.foreach_set('co', V.ravel()); m.loops.add(F.size); m.loops.foreach_set('vertex_index', F.ravel().astype('i')); m.polygons.add(len(F)); m.polygons.foreach_set('loop_start', np.arange(len(F), dtype='i') * 4); m.update(calc_edges=True); m.shade_smooth()
    mat = bpy.data.materials.new('land'); mat.use_nodes = True; nt = mat.node_tree; b = nt.nodes['Principled BSDF']; b.inputs['Roughness'].default_value = .95; N = nt.nodes.new; L = nt.links.new; co = N('ShaderNodeNewGeometry')
    def ramp(scale, cols, detail=6):
        t = N('ShaderNodeTexNoise'); t.inputs['Scale'].default_value = scale; t.inputs['Detail'].default_value = detail; L(co.outputs['Position'], t.inputs['Vector']); r = N('ShaderNodeValToRGB'); r.color_ramp.elements[0].position = .35; r.color_ramp.elements[1].position = .65; r.color_ramp.elements[0].color = (*cols[0], 1); r.color_ramp.elements[1].color = (*cols[1], 1); L(t.outputs['Fac'] if 'Fac' in t.outputs else t.outputs[0], r.inputs[0]); return r.outputs[0], t.outputs[0]
    a, na = ramp(.06 if not fine else .5, ((.055, .085, .025), (.13, .15, .05))); c, nc = ramp(3.0 if not fine else 14, ((.4, .4, .4), (1.4, 1.4, 1.3))); mx = N('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs[0].default_value = .7; L(a, mx.inputs[6]); L(c, mx.inputs[7]); sep = N('ShaderNodeSeparateXYZ'); L(co.outputs['Position'], sep.inputs[0]); mr = N('ShaderNodeMapRange'); mr.inputs[1].default_value = .55 - down; mr.inputs[2].default_value = 1.35 - down; L(sep.outputs[2], mr.inputs[0]); sand = N('ShaderNodeMix'); sand.data_type = 'RGBA'; L(mr.outputs[0], sand.inputs[0]); sand.inputs[6].default_value = (.20, .16, .10, 1); L(mx.outputs[2], sand.inputs[7])
    L((sand if lake else mx).outputs[2], b.inputs['Base Color']); bm = N('ShaderNodeBump'); bm.inputs['Strength'].default_value = .5; bm.inputs['Distance'].default_value = .3 if not fine else .06; L(nc, bm.inputs['Height']); L(bm.outputs[0], b.inputs['Normal']); m.materials.append(mat); o = bpy.data.objects.new('land', m); bpy.context.collection.objects.link(o); return o


def plants(name, spots, folder='vegetation'):
    """Copies of one of the game's own plants: [(x, y, z, scale)]."""
    before = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=os.path.join(ROOT, 'assets', 'env', folder, name + '.glb')); new = [o for o in bpy.data.objects if o not in before]; me = [o for o in new if o.type == 'MESH' and not o.name.lower().endswith(('lod1', 'lod2'))]
    for o in new:
        if o.type == 'MESH': o.hide_render = True
    base = [(o.data, o.matrix_world.copy()) for o in me]; from mathutils import Matrix
    for x, y, z, s in spots:
        T = Matrix.Translation((x, y, z)) @ Matrix.Rotation(random.random() * 6.28, 4, 'Z') @ Matrix.Scale(s, 4)
        for d, mw in base: o = bpy.data.objects.new(name, d); o.matrix_world = T @ mw; bpy.context.collection.objects.link(o)


def h1(x, y, lake=None, amp=1.0): return float(height(np.array([x], float), np.array([y], float), lake)[0]) * amp


def haze(density, size=1000, top=110, bottom=-12, col=(.70, .80, .92)):
    """Distance haze: a thin volume in a box round the scene (one in the world would swallow the sun)."""
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, (top + bottom) / 2)); o = bpy.context.object; o.scale = (size, size, top - bottom); m = bpy.data.materials.new('haze'); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear(); v = nt.nodes.new('ShaderNodeVolumeScatter'); v.inputs['Density'].default_value = density; v.inputs['Color'].default_value = (*col, 1); out = nt.nodes.new('ShaderNodeOutputMaterial'); nt.links.new(v.outputs[0], out.inputs['Volume']); o.data.materials.append(m)
    e = bpy.context.scene.eevee
    if hasattr(e, 'volumetric_end'): e.volumetric_end = size


if __name__ == '__main__':
    a = sys.argv[sys.argv.index('--') + 1:]; mode, out = a[0], a[1]; random.seed(4)
    if mode == 'lake':
        s = setup(1920, 1080, sky=(.55, .68, .86), sun=5.5, az=-70, el=36, strength=.8); LK = (30, 40, 95); land(900, 420, LK); m = flat('water', (.020, .050, .052), .06); bpy.ops.mesh.primitive_plane_add(size=900, location=(0, 0, .35)); bpy.context.object.data.materials.append(m)
        def put(id_, x, y, yaw, clip, t, lod=1, scale=1, wade=False): b = Beast(id_, lod); b.play(clip, t); b.place(x, y, yaw, h1(x, y, LK) if not wade else max(h1(x, y, LK), -1.6), scale); return b
        # the giants along the near shore, two of them wading; the duckbills streaming past behind; a few horned ones on the rise
        for i, (x, y, yaw, c, t) in enumerate(((-52, -28, 60, 'walk', .1), (-34, -52, 75, 'walk', .55), (-8, -62, 100, 'graze', .3), (22, -66, 170, 'graze', .7), (46, -52, 150, 'call', .5), (-70, -4, 40, 'walk', .8), (6, -30, 160, 'idle', .2))): put('sauropod', x, y, yaw, c, t, 1, 1 - .04 * (i % 3))
        for x, y, yaw, c, t in ((-44, -40, 65, 'run', .2), (-24, -60, 85, 'run', .7), (12, -50, 150, 'idle', .4)): put('sauropod_young', x, y, yaw, c, t)
        for i in range(16): u = i / 16; put('duckbill', 108 + 22 * math.sin(i * 2.1) + 10 * u, -74 + 95 * u + 5 * math.cos(i * 3.3), 15 + 12 * math.sin(i), 'run' if i % 4 else 'walk', random.random(), 2 if i % 2 else 1)
        for i in range(5): put('horned', -88 + 9 * i, -70 - 6 * (i % 2), 80 + 20 * (i % 3), 'graze' if i % 2 else 'idle', random.random())
        tr = []
        while len(tr) < 420:
            x, y = random.uniform(-400, 400), random.uniform(-160, 430); d = math.hypot(x - LK[0], (y - LK[1]) * 1.25)
            if d > 165 and h1(x, y, LK) > 1.2 and not (-110 < x < 130 and y < -20): tr.append((x, y, h1(x, y, LK) - .1, random.uniform(.9, 1.7)))
        plants('tree_rainforest', tr[:170]); plants('tree_broadleaf', tr[170:330]); plants('tree_flowering', tr[330:350]); plants('palm_a', tr[350:]); haze(.00045); cam((-60, -136, 36), (14, -24, 0), 33); shot(out)
    elif mode == 'eye':
        s = setup(1920, 1080, sky=(.55, .68, .86), sun=4.4, az=65, el=38, strength=.75); land(260, 420, None, True, .10); b = Beast('sauropod'); b.play('walk', .30); b.place(0, 0, 0, h1(0, 0, None, .10)); y = Beast('sauropod_young'); y.play('look', .3); y.place(6.5, 4.5, 25, h1(6.5, 4.5, None, .10)); person(9.5, -3.2, 70, h1(9.5, -3.2, None, .10))
        g = []; 
        for i in range(260): x, q = random.uniform(-30, 26), random.uniform(-26, 45); g.append((x, q, h1(x, q, None, .1), random.uniform(.8, 1.5)))
        plants('fern_moss', g[:120]); plants('grass_tall', g[120:]); tr = [(random.uniform(-70, 60), random.uniform(28, 110), -.2, random.uniform(1.0, 1.8)) for i in range(70)] + [(random.uniform(-75, -24), random.uniform(-10, 60), -.2, random.uniform(1.0, 1.7)) for i in range(26)]; plants('tree_rainforest', tr[:48]); plants('tree_broadleaf', tr[48:]); haze(.0008, 260, 60)
        d = Vector((.86, -.50, 0)).normalized() * 15; cam((d.x, d.y - 2, 1.65 + h1(d.x, d.y, None, .1)), (0, -1.2, 5.1), 20); shot(out)
    elif mode == 'sky':
        s = setup(1920, 1080, sky=(.42, .60, .86), sun=4.4, az=60, el=40, strength=.85); l = land(2600, 420, (100, 600, 420), False, 2.2, 260 - 1.4); l.location.z = -260; bpy.ops.mesh.primitive_plane_add(size=2600, location=(0, 0, -258.6)); bpy.context.object.data.materials.append(flat('water', (.020, .055, .065), .08))
        before = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=os.path.join(ROOT, 'assets', 'aircraft', 'bush.glb')); new = [o for o in bpy.data.objects if o not in before]; e = bpy.data.objects.new('plane', None); bpy.context.collection.objects.link(e)
        for o in new:
            if o.name.startswith(('up_', 'Floats', 'WaterRudder')): o.hide_render = True      # upgrades and floats are extra parts
            if o.parent is None: o.parent = e
        e.rotation_euler = (R(2), 0, R(180)); b = Beast('skysail'); b.play('look', .15); b.place(-12.5, -1.5, 0, 1.2); c = Beast('skysail', 1); c.play('flap', .30); c.place(-24, 11, 4, -2.5); c = Beast('skysail', 1); c.play('flap', .72); c.place(-15, 27, 0, 4); haze(.00022, 2600, 60, -262); cam((10.5, -15.5, 3.4), (-5.6, .5, .5), 34); shot(out)
