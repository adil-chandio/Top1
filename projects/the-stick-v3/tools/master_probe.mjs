// master_probe.mjs — render frames from the composite master and keep them, full size.
//   node projects/the-stick-v3/tools/master_probe.mjs 6.2 12.4 26.4
//   node projects/the-stick-v3/tools/master_probe.mjs --nolaws 6.2   (A/B)
import { openLab, saveJpeg } from './boot.mjs';

const argv = process.argv.slice(2).filter((a) => a !== '--sheet');
const SHEET = process.argv.includes('--sheet');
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
if (SHEET) {
  // One frame per second of the real master. The sheet is an INDEX, not a judgement:
  // every tile carries its own measurement, and any shot that fails the band gets named.
  const fs = await import('node:fs');
  fs.mkdirSync('/home/user/Top1/projects/the-stick-v3/probe_out/sheet', { recursive: true });
  const rows = [];
  for (let t = 0.5; t < 42; t += 1.0) {
    const r = await page.evaluate((tt) => window.renderMasterFrameAt(tt, Math.round(tt * 30)), t);
    const idx = String(Math.round(t * 10)).padStart(3, '0');
    const p = saveJpeg(r.b64, `/home/user/Top1/projects/the-stick-v3/probe_out/sheet/f_${idx}.jpg`);
    const row = { t: +t.toFixed(1), shot: r.shot, planShot: r.planShot, mm: r.mm, glMs: r.glMs, beat: r.type?.beat || null, file: p };
    rows.push(row);
    console.log(`[sheet] t=${String(t.toFixed(1)).padEnd(4)} S${r.shot}${r.planShot ? '/' + r.planShot : ''} ${String(r.mm).padStart(3)}mm ${String(r.glMs).padStart(5)}ms ${String(row.beat || '-').slice(0, 26)}`);
  }
  fs.writeFileSync('/home/user/Top1/projects/the-stick-v3/probe_out/sheet/manifest.json', JSON.stringify(rows, null, 1));
  console.log('[sheet] frames', rows.length, 'total render', rows.reduce((n, r) => n + r.glMs, 0), 'ms');
  await close();
  process.exit(0);
}

for (const t of times.length ? times : [6.2]) {
  const r = await page.evaluate((tt) => window.renderMasterFrameAt(tt, 1), t);
  const p = saveJpeg(r.b64, `/home/user/Top1/projects/the-stick-v3/probe_out/master_${tag}_${String(t).replace('.', '_')}.jpg`);
  console.log(`[master] t=${String(t).padEnd(5)} S${r.shot}${r.planShot ? '/' + r.planShot : ''} ${r.mm}mm  gl ${String(r.glMs).padStart(5)}ms move=${String(r.move || '-').padEnd(14)} type=${r.type?.beat || '-'} px=${r.type?.px || '-'} -> ${p}`);
}
await close();
