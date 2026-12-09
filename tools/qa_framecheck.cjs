// MONARCH QA ROBOT — automated "KHUD DEKH" self-review! (task 45)
// Usage: node tools/qa_framecheck.cjs <page> <framesCSV> <out.json> [strip.jpg]
const { chromium } = require("playwright-core");
const http = require("http"); const fs = require("fs"); const path = require("path");
const sparticuz = (m => m.default || m)(require("@sparticuz/chromium"));
const PAGE = process.argv[2] || "/projects/polar-bear-3d/page_v6.html";
const FRAMES = (process.argv[3] || "24,75,170,240,297,430").split(",").map(Number);
const OUT = process.argv[4] || "exports/qa_report.json";
const STRIP = process.argv[5] || "exports/qa_strip.jpg";
const W = 480, H = 270;
const mime = { ".html": "text/html", ".js": "application/javascript", ".mjs": "application/javascript", ".json": "application/json", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".woff2": "font/woff2", ".glb": "model/gltf-binary" };

function analyze(buf) {
  // buf = raw RGB from pngjs
  let sum = 0, black = 0, blown = 0;
  const n = W * H;
  const lum = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const r = buf[i * 3], g = buf[i * 3 + 1], b = buf[i * 3 + 2];
    const L = 0.299 * r + 0.587 * g + 0.114 * b;
    lum[i] = L; sum += L;
    if (L < 12) black++;
    if (L > 243) blown++;
  }
  const mean = sum / n;
  let varsum = 0;
  for (let i = 0; i < n; i++) varsum += (lum[i] - mean) * (lum[i] - mean);
  const contrast = Math.sqrt(varsum / n);
  // center subject energy (edge strength in middle 50% box)
  let edges = 0, cnt = 0;
  const x0 = Math.floor(W * 0.25), x1 = Math.floor(W * 0.75), y0 = Math.floor(H * 0.18), y1 = Math.floor(H * 0.82);
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    const i = y * W + x;
    const dx = Math.abs(lum[i + 1] - lum[i]), dy = Math.abs(lum[i + W] - lum[i]);
    edges += (dx + dy); cnt++;
  }
  const edgeEnergy = edges / cnt;
  return { mean: +mean.toFixed(1), blackPct: +(100 * black / n).toFixed(1), blownPct: +(100 * blown / n).toFixed(1), contrast: +contrast.toFixed(1), edgeEnergy: +edgeEnergy.toFixed(2) };
}

function verdict(m) {
  const fails = [], warns = [];
  if (m.blackPct > 60) fails.push(`black ${m.blackPct}%`);
  if (m.mean < 16) fails.push(`too dark (${m.mean})`);
  if (m.mean > 246) fails.push(`blown (${m.mean})`);
  if (m.contrast < 18) fails.push(`flat (${m.contrast})`);
  if (m.contrast < 30) warns.push(`low contrast (${m.contrast})`);
  if (m.blownPct > 25) warns.push(`highlights blown ${m.blownPct}%`);
  if (m.edgeEnergy < 4.5) warns.push(`weak subject (${m.edgeEnergy})`);
  if (fails.length) return "FAIL";
  if (warns.length) return "WARN";
  return "PASS";
}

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
    args: ["--no-sandbox", "--disable-setuid-sandbox", "--disable-dev-shm-usage", "--use-gl=angle", "--use-angle=swiftshader", "--enable-webgl", "--ignore-gpu-blocklist"] });
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  await page.goto(`http://127.0.0.1:${port}${PAGE}?w=${W}&h=${H}`, { waitUntil: "load", timeout: 60000 });
  await page.waitForFunction("window.__IMAX_READY__ === true", null, { timeout: 30000 });
  const { PNG } = require("pngjs");
  const report = { page: PAGE, frames: [], verdicts: {} };
  const files = [];
  for (const f of FRAMES) {
    const data = await page.evaluate((fr) => window.renderFramePNG(fr), f);
    const buf = Buffer.from(data.split(",")[1], "base64");
    const png = PNG.sync.read(buf);
    const m = analyze(png.data);
    const v = verdict(m);
    report.frames.push({ frame: f, ...m, verdict: v });
    const p = `/tmp/qa_${f}.png`; fs.writeFileSync(p, buf); files.push(p);
  }
  await browser.close(); server.close();
  const counts = { PASS: 0, WARN: 0, FAIL: 0 };
  report.frames.forEach(fr => counts[fr.verdict]++);
  report.summary = counts;
  report.score = Math.round(100 * (counts.PASS + 0.55 * counts.WARN) / report.frames.length);
  report.overall = counts.FAIL > 0 ? "FAIL" : (counts.WARN > report.frames.length / 2 ? "WARN" : "PASS");
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(report, null, 1));
  // annotated strip
  const { execSync } = require("child_process");
  const pyPath = '/tmp/qa_stitch.py';
  fs.writeFileSync(pyPath, `from PIL import Image\nimport sys\nfiles=sys.argv[1:]\nims=[Image.open(f).convert('RGB') for f in files]\nw,h=ims[0].size; cols=2; rows=(len(ims)+1)//2\ncanvas=Image.new('RGB',(w*cols,h*rows),(10,12,18))\nfor i,im in enumerate(ims):\n    canvas.paste(im,(w*(i%cols),h*(i//cols)))\ncanvas.save('${STRIP}',quality=86)\nprint('QA STRIP ->', '${STRIP}')\n`);
  execSync(`PYTHONPATH=/tmp/py python3 ${pyPath} ${files.join(" ")}`, { stdio: "inherit" });
  console.log(JSON.stringify(report.summary) + " SCORE=" + report.score + "/100 OVERALL=" + report.overall);
  console.log(report.frames.map(f => `f${f.frame}: ${f.verdict} lum=${f.mean} ctr=${f.contrast} edge=${f.edgeEnergy} blk=${f.blackPct}%`).join("\n"));
})().catch(e => { console.error("FATAL", e); process.exit(1); });
