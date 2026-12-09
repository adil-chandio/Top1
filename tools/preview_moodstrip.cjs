// MONARCH PREVIEW T1: mood strip — N key frames at low-res, FAST! (~40s total)
const { chromium } = require("playwright-core");
const http = require("http"); const fs = require("fs"); const path = require("path");
const sparticuz = (m => m.default || m)(require("@sparticuz/chromium"));
const PAGE = process.argv[2] || "/projects/polar-bear-3d/page_v4.html";
const FRAMES = (process.argv[3] || "24,75,125,170,240,297,357,430").split(",").map(Number);
const W = 960, H = 540, OUT = process.argv[4] || "exports/preview-moodstrip.jpg";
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
  const files = [];
  for (const f of FRAMES) {
    const data = await page.evaluate((fr) => window.renderFramePNG(fr), f);
    const p = `/tmp/mood_${f}.png`;
    fs.writeFileSync(p, Buffer.from(data.split(",")[1], "base64"));
    files.push(p);
  }
  await browser.close(); server.close();
  // stitch strip
  const { execSync } = require("child_process");
  const PY = `from PIL import Image\nimport sys\nfiles=sys.argv[1:]\nims=[Image.open(f) for f in files]\nw,h=ims[0].size; sc=0.5\ncols=2; rows=(len(ims)+1)//2\ncanvas=Image.new('RGB',(int(w*sc)*cols,int(h*sc)*rows),(10,12,18))\nfor i,im in enumerate(ims):\n    im=im.resize((int(w*sc),int(h*sc)))\n    canvas.paste(im,(int(w*sc)*(i%cols),int(h*sc)*(i//cols)))\ncanvas.save('${OUT}',quality=88)\nprint('MOOD STRIP ->', '${OUT}', canvas.size)`;
  execSync(`PYTHONPATH=/tmp/py python3 -c "${PY}" ${files.join(" ")}`, { stdio: "inherit" });
})().catch(e => { console.error("FATAL", e); process.exit(1); });
