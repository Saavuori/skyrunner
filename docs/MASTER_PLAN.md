# Sky Runner 2.0 --- Product Vision & Development Plan

**Status:** Vision and strategic proposal\
**Project:**
[Saavuori/skyrunner](https://github.com/Saavuori/skyrunner)\
**Purpose:** Shared product direction and a practical foundation for
game design, engineering planning, and future GitHub issues.

------------------------------------------------------------------------

## 1. Executive summary

Sky Runner should evolve from a compact browser-based flying game into a
distinctive **bush-flying adventure**: an accessible mobile-first game
built around the joy of flying, exploring a beautiful world, discovering
remote locations, and building an aviation career.

The ambition is not to become a conventional flight simulator or a
generic open-world game. Its identity should come from combining:

-   Satisfying, approachable aircraft handling.
-   A beautiful, explorable archipelago.
-   Remote bush aviation and meaningful landing challenges.
-   Aircraft ownership, customisation, and progression.
-   Missions that emerge naturally from the world.
-   Optional social and multiplayer experiences.

**Positioning:**\
*Sky Runner --- The world is your runway.*

**Player promise:** Explore. Fly. Discover. Build your aviation empire.

The existing project is a valuable foundation. Its flight model,
procedural islands, aircraft upgrades, cargo loop, weather, navigation
aids, replay functionality, and mobile controls should be understood and
preserved where they remain fit for purpose. The vision is an evolution,
not a rejection of what already works.

> This document is a product vision and proposed development plan, not a
> completed technical audit. All existing capabilities, implementation
> details, performance assumptions, and migration costs must be
> validated against the current repository and target devices before
> implementation commitments are made.

------------------------------------------------------------------------

## 2. Product principles

Use these principles to guide prioritisation and resolve design
trade-offs.

1.  **Flying must feel good first.** Every other system depends on the
    core flight experience being enjoyable.
2.  **The world must reward curiosity.** Players should find interesting
    things by looking around, not only by following markers.
3.  **Accessibility and depth should coexist.** Arcade, Pilot, and
    Simulation control profiles should serve different player
    expectations.
4.  **Progression should create new experiences.** New aircraft,
    equipment, locations, and capabilities should unlock different ways
    to play---not just bigger numbers.
5.  **The world should feel alive.** Weather, wildlife, settlements,
    boats, aircraft, and player activity should make flights feel
    different.
6.  **Single-player must stand on its own.** Multiplayer should enrich
    the game, never be required to enjoy it.
7.  **Mobile is a first-class platform.** Controls, performance,
    readability, battery use, and thermal behaviour must be designed for
    phones and tablets.
8.  **Build for years of content.** Data-driven systems and modular
    architecture should make new regions, aircraft, missions, and events
    inexpensive to add.
9.  **Protect the game's identity.** Keep the charm of small-aircraft
    exploration and remote aviation at the centre.

------------------------------------------------------------------------

## 3. Product pillars

### 3.1 A living world

Create a large archipelago made from procedural geography and carefully
authored destinations. The player should encounter distinct island
silhouettes, coastlines, settlements, airstrips, landmarks, and
environmental conditions.

### 3.2 Authentic, accessible flying

Retain the satisfying character of the current flight model while
improving aircraft differentiation, camera behaviour, sound, weather
interaction, and optional simulation depth.

### 3.3 An aviation career

Give players a long-term reason to fly: start as an independent pilot,
grow an operation, acquire aircraft, establish routes, build facilities,
and take on increasingly complex contracts.

### 3.4 Adventure and discovery

Make exploration a core activity through hidden airstrips, remote
settlements, rescue situations, expeditions, photography, and
environmental storytelling.

### 3.5 A social aviation world

Over time, let players fly together, share challenges, establish
aviation companies, and participate in community events. Keep this
optional.

------------------------------------------------------------------------

## 4. The world

### 4.1 Regional structure

Develop the world as distinct regions with their own geography, weather,
infrastructure, visual identity, and gameplay.

  -----------------------------------------------------------------------
  Region                  Identity                Gameplay focus
  ----------------------- ----------------------- -----------------------
  Coral Islands           Turquoise lagoons,      Beginner island
                          reefs, beaches, fishing hopping, cargo,
                          villages                short-field landings

  Volcanic Frontier       Steep mountains,        Mountain flying,
                          volcanic terrain,       precision approaches,
                          cliffs                  challenging winds

  Emerald Wilderness      Rainforest, rivers,     Exploration, river
                          waterfalls, remote      routes, rescue, remote
                          communities             strips

  Storm Belt              Exposed coastlines and  Weather planning,
                          severe weather          diversions, emergency
                                                  operations

  Bluewater Coast         Resorts, harbours,      Passenger transport,
                          larger airports and     tourism, commercial
                          seaplane bases          aviation

  Lost Archipelago        Remote islands,         Endgame exploration,
                          abandoned facilities    expeditions, rare
                          and hidden locations    discoveries
  -----------------------------------------------------------------------

Regions should be unlocked through exploration, career progression,
aircraft capability, or mission chains. Avoid making every region feel
like a simple difficulty tier.

### 4.2 World-generation approach

Use a hybrid model:

-   Procedural generation for large-scale geography and variation.
-   Authored landmarks and destinations for memorable places.
-   Data-driven placement of runways, settlements, harbours, vegetation,
    and points of interest.
-   Deterministic seeds where useful for reproducibility, sharing, and
    debugging.
-   Rules that make geography and infrastructure plausible: runway
    gradients, approach clearance, settlement access, coastal
    conditions, and terrain constraints.

A generated island should have an identity, not merely a different
random shape.

### 4.3 Discovery and exploration

Not every airstrip or point of interest should be visible from the
beginning.

Players should be able to:

-   Spot and investigate uncharted landing areas.
-   Survey an approach before attempting to land.
-   Discover abandoned outposts and old aircraft.
-   Find hidden lagoons, caves, wrecks, and viewpoints.
-   Map hazards, runway surfaces, fuel availability, and landmarks.
-   Turn suitable discoveries into new bases or mission locations.

The player's map should gradually become a personal aviation atlas.

### 4.4 Living-world details

Prioritise environmental details that make low-altitude flying
rewarding:

-   Birds and flocks that react to aircraft.
-   Marine life visible from the air.
-   Fishing boats, ferries, cargo ships, and other traffic.
-   Village lights, smoke, and activity.
-   Moving cloud shadows and changing coastal conditions.
-   Waterfalls, rivers, waves, and vegetation movement.
-   NPC aircraft and airport activity.

These systems should be performance-aware and use distance-based
simulation and rendering.

------------------------------------------------------------------------

## 5. Aircraft and aviation systems

### 5.1 Aircraft categories

Build an expandable aircraft framework rather than treating aircraft as
cosmetic variants.

  -----------------------------------------------------------------------
  Category                            Gameplay role
  ----------------------------------- -----------------------------------
  Light bush aircraft                 Starting aircraft, short strips,
                                      low operating costs

  Heavy bush aircraft                 Large loads, rough strips, remote
                                      operations

  Seaplanes                           Water take-offs, lagoons, floating
                                      docks

  Utility turboprops                  Regional passenger and cargo
                                      transport

  Twin-engine aircraft                Higher capacity and advanced
                                      operations

  Helicopters                         Vertical access, rescue, precision
                                      operations
  -----------------------------------------------------------------------

Aircraft should be introduced based on the quality of their gameplay and
handling, not simply the size of the roster.

### 5.2 Aircraft configuration

Support meaningful configurations:

-   Engine and propeller variants.
-   Landing gear, tundra tyres, floats, amphibious gear, and skis where
    appropriate.
-   Cargo and passenger layouts.
-   Seats, cabin equipment, and optional cargo pods.
-   Paint schemes, decals, and registration.
-   Interior equipment and avionics.

Configurations must affect handling, performance, payload, maintenance,
and operating costs where appropriate.

### 5.3 Aircraft identity and ownership

Give each owned aircraft a history:

-   Name and registration.
-   Flight hours and landing count.
-   Maintenance condition.
-   Best landing and notable flights.
-   Distance travelled.
-   Configuration and livery.
-   Personal notes or milestones.

The player's first aircraft should remain meaningful even after they own
more capable aircraft.

### 5.4 Aircraft systems and maintenance

Introduce depth progressively and make it configurable:

-   Fuel consumption and reserves.
-   Engine temperature and oil pressure.
-   Electrical and hydraulic systems.
-   Propeller and engine behaviour.
-   Wear, maintenance, and repair.
-   Damage and optional system failures.
-   Aircraft-specific performance and limitations.

Avoid forcing complex systems on casual players. Simulation settings
should control the level of detail.

------------------------------------------------------------------------

## 6. Gameplay and progression

### 6.1 Mission categories

Build a mission framework that supports authored stories, repeatable
contracts, and dynamic world events.

  -----------------------------------------------------------------------
  Category                            Example activities
  ----------------------------------- -----------------------------------
  Commercial aviation                 Cargo, mail, passengers, food,
                                      fuel, equipment

  Search and rescue                   Locate missing boats, find stranded
                                      people, evacuate casualties

  Exploration                         Discover islands, map locations,
                                      photograph landmarks

  Emergency operations                Deliver medicine, respond to
                                      damaged runways, divert in bad
                                      weather

  Pilot challenges                    Short-field take-offs, precision
                                      landings, crosswind challenges

  Tourism                             Scenic flights, resort transfers,
                                      VIP transport
  -----------------------------------------------------------------------

### 6.2 Dynamic world events

Missions should sometimes arise from the state of the world rather than
only from a static mission board.

Examples:

-   A storm damages an island runway and a settlement needs supplies.
-   A vessel is reported missing and a search area becomes available.
-   A remote community needs fuel or construction equipment.
-   A new settlement creates demand for regular cargo flights.
-   A temporary weather window makes a difficult expedition possible.

Events should have clear player choices and consequences without
creating punitive chores.

### 6.3 Career progression

A possible career arc:

1.  Independent bush pilot.
2.  Licensed regional pilot.
3.  Cargo operator.
4.  Rescue and emergency pilot.
5.  Regional aviation operator.
6.  Aviation company owner.

Progression should unlock regions, aircraft, contracts, facilities, and
new types of operations.

### 6.4 Aviation company management

Allow players to:

-   Own multiple aircraft.
-   Hire AI pilots.
-   Establish and manage routes.
-   Build hangars and fuel facilities.
-   Maintain aircraft and manage operating costs.
-   Accept commercial contracts.
-   Expand into new regions.
-   Dispatch AI pilots on previously established routes.

Management should support the flying experience rather than replace it.
The player should always be able to take the controls.

------------------------------------------------------------------------

## 7. Flight model, weather, and simulation

### 7.1 Flight model goals

-   Preserve the existing flight model's character where it is
    successful.
-   Make the simulation independent of rendering frame rate.
-   Use a fixed physics timestep and smooth visual interpolation.
-   Ensure aircraft have genuinely different performance and handling.
-   Validate behaviour with repeatable test scenarios.
-   Provide accessible assistance without making the aircraft feel
    weightless or disconnected.

### 7.2 Weather and atmosphere

Develop a coherent weather system with:

-   Moving weather fronts.
-   Localised showers and thunderstorms.
-   Rain, fog, mist, and cloud layers.
-   Wind direction, gusts, and crosswinds.
-   Mountain turbulence, downdrafts, and wind shear.
-   Thermals where appropriate.
-   Tropical storms and changing ocean conditions.
-   Day/night, sunrise, sunset, and night lighting.

Weather should influence route selection, visibility, aircraft handling,
runway choice, and mission risk.

### 7.3 Flight planning

Make weather and navigation strategic gameplay:

-   Provide forecasts and route information.
-   Show fuel requirements and estimated reserves.
-   Let players compare shorter risky routes with longer safer routes.
-   Support diversions and emergency landing decisions.
-   Allow forecasts to change during a flight.
-   Provide appropriate assistance based on the selected control
    profile.

### 7.4 Control profiles

  -----------------------------------------------------------------------
  Profile                             Intended experience
  ----------------------------------- -----------------------------------
  Arcade                              Assisted controls, simplified
                                      systems, easy take-offs and
                                      landings

  Pilot                               Manual primary controls, flaps,
                                      trim, wind and crosswind management

  Simulation                          Advanced systems, detailed
                                      navigation, failures and more
                                      demanding handling
  -----------------------------------------------------------------------

Players should be able to customise sensitivity, dead zones, assistance,
and control layout.

------------------------------------------------------------------------

## 8. Visual direction, sound, and presentation

### 8.1 Visual identity

Target a premium, cinematic but approachable style:

-   Rich tropical colours and warm natural light.
-   Convincing atmospheric perspective and clouds.
-   Detailed aircraft with readable silhouettes.
-   Beautiful coastlines, water, reefs, and vegetation.
-   High-quality terrain and authored landmarks.
-   Strong visual clarity during approaches and landings.

The red high-wing bush aircraft should remain an important part of the
game's visual identity.

### 8.2 Priority visual improvements

  System     Target
  ---------- -----------------------------------------------------
  Ocean      Waves, foam, reflections, coastal interaction
  Terrain    Detailed beaches, cliffs, mountains, and vegetation
  Forests    Dense vegetation with scalable detail
  Aircraft   High-quality models, materials, animation
  Clouds     Layering, lighting, and dynamic shadows
  Lighting   Atmospheric scattering and day/night transitions
  Runways    Distinct asphalt, gravel, grass, and wear
  Effects    Rain on glass, spray, dust, smoke, and exhaust
  Camera     Smooth, context-aware cinematic views

Prioritise the low-altitude experience: trees, birds, water, runway
surfaces, shadows, and environmental motion should make flying close to
the ground especially rewarding.

### 8.3 Camera system

Provide:

-   Chase camera.
-   Cockpit camera.
-   Wing and nose cameras.
-   External orbit camera.
-   Landing camera.
-   Cinematic replay camera.
-   Free-look camera.

Camera movement should respond subtly to aircraft behaviour without
reducing player control or visibility.

### 8.4 Audio

Invest in professional, layered audio:

-   Aircraft-specific engine and propeller sounds.
-   Sound variation with RPM, throttle, speed, and camera position.
-   Wind and airframe vibration.
-   Landing gear, tyres, and surface-specific landing sounds.
-   Water spray, rain, and weather.
-   Airport ambience, wildlife, boats, and settlements.
-   Spatial audio where supported.

Audio is a core immersion system, not a final polish task.

------------------------------------------------------------------------

## 9. Mobile-first experience

Mobile must be treated as the primary product experience, not a desktop
interface scaled down.

### 9.1 Controls

Support:

-   Configurable virtual joystick.
-   Optional tilt controls.
-   Touch throttle and flight controls.
-   Customisable button positions.
-   Haptic feedback.
-   Controller and Bluetooth gamepad support.
-   Adjustable sensitivity and dead zones.
-   Optional automatic landing guidance.

### 9.2 Interface

-   Clear, readable cockpit and HUD.
-   Contextual controls that avoid clutter.
-   Fast access to map, missions, weather, and aircraft status.
-   Optional cockpit interaction.
-   Consistent visual language across menus and gameplay.
-   Safe-area and aspect-ratio support for modern devices.

### 9.3 Performance targets

Set targets through a representative device matrix rather than assuming
one configuration fits all.

Initial goals:

-   High-end devices: target 60 FPS or higher where supported.
-   Mainstream devices: stable 60 FPS target.
-   Older supported devices: stable 30 FPS target.
-   Fast initial launch and progressive asset loading.
-   Adaptive quality and reduced idle rendering.
-   Controlled memory use, battery consumption, and device temperature.

Measure sustained performance during long sessions, not only short
benchmark runs.

------------------------------------------------------------------------

## 10. Multiplayer and social features

Multiplayer is a later-stage investment. The single-player experience
should be complete and compelling first.

### Stage 1: Shared presence

-   Other players visible in the world.
-   Shared airports and activity.
-   Player names and liveries.
-   Friends and presence.

### Stage 2: Cooperative flying

-   Formation flying.
-   Shared navigation.
-   Group expeditions.
-   Convoy cargo flights.
-   Cooperative rescue missions.
-   Airshows and events.

### Stage 3: Shared economy

-   Player aviation companies.
-   Shared contracts.
-   Aircraft leasing.
-   Player-created routes.
-   Airport development.
-   Community challenges.

### Stage 4: Persistent world

Create a world where player activity can visibly influence selected
locations and services.

Use server-authoritative validation for shared state, progression,
rewards, and transactions. Protect the single-player experience from
network dependency.

------------------------------------------------------------------------

## 11. Signature features

These features could help Sky Runner stand out.

### Living aviation map

Players build a personal atlas by discovering and recording runways,
hazards, landmarks, fuel availability, and routes.

### AI flight companion

An optional co-pilot that explains weather, fuel reserves, route
options, emergency landing locations, and flight performance. It should
assist without interrupting gameplay.

### Build and develop airports

Let players survey locations, build runways and hangars, add fuel
storage, and establish new operating bases. Keep terrain and
construction constraints meaningful.

### Photography and discovery

Create collections of wildlife, landmarks, unusual weather, and remote
locations. Support sharing of photographs and flight moments.

### Night expeditions

Make night flying a distinct experience involving runway lighting,
instruments, moonlight, and navigation.

### Cinematic flight recorder

Save flights and replay them from different cameras. Support sharing
memorable landings, expeditions, and challenges.

### Rare discoveries

Hide unusual airstrips, abandoned aircraft, shipwrecks, lost
settlements, and other discoveries throughout the world.

------------------------------------------------------------------------

## 12. Technical strategy

### 12.1 Engine direction

**Recommended evaluation:** Unity with Universal Render Pipeline (URP)
for a premium native mobile production, while retaining the current
Three.js game as a web edition and experimental platform.

This is a strategic recommendation, not a decision to rewrite
immediately.

Before committing, build a migration prototype and compare:

-   Flight-model fidelity.
-   Visual quality on target phones.
-   Sustained performance and thermal behaviour.
-   Asset and world streaming.
-   Developer productivity.
-   Build size and load times.
-   Platform support and operational cost.
-   Long-term maintenance.

The existing Three.js implementation may remain the best choice if it
can meet the product's actual requirements. Make the decision using
evidence from a vertical slice.

### 12.2 Proposed logical architecture

``` text
GAME CLIENT
├── Flight simulation
├── Aircraft and systems
├── World and procedural generation
├── Rendering, animation and audio
├── Mobile UI and cockpit
├── Missions and local gameplay
└── Local save and cache

BACKEND SERVICES
├── Identity and player profiles
├── Cloud save and synchronisation
├── Mission and economy services
├── Persistent world state
├── Multiplayer sessions
├── Content delivery
└── Analytics and telemetry
```

Keep gameplay simulation, rendering, UI, and online services separated
through clear interfaces.

### 12.3 Engineering requirements

**Simulation** - Fixed physics timestep. - Rendering independent of
simulation rate. - Repeatable test scenarios. - Aircraft-specific
configuration. - Debug instrumentation for forces and state.

**World streaming** - Load detailed scenery near the aircraft. - Use
level of detail for distant terrain and objects. - Stream assets
progressively. - Unload unnecessary scenery. - Keep navigation and
mission data available independently of visual assets.

**Content architecture** - Data-driven aircraft, missions, upgrades,
runways, weather profiles, and regions. - Versioned content
definitions. - Validation tools for generated content. - Automated
checks for broken or inaccessible locations.

**Persistence** - Local-first saving. - Cloud synchronisation. -
Multiple save slots. - Versioned migrations. - Backup and recovery. -
Cross-device progression.

**Multiplayer** - Server-authoritative economy and rewards. - Validated
shared-world state. - Session and presence management. - Abuse
prevention and telemetry. - Graceful offline and reconnect behaviour.

**Documentation** - Keep architecture and setup documentation aligned
with the actual codebase. - Document module ownership and interfaces. -
Maintain design decisions and migration rationale. - Provide onboarding
documentation for contributors and AI coding agents.

------------------------------------------------------------------------

## 13. Development roadmap

The roadmap is outcome-based. Each phase should finish with a playable,
testable deliverable and explicit acceptance criteria.

### Phase 1 --- Foundation and visual prototype

**Objectives** - Audit and document the current game. - Identify systems
to preserve, refactor, or replace. - Establish visual direction and
target-device matrix. - Prototype the proposed engine direction. -
Reproduce existing flight behaviour in the prototype. - Build one
high-quality island and one aircraft. - Redesign core mobile controls. -
Define save and content architecture.

**Exit criteria** - A polished, playable flight experience. - Flight
behaviour validated against agreed reference scenarios. - Performance
measured on representative devices. - Engine and migration decision
documented.

### Phase 2 --- Living archipelago

**Objectives** - Build the world-generation pipeline. - Introduce
distinct biomes. - Add detailed airports, settlements, and landmarks. -
Implement wildlife, boats, and NPC aircraft. - Add dynamic weather and
lighting. - Introduce exploration and discovery. - Build the aviation
map.

**Exit criteria** - Multiple regions feel visually and mechanically
distinct. - Players can explore and discover locations. - World
streaming meets device performance targets.

### Phase 3 --- Aviation career

**Objectives** - Expand aircraft roster and configuration. - Implement
aircraft ownership and history. - Add cargo, passenger, tourism, rescue,
and exploration missions. - Introduce maintenance and upgrades. - Build
pilot progression and company management. - Add airport and route
development.

**Exit criteria** - A complete single-player progression loop. -
Multiple viable aircraft and mission strategies. - Long-term goals
beyond basic upgrades.

### Phase 4 --- Advanced simulation

**Objectives** - Improve aircraft-specific flight characteristics. -
Expand weather and atmospheric simulation. - Add optional systems and
failures. - Improve cockpit interactions. - Add flight planning and AI
air traffic control. - Expand flight recording and replay.

**Exit criteria** - Simulation depth can be adjusted without
compromising accessibility. - Weather and aircraft systems create
meaningful decisions. - Flight feedback helps players improve.

### Phase 5 --- Multiplayer

**Objectives** - Implement identity, presence, and shared sessions. -
Add shared airports and cooperative flights. - Introduce group missions
and events. - Develop player companies and shared contracts. - Add
server-side validation and moderation tools.

**Exit criteria** - Reliable multiplayer sessions. - Cooperative
gameplay is fun and understandable. - Single-player remains fully
enjoyable.

### Phase 6 --- Long-term platform

**Objectives** - Add further regions and aircraft. - Expand seaplane and
helicopter operations. - Introduce player-built airports and
user-generated missions. - Add seasonal events and community content. -
Evaluate VR and additional platforms where justified.

**Exit criteria** - A sustainable content pipeline. - Strong community
participation. - New content can be delivered without destabilising the
core game.

------------------------------------------------------------------------

## 14. Prioritisation

Use player impact, strategic value, implementation risk, and dependency
when prioritising work.

    Priority Investment               Reason
  ---------- ------------------------ --------------------------------
           1 World and environment    Creates the desire to explore
           2 Flight feel and camera   Makes every moment enjoyable
           3 Aircraft variety         Creates meaningful goals
           4 Mission ecosystem        Gives flying a purpose
           5 Weather simulation       Makes flights different
           6 Mobile controls          Makes the game accessible
           7 Career and ownership     Supports long-term progression
           8 Sound design             Deepens immersion
           9 Multiplayer              Creates a community
          10 User-generated content   Extends the game's lifespan

### Scope discipline

Do not start all major systems at once. In particular:

-   Do not build multiplayer before the single-player loop is
    compelling.
-   Do not create dozens of aircraft before the aircraft framework is
    solid.
-   Do not generate a huge world before streaming and performance are
    proven.
-   Do not commit to an engine migration before a representative
    prototype exists.
-   Do not add complex simulation systems without clear player value and
    optionality.

------------------------------------------------------------------------

## 15. First development programme

The first programme should focus on five investments.

### 1. Next-generation visual prototype

One spectacular tropical island, one detailed red bush aircraft,
convincing ocean and clouds, excellent lighting, and a satisfying
landing experience.

### 2. Aircraft framework

Support different aircraft, configurations, performance characteristics,
sounds, damage, and upgrades.

### 3. Living-world generator

Build the foundations for multiple biomes, unique locations, airfields,
settlements, wildlife, and dynamic weather.

### 4. Mission and career systems

Turn cargo deliveries into a wider aviation career with rescue,
exploration, tourism, and company management.

### 5. Premium mobile experience

Deliver intuitive controls, stable performance, haptics, sound, cloud
saves, and a polished interface.

------------------------------------------------------------------------

## 16. Success measures

Define measurable targets before production. Establish baselines using
the current game and validate targets through playtests and device
testing.

### Player experience

-   Tutorial completion rate.
-   First successful take-off and landing rate.
-   Session length and return frequency.
-   Mission completion and abandonment.
-   Exploration and discovery activity.
-   Player-reported control comfort and flight satisfaction.

### Game quality

-   Crash-free sessions.
-   Frame-time stability.
-   Memory and battery use.
-   Load times.
-   Save and synchronisation reliability.
-   World-generation and streaming errors.

### Content and progression

-   Aircraft usage and ownership.
-   Mission variety and repeat engagement.
-   Region discovery.
-   Career progression.
-   Usage of optional simulation settings.

### Community (when multiplayer launches)

-   Cooperative session participation.
-   Friend and group activity.
-   Event participation.
-   Multiplayer reliability.
-   Reports of abuse or cheating.

Avoid optimising for playtime alone. The goal is meaningful, enjoyable
engagement.

------------------------------------------------------------------------

## 17. Team and production capabilities

An ambitious version of Sky Runner benefits from a multidisciplinary
team.

Suggested capabilities:

-   Game director / product owner.
-   Game designers and systems designers.
-   Flight simulation engineer.
-   Gameplay and engine programmers.
-   Rendering and performance engineers.
-   Technical artists.
-   Environment and prop artists.
-   Aircraft modeller and animator.
-   UI/UX designer.
-   Sound designer and audio engineer.
-   Backend and multiplayer engineers.
-   QA and device-compatibility testers.
-   Community and live-operations support.

Use external specialists for aircraft reference, aviation procedures,
sound recording, and usability testing where valuable.

------------------------------------------------------------------------

## 18. Key risks and mitigations

  -----------------------------------------------------------------------
  Risk                                Mitigation
  ----------------------------------- -----------------------------------
  Scope becomes unmanageable          Build in outcome-based phases;
                                      protect the core loop

  Engine migration consumes time      Prototype and benchmark before
                                      committing

  Mobile performance suffers          Test on real devices continuously;
                                      use scalable quality

  Procedural world feels repetitive   Combine generation with authored
                                      landmarks and rules

  Flight model becomes inconsistent   Fixed timestep, regression
                                      scenarios, aircraft validation

  Progression becomes grind           Reward discovery and skill, not
                                      only repeated deliveries

  Multiplayer distracts from core     Launch only after strong
  game                                single-player foundations

  Cloud saves cause data loss         Versioning, backups, conflict
                                      handling, recovery tests

  Content production becomes          Data-driven tools, reusable assets,
  expensive                           procedural variation
  -----------------------------------------------------------------------

------------------------------------------------------------------------

## 19. Immediate next steps

The following work should be done before committing to a large
production budget:

1.  **Repository and gameplay audit:** map the current modules,
    features, technical debt, and actual player experience.
2.  **Product decisions:** agree on target audience, mobile platforms,
    visual ambition, control profiles, and business model.
3.  **Reference prototype:** select one aircraft, one island, and one
    complete flight loop as the quality benchmark.
4.  **Technical spike:** compare the current Three.js approach with
    Unity URP using the same representative scenario.
5.  **Vertical-slice plan:** define the smallest polished section that
    proves flight, world, visuals, mobile controls, progression, and
    performance.
6.  **Production backlog:** convert the approved design into epics,
    features, stories, dependencies, and acceptance criteria.

### Initial vertical-slice acceptance criteria

The first polished slice should allow a player to:

-   Start at a detailed island airfield.
-   Select and configure an aircraft.
-   Receive a simple cargo or exploration mission.
-   Take off and fly using mobile controls.
-   Experience convincing terrain, water, lighting, and weather.
-   Navigate to a second location.
-   Perform a satisfying landing.
-   Receive a meaningful reward.
-   Save progress and resume the game.

The slice should be enjoyable even without multiplayer, a huge world, or
dozens of aircraft.

------------------------------------------------------------------------

## 20. Closing vision

Sky Runner should become the game where the joy of flying is the reason
to explore the world.

Players should be able to enjoy a short, relaxing flight, master
challenging landings, discover remote places, build an aviation company,
or eventually fly with friends.

The defining experience is not a checklist of simulator features. It is
the feeling of taking off from a small island, seeing something
interesting on the horizon, and deciding to go there.

**Sky Runner --- The world is your runway.**

*Explore. Fly. Discover. Build your aviation empire.*
