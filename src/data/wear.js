// ---------- content: the wear on everything built (render/wear.js) ----------
// Plain data. Nothing out of doors stays new: paint fades and chips, metal rusts, rain leaves streaks, dirt gathers low
// down. Colours are linear. kinds: what a model is made of (by its kit's name), so what shows where its paint is gone.
export const VERSION = 1;
export const WEAR = {
    // the picture (art/scripts/env_wear.py): red scratches, green chips, blue grime, the last two spread evenly over 0 to 1
    map: "env.tex.wear",
    colours: {
        primer: [0.34, 0.35, 0.3], bare: [0.42, 0.42, 0.42], soot: [0.012, 0.011, 0.01], oil: [0.03, 0.02, 0.011], mud: [0.13, 0.092, 0.056], dust: [0.3, 0.25, 0.18],
        rust: [0.15, 0.05, 0.018], rustDark: [0.045, 0.019, 0.011], drip: [0.05, 0.046, 0.038], algae: [0.045, 0.06, 0.022], lichen: [0.3, 0.3, 0.2],
    },
    // an aircraft: fade (chalk on its upper sides), chips (the share of the paint gone, all over, and on the edges that meet
    // the stones), scratches, soot and oil under it, mud thrown up by the wheels, dust on top, dents in its skin
    craft: { fade: 0.55, chips: 0.009, edges: 0.3, scratches: 0.75, soot: 0.8, mud: 0.85, dust: 0.3, dents: 0.06 },
    // what is built: fade, chips (the share gone, usually, and in its worst places), streaks under rain, dirt at the foot
    // (its height, m), algae in the damp, rust; under: the colour where the paint is gone
    built: {
        plaster: { fade: 0.42, chips: [0.02, 0.32], streaks: 0.62, foot: 0.85, algae: 0.55, rust: 0.1, roof: 0.6, under: [0.33, 0.3, 0.255] },
        wood: { fade: 0.4, chips: [0.05, 0.45], streaks: 0.5, foot: 0.5, algae: 0.5, rust: 0.05, roof: 0.7, under: [0.17, 0.135, 0.1] },
        metal: { fade: 0.35, chips: [0.02, 0.2], streaks: 0.55, foot: 0.45, algae: 0.2, rust: 1, roof: 0.75, under: [0.12, 0.042, 0.017] },
        boat: { fade: 0.35, chips: [0.02, 0.18], streaks: 0.5, foot: 0, algae: 0, rust: 0.8, roof: 0.3, under: [0.12, 0.042, 0.017], moves: true },
    },
    // what is round: its streaks go by the angle
    round: ["lighthouse", "fuel_tank", "drums_cluster", "windsock", "strip_marker_cone"],
    kinds: {
        control_tower: "plaster", terminal: "plaster", chapel: "plaster", shop: "plaster", house_adobe: "plaster", house_concrete_a: "plaster", house_concrete_b: "plaster", lighthouse: "plaster", bunker: "plaster",
        house_log_cabin: "wood", house_stilt: "wood", jetty: "wood", canoe_outrigger: "wood", net_rack: "wood", strip_marker_board: "wood",
        hangar: "metal", fuel_tank: "metal", drums_cluster: "metal", house_tin_cottage: "metal", house_tin_cottage_b: "metal", fence_gate: "metal", papi: "metal", runway_edge_light: "metal", windsock: "metal", strip_marker_cone: "metal",
        cargo_coaster: "boat", ferry: "boat", fishing_boat: "boat",
    },
};
