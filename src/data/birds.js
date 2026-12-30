// ---------- the birds of colour and habit ----------
// Told apart from the air by size, colour, wing beat and the way they fly together. KINDS: how each beats its wings (hz; amp,
// rad; glide: [beats, of so many] then it holds them still) and what it cries ([voice, hz, secs]). BIRDS: each island's flocks,
// as entries of its `life` list (src/data/epic.js), with these ways of moving besides:
//   form: flocks that fly as one body, each [x, y, z, how many, shape, ring]: round a ring, all the same way
//   meet: a flock that comes to the aircraft once a flight, `when` s after take-off (how: rise, cross, over, beside)
//   murmur: one cloud that changes its shape (ring: its radius)
//   escort: glides beside the aircraft over the open sea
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
    // the second set
    hornbill: { span: 1.6, hz: 2.4, amp: 0.7, call: ["horn", 300, 0.5] },
    beeeater: { span: 0.48, hz: 6, amp: 0.7, glide: [5, 9], call: ["bark", 2300, 0.2] },
    hoopoe: { span: 0.48, hz: 4.5, amp: 0.9 },
    falcon: { span: 1.1, hz: 3.5, amp: 0.55, glide: [3, 9] },
    swift: { span: 0.46, hz: 9, amp: 0.45, glide: [6, 10], call: ["bark", 3200, 0.2] },
    skua: { span: 1.4, hz: 2.4, amp: 0.6 },
    swan: { span: 2.24, hz: 2.2, amp: 0.6, call: ["horn", 520, 0.6] },
    owl: { span: 1.1, hz: 2.0, amp: 0.7, glide: [3, 8], call: ["low", 240, 0.8] },
    nightjar: { span: 0.6, hz: 3.0, amp: 0.8 },
};

