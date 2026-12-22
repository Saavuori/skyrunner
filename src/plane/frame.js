// ---------- where things are on each airframe ----------
// The three landplanes share one layout (the pilot's eye, the cameras on the airframe, what the hangar looks at), which
// is written where it is used. An aircraft shaped differently has its own here: the Tide Runner, with its engine
// behind the cabin, its low nose and its short legs. Metres in the aircraft's frame: x right, y up, z aft.
export const FRAMES = {
    tide: {
        // the tyres' bottoms with the legs at full reach (src/data/hull.js gear.at)
        tyre: -1.3,
        // the pilot's eye, in the left seat
        eye: { eye: [-0.27, 0.46, -0.98], at: [-0.27, -0.95, -10.98] },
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
};
const NONE = {};
export const frameOf = id => FRAMES[id] || NONE;
