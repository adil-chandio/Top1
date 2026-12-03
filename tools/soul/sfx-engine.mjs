// Monarch SOUL — Layered Eargasm SFX Engine (V1, zero-dependency, deterministic).
//
// BODY/SOUL architecture note: the V6 IMAX SDK already owns heavy DSP organs in
// Python (`audio_eargasm_v7.py`, `audio_singularity_v14.py`, `audio_spatial_v12.py`).
// This Node engine is the always-runnable heart the conductor (`monarch.mjs`) uses to
// design and render a complete, loudness-normalized stereo sound bed from a cue sheet
// in any environment (CI, quick audits, no-bootstrap runs). Cue type names mirror the
// Python kernel families so both engines stay interchangeable.
//
// Every cue is synthesized as a professional five-layer stack:
//   SUB (20-60 Hz weight) + BODY (60-500 Hz meat) + TEXTURE (500-8 kHz grit)
//   + AIR (8-16 kHz sizzle) + TAIL (room decay / early reflections).

const TAU = Math.PI * 2;
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const dbToGain = (db) => Math.pow(10, db / 20);
const gainToDb = (g) => 20 * Math.log10(Math.max(g, 1e-9));

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

class OnePole {
  constructor(fc, rate) { this.a = 1 - Math.exp(-TAU * fc / rate); this.y = 0; }
  lp(x) { this.y += this.a * (x - this.y); return this.y; }
  hp(x) { return x - this.lp(x); }
}

function percussiveEnv(t, attackSec, decayRate) {
  if (t <= 0) return 0; // negative-time guard: delayed layers (snap dub, heartbeat dub) stay silent
  return Math.min(1, t / Math.max(attackSec, 1e-5)) * Math.exp(-t * decayRate);
}

// ---------------------------------------------------------------------------
// Cue library. Defaults are tuned for a -14.2 LUFS master with ducking headroom.
// ---------------------------------------------------------------------------

export const CUE_LIBRARY = {
  'impact-hard':    { dur: 1.5,  gainDb: -2,  tailMs: 900,  defaultPanPath: 'static' },
  'impact-soft':    { dur: 0.9,  gainDb: -6,  tailMs: 500,  defaultPanPath: 'static' },
  'sub-drop':       { dur: 1.3,  gainDb: -4,  tailMs: 400,  defaultPanPath: 'static' },
  'whoosh':         { dur: 0.62, gainDb: -9,  tailMs: 180,  defaultPanPath: 'l2r' },
  'riser':          { dur: 2.2,  gainDb: -12, tailMs: 60,   defaultPanPath: 'static' },
  'downlifter':     { dur: 1.4,  gainDb: -12, tailMs: 300,  defaultPanPath: 'orbit' },
  'braam':          { dur: 2.6,  gainDb: -7,  tailMs: 1400, defaultPanPath: 'static' },
  'glass-shatter':  { dur: 1.4,  gainDb: -6,  tailMs: 800,  defaultPanPath: 'orbit' },
  'glass-tick':     { dur: 0.3,  gainDb: -14, tailMs: 120,  defaultPanPath: 'static' },
  'tick':           { dur: 0.12, gainDb: -13, tailMs: 40,   defaultPanPath: 'static' },
  'click':          { dur: 0.09, gainDb: -16, tailMs: 30,   defaultPanPath: 'static' },
  'snap':           { dur: 0.16, gainDb: -11, tailMs: 60,   defaultPanPath: 'static' },
  'splash':         { dur: 0.9,  gainDb: -7,  tailMs: 500,  defaultPanPath: 'orbit' },
  'bubble':         { dur: 0.14, gainDb: -18, tailMs: 40,   defaultPanPath: 'static' },
  'drip':           { dur: 0.2,  gainDb: -18, tailMs: 60,   defaultPanPath: 'static' },
  'friction':       { dur: 0.8,  gainDb: -15, tailMs: 150,  defaultPanPath: 'l2r' },
  'electric':       { dur: 0.7,  gainDb: -17, tailMs: 100,  defaultPanPath: 'static' },
  'servo':          { dur: 0.55, gainDb: -16, tailMs: 90,   defaultPanPath: 'r2l' },
  'heartbeat':      { dur: 1.1,  gainDb: -10, tailMs: 300,  defaultPanPath: 'static' },
  'tension-pulse':  { dur: 2.5,  gainDb: -14, tailMs: 400,  defaultPanPath: 'static' },
  'shimmer':        { dur: 1.8,  gainDb: -19, tailMs: 600,  defaultPanPath: 'orbit' },
  'sweep-up':       { dur: 0.9,  gainDb: -15, tailMs: 120,  defaultPanPath: 'l2r' },
  'sweep-down':     { dur: 0.9,  gainDb: -15, tailMs: 120,  defaultPanPath: 'r2l' },
  'boom-low':       { dur: 2.4,  gainDb: -8,  tailMs: 1600, defaultPanPath: 'static' },
  'stinger':        { dur: 0.6,  gainDb: -8,  tailMs: 350,  defaultPanPath: 'static' },
};

