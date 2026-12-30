// ---------- content: how the great animals behave and what they cost ----------
// Plain data, no logic. What each animal is (its size, speeds, clips, senses, voice) comes with its art, in
// assets/creatures/creatures.json; an island says which live there and where (src/data/epic.js herds, haunts, trails);
// this says how they go about it (src/world/herds.js) and what each graphics tier draws (src/world/creatures.js).
export const VERSION = 7;

// The species, by their art's names, and the ways each differs from the rest:
//   nerve   how it takes an aircraft: "calm" bunches and calls, walks off only from a very low pass; "stand" turns to face
//           it, then trots off; "bolt" runs, the whole herd wheeling; "hunker" stays put; "none" only looks up; "curious"
//           bolts, but comes to look at an aircraft that has stopped
//   rest    seconds a herd stays at a haunt, [least, most]; still: seconds an animal keeps at one thing
//   tilt    how much of the ground's slope it leans with (the two-legged ones half)
//   leash   how far (m) from the haunt nearest it a fleeing herd runs before it swings round, so that it stays in its meadow
//   scale   × the art's own size (they are lost-world islands); step: × the clips' rate, so that the great ones step slower;
//           pale: the colour (linear) of the rare great one a herd list marks pale: true, over the picture's light and dark
//   many: true for those that live in many herds: the far ones are moved less often; sea: true for one that goes into the sea
//           (a herd with surf: a haunt's name gallops there from a low aircraft and hauls out again)
//   bulls: every ninth is this much larger again
//   wade: how deep it goes (m); wallow: the depths it stands at in a haunt that says wallow; deep: how deep it goes when it
//           runs to its surf; yawn: the share of its still moments spent calling is from 0.86 to this; file: walks one behind
//           another; calves: every fifth is this much smaller; salute: all call as one as an aircraft passes (a herd with
//           yawns: true does too, again and again)
//   tall: keeps its head up, grazing seldom
//   over: the deepest it runs across when it flees (2.4; on the way back it wades as deep as any)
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
    sauropod: { coats: [[1.25, 1.32, 1.4], [2.1, 1.75, 1.3]], many: true, scale: 1.45, step: 0.83, nerve: "calm", rest: [150, 330], still: [9, 26], tilt: 1, see: 420, feet: 4, neck: [1.0, 0.45], voice: { kind: "low", hz: 46, secs: 4.2 } },
    sauropod_young: { coats: [[1.25, 1.32, 1.4], [2.1, 1.75, 1.3]], many: true, scale: 1.6, step: 0.8, nerve: "calm", rest: [150, 330], still: [6, 16], tilt: 1, see: 200, feet: 4, neck: [1.0, 0.8], voice: { kind: "low", hz: 88, secs: 2.4 } },
    horned: { coats: [[1.35, 1.38, 1.45], [2.15, 1.75, 1.25]], many: true, scale: 1.37, step: 0.85, nerve: "stand", rest: [120, 280], still: [6, 18], tilt: 1, see: 280, feet: 4, neck: [0.55, 0.9], voice: { kind: "grunt", hz: 74, secs: 1.6 } },
    // the hoofed ones of Veilcrown (art/scripts/creature_def_stag.py, creature_def_buffalo.py)
    stag: { nerve: "bolt", rest: [40, 110], still: [5, 16], tilt: 0.7, see: 260, feet: 4, neck: [1.0, 1.7], many: true, scale: 1.5, step: 0.82, pale: [0.66, 0.6, 0.44], leash: 150, over: 1.5, voice: { kind: "horn", hz: 190, secs: 1.6 } },
    buffalo: { nerve: "stand", rest: [70, 160], still: [7, 22], tilt: 0.8, see: 280, feet: 4, neck: [0.6, 0.9], many: true, scale: 1.5, step: 0.82, leash: 110, over: 1.5, voice: { kind: "low", hz: 82, secs: 2.2 } },
    // Emberhorn's own (creature_def_tortoise.py, creature_def_sealion.py)
    tortoise: { many: true, scale: 2.25, step: 0.85, nerve: "hunker", rest: [150, 320], still: [8, 26], tilt: 1, see: 240, feet: 4, neck: [1.1, 0.7], voice: { kind: "low", hz: 64, secs: 2.8 } },
    sealion: { many: true, sea: true, bulls: 1.5, scale: 1.3, step: 0.9, nerve: "bolt", rest: [200, 420], still: [4, 15], tilt: 0.8, see: 240, feet: 4, neck: [1.0, 1.8], voice: { kind: "bark", hz: 230, secs: 1.4 } },
    // Highshade's own (creature_def_hippo.py, creature_def_elephant.py, creature_def_giraffe.py, creature_def_zebra.py)
    hippo: { many: true, nerve: "bolt", rest: [120, 300], still: [4, 14], tilt: 0.4, see: 240, feet: 4, neck: [0.5, 0.9], scale: 1.3, step: 0.9, wade: 2.2, wallow: [1.55, 2.15], deep: 2.6, yawn: 0.98, voice: { kind: "horn", hz: 90, secs: 2.2 } },
    elephant: { many: true, nerve: "calm", rest: [30, 80], still: [5, 14], tilt: 0.3, see: 420, feet: 4, neck: [0.4, 0.5], step: 0.95, wade: 1.3, file: true, calves: 0.55, salute: true, voice: { kind: "horn", hz: 210, secs: 2.4 } },
    giraffe: { many: true, tall: true, nerve: "calm", rest: [60, 160], still: [6, 18], tilt: 0.3, see: 500, feet: 4, neck: [0.5, 0.6], scale: 1.4, calves: 0.7, voice: { kind: "grunt", hz: 90, secs: 1.0 } },
    zebra: { many: true, dusty: true, nerve: "bolt", rest: [30, 90], still: [4, 12], tilt: 0.7, see: 320, feet: 4, neck: [1.0, 1.7], scale: 1.55, leash: 200, calves: 0.65, voice: { kind: "bark", hz: 300, secs: 0.9 } },
    // Lanternwell's wild boar and her striped young (art/scripts/creature_def_boar.py, creature_def_boar_young.py)
    boar: { many: true, nerve: "bolt", rest: [35, 90], still: [3, 11], tilt: 0.9, see: 240, feet: 4, neck: [0.6, 1.8], scale: 2.85, step: 0.95, leash: 130, over: 0.5, voice: { kind: "grunt", hz: 130, secs: 0.8 } },
    boar_young: { many: true, nerve: "bolt", rest: [35, 90], still: [2, 7], tilt: 0.9, see: 180, feet: 4, neck: [0.6, 2], scale: 1.1, step: 1.25, leash: 130, over: 0.4, voice: { kind: "bark", hz: 520, secs: 0.5 } },
    // Skyglass's wild horses (art/scripts/creature_def_horse.py); coats: from dark bay to pale dun
    horse: { many: true, nerve: "bolt", splash: true, greys: [0.42, 0.43, 0.47], rest: [30, 90], still: [4, 14], tilt: 0.6, see: 300, feet: 4, neck: [1.0, 1.6], scale: 1.6, step: 0.9, leash: 320, over: 1.0, coats: [[0.55, 0.48, 0.46], [1.75, 1.7, 1.55]], voice: { kind: "horn", hz: 420, secs: 1.4 } },
    // Hacklestone's goats (art/scripts/creature_def_goat.py)
    goat: { many: true, nerve: "bolt", rest: [30, 80], still: [4, 12], tilt: 0.8, see: 220, feet: 4, neck: [0.9, 1.6], scale: 1.5, step: 0.95, leash: 90, over: 0.4, voice: { kind: "bark", hz: 330, secs: 0.7 } },
    // Palesand's camels (art/scripts/creature_def_camel.py)
    camel: { many: true, nerve: "bolt", rest: [40, 110], still: [5, 18], tilt: 0.6, see: 300, feet: 4, neck: [0.9, 1.2], scale: 1.7, step: 0.85, leash: 220, over: 0.5, voice: { kind: "low", hz: 120, secs: 1.8 } },
    armoured: { coats: [[0.75, 0.82, 0.72], [1.3, 1.02, 0.78]], many: true, scale: 1.45, step: 0.83, nerve: "hunker", rest: [240, 500], still: [10, 30], tilt: 1, see: 220, feet: 4, neck: [0.4, 0.7], voice: { kind: "grunt", hz: 105, secs: 1.1 } },
    duckbill: { coats: [[1.3, 1.45, 1.2], [2.1, 1.5, 0.95]], many: true, scale: 1.55, step: 0.8, nerve: "bolt", rest: [90, 220], still: [5, 15], tilt: 0.7, see: 330, feet: 2, neck: [1.0, 1.3], voice: { kind: "horn", hz: 150, secs: 1.9 } },
    hunter: { coats: [[0.72, 0.72, 0.78], [1.28, 0.98, 0.76]], many: true, scale: 1.3, step: 0.88, nerve: "none", rest: [60, 150], still: [6, 14], tilt: 0.5, see: 340, feet: 2, neck: [0.8, 1.1], voice: { kind: "roar", hz: 52, secs: 2.8 } },
    runner: { coats: [[0.7, 0.78, 0.8], [1.45, 1.05, 0.66]], far: 3.6, nerve: "curious", rest: [50, 130], still: [2, 7], tilt: 0.5, see: 160, feet: 2, neck: [1.25, 2.6], voice: { kind: "bark", hz: 420, secs: 0.9 } },
    skysail: { nerve: "none", rest: [60, 120], still: [6, 12], tilt: 0, see: 400, feet: 0, neck: [0, 0], voice: { kind: "croak", hz: 310, secs: 1.1 } },
    marine: { nerve: "dive", rest: [60, 120], still: [6, 14], tilt: 0, see: 260, feet: 0, neck: [0, 0], voice: { kind: "moan", hz: 96, secs: 2.6 } },
    dragon: { nerve: "hold", rest: [200, 400], still: [9, 26], tilt: 1, see: 70, feet: 4, neck: [0.85, 0.9], voice: { kind: "hiss", hz: 90, secs: 2.6 }, sizes: [0.9, 1.06], elder: 1.14, coats: [[0.84, 0.86, 0.9], [1.14, 1.0, 0.86]], lizard: { low: 0.7, span: 1.1 } },
    iguana: { nerve: "slip", rest: [200, 400], still: [6, 20], tilt: 1, see: 60, feet: 4, neck: [0.8, 1.6], voice: { kind: "huff", hz: 160, secs: 0.5 }, sizes: [1.2, 1.5], elder: 1.68, coats: [[0.86, 1.0, 0.92], [1.16, 1.0, 0.74]], lizard: { low: 0.4, span: 0.5 } },
    iguana_shore: { nerve: "slip", rest: [200, 400], still: [7, 24], tilt: 1, see: 60, feet: 4, neck: [0.8, 1.6], voice: { kind: "huff", hz: 130, secs: 0.6 }, sizes: [1.28, 1.6], elder: 1.8, coats: [[0.82, 0.88, 0.94], [1.24, 1.0, 0.88]], lizard: { low: 0.35, span: 0.5 } },
};

