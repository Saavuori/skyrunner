// The graphics tiers: what each setting draws. The player picks Low, Medium, High or Ultra, or Auto, which tests the
// computer and picks one (render/quality.js). render/tier.js reads all this; nothing else asks which tier is on.
//
// Every table of numbers elsewhere in src/data/ has two entries, "high" (a desktop) and "balanced" (a phone): the
// headset game copies those tables, so their names stay. BASE says which of the two each tier starts from, and OVER
// what a tier changes in them, by table: the numbers given replace the table's own.
export const VERSION = 1;
export const TIERS = ["low", "medium", "high", "ultra"];
export const NAMES = { auto: "Auto", low: "Low", medium: "Medium", high: "High", ultra: "Ultra" };
export const BASE = { low: "balanced", medium: "high", high: "high", ultra: "high" };
// what the player can set by itself, whatever the tier (save.fx: null follows the tier)
export const PARTS = ["shadows", "trees", "grass"];

// What the renderer itself does:
//   pixels    the most screen pixels drawn per CSS pixel, each way (a 4K screen at 200% has 2)
//   shadow    the shadow maps' size; cascades: several maps out to shadowFar (m), else one box round the aircraft
//   waves     the sea's surface moves with its waves, else they only shade it
//   puffs     every cloud drawn, else two of three; walk: how far a pixel may walk through a solid cloud
//   march     the most steps of a ray through a volumetric cloud
//   sister    the parked aircraft beside the strip; rain: the share of the drops
//   gi        light that bounces off the surfaces round it, and thin contact shadows; giSlices: how finely looked for
//   scale     the share of the screen's pixels drawn, each way: the temporal anti-aliasing makes up the rest
//   air       the haze of real air (AIR), else the plain fog
//   aa, ao, bloom, lens, clouds   the effects after the scene is drawn (render/post.js)
export const DRAW = {
    low: { pixels: 1.3, shadow: 1024, shadowFar: 2500, cascades: false, waves: false, puffs: false, walk: 22, march: 180, sister: false, rain: 0.5, air: false, aa: "fxaa", ao: false, bloom: false, lens: true, clouds: false, gi: false, giSlices: 1, scale: 1, cloudDiv: 2 },
    medium: { pixels: 1.25, shadow: 1024, shadowFar: 2500, cascades: true, waves: true, puffs: true, walk: 30, march: 120, sister: true, rain: 1, air: true, aa: "traa", ao: false, bloom: true, lens: true, clouds: true, gi: false, giSlices: 1, scale: 0.75, cloudDiv: 2 },
    high: { pixels: 2, shadow: 2048, shadowFar: 3500, cascades: true, waves: true, puffs: true, walk: 30, march: 180, sister: true, rain: 1, air: true, aa: "traa", ao: true, bloom: true, lens: true, clouds: true, gi: true, giSlices: 1, scale: 0.85, cloudDiv: 2 },
    ultra: { pixels: 2, shadow: 4096, shadowFar: 5000, cascades: true, waves: true, puffs: true, walk: 40, march: 420, sister: true, rain: 1, air: true, aa: "traa", ao: true, bloom: true, lens: true, clouds: true, gi: true, giSlices: 2, scale: 0.9, cloudDiv: 1.6 },
};

export const OVER = {
    low: {},
    high: {
        scenery: { lod0: 160, mesh: 550, whole: 350 },
        biomes: { lod0: 120, mesh: 450, under: 140 },
        groundcover: { radius: 180, fade: 0.45, near: 24, share: 0.16, widen: 2.2, ceiling: 195, max: 48000, lod0: 14 },
        epic: { trees: { mesh: 550, density: 0.9 } },
    },
    medium: {
        scenery: { lod0: 80, mesh: 320, whole: 200, far: 6500, density: 0.8 },
        biomes: { lod0: 60, mesh: 260, rocks: 500, under: 150 },
        groundcover: { radius: 120, fade: 0.45, near: 16, share: 0.16, widen: 2.2, ceiling: 135, max: 22000, lod0: 0 },
        surfaces: { relief: 0 },
        creatures: { skinned: 2, far: 2600 },
        epic: { trees: { imp: 3800, full: 520, mesh: 320, density: 0.8 } },
    },
    ultra: {
        scenery: { lod0: 200, mesh: 800, whole: 500, far: 10000, rocks: { lod0: 220, far: 3000 }, houses: { lod0: 300, far: 5000 } },
        biomes: { lod0: 170, mesh: 650, rocks: 800, under: 170 },
        groundcover: { radius: 260, fade: 0.45, near: 30, share: 0.14, widen: 2.5, ceiling: 275, max: 100000, lod0: 20 },
        creatures: { skinned: 4, far: 4200 },
        epic: { trees: { full: 1000, mesh: 800, density: 0.85 } },
        surfaces: { far: 2200, relief: 7 },
        sights: 2000,
    },
};

