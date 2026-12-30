// Which version of the game this is, shown on the loading screen, the menu, the pause card and (small) in flight, so that anybody
// can tell whether a change is in what they are playing. Every change that is merged raises BUILD by one, with its date and a few
// words on what is new; sw.js's CACHE carries the same number. The tests hold both to it.
export const BUILD = 131, DATE = "30 Dec 2026", NEWS = "thousands of animals: bats at dusk, wild boar, wild horses, camels, goats, seals and walruses; young lava fields, fumaroles and a black sand delta on Emberhorn; the fall in Lanternwell's well breaks into mist";

const $ = id => document.getElementById(id);
let asked = -1e9;

export function showVersion() {
    for (const e of document.querySelectorAll(".ver")) e.textContent = `Version ${BUILD} · ${DATE} · New: ${NEWS}`;
    $("verFly").textContent = `v${BUILD}`;
    for (const e of document.querySelectorAll(".newer")) e.onclick = () => location.reload();
    askNewer();
}
// Is a newer one out? The site's sw.js says which number it serves. Asked when the game opens and when it is paused, at most once a
// minute; offline there is no answer, and nothing is shown.
export async function askNewer() {
    if (performance.now() - asked < 60000) return;
    asked = performance.now();
    try {
        const res = await fetch("sw.js", { cache: "no-store" }), out = res.ok ? +(/skyrunner-v(\d+)/.exec(await res.text()) || [])[1] : 0;
        for (const e of document.querySelectorAll(".newer")) { e.hidden = !(out > BUILD); e.textContent = `Version ${out} is out: reload to get it`; }
    } catch (e) { /* offline */ }
}
