// ---------- where things are on each airframe ----------
// The three landplanes share one layout (the pilot's eye, the cameras on the airframe, what the hangar looks at), which
// is written where it is used. An aircraft shaped differently has its own here: the Tide Runner, with its engine
// behind the cabin, its low nose and its short legs, the Jet Runner, the open Loop Runner, the Swift Runner, the Wind Runner and the large Haul Runner. Metres in the aircraft's frame: x right, y up, z aft.
export const FRAMES = {
    tide: {
        // the tyres' bottoms with the legs at full reach (src/data/hull.js gear.at)
        tyre: -1.3,
        // the pilot's eye, in the left seat
        eye: { eye: [-0.28, 0.5, -0.8], at: [-0.28, -0.91, -10.8] },
        // the cameras fixed to the airframe (render/cameras.js MOUNTS)
        mounts: {
            wing: { eye: [-5.7, 1.35, 2.5], at: [-0.6, 0.15, -1.6], span: true },
            tail: { eye: [0, 2.55, 5.2], at: [0, 0.35, -5] },
            nose: { eye: [0.42, 0.42, -3.9], at: [0, 0.35, 1.5] },
        },
        // what the hangar's camera goes to (ui/hangar.js FOCUS)
        focus: {
            engine: { at: [0, 1.0, 0.3], d: 4.6, el: 0.3, az: -2.3 },
            eff: { at: [0, 1.0, 1.4], d: 4.4, el: 0.18, az: -2.7 },
            tank: { at: [3.6, 0.6, 0], span: true, d: 6.6, el: 0.28, az: -0.8 },
            gear: { at: [0.7, -0.9, -0.4], d: 4.8, el: 0.04, az: -1.1 },
            hold: { at: [0, -0.1, 1.2], d: 5.4, el: 0.38, az: -2.2 },
        },
        // the instrument panel: one big angle-of-attack gauge in the middle (ui/panel.js)
        panel: "aoa",
    },
    jet: {
        // (the main wheels'; the nose wheel's leg is shorter by the 13 cm its nose stands higher: `nose`)
        tyre: -1.35, nose: -1.22,
        eye: { eye: [-0.3, 0.62, -1.02], at: [-0.3, -0.5, -11] },
        mounts: {
            wing: { eye: [-5.4, 1.1, 3.2], at: [-0.3, 0.35, -1.2], span: true },
            tail: { eye: [0, 2.75, 5.6], at: [0, 0.4, -5] },
            nose: { eye: [0.45, 0.5, -4.6], at: [0, 0.45, 1.5] },
        },
        focus: { engine: { at: [0, 0.7, 1.4], d: 5.2, el: 0.3, az: -2.3 } },
        // the instruments: large figures of speed, height and engine (ui/panel.js)
        panel: "jet",
    },
    loop: {
        tyre: -1.35, nose: -1.31,
        // in the middle, with nothing round the head; the wind is loud there (`open`, ui/hud.js)
        eye: { eye: [0, 0.72, 0.95], at: [0, -0.3, -9] }, open: true,
        mounts: {
            wing: { eye: [-3.6, 0.55, 2.7], at: [-0.1, 0.45, -1.2], span: true },
            tail: { eye: [0, 2.2, 5.0], at: [0, 0.7, -5] },
            nose: { eye: [0.5, 0.8, -3.0], at: [0, 0.6, 1.5] },
        },
        focus: { engine: { at: [0, 0, -1.4], d: 4.2, el: 0.2, az: -0.7 } },
        // the usual dials, with the load on the wings in place of the climb (ui/panel.js)
        panel: "aero",
    },
    swift: {
        tyre: -1.33, nose: -1.28,
        eye: { eye: [0, 0.8, 0.75], at: [0, -0.3, -9] },
        mounts: {
            wing: { eye: [-4.7, 0.6, 3.0], at: [-0.1, 0.35, -1.6], span: true },
            tail: { eye: [0, 2.5, 5.6], at: [0, 0.7, -5] },
            nose: { eye: [0.5, 0.75, -4.0], at: [0, 0.6, 1.5] },
        },
        focus: { engine: { at: [0, -0.1, -2.1], d: 4.8, el: 0.2, az: -0.7 } },
        // the usual dials for higher speeds: how far the airspeed's goes and its white, green and yellow arcs (kt), and the climb's (ft/min)
        speeds: { to: 300, arcs: [[45, 110], [55, 210], [210, 280]] }, climb: 6000,
    },
    wind: {
        tyre: -1.08, nose: -1.04,
        eye: { eye: [0, 0.78, 0.1], at: [0, -0.3, -9] },
        mounts: {
            wing: { eye: [-6.2, 1.1, 2.6], at: [-0.1, 0.3, -1.4], span: true },
            tail: { eye: [0, 2.6, 5.8], at: [0, 0.7, -5] },
            nose: { eye: [0.5, 0.75, -3.6], at: [0, 0.6, 1.5] },
        },
        focus: { engine: { at: [0, -0.1, -1.8], d: 4.4, el: 0.2, az: -0.7 } },
        // the usual dials, the climb's finer: it shows where the air rises
        speeds: { to: 160, arcs: [[36, 75], [42, 95], [95, 120]] }, climb: 1000,
    },
    haul: {
        tyre: -2.4, nose: -2.4,
        // on the left of two seats in the glass nose; twice as large as the others, it is watched from farther off (`far`)
        eye: { eye: [-0.46, 0.32, -5.55], at: [-0.46, -1.15, -15.25] }, far: 1.6,
        mounts: {
            wing: { eye: [-10.6, 2.6, 4.2], at: [-0.6, 0.4, -2.2], span: true },
            tail: { eye: [0, 6.2, 11.4], at: [0, 0.6, -6] },
            nose: { eye: [1.3, -0.2, -10.6], at: [0, 0.2, 1.5] },
        },
        focus: { all: { at: [0, 0.3, 0.8], d: 14.5, el: 0.2, az: 0.75 }, engine: { at: [3.35, 1.2, -1.6], d: 6.5, el: 0.1, az: 0.6 } },
        speeds: { to: 200, arcs: [[48, 90], [56, 125], [125, 160]] }, engines: 4,
    },
};
const NONE = {};
export const frameOf = id => FRAMES[id] || NONE;
