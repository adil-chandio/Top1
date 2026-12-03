#!/usr/bin/env node
// Build the frame-accurate Three.js manifest from the validated director plan + VO captions.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { lensMmToThreeFovY } from '../../tools/monarch-v6-imax-sdk/core/director_optics_sdk.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const plan = JSON.parse(readFileSync(join(HERE, 'director-plan.json'), 'utf8'));
const captions = JSON.parse(readFileSync(join(HERE, 'audio/captions.json'), 'utf8'));
const fps = plan.fps;
const frameCount = Math.round(plan.duration_s * fps);

const ROLE = {
  B1_GEAR_COLD_OPEN: 'hook', B2_TAKEOFF_PROBLEM: 'setup',
  B3_SYNCHRONIZED_LEGS: 'escalation', B4_GEAR_REVEAL: 'payoff',
  B5_LIVING_TRANSMISSION: 'ramp', B6_ONE_WAY_CLUTCH: 'ramp',
  B7_SPEED_TEST: 'payoff', B8_NATURE_FIRST: 'resolution',
};

// Split narration into short, readable caption chunks while preserving exact VO timing.
function chunkCaption(line) {
  const words = line.text.split(/\s+/);
  const chunks = [];
  let cur = [];
  for (const w of words) {
    cur.push(w);
    const joined = cur.join(' ');
    const sentenceEnd = /[.!?]$/.test(w);
    if (cur.length >= 5 || joined.length >= 30 || (sentenceEnd && cur.length >= 2)) {
      chunks.push(joined); cur = [];
    }
  }
  if (cur.length) chunks.push(cur.join(' '));
  const weights = chunks.map((c) => Math.max(1, c.replace(/[^a-z0-9]/gi, '').length));
  const total = weights.reduce((a, b) => a + b, 0);
  let t = line.t0;
  return chunks.map((text, i) => {
    const dur = (line.t1 - line.t0) * (weights[i] / total);
    const cue = { t0: Number(t.toFixed(3)), t1: Number((i === chunks.length - 1 ? line.t1 : t + dur).toFixed(3)), text, beatId: line.id };
    t += dur;
    return cue;
  });
}
const captionCues = captions.flatMap(chunkCaption);

const shots = plan.shots.map((s, index) => {
  const frameStart = Math.round(s.t0 * fps);
  const frameEnd = Math.round(s.t1 * fps);
  return {
    index, id: s.id, beatId: s.beat_id, sceneId: s.scene_id,
    role: ROLE[s.beat_id] || 'setup',
    t0: s.t0, t1: s.t1, frameStart, frameEnd, frames: frameEnd - frameStart,
    shotSize: s.shot_size, cameraAngle: s.camera_angle,
    cameraPos: s.camera_pos_xyz, lookAt: s.look_at_xyz,
    focalMm: s.lens_mm_equiv,
    fovY: Number(lensMmToThreeFovY(Number(s.lens_mm_equiv), plan.format).toFixed(3)),
    move: s.move, motivation: s.motivation, ease: s.ease || null,
    dofMode: s.dof_mode, subjectWidthM: s.subject_width_m,
    intensity: Number((plan.dramaturgy.beats.find((b) => b.beat_id === s.beat_id)?.intensity_0_to_100 ?? 70) / 100),
    dramaticPurpose: s.dramatic_purpose,
  };
});

const manifest = {
  schema: 'planthopper-gears-en-manifest/v1',
  projectId: plan.project_id,
  slug: plan.project_id,
  title: 'The Insect That Invented Gears',
  fps, width: 1080, height: 1920, frameCount,
  durationSec: plan.duration_s,
  format: plan.format,
  seed: 64,
  shots,
  captions: captionCues,
  protectedWindows: plan.sound_dramaturgy.protected_hud_free_climax_windows_s,
  beats: plan.dramaturgy.beats.map((b) => ({ id: b.beat_id, t0: b.t0, t1: b.t1, intensity: b.intensity_0_to_100 / 100, line: b.anchor_line })),
};
mkdirSync(join(HERE, 'visual'), { recursive: true });
const out = join(HERE, 'visual/manifest.json');
writeFileSync(out, JSON.stringify(manifest, null, 2));
writeFileSync(join(HERE, 'visual/current-manifest.json'), JSON.stringify(manifest, null, 2));
console.log(`manifest: ${shots.length} shots, ${frameCount} frames @ ${fps}fps, ${captionCues.length} caption cues`);
console.log(`written: ${out}`);
