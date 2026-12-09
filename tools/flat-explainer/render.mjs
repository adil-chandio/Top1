#!/usr/bin/env node
// Flat-explainer render harness. One harness, many episodes.
//
//   node tools/flat-explainer/render.mjs                     # default episode: cloud
//   node tools/flat-explainer/render.mjs meganeura          # another episode
//   FLAT_STILLS=1 node tools/flat-explainer/render.mjs meganeura   # stills only, no ffmpeg
//   FLAT_OUT=/tmp/flat node tools/flat-explainer/render.mjs meganeura
//
// An episode is a directory under tools/flat-explainer/ with:
//   episode.json   the spec (format, palette, beats with duration + camera names, sources)
//   world.js       exports { WORLD, FRAMINGS } for that episode
//   scenes.js      exports buildScenes()
//
// Rendering is deterministic: every frame is a pure function of (episode, time), so
// any single frame can be re-rendered and will match the film byte for byte.

import { createCanvas } from '@napi-rs/canvas';
import { spawn } from 'node:child_process';
import { mkdir, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { once } from 'node:events';
import {
  registerFonts, sky, drawVignette, text, chip, measure, rr,
  PALETTE as P, clamp, lerp, easeOutCubic, easeOutQuint, mulberry32,
} from './lib/style.js';
import { lerpKeys, applyCamera, resetTransform } from './lib/world.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const EPISODE = process.argv[2] || 'cloud';
const EP_DIR = join(HERE, EPISODE);
const OUT = resolve(process.env.FLAT_OUT ?? join(EP_DIR, 'film'));
const STILLS_ONLY = process.env.FLAT_STILLS === '1';
const FFMPEG = process.env.FFMPEG || 'ffmpeg';

const episode = JSON.parse(await readFile(join(EP_DIR, 'episode.json'), 'utf8'));
const { WORLD, FRAMINGS } = await import(pathToFileURL(join(EP_DIR, 'world.js')).href);
const { buildScenes } = await import(pathToFileURL(join(EP_DIR, 'scenes.js')).href);
const { width: W, height: H, fps } = episode.format;
// Fonts are shared across the series so every episode is voiced in one typeface.
registerFonts(join(HERE, 'cloud/assets/fonts/'));
const scenes = buildScenes();
const slug = episode.id ?? EPISODE;

// ---------------------------------------------------------------- timing

// The clock is derived from beat durations, so a spec never has to keep start times
// in sync by hand (an out-of-sync spec once produced NaN time and empty frames).
let acc = 0;
const beats = episode.beats.map((b, i) => {
  if (typeof b.duration !== 'number' || b.duration <= 0) {
    throw new Error(`beat ${i} (${b.id}) needs a positive "duration"`);
  }
  const beat = { ...b, start: acc };
  acc = Number((acc + b.duration).toFixed(3));
  return beat;
});
const starts = beats.map((b) => b.start);
const total = Number(process.env.FLAT_DURATION ?? acc);

function beatAt(t) {
  let i = 0;
  for (let k = 0; k < beats.length; k += 1) if (t >= starts[k]) i = k;
  const b = beats[i];
  const end = i + 1 < beats.length ? starts[i + 1] : total;
  return { beat: b, index: i, local: t - starts[i], duration: end - starts[i], end };
}

/**
 * A beat names its own camera framings; a missing or unknown name is a hard error,
 * because a silent fallback here once produced NaN transforms and empty frames.
 */
function cameraTrack(beat, duration) {
  const names = beat.camera;
  if (!Array.isArray(names) || names.length === 0) {
    throw new Error(`beat "${beat.id}" needs a "camera" array of framing names`);
  }
  const keys = names.map((name) => {
    const framing = FRAMINGS[name];
    if (!framing) throw new Error(`beat "${beat.id}" names unknown framing "${name}"`);
    return framing;
  });
  const last = Math.max(duration - 0.35, 1);
  return keys.map((f, i) => ({
    ...f,
    t: keys.length === 1 ? 0 : (i / (keys.length - 1)) * last,
  }));
}

function cameraAt(t) {
  const { beat, index, local, duration } = beatAt(t);
  const cam = lerpKeys(cameraTrack(beat, duration), local);
  return { cam, beat, index, local, duration };
}

// ---------------------------------------------------------------- overlay

/**
 * The opening question. Kept low in the frame so the subject owns the top two thirds;
 * the reference's own rule is that the hook is an image first.
 */
function drawTitle(ctx, t, spec) {
  if (!spec) return;
  const k = clamp((t - 0.35) / 1.0);
  if (k <= 0) return;
  const e = easeOutQuint(k);
  const out = clamp((t - (spec.outAt ?? 4.6)) / 0.9); // gets out of the way before the next beat
  ctx.save();
  ctx.globalAlpha = clamp(k * 1.2) * (1 - out);
  ctx.translate(W * 0.5, H * (spec.y ?? 0.60) - (1 - e) * 34 - out * 26);
  text(ctx, spec.text, 0, 0, {
    size: spec.size ?? 92, font: 'NunitoBlack', color: P.white, glow: 30,
    glowColor: 'rgba(127,233,255,0.5)',
  });
  text(ctx, spec.sub, 0, spec.size ? spec.size * 0.78 : 92, {
    size: spec.subSize ?? 60, font: 'NunitoSemi', color: P.cyan,
  });
  const w = measure(ctx, spec.sub, spec.subSize ?? 60, 'NunitoSemi');
  ctx.strokeStyle = P.sun;
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-w / 2, spec.size ? spec.size * 1.2 : 142);
  ctx.lineTo(lerp(-w / 2, w / 2, e), spec.size ? spec.size * 1.2 : 142);
  ctx.stroke();
  ctx.restore();
}

