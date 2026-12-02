import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import {
  V16_CHAOS_LAW,
  V16_ENGINE_ID,
  V16_INVINCIBLE_GATE_CLASSES,
  auditInvincibleGates,
  auditV16ChaosEngine,
  computeNegxComposition,
  computeNegxScreenX,
  evalChaosField,
  mulberry32,
  seededUnit,
  tabahaiImpulse,
} from '../tools/monarch-v6-imax-sdk/core/chaos_negx_v16_cinema_sdk.js';

const PLAN_PATH = new URL(
  '../tools/director-producer-os/examples/04-v16-tabahi-pier-collapse-plan.json',
  import.meta.url
);
const loadPlan = () => JSON.parse(readFileSync(PLAN_PATH, 'utf8'));

test('V16 engine exposes the eight invincible gate classes and a fixed engine id', () => {
  assert.equal(V16_ENGINE_ID, 'V16.0_AUTONOMOUS_ULTRA_CHAOS_TABAHI_NEGX_INVINCIBLE');
  assert.equal(V16_CHAOS_LAW, 'seeded_motivated_reversible');
  assert.equal(V16_INVINCIBLE_GATE_CLASSES.length, 8);
  assert.equal(new Set(V16_INVINCIBLE_GATE_CLASSES).size, 8);
});

test('seeded chaos is deterministic across runs and entropy-free in the vacuum', () => {
  const a = evalChaosField({ seed: 20261202, t: 12.4, entropy: 0.72 });
  const b = evalChaosField({ seed: 20261202, t: 12.4, entropy: 0.72 });
  assert.deepEqual(a, b, 'same seed + time must produce the same chaos vector');

  const c = evalChaosField({ seed: 20261203, t: 12.4, entropy: 0.72 });
  assert.notDeepEqual(a, c, 'a different seed must produce a different field');

  const frozen = evalChaosField({ seed: 20261202, t: 20.5, entropy: 0 });
  assert.deepEqual(frozen, [0, 0, 0, 0, 0, 0], 'entropy 0 must freeze the field to zero motion');

  const rng = mulberry32(42);
  const stream1 = [rng(), rng(), rng()];
  const rng2 = mulberry32(42);
  const stream2 = [rng2(), rng2(), rng2()];
  assert.deepEqual(stream1, stream2);
  for (const v of stream1) assert.ok(v >= 0 && v < 1);
  assert.equal(seededUnit(7, 3), seededUnit(7, 3));
});

test('NegX projects the hero into the +X band and reports the minus-X rest channel', () => {
  const comp = computeNegxComposition({
    cameraPos: [0, 1.5, 4.2],
    lookAt: [0, 1.2, 0],
    subjectPos: [0.34, 1.2, 0],
    subjectWidthM: 1.1,
    lensMm: 35,
    format: '9:16_short',
    band: [0.58, 0.74],
    minRestChannelPct: 26,
  });
  assert.ok(comp.screenX > 0.5, 'anchor on +X must land right of centre');
  assert.equal(comp.inBand, true);
  assert.equal(comp.restChannelOk, true);
  assert.equal(comp.ok, true);

  const centered = computeNegxComposition({
    cameraPos: [0, 1.5, 4.2],
    lookAt: [0, 1.2, 0],
    subjectPos: [0, 1.2, 0],
    subjectWidthM: 1.1,
    lensMm: 35,
    format: '9:16_short',
    band: [0.58, 0.74],
    minRestChannelPct: 26,
  });
  assert.equal(centered.inBand, false, 'a dead-centre hero violates NegX');

  // Mirrored anchor must sit left of centre (the −X protection is directional).
  assert.ok(
    computeNegxScreenX({
      cameraPos: [0, 1.5, 4.2],
      lookAt: [0, 1.2, 0],
      subjectPos: [-0.34, 1.2, 0],
      lensMm: 35,
      format: '9:16_short',
    }) < 0.5
  );
});

