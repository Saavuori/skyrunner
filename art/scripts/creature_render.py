# Creatures: the review pictures (Blender, EEVEE), made from the exported GLBs, so what is judged is what ships.
#   blender -b --python art/scripts/creature_render.py -- side <id> <out.png>          beside a 1.75 m person: side, three quarters, front
#   blender -b --python art/scripts/creature_render.py -- head <id> <out.png>
#   blender -b --python art/scripts/creature_render.py -- clips <id> [clip,clip] <out.png>   eight key frames of every clip, a row each
#   blender -b --python art/scripts/creature_render.py -- lods <id> <out.png>
#   blender -b --python art/scripts/creature_render.py -- sheet <id> <out.png>          <out>_views.png beside 1.80 m, <out>_walk.png
import bpy, sys, os, math, json, importlib, subprocess, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from mathutils import Vector
from creature_paths import BUILD, ROOT
QUEST = os.path.join(ROOT, 'art', 'export', 'quest', 'creatures')
R = math.radians


def setup(w, h, sky=(.62, .72, .85), sun=4.0, az=40, el=42, strength=.75):
    bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene; s.render.engine = 'BLENDER_EEVEE'; s.eevee.taa_render_samples = 32
    s.render.resolution_x, s.render.resolution_y = w, h; s.view_settings.view_transform = 'AgX'; s.render.image_settings.file_format = 'PNG'
    try: s.view_settings.look = 'AgX - Medium High Contrast'
    except Exception: pass
    wd = bpy.data.worlds.new('w'); s.world = wd; wd.use_nodes = True; bg = wd.node_tree.nodes.get('Background') or wd.node_tree.nodes.new('ShaderNodeBackground'); bg.inputs[0].default_value = (*sky, 1); bg.inputs[1].default_value = strength
    l = bpy.data.lights.new('sun', 'SUN'); l.energy = sun; l.angle = R(1.0); l.color = (1, .95, .87); o = bpy.data.objects.new('sun', l); s.collection.objects.link(o)
    d = Vector((math.sin(R(az)) * math.cos(R(el)), -math.cos(R(az)) * math.cos(R(el)), math.sin(R(el)))); o.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler(); return s


def flat(name, col, rough=.9):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (*col, 1); b.inputs['Roughness'].default_value = rough; return m


def skinmat(atlas, folder=None):
    """The atlas as a Principled material (the same maps the games use)."""
    name = 'creatures.' + atlas.capitalize()
    if name + '.full' in bpy.data.materials: return bpy.data.materials[name + '.full']
    m = bpy.data.materials.new(name + '.full'); m.use_nodes = True; nt = m.node_tree; b = nt.nodes['Principled BSDF']; folder = folder or os.path.join(QUEST, 'textures')
    def img(k, data):
        n = nt.nodes.new('ShaderNodeTexImage'); n.image = bpy.data.images.load(os.path.join(folder, f'{atlas}_{k}.png')); n.image.colorspace_settings.name = 'Non-Color' if data else 'sRGB'; return n
    nt.links.new(img('color', False).outputs[0], b.inputs['Base Color']); nm = nt.nodes.new('ShaderNodeNormalMap'); nt.links.new(img('normal', True).outputs[0], nm.inputs['Color']); nt.links.new(nm.outputs[0], b.inputs['Normal'])
    sp = nt.nodes.new('ShaderNodeSeparateColor'); nt.links.new(img('orm', True).outputs[0], sp.inputs[0]); nt.links.new(sp.outputs[1], b.inputs['Roughness']); return m


