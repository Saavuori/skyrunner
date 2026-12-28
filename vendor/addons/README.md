# three.js add-ons (r188)

From the npm package `three@0.188.0`, `examples/jsm/`, the same release as `vendor/three.*.js`. Made by
`vendor/make-addons.mjs` (its header says how to run it); don't edit these files by hand.

- The folders are those of `examples/jsm/`, so the add-ons' relative imports work as they are. Their imports of
  `three`, `three/webgpu` and `three/tsl` go through the import map in `index.html`, which also maps `three/addons/`
  here: `import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js"`.
- Minified with esbuild 0.28.2 (`--minify --keep-names --format=esm`), as the core is. `loaders/DRACOLoader.js`,
  `loaders/KTX2Loader.js` and `libs/meshopt_decoder.module.js` only lose whitespace: they start Web Workers from the
  source text of their own functions, which renaming would break.
- `libs/draco/gltf/` (the Draco WebAssembly decoder) and `libs/basis/` (the Basis Universal transcoder) are copied as
  they come; they are already compiled. Only the WebAssembly Draco decoder is here, not its 500 kB JavaScript
  fallback: every browser that runs the game has WebAssembly.

Included: `GLTFLoader`, `DRACOLoader`, `KTX2Loader`, `LUTCubeLoader`, the meshopt decoder, `BufferGeometryUtils`,
`SkeletonUtils`, and the TSL display nodes `GTAONode`, `BloomNode`, `TRAANode`, `FXAANode`, `SMAANode`,
`OutlineNode`, `Lut3DNode`, `DepthOfFieldNode`, `SSRNode`, `SSGINode`, `SSSNode`, `TAAUNode`, `SharpenNode`, and `CSMShadowNode` (cascaded shadow maps, with `CSMFrustum`),
with what they import.

## Licences

- three.js and its add-ons: MIT, `LICENSE` here (as `vendor/three.LICENSE`).
- meshoptimizer (`libs/meshopt_decoder.module.js`): MIT, © Arseny Kapoulkine; the notice is kept at the top of the file.
- Draco (`libs/draco/`): Apache License 2.0, © Google; see `libs/draco/README.md`.
- Basis Universal (`libs/basis/`): Apache License 2.0, © Binomial LLC; see `libs/basis/README.md`.
- ktx-parse (`libs/ktx-parse.module.js`) and zstddec (`libs/zstddec.module.js`): MIT, © Don McCurdy.
