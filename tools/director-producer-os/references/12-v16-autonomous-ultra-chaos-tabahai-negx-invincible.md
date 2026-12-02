# 12. V16.0 AUTONOMOUS ULTRA CHAOS · TABAHI · NEGX · INVINCIBLE

**Status: ACTIVE.** V16.0 is the current studio law. Every new production declares a
`v16_chaos_engine` block in `director-plan.json`; V13–V15 plans stay readable, but they are no longer
"current" and they do not get V16 clearance (`--require-v16`).

V14 gave us taste (5-Titan fusion). V15 gave us bodies (65-joint cast, linear-HDR PBR, full-res
microscope QA). Both left four holes that a viewer can feel even when they cannot name them:

| Hole | What actually went wrong | V16 law that closes it |
| :--- | :--- | :--- |
| "Chaos" was a mood word | Dust, motes, debris and hand-held drift were decided shot-by-shot by taste, so two renders of the same beat never matched and low-entropy beats sometimes looked busier than the climax. | **ULTRA CHAOS** — seeded, motivated, reversible entropy with a declared curve. |
| Destruction was repeatable spectacle | A collapse could happen twice, could float weightless, or could be re-staged next episode with a different prop — the exact template-reuse smell V15's anti-clone law was supposed to kill. | **TABAHI** — exactly one irreversible, physically plausible, meaningful destruction per film. |
| Composition was centre-first | Heroes sat at screen × 0.50, type had nowhere to live, and the frame had no rest channel for the eye in a 9:16 crop. | **NEGX** — hero on the +X band, the −X third protected for the eye and for type. |
| Gates were self-reported | "I checked it" is not evidence. Passes were claimed without a traceable number or file. | **INVINCIBLE** — eight gate classes, each `pass` only with concrete evidence. |

---

## 1. ULTRA CHAOS — seeded, motivated, reversible

Chaos in V16 is a **field with an address**, never a random generator.

1. **Seeded (`chaos_seed`, integer `0..4294967295`).** Every particle, mote, needle over-travel,
   fragment rebound and dust clump in the film comes from one `mulberry32` stream rooted in that seed
   (`chaos_negx_v16_cinema_sdk.js: mulberry32`, `seededUnit`, `evalChaosField`). Same seed + same time
   `t` = byte-identical field, across workers, chunks and machines. Re-rendering a chunk never changes
   the dust.
2. **Motivated (`chaos_strokes` + `chaos_motivation`).** Each beat declares at least one chaos stroke
   of ≥8 characters and *why* it exists as a story force. A stroke with no motivation is noise and the
   linter rejects the beat.
3. **Reversible / freezable.** `evalChaosField({ entropy: 0 })` returns exactly `[0,0,0,0,0,0]`. This
   is the mechanical reason the Villeneuve vacuum is genuinely still: entropy is a multiplier, not a
   garnish. Any beat overlapping a `protected_hud_free_climax_windows_s` window must hold
   `entropy_0_to_1 <= 0.20` (V16-03), so chaos can never fight the silence.

### The entropy curve (one entry per beat)

| Beat role | Entropy band | What may move | What may not move |
| :----------- | :--- | :--- | :--- |
| Hook | `0.30–0.45` | dust drift, one grit grain, one unclosed prop state | camera shake, debris, type |
| Mechanism | `0.45–0.65` | pressure pulses, needle over-travel, fluid/debris micro-motion | subject teleporting, % modulo motion |
| Hidden weakness | `0.60–0.80` | scan-wave stutter, motes against the scan plane | the reveal itself arriving early |
| **Vacuum** | `0.00–0.20` | one held dust thread, nothing else | camera move, foley, music, type |
| **Climax (`Tabahi`)** | `0.85–1.00` — must be the curve maximum | the destruction and its debris only | a second destruction |
| Aftermath | `0.15–0.35` | settling dust, decaying rattle | re-assembly, a "hero shot" of a survivor fragment |

