const puppeteer = require('/home/user/Top1/node_modules/puppeteer');
const fs = require('fs');
const path = require('path');
const W=+(process.env.W||1080), H=+(process.env.H||1920);
const OUT=process.env.OVOUT||'/tmp/kotwal_v14/overlays';
const PAGE=process.env.PAGE||'kotwal-danda-v14-singularity';
const FPS=30, TOTAL=1200;
fs.mkdirSync(OUT,{recursive:true});
(async()=>{
  const b=await puppeteer.launch({executablePath:'/tmp/chromium',headless:true,
    protocolTimeout:600000,
    args:['--no-sandbox','--disable-setuid-sandbox','--use-gl=angle','--use-angle=swiftshader',
      '--enable-unsafe-swiftshader','--disable-dev-shm-usage','--no-zygote']});
  const p=await b.newPage();
  p.on('pageerror',e=>console.log('[ERR]',e.message.slice(0,200)));
  await p.goto(`http://127.0.0.1:8099/projects/${PAGE}/page_kotwal_type.html?w=${W}&h=${H}`,
    {waitUntil:'networkidle2',timeout:120000});
  await p.waitForFunction('window.TYPE_READY===true',{timeout:60000});
  let drawn=0;
  for(let f=0;f<TOTAL;f++){
    const r=await p.evaluate((t)=>{ const on=window.drawTypeFrame(t);
      return on ? window.document.querySelector('canvas').toDataURL('image/png') : null; }, f/FPS);
    const o=path.join(OUT,`o${String(f).padStart(5,'0')}.png`);
    if(r){ fs.writeFileSync(o, Buffer.from(r.split(',')[1],'base64')); drawn++; }
    else if(fs.existsSync(o)) fs.unlinkSync(o);
    if(f%200===0) console.log(f, drawn);
  }
  console.log('TYPE_DONE drawn',drawn);
  await b.close();
})().catch(e=>{console.log('FATAL',e.message);process.exit(1);});
