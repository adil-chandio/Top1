/**
 * Monarch V16.0 — AUTONOMOUS ULTRA CHAOS · TABAHI · NEGX · INVINCIBLE Cinema SDK
 * (`chaos_negx_v16_cinema_sdk.js`)
 *
 * The V16 runtime companion to `tools/director-producer-os/` (V16 `v16_chaos_engine` block).
 * It is a zero-dependency, deterministic, WebGL-free layer, so it can run in the render worker,
 * in a headless QA pass, or on a CPU-only SwiftShader host without booting Three.js.
 *
 * Four laws, one engine:
 *   1. ULTRA CHAOS  — chaos is never random: every stroke is seeded (`mulberry32`), motivated by a
 *                     story force, and reversible. Same seed + same timeline => byte-identical chaos.
 *   2. TABAHI       — exactly one irreversible destructive event per film, physically plausible
 *                     (`kineticEnergyJ`, `impulseNs`, restitution), carrying meaning, never gratuitous.
 *   3. NEGX         — negative-space-first composition: the hero is pushed onto the +X third of the
 *                     frame and the −X third is a protected rest channel for the eye and for type.
 *   4. INVINCIBLE   — 8-class zero-failure gate audit. No gate may be `pass` without evidence.
 *
 * Python parity: `tools/director-producer-os/validators/director_linter.py`
 * (`compute_negx_screen_x`, `tabahai_impulse`, `audit_v16_chaos_engine`) implements the identical
 * math; `tools/director-producer-os/tests/test_director_producer_os.py` asserts exact agreement.
 */

export const V16_ENGINE_ID = 'V16.0_AUTONOMOUS_ULTRA_CHAOS_TABAHI_NEGX_INVINCIBLE';
export const V16_CHAOS_LAW = 'seeded_motivated_reversible';
export const V16_NEGX_BAND = Object.freeze([0.54, 0.78]);
export const V16_MIN_REST_CHANNEL_PCT = 24.0;
export const V16_MIN_ENTROPY_PEAK = 0.8;
export const V16_MAX_SILENCE_ENTROPY = 0.2;
export const V16_MIN_FRAGMENTS = 24;
export const V16_RESTITUTION_RANGE = Object.freeze([0.15, 0.55]);
export const V16_ANCHOR_TOLERANCE_M = 0.12;

export const V16_INVINCIBLE_GATE_CLASSES = Object.freeze([
  'biomechanics',
  'optical_framing',
  'negx_composition',
  'chaos_seed',
  'tabahi_physics',
  'audio_loudness',
  'decoded_mp4',
  'claims_ledger',
]);

export const CINEMA_GATE_MM = Object.freeze({
  '9:16_short': { widthMm: 20.25, heightMm: 36.0 },
  '16:9_long': { widthMm: 36.0, heightMm: 20.25 },
});

const EPS = 1e-9;

function clamp(v, lo, hi) {
  return Math.min(hi, Math.max(lo, v));
}

