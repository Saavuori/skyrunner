// ---------- content: Mission Control's contracts ----------
// Plain data, no logic: src/world/contracts.js builds the board from these templates (where each one can go from the
// strip you stand on, what it carries and pays, whether you may take it) and judges the legs as you fly them; the hub
// (src/ui/hub.js) shows the board. docs/MASTER_PLAN_ADDENDUM.md section 23. Bump VERSION when a template changes in a
// way a save or a test should notice (saves keep the template's id, and copy the rest into the contract they hold).
export const VERSION = 1;

// The five difficulty tiers. pay: what the tier's work pays against Beginner's. needs: what opens the tier, on top of
// every lower tier's needs (src/world/contracts.js tierReqs()):
//   missions: contracts completed   xp: experience   quals: qualifications held   reach: islands along the chain reached
//   landings: { good, of }: at least `good` of the last `of` landings butter or good (none firm, none heavy)
export const TIERS = {
    1: { name: "Beginner", pay: 1, desc: "Short flights, light loads, daylight and forgiving deadlines.", needs: {} },
    2: { name: "Intermediate", pay: 1.35, desc: "Longer routes, grass and gravel, passengers, two-leg jobs.",
        needs: { missions: 3, xp: 100, quals: ["checkride"], landings: { good: 3, of: 5 } } },
    3: { name: "Advanced", pay: 1.8, desc: "Crosswinds, heavier loads, emergencies and multi-leg work.",
        needs: { missions: 8, xp: 450, quals: ["unpaved", "glide"], landings: { good: 5, of: 8 }, reach: 3 } },
    4: { name: "Expert", pay: 2.4, desc: "Night flying, remote strips, rescue work and expeditions.",
        needs: { missions: 16, xp: 1300, quals: ["shortfield", "crosswind", "night"], reach: 5 } },
    5: { name: "Legendary", pay: 3.2, desc: "Long expeditions, disaster relief and regional logistics.",
        needs: { missions: 28, xp: 3200, quals: ["mountain", "rescue", "multileg"], reach: 8 } },
};

// Qualifications: each is earned by one training or challenge contract (by), flown with every objective met.
export const QUALS = {
    checkride: { name: "Commercial check ride", by: "check_ride" },
    unpaved: { name: "Grass and gravel strips", by: "grass_checkout" },
    glide: { name: "Engine-failure landings", by: "engine_drill" },
    shortfield: { name: "Short-field landings", by: "shortfield_challenge" },
    crosswind: { name: "Crosswind landings", by: "crosswind_challenge" },
    night: { name: "Night rating", by: "night_rating" },
    mountain: { name: "Mountain and plateau strips", by: "mountain_checkout" },
    rescue: { name: "Rescue operations", by: "rescue_course" },
    multileg: { name: "Multi-leg route planning", by: "route_planning" },
};

// The organisations that put work on the board; reputation is kept with each.
export const ORGS = {
    post: "Island Post", market: "Harbour Market", clinic: "Island Clinic", tours: "Reef Tours", rescue: "Coast Rescue",
    survey: "Survey Office", school: "Flying School", trust: "Reef and Wildlife Trust", works: "Island Works", council: "Island Council",
};

// The categories (docs/MASTER_PLAN_ADDENDUM.md 23.5), each in one of the board's groups (23.2).
export const CATS = {
    cargo: { name: "Cargo and mail", group: "cargo" },
    trade: { name: "Commercial operations", group: "cargo" },
    pax: { name: "Passenger and tourism", group: "pax" },
    medical: { name: "Emergency and medical", group: "medical" },
    sar: { name: "Search and rescue", group: "sar" },
    explore: { name: "Exploration and survey", group: "explore" },
    env: { name: "Environmental", group: "explore" },
    tech: { name: "Technical and aviation", group: "aviation" },
    challenge: { name: "Challenge", group: "aviation" },
    special: { name: "Special operations", group: "special" },
};
// The board's groups, in order (after "Available now", before "Locked")
export const GROUPS = {
    cargo: "Cargo and logistics", pax: "Passenger and tourism", medical: "Emergency and medical", sar: "Search and rescue",
    explore: "Exploration and survey", aviation: "Aviation and challenges", special: "Special operations",
};

