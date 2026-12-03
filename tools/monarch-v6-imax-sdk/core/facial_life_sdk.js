/**
 * FACIAL LIFE — procedural face motion for a talking hero, in-engine and headless-safe.
 * (`tools/monarch-v6-imax-sdk/core/facial_life_sdk.js`)
 *
 * WHY THIS EXISTS. Every V13/V15 doctrine file told agents to drive "blinks via
 * `evaluateBlinkCurve(...)` at 3-6 s irregular intervals" — and that function was never
 * written. Nothing in this repository contained the words `viseme`, `blendshape` or
 * `morphTarget` either, which is why our elders keep delivering 79-word voice-overs with a
 * sealed mouth. A static face is the single loudest "this is CGI" tell left in our frames,
 * and it is one no NSS metric can forgive.
 *
 * This module fixes both: pure functions, zero THREE/DOM dependency, so the same code runs
 * in the page (per-frame, real time) and in `node --test` (deterministic QA). No network,
 * no model weights, no GPU — the whole point is that the film stays 100 % real-time
 * rendered: the mouth is *solved from our own script text*, not generated.
 *
 * The pipeline (three steps, each independently testable):
 *
 *   1. `phonemesFromRomanUrdu(text)`  grapheme -> phoneme tokens for the Roman-Urdu
 *      orthography our scripts are written in (kh/gh/sh/ch/ph/dh/th/q/zh digraphs, long
 *      vowels, the short Urdu `zevar` e). Deterministic; unknown characters degrade to a
 *      neutral vowel instead of throwing, because a lyric or a name must never crash a render.
 *   2. `visemesFromPhonemes(...)`      phonemes -> timed mouth shapes with coarticulation
 *      (real speech overlaps: the lips start the next vowel while the tongue is still on /t/).
 *   3. `arkitWeightsFromViseme(...)`    viseme -> named ARKit blendshape weights, i.e. the
 *      55-channel contract every modern face rig (Apple ARKit 52 + eyes, NVIDIA
 *      Audio2Face-3D, `wawa-dev/talking-avatar`) speaks. Bake offline with Audio2Face, or
 *      generate here in-engine — the shape dictionary is the same, so the two paths mix.
 *
 * `evaluateBlinkCurve(t, opts)` is the function the doctrine kept promising: seeded,
 * irregular 3-6 s blink schedule, asymmetric 90 ms close / 150 ms open, occasional double
 * blinks, a brow lift on the stressed syllable, and lid lag so a fast head turn is never
 * perfectly synchronised with the eyelids.
 *
 * Reference for the shape->weight values: the Rhythm & Bars / Oculus viseme sets, the
 * Audio2Face-3D ARKit mapping, and the empirical "closure is darker and shorter than the
 * vowel" rule from speech cinematography (a visible bilabial closure reads more real than a
 * wide-open mouth, and 3 frames at 30 fps is what a /b/ actually costs).
 */

/** Canonical ARKit face-blendshape names (Apple's 52 + eye/brow extras we drive). */
export const ARKIT_CHANNELS = Object.freeze([
  'browDownLeft', 'browDownRight', 'browInnerUp', 'browOuterUpLeft', 'browOuterUpRight',
  'cheekPuff', 'cheekSquintLeft', 'cheekSquintRight', 'eyeBlinkLeft', 'eyeBlinkRight',
  'eyeLookDownLeft', 'eyeLookDownRight', 'eyeLookInLeft', 'eyeLookInRight',
  'eyeLookOutLeft', 'eyeLookOutRight', 'eyeLookUpLeft', 'eyeLookUpRight', 'eyeSquintLeft',
  'eyeSquintRight', 'eyeWideLeft', 'eyeWideRight', 'jawForward', 'jawLeft', 'jawOpen',
  'jawRight', 'mouthClose', 'mouthDimpleLeft', 'mouthDimpleRight', 'mouthFrownLeft',
  'mouthFrownRight', 'mouthFunnel', 'mouthLeft', 'mouthLowerDownLeft', 'mouthLowerDownRight',
  'mouthPressLeft', 'mouthPressRight', 'mouthPucker', 'mouthRight', 'mouthRollLower',
  'mouthRollUpper', 'mouthShrugLower', 'mouthShrugUpperLeft', 'mouthShrugUpperRight',
  'mouthSmileLeft', 'mouthSmileRight', 'mouthStretchLeft', 'mouthStretchRight',
  'mouthUpperUpLeft', 'mouthUpperUpRight', 'noseSneerLeft', 'noseSneerRight',
  'tongueOut',
]);

