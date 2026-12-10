import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  ANOM_CAPTIONS,
  ANOM_CHAPTERS,
  ANOM_DURATION,
  ANOM_H,
  ANOM_W,
  KMO,
  renderAnomalocarisFrame,
} from '../src/anomalocaris-engine.js';
import {
  MULTI_CAPTIONS,
  MULTI_CHAPTERS,
  MULTI_DURATION,
  MULTI_H,
  MULTI_W,
  renderMultiverseFrame,
} from '../src/multiverse-engine.js';
import {
  SHINKAI_CAPTIONS,
  SHINKAI_CHAPTERS,
  SHINKAI_DURATION,
  SHINKAI_H,
  SHINKAI_W,
  renderShinkaiFilmFrame,
} from '../src/shinkai-engine.js';
import {
  CHRONO_CAPTIONS,
  CHRONO_CHAPTERS,
  CHRONO_DURATION,
  CHRONO_H,
  CHRONO_W,
  renderChronoFilmFrame,
} from '../src/chrono-engine.js';
import {
  MONSTER_CHAPTERS, MONSTER_CAPTIONS, MONSTER_DURATION, MONSTER_FONTS, MONSTER_H, MONSTER_PALETTE, MONSTER_W,
  SHOTS, renderMonsterFilmFrame,
} from '../src/monster-engine.js';
import { loadMonsterFrames } from '../tools/monster-plates.mjs';
import { createCanvas, GlobalFonts } from '@napi-rs/canvas';
import {
  DURATION,
  IMPACT_EVENTS,
  RIG,
  STAGE_H,
  STAGE_W,
  STICKMAN_CHAPTERS,
  cameraAt,
  heroState,
  rivalState,
} from '../src/stickman-engine.js';
import {
  STORY_CAPTIONS,
  STORY_CHAPTERS,
  STORY_DURATION,
  STORY_H,
  STORY_W,
  evalPoseAt,
  mouthAt,
  shotModeAt,
} from '../src/storytime-engine.js';
import { synthesizeStickmanAudio } from '../tools/stickman-audio.mjs';

test('2-bone IK solver keeps upper and lower bone lengths exact within reach', () => {
  const S = [100, 100];
  const T = [155, 130];
  const { E, H } = RIG.ik2(S, T, 44, 42, 1);
  const d1 = Math.hypot(E[0] - S[0], E[1] - S[1]);
  const d2 = Math.hypot(H[0] - E[0], H[1] - E[1]);
  assert.ok(Math.abs(d1 - 44) < 1e-6);
  assert.ok(Math.abs(d2 - 42) < 1e-6);
  assert.ok(Math.hypot(H[0] - T[0], H[1] - T[1]) < 1e-4);
});

test('stickman action engine is deterministic and advances across rooftops from sprint to hero landing', () => {
  assert.equal(STAGE_W, 1920);
  assert.equal(STAGE_H, 1080);
  assert.equal(DURATION, 18);

  const h0 = heroState(0.5);
  const hVault = heroState(2.55);
  const hDodge = heroState(11.15);
  const hEnd = heroState(17.5);

  assert.deepEqual(hDodge, heroState(11.15), 'pose evaluation must be pure and deterministic');
  assert.ok(hVault.hip[0] > h0.hip[0], 'hero travels rightward across rooftop gap');
  assert.ok(hVault.hip[1] < 580, 'hero vaults high into the air over the gap');
  assert.ok(hEnd.hip[0] > 3600, 'hero finishes on Apex Arena rooftop');

  const rDodge = rivalState(11.15);
  assert.ok(rDodge.visible && rDodge.beam && rDodge.beam.alpha > 0.5, 'rival fires energy lance during bullet-time');

  const camNormal = cameraAt(1.0, h0);
  const camBullet = cameraAt(11.15, hDodge);
  assert.ok(camBullet.z > camNormal.z * 1.25, 'camera zooms in tightly during bullet-time dodge');
});

