// Score renderer: turns an episode's cue sheet into a stereo WAV.
//
// The cue sheet is data, not code in the renderer: an episode declares its harmony (a
// drone bed that moves as the story moves) and its events (one sound, at one second, with
// its own gain and pan). That keeps the sound editable next to the spec, and it means a
// sound lands on the frame the picture does the same thing.

import {
  SR, Bus, rng, tone, noise, boom, tick, pluck, whoosh, riser, shimmer, air, buzz,
  reverb, master, writeWav, analyse, decay, swell, lowpass,
  reverseSuck, subDrop, metalHit, stutter,
} from './audio.js';

const clamp = (v, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));

/** Equal temperament, so the cues can be written as note names. */
const NOTE = { C: 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, F: 5, 'F#': 6, Gb: 6, G: 7, 'G#': 8, Ab: 8, A: 9, 'A#': 10, Bb: 10, B: 11 };
export function hz(note) {
  const m = /^([A-G][#b]?)(-?\d)$/.exec(note);
  if (!m) throw new Error(`bad note "${note}"`);
  const n = NOTE[m[1]];
  const oct = Number(m[2]);
  return 440 * 2 ** ((n - 9) / 12 + (oct - 4));
}

/**
 * A drone: two detuned saws and a sub, through a slow filter, with a breathing amplitude.
 * This is the floor of the mix — always there, never louder than the events on top.
 */
function drone(dur, { root = 55, fifth = 1.5, level = 0.18, cutoff = 320, seed = 2, pulse = 0 } = {}) {
  const len = Math.round(dur * SR);
  const out = new Float32Array(len);
  const parts = [
    { f: root, a: 0.5, ph: 0 },
    { f: root * 1.004, a: 0.35, ph: 1.7 },
    { f: root * fifth, a: 0.22, ph: 3.1 },
    { f: root * 2, a: 0.12, ph: 4.4 },
    // two octaves up: without these the bed is all sub and no body, which on a phone
    // speaker is just mud (measured: 63 Hz six dB above 500 Hz)
    { f: root * 4, a: 0.11, ph: 5.2 },
    { f: root * fifth * 2, a: 0.06, ph: 6.1 },
  ];
  const r = rng(seed);
  const noiseBuf = new Float32Array(len);
  for (let i = 0; i < len; i += 1) noiseBuf[i] = r() * 2 - 1;
  const airy = lowpass(noiseBuf, cutoff * 1.4);
  for (let i = 0; i < len; i += 1) {
    const u = i / len;
    let s = 0;
    for (const p of parts) {
      // a touch of drift so the drone never sits perfectly still
      const drift = 1 + 0.0008 * Math.sin((Math.PI * 2 * 0.13 * i) / SR + p.ph);
      s += Math.sin((Math.PI * 2 * p.f * drift * i) / SR + p.ph) * p.a;
    }
    const breathe = 0.82 + 0.18 * Math.sin(Math.PI * 2 * 0.07 * u * dur + seed);
    const beat = pulse ? 0.75 + 0.25 * Math.sin(Math.PI * 2 * pulse * (i / SR)) ** 4 : 1;
    // a slow filter opening across the cue: the bed never arrives at full brightness
    const open = 0.6 + 0.4 * Math.sin(Math.PI * clamp(u * 1.1));
    out[i] = (s * 0.34 + airy[i] * 0.3) * breathe * beat * open * level;
  }
  return out;
}

/** A soft sub pulse: the heartbeat under tension, felt more than heard. */
function heartbeat(dur = 0.55, { f = 58, level = 0.5 } = {}) {
  const len = Math.round(dur * SR);
  const out = new Float32Array(len);
  let phase = 0;
  for (let i = 0; i < len; i += 1) {
    const u = i / len;
    const env = Math.exp(-9 * u);
    phase += (Math.PI * 2 * (f * (1 - 0.25 * u))) / SR;
    out[i] = Math.sin(phase) * env * level;
  }
  return out;
}

const INSTRUMENTS = {
  drone, heartbeat, boom, tick, pluck, whoosh, riser, shimmer, air, buzz,
  suck: reverseSuck, sub: subDrop, metal: metalHit, stutter,
  // a soft struck bell, for reveals
  bell(dur = 1.6, { note = 'A4', level = 0.4 } = {}) {
    const len = Math.round(dur * SR);
    const f = hz(note);
    const out = new Float32Array(len);
    const env = decay(len, 4.5);
    for (let i = 0; i < len; i += 1) {
      const u = i / len;
      out[i] = (
        Math.sin((Math.PI * 2 * f * i) / SR) * 0.6
        + Math.sin((Math.PI * 2 * f * 2.01 * i) / SR) * 0.25 * (1 - u)
        + Math.sin((Math.PI * 2 * f * 3.02 * i) / SR) * 0.12 * (1 - u) ** 2
      ) * env[i] * level;
    }
    return out;
  },
  // a short string-like swell, for a paragraph of narration arriving
  swellpad(dur = 2.2, { note = 'D3', level = 0.22 } = {}) {
    const len = Math.round(dur * SR);
    const f = hz(note);
    const out = new Float32Array(len);
    const env = swell(len, 0.55, 2.0);
    for (let i = 0; i < len; i += 1) {
      const t = i / SR;
      out[i] = (
        Math.sin(Math.PI * 2 * f * t) * 0.5
        + Math.sin(Math.PI * 2 * f * 1.5 * t) * 0.28
        + Math.sin(Math.PI * 2 * f * 2 * t) * 0.16
      ) * env[i] * level;
    }
    return out;
  },
};

/**
 * Render a cue sheet to a WAV.
 * @param {object} sheet
 * @param {number} sheet.duration  film length in seconds
 * @param {Array} sheet.harmony    [{ at, dur, note, fifth?, level?, cutoff?, pulse? }]
 * @param {Array} sheet.events     [{ at, kind, opts?, gain?, pan? }]
 * @param {object} sheet.master    { peak, drive, trim, wet }
 */
export function renderScore(sheet, outPath) {
  const bus = new Bus(sheet.duration + 1.5); // a tail for the reverb to land in
  const r = rng(sheet.seed ?? 19);

  for (const bed of sheet.harmony ?? []) {
    const root = hz(bed.note);
    const buf = drone(bed.dur, {
      root,
      fifth: bed.fifth ?? 1.5,
      level: bed.level ?? 0.16,
      cutoff: bed.cutoff ?? 320,
      seed: Math.floor(r() * 9999),
      pulse: bed.pulse ?? 0,
    });
    bus.add(buf, bed.at, { gain: 1, pan: bed.pan ?? 0 });
  }

  // sidechain: the beds duck under the impacts. Without this a drop fights the music and the
  // hit sounds weaker than it is; with it the same hit reads twice as heavy.
  if (sheet.pump !== false) {
    const kicks = (sheet.events ?? []).filter((e) => e.kind === 'boom' || e.kind === 'sub');
    for (const k of kicks) {
      const start = Math.round(k.at * SR);
      const len = Math.round(0.24 * SR);
      const depth = (k.gain ?? 1) * (k.duck ?? 0.5);
      for (let i = 0; i < len; i += 1) {
        const at = start + i;
        if (at < 0 || at >= bus.n) continue;
        // attack is instant, release is exponential: a pump, not a wobble
        const env = Math.exp(-i / (len * 0.34));
        const g = 1 - depth * env;
        bus.L[at] *= g;
        bus.R[at] *= g;
      }
    }
  }

  for (const ev of sheet.events ?? []) {
    const make = INSTRUMENTS[ev.kind];
    if (!make) throw new Error(`unknown instrument "${ev.kind}"`);
    const gain = ev.gain ?? 1;
    if (ev.kind === 'boom' || ev.kind === 'heartbeat') {
      // lows sit centre and mono, so they survive a phone speaker
      bus.add(make(ev.dur, { ...ev.opts, seed: Math.floor(r() * 9999) }), ev.at, { gain, pan: 0 });
    } else if (ev.kind === 'shimmer' || ev.kind === 'swellpad' || ev.kind === 'air') {
      // wide sounds: one voice per side, slightly detuned, for a stereo image
      const a = make(ev.dur, { ...ev.opts, seed: Math.floor(r() * 9999) });
      const b = make(ev.dur, { ...ev.opts, seed: Math.floor(r() * 9999) + 1 });
      bus.add(a, ev.at, { gain, pan: ev.pan ?? -0.35 });
      bus.add(b, ev.at, { gain, pan: ev.pan ?? 0.35 });
    } else {
      bus.add(make(ev.dur, { ...ev.opts, seed: Math.floor(r() * 9999) }), ev.at, { gain, pan: ev.pan ?? 0 });
    }
  }

  const wet = sheet.master?.wet ?? 0.28;
  const rev = reverb(Float32Array.from(bus.L), Float32Array.from(bus.R), { wet: 1, damp: 0.35 });
  // keep the dry signal's punch: mix the tail in, never replace the transient
  for (let i = 0; i < bus.n; i += 1) {
    bus.L[i] = bus.L[i] * (1 - wet) + rev.L[i] * wet;
    bus.R[i] = bus.R[i] * (1 - wet) + rev.R[i] * wet;
  }
  const report = master(bus, {
    peak: sheet.master?.peak ?? 0.89,
    targetRmsDb: sheet.master?.targetRmsDb ?? -14.5,
    drive: sheet.master?.drive ?? 1.5,
    trim: sheet.master?.trim ?? 1,
  });
  // trim to the exact film length so a mux never drifts
  const n = Math.round(sheet.duration * SR);
  writeWav(outPath, bus.L.subarray(0, n), bus.R.subarray(0, n));
  const stats = analyse(bus.L.subarray(0, n), bus.R.subarray(0, n));
  return { ...stats, preGain: report.preGain, peakBefore: report.peakBefore, events: sheet.events?.length ?? 0 };
}
