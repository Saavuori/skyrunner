# Sky Runner — Master Plan Addendum: Procedural World at Planetary Scale

**Status:** Adopted on 2026-12-14, with the four changes in "Adoption decisions" below. Where this document and those decisions disagree, the decisions win.  
**Purpose:** Extend the Sky Runner master plan with a Minecraft-inspired, effectively endless world, deterministic biome generation, streamed terrain, persistent exploration, and an optional Oracle Cloud backend.  
**Relationship to existing plan:** This is an additive design. It does not replace the current Three.js flight engine, procedural island generator, authored landmarks, PWA/offline support, or existing save system.

---

## 0. Adoption decisions

These were agreed when the addendum was adopted (decision 5 shortly after). They override the sections below where they differ.

1. **A flat local frame for flight and rendering.** Cube-sphere tile IDs give world identity and the global map. The aircraft flies and the scene is drawn in a flat local frame around the aircraft, re-anchored as it travels (the floating origin). The horizon's curvature is a vertex-shader drop with distance, not real spherical geometry. The flight model (flat ground, gravity down, `groundAt(x, z)`) and its tests are unchanged.
2. **Determinism across browsers.** Anything that affects geography, IDs, placement or physics uses integer hashing and the project's own maths functions, never `Math.sin`, `Math.exp`, `Math.pow` and the like, whose last bits may differ between JavaScript engines. Heights used by physics are never computed on the GPU. Tests compare known coordinates against stored values.
3. **Rivers from a coarse drainage pass.** Drainage is computed per macro-region on a coarse grid, deterministic and cached, then refined per tile. Airfields are placed, and their runways cut into the terrain, before tile terrain is built, so the strip, the drawn mesh and `groundAt` always agree.
4. **Separate offline and online worlds.** A local world is decided by the game itself and works fully offline. A shared online world is decided by the server. Money, ownership and missions never sync between the two. Personal discovery, which only ever grows, may merge. The backend (section 11) is opt-in, and so is any analytics; the game must work fully without it.

