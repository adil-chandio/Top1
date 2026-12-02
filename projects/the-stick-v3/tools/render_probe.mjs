// render_probe.mjs — render one law-lab frame and keep it, for measurement.
//   node projects/the-stick-v3/tools/render_probe.mjs all 6.2
//   node projects/the-stick-v3/tools/render_probe.mjs none 6.2
import { openLab, saveJpeg } from './boot.mjs';

const mode = process.argv[2] || 'all';
const T = Number(process.argv[3] || 6.2);
const laws = mode === 'none' ? 'none' : 'skin,eyes,hair,face,wear,ground,lens';
const url = `/projects/the-stick-v3/page_stick_lawlab.html?laws=${laws}&lens=0&post=${mode === 'none' ? 0 : 1}`;

const { page, close } = await openLab(url, { readyFlag: '__STICK_LAWLAB_READY__' });
const info = await page.evaluate(() => window.__LAW_INFO__);
const r = await page.evaluate((t) => window.renderLawFrameAt(t, 1, false), T);
const out = saveJpeg(r.b64, `/home/user/Top1/projects/the-stick-v3/probe_out/probe_${mode}_${String(T).replace('.', '_')}.jpg`);
console.log(`[${mode}] glMs ${r.glMs} apply ${JSON.stringify(info.report.ms)} -> ${out}`);
await close();