/** Caption: one line, small, high in the safe area, never over the subject. */
function drawCaption(ctx, t, beat, local, duration) {
  if (!beat.caption) return;
  const k = clamp(local / 0.5) * clamp((duration - local) / 0.5);
  if (k <= 0) return;
  ctx.save();
  ctx.globalAlpha = k;
  chip(ctx, beat.caption, W * 0.5, H * 0.115, {
    size: 38, font: 'NunitoSemi', fg: P.white,
    bg: 'rgba(8,17,42,0.66)', border: 'rgba(127,233,255,0.3)',
    padX: 28, padY: 12,
  });
  ctx.restore();
}

/** Illustrative-diagram badge for any scene that is not a measurement. */
function drawBadge(ctx, beat) {
  if (!episode.claimRules?.illustrativeScenes?.includes(beat.scene)) return;
  const label = episode.claimRules.badge;
  ctx.save();
  ctx.globalAlpha = 0.6;
  // right-align by measuring: chip() aligns left unless centred, and an unmeasured
  // right-aligned chip runs off the edge of the frame (it did, on episode 2)
  // bottom-left, above the chapter rail: the badge must never sit on the rail
  ctx.translate(44, H - 96);
  chip(ctx, label, 0, 0, {
    size: 22, font: 'NunitoSemi', fg: 'rgba(201,216,255,0.9)',
    bg: 'rgba(6,12,30,0.6)', border: 'rgba(201,216,255,0.25)', align: 'left',
  });
  ctx.restore();
}

// A quiet chapter rail: chapters, not a progress bar. Reads as a film, stays flat.
function drawRail(ctx, index) {
  const n = beats.length;
  const gap = 16;
  const w = 34;
  const x0 = W * 0.5 - ((n - 1) * (w + gap)) / 2;
  const y = H - 44;
  ctx.save();
  for (let i = 0; i < n; i += 1) {
    ctx.globalAlpha = i === index ? 0.95 : 0.3;
    ctx.fillStyle = i === index ? P.cyan : P.mist;
    rr(ctx, x0 + i * (w + gap), y, w, 6, 3);
    ctx.fill();
  }
  ctx.restore();
}

function drawFrame(ctx, t) {
  const { cam, beat, index, local, duration } = cameraAt(t);
  resetTransform(ctx);
  sky(ctx, W, H, t, mulberry32(episode.format.stars ?? 11), episode.sky);
  applyCamera(ctx, cam, W, H);
  const out = scenes[beat.scene]?.draw(ctx, {
    t, cam, local, duration, W, H, T: total, beat, index, WORLD,
  }) ?? {};
  resetTransform(ctx);
  drawVignette(ctx, W, H, 0.5);
  drawCaption(ctx, t, beat, local, duration);
  if (out.title) drawTitle(ctx, local, out.title);
  drawBadge(ctx, beat);
  drawRail(ctx, index);
}

// ---------------------------------------------------------------- export

async function still(path, t) {
  const canvas = createCanvas(W, H);
  drawFrame(canvas.getContext('2d'), t);
  await writeFile(path, await canvas.encode('png'));
  return path;
}

function ffmpegArgs(outFile) {
  return [
    '-hide_banner', '-loglevel', 'error', '-y',
    '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${W}x${H}`, '-r', String(fps), '-i', 'pipe:0',
    '-vf', 'scale=in_range=full:in_color_matrix=bt601:out_range=tv:out_color_matrix=bt709,format=yuv420p',
    '-c:v', 'libx264', '-profile:v', 'high', '-level:v', '4.2', '-crf', '19',
    '-preset', 'medium', '-tune', 'animation', '-threads', '0', '-g', String(fps * 2),
    '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv',
    '-movflags', '+faststart+write_colr',
    outFile,
  ];
}

