// Monarch SOUL — Automatic Sound Designer (V1, zero-dependency).
//
// This is the missing brain the repo never had: given the retention beats, it
// COMPOSES the full SFX cue sheet automatically — transitions on every cut,
// impacts on emphasis, riser into the payoff, the Villeneuve vacuum, ambience
// beds per style, and micro-dopamine texture on the 1.0 s clock.
//
// Cue types map 1:1 onto the Python kernel families in
// `tools/monarch-v6-imax-sdk/python/audio_eargasm_v7.py` /
// `audio_singularity_v14.py`, so the conductor can later delegate heavy DSP to
// the SDK without changing the plan format.

import { mulberry32, CUE_LIBRARY } from './sfx-engine.mjs';

const STYLE_BEDS = {
  tension:   { music: 'tension',    ambience: ['tension-pulse'], stingers: ['impact-hard', 'braam'] },
  wonder:    { music: 'wonder',     ambience: ['shimmer'],       stingers: ['impact-soft', 'shimmer'] },
  mechanical:{ music: 'mechanical', ambience: ['electric', 'servo'], stingers: ['impact-hard', 'snap'] },
  emotional: { music: 'emotional',  ambience: ['heartbeat'],     stingers: ['impact-soft', 'downlifter'] },
  nature:    { music: 'nature',     ambience: ['bubble', 'drip', 'splash'], stingers: ['impact-soft', 'splash'] },
};

export const STYLE_NAMES = Object.keys(STYLE_BEDS);

