import { createServer } from 'vite';
import { chromium } from 'playwright-core';
import fs from 'fs';
const ROOT = process.cwd();
const frames = (process.argv[2] || '40,120,260,360,470,560,660,760,900,1000,1120,1250,1350,1440,1520,1550').split(',').map(Number);
const port = 5233;
const vite = await createServer({ configFile:false, root: ROOT, server:{ port, host:'0.0.0.0', allowedHosts: true, fs:{ allow:[ROOT,'/tmp/v6_runtime'] } }, optimizeDeps:{noDiscovery:true, include:[]} });
await vite.listen();
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM, headless: true,
  args:['--no-sandbox','--disable-dev-shm-usage','--enable-webgl','--ignore-gpu-blocklist','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--js-flags=--max-old-space-size=3072'],
  env: { ...process.env, LD_LIBRARY_PATH:'/tmp/sparticuz_libs/al2023/lib:/tmp/sparticuz_libs/swiftshader', VK_ICD_FILENAMES:'/tmp/sparticuz_libs/swiftshader/vk_swiftshader_icd.json', FONTCONFIG_PATH:'/tmp/sparticuz_libs/fonts' },
});
const DW = parseInt(process.env.PW||'1280',10), DH = parseInt(process.env.PH||'720',10);
const page = await browser.newPage({ viewport:{width:DW,height:DH} });
page.on('pageerror', e=>console.error('[PAGEERR]', e.message.slice(0,400)));
page.on('console', m=>{ const t=m.text(); if(m.type()==='error') console.error('[CONSOLE]', t.slice(0,400)); else console.log('[LOG]', t.slice(0,200)); });
const t0=Date.now();
await page.goto(`http://127.0.0.1:${port}/projects/python-gape-v10-tabahi/page_v10_tabahi.html?w=${DW}&h=${DH}`);
await page.waitForFunction(()=>window.__IMAX_READY__===true, null, {timeout:240000});
console.log('[READY]', ((Date.now()-t0)/1000).toFixed(1)+'s');
fs.mkdirSync('/tmp/v10qa', {recursive:true});
for (const f of frames) {
  const url = await page.evaluate((fr)=>window.renderFramePNG(fr), f);
  fs.writeFileSync(`/tmp/v10qa/${process.env.TAG||'f'}_${String(f).padStart(4,'0')}.png`, Buffer.from(url.split(',')[1],'base64'));
  console.log('rendered', f);
}
await browser.close(); await vite.close();
