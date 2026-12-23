# Lays the scanned stone (assets/env/surfaces/cliff_rock) on the boulders, so that a fallen rock looks like the face it fell
# from: a boulder's colour and normal pictures are baked again from the scan, seen from its three sides, over the shape
# it has. First the mesh is broken: planes cut flat faces and edges into it (the same for both its LODs; cut again it
# stays as it is), as rock that fell from a cliff has. Its occlusion and its names stay. (env_rocks.py makes the boulders; run this after it.)
#   blender -b --factory-startup -P art/scripts/rocks_rescan.py
import bpy, json, os, struct
import numpy as np
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SURF = os.path.join(ROOT, "assets", "env", "surfaces"); ROCKS = os.path.join(ROOT, "assets", "env", "rocks"); TMP = bpy.app.tempdir
GREY = (0.15, 0.158, 0.165); AVG = (0.1834, 0.1631, 0.1297)   # the colour wanted (linear); the scan's own mean (src/data/surfaces.js)

def glb_read(p):
    b = open(p, "rb").read(); n = struct.unpack("<I", b[12:16])[0]
    return json.loads(b[20:20 + n]), b[28 + n:]
def glb_write(p, j, views):
    data = b""
    for v, d in zip(j["bufferViews"], views):
        data += b"\0" * (-len(data) % 4); v["byteOffset"] = len(data); v["byteLength"] = len(d); data += d
    data += b"\0" * (-len(data) % 4); j["buffers"][0]["byteLength"] = len(data)
    t = json.dumps(j, separators=(",", ":")).encode(); t += b" " * (-len(t) % 4)
    open(p, "wb").write(struct.pack("<4sII", b"glTF", 2, 28 + len(t) + len(data)) + struct.pack("<I4s", len(t), b"JSON") + t + struct.pack("<I4s", len(data), b"BIN\0") + data)

def cut(path, seed, planes):
    j, raw = glb_read(path); raw = bytearray(raw); R = np.random.default_rng(seed)
    def arr(k):
        a = j["accessors"][k]; n = {"VEC3": 3, "SCALAR": 1}[a["type"]]; o = j["bufferViews"][a["bufferView"]].get("byteOffset", 0) + a.get("byteOffset", 0)
        return np.frombuffer(raw, {5126: "<f4", 5123: "<u2"}[a["componentType"]], a["count"] * n, o).reshape(-1, n)
    prims = [m["primitives"][0] for m in j["meshes"]]; P0 = arr(prims[0]["attributes"]["POSITION"]).astype(float); mid = P0.mean(0); cuts = []
    for k in range(planes):
        a = 2.399963 * k + R.uniform(-0.5, 0.5); y = R.uniform(-0.15, 0.85); d = np.array([np.cos(a) * (1 - y * y) ** 0.5, y, np.sin(a) * (1 - y * y) ** 0.5]); cuts.append((d, R.uniform(0.6, 0.8)))
    j["asset"].setdefault("extras", {}); done = j["asset"]["extras"].get("cut")
    if not done:
        far = [((P0 - mid) @ d).max() * f for d, f in cuts]
        for p in prims:
            V, N, I = arr(p["attributes"]["POSITION"]), arr(p["attributes"]["NORMAL"]), arr(p["indices"]).ravel(); X = V.astype(float) - mid
            for _ in range(3):
                for (d, _f), m in zip(cuts, far): X -= np.maximum(X @ d - m, 0)[:, None] * d
            T = X[I.reshape(-1, 3)]; fn = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]); key = np.unique(np.round(V.astype(float), 4), axis=0, return_inverse=True)[1].ravel(); S = np.zeros((key.max() + 1, 3))
            for c in range(3): np.add.at(S, key[I.reshape(-1, 3)[:, c]], fn)
            n = S[key]; n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9); V[:] = X + mid; N[:] = n
            a = j["accessors"][p["attributes"]["POSITION"]]; a["min"], a["max"] = V.min(0).astype(float).tolist(), V.max(0).astype(float).tolist()
        j["asset"]["extras"]["cut"] = seed
    glb_write(path, j, [bytes(raw[v.get("byteOffset", 0):v.get("byteOffset", 0) + v["byteLength"]]) for v in j["bufferViews"]])

