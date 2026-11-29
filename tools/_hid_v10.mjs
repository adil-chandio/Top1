import { createServer } from 'vite';
import { chromium } from 'playwright-core';
import fs from 'fs';
const ROOT = process.cwd();
const vite = await createServer({ configFile:false, root: ROOT, server:{ port: 5242, host:'0.0.0.0', fs:{ allow:[ROOT,'/tmp/v6_runtime'] } }, optimizeDeps:{noDiscovery:true, include:[]} });
await vite.listen();
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM, headless: true,
  args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'],
  env:{...process.env, LD_LIBRARY_PATH:'/tmp/sparticuz_libs/al2023/lib:/tmp/sparticuz_libs/swiftshader', VK_ICD_FILENAMES:'/tmp/sparticuz_libs/swiftshader/vk_swiftshader_icd.json', FONTCONFIG_PATH:'/tmp/sparticuz_libs/fonts'} });
const page = await browser.newPage({ viewport:{width:600,height:340} });
await page.goto('http://127.0.0.1:5242/projects/python-gape-v10-tabahi/page_v10_tabahi.html?w=600&h=340');
await page.waitForFunction(()=>window.__IMAX_READY__===true, null, {timeout:180000});
const urls = await page.evaluate(()=>window.__AB_SAVE__(560, [["glottis"],["upper"],["tongue"]]));
urls.forEach((u,i)=>fs.writeFileSync(`/tmp/v10qa/hid_${i}.png`, Buffer.from(u.split(',')[1],'base64')));
await browser.close(); await vite.close();
