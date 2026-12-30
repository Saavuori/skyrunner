// ---------- the birds of colour and habit ----------
// Told apart from the air by size, colour, wing beat and the way they fly together. KINDS: how each beats its wings (hz; amp,
// rad; glide: [beats, of so many] then it holds them still) and what it cries ([voice, hz, secs]). BIRDS: each island's flocks,
// as entries of its `life` list (src/data/epic.js), with these ways of moving besides:
//   v, line: skeins of `of` [fewest, most] round a ring; gap m between them
//   plunge: wheel over the water and dive into it one after another
//   column: a slowly turning tower of them in warm air, y [foot, top] above the ground
//   murmur: one cloud that changes its shape (ring: its radius)
//   escort: glides beside the aircraft over the open sea
//   pace: a skein that comes up beside it after take-off from the strip at `at`, and leaves it
//   spots: a circle's birds shared among these places [x, y, z]
export const VERSION = 1;

export const KINDS = {
    macaw: { span: 1.15, hz: 2.8, amp: 0.7, call: ["bark", 820, 0.45] },
    pelican: { span: 2.6, hz: 2.0, amp: 0.65, glide: [4, 9] },
    ibis: { span: 1.1, hz: 3.4, amp: 0.75, call: ["grunt", 380, 0.4] },
    frigate: { span: 2.3, hz: 0.5, amp: 0.05 },
    tern: { span: 1.0, hz: 3.6, amp: 0.85, call: ["bark", 1900, 0.3] },
    stork: { span: 2.1, hz: 1.7, amp: 0.45, glide: [3, 12] },
    vulture: { span: 2.7, hz: 0.3, amp: 0.03 },
    puffin: { span: 0.66, hz: 9, amp: 0.9 },
    crane: { span: 2.3, hz: 1.9, amp: 0.6, call: ["horn", 640, 0.8] },
    albatross: { span: 3.4, hz: 0.3, amp: 0.05 },
    starling: { span: 0.42, hz: 7.5, amp: 0.9 },
    egret: { span: 1.3, hz: 2.4, amp: 0.7 },
};

// (short forms: most of an entry is the same for its kind)
const skein = (model, move, n, at, r, y, ring, more) => ({ model, move, n, at, r, y, ring, of: [5, 24], gap: 3.2, speed: 12, size: 1.4, ...more });
const wheel = (model, n, at, r, y, ring, more) => ({ model, move: "circle", abs: true, n, at, r, y, ring, speed: 10, stir: 260, size: 1.45, ...more });
const roost = (model, n, at, r, ring, more) => ({ model, move: "flush", n, at, r, roost: [4, 12], y: [20, 75], ring, speed: 10, wake: 420, size: 1.45, ...more });
const dive = (model, n, at, r, ring, more) => ({ model, move: "plunge", n, at, r, y: [12, 34], ring, speed: 9, size: 1.45, ...more });
const tower = (model, n, at, r, y, ring, more) => ({ model, move: "column", n, at, r, y, ring, speed: 9, size: 1.45, ...more });
const escort = { model: "albatross", move: "escort", n: 1, at: [0, 0], r: 1, size: 1.4 };
const starlings = (ring, up) => ({ model: "starling", move: "murmur", n: 1000, at: along("home", 800, 30), r: 1, y: [up, up], ring: [ring, ring], size: 3, hours: [17, 20.2] });
// (white birds standing about the river horses' pools)
const pool = at => roost("egret", 14, at, 26, [15, 50], { roost: "water", wake: 260, size: 1.4 });