test('storytime engine implements y4_storytime 5-shot grammar, silent reaction close-up, and lip-sync', () => {
  assert.equal(STORY_W, 1920);
  assert.equal(STORY_H, 1080);
  assert.equal(STORY_DURATION, 40);

  assert.equal(shotModeAt(2.5), 'medium');
  assert.equal(shotModeAt(12.0), 'insert_screen');
  assert.equal(shotModeAt(19.0), 'smash_react');
  assert.equal(shotModeAt(24.5), 'tiny_wide');
  assert.equal(shotModeAt(36.4), 'jump_in');

  // Mouth MUST be strictly closed during awkward silent reaction close-up (18.05 - 20.25s)
  assert.equal(mouthAt(18.5), 0);
  assert.equal(mouthAt(19.5), 0);

  // Mouth opens during active Urdu voiceover lines
  let activeMouthCount = 0;
  for (let t = 0.5; t < 6.0; t += 0.1) {
    if (mouthAt(t) > 0) activeMouthCount++;
  }
  assert.ok(activeMouthCount > 15, 'VO_ENV drives active mouth movement during narration');

  // Pose-to-pose squash triggers right after pose change and settles
  const pSnap = evalPoseAt(2.58);
  const pSettled = evalPoseAt(3.40);
  assert.notEqual(pSnap.squash, 1);
  assert.ok(Math.abs(pSettled.squash - 1) < 0.005);

  for (let i = 1; i < STORY_CHAPTERS.length; i++) {
    assert.ok(STORY_CHAPTERS[i].at > STORY_CHAPTERS[i - 1].at);
  }
  for (let i = 1; i < STORY_CAPTIONS.length; i++) {
    assert.ok(STORY_CAPTIONS[i][0] > STORY_CAPTIONS[i - 1][1]);
  }
});

test('rendered MP4s, WebP posters, and /stickman/ dual-style lab exist and validate', async () => {
  for (let i = 1; i < STICKMAN_CHAPTERS.length; i++) {
    assert.ok(STICKMAN_CHAPTERS[i].at > STICKMAN_CHAPTERS[i - 1].at);
  }
  for (let i = 1; i < IMPACT_EVENTS.length; i++) {
    assert.ok(IMPACT_EVENTS[i].at > IMPACT_EVENTS[i - 1].at);
  }
  const wav = synthesizeStickmanAudio(2, 24000);
  assert.equal(wav.toString('ascii', 0, 4), 'RIFF');

  const [mp4Action, webpAction, mp4Story, webpStory, jsPage, home] = await Promise.all([
    readFile(new URL('../public/demos/stickman-rooftop-duel.mp4', import.meta.url)),
    readFile(new URL('../public/demos/stickman-rooftop-duel.webp', import.meta.url)),
    readFile(new URL('../public/demos/stickman-storytime-bug.mp4', import.meta.url)),
    readFile(new URL('../public/demos/stickman-storytime-bug.webp', import.meta.url)),
    readFile(new URL('../stickman/stickman.js', import.meta.url), 'utf8'),
    readFile(new URL('../index.html', import.meta.url), 'utf8'),
  ]);
  assert.equal(mp4Action.toString('ascii', 4, 8), 'ftyp');
  assert.equal(webpAction.toString('ascii', 8, 12), 'WEBP');
  assert.equal(mp4Story.toString('ascii', 4, 8), 'ftyp');
  assert.equal(webpStory.toString('ascii', 8, 12), 'WEBP');
  assert.ok(mp4Story.length > 500_000);
  assert.ok(jsPage.includes('stickman-storytime-bug.mp4'));
  assert.ok(jsPage.includes('stickman-rooftop-duel.mp4'));
  assert.ok(jsPage.includes('anomalocaris-kurzgesagt.mp4'));
  assert.ok(home.includes('./stickman/'));
});

