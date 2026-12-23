// Which game a test's pages play (src/mode.js): the tests of the full game ask for it, whatever src/data/mode.js says.
//   const browser = playing("full", await chromium.launch(...))   every page and context opened from it from now on,
//                                                                 but for an address with ?mode= of its own
exports.playing = (mode, browser) => {
    const ask = async p => { await p.addInitScript(m => { window.__skyMode = m; }, mode); return p; };
    // (asIs: a page that asks for nothing, as a player opens the game)
    const page = browser.asIs = browser.newPage.bind(browser), context = browser.newContext.bind(browser);
    browser.newPage = async (...a) => ask(await page(...a));
    browser.newContext = async (...a) => ask(await context(...a));
    return browser;
};