// ---------- along the way out ----------
// Each strip as one leaves it: [x, z, its take-off way (x, z), length, height] from the island's middle. Flocks are laid along
// the first three kilometres at the height one climbs to, one every 180 m on either hand, large enough to be told apart.
export const STRIPS = {
    home: [-2, 34, 0.68, -0.74, 650, 4], veilcrown: [-3560, 330, 0.1, 0.99, 560, 7], blank: [2672, 196, 0.71, -0.71, 420, 47], choir: [1150, -2560, 0.97, 0.24, 640, 8],
    emberhorn: [-2398, 2758, 0.75, 0.66, 520, 4], lanternwell: [-1500, -1950, 0.88, -0.47, 520, 352], stillwater: [2198, 1845, 0.64, -0.77, 500, 2], palesand: [-3560, 420, 0.14, 0.99, 640, 6],
    skyglass: [1750, 1450, 0.57, -0.82, 800, 4], hacklestone: [1510, 890, 0.52, -0.86, 560, 22], winterhark: [-160, 1680, 0.02, -1.0, 500, 4], highshade: [-2790, 2700, 0.69, 0.72, 720, 5],
};
// the place d m on from where the roll starts, `side` m to the right of the way
export const along = (key, d, side) => { const [x, z, dx, dz, len] = STRIPS[key], a = d - len / 2 + 25; return [Math.round(x + dx * a - dz * side), Math.round(z + dz * a + dx * side)]; };
// the height of the usual climb there (300 ft over the strip, reached 1 km out)
export const climb = (key, d) => STRIPS[key][5] + 3 + Math.min(91, Math.max(0, d - 200) * 0.11);
// Each place has its own opening. One flock a row: [kind, how many, m from where the roll starts, m to the right, m above
// the climb, shape]. Shapes: mill (a loose cloud that wheels), line, v, grass (up from the ground as one comes), tower
// (a column beside the way), dive (into the water). No two neighbours alike in size, kind or shape.
const OPEN = {
    home: [["pelican", 7, 170, -48, -14, "line"], ["tern", 60, 330, 55, -30, "dive"], ["ibis", 2, 420, -30, 4, "mill"], ["pelican", 12, 640, 40, -22, "line"], ["egret", 45, 760, -70, -40, "grass"],
        ["frigate", 1, 1000, 26, 18, "mill"], ["tern", 24, 1180, -44, -6, "mill"], ["pelican", 5, 1620, 36, -10, "v"], ["ibis", 90, 1850, -65, -12, "mill"], ["frigate", 3, 2300, 42, 10, "mill"], ["egret", 16, 2560, -38, -5, "line"], ["ibis", 34, 2900, 50, 0, "v"]],
    veilcrown: [["macaw", 34, 190, -35, -4, "mill"], ["macaw", 2, 300, 24, 6, "mill"], ["egret", 9, 520, 60, -35, "grass"], ["macaw", 70, 690, 30, -2, "mill"], ["frigate", 1, 1120, -40, 30, "mill"],
        ["egret", 22, 1270, 48, -14, "line"], ["macaw", 6, 1500, -28, 2, "v"], ["ibis", 110, 1980, 62, -30, "mill"], ["macaw", 3, 2150, -46, 10, "mill"], ["egret", 40, 2620, -55, -20, "mill"], ["macaw", 18, 2950, 35, 4, "v"]],
    blank: [["egret", 5, 160, 40, -30, "grass"], ["crane", 13, 380, -52, 8, "v"], ["vulture", 30, 640, 95, 20, "tower"], ["egret", 1, 760, -26, -6, "mill"], ["crane", 46, 1150, 60, -8, "mill"],
        ["vulture", 2, 1330, -40, 24, "mill"], ["egret", 70, 1760, -70, -35, "mill"], ["crane", 7, 1900, 30, 0, "line"], ["vulture", 4, 2380, 45, 14, "mill"], ["crane", 28, 2700, -55, 6, "v"], ["egret", 11, 3050, 40, -10, "mill"]],
    choir: [["tern", 90, 200, 50, -32, "dive"], ["frigate", 4, 340, -36, 16, "mill"], ["pelican", 9, 610, 30, -26, "line"], ["egret", 1, 900, -28, -4, "mill"], ["tern", 40, 1100, -55, -8, "mill"],
        ["frigate", 14, 1540, 48, 22, "mill"], ["egret", 26, 1700, -42, -18, "v"], ["pelican", 3, 2120, 30, -4, "v"], ["tern", 120, 2450, 65, -35, "dive"], ["frigate", 1, 2700, -34, 6, "mill"], ["egret", 55, 3000, 52, -12, "mill"]],
    emberhorn: [["egret", 27, 180, -45, -16, "grass"], ["macaw", 2, 320, 26, 3, "mill"], ["frigate", 9, 650, 55, 25, "mill"], ["pelican", 6, 850, -38, -20, "line"], ["egret", 80, 1190, 70, -38, "mill"],
        ["macaw", 16, 1400, -30, 0, "mill"], ["frigate", 2, 1900, 35, 8, "mill"], ["egret", 4, 2050, -48, -6, "v"], ["macaw", 50, 2500, 45, -10, "mill"], ["frigate", 1, 2750, -30, 20, "mill"], ["pelican", 11, 3050, 40, -8, "line"]],
    lanternwell: [["macaw", 2, 170, 26, 0, "mill"], ["egret", 36, 310, -55, -28, "grass"], ["macaw", 58, 700, -44, -12, "mill"], ["egret", 1, 860, 24, 5, "mill"], ["macaw", 9, 1210, 40, 2, "v"],
        ["egret", 75, 1450, -68, -45, "mill"], ["frigate", 3, 1920, 38, 28, "mill"], ["macaw", 24, 2080, -34, -4, "mill"], ["egret", 12, 2520, 44, -10, "line"], ["macaw", 4, 2780, -30, 8, "mill"], ["egret", 30, 3100, 50, -22, "mill"]],
    stillwater: [["tern", 110, 190, -55, -28, "dive"], ["pelican", 3, 320, 34, -10, "line"], ["ibis", 64, 650, 58, -34, "grass"], ["tern", 2, 830, -24, 2, "mill"], ["pelican", 14, 1180, -46, -22, "line"],
        ["ibis", 8, 1350, 32, -2, "v"], ["tern", 75, 1800, 60, -30, "dive"], ["pelican", 1, 2000, -30, 6, "mill"], ["ibis", 95, 2420, -62, -18, "mill"], ["tern", 20, 2650, 40, -6, "mill"], ["pelican", 8, 3000, 42, -8, "v"]],
    palesand: [["ibis", 20, 180, 42, -24, "grass"], ["vulture", 1, 350, -30, 8, "mill"], ["stork", 55, 700, -90, 0, "tower"], ["ibis", 3, 880, 28, -3, "mill"], ["vulture", 12, 1250, 58, 26, "mill"],
        ["stork", 6, 1420, -36, -8, "v"], ["ibis", 85, 1880, -64, -28, "mill"], ["vulture", 2, 2060, 34, 4, "mill"], ["stork", 17, 2500, 46, -12, "line"], ["ibis", 38, 2760, -40, -6, "mill"], ["vulture", 5, 3080, 48, 18, "mill"]],
    skyglass: [["crane", 21, 200, -52, -30, "v"], ["ibis", 2, 340, 28, -8, "mill"], ["crane", 5, 660, 34, -44, "line"], ["ibis", 100, 860, -72, -40, "mill"], ["crane", 1, 1200, -30, 12, "mill"],
        ["crane", 37, 1420, 55, -16, "v"], ["ibis", 9, 1850, -38, -52, "grass"], ["crane", 11, 2100, 40, -6, "line"], ["ibis", 48, 2550, 62, -30, "mill"], ["crane", 3, 2750, -32, 2, "mill"], ["crane", 29, 3100, -48, -12, "v"]],
    hacklestone: [["macaw", 15, 180, -40, -10, "grass"], ["vulture", 34, 420, 85, 10, "tower"], ["stork", 2, 640, -30, 4, "mill"], ["macaw", 62, 860, 44, -8, "mill"], ["vulture", 1, 1210, -26, 6, "mill"],
        ["stork", 18, 1420, -55, -20, "v"], ["macaw", 4, 1830, 30, 2, "mill"], ["stork", 44, 2050, -70, 0, "tower"], ["vulture", 7, 2500, 46, 22, "mill"], ["macaw", 26, 2720, -36, -4, "line"], ["stork", 3, 3080, 34, -6, "mill"]],
    winterhark: [["puffin", 120, 190, 20, -40, "mill"], ["crane", 7, 330, -50, 10, "v"], ["puffin", 6, 620, -18, -46, "line"], ["frigate", 1, 800, 30, 8, "mill"], ["tern", 45, 1150, 52, -36, "dive"],
        ["puffin", 80, 1330, -40, -34, "mill"], ["crane", 2, 1800, 34, 0, "mill"], ["puffin", 24, 1980, 28, -20, "line"], ["frigate", 8, 2430, -52, 20, "mill"], ["crane", 33, 2700, 46, 4, "v"], ["tern", 70, 3050, -42, -26, "mill"]],
    highshade: [["ibis", 18, 170, -38, -20, "grass"], ["vulture", 40, 380, 100, 0, "tower"], ["ibis", 2, 620, 28, 2, "mill"], ["vulture", 1, 800, -28, 10, "mill"], ["ibis", 77, 1160, -62, -26, "mill"],
        ["vulture", 26, 1380, -110, 6, "tower"], ["ibis", 11, 1820, 34, -6, "v"], ["vulture", 3, 2040, 40, 16, "mill"], ["ibis", 52, 2480, 58, -20, "mill"], ["vulture", 8, 2720, -44, 4, "mill"], ["ibis", 5, 3060, -30, -4, "line"]],
};
// (and on along the way, as far as a minute takes one, between and beyond those: a lone one, then a crowd, then a few)
const further = key => {
    const h = Object.keys(OPEN).indexOf(key), kinds = [...new Set(OPEN[key].map(r => r[0]))], rows = [];
    for (let i = 0, d = 250; d < 4300; i++) {
        rows.push([kinds[(i + h) % kinds.length], [3, 41, 1, 17, 72, 6, 28, 2, 54, 11][(i * 3 + h) % 10], d, (i % 2 ? 1 : -1) * [22, 56, 34, 72, 44][(i + h) % 5], [-6, 8, -18, 0, 16, -12, 4][(i + h) % 7], ["mill", "mill", "v", "mill", "line"][(i + 2 * h) % 5]]);
        d += [150, 230, 120, 190, 260, 140, 170][(i + h) % 7];
    }
    return rows;
};
const opening = key => {
    const rows = [...OPEN[key], ...further(key)], by = new Map(), out = [];
    for (const [model, n, d, side, up, shape] of rows) {
        const [x, z] = along(key, d, side), y = Math.round(climb(key, d) + up);
        if (shape === "mill" || shape === "line" || shape === "v") {
            const id = model + " " + shape; let e = by.get(id);
            if (!e) by.set(id, e = { model, move: shape === "mill" ? "circle" : shape, abs: true, spots: [], n: 0, at: along(key, 2000, 0), r: 2400, y: [-5, 7], ring: shape === "mill" ? [8, 30] : [38, 60], speed: 9, size: 1.4, gap: model === "puffin" ? 2 : 4, of: [1, 120] });
            e.spots.push([x, y, z, n]); e.n += n;
        }
        else if (shape === "grass") out.push(roost(model, n, [x, z], 8 + Math.round(n / 3), [12, 40], { roost: [0.5, 2], y: [8, 34], wake: 380 }));
        else if (shape === "tower") out.push(tower(model, n, [x, z], 20, [20, 130], [18, 45], {}));
        else out.push(dive(model, n, [x, z], 45, [10, 35], {}));
    }
    return [...by.values(), ...out];
};
// (on a few islands a small skein comes up beside the aircraft after take-off and flies along for a while)
const PACE = { home: ["pelican", 6], veilcrown: ["macaw", 8], skyglass: ["crane", 11], highshade: ["ibis", 7] };
const out = key => [...opening(key), ...PACE[key] ? [{ model: PACE[key][0], move: "pace", n: PACE[key][1], at: along(key, 500, 0), r: 1200, size: 1.4 }] : []];

