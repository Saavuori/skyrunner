// ---------- content: what an airstrip offers on the ground ----------
// Plain data, no logic: the ground operations hub (src/ui/hub.js) asks ops.js what the strip it stands on can do, and
// ops.js answers from these tables. Bump VERSION when an entry changes in a way a save or a test should notice.
export const VERSION = 1;

// The facilities a strip can have. name: what the hub calls it; lack: why a service is missing without it.
export const FACILITIES = {
    fuel: { name: "Fuel", lack: "this airstrip has no fuel" },
    hangar: { name: "Hangar", lack: "this airstrip has no hangar" },
    workshop: { name: "Workshop", lack: "this airstrip needs a workshop" },
    cargo: { name: "Cargo shed", lack: "this airstrip has no cargo handling" },
};
// Which facilities each kind of strip has. Every strip in the home archipelago has all of them for now; the world's
// settlements and airfields (docs/MASTER_PLAN_WORLD.md, step 5a-5) will bring strips with fewer.
//   main: an island's own strip; easy: the practice strip on its small companion island
export const STRIPS = {
    main: ["fuel", "hangar", "workshop", "cargo"],
    easy: ["fuel", "hangar", "workshop", "cargo"],
};
// The services and the facility each needs (null: needs none). The hub's areas use them too:
//   refuel fills the tank (free), repair mends the gear after a heavy landing, upgrades and aircraft are bought in the
//   hangar, jobs and loading need the cargo shed, rest waits for the morning
export const SERVICES = {
    refuel: { name: "Refuelling", needs: "fuel" },
    repair: { name: "Gear repairs", needs: "workshop" },
    upgrades: { name: "Upgrades", needs: "hangar" },
    aircraft: { name: "Aircraft sales", needs: "hangar" },
    jobs: { name: "Mission board", needs: "cargo" },
    loading: { name: "Cargo loading", needs: "cargo" },
    rest: { name: "Rest until morning", needs: null },
};
