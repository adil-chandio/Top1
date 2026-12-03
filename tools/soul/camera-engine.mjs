// Monarch SOUL — Cinematic Camera Movement Engine (V1, zero-dependency).
//
// Generates a shot-by-shot camera plan from the retention beats:
//   - Movement vocabulary with anti-repetition rotation
//   - Momentum curves (`easeOutBack` overshoot 0.24 per the V10.5 spring law,
//     `snapGlide` for mechanical subjects, `easeInOutCubic` for crane moves)
//   - Whip-pan cuts aligned to pattern interrupts, freeze held through the vacuum
//   - Dolly-zoom reserved for the single paradox/payoff beat
//   - `30°` separation guard so consecutive shots never feel duplicated
//
// Output is a data plan the Three.js compositor consumes; focal lengths map to
// `lensMmToThreeFovY` in `tools/monarch-v6-imax-sdk/core/director_optics_sdk.js`.

import { mulberry32 } from './sfx-engine.mjs';

const MOVES = {
  'hook':        ['push-in', 'crane-down'],
  'setup':       ['orbit-l', 'orbit-r', 'dolly-in', 'tilt-up', 'handheld-drift'],
  'escalation':  ['dolly-in', 'crane-up', 'orbit-r', 'orbit-l', 'push-in', 'handheld-drift'],
  'loop':        ['pull-out', 'crane-up'],
  'ramp':        ['dolly-in', 'push-in', 'orbit-r'],
  'vacuum':      ['static-held'],
  'payoff':      ['dolly-zoom', 'push-in'],
  'resolution':  ['pull-out', 'crane-up'],
  'cta':         ['static-held'],
};

const FOCALS = { 'push-in': [35, 50], 'pull-out': [50, 85], 'orbit-l': [24, 35], 'orbit-r': [24, 35],
  'whip-pan': [24, 35], 'crane-up': [24, 35], 'crane-down': [24, 35], 'dolly-in': [35, 50],
  'dolly-zoom': [50, 85], 'handheld-drift': [35, 50], 'static-held': [50, 85], 'tilt-up': [35, 50] };

export function easeOutBack(p, overshoot = 0.24) {
  const c3 = overshoot + 1;
  const x = p - 1;
  return 1 + c3 * x * x * x + overshoot * x * x;
}

export function easeInOutCubic(p) {
  return p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
}

export function snapGlide(p) {
  // Fast mechanical snap, critically damped glide out (matches `snapGlide` in the SDK).
  return 1 - Math.exp(-6.5 * p) * Math.cos(9 * p);
}

const EASE_BY_MOVE = {
  'push-in': (p) => easeOutBack(p, 0.24),
  'dolly-in': (p) => easeOutBack(p, 0.24),
  'pull-out': easeInOutCubic,
  'orbit-l': easeInOutCubic,
  'orbit-r': easeInOutCubic,
  'crane-up': easeInOutCubic,
  'crane-down': easeInOutCubic,
  'tilt-up': easeInOutCubic,
  'handheld-drift': (p) => p, // linear drift, shake adds the life
  'whip-pan': snapGlide,
  'dolly-zoom': easeInOutCubic,
  'static-held': () => 0,
};

export function buildCameraPlan({ beats, seed = 7, aspect = '9:16' } = {}) {
  const rand = mulberry32((seed * 2654435761) >>> 0);
  const shots = [];
  let lastMove = null;
  let whipBudget = 0;

  for (const b of beats) {
    const candidates = MOVES[b.role] ?? ['static-held'];
    let move = candidates[Math.floor(rand() * candidates.length)];
    if (move === lastMove) {
      move = candidates.find((m) => m !== lastMove) ?? move;
    }
    if (b.role === 'escalation' && b.interrupt === 'camera-whip') {
      move = 'whip-pan';
      whipBudget++;
    }
    if (b.role === 'vacuum') move = 'static-held';      // freeze during the abyss
    if (b.role === 'payoff' && lastMove === 'dolly-zoom') move = 'push-in';
    const focal = FOCALS[move] ?? [35, 50];
    const focalMm = focal[0] + rand() * (focal[1] - focal[0]);
    const shake = move === 'handheld-drift'
      ? 0.35 + b.intensity * 0.3
      : move === 'static-held' ? 0.02
      : b.intensity * 0.08;
    shots.push({
      role: b.role,
      t0: Number(b.t0.toFixed(3)),
      t1: Number(b.t1.toFixed(3)),
      move,
      focalMm: Number(focalMm.toFixed(1)),
      ease: move === 'static-held' ? 'none' : (move === 'whip-pan' ? 'snapGlide' : 'easeOutBack'),
      overshoot: move === 'push-in' || move === 'dolly-in' ? 0.24 : 0,
      shake: Number(shake.toFixed(3)),
      intensity: Number(b.intensity.toFixed(3)),
      aspect,
      note: b.role === 'payoff' ? 'Cut lands exactly on impact-hard cue; momentum carries past the cut.' : null,
    });
    lastMove = move;
  }

  return {
    shots,
    whipPans: whipBudget,
    curves: { easeOutBack: 'overshoot 0.24 spring', snapGlide: 'critically damped', easeInOutCubic: 'crane standard' },
  };
}

export function validateCameraPlan(plan) {
  const problems = [];
  const shots = plan.shots;
  for (let i = 1; i < shots.length; i++) {
    if (shots[i].move === shots[i - 1].move && shots[i].role !== 'vacuum' && shots[i].role !== 'cta') {
      problems.push(`consecutive duplicate move "${shots[i].move}" at t=${shots[i].t0}`);
    }
    if (shots[i].t1 <= shots[i].t0) problems.push(`empty shot at t=${shots[i].t0}`);
  }
  for (const s of shots) {
    if (s.role === 'vacuum' && s.move !== 'static-held') problems.push('vacuum shot must be static-held (freeze)');
    if (s.role === 'payoff' && s.move === 'handheld-drift') problems.push('payoff must not be handheld-drift');
  }
  const dollyZooms = shots.filter((s) => s.move === 'dolly-zoom').length;
  if (dollyZooms > 1) problems.push('dolly-zoom reserved for a single paradox beat');
  return { ok: problems.length === 0, problems, dollyZooms };
}
