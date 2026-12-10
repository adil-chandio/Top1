// Render 16:9 1080p Storytime Stickman Animation (`y4_storytime` style) + Urdu Narration & Lip-Sync
import { spawn, execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { mkdir, mkdtemp, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createCanvas } from '@napi-rs/canvas';
import { STORY_DURATION, STORY_FPS, STORY_H, STORY_W, renderStorytimeFrame } from '../src/storytime-engine.js';
import { buildStorytimeMaster } from './storytime-audio.mjs';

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
  const stillsDir = resolve(fileURLToPath(new URL('../.cache/storytime-stills', import.meta.url)));
  await mkdir(outDir, { recursive: true });
  await mkdir(stillsDir, { recursive: true });

  const mp4Out = join(outDir, 'stickman-storytime-bug.mp4');
  const posterOut = join(outDir, 'stickman-storytime-bug.webp');

  const tempDir = await mkdtemp(join(tmpdir(), 'storytime-render-'));
  const wavPath = join(tempDir, 'storytime.wav');

  try {
    console.log('1/3 Building Urdu Voiceover + Comedy SFX Master WAV & 24fps VO_ENV...');
    const { wav, voEnv } = await buildStorytimeMaster();
    await writeFile(wavPath, wav);
    await writeFile(
      resolve(fileURLToPath(new URL('../src/storytime-vo-env.js', import.meta.url))),
      `// Auto-generated 24fps RMS lip-sync envelope from Urdu voiceover\nexport const STORY_VO_ENV = ${JSON.stringify(voEnv)};\n`,
    );

    const canvas = createCanvas(STORY_W, STORY_H);
    const ctx = canvas.getContext('2d');

    // Export 6 QA stills across all 5 y4_storytime shot types!
    const keyStamps = [
      [2.85, '01-medium-desk-point'],
      [8.85, '02-insert-deleted-semicolon'],
      [15.80, '03-insert-3400-errors'],
      [18.95, '04-smash-reaction-closeup'],
      [25.20, '05-tiny-wide-330am'],
      [36.40, '06-jumpin-4-hours-punchline'],
    ];
    for (const [ts, name] of keyStamps) {
      renderStorytimeFrame(ctx, ts);
      await writeFile(join(stillsDir, `${name}.png`), canvas.toBuffer('image/png'));
    }

    // Poster frame: 36.40s expressive punchline ("5 Min = 4 GHANTAY?!")
    renderStorytimeFrame(ctx, 36.40);
    const posterPng = join(tempDir, 'poster.png');
    await writeFile(posterPng, canvas.toBuffer('image/png'));
    execFileSync(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-y', '-i', posterPng, '-c:v', 'libwebp', '-quality', '88', posterOut]);

    const totalFrames = STORY_DURATION * STORY_FPS;
    console.log(`2/3 Rendering ${totalFrames} frames at ${STORY_W}x${STORY_H} (${STORY_FPS}fps) -> H.264/AAC MP4...`);

    const child = spawn(ffmpeg, [
      '-hide_banner', '-loglevel', 'error', '-y',
      '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${STORY_W}x${STORY_H}`, '-r', String(STORY_FPS), '-i', 'pipe:0',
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
      renderStorytimeFrame(ctx, f / STORY_FPS);
      const raw = canvas.data();
      if (!child.stdin.write(raw)) {
        await Promise.race([once(child.stdin, 'drain'), done]);
      }
      if (f % (STORY_FPS * 5) === 0) {
        console.log(`   rendered ${(f / STORY_FPS).toFixed(1)}s / ${STORY_DURATION}s`);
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
