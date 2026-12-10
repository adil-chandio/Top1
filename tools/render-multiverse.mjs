// Render 16:9 1080p Huashu All-Skills Hybrid Film: Stickman Multiverse Odyssey!
import { spawn, execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { mkdir, mkdtemp, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createCanvas } from '@napi-rs/canvas';
import { MULTI_DURATION, MULTI_FPS, MULTI_H, MULTI_W, renderMultiverseFrame } from '../src/multiverse-engine.js';
import { buildMultiverseAudio } from './multiverse-audio.mjs';

function resolveFfmpeg() {
  if (process.env.FFMPEG) return process.env.FFMPEG;
  try {
    execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' });
    return 'ffmpeg';
  } catch {
    const py = resolve(fileURLToPath(new URL('../.venv/bin/python', import.meta.url)));
    return execFileSync(py, ['-c', 'import imageio_ffmpeg; print(imageio_ffmpeg.get_ffmpeg_exe())'], { encoding: 'utf8' }).trim();
  }
}

function waitChild(child) {
  return new Promise((res, rej) => {
    child.on('error', rej);
    child.on('close', (code, sig) => (code === 0 ? res() : rej(new Error(`ffmpeg exited with ${code ?? sig}`))));
  });
}

async function main() {
  const ffmpeg = resolveFfmpeg();
  const outDir = resolve(fileURLToPath(new URL('../public/demos', import.meta.url)));
  const stillsDir = resolve(fileURLToPath(new URL('../.cache/multiverse-stills', import.meta.url)));
  await mkdir(outDir, { recursive: true });
  await mkdir(stillsDir, { recursive: true });

  const mp4Out = join(outDir, 'stickman-multiverse-odyssey.mp4');
  const posterOut = join(outDir, 'stickman-multiverse-odyssey.webp');

  const tempDir = await mkdtemp(join(tmpdir(), 'multiverse-render-'));
  const wavPath = join(tempDir, 'multiverse.wav');

  try {
    console.log('1/3 Building Urdu VO + Era-Adaptive Synth Score (Modern -> 8-Bit Chiptune -> Shinkai Piano)...');
    const { wav } = await buildMultiverseAudio();
    await writeFile(wavPath, wav);

    const canvas = createCanvas(MULTI_W, MULTI_H);
    const ctx = canvas.getContext('2d');

    const keyStamps = [
      [1.10, '01-y5-kinetic-type'],
      [11.20, '02-y4-storytime-portal'],
      [12.42, '03-transition-vox-slap'],
      [18.50, '04-y2-vox-collage'],
      [27.00, '05-y1-kurzgesagt-sea'],
      [33.32, '06-transition-card-flip'],
      [39.20, '07-t1-3b1b-math'],
      [45.45, '08-14-8bit-pixel'],
      [53.00, '09-35-shinkai-finale'],
    ];
    for (const [ts, name] of keyStamps) {
      renderMultiverseFrame(ctx, ts);
      await writeFile(join(stillsDir, `${name}.png`), canvas.toBuffer('image/png'));
    }

    // Poster frame: 53.00s (Epic Makoto Shinkai Sunset Sky + Rim-Lit Stickman + 7-Skill Badge!)
    renderMultiverseFrame(ctx, 53.00);
    const posterPng = join(tempDir, 'poster.png');
    await writeFile(posterPng, canvas.toBuffer('image/png'));
    execFileSync(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-y', '-i', posterPng, '-c:v', 'libwebp', '-quality', '88', posterOut]);

    const totalFrames = MULTI_DURATION * MULTI_FPS;
    console.log(`2/3 Rendering ${totalFrames} frames at ${MULTI_W}x${MULTI_H} (${MULTI_FPS}fps) -> H.264/AAC MP4...`);

    const child = spawn(ffmpeg, [
      '-hide_banner', '-loglevel', 'error', '-y',
      '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${MULTI_W}x${MULTI_H}`, '-r', String(MULTI_FPS), '-i', 'pipe:0',
      '-i', wavPath,
      '-c:v', 'libx264', '-profile:v', 'high', '-level:v', '4.1', '-pix_fmt', 'yuv420p',
      '-crf', '18', '-preset', 'veryfast',
      '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709',
      '-c:a', 'aac', '-b:a', '160k',
      '-movflags', '+faststart', '-shortest',
      mp4Out,
    ], { stdio: ['pipe', 'inherit', 'inherit'] });

    const done = waitChild(child);
    for (let f = 0; f < totalFrames; f++) {
      renderMultiverseFrame(ctx, f / MULTI_FPS);
      const raw = canvas.data();
      if (!child.stdin.write(raw)) {
        await Promise.race([once(child.stdin, 'drain'), done]);
      }
      if (f % (MULTI_FPS * 7) === 0) {
        console.log(`   rendered ${(f / MULTI_FPS).toFixed(1)}s / ${MULTI_DURATION}s`);
      }
    }
    child.stdin.end();
    await done;

    const info = await stat(mp4Out);
    const posterInfo = await stat(posterOut);
    console.log(`3/3 Done! MP4: ${mp4Out} (${(info.size / 1024 / 1024).toFixed(2)} MB) | Poster: ${(posterInfo.size / 1024).toFixed(1)} KB`);
  } finally {
    await rm(tempDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
