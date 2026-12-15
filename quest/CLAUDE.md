# quest/: the native Meta Quest 3 build

The Unity 6 project of Sky Runner for Meta Quest 3 (`docs/QUEST3_PLAN.md`, "performance first"). The web game's rules
in the root `CLAUDE.md` about the browser (no build step, vendored three.js, TSL shaders, `sw.js`, the README for
players) don't apply here; these do. The rules that keep the two builds one game still hold: same world, same flight,
same saves, content in `src/data/`.

## Layout

- `Packages/com.skyrunner.core/` the shared core, a Unity package in plain C# (`noEngineReferences`): the web build's
  world generation (`Runtime/World/`: DMath, Planet, Ids, Grid, Islands, Geo, Climate, Drainage, Biome, Sites, Height,
  TileGen) and flight model (`Runtime/Flight/`: physics.js, aero.js, the simple engine, spec()); `Runtime/Data/*.json`
  is `src/data/` exported (never edit it by hand)
- `Packages/manifest.json` the project's packages; `ProjectSettings/ProjectVersion.txt` the editor (6000.7.0f1). Unity
  writes the rest of `ProjectSettings/` and the `.meta` files on first open: commit them then
- `dotnet/SkyRunner.Core/` the same core sources built as a netstandard2.1 library (C# 9, as Unity 6 compiles), so it
  builds and tests without the editor; `Tests/Core.Tests/` its xUnit tests; `Tests/Fixtures/` their generated fixtures
- `tools/` Node scripts: `export-data.mjs` (src/data → Runtime/Data), `make-probes.mjs` (the cross-check fixture),
  `record-flights.js` (the golden flights, Playwright)

## The determinism contract

The C# core must give the web build's numbers:

- **World generation: bit-exact.** Every value of `tests/fixtures/determinism.json` and of
  `Tests/Fixtures/cross-probes.json` is reproduced exactly (`dotnet test`). So:
  - only `DMath`'s functions for anything that shapes the world, never `Math.Sin`/`Exp`/`Pow`/`Atan2` (those differ by an
    ulp between runtimes); `Math.Sqrt`, `Floor`, `Abs` are exact and fine;
  - copy each JS expression's order of operations (a + b + c is (a + b) + c; never re-associate, never hoist a common
    factor), and keep doubles where the JS has numbers: a `float` intermediate changes the result;
  - JS integer idioms are unchecked 32-bit arithmetic: `x | 0` and `Math.imul` are `int` wrap, `>>> 0` is `uint`;
    `Js.ToInt32` for a double that may be out of range; `Js.Round` for `Math.round` (halves go up, not to even);
    `Js.Max`/`Js.Min` for `Math.max`/`min`; typed arrays keep their types (Float32Array is `float`, Uint8Array `byte`
    stored with `Js.ToUint8`);
  - no fused multiply-add: RyuJIT, Mono and IL2CPP do not contract `a * b + c`, but **Burst must compile the world's
    jobs with `[BurstCompile(FloatMode = FloatMode.Strict, FloatPrecision = FloatPrecision.Standard)]`**, never Fast,
    and IL2CPP's C++ for ARM64 must keep clang from contracting (`-ffp-contract=off`): check it on the device with the
    determinism check below, not by assumption;
  - sorts need a total order (ties broken by index), as the JS's do; `List.Sort` is not stable.
- **Flight: within tolerance.** The flight model uses the platform's `Math.Sin`, `Atan2`, `Asin`, `Pow` as physics.js
  uses V8's, so a replay of `tests/fixtures/golden-flights.json` matches to about 1e-10 m, held to 1e-6 m and m/s
  (`GoldenFlightTests`); `spec()` is exact.
- **Content:** `src/data/` is the only source of numbers. After changing it run `node quest/tools/export-data.mjs` and
  commit `Runtime/Data/`; `--check` fails when they differ (CI runs it). Each file carries the module's `VERSION` and a
  digest the loader verifies.
- **A change that moves the world** (a new generatorVersion) regenerates `tests/fixtures/determinism.json` on the web
  side and `node quest/tools/make-probes.mjs` here, in the same change. A change to the flight model re-records the
  golden flights (`node quest/tools/record-flights.js`).
