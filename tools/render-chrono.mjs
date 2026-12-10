// Render 50.0-Second Next-Level Expressive Sci-Fi Anime Movie ("Akhri 50 Seconds: Chrono-Paradox", 1080p 30fps)!
import { spawn, execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { mkdir, mkdtemp, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createCanvas } from '@napi-rs/canvas';
import { CHRONO_DURATION, CHRONO_FPS, CHRONO_H, CHRONO_W, renderChronoFilmFrame } from '../src/chrono-engine.js';
import { buildChronoAudio } from './chrono-audio.mjs';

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
  const stillsDir = resolve(fileURLToPath(new URL('../.cache/chrono-stills', import.meta.url)));
  await mkdir(outDir, { recursive: true });
  await mkdir(stillsDir, { recursive: true });

  const mp4Out = join(outDir, 'chrono-paradox-scifi.mp4');
  const posterOut = join(outDir, 'chrono-paradox-scifi.webp');

  const tempDir = await mkdtemp(join(tmpdir(), 'chrono-render-'));
  const wavPath = join(tempDir, 'chrono.wav');

  try {
    console.log('1/3 Building 50.0s Urdu VO + Sci-Fi Synth/Strings Score + Lip-Sync Envelope...');
    const { wav, voEnvelope, envFps } = await buildChronoAudio();
    await writeFile(wavPath, wav);

    const canvas = createCanvas(CHRONO_W, CHRONO_H);
    const ctx = canvas.getContext('2d');

    const keyStamps = [
      [3.10, '01-act1a-time-freeze-street'],
      [8.60, '02-act1b-closeup-jewel-eyes'],
      [19.40, '03-act2-hologram-visor'],
      [27.20, '04-act3-zero-g-sprint'],
      [36.50, '05-act4-core-fusion-cutin'],
      [46.80, '06-act5-dawn-restored'],
    ];
    for (const [ts, name] of keyStamps) {
      renderChronoFilmFrame(ctx, ts, { voEnvelope, envFps });
      await writeFile(join(stillsDir, `${name}.png`), canvas.toBuffer('image/png'));
    }

    // Poster frame: 8.60s or 36.50s — let's use 8.60s (Close-up Jewel Anime Eyes + Hologram Chronometer) or 36.50s (Core Climax)
    renderChronoFilmFrame(ctx, 8.60, { voEnvelope, envFps });
    const posterPng = join(tempDir, 'poster.png');
    await writeFile(posterPng, canvas.toBuffer('image/png'));
    execFileSync(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-y', '-i', posterPng, '-c:v', 'libwebp', '-quality', '88', posterOut]);

    const totalFrames = CHRONO_DURATION * CHRONO_FPS;
    console.log(`2/3 Rendering ${totalFrames} frames at ${CHRONO_W}x${CHRONO_H} (${CHRONO_FPS}fps) -> H.264/AAC MP4...`);

    const child = spawn(ffmpeg, [
      '-hide_banner', '-loglevel', 'error', '-y',
      '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${CHRONO_W}x${CHRONO_H}`, '-r', String(CHRONO_FPS), '-i', 'pipe:0',
      '-i', wavPath,
      '-c:v', 'libx264', '-profile:v', 'high', '-level:v', '4.1', '-pix_fmt', 'yuv420p',
      '-crf', '21', '-preset', 'veryfast',
      '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709',
      '-c:a', 'aac', '-b:a', '160k',
      '-movflags', '+faststart', '-shortest',
      mp4Out,
    ], { stdio: ['pipe', 'inherit', 'inherit'] });

    const done = waitChild(child);
    for (let f = 0; f < totalFrames; f++) {
      renderChronoFilmFrame(ctx, f / CHRONO_FPS, { voEnvelope, envFps });
      const raw = canvas.data();
      if (!child.stdin.write(raw)) {
        await Promise.race([once(child.stdin, 'drain'), done]);
      }
      if (f % (CHRONO_FPS * 5) === 0) {
        console.log(`   rendered ${(f / CHRONO_FPS).toFixed(1)}s / ${CHRONO_DURATION}s`);
      }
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
