// Flat explainer — spec and engine invariants.
//
// These are the checks that would have caught the failures met while building the film:
// a spec whose clock never resolves, a beat naming a camera that does not exist, a
// primitive that silently draws nothing, and claims that arrive without a source.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createCanvas } from '@napi-rs/canvas';
import { fileURLToPath } from 'node:url';
import { rr, registerFonts } from '../tools/flat-explainer/lib/style.js';
import { FRAMINGS, WORLD, project, applyCamera } from '../tools/flat-explainer/cloud/world.js';
import { buildScenes } from '../tools/flat-explainer/cloud/scenes.js';

const spec = JSON.parse(
  await readFile(fileURLToPath(new URL('../tools/flat-explainer/cloud/episode.json', import.meta.url)), 'utf8'),
);
const beats = spec.beats;

test('every beat has a positive duration and the clock adds up', () => {
  for (const beat of beats) {
    assert.equal(typeof beat.duration, 'number', `${beat.id} needs a numeric duration`);
    assert.ok(beat.duration > 0, `${beat.id} duration must be positive`);
  }
  const total = beats.reduce((sum, b) => sum + b.duration, 0);
  assert.ok(total > 45 && total < 90, `expected a 45-90 s film, got ${total.toFixed(1)} s`);
});

test('every beat names cameras that exist, in one continuous space', () => {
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

test('a spec beat cannot be left without a scene', () => {
  const scenes = buildScenes();
  for (const beat of beats) {
    assert.equal(typeof scenes[beat.scene]?.draw, 'function', `${beat.id} points at missing scene "${beat.scene}"`);
  }
});

test('the whole film stays in the sky world, near the origin', () => {
  // Skia silently culls draws behind a very large canvas translation, so props must
  // stay near the origin; this guards the constraint the render depends on.
  assert.ok(Math.abs(WORLD.tub.x) < 5000, 'props must stay near the world origin');
  const skyBeats = beats.filter((b) => b.camera.every((n) => FRAMINGS[n].space === 'sky'));
  assert.ok(skyBeats.length >= beats.length - 2, 'at most two beats may leave the sky world');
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

test('rr() survives the y-flipped frame the clouds are drawn in', () => {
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

test('every scene renders across its whole beat without throwing or going blank', () => {
  registerFonts();
  const W = 480;
  const H = 270;
  const scenes = buildScenes();
  for (const beat of beats) {
    for (const share of [0.2, 0.55, 0.9]) {
      const local = beat.duration * share;
      const names = beat.camera;
      const keys = names.map((n, i) => ({
        ...FRAMINGS[n],
        t: keysTotal(beat.duration, i, names.length),
      }));
      const cam = lerpFraming(keys, local);
      const canvas = createCanvas(W, H);
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#0a1533';
      ctx.fillRect(0, 0, W, H);
      applyCamera(ctx, cam, W, H);
      scenes[beat.scene].draw(ctx, {
        t: local, cam, local, duration: beat.duration, W, H, T: 63, beat, index: 0,
      });
      const expected = project(cam, W, H, cam.x, cam.y);
      assert.ok(Number.isFinite(expected[0]) && Number.isFinite(expected[1]), `${beat.id} produced a non-finite camera`);
      const data = ctx.getImageData(0, 0, W, H).data;
      let lit = 0;
      for (let i = 0; i < data.length; i += 4) if (data[i] + data[i + 1] + data[i + 2] > 120) lit += 1;
      assert.ok(lit > 20, `${beat.id} at ${Math.round(share * 100)}% rendered an almost empty frame`);
    }
  }
});

test('every number quoted on screen has a source', () => {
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

test('the film states its honesty boundary and never claims a measurement', () => {
  assert.ok(spec.claimRules.everyNumberNeedsSource);
  assert.ok(spec.claimRules.illustrativeScenes.length > 0);
  assert.ok(spec.claimRules.badge.length > 10);
  const text = JSON.stringify(beats);
  assert.doesNotMatch(text, /we measured|our test|proven by|exactly \d/i, 'the film must not claim an experiment');
});

// local copies of the harness clock maths, so the test does not import render side effects
function keysTotal(duration, i, count) {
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
