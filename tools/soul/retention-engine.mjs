// Monarch SOUL — Narrative Retention & Hook Psychology Engine (V1, zero-dependency).
//
// Encodes the retention doctrine from `tools/director-producer-os/references/`
// (V13 neuro-cinematic retention + V14 5-Titan `1.0s` micro-dopamine clock) into a
// deterministic, testable beat planner:
//   - Cold open scroll-paralysis break inside `<= 1.8 s`
//   - Visual escalation cadence `<= 2.5 s` (pattern-interrupt rotation)
//   - Open loop planted early, held, then paid off
//   - Villeneuve vacuum `0.18 s` right before the payoff
//   - Simulated retention curve + 0-100 score + actionable diagnostics.

import { mulberry32 } from './sfx-engine.mjs';

const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const INTERRUPT_TYPES = ['reveal', 'sfx-sting', 'camera-whip', 'question', 'scale-shift'];

// Roles every Monarch short must walk through, in order.
export const BEAT_ROLES = ['hook', 'setup', 'escalation', 'loop', 'ramp', 'vacuum', 'payoff', 'resolution', 'cta'];

export function buildBeats({ topic, durationSec = 30, seed = 7 } = {}) {
  const D = clamp(durationSec, 8, 900);
  const rng = mulberry32((seed ^ Math.round(D * 13.7)) >>> 0);
  const beats = [];

  // 1. Hook: scroll-paralysis break, hard cap 1.8 s.
  const hookDur = Math.min(1.8, Math.max(1.0, D * 0.06));
  beats.push({ role: 'hook', t0: 0, t1: hookDur, intensity: 1.0,
    interrupt: INTERRUPT_TYPES[Math.floor(rng() * INTERRUPT_TYPES.length)],
    note: `Cold open on "${topic}" — pattern break must land inside 1.5 s.` });

  // 2. Body: setup -> escalation -> loop -> ramp. The span is split into equal
  //    segments of <= 2.5 s (visual escalation cadence), so coverage is gapless
  //    by construction and the validator can never see a hole.
  const payoffAt = D * (0.68 + rng() * 0.08); // 0.68-0.76
  const vacuumStart = payoffAt - 0.18;
  const bodyEnd = vacuumStart;
  const span = bodyEnd - hookDur;
  const count = Math.max(2, Math.ceil(span / 2.5));
  const dur = span / count;
  let interruptIdx = Math.floor(rng() * INTERRUPT_TYPES.length);
  for (let i = 0; i < count; i++) {
    const t0 = hookDur + i * dur;
    const progress = count > 1 ? i / (count - 1) : 1;
    let role;
    if (i === 0) role = 'setup';
    else if (i === count - 1) role = 'ramp';
    else if (i === Math.floor(count * 0.35)) role = 'loop';
    else role = 'escalation';
    interruptIdx = (interruptIdx + 1 + Math.floor(rng() * 2)) % INTERRUPT_TYPES.length;
    beats.push({
      role, t0, t1: t0 + dur,
      intensity: clamp(0.45 + progress * 0.45, 0.4, 0.92),
      interrupt: INTERRUPT_TYPES[interruptIdx],
      openLoop: role === 'loop',
      note: role === 'loop' ? 'Open loop planted — question raised, answer withheld.' : null,
    });
  }

  // 3. Vacuum -> payoff -> resolution -> cta.
  beats.push({ role: 'vacuum', t0: vacuumStart, t1: payoffAt, intensity: 0, interrupt: null,
    note: 'Villeneuve vacuum: digital silence, frame freeze, breath held.' });
  beats.push({ role: 'payoff', t0: payoffAt, t1: payoffAt + Math.min(3.5, D * 0.12), intensity: 1.0,
    interrupt: 'reveal',
    note: 'Answer lands with braam + impact; dolly-zoom or hard push-in.' });
  const payoffEnd = payoffAt + Math.min(3.5, D * 0.12);
  const ctaDur = Math.max(1.2, D * 0.08);
  const resolutionEnd = Math.max(payoffEnd, D - ctaDur);
  // Always emit the resolution when there is any positive span. Skipping it
  // while still starting the CTA at `resolutionEnd` leaves a gap that the
  // validator (correctly) rejects — a real bug for short/seed-specific cuts.
  if (resolutionEnd > payoffEnd + 1e-6) {
    beats.push({ role: 'resolution', t0: payoffEnd, t1: resolutionEnd, intensity: 0.4, interrupt: null,
      note: 'Let the truth breathe; score decays, downlifter exits.' });
  }
  beats.push({ role: 'cta', t0: resolutionEnd, t1: D, intensity: 0.5, interrupt: 'question',
    note: 'Loopable end / comment-bait question.' });

  return beats;
}

