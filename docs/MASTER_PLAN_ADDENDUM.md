# Sky Runner 2.0 — Master Plan Addendum

## Ground Operations, Exploration Map, Mission Progression, and Airstrip Economy

**Status:** Proposed product and gameplay specification  
**Parent document:** `docs/MASTER_PLAN.md`  
**Scope:** Detailed expansion of the existing aviation career, discovery, mission, cargo, and airport-development pillars.

> This addendum expands the existing master plan. It does not replace the core product vision or prescribe an immediate rewrite. Existing flight physics, aircraft, hangar interactions, cargo handling, procedural world generation, and local-first saving should be preserved where they remain fit for purpose. All implementation details must be validated against the current codebase before work begins.

---

## 21. Ground Operations Hub

### 21.1 Product goal

Landing should be the start of the player's ground operation, not the end of a flight or a transition to a disconnected menu. Whenever the aircraft has landed safely and is stopped at an airstrip, the player should be able to access a unified **Ground Operations Hub** without returning to the main menu.

The aircraft should remain visible in the world or in a contextual hangar presentation while the player manages the next steps of their operation. The player should be able to inspect the aircraft, review the flight, choose work, manage cargo, buy upgrades, use local services, study the map, and manage the airstrip.

The hub must work at both owned and unowned locations. Available actions and services depend on the facilities present at the current airstrip.

### 21.2 Main navigation

The hub should have the following primary areas:

| Area | Purpose |
|---|---|
| **Hangar & Fleet** | Select aircraft, inspect condition, review aircraft history, customise and maintain the fleet. |
| **Mission Control** | Browse, filter, accept, prepare for, and review contracts. |
| **Cargo & Loading** | Review available freight, manage manifests, load cargo, and trade eligible goods. |
| **Upgrades** | Preview and purchase aircraft components, equipment, and configurations. |
| **World Map** | Explore the archipelago, review discoveries, plan routes, and select destinations. |
| **Services** | Refuel, repair, obtain supplies, and use locally available services. |
| **Airstrip Management** | Evaluate, purchase or lease, develop, and operate airstrips. |
| **Flight Log** | Review flight history, routes, landing performance, discoveries, and achievements. |

The current flight report, rewards, and landing replay should remain accessible from the hub rather than being lost inside a single report tab.

### 21.3 Contextual availability

Not every airstrip should offer every service. The UI must show both what is available and what is missing, including the facility or ownership requirement needed to unlock it.

| Location / facility type | Typical available services |
|---|---|
| Basic remote strip | Flight report, basic mission board, limited cargo handling, basic refuelling if stocked. |
| Village airstrip | Mail and supply contracts, local cargo, passenger jobs, community information. |
| Tourist or resort strip | Tourist transfers, sightseeing contracts, passenger services, local demand. |
| Regional airport | Full hangar services, broader repairs, fuel, aircraft services, larger contracts. |
| Seaplane base / dock | Water-operations services and floatplane support. |
| Player-owned airstrip | Services enabled by the player's installed facilities and operating choices. |

A service that is unavailable should be visible but disabled with a concise explanation, for example: “Maintenance unavailable — this airstrip needs a workshop.” Avoid presenting unavailable services as broken buttons.

### 21.4 Contextual ground state and quick access

- Open the Ground Operations Hub after a valid landing and when the aircraft has stopped.
- Allow the player to close the hub and return to the parked aircraft without taking off.
- Keep quick access to the map, mission status, cargo manifest, aircraft condition, current balance, and departure controls.
- Make the hub accessible again from the pause interface while the aircraft is parked.
- Do not open the hub during an unsafe landing, while the aircraft is moving, or during an active take-off sequence.
- Confirm before actions that spend currency, abandon contracts, sell assets, or change aircraft configuration.

### 21.5 Interface and mobile behaviour

Use one consistent visual system across the map, hangar, mission board, cargo and airstrip management screens.

- Desktop and tablet: persistent navigation rail or side panel with a large content area and visible aircraft / airstrip context.
- Mobile portrait: compact bottom navigation for the most common destinations, with secondary functions grouped under a clearly labelled “More” or operations menu.
- Mobile landscape: make use of the additional width without shrinking text or controls excessively.
- Respect safe areas, touch target sizes, orientation changes, and reduced-motion preferences.
- Keep the player's location, aircraft, balance, and operational status visible where useful.

The hub should be fast to navigate. Common tasks such as accepting a nearby job, changing cargo quantity, refuelling, and departing should take only a few deliberate interactions.

### 21.6 Hangar, fleet, inspection, and upgrades

The aircraft remains the visual centre of the hangar experience. Where practical, selecting a component should highlight it on the 3D aircraft and show a before/after preview.

**Hangar & Fleet** should include:

- Aircraft collection, current aircraft, ownership, registration, and livery.
- Aircraft-specific flight hours, landing count, distance, notable flights, and records.
- Current condition, damage, maintenance requirements, and service history.
- Aircraft configuration and equipment fit.
- A clear comparison when switching aircraft.

**Inspection and maintenance** should progressively support component-level condition, such as engine, propeller, landing gear, tyres, airframe, and other systems introduced by the simulation. Wear should be understandable and connected to gameplay (flight hours, hard landings, rough surfaces, damage, and usage), not an opaque punishment system.

**Upgrades** should show:

- Current and proposed specifications.
- Purchase and installation costs.
- Changes to take-off, climb, cruise, stall, landing, payload, range, or handling as relevant.
- Changes to maintenance and operating costs.
- Aircraft and mission compatibility.
- Visual preview on the aircraft.