// ---------------------------------------------------------------------------
// Cue renderers. Each returns { L, R, frames } at `rate`.
// ---------------------------------------------------------------------------

function renderImpactHard(cue, rate, rng) {
  const frames = Math.round(cue.dur * rate);
  const L = new Float32Array(frames), R = new Float32Array(frames);
  const pitch = cue.pitch ?? 1;
  const subFc = 90 * pitch;
  const dropTau = 0.13;
  const bodyLp = new OnePole(320 * pitch, rate);
  const crackHp = new OnePole(2600, rate);
  const tailLp = new OnePole(3800, rate);
  const reflectTap = Math.round(0.024 * rate);
  for (let i = 0; i < frames; i++) {
    const t = i / rate;
    // SUB: exponentially falling sine.
    const f = 22 + (subFc - 22) * Math.exp(-t / dropTau);
    const phaseAcc = TAU * (f * t - 4 * dropTau * (1 - Math.exp(-t / dropTau)));
    const sub = Math.sin(phaseAcc) * Math.min(1, t * 300) * Math.exp(-t * 3.2);
    // BODY: filtered thump.
    const bodyEnv = percussiveEnv(t, 0.002, 9);
    const body = bodyLp.lp(rng() * 2 - 1) * bodyEnv * 0.5 + Math.sin(TAU * 150 * pitch * t) * bodyEnv * 0.35;
    // TEXTURE: crack.
    const crack = crackHp.hp(rng() * 2 - 1) * percussiveEnv(t, 0.0008, 26) * 0.5;
    // TAIL: room decay with one early reflection.
    const tail = tailLp.lp(rng() * 2 - 1) * Math.exp(-t * 3.0) * 0.16;
    L[i] = sub * 0.9 + body + crack + tail * 0.6 + (i >= reflectTap ? tail * 0.45 : 0);
    R[i] = sub * 0.9 + body * 0.96 + crack * 0.9 + tail * 0.72 + (i >= reflectTap ? tail * 0.5 : 0);
  }
  return { L, R, frames };
}

function renderImpactSoft(cue, rate, rng) {
  const frames = Math.round(cue.dur * rate);
  const L = new Float32Array(frames), R = new Float32Array(frames);
  const pitch = cue.pitch ?? 1;
  const lp = new OnePole(260 * pitch, rate);
  const sub = new OnePole(120 * pitch, rate);
  for (let i = 0; i < frames; i++) {
    const t = i / rate;
    const env = percussiveEnv(t, 0.006, 12);
    const thud = lp.lp(rng() * 2 - 1) * env;
    const weight = Math.sin(TAU * 62 * pitch * t) * env * 0.6 + sub.lp(Math.sin(TAU * 45 * pitch * t)) * 0.5 * Math.exp(-t * 7);
    L[i] = thud * 0.8 + weight;
    R[i] = thud * 0.78 + weight * 0.97;
  }
  return { L, R, frames };
}

function renderSubDrop(cue, rate, rng) {
  const frames = Math.round(cue.dur * rate);
  const L = new Float32Array(frames), R = new Float32Array(frames);
  const pitch = cue.pitch ?? 1;
  const f0 = 88 * pitch, f1 = 24;
  const grit = new OnePole(240, rate);
  for (let i = 0; i < frames; i++) {
    const t = i / rate;
    const f = f1 + (f0 - f1) * Math.exp(-t / (cue.dur * 0.42));
    const env = Math.min(1, t * 60) * Math.exp(-Math.max(0, t - cue.dur * 0.55) * 6);
    const s = Math.tanh(Math.sin(TAU * f * t) * 1.6) * env * 0.8;
    const g = grit.lp(rng() * 2 - 1) * env * 0.08;
    L[i] = s + g; R[i] = s + g * 0.9;
  }
  return { L, R, frames };
}

function renderWhoosh(cue, rate, rng) {
  const frames = Math.round(cue.dur * rate);
  const L = new Float32Array(frames), R = new Float32Array(frames);
  const bpHigh = new OnePole(240, rate);
  const airL = new OnePole(6000, rate), airR = new OnePole(6000, rate);
  for (let i = 0; i < frames; i++) {
    const p = i / frames;
    // Formant center sweeps up then down -> doppler feel.
    const center = 180 + 1900 * Math.sin(Math.PI * p) ** 1.6;
    const lpMid = new OnePole(center, rate);
    const nl = rng() * 2 - 1, nr = rng() * 2 - 1; // decorrelated stereo noise
    const band = (x) => lpMid.lp(x) - bpHigh.lp(x);
    const env = Math.sin(Math.PI * p) ** 2.2;
    L[i] = band(nl) * env * 1.15 + airL.hp(nl) * env * 0.16;
    R[i] = band(nr) * env * 1.15 + airR.hp(nr) * env * 0.14;
  }
  return { L, R, frames };
}