export function validateBeats(beats, durationSec) {
  const problems = [];
  let prevT1 = 0;
  for (const b of beats) {
    if (Math.abs(b.t0 - prevT1) > 0.02) problems.push(`gap/overlap at ${b.role}: t0=${b.t0.toFixed(3)} prevT1=${prevT1.toFixed(3)}`);
    if (b.t1 <= b.t0) problems.push(`empty beat ${b.role}`);
    prevT1 = b.t1;
  }
  if (Math.abs(prevT1 - durationSec) > 0.05) problems.push(`beats end at ${prevT1.toFixed(3)} != duration ${durationSec}`);
  const hook = beats[0];
  if (!hook || hook.role !== 'hook' || hook.t1 > 1.81) problems.push('hook must be first and <= 1.8 s');
  // Escalation cadence: every body beat <= 2.6 s (2.5 + tolerance).
  for (const b of beats) {
    if (['setup', 'escalation', 'loop', 'ramp'].includes(b.role) && b.t1 - b.t0 > 2.61) {
      problems.push(`beat ${b.role} spans ${(b.t1 - b.t0).toFixed(2)} s > 2.6 s cadence`);
    }
  }
  const vacuum = beats.find((b) => b.role === 'vacuum');
  const payoff = beats.find((b) => b.role === 'payoff');
  if (!vacuum) problems.push('missing vacuum beat');
  if (!payoff) problems.push('missing payoff beat');
  if (vacuum && payoff && Math.abs(vacuum.t1 - payoff.t0) > 0.02) problems.push('vacuum must end exactly at payoff start');
  return { ok: problems.length === 0, problems };
}

// ---------------------------------------------------------------------------
// Retention curve simulation + score.
// ---------------------------------------------------------------------------

export function simulateRetention(beats, { durationSec, stepSec = 0.25 } = {}) {
  const D = durationSec;
  const steps = Math.max(2, Math.round(D / stepSec));
  const curve = [];
  const loopBeat = beats.find((b) => b.role === 'loop');
  const vacuum = beats.find((b) => b.role === 'vacuum');
  const payoff = beats.find((b) => b.role === 'payoff');
  const hook = beats[0];
  const hookBonus = hook && hook.interrupt && hook.t1 <= 1.8 ? 0.14 : 0;

  for (let s = 0; s <= steps; s++) {
    const t = (s / steps) * D;
    // Baseline: strong cold open, then decay shaped by quality.
    let r = 0.78 + hookBonus - 0.34 * (t / D);
    // Pattern interrupts bump the curve and slow the next decay.
    for (const b of beats) {
      if (!b.interrupt || b.role === 'hook') continue;
      const dt = t - b.t0;
      if (dt >= 0 && dt < 2.0) r += 0.07 * Math.exp(-dt * 1.4) * b.intensity;
    }
    if (loopBeat && t >= loopBeat.t0 && t <= (payoff ? payoff.t0 : D)) r += 0.05; // open loop hold
    if (vacuum && t >= vacuum.t0 && t <= vacuum.t1) r += 0.06;                    // anticipation spike
    if (payoff && t >= payoff.t0) r += 0.14 * Math.exp(-(t - payoff.t0) * 0.7);   // payoff spike
    curve.push({ t: Number(t.toFixed(3)), retention: clamp(Number(r.toFixed(4)), 0, 1) });
  }
  return curve;
}

export function scoreRetention(curve, beats) {
  const diagnostics = [];
  const mean = curve.reduce((acc, p) => acc + p.retention, 0) / curve.length;
  const endHold = curve[curve.length - 1].retention;
  const minPoint = curve.reduce((min, p) => (p.retention < min.retention ? p : min), curve[0]);
  const hook = beats[0];
  const vacuum = beats.find((b) => b.role === 'vacuum');
  const payoff = beats.find((b) => b.role === 'payoff');

  let score = mean * 78 + endHold * 22;
  if (hook.t1 > 1.8) { score -= 12; diagnostics.push('Hook runs past 1.8 s — cut it to a single pattern break.'); }
  if (hook.interrupt == null) { score -= 8; diagnostics.push('Hook has no pattern break — add sfx-sting or camera-whip in the first 1.5 s.'); }
  if (!vacuum) { score -= 10; diagnostics.push('No Villeneuve vacuum before payoff — insert 0.18 s digital silence.'); }
  if (!payoff || payoff.interrupt !== 'reveal') { score -= 6; diagnostics.push('Payoff must be a reveal with full-intensity audio.'); }
  if (minPoint.retention < 0.42) diagnostics.push(`Retention dips to ${minPoint.retention.toFixed(2)} at t=${minPoint.t.toFixed(1)} s — strengthen the next interrupt.`);
  score = clamp(Math.round(score), 0, 100);
  return { score, meanRetention: Number(mean.toFixed(4)), endHold: Number(endHold.toFixed(4)), diagnostics };
}

export function planRetention({ topic, durationSec = 30, seed = 7 } = {}) {
  const beats = buildBeats({ topic, durationSec, seed });
  const validity = validateBeats(beats, durationSec);
  const curve = simulateRetention(beats, { durationSec });
  const { score, meanRetention, endHold, diagnostics } = scoreRetention(curve, beats);
  return {
    topic, durationSec, seed,
    beats,
    valid: validity.ok,
    problems: validity.problems,
    curve,
    score,
    meanRetention,
    endHold,
    diagnostics,
  };
}
