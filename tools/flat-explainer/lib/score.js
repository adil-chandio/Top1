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
  pad, marimba, bowl, harp, breath, hallReverb, warm, widen,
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
  pad, marimba, bowl, harp, breath,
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
 * A mixing desk, not a pile of samples. Each cue is trimmed by its own RMS to a target per
 * family, then its authored gain is applied. Peak-normalising instruments is what made the
 * first mixes 60% sub: a low boom has all its energy in one slow wave, so matching peaks
 * makes it 20 dB louder on average than a mallet. This is the single change that turns a
 * demo into a mix.
 */
const RMS_TARGET = {
  // percussive
  boom: -29, sub: -33, heartbeat: -30, tick: -32, stutter: -32, metal: -32,
  // tonal: the music. These are what should be loudest.
  marimba: -15, bowl: -17, harp: -18, bell: -19, pluck: -19, swellpad: -23,
  pad: -25, shimmer: -22,
  // textural: present, never in front
  air: -26, breath: -26, buzz: -28, whoosh: -24, suck: -26, riser: -26, drone: -30,
};

function trimToTarget(buf, kind, gain) {
  let sum = 0;
  for (let i = 0; i < buf.length; i += 1) sum += buf[i] * buf[i];
  const rms = Math.sqrt(sum / Math.max(1, buf.length));
  const target = RMS_TARGET[kind] ?? -26;
  const db = 20 * Math.log10(rms + 1e-12);
  const scale = 10 ** ((target - db) / 20);
  const out = new Float32Array(buf.length);
  for (let i = 0; i < buf.length; i += 1) out[i] = buf[i] * scale * gain;
  return out;
}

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
    if (Array.isArray(bed.notes)) {
      // a chord, not a drone: the thing the film was missing
      const buf = pad(bed.dur, {
        notes: bed.notes,
        level: bed.level ?? 0.24,
        cutoff: bed.cutoff ?? 900,
        breathe: bed.breathe ?? 0.28,
      });
      bus.add(buf, bed.at, { gain: 1, pan: bed.pan ?? 0 });
      continue;
    }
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
  if (sheet.pump === true) {
    const kicks = (sheet.events ?? []).filter((e) => e.kind === 'boom' || e.kind === 'sub');
    for (const k of kicks) {
      const start = Math.round(k.at * SR);
      const len = Math.round(0.34 * SR);
      const depth = (k.gain ?? 1) * (k.duck ?? 0.3);
      for (let i = 0; i < len; i += 1) {
        const at = start + i;
        if (at < 0 || at >= bus.n) continue;
        // attack is instant, release is exponential: a pump, not a wobble
        const env = Math.exp(-i / (len * 0.5));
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
    if (ev.kind === 'boom' || ev.kind === 'heartbeat' || ev.kind === 'sub') {
      // lows sit centre and mono, so they survive a phone speaker
      const buf = trimToTarget(make(ev.dur, { ...ev.opts, seed: Math.floor(r() * 9999) }), ev.kind, gain);
      bus.add(buf, ev.at, { gain: 1, pan: 0 });
    } else if (ev.kind === 'shimmer' || ev.kind === 'swellpad' || ev.kind === 'air'
      || ev.kind === 'breath' || ev.kind === 'pad' || ev.kind === 'bowl') {
      // wide sounds: one voice per side, slightly detuned, for a stereo image
      const a = trimToTarget(make(ev.dur, { ...ev.opts, seed: Math.floor(r() * 9999) }), ev.kind, gain);
      const b = trimToTarget(make(ev.dur, { ...ev.opts, seed: Math.floor(r() * 9999) + 1 }), ev.kind, gain);
      bus.add(a, ev.at, { gain: 1, pan: ev.pan ?? -0.32 });
      bus.add(b, ev.at, { gain: 1, pan: ev.pan ?? 0.32 });
    } else {
      const buf = trimToTarget(make(ev.dur, { ...ev.opts, seed: Math.floor(r() * 9999) }), ev.kind, gain);
      bus.add(buf, ev.at, { gain: 1, pan: ev.pan ?? 0 });
    }
  }

  // tape first, then space: saturation into a reverb is how a room sounds, saturation after
  // a reverb is how a plug-in sounds
  warm(bus, sheet.master?.drive ?? 0.3);
  widen(bus, sheet.master?.width ?? 1.2);
  const wet = sheet.master?.wet ?? 0.42;
  const rev = hallReverb(Float32Array.from(bus.L), Float32Array.from(bus.R), {
    wet,
    seconds: sheet.master?.tail ?? 3.0,
    damp: sheet.master?.damp ?? 0.55,
  });
  bus.L.set(rev.L.subarray(0, bus.n));
  bus.R.set(rev.R.subarray(0, bus.n));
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