export function designSound({ beats, style = 'tension', durationSec = 30, seed = 7, ambienceDensity = 1 } = {}) {
  if (!STYLE_BEDS[style]) throw new Error(`unknown style "${style}" — expected one of ${STYLE_NAMES.join(', ')}`);
  const bed = STYLE_BEDS[style];
  const rand = mulberry32((seed * 374761393) >>> 0);
  const cues = [];
  const push = (cue) => cues.push(cue);

  const pitchJitter = () => 0.94 + rand() * 0.12;
  const gainJitter = (base, spread = 2) => base - rand() * spread;
  let panSign = rand() > 0.5 ? 1 : -1;

  // 1. HOOK — pattern break inside 1.5 s: stinger + sub-drop + pre-roll whoosh.
  const hook = beats[0];
  push({ type: 'whoosh', at: Math.max(0, hook.t0 - 0.35), gainDb: -10, panPath: panSign > 0 ? 'l2r' : 'r2l', width: 0.8 });
  push({ type: bed.stingers[0], at: hook.t0 + 0.08, pitch: pitchJitter(), gainDb: gainJitter(-2) });
  push({ type: 'sub-drop', at: hook.t0 + 0.14, gainDb: -4 });
  push({ type: 'stinger', at: Math.min(1.35, hook.t1 - 0.2), gainDb: -9, pitch: pitchJitter() });

  // 2. CUTS — every body beat boundary gets a transition whoosh (alternating pan),
  //    plus a tick/click micro-detail on the 1.0 s micro-dopamine grid.
  let bodyBeats = beats.filter((b) => ['setup', 'escalation', 'loop', 'ramp'].includes(b.role));
  bodyBeats.forEach((b, i) => {
    panSign = -panSign;
    push({ type: 'whoosh', at: b.t0 - 0.18, gainDb: gainJitter(-11, 3), panPath: panSign > 0 ? 'l2r' : 'r2l', width: 0.7 });
    if (b.interrupt === 'sfx-sting') {
      push({ type: bed.stingers[i % bed.stingers.length], at: b.t0 + 0.05, pitch: pitchJitter(), gainDb: gainJitter(-7, 2) });
    }
    if (b.interrupt === 'scale-shift') push({ type: 'sub-drop', at: b.t0, gainDb: -8, pitch: pitchJitter() });
    if (b.interrupt === 'reveal') push({ type: 'shimmer', at: b.t0 + 0.1, gainDb: -17, pitch: pitchJitter() });
    if (b.openLoop) push({ type: 'riser', at: b.t0, dur: Math.min(2.2, b.t1 - b.t0), gainDb: -13 });
    // Micro-dopamine ticks every 1.0 s inside the beat.
    for (let tt = b.t0 + 1.0; tt < b.t1 - 0.15; tt += 1.0) {
      push({ type: rand() > 0.5 ? 'tick' : 'click', at: tt, gainDb: -20, pan: (rand() * 0.8 - 0.4), pitch: pitchJitter() });
    }
  });

  // 3. RAMP — tension-pulse + riser stack into the vacuum.
  const ramp = beats.find((b) => b.role === 'ramp');
  if (ramp) push({ type: 'tension-pulse', at: ramp.t0, dur: ramp.t1 - ramp.t0, gainDb: -13 });

  // 4. VACUUM — Villeneuve digital abyss right before the payoff.
  const vacuum = beats.find((b) => b.role === 'vacuum');
  const payoff = beats.find((b) => b.role === 'payoff');
  if (vacuum) {
    push({ type: 'silence', at: vacuum.t0, dur: vacuum.t1 - vacuum.t0 });
    push({ type: 'heartbeat', at: Math.max(0, vacuum.t0 - 1.1), gainDb: -12 });
  }

  // 5. PAYOFF — the tabahi moment: braam + impact + shatter (style-dependent).
  if (payoff) {
    push({ type: 'braam', at: payoff.t0, gainDb: -6, pitch: pitchJitter() });
    push({ type: 'impact-hard', at: payoff.t0 + 0.02, gainDb: -2, pitch: pitchJitter() });
    push({ type: style === 'mechanical' ? 'glass-shatter' : bed.stingers[1] === 'shimmer' ? 'shimmer' : 'glass-shatter', at: payoff.t0 + 0.16, gainDb: -8 });
    push({ type: 'boom-low', at: payoff.t0 + 0.1, gainDb: -9, distance: 0.25 });
    push({ type: 'glass-tick', at: payoff.t0 + 0.5, gainDb: -16, pan: 0.4 });
  }

  // 6. RESOLUTION + CTA — downlifter exit, question sting, ambience handoff.
  const resolution = beats.find((b) => b.role === 'resolution');
  if (resolution) push({ type: 'downlifter', at: resolution.t0, gainDb: -13, panPath: 'orbit' });
  const cta = beats.find((b) => b.role === 'cta');
  if (cta) {
    push({ type: 'stinger', at: cta.t0 + 0.05, gainDb: -10, pitch: pitchJitter() });
    push({ type: 'whoosh', at: Math.max(0, cta.t1 - 0.5), gainDb: -12, panPath: 'r2l', width: 0.8 });
  }

  // 7. AMBIENCE — sparse style-specific texture cues spread across the timeline.
  const ambientTypes = bed.ambience;
  const ambienceCount = Math.max(2, Math.round((durationSec / 6) * ambienceDensity));
  for (let i = 0; i < ambienceCount; i++) {
    const type = ambientTypes[i % ambientTypes.length];
    const at = 0.8 + (durationSec - 2) * ((i + rand() * 0.6) / ambienceCount);
    if (type === 'heartbeat') continue; // heartbeat reserved for the vacuum
    push({
      type, at: Number(at.toFixed(2)),
      gainDb: gainJitter(-20, 4),
      pan: Number((rand() * 1.6 - 0.8).toFixed(2)),
      distance: 0.45 + rand() * 0.3,
      width: 0.6,
    });
  }

  // Sort + report.
  cues.sort((a, b) => a.at - b.at);
  const counts = {};
  for (const c of cues) counts[c.type] = (counts[c.type] ?? 0) + 1;

  const cutCount = bodyBeats.length + 2; // hook entry + cta exit
  const transitions = cues.filter((c) => c.type === 'whoosh').length;
  const diagnostics = [];
  if (transitions < cutCount) diagnostics.push(`only ${transitions} whooshes for ${cutCount} cuts — raise ambience/cut coverage.`);
  if (!cues.some((c) => c.type === 'silence')) diagnostics.push('vacuum silence cue missing.');
  if (!cues.some((c) => c.type === 'riser')) diagnostics.push('no riser into payoff — open loop audio weak.');

  return {
    style,
    musicBed: bed.music,
    cues,
    cueCount: cues.length,
    counts,
    diagnostics,
    librarySize: Object.keys(CUE_LIBRARY).length,
  };
}
