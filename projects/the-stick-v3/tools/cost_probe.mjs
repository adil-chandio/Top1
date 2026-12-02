// cost_probe.mjs — steady-state cost of a flag set: N consecutive frames inside one shot,
// first frame dropped (it pays shader compile + any once-per-shot work), GPU-finished time.
//   node tools/cost_probe.mjs 9.0 "" "exposure=1"
import { openLab } from './boot.mjs';
const [t0, ...cfgs] = process.argv.slice(2);
for (const qs of cfgs) {
  const { page, close } = await openLab(`/projects/the-stick-v3/page_stick_master.html?cam=plan&dress=all${qs ? '&' + qs : ''}`, { readyFlag: '__MASTER_READY__', quiet: true });
  const ms = [];
  for (let i = 0; i < 5; i++) {
    const r = await page.evaluate((tt) => { const x = window.renderMasterFrameAt(tt, Math.round(tt * 30)); return { gpu: x.gpuMs, total: x.breakdown.total }; }, Number(t0) + i / 30);
    ms.push(r);
  }
  const steady = ms.slice(1);
  const avg = (k) => Math.round(steady.reduce((a, r) => a + r[k], 0) / steady.length);
  console.log(`[cost] ${(qs || 'v1').padEnd(14)} first ${ms[0].total} ms | steady gpu ${avg('gpu')} ms, total ${avg('total')} ms  (${steady.map((r) => r.total).join(', ')})`);
  await close();
}
process.exit(0);