function renderRiser(cue, rate, rng) {
  const frames = Math.round(cue.dur * rate);
  const L = new Float32Array(frames), R = new Float32Array(frames);
  for (let i = 0; i < frames; i++) {
    const p = i / frames;
    const t = i / rate;
    const f = 110 * Math.pow(9, p);
    const env = Math.pow(p, 1.8);
    const tone = Math.sin(TAU * f * t) * env * 0.3;
    const bp = new OnePole(400 + 3600 * p, rate);
    const nl = rng() * 2 - 1, nr = rng() * 2 - 1;
    L[i] = tone + bp.lp(nl) * env * 0.55;
    R[i] = tone * 0.98 + bp.lp(nr) * env * 0.55;
  }
  return { L, R, frames };
}

function renderDownlifter(cue, rate, rng) {
  const frames = Math.round(cue.dur * rate);
  const L = new Float32Array(frames), R = new Float32Array(frames);
  for (let i = 0; i < frames; i++) {
    const p = i / frames;
    const t = i / rate;
    const f = 900 * Math.pow(0.09, p);
    const env = (1 - p) ** 1.4 * Math.min(1, t * 90);
    L[i] = Math.sin(TAU * f * t) * env * 0.4 + (rng() * 2 - 1) * env * 0.1;
    R[i] = Math.sin(TAU * f * 1.01 * t) * env * 0.4 + (rng() * 2 - 1) * env * 0.1;
  }
  return { L, R, frames };
}

function renderBraam(cue, rate, rng) {
  const frames = Math.round(cue.dur * rate);
  const L = new Float32Array(frames), R = new Float32Array(frames);
  const root = 58 * (cue.pitch ?? 1);
  const parts = [1, 1.0045, 0.9958, 2.001, 3.002, 4.006];
  const gains = [0.5, 0.42, 0.4, 0.18, 0.09, 0.05];
  const growl = new OnePole(300, rate);
  for (let i = 0; i < frames; i++) {
    const t = i / rate;
    const attack = Math.min(1, t / 0.16);
    const release = t > cue.dur * 0.6 ? Math.exp(-(t - cue.dur * 0.6) * 2.4) : 1;
    const env = attack * release;
    let s = 0;
    for (let k = 0; k < parts.length; k++) s += Math.sin(TAU * root * parts[k] * t + 0.3 * k) * gains[k];
    s = Math.tanh(s * 1.3) * env * 0.55;
    const g = growl.lp(rng() * 2 - 1) * env * 0.09;
    L[i] = s + g; R[i] = s * 0.98 + g * 0.92;
  }
  return { L, R, frames };
}

function renderGlassShatter(cue, rate, rng) {
  const frames = Math.round(cue.dur * rate);
  const L = new Float32Array(frames), R = new Float32Array(frames);
  const modes = [];
  for (let m = 0; m < 11; m++) {
    modes.push({
      f: 1700 + rng() * 3600,
      decay: 4 + rng() * 9,
      at: rng() * 0.07,
      g: 0.1 + rng() * 0.22,
      pan: rng() * 1.6 - 0.8,
    });
  }
  const burstHp = new OnePole(3000, rate);
  for (let i = 0; i < frames; i++) {
    const t = i / rate;
    const burst = burstHp.hp(rng() * 2 - 1) * percussiveEnv(t, 0.001, 11) * 0.55;
    let l = burst, r = burst * 0.9;
    for (const mo of modes) {
      const a = t - mo.at;
      if (a < 0) continue;
      const s = Math.sin(TAU * mo.f * a) * Math.exp(-a * mo.decay) * mo.g;
      l += s * (1 - Math.max(0, mo.pan)) * 0.5 + s * 0.5;
      r += s * (1 + Math.min(0, mo.pan)) * 0.5 + s * 0.5;
    }
    L[i] = l; R[i] = r;
  }
  return { L, R, frames };
}

function renderGlassTick(cue, rate, rng) {
  const frames = Math.round(cue.dur * rate);
  const L = new Float32Array(frames), R = new Float32Array(frames);
  const f = 2100 * (cue.pitch ?? 1);
  for (let i = 0; i < frames; i++) {
    const t = i / rate;
    const env = percussiveEnv(t, 0.0008, 26);
    L[i] = (Math.sin(TAU * f * t) * 0.6 + Math.sin(TAU * f * 2.41 * t) * 0.25) * env;
    R[i] = (Math.sin(TAU * f * 1.003 * t) * 0.6 + Math.sin(TAU * f * 2.39 * t) * 0.25) * env;
  }
  return { L, R, frames };
}

function renderTick(cue, rate, rng) {
  const frames = Math.round(cue.dur * rate);
  const L = new Float32Array(frames), R = new Float32Array(frames);
  const hp = new OnePole(1600, rate);
  for (let i = 0; i < frames; i++) {
    const t = i / rate;
    const click = hp.hp(rng() * 2 - 1) * percussiveEnv(t, 0.0006, 34) * 0.5;
    const ping = Math.sin(TAU * 4200 * t) * percussiveEnv(t, 0.0004, 60) * 0.12;
    L[i] = click + ping; R[i] = click * 0.95 + ping;
  }
  return { L, R, frames };
}

