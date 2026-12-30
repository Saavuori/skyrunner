// Makes the stills behind the cover before a flight anew (assets/loading/, src/ui/loading.js), from the game itself:
//   node tests/covers.js <work folder> [name ...]        all of them, or only the named islands (home, blank, …, first)
// Each is a scene of tests/shots.js, taken on Ultra at 1920×1080 and saved as webp (about 220 kB; first, the one the page
// loads with, 1280 wide and about 55 kB). The sizes in assets/manifest.json are set too. A picture that looks different now
// needs its "version" in the manifest raised (first.webp: it has no version, the service worker's cache carries it).
const fs = require("fs"), path = require("path"), { spawnSync } = require("child_process"), { chromium } = require("playwright");
const ROOT = path.join(__dirname, "..");
// name: [scene, crop (x, y, width, height of the 1920×1080 picture), kB, width]
const COVERS = {
    home: ["02-runway", [80, 112, 1720, 940]], blank: ["234-blank-longnecks"], emberhorn: ["422-ember-road-low-dusk"], lanternwell: ["402-lanternwell-well"],
    winterhark: ["405-winterhark-fjord"], hacklestone: ["408-hacklestone-lane"], veilcrown: ["209-isle-golden"], choir: ["263-choir-nave"],
    skyglass: ["410-skyglass-mirror"], palesand: ["cover-palesand"], highshade: ["412-highshade-top"], stillwater: ["413-stillwater-eye"],
    first: ["209-isle-golden", null, 55, 1280],
    ...Object.fromEntries(["runner", "bush", "twin", "tide", "jet", "loop", "swift", "wind", "haul"].map(id => [`ac-${id}`, [`cover-ac-${id}`, null, 35, 720]])),
};
(async () => {
    const [work, ...only] = process.argv.slice(2);
    if (!work) { console.error("node tests/covers.js <work folder> [name ...]"); process.exit(2); }
    const names = only.length ? only : Object.keys(COVERS), scenes = [...new Set(names.map(n => COVERS[n][0]))];
    // (shots.js ends with a failure for any line the page printed as an error: what counts is that the picture is there)
    for (const s of scenes) fs.rmSync(path.join(work, s + ".png"), { force: true });
    spawnSync(process.execPath, [path.join(__dirname, "shots.js"), work, "--gfx=ultra", "--size=1920x1080", "--only=" + scenes.join(",")], { stdio: "inherit" });
    const browser = await chromium.launch({ channel: "chrome", headless: true }), page = await browser.newPage(), manifest = path.join(ROOT, "assets", "manifest.json");
    let list = fs.readFileSync(manifest, "utf8");
    for (const name of names) {
        const [scene, crop, kB = 220, width = 1920] = COVERS[name], src = path.join(work, scene + ".png");
        if (!fs.existsSync(src)) { console.error(`${name}: no ${src}`); process.exitCode = 1; continue; }
        const url = await page.evaluate(async ({ data, crop, max, width }) => {
            const img = new Image(); img.src = data; await img.decode();
            const [x, y, w, h] = crop || [0, 0, img.width, img.height], c = document.createElement("canvas");
            c.width = width; c.height = Math.round(width * h / w);
            const g = c.getContext("2d"); g.imageSmoothingQuality = "high"; g.drawImage(img, x, y, w, h, 0, 0, c.width, c.height);
            let lo = 0.2, hi = 0.9, best = c.toDataURL("image/webp", lo);
            for (let i = 0; i < 8; i++) { const q = (lo + hi) / 2, u = c.toDataURL("image/webp", q); if ((u.length - 23) * 0.75 <= max) { best = u; lo = q; } else hi = q; }
            return best;
        }, { data: "data:image/png;base64," + fs.readFileSync(src).toString("base64"), crop, max: kB * 1000, width });
        const buf = Buffer.from(url.split(",")[1], "base64");
        fs.writeFileSync(path.join(ROOT, "assets", "loading", name + ".webp"), buf);
        list = list.replace(new RegExp(`("id": "loading\\.${name}",[\\s\\S]*?"size": )\\d+`), (m, a) => a + buf.length);
        console.log(name, buf.length, "bytes");
    }
    fs.writeFileSync(manifest, list);
    await browser.close();
})();