test('Kurzgesagt Ancient Creatures engine (y1_kurzgesagt Anomalocaris) renders logarithmic scale dive and MP4 cleanly', async () => {
  assert.equal(ANOM_W, 1920);
  assert.equal(ANOM_H, 1080);
  assert.equal(ANOM_DURATION, 51.0);

  // Logarithmic scale interpolation (CAM.zlerp) hits exact geometric midpoint
  assert.ok(Math.abs(KMO.zlerp(1, 100, 0.5) - 10) < 1e-6);
  // Kurzgesagt pill overshoot peaks > 1.0 before settling to 1.0
  assert.ok(KMO.backOut(0.55, 1.35) > 1.02);
  assert.ok(Math.abs(KMO.backOut(1.0, 1.35) - 1.0) < 1e-6);

  const canvas = createCanvas(ANOM_W, ANOM_H);
  const ctx = canvas.getContext('2d');
  const s1 = renderAnomalocarisFrame(ctx, 11.2);
  const sDive = renderAnomalocarisFrame(ctx, 25.48);
  const sEye = renderAnomalocarisFrame(ctx, 31.5);
  const sJaw = renderAnomalocarisFrame(ctx, 43.2);

  assert.equal(s1.scene, 'cambrian_sea');
  assert.equal(sDive.scene, 'scale_dive');
  assert.ok(sDive.zoom > 5, 'camera performs deep logarithmic zoom into compound eye');
  assert.equal(sEye.scene, 'compound_eye');
  assert.equal(sJaw.scene, 'oral_anatomy');

  for (let i = 1; i < ANOM_CHAPTERS.length; i++) {
    assert.ok(ANOM_CHAPTERS[i].at > ANOM_CHAPTERS[i - 1].at);
  }
  for (let i = 1; i < ANOM_CAPTIONS.length; i++) {
    assert.ok(ANOM_CAPTIONS[i][0] > ANOM_CAPTIONS[i - 1][1]);
  }

  const [mp4Anom, webpAnom] = await Promise.all([
    readFile(new URL('../public/demos/anomalocaris-kurzgesagt.mp4', import.meta.url)),
    readFile(new URL('../public/demos/anomalocaris-kurzgesagt.webp', import.meta.url)),
  ]);
  assert.equal(mp4Anom.toString('ascii', 4, 8), 'ftyp');
  assert.equal(webpAnom.toString('ascii', 8, 12), 'WEBP');
  assert.ok(mp4Anom.length > 2_000_000);
});

test('Multiverse Odyssey Mega-Hybrid combines all 7 Huashu grammars + signature transitions', async () => {
  assert.equal(MULTI_W, 1920);
  assert.equal(MULTI_H, 1080);
  assert.equal(MULTI_DURATION, 56.0);

  const canvas = createCanvas(MULTI_W, MULTI_H);
  const ctx = canvas.getContext('2d');

  assert.equal(renderMultiverseFrame(ctx, 1.1).era, 'y5_kinetic_type');
  assert.equal(renderMultiverseFrame(ctx, 8.0).era, 'y4_storytime');
  assert.equal(renderMultiverseFrame(ctx, 12.42).transition, 'vox_slap');
  assert.equal(renderMultiverseFrame(ctx, 18.0).era, 'y2_vox');
  assert.equal(renderMultiverseFrame(ctx, 22.5).transition, 'kzBloom');
  assert.equal(renderMultiverseFrame(ctx, 27.0).era, 'y1_kurzgesagt');
  assert.equal(renderMultiverseFrame(ctx, 33.4).transition, 'cardFlip');
  assert.equal(renderMultiverseFrame(ctx, 39.0).era, 't1_3b1b');
  assert.equal(renderMultiverseFrame(ctx, 42.5).transition, 'pixel_mosaic');
  assert.equal(renderMultiverseFrame(ctx, 45.4).era, '14_8bit');
  assert.equal(renderMultiverseFrame(ctx, 48.0).transition, 'shinkai_bloom');
  assert.equal(renderMultiverseFrame(ctx, 53.0).era, '35_shinkai');

  for (let i = 1; i < MULTI_CHAPTERS.length; i++) {
    assert.ok(MULTI_CHAPTERS[i].at > MULTI_CHAPTERS[i - 1].at);
  }
  for (let i = 1; i < MULTI_CAPTIONS.length; i++) {
    assert.ok(MULTI_CAPTIONS[i][0] > MULTI_CAPTIONS[i - 1][1]);
  }

  const [mp4Multi, webpMulti, jsPage] = await Promise.all([
    readFile(new URL('../public/demos/stickman-multiverse-odyssey.mp4', import.meta.url)),
    readFile(new URL('../public/demos/stickman-multiverse-odyssey.webp', import.meta.url)),
    readFile(new URL('../stickman/stickman.js', import.meta.url), 'utf8'),
  ]);
  assert.equal(mp4Multi.toString('ascii', 4, 8), 'ftyp');
  assert.equal(webpMulti.toString('ascii', 8, 12), 'WEBP');
  assert.ok(mp4Multi.length > 2_000_000);
  assert.ok(jsPage.includes('stickman-multiverse-odyssey.mp4'));
});

