// The flying fish (src/life/flyfish.js) in Node: they come to whoever skims the open sea, and to nobody else.
//   node tests/flyfish.test.js      by itself, in a second; tests/flight.test.js runs it too
const path = require("path");
const url = require("url");

const ROOT = path.join(__dirname, ".."), DT = 1 / 30;

async function flyfishTest(check) {
    const mod = f => import(url.pathToFileURL(path.join(ROOT, f)).href), { makeFlyfish } = await mod("src/life/flyfish.js"), { FLYFISH: F } = await mod("src/data/flyfish.js");
    const run = (secs, y, v, ground, o) => {
        const W = makeFlyfish(5, () => ground, () => 0, o), out = { first: -1, most: 0, seen: 0, bad: 0, near: 0 };
        for (let i = 0; i < secs / DT; i++) {
            const P = { x: 0, y, z: i * DT * v, vx: 0, vy: 0, vz: v };
            for (const e of W.step(DT, P)) if (e.kind === "out") { out.seen++; if (out.first < 0) out.first = i * DT; }
            const up = W.fish.filter(f => !f.gone && f.y > 0.2);
            out.most = Math.max(out.most, up.length);
            for (const f of W.fish) if (!f.gone && !(Number.isFinite(f.x + f.y + f.z) && f.y > -3 && f.y < 6)) out.bad++;
            if (up.some(f => Math.hypot(f.x - P.x, f.z - P.z) < 80)) out.near += DT;
        }
        return out;
    };
    const skim = run(60, 4, 38, -40), high = run(30, 60, 38, -40), slow = run(30, 3, 12, -40), shallow = run(30, 4, 38, -1.5), lower = run(60, 4, 38, -40, { low: true });
    check("flying fish burst out beside whoever skims the open sea, within seconds", skim.first >= 0 && skim.first < 3.5 && skim.seen > 120 && skim.near > 20 && !skim.bad, `first after ${skim.first.toFixed(1)} s, ${skim.seen} in a minute, one within 80 m for ${skim.near.toFixed(0)} s of it`);
    check("none for an aircraft high, slow or over shallows", !high.seen && !slow.seen && !shallow.seen, `${high.seen}, ${slow.seen}, ${shallow.seen}`);
    check("no more flying fish at once than the tier's numbers", skim.most <= F.most.high && lower.most <= F.most.balanced && lower.seen < skim.seen, `${skim.most} and ${lower.most}`);
}

module.exports = { flyfishTest };
if (require.main === module) {
    let failed = 0;
    flyfishTest((name, ok, info) => { console.log(`${ok ? "ok  " : "FAIL"} ${name} (${info})`); if (!ok) failed++; }).then(() => process.exit(failed ? 1 : 0));
}
