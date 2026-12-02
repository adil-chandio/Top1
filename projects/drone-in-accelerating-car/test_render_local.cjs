const { chromium } = require("playwright-core");
const http = require("http");
const fs = require("fs");
const path = require("path");
const sparticuz = require("@sparticuz/chromium");

const W = 1080, H = 1920, SLUG = "drone-in-accelerating-car";
const mime = { ".html": "text/html", ".js": "application/javascript", ".mjs": "application/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".jpg": "image/jpeg", ".woff2": "font/woff2", ".glb": "model/gltf-binary" };

(async () => {
  const server = http.createServer((req, res) => {
    const cleanUrl = req.url.split("?")[0].replace(/^\/@fs/, "");
    let filePath = cleanUrl.startsWith("/tmp/") ? cleanUrl : path.join(process.cwd(), cleanUrl);
    if (!fs.existsSync(filePath) && cleanUrl.startsWith("/node_modules/")) filePath = path.join("/tmp/v6_runtime", cleanUrl);
    if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) { res.writeHead(404); res.end(); return; }
    if (cleanUrl.endsWith("page.html")) {
      let html = fs.readFileSync(filePath, "utf8");
      html = html.replace("\"three\":", "\"three/examples/jsm/\": \"/tmp/v6_runtime/node_modules/three/examples/jsm/\", \"three\":");
      res.writeHead(200, { "Content-Type": "text/html" }); res.end(html); return;
    }
    res.writeHead(200, { "Content-Type": mime[path.extname(filePath)] || "application/octet-stream" });
    fs.createReadStream(filePath).pipe(res);
  });
  await new Promise(r => server.listen(0, "127.0.0.1", r));
  const execPath = fs.existsSync("/usr/bin/google-chrome") ? "/usr/bin/google-chrome" : await sparticuz.executablePath();
  const browser = await chromium.launch({
    executablePath: execPath, headless: true,
    args: ["--no-sandbox", "--disable-setuid-sandbox", "--disable-dev-shm-usage", "--use-gl=angle", "--use-angle=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist"]
  });
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  page.on("console", (m) => console.log("[CONSOLE]", m.type(), m.text()));
  page.on("pageerror", (e) => console.log("[PAGEERROR]", e.message));
  await page.goto(`http://127.0.0.1:${server.address().port}/projects/${SLUG}/page.html`, { waitUntil: "networkidle" });
  try {
    await page.waitForFunction(() => typeof window.renderFrame === "function", { timeout: 15000 });
    console.log("[OK] renderFrame available");
    for (const f of [0, 500, 1300, 2000]) {
      await page.evaluate((frameIdx) => {
        window.renderFrame(frameIdx);
        const gl = document.querySelector("canvas").getContext("webgl2") || document.querySelector("canvas").getContext("webgl");
        const buf = new Uint8Array(4 * 4);
        gl.readPixels(500, 900, 2, 2, gl.RGBA, gl.UNSIGNED_BYTE, buf);
        console.log("PIXELS", frameIdx, Array.from(buf.slice(0, 8)).join(","));
      }, f);
    }
    console.log("[OK] 4 frames rendered");
  } catch (e) {
    console.log("[FAIL]", e.message);
  }
  await browser.close();
  server.close();
})();
