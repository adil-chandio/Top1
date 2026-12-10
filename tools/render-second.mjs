// ONE SECOND — 1920x1080 · 30 fps · 54.0 s · multiverse_odyssey grammar, new film.
// Renders stills first (self-QA), then streams raw RGBA to x264 with the score.
import { spawn, execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { mkdir, mkdtemp, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createCanvas } from '@napi-rs/canvas';
import {
  SECOND_W, SECOND_H, SECOND_FPS, SECOND_DURATION,
  renderSecondFrame, makeGrainTile, SECOND_CUT_TIMES,
} from '../src/second-engine.js';
import { buildSecondAudio } from './second-audio.mjs';

function resolveFfmpeg() {
  if (process.env.FFMPEG) return process.env.FFMPEG;
  try {
    execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' });
    return 'ffmpeg';
  } catch {
    return '/tmp/py/imageio_ffmpeg/binaries/ffmpeg-linux-x86_64-v9.0.2';
  }
}

function waitChild(child) {
  return new Promise((res, rej) => {
    child.on('error', rej);
    child.on('close', (code, sig) => (code === 0 ? res() : rej(new Error(`ffmpeg exited with ${code ?? sig}`))));
  });
}

const SLUG = process.env.SECOND_SLUG || 'one-second-seven-worlds';

async function main() {
  const ffmpeg = resolveFfmpeg();
  const outDir = resolve(fileURLToPath(new URL('../public/demos', import.meta.url)));
  const stillsDir = resolve(fileURLToPath(new URL('../.cache/second-stills', import.meta.url)));
  await mkdir(outDir, { recursive: true });
  await mkdir(stillsDir, { recursive: true });

  const mp4Out = join(outDir, `${SLUG}.mp4`);
  const posterOut = join(outDir, `${SLUG}.webp`);

  const tempDir = await mkdtemp(join(tmpdir(), 'second-render-'));
  const wavPath = join(tempDir, 'score.wav');

  try {
    console.log('1/4 Score + foley (pure code DSP → loudnorm -14.5 LUFS)...');
    const { wav } = await buildSecondAudio();
    await writeFile(wavPath, wav);

    const canvas = createCanvas(SECOND_W, SECOND_H);
    const ctx = canvas.getContext('2d');
    ctx._grainTile = makeGrainTile(createCanvas);

    // key stamps: one per world + every transition's midpoint
    const stamps = [
      [1.10, '01_w1_kinetic'],
      [4.40, '02_t1_shatter'],
      [7.20, '03_w2_storm'],
      [10.10, '04_w2_heat'],
      [11.95, '05_t2_pulse'],
      [14.20, '06_w3_heart'],
      [18.10, '07_w3_trace'],
      [19.70, '08_t3_feather'],
      [22.60, '09_w4_hummingbird'],
      [25.80, '10_w4_ticker'],
      [27.40, '11_t4_prism'],
      [30.50, '12_w5_light'],
      [34.10, '13_w5_readout'],
      [35.20, '14_t5_crush'],
      [38.20, '15_w6_orbit'],
      [41.60, '16_w6_formula'],
      [42.95, '17_t6_sunburst'],
      [46.20, '18_w7_sky'],
      [52.80, '19_finale_badge'],
    ];
    for (const [ts, name] of stamps) {
      renderSecondFrame(ctx, ts);
      await writeFile(join(stillsDir, `${name}.png`), canvas.toBuffer('image/png'));
    }

    // poster: the finale badge over the sky
    renderSecondFrame(ctx, 51.60);
    const posterPng = join(tempDir, 'poster.png');
    await writeFile(posterPng, canvas.toBuffer('image/png'));
    execFileSync(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-y', '-i', posterPng, '-c:v', 'libwebp', '-quality', '90', posterOut]);

    const totalFrames = Math.round(SECOND_DURATION * SECOND_FPS);
    console.log(`2/4 ${totalFrames} frames @ ${SECOND_W}x${SECOND_H} ${SECOND_FPS}fps · cuts at ${SECOND_CUT_TIMES.map((c) => c.toFixed(2)).join(' / ')}`);

    const child = spawn(ffmpeg, [
      '-hide_banner', '-loglevel', 'error', '-y',
      '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${SECOND_W}x${SECOND_H}`, '-r', String(SECOND_FPS), '-i', 'pipe:0',
      '-i', wavPath,
      '-c:v', 'libx264', '-profile:v', 'high', '-level:v', '4.1', '-pix_fmt', 'yuv420p',
      '-crf', '20', '-preset', 'medium', '-g', '30', '-bf', '2',
      '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709',
      '-c:a', 'aac', '-b:a', '192k', '-ar', '48000',
      '-movflags', '+faststart', '-shortest',
      mp4Out,
    ], { stdio: ['pipe', 'inherit', 'inherit'] });

    const done = waitChild(child);
    for (let f = 0; f < totalFrames; f++) {
      renderSecondFrame(ctx, f / SECOND_FPS);
      const raw = canvas.data();
      if (!child.stdin.write(raw)) await Promise.race([once(child.stdin, 'drain'), done]);
      if (f % (SECOND_FPS * 6) === 0) console.log(`   ${(f / SECOND_FPS).toFixed(1)}s / ${SECOND_DURATION}s`);
    }
    child.stdin.end();
    await done;

    const info = await stat(mp4Out);
    const pinfo = await stat(posterOut);
    console.log(`3/4 MP4 ${mp4Out} (${(info.size / 1048576).toFixed(2)} MiB)`);
    console.log(`4/4 Poster ${posterOut} (${(pinfo.size / 1024).toFixed(0)} KB)`);
  } finally {
    await rm(tempDir, { recursive: true, force: true });
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