// What a leg asks for (a template's legs[].do), and the mission kind it flies as (flight/physics.js, game.js):
//   deliver: carry goods to a strip   pax: passengers, who mind a rough ride   medical: against the clock
//   glide: an examiner who cuts the engine on the way in   fly: land at a strip, empty
//   pass: a low pass over a place (within CHART.near of its coast, below CHART.maxAlt: src/data/discovery.js)
//   sight: find a rumoured place   chart: chart a place (a survey pass)
// load: whether the leg carries a load from its start; land: whether it ends with a landing
export const LEGS = {
    deliver: { kind: "cargo", load: true, land: true },
    pax: { kind: "passengers", load: true, land: true },
    medical: { kind: "medical", load: true, land: true },
    glide: { kind: "glide", load: true, land: true },
    fly: { load: false, land: true },
    pass: { load: false, land: false },
    sight: { load: false, land: false },
    chart: { load: false, land: false },
};

// The objectives a leg can carry, judged on the landing that ends it (src/world/contracts.js judge()). Missing one
// isn't a failure: the leg still pays (less, where the landing itself costs), but the contract is a partial success,
// which halves its completion bonus and experience and earns no qualification. bonus: a share of the leg's pay for
// meeting it, on top of what the landing already pays (game.js).
//   gentle: no firm or heavy touchdown   soft: no heavy touchdown   short: stopped within half the runway
//   straight: touched down straight (under 0.5 m/s of drift)   night: landed after dark
//   fuel: arrived with at least the leg's `fuel` share of the tank   time: within the leg's time limit (medical)
//   comfort: passengers at 95% comfort or more   deadstick: landed without the engine after the examiner's cut
export const OBJECTIVES = {
    gentle: { text: "Land gently: no firm touchdown", bonus: 0 },
    soft: { text: "No heavy landing", bonus: 0 },
    short: { text: "Stop within half the runway", bonus: 0 },
    straight: { text: "Touch down straight", bonus: 0 },
    night: { text: "Land after dark", bonus: 0.15 },
    fuel: { text: "Arrive with {fuel}% fuel left", bonus: 0.2 },
    time: { text: "Arrive within the time limit", bonus: 0 },
    comfort: { text: "Keep the passengers comfortable", bonus: 0 },
    deadstick: { text: "Land dead-stick after the engine cut", bonus: 0 },
};

// What a destination slot may ask of its strip (a template's dest.X):
//   state: known (charted or visited), visited, new (charted, never landed on), lead (rumoured, not yet sighted),
//          sighted (sighted, not charted), unsurveyed (a lead or sighted: not charted yet)
//   surf: its surfaces   short: at most this long (m)   type: island types   high: strip at least this high (m)
//   easy: a practice strip (true) or not (false)   xwind: a usual crosswind of at least this (kt)
//   need: a local need there today (NEEDS)   far: the farthest that fits, not the nearest   near: a slot it lies near
export const STATES = ["known", "visited", "new", "lead", "sighted", "unsurveyed"];

// Local needs: each strip has some of these on a given day (a hash of the strip and the deliveries made so far), so the
// board asks for medicine where the clinic is short, fuel where the drums are low, and so on. chance: a day's odds.
export const NEEDS = {
    medicine: { chance: 0.3, text: "the clinic is short of medicine" },
    food: { chance: 0.35, text: "the store is low on food" },
    parts: { chance: 0.3, text: "an engine is waiting for parts" },
    fuel: { chance: 0.25, text: "the fuel drums are nearly empty" },
    power: { chance: 0.2, text: "the generator has failed" },
    tourists: { chance: 0.35, text: "visitors are waiting for a flight" },
    building: { chance: 0.25, text: "a building site needs materials" },
};

