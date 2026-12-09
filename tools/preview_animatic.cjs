// MONARCH PREVIEW T2: animatic — whole timeline at low-res/low-fps, FAST (~2-3 min!)
const { chromium } = require("playwright-core");
const http = require("http"); const fs = require("fs"); const path = require("path");
const { execSync } = require("child_process");
const sparticuz = (m => m.default || m)(require("@sparticuz/chromium"));
const PAGE = process.argv[2] || "/projects/polar-bear-3d/page_v4.html";
const TOTAL = Number(process.argv[3] || 480);           // design frames
const STEP = Number(process.argv[4] || 12);             // every Nth frame
const DUR = Number(process.argv[5] || 20.0);            // seconds of final animatic
const OUT = process.argv[6] || "exports/preview-animatic.mp4";
const W = 640, H = 360;
const mime = { ".html": "text/html", ".js": "application/javascript", ".mjs": "application/javascript", ".json": "application/json", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".woff2": "font/woff2", ".glb": "model/gltf-binary" };
(async () => {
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
  const n = Math.ceil(TOTAL / STEP);
  const hold = DUR / n;
  fs.rmSync("/tmp/anim", { recursive: true, force: true });
  fs.mkdirSync("/tmp/anim", { recursive: true });
  let i = 0;
  for (let f = 0; f < TOTAL; f += STEP) {
    const data = await page.evaluate((fr) => window.renderFramePNG(fr), f);
    fs.writeFileSync(`/tmp/anim/f${String(i).padStart(3, "0")}.png`, Buffer.from(data.split(",")[1], "base64"));
    i++;
    if (i % 10 === 0) console.log(`animatic ${i}/${n} frames`);
  }
  await browser.close(); server.close();
  const FF = "/tmp/py/imageio_ffmpeg/binaries/ffmpeg-linux-x86_64-v9.0.2";
  execSync(`"${FF}" -y -framerate ${1 / hold} -i /tmp/anim/f%03d.png -c:v libx264 -pix_fmt yuv420p -crf 22 "${OUT}" -loglevel error`, { stdio: "inherit" });
  console.log(`ANIMATIC -> ${OUT} (${DUR}s, ${n} frames @ ${W}x${H})`);
})().catch(e => { console.error("FATAL", e); process.exit(1); });
