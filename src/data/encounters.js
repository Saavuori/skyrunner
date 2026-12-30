// The numbers of the director of meetings (src/life/encounters.js). Plain data, no logic.
export const VERSION = 1;
export const ENCOUNTERS = {
    // how often (s, between meetings) under `low` m over the ground and under `high` m; none above that
    every: { low: [13, 22], mid: [35, 60] }, low: 250, high: 600,
    first: [4, 8],                    // the first after this long in the air
    ahead: [8, 15],                    // s along the pilot's way
    // a group is looked at from so many times its height above the ground, and so far off the nose (degrees): it comes into the
    // picture at half its width and leaves at the lower corner. That sets how far from the way it is set down (within `side` m)
    reach: [1.8, 2.5], angle: [18, 35], side: [20, 140], most_side: 2.2,   // (never further than so many times the height)
    lone: 90,                          // m: one by itself is set no further from the way
    crowds: 150, crowd: 40,            // over `crowds` m up only groups of `crowd` and more, or nothing
    overdue: 8, wide: 250,             // s past due with no place on the way: any open one within `wide` m, and they run into view
    rough: 14,                         // s past due: then any dry, level, unwooded ground beside the way will do (bushes or not)
    looks: 2,                          // places looked at closely in one step (the rays are what costs)
    tall: ["giraffe", "elephant", "sauropod"],     // set where no hillside stands behind them: against the sky or water
    startle: 330,                      // m from the aircraft they break into a run, along its way
    under: 200,                        // the animals are at most this far below the aircraft
    hidden: 600,                       // nothing is set down nearer than this unless it cannot be seen there
    behind: 900,                       // a group this far behind and out of view goes back
    room: 32,                          // m round a place that must be open
    open: 0.6,                         // that share of it
    grid: 70,                          // m between the places looked at
    great: 300,                        // s between two of the great ones, at least
    most: { high: 260, balanced: 110 },  // animals set down at any one time
    // the sizes a meeting can have (how many, and how likely)
    sizes: { one: [1, 1, 0.5], few: [3, 7, 1], troop: [14, 26, 4], crowd: [32, 60, 4], great: [100, 130, 1] },
    // (places: "open" ground, the "ford" of a shallow river, "shore" for a beach, "narrow" for a clearing or a bank a few
    // metres wide, "water" for those that wallow; "ledge", a crest or a ledge to be met at the aircraft's own height (high: true). Winterhark, Stillwater and the Choir have no herd animal of their own)
    // island: kind: the groups that wait out of sight (their room, two of a kind so that one can leave while one comes),
    // the sizes it comes in, what it may be doing, the kind of place
    grand: ["blank"],     // one kind at a time there, in turn, as written: the great ones first
    least_px: 24,         // what an animal must cover where it will be met (px at 1440 lines)
    isles: {
        // (no herds to bring over these woods: the birds go up from the crowns, world/birdflocks.js)
        lanternwell: {}, blank: {},
        veilcrown: {
            stag: { pool: [60, 60, 130], sizes: ["one", "few", "troop", "crowd", "great"], doing: ["graze", "walk", "run", "clump", "line"], place: ["open", "ford", "narrow"] },
            buffalo: { pool: [30, 30], sizes: ["one", "few", "troop", "crowd"], doing: ["graze", "walk", "crescent", "dust"], place: ["open", "ford"] },
        },
        highshade: {
            zebra: { pool: [60, 60, 130], sizes: ["few", "troop", "crowd", "great"], doing: ["graze", "walk", "run", "crescent", "line"], place: ["open"] },
            giraffe: { pool: [7, 7], sizes: ["one", "few"], doing: ["graze", "walk", "front", "line"], place: ["open"] },
            elephant: { pool: [14, 14], sizes: ["one", "few", "troop"], doing: ["graze", "walk", "front"], place: ["open"] },
            hippo: { pool: [40, 6], sizes: ["few", "troop", "crowd"], doing: ["graze"], place: ["water"] },
        },
        lanternwell: {
            boar: { pool: [40, 40], sizes: ["few", "troop", "crowd"], doing: ["graze", "walk", "run", "clump", "line"], place: ["open", "narrow"], side: [40, 70] },
        },
        hacklestone: {
            goat: { pool: [26, 26], sizes: ["few", "troop"], doing: ["graze", "walk", "run", "line", "crescent"], place: ["ledge", "open", "narrow"], side: [40, 70], high: true },
        },
        // (side: the great ones are looked at from further off; the hunter keeps to itself, and the lizards are no herds)
        blank: {
            sauropod: { pool: [9, 4], sizes: ["few"], doing: ["graze", "walk", "front", "line"], place: ["open", "ford", "shore"], side: [100, 200] },
            duckbill: { pool: [36, 16], sizes: ["few", "troop", "crowd"], doing: ["graze", "walk", "run", "crescent"], place: ["open", "ford", "shore"], side: [60, 120] },
            horned: { pool: [14, 6], sizes: ["few", "troop"], doing: ["graze", "walk", "crescent", "dust"], place: ["open", "ford"], side: [60, 120] },
            armoured: { pool: [4], sizes: ["few"], doing: ["graze", "walk"], place: ["open"], side: [50, 90] },
            runner: { pool: [16, 16], sizes: ["few", "troop"], doing: ["walk", "run", "clump", "line"], place: ["shore", "open"], side: [40, 70] },
        },
        emberhorn: {
            tortoise: { pool: [46, 10], sizes: ["few", "troop", "crowd"], doing: ["graze", "walk", "clump", "line"], place: ["open"], side: [40, 70] },
            sealion: { pool: [26, 26], sizes: ["few", "troop"], doing: ["graze", "clump", "crescent"], place: ["shore"], side: [40, 70] },
        },
        skyglass: {
            horse: { pool: [44, 18, 18], sizes: ["few", "troop", "crowd"], doing: ["graze", "walk", "run", "line", "front"], place: ["open"], side: [60, 90], coats: [0, 0.99] },
        },
        palesand: {
            camel: { pool: [15, 15, 8], sizes: ["few", "troop"], doing: ["graze", "walk", "front", "line"], place: ["open", "shore"], side: [60, 90] },
        },
    },
};