Retain the existing upgrade categories where suitable and expand them with meaningful equipment options such as avionics, navigation equipment, cargo configurations, floats, amphibious gear, and skis when supported by the aircraft framework.

### 21.7 Departure readiness

Before departure, provide a compact readiness summary:

- Selected aircraft and condition.
- Fuel quantity and estimated range / reserve.
- Cargo and passenger manifest, including payload and balance.
- Active mission and destination.
- Destination runway length, surface, slope, and known hazards where available.
- Weather and wind summary.
- Any blocking issue, such as an overloaded aircraft or an unserviceable component.

The game should explain a blocking issue and offer an actionable way to resolve it. It should not allow a mission or load configuration that the aircraft cannot safely perform under the game's rules.

---

## 22. Exploration-First World Map

### 22.1 Product goal

The world map should be a major exploration feature and the player's personal aviation atlas, not merely a small navigation aid. It should make the known world useful while giving the player a strong desire to discover what lies beyond it.

The map should connect exploration, navigation, missions, airstrip ownership, local services, and fast travel in one interface.

### 22.2 Map presentation

Use a distinctive aviation-adventure map style that combines readable navigation information with attractive terrain and coastline presentation. The map should support:

- Island and coastline silhouettes, reefs, lagoons, rivers, mountains, and elevation shading.
- Airstrip positions, runway direction, length, surface, slope, and known approach hazards.
- Settlements, harbours, docks, resorts, landmarks, and points of interest.
- Player position, aircraft heading, current route, and previous flight paths.
- Mission origins, destinations, search areas, and contract locations.
- Owned and leased airstrips, facilities, and the player's operational network.
- Optional weather, wind, hazard, fuel, service, and demand overlays.
- Zoom, pan, selection, route preview, and contextual destination information.

Map layers should be independently switchable. Keep the default view attractive and readable; do not overwhelm the player with every symbol at once.

### 22.3 Four discovery states

Every mapped area, location, runway, or point of interest should have a discovery state. Discovery is stored per save slot / player profile.

| State | Meaning | Map presentation |
|---|---|---|
| **Unknown** | The player has not revealed the area. | Fogged or obscured terrain, with only broad world framing or rumours where appropriate. |
| **Sighted** | The player has seen the location or terrain from a useful distance. | Approximate silhouette and basic known information. |
| **Charted** | The player has surveyed enough to record useful navigation information. | More accurate geography, runway details, hazards, and selected points of interest. |
| **Visited** | The player has landed at the location. | Fully recorded location in the personal atlas, including visit history and known facilities. |

A location can be sighted by flying within a suitable discovery radius or through a relevant mission / information source. Charting should require closer inspection, a survey action, a map purchase, or a specific mission. Landing marks an eligible airstrip as visited.

Discovery rules should be deterministic and understandable. Do not reveal an entire region because the player briefly crossed one edge of it.

### 22.4 Encourage exploration beyond the known area

Fog of discovery should create curiosity, not frustration. The map may show carefully limited hints beyond explored territory:

- Faint island silhouettes or partial coastlines.
- Rumoured airstrips or settlements.
- Unconfirmed radio beacons.
- Expedition reports and approximate search areas.
- Distant landmarks or unusual terrain features.
- Incomplete map edges that suggest more geography exists.

Hints must not reveal precise destinations or spoil discoveries. They should give the player a reason to take a detour or accept an exploration contract.

### 22.5 Ways to discover and chart

| Player action | Result |
|---|---|
| Fly within sighting range | Reveal an approximate location / terrain silhouette. |
| Fly closer or over the area | Reveal additional terrain and landmarks. |
| Survey an area or runway | Chart detailed geography, runway data, and known hazards. |
| Land at an airstrip | Mark it visited and record local services and facilities. |
| Buy or receive local maps | Reveal selected information without physically visiting. |
| Complete an exploration contract | Reveal the contract's target area and related discoveries. |
| Receive local rumours or radio reports | Add a vague lead, not necessarily a precise map marker. |

Exploration should reward flying and observation. Avoid turning the map into a checklist that requires circling arbitrary invisible trigger volumes.

### 22.6 Destination information panel

Selecting a known location should open a contextual panel containing the information the player has actually discovered:

- Name and location type.
- Discovery state.
- Distance and estimated flight time from the current location.
- Runway length, surface, slope, and orientation, when known.
- Known approach hazards and local weather.
- Available services, fuel, and facilities.
- Mission opportunities and local demand, if known.
- Ownership / lease availability and indicative price, if applicable.
- Actions: inspect approach, plan route, find missions, survey, or manage / acquire the airstrip.

Do not display unknown data as if it were confirmed. Use “unknown” or a rumour indicator where the player has incomplete information.

### 22.7 Flight history and route atlas

Record flown routes and display them on the map. Distinguish:

- Current planned route.
- Current flight track.
- Completed flights.
- Regularly operated routes.
- Survey and exploration tracks.
- Fast-travel repositioning.

The flight log should let the player select a prior route and review its destinations, aircraft, conditions, and outcome. Fast-travel lines must be visually distinct from flights the player actually piloted.

---

## 23. Mission Control and Difficulty Progression

> **Superseded (2026-12-14).** The user replaced the contract board with destination + cargo: pick any charted or visited strip, set the load in kg, and the pay grows with the distance, the load and how hard the strip is to land on (`src/data/pay.js`). Contracts, tiers, qualifications, experience and standing were removed, and old saves migrate (save version 8). The rest of this section is kept as the record of the earlier design and is not to be built.

### 23.1 Product goal

