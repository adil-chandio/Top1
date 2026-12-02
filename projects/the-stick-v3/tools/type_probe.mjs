// type_probe.mjs — render text beats over the real plate and keep every frame, full size.
//   node projects/the-stick-v3/tools/type_probe.mjs 0.7 3.2 7.9
//   node projects/the-stick-v3/tools/type_probe.mjs --all --plate frames/shot_03.png
import { openLab, saveJpeg } from './boot.mjs';

const args = process.argv.slice(2);
let plate = '';
const times = [];
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--plate') { plate = args[++i]; continue; }
  if (args[i] === '--all') { times.push('ALL'); continue; }
  times.push(Number(args[i]));
}

const url = `/projects/the-stick-v3/page_stick_typelab.html?${plate ? 'plate=' + encodeURIComponent(plate) : ''}`;
const { page, close } = await openLab(url, { readyFlag: '__TYPE_READY__' });

const report = await page.evaluate(() => window.__TYPE_INFO__.report);
console.log('[type] report', JSON.stringify(report));

const beats = await page.evaluate(() => window.__TYPE_BEATS__);
const picks = times.includes('ALL') || !times.length
  ? beats.map((b) => ({ t: +(b.t + 0.45).toFixed(2), label: b.style }))
  : times.map((t) => ({ t, label: 'ask' }));

for (const p of picks) {
  const r = await page.evaluate((t) => window.renderTypeFrameAt(t), p.t);
  const out = `/home/user/Top1/projects/the-stick-v3/probe_out/type_${String(p.t).replace('.', '_')}.jpg`;
  saveJpeg(r.b64, out);
  console.log(`[type] t=${String(p.t).padEnd(5)} ${String(r.beat || '-').padEnd(28)} px=${r.info?.px} scale=${r.info?.scale} -> ${out}`);
}

console.log('[type] beats', JSON.stringify(beats.map((b) => `${b.t}:${b.style}:${b.words}w:${Math.round(b.fit.px)}px`)));
await close();
