// Sound for the flat explainer: a small synthesis engine, not a sample library.
//
// Every episode's score and SFX are generated from code, sample by sample, with Node's
// standard library only — no numpy, no samples to license, nothing to download. That keeps
// the film deterministic (the same spec makes the same waveform) and lets a sound cue be
// tied to the exact frame a visual event happens on.
//
// Chain: voices → stereo bus → Schroeder reverb → master drive → peak normalise → 24-bit WAV.

import { writeFileSync } from 'node:fs';

export const SR = 48000;

const TAU = Math.PI * 2;
const clamp = (v, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
const lerp = (a, b, t) => a + (b - a) * t;

/** Deterministic noise, so a cue sounds identical every render. */
export function rng(seed = 1) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A stereo mix bus. Everything is float32 in [-1, 1] until the master stage. */
export class Bus {
  constructor(seconds) {
    this.n = Math.ceil(seconds * SR);
    this.L = new Float32Array(this.n);
    this.R = new Float32Array(this.n);
  }

  /** Mix one mono voice into the bus at a time offset, with a pan position (-1..1). */
  add(buf, at, { gain = 1, pan = 0 } = {}) {
    const start = Math.round(at * SR);
    const l = Math.cos(((pan + 1) / 2) * (Math.PI / 2));
    const r = Math.sin(((pan + 1) / 2) * (Math.PI / 2));
    const n = Math.min(buf.length, this.n - start);
    for (let i = 0; i < n; i += 1) {
      const s = buf[i] * gain;
      this.L[start + i] += s * l;
      this.R[start + i] += s * r;
    }
  }

  /** Mix an already-stereo buffer. */
  addStereo(L, R, at, gain = 1) {
    const start = Math.round(at * SR);
    const n = Math.min(L.length, this.n - start);
    for (let i = 0; i < n; i += 1) {
      this.L[start + i] += L[i] * gain;
      this.R[start + i] += R[i] * gain;
    }
  }
}

// ---------------------------------------------------------------- envelopes

/** Attack / decay / sustain / release, in seconds, as a sample-rate envelope array. */
export function adsr(len, { a = 0.005, d = 0.08, s = 0.7, r = 0.2 } = {}) {
  const env = new Float32Array(len);
  const A = Math.max(1, Math.round(a * SR));
  const D = Math.max(1, Math.round(d * SR));
  const R = Math.max(1, Math.round(r * SR));
  const sus = Math.max(0, len - A - D - R);
  let i = 0;
  for (let k = 0; k < A && i < len; k += 1, i += 1) env[i] = k / A;
  for (let k = 0; k < D && i < len; k += 1, i += 1) env[i] = lerp(1, s, k / D);
  for (let k = 0; k < sus && i < len; k += 1, i += 1) env[i] = s;
  for (let k = 0; k < R && i < len; k += 1, i += 1) env[i] = lerp(s, 0, k / R);
  return env;
}

/** Symmetric exponential swell: peaks at `peak` of the buffer. Great for risers. */
export function swell(len, peak = 0.5, curve = 2.2) {
  const env = new Float32Array(len);
  const p = Math.round(len * peak);
  for (let i = 0; i < len; i += 1) {
    env[i] = i < p
      ? (i / p) ** curve
      : (1 - (i - p) / (len - p)) ** (curve * 0.7);
  }
  return env;
}

/** Exponential decay to silence — impacts, plucks, ticks. */
export function decay(len, rate = 8) {
  const env = new Float32Array(len);
  for (let i = 0; i < len; i += 1) env[i] = Math.exp((-rate * i) / len);
  return env;
}

// ---------------------------------------------------------------- filters

/**
 * Chamberlin state-variable filter: stable under sweep, cheap, and gives low/band/high at
 * once. `cutoff` may be a function of normalised position so a sweep is one call.
 */
export function svf(input, { cutoff = 1200, q = 0.9, mode = 'band', sweep = null } = {}) {
  const out = new Float32Array(input.length);
  let low = 0;
  let band = 0;
  for (let i = 0; i < input.length; i += 1) {
    const fc = sweep ? sweep(i / input.length) : cutoff;
    const f = 2 * Math.sin((Math.PI * Math.min(fc, SR / 6.5)) / SR);
    const high = input[i] - low - q * band;
    band += f * high;
    low += f * band;
    out[i] = mode === 'low' ? low : mode === 'high' ? high : band;
  }
  return out;
}

/** One-pole low-pass, for taking the edge off noise and building dark beds. */
export function lowpass(input, cutoff) {
  const out = new Float32Array(input.length);
  const a = 1 - Math.exp((-TAU * cutoff) / SR);
  let y = 0;
  for (let i = 0; i < input.length; i += 1) {
    y += a * (input[i] - y);
    out[i] = y;
  }
  return out;
}

/** A gentle soft-knee limiter, applied per voice so nothing clips before the bus. */
export function soften(buf, drive = 1) {
  for (let i = 0; i < buf.length; i += 1) buf[i] = Math.tanh(buf[i] * drive);
  return buf;
}

// ---------------------------------------------------------------- voices

/** A tone with optional vibrato and a frequency glide. */
export function tone(dur, { freq = 220, to = null, env = null, type = 'sine', vib = 0, vibHz = 5.2, harm = 0 } = {}) {
  const len = Math.round(dur * SR);
  const out = new Float32Array(len);
  const e = env ?? decay(len, 6);
  let phase = 0;
  for (let i = 0; i < len; i += 1) {
    const u = i / len;
    const f = (to ? lerp(freq, to, u) : freq) * (1 + vib * Math.sin((TAU * vibHz * i) / SR));
    phase += (TAU * f) / SR;
    let s = type === 'tri' ? (2 / Math.PI) * Math.asin(Math.sin(phase)) : Math.sin(phase);
    if (harm) s = s * 0.8 + Math.sin(phase * 2) * harm * 0.5 + Math.sin(phase * 3) * harm * 0.25;
    out[i] = s * e[i];
  }
  return out;
}

/** Filtered noise: the raw material for air, whooshes, ticks, impacts and risers. */
export function noise(dur, { seed = 7, env = null, cutoff = null, mode = 'low', q = 0.9, sweep = null } = {}) {
  const len = Math.round(dur * SR);
  const raw = new Float32Array(len);
  const r = rng(seed);
  for (let i = 0; i < len; i += 1) raw[i] = r() * 2 - 1;
  const filtered = cutoff || sweep
    ? svf(raw, { cutoff: cutoff ?? 1200, q, mode, sweep })
    : raw;
  const e = env ?? decay(len, 10);
  for (let i = 0; i < len; i += 1) filtered[i] *= e[i];
  return filtered;
}

/**
 * A low drum: a pitch-dropping sine with a click of noise on top. This is the workhorse
 * for "a thing just landed" — the boom under a title, a card, an impact.
 */
export function boom(dur = 1.2, { f0 = 92, f1 = 42, click = 0.25, seed = 3, drive = 1.35 } = {}) {
  const len = Math.round(dur * SR);
  const out = new Float32Array(len);
  const e = decay(len, 4.2);
  let phase = 0;
  for (let i = 0; i < len; i += 1) {
    const u = i / len;
    const f = lerp(f0, f1, Math.min(1, u * 2.4));
    phase += (TAU * f) / SR;
    out[i] = Math.sin(phase) * e[i] ** 1.15;
  }
  const r = rng(seed);
  for (let i = 0; i < Math.round(0.05 * SR); i += 1) {
    out[i] += (r() * 2 - 1) * click * Math.exp(-i / (0.008 * SR));
  }
  return soften(out, drive);
}

/** A vinyl-ish tick / typewriter click, panned by the caller. */
export function tick({ seed = 11, hz = 1400, dur = 0.05 } = {}) {
  const len = Math.round(dur * SR);
  const raw = new Float32Array(len);
  const r = rng(seed);
  for (let i = 0; i < len; i += 1) raw[i] = (r() * 2 - 1) * Math.exp(-i / (0.0045 * SR));
  const band = svf(raw, { cutoff: hz, q: 0.55, mode: 'band' });
  return band;
}

/** A pluck with a triangle body and a filtered attack, for arpeggios. */
export function pluck(freq, dur = 0.5, { seed = 5, bright = 2600 } = {}) {
  const len = Math.round(dur * SR);
  const out = new Float32Array(len);
  let phase = 0;
  for (let i = 0; i < len; i += 1) {
    const u = i / len;
    phase += (TAU * freq) / SR;
    const body = (2 / Math.PI) * Math.asin(Math.sin(phase));
    out[i] = body * Math.exp(-5.5 * u);
  }
  const click = noise(0.02, { seed, cutoff: bright, mode: 'band', q: 0.6 });
  for (let i = 0; i < click.length; i += 1) out[i] += click[i] * 0.35;
  return out;
}

/** A whoosh: band-passed noise swept upward or downward, with an S-shaped swell. */
export function whoosh(dur = 0.9, { up = true, seed = 21, f0 = 380, f1 = 5200, gain = 1 } = {}) {
  const sweep = (u) => (up ? lerp(f0, f1, u ** 1.6) : lerp(f1, f0, u ** 0.8));
  const n = noise(dur, {
    seed, q: 0.7, mode: 'band', sweep, env: swell(Math.round(dur * SR), 0.62, 1.7),
  });
  for (let i = 0; i < n.length; i += 1) n[i] *= gain;
  return n;
}

/** A rising tension bed: a resonant noise band plus a slow sine glide. */
export function riser(dur = 2.4, { f0 = 160, f1 = 900, seed = 33, level = 0.55 } = {}) {
  const len = Math.round(dur * SR);
  const out = new Float32Array(len);
  const env = (u) => u ** 2.1;
  const r = rng(seed);
  let phase = 0;
  let low = 0;
  let band = 0;
  for (let i = 0; i < len; i += 1) {
    const u = i / len;
    const fc = lerp(f0 * 6, f1 * 5, u ** 1.4);
    const f = 2 * Math.sin((Math.PI * Math.min(fc, SR / 6.5)) / SR);
    const high = (r() * 2 - 1) - low - 0.75 * band;
    band += f * high;
    low += f * band;
    phase += (TAU * lerp(f0, f1, u ** 1.3)) / SR;
    out[i] = (band * 0.5 + Math.sin(phase) * 0.4) * env(u) * level;
  }
  const tail = Math.round(0.05 * SR);
  for (let i = len - tail; i < len; i += 1) out[i] *= (len - i) / tail;
  return out;
}

/** A bright shimmer: a cluster of high partials with a slow tremolo. Hypnotic on purpose. */
export function shimmer(dur = 2.0, { root = 880, seed = 8, level = 0.18, voices = 6 } = {}) {
  const len = Math.round(dur * SR);
  const out = new Float32Array(len);
  const r = rng(seed);
  const env = decay(len, 3.4);
  for (let v = 0; v < voices; v += 1) {
    const f = root * (1 + v * 0.5 + r() * 0.02) * (v % 2 ? 1.5 : 1);
    const ph = r() * TAU;
    const trem = 0.5 + 0.5 * Math.sin(((TAU * (0.6 + r())) / dur) * (v + 1));
    for (let i = 0; i < len; i += 1) {
      out[i] += Math.sin((TAU * f * i) / SR + ph) * env[i] * trem * (level / voices);
    }
  }
  return out;
}

/** A breath of air: long, dark, slowly moving — the bed under a night scene. */
export function air(dur = 8, { seed = 14, level = 0.1, cutoff = 520 } = {}) {
  const len = Math.round(dur * SR);
  const n = noise(dur, {
    seed, mode: 'low', cutoff, env: new Float32Array(len).fill(1),
  });
  const out = new Float32Array(len);
  for (let i = 0; i < len; i += 1) {
    const u = i / len;
    // a slow swell so it never sounds like a loop
    const g = Math.sin(Math.PI * clamp(u * 1.15)) ** 0.7 * (0.7 + 0.3 * Math.sin(u * 9.1));
    out[i] = n[i] * g * level;
  }
  return out;
}

/** Insect wings: a band of noise chopped at the wingbeat rate, so it buzzes and throbs. */
export function buzz(dur = 4, { hz = 3, base = 150, seed = 6, level = 0.3, glide = 0 } = {}) {
  const len = Math.round(dur * SR);
  const out = new Float32Array(len);
  const r = rng(seed);
  let phase = 0;
  let low = 0;
  let band = 0;
  for (let i = 0; i < len; i += 1) {
    const u = i / len;
    const f = base * (1 + glide * u);
    // a sawtooth-ish wing tone plus a resonant band of breath
    phase += f / SR;
    const saw = 2 * (phase % 1) - 1;
    const fc = 2 * Math.sin((Math.PI * Math.min(1500 + 900 * Math.sin(TAU * hz * u), SR / 6.5)) / SR);
    const high = (r() * 2 - 1) - low - 0.6 * band;
    band += fc * high;
    low += fc * band;
    const chop = 0.55 + 0.45 * Math.sin(TAU * hz * (i / SR));
    out[i] = (saw * 0.35 + band * 0.5) * chop * level;
  }
  return out;
}

// ---------------------------------------------------------------- reverb

/**
 * Schroeder reverb, built to stay stable.
 *
 * The classic topology is a bank of parallel comb filters fed by the dry signal, plus two
 * allpasses in series. The gain rules matter: a feedback comb (y = x + g·y[n−D]) is stable
 * only while g < 1, and it rings for ~D·ln(10^k)/(1−g) samples, so a delay of 1,500 samples
 * with g = 0.82 rings for only ~0.16 s — a short, resonant "zzz" rather than a tail. Long
 * delays with a high gain are what a room actually is: 30–60 ms per comb, g ≈ 0.7.
 */
/**
 * Reverse suck: the reverb of a hit, played backwards, ending exactly on the hit. It is the
 * oldest trick in trailer sound and it still works because the ear hears the room arriving
 * before the event — tension with no dead time (production-expert, "5 tasty ear candy tips").
 */
export function reverseSuck(dur = 1.2, { seed = 41, level = 0.5, from = 400, to = 4200 } = {}) {
  const n = Math.round(dur * SR);
  const out = new Float32Array(n);
  const r = rng(seed);
  // a band of noise sweeping upward, with an exponential amplitude ramp into the hit
  const src = new Float32Array(n);
  for (let i = 0; i < n; i += 1) src[i] = r() * 2 - 1;
  const lp = lowpass(src, to);
  const hp = lowpass(src, from);
  for (let i = 0; i < n; i += 1) {
    const u = i / n;
    const ramp = (1 - u) ** 2.4; // silence at the front, full at the end
    const band = lp[i] - hp[i] * 0.85;
    out[i] = band * ramp * level * (0.5 + 0.5 * Math.sin(Math.PI * u));
  }
  return out;
}

/** Sub drop: a sine that falls an octave or two and dies. Weight without mud. */
export function subDrop(dur = 1.4, { f0 = 120, f1 = 34, level = 0.9, seed = 5 } = {}) {
  const n = Math.round(dur * SR);
  const out = new Float32Array(n);
  let ph = 0;
  for (let i = 0; i < n; i += 1) {
    const u = i / n;
    const f = f1 + (f0 - f1) * (1 - u) ** 2.2;
    ph += (2 * Math.PI * f) / SR;
    // a sub that lasts is a sub that eats the headroom: this one is gone in a quarter second
    const env = Math.exp(-7.5 * u) * (1 - Math.exp(-90 * u));
    out[i] = Math.sin(ph) * env * level;
  }
  return out;
}

/** Metal hit: inharmonic partials with a short, bright attack. Trailer armour. */
export function metalHit(dur = 1.1, { note = 'D3', level = 0.4, seed = 9 } = {}) {
  const n = Math.round(dur * SR);
  const out = new Float32Array(n);
  const f0 = hzOf(note);
  const parts = [1, 2.76, 5.4, 8.93, 13.34];
  const gains = [1, 0.6, 0.42, 0.26, 0.16];
  const decays = [3.0, 4.2, 5.4, 7.0, 9.0];
  const r = rng(seed);
  const nz = new Float32Array(n);
  for (let i = 0; i < n; i += 1) nz[i] = (r() * 2 - 1) * Math.exp(-26 * (i / n));
  const bright = lowpass(nz, 9000);
  for (let k = 0; k < parts.length; k += 1) {
    const f = f0 * parts[k];
    const dec = decays[k];
    for (let i = 0; i < n; i += 1) {
      const u = i / n;
      out[i] += Math.sin((2 * Math.PI * f * i) / SR) * gains[k] * Math.exp(-dec * u);
    }
  }
  for (let i = 0; i < n; i += 1) out[i] = (out[i] * 0.3 + bright[i] * 0.55) * level;
  return out;
}

/** A rhythmic gate: chops a bed into 16ths for a beat. Used once, for a pattern interrupt. */
export function stutter(dur = 0.5, { seed = 3, level = 0.5, rate = 16 } = {}) {
  const n = Math.round(dur * SR);
  const out = new Float32Array(n);
  const r = rng(seed);
  const step = SR / rate;
  for (let i = 0; i < n; i += 1) {
    const u = i / n;
    const gate = Math.floor(i / step) % 2 === 0 ? 1 : 0.12;
    const env = Math.sin(Math.PI * u) ** 0.7;
    out[i] = (r() * 2 - 1) * gate * env * level;
  }
  return lowpass(out, 5200);
}

function hzOf(note) {
  const NOTE = { C: 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, F: 5, 'F#': 6, Gb: 6, G: 7, 'G#': 8, Ab: 8, A: 9, 'A#': 10, Bb: 10, B: 11 };
  const m = /^([A-G][#b]?)(-?\d)$/.exec(note);
  return 440 * 2 ** ((NOTE[m[1]] - 9) / 12 + (Number(m[2]) - 4));
}

// ---------------------------------------------------------------- warmth

/**
 * Soft saturation with a gentle knee: tanh only in the top 6 dB, so transients round off and
 * nothing below -6 dBFS is touched at all. This is "tape", and it is the difference between
 * a stack of sine waves and something that sounds recorded.
 */
export function warm(bus, drive = 0.35) {
  const k = drive;
  for (let i = 0; i < bus.n; i += 1) {
    for (const ch of ['L', 'R']) {
      const x = bus[ch][i];
      const ax = Math.abs(x);
      // linear below the knee, soft above it
      const knee = 0.5;
      if (ax <= knee) continue;
      const over = (ax - knee) / (1 - knee);
      const shaped = knee + (1 - knee) * Math.tanh(over * (1 + k)) / Math.tanh(1 + k);
      bus[ch][i] = Math.sign(x) * shaped;
    }
  }
}

/**
 * Stereo width: mid/side with the side lifted slightly and the low end kept mono, which is
 * what makes a mix feel wide AND solid at the same time instead of phasey.
 */
export function widen(bus, amount = 1.25) {
  // a one-pole mono-maker below 140 Hz
  let lpL = 0;
  let lpR = 0;
  const a = 1 - Math.exp((-2 * Math.PI * 140) / SR);
  for (let i = 0; i < bus.n; i += 1) {
    const l = bus.L[i];
    const r = bus.R[i];
    lpL += (l - lpL) * a;
    lpR += (r - lpR) * a;
    const lowMono = (lpL + lpR) * 0.5;
    const lowL = lpL - lowMono;
    const lowR = lpR - lowMono;
    const mid = (l - lpL + (r - lpR)) * 0.5;
    const side = (l - lpL - (r - lpR)) * 0.5 * amount;
    bus.L[i] = lowMono + lowL + mid + side;
    bus.R[i] = lowMono + lowR + mid - side;
  }
}

/**
 * Convolution reverb with a synthesised impulse: a smooth exponential tail, high
 * frequencies dying faster than lows (air absorption), and a few early reflections. The
 * comb-filter reverb smeared and rang; this one blooms.
 */
export function hallReverb(L, R, { wet = 0.42, seconds = 3.2, damp = 0.55, predelay = 0.022, seed = 31 } = {}) {
  const nIrr = Math.round(seconds * SR);
  const r = rng(seed);
  const irL = new Float32Array(nIrr);
  const irR = new Float32Array(nIrr);
  let lpL = 0;
  let lpR = 0;
  for (let i = 0; i < nIrr; i += 1) {
    const u = i / nIrr;
    // high frequencies decay faster: a per-sample one-pole whose coefficient grows with time
    const d = 0.15 + 0.75 * u * damp;
    lpL = lpL * d + (r() * 2 - 1) * (1 - d);
    lpR = lpR * d + (r() * 2 - 1) * (1 - d);
    const tail = Math.exp(-4.6 * u) * (1 - Math.exp(-90 * u));
    irL[i] = lpL * tail;
    irR[i] = lpR * tail;
  }
  // early reflections: a handful of discrete taps, first 40 ms, gives the room a size
  const taps = [[0.007, 0.55], [0.011, 0.4], [0.017, 0.32], [0.023, 0.26], [0.031, 0.2], [0.039, 0.16]];
  for (const [t, g] of taps) {
    const idx = Math.round(t * SR);
    if (idx < nIrr) { irL[idx] += g; irR[idx] += g * 0.92; }
  }
  let norm = 0;
  for (let i = 0; i < nIrr; i += 1) norm += irL[i] * irL[i];
  norm = 1 / Math.sqrt(norm || 1);
  for (let i = 0; i < nIrr; i += 1) { irL[i] *= norm; irR[i] *= norm; }

  const pre = Math.round(predelay * SR);
  const wetL = new Float32Array(L.length + pre);
  // direct convolution is O(n*m); the IR is a few hundred thousand samples, so do it on a
  // decimated grid: 4x downsample, convolve, 4x linear upsample. The tail is smooth, so the
  // interpolation is inaudible and the render stays under a second.
  const F = 4;
  const dL = new Float32Array(Math.ceil(L.length / F));
  const dR = new Float32Array(Math.ceil(R.length / F));
  for (let i = 0; i < dL.length; i += 1) {
    // a cheap 4-tap box before decimating, so nothing above 6 kHz aliases back down
    let sL = 0;
    let sR = 0;
    for (let k = 0; k < F; k += 1) {
      const j = i * F + k;
      if (j < L.length) { sL += L[j]; sR += R[j]; }
    }
    dL[i] = sL / F;
    dR[i] = sR / F;
  }
  const irLen = Math.ceil(nIrr / F);
  const idL = new Float32Array(irLen);
  const idR = new Float32Array(irLen);
  for (let i = 0; i < irLen; i += 1) { idL[i] = irL[i * F]; idR[i] = irR[i * F]; }
  // scale: decimating the input and the IR changes the gain by 1/F in each, so restore it
  const convL = new Float32Array(dL.length + idL.length);
  const convR = new Float32Array(dR.length + idR.length);
  for (let i = 0; i < dL.length; i += 1) {
    const x = dL[i];
    const y = dR[i];
    if (x === 0 && y === 0) continue;
    for (let k = 0; k < idL.length; k += 1) {
      convL[i + k] += x * idL[k];
      convR[i + k] += y * idR[k];
    }
  }
  const outL = new Float32Array(L.length);
  const outR = new Float32Array(R.length);
  for (let i = 0; i < L.length; i += 1) {
    const di = (i - pre) / F;
    if (di < 0) continue;
    const i0 = Math.floor(di);
    const fr = di - i0;
    const a0 = convL[i0] ?? 0;
    const a1 = convL[i0 + 1] ?? 0;
    const b0 = convR[i0] ?? 0;
    const b1 = convR[i0 + 1] ?? 0;
    // makeup: the IR is normalised for shape, not level; this puts a hit's tail at a
    // sensible distance behind it instead of a whisper
    outL[i] = (a0 + (a1 - a0) * fr) * F * 5.5;
    outR[i] = (b0 + (b1 - b0) * fr) * F * 5.5;
  }
  for (let i = 0; i < L.length; i += 1) {
    L[i] = L[i] * (1 - wet) + outL[i] * wet;
    R[i] = R[i] * (1 - wet) + outR[i] * wet;
  }
  return { L, R };
}

// ---------------------------------------------------------------- warm palette
// Everything below is tuned for the ear, not for impact: long attacks, no inharmonic
// partials above the third, and enough detune that nothing ever sits perfectly still.

/**
 * A warm pad: a stack of detuned saw-ish voices through a slowly moving filter, swelling in
 * and out. This is the "music" the film was missing — a chord, not a drone.
 */
export function pad(dur, { notes = ['D2', 'A2', 'D3'], level = 0.2, cutoff = 900, breathe = 0.28 } = {}) {
  const n = Math.round(dur * SR);
  const out = new Float32Array(n);
  const voices = [];
  notes.forEach((note, k) => {
    const f = hzOf(note);
    // spectral tilt: a sine stack normalised by peak lets the lowest note own the whole
    // chord, which is how a pad turns into rumble. Lift the upper notes instead.
    const tilt = Math.min(1.5, Math.max(0.35, (f / 260) ** 0.42));
    for (const d of [-0.09, 0, 0.11]) voices.push({ f: f * (1 + d / 100), a: tilt / (1 + k * 0.35), ph: k * 1.9 + d });
    // one octave-up sine at low level for air, not brightness
    voices.push({ f: f * 2, a: 0.12 / (1 + k), ph: k * 3.1 });
  });
  const r = rng(Math.round(cutoff + notes.length * 17));
  const raw = new Float32Array(n);
  for (const v of voices) {
    for (let i = 0; i < n; i += 1) {
      const u = i / n;
      // slow chorus, so no voice is ever static
      const drift = 1 + 0.0012 * Math.sin(Math.PI * 2 * 0.09 * (i / SR) + v.ph);
      raw[i] += Math.sin(Math.PI * 2 * v.f * drift * (i / SR) + v.ph) * v.a;
    }
  }
  // a moving lowpass: two sweeps per cue, phase-offset per cue so the bed never "breathes" in sync
  const cut = new Float32Array(n);
  for (let i = 0; i < n; i += 1) {
    const u = i / n;
    cut[i] = raw[i];
  }
  // a tilt, not a lowpass: the body a lowpass removes is exactly the music
  // above the rumble: the pad carries music, the beds carry weight
  const hp = svf(cut, { cutoff: 170, q: 0.7, mode: 'high' });
  const low1 = svf(hp, { cutoff: cutoff * 0.85, q: 0.6, mode: 'low' });
  const low2 = svf(hp, { cutoff: cutoff * 2.0, q: 0.45, mode: 'low' });
  let rms = 0;
  for (let i = 0; i < n; i += 1) rms += low2[i] * low2[i];
  rms = Math.sqrt(rms / n);
  const norm = rms > 0 ? 0.25 / rms : 1;
  for (let i = 0; i < n; i += 1) {
    const u = i / n;
    const env = Math.min(1, u / 0.18) * Math.min(1, (1 - u) / 0.22);
    const sw = 1 - breathe + breathe * (0.5 + 0.5 * Math.sin(Math.PI * 2 * 0.11 * (i / SR) + r() * 0.001));
    out[i] = low2[i] * norm * env * sw * level;
  }
  return out;
}

/** A soft wooden mallet. Second partial falls in pitch as it decays — that is what makes it wood. */
export function marimba(dur = 0.9, { note = 'D4', level = 0.34, soft = 0.5 } = {}) {
  const n = Math.round(dur * SR);
  const out = new Float32Array(n);
  const f = hzOf(note);
  for (let i = 0; i < n; i += 1) {
    const u = i / n;
    const t = i / SR;
    const body = Math.sin(Math.PI * 2 * f * t) * Math.exp(-3.2 * u);
    // the "wood": a partial a twelfth up that sags slightly as it rings
    const sag = f * 3 * (1 - 0.012 * u);
    const wood = Math.sin(Math.PI * 2 * sag * t) * 0.22 * Math.exp(-7.5 * u);
    // attack: a short bright burst, the part the ear uses to find a note inside a chord
    const mallet = Math.exp(-45 * t) * 0.34 * (1 - soft * 0.6);
    const shine = Math.exp(-22 * t) * 0.1;
    out[i] = (body + wood) * (1 - (1 - soft) * 0.15)
      + mallet * Math.sin(Math.PI * 2 * f * 4 * t)
      + shine * Math.sin(Math.PI * 2 * f * 6.1 * t);
  }
  return out.map((v) => v * level);
}

/** A singing bowl: two close partials that beat against each other. Hypnotic by construction. */
export function bowl(dur = 4.5, { note = 'D3', level = 0.22 } = {}) {
  const n = Math.round(dur * SR);
  const out = new Float32Array(n);
  const f = hzOf(note);
  const parts = [
    { m: 1, a: 1, d: 1.6 },
    { m: 1.004, a: 0.8, d: 1.5 },   // the beat: a quarter of a Hz of shimmer
    { m: 2.71, a: 0.18, d: 3.4 },
    { m: 5.15, a: 0.06, d: 6.0 },
  ];
  for (let i = 0; i < n; i += 1) {
    const u = i / n;
    const t = i / SR;
    let s = 0;
    for (const p of parts) s += Math.sin(Math.PI * 2 * f * p.m * t) * p.a * Math.exp(-p.d * u);
    out[i] = s * level * Math.min(1, u / 0.06) * (1 - Math.max(0, u - 0.85) / 0.15);
  }
  return out;
}

/** A soft pluck with a long, quiet tail: harp rather than synth. */
export function harp(dur = 1.6, { note = 'D4', level = 0.3 } = {}) {
  const n = Math.round(dur * SR);
  const out = new Float32Array(n);
  const f = hzOf(note);
  for (let i = 0; i < n; i += 1) {
    const t = i / SR;
    const u = i / n;
    const env = Math.exp(-2.1 * u) * Math.min(1, u / 0.02);
    out[i] = (
      Math.sin(Math.PI * 2 * f * t) * 0.62
      + Math.sin(Math.PI * 2 * f * 2 * t) * 0.2 * Math.exp(-1.4 * u)
      + Math.sin(Math.PI * 2 * f * 3 * t) * 0.07 * Math.exp(-2.2 * u)
    ) * env * level;
  }
  return out;
}

/**
 * Air / breath: slow-swelling filtered noise with no attack. This is the ASMR layer — the
 * sound of a room, of hair moving, of something very large breathing somewhere off-frame.
 */
export function breath(dur = 3, { seed = 12, level = 0.16, cutoff = 1400, up = 0.5 } = {}) {
  const n = Math.round(dur * SR);
  const r = rng(seed);
  const src = new Float32Array(n);
  for (let i = 0; i < n; i += 1) src[i] = r() * 2 - 1;
  const lo = svf(src, { cutoff: cutoff * 0.5, q: 0.6, mode: 'low' });
  const mid = svf(src, { cutoff, q: 0.8, mode: 'band' });
  const out = new Float32Array(n);
  for (let i = 0; i < n; i += 1) {
    const u = i / n;
    // a hairpin: swell in, swell out, never a click
    const env = Math.sin(Math.PI * u) ** (up > 0 ? 1.6 : 2.4);
    out[i] = (lo[i] * 0.7 + mid[i] * 0.5) * env * level;
  }
  return out;
}

function hzOf2(note) { return hzOf(note); }

export function reverb(L, R, { wet = 0.3, size = 1, damp = 0.35, room = 26 } = {}) {
  const ms = (v) => Math.max(8, Math.round((v / 1000) * SR * size));
  const combsL = [29, 33, 37, 41, 47, 53].map((v) => ms(v * (room / 26)));
  const combsR = [31, 35, 39, 43, 49, 55].map((v) => ms(v * (room / 26)));
  const apsL = [5.0, 1.7].map(ms);
  const apsR = [5.3, 2.0].map(ms);
  const outL = new Float32Array(L.length);
  const outR = new Float32Array(R.length);

  const combBank = (input, out, delays) => {
    const g = 0.74; // safe: the loop filter is lossless, g < 1 is the only requirement
    for (const d of delays) {
      const line = new Float32Array(d);
      let idx = 0;
      let lp = 0;
      for (let i = 0; i < input.length; i += 1) {
        const y = line[idx];
        lp = y * (1 - damp) + lp * damp; // a one-pole in the loop = air absorption
        line[idx] = input[i] + lp * g;
        idx = (idx + 1) % d;
        out[i] += y / 6;
      }
    }
  };
  const allpass = (out, delays) => {
    for (const d of delays) {
      const line = new Float32Array(d);
      let idx = 0;
      const g = 0.5;
      for (let i = 0; i < out.length; i += 1) {
        const buf = line[idx];
        const y = -g * out[i] + buf;
        line[idx] = out[i] + g * buf;
        idx = (idx + 1) % d;
        out[i] = y;
      }
    }
  };
  combBank(L, outL, combsL);
  combBank(R, outR, combsR);
  allpass(outL, apsL);
  allpass(outR, apsR);
  // normalise the tail so `wet` means the same thing regardless of room size
  let peak = 1e-9;
  for (let i = 0; i < outL.length; i += 1) {
    peak = Math.max(peak, Math.abs(outL[i]), Math.abs(outR[i]));
  }
  const norm = Math.min(1, 0.5 / peak);
  for (let i = 0; i < L.length; i += 1) {
    L[i] = L[i] * (1 - wet) + outL[i] * norm * wet;
    R[i] = R[i] * (1 - wet) + outR[i] * norm * wet;
  }
  return { L, R };
}

// ---------------------------------------------------------------- master + write

/**
 * Master stage. Two jobs, in this order: reach a delivery loudness, then never clip.
 *
 * A peak-normalised mix sits around -21 LUFS, which on a phone or a YouTube player reads as
 * "quiet and far away" next to anything else. So: normalise to a target RMS, then run a
 * soft-knee limiter (tanh with a knee well below full scale) and renormalise the peak. The
 * limiter only touches the sparse impacts, which is exactly where it should work.
 */
export function master(bus, {
  peak = 0.89, targetRmsDb = -13.2, drive = 1.15, trim = 1,
} = {}) {
  const rmsDb = (arr) => {
    let sum = 0;
    for (let i = 0; i < arr.length; i += 1) sum += arr[i] * arr[i];
    const r = Math.sqrt(sum / arr.length);
    return r > 0 ? 20 * Math.log10(r) : -Infinity;
  };
  let peakMax = 0;
  for (let i = 0; i < bus.n; i += 1) peakMax = Math.max(peakMax, Math.abs(bus.L[i]), Math.abs(bus.R[i]));

  // 1. loudness: one gain for both channels, so the stereo image survives
  const now = rmsDb(bus.L) - 0.7;
  const gain = 10 ** ((targetRmsDb - now) / 20) * trim;
  for (let i = 0; i < bus.n; i += 1) {
    bus.L[i] *= gain;
    bus.R[i] *= gain;
  }

  // 2. soft saturation on the sum: tanh rounds the loudest impacts and never adds level
  for (let i = 0; i < bus.n; i += 1) {
    bus.L[i] = Math.tanh(bus.L[i] * drive) / Math.tanh(drive);
    bus.R[i] = Math.tanh(bus.R[i] * drive) / Math.tanh(drive);
  }

  // 3. hard ceiling, applied as one gain over the whole file. A per-sample clip is what
  //    destroys a mix; a global trim keeps the transient shape and only costs loudness.
  let after = 0;
  for (let i = 0; i < bus.n; i += 1) after = Math.max(after, Math.abs(bus.L[i]), Math.abs(bus.R[i]));
  const g2 = after > 0 ? peak / after : 1;
  for (let i = 0; i < bus.n; i += 1) {
    bus.L[i] *= g2;
    bus.R[i] *= g2;
  }
  return { preGain: gain, peakBefore: peakMax, peakAfter: after * g2, loudnessIn: now };
}

/** Write a 24-bit stereo WAV. 24-bit because the tail of a reverb deserves the headroom. */
export function writeWav(path, L, R, sampleRate = SR) {
  const n = L.length;
  const bytes = 3;
  const dataSize = n * 2 * bytes;
  const buf = Buffer.alloc(44 + dataSize);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(2, 22);
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * 2 * bytes, 28);
  buf.writeUInt16LE(2 * bytes, 32);
  buf.writeUInt16LE(24, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(dataSize, 40);
  let o = 44;
  for (let i = 0; i < n; i += 1) {
    for (const ch of [L, R]) {
      const v = Math.max(-1, Math.min(1, ch[i]));
      // 24-bit PCM is signed two's complement, little-endian. Adding a half-scale offset
      // here (as 8-bit PCM would need) shifts the whole mix +0.5 FS: it clips as a square
      // wave and reads as "loud" while actually being destroyed. Keep it signed.
      const s = Math.max(-8388608, Math.min(8388607, Math.round(v * 8388607)));
      buf.writeUIntLE(s < 0 ? s + 0x1000000 : s, o, 3);
      o += 3;
    }
  }
  writeFileSync(path, buf);
  return path;
}

/** Loudness and peak, so an audio mix can be checked without listening. */
export function analyse(L, R) {
  let peak = 0;
  let sum = 0;
  for (let i = 0; i < L.length; i += 1) {
    peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
    sum += L[i] * L[i] + R[i] * R[i];
  }
  const rms = Math.sqrt(sum / (2 * L.length));
  const db = (v) => (v > 0 ? 20 * Math.log10(v) : -Infinity);
  return {
    seconds: L.length / SR,
    peak: db(peak),
    rms: db(rms),
    crest: db(peak) - db(rms),
    // a rough integrated-loudness estimate; enough to catch a mix that is far too quiet
    lufsEstimate: db(rms) - 0.7,
  };
}
