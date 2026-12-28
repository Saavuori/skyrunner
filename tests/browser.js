// A browser with WebGPU for the tests: the game draws with nothing else.
//   const { browser, via } = await gpuBrowser();   via: which one it is, in words
// On a computer without a graphics card (GitHub's) it is Playwright's Chromium on SwiftShader's Vulkan driver, which needs a
// Vulkan driver installed on Linux (Mesa's: .github/workflows/tests.yml), or the canvas has no shared image and the device
// is lost after a few frames. On Windows and macOS it is the installed Chrome on the real graphics card, without a window
// or sound. --gpu and --cpu ask for one of the two.
const { chromium } = require("playwright");
const CPU = ["SwiftShader Vulkan", { args: ["--mute-audio", "--enable-unsafe-webgpu", "--use-angle=vulkan", "--enable-features=Vulkan", "--use-vulkan=swiftshader", "--disable-vulkan-surface"] }];
const GPU = ["installed Chrome", { channel: "chrome", headless: true, args: ["--mute-audio", "--enable-unsafe-webgpu", "--enable-gpu", "--ignore-gpu-blocklist", ...(process.platform === "win32" ? ["--use-angle=d3d11"] : [])] }];
exports.gpuBrowser = async (args = process.argv) => {
    const order = args.includes("--gpu") ? [GPU] : args.includes("--cpu") ? [CPU] : process.platform === "linux" ? [CPU, GPU] : [GPU, CPU], said = [];
    const http = require("http"), srv = http.createServer((q, r) => { r.writeHead(200, { "Content-Type": "text/html" }); r.end("<title>WebGPU?</title>"); });
    await new Promise(ok => srv.listen(0, ok));
    try {
        for (const [via, opts] of order) {
            let b;
            try { b = await chromium.launch(opts); } catch (e) { said.push(`${via}: ${e.message.split("\n")[0]}`); continue; }
            const p = await b.newPage();
            await p.goto(`http://localhost:${srv.address().port}/`);
            if (await p.evaluate(async () => !!(navigator.gpu && await navigator.gpu.requestAdapter()))) { await p.close(); return { browser: b, via }; }
            said.push(`${via}: no WebGPU adapter`);
            await b.close();
        }
    } finally { srv.close(); }
    throw new Error(`the tests need a browser with WebGPU: ${said.join("; ")}`);
};