function renderClick(cue, rate, rng) {
  const frames = Math.round(cue.dur * rate);
  const L = new Float32Array(frames), R = new Float32Array(frames);
  for (let i = 0; i < frames; i++) {
    const t = i / rate;
    const env = percussiveEnv(t, 0.0008, 40);
    const s = Math.sin(TAU * 1900 * t) * env * 0.5 + (rng() * 2 - 1) * env * 0.18;
    L[i] = s; R[i] = s * 0.97;
  }
  return { L, R, frames };
}

function renderSnap(cue, rate, rng) {
  const frames = Math.round(cue.dur * rate);
  const L = new Float32Array(frames), R = new Float32Array(frames);
  const bp = new OnePole(3000, rate);
  const bpLow = new OnePole(900, rate);
  for (let i = 0; i < frames; i++) {
    const t = i / rate;
    const x = rng() * 2 - 1;
    const n = bp.lp(x) - bpLow.lp(x); // true bandpass: same noise through both filters
    const a = percussiveEnv(t, 0.0006, 30) * 0.7;
    const b = percussiveEnv(t - 0.014, 0.0006, 26) * 0.45;
    L[i] = n * (a + b); R[i] = n * (a + b) * 0.96;
  }
  return { L, R, frames };
}

function renderSplash(cue, rate, rng) {
  const frames = Math.round(cue.dur * rate);
  const L = new Float32Array(frames), R = new Float32Array(frames);
  const lp = new OnePole(5200, rate);
  const bodyLp = new OnePole(700, rate);
  const bubbles = [];
  for (let b = 0; b < 9; b++) {
    bubbles.push({ at: 0.05 + rng() * 0.55, f0: 260 + rng() * 420, f1: 700 + rng() * 900, g: 0.06 + rng() * 0.1 });
  }
  for (let i = 0; i < frames; i++) {
    const t = i / rate;
    const burst = lp.lp(rng() * 2 - 1) * percussiveEnv(t, 0.004, 7) * 0.85;
    const wash = bodyLp.lp(rng() * 2 - 1) * Math.exp(-t * 4.5) * 0.4;
    let bl = 0, br = 0;
    for (const bu of bubbles) {
      const a = t - bu.at;
      if (a < 0 || a > 0.09) continue;
      const f = bu.f0 + (bu.f1 - bu.f0) * (a / 0.09);
      const s = Math.sin(TAU * f * a) * Math.exp(-a * 30) * bu.g;
      bl += s; br += s * 0.94;
    }
    L[i] = burst + wash + bl; R[i] = burst * 0.94 + wash * 0.96 + br;
  }
  return { L, R, frames };
}

function renderBubble(cue, rate, rng) {
  const frames = Math.round(cue.dur * rate);
  const L = new Float32Array(frames), R = new Float32Array(frames);
  const f0 = 300 * (cue.pitch ?? 1);
  for (let i = 0; i < frames; i++) {
    const p = i / frames;
    const f = f0 + 620 * p;
    const env = Math.sin(Math.PI * p) ** 1.4;
    const wob = 1 + 0.06 * Math.sin(TAU * 31 * p * cue.dur);
    const s = Math.sin(TAU * f * wob * (i / rate)) * env * 0.7;
    L[i] = s; R[i] = s * 0.95;
  }
  return { L, R, frames };
}

function renderDrip(cue, rate, rng) {
  const frames = Math.round(cue.dur * rate);
  const L = new Float32Array(frames), R = new Float32Array(frames);
  for (let i = 0; i < frames; i++) {
    const p = i / frames;
    const f = 1300 - 850 * p;
    const env = percussiveEnv(i / rate, 0.002, 16);
    L[i] = Math.sin(TAU * f * (i / rate)) * env * 0.7;
    R[i] = L[i] * 0.96;
  }
  return { L, R, frames };
}

function renderFriction(cue, rate, rng) {
  const frames = Math.round(cue.dur * rate);
  const L = new Float32Array(frames), R = new Float32Array(frames);
  const bpHigh = new OnePole(1500, rate), bpLow = new OnePole(380, rate);
  const bpHigh2 = new OnePole(1500, rate), bpLow2 = new OnePole(380, rate);
  for (let i = 0; i < frames; i++) {
    const p = i / frames;
    const grain = 34 + 26 * Math.sin(TAU * 2.2 * p);
    const am = 0.55 + 0.45 * Math.sin(TAU * grain * (i / rate));
    const env = Math.sin(Math.PI * p) ** 0.8;
    const xl = rng() * 2 - 1;
    const xr = rng() * 2 - 1;
    L[i] = (bpHigh.lp(xl) - bpLow.lp(xl)) * am * env * 0.9;
    R[i] = (bpHigh2.lp(xr) - bpLow2.lp(xr)) * am * env * 0.9;
  }
  return { L, R, frames };
}

