// Which game a test's pages play (src/mode.js), and on which graphics tier (src/render/tier.js: High, in place of Auto's test of
// the computer, unless the page sets its own window.__skyGfx or saved settings): the tests of the full game ask for it, whatever src/data/mode.js says.
//   const browser = playing("full", await chromium.launch(...))   every page and context opened from it from now on,
//                                                                 but for an address with ?mode= of its own
exports.playing = (mode, browser) => {
    const ask = async p => { await p.addInitScript(m => { window.__skyMode = m; window.__skyGfx = "high"; }, mode); return p; };
    // (Playwright's newPage opens its context through newContext, so that one is enough for both)
    const context = browser.newContext.bind(browser);
    // asIs: a page that asks for nothing but the tier, as a player opens the game
    browser.asIs = async o => { const p = await (await context(o)).newPage(); await p.addInitScript(() => { window.__skyGfx = "high"; }); return p; };
    browser.newContext = async o => ask(await context(o));
    return browser;
};
