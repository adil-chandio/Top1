// render_probe.mjs — render one frame of the law lab and save it, for measurement.
//   node projects/the-stick-v3/tools/render_probe.mjs all 6.2
//   node projects/the-stick-v3/tools/render_probe.mjs none 6.2
import { createRequire } from 'node:module';
import fs from 'node:fs';
const rt = createRequire('/tmp/v6_runtime/package.json');
const { createServer } = rt('vite'); const { chromium } = rt('playwright-core');
const ROOT = '/home/user/Top1';
process.env.LD_LIBRARY_PATH = ['/tmp/sparticuz_libs/lib', '/tmp/sparticuz_libs/swiftshader']
  .filter(d => { try { return fs.existsSync(d); } catch { return false; } })
  .join(':') || process.env.LD_LIBRARY_PATH || '';
if (fs.existsSync('/tmp/sparticuz_libs/fonts')) process.env.FONTCONFIG_PATH = '/tmp/sparticuz_libs/fonts';
const mode = process.argv[2] || 'all';
const T = Number(process.argv[3] || 6.2);
const vite = await createServer({ configFile: false, root: ROOT, optimizeDeps: { noDiscovery: true, include: [] },
  resolve: { alias: { three: '/tmp/v6_runtime/node_modules/three' } },
  server: { port: 0, host: '127.0.0.1', logLevel: 'error', fs: { allow: [ROOT, '/tmp/v6_runtime'] } } });
await vite.listen(); const port = vite.httpServer.address().port;
const chromiumPkg = rt('@sparticuz/chromium');
const chromiumMod = chromiumPkg.default || chromiumPkg;
const exePath = await chromiumMod.executablePath();
const browser = await chromium.launch({ executablePath: exePath, headless: true,
  args: [...(chromiumMod.args || []), '--no-sandbox', '--disable-dev-shm-usage',
         '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1080, height: 1920 } });
page.on('pageerror', e => console.log('[ERR]', String(e.message).slice(0, 200)));
const laws = mode === 'none' ? 'none' : 'skin,eyes,hair,face,wear,ground,lens';
const url = `http://127.0.0.1:${port}/projects/the-stick-v3/page_stick_lawlab.html?laws=${laws}&lens=0&post=${mode === 'none' ? 0 : 1}`;
await page.goto(url, { waitUntil: 'load', timeout: 180000 });
await page.waitForFunction(() => window.__STICK_LAWLAB_READY__ === true, null, { timeout: 180000 });
const info = await page.evaluate(() => window.__LAW_INFO__);
const r = await page.evaluate(([t]) => window.renderLawFrameAt(t, 1, false), [T]);
const out = `${ROOT}/projects/the-stick-v3/probe_out/probe_${mode}_${String(T).replace('.', '_')}.jpg`;
fs.writeFileSync(out, Buffer.from(r.b64, 'base64'));
console.log(`[${mode}] glMs ${r.glMs} apply ${JSON.stringify(info.report.ms)} -> ${out}`);
await browser.close(); await vite.close();
