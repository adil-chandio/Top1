// Flat explainer — spec and engine invariants, applied to every episode on disk.
//
// These are the checks that would have caught the failures met while building the films:
// a spec whose clock never resolves, a beat naming a camera that does not exist, a
// primitive that silently draws nothing, and claims that arrive without a source.
// Episodes are discovered, so adding a folder with episode.json + world.js + scenes.js is
// enough for it to inherit every check below.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir, access } from 'node:fs/promises';
import { createCanvas } from '@napi-rs/canvas';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { rr, registerFonts } from '../tools/flat-explainer/lib/style.js';

const ROOT = new URL('../tools/flat-explainer/', import.meta.url);

// Shared type: the engine's fonts live with episode 1 and every episode renders from them.
registerFonts(fileURLToPath(new URL('cloud/assets/fonts/', ROOT)));

async function exists(url) {
  try {
    await access(url);
    return true;
  } catch {
    return false;
  }
}

const episodes = [];
for (const entry of await readdir(ROOT, { withFileTypes: true })) {
  if (!entry.isDirectory() || entry.name.startsWith('.') || entry.name === 'lib') continue;
  const specUrl = new URL(`${entry.name}/episode.json`, ROOT);
  if (!(await exists(specUrl))) continue;
  const spec = JSON.parse(await readFile(specUrl, 'utf8'));
  const load = (file) => import(pathToFileURL(new URL(`${entry.name}/${file}`, ROOT).pathname).href);
  const world = await load('world.js');
  const scenes = await load('scenes.js');
  episodes.push({
    slug: entry.name, spec, beats: spec.beats, world, buildScenes: scenes.buildScenes,
  });
}

test('the shipped episodes are discoverable', () => {
  const slugs = episodes.map((e) => e.slug);
  for (const slug of ['cloud', 'megan']) assert.ok(slugs.includes(slug), `episode "${slug}" is missing`);
});

test('rr() draws at any position and orientation, including negative y', () => {
  // `ctx.roundRect` and a first hand-rolled path both silently drew nothing here.
  const cases = [
    [0, 0, 10, 10], [-5, -10, 10, 10], [-3.97, -7.94, 7.94, 7.94], [4, -2, 12, 9],
  ];
  for (const [x, y, w, h] of cases) {
    const canvas = createCanvas(80, 80);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, 80, 80);
    ctx.save();
    ctx.translate(40, 40);
    rr(ctx, x, y, w, h, 1.5);
    ctx.fillStyle = '#0ff';
    ctx.fill();
    ctx.restore();
    const mid = ctx.getImageData(40 + x + w / 2, 40 + y + h / 2, 1, 1).data;
    assert.ok(mid[1] > 150 || mid[2] > 150, `rr(${x},${y},${w},${h}) drew nothing`);
  }
});

test('rr() survives a y-flipped frame', () => {
  const canvas = createCanvas(120, 120);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, 120, 120);
  ctx.save();
  ctx.translate(60, 100);
  ctx.scale(1, -1);
  rr(ctx, -20, 0, 40, 40, 4);
  ctx.fillStyle = '#0ff';
  ctx.fill();
  ctx.restore();
  const px = ctx.getImageData(60, 80, 1, 1).data;
  assert.ok(px[1] > 150, 'flipped rounded rect drew nothing');
});