test('Tabahi impulse is physically plausible and fragment-stable', () => {
  const imp = tabahaiImpulse({
    massKg: 380,
    impactSpeedMps: 5.8,
    restitution: 0.31,
    fragmentCount: 64,
    seed: 20261202,
  });
  assert.ok(Math.abs(imp.kineticEnergyJ - 6391.6) < 1e-6);
  assert.ok(imp.impulseNs > imp.kineticEnergyJ / 5, 'impulse must scale with mass and speed');
  assert.ok(imp.secondaryEnergyJ < imp.kineticEnergyJ, 'bounce energy can never exceed impact energy');
  assert.equal(imp.fragments.length, 64);
  assert.ok(imp.fragments.every((f) => f.massKg > 0 && f.airTimeS >= 0));

  const again = tabahaiImpulse({
    massKg: 380,
    impactSpeedMps: 5.8,
    restitution: 0.31,
    fragmentCount: 64,
    seed: 20261202,
  });
  assert.deepEqual(imp, again, 'same seed must reproduce the exact debris field');
});

test('invincible gate audit demands all eight classes with real evidence', () => {
  const plan = loadPlan();
  const ok = auditInvincibleGates(plan.v16_chaos_engine.invincible_gates);
  assert.deepEqual(ok.violations, []);
  assert.equal(ok.complete, true);

  const missing = auditInvincibleGates(plan.v16_chaos_engine.invincible_gates.slice(0, 5));
  assert.ok(missing.violations.some((v) => v.includes('missing gate_class')));

  const unverified = auditInvincibleGates(
    plan.v16_chaos_engine.invincible_gates.map((g, i) =>
      i === 0 ? { ...g, status: 'unverified' } : g
    )
  );
  assert.ok(unverified.violations.some((v) => v.includes('forbids unverified gates')));

  const thin = auditInvincibleGates(
    plan.v16_chaos_engine.invincible_gates.map((g, i) => (i === 0 ? { ...g, evidence: 'ok' } : g))
  );
  assert.ok(thin.violations.some((v) => v.includes('concrete evidence')));
});

test('the V16 exemplar plan audits clean and reports the four laws', () => {
  const plan = loadPlan();
  const audit = auditV16ChaosEngine(plan);
  assert.deepEqual(audit.errors, []);
  assert.deepEqual(audit.warnings, []);
  assert.equal(audit.active, true);
  assert.equal(audit.report.chaos_seed, 20261202);
  assert.equal(audit.report.entropy_peak_beat, 'B5_TABAHI_COLLAPSE');
  assert.ok(audit.report.entropy_peak >= 0.8);
  assert.equal(audit.report.negx.violations, 0);
  assert.equal(audit.report.invincible_gates_passed, 8);
  assert.ok(audit.report.tabahai.kineticEnergyJ > 0);
});

test('legacy plans without a V16 block stay inert (no surprise failures)', () => {
  const audit = auditV16ChaosEngine({ project_id: 'legacy-v15', format: '9:16_short', shots: [] });
  assert.equal(audit.active, false);
  assert.deepEqual(audit.errors, []);
  assert.deepEqual(audit.warnings, []);
});

test('the V16 audit names every broken law instead of failing silently', () => {
  const plan = loadPlan();

  const noSeed = structuredClone(plan);
  noSeed.v16_chaos_engine.chaos_seed = 'random';
  assert.ok(auditV16ChaosEngine(noSeed).errors.some((e) => e.startsWith('V16-01')));

  const twoCollapses = structuredClone(plan);
  twoCollapses.v16_chaos_engine.tabahai_events = [
    twoCollapses.v16_chaos_engine.tabahai_event,
  ];
  assert.ok(
    auditV16ChaosEngine(twoCollapses).errors.some((e) => e.includes('exactly ONE tabahai_event'))
  );

  const crowded = structuredClone(plan);
  crowded.v16_chaos_engine.negx.min_rest_channel_pct = 58;
  assert.ok(auditV16ChaosEngine(crowded).errors.some((e) => e.includes('rest channel is only')));

  const chaosInVacuum = structuredClone(plan);
  for (const entry of chaosInVacuum.v16_chaos_engine.entropy_curve) {
    if (entry.beat_id === 'B4_VACUUM_HELD_FRAME') entry.entropy_0_to_1 = 0.7;
  }
  assert.ok(auditV16ChaosEngine(chaosInVacuum).errors.some((e) => e.startsWith('V16-03')));

  const handHeld = structuredClone(plan);
  handHeld.v16_chaos_engine.autonomy.user_input_required = true;
  assert.ok(auditV16ChaosEngine(handHeld).errors.some((e) => e.startsWith('V16-07')));
});
