// ---------- content: which game this is ----------
// Plain data, no logic: src/mode.js reads it. One switch for the whole game:
//   MODE.free true   free flying: every aircraft and every ordinary airstrip is there from the start, and nothing is
//                    carried, earned, bought or owned. Its progress (where you stand, what you have found) is kept in a
//                    record of its own (src/free.js); the full game's saves are not touched.
//   MODE.free false  the full game
// To try the other one without changing this: ?mode=full or ?mode=free in the address. Bump VERSION when it changes.
export const VERSION = 6;

export const MODE = { free: true };

// Authored islands (data/epic.js, by key) that free flying offers from the start, first in the list and on the map, and
// what the list calls each. The others are left to be found.
export const OPEN_ISLES = { blank: "Dinosaur island" };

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