function renderElectric(cue, rate, rng) {
  const frames = Math.round(cue.dur * rate);
  const L = new Float32Array(frames), R = new Float32Array(frames);
  const hp = new OnePole(2200, rate);
  for (let i = 0; i < frames; i++) {
    const t = i / rate;
    const jitter = 0.7 + 0.3 * (rng() > 0.82 ? rng() : 1);
    const hum = (Math.sin(TAU * 50 * t) * 0.5 + Math.sin(TAU * 150 * t) * 0.28 + Math.sin(TAU * 250 * t) * 0.16) * jitter;
    const buzz = hp.hp(rng() * 2 - 1) * 0.14 * jitter;
    const env = Math.min(1, t * 140) * Math.min(1, (cue.dur - t) * 140);
    L[i] = (hum + buzz) * env * 0.5; R[i] = (hum + buzz) * env * 0.5;
  }
  return { L, R, frames };
}

function renderServo(cue, rate, rng) {
  const frames = Math.round(cue.dur * rate);
  const L = new Float32Array(frames), R = new Float32Array(frames);
  const steps = [0, 0.2, 0.45, 0.62, 0.85, 1].map((p) => ({ p, f: 180 + rng() * 720 }));
  for (let i = 0; i < frames; i++) {
    const p = i / frames;
    let f = steps[0].f;
    for (let s = 0; s < steps.length - 1; s++) {
      if (p >= steps[s].p && p <= steps[s + 1].p) {
        const local = (p - steps[s].p) / (steps[s + 1].p - steps[s].p);
        f = steps[s].f + (steps[s + 1].f - steps[s].f) * local;
      }
    }
    const env = Math.sin(Math.PI * p) ** 0.6;
    const s = Math.tanh(Math.sin(TAU * f * (i / rate)) * 2.2) * env * 0.4;
    L[i] = s; R[i] = s * 0.97;
  }
  return { L, R, frames };
}

function renderHeartbeat(cue, rate, rng) {
  const frames = Math.round(cue.dur * rate);
  const L = new Float32Array(frames), R = new Float32Array(frames);
  const lubF = 54, dubF = 48;
  const body = new OnePole(160, rate);
  for (let i = 0; i < frames; i++) {
    const t = i / rate;
    const lub = Math.sin(TAU * lubF * t) * percussiveEnv(t, 0.012, 8.5);
    const dub = Math.sin(TAU * dubF * t) * percussiveEnv(t - 0.3, 0.012, 9.5) * 0.72;
    const s = body.lp(lub + dub);
    L[i] = s * 0.95; R[i] = s * 0.9;
  }
  return { L, R, frames };
}

function renderTensionPulse(cue, rate, rng) {
  const frames = Math.round(cue.dur * rate);
  const L = new Float32Array(frames), R = new Float32Array(frames);
  for (let i = 0; i < frames; i++) {
    const t = i / rate;
    const swell = Math.min(1, t / (cue.dur * 0.5)) * (0.7 + 0.3 * Math.sin(TAU * 8 * t));
    const pulse = Math.sin(TAU * 45 * t) * (0.5 + 0.5 * Math.sin(TAU * 1.9 * t) ** 2);
    const s = Math.tanh(pulse * swell * 1.4) * 0.5;
    L[i] = s; R[i] = s * 0.98;
  }
  return { L, R, frames };
}

function renderShimmer(cue, rate, rng) {
  const frames = Math.round(cue.dur * rate);
  const L = new Float32Array(frames), R = new Float32Array(frames);
  const partials = [];
  for (let k = 0; k < 6; k++) partials.push({ f: 2800 + rng() * 6200, g: 0.12 / (k + 1), wob: 3 + rng() * 5 });
  for (let i = 0; i < frames; i++) {
    const t = i / rate;
    const env = Math.sin(Math.PI * Math.min(1, t / cue.dur)) ** 1.2;
    let sl = 0, sr = 0;
    for (const pa of partials) {
      sl += Math.sin(TAU * pa.f * t) * pa.g * (1 + 0.25 * Math.sin(TAU * pa.wob * t));
      sr += Math.sin(TAU * pa.f * 1.007 * t) * pa.g * (1 + 0.25 * Math.sin(TAU * pa.wob * 1.1 * t));
    }
    L[i] = sl * env; R[i] = sr * env;
  }
  return { L, R, frames };
}

function renderSweep(cue, rate, rng, dir) {
  const frames = Math.round(cue.dur * rate);
  const L = new Float32Array(frames), R = new Float32Array(frames);
  for (let i = 0; i < frames; i++) {
    const p = i / frames;
    const center = dir > 0 ? 200 + 3200 * p : 3400 - 3200 * p;
    const bpHigh = new OnePole(center * 1.6, rate);
    const bpLow = new OnePole(center * 0.4, rate);
    const bpHigh2 = new OnePole(center * 1.6, rate);
    const bpLow2 = new OnePole(center * 0.4, rate);
    const env = Math.sin(Math.PI * p) ** 1.1;
    L[i] = (bpHigh.lp(rng() * 2 - 1) - bpLow.lp(rng() * 2 - 1)) * env * 0.8;
    R[i] = (bpHigh2.lp(rng() * 2 - 1) - bpLow2.lp(rng() * 2 - 1)) * env * 0.8;
  }
  return { L, R, frames };
}

