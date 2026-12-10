// Render 16:9 1080p Kurzgesagt-Style Ancient Creatures Explainer (`y1_kurzgesagt` Anomalocaris)
import { spawn, execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { mkdir, mkdtemp, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createCanvas } from '@napi-rs/canvas';
import { ANOM_DURATION, ANOM_FPS, ANOM_H, ANOM_W, renderAnomalocarisFrame } from '../src/anomalocaris-engine.js';
import { buildAnomalocarisAudio } from './anomalocaris-audio.mjs';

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
  const stillsDir = resolve(fileURLToPath(new URL('../.cache/anomalocaris-stills', import.meta.url)));
  await mkdir(outDir, { recursive: true });
  await mkdir(stillsDir, { recursive: true });

  const mp4Out = join(outDir, 'anomalocaris-kurzgesagt.mp4');
  const posterOut = join(outDir, 'anomalocaris-kurzgesagt.webp');

  const tempDir = await mkdtemp(join(tmpdir(), 'anomalocaris-render-'));
  const wavPath = join(tempDir, 'anomalocaris.wav');

  try {
    console.log('1/3 Building Urdu Science Voiceover + Kurzgesagt Synth Score & SFX (48kHz WAV)...');
    const wav = await buildAnomalocarisAudio();
    await writeFile(wavPath, wav);

    const canvas = createCanvas(ANOM_W, ANOM_H);
    const ctx = canvas.getContext('2d');

    const keyStamps = [
      [3.50, '01-cambrian-silhouette'],
      [11.20, '02-anomalocaris-reveal'],
      [22.80, '03-stickman-diver-scale'],
      [25.25, '04-eye-scale-dive'],
      [31.50, '05-16000-hex-lenses'],
      [43.20, '06-circular-saw-jaw'],
    ];
    for (const [ts, name] of keyStamps) {
      renderAnomalocarisFrame(ctx, ts);
      await writeFile(join(stillsDir, `${name}.png`), canvas.toBuffer('image/png'));
    }

    // Poster frame: 22.80s (Glowing Anomalocaris + Stickman Scuba Diver 1m scale comparison!)
    renderAnomalocarisFrame(ctx, 22.80);
    const posterPng = join(tempDir, 'poster.png');
    await writeFile(posterPng, canvas.toBuffer('image/png'));
    execFileSync(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-y', '-i', posterPng, '-c:v', 'libwebp', '-quality', '88', posterOut]);

    const totalFrames = ANOM_DURATION * ANOM_FPS;
    console.log(`2/3 Rendering ${totalFrames} frames at ${ANOM_W}x${ANOM_H} (${ANOM_FPS}fps) -> H.264/AAC MP4...`);

    const child = spawn(ffmpeg, [
      '-hide_banner', '-loglevel', 'error', '-y',
      '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${ANOM_W}x${ANOM_H}`, '-r', String(ANOM_FPS), '-i', 'pipe:0',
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
      renderAnomalocarisFrame(ctx, f / ANOM_FPS);
      const raw = canvas.data();
      if (!child.stdin.write(raw)) {
        await Promise.race([once(child.stdin, 'drain'), done]);
      }
      if (f % (ANOM_FPS * 6) === 0) {
        console.log(`   rendered ${(f / ANOM_FPS).toFixed(1)}s / ${ANOM_DURATION}s`);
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
