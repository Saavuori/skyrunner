// ---------- content: which game this is ----------
// Plain data, no logic: src/mode.js reads it. One switch for the whole game:
//   MODE.free true   free flying: every aircraft and every ordinary airstrip is there from the start, and nothing is
//                    carried, earned, bought or owned. Its progress (where you stand, what you have found) is kept in a
//                    record of its own (src/free.js); the full game's saves are not touched.
//   MODE.free false  the full game
// To try the other one without changing this: ?mode=full or ?mode=free in the address. Bump VERSION when it changes.
export const VERSION = 12;

export const MODE = { free: true };

// Authored islands (data/epic.js, by key) that free flying offers from the start, first in the list (in this order) and on the map,
// and what the list calls each. Any other is left to be found.
export const OPEN_ISLES = {
    blank: "Dinosaur island", emberhorn: "Volcano", lanternwell: "Cave island", winterhark: "Ice fjord", hacklestone: "Stone blades", veilcrown: "Crater lake", choir: "Stone pillars",
    skyglass: "Salt mirror", palesand: "White dunes", highshade: "Umbrella trees", stillwater: "Reef",
};

// The plain islands of the chain that free flying leaves off its map and its list of places, by their numbers: main islands, and
// the practice islands beside them. Nothing is near them to fly to. They are still there to be flown to; one the plane stands
// on, or is being guided to, shows; the full game and old saves keep them all.
export const OFF_CHART = { main: [7, 8, 9, 10, 11, 12, 13, 14], easy: [14] };

// Where the herds are out of sight of such an island's strip (src/meet.js): what the HUD calls them, the animals it leads
// to (data/epic.js herds), where the first of them graze (m from the island's middle; led to until the animals are in),
// how near is there (m); and, where there are none in view of the start, hosts: a few that live on the bank between the strip and the
// river and stay there
export const MEET = { veilcrown: {
    name: "Great stags", species: ["stag", "buffalo"], x: -3535, z: 735, near: 350,
}, emberhorn: {
    name: "Sea lions", species: ["sealion", "tortoise"], x: -2253, z: 2985, near: 350,
}, highshade: {
    name: "Zebras", species: ["zebra", "elephant"], x: -2500, z: 2440, near: 350,
}, blank: {
    name: "Dinosaurs", species: ["sauropod", "duckbill", "horned"], x: 1420, z: -190, near: 350,
    hosts: { say: "Long-necks graze beside the strip, ahead on your left.", haunt: { at: [2571, 212], r: 20, do: "graze" }, herd: { species: "sauropod", n: 3, least: 3, young: 1 } },
} };

// What the aircraft chooser says of each aircraft (data/aircraft.js) in free flying: what it is like to fly, in a line
export const FLY_WORDS = {
    runner: "The all-rounder. Easy to fly, happy almost anywhere.",
    bush: "Big wing and fat tyres for short, rough strips. Slow and steady.",
    tide: "A little flying boat. Lands on the sea, on lakes and on runways.",
    twin: "Two engines and long legs. Fast, heavy, and lands fast too.",
    jet: "A little two-seat jet, more than twice as fast as the rest. Think ahead: the engine wakes slowly.",
    loop: "A little open biplane for loops, rolls and spins. Let go of the stick and it sorts itself out.",
    swift: "A racer with one big engine: the fastest propeller aeroplane, low over the sea and round tight turns. Its wheels fold by themselves.",
    wind: "A motor glider with very long wings. Climb, close the throttle and the engine stops: sail along hills that face the wind and under the clouds.",
    haul: "A big freighter with four engines. Heavy and steady, and yet it lands on any strip, grass too. Think a little ahead: it answers slowly.",
};

// What the title screen (src/ui/title.js) says of each place to start from: what is there and its animals, in a line
export const PLACE_WORDS = {
    home: "A bay of bungalows and boats, a harbour, a lighthouse, and birds that go up with your engine.",
    blank: "A lost valley: long-necks, duck-billed and horned herds, and wings over the walls.",
    emberhorn: "A live volcano and black sand: sea lions, giant tortoises and marine iguanas.",
    lanternwell: "A hall under the island: thousands of bats at dusk, wild boar in the woods.",
    winterhark: "An ice fjord with a calving glacier: penguins, orcas, seals and walruses.",
    hacklestone: "Lanes of stone blades and arches: mountain goats and eagles.",
    veilcrown: "Great falls and a crater lake: stags, buffalo and thousands of birds.",
    choir: "Stone pillars in the sea: clouds of seabirds, dolphins and monkeys.",
    skyglass: "A salt mirror: wild horses and pink flamingos.",
    palesand: "A buried ship in white dunes, camels in file and flamingos.",
    highshade: "Gorges and umbrella trees: elephants, giraffes, zebras and hippos.",
    stillwater: "A reef in clear water: manta rays, turtles and hammerheads.",
};
// and what each aircraft is good for, under its line of character (FLY_WORDS)
export const FLY_GOOD = {
    runner: "Good for: a first flight, and everything after it", bush: "Good for: short and rough strips", tide: "Good for: lagoons, lakes and the open sea",
    twin: "Good for: long hops", jet: "Good for: getting far, fast", loop: "Good for: aerobatics", swift: "Good for: speed, low over the sea",
    wind: "Good for: quiet soaring", haul: "Good for: a big, steady ride",
};