/** The ten mouth shapes we solve for. Everything on screen is a blend of these. */
export const VISEME_SHAPES = Object.freeze([
  'REST', 'MB', 'FV', 'TOOTH', 'TONGUE', 'KK', 'OO', 'EE', 'AH', 'EH',
]);

// phoneme -> [viseme shape, nominal length in frames @30fps, openness 0..1]
const PHONEME_TABLE = {
  p: ['MB', 3, 0.10], b: ['MB', 3, 0.12], m: ['MB', 4, 0.08],
  f: ['FV', 5, 0.18], v: ['FV', 5, 0.20],
  t: ['TONGUE', 3, 0.22], d: ['TONGUE', 3, 0.24], n: ['TONGUE', 4, 0.18],
  l: ['TONGUE', 4, 0.26], r: ['TONGUE', 4, 0.24],
  k: ['KK', 3, 0.20], g: ['KK', 3, 0.22], q: ['KK', 4, 0.16], h: ['KK', 4, 0.30],
  'kh': ['KK', 5, 0.34], 'gh': ['KK', 5, 0.36],
  s: ['TOOTH', 5, 0.30], z: ['TOOTH', 5, 0.32], c: ['TOOTH', 4, 0.30],
  sh: ['TOOTH', 5, 0.28], ch: ['TOOTH', 4, 0.30], j: ['TOOTH', 4, 0.34], 'zh': ['TOOTH', 5, 0.30],
  th: ['TOOTH', 4, 0.34], 'dh': ['TOOTH', 4, 0.34],
  w: ['OO', 4, 0.30], y: ['EE', 4, 0.34],
  u: ['OO', 5, 0.42], 'uu': ['OO', 8, 0.48], o: ['OO', 6, 0.58], 'oh': ['OO', 7, 0.62],
  i: ['EE', 5, 0.52], 'ii': ['EE', 7, 0.58], e: ['EH', 5, 0.66],
  a: ['AH', 6, 0.80], 'aa': ['AH', 9, 0.92], 'ai': ['AH', 8, 0.86], 'au': ['AH', 8, 0.78],
};

// Longest digraphs must be matched before their single-letter prefixes.
const ONSETS = Object.keys(PHONEME_TABLE).sort((a, b) => b.length - a.length);

/**
 * Roman-Urdu text -> phoneme tokens. Apostrophes/emphasis marks are dropped, digits and
 * punctuation become pauses. Unknown letters map to a neutral schwa rather than failing:
 * an unreadable token should look like a swallowed syllable, never like a broken rig.
 */
