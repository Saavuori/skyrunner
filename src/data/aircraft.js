// ---------- content: the aircraft ----------
// Plain data, no logic: progress.js turns it into the flight numbers (spec()), the hangar lists it, and
// src/data/validate.js checks it. Bump VERSION when an entry changes in a way a save or a test should notice.
export const VERSION = 5;

// The Sky Runner's own numbers, before upgrades: thrust (N), fuel (L), burn (L/s at full power), wing area (m²),
// the touchdown sink rate the gear is rated for (m/s), the wheel brakes' grip, and crates in the hold.
// The drag and the propeller (flight/aero.js): cd0, the drag coefficient that doesn't depend on lift (the fixed gear,
// struts and skin), and k, the drag that grows with the square of the lift; together they give a best glide of about
// 10 to 1 with the engine idling, as a fixed-gear high-wing plane has. propV: the airspeed (m/s) at which the
// propeller stops pushing at full power. prop: the drag area (m²) of the propeller when the engine no longer drives
// it, at idle or stopped: the windmilling disc that slows the plane as soon as the throttle closes. fuse: the side
// area (m²) of the fuselage and fin that a sideways airflow meets, so a plane skidding sideways slows like a plate.
// rudder: how hard full rudder swings the nose, against the fin's pull back into the airflow (flight/physics.js):
// full rudder holds about 15° of sideslip, as a light plane's does, a little more slow at full power, where the
// propeller's slipstream blows over the rudder. floats: 1 with the Floats upgrade fitted (data/upgrades.js, data/sea.js).
export const BASE = { thrust: 3000, cap: 30, burn: 0.22, S: 16, sink: 3, brake: 0.8, crates: 4, cd0: 0.032, k: 0.055, propV: 112, prop: 0.25, fuse: 6, rudder: 1.6, floats: 0 };

// The aircraft: the upgrades apply to whichever one you fly. Each one's numbers scale the Sky Runner's:
//   mass (kg, empty), S wing area, flap lift per notch, drag (the lift-free drag, cd0), thrust, prop (the idle
//   propellers' drag), burn, cap (tank), crates (extra), sink (extra gear rating, m/s), side (crosswind limit), pf
//   (P-factor and torque; under 0.5 means two counter-rotating engines), rough (rolling drag and bumps on rough
//   strips), inertia (how slowly it answers), tyre (wheel size), paint (sRGB)
export const AIRCRAFT = {
    runner: { name: "Sky Runner", cost: 0, mass: 1000, S: 1, flap: 0.3, drag: 1, thrust: 1, prop: 1, burn: 1, cap: 1, crates: 0, sink: 0, side: 1, pf: 1, rough: 1, inertia: 1, tyre: 1, paint: "#b5261d",
        desc: "The all-rounder you started with." },
    bush: { name: "Bush Runner", cost: 1200, mass: 960, S: 1.22, flap: 0.45, drag: 1.3, thrust: 1.08, prop: 1.1, burn: 1.05, cap: 1, crates: 0, sink: 1, side: 0.62, pf: 1, rough: 0.5, inertia: 0.95, tyre: 1.5, paint: "#d9930f",
        desc: "Short-field specialist: a bigger wing and stronger flaps for slow approaches and short runs, fat tyres that roll over grass and gravel, and tough gear. Slower in the cruise, and its light, high wing takes less crosswind." },
    twin: { name: "Twin Runner", cost: 2600, mass: 1450, S: 1.25, flap: 0.3, drag: 1.15, thrust: 1.75, prop: 1.8, burn: 1.8, cap: 1.7, crates: 4, sink: 0.5, side: 1.35, pf: 0.15, rough: 1.1, inertia: 1.35, tyre: 1.1, paint: "#2456a8",
        desc: "Two counter-rotating engines: lots of power with no swing on take-off, a big tank and four more crates. Heavy, slower to answer and thirsty, and it stalls and lands faster, but it shrugs off crosswinds." },
};
// the one every new game starts with
export const START = "runner";
