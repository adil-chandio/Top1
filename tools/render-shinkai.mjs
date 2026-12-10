// Render 40-Second Pure `35_shinkai` 1080p Motivational Anime Short Film!
import { spawn, execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { mkdir, mkdtemp, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createCanvas } from '@napi-rs/canvas';
import { SHINKAI_DURATION, SHINKAI_FPS, SHINKAI_H, SHINKAI_W, renderShinkaiFilmFrame } from '../src/shinkai-engine.js';
import { buildShinkaiAudio } from './shinkai-audio.mjs';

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
  const stillsDir = resolve(fileURLToPath(new URL('../.cache/shinkai-stills', import.meta.url)));
  await mkdir(outDir, { recursive: true });
  await mkdir(stillsDir, { recursive: true });

  const mp4Out = join(outDir, 'shinkai-chasing-dreams.mp4');
  const posterOut = join(outDir, 'shinkai-chasing-dreams.webp');

  const tempDir = await mkdtemp(join(tmpdir(), 'shinkai-render-'));
  const wavPath = join(tempDir, 'shinkai.wav');

  try {
    console.log('1/3 Building 40.0s Urdu VO + Emotional Shinkai Piano/Strings + Rain & Fumikiri Train Foley...');
    const wav = await buildShinkaiAudio();
    await writeFile(wavPath, wav);

    const canvas = createCanvas(SHINKAI_W, SHINKAI_H);
    const ctx = canvas.getContext('2d');

    const keyStamps = [
      [4.20, '01-act1-rainy-window-desk'],
      [16.40, '02-act2-fumikiri-dawn-train'],
      [26.50, '03-act3-wet-mirror-road'],
      [37.20, '04-act4-golden-rooftop-sunrise'],
    ];
    for (const [ts, name] of keyStamps) {
      renderShinkaiFilmFrame(ctx, ts);
      await writeFile(join(stillsDir, `${name}.png`), canvas.toBuffer('image/png'));
    }

    // Poster frame: 37.20s (Golden Rooftop Sunrise + Towering Cumulonimbus + Starburst Flare!)
    renderShinkaiFilmFrame(ctx, 37.20);
    const posterPng = join(tempDir, 'poster.png');
    await writeFile(posterPng, canvas.toBuffer('image/png'));
    execFileSync(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-y', '-i', posterPng, '-c:v', 'libwebp', '-quality', '88', posterOut]);

    const totalFrames = SHINKAI_DURATION * SHINKAI_FPS;
    console.log(`2/3 Rendering ${totalFrames} frames at ${SHINKAI_W}x${SHINKAI_H} (${SHINKAI_FPS}fps) -> H.264/AAC MP4...`);

    const child = spawn(ffmpeg, [
      '-hide_banner', '-loglevel', 'error', '-y',
      '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${SHINKAI_W}x${SHINKAI_H}`, '-r', String(SHINKAI_FPS), '-i', 'pipe:0',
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
      renderShinkaiFilmFrame(ctx, f / SHINKAI_FPS);
      const raw = canvas.data();
      if (!child.stdin.write(raw)) {
        await Promise.race([once(child.stdin, 'drain'), done]);
      }
      if (f % (SHINKAI_FPS * 5) === 0) {
        console.log(`   rendered ${(f / SHINKAI_FPS).toFixed(1)}s / ${SHINKAI_DURATION}s`);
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
