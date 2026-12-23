// Which game a test's pages play (src/mode.js): the tests of the full game ask for it, whatever src/data/mode.js says.
//   const browser = playing("full", await chromium.launch(...))   every page and context opened from it from now on,
//                                                                 but for an address with ?mode= of its own
exports.playing = (mode, browser) => {
    const ask = async p => { await p.addInitScript(m => { window.__skyMode = m; }, mode); return p; };
    // (Playwright's newPage opens its context through newContext, so that one is enough for both)
    const context = browser.newContext.bind(browser);
    // asIs: a page that asks for nothing, as a player opens the game
    browser.asIs = async o => (await context(o)).newPage();
    browser.newContext = async o => ask(await context(o));
    return browser;
};