Mission Control should become a substantial, reusable contract system that provides a clear next objective at every stage of the career. It should offer a broad range of work, while ensuring new players encounter only jobs that are suitable for their experience and starting aircraft.

Mission variety should come from reusable templates combined with different destinations, cargo, local needs, environmental conditions, deadlines, and mission chains. The target is an initial library of approximately **40–60 mission templates**, not 40–60 individually hand-authored one-off jobs.

### 23.2 Mission Control interface

Organise the board into clear categories:

- Available now.
- Cargo and logistics.
- Passenger and tourism.
- Emergency and medical.
- Search and rescue.
- Exploration and survey.
- Aviation and pilot challenges.
- Special operations and multi-stage expeditions.
- Locked / future opportunities.

Each mission card should show:

- Mission name, category, and difficulty.
- Origin and destination, with a map preview.
- Estimated distance, flight time, and number of legs.
- Reward, expenses / required deposit where applicable, and deadline.
- Cargo weight or passenger requirements.
- Required aircraft capability, equipment, and qualifications.
- Weather, runway, terrain, and other known risks.
- Reputation or progression requirements.

Allow filtering and sorting by category, difficulty, reward, distance, estimated duration, destination, aircraft requirements, and deadline. Present only a manageable set of recommended jobs by default, with access to the full eligible board.

### 23.3 Five difficulty tiers

The mission framework should use five clearly communicated difficulty tiers. Difficulty should reflect the actual task and operational risk, not merely the distance or reward.

| Tier | Label | Intended gameplay | Availability |
|---|---|---|---|
| **1** | Beginner | Short flights, light payloads, daylight, forgiving deadlines, good weather, and straightforward runways. Teaches core mechanics. | Available from the beginning. |
| **2** | Intermediate | Longer routes, grass / gravel strips, passenger comfort, moderate payload planning, and basic time constraints. | Locked until initial experience and basic qualifications are earned. |
| **3** | Advanced | Stronger crosswinds, more demanding terrain, heavier loads, difficult approaches, weather planning, and emergency work. | Requires proven experience, aircraft capability, and relevant qualifications. |
| **4** | Expert | Night operations, mountain or remote approaches, complex rescue work, equipment requirements, and multi-leg contracts. | Requires specialist licences / qualifications and suitable aircraft. |
| **5** | Legendary | High-stakes expeditions, major disaster relief, complex regional logistics, and long multi-stage operations. | Endgame contracts with exceptional requirements and rewards. |

**New-game rule:** only Tier 1 missions are eligible at the start. Higher tiers should be genuinely locked, not merely labelled difficult. A beginner should not be able to accept an expert contract and discover after take-off that it was unsuitable.

### 23.4 Unlock rules

Unlocks should combine several forms of progress rather than rely on one XP threshold:

- Pilot experience and successful mission history.
- Landing quality and demonstrated control of the aircraft.
- Required pilot qualifications / training missions.
- Aircraft performance, payload, range, and equipment.
- Surveyed or visited destinations and region access.
- Relevant reputation with an organisation or region.

Use explicit prerequisites on every locked mission. For example, an advanced rescue contract might require a rescue qualification, a minimum number of successful missions, a suitable aircraft, and a charted destination.

Do not use arbitrary grind. Qualifications should be earned through relevant flying challenges and missions. A player's selected control profile (Arcade, Pilot, or Simulation) should not unfairly block progression; evaluate the player's results against the difficulty and assistance settings in a transparent way.

### 23.5 Mission template catalogue

Build templates for a broad set of activities:

| Category | Example templates |
|---|---|
| Cargo and mail | Mail run, fresh fish delivery, food supplies, construction materials, spare parts, machinery, fuel transport. |
| Medical and emergency | Medicine delivery, medical equipment, patient evacuation, emergency generator, storm-relief supplies. |
| Passenger and tourism | Village transfer, resort shuttle, sightseeing, wildlife tour, VIP charter, scheduled passenger service. |
| Search and rescue | Missing fishing boat, stranded hikers, emergency beacon search, island evacuation, remote rescue support. |
| Exploration and survey | Discover an island, survey a coastline, chart a runway, photograph landmarks, locate an abandoned outpost. |
| Technical and aviation | Aircraft ferry, deliver a mechanic, deliver repair parts, inspection flight, precision landing, check flight. |
| Environmental | Wildlife survey, conservation supplies, monitoring flight, approved wildlife relocation support. |
| Commercial operations | Establish a new route, fulfil a supply contract, support a construction project, resupply a remote settlement. |
| Special operations | Multi-island expedition, lost expedition recovery, disaster response, remote base establishment. |
| Challenges | Short-field landing, crosswind landing, fuel-efficiency challenge, route-planning challenge, timed delivery. |

Templates should define eligibility, parameters, success conditions, failure / partial-success outcomes, rewards, and world effects. Avoid embedding all mission logic in UI code.

### 23.6 Dynamic mission generation

Generate contracts from world state and local needs, not only from a fixed list of destinations. Examples:

- A settlement has low medicine or food stocks.
- A harbour has goods that need transport.
- A new resort creates passenger demand.
- A construction site requests materials in several deliveries.
- A storm damages a runway or isolates a community.
- A vessel reports an emergency or is overdue.
- A remote airstrip needs fuel or repair equipment.
- A newly discovered location creates a survey opportunity.
- A local business requests a recurring route.

The generator must check mission eligibility against the player's current stage, aircraft, payload, equipment, licences, known route information, and destination access. It should avoid offering impossible, redundant, or immediately expired jobs.

