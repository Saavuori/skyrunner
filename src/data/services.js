// ---------- content: what an airstrip offers on the ground ----------
// Plain data, no logic: the ground operations hub (src/ui/hub.js) asks ops.js what the strip it stands on can do, and
// ops.js answers from these tables. Bump VERSION when an entry changes in a way a save or a test should notice.
export const VERSION = 3;

// The facilities a strip can have. name: what the hub calls it; lack: why a service is missing without it.
export const FACILITIES = {
    fuel: { name: "Fuel", lack: "this airstrip has no fuel" },
    hangar: { name: "Hangar", lack: "this airstrip has no hangar" },
    workshop: { name: "Workshop", lack: "this airstrip needs a workshop" },
    cargo: { name: "Cargo shed", lack: "this airstrip has no cargo handling" },
};
// Which facilities each kind of strip has. Every strip in the home archipelago has all of them; the generated world's
// settlements have what their tier gives them (src/data/settlements.js TIERS: a homestead only fuel, a hub all).
//   main: an island's own strip; easy: the practice strip on its small companion island;
//   wild: a gravel bar
export const STRIPS = {
    main: ["fuel", "hangar", "workshop", "cargo"],
    easy: ["fuel", "hangar", "workshop", "cargo"],
    // level ground that nobody made a strip of (src/data/epic.js unmarked): only what somebody left there
    wild: ["fuel"],
};
// The services and the facility each needs (null: needs none). The hub's areas use them too:
//   refuel fills the tank (free), repair mends the gear after a heavy landing, upgrades and aircraft are bought in the
//   hangar, loading cargo needs the cargo shed, rest waits for the morning
export const SERVICES = {
    refuel: { name: "Refuelling", needs: "fuel" },
    repair: { name: "Gear repairs", needs: "workshop" },
    upgrades: { name: "Upgrades", needs: "hangar" },
    aircraft: { name: "Aircraft sales", needs: "hangar" },
    loading: { name: "Cargo loading", needs: "cargo" },
    rest: { name: "Rest until morning", needs: null },
};