function sub(a, b) {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

function dot(a, b) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function cross(a, b) {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

function norm(v) {
  const n = Math.sqrt(dot(v, v));
  if (n < EPS) return [0, 0, 0];
  return [v[0] / n, v[1] / n, v[2] / n];
}

/* ------------------------------------------------------------------------------------------------
 * 1. DETERMINISTIC CHAOS — seeded, repeatable, never flicker
 * ---------------------------------------------------------------------------------------------- */

/** mulberry32: 32-bit deterministic PRNG (identical output in every JS engine / worker).
 *  NOTE: `pbr_shadow_sdk.js` exports the same name, so `index.js` re-exports this module explicitly
 *  (no `export *`) — two star-exports of one name made the whole barrel throw at load. */
export function mulberry32(seed) {
  let a = (Number(seed) >>> 0) || 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Deterministic scalar in [0, 1) for a (seed, salt) pair — stable across frames and workers. */
export function seededUnit(seed, salt = 0) {
  const rng = mulberry32((Number(seed) >>> 0) ^ (Number(salt) >>> 0) * 0x9e3779b1);
  return rng();
}

/**
 * Ultra-Chaos velocity field sample at time `t`.
 * `entropy` (0..1) scales turbulence; at entropy 0 the field is exactly the coherent drift vector,
 * which is why the Villeneuve silence vacuum never shows random flicker.
 *
 * Returns a deterministic 6-vector: [dx, dy, dz, spinRad, shear, phase].
 */
export function evalChaosField({ seed = 0, t = 0, entropy = 0.5, baseDrift = [0, 0, 0], strokes = 3 } = {}) {
  const e = clamp(Number(entropy), 0, 1);
  const n = Math.max(1, Math.floor(strokes));
  const frameKey = (Math.floor(Number(t) * 1000) * 0x9e3779b1) >>> 0;
  const rng = mulberry32(((Number(seed) >>> 0) ^ frameKey) >>> 0);
  const out = [0, 0, 0, 0, 0, 0];
  for (let i = 0; i < n; i += 1) {
    const ph = rng() * Math.PI * 2;
    const w = 0.35 + 0.65 * rng();
    const s = Math.sin(2.0 * Math.PI * (0.31 + 0.58 * rng()) * t + ph) * w;
    out[0] += s * 0.7;
    out[1] += s * 0.25;
    out[2] += s * 0.45;
    out[3] += s * 0.9;
    out[4] += s * 0.5;
    out[5] += ph;
  }
  const k = e / n;
  return [
    Number((baseDrift[0] + out[0] * k).toFixed(6)),
    Number((baseDrift[1] + out[1] * k).toFixed(6)),
    Number((baseDrift[2] + out[2] * k).toFixed(6)),
    Number((out[3] * k).toFixed(6)),
    Number((out[4] * k).toFixed(6)),
    Number(((out[5] / n) * e).toFixed(6)),
  ];
}

/* ------------------------------------------------------------------------------------------------
 * 2. NEGX — negative-space-first framing (exact parity with the Python linter)
 * ---------------------------------------------------------------------------------------------- */

/**
 * Project a world point onto horizontal screen space.
 * Screen X: 0.0 = left (−X) edge, 1.0 = right (+X) edge. Camera up is +Y (world).
 */
export function computeNegxScreenX({ cameraPos, lookAt, subjectPos = [0, 0, 0], lensMm = 35, format = '9:16_short' }) {
  const gate = CINEMA_GATE_MM[format] || CINEMA_GATE_MM['9:16_short'];
  const forward = norm(sub(lookAt, cameraPos));
  let right = norm(cross(forward, [0, 1, 0]));
  if (Math.abs(dot(right, right)) < EPS) right = [1, 0, 0];
  const p = sub(subjectPos, cameraPos);
  const depth = dot(p, forward);
  const tanHalfX = (gate.widthMm * 0.5) / Number(lensMm);
  if (depth <= EPS || tanHalfX <= EPS) return 0.5;
  const ndcX = dot(p, right) / (depth * tanHalfX);
  return clamp(0.5 + 0.5 * ndcX, -4, 4);
}

/**
 * Full NegX composition report for one shot.
 * `restChannelPct` = empty −X channel between the frame's left edge and the hero's left edge,
 * expressed as a percentage of frame width — the protected lane for kinetic typography.
 */
export function computeNegxComposition({
  cameraPos,
  lookAt,
  subjectPos = [0, 0, 0],
  subjectWidthM = 1,
  lensMm = 35,
  format = '9:16_short',
  band = V16_NEGX_BAND,
  minRestChannelPct = V16_MIN_REST_CHANNEL_PCT,
}) {
  const gate = CINEMA_GATE_MM[format] || CINEMA_GATE_MM['9:16_short'];
  const forward = norm(sub(lookAt, cameraPos));
  const distanceM = Math.sqrt(dot(sub(lookAt, cameraPos), sub(lookAt, cameraPos)));
  const visibleWidthM = (2.0 * distanceM * (gate.widthMm * 0.5)) / Number(lensMm);
  const screenX = computeNegxScreenX({ cameraPos, lookAt, subjectPos, lensMm, format });
  const share = visibleWidthM > EPS ? Number(subjectWidthM) / visibleWidthM : 1;
  const restChannelPct = (screenX - share * 0.5) * 100;
  const lo = Number(band[0]);
  const hi = Number(band[1]);
  return {
    screenX: Number(screenX.toFixed(4)),
    subjectSharePct: Number((share * 100).toFixed(2)),
    restChannelPct: Number(restChannelPct.toFixed(2)),
    visibleWidthM: Number(visibleWidthM.toFixed(4)),
    band: [lo, hi],
    inBand: screenX >= lo - 1e-9 && screenX <= hi + 1e-9,
    restChannelOk: restChannelPct >= Number(minRestChannelPct) - 1e-9,
    ok: screenX >= lo - 1e-9 && screenX <= hi + 1e-9 && restChannelPct >= Number(minRestChannelPct) - 1e-9,
  };
}

/* ------------------------------------------------------------------------------------------------
 * 3. TABAHI — exactly one irreversible, plausible destruction
 * ---------------------------------------------------------------------------------------------- */

/**
 * Deterministic rigid-body destruction impulse for the single Tabahi beat.
 * Restitution `e` drives the secondary (bounce) energy; fragment velocities come from the seeded
 * stream, so a re-render of the same shot is bit-stable.
 */
export function tabahaiImpulse({
  massKg = 1,
  impactSpeedMps = 1,
  restitution = 0.31,
  fragmentCount = 48,
  seed = 0,
  gravity = 9.80665,
} = {}) {
  const m = Math.max(0, Number(massKg));
  const v = Math.max(0, Number(impactSpeedMps));
  const e = clamp(Number(restitution), 0, 0.95);
  const n = Math.max(1, Math.floor(Number(fragmentCount)));
  const rng = mulberry32((Number(seed) >>> 0) ^ 0x7ab4a1);
  const frags = [];
  for (let i = 0; i < n; i += 1) {
    const speed = v * e * (0.55 + 0.9 * rng());
    frags.push({
      index: i,
      speedMps: Number(speed.toFixed(4)),
      massKg: Number(((m / n) * (0.4 + 1.2 * rng())).toFixed(4)),
      airTimeS: Number(((2 * speed * (0.4 + 0.5 * rng())) / gravity).toFixed(4)),
    });
  }
  const kineticEnergyJ = 0.5 * m * v * v;
  const impulseNs = m * v * (1 + e);
  const secondaryEnergyJ = 0.5 * m * e * e * v * v;
  return {
    massKg: m,
    impactSpeedMps: v,
    restitution: e,
    fragmentCount: n,
    kineticEnergyJ: Number(kineticEnergyJ.toFixed(4)),
    impulseNs: Number(impulseNs.toFixed(4)),
    secondaryEnergyJ: Number(secondaryEnergyJ.toFixed(4)),
    maxFragmentSpeedMps: frags.reduce((mx, f) => Math.max(mx, f.speedMps), 0),
    fragments: frags,
  };
}

/* ------------------------------------------------------------------------------------------------
 * 4. INVINCIBLE — 8-class zero-failure gate audit
 * ---------------------------------------------------------------------------------------------- */

export function auditInvincibleGates(gates, { minEvidenceChars = 12 } = {}) {
  const violations = [];
  const list = Array.isArray(gates) ? gates : [];
  if (!list.length) {
    violations.push('V16 INVINCIBLE: invincible_gates is empty — declare all 8 gate classes.');
    return { violations, passed: [], complete: false };
  }
  const seen = new Map();
  for (const g of list) {
    const cls = String(g?.gate_class || '');
    if (!V16_INVINCIBLE_GATE_CLASSES.includes(cls)) {
      violations.push(`V16 INVINCIBLE: unknown gate_class '${cls}'. Allowed: ${V16_INVINCIBLE_GATE_CLASSES.join(', ')}.`);
      continue;
    }
    if (seen.has(cls)) violations.push(`V16 INVINCIBLE: duplicate gate_class '${cls}'.`);
    seen.set(cls, g);
    if (g.status !== 'pass') {
      violations.push(`V16 INVINCIBLE: gate '${cls}' status is '${g.status}' — V16 forbids unverified gates at plan lock.`);
    }
    const ev = String(g.evidence || '').trim();
    if (ev.length < minEvidenceChars) {
      violations.push(`V16 INVINCIBLE: gate '${cls}' needs >=${minEvidenceChars} chars of concrete evidence, got ${ev.length}.`);
    }
  }
  for (const cls of V16_INVINCIBLE_GATE_CLASSES) {
    if (!seen.has(cls)) violations.push(`V16 INVINCIBLE: missing gate_class '${cls}' (all 8 are mandatory).`);
  }
  return { violations, passed: [...seen.keys()], complete: violations.length === 0 };
}

/* ------------------------------------------------------------------------------------------------
 * 5. PLAN-LEVEL AUDIT — mirrors `audit_v16_chaos_engine()` in director_linter.py
 * ---------------------------------------------------------------------------------------------- */

export function auditV16ChaosEngine(plan = {}) {
  const cfg = plan?.v16_chaos_engine;
  const errors = [];
  const warnings = [];
  if (!cfg) {
    return { active: false, errors, warnings, report: { engine: null, active: false } };
  }
  const fmt = plan.format || '9:16_short';
  const shots = Array.isArray(plan.shots) ? plan.shots : [];
  const shotMap = new Map(shots.map((s) => [s.id, s]));
  const beats = Array.isArray(plan?.dramaturgy?.beats) ? plan.dramaturgy.beats : [];
  const beatMap = new Map(beats.map((b) => [b.beat_id, b]));
  const climaxBeat = plan?.production_design?.bruce_block_visual_arc?.climax_beat_id || '';
  const dur = Number(plan.duration_s || 0);
  const tol = 1e-4;

  // 01 — engine identity & seed
  if (cfg.engine !== V16_ENGINE_ID) {
    errors.push(`V16-01: v16_chaos_engine.engine must be '${V16_ENGINE_ID}', got '${cfg.engine}'.`);
  }
  const seed = Number(cfg.chaos_seed);
  if (!Number.isInteger(seed) || seed < 0 || seed > 4294967295) {
    errors.push('V16-01: v16_chaos_engine.chaos_seed must be an integer in [0, 4294967295].');
  }
  if (cfg.chaos_law !== V16_CHAOS_LAW) {
    errors.push(`V16-01: chaos_law must be '${V16_CHAOS_LAW}' (chaos is seeded, motivated, reversible).`);
  }

  // 02 — entropy curve covers every beat, peaks at the climax
  const curve = Array.isArray(cfg.entropy_curve) ? cfg.entropy_curve : [];
  const curveBeats = new Set();
  const entropyByBeat = new Map();
  let peak = -1;
  let peakBeat = '';
  for (const entry of curve) {
    const bid = entry?.beat_id;
    if (!beatMap.has(bid)) {
      errors.push(`V16-02: entropy_curve references unknown beat_id '${bid}'.`);
      continue;
    }
    if (curveBeats.has(bid)) errors.push(`V16-02: duplicate entropy_curve entry for beat '${bid}'.`);
    curveBeats.add(bid);
    const e = Number(entry?.entropy_0_to_1);
    if (!Number.isFinite(e) || e < 0 || e > 1) {
      errors.push(`V16-02: beat '${bid}' entropy_0_to_1 must be within [0, 1], got '${entry?.entropy_0_to_1}'.`);
      continue;
    }
    entropyByBeat.set(bid, e);
    if (e > peak) {
      peak = e;
      peakBeat = bid;
    }
    const strokes = Array.isArray(entry?.chaos_strokes) ? entry.chaos_strokes : [];
    const okStrokes = strokes.filter((s) => String(s || '').trim().length >= 8);
    if (!okStrokes.length) {
      errors.push(`V16-02: beat '${bid}' declares no motivated chaos_strokes (need >=1 stroke of >=8 chars).`);
    }
  }
  for (const b of beats) {
    if (!curveBeats.has(b.beat_id)) errors.push(`V16-02: entropy_curve is missing beat '${b.beat_id}'.`);
  }
  if (peak < V16_MIN_ENTROPY_PEAK - tol) {
    errors.push(`V16-02: peak chaos entropy is ${peak.toFixed(2)} — V16 requires >= ${V16_MIN_ENTROPY_PEAK.toFixed(2)}.`);
  }
  if (climaxBeat && peakBeat && peakBeat !== climaxBeat) {
    errors.push(`V16-02: chaos peaks on '${peakBeat}' but the Bruce Block climax is '${climaxBeat}' — chaos must peak at the climax.`);
  }

  // 03 — the silence vacuum stays chaos-free
  const windows = plan?.sound_dramaturgy?.protected_hud_free_climax_windows_s || [];
  for (const w of windows) {
    const [w0, w1] = w;
    for (const b of beats) {
      const overlap = Math.min(Number(b.t1), w1) - Math.max(Number(b.t0), w0);
      if (overlap <= tol) continue;
      const e = entropyByBeat.get(b.beat_id);
      if (e !== undefined && e > V16_MAX_SILENCE_ENTROPY + tol) {
        errors.push(
          `V16-03: beat '${b.beat_id}' keeps entropy ${e.toFixed(2)} inside protected window [${w0}, ${w1}] — ` +
          `chaos must freeze to <= ${V16_MAX_SILENCE_ENTROPY.toFixed(2)} in the silence vacuum.`
        );
      }
    }
  }

  // 04 — exactly one plausible, meaningful Tabahi
  const tab = cfg.tabahai_event;
  const extraEvents = cfg.tabahai_events;
  if (Array.isArray(extraEvents) && extraEvents.length) {
    errors.push(
      `V16-04: exactly ONE tabahai_event is allowed per film (found a tabahai_events array with ` +
      `${extraEvents.length} entries — declare the single tabahai_event object instead).`
    );
  }
  if (!tab || typeof tab !== 'object') {
    errors.push('V16-04: exactly ONE tabahai_event object is required per film (found none).');
  }
  let tabReport = {};
  if (tab) {
    const sid = tab.shot_id;
    if (!shotMap.has(sid)) errors.push(`V16-04: tabahai_event references unknown shot_id '${sid}'.`);
    if (!beatMap.has(tab.beat_id)) errors.push(`V16-04: tabahai_event references unknown beat_id '${tab.beat_id}'.`);
    if (climaxBeat && tab.beat_id !== climaxBeat) {
      errors.push(`V16-04: tabahai_event must sit in the climax beat '${climaxBeat}', not '${tab.beat_id}'.`);
    }
    const frags = Number(tab.fragment_count);
    if (!Number.isFinite(frags) || frags < V16_MIN_FRAGMENTS) {
      errors.push(`V16-04: tabahai_event.fragment_count must be >= ${V16_MIN_FRAGMENTS}, got '${tab.fragment_count}'.`);
    }
    const rest = Number(tab.restitution);
    if (!Number.isFinite(rest) || rest < V16_RESTITUTION_RANGE[0] || rest > V16_RESTITUTION_RANGE[1]) {
      errors.push(`V16-04: tabahai_event.restitution must be within [${V16_RESTITUTION_RANGE[0]}, ${V16_RESTITUTION_RANGE[1]}].`);
    }
    if (Number(tab.mass_kg) <= 0) errors.push('V16-04: tabahai_event.mass_kg must be > 0 (no weightless destruction).');
    if (Number(tab.impact_speed_mps) <= 0) errors.push('V16-04: tabahai_event.impact_speed_mps must be > 0.');
    if (tab.irreversible !== true) errors.push('V16-04: tabahai_event.irreversible must be true — destruction is never undone.');
    if (String(tab.meaning || '').trim().length < 25) {
      errors.push('V16-04: tabahai_event.meaning must state the story consequence in >= 25 chars (no gratuitous destruction).');
    }
    if (tab.living_creature_harmed === true) {
      errors.push('V16-04: tabahai_event.living_creature_harmed must be false — V16 never stages harm to a living being.');
    }
    const full = tabahaiImpulse({
      massKg: tab.mass_kg,
      impactSpeedMps: tab.impact_speed_mps,
      restitution: tab.restitution,
      fragmentCount: tab.fragment_count,
      seed,
    });
    tabReport = {
      massKg: full.massKg,
      impactSpeedMps: full.impactSpeedMps,
      restitution: full.restitution,
      fragmentCount: full.fragmentCount,
      kineticEnergyJ: full.kineticEnergyJ,
      impulseNs: full.impulseNs,
      secondaryEnergyJ: full.secondaryEnergyJ,
    };
  }

  // 05 — NegX negative-space-first composition
  const negx = cfg.negx || {};
  const negxReport = { checked: 0, violations: [], worst: null };
  const toggle = negx.enabled !== false && fmt === '9:16_short';
  if (negx.enabled !== false) {
    if (negx.rest_channel_side !== 'minus_x') {
      errors.push("V16-05: negx.rest_channel_side must be 'minus_x' (the −X third is the protected rest channel).");
    }
    if (negx.typography_lane !== 'minus_x') {
      errors.push("V16-05: negx.typography_lane must be 'minus_x' so type never crowds the hero.");
    }
    const minRest = Number(negx.min_rest_channel_pct);
    if (!Number.isFinite(minRest) || minRest < V16_MIN_REST_CHANNEL_PCT) {
      errors.push(`V16-05: negx.min_rest_channel_pct must be >= ${V16_MIN_REST_CHANNEL_PCT}.`);
    }
    const band = Array.isArray(negx.subject_band_pct) ? negx.subject_band_pct.map(Number) : [54, 78];
    if (band.length !== 2 || !(band[0] >= 45 && band[1] <= 90 && band[0] < band[1])) {
      errors.push('V16-05: negx.subject_band_pct must be an ascending pair inside [45, 90].');
    }
    const bandFrac = [band[0] / 100, band[1] / 100];
    const exempt = new Set(negx.exempt_shot_ids || []);
    if (toggle) {
      for (const s of shots) {
        if (exempt.has(s.id)) continue;
        const anchor = s.subject_anchor_xyz || s.look_at_xyz;
        const offset = Math.sqrt(dot(sub(anchor, s.look_at_xyz), sub(anchor, s.look_at_xyz)));
        if (offset > Number(s.subject_width_m) * 0.5 + V16_ANCHOR_TOLERANCE_M + 1e-9) {
          errors.push(
            `V16-05: ${s.id} subject_anchor_xyz sits ${offset.toFixed(3)}m from look_at_xyz — ` +
            `it must stay inside the subject footprint (<= ${(Number(s.subject_width_m) * 0.5 + V16_ANCHOR_TOLERANCE_M).toFixed(3)}m).`
          );
        }
        const comp = computeNegxComposition({
          cameraPos: s.camera_pos_xyz,
          lookAt: s.look_at_xyz,
          subjectPos: anchor,
          subjectWidthM: s.subject_width_m,
          lensMm: s.lens_mm_equiv,
          format: fmt,
          band: bandFrac,
          minRestChannelPct: minRest,
        });
        negxReport.checked += 1;
        if (!negxReport.worst || comp.restChannelPct < negxReport.worst.restChannelPct) {
          negxReport.worst = { shot_id: s.id, ...comp };
        }
        if (!comp.inBand) {
          negxReport.violations.push({ shot_id: s.id, screenX: comp.screenX });
          errors.push(
            `V16-05: ${s.id} NegX violation — hero projects to screenX ${comp.screenX.toFixed(3)}, ` +
            `outside the +X band [${bandFrac[0].toFixed(2)}, ${bandFrac[1].toFixed(2)}].`
          );
        }
        if (!comp.restChannelOk) {
          errors.push(
            `V16-05: ${s.id} NegX violation — −X rest channel is only ${comp.restChannelPct.toFixed(1)}% ` +
            `(minimum ${minRest.toFixed(1)}%).`
          );
        }
      }
    }
  }

  // 06 — Invincible 8 gates
  const gateAudit = auditInvincibleGates(cfg.invincible_gates);
  errors.push(...gateAudit.violations.map((v) => `V16-06: ${v.replace(/^V16 INVINCIBLE: /, '')}`));

  // 07 — autonomy: no user hand-holding at production time
  const autonomy = cfg.autonomy || {};
  if (autonomy.user_input_required !== false) {
    errors.push('V16-07: autonomy.user_input_required must be false — V16 self-decides from the user topic/script.');
  }
  const decisions = Array.isArray(autonomy.decisions_made) ? autonomy.decisions_made : [];
  const okDecisions = decisions.filter((d) => String(d || '').trim().length >= 12);
  if (okDecisions.length < 3) {
    errors.push(`V16-07: autonomy.decisions_made needs >=3 documented directing decisions, got ${okDecisions.length}.`);
  }

  // 08 — rewatch gain
  const gains = (Array.isArray(cfg.rewatch_gain) ? cfg.rewatch_gain : []).filter(
    (g) => String(g || '').trim().length >= 15
  );
  if (gains.length < 2) {
    errors.push(`V16-08: rewatch_gain needs >=2 planted second-view details, got ${gains.length}.`);
  }

  // 09 — timeline sanity for the Tabahi beat
  if (tab && shotMap.has(tab.shot_id) && dur > 0) {
    const s = shotMap.get(tab.shot_id);
    if (Number(s.t0) >= dur - tol) errors.push('V16-09: tabahai_event shot must start before the film ends.');
  }

  return {
    active: true,
    errors,
    warnings,
    report: {
      engine: cfg.engine || null,
      active: true,
      chaos_seed: Number.isInteger(seed) ? seed : null,
      entropy_peak: peak < 0 ? null : Number(peak.toFixed(2)),
      entropy_peak_beat: peakBeat || null,
      tabahai: tabReport,
      negx: {
        enabled: negx.enabled !== false,
        checked_shots: negxReport.checked,
        violations: negxReport.violations.length,
        worst: negxReport.worst,
      },
      invincible_gates_passed: gateAudit.passed.length,
      invincible_gate_classes: V16_INVINCIBLE_GATE_CLASSES.length,
    },
  };
}
