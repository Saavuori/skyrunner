// ---------- progress ----------
const KEY = "skyrunner-islands-v1";
export const DEF = { coins: 0, up: { engine: 0, tank: 0, eff: 0, wing: 0, gear: 0, hold: 0 }, at: 0, max: 0, invert: false, assist: true, hand: "right", job: null, trips: 0, best: { to: 0, ld: 0 }, clock: 9, seen: [], plane: "runner", owned: ["runner"] };
export let save = JSON.parse(JSON.stringify(DEF));
try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && typeof s === "object") save = Object.assign(save, s, { up: Object.assign({}, DEF.up, s.up), best: Object.assign({}, DEF.best, s.best) }); } catch (e) {}
export const persist = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) {} };

export const UPS = [
    { id: "engine", name: "Engine", desc: "+18% thrust: shorter take-offs, faster climbs and cruise.", cost: [150, 300, 500, 800, 1200] },
    { id: "tank", name: "Fuel tank", desc: "+25% fuel capacity per level.", cost: [120, 240, 400, 650, 1000] },
    { id: "eff", name: "Propeller & tuning", desc: "Burns 10% less fuel per level.", cost: [150, 280, 450, 700, 1050] },
    { id: "wing", name: "Wings", desc: "+10% wing area: lower stall speed, slower and easier landings.", cost: [180, 350, 600, 950] },
    { id: "gear", name: "Landing gear", desc: "Survives harder touchdowns and brakes harder.", cost: [100, 220, 400, 650] },
    { id: "hold", name: "Cargo hold", desc: "Room for one more crate (50 kg) of cargo per level.", cost: [140, 280, 450, 700] },
];
// the aircraft: the upgrades apply to whichever one you fly. Each one's numbers scale the Sky Runner's.
//   S wing area, flap lift per notch, drag, thrust, burn, tank, crates, gear rating (sink), crosswind limit (side),
//   P-factor and torque (pf), rolling drag and bumps on rough strips (rough), and how slowly it answers (inertia)
export const AC = {
    runner: { name: "Sky Runner", cost: 0, mass: 1000, S: 1, flap: 0.3, drag: 1, thrust: 1, burn: 1, cap: 1, crates: 0, sink: 0, side: 1, pf: 1, rough: 1, inertia: 1, tyre: 1, paint: "#b5261d",
        desc: "The all-rounder you started with." },
    bush: { name: "Bush Runner", cost: 1200, mass: 960, S: 1.22, flap: 0.45, drag: 1.3, thrust: 1.08, burn: 1.05, cap: 1, crates: 0, sink: 1, side: 0.62, pf: 1, rough: 0.5, inertia: 0.95, tyre: 1.5, paint: "#d9930f",
        desc: "Short-field specialist: a bigger wing and stronger flaps for slow approaches and short runs, fat tyres that roll over grass and gravel, and tough gear. Slower in the cruise, and its light, high wing takes less crosswind." },
    twin: { name: "Twin Runner", cost: 2600, mass: 1450, S: 1.25, flap: 0.3, drag: 1.15, thrust: 1.75, burn: 1.8, cap: 1.7, crates: 4, sink: 0.5, side: 1.35, pf: 0.15, rough: 1.1, inertia: 1.35, tyre: 1.1, paint: "#2456a8",
        desc: "Two counter-rotating engines: lots of power with no swing on take-off, a big tank and four more crates. Heavy, slower to answer and thirsty, and it stalls and lands faster, but it shrugs off crosswinds." },
};
export let SP, MASS = 1000;
export function spec() {
    const u = save.up, A = AC[save.plane] || AC.runner;
    MASS = A.mass;
    SP = { thrust: 3000 * (1 + 0.18 * u.engine) * A.thrust, cap: 30 * (1 + 0.25 * u.tank) * A.cap, burn: 0.22 * (1 - 0.1 * u.eff) * A.burn, S: 16 * (1 + 0.1 * u.wing) * A.S, span: 1 + 0.07 * u.wing, sink: 3 + 0.8 * u.gear + A.sink, brake: 0.8 + 0.05 * u.gear, crates: 4 + u.hold + A.crates,
        flap: A.flap, drag: A.drag, side: A.side, pf: A.pf, rough: A.rough, inertia: A.inertia };
}
spec();

// other modules can read these, but only this one can assign them: they go through these setters
export function setSave(v) { save = v; }