// How each kind stands together, island by island (src/life/variety.js). groups: [how many, from, to, what]; does: what a
// group of that sort does, and so its shape (one of the list, not its near neighbour's): line, crescent (along water), clump
// (resting close), front (a loose grazing line), pairs (scattered two and two, head to head), ring (the grown ones round the
// young), file (walking one behind another), dust (rolling). keep: the kind keeps to its written places (pools, beaches), the
// odd ones by them; near: for a kind that is company on the island, the haunts it is about
const ANY = ["front", "crescent", "clump", "line", "pairs", "ring"], SMALL = ["front", "clump", "line", "dust"];
export const GROUPS = {
    // The Blank's dinosaurs (the herds placed by hand under the ways a pilot takes give their size, so they stay as written)
    blank: {
        sauropod: { walks: true, groups: [[1, 8, 9, "great"], [1, 4, 4, "troop"], [2, 2, 2, "pair"], [3, 1, 1, "bull"]], does: { any: ["line", "front", "clump"], bull: ["front"], great: ["file", "crescent"] } },
        duckbill: { walks: true, groups: [[1, 30, 36, "great"], [1, 14, 16, "troop"], [3, 4, 8, "family"], [3, 1, 2, "few"]], does: { any: ANY } },
        horned: { walks: true, groups: [[1, 12, 14, "great"], [1, 5, 6, "family"], [3, 1, 2, "few"]], does: { any: ANY, few: ["pairs", "front", "dust"] } },
        runner: { walks: true, groups: [[1, 14, 16, "pack"], [2, 5, 7, "few"]], does: { any: ["clump", "line", "front", "ring"] } },
    },
    veilcrown: {
        stag: { tints: [3, 1], groups: [[1, 140, 150, "great"], [2, 52, 62, "troop"], [2, 20, 26, "troop"], [9, 10, 20, "hinds"], [28, 1, 4, "few"]], does: { any: ANY, great: ["clump"], few: ["pairs", "front", "clump", "line"], hinds: [...ANY, "file"] } },
        buffalo: { tints: [2, 0], groups: [[1, 46, 52, "great"], [1, 12, 12, "string"], [3, 1, 1, "bull"]], does: { any: ["clump", "crescent"], string: ["file"], bull: ["dust", "front"] } },
    },
    emberhorn: {
        tortoise: { tints: [3, 1], groups: [[1, 42, 46, "pool"], [5, 6, 10, "troop"], [46, 1, 3, "few"]], does: { any: ["front", "clump", "line", "pairs"], pool: ["clump"] } },
        sealion: { keep: true, groups: [[1, 100, 115, "colony"], [2, 24, 26, "troop"], [3, 8, 12, "few"], [5, 1, 1, "one"]], does: { any: ["clump", "crescent", "pairs", "line"], colony: ["front"], one: ["front"] } },
        goat: { near: ["t3", "t14"], groups: [[1, 10, 12, "troop"], [3, 1, 4, "few"]], does: { any: SMALL } },
    },
    highshade: {
        zebra: { tight: 2.4, green: true, groups: [[1, 100, 112, "great"], [4, 14, 20, "troop"], [7, 2, 6, "family"]], does: { any: ANY, great: ["crescent"] } },
        giraffe: { tints: [0, 2], groups: [[1, 6, 7, "troop"], [1, 5, 5, "troop"], [1, 3, 3, "troop"], [2, 1, 2, "few"]], does: { any: ["front", "line", "pairs", "clump"], few: ["front", "line"] } },
        elephant: { tints: [2, 0], groups: [[1, 13, 14, "mothers"], [1, 9, 10, "mothers"], [1, 7, 8, "mothers"], [1, 2, 2, "males"], [2, 1, 1, "bull"]], does: { any: ["front", "clump"], mothers: ["file", "ring", "front"], males: ["pairs"], bull: ["dust", "front"] } },
        hippo: { keep: true, groups: [[1, 38, 42, "pool"], [1, 5, 5, "few"], [3, 2, 5, "few"]], does: { any: ["clump", "front", "pairs"], pool: ["clump"] } },
        horse: { near: ["z_sands"], groups: [[1, 14, 20, "troop"], [2, 4, 7, "band"], [1, 1, 1, "one"]], does: { any: SMALL } },
    },
    lanternwell: {
        boar: { groups: [[1, 28, 30, "sounder"], [1, 22, 25, "sounder"], [2, 14, 18, "troop"], [4, 4, 8, "sow"], [4, 1, 2, "lone"]], does: { any: ["front", "clump", "line", "file"], sow: ["file", "front", "clump"], lone: ["dust", "front"] } },
        stag: { near: ["north", "south"], groups: [[1, 14, 18, "hinds"], [2, 3, 7, "few"]], does: { any: ANY } },
    },
    skyglass: { horse: { groups: [[1, 40, 44, "great"], [3, 14, 18, "troop"], [2, 5, 7, "band"], [2, 1, 1, "one"]], does: { any: ANY, great: ["front"], one: ["front"] } } },
    palesand: { camel: { tints: [2, 0], groups: [[3, 13, 15, "troop"], [1, 7, 8, "string"], [1, 3, 3, "oasis"], [2, 1, 1, "stray"]], does: { any: ["front", "clump", "crescent", "line"], string: ["file"], stray: ["front"] } } },
    hacklestone: { goat: { tints: [2, 0], groups: [[1, 12, 14, "troop"], [1, 5, 6, "troop"], [6, 1, 3, "few"]], does: { any: ["front", "clump", "line", "pairs", "crescent"] } } },
};
// the usual way of each island from its first strip (the first two minutes of it): the great crowds keep beside it
export const WAYS = {
    veilcrown: [[-3560, 1100], [-3750, 900], [-2900, 720], [-2100, 640], [-1700, 480], [-900, 200], [-100, -100], [60, -330], [760, 700], [640, 330], [1050, -50], [1475, -500]],
    highshade: [[-1700, 3900], [-1700, 3560], [0, 3000], [1200, 1900], [1200, 1686], [2235, 770], [1300, 1500], [1150, -1420], [300, -300], [-900, 560], [-1250, 760], [-2000, -1000]],
    emberhorn: [[-2250, 2990], [-1984, 3178], [-2500, 1800], [-2150, 1250], [-1900, -650], [-900, -200], [-200, -150], [0, 200], [-30, 500], [-150, 1100], [-450, 1058], [-330, 1033]],
    lanternwell: [[-1560, -1800], [-900, 900], [-1400, 200], [-1100, 400], [-700, -450], [200, -600], [1200, -800], [2300, -400], [2400, 60], [1550, 45], [1200, 64], [850, 72]],
    skyglass: [[1650, -1180], [800, -600], [-700, 500], [-820, 540], [-1500, 2050], [-900, 2250], [-2250, -1500], [-900, -2200], [0, -400], [2500, -1800], [3800, 0], [2500, 2800]],
    palesand: [[-3900, 900], [-3920, 1150], [-2300, 1800], [-1150, 1700], [-600, 800], [-650, 735], [-400, -450], [-1500, -1600], [-1500, -2500], [250, -2400], [2050, -2300], [2900, -900]],
    hacklestone: [[900, 500], [-640, 302], [-330, 300], [0, 300], [330, 228], [129, 85], [0, -8], [-300, -535], [250, -515], [700, -512], [1500, -700], [1800, 400]],
};
// the colour variants (x the picture) worn by the animals of a shared-out herd: the common one, a warm one, a dark one (the
// scarred old bull), a pale gold one, and a white one, rare enough to be a find
export const TINTS = [[1, 1, 1], [1.3, 1.14, 0.94], [0.7, 0.68, 0.7], [1.5, 1.36, 1.08], [2.4, 2.4, 2.45]];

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

