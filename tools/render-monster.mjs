// Render "THE CONTROLLED MONSTER" — 36.0s cinematic film (1080p 30fps)
// Painted keyframes + virtual camera moves + rain/ember FX + kinetic typography.
import { spawn, execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { mkdir, mkdtemp, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createCanvas, GlobalFonts } from '@napi-rs/canvas';
import {
  MONSTER_DURATION, MONSTER_FPS, MONSTER_FONTS, MONSTER_H, MONSTER_W,
  renderMonsterFilmFrame,
} from '../src/monster-engine.js';
import { loadMonsterFrames } from './monster-plates.mjs';
import { buildMonsterAudio } from './monster-audio.mjs';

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

// stills used for QA
const STILLS = [1.6, 3.4, 5.6, 8.4, 10.9, 13.6, 17.5, 20.6, 24.9, 26.9, 30.4, 33.3];

async function main() {
  const ffmpeg = resolveFfmpeg();
  const outDir = resolve(fileURLToPath(new URL('../public/demos', import.meta.url)));
  const stillsDir = resolve(fileURLToPath(new URL('../.cache/monster-stills', import.meta.url)));
  // Painted keyframe plates ship with the site (webp, ~1.2 MB total) at public/plates/monster
  const frameDir = resolve(fileURLToPath(new URL('../public/plates/monster', import.meta.url)));
  const fontDir = resolve(fileURLToPath(new URL('../public/fonts', import.meta.url)));
  GlobalFonts.registerFromPath(join(fontDir, 'Anton-Regular.ttf'), MONSTER_FONTS.display);
  GlobalFonts.registerFromPath(join(fontDir, 'BebasNeue-Regular.ttf'), MONSTER_FONTS.subtitle);
  await mkdir(outDir, { recursive: true });
  await mkdir(stillsDir, { recursive: true });

  const mp4Out = join(outDir, 'controlled-monster-dark.mp4');
  const posterOut = join(outDir, 'controlled-monster-dark.webp');

  const tempDir = await mkdtemp(join(tmpdir(), 'monster-render-'));

  try {
    console.log('0/3 Loading painted keyframes...');
    await loadMonsterFrames(frameDir);

    console.log('1/3 Building 36.0s score + foley + English VO...');
    const { wav } = await buildMonsterAudio();
    const wavPath = join(tempDir, 'monster.wav');
    await writeFile(wavPath, wav);

    const canvas = createCanvas(MONSTER_W, MONSTER_H);
    const ctx = canvas.getContext('2d');
    const opts = {};

    for (const ts of STILLS) {
      renderMonsterFilmFrame(ctx, ts, opts);
      await writeFile(join(stillsDir, `v3-${ts.toFixed(1)}.png`), canvas.toBuffer('image/png'));
    }

    // poster: the shadow reveal
    renderMonsterFilmFrame(ctx, 20.6, opts);
    const posterPng = join(tempDir, 'poster.png');
    await writeFile(posterPng, canvas.toBuffer('image/png'));
    execFileSync(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-y', '-i', posterPng, '-c:v', 'libwebp', '-quality', '92', posterOut]);

    const totalFrames = Math.round(MONSTER_DURATION * MONSTER_FPS);
    console.log(`2/3 Rendering ${totalFrames} frames at ${MONSTER_W}x${MONSTER_H} (${MONSTER_FPS}fps)...`);

    const child = spawn(ffmpeg, [
      '-hide_banner', '-loglevel', 'error', '-y',
      '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${MONSTER_W}x${MONSTER_H}`, '-r', String(MONSTER_FPS), '-i', 'pipe:0',
      '-i', wavPath,
      '-c:v', 'libx264', '-profile:v', 'high', '-level:v', '4.1', '-pix_fmt', 'yuv420p',
      '-crf', '19', '-preset', 'medium',
      '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709',
      '-c:a', 'aac', '-b:a', '192k',
      '-movflags', '+faststart', '-shortest',
      mp4Out,
    ], { stdio: ['pipe', 'inherit', 'inherit'] });

    const done = waitChild(child);
    for (let f = 0; f < totalFrames; f++) {
      renderMonsterFilmFrame(ctx, f / MONSTER_FPS, opts);
      const raw = canvas.data();
      if (!child.stdin.write(raw)) await Promise.race([once(child.stdin, 'drain'), done]);
      if (f % (MONSTER_FPS * 5) === 0) console.log(`   rendered ${(f / MONSTER_FPS).toFixed(1)}s / ${MONSTER_DURATION}s`);
    }
    child.stdin.end();
    await done;

    const st = await stat(mp4Out);
    const pst = await stat(posterOut);
    console.log(`3/3 Done! MP4: ${(st.size / 1048576).toFixed(2)} MB | Poster WebP: ${(pst.size / 1024).toFixed(1)} KB`);
  } finally {
    await rm(tempDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
