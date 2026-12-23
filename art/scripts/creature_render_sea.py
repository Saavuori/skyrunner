# Creatures: the review pictures of the whales and dolphins (Blender, EEVEE), from the exported GLBs.
#   blender -b --python art/scripts/creature_render_sea.py -- sheet <id> <out.png>            side, above, front and the head, beside a 1.8 m person
#   blender -b --python art/scripts/creature_render_sea.py -- strip <id> <clip,clip> <out.png>  ten poses of each clip from the side, the water where the game has it
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
from mathutils import Vector
from creature_paths import BUILD
from creature_render import setup, flat, Beast, person, cam, shot, sheet, frame_of, R


def wet(b):
    for o in b.mesh:
        p = o.data.materials[0].node_tree.nodes['Principled BSDF']; p.inputs['Coat Weight'].default_value = .55; p.inputs['Coat Roughness'].default_value = .16
        # (rough edges, the lips and the ridge of the head, never shine like glass: src/life/wetskin.js)
        nt = o.data.materials[0].node_tree; r = p.inputs['Roughness']
        if r.is_linked and not p.inputs['Coat Roughness'].is_linked:
            s, m = nt.nodes.new('ShaderNodeMath'), nt.nodes.new('ShaderNodeMath'); s.operation, m.operation = 'SUBTRACT', 'MAXIMUM'; s.inputs[1].default_value = .45; m.inputs[1].default_value = .16
            nt.links.new(r.links[0].from_socket, s.inputs[0]); nt.links.new(s.outputs[0], m.inputs[0]); nt.links.new(m.outputs[0], p.inputs['Coat Roughness'])


if __name__ == '__main__':
    a = sys.argv[sys.argv.index('--') + 1:]; mode, id_, out = a[0], a[1], a[-1]; tmp = lambda i: os.path.join(BUILD, f'rs_{id_}_{mode}_{i}.png'); ims = []
    if mode == 'sheet':
        setup(1500, 760, sky=(.50, .60, .70), sun=3.4, az=62, el=48, strength=.85); b = Beast(id_); wet(b); hi, lo = frame_of(b); L = hi.y - lo.y; mid = -(hi.y + lo.y) / 2; b.play('glide', 0); D = b.D; e = D.EYE['c']; H = max(hi.z - lo.z, L * .18)
        w = person(-hi.x - 1.2, mid + .1 * L, 90, lo.z if L > 5 else -.9, tall=1.8)
        cam((60, mid, .02 * L), (0, mid, .02 * L), ortho=L * 1.12 if L > 5 else 4.0); ims.append(shot(tmp(0)))
        cam((0, mid, 60), (0, mid, 0), ortho=L * 1.12 if L > 5 else 4.0); bpy.context.scene.camera.rotation_euler = (0, 0, R(90)); ims.append(shot(tmp(1)))
        bpy.context.scene.render.resolution_x = 1500; cam((0, -80, 0), (0, 0, 0), ortho=max(hi.x * 2.5, H * 2.3)); ims.append(shot(tmp(2)))
        n = Vector((e[0], -e[1], e[2])); d = L * (.34 if L > 5 else .42); c = Vector((n.x * .4, -(e[1] + hi.y) / 2 + .02 * L, n.z)); w.location = (-hi.x * .9 - .3, -hi.y - .02 * L, w.location.z); cam(c + Vector((.80, -.62, .20)) * d, c, 46); ims.append(shot(tmp(3)))
        cam(c + Vector((-.55, .75, .42)) * d * 1.9 + Vector((0, 0, 0)), Vector((0, mid * .6, 0)), 34); ims.append(shot(tmp(4))); w.location.x = 500
        cam(c + Vector((.95, -.18, -.12)) * d * .62, Vector((n.x * .7, n.y + .02 * L, n.z)), 60); ims.append(shot(tmp(5))); sheet(ims, 2, out)
    else:
        s = setup(520, 390, sky=(.62, .72, .82), sun=4.0, az=55, el=45); s.eevee.taa_render_samples = 12; b = Beast(id_); wet(b); hi, lo = frame_of(b); L = hi.y - lo.y; up = b.info['cruise_m']; lab = []
        bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, up - 25)); q = bpy.context.object; q.scale = (.02, 900, 50); q.location.x = -hi.x * 3; q.data.materials.append(flat('sea', (.06, .22, .30), .5)); bpy.ops.mesh.primitive_plane_add(size=900, location=(0, 0, up)); w = flat('surface', (.10, .32, .38), .1); w.node_tree.nodes['Principled BSDF'].inputs['Alpha'].default_value = .28; w.surface_render_method = 'BLENDED'; bpy.context.object.data.materials.append(w)
        for nm in a[2].split(','):
            c = next(c for c in b.info['clips'] if c['name'] == nm); k = c.get('marks', {}).get('sink'); hs = [max(p[1:4]) for p in c['path']] if c.get('path') else [0]; ls = [min(p[1:4]) for p in c['path']] if c.get('path') else [0]; zt, zb = max(hs) + .16 * L, min(ls) - .10 * L; or_ = max(L * 1.45, (zt - zb) * 520 / 390); cz = (zt + zb) / 2 if zt - zb > L * .9 else up * .75
            for i in range(10):
                u = i / 10 if c['loop'] else i / 9; b.play(nm, u); t = min(max((u - k[0]) / (k[1] - k[0]), 0), 1) if k else 0; z = -k[2] * t * t * t * (t * (t * 6 - 15) + 10) if k else 0; b.root.location.z = z
                cam((40, -40 * .16, cz + 40 * .10), (0, 0, cz), ortho=or_); ims.append(shot(tmp(f'{nm}{i}'))); lab.append(f"{nm} {u * c['seconds']:.1f} s")
        sheet(ims, 10, out, labels=lab)
        for i in ims: os.remove(i)