async function renderFilm(outFile) {
  const video = join(tmpdir(), `flat-${Date.now()}.mp4`);
  const canvas = createCanvas(W, H);
  const ctx = canvas.getContext('2d');
  const child = spawn(FFMPEG, ffmpegArgs(video), { stdio: ['pipe', 'inherit', 'inherit'] });
  const closed = once(child, 'close');
  child.stdin.on('error', () => {});
  const frames = Math.round(total * fps);
  const t0 = Date.now();
  for (let f = 0; f < frames; f += 1) {
    drawFrame(ctx, f / fps);
    const { data } = ctx.getImageData(0, 0, W, H);
    const ok = child.stdin.write(Buffer.from(data.buffer, data.byteOffset, data.byteLength));
    if (!ok) await once(child.stdin, 'drain');
    if (f % 120 === 0) {
      process.stdout.write(`  frame ${f}/${frames} ${Math.round((f / frames) * 100)}%\n`);
    }
  }
  child.stdin.end();
  const [code] = await closed;
  if (code !== 0) throw new Error(`ffmpeg exited ${code}`);
  await muxSilenceBed(video, outFile);
  await rm(video, { force: true });
  console.log(`  wrote ${outFile} in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
}

async function muxSilenceBed(video, outFile) {
  const args = [
    '-hide_banner', '-loglevel', 'error', '-y',
    '-i', video,
    '-f', 'lavfi', '-i', 'anullsrc=channel_layout=stereo:sample_rate=48000',
    '-shortest', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '96k',
    '-map', '0:v:0', '-map', '1:a:0',
    '-movflags', '+faststart',
    outFile,
  ];
  const child = spawn(FFMPEG, args, { stdio: ['ignore', 'inherit', 'inherit'] });
  const [code] = await once(child, 'close');
  if (code !== 0) throw new Error(`ffmpeg mux exited ${code}`);
}

async function contactSheet(path) {
  const cols = 3;
  const rows = Math.ceil(Math.min(beats.length, 9) / cols);
  const tw = 620;
  const th = Math.round((tw * H) / W);
  const pad = 22;
  const canvas = createCanvas(cols * tw + pad * (cols + 1), rows * th + pad * (rows + 1) + 70);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#070d1f';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const times = beats.slice(0, 9).map((b) => b.start + Math.min(3.0, b.duration * 0.55));
  for (const [i, t] of times.entries()) {
    const c = createCanvas(W, H);
    drawFrame(c.getContext('2d'), Math.min(t, total - 0.2));
    const x = pad + (i % cols) * (tw + pad);
    const y = 70 + pad + Math.floor(i / cols) * (th + pad);
    ctx.drawImage(c, x, y, tw, th);
    ctx.strokeStyle = 'rgba(127,233,255,0.25)';
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, tw, th);
  }
  text(ctx, `${episode.title}  ·  beat sheet  ·  one still per beat`, 30, 40, {
    size: 30, font: 'NunitoHeavy', color: '#c9d8ff', align: 'left',
  });
  await writeFile(path, await canvas.encode('png'));
}

await mkdir(OUT, { recursive: true });

if (STILLS_ONLY) {
  // FLAT_STILL_AT=12.5,14,16 renders extra frames, so a buildup can be proofed at 1:1
  for (const at of (process.env.FLAT_STILL_AT || '').split(',').filter(Boolean)) {
    const p = await still(join(OUT, `at-${Number(at).toFixed(2)}.png`), Number(at));
    console.log(`  ${p}`);
  }
  for (const [i, b] of beats.entries()) {
    const at = Math.min(b.start + Math.min(3.0, b.duration * 0.55), total - 0.2);
    const p = await still(join(OUT, `beat-${String(i).padStart(2, '0')}-${b.id}.png`), at);
    console.log(`  ${p}`);
  }
  process.exit(0);
}

console.log(`rendering ${episode.title} (${EPISODE}) — ${total.toFixed(1)}s @ ${fps}fps ${W}x${H}`);
const film = episode.delivery?.mp4 ? join(OUT, episode.delivery.mp4.split('/').pop()) : join(OUT, `${slug}-film.mp4`);
await renderFilm(film);
await still(join(OUT, `${slug}-poster.png`), Number(episode.delivery?.posterAt ?? 2.9));
await contactSheet(join(OUT, `${slug}-contact-sheet.png`));
console.log('done');