function renderBoomLow(cue, rate, rng) {
  const frames = Math.round(cue.dur * rate);
  const L = new Float32Array(frames), R = new Float32Array(frames);
  const rumble = new OnePole(220, rate);
  const deep = new OnePole(90, rate);
  for (let i = 0; i < frames; i++) {
    const t = i / rate;
    const env = Math.min(1, t * 40) * Math.exp(-t * 1.9);
    const s = Math.sin(TAU * 44 * t) * env * 0.6 + rumble.lp(rng() * 2 - 1) * env * 0.5 + deep.lp(Math.sin(TAU * 30 * t)) * env * 0.4;
    L[i] = s; R[i] = s * 0.97;
  }
  return { L, R, frames };
}

function renderStinger(cue, rate, rng) {
  const frames = Math.round(cue.dur * rate);
  const L = new Float32Array(frames), R = new Float32Array(frames);
  const f0 = 950 * (cue.pitch ?? 1);
  const hp = new OnePole(3200, rate);
  for (let i = 0; i < frames; i++) {
    const t = i / rate;
    const f = f0 * (1 - 0.06 * (t / cue.dur));
    const env = percussiveEnv(t, 0.004, 6.5);
    const saw = Math.tanh(Math.sin(TAU * f * t) * 2.6 + Math.sin(TAU * f * 2.02 * t) * 1.1) * env * 0.45;
    const air = hp.hp(rng() * 2 - 1) * env * 0.12;
    L[i] = saw + air; R[i] = saw * 0.97 + air * 0.94;
  }
  return { L, R, frames };
}

function renderSilenceWindow(cue, rate) {
  const frames = Math.round(cue.dur * rate);
  return { L: new Float32Array(frames), R: new Float32Array(frames), frames };
}

const RENDERERS = {
  'impact-hard': renderImpactHard,
  'impact-soft': renderImpactSoft,
  'sub-drop': renderSubDrop,
  whoosh: renderWhoosh,
  riser: renderRiser,
  downlifter: renderDownlifter,
  braam: renderBraam,
  'glass-shatter': renderGlassShatter,
  'glass-tick': renderGlassTick,
  tick: renderTick,
  click: renderClick,
  snap: renderSnap,
  splash: renderSplash,
  bubble: renderBubble,
  drip: renderDrip,
  friction: renderFriction,
  electric: renderElectric,
  servo: renderServo,
  heartbeat: renderHeartbeat,
  'tension-pulse': renderTensionPulse,
  shimmer: renderShimmer,
  'sweep-up': (c, r, n) => renderSweep(c, r, n, 1),
  'sweep-down': (c, r, n) => renderSweep(c, r, n, -1),
  'boom-low': renderBoomLow,
  stinger: renderStinger,
  silence: renderSilenceWindow,
};

// ---------------------------------------------------------------------------
// Cue placement with pan automation, distance model, and Haas width.
// ---------------------------------------------------------------------------

function panAt(path, base, p) {
  switch (path) {
    case 'l2r': return clamp(-1 + 2 * p, -1, 1);
    case 'r2l': return clamp(1 - 2 * p, -1, 1);
    case 'orbit': return Math.sin(p * TAU);
    default: return clamp(base ?? 0, -1, 1);
  }
}

export function renderCue(cue, { rate = 48000, seed = 7 } = {}) {
  const type = CUE_LIBRARY[cue.type] ? cue.type : 'silence';
  const defaults = CUE_LIBRARY[type] ?? {};
  const resolved = {
    ...defaults,
    ...cue,
    dur: cue.dur ?? defaults.dur ?? 0.5,
    gainDb: cue.gainDb ?? defaults.gainDb ?? -12,
    pan: cue.pan ?? 0,
    panPath: cue.panPath ?? defaults.defaultPanPath ?? 'static',
    pitch: cue.pitch ?? 1,
    distance: clamp(cue.distance ?? 0, 0, 1),
    width: clamp(cue.width ?? 0, 0, 1),
  };
  const rng = mulberry32(((seed ^ (cue.at * 977 + resolved.dur * 131)) >>> 0) || 1);
  const { L, R, frames } = RENDERERS[type](resolved, rate, rng);
  const gain = dbToGain(resolved.gainDb) * (1 / (1 + 3.5 * resolved.distance));
  const distLp = resolved.distance > 0 ? new OnePole(400 + 15600 * Math.pow(1 - resolved.distance, 1.6), rate) : null;
  const haas = Math.round(resolved.width * 0.0012 * rate);
  for (let i = 0; i < frames; i++) {
    const p = frames > 1 ? i / (frames - 1) : 0;
    const pan = panAt(resolved.panPath, resolved.pan, p);
    const theta = (pan + 1) * Math.PI / 4;
    const gl = Math.cos(theta), gr = Math.sin(theta);
    let l = L[i], r = R[i];
    if (distLp) { l = distLp.lp(l); r = distLp.lp(r); }
    if (haas > 0 && i >= haas) r = 0.62 * r + 0.38 * R[i - haas];
    L[i] = l * gain * gl * 1.35;
    R[i] = r * gain * gr * 1.35;
  }
  return { L, R, frames, cue: resolved };
}