**Peak law:** the maximum entropy entry must be the beat named by
`production_design.bruce_block_visual_arc.climax_beat_id` (V16-02). If chaos peaks anywhere else,
the film's loudest moment and its most important moment disagree, and the viewer remembers the wrong one.

---

## 2. TABAHI — one destruction, one meaning

`tabahai_event` is a single object (an `tabahai_events` array is rejected):

| Field | Rule | Why |
| :--- | :--- | :--- |
| `fragment_count` | `>= 24` | fewer reads as a broken prop, not a structure |
| `mass_kg` | `> 0` | no weightless destruction |
| `impact_speed_mps` | `> 0` | the collapse needs a real velocity, not a morph |
| `restitution` | `0.15–0.55` | `0` reads like paper; `> 0.55` reads like rubber |
| `irreversible` | `true` | the debris field never reassembles |
| `meaning` | `>= 25` chars | the destruction must state its consequence |
| `living_creature_harmed` | `false` | V16 never stages harm to a living being |
| `beat_id` | must be the climax beat | the one break is the story's peak |

Derived, printable physics (`tabahai_impulse`):

```
kineticEnergyJ     = 0.5 * m * v^2
impulseNs          = m * v * (1 + e)
secondaryEnergyJ   = 0.5 * m * e^2 * v^2        // always < kineticEnergyJ
maxFragmentSpeed   = v * (1 + e)
```

The fragment field itself is sampled from the same seed, so the debris layout in the QA still is the
debris layout in the master render. **Tabahi is a budget of one.** A second collapse, an aftershock
re-staging, or an "extra impact for spectacle" is a V16 failure, not a bonus.

---

## 3. NEGX — negative space first

In a `9:16` frame the eye needs a rest channel and the type needs a lane. V16 makes that geometric,
not aesthetic.

- **Hero band `subject_band_pct`:** the hero's anchor projects to screen X `0.58–0.74` (default).
- **Rest channel `min_rest_channel_pct`:** the empty `−X` region from the frame's left edge to the
  hero's left edge must be `>= 26%` of frame width.
- **`rest_channel_side: "minus_x"`, `typography_lane: "minus_x"`:** type never crosses the hero.
- **Anchor discipline:** `subject_anchor_xyz` must sit inside the subject footprint
  (`<= subject_width_m / 2 + 0.12m` from `look_at_xyz`). You cannot cheat the band by parking an anchor
  in empty space.

Exact math (identical in `director_linter`/`v16_chaos_engine.py` and the JS SDK):

```
forward = normalize(look_at − camera_pos)
right   = normalize(cross(forward, worldUp))          // degenerate -> +X, overhead shots are exempt
depth   = dot(anchor − camera_pos, forward)
tanHalfX = (sensorWidthMm / 2) / lens_mm              // 9:16 gate = 20.25mm wide
screenX = 0.5 + 0.5 * dot(anchor − camera_pos, right) / (depth * tanHalfX)
share   = subject_width_m / visibleWidthM
restPct = (screenX − share / 2) * 100
```

Overhead god's-eye shots are the one honest exception (a top-down camera's "right" is a roll choice,
not a composition decision): list them in `negx.exempt_shot_ids` and say why in the shot `reason`.

---

## 4. INVINCIBLE — eight gates, evidence or nothing

`invincible_gates` must contain **all eight** `gate_class` values, each `status: "pass"` and each with
`evidence >= 12` characters of a concrete number, file or measurement. `unverified`, `fail` and
`skipped` are legal values only in a draft that is not claiming clearance.

| `gate_class` | Pass evidence must name |
| :--- | :--- |
| `biomechanics` | `auditActorBiomechanicsWorld` violations count (or "empty cast" with reason) |
| `optical_framing` | the 1.18× visible-width guard at the widest shot, with lens + distance |
| `negx_composition` | enforced shot count, band, worst rest-channel percentage |
| `chaos_seed` | the seed, peak entropy + beat, and the vacuum value |
| `tabahi_physics` | mass, speed, energy, restitution, fragment count, irreversibility |
| `audio_loudness` | LUFS target, true-peak ceiling, silence-vacuum depth |
| `decoded_mp4` | resolution, fps, frame count, hiss floor from `verify_imax_mp4(...)` |
| `claims_ledger` | which claim class the film makes and where it says so on screen |