export function phonemesFromRomanUrdu(text = '') {
  const clean = String(text).toLowerCase().replace(/['\u2019`\u0601]/g, '');
  const tokens = [];
  let i = 0;
  while (i < clean.length) {
    const ch = clean[i];
    if (!/[a-z]/.test(ch)) {                       // punctuation / space / digit = breath
      if (tokens.length && tokens[tokens.length - 1] !== '#') tokens.push('#');
      i += 1;
      continue;
    }
    const two = clean.slice(i, i + 2);
    if (PHONEME_TABLE[two]) { tokens.push(two); i += 2; continue; }
    if (PHONEME_TABLE[ch]) { tokens.push(ch); i += 1; continue; }
    tokens.push('a');                               // unknown glyph -> schwa, keep the rhythm
    i += 1;
  }
  while (tokens.length && tokens[tokens.length - 1] === '#') tokens.pop();
  return tokens;
}

/**
 * Phonemes -> timed visemes with coarticulation.
 *
 * `fps` scales the nominal frame lengths; `leadFrames` shifts each shape earlier than its
 * acoustic event (lips precede sound by ~1-2 frames — the single most convincing cheap
 * trick in dialogue animation); `blend` spreads a neighbour's influence into a frame so no
 * mouth ever snaps between two extremes.
 *
 * Returns one entry per frame: { frame, t, shape, weights (per-shape 0..1), open }.
 */
export function visemesFromPhonemes(phonemes = [], opts = {}) {
  const { fps = 30, leadFrames = 2, blend = 0.30, minHold = 2 } = opts;
  const unit = fps / 30;
  const events = [];
  let f = Math.round(leadFrames);
  for (const ph of phonemes) {
    if (ph === '#') { f += Math.round(4 * unit); continue; }
    const [shape, len, open] = PHONEME_TABLE[ph] || PHONEME_TABLE.a;
    const hold = Math.max(minHold, Math.round(len * unit));
    events.push({ shape, open, start: f, end: f + hold });
    f += hold;
  }
  const frames = [];
  if (!events.length) return { frames, durationFrames: 0, events };
  const last = events[events.length - 1];
  const total = last.end + 3;
  // Each event is a raised activation: 1 frame of attack (the lips are already moving when
  // the sound starts) and 2 frames of release (the shape relaxes into its neighbour). A
  // frame outside every kernel is REST, which is what stops the mouth "teleporting" to the
  // first consonant. Coarticulation falls out of the overlap for free.
  const ATk = 1, REL = 2;
  for (let k = 0; k < total; k += 1) {
    const weights = { REST: 1 };
    for (const s of VISEME_SHAPES) weights[s] = 0;
    let best = null, bestAct = 0;
    for (let i = 0; i < events.length; i += 1) {
      const e = events[i];
      if (k < e.start - ATk || k > e.end + REL) continue;
      const a = Math.min(1, (k - (e.start - ATk)) / ATk);
      const r = Math.min(1, (e.end + REL - k) / REL);
      const act = clamp01(Math.min(a, r));
      if (act <= 0) continue;
      weights[e.shape] = clamp01(Math.max(weights[e.shape], act));
      if (act > bestAct) { bestAct = act; best = { i, e, act }; }
    }
    const rest = 1 - Math.max(...VISEME_SHAPES.map((s) => weights[s]));
    weights.REST = clamp01(Math.max(rest, 0.0));
    frames.push({
      frame: k,
      t: +(k / fps).toFixed(4),
      shape: best && bestAct >= 0.34 ? best.e.shape : 'REST',
      phoneme: best ? phonemeFor(events, best.i, phonemes) : null,
      open: best ? +(best.e.open * best.act).toFixed(4) : 0,
      weights,
    });
  }
  return { frames, durationFrames: total, events };
}

function nearestEvent(events, k) {
  let best = 0, bd = Infinity;
  for (let i = 0; i < events.length; i += 1) {
    const d = Math.abs((events[i].start + events[i].end) / 2 - k);
    if (d < bd) { bd = d; best = i; }
  }
  return best;
}
function phonemeFor(events, idx, phonemes) {
  // events were built in order, skipping pauses; index them the same way
  let seen = -1;
  for (const p of phonemes) {
    if (p === '#') continue;
    seen += 1;
    if (seen === idx) return p;
  }
  return null;
}

/**
 * Viseme shape -> ARKit blendshape weights (0..1), scaled by `intensity`.
 *
 * A speech animator never drives `jawOpen` alone: /i/ is jaw-small + corners wide, /o/ is
 * jaw-medium + lips pucker, /m/ is a press with the jaw nearly shut. These are the
 * combinations that survive a 4x playback on a phone.
 */
export function arkitWeightsFromViseme(shape = 'REST', intensity = 1, open = 0.4) {
  const w = {};
  const set = (k, v) => { if (v > 1e-4) w[k] = +(clamp01(v * intensity)).toFixed(4); };
  switch (shape) {
    case 'MB':
      set('mouthPressLeft', 0.85); set('mouthPressRight', 0.85);
      set('mouthClose', 0.55); set('jawOpen', 0.04);
      break;
    case 'FV':
      set('mouthUpperUpLeft', 0.45); set('mouthUpperUpRight', 0.45);
      set('mouthLowerDownLeft', 0.20); set('mouthLowerDownRight', 0.20);
      set('jawOpen', 0.16);
      break;
    case 'TOOTH':
      set('mouthStretchLeft', 0.42); set('mouthStretchRight', 0.42);
      set('mouthSmileLeft', 0.28); set('mouthSmileRight', 0.28);
      set('mouthUpperUpLeft', 0.30); set('mouthUpperUpRight', 0.30);
      set('mouthLowerDownLeft', 0.34); set('mouthLowerDownRight', 0.34);
      set('jawOpen', 0.24);
      break;
    case 'TONGUE':
      set('jawOpen', 0.28); set('mouthLowerDownLeft', 0.18); set('mouthLowerDownRight', 0.18);
      break;
    case 'KK':
      set('jawOpen', 0.30); set('mouthShrugUpperLeft', 0.22); set('mouthShrugUpperRight', 0.22);
      break;
    case 'OO':
      set('mouthPucker', 0.55 + 0.3 * open); set('mouthFunnel', 0.35 * open);
      set('jawOpen', 0.26 * (0.5 + open)); set('mouthStretchLeft', 0); set('mouthStretchRight', 0);
      break;
    case 'EE':
      set('mouthSmileLeft', 0.48); set('mouthSmileRight', 0.48);
      set('mouthStretchLeft', 0.30); set('mouthStretchRight', 0.30);
      set('jawOpen', 0.14); set('browOuterUpLeft', 0.08); set('browOuterUpRight', 0.08);
      break;
    case 'EH':
      set('jawOpen', 0.34); set('mouthSmileLeft', 0.22); set('mouthSmileRight', 0.22);
      set('mouthLowerDownLeft', 0.26); set('mouthLowerDownRight', 0.26);
      break;
    case 'AH':
      set('jawOpen', 0.52 + 0.42 * open); set('mouthFunnel', 0.22 * open);
      set('mouthLowerDownLeft', 0.40); set('mouthLowerDownRight', 0.40);
      set('mouthUpperUpLeft', 0.18); set('mouthUpperUpRight', 0.18);
      break;
    default:
      set('mouthClose', 0.06); set('jawOpen', 0.02);
  }
  return w;
}

/**
 * Full mouth track: Roman-Urdu line -> per-frame ARKit weight map.
 *
 * `visToArk` is where an actor's personal exaggeration lives: an elder with false teeth
 * opens less and presses harder (intensity 0.75), a young shout opens more. `cheekBias`
 * keeps one side of the mouth slightly stronger, which is what an asymmetric face does —
 * the symmetrical mouth is exactly the "too perfect" tell Fan et al. measured as
 * *reducing* perceived realism.
 */
export function speakLine(text = '', opts = {}) {
  const { fps = 30, intensity = 0.9, asymmetry = 0.12, leadFrames = 2 } = opts;
  const phon = phonemesFromRomanUrdu(text);
  const { frames, durationFrames, events } = visemesFromPhonemes(phon, { fps, leadFrames });
  const out = frames.map((fr, i) => {
    const side = i % 2 ? 1 - asymmetry * 0.5 : 1 + asymmetry * 0.5;
    const ark = arkitWeightsFromViseme(fr.shape, intensity * (fr.shape === 'AH' ? 1 : 0.92), fr.open);
    for (const k of ['mouthSmileLeft', 'mouthStretchLeft', 'mouthUpperUpLeft', 'mouthLowerDownLeft', 'mouthPressLeft', 'mouthShrugUpperLeft']) {
      if (ark[k] != null) ark[k] = +(ark[k] * side).toFixed(4);
    }
    for (const k of ['mouthSmileRight', 'mouthStretchRight', 'mouthUpperUpRight', 'mouthLowerDownRight', 'mouthPressRight', 'mouthShrugUpperRight']) {
      if (ark[k] != null) ark[k] = +(ark[k] * (2 - side)).toFixed(4);
    }
    return { frame: fr.frame, t: fr.t, shape: fr.shape, open: fr.open, arkit: ark };
  });
  return { phonemes: phon, frames: out, durationFrames, eventCount: events.length };
}

// ------------------------------------------------------------------------ eyes / brow

/**
 * Natural blink curve — the function three doctrine files already promise.
 *
 * Human spontaneous blinking: 3-6 s between blinks (never metronomic), ~100-130 ms lid
 * closure, ~150-220 ms to reopen, ~1 in 6 blinks is a double blink, and a blink tends to
 * land at a syntactic boundary (end of a phrase, before a plosive). `t` in seconds.
 *
 * opts: { seed = 1, minInterval = 3.0, maxInterval = 6.0, fps = 30, gazeShiftAt = null,
 *         lidLagFrames = 3, phrasePeaks = [] }
 * Returns { left, right, brow, squint, blinkIndex, nextBlinkIn }.
 */
export function evaluateBlinkCurve(t = 0, opts = {}) {
  const {
    seed = 1, minInterval = 3.0, maxInterval = 6.0, fps = 30,
    gazeShiftAt = null, lidLagFrames = 3, amplitude = 1.0, squintBias = 0.0,
    phrasePeaks = [], phraseWindow = 1.2,
  } = opts;
  const schedule = blinkSchedule(seed, minInterval, maxInterval, phrasePeaks, phraseWindow);
  let idx = 0;
  while (idx < schedule.length && schedule[idx].t + 0.45 < t) idx += 1;
  const ev = schedule[idx];
  let lid = 0;
  let blinkIndex = -1;
  if (ev) {
    const d = t - ev.t;
    if (d >= 0 && d < 0.09) lid = smoothstep(d, 0, 0.09);                 // fast close
    else if (d >= 0.09 && d < 0.15) lid = 1.0;                            // closed hold
    else if (d >= 0.15 && d < 0.37) lid = 1 - smoothstep(d, 0.15, 0.37);  // slow reopen
    if (lid > 0.001) blinkIndex = ev.index;
    if (ev.double && d >= 0.42 && d < 0.72) {
      const d2 = d - 0.42;
      const second = d2 < 0.07 ? smoothstep(d2, 0, 0.07) : 1 - smoothstep(d2, 0.07, 0.30);
      if (second > lid) lid = second;
    }
  }
  // a head turn leads the lids by a couple of frames (lid lag), then the eye catches up
  let saccade = 0;
  if (gazeShiftAt != null) {
    const dt = (t - gazeShiftAt) * fps;
    if (dt >= 0 && dt < lidLagFrames) saccade = 1 - dt / lidLagFrames;
  }
  const brow = clamp01(0.06 + 0.30 * saccade + 0.12 * Math.sin(t * 0.37 + seed));
  return {
    left: +(clamp01(lid * amplitude)).toFixed(4),
    right: +(clamp01(lid * amplitude * (1 - 0.06 * saccade))).toFixed(4),
    brow: +brow.toFixed(4),
    squint: +clamp01(squintBias + 0.10 * saccade).toFixed(4),
    blinkIndex,
    nextBlinkIn: ev ? +(Math.max(0, ev.t - t)).toFixed(3) : null,
  };
}

/** Deterministic, seeded, phrase-aware blink schedule (memoised per key). */
const SCHEDULE_CACHE = new Map();
function blinkSchedule(seed, minInterval, maxInterval, phrasePeaks, phraseWindow = 1.2) {
  const key = `${seed}|${minInterval}|${maxInterval}|${phraseWindow}|${(phrasePeaks || []).join(',')}`;
  if (SCHEDULE_CACHE.has(key)) return SCHEDULE_CACHE.get(key);
  const rnd = mulberry32((seed | 0) * 9301 + 49297);
  const horizon = 600;                       // seconds of coverage, lazily extended by callers
  const out = [];
  let t = 1.2 + rnd() * 2.0;
  let i = 0;
  while (t < horizon) {
    let target = t;
    if (phrasePeaks && phrasePeaks.length) {
      // snap to the nearest phrase boundary within +-0.6 s when one exists
      let best = null, bd = Infinity;
      for (const p of phrasePeaks) {
        const d = Math.abs(p - target);
        if (d < bd) { bd = d; best = p; }
      }
      // blinking on a clause boundary is what actors actually do; only snap when the
      // spontaneous timer is already close, or the schedule turns into a metronome again
      if (best != null && bd <= phraseWindow) target = best;
    }
    out.push({ t: +target.toFixed(3), index: i, double: rnd() < 0.17 });
    i += 1;
    t = target + minInterval + rnd() * (maxInterval - minInterval);
  }
  SCHEDULE_CACHE.set(key, out);
  return out;
}

/** Sample the blink curve as a render-ready keyframe list (one per frame). */
export function blinkTrack(frames, fps = 30, opts = {}) {
  const out = [];
  for (let f = 0; f < frames; f += 1) {
    const b = evaluateBlinkCurve(f / fps, { ...opts, fps });
    out.push({ frame: f, t: +(f / fps).toFixed(4), ...b });
  }
  return out;
}

/**
 * Combine mouth + eyes into the single weight map a renderer can splat onto a rig.
 * Kept tiny on purpose: it is the contract, not another engine.
 */
export function faceWeightsAt(track, blink, { eyeOpenBase = 1.0, browGain = 1.0 } = {}) {
  const w = { ...(track && track.arkit ? track.arkit : {}) };
  const closed = blink ? blink.left : 0;
  w.eyeBlinkLeft = +clamp01(closed).toFixed(4);
  w.eyeBlinkRight = +clamp01(blink ? blink.right : 0).toFixed(4);
  w.eyeWideLeft = +clamp01(eyeOpenBase * (1 - closed) * 0.18).toFixed(4);
  w.eyeWideRight = +clamp01(eyeOpenBase * (1 - closed) * 0.18).toFixed(4);
  w.browInnerUp = +clamp01((blink ? blink.brow : 0) * browGain).toFixed(4);
  if (w.mouthFrownLeft == null) w.mouthFrownLeft = 0.05;
  if (w.mouthFrownRight == null) w.mouthFrownRight = 0.05;
  return w;
}

export function unknownArkitChannels(weights = {}) {
  const known = new Set(ARKIT_CHANNELS);
  return Object.keys(weights).filter((k) => !known.has(k));
}

/**
 * Bake a whole film: per-line mouth tracks aligned to the caption windows + one blink curve
 * for the entire timeline, snapped to the line boundaries. Returns the compact, renderer-facing
 * form (frame-indexed Int rows), which is what a JSON asset next to `caption-timings.json`
 * should hold so the render loop never re-derives speech from text at frame time.
 *
 * `lines`: [{ id, t0, t1, display }] (the caption-timings shape this studio already owns).
 */
export function bakeFilmFaceTracks(lines = [], opts = {}) {
  const { fps = 30, totalFrames = null, intensity = 0.92, asymmetry = 0.12, leadFrames = 2 } = opts;
  const peaks = lines.map((l) => l.t1);
  const out = {
    schema: 'top1.face_tracks/1',
    fps,
    intensity,
    asymmetry,
    leadFrames,
    lines: [],
    /** frame -> [jawOpen, mouthPucker, mouthFunnel, mouthStretch, eyeBlink, browInnerUp] */
    rows: [],
  };
  const table = new Map();
  for (const ln of lines) {
    const track = speakLine(ln.display || '', { fps, intensity, asymmetry, leadFrames });
    const f0 = Math.round((ln.t0 || 0) * fps);
    const f1 = Math.round((ln.t1 ?? ((ln.t0 || 0) + track.durationFrames / fps)) * fps);
    for (let k = 0; k < track.frames.length; k += 1) {
      const fr = track.frames[k];
      const at = f0 + fr.frame;
      if (fr.shape === 'REST') continue;
      const a = fr.arkit;
      const cur = table.get(at) || [0, 0, 0, 0, 0, 0];
      cur[0] = Math.max(cur[0], a.jawOpen || 0);
      cur[1] = Math.max(cur[1], a.mouthPucker || 0);
      cur[2] = Math.max(cur[2], a.mouthFunnel || 0);
      cur[3] = Math.max(cur[3], ((a.mouthStretchLeft || 0) + (a.mouthStretchRight || 0)) / 2);
      table.set(at, cur);
    }
    const covered = [...table.keys()].filter((f) => f >= f0 && f <= f1).length;
    out.lines.push({
      id: ln.id, frame0: f0, frame1: f1,
      phonemes: track.phonemes.length,
      visemeEvents: track.eventCount,
      coveredFrames: covered,
      coverage: +((f1 > f0 ? covered / (f1 - f0 + 1) : 0)).toFixed(3),
      peakJawOpen: +Math.max(0, ...track.frames.map((f) => f.arkit.jawOpen || 0)).toFixed(3),
    });
  }
  const frames = totalFrames || Math.max(...lines.map((l) => Math.round((l.t1 || 0) * fps))) + 1;
  for (let f = 0; f < frames; f += 1) {
    const b = evaluateBlinkCurve(f / fps, { fps, phrasePeaks: peaks });
    const row = table.get(f);
    if (b.left > 0.02 || row) {
      out.rows.push([
        f,
        +((row ? row[0] : 0)).toFixed(3),
        +((row ? row[1] : 0)).toFixed(3),
        +((row ? row[2] : 0)).toFixed(3),
        +((row ? row[3] : 0)).toFixed(3),
        +b.left.toFixed(3),
        +b.brow.toFixed(3),
      ]);
    }
  }
  out.frames = frames;
  return out;
}

/** Frame-time accessor used by the renderer: O(1) after a one-pass index build. */
export function createFaceTrackSampler(baked) {
  const idx = new Map();
  for (const r of baked.rows || []) idx.set(r[0], r);
  const KEYS = ['jawOpen', 'mouthPucker', 'mouthFunnel', 'mouthStretch', 'eyeBlink', 'browInnerUp'];
  return function sample(frame) {
    const r = idx.get(Math.round(frame));
    const w = {};
    KEYS.forEach((k, i) => { w[k] = r ? r[i + 1] : 0; });
    w.mouthStretchLeft = w.mouthStretch;
    w.mouthStretchRight = +(w.mouthStretch * 0.86).toFixed(3);   // the face is not symmetrical
    w.eyeBlinkLeft = w.eyeBlink;
    w.eyeBlinkRight = +(w.eyeBlink * 0.94).toFixed(3);
    w.jawOpen = +(w.jawOpen * 0.9).toFixed(3);                    // an elder with dentures opens less
    return w;
  };
}

// ---------------------------------------------------------------------------- helpers

function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
function smoothstep(x, a, b) {
  const u = clamp01((x - a) / Math.max(b - a, 1e-6));
  return u * u * (3 - 2 * u);
}
function mulberry32(a) {
  return function next() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
