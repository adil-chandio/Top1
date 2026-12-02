// master_probe.mjs — render frames from the composite master and keep them, full size.
//   node projects/the-stick-v3/tools/master_probe.mjs 6.2 12.4 26.4
//   node projects/the-stick-v3/tools/master_probe.mjs --nolaws 6.2   (A/B)
import { openLab, saveJpeg } from './boot.mjs';

const argv = process.argv.slice(2);
const flags = {};
const times = [];
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (a === '--nolaws') { flags.laws = 'none'; continue; }
  if (a === '--nopost') { flags.post = '0'; continue; }
  if (a === '--notype') { flags.type = '0'; continue; }
  if (a === '--dress') { flags.dress = 'all'; continue; }
  if (a === '--plancam') { flags.cam = 'plan'; continue; }
  times.push(Number(a));
}
const qs = new URLSearchParams(flags).toString();
const { page, close } = await openLab(`/projects/the-stick-v3/page_stick_master.html?${qs}`, { readyFlag: '__MASTER_READY__' });
console.log('[master] info', JSON.stringify(await page.evaluate(() => window.__MASTER_INFO__)).slice(0, 400));

const tag = Object.entries(flags).map(([k, v]) => `${k}${v}`).join('_') || 'full';
for (const t of times.length ? times : [6.2]) {
  const r = await page.evaluate((tt) => window.renderMasterFrameAt(tt, 1), t);
  const p = saveJpeg(r.b64, `/home/user/Top1/projects/the-stick-v3/probe_out/master_${tag}_${String(t).replace('.', '_')}.jpg`);
  console.log(`[master] t=${String(t).padEnd(5)} S${r.shot}${r.planShot ? '/' + r.planShot : ''} ${r.mm}mm  gl ${String(r.glMs).padStart(5)}ms move=${String(r.move || '-').padEnd(14)} type=${r.type?.beat || '-'} px=${r.type?.px || '-'} -> ${p}`);
}
await close();
