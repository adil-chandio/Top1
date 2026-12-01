import { createServer } from 'vite';
import { chromium } from 'playwright-core';
const ROOT = process.cwd();
const vite = await createServer({ configFile:false, root: ROOT, server:{ port: 5234, host:'0.0.0.0', fs:{ allow:[ROOT,'/tmp/v6_runtime'] } }, optimizeDeps:{noDiscovery:true, include:[]} });
await vite.listen();
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM, headless: true,
  args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'],
  env:{...process.env, LD_LIBRARY_PATH:'/tmp/sparticuz_libs/al2023/lib:/tmp/sparticuz_libs/swiftshader', VK_ICD_FILENAMES:'/tmp/sparticuz_libs/swiftshader/vk_swiftshader_icd.json', FONTCONFIG_PATH:'/tmp/sparticuz_libs/fonts'} });
const page = await browser.newPage({ viewport:{width:900,height:520} });
page.on('pageerror', e=>console.error('[PAGEERR]', e.message.slice(0,200), String(e.stack||'').split('\n').slice(0,5).join(' | ')));
await page.goto('http://127.0.0.1:5234/projects/python-gape-v10-tabahi/page_v10_tabahi.html?w=900&h=520');
await page.waitForFunction(()=>window.__IMAX_READY__===true, null, {timeout:180000});
const rows = await page.evaluate(()=>{
  window.__V10C__();
  const w = window.__V10W__;
  const cam = window.__V10CAM__;
  w.scene.updateMatrixWorld(true);
  cam.updateMatrixWorld(true);
  const ray = new (cam.constructor.prototype.constructor === undefined ? Object : window.__RC__)();
  return window.__PICK__();
});
console.log(JSON.stringify(rows, null, 1));
await browser.close(); await vite.close();
