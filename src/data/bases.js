// ---------- content: owning airstrips, and repositioning between them ----------
// Plain data, no logic: src/bases.js turns these into a strip's price, what it brings and costs a delivery, its
// upgrades and what a reposition (fast travel between your strips) costs; the hub (src/ui/hub.js) shows them.
// docs/MASTER_PLAN_ADDENDUM.md sections 25 and 26, built in a simplified form. Bump VERSION when a number changes in
// a way a save or a test should notice (an owned strip keeps its upgrades; prices and incomes are worked out afresh).
export const VERSION = 1;

// What each kind of strip is as a business: the generated world's settlement tiers (src/data/settlements.js TIERS),
// an island's own strip ("island") and the practice strips ("practice").
//   price: what the strip's price is multiplied by; demand: what the income a delivery is multiplied by (the busier
//   the place, the more traffic its strip sees: a remote homestead earns less than its upkeep, a town well over it)
//   sale: false for a strip that can't be bought, with why (one short sentence, shown in the hub)
//   far: (islands) the share of demand lost for each island further along the chain, down to floor: the far islands
//   see fewer pilots, so a strip out there earns less but makes a base far out
export const KINDS = {
    island: { price: 1.2, demand: 1.4, far: 0.05, floor: 0.3 },
    practice: { sale: false, why: "The flying school runs the practice strips." },
    homestead: { price: 0.6, demand: 0.3 },
    outpost: { price: 0.8, demand: 0.5 },
    fishing: { price: 0.9, demand: 0.8 },
    village: { price: 1, demand: 1 },
    town: { price: 1.6, demand: 2 },
    hub: { sale: false, why: "The town runs its regional hub." },
    port: { sale: false, why: "The port authority runs this strip." },
};

// A strip's price: (base + perM × its runway's length in m + what each of its facilities adds) × its kind's price,
// rounded to `round` coins. Selling gives back `sell` of what was paid for it and its upgrades.
export const PRICE = { base: 300, perM: 0.8, facility: { fuel: 100, cargo: 200, workshop: 250, hangar: 400 }, round: 10, sell: 0.6 };

// Every delivery you complete, anywhere, each strip you own earns income × its kind's demand (rounded) plus its
// upgrades' income, and costs upkeep: base + perFacility for each facility it has, plus its upgrades' upkeep. Counted
// in deliveries, never in real time: nothing is charged while the game is closed.
export const INCOME = { base: 18 };
export const UPKEEP = { base: 6, perFacility: 2 };
// A delivery that starts or ends at a strip you own pays `share` more (of its quote, rounded)
export const BONUS = { share: 0.1 };

// The upgrades an owned strip can have, at most MAX_FIXES of them. Each has one price and one effect:
//   adds: a facility it gives the strip (src/data/services.js FACILITIES), offered only where the strip lacks it;
//   model: the airfield building (src/data/scenery.js AIRFIELD) that then stands there at a generated strip
//   lights: edge lights and PAPI, offered only at a strip without them (a generated strip below a town)
//   income: what it adds to the strip's income a delivery
//   upkeep: what it adds to the strip's upkeep a delivery
export const MAX_FIXES = 2;
export const FIXES = [
    { id: "hangar", name: "Hangar", cost: 600, upkeep: 3, adds: "hangar", model: "hangar", desc: "Upgrades and aircraft sales here." },
    { id: "cargo", name: "Cargo shed", cost: 300, upkeep: 2, adds: "cargo", desc: "Cargo can be loaded here." },
    { id: "lights", name: "Runway lights", cost: 400, upkeep: 2, lights: true, desc: "Edge lights and PAPI: the strip is lit at night." },
    { id: "depot", name: "Fuel depot", cost: 500, upkeep: 2, income: 12, desc: "Sells fuel to passing pilots: +12 a delivery." },
];

// Repositioning: a hop on paper between two strips you own, the aircraft flown there by a ferry pilot. It costs
// (base + perKm × km) × the aircraft's fuel burn (src/data/aircraft.js burn), rounded to `round` coins, and takes
// hours + km / kmh hours of game time. The log keeps the last `log` of them.
export const REPOSITION = { base: 40, perKm: 1.5, round: 5, hours: 0.5, kmh: 160, log: 20 };
