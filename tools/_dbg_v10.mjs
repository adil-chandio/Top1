import { createServer } from 'vite';
import { chromium } from 'playwright-core';
const ROOT='/home/user/Top1';
const vite = await createServer({ configFile:false, root: ROOT, server:{ port:5244, host:'0.0.0.0', allowedHosts:true, fs:{allow:[ROOT,'/tmp/v6_runtime']} }, optimizeDeps:{noDiscovery:true, include:[]} });
await vite.listen();
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM, headless:true, args:['--no-sandbox','--disable-dev-shm-usage','--enable-webgl','--ignore-gpu-blocklist','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'], env:{...process.env, LD_LIBRARY_PATH:'/tmp/sparticuz_libs/al2023/lib:/tmp/sparticuz_libs/swiftshader', FONTCONFIG_PATH:'/tmp/sparticuz_libs/fonts'} });
const page = await browser.newPage({viewport:{width:960,height:540}});
page.on('pageerror',e=>console.error('ERR',e.message.slice(0,300)));
await page.goto('http://127.0.0.1:5244/projects/python-gape-v10-tabahi/page_v10_tabahi.html?w=960&h=540');
await page.waitForFunction(()=>window.__IMAX_READY__===true,null,{timeout:240000});
for (const f of [60,150,700,850,1100]) {
  await page.evaluate(fr=>window.renderFramePNG(fr,{showCaptions:false}), f);
  const d = await page.evaluate(()=>window.__V10DBG__());
  console.log(f, JSON.stringify(d));
}
await browser.close(); await vite.close();