5. **Supabase instead of Oracle Cloud** (decided 2026-12-14). The optional backend in section 11 runs on Supabase, not on an Oracle Free Tier VM. Section 11's division of work still holds: terrain and flight stay on the client, and the backend keeps only compact state. It maps onto Supabase like this:
   - Postgres holds the section 11.4 tables. Row-level security on every table, keyed to the signed-in player and world.
   - Supabase Auth gives player accounts. Accounts are optional: the game never requires one to play offline.
   - Server-validated actions (purchases, ownership, mission rewards, the economy ledger) are Postgres functions called over RPC, or Edge Functions where they need more than SQL. They run as transactions keyed by an operation ID, so a retry is never applied twice. The client never writes balances, ownership or rewards directly.
   - Realtime channels carry presence and small co-op sessions later (section 11.7's limits still apply: no high-rate authoritative physics).
   - Storage keeps save backups only. Game assets stay on the static host (Vercel).
   - The client library (`@supabase/supabase-js`) is vendored into `vendor/` like three.js and loaded only when the player turns online features on. Only the public anon key ships in the client; the service-role key never leaves the backend.
   - Free-tier limits (database size, project pausing when idle, egress) and their current values are checked before launch. The plan keeps backups exportable so the project can move to a paid tier or self-hosted Supabase.

   Sections 11.3, 11.5, 11.7 and 11.8 (Docker Compose, Caddy, the VM's ports and SSH) no longer apply. Their intent (HTTPS, no public database, strong secrets, rate limits, tested backups) carries over to the Supabase project settings.

Also agreed:
- Today's archipelago is kept as an authored starting region anchored in the new world, so old saves map onto real places. The save migrates from island numbers (`at`, `max`, `seen`) to stable IDs.
- The streamed terrain is built to fixed phone budgets: a fixed number of terrain tiles, one batched draw per prop type per tile, and generation in Web Workers.
- Biomes start with three or four families, so the Blender art can keep up.

Delivery order (the "Step 5a" of the project plan; Ground Operations Releases 1 and 2 follow 5a-5):

| Step | Content (sections of this document) |
|---|---|
| 5a-1 | Deterministic foundation: maths library, world and tile IDs, named random streams, determinism tests, save migration (Phase 1) |
| 5a-2 | Macro-geography and climate in a large test region, the coarse drainage pass (Phases 2–3) |
| 5a-3 | Streamed quadtree terrain, floating origin, worker generation, predictive loading, measured on the phone budget (Phase 4) |
| 5a-4 | Biomes: the first three or four families, with Blender art for each (Phase 3) |
| 5a-5 | Settlements and airfields with runway data, discovery states (Phase 5) |
| later | The backend pilot on Supabase (decision 5), opt-in, before multiplayer (Phase 7) |

## 1. Product vision

Sky Runner should offer a world that feels almost endless to explore. Players can fly in any direction and discover new continents, island chains, climates, biomes, mountain ranges, rivers, settlements, airfields, points of interest, and remote wilderness.

The design inspiration is Minecraft's sense of scale, procedural discovery, seed-based repeatability, and biome variety. The implementation should be adapted to a flight game rather than copying Minecraft's block/voxel model.

**Core principle:** Generate geography deterministically from a world seed and coordinates. Stream only the terrain and content near the aircraft. Persist player-created changes and shared online state separately from generated geography.

The world should feel continuous. Chunk boundaries, generation steps, and loading operations must never be visible to the player.

### Product goals

- Effectively unlimited exploration, with no visible map edge during normal play.
- Strong geographical variety and recognisable regional identities.
- Coherent transitions between biomes, climates, coastlines, rivers, and elevation zones.
- Fast traversal at aircraft speeds without visible terrain pop-in.
- Repeatable world generation: the same seed and generator version always produce the same baseline world.
- Persistent discoveries, player-owned locations, and world modifications.
- A useful offline single-player experience, with optional cloud synchronisation and shared online features.
- A content pipeline that supports both procedural generation and handcrafted destinations.

## 2. Recommended world model

### 2.1 Use a large procedural planet, not an infinite flat plane

For the long-term vision, use a large spherical world divided into deterministic geographic tiles. This gives the game a natural horizon, long-distance navigation, latitude-driven climates, and a coherent global map.

A cube-sphere or equivalent planetary tiling scheme is recommended for the global world grid. It avoids the severe distortion and singularities that appear at the poles of a simple latitude/longitude grid. Each face is subdivided into a quadtree of tiles, with neighbouring tiles sharing consistent edge data.

The world can be practically inexhaustible from a gameplay perspective even though the planet itself has a finite circumference. The planet should be large enough that ordinary play exposes only a small fraction of it.

**Implementation strategy:** Do not build the full planet system in the first milestone. First prove deterministic macro-geography and seamless streamed terrain in a limited test region. Then extend the coordinate and tile system to a complete planet.

### 2.2 Hierarchical world scales

Use multiple generation scales. The values below are initial design targets for prototyping, not final technical limits.

| Layer | Approximate scale | Generated content |
|---|---:|---|
| Planetary | Entire planet | Continents, oceans, tectonic structure, latitude, global climate bands |
| Macro-region | 500–2,000 km | Major mountain systems, climate zones, large river basins, ocean regions |
| Region | 50–250 km | Biome distribution, island groups, valleys, lakes, settlements and regional landmarks |
| Terrain tile | 8–16 km | Heightfield/mesh terrain, coastlines, local rivers, roads and vegetation zones |
| Detail tile | 1–2 km | Airfields, settlements, local terrain details, buildings and points of interest |
| Local objects | Metres to hundreds of metres | Trees, rocks, vehicles, fences, runway objects, wildlife and props |

The exact tile dimensions should be selected from profiling, aircraft speed, terrain complexity, and the time available for asynchronous generation.

### 2.3 World identity and deterministic generation

A world is identified by:

- `worldSeed`: stable seed defining its geography and procedural content.
- `generatorVersion`: version of the generation algorithms and data tables.
- `worldDefinitionVersion`: version of global rules, biome catalogue, and content definitions.
- `worldId`: persistent identity used for saves and optional cloud services.

Every generated item must derive its random values from stable coordinates and a named random stream. Do not rely on one global random-number sequence; adding a tree or a new decoration must not shift the placement of unrelated rivers, settlements, airfields, or missions.

Conceptually:

```js
const random = createDeterministicRandom(
  worldSeed,
  generatorVersion,
  tileId,
  "vegetation"
);
```

Use separate deterministic streams for terrain, climate, rivers, vegetation, settlements, airfields, wildlife, landmarks, and ambient encounters.

**Compatibility rule:** A world generated with an older `generatorVersion` must remain reproducible. Do not silently change the algorithm for an existing saved world. Introduce a new world-generation version for major changes and keep old versions loadable, or provide an explicit world migration path.

## 3. Procedural geology and macro-geography

A convincing world should be generated from large-scale geography first, then progressively refined.

### 3.1 Generation order

1. Generate planetary elevation and ocean/land distribution.
2. Establish continental plates, ridges, basins, volcanic arcs, and broad mountain systems.
3. Generate macro elevation and erosion-like terrain structure.
4. Determine latitude, elevation, prevailing wind patterns, ocean influence, and broad climate.
5. Calculate temperature, precipitation, humidity, and aridity fields.
6. Classify biome regions and blend transitions.
7. Generate watersheds, rivers, lakes, wetlands, reefs, and coastlines.
8. Place regional features such as forests, deserts, settlements, roads, ports, and airstrips.
9. Add local geometry, vegetation, buildings, wildlife, and points of interest as tiles approach the player.

This order prevents disconnected systems. For example, rivers should follow drainage and elevation, settlements should favour plausible terrain and water access, and airstrips should be placed where terrain and local demand make sense.

### 3.2 Noise and terrain functions

Use several classes of deterministic fields rather than one noise function for everything:

- Low-frequency fields for continents, basins, and broad landmass shapes.
- Mid-frequency fields for mountain ranges, ridges, valleys, and island shapes.
- High-frequency fields for local terrain variation, cliffs, erosion detail, and ground texture.
- Domain-warped fields for natural-looking coastlines and biome boundaries.
- Hydrology-aware functions for river paths and drainage.

Noise is a building block, not a complete geography system. Avoid the appearance of evenly distributed random blobs. Add tectonic structure, drainage, coast formation, elevation constraints, and biome-specific rules.

### 3.3 Islands and archipelagos

Retain the existing island-generation capability, but make islands one possible landform among many. Generate island groups through geological and tectonic patterns:

- Volcanic island arcs.
- Coral atolls and reef systems.
- Continental shelf islands.
- Glacial islands and fjords.
- River deltas and wetlands.
- Coastal archipelagos.
- Isolated oceanic islands.

Island size, spacing, elevation, vegetation, beaches, and airfield suitability should depend on their geological and climatic context.

## 4. Biome system

Biomes should emerge from climate and geography rather than being selected randomly per tile. The same climate rules should create large coherent regions and believable transitions.

### 4.1 Climate inputs

At minimum, biome selection should use:

- Latitude or equivalent planetary position.
- Elevation.
- Distance from ocean and prevailing wind direction.
- Temperature field.
- Precipitation field.
- Humidity/aridity.
- Rain-shadow effects behind mountain ranges.
- Seasonal variation, where supported.

Use temperature and moisture as primary biome axes, then apply elevation, coast, and local geography modifiers.

### 4.2 Initial biome catalogue

Start with a broad catalogue and add variants only when they materially change the landscape or gameplay.

| Biome family | Example variants | Gameplay opportunities |
|---|---|---|
| Tropical | Rainforest, monsoon forest, mangrove, tropical savanna | Remote settlements, river routes, rescue, tourism |
| Temperate | Deciduous forest, mixed forest, grassland, coastal woodland | Regional cargo, passenger routes, farming communities |
| Boreal | Taiga, cold forest, peatland | Long-distance supply, winter operations |
| Polar/alpine | Tundra, snowfields, glaciers, alpine peaks | Ski-plane operations, extreme-weather expeditions |
| Arid | Desert, semi-arid scrub, rocky badlands | Remote outposts, endurance flights, resource transport |
| Mediterranean | Dry woodland, scrub, coastal hills | Tourism, regional passenger routes, seasonal demand |
| Mountain | Cloud forest, alpine meadow, rocky highlands | Difficult approaches, rescue, mountain settlements |
| Wetlands | Marsh, floodplain, delta, mangrove | Water access, wildlife, environmental missions |
| Coastal/oceanic | Coral reef, rocky coast, fjord, island chain | Seaplanes, shipping, fishing and island logistics |
| Volcanic | Lava fields, volcanic slopes, geothermal terrain | Exploration, hazards, rare destinations |

### 4.3 Biome transitions

Do not abruptly switch from jungle to snow at a tile boundary. Blend biome weights across transition zones and use elevation, moisture, and local geography to determine vegetation and surface materials.

A biome should control more than textures. It should influence:

- Terrain shape and erosion characteristics.
- Vegetation species, density, height, and colour.
- Ground cover and surface materials.
- Weather likelihood and local wind effects.
- Wildlife and ambient sound.
- Settlement styles and building materials.
- Available resources and local economic demand.
- Mission categories and hazards.
- Airstrip surface types and maintenance needs.

### 4.4 Regional identity

Biome alone is not enough to make an area memorable. Each macro-region should have a generated identity derived from its climate, geology, resources, settlement pattern, and landmarks.

Examples include a volcanic island chain, a broad northern taiga, a remote mountain plateau, a monsoon delta, or a chain of coral atolls. Region names should be deterministic and should not rely on a remote server being available.

## 5. Terrain streaming and level of detail

The game must generate only the world that is relevant to the aircraft and camera.

### 5.1 Quadtree terrain tiles

Use an adaptive quadtree or equivalent multiresolution terrain structure. Large tiles represent distant terrain; nearby tiles split into smaller, more detailed tiles. Neighbouring tiles must stitch without cracks or visible resolution steps.

The terrain system should support:

- Distance- and screen-space-error-based LOD.
- Camera-altitude-aware detail selection.
- Smooth LOD transitions and edge stitching.
- Height and normal sampling shared across adjacent tiles.
- Asynchronous generation and cancellation of obsolete work.
- Reuse of geometry buffers and GPU resources.
- Frustum culling and horizon culling.
- Per-biome material selection and blending.

### 5.2 Aircraft-speed-aware streaming

Aircraft can cover large distances quickly. The streaming system must predict where the player is heading and prepare terrain ahead of the aircraft.

Prioritise work in this order:

1. Current aircraft surroundings and immediate landing area.
2. Terrain ahead along the current heading and expected flight path.
3. Visible horizon and nearby coastline.
4. Nearby points of interest and airfields.
5. Terrain behind the aircraft and less visible distant detail.

Use aircraft speed, heading, altitude, camera direction, and available processing budget to adjust prefetch distance. Cancel work for tiles that are no longer relevant.

### 5.3 Floating origin and precision

A large planetary world cannot rely on ever-growing JavaScript world coordinates being passed directly to GPU transforms. Use a floating-origin or local-origin system: keep the aircraft and nearby scene close to the origin and represent global position through stable planetary/tile coordinates plus local offsets.

This avoids loss of precision in rendering, physics, and collision detection at great distances. Physics should operate in a stable local frame; global coordinates should be used for navigation, world identity, saves, and region lookup.

### 5.4 Separate terrain from local props

Terrain tiles should not contain every tree, rock, building, or vehicle as permanently embedded geometry. Generate and stream local props through separate systems so each can have its own LOD, instancing, visibility, and memory budget.

Use instanced meshes for repeated vegetation and rocks. Near the player, selectively replace instances with higher-detail assets. Distant regions should use broad colour/material patterns and silhouettes rather than millions of individual objects.

## 6. Rivers, coastlines, water and weather

The landscape should be geographically coherent and support the flying experience.

### Rivers and lakes

- Generate drainage from elevation and watershed fields.
- Keep river flow direction consistent.
- Connect tributaries and lakes plausibly.
- Use river width and valley scale based on drainage area.
- Allow river deltas, floodplains, wetlands, waterfalls, and rapids.
- Use rivers as navigation landmarks and potential emergency landing corridors where appropriate.

### Oceans and coastlines

- Generate coastline from the planetary land/ocean mask.
- Derive beaches, cliffs, reefs, shelves, and mangroves from geology and wave exposure.
- Keep underwater terrain and shallow-water colour consistent with coast shape.
- Use regional sea states and wind to influence waves and seaplane operations.

### Weather and climate

Weather should be generated from regional climate and time, not simply selected independently for each chunk. Weather systems should move across neighbouring regions and interact with terrain.

Initial systems:

- Regional wind fields and gusts.
- Cloud layers and visibility.
- Rain bands and thunderstorms.
- Orographic effects near mountains.
- Fog in valleys and coastal areas.
- Snow and icing conditions in cold regions, if aircraft systems support them.
- Seasonal rainfall and vegetation changes as a later feature.

Keep the global weather simulation lightweight. Detailed weather should be calculated for the player’s current region and nearby forecast area; distant regions can use simplified summaries.

## 7. Procedural settlements, airfields and points of interest

A huge world must not be empty. It needs a controlled density of meaningful destinations.

### 7.1 Settlement placement

Settlement placement should use suitability rules such as:

- Fresh-water access.
- Terrain slope and elevation.
- Climate and biome.
- Coastline, river, harbour, or lake access.
- Nearby resources.
- Distance from existing settlements.
- Regional population density.

Generate settlement tiers: isolated homesteads, remote villages, fishing communities, mining or research outposts, regional towns, resorts, ports, and larger transport hubs.

### 7.2 Airfield placement

Airfields should be generated from terrain suitability and settlement demand, not randomly scattered at uniform intervals.

Evaluate:

- Runway slope, length, width, and orientation.
- Surface type and drainage.
- Approach/departure obstacles.
- Elevation and local wind.
- Distance to settlements and other airfields.
- Regional mission and logistics demand.
- Available flat land and environmental constraints.

Generated airfields must be validated against aircraft performance and safety rules. Some locations should be intentionally challenging, but should remain possible to discover and evaluate before landing.

### 7.3 Handcrafted landmarks in a procedural world

Procedural generation should provide scale; authored content should provide memorable destinations.

Reserve deterministic anchor locations for curated content:

- Signature airports and settlements.
- Story locations and expedition destinations.
- Major landmarks and natural wonders.
- Special rescue locations.
- Historic wrecks, ruins, caves, and research stations.
- Tutorial and progression areas.

A handcrafted location should be attached to a stable world coordinate or region anchor so it remains in the same place for every player in that world.

## 8. Exploration and world discovery

Integrate the procedural world with the exploration map planned in the Ground Operations addendum.

Maintain separate player discovery states:

- **Unknown:** not yet meaningfully observed.
- **Sighted:** visible from an aircraft or discovered through a clue.
- **Charted:** surveyed sufficiently to reveal useful terrain, hazards, and navigation information.
- **Visited:** the player has landed or completed a meaningful visit.

Discovery should be stored as compact region/tile identifiers and player progress, not copies of terrain geometry.

Discovery can be triggered by:

- Flying within visibility or survey range.
- Passing over a region at an appropriate altitude.
- Performing dedicated survey missions.
- Landing at an airfield or settlement.
- Purchasing local charts or receiving expedition clues.
- Discovering landmarks, radio beacons, or shipping routes.

Show uncertain silhouettes and hints in unexplored areas so the map creates curiosity without revealing everything. The player’s visited map should gradually become a personal aviation atlas.

## 9. Missions and economy in a procedural world

Mission generation must use the generated geography, biome, settlements, airfields, weather, local resources, and player progression.

Examples:

- Deliver medicine to a remote settlement in a mountain region.
- Transport fish from a coastal fishing village to a regional market.
- Supply fuel and building materials to a new outpost.
- Search a rainforest river basin for a missing expedition.
- Survey an island chain and chart suitable landing areas.
- Carry tourists over a volcanic region.
- Deliver emergency supplies after storms isolate a community.
- Ferry a specialist aircraft between remote bases.

Mission generation must always respect the difficulty and qualification gates in the Ground Operations addendum. A procedurally generated destination must not bypass aircraft, licence, payload, weather, or difficulty requirements.

The regional economy should be generated from settlement size, resources, transport connectivity, and biome. Use local supply and demand to create believable cargo and passenger opportunities.

Do not simulate every settlement continuously. Store compact economic state and update it lazily when a player enters a region, opens its mission board, or interacts with a business. Use deterministic catch-up calculations based on elapsed game time and stored state.

## 10. Persistent world changes

Generated terrain is immutable baseline data. Player changes are stored as a separate overlay.

Examples of persistent changes:

- Discovered and charted locations.
- Purchased or leased airstrips.
- Runway and facility upgrades.
- Player-created bases and route networks.
- Repaired or damaged facilities.
- Story and world-event outcomes.
- Player-placed objects, if building is introduced later.
- Shared events and ownership for online play.

Use a compact change record keyed by world ID, tile/region ID, and object ID. Avoid saving the full generated scene.

When a tile is loaded, the client combines:

1. Deterministic generated baseline.
2. Hand-authored content anchored to that tile.
3. Player-specific save overlay.
4. Shared server-authoritative overlay, if online.

This makes world generation inexpensive to reproduce while preserving the player's meaningful changes.

## 11. Oracle Cloud Free Tier: recommended role

An existing Oracle Cloud Free Tier VM can be valuable for Sky Runner. It should initially host the online services and persistent state around the game, not act as the real-time terrain renderer or generate every terrain tile for every player.

Oracle's published Always Free allowance currently lists OCI Ampere A1 compute equivalent to **2 OCPUs and 12 GB RAM** for Always Free tenancies, with **200 GB total block-volume storage** (boot and attached volumes combined) and **10 TB/month outbound data transfer**. Oracle notes that Always Free resources are intended for small-scale applications and proof-of-concept work. The user's actual instance shape, region, account status, and remaining tenancy quotas must be checked in the OCI Console before deployment.

Official references:

- [Oracle Always Free resources](https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm)
- [Oracle Free Tier overview](https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier.htm)
- [Oracle Free Tier FAQ](https://www.oracle.com/cloud/free/faq/)

### 11.1 Good workloads for the Oracle VM

Use the VM for:

- Player accounts and authentication integration.
- Cloud save backup and synchronisation.
- World manifests: seed, generator version, and world configuration.
- Player exploration state synchronisation.
- Airstrip ownership, leases, upgrades, and operating finances.
- Mission board state and server-validated mission rewards.
- Regional economy snapshots and lazy catch-up calculations.
- Leaderboards, challenges, daily/weekly events, and basic analytics.
- Lightweight WebSocket presence or a small co-op prototype in a later phase.
- Development, test, and staging environments.

These services need persistent data and coordination, but do not require the server to stream every tree, rock, hill, or terrain mesh.

### 11.2 What should remain on the game client

The game client should generate locally:

- Deterministic terrain from world seed and tile coordinates.
- Biome blends and terrain materials.
- Local vegetation and rocks.
- Most ambient wildlife and cosmetic traffic.
- Terrain LOD and mesh generation.
- Local collision and flight simulation.
- Nearby visual effects and weather presentation.

The server should provide world identity, compact metadata, player/shared changes, and authoritative economic transactions. This keeps bandwidth and compute use low and preserves offline play.

### 11.3 Suggested first deployment

For a typical Ampere A1 Free Tier VM, begin with a small ARM64 Docker Compose deployment:

| Service | Purpose | Initial approach |
|---|---|---|
| Caddy or Nginx | HTTPS reverse proxy and TLS | One lightweight container |
| Node.js/TypeScript API | Game backend and validation | Fastify or equivalent lightweight framework |
| PostgreSQL | Player, world, mission, and economy state | One database container with conservative memory limits |
| Background worker | Scheduled cleanup and lazy world/economy tasks | Run as a small separate process or within the API initially |
| OCI Object Storage | Backups and selected static data | Use only within current free quotas; avoid serving large terrain assets directly from the VM |

PostGIS is optional. Add it only if spatial queries, regional bounding boxes, and geography operations justify it. A simpler tile-coordinate schema in PostgreSQL may be enough initially.

Do not add Redis, Kubernetes, a service mesh, or multiple microservices at the start. They increase operational complexity and consume resources without helping the first playable online features.

Use ARM64-compatible container images and verify every native dependency on the actual VM architecture.

### 11.4 Suggested backend data model

Initial tables or equivalent data collections:

- `worlds`: world ID, seed, generator version, definition version, creation metadata.
- `players`: account identity and player profile.
- `player_saves`: versioned save payload or normalised player progression.
- `player_discovery`: player ID, world ID, tile/region ID, discovery state, timestamp.
- `airstrips`: stable generated airstrip ID, world ID, tile ID, generated attributes.
- `airstrip_ownership`: owner, lease/purchase terms, acquisition time.
- `airstrip_facilities`: facility level, condition, operating mode, upgrade state.
- `economy_ledger`: transaction ID, player/airstrip ID, type, amount, game time, metadata.
- `missions`: mission instance, template, destination, requirements, expiry, state.
- `mission_events`: acceptance, progress, completion, cancellation, and reward records.
- `world_overrides`: persistent changes to generated baseline content.

Index all records by world, player, and tile/region identifiers. Keep large terrain meshes and generated prop lists out of the database.

### 11.5 Suggested API boundaries

Example API groups (final route names can follow the repository's conventions):

- `GET /api/worlds/{worldId}/manifest`
- `GET /api/worlds/{worldId}/regions/{regionId}/state`
- `GET /api/players/{playerId}/discovery`
- `POST /api/players/{playerId}/discovery/sync`
- `GET /api/players/{playerId}/airstrips`
- `POST /api/airstrips/{airstripId}/purchase`
- `POST /api/airstrips/{airstripId}/upgrade`
- `GET /api/airstrips/{airstripId}/financials`
- `GET /api/missions/available`
- `POST /api/missions/{missionId}/accept`
- `POST /api/missions/{missionId}/complete`
- `POST /api/players/{playerId}/save/sync`

The server must validate purchases, balances, mission prerequisites, rewards, and airstrip ownership. Never trust a client-provided credit balance, ownership flag, or mission reward amount.

### 11.6 Offline-first and cloud synchronisation

The current PWA/offline capability should remain a first-class feature.

- Local single-player saves remain available when offline.
- Store local saves and discovery progress in IndexedDB or the existing persistence layer.
- When online, synchronise versioned save changes with the backend.
- Use operation IDs and idempotent API requests so retries do not duplicate purchases or mission rewards.
- Resolve conflicts explicitly. For shared ownership and economy, the server is authoritative. For personal offline discovery, merge monotonic discovery states where safe.
- Do not require an account or network connection to explore a locally generated single-player world.

### 11.7 What not to put on a small free VM

Do not use the Free Tier VM to:

- Generate and transmit all terrain geometry to clients.
- Store every procedural tree, rock, or terrain vertex.
- Continuously simulate every region, settlement, animal, aircraft, and economic transaction in the planet.
- Host a large real-time multiplayer simulation with high-frequency authoritative physics.
- Serve large, frequently downloaded asset packages directly from the API process.

For multiplayer, begin with presence, lobby, and small co-op experiments. Keep the existing deterministic client flight simulation. If the game later needs large shared sessions, authoritative physics, or high concurrency, move those workloads to scalable paid infrastructure or dedicated game-server hosting.

### 11.8 Security, reliability, and cost controls

- Expose only required public ports, normally HTTPS and a restricted SSH path.
- Do not expose PostgreSQL directly to the public internet.
- Use TLS, strong secrets, token expiry, input validation, rate limiting, and authenticated administration.
- Keep database credentials and signing keys out of the repository and client bundle.
- Use automated database backups and periodically test restore procedures.
- Keep a copy of important backups outside the VM's boot volume.
- Pin container image versions and update deliberately.
- Monitor CPU, memory, disk, database size, logs, and outbound transfer.
- Confirm resources are marked Always Free-eligible in the OCI Console; check home-region restrictions and tenancy quotas.
- Avoid provisioning services or storage outside the Always Free allowance unless willing to pay.
- Treat the free VM as development/staging or an early closed-beta backend, not as a guaranteed production SLA.

## 12. Performance and scalability targets

The exact values must be established through testing on supported devices. Set explicit budgets before expanding the world.

Required measurements:

- Terrain generation time per tile and by LOD.
- Number of queued and active tile jobs.
- CPU and GPU frame time at low, medium, and high altitude.
- Peak and steady-state memory usage.
- Geometry and texture memory per streamed region.
- Pop-in distance at the fastest supported aircraft speed.
- Time from region entry to useful terrain visibility.
- Cancellation and reuse rates for streamed tiles.
- Network bytes per session and per synchronisation.
- Backend CPU, memory, database size, and request latency.

Test at least:

- Low-end mobile hardware.
- Mid-range mobile hardware.
- High-end desktop hardware.
- Fast aircraft flight over complex mountain/coastal terrain.
- Rapid heading changes and low-altitude flight.
- Long sessions with continuous exploration.
- Offline play followed by reconnect and save synchronisation.

Performance optimisation should focus on sustained frame rate, memory, battery, thermal behaviour, and predictable streaming rather than peak benchmark scores.

## 13. Implementation roadmap

### Phase 1 — Deterministic world-coordinate foundation

- Define stable world IDs, seeds, generator versions, and tile coordinates.
- Separate random streams by generation system.
- Add deterministic test fixtures for known coordinates.
- Ensure neighbouring terrain tiles share border samples and do not crack.
- Keep old saved worlds compatible.

**Exit criteria:** The same seed and coordinates produce identical baseline results across repeated sessions and supported clients.

### Phase 2 — Macro-geography prototype

- Generate a large test planet/region with continents, oceans, mountain systems, islands, and broad elevation.
- Add coherent coastlines and basic drainage.
- Visualise the world from high altitude and in the world map.
- Validate that the distribution creates interesting flight destinations.

**Exit criteria:** A large area has coherent, varied geography without obvious repeated noise patterns.

### Phase 3 — Biomes and climate

- Add temperature and precipitation fields.
- Add latitude, elevation, ocean influence, and rain shadow.
- Implement the initial biome catalogue and blended transitions.
- Bind vegetation, materials, weather tendency, wildlife, and settlement styles to biome rules.

**Exit criteria:** Long flights show coherent climate regions and believable biome transitions.

### Phase 4 — Streamed terrain and floating origin

- Implement quadtree or equivalent terrain LOD.
- Add aircraft-speed-aware predictive streaming.
- Add tile job prioritisation, cancellation, caching, and memory budgets.
- Implement floating origin/local coordinates.
- Add separate prop and vegetation instancing systems.

**Exit criteria:** The player can fly continuously over a large world without visible tile seams, severe pop-in, coordinate jitter, or unbounded memory growth.

### Phase 5 — Settlements, airfields, and discovery

- Generate settlements and points of interest using suitability rules.
- Generate and validate airfields against terrain and aircraft constraints.
- Add authored regional landmarks.
- Integrate the four discovery states with the exploration map.

**Exit criteria:** Exploration reveals useful, varied destinations and the world is not empty between major landmarks.

### Phase 6 — Missions, economy, and player changes

- Generate contracts from regional demand and world conditions.
- Integrate mission difficulty and licence gates.
- Add compact persistence overlays for discovered and modified locations.
- Integrate airstrip ownership, development, operating costs, and fast travel.

**Exit criteria:** Players can build a persistent aviation network across generated regions without storing the generated world geometry.

### Phase 7 — Oracle Cloud backend pilot

- Inspect the actual OCI instance shape, architecture, home region, quotas, storage, and network configuration.
- Deploy ARM64-compatible API and PostgreSQL services using Docker Compose.
- Implement world manifest, cloud save, discovery sync, airstrip ownership, and server-validated transactions.
- Add backup, monitoring, HTTPS, and security controls.
- Test offline-to-online conflict handling.

**Exit criteria:** A closed test group can synchronise saves and persistent world changes reliably while the game remains playable offline.

### Phase 8 — Shared-world experiments and content expansion

- Add online presence and co-op lobbies.
- Prototype shared expeditions and community events.
- Add more biome variants, regional content packs, and handcrafted destinations.
- Evaluate whether the Oracle VM remains adequate or whether backend workloads need to move to scalable hosting.

**Exit criteria:** Multiplayer experiments do not compromise single-player performance, world determinism, or data integrity.

## 14. Key architecture decisions

| Decision | Recommendation | Reason |
|---|---|---|
| World shape | Large spherical planet | Natural horizon, global climate, coherent navigation |
| Global tile grid | Cube-sphere/quadtree or equivalent | Predictable planetary tiling without polar singularities |
| Terrain representation | Heightfield and procedural meshes | Better fit than voxels for aerial landscapes |
| World generation | Deterministic client-side generation | Low bandwidth and offline support |
| Biome generation | Climate and geography driven | Large coherent regions and natural transitions |
| Terrain streaming | Adaptive quadtree LOD | Detail follows aircraft altitude and distance |
| Large-coordinate handling | Floating origin plus global tile coordinates | Stable physics and rendering over long distances |
| Persistent changes | Compact overlay on generated baseline | Avoid storing entire procedural scenes |
| Backend | Optional online services | Saves, ownership, economy, shared events |
| Oracle Free Tier | Early backend/dev/staging pilot | Useful low-cost foundation, but limited production capacity |

## 15. Risks and mitigations

| Risk | Mitigation |
|---|---|
| Procedural world looks repetitive | Use geology, drainage, climate, authored landmarks, and regional composition—not noise alone |
| Huge world is empty | Control destination density; generate settlements, airfields, routes, missions, and points of interest |
| Tile seams or LOD cracks | Shared sampling rules, edge stitching, automated boundary tests |
| Pop-in at aircraft speeds | Predictive streaming and prioritisation by flight path |
| Coordinate precision degrades | Floating origin and local physics frames |
| Generator updates break old saves | Versioned generators and deterministic compatibility tests |
| Too much state stored in cloud | Persist compact changes, not terrain meshes or generated props |
| Offline and online saves conflict | Versioned, idempotent operations and server-authoritative shared state |
| Free server becomes overloaded | Keep generation on clients, avoid continuous global simulation, monitor and scale when needed |
| Free-tier resources incur unexpected charges | Verify Always Free labels and quotas; avoid paid resources without explicit budget approval |

## 16. Definition of success

The world-scale system is successful when:

1. Players can fly for extended periods and continually discover new, coherent geography.
2. Major climate and biome regions are recognisable from the air.
3. Terrain, coastlines, rivers, and neighbouring tiles join seamlessly.
4. The world can be revisited and generated identically from the same seed and generator version.
5. The client streams terrain at aircraft speed without runaway memory consumption.
6. Exploration reveals useful information without making the world map feel fully known from the start.
7. Procedural settlements and airfields create meaningful mission and business opportunities.
8. Player-owned airstrips and other changes persist as compact overlays.
9. The game remains playable offline.
10. Oracle Cloud can synchronise persistent online state without being responsible for rendering or generating the whole world.

---

## Final recommendation

Build the world as a deterministic, climate-driven procedural planet with adaptive terrain streaming. Keep terrain generation and flight simulation on the client. Use Oracle Cloud as a small online-services backend for persistent saves, exploration synchronisation, airstrip ownership, economy, and later lightweight multiplayer coordination.

Do not attempt to generate the entire planet in advance, store every generated object, or simulate every region continuously. Generate only what is needed, derive the baseline world from the seed, and persist only the differences that matter.

This is the most practical way to give Sky Runner the feeling of Minecraft-scale discovery while preserving the performance, offline capability, and flight-focused experience of the existing game.