class Beast:
    def __init__(self, id_, lod=0):
        D = importlib.import_module('creature_def_' + id_); before = set(bpy.data.objects); acts = set(bpy.data.actions); bpy.ops.import_scene.gltf(filepath=os.path.join(QUEST, id_, id_ + '.glb')); self.obs = [o for o in bpy.data.objects if o not in before]
        self.arm = next(o for o in self.obs if o.type == 'ARMATURE'); self.D = D; self.root = self.arm
        while self.root.parent: self.root = self.root.parent
        mat = skinmat(D.ATLAS); self.mesh = []
        for o in self.obs:
            if o.type == 'MESH' and f'_LOD' in o.name:
                o.hide_render = f'_LOD{lod}' not in o.name; self.mesh.append(o); o.data.materials.clear(); o.data.materials.append(mat)
            elif o.type == 'MESH': o.hide_render = True
        self.acts = {a.name.split('.')[0]: a for a in bpy.data.actions if a not in acts}
        for t in list(self.arm.animation_data.nla_tracks) if self.arm.animation_data else []: self.arm.animation_data.nla_tracks.remove(t)
        self.info = json.load(open(os.path.join(QUEST, id_, id_ + '.json')))

    def play(self, clip, t=0.0):
        """Hold the pose at t (0 to 1) of a clip, as constant pose values so that every beast can hold its own."""
        a = self.acts[clip]; ad = self.arm.animation_data or self.arm.animation_data_create(); ad.action = a
        if hasattr(ad, 'action_slot') and a.slots: ad.action_slot = a.slots[0]
        lo, hi = a.frame_range; f = lo + (hi - lo) * t; bpy.context.scene.frame_set(int(f), subframe=f % 1); keep = [(p, p.matrix_basis.copy()) for p in self.arm.pose.bones]; ad.action = None
        for p, m in keep: p.matrix_basis = m

    def place(self, x, y, yaw=0, z=0, scale=1, pitch=0, roll=0):
        self.root.rotation_mode = 'XYZ'; self.root.location = (x, y, z); self.root.rotation_euler = (R(pitch), R(roll), R(yaw)); self.root.scale = (scale,) * 3


def person(x, y, yaw=0, z=0, col=(.75, .30, .12), tall=1.75):
    """A plain figure for scale, 1.75 m unless told otherwise."""
    cl, sk, tr = flat('jacket', col), flat('skinp', (.55, .36, .26)), flat('trousers', (.10, .12, .16)); em = bpy.data.objects.new('person', None); bpy.context.collection.objects.link(em)
    def part(a, b, r0, r1, m):
        a, b = Vector(a), Vector(b); bpy.ops.mesh.primitive_cone_add(vertices=20, radius1=r0, radius2=r1, depth=(b - a).length, location=(a + b) / 2, rotation=(b - a).to_track_quat('Z', 'Y').to_euler()); o = bpy.context.object; o.data.materials.append(m); o.data.shade_smooth(); o.parent = em
        for p, r in ((a, r0), (b, r1)): bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=10, radius=r, location=p); q = bpy.context.object; q.data.materials.append(m); q.data.shade_smooth(); q.parent = em
    for s in (-1, 1): part((s * .09, 0, .88), (s * .10, .01, .08), .085, .05, tr); part((s * .10, .02, .05), (s * .11, -.14, .04), .05, .04, tr); part((s * .19, 0, 1.40), (s * .25, .02, .82), .055, .038, cl)
    part((0, 0, .92), (0, 0, 1.40), .15, .165, cl); part((0, 0, 1.44), (0, 0, 1.55), .06, .055, sk); bpy.ops.mesh.primitive_uv_sphere_add(segments=20, ring_count=14, radius=.105, location=(0, -.01, 1.635)); o = bpy.context.object; o.scale.z = 1.1; o.data.materials.append(sk); o.data.shade_smooth(); o.parent = em
    em.location = (x, y, z); em.rotation_euler.z = R(yaw); em.scale = (tall / 1.75,) * 3; return em


def ground(col=(.30, .29, .26), size=400):
    bpy.ops.mesh.primitive_plane_add(size=size); o = bpy.context.object; o.data.materials.append(flat('ground', col)); return o


def cam(loc, at, lens=50, ortho=None):
    s = bpy.context.scene; c = s.camera
    if not c: c = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); s.collection.objects.link(c); s.camera = c; c.data.clip_end = 6000
    c.location = loc; c.rotation_euler = (Vector(at) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); c.data.lens = lens
    if ortho: c.data.type = 'ORTHO'; c.data.ortho_scale = ortho
    else: c.data.type = 'PERSP'
    return c


def shot(path): bpy.context.scene.render.filepath = path; bpy.ops.render.render(write_still=True); return path


def sheet(ims, cols, out, q=90, labels=None):
    code = ('import sys\nfrom PIL import Image,ImageDraw\na=sys.argv;c=int(a[1]);o=a[2];ims=[Image.open(p).convert("RGB") for p in a[4:]];lab=a[3].split("|") if a[3] else []\nw,h=ims[0].size;r=-(-len(ims)//c);s=Image.new("RGB",(w*c,h*r),(40,40,40))\n'
            'for i,m in enumerate(ims):\n  s.paste(m,(i%c*w,i//c*h))\n  if i<len(lab): ImageDraw.Draw(s).text((i%c*w+10,i//c*h+8),lab[i],fill=(20,20,20),font_size=18)\ns.save(o,quality=88)')
    subprocess.run([os.environ.get('CREATURE_PY', 'python'), '-c', code, str(cols), out, '|'.join(labels or [])] + ims, check=True)