// (short forms)
const roost = (model, n, at, r, ring, more) => ({ model, move: "flush", n, at, r, roost: [4, 12], y: [20, 75], ring, speed: 10, wake: 420, size: 1.45, ...more });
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
    veilcrown: [["swan", 7, 560, -80, -30, "v"], ["macaw", 34, 190, -35, -4, "mill"], ["macaw", 2, 300, 24, 6, "mill"], ["egret", 9, 520, 60, -35, "grass"], ["macaw", 70, 690, 30, -2, "mill"], ["frigate", 1, 1120, -40, 30, "mill"],
        ["egret", 22, 1270, 48, -14, "line"], ["macaw", 6, 1500, -28, 2, "v"], ["ibis", 110, 1980, 62, -30, "mill"], ["macaw", 3, 2150, -46, 10, "mill"], ["egret", 40, 2620, -55, -20, "mill"], ["macaw", 18, 2950, 35, 4, "v"]],
    blank: [["falcon", 1, 260, -34, 12, "line"], ["hornbill", 6, 980, 48, -14, "line"], ["egret", 5, 160, 40, -30, "grass"], ["crane", 13, 380, -52, 8, "v"], ["vulture", 30, 640, 95, 20, "tower"], ["egret", 1, 760, -26, -6, "mill"], ["crane", 46, 1150, 60, -8, "mill"],
        ["vulture", 2, 1330, -40, 24, "mill"], ["egret", 70, 1760, -70, -35, "mill"], ["crane", 7, 1900, 30, 0, "line"], ["vulture", 4, 2380, 45, 14, "mill"], ["crane", 28, 2700, -55, 6, "v"], ["egret", 11, 3050, 40, -10, "mill"]],
    choir: [["swift", 40, 480, -52, 4, "cloud"], ["tern", 90, 200, 50, -32, "dive"], ["frigate", 4, 340, -36, 16, "mill"], ["pelican", 9, 610, 30, -26, "line"], ["egret", 1, 900, -28, -4, "mill"], ["tern", 40, 1100, -55, -8, "mill"],
        ["frigate", 14, 1540, 48, 22, "mill"], ["egret", 26, 1700, -42, -18, "v"], ["pelican", 3, 2120, 30, -4, "v"], ["tern", 120, 2450, 65, -35, "dive"], ["frigate", 1, 2700, -34, 6, "mill"], ["egret", 55, 3000, 52, -12, "mill"]],
    emberhorn: [["hornbill", 4, 250, 38, -10, "line"], ["swift", 34, 760, -46, 8, "cloud"], ["egret", 27, 180, -45, -16, "grass"], ["macaw", 2, 320, 26, 3, "mill"], ["frigate", 9, 650, 55, 25, "mill"], ["pelican", 6, 850, -38, -20, "line"], ["egret", 80, 1190, 70, -38, "mill"],
        ["macaw", 16, 1400, -30, 0, "mill"], ["frigate", 2, 1900, 35, 8, "mill"], ["egret", 4, 2050, -48, -6, "v"], ["macaw", 50, 2500, 45, -10, "mill"], ["frigate", 1, 2750, -30, 20, "mill"], ["pelican", 11, 3050, 40, -8, "line"]],
    lanternwell: [["hornbill", 6, 240, -36, -6, "line"], ["swift", 46, 540, 40, 6, "cloud"], ["macaw", 2, 170, 26, 0, "mill"], ["egret", 36, 310, -55, -28, "grass"], ["macaw", 58, 700, -44, -12, "mill"], ["egret", 1, 860, 24, 5, "mill"], ["macaw", 9, 1210, 40, 2, "v"],
        ["egret", 75, 1450, -68, -45, "mill"], ["frigate", 3, 1920, 38, 28, "mill"], ["macaw", 24, 2080, -34, -4, "mill"], ["egret", 12, 2520, 44, -10, "line"], ["macaw", 4, 2780, -30, 8, "mill"], ["egret", 30, 3100, 50, -22, "mill"]],
    stillwater: [["tern", 110, 190, -55, -28, "dive"], ["pelican", 3, 320, 34, -10, "line"], ["ibis", 64, 650, 58, -34, "grass"], ["tern", 2, 830, -24, 2, "mill"], ["pelican", 14, 1180, -46, -22, "line"],
        ["ibis", 8, 1350, 32, -2, "v"], ["tern", 75, 1800, 60, -30, "dive"], ["pelican", 1, 2000, -30, 6, "mill"], ["ibis", 95, 2420, -62, -18, "mill"], ["tern", 20, 2650, 40, -6, "mill"], ["pelican", 8, 3000, 42, -8, "v"]],
    palesand: [["hoopoe", 4, 260, 34, -20, "line"], ["beeeater", 36, 540, -48, -24, "cloud"], ["falcon", 1, 930, 40, 16, "line"], ["ibis", 20, 180, 42, -24, "grass"], ["vulture", 1, 350, -30, 8, "mill"], ["stork", 55, 700, -90, 0, "tower"], ["ibis", 3, 880, 28, -3, "mill"], ["vulture", 12, 1250, 58, 26, "mill"],
        ["stork", 6, 1420, -36, -8, "v"], ["ibis", 85, 1880, -64, -28, "mill"], ["vulture", 2, 2060, 34, 4, "mill"], ["stork", 17, 2500, 46, -12, "line"], ["ibis", 38, 2760, -40, -6, "mill"], ["vulture", 5, 3080, 48, 18, "mill"]],
    skyglass: [["swan", 9, 270, 46, -44, "v"], ["crane", 21, 200, -52, -30, "v"], ["ibis", 2, 340, 28, -8, "mill"], ["crane", 5, 660, 34, -44, "line"], ["ibis", 100, 860, -72, -40, "mill"], ["crane", 1, 1200, -30, 12, "mill"],
        ["crane", 37, 1420, 55, -16, "v"], ["ibis", 9, 1850, -38, -52, "grass"], ["crane", 11, 2100, 40, -6, "line"], ["ibis", 48, 2550, 62, -30, "mill"], ["crane", 3, 2750, -32, 2, "mill"], ["crane", 29, 3100, -48, -12, "v"]],
    hacklestone: [["swift", 44, 300, 38, -4, "cloud"], ["falcon", 1, 760, -36, 14, "line"], ["macaw", 15, 180, -40, -10, "grass"], ["vulture", 34, 420, 85, 10, "tower"], ["stork", 2, 640, -30, 4, "mill"], ["macaw", 62, 860, 44, -8, "mill"], ["vulture", 1, 1210, -26, 6, "mill"],
        ["stork", 18, 1420, -55, -20, "v"], ["macaw", 4, 1830, 30, 2, "mill"], ["stork", 44, 2050, -70, 0, "tower"], ["vulture", 7, 2500, 46, 22, "mill"], ["macaw", 26, 2720, -36, -4, "line"], ["stork", 3, 3080, 34, -6, "mill"]],
    winterhark: [["skua", 3, 260, -34, -18, "line"], ["swan", 8, 960, 56, -30, "v"], ["puffin", 120, 190, 20, -40, "mill"], ["crane", 7, 330, -50, 10, "v"], ["puffin", 6, 620, -18, -46, "line"], ["frigate", 1, 800, 30, 8, "mill"], ["tern", 45, 1150, 52, -36, "dive"],
        ["puffin", 80, 1330, -40, -34, "mill"], ["crane", 2, 1800, 34, 0, "mill"], ["puffin", 24, 1980, 28, -20, "line"], ["frigate", 8, 2430, -52, 20, "mill"], ["crane", 33, 2700, 46, 4, "v"], ["tern", 70, 3050, -42, -26, "mill"]],
    highshade: [["beeeater", 40, 270, 44, -22, "cloud"], ["hornbill", 5, 730, -40, -12, "line"], ["ibis", 18, 170, -38, -20, "grass"], ["vulture", 16, 1380, 55, 0, "tower"], ["vulture", 18, 1890, -55, 0, "tower"], ["vulture", 40, 380, 100, 0, "tower"], ["ibis", 2, 620, 28, 2, "mill"], ["vulture", 1, 800, -28, 10, "mill"], ["ibis", 77, 1160, -62, -26, "mill"],
        ["vulture", 26, 1380, -110, 6, "tower"], ["ibis", 11, 1820, 34, -6, "v"], ["vulture", 3, 2040, 40, 16, "mill"], ["ibis", 52, 2480, 58, -20, "mill"], ["vulture", 8, 2720, -44, 4, "mill"], ["ibis", 5, 3060, -30, -4, "line"]],
};
// (and on along the way, thinly)
const further = key => {
    const h = Object.keys(OPEN).indexOf(key), kinds = [...new Set(OPEN[key].map(r => r[0]))], rows = [];
    for (let i = 0, d = 500; d < 4300; i++) {
        rows.push([kinds[(i + h) % kinds.length], [13, 24, 9, 17, 31, 11, 20][(i * 3 + h) % 7], d, (i % 2 ? 1 : -1) * [52, 86, 64, 102, 74][(i + h) % 5], [-6, 8, -18, 0, 16, -12, 4][(i + h) % 7]]);
        d += [340, 520, 280, 440, 600, 320, 400][(i + h) % 7];
    }
    return rows;
};
// how each kind flies together: the places [back, side, up] of n birds, a wingspan and a half to four apart
const SHAPE = { hornbill: "pairs", beeeater: "cloud", hoopoe: "pairs", falcon: "line", swift: "cloud", skua: "line", swan: "v", owl: "pairs", nightjar: "pairs", ibis: "line", pelican: "double", crane: "v", tern: "cloud", macaw: "pairs", egret: "line", vulture: "spiral", stork: "v", frigate: "v", puffin: "cloud" };
export function formation(model, n, shape = SHAPE[model] || "line") {
    const g = KINDS[model].span * 2.6, out = [];
    for (let i = 0; i < n; i++) {
        const rank = i + 1 >> 1, side = i % 2 ? 1 : -1, wave = ((i * 7) % 11 - 5) / 11;
        if (shape === "line") out.push([i * g * 0.9, (i % 5 < 3 ? i % 5 : 5 - i % 5) * g * 0.55 + wave * g * 0.3, wave * g * 0.25]);
        // (pelicans: two files, wing tips almost touching)
        else if (shape === "double") out.push([(i >> 1) * g * 0.62, (i % 2) * g * 0.66 + wave * g * 0.08, wave * g * 0.06]);
        else if (shape === "v") out.push([rank * g * 0.85, side * rank * g * 0.8, wave * g * 0.2]);
        else if (shape === "pairs") { const p = i >> 1; out.push([p * g * 2.6 + (i % 2) * 0.3, (i % 2) * g * 0.75 + ((p * 5) % 7 - 3) * g * 0.8, ((p * 3) % 5 - 2) * g * 0.4]); }
        else if (shape === "spiral") out.push([i * 17, 0, i * 3.6]);
        else {
            // (a dense cloud, leaning over: rows and ranks of it, a little out of true)
            const a = i % 4, b = (i >> 2) % 3, c = Math.floor(i / 12);
            out.push([c * g * 1.3 + wave * g * 0.5, (a - 1.5 + b * 0.35) * g * 1.1, b * g * 0.8 + a * g * 0.35 + wave * g * 0.3]);
        }
    }
    return out;
}
const opening = key => {
    const by = new Map();
    for (const [model, n, d, side, up, shape] of [...OPEN[key], ...further(key)]) {
        const [x, z] = along(key, d, side), y = Math.round(climb(key, d) + up), column = SHAPE[model] === "spiral" || shape === "tower";
        let e = by.get(model);
        if (!e) by.set(model, e = { model, move: "form", flocks: [], n: 0, at: along(key, 2000, 0), r: 2600, speed: 10, size: 1.4 });
        const many = column ? Math.min(18, Math.max(12, n)) : Math.min(model === "tern" || model === "puffin" ? 48 : model === "macaw" ? 16 : 22, Math.max(model === "falcon" || model === "hoopoe" ? 1 : 5, n));
        // (swifts tear round in screaming parties: tight rings, fast)
        if (model === "swift") e.speed = 24;
        e.flocks.push([x, column ? Math.max(20, y - 30) : y, z, many, column ? "spiral" : SHAPE[model], column ? 26 : model === "swift" ? 22 + d % 17 : 70 + (d * 7 + Math.abs(side)) % 90]);
        e.n += many;
    }
    return [...by.values()];
};
// ---------- the meetings ----------
// A few flocks that come to the aircraft in the first minute, near enough for wings and beaks: [kind, how many, how, s after
// take-off, which side].
const MEET = {
    home: [["ibis", 11, "rise", 2, 1], ["frigate", 5, "over", 14, -1], ["egret", 9, "cross", 32, 1], ["pelican", 6, "skim", 5, -1]],
    veilcrown: [["macaw", 8, "cross", 3, 1], ["egret", 9, "rise", 17, -1], ["macaw", 10, "beside", 32, 1], ["ibis", 13, "over", 50, -1]],
    blank: [["egret", 8, "rise", 2, -1], ["crane", 9, "over", 18, 1], ["vulture", 4, "cross", 38, -1]],
    choir: [["pelican", 7, "skim", 3, 1], ["tern", 20, "rise", 20, -1], ["frigate", 5, "cross", 40, 1]],
    emberhorn: [["egret", 10, "rise", 2, 1], ["macaw", 8, "over", 18, -1], ["pelican", 7, "skim", 37, 1]],
    lanternwell: [["macaw", 8, "rise", 2, -1], ["egret", 9, "cross", 19, 1], ["macaw", 6, "over", 40, -1]],
    stillwater: [["ibis", 20, "rise", 2, 1], ["pelican", 8, "skim", 6, -1], ["tern", 24, "cross", 34, 1], ["ibis", 15, "over", 50, -1]],
    palesand: [["ibis", 13, "rise", 2, -1], ["stork", 7, "over", 18, 1], ["vulture", 4, "cross", 38, -1]],
    skyglass: [["ibis", 12, "cross", 4, -1], ["crane", 11, "beside", 18, 1], ["crane", 9, "over", 40, -1]],
    hacklestone: [["macaw", 10, "rise", 2, 1], ["stork", 7, "cross", 18, -1], ["vulture", 4, "over", 38, 1]],
    winterhark: [["puffin", 24, "under", 4, -1], ["crane", 9, "cross", 17, 1], ["frigate", 5, "over", 36, -1]],
    highshade: [["ibis", 14, "rise", 2, 1], ["vulture", 5, "cross", 16, -1], ["ibis", 11, "beside", 30, 1], ["stork", 7, "over", 48, -1]],
};
const meetings = key => MEET[key].map(([model, n, how, when, side]) => ({ model, move: "meet", how, when, side, n, at: along(key, 500, 0), r: 1500, size: 1.4 }));
// (over woods, where no herd can stand: up from the crowns ahead of the aircraft when the director of meetings asks)
const CROWNS = { veilcrown: ["macaw", "hornbill"], lanternwell: ["macaw", "hornbill"], blank: ["hornbill", "macaw"] };
const crowns = key => (CROWNS[key] || []).map((model, i) => ({ model, move: "meet", how: "crowns", n: i ? 14 : 24, when: 0, side: 1, at: along(key, 500, 0), r: 1500, size: 1.4 }));
// (and at dusk the night's own come out)
const dusk = (key, model, d, side) => { const [x, z] = along(key, d, side); return { model, move: "form", flocks: [[x, Math.round(climb(key, d) - 14), z, 2, "pairs", 45]], n: 2, at: [x, z], r: 900, speed: 7, size: 1.4, hours: [18.2, 20.5] }; };
const out = key => [...opening(key), ...meetings(key), ...crowns(key)];

