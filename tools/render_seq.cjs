// MONARCH T1: SEQUENCE RENDERER — frames [START..END) as PNGs, resume-safe!
const { chromium } = require("playwright-core");
const http = require("http"); const fs = require("fs"); const path = require("path");
const sparticuz = (m => m.default || m)(require("@sparticuz/chromium"));
const PAGE = process.argv[2] || "/projects/polar-bear-3d/page_v10.html";
const START = Number(process.argv[3] || 0);
const END = Number(process.argv[4] || 3024);
const W = Number(process.argv[5] || 1280), H = Number(process.argv[6] || 720);
const OUTDIR = process.argv[7] || "/tmp/v10seq";
const mime = { ".html": "text/html", ".js": "application/javascript", ".mjs": "application/javascript", ".json": "application/json", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".woff2": "font/woff2", ".glb": "model/gltf-binary" };
(async () => {
  fs.mkdirSync(OUTDIR, { recursive: true });
  const server = http.createServer((req, res) => {
    const cleanUrl = req.url.split("?")[0].replace(/^\/@fs/, "");
    let filePath = cleanUrl.startsWith("/tmp/") ? cleanUrl : path.join(process.cwd(), cleanUrl);
    if (!fs.existsSync(filePath) && cleanUrl.startsWith("/node_modules/")) filePath = path.join("/tmp/v6_runtime", cleanUrl);
    if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) { res.writeHead(404); res.end(); return; }
    if (cleanUrl.endsWith(".html")) {
      let html = fs.readFileSync(filePath, "utf8");
      html = html.replace("\"three\":", "\"three/examples/jsm/\": \"/tmp/v6_runtime/node_modules/three/examples/jsm/\", \"three\":");
      res.writeHead(200, { "Content-Type": "text/html" }); res.end(html); return;
    }
    res.writeHead(200, { "Content-Type": mime[path.extname(filePath)] || "application/octet-stream" });
    fs.createReadStream(filePath).pipe(res);
  });
  await new Promise(r => server.listen(0, "127.0.0.1", r));
  const port = server.address().port;
  const execPath = fs.existsSync("/usr/bin/google-chrome") ? "/usr/bin/google-chrome" : await sparticuz.executablePath();
  const browser = await chromium.launch({ executablePath: execPath, headless: true,
    args: ["--no-sandbox","--disable-setuid-sandbox","--disable-dev-shm-usage","--use-gl=angle","--use-angle=swiftshader","--enable-webgl","--ignore-gpu-blocklist"] });
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  await page.goto(`http://127.0.0.1:${port}${PAGE}?w=${W}&h=${H}`, { waitUntil: "load", timeout: 60000 });
  await page.waitForFunction("window.__IMAX_READY__ === true", null, { timeout: 30000 });
  console.log(`READY ${W}x${H} frames ${START}..${END-1}`);
  let done = 0, skipped = 0;
  const t0 = Date.now();
  for (let f = START; f < END; f++) {
    const p = path.join(OUTDIR, `f${String(f).padStart(5, "0")}.png`);
    if (fs.existsSync(p) && fs.statSync(p).size > 1000) { skipped++; continue; }
    const data = await page.evaluate((fr) => window.renderFramePNG(fr), f);
    fs.writeFileSync(p, Buffer.from(data.split(",")[1], "base64"));
    done++;
    if (done % 25 === 0) {
      const rate = done / ((Date.now() - t0) / 1000);
      const eta = Math.round((END - f) / rate / 60);
      console.log(`FRAME ${f} done=${done} skip=${skipped} rate=${rate.toFixed(2)}/s eta=${eta}m`);
    }
  }
  console.log(`SEQ DONE frames=${done} skipped=${skipped} total=${END-START}`);
  await browser.close(); server.close();
  process.exit(0);
})().catch(e => { console.error("FATAL", e); process.exit(1); });