def bake(name, size, metres, seed, planes):
    path = os.path.join(ROCKS, name + ".glb"); cut(path, seed, planes); bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=path)
    lo = next(o for o in bpy.data.objects if o.type == "MESH" and not "LOD1" in o.name and not "LOD1" in o.data.name)
    for o in bpy.data.objects: o.select_set(o == lo); o.hide_render = o != lo
    bpy.context.view_layer.objects.active = lo
    orm = next(i for i in bpy.data.images if "orm" in i.name)
    m = bpy.data.materials.new("scan"); m.use_nodes = True; N, L = m.node_tree.nodes, m.node_tree.links; N.clear(); lo.data.materials.clear(); lo.data.materials.append(m)
    def tex(img, col, vec=None, box=False):
        t = N.new("ShaderNodeTexImage"); t.image = img; img.colorspace_settings.name = "sRGB" if col else "Non-Color"
        if box: t.projection = "BOX"; t.projection_blend = 0.35
        if vec: L.new(vec, t.inputs[0])
        return t
    co = N.new("ShaderNodeTexCoord"); mp = N.new("ShaderNodeMapping"); mp.inputs["Scale"].default_value = (1 / metres,) * 3; mp.inputs["Rotation"].default_value = (0.4, 0.3, 0.9); L.new(co.outputs["Object"], mp.inputs[0])
    a = tex(bpy.data.images.load(os.path.join(SURF, "cliff_rock_a.webp")), True, mp.outputs[0], True); h = tex(bpy.data.images.load(os.path.join(SURF, "cliff_rock_h.webp")), False, mp.outputs[0], True); ao = tex(orm, False)
    k = N.new("ShaderNodeVectorMath"); k.operation = "MULTIPLY"; k.inputs[1].default_value = [g / v for g, v in zip(GREY, AVG)]; L.new(a.outputs[0], k.inputs[0])
    out = N.new("ShaderNodeOutputMaterial"); em = N.new("ShaderNodeEmission"); L.new(k.outputs[0], em.inputs[0]); L.new(em.outputs[0], out.inputs[0])
    S = bpy.context.scene; S.render.engine = "CYCLES"; S.cycles.samples = 8; S.cycles.device = "CPU"; S.render.bake.margin = 8
    def run(kind, col):
        im = bpy.data.images.new("b" + kind, size, size); im.colorspace_settings.name = "sRGB" if col else "Non-Color"; t = N.new("ShaderNodeTexImage"); t.image = im; N.active = t
        bpy.ops.object.bake(type=kind); f = os.path.join(TMP, name + kind + ".webp"); im.filepath_raw = f; im.file_format = "WEBP"; im.save(quality=82); return open(f, "rb").read()
    colour = run("EMIT", True)
    b = N.new("ShaderNodeBsdfPrincipled"); u = N.new("ShaderNodeBump"); u.inputs["Strength"].default_value = 1; u.inputs["Distance"].default_value = 0.09 * metres / 2.7; L.new(h.outputs[0], u.inputs["Height"]); L.new(u.outputs[0], b.inputs["Normal"]); L.new(b.outputs[0], out.inputs[0])
    normal = run("NORMAL", False)
    j, raw = glb_read(path); views = [raw[v.get("byteOffset", 0):v.get("byteOffset", 0) + v["byteLength"]] for v in j["bufferViews"]]
    for i in j["images"]:
        if i["name"].endswith("_color"): views[i["bufferView"]] = colour
        if i["name"].endswith("_normal"): views[i["bufferView"]] = normal
    glb_write(path, j, views); print("RESCAN", name, len(colour), len(normal), os.path.getsize(path))

bake("boulder_granite_a", 512, 1.9, 11, 11)
bake("boulder_granite_b", 1024, 2.4, 23, 13)
