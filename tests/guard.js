// tests/flight.test.js does not repeat a run that has already passed on exactly the same files, browser and Playwright
// (the rules of the headset repository's tools/guard.py). --again runs it anyway, it never skips on GitHub, and in any
// doubt it runs. The records are shared by every checkout on the computer (SKY_GUARD_DIR, else ~/.skyrunner-guard).
const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");
const { execFileSync } = require("child_process");

const ROOT = path.join(__dirname, "..");
// documents cannot change a result (the .md files under assets/ are read by checks, so they count)
const DOCUMENT = /^(docs|\.claude)\/|^[^/]*\.md$/;
const git = (...a) => execFileSync("git", a, { cwd: ROOT, encoding: "utf8", maxBuffer: 1 << 26, stdio: ["ignore", "pipe", "ignore"] });

// what a result depends on: every file git does not ignore, as it is on the disk (new and uncommitted ones too); main as
// this checkout knows it (the version number's check compares with it); which tests, and what runs them
function fingerprint(run) {
    const h = crypto.createHash("sha256"), add = x => h.update(x).update("\0");
    const main = (...a) => { try { return git(...a); } catch { return "none"; } };
    add(JSON.stringify([run, require("playwright/package.json").version, process.version, os.platform(), os.release()]));
    add(main("merge-base", "HEAD", "origin/main")); add(main("show", "origin/main:src/version.js"));
    for (const f of git("ls-files", "-z", "--cached", "--others", "--exclude-standard").split("\0").sort()) {
        if (!f || DOCUMENT.test(f)) continue;
        const at = path.join(ROOT, f);
        add(f); add(fs.existsSync(at) ? fs.readFileSync(at) : "(deleted)");
    }
    return h.digest("hex");
}

// run: which tests in which browser. passed: the earlier result to stand for this run (null: run it).
// done(result, ok): remembers a pass, if the files are still what they were when the run began; forgets after a failure.
exports.guard = run => {
    const none = { passed: null, done() {} };
    if (process.env.GITHUB_ACTIONS || process.env.CI) return none;
    try {
        const dir = process.env.SKY_GUARD_DIR || path.join(os.homedir(), ".skyrunner-guard"), key = fingerprint(run), file = path.join(dir, key + ".json");
        let passed = null;
        if (!process.argv.includes("--again")) try { passed = JSON.parse(fs.readFileSync(file, "utf8")); } catch { /* none, or unreadable: run */ }
        if (passed && !(passed.when && passed.result && Array.isArray(passed.result.checks) && passed.result.checks.length)) passed = null;
        const done = (result, ok) => {
            try {
                if (!ok) return fs.rmSync(file, { force: true });
                if (fingerprint(run) !== key) return;
                fs.mkdirSync(dir, { recursive: true });
                fs.writeFileSync(file + process.pid, JSON.stringify({ when: new Date().toLocaleString("sv"), result }));
                fs.renameSync(file + process.pid, file);
            } catch (e) { console.log(`(this run is not remembered: ${e.message})`); }
        };
        return { passed, done };
    } catch (e) {
        console.log(`(cannot compare with earlier runs: ${e.message.split("\n")[0]})`);
        return none;
    }
};
