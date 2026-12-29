// ---------- content: the aircraft ----------
// Plain data, no logic: progress.js turns it into the flight numbers (spec()), the hangar lists it, and
// src/data/validate.js checks it. Bump VERSION when an entry changes in a way a save or a test should notice.
export const VERSION = 13;

// The Island Runner's own numbers, before upgrades: thrust (N), fuel (L), burn (L/s at full power), wing area (m²),
// the touchdown sink rate the gear is rated for (m/s), the wheel brakes' grip, and crates in the hold.
// The drag and the propeller (flight/aero.js): cd0, the drag coefficient that doesn't depend on lift (the fixed gear,
// struts and skin), and k, the drag that grows with the square of the lift; together they give a best glide of about
// 10 to 1 with the engine idling, as a fixed-gear high-wing plane has. propV: the airspeed (m/s) at which the
// propeller stops pushing at full power: a strong, fine-pitched bush propeller, which climbs hard and gains little
// at the top. prop: the drag area (m²) of the propeller when the engine no longer drives
// it, at idle or stopped: the windmilling disc that slows the plane as soon as the throttle closes. fuse: the side
// area (m²) of the fuselage and fin that a sideways airflow meets, so a plane skidding sideways slows like a plate.
// rudder: how hard full rudder swings the nose, against the fin's pull back into the airflow (flight/physics.js):
// full rudder holds about 15° of sideslip, as a light plane's does, a little more slow at full power, where the
// propeller's slipstream blows over the rudder. floats: 1 with the Floats upgrade fitted (data/upgrades.js, data/sea.js).
export const BASE = { thrust: 5100, cap: 30, burn: 0.22, S: 16, sink: 3, brake: 0.8, crates: 4, cd0: 0.032, k: 0.055, propV: 90, prop: 0.25, fuse: 6, rudder: 1.6, floats: 0 };