// What a running herd throws up (render/dust.js): on land and in the shallows; rate: puffs a second for a whole herd
export const HERD_DUST = {
    land: { colour: [0.42, 0.33, 0.2], thick: 0.42, up: 1.3, fall: 0.2, size: [0.9, 3.6], life: 2.6 },
    water: { colour: [0.72, 0.77, 0.8], thick: 0.34, up: 4.2, fall: 3.6, size: [0.5, 2.6], life: 1.3 },
    // a wader's: flat drops to both sides, and the brown-green trail it churns up; both gone within 2 s
    wade: { colour: [0.62, 0.68, 0.62], thick: 0.55, up: 1.1, fall: 4.5, size: [0.06, 0.16], life: 0.7 },
    foam: { colour: [0.17, 0.16, 0.08], thick: 0.3, up: 0, fall: 0, size: [0.3, 0.7], life: 1.4 },
    rate: 22, near: 1200,
};

// What each tier draws: share of each herd; skinned: how many of the nearest are drawn with their skeletons, and within
// what share of the art's distance; lod: the art's distances are multiplied by this; far: nothing beyond (m); shadows:
// real ones within the near cascades (else a soft patch under each, which every tier has); wake: how near an island must be
// before anything is downloaded; pictures: the size of the animals' pictures, × the files' own
// Seen from the air (src/life/creatures.js): from near[0] to near[1] m an animal's tone moves away from its ground's (ground: × its own
// brightness there, by island; under 1 on light ground, over 1 on dark), its hue gets stronger and it has less of the haze; far ones
// are drawn a little larger (grow: at most so much, from grow.from to grow.to m); the soft shadow under each reaches shade m and lengthens.
// Near by nothing changes.
export const SEEN = {
    near: [100, 400], ground: { emberhorn: 1.9, lanternwell: 1.9, veilcrown: 1.9 }, other: 0.45,
    // (over 1: dark ground. There an animal darker than lift is brought up towards it, never past most x its own; elsewhere it is darkened
    // to other x its own. Far off none is lighter than cap, linear; hue: only the darkened ones gain a little)
    lift: 0.4, most: 1.35, cap: 0.45, hue: 0, haze: 0.67, hazeTo: [1500, 2500],
    grow: { most: 1.35, from: 150, to: 500 }, shade: 1500,
    // the small kinds grow sooner and more, so that they can be made out from the air: true to size at `from` m, `most` times at
    // `to` m and beyond (the great ones stay as above). About their feet, which stay on the ground
    small: { kinds: ["goat", "boar", "boar_young", "tortoise", "horse", "camel"], most: 1.6, from: 60, to: 140 },
};

