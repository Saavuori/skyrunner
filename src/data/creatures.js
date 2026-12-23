// ---------- content: how the great animals behave and what they cost ----------
// Plain data, no logic. What each animal is (its size, speeds, clips, senses, voice) comes with its art, in
// assets/creatures/creatures.json; an island says which live there and where (src/data/epic.js herds, haunts, trails);
// this says how they go about it (src/world/herds.js) and what each graphics tier draws (src/world/creatures.js).
export const VERSION = 2;

// The species, by their art's names, and the ways each differs from the rest:
//   nerve   how it takes an aircraft: "calm" bunches and calls, walks off only from a very low pass; "stand" turns to face
//           it, then trots off; "bolt" runs, the whole herd wheeling; "hunker" stays put; "none" only looks up; "curious"
//           bolts, but comes to look at an aircraft that has stopped
//   rest    seconds a herd stays at a haunt, [least, most]; still: seconds an animal keeps at one thing
//   tilt    how much of the ground's slope it leans with (the two-legged ones half)
//   see     how near (m) an aircraft must come to have seen one, for the finds
//   neck    how far (radians) the head and neck turn to either side to watch something, and how fast (radians a second)
//   feet    how many footfalls a stride, for the sound
// The big lizards (src/life/lizards.js) take things their own way: "slip" makes off to the water one after another; "hold"
// stays, turns to face you, hisses and may rush, stopping short. They also have
//   sizes   the least and the greatest, × the art's own (the dragon 4 m, the iguanas 2 and 1.6 m nose to tail); elder: the
//           first of a group is an old male, this size; coats: the two colours their pictures are multiplied by, each animal
//           somewhere between them
//   lizard  low: how high (m) over the sea they lie at least; span: how far (m) to each side the ground must be fit to lie on
export const SPECIES = {
    sauropod: { nerve: "calm", rest: [150, 330], still: [9, 26], tilt: 1, see: 420, feet: 4, neck: [1.0, 0.45], voice: { kind: "low", hz: 46, secs: 4.2 } },
    sauropod_young: { nerve: "calm", rest: [150, 330], still: [6, 16], tilt: 1, see: 200, feet: 4, neck: [1.0, 0.8], voice: { kind: "low", hz: 88, secs: 2.4 } },
    horned: { nerve: "stand", rest: [120, 280], still: [6, 18], tilt: 1, see: 280, feet: 4, neck: [0.55, 0.9], voice: { kind: "grunt", hz: 74, secs: 1.6 } },
    armoured: { nerve: "hunker", rest: [240, 500], still: [10, 30], tilt: 1, see: 220, feet: 4, neck: [0.4, 0.7], voice: { kind: "grunt", hz: 105, secs: 1.1 } },
    duckbill: { nerve: "bolt", rest: [90, 220], still: [5, 15], tilt: 0.7, see: 330, feet: 2, neck: [1.0, 1.3], voice: { kind: "horn", hz: 150, secs: 1.9 } },
    hunter: { nerve: "none", rest: [60, 150], still: [6, 14], tilt: 0.5, see: 340, feet: 2, neck: [0.8, 1.1], voice: { kind: "roar", hz: 52, secs: 2.8 } },
    runner: { nerve: "curious", rest: [50, 130], still: [2, 7], tilt: 0.5, see: 160, feet: 2, neck: [1.25, 2.6], voice: { kind: "bark", hz: 420, secs: 0.9 } },
    skysail: { nerve: "none", rest: [60, 120], still: [6, 12], tilt: 0, see: 400, feet: 0, neck: [0, 0], voice: { kind: "croak", hz: 310, secs: 1.1 } },
    marine: { nerve: "dive", rest: [60, 120], still: [6, 14], tilt: 0, see: 260, feet: 0, neck: [0, 0], voice: { kind: "moan", hz: 96, secs: 2.6 } },
    dragon: { nerve: "hold", rest: [200, 400], still: [9, 26], tilt: 1, see: 70, feet: 4, neck: [0.85, 0.9], voice: { kind: "hiss", hz: 90, secs: 2.6 }, sizes: [0.9, 1.06], elder: 1.14, coats: [[0.84, 0.86, 0.9], [1.14, 1.0, 0.86]], lizard: { low: 0.7, span: 1.1 } },
    iguana: { nerve: "slip", rest: [200, 400], still: [6, 20], tilt: 1, see: 60, feet: 4, neck: [0.8, 1.6], voice: { kind: "huff", hz: 160, secs: 0.5 }, sizes: [1.2, 1.5], elder: 1.68, coats: [[0.86, 1.0, 0.92], [1.16, 1.0, 0.74]], lizard: { low: 0.4, span: 0.5 } },
    iguana_shore: { nerve: "slip", rest: [200, 400], still: [7, 24], tilt: 1, see: 60, feet: 4, neck: [0.8, 1.6], voice: { kind: "huff", hz: 130, secs: 0.6 }, sizes: [1.28, 1.6], elder: 1.8, coats: [[0.82, 0.88, 0.94], [1.24, 1.0, 0.88]], lizard: { low: 0.35, span: 0.5 } },
};

