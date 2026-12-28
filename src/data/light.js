// ---------- content: daylight ----------
// Plain data, no logic: render/sky.js and world/daytime.js light the world with it. Light is linear; 1 is what a white wall
// gives off that the camera, at its base exposure (render/tone.js), shows a little over white.
export const VERSION = 1;
export const DAYLIGHT = {
    noon: 2.4,          // a white wall facing the noon sun
    sky: 0.11,          // the sky's light on level ground against the sun's, at noon (for the eye's adapting)
    adapt: 0.42,        // how far the eye makes up for less light: 0 not at all, 1 wholly
    most: 4,            // and by how much at most
    saturation: 0.8,    // the sky's colour against the physics' (which leaves out the light that bounces many times, and whitens it)
    evening: 0.45,      // and how much more of it by a low sun
    neutral: 0.65,      // how much of the sky's blue the eye takes out of the shade (0 none, 1 all of it)
    overcast: 1.15,     // the grey sky's brightness against the weather's own greys
    cloudShade: 0.86,   // how much of the sun a thick cloud keeps off the ground
    haze: 0.85,         // how thick the haze is against the weather's own number (which was set for haze mixed in screen colours)
    fill: 0.05,         // light from nowhere in particular, so no corner is black
    bounce: [0.2, 0.19, 0.145],   // the land's and the sea's own colour, as the light that comes back up from them
};
// An aircraft's paint: flown and washed for years, not a showroom car's. coat: its clear coat, rough: how dull that has
// gone, mirror: how strongly it mirrors the sky (else a red wing seen along its top is pink)
export const PAINT = { coat: 0.4, rough: 0.22, mirror: 0.7 };
// The eye getting used to what it looks at (render/eye.js): darker towards the sun and over snow, brighter in a forest.
//   key: the picture's middle brightness it aims for; share: how much of the way it goes; least, most: its limits (times);
//   up, down: how fast it opens and closes (a share a second)
export const EYE = { key: 0.36, share: 0.35, least: 0.72, most: 1.55, up: 0.7, down: 1.8 };