// The aircraft: the upgrades apply to whichever one you fly. Each one's numbers scale the Island Runner's:
//   mass (kg, empty), S wing area, flap lift per notch, drag (the lift-free drag, cd0), thrust, prop (the idle
//   propellers' drag), burn, cap (tank), crates (extra), sink (extra gear rating, m/s), side (crosswind limit), pf
//   (P-factor and torque; under 0.5 means two counter-rotating engines), rough (rolling drag and bumps on rough
//   strips), inertia (how slowly it answers), tyre (wheel size), paint (sRGB)
//   ski: how strongly the water carries its tyres when skiing, for its weight (flight/ditch.js; left out: 1, the Island Runner):
//   fat ones more, hard and narrow ones less
// and, where an aircraft differs from the others in kind:
//   hull: a flying boat, its hull and its folding wheels in data/hull.js; without: the upgrades that don't apply to it
//   drop, stall: how much of the wing drop and of the lift's fall past the stall it has (1: all); pull: how far up the
//   elevator can hold the wing (radians past its trim: 0.35 for the rest); a wing that can hardly be stalled has little;
//   settle: how firmly the nose settles by itself as the wing nears the stall, so held there it sinks steadily, wings level
//   body: an airframe of another shape: ride, how high its origin stands at rest; at, where the wheels (right, left, nose)
//   and the tail bumper meet the ground; hard, the points that must not (m, in its own frame). A jet has these in `jet`.
//   wheels: they fold away by themselves above `up` m/s, come out again below `down` or lower than `low` m, in `time` s; cd,
//   their drag while they are out
//   air: how its wing and tail differ (each left out: as the Island Runner's). k, the drag of lift; span, for the ground's
//   effect and the wing's damping; propV, the propeller's top airspeed (all three ×); roll, the ailerons' strength (×), and
//   soft, how much gentler they are near the middle of the stick (0 to 1); load: [push, pull], the g the stick hard forward
//   and hard back make at speed (slow, the elevator's travel is the limit); push: that travel forward (rad); neg: the
//   angle its wing holds to upside down (rad); feed: true, its engine runs on in any attitude; spin: how fast it spins
//   (rad/s) with the stick held back and the rudder over, and not at all without it; level: it trims itself, let go it holds
//   at most this many g however fast it flies
//   and in `air`, bulk: how much more side its fuselage and fin show to a sideways airflow (×); in `body`, legs: a heavy one's
//   springs, how much stiffer (k) and how much more its weight resists being turned by its wheels (turn), both ×
//   sail: a motor glider: it feels the rising air (flight/lift.js), and with the throttle closed for `off` s in the air its engine
//   stops and the propeller folds away in `fold` s; open the throttle and it comes out and the engine starts
//   sound: { pitch (× the Island Runner's), bark (the upper voice's multiple of it), gain }: the engine's voice
export const AIRCRAFT = {
    runner: { name: "Island Runner", cost: 0, mass: 1000, S: 1, flap: 0.3, drag: 1, thrust: 1, prop: 1, burn: 1, cap: 1, crates: 0, sink: 0, side: 1, pf: 1, rough: 1, inertia: 1, tyre: 1, paint: "#b5261d",
        desc: "The all-rounder you started with." },
    bush: { name: "Bush Runner", cost: 1200, mass: 960, S: 1.22, flap: 0.45, drag: 1.3, thrust: 1.08, prop: 1.1, burn: 1.05, cap: 1, crates: 0, sink: 1, side: 0.62, pf: 1, rough: 0.5, inertia: 0.95, tyre: 1.5, ski: 1.4, paint: "#d9930f",
        desc: "Short-field specialist: a bigger wing and stronger flaps for slow approaches and short runs, fat tyres that roll over grass and gravel, and tough gear. Slower in the cruise, and its light, high wing takes less crosswind." },
    tide: { name: "Tide Runner", cost: 1900, mass: 640, S: 0.8, flap: 0.26, drag: 1.55, thrust: 0.66, prop: 0.45, burn: 0.55, cap: 0.9, crates: -2, sink: 0.4, side: 0.7, pf: 0.55, rough: 0.9, inertia: 0.8, tyre: 0.9, paint: "#0e8a8f",
        hull: "tide", without: ["floats"], drop: 0.1, stall: 0.35, pull: 0.175, settle: 40, sound: { pitch: 1.55, bark: 4, gain: 0.85 },
        desc: "A little flying boat with two seats and a view: it lands on the sea, the lagoons, the lakes and the strips, and the wheels see to themselves. Light, forgiving and hard to stall, with the propeller behind you. It carries only two crates and is in no hurry." },
    twin: { name: "Twin Runner", cost: 2600, mass: 1450, S: 1.25, flap: 0.3, drag: 1.15, thrust: 1.75, prop: 1.8, burn: 1.8, cap: 1.7, crates: 4, sink: 0.5, side: 1.35, pf: 0.15, rough: 1.1, inertia: 1.35, tyre: 1.1, paint: "#2456a8",
        desc: "Two counter-rotating engines: lots of power with no swing on take-off, a big tank and four more crates. Heavy, slower to answer and thirsty, and it stalls and lands faster, but it shrugs off crosswinds." },
    jet: { name: "Jet Runner", cost: 3400, mass: 1250, S: 0.82, flap: 0.45, drag: 0.86, thrust: 1.18, prop: 0, burn: 0.72, cap: 4, crates: -2, sink: 0.6, side: 1.1, pf: 0, rough: 0.9, inertia: 1, tyre: 1, ski: 0.7, paint: "#17324d",
        without: ["eff", "floats", "tank", "wing", "gear", "hold"], drop: 0.1, stall: 0.35, settle: 40,
        jet: {
            idle: 0.035, lapse: 0.0012, spool: { up: [0.12, 0.55], ease: 3, down: 0.45 }, appr: { rpm: 0.22, cd: 0.16, time: 0.6 }, heat: [90, 100],
            g: [-1, 4], angle: [0.13, 0.235, 0.05], turn: 0.75, ease: 1.2, calm: [0.6, 3, 2], firm: 60, save: [0.35, 0.12, 0.7], warn: { slow: 1.23, sink: [3.5, 14], lead: 2, over: 0.8, low: [10, 5], high: 120, rpm: 0.6 },
            brake: { cd: 0.09, lift: 0.04, dump: 0.6 }, flap: { cd: 0.028, kt: 150 },
            strip: { stop: { paved: 164, gravel: 188, dirt: 196, grass: 206 }, good: 2.4, short: 1.75 },
            wheels: { up: 66, down: 60, low: 3, time: 1.8 },
            ride: 1.2, at: [[1.15, -1.35, 0.12], [-1.15, -1.35, 0.12], [0, -1.22, -2.5], [0, -0.45, 3.6]],
            hard: [["Belly strike", 0, -0.62, -0.6], ["Tail strike", 0, -0.35, 3.2], ["Wingtip strike", 4.35, -0.12, 0.5], ["Wingtip strike", -4.35, -0.12, 0.5], ["Flipped over", 0, 1.75, 3.9], ["Flipped over", 0, 0.95, -1], ["Nosed in", 0, -0.45, -3.6]],
        },
        desc: "A small jet with two seats and one turbine: twice as fast as the others, and it climbs as if the hills were not there. Hands off, it flies straight on. The engine takes a few seconds to wake up, so think ahead; big flaps and air brakes bring it down onto the longer strips." },
    loop: { name: "Loop Runner", cost: 2200, mass: 620, S: 0.84, flap: 0.15, drag: 1.5, thrust: 0.95, prop: 0.8, burn: 0.8, cap: 0.8, crates: -3, sink: 0.4, side: 0.8, pf: 0.7, rough: 0.8, inertia: 1, tyre: 0.8, paint: "#c0261f",
        without: ["eff", "floats", "tank", "wing", "gear", "hold"], pull: 0.45, drop: 0.5, sound: { pitch: 1.12, bark: 2, gain: 1.05 },
        air: { k: 1.1, span: 0.65, roll: 3.2, soft: 0.5, load: [-3, 5], push: 0.4, neg: -0.25, feed: true, spin: 3.6 },
        body: {
            ride: 1.28, at: [[0.85, -1.35, 0.12], [-0.85, -1.35, 0.12], [0, -1.31, -1.55], [0, -0.42, 2.8]],
            hard: [["Belly strike", 0, -0.64, -0.1], ["Tail strike", 0, -0.2, 2.6], ["Wingtip strike", 3.05, -0.4, 0.3], ["Wingtip strike", -3.05, -0.4, 0.3], ["Flipped over", 0, 1.55, -0.3], ["Flipped over", 0, 1.2, 3.1], ["Nosed in", 0, -0.6, -1.95]],
        },
        desc: "A small open biplane made for turning the world upside down: it rolls right round in under two seconds and loops from level flight. Let go of the stick and it comes out of a spin by itself. Short strips are no trouble." },
    swift: { name: "Swift Runner", cost: 3000, mass: 1050, S: 0.74, flap: 0.36, drag: 0.6, thrust: 1.4, prop: 0.8, burn: 1.7, cap: 1.7, crates: -3, sink: 0.4, side: 0.9, pf: 0.5, rough: 0.8, inertia: 1, tyre: 0.9, paint: "#1f6f4a",
        without: ["eff", "floats", "tank", "wing", "gear", "hold"], pull: 0.35, drop: 0.5, sound: { pitch: 1.25, bark: 3, gain: 1.1 },
        air: { k: 0.9, span: 0.8, propV: 1.7, roll: 1.4, soft: 0.55, load: [-2, 4.5], feed: true, level: 1.04 },
        body: {
            ride: 1.25, at: [[1.45, -1.33, 0.25], [-1.45, -1.33, 0.25], [0, -1.28, -2.1], [0, -0.4, 3.4]],
            hard: [["Belly strike", 0, -0.62, -0.2], ["Tail strike", 0, -0.25, 3.3], ["Wingtip strike", 4.1, -0.1, 0.3], ["Wingtip strike", -4.1, -0.1, 0.3], ["Flipped over", 0, 1.1, 0.8], ["Flipped over", 0, 1.5, 3.7], ["Nosed in", 0, -0.75, -3.1]],
            wheels: { up: 50, down: 46, low: 3, time: 2, cd: 0.012 },
        },
        desc: "A low-winged racer behind one big engine: the fastest propeller aeroplane there is, made for skimming the sea and pulling round tight turns. Its wheels fold away by themselves. It comes in fast, so give it one of the longer strips." },
    wind: { name: "Wind Runner", cost: 2400, mass: 640, S: 1.05, flap: 0.2, drag: 0.45, thrust: 0.75, prop: 0.35, burn: 0.45, cap: 0.7, crates: -3, sink: 0.3, side: 0.7, pf: 0.4, rough: 0.9, inertia: 1.1, tyre: 0.8, ski: 0.9, paint: "#f2efe6",
        without: ["eff", "floats", "tank", "wing", "gear", "hold"], pull: 0.3, drop: 0.3, stall: 0.6, sound: { pitch: 1.35, bark: 4, gain: 0.7 },
        air: { k: 0.26, span: 1.7, propV: 0.72, roll: 1.5, load: [-1.5, 4] },
        sail: { off: 1.5, fold: 1.5 },
        body: {
            ride: 1.0, at: [[1.1, -1.08, 0.25], [-1.1, -1.08, 0.25], [0, -1.04, -1.75], [0, -0.12, 3.95]],
            hard: [["Belly strike", 0, -0.55, -0.2], ["Tail strike", 0, 0.05, 3.6], ["Wingtip strike", 8.35, 0.35, 0.35], ["Wingtip strike", -8.35, 0.35, 0.35], ["Flipped over", 0, 1.1, -0.2], ["Flipped over", 0, 1.6, 4.1], ["Nosed in", 0, -0.45, -2.6]],
        },
        desc: "A slender motor glider with very long wings. Climb with its small engine, close the throttle and the engine stops: then sail in silence along hills that face the wind and under the white clouds, where the air rises. From a kilometre up it glides more than thirty.",
    },
    haul: { name: "Haul Runner", cost: 5200, mass: 5200, S: 4, flap: 0.5, drag: 0.95, thrust: 5.3, prop: 3.6, burn: 3.6, cap: 6, crates: 8, sink: 0.8, side: 1.5, pf: 0, rough: 0.7, inertia: 1.7, tyre: 1.8, ski: 0.8, paint: "#5b6b57",
        without: ["eff", "floats", "tank", "wing", "gear", "hold"], drop: 0.15, stall: 0.5, settle: 20, sound: { pitch: 0.62, bark: 3, gain: 1.15 },
        air: { k: 0.8, span: 2.3, propV: 1.05, roll: 0.55, load: [-1, 2.6], bulk: 4 },
        body: {
            legs: { k: 5.2, turn: 20 },
            ride: 2.29, at: [[1.95, -2.4, 0.75], [-1.95, -2.4, 0.75], [0, -2.4, -6.1], [0, -0.75, 6.2]],
            hard: [["Belly strike", 0, -1.6, 0], ["Tail strike", 0, 0.2, 8.6], ["Wingtip strike", 11.9, 1.9, 0], ["Wingtip strike", -11.9, 1.9, 0], ["Flipped over", 0, 2.1, 0], ["Flipped over", 0, 5, 9.6], ["Nosed in", 0, -1.2, -7.8]],
        },
        desc: "A big freighter with four engines, a high wing and a ramp at the back. Heavy, steady and loud, and yet at home on grass. Leave your seat, walk through its hold and down the ramp.",
    },
};
// the one every new game starts with
export const START = "runner";