export const BIRDS = {
    home: [
        ...out("home"),
        skein("pelican", "line", 60, [120, -520], 160, [5, 9], [130, 260], { of: [6, 14], gap: 4.5 }),
        dive("tern", 90, [212, -510], 128, [15, 55], { wet: true }),
        roost("ibis", 260, [330, 180], 110, [30, 110], { roost: [3, 9] }),
        skein("ibis", "v", 140, [260, -100], 240, [30, 70], [200, 380], { of: [12, 40], hours: [16.8, 19.8] }),
        wheel("frigate", 14, [420, -260], 220, [70, 150], [60, 140], { speed: 6 }),
        wheel("tern", 46, [455, -330], 70, [6, 26], [12, 45], {}),
        skein("pelican", "v", 36, [-380, -300], 250, [30, 60], [220, 420], { of: [5, 12], gap: 5 }),
        starlings(55, 110), starlings(40, 118), starlings(70, 102),
        { model: "heron", move: "stand", where: "beach", n: 3, at: [212, -430], r: 130, size: 1.5 },
        escort,
    ],
    veilcrown: [
        ...out("veilcrown"),
        skein("macaw", "v", 70, [-3500, 930], 160, [20, 60], [90, 190], { of: [2, 2], gap: 2.2, speed: 13 }),
        roost("macaw", 120, [-3590, 1050], 110, [30, 110], { roost: [8, 16], size: 1.5 }),
        wheel("macaw", 60, [-2400, 700], 160, [60, 150], [40, 110], { speed: 12 }),
        roost("ibis", 200, [-3600, 560], 110, [30, 100], {}),
        escort,
    ],
    blank: [
        ...out("blank"),
        skein("crane", "v", 120, [2990, -120], 260, [70, 150], [260, 480], { of: [9, 31], gap: 4, speed: 14 }),
        tower("vulture", 26, [2900, 120], 60, [40, 240], [35, 80], {}),
        tower("vulture", 18, [1800, 900], 60, [60, 280], [35, 80], {}),
        skein("crane", "v", 60, [0, 0], 1500, [220, 380], [600, 900], { of: [9, 24], gap: 4, speed: 14 }),
        escort,
    ],
    choir: [
        ...out("choir"),
        wheel("frigate", 60, [1560, -2470], 220, [50, 160], [50, 130], { speed: 6 }),
        dive("tern", 180, [1450, -2660], 150, [20, 60], { wet: true }),
        skein("pelican", "line", 48, [1500, -2450], 200, [6, 10], [180, 340], { of: [5, 12], gap: 4.5 }),
        escort,
    ],
    emberhorn: [
        ...out("emberhorn"),
        wheel("frigate", 45, [-1950, 3150], 200, [50, 150], [50, 130], { speed: 6 }),
        skein("pelican", "line", 56, [-2050, 3080], 220, [6, 10], [180, 340], { of: [5, 14], gap: 4.5 }),
        dive("tern", 120, [520, 4400], 200, [20, 60], { wet: true }),
        roost("macaw", 90, [-2150, 2850], 100, [30, 100], {}),
        escort,
    ],
    lanternwell: [
        ...out("lanternwell"),
        skein("macaw", "v", 60, [-1080, -2170], 200, [30, 90], [110, 220], { of: [2, 2], gap: 2.2, speed: 13 }),
        roost("macaw", 110, [-1120, -2300], 100, [30, 110], { roost: [10, 20] }),
        roost("ibis", 160, [-760, -620], 90, [30, 100], { roost: [8, 16] }),
        wheel("frigate", 24, [-1200, -2050], 180, [420, 500], [60, 130], { speed: 6 }),
        escort,
    ],
    stillwater: [
        ...out("stillwater"),
        dive("tern", 220, [1990, 1600], 180, [20, 70], { wet: true }),
        dive("tern", 160, [2150, -900], 180, [20, 70], { wet: true }),
        skein("pelican", "line", 80, [2450, 1450], 240, [5, 9], [160, 320], { of: [6, 16], gap: 4.5 }),
        roost("ibis", 320, [2500, 1530], 160, [30, 120], { roost: [3, 9] }),
        wheel("frigate", 16, [2500, 1400], 250, [70, 160], [60, 140], { speed: 6 }),
        { model: "heron", move: "stand", where: "beach", n: 8, at: [2150, 1800], r: 420, size: 1.5 },
        escort,
    ],
    palesand: [
        ...out("palesand"),
        tower("stork", 140, [-3400, 1150], 70, [30, 210], [30, 85], {}),
        skein("stork", "v", 60, [-3500, 900], 250, [50, 120], [220, 400], { of: [7, 19], gap: 4 }),
        tower("vulture", 24, [-2900, 1500], 70, [60, 260], [35, 80], {}),
        escort,
    ],
    skyglass: [
        ...out("skyglass"),
        skein("crane", "v", 180, [2150, 850], 300, [30, 110], [220, 480], { of: [9, 31], gap: 4, speed: 14 }),
        skein("crane", "line", 80, [900, 1500], 400, [60, 160], [300, 500], { of: [8, 20], gap: 4, speed: 13 }),
        roost("crane", 150, [2300, 700], 120, [40, 140], { roost: [0.1, 0.6], size: 1.4 }),
        skein("pelican", "v", 40, [1900, 900], 250, [25, 60], [160, 320], { of: [5, 12], gap: 5 }),
        escort,
    ],
    hacklestone: [
        ...out("hacklestone"),
        tower("vulture", 30, [1760, 480], 60, [70, 330], [35, 90], {}),
        tower("vulture", 22, [440, -80], 40, [180, 420], [60, 110], {}),
        tower("stork", 90, [1800, 500], 60, [30, 190], [30, 80], {}),
        roost("macaw", 130, [1780, 560], 90, [30, 100], { roost: [8, 16] }),
        skein("crane", "v", 70, [1500, 300], 400, [180, 320], [280, 500], { of: [9, 23], gap: 4, speed: 14 }),
        escort,
    ],
    winterhark: [
        ...out("winterhark"),
        skein("puffin", "line", 260, [-180, 1150], 220, [3, 12], [70, 220], { of: [4, 30], gap: 1.6, speed: 17, size: 1.5 }),
        dive("tern", 120, [-200, 800], 160, [20, 60], { wet: true }),
        { model: "puffin", move: "flush", n: 320, at: [-30, 1150], r: 90, roost: [1, 5], y: [6, 40], ring: [30, 120], speed: 15, wake: 380, size: 1.5 },
        skein("crane", "v", 60, [-150, 700], 300, [90, 180], [260, 450], { of: [9, 21], gap: 4, speed: 14 }),
        escort,
    ],
    highshade: [
        ...out("highshade"),
        tower("stork", 90, along("highshade", 700, 110), 40, [25, 120], [30, 70], { size: 1.8 }),
        tower("vulture", 40, along("highshade", 1200, -120), 50, [40, 140], [35, 80], { size: 1.7 }),
        skein("stork", "v", 70, [-2300, 3100], 300, [40, 110], [220, 420], { of: [7, 21], gap: 4 }),
        roost("ibis", 220, [-2450, 3250], 110, [30, 110], {}),
        pool([360, 410]), pool([670, 400]), pool([1720, 2100]),
        escort,
    ],
};
