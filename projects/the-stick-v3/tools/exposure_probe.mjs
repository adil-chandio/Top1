// exposure_probe.mjs — render the SAME instants under different pipeline flags and
// measure each with the audit ruler (tools/audit_frames.mjs). One table, no opinions.
//   node tools/exposure_probe.mjs --times 2.5,8.5,20.5 --cfg base: --cfg nopost:post=0 --cfg L0:exposure=1
// Every cfg is "<name>:<k=v&k=v>" appended to ?cam=plan&dress=all&type=0.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { openLab, saveJpeg } from './boot.mjs';

const HERE = '/home/user/Top1/projects/the-stick-v3';
const args = process.argv.slice(2);
const times = (args[args.indexOf('--times') + 1] || '6.5').split(',').map(Number);
const cfgs = [];
args.forEach((a, i) => { if (a === '--cfg') { const [n, ...r] = args[i + 1].split(':'); cfgs.push({ name: n, qs: r.join(':') }); } });
if (!cfgs.length) cfgs.push({ name: 'base', qs: '' });
const BASE = args.includes('--withtype') ? 'cam=plan&dress=all' : 'cam=plan&dress=all&type=0';
const outDir = `${HERE}/probe_out/exposure`;
fs.mkdirSync(outDir, { recursive: true });

const rows = [];
for (const cfg of cfgs) {
  const { page, close } = await openLab(`/projects/the-stick-v3/page_stick_master.html?${BASE}${cfg.qs ? '&' + cfg.qs : ''}`, { readyFlag: '__MASTER_READY__', quiet: true });
  for (const t of times) {
    let r = await page.evaluate((tt) => window.renderMasterFrameAt(tt, Math.round(tt * 30)), t);
    const firstMs = r.glMs;
    // --steady: render the same frame again so the time excludes one-off per-shot work
    if (args.includes('--steady')) { r = await page.evaluate((tt) => window.renderMasterFrameAt(tt, Math.round(tt * 30)), t); r.firstMs = firstMs; }
    const f = saveJpeg(r.b64, `${outDir}/${cfg.name}_${String(t).replace('.', '_')}.jpg`);
    const exp = await page.evaluate(() => window.__MASTER_DBG__?.expLaw?.report?.() || null);
    const rec = exp ? exp[exp.length - 1] : null;
    rows.push({ cfg: cfg.name, t, shot: r.planShot, scene: r.scene, file: f, glMs: r.glMs, firstMs, exp: rec });
  }
  if (args.includes('--dump')) {
    const rep = await page.evaluate(() => window.__MASTER_DBG__?.expLaw?.report?.() || null);
    if (rep) fs.writeFileSync(`${outDir}/${cfg.name}_law_report.json`, JSON.stringify(rep, null, 1));
  }
  await close();
}
const audit = JSON.parse(execFileSync('node', [`${HERE}/tools/audit_frames.mjs`, '--json', ...rows.map((r) => r.file)], { encoding: 'utf8', maxBuffer: 1 << 26 }));
rows.forEach((r, i) => Object.assign(r, audit[i]));
const pad = (v, n) => String(v ?? '-').padEnd(n);
console.log(['cfg', 't', 'shot', 'scene', 'YAVG', 'dead%', 'near%', 'clip%', 'sat', 'hues', 'detail', 'edge%', 'ms', 'law exp/fill/limit'].map((h, i) => pad(h, [10, 6, 5, 7, 6, 6, 6, 6, 6, 5, 7, 6, 6, 18][i])).join(''));
for (const r of rows) {
  console.log([pad(r.cfg, 10), pad(r.t, 6), pad(r.shot, 5), pad(r.scene, 7), pad(r.yavg, 6), pad(r.clipLoPct, 6), pad(r.nearBlackPct, 6), pad(r.clipHiPct, 6), pad(r.sat, 6), pad(r.huesInUse, 5), pad(r.detail, 7), pad(r.edgePct, 6), pad(r.glMs, 6),
    r.exp ? `${r.exp.exposure}/${r.exp.fill}/${r.exp.limitedBy || r.exp.exempt}` : '-'].join(''));
}
for (const cfg of cfgs) {
  const rs = rows.filter((r) => r.cfg === cfg.name);
  const mean = (k, f = () => true) => { const x = rs.filter(f); return x.length ? (x.reduce((a, r) => a + r[k], 0) / x.length).toFixed(1) : '-'; };
  const nv = (r) => r.scene !== 'dark';
  console.log(`MEAN ${pad(cfg.name, 8)} all: YAVG ${mean('yavg')} dead ${mean('clipLoPct')}% near ${mean('nearBlackPct')}% clip ${mean('clipHiPct')}% | non-void: YAVG ${mean('yavg', nv)} dead ${mean('clipLoPct', nv)}% near ${mean('nearBlackPct', nv)}% clip ${mean('clipHiPct', nv)}% sat ${mean('sat', nv)} detail ${mean('detail', nv)} edge ${mean('edgePct', nv)}% | gl ${mean('glMs')} ms`);
}
fs.writeFileSync(`${outDir}/last_table.json`, JSON.stringify(rows.map(({ file, ...x }) => ({ ...x, file: file.split('/').pop() })), null, 1));
process.exit(0);
