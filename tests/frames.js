// The frames of a test page, stepped by hand. A frame is stepped as ever, but drawn only while the graphics card has
// nothing left to draw, or when a check looks at it (__raf(t, true)). Without a graphics card a picture takes 2 to 4 s,
// and the hundreds of frames a loop steps would all be drawn after it, for nobody to see: the next answer from the card,
// or the next page's start, waited many minutes for them.
// A check that looks at anything drawing does (a picture, a count of what is drawn or sent to the card, an error of the
// card's) must ask for its frames with show.
//   await page.addInitScript(holdFrames);      before the game loads: holds the render loop
//   await page.evaluate(drawWhenFree);         once the game is there; until then every frame is drawn
// __raf(t, show) returns whether the frame was drawn.

// runs inside the page before the game
exports.holdFrames = () => { window.requestAnimationFrame = cb => { window.__raf = (t, show) => window.__frame ? window.__frame(cb, t, show) : (cb(t), true); return 1; }; };

// runs inside the page, once the game is there
exports.drawWhenFree = async () => {
    const { renderer } = await import("/src/render/graphics.js"), queue = renderer.backend.device.queue, none = () => {};
    let busy = false;
    window.__frame = (step, t, show) => {
        if (busy && !show) { const draw = renderer.render; renderer.render = none; try { step(t); } finally { renderer.render = draw; } return false; }
        step(t); busy = true; queue.onSubmittedWorkDone().then(() => busy = false); return true;
    };
};