for (const { slug, spec, beats, world, buildScenes } of episodes) {
  const { FRAMINGS, WORLD, applyCamera, project } = world;

  test(`[${slug}] every beat has a positive duration and the clock adds up`, () => {
    for (const beat of beats) {
      assert.equal(typeof beat.duration, 'number', `${beat.id} needs a numeric duration`);
      assert.ok(beat.duration > 0, `${beat.id} duration must be positive`);
      assert.equal(beat.start, undefined, `${beat.id} must carry duration only — the harness computes start`);
    }
    const total = beats.reduce((sum, b) => sum + b.duration, 0);
    const target = spec.targetSeconds;
    if (typeof target === 'number') {
      assert.ok(
        total >= target - 3 && total <= target * 1.12,
        `expected about ${target} s, got ${total.toFixed(1)} s`,
      );
    } else {
      assert.ok(total > 45 && total < 90, `expected a 45-90 s film, got ${total.toFixed(1)} s`);
    }
  });

  test(`[${slug}] every beat names cameras that exist, in one continuous space`, () => {
    for (const beat of beats) {
      assert.ok(Array.isArray(beat.camera) && beat.camera.length > 0, `${beat.id} needs a camera array`);
      for (const name of beat.camera) {
        assert.ok(FRAMINGS[name], `${beat.id} names unknown framing "${name}"`);
        assert.ok(FRAMINGS[name].span > 0, `${name} needs a positive span`);
      }
      const spaces = new Set(beat.camera.map((n) => FRAMINGS[n].space));
      assert.equal(spaces.size, 1, `${beat.id} crosses between camera spaces mid-beat`);
    }
  });

  test(`[${slug}] a spec beat cannot be left without a scene`, () => {
    const scenes = buildScenes();
    for (const beat of beats) {
      assert.equal(
        typeof scenes[beat.scene]?.draw,
        'function',
        `${beat.id} points at missing scene "${beat.scene}"`,
      );
    }
  });

  test(`[${slug}] the world stays near the origin`, () => {
    // Skia silently culls draws behind a very large canvas translation, so props must stay
    // near the origin; this guards the constraint the render depends on.
    const walk = (node, path) => {
      if (!node || typeof node !== 'object') return;
      for (const [key, value] of Object.entries(node)) {
        if (typeof value === 'number' && (key === 'x' || key === 'h')) {
          assert.ok(Math.abs(value) < 5000, `${path}.${key} is too far from the origin (${value})`);
        } else if (value && typeof value === 'object') {
          walk(value, `${path}.${key}`);
        }
      }
    };
    walk(WORLD, 'WORLD');
    const skyBeats = beats.filter((b) => b.camera.every((n) => FRAMINGS[n].space === 'sky'));
    assert.ok(skyBeats.length >= beats.length - 2, 'at most two beats may leave the sky world');
  });

  test(`[${slug}] on-screen text stays inside the seven-word rule`, () => {
    for (const beat of beats) {
      if (!beat.caption) continue;
      // separators and units are not words; the rule is about how much of a sentence
      // the viewer has to read while the picture moves
      const words = beat.caption
        .split(/\s+/)
        .filter((token) => token && !/^[·—–\-|/]+$/.test(token)).length;
      assert.ok(words <= 7, `${beat.id} caption is ${words} words: "${beat.caption}"`);
    }
  });

  test(`[${slug}] every scene renders across its whole beat without throwing or going blank`, () => {
    const W = 480;
    const H = 270;
    const scenes = buildScenes();
    const total = beats.reduce((sum, b) => sum + b.duration, 0);
    for (const beat of beats) {
      for (const share of [0.2, 0.55, 0.9]) {
        const local = beat.duration * share;
        const names = beat.camera;
        const keys = names.map((n, i) => ({
          ...FRAMINGS[n],
          t: keyTime(beat.duration, i, names.length),
        }));
        const cam = lerpFraming(keys, local);
        const canvas = createCanvas(W, H);
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#0a1533';
        ctx.fillRect(0, 0, W, H);
        applyCamera(ctx, cam, W, H);
        scenes[beat.scene].draw(ctx, {
          t: local, cam, local, duration: beat.duration, W, H, T: total, beat, index: 0,
        });
        const expected = project(cam, W, H, cam.x, cam.y);
        assert.ok(
          Number.isFinite(expected[0]) && Number.isFinite(expected[1]),
          `${beat.id} produced a non-finite camera`,
        );
        const data = ctx.getImageData(0, 0, W, H).data;
        let lit = 0;
        for (let i = 0; i < data.length; i += 4) if (data[i] + data[i + 1] + data[i + 2] > 120) lit += 1;
        assert.ok(lit > 20, `${beat.id} at ${Math.round(share * 100)}% rendered an almost empty frame`);
      }
    }
  });

  test(`[${slug}] every number quoted on screen has a source`, () => {
    const sourceIds = new Set(spec.sources.map((s) => s.id));
    const numberish = /(\d[\d,.]*)/;
    for (const beat of beats) {
      const onScreen = [beat.caption, beat.narration].filter(Boolean).join(' ');
      if (!numberish.test(onScreen)) continue;
      const cited = beat.sources ?? [];
      assert.ok(cited.length > 0, `${beat.id} quotes a number with no source`);
      for (const id of cited) assert.ok(sourceIds.has(id), `${beat.id} cites unknown source "${id}"`);
    }
    for (const source of spec.sources) {
      assert.match(source.url, /^https:\/\//, `${source.id} needs a real https source`);
    }
  });

  test(`[${slug}] the film states its honesty boundary and never claims a measurement`, () => {
    assert.ok(spec.claimRules.everyNumberNeedsSource);
    assert.ok(spec.claimRules.illustrativeScenes.length > 0);
    assert.ok(spec.claimRules.badge.length > 10);
    const text = JSON.stringify(beats);
    assert.doesNotMatch(
      text,
      /we measured|our test|proven by|exactly \d/i,
      'the film must not claim an experiment',
    );
  });
}

// local copies of the harness clock maths, so the test does not import render side effects
function keyTime(duration, i, count) {
  const last = Math.max(duration - 0.35, 1);
  return count === 1 ? 0 : (i / (count - 1)) * last;
}

function lerpFraming(keys, t) {
  if (t <= keys[0].t) return keys[0];
  if (t >= keys[keys.length - 1].t) return keys[keys.length - 1];
  for (let i = 0; i < keys.length - 1; i += 1) {
    const a = keys[i];
    const b = keys[i + 1];
    if (t >= a.t && t <= b.t) {
      let u = (t - a.t) / (b.t - a.t || 1);
      u = u * u * (3 - 2 * u);
      return {
        space: b.space,
        span: Math.exp(Math.log(a.span) + (Math.log(b.span) - Math.log(a.span)) * u),
        x: a.x + (b.x - a.x) * u,
        y: a.y + (b.y - a.y) * u,
      };
    }
  }
  return keys[keys.length - 1];
}

// ---------------------------------------------------------------- sound design

// A film can pass every picture test and still ship silent — that is exactly what happened
// to the first cut. These tests make a score part of the contract: an episode with a
// score.js must cover its own runtime, and every beat must land on a sound.
import { writeFileSync, readFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { renderScore } from '../tools/flat-explainer/lib/score.js';
import { writeWav } from '../tools/flat-explainer/lib/audio.js';

const scored = [];
for (const ep of episodes) {
  const url = new URL(`${ep.slug}/score.js`, ROOT);
  if (!(await exists(url))) continue;
  const mod = await import(pathToFileURL(url.pathname).href);
  assert.ok(mod.default, `${ep.slug}/score.js must default-export a cue sheet`);
  scored.push({ ...ep, sheet: mod.default });
}

test('the shipped episodes that have sound are discoverable', () => {
  assert.ok(scored.some((e) => e.slug === 'megan'), 'episode 2 must ship a score');
});

for (const { slug, beats, sheet } of scored) {
  const total = beats.reduce((sum, b) => sum + b.duration, 0);

  test(`[${slug}] the score covers the whole film and nothing beyond it`, () => {
    assert.ok(Math.abs(sheet.duration - total) < 0.05,
      `score is ${sheet.duration}s, film is ${total.toFixed(2)}s`);
    for (const ev of sheet.events) {
      assert.ok(ev.at >= 0 && ev.at <= total, `cue "${ev.kind}" at ${ev.at}s is outside the film`);
    }
    for (const bed of sheet.harmony) {
      assert.ok(bed.at >= 0 && bed.at + bed.dur <= total + 0.6,
        `harmony "${bed.note}" overruns the film`);
    }
  });

  test(`[${slug}] every beat starts on a sound`, () => {
    // the first frame of a beat is a cut; a cut with no sound is the loudest thing in a film
    let start = 0;
    for (const beat of beats) {
      const near = sheet.events.some((ev) => Math.abs(ev.at - start) <= 0.12);
      assert.ok(near, `beat "${beat.id}" at ${start.toFixed(2)}s has no cue within 0.12s`);
      start += beat.duration;
    }
  });

  test(`[${slug}] every impact is layered, and no more than a film needs`, () => {
    const hits = sheet.events.filter((e) => e.kind === 'boom');
    assert.ok(hits.length >= 4, 'a film this size needs real impacts');
    // a hit every second is a drum machine, not a score: impacts are for argument changes
    assert.ok(hits.length / total <= 0.35, `${hits.length} impacts in ${total}s is too many`);
    for (const h of hits) {
      const stack = sheet.events.filter((e) => Math.abs(e.at - h.at) <= 0.08 && e !== h);
      assert.ok(stack.length >= 1, `impact at ${h.at}s has nothing layered on it`);
    }
    assert.ok(sheet.events.some((e) => e.kind === 'sub'), 'no sub layer anywhere in the mix');
  });

  test(`[${slug}] the mix is music first, not impacts first`, () => {
    // the first cut was a sound-design demo: impacts, clangs and a stutter, no tune. A film
    // needs a melody the audience can hum, so the sheet must carry tonal cues and its beds
    // must be chords rather than a single drone.
    const tonal = sheet.events.filter((e) => ['marimba', 'bowl', 'harp', 'bell', 'pluck'].includes(e.kind));
    assert.ok(tonal.length >= 12, `only ${tonal.length} tonal cues — this is a sound-design demo`);
    const chords = sheet.harmony.filter((h) => Array.isArray(h.notes));
    assert.ok(chords.length >= 4, 'the beds are not chords');
    // and it must not pump: a sidechained bed on every hit is what sounded robotic
    assert.notStrictEqual(sheet.pump, true, 'the beds are sidechained, which pumps');
  });

  test(`[${slug}] nothing harsh sits on top of the mix`, () => {
    // 2-20 kHz carried 16% of the energy before: ticks at 3 kHz and inharmonic metal. The
    // ear reads that as machinery.
    const harsh = sheet.events.filter((e) => ['metal', 'stutter', 'tick'].includes(e.kind));
    assert.ok(harsh.length <= 6, `${harsh.length} bright mechanical cues — too many for a warm mix`);
  });

  test(`[${slug}] the cue sheet is well formed`, () => {
    const kinds = new Set(['boom', 'tick', 'pluck', 'whoosh', 'riser', 'shimmer', 'air', 'buzz',
      'bell', 'swellpad', 'heartbeat', 'drone', 'suck', 'sub', 'metal', 'stutter',
      'pad', 'marimba', 'bowl', 'harp', 'breath']);
    for (const ev of sheet.events) {
      assert.ok(kinds.has(ev.kind), `unknown instrument "${ev.kind}"`);
      assert.ok((ev.gain ?? 1) > 0 && (ev.gain ?? 1) <= 1.5, `cue "${ev.kind}" gain out of range`);
    }
  });

  test(`[${slug}] the score renders, is not silent, and does not clip`, () => {
    const dir = mkdtempSync(join(tmpdir(), 'flat-score-'));
    const stats = renderScore(sheet, join(dir, 'score.wav'));
    assert.ok(stats.rms > -24 && stats.rms < -8, `mix is ${stats.rms.toFixed(1)} dBFS RMS, expected -24..-8`);
    assert.ok(stats.peak <= -0.2, `mix peaks at ${stats.peak.toFixed(2)} dBFS — too hot to encode`);
    assert.ok(stats.events === sheet.events.length, 'not every cue fired');
  });
}

test('the WAV writer keeps samples signed', () => {
  // a half-scale sine must land at -6 dBFS, not shifted a half-scale up (it was, and the
  // film shipped as a clipped square wave that measured "loud")
  const SR = 48000;
  const n = SR;
  const L = new Float32Array(n);
  const R = new Float32Array(n);
  for (let i = 0; i < n; i += 1) L[i] = R[i] = 0.5 * Math.sin((2 * Math.PI * 220 * i) / SR);
  const dir = mkdtempSync(join(tmpdir(), 'flat-wav-'));
  const path = join(dir, 'tone.wav');
  writeWav(path, L, R);
  const buf = readFileSync(path);
  let peak = 0;
  let sum = 0;
  for (let o = 44; o < buf.length; o += 3) {
    let v = buf[o] | (buf[o + 1] << 8) | (buf[o + 2] << 16);
    if (v & 0x800000) v -= 0x1000000;
    const s = v / 8388607;
    peak = Math.max(peak, Math.abs(s));
    sum += s;
  }
  assert.ok(Math.abs(peak - 0.5) < 0.01, `peak ${peak.toFixed(3)}, expected 0.5`);
  const samples = (buf.length - 44) / 3;
  assert.ok(Math.abs(sum / samples) < 0.002, 'the file carries a DC offset');
});