export const TIERS = {
    high: { share: 1, skinned: 3, lod: 1, far: 3200, shadows: true, wake: 2500, pictures: 1 },
    balanced: { share: 0.55, skinned: 1, lod: 0.6, far: 2000, shadows: false, wake: 1500, pictures: 0.5 },
};

// ---------- the dolphins and the whales ----------
// The animals of the open sea (src/life/pods.js; where they live: src/life/seahomes.js). The planet's tiles of `level` (10: about
// 4 km) may each be home to one school of dolphins and one group of whales, drawn from the world's own streams; `always` are
// those that are there in any world, in the home frame (x east, z south, metres from Home Key).
//   kinds
//     chance  how likely a tile with the right water has them; n: how many, at most; calf: how often a mother has hers with her
//     deep    how deep the water must be at home (m, least and most); shore: how far off the nearest land (m); roam: how far
//             from home they go; wake: how near the eye before they are there at all; floor: water shallower than this turns them
//     see     how near (m) for a find; body: half its length and its half thickness, × its length, where an aircraft meets it
//     call    its voice (src/life/seavoices.js) and seconds between; plume: how high the breath stands (m), and for how long (s)
//   dolphin breath: seconds between breaths; leap: seconds between bouts of leaping, and how many leap in one
//     visit: near: how near (m) something on the water, or low over it, before they come; boat: a boat at anchor; low, slow: an aircraft in the air counts
//             below this height (m) and speed (m/s); stay, rest: seconds they keep it company, and before they come again;
//             ride: up to this speed (m/s) they ride at its bow
//   whales  breaths: how many before a long dive, gap: seconds between them; under: seconds down, depth: how deep (m);
//           off: how far (m) from where they went down they come up; roll, breach: how often, of ten risings
//   clear   what must be coming how low (m) and how fast (m/s), to pass how near (m), for them to go down out of its way
//           boat: no part of a whale is at the surface this near (m) to an aircraft or a boat on the water; rise: nor does one come up
//           within this of it; leap: dolphins leap no nearer; hull: how far (m) from its middle line they keep; run: how far to each
//           side they leave the way of one that takes off or alights
//   boats   half the length of each kind of boat (src/data/scenery.js BOATS), and how much wider (m) to each side than `clear.hull`
//   lane    the water kept free at each strip: metres beyond its ends and to each side of its line
//   owed    over whales' water for this many seconds with none in sight, the next to rise does so ahead, this near (m);
//           dolphin: likewise a school that is further than `from` (m: nobody can see it there) from an aircraft under `low` (m)
//   sight   how deep (m) a shape is still made out from above, in clear water
export const SEA_LIFE = {
    level: 10,
    kinds: {
        dolphin: { chance: 0.6, n: [5, 12], calf: 0.5, deep: [6, 420], shore: [420, 2600], roam: 650, wake: 3000, floor: 3.4, see: 130, reach: 0.45, body: [0.4, 0.085], call: { kind: "whistle", every: [5, 14] }, plume: [1.1, 0.9],
            breath: [16, 38], leap: { every: [35, 90], n: [2, 3] }, visit: { near: 900, boat: 420, low: 45, slow: 48, stay: [70, 160], rest: [50, 100], ride: 9.5 } },
        // the orcas of the ice fjord (SEA_LIFE.always; no tile draws them): an old male and his pod on patrol between the bergs, shallow
        // enough that their white shows through the water. scale: × the art's size; cruise: how deep they swim (m, before the scale);
        // show: within `near` m of the aircraft they come up and one leaps every `every` s; turn: radians a second
        orca: { chance: 0, n: [7, 9], calf: 0, deep: [8, 9000], shore: [0, 1e9], roam: 700, wake: 5000, floor: 8, see: 420, reach: 2.6, body: [0.4, 0.1], call: { kind: "whistle", every: [6, 14] }, plume: [10, 2.3], fine: true, mate: "orcacow", scale: 1.85, cruise: 0.95, turn: 0.14,
            breaths: [8, 14], gap: [2, 6], under: [5, 12], depth: 8, off: [100, 300], roll: 1.5, breach: 0, show: { near: 1100, every: [20, 38] } },
        orcacow: { chance: 0, n: [1, 1], calf: 0, deep: [8, 9000], shore: [0, 1e9], roam: 700, wake: 5000, floor: 8, see: 420, reach: 2.4, body: [0.4, 0.1], call: { kind: "whistle", every: [6, 14] }, plume: [8.5, 2.3], fine: true, scale: 1.6, cruise: 0.95, turn: 0.14,
            breaths: [8, 14], gap: [2, 6], under: [5, 12], depth: 8, off: [100, 300], roll: 1.5, breach: 0 },
        humpback: { chance: 0.62, n: [1, 3], calf: 0.35, deep: [55, 1100], shore: [1300, 1e9], roam: 1500, wake: 5200, floor: 24, see: 420, reach: 4.6, body: [0.4, 0.1], call: { kind: "song", every: [9, 22] }, plume: [4.5, 4],
            breaths: [3, 5], gap: [5, 11], under: [110, 220], depth: 26, off: [300, 700], roll: 3, breach: 1 },
        bluewhale: { chance: 0.42, n: [1, 2], calf: 0, deep: [240, 9000], shore: [2600, 1e9], roam: 2400, wake: 5200, floor: 25, see: 520, reach: 3.8, body: [0.42, 0.07], call: { kind: "deep", every: [14, 30] }, plume: [9.5, 6],
            breaths: [3, 5], gap: [6, 12], under: [130, 260], depth: 30, off: [400, 900], roll: 0, breach: 0 },
    },
    always: [
        { id: "home.sea.dolphin", species: "dolphin", at: [-880, -800], n: 8 },
        // Winterhark's orcas, on the side of the climb-out from its strip: from mark to mark (m from the home) up and down the fjord
        { id: "winterhark.sea.orca", species: "orca", at: [25350, -29850], n: 9, calf: false, patrol: [[-100, 600], [60, 150], [-50, -400], [90, -850], [210, -500], [150, 50], [210, 550], [60, 850]] },
        { id: "blank.sea.bluewhale", species: "bluewhale", at: [25300, -5200], n: 2 },
        { id: "blank.sea.humpback", species: "humpback", at: [32000, 600], n: 2 },
        { id: "veilcrown.sea.humpback", species: "humpback", at: [24900, -2600], n: 2, calf: true },
        { id: "choir.sea.humpback", species: "humpback", at: [25200, 14700], n: 3 },
        { id: "choir.sea.dolphin", species: "dolphin", at: [23700, 7800], n: 10 },
        // (whoever flies straight out from Home Key, either way off its strip or to the east, meets some within a few minutes)
        { id: "home.sea.dolphin.ne", species: "dolphin", at: [1685, -1414], n: 6 },
        { id: "home.sea.dolphin.sw", species: "dolphin", at: [-1500, 2200], n: 10 },
        { id: "home.sea.dolphin.e", species: "dolphin", at: [2900, 100], n: 9 },
        // (right under the climb-out, off the end of the north-east bay)
        { id: "home.sea.dolphin.climb", species: "dolphin", at: [600, -560], n: 8 },
    ],
    clear: { low: 16, fast: 9, dolphin: 9, whale: 34, boat: 30, rise: 170, leap: 12, hull: 2.3, run: 22 },
    boats: { fishing_boat: [5.5, 0.4], sailing_yacht: [6.3, 0], ferry: [14, 1.9], cargo_coaster: [23, 2.8] },
    lane: { beyond: 1500, side: 170 },
    owed: { secs: 150, near: [700, 1200], dolphin: { secs: 45, near: [500, 800], from: 850, low: 320 } },
    sight: 15,
    // what each tier has at most at a time: animals of each kind, points of spray in the air
    tiers: { high: { dolphin: 24, orca: 1, orcacow: 8, humpback: 4, bluewhale: 2, spray: 700 }, balanced: { dolphin: 12, orca: 1, orcacow: 6, humpback: 3, bluewhale: 2, spray: 280 } },
    // the most the sea's animals may cost in one view: draws and triangles (tests/flight.test.js, tests/perf.js)
    budget: { high: { draws: 14, triangles: 75000 }, balanced: { draws: 11, triangles: 30000 } },
};
// ---------- the big lizards of the islands in reach ----------
// The islands before the authored ones have a few animals too, with no trails and nowhere else to go: island: its number
// (src/data/islands.js); the rest as an authored island has it (src/data/epic.js): places from the island's middle, x east,
// z south; seed: where they start. On Home Key both are a short walk from an end of the strip
export const NEARBY = [
    {
        island: 0, seed: 640,
        haunts: { southbeach: { at: [-157, 353], r: 20, do: "rest" }, eastbeach: { at: [249, -355], r: 20, do: "rest" }, bungalow: { at: [58, -432], r: 20, do: "rest" } },
        perches: [
            { id: "searock", at: [-156.7, 356.9], hd: 0.39 }, { id: "searock", at: [-151.6, 357.2], hd: 1.9 }, { id: "searock", at: [-163.5, 358.4], hd: -0.8 },
            { id: "driftlog", at: [248.4, -361.5], hd: 3.31 }, { id: "driftlog", at: [254, -348.6], hd: 3.75 },
        ],
        herds: [
            { species: "iguana_shore", n: 7, haunts: ["southbeach"], stay: true },
            { species: "iguana", n: 5, haunts: ["eastbeach"], stay: true },
            { species: "dragon", n: 1, haunts: ["bungalow"], stay: true, spots: [[58, -432, 2.5]] },   // (clear of the Keeper's Bungalow at [65, -447], also when it backs away from somebody)
        ],
    },
];
