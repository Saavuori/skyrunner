// Makes the glTF files the asset tests load: a cargo crate twice over, once in each compressed form the game reads.
//   crate-draco.glb    Draco-compressed mesh (KHR_draco_mesh_compression), WebP texture (EXT_texture_webp)
//   crate-meshopt.glb  meshopt-compressed, quantised mesh (EXT_meshopt_compression, KHR_mesh_quantization),
//                      Basis Universal texture in KTX2 (KHR_texture_basisu)
// The files are committed; run this only to change them. Its tools come from npm, installed outside the repo:
//   npm i --prefix <tmp> @gltf-transform/core@4.5.1 @gltf-transform/extensions@4.5.1 @gltf-transform/functions@4.5.1 meshoptimizer@1.3.0 draco3dgltf@1.5.9 ktx2-encoder@0.6.0 sharp
//   NODE_PATH=<tmp>/node_modules node tests/fixtures/make-fixtures.js
const fs = require("fs");
const path = require("path");
const { pathToFileURL } = require("url");
const { Document, NodeIO } = require("@gltf-transform/core");
const { ALL_EXTENSIONS, EXTTextureWebP, KHRTextureBasisu } = require("@gltf-transform/extensions");
const { draco, meshopt } = require("@gltf-transform/functions");
const { MeshoptEncoder } = require("meshoptimizer");
const draco3d = require("draco3dgltf");
const sharp = require("sharp");
// ktx2-encoder is an ES module that only offers `import`, which ignores NODE_PATH: find its folder the way require would
const ktx2Dir = [...(process.env.NODE_PATH || "").split(path.delimiter), ...module.paths].map(p => path.join(p, "ktx2-encoder")).find(p => fs.existsSync(path.join(p, "package.json")));

// a 64 × 64 crate side: planks with a darker frame and a cross brace, drawn pixel by pixel so it needs no image file
function crateImage() {
    const N = 64, px = Buffer.alloc(N * N * 4);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const frame = x < 6 || y < 6 || x >= N - 6 || y >= N - 6, brace = Math.abs(x - y) < 4 || Math.abs(x + y - N) < 4;
        const grain = ((y >> 3) & 1 ? 12 : 0) + ((x * 7 + y * 3) % 5);
        const k = frame || brace ? 0.7 : 1, o = (y * N + x) * 4;
        px[o] = (172 + grain) * k; px[o + 1] = (124 + grain) * k; px[o + 2] = (70 + grain / 2) * k; px[o + 3] = 255;
    }
    return { px, N };
}
// a 1 m cube with its own normals and texture coordinates on each face
function cube(doc, buf) {
    const P = [], Nn = [], U = [], I = [];
    // six faces: normal axis n (0 x, 1 y, 2 z) and sign s; u and v run along the other two axes
    for (const n of [0, 1, 2]) for (const s of [1, -1]) {
        const u = (n + 1) % 3, v = (n + 2) % 3, base = P.length / 3;
        for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
            const p = [0, 0, 0]; p[n] = s * 0.5; p[u] = (a - 0.5) * s; p[v] = b - 0.5;
            P.push(...p); const q = [0, 0, 0]; q[n] = s; Nn.push(...q); U.push(a, 1 - b);
        }
        I.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
    const acc = (type, arr) => doc.createAccessor().setType(type).setArray(arr).setBuffer(buf);
    return doc.createPrimitive()
        .setAttribute("POSITION", acc("VEC3", new Float32Array(P))).setAttribute("NORMAL", acc("VEC3", new Float32Array(Nn)))
        .setAttribute("TEXCOORD_0", acc("VEC2", new Float32Array(U))).setIndices(acc("SCALAR", new Uint16Array(I)));
}
function crateDoc(image, mime) {
    const doc = new Document(), buf = doc.createBuffer();
    const tex = doc.createTexture("crate").setImage(image).setMimeType(mime);
    const mat = doc.createMaterial("crate").setBaseColorTexture(tex).setRoughnessFactor(0.85).setMetallicFactor(0);
    const prim = cube(doc, buf).setMaterial(mat);
    doc.createScene("crate").addChild(doc.createNode("crate").setMesh(doc.createMesh("crate").addPrimitive(prim)));
    doc.getRoot().getAsset().generator = "Sky Runner tests/fixtures/make-fixtures.js";
    return doc;
}

(async () => {
    const { encodeToKTX2 } = await import(pathToFileURL(path.join(ktx2Dir, "dist/node/index.js")).href);
    await MeshoptEncoder.ready;
    const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
        "draco3d.encoder": await draco3d.createEncoderModule(), "draco3d.decoder": await draco3d.createDecoderModule(), "meshopt.encoder": MeshoptEncoder,
    });
    const { px, N } = crateImage(), raw = { raw: { width: N, height: N, channels: 4 } };
    const png = await sharp(px, raw).png().toBuffer(), webp = await sharp(px, raw).webp({ quality: 80 }).toBuffer();
    const imageDecoder = async b => { const { data, info } = await sharp(Buffer.from(b)).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); return { data: new Uint8Array(data), width: info.width, height: info.height }; };
    const ktx2 = await encodeToKTX2(new Uint8Array(png), { isUASTC: false, generateMipmap: true, qualityLevel: 128, imageDecoder });

    const a = crateDoc(new Uint8Array(webp), "image/webp");
    a.createExtension(EXTTextureWebP).setRequired(true);
    await a.transform(draco({ method: "edgebreaker" }));
    const b = crateDoc(ktx2, "image/ktx2");
    b.createExtension(KHRTextureBasisu).setRequired(true);
    await b.transform(meshopt({ encoder: MeshoptEncoder, level: "medium" }));
    for (const [name, doc] of [["crate-draco.glb", a], ["crate-meshopt.glb", b]]) {
        const bytes = await io.writeBinary(doc);
        fs.writeFileSync(path.join(__dirname, name), bytes);
        console.log(name, bytes.length, "bytes,", doc.getRoot().listExtensionsUsed().map(e => e.extensionName).join(", "));
    }
})();
