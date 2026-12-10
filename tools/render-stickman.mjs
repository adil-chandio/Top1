// Render 16:9 1080p Stickman Action Animation MP4 + Poster WebP + QA Stills
import { spawn, execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { mkdir, mkdtemp, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createCanvas } from '@napi-rs/canvas';
import { DURATION, FPS, STAGE_H, STAGE_W, renderStickmanFrame } from '../src/stickman-engine.js';
import { synthesizeStickmanAudio } from './stickman-audio.mjs';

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
  const stillsDir = resolve(fileURLToPath(new URL('../.cache/stickman-stills', import.meta.url)));
  await mkdir(outDir, { recursive: true });
  await mkdir(stillsDir, { recursive: true });

  const mp4Out = join(outDir, 'stickman-rooftop-duel.mp4');
  const posterOut = join(outDir, 'stickman-rooftop-duel.webp');

  const tempDir = await mkdtemp(join(tmpdir(), 'stickman-render-'));
  const wavPath = join(tempDir, 'stickman.wav');

  try {
    console.log('1/3 Synthesizing 48kHz stereo soundtrack & combat Foley...');
    const wav = synthesizeStickmanAudio(DURATION, 48000);
    await writeFile(wavPath, wav);

    const canvas = createCanvas(STAGE_W, STAGE_H);
    const ctx = canvas.getContext('2d');

    // Export QA keyframe stills first so we can visually inspect every beat!
    const keyStamps = [
      [1.1, '01-rooftop-sprint'],
      [2.55, '02-gap-frontflip'],
      [7.48, '03-crimson-clash'],
      [11.15, '04-bullet-time-dodge'],
      [14.66, '05-sky-drop-slam'],
      [16.8, '06-hero-landing'],
    ];
    for (const [ts, name] of keyStamps) {
      renderStickmanFrame(ctx, ts);
      await writeFile(join(stillsDir, `${name}.png`), canvas.toBuffer('image/png'));
    }

    // Export high-impact poster frame (11.15s Matrix Backbend Dodge!)
    renderStickmanFrame(ctx, 11.15);
    const posterPng = join(tempDir, 'poster.png');
    await writeFile(posterPng, canvas.toBuffer('image/png'));
    execFileSync(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-y', '-i', posterPng, '-c:v', 'libwebp', '-quality', '88', posterOut]);

    console.log(`2/3 Rendering ${DURATION * FPS} frames at ${STAGE_W}x${STAGE_H} (${FPS}fps) -> H.264/AAC MP4...`);
    const child = spawn(ffmpeg, [
      '-hide_banner', '-loglevel', 'error', '-y',
      '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${STAGE_W}x${STAGE_H}`, '-r', String(FPS), '-i', 'pipe:0',
      '-i', wavPath,
      '-c:v', 'libx264', '-profile:v', 'high', '-level:v', '4.1', '-pix_fmt', 'yuv420p',
      '-crf', '18', '-preset', 'veryfast',
      '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709',
      '-c:a', 'aac', '-b:a', '160k',
      '-movflags', '+faststart', '-shortest',
      mp4Out,
    ], { stdio: ['pipe', 'inherit', 'inherit'] });

    const done = waitChild(child);
    const totalFrames = DURATION * FPS;
    for (let f = 0; f < totalFrames; f++) {
      const t = f / FPS;
      renderStickmanFrame(ctx, t);
      const raw = canvas.data(); // Zero-copy RGBA Uint8Array from @napi-rs/canvas!
      if (!child.stdin.write(raw)) {
        await Promise.race([once(child.stdin, 'drain'), done]);
      }
      if (f % (FPS * 3) === 0) {
        console.log(`   rendered ${(f / FPS).toFixed(1)}s / ${DURATION}s`);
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