test('40-second pure 35_shinkai motivational anime film renders all 4 acts cleanly', async () => {
  assert.equal(SHINKAI_W, 1920);
  assert.equal(SHINKAI_H, 1080);
  assert.equal(SHINKAI_DURATION, 40.0);

  const canvas = createCanvas(SHINKAI_W, SHINKAI_H);
  const ctx = canvas.getContext('2d');

  assert.equal(renderShinkaiFilmFrame(ctx, 4.2).act, 1);
  assert.equal(renderShinkaiFilmFrame(ctx, 16.4).act, 2);
  assert.equal(renderShinkaiFilmFrame(ctx, 26.5).act, 3);
  assert.equal(renderShinkaiFilmFrame(ctx, 37.2).act, 4);

  for (let i = 1; i < SHINKAI_CHAPTERS.length; i++) {
    assert.ok(SHINKAI_CHAPTERS[i].at > SHINKAI_CHAPTERS[i - 1].at);
  }
  for (let i = 1; i < SHINKAI_CAPTIONS.length; i++) {
    assert.ok(SHINKAI_CAPTIONS[i][0] > SHINKAI_CAPTIONS[i - 1][1]);
  }

  const [mp4Shinkai, webpShinkai, jsPage] = await Promise.all([
    readFile(new URL('../public/demos/shinkai-chasing-dreams.mp4', import.meta.url)),
    readFile(new URL('../public/demos/shinkai-chasing-dreams.webp', import.meta.url)),
    readFile(new URL('../stickman/stickman.js', import.meta.url), 'utf8'),
  ]);
  assert.equal(mp4Shinkai.toString('ascii', 4, 8), 'ftyp');
  assert.equal(webpShinkai.toString('ascii', 8, 12), 'WEBP');
  assert.ok(mp4Shinkai.length > 2_000_000);
  assert.ok(jsPage.includes('shinkai-chasing-dreams.mp4'));
});

test('50-second expressive Sci-Fi movie (Chrono-Paradox) renders all 5 acts and validates MP4/WebP', async () => {
  assert.equal(CHRONO_W, 1920);
  assert.equal(CHRONO_H, 1080);
  assert.equal(CHRONO_DURATION, 50.0);

  const canvas = createCanvas(CHRONO_W, CHRONO_H);
  const ctx = canvas.getContext('2d');

  assert.equal(renderChronoFilmFrame(ctx, 3.1).act, 1);
  assert.equal(renderChronoFilmFrame(ctx, 8.6).act, 1);
  assert.equal(renderChronoFilmFrame(ctx, 19.4).act, 2);
  assert.equal(renderChronoFilmFrame(ctx, 27.2).act, 3);
  assert.equal(renderChronoFilmFrame(ctx, 36.5).act, 4);
  assert.equal(renderChronoFilmFrame(ctx, 46.8).act, 5);

  for (let i = 1; i < CHRONO_CHAPTERS.length; i++) {
    assert.ok(CHRONO_CHAPTERS[i].at > CHRONO_CHAPTERS[i - 1].at);
  }
  for (let i = 1; i < CHRONO_CAPTIONS.length; i++) {
    assert.ok(CHRONO_CAPTIONS[i][0] > CHRONO_CAPTIONS[i - 1][1]);
  }

  const [mp4Chrono, webpChrono, jsPage] = await Promise.all([
    readFile(new URL('../public/demos/chrono-paradox-scifi.mp4', import.meta.url)),
    readFile(new URL('../public/demos/chrono-paradox-scifi.webp', import.meta.url)),
    readFile(new URL('../stickman/stickman.js', import.meta.url), 'utf8'),
  ]);
  assert.equal(mp4Chrono.toString('ascii', 4, 8), 'ftyp');
  assert.equal(webpChrono.toString('ascii', 8, 12), 'WEBP');
  assert.ok(mp4Chrono.length > 4_000_000);
  assert.ok(jsPage.includes('chrono-paradox-scifi.mp4'));
});