### 23.7 Multi-stage missions and expeditions

Support missions that span multiple flights and locations. A mission chain may require the player to gather information, transport equipment, survey a location, complete an objective, and establish a continuing service route.

Multi-stage missions should:

- Persist their current stage and objectives.
- Show the next action and required destination clearly.
- Allow sensible preparation between legs.
- Provide partial rewards for partial success where appropriate.
- Avoid silently expiring while the player is completing another required stage.
- Create visible outcomes in the world when completed.

### 23.8 Consequences and rewards

Mission outcomes should be richer than a binary success / failure:

- Full success: full payment, reputation, and any stated bonus.
- Partial success: reduced payment or reputation, with the objective state preserved where appropriate.
- Late delivery: reduced reward or missed bonus, depending on the contract.
- Damaged cargo: payment reduced based on the contract's rules.
- Abandoned contract: explicit cancellation cost or reputation impact when justified and communicated in advance.
- Emergency / rescue outcomes: consequences for the affected location or organisation.

Failure must not erase the player's overall career. The aim is meaningful decisions and consequences, not punitive soft-locks.

---

## 24. Cargo, Freight, and Local Trading

### 24.1 Product goal

Cargo should evolve from choosing a number of crates for a delivery into a readable freight operation. The player should understand what is available locally, what the aircraft can carry, where goods need to go, and what the commercial opportunity is.

### 24.2 Cargo interface

Organise cargo management into three views:

1. **Available goods:** goods available at the current location, quantity, unit weight, destination demand, value, handling requirements, and expiry where applicable.
2. **Aircraft manifest:** loaded cargo, total weight, remaining capacity, weight distribution, special handling, and estimated impact on aircraft performance.
3. **Contracts and deliveries:** active delivery obligations, destinations, deadlines, reward, and cargo condition.

Loading and unloading should be visible in the aircraft / hangar presentation where practical. The manifest must be updated atomically when cargo is loaded, unloaded, sold, or delivered.

### 24.3 Cargo types

Support different cargo properties rather than treating every crate identically:

| Cargo type | Gameplay property |
|---|---|
| Mail | Light, reliable, recurring demand. |
| Food and general supplies | Common settlement demand and repeat logistics work. |
| Fresh fish / produce | Perishable; value or contract quality declines over time. |
| Medicine | Urgent, valuable, and potentially mission-critical. |
| Fuel | Heavy, useful for remote resupply and airstrip operations. |
| Construction materials | Heavy and bulky; may require larger aircraft or multiple trips. |
| Machinery and spare parts | Valuable, with specific delivery requirements. |
| Fragile goods | Requires gentle handling and careful landings. |
| Refrigerated goods | Requires appropriate aircraft equipment and facility support. |
| Luxury goods | Higher value, limited supply, and destination-specific demand. |
| Emergency supplies | Time-critical deliveries linked to dynamic events. |

The cargo framework should allow new data-defined types and handling rules without rewriting the cargo UI.

### 24.4 Local supply, demand, and trading

Locations should have local production, consumption, stock, and demand profiles. Examples include fishing villages producing fish, resorts demanding food and luxury goods, and construction sites consuming machinery and materials.

Allow the player to buy eligible goods at one location and sell or deliver them at another. Prices and demand should vary within understandable limits. Avoid a perfect arbitrage loop that lets players repeatedly buy and sell one item for unlimited profit.

Mission cargo and player-owned trading inventory must be tracked separately so contract goods cannot be sold or diverted accidentally.

### 24.5 Aircraft compatibility and payload safety

Before accepting a contract or loading cargo, validate:

- Maximum payload and remaining useful load.
- Cargo hold / pod compatibility and volume.
- Passenger versus freight configuration.
- Equipment requirements, such as refrigeration or specialised handling.
- Centre-of-gravity / balance limits where simulated.
- Take-off and landing performance for the expected runway and conditions.
- Fuel, range, and reserve requirements.

Show estimated performance changes before the player commits. Do not let the UI offer a contract as eligible if the aircraft cannot meet its core requirements.

---

## 25. Airstrip Ownership and Operating Economy

### 25.1 Product goal

Make suitable airstrips discoverable business opportunities. A player should be able to land at an eligible location, evaluate it, and choose to purchase or lease it. Owned airstrips become permanent bases in the player's aviation network, unlock services, generate opportunities, and provide fast-travel destinations.

Ownership should have meaningful costs, risks, and benefits. Buying every airstrip should not automatically be the best strategy.

### 25.2 Airstrip states and acquisition

Use clear ownership states:

| State | Meaning |
|---|---|
| Unknown | Not yet discovered. |
| Discovered | Location is known, but its facilities and acquisition status may be incomplete. |
| Visited | Player has landed and can evaluate the location. |
| Available | Location can be purchased or leased under its current rules. |
| Owned | Player owns and operates the airstrip. |
| Leased / operated | Player has an operating agreement but does not own the underlying location. |
| Restricted / unavailable | Ownership or operation is not currently possible, with a clear reason. |

Not every location should be purchasable. Some airstrips may belong to villages, government agencies, resorts, or existing operators. Offer leases or operating agreements where appropriate.

### 25.3 Acquisition assessment

Before purchase or lease, show a clear investment assessment:

- Acquisition price, lease terms, and recurring obligations.
- Runway length, surface, slope, condition, and terrain limitations.
- Current facilities and service capability.
- Local population, businesses, traffic, and estimated demand.
- Nearby settlements, routes, competing airstrips, and regional opportunities.
- Expected income sources and estimated operating costs.
- Aircraft restrictions and potential upgrade options.
- Any known hazards, maintenance backlog, or special conditions.