// ---------------------------------------------------------------------------
// Beds, ducking, mixing, mastering.
// ---------------------------------------------------------------------------

export function renderSfxBed(cues, { durationSec, rate = 48000, seed = 7 } = {}) {
  const frames = Math.round(durationSec * rate);
  const L = new Float32Array(frames), R = new Float32Array(frames);
  const env = new Float32Array(frames);
  const silenceWindows = [];
  for (const cue of cues) {
    if (cue.type === 'silence') {
      silenceWindows.push({ at: cue.at, dur: cue.dur ?? 0.18 });
      continue;
    }
    const { L: cl, R: cr, frames: cf } = renderCue(cue, { rate, seed });
    const start = Math.round(cue.at * rate);
    for (let i = 0; i < cf; i++) {
      const idx = start + i;
      if (idx < 0 || idx >= frames) continue;
      L[idx] += cl[i]; R[idx] += cr[i];
      const mag = Math.max(Math.abs(cl[i]), Math.abs(cr[i]));
      if (mag > env[idx]) env[idx] = mag;
    }
  }
  // Smooth envelope: instant attack, ~90 ms release.
  const relCoef = 1 - Math.exp(-1 / (0.09 * rate));
  let e = 0;
  for (let i = 0; i < frames; i++) {
    e = env[i] > e ? env[i] : e + relCoef * (env[i] - e);
    env[i] = e;
  }
  return { L, R, env, silenceWindows, frames };
}

const MUSIC_BEDS = {
  tension:   { chord: [55, 82.41, 110, 164.81], wobble: 0.22, texture: 'pulse' },
  wonder:    { chord: [65.41, 98, 130.81, 196], wobble: 0.35, texture: 'shimmerPad' },
  mechanical:{ chord: [49, 73.42, 98, 146.83], wobble: 0.12, texture: 'tickGrid' },
  emotional: { chord: [43.65, 65.41, 87.31, 130.81], wobble: 0.28, texture: 'pluck' },
  nature:    { chord: [58.27, 87.31, 116.54, 174.61], wobble: 0.4, texture: 'air' },
};

export function renderMusicBed(style, durationSec, { rate = 48000, seed = 11, gainDb = -16 } = {}) {
  const bed = MUSIC_BEDS[style] ?? MUSIC_BEDS.tension;
  const frames = Math.round(durationSec * rate);
  const L = new Float32Array(frames), R = new Float32Array(frames);
  const rng = mulberry32(seed);
  const gain = dbToGain(gainDb);
  let tickPhase = 0;
  const tickEvery = Math.round(rate * 1.0); // 1.0 s micro-dopamine grid
  for (let i = 0; i < frames; i++) {
    const t = i / rate;
    const fade = Math.min(1, t / 0.8, (durationSec - t) / 0.9);
    const swell = 0.72 + bed.wobble * Math.sin(TAU * 0.18 * t + bed.wobble);
    let s = 0;
    for (let k = 0; k < bed.chord.length; k++) {
      const detune = 1 + 0.0016 * Math.sin(TAU * 0.11 * t + k);
      s += Math.sin(TAU * bed.chord[k] * detune * t + 0.4 * k) * (0.3 / (k + 1.6));
    }
    s = Math.tanh(s * 1.4) * swell;
    let textureL = 0, textureR = 0;
    if (bed.texture === 'pulse') textureL = textureR = Math.sin(TAU * 1.9 * t) ** 8 * 0.12;
    if (bed.texture === 'shimmerPad') { textureL = Math.sin(TAU * 1174 * t) * 0.03 * swell; textureR = Math.sin(TAU * 1181 * t) * 0.03 * swell; }
    if (bed.texture === 'tickGrid') {
      tickPhase++;
      if (tickPhase % tickEvery < 120) { textureL = textureR = (rng() * 2 - 1) * 0.16; }
    }
    if (bed.texture === 'pluck') {
      const period = rate * 1.5;
      const ph = i % period;
      if (ph < 60) { textureL = textureR = Math.sin(TAU * bed.chord[2] * t) * Math.exp(-ph / 2200) * 0.5; }
    }
    if (bed.texture === 'air') { textureL = (rng() * 2 - 1) * 0.05; textureR = (rng() * 2 - 1) * 0.05; }
    L[i] = (s + textureL) * gain * fade;
    R[i] = (s * 0.96 + textureR) * gain * fade;
  }
  return { L, R, frames };
}