// The sea as the desktop tiers draw it (render/sea.js, render/ripples.js, render/lagoon.js); nothing of it moves a float.
//   tiles     the small waves' pictures (as src/data/sea.js SEA.small.tiles, in place of them): their directions all round
//             and most of the steepness in the middle one, or the long crests line up into a fan seen from the air
//   deep      what the deep water's colour is multiplied by (red, green, blue: darker and less blue than Low's)
//   swell     how much of the simulated waves' shading is left far off, fading from .. to (m): from the air a sea is its
//             small waves; the few simulated ones alone are rows
//   sky       how much of the mirrored sky's colour goes to grey, and how much of its light is left
//   lagoon    the shelf and the reef round a warm coast, all in metres: the map's side (size) and its texels a side (map),
//             redrawn after `move` or, when the land has changed, at most every `every` s; land from `land` up; the
//             lagoon's width from least to most, changing over `vary`; bare: how much of the coast has no reef (-1 none, 1
//             all) and `shelf`, the share of the width it keeps; passes through the reef some `passes` apart, `pass` how wide
//             (0 to 1); warm: the sine of the latitude where the coral begins to go and where it is gone; lee: how far
//             upwind land is looked for
export const SEALOOK = {
    tiles: [
        { per: 15, n: 56, len: [6, 55], fan: 1.9, share: 0.08 },
        { per: 113, n: 56, len: [0.7, 6], fan: 1.75, share: 0.5 },
        { per: 719, n: 56, len: [0.07, 0.7], fan: 1.6, share: 0.42 },
    ],
    deep: [1.1, 0.56, 0.47], sky: [0.55, 0.84], swell: [0.3, 250, 2200],
    lagoon: { size: 28000, map: 1024, move: 2500, every: 2, land: 0.2, width: [130, 640], vary: 2600, bare: -0.22, shelf: 0.4, passes: 1100, pass: 0.14, warm: [0.5, 0.62], lee: [150, 400, 900, 1800, 3500] },
};

// The haze as real air has it (render/sky.js hazeOf): what a thing d away loses is 1 - exp(-(near × d + far × d²)), d in lengths of the
// weather's haze (10 km in fair weather). The first part takes the contrast from a hill three kilometres off, the second hides
// the land's edge as the plain fog does. tint: how fast the red, green and blue go: a far dark slope turns blue first
export const AIR = { near: 0.5, far: 0.6, tint: [0.95, 1, 1.12] };

// The frame rates the player can aim for (0: the screen's own), and the one a new game has
export const FPS = [30, 60, 120, 0], FPS_DEFAULT = 60;

// The adaptive resolution (render/quality.js): the GPU may take `full` of a frame's time before the picture is drawn
// smaller, and it is drawn larger again only if that would take less than `free` of it; never below `least` pixels
// per CSS pixel; looked at every `every` seconds.
export const ADAPT = { full: 0.95, free: 0.8, least: 0.7, down: 0.15, up: 0.1, every: 2 };

// Auto's test, in the menu's view of the first start. frames: how many are timed, for at most `secs` seconds (at
// least `few`), after `settle` seconds. cost: the GPU's time on each tier against High, and pixels: how much of it goes
// with the number of pixels; work: the game's own time (the processor's) likewise (docs/PERFORMANCE.md). A tier fits if the
// GPU would take less than `share` of a frame at the player's frame rate, and the game less than `cpu` of it: the rest is
// for forests, rain and clouds the menu does not show.
export const AUTO = { settle: 1.5, frames: 60, few: 8, secs: 5, share: 0.7, cpu: 0.8, pixels: 0.7, cost: { low: 0.35, medium: 0.8, high: 1, ultra: 1.4 }, work: { low: 0.55, medium: 0.85, high: 1, ultra: 1.2 } };