Label financial figures as estimates. Explain the major assumptions and allow the player to inspect the breakdown before committing.

### 25.4 Airstrip facilities and development

Each airstrip should have a facility model. Facilities affect the 3D location, service availability, traffic, capacity, and operating costs.

| Facility group | Example improvements | Gameplay effects |
|---|---|---|
| Runway and ground | Surface repair, extension where terrain allows, drainage, markings, lighting, windsock | Better condition, larger aircraft access where justified, improved night / poor-weather usability. |
| Hangar | Basic shelter, larger hangar, additional bays, storage | Aircraft storage, maintenance access, fleet capacity. |
| Fuel | Fuel drums, tank, larger depot, automated replenishment | Refuelling availability, fuel stock, potential fuel sales. |
| Cargo | Storage shed, loading area, handling equipment | More freight capacity and larger logistics contracts. |
| Passenger | Waiting shelter, terminal, passenger facilities | Passenger comfort, tourism and scheduled-service opportunities. |
| Maintenance | Basic tools, workshop, advanced workshop | Repair capability, reduced maintenance costs, additional service options. |
| Operations and safety | Weather station, communications, navigation aids, emergency equipment | Better information, safety, and eligibility for specialised operations. |

Facilities should be constrained by the site's geography, runway, and local permissions. Do not allow arbitrary runway extensions where terrain makes them implausible.

### 25.5 Specialisations

An airstrip may have one primary specialisation and supporting facilities. Examples:

- **Cargo hub:** higher freight throughput and logistics contracts.
- **Tourism base:** passenger demand, sightseeing, and resort connections.
- **Rescue base:** emergency response contracts and rescue equipment.
- **Maintenance base:** more repair capability and lower maintenance costs.
- **Fuel depot:** larger stock and fuel sales.
- **Expedition base:** exploration and remote-area support contracts.

Specialisations should change what the location is good for, rather than simply applying a generic income multiplier.

### 25.6 Operating costs

Track operating costs per airstrip, including relevant items such as:

- Staff and service-provider costs.
- Runway and facility maintenance.
- Fuel replenishment and inventory costs.
- Lighting, power, and equipment operation.
- Repairs, permits, insurance, and lease payments where applicable.
- Optional automated maintenance and replenishment services.

Use understandable operating modes, for example:

| Mode | Behaviour |
|---|---|
| Minimal | Essential operations only, lower costs, limited service and capacity. |
| Standard | Balanced services, upkeep, and expected activity. |
| Expanded | Higher capacity and service availability with higher recurring costs. |

Avoid turning airstrip ownership into repetitive chores. Support automated maintenance and supply policies at a predictable cost, while allowing players who enjoy management to optimise individual bases.

### 25.7 Revenue sources

Airstrips may earn income from:

- NPC landing and service fees.
- Fuel sales and refuelling services.
- Hangar or parking rental.
- Cargo handling and storage.
- Passenger and terminal services.
- Local charter and tourism demand.
- Scheduled routes and regional logistics contracts.
- Agreements with settlements, businesses, or organisations.

Revenue should be based on location, local demand, facilities, connectivity, service quality, and operating mode. A remote strip may be strategically valuable but unprofitable; a smaller strip near a busy resort may be commercially attractive.

### 25.8 Condition and maintenance

Airstrips should have a visible operational condition, such as Excellent, Good, Worn, Needs Maintenance, and Temporarily Closed.

Usage, weather events, and time should affect condition in a predictable way. Deterioration should create meaningful choices (maintenance investment, temporary restrictions, or closure) without unexpectedly trapping the player. Provide warnings before a facility becomes unusable.

### 25.9 Financial reporting

Each owned or operated airstrip should have a simple financial report:

- Income by source.
- Expenses by category.
- Net operating result.
- Traffic and utilisation.
- Fuel stock, purchases, and sales.
- Facility condition and maintenance backlog.
- Recent transactions.
- Upgrade investment and estimated payback period.

Provide a consolidated company report across all owned / leased locations. Keep a transaction ledger so purchases, sales, upkeep, and income can be explained and audited by the player.

### 25.10 Sale, lease, and closure

Where the location rules allow it, let players sell an owned airstrip, lease it to an NPC operator, change operating mode, or temporarily close it. Show the financial and gameplay consequences before confirmation. Do not remove an airstrip that is required for an active mission without offering a resolution.

---

## 26. Fast Travel and Base Network

### 26.1 Product goal

Once the player owns or operates multiple airstrips, allow them to reposition to any eligible owned / operated base without manually flying the entire route. Fast travel is a time-skip and management convenience, not a substitute for piloted flight.

### 26.2 Entry points

Fast travel should be available:

- From a destination panel on the world map.
- From the owned-airstrip list in Airstrip Management.
- From a home-base / spawn selection screen when starting or resuming a session.

Show owned bases with a distinctive map symbol and make them easy to identify separately from visited or merely discovered airstrips.

### 26.3 Reposition preview

Before confirming, display:

- Origin and destination.
- Distance and estimated repositioning time.
- Estimated operating / repositioning cost.
- Estimated fuel and maintenance effects.
- Aircraft status and destination service availability.
- Arrival time and expected local conditions after the time skip.
- Any restrictions, active contracts, or unresolved obligations.

The player must confirm the repositioning operation. Never charge the player or move the aircraft simply because they selected a map marker.

### 26.4 Proposed rules