test('The Controlled Monster: 36s dark philosophy film matches the script', async () => {
  assert.equal(MONSTER_DURATION, 36);
  assert.deepEqual([MONSTER_W, MONSTER_H], [1920, 1080]);
  assert.equal(MONSTER_PALETTE.palette !== undefined, false);
  // 5 acts, strictly increasing
  assert.equal(MONSTER_CHAPTERS.length, 5);
  for (let i = 1; i < MONSTER_CHAPTERS.length; i++) {
    assert.ok(MONSTER_CHAPTERS[i].at > MONSTER_CHAPTERS[i - 1].at);
  }
  // Script beats land in order and stay inside the film
  const joined = MONSTER_CAPTIONS.map((c) => c[2]).join(' ');
  for (const phrase of ['HARMLESS', 'NEVER GET ANGRY', 'RABBIT IS HARMLESS', 'CALL IT GOOD', 'MONSTER', 'CONTROL HIS POWER', 'DANGEROUS', 'CANNOT BE GOOD', 'USELESS']) {
    assert.ok(joined.includes(phrase), `missing script beat: ${phrase}`);
  }
  for (const [a, b] of MONSTER_CAPTIONS) {
    assert.ok(a >= 0 && b <= MONSTER_DURATION && b > a);
  }
  // Cinematic cut: painted plates + camera moves, no gaps, no overlaps
  assert.equal(SHOTS.length, 8);
  assert.equal(SHOTS[0].from, 0);
  assert.equal(SHOTS[SHOTS.length - 1].to, MONSTER_DURATION);
  for (let i = 1; i < SHOTS.length; i++) assert.equal(SHOTS[i].from, SHOTS[i - 1].to);
  for (const shot of SHOTS) {
    assert.ok(shot.cam && typeof shot.cam.z0 === 'number' && shot.cam.z1 > shot.cam.z0 - 0.5);
  }
  assert.equal(MONSTER_PALETTE.bone, '#f4ece4');

  // Every plate must actually ship, and render headless at key beats
  const plateDir = new URL('../public/plates/monster/', import.meta.url).pathname;
  const fontDir = new URL('../public/fonts/', import.meta.url).pathname;
  GlobalFonts.registerFromPath(`${fontDir}Anton-Regular.ttf`, MONSTER_FONTS.display);
  GlobalFonts.registerFromPath(`${fontDir}BebasNeue-Regular.ttf`, MONSTER_FONTS.subtitle);
  await loadMonsterFrames(plateDir);
  const { createCanvas } = await import('@napi-rs/canvas');
  const canvas = createCanvas(MONSTER_W, MONSTER_H);
  const ctx = canvas.getContext('2d');
  for (const ts of [1.6, 6.4, 13.6, 17.5, 20.6, 24.9, 30.4, 34.4]) {
    const res = renderMonsterFilmFrame(ctx, ts, {});
    assert.ok(typeof res.jaw === 'number' && typeof res.shot === 'string');
    const png = canvas.toBuffer('image/png');
    assert.ok(png.length > 50_000, `frame ${ts}s too small`);
  }

  const [mp4, webp, jsPage, pkg] = await Promise.all([
    readFile(new URL('../public/demos/controlled-monster-dark.mp4', import.meta.url)),
    readFile(new URL('../public/demos/controlled-monster-dark.webp', import.meta.url)),
    readFile(new URL('../stickman/stickman.js', import.meta.url), 'utf8'),
    readFile(new URL('../package.json', import.meta.url), 'utf8'),
  ]);
  assert.equal(mp4.toString('ascii', 4, 8), 'ftyp');
  assert.equal(webp.toString('ascii', 8, 12), 'WEBP');
  assert.ok(mp4.length > 4_000_000);
  assert.ok(jsPage.includes('controlled-monster-dark.mp4'));
  assert.ok(pkg.includes('render:monster'));
});