def frame_of(b): i = b.info['bounds_gltf']; return Vector((i['max'][0], i['max'][2], i['max'][1])), Vector((i['min'][0], i['min'][2], i['min'][1]))     # (half width, front, top), (.., back, bottom)


if __name__ == '__main__':
    a = sys.argv[sys.argv.index('--') + 1:]; mode, id_, out = a[0], a[1], a[-1]; tmp = lambda i: os.path.join(BUILD, f'r_{id_}_{mode}_{i}.png')
    if mode == 'side':
        s = setup(1500, 900); ground(); b = Beast(id_); hi, lo = frame_of(b); L = hi.y - lo.y; H = hi.z; mid = -(hi.y + lo.y) / 2; air = b.info.get('air'); z0 = 3.2 if air else 2.0 if b.info.get('water') else 0; small = L < 8 and not air; b.place(0, 0, z=z0)
        clip = 'idle' if 'idle' in b.acts else list(b.acts)[0]; b.play(clip, .1); person(*((hi.x + 1.0 + .03 * L, -hi.y * .55) if not small else (.1, -hi.y - .75, 20))); span = max(L * 1.12, H * 1.9, hi.x * 2.4) if not small else max(L + 2.2, 3.4); mid -= .6 if small else 0; ims = []
        cam((60, mid, H * .52 + z0), (0, mid, H * .47 + z0), ortho=span); ims.append(shot(tmp(0)))
        d = span * 1.35; cam((d * .62, mid - d * .82, H * .45 + z0), (0, mid, H * .45 + z0), 42); ims.append(shot(tmp(1)))
        cam((-d * .7, mid + d * .75, H * .9 + d * (.22 if not air else .55) + z0), (0, mid, H * .40 + z0), 42); ims.append(shot(tmp(2)))
        cam((d * .22, mid - d * 1.0, 1.65), (0, mid, H * .47 + z0), 42); ims.append(shot(tmp(3))); sheet(ims, 2, out)
    elif mode == 'head':
        s = setup(1100, 800); ground(); b = Beast(id_); b.play('idle' if 'idle' in b.acts else list(b.acts)[0], .1); bpy.context.view_layer.update(); w = b.arm.matrix_world; h = w @ b.arm.pose.bones['head'].head; q = Vector(b.D.TIP['head']); r0 = Vector(b.D.J['head'][1:]); n = (q - r0).length; sp = n * 2.3
        e = importlib.import_module('creature_core').P(*b.D.EYE['c']); jp = Vector((r0.x, -r0.y, r0.z)); m = b.arm.pose.bones['head']; ey = w @ (m.matrix @ m.bone.matrix_local.inverted() @ (b.arm.matrix_world.inverted() @ Vector(e))) if False else h; ims = []; c = h + Vector((0, -n * .5, 0))
        for i, (az, el) in enumerate(((90, 3), (45, 8), (8, 0), (125, 35))): d = Vector((math.sin(R(az)) * math.cos(R(el)), -math.cos(R(az)) * math.cos(R(el)), math.sin(R(el)))); cam(c + d * n * 4.2, c, 60); ims.append(shot(tmp(i)))
        sheet(ims, 2, out)
    elif mode == 'clips':
        # one row a clip, eight frames across, one camera, so rows compare; water animals get a see-through surface
        s = setup(480, 300); s.eevee.taa_render_samples = 12; b = Beast(id_); hi, lo = frame_of(b); L = hi.y - lo.y; H = hi.z; mid = -(hi.y + lo.y) / 2; air, wet = b.info.get('air'), b.info.get('water'); g = ground(size=600); g.location.z = -7 if wet else -30 if air else 0
        if wet: bpy.ops.mesh.primitive_plane_add(size=600); w = flat('surface', (.10, .28, .32), .1); w.node_tree.nodes['Principled BSDF'].inputs['Alpha'].default_value = .30; w.surface_render_method = 'BLENDED'; bpy.context.object.data.materials.append(w)
        view = Vector((1, -.32, .10)) if not air else Vector((.75, -1, .30)); view.normalize(); d = max(L * 1.2, H * 1.95, L * 1.35 if wet else 0, hi.x * 2.35 if air else 0) * 1.5; cz = H * .52 if not air and not wet else 0 if air else -.8; ims, lab = [], []
        for c in b.info['clips']:
            if len(a) > 3 and c['name'] not in a[2].split(','): continue
            for i in range(8): b.play(c['name'], i / 8 if c['loop'] else i / 7); at = Vector((0, mid, cz)); cam(at + view * d, at, 52); ims.append(shot(tmp(f"{c['name']}{i}"))); lab.append(f"{c['name']} {(i / 8 if c['loop'] else i / 7) * c['seconds']:.2f} s")
        sheet(ims, 8, out, labels=lab)
        for i in ims: os.remove(i)
    elif mode == 'sheet':
        # one animal on one sheet beside a person of 1.80 m: the side, the front, from above, the head, and a strip of the walk
        s = setup(1500, 800); ground((.42, .38, .30)); b = Beast(id_); hi, lo = frame_of(b); L = hi.y - lo.y; mid = -(hi.y + lo.y) / 2; b.play('idle', .02); person(-(hi.x + .55), mid + L * .08, 90, tall=1.8 / float(os.environ.get('CREATURE_SIZE', 1))); span = max(L * 1.12, 3.5)
        ims = []; cam((60, mid, .82), (0, mid, .82), ortho=span); ims.append(shot(tmp(0)))
        cam((0, -60, .82), (-.3, 0, .82), ortho=3.5); ims.append(shot(tmp(1))); cam((-.35, mid, 60), (-.35, mid, 0), ortho=span * 1.02); s.camera.rotation_euler = (0, 0, R(90)); ims.append(shot(tmp(2)))
        bpy.context.view_layer.update(); w = b.arm.matrix_world; m = b.arm.pose.bones['head']; P = importlib.import_module('creature_core').P; h0, h1 = Vector(P(*b.D.J['head'][1:])), Vector(P(*b.D.TIP['head'])); k = (h1 - h0).length * 1.55; c = w @ (m.matrix @ m.bone.matrix_local.inverted() @ (b.arm.matrix_world.inverted() @ h0.lerp(h1, .42))); d = Vector((.80, -.55, .22)).normalized(); cam(c + d * k * 2.2, c, 70); ims.append(shot(tmp(3)))
        cam(c + Vector((1, -.06, .05)).normalized() * k * 2.2, c, 70); ims.append(shot(tmp(4))); cam(c + Vector((.12, -1, .12)).normalized() * k * 2.2, c, 70); ims.append(shot(tmp(5))); sheet(ims, 3, out[:-4] + '_views.png')
        # the walk: eight poses, from the side and from above
        for o in list(bpy.data.objects):
            if o.name.startswith(('person', 'Cone', 'Sphere')): bpy.data.objects.remove(o)
        s.render.resolution_x, s.render.resolution_y = 1125, 400; ims, lab = [], []; T = next(c for c in b.info['clips'] if c['name'] == 'walk')['seconds']
        for i in range(8): b.play('walk', i / 8); cam((L * 1.6, mid - L * .55, L * .28), (0, mid, L * .045), 50); ims.append(shot(tmp(f's{i}'))); lab.append(f'walk {i / 8 * T:.2f} s')
        for i in range(8): b.play('walk', i / 8); cam((0, mid, 60), (0, mid, 0), ortho=L * 1.12); s.camera.rotation_euler = (0, 0, R(90)); ims.append(shot(tmp(f't{i}'))); lab.append('from above')
        sheet(ims, 4, out[:-4] + '_walk.png', labels=lab)
    elif mode == 'lods':
        s = setup(900, 600); ground(); ims = []
        for l in range(3):
            b = Beast(id_, l); hi, lo = frame_of(b); L = hi.y - lo.y; H = hi.z; mid = -(hi.y + lo.y) / 2; b.play('idle' if 'idle' in b.acts else list(b.acts)[0], .1); d = max(L, H * 1.7, hi.x * 2) * 1.5; cam((d * .85, mid - d * .5, H * .7), (0, mid, H * .45), 50); ims.append(shot(tmp(l)))
            for o in b.obs: bpy.data.objects.remove(o)
        sheet(ims, 3, out)