1. The aircraft must be safely parked at an airstrip before fast travel can begin.
2. The destination must be owned or operated by the player and capable of accommodating the selected aircraft.
3. The aircraft must be serviceable enough for repositioning. If repairs are needed, explain the issue and provide a route to resolve it.
4. Calculate abstract repositioning time and costs from distance, aircraft type, operating costs, and any required intermediate fuel stops. Do not require the player to manually plan every intermediate stop for this time-skip action.
5. Advance game-world time. Update local time, weather, airstrip condition, inventories, and scheduled economic activity consistently.
6. Apply clearly disclosed operating costs and simulated wear. Avoid surprise penalties.
7. Do not grant flight hours, landing bonuses, mission completion, exploration discoveries, survey progress, or rewards that require actually piloting the aircraft.
8. Fast travel must not bypass mission objectives, deadlines, cargo delivery, or rescue requirements. While a contract is active, either disable fast travel with an explanation or require the player to complete / cancel the contract first.
9. Record repositioning separately from piloted flights in the flight log and map history.
10. Save the resulting aircraft location, time, costs, and world-state changes reliably.

Fast travel should not be restricted to the aircraft's normal fuel range. It represents a simulated repositioning journey, with abstract fuel stops and costs where needed. It must still respect aircraft / destination compatibility and serviceability.

### 26.5 Home base and session start

Allow the player to designate a home base from eligible owned airstrips. On a new session or when choosing to reposition from the main menu, offer:

- Continue at the last saved location.
- Start at the designated home base.
- Select another eligible owned base.

Changing the home base should not silently move the aircraft or bypass a mission. Any repositioning must use the normal fast-travel confirmation and cost rules.

### 26.6 Network value

Airstrip ownership should create a useful network. A player might maintain:

- A main home base with a full hangar and maintenance facilities.
- A remote rescue outpost.
- A regional cargo hub.
- A resort / tourism base.

The network should reduce friction between regions and create meaningful strategic choices about where aircraft are based, where contracts are accepted, and which facilities deserve investment.

---

## 27. Unified Gameplay Loop

The systems in this addendum should form one connected progression loop:

1. **Explore:** Fly beyond known territory, sight islands, and discover airstrips or points of interest.
2. **Land:** Visit a location and open the Ground Operations Hub.
3. **Learn:** Review local services, demand, runway characteristics, and available contracts.
4. **Operate:** Accept a suitable mission, manage cargo, refuel, repair, and configure the aircraft.
5. **Earn:** Complete work, build reputation, gain experience, and receive payment.
6. **Invest:** Upgrade the aircraft, acquire or lease an airstrip, and improve its facilities.
7. **Connect:** Establish routes and develop a network of useful bases.
8. **Expand:** Unlock new mission tiers, equipment, regions, and more demanding operations.

Each system should create opportunities for the others. Discoveries reveal destinations; destinations create missions; missions generate income and reputation; income funds aircraft and airstrip investments; owned bases unlock repositioning and new regional opportunities.

The player should always have a clear short-term action and a longer-term ambition, without being forced to optimise every management system.

---

## 28. Save Data, Simulation, and Technical Design

### 28.1 Persistence requirements

Extend the existing save system through a versioned migration. Preserve all existing aircraft, upgrades, coins, settings, and world progress. Do not assume a fixed save version number in this design document; increment the actual schema version when implementation begins.

Persist at least:

- Ground-operation / current-location state where needed.
- Aircraft ownership, configuration, condition, maintenance, and location.
- Discovery state for regions, locations, runways, and points of interest.
- Visited airstrips and flight / repositioning history.
- Pilot experience, qualifications, reputation, and unlocked mission tiers.
- Mission templates / instances, active contracts, completed contracts, and multi-stage progress.
- Cargo inventory, active manifests, contract cargo, and local stock.
- Airstrip ownership / leases, facilities, condition, operating mode, and home-base designation.
- Economy balance, transactions, income, expenses, and scheduled world events.

Use stable IDs for islands, airstrips, facilities, cargo types, mission templates, and mission instances. Avoid relying on array positions or display names as persistent identifiers.

### 28.2 Deterministic world and player-specific state

Keep deterministic world generation where it is already used. Store player-specific changes (discovery, ownership, facility upgrades, local events, and economic state) separately from generated terrain and scenery. Do not duplicate large generated geometry in save data.

### 28.3 Economy simulation and offline time

The single-player game should remain local-first and playable offline. Airstrip operating costs, revenue, stock changes, and world events should advance using **game-world time**, not wall-clock time while the application is closed. This avoids punishing players for not opening the game and keeps the economy deterministic and testable.

When time advances through flight or fast travel, process due simulation events in a consistent order. Avoid unbounded per-frame simulation of every location; use scheduled events, elapsed game-time calculations, and regional activity summaries where appropriate.

### 28.4 Transaction integrity

Treat purchases, cargo loading / unloading, mission acceptance / completion, airstrip acquisition, facility upgrades, and fast travel as explicit state transitions.

- Validate prerequisites and balances before committing.
- Apply each transaction exactly once.
- Record a ledger entry for currency and inventory changes.
- Persist related state together so a save cannot charge the player without granting the purchase, or grant rewards twice.
- Make save / load and migration tests cover interrupted operations and recovery.

### 28.5 Suggested logical modules

The following is a proposed separation of responsibilities. Final file names and boundaries should follow the actual repository architecture.