- **On the device:** the Unity build must run the same probe (DeterminismProbe and the cross-probes) once on a Quest 3
  in IL2CPP Release and compare: the editor's Mono is not the device's IL2CPP ARM64.

## Performance budgets (Quest 3, from the plan; confirm on the headset and record in docs/PERFORMANCE.md)

| Item | Budget |
|---|---|
| Frame | 11.1 ms at 90 Hz (8.3 ms at 120 Hz), both eyes; 72 Hz only as an emergency floor |
| CPU main thread | ≤ 5 ms at 90 Hz; streaming and generation on job threads only |
| GPU | ≤ 9 ms at 90 Hz with fixed foveation on |
| Draw calls (multiview) | ≤ 250: ≤ 150 world, ≤ 60 cockpit, ≤ 40 interface and effects |
| Triangles | ≤ 1.2M drawn: cockpit ≤ 250k, aircraft ≤ 100k, world the rest |
| Memory | ≤ 2.5 GB, streaming pools of fixed size |
| Hitches | no frame over 1.5× budget after loading; shaders pre-warmed |

Measure before adding anything expensive (OVR Metrics, Perfetto), and give it a quality setting.

## Writing the core for Burst

The core is plain C# today: correct first, measured against the web build. Moving a hot path into a Burst job:

- the JS keeps tables in nested arrays and objects (`PLATES[i].s`, `{ list, top }` records, closures over module
  state), which in C# are managed objects Burst cannot touch. Flatten them into `NativeArray`s of blittable structs
  (Geo already keeps the plates as flat `double[]`s: PS, PB, PT, PV; Biome's result is a struct with fixed fields);
- the JS caches (Map by key) become fixed-size hash tables in the job's own memory, or precomputed blocks;
- no allocation in a step or a sample: `stackalloc`/`Span` (Geo.Sample, Biome.At) or pooled buffers;
- static readonly tables built once from `SkyData` before the first job; jobs read, never write, shared state;
- keep the managed version as the reference: a Burst job is done when its output digest equals the managed one's.

## Unity project settings (set on first open, then commit ProjectSettings/)

- Platform Android; Texture compression ASTC; Graphics API Vulkan only; Scripting backend IL2CPP; ARM64 only;
  minimum API level as Meta's current store requirements say
- Colour space Linear; URP (17.7, the editor's own) with the Quest settings: MSAA 4×, HDR off, single-pass multiview
  (OpenXR "Render Mode: Multi-view"), SRP batcher on, depth texture and opaque texture off unless measured
- XR Plug-in Management: OpenXR with the Meta Quest feature group; Meta XR Core SDK's project setup tool for the rest
  (foveation, Application SpaceWarp support, hand tracking off until phase 6)
- Packages the editor locks to its version (URP, Collections, Input System, XR Plug-in Management, Test Framework):
  add them in the Package Manager on first open, which writes their versions into `Packages/manifest.json`
- Package versions in the manifest were checked against packages.unity.com and npm.developer.oculus.com in December
  2026 (Burst 1.8.31, Mathematics 1.3.3, OpenXR 1.18.1 (the registry's `latest`), XR Hands 1.10.0, Meta XR Core SDK
  210.0.0). `com.unity.xr.meta-openxr` 2.7.0 is the alternative to Meta's SDK for the OpenXR path: decide in the spike

## Checking your work

```
dotnet test quest/Tests/Core.Tests                    # the determinism contract, cross-check and golden flights (~10 s)
node quest/tools/export-data.mjs --check              # Runtime/Data matches src/data
node quest/tools/make-probes.mjs --check              # Tests/Fixtures/cross-probes.json matches the web build
export NODE_PATH="C:/Users/samps/AppData/Local/skyrunner-tools/node_modules"
node quest/tools/record-flights.js                    # re-record tests/fixtures/golden-flights.json (Playwright)
```

`quest/nuget.config` points the .NET build at nuget.org. CI (`.github/workflows/quest-core.yml`) runs the first three
on every change to `quest/`, `src/world/`, `src/flight/`, `src/data/` or the fixtures.
