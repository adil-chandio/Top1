// render_master.mjs — render the whole film from the composite master, frame by letter.
//   node projects/the-stick-v3/tools/render_master.mjs --workers 2 --out /home/user/Top1/projects/the-stick-v3/video_full/frames
// Resumable: a frame that already exists on disk is skipped, so a killed run continues.
// 30 fps, 1080x1920, no shortcuts — every frame goes through laws + cinema post + type + set.
import fs from 'node:fs';
import path from 'node:path';
import { openLab } from './boot.mjs';

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const FPS = 30;
const FROM = Number(arg('from', 0));
const TO = Number(arg('to', 42));
const WORKERS = Number(arg('workers', 2));
const OUT = arg('out', '/home/user/Top1/projects/the-stick-v3/video_full/frames');
const QUERY = arg('query', 'cam=plan&dress=all');
fs.mkdirSync(OUT, { recursive: true });

const total = Math.round((TO - FROM) * FPS);
const file = (i) => path.join(OUT, `f_${String(i).padStart(5, '0')}.jpg`);
const todo = [];
for (let i = Math.round(FROM * FPS); i < Math.round(TO * FPS); i++) if (!fs.existsSync(file(i))) todo.push(i);
console.log(`[render] ${total} frames in range, ${todo.length} to render, ${WORKERS} worker(s)`);

const started = Date.now();
let done = 0;
let bytes = 0;

async function worker(id) {
  const { page, close } = await openLab(`/projects/the-stick-v3/page_stick_master.html?${QUERY}`, { readyFlag: '__MASTER_READY__', quiet: true });
  try {
    for (let k = id; k < todo.length; k += WORKERS) {
      const i = todo[k];
      const t = i / FPS;
      const r = await page.evaluate(([tt, idx]) => window.renderMasterFrameAt(tt, idx), [t, i]);
      const buf = Buffer.from(r.b64, 'base64');
      fs.writeFileSync(file(i), buf);
      bytes += buf.length; done++;
      if (done % 25 === 0 || done === todo.length) {
        const el = (Date.now() - started) / 1000;
        const rate = done / el;
        const left = (todo.length - done) / Math.max(rate, 1e-6);
        console.log(`[render] ${done}/${todo.length} frames · ${rate.toFixed(2)} fps · ${(bytes / 1048576).toFixed(0)} MB · eta ${Math.round(left / 60)} min · last t=${t.toFixed(2)}`);
      }
    }
  } finally {
    await close();
  }
}

await Promise.all(Array.from({ length: WORKERS }, (_, i) => worker(i)));
console.log(`[render] DONE ${done} frames in ${Math.round((Date.now() - started) / 60000)} min`);