**Autonomy (V16-07).** `autonomy.user_input_required` is `false` and `decisions_made` documents at
least three directing decisions taken without asking the user. V16 is a producer, not a questionnaire:
one topic or script in, a locked plan out. If the topic is scientifically ambiguous, the film *states*
the ambiguity in the epistemic ledger — it does not stop to interview the client.

### 4b. V16.1 — receipts, not prose (hardening, 2026-12-02)

Free-text `evidence` was the last place a lie could hide: `"trust me, physics is fine"` cleared V16-06
because the check was `len(evidence) >= 12`. V16.1 makes every machine-computable gate carry a **receipt**:

```json
{"receipt_id": "rcpt-negx-composition", "metric": "negx_worst_rest_pct", "value": 29.59,
 "unit": "percent", "comparator": "gte", "threshold": 26.0,
 "source": "plan:compute_plan_metrics", "engine": "V16.0_...", "digest": "sha256:…"}
```

Rules (`validators/gate_receipts.py`):

1. **Digest-bound.** `digest = sha256(canonical JSON of the receipt without digest)`. Editing `value` after
   measurement → `digest mismatch`.
2. **Recomputed, not trusted.** `value` must equal the metric recomputed from the plan → a stale receipt
   (plan edited afterwards) fails with *"is stale: it recorded X but the plan now computes Y"*.
3. **No attested lies.** `optical_framing`, `negx_composition`, `chaos_seed`, `tabahi_physics` are
   machine-computable, so `verification: "attested"` is rejected; `machine` + `receipt_id` is the only path.
   At least **4 machine-verified gates** are required.
4. **Honest media.** `probe_media(mp4)` measures with `ffprobe`/`ffmpeg` when present and returns
   `{"status": "unavailable", "reason": …}` when they are not — never a fake pass.

```bash
python3 tools/director-producer-os/validators/gate_receipts.py <plan.json> --emit receipts.json
python3 tools/director-producer-os/validators/gate_receipts.py <plan.json> --check
```

### 4c. V16.1 — canonical vocabulary (`CONTRACT-01..08`)

The documented schema and real plans had drifted apart in every file (`HARD_CUT_ON_ACTION`, `high_angle`,
`overhead_90`, `dof_mode: "moderate"`, `MATCH_CUT_GEOMETRY`, `LOOP_SEAM_MATCH`, 25 shots with no `pov_mode`).
`validators/plan_contract.py` now normalizes known spellings (reported as `normalized_aliases` in the summary)
and hard-fails anything the renderer cannot consume: unknown enum token, lens outside `12–300 mm`, eye trace
outside `0..1`, non-3-vector camera positions, `t1 <= t0`, missing required shot field.

**Rewatch gain (V16-08).** At least two planted second-view details (a needle already off-zero, a
grit grain that later shears, a scale ruler that ends up measuring debris). Retention is not only the
first 3 seconds; it is the reason a second play still pays.

---

## 5. Engine API (`tools/monarch-v6-imax-sdk/core/chaos_negx_v16_cinema_sdk.js`)

| Export | Purpose |
| :--- | :--- |
| `V16_ENGINE_ID`, `V16_CHAOS_LAW`, `V16_NEGX_BAND`, `V16_INVINCIBLE_GATE_CLASSES` | canonical constants |
| `mulberry32(seed)` / `seededUnit(seed, salt)` | deterministic streams |
| `evalChaosField({ seed, t, entropy, baseDrift, strokes })` | 6-vector chaos sample; exact zeros at `entropy=0` |
| `computeNegxScreenX({...})` / `computeNegxComposition({...})` | Python-parity NegX projection + rest channel |
| `tabahaiImpulse({ massKg, impactSpeedMps, restitution, fragmentCount, seed })` | energy, impulse, seeded fragments |
| `auditInvincibleGates(gates)` | 8-class gate audit |
| `auditV16ChaosEngine(plan)` | full plan-level V16 audit (mirrors the Python linter) |