export function applySidechainDuck(music, sfxEnv, { rate = 48000, lookaheadMs = 55, maxDuckDb = -15, threshold = 0.05, releaseMs = 320 } = {}) {
  const { L, R, frames } = music;
  const look = Math.round((lookaheadMs / 1000) * rate);
  const relCoef = 1 - Math.exp(-1 / ((releaseMs / 1000) * rate));
  const duckFloor = dbToGain(maxDuckDb);
  let g = 1;
  for (let i = 0; i < frames; i++) {
    const src = i + look < frames ? sfxEnv[i + look] : 0;
    const targetGain = src > threshold ? Math.max(duckFloor, src * 0.02) : 1;
    g = targetGain < g ? targetGain : g + relCoef * (targetGain - g);
    L[i] *= g; R[i] *= g;
  }
  return music;
}

function applyVacuum(L, R, rate, windows) {
  for (const w of windows) {
    const start = Math.max(0, Math.round(w.at * rate));
    const end = Math.min(L.length - 1, Math.round((w.at + w.dur) * rate));
    const edge = Math.max(1, Math.round(0.006 * rate));
    for (let i = start; i <= end; i++) {
      const into = i - start, out = end - i;
      const ramp = Math.min(1, into / edge, out / edge);
      // Duck to the Villeneuve abyss (<= -100 dBFS perceived): silent in the middle,
      // cubic-edged so the boundary is click-free and continuous with the outside.
      const gg = 1 - Math.pow(ramp, 3);
      L[i] *= gg; R[i] *= gg;
    }
  }
}

export function mixProject({ durationSec, rate = 48000, seed = 7, cues, musicStyle, vo, normalizeDbfs = -14.2, musicGainDb = -16 }) {
  const sfx = renderSfxBed(cues, { durationSec, rate, seed });
  const sfxL = sfx.L, sfxR = sfx.R;
  let musicL = null, musicR = null;
  if (musicStyle) {
    const bed = renderMusicBed(musicStyle, durationSec, { rate, seed: seed + 41, gainDb: musicGainDb });
    applySidechainDuck(bed, sfx.env, { rate });
    musicL = bed.L; musicR = bed.R;
  }
  const frames = sfx.frames;
  const L = new Float32Array(frames), R = new Float32Array(frames);
  for (let i = 0; i < frames; i++) {
    L[i] = sfxL[i] + (musicL ? musicL[i] : 0) + (vo ? (i < vo.length ? vo[i] : 0) : 0);
    R[i] = sfxR[i] + (musicR ? musicR[i] : 0) + (vo ? (i < vo.length ? vo[i] : 0) : 0);
  }
  applyVacuum(L, R, rate, sfx.silenceWindows);
  // Master: gentle 3:1 soft-knee bus glue (crest-factor control), soft clip,
  // loudness normalize (RMS-approx of the gated LUFS target), true-peak guard.
  const knee = 0.25;
  const compress = (x) => (Math.abs(x) > knee ? Math.sign(x) * (knee + (Math.abs(x) - knee) / 3) : x);
  let peak = 0, sum = 0;
  for (let i = 0; i < frames; i++) {
    L[i] = Math.tanh(compress(L[i])); R[i] = Math.tanh(compress(R[i]));
    peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
    sum += L[i] * L[i] + R[i] * R[i];
  }
  const rmsDb = gainToDb(Math.sqrt(sum / (2 * frames)));
  const scale = Math.min(dbToGain(normalizeDbfs - rmsDb), 0.89 / Math.max(peak, 1e-6));
  for (let i = 0; i < frames; i++) { L[i] *= scale; R[i] *= scale; }
  let outPeak = 0;
  for (let i = 0; i < frames; i++) outPeak = Math.max(outPeak, Math.abs(L[i]), Math.abs(R[i]));
  return {
    L, R, frames,
    stats: { rmsDbBefore: rmsDb, appliedGainDb: gainToDb(scale), peakDb: gainToDb(outPeak), silenceWindows: sfx.silenceWindows.length },
  };
}

export function writeWav(L, R, rate = 48000) {
  const frames = L.length;
  const wav = Buffer.alloc(44 + frames * 4);
  wav.write('RIFF', 0); wav.writeUInt32LE(wav.length - 8, 4); wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(2, 22);
  wav.writeUInt32LE(rate, 24); wav.writeUInt32LE(rate * 4, 28); wav.writeUInt16LE(4, 32); wav.writeUInt16LE(16, 34);
  wav.write('data', 36); wav.writeUInt32LE(frames * 4, 40);
  for (let i = 0; i < frames; i++) {
    wav.writeInt16LE(Math.round(clamp(L[i], -1, 1) * 32767), 44 + i * 4);
    wav.writeInt16LE(Math.round(clamp(R[i], -1, 1) * 32767), 46 + i * 4);
  }
  return wav;
}