| Area | Responsibility |
|---|---|
| Ground operations UI | Contextual hub, navigation, departure readiness, service availability. |
| Hangar / fleet UI | Aircraft selection, inspection, maintenance, configuration, visual upgrade previews. |
| Mission control UI | Mission board, filters, eligibility explanations, acceptance, and progress. |
| Cargo UI | Inventory, manifests, payload checks, loading, unloading, and trading. |
| World map UI | Map layers, discovery rendering, destination panels, routes, and fast-travel entry point. |
| Airstrip management UI | Acquisition, facilities, operating modes, condition, and financial reports. |
| Discovery domain | Sighting, charting, visited state, survey rules, and POI records. |
| Mission domain | Templates, instances, eligibility, progression, outcomes, and world effects. |
| Economy domain | Prices, supply / demand, inventory, transactions, income, and expenses. |
| Airstrip domain | Ownership, leases, facility levels, capacity, services, and maintenance. |
| Fast-travel domain | Eligibility, cost / time estimates, state transition, and logging. |
| Save / migration | Versioned persistence and recovery for all new player state. |

Keep domain rules out of presentation code. UI screens should request actions and render validated state, rather than directly editing balances, mission status, discovery arrays, or airstrip ownership.

---

## 29. Delivery Plan and Acceptance Criteria

Implement the systems as playable increments. Each release must work with existing gameplay and saves before the next layer is added.

### Release 1 — Ground Operations Hub

**Scope**
- Replace or evolve the existing post-landing hangar presentation into the universal Ground Operations Hub.
- Add contextual service availability for owned and unowned airstrips.
- Bring hangar / fleet, mission board, cargo, upgrades, map entry, services, airstrip management entry, and flight log into one navigation model.
- Add a departure-readiness summary.

**Acceptance criteria**
- After every valid landing and stop, the player can access the hub without returning to the main menu.
- The same navigation model works on desktop and mobile.
- Services correctly reflect the current airstrip's facilities.
- Existing flight report, landing replay, cargo, upgrades, and save behaviour remain available.
- The aircraft can be inspected and the player can return to the parked aircraft without an unnecessary scene reload.

### Release 2 — Exploration Map

**Scope**
- Add the full-screen map and destination panels.
- Implement Unknown, Sighted, Charted, and Visited states.
- Record flight tracks and separate piloted routes from fast-travel routes.
- Add map layers for airstrips, missions, ownership, services, weather, and hazards.

**Acceptance criteria**
- New saves do not reveal all locations by default.
- Discovery is earned through defined actions and persists after reload.
- Unknown information is not presented as confirmed data.
- Players can identify unexplored areas and meaningful leads beyond known territory.
- Map interactions remain usable on small touch screens.

### Release 3 — Mission Control 2.0

> **Superseded (2026-12-14).** The user replaced the contract board with destination + cargo: pick any charted or visited strip, set the load in kg, and the pay grows with the distance, the load and how hard the strip is to land on (`src/data/pay.js`). Contracts, tiers, qualifications, experience and standing were removed, and old saves migrate (save version 8). This release was built and then replaced; what follows no longer applies.

**Scope**
- Introduce the five difficulty tiers and central eligibility rules.
- Build the initial 40–60 reusable mission-template library.
- Add experience, relevant qualifications, and transparent unlock requirements.
- Add dynamic contract generation and multi-stage mission persistence.

**Acceptance criteria**
- A new player can accept Tier 1 missions only.
- Higher-tier missions cannot be accepted until all prerequisites are satisfied.
- Every offered mission is compatible with the selected aircraft and required equipment, or clearly explains what is missing.
- Mission variety changes with location, world state, and player progression.
- Active and multi-stage missions survive save / load correctly.

### Release 4 — Cargo and Local Trading

> **Superseded (2026-12-14).** The user replaced the contract board with destination + cargo: pick any charted or visited strip, set the load in kg, and the pay grows with the distance, the load and how hard the strip is to land on (`src/data/pay.js`). Contracts, tiers, qualifications, experience and standing were removed, and old saves migrate (save version 8). Cargo is now one load in kg, up to the payload, with no manifest, handling properties or trading; what follows is superseded.

**Scope**
- Add richer cargo definitions, manifest management, handling properties, and local supply / demand.
- Add trading that is separate from mission cargo.
- Integrate payload, range, and aircraft compatibility checks.

**Acceptance criteria**
- Every cargo transaction updates inventory and the ledger exactly once.
- Contract cargo cannot be sold or diverted accidentally.
- Loading previews its effect on aircraft performance and balance.
- Local supply and demand create understandable opportunities without an unlimited arbitrage exploit.