// Pay: a leg pays (base + perKm × its km) × (1 + perCrate × crates beyond the first) × the tier's pay × the template's
// pay, rounded; a contract adds a completion bonus of `bonus` × its legs' pay. XP_PROFILE: experience against the
// control profile (src/data/profiles.js): every profile is judged by the same standards and can earn everything; the
// manual ones earn a little more experience for the same flight.
export const REWARD = { base: 30, perKm: 14, perCrate: 0.6 };
export const XP_PROFILE = { arcade: 1, pilot: 1.2, simulation: 1.25 };

// The board: up to `max` contracts on offer at once (not counting locked ones), `recommended` of them picked out; at
// most `active` contracts held at once. A contract's deadline is its landings plus the template's slack, counted in
// flights flown while it is the one in hand (so it never runs out while you fly another). Giving one up costs
// cancelRep reputation with its organisation; running out of time costs expireRep. cruise (m/s) and perLanding (min)
// make the board's flight-time estimates. landings: how many landing grades the pilot's record keeps.
export const BOARD = { max: 14, recommended: 4, active: 3, cancelRep: 2, expireRep: 3, cruise: 46, perLanding: 1.5, landings: 20 };

// The templates. Each: id, name, cat, tier, org, desc ({A}, {B}, {C} the slots' names; {need} what is needed there),
// dest (the slots and what each needs: STATES and the filters above), legs (do, to: a slot or "home", and for load legs
// goods and crates [least, most]; obj: objectives; time: { per, add } limit in s = km × 1000 / per + add; fuel: the
// share of the tank for the fuel objective), pay, xp, rep, bonus (completion bonus, a share of the legs' pay), slack
// (spare flights before the deadline), and optionally: needs (quals, rep { org: points }, missions; and the aircraft:
// sink, the gear's rated sink in m/s; rough, the most rolling drag on rough strips (the Bush Runner's 0.5)),
// grants (a qualification), night (only offered with darkness falling), effect ("leads": the locals at the last
// strip tell of places further on).
const T = (id, name, cat, tier, org, desc, dest, legs, o = {}) => ({ id, name, cat, tier, org, desc, dest, legs, pay: 1, xp: 10 * tier * tier + 10, rep: tier, bonus: 0.15, slack: 2, ...o });
export const TEMPLATES = [
    // ---- Tier 1: Beginner ----
    T("mail_run", "Mail run", "cargo", 1, "post", "The mail bags for {A}.", { A: { state: "known" } },
        [{ do: "deliver", to: "A", goods: "mail", crates: [1, 2] }], { xp: 20 }),
    T("fresh_fish", "Fresh fish", "cargo", 1, "market", "This morning's catch, iced, for the market at {A}.", { A: { state: "known" } },
        [{ do: "deliver", to: "A", goods: "fresh fish", crates: [1, 3], obj: ["soft"] }], { pay: 1.15, xp: 20 }),
    T("food_supplies", "Food supplies", "cargo", 1, "market", "{A}: {need}. Fly in rice, flour and tins.", { A: { state: "known", need: "food" } },
        [{ do: "deliver", to: "A", goods: "food supplies", crates: [2, 3] }], { pay: 1.1, xp: 25 }),
    T("medicine_delivery", "Medicine delivery", "medical", 1, "clinic", "{A}: {need}. A cool box of medicine, against the clock.", { A: { state: "known", need: "medicine" } },
        [{ do: "medical", to: "A", goods: "medicine", crates: [1, 1], time: { per: 30, add: 110 }, obj: ["time"] }], { pay: 1.3, xp: 25 }),
    T("village_transfer", "Village transfer", "pax", 1, "council", "Two villagers visiting family on {A}. They don't like steep turns.", { A: { state: "known" } },
        [{ do: "pax", to: "A", goods: "passengers", crates: [1, 2], obj: ["comfort"] }], { pay: 1.2, xp: 20 }),
    T("mechanic_ride", "Mechanic's ride", "tech", 1, "works", "A mechanic and her toolbox, for a broken pump on {A}.", { A: { state: "known" } },
        [{ do: "pax", to: "A", goods: "a mechanic", crates: [1, 1] }], { xp: 15 }),
    T("scout_rumour", "Scout a rumour", "explore", 1, "survey", "The locals talk of an island out there. Find it and report back.", { A: { state: "lead" } },
        [{ do: "sight", to: "A" }], { pay: 1.1, xp: 25, slack: 1 }),
    T("chart_island", "Chart an island", "explore", 1, "survey", "Fly low past {A} and chart its coast and runway.", { A: { state: "unsurveyed" } },
        [{ do: "chart", to: "A" }], { pay: 1.2, xp: 30, slack: 1 }),
    T("first_landing", "First landing", "explore", 1, "survey", "Nobody has landed on {A} yet. Open it up.", { A: { state: "new" } },
        [{ do: "fly", to: "A", obj: ["soft"] }], { xp: 25, effect: "leads" }),
    T("check_ride", "Check ride", "tech", 1, "school", "Fly the examiner to {A}. A gentle landing passes the commercial check.", { A: { state: "known" } },
        [{ do: "pax", to: "A", goods: "an examiner", crates: [1, 1], obj: ["gentle"] }], { xp: 30, grants: "checkride", slack: 3 }),
    T("spot_landing", "Spot landing practice", "challenge", 1, "school", "Practise your touchdowns on the long strip at {A}.", { A: { state: "known", easy: true } },
        [{ do: "fly", to: "A", obj: ["gentle", "straight"] }], { pay: 0.8, xp: 20 }),
    T("timed_parcel", "Timed parcel", "challenge", 1, "post", "An urgent parcel for {A}: on time pays extra.", { A: { state: "known" } },
        [{ do: "medical", to: "A", goods: "a parcel", crates: [1, 1], time: { per: 34, add: 90 }, obj: ["time"] }], { xp: 20 }),

    // ---- Tier 2: Intermediate ----
    T("spare_parts", "Spare parts", "cargo", 2, "works", "{A}: {need}. Crated spares, handle with care.", { A: { state: "known", need: "parts" } },
        [{ do: "deliver", to: "A", goods: "spare parts", crates: [2, 3], obj: ["gentle"] }]),
    T("mail_round", "Mail round", "cargo", 2, "post", "Drop the mail at {A}, then fly the outgoing bags on to {B}.", { A: { state: "known" }, B: { state: "known", near: "A" } },
        [{ do: "deliver", to: "A", goods: "mail", crates: [1, 2] }, { do: "deliver", to: "B", goods: "mail", crates: [1, 2] }], { slack: 2 }),
    T("building_materials", "Building materials", "trade", 2, "works", "{A}: {need}. Two loads of cement and timber.", { A: { state: "known", need: "building" } },
        [{ do: "deliver", to: "A", goods: "cement", crates: [2, 4] }, { do: "fly", to: "home" }, { do: "deliver", to: "A", goods: "timber", crates: [2, 4] }], { pay: 1.1, bonus: 0.25 }),
    T("resort_shuttle", "Resort shuttle", "pax", 2, "tours", "Holidaymakers for the beach on {A}: a smooth ride earns a tip.", { A: { state: "known", easy: true } },
        [{ do: "pax", to: "A", goods: "passengers", crates: [2, 3], obj: ["comfort"] }], { pay: 1.3 }),
    T("island_hop_tour", "Island-hop tour", "pax", 2, "tours", "Take a tour group out to {A} and bring them home again.", { A: { state: "known", easy: false } },
        [{ do: "pax", to: "A", goods: "tourists", crates: [2, 3], obj: ["comfort"] }, { do: "pax", to: "home", goods: "tourists", crates: [2, 3], obj: ["comfort"] }], { pay: 1.25, slack: 2 }),
    T("medical_equipment", "Medical equipment", "medical", 2, "clinic", "A new X-ray set for the clinic on {A}. Fragile.", { A: { state: "known" } },
        [{ do: "deliver", to: "A", goods: "medical equipment", crates: [2, 3], obj: ["gentle"] }], { pay: 1.2 }),
    T("missing_boat", "Missing fishing boat", "sar", 2, "rescue", "A boat is overdue near {A}. Search low along its coast, then land and report.", { A: { state: "known" } },
        [{ do: "pass", to: "A" }, { do: "fly", to: "home" }], { pay: 1.3, slack: 1 }),
    T("survey_coast", "Coastline survey", "explore", 2, "survey", "Chart the coasts of {A} and {B} for the new sea chart.", { A: { state: "unsurveyed" }, B: { state: "unsurveyed", near: "A" } },
        [{ do: "chart", to: "A" }, { do: "chart", to: "B" }], { pay: 1.3, slack: 2 }),
    T("chart_runway", "Chart a runway", "explore", 2, "survey", "Chart the strip on {A}, then land on it to check the surface.", { A: { state: "unsurveyed" } },
        [{ do: "chart", to: "A" }, { do: "fly", to: "A", obj: ["soft"] }], { pay: 1.2, effect: "leads" }),
    T("inspection_flight", "Approach inspection", "tech", 2, "works", "Fly low past {A} and {B} to check their approach lights, then come home.", { A: { state: "known" }, B: { state: "known", near: "A" } },
        [{ do: "pass", to: "A" }, { do: "pass", to: "B" }, { do: "fly", to: "home" }]),
    T("repair_parts", "Urgent repair parts", "tech", 2, "works", "A plane is stuck on {A} waiting for a magneto. Quick as you can.", { A: { state: "known" } },
        [{ do: "medical", to: "A", goods: "repair parts", crates: [1, 1], time: { per: 32, add: 100 }, obj: ["time"] }], { pay: 1.2 }),
    T("engine_drill", "Engine-failure drill", "tech", 2, "school", "The examiner will cut the engine on the way into {A}. Glide it down onto the strip.", { A: { state: "known" } },
        [{ do: "glide", to: "A", goods: "an examiner", crates: [1, 1], obj: ["deadstick", "soft"] }], { grants: "glide", slack: 3 }),
    T("grass_checkout", "Grass strip checkout", "challenge", 2, "school", "Land on the unpaved strip at {A} without a firm touchdown.", { A: { state: "known", surf: ["grass", "gravel"] } },
        [{ do: "fly", to: "A", obj: ["gentle"] }], { grants: "unpaved", slack: 3 }),
    T("fuel_challenge", "Fuel-efficiency run", "challenge", 2, "school", "Fly to {A} with at least half the tank left: lean, high and steady.", { A: { state: "known", far: true } },
        [{ do: "fly", to: "A", obj: ["fuel"], fuel: 0.5 }]),
    T("wildlife_survey", "Seabird count", "env", 2, "trust", "Count the seabird colonies: low passes over {A} and {B}, then home.", { A: { state: "known" }, B: { state: "known", near: "A" } },
        [{ do: "pass", to: "A" }, { do: "pass", to: "B" }, { do: "fly", to: "home" }], { pay: 1.1 }),
    T("conservation_supplies", "Conservation supplies", "env", 2, "trust", "Nest boxes and netting for the wardens on {A}.", { A: { state: "known", easy: true } },
        [{ do: "deliver", to: "A", goods: "conservation supplies", crates: [2, 3] }]),

    // ---- Tier 3: Advanced ----
    T("machinery", "Machinery", "cargo", 3, "works", "A diesel pump for the quarry on {A}: heavy, so mind the touchdown.", { A: { state: "known", easy: false } },
        [{ do: "deliver", to: "A", goods: "machinery", crates: [4, 5], obj: ["soft"] }], { needs: { sink: 3.5 } }),
    T("fuel_drums", "Fuel drums", "cargo", 3, "works", "{A}: {need}. Avgas in drums: no hard landings.", { A: { state: "known", need: "fuel" } },
        [{ do: "deliver", to: "A", goods: "fuel drums", crates: [3, 4], obj: ["gentle"] }], { pay: 1.2 }),
    T("patient_evacuation", "Patient evacuation", "medical", 3, "clinic", "Fly to {A}, pick up a patient and bring her to the hospital at home, fast and smooth.", { A: { state: "known" } },
        [{ do: "fly", to: "A" }, { do: "medical", to: "home", goods: "a patient", crates: [1, 1], time: { per: 30, add: 120 }, obj: ["time", "gentle"] }], { pay: 1.3, slack: 1 }),
    T("emergency_generator", "Emergency generator", "medical", 3, "council", "{A}: {need}. A generator and fuel, today.", { A: { state: "known", need: "power" } },
        [{ do: "medical", to: "A", goods: "a generator", crates: [3, 3], time: { per: 30, add: 140 }, obj: ["time"] }], { pay: 1.2 }),
    T("vip_charter", "VIP charter", "pax", 3, "tours", "A hotel owner for {A}. She expects a perfect ride and a perfect landing.", { A: { state: "known" } },
        [{ do: "pax", to: "A", goods: "a VIP", crates: [1, 1], obj: ["comfort", "gentle"] }], { pay: 2, needs: { rep: { tours: 3 } } }),
    T("scheduled_service", "Scheduled service", "pax", 3, "council", "Try out a passenger service: home to {A}, back, and out again.", { A: { state: "known" } },
        [{ do: "pax", to: "A", goods: "passengers", crates: [2, 3] }, { do: "pax", to: "home", goods: "passengers", crates: [2, 3] }, { do: "pax", to: "A", goods: "passengers", crates: [2, 3] }], { bonus: 0.3, slack: 1 }),
    T("stranded_hikers", "Stranded hikers", "sar", 3, "rescue", "Hikers are cut off on {B}. Search its coast low, then fly the rescue kit to {A}.", { A: { state: "known" }, B: { state: "known", near: "A" } },
        [{ do: "pass", to: "B" }, { do: "fly", to: "home" }, { do: "medical", to: "A", goods: "rescue kit", crates: [2, 2], time: { per: 30, add: 130 }, obj: ["time"] }], { pay: 1.3 }),
    T("beacon_search", "Emergency beacon search", "sar", 3, "rescue", "A distress beacon somewhere between {A} and {B}. Search both coasts low.", { A: { state: "known" }, B: { state: "known", near: "A" } },
        [{ do: "pass", to: "A" }, { do: "pass", to: "B" }, { do: "fly", to: "home" }], { pay: 1.4, slack: 1 }),
    T("new_route", "Open a new route", "trade", 3, "market", "Fly a first load of goods to {A}, never landed on, and bring back its traders.", { A: { state: "new" } },
        [{ do: "deliver", to: "A", goods: "trade goods", crates: [2, 3] }, { do: "pax", to: "home", goods: "traders", crates: [1, 2] }], { effect: "leads" }),
    T("supply_contract", "Supply contract", "trade", 3, "market", "Two loads of stores for the shop on {A}, a week's worth.", { A: { state: "known" } },
        [{ do: "deliver", to: "A", goods: "stores", crates: [3, 4] }, { do: "fly", to: "home" }, { do: "deliver", to: "A", goods: "stores", crates: [3, 4] }], { bonus: 0.3 }),
    T("photo_landmarks", "Photo flight", "explore", 3, "survey", "Photograph {A}, {B} and {C} from low down for the new guidebook.", { A: { state: "known" }, B: { state: "known", near: "A" }, C: { state: "known", near: "B" } },
        [{ do: "pass", to: "A" }, { do: "pass", to: "B" }, { do: "pass", to: "C" }], { pay: 1.2 }),
    T("monitoring_flight", "Reef monitoring", "env", 3, "trust", "Survey the reef off {A} and fly home with fuel to spare.", { A: { state: "known", far: true } },
        [{ do: "pass", to: "A" }, { do: "fly", to: "home", obj: ["fuel"], fuel: 0.25 }]),
    T("shortfield_challenge", "Short-field challenge", "challenge", 3, "school", "Land on the strip at {A} and stop within half of it.", { A: { state: "known", short: 520 } },
        [{ do: "fly", to: "A", obj: ["short", "soft"] }], { grants: "shortfield", slack: 3 }),
    T("crosswind_challenge", "Crosswind challenge", "challenge", 3, "school", "{A}'s strip lies across the wind. Crab in and touch down straight.", { A: { state: "known", xwind: 5 } },
        [{ do: "fly", to: "A", obj: ["straight", "soft"] }], { grants: "crosswind", slack: 3 }),
    T("night_rating", "Night rating", "challenge", 3, "school", "Fly to {A} as the light goes and land by the runway lights.", { A: { state: "known" } },
        [{ do: "fly", to: "A", obj: ["night", "soft"] }], { grants: "night", night: true, slack: 2 }),

    // ---- Tier 4: Expert ----
    T("storm_relief", "Storm relief", "medical", 4, "council", "A storm has cut {A} off. Fly in shelter kits, then water.", { A: { state: "known" } },
        [{ do: "deliver", to: "A", goods: "shelter kits", crates: [3, 4] }, { do: "fly", to: "home" }, { do: "medical", to: "A", goods: "drinking water", crates: [3, 4], time: { per: 30, add: 150 }, obj: ["time"] }], { pay: 1.2, bonus: 0.3 }),
    T("rescue_course", "Rescue course", "medical", 4, "rescue", "The rescue exam: blood plasma to {A}, on time and gently.", { A: { state: "known" } },
        [{ do: "medical", to: "A", goods: "blood plasma", crates: [1, 1], time: { per: 34, add: 90 }, obj: ["time", "gentle"] }], { grants: "rescue", slack: 3 }),
    T("remote_rescue", "Remote rescue support", "sar", 4, "rescue", "A rescue team on {A} needs supplies, on a short strip far out.", { A: { state: "known", short: 560, far: true } },
        [{ do: "medical", to: "A", goods: "rescue supplies", crates: [2, 3], time: { per: 30, add: 150 }, obj: ["time", "soft"] }], { pay: 1.2, needs: { quals: ["shortfield"] } }),
    T("night_charter", "Night charter", "pax", 4, "tours", "A late party for {A}, landing by the runway lights.", { A: { state: "known" } },
        [{ do: "pax", to: "A", goods: "passengers", crates: [2, 3], obj: ["night", "comfort"] }], { pay: 1.3, night: true, needs: { quals: ["night"] } }),
    T("wildlife_relocation", "Seabird relocation", "env", 4, "trust", "Crates of young terns for the safe colony on {A}. They feel every bump.", { A: { state: "known" } },
        [{ do: "pax", to: "A", goods: "seabirds", crates: [2, 3], obj: ["comfort", "gentle"] }], { pay: 1.3, needs: { rep: { trust: 4 } } }),
    T("construction_support", "Construction support", "trade", 4, "works", "Steel for the new jetty on {A}, in two heavy loads.", { A: { state: "known", easy: false } },
        [{ do: "deliver", to: "A", goods: "steel", crates: [4, 5], obj: ["soft"] }, { do: "fly", to: "home" }, { do: "deliver", to: "A", goods: "steel", crates: [4, 5], obj: ["soft"] }], { bonus: 0.3, needs: { sink: 3.5 } }),
    T("remote_resupply", "Remote resupply", "trade", 4, "council", "Stores for the far settlement on {A}. Plan your fuel.", { A: { state: "known", far: true } },
        [{ do: "deliver", to: "A", goods: "stores", crates: [3, 4], obj: ["fuel"], fuel: 0.3 }], { pay: 1.2 }),
    T("island_expedition", "Island expedition", "special", 4, "survey", "Chart {A} and {B}, then land the survey team on {B}.", { A: { state: "unsurveyed" }, B: { state: "unsurveyed", near: "A" } },
        [{ do: "chart", to: "A" }, { do: "chart", to: "B" }, { do: "fly", to: "B", obj: ["soft"] }], { pay: 1.3, effect: "leads" }),
    T("mountain_checkout", "Mountain checkout", "challenge", 4, "school", "{A}'s strip is high on the rocks. Land on it without a firm touchdown.", { A: { state: "known", type: ["rocky", "volcanic"] } },
        [{ do: "fly", to: "A", obj: ["gentle"] }], { grants: "mountain", slack: 3 }),
    T("route_planning", "Route-planning challenge", "challenge", 4, "school", "Three deliveries, {A}, {B} and {C}, with no spare flights.", { A: { state: "known" }, B: { state: "known", near: "A" }, C: { state: "known", near: "B" } },
        [{ do: "deliver", to: "A", goods: "mail", crates: [1, 1] }, { do: "deliver", to: "B", goods: "mail", crates: [1, 1] }, { do: "deliver", to: "C", goods: "mail", crates: [1, 1] }], { grants: "multileg", slack: 0 }),

    // ---- Tier 5: Legendary ----
    T("regional_logistics", "Regional logistics", "trade", 5, "market", "Run the region's stores: {A}, {B}, then {C}, and home.", { A: { state: "known" }, B: { state: "known", near: "A" }, C: { state: "known", near: "B" } },
        [{ do: "deliver", to: "A", goods: "stores", crates: [3, 5] }, { do: "deliver", to: "B", goods: "stores", crates: [3, 5] }, { do: "deliver", to: "C", goods: "stores", crates: [3, 5] }, { do: "fly", to: "home", obj: ["soft"] }], { bonus: 0.4 }),
    T("island_evacuation", "Island evacuation", "sar", 5, "rescue", "A volcano is rumbling: bring {A}'s people out, two flights.", { A: { state: "known" } },
        [{ do: "fly", to: "A" }, { do: "pax", to: "home", goods: "evacuees", crates: [3, 4], obj: ["soft"] }, { do: "fly", to: "A" }, { do: "pax", to: "home", goods: "evacuees", crates: [3, 4], obj: ["soft"] }], { bonus: 0.4 }),
    T("lost_expedition", "Lost expedition", "special", 5, "survey", "An expedition went looking for a far island and never came back. Find it, chart it, land, and bring them home.", { A: { state: "unsurveyed", far: true } },
        [{ do: "sight", to: "A" }, { do: "chart", to: "A" }, { do: "fly", to: "A", obj: ["soft"] }, { do: "pax", to: "home", goods: "explorers", crates: [2, 3], obj: ["comfort"] }], { bonus: 0.4, effect: "leads" }),
    T("disaster_response", "Disaster response", "special", 5, "council", "A cyclone has hit {A}. Medicine first, then shelter, then fly the injured out.", { A: { state: "known" } },
        [{ do: "medical", to: "A", goods: "medicine", crates: [2, 2], time: { per: 30, add: 130 }, obj: ["time"] }, { do: "fly", to: "home" }, { do: "deliver", to: "A", goods: "shelter kits", crates: [3, 4] }, { do: "pax", to: "home", goods: "the injured", crates: [2, 3], obj: ["comfort", "gentle"] }], { bonus: 0.4 }),
    T("remote_base", "Remote base", "special", 5, "survey", "Set up a research base on far {A}: equipment, fuel, then the team.", { A: { state: "known", far: true } },
        [{ do: "deliver", to: "A", goods: "base equipment", crates: [4, 5], obj: ["soft"] }, { do: "fly", to: "home" }, { do: "deliver", to: "A", goods: "fuel drums", crates: [3, 4], obj: ["gentle"] }, { do: "fly", to: "home" }, { do: "pax", to: "A", goods: "the research team", crates: [2, 3], obj: ["comfort"] }], { bonus: 0.4, needs: { sink: 3.5 } }),
];