// Herds.
//   walkOf, runOf   the share of its clip's speed an animal may go to catch up or fall back (its feet keep time)
//   spread          how far apart animals stand, × the art's spacing
//   shuffle         how far (× the spacing) one moves on to when it has cropped a spot
//   flee            seconds a herd runs, and then walks, from what scared it
//   stalk           the hunter: how near (m) before the herd looks at it, before it runs, how near it dares; how often (s)
//                   it charges, and for how long
//   loud            an aircraft at `loud` m/s counts as near as it is; slower and throttled back, up to `quiet` × further off
export const HERD = {
    walkOf: [0.85, 1.15], runOf: [0.85, 1.15], spread: 1, shuffle: [0.6, 1.8], room: 0.25,
    flee: { run: [9, 18], calm: 14 }, stalk: { look: 190, run: 95, near: 105, charge: [55, 120], secs: [12, 18] },
    loud: 50, quiet: 1.5,
};
// The pterosaurs off the walls: they circle, and one or two leave to fly beside an aircraft that comes within `wake` m and
// goes no faster than `most` m/s: `off` m from its wingtip side, a little above and behind; for `stay` s; they peel away
// if it turns towards them harder than `turn` degrees of bank. formed: within this many metres of the place counts as beside
export const ESCORT = { wake: 650, most: 43, leave: 50, off: [21, 3.5, 3], stay: [45, 110], turn: 38, formed: 26, max: 2 };
// The marine reptiles: seconds under and at the surface; how near (m) and low an aircraft sends them down
export const DEEP = { under: [45, 110], up: [50, 110], scare: 110, depth: 3.6 };

// The big lizards. How near a thing is to them is measured to someone on foot; an aircraft counts as this many times nearer
//   craft   parked, standing with its engine running, on the ground or as low, and flying over
//   steep   the slope they lie on at most; room: how far apart, × both their lengths; reach: how far (m) the water may be for
//           them to run to it; deep, afloat: how deep it must be, × their length, to go under in and to swim; under: how deep (m)
//           they go; swim: seconds before they do; hide: and before they come back
//   budget  what a whole group and what it lies on may cost at most, close by, on High
//   hiss    seconds between a dragon's hisses while you stand near
//   rush    a dragon's rush at someone on foot, never at an aircraft: at which share of its warning distance, how far (m) at
//           most, how far short of its nose from you it stops (craft: how near it comes to an aircraft), again: seconds the
//           whole group leaves you alone after one, hiss: seconds it has hissed first (the art's hiss sounds, and the throat is
//           swollen, from 1 s on), closer: how much nearer (m) you have come since the hiss began, out: none this near (m) to
//           where you stepped out of an aircraft; back: how fast it backs off when you come nearer than short, × its walk;
//           leash: and how far (m) from its place in the sun
export const LIZARD = {
    craft: { parked: 1, idling: 1.6, taxi: 2.2, flying: 3.5 },
    steep: 0.55, room: 0.42, reach: 28, deep: 0.28, afloat: 0.13, under: 1.5, swim: [4, 8], hide: [24, 55],
    fold: 0.0045, budget: { triangles: 62000 },
    hiss: [6, 11], rush: { at: 0.7, most: 2.6, short: 1.9, craft: 5.5, again: [60, 75], hiss: 2.6, closer: 0.5, out: 15, back: 1.8, leash: 25 },
};

// What each tier draws: share of each herd; skinned: how many of the nearest are drawn with their skeletons, and within
// what share of the art's distance; lod: the art's distances are multiplied by this; far: nothing beyond (m); shadows:
// real ones within the near cascades (else a soft patch under each, which every tier has); wake: how near an island must be
// before anything is downloaded; pictures: the size of the animals' pictures, × the files' own
export const TIERS = {
    high: { share: 1, skinned: 3, lod: 1, far: 3200, shadows: true, wake: 2500, pictures: 1 },
    balanced: { share: 0.55, skinned: 1, lod: 0.6, far: 2000, shadows: false, wake: 1500, pictures: 0.5 },
};

// ---------- the big lizards of the islands in reach ----------
// The islands before the authored ones have a few animals too, with no trails and nowhere else to go: island: its number
// (src/data/islands.js); the rest as an authored island has it (src/data/epic.js): places from the island's middle, x east,
// z south; seed: where they start. On Home Key both are a short walk from an end of the strip
export const NEARBY = [
    {
        island: 0, seed: 640,
        haunts: { southbeach: { at: [-157, 353], r: 20, do: "rest" }, eastbeach: { at: [249, -355], r: 20, do: "rest" }, bungalow: { at: [56, -440], r: 20, do: "rest" } },
        perches: [
            { id: "searock", at: [-156.7, 356.9], hd: 0.39 }, { id: "searock", at: [-151.6, 357.2], hd: 1.9 }, { id: "searock", at: [-163.5, 358.4], hd: -0.8 },
            { id: "driftlog", at: [248.4, -361.5], hd: 3.31 }, { id: "driftlog", at: [254, -348.6], hd: 3.75 },
        ],
        herds: [
            { species: "iguana_shore", n: 7, haunts: ["southbeach"], stay: true },
            { species: "iguana", n: 5, haunts: ["eastbeach"], stay: true },
            { species: "dragon", n: 1, haunts: ["bungalow"], stay: true, spots: [[56, -440, 2.5]] },
        ],
    },
];
