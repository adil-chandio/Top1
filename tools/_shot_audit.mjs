import { createServer } from 'vite';
import { chromium } from 'playwright-core';
import fs from 'fs';
const ROOT = process.cwd();
const vite = await createServer({ configFile:false, root: ROOT, server:{ port: 5199, host:'0.0.0.0' }, optimizeDeps:{noDiscovery:true, include:[]} });
await vite.listen();
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM,
  headless: true,
  args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'],
  env: { ...process.env, LD_LIBRARY_PATH:'/tmp/sparticuz_libs/al2023/lib:/tmp/sparticuz_libs/swiftshader', VK_ICD_FILENAMES:'/tmp/sparticuz_libs/swiftshader/vk_swiftshader_icd.json', FONTCONFIG_PATH:'/tmp/sparticuz_libs/fonts' },
});
const page = await browser.newPage({ viewport:{width:1280,height:720} });
page.on('pageerror', e=>console.error('[PAGEERR]', e.message));
page.on('console', m=>{ if(m.type()==='error') console.error('[CONSOLE]', m.text()); else console.log('[LOG]', m.text()); });
await page.goto('http://127.0.0.1:5199/projects/python-gape-v10-tabahi/page_rig_audit.html');
await page.waitForFunction(()=>window.__IMAX_READY__===true, null, {timeout:120000});
const rep = await page.evaluate(()=>window.auditReport);
console.log(JSON.stringify(rep,null,1));
for (const f of [0, 20, 40]) {
  const url = await page.evaluate((fr)=>window.renderFramePNG(fr), f);
  fs.writeFileSync(`/tmp/audit10/rig_${f}.png`, Buffer.from(url.split(',')[1],'base64'));
}
await browser.close(); await vite.close();