export const BIRDS = {
    home: [...out("home"), starlings(34, 108), starlings(26, 112), starlings(42, 104), { model: "heron", move: "stand", where: "beach", n: 3, at: [212, -430], r: 130, size: 1.5 }, escort],
    veilcrown: [...out("veilcrown"), dusk("veilcrown", "owl", 420, -40), escort],
    blank: [...out("blank"), escort],
    choir: [...out("choir"), escort],
    emberhorn: [...out("emberhorn"), escort],
    lanternwell: [...out("lanternwell"), dusk("lanternwell", "owl", 340, 36), dusk("lanternwell", "nightjar", 700, -40), escort],
    stillwater: [...out("stillwater"),
        // (terns wheeling low over the fish and the shoals)
        { model: "tern", move: "form", flocks: [[95, 18, 467, 40, "cloud", 28], [-528, 18, 964, 24, "cloud", 26], [1976, 18, 1443, 14, "cloud", 24], [1467, 18, 1088, 18, "cloud", 30], [1346, 18, 666, 11, "cloud", 22]], n: 107, at: [700, 900], r: 1900, speed: 9, size: 1.4 }, { model: "heron", move: "stand", where: "beach", n: 8, at: [2150, 1800], r: 420, size: 1.5 }, escort],
    palesand: [...out("palesand"), dusk("palesand", "nightjar", 320, 34), escort],
    skyglass: [...out("skyglass"), escort],
    hacklestone: [...out("hacklestone"), escort],
    winterhark: [...out("winterhark"), escort],
    highshade: [...out("highshade"), pool([360, 410]), pool([670, 400]), pool([1720, 2100]), escort],
};
