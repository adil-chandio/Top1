import { createServer } from 'vite';
import { chromium } from 'playwright-core';
import fs from 'fs';
const ROOT = process.cwd();
const vite = await createServer({ configFile:false, root: ROOT, server:{ port: 5240, host:'0.0.0.0', fs:{ allow:[ROOT,'/tmp/v6_runtime'] } }, optimizeDeps:{noDiscovery:true, include:[]} });
await vite.listen();
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM, headless: true,
  args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'],
  env:{...process.env, LD_LIBRARY_PATH:'/tmp/sparticuz_libs/al2023/lib:/tmp/sparticuz_libs/swiftshader', VK_ICD_FILENAMES:'/tmp/sparticuz_libs/swiftshader/vk_swiftshader_icd.json', FONTCONFIG_PATH:'/tmp/sparticuz_libs/fonts'} });
const page = await browser.newPage({ viewport:{width:760,height:440} });
page.on('pageerror', e=>console.error('[PAGEERR]', e.message.slice(0,200)));
await page.goto('http://127.0.0.1:5240/projects/python-gape-v10-tabahi/page_v10_tabahi.html?w=760&h=440');
await page.waitForFunction(()=>window.__IMAX_READY__===true, null, {timeout:180000});
const frame = Number(process.argv[2] || 700);
const res = await page.evaluate((fr)=>{
  const w = window.__V10W__;
  window.renderFramePNG(fr, { showCaptions:false });
  const p = new (w.headRig.position.constructor)(); w.headRig.getWorldPosition(p);
  const c = [p.x, p.y, p.z];
  const R = 0.46;
  const shots = [
    [c[0]+R*0.95, c[1]+R*0.30, c[2]+R*0.30], // profile-ish right
    [c[0]+R*0.70, c[1]+R*0.55, c[2]+R*0.70], // 3/4 high right
    [c[0]-R*0.95, c[1]+R*0.28, c[2]+R*0.28], // profile left
    [c[0]+R*0.20, c[1]+R*0.85, c[2]+R*0.30], // top-down
  ];
  const urls = shots.map((s)=>window.__SHOTIMG__(fr, s, c, false));
  return { c, urls, hs: w.headRig.scale.x };
}, frame);
console.log('center', res.c.map(v=>v.toFixed(3)).join(','), 'headScale', res.hs);
res.urls.forEach((u,i)=>fs.writeFileSync(`/tmp/v10qa/orbit_${i}.png`, Buffer.from(u.split(',')[1],'base64')));
await browser.close(); await vite.close();
