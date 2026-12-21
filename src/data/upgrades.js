// ---------- content: the hangar upgrades ----------
// Plain data, no logic. Each upgrade has a price per level (its number of levels is the length of cost), what each
// level does to the aircraft's numbers, and what each level looks like on the plane (plane/upgrades.js draws it).
//   scale: per level, multiplies the number by (1 + scale × level)   add: per level, adds add × level
// The numbers are those of BASE in aircraft.js (span is the wing's length, 1 = stock).
export const VERSION = 2;

export const UPGRADES = [
    { id: "engine", name: "Engine", desc: "+18% thrust: shorter take-offs, faster climbs and cruise.", cost: [150, 300, 500, 800, 1200], scale: { thrust: 0.18 },
        looks: ["Exhaust stacks", "A chin air scoop and a red spinner", "Cooling louvres on the cowl", "Chrome exhausts and spinner", "A gold nose band and spinner"] },
    { id: "tank", name: "Fuel tank", desc: "+25% fuel capacity per level.", cost: [120, 240, 400, 650, 1000], scale: { cap: 0.25 },
        looks: ["Small tip tanks", "Full-size tip tanks", "Gold tip tanks", "Drop tanks under the wings", "Gold drop tanks"] },
    { id: "eff", name: "Propeller & tuning", desc: "Burns 10% less fuel per level.", cost: [150, 280, 450, 700, 1050], scale: { burn: -0.1 },
        looks: ["Wider blades", "A three-blade propeller", "Swept scimitar blades", "A four-blade propeller", "Polished blades and a long spinner"] },
    { id: "wing", name: "Wings", desc: "+10% wing area: lower stall speed, slower and easier landings.", cost: [180, 350, 600, 950], scale: { S: 0.1, span: 0.07 },
        looks: ["Longer wings with metal leading-edge cuffs", "Longer still, with vortex generators", "Wing fences, bigger flaps and long red tips", "The longest wings, with gold stripes"] },
    { id: "gear", name: "Landing gear", desc: "Survives harder touchdowns and brakes harder.", cost: [100, 220, 400, 650], add: { sink: 0.8, brake: 0.05 },
        looks: ["Bigger tyres", "Gold hubs and sturdier legs", "Red wheel spats", "Chrome legs and spats"] },
    { id: "hold", name: "Cargo hold", desc: "Room for one more crate (50 kg) of cargo per level.", cost: [140, 280, 450, 700], add: { crates: 1 },
        looks: ["A red cargo pod under the belly", "A bigger cargo pod", "Cargo doors on both sides", "A long cargo pod with a gold band"] },
    // amphibious floats (data/sea.js FLOATS): the aircraft alights on the sea and takes off from it, and still uses
    // the strips on the wheels in its floats; their drag slows the cruise
    { id: "floats", name: "Floats", desc: "Amphibious floats: alight on the sea and take off from it, and still land on the strips. Their drag costs some cruise speed, and a rough sea needs care.", cost: [900], add: { floats: 1 }, scale: { cd0: 0.22 },
        looks: ["Two floats under the fuselage, with wheels in them"] },
];