> **Built in simplified form (Releases 5 and 6, December 2026).** One card at the top of the hub's Services area: a
> visited strip's price and one line of what it brings, Buy (tap again to confirm), or why it isn't for sale (the
> practice strips, regional hubs and ports). Owned: income and upkeep counted per completed delivery (never real
> time), a 10% bonus on deliveries to or from it, free gear repairs, up to two upgrades from four (hangar, cargo shed,
> runway lights, fuel depot; one price and one effect each, the hangar and lights shown on generated strips), one
> "Your strips" receipt line that opens to a per-strip breakdown in the hub, selling at a disclosed 60%. Repositioning
> from an owned strip, parked and empty, to another owned strip: a preview (distance, coins by distance and the
> aircraft's burn, game time, arrival hour, light and wind), then confirm; the clock advances; no landing, discovery,
> survey, flight-log flight, delivery or income; logged apart as a reposition and drawn dashed on the map. Home base:
> any owned strip, chosen without moving anything. Numbers in `src/data/bases.js`, rules in `src/bases.js`, save
> version 10.
> **Left out on purpose:** leases and lease terms, operating modes, specialisations, staff, condition and maintenance
> decay, multi-page financial reports and a ledger, traffic simulated over game time, warnings before negative
> consequences (none can happen: coins never go below zero), aircraft condition in repositioning, a time-skip
> simulation beyond the clock and weather, and a spawn-selection screen.

### Release 5 — Airstrip Ownership and Economy

**Scope**
- Add purchase / lease opportunities and acquisition assessments.
- Add airstrip facilities, specialisations, operating modes, condition, and financial reports.
- Add recurring costs and income from locally simulated traffic and demand.
- Add airstrip sale / lease / closure options where allowed.

**Acceptance criteria**
- The player can acquire or lease multiple eligible airstrips.
- Facility upgrades change service availability and are reflected in the world where practical.
- Every owned / operated airstrip has an understandable income and expense breakdown.
- Operating costs and revenue advance on game-world time, not real-world offline time.
- Maintenance and financial systems warn the player before major negative consequences.

### Release 6 — Fast Travel and Base Network

**Scope**
- Add owned-base markers, reposition preview, time and cost calculation, and home-base selection.
- Advance world simulation consistently during a repositioning time skip.
- Integrate aircraft condition, active mission restrictions, and separate flight-log records.

**Acceptance criteria**
- Players can reposition only from a safe parked state to an eligible owned / operated base.
- The player sees and confirms all costs and consequences before travel.
- Fast travel does not award piloted-flight, discovery, survey, landing, or mission progress.
- Aircraft location, game time, economy, weather, and airstrip state remain consistent after repositioning and save / load.
- Players can choose a home base without silently relocating the aircraft.

### Release 7 — Connected Regional Economy

**Scope**
- Expand NPC traffic, recurring routes, settlement needs, regional demand, contracts between bases, and world events.
- Add airstrip specialisations and network-level reporting.

**Acceptance criteria**
- Airstrip location and facilities create distinct operating strategies.
- Player investments visibly change local services and opportunities.
- A developed network creates useful regional contracts and strategic choices.
- The economy remains understandable, balanced, and fully playable offline.

---

## 30. Design Guardrails and Quality Requirements

- **Flying remains the core activity.** Management systems should create reasons to fly and improve preparation, not replace flying with menus.
- **The hub is universal but contextual.** Every landed airstrip provides the same navigation framework, while available services reflect the location.
- **Exploration is earned.** Do not reveal the whole world at the beginning or use arbitrary map completion chores.
- **Beginner progression is protected.** Only beginner missions are available in a new game; advanced work requires meaningful qualifications and capability.
- **No impossible contracts.** Eligibility must be validated centrally against aircraft, payload, equipment, destination, and progression.
- **Ownership has trade-offs.** Airstrips have different demand, geography, operating costs, and strategic value.
- **Fast travel is a convenience, not flight progress.** It cannot grant rewards or discoveries that require actual piloting.
- **Avoid punitive idle costs.** The economy advances on game-world time and should not charge players while they are away from the game.
- **Preserve offline play.** Core ground operations, map discovery, missions, ownership, and economy should work locally without a mandatory network connection.
- **Mobile is first-class.** All operations must be practical with touch input and readable on phone screens.
- **State changes are safe and auditable.** Currency, cargo, missions, ownership, and travel use validated transactions and reliable saving.
- **Expand through data.** New mission templates, cargo types, facility definitions, and location services should be addable without duplicating core logic.

---

## 31. Success Measures

Measure whether these systems improve meaningful engagement and create a satisfying sense of progress. Establish a baseline before setting numeric targets.

### Ground operations
- Time and interaction count to accept a suitable mission and depart.
- Use of the Ground Operations Hub after landing.
- Percentage of key ground tasks completed without returning to the main menu.
- Service availability errors and blocked-action confusion.

### Exploration
- Number of locations sighted, charted, and visited per player.
- Share of flights that include a new discovery or an optional detour.
- Return visits to previously discovered locations.
- Use of map layers, route planning, and exploration contracts.

### Missions and progression
- Mission acceptance, completion, abandonment, and failure by tier.
- Time and number of relevant activities required to unlock each tier.
- Variety of mission categories played.
- Frequency of incompatible or unsuitable mission offers (target: zero).
- Multi-stage mission completion and abandonment.

### Cargo and economy
- Cargo utilisation and trading activity.
- Profitability by cargo type and region.
- Frequency of payload / balance validation failures before departure.
- Currency earned and spent by source and career stage.

### Airstrip ownership and fast travel
- Number of airstrips acquired, leased, upgraded, and operated.
- Profitability and utilisation by airstrip type.
- Facility and specialisation choices.
- Fast-travel usage, cost, destination variety, and subsequent activity.
- Incidents involving incorrect time, location, mission, or economy state after fast travel (target: zero).

Do not optimise for time spent managing menus or chasing repetitive income. The goal is to make the world feel connected, reward exploration, and give every landing a useful purpose.

---

## 32. Relationship to the Existing Roadmap

This addendum gives implementation detail to the existing master-plan pillars for:

- **Living aviation map and discovery** — expanded in Section 22.
- **Mission categories, dynamic events, and career progression** — expanded in Section 23.
- **Cargo and aviation company operations** — expanded in Sections 24 and 25.
- **Airport development and ownership** — expanded in Section 25.
- **Mobile-first interface** — expanded in Section 21.
- **Local-first persistence and economy services** — expanded in Section 28.

The recommended delivery order is Ground Operations Hub, Exploration Map, Mission Control, Cargo Economy, Airstrip Ownership, Fast Travel, and then the connected regional economy. This sequence establishes the user experience and persistent state before adding the more complex simulation and economic interactions.