Python twin: `tools/director-producer-os/validators/v16_chaos_engine.py`
(`compute_negx_screen_x`, `compute_negx_composition`, `tabahai_impulse`, `audit_invincible_gates`,
`audit_v16_chaos_engine`). Both are asserted identical by
`test_director_producer_os.test_python_and_js_v16_negx_math_and_plan_audit_parity`.

---

## 6. Gate 0.5 (V16) — exact workflow

```bash
# 1. Author the plan (new production: V16 block is mandatory)
python3 tools/director-producer-os/validators/director_linter.py \
  projects/<slug>/director-plan.json --require-v16
# -> PASSED: 0 errors, 0 warnings  (32 core checks + V16-01..V16-09)

# 2. Reference exemplar (W25 Tabahi blast lane, NegX, seeded chaos, 8 gates)
python3 tools/director-producer-os/validators/director_linter.py \
  tools/director-producer-os/examples/04-v16-tabahi-pier-collapse-plan.json

# 3. Runtime parity + determinism tests
node --test test/v16-chaos-sdk.test.js
python3 -m unittest discover -s tools/director-producer-os/tests
```

In scene code, pull the same seeded field the plan validated:

```js
import { evalChaosField, tabahaiImpulse } from '/tools/monarch-v6-imax-sdk/index.js';
const dust = evalChaosField({ seed: plan.v16_chaos_engine.chaos_seed, t, entropy: 0.72 });
const debris = tabahaiImpulse({ ...plan.v16_chaos_engine.tabahai_event, seed: plan.v16_chaos_engine.chaos_seed });
```

---

## 7. Falsifiable check index

| ID | Fails when |
| :--- | :--- |
| `V16-00` | `--require-v16` is set and the plan has no `v16_chaos_engine` block |
| `V16-01` | wrong engine id, non-integer/out-of-range seed, or `chaos_law != seeded_motivated_reversible` |
| `V16-02` | entropy curve misses/duplicates a beat, entropy outside `[0,1]`, no motivated stroke, peak `< 0.80`, or peak not on the climax beat |
| `V16-03` | a beat keeps `entropy > 0.20` inside a protected silence window |
| `V16-04` | zero or multiple Tabahi events, unknown shot/beat, wrong beat, `< 24` fragments, bad restitution/mass/speed, `irreversible != true`, thin `meaning`, or harm to a living creature |
| `V16-05` | `rest_channel_side`/`typography_lane` not `minus_x`, rest `< 26%`, malformed band, anchor outside the subject footprint, hero outside the +X band, or rest channel too narrow |
| `V16-06` | a gate class missing/duplicated/unknown, `status != pass`, or evidence `< 12` chars |
| `V16-07` | `user_input_required != false`, or fewer than 3 documented autonomous decisions |
| `V16-08` | fewer than 2 rewatch-gain details |
| `V16-09` | the Tabahi shot starts at or after the end of the film |
| `CONTRACT-01..08` | invalid/unknown vocabulary, wrong vector shapes, out-of-range optics, missing required shot fields |
| `V16-06 (receipts)` | tampered digest, stale value, missing receipt, `< 4` machine gates, or a machine-computable gate claiming `attested` |

---

## 8. Anti-patterns (instant V16 rejection)

1. **"Chaos" as a synonym for shake.** A whip-pan with no `chaos_stroke` and no motivation is noise.
2. **Two collapses.** Even a "small secondary failure" breaks the one-event budget.
3. **Debris confetti.** Fragments with no mass, no rebound angle and no settling frame.
4. **Centre-locked hero with type on top.** That is V13 muscle memory; V16 moves the hero to +X.
5. **Evidence theatre.** `"status": "pass", "evidence": "checked"` is rejected by V16-06.
6. **Interviewing the client.** Asking the user how the film should look is a V16-07 failure; the
   studio decides and states *why* in `autonomy.decisions_made`.
7. **A vacuum with dust storms.** The silence window is the one place where entropy goes to zero.
